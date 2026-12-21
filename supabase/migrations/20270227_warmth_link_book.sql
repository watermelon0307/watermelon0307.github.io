-- Topic sections share the existing group book, lock, consent boundary
-- and member policy. A NULL column is an older plain-text room. Adding
-- sections never interprets text already written by a group owner.
begin;
set local lock_timeout = '3s';
alter table public.warmth_link_rooms add column if not exists book_topics jsonb;

-- Legacy clients must be able to read the entire material before giving
-- consent. The display projection is computed, never stored separately.
create or replace function warmth_link_private.book_bundle(p_book text,p_topics jsonb)
returns jsonb language sql immutable security invoker set search_path = '' as $$
  select case when coalesce(p_topics,'[]'::jsonb)='[]'::jsonb then
      jsonb_build_object('book',p_book,'book_schema',1)
    else jsonb_build_object(
      'book',concat_ws(E'\n\n',nullif(p_book,''),(
        select string_agg(
          '【話題｜'||array_to_string(array(select jsonb_array_elements_text(t->'keys')),'、')||'】'||E'\n'||(t->>'body'),
          E'\n\n' order by pos)
        from jsonb_array_elements(p_topics) with ordinality topics(t,pos)
      )),
      'book_schema',1,'book_parts',jsonb_build_object('base',p_book,'topics',p_topics))
    end
$$;
revoke all on function warmth_link_private.book_bundle(text,jsonb) from public,anon,authenticated,service_role;

-- The expected epoch is checked under the same lock as the author and
-- consent update. Retrying a failed response cannot apply an old draft.
create or replace function public.warmth_link_book_save(
  p_room uuid,p_expected uuid,p_book text,p_topics jsonb
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid:=public.warmth_link__me();
  r public.warmth_link_rooms;
  item jsonb;
  value jsonb;
  term text;
  folded text;
  terms text[];
  blanks constant text := E' \t\n\u000b\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';
  display text;
begin
  perform public.warmth_link__member(p_room,me);
  select * into r from public.warmth_link_rooms where id=p_room for update;
  perform public.warmth_link__member(p_room,me);
  if r.kind is distinct from 'group' or r.owner_id is distinct from me then
    raise exception 'LINK_FORBIDDEN: 只有群主能修改群世界書';
  end if;
  if p_expected is null or p_expected is distinct from r.ai_epoch then
    raise exception 'LINK_GONE: 群組授權或世界書已變更，請先核對新版';
  end if;
  if p_book is null or length(p_book)>1500 or jsonb_typeof(p_topics) is distinct from 'array'
     or octet_length(p_topics::text)>16000 then
    raise exception 'LINK_BAD: 請檢查群世界書內容';
  end if;
  if jsonb_array_length(p_topics)>8 then raise exception 'LINK_BAD: 話題最多 8 組'; end if;
  for item in select jsonb_array_elements(p_topics) loop
    if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'body') is distinct from 'string'
       or jsonb_typeof(item->'keys') is distinct from 'array' then
      raise exception 'LINK_BAD: 話題需要關鍵詞和內容';
    end if;
    if (item-'keys'-'body')<>'{}'::jsonb or jsonb_array_length(item->'keys') not between 1 and 6
       or btrim(item->>'body',blanks)='' then
      raise exception 'LINK_BAD: 每組需要 1 至 6 個關鍵詞和一段文字';
    end if;
    terms:=array[]::text[];
    for value in select jsonb_array_elements(item->'keys') loop
      term:=value#>>'{}';
      folded:=btrim(regexp_replace(lower(normalize(term,NFKC)), '['||blanks||']+', ' ', 'g'));
      if jsonb_typeof(value)<>'string' or length(term) not between 1 and 24 or term<>btrim(term,blanks)
         or term ~ E'[[:cntrl:]、，,\u0080-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]' or folded='' or folded=any(terms) then
        raise exception 'LINK_BAD: 請檢查話題關鍵詞';
      end if;
      terms:=array_append(terms,folded);
    end loop;
  end loop;
  display:=warmth_link_private.book_bundle(p_book,p_topics)->>'book';
  if length(display)>1500 then raise exception 'LINK_BAD: 群世界書含話題標題最多 1500 字'; end if;
  perform public.warmth_link__safe(display);
  if p_book=r.book and p_topics=coalesce(r.book_topics,'[]'::jsonb) then
    return public.warmth_link_ai(p_room)||jsonb_build_object('changed',false);
  end if;
  update public.warmth_link_members set ai_after=null where room_id=p_room;
  update public.warmth_link_rooms set book=p_book,book_topics=p_topics,rev=rev+1,ai_epoch=gen_random_uuid()
    where id=p_room;
  return public.warmth_link_ai(p_room)||jsonb_build_object('changed',true);
end $$;
revoke all on function public.warmth_link_book_save(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_book_save(uuid,uuid,text,jsonb) to authenticated;

create or replace function public.warmth_link_ai(p_room uuid,p_consent boolean default null,p_book text default null,p_context boolean default false,p_expected uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); r public.warmth_link_rooms; a public.warmth_link_members; cutoff bigint; lines jsonb; seen bigint; stamp text;
begin
  select * into r from public.warmth_link_rooms where id=p_room for update;
  a:=public.warmth_link__member(p_room,me);
  if p_book is not null then
    if r.owner_id is distinct from me or length(p_book)>1500 then raise exception 'LINK_FORBIDDEN: 只有群主能修改群世界書（1500 字內）'; end if;
    -- Old clients can still create the first plain book. They must not
    -- erase a newer edit, a cleared book or settings they cannot parse.
    if coalesce(r.book_topics,'[]'::jsonb)<>'[]'::jsonb
       or (p_expected is null and (r.book_topics is not null or r.book<>''))
       or (p_expected is not null and p_expected is distinct from r.ai_epoch) then
      raise exception 'LINK_GONE: 請更新餘溫並重新核對群世界書';
    end if;
    perform public.warmth_link__safe(p_book);
    update public.warmth_link_members set ai_after=null where room_id=p_room;
    update public.warmth_link_rooms set book=p_book,book_topics='[]'::jsonb,rev=rev+1,ai_epoch=gen_random_uuid() where id=p_room returning * into r;
    a.ai_after:=null;
  end if;
  if p_consent and (p_expected is distinct from r.ai_epoch or not exists(
      select 1 from public.warmth_link_guests where room_id=p_room)) then
    raise exception 'LINK_GONE: AI 或授權範圍已變更，請重新查看';
  end if;
  if p_consent is not null and p_consent<>(a.ai_after is not null) then
    update public.warmth_link_members set ai_after=case when p_consent then r.last_id end
      where user_id=me and room_id=p_room returning * into a;
    update public.warmth_link_rooms set rev=rev+1,ai_epoch=case when p_consent then ai_epoch else gen_random_uuid() end
      where id=p_room returning * into r;
  end if;
  cutoff:=public.warmth_link__after(p_room);
  if p_context then
    if cutoff is null or not exists(select from public.warmth_link_guests where owner_id=me and room_id=p_room) then
      raise exception 'LINK_FORBIDDEN: 所有成員同意後，AI 才能讀取新對話';
    end if;
    lines := public.warmth_link__circle_lines(p_room, me, r.owner_id, cutoff, false, null);
    seen := (lines->-1->>'id')::bigint;
    if seen is not null then
      stamp := encode(public.warmth_link__away_snapshot(p_room, seen, seen, cutoff), 'hex');
    end if;
  end if;
  -- 只有本人能看見有沒有分享。不回傳設定本身。every 僅沿用 guest_cards
  -- 已公開的值，無代答卡時保留未知，也不公開當前是否在線。
  return jsonb_build_object('consent',a.ai_after is not null,'enabled',cutoff is not null,'epoch',r.ai_epoch,
    'stamp', stamp, 'shared', exists(select from public.warmth_friend_cards c
      where c.room_id = p_room and c.owner_id = me and c.role_epoch = r.ai_epoch and c.group_role is not null),
    'guests', coalesce((select jsonb_agg(jsonb_build_object('owner',g.owner_id, 'name',g.name, 'key',g.key, 'every',c.every))
      from public.warmth_link_guests g left join public.warmth_friend_cards c
      on c.room_id = g.room_id and c.owner_id = g.owner_id and c.key = g.key and c.persona <> ''
      where g.room_id = p_room),'[]'),
    'lines',coalesce(lines,'[]'),'pin',case when r.pin>a.cleared_before_id then r.pin end)
    || warmth_link_private.book_bundle(r.book,r.book_topics);
end $$;

-- Preserve all away-card checks. Only the returned book projection changes.
create or replace function public.warmth_link__away_claim(p_room uuid, p_owner uuid, p_trigger bigint, p_caller uuid, p_hold boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid; r public.warmth_link_rooms; g public.warmth_link_guests; c public.warmth_friend_cards; t public.warmth_link_messages;
  cutoff bigint; tl text; pos integer; run integer; lines jsonb; seen bigint; tok uuid; snap bytea; profile jsonb;
begin
  select id into me from public.warmth_link_profiles where user_id = p_caller;
  if me is null or me = p_owner or not exists(select from public.warmth_link_members where room_id = p_room and user_id = me) then
    return jsonb_build_object('skip', 'member');                -- 主人自己的角色由主人的裝置回
  end if;
  select * into r from public.warmth_link_rooms where id = p_room for update;
  select * into g from public.warmth_link_guests where room_id = p_room and owner_id = p_owner;
  select * into c from public.warmth_friend_cards where room_id = p_room and owner_id = p_owner for update;
  if g.room_id is null or c.room_id is null or c.persona = '' or c.key is distinct from g.key then return jsonb_build_object('skip', 'card'); end if;
  cutoff := public.warmth_link__after(p_room);
  if cutoff is null then return jsonb_build_object('skip', 'consent'); end if;
  select * into t from public.warmth_link_messages where id = p_trigger and room_id = p_room;
  -- 誰在聊就扣誰：只能為自己說的話，或自己帶來的角色說的話
  if t.id is null or t.id <= cutoff or t.recalled_at is not null or t.kind not in ('text', 'bot') or t.sender_id <> me then
    return jsonb_build_object('skip', 'trigger');
  end if;
  if t.id <= c.done_id then return jsonb_build_object('skip', 'done'); end if;
  -- 包含延後重試的情況。主人裝置已經回過就不要再請模型寫一次。
  if exists (select from public.warmth_link_messages b where b.room_id = p_room and b.id > t.id
               and b.kind = 'bot' and b.sender_id = p_owner and b.recalled_at is null
               and coalesce(b.client_id, '') not like 'away:%') then
    return jsonb_build_object('skip', 'answered');
  end if;
  -- 有叫到角色：名字、引用角色說的話，或「每句都回」（只在一對一聊天室；群裡沒叫名字不代說，免得大家說一句就被扣一次）
  if warmth_link_private.addressed(t.meta,p_owner) is false then
    return jsonb_build_object('skip','call');
  end if;
  tl := lower(t.body);
  pos := case when t.meta ? 'to_guest' then 0 else strpos(tl, lower(g.name)) end;
  if not (t.meta ? 'to_guest') and pos = 0 and not (c.every and r.kind = 'direct') and not exists(
      select from public.warmth_link_messages q where q.id = t.reply_to and q.room_id = p_room and q.kind = 'bot'
        and q.sender_id = p_owner and q.recalled_at is null and q.id > cutoff) then
    return jsonb_build_object('skip', 'call');
  end if;
  -- 最後一句真人的文字之後，角色連著說了幾句（跟主人裝置的規則一樣，最多 4 句）
  run := public.warmth_link__away_run(p_room, cutoff);
  if run >= 4 then return jsonb_build_object('skip', 'run'); end if;
  if c.alive_at > clock_timestamp() - interval '60 seconds' then
    -- 不超過原來的 20 秒。已接近離線界線時，只等剩餘時間和傳輸餘裕。
    return jsonb_build_object('skip', 'later', 'again', least(20000, greatest(250,
      ceil(extract(epoch from (c.alive_at + interval '60 seconds' - clock_timestamp())) * 1000)::integer + 100)));
  end if;
  if c.busy_until > clock_timestamp() then return jsonb_build_object('skip', 'later', 'again', 8000); end if;
  if p_hold and pos > 0 and exists(
      select from public.warmth_link_guests o
        join public.warmth_friend_cards oc on oc.room_id = o.room_id and oc.owner_id = o.owner_id and oc.key = o.key
       where o.room_id = p_room and o.owner_id <> p_owner and not (t.kind = 'bot' and o.owner_id = t.sender_id)
         and strpos(tl, lower(o.name)) between 1 and pos - 1
         and (oc.persona <> '' or oc.alive_at > clock_timestamp() - interval '60 seconds')
         and not exists(select from public.warmth_link_messages b where b.room_id = p_room and b.id > t.id and b.kind = 'bot' and b.sender_id = o.owner_id)) then
    return jsonb_build_object('wait', true);
  end if;
  if c.role_epoch = r.ai_epoch then profile := c.group_role; end if;
  lines := public.warmth_link__circle_lines(p_room, p_owner, r.owner_id, cutoff, true, profile);
  seen := (lines->-1->>'id')::bigint;
  snap := public.warmth_link__away_snapshot(p_room, t.id, seen, cutoff);
  if snap is null then return jsonb_build_object('skip', 'trigger'); end if;
  tok := gen_random_uuid();
  update public.warmth_friend_cards set busy_until = clock_timestamp() + interval '120 seconds', busy_token = tok, busy_snapshot = snap
   where room_id = p_room and owner_id = p_owner;
  return jsonb_build_object('token', tok, 'epoch', r.ai_epoch, 'seen', seen, 'trigger', t.id, 'run', run,
    'name', g.name, 'persona', c.persona, 'owner_name', public.warmth_link__name(p_owner), 'kind', r.kind,
    'guests', coalesce((select jsonb_agg(o.name order by o.created_at) from public.warmth_link_guests o where o.room_id = p_room and o.owner_id <> p_owner), '[]'::jsonb),
    'minor', exists(select from public.warmth_link_members m where m.room_id = p_room and public.warmth_link__minor(m.user_id)),
    'style', profile->>'style', 'owner_tie', profile->'ties'->>('m:' || p_owner::text),
    'owner_host', r.owner_id = p_owner, 'lines', lines)
    || warmth_link_private.book_bundle(r.book,r.book_topics);
end $$;

notify pgrst, 'reload schema';
commit;

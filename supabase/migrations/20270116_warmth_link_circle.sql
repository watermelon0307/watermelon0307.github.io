-- 群內角色。沿用 20270114 的原子發言和 20270115 的最近二十行版本。
-- 舊版客戶端仍可使用 send_turn。群內關係只有主人手動同步時才會寫入。
begin;
set local lock_timeout = '3s';

alter table public.warmth_friend_cards add column if not exists group_role jsonb;
alter table public.warmth_friend_cards add column if not exists role_epoch uuid;

-- 換人設、撤回同意或換人後，已分享的補充不可跨越原本的授權範圍。
create or replace function public.warmth_link__role_reset() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'warmth_link_rooms' then
    update public.warmth_friend_cards
       set group_role = null, role_epoch = null, busy_token = null, busy_snapshot = null,
           busy_until = null, updated_at = clock_timestamp()
     where room_id = new.id and group_role is not null;
  else
    new.group_role := null;
    new.role_epoch := null;
    new.busy_token := null;
    new.busy_snapshot := null;
    new.busy_until := null;
  end if;
  return new;
end $$;
revoke all on function public.warmth_link__role_reset() from public, anon, authenticated, service_role;
create or replace trigger warmth_link_role_epoch after update of ai_epoch on public.warmth_link_rooms
  for each row when (old.ai_epoch is distinct from new.ai_epoch) execute function public.warmth_link__role_reset();
create or replace trigger warmth_link_role_card before update of key, persona on public.warmth_friend_cards
  for each row when (old.key is distinct from new.key or old.persona is distinct from new.persona)
  execute function public.warmth_link__role_reset();

-- 只接受本群當前邀請人的群內設定。人用成員及加入時間核對，AI 再核對主人和
-- 角色代號。只保留核對過的字串，忽略客戶端的暱稱、模型選項和其他欄位。
create or replace function public.warmth_link_guest_profile(
  p_room uuid, p_key text, p_epoch uuid, p_profile jsonb
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me();
  r public.warmth_link_rooms;
  c public.warmth_friend_cards;
  v jsonb;
  ties jsonb := '{}'::jsonb;
  item jsonb;
  person uuid;
  tag text;
  style text;
  tie text;
begin
  perform public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;
  perform public.warmth_link__member(p_room, me);
  select * into c from public.warmth_friend_cards where room_id = p_room and owner_id = me for update;
  if p_key is null or c.key is distinct from p_key or not exists(
      select from public.warmth_link_guests where room_id = p_room and owner_id = me and key = p_key) then
    raise exception 'LINK_GONE: 請先開啟這個角色的離線代答，再重新確認角色卡';
  end if;
  -- 清除無需重新同意，也不受寫入次數限制。
  if p_profile is not null then
    if c.persona = '' or p_epoch is distinct from r.ai_epoch or public.warmth_link__after(p_room) is null then
      raise exception 'LINK_FORBIDDEN: 請先確認角色已開啟離線代答且全員已授權';
    end if;
    if jsonb_typeof(p_profile) <> 'object' or octet_length(p_profile::text) > 65536
       or jsonb_typeof(p_profile->'style') is distinct from 'string'
       or jsonb_typeof(p_profile->'ties') is distinct from 'array' then
      raise exception 'LINK_BAD: 群內角色資料格式有誤';
    end if;
    style := btrim(p_profile->>'style', E' \n\r\t');
    if char_length(style) > 180 or jsonb_array_length(p_profile->'ties') > 100 then
      raise exception 'LINK_TOO_BIG: 群內設定太長';
    end if;
    perform public.warmth_link__safe(style);
    for item in select value from jsonb_array_elements(p_profile->'ties') loop
      tie := btrim(item->>'tie', E' \n\r\t');
      if jsonb_typeof(item->'tie') is distinct from 'string' or char_length(tie) not between 1 and 80 then
        raise exception 'LINK_BAD: 群內關係須為 1 到 80 個字';
      end if;
      perform public.warmth_link__safe(tie);
      select user_id into person from public.warmth_link_members
       where room_id = p_room and user_id::text = item->>'member' and to_jsonb(joined_at) = item->'joined';
      if person is null then raise exception 'LINK_GONE: 成員已變更，請重新確認群內關係'; end if;
      tag := 'm:' || person::text;
      if item->>'guest' is not null then
        if person = me or not exists(select from public.warmth_link_guests
            where room_id = p_room and owner_id = person and key = item->>'guest') then
          raise exception 'LINK_GONE: 角色已變更，請重新確認群內關係';
        end if;
        tag := 'g:' || person::text || ':' || (item->>'guest');
      end if;
      if ties ? tag then raise exception 'LINK_BAD: 成員關係重複'; end if;
      ties := ties || jsonb_build_object(tag, tie);
    end loop;
    if style = '' and ties = '{}'::jsonb then raise exception 'LINK_BAD: 請先填入說話習慣或關係'; end if;
    v := jsonb_build_object('style', style, 'ties', ties);
    perform public.warmth_link__hit(me, 'card', 120, interval '1 hour', '角色卡改得太頻繁了，等一下再試');
  end if;
  update public.warmth_friend_cards
     set group_role = v, role_epoch = case when v is not null then r.ai_epoch end,
         busy_token = null, busy_snapshot = null, busy_until = null, updated_at = clock_timestamp()
   where room_id = p_room and owner_id = me and group_role is distinct from v;
  return jsonb_build_object('shared', v is not null);
end $$;
revoke all on function public.warmth_link_guest_profile(uuid,text,uuid,jsonb) from public, anon, service_role;
grant execute on function public.warmth_link_guest_profile(uuid,text,uuid,jsonb) to authenticated;

-- 最多 20 句。主人裝置可用本群公開的成員 ID 對上本機設定。
-- 代答只拿到本次對話所需的關係和群內座號，無須讀取未發言者的筆記。
create or replace function public.warmth_link__circle_lines(
  p_room uuid, p_owner uuid, p_host uuid, p_cutoff bigint, p_cloud boolean, p_role jsonb
) returns jsonb language sql stable security invoker set search_path = '' as $$
  with seats as (
    select user_id, row_number() over (order by joined_at, user_id) as seat
    from public.warmth_link_members where room_id = p_room
  ), recent as (
    select id, kind, sender_id, body, meta, reply_to from public.warmth_link_messages
     where room_id = p_room and id > p_cutoff and recalled_at is null
       and kind in ('text','bot') order by id desc limit 20
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'who', case when x.kind = 'bot' then x.meta->>'name' else public.warmth_link__name(x.sender_id) end,
    'bot', x.kind = 'bot', 'id', x.id, 'text', left(x.body,300), 'reply', q.id,
    'host', x.kind = 'text' and x.sender_id = p_host,
    'seat', s.seat
  ) || case when p_cloud then jsonb_build_object(
    'self', x.kind = 'bot' and x.sender_id = p_owner,
    'owner', x.kind = 'text' and x.sender_id = p_owner,
    'by', case when x.kind = 'bot' and g.key is not null then public.warmth_link__name(g.owner_id) end,
    'tie', p_role->'ties'->>(case when x.kind = 'text' then 'm:' || s.user_id::text
                                  else 'g:' || s.user_id::text || ':' || g.key end)
  ) else jsonb_build_object('me', x.sender_id = p_owner, 'member', s.user_id, 'guest', g.key) end)
  order by x.id), '[]'::jsonb)
  from recent x
    left join recent q on q.id = x.reply_to and q.id < x.id
    left join seats s on s.user_id = x.sender_id
    left join public.warmth_link_guests g on x.kind = 'bot' and g.room_id = p_room
      and g.owner_id = x.sender_id and g.key = x.meta->>'key'
$$;
revoke all on function public.warmth_link__circle_lines(uuid,uuid,uuid,bigint,boolean,jsonb)
  from public, anon, authenticated, service_role;

-- 省掉模型回來後再讀一遍 messages 的往返。草稿取樣與發言共用相同的截點。
-- 寫入鎖順序與 send_turn 一致。已寫入的同一請求仍交給它核對並取回原回執。
create or replace function public.warmth_link_send_checked(
  p_room uuid, p_key text, p_body text, p_epoch uuid, p_origin bigint,
  p_trigger bigint, p_seen bigint, p_client_id text, p_stamp text
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me();
  cutoff bigint;
  e uuid;
  sig bytea;
  wait_ms integer;
  result jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  perform public.warmth_link__member(p_room, me);
  select ai_epoch into e from public.warmth_link_rooms where id = p_room for update;
  perform public.warmth_link__member(p_room, me);
  cutoff := public.warmth_link__after(p_room);
  if cutoff is null or p_epoch is distinct from e or not exists(
      select from public.warmth_link_guests where room_id = p_room and owner_id = me and key = p_key
    ) then raise exception 'LINK_FORBIDDEN: 角色或 AI 授權已變更'; end if;
  if not exists(select from public.warmth_link_messages where sender_id = me and client_id = btrim(p_client_id)) then
    sig := public.warmth_link__away_snapshot(p_room, p_seen, p_seen, cutoff);
    if sig is null or encode(sig,'hex') is distinct from p_stamp or exists (
        select from public.warmth_link_messages where room_id = p_room and id > p_seen
          and recalled_at is null and kind in ('text','bot')
      ) then return jsonb_build_object('stale', true); end if;
    -- 重開分頁或從其他裝置接手時，只等尚未過完的冷卻。仍交由 send_turn
    -- 逐次檢查六秒限制，不在交易內休眠，也不更動角色的最後發言時間。
    select ceil(extract(epoch from last_at + interval '6 seconds' - clock_timestamp()) * 1000)::integer
      into wait_ms from public.warmth_link_guests where room_id = p_room and owner_id = me;
    if wait_ms > 0 then return jsonb_build_object('retryMs',least(wait_ms + 20, 6020)); end if;
  end if;
  result := public.warmth_link_send_turn(p_room, p_key, p_body, p_epoch, p_origin, p_trigger, p_seen, p_client_id);
  return coalesce(result, jsonb_build_object('stale', true));
end $$;
revoke all on function public.warmth_link_send_checked(uuid,text,text,uuid,bigint,bigint,bigint,text,text)
  from public, anon, service_role;
grant execute on function public.warmth_link_send_checked(uuid,text,text,uuid,bigint,bigint,bigint,text,text)
  to authenticated;

create or replace function public.warmth_link_ai(p_room uuid,p_consent boolean default null,p_book text default null,p_context boolean default false,p_expected uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); r public.warmth_link_rooms; a public.warmth_link_members; cutoff bigint; lines jsonb; seen bigint; stamp text;
begin
  select * into r from public.warmth_link_rooms where id=p_room for update;
  a:=public.warmth_link__member(p_room,me);
  if p_book is not null then
    if r.owner_id is distinct from me or length(p_book)>1500 then raise exception 'LINK_FORBIDDEN: 只有群主能修改群世界書（1500 字內）'; end if;
    perform public.warmth_link__safe(p_book);
    update public.warmth_link_members set ai_after=null where room_id=p_room;
    update public.warmth_link_rooms set book=p_book,rev=rev+1,ai_epoch=gen_random_uuid() where id=p_room returning * into r;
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
    'lines',coalesce(lines,'[]'),'book',r.book,'pin',case when r.pin>a.cleared_before_id then r.pin end);
end $$;

create or replace function public.warmth_link_guest_card(p_room uuid, p_key text, p_persona text default null, p_every boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare old_mode boolean; me uuid := public.warmth_link__me(); g public.warmth_link_guests; v text := btrim(coalesce(p_persona, ''), E' \n\r\t');
begin
  perform public.warmth_link__member(p_room, me);
  -- 候位只參考本來就在 guest_cards 公開的欄位。先鎖群再鎖卡，
  -- 僅公開的接話模式變動才更新群版本，單純心跳不喚醒全群。
  perform 1 from public.warmth_link_rooms where id = p_room for update;
  perform public.warmth_link__member(p_room, me);
  select c.every into old_mode from public.warmth_friend_cards c
   where c.room_id = p_room and c.owner_id = me and c.key = p_key and c.persona <> '';
  select * into g from public.warmth_link_guests where room_id = p_room and owner_id = me;
  if g.room_id is null or g.key is distinct from coalesce(p_key, '') then raise exception 'LINK_GONE: 你帶來的角色已經換了或離開了'; end if;
  if v = '' then
    update public.warmth_friend_cards set persona = '', busy_until = null, busy_token = null, busy_snapshot = null, updated_at = clock_timestamp()
     where room_id = p_room and owner_id = me;
    if old_mode is not null then
      update public.warmth_link_rooms set rev = rev + 1 where id = p_room;
    end if;
    return jsonb_build_object('away', false);
  end if;
  if char_length(v) > 4000 then raise exception 'LINK_TOO_BIG: 角色設定太長了（上限 4000 字）'; end if;
  perform public.warmth_link__safe(v);
  perform public.warmth_link__hit(me, 'card', 120, interval '1 hour', '角色卡改得太頻繁了，等一下再試');
  insert into public.warmth_friend_cards as old_card(room_id, owner_id, key, persona, every, updated_at)
  values (p_room, me, g.key, v, coalesce(p_every, false), clock_timestamp())
  -- 換人設或修改接話規則，舊請求立刻失效。重送相同的設定不取消原稿。
  on conflict (room_id, owner_id) do update
     set key = excluded.key, persona = excluded.persona, every = excluded.every,
         busy_until = null, busy_token = null, busy_snapshot = null, updated_at = excluded.updated_at
   where (old_card.key, old_card.persona, old_card.every)
         is distinct from (excluded.key, excluded.persona, excluded.every);
  if old_mode is distinct from coalesce(p_every,false) then
    update public.warmth_link_rooms set rev = rev + 1 where id = p_room;
  end if;
  return jsonb_build_object('away', true);
end $$;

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
  tl := lower(t.body); pos := strpos(tl, lower(g.name));
  if pos = 0 and not (c.every and r.kind = 'direct') and not exists(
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
    'name', g.name, 'persona', c.persona, 'owner_name', public.warmth_link__name(p_owner), 'book', r.book, 'kind', r.kind,
    'guests', coalesce((select jsonb_agg(o.name order by o.created_at) from public.warmth_link_guests o where o.room_id = p_room and o.owner_id <> p_owner), '[]'::jsonb),
    'minor', exists(select from public.warmth_link_members m where m.room_id = p_room and public.warmth_link__minor(m.user_id)),
    'style', profile->>'style', 'owner_tie', profile->'ties'->>('m:' || p_owner::text),
    'owner_host', r.owner_id = p_owner, 'lines', lines);
end $$;

revoke all on function public.warmth_link_guest_card(uuid,text,text,boolean) from public, anon;
grant execute on function public.warmth_link_guest_card(uuid,text,text,boolean) to authenticated;
revoke all on function public.warmth_link__away_claim(uuid,uuid,bigint,uuid,boolean)
  from public, anon, authenticated;
grant execute on function public.warmth_link__away_claim(uuid,uuid,bigint,uuid,boolean) to service_role;
revoke all on function public.warmth_link_ai(uuid,boolean,text,boolean,uuid) from public, anon;
grant execute on function public.warmth_link_ai(uuid,boolean,text,boolean,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;

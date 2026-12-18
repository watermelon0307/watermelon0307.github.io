-- 主人不在時代答。只接受仍符合本次授權與原來對話的草稿。
-- 沿用 20270113 的服務介面。只新增可空欄，不保留訊息或人設副本。
begin;
set local lock_timeout = '3s';

alter table public.warmth_friend_cards add column if not exists busy_snapshot bytea;

-- 只記錄觸發編號、授權界線、最多 20 行的編號和編輯時間的摘要。
-- 重查時以模型最後看見的一句為上限。單純有新訊息不會讓原本的問題消失。
-- 點名或最後一句已撤回、被清除或不在這 20 行內時，回傳 null。
create or replace function public.warmth_link__away_snapshot(
  p_room uuid, p_trigger bigint, p_seen bigint, p_cutoff bigint
) returns bytea language sql stable security invoker set search_path = '' as $$
  select sha256(convert_to(jsonb_build_array(p_trigger, p_seen, p_cutoff,
    jsonb_agg(jsonb_build_array(x.id, extract(epoch from x.edited_at)) order by x.id)
  )::text, 'UTF8'))
    from (select id, edited_at from public.warmth_link_messages
          where room_id = p_room and id > p_cutoff and id <= p_seen
            and recalled_at is null and kind in ('text', 'bot')
          order by id desc limit 20) x
    having bool_or(x.id = p_trigger) and bool_or(x.id = p_seen)
$$;
revoke all on function public.warmth_link__away_snapshot(uuid,bigint,bigint,bigint)
  from public, anon, authenticated, service_role;

-- 不論群聊歷史多長，只用最近四句算出連續的角色發言數。
create or replace function public.warmth_link__away_run(p_room uuid, p_cutoff bigint)
returns integer language sql stable security invoker set search_path = '' as $$
  with recent as (
    select id, kind from public.warmth_link_messages
     where room_id = p_room and id > p_cutoff and recalled_at is null and kind in ('text', 'bot')
     order by id desc limit 4
  )
  select count(*)::integer from recent
   where kind = 'bot' and id > coalesce((select max(id) from recent where kind = 'text'), p_cutoff)
$$;
revoke all on function public.warmth_link__away_run(uuid,bigint)
  from public, anon, authenticated, service_role;

create or replace function public.warmth_link_guest_card(p_room uuid, p_key text, p_persona text default null, p_every boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_link_guests; v text := btrim(coalesce(p_persona, ''), E' \n\r\t');
begin
  perform public.warmth_link__member(p_room, me);
  select * into g from public.warmth_link_guests where room_id = p_room and owner_id = me;
  if g.room_id is null or g.key is distinct from coalesce(p_key, '') then raise exception 'LINK_GONE: 你帶來的角色已經換了或離開了'; end if;
  if v = '' then
    update public.warmth_friend_cards set persona = '', busy_until = null, busy_token = null, busy_snapshot = null, updated_at = clock_timestamp()
     where room_id = p_room and owner_id = me;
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
  return jsonb_build_object('away', true);
end $$;

create or replace function public.warmth_link__away_claim(p_room uuid, p_owner uuid, p_trigger bigint, p_caller uuid, p_hold boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid; r public.warmth_link_rooms; g public.warmth_link_guests; c public.warmth_friend_cards; t public.warmth_link_messages;
  cutoff bigint; tl text; pos integer; run integer; lines jsonb; seen bigint; tok uuid; snap bytea;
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
  select coalesce(jsonb_agg(jsonb_build_object('who', case when x.kind = 'bot' then x.meta->>'name' else public.warmth_link__name(x.sender_id) end,
      'bot', x.kind = 'bot', 'self', x.kind = 'bot' and x.sender_id = p_owner, 'owner', x.kind <> 'bot' and x.sender_id = p_owner,
      'text', left(x.body, 300), 'id', x.id) order by x.id), '[]'::jsonb), max(x.id)
    into lines, seen
    from (select * from public.warmth_link_messages where room_id = p_room and id > cutoff and recalled_at is null
            and kind in ('text', 'bot') order by id desc limit 20) x;
  snap := public.warmth_link__away_snapshot(p_room, t.id, seen, cutoff);
  if snap is null then return jsonb_build_object('skip', 'trigger'); end if;
  tok := gen_random_uuid();
  update public.warmth_friend_cards set busy_until = clock_timestamp() + interval '120 seconds', busy_token = tok, busy_snapshot = snap
   where room_id = p_room and owner_id = p_owner;
  return jsonb_build_object('token', tok, 'epoch', r.ai_epoch, 'seen', seen, 'trigger', t.id, 'run', run,
    'name', g.name, 'persona', c.persona, 'owner_name', public.warmth_link__name(p_owner), 'book', r.book, 'kind', r.kind,
    'guests', coalesce((select jsonb_agg(o.name order by o.created_at) from public.warmth_link_guests o where o.room_id = p_room and o.owner_id <> p_owner), '[]'::jsonb),
    'minor', exists(select from public.warmth_link_members m where m.room_id = p_room and public.warmth_link__minor(m.user_id)),
    'lines', lines);
end $$;

create or replace function public.warmth_link__away_post(p_room uuid, p_owner uuid, p_token uuid, p_body text, p_trigger bigint, p_seen bigint, p_epoch uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; g public.warmth_link_guests; c public.warmth_friend_cards; m public.warmth_link_messages;
  body text := left(btrim(coalesce(p_body, ''), E' \n\r\t'), 2000); why text; cutoff bigint;
begin
  select * into r from public.warmth_link_rooms where id = p_room for update;
  select * into c from public.warmth_friend_cards where room_id = p_room and owner_id = p_owner for update;
  if c.room_id is null or p_token is null or c.busy_token is distinct from p_token then return jsonb_build_object('skip', 'lost'); end if;
  select * into g from public.warmth_link_guests where room_id = p_room and owner_id = p_owner;
  cutoff := public.warmth_link__after(p_room);
  if g.room_id is null or g.key is distinct from c.key or c.persona = '' then why := 'card';
  elsif cutoff is null or r.ai_epoch is distinct from p_epoch then why := 'consent';
  elsif exists(select from public.warmth_link_messages b where b.room_id = p_room and b.id > p_trigger and b.kind = 'bot' and b.sender_id = p_owner
                 and b.recalled_at is null and coalesce(b.client_id, '') not like 'away:%') then why := 'answered';
  elsif c.busy_until is null or c.busy_until <= clock_timestamp() then why := 'expired';
  elsif c.alive_at > clock_timestamp() - interval '60 seconds' then why := 'online';
  -- 第一次送出與發言間隔結束後重試都在房間和角色鎖內核對。
  -- 舊版本已開始的草稿沒有摘要，同樣取消並由後端退款。
  elsif c.busy_snapshot is null or c.busy_snapshot is distinct from
      public.warmth_link__away_snapshot(p_room, p_trigger, p_seen, cutoff) then why := 'stale';
  elsif public.warmth_link__away_run(p_room, cutoff) >= 4 then why := 'run';
  elsif body = '' then why := 'empty';
  end if;
  if why is null then
    begin perform public.warmth_link__safe(body); exception when others then why := 'safety'; end;
  end if;
  if why is not null then
    update public.warmth_friend_cards set busy_until = null, busy_token = null, busy_snapshot = null where room_id = p_room and owner_id = p_owner;
    return jsonb_build_object('skip', why);
  end if;
  if g.last_at > clock_timestamp() - interval '6 seconds' then
    return jsonb_build_object('wait', greatest(200, ceil(extract(epoch from (g.last_at + interval '6 seconds' - clock_timestamp())) * 1000)::integer + 200));
  end if;
  m := public.warmth_link__post(p_room, p_owner, 'bot', body, jsonb_build_object('name', g.name, 'key', g.key),
    'away:' || p_trigger || ':' || p_seen, g.name || '：' || body);
  update public.warmth_link_guests set last_at = clock_timestamp() where room_id = p_room and owner_id = p_owner;
  update public.warmth_friend_cards set done_id = greatest(done_id, p_seen), busy_until = null, busy_token = null, busy_snapshot = null
   where room_id = p_room and owner_id = p_owner;
  return jsonb_build_object('msg', public.warmth_link__mj(m));
end $$;

create or replace function public.warmth_link__away_release(p_room uuid, p_owner uuid, p_token uuid) returns jsonb
language sql volatile security definer set search_path = '' as $$
  with u as (update public.warmth_friend_cards set busy_until = null, busy_token = null, busy_snapshot = null
              where room_id = p_room and owner_id = p_owner and busy_token = p_token returning 1)
  select jsonb_build_object('ok', exists(select from u))
$$;

revoke all on function public.warmth_link_guest_card(uuid,text,text,boolean) from public, anon;
grant execute on function public.warmth_link_guest_card(uuid,text,text,boolean) to authenticated;
revoke all on function
  public.warmth_link__away_claim(uuid,uuid,bigint,uuid,boolean),
  public.warmth_link__away_post(uuid,uuid,uuid,text,bigint,bigint,uuid),
  public.warmth_link__away_release(uuid,uuid,uuid)
  from public, anon, authenticated;
grant execute on function
  public.warmth_link__away_claim(uuid,uuid,bigint,uuid,boolean),
  public.warmth_link__away_post(uuid,uuid,uuid,text,bigint,bigint,uuid),
  public.warmth_link__away_release(uuid,uuid,uuid)
  to service_role;
notify pgrst, 'reload schema';
commit;

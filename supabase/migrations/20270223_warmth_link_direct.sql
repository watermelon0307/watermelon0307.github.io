-- A public group message may explicitly invite a single AI. Never use
-- a display name, reply preview or client-supplied roster as an identity.
-- Keep the existing consent epoch, message table, receipts and rate limits.
begin;

create or replace function public.warmth_link_direct_guest(
  p_room uuid, p_owner uuid, p_key text, p_epoch uuid, p_body text,
  p_client_id text, p_reply bigint default null
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me();
  cid text := btrim(coalesce(p_client_id,''));
  member public.warmth_link_members;
  guest public.warmth_link_guests;
  m public.warmth_link_messages;
  r public.warmth_link_rooms;
  sent jsonb;
  dest jsonb;
begin
  if length(cid) not between 1 and 64 or cid like 'away:%' then
    raise exception 'LINK_BAD: 訊息編號不正確';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,1));
  perform public.warmth_link__member(p_room,me);
  select * into r from public.warmth_link_rooms where id=p_room for update;
  member:=public.warmth_link__member(p_room,me);
  if r.kind is distinct from 'group' or r.ai_epoch is distinct from p_epoch or public.warmth_link__after(p_room) is null then
    raise exception 'LINK_FORBIDDEN: 本群授權已變更，請重新確認';
  end if;
  select * into guest from public.warmth_link_guests
    where room_id=p_room and owner_id=p_owner and key=p_key;
  if not found or p_key='' or (me<>p_owner and public.warmth_link__is_blocked(me,p_owner)) then
    raise exception 'LINK_GONE: 這位角色目前無法接話，請重新選擇';
  end if;
  dest:=jsonb_build_object('owner',p_owner,'key',guest.key,'name',guest.name);
  select * into m from public.warmth_link_messages where sender_id=me and client_id=cid;
  if found then
    -- A retry can read the exact same receipt, never retarget an old post.
    if m.room_id<>p_room or m.id<=member.cleared_before_id or m.kind<>'text' or m.recalled_at is not null
       or m.body is distinct from btrim(p_body,E' \n\r\t') or m.reply_to is distinct from p_reply
       or m.meta->'to_guest' is distinct from dest then
      raise exception 'LINK_BAD: 訊息編號衝突';
    end if;
    return public.warmth_link__mj(m);
  end if;
  -- send validates body, referenced message visibility and rate. The
  -- destination is filled in atomically, only on this newly created row.
  sent:=public.warmth_link_send(p_room,'text',p_body,
    case when p_reply is null then '{}'::jsonb else jsonb_build_object('reply',p_reply) end,cid);
  update public.warmth_link_messages
    set meta=meta||jsonb_build_object('to_guest',dest)
    where id=(sent->>'id')::bigint and room_id=p_room and sender_id=me and client_id=cid
      and kind='text' and recalled_at is null
    returning * into strict m;
  return public.warmth_link__mj(m);
end $$;
revoke all on function public.warmth_link_direct_guest(uuid,uuid,text,uuid,text,text,bigint)
  from public,anon,service_role;
grant execute on function public.warmth_link_direct_guest(uuid,uuid,text,uuid,text,text,bigint) to authenticated;

-- Three states. Unmarked messages use normal rules, selected messages
-- invite one seat, and the resulting answer never starts an AI chain.
-- Any guest change invalidates the epoch and previous consent cutoff.
create or replace function warmth_link_private.addressed(meta jsonb, who uuid)
returns boolean language sql immutable security invoker set search_path = '' as $$
  select case when meta ? 'answered' then false
              when meta ? 'to_guest' then coalesce(meta#>>'{to_guest,owner}'=who::text,false) end
$$;
revoke all on function warmth_link_private.addressed(jsonb,uuid) from public,anon,authenticated,service_role;

-- Project only a boolean for the generation path, never a recipient ID
-- in cloud role context. All five existing functions retain their grants.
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
    'seat', s.seat,
    'to_me', warmth_link_private.addressed(x.meta,p_owner)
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

create or replace function public.warmth_link_begin_turn(
  p_room uuid, p_key text, p_epoch uuid, p_origin bigint, p_trigger bigint
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me();
  ctx jsonb;
  latest bigint;
  sig bytea;
  card public.warmth_friend_cards;
  prior warmth_link_private.foreground_turns;
  rejection constant jsonb := '{"skip":true}'::jsonb;
begin
  -- Lock the room before the shared away card, as in __away_claim.
  perform public.warmth_link__member(p_room, me);
  perform 1 from public.warmth_link_rooms where id = p_room and ai_epoch = p_epoch for update;
  if not found or p_key is null or p_key = '' or not exists (
    select from public.warmth_link_guests where room_id = p_room and owner_id = me and key = p_key
  ) then raise exception 'LINK_FORBIDDEN: 角色或 AI 授權已變更'; end if;

  -- ai() checks membership again, consent and the cutoff inside the lock.
  -- Do not accept text, a guest owner, or a client-provided clock.
  ctx := public.warmth_link_ai(p_room, p_context => true);
  latest := (ctx->'lines'->-1->>'id')::bigint;
  sig := decode(ctx->>'stamp','hex');
  if p_origin is null or p_trigger is null or p_origin < 1 or p_trigger < p_origin
     or latest is null or p_trigger > latest or sig is null or octet_length(sig) <> 32
     or not (ctx->'lines' @> jsonb_build_array(jsonb_build_object('id',p_origin)))
     or not (ctx->'lines' @> jsonb_build_array(jsonb_build_object('id',p_trigger)))
     or exists (
       select from jsonb_array_elements(ctx->'lines') line
       where ((line->>'id')::bigint >= p_origin and line @> '{"me":true,"bot":true}'::jsonb)
          or ((line->>'id')::bigint in (p_origin,p_trigger) and line @> '{"to_me":false}'::jsonb)
     ) or public.warmth_link__away_run(p_room,public.warmth_link__after(p_room)) >= 4
  then return rejection; end if;

  select * into card from public.warmth_friend_cards
    where room_id = p_room and owner_id = me and key = p_key for update;
  -- An already running cloud response keeps its turn. No card is created
  -- and no persona, local group settings or contact data are uploaded here.
  if card.busy_until > clock_timestamp() then return rejection; end if;
  select * into prior from warmth_link_private.foreground_turns where room_id = p_room and owner_id = me;
  if prior.epoch = p_epoch and prior.guest_key = p_key and prior.expires_at > clock_timestamp()
     and prior.span_end = latest and prior.fingerprint = sig then return rejection; end if;

  insert into warmth_link_private.foreground_turns (room_id,owner_id,epoch,guest_key,span_end,fingerprint,expires_at)
    values (p_room,me,p_epoch,p_key,latest,sig,clock_timestamp() + interval '120 seconds')
    on conflict (room_id, owner_id) do update set
      epoch = excluded.epoch, guest_key = excluded.guest_key, span_end = excluded.span_end,
      fingerprint = excluded.fingerprint, expires_at = excluded.expires_at;

  -- This authenticated, foreground read counts as a heartbeat only for the
  -- existing opt-in card. Owner presence never appears in the response.
  if card.persona <> '' then
    update public.warmth_friend_cards set alive_at = clock_timestamp()
      where room_id = p_room and owner_id = me and key = p_key;
  end if;
  return ctx || '{"claimed":true}'::jsonb;
end $$;

create or replace function public.warmth_link_send_turn(
  p_room uuid, p_key text, p_body text, p_epoch uuid, p_origin bigint,
  p_trigger bigint, p_seen bigint, p_client_id text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me();
  cid text := btrim(coalesce(p_client_id, ''));
  r public.warmth_link_rooms;
  old_message public.warmth_link_messages;
  cutoff bigint;
  last_line bigint;
  consecutive boolean;
  invited bigint;
  sent jsonb;
begin
  if length(cid) not between 1 and 64 or cid like 'away:%' then
    raise exception 'LINK_BAD: 訊息編號不正確';
  end if;
  -- 與 warmth_link_send 依同樣次序取鎖，成功後仍由它檢查速率、文字及封鎖。
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  perform public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;
  perform public.warmth_link__member(p_room, me);
  cutoff := public.warmth_link__after(p_room);
  if cutoff is null or p_epoch is distinct from r.ai_epoch or not exists(
    select from public.warmth_link_guests where room_id = p_room and owner_id = me and key = p_key
  ) then
    raise exception 'LINK_FORBIDDEN: 角色或 AI 授權已變更';
  end if;

  -- 同一請求補拿原回執，不能用它讀別的聊天室或清除前的內容。
  select * into old_message from public.warmth_link_messages where sender_id = me and client_id = cid;
  if found then
    if old_message.room_id <> p_room or old_message.kind <> 'bot' or old_message.id <= cutoff
       or old_message.recalled_at is not null or old_message.meta->>'key' is distinct from p_key
       or old_message.body is distinct from btrim(p_body, E' \n\r\t') then
      raise exception 'LINK_BAD: 訊息編號衝突';
    end if;
    return public.warmth_link__mj(old_message);
  end if;

  -- origin 是最初叫到角色的那句。重寫時 trigger 可能變成別的角色的新話。
  if p_origin is null or p_trigger is null or p_seen is null
     or p_origin <= cutoff or p_trigger < p_origin or p_seen < p_trigger then return null; end if;
  if exists (
    select from unnest(array[p_origin, p_trigger, p_seen]) required(id)
    where not exists (
      select from public.warmth_link_messages m
      where m.room_id = p_room and m.id = required.id and m.recalled_at is null
        and (m.kind = 'text' or (m.kind = 'bot' and m.sender_id <> me))
    )
  ) then return null; end if;
  if exists(select from public.warmth_link_messages m where m.room_id=p_room
    and m.id in (p_origin,p_trigger) and warmth_link_private.addressed(m.meta,me) is false
  ) then return null; end if;
  select max(id) into invited from public.warmth_link_messages
    where room_id=p_room and id in (p_origin,p_trigger) and warmth_link_private.addressed(meta,me);
  -- 圖片或系統通知不算對話。只需看最後四行，不隨歷史訊息總數增加。
  select max(id), count(*) = 4 and bool_and(kind = 'bot') into last_line, consecutive
    from (select id, kind from public.warmth_link_messages where room_id = p_room
          and id > cutoff and recalled_at is null and kind in ('text', 'bot')
          order by id desc limit 4) lines;
  if last_line is distinct from p_seen or consecutive then return null; end if;
  if exists (
    select from public.warmth_link_messages where room_id = p_room and id > p_origin
      and kind = 'bot' and sender_id = me and recalled_at is null
  ) then return null; end if;

  sent:=public.warmth_link_send(p_room, 'bot', p_body, jsonb_build_object('epoch', p_epoch), cid);
  if invited is null then return sent; end if;
  update public.warmth_link_messages set meta=meta||jsonb_build_object('answered',invited)
    where id=(sent->>'id')::bigint and room_id=p_room and sender_id=me and kind='bot' and client_id=cid
    returning * into strict old_message;
  return public.warmth_link__mj(old_message);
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
    'name', g.name, 'persona', c.persona, 'owner_name', public.warmth_link__name(p_owner), 'book', r.book, 'kind', r.kind,
    'guests', coalesce((select jsonb_agg(o.name order by o.created_at) from public.warmth_link_guests o where o.room_id = p_room and o.owner_id <> p_owner), '[]'::jsonb),
    'minor', exists(select from public.warmth_link_members m where m.room_id = p_room and public.warmth_link__minor(m.user_id)),
    'style', profile->>'style', 'owner_tie', profile->'ties'->>('m:' || p_owner::text),
    'owner_host', r.owner_id = p_owner, 'lines', lines);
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
  m := public.warmth_link__post(p_room, p_owner, 'bot', body, jsonb_build_object('name', g.name, 'key', g.key)
    || case when exists(select from public.warmth_link_messages t where t.room_id=p_room and t.id=p_trigger
      and warmth_link_private.addressed(t.meta,p_owner))
      then jsonb_build_object('answered',p_trigger) else '{}'::jsonb end,
    'away:' || p_trigger || ':' || p_seen, g.name || '：' || body);
  update public.warmth_link_guests set last_at = clock_timestamp() where room_id = p_room and owner_id = p_owner;
  update public.warmth_friend_cards set done_id = greatest(done_id, p_seen), busy_until = null, busy_token = null, busy_snapshot = null
   where room_id = p_room and owner_id = p_owner;
  return jsonb_build_object('msg', public.warmth_link__mj(m));
end $$;

notify pgrst, 'reload schema';
commit;

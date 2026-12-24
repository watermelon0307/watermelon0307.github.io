-- One authenticated read for an ordinary group message that names a
-- character or quotes a character's line. Do not send a roster, message
-- body, private card, or presence information back to the requesting tab.
begin;

-- The logged-in caller and the service arrive by different routes. Never
-- let an app supply the sender, the cutoff or the eligible owner.
create or replace function warmth_link_private.call_targets(
  p_room uuid,p_id bigint,me uuid,cutoff bigint,p_owner uuid
) returns table(target_owner uuid,guest_key text,guest_name text,source_id bigint)
language sql stable security invoker set search_path='' as $$
  -- A reply link can outlive its source. Use the same twenty authorised
  -- lines as the dialogue engine and require the current public identity
  -- for a quote. An edited post cannot create a new invitation.
  with recent as (
    select id,kind,sender_id,body,meta,created_at,edited_at,reply_to
    from public.warmth_link_messages
    where room_id=p_room and id>cutoff and recalled_at is null and kind in ('text','bot')
    order by id desc limit 20
  )
  select g.owner_id,g.key,g.name,q.id
    from recent m
    join public.warmth_link_members caller on caller.room_id=p_room and caller.user_id=me
    join public.warmth_link_rooms r on r.id=p_room and r.kind='group'
    join public.warmth_link_guests g on g.room_id=r.id and g.owner_id<>me
      and (p_owner is null or g.owner_id=p_owner) and g.name<>'' and g.created_at<=m.created_at
    join public.warmth_friend_cards c on c.room_id=r.id and c.owner_id=g.owner_id
      and c.key=g.key and c.persona<>'' and m.id>c.done_id
    join public.warmth_link_members o on o.room_id=r.id and o.user_id=g.owner_id
    left join recent q on q.id=m.reply_to and q.id<m.id and q.kind='bot'
      and q.sender_id=g.owner_id and q.meta->>'key'=g.key and q.meta->>'name'=g.name
      and q.id>greatest(caller.cleared_before_id,o.cleared_before_id)
      and q.created_at>=greatest(caller.joined_at,o.joined_at,g.created_at)
   where m.id=p_id and m.sender_id=me and m.kind='text' and m.edited_at is null
     and not (m.meta ? 'to_guest' or m.meta ? 'answered')
     and m.id>greatest(caller.cleared_before_id,o.cleared_before_id)
     and m.created_at>=greatest(caller.joined_at,o.joined_at)
     and (q.id is not null or strpos(lower(m.body),lower(g.name))>0)
     and not public.warmth_link__is_blocked(me,g.owner_id);
$$;
revoke all on function warmth_link_private.call_targets(uuid,bigint,uuid,bigint,uuid)
  from public,anon,authenticated,service_role;

create or replace function public.warmth_link_call_checks(p_room uuid, p_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  me uuid := public.warmth_link__me();
  cutoff bigint;
  matches jsonb;
begin
  if p_id is null or p_id not between 1 and 9007199254740991 then
    raise exception 'LINK_BAD: 請核對訊息編號';
  end if;
  perform public.warmth_link__member(p_room,me);
  cutoff := public.warmth_link__after(p_room);
  if cutoff is null then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id',p_id,'sender',me,'owner',target_owner,'key',guest_key,'name',guest_name,'source',source_id
    ) order by target_owner),'[]'::jsonb)
    into matches
    from warmth_link_private.call_targets(p_room,p_id,me,cutoff,null)
   where guest_key<>'';
  return matches;
end $$;
revoke all on function public.warmth_link_call_checks(uuid,bigint) from public,anon,service_role;
grant execute on function public.warmth_link_call_checks(uuid,bigint) to authenticated;

-- Preserve the existing 20270227 service contract and grants. Directed
-- questions, private conversations and character-to-character turns keep
-- their own rules. Nothing is posted or charged by the new read RPC.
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
  -- A regular group reply may have changed after the sender checked it.
  -- Reuse the exact audience predicate under the room and card locks.
  if r.kind='group' and t.kind='text' and not (t.meta ? 'to_guest')
     and not exists(select from warmth_link_private.call_targets(p_room,t.id,me,cutoff,p_owner)) then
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

revoke all on function public.warmth_link__away_claim(uuid,uuid,bigint,uuid,boolean)
  from public,anon,authenticated;
grant execute on function public.warmth_link__away_claim(uuid,uuid,bigint,uuid,boolean) to service_role;
notify pgrst,'reload schema';
commit;

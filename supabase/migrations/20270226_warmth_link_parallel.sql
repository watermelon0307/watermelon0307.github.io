-- Permit a still-valid, explicitly addressed foreground answer when the
-- only new traffic consists of other guests' explicit questions/answers.
-- No legacy sender, model authorization or away-card policy is changed.
begin;
set local lock_timeout = '3s';

-- Old in-flight reservations remain unbound and keep the stricter rule.
-- One optional message reference on the existing private reservation.
alter table warmth_link_private.foreground_turns
  add column if not exists directed_id bigint;

-- Both callers hold the room lock. Only accept the current twenty lines.
-- Guest identities must match a server-stamped destination. An ordinary
-- mention, quote, unknown marker, retracted question or different owner
-- answering on someone's behalf never qualifies as a parallel exchange.
create or replace function warmth_link_private.parallel_head(
  p_room uuid, p_owner uuid, p_origin bigint, p_seen bigint, p_cutoff bigint
) returns bigint language sql stable security invoker set search_path = '' as $$
  with recent as materialized (
    select id,kind,sender_id,meta from public.warmth_link_messages
      where room_id=p_room and id>p_cutoff and recalled_at is null and kind in ('text','bot')
      order by id desc limit 20
  ), seats as materialized (
    select g.owner_id,g.key,g.name,jsonb_build_object('owner',g.owner_id,'key',g.key,'name',g.name) as destination
      from public.warmth_link_guests g where g.room_id=p_room
  )
  select max(x.id) from recent x
    where x.id>p_seen and p_origin<=p_seen
    having exists(select from recent q join seats g on g.owner_id=p_owner
      where q.id=p_origin and q.kind='text' and q.meta->'to_guest'=g.destination)
      and bool_and(coalesce(case
        when x.kind='text' then exists (
          select from seats g where g.owner_id<>p_owner and x.meta->'to_guest'=g.destination
        )
        when x.kind='bot' and x.sender_id<>p_owner and jsonb_typeof(x.meta->'answered')='number' then exists (
          select from seats g join public.warmth_link_messages q
            on q.id=(x.meta->>'answered')::bigint and q.room_id=p_room and q.kind='text'
           and q.recalled_at is null and q.id>p_cutoff and q.id<x.id and q.meta->'to_guest'=g.destination
          where g.owner_id=x.sender_id and g.key=x.meta->>'key' and g.name=x.meta->>'name'
        )
        else false end,false));
$$;
revoke all on function warmth_link_private.parallel_head(uuid,uuid,bigint,bigint,bigint)
  from public,anon,authenticated,service_role;

create or replace function public.warmth_link_begin_turn(
  p_room uuid, p_key text, p_epoch uuid, p_origin bigint, p_trigger bigint
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me();
  ctx jsonb;
  latest bigint;
  cutoff bigint;
  directed bigint;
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
  if p_trigger=p_origin and ctx->'lines' @> jsonb_build_array(jsonb_build_object('id',p_origin,'to_me',true)) then
    directed := p_origin;
  end if;
  select * into prior from warmth_link_private.foreground_turns where room_id = p_room and owner_id = me;
  if prior.epoch = p_epoch and prior.guest_key = p_key and prior.expires_at > clock_timestamp()
  then
    if prior.span_end = latest and prior.fingerprint = sig then return rejection; end if;
    -- A second tab observing other guests' traffic cannot start a second
    -- generation for the same question while its reservation is live.
    if prior.directed_id=directed and prior.span_end<latest then
      cutoff := public.warmth_link__after(p_room);
      if prior.fingerprint=public.warmth_link__away_snapshot(p_room,prior.span_end,prior.span_end,cutoff)
        and warmth_link_private.parallel_head(p_room,me,directed,prior.span_end,cutoff)=latest
      then return rejection; end if;
    end if;
  end if;

  insert into warmth_link_private.foreground_turns (room_id,owner_id,epoch,guest_key,span_end,fingerprint,expires_at,directed_id)
    values (p_room,me,p_epoch,p_key,latest,sig,clock_timestamp() + interval '120 seconds',directed)
    on conflict (room_id, owner_id) do update set
      epoch = excluded.epoch, guest_key = excluded.guest_key, span_end = excluded.span_end,
      fingerprint = excluded.fingerprint, expires_at = excluded.expires_at, directed_id = excluded.directed_id;

  -- This authenticated, foreground read counts as a heartbeat only for the
  -- existing opt-in card. Owner presence never appears in the response.
  if card.persona <> '' then
    update public.warmth_friend_cards set alive_at = clock_timestamp()
      where room_id = p_room and owner_id = me and key = p_key;
  end if;
  return ctx || '{"claimed":true}'::jsonb;
end $$;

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
  post_head bigint := p_seen;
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
    if sig is null or encode(sig,'hex') is distinct from p_stamp then return jsonb_build_object('stale',true); end if;
    if exists (
        select from public.warmth_link_messages where room_id = p_room and id > p_seen
          and recalled_at is null and kind in ('text','bot')
    ) then
      -- Keep p_seen and the stamp bound to the original, unmodified
      -- model input. Only the final room-head check may advance.
      if p_origin is distinct from p_trigger or not exists (
        select from warmth_link_private.foreground_turns f
        where f.room_id=p_room and f.owner_id=me and f.epoch=p_epoch and f.guest_key=p_key
          and f.directed_id=p_origin and f.span_end=p_seen and f.fingerprint=sig
          and f.expires_at>clock_timestamp()
      ) then return jsonb_build_object('stale',true); end if;
      post_head := warmth_link_private.parallel_head(p_room,me,p_origin,p_seen,cutoff);
      if post_head is null then return jsonb_build_object('stale',true); end if;
    end if;
    -- 重開分頁或從其他裝置接手時，只等尚未過完的冷卻。仍交由 send_turn
    -- 逐次檢查六秒限制，不在交易內休眠，也不更動角色的最後發言時間。
    select ceil(extract(epoch from last_at + interval '6 seconds' - clock_timestamp()) * 1000)::integer
      into wait_ms from public.warmth_link_guests where room_id = p_room and owner_id = me;
    if wait_ms > 0 then return jsonb_build_object('retryMs',least(wait_ms + 20, 6020)); end if;
  end if;
  result := public.warmth_link_send_turn(p_room, p_key, p_body, p_epoch, p_origin, p_trigger, post_head, p_client_id);
  return coalesce(result, jsonb_build_object('stale', true));
end $$;

-- CREATE OR REPLACE preserves both existing authenticated-only grants.
notify pgrst, 'reload schema';
commit;

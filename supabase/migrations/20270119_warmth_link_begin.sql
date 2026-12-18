-- One short foreground generation reservation per invited character.
-- This is not a send permit, payment receipt, transcript or presence feed.
-- send_checked still verifies the snapshot and every existing write constraint.
create schema if not exists warmth_link_private;
revoke all on schema warmth_link_private from public, anon, authenticated, service_role;
create table if not exists warmth_link_private.foreground_turns (
  room_id uuid not null,
  owner_id uuid not null,
  epoch uuid not null,
  guest_key text not null,
  span_end bigint not null,
  fingerprint bytea not null,
  expires_at timestamptz not null,
  primary key (room_id, owner_id),
  foreign key (room_id, owner_id) references public.warmth_link_guests(room_id, owner_id) on delete cascade
);
alter table warmth_link_private.foreground_turns enable row level security;
revoke all on table warmth_link_private.foreground_turns from public, anon, authenticated, service_role;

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
       where (line->>'id')::bigint >= p_origin and line @> '{"me":true,"bot":true}'::jsonb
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
revoke all on function public.warmth_link_begin_turn(uuid,text,uuid,bigint,bigint)
  from public, anon, service_role;
grant execute on function public.warmth_link_begin_turn(uuid,text,uuid,bigint,bigint) to authenticated;
notify pgrst, 'reload schema';

-- One short-lived proof per committed away reply. No second copy of a
-- message, person, persona, balance, or other material from the prompt.
begin;

create table if not exists warmth_link_private.away_receipts(
  ticket uuid primary key,
  message_id bigint not null unique references public.warmth_link_messages(id) on delete cascade,
  expires_at timestamptz not null default clock_timestamp() + interval '10 minutes'
);
create index if not exists warmth_link_away_expiry on warmth_link_private.away_receipts(expires_at);
alter table warmth_link_private.away_receipts enable row level security;
revoke all on warmth_link_private.away_receipts from public,anon,authenticated,service_role;

-- Keep the original implementation (room lock, snapshot, card, consent,
-- safety, cooldown and single-writer checks) as the only writer of messages.
do $move$
begin
  if to_regprocedure('warmth_link_private.warmth_link__away_post(uuid,uuid,uuid,text,bigint,bigint,uuid)') is null then
    alter function public.warmth_link__away_post(uuid,uuid,uuid,text,bigint,bigint,uuid)
      set schema warmth_link_private;
  end if;
end $move$;
revoke all on function warmth_link_private.warmth_link__away_post(uuid,uuid,uuid,text,bigint,bigint,uuid)
  from public,anon,authenticated,service_role;

create or replace function public.warmth_link__away_post(
  p_room uuid,p_owner uuid,p_token uuid,p_body text,p_trigger bigint,p_seen bigint,p_epoch uuid
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare result jsonb;
begin
  result := warmth_link_private.warmth_link__away_post(p_room,p_owner,p_token,p_body,p_trigger,p_seen,p_epoch);
  if result ? 'msg' then
    -- A missing proof rolls back the message as well. The ticket is generated
    -- by away_claim and consumed by this transaction, never chosen by a client.
    insert into warmth_link_private.away_receipts(ticket,message_id)
      values (p_token,(result->'msg'->>'id')::bigint);
    -- Bound the cleanup work and don't wait on another room's cleanup.
    delete from warmth_link_private.away_receipts where ticket in (
      select ticket from warmth_link_private.away_receipts
        where expires_at <= statement_timestamp()
        order by expires_at limit 8 for update skip locked
    );
  end if;
  return result;
end $$;

-- Resolve a lost acknowledgement. Both paths acquire the room lock first.
-- If resolve wins, invalidate only this claim before a late POST can commit.
-- If POST wins, the next statement sees its committed proof. A member can
-- choose a client_id, so the message alone must never constitute proof.
create or replace function public.warmth_link__away_receipt(
  p_room uuid,p_owner uuid,p_token uuid,p_trigger bigint,p_seen bigint
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
begin
  perform 1 from public.warmth_link_rooms where id=p_room for update;
  if exists(
    select from warmth_link_private.away_receipts a
      join public.warmth_link_messages m on m.id=a.message_id
      where a.ticket=p_token and a.expires_at>clock_timestamp()
        and m.room_id=p_room and m.sender_id=p_owner and m.kind='bot'
        and m.client_id='away:'||p_trigger||':'||p_seen
  ) then
    return jsonb_build_object('delivered',true);
  end if;
  perform public.warmth_link__away_release(p_room,p_owner,p_token);
  return jsonb_build_object('delivered',false);
end $$;

revoke all on function
  public.warmth_link__away_post(uuid,uuid,uuid,text,bigint,bigint,uuid),
  public.warmth_link__away_receipt(uuid,uuid,uuid,bigint,bigint)
  from public,anon,authenticated;
grant execute on function
  public.warmth_link__away_post(uuid,uuid,uuid,text,bigint,bigint,uuid),
  public.warmth_link__away_receipt(uuid,uuid,uuid,bigint,bigint)
  to service_role;
notify pgrst,'reload schema';
commit;

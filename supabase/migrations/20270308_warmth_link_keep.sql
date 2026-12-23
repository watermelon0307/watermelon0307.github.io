-- Optional group-only card replacement. The caller can confirm an existing
-- server revision, never supply a local supplement here. No history copy.
begin;
set local lock_timeout = '3s';

-- A lost acknowledgement can be checked without retransmitting the
-- persona. Keep only the id and starting revision of the current change.
alter table warmth_link_private.card_reviews
  add column if not exists refresh_id uuid,
  add column if not exists refresh_from uuid;
create or replace function warmth_link_private.retire_refresh()
returns trigger language plpgsql set search_path='' as $$
begin
  new.refresh_id:=null;
  new.refresh_from:=null;
  return new;
end $$;
revoke all on function warmth_link_private.retire_refresh() from public,anon,authenticated,service_role;
create or replace trigger retire_refresh before update of stamp on warmth_link_private.card_reviews
  for each row when (old.stamp is distinct from new.stamp) execute function warmth_link_private.retire_refresh();

create or replace function public.warmth_link_guest_refresh(
  p_room uuid,p_key text,p_owner uuid,p_epoch uuid,p_expected uuid,p_persona text,p_every boolean,p_receipt uuid
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  previous jsonb;
  roles jsonb;
  items jsonb;
  receipt jsonb;
  saved jsonb;
begin
  -- Acquires the same room, guest, version and card locks as both editors.
  -- Also checks current login/owner, active card and unanimous consent.
  previous:=warmth_link_private.review_profile(p_room,p_key,p_owner,p_epoch,'read',null,null);
  if not exists(select from public.warmth_link_rooms
       where id=p_room and kind='group' and ai_epoch=p_epoch) then
    raise exception 'LINK_FORBIDDEN: 請重新核對群聊與授權';
  end if;
  if p_receipt is null or p_receipt=p_expected then
    raise exception 'LINK_CARD_INPUT: 請重新核對這次更新';
  end if;
  if p_expected is null or (previous->>'version')::uuid is distinct from p_expected or
     previous->>'shared' is distinct from 'true' then
    raise exception 'LINK_CARD_STALE: 群內補充已變更，請先重新核對';
  end if;
  roles:=previous->'profile';
  -- Reconstruct the existing profile writer's input from the locked group,
  -- never from display names. Changing seats or guest identity retires the
  -- epoch. Do not silently discard even one unknown or unvalidated tie.
  with seats as (
    select 'm:'||m.user_id as tag,m.user_id,m.joined_at,null::text as guest
      from public.warmth_link_members m where m.room_id=p_room
    union all
    select 'g:'||m.user_id||':'||g.key,m.user_id,m.joined_at,g.key
      from public.warmth_link_members m join public.warmth_link_guests g
      on g.room_id=m.room_id and g.owner_id=m.user_id
      where m.room_id=p_room and g.owner_id<>p_owner
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'member',s.user_id,'joined',s.joined_at,'guest',s.guest,'tie',t.value))),'[]'::jsonb)
    into items from jsonb_each(roles->'ties') t join seats s on s.tag=t.key;
  if jsonb_array_length(items)<>(select count(*) from jsonb_object_keys(roles->'ties')) then
    raise exception 'LINK_GONE: 群內成員已變更，請重新確認稱呼';
  end if;

  -- Keep the ordinary persona reset trigger in force. Both writes use
  -- existing validation, rate limits and invalidation of pending replies.
  -- An error in either rolls the entire replacement back.
  receipt:=warmth_link_private.review_card(p_room,p_key,p_owner,'share',p_expected,p_persona,p_every);
  saved:=warmth_link_private.review_profile(p_room,p_key,p_owner,p_epoch,'share',
    (receipt->>'version')::uuid,jsonb_build_object('style',roles->'style','ties',items));
  if saved->>'shared' is distinct from 'true' or saved->'profile' is distinct from roles then
    raise exception 'LINK_CARD_STALE: 代答卡未更新，請重新核對群內補充';
  end if;
  update warmth_link_private.card_reviews set refresh_id=p_receipt,refresh_from=p_expected
    where room_id=p_room and owner_id=p_owner and guest_key=p_key and stamp=(saved->>'version')::uuid;
  if not found then raise exception 'LINK_CARD_STALE: 這次更新沒有完成'; end if;
  return receipt||jsonb_build_object('version',saved->'version','shared',true,'epoch',p_epoch);
end $$;

-- A status query has no persona input and cannot enter either write path.
-- An unknown result (including an in-flight write) never proves failure.
create or replace function public.warmth_link_guest_receipt(
  p_room uuid,p_key text,p_owner uuid,p_epoch uuid,p_expected uuid,p_receipt uuid
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  current_profile jsonb;
  matched boolean;
begin
  current_profile:=warmth_link_private.review_profile(p_room,p_key,p_owner,p_epoch,'read',null,null);
  if not exists(select from public.warmth_link_rooms where id=p_room and kind='group' and ai_epoch=p_epoch) then
    raise exception 'LINK_FORBIDDEN: 請重新核對群聊與授權';
  end if;
  select exists(select from warmth_link_private.card_reviews
    where room_id=p_room and owner_id=p_owner and guest_key=p_key and refresh_id=p_receipt
      and refresh_from=p_expected and stamp=(current_profile->>'version')::uuid
      and current_profile->>'shared'='true') into matched;
  return jsonb_build_object('room',p_room,'key',p_key,'owner',p_owner,'epoch',p_epoch,
    'confirmed',matched,'version',current_profile->'version');
end $$;
revoke all on function public.warmth_link_guest_refresh(uuid,text,uuid,uuid,uuid,text,boolean,uuid),
  public.warmth_link_guest_receipt(uuid,text,uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_guest_refresh(uuid,text,uuid,uuid,uuid,text,boolean,uuid),
  public.warmth_link_guest_receipt(uuid,text,uuid,uuid,uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;

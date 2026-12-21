-- The owner may inspect and reconcile only the supplement they explicitly
-- shared with one away card. Keep the same card, membership checks, consent
-- boundary and opaque revision used by guest_review. No history table.
begin;
set local lock_timeout = '3s';

alter table warmth_link_private.card_reviews
  add column if not exists profile_checked boolean not null default false;

-- One writer for both generations of clients. It verifies the membership
-- time of each seat, the guest's actual owner, sizes and content, enforces
-- the write limit and retires a held generation when the profile changes.
do $move$
begin
  if to_regprocedure('warmth_link_private.warmth_link_guest_profile(uuid,text,uuid,jsonb)') is null then
    alter function public.warmth_link_guest_profile(uuid,text,uuid,jsonb) set schema warmth_link_private;
  end if;
end $move$;
revoke all on function warmth_link_private.warmth_link_guest_profile(uuid,text,uuid,jsonb)
  from public,anon,authenticated,service_role;

create or replace function warmth_link_private.review_profile(
  p_room uuid,p_key text,p_owner uuid,p_epoch uuid,p_op text,p_expected uuid,p_profile jsonb
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  me uuid:=public.warmth_link__me();
  rev warmth_link_private.card_reviews;
  card public.warmth_friend_cards;
  epoch uuid;
  supplement jsonb;
  result jsonb;
begin
  if me is null or me is distinct from p_owner or p_key is null then
    raise exception 'LINK_CARD_OWNER: 請確認邀請角色的聯機身分';
  end if;
  -- review_card locks room, roster, revision and card in that order.
  perform warmth_link_private.review_card(p_room,p_key,me,'read',null,null,null);
  select * into strict rev from warmth_link_private.card_reviews
    where room_id=p_room and owner_id=me and guest_key=p_key;
  select ai_epoch into epoch from public.warmth_link_rooms where id=p_room;
  select * into card from public.warmth_friend_cards
    where room_id=p_room and owner_id=me and key=p_key;

  if p_op='legacy' then
    -- A previous client can still withdraw this data. Once a supplement
    -- is reviewed or withdrawn, blind writes cannot put old text back.
    if p_profile is not null and rev.profile_checked then
      raise exception 'LINK_CARD_REVIEW: 請更新餘溫並先核對代答用的群內設定';
    end if;
    result:=warmth_link_private.warmth_link_guest_profile(p_room,p_key,p_epoch,p_profile);
    update warmth_link_private.card_reviews
      set stamp=gen_random_uuid(),profile_checked=profile_checked or p_profile is null
      where room_id=p_room and owner_id=me;
    return result;
  end if;

  if p_op is null or p_op not in ('read','share','clear') or
     (p_op='read')<>(p_expected is null) or (p_op='share')<>(p_profile is not null) then
    raise exception 'LINK_CARD_INPUT: 請確認群內設定的操作';
  end if;
  if p_epoch is null or p_epoch is distinct from epoch or coalesce(card.persona,'')='' or
     public.warmth_link__after(p_room) is null then
    raise exception 'LINK_FORBIDDEN: 請重新核對代答角色與全員授權';
  end if;
  if p_op<>'read' then
    if p_expected is distinct from rev.stamp then
      raise exception 'LINK_CARD_STALE: 這張代答卡已更新，請先核對最新內容';
    end if;
    if p_profile is not null then
      if jsonb_typeof(p_profile) is distinct from 'object' or jsonb_typeof(p_profile->'ties') is distinct from 'array' then
        raise exception 'LINK_BAD: 請檢查群內設定';
      end if;
      if (p_profile-'style'-'ties')<>'{}'::jsonb or octet_length(p_profile::text)>65536 then
        raise exception 'LINK_BAD: 只接受本群的口吻與稱呼';
      end if;
      if exists(select from jsonb_array_elements(p_profile->'ties') i
        where case when jsonb_typeof(i)<>'object' then true
          else (i-'member'-'joined'-'guest'-'tie')<>'{}'::jsonb
            or (i?'guest' and jsonb_typeof(i->'guest')<>'string') end) then
        raise exception 'LINK_BAD: 請檢查成員和稱呼';
      end if;
    end if;
    perform warmth_link_private.warmth_link_guest_profile(p_room,p_key,p_epoch,p_profile);
    update warmth_link_private.card_reviews
      set stamp=gen_random_uuid(),managed=true,profile_checked=true
      where room_id=p_room and owner_id=me returning * into rev;
    select * into strict card from public.warmth_friend_cards
      where room_id=p_room and owner_id=me and key=p_key;
  end if;
  if card.role_epoch=epoch then supplement:=card.group_role; end if;
  -- No persona, transcript, other members' notes, card activity or presence.
  return jsonb_build_object('room',p_room,'owner',me,'key',p_key,'epoch',epoch,
    'version',rev.stamp,'shared',supplement is not null,'profile',supplement);
end $$;
revoke all on function warmth_link_private.review_profile(uuid,text,uuid,uuid,text,uuid,jsonb)
  from public,anon,authenticated,service_role;

create or replace function public.warmth_link_guest_profile(
  p_room uuid,p_key text,p_epoch uuid,p_profile jsonb
) returns jsonb language sql volatile security definer set search_path='' as $$
  select warmth_link_private.review_profile(p_room,p_key,public.warmth_link__me(),p_epoch,'legacy',null,p_profile)
$$;
create or replace function public.warmth_link_profile_review(
  p_room uuid,p_key text,p_owner uuid,p_epoch uuid,p_op text,p_expected uuid default null,p_profile jsonb default null
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
begin
  if p_op='legacy' then raise exception 'LINK_CARD_INPUT: 請先核對群內設定'; end if;
  return warmth_link_private.review_profile(p_room,p_key,p_owner,p_epoch,p_op,p_expected,p_profile);
end $$;
revoke all on function public.warmth_link_guest_profile(uuid,text,uuid,jsonb),
  public.warmth_link_profile_review(uuid,text,uuid,uuid,text,uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_guest_profile(uuid,text,uuid,jsonb),
  public.warmth_link_profile_review(uuid,text,uuid,uuid,text,uuid,jsonb)
  to authenticated;
notify pgrst, 'reload schema';
commit;

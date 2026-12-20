-- The published away card is a snapshot, never a subscription to subsequent
-- private character edits. Keep one opaque revision per invitation. No copy
-- of the text, content digest, reading history or online status in this table.
create table if not exists warmth_link_private.card_reviews(
  room_id uuid not null,
  owner_id uuid not null,
  guest_key text not null,
  stamp uuid not null default gen_random_uuid(),
  managed boolean not null default false,
  primary key(room_id,owner_id),
  foreign key(room_id,owner_id) references public.warmth_link_guests(room_id,owner_id) on delete cascade
);
alter table warmth_link_private.card_reviews enable row level security;
revoke all on warmth_link_private.card_reviews from public,anon,authenticated,service_role;

-- The previous implementation is still the only place that updates the
-- actual card, checks moderation and rate limits, and cancels busy turns.
do $move$
begin
  if to_regprocedure('warmth_link_private.warmth_link_guest_card(uuid,text,text,boolean)') is null then
    alter function public.warmth_link_guest_card(uuid,text,text,boolean) set schema warmth_link_private;
  end if;
end $move$;
revoke all on function warmth_link_private.warmth_link_guest_card(uuid,text,text,boolean)
  from public,anon,authenticated,service_role;

-- Reset even if two rapid replacements change a key back to the original.
create or replace function warmth_link_private.retire_card_review()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from warmth_link_private.card_reviews where room_id=old.room_id and owner_id=old.owner_id;
  return null;
end $$;
revoke all on function warmth_link_private.retire_card_review() from public,anon,authenticated,service_role;
create or replace trigger retire_card_review after update of key on public.warmth_link_guests
  for each row when (old.key is distinct from new.key)
  execute function warmth_link_private.retire_card_review();

create or replace function warmth_link_private.review_card(
  p_room uuid,p_key text,p_owner uuid,p_op text,p_expected uuid,p_persona text,p_every boolean)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  me uuid:=public.warmth_link__me(); rev warmth_link_private.card_reviews;
  card public.warmth_friend_cards; active boolean; proposal text; setting boolean;
  changed boolean; result jsonb;
begin
  if p_owner is distinct from me or p_key is null then
    raise exception 'LINK_CARD_OWNER: 請確認邀請角色的聯機身分'; end if;
  perform public.warmth_link__member(p_room,me);
  perform 1 from public.warmth_link_rooms where id=p_room for update;
  perform public.warmth_link__member(p_room,me);
  perform 1 from public.warmth_link_guests where room_id=p_room and owner_id=me and key=p_key for share;
  if not found then raise exception 'LINK_GONE: 角色已更換或離場'; end if;
  insert into warmth_link_private.card_reviews(room_id,owner_id,guest_key)
    values(p_room,me,p_key) on conflict do nothing;
  select * into strict rev from warmth_link_private.card_reviews
    where room_id=p_room and owner_id=me for update;
  if rev.guest_key<>p_key then raise exception 'LINK_GONE: 角色已更換或離場'; end if;
  select * into card from public.warmth_friend_cards
    where room_id=p_room and owner_id=me and key=p_key for update;
  active:=coalesce(card.persona<>'',false);
  proposal:=btrim(coalesce(p_persona,''),E' \n\r\t');
  setting:=coalesce(p_every,false);

  if p_op='read' then
    if p_persona is not null or p_every is not null or p_expected is not null then
      raise exception 'LINK_CARD_INPUT: 讀取狀態不需要角色資料'; end if;
  else
    if p_op='legacy' then
      -- Old clients may still withdraw. They can never send private edits
      -- to a reviewed invitation or turn it back on after a withdrawal.
      if rev.managed and proposal<>'' then
        if active and card.persona=proposal and card.every=setting then
          return jsonb_build_object('away',true);
        end if;
        raise exception 'LINK_CARD_REVIEW: 請更新網頁並確認代答用的角色卡';
      end if;
    elsif p_op='stop' then
      if p_persona is not null or p_every is not null then
        raise exception 'LINK_CARD_INPUT: 關閉時請勿附加角色資料'; end if;
    elsif p_op in ('share','mode') then
      if rev.stamp is distinct from p_expected then
        raise exception 'LINK_CARD_STALE: 代答設定已更新，請重新核對'; end if;
      if p_every is null then raise exception 'LINK_CARD_INPUT: 請確認接話方式'; end if;
      if p_op='mode' then
        if not active or p_persona is not null then
          raise exception 'LINK_CARD_INPUT: 只能更新現有代答的接話方式'; end if;
        proposal:=card.persona;
      elsif proposal='' or char_length(p_persona)>1200 then
        raise exception 'LINK_CARD_INPUT: 請確認這次分享的人設，最多 1200 字';
      end if;
    else
      raise exception 'LINK_CARD_INPUT: 請確認代答操作';
    end if;
    changed:=active<>(proposal<>'') or
      (active and (card.persona,card.every) is distinct from (proposal,setting));
    if changed then
      result:=warmth_link_private.warmth_link_guest_card(p_room,p_key,nullif(proposal,''),setting);
      active:=(result->>'away')::boolean;
      card.every:=setting;
    end if;
    -- An explicit stop invalidates even a pending first preview. A redundant
    -- quiet clear by an old foreground tab must not invalidate that preview.
    if changed or p_op<>'legacy' then
      update warmth_link_private.card_reviews set stamp=gen_random_uuid(),
        managed=managed or p_op<>'legacy'
        where room_id=p_room and owner_id=me returning * into rev;
    end if;
    if p_op='legacy' then return jsonb_build_object('away',active); end if;
  end if;
  return jsonb_build_object('away',active,'every',active and coalesce(card.every,false),
    'owner',me,'key',p_key,'room',p_room,'version',rev.stamp,'managed',rev.managed);
end $$;
revoke all on function warmth_link_private.review_card(uuid,text,uuid,text,uuid,text,boolean)
  from public,anon,authenticated,service_role;

create or replace function public.warmth_link_guest_card(
  p_room uuid,p_key text,p_persona text default null,p_every boolean default false)
returns jsonb language sql volatile security definer set search_path='' as $$
  select warmth_link_private.review_card(p_room,p_key,public.warmth_link__me(),'legacy',null,p_persona,p_every)
$$;
create or replace function public.warmth_link_guest_review(
  p_room uuid,p_key text,p_owner uuid,p_op text,p_expected uuid default null,
  p_persona text default null,p_every boolean default null)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
begin
  if p_op is null or p_op not in('read','share','mode','stop') then
    raise exception 'LINK_CARD_INPUT: 請選擇代答操作'; end if;
  return warmth_link_private.review_card(p_room,p_key,p_owner,p_op,p_expected,p_persona,p_every);
end $$;
revoke all on function public.warmth_link_guest_card(uuid,text,text,boolean),
  public.warmth_link_guest_review(uuid,text,uuid,text,uuid,text,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_guest_card(uuid,text,text,boolean),
  public.warmth_link_guest_review(uuid,text,uuid,text,uuid,text,boolean) to authenticated;
notify pgrst,'reload schema';

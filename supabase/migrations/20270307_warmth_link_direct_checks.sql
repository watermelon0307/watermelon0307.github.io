-- A directed post already identifies its recipient. Only its author can
-- check that exact receipt. Avoid reading or caching a whole room roster
-- just to route a single question (or an atomic pair) to the away service.
begin;
create or replace function public.warmth_link_direct_checks(p_room uuid,p_ids bigint[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  me uuid:=public.warmth_link__me();
  member public.warmth_link_members;
  cutoff bigint;
  matches jsonb;
begin
  if p_ids is null or cardinality(p_ids) not between 1 and 2 or array_ndims(p_ids)<>1 or
     (select count(distinct n) from unnest(p_ids) n where n between 1 and 9007199254740991)<>cardinality(p_ids) then
    raise exception 'LINK_BAD: 請核對提問編號';
  end if;
  member:=public.warmth_link__member(p_room,me);
  cutoff:=public.warmth_link__after(p_room);
  if cutoff is null then return '[]'::jsonb; end if;

  -- Re-check the immutable destination and membership after consent.
  -- Never expose credentials, presence, private role data or another
  -- member's text. This read neither reserves a turn nor bills anyone.
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'sender',me,
      'owner',g.owner_id,'key',g.key,'name',g.name) order by m.id),'[]'::jsonb)
    into matches
    from public.warmth_link_messages m
    join public.warmth_link_rooms r on r.id=m.room_id and r.kind='group'
    join public.warmth_link_guests g on g.room_id=r.id and g.owner_id<>me and
      m.meta->'to_guest'=jsonb_build_object('owner',g.owner_id,'key',g.key,'name',g.name)
    join public.warmth_friend_cards c on c.room_id=g.room_id and c.owner_id=g.owner_id and c.key=g.key
    join public.warmth_link_members owner on owner.room_id=g.room_id and owner.user_id=g.owner_id
   where m.room_id=p_room and m.id=any(p_ids) and m.sender_id=me and m.kind='text'
     and m.recalled_at is null and m.id>greatest(cutoff,member.cleared_before_id,owner.cleared_before_id)
     and m.created_at>=member.joined_at and m.created_at>=owner.joined_at
     and c.persona<>'' and m.id>c.done_id and not public.warmth_link__is_blocked(me,g.owner_id);
  return matches;
end $$;
revoke all on function public.warmth_link_direct_checks(uuid,bigint[]) from public,anon,service_role;
grant execute on function public.warmth_link_direct_checks(uuid,bigint[]) to authenticated;
notify pgrst,'reload schema';
commit;

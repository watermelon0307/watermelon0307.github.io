-- Bounded, authorized text projection for the browser's in-room finder.
-- The private search term is not an argument. Reuse the existing room,
-- block, recall, date, attachment, clear-history and rate-limit policies.
begin;
set local lock_timeout = '3s';

create or replace function public.warmth_link_history_page(
  p_room uuid,
  p_before bigint default null,
  p_filter text default 'all',
  p_since timestamptz default null,
  p_until timestamptz default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me();
  seat public.warmth_link_members := public.warmth_link__member(p_room,me);
  items jsonb;
  hits jsonb;
begin
  if p_filter is null or p_filter not in ('all','images','files')
     or (p_before is not null and p_before <= 0)
     or (p_since is not null and p_until is not null and p_since >= p_until) then
    raise exception 'LINK_BAD: 請檢查搜尋條件';
  end if;

  items := public.warmth_link_history(p_room,p_before,'',p_filter,p_since,p_until);
  -- Only enrich the permitted rows. Do not project credentials, media, guest
  -- profiles, tool payloads, private notes, card keys or arbitrary metadata.
  select coalesce(jsonb_agg(jsonb_build_object(
      'id',m.id,'at',m.created_at,'kind',m.kind,'body',h.item->'body','edited',h.item->'edited',
      'author',h.item->'author','filename',h.item->'filename',
      'sender',case when m.kind <> 'system' then m.sender_id end
    ) order by m.id desc),'[]'::jsonb)
    into hits
    from jsonb_array_elements(items) as h(item)
    join public.warmth_link_messages m on m.id=(h.item->>'id')::bigint and m.room_id=p_room
    where m.recalled_at is null and m.id>seat.cleared_before_id;
  -- An owner who left and rejoined must not continue an earlier search.
  if not exists(select from public.warmth_link_members a
    where a.room_id=p_room and a.user_id=me and a.joined_at=seat.joined_at
    and a.cleared_before_id=seat.cleared_before_id) then
    raise exception 'LINK_FORBIDDEN: 請重新開啟聊天室';
  end if;
  return jsonb_build_object('rows',hits,'joined',seat.joined_at,'cleared',seat.cleared_before_id);
end $$;

revoke all on function public.warmth_link_history_page(uuid,bigint,text,timestamptz,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_history_page(uuid,bigint,text,timestamptz,timestamptz)
  to authenticated;
notify pgrst, 'reload schema';
commit;

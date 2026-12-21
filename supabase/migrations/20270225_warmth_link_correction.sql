-- Verify a single, visible AI answer and its current seating in one
-- snapshot. The local correction itself never travels to this function.
begin;
set local lock_timeout = '3s';

create or replace function public.warmth_link_correction(
  p_room uuid, p_epoch uuid, p_id bigint, p_key text
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me();
  cutoff bigint;
  host uuid;
  seat public.warmth_link_guests;
  answer public.warmth_link_messages;
  asker uuid;
  roster jsonb;
  guests jsonb;
begin
  perform public.warmth_link__member(p_room,me);
  select owner_id into host from public.warmth_link_rooms
    where id=p_room and kind='group' and ai_epoch=p_epoch;
  if not found then raise exception 'LINK_GONE: 請重新確認群組授權'; end if;
  cutoff := public.warmth_link__after(p_room);
  if cutoff is null or p_id is null or p_id<=cutoff then
    raise exception 'LINK_GONE: 請從全員同意後的新回覆開啟';
  end if;

  select * into seat from public.warmth_link_guests
    where room_id=p_room and owner_id=me and key=p_key;
  if not found then raise exception 'LINK_GONE: 這位角色已經離開或變更'; end if;
  -- The consent cutoff includes every member's cleared boundary. A
  -- previous invitation with a reused key cannot supply an answer.
  select * into answer from public.warmth_link_messages
    where id=p_id and room_id=p_room and kind='bot' and sender_id=me
      and recalled_at is null and created_at>=seat.created_at
      and meta->>'key'=p_key and meta->>'name'=seat.name;
  if not found then raise exception 'LINK_GONE: 請選擇自己帶來的角色的新回覆'; end if;

  -- Never infer the addressee from a name, a quote or an adjacent turn.
  -- Only the server-stamped, still visible explicit question qualifies.
  if jsonb_typeof(answer.meta->'answered')='number' then
    select m.sender_id into asker from public.warmth_link_messages m
      join public.warmth_link_members a on a.room_id=m.room_id and a.user_id=m.sender_id
      where m.id=(answer.meta->>'answered')::bigint and m.id>cutoff and m.id<p_id
        and m.room_id=p_room and m.kind='text' and m.recalled_at is null
        and m.created_at>=a.joined_at and m.created_at>=seat.created_at
        and m.meta->'to_guest'=jsonb_build_object('owner',me,'key',p_key,'name',seat.name);
  end if;

  -- Same order/labels as warmth_link_room, no text, remarks, contacts,
  -- friend codes, avatars, chat history, book, presence or private card.
  select coalesce(jsonb_agg(jsonb_build_object(
      'id',p.id,'nickname',p.nickname,'joined_at',a.joined_at,
      'me',p.id=me,'owner',coalesce(p.id=host,false))
    order by coalesce(p.id=host,false) desc,a.joined_at,p.id),'[]'::jsonb)
    into roster from public.warmth_link_members a join public.warmth_link_profiles p on p.id=a.user_id
    where a.room_id=p_room;
  select coalesce(jsonb_agg(jsonb_build_object(
      'owner',g.owner_id,'key',g.key,'name',g.name,'mine',g.owner_id=me)
    order by g.created_at),'[]'::jsonb)
    into guests from public.warmth_link_guests g where g.room_id=p_room;
  return jsonb_build_object('room',p_room,'epoch',p_epoch,'id',p_id,'owner',me,
    'asker',asker,'members',roster,'guests',guests);
end $$;

revoke all on function public.warmth_link_correction(uuid,uuid,bigint,text) from public,anon,service_role;
grant execute on function public.warmth_link_correction(uuid,uuid,bigint,text) to authenticated;
commit;

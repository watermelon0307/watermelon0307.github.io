-- Authorise the issue of one short-lived ICE credential. This RPC has no
-- access to the signing key. It receives the original caller's JWT, never
-- a service-role token or a user-supplied account. No SDP or media here.
begin;
create or replace function public.warmth_link_voice_route(
  p_kind text,p_room uuid,p_session uuid default null
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  at0 timestamptz;
  allowed boolean:=false;
begin
  if p_room is null or p_kind is null or p_kind not in('direct','air','table')
      or (p_kind='direct')<>(p_session is null) then
    raise exception 'LINK_ROUTE_INPUT: 請確認通話類型與連線編號';
  end if;
  if public.warmth_link__minor(who) then
    raise exception 'LINK_CALL_PROTECTED: 帳號保護已限制即時通話';
  end if;
  at0:=clock_timestamp();
  if p_kind='direct' then
    -- Only during initial call setup. The caller needs to make an offer
    -- first. Only the original invited friend may subsequently answer.
    select exists(
      select from public.warmth_friend_activities a
      join public.warmth_link_rooms r on r.id=a.room_id and r.kind='direct'
      join public.warmth_link_messages m on m.id=a.invite and m.room_id=r.id
      join public.warmth_link_friends f on f.user_id=a.host and f.friend_id=case when a.host=r.a_id then r.b_id else r.a_id end
      join public.warmth_link_friends b on b.user_id=f.friend_id and b.friend_id=a.host
      left join public.warmth_friend_calls c on c.id=a.id
      where a.id=p_room and a.kind in ('voicecall','videocall') and a.phase='lobby'
        and m.created_at+interval '2 minutes'>at0
        and f.created_at<=m.created_at and b.created_at<=m.created_at
        and not public.warmth_link__minor(a.host) and not public.warmth_link__minor(f.friend_id)
        and warmth_link_private.pair_visible(who,a.host,f.friend_id,f.created_at,b.created_at,a.room_id,a.invite,a.kind,a.id)
        and ((who=a.host and c.id is null) or
          (who=f.friend_id and c.offer is not null and c.answer is null and c.expires_at>at0))
    ) into allowed;
  elsif p_kind='table' then
    select exists(
      select from warmth_table_private.games g
      join warmth_table_private.voice v on v.game=g.id and v.pid=who
      where g.id=p_room and g.phase<>'finished' and v.sid=p_session and v.until_at>at0
        and warmth_table_private.ok_member(g.id,who,g.gm)
        and exists(select from warmth_table_private.voice p where p.game=g.id
          and p.pid<>who and p.until_at>at0 and not public.warmth_link__minor(p.pid)
          and warmth_table_private.ok_member(g.id,p.pid,g.gm))
    ) into allowed;
  else
    select exists(
      select from warmth_air_private.shows s
      join warmth_air_private.line v on v.show_id=s.id and v.pid=who
      where s.id=p_room and v.sid=p_session and v.until_at>at0
        and warmth_air_private.phase(s)='live' and s.started+interval '3 hours'>at0
        and warmth_air_private.may_stream(s,who,v.speaks)
        and exists(select from warmth_air_private.line p where p.show_id=s.id
          and p.pid<>who and p.until_at>at0 and (v.speaks or p.speaks)
          and not public.warmth_link__is_blocked(who,p.pid)
          and warmth_air_private.may_stream(s,p.pid,p.speaks))
    ) into allowed;
  end if;
  if allowed is not true then raise exception 'LINK_ROUTE_DENIED: 通話已結束或授權已失效';end if;
  perform public.warmth_link__hit(who,'voice_route',12,interval '10 minutes','請稍後再連線');
  perform public.warmth_link__hit(who,'voice_route_day',120,interval '1 day','今日中繼連線已達上限');
  return jsonb_build_object('v',1,'ticket',gen_random_uuid(),'issued',floor(extract(epoch from clock_timestamp()))::bigint);
end $$;

revoke all on function public.warmth_link_voice_route(text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_voice_route(text,uuid,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;

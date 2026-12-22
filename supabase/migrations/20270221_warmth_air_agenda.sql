-- A viewer-specific schedule, independent of the 30 newest air_list rows.
-- No calendar writes, notifications, invitations or access to real calendars.
create index if not exists air_shift_agenda on warmth_air_private.shifts(partner,show_id)
  where stage in ('asked','ready');
create index if not exists air_host_agenda on warmth_air_private.shows(owner,due,number)
  where started is null and ended is null;

create or replace function public.warmth_link_air_agenda(
  p_me uuid,p_filter text default 'all',p_due timestamptz default null,p_number bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); result jsonb;
begin
  if who is null or who is distinct from p_me then
    raise exception 'LINK_AIR_ACCESS: 請確認目前身分'; end if;
  if p_filter is null or p_filter not in ('all','host','asked','ready') or
    (p_due is null)<>(p_number is null) or not isfinite(p_due) or p_number<1 then
    raise exception 'LINK_AIR_INPUT: 請重新開啟排班行程'; end if;
  -- Restrict before the window count. A conflict must never disclose
  -- another person's schedule or a programme this viewer can no longer join.
  with relevant as (
    select s.id,s.number,s.due,s.owner,s.title,s.room,'host'::text as role
    from warmth_air_private.shows s
    where s.owner=who and s.ended is null and s.started is null
      and s.due>statement_timestamp()-interval '1 day'
      and warmth_air_private.allowed(s,who)
    union all
    select s.id,s.number,s.due,s.owner,s.title,s.room,a.stage
    from warmth_air_private.shifts a
    join warmth_air_private.shows s on s.id=a.show_id
    join warmth_air_private.crew c on c.consent=a.consent and c.host=s.owner and c.room=s.room
      and c.partner=who and c.agreed
    where a.partner=who and a.stage in ('asked','ready') and (a.stage='ready' or s.due>statement_timestamp())
      and s.ended is null and s.started is null and s.due>statement_timestamp()-interval '1 day'
      and warmth_air_private.duet_ok(s,who)
  ), appointments as (
    select a.*,r.name,
      count(*) filter(where a.role in ('ready','host')) over (
        partition by floor(extract(epoch from a.due)/60)) >
        case when a.role='asked' then 0 else 1 end as overlap
    from relevant a join public.warmth_link_rooms r on r.id=a.room and r.kind='group' and r.owner_id=a.owner
  ), page as (
    select * from appointments where (p_filter='all' or role=p_filter)
      and (p_due is null or (due,number)>(p_due,p_number))
      order by due,number limit 13
  ), items as (
    select * from page order by due,number limit 12
  )
  select jsonb_build_object('v',1,'me',who,'filter',p_filter,'now',statement_timestamp(),
    'more',(select count(*)>12 from page),
    'items',coalesce(jsonb_agg(jsonb_build_object(
      'id',i.id,'title',i.title,'name',i.name,'due',i.due,'number',i.number::text,
      'role',i.role,'presenter',public.warmth_link__name(i.owner),'overlap',i.overlap)
      order by i.due,i.number),'[]'::jsonb)) into result
  from items i;
  return result;
end $$;
revoke all on function public.warmth_link_air_agenda(uuid,text,timestamptz,bigint) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_agenda(uuid,text,timestamptz,bigint) to authenticated;

-- Advertise this optional projection to updated clients without fetching
-- the schedule during normal group browsing or changing legacy paging.
create or replace function public.warmth_link_air_list(p_room uuid default null,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); rooms jsonb; shows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'host',r.owner_id=who,
    'crew',warmth_air_private.crew_pairs(r.id,who,null))
    order by r.last_at desc,r.id),'[]'::jsonb) into rooms from public.warmth_link_members m
    join public.warmth_link_rooms r on r.id=m.room_id where m.user_id=who and r.kind='group';
  select coalesce(jsonb_agg(warmth_air_private.cover(q::warmth_air_private.shows,who) order by q.number desc),'[]'::jsonb) into shows
    from (select s.* from warmth_air_private.shows s join warmth_air_private.audience a on a.show_id=s.id
      where a.pid=who and (p_room is null or s.room=p_room) and (p_before is null or s.number<p_before)
        and warmth_air_private.allowed(s,who) order by s.number desc limit 30) q;
  return jsonb_build_object('agenda',1,'rooms',rooms,'shows',shows,'now',clock_timestamp());
end $$;

revoke all on function public.warmth_link_air_list(uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_list(uuid,bigint) to authenticated;
notify pgrst,'reload schema';

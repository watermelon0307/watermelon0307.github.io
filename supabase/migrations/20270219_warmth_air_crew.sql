-- A private, two-way shortlist for text presenters. No auto-invitations or
-- persistent broadcast privileges. A desk is always granted by air_duet.
create table if not exists warmth_air_private.crew (
  room uuid not null,
  host uuid not null,
  partner uuid not null,
  source uuid not null,
  agreed boolean not null default false,
  consent uuid not null default gen_random_uuid() unique,
  primary key(room,partner),
  foreign key(room,host) references public.warmth_link_members(room_id,user_id) on delete cascade,
  foreign key(room,partner) references public.warmth_link_members(room_id,user_id) on delete cascade,
  foreign key(host,partner) references public.warmth_link_friends(user_id,friend_id) on delete cascade,
  foreign key(partner,host) references public.warmth_link_friends(user_id,friend_id) on delete cascade,
  foreign key(source,partner) references warmth_air_private.duets(show_id,partner) on delete cascade,
  check(host<>partner)
);
alter table warmth_air_private.crew enable row level security;
revoke all on warmth_air_private.crew from public,anon,authenticated,service_role;
create index if not exists air_crew_friend on warmth_air_private.crew(host,partner);
create index if not exists air_crew_seat on warmth_air_private.crew(source,partner);
create unique index if not exists air_crew_once on warmth_air_private.actions(show_id,actor) where act='crew_ask';

-- Deleting or disabling a relationship terminates consent permanently.
-- Natural desk closure only cancels *unanswered* requests. An approved
-- shortlist remains available until either party withdraws.
create or replace function warmth_air_private.forget_crew()
returns trigger language plpgsql security definer set search_path='' as $$
declare a uuid; b uuid;
begin
  if tg_table_name='warmth_link_rooms' then
    delete from warmth_air_private.crew c where c.room=new.id;
  elsif tg_table_name='duets' then
    delete from warmth_air_private.crew c where c.source=new.show_id and c.partner=new.partner and not c.agreed;
  elsif tg_table_name='audience' then
    delete from warmth_air_private.crew c using warmth_air_private.shows s
      where s.id=new.show_id and c.room=s.room and c.partner=new.pid;
  else
    if tg_table_name='warmth_link_blocks' then
      a:=new.user_id; b:=new.blocked_id;
    else
      a:=old.user_id; b:=old.friend_id;
    end if;
    delete from warmth_air_private.crew c where (c.host,c.partner)=(a,b) or (c.host,c.partner)=(b,a);
  end if;
  return null;
end $$;
revoke all on function warmth_air_private.forget_crew() from public,anon,authenticated,service_role;
drop trigger if exists air_crew_host on public.warmth_link_rooms;
create trigger air_crew_host after update of owner_id on public.warmth_link_rooms
  for each row when(old.owner_id is distinct from new.owner_id) execute function warmth_air_private.forget_crew();
drop trigger if exists air_crew_close on warmth_air_private.duets;
create trigger air_crew_close after update of closed on warmth_air_private.duets
  for each row when(new.closed is not null) execute function warmth_air_private.forget_crew();
drop trigger if exists air_crew_mute on warmth_air_private.audience;
create trigger air_crew_mute after update of muted on warmth_air_private.audience
  for each row when(new.muted) execute function warmth_air_private.forget_crew();
drop trigger if exists air_crew_disable on public.warmth_link_friends;
create trigger air_crew_disable after update of messages_on,invites_on on public.warmth_link_friends
  for each row when(not new.messages_on or not new.invites_on) execute function warmth_air_private.forget_crew();
drop trigger if exists air_crew_block on public.warmth_link_blocks;
create constraint trigger air_crew_block after insert on public.warmth_link_blocks
  deferrable initially deferred for each row execute function warmth_air_private.forget_crew();

-- Project names afresh, and only on the two sides of the relationship.
-- The lobby contains approved contacts only. Pending requests expire with
-- the accepted text seat and are only visible in that live programme.
create or replace function warmth_air_private.crew_pairs(group_id uuid,who uuid,live_id uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id',c.partner,'owner',c.host,'source',c.source,'key',c.consent,'agreed',c.agreed,
      'name',public.warmth_link__name(case when who=c.host then c.partner else c.host end))
      order by c.agreed desc,c.partner),'[]'::jsonb)
    from warmth_air_private.crew c
    join public.warmth_link_rooms r on r.id=c.room and r.owner_id=c.host and r.kind='group'
    join public.warmth_link_friends a on a.user_id=c.host and a.friend_id=c.partner and a.messages_on and a.invites_on
    join public.warmth_link_friends b on b.user_id=c.partner and b.friend_id=c.host and b.messages_on and b.invites_on
    where c.room=group_id and who in(c.host,c.partner)
      and not public.warmth_link__is_blocked(c.host,c.partner)
      and (c.agreed or (c.source=live_id and exists(
        select from warmth_air_private.duets d where d.show_id=c.source and d.partner=c.partner
          and d.accepted is not null and d.closed is null and d.expires>statement_timestamp())))
      and (live_id is null or exists(
        select from warmth_air_private.shows s where s.id=live_id and s.room=c.room and s.owner=c.host
          and warmth_air_private.phase(s)='live' and warmth_air_private.duet_ok(s,c.partner)))
$$;
create or replace function warmth_air_private.crew_view(s warmth_air_private.shows,who uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare pairs jsonb; eligible boolean:=false;
begin
  if warmth_air_private.phase(s)<>'live' or not warmth_air_private.allowed(s,who)
     or not exists(select from public.warmth_link_rooms r where r.id=s.room and r.owner_id=s.owner)
    then return '{}'::jsonb; end if;
  pairs:=warmth_air_private.crew_pairs(s.room,who,s.id);
  if who<>s.owner and pairs='[]'::jsonb then
    eligible:=exists(select from warmth_air_private.duets d where d.show_id=s.id and d.partner=who and
      d.accepted is not null and d.closed is null and d.expires>statement_timestamp())
      and not exists(select from warmth_air_private.actions a where a.actor=who and a.show_id=s.id and a.act='crew_ask')
      and warmth_air_private.duet_ok(s,who);
  end if;
  return jsonb_build_object('crew',jsonb_build_object('v',1,'pairs',pairs,'eligible',eligible));
end $$;
revoke all on function warmth_air_private.crew_pairs(uuid,uuid,uuid),
  warmth_air_private.crew_view(warmth_air_private.shows,uuid) from public,anon,authenticated,service_role;

create or replace function warmth_air_private.cover(s warmth_air_private.shows,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',s.id,'number',s.number,'title',s.title,'mode',s.mode,
    'room',s.room,'name',r.name,'owner',s.owner,'host',s.owner=who,
    'presenter',public.warmth_link__name(s.owner),'phase',warmth_air_private.phase(s),'due',s.due,
    'started',s.started,'ended',case when s.ended is not null then s.ended
      when warmth_air_private.phase(s)='ended' then s.started+interval '3 hours' end,
    'duet',warmth_air_private.duet_view(s,who),
    'mix',case when warmth_air_private.phase(s)='live' and warmth_air_private.allowed(s,who)
      then warmth_air_private.mix_view(s) end,
    'poll',warmth_air_private.poll_view(s,who))
    || warmth_air_private.crew_view(s,who)
    || case when warmth_air_private.phase(s)='ended' then '{"bookmarks":1}'::jsonb else '{}'::jsonb end
    from public.warmth_link_rooms r where r.id=s.room
$$;
revoke all on function warmth_air_private.cover(warmth_air_private.shows,uuid) from public,anon,authenticated,service_role;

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
  return jsonb_build_object('rooms',rooms,'shows',shows,'now',clock_timestamp());
end $$;

revoke all on function public.warmth_link_air_list(uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_list(uuid,bigint) to authenticated;

-- Ask once per accepted seat. Approve only while that same seat is live.
-- Removing an approved pair never confers or ends permission on the current
-- desk. Both sides can remove it from the lobby even when nothing is live.
create or replace function public.warmth_link_air_crew(
  p_show uuid,p_nonce uuid,p_me uuid,p_op text,p_peer uuid,p_key uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); s warmth_air_private.shows;
  d warmth_air_private.duets; pair warmth_air_private.crew;
  sig bytea; prior jsonb;
begin
  if who is null or who is distinct from p_me then raise exception 'LINK_AIR_ACCESS: 請確認目前身分'; end if;
  if p_show is null or p_nonce is null or p_peer is null or p_key is null or
    p_op is null or p_op not in ('ask','keep','drop') then
    raise exception 'LINK_AIR_INPUT: 請核對本次操作'; end if;
  sig:=sha256(convert_to(jsonb_build_array('air_crew',p_show,p_me,p_op,p_peer,p_key)::text,'UTF8'));
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  select * into s from warmth_air_private.shows where id=p_show for update;
  if not found or who not in (s.owner,p_peer) or p_peer=s.owner or
     not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 已無法使用本場節目'; end if;
  if (p_op='ask' and who<>p_peer) or (p_op='keep' and who<>s.owner) then
    raise exception 'LINK_AIR_DESK: 請由本人核對'; end if;
  if prior is not null then return prior; end if;

  perform 1 from public.warmth_link_rooms r where r.id=s.room and r.kind='group' and r.owner_id=s.owner for share;
  if not found then raise exception 'LINK_AIR_CREW: 群組已有變更'; end if;
  perform 1 from public.warmth_link_members m where m.room_id=s.room and m.user_id in (s.owner,p_peer)
    order by m.user_id for share;
  perform 1 from public.warmth_link_friends f
    where (f.user_id=s.owner and f.friend_id=p_peer) or (f.user_id=p_peer and f.friend_id=s.owner)
    order by f.user_id for share;
  if not warmth_air_private.duet_ok(s,p_peer) then raise exception 'LINK_AIR_CREW: 搭檔資格已變更'; end if;

  if p_op<>'drop' then
    select * into d from warmth_air_private.duets a where a.show_id=s.id and a.partner=p_peer for update;
    if not found or d.accepted is null or d.closed is not null or d.expires<=clock_timestamp() or
       warmth_air_private.phase(s)<>'live' or s.started+interval '3 hours'<=clock_timestamp() then
      raise exception 'LINK_AIR_DESK: 本次主持席已失效'; end if;
    perform public.warmth_link__hit(who,'air_action',36,interval '1 minute','請稍後再試');
  end if;

  if p_op='ask' then
    if d.ticket<>p_key or exists(select from warmth_air_private.actions a
       where a.show_id=s.id and a.actor=who and a.act='crew_ask') then
      raise exception 'LINK_AIR_CREW: 本場只能提出一次'; end if;
    -- A seat can also expire with no close action. Never inherit a pending
    -- request from an earlier programme, or replace an approved contact.
    delete from warmth_air_private.crew c where c.room=s.room and c.partner=who and not c.agreed
      and not exists(select from warmth_air_private.shows a join warmth_air_private.duets u on u.show_id=a.id
        where a.id=c.source and u.partner=who and u.closed is null and u.expires>clock_timestamp()
          and warmth_air_private.phase(a)='live');
    insert into warmth_air_private.crew(room,host,partner,source) values(s.room,s.owner,who,s.id)
      on conflict (room,partner) do nothing;
    if not found then raise exception 'LINK_AIR_CREW: 已有班底紀錄'; end if;
  else
    select * into pair from warmth_air_private.crew c where c.room=s.room and c.source=s.id and
      c.host=s.owner and c.partner=p_peer and c.consent=p_key for update;
    if not found then raise exception 'LINK_AIR_CREW: 這筆紀錄已變更'; end if;
    if p_op='keep' then
      if pair.agreed then raise exception 'LINK_AIR_CREW: 已經確認'; end if;
      if (select count(*) from warmth_air_private.crew c where c.room=s.room and c.agreed)>=12 then
        raise exception 'LINK_AIR_CREW_FULL: 每個群組最多十二位常駐搭檔'; end if;
      update warmth_air_private.crew set agreed=true,consent=gen_random_uuid() where consent=p_key;
    else
      delete from warmth_air_private.crew where consent=p_key;
    end if;
  end if;

  -- A private receipt and a refresh for the two parties only. No post,
  -- edition bump or shared sequence allocation. No implied invitation.
  insert into warmth_air_private.actions(actor,nonce,show_id,act,seq,digest)
    values(who,p_nonce,s.id,'crew_'||p_op,s.rev,sig);
  perform public.warmth_link__wake(array[s.owner,p_peer],'air');
  return jsonb_build_object('id',s.id,'rev',s.rev,'duplicate',false);
end $$;
revoke all on function public.warmth_link_air_crew(uuid,uuid,uuid,text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_crew(uuid,uuid,uuid,text,uuid,uuid) to authenticated;
notify pgrst,'reload schema';

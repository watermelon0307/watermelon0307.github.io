-- A group garden survives an outing. One plant per member at each of six
-- stations. No free text, real-world location, profile copy or visit log.
begin;

create table if not exists warmth_coast_private.plants(
  room uuid not null,
  owner_id uuid not null,
  station smallint not null check(station between 0 and 5),
  species smallint not null check(species between 0 and 2),
  mark uuid not null default gen_random_uuid(),
  primary key(room,owner_id,station),
  foreign key(room,owner_id) references public.warmth_link_members(room_id,user_id) on delete cascade
);

-- Snapshot the opening cohort rather than sharing old choices with future
-- members. Both leaving the group and blocking someone retire visibility.
create table if not exists warmth_coast_private.garden_readers(
  room uuid not null,
  owner_id uuid not null,
  station smallint not null,
  viewer uuid not null,
  primary key(room,viewer,owner_id,station),
  foreign key(room,owner_id,station) references warmth_coast_private.plants(room,owner_id,station) on delete cascade,
  foreign key(room,viewer) references public.warmth_link_members(room_id,user_id) on delete cascade
);
create index if not exists coast_garden_owner on warmth_coast_private.garden_readers(room,owner_id,station);
create index if not exists coast_garden_pair on warmth_coast_private.garden_readers(viewer,owner_id);
alter table warmth_coast_private.plants enable row level security;
alter table warmth_coast_private.garden_readers enable row level security;
revoke all on warmth_coast_private.plants,warmth_coast_private.garden_readers
  from public,anon,authenticated,service_role;

-- Serialize only writes affecting a given planter. Without this ordering
-- an uncommitted reader row can escape a concurrent block's cleanup and
-- reappear after unblocking. Reads and ordinary movement take no such lock.
create or replace function warmth_coast_private.garden_lock(pid uuid)
returns void language sql volatile set search_path='' as $$
  select pg_advisory_xact_lock(hashtextextended('warmth:coast:garden:'||pid::text,0))
$$;

create or replace function warmth_coast_private.retire_garden()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='warmth_link_blocks' then
    perform warmth_coast_private.garden_lock(least(new.user_id,new.blocked_id));
    perform warmth_coast_private.garden_lock(greatest(new.user_id,new.blocked_id));
    delete from warmth_coast_private.garden_readers
    where (viewer=new.user_id and owner_id=new.blocked_id)
       or (viewer=new.blocked_id and owner_id=new.user_id);
  else
    delete from warmth_coast_private.plants where room=old.room_id and owner_id=old.user_id;
    delete from warmth_coast_private.garden_readers where room=old.room_id and viewer=old.user_id;
  end if;
  return null;
end $$;
drop trigger if exists coast_garden_block on public.warmth_link_blocks;
create trigger coast_garden_block after insert on public.warmth_link_blocks
  for each row execute function warmth_coast_private.retire_garden();
drop trigger if exists coast_garden_rejoin on public.warmth_link_members;
create trigger coast_garden_rejoin after update of joined_at on public.warmth_link_members
  for each row when (old.joined_at is distinct from new.joined_at) execute function warmth_coast_private.retire_garden();

-- One compact row per occupied platform, in station order. The last field
-- is the viewer's choice or -1. No owner identifiers or receipt tokens.
create or replace function warmth_coast_private.garden_of(rid uuid,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('version',1,'beds',coalesce(jsonb_agg(
    jsonb_build_array(station,bells,stars,iris,mine) order by station),'[]'::jsonb))
  from (
    select p.station,count(*) filter (where p.species=0) bells,
      count(*) filter (where p.species=1) stars,count(*) filter (where p.species=2) iris,
      coalesce(max(p.species) filter (where p.owner_id=who),-1) mine
    from warmth_coast_private.garden_readers a
    join warmth_coast_private.plants p using(room,owner_id,station)
    where a.room=rid and a.viewer=who
      -- Two indexed anti-joins avoid re-entering a definer function for
      -- each plant during every movement and presence refresh.
      and not exists(select from public.warmth_link_blocks b
        where b.user_id=who and b.blocked_id=p.owner_id)
      and not exists(select from public.warmth_link_blocks b
        where b.blocked_id=who and b.user_id=p.owner_id)
    group by p.station
  ) counts
$$;

-- Include the viewer-specific garden in the existing city delta cursor.
create or replace function warmth_coast_private.view_of(
  o warmth_coast_private.outings,who uuid,own warmth_coast_private.passes,known text)
returns jsonb language plpgsql stable set search_path='' as $$
declare ids uuid[]; roster jsonb; body jsonb; cursor_id text; ts timestamptz:=clock_timestamp();
begin
  if not warmth_coast_private.valid(o,who) or own.sid is null or not warmth_coast_private.matches(own) or own.until_at<=ts or o.until_at<=ts then
    raise exception 'LINK_COAST_GONE: 同行已結束'; end if;
  ids:=array_append(warmth_coast_private.audience(o,who,true),who);
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',s.pid,'name',coalesce(nullif(a.nick,''),p.nickname),'host',s.pid=o.host,
    'face',s.face,'cell',coalesce(s.island,s.cell),
    'gesture',case when s.gestured+interval '6 seconds'>ts then s.gesture end,
    'gestured',case when s.gestured+interval '6 seconds'>ts then s.gestured end,
    'meet',case when s.meet_until>ts and s.island is null then
      jsonb_build_object('turn',s.meet_id,'area',s.meet_area,'until',s.meet_until) end,
    'aid',case when s.aid_until>ts and (o.repairs & (1<<s.aid))=0 then
      jsonb_build_object('turn',s.aid_id,'job',s.aid,'until',s.aid_until) end,
    'relay',case when s.signal_until>ts and (o.done & (1<<s.job))=0 then
      jsonb_build_object('id',s.turn_id,'job',s.job,'pattern',s.symbols,'until',s.signal_until) end))
    order by s.pid),'[]'::jsonb) into roster
  from warmth_coast_private.passes s
    join public.warmth_link_profiles p on p.id=s.pid
    join public.warmth_link_members a on a.room_id=o.room and a.user_id=s.pid and a.joined_at=s.joined
    where s.outing=o.id and s.pid=any(ids) and s.until_at>ts
      and (s.island is null)=(own.island is null)
      and s.badge=warmth_coast_private.tag(s.outing,s.pid,coalesce(nullif(a.nick,''),p.nickname));
  body:=jsonb_build_object('players',roster,'done',o.done,'gallery',warmth_coast_private.gallery(o.room,ts),
    'harbor',jsonb_build_object('inside',own.island is not null,'plan',warmth_coast_private.isle_version(),'done',o.repairs));
  if own.island is null then
    body:=body||jsonb_build_object('garden',warmth_coast_private.garden_of(o.room,who),
      'meet',jsonb_strip_nulls(jsonb_build_object(
      'version',1,'stamps',own.meet_stamps,
      'readyAt',case when own.meet_started+interval '4 seconds'>ts
        then own.meet_started+interval '4 seconds' end)));
  end if;
  cursor_id:=encode(sha256(convert_to(body::text,'UTF8')),'hex');
  return jsonb_build_object('id',o.id,'me',who,'plan',o.plan,'generation',own.generation,
      'start',o.opened,'until',o.until_at,'now',ts,'lease',own.until_at,'seq',own.seq,'nonce',own.nonce,
      'cursor',cursor_id)||
    case when known=cursor_id then jsonb_build_object('same',true) else body end;
end $$;

-- Lobby receipts belong to this membership alone. They are omitted when empty.
create or replace function public.warmth_link_coast_list()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); items jsonb;
begin
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'room',r.id,'name',r.name,'host',r.owner_id=who,
    'myPlants',(select jsonb_agg(jsonb_build_array(b.station,b.species,b.mark) order by b.station)
      from warmth_coast_private.plants b where b.room=r.id and b.owner_id=who),
    'outing',case when o.id is not null and warmth_coast_private.valid(o,who) then
      jsonb_build_object('id',o.id,'until',o.until_at,'generation',s.generation,
        'asName',warmth_coast_private.label(r.id,who),
        'badge',warmth_coast_private.tag(o.id,who,warmth_coast_private.label(r.id,who)),
        'inside',coalesce(s.until_at>statement_timestamp() and warmth_coast_private.matches(s),false)) end))
    order by r.last_at desc,r.id),'[]'::jsonb) into items
  from public.warmth_link_members a
    join public.warmth_link_rooms r on r.id=a.room_id and r.kind='group'
    left join warmth_coast_private.outings o on o.room=r.id and o.closed is null
    left join warmth_coast_private.passes s on s.outing=o.id and s.pid=who
    where a.user_id=who;
  return jsonb_build_object('me',who,'plan',warmth_coast_private.version(),'rooms',items,'now',statement_timestamp());
end $$;

-- Planting uses the same live lease, lock order, nonce and monotone
-- sequence as walking. A delayed retry never replants a withdrawn flower.
create or replace function public.warmth_link_coast_plant(
  p_actor uuid,p_id uuid,p_sid uuid,p_generation int,p_seq int,p_nonce uuid,p_op text,p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  o warmth_coast_private.outings; s warmth_coast_private.passes;
  ts timestamptz; fingerprint bytea; stop_id integer; area integer; flower integer;
begin
  if p_actor is distinct from who or p_seq is null or p_seq not between 1 and 1000000
     or p_nonce is null or p_op is distinct from 'plant'
     or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>128 then
    raise exception 'LINK_COAST_INPUT: 請確認要種的花';end if;
  area:=public.warmth_link__int(p_data,'area',0,5);
  flower:=public.warmth_link__int(p_data,'species',0,2);
  if area is null or flower is null or p_data<>jsonb_build_object('area',area,'species',flower,'confirm',true) then
    raise exception 'LINK_COAST_INPUT: 請確認要種的花和車站';end if;
  fingerprint:=sha256(convert_to(jsonb_build_array(p_op,p_data)::text,'UTF8'));
  perform warmth_coast_private.garden_lock(who);
  select * into o from warmth_coast_private.outings where id=p_id for update;
  select * into s from warmth_coast_private.passes where outing=p_id and pid=who for update;
  perform warmth_coast_private.check_pass(o,who,p_sid,p_generation,s);
  if s.seq=p_seq and s.nonce=p_nonce and s.receipt=fingerprint then
    return warmth_coast_private.view_of(o,who,s,null)||jsonb_build_object('duplicate',true);
  end if;
  if s.seq+1<>p_seq or s.nonce=p_nonce then raise exception 'LINK_COAST_SEQ: 請重新讀取位置';end if;
  ts:=clock_timestamp();
  stop_id:=warmth_coast_private.nearby(s.cell);
  if s.island is not null or stop_id is distinct from area*8 then
    raise exception 'LINK_COAST_PATH: 請先抵達這一站的月臺';end if;
  if s.moved+interval '160 milliseconds'>ts then
    raise exception 'LINK_COAST_SLOW: 等上一個動作完成';end if;
  -- Pin the exact group memberships until the viewer snapshot is stored.
  -- Fail fast if a concurrent leave or rejoin is changing a membership.
  begin
    perform 1 from public.warmth_link_members a
      join warmth_coast_private.passes v on v.pid=a.user_id and v.joined=a.joined_at
      where a.room_id=o.room and v.outing=o.id order by a.user_id for share of a nowait;
  exception when lock_not_available then
    raise exception 'LINK_COAST_SLOW: 群組成員正在變更，請稍後再試';
  end;
  perform warmth_coast_private.check_pass(o,who,p_sid,p_generation,s);
  perform public.warmth_link__hit(who,'coast_plant',12,interval '1 minute','稍後再種花');
  insert into warmth_coast_private.plants(room,owner_id,station,species)
    values(o.room,who,area,flower) on conflict do nothing;
  if not found then raise exception 'LINK_GARDEN_GROWN: 你已在本站種過花';end if;
  insert into warmth_coast_private.garden_readers(room,owner_id,station,viewer)
    select o.room,who,area,u from unnest(array_append(warmth_coast_private.audience(o,who,false),who)) u;
  update warmth_coast_private.passes set moved=ts,seq=p_seq,nonce=p_nonce,receipt=fingerprint
    where outing=p_id and pid=who returning * into s;
  perform public.warmth_link__wake(warmth_coast_private.audience(o,who,true),'coast');
  return warmth_coast_private.view_of(o,who,s,null);
end $$;

-- A member can always withdraw their own contribution in the lobby.
-- No active outing or host permission is required. Compare the private
-- planting receipt, never just the species: a stale sheet must not remove
-- a newer planting at the same station. A repeated removal is harmless.
create or replace function public.warmth_link_coast_uproot(
  p_actor uuid,p_room uuid,p_area int,p_mark uuid,p_confirm boolean)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); current_mark uuid;
begin
  if p_actor is distinct from who or p_confirm is not true or p_mark is null
     or p_area is null or p_area not between 0 and 5 then
    raise exception 'LINK_COAST_INPUT: 請確認要收回的花';end if;
  perform 1 from public.warmth_link_members m join public.warmth_link_rooms r on r.id=m.room_id
    where m.user_id=who and m.room_id=p_room and r.kind='group' for key share of m;
  if not found then raise exception 'LINK_COAST_ACCESS: 請重新確認群組';end if;
  select mark into current_mark from warmth_coast_private.plants
    where room=p_room and owner_id=who and station=p_area for update;
  if not found then return jsonb_build_object('removed',true,'duplicate',true);end if;
  if current_mark<>p_mark then raise exception 'LINK_COAST_STALE: 這一站已重新種植，請重新核對';end if;
  -- Wake only active viewers who could see this exact planting on shore.
  -- A pulse carries no actor, station, choice or withdrawal receipt.
  perform public.warmth_link__wake(array(
    select s.pid from warmth_coast_private.outings o
    join warmth_coast_private.passes s on s.outing=o.id and s.island is null
    join warmth_coast_private.garden_readers a on a.room=o.room and a.viewer=s.pid
      and a.owner_id=who and a.station=p_area
    where o.room=p_room and o.closed is null and o.until_at>statement_timestamp()
      and s.pid=any(warmth_coast_private.audience(o,who,true))
  ),'coast');
  delete from warmth_coast_private.plants where room=p_room and owner_id=who and station=p_area and mark=p_mark;
  return jsonb_build_object('removed',true);
end $$;

revoke all on function warmth_coast_private.garden_lock(uuid),
  warmth_coast_private.retire_garden(),warmth_coast_private.garden_of(uuid,uuid),
  warmth_coast_private.view_of(warmth_coast_private.outings,uuid,warmth_coast_private.passes,text)
  from public,anon,authenticated,service_role;
revoke all on function public.warmth_link_coast_plant(uuid,uuid,uuid,int,int,uuid,text,jsonb),
  public.warmth_link_coast_uproot(uuid,uuid,int,uuid,boolean),public.warmth_link_coast_list()
  from public,anon,service_role;
grant execute on function public.warmth_link_coast_plant(uuid,uuid,uuid,int,int,uuid,text,jsonb),
  public.warmth_link_coast_uproot(uuid,uuid,int,uuid,boolean),public.warmth_link_coast_list()
  to authenticated;
notify pgrst,'reload schema';
commit;

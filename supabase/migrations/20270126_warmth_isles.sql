-- WARMTH WORLD / 渡星群島. A group-owned exhibition with explicit,
-- short-lived participation. No chat, device coordinates, models or media.
create schema if not exists warmth_isles_private;
revoke all on schema warmth_isles_private from public, anon, authenticated, service_role;

-- Fixed slots and assets. Never store a URL, file name or executable payload.
create or replace function warmth_isles_private.recipe(b jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
begin
  if b is null or jsonb_typeof(b)<>'object' or octet_length(b::text)>720 then return false; end if;
  if b-array['v','sky','style','props']<>'{}'::jsonb or
    b->'v' is distinct from '1'::jsonb or
    (b->'sky')::text is null or (b->'sky')::text !~ '^[0-3]$' or
    (b->'style')::text is null or (b->'style')::text !~ '^[0-3]$' or
    jsonb_typeof(b->'props') is distinct from 'array' then return false; end if;
  return jsonb_array_length(b->'props')=30 and
    not exists(select from jsonb_array_elements(b->'props') i where i::text !~ '^[0-8]$');
end $$;

-- The same grid is used for top-down, 3D and headset controls.
-- Zero is the central island, then north, east, south, west.
create or replace function warmth_isles_private.tile(x integer,z integer)
returns integer language plpgsql immutable set search_path='' as $$
declare a int; b int; i int;
begin
  if x is null or z is null or x not between -31 and 31 or z not between -31 and 31 then return -1; end if;
  for i in 0..4 loop
    a:=x-case i when 2 then 23 when 4 then -23 else 0 end;
    b:=z-case i when 1 then -23 when 3 then 23 else 0 end;
    if greatest(abs(a),abs(b))<=8 and abs(a)+abs(b)<=12 then
      if greatest(abs(a),abs(b))<=1 or (abs(a)=5 and abs(b)=4)
        or (a=3 and b=-6) or (a=-3 and b=6) then return -1; end if;
      return i;
    end if;
  end loop;
  if (abs(x)<=1 and abs(z) between 9 and 14) or (abs(z)<=1 and abs(x) between 9 and 14) then return 5; end if;
  return -1;
end $$;

create or replace function warmth_isles_private.lamp(x integer,z integer)
returns integer language plpgsql immutable set search_path='' as $$
declare i integer:=warmth_isles_private.tile(x,z);
begin
  if i not between 0 and 4 then return -1; end if;
  if abs(x-case i when 2 then 23 when 4 then -23 else 0 end)+
     abs(z-case i when 1 then -23 when 3 then 23 else 0 end)<=3 then return i; end if;
  return -1;
end $$;

create table if not exists warmth_isles_private.maps (
  id uuid primary key default gen_random_uuid(),
  room uuid not null references public.warmth_link_rooms(id) on delete cascade,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  ticket uuid not null,
  layout jsonb not null check(warmth_isles_private.recipe(layout)),
  lit integer not null default 0 check(lit between 0 and 31),
  opened timestamptz not null default clock_timestamp(),
  until_at timestamptz not null default clock_timestamp()+interval '30 days',
  closed timestamptz,
  unique(owner,ticket)
);
create unique index if not exists isles_active on warmth_isles_private.maps(room) where closed is null;
create index if not exists isles_grant on warmth_isles_private.maps(owner,until_at);

-- One row per eligible profile per map. Each new admission increments
-- generation. A leave/expiry followed by a delayed packet cannot re-enter.
create table if not exists warmth_isles_private.seats (
  map uuid not null references warmth_isles_private.maps on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  joined timestamptz not null,
  generation integer not null default 0,
  sid uuid,
  lease timestamptz,
  avatar int check(avatar between 0 and 23),
  x int,
  z int,
  seq bigint not null default 0,
  digest bytea,
  moved timestamptz,
  wave integer check(wave between 0 and 5),
  wave_at timestamptz,
  primary key(map,pid),
  check((lease is null and sid is null and x is null and z is null and avatar is null)
      or (lease is not null and sid is not null and avatar is not null and warmth_isles_private.tile(x,z)>=0))
);
create index if not exists isles_seat on warmth_isles_private.seats(pid,map);
create index if not exists isles_live on warmth_isles_private.seats(map,lease) where lease is not null;
create index if not exists isles_expiry on warmth_isles_private.seats(lease,map,pid) where lease is not null;
alter table warmth_isles_private.maps enable row level security;
alter table warmth_isles_private.seats enable row level security;

create or replace function warmth_isles_private.valid(m warmth_isles_private.maps,p uuid)
returns boolean language sql stable set search_path='' as $$
  select m.id is not null and m.closed is null and m.until_at>statement_timestamp()
    and exists(select from public.warmth_link_rooms r
      join warmth_isles_private.seats s on s.map=m.id and s.pid=m.owner
      join public.warmth_link_members a on a.room_id=r.id and a.user_id=m.owner and a.joined_at=s.joined
      where r.id=m.room and r.kind='group' and r.owner_id=m.owner)
    and (p=m.owner or (not public.warmth_link__is_blocked(m.owner,p) and exists(
      select from warmth_isles_private.seats s
        join public.warmth_link_members a on a.room_id=m.room and a.user_id=s.pid and a.joined_at=s.joined
      where s.map=m.id and s.pid=p)))
$$;

create or replace function warmth_isles_private.peers(m warmth_isles_private.maps,p uuid,live boolean)
returns uuid[] language sql stable set search_path='' as $$
  select coalesce(array_agg(s.pid order by s.pid),'{}'::uuid[]) from warmth_isles_private.seats s
    join public.warmth_link_members a on a.room_id=m.room and a.user_id=s.pid and a.joined_at=s.joined
    where s.map=m.id and s.pid<>p and (not live or s.lease>statement_timestamp())
      and not public.warmth_link__is_blocked(m.owner,s.pid) and not public.warmth_link__is_blocked(p,s.pid)
$$;

create or replace function warmth_isles_private.trim(m warmth_isles_private.maps)
returns void language sql volatile set search_path='' as $$
  update warmth_isles_private.seats s set sid=null,lease=null,avatar=null,x=null,z=null,
    digest=null,moved=null,wave=null,wave_at=null
    where s.map=m.id and s.sid is not null and
      (s.lease<=clock_timestamp() or not warmth_isles_private.valid(m,s.pid));
  -- On a later admission or renewal, also forget stranded positions from
  -- inactive rooms. Never wait for a competing writer in another room.
  with stale as (
    select o.map,o.pid from warmth_isles_private.seats o
      where o.lease<=statement_timestamp() and o.map<>m.id
      order by o.lease,o.map,o.pid limit 48 for update skip locked
  )
  update warmth_isles_private.seats s set sid=null,lease=null,avatar=null,x=null,z=null,
    digest=null,moved=null,wave=null,wave_at=null
    from stale o where s.map=o.map and s.pid=o.pid and s.lease<=statement_timestamp()
$$;

-- The lobby is opt-in and does not include participant names or coordinates.
create or replace function public.warmth_link_isles_list()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); rooms jsonb;
begin
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',r.id,'name',r.name,'host',r.owner_id=who,
    'space',case when m.id is not null and warmth_isles_private.valid(m,who) then jsonb_build_object(
      'id',m.id,'generation',s.generation,'lit',m.lit,'sky',m.layout->'sky','style',m.layout->'style',
      'until',m.until_at,'inside',coalesce(s.lease>statement_timestamp(),false)) end))
      order by r.last_at desc,r.id),'[]'::jsonb) into rooms
    from public.warmth_link_members a join public.warmth_link_rooms r on r.id=a.room_id and r.kind='group'
      left join warmth_isles_private.maps m on m.room=r.id and m.closed is null
      left join warmth_isles_private.seats s on s.map=m.id and s.pid=who
    where a.user_id=who;
  return jsonb_build_object('rooms',rooms,'now',clock_timestamp());
end $$;

create or replace function public.warmth_link_isles_create(p_room uuid,p_ticket uuid,p_layout jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); m warmth_isles_private.maps; audience uuid[];
begin
  if p_ticket is null or not warmth_isles_private.recipe(p_layout) then
    raise exception 'LINK_ISLES_INPUT: 地圖格式不符'; end if;
  perform pg_advisory_xact_lock(hashtextextended('isles:open:'||who::text,0));
  perform 1 from public.warmth_link_rooms where id=p_room and kind='group' and owner_id=who for update;
  if not found then raise exception 'LINK_ISLES_ACCESS: 請由群主開啟地圖'; end if;
  perform public.warmth_link__member(p_room,who);
  select * into m from warmth_isles_private.maps where owner=who and ticket=p_ticket;
  if found then
    if m.room<>p_room or m.layout<>p_layout then
      raise exception 'LINK_ISLES_REUSE: 請勿重用操作編號'; end if;
    if not warmth_isles_private.valid(m,who) then raise exception 'LINK_ISLES_ACCESS: 場次已結束'; end if;
    return jsonb_build_object('id',m.id,'room',m.room,'duplicate',true);
  end if;
  select * into m from warmth_isles_private.maps where room=p_room and closed is null for update;
  if found then
    if warmth_isles_private.valid(m,who) then
      raise exception 'LINK_ISLES_OPEN: 群組已有場次'; end if;
    update warmth_isles_private.maps set closed=clock_timestamp() where id=m.id;
    delete from warmth_isles_private.seats where map=m.id;
  end if;
  perform public.warmth_link__hit(who,'isles_open',8,interval '1 day','今日的開島次數已滿');
  insert into warmth_isles_private.maps(room,owner,ticket,layout)
    values(p_room,who,p_ticket,p_layout) returning * into m;
  insert into warmth_isles_private.seats(map,pid,joined)
    select m.id,a.user_id,a.joined_at from public.warmth_link_members a
    where a.room_id=p_room and not public.warmth_link__is_blocked(who,a.user_id);
  audience:=warmth_isles_private.peers(m,who,false);
  if coalesce(cardinality(audience),0)<1 or not warmth_isles_private.valid(m,who) then
    raise exception 'LINK_ISLES_EMPTY: 至少需要一位可受邀的群友'; end if;
  perform public.warmth_link__wake(audience,'isles');
  return jsonb_build_object('id',m.id,'room',m.room);
end $$;

-- A different cursor is produced after a name, gesture, membership, position,
-- lamp or privacy change. The participant token is never returned.
create or replace function warmth_isles_private.pack(m warmth_isles_private.maps,who uuid,mine warmth_isles_private.seats,known text)
returns jsonb language plpgsql stable set search_path='' as $$
declare roster jsonb; ids uuid[]; stamp text; c jsonb;
begin
  ids:=array_append(warmth_isles_private.peers(m,who,true),who);
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',s.pid,'name',coalesce(nullif(a.nick,''),p.nickname),'avatar',s.avatar,
    'x',s.x,'z',s.z,'host',s.pid=m.owner,
    'wave',case when s.wave_at+interval '6 seconds'>statement_timestamp() then s.wave end,
    'at',case when s.wave_at+interval '6 seconds'>statement_timestamp() then s.wave_at end))
    order by s.pid),'[]'::jsonb) into roster
  from warmth_isles_private.seats s
    join public.warmth_link_profiles p on p.id=s.pid
    join public.warmth_link_members a on a.room_id=m.room and a.user_id=s.pid and a.joined_at=s.joined
  where s.map=m.id and s.pid=any(ids) and s.lease>statement_timestamp();
  stamp:=md5(jsonb_build_array(m.id,mine.generation,m.lit,roster)::text);
  c:=jsonb_build_object('id',m.id,'room',m.room,'now',clock_timestamp(),'until',m.until_at,'lease',mine.lease,
    'generation',mine.generation,'seq',mine.seq,'cursor',stamp);
  if stamp=known then return c||jsonb_build_object('same',true); end if;
  return c||jsonb_build_object('layout',m.layout,'lit',m.lit,'people',roster,
    'owner',m.owner,'host',who=m.owner,'me',who);
end $$;

create or replace function public.warmth_link_isles_enter(p_map uuid,p_sid uuid,p_generation int,p_avatar int)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); m warmth_isles_private.maps; mine warmth_isles_private.seats;
  ts timestamptz;
begin
  if p_generation is null or p_generation not between 0 and 1000000 or p_avatar is null
    or p_avatar not between 0 and 23 or p_sid is null then raise exception 'LINK_ISLES_INPUT: 請選擇化身'; end if;
  select * into m from warmth_isles_private.maps where id=p_map for update;
  if not warmth_isles_private.valid(m,who) then raise exception 'LINK_ISLES_ACCESS: 地圖已關閉或無法進入'; end if;
  perform warmth_isles_private.trim(m);
  select * into mine from warmth_isles_private.seats where map=p_map and pid=who for update;
  ts:=clock_timestamp();
  if not found or ts>=m.until_at then raise exception 'LINK_ISLES_ACCESS: 地圖已關閉或無法進入'; end if;
  if mine.sid=p_sid and mine.lease>ts and mine.generation=p_generation+1 then
    if mine.avatar<>p_avatar then raise exception 'LINK_ISLES_REUSE: 請勿重用操作編號'; end if;
    return warmth_isles_private.pack(m,who,mine,null)||jsonb_build_object('duplicate',true);
  end if;
  if mine.lease>ts then raise exception 'LINK_ISLES_SEAT: 請先離開原本的座位'; end if;
  if mine.generation<>p_generation then raise exception 'LINK_ISLES_STALE: 請重新確認場次'; end if;
  if (select count(*) from warmth_isles_private.seats where map=m.id and lease>ts)>=8 then
    raise exception 'LINK_ISLES_FULL: 場次已有八人'; end if;
  perform public.warmth_link__hit(who,'isles_enter',36,interval '10 minutes','進入太頻繁，請稍後再試');
  update warmth_isles_private.maps set until_at=ts+interval '30 days' where id=m.id returning * into m;
  update warmth_isles_private.seats set generation=generation+1,seq=0,sid=p_sid,lease=ts+interval '40 seconds',
    x=0,z=4,avatar=p_avatar,digest=null,moved=null,wave=null,wave_at=null
    where map=m.id and pid=who returning * into mine;
  perform public.warmth_link__wake(warmth_isles_private.peers(m,who,true),'isles');
  return warmth_isles_private.pack(m,who,mine,null);
end $$;

-- Refresh is read-only. It cannot renew a lease by keeping a hidden tab open.
create or replace function public.warmth_link_isles_state(p_map uuid,p_sid uuid,p_known text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); m warmth_isles_private.maps; mine warmth_isles_private.seats;
begin
  select * into m from warmth_isles_private.maps where id=p_map;
  if not warmth_isles_private.valid(m,who) then raise exception 'LINK_ISLES_ACCESS: 地圖已關閉或無法進入'; end if;
  select * into mine from warmth_isles_private.seats where map=p_map and pid=who and sid=p_sid and lease>clock_timestamp();
  if not found then raise exception 'LINK_ISLES_GONE: 已經離場'; end if;
  return warmth_isles_private.pack(m,who,mine,p_known);
end $$;

create or replace function public.warmth_link_isles_act(
  p_map uuid,p_sid uuid,p_seq bigint,p_op text,p_x int default null,p_z int default null,p_code int default null)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); m warmth_isles_private.maps; mine warmth_isles_private.seats;
  at0 timestamptz; sig bytea; kind text:=p_op; changed boolean:=false;
begin
  if p_sid is null or p_seq is null or p_seq not between 1 and 2147483647 or kind is null or
    kind not in ('move','wave','light','keep') or
    (kind='move' and (p_code is not null or warmth_isles_private.tile(p_x,p_z)<0)) or
    (kind<>'move' and (p_x is not null or p_z is not null)) or
    (kind='wave' and (p_code is null or p_code not between 0 and 5)) or
    (kind='light' and (p_code is null or p_code not between 0 and 4)) or
    (kind='keep' and p_code is not null) then
    raise exception 'LINK_ISLES_INPUT: 請選擇可抵達的地點與有效動作'; end if;
  sig:=sha256(convert_to(jsonb_build_array(kind,p_x,p_z,p_code)::text,'UTF8'));
  select * into m from warmth_isles_private.maps where id=p_map for update;
  if not warmth_isles_private.valid(m,who) then raise exception 'LINK_ISLES_ACCESS: 地圖已關閉或無法進入'; end if;
  select * into mine from warmth_isles_private.seats where map=p_map and pid=who and sid=p_sid for update;
  at0:=clock_timestamp();
  if not found or mine.lease<=at0 or m.until_at<=at0 then raise exception 'LINK_ISLES_GONE: 已經離場'; end if;
  if p_seq=mine.seq then
    if mine.digest is distinct from sig then raise exception 'LINK_ISLES_REUSE: 請勿重用操作編號'; end if;
    return warmth_isles_private.pack(m,who,mine,null)||jsonb_build_object('duplicate',true);
  end if;
  if p_seq<>mine.seq+1 then raise exception 'LINK_ISLES_STALE: 請先重新取得目前進度'; end if;
  if kind='move' then
    if mine.moved+interval '750 milliseconds'>at0 then raise exception 'LINK_ISLES_SOON: 走慢一點'; end if;
    changed:=(mine.x,mine.z) is distinct from (p_x,p_z);
    mine.x:=p_x; mine.z:=p_z; mine.moved:=at0;
  elsif kind='wave' then
    if mine.wave_at+interval '4 seconds'>at0 then raise exception 'LINK_ISLES_SOON: 請稍後再送出表情'; end if;
    mine.wave:=p_code; mine.wave_at:=at0; changed:=true;
  elsif kind='light' then
    if p_code<>warmth_isles_private.lamp(mine.x,mine.z) then
      raise exception 'LINK_ISLES_DISTANCE: 要先到地標旁'; end if;
    if (m.lit & (1<<p_code))=0 then
      update warmth_isles_private.maps set lit=lit | (1<<p_code) where id=m.id returning * into m;
      changed:=true;
    else
      return warmth_isles_private.pack(m,who,mine,null)||jsonb_build_object('litAlready',true);
    end if;
  elsif mine.lease>at0+interval '31 seconds' then
    raise exception 'LINK_ISLES_SOON: 暫時不需要續期';
  end if;
  if kind='keep' then perform warmth_isles_private.trim(m); end if;
  update warmth_isles_private.seats set x=mine.x,z=mine.z,moved=mine.moved,wave=mine.wave,wave_at=mine.wave_at,
    lease=at0+interval '40 seconds',seq=p_seq,digest=sig where map=m.id and pid=who returning * into mine;
  if changed then perform public.warmth_link__wake(warmth_isles_private.peers(m,who,true),'isles'); end if;
  return warmth_isles_private.pack(m,who,mine,null);
end $$;

-- An active visitor can follow an eligible ANGEL FM show in the same
-- group. Project only original score cues. No voice, feed, roster, comments,
-- handles or credentials travel through this endpoint.
create or replace function public.warmth_link_isles_music(p_map uuid,p_sid uuid,p_show uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); m warmth_isles_private.maps; shows jsonb;
begin
  select * into m from warmth_isles_private.maps where id=p_map;
  if not warmth_isles_private.valid(m,who) or not exists(
    select from warmth_isles_private.seats p where p.map=p_map and p.pid=who and p.sid=p_sid
      and p.lease>clock_timestamp()) then raise exception 'LINK_ISLES_ACCESS: 已經離場'; end if;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',s.id,'title',s.title,
    'track',e.track,'seq',e.seq,'cue',e.cue)) order by s.number desc),'[]'::jsonb) into shows
    from warmth_air_private.shows s
    left join warmth_air_private.entries e on e.show_id=s.id and e.seq=s.music and not e.hidden
      and e.actor=any(warmth_air_private.visible(s,who))
      and e.kind='play' and e.track in ('paper','signal','orbit')
      and e.cue+interval '48 seconds'>statement_timestamp()
    where s.room=m.room and (p_show is null or s.id=p_show)
      and warmth_air_private.phase(s)='live' and warmth_air_private.allowed(s,who);
  return jsonb_build_object('map',m.id,'shows',shows,'now',clock_timestamp());
end $$;

-- Allow a profile to clear only its own specific presence even after access
-- was revoked. The same acknowledgement is sent for non-existent rooms.
create or replace function public.warmth_link_isles_leave(p_map uuid,p_sid uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); m warmth_isles_private.maps;
begin
  select * into m from warmth_isles_private.maps where id=p_map for update;
  update warmth_isles_private.seats set sid=null,lease=null,x=null,z=null,avatar=null,wave=null,wave_at=null,
    digest=null,moved=null where map=p_map and pid=who and sid=p_sid;
  if found and warmth_isles_private.valid(m,who) then
    perform public.warmth_link__wake(warmth_isles_private.peers(m,who,true),'isles');
  end if;
  return jsonb_build_object('left',true);
end $$;

create or replace function public.warmth_link_isles_close(p_map uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); m warmth_isles_private.maps;
begin
  select * into m from warmth_isles_private.maps where id=p_map and owner=who for update;
  if not found then raise exception 'LINK_ISLES_ACCESS: 無法關閉地圖'; end if;
  if m.closed is not null then return jsonb_build_object('closed',true,'duplicate',true); end if;
  if not warmth_isles_private.valid(m,who) then raise exception 'LINK_ISLES_ACCESS: 無法關閉地圖'; end if;
  perform public.warmth_link__wake(warmth_isles_private.peers(m,who,false),'isles');
  update warmth_isles_private.maps set closed=clock_timestamp() where id=p_map;
  delete from warmth_isles_private.seats where map=p_map;
  return jsonb_build_object('closed',true);
end $$;

revoke all on all tables in schema warmth_isles_private from public, anon, authenticated, service_role;
revoke all on all functions in schema warmth_isles_private from public, anon, authenticated, service_role;
revoke all on function
  public.warmth_link_isles_list(),public.warmth_link_isles_create(uuid,uuid,jsonb),
  public.warmth_link_isles_enter(uuid,uuid,int,int),public.warmth_link_isles_state(uuid,uuid,text),
  public.warmth_link_isles_act(uuid,uuid,bigint,text,int,int,int),
  public.warmth_link_isles_music(uuid,uuid,uuid),public.warmth_link_isles_leave(uuid,uuid),public.warmth_link_isles_close(uuid)
  from public,anon,service_role;
grant execute on function
  public.warmth_link_isles_list(),public.warmth_link_isles_create(uuid,uuid,jsonb),
  public.warmth_link_isles_enter(uuid,uuid,int,int),public.warmth_link_isles_state(uuid,uuid,text),
  public.warmth_link_isles_act(uuid,uuid,bigint,text,int,int,int),
  public.warmth_link_isles_music(uuid,uuid,uuid),public.warmth_link_isles_leave(uuid,uuid),public.warmth_link_isles_close(uuid)
  to authenticated;
notify pgrst, 'reload schema';

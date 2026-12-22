-- The group owns a wall, not a list of visitors. No text, names, artwork
-- from a device, presence or geolocation data are part of the wall.
create table if not exists warmth_coast_private.walls (
  room uuid primary key references public.warmth_link_rooms(id) on delete cascade,
  active boolean not null,
  epoch uuid not null default gen_random_uuid(),
  revision bigint not null default 1 check(revision>0)
);
create table if not exists warmth_coast_private.panels (
  room uuid not null references warmth_coast_private.walls(room) on delete cascade,
  panel int not null check(panel between 0 and 6),
  cycle int not null check((panel<6 and cycle=0) or (panel=6 and cycle>0)),
  strips int[] not null check(array_ndims(strips)=1 and array_lower(strips,1)=1 and
    cardinality(strips)=5 and array_position(strips,null) is null and -1<=all(strips) and 31>=all(strips)),
  primary key(room,panel,cycle)
);
-- Only the author can query a receipt, by its original nonce. Membership
-- removal also removes the receipts. Neither is required to keep a panel.
create table if not exists warmth_coast_private.fittings (
  room uuid not null references warmth_coast_private.walls(room) on delete cascade,
  pid uuid not null,
  nonce uuid not null,
  epoch uuid not null,
  digest bytea not null,
  at_time timestamptz not null default clock_timestamp(),
  primary key(pid,nonce),
  foreign key(room,pid) references public.warmth_link_members(room_id,user_id) on delete cascade
);
create index if not exists coast_fit_room on warmth_coast_private.fittings(room,pid);
create index if not exists coast_fit_expiry on warmth_coast_private.fittings(at_time);
alter table warmth_coast_private.walls enable row level security;
alter table warmth_coast_private.panels enable row level security;
alter table warmth_coast_private.fittings enable row level security;
revoke all on warmth_coast_private.walls,warmth_coast_private.panels,warmth_coast_private.fittings
  from public,anon,authenticated,service_role;

create or replace function warmth_coast_private.pulse_day(at_time timestamptz)
returns integer language sql immutable strict set search_path='' as $$
  select ($1 at time zone 'Asia/Taipei')::date-date '2000-01-01'
$$;
create or replace function warmth_coast_private.glass_design(panel int,cycle int)
returns integer[] language plpgsql immutable strict set search_path='' as $$
declare
  -- Original pixel motifs. Values are five-bit rows, high bit on the left.
  designs constant integer[][] := array[
    [14,31,21,31,10],
    [4,14,31,4,12],
    [4,31,14,10,17],
    [4,12,14,31,14],
    [4,14,31,4,4],
    [4,14,10,14,31],
    [10,31,31,14,4],
    [4,21,14,4,4],
    [27,14,4,14,27],
    [31,17,21,17,31],
    [4,14,21,4,31],
    [15,17,19,17,15],
    [24,20,19,17,31],
    [31,8,4,2,31],
    [4,14,21,14,4],
    [4,14,31,14,4],
    [8,12,14,31,10],
    [0,4,10,17,31],
    [17,27,21,17,17],
    [1,7,31,7,1],
    [31,21,31,21,31],
    [4,21,31,21,4],
    [0,10,31,17,14],
    [27,31,14,4,0],
    [31,17,4,17,31],
    [10,31,14,4,14],
    [31,4,31,4,31],
    [7,13,25,17,31],
    [27,21,17,10,4],
    [17,31,21,31,17],
    [4,14,31,21,27],
    [4,10,21,14,31]
  ];
  amount int:=array_length(designs,1)-6;
  sel int; shape int[]; rotated int[];
begin
  if panel between 0 and 5 and cycle=0 then sel:=panel+1;
  elsif panel=6 and cycle>0 then sel:=7+cycle%amount;
  else raise exception 'LINK_GLASS_INPUT: 請核對櫥窗'; end if;
  shape:=array(select designs[sel][i] from generate_series(1,5) i);
  for turn in 1..((cycle/amount)%4) loop
    rotated:=array[0,0,0,0,0];
    for y in 1..5 loop
      for x in 1..5 loop
        rotated[x]:=rotated[x] | (((shape[y]>>(5-x))&1)<<(y-1));
      end loop;
    end loop;
    shape:=rotated;
  end loop;
  return shape;
end $$;
create or replace function warmth_coast_private.glass_hints(strips int[])
returns jsonb language plpgsql immutable strict set search_path='' as $$
declare
  out_hints jsonb:='[]'; n int; runs int[]; v int;
begin
  for ln in 1..10 loop
    runs:='{}'; n:=0;
    for i in 1..5 loop
      if ln<=5 then v:=(strips[ln]>>(5-i))&1; else v:=(strips[i]>>(10-ln))&1; end if;
      if v=1 then n:=n+1;
      elsif n>0 then runs:=array_append(runs,n); n:=0; end if;
    end loop;
    if n>0 or cardinality(runs)=0 then runs:=array_append(runs,n); end if;
    out_hints:=out_hints||jsonb_build_array(runs);
  end loop;
  return out_hints;
end $$;

-- If a block is lifted between two refreshes, a previously reviewed
-- submission must still be invalid. Rotate only the guest's grant. No
-- direction, time or block identifier is recorded.
create table if not exists warmth_coast_private.seals (
  room uuid not null references warmth_coast_private.walls(room) on delete cascade,
  pid uuid not null,
  salt uuid not null default gen_random_uuid(),
  primary key(room,pid),
  foreign key(room,pid) references public.warmth_link_members(room_id,user_id) on delete cascade
);
alter table warmth_coast_private.seals enable row level security;
revoke all on warmth_coast_private.seals from public,anon,authenticated,service_role;
create or replace function warmth_coast_private.retire_wall_permit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into warmth_coast_private.seals(room,pid)
    select w.room,m.user_id from public.warmth_link_members m
      join public.warmth_link_rooms r on r.id=m.room_id
      join warmth_coast_private.walls w on w.room=m.room_id
      where m.user_id in (new.user_id,new.blocked_id) and m.user_id<>r.owner_id
        and r.owner_id in (new.user_id,new.blocked_id)
    on conflict(room,pid) do update set salt=excluded.salt;
  return new;
end $$;
drop trigger if exists coast_wall_retire on public.warmth_link_blocks;
create trigger coast_wall_retire after insert on public.warmth_link_blocks
  for each row execute function warmth_coast_private.retire_wall_permit();

-- Each visit to the workshop depends on *current* membership. The grant
-- also binds the reviewed group label, membership incarnation and owner.
create or replace function warmth_coast_private.wall_scope(rid uuid,who uuid)
returns jsonb language plpgsql stable strict set search_path='' as $$
declare leader uuid; title text; joined timestamptz; w warmth_coast_private.walls; permit text; seal uuid;
begin
  select r.owner_id,r.name,m.joined_at into leader,title,joined from public.warmth_link_rooms r
    join public.warmth_link_members m on m.room_id=r.id and m.user_id=who
    where r.id=rid and r.kind='group' and exists(
      select from public.warmth_link_members a where a.room_id=r.id and a.user_id=r.owner_id);
  if not found or (leader<>who and public.warmth_link__is_blocked(leader,who)) then
    raise exception 'LINK_GLASS_ACCESS: 目前沒有街區權限'; end if;
  select * into w from warmth_coast_private.walls where room=rid;
  select salt into seal from warmth_coast_private.seals where room=rid and pid=who;
  permit:=encode(sha256(convert_to(jsonb_build_array(rid,who,leader,title,extract(epoch from joined),w.epoch,seal)::text,'UTF8')),'hex');
  return jsonb_build_object('me',who,'room',rid,'name',title,'host',leader=who,'created',w.room is not null,
    'active',coalesce(w.active,false),'revision',coalesce(w.revision,0),'permit',permit);
end $$;

create or replace function warmth_coast_private.wall_transfer()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.owner_id is distinct from old.owner_id then
    update warmth_coast_private.walls set active=false,epoch=gen_random_uuid(),revision=revision+1 where room=old.id;
  end if;
  return new;
end $$;
drop trigger if exists coast_wall_transfer on public.warmth_link_rooms;
create trigger coast_wall_transfer after update of owner_id on public.warmth_link_rooms
  for each row when (old.owner_id is distinct from new.owner_id)
  execute function warmth_coast_private.wall_transfer();

-- At most seven current strips-of-five and the previous seven rotating
-- windows. No membership ids other than the reader's, no action history.
create or replace function public.warmth_link_coast_glass(
  p_actor uuid,p_room uuid,p_known text default null,p_nonce uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); scope jsonb; stamp text; ack boolean:=false;
  ts timestamptz:=clock_timestamp(); day_no int:=warmth_coast_private.pulse_day(ts);
  series jsonb; archive jsonb;
begin
  if p_actor is distinct from who or p_room is null then raise exception 'LINK_GLASS_ACCESS: 請確認身分'; end if;
  scope:=warmth_coast_private.wall_scope(p_room,who);
  if p_nonce is not null then
    select exists(select from warmth_coast_private.fittings f join warmth_coast_private.walls w
      on f.room=w.room and f.epoch=w.epoch where f.room=p_room and f.pid=who and f.nonce=p_nonce
      and f.at_time>ts-interval '24 hours') into ack;
  end if;
  stamp:=encode(sha256(convert_to(jsonb_build_array(scope->'permit',scope->'revision',day_no)::text,'UTF8')),'hex');
  scope:=scope||jsonb_build_object('now',ts,'day',day_no,'cursor',stamp,
    'until',(date '2000-01-01'+(day_no+1))::timestamp at time zone 'Asia/Taipei',
    'ack',case when ack then p_nonce end);
  if p_known=stamp then return scope||jsonb_build_object('same',true); end if;
  if scope->'active'='false'::jsonb then return scope; end if;
  select jsonb_agg(jsonb_build_object('rows',coalesce(p.strips,array[-1,-1,-1,-1,-1]),
    'clues',warmth_coast_private.glass_hints(warmth_coast_private.glass_design(s.i,s.tick))) order by s.i)
    into series from (select i,case when i=6 then day_no else 0 end tick from generate_series(0,6) i) s
      left join warmth_coast_private.panels p on p.room=p_room and p.panel=s.i and p.cycle=s.tick;
  select coalesce(jsonb_agg(jsonb_build_object('day',p.cycle,'rows',p.strips) order by p.cycle desc),'[]'::jsonb)
    into archive from warmth_coast_private.panels p where p.room=p_room and p.panel=6
      and p.cycle between day_no-7 and day_no-1;
  return scope||jsonb_build_object('panels',series,'archive',archive);
end $$;

create or replace function public.warmth_link_coast_fit(
  p_actor uuid,p_room uuid,p_permit text,p_nonce uuid,p_action text,p_data jsonb,p_confirm boolean)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); scope jsonb; prev warmth_coast_private.fittings; w warmth_coast_private.walls;
  board int; tick int; before_rows int[]; answer int[]; x int; changed boolean:=false; value text;
  ts timestamptz; day_no int; fingerprint bytea; peers uuid[];
begin
  if p_actor is distinct from who or p_room is null or p_nonce is null or p_confirm is not true
    or p_permit is null or length(p_permit)<>64 or p_action is null or p_action not in ('start','pause','fit')
    or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>180 then
    raise exception 'LINK_GLASS_INPUT: 請明確確認這次操作'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coast_glass:'||who::text,0));
  -- Lock in the same order as a change of owner. This serializes the
  -- first opening with a transfer, while allowing unrelated rooms to run.
  perform 1 from public.warmth_link_rooms r where r.id=p_room and r.kind='group' and exists(
    select from public.warmth_link_members a where a.room_id=r.id and a.user_id=who) for update of r;
  if not found then raise exception 'LINK_GLASS_ACCESS: 目前沒有街區權限'; end if;
  perform 1 from public.warmth_link_members where room_id=p_room and user_id=who for share;
  select * into w from warmth_coast_private.walls where room=p_room for update;
  scope:=warmth_coast_private.wall_scope(p_room,who);
  ts:=clock_timestamp(); day_no:=warmth_coast_private.pulse_day(ts);
  fingerprint:=sha256(convert_to(jsonb_build_array(p_permit,p_room,p_action,p_data)::text,'UTF8'));
  select * into prev from warmth_coast_private.fittings where pid=who and nonce=p_nonce;
  if found then
    if prev.room<>p_room or prev.digest<>fingerprint or prev.epoch is distinct from w.epoch
        or prev.at_time<=ts-interval '24 hours' then raise exception 'LINK_GLASS_STALE: 請重新核對街區'; end if;
    return public.warmth_link_coast_glass(who,p_room,null,p_nonce)||jsonb_build_object('duplicate',true);
  end if;
  if p_permit is distinct from scope->>'permit' then raise exception 'LINK_GLASS_STALE: 請重新核對街區'; end if;
  if p_action in ('start','pause') then
    if p_data<>'{}'::jsonb or scope->'host' is distinct from 'true'::jsonb then
      raise exception 'LINK_GLASS_HOST: 只有群主能啟用或暫停'; end if;
    if coalesce(w.active,false)=(p_action='start') then raise exception 'LINK_GLASS_STALE: 請重新核對街區'; end if;
    perform public.warmth_link__hit(who,'coast_switch',12,interval '10 minutes','請稍後再開關街區');
    insert into warmth_coast_private.walls(room,active) values(p_room,p_action='start')
      on conflict(room) do update set active=excluded.active,epoch=gen_random_uuid(),
        revision=warmth_coast_private.walls.revision+1 returning * into w;
    changed:=true;
  else
    if w.active is not true then raise exception 'LINK_GLASS_STALE: 請重新核對街區'; end if;
    if (p_data-array['panel','day','rows'])<>'{}'::jsonb
      or jsonb_typeof(p_data->'panel') is distinct from 'number' or (p_data->>'panel')!~'^[0-6]$'
      or jsonb_typeof(p_data->'day') is distinct from 'number' or (p_data->>'day')!~'^(0|[1-9][0-9]{0,6})$'
      or jsonb_typeof(p_data->'rows') is distinct from 'array' then
      raise exception 'LINK_GLASS_INPUT: 請核對圖案與日期'; end if;
    board:=(p_data->>'panel')::int; tick:=(p_data->>'day')::int;
    if tick<>(case when board=6 then day_no else 0 end) then raise exception 'LINK_GLASS_DAY: 圖案已換日'; end if;
    if jsonb_array_length(p_data->'rows')<>5 or p_data->'rows'='[-1,-1,-1,-1,-1]'::jsonb then
      raise exception 'LINK_GLASS_INPUT: 請選擇完成的橫列'; end if;
    select strips into before_rows from warmth_coast_private.panels where room=p_room and panel=board and cycle=tick;
    before_rows:=coalesce(before_rows,array[-1,-1,-1,-1,-1]);
    answer:=warmth_coast_private.glass_design(board,tick);
    for i in 0..4 loop
      value:=p_data->'rows'->>i;
      if jsonb_typeof(p_data->'rows'->i) is distinct from 'number' or value!~'^(-1|[0-9]|[12][0-9]|3[01])$' then
        raise exception 'LINK_GLASS_INPUT: 橫列格式不符'; end if;
      x:=value::int;
      if x=-1 then continue; end if;
      if x<>answer[i+1] then raise exception 'LINK_GLASS_PATTERN: 橫列與提示不符'; end if;
      if before_rows[i+1]=-1 then before_rows[i+1]:=x; changed:=true;
      elsif before_rows[i+1]<>x then raise exception 'LINK_GLASS_STALE: 請重新核對圖案'; end if;
    end loop;
    perform public.warmth_link__hit(who,'coast_fit',80,interval '10 minutes','請稍後再裝窗');
    if changed then
      insert into warmth_coast_private.panels(room,panel,cycle,strips) values(p_room,board,tick,before_rows)
        on conflict(room,panel,cycle) do update set strips=excluded.strips;
      update warmth_coast_private.walls set revision=revision+1 where room=p_room returning * into w;
    end if;
  end if;
  insert into warmth_coast_private.fittings(room,pid,nonce,epoch,digest)
    values(p_room,who,p_nonce,w.epoch,fingerprint);
  delete from warmth_coast_private.panels where room=p_room and panel=6 and cycle<day_no-7;
  with expired as (select pid,nonce from warmth_coast_private.fittings
    where at_time<ts-interval '24 hours' order by at_time limit 64 for update skip locked)
    delete from warmth_coast_private.fittings f using expired e where f.pid=e.pid and f.nonce=e.nonce;
  if changed then
    select array_agg(a.user_id) into peers from public.warmth_link_members a
      where a.room_id=p_room and a.user_id<>who and not public.warmth_link__is_blocked(who,a.user_id);
    perform public.warmth_link__wake(coalesce(peers,'{}'::uuid[]),'coast');
  end if;
  return public.warmth_link_coast_glass(who,p_room,null,p_nonce)||jsonb_build_object('changed',changed);
end $$;

-- Shared streets receive lit strips only. Never include access grants,
-- clues, the archive, partial drafts or a contributor identifier.
create or replace function warmth_coast_private.gallery(rid uuid,ts timestamptz)
returns jsonb language sql stable strict set search_path='' as $$
  select jsonb_object_agg(p.panel::text,p.strips)||jsonb_build_object('day',warmth_coast_private.pulse_day(ts))
    from warmth_coast_private.walls w join warmth_coast_private.panels p on p.room=w.room
    where w.room=rid and w.active and (p.panel<>6 or p.cycle=warmth_coast_private.pulse_day(ts))
$$;

-- Same authenticated projection as the original group coast. Including
-- the wall in the cursor also invalidates an unchanged roster at midnight.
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
    'face',s.face,'cell',s.cell,
    'gesture',case when s.gestured+interval '6 seconds'>ts then s.gesture end,
    'gestured',case when s.gestured+interval '6 seconds'>ts then s.gestured end,
    'relay',case when s.signal_until>ts and (o.done & (1<<s.job))=0 then
      jsonb_build_object('id',s.turn_id,'job',s.job,'pattern',s.symbols,'until',s.signal_until) end))
    order by s.pid),'[]'::jsonb) into roster
  from warmth_coast_private.passes s
    join public.warmth_link_profiles p on p.id=s.pid
    join public.warmth_link_members a on a.room_id=o.room and a.user_id=s.pid and a.joined_at=s.joined
    where s.outing=o.id and s.pid=any(ids) and s.until_at>ts
      and s.badge=warmth_coast_private.tag(s.outing,s.pid,coalesce(nullif(a.nick,''),p.nickname));
  body:=jsonb_build_object('players',roster,'done',o.done,'gallery',warmth_coast_private.gallery(o.room,ts));
  cursor_id:=encode(sha256(convert_to(body::text,'UTF8')),'hex');
  return jsonb_build_object('id',o.id,'me',who,'plan',o.plan,'generation',own.generation,
      'start',o.opened,'until',o.until_at,'now',ts,'lease',own.until_at,'seq',own.seq,'nonce',own.nonce,
      'cursor',cursor_id)||
    case when known=cursor_id then jsonb_build_object('same',true) else body end;
end $$;

revoke all on all functions in schema warmth_coast_private from public,anon,authenticated,service_role;
revoke all on function public.warmth_link_coast_glass(uuid,uuid,text,uuid),
  public.warmth_link_coast_fit(uuid,uuid,text,uuid,text,jsonb,boolean) from public,anon,service_role;
grant execute on function public.warmth_link_coast_glass(uuid,uuid,text,uuid),
  public.warmth_link_coast_fit(uuid,uuid,text,uuid,text,jsonb,boolean) to authenticated;
notify pgrst,'reload schema';

-- Eight remains the default for both existing outings and old clients.
-- An outing's limit is fixed when created. The group roster, membership
-- snapshot and existing per-person presence leases remain authoritative.
begin;

alter table warmth_coast_private.outings add column if not exists
  capacity smallint not null default 8 check (capacity in (8,16));

-- Only the limit is advertised, never a presence count or a new identity.
create or replace function public.warmth_link_coast_list()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); items jsonb;
begin
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'room',r.id,'name',r.name,'host',r.owner_id=who,
    'myPlants',(select jsonb_agg(jsonb_build_array(b.station,b.species,b.mark) order by b.station)
      from warmth_coast_private.plants b where b.room=r.id and b.owner_id=who),
    'outing',case when o.id is not null and warmth_coast_private.valid(o,who) then
      jsonb_build_object('id',o.id,'capacity',o.capacity,'until',o.until_at,'generation',s.generation,
        'asName',warmth_coast_private.label(r.id,who),
        'badge',warmth_coast_private.tag(o.id,who,warmth_coast_private.label(r.id,who)),
        'inside',coalesce(s.until_at>statement_timestamp() and warmth_coast_private.matches(s),false)) end))
    order by r.last_at desc,r.id),'[]'::jsonb) into items
  from public.warmth_link_members a
    join public.warmth_link_rooms r on r.id=a.room_id and r.kind='group'
    left join warmth_coast_private.outings o on o.room=r.id and o.closed is null
    left join warmth_coast_private.passes s on s.outing=o.id and s.pid=who
    where a.user_id=who;
  return jsonb_build_object('me',who,'plan',warmth_coast_private.version(),'maxCapacity',16,'rooms',items,'now',statement_timestamp());
end $$;

-- The extra argument is required on the new overloads. No change to the
-- wire shape of legacy calls. A create receipt also binds the capacity.
create or replace function public.warmth_link_coast_create(
  p_actor uuid,p_room uuid,p_nonce uuid,p_plan text,p_confirm boolean,p_capacity int)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); o warmth_coast_private.outings; peers uuid[];
begin
  if p_capacity is null or p_capacity not in (8,16) or who is distinct from p_actor or p_nonce is null or p_confirm is not true
    or p_plan is distinct from warmth_coast_private.version() then
    raise exception 'LINK_COAST_INPUT: 請確認身分及地圖版本'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coast:'||who::text,0));
  perform 1 from public.warmth_link_rooms where id=p_room and kind='group' and owner_id=who for update;
  if not found then raise exception 'LINK_COAST_ACCESS: 請由群主開啟同行'; end if;
  perform public.warmth_link__member(p_room,who);
  select * into o from warmth_coast_private.outings where host=who and ticket=p_nonce;
  if found then
    if o.room<>p_room or o.capacity<>p_capacity or not warmth_coast_private.valid(o,who) then
      raise exception 'LINK_COAST_STALE: 請重新確認場次'; end if;
    return jsonb_build_object('id',o.id,'room',o.room,'capacity',o.capacity,'duplicate',true);
  end if;
  select * into o from warmth_coast_private.outings where room=p_room and closed is null for update;
  if found then
    if warmth_coast_private.valid(o,who) then raise exception 'LINK_COAST_OPEN: 群組已有同行場次'; end if;
    update warmth_coast_private.outings set closed=clock_timestamp() where id=o.id;
    delete from warmth_coast_private.passes where outing=o.id;
  end if;
  perform public.warmth_link__hit(who,'coast_open',10,interval '1 day','今日開場次數已滿');
  insert into warmth_coast_private.outings(room,host,ticket,capacity) values(p_room,who,p_nonce,p_capacity) returning * into o;
  insert into warmth_coast_private.passes(outing,room,pid,joined)
    select o.id,p_room,a.user_id,a.joined_at from public.warmth_link_members a
    where a.room_id=p_room and not public.warmth_link__is_blocked(who,a.user_id);
  peers:=warmth_coast_private.audience(o,who,false);
  if cardinality(peers)<1 or not warmth_coast_private.valid(o,who) then
    raise exception 'LINK_COAST_EMPTY: 至少需要一位可受邀的群友'; end if;
  -- Keep spent create tickets briefly to identify an ambiguous retry. They
  -- are never valid after close. Purge in small lock-skipping batches.
  with old as (
    select id from warmth_coast_private.outings
    where until_at<statement_timestamp()-interval '2 days'
    order by until_at limit 24 for update skip locked
  ) delete from warmth_coast_private.outings m using old where m.id=old.id;
  perform public.warmth_link__wake(peers,'coast');
  return jsonb_build_object('id',o.id,'room',p_room,'capacity',o.capacity);
end $$;

create or replace function public.warmth_link_coast_create(
  p_actor uuid,p_room uuid,p_nonce uuid,p_plan text,p_confirm boolean)
returns jsonb language sql volatile security definer set search_path='' as $$
  select public.warmth_link_coast_create(p_actor,p_room,p_nonce,p_plan,p_confirm,8);
$$;

-- Check and allocate under the same outing row lock, across both maps.
create or replace function public.warmth_link_coast_enter(
  p_actor uuid,p_id uuid,p_sid uuid,p_generation int,p_face jsonb,p_plan text,p_confirm boolean,p_badge text,p_capacity int)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); o warmth_coast_private.outings; own warmth_coast_private.passes; ts timestamptz;
begin
  if p_capacity is null or p_capacity not in (8,16) or who is distinct from p_actor or p_sid is null or p_generation is null or p_generation not between 0 and 999999
    or p_confirm is not true or p_plan is distinct from warmth_coast_private.version()
    or not warmth_coast_private.attire(p_face) then
    raise exception 'LINK_COAST_INPUT: 請先確認旅人造型和場次'; end if;
  select * into o from warmth_coast_private.outings where id=p_id for update;
  if not warmth_coast_private.valid(o,who) then raise exception 'LINK_COAST_ACCESS: 無法進入這場同行'; end if;
  -- Consent for an eight-person session never admits a legacy client to
  -- a larger one. Check this before returning a duplicate or a roster.
  if o.capacity<>p_capacity then
    raise exception 'LINK_COAST_PLAN: 人數上限不同，請更新餘溫並重新確認'; end if;
  if p_badge is null or p_badge is distinct from warmth_coast_private.tag(o.id,who,warmth_coast_private.label(o.room,who)) then
    raise exception 'LINK_COAST_NAME: 請重新確認顯示名稱'; end if;
  perform warmth_coast_private.trim(o);
  select * into own from warmth_coast_private.passes where outing=o.id and pid=who for update;
  ts:=clock_timestamp();
  if not found or ts>=o.until_at then raise exception 'LINK_COAST_GONE: 場次已結束'; end if;
  if own.sid=p_sid and own.until_at>ts and own.generation=p_generation+1 then
    if own.face<>p_face then raise exception 'LINK_COAST_STALE: 請重新確認造型'; end if;
    return warmth_coast_private.view_of(o,who,own,null)||jsonb_build_object('duplicate',true);
  end if;
  if own.until_at>ts then raise exception 'LINK_COAST_SEAT: 你已經入場'; end if;
  if own.generation<>p_generation then raise exception 'LINK_COAST_STALE: 請重新確認場次'; end if;
  if (select count(*) from warmth_coast_private.passes where outing=o.id and until_at>ts)>=o.capacity then
    if o.capacity=16 then raise exception 'LINK_COAST_PARTY_FULL: 本場已有十六人'; end if;
    raise exception 'LINK_COAST_FULL: 本場已有八人';
  end if;
  perform public.warmth_link__hit(who,'coast_enter',36,interval '10 minutes','入場太頻繁');
  update warmth_coast_private.passes set generation=generation+1,sid=p_sid,face=p_face,badge=p_badge,
    until_at=least(o.until_at,ts+interval '40 seconds'),cell=warmth_coast_private.spot(0),
    seq=0,nonce=null,receipt=null,moved=null,gesture=null,gestured=null,job=null,turn_id=null,symbols=null,signal_until=null
    where outing=o.id and pid=who returning * into own;
  perform public.warmth_link__wake(warmth_coast_private.audience(o,who,true),'coast');
  return warmth_coast_private.view_of(o,who,own,null);
end $$;

create or replace function public.warmth_link_coast_enter(
  p_actor uuid,p_id uuid,p_sid uuid,p_generation int,p_face jsonb,p_plan text,p_confirm boolean,p_badge text)
returns jsonb language sql volatile security definer set search_path='' as $$
  select public.warmth_link_coast_enter(p_actor,p_id,p_sid,p_generation,p_face,p_plan,p_confirm,p_badge,8);
$$;

revoke all on function public.warmth_link_coast_list(),
  public.warmth_link_coast_create(uuid,uuid,uuid,text,boolean),
  public.warmth_link_coast_create(uuid,uuid,uuid,text,boolean,int),
  public.warmth_link_coast_enter(uuid,uuid,uuid,int,jsonb,text,boolean,text),
  public.warmth_link_coast_enter(uuid,uuid,uuid,int,jsonb,text,boolean,text,int)
  from public,anon,service_role;
grant execute on function public.warmth_link_coast_list(),
  public.warmth_link_coast_create(uuid,uuid,uuid,text,boolean),
  public.warmth_link_coast_create(uuid,uuid,uuid,text,boolean,int),
  public.warmth_link_coast_enter(uuid,uuid,uuid,int,jsonb,text,boolean,text),
  public.warmth_link_coast_enter(uuid,uuid,uuid,int,jsonb,text,boolean,text,int)
  to authenticated;
notify pgrst,'reload schema';
commit;

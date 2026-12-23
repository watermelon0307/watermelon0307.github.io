-- A station rendezvous is a single-use, two-person action in an existing
-- Link outing. Neither the stamp card nor any partner history is public.
-- No new entry points for non-members, no location or notification data.
begin;

alter table warmth_coast_private.passes
  add column if not exists meet_stamps smallint not null default 0 check(meet_stamps between 0 and 63),
  add column if not exists meet_id uuid,
  add column if not exists meet_area smallint check(meet_area between 0 and 5),
  add column if not exists meet_started timestamptz,
  add column if not exists meet_until timestamptz;
create index if not exists coast_station_sign on warmth_coast_private.passes(pid,room)
  where meet_id is not null;

-- The card belongs to this admission record (group member and outing).
-- A new lease always needs a new sign. Moving even one square cancels it.
create or replace function warmth_coast_private.clear_meeting()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.sid is null or new.sid is distinct from old.sid or new.generation<>old.generation then
    new.meet_started:=null;
    new.meet_id:=null;
  end if;
  if new.cell is distinct from old.cell or new.island is not null or new.job is not null
      or new.meet_until<=clock_timestamp() then
    new.meet_id:=null;
  end if;
  if new.meet_id is null then
    new.meet_area:=null;
    new.meet_until:=null;
  end if;
  return new;
end $$;
drop trigger if exists coast_clear_meeting on warmth_coast_private.passes;
create trigger coast_clear_meeting before update on warmth_coast_private.passes
  for each row execute function warmth_coast_private.clear_meeting();

-- Changing a visible name or blocking another participant must retire
-- the old invitation, including when the change is undone before polling.
create or replace function warmth_coast_private.retire_meeting()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='warmth_link_members' then
    update warmth_coast_private.passes set meet_id=null
      where pid=new.user_id and room=new.room_id and meet_id is not null;
  elsif tg_table_name='warmth_link_profiles' then
    update warmth_coast_private.passes set meet_id=null
      where pid=new.id and meet_id is not null;
  elsif tg_table_name='warmth_link_blocks' then
    update warmth_coast_private.passes p set meet_id=null
      where p.pid in (new.user_id,new.blocked_id) and p.meet_id is not null and exists(
        select from warmth_coast_private.passes q where q.outing=p.outing and q.pid<>p.pid
          and q.pid in (new.user_id,new.blocked_id));
  end if;
  return null;
end $$;
drop trigger if exists coast_meet_nick on public.warmth_link_members;
create trigger coast_meet_nick after update of nick on public.warmth_link_members
  for each row when (old.nick is distinct from new.nick) execute function warmth_coast_private.retire_meeting();
drop trigger if exists coast_meet_name on public.warmth_link_profiles;
create trigger coast_meet_name after update of nickname on public.warmth_link_profiles
  for each row when (old.nickname is distinct from new.nickname) execute function warmth_coast_private.retire_meeting();
drop trigger if exists coast_meet_block on public.warmth_link_blocks;
create trigger coast_meet_block after insert on public.warmth_link_blocks
  for each row execute function warmth_coast_private.retire_meeting();

-- Match the existing harbor projection. Only the viewer sees their
-- own bit mask. The cursor must also change on a private stamp update.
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
    body:=body||jsonb_build_object('meet',jsonb_strip_nulls(jsonb_build_object(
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

-- One lock order, sequence and last receipt across all city actions.
-- The client supplies no player ID for the other end of the meeting.
create or replace function public.warmth_link_coast_meet(
  p_actor uuid,p_id uuid,p_sid uuid,p_generation int,p_seq int,p_nonce uuid,p_op text,p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); o warmth_coast_private.outings;
  s warmth_coast_private.passes; sender warmth_coast_private.passes;
  ts timestamptz; fingerprint bytea; station int; area int;
begin
  if p_actor is distinct from who or p_seq is null or p_seq not between 1 and 1000000
      or p_nonce is null or p_op is null or p_op not in ('offer','withdraw','meet')
      or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>256 then
    raise exception 'LINK_COAST_INPUT: 請確認會合操作';end if;
  fingerprint:=sha256(convert_to(jsonb_build_array(p_op,p_data)::text,'UTF8'));
  select * into o from warmth_coast_private.outings where id=p_id for update;
  select * into s from warmth_coast_private.passes where outing=p_id and pid=who for update;
  perform warmth_coast_private.check_pass(o,who,p_sid,p_generation,s);
  if s.seq=p_seq and s.nonce=p_nonce and s.receipt=fingerprint then
    return warmth_coast_private.view_of(o,who,s,null)||jsonb_build_object('duplicate',true);
  end if;
  if s.seq+1<>p_seq or s.nonce=p_nonce then raise exception 'LINK_COAST_SEQ: 請重新讀取位置';end if;
  ts:=clock_timestamp();
  station:=warmth_coast_private.nearby(s.cell);
  if s.island is not null or station is null or station%8<>0 then
    raise exception 'LINK_COAST_PATH: 請先到海岸線月臺';end if;
  area:=station/8;
  if p_op='withdraw' then
    if s.meet_id is null or p_data<>jsonb_build_object('turn',s.meet_id)
      then raise exception 'LINK_COAST_TURN: 邀請已結束';end if;
    s.meet_id:=null;
  else
    if s.moved+interval '160 milliseconds'>ts or (p_op='offer' and s.meet_started+interval '4 seconds'>ts)
      then raise exception 'LINK_COAST_SLOW: 稍等一下再會合';end if;
    if s.meet_until>ts or s.signal_until>ts then
      raise exception 'LINK_COAST_TURN: 請先收回現有邀請';end if;
    if p_op='offer' then
      if p_data<>jsonb_build_object('area',area,'confirm',true)
        then raise exception 'LINK_COAST_INPUT: 請確認會合車站';end if;
      s.meet_id:=gen_random_uuid();
      s.meet_area:=area;
      s.meet_started:=ts;
      s.meet_until:=least(o.until_at,ts+interval '90 seconds');
    else
      select * into sender from warmth_coast_private.passes where outing=p_id and pid<>who
        and meet_id::text=p_data->>'turn' for update;
      ts:=clock_timestamp();
      if not found or sender.sid is null or sender.until_at<=ts or s.until_at<=ts or o.until_at<=ts
          or sender.meet_until is null or sender.meet_until<=ts or sender.island is not null
          or sender.meet_area is distinct from area or warmth_coast_private.nearby(sender.cell) is distinct from station
          or p_data<>jsonb_build_object('area',area,'turn',sender.meet_id,'confirm',true)
          or not warmth_coast_private.valid(o,sender.pid) or not warmth_coast_private.matches(sender)
          or public.warmth_link__is_blocked(who,sender.pid)
        then raise exception 'LINK_COAST_TURN: 未能與對方在同一站會合';end if;
      update warmth_coast_private.passes set meet_stamps=meet_stamps | (1<<area),meet_id=null
        where outing=p_id and pid=sender.pid;
      s.meet_stamps:=s.meet_stamps | (1<<area);
      s.meet_id:=null;
    end if;
  end if;
  update warmth_coast_private.passes set meet_stamps=s.meet_stamps,meet_id=s.meet_id,
    meet_area=s.meet_area,meet_started=s.meet_started,meet_until=s.meet_until,
    moved=ts,seq=p_seq,nonce=p_nonce,receipt=fingerprint
    where outing=p_id and pid=who returning * into s;
  perform public.warmth_link__wake(warmth_coast_private.audience(o,who,true),'coast');
  return warmth_coast_private.view_of(o,who,s,null);
end $$;

revoke all on function warmth_coast_private.clear_meeting(),warmth_coast_private.retire_meeting(),
  warmth_coast_private.view_of(warmth_coast_private.outings,uuid,warmth_coast_private.passes,text)
  from public,anon,authenticated,service_role;
revoke all on function public.warmth_link_coast_meet(uuid,uuid,uuid,int,int,uuid,text,jsonb)
  from public,anon,service_role;
grant execute on function public.warmth_link_coast_meet(uuid,uuid,uuid,int,int,uuid,text,jsonb)
  to authenticated;
notify pgrst,'reload schema';
commit;

-- Availability for a future text presentation only. Never touches a live
-- desk, sends a chat message, makes a calendar entry or grants a permission.
create table if not exists warmth_air_private.shifts (
  show_id uuid not null,
  partner uuid not null,
  consent uuid not null references warmth_air_private.crew(consent) on delete cascade,
  ticket uuid not null default gen_random_uuid() unique,
  stage text not null check(stage in ('asked','ready','closed')),
  primary key(show_id,partner),
  foreign key(show_id,partner) references warmth_air_private.audience(show_id,pid) on delete cascade
);
alter table warmth_air_private.shifts enable row level security;
revoke all on warmth_air_private.shifts from public,anon,authenticated,service_role;
create index if not exists air_shift_consent on warmth_air_private.shifts(consent);

-- A change of broadcast or time would require new consent. An early start
-- drops unanswered requests. An explicit end removes the remaining hints.
create or replace function warmth_air_private.close_shifts()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.ended is not null or new.due is distinct from old.due or new.owner is distinct from old.owner
      or new.room is distinct from old.room or new.title is distinct from old.title then
    delete from warmth_air_private.shifts where show_id=new.id;
  elsif new.started is distinct from old.started then
    delete from warmth_air_private.shifts where show_id=new.id and stage<>'ready';
  end if;
  return new;
end $$;
revoke all on function warmth_air_private.close_shifts() from public,anon,authenticated,service_role;
drop trigger if exists air_shift_close on warmth_air_private.shows;
create trigger air_shift_close after update of started,ended,due,owner,room,title on warmth_air_private.shows
  for each row execute function warmth_air_private.close_shifts();

-- The state cursor includes cover(). Only the presenter and this partner
-- receive the private changes. Even the number of other responses is private.
create or replace function warmth_air_private.shift_view(s warmth_air_private.shows,who uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare phase text:=warmth_air_private.phase(s); pairs jsonb; future boolean;
begin
  if phase not in ('planned','live') or not warmth_air_private.allowed(s,who)
      or not exists(select from public.warmth_link_rooms r where r.id=s.room and r.owner_id=s.owner and r.kind='group')
    then return '{}'::jsonb; end if;
  future:=phase='planned' and s.due>statement_timestamp();
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.partner,'name',public.warmth_link__name(case when who=s.owner then c.partner else s.owner end),
    'stage',coalesce(a.stage,'free'),
    'key',case when phase='planned' and a.stage is distinct from 'closed' then coalesce(a.ticket,c.consent) end)
    order by c.partner),'[]'::jsonb) into pairs
    from warmth_air_private.crew c
    left join warmth_air_private.shifts a on a.show_id=s.id and a.partner=c.partner and a.consent=c.consent
    where c.room=s.room and c.host=s.owner and c.agreed and who in(s.owner,c.partner)
      and (a.stage='ready' or (future and (who=s.owner or a.stage='asked')))
      and warmth_air_private.duet_ok(s,c.partner);
  if pairs='[]'::jsonb then return '{}'::jsonb; end if;
  return jsonb_build_object('shifts',jsonb_build_object('v',1,'pairs',pairs));
end $$;
revoke all on function warmth_air_private.shift_view(warmth_air_private.shows,uuid) from public,anon,authenticated,service_role;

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
    || warmth_air_private.shift_view(s,who)
    || case when warmth_air_private.phase(s)='ended' then '{"bookmarks":1}'::jsonb else '{}'::jsonb end
    from public.warmth_link_rooms r where r.id=s.room
$$;
revoke all on function warmth_air_private.cover(warmth_air_private.shows,uuid) from public,anon,authenticated,service_role;

-- Bind the request to the signed-in identity, immutable programme time
-- and the particular crew/shift revision the user reviewed. Reuse the
-- existing private action receipts and row lock for duplicate deliveries.
create or replace function public.warmth_link_air_shift(
  p_show uuid,p_nonce uuid,p_me uuid,p_op text,p_peer uuid,p_key uuid,p_due timestamptz)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); s warmth_air_private.shows;
  pair warmth_air_private.crew; a warmth_air_private.shifts;
  sig bytea; prior jsonb;
begin
  if who is null or who is distinct from p_me then raise exception 'LINK_AIR_ACCESS: 請確認目前身分'; end if;
  if p_show is null or p_nonce is null or p_peer is null or p_key is null or p_due is null or not isfinite(p_due)
      or p_op is null or p_op not in ('ask','yes','no','withdraw','cancel')
    then raise exception 'LINK_AIR_INPUT: 請核對本次操作'; end if;
  sig:=sha256(convert_to(jsonb_build_array('air_shift',p_show,p_me,p_op,p_peer,p_key,extract(epoch from p_due))::text,'UTF8'));
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  select * into s from warmth_air_private.shows where id=p_show for update;
  if not found or who not in(s.owner,p_peer) or p_peer=s.owner or not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 已無法使用本場節目'; end if;
  if (p_op in ('ask','cancel'))<>(who=s.owner) then
    raise exception 'LINK_AIR_SHIFT: 請由本人核對'; end if;
  if prior is not null then return prior; end if;

  perform 1 from public.warmth_link_rooms r where r.id=s.room and r.kind='group' and r.owner_id=s.owner for share;
  if not found then raise exception 'LINK_AIR_SHIFT: 群組已有變更'; end if;
  perform 1 from public.warmth_link_members m where m.room_id=s.room and m.user_id in (s.owner,p_peer)
    order by m.user_id for share;
  perform 1 from public.warmth_link_friends f
    where (f.user_id=s.owner and f.friend_id=p_peer) or (f.user_id=p_peer and f.friend_id=s.owner)
    order by f.user_id for share;
  select * into pair from warmth_air_private.crew c
    where c.room=s.room and c.host=s.owner and c.partner=p_peer and c.agreed for share;
  if not found or s.due<>p_due or warmth_air_private.phase(s)<>'planned'
      or not warmth_air_private.duet_ok(s,p_peer) or
      (p_op not in ('withdraw','cancel') and s.due<=clock_timestamp())
    then raise exception 'LINK_AIR_SHIFT: 時間或班底已有變更'; end if;

  select * into a from warmth_air_private.shifts x where x.show_id=p_show and x.partner=p_peer for update;
  if p_op='ask' then
    if found or pair.consent<>p_key then raise exception 'LINK_AIR_SHIFT: 請重新核對排班'; end if;
    if (select count(*) from warmth_air_private.shifts x
          where x.show_id=p_show and x.stage in('asked','ready'))>=3 then
      raise exception 'LINK_AIR_SHIFT_FULL: 排班人數已滿'; end if;
    perform public.warmth_link__hit(who,'air_shift',12,interval '1 hour','詢問過於頻繁');
    insert into warmth_air_private.shifts(show_id,partner,consent,stage) values(p_show,p_peer,pair.consent,'asked');
  else
    if not found or a.consent<>pair.consent or a.ticket<>p_key or a.stage='closed' or
       (p_op in ('yes','no') and a.stage<>'asked') or (p_op='withdraw' and a.stage<>'ready')
      then raise exception 'LINK_AIR_SHIFT: 排班回覆已變更'; end if;
    update warmth_air_private.shifts set stage=case when p_op='yes' then 'ready' else 'closed' end,
      ticket=gen_random_uuid() where show_id=p_show and partner=p_peer;
  end if;
  insert into warmth_air_private.actions(actor,nonce,show_id,act,seq,digest)
    values(who,p_nonce,s.id,'shift_'||p_op,s.rev,sig);
  perform public.warmth_link__wake(array[s.owner,p_peer],'air');
  return jsonb_build_object('id',s.id,'rev',s.rev,'duplicate',false);
end $$;
revoke all on function public.warmth_link_air_shift(uuid,uuid,uuid,text,uuid,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_shift(uuid,uuid,uuid,text,uuid,uuid,timestamptz) to authenticated;
notify pgrst,'reload schema';

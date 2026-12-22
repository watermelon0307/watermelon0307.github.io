-- ANGEL FM / One optional text desk alongside the presenter.
-- No credentials, private drafts or model prompts. No implicit promotion
-- to group owner, moderator, audio participant or delegated tool operator.
create table if not exists warmth_air_private.duets (
  show_id uuid not null,
  partner uuid not null,
  ticket uuid not null default gen_random_uuid() unique,
  offered timestamptz not null,
  accepted timestamptz,
  expires timestamptz not null,
  closed timestamptz,
  primary key(show_id,partner),
  foreign key(show_id,partner) references warmth_air_private.audience on delete cascade,
  check (offered < expires)
);
alter table warmth_air_private.duets enable row level security;
revoke all on warmth_air_private.duets from public,anon,authenticated,service_role;
create unique index if not exists air_duet_active on warmth_air_private.duets(show_id) where closed is null;
create index if not exists air_duet_partner on warmth_air_private.duets(partner,show_id) where closed is null;

-- A participant must still be the original attendee, with bilateral friendship,
-- invitations and messages on. Re-enabling any switch cannot resume a grant.
create or replace function warmth_air_private.duet_ok(s warmth_air_private.shows,peer uuid)
returns boolean language sql stable set search_path='' as $$
  select s.owner<>peer and warmth_air_private.allowed(s,peer)
    and exists(select from warmth_air_private.audience a
                where a.show_id=s.id and a.pid=peer and not a.muted)
    and (select count(*) from public.warmth_link_friends f
          where ((f.user_id=s.owner and f.friend_id=peer) or (f.user_id=peer and f.friend_id=s.owner))
            and f.invites_on and f.messages_on)=2
$$;

create or replace function warmth_air_private.stop_duets()
returns trigger language plpgsql security definer set search_path='' as $$
declare a uuid; b uuid;
begin
  if tg_table_name='audience' then
    update warmth_air_private.duets set closed=clock_timestamp()
      where show_id=new.show_id and partner=new.pid and closed is null;
  elsif tg_table_name='shows' then
    update warmth_air_private.duets set closed=clock_timestamp()
      where show_id=new.id and closed is null;
  else
    if tg_table_name='warmth_link_blocks' then
      a:=new.user_id;b:=new.blocked_id;
    else
      a:=old.user_id;b:=old.friend_id;
    end if;
    update warmth_air_private.duets d set closed=clock_timestamp()
      from warmth_air_private.shows s
      where s.id=d.show_id and d.closed is null and
        ((s.owner=a and d.partner=b) or (s.owner=b and d.partner=a));
  end if;
  return null;
end $$;
drop trigger if exists air_desk_mute on warmth_air_private.audience;
create trigger air_desk_mute after update of muted on warmth_air_private.audience
  for each row when(new.muted) execute function warmth_air_private.stop_duets();
drop trigger if exists air_desk_end on warmth_air_private.shows;
create trigger air_desk_end after update of ended on warmth_air_private.shows
  for each row when(new.ended is not null) execute function warmth_air_private.stop_duets();
drop trigger if exists air_desk_block on public.warmth_link_blocks;
create constraint trigger air_desk_block after insert on public.warmth_link_blocks
  deferrable initially deferred for each row execute function warmth_air_private.stop_duets();
drop trigger if exists air_desk_disconnect on public.warmth_link_friends;
create trigger air_desk_disconnect after delete on public.warmth_link_friends
  for each row execute function warmth_air_private.stop_duets();
drop trigger if exists air_desk_disable on public.warmth_link_friends;
create trigger air_desk_disable after update of messages_on,invites_on on public.warmth_link_friends
  for each row when(not new.messages_on or not new.invites_on) execute function warmth_air_private.stop_duets();

-- Include the view in the existing per-viewer cursor. Expired invitations
-- must disappear even if no writer has changed the show revision. Counters
-- and ticket ids are never included in a listener's view.
create or replace function warmth_air_private.duet_view(s warmth_air_private.shows,who uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare d warmth_air_private.duets; info jsonb:='{"v":1}'; seat jsonb; used jsonb;
begin
  if warmth_air_private.phase(s)<>'live' or not warmth_air_private.allowed(s,who) then return info; end if;
  if who=s.owner then
    select coalesce(jsonb_agg(x.partner order by x.partner),'[]'::jsonb) into used
      from warmth_air_private.duets x where x.show_id=s.id and x.partner=any(warmth_air_private.visible(s,who));
    info:=info||jsonb_build_object('tried',used,
      'full',(select count(*) from warmth_air_private.duets x where x.show_id=s.id)>=8);
  end if;
  select * into d from warmth_air_private.duets x
    where x.show_id=s.id and x.closed is null and x.expires>statement_timestamp();
  if not found or (d.accepted is null and who not in(s.owner,d.partner))
      or not warmth_air_private.duet_ok(s,d.partner) or public.warmth_link__is_blocked(who,d.partner) then
    return info;
  end if;
  seat:=jsonb_build_object('id',d.partner,'name',public.warmth_link__name(d.partner),
    'mine',d.partner=who,'active',d.accepted is not null,'until',d.expires);
  if who in(s.owner,d.partner) then seat:=seat||jsonb_build_object('ticket',d.ticket); end if;
  return info||jsonb_build_object('seat',seat);
end $$;

create or replace function warmth_air_private.cover(s warmth_air_private.shows,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',s.id,'number',s.number,'title',s.title,'mode',s.mode,
    'room',s.room,'name',r.name,'owner',s.owner,'host',s.owner=who,
    'presenter',public.warmth_link__name(s.owner),'phase',warmth_air_private.phase(s),'due',s.due,
    'started',s.started,'ended',case when s.ended is not null then s.ended
      when warmth_air_private.phase(s)='ended' then s.started+interval '3 hours' end,
    'duet',warmth_air_private.duet_view(s,who))
    from public.warmth_link_rooms r where r.id=s.room
$$;

-- Keep the true author and a historical co-presenter label on replay.
-- Hidden rows are excluded by the existing state RPC before projection.
create or replace function warmth_air_private.entry(e warmth_air_private.entries,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('seq',e.seq,'at',e.at,'kind',e.kind,'author',e.actor,
    'mine',e.actor=who,'name',public.warmth_link__name(e.actor),'text',nullif(e.words,''),
    'artist',nullif(e.artist,''),'track',nullif(e.track,''),'cue',e.cue,
    'cohost',case when e.kind in ('note','cast') and exists(select from warmth_air_private.shows s
      where s.id=e.show_id and s.owner<>e.actor) then true end))
$$;

-- Only authenticated, currently selected Link profiles may accept, decline,
-- withdraw or contribute. Existing air_action remains owner-only for every
-- control. A ticket is never sufficient without membership and consent.
create or replace function public.warmth_link_air_duet(
  p_show uuid,p_nonce uuid,p_me uuid,p_op text,p_peer uuid,p_ticket uuid,p_edition bigint,p_body jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); s warmth_air_private.shows; d warmth_air_private.duets;
  sig bytea; prior jsonb; t timestamptz; msg text; artist text:=''; stop_at timestamptz;
begin
  if p_me is distinct from who then raise exception 'LINK_AIR_ACCESS: 請確認目前身分'; end if;
  if p_op is null or p_op not in('offer','accept','close','note','cast') or
     p_show is null or p_peer is null or (p_op='offer')<>(p_ticket is null) or
     jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>5600 or
     (p_op not in('note','cast') and p_body<>'{}'::jsonb) then
    raise exception 'LINK_AIR_INPUT: 請重新確認操作'; end if;
  sig:=sha256(convert_to(jsonb_build_array('air_duet',p_show,p_me,p_op,p_peer,p_ticket,p_edition,p_body)::text,'UTF8'));
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  if prior is not null then return prior; end if;
  select * into s from warmth_air_private.shows where id=p_show for update;
  if not found or who not in(s.owner,p_peer) or p_peer=s.owner or not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 無法操作這個節目'; end if;
  if (p_op='offer' and who<>s.owner) or (p_op not in('offer','close') and who<>p_peer) then
    raise exception 'LINK_AIR_DESK: 請由本人核對主持席'; end if;
  -- Get both directions in stable order before the seat. Disabling a
  -- friendship switch closes that same seat in the disabling transaction.
  perform 1 from public.warmth_link_friends f
    where (f.user_id=s.owner and f.friend_id=p_peer) or (f.user_id=p_peer and f.friend_id=s.owner)
    order by f.user_id for share;
  if not warmth_air_private.duet_ok(s,p_peer) then
    raise exception 'LINK_AIR_DESK: 需要同群好友並允許訊息和邀請'; end if;
  t:=clock_timestamp();
  stop_at:=s.started+interval '3 hours';
  if warmth_air_private.phase(s)<>'live' or stop_at<=t then
    raise exception 'LINK_AIR_PHASE: 節目沒有播出'; end if;
  if p_op<>'close' then
    if s.rev>=2400 then raise exception 'LINK_AIR_LIMIT: 本次節目已達上限'; end if;
    if p_edition is distinct from s.edition then raise exception 'LINK_AIR_STALE: 主持台有更新'; end if;
    perform public.warmth_link__hit(who,'air_action',36,interval '1 minute','請稍後再試');
  end if;

  s.rev:=s.rev+1;
  s.edition:=s.edition+1;
  if p_op='offer' then
    -- One invitation per person per show, even if declined or withdrawn.
    perform public.warmth_link__hit(who,'air_duet_offer',8,interval '1 hour','邀請過於頻繁');
    update warmth_air_private.duets x set closed=t where x.show_id=s.id and x.closed is null
      and (x.expires<=t or not warmth_air_private.duet_ok(s,x.partner));
    if exists(select from warmth_air_private.duets x where x.show_id=s.id and (x.closed is null or x.partner=p_peer))
        or (select count(*) from warmth_air_private.duets x where x.show_id=s.id)>=8 then
      raise exception 'LINK_AIR_DESK: 這次無法再邀請'; end if;
    insert into warmth_air_private.duets(show_id,partner,offered,expires)
      values(s.id,p_peer,t,least(t+interval '10 minutes',stop_at));
  else
    select * into d from warmth_air_private.duets x where x.show_id=s.id and x.ticket=p_ticket
      and x.partner=p_peer and x.closed is null for update;
    if not found or d.expires<=clock_timestamp() then raise exception 'LINK_AIR_DESK: 共同主持已失效'; end if;
    if p_op='close' then
      -- A new message must never prevent the other party from withdrawing.
      update warmth_air_private.duets set closed=t where ticket=d.ticket;
    elsif p_op='accept' then
      if d.accepted is not null then raise exception 'LINK_AIR_DESK: 已經接受邀請'; end if;
      update warmth_air_private.duets set accepted=t,expires=least(t+interval '45 minutes',stop_at)
        where ticket=d.ticket;
    else
      if d.accepted is null then raise exception 'LINK_AIR_DESK: 需要先確認邀請'; end if;
      if jsonb_typeof(p_body->'text') is distinct from 'string' then raise exception 'LINK_AIR_INPUT: 請輸入文字'; end if;
      msg:=warmth_air_private.clean(p_body->>'text',640);
      if p_op='cast' then
        if jsonb_typeof(p_body->'artist') is distinct from 'string' then raise exception 'LINK_AIR_INPUT: 缺少角色名稱'; end if;
        artist:=warmth_air_private.clean(p_body->>'artist',32);
      end if;
      if (p_op='cast' and p_body-array['text','artist']<>'{}'::jsonb) or
          (p_op='note' and p_body-'text'<>'{}'::jsonb) then raise exception 'LINK_AIR_INPUT: 只接受指定欄位'; end if;
      perform public.warmth_link__safe(artist||' '||msg);
      insert into warmth_air_private.entries(show_id,seq,kind,actor,words,artist,at)
        values(s.id,s.rev,p_op,who,msg,artist,t);
    end if;
  end if;
  update warmth_air_private.shows set rev=s.rev,edition=s.edition where id=s.id;
  return warmth_air_private.recorded(s,who,p_nonce,sig,'duet_'||p_op);
end $$;

revoke all on function warmth_air_private.duet_ok(warmth_air_private.shows,uuid),
  warmth_air_private.duet_view(warmth_air_private.shows,uuid),warmth_air_private.stop_duets(),
  public.warmth_link_air_duet(uuid,uuid,uuid,text,uuid,uuid,bigint,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_duet(uuid,uuid,uuid,text,uuid,uuid,bigint,jsonb) to authenticated;
notify pgrst,'reload schema';

-- WARMTH ECHO · time-limited peer sessions. Only public.warmth_link_echo is exposed.
-- The age/permission authority is upstream of this database. A missing membership
-- is never interpreted as adult, and neither a client assertion nor metadata grants one.
begin;
set local lock_timeout='3s';
create schema if not exists warmth_echo;
revoke all on schema warmth_echo from public,anon,authenticated,service_role;

-- The operator records an independent check, not an ID document or birthdate.
-- The cohort is a closed peer group. Protected peers must also be mutual friends.
create table if not exists warmth_echo.members (
  person uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  cohort uuid not null,
  band text not null check(band in ('13-15','16-17','18+')),
  voice boolean not null default false check(not voice or band='18+'),
  checked_at timestamptz not null default clock_timestamp(),
  expires timestamptz not null,
  proof uuid unique not null default gen_random_uuid(),
  check(expires>checked_at and expires<=checked_at+interval '90 days')
);
-- Application is only an expression of interest. No posted age, uploaded
-- document, client approval or automatic conversion into a permit.
create table if not exists warmth_echo.requests (
  person uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  requested timestamptz not null default clock_timestamp()
);
create index if not exists echo_requests_age on warmth_echo.requests(requested);
create table if not exists warmth_echo.blocks (
  person uuid references public.warmth_link_profiles(id) on delete cascade,
  other uuid references public.warmth_link_profiles(id) on delete cascade,
  created timestamptz not null default clock_timestamp(),
  primary key(person,other), check(person<>other)
);
create index if not exists echo_blocks_peer on warmth_echo.blocks(other);
create table if not exists warmth_echo.rooms (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references public.warmth_link_profiles(id) on delete cascade,
  b uuid not null references public.warmth_link_profiles(id) on delete cascade,
  subject text not null,
  ends timestamptz not null default clock_timestamp()+interval '20 minutes',
  counter integer not null default 0,
  call_id uuid, caller uuid, connected boolean not null default false, deadline timestamptz,
  check(a<>b), check(caller is null or caller in (a,b))
);
create index if not exists echo_rooms_age on warmth_echo.rooms(ends);
create index if not exists echo_rooms_a on warmth_echo.rooms(a);
create index if not exists echo_rooms_b on warmth_echo.rooms(b);
create table if not exists warmth_echo.seats (
  person uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  ticket uuid unique not null,
  subject text not null check(subject in ('daily','anime','gaming','language','art','friend')),
  target uuid references public.warmth_link_profiles(id) on delete cascade,
  cohort uuid, proof uuid, pub text not null check(pub ~ '^B[A-P][A-Za-z0-9_-]{85}$'),
  room uuid references warmth_echo.rooms(id) on delete cascade,
  started timestamptz not null default clock_timestamp(),
  seen timestamptz not null default clock_timestamp(),
  bucket timestamptz not null default clock_timestamp(), operations integer not null default 0,
  check ((subject='friend')=(target is not null)),
  check ((subject='friend')=(cohort is null and proof is null))
);
create index if not exists echo_queue on warmth_echo.seats(cohort,subject,started) where room is null;
create index if not exists echo_invites on warmth_echo.seats(target,started) where room is null;
create index if not exists echo_seats_room on warmth_echo.seats(room);
create index if not exists echo_seats_seen on warmth_echo.seats(seen);
-- Server holds only the temporary envelope, never a voice frame or private key.
create table if not exists warmth_echo.packets (
  room uuid references warmth_echo.rooms on delete cascade,
  seq integer, from_a boolean not null, tag uuid not null,
  box text not null check(octet_length(box) between 47 and 4096 and box ~ '^E1\.[A-Za-z0-9_-]+$'),
  primary key(room,seq), unique(room,from_a,tag)
);
-- A brief receipt lets a participant report a peer who disconnected first.
-- It is isolated from profiles, named block lists, delivery receipts and AI.
create table if not exists warmth_echo.receipts (
  ticket uuid not null, person uuid references public.warmth_link_profiles(id) on delete cascade,
  other uuid references public.warmth_link_profiles(id) on delete cascade,
  expires timestamptz not null, reported boolean not null default false,
  primary key(person,ticket), check(person<>other)
);
create index if not exists echo_receipts_other on warmth_echo.receipts(other);
create index if not exists echo_receipts_expiry on warmth_echo.receipts(expires);
-- Persist a short cancellation even if tab close races the join request.
create table if not exists warmth_echo.cancelled (
  person uuid references public.warmth_link_profiles(id) on delete cascade,
  ticket uuid not null, expires timestamptz not null,
  primary key(person,ticket)
);
create index if not exists echo_cancel_expiry on warmth_echo.cancelled(expires);
alter table warmth_echo.members enable row level security;
alter table warmth_echo.requests enable row level security;
alter table warmth_echo.rooms enable row level security;
alter table warmth_echo.seats enable row level security;
alter table warmth_echo.packets enable row level security;
alter table warmth_echo.receipts enable row level security;
alter table warmth_echo.blocks enable row level security;
alter table warmth_echo.cancelled enable row level security;
revoke all on all tables in schema warmth_echo from public,anon,authenticated,service_role;

create or replace function warmth_echo.member_of(x uuid)
returns warmth_echo.members language sql stable set search_path='' as $$
  select m from warmth_echo.members m where m.person=x and m.checked_at<=statement_timestamp()
    and m.expires>statement_timestamp()
    and (m.band<>'18+')=public.warmth_link__minor(x)
$$;

create or replace function warmth_echo.allowed(x uuid,y uuid,subject_ text)
returns boolean language plpgsql stable set search_path='' as $$
declare one warmth_echo.members; two warmth_echo.members;
begin
  if x is null or y is null or x=y or public.warmth_link__is_blocked(x,y) or
    exists(select from warmth_echo.blocks where (person,other) in ((x,y),(y,x))) then return false; end if;
  -- Named rooms are available only to consenting existing friends. A protected
  -- profile additionally needs the same verified closed cohort as its peer.
  if subject_='friend' then
    if not public.warmth_link__social_pair(x,y) then return false; end if;
    if not public.warmth_link__minor(x) and not public.warmth_link__minor(y) then return true; end if;
  end if;
  one:=warmth_echo.member_of(x);
  two:=warmth_echo.member_of(y);
  if one.person is null or two.person is null or one.cohort<>two.cohort or one.band<>two.band then
    return false;
  end if;
  if one.band<>'18+' or exists(select from public.warmth_link_friends
                               where (user_id,friend_id) in ((x,y),(y,x))) then
    return public.warmth_link__social_pair(x,y);
  end if;
  return true;
end $$;

-- Expiry is enforced synchronously on access. Prune opportunistically in
-- bounded batches, without changing any existing scheduled tasks.
create or replace function warmth_echo.prune()
returns void language plpgsql set search_path='' as $$
begin
  delete from warmth_echo.rooms where id in (
    select r.id from warmth_echo.rooms r where r.ends<=statement_timestamp()
       or r.id in (select s.room from warmth_echo.seats s where s.room is not null
          and s.seen<statement_timestamp()-interval '20 seconds' limit 48)
    order by r.ends limit 48 for update skip locked);
  delete from warmth_echo.seats where person in (
    select s.person from warmth_echo.seats s where s.room is null and
       (s.seen<statement_timestamp()-interval '20 seconds' or s.started<statement_timestamp()-interval '90 seconds')
       limit 64 for update skip locked);
  delete from warmth_echo.requests where person in (select person from warmth_echo.requests
    where requested<statement_timestamp()-interval '14 days' limit 64 for update skip locked);
  delete from warmth_echo.cancelled where ctid in (select ctid from warmth_echo.cancelled
    where expires<statement_timestamp() limit 64 for update skip locked);
  delete from warmth_echo.receipts where ctid in (select ctid from warmth_echo.receipts
    where expires<statement_timestamp() limit 64 for update skip locked);
end $$;

-- A change of authority immediately invalidates queued and active seats, including ongoing calls.
create or replace function warmth_echo.invalidate()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op<>'DELETE' then
    delete from warmth_echo.requests where person=new.person;
    if tg_op='INSERT' then return new; end if;
  end if;
  delete from warmth_echo.rooms where old.person in (a,b);
  delete from warmth_echo.seats where person=old.person or target=old.person;
  if tg_op='DELETE' then return old; end if;
  new.proof:=gen_random_uuid();
  return new;
end $$;
create or replace trigger echo_authority before insert or update or delete on warmth_echo.members
  for each row execute function warmth_echo.invalidate();
-- A name-based block, unfriend or privacy revocation must close any
-- already-running session, even if the setting is toggled back before a poll.
create or replace function warmth_echo.withdraw_pair()
returns trigger language plpgsql security definer set search_path='' as $$
declare x uuid; y uuid;
begin
  if tg_table_name='warmth_link_blocks' then
    x:=new.user_id; y:=new.blocked_id;
  else
    if tg_op='UPDATE' and new.messages_on and new.invites_on then return null; end if;
    x:=old.user_id; y:=old.friend_id;
  end if;
  delete from warmth_echo.rooms where (a,b) in ((x,y),(y,x));
  delete from warmth_echo.seats where room is null and (person,target) in ((x,y),(y,x));
  return null;
end $$;
create or replace trigger echo_link_block after insert on public.warmth_link_blocks
  for each row execute function warmth_echo.withdraw_pair();
create or replace trigger echo_link_revoke after delete or update of messages_on,invites_on on public.warmth_link_friends
  for each row execute function warmth_echo.withdraw_pair();
revoke all on all functions in schema warmth_echo from public,anon,authenticated,service_role;

create or replace function public.warmth_link_echo(
  p_action text default 'status', p_ticket uuid default null, p_topic text default null,
  p_pub text default null, p_friend uuid default null, p_room uuid default null,
  p_call uuid default null, p_tag uuid default null, p_box text default null,
  p_after integer default 0, p_reason text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=public.warmth_link__me();
  membership warmth_echo.members; partner warmth_echo.members;
  mine warmth_echo.seats; peer warmth_echo.seats; r warmth_echo.rooms;
  report warmth_echo.receipts;
  t timestamptz:=clock_timestamp();
  protected boolean:=public.warmth_link__minor(me);
  can_speak boolean:=false;
  notices jsonb;
  call_state text:='idle';
  packets jsonb;
  other_id uuid;
  room_key uuid;
  action_ text:=p_action;
  done constant jsonb:='{"state":"closed"}'::jsonb;
begin
  if p_action is null or p_action not in ('status','apply','withdraw','join','poll','pass','leave','block','report',
      'send','offer','answer','hangup') or p_after is null or p_after<0 then
    raise exception 'LINK_BAD: 請確認操作';
  end if;
  membership:=warmth_echo.member_of(me);
  if p_action in ('apply','withdraw') then
    perform pg_advisory_xact_lock(hashtextextended('echo-person:'||me::text,0));
    if p_action='withdraw' or membership.person is not null then
      delete from warmth_echo.requests where person=me;
    else
      perform public.warmth_link__hit(me,'echo_apply',3,interval '1 day','一天最多申請三次');
      insert into warmth_echo.requests(person) values(me)
        on conflict(person) do update set requested=excluded.requested
        where warmth_echo.requests.requested<t-interval '14 days';
    end if;
  end if;
  if p_action in ('status','apply','withdraw') then
    select coalesce(jsonb_agg(q.person),'[]'::jsonb) into notices from (
      select s.person from warmth_echo.seats s where s.target=me and s.room is null
        and s.started>t-interval '90 seconds' and s.seen>t-interval '20 seconds'
        and warmth_echo.allowed(me,s.person,'friend')
      order by s.started desc limit 20
    ) q;
    return jsonb_build_object('eligible',membership.person is not null,
        'pending',membership.person is null and exists(select from warmth_echo.requests
           where person=me and requested>t-interval '14 days'),
        'protected',protected,'voice',coalesce(membership.voice,false) and not protected,
        'invites',notices);
  end if;
  if p_action='pass' then
    delete from warmth_echo.seats where person=p_friend and target=me and room is null;
    return done;
  end if;
  if p_ticket is null then raise exception 'LINK_BAD: 缺少會話'; end if;
  -- A device needs its own random ticket even when another tab uses the same account.
  perform pg_advisory_xact_lock(hashtextextended('echo-person:'||me::text,0));
  if p_action='join' then
    if p_topic is null or p_topic not in ('daily','anime','gaming','language','art','friend') or
       (p_topic='friend') is distinct from (p_friend is not null) or
       p_pub is null or octet_length(p_pub)<>87 or p_pub !~ '^B[A-P][A-Za-z0-9_-]{85}$' then
      raise exception 'LINK_BAD: 無法建立安全連線';
    end if;
    if (p_topic='friend' and not warmth_echo.allowed(me,p_friend,p_topic))
       or (p_topic<>'friend' and membership.person is null) then
      raise exception 'LINK_FORBIDDEN: 請確認年齡分區、好友關係與互動權限';
    end if;
    if exists(select from warmth_echo.cancelled where person=me and ticket=p_ticket and expires>t)
       or exists(select from warmth_echo.receipts where person=me and ticket=p_ticket
                   and not exists(select from warmth_echo.seats where person=me and ticket=p_ticket)) then
      return done;
    end if;
    perform warmth_echo.prune();
    select * into mine from warmth_echo.seats where person=me;
    if found then
      if mine.ticket<>p_ticket or mine.pub<>p_pub or mine.target is distinct from p_friend or mine.subject<>p_topic then
        raise exception 'LINK_BUSY: 已在其他視窗等待或交談，請先離開原會話';
      end if;
    else
      perform public.warmth_link__hit(me,'echo_match',12,interval '10 minutes','配對次數過多，請稍後再試');
      -- No lock inversion when both peers enter the queue simultaneously.
      perform pg_advisory_xact_lock(hashtextextended('echo-pool:'||
        case when p_topic='friend' then least(me,p_friend)::text||greatest(me,p_friend)::text
             else membership.cohort::text||p_topic end,0));
      t:=clock_timestamp();
      insert into warmth_echo.seats(person,ticket,subject,target,pub,cohort,proof)
        values(me,p_ticket,p_topic,p_friend,p_pub,
          case when p_topic<>'friend' then membership.cohort end,
          case when p_topic<>'friend' then membership.proof end) returning * into mine;
      select s.* into peer from warmth_echo.seats s
        where s.room is null and s.person<>me and s.pub<>p_pub and s.subject=p_topic
          and s.seen>t-interval '20 seconds' and s.started>t-interval '90 seconds'
          and ((p_topic='friend' and s.person=p_friend and s.target=me)
             or (p_topic<>'friend' and s.cohort=membership.cohort
                 and s.proof=(warmth_echo.member_of(s.person)).proof))
          and warmth_echo.allowed(me,s.person,p_topic)
        order by s.started,s.person limit 1 for update skip locked;
      if found then
        insert into warmth_echo.rooms(a,b,subject) values(peer.person,me,p_topic) returning * into r;
        update warmth_echo.seats set room=r.id where person in (me,peer.person);
        insert into warmth_echo.receipts(person,ticket,other,expires)
          values(me,p_ticket,peer.person,r.ends+interval '10 minutes'),
                (peer.person,peer.ticket,me,r.ends+interval '10 minutes');
      elsif p_topic='friend' then
        perform public.warmth_link__wake(array[p_friend],'echo-invite');
      end if;
    end if;
    action_:='poll';
  end if;

  if action_ in ('leave','report','block') then
    if action_ in ('report','block') then
      select * into report from warmth_echo.receipts where person=me and ticket=p_ticket and expires>t for update;
      if not found then raise exception 'LINK_GONE: 此次交流已逾期'; end if;
      insert into warmth_echo.blocks(person,other) values(me,report.other) on conflict do nothing;
      if action_='report' and not report.reported then
        if p_reason is null or p_reason not in ('harassment','contact','minor','spam','threat') then
          raise exception 'LINK_BAD: 請選擇檢舉原因';
        end if;
        perform public.warmth_link__hit(me,'echo_report',15,interval '1 day','已達檢舉上限，請先封鎖');
        insert into public.warmth_friend_reports(reporter,target,reason)
          values(me,report.other,'echo/'||p_reason);
        update warmth_echo.receipts set reported=true where person=me and ticket=p_ticket;
      end if;
    end if;
    if action_='leave' then
      if not exists(select from warmth_echo.seats where person=me and ticket=p_ticket) then
        perform public.warmth_link__hit(me,'echo_cancel',24,interval '10 minutes','請稍候');
      end if;
      insert into warmth_echo.cancelled values (me,p_ticket,t+interval '2 minutes') on conflict do nothing;
    end if;
    delete from warmth_echo.seats where person=me and ticket=p_ticket and room is null returning target into other_id;
    if other_id is not null then perform public.warmth_link__wake(array[other_id],'echo-invite'); end if;
    delete from warmth_echo.rooms where id=(select room from warmth_echo.seats where person=me and ticket=p_ticket);
    return done || jsonb_build_object('blocked',action_ in ('report','block'),'reported',action_='report');
  end if;

  select s.room into room_key from warmth_echo.seats s where s.person=me and s.ticket=p_ticket;
  if not found then return done; end if;
  if room_key is null then
    select s.* into mine from warmth_echo.seats s where s.person=me and s.ticket=p_ticket for update;
    if not found then return done; end if;
    room_key:=mine.room;
    if room_key is null then
      if mine.seen<=t-interval '20 seconds' or mine.started<=t-interval '90 seconds'
          or (mine.subject='friend' and not warmth_echo.allowed(me,mine.target,'friend'))
          or (mine.subject<>'friend' and (membership.person is null or mine.proof<>membership.proof)) then
        delete from warmth_echo.seats where person=me;
        return done;
      end if;
      if action_<>'poll' then raise exception 'LINK_GONE: 配對未完成'; end if;
      update warmth_echo.seats set seen=t where person=me and seen<t-interval '2 seconds';
      return jsonb_build_object('state','waiting','ttl',greatest(0,floor(extract(epoch from mine.started+interval '90 seconds'-t))));
    end if;
  end if;
  if (p_room is not null and p_room<>room_key) or (p_room is null and action_<>'poll') then return done; end if;
  select * into r from warmth_echo.rooms where id=room_key and me in (a,b) for update;
  if not found then return done; end if;
  t:=clock_timestamp();
  other_id:=case when r.a=me then r.b else r.a end;
  select * into mine from warmth_echo.seats where person=me and room=r.id and ticket=p_ticket;
  select * into peer from warmth_echo.seats where person=other_id and room=r.id;
  partner:=warmth_echo.member_of(other_id);
  if mine.person is null or peer.person is null or r.ends<=t
     or least(mine.seen,peer.seen)<=t-interval '20 seconds'
     or not warmth_echo.allowed(me,other_id,r.subject)
     or (r.subject<>'friend' and (mine.proof is distinct from membership.proof or peer.proof is distinct from partner.proof)) then
    delete from warmth_echo.rooms where id=r.id;
    return done;
  end if;
  if mine.bucket>t-interval '1 second' and mine.operations>=12 then raise exception 'LINK_RATE: 操作太快'; end if;
  update warmth_echo.seats set seen=t,
    bucket=case when bucket<=t-interval '1 second' then t else bucket end,
    operations=case when bucket<=t-interval '1 second' then 1 else operations+1 end where person=me;
  can_speak:=not protected and not public.warmth_link__minor(other_id)
    and coalesce(membership.voice,false) and coalesce(partner.voice,false);
  if r.call_id is not null and (not can_speak or r.deadline<=t) then
    update warmth_echo.rooms set call_id=null,caller=null,connected=false,deadline=null where id=r.id returning * into r;
  end if;
  if action_='send' then
    if p_tag is null or p_box is null or octet_length(p_box) not between 47 and 4096
      or p_box !~ '^E1\.[A-Za-z0-9_-]+$' then raise exception 'LINK_BAD: 加密格式有誤'; end if;
    if not exists(select from warmth_echo.packets where room=r.id and from_a=(me=r.a) and tag=p_tag) then
      if r.counter>=400 then raise exception 'LINK_RATE: 本次交流已達訊息上限'; end if;
      perform public.warmth_link__hit(me,'echo_text',20,interval '10 seconds','請放慢傳送速度');
      update warmth_echo.rooms set counter=counter+1 where id=r.id returning * into r;
      insert into warmth_echo.packets values(r.id,r.counter,me=r.a,p_tag,p_box);
    end if;
  elsif action_='offer' then
    if not can_speak then raise exception 'LINK_PROTECTED: 目前的權限不允許通話'; end if;
    if r.call_id is null then
      perform public.warmth_link__hit(me,'echo_voice',3,interval '2 minutes','請稍後再邀請');
      update warmth_echo.rooms set call_id=gen_random_uuid(),caller=me,connected=false,
        deadline=least(t+interval '30 seconds',r.ends) where id=r.id returning * into r;
    end if;
  elsif action_='answer' then
    if not can_speak or r.caller=me or p_call is null or r.call_id is distinct from p_call or r.connected then
      raise exception 'LINK_GONE: 邀請已失效';
    end if;
    update warmth_echo.rooms set connected=true,deadline=least(t+interval '5 minutes',r.ends)
      where id=r.id returning * into r;
  elsif action_='hangup' then
    if p_call is not null and r.call_id=p_call then
      update warmth_echo.rooms set call_id=null,caller=null,connected=false,deadline=null where id=r.id returning * into r;
    end if;
  end if;
  if r.call_id is not null then
    call_state:=case when r.connected then 'live' when r.caller=me then 'outgoing' else 'incoming' end;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('seq',p.seq,'tag',p.tag,'box',p.box) order by p.seq),'[]'::jsonb)
    into packets from (select q.seq,q.tag,q.box from warmth_echo.packets q where q.room=r.id
      and q.from_a<>(me=r.a) and q.seq>p_after order by q.seq limit 32) p;
  -- No account ID, membership, profile, queue ticket, network address or friend code.
  return jsonb_build_object('state','paired','topic',r.subject,'room',r.id,'first',me=r.a,'key',peer.pub,
    'voice',can_speak,'call',call_state,'nonce',r.call_id,'messages',packets,
    'ttl',greatest(0,floor(extract(epoch from r.ends-t))),
    'callTtl',case when r.call_id is null then 0 else greatest(0,floor(extract(epoch from r.deadline-t))) end);
end $$;
revoke all on function public.warmth_link_echo(text,uuid,text,text,uuid,uuid,uuid,uuid,text,integer,text)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_echo(text,uuid,text,text,uuid,uuid,uuid,uuid,text,integer,text) to authenticated;
notify pgrst, 'reload schema';
commit;

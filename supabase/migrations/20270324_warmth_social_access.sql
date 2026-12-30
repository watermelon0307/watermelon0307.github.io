-- WARMTH SOCIAL: a signed-in user needs no invitation, application, or operator
-- approval. Contact-only access is NOT proof of age. 'cohort' is an internal
-- partition key on existing rows; no client supplies a group, band, or proof.
-- Previously restricted posts remain in their original partition.
begin;
set local lock_timeout='3s';

-- Keep the existing voice constraint (voice implies band = '18+'). Contact
-- records have no age claim and no expiry. Time limits on age results remain.
alter table warmth_echo.members
  drop constraint if exists members_band_check,
  drop constraint if exists members_check1,
  drop constraint if exists members_scope_duration,
  add constraint members_band_check check (band in ('contacts','protected_contacts','13-15','16-17','18+')),
  add constraint members_scope_duration check (
    case when band in ('contacts','protected_contacts')
      then not voice and expires='infinity' and isfinite(checked_at)
      else isfinite(expires) and expires>checked_at and expires<=checked_at+interval '90 days' end
  );
-- One monotone revision per account prevents delayed provider notifications
-- from restoring permissions after a restriction. Never persist a name, photo,
-- document, birth date, provider payload, or the verification token here.
create table if not exists warmth_echo.identity_revisions (
  person uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  revision bigint not null check (revision>0)
);
alter table warmth_echo.identity_revisions enable row level security;
revoke all on warmth_echo.identity_revisions from public,anon,authenticated,service_role;

-- Stable partitions, intentionally unrelated to any existing closed audience.
create or replace function warmth_echo.partition_for(b text)
returns uuid language sql immutable set search_path='' as $$
  select case b
    when 'contacts' then '6fd27994-7da8-4bc6-9b39-4ccf587058ea'::uuid
    when 'protected_contacts' then '79d95ab6-0844-4b56-86a7-a05135b22974'::uuid
    when '13-15' then '5cf1e61d-70a7-426e-bb78-024689ee5f7c'::uuid
    when '16-17' then '21540d33-9ac2-44ac-9bc2-32c441697293'::uuid
    when '18+' then '6d6c72e7-e3b0-4491-82f4-f5699a4bc88c'::uuid
  end
$$;
create or replace function warmth_echo.scope_for(b text)
returns text language sql immutable set search_path='' as $$
  select case when b is null then 'closed' when b='18+' then 'age' else 'friends' end
$$;

-- Only the caller's own state is initialized. Read checks against a potential
-- peer must never mutate that peer or infer adulthood from a missing flag.
create or replace function warmth_echo.member_of(x uuid)
returns warmth_echo.members language sql stable set search_path='' as $$
  select m from warmth_echo.members m where m.person=x and m.checked_at<=statement_timestamp()
    and m.expires>statement_timestamp()
    and (m.band not in ('18+','contacts'))=public.warmth_link__minor(x)
$$;
create or replace function warmth_echo.access_for(x uuid)
returns warmth_echo.members language plpgsql set search_path='' as $$
declare
  m warmth_echo.members;
  b text;
begin
  m:=warmth_echo.member_of(x);
  if m.person is not null or x is null then return m; end if;
  -- Never replace a revoked, expired, or mismatched identity result with
  -- contact access. Serialize initial creation against a provider update.
  perform pg_advisory_xact_lock(hashtextextended('social-access:'||x::text,0));
  if exists(select from warmth_echo.identity_revisions where person=x) then
    return warmth_echo.member_of(x);
  end if;
  b:=case when public.warmth_link__minor(x) then 'protected_contacts' else 'contacts' end;
  insert into warmth_echo.members(person,cohort,band,voice,checked_at,expires)
    values(x,warmth_echo.partition_for(b),b,false,statement_timestamp(),'infinity')
    on conflict(person) do update set cohort=excluded.cohort,band=excluded.band,voice=false,
       checked_at=excluded.checked_at,expires=excluded.expires
    where warmth_echo.members.band in ('contacts','protected_contacts')
      and warmth_echo.members.band<>excluded.band;
  return warmth_echo.member_of(x);
end $$;

-- Do not silently expand who can see an existing card when the account changes
-- age status. The existing echo_authority and stage_authority triggers close
-- active sessions and rotate proofs. The version bump rejects stale drafts.
create or replace function warmth_echo.reset_disclosure()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update warmth_stars.profiles set disclosure=null,requests=false,handle=gen_random_uuid(),version=version+1
    where person=old.person and (disclosure is not null or requests);
  delete from warmth_stars.follows where person=old.person or other=old.person;
  delete from warmth_stars.meetings where sender=old.person or recipient=old.person;
  return null;
end $$;
create or replace trigger social_new_audience after update or delete on warmth_echo.members
  for each row execute function warmth_echo.reset_disclosure();

-- A direct invitation is still bilateral. Every anonymous contact, post,
-- reply, follow, and profile view is bounded by the same live permission check.
create or replace function warmth_echo.allowed(x uuid,y uuid,subject_ text)
returns boolean language plpgsql stable set search_path='' as $$
declare one warmth_echo.members; two warmth_echo.members;
begin
  if x is null or y is null or x=y or public.warmth_link__is_blocked(x,y) or
    exists(select from warmth_echo.blocks where (person,other) in ((x,y),(y,x))) then return false; end if;
  one:=warmth_echo.member_of(x);
  two:=warmth_echo.member_of(y);
  if subject_='friend' then
    if not public.warmth_link__social_pair(x,y) then return false; end if;
    -- Existing named friends may invite a peer who hasn't opened Social yet.
    if not public.warmth_link__minor(x) and not public.warmth_link__minor(y) then
      return not exists(select from warmth_echo.identity_revisions i
         where (i.person=x and one.person is null) or (i.person=y and two.person is null));
    end if;
  end if;
  if one.person is null or two.person is null or one.band<>two.band or one.cohort<>two.cohort then
    return false;
  end if;
  if one.band<>'18+' or exists(select from public.warmth_link_friends
                               where (user_id,friend_id) in ((x,y),(y,x))) then
    return public.warmth_link__social_pair(x,y);
  end if;
  return true;
end $$;

-- This is a UI hint, not authority. The candidate and both consent flags are
-- checked again on join, on every poll and when reading shared content.
create or replace function warmth_echo.has_contact(x uuid,b text)
returns boolean language sql stable set search_path='' as $$
  select exists (
    select from public.warmth_link_friends f
    left join warmth_echo.members m on m.person=f.friend_id
    where f.user_id=x and f.invites_on and f.messages_on
      and public.warmth_link__social_pair(x,f.friend_id)
      and not exists(select from warmth_echo.blocks a
        where (a.person,a.other) in ((x,f.friend_id),(f.friend_id,x)))
      and (m.band=b and warmth_echo.allowed(x,f.friend_id,'daily')
        or (m.person is null and b in ('contacts','protected_contacts')
          and not exists(select from warmth_echo.identity_revisions i where i.person=f.friend_id)))
  )
$$;
revoke all on all functions in schema warmth_echo from public,anon,authenticated,service_role;

-- Future trusted identity adapter. Only a server which has already verified
-- provider authentication and account binding may submit a result. Use
-- 'restricted' (including under-13 or revoked results) to close access.
create or replace function public.warmth_social_identity_result(
  p_user uuid,p_revision bigint,p_band text,p_valid_until timestamptz default null,p_voice boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  x uuid;
  prev bigint;
  t timestamptz;
begin
  if p_user is null or p_revision is null or p_revision<=0 or p_band is null
     or p_band not in ('restricted','13-15','16-17','18+') or p_voice is null
     or (p_voice and p_band<>'18+') then
    raise exception 'LINK_BAD: 身分結果格式有誤';
  end if;
  select id into x from public.warmth_link_profiles where user_id=p_user;
  if x is null then raise exception 'LINK_NO_PROFILE: 帳號尚未建立社交名片'; end if;
  perform pg_advisory_xact_lock(hashtextextended('social-access:'||x::text,0));
  select revision into prev from warmth_echo.identity_revisions where person=x;
  if prev is not null and p_revision<=prev then return '{"applied":false}'::jsonb; end if;
  t:=clock_timestamp();
  if p_band<>'restricted' and (p_valid_until is null or not isfinite(p_valid_until)
      or p_valid_until<=t or p_valid_until>t+interval '90 days') then
    raise exception 'LINK_BAD: 年齡結果必須有效且期限不得超過 90 天';
  end if;
  insert into warmth_echo.identity_revisions(person,revision) values(x,p_revision)
    on conflict(person) do update set revision=excluded.revision;
  -- A mismatch closes all access. The adapter cannot disable OS protection.
  if p_band='restricted' or (p_band<>'18+') is distinct from public.warmth_link__minor(x) then
    delete from warmth_echo.members where person=x;
    delete from warmth_echo.rooms where x in (a,b);
    delete from warmth_echo.seats where person=x or target=x;
    return '{"applied":true,"scope":"closed"}'::jsonb;
  end if;
  insert into warmth_echo.members(person,cohort,band,voice,checked_at,expires)
    values(x,warmth_echo.partition_for(p_band),p_band,p_voice,t,p_valid_until)
    on conflict(person) do update set cohort=excluded.cohort,band=excluded.band,
      voice=excluded.voice,checked_at=excluded.checked_at,expires=excluded.expires;
  return jsonb_build_object('applied',true,'scope',warmth_echo.scope_for(p_band));
end $$;
revoke all on function public.warmth_social_identity_result(uuid,bigint,text,timestamptz,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_social_identity_result(uuid,bigint,text,timestamptz,boolean) to service_role;



-- Joining is private. Listing is per planet and bound to the public card
-- handle, which rotates on revocation and age / audience changes.
alter table warmth_stars.subscriptions add column if not exists listed_as uuid;
create index if not exists stars_listed_cards on warmth_stars.subscriptions(planet,listed_as)
  where listed_as is not null;
alter table warmth_stars.picks
  drop constraint if exists picks_pos_check,
  add constraint picks_pos_check check (pos between 1 and 50);
alter table warmth_stars.picks
  add column if not exists friend_view boolean not null default false;
alter table warmth_stars.picks
  drop constraint if exists picks_friend_view,
  add constraint picks_friend_view check (not friend_view or (not shown and not matching));

create or replace function warmth_stars.card(x uuid,y uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',p.handle,'alias',p.alias,'intro',p.intro,'symbol',p.symbol,
    'cover',p.cover,'mbti',p.mbti,'lang',p.lang,'method',p.method,'goal',p.goal,'style',p.style,
    'requests',p.requests,'common',warmth_stars.matches(x,y),
    'tags',coalesce((select jsonb_agg(k.tag order by k.pos) from warmth_stars.picks k
         where k.person=y and (k.shown or (k.friend_view and public.warmth_link__social_pair(x,y)))),'[]'::jsonb),
    'following',exists(select from warmth_stars.follows where person=x and other=y
      and proof=(warmth_echo.member_of(x)).proof and other_proof=p.disclosure))
  from warmth_stars.profiles p where p.person=y and warmth_stars.visible(x,y)
$$;

create or replace function warmth_stars.settings(x uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('version',p.version,'alias',p.alias,'intro',p.intro,'symbol',p.symbol,
    'cover',p.cover,'goal',p.goal,'method',p.method,'style',p.style,'mbti',p.mbti,'lang',p.lang,
    'discoverable',coalesce(p.disclosure=(warmth_echo.member_of(x)).proof,false),'requests',p.requests,
    'tags',coalesce((select jsonb_agg(jsonb_build_object('id',k.tag,'level',k.level,'phase',k.phase,
       'show',k.shown,'match',k.matching) ||
         case when k.friend_view then '{"friends":true}'::jsonb else '{}'::jsonb end order by k.pos) from warmth_stars.picks k where k.person=x),'[]'::jsonb))
  from warmth_stars.profiles p where p.person=x
$$;
revoke all on function warmth_stars.card(uuid,uuid),warmth_stars.settings(uuid) from public,anon,authenticated,service_role;

create or replace function public.warmth_link_echo(
  p_action text default 'status', p_ticket uuid default null, p_topic text default null,
  p_pub text default null, p_friend uuid default null, p_room uuid default null,
  p_call uuid default null, p_tag uuid default null, p_box text default null,
  p_after integer default 0, p_reason text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  meeting_id uuid;
  planet_id text;
  can_exchange boolean:=false;
  identity_card jsonb;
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
  if p_action is null or p_action not in ('status','join','poll','pass','leave','block','report',
      'send','offer','answer','hangup','share_card','hide_card') or p_after is null or p_after<0 then
    raise exception 'LINK_BAD: 請確認操作';
  end if;
  if p_action in ('status','join') then
    membership:=warmth_echo.access_for(me);
  else
    membership:=warmth_echo.member_of(me);
  end if;
  if p_action='status' then
    select coalesce(jsonb_agg(q.person),'[]'::jsonb) into notices from (
      select s.person from warmth_echo.seats s where s.target=me and s.room is null
        and s.started>t-interval '90 seconds' and s.seen>t-interval '20 seconds'
        and warmth_echo.allowed(me,s.person,'friend')
      order by s.started desc limit 20
    ) q;
    return jsonb_build_object('eligible',membership.person is not null,
        'scope',warmth_echo.scope_for(membership.band),
        'hasPeers',case when membership.band='18+' then true
                        when membership.person is null then false
                        else warmth_echo.has_contact(me,membership.band) end,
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
    if p_topic='meet' then
      meeting_id:=p_friend;
      p_friend:=null;
      if not coalesce((warmth_stars.invitation(me,meeting_id)).accepted,false) then
        raise exception 'LINK_FORBIDDEN: 需要雙方同意才能進入這次會話'; end if;
    elsif p_topic='planet' then
      planet_id:=p_reason;
      if planet_id is null or not warmth_stars.in_scope(me,planet_id) or not exists(
        select from warmth_stars.subscriptions where person=me and planet=planet_id) then
        raise exception 'LINK_FORBIDDEN: 需要先加入同一個星球'; end if;
    elsif p_topic in ('soul','same') and not exists(select from warmth_stars.picks where person=me and matching) then
      raise exception 'LINK_FORBIDDEN: 請在「你的興趣」選擇至少一個用於配對的標籤';
    elsif p_topic='voice' and not coalesce(membership.voice,false) then
      raise exception 'LINK_PROTECTED: 目前的權限不允許通話';
    end if;
    if p_topic is null or p_topic not in ('daily','anime','gaming','language','art','friend','soul','same','study','music','today','voice','meet','planet') or
       (p_topic='friend') is distinct from (p_friend is not null) or
       p_pub is null or octet_length(p_pub)<>87 or p_pub !~ '^B[A-P][A-Za-z0-9_-]{85}$' then
      raise exception 'LINK_BAD: 無法建立安全連線';
    end if;
    if (p_topic='friend' and not warmth_echo.allowed(me,p_friend,p_topic))
       or (p_topic<>'friend' and membership.person is null) then
      raise exception 'LINK_FORBIDDEN: 請確認年齡分區、好友關係與互動權限';
    end if;
    if membership.band in ('contacts','protected_contacts') and p_topic<>'friend'
       and not warmth_echo.has_contact(me,membership.band) then
      raise exception 'LINK_FORBIDDEN: 目前沒有可配對的雙向好友';
    end if;
    if exists(select from warmth_echo.cancelled where person=me and ticket=p_ticket and expires>t)
       or exists(select from warmth_echo.receipts where person=me and ticket=p_ticket
                   and not exists(select from warmth_echo.seats where person=me and ticket=p_ticket)) then
      return done;
    end if;
    perform warmth_echo.prune();
    select * into mine from warmth_echo.seats where person=me;
    if found then
      if mine.ticket<>p_ticket or mine.pub<>p_pub or mine.target is distinct from p_friend or mine.subject<>p_topic
         or mine.meeting is distinct from meeting_id or mine.planet is distinct from planet_id then
        raise exception 'LINK_BUSY: 已在其他視窗等待或交談，請先離開原會話';
      end if;
    else
      perform public.warmth_link__hit(me,'echo_match',12,interval '10 minutes','配對次數過多，請稍後再試');
      -- No lock inversion when both peers enter the queue simultaneously.
      perform pg_advisory_xact_lock(hashtextextended('echo-pool:'||
        case when p_topic='friend' then least(me,p_friend)::text||greatest(me,p_friend)::text
             else membership.cohort::text||p_topic||coalesce(planet_id,meeting_id::text,'') end,0));
      t:=clock_timestamp();
      insert into warmth_echo.seats(person,ticket,subject,target,pub,cohort,proof,meeting,planet)
        values(me,p_ticket,p_topic,p_friend,p_pub,
          case when p_topic<>'friend' then membership.cohort end,
          case when p_topic<>'friend' then membership.proof end,meeting_id,planet_id) returning * into mine;
      select s.* into peer from warmth_echo.seats s
        where s.room is null and s.person<>me and s.pub<>p_pub and s.subject=p_topic
          and s.seen>t-interval '20 seconds' and s.started>t-interval '90 seconds'
          and ((p_topic='friend' and s.person=p_friend and s.target=me)
             or (p_topic<>'friend' and s.cohort=membership.cohort
                 and s.proof=(warmth_echo.member_of(s.person)).proof))
          and (membership.band='18+' or p_topic='friend' or exists(
              select from public.warmth_link_friends f where f.user_id=me and f.friend_id=s.person))
          and s.meeting is not distinct from meeting_id and s.planet is not distinct from planet_id
          and (p_topic<>'planet' or (warmth_stars.in_scope(s.person,planet_id)
            and exists(select from warmth_stars.subscriptions where person=s.person and planet=planet_id)))
          and warmth_echo.allowed(me,s.person,p_topic)
          and case p_topic
              when 'voice' then (warmth_echo.member_of(s.person)).voice
              when 'soul' then warmth_stars.rank_pair(me,s.person)>0
              when 'same' then exists(select from warmth_stars.picks va join warmth_stars.picks vb using(tag)
                   where va.person=me and vb.person=s.person and va.matching and vb.matching)
              else true end
        order by case when p_topic in ('soul','same','music','study','gaming','planet') then
                   warmth_stars.rank_pair(me,s.person) else 0 end desc,s.started,s.person
        limit 1 for update skip locked;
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
          or (mine.subject='meet' and not coalesce((warmth_stars.invitation(me,mine.meeting)).accepted,false))
          or (mine.subject='planet' and (not warmth_stars.in_scope(me,mine.planet) or not exists(
            select from warmth_stars.subscriptions where person=me and planet=mine.planet)))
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
     or (r.subject='meet' and not coalesce((warmth_stars.invitation(me,mine.meeting)).accepted,false))
     or (r.subject='planet' and (not warmth_stars.in_scope(me,mine.planet) or not warmth_stars.in_scope(other_id,mine.planet)
        or (select count(*) from warmth_stars.subscriptions where person in (me,other_id) and planet=mine.planet)<>2))
     or (r.subject<>'friend' and (mine.proof is distinct from membership.proof or peer.proof is distinct from partner.proof)) then
    delete from warmth_echo.rooms where id=r.id;
    return done;
  end if;
  if mine.bucket>t-interval '1 second' and mine.operations>=12 then raise exception 'LINK_RATE: 操作太快'; end if;
  update warmth_echo.seats set seen=t,
    bucket=case when bucket<=t-interval '1 second' then t else bucket end,
    operations=case when bucket<=t-interval '1 second' then 1 else operations+1 end where person=me;
  can_speak:=not protected and not public.warmth_link__minor(other_id)
    and coalesce(membership.voice,false) and coalesce(partner.voice,false)
    and membership.band='18+' and partner.band='18+';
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
  -- Two explicit actions for this room only. A single opt-in shares nothing.
  -- Protected users cannot exchange identity. Never return a primary UUID.
  can_exchange:=r.subject<>'friend' and membership.band='18+' and partner.band='18+'
    and not protected and not public.warmth_link__minor(other_id)
    and (select count(*) from public.warmth_link_profiles where id in (me,other_id) and requests_on)=2;
  if action_ in ('share_card','hide_card') then
    if action_='share_card' and not coalesce(can_exchange,false) then
      raise exception 'LINK_PROTECTED: 這次交流不提供交換名片'; end if;
    update warmth_echo.seats set share_card=action_='share_card' where person=me returning * into mine;
  end if;
  if can_exchange and mine.share_card and peer.share_card then
    select jsonb_build_object('nickname',nickname,'code',code) into identity_card
       from public.warmth_link_profiles where id=other_id;
  end if;
  return jsonb_build_object('state','paired','topic',r.subject,'room',r.id,'first',me=r.a,'key',peer.pub,
    'exchange',coalesce(can_exchange,false),'shared',mine.share_card and coalesce(can_exchange,false),
    'proposed',peer.share_card and coalesce(can_exchange,false),'card',identity_card,
    'common',case when r.subject in ('soul','same','music','study','gaming','planet') then warmth_stars.matches(me,other_id)
        else '[]'::jsonb end,
    'voice',can_speak,'call',call_state,'nonce',r.call_id,'messages',packets,
    'ttl',greatest(0,floor(extract(epoch from r.ends-t))),
    'callTtl',case when r.call_id is null then 0 else greatest(0,floor(extract(epoch from r.deadline-t))) end);
end $$;
revoke all on function public.warmth_link_echo(text,uuid,text,text,uuid,uuid,uuid,uuid,text,integer,text)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_echo(text,uuid,text,text,uuid,uuid,uuid,uuid,text,integer,text) to authenticated;

create or replace function public.warmth_link_stars(
 p_action text default 'home', p_data jsonb default '{}', p_planet text default null, p_ref uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=public.warmth_link__me();
  m warmth_echo.members:=warmth_echo.access_for(me);
  x warmth_stars.profiles;
  v jsonb; c text; key_ text; custom_ text; title_ text; detail text;
  k smallint:=0; p smallint; n integer; shown boolean; use_ boolean;
  u uuid; item warmth_stars.planets; result jsonb; visible_ boolean;
  friend_only boolean; normalized text; labels_ text[]:='{}'; previous_ text[]; added_ text[]:='{}';
begin
  if p_action is null or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>24576
    or p_action not in ('home','save','join','leave','request','cancel','settings','members','listing','people','card','follow','unfollow','followers','following') then
    raise exception 'LINK_BAD: 請確認操作';
  end if;
  if p_action in ('save','follow','request','join','settings','listing') and p_data ? 'expected_scope'
    and p_data->>'expected_scope' is distinct from warmth_echo.scope_for(m.band) then
    raise exception 'LINK_AUDIENCE: 交流範圍已變更，請重新開啟後確認分享對象';
  end if;
  if p_action='members' then
    if m.person is null or not warmth_stars.in_scope(me,p_planet) or not exists (
        select from warmth_stars.subscriptions where person=me and planet=p_planet)
      then raise exception 'LINK_GONE: 請先加入這個星球'; end if;
    select coalesce(jsonb_agg(warmth_stars.card(me,q.person) order by q.listed_as),'[]'::jsonb)
    into result from (
      select s.person,s.listed_as from warmth_stars.subscriptions s
      join warmth_stars.profiles f on f.person=s.person and f.handle=s.listed_as
      where s.planet=p_planet and s.listed_as is not null and (p_ref is null or s.listed_as>p_ref)
        and (m.band='18+' or exists(select from public.warmth_link_friends rel
          where rel.user_id=me and rel.friend_id=s.person))
        and warmth_stars.visible(me,s.person) and warmth_stars.in_scope(s.person,p_planet)
      order by s.listed_as limit 32
    ) q;
    return result;
  end if;
  if p_action='people' or p_action in ('followers','following') then
    if m.person is null then return '[]'::jsonb; end if;
    -- Score only eligible profiles. Aggregate their picks in one pass and
    -- share the exact same weights as the live two-person queue.
    with eligible as materialized (
      select t.person,t.handle,t.goal,t.method,t.style
        from warmth_stars.profiles t join warmth_echo.members z on z.person=t.person
        where z.cohort=m.cohort and z.band=m.band and t.disclosure=z.proof and t.person<>me
        and z.checked_at<=statement_timestamp() and z.expires>statement_timestamp()
        and (z.band not in ('18+','contacts'))=public.warmth_link__minor(z.person)
        and (m.band='18+' or exists(select from public.warmth_link_friends f
          where f.user_id=me and f.friend_id=z.person))
        and not exists(select from warmth_echo.blocks b where b.person=me and b.other=z.person)
        and not exists(select from warmth_echo.blocks b where b.person=z.person and b.other=me)
        and not exists(select from public.warmth_link_blocks b where b.user_id=me and b.blocked_id=z.person)
        and not exists(select from public.warmth_link_blocks b where b.blocked_id=me and b.user_id=z.person)
        and ((z.band='18+' and not exists(select from public.warmth_link_friends f where
            (f.user_id,f.friend_id) in ((me,z.person),(z.person,me)))) or public.warmth_link__social_pair(me,z.person))
        and (p_planet is null or exists(select from warmth_stars.picks pick where pick.person=t.person
            and pick.shown and pick.matching and pick.planet=p_planet))
        and (nullif(p_data->>'tag','') is null or exists(select from warmth_stars.picks pick
            where pick.person=t.person and pick.shown and pick.matching and pick.tag=p_data->>'tag'))
        and (p_action='people' or (m.proof is not null and exists(select from warmth_stars.follows f where
          (p_action='followers' and f.person=t.person and f.other=me and f.proof=z.proof and f.other_proof=m.proof
             and warmth_stars.visible(t.person,me))
          or (p_action='following' and f.person=me and f.other=t.person and f.proof=m.proof and f.other_proof=z.proof))))
    ), mine as materialized (
      select * from warmth_stars.picks where person=me and matching
    ), groups_ as (select distinct planet from mine),
    pairs as (
      select e.person,e.handle,e.goal,e.method,e.style,count(distinct b.planet) ng,count(distinct d.planet) cg,
        count(b.tag) nt,count(a.tag) ct,avg(1.0-abs(a.level-b.level)/5.0) affinity
      from eligible e left join warmth_stars.picks b on b.person=e.person and b.matching
        left join mine a on a.tag=b.tag
        left join groups_ d on d.planet=b.planet
      group by e.person,e.handle,e.goal,e.method,e.style
    )
    select coalesce(jsonb_agg(warmth_stars.card(me,q.person) order by q.score desc,q.handle),'[]'::jsonb)
    into result from (
      -- Recheck the central visibility rule before pagination and disclosure.
      select ranked.* from (
        select g.person,g.handle,warmth_stars.score(g.cg,(select count(*) from groups_)+g.ng-g.cg,
          g.ct,(select count(*) from mine)+g.nt-g.ct,g.affinity,
          g.goal=y.goal,g.method=y.method,4 in(g.method,y.method),g.style=y.style and g.style<>0) score
        from pairs g left join warmth_stars.profiles y on y.person=me
        order by score desc,g.handle offset 0
      ) ranked where warmth_stars.visible(me,ranked.person) limit 32
    ) q;
    return result;
  end if;
  if p_action in ('follow','unfollow','card') then
    select person into u from warmth_stars.profiles where handle=p_ref;
    if p_action='unfollow' then delete from warmth_stars.follows where person=me and other=u;
    elsif u is null or not warmth_stars.visible(me,u) then raise exception 'LINK_GONE: 無法查看這張星友卡';
    elsif p_action='follow' then
      if not warmth_stars.visible(u,me) then raise exception 'LINK_FORBIDDEN: 先選擇是否展示星友卡，對方才能看見關注者'; end if;
      perform public.warmth_link__hit(me,'star-follow',25,interval '1 hour','關注次數過多');
      insert into warmth_stars.follows values(me,u,m.proof,(warmth_echo.member_of(u)).proof)
        on conflict(person,other) do update set proof=excluded.proof, other_proof=excluded.other_proof;
    end if;
    return warmth_stars.card(me,u);
  end if;
  if p_action<>'home' then
    perform pg_advisory_xact_lock(hashtextextended('star-person:'||me::text,0));
    perform public.warmth_link__hit(me,'star-edit',45,interval '1 minute','操作太快，請稍候');
  end if;
  if p_action='save' then
    insert into warmth_stars.profiles(person) values(me) on conflict do nothing;
    select * into x from warmth_stars.profiles where person=me for update;
    if x.version is distinct from (p_data->>'version')::integer then raise exception 'LINK_STALE: 興趣已在其他裝置變更，請重新載入'; end if;
    if jsonb_typeof(p_data->'tags') is distinct from 'array' or jsonb_array_length(p_data->'tags')>50 then
      raise exception 'LINK_BAD: 最多可選 50 項興趣'; end if;
    visible_:=coalesce(p_data->'discoverable'='true'::jsonb,false);
    if visible_ and m.person is null then raise exception 'LINK_FORBIDDEN: 目前無法公開星友卡，請確認帳號權限'; end if;
    title_:=warmth_stars.clean(p_data->>'alias',20,not visible_);
    detail:=warmth_stars.clean(p_data->>'intro',120);
    if length(coalesce(p_data->>'mbti',''))>0 and upper(p_data->>'mbti') !~ '^[EI][NS][TF][JP]$' then
      raise exception 'LINK_BAD: 請輸入四個 MBTI 字母或留空'; end if;
    update warmth_stars.profiles set version=version+1,alias=title_,intro=detail,
      handle=case when (disclosure is not null and not visible_) or (visible_ and disclosure is distinct from m.proof)
        then gen_random_uuid() else handle end,
      symbol=coalesce((p_data->>'symbol')::smallint,0),cover=coalesce((p_data->>'cover')::smallint,0),
      goal=coalesce((p_data->>'goal')::smallint,0),method=coalesce((p_data->>'method')::smallint,0),
      style=coalesce((p_data->>'style')::smallint,0),mbti=upper(coalesce(p_data->>'mbti','')),
      lang=warmth_stars.clean(p_data->>'lang',36),disclosure=case when visible_ then m.proof end,
      requests=coalesce(p_data->'requests'='true'::jsonb,false)
      where person=me;
    if x.disclosure is not null and not visible_ then
       delete from warmth_stars.follows where person=me or other=me;
    end if;
    -- Preserve legacy selections that used the same word in two categories
    -- without permitting a new duplicate to use two positions.
    select coalesce(array_agg(tag),'{}'::text[]) into previous_ from warmth_stars.picks where person=me;
    delete from warmth_stars.picks where person=me;
    for v in select value from jsonb_array_elements(p_data->'tags') loop
      k:=k+1; key_:=v->>'id';
      select planet,label into c,custom_ from warmth_stars.catalog where id=key_;
      if not found then select planet,label into c,custom_ from warmth_stars.works where id=key_; end if;
      if not found then
        if key_ is null or left(key_,7)<>'custom/' then raise exception 'LINK_BAD: 未知的興趣標籤'; end if;
        custom_:=warmth_stars.clean(substr(key_,8),18,false);
        if custom_<>substr(key_,8) or custom_ ~ '[/<>]' then raise exception 'LINK_BAD: 請修改自訂興趣'; end if;
      end if;
      normalized:=regexp_replace(lower(normalize(custom_,NFKC)), '[[:space:]_.:·・，、!/-]+','','g');
      if (normalized='' and not key_=any(previous_)) or normalized=any(added_)
        or (normalized=any(labels_) and not key_=any(previous_)) then
        raise exception 'LINK_BAD: 已選擇這個興趣';
      end if;
      if not key_=any(previous_) then added_:=array_append(added_,normalized); end if;
      labels_:=array_append(labels_,normalized);
      p:=coalesce((v->>'phase')::smallint,0);
      n:=coalesce((v->>'level')::integer,3);
      shown:=coalesce(v->'show'='true'::jsonb,false);
      use_:=coalesce(v->'match'='true'::jsonb,false) and c is not null and c<>'calm' and p<>2;
      friend_only:=coalesce(v->'friends'='true'::jsonb,false);
      insert into warmth_stars.picks(person,pos,tag,planet,level,phase,shown,matching,friend_view)
        values(me,k,key_,c,n,p,shown and not friend_only,use_ and not friend_only,friend_only);
    end loop;
  elsif p_action='listing' then
    if jsonb_typeof(p_data->'listed') is distinct from 'boolean' then
      raise exception 'LINK_BAD: 請選擇名單顯示方式'; end if;
    if p_data->'listed'='true'::jsonb then
      select * into x from warmth_stars.profiles where person=me for update;
      if m.person is null or x.disclosure is distinct from m.proof or not warmth_stars.in_scope(me,p_planet)
         then raise exception 'LINK_FORBIDDEN: 請先開啟星友卡展示'; end if;
      if (p_data->>'version')::integer is distinct from x.version then
         raise exception 'LINK_STALE: 星友卡已變更，請重新開啟後確認'; end if;
      update warmth_stars.subscriptions set listed_as=x.handle where person=me and planet=p_planet;
      if not found then raise exception 'LINK_GONE: 請先加入這個星球'; end if;
    else
      update warmth_stars.subscriptions set listed_as=null where person=me and planet=p_planet;
    end if;
  elsif p_action in ('join','leave','request','cancel','settings') then
    select * into item from warmth_stars.planets where id=p_planet;
    if p_action='cancel' and item.owner=me and not item.approved then
      delete from warmth_stars.planets where id=p_planet and owner=me and not approved;
    elsif p_action='leave' then
      delete from warmth_stars.subscriptions where person=me and planet=p_planet;
    elsif item.id is null or not warmth_stars.in_scope(me,p_planet) then
      raise exception 'LINK_GONE: 星球尚未開放';
    elsif p_action='join' then
      insert into warmth_stars.subscriptions(person,planet) values(me,p_planet) on conflict do nothing;
    elsif p_action='request' and item.parent is null and m.person is not null then
      perform public.warmth_link__hit(me,'star-create',2,interval '1 day','今天申請次數已滿');
      if (select count(*) from warmth_stars.planets where owner=me and not approved)>=3 then
        raise exception 'LINK_RATE: 待審的星球申請已達上限'; end if;
      insert into warmth_stars.planets(id,category,title,about,prompt,symbol,topic,hue,parent,owner,cohort,band,rule)
      values('club-'||gen_random_uuid(),item.category,warmth_stars.clean(p_data->>'name',22,false),
        warmth_stars.clean(p_data->>'about',80,false),item.prompt,item.symbol,item.topic,item.hue,item.id,me,m.cohort,m.band,
        warmth_stars.clean(p_data->>'rule',160,false));
    elsif p_action='settings' and item.owner=me then
      update warmth_stars.planets set notice=warmth_stars.clean(p_data->>'notice',200),
        rule=warmth_stars.clean(p_data->>'rule',160,false),about=warmth_stars.clean(p_data->>'about',80,false)
        where id=item.id;
    else raise exception 'LINK_FORBIDDEN: 暫時無法管理這個星球'; end if;
  end if;
  return jsonb_build_object('profile',warmth_stars.settings(me),'eligible',m.person is not null,
    'scope',warmth_echo.scope_for(m.band),
    'listed',coalesce((select jsonb_agg(s.planet order by s.joined) from warmth_stars.subscriptions s
        join warmth_stars.profiles f on f.person=s.person and f.handle=s.listed_as
        where s.person=me and f.disclosure=m.proof and warmth_stars.in_scope(me,s.planet)),'[]'::jsonb),
    'counts',jsonb_build_object(
       'following',(select count(*) from warmth_stars.follows f where f.person=me and f.proof=m.proof
          and f.other_proof=(warmth_echo.member_of(f.other)).proof and warmth_stars.visible(me,f.other)),
       'followers',(select count(*) from warmth_stars.follows f where f.other=me and f.other_proof=m.proof
          and f.proof=(warmth_echo.member_of(f.person)).proof and warmth_stars.visible(f.person,me)),
       'posts',(select count(*) from warmth_stars.posts entry where entry.author=me and entry.proof=m.proof
          and entry.kind not in ('chat','question','letter') and entry.opens<=statement_timestamp()
          and warmth_stars.readable(me,entry))),
    'voice',coalesce(m.voice,false),'protected',public.warmth_link__minor(me),
    'joined',coalesce((select jsonb_agg(planet order by joined) from warmth_stars.subscriptions where person=me
      and warmth_stars.in_scope(me,planet)),'[]'::jsonb),
    'clubs',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'parent',h.parent,'name',h.title,'about',h.about,
       'rule',h.rule,'notice',h.notice,'mine',h.owner=me,'approved',h.approved) order by h.opened desc)
       from (select * from warmth_stars.planets w where w.parent is not null and
          (w.owner=me and not w.approved or warmth_stars.in_scope(me,w.id)) order by w.opened desc limit 80) h),'[]'::jsonb));
exception when unique_violation or check_violation or invalid_text_representation or numeric_value_out_of_range then
  raise exception 'LINK_BAD: 請檢查重複的興趣、等級與個人設定';
end $$;
revoke all on function public.warmth_link_stars(text,jsonb,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_stars(text,jsonb,text,uuid) to authenticated;

create or replace function public.warmth_link_planet(
 p_action text default 'list',p_planet text default null,p_ref uuid default null,p_data jsonb default '{}',
 p_before timestamptz default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  x uuid:=public.warmth_link__me();
  m warmth_echo.members:=warmth_echo.access_for(x);
  item warmth_stars.posts; world warmth_stars.planets;
  meeting warmth_stars.meetings; response warmth_stars.responses;
  result jsonb; y uuid; label_ text; source_ text;
  kind_ text:=coalesce(p_data->>'kind','post');
  filter_ text:=coalesce(p_data->>'filter','all');
  input_ text; options_ text[]; code_ text; detail text;
  anon_ boolean:=coalesce(p_data->'anonymous'<>'false'::jsonb,true);
  at_ timestamptz; opens_ timestamptz:=statement_timestamp();
  tag_ text:=nullif(p_data->>'tag','');
  cursor_rank int; cursor_id uuid; n int; when_ timestamptz:=statement_timestamp();
begin
  if p_action is null or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>8000 then
    raise exception 'LINK_BAD: 無法處理內容'; end if;
  if p_action in ('post','reply','invite','accept','attend','like','vote') and p_data ? 'expected_scope'
    and p_data->>'expected_scope' is distinct from warmth_echo.scope_for(m.band) then
    raise exception 'LINK_AUDIENCE: 交流範圍已變更，請重新開啟後確認分享對象';
  end if;
  if p_action='erase' then
    delete from warmth_stars.posts where id=p_ref and x in (author,recipient);
    return '{"ok":true}'::jsonb;
  elsif p_action='erase_reply' then
    delete from warmth_stars.responses where id=p_ref and author=x;
    return '{"ok":true}'::jsonb;
  elsif p_action='decline' then
    delete from warmth_stars.meetings where id=p_ref and x in (sender,recipient) returning * into meeting;
    if found and x=meeting.recipient then
      insert into warmth_stars.decisions values(x,meeting.sender,when_+interval '7 days')
        on conflict(person,other) do update set until_=excluded.until_;
    end if;
    return warmth_stars.meeting_list(x);
  end if;
  if m.person is null then raise exception 'LINK_FORBIDDEN: 目前無法交流，請確認帳號權限'; end if;
  if p_planet is not null then
    if not warmth_stars.in_scope(x,p_planet) then raise exception 'LINK_GONE: 無法查看這個星球'; end if;
    select * into world from warmth_stars.planets where id=p_planet;
  end if;
  if p_action='list' then
    if filter_ not in ('all','following','joined','anonymous','mine','saved','mail','out','questions','chat','events','party','radio','recommend') then
      raise exception 'LINK_BAD: 請確認分頁'; end if;
    if p_before is not null then
      cursor_rank:=coalesce((p_data->'cursor'->>'r')::int,0);
      cursor_id:=(p_data->'cursor'->>'id')::uuid;
    end if;
    return coalesce((select jsonb_agg(warmth_stars.present(x,t.post) ||
        jsonb_build_object('cursor',jsonb_build_object('r',t.rank_,'id',t.id))
        order by t.rank_ desc,t.ts desc,t.id desc)
      from (
        -- Preserve the same ordering and cursor for every access level. Cheap
        -- metadata ordering can run before access checks. Check readability
        -- before the LIMIT, never hydrate or count a hidden post for the UI.
        select ordered.* from (
        select ranked.* from (select p as post,p.id,p.opens ts,case
          when p_planet is not null and p.pinned then 3
          when filter_='recommend' and p.topic_tag in(select tag from warmth_stars.picks where person=x and matching) then 2
          when filter_='recommend' and p.planet in(select planet from warmth_stars.picks where person=x and matching) then 1
          else 0 end rank_
        from warmth_stars.posts p
        where p.cohort=m.cohort and p.band=m.band and (p_planet is null or p.planet=p_planet)
          and (m.band='18+' or p.author=x or p.author in (
            select f.friend_id from public.warmth_link_friends f where f.user_id=x and f.messages_on and f.invites_on))
          and (tag_ is null or p.topic_tag=tag_)
          and case filter_
          when 'chat' then p.kind='chat' and p_planet is not null
          when 'events' then p.kind='event' and p.starts>when_-interval '1 hour'
          when 'party' then p.kind='party'
          when 'radio' then p.kind='radio'
          when 'mail' then p.kind='letter' and p.author<>x and not exists(select from warmth_stars.marks
              where person=x and post=p.id and mark='skip' and proof=m.proof)
          when 'questions' then p.kind='question' and p.recipient=x
          when 'out' then p.kind in ('question','letter') and p.author=x
          when 'mine' then p.kind not in ('chat','question','letter') and p.author=x
          when 'saved' then exists(select from warmth_stars.marks
              where person=x and post=p.id and mark='save' and proof=m.proof)
          else p.kind not in ('chat','letter','question') and
            case filter_
              when 'anonymous' then p.anonymous
              when 'following' then not p.anonymous and warmth_stars.visible(x,p.author) and exists(
                select from warmth_stars.follows where person=x and other=p.author and proof=m.proof and other_proof=p.proof)
              when 'joined' then exists(select from warmth_stars.subscriptions where person=x and planet=p.planet)
              else true end
            end
        ) ranked where p_before is null or
          (cursor_id is null and ranked.ts<p_before) or
          (cursor_id is not null and (ranked.rank_,ranked.ts,ranked.id)<(cursor_rank,p_before,cursor_id))
        order by ranked.rank_ desc,ranked.ts desc,ranked.id desc offset 0
        ) ordered where warmth_stars.readable(x,ordered.post)
        limit case when filter_='chat' then 36 else 20 end
      ) t),'[]'::jsonb);
  elsif p_action='meetings' then
    return warmth_stars.meeting_list(x);
  elsif p_action='accept' then
    meeting:=warmth_stars.invitation(x,p_ref);
    if meeting.id is null or x<>meeting.recipient then raise exception 'LINK_GONE: 邀請已過期'; end if;
    update warmth_stars.meetings set accepted=true,expires=when_+interval '30 days'
      where id=p_ref and not accepted;
    return warmth_stars.meeting_list(x);
  elsif p_action='post' then
    if world.id is null or not exists(select from warmth_stars.subscriptions where person=x and planet=p_planet) then
      raise exception 'LINK_FORBIDDEN: 請先加入星球'; end if;
    if tag_ is not null and (kind_ in ('question','chat','letter')
         or warmth_stars.tag_planet(tag_) is distinct from coalesce(world.parent,world.id)) then
      raise exception 'LINK_BAD: 請選擇這個星球的公開話題'; end if;
    if kind_='mood' then anon_:=true; end if;
    perform public.warmth_link__hit(x,case when kind_='chat' then 'stars-chat' else 'stars-post' end,
      case when kind_='chat' then 16 else 12 end,interval '1 minute','請稍候再發佈');
    if kind_='chat' then
      delete from warmth_stars.posts where id in (select id from warmth_stars.posts
         where kind='chat' and created<=when_-interval '24 hours' limit 40 for update skip locked);
      anon_:=true;
    else perform public.warmth_link__hit(x,'stars-publish',45,interval '1 day','今天已達發佈上限'); end if;
    input_:=warmth_stars.clean(p_data->>'text',case when kind_='chat' then 180 when kind_='question' then 140 else 500 end,false);
    detail:=warmth_stars.clean(p_data->>'subject',42);
    if kind_='question' then
      select person into y from warmth_stars.profiles where handle=p_ref and requests and warmth_stars.visible(x,person);
      if y is null then raise exception 'LINK_FORBIDDEN: 對方未開放匿名提問'; end if;
      anon_:=true;
      perform public.warmth_link__hit(x,'stars-question',5,interval '1 day','今天已達提問上限');
    elsif kind_='letter' then
      anon_:=true;
      if detail not in ('心情信','提問信','音樂信','故事信','未來信','明信片','匿名祝福','每日主題信') then
        raise exception 'LINK_BAD: 請選擇信件類型'; end if;
      if detail='未來信' then
        opens_:=(p_data->>'starts')::timestamptz;
        if opens_ is null or opens_<=when_ or opens_>when_+interval '30 days' then
          raise exception 'LINK_BAD: 請選擇未來 30 天內的時間'; end if;
      end if;
    elsif kind_='event' then
      at_:=(p_data->>'starts')::timestamptz;
      if at_ is null or at_<=when_ or at_>when_+interval '180 days' then raise exception 'LINK_BAD: 請選擇 180 天內的活動時間'; end if;
    elsif kind_='poll' or (kind_='party' and p_data?'choices') then
      if jsonb_typeof(p_data->'choices') is distinct from 'array' or jsonb_array_length(p_data->'choices') not between 2 and 6 then
        raise exception 'LINK_BAD: 請提供 2 至 6 個選項'; end if;
      select array_agg(warmth_stars.clean(value,36,false)) into options_ from jsonb_array_elements_text(p_data->'choices');
      if cardinality(options_)<>(select count(distinct v) from unnest(options_) v) then
        raise exception 'LINK_BAD: 選項不能重複'; end if;
    end if;
    if not anon_ and not exists(select from warmth_stars.profiles where person=x and disclosure=m.proof) then
      raise exception 'LINK_FORBIDDEN: 請改用匿名發佈，或先選擇展示星友卡'; end if;
    insert into warmth_stars.posts(author,planet,proof,cohort,band,kind,body,subject,choices,created,opens,starts,anonymous,receive,recipient,recipient_proof,topic_tag)
    values(x,p_planet,m.proof,m.cohort,m.band,kind_,input_,detail,options_,when_,opens_,at_,anon_,
      kind_<>'chat' and coalesce(p_data->'receive'='true'::jsonb,false),y,(warmth_echo.member_of(y)).proof,tag_)
      returning * into item;
    return warmth_stars.present(x,item);
  end if;

  if p_action in ('invite','block','report') then
    source_:=coalesce(p_data->>'source','post');
    if source_='card' then
      select person,alias into y,label_ from warmth_stars.profiles
        where handle=p_ref and warmth_stars.visible(x,person) and (p_action<>'invite' or requests);
      label_:='星友卡';
    elsif source_='post' then
      select author,case when p.kind='letter' then '星之來信' when p.kind='question' then '匿名提問' else '星球動態' end
        into y,label_ from warmth_stars.posts p where p.id=p_ref and warmth_stars.readable(x,p)
          and (p_action<>'invite' or p.receive);
    elsif source_='reply' and p_action<>'invite' then
      select r.author into y from warmth_stars.responses r join warmth_stars.posts p on p.id=r.post
        where r.id=p_ref and warmth_stars.readable(x,p) and warmth_stars.peer(x,r.author,r.proof);
    elsif source_='meeting' and p_action<>'invite' then
      meeting:=warmth_stars.invitation(x,p_ref);
      y:=case when x=meeting.sender then meeting.recipient else meeting.sender end;
    end if;
    if y is null or y=x or not warmth_echo.allowed(x,y,'daily') then raise exception 'LINK_GONE: 無法聯絡對方'; end if;
    if p_action in ('block','report') then
      perform warmth_stars.safety(x,y,case when p_action='report' then coalesce(p_data->>'reason','') end,
                                 source_||'/'||p_ref::text);
      return '{"ok":true}'::jsonb;
    end if;
    perform pg_advisory_xact_lock(hashtextextended('star-meet:'||least(x,y)::text||greatest(x,y)::text,0));
    perform public.warmth_link__hit(x,'stars-invite',10,interval '1 day','今天已達邀請上限');
    delete from warmth_stars.meetings where (sender,recipient) in ((x,y),(y,x)) and
      (warmth_stars.invitation(x,id)).id is null;
    if exists(select from warmth_stars.decisions where person=y and other=x and until_>when_) then
      raise exception 'LINK_GONE: 暫時無法發送邀請'; end if;
    insert into warmth_stars.meetings(sender,recipient,from_proof,to_proof,source,label)
       values(x,y,m.proof,(warmth_echo.member_of(y)).proof,p_ref,label_) on conflict do nothing;
    return warmth_stars.meeting_list(x);
  end if;

  select * into item from warmth_stars.posts p where id=p_ref and warmth_stars.readable(x,p);
  if item.id is null then raise exception 'LINK_GONE: 內容已移除或無法查看'; end if;
  if p_action='view' then
    return warmth_stars.present(x,item)||jsonb_build_object('replies',
      coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'text',q.body,'mine',q.author=x,'author',q.author=item.author,
         'created',q.created) order by q.created) from (
        select * from warmth_stars.responses where post=item.id and warmth_stars.peer(x,author,proof)
        order by created desc limit 60) q),'[]'::jsonb));
  end if;
  perform public.warmth_link__hit(x,'stars-interact',60,interval '1 minute','操作太快，請稍後');
  if p_action='reply' then
    if item.kind='chat' or (item.kind='question' and x<>item.recipient)
      or item.opens>when_ then raise exception 'LINK_FORBIDDEN: 無法回覆這則內容'; end if;
    perform public.warmth_link__hit(x,'stars-reply',8,interval '1 minute','請放慢回覆速度');
    insert into warmth_stars.responses(post,author,proof,body)
      values(item.id,x,m.proof,warmth_stars.clean(p_data->>'text',220,false));
  elsif p_action='pin' then
    if not exists(select from warmth_stars.planets where id=item.planet and owner=x)
      or item.kind in ('chat','question','letter') then raise exception 'LINK_FORBIDDEN: 目前不能置頂'; end if;
    update warmth_stars.posts set pinned=not pinned where id=item.id returning * into item;
  elsif p_action in ('like','save','skip','attend','vote') then
    if (p_action='attend' and (item.kind<>'event' or item.starts<=when_))
      or (p_action='skip' and item.kind<>'letter') then raise exception 'LINK_BAD: 請確認活動狀態'; end if;
    n:=0;
    if p_action='vote' then
      n:=(p_data->>'option')::integer;
      if item.choices is null or n is null or n not between 1 and cardinality(item.choices) then
        raise exception 'LINK_BAD: 請選擇有效選項'; end if;
    end if;
    insert into warmth_stars.marks(post,person,proof,mark,option_) values(item.id,x,m.proof,p_action,n)
      on conflict(post,person,mark) do update set option_=excluded.option_,proof=excluded.proof;
  elsif p_action in ('unlike','unsave','unattend') then
    delete from warmth_stars.marks where person=x and post=item.id and mark=substr(p_action,3);
  else raise exception 'LINK_BAD: 不支援的星球操作'; end if;
  return warmth_stars.present(x,item);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range or check_violation then
  raise exception 'LINK_BAD: 請檢查內容與時間';
end $$;
revoke all on function public.warmth_link_planet(text,text,uuid,jsonb,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_planet(text,text,uuid,jsonb,timestamptz) to authenticated;

create or replace function public.warmth_link_stage(
 p_action text default 'list',p_ticket uuid default null,p_pub text default null,
 p_data jsonb default '{}',p_peer uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 x uuid:=public.warmth_link__me();
 m warmth_echo.members:=warmth_echo.member_of(x);
 now_ timestamptz:=clock_timestamp();
 closed constant jsonb:='{"state":"closed"}'::jsonb;
 unavailable constant jsonb:='{"error":"房間或密碼不符、已滿或已關閉"}'::jsonb;
 s warmth_stars.stages; mine warmth_stars.audience; peer warmth_stars.audience;
 dest uuid; y uuid; seat_ smallint; raw_ text; label_ text; report_ text;
 kind_ text:=coalesce(p_data->>'kind',''); world_ text:=coalesce(p_data->>'world','');
 tag_ text:=nullif(p_data->>'tag','');
 pass_ text:=coalesce(p_data->>'password','');
begin
 if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>2800 or
    p_action is null or p_action not in ('list','create','join','random','poll','request','cancel','approve',
      'reject','mute','unlock','remove','release','kick','chat','mic','vote','roll','study','leave','block','report')
    then raise exception 'LINK_BAD: 不支援的操作'; end if;
 if p_action<>'list' and p_ticket is null then raise exception 'LINK_BAD: 缺少房間憑證'; end if;
 perform pg_advisory_xact_lock(hashtextextended('stage-user:'||x::text,0));
 if p_action='leave' then
   delete from warmth_stars.audience where person=x and ticket=p_ticket;
   if not found then
     perform public.warmth_link__hit(x,'stage_cancel',24,interval '10 minutes','請稍候');
     insert into warmth_echo.cancelled values(x,p_ticket,now_+interval '2 minutes') on conflict do nothing;
   end if;
   return closed;
 elsif p_action in ('block','report') then
   select b.person into y from warmth_stars.stage_receipts a join warmth_stars.stage_receipts b using(room)
     where a.person=x and a.ticket=p_ticket and b.actor=p_peer and a.person<>b.person
       and least(a.arrived,b.arrived)>now_-interval '24 hours'
       and a.arrived<=coalesce(b.departed,now_) and b.arrived<=coalesce(a.departed,now_);
   if y is null then raise exception 'LINK_GONE: 沒有共同在場的紀錄'; end if;
   report_:=case when p_action='report' then coalesce(p_data->>'reason','') end;
   perform warmth_stars.safety(x,y,report_,'stage');
   delete from warmth_stars.audience where person=x and ticket=p_ticket;
   return closed||jsonb_build_object('blocked',true,'reported',report_ is not null);
 end if;
 if not coalesce(m.voice and m.band='18+',false) then
   delete from warmth_stars.audience where person=x;
   if p_action='poll' then return closed; end if;
   raise exception 'LINK_PROTECTED: 語音房需要有效的年齡確認及語音許可';
 end if;

 if p_action in ('list','create','join','random') then
   delete from warmth_stars.stages where id in (
     select g.id from warmth_stars.stages g left join warmth_stars.audience h on h.person=g.host
       where g.expires<=now_ or h.person is null or h.seen<=now_-interval '16 seconds' limit 16);
   delete from warmth_stars.stage_receipts where actor in (
     select actor from warmth_stars.stage_receipts where arrived<now_-interval '24 hours' limit 64);
   delete from warmth_echo.cancelled where person=x and expires<=now_;
 end if;
 if p_action='list' then
   perform public.warmth_link__hit(x,'stage_list',36,interval '1 minute','請稍候再整理');
   return (select coalesce(jsonb_agg(row_to_json(r)),'[]'::jsonb) from
    (select g.id,g.world,g.title,g.kind,g.topic_tag as tag,g.capacity as size,g.friends,g.passhash is not null as locked,
       (select count(*) from warmth_stars.audience u where u.room=g.id and u.seen>now_-interval '16 seconds') as count
     from warmth_stars.stages g where g.cohort=m.cohort and (kind_='' or g.kind=kind_) and
       (world_='' or world_=g.world) and (tag_ is null or g.topic_tag=tag_) and warmth_stars.stage_allowed(x,g)
       order by g.created desc limit 32) r);
 end if;
 if p_action in ('create','join','random') then
   if p_pub is null or octet_length(p_pub)<>87 or p_pub !~ '^B[A-P][A-Za-z0-9_-]{85}$' then
     raise exception 'LINK_BAD: 無法開啟加密語音'; end if;
   if exists(select from warmth_echo.cancelled where person=x and ticket=p_ticket and expires>now_) then return closed; end if;
   delete from warmth_stars.audience where person=x and seen<=now_-interval '16 seconds';
   select * into mine from warmth_stars.audience where person=x;
   if mine.person is not null then
     if mine.ticket<>p_ticket or mine.pub<>p_pub then return '{"error":"請先離開另一個語音房間，或等候連線逾時"}'::jsonb; end if;
     dest:=mine.room; p_action:='poll';
   elsif exists(select from warmth_stars.stage_receipts where ticket=p_ticket) then
     return closed;
   else
     perform public.warmth_link__hit(x,'stage_join',12,interval '5 minutes','請稍候再試');
     if p_action='create' then
       perform public.warmth_link__hit(x,'stage_create',6,interval '10 minutes','請稍候再開房');
       if not warmth_stars.in_scope(x,world_) or kind_ not in ('talk','radio','study','game','debate','language','trpg','blind','sing')
         or coalesce(p_data->>'size','') not in ('6','8','12') or
         (pass_<>'' and (char_length(btrim(pass_)) not between 6 and 48 or octet_length(pass_)>72)) then
         raise exception 'LINK_BAD: 請選擇星球和房間設定，密碼需 6 至 48 字且不超過 72 位元組'; end if;
       if tag_ is not null and warmth_stars.tag_planet(tag_) is distinct from
           (select coalesce(parent,id) from warmth_stars.planets where id=world_) then
         raise exception 'LINK_BAD: 請選擇這個星球的公開話題'; end if;
       label_:=warmth_stars.clean(p_data->>'title',30,false);
       insert into warmth_stars.stages(host,cohort,world,title,kind,capacity,friends,passhash,topic_tag)
         values(x,m.cohort,world_,label_,kind_,(p_data->>'size')::int,
           coalesce(p_data->'friends'='true'::jsonb,false),
           case when pass_<>'' then extensions.crypt(pass_,extensions.gen_salt('bf',8)) end,tag_)
         returning id into dest;
     elsif p_action='join' then
       dest:=(p_data->>'id')::uuid;
     else
       select g.id into dest from warmth_stars.stages g
         where g.kind='blind' and g.cohort=m.cohort and g.passhash is null and not g.friends
           and (world_='' or world_=g.world) and (tag_ is null or g.topic_tag=tag_) and warmth_stars.stage_allowed(x,g)
           and (select count(*) from warmth_stars.audience a where a.room=g.id)<g.capacity+4
         order by random() limit 1;
       if dest is null then return '{"error":"目前沒有合適的多人盲盒，可以自己開一間。"}'::jsonb; end if;
     end if;
   end if;
 else
   select room into dest from warmth_stars.audience where person=x and ticket=p_ticket;
   if dest is null then return closed; end if;
 end if;

 -- Serialize seat allocation, host commands and admission within the room.
 select * into s from warmth_stars.stages where id=dest and cohort=m.cohort for update;
 if not found then return case when p_action in ('join','random') then unavailable else closed end; end if;
 now_:=clock_timestamp();
 delete from warmth_stars.audience where room=dest and seen<=now_-interval '16 seconds';
 if s.expires<=now_ then delete from warmth_stars.stages where id=dest; return closed; end if;
 if p_action in ('create','join','random') then
   if p_action<>'create' and (not warmth_stars.stage_allowed(x,s)
     or (select count(*) from warmth_stars.audience a where a.room=dest)>=s.capacity+4
     or exists(select from warmth_stars.audience a where a.room=dest and a.pub=p_pub)) then
     return unavailable; end if;
   if p_action='join' and s.passhash is not null and
     (octet_length(pass_)>72 or extensions.crypt(pass_,s.passhash) is distinct from s.passhash)
     then return unavailable; end if;
   insert into warmth_stars.audience(room,person,proof,ticket,pub,position_)
     values(dest,x,m.proof,p_ticket,p_pub,case when p_action='create' then 1 end) returning * into mine;
   insert into warmth_stars.stage_receipts(room,person,actor,ticket,arrived) values(dest,x,mine.actor,p_ticket,mine.arrived);
 else
   select * into mine from warmth_stars.audience where person=x and ticket=p_ticket and room=dest for update;
   if not found or mine.proof<>m.proof or not warmth_stars.stage_allowed(x,s) then
     delete from warmth_stars.audience where person=x and ticket=p_ticket;
     return closed; end if;
   -- Bound heartbeats and mic toggles without writing one rate-log row per
   -- poll. Leaving, revocation, blocking and reporting are never throttled.
   if mine.window_count>=22 and mine.window_start>now_-interval '5 seconds' then
     raise exception 'LINK_RATE: 請放慢操作速度';
   end if;
   if p_action not in ('poll','mic','cancel','release') then
     perform public.warmth_link__hit(x,'stage_action',45,interval '1 minute','請放慢操作速度');
   end if;
   if p_action in ('approve','reject','mute','unlock','remove','kick','study') and x<>s.host then
     raise exception 'LINK_FORBIDDEN: 僅限主持人操作'; end if;
   if p_action in ('approve','reject','mute','unlock','remove','kick') then
     select * into peer from warmth_stars.audience where room=dest and actor=p_peer and person<>x;
     if not found then return '{"error":"對方已經離開"}'::jsonb; end if;
   end if;
   if p_action='request' then
     update warmth_stars.audience set requested=now_ where person=x and requested is null and position_ is null;
   elsif p_action='cancel' then
     update warmth_stars.audience set requested=null where person=x;
   elsif p_action='approve' then
     if peer.requested is null then return '{"error":"已取消上麥申請"}'::jsonb; end if;
     select i into seat_ from generate_series(2,s.capacity) i
       where not exists(select from warmth_stars.audience a where a.room=dest and a.position_=i) order by i limit 1;
     if seat_ is null then return '{"error":"目前沒有空麥位"}'::jsonb; end if;
     update warmth_stars.audience set position_=seat_,requested=null,hold=false,mic=false where person=peer.person;
   elsif p_action='reject' then
     update warmth_stars.audience set requested=null where person=peer.person;
   elsif p_action='mic' then
     if mine.position_ is null or mine.hold then return '{"error":"請先申請上麥並確認麥位"}'::jsonb; end if;
     update warmth_stars.audience set mic=coalesce(p_data->'enabled'='true'::jsonb,false) where person=x;
   elsif p_action in ('mute','unlock') then
     update warmth_stars.audience set mic=false,hold=p_action='mute' where person=peer.person and position_ is not null;
   elsif p_action in ('remove','release') then
     update warmth_stars.audience set mic=false,hold=false,position_=null,requested=null
       where person=(case when p_action='release' then x else peer.person end) and position_ is distinct from 1;
   elsif p_action='kick' then
     insert into warmth_stars.stage_bans values(dest,peer.person) on conflict do nothing;
     delete from warmth_stars.audience where person=peer.person;
   elsif p_action in ('chat','roll') then
     perform public.warmth_link__hit(x,'stage_chat',8,interval '15 seconds','請放慢發言速度');
     if p_action='chat' then raw_:=warmth_stars.clean(p_data->>'text',180,false);
     elsif s.kind in ('game','trpg') then raw_:=(1+floor(random()*20))::int::text;
     else raise exception 'LINK_BAD: 此房間未開放故事骰'; end if;
     insert into warmth_stars.stage_chat(room,actor,body,kind) values(dest,mine.actor,raw_,p_action);
     delete from warmth_stars.stage_chat where id in (
       select id from warmth_stars.stage_chat where room=dest order by created desc offset 64);
   elsif p_action='study' then
     if s.kind<>'study' then raise exception 'LINK_BAD: 請在自習室啟用'; end if;
     update warmth_stars.stages set focus_until=case when p_data->'enabled'='true'::jsonb
       then least(now_+interval '25 minutes',s.expires) end where id=dest returning * into s;
   elsif p_action='vote' then
     if s.kind<>'debate' or coalesce(p_data->>'choice','') not in ('1','2') then
       raise exception 'LINK_BAD: 請選擇辯論立場'; end if;
     update warmth_stars.audience set choice=(p_data->>'choice')::int where person=x;
   end if;
   update warmth_stars.audience set seen=now_,
     window_start=case when window_start<=now_-interval '5 seconds' then now_ else window_start end,
     window_count=case when window_start<=now_-interval '5 seconds' then 1 else window_count+1 end
     where person=x and ticket=p_ticket;
 end if;
 return coalesce(warmth_stars.stage_view(x,s),closed);
end $$;
revoke all on function public.warmth_link_stage(text,uuid,text,jsonb,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_stage(text,uuid,text,jsonb,uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

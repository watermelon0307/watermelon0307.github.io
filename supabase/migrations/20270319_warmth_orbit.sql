-- ANGEL.NET extends ECHO v1 while retaining the original public signature,
-- checks, expiry and consent flow for installed clients. No data backfill.
begin;
set local lock_timeout='3s';
alter table warmth_echo.seats
  add column if not exists meeting uuid,
  add column if not exists planet text,
  add column if not exists share_card boolean not null default false,
  drop constraint if exists seats_subject_check;
alter table warmth_echo.seats add constraint seats_subject_check check(subject in ('daily','anime','gaming','language','art','friend','soul','same','study','music','today','voice','meet','planet')
  and (subject='meet')=(meeting is not null) and (subject='planet')=(planet is not null));
create index if not exists stars_seats_meeting on warmth_echo.seats(meeting) where meeting is not null;
create or replace function warmth_stars.end_meeting()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from warmth_echo.rooms where id in (select room from warmth_echo.seats where meeting=old.id);
  delete from warmth_echo.seats where meeting=old.id;
  return old;
end $$;
create or replace trigger stars_stop_meeting after delete on warmth_stars.meetings for each row execute function warmth_stars.end_meeting();
create or replace function warmth_stars.reset_consent()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not new.requests_on then
    update warmth_echo.seats set share_card=false where room in
      (select id from warmth_echo.rooms where old.id in (a,b)) and share_card;
  end if;
  return new;
end $$;
create or replace trigger stars_reset_consent after update of requests_on on public.warmth_link_profiles
  for each row execute function warmth_stars.reset_consent();
revoke all on all functions in schema warmth_stars from public,anon,authenticated,service_role;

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
  if p_action is null or p_action not in ('status','apply','withdraw','join','poll','pass','leave','block','report',
      'send','offer','answer','hangup','share_card','hide_card') or p_after is null or p_after<0 then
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
notify pgrst, 'reload schema';
commit;

-- ANGEL FM / A presenter plus up to three separately accepted text seats.
-- Slot zero keeps all earlier invitations exclusive. The panel requires a
-- distinct offer. Never silently broaden a single guest's invitation.
alter table warmth_air_private.duets add column if not exists desk_no smallint
  not null default 0 check (desk_no between 0 and 3);
create unique index if not exists air_panel_slot
  on warmth_air_private.duets(show_id,desk_no) where closed is null;
drop index if exists warmth_air_private.air_duet_active;

-- Include the view in the existing per-viewer cursor. Expired invitations
-- must disappear even if no writer has changed the show revision. Counters
-- and ticket ids are never included in a listener's view.
create or replace function warmth_air_private.duet_view(s warmth_air_private.shows,who uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare d warmth_air_private.duets; info jsonb:='{"v":1}'; seat jsonb; used jsonb; seats jsonb:='[]';
begin
  if warmth_air_private.phase(s)<>'live' or not warmth_air_private.allowed(s,who) then return info; end if;
  if who=s.owner then
    select coalesce(jsonb_agg(x.partner order by x.partner),'[]'::jsonb) into used
      from warmth_air_private.duets x where x.show_id=s.id and x.partner=any(warmth_air_private.visible(s,who));
    info:=info||jsonb_build_object('tried',used,'panelMax',3,
      'full',(select count(*) from warmth_air_private.duets x where x.show_id=s.id)>=8);
  end if;
  -- Choose the projection after filtering. An unanswered invitation must
  -- not even reveal the panel mode to another listener. There is no visible
  -- numbering which could disclose a blocked or withdrawn participant.
  for d in select x.* from warmth_air_private.duets x
      where x.show_id=s.id and x.closed is null and x.expires>statement_timestamp()
        and (x.accepted is not null or who in(s.owner,x.partner))
      order by x.offered,x.partner loop
    if not warmth_air_private.duet_ok(s,d.partner) or public.warmth_link__is_blocked(who,d.partner) then
      continue;
    end if;
    seat:=jsonb_build_object('id',d.partner,'name',public.warmth_link__name(d.partner),
      'mine',d.partner=who,'active',d.accepted is not null,'until',d.expires);
    if who in(s.owner,d.partner) then seat:=seat||jsonb_build_object('ticket',d.ticket); end if;
    if d.desk_no=0 then return info||jsonb_build_object('seat',seat); end if;
    seats:=seats||jsonb_build_array(seat);
  end loop;
  if seats='[]'::jsonb then return info; end if;
  return info||jsonb_build_object('v',2,'seats',seats);
end $$;

-- Only authenticated, currently selected Link profiles may accept, decline,
-- withdraw or contribute. Existing air_action remains owner-only for every
-- control. A ticket is never sufficient without membership and consent.
create or replace function public.warmth_link_air_duet(
  p_show uuid,p_nonce uuid,p_me uuid,p_op text,p_peer uuid,p_ticket uuid,p_edition bigint,p_body jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); s warmth_air_private.shows; d warmth_air_private.duets;
  is_offer boolean:=p_op in('offer','panel'); slot smallint:=0;
  sig bytea; prior jsonb; t timestamptz; msg text; artist text:=''; stop_at timestamptz;
begin
  if p_me is distinct from who then raise exception 'LINK_AIR_ACCESS: 請確認目前身分'; end if;
  if p_op is null or p_op not in('offer','panel','accept','close','note','cast') or
     p_show is null or p_peer is null or is_offer<>(p_ticket is null) or
     jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>5600 or
     (p_op not in('note','cast') and p_body<>'{}'::jsonb) then
    raise exception 'LINK_AIR_INPUT: 請重新確認操作'; end if;
  sig:=sha256(convert_to(jsonb_build_array('air_duet',p_show,p_me,p_op,p_peer,p_ticket,p_edition,p_body)::text,'UTF8'));
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  if prior is not null then return prior; end if;
  select * into s from warmth_air_private.shows where id=p_show for update;
  if not found or who not in(s.owner,p_peer) or p_peer=s.owner or not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 無法操作這個節目'; end if;
  if (is_offer and who<>s.owner) or (not is_offer and p_op<>'close' and who<>p_peer) then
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
    -- A panel member accepts their own ticket or appends a new entry.
    -- Neither changes another author's work. Concurrent independent posts
    -- can serialize under the show lock. Keep strict checks for invitations
    -- and legacy one-to-one sessions, and a bounded window for the panel.
    if p_edition is null or p_edition not between greatest(1,s.edition-8) and s.edition or
       (is_offer and p_edition<>s.edition) then
      raise exception 'LINK_AIR_STALE: 主持台有更新'; end if;
    perform public.warmth_link__hit(who,'air_action',36,interval '1 minute','請稍後再試');
  end if;

  s.rev:=s.rev+1;
  if is_offer then
    -- One invitation per person per show, even if declined or withdrawn.
    perform public.warmth_link__hit(who,'air_duet_offer',8,interval '1 hour','邀請過於頻繁');
    update warmth_air_private.duets x set closed=t where x.show_id=s.id and x.closed is null
      and (x.expires<=t or not warmth_air_private.duet_ok(s,x.partner));
    if p_op='panel' then
      select n into slot from generate_series(1,3) as seats(n)
        where not exists(select from warmth_air_private.duets x
          where x.show_id=s.id and x.closed is null and x.desk_no=n)
        order by n limit 1;
    end if;
    if slot is null or exists(select from warmth_air_private.duets x where x.show_id=s.id
         and (x.partner=p_peer or (x.closed is null and (x.desk_no=0 or slot=0))))
        or (select count(*) from warmth_air_private.duets x where x.show_id=s.id)>=8 then
      raise exception 'LINK_AIR_DESK: 這次無法再邀請'; end if;
    insert into warmth_air_private.duets(show_id,partner,desk_no,offered,expires)
      values(s.id,p_peer,slot,t,least(t+interval '10 minutes',stop_at));
  else
    select * into d from warmth_air_private.duets x where x.show_id=s.id and x.ticket=p_ticket
      and x.partner=p_peer and x.closed is null for update;
    if not found or d.expires<=clock_timestamp() then raise exception 'LINK_AIR_DESK: 共同主持已失效'; end if;
    if p_op<>'close' and d.desk_no=0 and p_edition<>s.edition then
      raise exception 'LINK_AIR_STALE: 主持台有更新'; end if;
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
  s.edition:=s.edition+1;
  update warmth_air_private.shows set rev=s.rev,edition=s.edition where id=s.id;
  return warmth_air_private.recorded(s,who,p_nonce,sig,'duet_'||p_op);
end $$;

revoke all on function warmth_air_private.duet_view(warmth_air_private.shows,uuid),
  public.warmth_link_air_duet(uuid,uuid,uuid,text,uuid,uuid,bigint,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_duet(uuid,uuid,uuid,text,uuid,uuid,bigint,jsonb) to authenticated;
notify pgrst,'reload schema';

-- ANGEL Live: the director broadcasts a small score, never a media URL,
-- free text, a recording or model output. Reuse the approved work, seats,
-- current ballot, receipt namespace, phase, frame replay and wake channel.
begin;
set local lock_timeout = '6s';

alter table warmth_air_private.frames add column if not exists signals jsonb
  check (signals is null or (jsonb_typeof(signals)='array' and jsonb_array_length(signals) between 1 and 4));
alter table warmth_air_private.responses add column if not exists request_no smallint
  check (request_no between 0 and 7);

-- This projection is also used to seal a completed frame. Retain aggregate
-- totals only. Deleting current ballots also forgets the individual requests.
create or replace function warmth_air_private.festival_counts(s warmth_air_private.premieres,host uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'marks',jsonb_build_array(
      count(*) filter(where mark='star'),count(*) filter(where mark='flower'),
      count(*) filter(where mark='clap'),count(*) filter(where mark='light')),
    'votes',jsonb_build_array(
      count(*) filter(where vote=0),count(*) filter(where vote=1),count(*) filter(where vote=2),
      count(*) filter(where vote=3),count(*) filter(where vote=4),count(*) filter(where vote=5)),
    'requests',jsonb_build_array(
      count(*) filter(where request_no=0),count(*) filter(where request_no=1),
      count(*) filter(where request_no=2),count(*) filter(where request_no=3),
      count(*) filter(where request_no=4),count(*) filter(where request_no=5),
      count(*) filter(where request_no=6),count(*) filter(where request_no=7)))
  from warmth_air_private.responses r where r.premiere=s.id and r.pos=s.pos and r.pid<>host
    and not public.warmth_link__is_blocked(host,r.pid)
$$;

-- Preserve the reviewed script + direction projection as a single source.
do $$
begin
  if to_regprocedure('warmth_air_private.festival_scene(warmth_air_private.frames,jsonb)') is null then
    alter function warmth_air_private.festival_frame(warmth_air_private.frames,jsonb) rename to festival_scene;
  end if;
end $$;

create or replace function warmth_air_private.festival_frame(f warmth_air_private.frames,doc jsonb)
returns jsonb language sql stable set search_path='' as $$
  select warmth_air_private.festival_scene(f,doc) ||
    case when f.signals is null then '{}'::jsonb else
      jsonb_build_object('signals',f.signals) ||
      case when f.counts is null then jsonb_build_object('requested',
        (select r.request_no from warmth_air_private.responses r
          where r.premiere=f.premiere and r.pos=f.pos and r.pid=public.warmth_link__me()))
        else '{}'::jsonb end
    end
$$;

-- line 0..7: introductions, breaks or finales; 8..23: two specific
-- replies for each audience message. All fields are bounded catalog indices.
create or replace function public.warmth_link_festival_air(
  p_pid uuid,p_show uuid,p_tab uuid,p_rev bigint,p_nonce uuid,p_op text,
  p_line int,p_move int,p_score int,p_sky int,p_ai boolean,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); i public.warmth_market_items; p warmth_air_private.productions;
  s warmth_air_private.premieres; f warmth_air_private.frames; sig bytea; prev jsonb;
  guest boolean; t timestamptz; packet jsonb; last_at timestamptz; used int; selection int;
begin
  if p_pid is distinct from who then raise exception 'LINK_FESTIVAL_ACCESS: 請確認聯機身分'; end if;
  if p_show is null or p_tab is null or p_rev is null or p_confirm is not true or p_ai is null
     or p_op is null or p_op not in ('request','cast') or p_line is null or p_move is null
     or p_sky is null or p_score is null
     or (case when p_op='request' then p_line not between -1 and 7 or p_move<>0 or p_score<>0 or p_sky<>0 or p_ai
       else p_line not between 0 and 23 or p_move not between 0 and 3 or p_sky not between 0 and 2 or p_score not between 0 and 2 end)
  then raise exception 'LINK_FESTIVAL_INPUT: 請檢查節目與點播'; end if;
  sig:=sha256(convert_to(jsonb_build_array('air',who,p_show,p_tab,p_rev,p_op,p_line,p_move,p_score,p_sky,p_ai,p_confirm)::text,'UTF8'));
  prev:=warmth_air_private.festival_receipt(who,p_nonce,sig);
  -- Same lock order as act/takedown. A replayed receipt is still private.
  select m.* into i from public.warmth_market_items m join warmth_air_private.premieres a on a.item_id=m.id
    where a.id=p_show for share of m;
  select * into p from warmth_air_private.productions where item_id=i.id;
  guest:=p_op='request';
  if not found or warmth_air_private.festival_ok(i,p,who) is not true or guest<>(p.director<>who) then
    raise exception 'LINK_FESTIVAL_ACCESS: 沒有操作權限';
  end if;
  if prev is not null then return prev; end if;
  select * into s from warmth_air_private.premieres where id=p_show for update;
  if not found or s.rev<>p_rev then raise exception 'LINK_FESTIVAL_CHANGED: 請核對目前進度'; end if;
  t:=clock_timestamp();
  if warmth_air_private.festival_phase(s)<>'live' or t>=s.started+interval '3 hours' then
    raise exception 'LINK_FESTIVAL_PHASE: 請更新場次狀態';
  end if;
  if not exists(select from warmth_air_private.watch w where w.premiere=s.id and w.pid=who and w.tab=p_tab and w.until_at>t) then
    raise exception 'LINK_FESTIVAL_SEAT: 請重新入場';
  end if;
  select * into strict f from warmth_air_private.frames where premiere=s.id and pos=s.pos for update;
  if guest then
    if f.signals is null then raise exception 'LINK_FESTIVAL_CHANGED: 目前未開放點播'; end if;
    perform public.warmth_link__hit(who,'festival_request',12,'1 minute','請稍後再點播');
    insert into warmth_air_private.responses(premiere,pid,pos,request_no) values(s.id,who,s.pos,nullif(p_line,-1))
      on conflict(premiere,pid) do update set pos=excluded.pos,request_no=excluded.request_no;
    perform warmth_air_private.festival_wake(s.id,p.director,true);
    -- Same short-lived guest-mark receipt class (weekly purge on schedule).
    -- Scope in the signed request includes 'air' to prevent cross-method reuse.
    return warmth_air_private.festival_write(who,p_nonce,s,sig,'mark');
  end if;

  -- Count the bounded frame list once per broadcast. There is no background
  -- worker, polling session or new ledger. A host can always end the show.
  select sum(jsonb_array_length(signals)),max((signals->-1->>'at')::timestamptz) into used,last_at
    from warmth_air_private.frames where premiere=s.id and signals is not null;
  if used>=48 or jsonb_array_length(f.signals)>=4 then
    raise exception 'LINK_FESTIVAL_FULL: 已達播出上限';
  end if;
  if last_at+interval '9 seconds'>t then raise exception 'LINK_FESTIVAL_BUSY: 上一段仍在演出'; end if;
  if t+interval '10 seconds'>s.started+interval '3 hours' then raise exception 'LINK_FESTIVAL_PHASE: 演出即將結束'; end if;
  if p_line>=8 then
    selection:=(p_line-8)/2;
    if coalesce((warmth_air_private.festival_counts(s,p.director)->'requests'->>selection)::int,0)<=0 then
      raise exception 'LINK_FESTIVAL_REQUEST: 點播已變動';
    end if;
  end if;
  perform public.warmth_link__hit(who,'festival_cue',75,'1 minute','請稍後再操作舞台');
  packet:=jsonb_build_object('line',p_line,'move',p_move,'score',p_score,'sky',p_sky,'ai',p_ai,'at',t+interval '1 second');
  update warmth_air_private.frames set signals=coalesce(f.signals,'[]'::jsonb)||jsonb_build_array(packet)
    where premiere=s.id and pos=s.pos;
  update warmth_air_private.premieres set rev=rev+1 where id=s.id returning * into s;
  perform warmth_air_private.festival_wake(s.id,p.director);
  return warmth_air_private.festival_write(who,p_nonce,s,sig,'cast');
end $$;

revoke all on function warmth_air_private.festival_counts(warmth_air_private.premieres,uuid),
  warmth_air_private.festival_scene(warmth_air_private.frames,jsonb),
  warmth_air_private.festival_frame(warmth_air_private.frames,jsonb)
  from public,anon,authenticated,service_role;
revoke all on function public.warmth_link_festival_air(uuid,uuid,uuid,bigint,uuid,text,int,int,int,int,boolean,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_festival_air(uuid,uuid,uuid,bigint,uuid,text,int,int,int,int,boolean,boolean)
  to authenticated;
notify pgrst,'reload schema';
commit;

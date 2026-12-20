-- One finite listener poll on the existing group show. The original host
-- controls the poll, never the individual listeners' choices. No text,
-- actor, URL, device, media or model context is accepted from the client.
create table if not exists warmth_air_private.polls (
  show_id uuid primary key references warmth_air_private.shows on delete cascade,
  round_id bigint not null,
  tracks text[] not null check (cardinality(tracks) between 2 and 4),
  stage text not null check (stage in ('open','closed','cancelled')),
  totals integer[],
  queued text,
  until_at timestamptz not null,
  unique(show_id,round_id),
  check ((stage='closed' and totals is not null and cardinality(totals)=cardinality(tracks))
      or (stage<>'closed' and totals is null and queued is null)),
  check (queued is null or queued=any(tracks))
);
create index if not exists air_polls_expire on warmth_air_private.polls(until_at);
create table if not exists warmth_air_private.ballots (
  show_id uuid not null,
  round_id bigint not null,
  pid uuid not null,
  choice text,
  change_no int not null check (change_no between 1 and 21),
  primary key(show_id,round_id,pid),
  foreign key(show_id,round_id) references warmth_air_private.polls(show_id,round_id) on delete cascade,
  foreign key(show_id,pid) references warmth_air_private.audience(show_id,pid) on delete cascade
);
alter table warmth_air_private.polls enable row level security;
alter table warmth_air_private.ballots enable row level security;
revoke all on warmth_air_private.polls,warmth_air_private.ballots from public,anon,authenticated,service_role;

-- Closing a poll removes its per-listener choices in the same transaction.
-- Ending the show removes the remaining aggregate. A natural timeout is
-- immediately invisible and is swept in small batches by later poll writes.
create or replace function warmth_air_private.finish_poll()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from warmth_air_private.polls where show_id=new.id;
  return new;
end $$;
revoke all on function warmth_air_private.finish_poll() from public,anon,authenticated,service_role;
create or replace trigger air_finish_poll after update of ended on warmth_air_private.shows
  for each row when (new.ended is not null and old.ended is null)
  execute function warmth_air_private.finish_poll();

create or replace function warmth_air_private.poll_view(s warmth_air_private.shows,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select case when warmth_air_private.phase(s)='live' and warmth_air_private.allowed(s,who) then
    coalesce((select jsonb_strip_nulls(jsonb_build_object('v',1,'round',p.round_id,'stage',p.stage,
        'tracks',case when p.stage<>'cancelled' then p.tracks end,
        'change',case when p.stage='open' and who<>s.owner then coalesce(b.change_no,0) end,
        'choice',case when p.stage='open' then b.choice end,
        'counts',p.totals,'queued',p.queued))
      from warmth_air_private.polls p left join warmth_air_private.ballots b
        on b.show_id=p.show_id and b.round_id=p.round_id and b.pid=who
      where p.show_id=s.id and p.until_at>statement_timestamp()),
      jsonb_build_object('v',1,'round',0,'stage','idle'))
    end
$$;
revoke all on function warmth_air_private.poll_view(warmth_air_private.shows,uuid) from public,anon,authenticated,service_role;

-- The normal state cursor includes cover(). A vote changes only the
-- voter's cursor. Everyone receives the result at the same publication.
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
    from public.warmth_link_rooms r where r.id=s.room
$$;
revoke all on function warmth_air_private.cover(warmth_air_private.shows,uuid) from public,anon,authenticated,service_role;

create or replace function public.warmth_link_air_poll(
  p_show uuid,p_nonce uuid,p_me uuid,p_op text,p_round bigint,p_edition bigint,p_body jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); s warmth_air_private.shows; poll warmth_air_private.polls;
  sig bytea; prior jsonb; t timestamptz; silent boolean; turn int;
  song text; tracks_in text[]; counts int[]; people uuid[]; pos int;
begin
  if p_me is distinct from who then raise exception 'LINK_AIR_ACCESS: 請確認身分'; end if;
  if p_show is null or p_op is null or p_op not in ('open','vote','close','cancel','append')
      or p_round is null or p_round<0 or jsonb_typeof(p_body) is distinct from 'object'
      or octet_length(p_body::text)>400 then raise exception 'LINK_AIR_INPUT: 請核對選曲資料'; end if;
  sig:=sha256(convert_to(jsonb_build_array('air_poll',p_show,p_me,p_op,p_round,p_edition,p_body)::text,'UTF8'));
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  if prior is not null then return prior; end if;
  select * into s from warmth_air_private.shows where id=p_show for update;
  if not found or not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 無法操作這場節目'; end if;
  select muted into silent from warmth_air_private.audience where show_id=s.id and pid=who;
  if not found then raise exception 'LINK_AIR_ACCESS: 請確認群組身分'; end if;
  t:=clock_timestamp();
  if warmth_air_private.phase(s)<>'live' or s.started+interval '3 hours'<=t then
    raise exception 'LINK_AIR_PHASE: 目前沒有播出'; end if;
  if p_op='vote' then
    if who=s.owner or p_edition is not null then raise exception 'LINK_AIR_INPUT: 只有聽眾能投票'; end if;
  else
    if who<>s.owner then raise exception 'LINK_AIR_HOST: 只有原主持人可以操作'; end if;
    if s.edition is distinct from p_edition then raise exception 'LINK_AIR_STALE: 主持台有更新'; end if;
  end if;
  if silent and not (p_op='vote' and coalesce(p_body->>'choice','?')='') then
    raise exception 'LINK_AIR_MUTED: 暫時不能投票'; end if;
  if s.rev>=2400 and p_op in ('open','append') then raise exception 'LINK_AIR_LIMIT: 本次節目已達上限'; end if;
  perform public.warmth_link__hit(who,'air_action',36,interval '1 minute','請稍後再試');
  select * into poll from warmth_air_private.polls where show_id=s.id;
  if p_round<>coalesce(poll.round_id,0) then raise exception 'LINK_AIR_STALE: 請重新查看這輪選歌'; end if;
  if p_op='open' then
    if poll.stage='open' then raise exception 'LINK_AIR_STALE: 本輪仍在投票'; end if;
    if p_body-array['tracks']<>'{}'::jsonb or jsonb_typeof(p_body->'tracks') is distinct from 'array' then
      raise exception 'LINK_AIR_INPUT: 請選擇候選曲'; end if;
    tracks_in:=array(select jsonb_array_elements_text(p_body->'tracks'));
    if cardinality(tracks_in) not between 2 and 4 or
       (select count(distinct k) from unnest(tracks_in) k where k in
        ('orbit','paper','signal','rain','sunrise','pool','kite','midnight','garden'))<>cardinality(tracks_in) then
      raise exception 'LINK_AIR_INPUT: 請選二至四首不同的原創曲'; end if;
    -- Never wait behind an unrelated live show just to remove stale choices.
    delete from warmth_air_private.polls where show_id in
      (select z.show_id from warmth_air_private.polls z where z.until_at<=t order by z.until_at
        limit 24 for update skip locked);
    delete from warmth_air_private.polls where show_id=s.id;
    insert into warmth_air_private.polls(show_id,round_id,tracks,stage,until_at)
      values(s.id,s.rev+1,tracks_in,'open',s.started+interval '3 hours');
  elsif p_op='append' then
    if poll.stage is distinct from 'closed' or poll.queued is not null then
      raise exception 'LINK_AIR_STALE: 本輪無法再加入待播'; end if;
    if p_body-array['choice','index']<>'{}'::jsonb or jsonb_typeof(p_body->'choice') is distinct from 'string'
       or jsonb_typeof(p_body->'index') is distinct from 'number' or (p_body->>'index')!~'^(-1|0|[1-9][0-9]{0,2})$' then
      raise exception 'LINK_AIR_INPUT: 請核對選曲'; end if;
    song:=p_body->>'choice';
    pos:=array_position(poll.tracks,song);
    if pos is null or poll.totals[pos]<=0 or poll.totals[pos]<any(poll.totals) then
      raise exception 'LINK_AIR_INPUT: 請選擇本輪最高票的曲目'; end if;
    update warmth_air_private.polls set queued=song where show_id=s.id;
    -- Reuse the live mixer's capacity, edition and track-boundary checks.
    -- Both changes roll back on any conflict. No immediate start or skip.
    perform public.warmth_link_air_mix(s.id,gen_random_uuid(),who,'append',p_edition,
      (p_body->>'index')::int,jsonb_build_object('track',song));
    select * into s from warmth_air_private.shows where id=p_show;
    insert into warmth_air_private.actions(actor,nonce,show_id,act,seq,digest)
      values(who,p_nonce,s.id,'poll_append',s.rev,sig);
    return jsonb_build_object('id',s.id,'rev',s.rev,'duplicate',false);
  else
    if poll.stage is distinct from 'open' then raise exception 'LINK_AIR_STALE: 這輪已經結束'; end if;
    if p_op='vote' then
      if p_body-array['choice','change']<>'{}'::jsonb or jsonb_typeof(p_body->'choice') is distinct from 'string'
        or jsonb_typeof(p_body->'change') is distinct from 'number' or (p_body->>'change')!~'^(0|[1-9][0-9]?)$' then
        raise exception 'LINK_AIR_INPUT: 請確認投票方式'; end if;
      song:=p_body->>'choice';
      if song<>'' and not song=any(poll.tracks) then raise exception 'LINK_AIR_INPUT: 請選本輪候選曲'; end if;
      select change_no into turn from warmth_air_private.ballots
        where show_id=s.id and round_id=p_round and pid=who;
      turn:=coalesce(turn,0);
      if turn<>(p_body->>'change')::int then raise exception 'LINK_AIR_STALE: 你的選擇有更新'; end if;
      if turn>=20 and song<>'' then raise exception 'LINK_AIR_LIMIT: 本輪已達改票上限'; end if;
      if song='' and not exists(select from warmth_air_private.ballots
        where show_id=s.id and round_id=p_round and pid=who and choice is not null) then
        raise exception 'LINK_AIR_STALE: 目前沒有可撤回的選擇'; end if;
      insert into warmth_air_private.ballots(show_id,round_id,pid,choice,change_no)
        values(s.id,p_round,who,nullif(song,''),turn+1)
        on conflict(show_id,round_id,pid) do update set choice=excluded.choice,change_no=excluded.change_no;
      -- Private vote. Only this listener's current devices need to refresh.
      insert into warmth_air_private.actions(actor,nonce,show_id,act,seq,digest)
        values(who,p_nonce,s.id,'poll_vote',s.rev,sig);
      perform public.warmth_link__wake(array[who],'air');
      return jsonb_build_object('id',s.id,'rev',s.rev,'duplicate',false);
    end if;
    if p_body<>'{}'::jsonb then raise exception 'LINK_AIR_INPUT: 請確認收票操作'; end if;
    if p_op='close' then
      people:=warmth_air_private.visible(s,s.owner);
      select array(select (select count(*)::int from warmth_air_private.ballots b
          join warmth_air_private.audience a using(show_id,pid)
          where b.show_id=s.id and b.round_id=p_round and b.choice=q.k and b.pid=any(people)
          and b.pid<>s.owner and not a.muted)
        from unnest(poll.tracks) with ordinality as q(k,i) order by q.i) into counts;
      update warmth_air_private.polls set stage='closed',totals=counts where show_id=s.id;
    else
      update warmth_air_private.polls set stage='cancelled' where show_id=s.id;
    end if;
    delete from warmth_air_private.ballots where show_id=s.id;
  end if;
  update warmth_air_private.shows set rev=rev+1,edition=edition+1 where id=s.id returning * into s;
  return warmth_air_private.recorded(s,who,p_nonce,sig,'poll_'||p_op);
end $$;
revoke all on function public.warmth_link_air_poll(uuid,uuid,uuid,text,bigint,bigint,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_poll(uuid,uuid,uuid,text,bigint,bigint,jsonb)
  to authenticated;
notify pgrst,'reload schema';

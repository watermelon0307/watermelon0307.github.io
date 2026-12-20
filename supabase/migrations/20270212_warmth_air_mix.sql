-- ANGEL FM. Only the presenter can schedule music. The clock, not a
-- connection left open on the host's phone, drives the current bar.
-- The tracks are original synthesizer scores, never URLs or uploaded audio.
alter table warmth_air_private.entries drop constraint if exists entries_track_check;
alter table warmth_air_private.entries add constraint entries_track_check
  check(track in ('','orbit','paper','signal','rain','sunrise','pool','kite','midnight','garden'));

create table if not exists warmth_air_private.decks(
  show_id uuid primary key references warmth_air_private.shows on delete cascade,
  tracks text[] not null check(cardinality(tracks) between 0 and 8)
);
create table if not exists warmth_air_private.runs(
  show_id uuid not null,
  seq bigint not null,
  tracks text[] not null check(cardinality(tracks) between 1 and 240),
  primary key(show_id,seq),
  foreign key(show_id,seq) references warmth_air_private.entries(show_id,seq) on delete cascade
);
alter table warmth_air_private.decks enable row level security;
alter table warmth_air_private.runs enable row level security;
revoke all on warmth_air_private.decks,warmth_air_private.runs from public,anon,authenticated,service_role;

-- One immutable played prefix, up to eight upcoming tracks. A sequence is
-- anchored once. Changing an unseen track does not restart an oscillator.
create or replace function warmth_air_private.mix_view(s warmth_air_private.shows)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('v',1,
    'queue',coalesce((select d.tracks from warmth_air_private.decks d where d.show_id=s.id),'{}'::text[]),
    'run',(select jsonb_build_object('seq',e.seq,'cue',e.cue,'tracks',coalesce(r.tracks,array[e.track]))
             from warmth_air_private.entries e left join warmth_air_private.runs r using(show_id,seq)
            where e.show_id=s.id and e.seq=s.music and e.kind='play' and not e.hidden
              and e.cue+interval '48 seconds'*coalesce(cardinality(r.tracks),1)>statement_timestamp()))
$$;

-- Once a show ends, expose only cues whose start was reached. Do not
-- count a request, a future track, or a start cancelled during count-in.
create or replace function warmth_air_private.played(e warmth_air_private.entries)
returns jsonb language sql stable set search_path='' as $$
  with slate as (
    select coalesce(r.tracks,array[e.track]) tracks,
      least(coalesce(s.ended,s.started+interval '3 hours'),s.started+interval '3 hours',
        (select n.at from warmth_air_private.entries n
         where n.show_id=e.show_id and n.seq>e.seq and n.kind in ('play','stop','end')
         order by n.seq limit 1)) stop_at
    from warmth_air_private.shows s left join warmth_air_private.runs r on r.show_id=s.id and r.seq=e.seq
    where s.id=e.show_id and warmth_air_private.phase(s)='ended'
  ), measured as (
    select tracks,least(48000*cardinality(tracks),
      greatest(0,floor(extract(epoch from (stop_at-e.cue))*1000)::bigint)) len from slate
  )
  select jsonb_build_object('ms',len,'tracks',tracks[1:((len+47999)/48000)::int]) from measured
$$;

create or replace function warmth_air_private.cover(s warmth_air_private.shows,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',s.id,'number',s.number,'title',s.title,'mode',s.mode,
    'room',s.room,'name',r.name,'owner',s.owner,'host',s.owner=who,
    'presenter',public.warmth_link__name(s.owner),'phase',warmth_air_private.phase(s),'due',s.due,
    'started',s.started,'ended',case when s.ended is not null then s.ended
      when warmth_air_private.phase(s)='ended' then s.started+interval '3 hours' end,
    'duet',warmth_air_private.duet_view(s,who),
    'mix',case when warmth_air_private.phase(s)='live' and warmth_air_private.allowed(s,who)
      then warmth_air_private.mix_view(s) end)
    from public.warmth_link_rooms r where r.id=s.room
$$;
create or replace function warmth_air_private.entry(e warmth_air_private.entries,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('seq',e.seq,'at',e.at,'kind',e.kind,'author',e.actor,
    'mine',e.actor=who,'name',public.warmth_link__name(e.actor),'text',nullif(e.words,''),
    'artist',nullif(e.artist,''),'track',nullif(e.track,''),'cue',e.cue,
    'played',case when e.kind='play' then warmth_air_private.played(e) end,
    'cohost',case when e.kind in ('note','cast') and exists(select from warmth_air_private.shows s
      where s.id=e.show_id and s.owner<>e.actor) then true end))
$$;

-- Keep a stopped show's remaining queue available after a stop from an
-- older client. A legacy direct play also gets a run using the pending list.
-- A terminal stop or natural timeout is never treated as a queued restart.
create or replace function warmth_air_private.end_run()
returns trigger language plpgsql security definer set search_path='' as $$
declare pending text[];
begin
  if new.ended is not null then
    delete from warmth_air_private.decks where show_id=new.id;
  elsif old.music is not null and old.music is distinct from new.music then
    select r.tracks[greatest(2,2+floor(extract(epoch from (clock_timestamp()-e.cue))/48)::int):]
      into pending from warmth_air_private.runs r join warmth_air_private.entries e using(show_id,seq)
      where r.show_id=old.id and r.seq=old.music;
    if cardinality(pending)>0 then
      insert into warmth_air_private.decks(show_id,tracks) values(old.id,pending)
        on conflict(show_id) do update set tracks=excluded.tracks;
    end if;
  end if;
  return null;
end $$;
create or replace trigger air_end_run after update of music,ended on warmth_air_private.shows
  for each row when (old.music is distinct from new.music or old.ended is distinct from new.ended)
  execute function warmth_air_private.end_run();

create or replace function warmth_air_private.begin_run()
returns trigger language plpgsql security definer set search_path='' as $$
declare pending text[];
begin
  delete from warmth_air_private.decks where show_id=new.show_id returning tracks into pending;
  insert into warmth_air_private.runs(show_id,seq,tracks)
    values(new.show_id,new.seq,array[new.track]||coalesce(pending,'{}'::text[]));
  return null;
end $$;
create or replace trigger air_begin_run after insert on warmth_air_private.entries
  for each row when (new.kind='play') execute function warmth_air_private.begin_run();

-- The current slot is checked as well as the edition. A boundary can
-- pass without an update transaction. Never reorder a different song
-- from the one the presenter saw on their screen.
create or replace function public.warmth_link_air_mix(
  p_show uuid,p_nonce uuid,p_me uuid,p_op text,p_edition bigint,p_index int,p_body jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); s warmth_air_private.shows; t timestamptz;
  sig bytea; prior jsonb; cue timestamptz; stamp timestamptz;
  whole text[]; q text[]; i int:=-1; j int; k int; n int; song text;
  msg text:=''; kind text; req bigint; x text;
begin
  if p_me is distinct from who then raise exception 'LINK_AIR_ACCESS: 請確認目前身分'; end if;
  if p_show is null or p_op is null or p_op not in('ask','play','append','front','advance','stop','up','down','drop')
    or jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>1200 then
    raise exception 'LINK_AIR_INPUT: 請確認曲目與操作'; end if;
  sig:=sha256(convert_to(jsonb_build_array('air_mix',p_show,p_me,p_op,p_edition,p_index,p_body)::text,'UTF8'));
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  if prior is not null then return prior; end if;
  select * into s from warmth_air_private.shows where id=p_show for update;
  if not found or not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 無法操作這個節目'; end if;
  if p_op<>'ask' and s.owner<>who then raise exception 'LINK_AIR_HOST: 只有主持人能操作'; end if;
  if exists(select from warmth_air_private.audience a where a.show_id=s.id and a.pid=who and a.muted) then
    raise exception 'LINK_AIR_MUTED: 暫時無法發言'; end if;
  if s.rev>=2400 and p_op<>'stop' then raise exception 'LINK_AIR_LIMIT: 本次節目已達上限'; end if;
  perform public.warmth_link__hit(who,'air_action',36,interval '1 minute','請稍後再試');
  t:=clock_timestamp();
  if warmth_air_private.phase(s)<>'live' or s.started+interval '3 hours'<=t then
    raise exception 'LINK_AIR_PHASE: 目前沒有播出'; end if;

  if p_op='ask' then
    if p_body-array['track','text']<>'{}'::jsonb or jsonb_typeof(p_body->'text') is distinct from 'string'
        or jsonb_typeof(p_body->'track') is distinct from 'string' then
      raise exception 'LINK_AIR_INPUT: 請確認點歌內容'; end if;
    song:=p_body->>'track';
    msg:=warmth_air_private.clean(p_body->>'text',60,false);
    perform public.warmth_link__safe(msg);
    kind:='song';
  else
    if p_edition is distinct from s.edition then raise exception 'LINK_AIR_STALE: 主持台有更新'; end if;
    if s.music is not null then
      select e.cue,coalesce(r.tracks,array[e.track]) into stamp,whole
        from warmth_air_private.entries e left join warmth_air_private.runs r using(show_id,seq)
        where e.show_id=s.id and e.seq=s.music and e.kind='play' and not e.hidden;
      if found and stamp+interval '48 seconds'*cardinality(whole)>t then
        i:=greatest(0,floor(extract(epoch from (t-stamp))/48)::int);
      end if;
    end if;
    if p_index is distinct from i then raise exception 'LINK_AIR_STALE: 已換曲，請重新核對'; end if;
    if i>=0 then
      q:=whole[i+2:];
    else
      select tracks into q from warmth_air_private.decks where show_id=s.id;
      q:=coalesce(q,'{}'::text[]);
    end if;
    n:=cardinality(q);
    if p_op in('play','append','front') then
      if jsonb_typeof(p_body->'seq')='number' and (p_body->>'seq')~'^[1-9][0-9]{0,8}$'
          and p_body-'seq'='{}'::jsonb then
        req:=(p_body->>'seq')::bigint;
        select e.track into song from warmth_air_private.entries e
          where e.show_id=s.id and e.seq=req and e.kind='song' and not e.hidden
            and e.actor=any(warmth_air_private.visible(s,who));
        if not found then raise exception 'LINK_AIR_ENTRY: 點歌已撤回'; end if;
      elsif jsonb_typeof(p_body->'track')='string' and p_body-'track'='{}'::jsonb then
        song:=p_body->>'track';
      else raise exception 'LINK_AIR_INPUT: 無法選擇曲目'; end if;
      if p_op='play' then kind:='play';
      else
        if n>=8 then raise exception 'LINK_AIR_FULL: 待播清單已滿'; end if;
        q:=case when p_op='append' then array_append(q,song) else array_prepend(song,q) end;
      end if;
    elsif p_op in ('up','down','drop') then
      if jsonb_typeof(p_body->'slot') is distinct from 'number' or (p_body->>'slot')!~'^[0-7]$'
        or p_body-'slot'<>'{}'::jsonb then raise exception 'LINK_AIR_INPUT: 請選擇順位'; end if;
      j:=1+(p_body->>'slot')::int;
      k:=j+case p_op when 'up' then -1 when 'down' then 1 else 0 end;
      if j>n or k<1 or k>n then raise exception 'LINK_AIR_INPUT: 這個位置不能移動'; end if;
      if p_op='drop' then q:=q[1:j-1]||q[j+1:];
      else x:=q[j];q[j]:=q[k];q[k]:=x;end if;
    elsif p_body<>'{}'::jsonb then raise exception 'LINK_AIR_INPUT: 操作格式不正確';
    elsif p_op='advance' then
      if n=0 then raise exception 'LINK_AIR_STALE: 尚未排入曲目'; end if;
      kind:='play';song:=q[1];q:=q[2:];
    else
      if i<0 then raise exception 'LINK_AIR_STALE: 已停止'; end if;
      kind:='stop';
    end if;
  end if;
  if song is not null and song not in('orbit','paper','signal','rain','sunrise','pool','kite','midnight','garden') then
    raise exception 'LINK_AIR_INPUT: 曲目不存在'; end if;
  s.rev:=s.rev+1;
  if p_op<>'ask' then s.edition:=s.edition+1; end if;
  if kind='play' then
    cue:=t+interval '2 seconds';
    if cue>=s.started+interval '3 hours' then raise exception 'LINK_AIR_PHASE: 節目即將結束'; end if;
    s.music:=s.rev;
  elsif kind='stop' then s.music:=null; end if;
  update warmth_air_private.shows set rev=s.rev,edition=s.edition,music=s.music where id=s.id;
  if p_op<>'ask' then
    if i>=0 and kind is null then
      insert into warmth_air_private.runs(show_id,seq,tracks) values(s.id,s.music,whole[1:i+1]||q)
        on conflict(show_id,seq) do update set tracks=excluded.tracks;
    else
      insert into warmth_air_private.decks(show_id,tracks) values(s.id,q)
        on conflict(show_id) do update set tracks=excluded.tracks;
    end if;
  end if;
  if kind is not null then
    insert into warmth_air_private.entries(show_id,seq,kind,actor,words,track,cue,at)
      values(s.id,s.rev,kind,who,msg,coalesce(song,''),cue,t);
  end if;
  return warmth_air_private.recorded(s,who,p_nonce,sig,'mix_'||p_op);
end $$;

revoke all on function warmth_air_private.mix_view(warmth_air_private.shows),
  warmth_air_private.played(warmth_air_private.entries),
  warmth_air_private.begin_run(),warmth_air_private.end_run(),
  warmth_air_private.cover(warmth_air_private.shows,uuid),warmth_air_private.entry(warmth_air_private.entries,uuid),
  public.warmth_link_air_mix(uuid,uuid,uuid,text,bigint,int,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_mix(uuid,uuid,uuid,text,bigint,int,jsonb) to authenticated;
notify pgrst,'reload schema';

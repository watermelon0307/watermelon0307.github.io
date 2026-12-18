-- ANGEL.NET · 群組電台。Use the existing Link profile, groups, blocks, reports
-- and private Realtime pulse. Do not copy group messages, identity tokens, AI
-- prompts, voice media, friend codes, file paths or model settings.
create schema if not exists warmth_air_private;
revoke all on schema warmth_air_private from public, anon, authenticated, service_role;

create table if not exists warmth_air_private.shows (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  room uuid not null references public.warmth_link_rooms on delete cascade,
  owner uuid not null references public.warmth_link_profiles on delete cascade,
  title text not null check (char_length(title) between 1 and 50),
  mode text not null check (mode in ('studio','radio')),
  due timestamptz not null,
  started timestamptz,
  ended timestamptz,
  rev bigint not null default 1,
  edition bigint not null default 1,
  pin bigint,
  music bigint,
  created timestamptz not null default clock_timestamp()
);
create index if not exists air_group on warmth_air_private.shows(room,number desc);
create index if not exists air_next on warmth_air_private.shows(room,due) where ended is null;
create index if not exists air_owner on warmth_air_private.shows(owner,number desc);

-- A new member cannot see an older group's private broadcasts. A new join
-- after leaving, even with the same profile UUID, has no previous grants.
create table if not exists warmth_air_private.audience (
  show_id uuid not null references warmth_air_private.shows on delete cascade,
  pid uuid not null references public.warmth_link_profiles on delete cascade,
  joined timestamptz not null,
  muted boolean not null default false,
  hand timestamptz,
  guest boolean not null default false,
  primary key(show_id,pid)
);
create unique index if not exists air_guest on warmth_air_private.audience(show_id) where guest;
create index if not exists air_shelf on warmth_air_private.audience(pid,show_id);

-- Ordered text replay and music cues, never captured audio. Body can be
-- scrubbed by author or presenter. The audit receipt holds only a digest.
create table if not exists warmth_air_private.entries (
  show_id uuid not null references warmth_air_private.shows on delete cascade,
  seq bigint not null,
  kind text not null check(kind in ('open','note','cast','chat','question','song','play','stop','end')),
  actor uuid not null references public.warmth_link_profiles on delete cascade,
  words text not null default '' check(char_length(words)<=640),
  artist text not null default '' check(char_length(artist)<=32),
  track text not null default '' check(track in ('','orbit','paper','signal')),
  cue timestamptz,
  hidden boolean not null default false,
  at timestamptz not null default clock_timestamp(),
  primary key(show_id,seq)
);
create index if not exists air_actor on warmth_air_private.entries(actor,show_id);
create table if not exists warmth_air_private.actions (
  actor uuid not null references public.warmth_link_profiles on delete cascade,
  nonce uuid not null,
  show_id uuid not null references warmth_air_private.shows on delete cascade,
  act text not null,
  seq bigint not null,
  digest bytea not null,
  at timestamptz not null default clock_timestamp(),
  primary key(actor,nonce)
);
create index if not exists air_actions on warmth_air_private.actions(show_id,seq);
alter table warmth_air_private.shows enable row level security;
alter table warmth_air_private.audience enable row level security;
alter table warmth_air_private.entries enable row level security;
alter table warmth_air_private.actions enable row level security;

create or replace function warmth_air_private.phase(s warmth_air_private.shows)
returns text language sql stable set search_path = '' as $$
  select case when s.started is not null and (s.ended is not null or s.started+interval '3 hours'<=statement_timestamp()) then 'ended'
              when s.started is not null then 'live'
              when s.ended is not null or s.due+interval '1 day'<=statement_timestamp() then 'cancelled'
              else 'planned' end
$$;
create or replace function warmth_air_private.present(s warmth_air_private.shows,who uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists(select from warmth_air_private.audience a
    join public.warmth_link_members m on m.user_id=a.pid and m.room_id=s.room and m.joined_at=a.joined
    where a.show_id=s.id and a.pid=who)
$$;
create or replace function warmth_air_private.allowed(s warmth_air_private.shows,who uuid)
returns boolean language sql stable set search_path = '' as $$
  select s.id is not null and warmth_air_private.present(s,s.owner)
    and (who=s.owner or (warmth_air_private.present(s,who) and not public.warmth_link__is_blocked(s.owner,who)))
$$;
create or replace function warmth_air_private.visible(s warmth_air_private.shows,who uuid)
returns uuid[] language sql stable set search_path = '' as $$
  select coalesce(array_agg(a.pid order by a.pid),'{}'::uuid[]) from warmth_air_private.audience a
    join public.warmth_link_members m on m.user_id=a.pid and m.room_id=s.room and m.joined_at=a.joined
    where a.show_id=s.id and not public.warmth_link__is_blocked(a.pid,who)
      and not public.warmth_link__is_blocked(a.pid,s.owner)
$$;
create or replace function warmth_air_private.clean(raw text,maxlen int,required boolean default true)
returns text language plpgsql immutable set search_path = '' as $$
declare v text:=btrim(regexp_replace(coalesce(raw,''),'[[:cntrl:]]+',' ','g'));
begin
  if (required and v='') or char_length(v)>maxlen or
     v ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'LINK_AIR_INPUT: 請檢查文字內容及長度'; end if;
  return v;
end $$;
create or replace function warmth_air_private.previous(who uuid,n uuid,sig bytea)
returns jsonb language plpgsql volatile set search_path='' as $$
declare a warmth_air_private.actions;
begin
  if n is null then raise exception 'LINK_AIR_INPUT: 缺少操作編號'; end if;
  perform pg_advisory_xact_lock(hashtextextended('air:'||who::text||':'||n::text,0));
  select * into a from warmth_air_private.actions where actor=who and nonce=n;
  if not found then return null; end if;
  if a.digest is distinct from sig then raise exception 'LINK_AIR_REUSE: 操作編號不能重複使用'; end if;
  return jsonb_build_object('id',a.show_id,'rev',a.seq,'duplicate',true);
end $$;
create or replace function warmth_air_private.recorded(s warmth_air_private.shows,who uuid,n uuid,sig bytea,act text)
returns jsonb language plpgsql volatile set search_path='' as $$
begin
  insert into warmth_air_private.actions(actor,nonce,show_id,act,seq,digest) values(who,n,s.id,act,s.rev,sig);
  perform public.warmth_link__wake(warmth_air_private.visible(s,who),'air');
  return jsonb_build_object('id',s.id,'rev',s.rev,'duplicate',false);
end $$;
create or replace function warmth_air_private.cover(s warmth_air_private.shows,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',s.id,'number',s.number,'title',s.title,'mode',s.mode,
    'room',s.room,'name',r.name,'owner',s.owner,'host',s.owner=who,
    'presenter',public.warmth_link__name(s.owner),'phase',warmth_air_private.phase(s),'due',s.due,
    'started',s.started,'ended',case when s.ended is not null then s.ended
      when warmth_air_private.phase(s)='ended' then s.started+interval '3 hours' end)
    from public.warmth_link_rooms r where r.id=s.room
$$;

-- Group owners can announce a show without posting anything to group chat.
create or replace function public.warmth_link_air_create(
  p_room uuid,p_nonce uuid,p_title text,p_mode text,p_due timestamptz default null)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); r public.warmth_link_rooms;
  sig bytea:=sha256(convert_to(jsonb_build_array('create',p_room,p_title,p_mode,extract(epoch from p_due))::text,'UTF8'));
  prior jsonb; s warmth_air_private.shows; t timestamptz;
begin
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  if prior is not null then return prior; end if;
  select * into r from public.warmth_link_rooms where id=p_room and kind='group' and owner_id=who for update;
  if not found then raise exception 'LINK_AIR_ACCESS: 請由聯機群主建立節目'; end if;
  perform public.warmth_link__member(p_room,who);
  t:=clock_timestamp();
  if p_mode is null or p_mode not in ('studio','radio') or p_due<t-interval '2 minutes'
    or p_due>t+interval '30 days' then raise exception 'LINK_AIR_INPUT: 請選擇 30 天內的時間與節目類型'; end if;
  if (select count(*) from warmth_air_private.shows x where x.room=p_room and x.ended is null
        and warmth_air_private.phase(x) in ('planned','live') and warmth_air_private.present(x,x.owner))>=6 then
    raise exception 'LINK_AIR_LIMIT: 這個群已有六個待播或進行中的節目'; end if;
  perform pg_advisory_xact_lock(hashtextextended('air:create:'||who::text,0));
  perform public.warmth_link__hit(who,'air_create',12,interval '1 day','今日開台次數已達上限');
  insert into warmth_air_private.shows(room,owner,title,mode,due)
    values(p_room,who,warmth_air_private.clean(p_title,50),p_mode,coalesce(p_due,t)) returning * into s;
  insert into warmth_air_private.audience(show_id,pid,joined)
    select s.id,m.user_id,m.joined_at from public.warmth_link_members m
    where m.room_id=p_room and not public.warmth_link__is_blocked(who,m.user_id);
  if not exists(select from warmth_air_private.audience a where a.show_id=s.id and a.pid<>who) then
    raise exception 'LINK_AIR_EMPTY: 需要至少一位其他群友'; end if;
  return warmth_air_private.recorded(s,who,p_nonce,sig,'create');
end $$;

create or replace function public.warmth_link_air_list(p_room uuid default null,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); rooms jsonb; shows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'host',r.owner_id=who)
    order by r.last_at desc,r.id),'[]'::jsonb) into rooms from public.warmth_link_members m
    join public.warmth_link_rooms r on r.id=m.room_id where m.user_id=who and r.kind='group';
  select coalesce(jsonb_agg(warmth_air_private.cover(q::warmth_air_private.shows,who) order by q.number desc),'[]'::jsonb) into shows
    from (select s.* from warmth_air_private.shows s join warmth_air_private.audience a on a.show_id=s.id
      where a.pid=who and (p_room is null or s.room=p_room) and (p_before is null or s.number<p_before)
        and warmth_air_private.allowed(s,who) order by s.number desc limit 30) q;
  return jsonb_build_object('rooms',rooms,'shows',shows,'now',clock_timestamp());
end $$;

create or replace function warmth_air_private.entry(e warmth_air_private.entries,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('seq',e.seq,'at',e.at,'kind',e.kind,'author',e.actor,
    'mine',e.actor=who,'name',public.warmth_link__name(e.actor),'text',nullif(e.words,''),
    'artist',nullif(e.artist,''),'track',nullif(e.track,''),'cue',e.cue))
$$;

-- The cursor includes the caller's current visibility. On a block, rejoin,
-- name change or privilege change the server must re-project even if there
-- has been no new text. A truncated history page never carries hidden entries.
create or replace function public.warmth_link_air_state(
  p_show uuid,p_known text default null,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); s warmth_air_private.shows; mine warmth_air_private.audience;
  ids uuid[]; people jsonb; clock jsonb; roster jsonb; feed jsonb; pinned jsonb; playing jsonb;
  cursor_key text; audience_key text; voice_allowed boolean; n bigint; more boolean;
begin
  select * into s from warmth_air_private.shows where id=p_show;
  if not warmth_air_private.allowed(s,who) then raise exception 'LINK_AIR_ACCESS: 找不到節目或沒有收聽權限'; end if;
  select * into mine from warmth_air_private.audience where show_id=s.id and pid=who;
  ids:=warmth_air_private.visible(s,who);
  voice_allowed:=not mine.muted and not public.warmth_link__minor(who);
  select jsonb_agg(jsonb_build_array(p.id,p.nickname) order by p.id) into people
    from public.warmth_link_profiles p where p.id=any(ids);
  audience_key:=md5(jsonb_build_array(s.id,who,people,voice_allowed)::text);
  cursor_key:=md5(jsonb_build_array(audience_key,s.rev,warmth_air_private.cover(s,who))::text);
  clock:=jsonb_build_object('now',clock_timestamp(),'cursor',cursor_key,'scope',audience_key,'id',s.id);
  if p_before is null and p_known=cursor_key then return clock||jsonb_build_object('same',true); end if;
  select jsonb_agg(jsonb_build_object('id',p.id,'name',p.nickname,'guest',a.guest,'host',a.pid=s.owner,
      'hand',a.hand,'muted',a.muted) order by a.hand nulls last,p.nickname,a.pid)
     into roster from warmth_air_private.audience a join public.warmth_link_profiles p on p.id=a.pid
     where a.show_id=s.id and a.pid=any(ids) and s.owner=who;
  select coalesce(jsonb_agg(warmth_air_private.entry(q::warmth_air_private.entries,who) order by q.seq),'[]'::jsonb),
    min(q.seq) into feed,n from (
    select e.* from warmth_air_private.entries e where e.show_id=s.id and e.actor=any(ids) and not e.hidden
      and (p_before is null or e.seq<p_before) order by e.seq desc limit 60) q;
  more:=n is not null and exists(select from warmth_air_private.entries e where e.show_id=s.id and e.actor=any(ids)
     and not e.hidden and e.seq<n);
  select warmth_air_private.entry(e,who) into pinned from warmth_air_private.entries e
    where e.show_id=s.id and e.seq=s.pin and e.actor=any(ids) and not e.hidden;
  select warmth_air_private.entry(e,who) into playing from warmth_air_private.entries e
    where e.show_id=s.id and e.seq=s.music and e.actor=any(ids) and not e.hidden
      and warmth_air_private.phase(s)='live' and e.cue+interval '48 seconds'>statement_timestamp();
  return clock||warmth_air_private.cover(s,who)||jsonb_build_object(
    'rev',s.rev,'edition',s.edition,'roster',roster,'feed',feed,'more',more,'pin',pinned,'music',playing,
    'hand',mine.hand,'guest',mine.guest,'muted',mine.muted,'voice',voice_allowed,'me',who);
end $$;

-- Audio media is peer-to-peer and requires a separate foreground gesture.
-- Listening is receive-only. A speaker grant never opens a microphone.
create table if not exists warmth_air_private.line (
  show_id uuid not null references warmth_air_private.shows on delete cascade,
  pid uuid not null references public.warmth_link_profiles on delete cascade,
  sid uuid not null,
  speaks boolean not null,
  until_at timestamptz not null,
  primary key(show_id,pid),
  unique(show_id,sid)
);
create index if not exists air_voice_expire on warmth_air_private.line(until_at);
create index if not exists air_voice_member on warmth_air_private.line(pid,show_id);
create table if not exists warmth_air_private.envelopes (
  id bigint generated always as identity primary key,
  show_id uuid not null,
  sender uuid not null,
  peer uuid not null,
  msg jsonb not null,
  at timestamptz not null default clock_timestamp(),
  foreign key(show_id,sender) references warmth_air_private.line(show_id,sid) on delete cascade,
  foreign key(show_id,peer) references warmth_air_private.line(show_id,sid) on delete cascade
);
create index if not exists air_signals_in on warmth_air_private.envelopes(show_id,peer,id);
create index if not exists air_signals_out on warmth_air_private.envelopes(show_id,sender);
alter table warmth_air_private.line enable row level security;
alter table warmth_air_private.envelopes enable row level security;

-- Comments use the current membership but do not race the presenter's
-- control version. Orders which affect the stage must include that version.
create or replace function public.warmth_link_air_action(
  p_show uuid,p_nonce uuid,p_act text,p_body jsonb default '{}',p_edition bigint default null)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); s warmth_air_private.shows; mine warmth_air_private.audience;
  prior jsonb; sig bytea; current_phase text; t timestamptz; msg text:=''; artist text:=''; song text:=''; cue timestamptz;
  op text:=p_act; target uuid; num int; keys text[]:='{}'; is_host boolean; is_control boolean; entry warmth_air_private.entries;
begin
  if op is null or op not in ('open','cancel','end','note','cast','play','stop','pin','unpin',
      'chat','question','song','erase','hand','lower','grant','remove','mute','allow') or
    jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>6400 then
    raise exception 'LINK_AIR_INPUT: 操作格式有誤'; end if;
  sig:=sha256(convert_to(jsonb_build_array(p_show,op,p_body,p_edition)::text,'UTF8'));
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  if prior is not null then return prior; end if;
  select * into s from warmth_air_private.shows where id=p_show for update;
  if not warmth_air_private.allowed(s,who) then raise exception 'LINK_AIR_ACCESS: 無法操作這個節目'; end if;
  select * into mine from warmth_air_private.audience where show_id=s.id and pid=who;
  t:=clock_timestamp();
  current_phase:=warmth_air_private.phase(s);
  is_host:=s.owner=who;
  is_control:=op in ('open','cancel','end','note','cast','play','stop','pin','unpin','grant','remove','mute','allow');
  if is_control and not is_host then raise exception 'LINK_AIR_HOST: 只有主持人能操作'; end if;
  if is_control and p_edition is distinct from s.edition then raise exception 'LINK_AIR_STALE: 主持台有更新'; end if;
  if op in ('open','cancel') then
    if current_phase<>'planned' then raise exception 'LINK_AIR_PHASE: 這個節目不在預告中'; end if;
  elsif op<>'erase' and (current_phase<>'live' or s.started+interval '3 hours'<=t) then
    raise exception 'LINK_AIR_PHASE: 目前沒有播出'; end if;
  if mine.muted and op not in ('erase','lower') then raise exception 'LINK_AIR_MUTED: 暫時無法發言'; end if;
  if s.rev>=2400 and op not in ('cancel','end','erase','stop','mute','remove','lower','unpin') then
    raise exception 'LINK_AIR_LIMIT: 本次節目已達上限'; end if;
  perform public.warmth_link__hit(who,'air_action',36,interval '1 minute','請稍後再試');
  s.rev:=s.rev+1;
  if is_control then s.edition:=s.edition+1; end if;
  if op='open' then
    -- Serialise competing starts without locking or rewriting other shows.
    perform pg_advisory_xact_lock(hashtextextended('air:live:'||s.room::text,0));
    if exists(select from warmth_air_private.shows x where x.room=s.room and x.ended is null
        and warmth_air_private.phase(x)='live' and warmth_air_private.present(x,x.owner)) then
      raise exception 'LINK_AIR_BUSY: 群裡已有節目在播出'; end if;
    s.started:=t;
  elsif op in ('cancel','end') then
    s.ended:=t; s.music:=null;
    delete from warmth_air_private.line where show_id=s.id;
    update warmth_air_private.audience set guest=false,hand=null where show_id=s.id and (guest or hand is not null);
  elsif op in ('chat','question','note','cast','song','play') then
    if op<>'play' then
      keys:=array_append(keys,'text');
      if p_body ? 'text' and jsonb_typeof(p_body->'text')<>'string' then raise exception 'LINK_AIR_INPUT: 文字格式有誤'; end if;
      msg:=warmth_air_private.clean(p_body->>'text',case when op='song' then 60 when is_host then 640 else 240 end,op<>'song');
    end if;
    if op='cast' then
      keys:=array_append(keys,'artist');
      if jsonb_typeof(p_body->'artist') is distinct from 'string' then raise exception 'LINK_AIR_INPUT: 缺少角色名稱'; end if;
      artist:=warmth_air_private.clean(p_body->>'artist',32);
    end if;
    if op in ('play','song') then
      keys:=array_append(keys,'track');
      song:=p_body->>'track';
      if song is null or song not in ('orbit','paper','signal') then raise exception 'LINK_AIR_INPUT: 曲目不存在'; end if;
      if op='play' then cue:=t+interval '2 seconds'; s.music:=s.rev; end if;
    end if;
  elsif op='stop' then
    s.music:=null;
  elsif op='unpin' then
    s.pin:=null;
  elsif op in ('pin','erase') then
    keys:=array['seq'];
    num:=public.warmth_link__int(p_body,'seq',1,10000);
    select * into entry from warmth_air_private.entries e where e.show_id=s.id and e.seq=num and not e.hidden
      and e.kind in ('chat','question','song','note','cast');
    if not found or not (is_host or entry.actor=who) or
      (op='pin' and not (entry.actor=any(warmth_air_private.visible(s,who)))) then
      raise exception 'LINK_AIR_ENTRY: 無法操作這則內容'; end if;
    if op='pin' then s.pin:=num;
    else
      update warmth_air_private.entries set words='',track='',artist='',hidden=true where show_id=s.id and seq=num;
      if num=s.pin then s.pin:=null; s.edition:=s.edition+1; end if;
    end if;
  elsif op in ('hand','lower') then
    if is_host or (op='hand' and (mine.guest or mine.hand is not null or public.warmth_link__minor(who))) then
      raise exception 'LINK_AIR_PERMISSION: 無法申請發言'; end if;
    update warmth_air_private.audience set hand=case when op='hand' then t end,guest=false where show_id=s.id and pid=who;
    if op='lower' and mine.guest then
      delete from warmth_air_private.line where show_id=s.id and pid=who;
      s.edition:=s.edition+1;
    end if;
  else
    keys:=array['pid'];
    begin target:=(p_body->>'pid')::uuid; exception when invalid_text_representation then raise exception 'LINK_AIR_INPUT: 未選取成員'; end;
    if target is null or target=who or not (target=any(warmth_air_private.visible(s,who))) then
      raise exception 'LINK_AIR_ACCESS: 無法選取這位成員'; end if;
    if op='grant' then
      -- Require a fresh request, even if the presenter has previously agreed.
      keys:=array_append(keys,'hand');
      if public.warmth_link__minor(target) or not exists(select from warmth_air_private.audience a
        where a.show_id=s.id and a.pid=target and not a.muted and a.hand is not null
        and to_jsonb(a.hand)=p_body->'hand' and a.hand>t-interval '10 minutes') then
        raise exception 'LINK_AIR_HAND: 發言申請已變更'; end if;
      delete from warmth_air_private.line where show_id=s.id and pid in
        (select pid from warmth_air_private.audience where show_id=s.id and (guest or pid=target));
      update warmth_air_private.audience set guest=false where show_id=s.id and guest;
      update warmth_air_private.audience set hand=null,guest=true where show_id=s.id and pid=target;
    else
      update warmth_air_private.audience set guest=false,hand=null,
        muted=case when op='mute' then true when op='allow' then false else muted end
        where show_id=s.id and pid=target;
      delete from warmth_air_private.line where show_id=s.id and pid=target;
    end if;
  end if;
  if p_body-keys<>'{}'::jsonb then raise exception 'LINK_AIR_INPUT: 只接受指定欄位'; end if;
  update warmth_air_private.shows set started=s.started,ended=s.ended,rev=s.rev,edition=s.edition,
    pin=s.pin,music=s.music where id=s.id;
  if op in ('open','end','note','cast','play','stop','chat','question','song') then
    insert into warmth_air_private.entries(show_id,seq,kind,actor,words,artist,track,cue)
      values(s.id,s.rev,op,who,msg,artist,song,cue);
  end if;
  return warmth_air_private.recorded(s,who,p_nonce,sig,op);
end $$;

-- Evidence is selected server-side. A hidden/blocked message cannot be
-- enumerated or reported by someone outside its original audience.
create or replace function public.warmth_link_air_report(p_show uuid,p_seq bigint,p_reason text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); s warmth_air_private.shows; e warmth_air_private.entries;
begin
  if p_reason is null or p_reason not in ('騷擾','詐騙','不當內容','兒少安全','其他') then
    raise exception 'LINK_AIR_INPUT: 請選擇檢舉原因'; end if;
  select * into s from warmth_air_private.shows where id=p_show;
  if not warmth_air_private.allowed(s,who) then raise exception 'LINK_AIR_ACCESS: 無法檢舉'; end if;
  select * into e from warmth_air_private.entries where show_id=s.id and seq=p_seq
    and not hidden and actor<>who and actor=any(warmth_air_private.visible(s,who));
  if not found then raise exception 'LINK_AIR_ENTRY: 找不到可檢舉的內容'; end if;
  perform public.warmth_link__hit(who,'report',10,interval '1 day','今天的檢舉已達上限');
  insert into public.warmth_friend_reports(reporter,target,reason,evidence) values(who,e.actor,p_reason,
     left(format('ANGEL FM #%s · %s · %s · %s %s %s',s.id,e.seq,s.title,e.kind,e.artist,e.words),500));
  return jsonb_build_object('ok',true);
end $$;

create or replace function warmth_air_private.may_stream(s warmth_air_private.shows,who uuid,speaks boolean)
returns boolean language sql stable set search_path='' as $$
  select warmth_air_private.allowed(s,who) and not public.warmth_link__minor(who) and exists(
      select from warmth_air_private.audience a where a.show_id=s.id and a.pid=who and not a.muted
        and (not speaks or who=s.owner or a.guest))
$$;
-- Only one audio m-line. Reject other channels and directions before they
-- reach the other browser. Listener/listener pairs have no signalling path.
create or replace function warmth_air_private.valid_sdp(body jsonb,sends boolean,receives boolean,offer boolean)
returns boolean language plpgsql immutable set search_path='' as $$
declare sdp text; direction text;
begin
  if jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>32768 or
     (body-array['type','sdp'])<>'{}' or jsonb_typeof(body->'sdp') is distinct from 'string' or
     body->>'type' is distinct from (case when offer then 'offer' else 'answer' end) or
     not (sends or receives) then return false; end if;
  direction:=case when sends and receives then 'sendrecv' when sends then 'sendonly' else 'recvonly' end;
  sdp:=replace(body->>'sdp',E'\r\n',E'\n');
  return starts_with(sdp,E'v=0\n') and position(E'\r' in sdp)=0
     and (select count(*) from regexp_matches(sdp,'^m=','gn'))=1
     and sdp ~ E'\nm=audio [1-9][0-9]* UDP/TLS/RTP/SAVPF '
     and (select count(*) from regexp_matches(sdp,'^a=(sendonly|recvonly|sendrecv|inactive)$','gn'))=1
     and position(E'\na='||direction||E'\n' in sdp)>position(E'\nm=audio ' in sdp);
end $$;

create or replace function public.warmth_link_air_voice(
 p_show uuid,p_action text,p_session uuid,p_after bigint default 0,p_to uuid default null,
 p_body jsonb default '{}',p_speaks boolean default false)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); s warmth_air_private.shows;
  mine warmth_air_private.line; other warmth_air_private.line; t timestamptz; peers jsonb; messages jsonb;
begin
  if p_session is null or p_speaks is null or p_after is null or p_after<0 or p_action is null
    or p_action not in ('enter','leave','sync','signal') then raise exception 'LINK_AIR_INPUT: 語音操作格式有誤'; end if;
  select * into s from warmth_air_private.shows where id=p_show for update;
  if p_action='leave' then
    delete from warmth_air_private.line where show_id=p_show and pid=who and sid=p_session;
    if found then perform public.warmth_link__wake(array(select pid from warmth_air_private.line where show_id=p_show),'air_voice'); end if;
    return jsonb_build_object('left',true);
  end if;
  t:=clock_timestamp();
  if not warmth_air_private.may_stream(s,who,p_speaks) or warmth_air_private.phase(s)<>'live'
    or s.started+interval '3 hours'<=t then raise exception 'LINK_AIR_PERMISSION: 目前無法連線語音'; end if;
  delete from warmth_air_private.line l where l.show_id=s.id and
    (l.until_at<=t or not warmth_air_private.may_stream(s,l.pid,l.speaks));
  delete from warmth_air_private.envelopes where show_id=s.id and at<t-interval '40 seconds';
  select * into mine from warmth_air_private.line where show_id=s.id and pid=who;
  if p_action='enter' and mine.sid is distinct from p_session then
    perform public.warmth_link__hit(who,'air_voice_join',18,interval '10 minutes','語音進入過於頻繁');
    delete from warmth_air_private.line l using (
      select show_id,pid from warmth_air_private.line where until_at<=t order by until_at limit 48 for update skip locked
    ) expired where (l.show_id,l.pid)=(expired.show_id,expired.pid);
    delete from warmth_air_private.line where show_id=s.id and pid=who;
    if not p_speaks and (select count(*) from warmth_air_private.line where show_id=s.id and not speaks)>=8 then
      raise exception 'LINK_AIR_LIMIT: 收聽席已滿'; end if;
    insert into warmth_air_private.line(show_id,pid,sid,speaks,until_at)
     values(s.id,who,p_session,p_speaks,t+interval '25 seconds') returning * into mine;
    perform public.warmth_link__wake(array(select pid from warmth_air_private.line where show_id=s.id
      and pid<>who and (p_speaks or speaks) and not public.warmth_link__is_blocked(who,pid)),'air_voice');
  else
    if mine.sid is distinct from p_session or mine.speaks is distinct from p_speaks then
      raise exception 'LINK_AIR_SESSION: 語音已過期或在另一台裝置開啟'; end if;
    update warmth_air_private.line set until_at=t+interval '25 seconds' where show_id=s.id and pid=who;
  end if;
  if p_action='signal' then
    select * into other from warmth_air_private.line where show_id=s.id and sid=p_to;
    if not found or p_to=p_session or not (other.speaks or mine.speaks)
      or public.warmth_link__is_blocked(who,other.pid) then raise exception 'LINK_AIR_PEER: 對方已離開'; end if;
    if not warmth_air_private.valid_sdp(p_body,mine.speaks,other.speaks,p_session<p_to) then
      raise exception 'LINK_AIR_INPUT: 只接受此席位的單一語音串流'; end if;
    perform public.warmth_link__hit(who,'air_voice_signal',54,interval '1 minute','請稍後重新連線');
    insert into warmth_air_private.envelopes(show_id,sender,peer,msg) values(s.id,p_session,p_to,p_body);
    perform public.warmth_link__wake(array[other.pid],'air_voice');
    return jsonb_build_object('sent',true);
  end if;
  perform public.warmth_link__hit(who,'air_voice_sync',100,interval '1 minute','請稍後更新語音');
  delete from warmth_air_private.envelopes where show_id=s.id and peer=p_session and id<=p_after;
  select coalesce(jsonb_agg(jsonb_build_object('id',l.sid,'name',p.nickname,'speaks',l.speaks) order by l.sid),'[]'::jsonb)
    into peers from warmth_air_private.line l join public.warmth_link_profiles p on p.id=l.pid
    where l.show_id=s.id and l.pid<>who and (mine.speaks or l.speaks) and not public.warmth_link__is_blocked(who,l.pid);
  select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'from',q.sender,'body',q.msg) order by q.id),'[]'::jsonb)
    into messages from (select e.* from warmth_air_private.envelopes e join warmth_air_private.line l
      on l.show_id=e.show_id and l.sid=e.sender where e.show_id=s.id and e.peer=p_session and e.id>p_after
        and (mine.speaks or l.speaks) and not public.warmth_link__is_blocked(who,l.pid)
        order by e.id limit 20) q;
  return jsonb_build_object('id',p_session,'peers',peers,'pending',messages,'lease',25,'speaks',mine.speaks);
end $$;

-- Apply the existing Link protected-account boundary to every opt-in call,
-- including older TABLE clients. Preserve the deployed routine and all
-- campaign data. The inner implementation is never exposed through PostgREST.
do $guard$
begin
  if to_regprocedure('warmth_table_private.warmth_link_table_voice(uuid,text,uuid,bigint,uuid,jsonb)') is null then
    alter function public.warmth_link_table_voice(uuid,text,uuid,bigint,uuid,jsonb) set schema warmth_table_private;
  end if;
end $guard$;
revoke all on function warmth_table_private.warmth_link_table_voice(uuid,text,uuid,bigint,uuid,jsonb)
  from public, anon, authenticated, service_role;
create or replace function public.warmth_link_table_voice(
 p_game uuid,p_action text,p_session uuid,p_after bigint default 0,p_to uuid default null,p_body jsonb default '{}')
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me();
begin
  if p_action is distinct from 'leave' then
    if public.warmth_link__minor(who) then raise exception 'LINK_CALL_PROTECTED: 帳號保護已限制即時通話'; end if;
    perform 1 from warmth_table_private.games where id=p_game for update;
    perform warmth_table_private.require_member(p_game,who);
    delete from warmth_table_private.voice v where v.game=p_game and public.warmth_link__minor(v.pid);
  end if;
  return warmth_table_private.warmth_link_table_voice(p_game,p_action,p_session,p_after,p_to,p_body);
end $$;

revoke all on all tables in schema warmth_air_private from public, anon, authenticated, service_role;
revoke all on all functions in schema warmth_air_private from public, anon, authenticated, service_role;
revoke all on all sequences in schema warmth_air_private from public, anon, authenticated, service_role;
revoke all on function
 public.warmth_link_air_create(uuid,uuid,text,text,timestamptz),
 public.warmth_link_air_list(uuid,bigint),
 public.warmth_link_air_state(uuid,text,bigint),
 public.warmth_link_air_action(uuid,uuid,text,jsonb,bigint),
 public.warmth_link_air_report(uuid,bigint,text),
 public.warmth_link_air_voice(uuid,text,uuid,bigint,uuid,jsonb,boolean),
 public.warmth_link_table_voice(uuid,text,uuid,bigint,uuid,jsonb)
 from public, anon, authenticated, service_role;
grant execute on function
 public.warmth_link_air_create(uuid,uuid,text,text,timestamptz),
 public.warmth_link_air_list(uuid,bigint),
 public.warmth_link_air_state(uuid,text,bigint),
 public.warmth_link_air_action(uuid,uuid,text,jsonb,bigint),
 public.warmth_link_air_report(uuid,bigint,text),
 public.warmth_link_air_voice(uuid,text,uuid,bigint,uuid,jsonb,boolean),
 public.warmth_link_table_voice(uuid,text,uuid,bigint,uuid,jsonb)
 to authenticated;
notify pgrst, 'reload schema';

-- WARMTH / 霧港調查社. The server owns the solution, sealed observations,
-- collaboration and ballots. Wake-ups carry no player or story data.
create schema if not exists warmth_cases_private;
revoke all on schema warmth_cases_private from public,anon,authenticated,service_role;
alter default privileges in schema warmth_cases_private revoke execute on functions from public;

create table if not exists warmth_cases_private.sessions(
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  room uuid not null references public.warmth_link_rooms(id) on delete cascade,
  invite bigint not null unique references public.warmth_link_messages(id) on delete cascade,
  host uuid not null references public.warmth_link_profiles(id) on delete cascade,
  peer uuid references public.warmth_link_profiles(id) on delete cascade,
  host_since timestamptz,peer_since timestamptz,
  story int not null check(story between 0 and 2),
  phase text not null default 'lobby' check(phase in ('lobby','search','radio','solved','closed')),
  rev int not null default 1 check(rev>0),
  players int not null default 1 check(players between 1 and 6),
  created_at timestamptz not null default clock_timestamp(),
  until_at timestamptz not null default (clock_timestamp()+interval '24 hours'),
  -- In each chapter, six distinct times and seals. Never select this row
  -- into a response. Only observations visible to this seat may cross.
  stamps int[], marks int[], site int check(site between 0 and 7), reason int check(reason between 0 and 2),
  searched int not null default 0 check(searched between 0 and 63),
  shared int not null default 0 check(shared between 0 and 63),
  questions int not null default 0 check(questions between 0 and 4095),
  attempts int not null default 0, ballots int not null default 0,
  last_result text not null default '' check(last_result in ('','split','place','reason','both','solved')),
  check(host<>peer),
  check(shared & searched = shared),
  check(phase in ('lobby','closed') or (players>=2 and cardinality(stamps)=6 and cardinality(marks)=6
    and stamps is not null and marks is not null and site is not null and reason is not null))
);
create index if not exists cases_room on warmth_cases_private.sessions(room,seq desc);
create unique index if not exists cases_open on warmth_cases_private.sessions(room)
  where phase in ('lobby','search','radio');

create table if not exists warmth_cases_private.seats(
  game uuid not null references warmth_cases_private.sessions(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  since timestamptz not null,
  seat int check(seat between 1 and 6),
  declined boolean not null default false,
  ai_ok boolean not null default false,
  vote int check(vote between 0 and 23),
  primary key(game,pid),unique(game,seat),
  check(not declined or seat is null)
);
create index if not exists cases_for_me on warmth_cases_private.seats(pid,game);

-- A receipt is also a redacted timeline entry. Do not store a typed code,
-- an individual's answer, private evidence, contact info or model text.
create table if not exists warmth_cases_private.actions(
  game uuid not null references warmth_cases_private.sessions(id) on delete cascade,
  rev int not null,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  nonce uuid not null, signature bytea not null,
  who int, op text not null, item int, result text,
  at timestamptz not null default clock_timestamp(),
  primary key(pid,nonce),unique(game,rev)
);
alter table warmth_cases_private.sessions enable row level security;
alter table warmth_cases_private.seats enable row level security;
alter table warmth_cases_private.actions enable row level security;
revoke all on all tables in schema warmth_cases_private from public,anon,authenticated,service_role;
revoke all on all sequences in schema warmth_cases_private from public,anon,authenticated,service_role;

-- Deadlines take effect on every read. Recover sealed data space in
-- bounded passes as new cases open, without a second long-running worker.
-- Keep nonce receipts so that an old retry can never post a fresh invite.
create index if not exists cases_expiring on warmth_cases_private.sessions(until_at)
  where phase<>'closed';
create or replace function warmth_cases_private.sweep()
returns void language plpgsql set search_path='' as $$
declare ids uuid[];
begin
  select array_agg(t.id) into ids from (
    select g.id from warmth_cases_private.sessions g
      where g.phase<>'closed' and g.until_at<=statement_timestamp()
      order by g.until_at limit 12 for update skip locked
  ) t;
  if ids is null then return;end if;
  delete from warmth_cases_private.seats where game=any(ids);
  update warmth_cases_private.sessions set phase='closed',stamps=null,marks=null,
    site=null,reason=null,shared=0,searched=0,questions=0 where id=any(ids);
end $$;

-- A group block immediately makes both projections unreadable. Before
-- unblocking can make a still-valid group readable, retire old grants,
-- stale ballots and their revision. Never keep a separate block history.
-- The Link block path itself has no dependency on this trigger.
create or replace function warmth_cases_private.on_unblock()
returns trigger language plpgsql security definer set search_path='' as $$
declare game_id uuid;
begin
  for game_id in
    select g.id from warmth_cases_private.seats a
      join warmth_cases_private.seats b on b.game=a.game
      join warmth_cases_private.sessions g on g.id=a.game
    where a.pid=old.user_id and b.pid=old.blocked_id and a.seat is not null and b.seat is not null
      and g.peer is null and g.phase in ('search','radio') and g.until_at>statement_timestamp()
    order by g.id for update of g
  loop
    update warmth_cases_private.seats set ai_ok=false,vote=null
      where game=game_id and (ai_ok or vote is not null);
    update warmth_cases_private.sessions set rev=rev+1 where id=game_id;
  end loop;
  return old;
end $$;
create or replace trigger casebook_clear_unblocked
  after delete on public.warmth_link_blocks
  for each row execute function warmth_cases_private.on_unblock();

-- Group eligibility is pinned to the original membership and the exact
-- invitation. Leaving and rejoining must never recover an earlier seat.
create or replace function warmth_cases_private.valid(g warmth_cases_private.sessions,p uuid)
returns boolean language sql stable set search_path='' as $$
  select coalesce(g.id is not null and g.phase<>'closed' and g.until_at>statement_timestamp()
    and exists(select from warmth_cases_private.seats s where s.game=g.id and s.pid=p
      and not s.declined and (g.phase='lobby' or s.seat is not null))
    and case when g.peer is not null then
      warmth_link_private.pair_visible(p,g.host,g.peer,g.host_since,g.peer_since,g.room,g.invite,'casebook',g.id)
    else
      exists(select from public.warmth_link_rooms r join public.warmth_link_messages m on m.room_id=r.id
        where r.id=g.room and r.kind='group' and r.owner_id=g.host and m.id=g.invite
          and m.sender_id=g.host and m.kind='activity' and m.recalled_at is null
          and m.meta->>'type'='casebook' and m.meta->>'activity'=g.id::text)
      and (select count(*) from warmth_cases_private.seats s
        join public.warmth_link_members a on a.room_id=g.room and a.user_id=s.pid and a.joined_at=s.since
        where s.game=g.id and (s.seat is not null or s.pid=p)
          and a.cleared_before_id<g.invite)=
        g.players+case when exists(select from warmth_cases_private.seats me
          where me.game=g.id and me.pid=p and me.seat is null) then 1 else 0 end
      and not exists(select from warmth_cases_private.seats a join warmth_cases_private.seats b
        on a.game=b.game and a.pid<b.pid where a.game=g.id and (a.seat is not null or a.pid=p)
        and (b.seat is not null or b.pid=p) and public.warmth_link__is_blocked(a.pid,b.pid))
    end,false)
$$;

create or replace function warmth_cases_private.all_agree(g warmth_cases_private.sessions)
returns boolean language sql stable set search_path='' as $$
  select g.phase in ('search','radio') and
    (select count(*) from warmth_cases_private.seats s where s.game=g.id and s.seat is not null and s.ai_ok)=g.players
$$;

-- Each file is owned by one seat, even if cards are opened out of order.
create or replace function warmth_cases_private.owner_at(g warmth_cases_private.sessions,i int)
returns int language sql immutable set search_path='' as $$
  select 1+i%g.players
$$;
create or replace function warmth_cases_private.pin(g warmth_cases_private.sessions)
returns text language sql immutable set search_path='' as $$
  select string_agg(g.marks[i]::text,'' order by case g.story
    when 0 then g.stamps[i] when 1 then -g.stamps[i]
    else g.stamps[i]%2*3+g.stamps[i]/2 end) from generate_series(1,6) i
$$;
-- 0/1 are no/yes, 2 is unrelated. Each story has the same three map
-- attributes and three authored explanations. Only asked facts are public.
create or replace function warmth_cases_private.answer(g warmth_cases_private.sessions,i int)
returns int language sql immutable set search_path='' as $$
  select case i
    when 0 then g.site&1 when 1 then (g.site>>1)&1 when 2 then (g.site>>2)&1
    when 3 then ((g.site&1)=((g.site>>1)&1))::int
    when 4 then ((g.site&1)<>((g.site>>2)&1))::int
    when 5 then ((g.site&6)>0)::int
    when 6 then (g.reason=0)::int when 7 then (g.reason=1)::int when 8 then (g.reason=2)::int
    when 9 then 1 when 10 then 0 else 2 end
$$;

create or replace function warmth_cases_private.public_board(g warmth_cases_private.sessions)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('story',g.story,'phase',g.phase,
    'evidence',coalesce((select jsonb_agg(jsonb_build_object('id',i,'stamp',g.stamps[i+1],'mark',g.marks[i+1]) order by i)
      from generate_series(0,5) i where (g.shared&(1<<i))<>0),'[]'::jsonb),
    'interviews',coalesce((select jsonb_agg(jsonb_build_object('id',i,'reply',warmth_cases_private.answer(g,i)) order by i)
      from generate_series(0,11) i where (g.questions&(1<<i))<>0),'[]'::jsonb))
$$;

create or replace function warmth_cases_private.cover(g warmth_cases_private.sessions,p uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',g.id,'seq',g.seq::text,'story',g.story,'phase',g.phase,'rev',g.rev,
    'until',g.until_at,'group',g.peer is null,'room',g.room,'players',g.players,'joined',s.seat is not null,
    'host',p=g.host,'name',case when g.peer is null then r.name else a.nickname end)
    from public.warmth_link_rooms r join warmth_cases_private.seats s on s.game=g.id and s.pid=p
      join public.warmth_link_profiles a on a.id=case when g.peer is null or p<>g.host then g.host else g.peer end
    where r.id=g.room
$$;

-- The human projection is built independently from the model projection.
-- A host plays with the same information as any other seat. Even after the
-- final vote a still-sealed card is not available to other investigators.
create or replace function warmth_cases_private.pack(g warmth_cases_private.sessions,p uuid,known text)
returns jsonb language plpgsql stable set search_path='' as $$
declare mine warmth_cases_private.seats; roster jsonb; stamp text; mine_only jsonb; payload jsonb;
begin
  select * into mine from warmth_cases_private.seats where game=g.id and pid=p;
  payload:=jsonb_build_object('v',1,'game',warmth_cases_private.cover(g,p),'now',clock_timestamp());
  if mine.seat is null then return payload; end if;
  select jsonb_agg(jsonb_build_object('seat',s.seat,'name',coalesce(nullif(h.nick,''),a.nickname),
    'approved',s.ai_ok,'voted',s.vote is not null) order by s.seat) into roster
    from warmth_cases_private.seats s
    join public.warmth_link_profiles a on a.id=s.pid
    join public.warmth_link_members h on h.room_id=g.room and h.user_id=s.pid
    where s.game=g.id and s.seat is not null;
  stamp:=md5(jsonb_build_array(g.id,g.rev,mine.seat,roster)::text);
  payload:=payload||jsonb_build_object('cursor',stamp);
  if known=stamp then return payload||jsonb_build_object('same',true); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',i,'stamp',g.stamps[i+1],'mark',g.marks[i+1]) order by i),'[]'::jsonb)
    into mine_only from generate_series(0,5) i
      where warmth_cases_private.owner_at(g,i)=mine.seat and (g.searched&(1<<i))<>0 and (g.shared&(1<<i))=0;
  return payload||jsonb_build_object('view',jsonb_strip_nulls(jsonb_build_object(
    'me',mine.seat,'roster',roster,'private',mine_only,'board',warmth_cases_private.public_board(g),
    'found',g.searched,'ownVote',mine.vote,'ai',warmth_cases_private.all_agree(g),
    'tries',g.attempts,'rounds',g.ballots,'result',g.last_result,
    'solution',case when g.phase='solved' then jsonb_build_object('site',g.site,'reason',g.reason) end)));
end $$;

create or replace function warmth_cases_private.receipt(p uuid,key0 uuid,sig bytea)
returns jsonb language plpgsql stable set search_path='' as $$
declare a warmth_cases_private.actions; g warmth_cases_private.sessions;
begin
  select * into a from warmth_cases_private.actions where pid=p and nonce=key0;
  if not found then return null; end if;
  if sig is not null and sig<>a.signature then raise exception 'LINK_CASE_REUSE: 請勿重用操作編號'; end if;
  select * into g from warmth_cases_private.sessions where id=a.game;
  if not warmth_cases_private.valid(g,p) then
    return jsonb_build_object('done',true,'retired',true);
  end if;
  return jsonb_build_object('done',true,'id',a.game,'rev',a.rev,'op',a.op,'result',a.result);
end $$;

create or replace function warmth_cases_private.record_action(
  g warmth_cases_private.sessions,p uuid,token uuid,sig bytea,n int,act text,item0 int,feedback text)
returns jsonb language plpgsql volatile set search_path='' as $$
declare ids uuid[];
begin
  insert into warmth_cases_private.actions(game,rev,pid,nonce,signature,who,op,item,result)
    values(g.id,g.rev,p,token,sig,n,act,item0,feedback);
  -- Send only a change hint, in one ordered update. Never publish the SQL
  -- record, selected location, player ballot or stage data to Realtime.
  select array_agg(s.pid order by s.pid) into ids from warmth_cases_private.seats s
    join public.warmth_link_members a on a.user_id=s.pid and a.room_id=g.room and a.joined_at=s.since
    where s.game=g.id and (s.seat is not null or s.pid=p or g.phase in ('lobby','closed') or act='start')
      and not public.warmth_link__is_blocked(p,s.pid);
  perform public.warmth_link__wake(ids,'casebook');
  return warmth_cases_private.receipt(p,token,sig);
end $$;

create or replace function public.warmth_link_casebook_peers()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p uuid:=public.warmth_link__me(); rooms jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'name',r.name) order by r.last_at desc,r.id),'[]'::jsonb)
    into rooms from public.warmth_link_rooms r join public.warmth_link_members a on a.room_id=r.id and a.user_id=p
    where r.kind='group' and r.owner_id=p;
  return public.warmth_link_play_peers()||jsonb_build_object('rooms',rooms);
end $$;

create or replace function public.warmth_link_casebook_list(p_solved boolean default false,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p uuid:=public.warmth_link__me(); rows0 jsonb;
begin
  select coalesce(jsonb_agg(d.cover order by d.seq desc),'[]'::jsonb) into rows0 from (
    select g.seq,warmth_cases_private.cover(g,p) cover
    from warmth_cases_private.seats s join warmth_cases_private.sessions g on g.id=s.game
    where s.pid=p and not s.declined and g.phase<>'closed' and g.until_at>statement_timestamp()
      and (g.phase='solved')=p_solved and (p_before is null or g.seq<p_before)
      and warmth_cases_private.valid(g,p) order by g.seq desc limit 21
  ) d;
  return jsonb_build_object('v',1,'now',clock_timestamp(),'more',jsonb_array_length(rows0)>20,'items',rows0-20);
end $$;

create or replace function public.warmth_link_casebook_state(p_game uuid,p_cursor text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p uuid:=public.warmth_link__me(); g warmth_cases_private.sessions;
begin
  select * into g from warmth_cases_private.sessions where id=p_game;
  if not warmth_cases_private.valid(g,p) then raise exception 'LINK_CASE_ACCESS: 無法開啟這場調查'; end if;
  return warmth_cases_private.pack(g,p,p_cursor);
end $$;

create or replace function public.warmth_link_casebook_lookup(p_nonce uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(warmth_cases_private.receipt(public.warmth_link__me(),p_nonce,null),jsonb_build_object('done',false))
$$;

create or replace function public.warmth_link_casebook_context(p_game uuid,p_rev int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p uuid:=public.warmth_link__me(); g warmth_cases_private.sessions;
begin
  select * into g from warmth_cases_private.sessions where id=p_game;
  if not warmth_cases_private.valid(g,p) or g.rev is distinct from p_rev or not warmth_cases_private.all_agree(g) then
    raise exception 'LINK_CASE_CONSENT: 請讓全員重新核對授權與進度'; end if;
  -- Never accept a user-supplied context. No code, role IDs, guesses,
  -- handles, room names, private reports, unseen interviews or solution.
  return warmth_cases_private.public_board(g);
end $$;

create or replace function public.warmth_link_casebook_history(p_game uuid,p_before int default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p uuid:=public.warmth_link__me(); g warmth_cases_private.sessions; log0 jsonb;
begin
  select * into g from warmth_cases_private.sessions where id=p_game;
  if not warmth_cases_private.valid(g,p) or g.phase<>'solved' then
    raise exception 'LINK_CASE_ACCESS: 無法開啟這場調查'; end if;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'rev',a.rev,'seat',a.who,'op',a.op,'at',a.at,'item',a.item,'result',a.result
    )) order by a.rev desc),'[]'::jsonb) into log0
    from (select rev,who,op,at,item,result from warmth_cases_private.actions
      where game=p_game and (p_before is null or rev<p_before)
        and op not in ('agree','withdraw','decline')
      order by rev desc limit 33) a;
  return jsonb_build_object('v',1,'items',log0-32,'more',jsonb_array_length(log0)>32);
end $$;

create or replace function public.warmth_link_casebook_offer(
  p_actor uuid,p_target uuid,p_kind text,p_story int,p_nonce uuid,p_confirm boolean
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare p uuid:=public.warmth_link__me(); g warmth_cases_private.sessions; old warmth_cases_private.sessions;
  r uuid; guest uuid; game_id uuid:=gen_random_uuid(); a timestamptz; b timestamptz; sig bytea;
  cmd jsonb; invite0 public.warmth_link_messages; title0 text; count0 int;
begin
  if p_actor is distinct from p or p_confirm is not true or p_target is null or p_nonce is null
    or p_kind is null or p_kind not in ('group','direct') or p_story is null or p_story not between 0 and 2
  then raise exception 'LINK_CASE_INPUT: 請確認對象和案件'; end if;
  sig:=sha256(convert_to(jsonb_build_array('create',p_kind,p_target,p_story)::text,'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended('casebook:'||p::text,0));
  cmd:=warmth_cases_private.receipt(p,p_nonce,sig);
  if cmd is not null then return cmd; end if;
  if p_kind='direct' then
    guest:=p_target;
    if guest=p or not public.warmth_link__is_friend(p,guest) or public.warmth_link__is_blocked(p,guest)
      then raise exception 'LINK_CASE_TARGET: 請核對好友與邀請設定'; end if;
    r:=public.warmth_link__direct_room(p,guest);
    perform 1 from public.warmth_link_rooms where id=r for update;
    if public.warmth_link__peer(r,p) is distinct from guest then
      raise exception 'LINK_CASE_TARGET: 請核對好友與邀請設定'; end if;
    select created_at into a from public.warmth_link_friends where user_id=p and friend_id=guest;
    select created_at into b from public.warmth_link_friends where user_id=guest and friend_id=p;
  else
    r:=p_target;
    perform 1 from public.warmth_link_rooms where id=r and kind='group' and owner_id=p for update;
    if not found then raise exception 'LINK_CASE_TARGET: 請由群主開啟調查'; end if;
    perform public.warmth_link__member(r,p);
  end if;
  perform warmth_cases_private.sweep();
  select * into old from warmth_cases_private.sessions where room=r and phase in ('lobby','search','radio') for update;
  if found then
    if warmth_cases_private.valid(old,old.host) then raise exception 'LINK_CASE_OPEN: 聊天室已有調查'; end if;
    update warmth_cases_private.sessions set phase='closed',stamps=null,marks=null,site=null,reason=null,
      until_at=clock_timestamp() where id=old.id;
    update warmth_cases_private.seats set ai_ok=false,vote=null where game=old.id;
  end if;
  perform public.warmth_link__hit(p,'invite',6,interval '1 minute','邀請過於頻繁');
  perform public.warmth_link__hit(p,'casebook_day',12,interval '1 day','今日的調查邀請已達上限');
  title0:='霧港調查社 · '||case p_story when 0 then '第七封潮信' when 1 then '消失的首映' else '玻璃花房的雪' end;
  invite0:=public.warmth_link__post(r,p,'activity',title0,
    jsonb_build_object('type','casebook','activity',game_id,'story',p_story),
    'case-'||p_nonce::text,title0);
  insert into warmth_cases_private.sessions(id,room,invite,host,peer,host_since,peer_since,story)
    values(game_id,r,invite0.id,p,guest,a,b,p_story) returning * into g;
  insert into warmth_cases_private.seats(game,pid,since,seat)
    select g.id,h.user_id,h.joined_at,case when h.user_id=p then 1 end from public.warmth_link_members h
      where h.room_id=r and (h.user_id=p or not public.warmth_link__is_blocked(p,h.user_id));
  get diagnostics count0=row_count;
  if count0<2 or not warmth_cases_private.valid(g,p) then
    raise exception 'LINK_CASE_TARGET: 請核對成員與邀請設定'; end if;
  return warmth_cases_private.record_action(g,p,p_nonce,sig,1,'create',null,null);
end $$;

-- All mutations, including membership and AI permissions, are versioned.
-- The client supplies a single bounded value. No SQL path accepts an answer
-- key, a random seed, a player name, a transcript or an arbitrary event.
create or replace function public.warmth_link_casebook_act(
  p_game uuid,p_actor uuid,p_rev int,p_nonce uuid,p_op text,p_value text,p_confirm boolean
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare p uuid:=public.warmth_link__me(); g warmth_cases_private.sessions;
  mine warmth_cases_private.seats; sig bytea; ack jsonb; n int; i int; item0 int; bit0 int;
  signal0 text; ballots0 int; low0 int; high0 int; seat_ids uuid[]; drop_session boolean:=false;
begin
  if p_actor is distinct from p or p_confirm is not true or p_nonce is null or p_game is null
     or p_rev is null or p_rev<1 or p_op is null or p_op not in
     ('join','decline','start','close','leave','inspect','publish','code','ask','vote','unvote','agree','withdraw')
     or (p_value is not null and octet_length(p_value)>6)
  then raise exception 'LINK_CASE_INPUT: 無法確認動作'; end if;
  if p_op in ('inspect','publish','ask','vote') then
    if p_value is null or p_value!~'^(0|[1-9][0-9]?)$' then raise exception 'LINK_CASE_INPUT: 請選擇一項'; end if;
    i:=p_value::int;
    if i>(case when p_op='vote' then 23 when p_op='ask' then 11 else 5 end)
      then raise exception 'LINK_CASE_INPUT: 選項無效'; end if;
    bit0:=1<<i;
  elsif p_op='code' then
    if p_value is null or p_value!~'^[0-9]{6}$' then raise exception 'LINK_CASE_INPUT: 需要六個數字'; end if;
  elsif p_value is not null then raise exception 'LINK_CASE_INPUT: 這個動作沒有參數'; end if;
  sig:=sha256(convert_to(jsonb_build_array('act',p_game,p_rev,p_op,p_value)::text,'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended('casebook:'||p::text,0));
  ack:=warmth_cases_private.receipt(p,p_nonce,sig);
  if ack is not null then return ack; end if;
  select * into g from warmth_cases_private.sessions where id=p_game for update;
  if not warmth_cases_private.valid(g,p) then raise exception 'LINK_CASE_ACCESS: 無法開啟這場調查'; end if;
  -- Revocation may race another player's turn. A stale seat can never
  -- grant access, but an active seat can always remove its own grant.
  if g.rev<>p_rev and (p_op<>'withdraw' or p_rev>g.rev) then
    raise exception 'LINK_CASE_CHANGED: 進度有變，請核對後再操作'; end if;
  select * into mine from warmth_cases_private.seats where game=g.id and pid=p;
  n:=mine.seat;
  if p_op not in ('close','leave','decline','withdraw') then
    if g.rev>=800 then raise exception 'LINK_CASE_LIMIT: 本場動作已達上限'; end if;
    perform public.warmth_link__hit(p,'casebook_steps',72,interval '1 minute','請稍後再操作');
  end if;
  if p_op='join' then
    if g.phase<>'lobby' or n is not null or g.players>=6 then raise exception 'LINK_CASE_SEAT: 座位已變動'; end if;
    select min(x) into n from generate_series(2,6) x where not exists(
      select from warmth_cases_private.seats where game=g.id and seat=x);
    update warmth_cases_private.seats set seat=n where game=g.id and pid=p;
    g.players:=g.players+1;
  elsif p_op='decline' then
    if g.phase<>'lobby' or n is not null then raise exception 'LINK_CASE_SEAT: 已加入調查'; end if;
    update warmth_cases_private.seats set declined=true where game=g.id and pid=p;
    drop_session:=g.peer is not null;
  elsif n is null then raise exception 'LINK_CASE_SEAT: 請先加入調查';
  elsif p_op='close' then
    if p<>g.host or g.phase='solved' then raise exception 'LINK_CASE_HOST: 此時不可結束調查'; end if;
    drop_session:=true;
  elsif p_op='leave' then
    if p=g.host or g.phase='solved' then raise exception 'LINK_CASE_SEAT: 無法在這個階段退出'; end if;
    if g.phase='lobby' and g.peer is null then
      update warmth_cases_private.seats set seat=null,declined=true where game=g.id and pid=p;
      g.players:=g.players-1;
    else
      -- A role whose envelope was opened can never be reassigned.
      drop_session:=true;
    end if;
  elsif p_op='start' then
    if g.phase<>'lobby' or p<>g.host then raise exception 'LINK_CASE_HOST: 請由召集人開始'; end if;
    if g.players<2 then raise exception 'LINK_CASE_SEAT: 還需要一位調查員'; end if;
    -- Compact gaps before dealing and then freeze the roster.
    select array_agg(s.pid order by s.seat) into seat_ids from warmth_cases_private.seats s
      where s.game=g.id and s.seat is not null;
    update warmth_cases_private.seats set seat=null where game=g.id;
    update warmth_cases_private.seats s set seat=array_position(seat_ids,s.pid)
      where s.game=g.id and s.pid=any(seat_ids);
    g.phase:='search';
    g.until_at:=clock_timestamp()+interval '30 days';
    g.stamps:=array(select x from generate_series(0,5) x order by gen_random_uuid());
    g.marks:=array(select x from generate_series(0,9) x order by gen_random_uuid() limit 6);
    g.site:=(get_byte(uuid_send(gen_random_uuid()),0)&7);
    g.reason:=(select x from generate_series(0,2) x order by gen_random_uuid() limit 1);
  elsif g.phase not in ('search','radio') then raise exception 'LINK_CASE_PHASE: 目前階段無法使用';
  elsif p_op in ('agree','withdraw') then
    if mine.ai_ok=(p_op='agree') then raise exception 'LINK_CASE_CHANGED: 授權狀態已變更'; end if;
    update warmth_cases_private.seats set ai_ok=p_op='agree' where game=g.id and pid=p;
  elsif p_op in ('inspect','publish') then
    if warmth_cases_private.owner_at(g,i)<>n then raise exception 'LINK_CASE_SEAT: 這是別人的密封證物'; end if;
    if p_op='inspect' and (g.searched&bit0)=0 and g.phase='search' then
      g.searched:=g.searched|bit0;
    elsif p_op='publish' and (g.searched&bit0)<>0 and (g.shared&bit0)=0 then
      g.shared:=g.shared|bit0;
    else raise exception 'LINK_CASE_CHANGED: 證物狀態已變更'; end if;
    item0:=i;
  elsif p_op='code' then
    if g.searched<>63 or g.phase<>'search' then raise exception 'LINK_CASE_PHASE: 請先完成現場調查'; end if;
    perform public.warmth_link__hit(p,'casebook_code',8,interval '1 minute','請先核對證物再嘗試');
    g.attempts:=g.attempts+1;
    if p_value=warmth_cases_private.pin(g) then g.phase:='radio';signal0:='opened';
    else signal0:='locked'; end if;
  elsif g.phase<>'radio' then raise exception 'LINK_CASE_PHASE: 請先解開檔案';
  elsif p_op='ask' then
    if (g.questions&bit0)<>0 then raise exception 'LINK_CASE_CHANGED: 已經問過這個問題'; end if;
    g.questions:=g.questions|bit0;item0:=i;
  elsif p_op='vote' then
    if bit_count(g.questions::bit(12))<4 or mine.vote is not null then
      raise exception 'LINK_CASE_PHASE: 請先完成四次訪談並檢查選票'; end if;
    update warmth_cases_private.seats set vote=i where game=g.id and pid=p;
    select count(s.vote),min(s.vote),max(s.vote) into ballots0,low0,high0
      from warmth_cases_private.seats s where s.game=g.id and s.seat is not null;
    if ballots0=g.players then
      g.ballots:=g.ballots+1;
      signal0:=case when low0<>high0 then 'split'
        when low0/3=g.site and low0%3=g.reason then 'solved'
        when low0/3=g.site then 'reason' when low0%3=g.reason then 'place' else 'both' end;
      g.last_result:=signal0;
      if signal0='solved' then g.phase:='solved'; end if;
      update warmth_cases_private.seats set vote=null,
        ai_ok=case when signal0='solved' then false else ai_ok end where game=g.id;
    end if;
  elsif p_op='unvote' then
    if mine.vote is null then raise exception 'LINK_CASE_CHANGED: 目前沒有待確認的選票'; end if;
    update warmth_cases_private.seats set vote=null where game=g.id and pid=p;
  else raise exception 'LINK_CASE_INPUT: 此時無法操作'; end if;
  if drop_session then
    g.phase:='closed';g.until_at:=clock_timestamp();
    g.stamps:=null;g.marks:=null;g.site:=null;g.reason:=null;
    update warmth_cases_private.seats set ai_ok=false,vote=null where game=g.id;
  end if;
  update warmth_cases_private.sessions set rev=g.rev+1,players=g.players,phase=g.phase,until_at=g.until_at,
    stamps=g.stamps,marks=g.marks,site=g.site,reason=g.reason,searched=g.searched,shared=g.shared,
    attempts=g.attempts,questions=g.questions,ballots=g.ballots,last_result=g.last_result
    where id=g.id returning * into g;
  return warmth_cases_private.record_action(g,p,p_nonce,sig,n,p_op,item0,signal0);
end $$;

revoke all on all functions in schema warmth_cases_private from public,anon,authenticated,service_role;
revoke all on function public.warmth_link_casebook_peers(),
  public.warmth_link_casebook_list(boolean,bigint),
  public.warmth_link_casebook_state(uuid,text),
  public.warmth_link_casebook_lookup(uuid),
  public.warmth_link_casebook_history(uuid,int),
  public.warmth_link_casebook_context(uuid,int),
  public.warmth_link_casebook_offer(uuid,uuid,text,int,uuid,boolean),
  public.warmth_link_casebook_act(uuid,uuid,int,uuid,text,text,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_casebook_peers(),
  public.warmth_link_casebook_list(boolean,bigint),
  public.warmth_link_casebook_state(uuid,text),
  public.warmth_link_casebook_lookup(uuid),
  public.warmth_link_casebook_history(uuid,int),
  public.warmth_link_casebook_context(uuid,int),
  public.warmth_link_casebook_offer(uuid,uuid,text,int,uuid,boolean),
  public.warmth_link_casebook_act(uuid,uuid,int,uuid,text,text,boolean)
  to authenticated;
notify pgrst, 'reload schema';

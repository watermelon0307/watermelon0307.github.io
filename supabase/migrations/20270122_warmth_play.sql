-- WARMTH PLAY · all-ages cooperative games in existing private chats.
-- One transactional command, one game revision, one opaque Realtime hint.
-- No economy, user-programmed actions, arbitrary text, account or model grants.
begin;
set local lock_timeout = '6s';

create schema if not exists warmth_play_private;
revoke all on schema warmth_play_private from public,anon,authenticated;
create table if not exists warmth_play_private.games (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  room uuid not null references public.warmth_link_rooms(id) on delete cascade,
  invite bigint not null unique references public.warmth_link_messages(id) on delete cascade,
  host uuid not null references public.warmth_link_profiles(id) on delete cascade,
  guest uuid not null references public.warmth_link_profiles(id) on delete cascade,
  first_friends timestamptz not null,
  second_friends timestamptz not null,
  mode text not null check (mode in ('farm','bake','canal')),
  layout int not null check (layout between 0 and 2),
  phase text not null default 'offer' check (phase in ('offer','active','paused','won','closed')),
  turn int not null default 0 check (turn between 0 and 2),
  board jsonb not null default '{}'::jsonb check (jsonb_typeof(board)='object' and octet_length(board::text)<4096),
  rev int not null default 1 check (rev>0),
  moves int not null default 0 check (moves>=0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (host<>guest)
);
create index if not exists play_first on warmth_play_private.games(host,seq desc);
create index if not exists play_second on warmth_play_private.games(guest,seq desc);
create index if not exists play_open on warmth_play_private.games(room,mode) where phase not in ('won','closed');
create table if not exists warmth_play_private.actions (
  game uuid not null references warmth_play_private.games(id) on delete cascade,
  rev int not null,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  nonce uuid not null,
  signature bytea not null,
  op text not null,
  slot int,
  choice int,
  phase text not null,
  turn int not null,
  moves int not null,
  board jsonb not null check (octet_length(board::text)<4096),
  at timestamptz not null default now(),
  primary key (pid,nonce),
  unique(game,rev)
);
alter table warmth_play_private.games enable row level security;
alter table warmth_play_private.actions enable row level security;
revoke all on all tables in schema warmth_play_private from public,anon,authenticated;
revoke all on all sequences in schema warmth_play_private from public,anon,authenticated;

-- A deleted and re-added friend must never regain an earlier game. Recheck
-- the two invite grants, current memberships and visibility of the exact
-- activity. A recalled or cleared invitation can no longer open the game.
create or replace function warmth_play_private.allowed(g warmth_play_private.games,who uuid)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(who in(g.host,g.guest) and not public.warmth_link__is_blocked(g.host,g.guest)
    and exists (select from public.warmth_link_rooms r
      join public.warmth_link_friends f on f.user_id=g.host and f.friend_id=g.guest
      join public.warmth_link_friends b on b.user_id=g.guest and b.friend_id=g.host
      join public.warmth_link_messages m on m.room_id=r.id and m.id=g.invite
      join public.warmth_link_members a on a.room_id=r.id and a.user_id=g.host
      join public.warmth_link_members z on z.room_id=r.id and z.user_id=g.guest
      where r.id=g.room and r.kind='direct' and r.a_id=least(g.host,g.guest) and r.b_id=greatest(g.host,g.guest)
        and f.messages_on and f.invites_on and b.messages_on and b.invites_on
        and f.created_at=g.first_friends and b.created_at=g.second_friends
        and m.kind='activity' and m.sender_id=g.host and m.recalled_at is null
        and m.id>a.cleared_before_id and m.id>z.cleared_before_id
        and m.meta->>'type'='play' and m.meta->>'activity'=g.id::text),false)
$$;

create or replace function warmth_play_private.phase(g warmth_play_private.games)
returns text language sql stable set search_path = '' as $$
  select case when g.phase='offer' and g.created_at+interval '24 hours'<=now() then 'expired'
              when g.phase in ('active','paused') and g.updated_at+interval '30 days'<=now() then 'expired'
              else g.phase end
$$;

create or replace function warmth_play_private.clock_ms()
returns bigint language sql volatile set search_path = '' as $$
  select floor(extract(epoch from clock_timestamp())*1000)::bigint
$$;

-- The canal is a four-by-four orthogonal graph (N 1, E 2, S 4, W 8).
-- Validate both openings of every edge. UNION, rather than UNION ALL,
-- bounds the search to 16 cells even when players form a loop.
create or replace function warmth_play_private.wet(pipes jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with recursive water(i) as (
    select 0 where ((pipes->>0)::integer & 8)<>0
    union
    select w.i+edge.delta from water w cross join (values(-4,1,4),(1,2,8),(4,4,1),(-1,8,2)) edge(delta,outlet,inlet)
      where w.i+edge.delta between 0 and 15 and (abs(edge.delta)=4 or (w.i+edge.delta)/4=w.i/4)
        and ((pipes->>w.i)::integer & edge.outlet)<>0 and ((pipes->>(w.i+edge.delta))::integer & edge.inlet)<>0
  ) select coalesce(jsonb_agg(i order by i),'[]'::jsonb) from water
$$;

create or replace function warmth_play_private.spin(mask int,delta int)
returns int language sql immutable set search_path = '' as $$
  select ((mask << ((delta+4)%4)) | (mask >> (4-((delta+4)%4)))) & 15
$$;

create or replace function warmth_play_private.opening(mode text,layout int,seed uuid)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare goal jsonb; cells jsonb; stem jsonb; recipes jsonb; jobs jsonb:='[]'; flowers jsonb;
  i int; mask int; salt bytea:=uuid_send(seed);
begin
  if mode='farm' then
    -- Three crop types, and two rows of beds. 1..3 are seeds, 4..6
    -- are watered crops. A column can be watered in a single turn.
    goal:='[[2,2,2],[1,4,2],[3,1,4]]'::jsonb->layout;
    return jsonb_build_object('cells','[1,0,5,0,3,0]'::jsonb,'goal',goal,'basket','[0,0,0]'::jsonb);
  elsif mode='bake' then
    -- Each order has two ingredients. The prep and oven assignments
    -- alternate. Independent station edits are allowed to commute.
    recipes:='[[[1,3],[2,4],[3,4]],[[2,3],[4,1],[1,2]],[[4,3],[2,1],[4,2]]]'::jsonb->layout;
    for i in 0..2 loop
      jobs:=jobs||jsonb_build_array(jsonb_build_object('recipe',recipes->i,'prep',1+(i%2),'stage',0,'due',0));
    end loop;
    return jsonb_build_object('tickets',jobs);
  elsif mode='canal' then
    -- Each layout is constructed from a solved path and one branch.
    -- Only rotated pipes are projected, never a hidden answer key.
    stem:='[[10,10,10,12,6,10,10,9,7,10,10,12,3,10,8,3],[12,6,14,12,5,5,5,5,5,5,5,1,3,9,3,10],[10,12,6,12,6,9,5,5,5,6,13,5,3,9,1,3]]'::jsonb->layout;
    flowers:='[[3,4,14],[1,11,12],[3,12,14]]'::jsonb->layout;
    cells:='[]';
    for i in 0..15 loop
      mask:=warmth_play_private.spin((stem->>i)::int,get_byte(salt,i)%4);
      if i=0 then
        while (mask & 8)<>0 loop mask:=warmth_play_private.spin(mask,1); end loop;
      end if;
      cells:=cells||jsonb_build_array(mask);
    end loop;
    return jsonb_build_object('pipes',cells,'flowers',flowers,'wet',warmth_play_private.wet(cells));
  end if;
  raise exception 'LINK_PLAY_INPUT: 請選擇支援的遊戲';
end $$;

-- All mutations are pure transformations of a locked server projection.
-- No caller-provided turn, score, clock, board or completion flag is used.
create or replace function warmth_play_private.step(
  g warmth_play_private.games, seat int, op text, slot int, choice int, instant bigint
) returns warmth_play_private.games language plpgsql immutable set search_path = '' as $$
declare b jsonb:=g.board; value int; other int; crop int; stock int; n int;
  order_row jsonb; stage int; chef int; water jsonb; win boolean:=false;
begin
  if g.phase<>'active' or (g.turn<>0 and seat<>g.turn) then
    raise exception 'LINK_PLAY_TURN: 請等隊友完成這一步';
  end if;
  if op is null or slot is null or slot<0 then raise exception 'LINK_PLAY_INPUT: 請選擇操作位置'; end if;
  if g.mode='farm' then
    if slot>5 then raise exception 'LINK_PLAY_INPUT: 田地編號有誤'; end if;
    value:=(b->'cells'->>slot)::int;
    if op='sow' and value=0 and choice between 1 and 3 then
      select count(*) into n from jsonb_array_elements_text(b->'cells') t where t::int in (choice,choice+3);
      if n+(b->'basket'->>(choice-1))::int >= (b->'goal'->>(choice-1))::int then
        raise exception 'LINK_PLAY_FULL: 這種作物已經種夠了';
      end if;
      b:=jsonb_set(b,array['cells',slot::text],to_jsonb(choice));
    elsif op='water' and value between 1 and 3 and choice is null then
      b:=jsonb_set(b,array['cells',slot::text],to_jsonb(value+3));
      other:=(slot+3)%6;
      crop:=(b->'cells'->>other)::int;
      if crop between 1 and 3 then b:=jsonb_set(b,array['cells',other::text],to_jsonb(crop+3)); end if;
    elsif op='pick' and value between 4 and 6 and choice is null then
      crop:=value-4;
      stock:=(b->'basket'->>crop)::int;
      b:=jsonb_set(b,array['basket',crop::text],to_jsonb(stock+1));
      b:=jsonb_set(b,array['cells',slot::text],'0'::jsonb);
      win:=b->'basket'=b->'goal';
    else raise exception 'LINK_PLAY_INPUT: 請核對田地狀態'; end if;
  elsif g.mode='bake' then
    if slot>2 then raise exception 'LINK_PLAY_INPUT: 食譜編號有誤'; end if;
    order_row:=b->'tickets'->slot;
    stage:=(order_row->>'stage')::int;
    chef:=(order_row->>'prep')::int;
    if (stage<2 and seat<>chef) or (stage>=2 and seat=chef) then
      raise exception 'LINK_PLAY_TURN: 這是隊友的工作站';
    end if;
    if op='add' and stage in (0,1) then
      if choice is distinct from (order_row->'recipe'->>stage)::int then
        raise exception 'LINK_PLAY_RECIPE: 請按照食譜順序加入材料';
      end if;
    elsif op='bake' and stage=2 and choice is null then
      order_row:=jsonb_set(order_row,'{due}',to_jsonb(instant+4500));
    elsif op='serve' and stage=3 and choice is null then
      if instant<(order_row->>'due')::bigint then raise exception 'LINK_PLAY_WAIT: 還沒到出爐時間'; end if;
      order_row:=jsonb_set(order_row,'{due}','0'::jsonb);
    else raise exception 'LINK_PLAY_INPUT: 請核對食譜進度'; end if;
    order_row:=jsonb_set(order_row,'{stage}',to_jsonb(stage+1));
    b:=jsonb_set(b,array['tickets',slot::text],order_row);
    win:=not exists(select from jsonb_array_elements(b->'tickets') t where (t->>'stage')::int<>4);
  elsif g.mode='canal' then
    if slot>15 or op<>'turn' or choice is null or choice not in (1,-1) then
      raise exception 'LINK_PLAY_INPUT: 請選擇水道和旋轉方向';
    end if;
    value:=warmth_play_private.spin((b->'pipes'->>slot)::int,choice);
    b:=jsonb_set(b,array['pipes',slot::text],to_jsonb(value));
    water:=warmth_play_private.wet(b->'pipes');
    b:=jsonb_set(b,'{wet}',water);
    win:=water @> (b->'flowers') and water @> '[15]'::jsonb and ((b->'pipes'->>15)::int & 2)<>0;
  else raise exception 'LINK_PLAY_INPUT: 未知遊戲'; end if;
  g.moves:=g.moves+1;
  g.board:=b;
  if win then g.phase:='won';g.turn:=0;
  elsif g.turn<>0 then g.turn:=3-seat; end if;
  return g;
end $$;

-- A receipt contains only the game and applied revision. Replaying a nonce
-- still requires current access. Never echo participant identifiers or input.
create or replace function warmth_play_private.receipt(who uuid,token uuid,sig bytea)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare a warmth_play_private.actions; g warmth_play_private.games;
begin
  if token is null then raise exception 'LINK_PLAY_INPUT: 這一步缺少識別碼'; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text||':play:'||token::text,0));
  select * into a from warmth_play_private.actions where pid=who and nonce=token;
  if not found then return null; end if;
  select * into g from warmth_play_private.games where id=a.game;
  if not found or not warmth_play_private.allowed(g,who) then raise exception 'LINK_PLAY_ACCESS: 已無法使用這個房間'; end if;
  if a.signature<>sig then raise exception 'LINK_PLAY_REUSE: 操作編號已用於其他內容'; end if;
  return jsonb_build_object('game',a.game,'rev',a.rev,'duplicate',true);
end $$;

create or replace function warmth_play_private.commit_action(g warmth_play_private.games,who uuid,token uuid,sig bytea,kind text,loc int,variant int)
returns jsonb language plpgsql volatile set search_path = '' as $$
begin
  insert into warmth_play_private.actions(game,rev,pid,nonce,signature,op,slot,choice,phase,turn,moves,board)
    values (g.id,g.rev,who,token,sig,kind,loc,variant,g.phase,g.turn,g.moves,g.board);
  perform public.warmth_link__wake(array[g.host,g.guest],case when kind='offer' then 'room' else 'play' end);
  return jsonb_build_object('game',g.id,'rev',g.rev,'duplicate',false);
end $$;

create or replace function warmth_play_private.cover(g warmth_play_private.games,who uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('game',g.id,'mode',g.mode,'layout',g.layout,'phase',warmth_play_private.phase(g),
    'turn',g.turn,'me',case when g.host=who then 1 else 2 end,'rev',g.rev,'moves',g.moves,
    'created',g.created_at,'updated',g.updated_at,'expires',case when g.phase='offer' then g.created_at+interval '24 hours'
      when g.phase in ('active','paused') then g.updated_at+interval '30 days' end,
    'peer',coalesce(nullif(f.remark,''),p.nickname))
    from public.warmth_link_profiles p join public.warmth_link_friends f on f.user_id=who and f.friend_id=p.id
    where p.id=case when who=g.host then g.guest else g.host end
$$;

create or replace function public.warmth_link_play_list(p_filter text default 'open',p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); items jsonb; cursor_id bigint;
begin
  if p_filter is null or p_filter not in ('open','won','closed') then raise exception 'LINK_PLAY_INPUT: 未知列表'; end if;
  with catalog as materialized (
    select g.seq,warmth_play_private.cover(g,who) entry from warmth_play_private.games g
    where who in(g.host,g.guest) and (p_before is null or g.seq<p_before)
      and case p_filter when 'open' then warmth_play_private.phase(g) in ('offer','paused','active')
        when 'won' then g.phase='won' else warmth_play_private.phase(g) in ('closed','expired') end
      and warmth_play_private.allowed(g,who)
    order by g.seq desc limit 21
  ) select coalesce(jsonb_agg(entry order by seq desc),'[]'::jsonb),
      case when count(*)>20 then (array_agg(seq order by seq desc))[20] end
    into items,cursor_id from catalog;
  return jsonb_build_object('games',items-20,'before',cursor_id::text,'v',1);
end $$;

create or replace function public.warmth_link_play_state(p_game uuid,p_known int default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_play_private.games; result jsonb; phase text; journal jsonb;
begin
  select * into g from warmth_play_private.games where id=p_game;
  if not found or not warmth_play_private.allowed(g,who) then raise exception 'LINK_PLAY_ACCESS: 已無法使用這個房間'; end if;
  phase:=warmth_play_private.phase(g);
  result:=warmth_play_private.cover(g,who)||jsonb_build_object('v',1,'ms',warmth_play_private.clock_ms());
  if phase in ('closed','expired','offer') then return result; end if;
  if p_known=g.rev then return result||'{"same":true}'::jsonb; end if;
  select jsonb_agg(item order by rev) into journal from (
    select a.rev,jsonb_strip_nulls(jsonb_build_object(
      'rev',a.rev,'who',case when a.pid=g.host then 1 else 2 end,'op',a.op,'slot',a.slot,'choice',a.choice
    )) item from warmth_play_private.actions a where a.game=g.id order by a.rev desc limit 8
  ) x;
  return result||jsonb_build_object('board',g.board,'log',journal);
end $$;

create or replace function public.warmth_link_play_history(p_game uuid,p_before int default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_play_private.games; items jsonb;
begin
  select * into g from warmth_play_private.games where id=p_game and phase='won';
  if not found or not warmth_play_private.allowed(g,who) then raise exception 'LINK_PLAY_ACCESS: 已無法使用這個房間'; end if;
  select coalesce(jsonb_agg(item order by rev desc),'[]'::jsonb) into items from (
    select a.rev,jsonb_strip_nulls(jsonb_build_object(
      'rev',a.rev,'who',case when a.pid=g.host then 1 else 2 end,'op',a.op,'moves',a.moves,
      'slot',a.slot,'choice',a.choice,'at',a.at,'board',a.board,'turn',a.turn
    )) item from warmth_play_private.actions a where a.game=g.id and a.rev>1 and (p_before is null or a.rev<p_before)
    order by a.rev desc limit 33
  ) x;
  return jsonb_build_object('items',items-32,'before',case when jsonb_array_length(items)>32 then (items->31->>'rev')::int end);
end $$;

-- Compact projection of the caller's address book and outgoing settings.
-- No avatars, private peer flags, chat IDs or other profile fields needed.
create or replace function public.warmth_link_play_peers()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); people jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.nickname,'remark',f.remark)
    order by coalesce(nullif(f.remark,''),p.nickname),p.id),'[]'::jsonb) into people
    from public.warmth_link_friends f join public.warmth_link_profiles p on p.id=f.friend_id
    where f.user_id=who and f.invites_on and f.messages_on;
  return jsonb_build_object('v',1,'people',people);
end $$;

-- A browser can retain just a random nonce across an interrupted reply.
-- This read never re-sends a command, even when an untrusted tab writes it.
create or replace function public.warmth_link_play_lookup(p_nonce uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); applied jsonb;
begin
  select jsonb_build_object('received',true,'game',a.game,'rev',a.rev) into applied
    from warmth_play_private.actions a join warmth_play_private.games g on g.id=a.game
    where a.pid=who and a.nonce=p_nonce and warmth_play_private.allowed(g,who);
  return coalesce(applied,'{"received":false}'::jsonb);
end $$;

-- Sending an invitation is always a separate, explicitly confirmed action.
-- It is the only game call that can write a message, with a fixed title.
create or replace function public.warmth_link_play_offer(
  p_me uuid,p_friend uuid,p_mode text,p_layout int,p_nonce uuid,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_play_private.games; rid uuid; title text;
  new_id uuid:=gen_random_uuid(); m public.warmth_link_messages; a timestamptz; b timestamptz;
  sig bytea:=sha256(convert_to(jsonb_build_array('offer',p_friend,p_mode,p_layout)::text,'UTF8')); prev jsonb;
begin
  if who is distinct from p_me or p_confirm is not true then raise exception 'LINK_PLAY_CONFIRM: 請重新核對邀請對象'; end if;
  if p_friend is null or p_friend=who or p_mode is null or p_mode not in ('farm','bake','canal')
    or p_layout is null or p_layout not between 0 and 2 then raise exception 'LINK_PLAY_INPUT: 邀請資料有誤'; end if;
  prev:=warmth_play_private.receipt(who,p_nonce,sig);
  if prev is not null then return prev; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text,1));
  if not public.warmth_link__is_friend(who,p_friend) or public.warmth_link__is_blocked(who,p_friend) then
    raise exception 'LINK_PLAY_ACCESS: 請核對雙方的好友與邀請設定';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('play:'||least(who,p_friend)::text||greatest(who,p_friend)::text,0));
  rid:=public.warmth_link__direct_room(who,p_friend);
  perform 1 from public.warmth_link_rooms where id=rid for update;
  if public.warmth_link__peer(rid,who) is distinct from p_friend then raise exception 'LINK_PLAY_ACCESS: 請核對好友與邀請設定'; end if;
  select created_at into a from public.warmth_link_friends where user_id=who and friend_id=p_friend;
  select created_at into b from public.warmth_link_friends where user_id=p_friend and friend_id=who;
  if exists(select from warmth_play_private.games x where x.room=rid and x.mode=p_mode and x.phase not in ('won','closed')
    and warmth_play_private.phase(x)<>'expired' and warmth_play_private.allowed(x,who)) then
    raise exception 'LINK_PLAY_OPEN: 這位好友已有同款遊戲進行中';
  end if;
  perform public.warmth_link__hit(who,'invite',6,interval '1 minute','邀請過於頻繁');
  perform public.warmth_link__hit(who,'play_day',30,interval '1 day','今天的遊戲邀請已達上限');
  title:='WARMTH PLAY · '||case p_mode when 'farm' then '晴田小舖' when 'bake' then '月台烘焙屋' else '引水花園' end;
  m:=public.warmth_link__post(rid,who,'activity',title,
    jsonb_build_object('activity',new_id,'type','play','mode',p_mode,'layout',p_layout),
    'play-'||p_nonce::text,title);
  insert into warmth_play_private.games(id,room,invite,host,guest,first_friends,second_friends,mode,layout)
    values(new_id,rid,m.id,who,p_friend,a,b,p_mode,p_layout) returning * into g;
  if not warmth_play_private.allowed(g,who) then raise exception 'LINK_PLAY_ACCESS: 請核對雙方的好友與邀請設定'; end if;
  return warmth_play_private.commit_action(g,who,p_nonce,sig,'offer',null,null);
end $$;

create or replace function public.warmth_link_play_act(
  p_game uuid,p_rev int,p_nonce uuid,p_op text,p_slot int default null,p_choice int default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_play_private.games; seat int; sig bytea; prev jsonb;
begin
  if p_game is null or p_rev is null or p_rev<1 or p_op is null
     or p_op not in ('accept','close','pause','resume','sow','water','pick','add','bake','serve','turn')
     or p_op in ('accept','close','pause','resume') and (p_slot is not null or p_choice is not null)
     or p_slot not between 0 and 15 or p_choice not between -1 and 4 then
    raise exception 'LINK_PLAY_INPUT: 請核對操作參數';
  end if;
  sig:=sha256(convert_to(jsonb_build_array('act',p_game,p_rev,p_op,p_slot,p_choice)::text,'UTF8'));
  prev:=warmth_play_private.receipt(who,p_nonce,sig);
  if prev is not null then return prev; end if;
  select * into g from warmth_play_private.games where id=p_game and who in (host,guest) for update;
  if not found or not warmth_play_private.allowed(g,who) then raise exception 'LINK_PLAY_ACCESS: 已無法使用這個房間'; end if;
  if warmth_play_private.phase(g) in ('won','closed','expired') then raise exception 'LINK_PLAY_DONE: 對局已結束'; end if;
  if g.rev<>p_rev then
    -- Only independent baking trays can merge. A second press on the same
    -- tray, a phase change or an invented version always needs fresh input.
    if not (g.mode='bake' and g.phase='active' and p_op in ('add','bake','serve') and p_slot is not null
      and p_rev between 2 and g.rev-1 and not exists(
        select from warmth_play_private.actions a where a.game=g.id and a.rev>p_rev and (a.slot is null or a.slot=p_slot)
      )) then raise exception 'LINK_PLAY_STALE: 進度已更新，請核對後再行動'; end if;
  end if;
  seat:=case when who=g.host then 1 else 2 end;
  if g.rev>=480 and p_op<>'close' then raise exception 'LINK_PLAY_LIMIT: 這場已達步數上限，請結束後再開一場'; end if;
  if p_op='close' then
    g.phase:='closed';g.turn:=0;g.board:='{}';
  elsif p_op='accept' and seat=2 and g.phase='offer' then
    g.phase:='active';
    g.turn:=case when g.mode='bake' then 0 else 1 end;
    g.board:=warmth_play_private.opening(g.mode,g.layout,g.id);
  elsif p_op='pause' and g.phase='active' then
    g.phase:='paused';
  elsif p_op='resume' and g.phase='paused' then
    g.phase:='active';
  elsif p_op in ('accept','pause','resume') or g.phase<>'active' then
    raise exception 'LINK_PLAY_TURN: 目前不能進行這個操作';
  else
    g:=warmth_play_private.step(g,seat,p_op,p_slot,p_choice,warmth_play_private.clock_ms());
  end if;
  if p_op<>'close' then perform public.warmth_link__hit(who,'play_move',90,interval '1 minute','動作太頻繁，請稍後再試'); end if;
  update warmth_play_private.games set board=g.board,phase=g.phase,moves=g.moves,turn=g.turn,rev=g.rev+1,updated_at=clock_timestamp()
    where id=g.id returning * into g;
  if not warmth_play_private.allowed(g,who) then raise exception 'LINK_PLAY_ACCESS: 已無法使用這個房間'; end if;
  return warmth_play_private.commit_action(g,who,p_nonce,sig,p_op,p_slot,p_choice);
end $$;

revoke all on all functions in schema warmth_play_private from public,anon,authenticated;
revoke all on function public.warmth_link_play_offer(uuid,uuid,text,int,uuid,boolean),
  public.warmth_link_play_act(uuid,int,uuid,text,int,int),
  public.warmth_link_play_list(text,bigint), public.warmth_link_play_state(uuid,int),
  public.warmth_link_play_peers(), public.warmth_link_play_lookup(uuid),
  public.warmth_link_play_history(uuid,int) from public,anon,authenticated;
grant execute on function public.warmth_link_play_offer(uuid,uuid,text,int,uuid,boolean),
  public.warmth_link_play_act(uuid,int,uuid,text,int,int),
  public.warmth_link_play_list(text,bigint), public.warmth_link_play_state(uuid,int),
  public.warmth_link_play_peers(), public.warmth_link_play_lookup(uuid),
  public.warmth_link_play_history(uuid,int) to authenticated;
notify pgrst,'reload schema';
commit;

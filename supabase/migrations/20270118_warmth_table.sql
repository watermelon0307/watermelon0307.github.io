-- WARMTH TABLE • persistent cooperative story campaigns. No wallet, stakes,
-- rewards or device capabilities. Requires warmth_link and warmth_friends.
-- Tables and helpers are outside the API schema. Every RPC resolves the
-- current WARMTH Link card from auth.uid(). Repeatable, additive migration.
create schema if not exists warmth_table_private;
revoke all on schema warmth_table_private from public, anon, authenticated, service_role;

create table if not exists warmth_table_private.games (
  id uuid primary key default gen_random_uuid(),
  gm uuid not null references public.warmth_link_profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 56),
  rules text not null check (rules in ('warmth','beacon')),
  story jsonb not null,
  rev bigint not null default 1,
  phase text not null default 'lobby' check (phase in ('lobby','active','paused','finished')),
  scene text not null,
  round_no int not null default 0 check (round_no>=0),
  turn_no int,
  chapter int not null default 0,
  revealed text[] not null default '{}',
  spent text[] not null default '{}',
  lost text[] not null default '{}',
  ending text,
  board jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists table_games_gm on warmth_table_private.games(gm,updated_at desc);

create table if not exists warmth_table_private.people (
  game uuid references warmth_table_private.games on delete cascade,
  pid uuid references public.warmth_link_profiles(id) on delete cascade,
  status text not null check (status in ('invited','joined','left','removed')),
  model_ok boolean not null default false,
  changed_at timestamptz not null default now(),
  primary key(game,pid)
);
create index if not exists table_people_pid on warmth_table_private.people(pid,status,game);

create table if not exists warmth_table_private.pawns (
  game uuid not null,
  seat integer not null check (seat between 1 and 8),
  owner uuid not null,
  ai boolean not null default false,
  name text not null check(char_length(name) between 1 and 24),
  career text not null default '',
  attrs jsonb not null,
  hp integer not null check (hp between 0 and 10),
  mind integer not null check (mind between 0 and 10),
  x integer not null check (x between 0 and 11),
  y integer not null check (y between 0 and 7),
  primary key(game,seat), unique(game,x,y),
  foreign key(game,owner) references warmth_table_private.people(game,pid) on delete cascade
);
create unique index if not exists table_pawns_unique on warmth_table_private.pawns(game,lower(name));
create unique index if not exists table_pawns_person on warmth_table_private.pawns(game,owner) where not ai;

-- One public log entry per committed revision. The original request, private
-- GM notes, character prompts and RTC data never go into this table.
create table if not exists warmth_table_private.ledger (
  game uuid references warmth_table_private.games on delete cascade,
  rev bigint not null,
  actor uuid references public.warmth_link_profiles(id) on delete set null,
  op text not null,
  entry jsonb not null,
  model_ok boolean not null default false,
  created_at timestamptz not null default now(),
  primary key(game,rev)
);
create table if not exists warmth_table_private.receipts (
  pid uuid references public.warmth_link_profiles(id) on delete cascade,
  nonce uuid,
  game uuid not null references warmth_table_private.games on delete cascade,
  digest bytea not null,
  rev bigint not null,
  primary key(pid,nonce)
);
create index if not exists table_receipt_game on warmth_table_private.receipts(game);

-- Snapshots are for reviewing a scene, not rewinding a shared ledger.
create table if not exists warmth_table_private.saves (
  game uuid references warmth_table_private.games on delete cascade,
  rev bigint,
  caption text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key(game,rev)
);
create table if not exists warmth_table_private.notes (
  game uuid not null, pid uuid not null, body text not null default '',
  rev bigint not null default 1, updated_at timestamptz not null default now(),
  primary key(game,pid),
  foreign key(game,pid) references warmth_table_private.people(game,pid) on delete cascade
);
create table if not exists warmth_table_private.reports (
  id bigint generated always as identity primary key,
  game uuid not null, rev bigint not null,
  reporter uuid references public.warmth_link_profiles(id) on delete set null,
  reason text not null,
  created_at timestamptz not null default now(),
  unique(game,rev,reporter),
  foreign key(game,rev) references warmth_table_private.ledger on delete cascade
);
alter table warmth_table_private.games enable row level security;
alter table warmth_table_private.people enable row level security;
alter table warmth_table_private.pawns enable row level security;
alter table warmth_table_private.ledger enable row level security;
alter table warmth_table_private.receipts enable row level security;
alter table warmth_table_private.saves enable row level security;
alter table warmth_table_private.notes enable row level security;
alter table warmth_table_private.reports enable row level security;

-- Typed fields only. Never coerce an object (which could contain private
-- narrative data) to a public-facing string.
create or replace function warmth_table_private.txt(v jsonb, lim int, required boolean default false)
returns text language plpgsql immutable set search_path = '' as $$
declare t text;
begin
  if v is null or jsonb_typeof(v)='null' then t:='';
  elsif jsonb_typeof(v)='string' then t:=btrim(regexp_replace(v#>>'{}','[[:cntrl:]]',' ','g'));
  else raise exception 'LINK_TABLE_INPUT: 欄位必須是文字'; end if;
  if (required and t='') or char_length(t)>lim then raise exception 'LINK_TABLE_INPUT: 請檢查必填文字與長度'; end if;
  perform public.warmth_link__safe(t);
  return t;
end $$;

create or replace function warmth_table_private.num(o jsonb,k text,lo int,hi int)
returns integer language plpgsql immutable set search_path = '' as $$
declare n integer:=public.warmth_link__int(o,k,lo,hi);
begin
  if n is null then raise exception 'LINK_TABLE_INPUT: 數值不符合規則'; end if;
  return n;
end $$;

create or replace function warmth_table_private.list(o jsonb,k text,n int,lo int default 0)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare a jsonb:=coalesce(o->k,'[]'::jsonb);
begin
  if jsonb_typeof(a)<>'array' or jsonb_array_length(a) not between lo and n then
    raise exception 'LINK_TABLE_STORY: 模組清單長度或格式有誤';
  end if;
  return a;
end $$;

create or replace function warmth_table_private.ident(o jsonb)
returns text language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(o->'id') is distinct from 'string' or o->>'id' !~ '^[a-zA-Z0-9_.-]{1,40}$' then
    raise exception 'LINK_TABLE_STORY: 模組識別碼無效';
  end if;
  return o->>'id';
end $$;

create or replace function warmth_table_private.ids(items jsonb)
returns text[] language plpgsql immutable set search_path = '' as $$
declare rec jsonb; k text; ids text[]:='{}';
begin
  for rec in select value from jsonb_array_elements(items) loop
    k:=warmth_table_private.ident(rec);
    if k=any(ids) then raise exception 'LINK_TABLE_STORY: 模組識別碼重複'; end if;
    ids:=array_append(ids,k);
  end loop;
  return ids;
end $$;

create or replace function warmth_table_private.refs(o jsonb,k text,n int,ids text[])
returns text[] language plpgsql immutable set search_path = '' as $$
declare v jsonb; a text[]:='{}';
begin
  for v in select value from jsonb_array_elements(warmth_table_private.list(o,k,n)) loop
    if jsonb_typeof(v)<>'string' or not (v#>>'{}'=any(ids)) then raise exception 'LINK_TABLE_STORY: 模組指向不存在的項目'; end if;
    a:=array_append(a,v#>>'{}');
  end loop;
  return a;
end $$;

-- Match public and private fields of os/trpg-modules.js. Story data is inert:
-- no SQL expressions, URLs, callbacks, scripts or model instructions executed.
create or replace function warmth_table_private.validate_story(m jsonb)
returns text language plpgsql immutable set search_path = '' as $$
declare
  scenes text[]; clues text[]; people text[]; endings text[];
  s jsonb; p jsonb; v jsonb; k text; kind text; b jsonb; ids text[];
  reachable text[]; done boolean:=false;
begin
  if jsonb_typeof(m) is distinct from 'object' or octet_length(m::text)>196608 or
     coalesce(m->>'rating','全年齡') not in ('全年齡','普遍級','G','General','All ages') then
    raise exception 'LINK_TABLE_STORY: 僅接受全年齡 JSON 模組，最大 192 KiB';
  end if;
  perform public.warmth_link__safe(m::text);
  perform warmth_table_private.txt(m->'title',80,true), warmth_table_private.txt(m->'truth',3000),
          warmth_table_private.txt(m->'hook',1500), warmth_table_private.txt(m->'blurb',600);
  scenes:=warmth_table_private.ids(warmth_table_private.list(m,'scenes',24,1));
  clues:=warmth_table_private.ids(warmth_table_private.list(m,'clues',40));
  people:=warmth_table_private.ids(warmth_table_private.list(m,'npcs',16));
  endings:=warmth_table_private.ids(warmth_table_private.list(m,'endings',8,1));
  for v in select value from jsonb_array_elements(m->'npcs') loop
    perform warmth_table_private.txt(v->'name',30,true), warmth_table_private.txt(v->'role',60),
            warmth_table_private.txt(v->'look',300), warmth_table_private.txt(v->'secret',600);
  end loop;
  for v in select value from jsonb_array_elements(m->'clues') loop
    perform warmth_table_private.txt(v->'name',40,true), warmth_table_private.txt(v->'text',500,true);
  end loop;
  for v in select value from jsonb_array_elements(m->'endings') loop
    perform warmth_table_private.txt(v->'name',60,true), warmth_table_private.txt(v->'text',2000,true);
  end loop;
  for s in select value from jsonb_array_elements(m->'scenes') loop
    perform warmth_table_private.txt(s->'name',60,true), warmth_table_private.txt(s->'read',2000),
            warmth_table_private.txt(s->'gm',2000), warmth_table_private.refs(s,'npcs',16,people);
    ids:=warmth_table_private.refs(s,'lose',8,scenes);
    if scenes[1]=any(ids) or s->>'id'=any(ids) then raise exception 'LINK_TABLE_STORY: 場景關閉條件無效'; end if;
    perform warmth_table_private.ids(warmth_table_private.list(s,'spots',12));
    for p in select value from jsonb_array_elements(s->'spots') loop
      perform warmth_table_private.txt(p->'label',80,true), warmth_table_private.txt(p->'text',800);
      if p ? 'clue' and not coalesce((p->>'clue')=any(clues),false) then raise exception 'LINK_TABLE_STORY: 線索不存在'; end if;
      if p ? 'at' then
        if jsonb_typeof(p->'at')<>'array' or jsonb_array_length(p->'at')<>2 then raise exception 'LINK_TABLE_STORY: 地圖座標格式錯誤'; end if;
        perform warmth_table_private.num(jsonb_build_object('x',p#>'{at,0}'),'x',0,1000),
                warmth_table_private.num(jsonb_build_object('y',p#>'{at,1}'),'y',0,600);
      end if;
      if p ? 'check' then
        if coalesce(p#>>'{check,attr}','') not in ('heart','wit','body','grace') then raise exception 'LINK_TABLE_STORY: 檢定屬性無效'; end if;
        perform warmth_table_private.txt(p#>'{check,why}',120);
        foreach k in array array['full','cost','miss'] loop
          b:=p->'check'->k;
          if jsonb_typeof(b) is distinct from 'object' then raise exception 'LINK_TABLE_STORY: 缺少檢定結果'; end if;
          perform warmth_table_private.txt(b->'text',800);
          if b ? 'clue' and not coalesce((b->>'clue')=any(clues),false) then raise exception 'LINK_TABLE_STORY: 線索不存在'; end if;
          if b ? 'hp' then perform warmth_table_private.num(b,'hp',-5,5); end if;
          if b ? 'mind' then perform warmth_table_private.num(b,'mind',-5,5); end if;
        end loop;
      else
        perform warmth_table_private.txt(p->'text',800,true);
      end if;
    end loop;
    foreach kind in array array['exits','finale'] loop
      for v in select value from jsonb_array_elements(warmth_table_private.list(s,kind,8)) loop
        perform warmth_table_private.txt(v->'label',80,true), warmth_table_private.refs(v,'need',8,clues);
        if kind='exits' and not coalesce(v->>'to'=any(scenes),false)
           or kind='finale' and not coalesce(v->>'ending'=any(endings),false) then
          raise exception 'LINK_TABLE_STORY: 場景或結局連線無效';
        end if;
      end loop;
    end loop;
  end loop;
  with recursive walk(id) as (
    select scenes[1]
    union
    select dest->>'to' from walk join lateral jsonb_array_elements(m->'scenes') node on node->>'id'=walk.id
      cross join lateral jsonb_array_elements(node->'exits') dest
  )
  select array_agg(id),bool_or(jsonb_array_length(coalesce(node->'finale','[]'))>0)
    into reachable,done from walk join lateral jsonb_array_elements(m->'scenes') node on node->>'id'=walk.id;
  if not coalesce(done,false) then raise exception 'LINK_TABLE_STORY: 起點無法走到任何結局'; end if;
  return scenes[1];
end $$;

-- Resolve an original, non-monetary story check using only server dice and
-- the stored character. Separating classification also lets tests exhaust
-- every possible outcome without a client-controlled seed.
create or replace function warmth_table_private.judge(rules text, points int, a int, b int)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare n int; band text; crit boolean; miss boolean; dice jsonb; bonus int;
begin
  if points is null or points not between -1 and 2 or a is null then raise exception 'LINK_TABLE_RULE: 無效屬性'; end if;
  if rules='warmth' and a between 1 and 6 and b between 1 and 6 then
    dice:=jsonb_build_array(a,b); bonus:=points; n:=a+b+bonus;
    crit:=a=6 and b=6; miss:=a=1 and b=1;
    band:=case when crit then 'full' when miss then 'miss' when n>=10 then 'full' when n>=7 then 'cost' else 'miss' end;
  elsif rules='beacon' and a between 1 and 20 and b is null then
    dice:=jsonb_build_array(a); bonus:=points*2; n:=a+bonus;
    crit:=a=20; miss:=a=1;
    band:=case when crit then 'full' when miss then 'miss' when n>=15 then 'full' when n>=9 then 'cost' else 'miss' end;
  else raise exception 'LINK_TABLE_RULE: 無效規則'; end if;
  return jsonb_build_object('dice',dice,'bonus',bonus,'total',n,'band',band,'crit',crit,'fumble',miss);
end $$;

create or replace function warmth_table_private.roll(rules text, attrs jsonb, ability text)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare points int;
begin
  if ability is null or ability not in ('body','grace','wit','heart') then raise exception 'LINK_TABLE_RULE: 無效屬性'; end if;
  points:=warmth_table_private.num(attrs,ability,-1,2);
  return jsonb_build_object('attr',ability,'rules',rules) || warmth_table_private.judge(rules,points,
    1+floor(random()*case when rules='warmth' then 6 else 20 end)::int,
    case when rules='warmth' then 1+floor(random()*6)::int else null end);
end $$;

create or replace function warmth_table_private.card(v jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare attrs jsonb:='{}'; k text; n int; total int:=0; neg int:=0;
begin
  foreach k in array array['body','grace','wit','heart'] loop
    n:=warmth_table_private.num(v->'attrs',k,-1,2);
    total:=total+n;
    if n<0 then neg:=neg+1; end if;
    attrs:=attrs||jsonb_build_object(k,n);
  end loop;
  if neg>1 or total>3 then raise exception 'LINK_TABLE_RULE: 屬性總和最多 3 點，只能有一項為負值'; end if;
  return jsonb_build_object('name',warmth_table_private.txt(v->'name',24,true),
    'title',warmth_table_private.txt(v->'title',24),'attrs',attrs,
    'hp',6+2*(attrs->>'body')::int,'mind',6+2*(attrs->>'heart')::int);
end $$;

create or replace function warmth_table_private.ok_member(gid uuid,who uuid,gm uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists(select 1 from warmth_table_private.people p where p.game=gid and p.pid=who and p.status='joined')
    and (who=gm or (public.warmth_link__is_friend(who,gm) and public.warmth_link__is_friend(gm,who)))
    and not exists(select 1 from warmth_table_private.people p where p.game=gid and p.status='joined'
      and public.warmth_link__is_blocked(who,p.pid))
$$;

create or replace function warmth_table_private.require_member(gid uuid,who uuid,gm_only boolean default false)
returns warmth_table_private.games language plpgsql stable set search_path = '' as $$
declare g warmth_table_private.games;
begin
  select * into g from warmth_table_private.games where id=gid;
  if not found or (gm_only and who<>g.gm) or not warmth_table_private.ok_member(gid,who,g.gm)
    then raise exception 'LINK_TABLE_ACCESS: 無權讀取這場戰役或成員資格已變動'; end if;
  return g;
end $$;

-- Consent belongs to a specific campaign and active roster. In a mixed
-- group every member must agree; stale/blocked seats never count as consent.
create or replace function warmth_table_private.can_model(gid uuid,gm uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists(select 1 from warmth_table_private.people where game=gid and pid=gm and status='joined')
    and not exists(select 1 from warmth_table_private.people p where p.game=gid and p.status='joined'
      and (not p.model_ok or not warmth_table_private.ok_member(gid,p.pid,gm)))
$$;

create or replace function warmth_table_private.receipt(who uuid, req uuid, sig bytea)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare r warmth_table_private.receipts;
begin
  if req is null or sig is null then raise exception 'LINK_TABLE_INPUT: 缺少操作編號'; end if;
  perform pg_advisory_xact_lock(hashtextextended('table:'||who::text||':'||req::text,0));
  select * into r from warmth_table_private.receipts where pid=who and nonce=req;
  if not found then return null; end if;
  if r.digest<>sig then raise exception 'LINK_TABLE_REUSE: 這個編號已用於不同操作'; end if;
  -- Return only the acknowledged revision, even if the sender later left.
  return jsonb_build_object('game',r.game,'rev',r.rev,'duplicate',true);
end $$;

create or replace function warmth_table_private.commit_action(
  g warmth_table_private.games,who uuid,req uuid,sig bytea,act text,entry jsonb,can_share boolean default false)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare targets uuid[];
begin
  insert into warmth_table_private.receipts(pid,nonce,game,digest,rev) values(who,req,g.id,sig,g.rev);
  insert into warmth_table_private.ledger(game,rev,actor,op,entry,model_ok) values(g.id,g.rev,who,act,entry,can_share);
  select array_agg(pid order by pid) into targets from warmth_table_private.people
    where game=g.id and (status='joined' or pid=who or status='invited' and act in ('invite','finish','finale'));
  perform public.warmth_link__wake(targets,'table');
  return jsonb_build_object('game',g.id,'rev',g.rev,'duplicate',false);
end $$;

create or replace function warmth_table_private.node(g warmth_table_private.games)
returns jsonb language sql immutable set search_path = '' as $$
  select value from jsonb_array_elements(g.story->'scenes') where value->>'id'=g.scene limit 1
$$;

-- Explicit allowlist. The player's data, including the AI player and save
-- snapshot views, never contains unrevealed outcomes, edge targets, IDs,
-- raw NPC objects, GM notes, scenario truth or private journal text.
create or replace function warmth_table_private.stage(g warmth_table_private.games)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare s jsonb; data jsonb; spots jsonb:='[]'; exits jsonb:='[]'; finales jsonb:='[]';
        npcs jsonb:='[]'; visible jsonb:='[]'; item jsonb; i int; key text; label text; ending jsonb;
begin
  data:=jsonb_build_object('title',g.title,'rules',g.rules,'phase',g.phase,'rev',g.rev,'round',g.round_no,
    'chapter',g.chapter,'turn',g.turn_no,'module',g.story->>'title','hook',g.story->>'hook');
  if g.phase='lobby' then return data; end if;
  s:=warmth_table_private.node(g);
  i:=0;
  for item in select value from jsonb_array_elements(s->'spots') loop
    spots:=spots||jsonb_build_object('i',i,'label',item->>'label','at',item->'at','attr',item#>>'{check,attr}',
      'used',(g.scene||':'||i::text)=any(g.spent));
    i:=i+1;
  end loop;
  i:=0;
  for item in select value from jsonb_array_elements(s->'exits') loop
    if not ((item->>'to')=any(g.lost)) then
      exits:=exits||jsonb_build_object('i',i,'label',item->>'label',
        'ready',not exists(select from jsonb_array_elements_text(item->'need') v where not (v=any(g.revealed))));
    end if;
    i:=i+1;
  end loop;
  i:=0;
  for item in select value from jsonb_array_elements(s->'finale') loop
    finales:=finales||jsonb_build_object('i',i,'label',item->>'label',
      'ready',not exists(select from jsonb_array_elements_text(item->'need') v where not (v=any(g.revealed))));
    i:=i+1;
  end loop;
  for item in select value from jsonb_array_elements(g.story->'npcs') where s->'npcs' ? (value->>'id') loop
    npcs:=npcs||jsonb_build_object('name',item->>'name','role',item->>'role','look',item->>'look');
  end loop;
  foreach key in array g.revealed loop
    select value into item from jsonb_array_elements(g.story->'clues') where value->>'id'=key;
    if found then visible:=visible||jsonb_build_object('name',item->>'name','text',item->>'text'); end if;
  end loop;
  if g.ending is not null then
    select jsonb_build_object('name',value->>'name','text',value->>'text') into ending
      from jsonb_array_elements(g.story->'endings') where value->>'id'=g.ending;
  end if;
  return data||jsonb_build_object('scene',jsonb_build_object('name',s->>'name','read',s->>'read',
    'spots',spots,'npcs',npcs,'exits',exits,'finales',finales),
    'clues',visible,'board',g.board,'ending',ending);
end $$;

create or replace function warmth_table_private.cast_view(gid uuid,viewer uuid default null)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'seat',p.seat,'ai',p.ai,'name',p.name,'title',p.career,'attrs',p.attrs,
    'hp',p.hp,'mind',p.mind,'maxHp',6+2*(p.attrs->>'body')::int,'maxMind',6+2*(p.attrs->>'heart')::int,
    'x',p.x,'y',p.y) || case when viewer is not null then
      jsonb_build_object('mine',p.owner=viewer,'ownerName',u.nickname) else '{}'::jsonb end order by p.seat),'[]'::jsonb)
  from warmth_table_private.pawns p join public.warmth_link_profiles u on u.id=p.owner where p.game=gid
$$;

create or replace function warmth_table_private.journal(gid uuid,viewer uuid,before_rev bigint,amount int,for_model boolean default false)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('rev',e.rev,'op',e.op,'entry',e.entry) ||
    case when for_model then '{}'::jsonb else
      jsonb_build_object('at',e.created_at,'mine',e.actor=viewer,'by',public.warmth_link__name(e.actor)) end order by e.rev),'[]'::jsonb)
  from (select l.* from warmth_table_private.ledger l
    where l.game=gid and (before_rev is null or l.rev<before_rev)
      and not public.warmth_link__is_blocked(viewer,l.actor)
      and (not for_model or (l.model_ok and exists(select 1 from warmth_table_private.people p
        where p.game=gid and p.pid=l.actor and p.status='joined' and p.model_ok)))
    order by l.rev desc limit amount) e
$$;

create or replace function public.warmth_link_table_lobby(p_before uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); result jsonb; cursor_at timestamptz;
begin
  if p_before is not null then
    select g.updated_at into cursor_at from warmth_table_private.games g join warmth_table_private.people p on p.game=g.id
      where g.id=p_before and p.pid=who and p.status in ('joined','invited');
    if not found then raise exception 'LINK_TABLE_STALE: 請重新開啟戰役清單'; end if;
  end if;
  select coalesce(jsonb_agg(item order by changed desc,ident desc),'[]'::jsonb) into result
    from (select g.updated_at changed,g.id ident,case when p.status='joined' and not warmth_table_private.ok_member(g.id,who,g.gm)
    then jsonb_build_object('game',g.id,'rev',g.rev,'host',who=g.gm,'status','joined','blocked',true)
    else jsonb_build_object('game',g.id,'rev',g.rev,'title',g.title,'phase',g.phase,
      'rules',g.rules,'at',g.updated_at,'host',who=g.gm,'by',public.warmth_link__name(g.gm),'status',p.status,
      'blocked',false,
      'count',(select count(*) from warmth_table_private.people q where q.game=g.id and q.status='joined')) end as item
    from warmth_table_private.people p join warmth_table_private.games g on g.id=p.game
    where p.pid=who and (p_before is null or (g.updated_at,g.id)<(cursor_at,p_before)) and (p.status='joined' or (p.status='invited' and g.phase in ('lobby','paused')
      and exists(select 1 from public.warmth_link_friends f where f.user_id=who and f.friend_id=g.gm and f.invites_on)
      and public.warmth_link__is_friend(g.gm,who)
      and not public.warmth_link__is_blocked(g.gm,who)))
    order by g.updated_at desc,g.id desc limit 41) listed;
  return jsonb_build_object('games',result-40,'v',1,'before',case when jsonb_array_length(result)>40 then result->39->>'game' end);
end $$;

create or replace function public.warmth_link_table_state(p_game uuid,p_known bigint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_table_private.games;
  crew jsonb; self_ok boolean; all_ok boolean; saves jsonb; book jsonb;
begin
  g:=warmth_table_private.require_member(p_game,who);
  all_ok:=warmth_table_private.can_model(g.id,g.gm);
  -- An unchanged revision is never an authorization cache.
  if g.rev=p_known then return jsonb_build_object('game',g.id,'rev',g.rev,'same',true,'readyAI',all_ok); end if;
  select jsonb_agg(jsonb_build_object('name',u.nickname,'me',p.pid=who,'host',p.pid=g.gm,'status',p.status) ||
    case when who=g.gm then jsonb_build_object('pid',p.pid) else '{}'::jsonb end order by p.pid=g.gm desc,p.changed_at,u.nickname,p.pid)
    into crew from warmth_table_private.people p join public.warmth_link_profiles u on u.id=p.pid
    where p.game=g.id and (p.status='joined' or who=g.gm and p.status='invited');
  select model_ok into self_ok from warmth_table_private.people where game=g.id and pid=who;
  select coalesce(jsonb_agg(jsonb_build_object('rev',rev,'at',created_at,'label',caption) order by rev desc),'[]'::jsonb) into saves
    from (select * from warmth_table_private.saves where game=g.id order by rev desc limit 64) q;
  select jsonb_build_object('rev',rev,'body',body) into book from warmth_table_private.notes where game=g.id and pid=who;
  return warmth_table_private.stage(g)||jsonb_build_object('game',g.id,'host',g.gm=who,
    'readyAI',all_ok,'consent',self_ok,'people',crew,'at',g.updated_at,'cards',warmth_table_private.cast_view(g.id,who),
    'history',warmth_table_private.journal(g.id,who,null,32),'saves',saves,'notebook',coalesce(book,'{"rev":0,"body":""}'));
end $$;

create or replace function public.warmth_link_table_history(p_game uuid,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_table_private.games;
begin
  g:=warmth_table_private.require_member(p_game,who);
  return jsonb_build_object('game',g.id,'rev',g.rev,'history',warmth_table_private.journal(g.id,who,p_before,32));
end $$;

create or replace function public.warmth_link_table_save(p_game uuid,p_at bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_table_private.games; s warmth_table_private.saves;
begin
  g:=warmth_table_private.require_member(p_game,who);
  select * into s from warmth_table_private.saves where game=g.id and rev=p_at;
  if not found then raise exception 'LINK_TABLE_SAVE: 找不到這個紀錄點'; end if;
  return jsonb_build_object('game',g.id,'at',s.created_at,'rev',s.rev,'label',s.caption,'data',s.data);
end $$;

-- GM-only module vault. Never called by the player UI or AI player adapter.
create or replace function public.warmth_link_table_director(p_game uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g warmth_table_private.games;
begin
  g:=warmth_table_private.require_member(p_game,public.warmth_link__me(),true);
  return jsonb_build_object('game',g.id,'rev',g.rev,'story',g.story,'scene',g.scene,'revealed',g.revealed);
end $$;

-- The selected seat, never a caller-supplied role, determines perspective.
-- AI PCs get the same allowlist even when their controller also runs the game.
create or replace function public.warmth_link_table_context(p_game uuid,p_rev bigint,p_seat int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_table_private.games; extra jsonb; node jsonb;
begin
  g:=warmth_table_private.require_member(p_game,who);
  if g.rev is distinct from p_rev or g.phase<>'active' then raise exception 'LINK_TABLE_STALE: 戰役已變動，請先重新整理'; end if;
  if not warmth_table_private.can_model(g.id,g.gm) then raise exception 'LINK_TABLE_CONSENT: 尚未取得全員的模型授權'; end if;
  if p_seat=0 and who=g.gm then
    node:=warmth_table_private.node(g);
    extra:=jsonb_build_object('perspective','gm','guide',jsonb_build_object('truth',g.story->>'truth','notes',node->>'gm',
      'characters',(select coalesce(jsonb_agg(jsonb_build_object('name',value->>'name','secret',value->>'secret')),'[]')
        from jsonb_array_elements(g.story->'npcs') where node->'npcs' ? (value->>'id'))));
  elsif p_seat=g.turn_no and exists(select 1 from warmth_table_private.pawns p where p.game=g.id and p.owner=who and p.seat=p_seat and p.ai) then
    extra:=jsonb_build_object('perspective','player','seat',p_seat);
  else raise exception 'LINK_TABLE_SEAT: 只能操作自己當前回合的 AI 角色或主持人'; end if;
  return extra||jsonb_build_object('state',warmth_table_private.stage(g),'cast',warmth_table_private.cast_view(g.id),
    'history',warmth_table_private.journal(g.id,who,null,14,true));
end $$;

create or replace function public.warmth_link_table_create(p_nonce uuid,p_title text,p_rules text,p_story jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); sig bytea; prior jsonb; g warmth_table_private.games; first_scene text;
begin
  if p_rules is null or p_rules not in ('warmth','beacon') or octet_length(p_title)>224 or octet_length(p_story::text)>196608
    then raise exception 'LINK_TABLE_INPUT: 請選擇符合規則的模組與戰役名稱'; end if;
  sig:=sha256(convert_to(jsonb_build_array('new',p_title,p_rules,p_story)::text,'UTF8'));
  prior:=warmth_table_private.receipt(who,p_nonce,sig);
  if prior is not null then return prior; end if;
  perform pg_advisory_xact_lock(hashtextextended('table:new:'||who::text,0));
  perform public.warmth_link__hit(who,'table_new',10,'1 hour','建立戰役次數過多，請稍後再試');
  first_scene:=warmth_table_private.validate_story(p_story);
  insert into warmth_table_private.games(gm,title,rules,story,scene)
  values(who,warmth_table_private.txt(to_jsonb(p_title),56,true),p_rules,p_story,first_scene) returning * into g;
  insert into warmth_table_private.people(game,pid,status) values(g.id,who,'joined');
  return warmth_table_private.commit_action(g,who,p_nonce,sig,'create',jsonb_build_object('text',g.title));
end $$;

create or replace function public.warmth_link_table_notebook(p_game uuid,p_known bigint,p_text text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); n warmth_table_private.notes;
begin
  perform 1 from warmth_table_private.games where id=p_game for share;
  perform warmth_table_private.require_member(p_game,who);
  if p_text is null or char_length(p_text)>12000 or p_known is null or p_known<0 then
    raise exception 'LINK_TABLE_INPUT: 個人筆記最多 12000 字'; end if;
  insert into warmth_table_private.notes(game,pid,rev) values(p_game,who,0) on conflict do nothing;
  select * into n from warmth_table_private.notes where game=p_game and pid=who for update;
  if n.body=p_text then return jsonb_build_object('rev',n.rev,'same',true); end if;
  if n.rev<>p_known then raise exception 'LINK_TABLE_NOTE: 筆記已在其他裝置更新，請保留草稿再核對'; end if;
  perform public.warmth_link__hit(who,'table_note',30,'1 minute','請稍後再儲存筆記');
  update warmth_table_private.notes set rev=rev+1,body=p_text,updated_at=now() where game=p_game and pid=who;
  return jsonb_build_object('rev',n.rev+1,'same',false);
end $$;

create or replace function public.warmth_link_table_report(p_game uuid,p_at bigint,p_reason text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me();
begin
  perform warmth_table_private.require_member(p_game,who);
  if not exists(select from warmth_table_private.ledger where game=p_game and rev=p_at and actor<>who)
    then raise exception 'LINK_TABLE_INPUT: 請選擇別人的紀錄'; end if;
  perform public.warmth_link__hit(who,'table_report',12,'1 hour','請稍後再提交檢舉');
  insert into warmth_table_private.reports(game,rev,reporter,reason)
    values(p_game,p_at,who,warmth_table_private.txt(to_jsonb(p_reason),240,true)) on conflict do nothing;
  return jsonb_build_object('recorded',true);
end $$;

create or replace function warmth_table_private.next_seat(g warmth_table_private.games)
returns warmth_table_private.games language plpgsql stable set search_path = '' as $$
declare oldseat int:=g.turn_no;
begin
  select seat into g.turn_no from warmth_table_private.pawns where game=g.id and seat>coalesce(oldseat,0) order by seat limit 1;
  if g.turn_no is null then
    select min(seat) into g.turn_no from warmth_table_private.pawns where game=g.id;
    if g.turn_no is not null then g.round_no:=g.round_no+1; end if;
  end if;
  if g.turn_no is null and g.phase='active' then g.phase:='paused'; end if;
  g.board:=g.board-'moved';
  return g;
end $$;

create or replace function warmth_table_private.new_card(g warmth_table_private.games,who uuid,v jsonb)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare ai_pc boolean; c jsonb; idx int; cell int;
begin
  if jsonb_typeof(v->'ai') is distinct from 'boolean' then raise exception 'LINK_TABLE_INPUT: 請指定角色類型'; end if;
  ai_pc:=(v->>'ai')::boolean;
  if (select count(*) from warmth_table_private.pawns where game=g.id and owner=who and ai=ai_pc)>=
    (case when ai_pc then 2 else 1 end) then raise exception 'LINK_TABLE_COUNT: 每人限一張真人角色卡、兩張 AI 卡'; end if;
  c:=warmth_table_private.card(v);
  if exists(select from warmth_table_private.pawns where game=g.id and lower(name)=lower(c->>'name')) then
    raise exception 'LINK_TABLE_NAME: 這個角色名已有人使用，請加入可辨識的稱呼'; end if;
  select n into idx from generate_series(1,8) n where not exists(
    select from warmth_table_private.pawns where game=g.id and seat=n) order by n limit 1;
  if idx is null then raise exception 'LINK_TABLE_COUNT: 戰役最多 8 位角色'; end if;
  select n into cell from generate_series(0,95) n where not exists(
    select from warmth_table_private.pawns where game=g.id and x=n%12 and y=n/12)
    order by case when n=37+idx then 0 else 1 end,n limit 1;
  insert into warmth_table_private.pawns(game,seat,owner,ai,name,career,attrs,hp,mind,x,y)
    values(g.id,idx,who,ai_pc,c->>'name',c->>'title',c->'attrs',(c->>'hp')::integer,(c->>'mind')::integer,cell%12,cell/12);
  return jsonb_build_object('seat',idx,'name',c->>'name','ai',ai_pc);
end $$;

-- Only the host can assign an invitation. A seat isn't a membership
-- credential, and approving a character never grants any model permission.
create or replace function warmth_table_private.change_people(
  g warmth_table_private.games,who uuid,act text,v jsonb)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare target uuid; status_before text; n int; yes boolean; m warmth_table_private.people;
begin
  select * into m from warmth_table_private.people where game=g.id and pid=who;
  if act in ('invite','kick') then
    if who<>g.gm then raise exception 'LINK_TABLE_HOST: 需要主持人權限'; end if;
    begin target:=(v->>'pid')::uuid; exception when invalid_text_representation then target:=null; end;
    if target is null or target=who then raise exception 'LINK_TABLE_INPUT: 請選擇其他好友'; end if;
  else target:=who; end if;
  select status into status_before from warmth_table_private.people where game=g.id and pid=target;
  if act in ('invite','join') then
    if g.phase not in ('lobby','paused') then raise exception 'LINK_TABLE_PHASE: 只能在準備或暫停時組隊'; end if;
    if act='join' and status_before is distinct from 'invited' then raise exception 'LINK_TABLE_ACCESS: 邀請已失效'; end if;
    if act='invite' and status_before in ('joined','invited') then raise exception 'LINK_TABLE_COUNT: 已在邀請或參加名單'; end if;
    if not exists(select from public.warmth_link_friends where user_id=target and friend_id=g.gm and invites_on)
      or not public.warmth_link__is_friend(g.gm,target) or exists(select from warmth_table_private.people p
        where p.game=g.id and p.status='joined' and public.warmth_link__is_blocked(target,p.pid))
      then raise exception 'LINK_TABLE_ACCESS: 好友或邀請權限已變動'; end if;
    if act='invite' then
      perform public.warmth_link__hit(who,'table_invite',36,'1 hour','邀請過於頻繁');
      if (select count(*) from warmth_table_private.people where game=g.id and status in ('joined','invited'))>=8 then
        raise exception 'LINK_TABLE_COUNT: 每團最多 8 位真人，含尚未接受的邀請'; end if;
      insert into warmth_table_private.people(game,pid,status) values(g.id,target,'invited')
        on conflict(game,pid) do update set status='invited',model_ok=false,changed_at=now();
    else
      update warmth_table_private.people set status='joined',model_ok=false,changed_at=now() where game=g.id and pid=target;
    end if;
  elsif act in ('kick','leave') then
    if target=g.gm or status_before is null or status_before not in ('joined','invited') then
      raise exception 'LINK_TABLE_ACCESS: 找不到可退出的成員'; end if;
    delete from warmth_table_private.pawns where game=g.id and owner=target;
    update warmth_table_private.people set status=case when act='kick' then 'removed' else 'left' end,
      model_ok=false,changed_at=now() where game=g.id and pid=target;
    perform public.warmth_link__wake(array[target],'table');
  elsif act='consent' then
    if jsonb_typeof(v->'on') is distinct from 'boolean' then raise exception 'LINK_TABLE_INPUT: 請選擇授權狀態'; end if;
    yes:=(v->>'on')::boolean;
    if m.model_ok=yes then raise exception 'LINK_TABLE_STALE: 授權狀態已變動'; end if;
    update warmth_table_private.people set model_ok=yes where game=g.id and pid=who;
    if not yes then update warmth_table_private.ledger set model_ok=false where game=g.id and actor=who and model_ok; end if;
    -- Do not reveal other members' individual permission settings.
    return '{}'::jsonb;
  else raise exception 'LINK_TABLE_INPUT: 無效的成員動作'; end if;
  if act='join' or (act in ('kick','leave') and status_before='joined') then
    update warmth_table_private.people set model_ok=false where game=g.id and status='joined' and model_ok;
    update warmth_table_private.ledger set model_ok=false where game=g.id and model_ok;
  end if;
  return '{}'::jsonb;
end $$;

-- A single locked game row serializes all shared changes. The browser sends
-- choices, not resulting dice, positions of other players, stat deltas, earned
-- clues, authorization claims or a replacement campaign. Every successful
-- change records one immutable outcome plus an idempotent acknowledgement.
create or replace function public.warmth_link_table_change(
  p_game uuid,p_rev bigint,p_nonce uuid,p_action text,p_body jsonb default '{}')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  who uuid:=public.warmth_link__me();
  g warmth_table_private.games; actor warmth_table_private.people; pawn warmth_table_private.pawns;
  act text:=p_action; v jsonb:=p_body; prior jsonb; sig bytea; keys text[]; host boolean;
  scene jsonb; obj jsonb; outcome jsonb; check_result jsonb; entry jsonb:='{}'; allow_model boolean:=false;
  idx int; other int; cell_x int; cell_y int; slot int; n int; mode text; label text; caption text;
  marker text; item text; dice int[]; dh int; dm int; ah int; am int; ended boolean:=false;
begin
  if p_game is null or p_rev is null or act is null or char_length(act)>24 or
     jsonb_typeof(v) is distinct from 'object' or octet_length(v::text)>10240 then
    raise exception 'LINK_TABLE_INPUT: 操作格式無效';
  end if;
  keys:=case
    when act in ('invite','kick') then array['pid']
    when act in ('join','leave','start','pause','resume') then '{}'::text[]
    when act='consent' then array['on']
    when act='card' then array['name','title','attrs','ai']
    when act in ('drop','pass','rest') then array['seat']
    when act in ('checkpoint','finish','say') then array['text']
    when act in ('narrate','act') then array['text','ai','seat']
    when act='npc' then array['i','text']
    when act in ('travel','finale','reveal') then array['i']
    when act='move' then array['seat','x','y']
    when act='pin' then array['i','x','y']
    when act='link' then array['i','j']
    when act='marker' then array['x','y']
    when act='spot' then array['seat','i']
    when act='check' then array['seat','attr']
    when act='dice' then array['count','sides']
    else null end;
  if keys is null or v-keys<>'{}' then raise exception 'LINK_TABLE_INPUT: 未知操作或不接受的欄位'; end if;
  sig:=sha256(convert_to(jsonb_build_array('change',p_game,p_rev,act,v)::text,'UTF8'));
  prior:=warmth_table_private.receipt(who,p_nonce,sig);
  if prior is not null then return prior; end if;
  select * into g from warmth_table_private.games where id=p_game for update;
  if not found then raise exception 'LINK_TABLE_ACCESS: 無權讀取這場戰役或成員資格已變動'; end if;
  host:=g.gm=who;
  select * into actor from warmth_table_private.people where game=g.id and pid=who;
  if not found or not coalesce((
        (act='join' and actor.status='invited') or
        (act='leave' and actor.status in ('joined','invited')) or
        (act='kick' and host) or
        (act='consent' and v->'on'='false'::jsonb and actor.status='joined') or
        (act<>'join' and warmth_table_private.ok_member(g.id,who,g.gm))),false) then
    raise exception 'LINK_TABLE_ACCESS: 無權讀取這場戰役或成員資格已變動';
  end if;
  if g.rev<>p_rev then raise exception 'LINK_TABLE_STALE: 戰役已變動，請核對最新進度再操作'; end if;
  if act in ('invite','kick','start','pause','resume','travel','finale','finish','reveal','marker','checkpoint','narrate','npc') and not host
    then raise exception 'LINK_TABLE_HOST: 只有主持人能進行這項操作'; end if;
  if g.phase='finished' and act not in ('leave','kick','consent') then raise exception 'LINK_TABLE_PHASE: 已結團，紀錄已封存'; end if;
  if act not in ('leave','kick','consent') then
    perform public.warmth_link__hit(who,'table_changes',90,'1 minute','操作過於頻繁，請稍後再試');
  end if;
  scene:=warmth_table_private.node(g);
  if act in ('invite','join','leave','kick','consent') then
    entry:=warmth_table_private.change_people(g,who,act,v);
    if g.turn_no is not null and not exists(select from warmth_table_private.pawns where game=g.id and seat=g.turn_no) then
      g:=warmth_table_private.next_seat(g);
    end if;
  elsif act in ('card','drop') then
    if g.phase<>'lobby' and (g.phase<>'paused' or act='drop') then raise exception 'LINK_TABLE_PHASE: 準備或暫停時才能新增角色，開場後不能重設'; end if;
    if act='card' then
      entry:=warmth_table_private.new_card(g,who,v);
    else
      slot:=warmth_table_private.num(v,'seat',1,8);
      delete from warmth_table_private.pawns where game=g.id and seat=slot and owner=who returning * into pawn;
      if not found then raise exception 'LINK_TABLE_SEAT: 只能收回自己的角色卡'; end if;
      entry:=jsonb_build_object('name',pawn.name,'seat',slot);
    end if;
  elsif act in ('start','resume') then
    if act='start' and g.phase<>'lobby' or act='resume' and g.phase<>'paused' then raise exception 'LINK_TABLE_PHASE: 現在不能開始'; end if;
    if exists(select from warmth_table_private.people where game=g.id and status='invited') then
      raise exception 'LINK_TABLE_INVITE: 請等候剩餘邀請或由主持人收回'; end if;
    if exists(select from warmth_table_private.people where game=g.id and status='joined'
      and not warmth_table_private.ok_member(g.id,pid,g.gm)) then raise exception 'LINK_TABLE_ACCESS: 請先處理失去資格的成員'; end if;
    if not exists(select from warmth_table_private.pawns where game=g.id)
      then raise exception 'LINK_TABLE_SEAT: 請先加入角色卡'; end if;
    g.phase:='active';
    if g.turn_no is null or not exists(select from warmth_table_private.pawns where game=g.id and seat=g.turn_no) then
      g:=warmth_table_private.next_seat(g);
    end if;
    if act='start' then
      g.round_no:=1; g.chapter:=1;
      caption:='開場 · '||(scene->>'name');
      entry:=jsonb_build_object('scene',scene->>'name','text',scene->>'read');
    end if;
  elsif act='pause' then
    if g.phase<>'active' then raise exception 'LINK_TABLE_PHASE: 現在不能暫停'; end if;
    g.phase:='paused'; caption:='休團 · '||(scene->>'name');
  elsif act='checkpoint' then
    if g.phase not in ('active','paused') then raise exception 'LINK_TABLE_PHASE: 開始後才能加紀錄點'; end if;
    caption:=warmth_table_private.txt(v->'text',48,true);
    entry:=jsonb_build_object('text',caption);
  elsif act='say' then
    perform public.warmth_link__hit(who,'table_chat',40,'1 minute','發言過於頻繁');
    -- Out-of-character chat is never included in model requests.
    entry:=jsonb_build_object('text',warmth_table_private.txt(v->'text',1000,true));
  elsif g.phase<>'active' then
    raise exception 'LINK_TABLE_PHASE: 需要進行中的戰役';
  elsif act in ('narrate','npc') then
    label:=warmth_table_private.txt(v->'text',1500,true);
    if act='npc' then
      idx:=warmth_table_private.num(v,'i',0,15);
      select value into obj from jsonb_array_elements(g.story->'npcs') where scene->'npcs' ? (value->>'id') offset idx limit 1;
      if not found then raise exception 'LINK_TABLE_INPUT: 找不到這名在場人物'; end if;
      entry:=jsonb_build_object('name',obj->>'name','text',label);
    else
      if v ? 'seat' or jsonb_typeof(v->'ai') is distinct from 'boolean' then raise exception 'LINK_TABLE_INPUT: 請標明旁白來源'; end if;
      if (v->>'ai')::boolean and not warmth_table_private.can_model(g.id,g.gm) then raise exception 'LINK_TABLE_CONSENT: 需要全員的模型授權'; end if;
      entry:=jsonb_build_object('ai',v->'ai','text',label);
    end if;
    allow_model:=warmth_table_private.can_model(g.id,g.gm);
  elsif act='dice' then
    n:=warmth_table_private.num(v,'count',1,8);
    other:=warmth_table_private.num(v,'sides',4,100);
    if other not in (4,6,8,10,12,20,100) then raise exception 'LINK_TABLE_RULE: 不支援這種骰子'; end if;
    select array_agg(d),sum(d)::int into dice,idx from (select 1+floor(random()*other)::int d from generate_series(1,n)) rolled;
    entry:=jsonb_build_object('dice',dice,'total',idx,'sides',other);
  elsif act in ('travel','finale') then
    idx:=warmth_table_private.num(v,'i',0,7);
    obj:=(scene->(case when act='travel' then 'exits' else 'finale' end))->idx;
    if obj is null or exists(select from jsonb_array_elements_text(obj->'need') r where not (r=any(g.revealed))) or
      (act='travel' and (obj->>'to')=any(g.lost)) then raise exception 'LINK_TABLE_RULE: 路線不存在或尚未取得必要線索'; end if;
    if act='travel' then
      g.scene:=obj->>'to'; g.chapter:=g.chapter+1;
      scene:=warmth_table_private.node(g);
      if scene is null then raise exception 'LINK_TABLE_RULE: 目的地不存在'; end if;
      for item in select value from jsonb_array_elements_text(scene->'lose') loop
        if not (item=any(g.lost)) then g.lost:=array_append(g.lost,item); end if;
      end loop;
      g.board:=g.board-'marker'-'moved';
      caption:='轉場 · '||(scene->>'name');
      entry:=jsonb_build_object('scene',scene->>'name','text',scene->>'read');
    else
      g.ending:=obj->>'ending';
      select value into obj from jsonb_array_elements(g.story->'endings') where value->>'id'=g.ending;
      if not found then raise exception 'LINK_TABLE_RULE: 找不到這個結局'; end if;
      entry:=jsonb_build_object('name',obj->>'name','text',obj->>'text');
      ended:=true;
    end if;
  elsif act='finish' then
    entry:=jsonb_build_object('text',warmth_table_private.txt(v->'text',800,true));
    ended:=true;
  elsif act='reveal' then
    idx:=warmth_table_private.num(v,'i',0,39);
    obj:=g.story->'clues'->idx;
    if obj is null then raise exception 'LINK_TABLE_RULE: 找不到這個線索'; end if;
    item:=obj->>'id';
    if item=any(g.revealed) then raise exception 'LINK_TABLE_RULE: 線索已公開'; end if;
    g.revealed:=array_append(g.revealed,item);
    entry:=jsonb_build_object('clue',obj->>'name');
  elsif act='marker' then
    cell_x:=warmth_table_private.num(v,'x',0,11); cell_y:=warmth_table_private.num(v,'y',0,7);
    entry:=jsonb_build_object('x',cell_x,'y',cell_y);
    g.board:=g.board||jsonb_build_object('marker',entry);
  elsif act in ('pin','link') then
    idx:=warmth_table_private.num(v,'i',0,39);
    if idx>=cardinality(g.revealed) then raise exception 'LINK_TABLE_RULE: 找不到這個公開線索'; end if;
    if act='pin' then
      cell_x:=warmth_table_private.num(v,'x',0,100); cell_y:=warmth_table_private.num(v,'y',0,100);
      g.board:=g.board||jsonb_build_object('p'||idx,jsonb_build_array(cell_x,cell_y));
      entry:=jsonb_build_object('i',idx);
    else
      other:=warmth_table_private.num(v,'j',0,39);
      if other=idx or other>=cardinality(g.revealed) then raise exception 'LINK_TABLE_RULE: 請選擇不同的公開線索'; end if;
      marker:='e'||least(idx,other)||'_'||greatest(idx,other);
      g.board:=case when g.board ? marker then g.board-marker else g.board||jsonb_build_object(marker,true) end;
      entry:=jsonb_build_object('i',idx,'j',other,'linked',g.board ? marker);
    end if;
  else
    slot:=warmth_table_private.num(v,'seat',1,8);
    select * into pawn from warmth_table_private.pawns where game=g.id and seat=slot;
    if not found or pawn.owner<>who then raise exception 'LINK_TABLE_SEAT: 只能操作自己的角色'; end if;
    if slot is distinct from g.turn_no then raise exception 'LINK_TABLE_TURN: 還沒有輪到這個角色'; end if;
    entry:=jsonb_build_object('seat',slot,'name',pawn.name,'ai',pawn.ai);
    if act='move' then
      cell_x:=warmth_table_private.num(v,'x',0,11); cell_y:=warmth_table_private.num(v,'y',0,7);
      if g.board ? 'moved' or abs(cell_x-pawn.x)+abs(cell_y-pawn.y)>4 then
        raise exception 'LINK_TABLE_MOVE: 每回合可移動一次，直橫共四格內'; end if;
      if exists(select from warmth_table_private.pawns where game=g.id and x=cell_x and y=cell_y)
        then raise exception 'LINK_TABLE_MOVE: 這格已有人'; end if;
      update warmth_table_private.pawns set x=cell_x,y=cell_y where game=g.id and seat=slot;
      g.board:=g.board||jsonb_build_object('moved',true);
      entry:=entry||jsonb_build_object('x',cell_x,'y',cell_y);
    elsif act='act' then
      if v->'ai' is distinct from to_jsonb(pawn.ai) then raise exception 'LINK_TABLE_SEAT: 角色類型不符'; end if;
      if pawn.ai and not warmth_table_private.can_model(g.id,g.gm) then raise exception 'LINK_TABLE_CONSENT: 需要全員的模型授權'; end if;
      entry:=entry||jsonb_build_object('text',warmth_table_private.txt(v->'text',800,true));
      allow_model:=warmth_table_private.can_model(g.id,g.gm);
    else
      if act='spot' then
        idx:=warmth_table_private.num(v,'i',0,11);
        obj:=scene->'spots'->idx;
        marker:=g.scene||':'||idx;
        if obj is null or marker=any(g.spent) then raise exception 'LINK_TABLE_RULE: 這個調查點已用過或不存在'; end if;
        g.spent:=array_append(g.spent,marker);
        if obj ? 'check' then
          check_result:=warmth_table_private.roll(g.rules,pawn.attrs,obj#>>'{check,attr}');
          outcome:=obj->'check'->(check_result->>'band');
        else outcome:=obj; end if;
        entry:=entry||jsonb_build_object('label',obj->>'label','text',outcome->>'text','roll',check_result);
        item:=outcome->>'clue';
        if item is not null and not (item=any(g.revealed)) then
          g.revealed:=array_append(g.revealed,item);
          entry:=entry||jsonb_build_object('clue',(select value->>'name' from jsonb_array_elements(g.story->'clues') where value->>'id'=item));
        end if;
        dh:=case when obj ? 'check' then coalesce((outcome->>'hp')::int,0) else 0 end;
        dm:=case when obj ? 'check' then coalesce((outcome->>'mind')::int,0) else 0 end;
      elsif act='check' then
        entry:=entry||jsonb_build_object('roll',warmth_table_private.roll(g.rules,pawn.attrs,v->>'attr'));
      elsif act='rest' then
        marker:='@rest:'||g.chapter||':'||slot;
        if marker=any(g.spent) then raise exception 'LINK_TABLE_RULE: 每次進入場景只能休息一次'; end if;
        g.spent:=array_append(g.spent,marker); dh:=2; dm:=2;
      elsif act<>'pass' then raise exception 'LINK_TABLE_INPUT: 無效回合'; end if;
      if coalesce(dh,0)<>0 or coalesce(dm,0)<>0 then
        ah:=greatest(0,least(6+2*(pawn.attrs->>'body')::int,pawn.hp+dh));
        am:=greatest(0,least(6+2*(pawn.attrs->>'heart')::int,pawn.mind+dm));
        if act='rest' and ah=pawn.hp and am=pawn.mind then raise exception 'LINK_TABLE_RULE: 體力和心志已滿'; end if;
        update warmth_table_private.pawns set hp=ah,mind=am where game=g.id and seat=slot;
        entry:=entry||jsonb_build_object('hp',ah-pawn.hp,'mind',am-pawn.mind);
      end if;
      g:=warmth_table_private.next_seat(g);
    end if;
  end if;
  if ended then
    g.phase:='finished'; g.turn_no:=null; caption:='結團 · '||coalesce(entry->>'name',g.title);
  end if;
  update warmth_table_private.games set rev=rev+1,updated_at=clock_timestamp(),phase=g.phase,scene=g.scene,
    turn_no=g.turn_no,round_no=g.round_no,chapter=g.chapter,revealed=g.revealed,spent=g.spent,
    lost=g.lost,ending=g.ending,board=g.board where id=g.id returning * into g;
  if caption is not null then
    insert into warmth_table_private.saves(game,rev,caption,data)
      values(g.id,g.rev,caption,warmth_table_private.stage(g)||jsonb_build_object('cards',warmth_table_private.cast_view(g.id)));
  end if;
  return warmth_table_private.commit_action(g,who,p_nonce,sig,act,entry,allow_model);
end $$;


-- A host who is blocked from a campaign still needs a way to remove an
-- ineligible seat. No chat history or details of the block are returned.
create or replace function public.warmth_link_table_roster(p_game uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_table_private.games; roster jsonb;
begin
  select * into g from warmth_table_private.games where id=p_game and gm=who;
  if not found then raise exception 'LINK_TABLE_ACCESS: 無權管理成員'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('pid',p.pid,'name',u.nickname,'status',p.status)),'[]'::jsonb)
    into roster from warmth_table_private.people p join public.warmth_link_profiles u on u.id=p.pid
    where p.game=g.id and p.pid<>who and p.status in ('joined','invited');
  return jsonb_build_object('game',g.id,'rev',g.rev,'people',roster);
end $$;

-- Ephemeral WebRTC signaling. No audio passes through SQL. Room membership
-- must be valid on both ends; short leases die on replacement, exit or
-- expiry. Only a random, per-call peer ID is used in the signal queue.
create table if not exists warmth_table_private.voice (
  game uuid not null, pid uuid not null, sid uuid not null,
  until_at timestamptz not null, primary key(game,pid), unique(game,sid),
  foreign key(game,pid) references warmth_table_private.people(game,pid) on delete cascade
);
create index if not exists table_voice_expiry on warmth_table_private.voice(until_at);
create table if not exists warmth_table_private.signals (
  id bigint generated always as identity primary key,
  game uuid not null, sender uuid not null, peer uuid not null,
  msg jsonb not null, created_at timestamptz not null default clock_timestamp(),
  foreign key(game,sender) references warmth_table_private.voice(game,sid) on delete cascade,
  foreign key(game,peer) references warmth_table_private.voice(game,sid) on delete cascade
);
create index if not exists table_signal_in on warmth_table_private.signals(game,peer,id);
create index if not exists table_signal_out on warmth_table_private.signals(game,sender);
alter table warmth_table_private.voice enable row level security;
alter table warmth_table_private.signals enable row level security;

-- This trigger operates only on TABLE's own ledger. It never writes to
-- account, friendship or wallet tables, nor does it grant microphone access.
create or replace function warmth_table_private.voice_reset()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.op in ('finish','finale','join','kick','leave') then
    delete from warmth_table_private.voice where game=new.game;
  end if;
  return new;
end $$;
create or replace trigger table_voice_reset after insert on warmth_table_private.ledger
for each row execute function warmth_table_private.voice_reset();

-- Account removal can cascade without going through the command API. Ensure
-- even clients polling an unchanged revision retire the old cast and consent.
-- Only observes deletes in this new private schema, never modifies the profile.
create or replace function warmth_table_private.retire_member()
returns trigger language plpgsql security definer set search_path = '' as $$
declare g warmth_table_private.games; ids uuid[];
begin
  if old.status not in ('joined','invited') then return old; end if;
  select * into g from warmth_table_private.games where id=old.game for update;
  if not found or g.gm=old.pid then return old; end if;
  if old.status='joined' then
    delete from warmth_table_private.pawns where game=g.id and owner=old.pid;
    if g.turn_no is not null and not exists(select from warmth_table_private.pawns where game=g.id and seat=g.turn_no) then
      g:=warmth_table_private.next_seat(g);
    end if;
    update warmth_table_private.people set model_ok=false where game=g.id and model_ok;
    update warmth_table_private.ledger set model_ok=false where game=g.id and model_ok;
  end if;
  update warmth_table_private.games set rev=rev+1,updated_at=clock_timestamp(),phase=g.phase,
    turn_no=g.turn_no,round_no=g.round_no,board=g.board where id=g.id returning * into g;
  insert into warmth_table_private.ledger(game,rev,actor,op,entry) values(g.id,g.rev,null,'leave','{}');
  select array_agg(pid order by pid) into ids from warmth_table_private.people where game=g.id and status='joined';
  if ids is not null then perform public.warmth_link__wake(ids,'table'); end if;
  return old;
end $$;
create or replace trigger table_retire_member after delete on warmth_table_private.people
for each row execute function warmth_table_private.retire_member();

create or replace function public.warmth_link_table_voice(
  p_game uuid,p_action text,p_session uuid,p_after bigint default 0,p_to uuid default null,p_body jsonb default '{}')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_table_private.games; sid uuid;
  receiver uuid; peers jsonb; pending jsonb; t timestamptz; ids uuid[]; data jsonb;
begin
  if p_action is null or p_action not in ('enter','leave','sync','signal') or p_session is null
    or p_after is null or p_after<0 then raise exception 'LINK_TABLE_INPUT: 語音操作格式有誤'; end if;
  -- On explicit exit also clear a lease which has just lost access.
  perform 1 from warmth_table_private.games where id=p_game for update;
  if p_action='leave' then
    delete from warmth_table_private.voice where game=p_game and pid=who and warmth_table_private.voice.sid=p_session;
    if found then perform public.warmth_link__wake(array(select pid from warmth_table_private.voice where game=p_game),'table_voice'); end if;
    return jsonb_build_object('left',true);
  end if;
  g:=warmth_table_private.require_member(p_game,who);
  if g.phase='finished' then raise exception 'LINK_TABLE_PHASE: 戰役已結束'; end if;
  t:=clock_timestamp();
  delete from warmth_table_private.voice p where p.game=g.id and
    (p.until_at<=t or not warmth_table_private.ok_member(p.game,p.pid,g.gm));
  delete from warmth_table_private.signals s where s.game=g.id and s.created_at<t-interval '45 seconds';
  select p.sid into sid from warmth_table_private.voice p where p.game=g.id and p.pid=who;
  if p_action='enter' and sid is distinct from p_session then
    perform public.warmth_link__hit(who,'table_voice_join',16,'10 minutes','語音進入過於頻繁');
    -- Reap abandoned rooms opportunistically too. Cascades discard both
    -- ends' SDP, even for a campaign nobody ever reopens. Bounded work,
    -- and do not wait for a lease being renewed by another transaction.
    delete from warmth_table_private.voice p using (
      select game,pid from warmth_table_private.voice where until_at<=t
      order by until_at limit 64 for update skip locked
    ) expired where (p.game,p.pid)=(expired.game,expired.pid);
    delete from warmth_table_private.voice where game=g.id and pid=who;
    insert into warmth_table_private.voice(game,pid,sid,until_at) values(g.id,who,p_session,t+interval '35 seconds');
    perform public.warmth_link__wake(array(select pid from warmth_table_private.voice where game=g.id and pid<>who),'table_voice');
  else
    if sid is distinct from p_session then raise exception 'LINK_TABLE_VOICE: 語音連線已過期或其他裝置已加入'; end if;
    update warmth_table_private.voice set until_at=t+interval '35 seconds' where game=g.id and pid=who;
  end if;
  if p_action='signal' then
    if p_session=p_to or jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>32768 or
       (p_body-array['type','sdp'])<>'{}' or coalesce(p_body->>'type','') not in ('offer','answer') or
       jsonb_typeof(p_body->'sdp') is distinct from 'string' or left(p_body->>'sdp',3)<>'v=0' then
      raise exception 'LINK_TABLE_INPUT: 語音連線內容有誤';
    end if;
    select p.pid into receiver from warmth_table_private.voice p where p.game=g.id and p.sid=p_to;
    if not found or public.warmth_link__is_blocked(who,receiver) then raise exception 'LINK_TABLE_PEER: 對方已離開語音'; end if;
    perform public.warmth_link__hit(who,'table_voice_sdp',48,'1 minute','請稍後重新連線');
    insert into warmth_table_private.signals(game,sender,peer,msg) values(g.id,p_session,p_to,p_body);
    perform public.warmth_link__wake(array[receiver],'table_voice');
    return jsonb_build_object('sent',true);
  end if;
  perform public.warmth_link__hit(who,'table_voice_sync',100,'1 minute','請稍後更新語音');
  delete from warmth_table_private.signals where game=g.id and peer=p_session and id<=p_after;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.sid,'name',u.nickname) order by p.sid),'[]'::jsonb)
    into peers from warmth_table_private.voice p join public.warmth_link_profiles u on u.id=p.pid
    where p.game=g.id and p.pid<>who;
  select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'from',q.sender,'body',q.msg) order by q.id),'[]'::jsonb)
    into pending from (select * from warmth_table_private.signals s where game=g.id and peer=p_session and id>p_after order by id limit 16) q;
  return jsonb_build_object('id',p_session,'peers',peers,'pending',pending,'lease',35);
end $$;

-- Private schema, default-deny tables and helper functions.
revoke all on all tables in schema warmth_table_private from public, anon, authenticated, service_role;
revoke all on all sequences in schema warmth_table_private from public, anon, authenticated, service_role;
revoke all on all functions in schema warmth_table_private from public, anon, authenticated, service_role;
revoke all on function
  public.warmth_link_table_lobby(uuid),
  public.warmth_link_table_create(uuid,text,text,jsonb),
  public.warmth_link_table_change(uuid,bigint,uuid,text,jsonb),
  public.warmth_link_table_state(uuid,bigint),
  public.warmth_link_table_history(uuid,bigint),
  public.warmth_link_table_save(uuid,bigint),
  public.warmth_link_table_director(uuid),
  public.warmth_link_table_context(uuid,bigint,integer),
  public.warmth_link_table_notebook(uuid,bigint,text),
  public.warmth_link_table_report(uuid,bigint,text),
  public.warmth_link_table_roster(uuid),
  public.warmth_link_table_voice(uuid,text,uuid,bigint,uuid,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function
  public.warmth_link_table_lobby(uuid),
  public.warmth_link_table_create(uuid,text,text,jsonb),
  public.warmth_link_table_change(uuid,bigint,uuid,text,jsonb),
  public.warmth_link_table_state(uuid,bigint),
  public.warmth_link_table_history(uuid,bigint),
  public.warmth_link_table_save(uuid,bigint),
  public.warmth_link_table_director(uuid),
  public.warmth_link_table_context(uuid,bigint,integer),
  public.warmth_link_table_notebook(uuid,bigint,text),
  public.warmth_link_table_report(uuid,bigint,text),
  public.warmth_link_table_roster(uuid),
  public.warmth_link_table_voice(uuid,text,uuid,bigint,uuid,jsonb)
  to authenticated;
notify pgrst, 'reload schema';

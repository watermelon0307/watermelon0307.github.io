-- ANGEL MINI：聊天室小程式的共用資料層。
-- 行事曆、待辦、筆記、投票、交換日記、時間膠囊、共同記憶、坑單……都存成 warmth_mini_items 的一列，
-- 每一種東西「誰能改、什麼時候看得到、能不能匿名、要不要全員同意」寫在 warmth_mini_kinds，由伺服器執行。
-- 需要 20270104_warmth_link、20270109_warmth_friends。可以重複執行。
begin;
set local lock_timeout = '5s';

alter table public.warmth_link_rooms add column if not exists parent uuid references public.warmth_link_rooms(id) on delete cascade;

-- 群組管理（20270406）已經有更完整的版本就用那一份
do $$ begin
  if to_regprocedure('public.warmth_link__lead(uuid,uuid)') is null then
    execute $f$
      create function public.warmth_link__lead(p_room uuid, p_me uuid) returns boolean
      language sql stable security definer set search_path = '' as $q$
        select exists (select from public.warmth_link_rooms where id = p_room and (kind = 'direct' or owner_id = p_me))
      $q$
    $f$;
  end if;
end $$;

create table if not exists public.warmth_mini_kinds (
  app text not null check (app ~ '^[a-z]{2,16}$'),
  kind text not null check (kind ~ '^[a-z]{2,16}$'),
  post text not null default 'any' check (post in ('any', 'lead')),              -- 誰能新增
  edit text not null default 'any' check (edit in ('any', 'author', 'duty', 'lead')), -- 誰能改：duty＝作者、負責人或管理者；lead＝作者或管理者
  lose text not null default 'lead' check (lose in ('any', 'author', 'lead')),   -- 誰能刪
  hide text not null default 'no' check (hide in ('no', 'until', 'both', 'swap', 'close')),
    -- until＝到 opens 才打開；both＝自己也寫了同一格才看得到別人的；swap＝上層 data.mode=swap 時同 both；close＝上層 state=done 才公開
  marks jsonb not null default '{}'::jsonb,
  agree boolean not null default false,   -- 內容改過就要重新同意
  history boolean not null default false, -- 留最近 20 個版本
  most integer not null default 500,
  body integer not null default 2000,
  data integer not null default 8000,
  primary key (app, kind)
);

create table if not exists public.warmth_mini_rooms (
  room_id uuid primary key references public.warmth_link_rooms(id) on delete cascade,
  rev bigint not null default 0,
  bytes bigint not null default 0
);
create table if not exists public.warmth_mini_apps (
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  app text not null check (app ~ '^[a-z]{2,16}$'),
  adder uuid references public.warmth_link_profiles(id) on delete set null,
  pos integer not null default 0,
  config jsonb not null default '{}'::jsonb check (octet_length(config::text) <= 4000),
  at timestamptz not null default now(),
  primary key (room_id, app)
);
create table if not exists public.warmth_mini_items (
  id uuid primary key,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  app text not null,
  kind text not null,
  author uuid references public.warmth_link_profiles(id) on delete set null,
  parent uuid references public.warmth_mini_items(id) on delete cascade,
  slot text not null default '' check (char_length(slot) <= 40),
  title text not null default '' check (char_length(title) <= 120),
  body text not null default '',
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  vault jsonb,                          -- 謎底之類：state=done 之前誰都拿不到
  state text not null default '' check (char_length(state) <= 40),
  due timestamptz,
  opens timestamptz,
  duty uuid references public.warmth_link_profiles(id) on delete set null,
  pos double precision not null default 0,
  rev bigint not null default 0,
  ver integer not null default 1,
  made timestamptz not null default clock_timestamp(),
  changed timestamptz not null default clock_timestamp(),
  editor uuid,
  gone boolean not null default false,
  foreign key (app, kind) references public.warmth_mini_kinds(app, kind)
);
-- 作者以外，改過內容（標題、內文、資料）的人。AI 要讀一個東西，寫過它的每個人都要同意
alter table public.warmth_mini_items add column if not exists hands uuid[] not null default '{}';
-- 誰拿掉的：0 自己或一般成員、1 群的管理者（只有管理者放得回來）、2 平台下架（誰都放不回來）
alter table public.warmth_mini_items add column if not exists pulled smallint not null default 0;
-- rev 到這裡之前的，手機裡那一份不能再用、要整個重新拿：有人註銷，他寫的和標記過的直接刪掉了，沒有一筆一筆的通知
alter table public.warmth_mini_rooms add column if not exists wiped bigint not null default 0;
create index if not exists warmth_mini_items_sync on public.warmth_mini_items (room_id, app, rev);
create index if not exists warmth_mini_items_parent on public.warmth_mini_items (parent) where parent is not null;
create index if not exists warmth_mini_items_due on public.warmth_mini_items (due) where due is not null and not gone;
create index if not exists warmth_mini_items_author on public.warmth_mini_items (author);

create table if not exists public.warmth_mini_marks (
  item uuid not null references public.warmth_mini_items(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null check (kind ~ '^[a-z]{2,16}$'),
  value jsonb not null default 'true'::jsonb check (octet_length(value::text) <= 2000),
  at timestamptz not null default clock_timestamp(),
  primary key (item, kind, pid)
);
create index if not exists warmth_mini_marks_pid on public.warmth_mini_marks (pid);
create table if not exists public.warmth_mini_past (
  item uuid not null references public.warmth_mini_items(id) on delete cascade,
  ver integer not null,
  title text not null, body text not null, data jsonb not null,
  editor uuid, at timestamptz not null default clock_timestamp(),
  primary key (item, ver)
);
create table if not exists public.warmth_mini_blobs (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  author uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 120),
  mime text not null,
  size integer not null check (size between 1 and 720000),
  data text not null,
  at timestamptz not null default now()
);
create index if not exists warmth_mini_blobs_room on public.warmth_mini_blobs (room_id);

/* ---------- 規則表 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  -- 生活
  ('calendar', 'event',   'any', 'lead', 'lead', 'no', '{"join":{"size":300,"stale":["start","end","place"]},"like":{}}', false, false, 1500, 2000, 4000),
  ('todo',     'list',    'any', 'any',  'lead', 'no', '{}', false, false, 60, 500, 2000),
  ('todo',     'task',    'any', 'any',  'any',  'no', '{"done":{"size":60},"like":{}}', false, false, 3000, 2000, 4000),
  ('notes',    'page',    'any', 'any',  'lead', 'no', '{"like":{},"star":{}}', false, true, 600, 60000, 20000),
  ('table',    'sheet',   'any', 'any',  'lead', 'no', '{"star":{}}', false, true, 60, 2000, 20000),
  ('table',    'row',     'any', 'any',  'any',  'no', '{}', false, false, 5000, 2000, 12000),
  ('board',    'board',   'any', 'any',  'lead', 'no', '{"star":{}}', false, false, 60, 500, 4000),
  ('board',    'pin',     'any', 'any',  'any',  'no', '{"like":{}}', false, false, 3000, 4000, 4000),
  ('project',  'project', 'any', 'any',  'lead', 'no', '{"star":{}}', false, false, 80, 4000, 8000),
  ('project',  'card',    'any', 'any',  'any',  'no', '{"like":{}}', false, false, 4000, 8000, 12000),
  ('project',  'log',     'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 4000, 4000, 4000),
  ('files',    'folder',  'any', 'any',  'lead', 'no', '{}', false, false, 200, 200, 1000),
  ('files',    'file',    'any', 'lead', 'lead', 'no', '{"star":{},"like":{}}', false, false, 2000, 2000, 4000),
  ('poll',     'poll',    'any', 'lead', 'lead', 'no', '{"vote":{"size":300,"secret":"opt","close":true},"like":{}}', false, false, 600, 1000, 8000),
  ('faq',      'ask',     'any', 'lead', 'lead', 'no', '{"up":{},"star":{}}', false, false, 1000, 8000, 6000),
  ('faq',      'reply',   'any', 'author', 'lead', 'no', '{"up":{"who":"other"}}', false, false, 6000, 8000, 6000),
  ('study',    'room',    'any', 'any',  'lead', 'no', '{"here":{"size":300}}', false, false, 20, 500, 6000),
  ('study',    'log',     'any', 'author', 'author', 'no', '{"like":{}}', false, false, 5000, 500, 1000),
  ('study',    'deck',    'any', 'any',  'lead', 'no', '{"star":{}}', false, false, 100, 1000, 2000),
  ('study',    'word',    'any', 'any',  'any',  'no', '{"know":{"size":200}}', false, false, 5000, 1000, 2000),
  ('study',    'quiz',    'any', 'author', 'lead', 'no', '{"score":{"size":600}}', false, false, 500, 4000, 40000),
  ('forge',    'app',     'any', 'lead', 'lead', 'no', '{"like":{},"use":{"size":60}}', false, true, 60, 150000, 8000),
  ('forge',    'store',   'any', 'any',  'lead', 'no', '{}', false, false, 400, 500, 60000),
  ('flow',     'rule',    'lead', 'lead', 'lead', 'no', '{}', false, false, 60, 1000, 8000),
  ('flow',     'run',     'any', 'author', 'lead', 'no', '{}', false, false, 1000, 1000, 2000),
  -- 回憶
  ('memory',   'memory',  'any', 'any',  'any',  'no', '{"agree":{},"like":{}}', true, true, 2000, 4000, 6000),
  ('diary',    'book',    'any', 'lead', 'lead', 'no', '{"star":{}}', false, false, 40, 500, 4000),
  ('diary',    'entry',   'any', 'author', 'author', 'swap', '{"like":{},"seen":{}}', false, false, 5000, 12000, 8000),
  ('diary',    'note',    'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 10000, 1000, 1000),
  ('album',    'album',   'any', 'any',  'lead', 'no', '{"star":{}}', false, false, 200, 1000, 2000),
  ('album',    'photo',   'any', 'lead', 'lead', 'no', '{"like":{}}', false, false, 5000, 1000, 2000),
  ('album',    'note',    'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 10000, 500, 500),
  ('capsule',  'capsule', 'any', 'author', 'author', 'until', '{"like":{},"seen":{}}', false, false, 300, 12000, 6000),
  ('wish',     'wish',    'any', 'any',  'lead', 'no', '{"want":{},"like":{}}', false, false, 1000, 2000, 4000),
  ('travel',   'trip',    'any', 'any',  'lead', 'no', '{"star":{}}', false, false, 80, 4000, 8000),
  ('travel',   'stop',    'any', 'any',  'any',  'no', '{"like":{},"been":{}}', false, false, 3000, 2000, 4000),
  ('travel',   'cost',    'any', 'lead', 'lead', 'no', '{}', false, false, 3000, 500, 4000),
  ('travel',   'pack',    'any', 'any',  'any',  'no', '{"done":{}}', false, false, 1000, 200, 1000),
  ('travel',   'photo',   'any', 'lead', 'lead', 'no', '{"like":{}}', false, false, 2000, 1000, 2000),
  ('watch',    'film',    'any', 'any',  'lead', 'no', '{"score":{"size":300},"seen":{"size":100},"want":{}}', false, false, 2000, 2000, 6000),
  ('watch',    'note',    'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 6000, 2000, 1000),
  ('books',    'book',    'any', 'any',  'lead', 'no', '{"page":{"size":200},"score":{"size":200},"want":{}}', false, false, 2000, 2000, 4000),
  ('books',    'note',    'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 6000, 4000, 1000),
  ('clips',    'clip',    'any', 'lead', 'lead', 'no', '{"star":{},"like":{}}', false, false, 3000, 8000, 6000),
  ('collage',  'collage', 'any', 'any',  'lead', 'no', '{"like":{}}', false, false, 200, 1000, 40000),
  ('weekly',   'week',    'any', 'any',  'lead', 'no', '{"like":{},"agree":{}}', false, false, 600, 12000, 20000),
  ('yearbook', 'book',    'any', 'any',  'lead', 'no', '{"agree":{},"like":{}}', true, true, 60, 8000, 60000),
  ('trail',    'step',    'any', 'author', 'author', 'no', '{"like":{}}', false, false, 3000, 1000, 2000),
  ('farm',     'farm',    'any', 'any',  'lead', 'no', '{"like":{}}', false, false, 3, 1000, 20000),
  ('farm',     'plot',    'any', 'any',  'any',  'no', '{}', false, false, 200, 100, 1000),
  ('farm',     'log',     'any', 'author', 'author', 'no', '{}', false, false, 4000, 200, 600),
  ('pet',      'pet',     'any', 'any',  'lead', 'no', '{"like":{}}', false, false, 6, 1000, 12000),
  ('pet',      'care',    'any', 'author', 'author', 'no', '{}', false, false, 8000, 200, 600),
  ('nest',     'room',    'any', 'any',  'lead', 'no', '{"like":{}}', false, true, 12, 1000, 60000),
  ('nest',     'visit',   'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 2000, 500, 600),
  -- 玩
  ('tacit',    'round',   'any', 'lead', 'lead', 'no', '{"like":{}}', false, false, 1000, 500, 20000),
  ('tacit',    'answer',  'any', 'author', 'author', 'both', '{}', false, false, 6000, 2000, 6000),
  ('host',     'game',    'any', 'lead', 'lead', 'no', '{"here":{"size":200},"like":{}}', false, false, 300, 8000, 20000),
  ('host',     'turn',    'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 20000, 2000, 4000),
  ('music',    'deck',    'any', 'any',  'lead', 'no', '{"here":{"size":100}}', false, false, 12, 500, 8000),
  ('music',    'track',   'any', 'lead', 'lead', 'no', '{"like":{}}', false, false, 2000, 1000, 4000),
  ('cinema',   'show',    'any', 'any',  'lead', 'no', '{"here":{"size":100},"like":{}}', false, false, 300, 1000, 6000),
  ('cinema',   'note',    'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 10000, 300, 400),
  ('draw',     'canvas',  'any', 'any',  'lead', 'no', '{"like":{}}', false, false, 300, 500, 4000),
  ('draw',     'ink',     'any', 'author', 'lead', 'no', '{}', false, false, 30000, 20, 24000),
  ('cowrite',  'work',    'any', 'lead', 'lead', 'no', '{"star":{},"like":{}}', false, true, 200, 8000, 20000),
  ('cowrite',  'part',    'any', 'author', 'lead', 'no', '{"like":{},"pick":{}}', false, false, 10000, 12000, 12000),
  ('live',     'live',    'any', 'lead', 'lead', 'no', '{"here":{"size":200},"like":{}}', false, false, 300, 1000, 4000),
  -- 同好
  ('library',  'work',    'any', 'any',  'lead', 'no', '{"mine":{"size":600},"want":{}}', false, false, 5000, 2000, 6000),
  ('library',  'pitch',   'any', 'author', 'lead', 'no', '{"take":{"who":"other","size":300},"like":{}}', false, false, 2000, 4000, 4000),
  ('swap',     'round',   'any', 'lead', 'lead', 'no', '{"like":{}}', false, false, 400, 1000, 12000),
  ('swap',     'pick',    'any', 'author', 'author', 'both', '{"done":{"who":"other","size":600},"like":{}}', false, false, 4000, 4000, 12000),
  ('talk',     'topic',   'any', 'lead', 'lead', 'no', '{"star":{},"pass":{"size":100}}', false, false, 1000, 4000, 4000),
  ('talk',     'post',    'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 20000, 4000, 3000),
  ('arcade',   'round',   'any', 'lead', 'lead', 'no', '{"like":{}}', false, false, 2000, 500, 24000),
  ('arcade',   'score',   'any', 'author', 'author', 'no', '{"like":{}}', false, false, 10000, 500, 6000),
  ('ranking',  'year',    'any', 'lead', 'lead', 'no', '{"like":{}}', false, false, 60, 1000, 8000),
  ('ranking',  'ballot',  'any', 'author', 'author', 'close', '{}', false, false, 3000, 1000, 6000)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

/* ---------- 內部 ---------- */
-- 回傳小程式所在的主聊天室（頻道裡打開的小程式算主群的）。要寫入的時候，私聊兩個人還得是好友
create or replace function public.warmth_link__mini_room(p_room uuid, p_me uuid, p_write boolean default false) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare r public.warmth_link_rooms; peer uuid;
begin
  perform public.warmth_link__member(p_room, p_me);
  select * into r from public.warmth_link_rooms where id = p_room;
  if r.parent is not null then
    perform public.warmth_link__member(r.parent, p_me);
    select * into r from public.warmth_link_rooms where id = r.parent;
  end if;
  if p_write and r.kind = 'direct' then
    peer := case when r.a_id = p_me then r.b_id else r.a_id end;
    if public.warmth_link__is_blocked(p_me, peer) or not public.warmth_link__is_friend(p_me, peer) then
      raise exception 'LINK_NOT_FRIEND: 你們現在不是好友，這裡只能看，不能再改';
    end if;
  end if;
  return r.id;
end $$;

create or replace function public.warmth_link__mini_rev(p_room uuid) returns bigint
language sql volatile security definer set search_path = '' as $$
  insert into public.warmth_mini_rooms(room_id, rev) values (p_room, 1)
  on conflict (room_id) do update set rev = public.warmth_mini_rooms.rev + 1 returning rev
$$;

create or replace function public.warmth_link__mini_wake(p_room uuid, p_me uuid) returns void
language sql volatile security definer set search_path = '' as $$
  select public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p_room and user_id <> p_me), 'mini')
$$;

create or replace function public.warmth_link__mini_closed(i public.warmth_mini_items) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  if i.state in ('done', 'closed') then return true; end if;
  if coalesce(i.data ->> 'until', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}' then return false; end if;
  begin return (i.data ->> 'until')::timestamptz <= now(); exception when others then return false; end;   -- 沒有這一天（2 月 30 日）：當作沒有截止，不能讓整個聊天室都讀不到
end $$;

-- 誰改過內容：同步的資料裡不給
create or replace function public.warmth_link__mini_hands() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.hands := old.hands;
  if new.editor is not null and new.editor is distinct from new.author and new.editor <> all (old.hands) then new.hands := old.hands || new.editor; end if;
  return new;
end $$;
drop trigger if exists warmth_mini_hands on public.warmth_mini_items;
create trigger warmth_mini_hands before update on public.warmth_mini_items for each row
  when ((old.title, old.body, old.data) is distinct from (new.title, new.body, new.data)) execute function public.warmth_link__mini_hands();

-- 一層放進一層：不能繞成一圈，最多 50 層（同步的時候要一層一層往上問看不看得到）
create or replace function public.warmth_link__mini_tree() returns trigger
language plpgsql stable security definer set search_path = '' as $$
declare up uuid := new.parent; high integer := 1; low integer := 0;
begin
  while up is not null loop
    if up = new.id then raise exception 'LINK_BAD: 不能放進它自己裡面'; end if;
    high := high + 1; if high > 50 then raise exception 'LINK_LIMIT: 最多放 50 層'; end if;
    select parent into up from public.warmth_mini_items where id = up;
  end loop;
  if tg_op = 'UPDATE' then
    with recursive tree as (select id, 0 n from public.warmth_mini_items where parent = new.id union select c.id, t.n + 1 from public.warmth_mini_items c join tree t on c.parent = t.id where t.n < 50)
      select coalesce(max(n) + 1, 0) into low from tree;
    if high + low > 50 then raise exception 'LINK_LIMIT: 最多放 50 層'; end if;
  end if;
  return new;
end $$;
drop trigger if exists warmth_mini_tree on public.warmth_mini_items;
create trigger warmth_mini_tree before insert or update of parent on public.warmth_mini_items for each row when (new.parent is not null) execute function public.warmth_link__mini_tree();

-- 現在為什麼還看不到內容；看得到就回 null
create or replace function public.warmth_link__mini_seal(i public.warmth_mini_items, p_me uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare k public.warmth_mini_kinds; p public.warmth_mini_items; h text;
begin
  select * into k from public.warmth_mini_kinds where app = i.app and kind = i.kind;
  h := k.hide;
  if h = 'no' then return null; end if;
  if h = 'until' then return case when i.opens > now() then 'until' end; end if;
  if i.author = p_me then return null; end if;
  if i.parent is not null then select * into p from public.warmth_mini_items where id = i.parent; end if;
  if h = 'close' then return case when public.warmth_link__mini_closed(p) then null else 'close' end; end if;
  if h = 'swap' then
    if p.data ->> 'mode' is distinct from 'swap' then return null; end if;
    h := 'both';
  end if;
  return case when p.id is not null and public.warmth_link__mini_closed(p) then null
    when exists (select from public.warmth_mini_items x where x.room_id = i.room_id and x.app = i.app and x.kind = i.kind and x.author = p_me
      and x.parent is not distinct from i.parent and x.slot = i.slot and not x.gone) then null else 'both' end;
end $$;

create or replace function public.warmth_link__mini_secret(i public.warmth_mini_items, m jsonb) returns boolean
language sql stable set search_path = '' as $$
  select case m ->> 'secret' when 'yes' then true when 'opt' then coalesce(i.data ->> 'secret', '') = 'true' when 'late' then not public.warmth_link__mini_closed(i) else false end
$$;

create or replace function public.warmth_link__mini_json(i public.warmth_mini_items, p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare seal text := public.warmth_link__mini_seal(i, p_me); pol jsonb; open_ jsonb := '[]'; hush jsonb := '{}'; k text; m jsonb;
begin
  if i.gone then return jsonb_build_object('id', i.id, 'app', i.app, 'kind', i.kind, 'rev', i.rev, 'gone', true); end if;
  select marks into pol from public.warmth_mini_kinds where app = i.app and kind = i.kind;
  for k, m in select * from jsonb_each(pol) loop
    if public.warmth_link__mini_secret(i, m) then
      hush := hush || jsonb_build_object(k, (select jsonb_build_object('n', count(*), 'mine', (select value from public.warmth_mini_marks where item = i.id and kind = k and pid = p_me),
          'tally', case when m ->> 'secret' <> 'late' then (select coalesce(jsonb_object_agg(o, c), '{}'::jsonb) from (
              select o, count(*) c from public.warmth_mini_marks v cross join lateral jsonb_array_elements_text(case when jsonb_typeof(v.value -> 'o') = 'array' then v.value -> 'o' else '[]'::jsonb end) o
              where v.item = i.id and v.kind = k group by o) t) end) from public.warmth_mini_marks where item = i.id and kind = k));
    else
      open_ := open_ || (select coalesce(jsonb_agg(jsonb_build_object('p', pid, 'k', kind, 'v', value, 'at', at) order by at), '[]'::jsonb) from public.warmth_mini_marks where item = i.id and kind = k);
    end if;
  end loop;
  return jsonb_strip_nulls(jsonb_build_object('id', i.id, 'app', i.app, 'kind', i.kind, 'author', i.author, 'parent', i.parent, 'slot', nullif(i.slot, ''),
      'state', nullif(i.state, ''), 'due', i.due, 'opens', i.opens, 'duty', i.duty, 'editor', i.editor, 'sealed', seal))
    || jsonb_build_object('pos', i.pos, 'rev', i.rev, 'ver', i.ver, 'made', i.made, 'changed', i.changed, 'marks', open_,
      'title', case when seal is null or seal = 'until' then i.title else '' end,
      'body', case when seal is null then i.body else '' end,
      'data', case when seal is null then i.data when seal = 'until' then jsonb_strip_nulls(jsonb_build_object('wax', i.data -> 'wax', 'to', i.data -> 'to')) else '{}'::jsonb end)
    || case when hush = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('hush', hush) end
    || case when i.vault is not null and i.state = 'done' then jsonb_build_object('vault', i.vault) else '{}'::jsonb end;
end $$;

create or replace function public.warmth_link__mini_may(i public.warmth_mini_items, p_rule text, p_room uuid, p_me uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_rule when 'any' then true when 'author' then i.author = p_me
    when 'duty' then coalesce(i.author = p_me or i.duty = p_me, false) or public.warmth_link__lead(p_room, p_me)
    else coalesce(i.author = p_me, false) or public.warmth_link__lead(p_room, p_me) end
$$;

/* ---------- 給 App 用 ---------- */
drop function if exists public.warmth_link_mini(uuid, text, bigint);
-- 從 p_since 之後變過的東西。p_app 空白＝這個聊天室的全部小程式。
-- 回傳 json（不是 jsonb）：一頁四百件，少把整份搬兩次，快一半
create or replace function public.warmth_link_mini(p_room uuid, p_app text default null, p_since bigint default 0) returns json
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me); out json; n integer; last_ bigint; top_ bigint; wiped_ bigint;
begin
  select coalesce(max(rev), 0), coalesce(max(wiped), 0) into top_, wiped_ from public.warmth_mini_rooms where room_id = rid;
  select coalesce(json_agg(public.warmth_link__mini_json(x, me) order by x.rev), '[]'::json), count(*), max(x.rev) into out, n, last_ from (
    select i.* from public.warmth_mini_items i where i.room_id = rid and (p_app is null or i.app = p_app) and i.rev > coalesce(p_since, 0)
      and (p_since > 0 or not i.gone)
      and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = i.author)
     order by i.rev fetch first 400 rows with ties) x;   -- 同一次動作會讓好幾個東西有同一個 rev：剛好卡在邊界也要整批給完
  return json_build_object('room', rid, 'items', out, 'more', n >= 400, 'rev', case when n >= 400 then last_ else top_ end, 'now', now(), 'lead', public.warmth_link__lead(rid, me), 'wiped', wiped_,
    -- 我封鎖的人變了，手機裡那一份也要整個重新拿：封鎖後他寫的要收掉、解除後那段時間的要補回來
    'veil', (select coalesce(left(md5(string_agg(b.blocked_id::text, ',' order by b.blocked_id)), 10), '') from public.warmth_link_blocks b where b.user_id = me));
end $$;

create or replace function public.warmth_link_mini_get(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', now(), 'items', coalesce(jsonb_agg(public.warmth_link__mini_json(i, me.id) || jsonb_build_object('room', i.room_id)), '[]'::jsonb))
  from (select public.warmth_link__me() id offset 0) me join public.warmth_mini_items i on i.id = any (p_ids[1:60])
    and exists (select from public.warmth_link_members m where m.room_id = i.room_id and m.user_id = me.id)
    and not exists (select from public.warmth_link_blocks b where b.user_id = me.id and b.blocked_id = i.author)
$$;

-- 新增或修改。p_ver＝我看到的版本；對不上就回最新內容，不蓋掉別人的修改
create or replace function public.warmth_link_mini_put(p_room uuid, p_app text, p_kind text, p_id uuid, p_item jsonb, p_ver integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); k public.warmth_mini_kinds; i public.warmth_mini_items; o public.warmth_mini_items;
  p jsonb := coalesce(p_item, '{}'::jsonb); fresh boolean := false; up public.warmth_mini_items; v bigint; mk text; pol jsonb; touched text[];
begin
  if p_id is null or jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 內容的格式不對'; end if;
  select * into k from public.warmth_mini_kinds where app = p_app and kind = p_kind;
  if k.app is null then raise exception 'LINK_BAD: 這個版本還沒有這種內容'; end if;
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);   -- 同一個聊天室的寫入排隊，rev 的順序就是完成的順序
  select * into i from public.warmth_mini_items where id = p_id for update;
  if i.id is null then
    if p_ver is not null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
    if k.post = 'lead' and not public.warmth_link__lead(rid, me) then raise exception 'LINK_FORBIDDEN: 只有管理者可以新增'; end if;
    if (select count(*) from public.warmth_mini_items where room_id = rid and app = p_app and kind = p_kind and not gone) >= k.most then raise exception 'LINK_LIMIT: 這裡已經放滿了（% 個），先整理一下', k.most; end if;
    fresh := true;
    i.id := p_id; i.room_id := rid; i.app := p_app; i.kind := p_kind; i.author := me; i.slot := ''; i.title := ''; i.body := ''; i.data := '{}'; i.state := ''; i.pos := 0; i.ver := 0;
    i.made := clock_timestamp(); i.gone := false;
  else
    if i.room_id <> rid or i.app <> p_app or i.kind <> p_kind then raise exception 'LINK_FORBIDDEN: 這個東西不屬於這裡'; end if;
    if i.gone then raise exception 'LINK_GONE: 這個已經被刪掉了'; end if;
    if p_ver is null then return jsonb_build_object('item', public.warmth_link__mini_json(i, me), 'again', true); end if;   -- 重送同一筆新增
    if p_ver <> i.ver then return jsonb_build_object('item', public.warmth_link__mini_json(i, me), 'conflict', true); end if;
    if not public.warmth_link__mini_may(i, k.edit, rid, me) then raise exception 'LINK_FORBIDDEN: 你不能改這一個'; end if;
    if k.hide = 'until' then raise exception 'LINK_TOO_LATE: 封起來之後就不能再改了，可以刪掉重寫一封'; end if;
  end if;
  o := i;
  if p ? 'title' then i.title := left(btrim(regexp_replace(coalesce(p ->> 'title', ''), '[[:cntrl:]]+', ' ', 'g')), 120); end if;
  if p ? 'body' then i.body := coalesce(p ->> 'body', ''); end if;
  if jsonb_typeof(p -> 'data') = 'object' then i.data := jsonb_strip_nulls(i.data || (p -> 'data')); end if;
  if p ? 'state' then i.state := left(coalesce(p ->> 'state', ''), 40); end if;
  begin
    if p ? 'due' then i.due := (p ->> 'due')::timestamptz; end if;
    if p ? 'opens' then i.opens := (p ->> 'opens')::timestamptz; end if;
    if p ? 'duty' then i.duty := (p ->> 'duty')::uuid; end if;
    if p ? 'pos' then i.pos := coalesce((p ->> 'pos')::double precision, 0); end if;
    if fresh or p ? 'parent' then i.parent := (p ->> 'parent')::uuid; end if;
    -- 'infinity'、'NaN' 也轉得過去，但是重複的待辦會一直往後數、停不下來
    if i.due not between '1000-01-01' and '3000-01-01' or i.opens not between '1000-01-01' and '3000-01-01' or abs(i.pos) > 1e15 then raise exception 'x'; end if;
  exception when others then raise exception 'LINK_BAD: 日期或編號的格式不對'; end;
  if fresh and p ? 'slot' then i.slot := left(coalesce(p ->> 'slot', ''), 40); end if;
  if length(i.body) > k.body then raise exception 'LINK_TOO_BIG: 內文最多 % 字', k.body; end if;
  if octet_length(i.data::text) > k.data then raise exception 'LINK_TOO_BIG: 內容太多了，拆成幾個再存'; end if;
  perform public.warmth_link__safe(i.title || ' ' || left(i.body, 20000));
  if i.duty is not null and not exists (select from public.warmth_link_members where room_id = rid and user_id = i.duty) then raise exception 'LINK_BAD: 負責的人不在這個聊天裡'; end if;
  if i.parent is not null then
    select * into up from public.warmth_mini_items where id = i.parent and room_id = rid and app = p_app and not gone;
    if up.id is null or up.id = i.id then raise exception 'LINK_GONE: 上一層已經不在了'; end if;
    if fresh and public.warmth_link__mini_closed(up) and up.state in ('done', 'closed') and k.hide in ('both', 'close') then raise exception 'LINK_TOO_LATE: 這一輪已經結束了'; end if;
  end if;
  if k.hide = 'until' and (i.opens is null or i.opens < now() + interval '1 minute' or i.opens > now() + interval '20 years') then raise exception 'LINK_BAD: 打開的時間要在未來，最長 20 年'; end if;
  if fresh and k.hide in ('both', 'swap', 'close') and exists (select from public.warmth_mini_items x where x.room_id = rid and x.app = p_app and x.kind = p_kind and x.author = me
      and x.parent is not distinct from i.parent and x.slot = i.slot and not x.gone) then raise exception 'LINK_ALREADY: 這一格你已經寫過了'; end if;
  i.rev := v; i.ver := i.ver + 1; i.changed := clock_timestamp(); i.editor := me;
  if fresh then
    insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, slot, title, body, data, state, due, opens, duty, pos, rev, ver, made, changed, editor)
      values (i.id, i.room_id, i.app, i.kind, i.author, i.parent, i.slot, i.title, i.body, i.data, i.state, i.due, i.opens, i.duty, i.pos, i.rev, i.ver, i.made, i.changed, i.editor);
    insert into public.warmth_mini_apps(room_id, app, adder, pos) values (rid, p_app, me, (select count(*) from public.warmth_mini_apps where room_id = rid)) on conflict do nothing;
    -- 我也寫了，對方那一格就能打開：讓兩邊都重新拿一次
    if k.hide in ('both', 'swap') then
      update public.warmth_mini_items set rev = v where room_id = rid and app = p_app and kind = p_kind and parent is not distinct from i.parent and slot = i.slot and not gone;
    end if;
  else
    if k.history and (o.title, o.body, o.data) is distinct from (i.title, i.body, i.data)
      and not exists (select from public.warmth_mini_past where item = i.id and editor is not distinct from o.editor and at > clock_timestamp() - interval '2 minutes' and me is not distinct from o.editor) then
      insert into public.warmth_mini_past(item, ver, title, body, data, editor) values (i.id, o.ver, o.title, o.body, o.data, o.editor) on conflict do nothing;
      delete from public.warmth_mini_past where item = i.id and ver not in (select ver from public.warmth_mini_past where item = i.id order by ver desc limit 20);
    end if;
    update public.warmth_mini_items set parent = i.parent, title = i.title, body = i.body, data = i.data, state = i.state, due = i.due, opens = i.opens, duty = i.duty, pos = i.pos,
      rev = i.rev, ver = i.ver, changed = i.changed, editor = i.editor where id = i.id;
    if o.state is distinct from i.state then update public.warmth_mini_items c set rev = v from public.warmth_mini_kinds ck
      where c.parent = i.id and ck.app = c.app and ck.kind = c.kind and ck.hide in ('both', 'swap', 'close') and not c.gone; end if;
  end if;
  -- 時間改了，之前的回覆標成舊的；內容改了，之前的同意要重來
  for mk, pol in select * from jsonb_each(k.marks) loop
    if not fresh and pol ? 'stale' then
      select array_agg(x) into touched from jsonb_array_elements_text(pol -> 'stale') x where (o.data -> x) is distinct from (i.data -> x) or (x = 'start' and o.due is distinct from i.due);
      if touched is not null then update public.warmth_mini_marks set value = value || '{"stale":true}' where item = i.id and kind = mk and jsonb_typeof(value) = 'object' and pid <> me; end if;
    end if;
  end loop;
  if k.agree and (fresh or (o.title, o.body, o.data) is distinct from (i.title, i.body, i.data)) then
    delete from public.warmth_mini_marks where item = i.id and kind = 'agree';
    insert into public.warmth_mini_marks(item, pid, kind) values (i.id, me, 'agree') on conflict do nothing;
  end if;
  perform public.warmth_link__mini_wake(rid, me);
  select * into i from public.warmth_mini_items where id = i.id;
  return jsonb_build_object('item', public.warmth_link__mini_json(i, me));
end $$;

create or replace function public.warmth_link_mini_drop(p_id uuid, p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; k public.warmth_mini_kinds; rid uuid; v bigint; lead_ boolean;
begin
  select * into i from public.warmth_mini_items where id = p_id;
  if i.id is null then return jsonb_build_object('gone', true); end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true); lead_ := public.warmth_link__lead(rid, me);
  if coalesce(current_setting('warmth.batch', true), '') <> 'on' then perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下'); end if;   -- 一次刪很多張照片的那支自己算次數
  v := public.warmth_link__mini_rev(rid);
  select * into i from public.warmth_mini_items where id = p_id for update;
  select * into k from public.warmth_mini_kinds where app = i.app and kind = i.kind;
  if not public.warmth_link__mini_may(i, k.lose, rid, me) and not (p_back and i.editor = me) then raise exception 'LINK_FORBIDDEN: 只有寫的人或管理者可以刪除'; end if;
  if p_back and not i.gone then return jsonb_build_object('gone', false); end if;   -- 沒刪掉的不用復原：不然開討論的人對自己那一間按復原，會把別人自己收回的發言放出來
  if p_back and i.changed < now() - interval '30 days' then raise exception 'LINK_GONE: 超過 30 天，已經不能復原'; end if;
  if p_back and i.pulled = 2 then raise exception 'LINK_FORBIDDEN: 這個因為檢舉被移除了，不能復原'; end if;
  if p_back and i.pulled = 1 and not lead_ then raise exception 'LINK_FORBIDDEN: 管理者刪掉的，只有管理者可以復原'; end if;
  with recursive tree as (select id from public.warmth_mini_items where id = i.id union select c.id from public.warmth_mini_items c join tree t on c.parent = t.id)
    update public.warmth_mini_items x set gone = not p_back, rev = v, editor = me, changed = case when p_back then x.changed else clock_timestamp() end, pulled = case when not p_back and lead_ and x.author is distinct from me then 1 else 0 end from tree
      where x.id = tree.id and x.gone = p_back and (not p_back or x.changed >= i.changed and (x.pulled = 0 or x.pulled = 1 and lead_));
  if k.hide in ('both', 'swap') then
    update public.warmth_mini_items set rev = v where room_id = rid and app = i.app and kind = i.kind and parent is not distinct from i.parent and slot = i.slot;
  end if;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('gone', not p_back);
end $$;

-- 投票、報名、按讚、同意、評分。p_value 傳 null 就是取消
create or replace function public.warmth_link_mini_mark(p_id uuid, p_kind text, p_value jsonb default 'true'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; pol jsonb; rid uuid; v bigint; n integer; wipe boolean := p_value is null or p_value in ('null'::jsonb, 'false'::jsonb);
begin
  select * into i from public.warmth_mini_items where id = p_id and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  select marks -> p_kind into pol from public.warmth_mini_kinds where app = i.app and kind = i.kind;
  if pol is null then raise exception 'LINK_BAD: 這裡不能這樣標記'; end if;
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  select * into i from public.warmth_mini_items where id = p_id and not gone for update;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  if public.warmth_link__mini_seal(i, me) is not null then raise exception 'LINK_FORBIDDEN: 還不能打開'; end if;
  if pol ->> 'who' = 'other' and i.author = me then raise exception 'LINK_FORBIDDEN: 這是要留給對方按的'; end if;
  if pol ->> 'close' = 'true' and public.warmth_link__mini_closed(i) then raise exception 'LINK_TOO_LATE: 已經截止了'; end if;
  if not wipe then
    if octet_length(p_value::text) > coalesce((pol ->> 'size')::integer, 40) then raise exception 'LINK_TOO_BIG: 內容太長了'; end if;
    perform public.warmth_link__safe(p_value::text);
    if p_kind = 'vote' then
      n := case when jsonb_typeof(i.data -> 'options') = 'array' then jsonb_array_length(i.data -> 'options') else 0 end;
      if jsonb_typeof(p_value -> 'o') is distinct from 'array' or jsonb_array_length(p_value -> 'o') not between 1 and greatest(1, case when i.data ->> 'many' = 'true' then n else 1 end)
        or exists (select from jsonb_array_elements(p_value -> 'o') x where jsonb_typeof(x) <> 'number' or x::text !~ '^[0-9]{1,3}$' or x::text::integer >= n)
        or (select count(distinct x) from jsonb_array_elements(p_value -> 'o') x) <> jsonb_array_length(p_value -> 'o') then raise exception 'LINK_BAD: 選項不對，重新整理一下再投'; end if;
      p_value := jsonb_build_object('o', p_value -> 'o');
    end if;
    insert into public.warmth_mini_marks(item, pid, kind, value) values (i.id, me, p_kind, p_value)
      on conflict (item, kind, pid) do update set value = excluded.value, at = clock_timestamp();
  else
    delete from public.warmth_mini_marks where item = i.id and pid = me and kind = p_kind;
  end if;
  update public.warmth_mini_items set rev = v where id = i.id returning * into i;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('item', public.warmth_link__mini_json(i, me));
end $$;

create or replace function public.warmth_link_mini_past(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items;
begin
  select * into i from public.warmth_mini_items where id = p_id and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  perform public.warmth_link__mini_room(i.room_id, me);
  if public.warmth_link__mini_seal(i, me) is not null then raise exception 'LINK_FORBIDDEN: 還不能打開'; end if;
  return jsonb_build_object('past', (select coalesce(jsonb_agg(jsonb_build_object('ver', ver, 'title', title, 'body', body, 'data', data, 'editor', editor, 'at', at) order by ver desc), '[]'::jsonb)
    from public.warmth_mini_past where item = i.id));
end $$;

/* ---------- 圖片與錄音 ---------- */
create or replace function public.warmth_link_mini_blob_put(p_room uuid, p_id uuid, p_data text, p_name text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); v_mime text; v_size integer; total bigint;
begin
  v_mime := substring(p_data from '^data:((?:image/(?:png|jpeg|webp|gif)|audio/(?:webm|mp4|mpeg|ogg|aac|wav)|application/pdf|text/plain|text/markdown))(?:;[a-z0-9=._-]+)*;base64,[A-Za-z0-9+/]+=*$');
  if p_id is null or v_mime is null then raise exception 'LINK_BAD: 不支援這種檔案'; end if;
  v_size := octet_length(p_data);
  if v_size > 720000 then raise exception 'LINK_TOO_BIG: 檔案太大，壓縮之後再放'; end if;
  if exists (select from public.warmth_mini_blobs where id = p_id and room_id = rid and author = me) then return jsonb_build_object('id', p_id); end if;
  perform public.warmth_link__hit(me, 'blob', 200, interval '1 day', '今天放的圖片已經到上限，明天再放');
  perform public.warmth_link__mini_rev(rid);
  update public.warmth_mini_rooms set bytes = bytes + v_size where room_id = rid returning bytes into total;
  perform public.warmth_link__fits('room', total - v_size, v_size, '這個聊天室的照片空間滿了（%s MB），先刪掉一些');
  insert into public.warmth_mini_blobs(id, room_id, author, name, mime, size, data) values (p_id, rid, me, public.warmth_link__line(p_name, 120), v_mime, v_size, p_data);
  return jsonb_build_object('id', p_id);
end $$;

-- 檔案不管怎麼消失（自己刪、註銷、每天清理），占用的空間都要還回去
create or replace function public.warmth_link__mini_free() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.warmth_mini_rooms set bytes = greatest(0, bytes - old.size) where room_id = old.room_id;
  return null;
end $$;
drop trigger if exists warmth_mini_free on public.warmth_mini_blobs;
create trigger warmth_mini_free after delete on public.warmth_mini_blobs for each row execute function public.warmth_link__mini_free();

create or replace function public.warmth_link_mini_blob(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_mini_blobs;
begin
  select * into b from public.warmth_mini_blobs where id = p_id;
  if b.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個檔案'; end if;
  perform public.warmth_link__mini_room(b.room_id, me);
  return jsonb_build_object('id', b.id, 'name', b.name, 'mime', b.mime, 'data', b.data);
end $$;

create or replace function public.warmth_link_mini_blob_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_mini_blobs;
begin
  select * into b from public.warmth_mini_blobs where id = p_id for update;
  if b.id is null then return jsonb_build_object('gone', true); end if;
  perform public.warmth_link__mini_room(b.room_id, me);
  if b.author <> me and not public.warmth_link__lead(b.room_id, me) then raise exception 'LINK_FORBIDDEN: 只有放的人或管理者可以刪除'; end if;
  delete from public.warmth_mini_blobs where id = b.id;
  return jsonb_build_object('gone', true);
end $$;

/* ---------- 裝了哪些小程式、分享到聊天、跨聊天室的行程 ---------- */
create or replace function public.warmth_link_mini_apps(p_room uuid, p_action text default 'list', p_app text default null, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, p_action <> 'list');
begin
  if p_action <> 'list' then
    if not exists (select from public.warmth_mini_kinds where app = p_app) then raise exception 'LINK_BAD: 沒有這個小程式'; end if;
    if p_action = 'add' then
      if not public.warmth_link__may(rid, me, 'mini') then raise exception 'LINK_FORBIDDEN: 你現在不能在這裡新增小程式'; end if;   -- 被禁言、身分組關掉小程式的人
      insert into public.warmth_mini_apps(room_id, app, adder, pos) values (rid, p_app, me, (select count(*) from public.warmth_mini_apps where room_id = rid)) on conflict do nothing;
    elsif not public.warmth_link__lead(rid, me) then raise exception 'LINK_FORBIDDEN: 只有管理者可以調整小程式';
    elsif p_action = 'remove' then delete from public.warmth_mini_apps where room_id = rid and app = p_app;   -- 只收起入口，資料留著，重新加回來就看得到
    elsif p_action = 'config' then update public.warmth_mini_apps set config = jsonb_strip_nulls(config || p_data) where room_id = rid and app = p_app;
    elsif p_action = 'order' then update public.warmth_mini_apps a set pos = x.n from (select value #>> '{}' app, ordinality n from jsonb_array_elements(p_data -> 'apps') with ordinality) x where a.room_id = rid and a.app = x.app;
    else raise exception 'LINK_BAD: 沒有這個操作'; end if;
    perform public.warmth_link__mini_wake(rid, me);
  end if;
  return jsonb_build_object('room', rid, 'lead', public.warmth_link__lead(rid, me), 'bytes', coalesce((select bytes from public.warmth_mini_rooms where room_id = rid), 0),
    'apps', (select coalesce(jsonb_agg(jsonb_build_object('app', a.app, 'pos', a.pos, 'config', a.config, 'at', a.at,
        'n', (select count(*) from public.warmth_mini_items i where i.room_id = rid and i.app = a.app and not i.gone),
        'last', (select max(changed) from public.warmth_mini_items i where i.room_id = rid and i.app = a.app and not i.gone)) order by a.pos, a.at), '[]'::jsonb)
      from public.warmth_mini_apps a where a.room_id = rid));
end $$;

create or replace function public.warmth_link_mini_share(p_room uuid, p_app text, p_item uuid default null, p_title text default '', p_client text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); i public.warmth_mini_items; m public.warmth_link_messages; s text := public.warmth_link__line(p_title, 60);
begin
  if not exists (select from public.warmth_mini_kinds where app = p_app) then raise exception 'LINK_BAD: 沒有這個小程式'; end if;
  if p_client is not null then
    select * into m from public.warmth_link_messages where room_id = p_room and sender_id = me and client_id = p_client;
    if m.id is not null then return public.warmth_link__mj(m); end if;
  end if;
  if p_item is not null then
    select * into i from public.warmth_mini_items where id = p_item and room_id = rid and app = p_app and not gone;
    if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
    -- 卡片是整個聊天室都看得到的：只要還有一個人那裡蓋著，標題就不貼出去（畫面會把標題一起帶來，也一樣換掉）。封到某一天的膠囊，標題本來就看得到
    if btrim(i.title) <> '' and exists (select from public.warmth_link_members x where x.room_id = rid and coalesce(public.warmth_link__mini_seal(i, x.user_id), 'until') <> 'until') then
      if strpos(s, public.warmth_link__line(i.title, 60)) > 0 then s := ''; end if;
    elsif s = '' and public.warmth_link__mini_seal(i, me) is null then s := left(i.title, 60); end if;
  end if;
  if s = '' then s := '一起打開看看'; end if;
  -- 卡片也是一則訊息：對方關掉我的訊息，就跟一般訊息一樣送不到
  if exists (select from public.warmth_link_rooms r join public.warmth_link_friends f on f.user_id = case when r.a_id = me then r.b_id else r.a_id end and f.friend_id = me
      where r.id = p_room and r.kind = 'direct' and not f.messages_on) then raise exception 'LINK_NOT_FRIEND: 對方現在不收訊息'; end if;
  perform public.warmth_link__safe(s);
  perform public.warmth_link__hit(me, 'send', 30, interval '1 minute', '發得太快了，等一下再發');
  m := public.warmth_link__post(p_room, me, 'activity', s, jsonb_strip_nulls(jsonb_build_object('type', 'mini', 'activity', coalesce(p_item::text, p_app), 'app', p_app, 'kind', i.kind, 'item', p_item)), p_client, s);
  return public.warmth_link__mj(m);
end $$;

-- 我所有聊天室裡的活動與指派給我的待辦：給行事曆與桌面小組件
create or replace function public.warmth_link_mini_mine(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', now(), 'items', coalesce(jsonb_agg(x.j order by x.due), '[]'::jsonb)) from (
    select i.due, jsonb_build_object('id', i.id, 'room', i.room_id, 'app', i.app, 'kind', i.kind, 'title', i.title, 'due', i.due, 'state', i.state, 'mine', i.duty = me.id,
        'data', jsonb_strip_nulls(jsonb_build_object('end', i.data -> 'end', 'allDay', i.data -> 'allDay', 'place', i.data -> 'place', 'repeat', i.data -> 'repeat')),
        'answer', (select value ->> 's' from public.warmth_mini_marks where item = i.id and kind = 'join' and pid = me.id),
        'name', case when r.kind = 'group' then r.name else public.warmth_link__called(me.id, r.id, case when r.a_id = me.id then r.b_id else r.a_id end) end) j
      from (select public.warmth_link__me() id offset 0) me join public.warmth_link_members m on m.user_id = me.id join public.warmth_link_rooms r on r.id = m.room_id
        join public.warmth_mini_items i on i.room_id = r.id and not i.gone and i.due is not null
          and ((i.app = 'calendar' and i.kind = 'event' and i.state <> 'canceled' and (i.data ->> 'repeat' is not null or i.due between p_from - interval '7 days' and p_to))
            or (i.app = 'todo' and i.kind = 'task' and i.duty = me.id and i.state <> 'done' and i.due < p_to))
     where not exists (select from public.warmth_link_blocks b where b.user_id = me.id and b.blocked_id = i.author)
     order by i.due limit 400) x
$$;

-- 一段時間的統計，只有數量沒有內容：共同週報、足跡、年度回顧
create or replace function public.warmth_link_mini_stats(p_room uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me);
begin
  if p_to - p_from > interval '400 days' then raise exception 'LINK_BAD: 一次最多統計 400 天'; end if;
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object('app', app, 'kind', kind, 'by', author, 'n', n)), '[]'::jsonb) from (
        select app, kind, author, count(*) n from public.warmth_mini_items where room_id = rid and not gone and made >= p_from and made < p_to group by 1, 2, 3) x),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'kind', k, 'by', s, 'n', n) order by d), '[]'::jsonb) from (
        select (created_at at time zone 'Asia/Taipei')::date d, kind k, sender_id s, count(*) n from public.warmth_link_messages
         where room_id = rid and recalled_at is null and kind <> 'system' and created_at >= p_from and created_at < p_to group by 1, 2, 3) x),
    'first', (select created_at from public.warmth_link_messages where room_id = rid order by id limit 1));
end $$;

/* ---------- 匯出資料 ---------- */
-- 這樣東西現在的樣子，是不是他看過的：人還在那個聊天室、最後一次是他自己改的，或他最後碰它（p_at）之後就沒有再被改過
create or replace function public.warmth_link__mini_seen(p_me uuid, i public.warmth_mini_items, p_at timestamptz default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(i.editor = p_me, i.author = p_me, false) or coalesce(i.changed <= p_at, false) or exists (select from public.warmth_link_members where room_id = i.room_id and user_id = p_me)
$$;
-- 他寫的東西。已經離開的聊天室、之後又被別人改過的，只給他自己最後寫的那一版；時間、狀態那幾格沒有留舊的，就空著
create or replace function public.warmth_link__mini_wrote(p_me uuid, p_apps text[]) returns setof public.warmth_mini_items
language plpgsql stable security definer set search_path = '' as $$
declare i public.warmth_mini_items; o public.warmth_mini_past;
begin
  for i in select * from public.warmth_mini_items where author = p_me and app = any (p_apps) and not gone loop
    if not public.warmth_link__mini_seen(p_me, i) then
      select * into o from public.warmth_mini_past where item = i.id and editor = p_me order by ver desc limit 1;
      continue when not found;
      i.title := o.title; i.body := o.body; i.data := o.data; i.changed := o.at; i.state := ''; i.slot := ''; i.due := null; i.duty := null;
    end if;
    return next i;
  end loop;
end $$;

/* ---------- 註銷與清理 ---------- */
-- 哪些聊天室的小程式裡有他寫的或標記過的東西（固定順序：好幾個一起鎖的時候不會互相等）
create or replace function public.warmth_link__mini_mine_in(p uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.r order by x.r), '{}') from (select room_id r from public.warmth_mini_items where author = p
    union select i.room_id from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item where m.pid = p) x
$$;
create or replace function public.warmth_link__mini_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  -- 自己寫的東西跟著帳號刪掉；底下有別人內容的（旅行、看板），不管隔幾層都只拿掉作者，不連累別人
  with recursive keep as (
      select p.id, p.parent from public.warmth_mini_items p where p.author = old.id and exists (select from public.warmth_mini_items c where c.parent = p.id and c.author is distinct from old.id)
      union select p.id, p.parent from keep k join public.warmth_mini_items p on p.id = k.parent and p.author = old.id)
    delete from public.warmth_mini_items i where i.author = old.id and i.id not in (select id from keep);
  delete from public.warmth_mini_past h using public.warmth_mini_items i where i.id = h.item and i.author = old.id;   -- 留下來的只有標題，舊版本裡他寫的字也要拿掉
  update public.warmth_mini_items set author = null, body = '' where author = old.id;
  foreach r in array coalesce(nullif(current_setting('warmth.leave_in', true), ''), '{}')::uuid[] loop perform public.warmth_link__mini_wake(r, old.id); end loop;
  return old;
end $$;
-- 名字排在最前面：先說「現在是註銷」，內容的檢查（已經結束的投票不能改…）才不會把刪帳號擋下來
create or replace function public.warmth_link__mini_leaving() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r uuid; v bigint; rooms_ uuid[] := public.warmth_link__mini_mine_in(old.id);
begin
  perform set_config('warmth.leave', 'on', true), set_config('warmth.leave_in', rooms_::text, true);
  -- 他寫的、標記過的等一下就直接不見了：別人手機裡的那一份要整個重新拿。先鎖這裡、之後才動聊天室，和平常寫東西的順序一樣，才不會互相等
  foreach r in array rooms_ loop v := public.warmth_link__mini_rev(r); update public.warmth_mini_rooms set wiped = v where room_id = r; end loop;
  return old;
end $$;
drop trigger if exists a_warmth_leaving on public.warmth_link_profiles;
create trigger a_warmth_leaving before delete on public.warmth_link_profiles for each row execute function public.warmth_link__mini_leaving();
drop trigger if exists warmth_mini_leave on public.warmth_link_profiles;
create trigger warmth_mini_leave before delete on public.warmth_link_profiles for each row execute function public.warmth_link__mini_leave();

-- 這個聊天室的內容（含最近刪除、舊版本、設定）提到的所有編號。清檔案時整個聊天室只看一遍：一個檔案從頭找一遍的話，
-- 幾百個檔案配上幾十 MB 的文字要跑好幾分鐘，會被切斷，每天的清理就永遠做不完
create or replace function public.warmth_link__mini_refs(p_room uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct m[1]::uuid), '{}') from (
      select data::text || ' ' || body t from public.warmth_mini_items where room_id = p_room
      union all select h.data::text || ' ' || h.body from public.warmth_mini_past h join public.warmth_mini_items i on i.id = h.item where i.room_id = p_room
      union all select config::text from public.warmth_mini_apps where room_id = p_room) x
    cross join lateral regexp_matches(x.t, '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', 'g') m
$$;
create or replace function public.warmth_link__mini_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer; r uuid; dead uuid[] := '{}'; t0 timestamptz := clock_timestamp();
begin
  delete from public.warmth_mini_items where gone and changed < now() - interval '30 days';
  get diagnostics n = row_count;
  delete from public.warmth_mini_items where app = 'study' and kind = 'log' and made < now() - interval '400 days';
  delete from public.warmth_mini_items where app = 'pet' and kind = 'care' and made < now() - interval '120 days';
  -- 沒有任何內容（含舊版本、設定）還提到的檔案。只看放了超過兩天的：剛上傳、內容還沒存好的不能動。
  -- 先全部看完再一起刪：刪的時候會鎖住那些聊天室。沒看完的明天接著看（每天的順序不一樣，一個很大的聊天室不會一直擋著別人）
  for r in select x.room_id from (select distinct room_id from public.warmth_mini_blobs where at < now() - interval '2 days') x order by random() loop
    exit when clock_timestamp() > t0 + interval '40 seconds';
    dead := dead || array(select id from public.warmth_mini_blobs where room_id = r and at < now() - interval '2 days' except select unnest(public.warmth_link__mini_refs(r)));
  end loop;
  delete from public.warmth_mini_blobs where id = any (dead);
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-mini-sweep', '17 19 * * *', 'select public.warmth_link__mini_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_mini_kinds', 'warmth_mini_rooms', 'warmth_mini_apps', 'warmth_mini_items', 'warmth_mini_marks', 'warmth_mini_past', 'warmth_mini_blobs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__lead', 'warmth_link__mini_room', 'warmth_link__mini_rev', 'warmth_link__mini_wake', 'warmth_link__mini_closed', 'warmth_link__mini_hands', 'warmth_link__mini_tree',
    'warmth_link__mini_seal', 'warmth_link__mini_secret', 'warmth_link__mini_json', 'warmth_link__mini_may', 'warmth_link_mini', 'warmth_link_mini_get',
    'warmth_link_mini_put', 'warmth_link_mini_drop', 'warmth_link_mini_mark', 'warmth_link_mini_past', 'warmth_link_mini_blob_put',
    'warmth_link_mini_blob', 'warmth_link_mini_blob_drop', 'warmth_link_mini_apps', 'warmth_link_mini_share', 'warmth_link_mini_mine',
    'warmth_link_mini_stats', 'warmth_link__mini_seen', 'warmth_link__mini_wrote', 'warmth_link__mini_mine_in', 'warmth_link__mini_leave', 'warmth_link__mini_leaving', 'warmth_link__mini_free', 'warmth_link__mini_refs', 'warmth_link__mini_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

/* 次元小窩二：推角圖鑑、周邊與記帳、虛擬收藏（畫面在 os/den/oshi.mjs、goods.mjs、vault.mjs）。
   - 東西都是自己的，一個人一份「帳本號碼」（desk.rev）：每改一列就往上加，裝置拿著上次的號碼來問「之後改了什麼」（goods_sync）。
     刪掉的列留 30 天（可以復原、別台裝置也要知道它不見了），之後由每天的清理真的刪掉，並記下清到哪裡（desk.floor）。
   - 錢一律是整數：最小單位（日圓是圓、台幣是分）。不同幣別分開加，不自己換算。
   - 價錢只有自己看得到。給別人的資料全部從 warmth_link__goods_pub 出來，那裡沒有打開就不放價錢；
     訂金、尾款日、店家、放哪裡、備註不管有沒有打開都不給。
   - 誰看得到一律走 warmth_link__sees。自己傳到聊天室的那一張，聊天室裡的人可以打開那一個（warmth_link_goods_shares）。 */
begin;
set local lock_timeout = '5s';

/* ---------- 資料表 ---------- */
create table if not exists public.warmth_link_goods_book (
  owner uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  rev bigint not null default 0,
  floor bigint not null default 0,
  who text not null default 'friends' check (who in ('all','friends','tags','except','me')),   -- 周邊給誰看
  tags uuid[] not null default '{}',
  people uuid[] not null default '{}',
  price boolean not null default false,      -- 看得到周邊的人看不看得到價錢
  wish boolean not null default false,       -- 求購與想出給不給看
  nudge boolean not null default true,       -- 尾款、生日的提醒
  base text not null default 'TWD' check (base ~ '^[A-Z]{3}$'),
  budget jsonb not null default '{}' check (octet_length(budget::text) <= 1000),   -- 每個月的預算 {"TWD": 300000}
  rates jsonb not null default '{}' check (octet_length(rates::text) <= 1000),     -- 自己填的匯率 {"JPY": 0.21}：1 日圓是多少 base
  zone text not null default 'Asia/Taipei',
  at timestamptz not null default now()
);
create table if not exists public.warmth_link_oshi (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null default 'char' check (kind in ('char','real','oc')),
  name text not null check (char_length(name) between 1 and 40),
  alt text not null default '' check (char_length(alt) <= 60),       -- 第二種文字的名字
  work text not null default '' check (char_length(work) <= 60),
  since date,                                                        -- 入坑日
  birth text not null default '' check (birth = '' or birth ~ '^(\d{4}-)?\d{2}-\d{2}$'),
  hue text not null default '#7F9CC4' check (hue ~ '^#[0-9A-F]{6}$'),
  cheers jsonb not null default '[]' check (octet_length(cheers::text) <= 600),   -- 應援色 [{c, n}]
  why text not null default '' check (char_length(why) <= 80),
  quotes jsonb not null default '[]' check (octet_length(quotes::text) <= 12000), -- [{t, from}]
  cover uuid,
  photos uuid[] not null default '{}' check (cardinality(photos) <= 12),
  oc jsonb not null default '{}' check (octet_length(oc::text) <= 24000),
  who text not null default 'friends' check (who in ('all','friends','tags','except','me')),
  tags uuid[] not null default '{}',
  people uuid[] not null default '{}',
  nudge boolean not null default true,
  pos integer not null default 0,
  rev bigint not null default 0,
  gone boolean not null default false,
  made timestamptz not null default now(),
  at timestamptz not null default now()
);
create index if not exists warmth_link_oshi_rev on public.warmth_link_oshi (owner, rev);
create table if not exists public.warmth_link_oshi_notes (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  oshi uuid not null references public.warmth_link_oshi(id) on delete cascade,
  kind text not null default 'show' check (kind in ('show','event','birth','day')),   -- 場次、活動、生日應援、記事
  day date not null,
  title text not null check (char_length(title) between 1 and 60),
  place text not null default '' check (char_length(place) <= 40),
  note text not null default '' check (char_length(note) <= 400),
  photos uuid[] not null default '{}' check (cardinality(photos) <= 4),
  mine boolean not null default false,                               -- 只有自己看得到
  rev bigint not null default 0,
  gone boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists warmth_link_oshi_notes_rev on public.warmth_link_oshi_notes (owner, rev);
create index if not exists warmth_link_oshi_notes_of on public.warmth_link_oshi_notes (oshi, day desc);
create table if not exists public.warmth_link_goods_sets (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  type text not null default 'badge',
  work text not null default '' check (char_length(work) <= 60),
  n smallint not null check (n between 1 and 60),
  slots jsonb not null default '[]' check (octet_length(slots::text) <= 8000),   -- 每一款的名字，可以是空的
  rev bigint not null default 0,
  gone boolean not null default false,
  made timestamptz not null default now(),
  at timestamptz not null default now()
);
create index if not exists warmth_link_goods_sets_rev on public.warmth_link_goods_sets (owner, rev);
create table if not exists public.warmth_link_goods (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  type text not null default 'other' check (type in ('badge','stand','board','key','plush','figure','postcard','ticket','wear','book','other')),
  oshi uuid references public.warmth_link_oshi(id) on delete set null,
  chara text not null default '' check (char_length(chara) <= 40),   -- 沒有連到圖鑑時的角色名
  work text not null default '' check (char_length(work) <= 60),
  series text not null default '' check (char_length(series) <= 60),
  qty integer not null default 1 check (qty between 1 and 999),
  price bigint check (price between 0 and 1000000000000),            -- 一件多少（最小單位）
  cur text not null default 'TWD' check (cur ~ '^[A-Z]{3}$'),
  deposit bigint check (deposit between 0 and 1000000000000000),     -- 有填＝分兩次付：先付這些，其他是尾款
  bought date,
  due date,                                                          -- 尾款日
  paid date,                                                         -- 尾款哪天付的
  eta date,                                                          -- 大概哪天到
  shop text not null default '' check (char_length(shop) <= 60),
  state text not null default 'own' check (state in ('own','pre','way','want','sell')),
  spot text not null default '' check (char_length(spot) <= 40),
  note text not null default '' check (char_length(note) <= 300),
  photos uuid[] not null default '{}' check (cardinality(photos) <= 6),
  suite uuid references public.warmth_link_goods_sets(id) on delete set null,
  slot smallint check (slot between 0 and 59),
  fav boolean not null default false,
  rev bigint not null default 0,
  gone boolean not null default false,
  made timestamptz not null default now(),
  at timestamptz not null default now()
);
create index if not exists warmth_link_goods_rev on public.warmth_link_goods (owner, rev);
create index if not exists warmth_link_goods_oshi on public.warmth_link_goods (oshi) where oshi is not null;
create index if not exists warmth_link_goods_suite on public.warmth_link_goods (suite) where suite is not null;
create index if not exists warmth_link_goods_due on public.warmth_link_goods (due) where state = 'pre' and deposit is not null and paid is null and not gone;
create table if not exists public.warmth_link_vault (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null check (kind in ('bag','shelf','ticket','stamp')),
  title text not null default '' check (char_length(title) <= 40),
  body jsonb not null default '{}' check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 61440),
  cover uuid,
  who text not null default 'me' check (who in ('all','friends','tags','except','me')),
  tags uuid[] not null default '{}',
  people uuid[] not null default '{}',
  pos integer not null default 0,
  ver integer not null default 1,
  rev bigint not null default 0,
  gone boolean not null default false,
  made timestamptz not null default now(),
  at timestamptz not null default now()
);
create index if not exists warmth_link_vault_rev on public.warmth_link_vault (owner, rev);
-- 提醒過的不再提醒：鍵裡有日期，改了日子就會重新提醒
create table if not exists public.warmth_link_goods_nudges (
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  key text not null check (char_length(key) between 3 and 120),
  at timestamptz not null default now(),
  primary key (owner, key)
);
-- 自己把哪一張傳到哪個聊天室；room 空的＝放在動態裡
create table if not exists public.warmth_link_goods_shares (
  id bigint generated always as identity primary key,
  oshi uuid references public.warmth_link_oshi(id) on delete cascade,
  goods uuid references public.warmth_link_goods(id) on delete cascade,
  room uuid references public.warmth_link_rooms(id) on delete cascade,
  at timestamptz not null default now(),
  check (num_nonnulls(oshi, goods) = 1)
);
create index if not exists warmth_link_goods_shares_oshi on public.warmth_link_goods_shares (oshi) where oshi is not null;
create index if not exists warmth_link_goods_shares_goods on public.warmth_link_goods_shares (goods) where goods is not null;
create unique index if not exists warmth_link_goods_shares_one on public.warmth_link_goods_shares ((coalesce(oshi, goods)), (coalesce(room, '00000000-0000-0000-0000-000000000000'::uuid)));

/* ---------- 小工具 ---------- */
create or replace function public.warmth_link__goods_ids(p jsonb, p_max integer) returns uuid[]
language sql immutable security definer set search_path = '' as $$
  select coalesce(array_agg(x::uuid order by n), '{}') from (
    select lower(u.x) as x, min(u.n) as n from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality u(x, n)
     where u.x ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' group by lower(u.x) order by min(u.n) limit p_max) t
$$;
create or replace function public.warmth_link__goods_day(p text) returns date
language plpgsql stable security definer set search_path = '' as $$
declare d date;
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  d := make_date(left(p, 4)::integer, substr(p, 6, 2)::integer, right(p, 2)::integer);
  return case when d between date '1900-01-01' and date '2200-01-01' then d end;
exception when others then return null;
end $$;
create or replace function public.warmth_link__goods_sum(p jsonb, p_key text, p_max bigint default 1000000000000) returns bigint
language plpgsql immutable security definer set search_path = '' as $$
declare v text := p ->> p_key;
begin
  if v is null or v = '' then return null; end if;
  if v !~ '^\d{1,16}$' or v::bigint > p_max then raise exception 'LINK_BAD: 金額不對，只能填數字'; end if;
  return v::bigint;
end $$;
-- 照原本的順序，只留真的是我放的檔案，並記下這份內容在用它們
create or replace function public.warmth_link__goods_media(p_me uuid, p_ref text, p_ids uuid[]) returns uuid[]
language plpgsql volatile security definer set search_path = '' as $$
declare good uuid[];
begin
  if cardinality(p_ids) = 0 and not exists (select from public.warmth_link_media_uses where ref = p_ref) then return '{}'; end if;
  good := public.warmth_link__media_use(p_me, p_ref, p_ids);
  return coalesce((select array_agg(u.x order by u.n) from unnest(p_ids) with ordinality u(x, n) where u.x = any (good)), '{}');
end $$;
-- 拿號碼：一次改幾列就拿幾號，回傳最後一號
create or replace function public.warmth_link__goods_rev(p_me uuid, p_n integer) returns bigint
language sql volatile security definer set search_path = '' as $$
  insert into public.warmth_link_goods_book as d (owner, rev) values (p_me, p_n)
  on conflict (owner) do update set rev = d.rev + p_n, at = now() returning rev
$$;
create or replace function public.warmth_link__goods_desk_j(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('who', d.who, 'tags', d.tags, 'people', d.people, 'price', d.price, 'wish', d.wish, 'nudge', d.nudge, 'base', d.base, 'budget', d.budget, 'rates', d.rates)
      from public.warmth_link_goods_book d where d.owner = p_me),
    '{"who":"friends","tags":[],"people":[],"price":false,"wish":false,"nudge":true,"base":"TWD","budget":{},"rates":{}}'::jsonb)
$$;

/* ---------- 給自己的樣子 ---------- */
create or replace function public.warmth_link__oshi_j(o public.warmth_link_oshi) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', o.id, 'kind', o.kind, 'name', o.name, 'alt', nullif(o.alt, ''), 'work', nullif(o.work, ''), 'since', o.since, 'birth', nullif(o.birth, ''), 'hue', o.hue,
    'cheers', nullif(o.cheers, '[]'), 'why', nullif(o.why, ''), 'quotes', nullif(o.quotes, '[]'), 'cover', o.cover, 'photos', nullif(to_jsonb(o.photos), '[]'), 'oc', nullif(o.oc, '{}'),
    'who', o.who, 'tags', nullif(to_jsonb(o.tags), '[]'), 'people', nullif(to_jsonb(o.people), '[]'), 'nudge', o.nudge, 'pos', o.pos, 'made', o.made))
$$;
create or replace function public.warmth_link__oshi_note_j(x public.warmth_link_oshi_notes) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', x.id, 'oshi', x.oshi, 'kind', x.kind, 'day', x.day, 'title', x.title, 'place', nullif(x.place, ''), 'note', nullif(x.note, ''), 'photos', nullif(to_jsonb(x.photos), '[]'), 'mine', nullif(x.mine, false)))
$$;
create or replace function public.warmth_link__goods_set_j(s public.warmth_link_goods_sets) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', s.id, 'name', s.name, 'type', s.type, 'work', nullif(s.work, ''), 'n', s.n, 'slots', nullif(s.slots, '[]'), 'made', s.made))
$$;
create or replace function public.warmth_link__goods_j(g public.warmth_link_goods) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', g.id, 'name', g.name, 'type', g.type, 'oshi', g.oshi, 'chara', nullif(g.chara, ''), 'work', nullif(g.work, ''), 'series', nullif(g.series, ''), 'qty', g.qty,
    'price', g.price, 'cur', g.cur, 'deposit', g.deposit, 'bought', g.bought, 'due', g.due, 'paid', g.paid, 'eta', g.eta, 'shop', nullif(g.shop, ''), 'state', g.state, 'spot', nullif(g.spot, ''), 'note', nullif(g.note, ''),
    'photos', nullif(to_jsonb(g.photos), '[]'), 'suite', g.suite, 'slot', g.slot, 'fav', nullif(g.fav, false), 'made', g.made))
$$;
create or replace function public.warmth_link__vault_j(v public.warmth_link_vault, p_body boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', v.id, 'kind', v.kind, 'title', v.title, 'cover', v.cover, 'who', v.who, 'tags', nullif(to_jsonb(v.tags), '[]'), 'people', nullif(to_jsonb(v.people), '[]'), 'pos', v.pos, 'ver', v.ver, 'made', v.made, 'at', v.at,
      'n', case when jsonb_typeof(v.body -> 'items') = 'array' then nullif(jsonb_array_length(v.body -> 'items'), 0) end, 'rows', case when v.kind = 'shelf' then public.warmth_link__int(v.body, 'rows', 1, 4) end))
    || case when p_body then jsonb_build_object('body', v.body) else '{}'::jsonb end
$$;

/* ---------- 給別人的樣子 ---------- */
-- 這位推角 p_me 看不看得到：照設定，或本人傳到我在的聊天室（動態裡的只給好友）
create or replace function public.warmth_link__oshi_sees(p_me uuid, o public.warmth_link_oshi) returns boolean
language sql stable security definer set search_path = '' as $$
  select o.id is not null and not o.gone and (public.warmth_link__sees(p_me, o.owner, o.who, o.tags, o.people)
    or (not public.warmth_link__is_blocked(p_me, o.owner) and exists (select from public.warmth_link_goods_shares s where s.oshi = o.id
      and (case when s.room is null then public.warmth_link__is_friend(o.owner, p_me) else exists (select from public.warmth_link_members m where m.room_id = s.room and m.user_id = p_me) end))))
$$;
create or replace function public.warmth_link__oshi_pub(o public.warmth_link_oshi) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.warmth_link__oshi_j(o) - array['who', 'tags', 'people', 'nudge', 'pos', 'made']
$$;
-- 別人的周邊只有這一個出口。p_price 要呼叫的人先看過 desk.price
create or replace function public.warmth_link__goods_pub(p_me uuid, g public.warmth_link_goods, p_price boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o public.warmth_link_oshi; see boolean := false;
begin
  if g.oshi is not null then select * into o from public.warmth_link_oshi where id = g.oshi; see := not o.gone and public.warmth_link__sees(p_me, o.owner, o.who, o.tags, o.people); end if;
  return jsonb_strip_nulls(jsonb_build_object('id', g.id, 'name', g.name, 'type', g.type, 'oshi', case when see then o.id end, 'chara', case when see then o.name else nullif(g.chara, '') end,
    'work', nullif(g.work, ''), 'series', nullif(g.series, ''), 'qty', g.qty, 'state', g.state, 'photos', nullif(to_jsonb(g.photos), '[]'),
    'price', case when p_price then g.price end, 'cur', case when p_price and g.price is not null then g.cur end));
end $$;
-- 這件周邊 p_me 看不看得到：已入手的照設定；求購、想出要另外打開；預購與在路上只有自己
create or replace function public.warmth_link__goods_sees(p_me uuid, g public.warmth_link_goods, d public.warmth_link_goods_book) returns boolean
language sql stable security definer set search_path = '' as $$
  select g.id is not null and not g.gone and (p_me = g.owner or (public.warmth_link__sees(p_me, g.owner, coalesce(d.who, 'friends'), d.tags, d.people) and (g.state = 'own' or (g.state in ('want', 'sell') and coalesce(d.wish, false))))
    or (not public.warmth_link__is_blocked(p_me, g.owner) and exists (select from public.warmth_link_goods_shares s where s.goods = g.id
      and (case when s.room is null then public.warmth_link__is_friend(g.owner, p_me) else exists (select from public.warmth_link_members m where m.room_id = s.room and m.user_id = p_me) end))))
$$;

/* ---------- 同步：上次之後改了什麼 ---------- */
create or replace function public.warmth_link_goods_sync(p_since bigint default 0, p_zone text default null, p_more boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); d public.warmth_link_goods_book; low bigint := greatest(coalesce(p_since, 0), 0); fresh boolean := false; last bigint; n integer; out jsonb; cap constant integer := 1000;
begin
  insert into public.warmth_link_goods_book(owner) values (me) on conflict do nothing;
  if p_zone is not null and exists (select from pg_catalog.pg_timezone_names where name = p_zone) then update public.warmth_link_goods_book set zone = p_zone where owner = me and zone <> p_zone; end if;
  select * into d from public.warmth_link_goods_book where owner = me;
  -- 太久沒來（中間刪掉的已經清掉了）或號碼對不上：整份重來。接著上一頁讀（p_more）的不算
  if low > 0 and not coalesce(p_more, false) and (low < d.floor or low > d.rev) then low := 0; fresh := true; end if;
  if low = 0 then perform public.warmth_link__hit(me, 'goods_all', 240, interval '1 hour', '重新讀取太多次了，等一下再試'); end if;
  with r as (
    select * from (
      (select 'oshi' t, x.id, x.rev, x.gone from public.warmth_link_oshi x where x.owner = me and x.rev > low and (low > 0 or not x.gone) order by x.rev limit cap) union all
      (select 'note', x.id, x.rev, x.gone from public.warmth_link_oshi_notes x where x.owner = me and x.rev > low and (low > 0 or not x.gone) order by x.rev limit cap) union all
      (select 'suite', x.id, x.rev, x.gone from public.warmth_link_goods_sets x where x.owner = me and x.rev > low and (low > 0 or not x.gone) order by x.rev limit cap) union all
      (select 'goods', x.id, x.rev, x.gone from public.warmth_link_goods x where x.owner = me and x.rev > low and (low > 0 or not x.gone) order by x.rev limit cap) union all
      (select 'page', x.id, x.rev, x.gone from public.warmth_link_vault x where x.owner = me and x.rev > low and (low > 0 or not x.gone) order by x.rev limit cap)) a order by a.rev limit cap)
  select max(r.rev), count(*), coalesce(jsonb_agg(jsonb_build_object('t', r.t) || case when r.gone then jsonb_build_object('id', r.id, 'gone', true)
      when r.t = 'oshi' then (select public.warmth_link__oshi_j(x) from public.warmth_link_oshi x where x.id = r.id)
      when r.t = 'note' then (select public.warmth_link__oshi_note_j(x) from public.warmth_link_oshi_notes x where x.id = r.id)
      when r.t = 'suite' then (select public.warmth_link__goods_set_j(x) from public.warmth_link_goods_sets x where x.id = r.id)
      when r.t = 'goods' then (select public.warmth_link__goods_j(x) from public.warmth_link_goods x where x.id = r.id)
      else (select public.warmth_link__vault_j(x, false) from public.warmth_link_vault x where x.id = r.id) end order by r.rev), '[]')
    into last, n, out from r;
  return jsonb_build_object('rev', case when n = cap then last else d.rev end, 'more', n = cap, 'fresh', fresh, 'desk', public.warmth_link__goods_desk_j(me), 'rows', out);
end $$;

/* ---------- 設定 ---------- */
create or replace function public.warmth_link_goods_desk(p_patch jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p jsonb := coalesce(p_patch, '{}'::jsonb); v text;
begin
  if p = '{}'::jsonb or jsonb_typeof(p) <> 'object' then return public.warmth_link__goods_desk_j(me); end if;
  perform public.warmth_link__hit(me, 'goods_desk', 200, interval '1 hour', '改得太快了，等一下再試');
  insert into public.warmth_link_goods_book(owner) values (me) on conflict do nothing;
  v := p ->> 'who'; if v is not null and v not in ('all','friends','tags','except','me') then raise exception 'LINK_BAD: 選一個給誰看'; end if;
  if p ? 'base' and coalesce(p ->> 'base', '') !~ '^[A-Z]{3}$' then raise exception 'LINK_BAD: 選一種幣別'; end if;
  update public.warmth_link_goods_book d set
    who = coalesce(v, d.who), tags = case when p ? 'tags' then public.warmth_link__goods_ids(p -> 'tags', 50) else d.tags end, people = case when p ? 'people' then public.warmth_link__goods_ids(p -> 'people', 500) else d.people end,
    price = case when jsonb_typeof(p -> 'price') = 'boolean' then (p ->> 'price')::boolean else d.price end, wish = case when jsonb_typeof(p -> 'wish') = 'boolean' then (p ->> 'wish')::boolean else d.wish end,
    nudge = case when jsonb_typeof(p -> 'nudge') = 'boolean' then (p ->> 'nudge')::boolean else d.nudge end, base = coalesce(p ->> 'base', d.base),
    budget = case when jsonb_typeof(p -> 'budget') = 'object' then coalesce((select jsonb_object_agg(k, x) from (select e.k, e.x from jsonb_each(p -> 'budget') e(k, x) where e.k ~ '^[A-Z]{3}$' and e.x::text ~ '^\d{1,13}$' and e.x::text <> '0' limit 12) q), '{}') else d.budget end,
    rates = case when jsonb_typeof(p -> 'rates') = 'object' then coalesce((select jsonb_object_agg(k, x) from (select e.k, e.x from jsonb_each(p -> 'rates') e(k, x) where e.k ~ '^[A-Z]{3}$' and jsonb_typeof(e.x) = 'number' and e.x::text::numeric > 0 and e.x::text::numeric <= 1000000 limit 12) q), '{}') else d.rates end,
    at = now() where d.owner = me;
  perform public.warmth_link__wake(array[me], 'home');
  return public.warmth_link__goods_desk_j(me);
end $$;

/* ---------- 推角 ---------- */
create or replace function public.warmth_link_oshi_put(p_oshi jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x uuid := (public.warmth_link__goods_ids(jsonb_build_array(p_oshi -> 'id'), 1))[1]; o public.warmth_link_oshi; j jsonb; v_oc jsonb; r public.warmth_link_oshi; media uuid[];
begin
  if x is null then raise exception 'LINK_BAD: 少了編號，重新整理一次再試'; end if;
  perform public.warmth_link__hit(me, 'oshi', 400, interval '1 hour', '改得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into o from public.warmth_link_oshi where id = x for update;
  if o.id is not null and o.owner <> me then raise exception 'LINK_BAD: 編號重複了，重新整理一次再試'; end if;
  if o.id is null and (select count(*) from public.warmth_link_oshi where owner = me and not gone) >= 200 then raise exception 'LINK_LIMIT: 圖鑑最多放 200 位'; end if;
  j := case when o.id is null then '{}'::jsonb else to_jsonb(o) end || p_oshi;
  r.name := public.warmth_link__line(j ->> 'name', 40); if r.name = '' then raise exception 'LINK_BAD: 先寫名字'; end if;
  r.kind := case when j ->> 'kind' in ('char','real','oc') then j ->> 'kind' else 'char' end;
  r.alt := public.warmth_link__line(j ->> 'alt', 60); r.work := public.warmth_link__line(j ->> 'work', 60); r.why := public.warmth_link__line(j ->> 'why', 80);
  r.since := public.warmth_link__goods_day(j ->> 'since');
  r.birth := coalesce(j ->> 'birth', ''); if r.birth <> '' and public.warmth_link__goods_day(case when length(r.birth) = 5 then '2024-' else '' end || r.birth) is null then r.birth := ''; end if;
  r.hue := case when upper(j ->> 'hue') ~ '^#[0-9A-F]{6}$' then upper(j ->> 'hue') else '#7F9CC4' end;
  r.cheers := coalesce((select jsonb_agg(jsonb_build_object('c', upper(e ->> 'c'), 'n', public.warmth_link__line(e ->> 'n', 10)) order by i) from jsonb_array_elements(case when jsonb_typeof(j -> 'cheers') = 'array' then j -> 'cheers' else '[]' end) with ordinality q(e, i) where i <= 3 and upper(e ->> 'c') ~ '^#[0-9A-F]{6}$'), '[]');
  r.quotes := coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('t', left(btrim(e ->> 't'), 160), 'from', nullif(public.warmth_link__line(e ->> 'from', 40), ''))) order by i) from jsonb_array_elements(case when jsonb_typeof(j -> 'quotes') = 'array' then j -> 'quotes' else '[]' end) with ordinality q(e, i) where i <= 8 and btrim(coalesce(e ->> 't', '')) <> ''), '[]');
  -- OC 的設定：固定幾欄文字，加上關係 [{to: 圖鑑裡的編號 或 空, name, kind}]
  v_oc := case when jsonb_typeof(j -> 'oc') = 'object' then j -> 'oc' else '{}'::jsonb end;
  r.oc := jsonb_strip_nulls(coalesce((select jsonb_object_agg(k, nullif(left(btrim(v_oc ->> k), case when k in ('story','look','personality') then 1200 else 80 end), '')) from unnest(array['age','species','world','height','personality','likes','dislikes','look','story']) k where v_oc ? k), '{}')
    || jsonb_build_object('rel', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('to', (public.warmth_link__goods_ids(jsonb_build_array(e -> 'to'), 1))[1], 'name', nullif(public.warmth_link__line(e ->> 'name', 40), ''), 'kind', public.warmth_link__line(e ->> 'kind', 20))) order by i)
        from jsonb_array_elements(case when jsonb_typeof(v_oc -> 'rel') = 'array' then v_oc -> 'rel' else '[]' end) with ordinality q(e, i) where i <= 24 and (public.warmth_link__line(e ->> 'name', 40) <> '' or cardinality(public.warmth_link__goods_ids(jsonb_build_array(e -> 'to'), 1)) = 1))));
  perform public.warmth_link__safe(concat_ws(' ', r.name, r.alt, r.work, r.why, r.quotes::text, r.oc::text, r.cheers::text));
  r.who := case when j ->> 'who' in ('all','friends','tags','except','me') then j ->> 'who' else 'friends' end; r.tags := public.warmth_link__goods_ids(j -> 'tags', 50); r.people := public.warmth_link__goods_ids(j -> 'people', 500);
  r.nudge := coalesce(j -> 'nudge' <> 'false'::jsonb, true);
  media := public.warmth_link__goods_media(me, 'oshi:' || x, public.warmth_link__goods_ids(jsonb_build_array(j -> 'cover') || case when jsonb_typeof(j -> 'photos') = 'array' then j -> 'photos' else '[]' end, 13));
  r.cover := (public.warmth_link__goods_ids(jsonb_build_array(j -> 'cover'), 1))[1]; if r.cover <> all (media) then r.cover := null; end if;
  r.photos := coalesce((select array_agg(u.p order by u.n) from unnest(public.warmth_link__goods_ids(j -> 'photos', 12)) with ordinality u(p, n) where u.p = any (media)), '{}');
  insert into public.warmth_link_oshi as t (id, owner, kind, name, alt, work, since, birth, hue, cheers, why, quotes, cover, photos, oc, who, tags, people, nudge, pos, rev)
  values (x, me, r.kind, r.name, r.alt, r.work, r.since, r.birth, r.hue, r.cheers, r.why, r.quotes, r.cover, r.photos, r.oc, r.who, r.tags, r.people, r.nudge,
    (select coalesce(max(pos), 0) + 1 from public.warmth_link_oshi where owner = me), public.warmth_link__goods_rev(me, 1))
  on conflict (id) do update set kind = excluded.kind, name = excluded.name, alt = excluded.alt, work = excluded.work, since = excluded.since, birth = excluded.birth, hue = excluded.hue, cheers = excluded.cheers, why = excluded.why, quotes = excluded.quotes,
    cover = excluded.cover, photos = excluded.photos, oc = excluded.oc, who = excluded.who, tags = excluded.tags, people = excluded.people, nudge = excluded.nudge, rev = excluded.rev, gone = false, at = now() returning * into r;
  perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('rev', r.rev, 'row', public.warmth_link__oshi_j(r));
end $$;

create or replace function public.warmth_link_oshi_sort(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); cnt integer; r bigint;
begin
  perform public.warmth_link__hit(me, 'oshi', 400, interval '1 hour', '改得太快了，等一下再試');
  if coalesce(cardinality(p_ids), 0) not between 1 and 200 then raise exception 'LINK_BAD: 順序不對，重新整理一次再試'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select count(*) into cnt from public.warmth_link_oshi where owner = me and id = any (p_ids);
  r := public.warmth_link__goods_rev(me, cnt);
  update public.warmth_link_oshi o set pos = q.ord, rev = r - cnt + q.k, at = now()
    from (select u.id, u.ord, row_number() over (order by u.ord) as k from (select x.id, min(x.ord) as ord from unnest(p_ids) with ordinality x(id, ord) where exists (select from public.warmth_link_oshi y where y.id = x.id and y.owner = me) group by x.id) u) q where o.id = q.id;
  perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('rev', r);
end $$;

create or replace function public.warmth_link_oshi_note(p_note jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x uuid := (public.warmth_link__goods_ids(jsonb_build_array(p_note -> 'id'), 1))[1]; o public.warmth_link_oshi_notes; r public.warmth_link_oshi_notes; j jsonb;
begin
  if x is null then raise exception 'LINK_BAD: 少了編號，重新整理一次再試'; end if;
  perform public.warmth_link__hit(me, 'oshi', 400, interval '1 hour', '改得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into o from public.warmth_link_oshi_notes where id = x for update;
  if o.id is not null and o.owner <> me then raise exception 'LINK_BAD: 編號重複了，重新整理一次再試'; end if;
  j := case when o.id is null then '{}'::jsonb else to_jsonb(o) end || p_note;
  r.oshi := (public.warmth_link__goods_ids(jsonb_build_array(j -> 'oshi'), 1))[1];
  if not exists (select from public.warmth_link_oshi where id = r.oshi and owner = me and not gone) then raise exception 'LINK_NOT_FOUND: 這位推角不在圖鑑裡了'; end if;
  if o.id is null and (select count(*) from public.warmth_link_oshi_notes where owner = me and not gone) >= 3000 then raise exception 'LINK_LIMIT: 紀錄最多 3000 則'; end if;
  r.title := public.warmth_link__line(j ->> 'title', 60); if r.title = '' then raise exception 'LINK_BAD: 寫一句是什麼事'; end if;
  r.day := public.warmth_link__goods_day(j ->> 'day'); if r.day is null then raise exception 'LINK_BAD: 選一個日期'; end if;
  r.kind := case when j ->> 'kind' in ('show','event','birth','day') then j ->> 'kind' else 'day' end;
  r.place := public.warmth_link__line(j ->> 'place', 40); r.note := left(btrim(coalesce(j ->> 'note', '')), 400); r.mine := coalesce(j -> 'mine' = 'true'::jsonb, false);
  perform public.warmth_link__safe(concat_ws(' ', r.title, r.place, r.note));
  r.photos := public.warmth_link__goods_media(me, 'oshinote:' || x, public.warmth_link__goods_ids(j -> 'photos', 4));
  insert into public.warmth_link_oshi_notes(id, owner, oshi, kind, day, title, place, note, photos, mine, rev) values (x, me, r.oshi, r.kind, r.day, r.title, r.place, r.note, r.photos, r.mine, public.warmth_link__goods_rev(me, 1))
  on conflict (id) do update set oshi = excluded.oshi, kind = excluded.kind, day = excluded.day, title = excluded.title, place = excluded.place, note = excluded.note, photos = excluded.photos, mine = excluded.mine, rev = excluded.rev, gone = false, at = now() returning * into r;
  perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('rev', r.rev, 'row', public.warmth_link__oshi_note_j(r));
end $$;

/* ---------- 周邊 ---------- */
create or replace function public.warmth_link_goods_put(p_items jsonb, p_suite jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); e jsonb; j jsonb; x uuid; g public.warmth_link_goods; r public.warmth_link_goods; s public.warmth_link_goods_sets; have integer; items integer; last bigint; out jsonb := '[]'; seen uuid[] := '{}'; made integer := 0;
begin
  if jsonb_typeof(coalesce(p_items, '[]')) <> 'array' then raise exception 'LINK_BAD: 內容不對，重新整理一次再試'; end if;
  items := jsonb_array_length(coalesce(p_items, '[]')); if items > 200 then raise exception 'LINK_TOO_BIG: 一次最多存 200 件'; end if;
  if items = 0 and p_suite is null then raise exception 'LINK_BAD: 沒有東西可以存'; end if;
  perform public.warmth_link__hit(me, 'goods', 900, interval '1 hour', '改得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if jsonb_typeof(p_suite) = 'object' then   -- 一套：先有這一套，下面的才放得進去
    x := (public.warmth_link__goods_ids(jsonb_build_array(p_suite -> 'id'), 1))[1]; if x is null then raise exception 'LINK_BAD: 少了編號，重新整理一次再試'; end if;
    select * into s from public.warmth_link_goods_sets where id = x for update;
    if s.id is not null and s.owner <> me then raise exception 'LINK_BAD: 編號重複了，重新整理一次再試'; end if;
    if s.id is null and (select count(*) from public.warmth_link_goods_sets where owner = me and not gone) >= 500 then raise exception 'LINK_LIMIT: 最多 500 套'; end if;
    j := case when s.id is null then '{}'::jsonb else to_jsonb(s) end || p_suite;
    s.name := public.warmth_link__line(j ->> 'name', 40); if s.name = '' then raise exception 'LINK_BAD: 先寫這一套的名字'; end if;
    s.n := public.warmth_link__int(j, 'n', 1, 60); if s.n is null then raise exception 'LINK_BAD: 一套最少 1 款，最多 60 款'; end if;
    s.type := case when j ->> 'type' in ('badge','stand','board','key','plush','figure','postcard','ticket','wear','book','other') then j ->> 'type' else 'badge' end; s.work := public.warmth_link__line(j ->> 'work', 60);
    s.slots := coalesce((select jsonb_agg(public.warmth_link__line(v, 24) order by i) from jsonb_array_elements_text(case when jsonb_typeof(j -> 'slots') = 'array' then j -> 'slots' else '[]' end) with ordinality q(v, i) where i <= s.n), '[]');
    perform public.warmth_link__safe(concat_ws(' ', s.name, s.work, s.slots::text));
    insert into public.warmth_link_goods_sets(id, owner, name, type, work, n, slots, rev) values (x, me, s.name, s.type, s.work, s.n, s.slots, public.warmth_link__goods_rev(me, 1))
    on conflict (id) do update set name = excluded.name, type = excluded.type, work = excluded.work, n = excluded.n, slots = excluded.slots, rev = excluded.rev, gone = false, at = now() returning * into s;
    last := s.rev;
  end if;
  if items > 0 then select count(*) into have from public.warmth_link_goods where owner = me and not gone; end if;
  for e in select value from jsonb_array_elements(coalesce(p_items, '[]')) loop
    x := (public.warmth_link__goods_ids(jsonb_build_array(e -> 'id'), 1))[1]; if x is null then raise exception 'LINK_BAD: 少了編號，重新整理一次再試'; end if;
    if x = any (seen) then continue; end if; seen := seen || x;
    select * into g from public.warmth_link_goods where id = x for update;
    if g.id is not null and g.owner <> me then raise exception 'LINK_BAD: 編號重複了，重新整理一次再試'; end if;
    if g.id is null or g.gone then made := made + 1; if have + made > 5000 then raise exception 'LINK_LIMIT: 最多記 5000 件，先刪掉一些'; end if; end if;
    j := case when g.id is null then '{}'::jsonb else to_jsonb(g) end || e; r := null;
    r.name := public.warmth_link__line(j ->> 'name', 60); if r.name = '' then raise exception 'LINK_BAD: 先寫名稱'; end if;
    r.type := case when j ->> 'type' in ('badge','stand','board','key','plush','figure','postcard','ticket','wear','book','other') then j ->> 'type' else 'other' end;
    r.state := case when j ->> 'state' in ('own','pre','way','want','sell') then j ->> 'state' else 'own' end;
    r.oshi := (select o.id from public.warmth_link_oshi o where o.id = (public.warmth_link__goods_ids(jsonb_build_array(j -> 'oshi'), 1))[1] and o.owner = me);
    r.chara := public.warmth_link__line(j ->> 'chara', 40); r.work := public.warmth_link__line(j ->> 'work', 60); r.series := public.warmth_link__line(j ->> 'series', 60);
    r.shop := public.warmth_link__line(j ->> 'shop', 60); r.spot := public.warmth_link__line(j ->> 'spot', 40); r.note := left(btrim(coalesce(j ->> 'note', '')), 300);
    r.qty := coalesce(public.warmth_link__int(j, 'qty', 1, 999), 1); r.price := public.warmth_link__goods_sum(j, 'price'); r.cur := case when j ->> 'cur' ~ '^[A-Z]{3}$' then j ->> 'cur' else 'TWD' end;
    r.deposit := public.warmth_link__goods_sum(j, 'deposit', 1000000000000000); if r.price is null then r.deposit := null; end if;
    if r.deposit > r.price * r.qty then raise exception 'LINK_BAD: 訂金不能比總價多'; end if;
    r.bought := public.warmth_link__goods_day(j ->> 'bought'); r.due := public.warmth_link__goods_day(j ->> 'due'); r.paid := public.warmth_link__goods_day(j ->> 'paid'); r.eta := public.warmth_link__goods_day(j ->> 'eta');
    r.suite := (select z.id from public.warmth_link_goods_sets z where z.id = (public.warmth_link__goods_ids(jsonb_build_array(j -> 'suite'), 1))[1] and z.owner = me); r.slot := case when r.suite is not null then public.warmth_link__int(j, 'slot', 0, 59) end;
    r.fav := coalesce(j -> 'fav' = 'true'::jsonb, false);
    perform public.warmth_link__safe(concat_ws(' ', r.name, r.chara, r.work, r.series, r.note));
    r.photos := public.warmth_link__goods_media(me, 'goods:' || x, public.warmth_link__goods_ids(j -> 'photos', 6));
    insert into public.warmth_link_goods(id, owner, name, type, oshi, chara, work, series, qty, price, cur, deposit, bought, due, paid, eta, shop, state, spot, note, photos, suite, slot, fav, rev)
    values (x, me, r.name, r.type, r.oshi, r.chara, r.work, r.series, r.qty, r.price, r.cur, r.deposit, r.bought, r.due, r.paid, r.eta, r.shop, r.state, r.spot, r.note, r.photos, r.suite, r.slot, r.fav, public.warmth_link__goods_rev(me, 1))
    on conflict (id) do update set name = excluded.name, type = excluded.type, oshi = excluded.oshi, chara = excluded.chara, work = excluded.work, series = excluded.series, qty = excluded.qty, price = excluded.price, cur = excluded.cur, deposit = excluded.deposit,
      bought = excluded.bought, due = excluded.due, paid = excluded.paid, eta = excluded.eta, shop = excluded.shop, state = excluded.state, spot = excluded.spot, note = excluded.note, photos = excluded.photos, suite = excluded.suite, slot = excluded.slot, fav = excluded.fav,
      rev = excluded.rev, gone = false, at = now() returning * into r;
    out := out || jsonb_build_array(public.warmth_link__goods_j(r)); last := r.rev;
  end loop;
  perform public.warmth_link__wake(array[me], 'home');
  return jsonb_strip_nulls(jsonb_build_object('rev', last, 'rows', out, 'suite', case when s.id is not null then public.warmth_link__goods_set_j(s) end));
end $$;

/* ---------- 虛擬收藏 ---------- */
create or replace function public.warmth_link_vault_put(p_page jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x uuid := (public.warmth_link__goods_ids(jsonb_build_array(p_page -> 'id'), 1))[1]; o public.warmth_link_vault; r public.warmth_link_vault; ids uuid[]; media uuid[];
begin
  if x is null then raise exception 'LINK_BAD: 少了編號，重新整理一次再試'; end if;
  perform public.warmth_link__hit(me, 'vault', 900, interval '1 hour', '存得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into o from public.warmth_link_vault where id = x for update;
  if o.id is not null and o.owner <> me then raise exception 'LINK_BAD: 編號重複了，重新整理一次再試'; end if;
  if o.id is null and coalesce(p_page ->> 'kind', '') not in ('bag','shelf','ticket','stamp') then raise exception 'LINK_BAD: 選一種收藏'; end if;
  if (o.id is null or o.gone) and (select count(*) from public.warmth_link_vault where owner = me and not gone) >= 60 then raise exception 'LINK_LIMIT: 最多 60 頁，先刪掉一些'; end if;
  -- 別台裝置先改過了：不蓋掉，把那一份還給這台，讓人自己選（同一份重送的不算）
  if o.id is not null and not o.gone and p_page ? 'body' and p_page ? 'ver' and coalesce(public.warmth_link__int(p_page, 'ver', 0, 2000000000), 0) < o.ver and o.body is distinct from p_page -> 'body' then return jsonb_build_object('newer', true, 'row', public.warmth_link__vault_j(o, true)); end if;
  r.body := case when p_page ? 'body' then p_page -> 'body' else coalesce(o.body, '{}') end;
  if jsonb_typeof(r.body) is distinct from 'object' then raise exception 'LINK_BAD: 這一頁的內容不對'; end if;
  if octet_length(r.body::text) > 61440 then raise exception 'LINK_TOO_BIG: 這一頁放太多東西了，拿掉一些再存'; end if;
  r.title := case when p_page ? 'title' then public.warmth_link__line(p_page ->> 'title', 40) else coalesce(o.title, '') end;
  perform public.warmth_link__safe(r.title || ' ' || r.body::text);
  r.who := case when p_page ->> 'who' in ('all','friends','tags','except','me') then p_page ->> 'who' else coalesce(o.who, 'me') end;
  r.tags := case when p_page ? 'tags' then public.warmth_link__goods_ids(p_page -> 'tags', 50) else coalesce(o.tags, '{}') end; r.people := case when p_page ? 'people' then public.warmth_link__goods_ids(p_page -> 'people', 500) else coalesce(o.people, '{}') end;
  r.cover := case when p_page ? 'cover' then (public.warmth_link__goods_ids(jsonb_build_array(p_page -> 'cover'), 1))[1] else o.cover end;
  ids := public.warmth_link__goods_ids(coalesce((select jsonb_agg(i -> 'm') from jsonb_array_elements(case when jsonb_typeof(r.body -> 'items') = 'array' then r.body -> 'items' else '[]' end) i where jsonb_typeof(i) = 'object'), '[]') || jsonb_build_array(r.cover), 400);
  media := public.warmth_link__goods_media(me, 'vault:' || x, ids); if r.cover <> all (media) then r.cover := null; end if;
  insert into public.warmth_link_vault as t (id, owner, kind, title, body, cover, who, tags, people, pos, rev) values (x, me, coalesce(o.kind, p_page ->> 'kind'), r.title, r.body, r.cover, r.who, r.tags, r.people, (select coalesce(max(pos), 0) + 1 from public.warmth_link_vault where owner = me), public.warmth_link__goods_rev(me, 1))
  on conflict (id) do update set title = excluded.title, body = excluded.body, cover = excluded.cover, who = excluded.who, tags = excluded.tags, people = excluded.people, ver = t.ver + (excluded.body is distinct from t.body)::integer, rev = excluded.rev, gone = false, at = now() returning * into r;
  perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('rev', r.rev, 'row', public.warmth_link__vault_j(r, false));
end $$;

/* ---------- 刪掉與復原：五種東西同一支 ---------- */
create or replace function public.warmth_link_goods_drop(p_kind text, p_ids uuid[], p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); back boolean := coalesce(p_back, false); tab text; cap integer; n integer; have integer; r bigint;
begin
  select v.t, v.c into tab, cap from (values ('goods', 'warmth_link_goods', 5000), ('suite', 'warmth_link_goods_sets', 500), ('oshi', 'warmth_link_oshi', 200), ('note', 'warmth_link_oshi_notes', 3000), ('page', 'warmth_link_vault', 60)) v(k, t, c) where v.k = p_kind;
  if tab is null then raise exception 'LINK_BAD: 不知道要刪哪一種'; end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 500 then raise exception 'LINK_BAD: 一次最多 500 個'; end if;
  perform public.warmth_link__hit(me, 'goods', 900, interval '1 hour', '改得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  execute format('select count(*) from public.%I where owner = $1 and id = any ($2) and gone = $3', tab) into n using me, p_ids, back;
  if n = 0 then return jsonb_build_object('rev', null, 'n', 0); end if;
  if back then
    execute format('select count(*) from public.%I where owner = $1 and not gone', tab) into have using me;
    if have + n > cap then raise exception 'LINK_LIMIT: 已經放滿了，先刪掉一些再復原'; end if;
  end if;
  r := public.warmth_link__goods_rev(me, n);
  execute format('update public.%1$I t set gone = not $3, at = now(), rev = $4 - q.k + 1 from (select id, row_number() over (order by rev) k from public.%1$I where owner = $1 and id = any ($2) and gone = $3) q where t.id = q.id', tab) using me, p_ids, back, r;
  perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('rev', r, 'n', n);
end $$;

/* ---------- 看別人的 ---------- */
create or replace function public.warmth_link_oshi_of(p_user uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); u uuid := coalesce(p_user, me); out jsonb;
begin
  select coalesce(jsonb_agg(case when u = me then public.warmth_link__oshi_j(o) else public.warmth_link__oshi_pub(o) end order by o.pos, o.made), '[]') into out
    from public.warmth_link_oshi o where o.owner = u and not o.gone and public.warmth_link__sees(me, o.owner, o.who, o.tags, o.people);
  return jsonb_build_object('user', u, 'name', case when out <> '[]' then public.warmth_link__name(u) end, 'rows', out);
end $$;
create or replace function public.warmth_link_oshi_one(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o public.warmth_link_oshi; d public.warmth_link_goods_book; own boolean; notes jsonb; items jsonb := '[]'; n integer := 0;
begin
  select * into o from public.warmth_link_oshi where id = p_id; own := o.owner = me;
  if not coalesce(public.warmth_link__oshi_sees(me, o), false) then raise exception 'LINK_NOT_FOUND: 這一頁不在了，或沒有給你看'; end if;
  select * into d from public.warmth_link_goods_book where owner = o.owner;
  select coalesce(jsonb_agg(public.warmth_link__oshi_note_j(x) order by x.day desc, x.at desc), '[]') into notes from (select * from public.warmth_link_oshi_notes where oshi = o.id and not gone and (own or not mine) order by day desc, at desc limit 200) x;
  if own or public.warmth_link__sees(me, o.owner, coalesce(d.who, 'friends'), d.tags, d.people) then
    select count(*) into n from public.warmth_link_goods where oshi = o.id and not gone and state = 'own';
    select coalesce(jsonb_agg(public.warmth_link__goods_pub(me, g, false) order by g.made desc), '[]') into items from (select * from public.warmth_link_goods where oshi = o.id and not gone and state = 'own' order by fav desc, made desc limit 24) g;
  end if;
  return jsonb_build_object('user', o.owner, 'name', public.warmth_link__name(o.owner), 'mine', own, 'row', case when own then public.warmth_link__oshi_j(o) else public.warmth_link__oshi_pub(o) end, 'notes', notes, 'goods', items, 'n', n);
end $$;
-- 一次 200 件，同一個角色排在一起；p_wish＝求購與想出
create or replace function public.warmth_link_goods_of(p_user uuid, p_wish boolean default false, p_from integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); u uuid := coalesce(p_user, me); d public.warmth_link_goods_book; see boolean; out jsonb := '[]'; n integer := 0; w integer := 0; at_ integer := greatest(coalesce(p_from, 0), 0);
begin
  select * into d from public.warmth_link_goods_book where owner = u;
  see := public.warmth_link__sees(me, u, coalesce(d.who, 'friends'), d.tags, d.people);
  if see then
    select count(*) filter (where state = 'own'), count(*) filter (where state in ('want', 'sell')) into n, w from public.warmth_link_goods where owner = u and not gone;
    if not coalesce(d.wish, false) then w := 0; end if;
    if not coalesce(p_wish, false) or w > 0 then
      select coalesce(jsonb_agg(q.j order by q.k), '[]') into out from (
        select public.warmth_link__goods_pub(me, g, coalesce(d.price, false)) as j, row_number() over (order by g.state desc, o.pos nulls last, nullif(g.chara, '') nulls last, nullif(g.work, '') nulls last, g.made desc, g.id) as k
          from public.warmth_link_goods g left join public.warmth_link_oshi o on o.id = g.oshi and not o.gone and public.warmth_link__sees(me, o.owner, o.who, o.tags, o.people)
         where g.owner = u and not g.gone and (case when coalesce(p_wish, false) then g.state in ('want', 'sell') else g.state = 'own' end) order by k offset at_ limit 200) q;
    end if;
  end if;
  return jsonb_build_object('user', u, 'open', see, 'name', case when see and n + w > 0 then public.warmth_link__name(u) end, 'n', n, 'wish', w, 'price', see and coalesce(d.price, false), 'rows', out);
end $$;
create or replace function public.warmth_link_goods_one(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_link_goods; d public.warmth_link_goods_book;
begin
  select * into g from public.warmth_link_goods where id = p_id; select * into d from public.warmth_link_goods_book where owner = g.owner;
  if not coalesce(public.warmth_link__goods_sees(me, g, d), false) then raise exception 'LINK_NOT_FOUND: 這件東西不在了，或沒有給你看'; end if;
  return jsonb_build_object('user', g.owner, 'name', public.warmth_link__name(g.owner), 'mine', g.owner = me, 'row', case when g.owner = me then public.warmth_link__goods_j(g)
    else public.warmth_link__goods_pub(me, g, coalesce(d.price, false) and public.warmth_link__sees(me, g.owner, d.who, d.tags, d.people)) end);
end $$;
create or replace function public.warmth_link_vault_of(p_user uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); u uuid := coalesce(p_user, me); out jsonb;
begin
  select coalesce(jsonb_agg(case when u = me then public.warmth_link__vault_j(v, false) else public.warmth_link__vault_j(v, false) - array['who', 'tags', 'people'] end order by v.at desc), '[]') into out
    from public.warmth_link_vault v where v.owner = u and not v.gone and public.warmth_link__sees(me, v.owner, v.who, v.tags, v.people);
  return jsonb_build_object('user', u, 'name', case when out <> '[]' then public.warmth_link__name(u) end, 'rows', out);
end $$;
create or replace function public.warmth_link_vault_one(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v public.warmth_link_vault;
begin
  select * into v from public.warmth_link_vault where id = p_id;
  if v.id is null or v.gone or not public.warmth_link__sees(me, v.owner, v.who, v.tags, v.people) then raise exception 'LINK_NOT_FOUND: 這一頁不在了，或沒有給你看'; end if;
  return jsonb_build_object('user', v.owner, 'name', public.warmth_link__name(v.owner), 'mine', v.owner = me, 'row', case when v.owner = me then public.warmth_link__vault_j(v, true) else public.warmth_link__vault_j(v, true) - array['who', 'tags', 'people'] end);
end $$;

/* ---------- 卡片 ---------- */
-- 只有本人能傳；傳出去的那一張，那個聊天室的人打得開。卡片上不放價錢
create or replace function public.warmth_link__card_oshi(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare o public.warmth_link_oshi;
begin
  select * into o from public.warmth_link_oshi where id = (public.warmth_link__goods_ids(jsonb_build_array(p_card -> 'id'), 1))[1];
  if o.id is null or o.gone or o.owner <> p_me then raise exception 'LINK_FORBIDDEN: 只能分享自己圖鑑裡的'; end if;
  insert into public.warmth_link_goods_shares(oshi, room) values (o.id, p_room) on conflict do nothing;
  return jsonb_strip_nulls(jsonb_build_object('id', o.id, 'user', o.owner, 'title', o.name, 'sub', coalesce(nullif(o.why, ''), nullif(o.work, '')), 'cover', coalesce(o.cover, o.photos[1]), 'body', '[' || case when o.kind = 'oc' then 'OC' else '推角' end || '] ' || o.name));
end $$;
create or replace function public.warmth_link__card_goods(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare g public.warmth_link_goods;
begin
  select * into g from public.warmth_link_goods where id = (public.warmth_link__goods_ids(jsonb_build_array(p_card -> 'id'), 1))[1];
  if g.id is null or g.gone or g.owner <> p_me then raise exception 'LINK_FORBIDDEN: 只能分享自己的周邊'; end if;
  insert into public.warmth_link_goods_shares(goods, room) values (g.id, p_room) on conflict do nothing;
  return jsonb_strip_nulls(jsonb_build_object('id', g.id, 'user', g.owner, 'title', g.name, 'sub', left(concat_ws('　', case g.state when 'want' then '求購' when 'sell' then '想出' end,
      nullif(coalesce((select o.name from public.warmth_link_oshi o where o.id = g.oshi and not o.gone and o.who <> 'me'), g.chara), ''), nullif(g.work, '')), 80), 'cover', g.photos[1], 'body', '[周邊] ' || g.name));
end $$;

/* ---------- 記帳 ---------- */
-- 每一筆什麼時候付了多少：沒有訂金的是買的那天一次付清；有訂金的，訂金算下訂那天、尾款算付尾款那天，還沒付的不算。求購不算
create or replace function public.warmth_link__goods_spent(p_me uuid, p_from date, p_to date) returns table (day date, cur text, amount bigint, id uuid)
language sql stable security definer set search_path = '' as $$
  select x.day, x.cur, x.amount, x.id from (
    select g.bought as day, g.cur, coalesce(g.deposit, g.price * g.qty) as amount, g.id from public.warmth_link_goods g where g.owner = p_me and not g.gone and g.state <> 'want' and g.price is not null
    union all
    select g.paid, g.cur, g.price * g.qty - g.deposit, g.id from public.warmth_link_goods g where g.owner = p_me and not g.gone and g.state <> 'want' and g.price is not null and g.deposit is not null and g.paid is not null) x
  where x.day >= p_from and x.day < p_to and x.amount > 0
$$;
create or replace function public.warmth_link_goods_mine(p_year integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); y integer := coalesce(p_year, 0); a date; b date;
begin
  if y not between 1950 and 2200 then raise exception 'LINK_BAD: 選一個年份'; end if;
  a := make_date(y, 1, 1); b := make_date(y + 1, 1, 1);
  return (with g as (select * from public.warmth_link_goods where owner = me and not gone and state in ('own', 'sell', 'pre', 'way') and coalesce(bought, made::date) >= a and coalesce(bought, made::date) < b)
    select jsonb_build_object('year', y, 'n', (select count(*) from g), 'qty', (select coalesce(sum(qty), 0) from g),
      'spent', (select coalesce(jsonb_agg(jsonb_build_object('cur', s.cur, 'sum', s.sum) order by s.sum desc), '[]') from (select cur, sum(amount) as sum from public.warmth_link__goods_spent(me, a, b) group by cur) s),
      'months', (select jsonb_agg(coalesce(c.n, 0) order by m.m) from generate_series(1, 12) m(m) left join (select extract(month from coalesce(bought, made::date))::integer as m, sum(qty) as n from g group by 1) c on c.m = m.m),
      'types', (select coalesce(jsonb_agg(jsonb_build_object('type', t.type, 'n', t.n) order by t.n desc, t.type), '[]') from (select type, sum(qty) as n from g group by type) t),
      'oshi', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'cover', t.cover, 'n', t.n) order by t.n desc, t.name), '[]') from (select o.id, o.name, o.cover, sum(g.qty) as n from g join public.warmth_link_oshi o on o.id = g.oshi and not o.gone group by o.id order by sum(g.qty) desc limit 3) t),
      'fallen', (select count(*) from public.warmth_link_oshi where owner = me and not gone and since >= a and since < b),
      'shows', (select count(*) from public.warmth_link_oshi_notes where owner = me and not gone and kind in ('show', 'event') and day >= a and day < b)));
end $$;

/* ---------- 提醒：尾款、生日、入坑滿幾年 ---------- */
-- 每年的那一天，從 p_day 開始算下一次是哪天；2 月 29 日在平年算 28 日
create or replace function public.warmth_link__goods_next(p_key text, p_day date) returns date
language plpgsql immutable security definer set search_path = '' as $$
declare k text := right(coalesce(p_key, ''), 5); y integer := extract(year from p_day); d date;
begin
  if k !~ '^\d{2}-\d{2}$' then return null; end if;
  for i in 0..1 loop
    d := case when k = '02-29' and make_date(y + i, 3, 1) - make_date(y + i, 2, 28) = 1 then make_date(y + i, 2, 28) else make_date(y + i, left(k, 2)::integer, right(k, 2)::integer) end;
    if d >= p_day then return d; end if;
  end loop;
  return null;
exception when others then return null;
end $$;
-- 每小時跑一次，照每個人的時區早上九點之後才提醒。同一件事同一天只會有一次（warmth_link_goods_nudges）
create or replace function public.warmth_link__goods_remind(p_now timestamptz default now()) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare d record; r record; day date; n integer := 0; got integer; step integer;
begin
  for d in select k.owner, (p_now at time zone k.zone) as t from public.warmth_link_goods_book k where k.nudge and extract(hour from p_now at time zone k.zone) >= 9
      and (exists (select from public.warmth_link_oshi o where o.owner = k.owner and not o.gone) or exists (select from public.warmth_link_goods g where g.owner = k.owner and not g.gone and g.state = 'pre')) loop
    day := d.t::date;
    foreach step in array array[3, 1, 0] loop   -- 三天前、前一天、當天；漏跑了一兩天就在下一次補上最近的那一次
      with x as (select g.id, g.name, g.due from public.warmth_link_goods g where g.owner = d.owner and not g.gone and g.state = 'pre' and g.deposit is not null and g.paid is null and g.price * g.qty > g.deposit
          and case step when 3 then g.due - day between 2 and 3 when 1 then g.due - day = 1 else g.due - day between -1 and 0 end),
        k as (insert into public.warmth_link_goods_nudges(owner, key) select d.owner, 'due:' || x.id || ':' || x.due || ':' || step from x on conflict do nothing returning key)
      select count(*) as c, min(x.name) as name, min(x.due) as due into r from x join k on k.key = 'due:' || x.id || ':' || x.due || ':' || step;
      if r.c > 0 then
        perform public.warmth_link__push(array[d.owner], 'remind', case when r.due < day then '尾款昨天到期了' when r.due = day then '今天要付尾款' when r.due = day + 1 then '明天要付尾款' else (r.due - day) || ' 天後要付尾款' end,
          case when r.c > 1 then r.name || '，還有另外 ' || (r.c - 1) || ' 件' else r.name end, '/link/social/goods=due', 'goodsdue:' || day || ':' || step, interval '0');
        n := n + 1;
      end if;
    end loop;
    for r in select o.id, o.name, o.since, public.warmth_link__goods_next(o.birth, day) - day as born, public.warmth_link__goods_next(to_char(o.since, 'MM-DD'), day) = day and o.since < day as anniv from public.warmth_link_oshi o where o.owner = d.owner and not o.gone and o.nudge loop
      if r.born in (0, 3) then
        insert into public.warmth_link_goods_nudges(owner, key) values (d.owner, 'birth:' || r.id || ':' || (day + r.born) || ':' || r.born) on conflict do nothing; get diagnostics got = row_count;
        if got > 0 then
          n := n + 1;
          perform public.warmth_link__push(array[d.owner], 'remind', case r.born when 0 then '今天是 ' else '3 天後是 ' end || r.name || ' 的生日', case when r.since is not null then '入坑第 ' || (day - r.since + 1) || ' 天' else '到圖鑑看看' end, '/link/social/oshi=' || r.id, 'birth:' || r.id || ':' || r.born, interval '0');
        end if;
      end if;
      if r.anniv then
        insert into public.warmth_link_goods_nudges(owner, key) values (d.owner, 'since:' || r.id || ':' || day) on conflict do nothing; get diagnostics got = row_count;
        if got > 0 then
          n := n + 1;
          perform public.warmth_link__push(array[d.owner], 'remind', '喜歡 ' || r.name || ' 滿 ' || (extract(year from day) - extract(year from r.since)) || ' 年了', '入坑第 ' || (day - r.since + 1) || ' 天', '/link/social/oshi=' || r.id, 'since:' || r.id, interval '0');
        end if;
      end if;
    end loop;
  end loop;
  return n;
end $$;
-- 每天一次：刪掉超過 30 天的真的清掉，並記下清到哪一號
create or replace function public.warmth_link__goods_sweep(p_now timestamptz default now()) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare v record; n integer := 0; c integer;
begin
  for v in select * from (values ('warmth_link_oshi_notes', 'oshinote:'), ('warmth_link_goods', 'goods:'), ('warmth_link_goods_sets', 'suite:'), ('warmth_link_vault', 'vault:'), ('warmth_link_oshi', 'oshi:')) t(tab, ref) loop
    execute format('with x as (delete from public.%I where gone and at < $1 returning id, owner, rev), u as (delete from public.warmth_link_media_uses m using x where m.ref = $2 || x.id returning 1),
      f as (update public.warmth_link_goods_book d set floor = greatest(d.floor, q.rev) from (select owner, max(rev) as rev from x group by owner) q where d.owner = q.owner returning 1)
      select (select count(*) from x) + 0 * (select count(*) from u) + 0 * (select count(*) from f)', v.tab) into c using p_now - interval '30 days', v.ref;
    n := n + c;
  end loop;
  delete from public.warmth_link_goods_nudges where at < p_now - interval '400 days';
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-goods-remind', '12 * * * *', 'select public.warmth_link__goods_remind()')$q$;
    execute $q$select cron.schedule('warmth-link-goods-sweep', '53 19 * * *', 'select public.warmth_link__goods_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_goods_book', 'warmth_link_oshi', 'warmth_link_oshi_notes', 'warmth_link_goods_sets', 'warmth_link_goods', 'warmth_link_vault', 'warmth_link_goods_nudges', 'warmth_link_goods_shares'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__goods_ids', 'warmth_link__goods_day', 'warmth_link__goods_sum', 'warmth_link__goods_media', 'warmth_link__goods_rev', 'warmth_link__goods_desk_j', 'warmth_link__oshi_j', 'warmth_link__oshi_note_j', 'warmth_link__goods_set_j', 'warmth_link__goods_j', 'warmth_link__vault_j',
    'warmth_link__oshi_sees', 'warmth_link__oshi_pub', 'warmth_link__goods_pub', 'warmth_link__goods_sees', 'warmth_link_goods_sync', 'warmth_link_goods_desk', 'warmth_link_oshi_put', 'warmth_link_oshi_sort', 'warmth_link_oshi_note', 'warmth_link_goods_put', 'warmth_link_vault_put', 'warmth_link_goods_drop',
    'warmth_link_oshi_of', 'warmth_link_oshi_one', 'warmth_link_goods_of', 'warmth_link_goods_one', 'warmth_link_vault_of', 'warmth_link_vault_one', 'warmth_link__card_oshi', 'warmth_link__card_goods', 'warmth_link__goods_spent', 'warmth_link_goods_mine', 'warmth_link__goods_next', 'warmth_link__goods_remind', 'warmth_link__goods_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

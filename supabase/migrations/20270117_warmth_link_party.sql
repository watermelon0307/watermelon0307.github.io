-- 餘溫 WARMTH · 傳話遊戲聯機：用房間碼和真人朋友一起玩「傳話遊戲」（os/DrawParty.html → 和朋友聯機）
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行。要先套用 20270104_warmth_link.sql 和 20270109_warmth_friends.sql
-- （同一張聯機名片認人，同一套封鎖、未成年保護、速率限制和即時喚醒）。可以重複執行：只新增，不改、不刪既有的資料表。
-- App 端：os/dp-online.js（DP.online）。還沒套用這份時，聯機大廳顯示「聯機還沒開通」；在這台裝置上和 AI 角色玩不受影響。
--
-- 規則和 os/dp-engine.js 同一套，由伺服器算：
-- * 計時在伺服器：每一回合的截止時間存在 rooms.deadline。任何人問狀態（warmth_link_party_state）或出手時，順便結算到期的回合
--   （傳話：沒交的人用草稿或空白補交；你畫我猜：沒選題就隨機選、時間到公布答案、換下一位畫家）。
-- * 傳話：每個人只拿得到傳到自己手上那一本的「上一頁」；整本畫冊要等全部傳完（phase = reveal）才拿得到。
-- * 你畫我猜：猜的人在公布答案（或自己猜中）之前拿不到答案，只拿得到字數、分類和照時間打開的提示字；
--   判答（同義說法、繁簡、錯別字）、計分、連續猜中、全員猜中都在伺服器算。三個候選詞由畫家的裝置從自己的題庫挑
--   （伺服器沒有題庫，候選詞只回給畫家）；房主加的自訂詞存在伺服器、不會傳給任何人，輪到時由伺服器放進候選詞。
-- * AI 角色：房間裡的 AI 角色由房主的裝置代為出手（p_seat 是 AI 的座位）。AI 當畫家時，替它拿畫筆的人（turns.helper，
--   就是房主）看得到答案，所以那一輪不能猜，也不算在「猜的人」裡。
-- * 斷線重連：座位留著，重新打開拿回自己的座位、這一回合的題目和草稿。房主 40 秒沒回應，房主交給還在線上的人。
--
-- 存什麼（每張表都開 RLS、不給 policy，也收回 anon／authenticated 的權限；網頁只能經過下面的 SECURITY DEFINER 函式）：
-- * rooms：房間（6 碼房間碼、房主、玩法、設定、密碼雜湊、全年齡、進度、截止時間）
-- * seats：座位（0～15 玩家，100 起觀戰）。AI 角色只存名字、小頭像和人格代號，不存人設
-- * pages、drafts：傳話的每一頁和草稿；turns、ops：你畫我猜的每一輪和即時筆畫；chat、fx：聊天、畫冊的表情留言投票；reports：檢舉
--
-- 上限：16 個玩家、50 位觀戰、一頁畫 500 KB、一局畫冊 64 MB、一輪每位畫家 2.5 MB 筆畫、聊天 60 字、留言 80 字；
-- 開房間每小時 12 間、加入每 10 分鐘 30 次、密碼錯每 10 分鐘 8 次、聊天每分鐘 120 句。
-- 清理：關掉的房間 1 小時、結束的 2 天、大廳閒置 1 天、任何房間閒置 3 天後刪除（有 pg_cron 就每小時清；開房間時也順便清）。
--
-- 錯誤：raise exception，訊息開頭是代碼。LINK_AUTH、LINK_NO_PROFILE、LINK_BAD、LINK_TOO_BIG、LINK_NOT_FOUND、LINK_FORBIDDEN、
-- LINK_ALREADY、LINK_LIMIT、LINK_RATE、LINK_TOO_LATE、LINK_MINOR、LINK_SAFETY
begin;

-- ===================== 資料表 =====================

create table if not exists public.warmth_link_party_rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[2-9A-HJ-NP-Z]{6}$'),
  host        uuid references public.warmth_link_profiles(id) on delete set null,
  fam         text not null check (fam in ('chain', 'guess')),
  mode        text not null check (mode ~ '^[a-z]{3,10}$'),
  cfg         jsonb not null default '{}'::jsonb check (octet_length(cfg::text) <= 20000),
  pass_hash   text check (pass_hash is null or pass_hash ~ '^[0-9a-f]{16}:[0-9a-f]{64}$'),
  minor       boolean not null default false,
  phase       text not null default 'lobby' check (phase in ('lobby', 'play', 'reveal', 'done', 'closed')),
  sub         text not null default '' check (sub in ('', 'choose', 'draw', 'reveal')),
  size        integer not null default 0,                 -- 開始時的玩家人數
  ord         integer[] not null default '{}',            -- 傳遞順序（座位）
  step        integer not null default 0,                 -- 傳話：第幾頁
  steps       integer not null default 0,
  n           integer not null default -1,                -- 你畫我猜：第幾輪
  total       integer not null default 0,
  deadline    timestamptz,
  started_at  timestamptz,
  ended_at    timestamptz,
  seed        bigint not null default 0,
  ext         jsonb not null default '{}'::jsonb,         -- kicked、used（用過的詞）、titles（畫冊標題）、solo
  pos         jsonb,                                      -- 畫冊回放：房主翻到哪一頁 { b, p }；null＝全部打開
  bytes       bigint not null default 0,
  rev         bigint not null default 1,
  created_at  timestamptz not null default now(),
  active_at   timestamptz not null default now()
);
create index if not exists warmth_link_party_rooms_active on public.warmth_link_party_rooms(active_at);
create index if not exists warmth_link_party_rooms_host on public.warmth_link_party_rooms(host);

create table if not exists public.warmth_link_party_seats (
  room       uuid not null references public.warmth_link_party_rooms(id) on delete cascade,
  seat       integer not null check (seat between 0 and 299),
  pid        uuid references public.warmth_link_profiles(id) on delete set null,
  ai         jsonb check (ai is null or octet_length(ai::text) <= 61440),
  ready      boolean not null default false,
  score      integer not null default 0,
  streak     integer not null default 0,
  joined_at  timestamptz not null default clock_timestamp(),
  seen_at    timestamptz not null default now(),
  left_at    timestamptz,
  primary key (room, seat),
  check (pid is null or ai is null)
);
create unique index if not exists warmth_link_party_seats_pid on public.warmth_link_party_seats(room, pid) where pid is not null;
create index if not exists warmth_link_party_seats_me on public.warmth_link_party_seats(pid) where pid is not null;

create table if not exists public.warmth_link_party_pages (
  room  uuid not null references public.warmth_link_party_rooms(id) on delete cascade,
  book  integer not null check (book between 0 and 15),
  step  integer not null check (step between 0 and 98),
  seat  integer not null check (seat between 0 and 15),
  kind  text not null check (kind in ('write', 'draw', 'guess', 'copy', 'frame', 'story', 'panel')),
  txt   text check (txt is null or char_length(txt) <= 60),
  draw  jsonb,
  auto  boolean not null default false,
  at    timestamptz not null default now(),
  primary key (room, book, step)
);
create unique index if not exists warmth_link_party_pages_seat on public.warmth_link_party_pages(room, step, seat);

create table if not exists public.warmth_link_party_drafts (
  room  uuid not null references public.warmth_link_party_rooms(id) on delete cascade,
  seat  integer not null,
  step  integer not null,
  txt   text check (txt is null or char_length(txt) <= 60),
  draw  jsonb,
  at    timestamptz not null default now(),
  primary key (room, seat)
);

create table if not exists public.warmth_link_party_turns (
  room      uuid not null references public.warmth_link_party_rooms(id) on delete cascade,
  n         integer not null check (n between 0 and 199),
  drawers   integer[] not null,
  helper    integer,                                      -- AI 當畫家時替它拿畫筆的人（看得到答案，這一輪不能猜）
  custom    text,                                         -- 伺服器放進候選詞的自訂詞
  choices   jsonb,                                        -- [{ w, cat, lv, alts, ans }]：只回給畫家
  word      text,
  cat       text not null default '',
  lv        integer not null default 0,
  answers   text[] not null default '{}',                 -- 判答用（已正規化，含簡體寫法）
  hint      jsonb not null default '[]'::jsonb,
  how       text not null default 'none' check (how in ('none', 'drawer', 'auto', 'skip')),
  chat0     bigint not null default 0,
  ink       jsonb not null default '{}'::jsonb,           -- 每位畫家這一輪送了多少筆畫 { 座位: { b, r } }
  draw_at   timestamptz,
  end_at    timestamptz,
  ended_at  timestamptz,
  guessed   jsonb not null default '[]'::jsonb,
  all_in    boolean not null default false,
  reported  text not null default '',
  draw      jsonb,
  primary key (room, n)
);

create table if not exists public.warmth_link_party_ops (
  id    bigint generated always as identity primary key,
  room  uuid not null references public.warmth_link_party_rooms(id) on delete cascade,
  n     integer not null,
  seat  integer not null,
  body  jsonb not null check (jsonb_typeof(body) = 'array'),
  at    timestamptz not null default now()
);
create index if not exists warmth_link_party_ops_room on public.warmth_link_party_ops(room, n, id);

create table if not exists public.warmth_link_party_chat (
  id    bigint generated always as identity primary key,
  room  uuid not null references public.warmth_link_party_rooms(id) on delete cascade,
  seat  integer,
  kind  text not null check (kind in ('chat', 'guess', 'known', 'correct', 'sys', 'line')),
  n     integer not null default -1,
  txt   text not null default '' check (char_length(txt) <= 120),
  pts   integer,
  ord   integer,
  demo  boolean not null default false,
  at    timestamptz not null default now()
);
create index if not exists warmth_link_party_chat_room on public.warmth_link_party_chat(room, id);

create table if not exists public.warmth_link_party_fx (
  id    bigint generated always as identity primary key,
  room  uuid not null references public.warmth_link_party_rooms(id) on delete cascade,
  seat  integer not null,
  kind  text not null check (kind in ('react', 'unreact', 'comment', 'vote')),
  k     text not null check (char_length(k) <= 16),
  v     text not null default '' check (char_length(v) <= 80),
  demo  boolean not null default false,
  at    timestamptz not null default now()
);
create index if not exists warmth_link_party_fx_room on public.warmth_link_party_fx(room, id);

create table if not exists public.warmth_link_party_reports (
  id          bigint generated always as identity primary key,
  room        uuid references public.warmth_link_party_rooms(id) on delete set null,
  reporter    uuid references public.warmth_link_profiles(id) on delete set null,
  target      uuid references public.warmth_link_profiles(id) on delete set null,
  n           integer,
  reason      text not null check (char_length(reason) <= 40),
  evidence    text check (evidence is null or char_length(evidence) <= 200),
  created_at  timestamptz not null default now()
);
create unique index if not exists warmth_link_party_reports_turn on public.warmth_link_party_reports(room, n, reporter) where n is not null;

alter table public.warmth_link_party_rooms   enable row level security;
alter table public.warmth_link_party_seats   enable row level security;
alter table public.warmth_link_party_pages   enable row level security;
alter table public.warmth_link_party_drafts  enable row level security;
alter table public.warmth_link_party_turns   enable row level security;
alter table public.warmth_link_party_ops     enable row level security;
alter table public.warmth_link_party_chat    enable row level security;
alter table public.warmth_link_party_fx      enable row level security;
alter table public.warmth_link_party_reports enable row level security;
revoke all on public.warmth_link_party_rooms, public.warmth_link_party_seats, public.warmth_link_party_pages, public.warmth_link_party_drafts,
  public.warmth_link_party_turns, public.warmth_link_party_ops, public.warmth_link_party_chat, public.warmth_link_party_fx,
  public.warmth_link_party_reports from public, anon, authenticated;

-- ===================== 規則（和 os/dp-engine.js 同一套；tools/link-test/party.sql.test.mjs 會逐項比對） =====================

-- 玩法：家族、人數、流程、特別規則、各步驟的預設秒數
create or replace function public.warmth_link__party_mode(p text) returns jsonb
language sql immutable set search_path = '' as $$
  select ('{
    "classic": {"zh": "經典傳話", "fam": "chain", "min": 4, "max": 16, "flow": "alt", "secs": {"text": 40, "draw": 90}},
    "rush":    {"zh": "極速傳話", "fam": "chain", "min": 4, "max": 16, "flow": "alt", "secs": {"text": 15, "draw": 25}},
    "copy":    {"zh": "依樣畫葫蘆", "fam": "chain", "min": 3, "max": 16, "flow": "copy", "secs": {"draw": 60, "peek": 8}},
    "endless": {"zh": "無限接龍", "fam": "chain", "min": 3, "max": 16, "flow": "alt", "endless": true, "secs": {"text": 40, "draw": 90}},
    "anim":    {"zh": "動畫接龍", "fam": "chain", "min": 2, "max": 16, "flow": "frames", "secs": {"frame": 60}},
    "story":   {"zh": "故事接龍", "fam": "chain", "min": 3, "max": 16, "flow": "story", "secs": {"text": 50, "draw": 90}},
    "comic":   {"zh": "漫畫接龍", "fam": "chain", "min": 2, "max": 12, "flow": "panels", "secs": {"panel": 100}},
    "mystery": {"zh": "神秘畫布", "fam": "chain", "min": 3, "max": 12, "flow": "alt", "secs": {"text": 40, "draw": 80}},
    "palette": {"zh": "缺色挑戰", "fam": "chain", "min": 2, "max": 12, "flow": "alt", "secs": {"text": 40, "draw": 90}},
    "oneline": {"zh": "一筆到底", "fam": "chain", "min": 2, "max": 12, "flow": "alt", "secs": {"text": 40, "draw": 60}},
    "aiworld": {"zh": "AI 異想世界", "fam": "chain", "min": 2, "max": 16, "flow": "alt", "interleave": true, "needAI": true, "secs": {"text": 40, "draw": 90}},
    "guess":   {"zh": "經典你畫我猜", "fam": "guess", "min": 2, "max": 16, "secs": {"choose": 10, "draw": 80, "reveal": 5}},
    "quick":   {"zh": "極速猜畫", "fam": "guess", "min": 2, "max": 16, "secs": {"choose": 6, "draw": 35, "reveal": 4}},
    "coop":    {"zh": "雙人共畫", "fam": "guess", "min": 3, "max": 16, "pair": true, "secs": {"choose": 10, "draw": 80, "reveal": 5}},
    "relay":   {"zh": "接力繪畫", "fam": "guess", "min": 3, "max": 16, "pair": true, "relay": 15, "secs": {"choose": 10, "draw": 90, "reveal": 5}},
    "blind":   {"zh": "盲畫", "fam": "guess", "min": 2, "max": 16, "secs": {"choose": 10, "draw": 70, "reveal": 5}},
    "gline":   {"zh": "一筆畫", "fam": "guess", "min": 2, "max": 16, "secs": {"choose": 10, "draw": 50, "reveal": 5}},
    "aiguess": {"zh": "AI 猜題", "fam": "guess", "min": 2, "max": 16, "solo": true, "secs": {"choose": 10, "draw": 80, "reveal": 5}}
  }'::jsonb) -> p
$$;

-- jsonb 裡的數字：四捨五入、夾在範圍內；不是數字就用預設值
create or replace function public.warmth_link__party_n(j jsonb, lo integer, hi integer, d integer) returns integer
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j) = 'number' then greatest(lo::numeric, least(hi::numeric, round((j #>> '{}')::numeric)))::integer else d end
$$;

-- 一行短字：控制字元換成空白、連續空白收成一個、去掉頭尾，最多 n 個字（和 DPEngine.clip 一樣）
create or replace function public.warmth_link__party_clip(p text, n integer) returns text
language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[\x01-\x1F\x7F]', ' ', 'g'), '\s+', ' ', 'g')), n)
$$;

create or replace function public.warmth_link__party_ms(t timestamptz) returns bigint
language sql immutable set search_path = '' as $$
  select case when t is null then null else floor(extract(epoch from t) * 1000)::bigint end
$$;

-- 把外面來的設定整理成合法的（DPEngine.cleanCfg）。自訂詞 words 只存在伺服器，回給網頁時拿掉
create or replace function public.warmth_link__party_cfg(p_mode text, p_cfg jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  m jsonb := public.warmth_link__party_mode(p_mode);
  c jsonb := case when jsonb_typeof(p_cfg) = 'object' then p_cfg else '{}'::jsonb end;
  cs jsonb; lim jsonb; secs jsonb := '{}'::jsonb; v_key text; lo integer; hi integer; v_brushes jsonb; v_solo boolean;
begin
  if m is null then raise exception 'LINK_BAD: 沒有這個玩法'; end if;
  cs := case when jsonb_typeof(c -> 'secs') = 'object' then c -> 'secs' else '{}'::jsonb end;
  lim := case when jsonb_typeof(c -> 'limit') = 'object' then c -> 'limit' else '{}'::jsonb end;
  v_solo := coalesce((m ->> 'solo')::boolean, false);
  for v_key in select jsonb_object_keys(m -> 'secs') loop
    lo := case v_key when 'peek' then 3 when 'reveal' then 3 when 'choose' then 5 else 10 end;
    hi := case v_key when 'peek' then 20 when 'reveal' then 10 when 'choose' then 20 else 240 end;
    secs := secs || jsonb_build_object(v_key, public.warmth_link__party_n(cs -> v_key, lo, hi, (m -> 'secs' ->> v_key)::integer));
  end loop;
  if jsonb_typeof(lim -> 'brushes') = 'array' then
    select jsonb_agg(x) into v_brushes from (
      select x from jsonb_array_elements(lim -> 'brushes') e(x) where jsonb_typeof(x) = 'string' and x #>> '{}' ~ '^[a-z]{2,12}$' limit 16
    ) q;
  end if;
  return jsonb_build_object(
    'mode', p_mode,
    'seats', public.warmth_link__party_n(c -> 'seats', (m ->> 'min')::integer, (m ->> 'max')::integer, greatest((m ->> 'min')::integer, least((m ->> 'max')::integer, 6))),
    'secs', secs,
    'rounds', case when m ->> 'fam' = 'guess' then public.warmth_link__party_n(c -> 'rounds', 1, 10, case when v_solo then 5 else 2 end) else 0 end,
    'steps', case when m ->> 'flow' = 'frames' then public.warmth_link__party_n(c -> 'steps', 0, 24, 0) else 0 end,
    'cats', coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements(case when jsonb_typeof(c -> 'cats') = 'array' then c -> 'cats' else '[]'::jsonb end) e(x)
                       where jsonb_typeof(x) = 'string' and x #>> '{}' ~ '^[a-z]{2,12}$' limit 20) q), '[]'::jsonb),
    'lv', case when jsonb_typeof(c -> 'lv') = 'number' and c ->> 'lv' in ('1', '2', '3') then c -> 'lv' else '"mix"'::jsonb end,
    'custom', (c -> 'custom') is distinct from 'false'::jsonb,
    'ai', (c -> 'ai') is distinct from 'false'::jsonb,
    'words', coalesce((select jsonb_agg(w) from (
                 select w from (select distinct on (w) w, i from (select public.warmth_link__party_clip(x #>> '{}', 12) as w, i
                   from jsonb_array_elements(case when jsonb_typeof(c -> 'words') = 'array' then c -> 'words' else '[]'::jsonb end) with ordinality e(x, i)
                   where jsonb_typeof(x) in ('string', 'number')) a where w <> '' order by w, i) b order by i limit 300) q), '[]'::jsonb),
    'fps', public.warmth_link__party_n(c -> 'fps', 2, 24, 8),
    'peek', case when m ->> 'flow' = 'copy' then public.warmth_link__party_n(c -> 'peek', 3, 20, coalesce((m -> 'secs' ->> 'peek')::integer, 8))
                 else coalesce((m -> 'secs' ->> 'peek')::integer, 8) end,
    'limit', jsonb_build_object('brushes', v_brushes, 'colors', public.warmth_link__party_n(lim -> 'colors', 0, 12, 0),
                                'layers', (lim -> 'layers') is distinct from 'false'::jsonb)
  );
end $$;

-- 傳話第 s 頁要做什麼（DPEngine.kindAt）
create or replace function public.warmth_link__party_kind(p_mode text, p_step integer) returns text
language sql immutable set search_path = '' as $$
  select case public.warmth_link__party_mode(p_mode) ->> 'flow'
    when 'copy' then case when p_step = 0 then 'draw' else 'copy' end
    when 'frames' then 'frame'
    when 'panels' then 'panel'
    when 'story' then case when p_step = 0 then 'write' when p_step % 2 = 1 then 'draw' else 'story' end
    else case when p_step = 0 then 'write' when p_step % 2 = 1 then 'draw' else 'guess' end
  end
$$;

-- 這一種步驟有幾秒（DPEngine.secsFor）
create or replace function public.warmth_link__party_secs(p_cfg jsonb, p_kind text) returns integer
language sql immutable set search_path = '' as $$
  select coalesce(case
      when p_kind in ('write', 'guess', 'story') then (p_cfg -> 'secs' ->> 'text')::integer
      when p_kind = 'frame' then (p_cfg -> 'secs' ->> 'frame')::integer
      when p_kind = 'panel' then (p_cfg -> 'secs' ->> 'panel')::integer
      else (p_cfg -> 'secs' ->> 'draw')::integer end,
    case when p_kind in ('write', 'guess', 'story') then 40 when p_kind = 'frame' then 60 when p_kind = 'panel' then 100 else 90 end)
$$;

-- 第 p_seat 個座位在第 p_step 頁拿到哪一本（DPEngine.chain.bookAt）
create or replace function public.warmth_link__party_book(p_ord integer[], p_seat integer, p_step integer) returns integer
language sql immutable set search_path = '' as $$
  select case when array_position(p_ord, p_seat) is null or cardinality(p_ord) = 0 then -1
    else (((array_position(p_ord, p_seat) - 1 - p_step) % cardinality(p_ord)) + cardinality(p_ord)) % cardinality(p_ord) end
$$;

-- 判答前的正規化：全形轉半形（NFKC）、英文小寫、拿掉空白和標點（繁轉簡由網頁先做，送 p_norm 和 ans 過來）
create or replace function public.warmth_link__party_norm(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(lower(normalize(coalesce(p, ''), NFKC)),
    '[[:space:]　·・.,，。!！?？~～_—…、''"“”‘’`()（）\[\]【】{}「」『』<>《》:：;；/\\|+=*&^%$#@-]', '', 'g')
$$;

-- 提示會打開的字（字母、數字、漢字；空白和標點一開始就看得到）
create or replace function public.warmth_link__party_hintable(c text) returns boolean
language sql immutable set search_path = '' as $$
  select c !~ '[[:space:][:punct:]　·・，。！？～—…、“”‘’（）【】「」『』《》：；]'
$$;

-- 編輯距離（長度差超過 2 直接回 9，和 DPEngine.match.dist 一樣）
create or replace function public.warmth_link__party_dist(a text, b text) returns integer
language plpgsql immutable set search_path = '' as $$
declare
  x text[] := regexp_split_to_array(a, ''); y text[] := regexp_split_to_array(b, '');
  la integer := char_length(a); lb integer := char_length(b); prev integer[]; cur integer[]; i integer; j integer;
begin
  if abs(la - lb) > 2 then return 9; end if;
  if la = 0 then return lb; end if;
  if lb = 0 then return la; end if;
  prev := array(select generate_series(0, lb));
  for i in 1 .. la loop
    cur := array[i];
    for j in 1 .. lb loop
      cur := cur || least(prev[j + 1] + 1, cur[j] + 1, prev[j] + case when x[i] = y[j] then 0 else 1 end);
    end loop;
    prev := cur;
  end loop;
  return prev[lb + 1];
end $$;

-- 判一句猜測（DPEngine.match.judge；兩邊都已正規化）：exact｜typo｜close｜no
create or replace function public.warmth_link__party_judge(g text, p_answers text[]) returns text
language plpgsql immutable set search_path = '' as $$
declare best text := 'no'; a text; la integer; lg integer; d integer; latin boolean;
begin
  if coalesce(g, '') = '' then return 'no'; end if;
  foreach a in array coalesce(p_answers, '{}') loop
    continue when coalesce(a, '') = '' or best = 'exact';
    la := char_length(a); lg := char_length(g); latin := a ~ '^[a-z0-9]+$';
    if g = a then best := 'exact'; continue; end if;
    if la >= 2 and position(a in g) > 0 and lg - la <= 2 then best := 'exact'; continue; end if;
    d := public.warmth_link__party_dist(g, a);
    if d <= 1 and (case when latin then la >= 5 else la >= 3 and lg = la end) then best := 'typo'; continue; end if;
    if best = 'no' and la >= 2 and (d = 1 or (lg >= ceil(la / 2.0) and position(g in a) > 0) or (latin and d = 2 and la >= 6)) then best := 'close'; end if;
  end loop;
  return best;
end $$;

-- ===================== 內部小工具（不給網頁叫） =====================

-- 房間碼：6 碼，32 個不會看錯的字（沒有 0、1、I、O）
create or replace function public.warmth_link__party_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare a constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; b bytea; s text; i integer;
begin
  loop
    b := uuid_send(gen_random_uuid()); s := '';
    foreach i in array array[0, 1, 2, 3, 4, 5] loop s := s || substr(a, (get_byte(b, i) % 32) + 1, 1); end loop;
    exit when not exists (select 1 from public.warmth_link_party_rooms where code = s);
  end loop;
  return s;
end $$;

create or replace function public.warmth_link__party_hash(p_pass text, p_salt text) returns text
language sql immutable set search_path = '' as $$
  select p_salt || ':' || encode(sha256(convert_to(p_salt || p_pass, 'UTF8')), 'hex')
$$;

-- 這個房間裡我的座位（沒有就報錯，房間不存在也是同一句）
create or replace function public.warmth_link__party_me(p_room uuid, p_me uuid) returns public.warmth_link_party_seats
language plpgsql stable security definer set search_path = '' as $$
declare s public.warmth_link_party_seats;
begin
  select * into s from public.warmth_link_party_seats where room = p_room and pid = p_me;
  if s.room is null then raise exception 'LINK_FORBIDDEN: 你不在這個房間裡'; end if;
  return s;
end $$;

-- 鎖住房間（之後的改動依序做）
create or replace function public.warmth_link__party_lock(p_room uuid) returns public.warmth_link_party_rooms
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_party_rooms;
begin
  select * into r from public.warmth_link_party_rooms where id = p_room for update;
  if r.id is null or r.phase = 'closed' then raise exception 'LINK_NOT_FOUND: 這個房間已經關閉了'; end if;
  return r;
end $$;

-- 誰在出手：自己（玩家座位），或房主替 AI 角色出手（p_seat 是 AI 的座位；替 AI 拿畫筆的人也可以）
create or replace function public.warmth_link__party_actor(r public.warmth_link_party_rooms, p_me uuid, p_seat integer) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare s public.warmth_link_party_seats;
begin
  if p_seat is null then
    s := public.warmth_link__party_me(r.id, p_me);
    if s.left_at is not null then raise exception 'LINK_FORBIDDEN: 你已經離開這個房間，重新加入才能繼續'; end if;
    if s.seat >= 100 then raise exception 'LINK_FORBIDDEN: 觀戰的人不能出手'; end if;
    return s.seat;
  end if;
  select * into s from public.warmth_link_party_seats where room = r.id and seat = p_seat;
  if s.room is null or s.ai is null then raise exception 'LINK_FORBIDDEN: 這不是 AI 角色的座位'; end if;
  if r.host is distinct from p_me and not exists (
    select 1 from public.warmth_link_party_turns t join public.warmth_link_party_seats m on m.room = t.room and m.pid = p_me
    where t.room = r.id and t.n = r.n and t.helper = m.seat and p_seat = any(t.drawers)
  ) then
    raise exception 'LINK_FORBIDDEN: 只有房主可以替 AI 角色出手';
  end if;
  return s.seat;
end $$;

-- 房間有變：版本 +1，喚醒房間裡的人（即時通知只說「有變」，內容還是要用 state 拿）
create or replace function public.warmth_link__party_bump(p_room uuid, p_wake boolean default true) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare v bigint;
begin
  update public.warmth_link_party_rooms set rev = rev + 1, active_at = now() where id = p_room returning rev into v;
  if p_wake then
    perform public.warmth_link__wake(array(select pid from public.warmth_link_party_seats where room = p_room and pid is not null and left_at is null), 'party');
  end if;
  return v;
end $$;

create or replace function public.warmth_link__party_sys(p_room uuid, p_n integer, p_text text) returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.warmth_link_party_chat(room, seat, kind, n, txt) values (p_room, null, 'sys', coalesce(p_n, -1), left(p_text, 120))
$$;

create or replace function public.warmth_link__party_name(p_room uuid, p_seat integer) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when s.ai is not null then s.ai ->> 'name' else public.warmth_link__name(s.pid) end
                   from public.warmth_link_party_seats s where s.room = p_room and s.seat = p_seat), '?')
$$;

-- 這個座位現在不在（離開、離線 25 秒以上；AI 要看房主在不在）
create or replace function public.warmth_link__party_absent(p_room uuid, p_seat integer) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare s public.warmth_link_party_seats; h uuid;
begin
  select * into s from public.warmth_link_party_seats where room = p_room and seat = p_seat;
  if s.room is null then return true; end if;
  if s.ai is not null then
    select host into h from public.warmth_link_party_rooms where id = p_room;
    return h is null or not exists (select 1 from public.warmth_link_party_seats where room = p_room and pid = h and left_at is null
                                    and seen_at > now() - interval '25 seconds');
  end if;
  return s.pid is null or s.left_at is not null or s.seen_at < now() - interval '25 seconds';
end $$;

-- 一張畫：只收 { v, bg, layers, ops } 的物件，500 KB 以內
create or replace function public.warmth_link__party_draw(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if p is null or jsonb_typeof(p) = 'null' then return null; end if;
  if jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'ops') <> 'array' then raise exception 'LINK_BAD: 畫的格式不對'; end if;
  if octet_length(p::text) > 512000 then raise exception 'LINK_TOO_BIG: 這張畫太大了（上限 500 KB），少畫幾筆再交'; end if;
  return jsonb_build_object('v', 1, 'bg', left(coalesce(p ->> 'bg', 'cream'), 16),
    'layers', case when jsonb_typeof(p -> 'layers') = 'array' and jsonb_array_length(p -> 'layers') between 1 and 8 then p -> 'layers'
                   else jsonb_build_array(jsonb_build_object('id', 1, 'name', '圖層 1', 'vis', true, 'op', 1)) end,
    'ops', p -> 'ops');
end $$;

-- 換房主：原本的房主 40 秒沒回應（或離開了），交給還在線上、最早進來的人（玩家優先）
create or replace function public.warmth_link__party_handover(p_room uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_party_rooms; nh uuid;
begin
  select * into r from public.warmth_link_party_rooms where id = p_room;
  if r.id is null or r.phase = 'closed' then return false; end if;
  if r.host is not null and exists (select 1 from public.warmth_link_party_seats where room = p_room and pid = r.host and left_at is null
                                    and seen_at > now() - interval '40 seconds') then return false; end if;
  select pid into nh from public.warmth_link_party_seats where room = p_room and pid is not null and left_at is null
    and seen_at > now() - interval '20 seconds' and pid is distinct from r.host order by (seat >= 100), joined_at limit 1;
  if nh is null then return false; end if;
  update public.warmth_link_party_rooms set host = nh where id = p_room;
  perform public.warmth_link__party_sys(p_room, r.n, public.warmth_link__name(nh) || ' 接手當房主');
  return true;
end $$;

-- 這個房間有沒有到期要結算的回合（傳話、選題給 1.5 秒寬限，畫畫給 0.5 秒）
create or replace function public.warmth_link__party_due(r public.warmth_link_party_rooms) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(r.phase = 'play' and r.deadline is not null and now() > r.deadline + case
    when r.fam = 'chain' or r.sub = 'choose' then interval '1500 milliseconds'
    when r.sub = 'draw' then interval '500 milliseconds'
    else interval '0 seconds' end, false)
$$;

-- ── 傳話 ──

-- 某個座位這一頁的題目：只給傳到他手上那一本的「上一頁」
create or replace function public.warmth_link__party_task(r public.warmth_link_party_rooms, p_seat integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b integer := public.warmth_link__party_book(r.ord, p_seat, r.step); v_kind text := public.warmth_link__party_kind(r.mode, r.step);
  pv public.warmth_link_party_pages;
begin
  if b < 0 or r.phase <> 'play' then return null; end if;
  if r.step > 0 then select * into pv from public.warmth_link_party_pages where room = r.id and book = b and step = r.step - 1; end if;
  return jsonb_build_object('step', r.step, 'steps', r.steps, 'book', b, 'kind', v_kind, 'secs', public.warmth_link__party_secs(r.cfg, v_kind),
    'deadline', public.warmth_link__party_ms(r.deadline),
    'prev', case when pv.room is not null then jsonb_build_object('step', pv.step, 'kind', pv.kind, 'text', pv.txt, 'draw', pv.draw, 'auto', pv.auto) end,
    'done', exists (select 1 from public.warmth_link_party_pages where room = r.id and book = b and step = r.step));
end $$;

-- 時間到：沒交的人用草稿補交（沒有草稿：文字頁用固定的一句，畫畫頁交空白）
create or replace function public.warmth_link__party_fill(p_room uuid) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_party_rooms; v_kind text; i integer; b integer; d public.warmth_link_party_drafts; v_txt text; v_draw jsonb; cnt integer := 0;
begin
  select * into r from public.warmth_link_party_rooms where id = p_room;
  if r.phase <> 'play' or r.fam <> 'chain' then return 0; end if;
  v_kind := public.warmth_link__party_kind(r.mode, r.step);
  for i in 0 .. r.size - 1 loop
    b := public.warmth_link__party_book(r.ord, i, r.step);
    continue when b < 0 or exists (select 1 from public.warmth_link_party_pages where room = p_room and book = b and step = r.step);
    d := null;
    select * into d from public.warmth_link_party_drafts where room = p_room and seat = i and step = r.step;
    if v_kind in ('write', 'guess', 'story') then
      v_txt := coalesce(nullif(public.warmth_link__party_clip(d.txt, 60), ''),
        case v_kind when 'write' then '（沒有寫）' when 'story' then '（故事在這裡斷了一下）' else '（想不出來）' end);
      v_draw := null;
    else
      v_draw := d.draw;
      v_txt := case when v_kind = 'panel' then nullif(public.warmth_link__party_clip(d.txt, 40), '') end;
    end if;
    insert into public.warmth_link_party_pages(room, book, step, seat, kind, txt, draw, auto)
    values (p_room, b, r.step, i, v_kind, v_txt, v_draw, true) on conflict do nothing;
    cnt := cnt + 1;
  end loop;
  return cnt;
end $$;

-- 全部交了 → 下一頁；最後一頁交完 → 一起看畫冊（phase = reveal）
create or replace function public.warmth_link__party_advance(p_room uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_party_rooms;
begin
  select * into r from public.warmth_link_party_rooms where id = p_room;
  if r.phase <> 'play' or r.fam <> 'chain' then return false; end if;
  if (select count(*) from public.warmth_link_party_pages where room = p_room and step = r.step) < r.size then return false; end if;
  delete from public.warmth_link_party_drafts where room = p_room;
  if r.step + 1 >= r.steps then
    update public.warmth_link_party_rooms set step = r.step + 1, phase = 'reveal', deadline = null, ended_at = now(),
      pos = jsonb_build_object('b', 0, 'p', 0) where id = p_room;
  else
    update public.warmth_link_party_rooms set step = r.step + 1,
      deadline = now() + make_interval(secs => public.warmth_link__party_secs(r.cfg, public.warmth_link__party_kind(r.mode, r.step + 1))) where id = p_room;
  end if;
  return true;
end $$;

-- ── 你畫我猜 ──

-- 一輪的畫：把即時筆畫照順序重播（add／redo 放上去、undo 拿掉最後一筆；畫到一半的 partial 不算）
create or replace function public.warmth_link__party_fold(p_room uuid, p_n integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare st jsonb[] := '{}'; top integer := 0; e jsonb; v_k text;
begin
  for e in select x.v from public.warmth_link_party_ops o cross join lateral jsonb_array_elements(o.body) with ordinality as x(v, i)
           where o.room = p_room and o.n = p_n order by o.id, x.i loop
    v_k := e ->> 'k';
    if v_k in ('add', 'redo') and jsonb_typeof(e -> 'op') = 'object' then top := top + 1; st[top] := e -> 'op';
    elsif v_k = 'undo' and top > 0 then top := top - 1;
    end if;
  end loop;
  return jsonb_build_object('v', 1, 'bg', 'cream', 'layers', jsonb_build_array(jsonb_build_object('id', 1, 'name', '圖層 1', 'vis', true, 'op', 1)),
    'ops', coalesce((select jsonb_agg(u.v order by u.i) from unnest(st[1:top]) with ordinality as u(v, i)), '[]'::jsonb));
end $$;

-- 下一位畫家（或整局結束）。畫家都不在就跳過這一輪
create or replace function public.warmth_link__party_turn(p_room uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_party_rooms; m jsonb; v_n integer; p integer; dr integer[]; hp integer; cw text; c0 bigint; guard integer := 0;
begin
  loop
    guard := guard + 1;
    select * into r from public.warmth_link_party_rooms where id = p_room;
    m := public.warmth_link__party_mode(r.mode);
    v_n := r.n + 1;
    delete from public.warmth_link_party_ops where room = p_room;
    if v_n >= r.total or r.size < 1 or guard > 250 then
      update public.warmth_link_party_rooms set n = least(v_n, r.total), phase = 'done', sub = '', deadline = null, ended_at = now() where id = p_room;
      return;
    end if;
    p := v_n % r.size;
    dr := case when coalesce((m ->> 'solo')::boolean, false) then array[coalesce((r.ext ->> 'solo')::integer, r.ord[1])]
               when coalesce((m ->> 'pair')::boolean, false) then array[r.ord[p + 1], r.ord[((p + 1) % r.size) + 1]]
               else array[r.ord[p + 1]] end;
    hp := null;
    if exists (select 1 from public.warmth_link_party_seats where room = p_room and seat = any(dr) and ai is not null) then
      select seat into hp from public.warmth_link_party_seats where room = p_room and pid = r.host;
    end if;
    cw := null;
    if coalesce((r.cfg ->> 'custom')::boolean, true) and random() < 0.5 then
      select w into cw from jsonb_array_elements_text(coalesce(r.cfg -> 'words', '[]'::jsonb)) as e(w)
        where not (coalesce(r.ext -> 'used', '[]'::jsonb) ? w) order by random() limit 1;
    end if;
    select coalesce(max(id), 0) into c0 from public.warmth_link_party_chat where room = p_room;
    insert into public.warmth_link_party_turns(room, n, drawers, helper, custom, chat0) values (p_room, v_n, dr, hp, cw, c0)
      on conflict (room, n) do update set drawers = excluded.drawers, helper = excluded.helper, custom = excluded.custom, chat0 = excluded.chat0,
        choices = null, word = null, answers = '{}', hint = '[]', how = 'none', ink = '{}', draw_at = null, end_at = null, ended_at = null,
        guessed = '[]', all_in = false, reported = '', draw = null;
    update public.warmth_link_party_rooms set n = v_n, sub = 'choose',
      deadline = now() + make_interval(secs => coalesce((r.cfg -> 'secs' ->> 'choose')::integer, 10)) where id = p_room;
    if exists (select 1 from unnest(dr) d where not public.warmth_link__party_absent(p_room, d)) then return; end if;
    update public.warmth_link_party_turns set how = 'skip', ended_at = now() where room = p_room and n = v_n;
    perform public.warmth_link__party_sys(p_room, v_n,
      (select string_agg(public.warmth_link__party_name(p_room, d), '、') from unnest(dr) d) || ' 不在，跳過這一輪');
  end loop;
end $$;

-- 畫家選好了（或時間到隨機選）：定下答案、提示的時間表，開始畫
create or replace function public.warmth_link__party_pick(p_room uuid, p_i integer, p_auto boolean) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_party_rooms; t public.warmth_link_party_turns; c jsonb; w text; idx integer[]; plan jsonb := '[]'::jsonb; mx integer; ans text[]; secs integer;
begin
  select * into r from public.warmth_link_party_rooms where id = p_room;
  select * into t from public.warmth_link_party_turns where room = p_room and n = r.n;
  c := t.choices -> p_i;
  if c is null or jsonb_typeof(c) <> 'object' then raise exception 'LINK_BAD: 沒有這個選項'; end if;
  w := c ->> 'w';
  select array_agg(distinct a) into ans from (
    select public.warmth_link__party_norm(x) as a from jsonb_array_elements_text(coalesce(c -> 'ans', '[]'::jsonb)) as e(x)
    union all select public.warmth_link__party_norm(w)
    union all select public.warmth_link__party_norm(x) from jsonb_array_elements_text(coalesce(c -> 'alts', '[]'::jsonb)) as e(x)
  ) q where a <> '';
  select array_agg(u.i - 1 order by random()) into idx from unnest(regexp_split_to_array(w, '')) with ordinality as u(ch, i)
    where public.warmth_link__party_hintable(u.ch);
  mx := coalesce(cardinality(idx), 0) / 2;
  if mx >= 1 then plan := plan || jsonb_build_array(jsonb_build_object('at', 0.45, 'i', idx[1])); end if;
  if mx >= 2 and cardinality(idx) >= 4 then plan := plan || jsonb_build_array(jsonb_build_object('at', 0.75, 'i', idx[2])); end if;
  secs := coalesce((r.cfg -> 'secs' ->> 'draw')::integer, 80);
  update public.warmth_link_party_turns set word = w, cat = coalesce(c ->> 'cat', ''), lv = coalesce((c ->> 'lv')::integer, 0), answers = coalesce(ans, '{}'),
    hint = plan, how = case when p_auto then 'auto' else 'drawer' end, draw_at = now(), end_at = now() + make_interval(secs => secs)
    where room = p_room and n = r.n;
  update public.warmth_link_party_rooms set sub = 'draw', deadline = now() + make_interval(secs => secs),
    ext = jsonb_set(ext, '{used}', coalesce(ext -> 'used', '[]'::jsonb) || to_jsonb(w)) where id = p_room;
  return w;
end $$;

-- 這一輪結束（時間到、全員猜中、檢舉）：沒猜中的人連續猜中歸零，收起筆畫，公布答案
create or replace function public.warmth_link__party_end_turn(p_room uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_party_rooms; t public.warmth_link_party_turns; got integer[];
begin
  select * into r from public.warmth_link_party_rooms where id = p_room;
  select * into t from public.warmth_link_party_turns where room = p_room and n = r.n;
  if t.room is null or t.ended_at is not null then return; end if;
  select coalesce(array_agg((g ->> 'seat')::integer), '{}') into got from jsonb_array_elements(t.guessed) g;
  update public.warmth_link_party_seats set streak = 0 where room = p_room and seat < r.size
    and not (seat = any(t.drawers)) and seat is distinct from t.helper and not (seat = any(got));
  update public.warmth_link_party_turns set ended_at = now(), reported = coalesce(p_reason, ''), draw = public.warmth_link__party_fold(p_room, r.n)
    where room = p_room and n = r.n;
  update public.warmth_link_party_rooms set sub = 'reveal',
    deadline = now() + make_interval(secs => coalesce((r.cfg -> 'secs' ->> 'reveal')::integer, 5)) where id = p_room;
end $$;

-- 結算到期的回合（任何人來問狀態或出手時都會叫）。有變就回 true
create or replace function public.warmth_link__party_tick(p_room uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_party_rooms; t public.warmth_link_party_turns; changed boolean := false; hand boolean; guard integer := 0; cnt integer;
begin
  select * into r from public.warmth_link_party_rooms where id = p_room;
  if r.id is null or r.phase = 'closed' then return false; end if;
  hand := r.host is null or not exists (select 1 from public.warmth_link_party_seats where room = p_room and pid = r.host
                                        and left_at is null and seen_at > now() - interval '40 seconds');
  if not public.warmth_link__party_due(r) and not hand then return false; end if;
  select * into r from public.warmth_link_party_rooms where id = p_room for update;
  if hand and public.warmth_link__party_handover(p_room) then changed := true; end if;
  loop
    guard := guard + 1;
    select * into r from public.warmth_link_party_rooms where id = p_room;
    exit when guard > 60 or not public.warmth_link__party_due(r);
    if r.fam = 'chain' then
      perform public.warmth_link__party_fill(p_room);
      if not public.warmth_link__party_advance(p_room) then exit; end if;
    else
      select * into t from public.warmth_link_party_turns where room = p_room and n = r.n;
      if r.sub = 'choose' then
        cnt := coalesce(jsonb_array_length(t.choices), 0);
        if cnt > 0 then
          perform public.warmth_link__party_pick(p_room, floor(random() * cnt)::integer, true);
        else
          update public.warmth_link_party_turns set how = 'skip', ended_at = now() where room = p_room and n = r.n;
          perform public.warmth_link__party_sys(p_room, r.n, public.warmth_link__party_name(p_room, t.drawers[1]) || ' 沒有出題，跳過這一輪');
          perform public.warmth_link__party_turn(p_room);
        end if;
      elsif r.sub = 'draw' then
        perform public.warmth_link__party_end_turn(p_room, '');
      else
        perform public.warmth_link__party_turn(p_room);
      end if;
    end if;
    changed := true;
  end loop;
  if changed then perform public.warmth_link__party_bump(p_room, true); end if;
  return changed;
end $$;

-- 清掉放太久的房間（有 pg_cron 每小時一次；開房間時也順便清）
create or replace function public.warmth_link__party_gc() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare v integer;
begin
  delete from public.warmth_link_party_rooms where
    (phase = 'closed' and active_at < now() - interval '1 hour')
    or (phase in ('reveal', 'done') and active_at < now() - interval '2 days')
    or (phase = 'lobby' and active_at < now() - interval '1 day')
    or active_at < now() - interval '3 days';
  get diagnostics v = row_count;
  return v;
end $$;

-- 第一個空的座位（玩家 0～max-1；觀戰 100～149）
create or replace function public.warmth_link__party_free(p_room uuid, p_watch boolean, p_max integer) returns integer
language sql stable security definer set search_path = '' as $$
  select min(x) from generate_series(case when p_watch then 100 else 0 end, case when p_watch then 149 else p_max - 1 end) x
  where not exists (select 1 from public.warmth_link_party_seats where room = p_room and seat = x)
$$;

-- ===================== 開房間、加入、大廳 =====================

-- 開一個房間（我是房主，坐 0 號）。p_pass：房間密碼（可省略）；p_minor：全年齡房（未成年帳號開的房間一定是）
create or replace function public.warmth_link_party_create(p_mode text, p_cfg jsonb default null, p_pass text default null, p_minor boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m jsonb := public.warmth_link__party_mode(p_mode); v_pass text := public.warmth_link__line(p_pass, 24);
  r public.warmth_link_party_rooms; i integer;
begin
  if m is null then raise exception 'LINK_BAD: 沒有這個玩法'; end if;
  perform public.warmth_link__hit(me, 'party_create', 12, interval '1 hour', '開房間開得太頻繁了，休息一下再開');
  perform public.warmth_link__party_gc();
  if (select count(*) from public.warmth_link_party_rooms where host = me and phase <> 'closed') >= 5 then
    raise exception 'LINK_LIMIT: 你已經開了 5 個房間，先關掉一個';
  end if;
  for i in 1 .. 5 loop
    begin
      insert into public.warmth_link_party_rooms(code, host, fam, mode, cfg, pass_hash, minor)
      values (public.warmth_link__party_code(), me, m ->> 'fam', p_mode, public.warmth_link__party_cfg(p_mode, p_cfg),
              case when v_pass <> '' then public.warmth_link__party_hash(v_pass, left(replace(gen_random_uuid()::text, '-', ''), 16)) end,
              coalesce(p_minor, false) or public.warmth_link__minor(me))
      returning * into r;
      exit;
    exception when unique_violation then r := null;
    end;
  end loop;
  if r.id is null then raise exception 'LINK_BAD: 房間碼產生失敗，請再試一次'; end if;
  insert into public.warmth_link_party_seats(room, seat, pid, ready) values (r.id, 0, me, true);
  return jsonb_build_object('room', r.id, 'code', r.code, 'seat', 0);
end $$;

-- 用房間碼加入。已經在裡面（斷線、離開過）就拿回原本的座位。
-- 找不到、要密碼、密碼錯都不 raise（raise 會把次數紀錄一起回滾，就擋不住一個一個亂猜）
create or replace function public.warmth_link_party_join(p_code text, p_pass text default null, p_watch boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_code text := public.warmth_link__code_in(p_code); r public.warmth_link_party_rooms;
  s public.warmth_link_party_seats; m jsonb; v_seat integer; v_watch boolean := coalesce(p_watch, false); v_pass text := public.warmth_link__line(p_pass, 24);
begin
  if v_code !~ '^[2-9A-HJ-NP-Z]{6}$' then raise exception 'LINK_BAD: 房間碼是 6 個字（英文和數字，沒有 0、1、I、O）'; end if;
  perform public.warmth_link__hit(me, 'party_join', 30, interval '10 minutes', '試得太頻繁了，等一下再試');
  select * into r from public.warmth_link_party_rooms where code = v_code for update;
  if r.id is null or r.phase = 'closed' then return jsonb_build_object('state', 'not_found'); end if;
  if coalesce(r.ext -> 'kicked', '[]'::jsonb) ? me::text then raise exception 'LINK_FORBIDDEN: 房主請你離開了這個房間'; end if;
  select * into s from public.warmth_link_party_seats where room = r.id and pid = me;
  if s.room is not null then
    update public.warmth_link_party_seats set left_at = null, seen_at = now() where room = r.id and seat = s.seat;
    if s.left_at is not null then
      perform public.warmth_link__party_sys(r.id, r.n, public.warmth_link__name(me) || ' 回來了');
      perform public.warmth_link__party_bump(r.id, true);
    end if;
    return jsonb_build_object('state', 'ok', 'room', r.id, 'code', r.code, 'seat', s.seat, 'watch', s.seat >= 100, 'back', true);
  end if;
  if public.warmth_link__minor(me) and not r.minor then
    raise exception 'LINK_MINOR: 這不是全年齡房間，未成年帳號不能加入';
  end if;
  if exists (select 1 from public.warmth_link_party_seats x where x.room = r.id and x.pid is not null and x.left_at is null
             and public.warmth_link__is_blocked(me, x.pid)) then
    raise exception 'LINK_FORBIDDEN: 沒辦法加入這個房間';
  end if;
  if r.pass_hash is not null then
    if v_pass = '' then return jsonb_build_object('state', 'password'); end if;
    if public.warmth_link__party_hash(v_pass, split_part(r.pass_hash, ':', 1)) <> r.pass_hash then
      perform public.warmth_link__hit(me, 'party_pass', 8, interval '10 minutes', '密碼錯太多次了，等十分鐘再試');
      return jsonb_build_object('state', 'password', 'wrong', true);
    end if;
  end if;
  m := public.warmth_link__party_mode(r.mode);
  if r.phase <> 'lobby' then v_watch := true; end if;
  if not v_watch then
    if (select count(*) from public.warmth_link_party_seats where room = r.id and seat < 100) >= (m ->> 'max')::integer then v_watch := true;
    else v_seat := public.warmth_link__party_free(r.id, false, (m ->> 'max')::integer); end if;
  end if;
  if v_watch then v_seat := public.warmth_link__party_free(r.id, true, 0); end if;
  if v_seat is null then raise exception 'LINK_LIMIT: 房間滿了'; end if;
  insert into public.warmth_link_party_seats(room, seat, pid) values (r.id, v_seat, me);
  perform public.warmth_link__party_sys(r.id, r.n, public.warmth_link__name(me) || case when v_seat >= 100 then ' 來觀戰了' else ' 進來了' end);
  perform public.warmth_link__party_bump(r.id, true);
  return jsonb_build_object('state', 'ok', 'room', r.id, 'code', r.code, 'seat', v_seat, 'watch', v_seat >= 100);
end $$;

-- 我在的房間（大廳的「我的房間」、斷線後回來）
create or replace function public.warmth_link_party_mine() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('room', r.id, 'code', r.code, 'mode', r.mode, 'phase', r.phase, 'seat', s.seat,
      'host', r.host = me, 'watch', s.seat >= 100, 'left', s.left_at is not null,
      'players', (select count(*) from public.warmth_link_party_seats x where x.room = r.id and x.seat < 100),
      'hostName', public.warmth_link__name(r.host), 'active', public.warmth_link__party_ms(r.active_at)) order by r.active_at desc)
    from public.warmth_link_party_seats s join public.warmth_link_party_rooms r on r.id = s.room
    where s.pid = me and r.phase <> 'closed' and (s.left_at is null or r.phase = 'play')), '[]'::jsonb);
end $$;

-- 房間的狀態（每秒問一次左右；即時喚醒時馬上問）。順便結算到期的回合、記下我還在線上。
-- p_rev：我手上的版本；p_have：我已經拿到第幾頁的題目（不一樣才回 task、draft、ai_tasks）；
-- p_chat、p_ops、p_fx：聊天、筆畫、畫冊互動各自拿到哪一則（只回比它新的）
create or replace function public.warmth_link_party_state(p_room uuid, p_rev bigint default 0, p_have integer default -1,
  p_chat bigint default 0, p_ops bigint default 0, p_fx bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_me public.warmth_link_party_seats; r public.warmth_link_party_rooms; t public.warmth_link_party_turns;
  v_out jsonb; v_host boolean; v_know boolean; v_frac numeric; v_chars text[]; v_mask jsonb; v_pub jsonb; v_ops jsonb; v_more boolean;
begin
  select * into v_me from public.warmth_link_party_seats where room = p_room and pid = me;
  if v_me.room is null then
    if not exists (select 1 from public.warmth_link_party_rooms where id = p_room and phase <> 'closed') then
      raise exception 'LINK_NOT_FOUND: 這個房間已經關閉了';
    end if;
    raise exception 'LINK_FORBIDDEN: 你不在這個房間裡';
  end if;
  perform public.warmth_link__party_tick(p_room);
  select * into r from public.warmth_link_party_rooms where id = p_room;
  if r.phase = 'closed' then return jsonb_build_object('now', public.warmth_link__party_ms(clock_timestamp()), 'rev', r.rev, 'closed', true); end if;
  if r.active_at < now() - interval '1 minute' then update public.warmth_link_party_rooms set active_at = now() where id = p_room; end if;
  if v_me.left_at is null and v_me.seen_at < now() - interval '4 seconds' then
    update public.warmth_link_party_seats set seen_at = now() where room = p_room and seat = v_me.seat;
  end if;
  v_host := r.host = me;
  v_out := jsonb_build_object(
    'now', public.warmth_link__party_ms(clock_timestamp()), 'rev', r.rev,
    'me', jsonb_build_object('seat', v_me.seat, 'host', v_host, 'left', v_me.left_at is not null, 'watch', v_me.seat >= 100 or (r.phase <> 'lobby' and v_me.seat >= r.size)),
    'room', jsonb_build_object('id', r.id, 'code', r.code, 'host', (select seat from public.warmth_link_party_seats where room = p_room and pid = r.host),
      'fam', r.fam, 'mode', r.mode, 'cfg', (r.cfg - 'words') || jsonb_build_object('words', '[]'::jsonb, 'words_n', jsonb_array_length(coalesce(r.cfg -> 'words', '[]'::jsonb))),
      'phase', r.phase, 'sub', r.sub, 'step', r.step, 'steps', r.steps, 'n', r.n, 'total', r.total, 'size', r.size, 'ord', to_jsonb(r.ord),
      'deadline', public.warmth_link__party_ms(r.deadline), 'started', public.warmth_link__party_ms(r.started_at), 'ended', public.warmth_link__party_ms(r.ended_at),
      'seed', r.seed, 'minor', r.minor, 'locked', r.pass_hash is not null, 'pos', r.pos),
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('seat', s.seat, 'pid', s.pid,
        'name', case when s.ai is not null then s.ai ->> 'name' else public.warmth_link__name(s.pid) end,
        'ai', case when s.ai is not null then s.ai - 'avatar' end, 'ready', s.ready or s.ai is not null,
        'online', case when s.ai is not null then true else s.left_at is null and s.seen_at > now() - interval '20 seconds' end,
        'left', s.left_at is not null or (s.pid is null and s.ai is null), 'score', s.score, 'streak', s.streak) order by s.seat), '[]'::jsonb)
      from public.warmth_link_party_seats s where s.room = p_room)
  );
  if r.fam = 'chain' and r.phase = 'play' then
    v_out := v_out || jsonb_build_object(
      'waiting', (select coalesce(jsonb_agg(i order by i), '[]'::jsonb) from generate_series(0, r.size - 1) i
                  where not exists (select 1 from public.warmth_link_party_pages pg where pg.room = p_room and pg.step = r.step and pg.seat = i)),
      'done', exists (select 1 from public.warmth_link_party_pages pg where pg.room = p_room and pg.step = r.step and pg.seat = v_me.seat));
    if p_have is distinct from r.step then
      if v_me.seat < r.size then
        v_out := v_out || jsonb_build_object('task', public.warmth_link__party_task(r, v_me.seat),
          'draft', (select jsonb_build_object('step', d.step, 'text', d.txt, 'draw', d.draw) from public.warmth_link_party_drafts d
                    where d.room = p_room and d.seat = v_me.seat and d.step = r.step));
      end if;
      if v_host then
        v_out := v_out || jsonb_build_object('ai_tasks', (select coalesce(jsonb_agg(jsonb_build_object('seat', s.seat, 'task', public.warmth_link__party_task(r, s.seat)) order by s.seat), '[]'::jsonb)
          from public.warmth_link_party_seats s where s.room = p_room and s.ai is not null and s.seat < r.size));
      end if;
    end if;
  end if;
  if r.fam = 'guess' and r.n >= 0 then
    select * into t from public.warmth_link_party_turns where room = p_room and n = least(r.n, r.total - 1);
    if t.room is not null then
      v_know := r.phase <> 'play' or t.ended_at is not null or v_me.seat = any(t.drawers) or v_me.seat is not distinct from t.helper
        or exists (select 1 from jsonb_array_elements(t.guessed) g where (g ->> 'seat')::integer = v_me.seat);
      v_chars := null; v_mask := null; v_pub := null;
      if t.word is not null then
        v_chars := regexp_split_to_array(t.word, '');
        v_frac := case when t.end_at > t.draw_at then extract(epoch from (now() - t.draw_at)) / extract(epoch from (t.end_at - t.draw_at)) else 0 end;
        select jsonb_agg(case when v_know or o.vis then to_jsonb(o.ch) else 'null'::jsonb end order by o.i),
               jsonb_agg(case when o.vis then to_jsonb(o.ch) else 'null'::jsonb end order by o.i)
          into v_mask, v_pub
          from (select u.ch, u.i, not public.warmth_link__party_hintable(u.ch) or exists (select 1 from jsonb_array_elements(t.hint) h
                  where (h ->> 'i')::integer = u.i - 1 and v_frac >= (h ->> 'at')::numeric) as vis
                from unnest(v_chars) with ordinality as u(ch, i)) o;
      end if;
      v_out := v_out || jsonb_build_object('turn', jsonb_build_object('n', t.n, 'drawers', to_jsonb(t.drawers), 'helper', t.helper, 'cat', t.cat, 'lv', t.lv, 'by', t.how,
        'guessed', t.guessed, 'all', t.all_in, 'reported', t.reported, 'drawAt', public.warmth_link__party_ms(t.draw_at), 'endAt', public.warmth_link__party_ms(t.end_at),
        'ended', t.ended_at is not null, 'chat0', t.chat0, 'len', coalesce(cardinality(v_chars), 0), 'mask', v_mask, 'pub', v_pub, 'open', v_know,
        'word', case when v_know then t.word end,
        'choices', case when r.sub = 'choose' and t.choices is not null and (v_me.seat = any(t.drawers) or v_me.seat is not distinct from t.helper)
                        then (select jsonb_agg(jsonb_build_object('w', c ->> 'w', 'cat', c ->> 'cat', 'lv', (c ->> 'lv')::integer) order by i)
                              from jsonb_array_elements(t.choices) with ordinality as e(c, i)) end,
        'custom', case when r.sub = 'choose' and t.choices is null and (v_me.seat = any(t.drawers) or v_me.seat is not distinct from t.helper) then t.custom end));
      if r.sub in ('draw', 'reveal') then
        select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'seat', o.seat, 'body', o.body) order by o.id), '[]'::jsonb), count(*) >= 300
          into v_ops, v_more
          from (select id, seat, body from public.warmth_link_party_ops where room = p_room and n = t.n and id > p_ops order by id limit 300) o;
        v_out := v_out || jsonb_build_object('ops', v_ops, 'opsMore', v_more);
      end if;
    end if;
  end if;
  v_out := v_out || jsonb_build_object('chat', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'seat', c.seat, 'kind', c.kind, 'n', c.n, 'text', c.txt,
      'pts', c.pts, 'order', c.ord, 'demo', c.demo, 'at', public.warmth_link__party_ms(c.at)) order by c.id), '[]'::jsonb)
    from (select c.* from public.warmth_link_party_chat c left join public.warmth_link_party_turns tt on tt.room = c.room and tt.n = c.n
          where c.room = p_room and c.id > p_chat
            and (c.kind <> 'known' or r.phase <> 'play' or tt.ended_at is not null or v_me.seat = any(tt.drawers) or v_me.seat is not distinct from tt.helper
                 or exists (select 1 from jsonb_array_elements(tt.guessed) g where (g ->> 'seat')::integer = v_me.seat))
            and not (c.kind in ('chat', 'guess', 'known') and exists (select 1 from public.warmth_link_party_seats bs where bs.room = c.room and bs.seat = c.seat
                     and bs.pid is not null and bs.pid <> me and public.warmth_link__is_blocked(me, bs.pid)))
          order by c.id limit 200) c));
  if r.phase in ('reveal', 'done') then
    v_out := v_out || jsonb_build_object('fx', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'seat', f.seat, 'kind', f.kind, 'k', f.k, 'v', f.v, 'demo', f.demo) order by f.id), '[]'::jsonb)
      from (select f.* from public.warmth_link_party_fx f where f.room = p_room and f.id > p_fx
              and not (f.kind = 'comment' and exists (select 1 from public.warmth_link_party_seats bs where bs.room = f.room and bs.seat = f.seat
                       and bs.pid is not null and bs.pid <> me and public.warmth_link__is_blocked(me, bs.pid)))
            order by f.id limit 500) f));
  end if;
  return v_out;
end $$;

-- 頭像（大，分開拿；p_seats 省略＝全部）
create or replace function public.warmth_link_party_faces(p_room uuid, p_seats integer[] default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__party_me(p_room, me);
  return coalesce((select jsonb_agg(jsonb_build_object('seat', s.seat, 'avatar',
      case when s.ai is not null then s.ai ->> 'avatar' else (select avatar from public.warmth_link_profiles where id = s.pid) end) order by s.seat)
    from public.warmth_link_party_seats s where s.room = p_room and (p_seats is null or s.seat = any(p_seats))), '[]'::jsonb);
end $$;

-- 離開。大廳裡直接讓出座位；遊戲中座位留著（之後的頁面自動補交），可以用房間碼回來
create or replace function public.warmth_link_party_leave(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms; s public.warmth_link_party_seats; nh uuid;
begin
  select * into r from public.warmth_link_party_rooms where id = p_room for update;
  if r.id is null then return jsonb_build_object('ok', true); end if;
  select * into s from public.warmth_link_party_seats where room = p_room and pid = me;
  if s.room is null then return jsonb_build_object('ok', true); end if;
  if r.phase in ('lobby', 'closed') or s.seat >= 100 or s.seat >= r.size then
    delete from public.warmth_link_party_seats where room = p_room and seat = s.seat;
  else
    update public.warmth_link_party_seats set left_at = now(), ready = false where room = p_room and seat = s.seat;
  end if;
  if r.phase <> 'closed' then perform public.warmth_link__party_sys(p_room, r.n, public.warmth_link__name(me) || ' 離開了'); end if;
  if r.host = me then
    select pid into nh from public.warmth_link_party_seats where room = p_room and pid is not null and pid <> me and left_at is null
      order by (seen_at > now() - interval '20 seconds') desc, (seat >= 100), joined_at limit 1;
    if nh is null then
      update public.warmth_link_party_rooms set host = null, phase = 'closed', sub = '', deadline = null where id = p_room;
      delete from public.warmth_link_party_pages where room = p_room;
      delete from public.warmth_link_party_drafts where room = p_room;
      delete from public.warmth_link_party_ops where room = p_room;
      update public.warmth_link_party_turns set draw = null where room = p_room;
    else
      update public.warmth_link_party_rooms set host = nh where id = p_room;
      perform public.warmth_link__party_sys(p_room, r.n, public.warmth_link__name(nh) || ' 接手當房主');
    end if;
  end if;
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true);
end $$;

-- 房主改設定（只在大廳）：玩法、時間、題目、畫具限制、密碼（'' 拿掉）、全年齡
create or replace function public.warmth_link_party_set(p_room uuid, p_mode text default null, p_cfg jsonb default null, p_pass text default null, p_minor boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); v_mode text; m jsonb; v_cfg jsonb; v_pass text;
begin
  if r.host is distinct from me then raise exception 'LINK_FORBIDDEN: 只有房主可以改設定'; end if;
  if r.phase <> 'lobby' then raise exception 'LINK_TOO_LATE: 遊戲已經開始了，回到大廳才能改'; end if;
  v_mode := coalesce(p_mode, r.mode);
  m := public.warmth_link__party_mode(v_mode);
  if m is null then raise exception 'LINK_BAD: 沒有這個玩法'; end if;
  if (select count(*) from public.warmth_link_party_seats where room = p_room and seat < 100) > (m ->> 'max')::integer then
    raise exception 'LINK_BAD: %最多 % 人，請先請幾位到觀戰席', m ->> 'zh', m ->> 'max';
  end if;
  v_cfg := coalesce(p_cfg, case when v_mode = r.mode then r.cfg else jsonb_build_object('cats', r.cfg -> 'cats', 'lv', r.cfg -> 'lv', 'custom', r.cfg -> 'custom',
    'limit', r.cfg -> 'limit', 'words', r.cfg -> 'words') end);
  v_cfg := public.warmth_link__party_cfg(v_mode, v_cfg);
  if p_minor is false and (public.warmth_link__minor(me) or exists (select 1 from public.warmth_link_party_seats where room = p_room and pid is not null
                                                                   and public.warmth_link__minor(pid))) then
    raise exception 'LINK_MINOR: 房間裡有未成年帳號，不能關掉全年齡';
  end if;
  if p_pass is not null then
    v_pass := public.warmth_link__line(p_pass, 24);
    update public.warmth_link_party_rooms set pass_hash = case when v_pass <> '' then public.warmth_link__party_hash(v_pass, left(replace(gen_random_uuid()::text, '-', ''), 16)) end
      where id = p_room;
  end if;
  update public.warmth_link_party_rooms set mode = v_mode, fam = m ->> 'fam', cfg = v_cfg, minor = coalesce(p_minor, minor) where id = p_room;
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true, 'cfg', (v_cfg - 'words') || jsonb_build_object('words', '[]'::jsonb, 'words_n', jsonb_array_length(v_cfg -> 'words')));
end $$;

-- 準備好了（只在大廳）
create or replace function public.warmth_link_party_ready(p_room uuid, p_ready boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); s public.warmth_link_party_seats := public.warmth_link__party_me(p_room, me);
begin
  if r.phase <> 'lobby' then raise exception 'LINK_TOO_LATE: 遊戲已經開始了'; end if;
  if s.seat >= 100 then raise exception 'LINK_BAD: 觀戰的人不用準備'; end if;
  update public.warmth_link_party_seats set ready = coalesce(p_ready, true), seen_at = now() where room = p_room and seat = s.seat;
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true);
end $$;

-- 換到觀戰席／回到玩家座位（只在大廳）
create or replace function public.warmth_link_party_watch(p_room uuid, p_watch boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); s public.warmth_link_party_seats := public.warmth_link__party_me(p_room, me);
  m jsonb := public.warmth_link__party_mode(r.mode); v_seat integer;
begin
  if r.phase <> 'lobby' then raise exception 'LINK_TOO_LATE: 遊戲進行中，下一局才能換'; end if;
  if p_watch and s.seat < 100 then v_seat := public.warmth_link__party_free(p_room, true, 0);
  elsif not p_watch and s.seat >= 100 then
    if (select count(*) from public.warmth_link_party_seats where room = p_room and seat < 100) >= (m ->> 'max')::integer then
      raise exception 'LINK_LIMIT: 玩家座位滿了';
    end if;
    v_seat := public.warmth_link__party_free(p_room, false, (m ->> 'max')::integer);
  else return jsonb_build_object('ok', true, 'seat', s.seat); end if;
  if v_seat is null then raise exception 'LINK_LIMIT: 座位滿了'; end if;
  update public.warmth_link_party_seats set seat = v_seat, ready = false where room = p_room and seat = s.seat;
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true, 'seat', v_seat);
end $$;

-- 房主請一位 AI 角色坐下（p_seat 給了就是改那位的人格）。p_ai：{ id, name, avatar（data URL，40 KB 以內）, persona }
create or replace function public.warmth_link_party_ai_add(p_room uuid, p_ai jsonb, p_seat integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); m jsonb := public.warmth_link__party_mode(r.mode);
  v_id text; v_name text; v_av text; v_pe text; v_seat integer; v_ai jsonb;
begin
  if r.host is distinct from me then raise exception 'LINK_FORBIDDEN: 只有房主可以請 AI 角色'; end if;
  if r.phase <> 'lobby' then raise exception 'LINK_TOO_LATE: 遊戲已經開始了'; end if;
  if jsonb_typeof(p_ai) <> 'object' then raise exception 'LINK_BAD: 角色資料不對'; end if;
  v_id := left(coalesce(p_ai ->> 'id', ''), 40);
  v_name := public.warmth_link__line(p_ai ->> 'name', 24);
  v_pe := coalesce(p_ai ->> 'persona', '');
  if v_id !~ '^[A-Za-z0-9_:.-]{1,40}$' or v_name = '' or v_pe !~ '^[a-z]{0,12}$' then raise exception 'LINK_BAD: 角色資料不對'; end if;
  v_av := public.warmth_link__img(p_ai ->> 'avatar', 40960, '角色頭像');
  v_ai := jsonb_build_object('id', v_id, 'name', v_name, 'persona', v_pe, 'avatar', v_av);
  if p_seat is not null then
    update public.warmth_link_party_seats set ai = v_ai where room = p_room and seat = p_seat and ai is not null;
    if not found then raise exception 'LINK_NOT_FOUND: 這個座位沒有 AI 角色'; end if;
    perform public.warmth_link__party_bump(p_room, true);
    return jsonb_build_object('ok', true, 'seat', p_seat);
  end if;
  if exists (select 1 from public.warmth_link_party_seats where room = p_room and ai ->> 'id' = v_id) then
    raise exception 'LINK_ALREADY: 這個角色已經在房間裡了';
  end if;
  if (select count(*) from public.warmth_link_party_seats where room = p_room and seat < 100) >= (m ->> 'max')::integer then
    raise exception 'LINK_LIMIT: 玩家座位滿了';
  end if;
  v_seat := public.warmth_link__party_free(p_room, false, (m ->> 'max')::integer);
  insert into public.warmth_link_party_seats(room, seat, ai, ready) values (p_room, v_seat, v_ai, true);
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true, 'seat', v_seat);
end $$;

-- 房主請人離開（被請離的帳號不能再用房間碼回來；遊戲中的玩家座位留著，之後自動補交）
create or replace function public.warmth_link_party_kick(p_room uuid, p_seat integer) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); s public.warmth_link_party_seats; v_name text;
begin
  if r.host is distinct from me then raise exception 'LINK_FORBIDDEN: 只有房主可以請人離開'; end if;
  select * into s from public.warmth_link_party_seats where room = p_room and seat = p_seat;
  if s.room is null then raise exception 'LINK_NOT_FOUND: 這個座位是空的'; end if;
  if s.pid = me then raise exception 'LINK_BAD: 不能請自己離開'; end if;
  v_name := public.warmth_link__party_name(p_room, p_seat);
  if r.phase = 'lobby' or s.seat >= 100 or s.seat >= r.size then
    delete from public.warmth_link_party_seats where room = p_room and seat = p_seat;
  elsif s.ai is not null then
    raise exception 'LINK_BAD: 遊戲進行中不能請 AI 角色離開';
  else
    update public.warmth_link_party_seats set left_at = now(), ready = false where room = p_room and seat = p_seat;
  end if;
  if s.pid is not null then
    update public.warmth_link_party_rooms set ext = jsonb_set(ext, '{kicked}', coalesce(ext -> 'kicked', '[]'::jsonb) || to_jsonb(s.pid::text)) where id = p_room;
  end if;
  perform public.warmth_link__party_sys(p_room, r.n, v_name || ' 離開了房間');
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true);
end $$;

-- 把房主交給另一位真人
create or replace function public.warmth_link_party_host_set(p_room uuid, p_seat integer) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); s public.warmth_link_party_seats;
begin
  if r.host is distinct from me then raise exception 'LINK_FORBIDDEN: 只有房主可以交棒'; end if;
  select * into s from public.warmth_link_party_seats where room = p_room and seat = p_seat;
  if s.room is null or s.pid is null or s.left_at is not null then raise exception 'LINK_BAD: 只能交給房間裡的真人'; end if;
  update public.warmth_link_party_rooms set host = s.pid where id = p_room;
  perform public.warmth_link__party_sys(p_room, r.n, public.warmth_link__name(s.pid) || ' 接手當房主');
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true);
end $$;

-- 開始（房主）。玩家座位重新排成 0～N-1，傳遞順序、亂數種子、第一回合的截止時間由伺服器定
create or replace function public.warmth_link_party_start(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); m jsonb := public.warmth_link__party_mode(r.mode);
  v_n integer; v_ai integer; v_wait integer; v_ord integer[]; v_hu integer[]; v_aiq integer[]; v_major integer[]; v_minor integer[]; mi integer := 0; ma integer := 0; x integer; v_solo integer;
begin
  if r.host is distinct from me then raise exception 'LINK_FORBIDDEN: 只有房主可以開始'; end if;
  if r.phase <> 'lobby' then raise exception 'LINK_TOO_LATE: 已經開始了'; end if;
  select count(*), count(*) filter (where ai is not null), count(*) filter (where ai is null and pid is distinct from me and not ready)
    into v_n, v_ai, v_wait from public.warmth_link_party_seats where room = p_room and seat < 100;
  if v_n < (m ->> 'min')::integer then raise exception 'LINK_BAD: %至少要 % 人（現在 % 人），可以請 AI 角色補位', m ->> 'zh', m ->> 'min', v_n; end if;
  if v_n > (m ->> 'max')::integer then raise exception 'LINK_BAD: %最多 % 人', m ->> 'zh', m ->> 'max'; end if;
  if coalesce((m ->> 'needAI')::boolean, false) and v_ai = 0 then raise exception 'LINK_BAD: AI 異想世界要有 AI 角色一起玩'; end if;
  if v_wait > 0 then raise exception 'LINK_BAD: 還有 % 位沒按準備', v_wait; end if;
  -- 座位排成 0～N-1（照原本的順序）
  update public.warmth_link_party_seats set seat = seat + 200 where room = p_room and seat < 100;
  update public.warmth_link_party_seats s set seat = q.k from (
    select seat, (row_number() over (order by seat) - 1)::integer as k from public.warmth_link_party_seats where room = p_room and seat >= 200
  ) q where s.room = p_room and s.seat = q.seat;
  -- 傳遞順序：AI 異想世界把真人和 AI 交錯排（DPEngine.chain.passOrder）
  select coalesce(array_agg(seat order by seat) filter (where ai is null), '{}'), coalesce(array_agg(seat order by seat) filter (where ai is not null), '{}')
    into v_hu, v_aiq from public.warmth_link_party_seats where room = p_room and seat < v_n;
  if r.fam = 'chain' and coalesce((m ->> 'interleave')::boolean, false) then
    if cardinality(v_hu) >= cardinality(v_aiq) then v_major := v_hu; v_minor := v_aiq; else v_major := v_aiq; v_minor := v_hu; end if;
    v_ord := '{}';
    for x in 0 .. v_n - 1 loop
      if mi < cardinality(v_minor) and floor((x + 1) * cardinality(v_minor)::numeric / v_n) > mi then mi := mi + 1; v_ord := v_ord || v_minor[mi];
      else ma := ma + 1; v_ord := v_ord || v_major[ma]; end if;
    end loop;
  else
    v_ord := array(select generate_series(0, v_n - 1));
  end if;
  v_solo := coalesce((select seat from public.warmth_link_party_seats where room = p_room and pid = me and seat < v_n), 0);
  update public.warmth_link_party_seats set score = 0, streak = 0, left_at = null where room = p_room;
  delete from public.warmth_link_party_pages where room = p_room;
  delete from public.warmth_link_party_drafts where room = p_room;
  delete from public.warmth_link_party_turns where room = p_room;
  delete from public.warmth_link_party_ops where room = p_room;
  delete from public.warmth_link_party_fx where room = p_room;
  update public.warmth_link_party_rooms set phase = 'play', sub = '', size = v_n, ord = v_ord, step = 0, n = -1,
    seed = floor(random() * 4294967296)::bigint, started_at = now(), ended_at = null, pos = null, bytes = 0,
    cfg = jsonb_set(cfg, '{seats}', to_jsonb(v_n)),
    ext = jsonb_build_object('kicked', coalesce(ext -> 'kicked', '[]'::jsonb), 'used', '[]'::jsonb, 'titles', '{}'::jsonb, 'solo', v_solo),
    steps = case when r.fam <> 'chain' then 0 when coalesce((m ->> 'endless')::boolean, false) then 99
                 when m ->> 'flow' = 'frames' and coalesce((cfg ->> 'steps')::integer, 0) > 0 then greatest(v_n, (cfg ->> 'steps')::integer) else v_n end,
    total = case when r.fam <> 'guess' then 0 when coalesce((m ->> 'solo')::boolean, false) then (cfg ->> 'rounds')::integer else (cfg ->> 'rounds')::integer * v_n end,
    deadline = case when r.fam = 'chain' then now() + make_interval(secs => public.warmth_link__party_secs(cfg, public.warmth_link__party_kind(r.mode, 0))) end
    where id = p_room;
  if r.fam = 'guess' then perform public.warmth_link__party_turn(p_room); end if;
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true, 'size', v_n);
end $$;

-- ===================== 傳話 =====================

-- 交這一頁。p_step 要是現在這一頁（不是就回 stale，畫面重新拿題目）；p_title：第一頁的秘密題目（依樣畫葫蘆、動畫、漫畫的畫冊標題）
create or replace function public.warmth_link_party_submit(p_room uuid, p_step integer, p_txt text default null, p_draw jsonb default null,
  p_seat integer default null, p_title text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); v_seat integer; b integer; v_kind text;
  v_txt text; v_draw jsonb; sz integer; v_title text;
begin
  perform public.warmth_link__party_tick(p_room);
  select * into r from public.warmth_link_party_rooms where id = p_room;
  v_seat := public.warmth_link__party_actor(r, me, p_seat);
  if r.fam <> 'chain' or r.phase <> 'play' or p_step is distinct from r.step then
    return jsonb_build_object('ok', false, 'state', 'stale', 'step', r.step, 'phase', r.phase);
  end if;
  if v_seat >= r.size then raise exception 'LINK_FORBIDDEN: 你這一局在觀戰'; end if;
  b := public.warmth_link__party_book(r.ord, v_seat, r.step);
  if exists (select 1 from public.warmth_link_party_pages where room = p_room and book = b and step = r.step) then
    return jsonb_build_object('ok', false, 'state', 'done');
  end if;
  v_kind := public.warmth_link__party_kind(r.mode, r.step);
  if v_kind in ('write', 'guess', 'story') then
    v_txt := public.warmth_link__party_clip(p_txt, 60);
    v_draw := null;
  else
    v_draw := public.warmth_link__party_draw(p_draw);
    v_txt := case when v_kind = 'panel' then nullif(public.warmth_link__party_clip(p_txt, 40), '') end;
  end if;
  perform public.warmth_link__safe(coalesce(v_txt, ''));
  sz := coalesce(octet_length(v_draw::text), 0);
  if r.bytes + sz > 67108864 then raise exception 'LINK_TOO_BIG: 這一局的畫冊太大了，請房主收尾'; end if;
  insert into public.warmth_link_party_pages(room, book, step, seat, kind, txt, draw) values (p_room, b, r.step, v_seat, v_kind, v_txt, v_draw);
  delete from public.warmth_link_party_drafts where room = p_room and seat = v_seat;
  v_title := public.warmth_link__party_clip(p_title, 60);
  if r.step = 0 and v_kind in ('draw', 'frame', 'panel') and v_title <> '' then
    perform public.warmth_link__safe(v_title);
    update public.warmth_link_party_rooms set ext = jsonb_set(ext, array['titles', b::text], to_jsonb(v_title)) where id = p_room;
  end if;
  update public.warmth_link_party_rooms set bytes = bytes + sz where id = p_room;
  perform public.warmth_link__party_advance(p_room);
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true);
end $$;

-- 草稿（時間到時拿去補交；斷線回來時還原）。1.5 秒內再送會略過
create or replace function public.warmth_link_party_draft(p_room uuid, p_step integer, p_txt text default null, p_draw jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms; s public.warmth_link_party_seats; b integer; v_kind text;
begin
  select * into r from public.warmth_link_party_rooms where id = p_room for share;
  if r.id is null then raise exception 'LINK_NOT_FOUND: 這個房間已經關閉了'; end if;
  s := public.warmth_link__party_me(p_room, me);
  if r.fam <> 'chain' or r.phase <> 'play' or p_step is distinct from r.step or s.seat >= r.size or s.left_at is not null then
    return jsonb_build_object('ok', false, 'state', 'stale');
  end if;
  b := public.warmth_link__party_book(r.ord, s.seat, r.step);
  if exists (select 1 from public.warmth_link_party_pages where room = p_room and book = b and step = r.step) then
    return jsonb_build_object('ok', false, 'state', 'done');
  end if;
  if exists (select 1 from public.warmth_link_party_drafts where room = p_room and seat = s.seat and step = r.step and at > now() - interval '1500 milliseconds') then
    return jsonb_build_object('ok', false, 'state', 'fast');
  end if;
  v_kind := public.warmth_link__party_kind(r.mode, r.step);
  insert into public.warmth_link_party_drafts(room, seat, step, txt, draw, at)
  values (p_room, s.seat, r.step, nullif(public.warmth_link__party_clip(p_txt, 60), ''),
          case when v_kind in ('write', 'guess', 'story') then null else public.warmth_link__party_draw(p_draw) end, now())
  on conflict (room, seat) do update set step = excluded.step, txt = excluded.txt, draw = excluded.draw, at = excluded.at;
  update public.warmth_link_party_seats set seen_at = now() where room = p_room and seat = s.seat and seen_at < now() - interval '4 seconds';
  return jsonb_build_object('ok', true);
end $$;

-- 無限接龍：房主收尾。這一頁大家都交了就算進去，否則這一頁整頁不算；一頁都沒有就不能收
create or replace function public.warmth_link_party_end(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); v_s integer;
begin
  if r.host is distinct from me then raise exception 'LINK_FORBIDDEN: 只有房主可以收尾'; end if;
  perform public.warmth_link__party_tick(p_room);
  select * into r from public.warmth_link_party_rooms where id = p_room;
  if r.fam <> 'chain' or r.phase <> 'play' then return jsonb_build_object('ok', false, 'state', 'stale'); end if;
  v_s := case when (select count(*) from public.warmth_link_party_pages where room = p_room and step = r.step) >= r.size then r.step + 1 else r.step end;
  if v_s < 1 then raise exception 'LINK_BAD: 至少要傳完一頁才能收尾'; end if;
  delete from public.warmth_link_party_pages where room = p_room and step >= v_s;
  delete from public.warmth_link_party_drafts where room = p_room;
  update public.warmth_link_party_rooms set steps = v_s, step = v_s, phase = 'reveal', deadline = null, ended_at = now(), pos = jsonb_build_object('b', 0, 'p', 0)
    where id = p_room;
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true, 'steps', v_s);
end $$;

-- 傳完之後拿畫冊（一次一本；p_book 省略只回本數和標題）
create or replace function public.warmth_link_party_album(p_room uuid, p_book integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms;
begin
  perform public.warmth_link__party_me(p_room, me);
  select * into r from public.warmth_link_party_rooms where id = p_room;
  if r.fam <> 'chain' or r.phase <> 'reveal' then raise exception 'LINK_FORBIDDEN: 畫冊還沒有打開'; end if;
  if p_book is null then
    return jsonb_build_object('books', r.size, 'mode', r.mode, 'fps', r.cfg -> 'fps', 'steps', r.steps,
      'owners', to_jsonb(r.ord), 'titles', coalesce(r.ext -> 'titles', '{}'::jsonb));
  end if;
  if p_book < 0 or p_book >= r.size then raise exception 'LINK_BAD: 沒有這一本'; end if;
  return jsonb_build_object('book', p_book, 'owner', r.ord[p_book + 1],
    'title', coalesce((select case when kind in ('write', 'panel') and coalesce(txt, '') <> '' then txt end from public.warmth_link_party_pages
                       where room = p_room and book = p_book and step = 0), r.ext -> 'titles' ->> p_book::text, ''),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('seat', seat, 'kind', kind, 'step', step, 'text', txt, 'draw', draw, 'auto', auto) order by step)
                       from public.warmth_link_party_pages where room = p_room and book = p_book), '[]'::jsonb));
end $$;

-- 畫冊回放：房主翻到哪一頁（大家跟著翻）；p_p＝頁數（最後一頁的下一頁）表示這一本翻完、公布結果；p_b 是 null＝全部打開
create or replace function public.warmth_link_party_reveal(p_room uuid, p_b integer default null, p_p integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room);
begin
  if r.host is distinct from me then raise exception 'LINK_FORBIDDEN: 只有房主可以翻頁'; end if;
  if r.phase <> 'reveal' then raise exception 'LINK_TOO_LATE: 現在不是看畫冊的時候'; end if;
  if p_b is not null and (p_b < 0 or p_b >= r.size or p_p is null or p_p < 0 or p_p > r.steps) then raise exception 'LINK_BAD: 沒有這一頁'; end if;
  update public.warmth_link_party_rooms set pos = case when p_b is null then null else jsonb_build_object('b', p_b, 'p', p_p) end where id = p_room;
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true);
end $$;

-- 畫冊的表情、留言、投票（p_seat：房主替 AI 角色）。react／unreact：k＝'本.頁'、v＝表情；comment：k＝'本.頁'、v＝留言；vote：k＝best｜fun、v＝'本.頁'｜本（'' 取消）
create or replace function public.warmth_link_party_fx_add(p_room uuid, p_kind text, p_k text, p_v text default '', p_seat integer default null, p_demo boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); v_seat integer; v_v text := coalesce(p_v, ''); v_id bigint;
begin
  if p_seat is null then v_seat := (public.warmth_link__party_me(p_room, me)).seat; else v_seat := public.warmth_link__party_actor(r, me, p_seat); end if;
  if r.fam <> 'chain' or r.phase <> 'reveal' then raise exception 'LINK_TOO_LATE: 現在不是看畫冊的時候'; end if;
  perform public.warmth_link__hit(me, 'party_fx', 120, interval '1 minute', '按得太快了，休息一下');
  if p_kind in ('react', 'unreact') then
    if coalesce(p_k, '') !~ '^[0-9]{1,2}\.[0-9]{1,2}$' or v_v not in ('😂', '😍', '👏', '😳', '🤯', '❤️') then raise exception 'LINK_BAD: 表情不對'; end if;
  elsif p_kind = 'comment' then
    v_v := public.warmth_link__party_clip(v_v, 80);
    if coalesce(p_k, '') !~ '^[0-9]{1,2}\.[0-9]{1,2}$' or v_v = '' then raise exception 'LINK_BAD: 留言不對'; end if;
    perform public.warmth_link__safe(v_v);
  elsif p_kind = 'vote' then
    if p_k not in ('best', 'fun') or not (v_v = '' or (p_k = 'best' and v_v ~ '^[0-9]{1,2}\.[0-9]{1,2}$') or (p_k = 'fun' and v_v ~ '^[0-9]{1,2}$')) then
      raise exception 'LINK_BAD: 投票不對';
    end if;
  else raise exception 'LINK_BAD: 不認得的動作'; end if;
  insert into public.warmth_link_party_fx(room, seat, kind, k, v, demo) values (p_room, v_seat, p_kind, p_k, v_v, coalesce(p_demo, false)) returning id into v_id;
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ===================== 你畫我猜 =====================

-- 畫家送三個候選詞（從自己裝置的題庫挑；p_choices：[{ w, cat, lv, alts, ans }]，ans 是網頁正規化過的寫法（含簡體））。
-- 這一輪伺服器放了自訂詞的話，第一個一定是它。已經送過就回原本的
create or replace function public.warmth_link_party_choices(p_room uuid, p_n integer, p_choices jsonb, p_seat integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); t public.warmth_link_party_turns; v_seat integer;
  v_out jsonb := '[]'::jsonb; e jsonb; w text; v_used jsonb; cnt integer := 0; ws text[] := '{}';
begin
  perform public.warmth_link__party_tick(p_room);
  select * into r from public.warmth_link_party_rooms where id = p_room;
  v_seat := public.warmth_link__party_actor(r, me, p_seat);
  select * into t from public.warmth_link_party_turns where room = p_room and n = p_n;
  if r.fam <> 'guess' or r.phase <> 'play' or r.sub <> 'choose' or r.n is distinct from p_n or t.room is null then
    return jsonb_build_object('ok', false, 'state', 'stale');
  end if;
  if not (v_seat = any(t.drawers)) then raise exception 'LINK_FORBIDDEN: 這一輪不是你畫'; end if;
  if t.choices is null then
    if jsonb_typeof(p_choices) <> 'array' then raise exception 'LINK_BAD: 題目格式不對'; end if;
    v_used := coalesce(r.ext -> 'used', '[]'::jsonb);
    if t.custom is not null then
      select x into e from jsonb_array_elements(p_choices) x where jsonb_typeof(x) = 'object' and x ->> 'w' = t.custom limit 1;
      v_out := jsonb_build_array(jsonb_build_object('w', t.custom, 'cat', 'custom', 'lv', 2, 'alts', '[]'::jsonb,
        'ans', coalesce((select jsonb_agg(a) from (select distinct left(public.warmth_link__party_norm(x), 24) as a
                         from jsonb_array_elements_text(case when jsonb_typeof(e -> 'ans') = 'array' then e -> 'ans' else '[]'::jsonb end) as y(x)
                         limit 12) q where a <> ''), '[]'::jsonb)));
      ws := array[t.custom]; cnt := 1;
    end if;
    for e in select x from jsonb_array_elements(p_choices) x limit 8 loop
      exit when cnt >= 3;
      continue when jsonb_typeof(e) <> 'object';
      w := public.warmth_link__party_clip(e ->> 'w', 12);
      continue when w = '' or w = any(ws) or v_used ? w;
      perform public.warmth_link__safe(w);
      v_out := v_out || jsonb_build_array(jsonb_build_object('w', w,
        'cat', case when coalesce(e ->> 'cat', '') ~ '^[a-z]{2,12}$' then e ->> 'cat' else '' end,
        'lv', case when e ->> 'lv' in ('1', '2', '3') then (e ->> 'lv')::integer else 2 end,
        'alts', coalesce((select jsonb_agg(a) from (select public.warmth_link__party_clip(x, 24) as a
                          from jsonb_array_elements_text(case when jsonb_typeof(e -> 'alts') = 'array' then e -> 'alts' else '[]'::jsonb end) as y(x) limit 8) q where a <> ''), '[]'::jsonb),
        'ans', coalesce((select jsonb_agg(a) from (select distinct left(public.warmth_link__party_norm(x), 24) as a
                         from jsonb_array_elements_text(case when jsonb_typeof(e -> 'ans') = 'array' then e -> 'ans' else '[]'::jsonb end) as y(x) limit 12) q where a <> ''), '[]'::jsonb)));
      ws := ws || w; cnt := cnt + 1;
    end loop;
    if cnt = 0 then raise exception 'LINK_BAD: 題目格式不對'; end if;
    update public.warmth_link_party_turns set choices = v_out where room = p_room and n = p_n;
    perform public.warmth_link__party_bump(p_room, false);
  else
    v_out := t.choices;
  end if;
  return jsonb_build_object('ok', true, 'choices', (select jsonb_agg(jsonb_build_object('w', c ->> 'w', 'cat', c ->> 'cat', 'lv', (c ->> 'lv')::integer) order by i)
                                                   from jsonb_array_elements(v_out) with ordinality as x(c, i)));
end $$;

-- 畫家選詞（雙人共畫、接力時兩位畫家誰先選都算）
create or replace function public.warmth_link_party_choose(p_room uuid, p_n integer, p_i integer, p_seat integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); t public.warmth_link_party_turns; v_seat integer; w text;
begin
  perform public.warmth_link__party_tick(p_room);
  select * into r from public.warmth_link_party_rooms where id = p_room;
  v_seat := public.warmth_link__party_actor(r, me, p_seat);
  select * into t from public.warmth_link_party_turns where room = p_room and n = p_n;
  if r.fam <> 'guess' or r.phase <> 'play' or r.sub <> 'choose' or r.n is distinct from p_n or t.room is null then
    return jsonb_build_object('ok', false, 'state', 'stale');
  end if;
  if not (v_seat = any(t.drawers)) then raise exception 'LINK_FORBIDDEN: 這一輪不是你畫'; end if;
  if t.choices is null or p_i is null or p_i < 0 or p_i >= jsonb_array_length(t.choices) then raise exception 'LINK_BAD: 沒有這個選項'; end if;
  w := public.warmth_link__party_pick(p_room, p_i, false);
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true, 'word', w);
end $$;

-- 畫家的即時筆畫（每 0.3 秒左右一批）。p_body：[{ k:'add'|'undo'|'redo'|'partial', op }]
create or replace function public.warmth_link_party_ink(p_room uuid, p_n integer, p_body jsonb, p_seat integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms; t public.warmth_link_party_turns; v_seat integer; v_bytes integer;
  v_relay integer; k0 integer; k1 integer; v_ink jsonb; v_id bigint;
begin
  select * into r from public.warmth_link_party_rooms where id = p_room for share;
  if r.id is null or r.phase = 'closed' then raise exception 'LINK_NOT_FOUND: 這個房間已經關閉了'; end if;
  if r.fam <> 'guess' or r.phase <> 'play' or r.sub <> 'draw' or r.n is distinct from p_n then return jsonb_build_object('ok', false, 'state', 'stale'); end if;
  if now() > r.deadline + interval '1 second' then return jsonb_build_object('ok', false, 'state', 'late'); end if;
  v_seat := public.warmth_link__party_actor(r, me, p_seat);
  select * into t from public.warmth_link_party_turns where room = p_room and n = p_n;
  if not (v_seat = any(t.drawers)) then raise exception 'LINK_FORBIDDEN: 這一輪不是你畫'; end if;
  if jsonb_typeof(p_body) <> 'array' or jsonb_array_length(p_body) not between 1 and 400 then raise exception 'LINK_BAD: 筆畫格式不對'; end if;
  v_bytes := octet_length(p_body::text);
  if v_bytes > 65536 then raise exception 'LINK_TOO_BIG: 一次送太多筆畫了'; end if;
  -- 接力繪畫：只有輪到的那位可以畫（換手前後各給 2 秒）
  v_relay := (public.warmth_link__party_mode(r.mode) ->> 'relay')::integer;
  if v_relay is not null and cardinality(t.drawers) = 2 and t.draw_at is not null then
    k0 := floor(extract(epoch from (now() - t.draw_at)) / v_relay)::integer;
    k1 := greatest(0, floor(extract(epoch from (now() - interval '2 seconds' - t.draw_at)) / v_relay)::integer);
    if t.drawers[(k0 % 2) + 1] <> v_seat and t.drawers[(k1 % 2) + 1] <> v_seat then return jsonb_build_object('ok', false, 'state', 'wait'); end if;
  end if;
  update public.warmth_link_party_turns set ink = jsonb_set(ink, array[v_seat::text], jsonb_build_object(
      'b', coalesce((ink -> v_seat::text ->> 'b')::bigint, 0) + v_bytes, 'r', coalesce((ink -> v_seat::text ->> 'r')::integer, 0) + 1))
    where room = p_room and n = p_n returning ink -> v_seat::text into v_ink;
  if (v_ink ->> 'b')::bigint > 2500000 or (v_ink ->> 'r')::integer > 3000 then raise exception 'LINK_TOO_BIG: 這一輪畫太多筆了'; end if;
  insert into public.warmth_link_party_ops(room, n, seat, body) values (p_room, p_n, v_seat, p_body) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- 說一句話（作答時間：猜答案；畫家和猜中的人說的話只有知道答案的人看得到）。p_norm：網頁轉成簡體、正規化過的同一句
create or replace function public.warmth_link_party_say(p_room uuid, p_text text, p_norm text default null, p_seat integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); t public.warmth_link_party_turns; s public.warmth_link_party_seats;
  v_seat integer; v_txt text; g1 text; g2 text; verdict text; v2 text; k integer; v_pts integer; v_st integer;
begin
  perform public.warmth_link__party_tick(p_room);
  select * into r from public.warmth_link_party_rooms where id = p_room;
  if p_seat is null then
    s := public.warmth_link__party_me(p_room, me);
    if s.left_at is not null then raise exception 'LINK_FORBIDDEN: 你已經離開這個房間，重新加入才能說話'; end if;
    v_seat := s.seat;
    perform public.warmth_link__hit(me, 'party_say', 120, interval '1 minute', '說得太快了，休息一下');
  else
    v_seat := public.warmth_link__party_actor(r, me, p_seat);
    perform public.warmth_link__hit(me, 'party_say_ai', 300, interval '1 minute', '角色說得太快了');
  end if;
  v_txt := public.warmth_link__party_clip(p_text, 60);
  if v_txt = '' then return jsonb_build_object('kind', 'empty'); end if;
  perform public.warmth_link__safe(v_txt);
  if not (r.fam = 'guess' and r.phase = 'play' and r.sub = 'draw') then
    insert into public.warmth_link_party_chat(room, seat, kind, n, txt) values (p_room, v_seat, 'chat', r.n, v_txt);
    perform public.warmth_link__party_bump(p_room, true);
    return jsonb_build_object('kind', 'chat');
  end if;
  if v_seat >= r.size then return jsonb_build_object('kind', 'watch'); end if;
  select * into t from public.warmth_link_party_turns where room = p_room and n = r.n;
  if v_seat = any(t.drawers) or v_seat is not distinct from t.helper
     or exists (select 1 from jsonb_array_elements(t.guessed) g where (g ->> 'seat')::integer = v_seat) then
    insert into public.warmth_link_party_chat(room, seat, kind, n, txt) values (p_room, v_seat, 'known', r.n, v_txt);
    perform public.warmth_link__party_bump(p_room, true);
    return jsonb_build_object('kind', 'known');
  end if;
  g1 := public.warmth_link__party_norm(v_txt);
  g2 := nullif(left(public.warmth_link__party_norm(p_norm), 60), '');
  if g2 is not null and char_length(g2) <> char_length(g1) then g2 := null; end if;
  verdict := public.warmth_link__party_judge(g1, t.answers);
  if verdict <> 'exact' and g2 is not null and g2 <> g1 then
    v2 := public.warmth_link__party_judge(g2, t.answers);
    verdict := case when 'exact' in (verdict, v2) then 'exact' when 'typo' in (verdict, v2) then 'typo' when 'close' in (verdict, v2) then 'close' else 'no' end;
  end if;
  if verdict in ('exact', 'typo') then
    k := jsonb_array_length(t.guessed);
    v_pts := case k when 0 then 300 when 1 then 250 when 2 then 200 else 100 end;
    update public.warmth_link_party_seats set streak = streak + 1 where room = p_room and seat = v_seat returning streak into v_st;
    if v_st % 3 = 0 then v_pts := v_pts + 100; end if;
    update public.warmth_link_party_seats set score = score + v_pts where room = p_room and seat = v_seat;
    update public.warmth_link_party_seats set score = score + 50 where room = p_room and seat = any(t.drawers);
    update public.warmth_link_party_turns set guessed = guessed || jsonb_build_array(jsonb_build_object('seat', v_seat, 'order', k + 1, 'pts', v_pts,
      'typo', verdict = 'typo', 'at', public.warmth_link__party_ms(now()))) where room = p_room and n = r.n;
    insert into public.warmth_link_party_chat(room, seat, kind, n, pts, ord) values (p_room, v_seat, 'correct', r.n, v_pts, k + 1);
    -- 還在的人都猜中了：畫家每人再 +200，這一輪提前結束
    if not exists (select 1 from public.warmth_link_party_seats x where x.room = p_room and x.seat < r.size and x.seat <> v_seat
                   and not (x.seat = any(t.drawers)) and x.seat is distinct from t.helper and not public.warmth_link__party_absent(p_room, x.seat)
                   and not exists (select 1 from jsonb_array_elements(t.guessed) g where (g ->> 'seat')::integer = x.seat)) then
      update public.warmth_link_party_seats set score = score + 200 where room = p_room and seat = any(t.drawers);
      update public.warmth_link_party_turns set all_in = true where room = p_room and n = r.n;
      perform public.warmth_link__party_end_turn(p_room, '');
    end if;
    perform public.warmth_link__party_bump(p_room, true);
    return jsonb_build_object('kind', 'correct', 'pts', v_pts, 'order', k + 1, 'typo', verdict = 'typo');
  end if;
  insert into public.warmth_link_party_chat(room, seat, kind, n, txt) values (p_room, v_seat, 'guess', r.n, v_txt);
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('kind', case when verdict = 'close' then 'close' else 'guess' end);
end $$;

-- AI 角色說的一句台詞（房主的裝置代發；demo：示範台詞，不是模型說的）
create or replace function public.warmth_link_party_line(p_room uuid, p_seat integer, p_text text, p_demo boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); v_seat integer; v_txt text := public.warmth_link__party_clip(p_text, 60);
begin
  v_seat := public.warmth_link__party_actor(r, me, p_seat);
  if v_txt = '' then return jsonb_build_object('ok', false); end if;
  perform public.warmth_link__safe(v_txt);
  perform public.warmth_link__hit(me, 'party_line', 60, interval '1 minute', '角色說得太多了');
  insert into public.warmth_link_party_chat(room, seat, kind, n, txt, demo) values (p_room, v_seat, 'line', r.n, v_txt, coalesce(p_demo, false));
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true);
end $$;

-- 檢舉。p_n：檢舉這一輪的畫（畫面上寫了答案、不當的內容、故意亂畫）；還在的猜題人過半檢舉，這一輪提前結束、畫家不計分。
-- p_seat：檢舉一位玩家（騷擾、不當內容、洗版、作弊、其他），交給管理員看
create or replace function public.warmth_link_party_report(p_room uuid, p_reason text, p_n integer default null, p_seat integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room); s public.warmth_link_party_seats; t public.warmth_link_party_turns;
  x public.warmth_link_party_seats; v_have integer; v_need integer; v_target uuid;
begin
  s := public.warmth_link__party_me(p_room, me);
  if p_n is not null then
    if coalesce(p_reason, '') not in ('畫面上寫了答案', '不當的內容', '故意亂畫') then raise exception 'LINK_BAD: 請選一個檢舉原因'; end if;
    perform public.warmth_link__party_tick(p_room);
    select * into r from public.warmth_link_party_rooms where id = p_room;
    select * into t from public.warmth_link_party_turns where room = p_room and n = p_n;
    if r.fam <> 'guess' or r.phase <> 'play' or r.sub <> 'draw' or r.n is distinct from p_n or t.room is null then
      return jsonb_build_object('state', 'over');
    end if;
    if s.seat >= r.size or s.seat = any(t.drawers) or s.seat is not distinct from t.helper then raise exception 'LINK_FORBIDDEN: 只有猜題的人可以檢舉這張畫'; end if;
    select pid into v_target from public.warmth_link_party_seats where room = p_room and seat = any(t.drawers) and pid is not null order by seat limit 1;
    insert into public.warmth_link_party_reports(room, reporter, target, n, reason, evidence) values (p_room, me, v_target, p_n, p_reason, left(t.word, 40))
      on conflict do nothing;
    if not found then return jsonb_build_object('state', 'already'); end if;
    select count(*) into v_have from public.warmth_link_party_reports where room = p_room and n = p_n;
    select count(*) / 2 + 1 into v_need from public.warmth_link_party_seats x2 where x2.room = p_room and x2.seat < r.size and x2.ai is null
      and not (x2.seat = any(t.drawers)) and x2.seat is distinct from t.helper and not public.warmth_link__party_absent(p_room, x2.seat);
    if v_have >= v_need then
      update public.warmth_link_party_seats set score = score - 50 * jsonb_array_length(t.guessed) where room = p_room and seat = any(t.drawers);
      perform public.warmth_link__party_end_turn(p_room, p_reason);
      perform public.warmth_link__party_bump(p_room, true);
      return jsonb_build_object('state', 'ended', 'have', v_have, 'need', v_need);
    end if;
    perform public.warmth_link__party_bump(p_room, false);
    return jsonb_build_object('state', 'counted', 'have', v_have, 'need', v_need);
  end if;
  if coalesce(p_reason, '') not in ('騷擾', '不當內容', '洗版', '作弊', '其他') then raise exception 'LINK_BAD: 請選一個檢舉原因'; end if;
  select * into x from public.warmth_link_party_seats where room = p_room and seat = p_seat;
  if x.room is null or x.pid is null or x.pid = me then raise exception 'LINK_BAD: 只能檢舉房間裡的其他真人'; end if;
  perform public.warmth_link__hit(me, 'party_report', 10, interval '1 day', '今天的檢舉已經到上限了');
  insert into public.warmth_link_party_reports(room, reporter, target, reason, evidence)
  values (p_room, me, x.pid, p_reason, (select left(string_agg(txt, ' / ' order by id desc), 200) from (select id, txt from public.warmth_link_party_chat
            where room = p_room and seat = p_seat and kind in ('chat', 'guess', 'known') order by id desc limit 5) q));
  return jsonb_build_object('state', 'sent');
end $$;

-- 這一局每一輪的畫（結束的才拿得到；一次最多 20 輪）
create or replace function public.warmth_link_party_gallery(p_room uuid, p_from integer default 0, p_limit integer default 8) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_lim integer := greatest(1, least(coalesce(p_limit, 8), 20)); v_list jsonb;
begin
  perform public.warmth_link__party_me(p_room, me);
  select coalesce(jsonb_agg(jsonb_build_object('n', n, 'word', word, 'cat', cat, 'drawers', to_jsonb(drawers), 'guessed', guessed, 'reported', reported, 'draw', draw) order by n), '[]'::jsonb)
    into v_list from (select * from public.warmth_link_party_turns where room = p_room and ended_at is not null and word is not null and n >= coalesce(p_from, 0)
                      order by n limit v_lim) q;
  return jsonb_build_object('turns', v_list, 'more', jsonb_array_length(v_list) >= v_lim);
end $$;

-- ===================== 再來一局、關房間 =====================

-- 房主：回到大廳（清掉這一局；離開的人讓出座位，AI 角色留著）
create or replace function public.warmth_link_party_again(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room);
begin
  if r.host is distinct from me then raise exception 'LINK_FORBIDDEN: 只有房主可以再開一局'; end if;
  if r.phase not in ('reveal', 'done') then raise exception 'LINK_TOO_LATE: 這一局還沒結束'; end if;
  delete from public.warmth_link_party_pages where room = p_room;
  delete from public.warmth_link_party_drafts where room = p_room;
  delete from public.warmth_link_party_turns where room = p_room;
  delete from public.warmth_link_party_ops where room = p_room;
  delete from public.warmth_link_party_fx where room = p_room;
  delete from public.warmth_link_party_chat where room = p_room;
  delete from public.warmth_link_party_seats where room = p_room and (left_at is not null or (pid is null and ai is null));
  update public.warmth_link_party_seats set ready = (pid = me), score = 0, streak = 0 where room = p_room and ai is null;
  update public.warmth_link_party_rooms set phase = 'lobby', sub = '', step = 0, steps = 0, n = -1, total = 0, size = 0, ord = '{}', deadline = null,
    started_at = null, ended_at = null, pos = null, bytes = 0, ext = jsonb_build_object('kicked', coalesce(ext -> 'kicked', '[]'::jsonb)) where id = p_room;
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true);
end $$;

-- 房主關掉房間（畫冊在每個人自己的作品集裡）
create or replace function public.warmth_link_party_close(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_party_rooms := public.warmth_link__party_lock(p_room);
begin
  if r.host is distinct from me then raise exception 'LINK_FORBIDDEN: 只有房主可以關房間'; end if;
  delete from public.warmth_link_party_pages where room = p_room;
  delete from public.warmth_link_party_drafts where room = p_room;
  delete from public.warmth_link_party_ops where room = p_room;
  delete from public.warmth_link_party_turns where room = p_room;
  delete from public.warmth_link_party_fx where room = p_room;
  update public.warmth_link_party_rooms set phase = 'closed', sub = '', deadline = null where id = p_room;
  perform public.warmth_link__party_bump(p_room, true);
  return jsonb_build_object('ok', true);
end $$;

-- ===================== 排程：每小時清掉放太久的房間 =====================
-- 資料庫有 pg_cron 才排；沒有就略過（開房間時也會順便清），不會失敗。
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.unschedule(jobid) from cron.job where jobname = 'warmth-party-gc'$q$;
    execute $q$select cron.schedule('warmth-party-gc', '41 * * * *', 'select public.warmth_link__party_gc()')$q$;
  end if;
end $$;

-- ===================== 權限 =====================
-- 只給已登入的人叫 warmth_link_party_*；內部小工具 warmth_link__party_* 誰都不給
do $$
declare f record;
begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace
           and (starts_with(proname, 'warmth_link_party_') or starts_with(proname, 'warmth_link__party_'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if starts_with(f.proname, 'warmth_link_party_') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

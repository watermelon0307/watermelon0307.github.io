-- 餘溫 WARMTH · 應用市場（連網）：玩家分享的 App、主題、狀態欄、桌布、圖示包、聊天氣泡（接在 20261229 之後；可以重複執行）
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行，或跑 GitHub Actions「後端部署」選 apply（docs/deploy/README.md 第 4 步）。
-- 套用之後要重新部署 llm 函式（supabase/functions/llm/index.ts 的 /market/* 與 /admin/market*）。
-- 前端：os/Market.html（應用市場）、os/market-api.js（連網）、os/market-kit.js（白名單與安裝）；營運後台：ops/ops-market.js。
--
-- 誰能做什麼
-- * 讀：任何人（沒登入也可以）讀得到「已上架」(approved) 的作品；作者讀得到自己的每一件（包括審核中、被退回的原因）。
--   author_id（作者帳號）不開放任何人讀（欄位權限）；畫面上用 author_tag（帳號算出來的代號）分辨同一個作者。
-- * 寫：只能透過 llm 函式（/llm/market/*，用 service role 呼叫下面的 warmth_market_* 函式並帶入已驗證的帳號）。
--   玩家直接打 Supabase API（PostgREST）不能新增、修改、刪除任何一列（沒有給 insert／update／delete 權限）。
-- * 營運：審核中、被檢舉、已上架、退回、已下架的清單，上架／退回／下架／刪除，只給 service_role（營運後台 → llm 的 /admin/market*，要管理員代碼）。
--
-- 上架規則
-- * 每一件都先「審核中」，只有作者看得到；營運在後台看過、按「上架」才公開。
--   想讓「美化類、沒有附圖」的作品直接上架（App 一律要審）：warmth_config 加一筆 key = 'market_review'、value = 'false'。
--     （SQL Editor：insert into public.warmth_config(key, value) values ('market_review', 'false'::jsonb)
--        on conflict (key) do update set value = excluded.value, updated_at = now();）
-- * 內容一律是 JSON，只收認得的欄位（白名單，跟 llm 函式的 marketCheck() 與 os/market-kit.js 同一份）：
--   app（warmth.app：單檔 HTML，最多 150KB，不能載入外部網址的腳本、樣式、圖片，不能連網）、
--   theme（warmth.theme）、statusbar（warmth.statusbar）、wallpaper（warmth.wallpaper：漸層或一張圖）、icons（warmth.icons）、bubble（warmth.bubble）。
--   整份內容最多 600KB（桌布的圖最多約 450KB）；預覽圖最多約 160KB（data:image/webp|jpeg|png）。
-- * 標題、說明、標籤、作者名字跟論壇同一套全年齡規則（warmth_market__flag：色情、未成年、仇恨直接擋）。
-- * 上傳頻率：每分鐘 1 件、每天 5 件；檢舉每天 20 次。
-- * 檢舉：3 位不同的玩家檢舉、營運還沒處理，就自動先下架（hidden_by 'reports'），等營運在後台複查。
-- * 下載數：同一個帳號（沒登入時是同一台裝置）對同一件作品只算一次。

-- ======================================================================== 設定表（以前的遷移就有；沒有才建）
create table if not exists public.warmth_config (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

-- ======================================================================== 資料表
create table if not exists public.warmth_market_items (
  id           bigserial primary key,
  author_id    uuid not null references auth.users(id) on delete cascade,
  author_name  text not null default '',
  kind         text not null,
  title        text not null default '',
  descr        text not null default '',
  tags         text[] not null default '{}',
  version      text not null default '1',
  content      jsonb not null,
  size         integer not null default 0,
  preview      text,
  downloads    integer not null default 0,
  likes        integer not null default 0,
  reports      integer not null default 0,
  status       text not null default 'pending',
  hidden_by    text not null default '',
  review_note  text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  reviewed_at  timestamptz
);
alter table public.warmth_market_items add column if not exists author_tag text generated always as (
  substr(md5(author_id::text || ':warmth-market'), 1, 12)) stored;

create table if not exists public.warmth_market_likes (
  item_id     bigint not null references public.warmth_market_items(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (item_id, user_id)
);

-- 下載紀錄：k＝帳號或裝置算出來的代號（md5），同一件作品只算一次
create table if not exists public.warmth_market_dl (
  item_id     bigint not null references public.warmth_market_items(id) on delete cascade,
  k           text not null,
  created_at  timestamptz not null default now(),
  primary key (item_id, k)
);

create table if not exists public.warmth_market_reports (
  id           bigserial primary key,
  item_id      bigint not null references public.warmth_market_items(id) on delete cascade,
  reporter     uuid not null references auth.users(id) on delete cascade,
  kind         text not null default 'other',
  reason       text not null default '',
  status       text not null default 'open',
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);

-- ======================================================================== 限制條件（沒有才加）
do $$
declare r record;
begin
  for r in select * from (values
    ('warmth_market_items', 'warmth_market_items_kind_ck',   'check (kind in (''app'', ''theme'', ''statusbar'', ''wallpaper'', ''icons'', ''bubble''))'),
    ('warmth_market_items', 'warmth_market_items_len_ck',    'check (char_length(author_name) <= 24 and char_length(btrim(title)) between 1 and 30 and char_length(descr) <= 300 and char_length(version) between 1 and 16)'),
    ('warmth_market_items', 'warmth_market_items_tags_ck',   'check (cardinality(tags) <= 5 and char_length(array_to_string(tags, '','')) <= 70)'),
    ('warmth_market_items', 'warmth_market_items_size_ck',   'check (jsonb_typeof(content) = ''object'' and size between 2 and 600000)'),
    ('warmth_market_items', 'warmth_market_items_prev_ck',   'check (preview is null or (char_length(preview) <= 160000 and preview ~ ''^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$''))'),
    ('warmth_market_items', 'warmth_market_items_status_ck', 'check (status in (''pending'', ''approved'', ''rejected'', ''hidden''))'),
    ('warmth_market_items', 'warmth_market_items_hid_ck',    'check (hidden_by in ('''', ''reports'', ''ops'') and char_length(review_note) <= 300)'),
    ('warmth_market_items', 'warmth_market_items_counts_ck', 'check (downloads >= 0 and likes >= 0 and reports >= 0)'),
    ('warmth_market_reports', 'warmth_market_reports_kind_ck',   'check (kind in (''sexual'', ''minor'', ''hate'', ''harass'', ''spam'', ''privacy'', ''malware'', ''copyright'', ''other''))'),
    ('warmth_market_reports', 'warmth_market_reports_reason_ck', 'check (char_length(reason) <= 300)'),
    ('warmth_market_reports', 'warmth_market_reports_status_ck', 'check (status in (''open'', ''upheld'', ''dismissed''))')
  ) as t(tbl, name, def)
  loop
    if not exists (select 1 from pg_constraint where conname = r.name and conrelid = ('public.' || r.tbl)::regclass) then
      execute format('alter table public.%I add constraint %I %s', r.tbl, r.name, r.def);
    end if;
  end loop;
end $$;

create index if not exists warmth_market_items_feed    on public.warmth_market_items (id desc) where status = 'approved';
create index if not exists warmth_market_items_kind    on public.warmth_market_items (kind, id desc) where status = 'approved';
create index if not exists warmth_market_items_author  on public.warmth_market_items (author_id, created_at desc);
create index if not exists warmth_market_items_status  on public.warmth_market_items (status, updated_at desc);
create index if not exists warmth_market_likes_user    on public.warmth_market_likes (user_id);
create unique index if not exists warmth_market_reports_once on public.warmth_market_reports (item_id, reporter) where status = 'open';
create index if not exists warmth_market_reports_open  on public.warmth_market_reports (item_id) where status = 'open';
create index if not exists warmth_market_reports_by    on public.warmth_market_reports (reporter, created_at desc);

-- ======================================================================== 內容檢查
-- 字詞：跟論壇的 warmth_forum__flag 同一份規則（為了能單獨套用，這裡留一份）；llm 函式的 forumCheck() 也是同一份
create or replace function public.warmth_market__flag(t text) returns text
language sql immutable set search_path = public as $$
  select case
    when coalesce(t, '') ~* '(戀童|蘿莉控|正太控|兒童色情|兒少色情|幼女|幼交)' then 'minor'
    when coalesce(t, '') ~* '(未成年|國中生|高中生|小學生|國小生|小朋友|兒童|蘿莉|正太|幼童|童顏巨乳).{0,12}(裸|胸部|內褲|上床|援交|約炮|做愛|性交|性愛|色色|摸)' then 'minor'
    when coalesce(t, '') ~* '(R-?18|十八禁|18禁|NSFW|成人向|限制級|色情|情色|性愛|做愛|性交|性行為|性服務|炮友|砲友|約炮|一夜情|援交|裸照|裸體|全裸|肉文|H文|高H|陰莖|陰道|肉棒|乳頭|自慰|口交|強暴|強姦|迷姦|亂倫)'
      or coalesce(t, '') ~* '\m(sex|porn|hentai|nude|nsfw)\M' then 'sexual'
    when coalesce(t, '') ~* '(支那人|支那豬|黑鬼|死gay|死同性戀|娘炮去死|種族清洗|滅族|殺光他們|全部殺光|希特勒萬歲|納粹萬歲|怎麼不去死|快去死|去死吧|你去自殺|去自殺吧)' then 'hate'
    else null
  end
$$;
create or replace function public.warmth_market__msg(f text) returns text
language sql immutable set search_path = public as $$
  select case f
    when 'minor'  then 'MARKET_TEXT: 內容涉及未成年人的性或裸露，餘溫絕對不允許'
    when 'sexual' then 'MARKET_TEXT: 有成人或露骨的字詞；應用市場是全年齡的，請改掉再上傳'
    when 'hate'   then 'MARKET_TEXT: 有仇恨、歧視或叫人去死的字詞，請改掉再上傳'
    else 'MARKET_TEXT: 內容不符合市場守則'
  end
$$;
-- 最外層與主要區塊只收認得的欄位（細的型別、範圍在 llm 函式的 marketCheck() 檢查；這裡是最後一道，擋掉直接塞進來的怪東西）
create or replace function public.warmth_market__keys(o jsonb, allowed text[]) returns text
language sql immutable set search_path = public as $$
  select case when o is null or jsonb_typeof(o) <> 'object' then null
    else (select string_agg(k, '、') from jsonb_object_keys(o) k where not (k = any(allowed))) end
$$;
create or replace function public.warmth_market__shape(p_kind text, c jsonb) returns text
language plpgsql immutable set search_path = public as $$
declare bad text; h text;
begin
  if c is null or jsonb_typeof(c) <> 'object' then return 'MARKET_SHAPE: 內容要是一個 JSON 物件'; end if;
  if p_kind = 'app' then
    bad := public.warmth_market__keys(c, array['schema', 'schemaVersion', 'name', 'icon', 'version', 'html', 'author', 'description', 'createdAt', 'updatedAt']);
    if bad is not null then return 'MARKET_FIELD: 不認得的欄位：' || left(bad, 80); end if;
    if c->>'schema' is distinct from 'warmth.app' then return 'MARKET_SHAPE: App 的 schema 要是 warmth.app'; end if;
    if jsonb_typeof(c->'html') is distinct from 'string' then return 'MARKET_SHAPE: App 少了程式（html）'; end if;
    h := c->>'html';
    if char_length(h) > 150000 or btrim(h) = '' then return 'MARKET_SIZE: App 的程式是空的或超過 150KB'; end if;
    if h ~* '<script[^>]*\ssrc\s*=' then return 'MARKET_UNSAFE: App 不能從外部載入腳本（<script src>）'; end if;
    if h ~* '<(iframe|frame|object|embed|applet|base|portal)\M' then return 'MARKET_UNSAFE: App 不能放 iframe、object、embed、base'; end if;
    if h ~* '<meta[^>]*http-equiv' then return 'MARKET_UNSAFE: App 不能用 meta http-equiv（重新導向、改安全規則）'; end if;
    if h ~* '(src|href|action|formaction|poster|data|srcset|background)\s*=\s*["'']?\s*(https?:)?//' or h ~* 'url\(\s*["'']?\s*(https?:)?//' or h ~* '@import' then
      return 'MARKET_UNSAFE: App 不能載入外部網址（圖片、樣式、字型、連結都要放在檔案裡）'; end if;
    if h ~* '\m(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection|importScripts|SharedWorker|serviceWorker)\M' or h ~* '\mimport\s*\(' or h ~* 'new\s+Worker\M' then
      return 'MARKET_UNSAFE: App 不能連網或開背景程式（fetch、XMLHttpRequest、WebSocket、Worker…）'; end if;
    if c ? 'icon' and jsonb_typeof(c->'icon') = 'object' then
      bad := public.warmth_market__keys(c->'icon', array['emoji', 'color', 'png']);
      if bad is not null then return 'MARKET_FIELD: icon 裡不認得的欄位：' || left(bad, 80); end if;
      if coalesce(c->'icon'->>'png', '') <> '' and (char_length(c->'icon'->>'png') > 60000 or c->'icon'->>'png' !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$') then return 'MARKET_SHAPE: App 圖示要是 60KB 以內的 PNG'; end if;
    end if;
    return null;
  elsif p_kind = 'theme' then
    bad := public.warmth_market__keys(c, array['schema', 'schemaVersion', 'name', 'base', 'tokens', 'tone', 'wallpaper', 'icons', 'bubble', 'statusbar']);
    if bad is not null then return 'MARKET_FIELD: 不認得的欄位：' || left(bad, 80); end if;
    if c->>'schema' is distinct from 'warmth.theme' then return 'MARKET_SHAPE: 主題的 schema 要是 warmth.theme'; end if;
    if jsonb_typeof(c->'tokens') is distinct from 'object' then return 'MARKET_SHAPE: 主題少了 tokens'; end if;
    bad := public.warmth_market__keys(c->'tokens', array['tpl', 'bg', 'surface', 'accent', 'accent2', 'text', 'mat', 'mode', 'btn', 'font', 'fscale', 'radius', 'wBlur', 'wDim', 'wp', 'icon', 'desk']);
    if bad is not null then return 'MARKET_FIELD: tokens 裡不認得的欄位：' || left(bad, 80); end if;
    if coalesce(c->'wallpaper'->>'image', '') <> '' and c->'wallpaper'->>'image' !~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$' then return 'MARKET_SHAPE: 桌布的圖要是 data:image（webp、jpeg、png）'; end if;
    return null;
  elsif p_kind = 'statusbar' then
    bad := public.warmth_market__keys(c, array['schema', 'schemaVersion', 'name', 'style']);
    if bad is not null then return 'MARKET_FIELD: 不認得的欄位：' || left(bad, 80); end if;
    if c->>'schema' is distinct from 'warmth.statusbar' or jsonb_typeof(c->'style') is distinct from 'object' then return 'MARKET_SHAPE: 狀態欄的 schema 要是 warmth.statusbar，而且要有 style'; end if;
    bad := public.warmth_market__keys(c->'style', array['layout', 'bg', 'bgColor', 'bgColor2', 'color', 'font', 'size', 'weight', 'radius', 'time', 'seconds', 'date', 'battery', 'signal', 'wifi', 'text', 'emoji']);
    if bad is not null then return 'MARKET_FIELD: style 裡不認得的欄位：' || left(bad, 80); end if;
    return null;
  elsif p_kind = 'wallpaper' then
    bad := public.warmth_market__keys(c, array['schema', 'schemaVersion', 'name', 'type', 'colors', 'angle', 'image', 'dim', 'blur', 'light']);
    if bad is not null then return 'MARKET_FIELD: 不認得的欄位：' || left(bad, 80); end if;
    if c->>'schema' is distinct from 'warmth.wallpaper' then return 'MARKET_SHAPE: 桌布的 schema 要是 warmth.wallpaper'; end if;
    if coalesce(c->>'image', '') <> '' and c->>'image' !~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$' then return 'MARKET_SHAPE: 桌布的圖要是 data:image（webp、jpeg、png）'; end if;
    return null;
  elsif p_kind = 'icons' then
    bad := public.warmth_market__keys(c, array['schema', 'schemaVersion', 'name', 'style', 'shape', 'deco', 'color', 'scale', 'gloss', 'depth', 'shadow', 'label']);
    if bad is not null then return 'MARKET_FIELD: 不認得的欄位：' || left(bad, 80); end if;
    if c->>'schema' is distinct from 'warmth.icons' then return 'MARKET_SHAPE: 圖示包的 schema 要是 warmth.icons'; end if;
    return null;
  elsif p_kind = 'bubble' then
    bad := public.warmth_market__keys(c, array['schema', 'schemaVersion', 'name', 'theme', 'style', 'mono']);
    if bad is not null then return 'MARKET_FIELD: 不認得的欄位：' || left(bad, 80); end if;
    if c->>'schema' is distinct from 'warmth.bubble' then return 'MARKET_SHAPE: 聊天氣泡的 schema 要是 warmth.bubble'; end if;
    return null;
  end if;
  return 'MARKET_KIND: 沒有這個種類';
end $$;
-- 內容裡給人看的字（App 名字、說明、狀態欄的字）：拿去跑字詞檢查
create or replace function public.warmth_market__words(p_kind text, c jsonb) returns text
language sql immutable set search_path = public as $$
  select concat_ws(' ', c->>'name', case when p_kind = 'app' then concat_ws(' ', c->>'description', c->>'author') end,
    case when p_kind = 'statusbar' then concat_ws(' ', c->'style'->>'text', c->'style'->>'emoji') end,
    case when p_kind = 'theme' then concat_ws(' ', c->'statusbar'->>'text', c->'statusbar'->>'emoji') end)
$$;
create or replace function public.warmth_market__cfg(k text, dflt boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}') <> 'false' from public.warmth_config where key = k), dflt)
$$;

-- ======================================================================== 守門的觸發器
create or replace function public.warmth_market_items__guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare f text; e text; n1 integer; n2 integer; tg text[];
begin
  if tg_op = 'UPDATE' then
    -- 玩家沒有修改的權限；這裡只有營運與計數會進來。內容、作者、種類一律不能改
    new.author_id := old.author_id; new.kind := old.kind; new.content := old.content; new.size := old.size; new.created_at := old.created_at;
    if new.status is distinct from old.status or new.review_note is distinct from old.review_note then new.updated_at := now(); end if;
    return new;
  end if;
  if new.author_id is null then raise exception 'MARKET_AUTH: 請先登入餘溫帳號'; end if;

  new.title := left(btrim(coalesce(new.title, '')), 30);
  new.descr := left(btrim(coalesce(new.descr, '')), 300);
  new.author_name := left(btrim(coalesce(new.author_name, '')), 24);
  new.version := coalesce(nullif(left(btrim(coalesce(new.version, '')), 16), ''), '1');
  select coalesce(array_agg(t order by o), '{}') into tg from (
    select distinct on (lower(t)) t, o from (
      select left(btrim(regexp_replace(x, '[#,，、\s]+', ' ', 'g')), 12) as t, o from unnest(coalesce(new.tags, '{}')) with ordinality as u(x, o)) a
    where t <> '' order by lower(t), o) b;
  new.tags := tg[1:5];
  if new.title = '' then raise exception 'MARKET_EMPTY: 幫作品取個名字'; end if;
  if new.kind not in ('app', 'theme', 'statusbar', 'wallpaper', 'icons', 'bubble') then raise exception 'MARKET_KIND: 沒有這個種類'; end if;

  e := public.warmth_market__shape(new.kind, new.content);
  if e is not null then raise exception '%', e; end if;
  new.size := octet_length(new.content::text);
  if new.size > 600000 then raise exception 'MARKET_SIZE: 內容太大了（整份最多 600KB）'; end if;

  f := public.warmth_market__flag(concat_ws(' ', new.title, new.descr, array_to_string(new.tags, ' '), new.author_name, public.warmth_market__words(new.kind, new.content)));
  if f is not null then raise exception '%', public.warmth_market__msg(f); end if;

  select count(*) filter (where created_at > now() - interval '1 minute'), count(*)
    into n1, n2
    from public.warmth_market_items where author_id = new.author_id and created_at > now() - interval '1 day';
  if n1 >= 1 then raise exception 'MARKET_RATE: 上傳太快了，一分鐘後再試'; end if;
  if n2 >= 5 then raise exception 'MARKET_RATE: 一天最多上傳 5 件，明天再來'; end if;

  new.downloads := 0; new.likes := 0; new.reports := 0;
  new.created_at := now(); new.updated_at := now(); new.reviewed_at := null;
  new.status := 'pending'; new.hidden_by := ''; new.review_note := '';
  if new.kind <> 'app' and new.preview is null and coalesce(new.content->>'image', '') = '' and coalesce(new.content->'wallpaper'->>'image', '') = ''
     and not public.warmth_market__cfg('market_review', true) then
    new.status := 'approved';
  end if;
  return new;
end $$;
drop trigger if exists warmth_market_items_guard on public.warmth_market_items;
create trigger warmth_market_items_guard before insert or update on public.warmth_market_items
  for each row execute function public.warmth_market_items__guard();

-- 按讚：只能按已上架的
create or replace function public.warmth_market_likes__guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.warmth_market_items i where i.id = new.item_id and i.status = 'approved') then
    raise exception 'MARKET_GONE: 這件作品已經不在了';
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists warmth_market_likes_guard on public.warmth_market_likes;
create trigger warmth_market_likes_guard before insert on public.warmth_market_likes
  for each row execute function public.warmth_market_likes__guard();

-- 檢舉：對象要是已上架、而且不是自己的；每天最多 20 次
create or replace function public.warmth_market_reports__guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if new.reporter is null then raise exception 'MARKET_AUTH: 請先登入餘溫帳號'; end if;
  if not exists (select 1 from public.warmth_market_items i where i.id = new.item_id and i.status = 'approved') then raise exception 'MARKET_GONE: 這件作品已經不在了'; end if;
  if exists (select 1 from public.warmth_market_items i where i.id = new.item_id and i.author_id = new.reporter) then raise exception 'MARKET_SELF: 不能檢舉自己的作品'; end if;
  if exists (select 1 from public.warmth_market_reports r where r.item_id = new.item_id and r.reporter = new.reporter and r.status = 'open') then
    raise exception 'MARKET_DUP: 你已經檢舉過了，營運會盡快處理';
  end if;
  select count(*) into n from public.warmth_market_reports where reporter = new.reporter and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'MARKET_RATE: 今天檢舉太多次了，明天再來'; end if;
  new.status := 'open'; new.resolved_at := null; new.created_at := now();
  new.reason := left(btrim(coalesce(new.reason, '')), 300);
  return new;
end $$;
drop trigger if exists warmth_market_reports_guard on public.warmth_market_reports;
create trigger warmth_market_reports_guard before insert on public.warmth_market_reports
  for each row execute function public.warmth_market_reports__guard();

-- ======================================================================== 計數的觸發器
create or replace function public.warmth_market_likes__count() returns trigger
language plpgsql security definer set search_path = public as $$
declare iid bigint := coalesce(new.item_id, old.item_id);
begin
  update public.warmth_market_items set likes = (select count(*) from public.warmth_market_likes l where l.item_id = iid) where id = iid;
  return null;
end $$;
drop trigger if exists warmth_market_likes_count on public.warmth_market_likes;
create trigger warmth_market_likes_count after insert or delete on public.warmth_market_likes
  for each row execute function public.warmth_market_likes__count();

-- 檢舉之後：重算待處理的檢舉人數；3 位不同的玩家檢舉、還沒處理 → 先自動下架，等營運複查
create or replace function public.warmth_market_reports__after() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  select count(distinct reporter) into n from public.warmth_market_reports where item_id = new.item_id and status = 'open';
  update public.warmth_market_items
     set reports = n,
         status = case when n >= 3 and status = 'approved' then 'hidden' else status end,
         hidden_by = case when n >= 3 and status = 'approved' then 'reports' else hidden_by end,
         review_note = case when n >= 3 and status = 'approved' then '收到 3 位玩家的檢舉，先暫時下架，等營運複查' else review_note end
   where id = new.item_id;
  return null;
end $$;
drop trigger if exists warmth_market_reports_after on public.warmth_market_reports;
create trigger warmth_market_reports_after after insert on public.warmth_market_reports
  for each row execute function public.warmth_market_reports__after();

-- ======================================================================== RLS 與欄位權限
alter table public.warmth_market_items   enable row level security;
alter table public.warmth_market_likes   enable row level security;
alter table public.warmth_market_dl      enable row level security;
alter table public.warmth_market_reports enable row level security;

drop policy if exists warmth_market_items_read on public.warmth_market_items;
create policy warmth_market_items_read on public.warmth_market_items for select to anon, authenticated
  using (status = 'approved' or author_id = auth.uid());
drop policy if exists warmth_market_likes_own on public.warmth_market_likes;
create policy warmth_market_likes_own on public.warmth_market_likes for select to authenticated
  using (user_id = auth.uid());
drop policy if exists warmth_market_reports_own on public.warmth_market_reports;
create policy warmth_market_reports_own on public.warmth_market_reports for select to authenticated
  using (reporter = auth.uid());
-- warmth_market_dl：沒有任何政策＝玩家完全讀不到（只有 service_role）

-- 先全部收回，再逐欄給讀取：author_id 不給任何人讀；新增、修改、刪除一律走 llm 函式
revoke all on public.warmth_market_items, public.warmth_market_likes, public.warmth_market_dl, public.warmth_market_reports from anon, authenticated;
grant select (id, author_tag, author_name, kind, title, descr, tags, version, content, size, preview, downloads, likes, status, review_note, created_at, updated_at)
  on public.warmth_market_items to anon, authenticated;
grant select (item_id, created_at) on public.warmth_market_likes to authenticated;
grant select (id, item_id, kind, reason, status, created_at) on public.warmth_market_reports to authenticated;

-- ======================================================================== App 用的函式（只給 service_role：llm 函式驗過登入後帶入 p_user）
-- 清單用的「小看板」：不送整份內容，只送畫卡片要的幾個值
create or replace function public.warmth_market__peek(p_kind text, c jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case p_kind
    when 'app' then jsonb_build_object('emoji', c->'icon'->'emoji', 'color', c->'icon'->'color', 'name', c->'name')
    when 'theme' then jsonb_build_object('bg', c->'tokens'->'bg', 'surface', c->'tokens'->'surface', 'accent', c->'tokens'->'accent', 'text', c->'tokens'->'text',
      'tone', c->'tone', 'wall', case when c->'wallpaper'->>'type' = 'gradient' then jsonb_build_object('colors', c->'wallpaper'->'colors', 'angle', c->'wallpaper'->'angle') end)
    when 'statusbar' then jsonb_build_object('style', c->'style')
    when 'wallpaper' then jsonb_build_object('type', c->'type', 'colors', c->'colors', 'angle', c->'angle')
    when 'icons' then jsonb_build_object('style', c->'style', 'shape', c->'shape', 'color', c->'color', 'deco', c->'deco')
    when 'bubble' then jsonb_build_object('theme', c->'theme', 'style', c->'style')
    else '{}'::jsonb end
$$;

-- 作品清單：p_kind＝app|theme|statusbar|wallpaper|icons|bubble|''；p_sort＝new|hot；p_mine＝只看自己的（含審核中、退回、下架）
create or replace function public.warmth_market_list(p_user uuid, p_kind text, p_sort text, p_q text, p_mine boolean, p_offset integer, p_limit integer)
returns json language sql stable security definer set search_path = public as $$
  with q as (select nullif(btrim(replace(replace(replace(coalesce(p_q, ''), '\', ''), '%', ''), '_', '')), '') as s)
  select coalesce(json_agg(z.j order by z.rn), '[]'::json) from (
    select row_number() over (order by
             case when p_sort = 'hot' then (i.downloads + i.likes * 3 + 1)::float8 / power(extract(epoch from (now() - i.created_at)) / 86400 + 2, 0.8) end desc nulls last,
             i.id desc) as rn,
           json_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'descr', left(i.descr, 140), 'tags', i.tags, 'version', i.version,
             'author_tag', i.author_tag, 'author_name', i.author_name, 'size', i.size, 'preview', i.preview, 'peek', public.warmth_market__peek(i.kind, i.content),
             'downloads', i.downloads, 'likes', i.likes, 'status', i.status,
             'review_note', case when i.author_id = p_user then i.review_note else '' end,
             'created_at', i.created_at, 'updated_at', i.updated_at, 'mine', p_user is not null and i.author_id = p_user,
             'liked', p_user is not null and exists (select 1 from public.warmth_market_likes l where l.item_id = i.id and l.user_id = p_user)) as j
      from public.warmth_market_items i, q
     where (case when coalesce(p_mine, false) then p_user is not null and i.author_id = p_user else i.status = 'approved' end)
       and (coalesce(p_kind, '') = '' or i.kind = p_kind)
       and (q.s is null or i.title ilike '%' || q.s || '%' or i.descr ilike '%' || q.s || '%' or i.author_name ilike '%' || q.s || '%'
            or exists (select 1 from unnest(i.tags) t where t ilike '%' || q.s || '%'))
     order by 1
    offset greatest(0, coalesce(p_offset, 0))
     limit greatest(1, least(coalesce(p_limit, 20), 50))
  ) z
$$;

-- 一件作品（完整內容）；作者看得到自己還沒上架的
create or replace function public.warmth_market_get(p_user uuid, p_id bigint) returns json
language sql stable security definer set search_path = public as $$
  select case when i.id is null then null else json_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'descr', i.descr, 'tags', i.tags, 'version', i.version,
    'author_tag', i.author_tag, 'author_name', i.author_name, 'size', i.size, 'preview', i.preview, 'content', i.content,
    'downloads', i.downloads, 'likes', i.likes, 'status', i.status,
    'review_note', case when i.author_id = p_user then i.review_note else '' end,
    'created_at', i.created_at, 'updated_at', i.updated_at, 'mine', p_user is not null and i.author_id = p_user,
    'liked', p_user is not null and exists (select 1 from public.warmth_market_likes l where l.item_id = i.id and l.user_id = p_user)) end
  from (select 1) one
  left join public.warmth_market_items i on i.id = p_id and (i.status = 'approved' or (p_user is not null and i.author_id = p_user))
$$;

create or replace function public.warmth_market_upload(p_user uuid, p_author_name text, p_kind text, p_title text, p_descr text, p_tags text[], p_version text, p_content jsonb, p_preview text)
returns json language plpgsql security definer set search_path = public as $$
declare r public.warmth_market_items;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入餘溫帳號'; end if;
  insert into public.warmth_market_items (author_id, author_name, kind, title, descr, tags, version, content, preview)
    values (p_user, coalesce(p_author_name, ''), coalesce(p_kind, ''), coalesce(p_title, ''), coalesce(p_descr, ''), coalesce(p_tags, '{}'), coalesce(p_version, '1'), p_content, nullif(p_preview, ''))
    returning * into r;
  return json_build_object('id', r.id, 'status', r.status, 'size', r.size, 'author_tag', r.author_tag);
end $$;

-- 下載：已上架的才算；同一個代號（帳號或裝置）只算一次
create or replace function public.warmth_market_download(p_id bigint, p_key text) returns json
language plpgsql security definer set search_path = public as $$
declare k integer; n integer;
begin
  if not exists (select 1 from public.warmth_market_items where id = p_id and status = 'approved') then raise exception 'MARKET_GONE: 這件作品已經不在了'; end if;
  if coalesce(p_key, '') ~ '^[0-9a-f]{32}$' then
    insert into public.warmth_market_dl (item_id, k) values (p_id, p_key) on conflict do nothing;
    get diagnostics k = row_count;
    if k > 0 then update public.warmth_market_items set downloads = downloads + 1 where id = p_id; end if;
  end if;
  select downloads into n from public.warmth_market_items where id = p_id;
  return json_build_object('ok', true, 'downloads', coalesce(n, 0));
end $$;

create or replace function public.warmth_market_like(p_user uuid, p_id bigint, p_on boolean) returns json
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入餘溫帳號'; end if;
  if coalesce(p_on, false) then
    insert into public.warmth_market_likes (item_id, user_id) values (p_id, p_user) on conflict do nothing;
  else
    delete from public.warmth_market_likes where item_id = p_id and user_id = p_user;
  end if;
  select likes into n from public.warmth_market_items where id = p_id;
  return json_build_object('liked', coalesce(p_on, false), 'likes', coalesce(n, 0));
end $$;

create or replace function public.warmth_market_report(p_user uuid, p_id bigint, p_kind text, p_reason text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入餘溫帳號'; end if;
  if coalesce(p_kind, '') not in ('sexual', 'minor', 'hate', 'harass', 'spam', 'privacy', 'malware', 'copyright', 'other') then raise exception 'MARKET_KIND: 選一個檢舉的原因'; end if;
  begin
    insert into public.warmth_market_reports (item_id, reporter, kind, reason) values (p_id, p_user, p_kind, coalesce(p_reason, ''));
  exception when unique_violation then
    raise exception 'MARKET_DUP: 你已經檢舉過了，營運會盡快處理';
  end;
  return json_build_object('ok', true);
end $$;

-- 作者刪掉自己的作品（任何狀態都可以；已經裝了的人手機裡的那份不會被刪）
create or replace function public.warmth_market_delete(p_user uuid, p_id bigint) returns json
language plpgsql security definer set search_path = public as $$
declare k integer;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入餘溫帳號'; end if;
  delete from public.warmth_market_items where id = p_id and author_id = p_user;
  get diagnostics k = row_count;
  if k = 0 then raise exception 'MARKET_NONE: 找不到，或不是你的（可能已經刪掉了）'; end if;
  return json_build_object('ok', true);
end $$;

-- ======================================================================== 營運（只給 service_role：營運後台 → llm 的 /admin/market*）
-- 清單：p_status＝pending（審核中）｜reported（有待處理的檢舉）｜approved｜rejected｜hidden｜''（最近的全部）。不含整份內容（用 warmth_admin_market_get 看）
create or replace function public.warmth_admin_market_list(p_status text, p_limit integer) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x.j order by x.at desc), '[]'::json) from (
    select i.updated_at as at, json_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'descr', i.descr, 'tags', i.tags, 'version', i.version,
             'author_name', i.author_name, 'author_tag', i.author_tag, 'email', u.email, 'size', i.size, 'preview', i.preview, 'peek', public.warmth_market__peek(i.kind, i.content),
             'downloads', i.downloads, 'likes', i.likes, 'reports', i.reports, 'status', i.status, 'hidden_by', i.hidden_by, 'review_note', i.review_note,
             'created_at', i.created_at, 'updated_at', i.updated_at,
             'open_reports', coalesce((select json_agg(json_build_object('id', r.id, 'kind', r.kind, 'reason', r.reason, 'at', r.created_at) order by r.created_at desc)
                                         from public.warmth_market_reports r where r.item_id = i.id and r.status = 'open'), '[]'::json)) as j
      from public.warmth_market_items i left join auth.users u on u.id = i.author_id
     where case coalesce(p_status, '')
             when '' then true
             when 'reported' then exists (select 1 from public.warmth_market_reports r where r.item_id = i.id and r.status = 'open')
             else i.status = p_status end
     order by i.updated_at desc
     limit greatest(1, least(coalesce(p_limit, 60), 200))
  ) x
$$;

create or replace function public.warmth_admin_market_get(p_id bigint) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'status', i.status, 'content', i.content, 'preview', i.preview)
    from public.warmth_market_items i where i.id = p_id
$$;

create or replace function public.warmth_admin_market_counts() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'pending',  (select count(*) from public.warmth_market_items where status = 'pending'),
    'reported', (select count(distinct item_id) from public.warmth_market_reports where status = 'open'),
    'approved', (select count(*) from public.warmth_market_items where status = 'approved'),
    'rejected', (select count(*) from public.warmth_market_items where status = 'rejected'),
    'hidden',   (select count(*) from public.warmth_market_items where status = 'hidden'),
    'today',    (select count(*) from public.warmth_market_items where created_at > now() - interval '1 day'),
    'downloads', (select coalesce(sum(downloads), 0) from public.warmth_market_items))
$$;

-- 處理：approve（上架；有待處理的檢舉＝駁回）、reject（退回，要寫原因）、hide（下架，要寫原因；檢舉成立）、delete（刪掉；檢舉成立）
create or replace function public.warmth_admin_market_review(p_id bigint, p_action text, p_reason text) returns json
language plpgsql security definer set search_path = public as $$
declare why text := left(btrim(coalesce(p_reason, '')), 300);
begin
  if p_action not in ('approve', 'reject', 'hide', 'delete') then raise exception 'MARKET_ACTION: 只能是 approve、reject、hide、delete'; end if;
  if p_action in ('reject', 'hide') and why = '' then raise exception 'MARKET_REASON: 退回或下架要寫原因（作者看得到）'; end if;
  perform 1 from public.warmth_market_items where id = p_id for update;
  if not found then raise exception 'MARKET_NONE: 找不到這件作品（可能已經被作者刪掉）'; end if;
  if p_action = 'approve' then
    update public.warmth_market_items set status = 'approved', hidden_by = '', review_note = '', reports = 0, reviewed_at = now() where id = p_id;
    update public.warmth_market_reports set status = 'dismissed', resolved_at = now() where item_id = p_id and status = 'open';
  elsif p_action = 'reject' then
    update public.warmth_market_items set status = 'rejected', hidden_by = 'ops', review_note = why, reviewed_at = now() where id = p_id;
    update public.warmth_market_reports set status = 'upheld', resolved_at = now() where item_id = p_id and status = 'open';
  elsif p_action = 'hide' then
    update public.warmth_market_items set status = 'hidden', hidden_by = 'ops', review_note = why, reviewed_at = now() where id = p_id;
    update public.warmth_market_reports set status = 'upheld', resolved_at = now() where item_id = p_id and status = 'open';
  else
    delete from public.warmth_market_items where id = p_id;
  end if;
  return json_build_object('ok', true, 'id', p_id, 'action', p_action);
end $$;

-- ======================================================================== 函式權限
revoke all on function public.warmth_market__cfg(text, boolean) from public, anon, authenticated;
revoke all on function public.warmth_market_items__guard() from public, anon, authenticated;
revoke all on function public.warmth_market_likes__guard() from public, anon, authenticated;
revoke all on function public.warmth_market_reports__guard() from public, anon, authenticated;
revoke all on function public.warmth_market_likes__count() from public, anon, authenticated;
revoke all on function public.warmth_market_reports__after() from public, anon, authenticated;
revoke all on function public.warmth_market_list(uuid, text, text, text, boolean, integer, integer) from public, anon, authenticated;
revoke all on function public.warmth_market_get(uuid, bigint) from public, anon, authenticated;
revoke all on function public.warmth_market_upload(uuid, text, text, text, text, text[], text, jsonb, text) from public, anon, authenticated;
revoke all on function public.warmth_market_download(bigint, text) from public, anon, authenticated;
revoke all on function public.warmth_market_like(uuid, bigint, boolean) from public, anon, authenticated;
revoke all on function public.warmth_market_report(uuid, bigint, text, text) from public, anon, authenticated;
revoke all on function public.warmth_market_delete(uuid, bigint) from public, anon, authenticated;
revoke all on function public.warmth_admin_market_list(text, integer) from public, anon, authenticated;
revoke all on function public.warmth_admin_market_get(bigint) from public, anon, authenticated;
revoke all on function public.warmth_admin_market_counts() from public, anon, authenticated;
revoke all on function public.warmth_admin_market_review(bigint, text, text) from public, anon, authenticated;
grant execute on function public.warmth_market_list(uuid, text, text, text, boolean, integer, integer) to service_role;
grant execute on function public.warmth_market_get(uuid, bigint) to service_role;
grant execute on function public.warmth_market_upload(uuid, text, text, text, text, text[], text, jsonb, text) to service_role;
grant execute on function public.warmth_market_download(bigint, text) to service_role;
grant execute on function public.warmth_market_like(uuid, bigint, boolean) to service_role;
grant execute on function public.warmth_market_report(uuid, bigint, text, text) to service_role;
grant execute on function public.warmth_market_delete(uuid, bigint) to service_role;
grant execute on function public.warmth_admin_market_list(text, integer) to service_role;
grant execute on function public.warmth_admin_market_get(bigint) to service_role;
grant execute on function public.warmth_admin_market_counts() to service_role;
grant execute on function public.warmth_admin_market_review(bigint, text, text) to service_role;
grant select, insert, update, delete on public.warmth_market_items, public.warmth_market_likes, public.warmth_market_dl, public.warmth_market_reports to service_role;
grant usage on sequence public.warmth_market_items_id_seq, public.warmth_market_reports_id_seq to service_role;

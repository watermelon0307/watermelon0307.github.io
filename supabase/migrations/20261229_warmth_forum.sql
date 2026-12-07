-- 餘溫 WARMTH · ANGEL TALK 玩家論壇（連網）：貼文、留言、按讚、檢舉（接在 20261228 之後；可以重複執行）
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行，或跑 GitHub Actions「後端部署」選 apply（docs/deploy/README.md 第 4 步）。
-- 套用之後要重新部署 llm 函式（supabase/functions/llm/index.ts 的 /forum/* 與 /admin/forum*）。
--
-- 誰能做什麼
-- * 讀：任何人（沒登入也可以）讀得到「公開中」(visible) 的貼文與留言；作者讀得到自己的每一筆（包括審核中、被隱藏的原因）。
--   author_id（作者帳號）不開放任何人讀（欄位權限）；畫面上用 author_tag（帳號算出來的代號）分辨「同一個人」，拿來做本機封鎖。
--   匿名發的貼文與留言：不存名字，author_tag 每一篇都不一樣（不能拿來把匿名文跟本人連在一起）。
-- * 寫：登入的人可以發文、留言、按讚、檢舉；可以刪掉自己的貼文與留言，也可以刪掉別人留在自己貼文底下的留言。發出後不能修改（刪掉重發）。
--   App 走 llm 函式（/llm/forum/*，用 service role 呼叫下面的 warmth_forum_* 函式並帶入已驗證的帳號）；
--   直接用 Supabase API（PostgREST）也照一樣的規則：RLS、欄位權限、守門的觸發器（作者一律換成登入的人）。
-- * 營運：被檢舉、已隱藏、審核中的清單，恢復／隱藏／刪除，只給 service_role（營運後台 → llm 的 /admin/forum*，要管理員代碼）。
--
-- 內容規則（跟社群角色庫上架前的自動審核同一套想法，論壇是全年齡的）
-- * 直接擋掉、送不出去：色情與露骨字詞、未成年相關的性或裸露、仇恨歧視與叫人去死（warmth_forum__flag）。
-- * 先「審核中」、只有作者看得到，等營運看過才公開：有附圖的貼文（圖片沒辦法自動檢查）、有連結或聯絡方式的貼文（warmth_forum__review）。
--   想讓有圖的貼文也直接公開：warmth_config 加一筆 key = 'forum_image_review'、value = 'false'。
--   想全部先審再公開：key = 'forum_auto_review'、value = 'false'。
--     （SQL Editor：insert into public.warmth_config(key, value) values ('forum_image_review', 'false'::jsonb)
--        on conflict (key) do update set value = excluded.value, updated_at = now();）
-- * 留言不能放連結或聯絡方式（直接擋）。
-- * 發文頻率：每分鐘 1 篇、每天 10 篇（其中「角色發文」每天 5 篇）；留言每 10 秒 1 則、每天 80 則；檢舉每天 20 次。
-- * 檢舉：3 位不同的玩家檢舉、營運還沒處理，就自動先隱藏（hidden_by 'reports'），等營運在後台複查（恢復＝駁回檢舉；隱藏／刪除＝檢舉成立）。
--
-- 角色發文：玩家在 App 裡按「讓 TA 發一篇」，用玩家自己選的 AI 寫好、玩家看過才送出；kind = 'character'、char_name＝角色名字，畫面標「角色發文」。
-- 圖片：一篇最多一張，前端先壓縮（原圖 1080px、約 300KB 以內；縮圖 360px），跟著這一列存（data:image/webp|jpeg|png;base64）。
--   專案沒有 Storage bucket 與規則；刪文、隱藏、RLS 都跟著這一列一起生效，不會留下公開的孤兒檔案。

-- ======================================================================== 設定表（以前的遷移就有；沒有才建）
create table if not exists public.warmth_config (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

-- ======================================================================== 資料表
create table if not exists public.warmth_forum_posts (
  id           bigserial primary key,
  author_id    uuid not null references auth.users(id) on delete cascade,
  author_name  text not null default '',
  anon         boolean not null default false,
  kind         text not null default 'player',
  char_name    text not null default '',
  board        text not null default 'daily',
  title        text not null default '',
  body         text not null default '',
  image        text,
  thumb        text,
  status       text not null default 'visible',
  hidden_by    text not null default '',
  hide_reason  text not null default '',
  likes        integer not null default 0,
  comments     integer not null default 0,
  reports      integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  reviewed_at  timestamptz
);
-- 作者代號：同一個帳號（具名發的）都一樣，拿來做本機封鎖；匿名的每一篇不一樣
alter table public.warmth_forum_posts add column if not exists author_tag text generated always as (
  substr(md5(author_id::text || case when anon then ':anon-post:' || id::text else ':warmth-forum' end), 1, 12)) stored;

create table if not exists public.warmth_forum_comments (
  id           bigserial primary key,
  post_id      bigint not null references public.warmth_forum_posts(id) on delete cascade,
  author_id    uuid not null references auth.users(id) on delete cascade,
  author_name  text not null default '',
  anon         boolean not null default false,
  kind         text not null default 'player',
  char_name    text not null default '',
  body         text not null default '',
  status       text not null default 'visible',
  hidden_by    text not null default '',
  hide_reason  text not null default '',
  reports      integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  reviewed_at  timestamptz
);
alter table public.warmth_forum_comments add column if not exists author_tag text generated always as (
  substr(md5(author_id::text || case when anon then ':anon-cmt:' || id::text else ':warmth-forum' end), 1, 12)) stored;

create table if not exists public.warmth_forum_likes (
  post_id     bigint not null references public.warmth_forum_posts(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.warmth_forum_reports (
  id           bigserial primary key,
  post_id      bigint not null references public.warmth_forum_posts(id) on delete cascade,
  comment_id   bigint references public.warmth_forum_comments(id) on delete cascade,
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
    ('warmth_forum_posts', 'warmth_forum_posts_kind_ck',   'check (kind in (''player'', ''character''))'),
    ('warmth_forum_posts', 'warmth_forum_posts_char_ck',   'check (char_length(char_name) <= 24 and (kind = ''player'' or char_length(btrim(char_name)) >= 1))'),
    ('warmth_forum_posts', 'warmth_forum_posts_board_ck',  'check (board in (''daily'', ''chars'', ''help'', ''create''))'),
    ('warmth_forum_posts', 'warmth_forum_posts_len_ck',    'check (char_length(author_name) <= 24 and char_length(title) <= 60 and char_length(body) <= 3000 and (char_length(title) + char_length(body)) >= 1)'),
    ('warmth_forum_posts', 'warmth_forum_posts_img_ck',    'check ((image is null or (char_length(image) <= 450000 and image ~ ''^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$'')) and (thumb is null or (char_length(thumb) <= 80000 and thumb ~ ''^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$'')))'),
    ('warmth_forum_posts', 'warmth_forum_posts_status_ck', 'check (status in (''visible'', ''pending'', ''hidden''))'),
    ('warmth_forum_posts', 'warmth_forum_posts_hid_ck',    'check (hidden_by in ('''', ''review'', ''reports'', ''ops'') and char_length(hide_reason) <= 300)'),
    ('warmth_forum_posts', 'warmth_forum_posts_counts_ck', 'check (likes >= 0 and comments >= 0 and reports >= 0)'),
    ('warmth_forum_comments', 'warmth_forum_comments_kind_ck',   'check (kind in (''player'', ''character''))'),
    ('warmth_forum_comments', 'warmth_forum_comments_char_ck',   'check (char_length(char_name) <= 24 and (kind = ''player'' or char_length(btrim(char_name)) >= 1))'),
    ('warmth_forum_comments', 'warmth_forum_comments_len_ck',    'check (char_length(author_name) <= 24 and char_length(body) between 1 and 500)'),
    ('warmth_forum_comments', 'warmth_forum_comments_status_ck', 'check (status in (''visible'', ''hidden''))'),
    ('warmth_forum_comments', 'warmth_forum_comments_hid_ck',    'check (hidden_by in ('''', ''reports'', ''ops'') and char_length(hide_reason) <= 300)'),
    ('warmth_forum_reports', 'warmth_forum_reports_kind_ck',   'check (kind in (''sexual'', ''minor'', ''hate'', ''harass'', ''spam'', ''privacy'', ''other''))'),
    ('warmth_forum_reports', 'warmth_forum_reports_reason_ck', 'check (char_length(reason) <= 300)'),
    ('warmth_forum_reports', 'warmth_forum_reports_status_ck', 'check (status in (''open'', ''upheld'', ''dismissed''))')
  ) as t(tbl, name, def)
  loop
    if not exists (select 1 from pg_constraint where conname = r.name and conrelid = ('public.' || r.tbl)::regclass) then
      execute format('alter table public.%I add constraint %I %s', r.tbl, r.name, r.def);
    end if;
  end loop;
end $$;

create index if not exists warmth_forum_posts_feed      on public.warmth_forum_posts (id desc) where status = 'visible';
create index if not exists warmth_forum_posts_board     on public.warmth_forum_posts (board, id desc) where status = 'visible';
create index if not exists warmth_forum_posts_author    on public.warmth_forum_posts (author_id, created_at desc);
create index if not exists warmth_forum_posts_status    on public.warmth_forum_posts (status, updated_at desc);
create index if not exists warmth_forum_comments_post   on public.warmth_forum_comments (post_id, id);
create index if not exists warmth_forum_comments_author on public.warmth_forum_comments (author_id, created_at desc);
create index if not exists warmth_forum_likes_user      on public.warmth_forum_likes (user_id);
create unique index if not exists warmth_forum_reports_once on public.warmth_forum_reports (post_id, coalesce(comment_id, 0), reporter) where status = 'open';
create index if not exists warmth_forum_reports_open    on public.warmth_forum_reports (post_id, comment_id) where status = 'open';
create index if not exists warmth_forum_reports_by      on public.warmth_forum_reports (reporter, created_at desc);

-- ======================================================================== 內容檢查（llm 函式的 forumCheck() 是同一份規則，先擋一次、講清楚）
-- 回傳：'minor'（未成年相關的性或裸露）｜'sexual'（色情、露骨）｜'hate'（仇恨、歧視、叫人去死）｜null（沒問題）
create or replace function public.warmth_forum__flag(t text) returns text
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
create or replace function public.warmth_forum__msg(f text) returns text
language sql immutable set search_path = public as $$
  select case f
    when 'minor'  then 'FORUM_TEXT: 內容涉及未成年人的性或裸露，餘溫絕對不允許'
    when 'sexual' then 'FORUM_TEXT: 有成人或露骨的字詞；論壇是全年齡的，請改掉再發'
    when 'hate'   then 'FORUM_TEXT: 有仇恨、歧視或叫人去死的字詞，請改掉再發'
    else 'FORUM_TEXT: 內容不符合論壇守則'
  end
$$;
-- 要營運看過才公開：連結、聯絡方式、一長串數字（電話、帳號）
create or replace function public.warmth_forum__review(t text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(t, '') ~* '(https?://|www\.|t\.me/|\m[a-z0-9-]+\.(com|net|org|cn|cc|io|me|tw|xyz|top|link)\M|加微信|加我微信|加賴|加line|加我line|\mvx[:：]|\mwx[:：]|QQ[號号:：]|\d{8,})'
$$;
-- 這一筆是不是玩家直接從 Supabase API（PostgREST）進來的：是的話作者一律換成登入的人
create or replace function public.warmth_forum__via_api() returns boolean
language sql stable set search_path = public as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') in ('anon', 'authenticated')
$$;
create or replace function public.warmth_forum__cfg(k text, dflt boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}') <> 'false' from public.warmth_config where key = k), dflt)
$$;

-- ======================================================================== 守門的觸發器
-- security definer：要數作者自己發了幾篇（author_id 不開放讀取）。玩家直接打 API 進來時，作者一律換成登入的人（auth.uid()）。
create or replace function public.warmth_forum_posts__guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare f text; n1 integer; n2 integer; n3 integer; txt text;
begin
  if tg_op = 'UPDATE' then
    -- 玩家沒有修改的權限（欄位權限）；這裡只有營運與計數的觸發器會進來
    if new.status is distinct from old.status or new.hide_reason is distinct from old.hide_reason then new.updated_at := now(); end if;
    return new;
  end if;
  if public.warmth_forum__via_api() then
    if auth.uid() is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
    new.author_id := auth.uid();
  end if;
  if new.author_id is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;

  new.title := left(btrim(coalesce(new.title, '')), 60);
  new.body := left(btrim(coalesce(new.body, '')), 3000);
  new.anon := coalesce(new.anon, false);
  new.author_name := case when new.anon then '' else left(btrim(coalesce(new.author_name, '')), 24) end;
  new.kind := coalesce(nullif(new.kind, ''), 'player');
  new.char_name := case when new.kind = 'character' then left(btrim(coalesce(new.char_name, '')), 24) else '' end;
  if new.title = '' and new.body = '' then raise exception 'FORUM_EMPTY: 先寫點什麼吧'; end if;
  if new.kind = 'character' and new.char_name = '' then raise exception 'FORUM_CHAR: 角色發文要有角色的名字'; end if;
  if new.board not in ('daily', 'chars', 'help', 'create') then raise exception 'FORUM_BOARD: 沒有這個版塊'; end if;
  if new.image is null then new.thumb := null; end if;

  txt := concat_ws(' ', new.title, new.body, new.author_name, new.char_name);
  f := public.warmth_forum__flag(txt);
  if f is not null then raise exception '%', public.warmth_forum__msg(f); end if;

  select count(*) filter (where created_at > now() - interval '1 minute'),
         count(*) filter (where created_at > now() - interval '1 day'),
         count(*) filter (where created_at > now() - interval '1 day' and kind = 'character')
    into n1, n2, n3
    from public.warmth_forum_posts where author_id = new.author_id and created_at > now() - interval '1 day';
  if n1 >= 1 then raise exception 'FORUM_RATE: 發文太快了，一分鐘後再發'; end if;
  if n2 >= 10 then raise exception 'FORUM_RATE: 一天最多發 10 篇，明天再來'; end if;
  if new.kind = 'character' and n3 >= 5 then raise exception 'FORUM_RATE: 角色一天最多發 5 篇，明天再讓 TA 發'; end if;

  new.likes := 0; new.comments := 0; new.reports := 0;
  new.created_at := now(); new.updated_at := now(); new.reviewed_at := null;
  new.status := 'visible'; new.hidden_by := ''; new.hide_reason := '';
  if not public.warmth_forum__cfg('forum_auto_review', true) then
    new.status := 'pending'; new.hidden_by := 'review'; new.hide_reason := '論壇現在每一篇都要營運看過才會公開';
  elsif new.image is not null and public.warmth_forum__cfg('forum_image_review', true) then
    new.status := 'pending'; new.hidden_by := 'review'; new.hide_reason := '有附圖：要等營運看過才會公開';
  elsif public.warmth_forum__review(txt) then
    new.status := 'pending'; new.hidden_by := 'review'; new.hide_reason := '有連結或聯絡方式：要等營運看過才會公開';
  end if;
  return new;
end $$;
drop trigger if exists warmth_forum_posts_guard on public.warmth_forum_posts;
create trigger warmth_forum_posts_guard before insert or update on public.warmth_forum_posts
  for each row execute function public.warmth_forum_posts__guard();

create or replace function public.warmth_forum_comments__guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare f text; n1 integer; n2 integer;
begin
  if tg_op = 'UPDATE' then
    if new.status is distinct from old.status or new.hide_reason is distinct from old.hide_reason then new.updated_at := now(); end if;
    return new;
  end if;
  if public.warmth_forum__via_api() then
    if auth.uid() is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
    new.author_id := auth.uid();
  end if;
  if new.author_id is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
  if not exists (select 1 from public.warmth_forum_posts p where p.id = new.post_id and p.status = 'visible') then
    raise exception 'FORUM_GONE: 這篇貼文已經不在了';
  end if;

  new.body := left(btrim(coalesce(new.body, '')), 500);
  new.anon := coalesce(new.anon, false);
  new.author_name := case when new.anon then '' else left(btrim(coalesce(new.author_name, '')), 24) end;
  new.kind := coalesce(nullif(new.kind, ''), 'player');
  new.char_name := case when new.kind = 'character' then left(btrim(coalesce(new.char_name, '')), 24) else '' end;
  if new.body = '' then raise exception 'FORUM_EMPTY: 先寫點什麼吧'; end if;
  if new.kind = 'character' and new.char_name = '' then raise exception 'FORUM_CHAR: 角色留言要有角色的名字'; end if;

  f := public.warmth_forum__flag(concat_ws(' ', new.body, new.author_name, new.char_name));
  if f is not null then raise exception '%', public.warmth_forum__msg(f); end if;
  if public.warmth_forum__review(new.body) then raise exception 'FORUM_LINK: 留言不能放連結或聯絡方式'; end if;

  select count(*) filter (where created_at > now() - interval '10 seconds'), count(*)
    into n1, n2
    from public.warmth_forum_comments where author_id = new.author_id and created_at > now() - interval '1 day';
  if n1 >= 1 then raise exception 'FORUM_RATE: 留言太快了，等幾秒再送'; end if;
  if n2 >= 80 then raise exception 'FORUM_RATE: 一天最多留 80 則，明天再來'; end if;

  new.status := 'visible'; new.hidden_by := ''; new.hide_reason := ''; new.reports := 0;
  new.created_at := now(); new.updated_at := now(); new.reviewed_at := null;
  return new;
end $$;
drop trigger if exists warmth_forum_comments_guard on public.warmth_forum_comments;
create trigger warmth_forum_comments_guard before insert or update on public.warmth_forum_comments
  for each row execute function public.warmth_forum_comments__guard();

-- 按讚：只能按公開中的貼文；作者一律是登入的人
create or replace function public.warmth_forum_likes__guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.warmth_forum__via_api() then
    if auth.uid() is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
    new.user_id := auth.uid();
  end if;
  if not exists (select 1 from public.warmth_forum_posts p where p.id = new.post_id and p.status = 'visible') then
    raise exception 'FORUM_GONE: 這篇貼文已經不在了';
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists warmth_forum_likes_guard on public.warmth_forum_likes;
create trigger warmth_forum_likes_guard before insert on public.warmth_forum_likes
  for each row execute function public.warmth_forum_likes__guard();

-- 檢舉：對象要是公開中、而且不是自己的；每天最多 20 次
create or replace function public.warmth_forum_reports__guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if public.warmth_forum__via_api() then
    if auth.uid() is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
    new.reporter := auth.uid();
  end if;
  if new.reporter is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
  if new.comment_id is null then
    if not exists (select 1 from public.warmth_forum_posts p where p.id = new.post_id and p.status = 'visible') then raise exception 'FORUM_GONE: 這篇貼文已經不在了'; end if;
    if exists (select 1 from public.warmth_forum_posts p where p.id = new.post_id and p.author_id = new.reporter) then raise exception 'FORUM_SELF: 不能檢舉自己的貼文'; end if;
  else
    if not exists (select 1 from public.warmth_forum_comments c where c.id = new.comment_id and c.post_id = new.post_id and c.status = 'visible') then raise exception 'FORUM_GONE: 這則留言已經不在了'; end if;
    if exists (select 1 from public.warmth_forum_comments c where c.id = new.comment_id and c.author_id = new.reporter) then raise exception 'FORUM_SELF: 不能檢舉自己的留言'; end if;
  end if;
  if exists (select 1 from public.warmth_forum_reports r where r.post_id = new.post_id and coalesce(r.comment_id, 0) = coalesce(new.comment_id, 0) and r.reporter = new.reporter and r.status = 'open') then
    raise exception 'FORUM_DUP: 你已經檢舉過了，營運會盡快處理';
  end if;
  select count(*) into n from public.warmth_forum_reports where reporter = new.reporter and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'FORUM_RATE: 今天檢舉太多次了，明天再來'; end if;
  new.status := 'open'; new.resolved_at := null; new.created_at := now();
  new.reason := left(btrim(coalesce(new.reason, '')), 300);
  return new;
end $$;
drop trigger if exists warmth_forum_reports_guard on public.warmth_forum_reports;
create trigger warmth_forum_reports_guard before insert on public.warmth_forum_reports
  for each row execute function public.warmth_forum_reports__guard();

-- ======================================================================== 計數的觸發器
create or replace function public.warmth_forum_comments__count() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid bigint := coalesce(new.post_id, old.post_id);
begin
  update public.warmth_forum_posts set comments = (select count(*) from public.warmth_forum_comments c where c.post_id = pid and c.status = 'visible') where id = pid;
  return null;
end $$;
drop trigger if exists warmth_forum_comments_count on public.warmth_forum_comments;
create trigger warmth_forum_comments_count after insert or delete or update of status on public.warmth_forum_comments
  for each row execute function public.warmth_forum_comments__count();

create or replace function public.warmth_forum_likes__count() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid bigint := coalesce(new.post_id, old.post_id);
begin
  update public.warmth_forum_posts set likes = (select count(*) from public.warmth_forum_likes l where l.post_id = pid) where id = pid;
  return null;
end $$;
drop trigger if exists warmth_forum_likes_count on public.warmth_forum_likes;
create trigger warmth_forum_likes_count after insert or delete on public.warmth_forum_likes
  for each row execute function public.warmth_forum_likes__count();

-- 檢舉之後：重算待處理的檢舉人數；3 位不同的玩家檢舉、還沒處理 → 先自動隱藏，等營運複查
create or replace function public.warmth_forum_reports__after() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  select count(distinct reporter) into n from public.warmth_forum_reports
   where post_id = new.post_id and coalesce(comment_id, 0) = coalesce(new.comment_id, 0) and status = 'open';
  if new.comment_id is null then
    update public.warmth_forum_posts
       set reports = n,
           status = case when n >= 3 and status = 'visible' then 'hidden' else status end,
           hidden_by = case when n >= 3 and status = 'visible' then 'reports' else hidden_by end,
           hide_reason = case when n >= 3 and status = 'visible' then '收到 3 位玩家的檢舉，先暫時隱藏，等營運複查' else hide_reason end
     where id = new.post_id;
  else
    update public.warmth_forum_comments
       set reports = n,
           status = case when n >= 3 and status = 'visible' then 'hidden' else status end,
           hidden_by = case when n >= 3 and status = 'visible' then 'reports' else hidden_by end,
           hide_reason = case when n >= 3 and status = 'visible' then '收到 3 位玩家的檢舉，先暫時隱藏，等營運複查' else hide_reason end
     where id = new.comment_id;
  end if;
  return null;
end $$;
drop trigger if exists warmth_forum_reports_after on public.warmth_forum_reports;
create trigger warmth_forum_reports_after after insert on public.warmth_forum_reports
  for each row execute function public.warmth_forum_reports__after();

-- ======================================================================== RLS 與欄位權限
alter table public.warmth_forum_posts    enable row level security;
alter table public.warmth_forum_comments enable row level security;
alter table public.warmth_forum_likes    enable row level security;
alter table public.warmth_forum_reports  enable row level security;

drop policy if exists warmth_forum_posts_read on public.warmth_forum_posts;
create policy warmth_forum_posts_read on public.warmth_forum_posts for select to anon, authenticated
  using (status = 'visible' or author_id = auth.uid());
drop policy if exists warmth_forum_posts_insert on public.warmth_forum_posts;
create policy warmth_forum_posts_insert on public.warmth_forum_posts for insert to authenticated
  with check (author_id = auth.uid());
drop policy if exists warmth_forum_posts_delete on public.warmth_forum_posts;
create policy warmth_forum_posts_delete on public.warmth_forum_posts for delete to authenticated
  using (author_id = auth.uid());

drop policy if exists warmth_forum_comments_read on public.warmth_forum_comments;
create policy warmth_forum_comments_read on public.warmth_forum_comments for select to anon, authenticated
  using ((status = 'visible' and exists (select 1 from public.warmth_forum_posts p where p.id = post_id and p.status = 'visible')) or author_id = auth.uid());
drop policy if exists warmth_forum_comments_insert on public.warmth_forum_comments;
create policy warmth_forum_comments_insert on public.warmth_forum_comments for insert to authenticated
  with check (author_id = auth.uid());
-- 刪留言：自己的，或留在自己貼文底下的
drop policy if exists warmth_forum_comments_delete on public.warmth_forum_comments;
create policy warmth_forum_comments_delete on public.warmth_forum_comments for delete to authenticated
  using (author_id = auth.uid() or exists (select 1 from public.warmth_forum_posts p where p.id = post_id and p.author_id = auth.uid()));

drop policy if exists warmth_forum_likes_own on public.warmth_forum_likes;
create policy warmth_forum_likes_own on public.warmth_forum_likes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists warmth_forum_reports_insert on public.warmth_forum_reports;
create policy warmth_forum_reports_insert on public.warmth_forum_reports for insert to authenticated
  with check (reporter = auth.uid());

-- 先全部收回，再逐欄給：author_id 不給任何人讀；狀態、計數、時間只能由營運與觸發器改
revoke all on public.warmth_forum_posts, public.warmth_forum_comments, public.warmth_forum_likes, public.warmth_forum_reports from anon, authenticated;
grant select (id, author_tag, author_name, anon, kind, char_name, board, title, body, image, thumb, status, hide_reason, likes, comments, created_at)
  on public.warmth_forum_posts to anon, authenticated;
grant insert (author_name, anon, kind, char_name, board, title, body, image, thumb) on public.warmth_forum_posts to authenticated;
grant delete on public.warmth_forum_posts to authenticated;
grant select (id, post_id, author_tag, author_name, anon, kind, char_name, body, status, hide_reason, created_at)
  on public.warmth_forum_comments to anon, authenticated;
grant insert (post_id, author_name, anon, kind, char_name, body) on public.warmth_forum_comments to authenticated;
grant delete on public.warmth_forum_comments to authenticated;
grant select, delete on public.warmth_forum_likes to authenticated;
grant insert (post_id) on public.warmth_forum_likes to authenticated;
grant insert (post_id, comment_id, kind, reason) on public.warmth_forum_reports to authenticated;
grant usage on sequence public.warmth_forum_posts_id_seq, public.warmth_forum_comments_id_seq, public.warmth_forum_reports_id_seq to authenticated;

-- ======================================================================== App 用的函式（只給 service_role：llm 函式驗過登入後帶入 p_user）
-- 貼文清單：p_board＝daily|chars|help|create|''；p_kind＝player|character|''；p_sort＝new|hot；p_mine＝只看自己的（含審核中、被隱藏的）
create or replace function public.warmth_forum_list(p_user uuid, p_board text, p_kind text, p_sort text, p_q text, p_mine boolean, p_offset integer, p_limit integer)
returns json language sql stable security definer set search_path = public as $$
  with q as (select nullif(btrim(replace(replace(replace(coalesce(p_q, ''), '\', ''), '%', ''), '_', '')), '') as s)
  select coalesce(json_agg(z.j order by z.rn), '[]'::json) from (
    select row_number() over (order by
             case when p_sort = 'hot' then (p.likes + p.comments * 2 + 1)::float8 / power(extract(epoch from (now() - p.created_at)) / 3600 + 2, 1.5) end desc nulls last,
             p.id desc) as rn,
           json_build_object('id', p.id, 'author_tag', p.author_tag, 'author_name', p.author_name, 'anon', p.anon, 'kind', p.kind, 'char_name', p.char_name,
             'board', p.board, 'title', p.title, 'excerpt', left(p.body, 140), 'thumb', p.thumb, 'has_image', p.image is not null,
             'likes', p.likes, 'comments', p.comments, 'status', p.status,
             'hide_reason', case when p.author_id = p_user then p.hide_reason else '' end,
             'created_at', p.created_at, 'mine', p_user is not null and p.author_id = p_user,
             'liked', p_user is not null and exists (select 1 from public.warmth_forum_likes l where l.post_id = p.id and l.user_id = p_user)) as j
      from public.warmth_forum_posts p, q
     where (case when coalesce(p_mine, false) then p_user is not null and p.author_id = p_user else p.status = 'visible' end)
       and (coalesce(p_board, '') = '' or p.board = p_board)
       and (coalesce(p_kind, '') = '' or p.kind = p_kind)
       and (q.s is null or p.title ilike '%' || q.s || '%' or p.body ilike '%' || q.s || '%' or p.char_name ilike '%' || q.s || '%' or (not p.anon and p.author_name ilike '%' || q.s || '%'))
       and (coalesce(p_sort, 'new') <> 'hot' or p.created_at > now() - interval '30 days')
     order by 1
    offset greatest(0, coalesce(p_offset, 0))
     limit greatest(1, least(coalesce(p_limit, 20), 50))
  ) z
$$;

-- 一篇貼文（完整內文、原圖）＋留言；作者看得到自己還沒公開的
create or replace function public.warmth_forum_get(p_user uuid, p_id bigint) returns json
language sql stable security definer set search_path = public as $$
  select case when p.id is null then null else json_build_object(
    'post', json_build_object('id', p.id, 'author_tag', p.author_tag, 'author_name', p.author_name, 'anon', p.anon, 'kind', p.kind, 'char_name', p.char_name,
      'board', p.board, 'title', p.title, 'body', p.body, 'image', p.image, 'thumb', p.thumb, 'likes', p.likes, 'comments', p.comments, 'status', p.status,
      'hide_reason', case when p.author_id = p_user then p.hide_reason else '' end, 'created_at', p.created_at,
      'mine', p_user is not null and p.author_id = p_user,
      'liked', p_user is not null and exists (select 1 from public.warmth_forum_likes l where l.post_id = p.id and l.user_id = p_user)),
    'comments', coalesce((select json_agg(json_build_object('id', c.id, 'author_tag', c.author_tag, 'author_name', c.author_name, 'anon', c.anon, 'kind', c.kind,
        'char_name', c.char_name, 'body', c.body, 'status', c.status, 'created_at', c.created_at, 'mine', p_user is not null and c.author_id = p_user,
        'op', c.author_id = p.author_id and not c.anon and not p.anon) order by c.id)
      from (select * from public.warmth_forum_comments c0 where c0.post_id = p.id and (c0.status = 'visible' or (p_user is not null and c0.author_id = p_user)) order by c0.id limit 300) c), '[]'::json))
  end
  from (select 1) one
  left join public.warmth_forum_posts p on p.id = p_id and (p.status = 'visible' or (p_user is not null and p.author_id = p_user))
$$;

create or replace function public.warmth_forum_post(p_user uuid, p_author_name text, p_anon boolean, p_kind text, p_char_name text, p_board text, p_title text, p_body text, p_image text, p_thumb text)
returns json language plpgsql security definer set search_path = public as $$
declare r public.warmth_forum_posts;
begin
  if p_user is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
  insert into public.warmth_forum_posts (author_id, author_name, anon, kind, char_name, board, title, body, image, thumb)
    values (p_user, coalesce(p_author_name, ''), coalesce(p_anon, false), coalesce(nullif(p_kind, ''), 'player'), coalesce(p_char_name, ''),
            coalesce(nullif(p_board, ''), 'daily'), coalesce(p_title, ''), coalesce(p_body, ''), nullif(p_image, ''), nullif(p_thumb, ''))
    returning * into r;
  return json_build_object('id', r.id, 'status', r.status, 'hide_reason', r.hide_reason, 'author_tag', r.author_tag);
end $$;

create or replace function public.warmth_forum_comment(p_user uuid, p_post bigint, p_author_name text, p_anon boolean, p_kind text, p_char_name text, p_body text)
returns json language plpgsql security definer set search_path = public as $$
declare r public.warmth_forum_comments;
begin
  if p_user is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
  insert into public.warmth_forum_comments (post_id, author_id, author_name, anon, kind, char_name, body)
    values (p_post, p_user, coalesce(p_author_name, ''), coalesce(p_anon, false), coalesce(nullif(p_kind, ''), 'player'), coalesce(p_char_name, ''), coalesce(p_body, ''))
    returning * into r;
  return json_build_object('id', r.id, 'author_tag', r.author_tag, 'created_at', r.created_at,
    'comments', (select comments from public.warmth_forum_posts where id = p_post));
end $$;

-- 刪除：自己的貼文；自己的留言、或留在自己貼文底下的留言
create or replace function public.warmth_forum_delete(p_user uuid, p_post bigint, p_comment bigint) returns json
language plpgsql security definer set search_path = public as $$
declare k integer;
begin
  if p_user is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
  if p_comment is not null then
    delete from public.warmth_forum_comments c where c.id = p_comment
       and (c.author_id = p_user or exists (select 1 from public.warmth_forum_posts p where p.id = c.post_id and p.author_id = p_user));
  else
    delete from public.warmth_forum_posts where id = p_post and author_id = p_user;
  end if;
  get diagnostics k = row_count;
  if k = 0 then raise exception 'FORUM_NONE: 找不到，或不是你的（可能已經刪掉了）'; end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.warmth_forum_like(p_user uuid, p_post bigint, p_on boolean) returns json
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if p_user is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
  if coalesce(p_on, false) then
    insert into public.warmth_forum_likes (post_id, user_id) values (p_post, p_user) on conflict do nothing;
  else
    delete from public.warmth_forum_likes where post_id = p_post and user_id = p_user;
  end if;
  select likes into n from public.warmth_forum_posts where id = p_post;
  return json_build_object('liked', coalesce(p_on, false), 'likes', coalesce(n, 0));
end $$;

create or replace function public.warmth_forum_report(p_user uuid, p_post bigint, p_comment bigint, p_kind text, p_reason text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
  if coalesce(p_kind, '') not in ('sexual', 'minor', 'hate', 'harass', 'spam', 'privacy', 'other') then raise exception 'FORUM_KIND: 選一個檢舉的原因'; end if;
  begin
    insert into public.warmth_forum_reports (post_id, comment_id, reporter, kind, reason) values (p_post, p_comment, p_user, p_kind, coalesce(p_reason, ''));
  exception when unique_violation then
    raise exception 'FORUM_DUP: 你已經檢舉過了，營運會盡快處理';
  end;
  return json_build_object('ok', true);
end $$;

-- 訊息：別人在我的貼文底下的最新留言；我的數字（發文、獲讚、收到的留言）
create or replace function public.warmth_forum_inbox(p_user uuid, p_limit integer) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'list', coalesce((select json_agg(x.j order by x.id desc) from (
        select c.id, json_build_object('id', c.id, 'post_id', p.id, 'post_title', case when p.title <> '' then p.title else left(p.body, 30) end,
          'author_tag', c.author_tag, 'author_name', c.author_name, 'anon', c.anon, 'kind', c.kind, 'char_name', c.char_name,
          'body', left(c.body, 200), 'created_at', c.created_at) as j
          from public.warmth_forum_comments c join public.warmth_forum_posts p on p.id = c.post_id
         where p.author_id = p_user and c.author_id <> p_user and c.status = 'visible'
         order by c.id desc limit greatest(1, least(coalesce(p_limit, 50), 100))) x), '[]'::json),
    'stats', (select json_build_object('posts', count(*), 'likes', coalesce(sum(likes), 0), 'comments', coalesce(sum(comments), 0),
                'pending', count(*) filter (where status = 'pending'), 'hidden', count(*) filter (where status = 'hidden'))
                from public.warmth_forum_posts where author_id = p_user))
$$;

-- ======================================================================== 營運（只給 service_role：營運後台 → llm 的 /admin/forum*）
-- 清單：p_status＝reported（有待處理的檢舉）｜hidden｜pending｜''（最近的全部）。貼文與留言混在一起，type 分開
create or replace function public.warmth_admin_forum_list(p_status text, p_limit integer) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x.j order by x.at desc), '[]'::json) from (
    select * from (
      select p.updated_at as at, jsonb_build_object('type', 'post', 'id', p.id, 'post_id', p.id, 'title', p.title, 'body', left(p.body, 1500), 'thumb', p.thumb,
               'has_image', p.image is not null, 'board', p.board, 'kind', p.kind, 'char_name', p.char_name, 'author_name', p.author_name, 'anon', p.anon,
               'author_tag', p.author_tag, 'email', u.email, 'status', p.status, 'hidden_by', p.hidden_by, 'hide_reason', p.hide_reason, 'reports', p.reports,
               'likes', p.likes, 'comments', p.comments, 'created_at', p.created_at, 'updated_at', p.updated_at,
               'open_reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'reason', r.reason, 'at', r.created_at) order by r.created_at desc)
                                           from public.warmth_forum_reports r where r.post_id = p.id and r.comment_id is null and r.status = 'open'), '[]'::jsonb)) as j
        from public.warmth_forum_posts p left join auth.users u on u.id = p.author_id
       where case coalesce(p_status, '')
               when '' then true
               when 'reported' then exists (select 1 from public.warmth_forum_reports r where r.post_id = p.id and r.comment_id is null and r.status = 'open')
               else p.status = p_status end
      union all
      select c.updated_at, jsonb_build_object('type', 'comment', 'id', c.id, 'post_id', c.post_id, 'title', (select coalesce(nullif(pp.title, ''), left(pp.body, 30)) from public.warmth_forum_posts pp where pp.id = c.post_id),
               'body', c.body, 'thumb', null, 'has_image', false, 'board', '', 'kind', c.kind, 'char_name', c.char_name, 'author_name', c.author_name, 'anon', c.anon,
               'author_tag', c.author_tag, 'email', u.email, 'status', c.status, 'hidden_by', c.hidden_by, 'hide_reason', c.hide_reason, 'reports', c.reports,
               'likes', 0, 'comments', 0, 'created_at', c.created_at, 'updated_at', c.updated_at,
               'open_reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'reason', r.reason, 'at', r.created_at) order by r.created_at desc)
                                           from public.warmth_forum_reports r where r.comment_id = c.id and r.status = 'open'), '[]'::jsonb))
        from public.warmth_forum_comments c left join auth.users u on u.id = c.author_id
       where case coalesce(p_status, '')
               when '' then true
               when 'reported' then exists (select 1 from public.warmth_forum_reports r where r.comment_id = c.id and r.status = 'open')
               when 'pending' then false
               else c.status = p_status end
    ) a
    order by a.at desc
    limit greatest(1, least(coalesce(p_limit, 60), 200))
  ) x
$$;

create or replace function public.warmth_admin_forum_counts() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'reported', (select count(*) from (select distinct post_id, comment_id from public.warmth_forum_reports where status = 'open') r),
    'pending',  (select count(*) from public.warmth_forum_posts where status = 'pending'),
    'hidden',   (select count(*) from public.warmth_forum_posts where status = 'hidden') + (select count(*) from public.warmth_forum_comments where status = 'hidden'),
    'posts',    (select count(*) from public.warmth_forum_posts),
    'comments', (select count(*) from public.warmth_forum_comments),
    'today',    (select count(*) from public.warmth_forum_posts where created_at > now() - interval '1 day'))
$$;

create or replace function public.warmth_admin_forum_image(p_id bigint) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('image', (select image from public.warmth_forum_posts where id = p_id))
$$;

-- 處理：restore（恢復公開；審核中的＝通過；有待處理的檢舉＝駁回）、hide（隱藏，要寫原因；檢舉成立）、delete（刪掉；檢舉成立）
create or replace function public.warmth_admin_forum_review(p_type text, p_id bigint, p_action text, p_reason text) returns json
language plpgsql security definer set search_path = public as $$
declare why text := left(btrim(coalesce(p_reason, '')), 300); k integer;
begin
  if p_type not in ('post', 'comment') then raise exception 'FORUM_TYPE: type 只能是 post、comment'; end if;
  if p_action not in ('restore', 'hide', 'delete') then raise exception 'FORUM_ACTION: 只能是 restore、hide、delete'; end if;
  if p_action = 'hide' and why = '' then raise exception 'FORUM_REASON: 隱藏要寫原因（作者看得到）'; end if;
  if p_type = 'post' then
    perform 1 from public.warmth_forum_posts where id = p_id for update;
    if not found then raise exception 'FORUM_NONE: 找不到這篇（可能已經被作者刪掉）'; end if;
    if p_action = 'restore' then
      update public.warmth_forum_posts set status = 'visible', hidden_by = '', hide_reason = '', reports = 0, reviewed_at = now() where id = p_id;
      update public.warmth_forum_reports set status = 'dismissed', resolved_at = now() where post_id = p_id and comment_id is null and status = 'open';
    elsif p_action = 'hide' then
      update public.warmth_forum_posts set status = 'hidden', hidden_by = 'ops', hide_reason = why, reviewed_at = now() where id = p_id;
      update public.warmth_forum_reports set status = 'upheld', resolved_at = now() where post_id = p_id and comment_id is null and status = 'open';
    else
      delete from public.warmth_forum_posts where id = p_id;
    end if;
  else
    perform 1 from public.warmth_forum_comments where id = p_id for update;
    if not found then raise exception 'FORUM_NONE: 找不到這則留言（可能已經被刪掉）'; end if;
    if p_action = 'restore' then
      update public.warmth_forum_comments set status = 'visible', hidden_by = '', hide_reason = '', reports = 0, reviewed_at = now() where id = p_id;
      update public.warmth_forum_reports set status = 'dismissed', resolved_at = now() where comment_id = p_id and status = 'open';
    elsif p_action = 'hide' then
      update public.warmth_forum_comments set status = 'hidden', hidden_by = 'ops', hide_reason = why, reviewed_at = now() where id = p_id;
      update public.warmth_forum_reports set status = 'upheld', resolved_at = now() where comment_id = p_id and status = 'open';
    else
      delete from public.warmth_forum_comments where id = p_id;
    end if;
  end if;
  get diagnostics k = row_count;
  return json_build_object('ok', true, 'type', p_type, 'id', p_id, 'action', p_action);
end $$;

-- ======================================================================== 函式權限
revoke all on function public.warmth_forum__cfg(text, boolean) from public, anon, authenticated;
revoke all on function public.warmth_forum_posts__guard() from public, anon, authenticated;
revoke all on function public.warmth_forum_comments__guard() from public, anon, authenticated;
revoke all on function public.warmth_forum_likes__guard() from public, anon, authenticated;
revoke all on function public.warmth_forum_reports__guard() from public, anon, authenticated;
revoke all on function public.warmth_forum_comments__count() from public, anon, authenticated;
revoke all on function public.warmth_forum_likes__count() from public, anon, authenticated;
revoke all on function public.warmth_forum_reports__after() from public, anon, authenticated;
revoke all on function public.warmth_forum_list(uuid, text, text, text, text, boolean, integer, integer) from public, anon, authenticated;
revoke all on function public.warmth_forum_get(uuid, bigint) from public, anon, authenticated;
revoke all on function public.warmth_forum_post(uuid, text, boolean, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.warmth_forum_comment(uuid, bigint, text, boolean, text, text, text) from public, anon, authenticated;
revoke all on function public.warmth_forum_delete(uuid, bigint, bigint) from public, anon, authenticated;
revoke all on function public.warmth_forum_like(uuid, bigint, boolean) from public, anon, authenticated;
revoke all on function public.warmth_forum_report(uuid, bigint, bigint, text, text) from public, anon, authenticated;
revoke all on function public.warmth_forum_inbox(uuid, integer) from public, anon, authenticated;
revoke all on function public.warmth_admin_forum_list(text, integer) from public, anon, authenticated;
revoke all on function public.warmth_admin_forum_counts() from public, anon, authenticated;
revoke all on function public.warmth_admin_forum_image(bigint) from public, anon, authenticated;
revoke all on function public.warmth_admin_forum_review(text, bigint, text, text) from public, anon, authenticated;
grant execute on function public.warmth_forum_list(uuid, text, text, text, text, boolean, integer, integer) to service_role;
grant execute on function public.warmth_forum_get(uuid, bigint) to service_role;
grant execute on function public.warmth_forum_post(uuid, text, boolean, text, text, text, text, text, text, text) to service_role;
grant execute on function public.warmth_forum_comment(uuid, bigint, text, boolean, text, text, text) to service_role;
grant execute on function public.warmth_forum_delete(uuid, bigint, bigint) to service_role;
grant execute on function public.warmth_forum_like(uuid, bigint, boolean) to service_role;
grant execute on function public.warmth_forum_report(uuid, bigint, bigint, text, text) to service_role;
grant execute on function public.warmth_forum_inbox(uuid, integer) to service_role;
grant execute on function public.warmth_admin_forum_list(text, integer) to service_role;
grant execute on function public.warmth_admin_forum_counts() to service_role;
grant execute on function public.warmth_admin_forum_image(bigint) to service_role;
grant execute on function public.warmth_admin_forum_review(text, bigint, text, text) to service_role;
grant select, insert, update, delete on public.warmth_forum_posts, public.warmth_forum_comments, public.warmth_forum_likes, public.warmth_forum_reports to service_role;
grant usage on sequence public.warmth_forum_posts_id_seq, public.warmth_forum_comments_id_seq, public.warmth_forum_reports_id_seq to service_role;

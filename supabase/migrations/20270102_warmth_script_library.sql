-- 餘溫 WARMTH · 社群劇本庫：玩家把自己寫的 AI 互動劇本上傳到「劇本庫 → 社群」，營運審核通過後，所有人（包括沒登入的）都看得到、能開始玩
--
-- 和社群角色庫（20261215_warmth_community_library.sql）同一套規則：先審後上架、全年齡、3 人檢舉自動下架、營運只走 service_role 函式。
-- 可以重複執行：create table if not exists、create or replace、drop policy if exists。
-- 在 Supabase 後台 → SQL Editor 整份貼上執行，或跑 GitHub Actions「後端部署」選 apply（docs/deploy/README.md 第 4 步）。
--
-- 流程（docs/script-library.md）：
-- * 新上傳、改過內容的都是「審核中」(pending)：只有上傳者自己看得到。營運在後台（ops/ → 劇本審核）通過才上架（approved）；
--   不通過（rejected）、下架（hidden）都要寫原因，上傳者在「我的上傳」看得到。上傳者自己收回＝visibility 'private'。
-- * 檢舉：登入的人都可以檢舉上架中的劇本（每人每本一則待處理）。3 位不同的玩家檢舉、營運還沒處理，就自動下架等複查。
-- * 營運的操作只走 security definer 函式 warmth_admin_scr_*，只給 service_role：營運後台 → llm 函式 /admin/scr*。
--
-- 存什麼：上傳者確認過的劇本（card：簡介、世界觀、玩家身分、登場角色、開場、說書規則、狀態欄、結局、遊玩建議）與分級快照（rating）。
--   封面是這一列裡的小圖（data:image/webp|jpeg|png;base64，前端先壓到 480×270、220KB 以內），不收外部網址。
--   上傳者玩過的進度、存檔、跟 AI 的對話都不會傳上來（只存在玩家自己的裝置）。
--
-- 分級：全年齡，沒有成人專區。戀愛向（romance）的劇本：登場角色都要填 18 歲以上的年齡、沒有看起來像未成年的角色（rating.minorLike = false）；
--   玩家那邊要在 App 裡確認滿 18 才能開始玩戀愛向的劇本（前端 os/scripts.js 用 /api/theater/gate）。
-- 成人向（card.adult、rating.adult）：說書人可以寫成年角色之間雙方自願的露骨親密場景；一定也是戀愛向（同樣擋未成年角色），列表只給確認滿 18 的人看。
--   上傳的文字本身（名字、簡介、設定）不分成人向與否都要全年齡：露骨字詞前端拒絕，這裡再擋一次。

create table if not exists public.warmth_script_library (
  id            uuid primary key default gen_random_uuid(),
  author_id     uuid references auth.users(id) on delete cascade,
  author_name   text        not null default '' check (char_length(author_name) <= 20),
  title         text        not null check (char_length(btrim(title)) between 1 and 40),
  tagline       text        not null default '' check (char_length(tagline) <= 80),
  intro         text        not null default '' check (char_length(intro) <= 600),
  cover         text        not null default '' check (char_length(cover) <= 220000),
  genre         text        not null default 'daily',
  tags          text[]      not null default '{}'::text[],
  romance       boolean     not null default false,
  modes         text[]      not null default '{}'::text[],
  card          jsonb       not null default '{}'::jsonb,
  rating        jsonb       not null default '{}'::jsonb,
  creator_note  text        not null default '' check (char_length(creator_note) <= 300),
  fan           boolean     not null default false,
  fan_note      text        not null default '' check (char_length(fan_note) <= 80),
  visibility    text        not null default 'public' check (visibility in ('public', 'private')),
  status        text        not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'hidden')),
  reject_reason text        not null default '' check (char_length(reject_reason) <= 300),
  hidden_by     text        not null default '' check (hidden_by in ('', 'ops', 'reports')),
  plays         integer     not null default 0,
  likes         integer     not null default 0,
  reports       integer     not null default 0,
  version       integer     not null default 1,
  decl_own      boolean     not null default false,
  decl_cover    boolean     not null default false,
  decl_real     boolean     not null default false,
  declared_at   timestamptz,
  approved_at   timestamptz,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint warmth_script_library_genre_ck  check (genre in ('daily', 'romance', 'mystery', 'fantasy', 'scifi', 'ancient', 'horror', 'comedy')),
  constraint warmth_script_library_card_ck   check (pg_column_size(card) <= 80000 and jsonb_typeof(card) = 'object'),
  constraint warmth_script_library_rating_ck check (jsonb_typeof(rating) = 'object'),
  constraint warmth_script_library_counts_ck check (plays >= 0 and likes >= 0 and reports >= 0 and version >= 1),
  constraint warmth_script_library_fan_ck    check (not fan or char_length(btrim(fan_note)) >= 2),
  -- 戀愛向：登場角色裡不能有看起來像未成年的（前端 rate() 算好寫進 rating.minorLike）
  constraint warmth_script_library_minor_ck  check (not romance or coalesce(rating ->> 'minorLike', 'false') <> 'true'),
  -- 成人向一定是戀愛向，card 和 rating 的標記要一致
  constraint warmth_script_library_adult_ck  check ((coalesce(card ->> 'adult', 'false') = 'true') = (coalesce(rating ->> 'adult', 'false') = 'true') and (coalesce(card ->> 'adult', 'false') <> 'true' or romance))
);

create index if not exists warmth_script_library_listed_new   on public.warmth_script_library (approved_at desc) where status = 'approved' and visibility = 'public';
create index if not exists warmth_script_library_listed_plays on public.warmth_script_library (plays desc)       where status = 'approved' and visibility = 'public';
create index if not exists warmth_script_library_listed_likes on public.warmth_script_library (likes desc)       where status = 'approved' and visibility = 'public';
create index if not exists warmth_script_library_status_idx   on public.warmth_script_library (status, updated_at);
create index if not exists warmth_script_library_author_idx   on public.warmth_script_library (author_id);

-- ======================================================================== 守門的觸發器（新增與修改）
create or replace function public.warmth_scr__my_counts() returns integer[]
language sql stable security definer set search_path = public as $$
  select array[count(*) filter (where created_at > now() - interval '1 day'), count(*)]::integer[]
    from public.warmth_script_library where auth.uid() is not null and author_id = auth.uid()
$$;

-- 公開文字的最後一道關（前端 os/scripts.js 會先檢查並說明是哪一欄；這裡防有人繞過前端）。
-- warmth_lib__bad_text 是社群角色庫那份遷移建的；還沒套用那份的環境，這裡自己建一份一樣的。
create or replace function public.warmth_scr__bad_text(t text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(t, '') ~* '(R-?18|十八禁|NSFW|成人向|限制級|色情|情色|性愛|做愛|性交|炮友|砲友|約炮|一夜情|援交|裸照|肉文|陰莖|陰道|肉棒|自慰|口交|強暴|強姦|迷姦|亂倫|發情|催情|春藥)'
$$;

create or replace function public.warmth_script_library__guard() returns trigger
language plpgsql set search_path = public as $$
declare
  me uuid;
  q integer[];
  pub text;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  me := auth.uid();
  if me is null then raise exception 'SCR_AUTH: 請先登入'; end if;

  new.tags := coalesce((select array_agg(left(btrim(t), 12)) from (select t from unnest(coalesce(new.tags, '{}'::text[])) as t where btrim(t) <> '' limit 8) z), '{}'::text[]);
  new.modes := coalesce((select array_agg(m) from unnest(coalesce(new.modes, '{}'::text[])) as m where m in ('status', 'endings', 'free')), '{}'::text[]);
  if new.cover <> '' and new.cover !~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$' then
    raise exception 'SCR_COVER: 封面要是壓縮過的圖片';
  end if;
  pub := concat_ws(' ', new.title, new.tagline, new.intro, array_to_string(new.tags, ' '), new.fan_note, new.creator_note, new.author_name, new.card::text);

  if tg_op = 'INSERT' then
    if not (new.decl_own and new.decl_cover and new.decl_real) then raise exception 'SCR_DECLARE: 上傳前要勾選三項聲明'; end if;
    if public.warmth_scr__bad_text(pub) then raise exception 'SCR_TEXT: 公開內容有成人或露骨的字詞；劇本庫是全年齡的，請改掉再上傳'; end if;
    q := public.warmth_scr__my_counts();
    if q[1] >= 10 then raise exception 'SCR_RATE: 一天最多上傳 10 個劇本，明天再來'; end if;
    if q[2] >= 40 then raise exception 'SCR_MAX: 每個帳號最多上傳 40 個劇本，先刪掉不要的'; end if;
    new.author_id := me;
    new.status := 'pending'; new.reject_reason := ''; new.hidden_by := ''; new.visibility := 'public';
    new.plays := 0; new.likes := 0; new.reports := 0; new.version := 1;
    new.declared_at := now(); new.approved_at := null; new.reviewed_at := null;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;

  -- 修改：這些只有營運能動
  new.author_id := old.author_id; new.created_at := old.created_at;
  new.plays := old.plays; new.likes := old.likes; new.reports := old.reports;
  new.status := old.status; new.reject_reason := old.reject_reason; new.hidden_by := old.hidden_by;
  new.approved_at := old.approved_at; new.reviewed_at := old.reviewed_at; new.declared_at := old.declared_at; new.version := old.version;
  -- 改了公開內容 → 回到審核中、版本 +1（只是收回／重新上架不用重審）
  if (new.title, new.tagline, new.intro, new.cover, new.genre, new.tags, new.romance, new.modes, new.card, new.rating,
      new.creator_note, new.fan, new.fan_note, new.author_name)
     is distinct from
     (old.title, old.tagline, old.intro, old.cover, old.genre, old.tags, old.romance, old.modes, old.card, old.rating,
      old.creator_note, old.fan, old.fan_note, old.author_name) then
    if not (new.decl_own and new.decl_cover and new.decl_real) then raise exception 'SCR_DECLARE: 修改後要重新勾選三項聲明'; end if;
    if public.warmth_scr__bad_text(pub) then raise exception 'SCR_TEXT: 公開內容有成人或露骨的字詞；劇本庫是全年齡的，請改掉再送審'; end if;
    new.status := 'pending'; new.reject_reason := ''; new.hidden_by := '';
    new.version := old.version + 1; new.declared_at := now(); new.approved_at := null;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists warmth_script_library_guard on public.warmth_script_library;
create trigger warmth_script_library_guard before insert or update on public.warmth_script_library
  for each row execute function public.warmth_script_library__guard();

-- ======================================================================== RLS 與欄位權限
alter table public.warmth_script_library enable row level security;

drop policy if exists warmth_script_library_read on public.warmth_script_library;
create policy warmth_script_library_read on public.warmth_script_library
  for select to anon, authenticated
  using ((status = 'approved' and visibility = 'public') or author_id = auth.uid());

drop policy if exists warmth_script_library_insert on public.warmth_script_library;
create policy warmth_script_library_insert on public.warmth_script_library
  for insert to authenticated with check (author_id = auth.uid());

drop policy if exists warmth_script_library_update on public.warmth_script_library;
create policy warmth_script_library_update on public.warmth_script_library
  for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());

drop policy if exists warmth_script_library_delete on public.warmth_script_library;
create policy warmth_script_library_delete on public.warmth_script_library
  for delete to authenticated using (author_id = auth.uid());

-- author_id、reports、reject_reason、宣告欄位都不給讀（「匿名」署名是真的匿名；不通過的原因走 warmth_scr_mine()）
revoke all on public.warmth_script_library from anon, authenticated;
grant select (id, author_name, visibility, status, title, tagline, intro, cover, genre, tags, romance, modes, card, rating,
              creator_note, fan, fan_note, plays, likes, version, created_at, updated_at, approved_at)
  on public.warmth_script_library to anon, authenticated;
grant insert (author_name, title, tagline, intro, cover, genre, tags, romance, modes, card, rating, creator_note, fan, fan_note,
              decl_own, decl_cover, decl_real)
  on public.warmth_script_library to authenticated;
grant update (author_name, visibility, title, tagline, intro, cover, genre, tags, romance, modes, card, rating, creator_note, fan, fan_note,
              decl_own, decl_cover, decl_real)
  on public.warmth_script_library to authenticated;
grant delete on public.warmth_script_library to authenticated;

-- ======================================================================== 喜歡（每個帳號一次；自己讀得到自己按過哪些）
create table if not exists public.warmth_script_library_likes (
  script_id   uuid not null references public.warmth_script_library(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (script_id, user_id)
);
alter table public.warmth_script_library_likes enable row level security;
revoke all on public.warmth_script_library_likes from anon, authenticated;
grant select on public.warmth_script_library_likes to authenticated;
drop policy if exists warmth_script_library_likes_own on public.warmth_script_library_likes;
create policy warmth_script_library_likes_own on public.warmth_script_library_likes
  for select to authenticated using (user_id = auth.uid());

-- ======================================================================== 玩過（「有幾個人玩」去重用；不給任何人讀）
create table if not exists public.warmth_script_library_plays (
  script_id   uuid not null references public.warmth_script_library(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (script_id, user_id)
);
alter table public.warmth_script_library_plays enable row level security;
revoke all on public.warmth_script_library_plays from anon, authenticated;

-- ======================================================================== 檢舉（登入的人只能新增）
create table if not exists public.warmth_script_library_reports (
  id           bigserial primary key,
  script_id    uuid not null references public.warmth_script_library(id) on delete cascade,
  reporter     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind         text not null default 'other' check (kind in ('minor', 'sexual', 'real_person', 'copyright', 'hate', 'spam', 'other')),
  reason       text not null default '' check (char_length(reason) <= 300),
  status       text not null default 'open' check (status in ('open', 'upheld', 'dismissed')),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);
create unique index if not exists warmth_script_library_reports_once on public.warmth_script_library_reports (script_id, reporter) where status = 'open';
create index if not exists warmth_script_library_reports_open on public.warmth_script_library_reports (script_id) where status = 'open';

create or replace function public.warmth_scr__reportable(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.warmth_script_library c
                  where c.id = p_id and c.status = 'approved' and c.visibility = 'public' and c.author_id is distinct from auth.uid())
$$;

alter table public.warmth_script_library_reports enable row level security;
revoke all on public.warmth_script_library_reports from anon, authenticated;
grant insert (script_id, kind, reason) on public.warmth_script_library_reports to authenticated;
grant usage on sequence public.warmth_script_library_reports_id_seq to authenticated;
drop policy if exists warmth_script_library_reports_insert on public.warmth_script_library_reports;
create policy warmth_script_library_reports_insert on public.warmth_script_library_reports
  for insert to authenticated
  with check (reporter = auth.uid() and status = 'open' and public.warmth_scr__reportable(script_id));

create or replace function public.warmth_script_library_reports__after() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  select count(distinct reporter) into n from public.warmth_script_library_reports where script_id = new.script_id and status = 'open';
  update public.warmth_script_library
     set reports = n,
         status = case when n >= 3 and status = 'approved' then 'hidden' else status end,
         hidden_by = case when n >= 3 and status = 'approved' then 'reports' else hidden_by end,
         reject_reason = case when n >= 3 and status = 'approved' then '收到 3 位玩家的檢舉，先暫時下架，等營運複查' else reject_reason end
   where id = new.script_id;
  return null;
end $$;
drop trigger if exists warmth_script_library_reports_after on public.warmth_script_library_reports;
create trigger warmth_script_library_reports_after after insert on public.warmth_script_library_reports
  for each row execute function public.warmth_script_library_reports__after();

-- ======================================================================== 玩家用的函式
-- 「有幾個人玩」：登入的人開始玩一個上架中的劇本時 +1；同一個帳號只算一次
create or replace function public.warmth_scr_played(p_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n integer; k integer;
begin
  if me is null then raise exception 'SCR_AUTH: 請先登入'; end if;
  if not exists (select 1 from public.warmth_script_library where id = p_id and status = 'approved' and visibility = 'public') then return 0; end if;
  insert into public.warmth_script_library_plays (script_id, user_id) values (p_id, me) on conflict do nothing;
  get diagnostics k = row_count;
  if k > 0 then
    update public.warmth_script_library set plays = plays + 1 where id = p_id returning plays into n;
  else
    select plays into n from public.warmth_script_library where id = p_id;
  end if;
  return coalesce(n, 0);
end $$;

create or replace function public.warmth_scr_like(p_id uuid, p_on boolean) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n integer;
begin
  if me is null then raise exception 'SCR_AUTH: 請先登入'; end if;
  if p_on then
    if not exists (select 1 from public.warmth_script_library where id = p_id and status = 'approved' and visibility = 'public') then
      raise exception 'SCR_GONE: 這個劇本已經不在劇本庫了';
    end if;
    insert into public.warmth_script_library_likes (script_id, user_id) values (p_id, me) on conflict do nothing;
  else
    delete from public.warmth_script_library_likes where script_id = p_id and user_id = me;
  end if;
  select count(*) into n from public.warmth_script_library_likes where script_id = p_id;
  update public.warmth_script_library set likes = n where id = p_id;
  return json_build_object('liked', coalesce(p_on, false), 'likes', n);
end $$;

create or replace function public.warmth_scr_mine() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(to_jsonb(c) - 'author_id' order by c.created_at desc), '[]'::json)
    from public.warmth_script_library c
   where auth.uid() is not null and c.author_id = auth.uid()
$$;

-- ======================================================================== 營運（只給 service_role：營運後台 → llm 函式 /admin/scr*）
create or replace function public.warmth_admin_scr_list(p_status text, p_limit integer) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(z.j order by z.rn), '[]'::json) from (
    select row_number() over (order by case when coalesce(p_status, '') = 'pending' then c.updated_at end asc nulls last, c.updated_at desc) as rn,
           (to_jsonb(c) - 'author_id') || jsonb_build_object(
             'email', u.email,
             'open_reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'reason', r.reason, 'at', r.created_at) order by r.created_at desc)
                                         from public.warmth_script_library_reports r where r.script_id = c.id and r.status = 'open'), '[]'::jsonb)) as j
      from public.warmth_script_library c
      left join auth.users u on u.id = c.author_id
     where case coalesce(p_status, '')
             when '' then true
             when 'reported' then exists (select 1 from public.warmth_script_library_reports r where r.script_id = c.id and r.status = 'open')
             else c.status = p_status
           end
     order by 1
     limit greatest(1, least(coalesce(p_limit, 60), 200))
  ) z
$$;

create or replace function public.warmth_admin_scr_counts() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'pending',  count(*) filter (where status = 'pending'),
    'approved', count(*) filter (where status = 'approved'),
    'rejected', count(*) filter (where status = 'rejected'),
    'hidden',   count(*) filter (where status = 'hidden'),
    'reported', (select count(distinct script_id) from public.warmth_script_library_reports where status = 'open'))
  from public.warmth_script_library
$$;

create or replace function public.warmth_admin_scr_review(p_id uuid, p_action text, p_reason text, p_version integer default null)
returns json language plpgsql security definer set search_path = public as $$
declare c public.warmth_script_library; why text := left(btrim(coalesce(p_reason, '')), 300);
begin
  select * into c from public.warmth_script_library where id = p_id for update;
  if not found then raise exception 'SCR_NONE: 找不到這個劇本（可能已經被上傳者刪掉）'; end if;
  if p_version is not null and c.version <> p_version then raise exception 'SCR_STALE: 上傳者剛改過內容，重新整理再看一次'; end if;
  if p_action = 'approve' then
    update public.warmth_script_library set status = 'approved', reject_reason = '', hidden_by = '', approved_at = now(), reviewed_at = now(), reports = 0 where id = p_id;
    update public.warmth_script_library_reports set status = 'dismissed', resolved_at = now() where script_id = p_id and status = 'open';
  elsif p_action = 'reject' then
    if why = '' then raise exception 'SCR_REASON: 不通過要寫原因（上傳者會看到）'; end if;
    update public.warmth_script_library set status = 'rejected', reject_reason = why, hidden_by = '', reviewed_at = now() where id = p_id;
  elsif p_action = 'hide' then
    if why = '' then raise exception 'SCR_REASON: 下架要寫原因（上傳者會看到）'; end if;
    update public.warmth_script_library set status = 'hidden', reject_reason = why, hidden_by = 'ops', reviewed_at = now() where id = p_id;
    update public.warmth_script_library_reports set status = 'upheld', resolved_at = now() where script_id = p_id and status = 'open';
  else
    raise exception 'SCR_ACTION: 只能是 approve、reject、hide';
  end if;
  return (select json_build_object('ok', true, 'id', x.id, 'status', x.status, 'version', x.version) from public.warmth_script_library x where x.id = p_id);
end $$;

-- ======================================================================== 函式權限
revoke all on function public.warmth_script_library__guard() from public, anon, authenticated;
revoke all on function public.warmth_script_library_reports__after() from public, anon, authenticated;
revoke all on function public.warmth_scr__my_counts() from public, anon;
revoke all on function public.warmth_scr__reportable(uuid) from public, anon;
revoke all on function public.warmth_scr_played(uuid) from public, anon;
revoke all on function public.warmth_scr_like(uuid, boolean) from public, anon;
revoke all on function public.warmth_scr_mine() from public, anon;
revoke all on function public.warmth_admin_scr_list(text, integer) from public, anon, authenticated;
revoke all on function public.warmth_admin_scr_counts() from public, anon, authenticated;
revoke all on function public.warmth_admin_scr_review(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.warmth_scr__my_counts() to authenticated;
grant execute on function public.warmth_scr__reportable(uuid) to authenticated;
grant execute on function public.warmth_scr_played(uuid) to authenticated;
grant execute on function public.warmth_scr_like(uuid, boolean) to authenticated;
grant execute on function public.warmth_scr_mine() to authenticated;
grant execute on function public.warmth_admin_scr_list(text, integer) to service_role;
grant execute on function public.warmth_admin_scr_counts() to service_role;
grant execute on function public.warmth_admin_scr_review(uuid, text, text, integer) to service_role;

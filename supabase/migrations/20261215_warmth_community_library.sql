-- 餘溫 WARMTH · 社群角色庫：玩家把自己的角色上傳到「角色庫 → 社群」，營運審核通過後，所有人（包括沒登入的）都看得到、能「認識 TA」
--
-- 接在 20261212_warmth_character_library.sql 之後：同一張表 warmth_char_library 升級成「要審核」的社群角色庫，不另開新表、不刪任何資料。
-- 可以重複執行：add column if not exists、create or replace、drop policy if exists、限制條件先查有沒有再加。
-- 在 Supabase 後台 → SQL Editor 整份貼上執行，或跑 GitHub Actions「後端部署」選 apply（docs/deploy/README.md 第 4 步）。
--
-- 流程（docs/community-library.md）：
-- * 新上傳、改過內容的都是「審核中」(pending)：只有上傳者自己看得到。營運在後台（ops/ → 角色庫審核）通過才上架（approved）；
--   不通過（rejected）、下架（hidden）都要寫原因，上傳者在「我的上傳」看得到。上傳者自己收回＝visibility 'private'。
-- * 檢舉：登入的人都可以檢舉上架中的角色（每人每個角色一則待處理）。3 位不同的玩家檢舉、營運還沒處理，就自動下架（hidden_by 'reports'）等複查；
--   營運「通過」＝駁回這些檢舉、重新上架；「下架」＝檢舉成立。
-- * 營運的操作只走 security definer 函式 warmth_admin_lib_*，只給 service_role：營運後台用管理員代碼（Supabase Secrets 的 WARMTH_ADMIN_TOKEN）
--   呼叫 llm 函式的 /admin/lib*，llm 再用 service role 呼叫這些函式（跟訂單、錯誤回報同一套授權）。
--
-- 存什麼：上傳者確認過的「公開版角色卡」（card：名字、頭像、簡介、標籤、分類、個性、外貌、背景、說話方式、開場白、詳細設定），
--   以及分級快照（rating）。聊天紀錄、記憶、使用者的名字與稱呼、關係進度、錢包、手機與日記、自己帳號的聲音、API 設定都不會傳上來
--   （前端 os/char-card.js 用白名單做公開版，上傳前給上傳者逐項看過）。
-- 頭像：存在這一列裡的小圖（data:image/webp|jpeg|png;base64，前端先壓到 256px、200KB 以內；資料庫上限 200,000 字）。
--   專案目前沒有 Supabase Storage 的 bucket 與規則，小圖跟著這一列走，刪除、下架、RLS 都一起生效，不會留下公開的孤兒檔案。
--
-- 權限（RLS＋欄位權限）：
-- * 讀：任何人（anon、authenticated）只讀得到「通過而且上架中」的角色；上傳者讀得到自己的每一筆（「我的上傳」用 warmth_lib_mine()，有不通過的原因）。
-- * author_id（上傳者的帳號）不開放任何人讀（欄位權限），所以「匿名」署名是真的匿名；檢舉表、按讚表、加入表也不公開誰做的。
-- * 寫：上傳者可以新增、修改、刪除自己的；status、計數、author_id 這些欄位不給寫（欄位權限），觸發器也會擋；改了內容一律回到審核中、版本 +1。
-- * 喜歡、「有幾個人認識」走 RPC（每個帳號只算一次）；檢舉表登入的人只能新增，不能讀、改、刪。
--
-- 分級：戀愛向（romance）的角色要填年齡而且滿 18（20261212 的限制條件）；看起來像未成年（rating.minorLike）的、親情線（family）的都不能是戀愛向。
--   露骨、成人向的角色前端直接拒絕上傳（公開角色庫是全年齡的，沒有成人專區）。

-- ======================================================================== 欄位
alter table public.warmth_char_library add column if not exists status        text        not null default 'pending';
alter table public.warmth_char_library add column if not exists reject_reason text        not null default '';
alter table public.warmth_char_library add column if not exists hidden_by     text        not null default '';
alter table public.warmth_char_library add column if not exists card          jsonb       not null default '{}'::jsonb;
alter table public.warmth_char_library add column if not exists category      text        not null default 'urban';
alter table public.warmth_char_library add column if not exists fan           boolean     not null default false;
alter table public.warmth_char_library add column if not exists fan_note      text        not null default '';
alter table public.warmth_char_library add column if not exists creator_note  text        not null default '';
alter table public.warmth_char_library add column if not exists rating        jsonb       not null default '{}'::jsonb;
alter table public.warmth_char_library add column if not exists family        boolean     not null default false;
alter table public.warmth_char_library add column if not exists likes         integer     not null default 0;
alter table public.warmth_char_library add column if not exists reports       integer     not null default 0;
alter table public.warmth_char_library add column if not exists version       integer     not null default 1;
alter table public.warmth_char_library add column if not exists decl_own      boolean     not null default false;
alter table public.warmth_char_library add column if not exists decl_avatar   boolean     not null default false;
alter table public.warmth_char_library add column if not exists decl_real     boolean     not null default false;
alter table public.warmth_char_library add column if not exists declared_at   timestamptz;
alter table public.warmth_char_library add column if not exists approved_at   timestamptz;
alter table public.warmth_char_library add column if not exists reviewed_at   timestamptz;
alter table public.warmth_char_library add column if not exists source_id     text        not null default '';

-- 12/12 舊版「建立時選開放就直接公開」放上來的（沒有聲明、沒有公開版角色卡）：不公開，請上傳者重新編輯、確認後再送審
update public.warmth_char_library
   set status = 'rejected', reject_reason = '角色庫改版：請在「我的上傳」按「編輯」，確認公開內容和三項聲明後重新送審'
 where declared_at is null and status = 'pending' and card = '{}'::jsonb;
update public.warmth_char_library set status = 'hidden', hidden_by = 'ops' where hidden and status <> 'hidden';

-- ======================================================================== 限制條件（沒有才加）
do $$
declare r record;
begin
  for r in select * from (values
    ('warmth_char_library_status_ck',   'check (status in (''pending'', ''approved'', ''rejected'', ''hidden''))'),
    ('warmth_char_library_hiddenby_ck', 'check (hidden_by in ('''', ''ops'', ''reports''))'),
    ('warmth_char_library_category_ck', 'check (category in (''urban'', ''ancient'', ''fantasy'', ''scifi''))'),
    ('warmth_char_library_reason_ck',   'check (char_length(reject_reason) <= 300)'),
    ('warmth_char_library_fan_ck',      'check (char_length(fan_note) <= 80 and (not fan or char_length(btrim(fan_note)) >= 2))'),
    ('warmth_char_library_note_ck',     'check (char_length(creator_note) <= 300)'),
    ('warmth_char_library_card_ck',     'check (pg_column_size(card) <= 60000 and jsonb_typeof(card) = ''object'')'),
    ('warmth_char_library_rating_ck',   'check (jsonb_typeof(rating) = ''object'')'),
    ('warmth_char_library_source_ck',   'check (char_length(source_id) <= 80)'),
    ('warmth_char_library_counts_ck',   'check (likes >= 0 and reports >= 0 and adds >= 0 and version >= 1)'),
    -- 看起來像未成年、親情線：都不能是戀愛向
    ('warmth_char_library_minor_ck',    'check (not romance or coalesce(rating ->> ''minorLike'', ''false'') <> ''true'')'),
    ('warmth_char_library_family_ck',   'check (not (family and romance))')
  ) as t(name, def)
  loop
    if not exists (select 1 from pg_constraint where conname = r.name and conrelid = 'public.warmth_char_library'::regclass) then
      execute format('alter table public.warmth_char_library add constraint %I %s', r.name, r.def);
    end if;
  end loop;
end $$;

create index if not exists warmth_char_library_listed_new   on public.warmth_char_library (approved_at desc) where status = 'approved' and visibility = 'public';
create index if not exists warmth_char_library_listed_adds  on public.warmth_char_library (adds desc)        where status = 'approved' and visibility = 'public';
create index if not exists warmth_char_library_listed_likes on public.warmth_char_library (likes desc)       where status = 'approved' and visibility = 'public';
create index if not exists warmth_char_library_status_idx   on public.warmth_char_library (status, updated_at);

-- ======================================================================== 守門的觸發器（新增與修改）
-- 自己今天上傳了幾個、總共幾個（觸發器以呼叫者身分執行，讀不到 author_id；這裡用 security definer 只算自己的）
create or replace function public.warmth_lib__my_counts() returns integer[]
language sql stable security definer set search_path = public as $$
  select array[count(*) filter (where created_at > now() - interval '1 day'), count(*)]::integer[]
    from public.warmth_char_library where auth.uid() is not null and author_id = auth.uid()
$$;

-- 只限制從 API 進來的 anon／authenticated；營運（service_role）和這份檔案的 security definer 函式（以函式擁有者身分執行）不受限制。
-- 公開文字的最後一道關：明顯的成人字詞直接擋（前端 os/char-card.js 會先檢查並說明是哪一欄；這裡防有人繞過前端）
create or replace function public.warmth_lib__bad_text(t text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(t, '') ~* '(R-?18|十八禁|NSFW|成人向|限制級|色情|情色|性愛|做愛|性交|炮友|砲友|約炮|一夜情|援交|裸照|肉文|陰莖|陰道|肉棒|自慰|口交|強暴|強姦|迷姦|亂倫)'
$$;

create or replace function public.warmth_char_library__guard() returns trigger
language plpgsql set search_path = public as $$
declare
  me uuid;
  q integer[];
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  me := auth.uid();
  if me is null then raise exception 'LIB_AUTH: 請先登入'; end if;

  -- 標籤：最多 8 個、每個 12 字以內；頭像只收壓縮過的小圖（不收外部網址：上架後內容不會被偷換）
  new.tags := coalesce((select array_agg(left(btrim(t), 12)) from (select t from unnest(coalesce(new.tags, '{}'::text[])) as t where btrim(t) <> '' limit 8) z), '{}'::text[]);
  if coalesce(new.avatar, '') <> '' and new.avatar !~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$' then
    raise exception 'LIB_AVATAR: 頭像要是壓縮過的圖片';
  end if;

  if tg_op = 'INSERT' then
    if not (new.decl_own and new.decl_avatar and new.decl_real) then raise exception 'LIB_DECLARE: 上傳前要勾選三項聲明'; end if;
    if public.warmth_lib__bad_text(concat_ws(' ', new.name, new.intro, array_to_string(new.tags, ' '), new.fan_note, new.creator_note, new.author_name, new.card::text)) then
      raise exception 'LIB_TEXT: 公開內容有成人或露骨的字詞；角色庫是全年齡的，請改掉再上傳';
    end if;
    q := public.warmth_lib__my_counts();
    if q[1] >= 10 then raise exception 'LIB_RATE: 一天最多上傳 10 個角色，明天再來'; end if;
    if q[2] >= 30 then raise exception 'LIB_MAX: 每個帳號最多上傳 30 個角色，先刪掉不要的'; end if;
    new.author_id := me;
    new.status := 'pending'; new.reject_reason := ''; new.hidden_by := ''; new.hidden := false; new.visibility := 'public';
    new.adds := 0; new.likes := 0; new.reports := 0; new.version := 1; new.persona := '{}'::jsonb;
    new.declared_at := now(); new.approved_at := null; new.reviewed_at := null;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;

  -- 修改：這些只有營運能動
  new.author_id := old.author_id; new.created_at := old.created_at; new.source_id := old.source_id; new.persona := old.persona;
  new.adds := old.adds; new.likes := old.likes; new.reports := old.reports;
  new.status := old.status; new.reject_reason := old.reject_reason; new.hidden_by := old.hidden_by; new.hidden := old.hidden;
  new.approved_at := old.approved_at; new.reviewed_at := old.reviewed_at; new.declared_at := old.declared_at; new.version := old.version;
  -- 改了公開內容 → 回到審核中、版本 +1（只是收回／重新上架不用重審）
  if (new.name, new.age, new.gender, new.occupation, new.tags, new.intro, new.avatar, new.romance, new.card, new.category,
      new.fan, new.fan_note, new.creator_note, new.rating, new.family, new.author_name)
     is distinct from
     (old.name, old.age, old.gender, old.occupation, old.tags, old.intro, old.avatar, old.romance, old.card, old.category,
      old.fan, old.fan_note, old.creator_note, old.rating, old.family, old.author_name) then
    if not (new.decl_own and new.decl_avatar and new.decl_real) then raise exception 'LIB_DECLARE: 修改後要重新勾選三項聲明'; end if;
    if public.warmth_lib__bad_text(concat_ws(' ', new.name, new.intro, array_to_string(new.tags, ' '), new.fan_note, new.creator_note, new.author_name, new.card::text)) then
      raise exception 'LIB_TEXT: 公開內容有成人或露骨的字詞；角色庫是全年齡的，請改掉再送審';
    end if;
    new.status := 'pending'; new.reject_reason := ''; new.hidden_by := '';
    new.version := old.version + 1; new.declared_at := now(); new.approved_at := null;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists warmth_char_library_guard on public.warmth_char_library;
create trigger warmth_char_library_guard before insert or update on public.warmth_char_library
  for each row execute function public.warmth_char_library__guard();

-- ======================================================================== RLS 與欄位權限
alter table public.warmth_char_library enable row level security;

drop policy if exists warmth_char_library_read on public.warmth_char_library;
create policy warmth_char_library_read on public.warmth_char_library
  for select to anon, authenticated
  using ((status = 'approved' and visibility = 'public') or author_id = auth.uid());

drop policy if exists warmth_char_library_insert on public.warmth_char_library;
create policy warmth_char_library_insert on public.warmth_char_library
  for insert to authenticated
  with check (author_id = auth.uid());

drop policy if exists warmth_char_library_update on public.warmth_char_library;
create policy warmth_char_library_update on public.warmth_char_library
  for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

drop policy if exists warmth_char_library_delete on public.warmth_char_library;
create policy warmth_char_library_delete on public.warmth_char_library
  for delete to authenticated
  using (author_id = auth.uid());

-- 先全部收回（連同欄位權限），再逐欄給：author_id、persona（舊版）、reports、reject_reason、宣告欄位都不給讀
revoke all on public.warmth_char_library from anon, authenticated;
grant select (id, author_name, visibility, status, name, age, gender, occupation, tags, intro, avatar, romance, card, category,
              fan, fan_note, creator_note, rating, family, adds, likes, version, created_at, updated_at, approved_at)
  on public.warmth_char_library to anon, authenticated;
grant insert (author_name, name, age, gender, occupation, tags, intro, avatar, romance, card, category,
              fan, fan_note, creator_note, rating, family, decl_own, decl_avatar, decl_real, source_id)
  on public.warmth_char_library to authenticated;
grant update (author_name, visibility, name, age, gender, occupation, tags, intro, avatar, romance, card, category,
              fan, fan_note, creator_note, rating, family, decl_own, decl_avatar, decl_real)
  on public.warmth_char_library to authenticated;
grant delete on public.warmth_char_library to authenticated;

-- ======================================================================== 喜歡（每個帳號一次；自己讀得到自己按過哪些）
create table if not exists public.warmth_char_library_likes (
  char_id     uuid not null references public.warmth_char_library(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (char_id, user_id)
);
alter table public.warmth_char_library_likes enable row level security;
revoke all on public.warmth_char_library_likes from anon, authenticated;
grant select on public.warmth_char_library_likes to authenticated;
drop policy if exists warmth_char_library_likes_own on public.warmth_char_library_likes;
create policy warmth_char_library_likes_own on public.warmth_char_library_likes
  for select to authenticated using (user_id = auth.uid());

-- ======================================================================== 認識過（「有幾個人認識」去重用；不給任何人讀）
create table if not exists public.warmth_char_library_adds (
  char_id     uuid not null references public.warmth_char_library(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (char_id, user_id)
);
alter table public.warmth_char_library_adds enable row level security;
revoke all on public.warmth_char_library_adds from anon, authenticated;

-- ======================================================================== 檢舉（登入的人只能新增）
create table if not exists public.warmth_char_library_reports (
  id           bigserial primary key,
  char_id      uuid not null references public.warmth_char_library(id) on delete cascade,
  reporter     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind         text not null default 'other' check (kind in ('minor', 'sexual', 'real_person', 'copyright', 'hate', 'spam', 'other')),
  reason       text not null default '' check (char_length(reason) <= 300),
  status       text not null default 'open' check (status in ('open', 'upheld', 'dismissed')),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);
create unique index if not exists warmth_char_library_reports_once on public.warmth_char_library_reports (char_id, reporter) where status = 'open';
create index if not exists warmth_char_library_reports_open on public.warmth_char_library_reports (char_id) where status = 'open';

-- 檢舉的對象要是上架中的、而且不是自己的（用 security definer 查，免得要開放 author_id 的讀取權限）
create or replace function public.warmth_lib__reportable(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.warmth_char_library c
                  where c.id = p_id and c.status = 'approved' and c.visibility = 'public' and c.author_id is distinct from auth.uid())
$$;

alter table public.warmth_char_library_reports enable row level security;
revoke all on public.warmth_char_library_reports from anon, authenticated;
grant insert (char_id, kind, reason) on public.warmth_char_library_reports to authenticated;
grant usage on sequence public.warmth_char_library_reports_id_seq to authenticated;
drop policy if exists warmth_char_library_reports_insert on public.warmth_char_library_reports;
create policy warmth_char_library_reports_insert on public.warmth_char_library_reports
  for insert to authenticated
  with check (reporter = auth.uid() and status = 'open' and public.warmth_lib__reportable(char_id));

-- 檢舉之後：重算待處理的檢舉人數；3 位不同的玩家檢舉、還沒處理 → 先自動下架，等營運複查
create or replace function public.warmth_char_library_reports__after() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  select count(distinct reporter) into n from public.warmth_char_library_reports where char_id = new.char_id and status = 'open';
  update public.warmth_char_library
     set reports = n,
         status = case when n >= 3 and status = 'approved' then 'hidden' else status end,
         hidden_by = case when n >= 3 and status = 'approved' then 'reports' else hidden_by end,
         reject_reason = case when n >= 3 and status = 'approved' then '收到 3 位玩家的檢舉，先暫時下架，等營運複查' else reject_reason end
   where id = new.char_id;
  return null;
end $$;
drop trigger if exists warmth_char_library_reports_after on public.warmth_char_library_reports;
create trigger warmth_char_library_reports_after after insert on public.warmth_char_library_reports
  for each row execute function public.warmth_char_library_reports__after();

-- ======================================================================== 玩家用的函式
-- 「有幾個人認識」：登入的人認識一個上架中的角色時 +1；同一個帳號只算一次
create or replace function public.warmth_char_library_added(p_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n integer; k integer;
begin
  if me is null then raise exception 'LIB_AUTH: 請先登入'; end if;
  if not exists (select 1 from public.warmth_char_library where id = p_id and status = 'approved' and visibility = 'public') then return 0; end if;
  insert into public.warmth_char_library_adds (char_id, user_id) values (p_id, me) on conflict do nothing;
  get diagnostics k = row_count;
  if k > 0 then
    update public.warmth_char_library set adds = adds + 1 where id = p_id returning adds into n;
  else
    select adds into n from public.warmth_char_library where id = p_id;
  end if;
  return coalesce(n, 0);
end $$;

-- 喜歡／取消喜歡：回傳最新的喜歡數
create or replace function public.warmth_lib_like(p_id uuid, p_on boolean) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n integer;
begin
  if me is null then raise exception 'LIB_AUTH: 請先登入'; end if;
  if p_on then
    if not exists (select 1 from public.warmth_char_library where id = p_id and status = 'approved' and visibility = 'public') then
      raise exception 'LIB_GONE: 這個角色已經不在角色庫了';
    end if;
    insert into public.warmth_char_library_likes (char_id, user_id) values (p_id, me) on conflict do nothing;
  else
    delete from public.warmth_char_library_likes where char_id = p_id and user_id = me;
  end if;
  select count(*) into n from public.warmth_char_library_likes where char_id = p_id;
  update public.warmth_char_library set likes = n where id = p_id;
  return json_build_object('liked', coalesce(p_on, false), 'likes', n);
end $$;

-- 我的上傳：自己的每一筆（包括審核中、不通過的原因、下架的原因）；不含 author_id 與舊版 persona
create or replace function public.warmth_lib_mine() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(to_jsonb(c) - 'author_id' - 'persona' - 'hidden' order by c.created_at desc), '[]'::json)
    from public.warmth_char_library c
   where auth.uid() is not null and c.author_id = auth.uid()
$$;

-- ======================================================================== 營運（只給 service_role：營運後台 → llm 函式 /admin/lib*）
-- 清單：p_status＝pending｜approved｜rejected｜hidden｜reported（有待處理的檢舉）｜''（全部）；審核中的舊的排前面
create or replace function public.warmth_admin_lib_list(p_status text, p_limit integer) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(z.j order by z.rn), '[]'::json) from (
    select row_number() over (order by case when coalesce(p_status, '') = 'pending' then c.updated_at end asc nulls last, c.updated_at desc) as rn,
           (to_jsonb(c) - 'persona' - 'hidden' - 'author_id') || jsonb_build_object(
             'email', u.email,
             'open_reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'reason', r.reason, 'at', r.created_at) order by r.created_at desc)
                                         from public.warmth_char_library_reports r where r.char_id = c.id and r.status = 'open'), '[]'::jsonb)) as j
      from public.warmth_char_library c
      left join auth.users u on u.id = c.author_id
     where case coalesce(p_status, '')
             when '' then true
             when 'reported' then exists (select 1 from public.warmth_char_library_reports r where r.char_id = c.id and r.status = 'open')
             else c.status = p_status
           end
     order by 1
     limit greatest(1, least(coalesce(p_limit, 60), 200))
  ) z
$$;

create or replace function public.warmth_admin_lib_counts() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'pending',  count(*) filter (where status = 'pending'),
    'approved', count(*) filter (where status = 'approved'),
    'rejected', count(*) filter (where status = 'rejected'),
    'hidden',   count(*) filter (where status = 'hidden'),
    'reported', (select count(distinct char_id) from public.warmth_char_library_reports where status = 'open'))
  from public.warmth_char_library
$$;

-- 審核：approve（通過上架；有待處理的檢舉就是駁回）、reject（不通過，要寫原因）、hide（下架，要寫原因；檢舉成立）
-- p_version：營運看到的版本；上傳者剛好又改過就不動，請營運重新整理再看（不會通過沒看過的內容）
create or replace function public.warmth_admin_lib_review(p_id uuid, p_action text, p_reason text, p_version integer default null)
returns json language plpgsql security definer set search_path = public as $$
declare c public.warmth_char_library; why text := left(btrim(coalesce(p_reason, '')), 300);
begin
  select * into c from public.warmth_char_library where id = p_id for update;
  if not found then raise exception 'LIB_NONE: 找不到這個角色（可能已經被上傳者刪掉）'; end if;
  if p_version is not null and c.version <> p_version then raise exception 'LIB_STALE: 上傳者剛改過內容，重新整理再看一次'; end if;
  if p_action = 'approve' then
    update public.warmth_char_library set status = 'approved', reject_reason = '', hidden_by = '', approved_at = now(), reviewed_at = now(), reports = 0 where id = p_id;
    update public.warmth_char_library_reports set status = 'dismissed', resolved_at = now() where char_id = p_id and status = 'open';
  elsif p_action = 'reject' then
    if why = '' then raise exception 'LIB_REASON: 不通過要寫原因（上傳者會看到）'; end if;
    update public.warmth_char_library set status = 'rejected', reject_reason = why, hidden_by = '', reviewed_at = now() where id = p_id;
  elsif p_action = 'hide' then
    if why = '' then raise exception 'LIB_REASON: 下架要寫原因（上傳者會看到）'; end if;
    update public.warmth_char_library set status = 'hidden', reject_reason = why, hidden_by = 'ops', reviewed_at = now() where id = p_id;
    update public.warmth_char_library_reports set status = 'upheld', resolved_at = now() where char_id = p_id and status = 'open';
  else
    raise exception 'LIB_ACTION: 只能是 approve、reject、hide';
  end if;
  return (select json_build_object('ok', true, 'id', x.id, 'status', x.status, 'version', x.version) from public.warmth_char_library x where x.id = p_id);
end $$;

-- ======================================================================== 函式權限
revoke all on function public.warmth_char_library__guard() from public, anon, authenticated;
revoke all on function public.warmth_char_library_reports__after() from public, anon, authenticated;
revoke all on function public.warmth_lib__my_counts() from public, anon;
revoke all on function public.warmth_lib__reportable(uuid) from public, anon;
revoke all on function public.warmth_char_library_added(uuid) from public, anon;
revoke all on function public.warmth_lib_like(uuid, boolean) from public, anon;
revoke all on function public.warmth_lib_mine() from public, anon;
revoke all on function public.warmth_admin_lib_list(text, integer) from public, anon, authenticated;
revoke all on function public.warmth_admin_lib_counts() from public, anon, authenticated;
revoke all on function public.warmth_admin_lib_review(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.warmth_lib__my_counts() to authenticated;
grant execute on function public.warmth_lib__reportable(uuid) to authenticated;
grant execute on function public.warmth_char_library_added(uuid) to authenticated;
grant execute on function public.warmth_lib_like(uuid, boolean) to authenticated;
grant execute on function public.warmth_lib_mine() to authenticated;
grant execute on function public.warmth_admin_lib_list(text, integer) to service_role;
grant execute on function public.warmth_admin_lib_counts() to service_role;
grant execute on function public.warmth_admin_lib_review(uuid, text, text, integer) to service_role;

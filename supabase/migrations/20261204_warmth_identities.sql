-- 餘溫 WARMTH · 多重身分（小號）：帳號 → 身分 → 身分資料
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行（可以重複執行：只新增，不刪任何既有資料表、不改既有資料表；
-- 唯一碰到既有東西的是在 warmth_config 補上預設值，已經有的不會覆蓋）。
--
-- 這裡只存「身分」本身（暱稱、頭像、專屬 ID、狀態、私人鎖……）。各 App 的聊天、記憶、存檔等身分資料
-- 仍然在瀏覽器裡，由 yw-idn.js 依 identity_id 隔離。會員、虹幣、每日額度、付款、未成年保護都是帳號層級，這裡完全不碰。
--
-- 三張表都開 RLS 而且不給任何 policy，也收回 anon／authenticated 的權限：網頁不能直接讀寫，
-- 全部經過下面的 SECURITY DEFINER 函式（warmth_idn_*），函式裡用 auth.uid() 確認身分屬於這個帳號。
--
-- 錯誤：raise exception，訊息開頭是代碼（例如「IDN_HANDLE_TAKEN: …」），前端 YWIdn.rpc() 取開頭當 e.code。
-- 代碼：IDN_AUTH、IDN_NOT_FOUND、IDN_HANDLE_BAD、IDN_HANDLE_TAKEN、IDN_LIMIT、IDN_PRIMARY、IDN_LAST、
--       IDN_CONFIRM、IDN_STATUS、IDN_PIN、IDN_PIN_LOCKED、IDN_EXPIRED、IDN_BAD
--
-- 設計上的決定（前端請照這個理解）：
-- * 主身分（is_primary）每個帳號剛好一個，identity_type 一定是 'main'；'main' 也只給主身分用。
--   主身分不能封存、不能刪除（IDN_PRIMARY），可以暫停（suspended 仍然可以切換進去）。
-- * 主身分轉移（set_primary）：新的主身分必須是 active；新主身分的 identity_type 變成 'main'（原本的類型記在操作紀錄），
--   舊主身分變成一般身分，identity_type 改成 'daily'，之後可以照一般規則封存／刪除。
-- * is_origin：帳號「第一個」主身分（自動建立的那個）永遠是 true，主身分轉移也不會變。
--   前端沿用「沒有前綴的 localStorage 鍵」的應該是 is_origin 的身分，而不是 is_primary——
--   否則轉移主身分後，兩個身分在這台裝置上的資料會對調。
-- * 刪除的檢查順序：狀態 → IDN_LAST（刪掉後沒有任何 active／suspended 身分）→ IDN_PRIMARY → IDN_CONFIRM。
--   因為主身分不能封存／刪除，IDN_LAST 只會發生在「帳號只剩主身分自己」的時候。
-- * 刪除後 handle 仍然保留到真正清除（purged）為止，別人拿不走；清除後才釋出。
-- * 私人鎖：set_pin 設定 PIN 時同時打開 privacy.lock；set_pin(null) 取消 PIN 並關掉 lock。
--   沒有 PIN 卻要把 lock 設成 true → IDN_PIN（請先設定 PIN）。PIN 只是「同一個帳號裡」的切換鎖，
--   擋不住已經登入這個帳號、又知道怎麼呼叫 API 的人（他可以直接 set_pin 重設）。
-- * PIN 輸錯：要記下這次失敗、又要讓前端收到錯誤。raise 會把失敗紀錄一起回滾（就永遠不會鎖住），
--   所以 warmth_idn_switch 輸錯時不 raise，而是把 HTTP 狀態設成 400（PostgREST 的 response.status），
--   回傳跟 PostgREST 錯誤一樣形狀的 {code, message:'IDN_PIN: …', details, hint}；交易照常提交，失敗紀錄留下來。
--   15 分鐘內（上次輸對或重設 PIN 之後）錯 5 次 → IDN_PIN_LOCKED，鎖到最早那幾次滿 15 分鐘為止。
-- * profile／privacy／settings 在 update 時是「淺層合併」：patch 裡的鍵蓋過去，值是 null 的鍵刪掉。
-- * 刪除到期：每天由 pg_cron 叫 warmth_idn_purge_due()；資料庫沒有 pg_cron 時不排程，
--   另外 warmth_idn_list() 每次也會順手清掉這個帳號已經到期的，所以「到期就清除」不依賴排程。

create extension if not exists pgcrypto with schema extensions;

-- 可調的設定（warmth_config 原本在 20261202_warmth_billing.sql；還沒跑過那份的資料庫這裡先建立同樣的表）
create table if not exists public.warmth_config (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);
alter table public.warmth_config enable row level security;
insert into public.warmth_config(key, value) values
  ('idn_max', '20'::jsonb),            -- 每個帳號最多幾個身分（active＋suspended＋archived，不含 deleted／purged）
  ('idn_restore_days', '30'::jsonb)    -- 刪除後幾天內可以復原，到期永久清除
on conflict (key) do nothing;

-- ===================== 資料表 =====================

-- 身分
create table if not exists public.warmth_identities (
  identity_id     uuid primary key default gen_random_uuid(),
  account_id      uuid not null references auth.users(id) on delete cascade,
  identity_type   text not null default 'daily'
                  check (identity_type in ('main','daily','oc','dream','creator','anon','story','standalone')),
  status          text not null default 'active'
                  check (status in ('active','suspended','archived','deleted','purged')),
  is_primary      boolean not null default false,
  is_origin       boolean not null default false,          -- 帳號第一個主身分（沿用沒有前綴的本機資料），永遠不變
  handle          text check (handle is null or handle ~ '^[a-z0-9_]{3,20}$'),   -- 專屬 ID（存小寫）
  nickname        text check (nickname is null or char_length(nickname) between 1 and 24),
  avatar          text check (avatar is null or octet_length(avatar) <= 307200),  -- 300 KB
  cover           text check (cover is null or octet_length(cover) <= 614400),    -- 600 KB
  bio             text check (bio is null or char_length(bio) <= 300),
  profile         jsonb not null default '{}'::jsonb,       -- 代名詞、虛構生日、MBTI、性格、說話方式、世界觀、背景……
  privacy         jsonb not null default '{"mode":"public","lock":false}'::jsonb,
  settings        jsonb not null default '{}'::jsonb,       -- 這個身分自己的偏好（AI 稱呼、回覆風格、安靜時段、語言……）
  pin_hash        text,                                     -- pgcrypto crypt bf；永遠不回傳給前端
  sort            integer not null default 0,
  pinned          boolean not null default false,
  folder          text check (folder is null or char_length(folder) <= 40),
  req_id          text check (req_id is null or char_length(req_id) <= 100),   -- 建立的冪等鍵
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  archived_at     timestamptz,
  suspended_at    timestamptz,
  deleted_at      timestamptz,
  purge_at        timestamptz,
  purged_at       timestamptz,
  last_active_at  timestamptz,
  delete_reason   text check (delete_reason is null or char_length(delete_reason) <= 500),
  constraint warmth_identities_main_ok check ((identity_type = 'main') = is_primary),
  constraint warmth_identities_alive_ok check (status = 'purged' or (nickname is not null and handle is not null)),
  constraint warmth_identities_primary_ok check (not is_primary or status in ('active','suspended'))
);
-- 每個帳號剛好一個主身分
create unique index if not exists warmth_identities_one_primary on public.warmth_identities(account_id) where is_primary;
-- 專屬 ID 全站唯一（不分大小寫）；清除（purged）後釋出
create unique index if not exists warmth_identities_handle on public.warmth_identities(lower(handle)) where status <> 'purged';
-- 建立的冪等鍵
create unique index if not exists warmth_identities_req on public.warmth_identities(account_id, req_id) where req_id is not null;
create index if not exists warmth_identities_account on public.warmth_identities(account_id, status);
create index if not exists warmth_identities_purge_due on public.warmth_identities(purge_at) where status = 'deleted';

-- 帳號層級的身分偏好（也拿來當「這個帳號」的鎖：會改到整個帳號的操作先鎖這一列，同時進來的請求排隊）
create table if not exists public.warmth_identity_prefs (
  account_id         uuid primary key references auth.users(id) on delete cascade,
  prefs              jsonb not null default '{}'::jsonb,
  default_identity   uuid,            -- 預設登入身分
  previous_identity  uuid,            -- 上一個用過的身分（切換時更新）
  active_identity    uuid,            -- 最近一次切換進去的身分
  updated_at         timestamptz not null default now()
);

-- 操作紀錄（不記 PIN）
create table if not exists public.warmth_identity_audit (
  id           bigserial primary key,
  account_id   uuid not null references auth.users(id) on delete cascade,
  identity_id  uuid,
  action       text not null,
  detail       jsonb not null default '{}'::jsonb,
  at           timestamptz not null default clock_timestamp()
);
create index if not exists warmth_identity_audit_account on public.warmth_identity_audit(account_id, at desc);
create index if not exists warmth_identity_audit_pin on public.warmth_identity_audit(identity_id, action, id);

alter table public.warmth_identities     enable row level security;
alter table public.warmth_identity_prefs enable row level security;
alter table public.warmth_identity_audit enable row level security;
revoke all on public.warmth_identities, public.warmth_identity_prefs, public.warmth_identity_audit from anon, authenticated;
revoke all on sequence public.warmth_identity_audit_id_seq from anon, authenticated;

-- updated_at 自動更新
create or replace function public.warmth_idn__touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
create or replace trigger warmth_identities_touch before update on public.warmth_identities
  for each row execute function public.warmth_idn__touch();
create or replace trigger warmth_identity_prefs_touch before update on public.warmth_identity_prefs
  for each row execute function public.warmth_idn__touch();

-- ===================== 內部小工具（不給網頁叫） =====================

-- 目前登入的帳號；沒登入 → IDN_AUTH
create or replace function public.warmth_idn__uid() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  v := auth.uid();
  if v is null then raise exception 'IDN_AUTH: 請先登入雲端帳號'; end if;
  return v;
end $$;

-- 讀 warmth_config 的整數設定（值可以是 20 或 "20"）
create or replace function public.warmth_idn__cfg_int(p_key text, p_default integer) returns integer
language plpgsql stable security definer set search_path = public as $$
declare v integer;
begin
  begin
    select (value #>> '{}')::integer into v from warmth_config where key = p_key;
  exception when others then v := null;
  end;
  return coalesce(v, p_default);
end $$;

-- 鎖住這個帳號（沒有偏好列就先建一列）
create or replace function public.warmth_idn__lock(p_acct uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into warmth_identity_prefs(account_id) values (p_acct) on conflict (account_id) do nothing;
  perform 1 from warmth_identity_prefs where account_id = p_acct for update;
end $$;

-- 寫操作紀錄
create or replace function public.warmth_idn__log(p_acct uuid, p_id uuid, p_action text, p_detail jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = public as $$
  insert into warmth_identity_audit(account_id, identity_id, action, detail) values (p_acct, p_id, p_action, coalesce(p_detail, '{}'::jsonb));
$$;

-- 回給前端的身分（不含 pin_hash，改成 has_pin）
create or replace function public.warmth_idn__j(r public.warmth_identities) returns jsonb
language sql stable set search_path = public as $$
  select (to_jsonb(r) - 'pin_hash') || jsonb_build_object('has_pin', r.pin_hash is not null);
$$;

-- 取一個屬於這個帳號、還沒清除的身分；p_lock＝select … for update
create or replace function public.warmth_idn__get(p_acct uuid, p_id uuid, p_lock boolean) returns public.warmth_identities
language plpgsql security definer set search_path = public as $$
declare r warmth_identities;
begin
  if p_lock then
    select * into r from warmth_identities where identity_id = p_id and account_id = p_acct and status <> 'purged' for update;
  else
    select * into r from warmth_identities where identity_id = p_id and account_id = p_acct and status <> 'purged';
  end if;
  if r.identity_id is null then raise exception 'IDN_NOT_FOUND: 找不到這個身分'; end if;
  return r;
end $$;

-- 專屬 ID：去空白、轉小寫、檢查格式
create or replace function public.warmth_idn__handle(p text) returns text
language plpgsql immutable set search_path = public as $$
declare v text := lower(btrim(coalesce(p, '')));
begin
  if v !~ '^[a-z0-9_]{3,20}$' then raise exception 'IDN_HANDLE_BAD: 專屬 ID 要 3–20 個字元，只能用英文小寫、數字、底線'; end if;
  return v;
end $$;

-- 專屬 ID 有沒有人用（p_except＝不算自己）
create or replace function public.warmth_idn__handle_taken(p text, p_except uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from warmth_identities
                 where lower(handle) = lower(p) and status <> 'purged' and identity_id is distinct from p_except);
$$;

-- 產生一個沒人用的專屬 ID
create or replace function public.warmth_idn__auto_handle() returns text
language plpgsql security definer set search_path = public as $$
declare v text; i integer := 0;
begin
  loop
    v := 'u_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    exit when not warmth_idn__handle_taken(v, null);
    i := i + 1;
    if i > 20 then raise exception 'IDN_BAD: 無法產生專屬 ID'; end if;
  end loop;
  return v;
end $$;

-- 暱稱：去空白、1–24 字
create or replace function public.warmth_idn__nick(p text) returns text
language plpgsql immutable set search_path = public as $$
declare v text := btrim(coalesce(p, ''));
begin
  if char_length(v) < 1 or char_length(v) > 24 then raise exception 'IDN_BAD: 暱稱要 1–24 個字'; end if;
  return v;
end $$;

-- 檢查頭像／封面／簡介大小
create or replace function public.warmth_idn__media(p_avatar text, p_cover text, p_bio text) returns void
language plpgsql immutable set search_path = public as $$
begin
  if p_avatar is not null and octet_length(p_avatar) > 307200 then raise exception 'IDN_BAD: 頭像太大（上限 300 KB）'; end if;
  if p_cover is not null and octet_length(p_cover) > 614400 then raise exception 'IDN_BAD: 封面太大（上限 600 KB）'; end if;
  if p_bio is not null and char_length(p_bio) > 300 then raise exception 'IDN_BAD: 簡介最多 300 字'; end if;
end $$;

-- jsonb 物件檢查（null → {}）
create or replace function public.warmth_idn__obj(p jsonb, p_name text, p_max integer) returns jsonb
language plpgsql immutable set search_path = public as $$
begin
  if p is null or jsonb_typeof(p) = 'null' then return '{}'::jsonb; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'IDN_BAD: % 必須是物件', p_name; end if;
  if octet_length(p::text) > p_max then raise exception 'IDN_BAD: % 太大', p_name; end if;
  return p;
end $$;

-- 淺層合併：b 的鍵蓋過 a，值是 null 的鍵刪掉
create or replace function public.warmth_idn__merge(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select (coalesce(a, '{}'::jsonb) || b) - coalesce((select array_agg(key) from jsonb_each(b) where value = 'null'::jsonb), '{}'::text[]);
$$;

-- 隱私設定：mode ∈ public｜private｜hidden、lock 是布林
create or replace function public.warmth_idn__privacy(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare v jsonb := public.warmth_idn__obj(p, 'privacy', 4096);
begin
  if v ? 'mode' and coalesce(v->>'mode', '') not in ('public','private','hidden') then raise exception 'IDN_BAD: privacy.mode 只能是 public／private／hidden'; end if;
  if v ? 'lock' and jsonb_typeof(v->'lock') <> 'boolean' then raise exception 'IDN_BAD: privacy.lock 必須是 true／false'; end if;
  return v || jsonb_build_object('mode', coalesce(v->>'mode', 'public'), 'lock', coalesce((v->>'lock')::boolean, false));
end $$;

-- 封存／刪除後把它從偏好裡拿掉
create or replace function public.warmth_idn__unpref(p_acct uuid, p_id uuid) returns void
language sql security definer set search_path = public as $$
  update warmth_identity_prefs set
    default_identity  = case when default_identity  = p_id then null else default_identity end,
    previous_identity = case when previous_identity = p_id then null else previous_identity end,
    active_identity   = case when active_identity   = p_id then null else active_identity end
  where account_id = p_acct and p_id in (default_identity, previous_identity, active_identity);
$$;

-- 有效（active／suspended）身分扣掉 p_id 之後還剩幾個
create or replace function public.warmth_idn__live_others(p_acct uuid, p_id uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from warmth_identities where account_id = p_acct and status in ('active','suspended') and identity_id <> p_id;
$$;

-- 算進上限的身分數
create or replace function public.warmth_idn__count(p_acct uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from warmth_identities where account_id = p_acct and status in ('active','suspended','archived');
$$;

-- 還沒有主身分就建一個（呼叫前要先 warmth_idn__lock）
create or replace function public.warmth_idn__ensure_primary(p_acct uuid, p_nick text) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_nick text;
begin
  if exists (select 1 from warmth_identities where account_id = p_acct and is_primary) then return; end if;
  v_nick := coalesce(nullif(left(btrim(coalesce(p_nick, '')), 24), ''), '我');
  insert into warmth_identities(account_id, identity_type, is_primary, is_origin, handle, nickname, sort, last_active_at)
    values (p_acct, 'main', true, not exists (select 1 from warmth_identities where account_id = p_acct and is_origin),
            warmth_idn__auto_handle(), v_nick, 0, now())
    returning identity_id into v_id;
  perform warmth_idn__log(p_acct, v_id, 'create_primary', jsonb_build_object('auto', true));
end $$;

-- 清除（個資欄位清空、handle 釋出；這一列留著當墓碑，讓各裝置知道要清掉本機資料）
create or replace function public.warmth_idn__wipe(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update warmth_identities set
    status = 'purged', purged_at = now(),
    handle = null, nickname = null, avatar = null, cover = null, bio = null,
    profile = '{}'::jsonb, settings = '{}'::jsonb, privacy = '{}'::jsonb,
    pin_hash = null, folder = null, delete_reason = null, pinned = false
  where identity_id = p_id;
$$;

-- 清掉到期的（p_acct＝只清這個帳號；null＝全部）。skip locked：正在被復原的那一列不等、留給下一次
create or replace function public.warmth_idn__purge_expired(p_acct uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  for r in
    select identity_id, account_id from warmth_identities
    where status = 'deleted' and purge_at <= now() and (p_acct is null or account_id = p_acct)
    order by purge_at limit 1000
    for update skip locked
  loop
    perform warmth_idn__wipe(r.identity_id);
    perform warmth_idn__log(r.account_id, r.identity_id, 'purge_auto', '{}'::jsonb);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ===================== 給網頁叫的函式 =====================

-- 身分清單；帳號還沒有身分就自動建立主身分。順便清掉這個帳號已經到期的刪除身分。
create or replace function public.warmth_idn_list(p_nick text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); p warmth_identity_prefs;
begin
  if not exists (select 1 from warmth_identities where account_id = v_acct and is_primary) then
    perform warmth_idn__lock(v_acct);
    perform warmth_idn__ensure_primary(v_acct, p_nick);
  end if;
  perform warmth_idn__purge_expired(v_acct);
  select * into p from warmth_identity_prefs where account_id = v_acct;
  return jsonb_build_object(
    'identities', coalesce((select jsonb_agg(warmth_idn__j(i) order by i.is_primary desc, i.pinned desc, i.sort, i.created_at)
                            from warmth_identities i where i.account_id = v_acct and i.status <> 'purged'), '[]'::jsonb),
    'purged', coalesce((select jsonb_agg(i.identity_id order by i.purged_at desc) from warmth_identities i
                        where i.account_id = v_acct and i.status = 'purged' and i.purged_at > now() - interval '60 days'), '[]'::jsonb),
    'prefs', coalesce(p.prefs, '{}'::jsonb),
    'default_identity', p.default_identity,
    'previous_identity', p.previous_identity,
    'active_identity', p.active_identity,
    'max', warmth_idn__cfg_int('idn_max', 20),
    'restore_days', warmth_idn__cfg_int('idn_restore_days', 30)
  );
end $$;

-- 專屬 ID 能不能用（格式不對也回 false）
create or replace function public.warmth_idn_handle_free(p_handle text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); v text := lower(btrim(coalesce(p_handle, '')));
begin
  if v !~ '^[a-z0-9_]{3,20}$' then return false; end if;
  return not warmth_idn__handle_taken(v, null);
end $$;

-- 建立身分。p_req＝冪等鍵：同一個 p_req 再送一次，回傳第一次建立的那個，不會多一個。
-- p_clone_from：沒給的欄位（暱稱、頭像、封面、簡介、個人設定、偏好設定、類型）從那個身分複製；PIN 與隱私不複製。
create or replace function public.warmth_idn_create(
  p_req text, p_type text, p_handle text default null, p_nickname text default null,
  p_avatar text default null, p_cover text default null, p_bio text default null,
  p_profile jsonb default null, p_privacy jsonb default null, p_settings jsonb default null,
  p_clone_from uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_acct uuid := warmth_idn__uid();
  r warmth_identities; src warmth_identities;
  v_req text := nullif(btrim(coalesce(p_req, '')), '');
  v_type text; v_handle text; v_priv jsonb; v_sort integer;
begin
  if v_req is not null and char_length(v_req) > 100 then raise exception 'IDN_BAD: p_req 太長'; end if;
  perform warmth_idn__lock(v_acct);
  if v_req is not null then
    select * into r from warmth_identities where account_id = v_acct and req_id = v_req;
    if r.identity_id is not null then return warmth_idn__j(r); end if;
  end if;
  perform warmth_idn__ensure_primary(v_acct, null);

  if p_clone_from is not null then src := warmth_idn__get(v_acct, p_clone_from, false); end if;

  if warmth_idn__count(v_acct) >= warmth_idn__cfg_int('idn_max', 20) then
    raise exception 'IDN_LIMIT: 身分數量已達上限（% 個）', warmth_idn__cfg_int('idn_max', 20);
  end if;

  v_type := coalesce(nullif(btrim(coalesce(p_type, '')), ''), case when src.identity_type <> 'main' then src.identity_type end, 'daily');
  if v_type not in ('daily','oc','dream','creator','anon','story','standalone') then
    raise exception 'IDN_BAD: 身分類型不正確（main 只給主身分）';
  end if;

  if nullif(btrim(coalesce(p_handle, '')), '') is null then
    v_handle := warmth_idn__auto_handle();
  else
    v_handle := warmth_idn__handle(p_handle);
    if warmth_idn__handle_taken(v_handle, null) then raise exception 'IDN_HANDLE_TAKEN: 這個專屬 ID 已經有人用了'; end if;
  end if;

  v_priv := warmth_idn__privacy(p_privacy);
  if (v_priv->>'lock')::boolean then raise exception 'IDN_PIN: 請先設定 PIN 再開啟私人鎖'; end if;
  perform warmth_idn__media(coalesce(p_avatar, src.avatar), coalesce(p_cover, src.cover), coalesce(p_bio, src.bio));
  select coalesce(max(sort), 0) + 1 into v_sort from warmth_identities where account_id = v_acct and status <> 'purged';

  begin
    insert into warmth_identities(account_id, identity_type, handle, nickname, avatar, cover, bio, profile, privacy, settings, sort, req_id)
    values (v_acct, v_type, v_handle,
            warmth_idn__nick(coalesce(p_nickname, src.nickname)),
            nullif(coalesce(p_avatar, src.avatar), ''), nullif(coalesce(p_cover, src.cover), ''), nullif(coalesce(p_bio, src.bio), ''),
            warmth_idn__obj(coalesce(p_profile, src.profile), 'profile', 65536),
            v_priv,
            warmth_idn__obj(coalesce(p_settings, src.settings), 'settings', 32768),
            v_sort, v_req)
    returning * into r;
  exception when unique_violation then
    raise exception 'IDN_HANDLE_TAKEN: 這個專屬 ID 已經有人用了';
  end;
  perform warmth_idn__log(v_acct, r.identity_id, 'create',
    jsonb_strip_nulls(jsonb_build_object('type', v_type, 'handle', v_handle, 'clone_from', p_clone_from)));
  return warmth_idn__j(r);
end $$;

-- 修改身分（只收下列欄位；profile／privacy／settings 淺層合併）
create or replace function public.warmth_idn_update(p_id uuid, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_acct uuid := warmth_idn__uid(); r warmth_identities; k text; v jsonb;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'IDN_BAD: p_patch 必須是物件'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('handle','nickname','avatar','cover','bio','profile','privacy','settings','pinned','folder','identity_type') then
      raise exception 'IDN_BAD: 不能修改 %', k;
    end if;
  end loop;
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status not in ('active','suspended','archived') then raise exception 'IDN_STATUS: 已刪除的身分要先復原才能修改'; end if;

  if p_patch ? 'handle' then
    r.handle := warmth_idn__handle(p_patch->>'handle');
    if warmth_idn__handle_taken(r.handle, r.identity_id) then raise exception 'IDN_HANDLE_TAKEN: 這個專屬 ID 已經有人用了'; end if;
  end if;
  if p_patch ? 'nickname' then r.nickname := warmth_idn__nick(p_patch->>'nickname'); end if;
  if p_patch ? 'avatar' then r.avatar := nullif(p_patch->>'avatar', ''); end if;
  if p_patch ? 'cover'  then r.cover  := nullif(p_patch->>'cover', ''); end if;
  if p_patch ? 'bio'    then r.bio    := nullif(p_patch->>'bio', ''); end if;
  perform warmth_idn__media(r.avatar, r.cover, r.bio);
  if p_patch ? 'profile' then
    r.profile := warmth_idn__obj(warmth_idn__merge(r.profile, warmth_idn__obj(p_patch->'profile', 'profile', 65536)), 'profile', 65536);
  end if;
  if p_patch ? 'settings' then
    r.settings := warmth_idn__obj(warmth_idn__merge(r.settings, warmth_idn__obj(p_patch->'settings', 'settings', 32768)), 'settings', 32768);
  end if;
  if p_patch ? 'privacy' then
    r.privacy := warmth_idn__privacy(warmth_idn__merge(r.privacy, warmth_idn__obj(p_patch->'privacy', 'privacy', 4096)));
    if (r.privacy->>'lock')::boolean and r.pin_hash is null then raise exception 'IDN_PIN: 請先設定 PIN 再開啟私人鎖'; end if;
  end if;
  if p_patch ? 'pinned' then
    if jsonb_typeof(p_patch->'pinned') <> 'boolean' then raise exception 'IDN_BAD: pinned 必須是 true／false'; end if;
    r.pinned := (p_patch->>'pinned')::boolean;
  end if;
  if p_patch ? 'folder' then
    v := p_patch->'folder';
    if jsonb_typeof(v) = 'null' or btrim(v #>> '{}') = '' then r.folder := null;
    elsif jsonb_typeof(v) <> 'string' or char_length(btrim(v #>> '{}')) > 40 then raise exception 'IDN_BAD: 資料夾名稱最多 40 字';
    else r.folder := btrim(v #>> '{}');
    end if;
  end if;
  if p_patch ? 'identity_type' then
    k := p_patch->>'identity_type';
    if r.is_primary and k is distinct from 'main' then raise exception 'IDN_PRIMARY: 主身分的類型不能改'; end if;
    if not r.is_primary and (k is null or k not in ('daily','oc','dream','creator','anon','story','standalone')) then
      raise exception 'IDN_BAD: 身分類型不正確（main 只給主身分）';
    end if;
    r.identity_type := k;
  end if;

  begin
    update warmth_identities set
      handle = r.handle, nickname = r.nickname, avatar = r.avatar, cover = r.cover, bio = r.bio,
      profile = r.profile, privacy = r.privacy, settings = r.settings, pinned = r.pinned, folder = r.folder,
      identity_type = r.identity_type
    where identity_id = r.identity_id
    returning * into r;
  exception when unique_violation then
    raise exception 'IDN_HANDLE_TAKEN: 這個專屬 ID 已經有人用了';
  end;
  perform warmth_idn__log(v_acct, r.identity_id, 'update',
    jsonb_build_object('keys', (select jsonb_agg(x order by x) from jsonb_object_keys(p_patch) x)));
  return warmth_idn__j(r);
end $$;

-- 設定／取消 PIN（4–8 位數字；null＝取消）。設定時同時打開私人鎖，取消時關掉。
create or replace function public.warmth_idn_set_pin(p_id uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities;
begin
  if p_pin is not null and p_pin !~ '^[0-9]{4,8}$' then raise exception 'IDN_BAD: PIN 要 4–8 位數字'; end if;
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status not in ('active','suspended','archived') then raise exception 'IDN_STATUS: 已刪除的身分不能設定 PIN'; end if;
  update warmth_identities set
    pin_hash = case when p_pin is null then null else extensions.crypt(p_pin, extensions.gen_salt('bf', 8)) end,
    privacy  = privacy || jsonb_build_object('lock', p_pin is not null)
  where identity_id = r.identity_id
  returning * into r;
  perform warmth_idn__log(v_acct, r.identity_id, 'set_pin', jsonb_build_object('set', p_pin is not null));
  return warmth_idn__j(r);
end $$;

-- 切換身分（只能切到 active／suspended；有私人鎖要驗 PIN）。
-- PIN 錯誤時「不 raise」：設 HTTP 400、回傳錯誤形狀的 JSON，讓失敗紀錄跟著交易提交（見檔頭說明）。
create or replace function public.warmth_idn_switch(p_id uuid, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_acct uuid := warmth_idn__uid(); r warmth_identities; p warmth_identity_prefs;
  v_since bigint; v_fail integer; v_prev uuid;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status not in ('active','suspended') then raise exception 'IDN_STATUS: 這個身分目前不能切換（%）', r.status; end if;

  if coalesce((r.privacy->>'lock')::boolean, false) then
    select coalesce(max(id), 0) into v_since from warmth_identity_audit
      where identity_id = r.identity_id and action in ('pin_ok', 'set_pin');
    select count(*) into v_fail from warmth_identity_audit
      where identity_id = r.identity_id and action = 'pin_fail' and id > v_since and at > now() - interval '15 minutes';
    if v_fail >= 5 then raise exception 'IDN_PIN_LOCKED: PIN 錯誤太多次，請 15 分鐘後再試'; end if;
    if r.pin_hash is null or p_pin is null or extensions.crypt(p_pin, r.pin_hash) <> r.pin_hash then
      perform warmth_idn__log(v_acct, r.identity_id, 'pin_fail', '{}'::jsonb);
      perform set_config('response.status', '400', true);
      if v_fail + 1 >= 5 then
        return jsonb_build_object('code', 'P0001', 'details', null, 'hint', null,
          'message', 'IDN_PIN_LOCKED: PIN 錯誤太多次，請 15 分鐘後再試');
      end if;
      return jsonb_build_object('code', 'P0001', 'details', null, 'hint', jsonb_build_object('left', 5 - (v_fail + 1)),
        'message', format('IDN_PIN: PIN 不正確（還可以再試 %s 次）', 5 - (v_fail + 1)));
    end if;
    perform warmth_idn__log(v_acct, r.identity_id, 'pin_ok', '{}'::jsonb);
  end if;

  select * into p from warmth_identity_prefs where account_id = v_acct;
  v_prev := coalesce(p.active_identity, (select identity_id from warmth_identities where account_id = v_acct and is_primary));
  update warmth_identity_prefs set
    previous_identity = case when v_prev is distinct from r.identity_id then v_prev else previous_identity end,
    active_identity = r.identity_id
  where account_id = v_acct;
  update warmth_identities set last_active_at = now() where identity_id = r.identity_id returning * into r;
  perform warmth_idn__log(v_acct, r.identity_id, 'switch', jsonb_build_object('from', v_prev));
  return warmth_idn__j(r);
end $$;

-- 排序：p_ids 的順序就是新的順序
create or replace function public.warmth_idn_reorder(p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); n integer;
begin
  if p_ids is null or cardinality(p_ids) = 0 then return jsonb_build_object('ok', true, 'n', 0); end if;
  if cardinality(p_ids) > 200 then raise exception 'IDN_BAD: 太多了'; end if;
  perform warmth_idn__lock(v_acct);
  if exists (select 1 from unnest(p_ids) x(id)
             where not exists (select 1 from warmth_identities i where i.identity_id = x.id and i.account_id = v_acct and i.status <> 'purged')) then
    raise exception 'IDN_NOT_FOUND: 找不到這個身分';
  end if;
  update warmth_identities i set sort = o.ord
    from (select id, min(ord)::integer as ord from unnest(p_ids) with ordinality x(id, ord) group by id) o
    where i.identity_id = o.id and i.account_id = v_acct and i.sort is distinct from o.ord;
  get diagnostics n = row_count;
  perform warmth_idn__log(v_acct, null, 'reorder', jsonb_build_object('n', cardinality(p_ids)));
  return jsonb_build_object('ok', true, 'n', n);
end $$;

-- 封存（主身分不行；封存後從預設／上一個身分拿掉）
create or replace function public.warmth_idn_archive(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status not in ('active','suspended') then raise exception 'IDN_STATUS: 只有使用中或暫停的身分可以封存'; end if;
  if warmth_idn__live_others(v_acct, r.identity_id) = 0 then raise exception 'IDN_LAST: 至少要留一個可以使用的身分'; end if;
  if r.is_primary then raise exception 'IDN_PRIMARY: 主身分不能封存，請先轉移主身分'; end if;
  update warmth_identities set status = 'archived', archived_at = now() where identity_id = r.identity_id returning * into r;
  perform warmth_idn__unpref(v_acct, r.identity_id);
  perform warmth_idn__log(v_acct, r.identity_id, 'archive', '{}'::jsonb);
  return warmth_idn__j(r);
end $$;

-- 取消封存（封存本來就算在上限裡，不用再檢查上限）
create or replace function public.warmth_idn_unarchive(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status <> 'archived' then raise exception 'IDN_STATUS: 這個身分沒有封存'; end if;
  update warmth_identities set status = 'active', archived_at = null where identity_id = r.identity_id returning * into r;
  perform warmth_idn__log(v_acct, r.identity_id, 'unarchive', '{}'::jsonb);
  return warmth_idn__j(r);
end $$;

-- 暫停（仍然可以切換進去；主身分也可以暫停）
create or replace function public.warmth_idn_suspend(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status <> 'active' then raise exception 'IDN_STATUS: 只有使用中的身分可以暫停'; end if;
  update warmth_identities set status = 'suspended', suspended_at = now() where identity_id = r.identity_id returning * into r;
  perform warmth_idn__log(v_acct, r.identity_id, 'suspend', '{}'::jsonb);
  return warmth_idn__j(r);
end $$;

-- 恢復暫停
create or replace function public.warmth_idn_resume(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status <> 'suspended' then raise exception 'IDN_STATUS: 這個身分沒有暫停'; end if;
  update warmth_identities set status = 'active', suspended_at = null where identity_id = r.identity_id returning * into r;
  perform warmth_idn__log(v_acct, r.identity_id, 'resume', '{}'::jsonb);
  return warmth_idn__j(r);
end $$;

-- 主身分轉移：新的必須是 active，變成 identity_type 'main'；舊主身分變成一般身分（'daily'）。
create or replace function public.warmth_idn_set_primary(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities; v_old uuid; v_from_type text;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.is_primary then return warmth_idn__j(r); end if;
  if r.status <> 'active' then raise exception 'IDN_STATUS: 只有使用中的身分可以成為主身分'; end if;
  v_from_type := r.identity_type;
  select identity_id into v_old from warmth_identities where account_id = v_acct and is_primary for update;
  if v_old is not null then
    update warmth_identities set is_primary = false, identity_type = 'daily' where identity_id = v_old;
  end if;
  update warmth_identities set is_primary = true, identity_type = 'main' where identity_id = r.identity_id returning * into r;
  perform warmth_idn__log(v_acct, r.identity_id, 'set_primary', jsonb_build_object('old_primary', v_old, 'from_type', v_from_type));
  return warmth_idn__j(r);
end $$;

-- 預設登入身分（null＝取消）
create or replace function public.warmth_idn_set_default(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities;
begin
  perform warmth_idn__lock(v_acct);
  if p_id is not null then
    r := warmth_idn__get(v_acct, p_id, true);
    if r.status not in ('active','suspended') then raise exception 'IDN_STATUS: 只有可以使用的身分能設為預設'; end if;
  end if;
  update warmth_identity_prefs set default_identity = p_id where account_id = v_acct;
  perform warmth_idn__log(v_acct, p_id, 'set_default', '{}'::jsonb);
  return jsonb_build_object('default_identity', p_id);
end $$;

-- 刪除（可復原 idn_restore_days 天）：p_confirm 要等於暱稱
create or replace function public.warmth_idn_delete(p_id uuid, p_confirm text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities; v_days integer; v_from text;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status not in ('active','suspended','archived') then raise exception 'IDN_STATUS: 這個身分已經刪除了'; end if;
  v_from := r.status;
  if warmth_idn__live_others(v_acct, r.identity_id) = 0 then raise exception 'IDN_LAST: 至少要留一個可以使用的身分'; end if;
  if r.is_primary then raise exception 'IDN_PRIMARY: 主身分不能刪除，請先轉移主身分'; end if;
  if btrim(coalesce(p_confirm, '')) <> r.nickname then raise exception 'IDN_CONFIRM: 請輸入這個身分的暱稱來確認'; end if;
  v_days := greatest(1, warmth_idn__cfg_int('idn_restore_days', 30));
  update warmth_identities set
    status = 'deleted', deleted_at = now(), purge_at = now() + make_interval(days => v_days),
    delete_reason = nullif(left(btrim(coalesce(p_reason, '')), 500), '')
  where identity_id = r.identity_id
  returning * into r;
  perform warmth_idn__unpref(v_acct, r.identity_id);
  perform warmth_idn__log(v_acct, r.identity_id, 'delete', jsonb_build_object('purge_at', r.purge_at, 'from_status', v_from));
  return jsonb_build_object('identity_id', r.identity_id, 'purge_at', r.purge_at);
end $$;

-- 復原（同一個 identity_id；鎖住這一列，跟清除不會同時發生）
create or replace function public.warmth_idn_restore(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status <> 'deleted' then raise exception 'IDN_STATUS: 這個身分沒有被刪除'; end if;
  if r.purge_at is null or r.purge_at <= now() then raise exception 'IDN_EXPIRED: 已經超過可以復原的期限'; end if;
  if warmth_idn__handle_taken(r.handle, r.identity_id) then raise exception 'IDN_HANDLE_TAKEN: 這個專屬 ID 已經有人用了，請先改一個'; end if;
  if warmth_idn__count(v_acct) >= warmth_idn__cfg_int('idn_max', 20) then
    raise exception 'IDN_LIMIT: 身分數量已達上限（% 個）', warmth_idn__cfg_int('idn_max', 20);
  end if;
  update warmth_identities set status = 'active', deleted_at = null, purge_at = null, delete_reason = null
    where identity_id = r.identity_id returning * into r;
  perform warmth_idn__log(v_acct, r.identity_id, 'restore', '{}'::jsonb);
  return warmth_idn__j(r);
end $$;

-- 提前永久刪除（只能對已刪除的；p_confirm 要等於暱稱）
create or replace function public.warmth_idn_purge(p_id uuid, p_confirm text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status <> 'deleted' then raise exception 'IDN_STATUS: 只能永久刪除已經刪除的身分'; end if;
  if btrim(coalesce(p_confirm, '')) <> r.nickname then raise exception 'IDN_CONFIRM: 請輸入這個身分的暱稱來確認'; end if;
  perform warmth_idn__wipe(r.identity_id);
  perform warmth_idn__log(v_acct, r.identity_id, 'purge', '{}'::jsonb);
  return jsonb_build_object('identity_id', r.identity_id, 'purged', true);
end $$;

-- 帳號層級的身分偏好（整份取代）
create or replace function public.warmth_idn_prefs_set(p_prefs jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); v jsonb := warmth_idn__obj(p_prefs, 'prefs', 16384);
begin
  perform warmth_idn__lock(v_acct);
  update warmth_identity_prefs set prefs = v where account_id = v_acct;
  perform warmth_idn__log(v_acct, null, 'prefs_set', jsonb_build_object('keys', (select jsonb_agg(x order by x) from jsonb_object_keys(v) x)));
  return v;
end $$;

-- 操作紀錄（p_id＝只看這個身分，包括已清除的；null＝整個帳號）
create or replace function public.warmth_idn_audit(p_id uuid default null, p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid();
begin
  if p_id is not null and not exists (select 1 from warmth_identities where identity_id = p_id and account_id = v_acct) then
    raise exception 'IDN_NOT_FOUND: 找不到這個身分';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'identity_id', a.identity_id, 'action', a.action, 'detail', a.detail, 'at', a.at) order by a.id desc)
    from (select * from warmth_identity_audit
          where account_id = v_acct and (p_id is null or identity_id = p_id)
          order by id desc limit greatest(1, least(coalesce(p_limit, 50), 200))) a
  ), '[]'::jsonb);
end $$;

-- 排程：清除所有到期的刪除身分；順便清掉一年前的操作紀錄。只給 service_role／cron。
create or replace function public.warmth_idn_purge_due() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  n := warmth_idn__purge_expired(null);
  delete from warmth_identity_audit where at < now() - interval '365 days';
  return n;
end $$;

-- ===================== 權限 =====================
-- Supabase 預設會把新函式的 execute 給 anon／authenticated／service_role，這裡全部收回再只給該給的。
do $$
declare f text;
begin
  -- 內部小工具：誰都不給（SECURITY DEFINER 的 warmth_idn_* 以擁有者身分呼叫它們）
  foreach f in array array[
    'warmth_idn__touch()', 'warmth_idn__uid()', 'warmth_idn__cfg_int(text, integer)', 'warmth_idn__lock(uuid)',
    'warmth_idn__log(uuid, uuid, text, jsonb)', 'warmth_idn__j(public.warmth_identities)',
    'warmth_idn__get(uuid, uuid, boolean)', 'warmth_idn__handle(text)', 'warmth_idn__handle_taken(text, uuid)',
    'warmth_idn__auto_handle()', 'warmth_idn__nick(text)', 'warmth_idn__media(text, text, text)',
    'warmth_idn__obj(jsonb, text, integer)', 'warmth_idn__merge(jsonb, jsonb)', 'warmth_idn__privacy(jsonb)',
    'warmth_idn__unpref(uuid, uuid)', 'warmth_idn__live_others(uuid, uuid)', 'warmth_idn__count(uuid)',
    'warmth_idn__ensure_primary(uuid, text)', 'warmth_idn__wipe(uuid)', 'warmth_idn__purge_expired(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated, service_role', f);
  end loop;
  -- 給登入的使用者
  foreach f in array array[
    'warmth_idn_list(text)', 'warmth_idn_handle_free(text)',
    'warmth_idn_create(text, text, text, text, text, text, text, jsonb, jsonb, jsonb, uuid)',
    'warmth_idn_update(uuid, jsonb)', 'warmth_idn_set_pin(uuid, text)', 'warmth_idn_switch(uuid, text)',
    'warmth_idn_reorder(uuid[])', 'warmth_idn_archive(uuid)', 'warmth_idn_unarchive(uuid)',
    'warmth_idn_suspend(uuid)', 'warmth_idn_resume(uuid)', 'warmth_idn_set_primary(uuid)', 'warmth_idn_set_default(uuid)',
    'warmth_idn_delete(uuid, text, text)', 'warmth_idn_restore(uuid)', 'warmth_idn_purge(uuid, text)',
    'warmth_idn_prefs_set(jsonb)', 'warmth_idn_audit(uuid, integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- 排程用
  revoke all on function public.warmth_idn_purge_due() from public, anon, authenticated;
  grant execute on function public.warmth_idn_purge_due() to service_role;
end $$;

-- ===================== 排程：每天清除到期的刪除身分 =====================
-- 資料庫有 pg_cron 才排（push.sql 會裝 pg_cron；之後再跑一次這份就會排上）；沒有就略過，不會失敗。
-- 直接在資料庫裡跑 SQL，不經過 Edge Function，所以不需要 warmth_cron_ok 的排程密語。
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.unschedule(jobid) from cron.job where jobname = 'warmth-idn-purge'$q$;
    execute $q$select cron.schedule('warmth-idn-purge', '23 4 * * *', 'select public.warmth_idn_purge_due()')$q$;
  end if;
end $$;

-- 餘溫 WARMTH：捷徑收件匣（Edge Function「inbox」）用的資料表與清理排程
--
-- 在 Supabase 後台 → SQL Editor → New query，把這整份貼上、按 Run。
-- 可以重複執行：已經有的資料表不會重建、資料不會清掉；排程會換成這一版。
-- 「放下手機」的推播要用 push.sql 建的 warmth_push_queue：要那個功能的話，push.sql 要先（或之後）執行一次。
--
-- 這裡只存：每台裝置的權杖「雜湊」（不是權杖本身）、捷徑送來還沒交給 TA 的東西（最多 72 小時）、「放下手機」的提醒設定。
-- 不存對話、不存模型金鑰。資料表全部開 RLS 而且不給任何 policy：網頁（anon／登入的使用者）讀寫不到，只有函式用服務金鑰能碰。

create extension if not exists pg_cron;

-- 每台裝置一把權杖（只存 SHA-256；明文只在她的捷徑裡）
create table if not exists public.warmth_inbox_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'iPhone' check (char_length(label) <= 40),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists warmth_inbox_devices_user on public.warmth_inbox_devices (user_id);

-- 捷徑送來、還沒交給 TA 的東西（頁面拉下去交給 TA 之後就刪；沒拉的 72 小時後刪）
create table if not exists public.warmth_inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid references public.warmth_inbox_devices(id) on delete set null,
  kind text not null check (kind in ('image', 'url', 'text', 'message', 'event')),
  text text check (char_length(text) <= 4000),
  url text check (char_length(url) <= 2000),
  app text check (char_length(app) <= 32),
  sender text check (char_length(sender) <= 60),
  event text check (char_length(event) <= 32),
  source text check (char_length(source) <= 24),
  to_name text check (char_length(to_name) <= 40),
  mime text check (mime in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  image_b64 text check (char_length(image_b64) <= 2100000),   -- 1.5 MB 的圖用 base64 存
  bytes int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '72 hours',
  fetched_at timestamptz
);
create index if not exists warmth_inbox_items_user on public.warmth_inbox_items (user_id, created_at);
create index if not exists warmth_inbox_items_exp on public.warmth_inbox_items (expires_at);

-- 「放下手機」：哪個 App 用多久提醒、誰來提醒、提醒的話；state 記「什麼時候打開的」
create table if not exists public.warmth_inbox_nudge (
  user_id uuid primary key references auth.users(id) on delete cascade,
  rules jsonb not null default '[]'::jsonb,
  preview boolean not null default false,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.warmth_inbox_devices enable row level security;
alter table public.warmth_inbox_items enable row level security;
alter table public.warmth_inbox_nudge enable row level security;
revoke all on public.warmth_inbox_devices, public.warmth_inbox_items, public.warmth_inbox_nudge from anon, authenticated;

-- 全部帳號還沒拉的圖加起來多大（函式用它擋「有人灌爆資料庫」；只有服務金鑰叫得動）
create or replace function public.warmth_inbox_bytes() returns bigint
  language sql stable security definer set search_path = public
  as $fn$ select coalesce(sum(bytes), 0)::bigint from public.warmth_inbox_items $fn$;
revoke all on function public.warmth_inbox_bytes() from public, anon, authenticated;
grant execute on function public.warmth_inbox_bytes() to service_role;
create index if not exists warmth_inbox_items_dev on public.warmth_inbox_items (device_id, created_at);

-- 每小時清掉過期的（72 小時沒被拉走的）
select cron.unschedule(jobid) from cron.job where jobname = 'warmth-inbox-clean';
select cron.schedule('warmth-inbox-clean', '23 * * * *', $cron$
  delete from public.warmth_inbox_items where expires_at < now()
$cron$);

-- 餘溫 WARMTH：推播（Edge Function「push」）用的資料表與每分鐘的排程
--
-- 正式站使用「餘溫推送通知」工作流程的 install。手動部署時在 Supabase SQL Editor 執行整份。
-- 可以重複執行：已經有的資料表不會重建、資料不會清掉；排程會換成這一版。
-- 要在「部署 push 函式」之後或之前跑都可以（函式找不到資料表時會說「請先執行 push.sql」）。
--
-- 這裡只存：哪台裝置要收通知（推播服務給的網址與公開金鑰）、什麼時候要跳哪一則（標題＋「沈硯傳了一則訊息」這種固定的話）。
-- 不存對話內容、不存模型金鑰。資料表全部開 RLS 而且不給任何 policy：網頁（anon／登入的使用者）讀寫不到，只有函式用服務金鑰能碰。

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 哪台裝置收通知
create table if not exists public.warmth_push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  ua text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  fail_count int not null default 0,
  unique (user_id, device_id)
);
-- 是哪一次登入開的：在「登入裝置」登出那一台時，才知道要停哪一個（好友系統的 20270505 會用）
alter table public.warmth_push_subs add column if not exists session_id uuid;

-- 什麼時候跳哪一則（頁面開著時排上來；收件匣的「放下手機」提醒也寫在這裡，device_id 留空＝這個帳號的每台裝置）
create table if not exists public.warmth_push_queue (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text,
  kind text not null check (kind in ('message', 'call', 'reminder', 'nudge')),
  title text not null check (char_length(title) <= 60),
  body text not null check (char_length(body) <= 120),
  url text,
  tag text,
  due_at timestamptz not null,
  sent_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists warmth_push_due on public.warmth_push_queue (due_at) where sent_at is null and cancelled_at is null;
create index if not exists warmth_push_queue_user on public.warmth_push_queue (user_id, device_id);

-- 小設定：VAPID 金鑰（函式第一次啟動時自己產生，私鑰只在這裡）
create table if not exists public.warmth_kv (
  k text primary key,
  v jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.warmth_push_subs enable row level security;
alter table public.warmth_push_queue enable row level security;
alter table public.warmth_kv enable row level security;
revoke all on public.warmth_push_subs, public.warmth_push_queue, public.warmth_kv from public, anon, authenticated;
grant select, insert, update, delete on public.warmth_push_subs, public.warmth_push_queue to service_role;
grant select, insert on public.warmth_kv to service_role;

-- 排程密語：在資料庫裡產生、存在 Vault，不寫進倉庫，也不用妳拷貝
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'warmth_cron_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'warmth_cron_secret', '餘溫推播排程用的內部密語');
  end if;
end
$$;

-- 函式用來比對排程密語（只有服務金鑰叫得動）
create or replace function public.warmth_cron_ok(s text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'warmth_cron_secret' and decrypted_secret = s);
$$;
revoke all on function public.warmth_cron_ok(text) from public, anon, authenticated;
grant execute on function public.warmth_cron_ok(text) to service_role;

-- 每分鐘叫一次 push/tick：把到點的送出去
select cron.unschedule(jobid) from cron.job where jobname in ('warmth-push-tick', 'warmth-push-clean');
select cron.schedule('warmth-push-tick', '* * * * *', $cron$
  -- 只留最近一次請求的編號，讓部署檢查能確認實際 HTTP 回應。更新這一列不會改動 VAPID 金鑰。
  insert into public.warmth_kv (k, v, updated_at)
  select 'push_tick', to_jsonb(net.http_post(
    url := 'https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/push/tick',
    headers := jsonb_build_object('content-type', 'application/json', 'x-warmth-cron',
      (select decrypted_secret from vault.decrypted_secrets where name = 'warmth_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000)), now()
  on conflict (k) do update set v = excluded.v, updated_at = excluded.updated_at
$cron$);
-- 每小時清掉七天前的排程紀錄
select cron.schedule('warmth-push-clean', '17 * * * *', $cron$
  delete from public.warmth_push_queue where coalesce(sent_at, cancelled_at, due_at) < now() - interval '7 days'
$cron$);

notify pgrst, 'reload schema';

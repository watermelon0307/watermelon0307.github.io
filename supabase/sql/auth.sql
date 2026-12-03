-- 餘溫 WARMTH：手機號／微信／QQ 登入（Edge Function「auth」）用的資料表
--
-- 在 Supabase 後台 → SQL Editor → New query，把這整份貼上、按 Run。
-- 可以重複執行：已經有的資料表不會重建、資料不會清掉；函式會換成這一版。
--
-- 這裡存：哪個手機號／微信／QQ 對到哪個餘溫帳號、還沒用掉的簡訊驗證碼（只存雜湊）、發了幾則簡訊（防濫發）、
--         掃碼／跳轉登入進行到哪一步（十分鐘就過期）。不存密碼，也不存微信／QQ 給的 access token。
-- 資料表全部開 RLS 而且不給任何 policy：網頁（anon／登入的使用者）讀寫不到，只有函式用服務金鑰能碰。

-- 哪個登入方式對到哪個帳號。subject：手機是 E.164（+8613800000000）；微信／QQ 是 u:<unionid> 或 o:<appid>:<openid>
create table if not exists public.warmth_auth_identities (
  provider text not null check (provider in ('phone', 'wechat', 'qq')),
  subject text not null check (char_length(subject) between 3 and 200),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text,                               -- 給人看的：+86 138****0000、微信暱稱
  avatar text,
  created_at timestamptz not null default now(),
  last_login_at timestamptz,
  primary key (provider, subject)
);
create index if not exists warmth_auth_identities_user on public.warmth_auth_identities (user_id);

-- 還沒用掉的簡訊驗證碼：一個手機號同時只有一組；只存雜湊；錯 5 次作廢
create table if not exists public.warmth_auth_otp (
  phone text primary key,
  code_hash text not null,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- 發簡訊的紀錄（只用來算頻率；保留 7 天）
create table if not exists public.warmth_auth_sms_log (
  id bigint generated always as identity primary key,
  phone text not null,
  ip text,
  created_at timestamptz not null default now()
);
create index if not exists warmth_auth_sms_log_phone on public.warmth_auth_sms_log (phone, created_at desc);
create index if not exists warmth_auth_sms_log_ip on public.warmth_auth_sms_log (ip, created_at desc);
create index if not exists warmth_auth_sms_log_at on public.warmth_auth_sms_log (created_at desc);

-- 掃碼／跳轉登入的進度。ticket 只有發起登入的那個瀏覽器知道（這裡只存雜湊）；scan_id 寫在 QR Code 裡，可以公開。
create table if not exists public.warmth_auth_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_hash text not null unique,
  scan_id text not null unique,
  same_hash text not null,                  -- 「同一台裝置」憑證的雜湊：帶著它才走免確認的跳轉流程
  state_hash text unique,                   -- 給微信／QQ 的 state（雜湊）
  grant_hash text,                          -- 同一台裝置：回到網站時帶回來的一次性憑證（雜湊）
  confirm_hash text,                        -- 另一台裝置掃碼：手機上「確認登入」用的一次性憑證（雜湊）
  provider text not null check (provider in ('wechat', 'qq')),
  via text,                                 -- 微信：web（開放平台網站應用）或 mp（服務號，在微信裡打開）
  mode text check (mode in ('same', 'cross')),
  status text not null default 'pending' check (status in ('pending', 'scanned', 'confirm', 'success', 'consumed', 'denied')),
  return_to text not null,
  link_user uuid references auth.users(id) on delete cascade,   -- 已登入的人要「綁定」而不是登入
  user_id uuid references auth.users(id) on delete cascade,
  is_new boolean not null default false,
  nick text,
  device text,                              -- 發起登入的裝置（Windows · Chrome），給手機上的確認畫面看
  ip text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists warmth_auth_tickets_exp on public.warmth_auth_tickets (expires_at);

alter table public.warmth_auth_identities enable row level security;
alter table public.warmth_auth_otp enable row level security;
alter table public.warmth_auth_sms_log enable row level security;
alter table public.warmth_auth_tickets enable row level security;

-- 發一組驗證碼：檢查頻率和「寫進去」是同一個交易，同時送很多請求也繞不過去。
-- 回傳 'ok'，或 'cooldown:<秒>'、'phone_hour'、'phone_day'、'ip_hour'、'ip_day'、'global_day'
create or replace function public.warmth_auth_otp_issue(
  p_phone text, p_ip text, p_hash text, p_ttl integer,
  p_cooldown integer, p_phone_hour integer, p_phone_day integer, p_ip_hour integer, p_ip_day integer, p_global_day integer)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_last timestamptz;
  v_n integer;
begin
  perform pg_advisory_xact_lock(hashtext('warmth_auth_otp:' || p_phone));
  select max(created_at) into v_last from warmth_auth_sms_log where phone = p_phone;
  if v_last is not null and v_last > now() - make_interval(secs => p_cooldown) then
    return 'cooldown:' || greatest(1, ceil(extract(epoch from (v_last + make_interval(secs => p_cooldown) - now())))::integer);
  end if;
  select count(*) into v_n from warmth_auth_sms_log where phone = p_phone and created_at > now() - interval '1 hour';
  if v_n >= p_phone_hour then return 'phone_hour'; end if;
  select count(*) into v_n from warmth_auth_sms_log where phone = p_phone and created_at > now() - interval '1 day';
  if v_n >= p_phone_day then return 'phone_day'; end if;
  if p_ip is not null and p_ip <> '' then
    select count(*) into v_n from warmth_auth_sms_log where ip = p_ip and created_at > now() - interval '1 hour';
    if v_n >= p_ip_hour then return 'ip_hour'; end if;
    select count(*) into v_n from warmth_auth_sms_log where ip = p_ip and created_at > now() - interval '1 day';
    if v_n >= p_ip_day then return 'ip_day'; end if;
  end if;
  select count(*) into v_n from warmth_auth_sms_log where created_at > now() - interval '1 day';
  if v_n >= p_global_day then return 'global_day'; end if;

  insert into warmth_auth_sms_log (phone, ip) values (p_phone, nullif(p_ip, ''));
  insert into warmth_auth_otp (phone, code_hash, attempts, created_at, expires_at)
    values (p_phone, p_hash, 0, now(), now() + make_interval(secs => p_ttl))
    on conflict (phone) do update set code_hash = excluded.code_hash, attempts = 0, created_at = now(), expires_at = excluded.expires_at;
  -- 順手清掉舊資料
  delete from warmth_auth_sms_log where created_at < now() - interval '7 days';
  delete from warmth_auth_otp where expires_at < now() - interval '1 hour';
  delete from warmth_auth_tickets where expires_at < now() - interval '1 hour';
  return 'ok';
end $$;

-- 對一次驗證碼：對了就刪掉（只能用一次）；錯了累計，滿 5 次作廢。
-- 回傳 'ok'、'bad:<還剩幾次>'、'locked'、'expired'、'none'
create or replace function public.warmth_auth_otp_try(p_phone text, p_hash text, p_max integer)
returns text language plpgsql security definer set search_path = public as $$
declare
  r warmth_auth_otp%rowtype;
begin
  select * into r from warmth_auth_otp where phone = p_phone for update;
  if not found then return 'none'; end if;
  if r.expires_at < now() then delete from warmth_auth_otp where phone = p_phone; return 'expired'; end if;
  if r.attempts >= p_max then delete from warmth_auth_otp where phone = p_phone; return 'locked'; end if;
  if r.code_hash = p_hash then delete from warmth_auth_otp where phone = p_phone; return 'ok'; end if;
  if r.attempts + 1 >= p_max then delete from warmth_auth_otp where phone = p_phone; return 'locked'; end if;
  update warmth_auth_otp set attempts = attempts + 1 where phone = p_phone;
  return 'bad:' || (p_max - r.attempts - 1);
end $$;

revoke all on function public.warmth_auth_otp_issue(text, text, text, integer, integer, integer, integer, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.warmth_auth_otp_try(text, text, integer) from public, anon, authenticated;
grant execute on function public.warmth_auth_otp_issue(text, text, text, integer, integer, integer, integer, integer, integer, integer) to service_role;
grant execute on function public.warmth_auth_otp_try(text, text, integer) to service_role;

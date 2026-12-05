-- 餘溫 WARMTH · 手機簡訊驗證碼的發送紀錄與上限（Edge Function「sms-hook」用）。可以重複執行。
--
-- 簡訊要錢，最常見的濫用是「簡訊轟炸／SMS pumping」：有人拿程式對一堆號碼（常是高費率號碼）一直要驗證碼。
-- 這張表只記「什麼時候、哪個地區、送給哪個號碼的雜湊（SHA-256，不存號碼本身）、成功沒有」，用來算：
--   同一個號碼每小時／每天最多幾則、全站每小時最多幾則（數字在函式的 Secrets 設定）。
-- 紀錄只留 48 小時（每次發送時順手清掉更舊的）。網頁讀不到（RLS 開著、沒有任何 policy；只有 service role 能用）。
-- 刪除帳號時（warmth_account_purge）也會刪掉這個帳號手機號的紀錄。

create table if not exists public.warmth_sms_sends (
  id          bigserial primary key,
  phone_hash  text not null,                      -- sha256('+國碼號碼') 的 hex
  region      text not null default '',           -- 國碼，例如 +886
  provider    text not null default '',           -- aliyun | tencent | twilio
  ok          boolean,                            -- null＝送出中；true／false＝結果
  err         text,                               -- 服務商的錯誤代碼（不含號碼與驗證碼）
  created_at  timestamptz not null default now()
);
create index if not exists warmth_sms_sends_hash_time on public.warmth_sms_sends (phone_hash, created_at desc);
create index if not exists warmth_sms_sends_time on public.warmth_sms_sends (created_at desc);
alter table public.warmth_sms_sends enable row level security;
revoke all on public.warmth_sms_sends from anon, authenticated;
grant select, insert, update, delete on public.warmth_sms_sends to service_role;
grant usage, select on sequence public.warmth_sms_sends_id_seq to service_role;

-- 先數再記一筆（同一個號碼同時來兩個請求也不會超過：用號碼雜湊上鎖）
create or replace function public.warmth_sms_take(p_hash text, p_region text, p_provider text, p_per_hour int, p_per_day int, p_global_hour int)
returns json
language plpgsql security definer set search_path = public as $$
declare h int; dd int; g int; new_id bigint;
begin
  if coalesce(p_hash, '') !~ '^[0-9a-f]{64}$' then return json_build_object('ok', false, 'reason', 'bad_hash'); end if;
  perform pg_advisory_xact_lock(hashtext('warmth_sms:' || p_hash));
  delete from public.warmth_sms_sends where created_at < now() - interval '48 hours';
  select count(*) into h from public.warmth_sms_sends where phone_hash = p_hash and created_at > now() - interval '1 hour' and ok is distinct from false;
  if h >= greatest(1, p_per_hour) then return json_build_object('ok', false, 'reason', 'number_hour'); end if;
  select count(*) into dd from public.warmth_sms_sends where phone_hash = p_hash and created_at > now() - interval '24 hours' and ok is distinct from false;
  if dd >= greatest(1, p_per_day) then return json_build_object('ok', false, 'reason', 'number_day'); end if;
  select count(*) into g from public.warmth_sms_sends where created_at > now() - interval '1 hour' and ok is distinct from false;
  if g >= greatest(1, p_global_hour) then return json_build_object('ok', false, 'reason', 'global_hour'); end if;
  insert into public.warmth_sms_sends (phone_hash, region, provider) values (p_hash, coalesce(p_region, ''), coalesce(p_provider, '')) returning id into new_id;
  return json_build_object('ok', true, 'id', new_id);
end $$;
revoke all on function public.warmth_sms_take(text, text, text, int, int, int) from public, anon, authenticated;
grant execute on function public.warmth_sms_take(text, text, text, int, int, int) to service_role;

notify pgrst, 'reload schema';

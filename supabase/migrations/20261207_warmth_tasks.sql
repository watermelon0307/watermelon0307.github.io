-- 餘溫 WARMTH · 每日任務（簽到、聊天、連續簽到）與錢包的「本月收入／支出」（給 Edge Function「llm」用）
--
-- 先執行過 20261202_warmth_billing.sql（這裡要用它的 warmth_coin_tx 與六個參數的 warmth_coins_add）。
-- 在 Supabase 後台 → SQL Editor 整份貼上執行即可（可以重複執行，不會清掉資料）。
-- 所有寫入都只由 Edge Function 用 service role 做；使用者的瀏覽器碰不到這張表。

-- 領過的任務：一個人、一天、一個任務只會有一筆（主鍵），所以同一個任務同一天領第二次什麼都拿不到。
-- day＝台北時間的那一天（和每日額度同一條線），由 Edge Function 傳進來。
create table if not exists public.warmth_task_claims (
  user_id     uuid        not null references auth.users(id) on delete cascade,
  day         date        not null,
  task        text        not null,                 -- checkin（每日簽到）| chat（用餘溫官方聊 N 句）| streak（連續簽到 N 天）
  reward      bigint      not null check (reward > 0),
  created_at  timestamptz not null default now(),
  primary key (user_id, day, task)
);
alter table public.warmth_task_claims enable row level security;      -- 沒有任何 policy：只有 service role 讀寫得到
revoke all on table public.warmth_task_claims from public, anon, authenticated;
grant select, insert on table public.warmth_task_claims to service_role;

-- 第二道保險：任務獎勵的進帳紀錄（kind = 'task'、ref = 'task:<那一天>:<任務>'）同一個人不會有兩筆一樣的
create unique index if not exists warmth_coin_tx_task on public.warmth_coin_tx(user_id, ref) where kind = 'task';

-- 領任務獎勵（原子操作）：先記「領過了」，記得進去才進帳；兩件事在同一個交易裡，其中一件失敗就都不算。
-- 進度夠不夠由 Edge Function 先從資料庫查（不收前端回報的數字），這裡負責「一天只給一次」。
-- 獎勵是贈送虹幣（warmth_coins_add 的 p_bonus），明細的類別是 task。
create or replace function public.warmth_task_claim(p_user uuid, p_day date, p_task text, p_reward bigint, p_note text default null)
returns json language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if p_user is null or p_day is null or coalesce(p_task, '') = '' or p_reward is null or p_reward <= 0 then
    return json_build_object('ok', false);
  end if;
  insert into warmth_task_claims(user_id, day, task, reward) values (p_user, p_day, p_task, p_reward)
    on conflict (user_id, day, task) do nothing;
  if not found then
    return json_build_object('ok', false, 'dup', true);               -- 今天已經領過（或同時送了兩次，另一個先到）
  end if;
  v := warmth_coins_add(p_user, 0::bigint, 'task'::text, 'task:' || to_char(p_day, 'YYYY-MM-DD') || ':' || p_task, coalesce(nullif(p_note, ''), '每日任務'), p_reward);
  return json_build_object('ok', true, 'coins', v);
end $$;

-- 錢包的本月收入／支出：p_since 之後整段加總（不受明細筆數限制）。
-- 收入＝進帳（充值、贈送、新人禮、任務獎勵）；支出＝花掉的減掉退回的（退回不算收入）。
create or replace function public.warmth_coin_month(p_user uuid, p_since timestamptz)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'in',  coalesce(sum(amount) filter (where amount > 0 and kind <> 'refund'), 0),
    'out', greatest(0, -coalesce(sum(amount) filter (where amount < 0 or kind = 'refund'), 0)))
  from warmth_coin_tx
  where user_id = p_user and created_at >= p_since
$$;

revoke all on function public.warmth_task_claim(uuid, date, text, bigint, text) from public, anon, authenticated;
revoke all on function public.warmth_coin_month(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.warmth_task_claim(uuid, date, text, bigint, text) to service_role;
grant execute on function public.warmth_coin_month(uuid, timestamptz) to service_role;

-- 任務與獎勵可以不改程式直接調（Edge Function 每分鐘讀一次；沒有這一列就用程式裡的預設：簽到 1150、聊 10 句 150、連續 7 天 500）：
--   insert into public.warmth_config(key, value) values ('tasks', '{"checkin":{"reward":100},"chat":{"reward":150,"goal":10},"streak":{"reward":500,"days":7}}'::jsonb)
--     on conflict (key) do update set value = excluded.value, updated_at = now();
--   某一項加 "off": true（或 reward 設 0）就不出現；整個設成 '{"off":true}' 全部關掉。

-- 餘溫 WARMTH · 同一個請求編號的免費重送有上限（2026-12-09 審計 H1）
--
-- 為什麼：App 在同一輪裡會用同一個請求編號再問一次（接著寫完、風格重寫、手動「繼續生成」、網路斷掉重送），
-- 後端看到同一個編號就不重扣（warmth_consume2／warmth_coins_spend 回 dup）。但以前沒有次數限制：
-- 把一個已經付過的請求複製下來一直重送，每次都能拿到免費的官方模型回覆，上游費用由營運方付。
--
-- 做法：llm 每次遇到「重送」先呼叫 warmth_charge_reuse 記一次。
--   還在上限內（預設 4 次、第一次重送後 120 分鐘內，Secrets WARMTH_REUSE_MAX／WARMTH_REUSE_MIN 可以改）→ 照舊不扣；
--   超過 → llm 換一個新的編號（原編號#第幾次），當成新的一句照常計費。
-- 只加一張表和一支函式，不動既有資料。可以重複執行。

create table if not exists public.warmth_charge_reuse (
  charge    text primary key,                       -- 請求編號（跟 warmth_charges.id／虹幣明細的 ref 同一套）
  n         integer not null default 0,             -- 重送了幾次
  first_at  timestamptz not null default now(),     -- 第一次重送
  last_at   timestamptz not null default now()
);
create index if not exists warmth_charge_reuse_last on public.warmth_charge_reuse(last_at);
alter table public.warmth_charge_reuse enable row level security;
revoke all on public.warmth_charge_reuse from public, anon, authenticated;

-- 記一次重送，回 { ok：還在免費範圍內, n：這是第幾次 }
create or replace function public.warmth_charge_reuse(p_charge text, p_max integer, p_window_s integer)
returns json language plpgsql security definer set search_path = public as $$
declare v_n integer; v_first timestamptz;
begin
  if p_charge is null or p_charge = '' then raise exception 'charge id required'; end if;
  insert into warmth_charge_reuse(charge, n) values (p_charge, 1)
    on conflict (charge) do update set n = warmth_charge_reuse.n + 1, last_at = now()
    returning n, first_at into v_n, v_first;
  -- 順手清掉 30 天沒動的紀錄（一次最多 200 筆）
  delete from warmth_charge_reuse
   where charge in (select charge from warmth_charge_reuse where last_at < now() - interval '30 days' limit 200);
  return json_build_object('ok', v_n <= greatest(coalesce(p_max, 0), 0) and now() - v_first <= make_interval(secs => greatest(coalesce(p_window_s, 0), 0)), 'n', v_n);
end $$;

revoke all on function public.warmth_charge_reuse(text, integer, integer) from public, anon, authenticated;
grant execute on function public.warmth_charge_reuse(text, integer, integer) to service_role;

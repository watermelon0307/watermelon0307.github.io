-- 餘溫 WARMTH · 新版對話額度（2026-12-05）：依回覆字數扣次數、每月上限、額外對話包
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行一次（可以重複執行）。要先執行過 20261202_warmth_billing.sql。
-- 跟以前一樣：所有寫入都只由 Edge Function「llm」用 service role 呼叫；使用者只能看自己的資料（RLS）。
--
-- 會員每天的額度、收費、長度換算表在 supabase/functions/llm/quota.ts，這裡不寫死數字。
-- 虹幣：錢包本來就分「充值虹幣」（coins - bonus）和「贈送虹幣」（bonus）。額外對話包只能用充值虹幣買，
-- 舊餘額不用轉換：以前首充加贈、新人禮、任務送的都已經記在 bonus 裡。

-- 一次扣點記錄從哪裡扣的：day＝每日額度、pack＝額外對話包
alter table public.warmth_charges add column if not exists src text not null default 'day';

-- 額外對話包餘額（次）
create table if not exists public.warmth_qpacks (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  balance     integer not null default 0 check (balance >= 0),
  updated_at  timestamptz not null default now()
);
-- 額外對話包的進出紀錄：buy（買）、use（用）、back（退回、結算多扣的）、gift（新人禮送的）
create table if not exists public.warmth_qpack_tx (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  amount      integer not null,
  balance     integer not null,
  kind        text not null,
  ref         text,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists warmth_qpack_tx_user on public.warmth_qpack_tx(user_id, created_at desc);
create unique index if not exists warmth_qpack_tx_buy on public.warmth_qpack_tx(user_id, ref) where kind = 'buy';
create index if not exists warmth_charges_user_at on public.warmth_charges(user_id, at desc);

alter table public.warmth_qpacks   enable row level security;
alter table public.warmth_qpack_tx enable row level security;
drop policy if exists "own qpack" on public.warmth_qpacks;
create policy "own qpack" on public.warmth_qpacks for select using (auth.uid() = user_id);
drop policy if exists "own qpack tx" on public.warmth_qpack_tx;
create policy "own qpack tx" on public.warmth_qpack_tx for select using (auth.uid() = user_id);
drop policy if exists "own charges" on public.warmth_charges;
create policy "own charges" on public.warmth_charges for select using (auth.uid() = user_id);

-- 扣點（新版）：先扣每日額度；每日額度用完就扣額外對話包（p_pack＝true 才可以，通話不行）。
-- 每日額度另外有每月上限：p_month_prefix（例如 d:2026-12-）開頭的 bucket 這個類別加起來不超過 p_month_limit（0＝不限）。
-- 同一個 p_charge 只扣一次（請求重送）。回傳 { ok, src, used, limit, month, pack }
create or replace function public.warmth_consume2(p_user uuid, p_bucket text, p_cat text, p_cost integer, p_limit integer,
  p_month_prefix text, p_month_limit integer, p_charge text, p_pack boolean)
returns json language plpgsql security definer set search_path = public as $$
declare v_used integer; v_month integer := 0; v_pack integer; v_src text; v_dup record;
begin
  if p_cost <= 0 then raise exception 'cost must be positive'; end if;
  if p_charge is null or p_charge = '' then raise exception 'charge id required'; end if;
  select * into v_dup from warmth_charges where id = p_charge;
  if found then
    select used into v_used from warmth_usage where user_id = p_user and bucket = v_dup.bucket and cat = v_dup.cat;
    select balance into v_pack from warmth_qpacks where user_id = p_user;
    return json_build_object('ok', true, 'dup', true, 'src', v_dup.src, 'used', coalesce(v_used, 0), 'pack', coalesce(v_pack, 0));
  end if;
  insert into warmth_usage(user_id, bucket, cat, used) values (p_user, p_bucket, p_cat, 0) on conflict do nothing;
  perform 1 from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat for update;   -- 同一個人同時的請求排隊
  if coalesce(p_month_limit, 0) > 0 and coalesce(p_month_prefix, '') <> '' then
    select coalesce(sum(used), 0) into v_month from warmth_usage where user_id = p_user and cat = p_cat and bucket like p_month_prefix || '%';
  end if;
  -- 「還沒到上限」看的是扣之前：最後一句比較長也讓它說完
  if (select used from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat) < p_limit
     and (coalesce(p_month_limit, 0) <= 0 or v_month < p_month_limit) then
    update warmth_usage set used = used + p_cost where user_id = p_user and bucket = p_bucket and cat = p_cat returning used into v_used;
    v_src := 'day';
  elsif p_pack then
    update warmth_qpacks set balance = balance - p_cost, updated_at = now() where user_id = p_user and balance >= p_cost returning balance into v_pack;
    if v_pack is null then
      select used into v_used from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat;
      select balance into v_pack from warmth_qpacks where user_id = p_user;
      return json_build_object('ok', false, 'used', coalesce(v_used, 0), 'month', v_month, 'pack', coalesce(v_pack, 0));
    end if;
    insert into warmth_qpack_tx(user_id, amount, balance, kind, ref, note) values (p_user, -p_cost, v_pack, 'use', p_charge, p_cat);
    v_src := 'pack';
    select used into v_used from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat;
  else
    select used into v_used from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat;
    select balance into v_pack from warmth_qpacks where user_id = p_user;
    return json_build_object('ok', false, 'used', coalesce(v_used, 0), 'month', v_month, 'pack', coalesce(v_pack, 0));
  end if;
  insert into warmth_charges(id, user_id, bucket, cat, cost, src) values (p_charge, p_user, p_bucket, p_cat, p_cost, v_src);
  if v_pack is null then select balance into v_pack from warmth_qpacks where user_id = p_user; end if;
  return json_build_object('ok', true, 'src', v_src, 'used', coalesce(v_used, 0), 'month', v_month + case when v_src = 'day' then p_cost else 0 end, 'pack', coalesce(v_pack, 0));
end $$;

-- 結算：回覆寫完照實際字數算，多預扣的還回原處（每日額度或額外對話包）；p_cost＝0 等於全部退回
create or replace function public.warmth_settle(p_charge text, p_cost integer)
returns json language plpgsql security definer set search_path = public as $$
declare c record; back integer; v integer;
begin
  select * into c from warmth_charges where id = p_charge for update;
  if not found then return json_build_object('ok', false); end if;
  back := c.cost - greatest(0, least(c.cost, coalesce(p_cost, 0)));
  if back <= 0 then return json_build_object('ok', true, 'back', 0, 'cost', c.cost); end if;
  if c.src = 'pack' then
    update warmth_qpacks set balance = balance + back, updated_at = now() where user_id = c.user_id returning balance into v;
    insert into warmth_qpack_tx(user_id, amount, balance, kind, ref, note) values (c.user_id, back, v, 'back', p_charge, case when p_cost > 0 then '照實際字數結算' else '沒有回覆，退回' end);
  else
    update warmth_usage set used = greatest(0, used - back) where user_id = c.user_id and bucket = c.bucket and cat = c.cat;
  end if;
  if c.cost - back <= 0 then delete from warmth_charges where id = p_charge;
  else update warmth_charges set cost = c.cost - back where id = p_charge; end if;
  return json_build_object('ok', true, 'back', back, 'cost', c.cost - back);
end $$;

-- 舊的退點函式也要認得額外對話包（舊版前端、其他路徑還會呼叫它）
create or replace function public.warmth_refund(p_charge text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.warmth_settle(p_charge, 0);
end $$;

-- 買額外對話包：只扣「充值虹幣」（贈送虹幣不能用）；同一個 p_ref 只買一次；p_cap／p_since 是每日虹幣花費上限（跟 warmth_coins_spend 一樣）
create or replace function public.warmth_qpack_buy(p_user uuid, p_n integer, p_rc bigint, p_ref text, p_note text, p_cap bigint default null, p_since timestamptz default null)
returns json language plpgsql security definer set search_path = public as $$
declare c bigint; b bigint; used bigint; v bigint; q integer;
begin
  if p_n <= 0 or p_rc <= 0 or p_ref is null or p_ref = '' then raise exception 'bad pack'; end if;
  insert into warmth_wallets(user_id, coins, bonus) values (p_user, 0, 0) on conflict (user_id) do nothing;
  select coins, bonus into c, b from warmth_wallets where user_id = p_user for update;
  if exists (select 1 from warmth_qpack_tx where user_id = p_user and ref = p_ref and kind = 'buy') then
    select balance into q from warmth_qpacks where user_id = p_user;
    return json_build_object('ok', true, 'dup', true, 'coins', c, 'paid', c - b, 'pack', coalesce(q, 0));
  end if;
  if c - b < p_rc then return json_build_object('ok', false, 'coins', c, 'paid', c - b, 'need', p_rc); end if;
  if p_cap is not null and p_cap > 0 then
    select coalesce(-sum(amount), 0) into used from warmth_coin_tx
      where user_id = p_user and kind in ('spend', 'chat', 'refund', 'qpack') and created_at >= coalesce(p_since, date_trunc('day', now()));
    if used + p_rc > p_cap then return json_build_object('ok', false, 'cap', true, 'coins', c, 'paid', c - b, 'used', used); end if;
  end if;
  update warmth_wallets set coins = coins - p_rc, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, balance, kind, ref, note) values (p_user, -p_rc, 0, v, 'qpack', p_ref, p_note);
  insert into warmth_qpacks(user_id, balance) values (p_user, p_n)
    on conflict (user_id) do update set balance = warmth_qpacks.balance + p_n, updated_at = now() returning balance into q;
  insert into warmth_qpack_tx(user_id, amount, balance, kind, ref, note) values (p_user, p_n, q, 'buy', p_ref, p_note);
  return json_build_object('ok', true, 'coins', v, 'paid', v - b, 'pack', q);
end $$;

-- 每日虹幣花費上限也要算到買對話包的花費：warmth_coins_spend 的上限只看 spend／chat／refund，
-- 這裡重新定義一次，把 qpack 也加進去（其他行為不變）
create or replace function public.warmth_coins_spend(p_user uuid, p_amount bigint, p_kind text, p_ref text, p_note text, p_cap bigint default null, p_since timestamptz default null)
returns json language plpgsql security definer set search_path = public as $$
declare c bigint; b bigint; used bigint; take_b bigint; v bigint;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  select coins, bonus into c, b from warmth_wallets where user_id = p_user for update;
  if c is null then return json_build_object('ok', false, 'coins', 0); end if;
  if p_ref is not null and exists (select 1 from warmth_coin_tx where user_id = p_user and ref = p_ref and amount < 0) then
    return json_build_object('ok', true, 'dup', true, 'coins', c);
  end if;
  if c < p_amount then return json_build_object('ok', false, 'coins', c); end if;
  if p_cap is not null and p_cap > 0 then
    select coalesce(-sum(amount), 0) into used from warmth_coin_tx
      where user_id = p_user and kind in ('spend', 'chat', 'refund', 'qpack') and created_at >= coalesce(p_since, date_trunc('day', now()));
    if used + p_amount > p_cap then return json_build_object('ok', false, 'cap', true, 'coins', c, 'used', used); end if;
  end if;
  take_b := least(b, p_amount);
  update warmth_wallets set coins = coins - p_amount, bonus = bonus - take_b, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, balance, kind, ref, note) values (p_user, -p_amount, -take_b, v, p_kind, p_ref, p_note);
  return json_build_object('ok', true, 'coins', v, 'bonus_used', take_b);
end $$;

-- 用量查詢：這個月（p_month_prefix）每一類用了多少
create or replace function public.warmth_usage_month(p_user uuid, p_month_prefix text)
returns json language sql security definer set search_path = public as $$
  select coalesce(json_object_agg(cat, n), '{}'::json) from (
    select cat, sum(used) as n from warmth_usage where user_id = p_user and bucket like p_month_prefix || '%' group by cat) t
$$;

revoke all on function public.warmth_consume2(uuid, text, text, integer, integer, text, integer, text, boolean) from public, anon, authenticated;
revoke all on function public.warmth_settle(text, integer) from public, anon, authenticated;
revoke all on function public.warmth_refund(text) from public, anon, authenticated;
revoke all on function public.warmth_qpack_buy(uuid, integer, bigint, text, text, bigint, timestamptz) from public, anon, authenticated;
revoke all on function public.warmth_coins_spend(uuid, bigint, text, text, text, bigint, timestamptz) from public, anon, authenticated;
revoke all on function public.warmth_usage_month(uuid, text) from public, anon, authenticated;
grant execute on function public.warmth_consume2(uuid, text, text, integer, integer, text, integer, text, boolean) to service_role;
grant execute on function public.warmth_settle(text, integer) to service_role;
grant execute on function public.warmth_refund(text) to service_role;
grant execute on function public.warmth_qpack_buy(uuid, integer, bigint, text, text, bigint, timestamptz) to service_role;
grant execute on function public.warmth_coins_spend(uuid, bigint, text, text, text, bigint, timestamptz) to service_role;
grant execute on function public.warmth_usage_month(uuid, text) to service_role;

-- ---------- HELLO WARMTH · 新人見面禮（新人禮新版） ----------
-- 內容（數字由 Edge Function 傳進來，預設見 quota.ts 的 WELCOME）：贈送虹幣（記在 bonus：不能買額外對話包、不能提現、不能用在正式通話）、
-- 額外對話額度（直接進 warmth_qpacks，跟對話包一樣可累積、不過期）、免費語音／視訊通話秒數（通話計費時先扣這個）、
-- 新人紀念徽章（warmth_entitlements 的一個 sku，source = 'welcome'）。
-- 每個帳號一次：跟舊版一樣看 warmth_coin_tx 有沒有 kind = 'welcome'（舊版領過 3,000 的帳號不會再領一次）；
-- 同裝置／同網路多帳號的限制照舊由 warmth_claim_guard（20261210）在呼叫前檢查。

-- 免費通話時間（秒）。通話目前還沒有實際扣費：先把餘額記好，之後計費時先扣這裡
create table if not exists public.warmth_call_free (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  voice_sec   integer not null default 0 check (voice_sec >= 0),
  video_sec   integer not null default 0 check (video_sec >= 0),
  updated_at  timestamptz not null default now()
);
alter table public.warmth_call_free enable row level security;
drop policy if exists "own call free" on public.warmth_call_free;
create policy "own call free" on public.warmth_call_free for select using (auth.uid() = user_id);

drop function if exists public.warmth_welcome2(uuid, bigint, integer, integer, integer);   -- 早期草稿沒有徽章參數
create or replace function public.warmth_welcome2(p_user uuid, p_amount bigint, p_chats integer, p_voice_sec integer, p_video_sec integer, p_badge text default null)
returns json language plpgsql security definer set search_path = public as $$
declare v bigint; q integer;
begin
  if p_amount < 0 or p_chats < 0 or p_voice_sec < 0 or p_video_sec < 0 then raise exception 'bad welcome'; end if;
  insert into warmth_wallets(user_id, coins, bonus) values (p_user, 0, 0) on conflict (user_id) do nothing;
  perform 1 from warmth_wallets where user_id = p_user for update;
  if exists (select 1 from warmth_coin_tx where user_id = p_user and kind = 'welcome') then return json_build_object('ok', false, 'dup', true); end if;
  update warmth_wallets set coins = coins + p_amount, bonus = bonus + p_amount, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, balance, kind, ref, note) values (p_user, p_amount, p_amount, v, 'welcome', 'welcome', 'HELLO WARMTH · 新人見面禮');
  if p_chats > 0 then
    insert into warmth_qpacks(user_id, balance) values (p_user, p_chats)
      on conflict (user_id) do update set balance = warmth_qpacks.balance + p_chats, updated_at = now() returning balance into q;
    insert into warmth_qpack_tx(user_id, amount, balance, kind, ref, note) values (p_user, p_chats, q, 'gift', 'welcome', 'HELLO WARMTH · 新人見面禮');
  end if;
  if p_voice_sec > 0 or p_video_sec > 0 then
    insert into warmth_call_free(user_id, voice_sec, video_sec) values (p_user, p_voice_sec, p_video_sec)
      on conflict (user_id) do update set voice_sec = warmth_call_free.voice_sec + p_voice_sec, video_sec = warmth_call_free.video_sec + p_video_sec, updated_at = now();
  end if;
  if coalesce(p_badge, '') <> '' then
    insert into warmth_entitlements(user_id, sku, source) values (p_user, p_badge, 'welcome') on conflict (user_id, sku) do nothing;
  end if;
  return json_build_object('ok', true, 'coins', v, 'pack', coalesce(q, (select balance from warmth_qpacks where user_id = p_user), 0), 'badge', p_badge);
end $$;
revoke all on function public.warmth_welcome2(uuid, bigint, integer, integer, integer, text) from public, anon, authenticated;
grant execute on function public.warmth_welcome2(uuid, bigint, integer, integer, integer, text) to service_role;

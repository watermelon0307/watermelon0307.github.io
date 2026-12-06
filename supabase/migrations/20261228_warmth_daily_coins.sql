-- 餘溫 WARMTH · 每日簽到的虹幣「當天有效」（接在 20261213_warmth_chat_quota.sql 之後；可以重複執行）
--
-- 規則（2026-12-07）：每日簽到送的虹幣只在簽到那一天（台北時間）有用，過了午夜沒用完的就作廢。
-- 新手註冊禮、充值、其他贈送都照舊不會過期。
-- 做法：
--   * 錢包多兩欄：daily＝今天簽到送、還沒用掉的虹幣（它是 bonus 的一部分，也是 coins 的一部分）；daily_day＝是哪一天簽到的。
--   * 花虹幣時先用 daily，再用其他贈送，最後才是充值虹幣。
--   * 隔天第一次碰到這個錢包（看餘額、花費、退回、簽到）時，把沒用完的 daily 作廢，明細記一筆 kind = 'expire'。
--   * 退回：先還充值、再還一般贈送、最後才還 daily；如果 daily 已經過了那一天就不還（不然可以把簽到虹幣變成永久的）。
-- 先在 SQL Editor 或 workflow 用 dry-run 看過再 apply。

alter table public.warmth_wallets add column if not exists daily bigint not null default 0;
alter table public.warmth_wallets add column if not exists daily_day date;
do $$ begin
  alter table public.warmth_wallets add constraint warmth_wallets_daily_ok check (daily >= 0 and daily <= bonus);
exception when duplicate_object then null; end $$;
alter table public.warmth_coin_tx add column if not exists daily bigint not null default 0;   -- 這筆裡「當天簽到虹幣」的變動（正＝進、負＝出）

-- 過期：呼叫的人不用先鎖錢包，這裡自己鎖。沒有過期的就什麼都不做。回傳作廢了多少
create or replace function public.warmth_daily_expire(p_user uuid)
returns bigint language plpgsql security definer set search_path = public as $$
declare d bigint; dd date; v bigint;
begin
  select least(daily, bonus, coins), daily_day into d, dd from warmth_wallets where user_id = p_user for update;
  if d is null or dd is null then return 0; end if;
  if dd >= (now() at time zone 'Asia/Taipei')::date then return 0; end if;
  if d > 0 then
    update warmth_wallets set coins = coins - d, bonus = bonus - d, daily = 0, updated_at = now() where user_id = p_user returning coins into v;
    insert into warmth_coin_tx(user_id, amount, bonus, daily, balance, kind, ref, note)
      values (p_user, -d, -d, 0, v, 'expire', 'expire:' || to_char(dd, 'YYYY-MM-DD'), '每日簽到虹幣過期');
  else
    update warmth_wallets set daily = 0 where user_id = p_user;
  end if;
  return d;
end $$;

-- 看餘額（會先處理過期）：coins＝全部、bonus＝贈送的部分、daily＝今天簽到還沒用掉的
create or replace function public.warmth_wallet_view(p_user uuid)
returns json language plpgsql security definer set search_path = public as $$
declare w record;
begin
  perform public.warmth_daily_expire(p_user);
  select coins, bonus, daily, daily_day into w from warmth_wallets where user_id = p_user;
  if not found then return json_build_object('coins', 0, 'bonus', 0, 'daily', 0, 'daily_day', null); end if;
  return json_build_object('coins', w.coins, 'bonus', least(w.bonus, w.coins), 'daily', least(w.daily, w.bonus), 'daily_day', w.daily_day);
end $$;

-- 花費：先用今天的簽到虹幣，再用其他贈送，最後才是充值（上限、重送保護跟以前一樣）
create or replace function public.warmth_coins_spend(p_user uuid, p_amount bigint, p_kind text, p_ref text, p_note text, p_cap bigint default null, p_since timestamptz default null)
returns json language plpgsql security definer set search_path = public as $$
declare c bigint; b bigint; dl bigint; used bigint; take_b bigint; take_d bigint; v bigint;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  perform public.warmth_daily_expire(p_user);
  select coins, bonus, daily into c, b, dl from warmth_wallets where user_id = p_user for update;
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
  take_d := least(dl, take_b);
  update warmth_wallets set coins = coins - p_amount, bonus = bonus - take_b, daily = daily - take_d, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, daily, balance, kind, ref, note) values (p_user, -p_amount, -take_b, -take_d, v, p_kind, p_ref, p_note);
  return json_build_object('ok', true, 'coins', v, 'bonus_used', take_b, 'daily_used', take_d);
end $$;

-- 退回：先還充值、再還一般贈送、最後還簽到虹幣；簽到虹幣如果已經過了那一天就不還
create or replace function public.warmth_coins_refund(p_user uuid, p_ref text, p_amount bigint, p_note text)
returns json language plpgsql security definer set search_path = public as $$
declare spent bigint; spent_b bigint; spent_d bigint; back bigint; back_b bigint; back_d bigint;
        r bigint; rb bigint; rd bigint; rd_ok bigint; dd date; v bigint;
begin
  if p_amount <= 0 or p_ref is null then raise exception 'bad refund'; end if;
  perform 1 from warmth_wallets where user_id = p_user for update;
  select coalesce(-sum(amount), 0), coalesce(-sum(bonus), 0), coalesce(-sum(daily), 0) into spent, spent_b, spent_d from warmth_coin_tx where user_id = p_user and ref = p_ref and amount < 0;
  select coalesce(sum(amount), 0), coalesce(sum(bonus), 0), coalesce(sum(daily), 0) into back, back_b, back_d from warmth_coin_tx where user_id = p_user and ref = p_ref and kind = 'refund';
  r := least(p_amount, spent - back);
  if r <= 0 then select coins into v from warmth_wallets where user_id = p_user; return json_build_object('ok', false, 'refunded', 0, 'coins', coalesce(v, 0)); end if;
  rb := least(greatest(0, r - ((spent - spent_b) - (back - back_b))), spent_b - back_b);
  rd := least(greatest(0, rb - ((spent_b - spent_d) - (back_b - back_d))), spent_d - back_d);
  select daily_day into dd from warmth_wallets where user_id = p_user;
  rd_ok := case when dd is not null and dd >= (now() at time zone 'Asia/Taipei')::date then rd else 0 end;
  update warmth_wallets set coins = coins + r - (rd - rd_ok), bonus = bonus + rb - (rd - rd_ok), daily = daily + rd_ok, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, daily, balance, kind, ref, note) values (p_user, r, rb, rd, v, 'refund', p_ref, p_note);
  if rd > rd_ok then   -- 簽到虹幣已過期：帳面上補一筆作廢，錢包不還
    insert into warmth_coin_tx(user_id, amount, bonus, daily, balance, kind, ref, note) values (p_user, -(rd - rd_ok), -(rd - rd_ok), 0, v, 'expire', 'expire:' || to_char(dd, 'YYYY-MM-DD') || ':refund', '每日簽到虹幣過期（退回的部分）');
  end if;
  return json_build_object('ok', true, 'refunded', r - (rd - rd_ok), 'coins', v);
end $$;

-- 領任務獎勵：簽到的虹幣記成「今天有效」，其他任務（聊天、連續簽到）照舊永久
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
    return json_build_object('ok', false, 'dup', true);
  end if;
  perform public.warmth_daily_expire(p_user);
  v := warmth_coins_add(p_user, 0::bigint, 'task'::text, 'task:' || to_char(p_day, 'YYYY-MM-DD') || ':' || p_task, coalesce(nullif(p_note, ''), '每日任務'), p_reward);
  if p_task = 'checkin' then
    update warmth_wallets set daily = daily + p_reward, daily_day = p_day, updated_at = now() where user_id = p_user;
    update warmth_coin_tx set daily = p_reward where user_id = p_user and kind = 'task' and ref = 'task:' || to_char(p_day, 'YYYY-MM-DD') || ':checkin';
  end if;
  return json_build_object('ok', true, 'coins', v);
end $$;

revoke all on function public.warmth_daily_expire(uuid) from public, anon, authenticated;
revoke all on function public.warmth_wallet_view(uuid) from public, anon, authenticated;
revoke all on function public.warmth_coins_spend(uuid, bigint, text, text, text, bigint, timestamptz) from public, anon, authenticated;
revoke all on function public.warmth_coins_refund(uuid, text, bigint, text) from public, anon, authenticated;
revoke all on function public.warmth_task_claim(uuid, date, text, bigint, text) from public, anon, authenticated;
grant execute on function public.warmth_daily_expire(uuid) to service_role;
grant execute on function public.warmth_wallet_view(uuid) to service_role;
grant execute on function public.warmth_coins_spend(uuid, bigint, text, text, text, bigint, timestamptz) to service_role;
grant execute on function public.warmth_coins_refund(uuid, text, bigint, text) to service_role;
grant execute on function public.warmth_task_claim(uuid, date, text, bigint, text) to service_role;

-- 固定價的 AI 功能：保留 → 成功才扣 → 失敗退回 → 同一個編號只扣一次。
-- 做法照官方語音（20270107）。價格不在這裡：由 Edge Function llm 的 quota.ts 決定，驗過登入之後帶進來。
-- 需要 20270107_warmth_voice_reservations.sql。可以重複執行。
--
-- 一定要成立的事：
-- · 只有 service_role 能開始、結束一筆。使用者的瀏覽器碰不到這張表。
-- · 先鎖錢包，再動保留單；跟其他帳務函式同一個順序，不會互相卡住。
-- · 一筆只能結束一次。過了 deadline 還沒結束（伺服器中途掛掉）一律退回，晚到的「成功」也算退回。
-- · 退過的編號不能再用：同一個 ref 在錢包裡已經扣過，再用會變成免費。
begin;
set local lock_timeout = '5s';

create table if not exists public.warmth_action_reservations (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action ~ '^[a-z][a-z0-9-]{1,30}$'),
  scope text not null default '' check (length(scope) <= 120),       -- 同一個人、同一件事、同一個範圍，一次只做一份
  about text not null default '' check (length(about) <= 120),       -- 使用紀錄上那一句（「今天的 48 則訊息」）
  rc bigint not null check (rc > 0),
  state text not null default 'reserved' check (state in ('reserved', 'complete', 'returned')),
  result jsonb check (result is null or octet_length(result::text) <= 65536),
  started_at timestamptz not null default now(),
  deadline timestamptz not null default (clock_timestamp() + interval '5 minutes'),
  settled_at timestamptz,
  primary key (user_id, request_id)
);
alter table public.warmth_action_reservations enable row level security;
revoke all on public.warmth_action_reservations from public, anon, authenticated, service_role;
create index if not exists warmth_action_pending on public.warmth_action_reservations (deadline) where state = 'reserved';
create index if not exists warmth_action_mine on public.warmth_action_reservations (user_id, started_at desc);
create unique index if not exists warmth_action_running on public.warmth_action_reservations (user_id, action, scope) where state = 'reserved';

-- 結束一筆。p_complete＝有拿到可用的內容；否則照原本扣的那一筆退回
create or replace function public.warmth_action_finish(p_user uuid, p_request uuid, p_complete boolean, p_result jsonb default null)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  job public.warmth_action_reservations%rowtype;
  balance_now bigint;
  token text := 'action:' || p_request::text;
  restored json;
begin
  if p_user is null or p_request is null or p_complete is null then raise exception 'ACTION_INVALID'; end if;
  select coins into balance_now from public.warmth_wallets where user_id = p_user for update;
  select * into job from public.warmth_action_reservations where user_id = p_user and request_id = p_request for update;
  if not found then return json_build_object('ok', false, 'state', 'missing'); end if;
  if job.state <> 'reserved' then return json_build_object('ok', true, 'state', job.state, 'dup', true, 'coins', balance_now); end if;
  if p_complete and job.deadline > clock_timestamp() then
    job.state := 'complete';
  else
    restored := public.warmth_coins_refund(p_user, token, job.rc, 'AI 生成未完成，退回');
    -- 每日虹幣過了半夜會作廢，退回的數字可能比扣的少；看帳上那一筆有沒有寫進去
    if (restored ->> 'ok')::boolean is not true and not exists (
      select 1 from public.warmth_coin_tx where user_id = p_user and ref = token and kind = 'refund' having sum(amount) >= job.rc
    ) then raise exception 'ACTION_REFUND_UNCONFIRMED'; end if;
    balance_now := (restored ->> 'coins')::bigint;
    job.state := 'returned';
  end if;
  update public.warmth_action_reservations set state = job.state, settled_at = clock_timestamp(), result = case when job.state = 'complete' then p_result end
    where user_id = p_user and request_id = p_request;
  return json_build_object('ok', true, 'state', job.state, 'coins', balance_now);
end $$;

-- 過期沒結束的退回。讀錢包、開始下一筆的時候都會先做
create or replace function public.warmth_action_recover(p_user uuid)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare job record; released int := 0;
begin
  if p_user is null then raise exception 'ACTION_INVALID'; end if;
  perform 1 from public.warmth_wallets where user_id = p_user for update;
  for job in select request_id from public.warmth_action_reservations
    where user_id = p_user and state = 'reserved' and deadline <= clock_timestamp() order by deadline limit 24 loop
    perform public.warmth_action_finish(p_user, job.request_id, false);
    released := released + 1;
  end loop;
  return json_build_object('released', released);
end $$;

-- 開始一筆：扣款和保留在同一個交易裡，不會只做一半
create or replace function public.warmth_action_begin(p_user uuid, p_request uuid, p_action text, p_scope text, p_amount bigint, p_note text,
  p_cap bigint default null, p_about text default '')
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  since_at timestamptz := date_trunc('day', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei';
  token text := 'action:' || p_request::text;
  job public.warmth_action_reservations%rowtype;
  spent json;
  balance_now bigint;
begin
  if p_user is null or p_request is null or p_action is null or coalesce(p_amount, 0) <= 0 then raise exception 'ACTION_INVALID'; end if;
  perform 1 from public.warmth_wallets where user_id = p_user for update;
  if not found then return json_build_object('ok', false, 'coins', 0); end if;
  perform public.warmth_action_recover(p_user);
  select coins into balance_now from public.warmth_wallets where user_id = p_user;
  select * into job from public.warmth_action_reservations where user_id = p_user and request_id = p_request;
  if found or exists (select 1 from public.warmth_coin_tx where user_id = p_user and ref = token and amount < 0) then
    return json_build_object('ok', false, 'dup', true, 'state', coalesce(job.state, 'archived'), 'action', job.action, 'rc', job.rc, 'result', job.result, 'coins', balance_now);
  end if;
  select * into job from public.warmth_action_reservations where user_id = p_user and action = p_action and scope = coalesce(p_scope, '') and state = 'reserved';
  if found then return json_build_object('ok', false, 'busy', true, 'request', job.request_id, 'coins', balance_now); end if;
  -- kind 用 spend：使用者自己設的每日虹幣上限才會算進去
  spent := public.warmth_coins_spend(p_user, p_amount, 'spend', token, p_note, p_cap, since_at);
  if (spent ->> 'ok')::boolean is not true or (spent ->> 'dup')::boolean is true then return spent; end if;
  insert into public.warmth_action_reservations(user_id, request_id, action, scope, about, rc)
    values (p_user, p_request, p_action, coalesce(p_scope, ''), left(coalesce(p_about, ''), 120), p_amount);
  return json_build_object('ok', true, 'state', 'reserved', 'coins', (spent ->> 'coins')::bigint);
end $$;

-- 沒有人再打開的帳號也要退：排程每 5 分鐘掃一次。順便把 30 天前的結果清掉（扣款紀錄留著）
create or replace function public.warmth_action_sweep()
returns integer language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare who record; n integer := 0;
begin
  for who in select distinct user_id from public.warmth_action_reservations where state = 'reserved' and deadline <= clock_timestamp() limit 200 loop
    begin
      n := n + (public.warmth_action_recover(who.user_id) ->> 'released')::integer;
    exception when others then raise warning 'action sweep: %', sqlerrm;   -- 一個帳號對不上，不要擋住別人的
    end;
  end loop;
  update public.warmth_action_reservations set result = null where result is not null and settled_at < now() - interval '30 days';
  return n;
end $$;

-- 跟 20270107 的一樣，多一行：看錢包的時候也把過期的 AI 保留單退回
create or replace function public.warmth_wallet_snapshot(p_user uuid, p_limit integer)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  recovery json;
  wallet json;
  current_month timestamptz := date_trunc('month',now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei';
begin
  if p_user is null then raise exception 'WALLET_INVALID'; end if;
  recovery := public.warmth_voice_recover(p_user);
  perform public.warmth_action_recover(p_user);
  wallet := public.warmth_wallet_view(p_user);
  return json_build_object(
    'voiceRecovery',recovery,
    'balance',wallet,
    'month',public.warmth_coin_month(p_user,current_month),
    'tx',coalesce((
      select json_agg(x) from (
        select amount, bonus, balance, kind, ref, note, created_at
        from public.warmth_coin_tx where user_id=p_user
          and id <= (select max(id) from public.warmth_coin_tx where user_id=p_user)
        order by id desc limit greatest(40,least(coalesce(p_limit,40),200))
      ) x
    ),'[]'::json),
    'welcomeClaimed',exists(select 1 from public.warmth_coin_tx where user_id=p_user and kind='welcome'),
    'paidSkus',coalesce((
      select json_agg(distinct sku) from public.warmth_orders
      where user_id=p_user and kind='coins' and status='paid'
    ),'[]'::json)
  );
end $$;

do $$
declare f record;
begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'public'::regnamespace
    and proname = any (array['warmth_action_begin', 'warmth_action_finish', 'warmth_action_recover', 'warmth_action_sweep', 'warmth_wallet_snapshot']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-action-sweep', '*/5 * * * *', 'select public.warmth_action_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;
notify pgrst, 'reload schema';
commit;

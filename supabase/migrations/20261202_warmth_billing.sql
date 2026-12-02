-- 餘溫 WARMTH · 會員、每日額度、商城訂單（給 Edge Function「llm」用）
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行一次即可（可以重複執行）。
-- 所有寫入都只由 Edge Function 用 service role 做；使用者只能「看」自己的資料（RLS）。

-- 會員：月費等級＋24 小時日卡（日卡另外記，不覆蓋月費）
create table if not exists public.warmth_members (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  tier        text not null default 'free',        -- free | lite | plus | premium | pro | infinity
  tier_until  timestamptz,                         -- 月／季／年費到期時間（null＝不會到期，只給 free 或手動贈送）
  pass_tier   text,                                -- 日卡等級
  pass_from   timestamptz,                         -- 日卡開始（額度就是從這一刻算 24 小時，不因跨過午夜重置）
  pass_until  timestamptz,
  updated_at  timestamptz not null default now()
);

-- 用量：bucket＝「d:2026-12-02」（台北時間的一天）或「p:<日卡開始時間>」（一張日卡一組額度）
create table if not exists public.warmth_usage (
  user_id  uuid not null references auth.users(id) on delete cascade,
  bucket   text not null,
  cat      text not null,                          -- chat | adv | multi | memory | social | other
  used     integer not null default 0,
  primary key (user_id, bucket, cat)
);

-- 每一次扣點的紀錄：同一個請求重試不會重複扣；上游失敗會退回
create table if not exists public.warmth_charges (
  id       text primary key,
  user_id  uuid not null references auth.users(id) on delete cascade,
  bucket   text not null,
  cat      text not null,
  cost     integer not null,
  at       timestamptz not null default now()
);
create index if not exists warmth_charges_at on public.warmth_charges(at);

-- 訂單：付款管道接上之前，先由管理員確認收款後「完成」（fulfill）
create table if not exists public.warmth_orders (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,                -- 給使用者看的短代碼（付款備註用）
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null,                       -- member | pass | item
  sku         text not null,
  title       text not null,
  amount_cny  numeric(10,2) not null,
  status      text not null default 'pending',     -- pending | paid | cancelled
  created_at  timestamptz not null default now(),
  paid_at     timestamptz,
  note        text
);
create index if not exists warmth_orders_user on public.warmth_orders(user_id, created_at desc);

-- 永久解鎖的商城素材（不因會員到期而失效）
create table if not exists public.warmth_entitlements (
  user_id     uuid not null references auth.users(id) on delete cascade,
  sku         text not null,
  source      text not null default 'order',
  created_at  timestamptz not null default now(),
  primary key (user_id, sku)
);

alter table public.warmth_members      enable row level security;
alter table public.warmth_usage        enable row level security;
alter table public.warmth_charges      enable row level security;
alter table public.warmth_orders       enable row level security;
alter table public.warmth_entitlements enable row level security;

drop policy if exists "own member" on public.warmth_members;
create policy "own member" on public.warmth_members for select using (auth.uid() = user_id);
drop policy if exists "own usage" on public.warmth_usage;
create policy "own usage" on public.warmth_usage for select using (auth.uid() = user_id);
drop policy if exists "own orders" on public.warmth_orders;
create policy "own orders" on public.warmth_orders for select using (auth.uid() = user_id);
drop policy if exists "own items" on public.warmth_entitlements;
create policy "own items" on public.warmth_entitlements for select using (auth.uid() = user_id);

-- 扣點（原子操作）：還沒到上限就扣；同一個 charge id 只扣一次。
-- 「還沒到上限」看的是扣之前：最後一句就算比較長也讓它說完，之後才擋。
create or replace function public.warmth_consume(p_user uuid, p_bucket text, p_cat text, p_cost integer, p_limit integer, p_charge text)
returns json language plpgsql security definer set search_path = public as $$
declare v_used integer;
begin
  if p_charge is not null and p_charge <> '' then
    insert into warmth_charges(id, user_id, bucket, cat, cost) values (p_charge, p_user, p_bucket, p_cat, p_cost) on conflict (id) do nothing;
    if not found then
      select used into v_used from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat;
      return json_build_object('ok', true, 'dup', true, 'used', coalesce(v_used, 0));
    end if;
  end if;
  insert into warmth_usage(user_id, bucket, cat, used) values (p_user, p_bucket, p_cat, 0) on conflict do nothing;
  update warmth_usage set used = used + p_cost
    where user_id = p_user and bucket = p_bucket and cat = p_cat and used < p_limit
    returning used into v_used;
  if v_used is null then
    if p_charge is not null and p_charge <> '' then delete from warmth_charges where id = p_charge; end if;
    select used into v_used from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat;
    return json_build_object('ok', false, 'used', coalesce(v_used, 0));
  end if;
  return json_build_object('ok', true, 'used', v_used);
end $$;

-- 退點：上游模型出錯、一個字都沒回時
create or replace function public.warmth_refund(p_charge text)
returns void language plpgsql security definer set search_path = public as $$
declare c record;
begin
  delete from warmth_charges where id = p_charge returning * into c;
  if c.id is not null then
    update warmth_usage set used = greatest(0, used - c.cost) where user_id = c.user_id and bucket = c.bucket and cat = c.cat;
  end if;
end $$;

-- 管理員用：用郵箱找帳號
create or replace function public.warmth_user_by_email(p_email text)
returns uuid language sql security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1
$$;

revoke all on function public.warmth_consume(uuid, text, text, integer, integer, text) from public, anon, authenticated;
revoke all on function public.warmth_refund(text) from public, anon, authenticated;
revoke all on function public.warmth_user_by_email(text) from public, anon, authenticated;
grant execute on function public.warmth_consume(uuid, text, text, integer, integer, text) to service_role;
grant execute on function public.warmth_refund(text) to service_role;
grant execute on function public.warmth_user_by_email(text) to service_role;

-- ===================== 虹幣錢包（12/02 加入：充值） =====================
-- 付款方式：manual（營運方確認收款）｜stripe（Stripe Checkout 自動開通）｜coins（用虹幣買）
alter table public.warmth_orders add column if not exists method text not null default 'manual';
alter table public.warmth_orders add column if not exists pay_ref text;          -- 金流那邊的編號（Stripe Checkout Session id）

create table if not exists public.warmth_wallets (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  coins       bigint not null default 0 check (coins >= 0),
  updated_at  timestamptz not null default now()
);
create table if not exists public.warmth_coin_tx (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  amount      bigint not null,                      -- 正＝進帳，負＝花掉
  balance     bigint not null,                      -- 這筆之後的餘額
  kind        text not null,                        -- topup | spend | refund | grant
  ref         text,                                 -- 訂單代碼
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists warmth_coin_tx_user on public.warmth_coin_tx(user_id, created_at desc);
alter table public.warmth_wallets enable row level security;
alter table public.warmth_coin_tx enable row level security;
drop policy if exists "own wallet" on public.warmth_wallets;
create policy "own wallet" on public.warmth_wallets for select using (auth.uid() = user_id);
drop policy if exists "own coin tx" on public.warmth_coin_tx;
create policy "own coin tx" on public.warmth_coin_tx for select using (auth.uid() = user_id);

-- 進帳（充值、退款、贈送）
create or replace function public.warmth_coins_add(p_user uuid, p_amount bigint, p_kind text, p_ref text, p_note text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  insert into warmth_wallets(user_id, coins) values (p_user, p_amount)
    on conflict (user_id) do update set coins = warmth_wallets.coins + p_amount, updated_at = now()
    returning coins into v;
  insert into warmth_coin_tx(user_id, amount, balance, kind, ref, note) values (p_user, p_amount, v, p_kind, p_ref, p_note);
  return v;
end $$;

-- 花費：餘額夠才扣（原子操作）
create or replace function public.warmth_coins_spend(p_user uuid, p_amount bigint, p_kind text, p_ref text, p_note text)
returns json language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  update warmth_wallets set coins = coins - p_amount, updated_at = now() where user_id = p_user and coins >= p_amount returning coins into v;
  if v is null then
    select coins into v from warmth_wallets where user_id = p_user;
    return json_build_object('ok', false, 'coins', coalesce(v, 0));
  end if;
  insert into warmth_coin_tx(user_id, amount, balance, kind, ref, note) values (p_user, -p_amount, v, p_kind, p_ref, p_note);
  return json_build_object('ok', true, 'coins', v);
end $$;

revoke all on function public.warmth_coins_add(uuid, bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.warmth_coins_spend(uuid, bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.warmth_coins_add(uuid, bigint, text, text, text) to service_role;
grant execute on function public.warmth_coins_spend(uuid, bigint, text, text, text) to service_role;

-- ===================== 付款通道、打賞、錯誤回報、營運後台（12/02 第三批） =====================
-- 訂單：用哪個通道付（alipay｜wechat｜stripe｜tip_alipay｜tip_wechat｜manual｜coins）
-- 打賞（掃營運方的個人收款碼）付完按「我付好了」→ status 變成 review（等營運方確認）
alter table public.warmth_orders add column if not exists channel text;
alter table public.warmth_orders add column if not exists claimed_at timestamptz;
alter table public.warmth_orders add column if not exists payer_note text;          -- 打賞：付款人名字或帳號末四碼（對帳用）

-- 設定（只有後端能讀寫）：打賞收款碼圖片等
create table if not exists public.warmth_config (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);
alter table public.warmth_config enable row level security;

-- 錯誤回報與建議
create table if not exists public.warmth_feedback (
  id          bigserial primary key,
  user_id     uuid references auth.users(id) on delete set null,
  kind        text not null default 'other',        -- bug | idea | pay | other
  title       text,
  body        text not null,
  contact     text,
  page        text,                                 -- 從哪個畫面送出
  diag        jsonb,                                -- 診斷資訊（版本、裝置、最近的錯誤；不含金鑰與聊天內容）
  shot        text,                                 -- 截圖（data URL，壓縮過）
  status      text not null default 'new',          -- new | seen | doing | done | wontfix
  reply       text,
  replied_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists warmth_feedback_user on public.warmth_feedback(user_id, created_at desc);
create index if not exists warmth_feedback_status on public.warmth_feedback(status, created_at desc);
alter table public.warmth_feedback enable row level security;
drop policy if exists "own feedback" on public.warmth_feedback;
create policy "own feedback" on public.warmth_feedback for select using (auth.uid() = user_id);

-- 營運後台用：訂單（帶郵箱）
create or replace function public.warmth_admin_orders(p_status text, p_limit integer)
returns table(code text, kind text, sku text, title text, amount_cny numeric, status text, method text, channel text, payer_note text,
              created_at timestamptz, claimed_at timestamptz, paid_at timestamptz, note text, email text, user_id uuid)
language sql security definer set search_path = public, auth as $$
  select o.code, o.kind, o.sku, o.title, o.amount_cny, o.status, o.method, o.channel, o.payer_note,
         o.created_at, o.claimed_at, o.paid_at, o.note, u.email::text, o.user_id
  from warmth_orders o left join auth.users u on u.id = o.user_id
  where coalesce(p_status, '') = '' or o.status = p_status
  order by coalesce(o.claimed_at, o.created_at) desc
  limit greatest(1, least(coalesce(p_limit, 50), 200))
$$;

-- 營運後台用：回報（不帶截圖本體）
create or replace function public.warmth_admin_feedback(p_status text, p_limit integer)
returns table(id bigint, kind text, title text, body text, contact text, page text, diag jsonb, has_shot boolean,
              status text, reply text, created_at timestamptz, replied_at timestamptz, email text)
language sql security definer set search_path = public, auth as $$
  select f.id, f.kind, f.title, f.body, f.contact, f.page, f.diag, f.shot is not null,
         f.status, f.reply, f.created_at, f.replied_at, u.email::text
  from warmth_feedback f left join auth.users u on u.id = f.user_id
  where coalesce(p_status, '') = '' or f.status = p_status
  order by f.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200))
$$;

-- 營運後台用：總覽數字
create or replace function public.warmth_admin_stats()
returns json language sql security definer set search_path = public, auth as $$
  select json_build_object(
    'users', (select count(*) from auth.users),
    'members', (select coalesce(json_object_agg(tier, n), '{}'::json) from (
        select tier, count(*) as n from warmth_members
        where tier <> 'free' and (tier_until is null or tier_until > now()) group by tier) t),
    'passes', (select count(*) from warmth_members where pass_until > now()),
    'revenue_today', (select coalesce(sum(amount_cny), 0) from warmth_orders
        where status = 'paid' and method <> 'coins'
          and paid_at >= (date_trunc('day', now() at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai')),
    'revenue_30d', (select coalesce(sum(amount_cny), 0) from warmth_orders
        where status = 'paid' and method <> 'coins' and paid_at >= now() - interval '30 days'),
    'review', (select count(*) from warmth_orders where status = 'review'),
    'pending', (select count(*) from warmth_orders where status = 'pending'),
    'feedback_new', (select count(*) from warmth_feedback where status = 'new'),
    'coins', (select coalesce(sum(coins), 0) from warmth_wallets)
  )
$$;

revoke all on function public.warmth_admin_orders(text, integer) from public, anon, authenticated;
revoke all on function public.warmth_admin_feedback(text, integer) from public, anon, authenticated;
revoke all on function public.warmth_admin_stats() from public, anon, authenticated;
grant execute on function public.warmth_admin_orders(text, integer) to service_role;
grant execute on function public.warmth_admin_feedback(text, integer) to service_role;
grant execute on function public.warmth_admin_stats() to service_role;

-- ===================== 充值檔位、贈送虹幣、新人禮、聊天扣虹幣、消費上限（12/02 第五批，可以重複執行） =====================
-- 虹幣分兩種：充值虹幣（付錢買的）與贈送虹幣（首充加贈、檔位加贈、新人禮、營運方贈送）。
-- coins＝兩種加起來；bonus＝其中贈送的部分。花的時候先用贈送虹幣；退回時照當初扣的還回去。
alter table public.warmth_wallets add column if not exists bonus bigint not null default 0;
do $$ begin
  alter table public.warmth_wallets add constraint warmth_wallets_bonus_ok check (bonus >= 0 and bonus <= coins);
exception when duplicate_object then null; end $$;
alter table public.warmth_coin_tx add column if not exists bonus bigint not null default 0;   -- 這筆裡「贈送虹幣」的變動（正＝進、負＝出）
create index if not exists warmth_coin_tx_ref on public.warmth_coin_tx(user_id, ref);
create unique index if not exists warmth_coin_tx_welcome on public.warmth_coin_tx(user_id) where kind = 'welcome';

-- 舊的函式換成新的參數
drop function if exists public.warmth_coins_add(uuid, bigint, text, text, text);
drop function if exists public.warmth_coins_spend(uuid, bigint, text, text, text);

-- 進帳：p_amount＝充值虹幣、p_bonus＝贈送虹幣
create or replace function public.warmth_coins_add(p_user uuid, p_amount bigint, p_kind text, p_ref text, p_note text, p_bonus bigint default 0)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if p_amount < 0 or p_bonus < 0 or p_amount + p_bonus <= 0 then raise exception 'amount must be positive'; end if;
  insert into warmth_wallets(user_id, coins, bonus) values (p_user, p_amount + p_bonus, p_bonus)
    on conflict (user_id) do update set coins = warmth_wallets.coins + p_amount + p_bonus, bonus = warmth_wallets.bonus + p_bonus, updated_at = now()
    returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, balance, kind, ref, note) values (p_user, p_amount + p_bonus, p_bonus, v, p_kind, p_ref, p_note);
  return v;
end $$;

-- 花費：餘額夠才扣（鎖住這個錢包，同時進來的請求排隊），先用贈送虹幣。
-- p_cap／p_since：今天（p_since 之後）用虹幣的花費上限（用掉的減掉退回的）；同一個 p_ref 已經扣過就不重扣（請求重送）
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
      where user_id = p_user and kind in ('spend', 'chat', 'refund') and created_at >= coalesce(p_since, date_trunc('day', now()));
    if used + p_amount > p_cap then return json_build_object('ok', false, 'cap', true, 'coins', c, 'used', used); end if;
  end if;
  take_b := least(b, p_amount);
  update warmth_wallets set coins = coins - p_amount, bonus = bonus - take_b, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, balance, kind, ref, note) values (p_user, -p_amount, -take_b, v, p_kind, p_ref, p_note);
  return json_build_object('ok', true, 'coins', v, 'bonus_used', take_b);
end $$;

-- 退回（某一筆花費的一部分或全部）：先還充值虹幣、再還贈送虹幣（花的時候它們是倒過來扣的）；同一筆不會退超過扣的
create or replace function public.warmth_coins_refund(p_user uuid, p_ref text, p_amount bigint, p_note text)
returns json language plpgsql security definer set search_path = public as $$
declare spent bigint; spent_b bigint; back bigint; back_b bigint; r bigint; rb bigint; v bigint;
begin
  if p_amount <= 0 or p_ref is null then raise exception 'bad refund'; end if;
  perform 1 from warmth_wallets where user_id = p_user for update;
  select coalesce(-sum(amount), 0), coalesce(-sum(bonus), 0) into spent, spent_b from warmth_coin_tx where user_id = p_user and ref = p_ref and amount < 0;
  select coalesce(sum(amount), 0), coalesce(sum(bonus), 0) into back, back_b from warmth_coin_tx where user_id = p_user and ref = p_ref and kind = 'refund';
  r := least(p_amount, spent - back);
  if r <= 0 then select coins into v from warmth_wallets where user_id = p_user; return json_build_object('ok', false, 'refunded', 0, 'coins', coalesce(v, 0)); end if;
  rb := least(greatest(0, r - ((spent - spent_b) - (back - back_b))), spent_b - back_b);
  update warmth_wallets set coins = coins + r, bonus = bonus + rb, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, balance, kind, ref, note) values (p_user, r, rb, v, 'refund', p_ref, p_note);
  return json_build_object('ok', true, 'refunded', r, 'coins', v);
end $$;

-- 初見新人禮：每個帳號一次（贈送虹幣）
create or replace function public.warmth_welcome(p_user uuid, p_amount bigint)
returns json language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if p_amount <= 0 then return json_build_object('ok', false); end if;
  insert into warmth_wallets(user_id, coins, bonus) values (p_user, 0, 0) on conflict (user_id) do nothing;
  perform 1 from warmth_wallets where user_id = p_user for update;
  if exists (select 1 from warmth_coin_tx where user_id = p_user and kind = 'welcome') then return json_build_object('ok', false); end if;
  update warmth_wallets set coins = coins + p_amount, bonus = bonus + p_amount, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, balance, kind, ref, note) values (p_user, p_amount, p_amount, v, 'welcome', 'welcome', '初見新人禮');
  return json_build_object('ok', true, 'coins', v);
end $$;

revoke all on function public.warmth_coins_add(uuid, bigint, text, text, text, bigint) from public, anon, authenticated;
revoke all on function public.warmth_coins_spend(uuid, bigint, text, text, text, bigint, timestamptz) from public, anon, authenticated;
revoke all on function public.warmth_coins_refund(uuid, text, bigint, text) from public, anon, authenticated;
revoke all on function public.warmth_welcome(uuid, bigint) from public, anon, authenticated;
grant execute on function public.warmth_coins_add(uuid, bigint, text, text, text, bigint) to service_role;
grant execute on function public.warmth_coins_spend(uuid, bigint, text, text, text, bigint, timestamptz) to service_role;
grant execute on function public.warmth_coins_refund(uuid, text, bigint, text) to service_role;
grant execute on function public.warmth_welcome(uuid, bigint) to service_role;

-- 消費上限與未成年保護（後端讀寫；使用者只能看自己的）
create table if not exists public.warmth_caps (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  caps        jsonb not null default '{}'::jsonb,   -- { day_cny, month_cny, day_rc, minor }
  pending     jsonb,                                -- 調高的設定：pending_at 之後才生效
  pending_at  timestamptz,
  updated_at  timestamptz not null default now()
);
alter table public.warmth_caps enable row level security;
drop policy if exists "own caps" on public.warmth_caps;
create policy "own caps" on public.warmth_caps for select using (auth.uid() = user_id);

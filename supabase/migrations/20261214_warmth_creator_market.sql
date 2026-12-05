-- 餘溫 WARMTH CREATOR MARKET · 創作者分潤、結算、提現（接在 20261202 billing 之後；可以重複執行，只新增不刪資料）
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行一次。
--
-- 制度（2026-12-05 擁有者定案）：
-- * 先扣渠道費，再分潤：可分潤金額＝成交額－渠道費；平台抽成＝min(創作者等級抽成, 商品類別抽成)，不疊加。
-- * 金額一律存「分」（bigint）；比例存萬分點（25% = 2500）。計算方式與 os/market-settle.js 完全相同（測試：tools/market-test/run.js）。
-- * 創作者收益 T+7 天結算；最低提現 ¥50；每天可以申請一次；提現手續費按實際渠道成本（由營運在付款時填）。
-- * 退款按原訂單比例撤銷分潤（用累計退款重算，多次部分退款加總＝一次全退）。
-- * 創作者人民幣收益與虹幣（warmth_wallets）是兩本完全獨立的帳：這份不讀也不寫虹幣；虹幣不能提現，也不能當商城訂單的付款渠道。
-- * 未成年創作者：提現前必須有監護人同意紀錄（同意本身由營運核對文件後登記，不是勾選框）。
--
-- 還沒接任何真實支付：
-- * 訂單只能由「支付驗證」那一層（Edge Function，用 service role）呼叫 warmth_market_record_sale 寫入。
--   StoreKit（iOS）／Play Billing（Android）／網頁支付（微信、支付寶）的收據驗證都還沒做，見 docs/creator-market.md 的 TODO。
-- * 這份不會讓任何東西「已經可以收款」；也沒有任何自動扣款。
--
-- 權限：
-- * 使用者（創作者）只看得到自己的訂單、帳本、提現（RLS）；費率表、等級、類別大家都能讀（公開透明）。
-- * 寫入只透過 SECURITY DEFINER 函式：記帳、退款、結算給 service role；提現申請給登入的創作者自己（函式裡用 auth.uid()）。

-- ======================================================================== 設定表
create table if not exists public.warmth_creator_tiers (
  id           text primary key,                 -- free | lite | plus | pro | studio | enterprise
  name         text not null,
  monthly_fen  bigint not null check (monthly_fen >= 0),
  take_bp      integer not null check (take_bp between 0 and 10000),
  sort         integer not null default 0
);
insert into public.warmth_creator_tiers (id, name, monthly_fen, take_bp, sort) values
  ('free',       '普通創作者', 0,     3500, 0),
  ('lite',       '初級創作者', 2900,  3000, 1),
  ('plus',       '進階創作者', 6900,  2500, 2),
  ('pro',        '專業創作者', 12900, 2000, 3),
  ('studio',     '創作工作室', 29900, 1500, 4),
  ('enterprise', '企業創作者', 59900, 1000, 5)
on conflict (id) do nothing;

create table if not exists public.warmth_market_categories (
  id       text primary key,
  name     text not null,
  take_bp  integer not null check (take_bp between 0 and 10000)
);
insert into public.warmth_market_categories (id, name, take_bp) values
  ('chat_theme', '聊天主題', 3000), ('desktop_theme', '桌面主題', 3000), ('avatar_frame', '動態頭像框', 3000),
  ('character_card', '原創角色卡', 2500), ('outfit', '角色服裝', 3000), ('furniture_3d', '3D 家具', 2500),
  ('live2d', 'Live2D 模型', 2000), ('voice', '原創音色', 2500), ('music', '原創音樂', 2000),
  ('journal', '電子手帳模板', 3000), ('brush', '繪畫筆刷', 3000), ('animation', '動畫素材', 2500),
  ('murder_mystery', '劇本殺劇本', 2500), ('trpg', 'TRPG 劇情模組', 2500), ('monopoly_map', '大富翁地圖', 2500),
  ('world_dlc', '世界地圖 DLC', 2500), ('mcp_plugin', 'MCP 工具插件', 2000), ('commission', '客製化委託', 1500)
on conflict (id) do nothing;

-- 渠道費率：有版本與生效日期。公開費率，實際以簽約為準——簽約後新增一筆新的 effective_from 即可，舊訂單照當時的費率算。
create table if not exists public.warmth_channel_rates (
  id              bigserial primary key,
  channel         text not null check (channel in ('ios_cn','ios_cn_small','ios_tw','ios_global','ios_global_small','gplay','gplay_small','gplay_new','gplay_new_small','wechat','alipay')),
  label           text not null,
  rate_bp         integer not null check (rate_bp between 0 and 9999),
  effective_from  date not null,
  note            text not null default '',
  source          text not null default 'public',  -- public（公開費率）| contract（簽約費率）
  created_at      timestamptz not null default now(),
  unique (channel, effective_from)
);
insert into public.warmth_channel_rates (channel, label, rate_bp, effective_from, note) values
  ('ios_cn', 'iOS 中國大陸（標準）', 3000, '2008-07-10', '舊費率'),
  ('ios_cn', 'iOS 中國大陸（標準）', 2500, '2026-03-15', 'Apple 公布：中國大陸標準內購 30%→25%'),
  ('ios_cn_small', 'iOS 中國大陸（小型企業）', 1500, '2021-01-01', '舊費率'),
  ('ios_cn_small', 'iOS 中國大陸（小型企業）', 1200, '2026-03-15', 'Apple 公布：小型企業計畫 15%→12%'),
  ('ios_tw', 'iOS 台灣（標準）', 3000, '2008-07-10', '舊費率'),
  ('ios_tw', 'iOS 台灣（標準）', 2600, '2026-10-31', 'Apple 公布：台灣標準 30%→26%；符合資格者另有優惠（費率待確認）'),
  ('ios_global', 'iOS 一般市場（標準）', 3000, '2008-07-10', ''),
  ('ios_global_small', 'iOS 一般市場（小型企業）', 1500, '2021-01-01', ''),
  ('gplay', 'Google Play（標準）', 3000, '2012-03-06', ''),
  ('gplay_small', 'Google Play（首 100 萬美元）', 1500, '2021-07-01', '超出部分 30%'),
  ('gplay_new', 'Google Play（新版費率市場）', 2500, '2026-01-01', '依市場 25%–30%，這裡取下限，請改成簽約數字'),
  ('gplay_new_small', 'Google Play（新版市場・首 100 萬美元）', 1500, '2026-01-01', '10% 服務費＋5% 支付處理費'),
  ('wechat', '微信網站支付', 100, '2020-01-01', '官方一般費率 0.6%–1%，依商戶合約；預設取上限'),
  ('alipay', '支付寶網站支付', 60, '2020-01-01', '普通行業常見簽約 0.6%，依商戶合約')
on conflict (channel, effective_from) do nothing;

-- ======================================================================== 創作者
create table if not exists public.warmth_creators (
  user_id               uuid primary key references auth.users(id) on delete cascade,
  tier                  text not null default 'free' references public.warmth_creator_tiers(id),
  tier_until            timestamptz,                -- 創作者會員到期（到期後回到 free；由營運／訂閱流程更新）
  display_name          text,
  is_minor              boolean not null default false,
  guardian_name         text,
  guardian_consent_at   timestamptz,                -- 營運核對監護人同意文件後登記；未成年且為空 → 不能提現
  payout_method         text,                       -- 收款方式說明（不存帳號明文；實際帳號資料等接支付商戶再決定存放方式）
  created_at            timestamptz not null default now(),
  check (not is_minor or guardian_consent_at is null or guardian_name is not null)
);

-- ======================================================================== 訂單（每一筆都是已驗證收款的成交）
create table if not exists public.warmth_market_orders (
  id                  uuid primary key default gen_random_uuid(),
  order_key           text not null unique,         -- 渠道的交易編號（Apple transaction id、Google purchase token、微信/支付寶交易號）：同一筆只記一次，防重複發貨
  buyer_id            uuid references auth.users(id) on delete set null,
  creator_id          uuid not null references auth.users(id) on delete restrict,
  sku                 text not null,
  title               text not null default '',
  category            text references public.warmth_market_categories(id),
  channel             text not null,
  channel_rate_id     bigint references public.warmth_channel_rates(id),
  amount_fen          bigint not null check (amount_fen > 0),
  channel_bp          integer not null,
  channel_fen         bigint not null,
  distributable_fen   bigint not null,
  take_bp             integer not null,
  take_by             text not null,                -- tier | category
  creator_tier        text not null,
  platform_fen        bigint not null,
  creator_fen         bigint not null,
  refunded_fen        bigint not null default 0 check (refunded_fen >= 0),
  status              text not null default 'paid' check (status in ('paid','partial_refund','refunded')),
  verified_by         text not null,                -- storekit | play | wechat | alipay | manual（目前只有營運手動）
  paid_at             timestamptz not null,
  settle_at           timestamptz not null,         -- paid_at + 7 天
  created_at          timestamptz not null default now(),
  check (channel_fen + platform_fen + creator_fen = amount_fen),
  check (refunded_fen <= amount_fen)
);
create index if not exists warmth_market_orders_creator on public.warmth_market_orders(creator_id, paid_at desc);
create index if not exists warmth_market_orders_paid on public.warmth_market_orders(paid_at);

create table if not exists public.warmth_market_refunds (
  refund_key     text primary key,                  -- 渠道的退款編號：同一筆只處理一次
  order_id       uuid not null references public.warmth_market_orders(id),
  refund_fen     bigint not null check (refund_fen > 0),
  channel_fen    bigint not null,
  platform_fen   bigint not null,
  creator_fen    bigint not null,
  created_at     timestamptz not null default now()
);

-- ======================================================================== 創作者帳本（人民幣，與虹幣分開）
-- 每一筆入帳／扣帳：sale（+，T+7 後可提現）、refund（−，立刻生效）、withdraw（−，申請時凍結）、withdraw_back（+，提現被退回）、adjust（營運調整）
create table if not exists public.warmth_creator_ledger (
  id           bigserial primary key,
  creator_id   uuid not null references auth.users(id) on delete restrict,
  kind         text not null check (kind in ('sale','refund','withdraw','withdraw_back','adjust')),
  amount_fen   bigint not null,
  order_id     uuid references public.warmth_market_orders(id),
  withdrawal_id uuid,
  available_at timestamptz not null default now(),  -- 這一筆什麼時候算進「可提現」
  note         text not null default '',
  created_at   timestamptz not null default now()
);
create index if not exists warmth_creator_ledger_creator on public.warmth_creator_ledger(creator_id, created_at desc);
create unique index if not exists warmth_creator_ledger_sale_once on public.warmth_creator_ledger(order_id) where kind = 'sale';

create table if not exists public.warmth_creator_withdrawals (
  id            uuid primary key default gen_random_uuid(),
  creator_id    uuid not null references auth.users(id) on delete restrict,
  amount_fen    bigint not null check (amount_fen >= 5000),
  fee_fen       bigint not null default 0 check (fee_fen >= 0),  -- 實際渠道手續費，營運付款時填
  status        text not null default 'requested' check (status in ('requested','paid','rejected')),
  day           date not null,                      -- 台北時間的申請日（一天一次）
  requested_at  timestamptz not null default now(),
  done_at       timestamptz,
  note          text not null default '',
  unique (creator_id, day)
);

-- ======================================================================== RLS
alter table public.warmth_creator_tiers        enable row level security;
alter table public.warmth_market_categories    enable row level security;
alter table public.warmth_channel_rates        enable row level security;
alter table public.warmth_creators             enable row level security;
alter table public.warmth_market_orders        enable row level security;
alter table public.warmth_market_refunds       enable row level security;
alter table public.warmth_creator_ledger       enable row level security;
alter table public.warmth_creator_withdrawals  enable row level security;

drop policy if exists "public tiers" on public.warmth_creator_tiers;
create policy "public tiers" on public.warmth_creator_tiers for select using (true);
drop policy if exists "public categories" on public.warmth_market_categories;
create policy "public categories" on public.warmth_market_categories for select using (true);
drop policy if exists "public rates" on public.warmth_channel_rates;
create policy "public rates" on public.warmth_channel_rates for select using (true);
drop policy if exists "own creator" on public.warmth_creators;
create policy "own creator" on public.warmth_creators for select using (auth.uid() = user_id);
drop policy if exists "own sales" on public.warmth_market_orders;
create policy "own sales" on public.warmth_market_orders for select using (auth.uid() = creator_id);
drop policy if exists "own refunds" on public.warmth_market_refunds;
create policy "own refunds" on public.warmth_market_refunds for select using (exists (select 1 from public.warmth_market_orders o where o.id = order_id and o.creator_id = auth.uid()));
drop policy if exists "own ledger" on public.warmth_creator_ledger;
create policy "own ledger" on public.warmth_creator_ledger for select using (auth.uid() = creator_id);
drop policy if exists "own withdrawals" on public.warmth_creator_withdrawals;
create policy "own withdrawals" on public.warmth_creator_withdrawals for select using (auth.uid() = creator_id);
-- 沒有 insert/update/delete policy：只能透過下面的函式寫。

-- ======================================================================== 計算（與 os/market-settle.js 相同）
-- 四捨五入（半數進位）：floor((fen * bp + 5000) / 10000)
create or replace function public.warmth_market__mulbp(p_fen bigint, p_bp integer)
returns bigint language sql immutable as $$ select (p_fen * p_bp + 5000) / 10000 $$;

-- 創作者目前的有效等級（會員到期回到 free）
create or replace function public.warmth_market__tier(p_creator uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select case when c.tier_until is null or c.tier_until > now() then c.tier else 'free' end
                   from public.warmth_creators c where c.user_id = p_creator), 'free')
$$;

-- ======================================================================== 記一筆成交（給支付驗證層，service role）
-- 冪等：同一個 order_key 第二次呼叫直接回傳第一次的結果，不會重複入帳，也不會重複發貨（entitlement 用 on conflict do nothing）。
create or replace function public.warmth_market_record_sale(
  p_order_key text, p_buyer uuid, p_creator uuid, p_sku text, p_title text, p_category text,
  p_channel text, p_amount_fen bigint, p_paid_at timestamptz, p_verified_by text)
returns json language plpgsql security definer set search_path = public as $$
declare
  o public.warmth_market_orders; r public.warmth_channel_rates; t text; tier_bp int; cat_bp int; take int; tk_by text;
  ch bigint; dist bigint; pf bigint;
begin
  if p_order_key is null or length(p_order_key) < 4 then raise exception 'MARKET_KEY: 缺少渠道交易編號'; end if;
  if p_verified_by not in ('storekit','play','wechat','alipay','manual') then raise exception 'MARKET_VERIFY: 未知的驗證來源'; end if;
  perform pg_advisory_xact_lock(hashtext('warmth_market_sale:' || p_order_key));
  select * into o from public.warmth_market_orders where order_key = p_order_key;
  if found then return json_build_object('ok', true, 'duplicate', true, 'order_id', o.id); end if;
  if p_amount_fen is null or p_amount_fen <= 0 then raise exception 'MARKET_AMOUNT: 成交額不合理'; end if;
  select * into r from public.warmth_channel_rates where channel = p_channel and effective_from <= (p_paid_at at time zone 'Asia/Taipei')::date
    order by effective_from desc limit 1;
  if not found then raise exception 'MARKET_CHANNEL: 找不到渠道費率 %', p_channel; end if;
  insert into public.warmth_creators (user_id) values (p_creator) on conflict (user_id) do nothing;
  t := public.warmth_market__tier(p_creator);
  select take_bp into tier_bp from public.warmth_creator_tiers where id = t;
  select take_bp into cat_bp from public.warmth_market_categories where id = p_category;
  if cat_bp is not null and cat_bp < tier_bp then take := cat_bp; tk_by := 'category'; else take := tier_bp; tk_by := 'tier'; end if;
  ch := public.warmth_market__mulbp(p_amount_fen, r.rate_bp);
  dist := p_amount_fen - ch;
  pf := public.warmth_market__mulbp(dist, take);
  insert into public.warmth_market_orders (order_key, buyer_id, creator_id, sku, title, category, channel, channel_rate_id, amount_fen,
      channel_bp, channel_fen, distributable_fen, take_bp, take_by, creator_tier, platform_fen, creator_fen, verified_by, paid_at, settle_at)
    values (p_order_key, p_buyer, p_creator, p_sku, coalesce(p_title, ''), p_category, p_channel, r.id, p_amount_fen,
      r.rate_bp, ch, dist, take, tk_by, t, pf, dist - pf, p_verified_by, p_paid_at, p_paid_at + interval '7 days')
    returning * into o;
  insert into public.warmth_creator_ledger (creator_id, kind, amount_fen, order_id, available_at, note)
    values (p_creator, 'sale', o.creator_fen, o.id, o.settle_at, o.title);
  if p_buyer is not null then
    insert into public.warmth_entitlements (user_id, sku, source) values (p_buyer, p_sku, 'market') on conflict (user_id, sku) do nothing;
  end if;
  return json_build_object('ok', true, 'duplicate', false, 'order_id', o.id, 'channel_fen', o.channel_fen,
    'platform_fen', o.platform_fen, 'creator_fen', o.creator_fen, 'settle_at', o.settle_at);
end $$;

-- ======================================================================== 退款（service role）：按原訂單比例撤銷
create or replace function public.warmth_market_refund(p_order_key text, p_refund_key text, p_refund_fen bigint, p_revoke boolean default true)
returns json language plpgsql security definer set search_path = public as $$
declare
  o public.warmth_market_orders; x public.warmth_market_refunds; prior bigint; tot bigint;
  b_ch bigint; b_pf bigint; a_ch bigint; a_pf bigint; d_ch bigint; d_pf bigint; d_cr bigint;
begin
  perform pg_advisory_xact_lock(hashtext('warmth_market_refund:' || p_refund_key));
  select * into x from public.warmth_market_refunds where refund_key = p_refund_key;
  if found then return json_build_object('ok', true, 'duplicate', true); end if;
  select * into o from public.warmth_market_orders where order_key = p_order_key for update;
  if not found then raise exception 'MARKET_ORDER: 找不到訂單'; end if;
  prior := o.refunded_fen; tot := prior + p_refund_fen;
  if p_refund_fen is null or p_refund_fen <= 0 or tot > o.amount_fen then raise exception 'MARKET_REFUND: 退款金額不合理'; end if;
  if prior = o.amount_fen then b_ch := o.channel_fen; b_pf := o.platform_fen;
  else b_ch := (o.channel_fen * prior + o.amount_fen / 2) / o.amount_fen; b_pf := (o.platform_fen * prior + o.amount_fen / 2) / o.amount_fen; end if;
  if tot = o.amount_fen then a_ch := o.channel_fen; a_pf := o.platform_fen;
  else a_ch := (o.channel_fen * tot + o.amount_fen / 2) / o.amount_fen; a_pf := (o.platform_fen * tot + o.amount_fen / 2) / o.amount_fen; end if;
  d_ch := a_ch - b_ch; d_pf := a_pf - b_pf; d_cr := p_refund_fen - d_ch - d_pf;
  insert into public.warmth_market_refunds (refund_key, order_id, refund_fen, channel_fen, platform_fen, creator_fen)
    values (p_refund_key, o.id, p_refund_fen, d_ch, d_pf, d_cr);
  update public.warmth_market_orders set refunded_fen = tot, status = case when tot = amount_fen then 'refunded' else 'partial_refund' end where id = o.id;
  insert into public.warmth_creator_ledger (creator_id, kind, amount_fen, order_id, available_at, note)
    values (o.creator_id, 'refund', -d_cr, o.id, now(), '退款 ' || p_refund_key);
  -- 全額退款：撤銷買家的權益（部分退款不撤，除非 p_revoke 且全退）
  if p_revoke and tot = o.amount_fen and o.buyer_id is not null then
    delete from public.warmth_entitlements where user_id = o.buyer_id and sku = o.sku and source = 'market';
  end if;
  return json_build_object('ok', true, 'duplicate', false, 'channel_fen', d_ch, 'platform_fen', d_pf, 'creator_fen', d_cr, 'fully', tot = o.amount_fen);
end $$;

-- ======================================================================== 餘額（創作者自己）
create or replace function public.warmth_creator__balance(p_creator uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'pending_fen',     coalesce(sum(amount_fen) filter (where kind = 'sale' and available_at > now()), 0),
    'available_fen',   coalesce(sum(amount_fen) filter (where not (kind = 'sale' and available_at > now())), 0),
    'withdrawing_fen', coalesce((select sum(amount_fen) from public.warmth_creator_withdrawals w where w.creator_id = p_creator and w.status = 'requested'), 0),
    'withdrawn_fen',   coalesce((select sum(amount_fen) from public.warmth_creator_withdrawals w where w.creator_id = p_creator and w.status = 'paid'), 0),
    'earned_fen',      coalesce(sum(amount_fen) filter (where kind in ('sale','refund')), 0))
  from public.warmth_creator_ledger where creator_id = p_creator
$$;

create or replace function public.warmth_creator_summary()
returns json language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); c public.warmth_creators; t text;
begin
  if u is null then raise exception 'MARKET_AUTH: 請先登入'; end if;
  select * into c from public.warmth_creators where user_id = u;
  t := public.warmth_market__tier(u);
  return json_build_object('tier', t, 'tier_until', c.tier_until, 'is_minor', coalesce(c.is_minor, false),
    'guardian_ok', c.guardian_consent_at is not null, 'balance', public.warmth_creator__balance(u),
    'requested_today', exists (select 1 from public.warmth_creator_withdrawals w where w.creator_id = u and w.day = (now() at time zone 'Asia/Taipei')::date));
end $$;

-- ======================================================================== 提現申請（創作者自己）
create or replace function public.warmth_creator_withdraw(p_amount_fen bigint)
returns json language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); c public.warmth_creators; bal json; avail bigint; w uuid; d date := (now() at time zone 'Asia/Taipei')::date;
begin
  if u is null then raise exception 'MARKET_AUTH: 請先登入'; end if;
  perform pg_advisory_xact_lock(hashtext('warmth_withdraw:' || u::text));
  if p_amount_fen is null or p_amount_fen < 5000 then raise exception 'MARKET_MIN: 最低提現 ¥50'; end if;
  select * into c from public.warmth_creators where user_id = u;
  if not found then raise exception 'MARKET_NONE: 還沒有任何收益'; end if;
  if c.is_minor and c.guardian_consent_at is null then raise exception 'MARKET_GUARDIAN: 未成年創作者需要監護人同意後才能提現'; end if;
  if exists (select 1 from public.warmth_creator_withdrawals where creator_id = u and day = d) then raise exception 'MARKET_DAILY: 今天已經申請過，明天可以再申請'; end if;
  bal := public.warmth_creator__balance(u); avail := (bal->>'available_fen')::bigint;
  if p_amount_fen > avail then raise exception 'MARKET_BALANCE: 可提現金額不足'; end if;
  insert into public.warmth_creator_withdrawals (creator_id, amount_fen, day) values (u, p_amount_fen, d) returning id into w;
  insert into public.warmth_creator_ledger (creator_id, kind, amount_fen, withdrawal_id, note) values (u, 'withdraw', -p_amount_fen, w, '提現申請');
  return json_build_object('ok', true, 'id', w);
end $$;

-- ======================================================================== 營運（service role）：處理提現、登記監護人同意、總覽
create or replace function public.warmth_admin_withdrawal(p_id uuid, p_status text, p_fee_fen bigint, p_note text)
returns json language plpgsql security definer set search_path = public as $$
declare w public.warmth_creator_withdrawals;
begin
  select * into w from public.warmth_creator_withdrawals where id = p_id for update;
  if not found then raise exception 'MARKET_NONE: 找不到提現申請'; end if;
  if w.status <> 'requested' then return json_build_object('ok', true, 'duplicate', true, 'status', w.status); end if;
  if p_status = 'paid' then
    update public.warmth_creator_withdrawals set status = 'paid', fee_fen = coalesce(p_fee_fen, 0), done_at = now(), note = coalesce(p_note, '') where id = p_id;
  elsif p_status = 'rejected' then
    update public.warmth_creator_withdrawals set status = 'rejected', done_at = now(), note = coalesce(p_note, '') where id = p_id;
    insert into public.warmth_creator_ledger (creator_id, kind, amount_fen, withdrawal_id, note) values (w.creator_id, 'withdraw_back', w.amount_fen, w.id, '提現退回：' || coalesce(p_note, ''));
  else raise exception 'MARKET_STATUS: 只能是 paid 或 rejected'; end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.warmth_admin_guardian(p_creator uuid, p_is_minor boolean, p_guardian text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.warmth_creators (user_id) values (p_creator) on conflict (user_id) do nothing;
  update public.warmth_creators set is_minor = p_is_minor, guardian_name = p_guardian,
    guardian_consent_at = case when p_is_minor and p_guardian is not null then now() else null end where user_id = p_creator;
end $$;

create or replace function public.warmth_admin_market_overview(p_from timestamptz, p_to timestamptz)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'orders', count(*), 'gmv_fen', coalesce(sum(amount_fen), 0), 'channel_fen', coalesce(sum(channel_fen), 0),
    'platform_fen', coalesce(sum(platform_fen), 0), 'creator_fen', coalesce(sum(creator_fen), 0), 'refunded_fen', coalesce(sum(refunded_fen), 0),
    'by_channel', (select coalesce(json_object_agg(channel, s), '{}'::json) from (select channel, sum(amount_fen) s from public.warmth_market_orders where paid_at >= p_from and paid_at < p_to group by channel) z),
    'withdraw_pending_fen', (select coalesce(sum(amount_fen), 0) from public.warmth_creator_withdrawals where status = 'requested'))
  from public.warmth_market_orders where paid_at >= p_from and paid_at < p_to
$$;

-- 新增一筆渠道費率版本（簽約後用；舊訂單不受影響）
create or replace function public.warmth_admin_channel_rate(p_channel text, p_label text, p_rate_bp integer, p_from date, p_note text, p_source text)
returns json language plpgsql security definer set search_path = public as $$
declare r public.warmth_channel_rates;
begin
  insert into public.warmth_channel_rates (channel, label, rate_bp, effective_from, note, source)
    values (p_channel, p_label, p_rate_bp, p_from, coalesce(p_note, ''), coalesce(p_source, 'contract'))
    on conflict (channel, effective_from) do update set label = excluded.label, rate_bp = excluded.rate_bp, note = excluded.note, source = excluded.source
    returning * into r;
  return row_to_json(r);
end $$;

revoke all on function public.warmth_market_record_sale(text, uuid, uuid, text, text, text, text, bigint, timestamptz, text) from public, anon, authenticated;
revoke all on function public.warmth_market_refund(text, text, bigint, boolean) from public, anon, authenticated;
revoke all on function public.warmth_admin_withdrawal(uuid, text, bigint, text) from public, anon, authenticated;
revoke all on function public.warmth_admin_guardian(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.warmth_admin_market_overview(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.warmth_admin_channel_rate(text, text, integer, date, text, text) from public, anon, authenticated;
revoke all on function public.warmth_creator__balance(uuid) from public, anon, authenticated;
revoke all on function public.warmth_market__tier(uuid) from public, anon, authenticated;
grant execute on function public.warmth_market_record_sale(text, uuid, uuid, text, text, text, text, bigint, timestamptz, text) to service_role;
grant execute on function public.warmth_market_refund(text, text, bigint, boolean) to service_role;
grant execute on function public.warmth_admin_withdrawal(uuid, text, bigint, text) to service_role;
grant execute on function public.warmth_admin_guardian(uuid, boolean, text) to service_role;
grant execute on function public.warmth_admin_market_overview(timestamptz, timestamptz) to service_role;
grant execute on function public.warmth_admin_channel_rate(text, text, integer, date, text, text) to service_role;
grant execute on function public.warmth_creator_summary() to authenticated;
grant execute on function public.warmth_creator_withdraw(bigint) to authenticated;

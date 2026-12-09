-- 餘溫 WARMTH · 聊天主題全部免費：買過付費聊天主題的人，把錢以「贈送虹幣」退回（接在 20261202、20261210 後面）
--
-- 已套用：這個檔案放在 migrations 資料夾，後端部署（.github/workflows/backend-deploy.yml 的 supabase db push）會自動執行，
-- 不是原本寫的「等營運方在 SQL Editor 手動執行」（審計 M6）。線上的 migration 紀錄已經有 20261211，所以也不要再移出這個資料夾：
-- 線上有紀錄、本機少了這個檔案，supabase db push 會停下來要求修紀錄。
-- 可以重複執行：每一筆訂單只退一次（warmth_coin_tx 的 ref＝'themes-free:<訂單代碼>'，有唯一索引擋著）。
-- 建議在新版 Edge Function「llm」部署之後再執行（新版不再賣聊天主題），之後還有晚到的付款（Stripe／支付寶通知、
-- 收款碼「確認中」的訂單被確認）也可以再執行一次，補退新變成「已付款」的那幾筆。
--
-- 做的事：
-- * 找出所有「已付款」、真的有付錢（amount_cny > 0）的聊天主題訂單：kind = 'item'、sku 是以前賣的 4 套
--   （chat-candy、chat-crystal、chat-backstage、chat-cherry）。用新手禮包兌換券換的（method = 'voucher'、0 元）不退。
-- * 每一筆退回「訂單金額 × 500」的贈送虹幣（¥3 → 1,500），不管當初是用錢還是用虹幣付的；
--   進帳紀錄 kind = 'grant'（錢包明細顯示「營運方贈送」），note 寫清楚是哪一套主題。
-- * 已經解鎖的 chat-*、新手禮包送的 voucher-chat-* 都不刪：留著不會出錯，只是不再有用。

-- 第二道保險：同一筆訂單的退款紀錄只能有一筆
create unique index if not exists warmth_coin_tx_themes_free
  on public.warmth_coin_tx(user_id, ref) where ref like 'themes-free:%';

do $$
declare
  o record;
  n int := 0;
begin
  for o in
    select code, user_id, sku, title, amount_cny
    from public.warmth_orders
    where kind = 'item'
      and sku in ('chat-candy', 'chat-crystal', 'chat-backstage', 'chat-cherry')
      and status = 'paid'
      and amount_cny > 0
      and coalesce(method, '') <> 'voucher'
    order by paid_at nulls last, code
  loop
    -- 已經退過就跳過（重複執行）
    if exists (select 1 from public.warmth_coin_tx where user_id = o.user_id and ref = 'themes-free:' || o.code) then
      continue;
    end if;
    -- 充值虹幣 0、贈送虹幣＝訂單金額 × 500
    perform public.warmth_coins_add(o.user_id, 0, 'grant', 'themes-free:' || o.code,
      '聊天主題改成全部免費：退回「' || o.title || '」' || to_char(round(o.amount_cny * 500), 'FM999,999') || ' 虹幣',
      round(o.amount_cny * 500)::bigint);
    n := n + 1;
  end loop;
  raise notice '聊天主題退款：這次退了 % 筆', n;
end $$;

-- 執行前可以先看會退哪些（只讀）：
--   select o.code, o.user_id, o.sku, o.title, o.amount_cny, o.method, o.paid_at,
--          exists (select 1 from public.warmth_coin_tx t where t.user_id = o.user_id and t.ref = 'themes-free:' || o.code) as refunded
--   from public.warmth_orders o
--   where o.kind = 'item' and o.sku like 'chat-%' and o.status in ('paid', 'review', 'pending')
--   order by o.created_at;

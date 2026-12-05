-- 創作者商城資料庫測試（在本機 Postgres 跑；需要先套用 billing 與 creator_market 兩份 migration，以及 auth.users／auth.uid() 的替身）
-- 用法見 tools/market-test/README.md
\set ON_ERROR_STOP 1
begin;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','creator@test'),('00000000-0000-0000-0000-00000000000b','buyer@test'),('00000000-0000-0000-0000-00000000000c','other@test');
-- 1. ¥30、iOS 中國（2026-12 → 25%）、普通創作者 35% vs 角色卡 25% → 取 25%
select public.warmth_market_record_sale('apple-tx-1','00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000a','card.1','測試角色卡','character_card','ios_cn',3000,'2026-12-05T10:00:00+08','manual') as r1 \gset
do $$ declare o record; begin
  select * into o from public.warmth_market_orders where order_key='apple-tx-1';
  assert o.channel_fen = 750, 'channel';
  assert o.take_bp = 2500 and o.take_by = 'category', 'take';
  assert o.platform_fen = 563 and o.creator_fen = 1687, format('split %s %s', o.platform_fen, o.creator_fen);
  assert o.settle_at = '2026-12-12T10:00:00+08', 'T+7';
end $$;
-- 2. 同一筆重送 → 不重複
select (public.warmth_market_record_sale('apple-tx-1','00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000a','card.1','測試角色卡','character_card','ios_cn',3000,'2026-12-05T10:00:00+08','manual')->>'duplicate')::boolean as dup \gset
\if :dup
\else
  \echo 'FAIL duplicate'
  select 1/0;
\endif
do $$ begin
  assert (select count(*) from public.warmth_market_orders) = 1, 'one order';
  assert (select count(*) from public.warmth_creator_ledger where kind='sale') = 1, 'one sale entry';
  assert (select count(*) from public.warmth_entitlements where sku='card.1') = 1, 'one entitlement';
end $$;
-- 3. 費率版本：3 月 14 日成交 → 30%
select public.warmth_market_record_sale('apple-tx-old',null,'00000000-0000-0000-0000-00000000000a','x','舊','chat_theme','ios_cn',3000,'2026-03-14T12:00:00+08','manual');
do $$ begin assert (select channel_bp from public.warmth_market_orders where order_key='apple-tx-old') = 3000, 'old rate'; end $$;
-- 4. 部分退款兩次＝全額
select public.warmth_market_refund('apple-tx-1','rf-1',1000);
select public.warmth_market_refund('apple-tx-1','rf-1',1000);  -- 重送不重複
do $$ begin assert (select refunded_fen from public.warmth_market_orders where order_key='apple-tx-1') = 1000, 'refund once'; end $$;
select public.warmth_market_refund('apple-tx-1','rf-2',2000);
do $$ declare o record; s record; begin
  select * into o from public.warmth_market_orders where order_key='apple-tx-1';
  assert o.status = 'refunded', 'status';
  select sum(channel_fen) c, sum(platform_fen) p, sum(creator_fen) k into s from public.warmth_market_refunds where order_id=o.id;
  assert s.c = o.channel_fen and s.p = o.platform_fen and s.k = o.creator_fen, 'refund sums';
  assert (select count(*) from public.warmth_entitlements where sku='card.1') = 0, 'revoked';
end $$;
-- 5. 餘額與提現：再賣一筆，假裝已過 T+7
select public.warmth_market_record_sale('wx-1',null,'00000000-0000-0000-0000-00000000000a','m','音樂','music','wechat',20000,now() - interval '8 days','manual');
set local test.uid = '00000000-0000-0000-0000-00000000000a';
select public.warmth_creator_summary();
do $$ declare b json := public.warmth_creator_summary()->'balance'; begin
  -- wx-1：20000，渠道 1%＝200，抽成 min(35%, 20%)＝20% of 19800 = 3960 → 創作者 15840；apple-tx-1 已全退（-1687 立刻扣，+1687 還沒到 T+7）；apple-tx-old（3 月）1470 已可提現
  assert (b->>'available_fen')::bigint = 15840 - 1687 + 1470, format('available %s', b);
end $$;
do $$ begin
  begin perform public.warmth_creator_withdraw(4999); assert false, 'min'; exception when others then assert sqlerrm like 'MARKET_MIN%', sqlerrm; end;
  begin perform public.warmth_creator_withdraw(999999); assert false, 'bal'; exception when others then assert sqlerrm like 'MARKET_BALANCE%', sqlerrm; end;
end $$;
select public.warmth_creator_withdraw(5000);
do $$ begin
  begin perform public.warmth_creator_withdraw(5000); assert false, 'daily'; exception when others then assert sqlerrm like 'MARKET_DAILY%', sqlerrm; end;
end $$;
-- 6. 未成年沒有監護人同意 → 不能提現
reset test.uid;
select public.warmth_admin_guardian('00000000-0000-0000-0000-00000000000c', true, null);
select public.warmth_market_record_sale('ali-9',null,'00000000-0000-0000-0000-00000000000c','b','筆刷','brush','alipay',10000,now() - interval '8 days','manual');
set local test.uid = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  begin perform public.warmth_creator_withdraw(5000); assert false, 'guardian'; exception when others then assert sqlerrm like 'MARKET_GUARDIAN%', sqlerrm; end;
end $$;
-- 7. RLS：創作者 c 看不到 a 的訂單
reset test.uid;
grant usage on schema public to authenticated; grant select on all tables in schema public to authenticated;  -- Supabase 預設就有
set local test.uid = '00000000-0000-0000-0000-00000000000c';
set local role authenticated;
do $$ begin assert (select count(*) from public.warmth_market_orders) = 1, 'rls own only'; end $$;
reset role;
-- 8. 退回提現 → 錢回來
reset test.uid;
select public.warmth_admin_withdrawal((select id from public.warmth_creator_withdrawals limit 1), 'rejected', 0, '測試');
do $$ begin assert (public.warmth_creator__balance('00000000-0000-0000-0000-00000000000a')->>'available_fen')::bigint = 15840 - 1687 + 1470, 'withdraw back'; end $$;
\echo '✓ 資料庫測試全部通過'
rollback;

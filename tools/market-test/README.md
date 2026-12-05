# 創作者商城測試

## 分潤引擎（不需要任何服務）

```
node tools/market-test/run.js
```

驗證擁有者 2026-12-05 給的範例數字（¥30／iOS 25%／抽成 30% → 渠道 ¥7.50、創作者 ¥15.75、平台 ¥6.75；各渠道新版收益整張表；06 完整計算器的預設值），加上加總守恆、退款、取低抽成、提現規則。

## 資料庫（本機 Postgres 16）

需要一個空的資料庫，先放 Supabase 的替身，再套兩份 migration，最後跑 `db.sql`（整段包在 transaction 裡，跑完會 rollback）：

```sql
-- stub.sql：Supabase 的 auth 與角色替身
create schema auth; create table auth.users(id uuid primary key, email text);
create role anon; create role authenticated; create role service_role;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
```

```
psql -d t -f stub.sql
psql -d t -f supabase/migrations/20261202_warmth_billing.sql
psql -d t -f supabase/migrations/20261213_warmth_creator_market.sql
psql -d t -f tools/market-test/db.sql      # 最後一行印出「✓ 資料庫測試全部通過」
```

-- 餘溫 WARMTH · 營運後台「送虹幣／會員／素材」同一個操作只做一次（2026-12-09 審計 M5）
--
-- 為什麼：/admin/grant 以前沒有操作編號。按兩下、網路斷掉後再按一次，就會送兩次虹幣、會員天數疊兩倍，也沒有紀錄是誰送的。
--
-- 做法：營運後台每打開一次表單就產生一個操作編號（ref），送出時一起帶上。
--   llm 先在這張表記下 ref（誰、送什麼、備註），記得進去才真的送；同一個 ref 第二次進來就回 { ok, dup: true }，什麼都不做。
--   送到一半失敗：llm 會把這筆刪掉，同一個 ref 可以再試。
--   虹幣明細的 ref 寫成「grant:<操作編號>」，再加一個唯一索引擋著（萬一 llm 漏掉檢查也不會重複進帳）。
-- 只加一張表和一個索引，不動既有資料（以前送的虹幣 ref 是空的，不受影響）。可以重複執行。

create table if not exists public.warmth_admin_grants (
  ref         text primary key check (ref ~ '^[A-Za-z0-9_-]{8,64}$'),   -- 營運後台產生的操作編號
  user_id     uuid not null,
  what        text not null,                                           -- coins:500／member:plus:month:30／pass:plus／item:brush-butter
  note        text,
  by_name     text,                                                    -- 營運填的名字（x-admin-name，可以空著）
  created_at  timestamptz not null default now()
);
create index if not exists warmth_admin_grants_user on public.warmth_admin_grants(user_id, created_at desc);
alter table public.warmth_admin_grants enable row level security;
revoke all on public.warmth_admin_grants from public, anon, authenticated;

create unique index if not exists warmth_coin_tx_grant_ref on public.warmth_coin_tx(user_id, ref) where kind = 'grant' and ref like 'grant:%';

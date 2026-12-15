-- Optional online index for the existing wallet history. Run this one
-- statement outside a transaction on a provisioned database after billing.
-- Verify indisvalid and disk capacity before and after a concurrent build.
create index concurrently if not exists warmth_wallet_recent
  on public.warmth_coin_tx(user_id, id desc);

-- 註銷帳號的排程：每小時叫一次 account/sweep，把滿 10 天的帳號真的刪掉。可以重複執行。
-- 先後順序：
--   1. supabase/sql/push.sql（會開 pg_cron、pg_net，並在 Vault 產生排程密語 warmth_cron_secret）
--   2. supabase/migrations/20261222、20270505、20270506
--   3. 部署 Edge Function「account」
--   4. 這一份
-- 沒有跑這一份也不會永遠不刪：有人打開註銷頁時，函式會順便檢查，只是不準時。
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'warmth_cron_secret') then raise exception '請先執行 supabase/sql/push.sql'; end if;
end $$;
select cron.unschedule(jobid) from cron.job where jobname = 'warmth-account-sweep';
select cron.schedule('warmth-account-sweep', '9 * * * *', $cron$
  select net.http_post(
    url := 'https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/account/sweep',
    headers := jsonb_build_object('content-type', 'application/json', 'x-warmth-cron',
      (select decrypted_secret from vault.decrypted_secrets where name = 'warmth_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000)
  where exists (select 1 from public.warmth_account_closings where due_at <= now())
$cron$);
-- 檢查：下面應該有一列；還沒到期的帳號數與最近一筆到期日
select jobname, schedule, active from cron.job where jobname = 'warmth-account-sweep';
select count(*) as waiting, min(due_at) as next from public.warmth_account_closings;

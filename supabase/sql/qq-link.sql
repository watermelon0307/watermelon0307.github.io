-- Self-contained, opt-in scheduler for the hosted Warmth QQ gateway.
-- Keep the database queue free: qq-link accepts quickly and holds the connection at the edge.
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'warmth_qq_wake') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'warmth_qq_wake', 'QQ 連線排程專用，無管理或發訊權限');
  end if;
end $$;

create or replace function public.warmth_qq_wake_digest() returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to(decrypted_secret, 'UTF8')), 'hex')
    from vault.decrypted_secrets where name = 'warmth_qq_wake';
$$;
revoke all on function public.warmth_qq_wake_digest() from public, anon, authenticated;
grant execute on function public.warmth_qq_wake_digest() to service_role;

-- A named job updates in place. No request credentials in cron.job / cron.job_run_details.
select cron.schedule('warmth-qq-link', '* * * * *', $job$
  select net.http_post(
    url := 'https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/qq-link',
    headers := jsonb_build_object('content-type','application/json','x-qq-wake',
      (select decrypted_secret from vault.decrypted_secrets where name = 'warmth_qq_wake')),
    body := '{}'::jsonb, timeout_milliseconds := 12000);
$job$);
notify pgrst, 'reload schema';

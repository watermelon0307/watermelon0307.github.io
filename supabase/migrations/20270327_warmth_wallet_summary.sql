-- Balance-only reads for the desktop, profile and dream menu. No new
-- wallet, transaction table, fees or credits. Existing ledger routines
-- remain solely responsible for expiry and for returning voice holds.
begin;
set local lock_timeout='3s';
create or replace function public.warmth_wallet_summary(p_user uuid, p_today boolean)
returns json language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare
  bal json;
  spent bigint;
begin
  if p_user is null then raise exception 'WALLET_INVALID'; end if;
  -- Keep the same wallet lock and order as warmth_wallet_snapshot.
  -- Neither a new debit nor a second recovery can interleave the two
  -- values while this transaction owns the wallet row.
  perform public.warmth_voice_recover(p_user);
  bal := public.warmth_wallet_view(p_user);
  if p_today then
    spent := public.warmth_rc_since(p_user,
      date_trunc('day', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei');
  end if;
  return json_build_object('balance',bal,'rcToday',spent);
end $$;

revoke all on function public.warmth_wallet_summary(uuid,boolean) from public, anon, authenticated;
grant execute on function public.warmth_wallet_summary(uuid,boolean) to service_role;
commit;

-- One shared budget across QQ DMs and all QQ groups, independent of app wallets.
-- Store only an opaque request digest. No text, QQ identifiers, API keys or role data.
create table if not exists public.warmth_qq_ai_calls (
  request_id text primary key check (request_id ~ '^[0-9a-f]{64}$'),
  used_on date not null
);
alter table public.warmth_qq_ai_calls enable row level security;
revoke all on public.warmth_qq_ai_calls from public, anon, authenticated;

create or replace function public.warmth_qq_ai_slot(p_id text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  daily_limit constant integer := 100;
  today date := (now() at time zone 'Asia/Taipei')::date;
begin
  if p_id is null or p_id !~ '^[0-9a-f]{64}$' then raise exception 'invalid request'; end if;
  -- Serialize count + insert across cold starts and concurrent groups.
  -- Both numbers are the original lock identity, independent of the daily limit.
  perform pg_advisory_xact_lock(7765307, 50);
  if exists(select 1 from public.warmth_qq_ai_calls where request_id = p_id) then return 'duplicate'; end if;
  if (select count(*) from public.warmth_qq_ai_calls where used_on = today) >= daily_limit then return 'limit'; end if;
  insert into public.warmth_qq_ai_calls(request_id, used_on) values (p_id, today);
  delete from public.warmth_qq_ai_calls where used_on < today - 1;
  return 'reserved';
end $$;
revoke all on function public.warmth_qq_ai_slot(text) from public, anon, authenticated;
grant execute on function public.warmth_qq_ai_slot(text) to service_role;
notify pgrst, 'reload schema';

-- Apply after 20261228, before deploying the corresponding llm function.
-- No prompt, audio, model, token or credentials in these receipts. The
-- immutable wallet history is the durable deduplication key.
begin;

create table if not exists public.warmth_voice_reservations (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  chars integer not null check (chars between 1 and 800),
  rc bigint not null check (rc > 0),
  state text not null default 'reserved' check (state in ('reserved','complete','returned')),
  started_at timestamptz not null default now(),
  deadline timestamptz not null default (clock_timestamp() + interval '5 minutes'),
  settled_at timestamptz,
  primary key (user_id, request_id)
);
alter table public.warmth_voice_reservations enable row level security;
revoke all on public.warmth_voice_reservations from public, anon, authenticated;
create index if not exists warmth_voice_user_day
  on public.warmth_voice_reservations(user_id, started_at);
create index if not exists warmth_voice_pending
  on public.warmth_voice_reservations(user_id, deadline) where state = 'reserved';

-- One aggregate for the daily spending guard, packs, and the displayed usage.
-- Refunding an old debit cannot reduce the amount spent today.
create or replace function public.warmth_rc_since(p_user uuid, p_since timestamptz)
returns bigint language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select greatest(0, coalesce(-sum(tx.amount), 0))::bigint
  from public.warmth_coin_tx tx
  where tx.user_id = p_user and tx.created_at >= p_since
    and (tx.kind in ('spend','chat','voice','qpack')
       or (tx.kind = 'refund' and exists (
          select 1 from public.warmth_coin_tx charge
          where charge.user_id = p_user and charge.ref = tx.ref and charge.amount < 0
            and charge.kind in ('spend','chat','voice','qpack') and charge.created_at >= p_since
       )))
$$;

-- One snapshot for the existing daily and monthly checks. Unlike fetching
-- individual orders this does not depend on the PostgREST row limit.
create or replace function public.warmth_cash_periods(p_user uuid, p_day timestamptz, p_month timestamptz)
returns json language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select json_build_object(
    'day_cny', coalesce(sum(amount_cny) filter (where created_at >= p_day),0),
    'month_cny', coalesce(sum(amount_cny) filter (where created_at >= p_month),0)
  )
  from public.warmth_orders
  where user_id=p_user and created_at>=least(p_month,p_day) and method<>'coins'
    and status<>'cancelled' and (status<>'pending' or created_at>now()-interval '35 minutes')
$$;

-- An unavailable/stale service-side read must not relax a saved cap. A
-- stricter in-flight value also remains in force until the request ends.
create or replace function public.warmth_rc_limit(p_user uuid, p_requested bigint)
returns bigint language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select least(case when p_requested>0 then p_requested end, (
    select nullif((caps->>'day_rc')::bigint,0) from public.warmth_caps where user_id=p_user
  ))
$$;

-- Keep the existing signatures, wallet row locks, bonus split, and pack
-- rules. Both spend paths must observe the same total after acquiring the
-- lock, including concurrent voice reservations.

create or replace function public.warmth_coins_spend(p_user uuid, p_amount bigint, p_kind text, p_ref text, p_note text, p_cap bigint default null, p_since timestamptz default null)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c bigint; b bigint; dl bigint; used bigint; take_b bigint; take_d bigint; v bigint;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  perform public.warmth_daily_expire(p_user);
  select coins, bonus, daily into c, b, dl from warmth_wallets where user_id = p_user for update;
  if c is null then return json_build_object('ok', false, 'coins', 0); end if;
  if p_ref is not null and exists (select 1 from warmth_coin_tx where user_id = p_user and ref = p_ref and amount < 0) then
    return json_build_object('ok', true, 'dup', true, 'coins', c);
  end if;
  if c < p_amount then return json_build_object('ok', false, 'coins', c); end if;
  p_cap := public.warmth_rc_limit(p_user,p_cap);
  if p_cap is not null and p_cap > 0 then
    used := public.warmth_rc_since(p_user,coalesce(p_since, date_trunc('day', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei'));
    if used + p_amount > p_cap then return json_build_object('ok', false, 'cap', true, 'coins', c, 'used', used); end if;
  end if;
  take_b := least(b, p_amount);
  take_d := least(dl, take_b);
  update warmth_wallets set coins = coins - p_amount, bonus = bonus - take_b, daily = daily - take_d, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, daily, balance, kind, ref, note) values (p_user, -p_amount, -take_b, -take_d, v, p_kind, p_ref, p_note);
  return json_build_object('ok', true, 'coins', v, 'bonus_used', take_b, 'daily_used', take_d);
end $$;

create or replace function public.warmth_qpack_buy(p_user uuid, p_n integer, p_rc bigint, p_ref text, p_note text, p_cap bigint default null, p_since timestamptz default null)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c bigint; b bigint; used bigint; v bigint; q integer;
begin
  if p_n <= 0 or p_rc <= 0 or p_ref is null or p_ref = '' then raise exception 'bad pack'; end if;
  insert into warmth_wallets(user_id, coins, bonus) values (p_user, 0, 0) on conflict (user_id) do nothing;
  select coins, bonus into c, b from warmth_wallets where user_id = p_user for update;
  if exists (select 1 from warmth_qpack_tx where user_id = p_user and ref = p_ref and kind = 'buy') then
    select balance into q from warmth_qpacks where user_id = p_user;
    return json_build_object('ok', true, 'dup', true, 'coins', c, 'paid', c - b, 'pack', coalesce(q, 0));
  end if;
  if c - b < p_rc then return json_build_object('ok', false, 'coins', c, 'paid', c - b, 'need', p_rc); end if;
  p_cap := public.warmth_rc_limit(p_user,p_cap);
  if p_cap is not null and p_cap > 0 then
    used := public.warmth_rc_since(p_user,coalesce(p_since, date_trunc('day', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei'));
    if used + p_rc > p_cap then return json_build_object('ok', false, 'cap', true, 'coins', c, 'paid', c - b, 'used', used); end if;
  end if;
  update warmth_wallets set coins = coins - p_rc, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, balance, kind, ref, note) values (p_user, -p_rc, 0, v, 'qpack', p_ref, p_note);
  insert into warmth_qpacks(user_id, balance) values (p_user, p_n)
    on conflict (user_id) do update set balance = warmth_qpacks.balance + p_n, updated_at = now() returning balance into q;
  insert into warmth_qpack_tx(user_id, amount, balance, kind, ref, note) values (p_user, p_n, q, 'buy', p_ref, p_note);
  return json_build_object('ok', true, 'coins', v, 'paid', v - b, 'pack', q);
end $$;

-- A newly claimed daily bonus must not revive yesterday's expired
-- portion of a debit when an interrupted request is reconciled.
create or replace function public.warmth_coins_refund(p_user uuid, p_ref text, p_amount bigint, p_note text)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare spent bigint; spent_b bigint; spent_d bigint; back bigint; back_b bigint; back_d bigint;
        r bigint; rb bigint; rd bigint; rd_ok bigint; dd date; v bigint;
begin
  if p_amount <= 0 or p_ref is null then raise exception 'bad refund'; end if;
  perform 1 from warmth_wallets where user_id = p_user for update;
  select coalesce(-sum(amount), 0), coalesce(-sum(bonus), 0), coalesce(-sum(daily), 0) into spent, spent_b, spent_d from warmth_coin_tx where user_id = p_user and ref = p_ref and amount < 0;
  select coalesce(sum(amount), 0), coalesce(sum(bonus), 0), coalesce(sum(daily), 0) into back, back_b, back_d from warmth_coin_tx where user_id = p_user and ref = p_ref and kind = 'refund';
  r := least(p_amount, spent - back);
  if r <= 0 then select coins into v from warmth_wallets where user_id = p_user; return json_build_object('ok', false, 'refunded', 0, 'coins', coalesce(v, 0)); end if;
  rb := least(greatest(0, r - ((spent - spent_b) - (back - back_b))), spent_b - back_b);
  rd := least(greatest(0, rb - ((spent_b - spent_d) - (back_b - back_d))), spent_d - back_d);
  select daily_day into dd from warmth_wallets where user_id = p_user;
  rd_ok := case when rd > 0 and dd = (now() at time zone 'Asia/Taipei')::date
    and exists (select 1 from warmth_coin_tx where user_id = p_user and ref = p_ref and daily < 0
      and (created_at at time zone 'Asia/Taipei')::date = dd)
    then rd else 0 end;
  update warmth_wallets set coins = coins + r - (rd - rd_ok), bonus = bonus + rb - (rd - rd_ok), daily = daily + rd_ok, updated_at = now() where user_id = p_user returning coins into v;
  insert into warmth_coin_tx(user_id, amount, bonus, daily, balance, kind, ref, note) values (p_user, r, rb, rd, v, 'refund', p_ref, p_note);
  if rd > rd_ok then   -- 簽到虹幣已過期：帳面上補一筆作廢，錢包不還
    insert into warmth_coin_tx(user_id, amount, bonus, daily, balance, kind, ref, note) values (p_user, -(rd - rd_ok), -(rd - rd_ok), 0, v, 'expire', 'expire:' || to_char(dd, 'YYYY-MM-DD') || ':refund', '每日簽到虹幣過期（退回的部分）');
  end if;
  return json_build_object('ok', true, 'refunded', r - (rd - rd_ok), 'coins', v);
end $$;

-- All operations acquire the wallet lock before any reservation row. Only
-- the service can settle, with the authenticated user and the exact receipt.
create or replace function public.warmth_voice_finish(p_user uuid, p_request uuid, p_complete boolean)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  job public.warmth_voice_reservations%rowtype;
  balance_now bigint;
  token text := 'voice:' || p_request::text;
  restored json;
begin
  if p_user is null or p_request is null or p_complete is null then raise exception 'VOICE_INVALID'; end if;
  select coins into balance_now from public.warmth_wallets where user_id=p_user for update;
  select * into job from public.warmth_voice_reservations
    where user_id=p_user and request_id=p_request for update;
  if not found then return json_build_object('ok',false,'state','missing'); end if;
  if job.state <> 'reserved' then
    return json_build_object('ok',true,'state',job.state,'dup',true,'coins',balance_now);
  end if;
  if p_complete and job.deadline > clock_timestamp() then
    job.state := 'complete';
  else
    restored := public.warmth_coins_refund(p_user,token,job.rc,'語音未完成，退回');
    if (restored->>'ok')::boolean is not true and not exists (
      select 1 from public.warmth_coin_tx
        where user_id=p_user and ref=token and kind='refund'
        having sum(amount) >= job.rc
    ) then raise exception 'VOICE_REFUND_UNCONFIRMED'; end if;
    balance_now := (restored->>'coins')::bigint;
    job.state := 'returned';
  end if;
  update public.warmth_voice_reservations set state=job.state, settled_at=clock_timestamp()
    where user_id=p_user and request_id=p_request;
  return json_build_object('ok',true,'state',job.state,'coins',balance_now);
end $$;

-- Bound work on the next wallet view or voice request. A dead worker
-- cannot keep a permanent debit. An account with no further traffic can
-- also be reconciled by the service calling this same RPC.
create or replace function public.warmth_voice_recover(p_user uuid)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare job record; released int := 0; pending int;
begin
  if p_user is null then raise exception 'VOICE_INVALID'; end if;
  perform 1 from public.warmth_wallets where user_id=p_user for update;
  for job in select request_id from public.warmth_voice_reservations
    where user_id=p_user and state='reserved' and deadline<=now()
    order by deadline limit 24 loop
    perform public.warmth_voice_finish(p_user,job.request_id,false);
    released := released + 1;
  end loop;
  select count(*) into pending from public.warmth_voice_reservations
    where user_id=p_user and state='reserved';
  return json_build_object('released',released,'pending',pending);
end $$;

create or replace function public.warmth_voice_begin(p_user uuid, p_request uuid, p_amount bigint, p_chars integer,
  p_daily integer, p_cap bigint)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  since_at timestamptz := date_trunc('day', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei';
  token text := 'voice:' || p_request::text;
  spent json;
  seen text;
  used bigint;
  balance_now bigint;
begin
  if p_user is null or p_request is null or coalesce(p_amount,0)<=0
     or coalesce(p_chars,0) not between 1 and 800 or coalesce(p_daily,0)<=0 then
    raise exception 'VOICE_INVALID';
  end if;
  perform 1 from public.warmth_wallets where user_id=p_user for update;
  if not found then return json_build_object('ok',false,'coins',0); end if;
  perform public.warmth_voice_recover(p_user);
  -- Drop only finalized transient metadata. The debit and any refund stay
  -- in the wallet, so even a replay older than seven days is recognized.
  delete from public.warmth_voice_reservations v where v.user_id=p_user and v.request_id in (
    select old.request_id from public.warmth_voice_reservations old
      where old.user_id=p_user and old.started_at<now()-interval '7 days' and old.state<>'reserved'
      order by old.started_at limit 64
  );
  select state into seen from public.warmth_voice_reservations
    where user_id=p_user and request_id=p_request;
  if seen is not null or exists (
    select 1 from public.warmth_coin_tx where user_id=p_user and ref=token and amount<0
  ) then
    select coins into balance_now from public.warmth_wallets where user_id=p_user;
    return json_build_object('ok',false,'dup',true,'state',coalesce(seen,'archived'),'coins',balance_now);
  end if;
  select coalesce(sum(chars),0) into used from public.warmth_voice_reservations
    where user_id=p_user and started_at>=since_at and state in ('reserved','complete');
  if used+p_chars>p_daily then
    return json_build_object('ok',false,'quota',true,'remaining',greatest(0,p_daily-used));
  end if;
  spent := public.warmth_coins_spend(p_user,p_amount,'voice',token,'官方語音',p_cap,since_at);
  if (spent->>'ok')::boolean is not true or (spent->>'dup')::boolean is true then return spent; end if;
  insert into public.warmth_voice_reservations(user_id,request_id,chars,rc)
    values(p_user,p_request,p_chars,p_amount);
  return json_build_object('ok',true,'state','reserved','coins',(spent->>'coins')::bigint,
    'remaining',p_daily-used-p_chars);
end $$;

-- A wallet read reconciles expired holds, expires the old daily bonus and
-- then reads the displayed balance and visible ledger together. A concurrent
-- wallet change takes the same row lock. Do not expose raw order details.
create or replace function public.warmth_wallet_snapshot(p_user uuid, p_limit integer)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  recovery json;
  wallet json;
  current_month timestamptz := date_trunc('month',now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei';
begin
  if p_user is null then raise exception 'WALLET_INVALID'; end if;
  recovery := public.warmth_voice_recover(p_user);
  wallet := public.warmth_wallet_view(p_user);
  return json_build_object(
    'voiceRecovery',recovery,
    'balance',wallet,
    'month',public.warmth_coin_month(p_user,current_month),
    'tx',coalesce((
      select json_agg(x) from (
        -- Start at this user's latest id. The optional wallet-recent-index
        -- allows the bound to be read without walking other users' history.
        select amount, bonus, balance, kind, ref, note, created_at
        from public.warmth_coin_tx where user_id=p_user
          and id <= (select max(id) from public.warmth_coin_tx where user_id=p_user)
        order by id desc limit greatest(40,least(coalesce(p_limit,40),200))
      ) x
    ),'[]'::json),
    'welcomeClaimed',exists(select 1 from public.warmth_coin_tx where user_id=p_user and kind='welcome'),
    'paidSkus',coalesce((
      select json_agg(distinct sku) from public.warmth_orders
      where user_id=p_user and kind='coins' and status='paid'
    ),'[]'::json)
  );
end $$;

revoke all on function public.warmth_wallet_snapshot(uuid,integer) from public, anon, authenticated;
grant execute on function public.warmth_wallet_snapshot(uuid,integer) to service_role;
revoke all on function public.warmth_rc_limit(uuid,bigint) from public, anon, authenticated;
revoke all on function public.warmth_cash_periods(uuid,timestamptz,timestamptz) from public, anon, authenticated;
revoke all on function public.warmth_rc_since(uuid,timestamptz) from public, anon, authenticated;
revoke all on function public.warmth_voice_begin(uuid,uuid,bigint,integer,integer,bigint) from public, anon, authenticated;
revoke all on function public.warmth_voice_finish(uuid,uuid,boolean) from public, anon, authenticated;
revoke all on function public.warmth_voice_recover(uuid) from public, anon, authenticated;
grant execute on function public.warmth_cash_periods(uuid,timestamptz,timestamptz) to service_role;
grant execute on function public.warmth_rc_since(uuid,timestamptz) to service_role;
grant execute on function public.warmth_voice_begin(uuid,uuid,bigint,integer,integer,bigint) to service_role;
grant execute on function public.warmth_voice_finish(uuid,uuid,boolean) to service_role;
grant execute on function public.warmth_voice_recover(uuid) to service_role;
commit;

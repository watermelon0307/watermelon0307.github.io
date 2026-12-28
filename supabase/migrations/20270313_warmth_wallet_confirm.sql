-- One user confirmation, one coin deduction and one entitlement.
-- An exception (including an order insert failure) rolls the entire call back.
-- Existing orders, grants, balances and the public schema of the ledger stay intact.
create table if not exists public.warmth_wallet_confirmations (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  order_id uuid unique references public.warmth_orders(id) on delete set null,
  primary key (user_id, request_id)
);
alter table public.warmth_wallet_confirmations enable row level security;
revoke all on table public.warmth_wallet_confirmations from public, anon, authenticated, service_role;

-- Pricing, plan duration, capacity and caps are taken from the trusted
-- service catalogue. No client role is allowed to invoke this function.
create or replace function public.warmth_wallet_confirm(
  p_user uuid, p_request uuid, p_kind text, p_sku text, p_title text,
  p_cny numeric, p_amount bigint, p_code text, p_cap bigint, p_since timestamptz,
  p_days integer, p_mb integer
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_balance bigint;
  v_order uuid;
  v_previous public.warmth_orders%rowtype;
  v_debit jsonb;
  v_level text;
  v_start timestamptz;
  v_now timestamptz := now();
begin
  if p_user is null or p_request is null or p_kind is null or p_kind not in ('item','member','pass','space')
     or coalesce(length(p_sku),0) not between 1 and 200 or coalesce(length(p_title),0) not between 1 and 512
     or p_cny is null or not (p_cny > 0 and p_cny < 100000000) or p_cny <> round(p_cny,2)
     or p_amount is null or p_amount <= 0 or p_since is null
     or p_code is null or p_code !~ '^W[A-Z2-9]{7}$' then
    raise exception 'invalid wallet confirmation' using errcode = '22023';
  end if;

  -- The same wallet row is locked by warmth_coins_spend. Check the receipt
  -- after taking it so concurrent tabs and independent workers see one result.
  select coins into v_balance from public.warmth_wallets where user_id = p_user for update;
  if not found then return jsonb_build_object('ok',false,'coins',0); end if;
  select order_id into v_order from public.warmth_wallet_confirmations
   where user_id = p_user and request_id = p_request;
  if found then
    select * into v_previous from public.warmth_orders
     where id = v_order and user_id = p_user and method = 'coins' and status = 'paid';
    if not found or v_previous.kind <> p_kind or v_previous.sku <> p_sku then
      return jsonb_build_object('ok',false,'conflict',true);
    end if;
    perform public.warmth_daily_expire(p_user);
    select coins into v_balance from public.warmth_wallets where user_id = p_user;
    return jsonb_build_object('ok',true,'dup',true,'code',v_previous.code,'title',v_previous.title,'coins',v_balance);
  end if;
  if p_kind = 'item' and exists (
    select from public.warmth_entitlements where user_id = p_user and sku = p_sku
  ) then return jsonb_build_object('ok',false,'owned',true); end if;

  v_debit := public.warmth_coins_spend(p_user,p_amount,'spend',p_code,p_title,p_cap,p_since)::jsonb;
  if v_debit->>'ok' is distinct from 'true' then return v_debit; end if;
  -- A collision with an unrelated ledger entry is not a valid receipt.
  if v_debit->>'dup' = 'true' then raise exception 'wallet order reference already in use'; end if;

  if p_kind = 'item' then
    -- Another grant racing this insert cannot turn into a second charge.
    insert into public.warmth_entitlements(user_id,sku,source) values (p_user,p_sku,'order');
  elsif p_kind = 'space' then
    if p_mb is null or p_mb <= 0 then raise exception 'invalid album size'; end if;
    perform public.warmth_album_space_grant(p_user,p_mb,30);
  else
    insert into public.warmth_members(user_id) values (p_user) on conflict (user_id) do nothing;
    if p_kind = 'pass' then
      select case when pass_tier = p_sku and pass_until > v_now then pass_until else v_now end
        into v_start from public.warmth_members where user_id = p_user for update;
      update public.warmth_members set pass_tier = p_sku, pass_from = v_start,
        pass_until = v_start + interval '24 hours', updated_at = v_now where user_id = p_user;
    else
      v_level := split_part(p_sku, ':', 1);
      if p_days is null or p_days not in (30,90,365) or v_level in ('','free') then
        raise exception 'invalid membership period';
      end if;
      select case when tier = v_level and tier_until > v_now then tier_until else v_now end
        into v_start from public.warmth_members where user_id = p_user for update;
      update public.warmth_members set tier = v_level, tier_until = v_start + p_days * interval '24 hours',
        updated_at = v_now where user_id = p_user;
    end if;
  end if;

  insert into public.warmth_orders(code,user_id,kind,sku,title,amount_cny,method,status,paid_at)
    values (p_code,p_user,p_kind,p_sku,p_title,p_cny,'coins','paid',v_now) returning id into v_order;
  insert into public.warmth_wallet_confirmations(user_id,request_id,order_id)
    values (p_user,p_request,v_order);
  return jsonb_build_object('ok',true,'dup',false,'code',p_code,'title',p_title,'coins',v_debit->'coins');
end $$;

revoke all on function public.warmth_wallet_confirm(uuid,uuid,text,text,text,numeric,bigint,text,bigint,timestamptz,integer,integer)
  from public, anon, authenticated;
grant execute on function public.warmth_wallet_confirm(uuid,uuid,text,text,text,numeric,bigint,text,bigint,timestamptz,integer,integer)
  to service_role;

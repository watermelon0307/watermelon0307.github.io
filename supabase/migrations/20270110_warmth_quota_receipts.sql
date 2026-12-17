-- V1.5 · 沿用 20261213 的額度與結算規則。相同交易編號並行到達時，
-- 先等前一筆提交再查收據，避免重複寫入或誤報額度用完。
-- 需先套用 20261213_warmth_chat_quota.sql。可重複執行，保留現有收據與餘額。

create or replace function public.warmth_consume2(p_user uuid, p_bucket text, p_cat text, p_cost integer, p_limit integer,
  p_month_prefix text, p_month_limit integer, p_charge text, p_pack boolean)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_used integer; v_month integer := 0; v_pack integer; v_src text; v_dup record;
begin
  if p_cost <= 0 then raise exception 'cost must be positive'; end if;
  if p_charge is null or p_charge = '' then raise exception 'charge id required'; end if;
  -- Serialize only requests sharing a receipt, including the first insert.
  -- Re-read after acquiring the lock so a waiter sees the committed result.
  perform pg_advisory_xact_lock(hashtextextended('warmth:charge:' || p_charge, 0));
  select * into v_dup from warmth_charges where id = p_charge for update;
  if found then
    if v_dup.user_id is distinct from p_user then
      return json_build_object('ok', false, 'conflict', true);
    end if;
    select used into v_used from warmth_usage where user_id = p_user and bucket = v_dup.bucket and cat = v_dup.cat;
    select balance into v_pack from warmth_qpacks where user_id = p_user;
    return json_build_object('ok', true, 'dup', true, 'src', v_dup.src, 'used', coalesce(v_used, 0), 'pack', coalesce(v_pack, 0));
  end if;
  -- A request just before midnight can still be uncommitted when tomorrow's
  -- first one arrives. Lock the shared monthly allowance before the daily row.
  -- Unrelated accounts, categories and months do not share this lock.
  if coalesce(p_month_limit, 0) > 0 and coalesce(p_month_prefix, '') <> '' then
    perform pg_advisory_xact_lock(hashtextextended(
      'warmth:month:' || p_user::text || ':' || p_cat || ':' || p_month_prefix, 0));
  end if;
  insert into warmth_usage(user_id, bucket, cat, used) values (p_user, p_bucket, p_cat, 0) on conflict do nothing;
  perform 1 from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat for update;   -- 同一個人同時的請求排隊
  if coalesce(p_month_limit, 0) > 0 and coalesce(p_month_prefix, '') <> '' then
    select coalesce(sum(used), 0) into v_month from warmth_usage where user_id = p_user and cat = p_cat and bucket like p_month_prefix || '%';
  end if;
  -- 「還沒到上限」看的是扣之前：最後一句比較長也讓它說完
  if (select used from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat) < p_limit
     and (coalesce(p_month_limit, 0) <= 0 or v_month < p_month_limit) then
    update warmth_usage set used = used + p_cost where user_id = p_user and bucket = p_bucket and cat = p_cat returning used into v_used;
    v_src := 'day';
  elsif p_pack then
    update warmth_qpacks set balance = balance - p_cost, updated_at = now() where user_id = p_user and balance >= p_cost returning balance into v_pack;
    if v_pack is null then
      select used into v_used from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat;
      select balance into v_pack from warmth_qpacks where user_id = p_user;
      return json_build_object('ok', false, 'used', coalesce(v_used, 0), 'month', v_month, 'pack', coalesce(v_pack, 0));
    end if;
    insert into warmth_qpack_tx(user_id, amount, balance, kind, ref, note) values (p_user, -p_cost, v_pack, 'use', p_charge, p_cat);
    v_src := 'pack';
    select used into v_used from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat;
  else
    select used into v_used from warmth_usage where user_id = p_user and bucket = p_bucket and cat = p_cat;
    select balance into v_pack from warmth_qpacks where user_id = p_user;
    return json_build_object('ok', false, 'used', coalesce(v_used, 0), 'month', v_month, 'pack', coalesce(v_pack, 0));
  end if;
  insert into warmth_charges(id, user_id, bucket, cat, cost, src) values (p_charge, p_user, p_bucket, p_cat, p_cost, v_src);
  if v_pack is null then select balance into v_pack from warmth_qpacks where user_id = p_user; end if;
  return json_build_object('ok', true, 'src', v_src, 'used', coalesce(v_used, 0), 'month', v_month + case when v_src = 'day' then p_cost else 0 end, 'pack', coalesce(v_pack, 0));
end $$;

revoke all on function public.warmth_consume2(uuid, text, text, integer, integer, text, integer, text, boolean) from public, anon, authenticated;
grant execute on function public.warmth_consume2(uuid, text, text, integer, integer, text, integer, text, boolean) to service_role;

-- 同帳號同商品序列化。保留上線前既有的重複訂單和對帳紀錄，不刪單、不額外扣款。
create index if not exists warmth_orders_limited on public.warmth_orders(user_id,kind,sku,status)
  where kind in ('bundle','item') and status in ('pending','review','paid');

create or replace function public.warmth_order_limit_guard() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare entitlement text;
begin
  if new.kind not in ('bundle','item') or new.status not in ('pending','review','paid') then return new; end if;
  if tg_op = 'UPDATE' and (new.status <> 'paid' or old.status = 'paid') then return new; end if;
  entitlement := case when new.kind = 'bundle' then 'bundle-' else '' end || new.sku;
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text || ':' || entitlement, 0));
  if exists (select 1 from public.warmth_entitlements where user_id=new.user_id and sku=entitlement)
    or exists (select 1 from public.warmth_orders where user_id=new.user_id and kind=new.kind and sku=new.sku and status='paid') then
    raise exception 'LIMIT_OWNED';
  end if;
  if tg_op = 'INSERT' and exists (select 1 from public.warmth_orders where user_id=new.user_id
    and kind=new.kind and sku=new.sku and status in ('pending','review')) then
    raise exception 'LIMIT_PENDING';
  end if;
  return new;
end $$;
drop trigger if exists warmth_order_limit on public.warmth_orders;
create trigger warmth_order_limit before insert or update of status on public.warmth_orders
  for each row execute function public.warmth_order_limit_guard();

-- 限購品走專用建單函式。資料庫尚未更新時，服務不能先建立可付款的訂單。
create or replace function public.warmth_limited_order(p_user uuid,p_code text,p_kind text,p_sku text,
  p_title text,p_price numeric,p_method text,p_channel text)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare placed timestamptz;
begin
  if p_kind not in ('item','bundle') then raise exception 'INVALID_KIND'; end if;
  insert into public.warmth_orders(user_id,code,kind,sku,title,amount_cny,method,channel)
    values(p_user,p_code,p_kind,p_sku,p_title,p_price,p_method,p_channel) returning created_at into placed;
  return json_build_object('code',p_code,'created_at',placed);
end $$;

-- 限購品的付款、權益、虹幣同一筆交易完成。舊單或取消後晚到的第二筆實付，轉待核對。
create or replace function public.warmth_limited_fulfill(p_code text, p_force boolean, p_note text, p_bundles jsonb, p_payer_key text default null)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare o public.warmth_orders; bd jsonb;
begin
  select * into o from public.warmth_orders where code=p_code and kind in ('item','bundle') for update;
  if not found then return json_build_object('ok',false,'missing',true); end if;
  if o.status='paid' then return json_build_object('ok',false,'already',true); end if;
  if not p_force and o.status not in ('pending','review') then return json_build_object('ok',false); end if;
  begin
    update public.warmth_orders set status='paid',paid_at=now(),note=left(p_note,200),
      payer_key=coalesce(p_payer_key,payer_key) where id=o.id;
    insert into public.warmth_entitlements(user_id,sku,source)
      values(o.user_id,case when o.kind='bundle' then 'bundle-' else '' end || o.sku,'order')
      on conflict do nothing;
    if not found then raise exception 'LIMIT_OWNED'; end if;
    if o.kind='bundle' then
      bd := p_bundles -> o.sku;
      if bd is null or bd->>'coins' is null or bd->'items' is null then raise exception 'UNKNOWN_BUNDLE'; end if;
      if (bd->>'coins')::bigint > 0 then
        perform public.warmth_coins_add(o.user_id,(bd->>'coins')::bigint,'topup',o.code,o.title,0);
      end if;
      insert into public.warmth_entitlements(user_id,sku,source)
        select o.user_id,value,'bundle' from jsonb_array_elements_text(bd->'items') on conflict do nothing;
    end if;
  exception when raise_exception then
    if sqlerrm <> 'LIMIT_OWNED' then raise; end if;
    if p_force then
      update public.warmth_orders set status='review',note=left('限購品重複付款，請核對退款 ' || coalesce(p_note,''),200) where id=o.id;
    end if;
    return json_build_object('ok',false,'duplicate',true);
  end;
  return json_build_object('ok',true,'order',json_build_object('code',o.code,'title',o.title));
end $$;

-- 虹幣購買永久素材也必須先取得限購資格，避免兩台裝置同時扣款。
create or replace function public.warmth_item_spend(p_user uuid,p_sku text,p_code text,p_title text,
  p_price numeric,p_cost bigint,p_cap bigint,p_since timestamptz)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r json;
begin
  insert into public.warmth_orders(user_id,kind,sku,code,title,amount_cny,method,status,paid_at)
    values(p_user,'item',p_sku,p_code,p_title,p_price,'coins','paid',now());
  r := public.warmth_coins_spend(p_user,p_cost,'spend',p_code,p_title,p_cap,p_since);
  if not coalesce((r->>'ok')::boolean,false) then raise exception 'SPEND_FAILED'; end if;
  insert into public.warmth_entitlements(user_id,sku,source) values(p_user,p_sku,'order') on conflict do nothing;
  if not found then raise exception 'LIMIT_OWNED'; end if;
  return r;
exception when raise_exception then
  if sqlerrm = 'SPEND_FAILED' then return r; end if;
  raise;
end $$;

revoke all on function public.warmth_limited_order(uuid,text,text,text,text,numeric,text,text),
  public.warmth_limited_fulfill(text,boolean,text,jsonb,text), public.warmth_item_spend(uuid,text,text,text,numeric,bigint,bigint,timestamptz) from public,anon,authenticated;
grant execute on function public.warmth_limited_order(uuid,text,text,text,text,numeric,text,text),
  public.warmth_limited_fulfill(text,boolean,text,jsonb,text), public.warmth_item_spend(uuid,text,text,text,numeric,bigint,bigint,timestamptz) to service_role;

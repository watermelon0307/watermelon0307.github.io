-- 餘溫 WARMTH · 刪除帳號（App Store／Google Play 要求能在 App 裡刪除帳號）
--
-- 給 Edge Function「account」用（supabase/functions/account/index.ts，POST /account/delete）。可以重複執行。
-- 流程（函式裡）：確認是本人、而且剛用郵箱驗證碼驗證過 → 刪掉雲端檔案（Storage）→ warmth_account_purge() → 刪掉登入帳號（auth.users）。
-- 刪掉 auth.users 這一列時，其他以帳號 id 關聯的資料（on delete cascade）會一起刪掉：
--   會員、每日額度與扣點紀錄、虹幣錢包與進出、已解鎖素材、消費上限、每日任務、身分（小號）與相關紀錄、雲端存檔清單、
--   角色庫裡自己發布的角色、對話包、通話贈送秒數、推播與捷徑收件匣的裝置、家裡電腦錄音室的工作。
-- 不刪、改成匿名保留的（會計與法律上需要留存的金流紀錄）：
--   * 已付款（或已送出付款、等確認）的訂單 warmth_orders：帳號 id 清空、付款人備註清空，只留金額、品項、時間、付款管道與編號。
--   * 創作者商城的成交、退款、帳本、提現紀錄：帳號 id 清空。創作者還有可提現餘額或提現在處理中時，不能刪除（先處理完款項）。
-- 這份把上面這些表的帳號外鍵改成「帳號刪除時設成空的」（原本是一起刪掉或擋住刪除）。

-- ---------- 訂單：帳號刪除時保留（匿名），不再跟著刪 ----------
alter table public.warmth_orders add column if not exists account_deleted_at timestamptz;
alter table public.warmth_orders alter column user_id drop not null;
do $$
declare c record;
begin
  for c in
    select con.conname from pg_constraint con
      join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any(con.conkey)
     where con.conrelid = 'public.warmth_orders'::regclass and con.contype = 'f' and a.attname = 'user_id'
       and con.conname <> 'warmth_orders_user_keep'
  loop
    execute format('alter table public.warmth_orders drop constraint %I', c.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conname = 'warmth_orders_user_keep' and conrelid = 'public.warmth_orders'::regclass) then
    alter table public.warmth_orders add constraint warmth_orders_user_keep foreign key (user_id) references auth.users(id) on delete set null;
  end if;
end $$;

-- ---------- 創作者商城（20261214）：成交與帳本保留，帳號 id 設成空的 ----------
do $$
declare t text; col text; c record; keep text;
begin
  foreach t in array array['warmth_market_orders:creator_id', 'warmth_creator_ledger:creator_id', 'warmth_creator_withdrawals:creator_id'] loop
    col := split_part(t, ':', 2); t := split_part(t, ':', 1); keep := t || '_' || col || '_keep';
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('alter table public.%I alter column %I drop not null', t, col);
    for c in
      select con.conname from pg_constraint con
        join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any(con.conkey)
       where con.conrelid = ('public.' || t)::regclass and con.contype = 'f' and a.attname = col and con.conname <> keep
    loop
      execute format('alter table public.%I drop constraint %I', t, c.conname);
    end loop;
    if not exists (select 1 from pg_constraint where conname = keep) then
      execute format('alter table public.%I add constraint %I foreign key (%I) references auth.users(id) on delete set null', t, keep, col);
    end if;
  end loop;
end $$;

-- ---------- 這個帳號在 Storage 裡的檔案（Storage 的檔案只能經過 Storage API 刪，函式拿到清單再刪） ----------
create or replace function public.warmth_account_files(p_user uuid)
returns table (bucket text, name text)
language sql stable security definer set search_path = public, storage as $$
  select o.bucket_id::text, o.name::text
    from storage.objects o
   where o.bucket_id in ('warmth-saves', 'studio')
     and o.name like p_user::text || '/%'
   order by o.bucket_id, o.name
   limit 20000;
$$;

-- ---------- 刪除前的摘要（「帳號與安全」的說明頁用：會刪掉什麼、會留下什麼） ----------
create or replace function public.warmth_account_summary(p_user uuid)
returns json
language plpgsql stable security definer set search_path = public, storage as $$
declare r json; idn int := 0; saves bigint := 0; coins bigint := 0; tier text := 'free'; paid int := 0; bal bigint := 0; pend int := 0; chars int := 0;
begin
  if p_user is null then return null; end if;
  if to_regclass('public.warmth_identities') is not null then execute 'select count(*) from public.warmth_identities where account_id = $1 and status <> ''purged''' into idn using p_user; end if;
  select coalesce(sum(nullif(o.metadata->>'size', '')::bigint), 0) into saves from storage.objects o where o.bucket_id = 'warmth-saves' and o.name like p_user::text || '/%';
  if to_regclass('public.warmth_wallets') is not null then select coalesce(max(w.coins), 0) into coins from public.warmth_wallets w where w.user_id = p_user; end if;
  if to_regclass('public.warmth_members') is not null then select coalesce(max(m.tier), 'free') into tier from public.warmth_members m where m.user_id = p_user and (m.tier_until is null or m.tier_until > now()); end if;
  select count(*) into paid from public.warmth_orders o where o.user_id = p_user and (o.paid_at is not null or o.status not in ('pending', 'cancelled', 'rejected'));
  if to_regclass('public.warmth_creator_ledger') is not null then
    execute 'select coalesce(sum(amount_fen), 0) from public.warmth_creator_ledger where creator_id = $1 and available_at <= now() + interval ''365 days''' into bal using p_user;
    execute 'select count(*) from public.warmth_creator_withdrawals where creator_id = $1 and status = ''requested''' into pend using p_user;
  end if;
  if to_regclass('public.warmth_char_library') is not null then execute 'select count(*) from public.warmth_char_library where author_id = $1' into chars using p_user; end if;
  r := json_build_object('identities', idn, 'saveBytes', saves, 'coins', coins, 'tier', tier, 'paidOrders', paid,
                         'creatorBalanceFen', bal, 'pendingWithdrawals', pend, 'sharedCharacters', chars,
                         'blocked', case when bal > 0 or pend > 0 then 'creator_balance' else null end);
  return r;
end $$;

-- ---------- 刪除資料庫裡的資料（auth.users 由函式之後用 Admin API 刪；可以重複執行） ----------
create or replace function public.warmth_account_purge(p_user uuid)
returns json
language plpgsql security definer set search_path = public as $$
declare bal bigint := 0; pend int := 0; kept int := 0; dropped int := 0;
begin
  if p_user is null then return json_build_object('ok', false, 'reason', 'no_user'); end if;
  -- 創作者還有錢沒領、或提現處理中：先不刪（款項要先處理完）
  if to_regclass('public.warmth_creator_ledger') is not null then
    execute 'select coalesce(sum(amount_fen), 0) from public.warmth_creator_ledger where creator_id = $1' into bal using p_user;
    execute 'select count(*) from public.warmth_creator_withdrawals where creator_id = $1 and status = ''requested''' into pend using p_user;
    if bal > 0 or pend > 0 then return json_build_object('ok', false, 'reason', 'creator_balance', 'balanceFen', bal, 'pendingWithdrawals', pend); end if;
  end if;

  -- 訂單：沒付款的直接刪；付過錢（或送出付款等確認）的保留、匿名
  delete from public.warmth_orders where user_id = p_user and paid_at is null and status in ('pending', 'cancelled', 'rejected');
  get diagnostics dropped = row_count;
  update public.warmth_orders set user_id = null, payer_note = null, payer_key = null, account_deleted_at = now() where user_id = p_user;
  get diagnostics kept = row_count;

  -- 創作者商城：成交與帳本保留、匿名
  if to_regclass('public.warmth_market_orders') is not null then
    execute 'update public.warmth_market_orders set buyer_id = null where buyer_id = $1' using p_user;
    execute 'update public.warmth_market_orders set creator_id = null where creator_id = $1' using p_user;
    execute 'update public.warmth_creator_ledger set creator_id = null where creator_id = $1' using p_user;
    execute 'update public.warmth_creator_withdrawals set creator_id = null where creator_id = $1' using p_user;
  end if;

  -- 錯誤回報（內容、聯絡方式、截圖都是個人資料）：刪掉
  delete from public.warmth_feedback where user_id = p_user;
  -- 第三方登入的綁定（以後有那張表才刪）
  if to_regclass('public.warmth_social_identities') is not null then
    execute 'delete from public.warmth_social_identities where user_id = $1' using p_user;
  end if;
  -- 手機簡訊的發送紀錄（20261223；只存號碼的雜湊 sha256('+'||號碼)）
  if to_regclass('public.warmth_sms_sends') is not null then
    execute 'delete from public.warmth_sms_sends where phone_hash = (select encode(sha256(convert_to(''+'' || u.phone, ''UTF8'')), ''hex'') from auth.users u where u.id = $1 and coalesce(u.phone, '''') <> '''')' using p_user;
  end if;
  -- 其他以帳號 id 關聯的表都是 on delete cascade：刪 auth.users 時一起刪
  return json_build_object('ok', true, 'keptOrders', kept, 'droppedOrders', dropped);
end $$;

-- ---------- 移除手機號（帳號與安全 → 手機號 → 移除）：要還有驗證過的郵箱可以登入 ----------
-- Supabase 的 updateUser 不能把手機號設成空的，所以由函式（service role）在這裡清掉號碼與 phone 登入方式。
create or replace function public.warmth_account_drop_phone(p_user uuid)
returns json
language plpgsql security definer set search_path = public, auth as $$
declare v_email text; v_conf timestamptz; v_phone text;
begin
  select u.email, u.email_confirmed_at, u.phone into v_email, v_conf, v_phone from auth.users u where u.id = p_user;
  if not found then return json_build_object('ok', false, 'reason', 'no_user'); end if;
  if coalesce(v_phone, '') = '' then return json_build_object('ok', true, 'already', true); end if;
  if coalesce(v_email, '') = '' or v_conf is null then return json_build_object('ok', false, 'reason', 'no_email'); end if;
  update auth.users set phone = null, phone_confirmed_at = null, phone_change = '', phone_change_token = '', phone_change_sent_at = null where id = p_user;
  delete from auth.identities where user_id = p_user and provider = 'phone';
  return json_build_object('ok', true);
end $$;

revoke all on function public.warmth_account_drop_phone(uuid) from public, anon, authenticated;
grant execute on function public.warmth_account_drop_phone(uuid) to service_role;
revoke all on function public.warmth_account_files(uuid) from public, anon, authenticated;
revoke all on function public.warmth_account_summary(uuid) from public, anon, authenticated;
revoke all on function public.warmth_account_purge(uuid) from public, anon, authenticated;
grant execute on function public.warmth_account_files(uuid) to service_role;
grant execute on function public.warmth_account_summary(uuid) to service_role;
grant execute on function public.warmth_account_purge(uuid) to service_role;

-- 營運後台看訂單時，帳號已刪除的顯示成空的郵箱（warmth_admin_orders 本來就用 left join，不用改）
notify pgrst, 'reload schema';

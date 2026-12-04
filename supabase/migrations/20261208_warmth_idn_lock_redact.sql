-- 餘溫 WARMTH · 多重身分：上鎖的身分不再把資料送到別的身分的畫面（要先跑過 20261204、20261205 兩份）
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行（可以重複執行：只新增一張表、換函式，不刪、不改任何既有資料）。
--
-- 原本的漏洞：warmth_idn_list 用 warmth_idn__j 回傳每個身分「整列」（只拿掉 pin_hash），
-- 所以拿著手機、停在別的身分的人，打開開發者工具就能讀到上鎖身分的暱稱、頭像、封面、簡介、人設、
-- 偏好設定、資料夾、專屬 ID……。私人鎖只擋住「切換進去」，擋不住「看」。
-- 其他回傳身分的函式（update、create 的冪等重送、archive、unarchive、suspend、resume、set_primary、restore）
-- 也一樣會把整列送回來；操作紀錄（audit）的 create 紀錄裡也有專屬 ID。
--
-- 這份改成：
-- * 上鎖的身分（有 PIN 或 privacy.lock = true），除非「這台裝置」已經用 PIN 解鎖，一律只回傳遮蔽過的形狀：
--     identity_id、is_primary、is_origin、status、has_pin、privacy{lock, mode}、sort、pinned、created_at、
--     deleted_at、purge_at、redacted:true；nickname、handle 是 null。
--   拿掉的：nickname、handle、avatar、cover、bio、profile、settings、folder、identity_type、
--           last_active_at、updated_at、archived_at、suspended_at、req_id、delete_reason。
--   is_origin／status 要留著：前端靠它們決定這台裝置的資料放在哪裡、目前身分還能不能用。
--   專屬 ID 也遮：它是全站唯一、之後社交功能會用來找人，看到它就等於知道這個小號是誰。
--   主身分有上鎖也一樣遮（否則 set_primary 不用 PIN 就能把上鎖的身分變成主身分，再讀出全部資料）。
--   沒上鎖的身分（包括沒上鎖的主身分）跟以前完全一樣。
-- * 「解鎖」＝這台裝置拿到的解鎖憑證（unlock token）：
--     warmth_idn_switch 切進上鎖的身分（PIN 正確）、warmth_idn_set_pin 設定／變更 PIN、warmth_idn_unlock 輸入 PIN，
--     都會回傳 unlock_token（隨機 24 bytes，伺服器只存 sha256）。前端只保存「目前身分」的那一張，
--     之後 warmth_idn_list(p_nick, p_unlock) 帶著它，那一個身分才回完整資料。
--   為什麼不用 warmth_identity_prefs.active_identity：它是整個帳號共用的，不分裝置——
--   手機 A 用 PIN 切進小號時，停在主身分的平板 B 也會跟著看到小號全部資料；這正是要擋的情況。
--   憑證綁帳號＋身分，30 天沒用就失效（每次 list 用到會延長）；變更或取消 PIN 時，這個身分所有舊憑證作廢。
--   限制：憑證放在這台裝置的 localStorage；能打開這台裝置開發者工具的人本來就讀得到這個身分在本機的聊天等資料，
--   所以憑證不會讓情況更糟。另外 update／suspend 等其他函式不收憑證，回傳的上鎖身分一律遮蔽（前端改用 list 重新整理）。
-- * warmth_idn_unlock(p_id, p_pin)：只驗 PIN、回傳完整資料與憑證，不切換。給「匯出上鎖的身分」與
--   「這台裝置重新解鎖目前身分」用。PIN 錯誤處理跟 switch 完全一樣（共用 15 分鐘 5 次的計數）。
--
-- 匯出：身分的聊天、記憶等資料只在瀏覽器（localStorage／IndexedDB），伺服器擋不住讀本機資料。
-- 伺服器能做的是：匯出裡的「身分資料」只能從 warmth_idn_unlock（要 PIN）拿到；前端匯出上鎖的身分前一律先叫它。
--
-- warmth_idn_list 多了一個參數，舊的 warmth_idn_list(text) 先 drop 掉（否則 PostgREST 遇到同名多載會選不到，PGRST203）。
-- 注意：之後如果又重跑 20261204_warmth_identities.sql，它會把舊的 list(text) 與不遮蔽的 __j 建回來，要再跑一次這份。

-- ===================== 資料表：解鎖憑證 =====================
create table if not exists public.warmth_identity_unlocks (
  token_hash   text primary key,                -- sha256(token) 的 hex；token 本身只回給前端一次
  account_id   uuid not null references auth.users(id) on delete cascade,
  identity_id  uuid not null references public.warmth_identities(identity_id) on delete cascade,
  created_at   timestamptz not null default now(),
  used_at      timestamptz not null default now(),
  expires_at   timestamptz not null
);
create index if not exists warmth_identity_unlocks_identity on public.warmth_identity_unlocks(identity_id);
create index if not exists warmth_identity_unlocks_account on public.warmth_identity_unlocks(account_id, expires_at);
alter table public.warmth_identity_unlocks enable row level security;
revoke all on public.warmth_identity_unlocks from anon, authenticated;

-- ===================== 內部小工具 =====================

-- 這個身分有沒有上鎖（有 PIN 或 privacy.lock = true）
create or replace function public.warmth_idn__locked(r public.warmth_identities) returns boolean
language sql stable set search_path = public as $$
  select r.status is distinct from 'purged' and (r.pin_hash is not null or coalesce(r.privacy->'lock' = 'true'::jsonb, false));
$$;

-- 完整資料（不含 pin_hash，改成 has_pin）：只給已經確認可以看的情況用
create or replace function public.warmth_idn__jf(r public.warmth_identities) returns jsonb
language sql stable set search_path = public as $$
  select (to_jsonb(r) - 'pin_hash') || jsonb_build_object('has_pin', r.pin_hash is not null);
$$;

-- 遮蔽過的形狀：切換清單畫一張「上鎖的身分」卡片需要的，其他都不給
create or replace function public.warmth_idn__jr(r public.warmth_identities) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'identity_id', r.identity_id, 'is_primary', r.is_primary, 'is_origin', r.is_origin, 'status', r.status,
    'has_pin', r.pin_hash is not null,
    'privacy', jsonb_build_object('lock', true, 'mode', coalesce(r.privacy->>'mode', 'private')),
    'sort', r.sort, 'pinned', r.pinned, 'created_at', r.created_at, 'deleted_at', r.deleted_at, 'purge_at', r.purge_at,
    'nickname', null, 'handle', null, 'redacted', true);
$$;

-- 回給前端的身分：上鎖的一律遮蔽（所有沿用 warmth_idn__j 的函式自動變安全）；確認解鎖過的請用 warmth_idn__jf
create or replace function public.warmth_idn__j(r public.warmth_identities) returns jsonb
language sql stable set search_path = public as $$
  select case when public.warmth_idn__locked(r) then public.warmth_idn__jr(r) else public.warmth_idn__jf(r) end;
$$;

-- 發一張解鎖憑證（呼叫前要已經驗過 PIN）。順便清掉這個帳號過期的，每個身分最多留 10 張
create or replace function public.warmth_idn__unlock_issue(p_acct uuid, p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  delete from warmth_identity_unlocks where account_id = p_acct and expires_at <= now();
  delete from warmth_identity_unlocks where token_hash in (
    select token_hash from warmth_identity_unlocks where identity_id = p_id order by used_at desc offset 9);
  insert into warmth_identity_unlocks(token_hash, account_id, identity_id, expires_at)
    values (encode(extensions.digest(v, 'sha256'), 'hex'), p_acct, p_id, now() + interval '30 days');
  return v;
end $$;

-- 憑證有效就回傳它解鎖的身分（並延長 30 天）；無效、過期、別的帳號的 → null
create or replace function public.warmth_idn__unlock_ok(p_acct uuid, p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then return null; end if;
  update warmth_identity_unlocks set used_at = now(), expires_at = now() + interval '30 days'
    where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and account_id = p_acct and expires_at > now()
    returning identity_id into v;
  return v;
end $$;

-- ===================== 給網頁叫的函式 =====================

-- 身分清單（同 20261204；多一個 p_unlock＝這台裝置的解鎖憑證，只有它解鎖的那個身分回完整資料）。
-- 回傳多一個 unlocked：憑證有效時是它解鎖的 identity_id，否則 null（前端據此丟掉失效的憑證）。
drop function if exists public.warmth_idn_list(text);
create or replace function public.warmth_idn_list(p_nick text default null, p_unlock text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); p warmth_identity_prefs; v_open uuid;
begin
  if not exists (select 1 from warmth_identities where account_id = v_acct and is_primary) then
    perform warmth_idn__lock(v_acct);
    perform warmth_idn__ensure_primary(v_acct, p_nick);
  end if;
  perform warmth_idn__purge_expired(v_acct);
  v_open := warmth_idn__unlock_ok(v_acct, p_unlock);
  select * into p from warmth_identity_prefs where account_id = v_acct;
  return jsonb_build_object(
    'identities', coalesce((select jsonb_agg(case when i.identity_id = v_open then warmth_idn__jf(i) else warmth_idn__j(i) end
                                             order by i.is_primary desc, i.pinned desc, i.sort, i.created_at)
                            from warmth_identities i where i.account_id = v_acct and i.status <> 'purged'), '[]'::jsonb),
    'purged', coalesce((select jsonb_agg(i.identity_id order by i.purged_at desc) from warmth_identities i
                        where i.account_id = v_acct and i.status = 'purged' and i.purged_at > now() - interval '60 days'), '[]'::jsonb),
    'prefs', coalesce(p.prefs, '{}'::jsonb),
    'default_identity', p.default_identity,
    'previous_identity', p.previous_identity,
    'active_identity', p.active_identity,
    'unlocked', v_open,
    'max', warmth_idn__cfg_int('idn_max', 20),
    'restore_days', warmth_idn__cfg_int('idn_restore_days', 30)
  );
end $$;

-- 切換身分（同 20261204；PIN 正確時回完整資料＋unlock_token，讓這台裝置之後的 list 看得到它）
create or replace function public.warmth_idn_switch(p_id uuid, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_acct uuid := warmth_idn__uid(); r warmth_identities; p warmth_identity_prefs;
  v_since bigint; v_fail integer; v_prev uuid; v_ok boolean := false;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status not in ('active','suspended') then raise exception 'IDN_STATUS: 這個身分目前不能切換（%）', r.status; end if;

  if coalesce((r.privacy->>'lock')::boolean, false) then
    select coalesce(max(id), 0) into v_since from warmth_identity_audit
      where identity_id = r.identity_id and action in ('pin_ok', 'set_pin');
    select count(*) into v_fail from warmth_identity_audit
      where identity_id = r.identity_id and action = 'pin_fail' and id > v_since and at > now() - interval '15 minutes';
    if v_fail >= 5 then raise exception 'IDN_PIN_LOCKED: PIN 錯誤太多次，請 15 分鐘後再試'; end if;
    if r.pin_hash is null or p_pin is null or extensions.crypt(p_pin, r.pin_hash) <> r.pin_hash then
      perform warmth_idn__log(v_acct, r.identity_id, 'pin_fail', '{}'::jsonb);
      perform set_config('response.status', '400', true);
      if v_fail + 1 >= 5 then
        return jsonb_build_object('code', 'P0001', 'details', null, 'hint', null,
          'message', 'IDN_PIN_LOCKED: PIN 錯誤太多次，請 15 分鐘後再試');
      end if;
      return jsonb_build_object('code', 'P0001', 'details', null, 'hint', jsonb_build_object('left', 5 - (v_fail + 1)),
        'message', format('IDN_PIN: PIN 不正確（還可以再試 %s 次）', 5 - (v_fail + 1)));
    end if;
    perform warmth_idn__log(v_acct, r.identity_id, 'pin_ok', '{}'::jsonb);
    v_ok := true;
  end if;

  select * into p from warmth_identity_prefs where account_id = v_acct;
  v_prev := coalesce(p.active_identity, (select identity_id from warmth_identities where account_id = v_acct and is_primary));
  update warmth_identity_prefs set
    previous_identity = case when v_prev is distinct from r.identity_id then v_prev else previous_identity end,
    active_identity = r.identity_id
  where account_id = v_acct;
  update warmth_identities set last_active_at = now() where identity_id = r.identity_id returning * into r;
  perform warmth_idn__log(v_acct, r.identity_id, 'switch', jsonb_build_object('from', v_prev));
  -- 這一次真的驗過 PIN 才回完整資料＋憑證；其他情況照 warmth_idn__j（沒上鎖＝完整，上鎖卻沒驗 PIN＝遮蔽）
  if v_ok then
    return warmth_idn__jf(r) || jsonb_build_object('unlock_token', warmth_idn__unlock_issue(v_acct, r.identity_id));
  end if;
  return warmth_idn__j(r);
end $$;

-- 設定／變更／取消 PIN（同 20261205）。舊憑證全部作廢；設定或變更時發一張新的給這台裝置（它剛證明知道 PIN，或原本沒鎖）。
create or replace function public.warmth_idn_set_pin(p_id uuid, p_pin text, p_old text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities; v_err jsonb; v_had boolean; v_tok text;
begin
  if p_pin is not null and p_pin !~ '^[0-9]{4,8}$' then raise exception 'IDN_BAD: PIN 要 4–8 位數字'; end if;
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status not in ('active','suspended','archived') then raise exception 'IDN_STATUS: 已刪除的身分不能設定 PIN'; end if;
  v_had := r.pin_hash is not null;
  v_err := warmth_idn__pin_check(v_acct, r.identity_id, r.pin_hash, p_old, 'set_pin');
  if v_err is not null then return v_err; end if;
  update warmth_identities set
    pin_hash = case when p_pin is null then null else extensions.crypt(p_pin, extensions.gen_salt('bf', 8)) end,
    privacy  = privacy || jsonb_build_object('lock', p_pin is not null)
  where identity_id = r.identity_id
  returning * into r;
  perform warmth_idn__log(v_acct, r.identity_id, 'set_pin', jsonb_build_object('set', p_pin is not null, 'had', v_had));
  delete from warmth_identity_unlocks where identity_id = r.identity_id;
  if p_pin is null then return warmth_idn__j(r); end if;
  v_tok := warmth_idn__unlock_issue(v_acct, r.identity_id);
  return warmth_idn__jf(r) || jsonb_build_object('unlock_token', v_tok);
end $$;

-- 用 PIN 解鎖（不切換）：回傳完整資料＋unlock_token。沒上鎖的身分直接回完整資料、不發憑證。
-- PIN 錯：跟 switch 一樣不 raise，HTTP 400＋錯誤形狀的 JSON（失敗紀錄要提交）。
create or replace function public.warmth_idn_unlock(p_id uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities; v_err jsonb;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if not warmth_idn__locked(r) or r.pin_hash is null then return warmth_idn__j(r); end if;
  v_err := warmth_idn__pin_check(v_acct, r.identity_id, r.pin_hash, p_pin, 'unlock');
  if v_err is not null then return v_err; end if;
  return warmth_idn__jf(r) || jsonb_build_object('unlock_token', warmth_idn__unlock_issue(v_acct, r.identity_id));
end $$;

-- 操作紀錄（同 20261204；上鎖身分的紀錄拿掉 detail 裡的專屬 ID 與類型）
create or replace function public.warmth_idn_audit(p_id uuid default null, p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid();
begin
  if p_id is not null and not exists (select 1 from warmth_identities where identity_id = p_id and account_id = v_acct) then
    raise exception 'IDN_NOT_FOUND: 找不到這個身分';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'identity_id', a.identity_id, 'action', a.action,
             'detail', case when i.identity_id is not null and warmth_idn__locked(i) then a.detail - 'handle' - 'type' - 'from_type' else a.detail end,
             'at', a.at) order by a.id desc)
    from (select * from warmth_identity_audit
          where account_id = v_acct and (p_id is null or identity_id = p_id)
          order by id desc limit greatest(1, least(coalesce(p_limit, 50), 200))) a
    left join warmth_identities i on i.identity_id = a.identity_id and i.account_id = v_acct
  ), '[]'::jsonb);
end $$;

-- ===================== 權限（跟 20261204 一樣：先全部收回，再只給該給的） =====================
do $$
declare f text;
begin
  foreach f in array array[
    'warmth_idn__locked(public.warmth_identities)', 'warmth_idn__jf(public.warmth_identities)',
    'warmth_idn__jr(public.warmth_identities)', 'warmth_idn__j(public.warmth_identities)',
    'warmth_idn__unlock_issue(uuid, uuid)', 'warmth_idn__unlock_ok(uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated, service_role', f);
  end loop;
  foreach f in array array[
    'warmth_idn_list(text, text)', 'warmth_idn_switch(uuid, text)', 'warmth_idn_set_pin(uuid, text, text)',
    'warmth_idn_unlock(uuid, text)', 'warmth_idn_audit(uuid, integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- 讓 PostgREST 重新讀函式清單（舊的 list(text) 消失、新的出現）
notify pgrst, 'reload schema';

-- 餘溫 WARMTH · 多重身分：私人鎖補強（要先跑過 20261204_warmth_identities.sql）
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行（可以重複執行：只換函式，不動資料表結構）。
--
-- 原本的漏洞：warmth_idn_set_pin(p_id, p_pin) 不用知道舊 PIN 就能取消（p_pin null）或改掉 PIN，
-- 拿到已登入裝置的人可以直接把私人鎖拆掉。另外幾條路也能繞過私人鎖：
--   * warmth_idn_update 把 privacy.lock 改成 false → 切換時就不再問 PIN
--   * warmth_idn_delete ＋ warmth_idn_purge → 把上鎖的身分刪掉、永久清除
--   * warmth_idn_create(p_clone_from) → 複製出一個「沒上鎖」的身分（前端還會把來源身分的本機資料一起複製過去）
--
-- 這份改成：身分「已經有 PIN」（pin_hash 不是 null）時，下面這些都要輸入目前的 PIN：
--   * warmth_idn_set_pin(p_id, p_pin, p_old)                    變更或取消 PIN（p_old＝目前的 PIN；本來沒有 PIN 就不用）
--   * warmth_idn_delete(p_id, p_confirm, p_reason, p_pin)       刪除
--   * warmth_idn_purge(p_id, p_confirm, p_pin)                  提前永久刪除
--   * warmth_idn_create(…, p_clone_from, p_pin)                 以它為來源複製（p_pin＝來源身分的 PIN）
--   * warmth_idn_update：有 PIN 時不能把 privacy.lock 關掉（IDN_PIN），要關請用 set_pin 取消 PIN（要輸入目前的 PIN）
-- 伺服器記不住「這次登入已經用 PIN 解鎖過」，所以就算是目前使用中的身分也一樣要輸入。
--
-- PIN 輸錯的處理跟 warmth_idn_switch 完全一樣、共用同一個計數（warmth_identity_audit 的 pin_fail／pin_ok／set_pin）：
--   15 分鐘內（上次輸對或重設 PIN 之後）錯 5 次 → IDN_PIN_LOCKED。輸錯時不 raise（raise 會把失敗紀錄回滾），
--   而是把 HTTP 狀態設成 400、回傳 {code, message:'IDN_PIN: PIN 不正確（還可以再試 N 次）', details, hint:{left}}。
--   沒有給 PIN（null／空字串）→ raise 'IDN_PIN: 請輸入目前的 PIN'，不算一次錯誤（沒有猜，不會被舊版前端白白扣次數）。
--
-- 舊的參數組合（set_pin(uuid,text)、delete(uuid,text,text)、purge(uuid,text)、create(…11 個參數)）會先 drop 掉：
-- 否則 PostgREST 遇到同名多載會「選不到」（PGRST203），而且舊的 set_pin 還能被叫到。
-- 注意：之後如果又重跑 20261204_warmth_identities.sql，它會把舊的參數組合建回來，要再跑一次這份。

-- 先把舊的參數組合拿掉（新的參數組合不受影響，重跑時這幾行什麼都不做）
drop function if exists public.warmth_idn_set_pin(uuid, text);
drop function if exists public.warmth_idn_delete(uuid, text, text);
drop function if exists public.warmth_idn_purge(uuid, text);
drop function if exists public.warmth_idn_create(text, text, text, text, text, text, text, jsonb, jsonb, jsonb, uuid);

-- 舊資料修正：有 PIN 卻沒開私人鎖的（只可能是以前用 update 關掉的）重新打開，讓「有 PIN ⇔ 有鎖」成立
update public.warmth_identities set privacy = privacy || '{"lock":true}'::jsonb
  where pin_hash is not null and status <> 'purged' and not coalesce((privacy->>'lock')::boolean, false);

-- ===================== 內部小工具：驗證身分目前的 PIN =====================
-- p_hash 是 null（沒有 PIN）→ 直接通過，回傳 null。
-- 輸對 → 記 pin_ok（計數歸零），回傳 null。
-- 輸錯 → 記 pin_fail、HTTP 400，回傳錯誤形狀的 JSON（呼叫的函式要原封不動 return 它，而且在這之前不要改任何東西）。
-- 已經鎖住／沒給 PIN → raise（不用留紀錄）。
create or replace function public.warmth_idn__pin_check(p_acct uuid, p_id uuid, p_hash text, p_pin text, p_via text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_since bigint; v_fail integer;
begin
  if p_hash is null then return null; end if;
  select coalesce(max(id), 0) into v_since from warmth_identity_audit
    where identity_id = p_id and action in ('pin_ok', 'set_pin');
  select count(*) into v_fail from warmth_identity_audit
    where identity_id = p_id and action = 'pin_fail' and id > v_since and at > now() - interval '15 minutes';
  if v_fail >= 5 then raise exception 'IDN_PIN_LOCKED: PIN 錯誤太多次，請 15 分鐘後再試'; end if;
  if p_pin is null or btrim(p_pin) = '' then raise exception 'IDN_PIN: 這個身分有上鎖，請輸入目前的 PIN'; end if;
  if extensions.crypt(p_pin, p_hash) <> p_hash then
    perform warmth_idn__log(p_acct, p_id, 'pin_fail', jsonb_build_object('via', p_via));
    perform set_config('response.status', '400', true);
    if v_fail + 1 >= 5 then
      return jsonb_build_object('code', 'P0001', 'details', null, 'hint', null,
        'message', 'IDN_PIN_LOCKED: PIN 錯誤太多次，請 15 分鐘後再試');
    end if;
    return jsonb_build_object('code', 'P0001', 'details', null, 'hint', jsonb_build_object('left', 5 - (v_fail + 1)),
      'message', format('IDN_PIN: PIN 不正確（還可以再試 %s 次）', 5 - (v_fail + 1)));
  end if;
  perform warmth_idn__log(p_acct, p_id, 'pin_ok', jsonb_build_object('via', p_via));
  return null;
end $$;

-- ===================== 給網頁叫的函式 =====================

-- 設定／變更／取消 PIN（4–8 位數字；p_pin null＝取消）。已經有 PIN 時 p_old 必須是目前的 PIN。
-- 設定時同時打開私人鎖，取消時關掉。
create or replace function public.warmth_idn_set_pin(p_id uuid, p_pin text, p_old text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities; v_err jsonb; v_had boolean;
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
  return warmth_idn__j(r);
end $$;

-- 修改身分（同 20261204；多一條：有 PIN 時不能把 privacy.lock 關掉）
create or replace function public.warmth_idn_update(p_id uuid, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_acct uuid := warmth_idn__uid(); r warmth_identities; k text; v jsonb; v_lock0 boolean;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'IDN_BAD: p_patch 必須是物件'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('handle','nickname','avatar','cover','bio','profile','privacy','settings','pinned','folder','identity_type') then
      raise exception 'IDN_BAD: 不能修改 %', k;
    end if;
  end loop;
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status not in ('active','suspended','archived') then raise exception 'IDN_STATUS: 已刪除的身分要先復原才能修改'; end if;

  if p_patch ? 'handle' then
    r.handle := warmth_idn__handle(p_patch->>'handle');
    if warmth_idn__handle_taken(r.handle, r.identity_id) then raise exception 'IDN_HANDLE_TAKEN: 這個專屬 ID 已經有人用了'; end if;
  end if;
  if p_patch ? 'nickname' then r.nickname := warmth_idn__nick(p_patch->>'nickname'); end if;
  if p_patch ? 'avatar' then r.avatar := nullif(p_patch->>'avatar', ''); end if;
  if p_patch ? 'cover'  then r.cover  := nullif(p_patch->>'cover', ''); end if;
  if p_patch ? 'bio'    then r.bio    := nullif(p_patch->>'bio', ''); end if;
  perform warmth_idn__media(r.avatar, r.cover, r.bio);
  if p_patch ? 'profile' then
    r.profile := warmth_idn__obj(warmth_idn__merge(r.profile, warmth_idn__obj(p_patch->'profile', 'profile', 65536)), 'profile', 65536);
  end if;
  if p_patch ? 'settings' then
    r.settings := warmth_idn__obj(warmth_idn__merge(r.settings, warmth_idn__obj(p_patch->'settings', 'settings', 32768)), 'settings', 32768);
  end if;
  if p_patch ? 'privacy' then
    v_lock0 := coalesce((r.privacy->>'lock')::boolean, false);
    r.privacy := warmth_idn__privacy(warmth_idn__merge(r.privacy, warmth_idn__obj(p_patch->'privacy', 'privacy', 4096)));
    if (r.privacy->>'lock')::boolean and r.pin_hash is null then raise exception 'IDN_PIN: 請先設定 PIN 再開啟私人鎖'; end if;
    if r.pin_hash is not null and v_lock0 and not (r.privacy->>'lock')::boolean then
      raise exception 'IDN_PIN: 要關掉私人鎖，請用「取消 PIN」（需要輸入目前的 PIN）';
    end if;
  end if;
  if p_patch ? 'pinned' then
    if jsonb_typeof(p_patch->'pinned') <> 'boolean' then raise exception 'IDN_BAD: pinned 必須是 true／false'; end if;
    r.pinned := (p_patch->>'pinned')::boolean;
  end if;
  if p_patch ? 'folder' then
    v := p_patch->'folder';
    if jsonb_typeof(v) = 'null' or btrim(v #>> '{}') = '' then r.folder := null;
    elsif jsonb_typeof(v) <> 'string' or char_length(btrim(v #>> '{}')) > 40 then raise exception 'IDN_BAD: 資料夾名稱最多 40 字';
    else r.folder := btrim(v #>> '{}');
    end if;
  end if;
  if p_patch ? 'identity_type' then
    k := p_patch->>'identity_type';
    if r.is_primary and k is distinct from 'main' then raise exception 'IDN_PRIMARY: 主身分的類型不能改'; end if;
    if not r.is_primary and (k is null or k not in ('daily','oc','dream','creator','anon','story','standalone')) then
      raise exception 'IDN_BAD: 身分類型不正確（main 只給主身分）';
    end if;
    r.identity_type := k;
  end if;

  begin
    update warmth_identities set
      handle = r.handle, nickname = r.nickname, avatar = r.avatar, cover = r.cover, bio = r.bio,
      profile = r.profile, privacy = r.privacy, settings = r.settings, pinned = r.pinned, folder = r.folder,
      identity_type = r.identity_type
    where identity_id = r.identity_id
    returning * into r;
  exception when unique_violation then
    raise exception 'IDN_HANDLE_TAKEN: 這個專屬 ID 已經有人用了';
  end;
  perform warmth_idn__log(v_acct, r.identity_id, 'update',
    jsonb_build_object('keys', (select jsonb_agg(x order by x) from jsonb_object_keys(p_patch) x)));
  return warmth_idn__j(r);
end $$;

-- 建立身分（同 20261204；多一個 p_pin：p_clone_from 的來源身分有 PIN 時要輸入它的 PIN）
create or replace function public.warmth_idn_create(
  p_req text, p_type text, p_handle text default null, p_nickname text default null,
  p_avatar text default null, p_cover text default null, p_bio text default null,
  p_profile jsonb default null, p_privacy jsonb default null, p_settings jsonb default null,
  p_clone_from uuid default null, p_pin text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_acct uuid := warmth_idn__uid();
  r warmth_identities; src warmth_identities;
  v_req text := nullif(btrim(coalesce(p_req, '')), '');
  v_type text; v_handle text; v_priv jsonb; v_sort integer; v_err jsonb;
begin
  if v_req is not null and char_length(v_req) > 100 then raise exception 'IDN_BAD: p_req 太長'; end if;
  perform warmth_idn__lock(v_acct);
  if v_req is not null then
    select * into r from warmth_identities where account_id = v_acct and req_id = v_req;
    if r.identity_id is not null then return warmth_idn__j(r); end if;
  end if;
  perform warmth_idn__ensure_primary(v_acct, null);

  if p_clone_from is not null then src := warmth_idn__get(v_acct, p_clone_from, false); end if;

  if warmth_idn__count(v_acct) >= warmth_idn__cfg_int('idn_max', 20) then
    raise exception 'IDN_LIMIT: 身分數量已達上限（% 個）', warmth_idn__cfg_int('idn_max', 20);
  end if;

  v_type := coalesce(nullif(btrim(coalesce(p_type, '')), ''), case when src.identity_type <> 'main' then src.identity_type end, 'daily');
  if v_type not in ('daily','oc','dream','creator','anon','story','standalone') then
    raise exception 'IDN_BAD: 身分類型不正確（main 只給主身分）';
  end if;

  if nullif(btrim(coalesce(p_handle, '')), '') is null then
    v_handle := warmth_idn__auto_handle();
  else
    v_handle := warmth_idn__handle(p_handle);
    if warmth_idn__handle_taken(v_handle, null) then raise exception 'IDN_HANDLE_TAKEN: 這個專屬 ID 已經有人用了'; end if;
  end if;

  v_priv := warmth_idn__privacy(p_privacy);
  if (v_priv->>'lock')::boolean then raise exception 'IDN_PIN: 請先設定 PIN 再開啟私人鎖'; end if;
  perform warmth_idn__media(coalesce(p_avatar, src.avatar), coalesce(p_cover, src.cover), coalesce(p_bio, src.bio));

  -- 複製上鎖的身分：要輸入來源身分的 PIN。放在其他檢查之後、新增之前：輸錯時是「回傳」不是 raise，
  -- 交易會提交，所以在這之前只能有無害的寫入（偏好列、自動補主身分）
  if src.identity_id is not null then
    v_err := warmth_idn__pin_check(v_acct, src.identity_id, src.pin_hash, p_pin, 'clone');
    if v_err is not null then return v_err; end if;
  end if;

  select coalesce(max(sort), 0) + 1 into v_sort from warmth_identities where account_id = v_acct and status <> 'purged';

  begin
    insert into warmth_identities(account_id, identity_type, handle, nickname, avatar, cover, bio, profile, privacy, settings, sort, req_id)
    values (v_acct, v_type, v_handle,
            warmth_idn__nick(coalesce(p_nickname, src.nickname)),
            nullif(coalesce(p_avatar, src.avatar), ''), nullif(coalesce(p_cover, src.cover), ''), nullif(coalesce(p_bio, src.bio), ''),
            warmth_idn__obj(coalesce(p_profile, src.profile), 'profile', 65536),
            v_priv,
            warmth_idn__obj(coalesce(p_settings, src.settings), 'settings', 32768),
            v_sort, v_req)
    returning * into r;
  exception when unique_violation then
    raise exception 'IDN_HANDLE_TAKEN: 這個專屬 ID 已經有人用了';
  end;
  perform warmth_idn__log(v_acct, r.identity_id, 'create',
    jsonb_strip_nulls(jsonb_build_object('type', v_type, 'handle', v_handle, 'clone_from', p_clone_from)));
  return warmth_idn__j(r);
end $$;

-- 刪除（同 20261204；多一個 p_pin：有 PIN 的身分要輸入目前的 PIN）
create or replace function public.warmth_idn_delete(p_id uuid, p_confirm text, p_reason text default null, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities; v_days integer; v_from text; v_err jsonb;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status not in ('active','suspended','archived') then raise exception 'IDN_STATUS: 這個身分已經刪除了'; end if;
  v_from := r.status;
  if warmth_idn__live_others(v_acct, r.identity_id) = 0 then raise exception 'IDN_LAST: 至少要留一個可以使用的身分'; end if;
  if r.is_primary then raise exception 'IDN_PRIMARY: 主身分不能刪除，請先轉移主身分'; end if;
  if btrim(coalesce(p_confirm, '')) <> r.nickname then raise exception 'IDN_CONFIRM: 請輸入這個身分的暱稱來確認'; end if;
  v_err := warmth_idn__pin_check(v_acct, r.identity_id, r.pin_hash, p_pin, 'delete');
  if v_err is not null then return v_err; end if;
  v_days := greatest(1, warmth_idn__cfg_int('idn_restore_days', 30));
  update warmth_identities set
    status = 'deleted', deleted_at = now(), purge_at = now() + make_interval(days => v_days),
    delete_reason = nullif(left(btrim(coalesce(p_reason, '')), 500), '')
  where identity_id = r.identity_id
  returning * into r;
  perform warmth_idn__unpref(v_acct, r.identity_id);
  perform warmth_idn__log(v_acct, r.identity_id, 'delete', jsonb_build_object('purge_at', r.purge_at, 'from_status', v_from));
  return jsonb_build_object('identity_id', r.identity_id, 'purge_at', r.purge_at);
end $$;

-- 提前永久刪除（同 20261204；多一個 p_pin：刪除前有 PIN 的身分要輸入那組 PIN）
create or replace function public.warmth_idn_purge(p_id uuid, p_confirm text, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := warmth_idn__uid(); r warmth_identities; v_err jsonb;
begin
  perform warmth_idn__lock(v_acct);
  r := warmth_idn__get(v_acct, p_id, true);
  if r.status <> 'deleted' then raise exception 'IDN_STATUS: 只能永久刪除已經刪除的身分'; end if;
  if btrim(coalesce(p_confirm, '')) <> r.nickname then raise exception 'IDN_CONFIRM: 請輸入這個身分的暱稱來確認'; end if;
  v_err := warmth_idn__pin_check(v_acct, r.identity_id, r.pin_hash, p_pin, 'purge');
  if v_err is not null then return v_err; end if;
  perform warmth_idn__wipe(r.identity_id);
  perform warmth_idn__log(v_acct, r.identity_id, 'purge', '{}'::jsonb);
  return jsonb_build_object('identity_id', r.identity_id, 'purged', true);
end $$;

-- ===================== 權限（跟 20261204 一樣：先全部收回，再只給該給的） =====================
do $$
declare f text;
begin
  revoke all on function public.warmth_idn__pin_check(uuid, uuid, text, text, text) from public, anon, authenticated, service_role;
  foreach f in array array[
    'warmth_idn_set_pin(uuid, text, text)', 'warmth_idn_update(uuid, jsonb)',
    'warmth_idn_create(text, text, text, text, text, text, text, jsonb, jsonb, jsonb, uuid, text)',
    'warmth_idn_delete(uuid, text, text, text)', 'warmth_idn_purge(uuid, text, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- 讓 PostgREST 重新讀函式清單（舊的參數組合消失、新的出現）
notify pgrst, 'reload schema';

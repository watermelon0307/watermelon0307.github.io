-- 餘溫 WARMTH · 雲端存檔：同一個帳號（同一個信箱）在哪台裝置登入，都是同一個人
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行（可以重複執行：只新增，不刪、不改任何既有資料表與資料）。
--
-- 為什麼需要：角色、聊天、記憶、設定原本只存在「那一台裝置的瀏覽器」裡。帳號是同一個，
-- 但換手機、換瀏覽器、清掉網站資料之後，看起來就像一個全新的人。這份存檔讓資料跟著帳號走。
--
-- 存什麼、存在哪：
-- * 檔案本體（聊天資料庫、上傳的圖片……）放在 Storage 的私人 bucket「warmth-saves」，
--   路徑一律是「<帳號 id>/<存檔範圍>/b/<內容的 sha256>[.gz]」（內容定址：同樣內容只傳一次）。
-- * 「這份存檔由哪些檔案組成」（manifest）＋摘要放在資料表 warmth_saves，一個帳號的一個範圍一列。
--   範圍 scope＝'origin'（主身分）或某個小號的 identity_id；各身分的資料本來就互相隔離，存檔也分開。
--
-- 權限：
-- * warmth_saves 開 RLS、不給任何 policy，也收回 anon／authenticated 的權限；網頁只能經過下面的
--   SECURITY DEFINER 函式（warmth_save_*），函式裡用 auth.uid() 認人，所以只碰得到自己的存檔。
-- * bucket 是私人的；storage.objects 的四條 policy 只允許登入的人讀寫「第一層資料夾＝自己的帳號 id」的物件。
-- * 沒有端對端加密：存檔內容和這個人在瀏覽器裡的資料一樣（包含他自己填的模型金鑰）。
--   專案的管理者（service role）在後台看得到檔案，請當成使用者的私人資料處理。
--
-- 版本與衝突：每次上傳都要帶「我上次看到的版本」（p_expect）。版本對不上＝別的裝置先傳了，
-- 回 SAVE_CONFLICT，前端要讓使用者選用哪一邊，不會默默蓋掉。
--
-- 錯誤：raise exception，訊息開頭是代碼。SAVE_AUTH、SAVE_BAD、SAVE_CONFLICT、SAVE_TOO_BIG
--
-- 可調的設定（warmth_config）：save_max_mb＝一個範圍的存檔最多幾 MB（預設 300）；
--                              save_max_files＝一份存檔最多幾個檔案（預設 4000）。

create table if not exists public.warmth_config (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);
alter table public.warmth_config enable row level security;
insert into public.warmth_config(key, value) values
  ('save_max_mb', '300'::jsonb),
  ('save_max_files', '4000'::jsonb)
on conflict (key) do nothing;

-- ===================== 資料表 =====================

create table if not exists public.warmth_saves (
  account_id   uuid not null references auth.users(id) on delete cascade,
  scope        text not null,                      -- 'origin' 或小號的 identity_id
  rev          bigint not null default 1,          -- 每次上傳 +1
  manifest     jsonb not null,                     -- { v, files: [{p,h,n,z}], ls: {h,n,z} }
  summary      jsonb not null default '{}'::jsonb, -- 給人看的摘要（幾個角色、幾段對話……），不含內容
  size         bigint not null default 0,          -- 檔案原始大小總和（位元組）
  device_id    text not null default '',
  device_name  text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (account_id, scope)
);
alter table public.warmth_saves enable row level security;
revoke all on public.warmth_saves from anon, authenticated;

-- ===================== 內部工具 =====================

create or replace function public.warmth_save__uid() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'SAVE_AUTH: 請先登入雲端帳號'; end if;
  return v;
end $$;

create or replace function public.warmth_save__cfg_int(p_key text, p_default integer) returns integer
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; n integer;
begin
  select value into v from public.warmth_config where key = p_key;
  if v is null then return p_default; end if;
  begin n := (v #>> '{}')::integer; exception when others then return p_default; end;
  if n is null or n < 1 then return p_default; end if;
  return n;
end $$;

-- 範圍：'origin'，或這個帳號自己的身分（有身分表才檢查；刪除中／已清除的身分不能再存）
create or replace function public.warmth_save__scope(p_acct uuid, p_scope text) returns text
language plpgsql stable security definer set search_path = public as $$
declare v text := lower(btrim(coalesce(p_scope, ''))); ok boolean;
begin
  if v = '' or v = 'origin' then return 'origin'; end if;
  if v !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'SAVE_BAD: 存檔範圍不對'; end if;
  if to_regclass('public.warmth_identities') is null then raise exception 'SAVE_BAD: 存檔範圍不對'; end if;
  execute 'select exists(select 1 from public.warmth_identities where identity_id = $1 and account_id = $2 and status in (''active'',''suspended'',''archived''))'
    into ok using v::uuid, p_acct;
  if not ok then raise exception 'SAVE_BAD: 這個身分不屬於這個帳號'; end if;
  return v;
end $$;

create or replace function public.warmth_save__j(r public.warmth_saves, p_full boolean) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'scope', r.scope, 'rev', r.rev, 'summary', r.summary, 'size', r.size,
    'device_id', r.device_id, 'device_name', r.device_name,
    'created_at', r.created_at, 'updated_at', r.updated_at
  ) || case when p_full then jsonb_build_object('manifest', r.manifest) else '{}'::jsonb end
$$;

-- manifest 的形狀檢查：路徑在自己的資料夾底下由 Storage 的 policy 管，這裡只管格式與大小
create or replace function public.warmth_save__check(p_manifest jsonb) returns bigint
language plpgsql stable security definer set search_path = public as $$
declare f jsonb; n bigint := 0; c integer := 0; lim integer := public.warmth_save__cfg_int('save_max_files', 4000);
begin
  if p_manifest is null or jsonb_typeof(p_manifest) <> 'object' then raise exception 'SAVE_BAD: 存檔清單不對'; end if;
  if jsonb_typeof(p_manifest->'files') is distinct from 'array' then raise exception 'SAVE_BAD: 存檔清單不對'; end if;
  if octet_length(p_manifest::text) > 2097152 then raise exception 'SAVE_TOO_BIG: 存檔清單太大'; end if;
  for f in select * from jsonb_array_elements(p_manifest->'files') loop
    c := c + 1;
    if c > lim then raise exception 'SAVE_TOO_BIG: 檔案太多（上限 % 個）', lim; end if;
    if jsonb_typeof(f) <> 'object' or coalesce(f->>'p', '') = '' or char_length(f->>'p') > 600
       or coalesce(f->>'h', '') !~ '^[0-9a-f]{64}$' or jsonb_typeof(f->'n') is distinct from 'number' or (f->>'n')::numeric < 0
    then raise exception 'SAVE_BAD: 存檔清單裡有格式不對的檔案'; end if;
    n := n + (f->>'n')::numeric::bigint;
  end loop;
  if p_manifest ? 'ls' and p_manifest->'ls' <> 'null'::jsonb then
    f := p_manifest->'ls';
    if jsonb_typeof(f) <> 'object' or coalesce(f->>'h', '') !~ '^[0-9a-f]{64}$' or jsonb_typeof(f->'n') is distinct from 'number' or (f->>'n')::numeric < 0
    then raise exception 'SAVE_BAD: 存檔清單裡的設定資料格式不對'; end if;
    n := n + (f->>'n')::numeric::bigint;
  end if;
  return n;
end $$;

revoke all on function public.warmth_save__uid() from public, anon, authenticated;
revoke all on function public.warmth_save__cfg_int(text, integer) from public, anon, authenticated;
revoke all on function public.warmth_save__scope(uuid, text) from public, anon, authenticated;
revoke all on function public.warmth_save__j(public.warmth_saves, boolean) from public, anon, authenticated;
revoke all on function public.warmth_save__check(jsonb) from public, anon, authenticated;

-- ===================== 給網頁用的函式 =====================

-- 讀一個範圍的存檔（沒有就回 null）
create or replace function public.warmth_save_get(p_scope text default 'origin') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_acct uuid := public.warmth_save__uid(); v_scope text; r public.warmth_saves;
begin
  v_scope := public.warmth_save__scope(v_acct, p_scope);
  select * into r from public.warmth_saves where account_id = v_acct and scope = v_scope;
  if r.account_id is null then return null; end if;
  return public.warmth_save__j(r, true);
end $$;

-- 這個帳號所有範圍的存檔（只有摘要，不含清單）
create or replace function public.warmth_save_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_acct uuid := public.warmth_save__uid();
begin
  return coalesce((select jsonb_agg(public.warmth_save__j(s, false) order by s.updated_at desc) from public.warmth_saves s where s.account_id = v_acct), '[]'::jsonb);
end $$;

-- 上傳（比對版本後才寫入）。p_expect＝我上次看到的版本；雲端還沒有存檔時傳 0。
create or replace function public.warmth_save_commit(
  p_scope text, p_expect bigint, p_manifest jsonb,
  p_summary jsonb default '{}'::jsonb, p_device_id text default '', p_device_name text default ''
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_acct uuid := public.warmth_save__uid(); v_scope text; v_size bigint; r public.warmth_saves;
  v_max bigint := public.warmth_save__cfg_int('save_max_mb', 300)::bigint * 1048576;
  v_sum jsonb := coalesce(p_summary, '{}'::jsonb);
begin
  v_scope := public.warmth_save__scope(v_acct, p_scope);
  v_size := public.warmth_save__check(p_manifest);
  if v_size > v_max then raise exception 'SAVE_TOO_BIG: 存檔太大（上限 % MB）', v_max / 1048576; end if;
  if jsonb_typeof(v_sum) <> 'object' or octet_length(v_sum::text) > 4096 then raise exception 'SAVE_BAD: 摘要格式不對'; end if;

  select * into r from public.warmth_saves where account_id = v_acct and scope = v_scope for update;
  if r.account_id is null then
    if coalesce(p_expect, 0) <> 0 then raise exception 'SAVE_CONFLICT: 雲端的存檔已經不在了'; end if;
    begin
      insert into public.warmth_saves(account_id, scope, rev, manifest, summary, size, device_id, device_name)
      values (v_acct, v_scope, 1, p_manifest, v_sum, v_size, left(coalesce(p_device_id, ''), 64), left(coalesce(p_device_name, ''), 60))
      returning * into r;
    exception when unique_violation then
      raise exception 'SAVE_CONFLICT: 另一台裝置剛剛先存檔了';
    end;
  else
    if r.rev <> coalesce(p_expect, 0) then raise exception 'SAVE_CONFLICT: 另一台裝置已經更新過雲端存檔'; end if;
    update public.warmth_saves
       set rev = r.rev + 1, manifest = p_manifest, summary = v_sum, size = v_size,
           device_id = left(coalesce(p_device_id, ''), 64), device_name = left(coalesce(p_device_name, ''), 60), updated_at = now()
     where account_id = v_acct and scope = v_scope
     returning * into r;
  end if;
  return public.warmth_save__j(r, false);
end $$;

-- 刪掉一個範圍的雲端存檔（只刪這一列；Storage 裡的檔案由前端刪）
create or replace function public.warmth_save_delete(p_scope text default 'origin') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acct uuid := public.warmth_save__uid(); v_scope text := lower(btrim(coalesce(p_scope, ''))); n integer;
begin
  if v_scope = '' then v_scope := 'origin'; end if;
  delete from public.warmth_saves where account_id = v_acct and scope = v_scope;
  get diagnostics n = row_count;
  return jsonb_build_object('deleted', n);
end $$;

revoke all on function public.warmth_save_get(text) from public, anon;
revoke all on function public.warmth_save_list() from public, anon;
revoke all on function public.warmth_save_commit(text, bigint, jsonb, jsonb, text, text) from public, anon;
revoke all on function public.warmth_save_delete(text) from public, anon;
grant execute on function public.warmth_save_get(text) to authenticated;
grant execute on function public.warmth_save_list() to authenticated;
grant execute on function public.warmth_save_commit(text, bigint, jsonb, jsonb, text, text) to authenticated;
grant execute on function public.warmth_save_delete(text) to authenticated;

-- ===================== Storage：私人 bucket，每個人只能碰自己的資料夾 =====================

insert into storage.buckets (id, name, public, file_size_limit)
values ('warmth-saves', 'warmth-saves', false, 104857600)
on conflict (id) do nothing;

drop policy if exists "warmth saves read own" on storage.objects;
drop policy if exists "warmth saves insert own" on storage.objects;
drop policy if exists "warmth saves update own" on storage.objects;
drop policy if exists "warmth saves delete own" on storage.objects;

create policy "warmth saves read own" on storage.objects for select to authenticated
  using (bucket_id = 'warmth-saves' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "warmth saves insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'warmth-saves' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "warmth saves update own" on storage.objects for update to authenticated
  using (bucket_id = 'warmth-saves' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'warmth-saves' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "warmth saves delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'warmth-saves' and (storage.foldername(name))[1] = (select auth.uid())::text);

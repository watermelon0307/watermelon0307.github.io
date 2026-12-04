-- 餘溫 WARMTH · 雲端存檔的容量上限（接在 20261206_warmth_cloud_save.sql 後面）
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行（可以重複執行：只新增或取代函式與 policy，不刪任何資料）。
--
-- 為什麼需要：20261206 只在「寫入存檔清單」時檢查大小（warmth_save_commit，一份最多 save_max_mb）。
-- 但檔案本體是先直接上傳到 Storage 再寫清單的，所以一個登入的帳號可以只上傳、不寫清單，一直往儲存區丟東西。
--
-- 這份做的事：
-- * 每個帳號在 warmth-saves 裡的總量有上限：save_quota_mb（預設 700 MB）、save_quota_files（預設 9000 個檔案）。
--   上限比一份存檔大（300 MB／4000 個），因為換新版本時，新檔案會先上傳、舊檔案等清單寫好才刪，中間會短暫同時存在；
--   同一個帳號的每個身分（小號）各自一份存檔，也算在這個總量裡。
-- * Storage 的「上傳」policy 多一個條件：帳號目前的總量還在上限內才能上傳。
--   算的是已經存好的檔案；正在上傳的這一個不算，所以最多超過「一個檔案的大小上限」（bucket 的 file_size_limit）。
-- * 新的 RPC warmth_save_usage()：回傳自己的用量與上限，前端被擋時用來說清楚「雲端空間滿了」，
--   也用來找出沒有存檔指著的身分資料夾（小號刪掉後留下的檔案），由前端刪掉（Storage 的檔案只能經過 Storage API 刪）。

insert into public.warmth_config(key, value) values
  ('save_quota_mb', '700'::jsonb),
  ('save_quota_files', '9000'::jsonb)
on conflict (key) do nothing;

-- 帳號在 warmth-saves 裡的總用量（只看自己的資料夾；name 以「帳號 id/」開頭，走 bucket_id＋name 的索引）
create or replace function public.warmth_save__usage(p_uid uuid)
returns table (files bigint, bytes bigint)
language sql stable security definer set search_path = public, storage as $$
  select count(*)::bigint, coalesce(sum(nullif(o.metadata->>'size', '')::bigint), 0)::bigint
    from storage.objects o
   where o.bucket_id = 'warmth-saves'
     and o.name like p_uid::text || '/%';
$$;

-- 還能不能再上傳（給 Storage policy 用；沒登入一律不行）
create or replace function public.warmth_save__room(p_uid uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare u record;
begin
  if p_uid is null then return false; end if;
  select * into u from public.warmth_save__usage(p_uid);
  return u.files < public.warmth_save__cfg_int('save_quota_files', 9000)
     and u.bytes < public.warmth_save__cfg_int('save_quota_mb', 700)::bigint * 1048576;
end $$;

revoke all on function public.warmth_save__usage(uuid) from public, anon, authenticated;
revoke all on function public.warmth_save__room(uuid) from public, anon;
grant execute on function public.warmth_save__room(uuid) to authenticated;   -- policy 以登入者身分執行，要能呼叫

-- 自己的用量與上限，以及哪些身分資料夾有存檔
create or replace function public.warmth_save_usage() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_acct uuid := public.warmth_save__uid(); u record;
begin
  select * into u from public.warmth_save__usage(v_acct);
  return jsonb_build_object(
    'files', u.files,
    'bytes', u.bytes,
    'max_files', public.warmth_save__cfg_int('save_quota_files', 9000),
    'max_bytes', public.warmth_save__cfg_int('save_quota_mb', 700)::bigint * 1048576,
    'scopes', coalesce((select jsonb_agg(s.scope order by s.scope) from public.warmth_saves s where s.account_id = v_acct), '[]'::jsonb)
  );
end $$;

revoke all on function public.warmth_save_usage() from public, anon;
grant execute on function public.warmth_save_usage() to authenticated;

-- 上傳 policy：自己的資料夾＋還有空間
drop policy if exists "warmth saves insert own" on storage.objects;
create policy "warmth saves insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'warmth-saves'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.warmth_save__room((select auth.uid())));

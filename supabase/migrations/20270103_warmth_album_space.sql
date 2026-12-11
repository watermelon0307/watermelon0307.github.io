-- 餘溫 WARMTH · 相簿雲端空間加購（接在 20261209_warmth_save_quota.sql 後面）
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行，或跑「後端部署」workflow（migrations 選 apply）。可以重複執行，不刪任何資料。
--
-- 相簿（os/Album.html、os/album-cloud.js）把照片備份到 warmth-saves 的 <帳號>/<身分>/album/ 底下，和雲端存檔共用帳號總量
-- （save_quota_mb，預設 700 MB）。這份讓使用者用虹幣加購空間（edge function llm 的 POST /spend，kind＝space）：
-- * warmth_album_space：每個帳號一列，extra_mb＝加購的容量、until＝到期時間。只有後端（service role）寫得進去。
-- * warmth_save__room／warmth_save_usage 改成「基本上限＋還沒到期的加購」；檔案數也跟著放寬（每 GB 多 600 個）。
-- * 到期後不會刪任何照片：只是不能再上傳新的，直到用量回到上限以下或再加購。

create table if not exists public.warmth_album_space (
  user_id uuid primary key references auth.users(id) on delete cascade,
  extra_mb integer not null default 0 check (extra_mb >= 0),
  until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.warmth_album_space enable row level security;
revoke all on public.warmth_album_space from anon, authenticated;

-- 還沒到期的加購容量（MB）
create or replace function public.warmth_save__extra_mb(p_uid uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce((select s.extra_mb from public.warmth_album_space s where s.user_id = p_uid and s.until > now()), 0);
$$;
revoke all on function public.warmth_save__extra_mb(uuid) from public, anon, authenticated;

create or replace function public.warmth_save__room(p_uid uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare u record; x integer;
begin
  if p_uid is null then return false; end if;
  select * into u from public.warmth_save__usage(p_uid);
  x := public.warmth_save__extra_mb(p_uid);
  return u.files < public.warmth_save__cfg_int('save_quota_files', 9000) + (x / 1024) * 600
     and u.bytes < (public.warmth_save__cfg_int('save_quota_mb', 700)::bigint + x) * 1048576;
end $$;
revoke all on function public.warmth_save__room(uuid) from public, anon;
grant execute on function public.warmth_save__room(uuid) to authenticated;

create or replace function public.warmth_save_usage() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_acct uuid := public.warmth_save__uid(); u record; x integer;
begin
  select * into u from public.warmth_save__usage(v_acct);
  x := public.warmth_save__extra_mb(v_acct);
  return jsonb_build_object(
    'files', u.files,
    'bytes', u.bytes,
    'max_files', public.warmth_save__cfg_int('save_quota_files', 9000) + (x / 1024) * 600,
    'max_bytes', (public.warmth_save__cfg_int('save_quota_mb', 700)::bigint + x) * 1048576,
    'extra_bytes', x::bigint * 1048576,
    'extra_until', (select s.until from public.warmth_album_space s where s.user_id = v_acct and s.until > now()),
    'scopes', coalesce((select jsonb_agg(s.scope order by s.scope) from public.warmth_saves s where s.account_id = v_acct), '[]'::jsonb)
  );
end $$;
revoke all on function public.warmth_save_usage() from public, anon;
grant execute on function public.warmth_save_usage() to authenticated;

-- 開通（只給後端用）：同容量還沒到期就接在後面；換成別的容量就從現在開始算（升級、降級都一樣）
create or replace function public.warmth_album_space_grant(p_user uuid, p_mb integer, p_days integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cur record; v_from timestamptz;
begin
  if p_user is null or p_mb is null or p_mb <= 0 or p_days is null or p_days <= 0 then raise exception 'bad args'; end if;
  select * into cur from public.warmth_album_space where user_id = p_user for update;
  v_from := case when found and cur.extra_mb = p_mb and cur.until > now() then cur.until else now() end;
  insert into public.warmth_album_space(user_id, extra_mb, until, updated_at) values (p_user, p_mb, v_from + make_interval(days => p_days), now())
  on conflict (user_id) do update set extra_mb = excluded.extra_mb, until = excluded.until, updated_at = now();
  return jsonb_build_object('extra_mb', p_mb, 'until', v_from + make_interval(days => p_days));
end $$;
revoke all on function public.warmth_album_space_grant(uuid, integer, integer) from public, anon, authenticated;

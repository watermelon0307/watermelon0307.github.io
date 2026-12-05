-- 餘溫 WARMTH · 角色庫：玩家建立角色時選「開放」，角色就放進聊天裡的「角色庫」，其他登入的玩家可以瀏覽、加入自己的聊天
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行（可以重複執行：只新增，不刪、不改任何既有資料表與資料）。
--
-- 存什麼：角色的公開資料（名字、年齡、性別、標籤、簡介、頭像網址、建立角色用的設定 persona）。
--         不存任何聊天紀錄、記憶或使用者自己的資料。「私人」角色根本不會傳上來。
--
-- 權限（RLS）：
-- * 只有登入的人（authenticated）碰得到；沒登入（anon）完全沒有權限。
-- * 讀：開放（visibility = 'public'）而且沒有被管理者藏起來（hidden = false）的角色，任何登入的人都讀得到；
--       自己上傳的（包括收回成私人的）作者自己讀得到。
-- * 新增：只能用自己的帳號（author_id = auth.uid()）。
-- * 修改、刪除：只有作者本人。hidden 欄位作者不能改（被藏起來的只有管理者能放回來）。
--
-- 分級：戀愛向（romance = true）的角色年齡一定要填、而且滿 18 歲；資料庫用 check 擋住，前端也會先擋。
--
-- 檢舉／下架：管理者在後台把 hidden 設成 true，所有人（包括作者以外的人）就看不到了。

create table if not exists public.warmth_char_library (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name  text not null default '' check (char_length(author_name) <= 40),
  visibility   text not null default 'public' check (visibility in ('public', 'private')),
  hidden       boolean not null default false,
  name         text not null check (char_length(name) between 1 and 40),
  age          integer check (age is null or age between 1 and 9999),
  gender       text not null default '' check (char_length(gender) <= 20),
  occupation   text not null default '' check (char_length(occupation) <= 60),
  tags         text[] not null default '{}' check (coalesce(array_length(tags, 1), 0) <= 12),
  intro        text not null default '' check (char_length(intro) <= 400),
  avatar       text not null default '' check (char_length(avatar) <= 200000 and (avatar = '' or avatar ~ '^(https://|data:image/(png|jpeg|webp);base64,)')),
  romance      boolean not null default false,
  persona      jsonb not null default '{}'::jsonb check (pg_column_size(persona) <= 60000),
  adds         integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- 戀愛向的角色要填年齡而且滿 18 歲
  constraint warmth_char_library_romance_adult check (not romance or (age is not null and age >= 18))
);

create index if not exists warmth_char_library_public_idx on public.warmth_char_library (created_at desc) where visibility = 'public' and not hidden;
create index if not exists warmth_char_library_author_idx on public.warmth_char_library (author_id, created_at desc);

alter table public.warmth_char_library enable row level security;
revoke all on public.warmth_char_library from anon;
grant select, insert, update, delete on public.warmth_char_library to authenticated;

drop policy if exists warmth_char_library_read on public.warmth_char_library;
create policy warmth_char_library_read on public.warmth_char_library
  for select to authenticated
  using ((visibility = 'public' and not hidden) or author_id = auth.uid());

drop policy if exists warmth_char_library_insert on public.warmth_char_library;
create policy warmth_char_library_insert on public.warmth_char_library
  for insert to authenticated
  with check (author_id = auth.uid() and not hidden and adds = 0);

drop policy if exists warmth_char_library_update on public.warmth_char_library;
create policy warmth_char_library_update on public.warmth_char_library
  for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

drop policy if exists warmth_char_library_delete on public.warmth_char_library;
create policy warmth_char_library_delete on public.warmth_char_library
  for delete to authenticated
  using (author_id = auth.uid());

-- 作者不能自己改 hidden、adds、author_id、created_at；updated_at 自動更新
create or replace function public.warmth_char_library__guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and coalesce(auth.role(), '') <> 'service_role' then
    new.hidden := old.hidden;
    if coalesce(current_setting('warmth.lib_add', true), '') <> '1' then new.adds := old.adds; end if;
    new.author_id := old.author_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists warmth_char_library_guard on public.warmth_char_library;
create trigger warmth_char_library_guard before update on public.warmth_char_library
  for each row execute function public.warmth_char_library__guard();

-- 「有幾個人加入過」：任何登入的人加入一個開放角色時 +1（只能加，不能改成任意數字）
create or replace function public.warmth_char_library_added(p_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'LIB_AUTH'; end if;
  perform set_config('warmth.lib_add', '1', true);   -- 只在這個交易裡允許改 adds
  update public.warmth_char_library set adds = adds + 1
    where id = p_id and visibility = 'public' and not hidden
    returning adds into n;
  perform set_config('warmth.lib_add', '', true);
  return coalesce(n, 0);
end $$;
revoke all on function public.warmth_char_library_added(uuid) from public, anon;
grant execute on function public.warmth_char_library_added(uuid) to authenticated;

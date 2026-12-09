-- 餘溫 WARMTH · 社群角色庫：審核漏洞與名字裡的 HTML（2026-12-09 審計 M1、H5；接在 20261224_warmth_lib_auto_review.sql 之後）
--
-- M1　審核可以被繞過、「全部改回人工審核」的開關沒有作用
--   1. 被退件（rejected）或被下架（hidden：營運下架、檢舉自動下架）的角色，作者改了公開內容重新送出時，
--      不再自動通過，要營運在後台看過。以前改一個字（版本 +1）就會被 _zauto 自動核准、重新上架。
--   2. 開關（warmth_config 的 lib_auto_review）以前永遠讀不到：觸發器用玩家的身分讀 warmth_config，
--      這張表開了 RLS 卻沒有 policy，結果永遠是「自動核准」。改用 security definer 的小函式讀（只讀這一個設定）。
--      要全部改回人工審核：
--        insert into public.warmth_config(key, value) values ('lib_auto_review', 'false'::jsonb)
--          on conflict (key) do update set value = excluded.value, updated_at = now();
--
-- H5　角色名字可以夾帶程式碼
--   名字、作者名、標籤不收 < 和 >。前端顯示的地方也都改成先跳脫；這裡是第二道防線（直接打 API 也擋）。
--   只檢查新上傳、或這次有改到的欄位：已經在架上的舊資料照常可以下架、隱藏。
--
-- 只換兩支觸發器函式、加一支小函式和一個觸發器，不動既有資料。可以重複執行。

create or replace function public.warmth_lib__auto_on() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}') <> 'false' from public.warmth_config where key = 'lib_auto_review'), true)
$$;
revoke all on function public.warmth_lib__auto_on() from public, anon;
grant execute on function public.warmth_lib__auto_on() to authenticated;

-- 跟 20261224 的一樣，只多了「退件、下架過的要人工看」與開關改用上面的小函式
create or replace function public.warmth_char_library__auto() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if new.status <> 'pending' then return new; end if;
  -- 只有「剛送出」的：新上傳，或改了公開內容（版本 +1）。收回、重新上架這些不會走到這裡變成通過
  if tg_op = 'UPDATE' and new.version = old.version then return new; end if;
  -- 被退件或被下架過的：改了內容也要營運再看一次
  if tg_op = 'UPDATE' and (old.status in ('rejected', 'hidden') or coalesce(old.hidden, false)) then return new; end if;
  if not public.warmth_lib__auto_on() then return new; end if;
  if public.warmth_lib__needs_human(new) then return new; end if;
  new.status := 'approved'; new.reject_reason := ''; new.hidden_by := '';
  new.approved_at := now(); new.reviewed_at := now();
  return new;
end $$;

-- 名字、作者名、標籤不收 < 和 >（同一個時間點的觸發器照名字排序：_guard 先整理標籤，再到這裡，最後 _zauto）
create or replace function public.warmth_lib__no_html() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.name is distinct from old.name or new.author_name is distinct from old.author_name or new.tags is distinct from old.tags then
    if coalesce(new.name, '') ~ '[<>]' or coalesce(new.author_name, '') ~ '[<>]' or coalesce(array_to_string(new.tags, ' '), '') ~ '[<>]' then
      raise exception 'LIB_TEXT: 名字、作者名、標籤不能有 < 或 >';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists warmth_char_library_nohtml on public.warmth_char_library;
create trigger warmth_char_library_nohtml before insert or update on public.warmth_char_library
  for each row execute function public.warmth_lib__no_html();

revoke all on function public.warmth_lib__no_html() from public, anon, authenticated;
revoke all on function public.warmth_char_library__auto() from public, anon, authenticated;

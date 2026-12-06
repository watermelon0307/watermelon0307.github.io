-- 餘溫 WARMTH · 社群角色庫：一般的角色自動通過、直接上架（接在 20261215_warmth_community_library.sql 之後；可以重複執行）
--
-- 以前每一位都要營運在後台按「通過」。現在：
-- * 一般的角色：上傳（或修改公開內容）送出的那一刻就自動通過、上架。
-- * 下面這幾種還是「審核中」，等營運在後台（ops/ → 角色庫審核）看過：
--     戀愛向（romance）——18 歲以上的限制要有人確認；
--     看起來像未成年（rating.minorLike）；
--     二創（fan）——可能用到別人的角色或圖片。
-- * 字詞檢查（warmth_lib__bad_text）照舊：有成人或露骨字詞的根本送不出去。
-- * 上架後照舊：3 位不同玩家檢舉會自動先下架，等營運複查。
-- * 想全部改回人工審核：warmth_config 加一筆 key = 'lib_auto_review'、value = 'false'（SQL Editor 執行：
--     insert into public.warmth_config(key, value) values ('lib_auto_review', 'false'::jsonb)
--       on conflict (key) do update set value = excluded.value, updated_at = now();）
--
-- 做法：再加一個在 guard 之後跑的觸發器（同一個時間點的觸發器照名字排序，_guard 先、_zauto 後）。
-- 只動玩家自己送出、guard 剛設成「審核中」的那一筆；營運在後台的操作（service role）不經過這裡。

create or replace function public.warmth_lib__needs_human(r public.warmth_char_library) returns boolean
language sql stable set search_path = public as $$
  select coalesce(r.romance, false)
      or coalesce(r.rating ->> 'minorLike', 'false') = 'true'
      or coalesce(r.fan, false)
$$;

create or replace function public.warmth_char_library__auto() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if new.status <> 'pending' then return new; end if;
  -- 只有「剛送出」的：新上傳，或改了公開內容（版本 +1）。收回、重新上架這些不會走到這裡變成通過
  if tg_op = 'UPDATE' and new.version = old.version then return new; end if;
  if coalesce((select value #>> '{}' from public.warmth_config where key = 'lib_auto_review'), 'true') = 'false' then return new; end if;
  if public.warmth_lib__needs_human(new) then return new; end if;
  new.status := 'approved'; new.reject_reason := ''; new.hidden_by := '';
  new.approved_at := now(); new.reviewed_at := now();
  return new;
end $$;

drop trigger if exists warmth_char_library_zauto on public.warmth_char_library;
create trigger warmth_char_library_zauto before insert or update on public.warmth_char_library
  for each row execute function public.warmth_char_library__auto();

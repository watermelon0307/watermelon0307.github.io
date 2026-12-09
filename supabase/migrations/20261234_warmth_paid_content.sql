-- 餘溫 WARMTH · 付費劇本的內容放在後端，買了才給（2026-12-09 審計 H3）
--
-- 為什麼：C008 白兔游乐园（¥28）的幕後設定、說書規則、開場、結局條件原本寫在 os/script-card.js。
-- 公開網站（GitHub Pages）會把整個倉庫都放出去，沒買的人直接打開那支 JS 就讀得到，也能改本機紀錄跳過購買。
--
-- 做法：
--   這張表只放「買了才看得到」的部分（pack：secret／rules／opening／first／endings）。公開的 JS 只留封面、簡介、世界觀、角色、狀態欄、結局名稱。
--   llm 的 GET /content?sku= 先查 warmth_entitlements 有沒有買，買了才回 pack。
--   內容不能寫進這支遷移（遷移檔一樣會被公開網站放出去）：
--     C008 用「後端部署 → paid_content: seed」從加入當時的 git commit 讀出來寫進來（不會印在紀錄裡）；
--     之後的新劇本由營運用 POST /admin/content 上傳。
-- 只有後端（service_role）讀寫，前端的 anon／authenticated 都碰不到。只加一張表和一支函式，可以重複執行。

create table if not exists public.warmth_paid_content (
  sku         text primary key check (sku ~ '^[a-z0-9-]{1,60}$'),   -- 商城商品編號（llm 的 ITEMS，cat=script）
  pack        jsonb not null check (jsonb_typeof(pack) = 'object'),
  version     integer not null default 1,                            -- 內容改過一次就加 1（App 用它判斷要不要更新快取）
  updated_at  timestamptz not null default now()
);
alter table public.warmth_paid_content enable row level security;
revoke all on public.warmth_paid_content from public, anon, authenticated;

-- 寫入或更新一本劇本的內容；內容跟原本一樣就不加版本。回 { sku, version, changed }
create or replace function public.warmth_paid_content_put(p_sku text, p_pack jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare v_version integer; v_changed boolean := true; v_old jsonb;
begin
  if p_sku is null or p_sku !~ '^[a-z0-9-]{1,60}$' then raise exception 'CONTENT_BAD: 商品編號不對'; end if;
  if p_pack is null or jsonb_typeof(p_pack) <> 'object' or p_pack = '{}'::jsonb then raise exception 'CONTENT_BAD: 內容是空的'; end if;
  if octet_length(p_pack::text) > 65536 then raise exception 'CONTENT_BAD: 內容太長（最多 64 KB）'; end if;
  select pack into v_old from warmth_paid_content where sku = p_sku for update;
  if found and v_old = p_pack then
    v_changed := false;
    select version into v_version from warmth_paid_content where sku = p_sku;
  else
    insert into warmth_paid_content(sku, pack) values (p_sku, p_pack)
      on conflict (sku) do update set pack = excluded.pack, version = warmth_paid_content.version + 1, updated_at = now()
      returning version into v_version;
  end if;
  return json_build_object('sku', p_sku, 'version', v_version, 'changed', v_changed);
end $$;

revoke all on function public.warmth_paid_content_put(text, jsonb) from public, anon, authenticated;
grant execute on function public.warmth_paid_content_put(text, jsonb) to service_role;

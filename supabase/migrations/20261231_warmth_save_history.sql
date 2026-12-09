-- 餘溫 WARMTH · 雲端存檔保留歷史版本（接在 20261206_warmth_cloud_save.sql、20261209_warmth_save_quota.sql 後面）
--
-- 用 GitHub Actions 的「後端部署」套用（也可以在 SQL Editor 整份貼上；可以重複執行：只新增或取代，不刪任何既有資料）。
--
-- 為什麼需要：12/8 有玩家的角色全部不見（docs/incident-2026-12-08-characters-lost.md）。
-- 一個 bug 讓這台變成空的，雲端存檔接著把「空的」傳上去蓋掉了好的那一份；warmth_saves 一個範圍只有一列，
-- 舊的清單（manifest）被蓋掉就沒了，就算 Storage 裡還留著一部分檔案，也拼不回來。
-- 帳號的意義就是東西不會丟，所以每次存檔被取代或刪除之前，都先把舊的那一份記下來。
--
-- 這份做的事：
-- * 新資料表 warmth_save_history：warmth_saves 每一次被改（換成新的清單）或刪掉，trigger 先把「舊的那一列」抄一份進來。
--   用 trigger 而不是寫在 warmth_save_commit 裡：不管之後誰改這張表（新的 RPC、後台手動改），都一定會留紀錄。
-- * 保留規則（同一個交易裡清掉超出的，每個帳號的每個範圍各自算）：
--   1. 最新的 30 份；
--   2. 30 天內，每天（台北時間）最晚的那一份；
--   3. 不管多舊，永遠留著「最近一份有角色的」（summary.chars > 0）——空的存檔再多，也擠不掉最後一份好的。
-- * 新的 RPC：warmth_save_history_list(p_scope)（列表，不含清單）、warmth_save_history_get(p_id)（含清單，只拿得到自己的）、
--   warmth_save_history_blobs(p_scope)（現在＋所有保留版本用到的檔案 sha256，給前端清檔案時當「不能刪」的名單）。
-- * Storage 的「刪除」policy 多一個條件：還被現在的存檔或任何保留版本用到的檔案，刪不掉（舊版前端照樣呼叫刪除也沒用）。
--
-- 權限比照 20261206：資料表開 RLS、沒有 policy、收回 anon／authenticated；只能經過 SECURITY DEFINER 函式，
-- 函式裡用 auth.uid() 認人，所以只看得到自己帳號的歷史。
--
-- 注意：保留舊版本會讓 Storage 用量變大（舊版本用到的檔案不能清）。仍然受 save_quota_mb 限制；滿了前端會說「雲端空間滿了」。

-- ===================== 資料表 =====================

create table if not exists public.warmth_save_history (
  id           bigserial primary key,
  account_id   uuid not null references auth.users(id) on delete cascade,
  scope        text not null,
  rev          bigint not null,
  manifest     jsonb not null,
  summary      jsonb not null default '{}'::jsonb,
  size         bigint not null default 0,
  device_name  text not null default '',
  created_at   timestamptz not null,                 -- 這一版當初存上去的時間（原本那一列的 updated_at）
  archived_at  timestamptz not null default now()    -- 被取代或刪掉、抄進來的時間
);
create index if not exists warmth_save_history_acct_scope_idx
  on public.warmth_save_history (account_id, scope, created_at desc, id desc);
alter table public.warmth_save_history enable row level security;
revoke all on public.warmth_save_history from anon, authenticated;
revoke all on sequence public.warmth_save_history_id_seq from anon, authenticated;

-- ===================== 內部工具 =====================

-- 摘要裡的角色數（格式不對就當 0，不讓壞資料把整個交易弄失敗）
create or replace function public.warmth_save__chars(p_summary jsonb) returns numeric
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p_summary->'chars') = 'number' then (p_summary->>'chars')::numeric else 0 end
$$;

-- 清掉超出保留規則的版本（只動這個帳號的這個範圍）
create or replace function public.warmth_save__prune(p_acct uuid, p_scope text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.warmth_save_history h
   where h.account_id = p_acct and h.scope = p_scope
     and h.id not in (
       -- 1. 最新的 30 份
       (select x.id from public.warmth_save_history x
         where x.account_id = p_acct and x.scope = p_scope
         order by x.created_at desc, x.id desc limit 30)
       union
       -- 2. 30 天內每天最晚的一份
       (select distinct on ((x.created_at at time zone 'Asia/Taipei')::date) x.id from public.warmth_save_history x
         where x.account_id = p_acct and x.scope = p_scope and x.created_at > now() - interval '30 days'
         order by (x.created_at at time zone 'Asia/Taipei')::date, x.created_at desc, x.id desc)
       union
       -- 3. 最近一份有角色的，永遠留著
       (select x.id from public.warmth_save_history x
         where x.account_id = p_acct and x.scope = p_scope and public.warmth_save__chars(x.summary) > 0
         order by x.created_at desc, x.id desc limit 1)
     );
end $$;

-- trigger：warmth_saves 的一列被換掉或刪掉之前，先把舊的抄進歷史
create or replace function public.warmth_save__snap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.manifest is not distinct from new.manifest and old.summary is not distinct from new.summary then
    return new;   -- 內容沒變（只改了時間或裝置名）：不用多一份
  end if;
  insert into public.warmth_save_history(account_id, scope, rev, manifest, summary, size, device_name, created_at)
  values (old.account_id, old.scope, old.rev, old.manifest, old.summary, old.size, old.device_name, old.updated_at);
  perform public.warmth_save__prune(old.account_id, old.scope);
  return case when tg_op = 'DELETE' then old else new end;
end $$;

drop trigger if exists warmth_saves_history_snap on public.warmth_saves;
create trigger warmth_saves_history_snap
  before update or delete on public.warmth_saves
  for each row execute function public.warmth_save__snap();

-- Storage 的物件還被用到嗎？name＝「<帳號 id>/<範圍>/b/<sha256>[.gz]」。
-- 現在的存檔或任何保留的版本用到這個 sha256 → true（不能刪）。看不懂的路徑 → false（照原本的規則）。
create or replace function public.warmth_save__blob_kept(p_name text) returns boolean
language plpgsql stable security definer set search_path = public, storage as $$
declare parts text[] := string_to_array(coalesce(p_name, ''), '/'); v_hash text; v_acct uuid;
begin
  if coalesce(array_length(parts, 1), 0) <> 4 or parts[3] <> 'b' then return false; end if;
  if parts[1] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  v_acct := parts[1]::uuid;
  v_hash := regexp_replace(parts[4], '\.gz$', '');
  if v_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  return exists (
    select 1 from public.warmth_saves s
     where s.account_id = v_acct and s.scope = parts[2]
       and (s.manifest->'files' @> jsonb_build_array(jsonb_build_object('h', v_hash)) or s.manifest->'ls'->>'h' = v_hash)
  ) or exists (
    select 1 from public.warmth_save_history h
     where h.account_id = v_acct and h.scope = parts[2]
       and (h.manifest->'files' @> jsonb_build_array(jsonb_build_object('h', v_hash)) or h.manifest->'ls'->>'h' = v_hash)
  );
end $$;

-- 給網頁用的範圍名稱：只正規化、不檢查身分是否還在（已刪的小號也要能找回自己的舊版本；反正只查自己帳號的列）
create or replace function public.warmth_save__hscope(p_scope text) returns text
language sql immutable set search_path = public as $$
  select case when lower(btrim(coalesce(p_scope, ''))) in ('', 'origin') then 'origin' else lower(btrim(p_scope)) end
$$;

revoke all on function public.warmth_save__chars(jsonb) from public, anon, authenticated;
revoke all on function public.warmth_save__prune(uuid, text) from public, anon, authenticated;
revoke all on function public.warmth_save__snap() from public, anon, authenticated;
revoke all on function public.warmth_save__hscope(text) from public, anon, authenticated;
revoke all on function public.warmth_save__blob_kept(text) from public, anon;
grant execute on function public.warmth_save__blob_kept(text) to authenticated;   -- policy 以登入者身分執行，要能呼叫

-- ===================== 給網頁用的函式 =====================

-- 這個範圍保留的舊版本（新的在前；不含清單）
create or replace function public.warmth_save_history_list(p_scope text default 'origin') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_acct uuid := public.warmth_save__uid(); v_scope text := public.warmth_save__hscope(p_scope);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', h.id, 'rev', h.rev, 'summary', h.summary, 'size', h.size,
                                        'device_name', h.device_name, 'created_at', h.created_at)
                     order by h.created_at desc, h.id desc)
      from public.warmth_save_history h
     where h.account_id = v_acct and h.scope = v_scope
  ), '[]'::jsonb);
end $$;

-- 一個舊版本的完整內容（含清單）；不是自己的就當作不存在
create or replace function public.warmth_save_history_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_acct uuid := public.warmth_save__uid(); h public.warmth_save_history;
begin
  select * into h from public.warmth_save_history where id = p_id and account_id = v_acct;
  if h.id is null then return null; end if;
  return jsonb_build_object('id', h.id, 'scope', h.scope, 'rev', h.rev, 'manifest', h.manifest, 'summary', h.summary,
                            'size', h.size, 'device_name', h.device_name, 'created_at', h.created_at, 'updated_at', h.created_at);
end $$;

-- 現在＋所有保留版本用到的檔案（sha256，不分有沒有壓縮）：前端清 Storage 時，這些一律不刪
create or replace function public.warmth_save_history_blobs(p_scope text default 'origin') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_acct uuid := public.warmth_save__uid(); v_scope text := public.warmth_save__hscope(p_scope);
begin
  return coalesce((
    select jsonb_agg(distinct x.h) from (
      select f->>'h' as h from (
        select manifest from public.warmth_saves where account_id = v_acct and scope = v_scope
        union all
        select manifest from public.warmth_save_history where account_id = v_acct and scope = v_scope
      ) m
      cross join lateral (
        select e as f from jsonb_array_elements(case when jsonb_typeof(m.manifest->'files') = 'array' then m.manifest->'files' else '[]'::jsonb end) e
        union all
        select m.manifest->'ls' where jsonb_typeof(m.manifest->'ls') = 'object'
      ) fs
    ) x where x.h is not null
  ), '[]'::jsonb);
end $$;

revoke all on function public.warmth_save_history_list(text) from public, anon;
revoke all on function public.warmth_save_history_get(bigint) from public, anon;
revoke all on function public.warmth_save_history_blobs(text) from public, anon;
grant execute on function public.warmth_save_history_list(text) to authenticated;
grant execute on function public.warmth_save_history_get(bigint) to authenticated;
grant execute on function public.warmth_save_history_blobs(text) to authenticated;

-- ===================== Storage：還被用到的檔案刪不掉 =====================

drop policy if exists "warmth saves delete own" on storage.objects;
create policy "warmth saves delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'warmth-saves'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and not public.warmth_save__blob_kept(name));

-- 餘溫 WARMTH · 轉送函式的每人每天次數（2026-12-09 審計 H2、M11）
--
-- 為什麼：relay（自訂中轉站的轉送）和 mcp（MCP Server 的轉送）替使用者連外。以前次數上限只記在函式的記憶體裡，
-- 而且用沒驗證過的 JWT 欄位當使用者：偽造一下就能無限換身分，函式重啟也會歸零。
-- 現在函式先驗證登入，再用這裡記「這個帳號今天用了幾次」（台北時間切日子）。
--
-- 做法：函式每轉送一次呼叫 warmth_fn_hit(使用者, 函式名, 上限)。
--   還沒到上限 → 記一次、回 ok:true；到了 → 不記、回 ok:false（函式回 429）。
--   上限由函式的 Secrets 決定（RELAY_PER_DAY 預設 3000、MCP_PER_DAY 預設 1000）。
-- 只加一張表和一支函式，不動既有資料。可以重複執行。

create table if not exists public.warmth_fn_hits (
  user_id  uuid not null references auth.users(id) on delete cascade,
  fn       text not null check (fn ~ '^[a-z0-9-]{1,20}$'),
  day      date not null,
  n        integer not null default 0,
  primary key (user_id, fn, day)
);
create index if not exists warmth_fn_hits_day on public.warmth_fn_hits(day);
alter table public.warmth_fn_hits enable row level security;
revoke all on public.warmth_fn_hits from public, anon, authenticated;

-- 記一次，回 { ok：還在今天的上限內, n：今天第幾次, max }
create or replace function public.warmth_fn_hit(p_user uuid, p_fn text, p_max integer)
returns json language plpgsql security definer set search_path = public as $$
declare v_day date := (now() at time zone 'Asia/Taipei')::date; v_n integer; v_max integer := greatest(coalesce(p_max, 0), 0);
begin
  if p_user is null then raise exception 'user required'; end if;
  if p_fn is null or p_fn !~ '^[a-z0-9-]{1,20}$' then raise exception 'bad fn'; end if;
  if v_max = 0 then return json_build_object('ok', true, 'n', null, 'max', 0); end if;
  insert into warmth_fn_hits(user_id, fn, day, n) values (p_user, p_fn, v_day, 1)
    on conflict (user_id, fn, day) do update set n = warmth_fn_hits.n + 1
    where warmth_fn_hits.n < v_max
    returning n into v_n;
  if v_n is null then
    select n into v_n from warmth_fn_hits where user_id = p_user and fn = p_fn and day = v_day;
    return json_build_object('ok', false, 'n', v_n, 'max', v_max);
  end if;
  -- 順手清掉 3 天前的紀錄（一次最多 200 筆）
  if v_n = 1 then
    delete from warmth_fn_hits
     where (user_id, fn, day) in (select user_id, fn, day from warmth_fn_hits where day < v_day - 3 limit 200);
  end if;
  return json_build_object('ok', true, 'n', v_n, 'max', v_max);
end $$;

revoke all on function public.warmth_fn_hit(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.warmth_fn_hit(uuid, text, integer) to service_role;

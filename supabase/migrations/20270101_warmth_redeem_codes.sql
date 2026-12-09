-- 餘溫 WARMTH · 兌換碼：營運在後台產生一批碼，玩家在錢包「兌換碼」輸入就領到紅利（贈送虹幣）
--
-- 可以重複執行：create table if not exists、create or replace。
-- 在 Supabase 後台 → SQL Editor 整份貼上執行，或跑 GitHub Actions「後端部署」選 apply（docs/deploy/README.md 第 4 步）。
-- 要先有 20261202_warmth_billing.sql（warmth_coins_add 的贈送虹幣版本）與 20261226_warmth_ops_monitor_gifts.sql（warmth_user_code）。
--
-- 規則：
-- * 一批（batch_id）＝營運按一次「產生」：同樣的紅利、每個碼能用幾次、到期日、備註。可以一次產生 1–500 個隨機碼，或自訂一個好記的碼（例如 WARMTH2027）。
-- * 隨機碼 10 碼，只用不容易看錯的 32 個字（沒有 0 O 1 I），顯示成 XXXXX-XXXXX；比對時不分大小寫、忽略空白與 -。
-- * 同一個帳號同一個碼只能用一次（主鍵擋重複）；一個碼被用滿 max_uses 次就不能再用；過期、作廢的碼不能用。
-- * 防亂猜：一個帳號 1 小時內輸入錯 10 次，就先停 1 小時（warmth_code_tries）。
-- * 紅利進「贈送虹幣」（warmth_coins_add 的 p_bonus，kind = 'code'）：不能提現、不能換現金。
-- * 營運的操作只走 security definer 函式 warmth_admin_code_*，只給 service_role：營運後台 → llm 函式 /admin/codes*。

create table if not exists public.warmth_codes (
  id          bigserial primary key,
  code        text        not null unique check (code ~ '^[A-Z0-9]{4,20}$'),
  batch_id    uuid        not null,
  batch       text        not null default '' check (char_length(batch) <= 40),
  coins       bigint      not null check (coins between 1 and 1000000),
  max_uses    integer     not null default 1 check (max_uses between 1 and 1000000),
  used        integer     not null default 0,
  note        text        not null default '' check (char_length(note) <= 60),
  created_by  text        not null default '',
  created_at  timestamptz not null default now(),
  expires_at  timestamptz,
  revoked_at  timestamptz,
  constraint warmth_codes_used_ok check (used between 0 and max_uses)
);
create index if not exists warmth_codes_batch on public.warmth_codes(batch_id);
create table if not exists public.warmth_code_uses (
  code_id   bigint      not null references public.warmth_codes(id) on delete cascade,
  user_id   uuid        not null references auth.users(id) on delete cascade,
  coins     bigint      not null,
  used_at   timestamptz not null default now(),
  primary key (code_id, user_id)
);
create table if not exists public.warmth_code_tries (
  id       bigserial primary key,
  user_id  uuid        not null,
  ok       boolean     not null,
  at       timestamptz not null default now()
);
create index if not exists warmth_code_tries_user on public.warmth_code_tries(user_id, at);
alter table public.warmth_codes enable row level security;
alter table public.warmth_code_uses enable row level security;
alter table public.warmth_code_tries enable row level security;
revoke all on public.warmth_codes, public.warmth_code_uses, public.warmth_code_tries from anon, authenticated;

-- 玩家輸入的字 → 比對用的樣子（大寫、只留英數）
create or replace function public.warmth_code__norm(p text) returns text
language sql immutable set search_path = public as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

-- 兌換：回 { ok, coins, note, ... } 或 { ok: false, why }（none＝沒有這個碼、revoked、expired、used_up、already、too_many、bad）
create or replace function public.warmth_code_redeem(p_user uuid, p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare c warmth_codes; k text := warmth_code__norm(p_code); got boolean := false; fails integer;
begin
  select count(*) into fails from warmth_code_tries where user_id = p_user and not ok and at > now() - interval '1 hour';
  if fails >= 10 then return json_build_object('ok', false, 'why', 'too_many'); end if;
  if char_length(k) < 4 or char_length(k) > 20 then
    insert into warmth_code_tries(user_id, ok) values (p_user, false);
    return json_build_object('ok', false, 'why', 'bad');
  end if;
  select * into c from warmth_codes where code = k for update;
  if not found then
    insert into warmth_code_tries(user_id, ok) values (p_user, false);
    return json_build_object('ok', false, 'why', 'none', 'left', greatest(0, 9 - fails));
  end if;
  if c.revoked_at is not null then return json_build_object('ok', false, 'why', 'revoked'); end if;
  if c.expires_at is not null and c.expires_at <= now() then return json_build_object('ok', false, 'why', 'expired'); end if;
  if exists (select 1 from warmth_code_uses where code_id = c.id and user_id = p_user) then return json_build_object('ok', false, 'why', 'already'); end if;
  if c.used >= c.max_uses then return json_build_object('ok', false, 'why', 'used_up'); end if;
  insert into warmth_code_uses(code_id, user_id, coins) values (c.id, p_user, c.coins) on conflict do nothing returning true into got;
  if not coalesce(got, false) then return json_build_object('ok', false, 'why', 'already'); end if;
  update warmth_codes set used = used + 1 where id = c.id;
  perform warmth_coins_add(p_user, 0, 'code', 'code-' || c.id, '兌換碼' || case when c.note <> '' then '：' || c.note else '' end, c.coins);
  insert into warmth_code_tries(user_id, ok) values (p_user, true);
  delete from warmth_code_tries where at < now() - interval '2 days';
  return json_build_object('ok', true, 'coins', c.coins, 'note', c.note);
end $$;

-- 產生一批：p_custom 有填就只產生那一個碼（好記的活動碼，通常 max_uses 設大一點）；沒填就產生 p_count 個隨機碼
create or replace function public.warmth_admin_code_create(p_by text, p_batch text, p_coins bigint, p_max_uses integer, p_count integer, p_valid_days integer, p_note text, p_custom text) returns json
language plpgsql security definer set search_path = public as $$
declare bid uuid := gen_random_uuid(); n integer := least(greatest(coalesce(p_count, 1), 1), 500); made integer := 0; tries integer := 0;
  abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea; k text; i integer; pos integer[] := array[0, 1, 2, 3, 4, 5, 10, 11, 12, 13];
  exp timestamptz := case when coalesce(p_valid_days, 0) > 0 then now() + make_interval(days => least(p_valid_days, 3650)) else null end;
  cu text := warmth_code__norm(p_custom);
begin
  if coalesce(p_coins, 0) < 1 or p_coins > 1000000 then raise exception 'CODE_BAD: 紅利要在 1 到 1,000,000 枚之間'; end if;
  if coalesce(p_max_uses, 0) < 1 or p_max_uses > 1000000 then raise exception 'CODE_BAD: 每個碼能用的次數要在 1 到 1,000,000 之間'; end if;
  if cu <> '' then
    if char_length(cu) < 4 or char_length(cu) > 20 then raise exception 'CODE_BAD: 自訂的碼要 4 到 20 個英文字母或數字'; end if;
    if exists (select 1 from warmth_codes where code = cu) then raise exception 'CODE_TAKEN: 這個碼已經有了，換一個'; end if;
    insert into warmth_codes(code, batch_id, batch, coins, max_uses, note, created_by, expires_at)
      values (cu, bid, left(coalesce(p_batch, ''), 40), p_coins, p_max_uses, left(coalesce(p_note, ''), 60), left(coalesce(p_by, ''), 30), exp);
    made := 1;
  else
    -- 隨機碼：gen_random_uuid() 裡完全隨機的 10 個位元組，每個取 5 位元對到 32 個字（256 是 32 的倍數，不偏）
    while made < n and tries < n * 5 loop
      tries := tries + 1;
      b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex'); k := '';
      foreach i in array pos loop k := k || substr(abc, (get_byte(b, i) % 32) + 1, 1); end loop;
      insert into warmth_codes(code, batch_id, batch, coins, max_uses, note, created_by, expires_at)
        values (k, bid, left(coalesce(p_batch, ''), 40), p_coins, p_max_uses, left(coalesce(p_note, ''), 60), left(coalesce(p_by, ''), 30), exp)
        on conflict (code) do nothing;
      if found then made := made + 1; end if;
    end loop;
  end if;
  return json_build_object('ok', true, 'batch_id', bid, 'made', made);
end $$;

-- 每一批的摘要（最新的在前）
create or replace function public.warmth_admin_code_list(p_limit integer) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(r order by r.created_at desc), '[]'::json) from (
    select batch_id, max(batch) as batch, max(note) as note, max(created_by) as created_by, min(created_at) as created_at, max(expires_at) as expires_at, max(revoked_at) as revoked_at,
           max(coins) as coins, max(max_uses) as max_uses, count(*) as codes, sum(used) as used, sum(max_uses) as capacity,
           case when count(*) = 1 then max(code) else null end as code
    from warmth_codes group by batch_id order by min(created_at) desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) r
$$;

-- 一批裡的每個碼（匯出、複製用）＋最近的使用紀錄（只有使用者代號）
create or replace function public.warmth_admin_code_batch(p_batch uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'codes', coalesce((select json_agg(json_build_object('code', code, 'used', used, 'max_uses', max_uses) order by id) from warmth_codes where batch_id = p_batch), '[]'::json),
    'uses', coalesce((select json_agg(json_build_object('code', c.code, 'user', warmth_user_code(u.user_id), 'coins', u.coins, 'at', u.used_at) order by u.used_at desc)
       from (select * from warmth_code_uses where code_id in (select id from warmth_codes where batch_id = p_batch) order by used_at desc limit 200) u join warmth_codes c on c.id = u.code_id), '[]'::json))
$$;

-- 整批作廢（已經兌換的不會被扣回）
create or replace function public.warmth_admin_code_revoke(p_batch uuid) returns json
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update warmth_codes set revoked_at = now() where batch_id = p_batch and revoked_at is null;
  get diagnostics n = row_count;
  return json_build_object('ok', true, 'revoked', n);
end $$;

-- ===================== 權限：只給 service_role（llm 函式） =====================
do $$
declare f text;
begin
  foreach f in array array[
    'warmth_code__norm(text)', 'warmth_code_redeem(uuid, text)',
    'warmth_admin_code_create(text, text, bigint, integer, integer, integer, text, text)', 'warmth_admin_code_list(integer)',
    'warmth_admin_code_batch(uuid)', 'warmth_admin_code_revoke(uuid)'
  ] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

-- 餘溫 WARMTH · 新人禮、每日任務、首充雙倍：不能靠開小帳號一直領（接在 20261202、20261207 後面）
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行（可以重複執行：只新增，不刪資料）。
-- Edge Function「llm」沒有這些表或函式時照舊運作（只是沒有這層限制），所以先部署函式、後套用這份也可以。
--
-- 做的事：
-- * 新人禮：同一台裝置只有第一個帳號拿得到；同一個網路 24 小時內最多 3 個帳號。
-- * 每日任務：同一台裝置同一天、同一個任務最多 2 個帳號（家人共用一台平板還是能各自領）；同一個網路最多 6 個。
-- * 首充雙倍：同一個付款身分（支付寶 buyer_id、微信 openid）只有第一個帳號有雙倍（人工確認的收款碼沒有付款身分，不適用）。
-- 「裝置」是 App 在這台裝置上隨機產生、存在瀏覽器裡的代碼；「網路」是連線的 IP。兩個都只存雜湊（HMAC），不存原本的值。
-- 數字可以不改程式直接調：warmth_config 的 claim_limits（見最下面）。

create table if not exists public.warmth_claim_marks (
  kind        text        not null,                 -- welcome ｜ task:<那一天>:<任務>
  mark        text        not null,                 -- d:<裝置雜湊> ｜ n:<網路雜湊>
  user_id     uuid        not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (kind, mark, user_id)
);
alter table public.warmth_claim_marks enable row level security;      -- 沒有任何 policy：只有 service role 讀寫得到
revoke all on table public.warmth_claim_marks from public, anon, authenticated;
grant select, insert, delete on table public.warmth_claim_marks to service_role;

-- 看看這次能不能領；能領就把這個帳號記在這台裝置／這個網路上（同一個交易裡，兩個帳號同時來也不會都過）。
-- p_marks：Edge Function 算好的雜湊（'d:…'、'n:…'）；p_limits：{"device": 1, "network": 3, "network_hours": 24}
-- 回傳 {ok:true} 或 {ok:false, why:'device'|'network'}。自己這個帳號以前記過的不算在別人裡面。
create or replace function public.warmth_claim_guard(p_kind text, p_user uuid, p_marks text[], p_limits jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare
  m text;
  n int;
  lim int;
  hrs int := coalesce((p_limits->>'network_hours')::int, 0);
begin
  if p_user is null or coalesce(p_kind, '') = '' then return json_build_object('ok', false, 'why', 'bad'); end if;
  if p_marks is null or cardinality(p_marks) = 0 then return json_build_object('ok', true); end if;
  -- 依序鎖住每個記號（排序過，兩個請求不會互相卡住）
  for m in select distinct x from unnest(p_marks) x order by 1 loop
    perform pg_advisory_xact_lock(hashtextextended(p_kind || '|' || m, 0));
  end loop;
  for m in select distinct x from unnest(p_marks) x order by 1 loop
    if left(m, 2) = 'd:' then
      lim := coalesce((p_limits->>'device')::int, 0);
      select count(*) into n from warmth_claim_marks where kind = p_kind and mark = m and user_id <> p_user;
      if lim > 0 and n >= lim then return json_build_object('ok', false, 'why', 'device'); end if;
    elsif left(m, 2) = 'n:' then
      lim := coalesce((p_limits->>'network')::int, 0);
      select count(*) into n from warmth_claim_marks where kind = p_kind and mark = m and user_id <> p_user
        and (hrs <= 0 or created_at > now() - make_interval(hours => hrs));
      if lim > 0 and n >= lim then return json_build_object('ok', false, 'why', 'network'); end if;
    end if;
  end loop;
  insert into warmth_claim_marks(kind, mark, user_id)
    select p_kind, x, p_user from unnest(p_marks) x
    on conflict (kind, mark, user_id) do update set created_at = excluded.created_at;
  return json_build_object('ok', true);
end $$;

revoke all on function public.warmth_claim_guard(text, uuid, text[], jsonb) from public, anon, authenticated;
grant execute on function public.warmth_claim_guard(text, uuid, text[], jsonb) to service_role;

-- 每日任務的記號一天一組：清掉 30 天前的（新人禮的記號一直留著）
create or replace function public.warmth_claim_prune() returns int
language sql security definer set search_path = public as $$
  with d as (delete from warmth_claim_marks where kind like 'task:%' and created_at < now() - interval '30 days' returning 1)
  select count(*)::int from d
$$;
revoke all on function public.warmth_claim_prune() from public, anon, authenticated;
grant execute on function public.warmth_claim_prune() to service_role;

-- 首充雙倍看付款身分：付款平台通知裡的付款人（雜湊過）記在訂單上
alter table public.warmth_orders add column if not exists payer_key text;
create index if not exists warmth_orders_payer_key on public.warmth_orders(payer_key) where payer_key is not null;

-- 預設的數字（Edge Function 每分鐘讀一次；沒有這一列就用程式裡同樣的預設）
insert into public.warmth_config(key, value) values
  ('claim_limits', '{"welcome":{"device":1,"network":3,"network_hours":24},"task":{"device":2,"network":6}}'::jsonb)
on conflict (key) do nothing;

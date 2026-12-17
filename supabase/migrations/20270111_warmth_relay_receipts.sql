-- 先套用 20261237_warmth_fn_quota.sql。新客戶端在同一次傳送的所有網路副本使用同一個 UUID。
-- 只記錄帳號、隨機識別碼與時間，不存轉送網址、模型、金鑰或請求本文。
create table if not exists public.warmth_relay_receipts (
  user_id uuid not null references auth.users(id) on delete cascade,
  dispatch_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, dispatch_id)
);
create index if not exists warmth_relay_receipts_time on public.warmth_relay_receipts (created_at);
alter table public.warmth_relay_receipts enable row level security;
revoke all on public.warmth_relay_receipts from public, anon, authenticated;

create or replace function public.warmth_relay_claim(p_user uuid, p_dispatch uuid, p_max integer)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  hit json;
begin
  if p_user is null or p_dispatch is null or p_max is null or p_max < 0 then
    raise exception 'bad relay reservation';
  end if;

  -- 只清理已滿一天的收據。小批次跳過其他請求正鎖住的列，無需常駐排程。
  delete from public.warmth_relay_receipts as old
  using (
    select user_id, dispatch_id
      from public.warmth_relay_receipts
      where created_at < now() - interval '24 hours'
      order by created_at limit 32 for update skip locked
  ) as expired
  where old.user_id = expired.user_id and old.dispatch_id = expired.dispatch_id;

  -- 唯一索引會等候競爭中的交易。取得資格與算入每日上限必須一同提交或回滾。
  insert into public.warmth_relay_receipts(user_id,dispatch_id) values (p_user,p_dispatch)
    on conflict (user_id,dispatch_id) do nothing;
  if not found then return jsonb_build_object('state','duplicate'); end if;

  hit := public.warmth_fn_hit(p_user,'relay',p_max);
  if hit->>'ok' = 'false' then
    delete from public.warmth_relay_receipts where user_id=p_user and dispatch_id=p_dispatch;
    return jsonb_build_object('state','daily');
  end if;
  if hit->>'ok' is distinct from 'true' then raise exception 'unknown daily reservation'; end if;
  return jsonb_build_object('state','accepted');
end $$;
revoke all on function public.warmth_relay_claim(uuid,uuid,integer) from public, anon, authenticated;
grant execute on function public.warmth_relay_claim(uuid,uuid,integer) to service_role;

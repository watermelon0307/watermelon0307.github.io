-- 請先套用 20261237_warmth_fn_quota.sql。只儲存帳號、一次性的隨機編號與時間。
-- 不儲存原圖、圖像指紋、辨識內容、服務金鑰或登入資訊。
create table if not exists public.warmth_ocr_receipts (
  user_id uuid not null references auth.users(id) on delete cascade,
  dispatch_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, dispatch_id)
);
create index if not exists warmth_ocr_receipts_time on public.warmth_ocr_receipts (created_at);
create index if not exists warmth_ocr_receipts_recent on public.warmth_ocr_receipts (user_id, created_at desc);
alter table public.warmth_ocr_receipts enable row level security;
revoke all on public.warmth_ocr_receipts from public, anon, authenticated;

create or replace function public.warmth_ocr_claim(
  p_user uuid, p_dispatch uuid, p_per_min integer, p_per_day integer
) returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  hit json;
begin
  if p_user is null or p_dispatch is null or coalesce(p_per_min,0) < 1 or coalesce(p_per_day,0) < 1 then
    raise exception 'bad ocr reservation';
  end if;

  -- PostgREST 預設為 READ COMMITTED。每個帳號獨立排隊，等候後再讀最新的 60 秒視窗。
  -- 快照若固定在取得鎖以前，可能看漏另一個請求，這時寧可停止。
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'ocr reservation requires read committed';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('warmth.ocr:' || p_user::text, 0));

  delete from public.warmth_ocr_receipts as old
  using (
    select user_id, dispatch_id from public.warmth_ocr_receipts
      where created_at < now() - interval '24 hours'
      order by created_at limit 32 for update skip locked
  ) as expired
  where old.user_id=expired.user_id and old.dispatch_id=expired.dispatch_id;

  insert into public.warmth_ocr_receipts(user_id,dispatch_id) values (p_user,p_dispatch)
    on conflict (user_id,dispatch_id) do nothing;
  if not found then return jsonb_build_object('state','duplicate'); end if;

  -- 本次也已計入。超額時同一交易撤銷暫存資格，既不送圖，也不占另一個名額。
  if (select count(*) from public.warmth_ocr_receipts
        where user_id=p_user and created_at > now() - interval '60 seconds') > p_per_min then
    delete from public.warmth_ocr_receipts where user_id=p_user and dispatch_id=p_dispatch;
    return jsonb_build_object('state','minute');
  end if;
  hit := public.warmth_fn_hit(p_user,'ocr',p_per_day);
  if hit->>'ok' = 'false' then
    delete from public.warmth_ocr_receipts where user_id=p_user and dispatch_id=p_dispatch;
    return jsonb_build_object('state','daily');
  end if;
  if hit->>'ok' is distinct from 'true' then raise exception 'unknown daily reservation'; end if;
  return jsonb_build_object('state','accepted');
end $$;

revoke all on function public.warmth_ocr_claim(uuid,uuid,integer,integer) from public, anon, authenticated;
grant execute on function public.warmth_ocr_claim(uuid,uuid,integer,integer) to service_role;

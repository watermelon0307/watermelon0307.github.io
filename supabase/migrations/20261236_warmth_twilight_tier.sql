-- 餘溫 WARMTH · 付費會員從 5 級變 6 級：在微光（plus）與星語（premium）之間加「暮光 twilight」（2026-12-09）
--
-- 會員等級、價格、每天的額度都寫在 llm（supabase/functions/llm/quota.ts、index.ts 的 PLANS），資料庫只存等級代碼，
-- 所以已經買的會員不受影響（照原本買的等級和天數用到到期）。資料庫裡寫死等級的只有營運送禮這兩個地方：
--   1. warmth_gifts 的 member_tier／pass_tier 只能填哪些等級 → 加上 twilight
--   2. warmth_tier_rank（送禮時比較「對方現在的等級」和「送的等級」）→ twilight 排在 plus 和 premium 中間
-- 不動既有資料。可以重複執行。

alter table public.warmth_gifts drop constraint if exists warmth_gifts_member_tier_check;
alter table public.warmth_gifts add constraint warmth_gifts_member_tier_check
  check (member_tier is null or member_tier in ('lite', 'plus', 'twilight', 'premium', 'pro', 'infinity'));
alter table public.warmth_gifts drop constraint if exists warmth_gifts_pass_tier_check;
alter table public.warmth_gifts add constraint warmth_gifts_pass_tier_check
  check (pass_tier is null or pass_tier in ('lite', 'plus', 'twilight', 'premium', 'pro', 'infinity'));

create or replace function public.warmth_tier_rank(t text) returns integer
language sql immutable as $$ select coalesce(array_position(array['free', 'lite', 'plus', 'twilight', 'premium', 'pro', 'infinity'], t), 1) - 1 $$;

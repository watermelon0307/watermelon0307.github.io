-- 先套用遷移，再部署 llm。舊回報的 request_id 為 NULL，原有資料不需改寫。
begin;
alter table public.warmth_feedback add column if not exists request_id text;
create unique index if not exists warmth_feedback_request
  on public.warmth_feedback(user_id, request_id);
commit;

-- 回滾先還原 llm，再執行以下兩行。保留已寫入的編號供重新部署時使用。
-- drop index if exists public.warmth_feedback_request;
-- notify pgrst, 'reload schema';

-- 餘溫 WARMTH · 家裡電腦錄音室的「雲端信箱」：在 Supabase → SQL Editor 貼上整份、按 Run（跑兩次也沒關係）。
--
-- 建兩張表和一個私人檔案夾：
--   studio_jobs  翻唱工作（iPhone 放進來、電腦拿去做、結果放回來）
--   studio_pcs   她的電腦最後一次來信箱的時間（iPhone 用來說「電腦現在開著／上次開機是什麼時候」）
--   Storage bucket「studio」 歌檔、參考音、做好的歌（私人，單檔最多 50 MB）
--
-- 兩張表都開了 RLS 而且「沒有任何政策」：網頁用的公開金鑰（publishable／anon）一筆都讀不到。
-- 只有 Edge Function「studio」用 Supabase 自動提供的 service role 讀寫，而且它每次都先確認登入、只碰 user_id＝自己的資料。

create table if not exists public.studio_jobs (
  id          uuid primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  origin      text not null default 'phone' check (origin in ('phone', 'pc')),
  status      text not null default 'uploading' check (status in ('uploading', 'queued', 'running', 'done', 'failed', 'canceled')),
  title       text not null default '',
  opts        jsonb not null default '{}'::jsonb,
  files       jsonb not null default '{}'::jsonb,
  progress    jsonb not null default '{}'::jsonb,
  result      jsonb,
  error       jsonb,
  pc_id       text,
  attempts    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  started_at  timestamptz,
  finished_at timestamptz,
  expires_at  timestamptz not null default (now() + interval '7 days')
);
create index if not exists studio_jobs_user_created on public.studio_jobs (user_id, created_at desc);
create index if not exists studio_jobs_status on public.studio_jobs (status, updated_at);
create index if not exists studio_jobs_expires on public.studio_jobs (expires_at);

create table if not exists public.studio_pcs (
  user_id   uuid not null references auth.users (id) on delete cascade,
  pc_id     text not null,
  name      text not null default '',
  info      jsonb not null default '{}'::jsonb,
  last_seen timestamptz not null default now(),
  primary key (user_id, pc_id)
);

alter table public.studio_jobs enable row level security;
alter table public.studio_pcs enable row level security;
revoke all on public.studio_jobs from anon, authenticated;
revoke all on public.studio_pcs from anon, authenticated;
grant all on public.studio_jobs to service_role;
grant all on public.studio_pcs to service_role;

-- 私人檔案夾（不公開；檔案只能用函式發的簽名網址上傳、下載）
insert into storage.buckets (id, name, public, file_size_limit)
values ('studio', 'studio', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

-- 讓 PostgREST 馬上認得新表（不然要等幾分鐘）
notify pgrst, 'reload schema';

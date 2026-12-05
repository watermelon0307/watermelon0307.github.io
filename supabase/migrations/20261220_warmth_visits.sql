-- ===================== 訪問人數（營運後台「訪問人數」分頁；可以重複執行） =====================
-- 誰算一位訪客：瀏覽器／App 第一次打開時自己產生的一串隨機代號（存在那台裝置的 localStorage），
-- 跟帳號、Email、IP 都沒有關係；換瀏覽器、清掉資料就會變成新的一位。
-- 存什麼：哪一天（北京／台北時間）、隨機代號、網頁版／Android／iPhone、第一次從哪個網站點進來（只存網域）、
--          看了幾次、最後一次是什麼時候；另外每頁每天被開了幾次（只有頁名，不含任何內容）。
-- 不存：IP、帳號、裝置型號、網址參數、聊天或任何使用者資料。
-- 原始資料只留 400 天（warmth_visit_hit 會順手清掉更舊的）。

create table if not exists public.warmth_visits (
  day        date        not null,
  vid        text        not null,
  platform   text        not null default 'web',
  ref        text,
  lang       text,
  views      integer     not null default 1,
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  primary key (day, vid)
);
create index if not exists warmth_visits_last_at on public.warmth_visits (last_at);

create table if not exists public.warmth_visit_pages (
  day    date    not null,
  page   text    not null,
  views  integer not null default 0,
  primary key (day, page)
);

alter table public.warmth_visits enable row level security;
alter table public.warmth_visit_pages enable row level security;
revoke all on public.warmth_visits from public, anon, authenticated;
revoke all on public.warmth_visit_pages from public, anon, authenticated;

-- 記一次：同一位訪客同一天重複打開只會讓 views +1，不會多算一位
create or replace function public.warmth_visit_hit(p_vid text, p_page text, p_platform text, p_ref text, p_lang text)
returns void language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Shanghai')::date;
begin
  if p_vid is null or p_vid !~ '^[a-z0-9]{16,40}$' then return; end if;
  insert into warmth_visits (day, vid, platform, ref, lang)
  values (d, p_vid,
          case when p_platform in ('web', 'android', 'ios', 'pwa') then p_platform else 'web' end,
          nullif(left(coalesce(p_ref, ''), 80), ''),
          nullif(left(coalesce(p_lang, ''), 16), ''))
  on conflict (day, vid) do update set views = warmth_visits.views + 1, last_at = now();
  if p_page is not null and p_page ~ '^[A-Za-z0-9_./-]{1,60}$' then
    insert into warmth_visit_pages (day, page, views) values (d, p_page, 1)
    on conflict (day, page) do update set views = warmth_visit_pages.views + 1;
  end if;
  -- 偶爾清一次 400 天前的（每 200 次左右一次，免得每次都掃）
  if random() < 0.005 then
    delete from warmth_visits where day < d - 400;
    delete from warmth_visit_pages where day < d - 400;
  end if;
end $$;

-- 後台要看的數字：p_days 天內每天的訪客／打開次數，加上今天、昨天、近 7／30 天不重複訪客、目前在線、平台、來源、熱門頁面
create or replace function public.warmth_admin_visits(p_days integer default 30)
returns json language sql security definer set search_path = public as $$
  with p as (select (now() at time zone 'Asia/Shanghai')::date as today, greatest(1, least(coalesce(p_days, 30), 366)) as n),
  r as (select v.* from warmth_visits v, p where v.day > p.today - p.n)
  select json_build_object(
    'today', (select today from p),
    'days', (select n from p),
    'online', (select count(distinct vid) from warmth_visits where last_at > now() - interval '5 minutes'),
    'uv_today', (select count(*) from warmth_visits, p where day = p.today),
    'pv_today', (select coalesce(sum(views), 0) from warmth_visits, p where day = p.today),
    'uv_yesterday', (select count(*) from warmth_visits, p where day = p.today - 1),
    'uv_7d', (select count(distinct vid) from warmth_visits, p where day > p.today - 7),
    'uv_30d', (select count(distinct vid) from warmth_visits, p where day > p.today - 30),
    'uv_range', (select count(distinct vid) from r),
    'new_today', (select count(*) from warmth_visits t, p where t.day = p.today
                    and not exists (select 1 from warmth_visits o where o.vid = t.vid and o.day < p.today)),
    'daily', (select coalesce(json_agg(json_build_object('day', g.day, 'uv', coalesce(x.uv, 0), 'pv', coalesce(x.pv, 0)) order by g.day), '[]'::json)
              from p, generate_series(p.today - (p.n - 1), p.today, interval '1 day') as g0(t)
              cross join lateral (select g0.t::date as day) g
              left join (select day, count(*) as uv, sum(views) as pv from r group by day) x on x.day = g.day),
    'platforms', (select coalesce(json_agg(json_build_object('k', platform, 'n', n) order by n desc), '[]'::json)
                  from (select platform, count(distinct vid) as n from r group by platform) t),
    'refs', (select coalesce(json_agg(json_build_object('k', ref, 'n', n) order by n desc), '[]'::json)
             from (select ref, count(distinct vid) as n from r where ref is not null group by ref order by n desc limit 10) t),
    'pages', (select coalesce(json_agg(json_build_object('k', page, 'n', n) order by n desc), '[]'::json)
              from (select page, sum(views) as n from warmth_visit_pages, p where day > p.today - p.n group by page order by n desc limit 15) t)
  )
$$;

revoke all on function public.warmth_visit_hit(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.warmth_admin_visits(integer) from public, anon, authenticated;
grant execute on function public.warmth_visit_hit(text, text, text, text, text) to service_role;
grant execute on function public.warmth_admin_visits(integer) to service_role;

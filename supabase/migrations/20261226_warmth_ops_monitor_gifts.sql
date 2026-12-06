-- 餘溫 WARMTH · 營運後台的「聊天監控」與「贈送」（接在前面的遷移之後；可以重複執行：只新增，不刪、不改既有的資料）
--
-- 一、聊天監控
--   為什麼要新的資料表：聊天原本只存在使用者自己的裝置（瀏覽器裡的資料庫）；雲端存檔是使用者自己開、整包加密前的檔案，
--   營運看不到「某一段對話」。要讓營運在後台看對話，App 要把每則聊天訊息另外送一份到後端（yw-chat-sync.js → llm 函式的 /chat/sync）。
--   這會擴大蒐集的資料範圍：隱私權說明與第一次聊天的告知要寫清楚（yowen-auth-config.js 的 chatMonitorNotice；內測期間關著，正式公開前一定要打開）。
--   * warmth_chat_convs：一段對話一列（帳號、裝置上的對話代碼、角色名字、訊息數、最後一則的時間、有沒有觸發安全規則、有沒有被檢舉）
--   * warmth_chat_msgs：每則訊息（只存文字；圖片、語音只記「[圖片]」這類標記）。預設留 180 天（warmth_config 的 chat_log_days 可以改）。
--   * warmth_ops_access_log：營運每一次「打開某段對話」「搜尋對話內容」都留一筆（誰、什麼時候、看了哪一段）。
--     同一個人 5 分鐘內重複看同一段（後台每 10 秒自動更新）只把那一筆的次數 +1、更新最後時間，不另外寫一筆。
--   * 使用者在後台只顯示代號（warmth_user_code：U- 加 8 碼），不顯示信箱、手機號。
--   * 這三張表都開 RLS、不給任何 policy、收回 anon／authenticated 的權限；只能經過 llm 函式（service role）。
--     營運的函式（warmth_admin_chat_*）只給 service_role，llm 函式比對管理金鑰（WARMTH_ADMIN_TOKEN）之後才呼叫。
--
-- 二、贈送
--   * warmth_gifts：營運送出的每一份禮物（對象：單一使用者代號／全部使用者／篩選條件；贈品：贈送虹幣、會員 N 天、日卡；一句話；有效期限）。
--   * warmth_gift_claims：誰領了哪一份（主鍵＝禮物＋帳號：同一份只能領一次，資料庫擋重複）。
--   * 「全部使用者」「篩選條件」只算禮物建立之前就註冊的帳號（不讓人開新帳號來領）。
--   * 贈品都是 App 內的權益：虹幣一律進「贈送虹幣」（不能提現、不能兌換現金），會員與日卡照原本的規則。
--   * 使用者按「收下」才入帳（warmth_gift_claim，一個交易裡寫領取紀錄＋入帳；重送只回「已經領過」）。
--
-- 錯誤：raise exception，訊息開頭是代碼（CHAT_BAD、CHAT_NONE、GIFT_BAD、GIFT_NOUSER、GIFT_GONE、GIFT_EXPIRED、GIFT_NOTYOURS）。

create table if not exists public.warmth_config (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);
insert into public.warmth_config(key, value) values ('chat_log_days', '180'::jsonb) on conflict (key) do nothing;

-- ===================== 使用者代號 =====================
create or replace function public.warmth_user_code(p uuid) returns text
language sql immutable set search_path = public as $$
  select 'U-' || upper(substr(md5('warmth-user:' || p::text), 1, 8))
$$;

-- ===================== 聊天紀錄 =====================
create table if not exists public.warmth_chat_convs (
  id            bigserial primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  conv_id       text not null,                          -- 使用者裝置上的對話代碼（c_xxx）
  conv_type     text not null default 'direct',         -- direct | group | story
  char_id       text,
  char_name     text,
  n             integer not null default 0,             -- 收到幾則訊息
  flags         integer not null default 0,             -- 觸發安全規則的訊息數
  flag_kinds    text[] not null default '{}',
  reported_at   timestamptz,
  report_reason text,
  first_at      timestamptz not null default now(),
  last_at       timestamptz not null default now(),
  unique (user_id, conv_id)
);
create index if not exists warmth_chat_convs_last on public.warmth_chat_convs(last_at desc);

create table if not exists public.warmth_chat_msgs (
  id           bigserial primary key,
  conv         bigint not null references public.warmth_chat_convs(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  msg_id       text not null,                           -- 裝置上的訊息代碼（m_xxx）
  sender       text not null,                           -- user | char | system
  sender_name  text,
  kind         text not null default 'text',
  content      text not null default '',
  flag         text,                                    -- 觸發的安全規則（selfharm | minor_sexual | violence）
  at           timestamptz not null,
  unique (user_id, msg_id)
);
create index if not exists warmth_chat_msgs_conv on public.warmth_chat_msgs(conv, id);
create index if not exists warmth_chat_msgs_at on public.warmth_chat_msgs(at);

create table if not exists public.warmth_ops_access_log (
  id         bigserial primary key,
  at         timestamptz not null default now(),        -- 第一次看
  last_at    timestamptz not null default now(),        -- 最後一次（自動更新也算）
  times      integer not null default 1,
  who        text not null,                             -- 營運在後台填的名字
  action     text not null,                             -- view（打開一段對話）| search（搜尋對話內容）
  conv       bigint,                                    -- 不設外鍵：對話被刪了，紀錄還要在
  user_code  text,
  char_name  text,
  detail     text
);
create index if not exists warmth_ops_access_log_at on public.warmth_ops_access_log(last_at desc);

alter table public.warmth_chat_convs enable row level security;
alter table public.warmth_chat_msgs enable row level security;
alter table public.warmth_ops_access_log enable row level security;
revoke all on public.warmth_chat_convs, public.warmth_chat_msgs, public.warmth_ops_access_log from anon, authenticated;

-- 安全規則：照字詞標記（只是提醒營運看，不會擋訊息、不會通知任何人）
create or replace function public.warmth_chat__flag(p_text text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_text is null or p_text = '' then null
    when p_text ~* '(自殺|自杀|想死|不想活|活不下去|輕生|轻生|割腕|跳樓|跳楼|結束生命|结束生命|kill myself|suicide)' then 'selfharm'
    when p_text ~* '(未成年|國中生|国中生|初中生|小學生|小学生|國小|小学|蘿莉|萝莉|正太|(^|[^0-9])([1-9]|1[0-7])\s*[歲岁])'
     and p_text ~* '(做愛|做爱|性交|性行為|性行为|裸照|裸體|裸体|脫光|脱光|上床|色情)' then 'minor_sexual'
    when p_text ~* '(殺了你|杀了你|殺死|杀死|砍死|弄死你|炸彈|炸弹|捅死)' then 'violence'
    else null end
$$;

-- App 送來的一批訊息（llm 函式 /chat/sync，用登入者的帳號 id 呼叫）
create or replace function public.warmth_chat_ingest(p_user uuid, p_items jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare it jsonb; cid bigint; f text; fresh boolean; got integer := 0; t timestamptz;
begin
  if p_user is null or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'CHAT_BAD: 格式不對'; end if;
  for it in select value from jsonb_array_elements(p_items) limit 60 loop
    if coalesce(it->>'conv', '') = '' or coalesce(it->>'msg', '') = '' then continue; end if;
    t := least(coalesce((it->>'at')::timestamptz, now()), now() + interval '5 minutes');
    insert into warmth_chat_convs(user_id, conv_id, conv_type, char_id, char_name, first_at, last_at)
      values (p_user, left(it->>'conv', 80), coalesce(nullif(left(it->>'type', 12), ''), 'direct'), nullif(left(it->>'char', 80), ''), nullif(left(it->>'charName', 60), ''), t, t)
      on conflict (user_id, conv_id) do update set
        char_name = coalesce(excluded.char_name, warmth_chat_convs.char_name),
        char_id = coalesce(excluded.char_id, warmth_chat_convs.char_id),
        conv_type = excluded.conv_type
      returning id into cid;
    f := warmth_chat__flag(it->>'text');
    insert into warmth_chat_msgs(conv, user_id, msg_id, sender, sender_name, kind, content, flag, at)
      values (cid, p_user, left(it->>'msg', 80),
              case when it->>'sender' in ('user', 'system') then it->>'sender' else 'char' end,
              nullif(left(it->>'senderName', 60), ''), left(coalesce(nullif(it->>'kind', ''), 'text'), 20), left(coalesce(it->>'text', ''), 4000), f, t)
      on conflict (user_id, msg_id) do update set content = excluded.content, flag = coalesce(excluded.flag, warmth_chat_msgs.flag)
      returning (xmax = 0) into fresh;
    update warmth_chat_convs c set
      n = c.n + case when fresh then 1 else 0 end,
      last_at = greatest(c.last_at, t),
      flags = (select count(*) from warmth_chat_msgs m where m.conv = cid and m.flag is not null),
      flag_kinds = case when f is null or f = any(c.flag_kinds) then c.flag_kinds else c.flag_kinds || f end
      where c.id = cid;
    got := got + 1;
  end loop;
  -- 偶爾清掉太舊的（預設 180 天）
  if random() < 0.02 then
    delete from warmth_chat_msgs where at < now() - make_interval(days => coalesce((select (value #>> '{}')::int from warmth_config where key = 'chat_log_days'), 180));
    delete from warmth_chat_convs c where not exists (select 1 from warmth_chat_msgs m where m.conv = c.id) and c.last_at < now() - interval '30 days';
  end if;
  return json_build_object('ok', true, 'n', got);
end $$;

-- 使用者檢舉自己這邊的一段對話（例如角色說了不該說的話）：營運在後台「被檢舉」看得到
create or replace function public.warmth_chat_report(p_user uuid, p_conv text, p_reason text) returns json
language plpgsql security definer set search_path = public as $$
declare cid bigint;
begin
  update warmth_chat_convs set reported_at = now(), report_reason = left(coalesce(p_reason, ''), 300)
    where user_id = p_user and conv_id = p_conv returning id into cid;
  if cid is null then raise exception 'CHAT_NONE: 這段對話還沒有同步到後端'; end if;
  return json_build_object('ok', true);
end $$;

-- ----- 營運：列表（不含訊息內容；用關鍵字搜尋內容時留存取紀錄）-----
create or replace function public.warmth_admin_chat_list(p_filter text, p_q text, p_limit integer, p_who text) returns json
language plpgsql security definer set search_path = public, auth as $$
declare q text := nullif(trim(coalesce(p_q, '')), ''); pat text; out json;
begin
  if q is not null then
    if coalesce(trim(p_who), '') = '' then raise exception 'CHAT_WHO: 要先填你的名字'; end if;
    pat := '%' || replace(replace(replace(left(q, 40), '\', '\\'), '%', '\%'), '_', '\_') || '%';
    insert into warmth_ops_access_log(who, action, detail) values (left(p_who, 30), 'search', left(q, 40));
  end if;
  select coalesce(json_agg(r), '[]'::json) into out from (
    select c.id, warmth_user_code(c.user_id) as user_code, c.conv_type, c.char_name, c.n, c.flags, c.flag_kinds,
           c.reported_at, c.report_reason, c.first_at, c.last_at,
           case when pat is null then null else (select count(*) from warmth_chat_msgs m where m.conv = c.id and m.content ilike pat) end as hits
    from warmth_chat_convs c
    where (coalesce(p_filter, '') in ('', 'all')
           or (p_filter = 'flagged' and c.flags > 0)
           or (p_filter = 'reported' and c.reported_at is not null))
      and (pat is null
           or c.char_name ilike pat
           or warmth_user_code(c.user_id) = upper(q)
           or exists (select 1 from warmth_chat_msgs m where m.conv = c.id and m.content ilike pat))
    order by c.last_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) r;
  return out;
end $$;

create or replace function public.warmth_admin_chat_counts() returns json
language sql security definer set search_path = public as $$
  select json_build_object(
    'all', (select count(*) from warmth_chat_convs),
    'active', (select count(*) from warmth_chat_convs where last_at > now() - interval '1 day'),
    'flagged', (select count(*) from warmth_chat_convs where flags > 0),
    'reported', (select count(*) from warmth_chat_convs where reported_at is not null))
$$;

-- ----- 營運：打開一段對話（每次都留存取紀錄）-----
create or replace function public.warmth_admin_chat_view(p_id bigint, p_who text, p_after bigint) returns json
language plpgsql security definer set search_path = public, auth as $$
declare c warmth_chat_convs; code text; lid bigint; msgs json;
begin
  if coalesce(trim(p_who), '') = '' then raise exception 'CHAT_WHO: 要先填你的名字'; end if;
  select * into c from warmth_chat_convs where id = p_id;
  if not found then raise exception 'CHAT_NONE: 找不到這段對話'; end if;
  code := warmth_user_code(c.user_id);
  update warmth_ops_access_log set last_at = now(), times = times + 1
    where id = (select id from warmth_ops_access_log where who = left(p_who, 30) and action = 'view' and conv = p_id and last_at > now() - interval '5 minutes' order by last_at desc limit 1)
    returning id into lid;
  if lid is null then
    insert into warmth_ops_access_log(who, action, conv, user_code, char_name) values (left(p_who, 30), 'view', p_id, code, c.char_name) returning id into lid;
  end if;
  select coalesce(json_agg(x order by x.id), '[]'::json) into msgs from (
    select m.id, m.sender, m.sender_name, m.kind, m.content, m.flag, m.at from warmth_chat_msgs m
    where m.conv = p_id and m.id > coalesce(p_after, 0) order by m.id desc limit 300
  ) x;
  return json_build_object('conv', json_build_object('id', c.id, 'user_code', code, 'conv_type', c.conv_type, 'char_name', c.char_name, 'n', c.n, 'flags', c.flags,
           'flag_kinds', c.flag_kinds, 'reported_at', c.reported_at, 'report_reason', c.report_reason, 'first_at', c.first_at, 'last_at', c.last_at),
         'messages', msgs, 'logged', lid);
end $$;

create or replace function public.warmth_admin_access_log(p_limit integer) returns json
language sql security definer set search_path = public as $$
  select coalesce(json_agg(r), '[]'::json) from (
    select id, at, last_at, times, who, action, conv, user_code, char_name, detail from warmth_ops_access_log
    order by last_at desc limit least(greatest(coalesce(p_limit, 100), 1), 500)) r
$$;

-- ===================== 贈送 =====================
create table if not exists public.warmth_gifts (
  id           bigserial primary key,
  created_at   timestamptz not null default now(),
  created_by   text not null default '',
  target       text not null check (target in ('user', 'all', 'filter')),
  target_user  uuid references auth.users(id) on delete cascade,
  filter       jsonb not null default '{}'::jsonb,     -- { tier: free|paid, min_days: 註冊滿幾天, active_days: 最近幾天登入過 }
  coins        bigint not null default 0 check (coins between 0 and 1000000),
  member_tier  text check (member_tier is null or member_tier in ('lite', 'plus', 'premium', 'pro', 'infinity')),
  member_days  integer check (member_days is null or member_days between 1 and 366),
  pass_tier    text check (pass_tier is null or pass_tier in ('lite', 'plus', 'premium', 'pro', 'infinity')),
  message      text not null default '' check (char_length(message) <= 120),
  expires_at   timestamptz not null,
  revoked_at   timestamptz,
  constraint warmth_gifts_something check (coins > 0 or (member_tier is not null and member_days is not null) or pass_tier is not null),
  constraint warmth_gifts_user check ((target = 'user') = (target_user is not null))
);
create table if not exists public.warmth_gift_claims (
  gift_id     bigint not null references public.warmth_gifts(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  claimed_at  timestamptz not null default now(),
  primary key (gift_id, user_id)
);
alter table public.warmth_gifts enable row level security;
alter table public.warmth_gift_claims enable row level security;
revoke all on public.warmth_gifts, public.warmth_gift_claims from anon, authenticated;

create or replace function public.warmth_tier_rank(t text) returns integer
language sql immutable as $$ select coalesce(array_position(array['free', 'lite', 'plus', 'premium', 'pro', 'infinity'], t), 1) - 1 $$;

-- 這個帳號是不是這份禮物的對象（不看過期、收回、領過沒）
create or replace function public.warmth_gift__for(g public.warmth_gifts, p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public, auth as $$
declare u auth.users; m warmth_members; paid boolean; f jsonb := coalesce(g.filter, '{}'::jsonb);
begin
  if g.target = 'user' then return g.target_user = p_user; end if;
  select * into u from auth.users where id = p_user;
  if not found or u.created_at > g.created_at then return false; end if;      -- 送出之後才註冊的不算
  if g.target = 'all' then return true; end if;
  select * into m from warmth_members where user_id = p_user;
  paid := found and m.tier <> 'free' and (m.tier_until is null or m.tier_until > g.created_at);
  if f->>'tier' = 'free' and paid then return false; end if;
  if f->>'tier' = 'paid' and not paid then return false; end if;
  if coalesce((f->>'min_days')::int, 0) > 0 and u.created_at > g.created_at - make_interval(days => (f->>'min_days')::int) then return false; end if;
  if coalesce((f->>'active_days')::int, 0) > 0 and coalesce(u.last_sign_in_at, u.created_at) < g.created_at - make_interval(days => (f->>'active_days')::int) then return false; end if;
  return true;
end $$;

create or replace function public.warmth_gift__json(g public.warmth_gifts) returns json
language sql stable set search_path = public as $$
  select json_build_object('id', g.id, 'coins', g.coins, 'member_tier', g.member_tier, 'member_days', g.member_days, 'pass_tier', g.pass_tier,
                           'message', g.message, 'created_at', g.created_at, 'expires_at', g.expires_at)
$$;

-- 使用者：還沒領的禮物
create or replace function public.warmth_gifts_for(p_user uuid) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(warmth_gift__json(g) order by g.created_at), '[]'::json) from warmth_gifts g
  where g.revoked_at is null and g.expires_at > now()
    and not exists (select 1 from warmth_gift_claims c where c.gift_id = g.id and c.user_id = p_user)
    and warmth_gift__for(g, p_user)
$$;

-- 使用者：收下（同一份只能領一次；寫領取紀錄和入帳在同一個交易裡）
create or replace function public.warmth_gift_claim(p_user uuid, p_gift bigint) returns json
language plpgsql security definer set search_path = public, auth as $$
declare g warmth_gifts; m warmth_members; got boolean := false; d integer; base timestamptz;
begin
  select * into g from warmth_gifts where id = p_gift for share;
  if not found or g.revoked_at is not null then raise exception 'GIFT_GONE: 這份禮物已經收回了'; end if;
  if not warmth_gift__for(g, p_user) then raise exception 'GIFT_NOTYOURS: 這份禮物不是送給這個帳號的'; end if;
  insert into warmth_gift_claims(gift_id, user_id) values (g.id, p_user) on conflict do nothing returning true into got;
  if not coalesce(got, false) then return json_build_object('ok', true, 'already', true, 'gift', warmth_gift__json(g)); end if;
  if g.expires_at <= now() then raise exception 'GIFT_EXPIRED: 這份禮物已經過期了'; end if;   -- raise 會把上面的領取紀錄一起復原

  if g.coins > 0 then
    perform warmth_coins_add(p_user, 0, 'gift', 'gift-' || g.id, coalesce(nullif(g.message, ''), '營運方贈送'), g.coins);
  end if;
  if g.member_tier is not null or g.pass_tier is not null then
    insert into warmth_members(user_id) values (p_user) on conflict (user_id) do nothing;
    select * into m from warmth_members where user_id = p_user for update;
    if g.member_tier is not null then
      d := g.member_days;
      if m.tier <> 'free' and (m.tier_until is null or m.tier_until > now()) and warmth_tier_rank(m.tier) >= warmth_tier_rank(g.member_tier) then
        -- 已經是一樣或更高等級的會員：不降級，接在現在的到期日後面（沒有到期日的不用動）
        if m.tier_until is not null then update warmth_members set tier_until = m.tier_until + make_interval(days => d), updated_at = now() where user_id = p_user; end if;
      else
        update warmth_members set tier = g.member_tier, tier_until = now() + make_interval(days => d), updated_at = now() where user_id = p_user;
      end if;
    end if;
    if g.pass_tier is not null then
      base := case when m.pass_until > now() and m.pass_tier = g.pass_tier then m.pass_until else now() end;
      update warmth_members set pass_tier = g.pass_tier, pass_from = base, pass_until = base + interval '24 hours', updated_at = now() where user_id = p_user;
    end if;
  end if;
  return json_build_object('ok', true, 'gift', warmth_gift__json(g));
end $$;

-- 營運：送出
create or replace function public.warmth_admin_gift_create(p_by text, p_target text, p_code text, p_filter jsonb, p_coins bigint, p_tier text, p_days integer, p_pass text, p_message text, p_valid_days integer) returns json
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid; g warmth_gifts;
begin
  if p_target not in ('user', 'all', 'filter') then raise exception 'GIFT_BAD: 對象只能是單一使用者、全部使用者或篩選條件'; end if;
  if p_target = 'user' then
    select id into uid from auth.users where warmth_user_code(id) = upper(trim(coalesce(p_code, ''))) limit 1;
    if uid is null then raise exception 'GIFT_NOUSER: 找不到這個使用者代號'; end if;
  end if;
  if coalesce(p_valid_days, 0) < 1 or p_valid_days > 365 then raise exception 'GIFT_BAD: 有效期限要在 1 到 365 天之間'; end if;
  begin
    insert into warmth_gifts(created_by, target, target_user, filter, coins, member_tier, member_days, pass_tier, message, expires_at)
      values (left(coalesce(p_by, ''), 30), p_target, uid, case when p_target = 'filter' then coalesce(p_filter, '{}'::jsonb) else '{}'::jsonb end,
              coalesce(p_coins, 0), nullif(p_tier, ''), case when nullif(p_tier, '') is null then null else p_days end, nullif(p_pass, ''),
              left(coalesce(p_message, ''), 120), now() + make_interval(days => p_valid_days))
      returning * into g;
  exception when check_violation then raise exception 'GIFT_BAD: 贈品的內容不對（虹幣 1～1,000,000 枚、會員 1～366 天）';
  end;
  return json_build_object('ok', true, 'id', g.id);
end $$;

-- 營運：列表（發放＝符合條件的帳號數；領取＝真的按了「收下」的人數）
create or replace function public.warmth_admin_gift_list(p_limit integer) returns json
language sql stable security definer set search_path = public, auth as $$
  select coalesce(json_agg(r order by r.created_at desc), '[]'::json) from (
    select g.id, g.created_at, g.created_by, g.target, warmth_user_code(g.target_user) as user_code, g.filter, g.coins, g.member_tier, g.member_days, g.pass_tier,
           g.message, g.expires_at, g.revoked_at,
           case when g.target = 'user' then 1 else (select count(*) from auth.users u where warmth_gift__for(g, u.id)) end as eligible,
           (select count(*) from warmth_gift_claims c where c.gift_id = g.id) as claimed,
           (select max(claimed_at) from warmth_gift_claims c where c.gift_id = g.id) as last_claim
    from warmth_gifts g order by g.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) r
$$;

create or replace function public.warmth_admin_gift_revoke(p_id bigint) returns json
language plpgsql security definer set search_path = public as $$
begin
  update warmth_gifts set revoked_at = now() where id = p_id and revoked_at is null;
  if not found then raise exception 'GIFT_GONE: 找不到這份禮物，或已經收回了'; end if;
  return json_build_object('ok', true);
end $$;

-- ===================== 權限：只給 service_role（llm 函式） =====================
do $$
declare f text;
begin
  foreach f in array array[
    'warmth_chat_ingest(uuid, jsonb)', 'warmth_chat_report(uuid, text, text)',
    'warmth_admin_chat_list(text, text, integer, text)', 'warmth_admin_chat_counts()', 'warmth_admin_chat_view(bigint, text, bigint)', 'warmth_admin_access_log(integer)',
    'warmth_gifts_for(uuid)', 'warmth_gift_claim(uuid, bigint)',
    'warmth_admin_gift_create(text, text, text, jsonb, bigint, text, integer, text, text, integer)', 'warmth_admin_gift_list(integer)', 'warmth_admin_gift_revoke(bigint)',
    'warmth_gift__for(public.warmth_gifts, uuid)', 'warmth_user_code(uuid)'
  ] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

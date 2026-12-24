-- 好友關係：虹信號與 UID、八種添加方式、邀請連結、面對面、驗證問題、陌生訊息、
-- 標籤與多層分組、星標、特別關注、暫時隱藏、共同暱稱、自訂狀態、紀念日與認識時間軸。
-- 需要 20270104_warmth_link 與 20270109_warmth_friends。可以重複執行。
-- 加好友一定要雙方同意：申請要對方接受；面對面要兩邊都點對方；免審核的邀請是主人事先同意的一次性連結，
-- 「直接通過」是本人自己打開的開關（受保護帳號不能開）。
begin;
set local lock_timeout = '5s';

/* ---------- 名片：虹信號、UID、簽名、狀態、隱私 ---------- */
alter table public.warmth_link_profiles
  add column if not exists handle text,
  add column if not exists handle_at timestamptz,
  add column if not exists uid bigint,
  add column if not exists sign text not null default '',
  add column if not exists privacy jsonb not null default '{}'::jsonb,
  add column if not exists mood jsonb,
  add column if not exists ask jsonb;

-- 換掉或註銷的虹信號保留 30 天，避免馬上被別人拿去冒充
create table if not exists public.warmth_link_old_handles (
  handle text primary key check (handle = lower(handle)),
  pid uuid,
  until timestamptz not null
);

create or replace function public.warmth_link__handle() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare s text; n integer := 4; i integer := 0;
begin
  loop
    s := 'WARMTH_' || lpad(floor(random() * power(10, n))::bigint::text, n, '0');
    exit when not exists (select from public.warmth_link_profiles where lower(handle) = lower(s))
      and not exists (select from public.warmth_link_old_handles where handle = lower(s) and until > now());
    i := i + 1; if i % 6 = 0 and n < 10 then n := n + 1; end if;
  end loop;
  return s;
end $$;

create or replace function public.warmth_link__uid_new() returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare v bigint;
begin
  loop
    v := 100000000 + floor(random() * 900000000)::bigint;
    exit when not exists (select from public.warmth_link_profiles where uid = v);
  end loop;
  return v;
end $$;

create or replace function public.warmth_link__ids() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.handle is not null then
      insert into public.warmth_link_old_handles(handle, pid, until) values (lower(old.handle), null, now() + interval '30 days')
      on conflict (handle) do update set pid = null, until = excluded.until;
    end if;
    return old;
  end if;
  new.handle := coalesce(new.handle, public.warmth_link__handle());
  new.uid := coalesce(new.uid, public.warmth_link__uid_new());
  return new;
end $$;
drop trigger if exists warmth_link_ids on public.warmth_link_profiles;
create trigger warmth_link_ids before insert or delete on public.warmth_link_profiles
  for each row execute function public.warmth_link__ids();

do $$
declare r record;
begin
  for r in select id from public.warmth_link_profiles where handle is null or uid is null order by created_at loop
    update public.warmth_link_profiles
       set handle = coalesce(handle, public.warmth_link__handle()), uid = coalesce(uid, public.warmth_link__uid_new())
     where id = r.id;
  end loop;
  if not exists (select from pg_constraint where conname = 'warmth_link_profiles_handle_ok') then
    alter table public.warmth_link_profiles
      add constraint warmth_link_profiles_handle_ok check (handle ~ '^[A-Za-z][A-Za-z0-9_]{3,19}$'),
      add constraint warmth_link_profiles_sign_ok check (char_length(sign) <= 60);
  end if;
end $$;
alter table public.warmth_link_profiles alter column handle set not null, alter column uid set not null;
create unique index if not exists warmth_link_profiles_handle on public.warmth_link_profiles (lower(handle));
create unique index if not exists warmth_link_profiles_uid on public.warmth_link_profiles (uid);

-- 隱私開關。沒設過時：手機號碼預設找不到、「直接通過」（auto）預設關，其他預設可以；受保護帳號一律不能被搜尋到，也不會自動通過
create or replace function public.warmth_link__can(p uuid, k text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when k in ('handle', 'uid', 'phone', 'group', 'card', 'strangers', 'mood', 'auto') and public.warmth_link__minor(p) then false
    else coalesce((select (privacy ->> k)::boolean from public.warmth_link_profiles where id = p), k not in ('phone', 'auto')) end
$$;

create or replace function public.warmth_link_privacy(p_options jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); protected boolean := public.warmth_link__minor(me); k text; clean jsonb := '{}'; r public.warmth_link_profiles;
begin
  if p_options is not null then
    if jsonb_typeof(p_options) <> 'object' then raise exception 'LINK_BAD: 設定的格式不對'; end if;
    if p_options ->> 'presence' not in ('online', 'busy', 'hidden') then raise exception 'LINK_BAD: 沒有這種在線狀態'; end if;
    perform public.warmth_link__hit(me, 'privacy', 90, interval '10 minutes', '設定改得太快了，等一下再改');
    foreach k in array array['handle', 'uid', 'phone', 'group', 'card', 'strangers', 'receipts', 'mutual', 'mood', 'auto'] loop
      if jsonb_typeof(p_options -> k) = 'boolean' then clean := clean || jsonb_build_object(k, p_options -> k); end if;
    end loop;
    update public.warmth_link_profiles set
      requests_on = coalesce((p_options ->> 'requests')::boolean, requests_on),
      searchable = not protected and coalesce((p_options ->> 'searchable')::boolean, searchable),
      presence = case when protected then 'hidden' else coalesce(p_options ->> 'presence', presence) end,
      privacy = privacy || clean
    where id = me;
    if p_options ?| array['mood', 'presence'] then
      perform public.warmth_link__wake(array(select friend_id from public.warmth_link_friends where user_id = me), 'list');
    end if;
  end if;
  select * into r from public.warmth_link_profiles where id = me;
  return jsonb_build_object('requests', r.requests_on, 'searchable', r.searchable and not protected, 'protected', protected,
    'presence', case when protected then 'hidden' else r.presence end,
    'handle', public.warmth_link__can(me, 'handle'), 'uid', public.warmth_link__can(me, 'uid'), 'phone', public.warmth_link__can(me, 'phone'),
    'group', public.warmth_link__can(me, 'group'), 'card', public.warmth_link__can(me, 'card'), 'strangers', public.warmth_link__can(me, 'strangers'),
    'receipts', public.warmth_link__can(me, 'receipts'), 'mutual', public.warmth_link__can(me, 'mutual'), 'mood', public.warmth_link__can(me, 'mood'),
    'auto', public.warmth_link__can(me, 'auto'),
    'tel', (select nullif(right(to_jsonb(u) ->> 'phone', 3), '') from auth.users u where u.id = r.user_id),   -- 綁定的手機號碼只回最後三碼，讓本人認得出是哪一支
    'ask', case when r.ask is null then null else jsonb_build_object('q', r.ask ->> 'q', 'exact', r.ask ? 'a') end);
end $$;

create or replace function public.warmth_link__self(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'code', code, 'nickname', nickname, 'avatar', avatar, 'created_at', created_at,
    'handle', handle, 'handle_at', handle_at, 'uid', uid, 'sign', sign,
    'mood', case when mood ->> 'until' is null or (mood ->> 'until')::timestamptz > now() then mood end)
  from public.warmth_link_profiles where id = p
$$;

create or replace function public.warmth_link_hello(p_nick text default null, p_avatar text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := public.warmth_link__uid(); r public.warmth_link_profiles; v_nick text; v_av text; i integer;
begin
  select * into r from public.warmth_link_profiles where user_id = v_uid;
  if r.id is null then
    v_nick := public.warmth_link__line(p_nick, 24);
    if v_nick = '' then v_nick := '旅人'; end if;
    begin v_av := public.warmth_link__img(p_avatar, 204800, '頭像'); exception when others then v_av := null; end;
    for i in 1..5 loop
      begin
        insert into public.warmth_link_profiles(user_id, code, nickname, avatar)
        values (v_uid, public.warmth_link__code(), v_nick, v_av) returning * into r;
        exit;
      exception when unique_violation then
        select * into r from public.warmth_link_profiles where user_id = v_uid;
        exit when r.id is not null;
      end;
    end loop;
    if r.id is null then raise exception 'LINK_BAD: 好友碼產生失敗，請再試一次'; end if;
  end if;
  return public.warmth_link__self(r.id);
end $$;

drop function if exists public.warmth_link_profile_set(text, text);
create or replace function public.warmth_link_profile_set(p_nick text default null, p_avatar text default null, p_sign text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_nick text;
begin
  if p_nick is not null then
    v_nick := public.warmth_link__line(p_nick, 24);
    if v_nick = '' then raise exception 'LINK_BAD: 暱稱不能空白'; end if;
    update public.warmth_link_profiles set nickname = v_nick, updated_at = now() where id = me;
  end if;
  if p_avatar is not null then
    update public.warmth_link_profiles set avatar = public.warmth_link__img(p_avatar, 204800, '頭像'), updated_at = now() where id = me;
  end if;
  if p_sign is not null then
    perform public.warmth_link__safe(p_sign);
    update public.warmth_link_profiles set sign = public.warmth_link__line(p_sign, 60), updated_at = now() where id = me;
  end if;
  return public.warmth_link__self(me);
end $$;

-- 虹信號：第一次改不限時間，之後 30 天改一次；不分大小寫，全站唯一
create or replace function public.warmth_link_handle_set(p_handle text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s text := btrim(coalesce(p_handle, '')); r public.warmth_link_profiles;
begin
  if s !~ '^[A-Za-z][A-Za-z0-9_]{3,19}$' then raise exception 'LINK_BAD: 虹信號要 4 到 20 個字，英文字母開頭，只能用英文、數字和底線'; end if;
  if s ~* '^(warmth|yuwen|official|admin|system|support|staff|angelnet)(_|$)' then raise exception 'LINK_BAD: 這個虹信號保留給系統使用'; end if;
  perform public.warmth_link__hit(me, 'handle', 20, interval '1 hour', '試得太頻繁了，等一下再改');
  select * into r from public.warmth_link_profiles where id = me for update;
  if s = r.handle then return public.warmth_link__self(me); end if;
  if lower(s) <> lower(r.handle) then
    if r.handle_at > now() - interval '30 days' then
      raise exception 'LINK_TOO_LATE: 虹信號 30 天只能改一次，% 之後可以再改', to_char(r.handle_at + interval '30 days', 'YYYY-MM-DD');
    end if;
    if exists (select from public.warmth_link_profiles where lower(handle) = lower(s))
      or exists (select from public.warmth_link_old_handles where handle = lower(s) and until > now() and pid is distinct from me) then
      raise exception 'LINK_TAKEN: 這個虹信號已經有人用了';
    end if;
    insert into public.warmth_link_old_handles(handle, pid, until) values (lower(r.handle), me, now() + interval '30 days')
      on conflict (handle) do update set pid = excluded.pid, until = excluded.until;
    delete from public.warmth_link_old_handles where handle = lower(s) or until < now();
  end if;
  begin
    update public.warmth_link_profiles set handle = s, handle_at = now(), updated_at = now() where id = me;
  exception when unique_violation then raise exception 'LINK_TAKEN: 這個虹信號已經有人用了'; end;
  return public.warmth_link__self(me);
end $$;

-- 個人狀態：學習中、遊戲中、忙碌、休息或自己寫；可以設多久後自動消失、給誰看。
-- icon 是畫面上那個小圖示的名字；who、tags、people 只存在自己這邊，別人拿到的狀態裡沒有這三欄
create or replace function public.warmth_link_mood(p_mood jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v jsonb; mins integer; w text := coalesce(p_mood ->> 'who', 'friends'); k text;
begin
  perform public.warmth_link__hit(me, 'mood', 30, interval '1 hour', '狀態換得太頻繁了，休息一下');
  if p_mood is not null and coalesce(p_mood ->> 'key', '') <> '' then
    if p_mood ->> 'key' not in ('study', 'game', 'busy', 'rest', 'work', 'music', 'read', 'travel', 'custom') then raise exception 'LINK_BAD: 沒有這種狀態'; end if;
    if w not in ('friends', 'tags', 'except', 'me') then raise exception 'LINK_BAD: 狀態只能給好友看'; end if;
    perform public.warmth_link__safe(p_mood ->> 'text');
    mins := public.warmth_link__int(p_mood, 'minutes', 1, 10080);
    v := jsonb_build_object('key', p_mood ->> 'key', 'text', public.warmth_link__line(p_mood ->> 'text', 24),
      'emoji', left(btrim(coalesce(p_mood ->> 'emoji', '')), 8), 'at', now()) ||
      case when mins is null then '{}'::jsonb else jsonb_build_object('until', now() + make_interval(mins => mins)) end ||
      case when p_mood ->> 'icon' ~ '^[a-z][a-z0-9-]{1,23}$' then jsonb_build_object('icon', p_mood ->> 'icon') else '{}'::jsonb end ||
      case when w = 'friends' then '{}'::jsonb else jsonb_build_object('who', w) end;
    if w in ('tags', 'except') then
      foreach k in array array['tags', 'people'] loop
        if jsonb_typeof(p_mood -> k) = 'array' then
          v := v || jsonb_build_object(k, (select coalesce(jsonb_agg(x.id), '[]'::jsonb) from (select distinct e.id from jsonb_array_elements_text(p_mood -> k) as e(id)
            where e.id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' limit 500) x));
        end if;
      end loop;
    end if;
  end if;
  update public.warmth_link_profiles set mood = v where id = me;
  perform public.warmth_link__wake(array(select friend_id from public.warmth_link_friends where user_id = me) || me, 'mood');
  return coalesce(v, '{}'::jsonb);
end $$;

/* ---------- 好友：來源、標籤、分組、星標、可見範圍 ---------- */
alter table public.warmth_link_friends
  add column if not exists folder uuid,
  add column if not exists starred boolean not null default false,
  add column if not exists hidden boolean not null default false,
  add column if not exists special boolean not null default false,
  add column if not exists ring text not null default '',
  add column if not exists memo text not null default '',
  add column if not exists source jsonb not null default '{}'::jsonb,
  add column if not exists see_me boolean not null default false,
  add column if not exists see_them boolean not null default true;

create table if not exists public.warmth_link_folders (
  id uuid primary key default gen_random_uuid(),
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  parent uuid references public.warmth_link_folders(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  pos integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists warmth_link_folders_pid on public.warmth_link_folders (pid, parent, pos);

create table if not exists public.warmth_link_tags (
  id uuid primary key default gen_random_uuid(),
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  color smallint not null default 0 check (color between 0 and 11),
  pos integer not null default 0,
  created_at timestamptz not null default now(),
  unique (pid, name)
);
create table if not exists public.warmth_link_tag_members (
  tag uuid not null references public.warmth_link_tags(id) on delete cascade,
  pid uuid not null,
  friend uuid not null,
  primary key (tag, friend),
  foreign key (pid, friend) references public.warmth_link_friends(user_id, friend_id) on delete cascade
);
create index if not exists warmth_link_tag_members_friend on public.warmth_link_tag_members (pid, friend);

do $$ begin
  if not exists (select from pg_constraint where conname = 'warmth_link_friends_folder_fk') then
    alter table public.warmth_link_friends
      add constraint warmth_link_friends_folder_fk foreign key (folder) references public.warmth_link_folders(id) on delete set null,
      add constraint warmth_link_friends_more_ok check (char_length(memo) <= 200 and char_length(ring) <= 24 and octet_length(source::text) <= 1000);
  end if;
  -- 舊版的單一分組文字轉成標籤，一個人原本在哪一組現在就有那個標籤
  insert into public.warmth_link_tags(pid, name) select distinct user_id, left(label, 16) from public.warmth_link_friends where label <> '' on conflict do nothing;
  insert into public.warmth_link_tag_members(tag, pid, friend)
    select t.id, f.user_id, f.friend_id from public.warmth_link_friends f join public.warmth_link_tags t on t.pid = f.user_id and t.name = left(f.label, 16)
    where f.label <> '' on conflict do nothing;
  update public.warmth_link_friends set label = '' where label <> '';
end $$;

-- 兩個人共同的資料：共同暱稱（對方同意才生效）
create table if not exists public.warmth_link_pairs (
  a uuid not null references public.warmth_link_profiles(id) on delete cascade,
  b uuid not null references public.warmth_link_profiles(id) on delete cascade,
  nick text not null default '' check (char_length(nick) <= 20),
  want text not null default '' check (char_length(want) <= 20),
  want_by uuid,
  primary key (a, b), check (a < b)
);
alter table public.warmth_link_pairs add column if not exists nick_at timestamptz;   -- 什麼時候說好的，時間軸用
-- 紀念日與時間軸。shared＝兩個人都看得到，要對方同意才會放進去（state＝wait 時對方只看到邀請）
create table if not exists public.warmth_link_days (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references public.warmth_link_profiles(id) on delete cascade,
  b uuid not null references public.warmth_link_profiles(id) on delete cascade,
  author uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null check (kind in ('day', 'event')),
  title text not null check (char_length(title) between 1 and 40),
  body text not null default '' check (char_length(body) <= 300),
  day date not null,
  yearly boolean not null default false,
  remind integer not null default 0 check (remind between -1 and 30),
  shared boolean not null default false,
  state text not null default 'ok' check (state in ('ok', 'wait')),
  created_at timestamptz not null default now(),
  check (a < b)
);
create index if not exists warmth_link_days_pair on public.warmth_link_days (a, b, day);

create or replace function public.warmth_link__pair_end() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.warmth_link_pairs where a = least(old.user_id, old.friend_id) and b = greatest(old.user_id, old.friend_id);
  delete from public.warmth_link_days where a = least(old.user_id, old.friend_id) and b = greatest(old.user_id, old.friend_id);
  return null;
end $$;
drop trigger if exists warmth_link_pair_end on public.warmth_link_friends;
create trigger warmth_link_pair_end after delete on public.warmth_link_friends for each row execute function public.warmth_link__pair_end();

/* ---------- 找人與申請 ---------- */
alter table public.warmth_link_requests
  add column if not exists kind text not null default 'add',
  add column if not exists source jsonb not null default '{}'::jsonb,
  add column if not exists question text not null default '',
  add column if not exists answer text not null default '',
  add column if not exists mine jsonb not null default '{}'::jsonb,
  add column if not exists expires_at timestamptz not null default now() + interval '7 days';
alter table public.warmth_link_requests drop constraint if exists warmth_link_requests_status_check;
alter table public.warmth_link_requests add constraint warmth_link_requests_status_check check (status in ('pending', 'accepted', 'declined', 'canceled', 'expired'));
alter table public.warmth_link_requests drop constraint if exists warmth_link_requests_kind_check;
alter table public.warmth_link_requests add constraint warmth_link_requests_kind_check check (kind in ('add', 'talk') and char_length(answer) <= 60 and char_length(question) <= 40);

create table if not exists public.warmth_link_request_notes (
  id bigint generated always as identity primary key,
  req bigint not null references public.warmth_link_requests(id) on delete cascade,
  sender uuid not null references public.warmth_link_profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_link_request_notes_req on public.warmth_link_request_notes (req, id);

-- 看過哪些人的名片、從哪裡看到的：只有自己找到的人才能打開名片和送申請
create table if not exists public.warmth_link_looks (
  viewer uuid not null references public.warmth_link_profiles(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  via text not null,
  ref text not null default '',
  at timestamptz not null default now(),
  primary key (viewer, pid)
);

create table if not exists public.warmth_link_invites (
  code text primary key check (code ~ '^[2-9A-HJ-NP-Z]{10}$'),
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 24),
  uses integer not null default 1 check (uses between 1 and 200),
  used integer not null default 0,
  auto boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (not auto or uses = 1)
);
create index if not exists warmth_link_invites_pid on public.warmth_link_invites (pid, created_at desc);
alter table public.warmth_link_invites add column if not exists until_was timestamptz;   -- 停用之前原本的期限；按錯了可以接回去

create table if not exists public.warmth_link_meets (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[0-9]{4}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists warmth_link_meets_code on public.warmth_link_meets (code, expires_at desc);
create table if not exists public.warmth_link_meet_people (
  meet uuid not null references public.warmth_link_meets(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  primary key (meet, pid)
);
create table if not exists public.warmth_link_meet_picks (
  meet uuid not null,
  who uuid not null,
  whom uuid not null,
  primary key (meet, who, whom),
  foreign key (meet, who) references public.warmth_link_meet_people(meet, pid) on delete cascade,
  foreign key (meet, whom) references public.warmth_link_meet_people(meet, pid) on delete cascade
);

create or replace function public.warmth_link__state(me uuid, p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when p = me then 'self' when public.warmth_link__is_friend(me, p) then 'friend'
    when exists (select from public.warmth_link_blocks where user_id = me and blocked_id = p) then 'blocked'
    when exists (select from public.warmth_link_requests where from_id = p and to_id = me and status = 'pending' and kind = 'add' and expires_at > now()) then 'pending_in'
    when exists (select from public.warmth_link_requests where from_id = me and to_id = p and status in ('pending', 'declined') and kind = 'add' and expires_at > now() and not mine ? 'gone') then 'pending_out'
    else 'none' end
$$;

create or replace function public.warmth_link__mutual(me uuid, p uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when public.warmth_link__can(p, 'mutual') then (select count(*)::integer from public.warmth_link_friends x
    join public.warmth_link_friends y on y.friend_id = x.friend_id and y.user_id = p where x.user_id = me) end
$$;

create or replace function public.warmth_link__mood(me uuid, p uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m jsonb; w text;
begin
  select mood into m from public.warmth_link_profiles where id = p;
  if m is null or (m ->> 'until')::timestamptz <= now() then return null; end if;
  if p = me then return m; end if;
  w := coalesce(m ->> 'who', 'friends');
  if w = 'me' or not public.warmth_link__is_friend(me, p) or not public.warmth_link__can(p, 'mood') then return null; end if;
  if w <> 'friends' then
    if not public.warmth_link__sees(me, p, w, array(select jsonb_array_elements_text(m -> 'tags'))::uuid[], array(select jsonb_array_elements_text(m -> 'people'))::uuid[]) then return null; end if;
  end if;
  return m - array['who', 'tags', 'people'];   -- 不讓人知道自己是被挑出來的，還是有誰被排除
end $$;

-- 名片的摘要：找到人之後先看到的那一小塊
create or replace function public.warmth_link__brief(me uuid, p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'nickname', x.nickname, 'avatar', x.avatar, 'sign', x.sign,
    -- 從同好匹配認識的，成為好友之前兩邊都看不到虹信號（只點名片進來、沒有同群的，不算另外找到過）
    'handle', case when x.id <> me and not public.warmth_link__is_friend(me, x.id) and coalesce(
        (select l.via from public.warmth_link_looks l where l.viewer = me and l.pid = x.id and l.at > now() - interval '2 days' and not (l.via = 'member' and l.ref = '')),
        (select r.source ->> 'by' from public.warmth_link_requests r where (r.from_id = me and r.to_id = x.id) or (r.from_id = x.id and r.to_id = me) order by r.id desc limit 1)) = 'match' then null else x.handle end,
    'state', public.warmth_link__state(me, x.id), 'mutual', public.warmth_link__mutual(me, x.id),
    'ask', case when x.ask is null then null else x.ask ->> 'q' end, 'talk', public.warmth_link__can(x.id, 'strangers'),
    'remark', coalesce((select remark from public.warmth_link_friends where user_id = me and friend_id = x.id), ''),
    'mood', public.warmth_link__mood(me, x.id))
  from public.warmth_link_profiles x where x.id = p
$$;

create or replace function public.warmth_link__look(p_me uuid, p_pid uuid, p_by text, p_ref text default '') returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.warmth_link_looks(viewer, pid, via, ref, at) values (p_me, p_pid, p_by, left(coalesce(p_ref, ''), 40), now())
  on conflict (viewer, pid) do update set via = excluded.via, ref = excluded.ref, at = excluded.at
$$;

create or replace function public.warmth_link__phone(p text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare s text := regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g'); v uuid;
begin
  if s !~ '^[1-9][0-9]{7,14}$' then return null; end if;
  select x.id into v from auth.users u join public.warmth_link_profiles x on x.user_id = u.id
   where u.phone = s and public.warmth_link__can(x.id, 'phone') and x.requests_on limit 1;
  return v;
end $$;

-- 找人。p_by：auto（虹信號、UID、好友碼、手機號碼自己判斷）、code、invite、member、card
create or replace function public.warmth_link_lookup(p_by text, p_key text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s text := btrim(coalesce(p_key, '')); t uuid; how text := p_by; v_ref text := ''; i public.warmth_link_invites; m public.warmth_link_messages;
begin
  if p_by not in ('auto', 'code', 'invite', 'member', 'card') or s = '' or length(s) > 64 then raise exception 'LINK_BAD: 請輸入虹信號、UID 或手機號碼'; end if;
  perform public.warmth_link__hit(me, 'find', 40, interval '10 minutes', '查得太頻繁了，等十分鐘再試');
  if p_by = 'auto' then
    select id into t from public.warmth_link_profiles where lower(handle) = lower(ltrim(s, '@')) and requests_on and (id = me or public.warmth_link__can(id, 'handle'));
    how := 'handle';
    if t is null and s ~ '^[0-9]{9}$' then
      select id into t from public.warmth_link_profiles where uid = s::bigint and requests_on and (id = me or public.warmth_link__can(id, 'uid')); how := 'uid';
    end if;
    if t is null and public.warmth_link__code_in(s) ~ '^[2-9A-HJ-NP-Z]{8}$' then
      select id into t from public.warmth_link_profiles where code = public.warmth_link__code_in(s) and requests_on; how := 'code';
    end if;
    if t is null and s ~ '^\+[1-9][0-9 -]{7,18}$' then t := public.warmth_link__phone(s); how := 'phone'; end if;
  elsif p_by = 'code' then
    select id into t from public.warmth_link_profiles where code = public.warmth_link__code_in(s) and requests_on;
  elsif p_by = 'invite' then
    select * into i from public.warmth_link_invites where code = public.warmth_link__code_in(s) and expires_at > now() and used < uses;
    if i.code is null then return jsonb_build_object('found', false, 'why', 'gone'); end if;
    t := i.pid; v_ref := i.code;
  elsif p_by = 'member' then
    begin t := s::uuid; exception when others then t := null; end;
    select r.name into v_ref from public.warmth_link_members x join public.warmth_link_members y using (room_id) join public.warmth_link_rooms r on r.id = x.room_id
     where x.user_id = me and y.user_id = t and r.kind = 'group' order by r.created_at limit 1;
    -- 自己、好友、申請中、我封鎖的人：本來就看得到名片，不用同群
    if public.warmth_link__state(me, t) = 'none' and (v_ref is null or not public.warmth_link__can(t, 'group')) then return jsonb_build_object('found', false, 'why', 'closed'); end if;
    v_ref := coalesce(v_ref, '');
  else
    if s !~ '^[0-9]{1,18}$' then return jsonb_build_object('found', false); end if;
    m := public.warmth_link__visible(s::bigint, me);
    if m.kind <> 'card' or m.meta #>> '{card,t}' is distinct from 'person' then return jsonb_build_object('found', false); end if;
    t := (m.meta #>> '{card,id}')::uuid; v_ref := public.warmth_link__name(m.sender_id);
    if t is distinct from m.sender_id and not public.warmth_link__can(t, 'card') then return jsonb_build_object('found', false, 'why', 'closed'); end if;
  end if;
  if t is null or exists (select from public.warmth_link_blocks where user_id = t and blocked_id = me) then return jsonb_build_object('found', false); end if;
  if t <> me then perform public.warmth_link__look(me, t, how, v_ref); end if;
  return jsonb_build_object('found', true, 'by', how, 'person', public.warmth_link__brief(me, t),
    'invite', case when i.code is null then null else jsonb_build_object('title', i.title, 'auto', i.auto, 'expires', i.expires_at) end);
end $$;

-- 暱稱搜尋也留下「從哪裡看到」的紀錄，之後才能打開名片
create or replace function public.warmth_link_search(p_query text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); q text := btrim(p_query); hits uuid[]; u uuid;
begin
  perform public.warmth_link__hit(me, 'find', 40, interval '10 minutes', '查得太頻繁了');
  if coalesce(length(q), 0) not between 1 and 36 then raise exception 'LINK_BAD: 請輸入完整暱稱或餘溫 ID'; end if;
  select coalesce(array_agg(id), '{}') into hits from (
    select id from public.warmth_link_profiles where id <> me and searchable and requests_on
      and (lower(nickname) = lower(q) or id::text = lower(q))
      and not public.warmth_link__minor(id) and not public.warmth_link__is_blocked(me, id) order by id limit 10) x;
  foreach u in array hits loop perform public.warmth_link__look(me, u, 'name', ''); end loop;
  return coalesce((select jsonb_agg(public.warmth_link__brief(me, id) order by id) from unnest(hits) id), '[]'::jsonb);
end $$;

-- 手機聯絡人：只比對、不保存。只回自己打開「可用手機號碼找到我」的人
create or replace function public.warmth_link_phones(p_phones text[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s text; t uuid; out jsonb := '[]';
begin
  if coalesce(cardinality(p_phones), 0) not between 1 and 200 then raise exception 'LINK_BAD: 一次最多比對 200 個號碼'; end if;
  perform public.warmth_link__hit(me, 'phones', 8, interval '1 day', '今天比對聯絡人的次數用完了，明天再試');
  foreach s in array p_phones loop
    t := public.warmth_link__phone(s);
    if t is not null and t <> me and not public.warmth_link__is_blocked(me, t) then
      perform public.warmth_link__look(me, t, 'phone', '');
      out := out || jsonb_build_object('phone', s, 'person', public.warmth_link__brief(me, t));
    end if;
  end loop;
  return jsonb_build_object('people', out);
end $$;

-- 以前是好友，後來對方離開了（刪掉我或封鎖我，兩種看起來一樣），我這邊還留著那個聊天室
create or replace function public.warmth_link__left(me uuid, p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not public.warmth_link__is_friend(me, p) and exists (select from public.warmth_link_rooms r join public.warmth_link_members m on m.room_id = r.id and m.user_id = me
    where r.kind = 'direct' and r.a_id = least(me, p) and r.b_id = greatest(me, p))
$$;

-- 能不能看這個人的名片：自己、好友、以前的好友、同一個聊天室、有申請往來，或兩天內用上面的方式找到過
create or replace function public.warmth_link__met(me uuid, p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p = me or public.warmth_link__is_friend(me, p) or public.warmth_link__left(me, p)
    or exists (select from public.warmth_link_looks where viewer = me and pid = p and at > now() - interval '2 days')
    or exists (select from public.warmth_link_requests where status = 'pending' and ((from_id = p and to_id = me) or (from_id = me and to_id = p)))
    or exists (select from public.warmth_link_members x join public.warmth_link_members y using (room_id) where x.user_id = me and y.user_id = p)
$$;

-- 封鎖：不再是好友、對方加不了你、傳不了訊息。可以封鎖有過交集的人：好友、同一個聊天室、有申請往來、
-- 自己找到過的、檢舉過的（檢舉陌生人之後要能馬上封鎖），還有一天內剛解除封鎖的（按錯了可以復原）
create or replace function public.warmth_link_block(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); known boolean;
begin
  if p_user is null or p_user = me then raise exception 'LINK_BAD: 不能封鎖自己'; end if;
  known := public.warmth_link__is_friend(me, p_user)
    or exists (select from public.warmth_link_members a join public.warmth_link_members b using (room_id) where a.user_id = me and b.user_id = p_user)
    or exists (select from public.warmth_link_rooms r where r.kind = 'direct' and r.a_id = least(me, p_user) and r.b_id = greatest(me, p_user))
    or exists (select from public.warmth_link_requests where (from_id = p_user and to_id = me) or (from_id = me and to_id = p_user))
    or exists (select from public.warmth_link_looks where viewer = me and pid = p_user)
    or exists (select from public.warmth_link_blocks where user_id = me and blocked_id = p_user)
    or exists (select from public.warmth_link_rate where user_id = me and what = 'unblock:' || p_user and at > now() - interval '1 day');
  if not known and to_regclass('public.warmth_link_reports') is not null then
    select exists (select from public.warmth_link_reports where reporter = me and target = p_user) into known;
  end if;
  if not known or not exists (select from public.warmth_link_profiles where id = p_user) then raise exception 'LINK_NOT_FOUND: 找不到這個人'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if (select count(*) from public.warmth_link_blocks where user_id = me) >= 500 then raise exception 'LINK_LIMIT: 封鎖名單滿了（上限 500 位）'; end if;
  insert into public.warmth_link_blocks(user_id, blocked_id) values (me, p_user) on conflict do nothing;
  delete from public.warmth_link_friends where (user_id = me and friend_id = p_user) or (user_id = p_user and friend_id = me);
  -- 我送的撤回；對方送來的當成婉拒：對方那邊一直是等待回覆，不會因為申請突然不見就知道被封鎖
  update public.warmth_link_requests set status = case when from_id = me then 'canceled' else 'declined' end, mine = case when from_id = me then mine else mine || '{"mute":true}' end, decided_at = now()
   where status = 'pending' and ((from_id = me and to_id = p_user) or (from_id = p_user and to_id = me));
  perform public.warmth_link__drop_direct(me, p_user);
  return jsonb_build_object('blocked', true);
end $$;
create or replace function public.warmth_link_unblock(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  delete from public.warmth_link_blocks where user_id = me and blocked_id = p_user;
  get diagnostics n = row_count;
  if n > 0 then
    delete from public.warmth_link_rate where user_id = me and starts_with(what, 'unblock:') and (at < now() - interval '1 day' or what = 'unblock:' || p_user);
    insert into public.warmth_link_rate(user_id, what) values (me, 'unblock:' || p_user);
  end if;
  return jsonb_build_object('unblocked', n > 0);
end $$;

create or replace function public.warmth_link__answer(p text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(coalesce(p, ''), '[[:space:][:punct:]，。！？、；：「」『』（）]', '', 'g'))
$$;

create or replace function public.warmth_link_ask(p_question text, p_answer text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); q text := public.warmth_link__line(p_question, 40); v text := public.warmth_link__answer(p_answer);
begin
  perform public.warmth_link__safe(q);
  update public.warmth_link_profiles set ask = case when q = '' then null else jsonb_build_object('q', q) ||
    case when v = '' then '{}'::jsonb else jsonb_build_object('a', encode(sha256(convert_to(me::text || v, 'UTF8')), 'hex')) end end where id = me;
  return public.warmth_link_privacy();
end $$;

create or replace function public.warmth_link__expire(me uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update public.warmth_link_requests set status = 'expired', decided_at = now()
   where status = 'pending' and expires_at <= now() and (from_id = me or to_id = me)
$$;

-- 成為好友：把申請人先填好的備註、標籤和來源一起帶進去
create or replace function public.warmth_link__befriend(p_a uuid, p_b uuid) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare na integer; nb integer; v_room uuid; q public.warmth_link_requests;
begin
  select count(*) into na from public.warmth_link_friends where user_id = p_a;
  select count(*) into nb from public.warmth_link_friends where user_id = p_b;
  if na >= 500 then raise exception 'LINK_LIMIT: 好友已經滿了（上限 500 位）'; end if;
  if nb >= 500 then raise exception 'LINK_LIMIT: 對方的好友已經滿了'; end if;
  insert into public.warmth_link_friends(user_id, friend_id) values (p_a, p_b), (p_b, p_a) on conflict do nothing;
  for q in select * from public.warmth_link_requests where status = 'pending' and ((from_id = p_a and to_id = p_b) or (from_id = p_b and to_id = p_a)) order by id loop
    update public.warmth_link_friends set source = q.source || jsonb_build_object('out', true),
        remark = case when remark = '' then left(coalesce(q.mine ->> 'remark', ''), 24) else remark end,
        see_me = coalesce((q.mine ->> 'see_me')::boolean, see_me),
        folder = coalesce((select id from public.warmth_link_folders where pid = q.from_id and id::text = q.mine ->> 'folder'), folder)
      where user_id = q.from_id and friend_id = q.to_id;
    update public.warmth_link_friends set source = q.source || jsonb_build_object('out', false) where user_id = q.to_id and friend_id = q.from_id and source = '{}'::jsonb;
    if jsonb_typeof(q.mine -> 'tags') = 'array' then
      insert into public.warmth_link_tag_members(tag, pid, friend)
        select t.id, q.from_id, q.to_id from public.warmth_link_tags t where t.pid = q.from_id and t.id::text in (select jsonb_array_elements_text(q.mine -> 'tags')) on conflict do nothing;
    end if;
  end loop;
  update public.warmth_link_requests set status = 'accepted', decided_at = now()
   where status = 'pending' and ((from_id = p_a and to_id = p_b) or (from_id = p_b and to_id = p_a));
  v_room := public.warmth_link__direct_room(p_a, p_b);
  perform public.warmth_link__sys(v_room, null, '你們已經是聯機好友了，打個招呼吧', '{}'::jsonb, true);
  perform public.warmth_link__wake(array[p_a, p_b], 'list');   -- 自動通過的邀請沒有申請紀錄，要自己叫兩邊的通訊錄更新
  return v_room;
end $$;

-- 送出申請。p_opts：answer、remark、tags、folder、see_me、talk（只傳一句話，不申請好友）
create or replace function public.warmth_link_apply(p_user uuid, p_note text default '', p_opts jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_profiles; o jsonb := coalesce(p_opts, '{}'::jsonb); v_note text := public.warmth_link__line(p_note, 60);
  k public.warmth_link_looks; talk boolean := coalesce((p_opts ->> 'talk')::boolean, false); i public.warmth_link_invites; src jsonb; v_room uuid; v_group text; ans text := public.warmth_link__line(p_opts ->> 'answer', 60); rid bigint;
  back boolean := public.warmth_link__left(me, p_user); shut boolean;
begin
  select * into t from public.warmth_link_profiles where id = p_user;
  if t.id is null or t.id = me or not public.warmth_link__met(me, t.id) then return jsonb_build_object('state', 'not_found'); end if;
  if public.warmth_link__is_friend(me, t.id) then raise exception 'LINK_ALREADY: 你們已經是好友了'; end if;
  if exists (select from public.warmth_link_blocks where user_id = me and blocked_id = t.id) then raise exception 'LINK_BLOCKED: 你封鎖了對方，要先解除封鎖才能加好友'; end if;
  perform public.warmth_link__expire(me);
  select * into k from public.warmth_link_looks where viewer = me and pid = t.id;
  if k.via = 'invite' then
    select * into i from public.warmth_link_invites where code = k.ref and pid = t.id and expires_at > now() and used < uses for update;
  end if;
  if i.code is null and not t.requests_on then return jsonb_build_object('state', 'not_found'); end if;
  if back and i.code is null and k.at < now() - interval '2 days' then k := null; end if;   -- 很久以前是怎麼找到的不算數，這次是「以前的好友」
  -- 只從群裡看到的人，要看對方有沒有開「群裡可以加我」
  if k.pid is null and not back and not exists (select from public.warmth_link_requests where from_id = t.id and to_id = me and status = 'pending') and not public.warmth_link__can(t.id, 'group') then
    return jsonb_build_object('state', 'not_found');
  end if;
  if talk and not public.warmth_link__can(t.id, 'strangers') then raise exception 'LINK_FORBIDDEN: 對方沒有開放陌生訊息，可以直接申請加好友'; end if;
  if exists (select from public.warmth_link_requests where from_id = me and to_id = t.id and status = 'pending' and (kind = 'add' or talk)) then return jsonb_build_object('state', 'pending_out'); end if;
  if v_note <> '' then
    perform public.warmth_link__safe(v_note);
    if public.warmth_link__minor(t.id) and v_note ~* '(https?://|www\.|[0-9]{6})' then raise exception 'LINK_SAFETY: 驗證訊息請勿包含連結或聯絡資料'; end if;
  end if;
  if talk and v_note = '' then raise exception 'LINK_BAD: 先寫一句話再傳'; end if;
  src := jsonb_strip_nulls(jsonb_build_object('by', coalesce(k.via, case when back then 'again' else 'group' end), 'ref', nullif(case when i.code is not null then i.title else k.ref end, ''), 'at', now()));
  if k.pid is null and not back then
    select r.name into v_group from public.warmth_link_members x join public.warmth_link_members y using (room_id) join public.warmth_link_rooms r on r.id = x.room_id
      where x.user_id = me and y.user_id = t.id and r.kind = 'group' order by r.created_at limit 1;
    src := src || jsonb_strip_nulls(jsonb_build_object('ref', nullif(v_group, '')));
  end if;
  -- 對方已經申請過你：等於互相同意
  if not talk and exists (select from public.warmth_link_requests where from_id = t.id and to_id = me and status = 'pending' and kind = 'add') then
    v_room := public.warmth_link__befriend(me, t.id);
    update public.warmth_link_friends set remark = left(public.warmth_link__line(o ->> 'remark', 24), 24) where user_id = me and friend_id = t.id and coalesce(o ->> 'remark', '') <> '';
    return jsonb_build_object('state', 'friend', 'room', v_room);
  end if;
  if not talk and i.code is null and t.ask is not null then
    if ans = '' then return jsonb_build_object('state', 'ask', 'question', t.ask ->> 'q'); end if;
    if t.ask ? 'a' and t.ask ->> 'a' <> encode(sha256(convert_to(t.id::text || public.warmth_link__answer(ans), 'UTF8')), 'hex') then
      perform public.warmth_link__hit(me, 'answer', 8, interval '1 day', '今天答錯太多次了，明天再試');
      return jsonb_build_object('state', 'wrong');
    end if;
  end if;
  perform public.warmth_link__hit(me, 'request', 20, interval '1 day', '今天的好友申請已經送滿 20 個了，明天再試');
  shut := exists (select from public.warmth_link_blocks where user_id = t.id and blocked_id = me);
  -- 對方婉拒過：在原本的期限內再送，畫面一樣是等待回覆，但不會再打擾對方（拿到對方新給的邀請除外）
  if i.code is null or shut then
    update public.warmth_link_requests set mine = mine - 'gone' where from_id = me and to_id = t.id and status = 'declined' and expires_at > now() and (kind = 'talk') = talk;
    if found then return jsonb_build_object('state', 'pending_out'); end if;
  end if;
  -- 對方封鎖了我：申請照樣留在我這邊等到過期，對方看不到也不會被吵；少了它，重新整理就會發現被封鎖
  if shut then
    insert into public.warmth_link_requests(from_id, to_id, note, kind, source, mine, status, decided_at)
      values (me, t.id, v_note, case when talk then 'talk' else 'add' end, src, '{"mute":true}', 'declined', now()) returning id into rid;
    return jsonb_build_object('state', 'pending_out', 'id', rid);
  end if;
  if i.code is not null then
    update public.warmth_link_invites set used = used + 1 where code = i.code;
    if i.auto then
      v_room := public.warmth_link__befriend(me, t.id);
      update public.warmth_link_friends set source = src || jsonb_build_object('out', true), remark = public.warmth_link__line(o ->> 'remark', 24) where user_id = me and friend_id = t.id;
      update public.warmth_link_friends set source = src || jsonb_build_object('out', false) where user_id = t.id and friend_id = me;
      return jsonb_build_object('state', 'friend', 'room', v_room);
    end if;
  end if;
  -- 對方打開「直接通過」：找得到他的人按下去就是好友；有設問題的，要剛才答對了標準答案才算（要本人看過的回答還是等他確認）。
  -- 對方刪掉過我的不算：要不要加回來，對方得自己決定
  if not talk and not back and public.warmth_link__can(t.id, 'auto') and (t.ask is null or (i.code is null and t.ask ? 'a')) then
    v_room := public.warmth_link__befriend(me, t.id);
    update public.warmth_link_friends set source = src || jsonb_build_object('out', true), remark = public.warmth_link__line(o ->> 'remark', 24) where user_id = me and friend_id = t.id;
    update public.warmth_link_friends set source = src || jsonb_build_object('out', false) where user_id = t.id and friend_id = me;
    return jsonb_build_object('state', 'friend', 'room', v_room);
  end if;
  o := jsonb_strip_nulls(jsonb_build_object('remark', nullif(public.warmth_link__line(o ->> 'remark', 24), ''),
    'tags', case when jsonb_typeof(o -> 'tags') = 'array' and jsonb_array_length(o -> 'tags') <= 20 then o -> 'tags' end,
    'folder', case when o ->> 'folder' ~ '^[0-9a-f-]{36}$' then o ->> 'folder' end,
    'see_me', case when jsonb_typeof(o -> 'see_me') = 'boolean' then o -> 'see_me' end));
  if talk then
    insert into public.warmth_link_requests(from_id, to_id, note, kind, source) values (me, t.id, v_note, 'talk', src) returning id into rid;
  else
    update public.warmth_link_requests set kind = 'add', note = v_note, source = src, mine = o, answer = ans, question = coalesce(t.ask ->> 'q', ''), expires_at = now() + interval '7 days'
      where from_id = me and to_id = t.id and status = 'pending' returning id into rid;
    if rid is null then
      insert into public.warmth_link_requests(from_id, to_id, note, kind, source, mine, answer, question)
        values (me, t.id, v_note, 'add', src, o, ans, coalesce(t.ask ->> 'q', '')) returning id into rid;
    end if;
  end if;
  return jsonb_build_object('state', 'pending_out', 'id', rid);
end $$;

create or replace function public.warmth_link_requests() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); a jsonb; b jsonb; c jsonb; d jsonb;
begin
  perform public.warmth_link__expire(me);
  select coalesce(jsonb_agg(x.j order by x.id desc) filter (where x.kind = 'add'), '[]'::jsonb), coalesce(jsonb_agg(x.j order by x.id desc) filter (where x.kind = 'talk'), '[]'::jsonb) into a, c from (
    select r.id, r.kind, jsonb_build_object('id', r.id, 'from', public.warmth_link__brief(me, r.from_id), 'note', r.note, 'at', r.created_at, 'kind', r.kind,
        'source', r.source, 'question', r.question, 'answer', r.answer, 'expires', r.expires_at, 'status', r.status,
        'notes', (select coalesce(jsonb_agg(jsonb_build_object('mine', n.sender = me, 'body', n.body, 'at', n.at) order by n.id), '[]'::jsonb) from public.warmth_link_request_notes n where n.req = r.id)) j
      from public.warmth_link_requests r
     where r.to_id = me and r.status = 'pending' and not public.warmth_link__is_blocked(me, r.from_id)
     order by r.id desc limit 100) x;
  select coalesce(jsonb_agg(x.j order by x.id desc), '[]'::jsonb) into b from (
    select r.id, jsonb_build_object('id', r.id, 'to', jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'handle', case when r.source ->> 'by' = 'match' and not public.warmth_link__is_friend(me, p.id) then null else p.handle end), 'note', r.note, 'kind', r.kind,
        'source', r.source, 'expires', r.expires_at,
        'notes', (select coalesce(jsonb_agg(jsonb_build_object('mine', n.sender = me, 'body', n.body, 'at', n.at) order by n.id), '[]'::jsonb) from public.warmth_link_request_notes n where n.req = r.id),
        'status', case when r.status = 'declined' then case when r.expires_at > now() then 'pending' else 'expired' end else r.status end, 'at', r.created_at) j   -- 被婉拒不告訴申請的人
      from public.warmth_link_requests r join public.warmth_link_profiles p on p.id = r.to_id
     where r.from_id = me and r.status in ('pending', 'declined', 'accepted', 'expired') and not r.mine ? 'gone'
     order by r.id desc limit 50) x;
  -- 我處理過的。again＝還在期限內，可以反悔（對方那邊一直是等待回覆）
  select coalesce(jsonb_agg(x.j order by x.done desc), '[]'::jsonb) into d from (
    select r.decided_at done, jsonb_build_object('id', r.id, 'from', jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar), 'note', r.note, 'kind', r.kind, 'source', r.source,
        'status', r.status, 'at', r.decided_at, 'again', r.status = 'declined' and r.expires_at > now()) j
      from public.warmth_link_requests r join public.warmth_link_profiles p on p.id = r.from_id
     where r.to_id = me and r.status in ('accepted', 'declined', 'expired') and not r.mine ?| array['gone', 'mute'] and r.decided_at > now() - interval '30 days' and not public.warmth_link__is_blocked(me, r.from_id)
     order by r.decided_at desc limit 40) x;
  return jsonb_build_object('incoming', a, 'strangers', c, 'outgoing', b, 'handled', d);
end $$;

drop function if exists public.warmth_link_respond(bigint, boolean);
create or replace function public.warmth_link_respond(p_id bigint, p_accept boolean, p_opts jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_requests; v uuid;
begin
  select * into r from public.warmth_link_requests where id = p_id and to_id = me for update;
  if r.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個好友申請'; end if;
  -- 婉拒之後在期限內可以反悔（p_opts.undo＝只放回清單，不接受）：對方那邊一直都是等待回覆，不會看到來回
  if r.status = 'declined' and r.expires_at > now() and not r.mine ? 'gone' and (coalesce(p_accept, false) or coalesce((p_opts ->> 'undo')::boolean, false)) then
    begin update public.warmth_link_requests set status = 'pending', decided_at = null where id = r.id returning * into r;
    exception when unique_violation then raise exception 'LINK_ALREADY: 對方又送了一次申請，處理新的那一個就好'; end;
    if not coalesce(p_accept, false) then return jsonb_build_object('state', 'pending'); end if;
  end if;
  if r.status <> 'pending' then raise exception 'LINK_ALREADY: 這個申請已經處理過了'; end if;
  if r.expires_at <= now() then
    update public.warmth_link_requests set status = 'expired', decided_at = now() where id = r.id;
    return jsonb_build_object('state', 'expired');
  end if;
  if not coalesce(p_accept, false) then
    update public.warmth_link_requests set status = 'declined', decided_at = now() where id = r.id;
    return jsonb_build_object('state', 'declined');
  end if;
  if public.warmth_link__is_blocked(me, r.from_id) then raise exception 'LINK_BLOCKED: 你們之間有封鎖，不能加好友'; end if;
  -- 陌生訊息不是好友申請：按「加為好友」是由我向對方申請
  if r.kind = 'talk' then return public.warmth_link_apply(r.from_id, '', p_opts); end if;
  v := public.warmth_link__befriend(me, r.from_id);
  if coalesce(p_opts, '{}'::jsonb) <> '{}'::jsonb then perform public.warmth_link_friend_set(r.from_id, p_opts); end if;
  return jsonb_build_object('state', 'friend', 'room', v, 'friend', public.warmth_link__pj(r.from_id));
end $$;

-- 還不是好友之前的對話留在這裡，不進聊天列表。申請人在對方回覆之前最多寫 3 句
create or replace function public.warmth_link_request_note(p_id bigint, p_body text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_requests; s text := public.warmth_link__line(p_body, 200); mine integer; theirs integer;
begin
  -- 被婉拒的申請人不知道自己被婉拒：照樣可以寫，只留在自己這邊，不會叫醒對方
  select q.* into r from public.warmth_link_requests q where q.id = p_id and me in (q.from_id, q.to_id) and (q.status = 'pending' or (q.status = 'declined' and q.from_id = me and not q.mine ? 'gone')) and q.expires_at > now() for update;
  if r.id is null then raise exception 'LINK_NOT_FOUND: 這個申請已經結束了'; end if;
  if s = '' then raise exception 'LINK_BAD: 訊息是空的'; end if;
  perform public.warmth_link__safe(s);
  if s ~* '(https?://|www\.)' then raise exception 'LINK_SAFETY: 還不是好友，不能傳連結'; end if;
  if (public.warmth_link__minor(r.from_id) or public.warmth_link__minor(r.to_id)) and s ~ '[0-9]{6}' then raise exception 'LINK_SAFETY: 不能傳聯絡資料'; end if;
  if me = r.from_id and not public.warmth_link__can(r.to_id, 'strangers') then raise exception 'LINK_FORBIDDEN: 對方沒有開放陌生訊息'; end if;
  select count(*) filter (where sender = me), count(*) filter (where sender <> me) into mine, theirs from public.warmth_link_request_notes where req = r.id;
  if (me = r.from_id and theirs = 0 and mine >= 3) or mine >= 20 then raise exception 'LINK_RATE: 先等對方回覆再繼續說'; end if;
  perform public.warmth_link__hit(me, 'stranger', 30, interval '1 day', '今天的陌生訊息已經到上限了');
  insert into public.warmth_link_request_notes(req, sender, body) values (r.id, me, s);
  if me = r.to_id then update public.warmth_link_requests set expires_at = greatest(expires_at, now() + interval '7 days') where id = r.id; end if;   -- 有人回了就不要說到一半過期
  perform public.warmth_link__wake(case when r.status = 'pending' then array[r.from_id, r.to_id] else array[me] end, 'list');
  return jsonb_build_object('ok', true);
end $$;

-- 撤回申請。已經被婉拒的只從自己的清單收起來，不洩漏對方的決定
create or replace function public.warmth_link_request_cancel(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  update public.warmth_link_requests set status = case when status = 'pending' then 'canceled' else status end,
      mine = case when status = 'pending' then mine else mine || '{"gone":true}' end, decided_at = now()
    where id = p_id and from_id = me and status in ('pending', 'declined');
  get diagnostics n = row_count;
  return jsonb_build_object('canceled', n);
end $$;

-- 舊版網頁用好友碼、餘溫 ID 申請：走同一條路，照樣要過驗證問題
create or replace function public.warmth_link_request(p_code text, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v text := public.warmth_link__code_in(p_code); t public.warmth_link_profiles; r jsonb;
begin
  if v !~ '^[2-9A-HJ-NP-Z]{8}$' then raise exception 'LINK_BAD: 好友碼是 8 個字（英文和數字，沒有 0、1、I、O）'; end if;
  perform public.warmth_link__hit(me, 'find', 40, interval '10 minutes', '查得太頻繁了，等十分鐘再試');
  select * into t from public.warmth_link_profiles where code = v;
  if t.id is null or not t.requests_on then return jsonb_build_object('state', 'not_found'); end if;
  if t.id = me then raise exception 'LINK_BAD: 這是你自己的好友碼'; end if;
  if public.warmth_link__is_friend(me, t.id) then raise exception 'LINK_ALREADY: 你們已經是聯機好友了'; end if;
  perform public.warmth_link__look(me, t.id, 'code', '');
  r := public.warmth_link_apply(t.id, p_note, '{}'::jsonb);
  if r ->> 'state' = 'ask' then raise exception 'LINK_ASK: 對方設了驗證問題，請更新 App 後從名片送出申請'; end if;
  return r - 'id';
end $$;

create or replace function public.warmth_link_badge() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := public.warmth_link__uid(); me uuid; u integer; q integer; w integer;
begin
  select id into me from public.warmth_link_profiles where user_id = v_uid;
  if me is null then return jsonb_build_object('unread', 0, 'requests', 0); end if;
  select coalesce(sum(public.warmth_link__unread(m.room_id, me, greatest(m.last_read_id, m.cleared_before_id))), 0)::integer into u
    from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id
   where m.user_id = me and not m.muted and r.last_id > greatest(m.last_read_id, m.cleared_before_id);
  select count(*) filter (where r.kind = 'add')::integer, count(*) filter (where r.kind = 'talk')::integer into q, w from public.warmth_link_requests r
   where r.to_id = me and r.status = 'pending' and r.expires_at > now() and not public.warmth_link__is_blocked(me, r.from_id);
  return jsonb_build_object('unread', u, 'requests', q) || case when w > 0 then jsonb_build_object('strangers', w) else '{}'::jsonb end;
end $$;

/* ---------- 邀請連結與面對面 ---------- */
create or replace function public.warmth_link_invite_new(p_opts jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s text; n integer := coalesce(public.warmth_link__int(p_opts, 'uses', 1, 200), 1); h integer := coalesce(public.warmth_link__int(p_opts, 'hours', 1, 720), 24);
  v_auto boolean := coalesce((p_opts ->> 'auto')::boolean, false);
begin
  if (p_opts ->> 'uses' is not null and public.warmth_link__int(p_opts, 'uses', 1, 200) is null) or (p_opts ->> 'hours' is not null and public.warmth_link__int(p_opts, 'hours', 1, 720) is null) then
    raise exception 'LINK_BAD: 使用次數要在 1 到 200 次，期限最長 30 天';
  end if;
  if v_auto and (n > 1 or h > 48) then raise exception 'LINK_BAD: 免審核的邀請只能用一次，而且最長 48 小時'; end if;
  if v_auto and public.warmth_link__minor(me) then raise exception 'LINK_SAFETY: 受保護帳號的邀請都要自己確認'; end if;
  perform public.warmth_link__hit(me, 'friend_link', 20, interval '1 day', '今天建立的邀請已經到上限');
  delete from public.warmth_link_invites where pid = me and expires_at < now() - interval '30 days';
  if (select count(*) from public.warmth_link_invites where pid = me and expires_at > now() and used < uses) >= 20 then raise exception 'LINK_LIMIT: 還有 20 個邀請沒用完，先停用幾個'; end if;
  loop
    s := left(public.warmth_link__code() || public.warmth_link__code(), 10);
    exit when not exists (select from public.warmth_link_invites where code = s);
  end loop;
  insert into public.warmth_link_invites(code, pid, title, uses, auto, expires_at)
    values (s, me, public.warmth_link__line(p_opts ->> 'title', 24), n, v_auto, now() + make_interval(hours => h));
  return public.warmth_link_invites() || jsonb_build_object('code', s);
end $$;

create or replace function public.warmth_link_invites() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('invites', coalesce(jsonb_agg(jsonb_build_object('code', code, 'title', title, 'uses', uses, 'used', used, 'auto', auto,
    'expires', expires_at, 'at', created_at, 'live', expires_at > now() and used < uses, 'stopped', until_was is not null, 'back', coalesce(until_was > now(), false) and used < uses) order by created_at desc), '[]'::jsonb))
  from (select * from public.warmth_link_invites where pid = public.warmth_link__me() order by created_at desc limit 40) x
$$;

-- 停用：連結馬上失效，原本的期限先記著，按錯了用 p_back 接回去。已經失效的再刪一次才從清單拿掉
drop function if exists public.warmth_link_invite_drop(text);
create or replace function public.warmth_link_invite_drop(p_code text, p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  if coalesce(p_back, false) then
    update public.warmth_link_invites set expires_at = until_was, until_was = null where code = p_code and pid = me and until_was > now();
  else
    update public.warmth_link_invites set until_was = expires_at, expires_at = now() where code = p_code and pid = me and expires_at > now() and used < uses;
    if not found then delete from public.warmth_link_invites where code = p_code and pid = me; end if;
  end if;
  return public.warmth_link_invites();
end $$;

create or replace function public.warmth_link__meet_state(p_id uuid, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'code', m.code, 'expires', m.expires_at, 'left', greatest(0, extract(epoch from m.expires_at - now())::integer),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', x.pid, 'nickname', p.nickname, 'avatar', p.avatar, 'handle', p.handle, 'state', public.warmth_link__state(p_me, x.pid),
        'picked', exists (select from public.warmth_link_meet_picks where meet = m.id and who = p_me and whom = x.pid),
        'picked_me', exists (select from public.warmth_link_meet_picks where meet = m.id and who = x.pid and whom = p_me)) order by x.at), '[]'::jsonb)
      from public.warmth_link_meet_people x join public.warmth_link_profiles p on p.id = x.pid
      where x.meet = m.id and x.pid <> p_me and not public.warmth_link__is_blocked(p_me, x.pid)))
  from public.warmth_link_meets m where m.id = p_id
$$;

-- 面對面：同一時間輸入相同四位數的人互相看得到；兩邊都點對方才會成為好友。不使用任何定位
create or replace function public.warmth_link_meet(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_meets;
begin
  if public.warmth_link__minor(me) then raise exception 'LINK_PROTECTED: 受保護的帳號請用 QR 碼或好友碼加朋友'; end if;
  if coalesce(p_code, '') !~ '^[0-9]{4}$' then raise exception 'LINK_BAD: 請輸入四位數字'; end if;
  if p_code ~ '^(.)\1{3}$' or position(p_code in '0123456789012') > 0 or position(p_code in '9876543210987') > 0 then raise exception 'LINK_BAD: 這組數字太容易和別人撞到，換一組'; end if;
  perform public.warmth_link__hit(me, 'meet', 12, interval '10 minutes', '試得太頻繁了，等十分鐘再試');
  perform pg_advisory_xact_lock(hashtextextended('meet' || p_code, 0));
  delete from public.warmth_link_meets where expires_at < now() - interval '10 minutes';
  select * into m from public.warmth_link_meets where code = p_code and expires_at > now() + interval '10 seconds' order by expires_at desc limit 1;
  if m.id is null then insert into public.warmth_link_meets(code, expires_at) values (p_code, now() + interval '5 minutes') returning * into m; end if;
  if (select count(*) from public.warmth_link_meet_people where meet = m.id and pid <> me) >= 12 then raise exception 'LINK_LIMIT: 這組數字的人已經滿了，換一組'; end if;
  insert into public.warmth_link_meet_people(meet, pid) values (m.id, me) on conflict do nothing;
  perform public.warmth_link__wake(array(select pid from public.warmth_link_meet_people where meet = m.id and pid <> me), 'meet');
  return public.warmth_link__meet_state(m.id, me);
end $$;

create or replace function public.warmth_link_meet_act(p_id uuid, p_action text default 'get', p_user uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_meets; src jsonb; v uuid;
begin
  select x.* into m from public.warmth_link_meets x join public.warmth_link_meet_people y on y.meet = x.id and y.pid = me where x.id = p_id;
  if m.id is null then raise exception 'LINK_GONE: 這次配對已經結束了'; end if;
  if p_action = 'leave' then
    delete from public.warmth_link_meet_people where meet = m.id and pid = me;
    perform public.warmth_link__wake(array(select pid from public.warmth_link_meet_people where meet = m.id), 'meet');
    return jsonb_build_object('left', true);
  elsif p_action = 'pick' then
    if m.expires_at <= now() then raise exception 'LINK_GONE: 這次配對已經結束了'; end if;
    if p_user is null or p_user = me or public.warmth_link__is_blocked(me, p_user) or not exists (select from public.warmth_link_meet_people where meet = m.id and pid = p_user) then raise exception 'LINK_NOT_FOUND: 對方已經離開了'; end if;
    if not public.warmth_link__is_friend(me, p_user) then
      perform pg_advisory_xact_lock(hashtextextended('meet' || m.code, 0));
      insert into public.warmth_link_meet_picks(meet, who, whom) values (m.id, me, p_user) on conflict do nothing;
      if exists (select from public.warmth_link_meet_picks where meet = m.id and who = p_user and whom = me) then
        v := public.warmth_link__befriend(me, p_user);
        src := jsonb_build_object('by', 'meet', 'at', now());
        update public.warmth_link_friends set source = src where (user_id = me and friend_id = p_user) or (user_id = p_user and friend_id = me);
      end if;
      perform public.warmth_link__wake(array[me, p_user], 'meet');
    end if;
  elsif p_action <> 'get' then raise exception 'LINK_BAD: 沒有這個操作';
  end if;
  return public.warmth_link__meet_state(m.id, me) || case when v is null then '{}'::jsonb else jsonb_build_object('room', v) end;
end $$;

/* ---------- 通訊錄 ---------- */
-- p_known：{名片編號: 頭像指紋}。頭像沒變就不再傳一次，好友多也不會每次重新下載
create or replace function public.warmth_link_contacts(p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); fs jsonb; k jsonb := coalesce(p_known, '{}'::jsonb);
begin
  perform public.warmth_link__expire(me);
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'handle', p.handle, 'sign', p.sign,
      'face', h.face, 'avatar', case when k ->> p.id::text = h.face then null else p.avatar end,
      'remark', f.remark, 'memo', f.memo, 'folder', f.folder, 'starred', f.starred, 'hidden', f.hidden, 'special', f.special, 'ring', f.ring,
      'since', f.created_at, 'source', f.source, 'see_me', f.see_me, 'see_them', f.see_them, 'messages', f.messages_on, 'invites', f.invites_on,
      'tags', (select coalesce(jsonb_agg(t.tag), '[]'::jsonb) from public.warmth_link_tag_members t where t.pid = me and t.friend = p.id),
      'nick', coalesce((select x.nick from public.warmth_link_pairs x where x.a = least(me, p.id) and x.b = greatest(me, p.id)), ''),
      'mood', public.warmth_link__mood(me, p.id),
      'online', case when p.presence <> 'hidden' and p.active_at > now() - interval '65 seconds' and not public.warmth_link__minor(p.id) then p.presence end,
      'room', (select r.id from public.warmth_link_rooms r where r.kind = 'direct' and r.a_id = least(me, p.id) and r.b_id = greatest(me, p.id)))
      order by f.created_at), '[]'::jsonb) into fs
    from public.warmth_link_friends f join public.warmth_link_profiles p on p.id = f.friend_id
    cross join lateral (select left(md5(coalesce(p.avatar, '')), 10) as face) h
   where f.user_id = me;
  return jsonb_build_object('me', public.warmth_link__self(me), 'friends', fs,
    'tags', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color,
        'n', (select count(*) from public.warmth_link_tag_members x where x.tag = t.id)) order by t.pos, t.created_at), '[]'::jsonb) from public.warmth_link_tags t where t.pid = me),
    'folders', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'parent', parent, 'name', name) order by pos, created_at), '[]'::jsonb) from public.warmth_link_folders where pid = me),
    'requests', (select count(*) from public.warmth_link_requests r where r.to_id = me and r.status = 'pending' and r.kind = 'add' and not public.warmth_link__is_blocked(me, r.from_id)),
    'strangers', (select count(*) from public.warmth_link_requests r where r.to_id = me and r.status = 'pending' and r.kind = 'talk' and not public.warmth_link__is_blocked(me, r.from_id)),
    'groups', (select count(*) from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id where m.user_id = me and r.kind = 'group'));
end $$;

create or replace function public.warmth_link_friend_set(p_friend uuid, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p jsonb := coalesce(p_patch, '{}'::jsonb); v uuid;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 設定的格式不對'; end if;
  perform public.warmth_link__hit(me, 'friend_set', 600, interval '10 minutes', '改得太快了，休息一下');
  if p ? 'folder' and p ->> 'folder' is not null then
    select id into v from public.warmth_link_folders where pid = me and id::text = p ->> 'folder';
    if v is null then raise exception 'LINK_NOT_FOUND: 找不到這個分組'; end if;
  end if;
  update public.warmth_link_friends set
    remark = case when p ? 'remark' then public.warmth_link__line(p ->> 'remark', 24) else remark end,
    memo = case when p ? 'memo' then left(btrim(coalesce(p ->> 'memo', '')), 200) else memo end,
    folder = case when p ? 'folder' then v else folder end,
    starred = coalesce((p ->> 'starred')::boolean, starred), hidden = coalesce((p ->> 'hidden')::boolean, hidden),
    special = coalesce((p ->> 'special')::boolean, special), ring = case when p ? 'ring' then public.warmth_link__line(p ->> 'ring', 24) else ring end,
    see_me = coalesce((p ->> 'see_me')::boolean, see_me), see_them = coalesce((p ->> 'see_them')::boolean, see_them),
    messages_on = coalesce((p ->> 'messages')::boolean, messages_on), invites_on = coalesce((p ->> 'invites')::boolean, invites_on)
   where user_id = me and friend_id = p_friend;
  if not found then raise exception 'LINK_NOT_FRIEND: 你們不是好友'; end if;
  if jsonb_typeof(p -> 'tags') = 'array' then
    if jsonb_array_length(p -> 'tags') > 20 then raise exception 'LINK_LIMIT: 一位好友最多 20 個標籤'; end if;
    delete from public.warmth_link_tag_members where pid = me and friend = p_friend and tag::text not in (select jsonb_array_elements_text(p -> 'tags'));
    insert into public.warmth_link_tag_members(tag, pid, friend)
      select id, me, p_friend from public.warmth_link_tags where pid = me and id::text in (select jsonb_array_elements_text(p -> 'tags')) on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.warmth_link_tag_save(p_id uuid default null, p_name text default null, p_color integer default null, p_members uuid[] default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v uuid := p_id; s text := public.warmth_link__line(p_name, 16);
begin
  perform public.warmth_link__hit(me, 'tag', 120, interval '10 minutes', '改得太快了，休息一下');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if v is null then
    if s = '' then raise exception 'LINK_BAD: 標籤要有名字'; end if;
    if (select count(*) from public.warmth_link_tags where pid = me) >= 60 then raise exception 'LINK_LIMIT: 標籤最多 60 個'; end if;
    insert into public.warmth_link_tags(pid, name, color, pos) values (me, s, greatest(0, least(11, coalesce(p_color, 0))), (select count(*) from public.warmth_link_tags where pid = me))
      on conflict (pid, name) do update set name = excluded.name returning id into v;
  else
    begin
      update public.warmth_link_tags set name = case when p_name is null or s = '' then name else s end, color = greatest(0, least(11, coalesce(p_color, color))) where id = v and pid = me;
    exception when unique_violation then raise exception 'LINK_TAKEN: 已經有同名的標籤了'; end;
    if not found then raise exception 'LINK_NOT_FOUND: 找不到這個標籤'; end if;
  end if;
  if p_members is not null then
    delete from public.warmth_link_tag_members where tag = v and friend <> all (p_members);
    insert into public.warmth_link_tag_members(tag, pid, friend)
      select v, me, friend_id from public.warmth_link_friends where user_id = me and friend_id = any (p_members) on conflict do nothing;
  end if;
  perform public.warmth_link__wake(array[me], 'list');   -- 我的另一台裝置
  return jsonb_build_object('id', v);
end $$;

create or replace function public.warmth_link_tag_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  delete from public.warmth_link_tags where id = p_id and pid = me;
  if not found then return jsonb_build_object('removed', false); end if;
  perform public.warmth_link__wake(array[me], 'list');
  return jsonb_build_object('removed', true);
end $$;

create or replace function public.warmth_link_folder_save(p_id uuid default null, p_name text default null, p_parent uuid default null, p_pos integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v uuid := p_id; s text := public.warmth_link__line(p_name, 16); up uuid := p_parent; deep integer := 0; tall integer := 1;
begin
  perform public.warmth_link__hit(me, 'folder', 120, interval '10 minutes', '改得太快了，休息一下');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  while up is not null loop
    if up = v then raise exception 'LINK_BAD: 不能放進自己底下的分組'; end if;
    deep := deep + 1; if deep > 3 then raise exception 'LINK_LIMIT: 分組最多四層'; end if;
    select parent into up from public.warmth_link_folders where id = up and pid = me;
    if not found then raise exception 'LINK_NOT_FOUND: 找不到上一層分組'; end if;
  end loop;
  if v is not null and p_parent is not null then   -- 整串一起搬：底下還有幾層也要算進去
    with recursive down(id, n) as (select v, 1 union all select f.id, d.n + 1 from public.warmth_link_folders f join down d on f.parent = d.id where f.pid = me and d.n < 5)
      select max(n) into tall from down;
    if deep + tall > 4 then raise exception 'LINK_LIMIT: 分組最多四層'; end if;
  end if;
  if v is null then
    if s = '' then raise exception 'LINK_BAD: 分組要有名字'; end if;
    if (select count(*) from public.warmth_link_folders where pid = me) >= 80 then raise exception 'LINK_LIMIT: 分組最多 80 個'; end if;
    insert into public.warmth_link_folders(pid, parent, name, pos) values (me, p_parent, s, coalesce(p_pos, (select count(*)::integer from public.warmth_link_folders where pid = me))) returning id into v;
  else
    update public.warmth_link_folders set name = case when s = '' then name else s end, parent = p_parent, pos = coalesce(p_pos, pos) where id = v and pid = me;
    if not found then raise exception 'LINK_NOT_FOUND: 找不到這個分組'; end if;
  end if;
  perform public.warmth_link__wake(array[me], 'list');
  return jsonb_build_object('id', v);
end $$;

-- 刪掉分組不會刪好友：裡面的人和子分組往上一層放
create or replace function public.warmth_link_folder_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); f public.warmth_link_folders;
begin
  select * into f from public.warmth_link_folders where id = p_id and pid = me;
  if f.id is null then return jsonb_build_object('removed', false); end if;
  update public.warmth_link_folders set parent = f.parent where parent = f.id;
  update public.warmth_link_friends set folder = f.parent where user_id = me and folder = f.id;
  delete from public.warmth_link_folders where id = f.id;
  perform public.warmth_link__wake(array[me], 'list');
  return jsonb_build_object('removed', true);
end $$;

-- 共同暱稱：一個人提議，另一個人同意之後兩邊都看得到
create or replace function public.warmth_link_pair_nick(p_friend uuid, p_action text, p_nick text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x public.warmth_link_pairs; s text := public.warmth_link__line(p_nick, 20);
begin
  if not public.warmth_link__is_friend(me, p_friend) then raise exception 'LINK_NOT_FRIEND: 你們不是好友'; end if;
  insert into public.warmth_link_pairs(a, b) values (least(me, p_friend), greatest(me, p_friend)) on conflict do nothing;
  select * into x from public.warmth_link_pairs where a = least(me, p_friend) and b = greatest(me, p_friend) for update;
  if p_action = 'offer' then
    if s = '' then raise exception 'LINK_BAD: 先寫一個共同暱稱'; end if;
    perform public.warmth_link__safe(s);
    perform public.warmth_link__hit(me, 'pair', 40, interval '1 day', '今天改太多次了，明天再試');
    if x.want = s and x.want_by = p_friend then update public.warmth_link_pairs set nick = s, want = '', want_by = null, nick_at = now() where a = x.a and b = x.b;
    else update public.warmth_link_pairs set want = s, want_by = me where a = x.a and b = x.b; end if;
  elsif p_action = 'accept' then
    if x.want = '' or x.want_by is distinct from p_friend then raise exception 'LINK_GONE: 對方已經收回這個提議'; end if;
    update public.warmth_link_pairs set nick = want, want = '', want_by = null, nick_at = now() where a = x.a and b = x.b;
  elsif p_action = 'decline' then update public.warmth_link_pairs set want = '', want_by = null where a = x.a and b = x.b;
  elsif p_action = 'clear' then update public.warmth_link_pairs set nick = '', want = '', want_by = null, nick_at = null where a = x.a and b = x.b;
  else raise exception 'LINK_BAD: 沒有這個操作'; end if;
  perform public.warmth_link__wake(array[me, p_friend], 'list');
  select * into x from public.warmth_link_pairs where a = x.a and b = x.b;
  return jsonb_build_object('nick', x.nick, 'want', x.want, 'mine', coalesce(x.want_by = me, false));
end $$;

-- 紀念日與時間軸：自己看的直接存；共享的要對方同意
create or replace function public.warmth_link_day(p_friend uuid, p_action text, p_id uuid default null, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x public.warmth_link_days; seen boolean := false; d jsonb := coalesce(p_data, '{}'::jsonb); s text := public.warmth_link__line(p_data ->> 'title', 40); v_day date; both_ boolean := coalesce((p_data ->> 'shared')::boolean, false);
begin
  if not public.warmth_link__is_friend(me, p_friend) then raise exception 'LINK_NOT_FRIEND: 你們不是好友'; end if;
  if p_id is not null then
    select * into x from public.warmth_link_days where id = p_id and a = least(me, p_friend) and b = greatest(me, p_friend) and (author = me or shared) for update;
    if x.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個日子'; end if;
    seen := x.shared;
  end if;
  if p_action = 'save' then
    begin v_day := (d ->> 'day')::date; exception when others then v_day := null; end;
    if s = '' or v_day is null or v_day not between date '1900-01-01' and date '2200-01-01' then raise exception 'LINK_BAD: 要有名稱和日期'; end if;
    perform public.warmth_link__safe(s || ' ' || coalesce(d ->> 'body', ''));
    if x.id is not null and x.author <> me then raise exception 'LINK_FORBIDDEN: 只有寫下的人可以修改'; end if;
    perform public.warmth_link__hit(me, 'day', 120, interval '1 hour', '改得太快了，休息一下');
    if x.id is null then
      perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
      if (select count(*) from public.warmth_link_days where author = me) >= 500 then raise exception 'LINK_LIMIT: 紀念日最多 500 個'; end if;
      insert into public.warmth_link_days(a, b, author, kind, title, body, day, yearly, remind, shared, state)
        values (least(me, p_friend), greatest(me, p_friend), me, case when d ->> 'kind' = 'event' then 'event' else 'day' end, s, left(btrim(coalesce(d ->> 'body', '')), 300), v_day,
          coalesce((d ->> 'yearly')::boolean, false), coalesce(public.warmth_link__int(d, 'remind', -1, 30), 0), both_, case when both_ then 'wait' else 'ok' end) returning * into x;
    else
      update public.warmth_link_days set title = s, body = left(btrim(coalesce(d ->> 'body', '')), 300), day = v_day, yearly = coalesce((d ->> 'yearly')::boolean, false),
        remind = coalesce(public.warmth_link__int(d, 'remind', -1, 30), remind), shared = both_,
        state = case when not both_ or (x.shared and x.state = 'ok' and (x.title, x.body, x.day, x.yearly) = (s, left(btrim(coalesce(d ->> 'body', '')), 300), v_day, coalesce((d ->> 'yearly')::boolean, false))) then 'ok' else 'wait' end   -- 只改提醒，不用對方再同意一次
        where id = x.id returning * into x;
    end if;
  elsif p_action = 'accept' and x.shared and x.author <> me then update public.warmth_link_days set state = 'ok' where id = x.id;
  elsif p_action = 'drop' and x.id is not null and (x.author = me or x.shared) then delete from public.warmth_link_days where id = x.id;
  else raise exception 'LINK_BAD: 沒有這個操作'; end if;
  if seen or x.shared then perform public.warmth_link__wake(array[me, p_friend], 'list'); end if;
  return jsonb_build_object('ok', true, 'id', x.id);
end $$;

create or replace function public.warmth_link_days(p_friend uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('days', coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'friend', case when d.a = me.id then d.b else d.a end, 'kind', d.kind, 'title', d.title, 'body', d.body,
      'day', d.day, 'yearly', d.yearly, 'remind', d.remind, 'shared', d.shared, 'state', d.state, 'mine', d.author = me.id) order by d.day, d.created_at), '[]'::jsonb))
  from (select public.warmth_link__me() as id) me left join public.warmth_link_days d
    on me.id in (d.a, d.b) and (d.author = me.id or d.shared) and (p_friend is null or p_friend in (d.a, d.b)) and d.id is not null
  where d.id is not null
$$;

-- 舊版的好友清單多回新欄位；label 改成第一個標籤，舊畫面的分組照常能用
create or replace function public.warmth_link_friends() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'remark', f.remark, 'since', f.created_at,
      'label', coalesce(g.name, ''), 'messages', f.messages_on, 'invites', f.invites_on, 'handle', p.handle, 'starred', f.starred, 'hidden', f.hidden, 'special', f.special,
      'room', (select r.id from public.warmth_link_rooms r where r.kind = 'direct' and r.a_id = least(me, p.id) and r.b_id = greatest(me, p.id)))
      order by coalesce(g.name, ''), case when f.remark <> '' then f.remark else p.nickname end), '[]'::jsonb) into out
    from public.warmth_link_friends f join public.warmth_link_profiles p on p.id = f.friend_id
    left join lateral (select t.name from public.warmth_link_tag_members m join public.warmth_link_tags t on t.id = m.tag where m.pid = me and m.friend = p.id order by t.pos, t.created_at limit 1) g on true
   where f.user_id = me;
  return jsonb_build_object('friends', out);
end $$;

create or replace function public.warmth_link_preferences(p_friend uuid, p_options jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s text := left(btrim(coalesce(p_options ->> 'label', '')), 16); v jsonb;
begin
  perform public.warmth_link_friend_set(p_friend, jsonb_strip_nulls(jsonb_build_object('messages', p_options -> 'messages', 'invites', p_options -> 'invites')));
  if p_options ? 'label' then
    if s <> '' then
      v := public.warmth_link_tag_save(null, s);
      insert into public.warmth_link_tag_members(tag, pid, friend) values ((v ->> 'id')::uuid, me, p_friend) on conflict do nothing;
    end if;
    delete from public.warmth_link_tag_members m using public.warmth_link_tags t where t.id = m.tag and m.pid = me and m.friend = p_friend and t.name <> s
      and t.id = (select t2.id from public.warmth_link_tag_members m2 join public.warmth_link_tags t2 on t2.id = m2.tag where m2.pid = me and m2.friend = p_friend and t2.name <> s order by t2.pos, t2.created_at limit 1);
  end if;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_old_handles', 'warmth_link_folders', 'warmth_link_tags', 'warmth_link_tag_members', 'warmth_link_pairs', 'warmth_link_days',
    'warmth_link_request_notes', 'warmth_link_looks', 'warmth_link_invites', 'warmth_link_meets', 'warmth_link_meet_people', 'warmth_link_meet_picks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__handle', 'warmth_link__uid_new', 'warmth_link__ids', 'warmth_link__can', 'warmth_link_privacy', 'warmth_link__self',
    'warmth_link_hello', 'warmth_link_profile_set', 'warmth_link_handle_set', 'warmth_link_mood', 'warmth_link__pair_end', 'warmth_link__state',
    'warmth_link__mutual', 'warmth_link__mood', 'warmth_link__brief', 'warmth_link__look', 'warmth_link__phone', 'warmth_link_lookup',
    'warmth_link_search', 'warmth_link_phones', 'warmth_link__left', 'warmth_link__met', 'warmth_link_block', 'warmth_link_unblock', 'warmth_link__answer', 'warmth_link_ask', 'warmth_link__expire',
    'warmth_link__befriend', 'warmth_link_apply', 'warmth_link_requests', 'warmth_link_respond', 'warmth_link_request_note',
    'warmth_link_request_cancel', 'warmth_link_request', 'warmth_link_badge', 'warmth_link_invite_new', 'warmth_link_invites', 'warmth_link_invite_drop',
    'warmth_link__meet_state', 'warmth_link_meet', 'warmth_link_meet_act', 'warmth_link_contacts', 'warmth_link_friend_set', 'warmth_link_tag_save',
    'warmth_link_tag_drop', 'warmth_link_folder_save', 'warmth_link_folder_drop', 'warmth_link_pair_nick', 'warmth_link_day', 'warmth_link_days',
    'warmth_link_friends', 'warmth_link_preferences']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

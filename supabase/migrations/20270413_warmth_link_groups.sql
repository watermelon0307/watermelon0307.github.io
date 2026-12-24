-- 群組：頻道、身分組與權限、公告、加入審核、管家（歡迎、須知、反垃圾）、論壇、語音、管理紀錄、三人小群。
-- 需要 20270104、20270109、20270403、20270404、20270405、20270407。可以重複執行。
--
-- 資料怎麼放：
-- · 頻道就是一個 warmth_link_rooms（kind='group'、parent＝主群、chan＝種類）。訊息、已讀、AI 同意都跟一般群一樣走同一套規則。
--   主群自己就是「大廳」。聊天列表只給主群那一列，頻道的未讀加在一起。
-- · 頻道的成員列＝看得到這個頻道的人，由 __chan_sync 照身分組算。看不到的人在伺服器眼裡就不是成員，
--   room()、messages()、history() 都回「你不在這個聊天裡」，不會透露有這個頻道。
-- · 身分組沒設定過就沒有任何一列，照內建的規則走。小群不會多出任何東西。
--
-- · rooms.parent 有兩種用法：頻道（chan 有值，parent＝主群）和訊息串（kind='thread'，見 0405，parent＝它在的聊天室或頻道）。
--   數頻道一律要加 chan is not null；從訊息串找主群用 warmth_link__top_id。
--
-- 一定要成立的事：
-- · 能不能做，一律問 warmth_link__may(聊天室, 我, 權限)。算法只有 warmth_link__grant 一份，「照這個身分預覽」用的也是它。
-- · 只能管比自己低的人，也不能給出自己沒有的權限。
-- · 加人、減人都經過主群的成員列；頻道由觸發器跟上，AI 的同意照舊全部重來（friends_reset_members）。
-- · 管家只是比對規則，不把任何訊息交給 AI。
-- · 在頻道裡說話只鎖頻道自己那一列，不能去鎖主群（跟管理動作會互相等）。所以紀錄與禁言兩張表不設主群的外鍵。
begin;
set local lock_timeout = '5s';

/* ---------- 表格 ---------- */
alter table public.warmth_link_rooms add column if not exists parent uuid references public.warmth_link_rooms(id) on delete cascade;
alter table public.warmth_link_rooms add column if not exists chan text;
alter table public.warmth_link_rooms add column if not exists pos integer not null default 0;
alter table public.warmth_link_rooms add column if not exists topic text not null default '';
alter table public.warmth_link_rooms add column if not exists tags text[] not null default '{}';
do $$ begin
  if not exists (select from pg_constraint where conrelid = 'public.warmth_link_rooms'::regclass and conname = 'warmth_link_rooms_chan_ck') then
    alter table public.warmth_link_rooms add constraint warmth_link_rooms_chan_ck check ((chan is null) = (parent is null or kind = 'thread') and (chan is null or (kind = 'group' and chan in ('text', 'voice', 'forum', 'event'))) and char_length(topic) <= 120);
  end if;
end $$;
create index if not exists warmth_link_rooms_parent on public.warmth_link_rooms (parent) where parent is not null;

-- 群的設定。沒有這一列＝全部照預設
create table if not exists public.warmth_groups (
  room_id uuid primary key references public.warmth_link_rooms(id) on delete cascade,
  about text not null default '' check (char_length(about) <= 300),
  enter text not null default 'invite' check (enter in ('invite', 'apply', 'review')),
  code text unique check (code is null or code ~ '^[2-9A-HJ-NP-Z]{10}$'),
  questions text[] not null default '{}',
  hello text not null default '' check (char_length(hello) <= 120),
  rules text not null default '' check (char_length(rules) <= 2000),
  rules_on boolean not null default false,
  rules_rev integer not null default 1,
  rules_from timestamptz not null default now(),   -- 這之後加入的人要先同意；-infinity＝所有人
  bot jsonb not null default '{}'::jsonb check (octet_length(bot::text) <= 16000),
  trio boolean not null default false,             -- 三人小群：兩個人加一個角色
  at timestamptz not null default now()
);
create table if not exists public.warmth_group_roles (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  kind text not null default 'custom' check (kind in ('owner', 'admin', 'host', 'maker', 'member', 'custom')),
  name text not null check (char_length(name) between 1 and 12),
  tone smallint check (tone between 0 and 7),
  rights text[] not null default '{}',
  pos integer not null default 0,
  at timestamptz not null default now()
);
create unique index if not exists warmth_group_roles_kind on public.warmth_group_roles (room_id, kind) where kind <> 'custom';
create index if not exists warmth_group_roles_room on public.warmth_group_roles (room_id, pos);
create table if not exists public.warmth_group_people (
  room_id uuid not null,
  user_id uuid not null,
  role_id uuid not null references public.warmth_group_roles(id) on delete cascade,
  primary key (room_id, user_id, role_id),
  foreign key (room_id, user_id) references public.warmth_link_members(room_id, user_id) on delete cascade
);
create index if not exists warmth_group_people_role on public.warmth_group_people (role_id);
-- 頻道的覆寫：某個身分組在這個頻道多了什麼、少了什麼
create table if not exists public.warmth_group_over (
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  role_id uuid not null references public.warmth_group_roles(id) on delete cascade,
  allow text[] not null default '{}',
  deny text[] not null default '{}',
  primary key (room_id, role_id)
);
create table if not exists public.warmth_group_agreed (
  room_id uuid not null,
  user_id uuid not null,
  rev integer not null,
  at timestamptz not null default now(),
  primary key (room_id, user_id),
  foreign key (room_id, user_id) references public.warmth_link_members(room_id, user_id) on delete cascade
);
create table if not exists public.warmth_group_mutes (
  room_id uuid not null,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  until_at timestamptz,                             -- null＝直到有人解除
  why text not null default '' check (char_length(why) <= 60),
  by_id uuid references public.warmth_link_profiles(id) on delete set null,
  auto boolean not null default false,
  at timestamptz not null default now(),
  primary key (room_id, user_id)                    -- 不跟成員列綁在一起：退出再加入也還在
);
create table if not exists public.warmth_group_bans (
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  why text not null default '' check (char_length(why) <= 60),
  by_id uuid references public.warmth_link_profiles(id) on delete set null,
  at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create table if not exists public.warmth_group_joins (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  inviter uuid references public.warmth_link_profiles(id) on delete set null,   -- 成員邀請的；自己申請的是 null
  note text not null default '' check (char_length(note) <= 200),
  answers jsonb not null default '[]'::jsonb check (octet_length(answers::text) <= 4000),
  state text not null default 'wait' check (state in ('wait', 'yes', 'no', 'off')),
  at timestamptz not null default now(),
  done_by uuid references public.warmth_link_profiles(id) on delete set null,
  done_at timestamptz
);
-- 本人沒有按過同意、是別人邀的。邀請的人註銷之後 inviter 會變空，不能因此被當成本人自己申請的
alter table public.warmth_group_joins add column if not exists invited boolean not null default false;
update public.warmth_group_joins set invited = true where inviter is not null and not invited;
create unique index if not exists warmth_group_joins_wait on public.warmth_group_joins (room_id, user_id) where state = 'wait';
create index if not exists warmth_group_joins_user on public.warmth_group_joins (user_id, at desc);
create table if not exists public.warmth_group_news (
  id uuid primary key,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  author uuid references public.warmth_link_profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 60),
  body text not null default '' check (char_length(body) <= 4000),
  top boolean not null default false,
  at timestamptz not null default clock_timestamp(),
  edited_at timestamptz
);
create index if not exists warmth_group_news_room on public.warmth_group_news (room_id, at desc);
create table if not exists public.warmth_group_news_seen (
  news uuid not null references public.warmth_group_news(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (news, user_id)
);
create table if not exists public.warmth_group_log (
  id bigint generated always as identity primary key,
  room_id uuid not null,
  actor uuid references public.warmth_link_profiles(id) on delete set null,    -- null＝管家自動做的
  target uuid references public.warmth_link_profiles(id) on delete set null,
  what text not null check (what ~ '^[a-z_]{2,20}$'),
  info jsonb not null default '{}'::jsonb check (octet_length(info::text) <= 2000),
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_group_log_room on public.warmth_group_log (room_id, id desc);
-- 論壇
create table if not exists public.warmth_group_topics (
  id uuid primary key,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  author uuid references public.warmth_link_profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 8000),
  tag text not null default '' check (char_length(tag) <= 8),
  photos uuid[] not null default '{}',
  top boolean not null default false,               -- 釘選
  done boolean not null default false,              -- 已解決
  shut boolean not null default false,              -- 不再收新的回覆
  n integer not null default 0,
  last_by uuid references public.warmth_link_profiles(id) on delete set null,
  last_at timestamptz not null default clock_timestamp(),
  at timestamptz not null default clock_timestamp(),
  edited_at timestamptz
);
create index if not exists warmth_group_topics_room on public.warmth_group_topics (room_id, last_at desc);
create table if not exists public.warmth_group_replies (
  id uuid primary key,
  topic uuid not null references public.warmth_group_topics(id) on delete cascade,
  author uuid references public.warmth_link_profiles(id) on delete set null,
  body text not null default '' check (char_length(body) <= 4000),
  photos uuid[] not null default '{}',
  to_id uuid references public.warmth_group_replies(id) on delete set null,
  at timestamptz not null default clock_timestamp(),
  edited_at timestamptz
);
create index if not exists warmth_group_replies_topic on public.warmth_group_replies (topic, at);
create index if not exists warmth_group_replies_to on public.warmth_group_replies (to_id) where to_id is not null;   -- 刪主題時每則回覆都要查「誰回它」：沒有索引，被洗版的主題會刪不掉
create table if not exists public.warmth_group_topic_seen (
  topic uuid not null references public.warmth_group_topics(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (topic, user_id)
);
-- 語音頻道：只有「誰在裡面」和連線用的信號，聲音不經過資料庫。離開頻道（成員列沒了）就斷
create table if not exists public.warmth_group_voice (
  room_id uuid not null,
  user_id uuid not null,
  sid uuid not null,
  until_at timestamptz not null,
  at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id),
  unique (room_id, sid),
  foreign key (room_id, user_id) references public.warmth_link_members(room_id, user_id) on delete cascade
);
create index if not exists warmth_group_voice_until on public.warmth_group_voice (until_at);
create table if not exists public.warmth_group_signals (
  id bigint generated always as identity primary key,
  room_id uuid not null,
  sender uuid not null,
  peer uuid not null,
  msg jsonb not null,
  at timestamptz not null default clock_timestamp(),
  foreign key (room_id, sender) references public.warmth_group_voice(room_id, sid) on delete cascade,
  foreign key (room_id, peer) references public.warmth_group_voice(room_id, sid) on delete cascade
);
create index if not exists warmth_group_signals_in on public.warmth_group_signals (room_id, peer, id);
create index if not exists warmth_group_signals_out on public.warmth_group_signals (room_id, sender);

/* ---------- 工坊：小程式的兩種內容 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('works', 'work', 'any', 'lead',   'lead', 'no', '{"like":{},"star":{}}', false, false, 1500, 8000, 4000),
  ('works', 'say',  'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 10000, 1000, 500)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

/* ---------- 權限怎麼算 ---------- */
-- view 看　talk 發言　media 圖片與檔案　mini 小程式　invite 邀請　ai 帶 AI　announce 公告　pin 置頂　clean 管理訊息　members 管理成員　manage 管理頻道與權限
create or replace function public.warmth_link__all_rights() returns text[]
language sql immutable set search_path = '' as $$
  select array['view', 'talk', 'media', 'mini', 'invite', 'ai', 'announce', 'pin', 'clean', 'members', 'manage']
$$;
create or replace function public.warmth_link__role_rights(p_kind text) returns text[]
language sql immutable set search_path = '' as $$
  select case when p_kind in ('owner', 'admin') then array['view', 'talk', 'media', 'mini', 'invite', 'ai', 'announce', 'pin', 'clean', 'members', 'manage']
    when p_kind = 'host' then array['view', 'talk', 'media', 'mini', 'invite', 'ai', 'announce', 'pin', 'clean']
    else array['view', 'talk', 'media', 'mini', 'invite', 'ai'] end
$$;
create or replace function public.warmth_link__top_id(p_room uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(q.parent, q.id) from public.warmth_link_rooms r join public.warmth_link_rooms q on q.id = case when r.kind = 'thread' then r.parent else r.id end where r.id = p_room
$$;

-- 有這些身分組的人，在這裡能做什麼。p_chan 是 null＝整個群（大廳）。只看身分，不看禁言與須知
-- 先照「成員」的覆寫，再照其他身分組的：任何一個身分組開了就開。能管理頻道的人一定看得到，不會把自己鎖在外面
create or replace function public.warmth_link__grant(p_top uuid, p_chan uuid, p_roles uuid[], p_owner boolean) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare every constant text[] := public.warmth_link__all_rights(); base text[]; a1 text[] := '{}'; d1 text[] := '{}'; a2 text[] := '{}'; d2 text[] := '{}';
begin
  if p_owner then return every; end if;
  if exists (select from public.warmth_group_roles where room_id = p_top) then
    select coalesce(array_agg(distinct x), '{}') into base from public.warmth_group_roles g cross join lateral unnest(g.rights) x
     where g.room_id = p_top and (g.kind = 'member' or g.id = any (coalesce(p_roles, '{}')));
  else base := public.warmth_link__role_rights('member'); end if;
  if p_chan is null then
    if not 'view' = any (base) then base := base || 'view'::text; end if;
  else
    select coalesce(array_agg(x) filter (where side and kind = 'member'), '{}'), coalesce(array_agg(x) filter (where not side and kind = 'member'), '{}'),
           coalesce(array_agg(x) filter (where side and kind <> 'member'), '{}'), coalesce(array_agg(x) filter (where not side and kind <> 'member'), '{}')
      into a1, d1, a2, d2
      from (select g.kind, true side, unnest(o.allow) x from public.warmth_group_over o join public.warmth_group_roles g on g.id = o.role_id
             where o.room_id = p_chan and (g.kind = 'member' or g.id = any (coalesce(p_roles, '{}')))
            union all
            select g.kind, false, unnest(o.deny) from public.warmth_group_over o join public.warmth_group_roles g on g.id = o.role_id
             where o.room_id = p_chan and (g.kind = 'member' or g.id = any (coalesce(p_roles, '{}')))) q;
    base := array(select x from unnest(every) x where (((x = any (base) and not x = any (d1)) or x = any (a1)) and not x = any (d2)) or x = any (a2));
    if 'manage' = any (base) and not 'view' = any (base) then base := base || 'view'::text; end if;
    if not 'view' = any (base) then return '{}'; end if;
  end if;
  return array(select x from unnest(every) x where x = any (base));
end $$;

create or replace function public.warmth_link__role_ids(p_top uuid, p_user uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(role_id), '{}') from public.warmth_group_people where room_id = p_top and user_id = p_user
$$;
-- 這個人照身分組能做什麼；不在群裡（或看不到這個頻道）就是空的
create or replace function public.warmth_link__raw(p_room uuid, p_user uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare r public.warmth_link_rooms; boss uuid;
begin
  select * into r from public.warmth_link_rooms where id = p_room;
  if r.id is null or not exists (select from public.warmth_link_members where room_id = p_room and user_id = p_user) then return '{}'; end if;
  if r.kind = 'direct' then return public.warmth_link__all_rights(); end if;
  boss := r.owner_id;
  if r.parent is not null then
    if not exists (select from public.warmth_link_members where room_id = r.parent and user_id = p_user) then return '{}'; end if;
    select owner_id into boss from public.warmth_link_rooms where id = r.parent;
  end if;
  return public.warmth_link__grant(coalesce(r.parent, r.id), case when r.parent is null then null else r.id end,
    public.warmth_link__role_ids(coalesce(r.parent, r.id), p_user), boss is not distinct from p_user);
end $$;

-- 3 群主　2 能管理頻道與權限　1 能管理成員或訊息　0 一般成員。只能管比自己低的人
create or replace function public.warmth_link__level(p_top uuid, p_user uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare have text[];
begin
  if exists (select from public.warmth_link_rooms where id = p_top and owner_id = p_user) then return 3; end if;
  have := public.warmth_link__raw(p_top, p_user);
  return case when 'manage' = any (have) then 2 when have && array['members', 'clean'] then 1 else 0 end;
end $$;

-- 沒有設定過的群也給一列預設值（不寫進資料庫）
create or replace function public.warmth_link__group(p_top uuid) returns public.warmth_groups
language plpgsql stable security definer set search_path = '' as $$
declare g public.warmth_groups;
begin
  select * into g from public.warmth_groups where room_id = p_top;
  if g.room_id is null then
    g.room_id := p_top; g.about := ''; g.enter := 'invite'; g.questions := '{}'; g.hello := ''; g.rules := ''; g.rules_on := false; g.rules_rev := 1;
    g.rules_from := now(); g.bot := '{}'; g.trio := false; g.at := now();
  end if;
  return g;
end $$;

-- 現在為什麼不能發言：被禁言，或還沒同意入群須知。可以發言就是 null
create or replace function public.warmth_link__hush(p_top uuid, p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare x public.warmth_group_mutes; g public.warmth_groups; since timestamptz;
begin
  select * into x from public.warmth_group_mutes where room_id = p_top and user_id = p_user and (until_at is null or until_at > now());
  if x.room_id is not null and public.warmth_link__level(p_top, p_user) < 3 then return jsonb_strip_nulls(jsonb_build_object('why', 'mute', 'until', x.until_at, 'note', nullif(x.why, ''), 'auto', nullif(x.auto, false))); end if;
  select * into g from public.warmth_groups where room_id = p_top and rules_on and rules <> '';
  if g.room_id is null then return null; end if;
  select joined_at into since from public.warmth_link_members where room_id = p_top and user_id = p_user;
  if since >= g.rules_from and not exists (select from public.warmth_group_agreed where room_id = p_top and user_id = p_user and rev >= g.rules_rev)
    and public.warmth_link__level(p_top, p_user) = 0 then return jsonb_build_object('why', 'rules'); end if;
  return null;
end $$;

-- 這個人現在在這裡真正能做的事
create or replace function public.warmth_link__rights(p_room uuid, p_me uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare have text[] := public.warmth_link__raw(p_room, p_me);
begin
  if have = '{}' or exists (select from public.warmth_link_rooms where id = p_room and kind = 'direct') then return have; end if;
  if public.warmth_link__hush(public.warmth_link__top_id(p_room), p_me) is null then return have; end if;
  return array(select x from unnest(have) x where x not in ('talk', 'media', 'mini', 'invite', 'ai'));
end $$;

create or replace function public.warmth_link__may(p_room uuid, p_me uuid, p_right text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_right = any (public.warmth_link__rights(p_room, p_me))
$$;
-- 小程式、群設定問的「管理者」：群主，或有管理訊息、管理頻道權限的人。私聊兩個人都是
create or replace function public.warmth_link__lead(p_room uuid, p_me uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare r public.warmth_link_rooms;
begin
  select * into r from public.warmth_link_rooms where id = p_room;
  if r.id is null then return false; end if;
  return r.kind = 'direct' or r.owner_id is not distinct from p_me or public.warmth_link__raw(coalesce(r.parent, r.id), p_me) && array['clean', 'manage'];
end $$;

-- 不能做就說清楚為什麼
create or replace function public.warmth_link__need(p_room uuid, p_me uuid, p_right text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare h jsonb; mins numeric;
begin
  if public.warmth_link__may(p_room, p_me, p_right) then return; end if;
  if p_right in ('talk', 'media', 'mini', 'invite', 'ai') then
    h := public.warmth_link__hush(public.warmth_link__top_id(p_room), p_me);
    if h ->> 'why' = 'rules' then raise exception 'LINK_FORBIDDEN: 先看過入群須知，才能發言'; end if;
    if h ->> 'why' = 'mute' then
      if h ->> 'until' is null then raise exception 'LINK_FORBIDDEN: 你被禁言了，請管理者解除'; end if;
      mins := greatest(1, ceil(extract(epoch from (h ->> 'until')::timestamptz - now()) / 60));
      raise exception 'LINK_FORBIDDEN: 你被禁言了，還有 %', case when mins < 90 then mins || ' 分鐘' when mins < 2880 then ceil(mins / 60) || ' 小時' else ceil(mins / 1440) || ' 天' end;
    end if;
  end if;
  raise exception 'LINK_FORBIDDEN: %', case p_right
    when 'talk' then '你在這裡不能發言' when 'media' then '你在這裡不能傳圖片和檔案' when 'mini' then '你不能改這個群的小程式'
    when 'invite' then '這個群由管理者邀請成員' when 'ai' then '這裡不能帶 AI 角色' when 'announce' then '你不能發布公告' when 'pin' then '你不能置頂訊息'
    when 'clean' then '你不能收回別人的訊息' when 'members' then '你不能管理成員' when 'manage' then '你不能改群組設定' else '你不能這樣做' end;
end $$;

/* ---------- 內部小工具 ---------- */
create or replace function public.warmth_link__log(p_top uuid, p_actor uuid, p_target uuid, p_what text, p_info jsonb default '{}'::jsonb) returns void
language sql volatile security definer set search_path = '' as $$
  select public.warmth_link__hit(p_actor, 'group_log', 1000, interval '1 day', '今天的管理操作太多了，明天再試') where p_actor is not null and auth.uid() is not null;   -- 紀錄留 400 天：一直開關禁言，一小時就能寫好幾百 MB
  insert into public.warmth_group_log(room_id, actor, target, what, info) values (p_top, p_actor, p_target, p_what, jsonb_strip_nulls(coalesce(p_info, '{}'::jsonb)))
$$;
-- 群資料有變：主群先，頻道後（喚醒的人一定是前面那批的一部分，不會互相等）
create or replace function public.warmth_link__bump(p_top uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.warmth_link_rooms set rev = rev + 1 where id = p_top;
  update public.warmth_link_rooms set rev = rev + 1 where parent = p_top and chan is not null;
end $$;
create or replace function public.warmth_link__staff(p_top uuid, p_right text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(user_id), '{}') from public.warmth_link_members where room_id = p_top and p_right = any (public.warmth_link__raw(p_top, user_id))
$$;

-- 頻道的成員列照身分組對齊：該看得到的補上（只看得到之後的訊息），不該看到的拿掉
create or replace function public.warmth_link__chan_sync(p_top uuid, p_user uuid default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare boss uuid; rs uuid[]; us uuid[];
begin
  if not exists (select from public.warmth_link_rooms where parent = p_top and chan is not null) then return; end if;
  select owner_id into boss from public.warmth_link_rooms where id = p_top;
  select coalesce(array_agg(c.id), '{}'), coalesce(array_agg(m.user_id), '{}') into rs, us
    from public.warmth_link_rooms c join public.warmth_link_members m on m.room_id = p_top
   where c.parent = p_top and c.chan is not null and (p_user is null or m.user_id = p_user)
     and 'view' = any (public.warmth_link__grant(p_top, c.id, public.warmth_link__role_ids(p_top, m.user_id), boss is not distinct from m.user_id));
  delete from public.warmth_link_members x using public.warmth_link_rooms c
   where c.parent = p_top and x.room_id = c.id and (p_user is null or x.user_id = p_user)
     and not exists (select from unnest(rs, us) w(r, u) where w.r = x.room_id and w.u = x.user_id);
  insert into public.warmth_link_members(room_id, user_id, muted, last_read_id, cleared_before_id)
    select w.r, w.u, m.muted, c.last_id, c.last_id from unnest(rs, us) w(r, u) join public.warmth_link_rooms c on c.id = w.r join public.warmth_link_members m on m.room_id = p_top and m.user_id = w.u
    on conflict (room_id, user_id) do nothing;
end $$;
create or replace function public.warmth_link__chan_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'warmth_link_rooms' then            -- 換了群主：頻道跟著換，看得到的東西也重算
    update public.warmth_link_rooms set owner_id = new.owner_id where parent = new.id and chan is not null;
    perform public.warmth_link__chan_sync(new.id);
  elsif tg_op = 'DELETE' then                             -- 離開主群＝離開所有頻道
    delete from public.warmth_link_members x using public.warmth_link_rooms c where c.parent = old.room_id and x.room_id = c.id and x.user_id = old.user_id;
  else perform public.warmth_link__chan_sync(new.room_id, new.user_id); end if;
  return null;
end $$;
drop trigger if exists group_follow on public.warmth_link_members;
create trigger group_follow after insert or delete on public.warmth_link_members for each row execute function public.warmth_link__chan_follow();
drop trigger if exists group_owner on public.warmth_link_rooms;
create trigger group_owner after update of owner_id on public.warmth_link_rooms for each row
  when (new.parent is null and new.kind = 'group' and new.owner_id is distinct from old.owner_id) execute function public.warmth_link__chan_follow();

-- 整個群刪掉時，沒有外鍵的兩張表一起清；論壇的圖片釋放出來，讓每天的清理收走
create or replace function public.warmth_link__group_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'warmth_link_rooms' then
    delete from public.warmth_group_log where room_id = old.id;
    delete from public.warmth_group_mutes where room_id = old.id;
  else delete from public.warmth_link_media_uses where ref = case when tg_table_name = 'warmth_group_topics' then 'topic:' else 'reply:' end || old.id; end if;
  return null;
end $$;
drop trigger if exists group_gone on public.warmth_link_rooms;
create trigger group_gone after delete on public.warmth_link_rooms for each row when (old.kind = 'group' and old.parent is null) execute function public.warmth_link__group_gone();
drop trigger if exists group_gone on public.warmth_group_topics;
create trigger group_gone after delete on public.warmth_group_topics for each row execute function public.warmth_link__group_gone();
drop trigger if exists group_gone on public.warmth_group_replies;
create trigger group_gone after delete on public.warmth_group_replies for each row execute function public.warmth_link__group_gone();

-- 能不能接手當群主。未成年不能接開放陌生人申請的群（自己也打不開這個設定）；停用、不公開、註銷中的人由 20270505 補上
create or replace function public.warmth_link__can_own(p_top uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not (public.warmth_link__minor(p_user) and exists (select from public.warmth_groups where room_id = p_top and enter <> 'invite'))
$$;
-- 換人當群主。剩下的人都不適合也還是要有人接：改成只能邀請，不讓陌生人再申請進來
create or replace function public.warmth_link__crown(p_top uuid, p_user uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.warmth_link__can_own(p_top, p_user) then update public.warmth_groups set enter = 'invite' where room_id = p_top and enter <> 'invite'; end if;
  update public.warmth_link_rooms set owner_id = p_user, rev = rev + 1 where id = p_top;
end $$;
-- 群主不見了（帳號刪除）→ 管理員先接，沒有就最早加入的人。頻道算主群的
create or replace function public.warmth_link__heir(p_top uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id from public.warmth_link_members m where m.room_id = p_top
   order by public.warmth_link__can_own(p_top, m.user_id) desc, exists (select from public.warmth_group_people x join public.warmth_group_roles g on g.id = x.role_id and g.kind = 'admin' where x.room_id = p_top and x.user_id = m.user_id) desc, m.joined_at, m.user_id limit 1
$$;
create or replace function public.warmth_link__fix_owner(p_room uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; nx uuid;
begin
  select * into r from public.warmth_link_rooms where id = public.warmth_link__top_id(p_room);
  if r.id is null or r.kind <> 'group' then return; end if;
  if r.owner_id is not null and exists (select from public.warmth_link_members where room_id = r.id and user_id = r.owner_id) then return; end if;
  nx := public.warmth_link__heir(r.id);
  if nx is null then perform public.warmth_link__room_drop(r.id); return; end if;
  perform public.warmth_link__crown(r.id, nx);
end $$;

-- 管理動作的開場：我 → 主群，一次一個人改；順便確認有這個權限
create or replace function public.warmth_link__desk(p_room uuid, p_me uuid, p_right text) returns public.warmth_link_rooms
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; top_ uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_me::text, 1));
  perform public.warmth_link__member(p_room, p_me);
  top_ := public.warmth_link__top_id(p_room);
  select * into r from public.warmth_link_rooms where id = top_ for update;
  if r.kind is distinct from 'group' then raise exception 'LINK_BAD: 私聊沒有這些設定'; end if;
  perform public.warmth_link__member(top_, p_me);
  if p_right is not null then perform public.warmth_link__need(top_, p_me, p_right); end if;
  return r;
end $$;
-- 只能管比自己低的人
create or replace function public.warmth_link__above(p_top uuid, p_me uuid, p_user uuid, p_msg text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.warmth_link__level(p_top, p_me) <= public.warmth_link__level(p_top, p_user) then raise exception 'LINK_FORBIDDEN: %', p_msg; end if;
end $$;

-- 放人進來：邀請、審核通過都走這裡。只看得到加入之後的訊息
create or replace function public.warmth_link__let_in(p_top uuid, p_ids uuid[], p_actor uuid, p_text text) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; g public.warmth_groups := public.warmth_link__group(p_top); n integer; names text;
begin
  select * into r from public.warmth_link_rooms where id = p_top;
  select count(*) into n from public.warmth_link_members where room_id = p_top;
  if n + cardinality(p_ids) > 50 then raise exception 'LINK_LIMIT: 一個群最多 50 人'; end if;
  insert into public.warmth_link_members(room_id, user_id, last_read_id, cleared_before_id) select p_top, u, r.last_id, r.last_id from unnest(p_ids) u on conflict do nothing;
  update public.warmth_group_joins set state = 'yes', done_by = p_actor, done_at = now() where room_id = p_top and user_id = any (p_ids) and state = 'wait';
  perform public.warmth_link__sys(p_top, p_actor, p_text);
  if g.hello <> '' then
    select string_agg(nickname, '、' order by nickname) into names from public.warmth_link_profiles where id = any (p_ids);
    perform public.warmth_link__sys(p_top, null, replace(replace(g.hello, '{名字}', left(names, 60)), '{群名}', r.name), jsonb_build_object('hello', true));
  end if;
  return cardinality(p_ids);
end $$;

-- 收回一則訊息（管理者或管家）：內容、附件、回應都清掉，留一行說明；舊版 App 看到 meta.recall 就會把那則拿掉
create or replace function public.warmth_link__take_back(m public.warmth_link_messages, p_actor uuid, p_text text, p_meta jsonb default '{}'::jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.warmth_link_messages set recalled_at = clock_timestamp(), body = '', meta = '{}'::jsonb where id = m.id;
  delete from public.warmth_friend_assets where id = m.id;
  delete from public.warmth_link_thumbs where mid = m.id;
  delete from public.warmth_friend_reactions where mid = m.id;
  update public.warmth_link_rooms set pin = case when pin = m.id then null else pin end, rev = rev + 1 where id = m.room_id;
  perform public.warmth_link__top_text(m, '收回了一則訊息');   -- 「幾則回覆」少一則，聊天列表也不留原本的字
  perform public.warmth_link__sys(m.room_id, p_actor, p_text, coalesce(p_meta, '{}'::jsonb) || jsonb_build_object('recall', m.id), false);
end $$;

/* ---------- 管家：反垃圾 ---------- */
create or replace function public.warmth_link__plain(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(lower(normalize(coalesce(p, ''), NFKC)), '[\s\u200b-\u200d\u2060\ufeff]+', '', 'g')
$$;
-- 這段字有沒有踩到規則：回傳 'word'、'link' 或 null
create or replace function public.warmth_link__bot_catch(p_bot jsonb, p_fresh boolean, p_body text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare t text := public.warmth_link__plain(p_body); mode text := coalesce(p_bot ->> 'links', 'off'); host text;
begin
  if p_bot -> 'on' is distinct from 'true'::jsonb or t = '' then return null; end if;
  if exists (select from jsonb_array_elements_text(coalesce(p_bot -> 'words', '[]'::jsonb)) w where strpos(t, public.warmth_link__plain(w)) > 0) then return 'word'; end if;
  if mode = 'all' or (mode = 'new' and p_fresh) then
    for host in select lower(x[1]) from regexp_matches(lower(coalesce(p_body, '')), '(?:https?://|www\.|(?<![a-z0-9_])(?=[a-z0-9]))((?:[a-z0-9-]+\.)+(?:com|net|org|io|cn|tw|hk|jp|kr|me|app|xyz|top|cc|link|club|shop|site|vip|info|biz|co|gg|tv|ly|gl|be|dev|page|live|store|online|fun|ru|us|uk|eu|ai|sh|to|la))(?![a-z0-9_])', 'g') x loop
      if not exists (select from jsonb_array_elements_text(coalesce(p_bot -> 'hosts', '[]'::jsonb)) h where host = h or host like '%.' || h) then return 'link'; end if;
    end loop;
    if lower(coalesce(p_body, '')) ~ 'https?://([0-9]{1,3}\.){3}[0-9]{1,3}' then return 'link'; end if;
  end if;
  return null;
end $$;
create or replace function public.warmth_link__fresh(p_top uuid, p_user uuid, p_bot jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.warmth_link_members where room_id = p_top and user_id = p_user and joined_at > now() - make_interval(mins => coalesce((p_bot ->> 'fresh')::integer, 1440)))
$$;
-- 存好的一則訊息要不要收回、要不要讓這個人休息一下。收回了就回 true（不用通知大家）
create or replace function public.warmth_link__bot_guard(r public.warmth_link_rooms, m public.warmth_link_messages) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare top_ uuid := coalesce(r.parent, r.id); b jsonb; rule text; who text; mins integer; n integer; same integer;
begin
  select bot into b from public.warmth_groups where room_id = top_ and bot -> 'on' = 'true'::jsonb;
  if b is null or m.kind in ('redpacket', 'transfer') or public.warmth_link__level(top_, m.sender_id) > 0 then return false; end if;
  who := public.warmth_link__name(m.sender_id);
  rule := public.warmth_link__bot_catch(b, public.warmth_link__fresh(top_, m.sender_id, b), concat_ws(' ', m.body, m.meta ->> 'name', m.meta ->> 'caption'));   -- 檔名、貼圖名、錄音字幕也算
  if rule is not null then
    perform public.warmth_link__take_back(m, null, case rule when 'word' then '管家收回了 ' || who || ' 的訊息：有不能用的字' else '管家收回了 ' || who || ' 的訊息：' || case when b ->> 'links' = 'all' then '這裡不能傳連結' else '新成員暫時不能傳連結' end end, jsonb_build_object('bot', rule));
    perform public.warmth_link__log(top_, null, m.sender_id, 'bot', jsonb_build_object('rule', rule, 'kind', m.kind, 'chan', case when r.parent is not null then r.name end));
  end if;
  mins := coalesce((b ->> 'flood')::integer, 0);
  if mins > 0 and not exists (select from public.warmth_group_mutes where room_id = top_ and user_id = m.sender_id and (until_at is null or until_at > now())) then
    select count(*) filter (where created_at > clock_timestamp() - interval '10 seconds' and kind in ('text', 'sticker', 'voice', 'card', 'activity')), count(*) filter (where kind = 'text' and body = m.body and m.body <> '' and m.kind = 'text') into n, same
      from public.warmth_link_messages where sender_id = m.sender_id and room_id = m.room_id and kind <> 'system' and created_at > (select clock_timestamp() - interval '1 minute');
    if n >= 8 or same >= 4 or (rule is not null and (select count(*) from public.warmth_group_log where room_id = top_ and target = m.sender_id and what = 'bot' and at > now() - interval '10 minutes') >= 3) then
      insert into public.warmth_group_mutes(room_id, user_id, until_at, why, auto) values (top_, m.sender_id, now() + make_interval(mins => mins), '訊息傳得太密集', true)
        on conflict (room_id, user_id) do update set until_at = excluded.until_at, why = excluded.why, by_id = null, auto = true, at = now();
      perform public.warmth_link__log(top_, null, m.sender_id, 'mute', jsonb_build_object('minutes', mins, 'auto', true, 'rule', 'flood'));
      perform public.warmth_link__sys(m.room_id, null, who || ' 傳得太快，先休息 ' || case when mins < 60 then mins || ' 分鐘' when mins < 1440 then mins / 60 || ' 小時' else mins / 1440 || ' 天' end, jsonb_build_object('bot', 'flood'));
    end if;
  end if;
  return rule is not null;
end $$;

/* ---------- 訊息：能不能說、說完之後 ---------- */
create or replace function public.warmth_link__speak(p_room uuid, p_me uuid, p_kind text, p_body text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms;
begin
  select * into r from public.warmth_link_rooms where id = p_room;
  if r.kind = 'direct' then return; end if;
  if r.chan in ('voice', 'forum', 'event') then raise exception 'LINK_BAD: 這個頻道不是用來聊天的'; end if;
  perform public.warmth_link__need(p_room, p_me, 'talk');
  if p_kind in ('image', 'asset') then perform public.warmth_link__need(p_room, p_me, 'media'); end if;
  if p_kind = 'bot' then perform public.warmth_link__need(p_room, p_me, 'ai'); end if;
end $$;
-- 存好之後：先讓管家看過（收回了就不通知），其他跟 0405 的那一支一樣（改那邊的通知規則時，這裡要一起改）
create or replace function public.warmth_link__sent(m public.warmth_link_messages, p_silent boolean default false) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; ids uuid[]; who text := public.warmth_link__name(m.sender_id); home text;
begin
  if m.sender_id is null or m.kind = 'system' then return; end if;
  r := public.warmth_link__top(m.room_id);
  if r.kind = 'group' and public.warmth_link__bot_guard(r, m) then return; end if;
  if p_silent then return; end if;
  -- 頻道的通知寫「群名・頻道」
  home := case when r.kind <> 'group' then who when r.parent is null then r.name else (select name from public.warmth_link_rooms where id = r.parent) || '・' || r.name end;
  if r.id = m.room_id then
    select array_agg(x.user_id) into ids from public.warmth_link_members x where x.room_id = r.id and x.user_id <> m.sender_id and public.warmth_link__loud(x, m.sender_id);
    perform public.warmth_link__push(ids, 'message', home, case when r.kind = 'group' then who || ' 傳了一則訊息' else '傳了一則訊息' end, '/link/room/' || r.id, 'room:' || r.id);
  else   -- 訊息串：只通知有在跟的人
    select array_agg(x.user_id) into ids from public.warmth_link_threads f join public.warmth_link_members x on x.room_id = r.id and x.user_id = f.pid
     where f.room_id = m.room_id and f.follow and x.user_id <> m.sender_id and public.warmth_link__loud(x, m.sender_id);
    perform public.warmth_link__push(ids, 'message', home, case when r.kind = 'group' then who || ' 在訊息串回覆' else '在訊息串回覆你' end, '/link/room/' || r.id || '/' || m.room_id, 'room:' || m.room_id);
  end if;
end $$;

-- 有些功能不經過 send 就寫入（分享小程式卡片、一起玩的邀請、修改訊息、小程式內容、帶角色）：在寫進表格的時候再問一次
create or replace function public.warmth_link__group_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid uuid; b jsonb; who uuid; what_ text; home public.warmth_link_rooms;
begin
  if tg_table_name = 'warmth_link_messages' then
    if new.sender_id is null or new.kind = 'system' then return new; end if;
    home := public.warmth_link__top(new.room_id);   -- 訊息串照它在的聊天室
    if home.kind is distinct from 'group' or not exists (select from public.warmth_link_members where room_id = home.id and user_id = new.sender_id) then return new; end if;
    perform public.warmth_link__need(home.id, new.sender_id, case when new.kind = 'bot' then 'ai' else 'talk' end);
    if tg_op = 'UPDATE' then
      rid := public.warmth_link__top_id(new.room_id);
      select bot into b from public.warmth_groups where room_id = rid and bot -> 'on' = 'true'::jsonb;
      if b is not null and public.warmth_link__level(rid, new.sender_id) = 0 then
        what_ := public.warmth_link__bot_catch(b, public.warmth_link__fresh(rid, new.sender_id, b), new.body);
        if what_ is not null then raise exception 'LINK_FORBIDDEN: %', case what_ when 'word' then '這段話有這個群不能用的字' else '現在不能在這個群傳這個連結' end; end if;
      end if;
    elsif new.kind in ('redpacket', 'transfer') then   -- 裡面有錢，存好之後不能收回：留言有不能用的字，一開始就不給送
      rid := public.warmth_link__top_id(new.room_id);
      select bot into b from public.warmth_groups where room_id = rid and bot -> 'on' = 'true'::jsonb;
      if b is not null and public.warmth_link__level(rid, new.sender_id) = 0 and public.warmth_link__bot_catch(b, public.warmth_link__fresh(rid, new.sender_id, b), new.body) is not null then
        raise exception 'LINK_FORBIDDEN: 留言有這個群不能用的字或連結'; end if;
    elsif new.kind = 'activity' and new.meta ->> 'type' = 'mini' then perform public.warmth_link__need(home.id, new.sender_id, 'mini'); end if;
    return new;
  end if;
  if tg_table_name = 'warmth_link_guests' then rid := new.room_id; who := new.owner_id; what_ := 'ai';
  elsif tg_table_name = 'warmth_mini_blobs' then rid := new.room_id; who := new.author; what_ := 'mini';
  else
    rid := new.room_id; who := new.editor; what_ := 'mini';
    -- 不是這個人現在在改的（時間到了自動打開、別人簽名之後換狀態、有人註銷）：不能因為上一個改的人被禁言就卡住
    if tg_op = 'UPDATE' and new.editor is not distinct from old.editor and public.warmth_link_my_pid() is distinct from new.editor then return new; end if;
  end if;
  if who is null or not exists (select from public.warmth_link_rooms where id = rid and kind = 'group')
    or not exists (select from public.warmth_link_members where room_id = rid and user_id = who) then return new; end if;
  perform public.warmth_link__need(rid, who, what_);
  return new;
end $$;
drop trigger if exists group_gate on public.warmth_link_messages;
create trigger group_gate before insert on public.warmth_link_messages for each row when (new.kind <> 'system') execute function public.warmth_link__group_gate();
drop trigger if exists group_gate_edit on public.warmth_link_messages;
create trigger group_gate_edit before update of body on public.warmth_link_messages for each row
  when (new.kind = 'text' and new.recalled_at is null and new.body is distinct from old.body) execute function public.warmth_link__group_gate();
drop trigger if exists group_gate on public.warmth_mini_items;
create trigger group_gate before insert on public.warmth_mini_items for each row execute function public.warmth_link__group_gate();
drop trigger if exists group_gate_edit on public.warmth_mini_items;
create trigger group_gate_edit before update on public.warmth_mini_items for each row
  when ((new.title, new.body, new.data, new.state, new.due, new.duty, new.gone, new.pos, new.parent) is distinct from (old.title, old.body, old.data, old.state, old.due, old.duty, old.gone, old.pos, old.parent))
  execute function public.warmth_link__group_gate();
-- 小程式的標記（評分、報名、試吃心得…）可以附一段字：帶字的也算發言，不能發言的人只能按不帶字的
create or replace function public.warmth_link__mark_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  if not exists (select from jsonb_path_query(new.value, 'strict $.** ? (@.type() == "string")') x where char_length(x #>> '{}') > 8 and x #>> '{}' !~ '^[0-9a-zA-Z:._-]{1,40}$') then return new; end if;
  select i.room_id into rid from public.warmth_mini_items i join public.warmth_link_rooms r on r.id = i.room_id and r.kind = 'group' where i.id = new.item;
  if rid is not null and exists (select from public.warmth_link_members where room_id = rid and user_id = new.pid) then perform public.warmth_link__need(rid, new.pid, 'mini'); end if;
  return new;
end $$;
drop trigger if exists group_gate on public.warmth_mini_marks;
create trigger group_gate before insert or update of value on public.warmth_mini_marks for each row when (jsonb_typeof(new.value) in ('object', 'array', 'string')) execute function public.warmth_link__mark_gate();
drop trigger if exists group_gate on public.warmth_mini_blobs;
create trigger group_gate before insert on public.warmth_mini_blobs for each row execute function public.warmth_link__group_gate();
drop trigger if exists group_gate on public.warmth_link_guests;
create trigger group_gate before insert on public.warmth_link_guests for each row execute function public.warmth_link__group_gate();

/* ---------- 聊天列表、聊天室資訊 ---------- */
drop function if exists public.warmth_link_rooms();
-- 頻道不自己占一列：最新的一則、未讀都算在主群那一列上。單獨關掉通知的頻道不算。
-- p_known：{編號: 頭像的短碼 face}，手上有的頭像不再傳。這一支每 20 秒、每來一則訊息就問一次，幾百位好友的頭像一次是十幾 MB
create or replace function public.warmth_link_rooms(p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); out jsonb;
begin
  select coalesce(jsonb_agg(x.j order by x.pinned desc, x.last_at desc), '[]'::jsonb) into out from (
    select m.pinned, l.last_at,
      jsonb_build_object('id', r.id, 'kind', r.kind, 'rev', r.rev,
        'name', case when r.kind = 'group' then r.name else '' end,
        'avatar', case when r.kind = 'group' and (p_known ->> r.id::text = r.face) is not true then r.avatar end,
        'face', case when r.kind = 'group' then r.face end,
        'n', (select count(*) from public.warmth_link_members mm where mm.room_id = r.id),
        'owner', coalesce(r.kind = 'group' and r.owner_id = me, false),
        'ai', exists(select from public.warmth_link_guests where room_id=r.id),
        'muted', m.muted, 'pinned', m.pinned, 'cut', m.cleared_before_id,
        'unread', public.warmth_link__unread(r.id, me, greatest(m.last_read_id, m.cleared_before_id))
          + case when r.kind = 'group' then coalesce((select sum(public.warmth_link__unread(c.id, me, greatest(cm.last_read_id, cm.cleared_before_id)))::integer from public.warmth_link_rooms c
              join public.warmth_link_members cm on cm.room_id = c.id and cm.user_id = me where c.parent = r.id and c.chan is not null and not cm.muted and c.last_id > greatest(cm.last_read_id, cm.cleared_before_id)), 0) else 0 end,
        'last', case when l.fine then jsonb_build_object('id', l.last_id, 'kind', l.last_kind, 'text', l.last_text, 'at', l.last_at,
                  'mine', coalesce(l.last_sender = me, false),
                  'by', case when r.kind = 'group' and l.last_kind <> 'system' and l.last_sender is not null and l.last_sender <> me then
                          coalesce(nullif((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = l.last_sender), ''),
                                   nullif((select mm.nick from public.warmth_link_members mm where mm.room_id = r.id and mm.user_id = l.last_sender), ''),
                                   public.warmth_link__name(l.last_sender)) else '' end)
                  || case when l.chan_name is null then '{}'::jsonb else jsonb_build_object('chan', l.chan_name) end
                else null end,
        'at', l.last_at,
        'peer', case when r.kind = 'direct' then (
            select case when w.v is not null then jsonb_build_object('id', o.id, 'nickname', w.v ->> 'nickname', 'face', w.v ->> 'face', 'avatar', case when p_known ->> o.id::text = w.v ->> 'face' then null else w.v ->> 'avatar' end)   -- 對方走了：停在那一刻
                  when p.id is null then public.warmth_link__pj(o.id) else jsonb_build_object('id', p.id, 'nickname', p.nickname, 'face', p.face, 'avatar', case when p_known ->> p.id::text = p.face then null else p.avatar end) end
                || jsonb_build_object(
                     'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = o.id), ''),
                     'friend', public.warmth_link__is_friend(me, o.id))
              from (select case when r.a_id = me then r.b_id else r.a_id end as id) o left join public.warmth_link_profiles p on p.id = o.id
                cross join lateral (select case when r.was ? o.id::text and not exists (select from public.warmth_link_members x where x.room_id = r.id and x.user_id = o.id) then r.was -> o.id::text end v) w)
          else null end) j
      from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id
      cross join lateral (
        select s.*, s.last_id > s.cut and s.last_id > 0 and (s.last_sender is null or not exists (select from public.warmth_link_blocks where user_id = me and blocked_id = s.last_sender)) fine
          from (select r.last_id, r.last_kind, r.last_text, r.last_at, r.last_sender, null::text chan_name, m.cleared_before_id cut
            union all
            select c.last_id, c.last_kind, c.last_text, c.last_at, c.last_sender, c.name, cm.cleared_before_id from public.warmth_link_rooms c
              join public.warmth_link_members cm on cm.room_id = c.id and cm.user_id = me where r.kind = 'group' and c.parent = r.id and c.chan is not null and c.last_id > cm.cleared_before_id and not cm.muted) s
         order by 8 desc, s.last_id desc limit 1) l
     where m.user_id = me and r.parent is null) x;
  return jsonb_build_object('rooms', out);
end $$;

-- 聊天室資訊裡跟群有關的那一段：頻道、身分組、公告、我能做什麼
create or replace function public.warmth_link__group_json(r public.warmth_link_rooms, p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t uuid := coalesce(r.parent, r.id); g public.warmth_groups := public.warmth_link__group(t); have text[] := public.warmth_link__rights(r.id, p_me); core text[] := public.warmth_link__rights(t, p_me); chans jsonb; roles_ jsonb; news_ jsonb; main jsonb;
begin
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', c.id, 'name', c.name, 'chan', c.chan, 'topic', nullif(c.topic, ''), 'pos', c.pos, 'tags', case when c.chan = 'forum' then to_jsonb(c.tags) end,
      'muted', nullif(m.muted, false), 'talk', 'talk' = any (public.warmth_link__rights(c.id, p_me)), 'last', c.last_id,
      'locked', nullif(exists (select from public.warmth_group_over o where o.room_id = c.id and 'view' = any (o.deny)), false),
      'unread', case when c.chan = 'text' then nullif(public.warmth_link__unread(c.id, p_me, greatest(m.last_read_id, m.cleared_before_id)), 0)
        when c.chan = 'forum' then nullif((select count(*) from public.warmth_group_topics p where p.room_id = c.id and p.last_by is distinct from p_me and p.last_at > m.joined_at
          and not exists (select from public.warmth_group_topic_seen s where s.topic = p.id and s.user_id = p_me and s.at >= p.last_at)
          and not exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = p.last_by)), 0) end,
      'live', case when c.chan = 'voice' then (select jsonb_agg(v.user_id order by v.at) from public.warmth_group_voice v where v.room_id = c.id and v.until_at > now()) end)) order by c.pos, c.created_at), '[]'::jsonb) into chans
    from public.warmth_link_rooms c join public.warmth_link_members m on m.room_id = c.id and m.user_id = p_me where c.parent = t and c.chan is not null;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', id, 'kind', kind, 'name', name, 'tone', tone, 'pos', pos)) order by pos, at), '[]'::jsonb) into roles_ from public.warmth_group_roles where room_id = t;
  select jsonb_build_object('id', n.id, 'title', n.title, 'body', left(n.body, 120), 'at', n.at, 'seen', exists (select from public.warmth_group_news_seen s where s.news = n.id and s.user_id = p_me)) into news_
    from public.warmth_group_news n where n.room_id = t and n.top order by n.at desc limit 1;
  if r.parent is not null then
    select jsonb_build_object('id', x.id, 'name', x.name, 'face', x.face, 'avatar', x.avatar, 'muted', m.muted, 'pinned', m.pinned) into main
      from public.warmth_link_rooms x join public.warmth_link_members m on m.room_id = x.id and m.user_id = p_me where x.id = t;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('parent', r.parent, 'chan', r.chan, 'topic', nullif(r.topic, ''), 'about', nullif(g.about, ''), 'trio', nullif(g.trio, false), 'enter', g.enter))
    || jsonb_build_object('main', main, 'chans', chans, 'roles', roles_, 'news', news_,
      'rules', case when g.rules_on and g.rules <> '' then jsonb_build_object('text', g.rules, 'rev', g.rules_rev) end,
      'waits', case when 'members' = any (core) then (select count(*) from public.warmth_group_joins where room_id = t and state = 'wait') end,
      'mine', jsonb_build_object('rights', to_jsonb(have), 'core', to_jsonb(core), 'level', public.warmth_link__level(t, p_me), 'lead', public.warmth_link__lead(t, p_me),
        'roles', to_jsonb(public.warmth_link__role_ids(t, p_me)), 'hush', public.warmth_link__hush(t, p_me)));
end $$;

-- 手上有的頭像（p_known 的短碼一樣）就不再傳
create or replace function public.warmth_link__spare(p jsonb, p_known jsonb) returns jsonb
language sql immutable set search_path = '' as $$ select case when p_known ->> (p ->> 'id') = p ->> 'face' then p || '{"avatar": null}'::jsonb else p end $$;

-- p_known：同上；角色的編號是 g:帶他來的人:角色。每次打開聊天室都會問一次，五十人的群頭像一次是 1 MB
drop function if exists public.warmth_link_room(uuid);
create or replace function public.warmth_link_room(p_room uuid, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; ms jsonb; gs jsonb; peer uuid; t uuid; extra jsonb := '{}'::jsonb; boss boolean := false; my_nick text;
begin
  mem := public.warmth_link__member(p_room, me);
  perform public.warmth_link__fix_owner(p_room);
  select * into r from public.warmth_link_rooms where id = p_room;
  t := coalesce(r.parent, r.id); my_nick := mem.nick;
  if r.kind = 'group' then
    extra := public.warmth_link__group_json(r, me); boss := extra -> 'mine' -> 'core' ? 'members';
    if r.parent is not null then select nick into my_nick from public.warmth_link_members where room_id = t and user_id = me; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'face', p.face, 'avatar', case when p_known ->> p.id::text = p.face then null else p.avatar end, 'nick', h.nick, 'joined_at', h.joined_at,
           'me', p.id = me, 'owner', coalesce(p.id = r.owner_id, false),
           'friend', public.warmth_link__is_friend(me, p.id),
           'blocked', exists (select 1 from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = p.id),
           'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = p.id), ''))
         || case when r.kind = 'group' then jsonb_strip_nulls(jsonb_build_object('roles', (select jsonb_agg(x.role_id) from public.warmth_group_people x where x.room_id = t and x.user_id = p.id),
             'level', nullif(public.warmth_link__level(t, p.id), 0), 'hush', case when boss then public.warmth_link__hush(t, p.id) end)) else '{}'::jsonb end
         order by coalesce(p.id = r.owner_id, false) desc, h.joined_at, p.id), '[]'::jsonb) into ms
    from public.warmth_link_members m join public.warmth_link_members h on h.room_id = t and h.user_id = m.user_id join public.warmth_link_profiles p on p.id = m.user_id where m.room_id = p_room;
  select coalesce(jsonb_agg(jsonb_build_object('owner', g.owner_id, 'key', g.key, 'name', g.name, 'face', f.v, 'avatar', case when p_known ->> ('g:' || g.owner_id || ':' || g.key) = f.v then null else g.avatar end, 'mine', g.owner_id = me) order by g.created_at), '[]'::jsonb) into gs
    from public.warmth_link_guests g cross join lateral (select left(md5(coalesce(g.avatar, '')), 10) v) f where g.room_id = p_room;
  if r.kind = 'direct' then peer := case when r.a_id = me then r.b_id else r.a_id end; end if;
  if extra -> 'main' ->> 'id' is not null then extra := jsonb_set(extra, '{main}', public.warmth_link__spare(extra -> 'main', p_known)); end if;
  return jsonb_build_object('id', r.id, 'kind', r.kind, 'rev', r.rev, 'name', r.name, 'face', r.face, 'avatar', case when p_known ->> r.id::text = r.face then null else r.avatar end, 'notice', r.notice, 'owner', r.owner_id,
    'created_at', r.created_at, 'last_id', r.last_id,
    'me', jsonb_build_object('id', me, 'nick', my_nick, 'muted', mem.muted, 'pinned', mem.pinned, 'owner', coalesce(r.owner_id = me, false)) || coalesce(extra -> 'mine', '{}'::jsonb),
    'members', ms, 'guests', gs,
    'peer', case when peer is null then null else public.warmth_link__spare(public.warmth_link__pj(peer) || coalesce(public.warmth_link__was(r.id, peer), jsonb_build_object('face', (select p.face from public.warmth_link_profiles p where p.id = peer))), p_known) || jsonb_build_object(
              'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = peer), ''),
              'friend', public.warmth_link__is_friend(me, peer)) end) || (extra - 'mine');
end $$;

/* ---------- 群的基本操作 ---------- */
create or replace function public.warmth_link_group_create(p_name text, p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids uuid[] := public.warmth_link__invitable(me, p_ids); v_name text := public.warmth_link__line(p_name, 30); v uuid; names text;
begin
  if coalesce(array_length(ids, 1), 0) < 1 then raise exception 'LINK_BAD: 至少選一位好友'; end if;
  if array_length(ids, 1) + 1 > 50 then raise exception 'LINK_LIMIT: 一個群最多 50 人'; end if;
  if (select count(*) from public.warmth_link_rooms where kind = 'group' and parent is null and owner_id = me) >= 100 then
    raise exception 'LINK_LIMIT: 你建立的群已經到上限（100 個）';
  end if;
  if v_name = '' then
    select left(string_agg(nickname, '、' order by nickname), 26) into names from public.warmth_link_profiles where id = any(ids || me);
    v_name := left(coalesce(names, '群聊'), 30);
  end if;
  insert into public.warmth_link_rooms(kind, name, owner_id) values ('group', v_name, me) returning id into v;
  insert into public.warmth_link_members(room_id, user_id) values (v, me);
  insert into public.warmth_link_members(room_id, user_id) select v, u from unnest(ids) u;
  perform public.warmth_link__sys(v, me, public.warmth_link__name(me) || ' 建立了群聊', '{}'::jsonb, true);
  return jsonb_build_object('room', v);
end $$;

-- 三人小群：我、一位好友、我帶的一個角色。新開一個群，原本的私聊不動；角色要等兩個人都同意 AI 讀這個小群才會開口
create or replace function public.warmth_link_trio(p_user uuid, p_name text, p_avatar text default null, p_key text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids uuid[] := public.warmth_link__invitable(me, array[p_user]); v_name text := public.warmth_link__line(p_name, 24); v uuid;
begin
  if coalesce(array_length(ids, 1), 0) <> 1 then raise exception 'LINK_BAD: 選一位好友'; end if;
  if v_name = '' then raise exception 'LINK_BAD: 角色要有名字'; end if;
  perform public.warmth_link__hit(me, 'trio', 12, interval '1 day', '今天開的小群已經到上限，明天再開');
  if (select count(*) from public.warmth_link_rooms where kind = 'group' and parent is null and owner_id = me) >= 100 then raise exception 'LINK_LIMIT: 你建立的群已經到上限（100 個）'; end if;
  insert into public.warmth_link_rooms(kind, name, owner_id) values ('group', left('我們和' || v_name, 30), me) returning id into v;
  insert into public.warmth_link_members(room_id, user_id) values (v, me);
  insert into public.warmth_link_members(room_id, user_id) values (v, p_user);
  insert into public.warmth_groups(room_id, trio) values (v, true);
  perform public.warmth_link__sys(v, me, public.warmth_link__name(me) || ' 開了三人小群', '{}'::jsonb, true);
  perform public.warmth_link_guest_set(v, v_name, p_avatar, p_key);
  return jsonb_build_object('room', v);
end $$;

-- 改聊天室：群名、頭像要「管理頻道與權限」，公告要「公告」；我的群暱稱、免打擾、置頂是自己的
create or replace function public.warmth_link_room_update(p_room uuid, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; p jsonb := coalesce(p_patch, '{}'::jsonb); v text; t uuid; line_ text;
begin
  mem := public.warmth_link__member(p_room, me);
  if jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 內容格式不對'; end if;
  t := public.warmth_link__top_id(p_room);
  select * into r from public.warmth_link_rooms where id = case when p ?| array['name', 'avatar', 'notice'] then t else p_room end for update;
  if p ?| array['name', 'avatar', 'notice'] then
    if r.kind <> 'group' then raise exception 'LINK_BAD: 私聊沒有這些設定'; end if;
    if p ?| array['name', 'avatar'] then perform public.warmth_link__need(t, me, 'manage'); end if;
    if p ? 'notice' then perform public.warmth_link__need(t, me, 'announce'); end if;
    if p ? 'name' then
      v := public.warmth_link__line(p ->> 'name', 30);
      if v = '' then raise exception 'LINK_BAD: 群名不能空白'; end if;
      if v <> r.name then
        update public.warmth_link_rooms set name = v where id = t;
        perform public.warmth_link__sys(t, me, public.warmth_link__name(me) || ' 把群名改成「' || v || '」');
        perform public.warmth_link__log(t, me, null, 'name', jsonb_build_object('name', v));
      end if;
    end if;
    if p ? 'avatar' then
      update public.warmth_link_rooms set avatar = public.warmth_link__img(p ->> 'avatar', 204800, '群頭像'), rev = rev + 1 where id = t;
    end if;
    if p ? 'notice' then   -- 舊版的「群公告」：存成一則重要公告
      v := left(btrim(regexp_replace(coalesce(p ->> 'notice', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 500);
      if v <> r.notice then
        update public.warmth_group_news set top = false where room_id = t and top;
        if v <> '' then
          perform public.warmth_link__safe(v); line_ := left(btrim(split_part(v, E'\n', 1)), 60);
          insert into public.warmth_group_news(id, room_id, author, title, body, top) values (gen_random_uuid(), t, me, line_, case when v = line_ then '' else btrim(substr(v, char_length(line_) + 1), E' \n\r\t') end, true);
        end if;
        update public.warmth_link_rooms set notice = v where id = t;
        perform public.warmth_link__sys(t, me, public.warmth_link__name(me) || case when v = '' then ' 清除了群公告' else ' 更新了群公告' end, jsonb_build_object('notice', true));
      end if;
    end if;
  end if;
  if p ? 'nick' then
    if not exists (select from public.warmth_link_rooms where id = t and kind = 'group') then raise exception 'LINK_BAD: 私聊沒有群暱稱'; end if;
    v := public.warmth_link__line(p ->> 'nick', 24); perform public.warmth_link__safe(v);
    update public.warmth_link_members set nick = v where room_id = t and user_id = me;
    update public.warmth_link_rooms set rev = rev + 1 where id = p_room;
  end if;
  if p ? 'muted' then   -- 整個群關掉通知，頻道跟著關；之後可以一個一個再打開
    update public.warmth_link_members set muted = coalesce((p ->> 'muted')::boolean, false) where room_id = p_room and user_id = me;
    if t = p_room then update public.warmth_link_members x set muted = coalesce((p ->> 'muted')::boolean, false) from public.warmth_link_rooms c where c.parent = t and x.room_id = c.id and x.user_id = me; end if;
  end if;
  if p ? 'pinned' then update public.warmth_link_members set pinned = coalesce((p ->> 'pinned')::boolean, false) where room_id = t and user_id = me; end if;
  return public.warmth_link_room(p_room);
end $$;

-- 邀請：有邀請權限的人可以拉自己的好友。設成「管理審核」時，一般成員的邀請先等管理者同意
create or replace function public.warmth_link_invite(p_room uuid, p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; ids uuid[]; names text; boss boolean; shut uuid[]; n integer;
begin
  if exists (select from public.warmth_link_rooms where id = p_room and kind = 'direct') then perform public.warmth_link__member(p_room, me); raise exception 'LINK_BAD: 私聊不能邀請別人，請發起群聊'; end if;
  r := public.warmth_link__desk(p_room, me, 'invite');
  ids := public.warmth_link__invitable(me, p_ids);
  select coalesce(array_agg(u), '{}') into ids from unnest(ids) u where not exists (select 1 from public.warmth_link_members where room_id = r.id and user_id = u);
  if coalesce(array_length(ids, 1), 0) = 0 then return jsonb_build_object('added', 0); end if;
  boss := public.warmth_link__may(r.id, me, 'members');
  select array_agg(user_id) into shut from public.warmth_group_bans where room_id = r.id and user_id = any (ids);
  if shut is not null then
    raise exception 'LINK_FORBIDDEN: %', case when boss then public.warmth_link__name(shut[1]) || ' 在黑名單裡，先解除再邀請' else public.warmth_link__name(shut[1]) || ' 目前不能加入這個群' end;
  end if;
  if (public.warmth_link__group(r.id)).enter = 'review' and not boss then
    perform public.warmth_link__hit(me, 'join_ask', 60, interval '1 day', '今天邀請的人太多了，明天再試');
    insert into public.warmth_group_joins(room_id, user_id, inviter, invited) select r.id, u, me, true from unnest(ids) u on conflict (room_id, user_id) where state = 'wait' do nothing;
    get diagnostics n = row_count;
    update public.warmth_link_rooms set rev = rev + 1 where id = r.id;
    if n > 0 then perform public.warmth_link__push(public.warmth_link__staff(r.id, 'members'), 'group', r.name, public.warmth_link__name(me) || ' 邀請了新成員，等你同意', '/link/social/group=' || r.id, 'join:' || r.id); end if;
    return jsonb_build_object('added', 0, 'waiting', array_length(ids, 1));
  end if;
  select string_agg(nickname, '、' order by nickname) into names from public.warmth_link_profiles where id = any(ids);
  return jsonb_build_object('added', public.warmth_link__let_in(r.id, ids, me, public.warmth_link__name(me) || ' 邀請 ' || left(names, 120) || ' 加入群聊'));
end $$;

-- 移出：有「管理成員」的人，只能移出比自己低的。p_ban＝不能再加入
drop function if exists public.warmth_link_remove(uuid, uuid);
create or replace function public.warmth_link_remove(p_room uuid, p_user uuid, p_ban boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; n integer;
begin
  if exists (select from public.warmth_link_rooms where id = p_room and kind = 'direct') then perform public.warmth_link__member(p_room, me); raise exception 'LINK_BAD: 私聊不能移出成員'; end if;
  r := public.warmth_link__desk(p_room, me, 'members');
  if p_user = me then raise exception 'LINK_BAD: 不能移出自己，請用「退出群聊」'; end if;
  if not exists (select from public.warmth_link_members where room_id = r.id and user_id = p_user) then raise exception 'LINK_NOT_FOUND: 這個人不在群裡'; end if;
  perform public.warmth_link__above(r.id, me, p_user, '不能移出其他管理者');
  delete from public.warmth_link_members where room_id = r.id and user_id = p_user;
  get diagnostics n = row_count;
  if p_ban then insert into public.warmth_group_bans(room_id, user_id, by_id) values (r.id, p_user, me) on conflict (room_id, user_id) do update set by_id = me, at = now(); end if;
  perform public.warmth_link__sys(r.id, me, public.warmth_link__name(p_user) || ' 被移出了群聊');
  perform public.warmth_link__log(r.id, me, p_user, 'kick', jsonb_build_object('ban', case when p_ban then true end));
  return jsonb_build_object('removed', n > 0);
end $$;

-- 退出群聊：群主退出時先交給管理員，沒有就最早加入的人；沒人了就刪掉
create or replace function public.warmth_link_leave(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; nx uuid;
begin
  if exists (select from public.warmth_link_rooms where id = p_room and kind = 'direct') then perform public.warmth_link__member(p_room, me); raise exception 'LINK_BAD: 私聊不能退出；不想再聊可以刪除好友'; end if;
  r := public.warmth_link__desk(p_room, me, null);
  delete from public.warmth_link_members where room_id = r.id and user_id = me;
  nx := public.warmth_link__heir(r.id);
  if nx is null then
    perform public.warmth_link__room_drop(r.id);
    return jsonb_build_object('left', true, 'deleted', true);
  end if;
  if r.owner_id = me then
    perform public.warmth_link__crown(r.id, nx);
    perform public.warmth_link__sys(r.id, me, public.warmth_link__name(me) || ' 退出了群聊，' || public.warmth_link__name(nx) || ' 成為新的群主');
  else
    perform public.warmth_link__sys(r.id, me, public.warmth_link__name(me) || ' 退出了群聊');
  end if;
  return jsonb_build_object('left', true, 'deleted', false);
end $$;

create or replace function public.warmth_link_owner_set(p_room uuid, p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms;
begin
  r := public.warmth_link__desk(p_room, me, null);
  if r.owner_id is distinct from me then raise exception 'LINK_FORBIDDEN: 只有群主可以轉讓群主'; end if;
  if p_user = me then return jsonb_build_object('owner', me); end if;
  if not exists (select 1 from public.warmth_link_members where room_id = r.id and user_id = p_user) then raise exception 'LINK_NOT_FOUND: 這個人不在群裡'; end if;
  if not public.warmth_link__can_own(r.id, p_user) then raise exception 'LINK_FORBIDDEN: 對方目前不能接手，請選別人'; end if;   -- 不說是哪一種原因
  update public.warmth_link_rooms set owner_id = p_user where id = r.id;
  delete from public.warmth_group_mutes where room_id = r.id and user_id = p_user;
  perform public.warmth_link__sys(r.id, me, public.warmth_link__name(p_user) || ' 成為新的群主');
  perform public.warmth_link__log(r.id, me, p_user, 'owner');
  return jsonb_build_object('owner', p_user);
end $$;

-- 讓角色離開：自己帶的；或有「管理成員」的人請別人帶來的離開
create or replace function public.warmth_link_guest_remove(p_room uuid, p_owner uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; who uuid := coalesce(p_owner, me); g public.warmth_link_guests;
begin
  perform public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;
  if who <> me and not (r.kind = 'group' and public.warmth_link__may(coalesce(r.parent, r.id), me, 'members')) then raise exception 'LINK_FORBIDDEN: 只有帶角色來的人或管理者可以請角色離開'; end if;
  delete from public.warmth_link_guests where room_id = p_room and owner_id = who returning * into g;
  if g.room_id is null then return jsonb_build_object('removed', false); end if;
  perform public.warmth_link__sys(p_room, me, '角色「' || g.name || '」離開了', jsonb_build_object('guest', true));
  if who <> me then perform public.warmth_link__log(coalesce(r.parent, r.id), me, who, 'guest', jsonb_build_object('name', g.name)); end if;
  return jsonb_build_object('removed', true);
end $$;

/* ---------- 身分組 ---------- */
-- 第一次用到才建立內建的五個；之後改名、改色、改權限都改這幾列
create or replace function public.warmth_link__roles_seed(p_top uuid) returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.warmth_group_roles(room_id, kind, name, tone, rights, pos)
    select p_top, v.k, v.n, v.t, public.warmth_link__role_rights(v.k), v.p from (values ('owner', '群主', 5, 0), ('admin', '管理員', 1, 1), ('host', '主持人', 3, 2), ('maker', '創作者', 6, 3), ('member', '成員', null, 9999)) v(k, n, t, p)
     where not exists (select from public.warmth_group_roles where room_id = p_top)
    on conflict do nothing
$$;
-- 身分組可以用編號或內建的名字（admin、host…）指定
create or replace function public.warmth_link__role(p_top uuid, p_key text) returns public.warmth_group_roles
language sql stable security definer set search_path = '' as $$
  select * from public.warmth_group_roles where room_id = p_top and (id::text = p_key or (kind = p_key and kind <> 'custom')) limit 1
$$;
create or replace function public.warmth_link__pick_rights(p jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array(select x from unnest(public.warmth_link__all_rights()) x where jsonb_typeof(p) = 'array' and p ? x)
$$;

create or replace function public.warmth_link_role_save(p_room uuid, p_role text default null, p_patch jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__desk(p_room, me, 'manage'); g public.warmth_group_roles; own boolean := r.owner_id is not distinct from me; mine text[]; want text[]; old text[]; v text;
begin
  perform public.warmth_link__hit(me, 'group_admin', 200, interval '10 minutes', '改得太快了，等一下再試');
  perform public.warmth_link__roles_seed(r.id);
  if p_role is null then
    if (select count(*) from public.warmth_group_roles where room_id = r.id and kind = 'custom') >= 12 then raise exception 'LINK_LIMIT: 自訂身分組最多 12 個'; end if;
    g.id := gen_random_uuid(); g.room_id := r.id; g.kind := 'custom'; g.rights := public.warmth_link__role_rights('member'); g.name := ''; g.at := now();
    g.pos := (select coalesce(max(pos), 3) + 1 from public.warmth_group_roles where room_id = r.id and kind <> 'member');
  else
    g := public.warmth_link__role(r.id, p_role);
    if g.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個身分組'; end if;
  end if;
  old := g.rights; mine := public.warmth_link__raw(r.id, me);
  if not own and ('manage' = any (g.rights) or g.kind = 'owner') then raise exception 'LINK_FORBIDDEN: 這個身分組只有群主能改'; end if;
  if p_patch ? 'name' then
    v := public.warmth_link__line(p_patch ->> 'name', 12); perform public.warmth_link__safe(v);
    if v = '' then raise exception 'LINK_BAD: 身分組要有名字'; end if;
    if exists (select from public.warmth_group_roles where room_id = r.id and name = v and id <> g.id) then raise exception 'LINK_ALREADY: 已經有叫這個名字的身分組了'; end if;
    g.name := v;
  end if;
  if g.name = '' then raise exception 'LINK_BAD: 身分組要有名字'; end if;
  if p_patch ? 'tone' then g.tone := public.warmth_link__int(p_patch, 'tone', 0, 7); end if;
  if p_patch ? 'rights' and g.kind <> 'owner' then
    want := public.warmth_link__pick_rights(p_patch -> 'rights');
    if g.kind = 'member' and want && array['members', 'manage'] then raise exception 'LINK_BAD: 不能把管理權限給所有成員'; end if;
    if not own and (not want <@ mine or 'manage' = any (want)) then raise exception 'LINK_FORBIDDEN: 不能給出自己沒有的權限'; end if;
    g.rights := want;
  end if;
  insert into public.warmth_group_roles(id, room_id, kind, name, tone, rights, pos, at) values (g.id, g.room_id, g.kind, g.name, g.tone, g.rights, g.pos, g.at)
    on conflict (id) do update set name = excluded.name, tone = excluded.tone, rights = excluded.rights;
  if old is distinct from g.rights then perform public.warmth_link__chan_sync(r.id); end if;
  perform public.warmth_link__log(r.id, me, null, case when p_role is null then 'role_new' else 'role_edit' end, jsonb_build_object('name', g.name,
    'add', (select to_jsonb(array_agg(x)) from unnest(g.rights) x where p_role is not null and not x = any (old)), 'cut', (select to_jsonb(array_agg(x)) from unnest(old) x where p_role is not null and not x = any (g.rights))));
  perform public.warmth_link__bump(r.id);
  return jsonb_build_object('id', g.id);
end $$;

create or replace function public.warmth_link_role_drop(p_room uuid, p_role text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__desk(p_room, me, 'manage'); g public.warmth_group_roles := public.warmth_link__role(r.id, p_role);
begin
  if g.id is null then return jsonb_build_object('gone', true); end if;
  if g.kind <> 'custom' then raise exception 'LINK_BAD: 內建的身分組不能刪，可以改名'; end if;
  if r.owner_id is distinct from me and 'manage' = any (g.rights) then raise exception 'LINK_FORBIDDEN: 這個身分組只有群主能改'; end if;
  delete from public.warmth_group_roles where id = g.id;
  perform public.warmth_link__chan_sync(r.id);
  perform public.warmth_link__log(r.id, me, null, 'role_drop', jsonb_build_object('name', g.name));
  perform public.warmth_link__bump(r.id);
  return jsonb_build_object('gone', true);
end $$;

-- 設定一個人的身分組（整份換掉）。「管理成員」或「管理頻道與權限」的人可以給；給不出自己沒有的權限
create or replace function public.warmth_link_role_give(p_room uuid, p_user uuid, p_roles text[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__desk(p_room, me, null); mine text[]; k text; g public.warmth_group_roles; ids uuid[] := '{}'; was uuid[]; bad text; own boolean := r.owner_id is not distinct from me;
begin
  mine := public.warmth_link__raw(r.id, me);
  if not mine && array['members', 'manage'] then raise exception 'LINK_FORBIDDEN: 你不能管理成員'; end if;
  if not exists (select from public.warmth_link_members where room_id = r.id and user_id = p_user) then raise exception 'LINK_NOT_FOUND: 這個人不在群裡'; end if;
  if p_user <> me and not own then perform public.warmth_link__above(r.id, me, p_user, '不能改其他管理者的身分'); end if;
  perform public.warmth_link__hit(me, 'group_admin', 200, interval '10 minutes', '改得太快了，等一下再試');
  perform public.warmth_link__roles_seed(r.id);
  foreach k in array coalesce(p_roles[1:20], '{}') loop
    g := public.warmth_link__role(r.id, k);
    if g.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個身分組'; end if;
    if g.kind not in ('owner', 'member') then ids := ids || g.id; end if;
  end loop;
  was := public.warmth_link__role_ids(r.id, p_user);
  -- 多給的、拿掉的，都要是我給得起的
  select x.name into bad from public.warmth_group_roles x where x.room_id = r.id and ((x.id = any (ids)) <> (x.id = any (was))) and not own and (not x.rights <@ mine or 'manage' = any (x.rights)) limit 1;
  -- 身分組在個別頻道另外開或關的也算：不能靠它讓自己或別人進到我進不去的頻道
  if bad is null and not own and not 'manage' = any (mine) then
    select x.name into bad from public.warmth_group_roles x join public.warmth_group_over v on v.role_id = x.id
     where x.room_id = r.id and ((x.id = any (ids)) <> (x.id = any (was))) and not (v.allow || v.deny) <@ public.warmth_link__raw(v.room_id, me) limit 1;
  end if;
  if bad is not null then raise exception 'LINK_FORBIDDEN: 「%」只有群主能給', bad; end if;
  delete from public.warmth_group_people where room_id = r.id and user_id = p_user and not role_id = any (ids);
  insert into public.warmth_group_people(room_id, user_id, role_id) select r.id, p_user, x from unnest(ids) x on conflict do nothing;
  perform public.warmth_link__chan_sync(r.id, p_user);
  perform public.warmth_link__log(r.id, me, p_user, 'give', jsonb_build_object('names', (select coalesce(jsonb_agg(name order by pos), '[]'::jsonb) from public.warmth_group_roles where id = any (ids))));
  perform public.warmth_link__bump(r.id);
  return jsonb_build_object('roles', to_jsonb(ids));
end $$;

-- 照這個身分預覽：跟真的判斷用同一支算法
create or replace function public.warmth_link_role_view(p_room uuid, p_role text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t uuid; g public.warmth_group_roles; ids uuid[]; boss boolean;
begin
  perform public.warmth_link__member(p_room, me); t := public.warmth_link__top_id(p_room);
  perform public.warmth_link__need(t, me, 'manage');
  g := public.warmth_link__role(t, p_role);
  if g.id is null and not p_role = any (array['owner', 'admin', 'host', 'maker', 'member']) then raise exception 'LINK_NOT_FOUND: 找不到這個身分組'; end if;
  ids := case when g.id is null then '{}' else array[g.id] end; boss := coalesce(g.kind, p_role) = 'owner';
  return jsonb_build_object('rights', to_jsonb(case when g.id is null then public.warmth_link__role_rights(p_role) else public.warmth_link__grant(t, null, ids, boss) end),
    'chans', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'chan', c.chan, 'rights', to_jsonb(public.warmth_link__grant(t, c.id, ids, boss))) order by c.pos, c.created_at), '[]'::jsonb)
      from public.warmth_link_rooms c where c.parent = t and c.chan is not null));
end $$;

/* ---------- 頻道 ---------- */
create or replace function public.warmth_link_chan_save(p_room uuid, p_id uuid default null, p_patch jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__desk(p_room, me, 'manage'); c public.warmth_link_rooms; own boolean := r.owner_id is not distinct from me; mine text[]; v text; o jsonb; g public.warmth_group_roles; ok_ text[]; no_ text[]; fresh boolean := p_id is null;
begin
  perform public.warmth_link__hit(me, 'group_admin', 200, interval '10 minutes', '改得太快了，等一下再試');
  if fresh then
    perform public.warmth_link__hit(me, 'chan_new', 200, interval '1 day', '今天建立的頻道太多了，明天再試');   -- 每開一個，全群的人都要加一列
    if (select count(*) from public.warmth_link_rooms where parent = r.id and chan is not null) >= 30 then raise exception 'LINK_LIMIT: 一個群最多 30 個頻道'; end if;
    if coalesce(p_patch ->> 'chan', '') not in ('text', 'voice', 'forum', 'event') then raise exception 'LINK_BAD: 選一種頻道'; end if;
    c.chan := p_patch ->> 'chan';
  else
    select * into c from public.warmth_link_rooms where id = p_id and parent = r.id and chan is not null for update;
    if c.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個頻道'; end if;
  end if;
  if fresh or p_patch ? 'name' then
    v := public.warmth_link__line(p_patch ->> 'name', 20); perform public.warmth_link__safe(v);
    if v = '' then raise exception 'LINK_BAD: 頻道要有名字'; end if;
    if exists (select from public.warmth_link_rooms where parent = r.id and chan is not null and name = v and id is distinct from c.id) then raise exception 'LINK_ALREADY: 已經有叫這個名字的頻道了'; end if;
    c.name := v;
  end if;
  c.topic := case when p_patch ? 'topic' then public.warmth_link__line(p_patch ->> 'topic', 120) else coalesce(c.topic, '') end; perform public.warmth_link__safe(c.topic);
  if p_patch ? 'tags' and jsonb_typeof(p_patch -> 'tags') = 'array' then
    select coalesce(array_agg(t order by n), '{}') into c.tags from (select public.warmth_link__line(x, 8) t, min(n) n from jsonb_array_elements_text(p_patch -> 'tags') with ordinality y(x, n) where btrim(x) <> '' group by 1 order by 2 limit 10) q;
    perform public.warmth_link__safe(array_to_string(c.tags, ' '));
  elsif fresh then c.tags := case when c.chan = 'forum' then array['討論', '提問', '分享'] else '{}' end; end if;
  if fresh then
    insert into public.warmth_link_rooms(kind, parent, chan, name, topic, tags, owner_id, pos) values ('group', r.id, c.chan, c.name, c.topic, c.tags, r.owner_id, (select coalesce(max(pos), 0) + 1 from public.warmth_link_rooms where parent = r.id and chan is not null)) returning * into c;
  else update public.warmth_link_rooms set name = c.name, topic = c.topic, tags = c.tags where id = c.id; end if;
  if jsonb_typeof(p_patch -> 'over') = 'array' then
    if c.chan = 'event' and exists (select from jsonb_array_elements(p_patch -> 'over') x where x -> 'deny' ? 'view') then raise exception 'LINK_BAD: 活動頻道所有成員都看得到'; end if;
    perform public.warmth_link__roles_seed(r.id); mine := public.warmth_link__raw(r.id, me);
    delete from public.warmth_group_over where room_id = c.id;
    for o in select value from jsonb_array_elements(p_patch -> 'over') limit 20 loop
      g := public.warmth_link__role(r.id, o ->> 'role');
      if g.id is null or g.kind = 'owner' then continue; end if;
      ok_ := array(select x from unnest(public.warmth_link__pick_rights(o -> 'allow')) x where x in ('view', 'talk', 'media', 'mini', 'ai', 'pin', 'clean'));
      no_ := array(select x from unnest(public.warmth_link__pick_rights(o -> 'deny')) x where x in ('view', 'talk', 'media', 'mini', 'ai', 'pin', 'clean') and not x = any (ok_));
      if not own and not ok_ <@ mine then raise exception 'LINK_FORBIDDEN: 不能給出自己沒有的權限'; end if;
      if ok_ <> '{}' or no_ <> '{}' then insert into public.warmth_group_over(room_id, role_id, allow, deny) values (c.id, g.id, ok_, no_) on conflict (room_id, role_id) do update set allow = excluded.allow, deny = excluded.deny; end if;
    end loop;
  end if;
  perform public.warmth_link__chan_sync(r.id);
  perform public.warmth_link__log(r.id, me, null, case when fresh then 'chan_new' else 'chan_edit' end, jsonb_build_object('name', c.name, 'chan', c.chan));
  -- 大家都看得到的新頻道在大廳說一聲；只給部分人看的不說，免得洩漏名字
  if fresh and not exists (select from public.warmth_group_over where room_id = c.id and 'view' = any (deny)) then
    perform public.warmth_link__sys(r.id, me, public.warmth_link__name(me) || ' 開了新頻道「' || c.name || '」', jsonb_build_object('chan', c.id)); end if;
  perform public.warmth_link__bump(r.id);
  return jsonb_build_object('id', c.id);
end $$;

create or replace function public.warmth_link_chan_drop(p_room uuid, p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__desk(p_room, me, 'manage'); c public.warmth_link_rooms;
begin
  select * into c from public.warmth_link_rooms where id = p_id and parent = r.id and chan is not null;
  if c.id is null then return jsonb_build_object('gone', true); end if;
  perform public.warmth_link__room_drop(c.id);
  perform public.warmth_link__log(r.id, me, null, 'chan_drop', jsonb_build_object('name', c.name, 'chan', c.chan));
  perform public.warmth_link__bump(r.id);
  return jsonb_build_object('gone', true);
end $$;
create or replace function public.warmth_link_chan_sort(p_room uuid, p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__desk(p_room, me, 'manage');
begin
  update public.warmth_link_rooms c set pos = x.n from unnest(p_ids[1:40]) with ordinality x(id, n) where c.parent = r.id and c.chan is not null and c.id = x.id;
  perform public.warmth_link__bump(r.id);
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 群設定 ---------- */
create or replace function public.warmth_link__group_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare a constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; b bytea; s text; i integer;
begin
  loop
    b := uuid_send(gen_random_uuid()); s := '';
    foreach i in array array[0, 1, 2, 3, 4, 5, 10, 11, 12, 13] loop s := s || substr(a, (get_byte(b, i) % 32) + 1, 1); end loop;
    exit when not exists (select from public.warmth_groups where code = s);
  end loop;
  return s;
end $$;

-- 群資料頁要的全部：聊天室資訊，加上設定。管理者才拿得到的（邀請問題、管家、身分組的權限、頻道覆寫）沒有權限就不回
drop function if exists public.warmth_link_group_get(uuid);
create or replace function public.warmth_link_group_get(p_room uuid, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t uuid; info jsonb; g public.warmth_groups; have text[]; boss boolean; run_ boolean;
begin
  perform public.warmth_link__member(p_room, me); t := public.warmth_link__top_id(p_room);
  if exists (select from public.warmth_link_rooms where id = t and kind = 'direct') then raise exception 'LINK_BAD: 私聊沒有這些設定'; end if;
  info := public.warmth_link_room(t, p_known); g := public.warmth_link__group(t); have := public.warmth_link__raw(t, me);
  run_ := 'members' = any (have); boss := 'manage' = any (have);
  return info || jsonb_build_object('max', 50, 'set', jsonb_strip_nulls(jsonb_build_object(
      'enter', g.enter, 'about', g.about,
      'code', case when g.enter <> 'invite' and public.warmth_link__may(t, me, 'invite') then g.code end,
      'questions', case when run_ then to_jsonb(g.questions) end,
      'hello', case when boss then g.hello end, 'rules', g.rules, 'rules_on', g.rules_on,
      'bot', case when boss then g.bot end,
      'agreed', case when boss and g.rules_on then (select count(*) from public.warmth_group_agreed where room_id = t and rev >= g.rules_rev) end,
      'bans', case when run_ then (select count(*) from public.warmth_group_bans where room_id = t) end,
      'mutes', case when run_ then (select count(*) from public.warmth_group_mutes where room_id = t and (until_at is null or until_at > now())) end,
      'news', (select count(*) from public.warmth_group_news where room_id = t),
      'mail', (select coalesce(jsonb_object_agg(x.app, x.n), '{}'::jsonb) from (select app, count(*) n from public.warmth_mini_items where room_id = t and not gone group by app) x),
      'roles', case when boss or run_ then (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'rights', to_jsonb(x.rights), 'n', (select count(*) from public.warmth_group_people p where p.role_id = x.id)) order by x.pos, x.at), '[]'::jsonb) from public.warmth_group_roles x where x.room_id = t) end,
      'chans', case when boss then (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'n', (select count(*) from public.warmth_link_members m where m.room_id = c.id),
          'over', (select coalesce(jsonb_agg(jsonb_build_object('role', o.role_id, 'allow', to_jsonb(o.allow), 'deny', to_jsonb(o.deny))), '[]'::jsonb) from public.warmth_group_over o where o.room_id = c.id)) order by c.pos, c.created_at), '[]'::jsonb) from public.warmth_link_rooms c where c.parent = t and c.chan is not null) end)));
end $$;

create or replace function public.warmth_link__clean_hosts(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(h), '[]'::jsonb) from (select distinct h from (select regexp_replace(lower(btrim(x)), '^(?:https?://)?(?:www\.)?([^/?#:]+).*$', '\1') h from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) x) q
    where h ~ '^([a-z0-9-]+\.)+[a-z]{2,}$' and length(h) <= 80 order by h limit 40) z
$$;
create or replace function public.warmth_link_group_set(p_room uuid, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__desk(p_room, me, null); g public.warmth_groups; p jsonb := coalesce(p_patch, '{}'::jsonb); o jsonb; did text[] := '{}';
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 內容格式不對'; end if;
  perform public.warmth_link__hit(me, 'group_admin', 200, interval '10 minutes', '改得太快了，等一下再試');
  if p ?| array['about', 'hello', 'rules', 'rules_on', 'rules_again', 'bot'] then perform public.warmth_link__need(r.id, me, 'manage'); end if;
  if p ?| array['enter', 'questions', 'code'] then perform public.warmth_link__need(r.id, me, 'members'); end if;
  insert into public.warmth_groups(room_id) values (r.id) on conflict do nothing;
  select * into g from public.warmth_groups where room_id = r.id for update;
  if p ? 'about' then g.about := left(btrim(regexp_replace(coalesce(p ->> 'about', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 300); perform public.warmth_link__safe(g.about); did := did || 'about'::text; end if;
  if p ? 'enter' then
    if coalesce(p ->> 'enter', '') not in ('invite', 'apply', 'review') then raise exception 'LINK_BAD: 選一種加入方式'; end if;
    if p ->> 'enter' <> 'invite' and (public.warmth_link__minor(me) or public.warmth_link__minor(r.owner_id)) then raise exception 'LINK_PROTECTED: 受保護的帳號不能開放陌生人申請'; end if;
    if g.enter <> p ->> 'enter' then g.enter := p ->> 'enter'; perform public.warmth_link__log(r.id, me, null, 'enter', jsonb_build_object('enter', g.enter)); end if;
    if g.enter <> 'invite' and g.code is null then g.code := public.warmth_link__group_code(); end if;
  end if;
  if p ? 'questions' then
    select coalesce(array_agg(q order by n), '{}') into g.questions from (select public.warmth_link__line(x, 60) q, n from jsonb_array_elements_text(case when jsonb_typeof(p -> 'questions') = 'array' then p -> 'questions' else '[]'::jsonb end) with ordinality y(x, n) where btrim(x) <> '' limit 3) z;
    perform public.warmth_link__safe(array_to_string(g.questions, ' ')); did := did || 'questions'::text;
  end if;
  if p ->> 'code' = 'new' then g.code := public.warmth_link__group_code(); perform public.warmth_link__log(r.id, me, null, 'code'); end if;
  if p ? 'hello' then g.hello := public.warmth_link__line(p ->> 'hello', 120); perform public.warmth_link__safe(g.hello); did := did || 'hello'::text; end if;
  if p ? 'rules' then g.rules := left(btrim(regexp_replace(coalesce(p ->> 'rules', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 2000); perform public.warmth_link__safe(g.rules); did := did || 'rules'::text; end if;
  if p ? 'rules_on' and (p ->> 'rules_on')::boolean is distinct from g.rules_on then
    g.rules_on := coalesce((p ->> 'rules_on')::boolean, false); if g.rules_on then g.rules_from := now(); end if; if not 'rules' = any (did) then did := did || 'rules'::text; end if;
  end if;
  if g.rules_on and g.rules = '' then raise exception 'LINK_BAD: 先寫好入群須知，才能打開'; end if;
  if p -> 'rules_again' = 'true'::jsonb and g.rules_on then g.rules_rev := g.rules_rev + 1; g.rules_from := '-infinity'; end if;
  if jsonb_typeof(p -> 'bot') = 'object' then
    o := g.bot || (p -> 'bot');
    g.bot := jsonb_build_object('on', o -> 'on' = 'true'::jsonb, 'links', case when o ->> 'links' in ('off', 'new', 'all') then o ->> 'links' else 'new' end,
      'fresh', coalesce(public.warmth_link__int(o, 'fresh', 5, 43200), 1440), 'flood', coalesce(public.warmth_link__int(o, 'flood', 0, 10080), 10), 'hosts', public.warmth_link__clean_hosts(o -> 'hosts'),
      'words', (select coalesce(jsonb_agg(w), '[]'::jsonb) from (select distinct public.warmth_link__line(x, 20) w from jsonb_array_elements_text(case when jsonb_typeof(o -> 'words') = 'array' then o -> 'words' else '[]'::jsonb end) x where public.warmth_link__plain(x) <> '' order by 1 limit 100) q));
    did := did || 'bot'::text;
  end if;
  update public.warmth_groups set about = g.about, enter = g.enter, code = g.code, questions = g.questions, hello = g.hello, rules = g.rules, rules_on = g.rules_on, rules_rev = g.rules_rev, rules_from = g.rules_from, bot = g.bot, at = now() where room_id = r.id;
  if did <> '{}' then perform public.warmth_link__log(r.id, me, null, 'set', jsonb_build_object('what', to_jsonb(did))); end if;
  perform public.warmth_link__bump(r.id);
  return public.warmth_link_group_get(r.id);
end $$;

create or replace function public.warmth_link_rules_ok(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t uuid; g public.warmth_groups;
begin
  perform public.warmth_link__member(p_room, me); t := public.warmth_link__top_id(p_room); g := public.warmth_link__group(t);
  insert into public.warmth_group_agreed(room_id, user_id, rev) values (t, me, g.rules_rev) on conflict (room_id, user_id) do update set rev = excluded.rev, at = now();
  perform public.warmth_link__wake(array[me], 'room');
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 公告 ---------- */
create or replace function public.warmth_link__notice_sync(p_top uuid) returns void
language sql volatile security definer set search_path = '' as $$
  -- 舊版 App 只認得 rooms.notice：放最新一則重要公告
  update public.warmth_link_rooms r set rev = rev + 1, notice = coalesce((select left(n.title || case when n.body <> '' then E'\n' || n.body else '' end, 500) from public.warmth_group_news n where n.room_id = p_top and n.top order by n.at desc limit 1), '') where r.id = p_top
$$;
create or replace function public.warmth_link_notices(p_room uuid, p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t uuid; can boolean; n integer;
begin
  perform public.warmth_link__member(p_room, me); t := public.warmth_link__top_id(p_room); can := public.warmth_link__may(t, me, 'announce');
  select count(*) into n from public.warmth_link_members where room_id = t;
  return (select jsonb_build_object('can', can, 'of', n, 'more', count(*) > 20, 'items', coalesce(jsonb_agg(x.j order by x.at desc) filter (where x.k <= 20), '[]'::jsonb)) from (
    select w.at, row_number() over (order by w.at desc) k, jsonb_strip_nulls(jsonb_build_object('id', w.id, 'title', w.title, 'body', w.body, 'author', w.author, 'name', case when w.author is not null then public.warmth_link__name(w.author) end, 'at', w.at, 'edited', w.edited_at, 'top', nullif(w.top, false),
        'seen', exists (select from public.warmth_group_news_seen s where s.news = w.id and s.user_id = me), 'n', case when can then (select count(*) from public.warmth_group_news_seen s join public.warmth_link_members m on m.room_id = t and m.user_id = s.user_id where s.news = w.id) end)) j
      from public.warmth_group_news w where w.room_id = t and (p_before is null or w.at < p_before) order by w.at desc limit 21) x);
end $$;
create or replace function public.warmth_link_notice_save(p_room uuid, p_id uuid, p_item jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__desk(p_room, me, 'announce'); w public.warmth_group_news; fresh boolean; v_title text := public.warmth_link__line(p_item ->> 'title', 60); v_body text := left(btrim(regexp_replace(coalesce(p_item ->> 'body', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 4000);
begin
  if p_id is null then raise exception 'LINK_BAD: 內容格式不對'; end if;
  if v_title = '' then raise exception 'LINK_BAD: 公告要有標題'; end if;
  perform public.warmth_link__safe(v_title || ' ' || v_body);
  select * into w from public.warmth_group_news where id = p_id for update;
  if w.id is not null and w.room_id <> r.id then raise exception 'LINK_NOT_FOUND: 找不到這則公告'; end if;
  fresh := w.id is null;
  if fresh then
    perform public.warmth_link__hit(me, 'news', 30, interval '1 day', '今天發的公告已經到上限，明天再發');
    if (select count(*) from public.warmth_group_news where room_id = r.id) >= 500 then raise exception 'LINK_LIMIT: 公告太多了，先刪掉一些舊的'; end if;
    insert into public.warmth_group_news(id, room_id, author, title, body, top) values (p_id, r.id, me, v_title, v_body, coalesce((p_item ->> 'top')::boolean, false)) returning * into w;
    insert into public.warmth_group_news_seen(news, user_id) values (w.id, me);
    perform public.warmth_link__sys(r.id, me, public.warmth_link__name(me) || ' 發布了公告「' || v_title || '」', jsonb_build_object('news', w.id));
    if p_item -> 'loud' = 'true'::jsonb then
      perform public.warmth_link__hit(me, 'news_loud', 10, interval '1 day', '今天通知全部的次數已經到上限');
      perform public.warmth_link__push(array(select user_id from public.warmth_link_members where room_id = r.id and user_id <> me and not muted), 'group', r.name, '有新的群公告', '/link/social/group=' || r.id, 'news:' || w.id);
    end if;
  else
    update public.warmth_group_news set title = v_title, body = v_body, top = coalesce((p_item ->> 'top')::boolean, top), edited_at = case when (title, body) is distinct from (v_title, v_body) then now() else edited_at end where id = w.id returning * into w;
  end if;
  perform public.warmth_link__log(r.id, me, null, case when fresh then 'news' else 'news_edit' end, jsonb_build_object('title', v_title));
  perform public.warmth_link__notice_sync(r.id);
  return jsonb_build_object('id', w.id);
end $$;
create or replace function public.warmth_link_notice_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w public.warmth_group_news; r public.warmth_link_rooms;
begin
  select * into w from public.warmth_group_news where id = p_id;
  if w.id is null or not exists (select from public.warmth_link_members where room_id = w.room_id and user_id = me) then return jsonb_build_object('gone', true); end if;
  r := public.warmth_link__desk(w.room_id, me, 'announce');
  delete from public.warmth_group_news where id = w.id;
  perform public.warmth_link__log(r.id, me, null, 'news_drop', jsonb_build_object('title', w.title));
  perform public.warmth_link__notice_sync(r.id);
  return jsonb_build_object('gone', true);
end $$;
create or replace function public.warmth_link_notice_seen(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w public.warmth_group_news;
begin
  select * into w from public.warmth_group_news where id = p_id;
  if w.id is null or not exists (select from public.warmth_link_members where room_id = w.room_id and user_id = me) then return jsonb_build_object('ok', false); end if;
  insert into public.warmth_group_news_seen(news, user_id) values (w.id, me) on conflict do nothing;
  perform public.warmth_link__push_off(me, 'news:' || w.id);
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 加入：連結、申請、審核 ---------- */
create or replace function public.warmth_link_join_look(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_groups; r public.warmth_link_rooms; j public.warmth_group_joins;
begin
  perform public.warmth_link__hit(me, 'join_look', 60, interval '1 hour', '看太多次了，晚一點再試');
  select * into g from public.warmth_groups where code = upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  if g.room_id is null then raise exception 'LINK_NOT_FOUND: 這個群連結已經失效'; end if;
  select * into r from public.warmth_link_rooms where id = g.room_id;
  if exists (select from public.warmth_link_members where room_id = r.id and user_id = me) then return jsonb_build_object('state', 'in', 'room', r.id, 'name', r.name, 'avatar', r.avatar); end if;
  if g.enter = 'invite' then raise exception 'LINK_NOT_FOUND: 這個群連結已經失效'; end if;
  select * into j from public.warmth_group_joins where room_id = r.id and user_id = me order by at desc limit 1;
  return jsonb_strip_nulls(jsonb_build_object('name', r.name, 'avatar', r.avatar, 'about', nullif(g.about, ''), 'n', (select count(*) from public.warmth_link_members where room_id = r.id), 'questions', to_jsonb(g.questions),
    'state', case when j.state = 'wait' then 'wait' when public.warmth_link__minor(me) then 'protected' when exists (select from public.warmth_group_bans where room_id = r.id and user_id = me) then 'shut' else 'open' end,
    'friends', (select nullif(count(*), 0) from public.warmth_link_members m where m.room_id = r.id and public.warmth_link__is_friend(me, m.user_id)), 'at', case when j.state = 'wait' then j.at end));
end $$;
create or replace function public.warmth_link_join_apply(p_code text, p_note text default '', p_answers text[] default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_groups; r public.warmth_link_rooms; qa jsonb; v_note text := left(btrim(coalesce(p_note, '')), 200);
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into g from public.warmth_groups where code = upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')) and enter <> 'invite';
  if g.room_id is null then raise exception 'LINK_NOT_FOUND: 這個群連結已經失效'; end if;
  select * into r from public.warmth_link_rooms where id = g.room_id;
  if exists (select from public.warmth_link_members where room_id = r.id and user_id = me) then return jsonb_build_object('state', 'in', 'room', r.id); end if;
  if public.warmth_link__minor(me) then raise exception 'LINK_PROTECTED: 受保護的帳號只能由好友邀請入群'; end if;
  if exists (select from public.warmth_group_bans where room_id = r.id and user_id = me) then raise exception 'LINK_FORBIDDEN: 這個群目前不接受你的申請'; end if;
  if exists (select from public.warmth_group_joins where room_id = r.id and user_id = me and state = 'wait' and not invited) then return jsonb_build_object('state', 'wait'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('q', q, 'a', left(btrim(coalesce(p_answers[n::integer], '')), 200)) order by n), '[]'::jsonb) into qa from unnest(g.questions) with ordinality x(q, n);
  if exists (select from jsonb_array_elements(qa) x where x ->> 'a' = '') then raise exception 'LINK_BAD: 先回答管理者的問題'; end if;
  perform public.warmth_link__safe(v_note || ' ' || qa::text);
  perform public.warmth_link__hit(me, 'join_apply', 10, interval '1 day', '今天申請入群的次數已經到上限');
  if (select count(*) from public.warmth_group_joins where room_id = r.id and user_id = me and at > now() - interval '1 day') >= 3 then raise exception 'LINK_RATE: 剛申請過，明天再試'; end if;
  -- 好友已經替他邀請、還在等審核：現在本人自己申請了，換成本人的這一筆，之後就不看那位好友的關係
  insert into public.warmth_group_joins(room_id, user_id, note, answers) values (r.id, me, v_note, qa)
    on conflict (room_id, user_id) where state = 'wait' do update set inviter = null, invited = false, note = excluded.note, answers = excluded.answers, at = now();
  update public.warmth_link_rooms set rev = rev + 1 where id = r.id;
  perform public.warmth_link__push(public.warmth_link__staff(r.id, 'members'), 'group', r.name, public.warmth_link__name(me) || ' 申請加入', '/link/social/group=' || r.id, 'join:' || r.id);
  return jsonb_build_object('state', 'wait');
end $$;
create or replace function public.warmth_link_join_cancel(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid;
begin
  select room_id into rid from public.warmth_groups where code = upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  update public.warmth_group_joins set state = 'off', done_at = now() where room_id = rid and user_id = me and state = 'wait';
  if found then update public.warmth_link_rooms set rev = rev + 1 where id = rid; end if;
  return jsonb_build_object('state', 'open');
end $$;
create or replace function public.warmth_link_joins(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t uuid;
begin
  perform public.warmth_link__member(p_room, me); t := public.warmth_link__top_id(p_room);
  perform public.warmth_link__need(t, me, 'members');
  return jsonb_build_object('items', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', j.id, 'who', public.warmth_link__pj(j.user_id), 'inviter', case when j.inviter is not null then jsonb_build_object('id', j.inviter, 'nickname', public.warmth_link__name(j.inviter)) end,
      'note', nullif(j.note, ''), 'answers', nullif(j.answers, '[]'::jsonb), 'at', j.at, 'state', j.state, 'friend', nullif(public.warmth_link__is_friend(me, j.user_id), false),
      'done', case when j.done_by is not null then public.warmth_link__name(j.done_by) end, 'done_at', j.done_at)) order by j.state = 'wait' desc, coalesce(j.done_at, j.at) desc), '[]'::jsonb)
    from (select * from public.warmth_group_joins where room_id = t and state <> 'off' order by state = 'wait' desc, coalesce(done_at, at) desc limit 100) j));
end $$;
-- 回 state：yes、no；off＝被邀的人已不接受邀請人的邀請，沒有加入
create or replace function public.warmth_link_join_answer(p_id uuid, p_ok boolean, p_ban boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); j public.warmth_group_joins; r public.warmth_link_rooms; who text;
begin
  select * into j from public.warmth_group_joins where id = p_id;
  if j.id is null or not exists (select from public.warmth_link_members where room_id = j.room_id and user_id = me) then raise exception 'LINK_NOT_FOUND: 找不到這個申請'; end if;
  r := public.warmth_link__desk(j.room_id, me, 'members');
  select * into j from public.warmth_group_joins where id = p_id for update;
  if j.state <> 'wait' then return jsonb_build_object('state', j.state); end if;
  who := public.warmth_link__name(j.user_id);
  -- 是好友邀的（本人沒有按過同意）：等審核的時候已經刪掉、封鎖邀請的人，或不收他的邀請了，就不能再拉進來
  if p_ok and j.invited and not exists (select from public.warmth_link_members where room_id = r.id and user_id = j.user_id)
    and (j.inviter is null or public.warmth_link__is_blocked(j.inviter, j.user_id) or not exists (select from public.warmth_link_friends where user_id = j.user_id and friend_id = j.inviter and invites_on)) then
    update public.warmth_group_joins set state = 'off', done_by = me, done_at = now() where id = j.id;
    update public.warmth_link_rooms set rev = rev + 1 where id = r.id;
    return jsonb_build_object('state', 'off');
  end if;
  if p_ok then
    if exists (select from public.warmth_group_bans where room_id = r.id and user_id = j.user_id) then raise exception 'LINK_FORBIDDEN: % 在黑名單裡，先解除再同意', who; end if;
    if not exists (select from public.warmth_link_members where room_id = r.id and user_id = j.user_id) then
      perform public.warmth_link__let_in(r.id, array[j.user_id], case when j.inviter is null then j.user_id else j.inviter end, case when j.inviter is null then who || ' 加入了群聊' else public.warmth_link__name(j.inviter) || ' 邀請 ' || who || ' 加入群聊' end); end if;
    update public.warmth_group_joins set state = 'yes', done_by = me, done_at = now() where id = j.id;
    perform public.warmth_link__push(array[j.user_id], 'group', r.name, '你已經加入這個群', '/link/room/' || r.id, 'joined:' || r.id);
  else
    update public.warmth_group_joins set state = 'no', done_by = me, done_at = now() where id = j.id;
    if p_ban then insert into public.warmth_group_bans(room_id, user_id, by_id) values (r.id, j.user_id, me) on conflict do nothing; end if;
  end if;
  perform public.warmth_link__log(r.id, me, j.user_id, case when p_ok then 'join_yes' else 'join_no' end, jsonb_build_object('ban', case when p_ban and not p_ok then true end));
  update public.warmth_link_rooms set rev = rev + 1 where id = r.id;
  perform public.warmth_link__wake(array[j.user_id], 'list');
  return jsonb_build_object('state', case when p_ok then 'yes' else 'no' end);
end $$;

/* ---------- 禁言、黑名單、收回、置頂、紀錄 ---------- */
-- p_minutes：0＝解除；null＝直到解除
create or replace function public.warmth_link_mute(p_room uuid, p_user uuid, p_minutes integer default null, p_why text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__desk(p_room, me, 'members'); v text := public.warmth_link__line(p_why, 60);
begin
  if p_user = me then raise exception 'LINK_BAD: 不能禁言自己'; end if;
  if p_minutes = 0 then
    delete from public.warmth_group_mutes where room_id = r.id and user_id = p_user;
    if found then perform public.warmth_link__log(r.id, me, p_user, 'unmute'); end if;
  else
    if p_minutes < 0 or p_minutes > 525600 then raise exception 'LINK_BAD: 禁言最長一年'; end if;
    if not exists (select from public.warmth_link_members where room_id = r.id and user_id = p_user) then raise exception 'LINK_NOT_FOUND: 這個人不在群裡'; end if;
    perform public.warmth_link__above(r.id, me, p_user, '不能禁言其他管理者');
    insert into public.warmth_group_mutes(room_id, user_id, until_at, why, by_id) values (r.id, p_user, now() + make_interval(mins => p_minutes), v, me)
      on conflict (room_id, user_id) do update set until_at = excluded.until_at, why = excluded.why, by_id = me, auto = false, at = now();
    delete from public.warmth_group_voice x using public.warmth_link_rooms c where c.parent = r.id and x.room_id = c.id and x.user_id = p_user;   -- 正在語音頻道裡的也請出去
    perform public.warmth_link__log(r.id, me, p_user, 'mute', jsonb_build_object('minutes', p_minutes, 'why', nullif(v, '')));
  end if;
  perform public.warmth_link__bump(r.id);
  return jsonb_build_object('hush', public.warmth_link__hush(r.id, p_user));
end $$;
create or replace function public.warmth_link_bans(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t uuid;
begin
  perform public.warmth_link__member(p_room, me); t := public.warmth_link__top_id(p_room);
  perform public.warmth_link__need(t, me, 'members');
  return jsonb_build_object('bans', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('who', public.warmth_link__pj(b.user_id), 'name', case when b.by_id is not null then public.warmth_link__name(b.by_id) end, 'at', b.at)) order by b.at desc), '[]'::jsonb) from public.warmth_group_bans b where b.room_id = t),
    'mutes', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('who', public.warmth_link__pj(x.user_id), 'until', x.until_at, 'why', nullif(x.why, ''), 'auto', nullif(x.auto, false), 'name', case when x.by_id is not null then public.warmth_link__name(x.by_id) end, 'at', x.at)) order by x.at desc), '[]'::jsonb)
      from public.warmth_group_mutes x where x.room_id = t and (x.until_at is null or x.until_at > now())));
end $$;
create or replace function public.warmth_link_ban_off(p_room uuid, p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__desk(p_room, me, 'members');
begin
  delete from public.warmth_group_bans where room_id = r.id and user_id = p_user;
  if found then perform public.warmth_link__log(r.id, me, p_user, 'ban_off'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- 收回別人的一則訊息。只有同一個群裡比自己低的人的；紅包、轉帳不能收回
create or replace function public.warmth_link_wipe(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages; r public.warmth_link_rooms; t uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  m := public.warmth_link__visible(p_id, me);
  r := public.warmth_link__top(m.room_id);
  perform 1 from public.warmth_link_rooms where id = r.id for update;
  if r.kind <> 'group' then raise exception 'LINK_BAD: 私聊只能撤回自己的訊息'; end if;
  t := coalesce(r.parent, r.id);
  perform public.warmth_link__need(r.id, me, 'clean');
  m := public.warmth_link__visible(p_id, me);
  if m.kind in ('system', 'redpacket', 'transfer') then raise exception 'LINK_BAD: 這種訊息不能收回'; end if;
  if m.sender_id is not null and m.sender_id <> me then perform public.warmth_link__above(t, me, m.sender_id, '不能收回其他管理者的訊息'); end if;
  perform public.warmth_link__hit(me, 'wipe', 200, interval '10 minutes', '收得太快了，等一下再試');
  perform public.warmth_link__take_back(m, me, public.warmth_link__name(me) || ' 收回了 ' || public.warmth_link__name(m.sender_id) || ' 的一則訊息');
  perform public.warmth_link__log(t, me, m.sender_id, 'wipe', jsonb_build_object('kind', m.kind, 'chan', case when r.parent is not null then r.name end));
  return jsonb_build_object('recalled', true);
end $$;
create or replace function public.warmth_link_group_pin(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages := public.warmth_link__visible(p_id, me); r public.warmth_link_rooms;
begin
  select * into r from public.warmth_link_rooms where id = m.room_id for update;
  if r.kind <> 'group' then raise exception 'LINK_BAD: 這是給群聊用的'; end if;
  perform public.warmth_link__need(r.id, me, 'pin');
  update public.warmth_link_rooms set pin = case when pin = m.id then null else m.id end, rev = rev + 1 where id = r.id returning * into r;
  return jsonb_build_object('pin', r.pin);
end $$;
create or replace function public.warmth_link_group_log(p_room uuid, p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t uuid;
begin
  perform public.warmth_link__member(p_room, me); t := public.warmth_link__top_id(p_room);
  if public.warmth_link__level(t, me) < 1 then raise exception 'LINK_FORBIDDEN: 只有管理者看得到管理紀錄'; end if;
  return (select jsonb_build_object('more', count(*) > 40, 'items', coalesce(jsonb_agg(x.j order by x.id desc) filter (where x.k <= 40), '[]'::jsonb)) from (
    select l.id, row_number() over (order by l.id desc) k, jsonb_strip_nulls(jsonb_build_object('id', l.id, 'what', l.what, 'info', l.info, 'at', l.at, 'actor', case when l.actor is not null then jsonb_build_object('id', l.actor, 'name', public.warmth_link__name(l.actor)) end,
        'target', case when l.target is not null then jsonb_build_object('id', l.target, 'name', public.warmth_link__name(l.target)) end)) j
      from public.warmth_group_log l where l.room_id = t and (p_before is null or l.id < p_before) order by l.id desc limit 41) x);
end $$;

/* ---------- 論壇頻道 ---------- */
create or replace function public.warmth_link__topic_json(p public.warmth_group_topics, p_me uuid, p_full boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', p.id, 'room', p.room_id, 'author', p.author, 'name', public.warmth_link__name(p.author), 'title', p.title, 'body', case when p_full then p.body else left(regexp_replace(p.body, '\s+', ' ', 'g'), 90) end, 'tag', nullif(p.tag, ''),
    'photos', case when p.photos <> '{}' then to_jsonb(p.photos) end, 'top', nullif(p.top, false), 'done', nullif(p.done, false), 'shut', nullif(p.shut, false), 'n', p.n, 'at', p.at, 'edited', p.edited_at, 'last_at', p.last_at,
    'last_by', p.last_by, 'last_name', case when p.last_by is not null then public.warmth_link__name(p.last_by) end,
    'new', nullif(p.last_by is distinct from p_me and not exists (select from public.warmth_group_topic_seen s where s.topic = p.id and s.user_id = p_me and s.at >= p.last_at), false)))
$$;
-- 這個主題在哪個頻道、我看不看得到。看不到一律回「找不到」
create or replace function public.warmth_link__topic(p_id uuid, p_me uuid) returns public.warmth_group_topics
language plpgsql stable security definer set search_path = '' as $$
declare p public.warmth_group_topics;
begin
  select * into p from public.warmth_group_topics where id = p_id;
  if p.id is null or not exists (select from public.warmth_link_members where room_id = p.room_id and user_id = p_me)
    or exists (select from public.warmth_link_blocks where user_id = p_me and blocked_id = p.author) then raise exception 'LINK_NOT_FOUND: 這個主題已經不在了'; end if;
  return p;
end $$;
create or replace function public.warmth_link_forum(p_room uuid, p_before timestamptz default null, p_tag text default '', p_query text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; q text := lower(btrim(coalesce(p_query, '')));
begin
  perform public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room;
  if r.chan is distinct from 'forum' then raise exception 'LINK_BAD: 這裡不是論壇'; end if;
  if char_length(q) > 40 then raise exception 'LINK_BAD: 搜尋的字太長了'; end if;
  return (select jsonb_build_object('tags', to_jsonb(r.tags), 'more', count(*) > 30, 'items', coalesce(jsonb_agg(x.j order by x.pin desc, x.last_at desc) filter (where x.k <= 30 or x.pin), '[]'::jsonb)) from (
    select p.last_at, p.top and p_before is null pin, row_number() over (order by p.top and p_before is null, p.last_at desc) k, public.warmth_link__topic_json(p, me, false) j
      from public.warmth_group_topics p where p.room_id = p_room and (p_before is null or (p.last_at < p_before and not p.top)) and (coalesce(p_tag, '') = '' or p.tag = p_tag)
        and (q = '' or strpos(lower(p.title || ' ' || p.body), q) > 0) and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = p.author)
     order by p.top desc, p.last_at desc limit 31 + case when p_before is null then (select count(*) from public.warmth_group_topics t where t.room_id = p_room and t.top) else 0 end) x);
end $$;
create or replace function public.warmth_link_forum_get(p_id uuid, p_after timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p public.warmth_group_topics := public.warmth_link__topic(p_id, me); t uuid := public.warmth_link__top_id(p.room_id); have text[] := public.warmth_link__rights(p.room_id, me); out jsonb;
begin
  insert into public.warmth_group_topic_seen(topic, user_id, at) values (p.id, me, clock_timestamp()) on conflict (topic, user_id) do update set at = excluded.at;
  select jsonb_build_object('more', count(*) > 50, 'items', coalesce(jsonb_agg(x.j order by x.at) filter (where x.k <= 50), '[]'::jsonb)) into out from (
    select y.at, row_number() over (order by y.at) k, jsonb_strip_nulls(jsonb_build_object('id', y.id, 'author', y.author, 'name', public.warmth_link__name(y.author), 'body', y.body, 'photos', case when y.photos <> '{}' then to_jsonb(y.photos) end, 'to', y.to_id, 'at', y.at, 'edited', y.edited_at)) j
      from public.warmth_group_replies y where y.topic = p.id and (p_after is null or y.at > p_after) and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = y.author) order by y.at limit 51) x;
  return jsonb_build_object('topic', public.warmth_link__topic_json(p, me, true), 'replies', out, 'talk', 'talk' = any (have) and (not p.shut or have && array['clean']), 'clean', 'clean' = any (have), 'pin', 'pin' = any (have), 'media', 'media' = any (have));
end $$;
-- 論壇的字也要經過管家：踩到規則就直接說，不存
create or replace function public.warmth_link__forum_check(p_room uuid, p_me uuid, p_body text, p_photos uuid[]) returns void
language plpgsql stable security definer set search_path = '' as $$
declare t uuid := public.warmth_link__top_id(p_room); b jsonb; rule text;
begin
  perform public.warmth_link__need(p_room, p_me, 'talk');
  if coalesce(cardinality(p_photos), 0) > 0 then perform public.warmth_link__need(p_room, p_me, 'media'); end if;
  perform public.warmth_link__safe(p_body);
  select bot into b from public.warmth_groups where room_id = t and bot -> 'on' = 'true'::jsonb;
  if b is null or public.warmth_link__level(t, p_me) > 0 then return; end if;
  rule := public.warmth_link__bot_catch(b, public.warmth_link__fresh(t, p_me, b), p_body);
  if rule is not null then raise exception 'LINK_FORBIDDEN: %', case rule when 'word' then '這段話有這個群不能用的字' else '現在不能在這個群傳這個連結' end; end if;
end $$;
create or replace function public.warmth_link_forum_save(p_room uuid, p_id uuid, p_item jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; p public.warmth_group_topics; v_title text := public.warmth_link__line(p_item ->> 'title', 80); v_body text := left(btrim(regexp_replace(coalesce(p_item ->> 'body', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 8000); v_tag text := public.warmth_link__line(p_item ->> 'tag', 8); pics uuid[]; fresh boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  perform public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room;
  if r.chan is distinct from 'forum' then raise exception 'LINK_BAD: 這裡不是論壇'; end if;
  if p_id is null then raise exception 'LINK_BAD: 內容格式不對'; end if;
  if v_title = '' then raise exception 'LINK_BAD: 主題要有標題'; end if;
  begin pics := array(select x::uuid from jsonb_array_elements_text(case when jsonb_typeof(p_item -> 'photos') = 'array' then p_item -> 'photos' else '[]'::jsonb end) x limit 6); exception when others then raise exception 'LINK_BAD: 圖片的編號不對'; end;
  perform public.warmth_link__forum_check(p_room, me, v_title || ' ' || v_body, pics);
  if v_tag <> '' and not v_tag = any (r.tags) then v_tag := ''; end if;
  select * into p from public.warmth_group_topics where id = p_id for update;
  fresh := p.id is null;
  if not fresh and (p.room_id <> p_room or p.author is distinct from me) then raise exception 'LINK_FORBIDDEN: 只能改自己寫的主題'; end if;
  pics := public.warmth_link__media_use(me, 'topic:' || p_id, pics);
  if fresh then
    perform public.warmth_link__hit(me, 'forum_topic', 40, interval '1 day', '今天發的主題已經到上限，明天再發');   -- topic 是書籤的分類
    if (select count(*) from public.warmth_group_topics where room_id = p_room) >= 5000 then raise exception 'LINK_LIMIT: 這個論壇放滿了，請管理者清掉一些舊的'; end if;
    insert into public.warmth_group_topics(id, room_id, author, title, body, tag, photos, last_by) values (p_id, p_room, me, v_title, v_body, v_tag, pics, me) returning * into p;
  else update public.warmth_group_topics set title = v_title, body = v_body, tag = v_tag, photos = pics, edited_at = now() where id = p_id returning * into p; end if;
  insert into public.warmth_group_topic_seen(topic, user_id, at) values (p.id, me, clock_timestamp()) on conflict (topic, user_id) do update set at = excluded.at;
  perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p_room), 'forum');
  return public.warmth_link__topic_json(p, me, true);
end $$;
-- 釘選、已解決、不再收回覆。已解決本人也能按；其他要管理者
create or replace function public.warmth_link_forum_set(p_id uuid, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p public.warmth_group_topics := public.warmth_link__topic(p_id, me);
begin
  if p_patch ? 'top' then perform public.warmth_link__need(p.room_id, me, 'pin'); end if;
  if p_patch ? 'shut' or (p_patch ? 'done' and p.author is distinct from me) then perform public.warmth_link__need(p.room_id, me, 'clean'); end if;
  perform public.warmth_link__hit(me, 'topic_set', 60, interval '10 minutes', '改得太快了，等一下再試');
  update public.warmth_group_topics set top = coalesce((p_patch ->> 'top')::boolean, top), done = coalesce((p_patch ->> 'done')::boolean, done), shut = coalesce((p_patch ->> 'shut')::boolean, shut) where id = p.id returning * into p;
  if p_patch ?| array['top', 'shut'] then perform public.warmth_link__log(public.warmth_link__top_id(p.room_id), me, null, 'topic', jsonb_build_object('title', p.title, 'top', p_patch -> 'top', 'shut', p_patch -> 'shut')); end if;
  perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p.room_id), 'forum');
  return public.warmth_link__topic_json(p, me, true);
end $$;
create or replace function public.warmth_link_forum_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p public.warmth_group_topics; t uuid;
begin
  begin p := public.warmth_link__topic(p_id, me); exception when others then return jsonb_build_object('gone', true); end;
  t := public.warmth_link__top_id(p.room_id);
  if p.author is distinct from me then
    perform public.warmth_link__need(p.room_id, me, 'clean');
    if p.author is not null then perform public.warmth_link__above(t, me, p.author, '不能刪其他管理者的主題'); end if;
    perform public.warmth_link__log(t, me, p.author, 'topic_drop', jsonb_build_object('title', p.title));
  end if;
  delete from public.warmth_group_topics where id = p.id;
  perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p.room_id), 'forum');
  return jsonb_build_object('gone', true);
end $$;
create or replace function public.warmth_link_forum_say(p_topic uuid, p_id uuid, p_body text, p_photos uuid[] default '{}', p_to uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p public.warmth_group_topics; y public.warmth_group_replies; v text := left(btrim(regexp_replace(coalesce(p_body, ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 4000); pics uuid[] := coalesce(p_photos[1:6], '{}'); ids uuid[]; r public.warmth_link_rooms;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  p := public.warmth_link__topic(p_topic, me);
  select * into p from public.warmth_group_topics where id = p.id for update;
  if p.id is null then raise exception 'LINK_NOT_FOUND: 這個主題已經不在了'; end if;
  if p_id is null then raise exception 'LINK_BAD: 內容格式不對'; end if;
  if v = '' and pics = '{}' then raise exception 'LINK_BAD: 還沒寫內容'; end if;
  select * into y from public.warmth_group_replies where id = p_id;
  if y.id is not null and (y.topic <> p.id or y.author is distinct from me) then raise exception 'LINK_FORBIDDEN: 只能改自己寫的回覆'; end if;
  if y.id is null and p.shut and not public.warmth_link__may(p.room_id, me, 'clean') then raise exception 'LINK_FORBIDDEN: 這個主題不再收新的回覆'; end if;
  perform public.warmth_link__forum_check(p.room_id, me, v, pics);
  pics := public.warmth_link__media_use(me, 'reply:' || p_id, pics);
  if y.id is null then
    perform public.warmth_link__hit(me, 'topic_say', 30, interval '1 minute', '回得太快了，等一下再試');
    if p.n >= 5000 then raise exception 'LINK_LIMIT: 這個主題的回覆滿了，另開一個吧'; end if;
    insert into public.warmth_group_replies(id, topic, author, body, photos, to_id) values (p_id, p.id, me, v, pics, (select id from public.warmth_group_replies where id = p_to and topic = p.id)) returning * into y;
    update public.warmth_group_topics set n = n + 1, last_by = me, last_at = y.at where id = p.id;
    -- 只通知寫主題的人和被回覆的人
    select * into r from public.warmth_link_rooms where id = p.room_id;
    select array_agg(m.user_id) into ids from public.warmth_link_members m where m.room_id = p.room_id and not m.muted and m.user_id <> me and m.user_id in (p.author, (select author from public.warmth_group_replies where id = y.to_id))
      and not exists (select from public.warmth_link_blocks b where b.user_id = m.user_id and b.blocked_id = me);
    if ids is not null then perform public.warmth_link__push(ids, 'group', (select name from public.warmth_link_rooms where id = r.parent), public.warmth_link__name(me) || ' 回覆了你的主題', '/link/social/group=' || p.room_id, 'topic:' || p.id); end if;
  else update public.warmth_group_replies set body = v, photos = pics, edited_at = now() where id = y.id returning * into y; end if;
  insert into public.warmth_group_topic_seen(topic, user_id, at) values (p.id, me, clock_timestamp()) on conflict (topic, user_id) do update set at = excluded.at;
  perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p.room_id), 'forum');
  return jsonb_build_object('id', y.id, 'at', y.at);
end $$;
create or replace function public.warmth_link_forum_unsay(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); y public.warmth_group_replies; p public.warmth_group_topics; t uuid;
begin
  select * into y from public.warmth_group_replies where id = p_id;
  if y.id is null then return jsonb_build_object('gone', true); end if;
  begin p := public.warmth_link__topic(y.topic, me); exception when others then return jsonb_build_object('gone', true); end;
  t := public.warmth_link__top_id(p.room_id);
  if y.author is distinct from me then
    perform public.warmth_link__need(p.room_id, me, 'clean');
    if y.author is not null then perform public.warmth_link__above(t, me, y.author, '不能刪其他管理者的回覆'); end if;
    perform public.warmth_link__log(t, me, y.author, 'reply_drop', jsonb_build_object('title', p.title));
  end if;
  select * into p from public.warmth_group_topics where id = p.id for update;
  delete from public.warmth_group_replies where id = y.id;
  if found then update public.warmth_group_topics set n = greatest(0, n - 1) where id = p.id; end if;
  perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p.room_id), 'forum');
  return jsonb_build_object('gone', true);
end $$;

/* ---------- 語音頻道 ---------- */
-- 跟 os/shared/voice.mjs 的 VoiceChannel 說同一套話（enter／sync／signal／leave）。這裡只交換連線信號，聲音是成員之間直接傳的。
-- 互相封鎖的兩個人在同一個頻道裡也不會連在一起
create or replace function public.warmth_link_room_voice(p_room uuid, p_action text, p_session uuid, p_after bigint default 0, p_to uuid default null, p_body jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; mine public.warmth_group_voice; other public.warmth_group_voice; t timestamptz; peers_ jsonb; mail jsonb; moved boolean := false; n integer;
begin
  if p_action is null or p_action not in ('enter', 'leave', 'sync', 'signal') or p_session is null or p_after is null or p_after < 0 then raise exception 'LINK_BAD: 語音操作格式有誤'; end if;
  select * into r from public.warmth_link_rooms where id = p_room for update;
  if p_action = 'leave' then
    delete from public.warmth_group_voice where room_id = p_room and user_id = me and sid = p_session;
    if found then perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p_room), 'room_voice'); end if;
    return jsonb_build_object('left', true);
  end if;
  perform public.warmth_link__member(p_room, me);
  if r.chan is distinct from 'voice' then raise exception 'LINK_BAD: 這裡不是語音頻道'; end if;
  if public.warmth_link__minor(me) then raise exception 'LINK_CALL_PROTECTED: 帳號保護已限制即時通話'; end if;
  perform public.warmth_link__need(p_room, me, 'talk');
  t := clock_timestamp();
  delete from public.warmth_group_voice where room_id = p_room and until_at <= t; get diagnostics n = row_count; moved := n > 0;
  delete from public.warmth_group_signals where room_id = p_room and at < t - interval '45 seconds';
  select * into mine from public.warmth_group_voice where room_id = p_room and user_id = me;
  if p_action = 'enter' and mine.sid is distinct from p_session then
    perform public.warmth_link__hit(me, 'room_voice_join', 24, interval '10 minutes', '進出得太頻繁，等一下再試');
    -- 順手清掉別的頻道早就斷線的人；有人正在更新就跳過，不等他
    delete from public.warmth_group_voice v using (select room_id, user_id from public.warmth_group_voice where until_at <= t order by until_at limit 64 for update skip locked) old where (v.room_id, v.user_id) = (old.room_id, old.user_id);
    delete from public.warmth_group_voice where user_id = me;   -- 一次只在一個語音頻道裡
    if (select count(*) from public.warmth_group_voice where room_id = p_room) >= 8 then raise exception 'LINK_LIMIT: 語音頻道最多 8 個人，現在滿了'; end if;
    insert into public.warmth_group_voice(room_id, user_id, sid, until_at) values (p_room, me, p_session, t + interval '35 seconds') returning * into mine;
    moved := true;
  else
    if mine.sid is distinct from p_session then raise exception 'LINK_GONE: 語音已經斷線，或在另一台裝置打開了'; end if;
    update public.warmth_group_voice set until_at = t + interval '35 seconds' where room_id = p_room and user_id = me;
  end if;
  if moved then perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p_room), 'room_voice'); end if;
  if p_action = 'signal' then
    if p_session = p_to or jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text) > 32768 or (p_body - array['type', 'sdp']) <> '{}' or coalesce(p_body ->> 'type', '') not in ('offer', 'answer')
      or jsonb_typeof(p_body -> 'sdp') is distinct from 'string' or left(p_body ->> 'sdp', 3) <> 'v=0' then raise exception 'LINK_BAD: 語音連線內容有誤'; end if;
    select * into other from public.warmth_group_voice where room_id = p_room and sid = p_to;
    if other.sid is null or public.warmth_link__is_blocked(me, other.user_id) then raise exception 'LINK_GONE: 對方已經離開語音'; end if;
    perform public.warmth_link__hit(me, 'room_voice_sdp', 60, interval '1 minute', '請稍後重新連線');
    insert into public.warmth_group_signals(room_id, sender, peer, msg) values (p_room, p_session, p_to, p_body);
    perform public.warmth_link__wake(array[other.user_id], 'table_voice');   -- 這個主題聊天室本來就不理，不會害對方重讀訊息
    return jsonb_build_object('sent', true);
  end if;
  perform public.warmth_link__hit(me, 'room_voice_sync', 120, interval '1 minute', '請稍後更新語音');
  delete from public.warmth_group_signals where room_id = p_room and peer = p_session and id <= p_after;
  select coalesce(jsonb_agg(jsonb_build_object('id', v.sid, 'name', p.nickname, 'user', v.user_id) order by v.sid), '[]'::jsonb) into peers_
    from public.warmth_group_voice v join public.warmth_link_profiles p on p.id = v.user_id where v.room_id = p_room and v.user_id <> me and not public.warmth_link__is_blocked(me, v.user_id);
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'from', q.sender, 'body', q.msg) order by q.id), '[]'::jsonb) into mail
    from (select s.* from public.warmth_group_signals s join public.warmth_group_voice v on v.room_id = s.room_id and v.sid = s.sender
      where s.room_id = p_room and s.peer = p_session and s.id > p_after and not public.warmth_link__is_blocked(me, v.user_id) order by s.id limit 16) q;
  return jsonb_build_object('id', p_session, 'peers', peers_, 'pending', mail, 'lease', 35);
end $$;

-- 通話中繼的短期憑證：跟 0125 的那一支一樣，多認得群組的語音頻道（p_kind＝'room'）。改那邊的規則時，這裡要一起改
create or replace function public.warmth_link_voice_route(
  p_kind text,p_room uuid,p_session uuid default null
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  at0 timestamptz;
  allowed boolean:=false;
begin
  if p_room is null or p_kind is null or p_kind not in('direct','air','table','room')
      or (p_kind='direct')<>(p_session is null) then
    raise exception 'LINK_ROUTE_INPUT: 請確認通話類型與連線編號';
  end if;
  if public.warmth_link__minor(who) then
    raise exception 'LINK_CALL_PROTECTED: 帳號保護已限制即時通話';
  end if;
  at0:=clock_timestamp();
  if p_kind='direct' then
    -- Only during initial call setup. The caller needs to make an offer
    -- first. Only the original invited friend may subsequently answer.
    select exists(
      select from public.warmth_friend_activities a
      join public.warmth_link_rooms r on r.id=a.room_id and r.kind='direct'
      join public.warmth_link_messages m on m.id=a.invite and m.room_id=r.id
      join public.warmth_link_friends f on f.user_id=a.host and f.friend_id=case when a.host=r.a_id then r.b_id else r.a_id end
      join public.warmth_link_friends b on b.user_id=f.friend_id and b.friend_id=a.host
      left join public.warmth_friend_calls c on c.id=a.id
      where a.id=p_room and a.kind in ('voicecall','videocall') and a.phase='lobby'
        and m.created_at+interval '2 minutes'>at0
        and f.created_at<=m.created_at and b.created_at<=m.created_at
        and not public.warmth_link__minor(a.host) and not public.warmth_link__minor(f.friend_id)
        and warmth_link_private.pair_visible(who,a.host,f.friend_id,f.created_at,b.created_at,a.room_id,a.invite,a.kind,a.id)
        and ((who=a.host and c.id is null) or
          (who=f.friend_id and c.offer is not null and c.answer is null and c.expires_at>at0))
    ) into allowed;
  elsif p_kind='table' then
    select exists(
      select from warmth_table_private.games g
      join warmth_table_private.voice v on v.game=g.id and v.pid=who
      where g.id=p_room and g.phase<>'finished' and v.sid=p_session and v.until_at>at0
        and warmth_table_private.ok_member(g.id,who,g.gm)
        and exists(select from warmth_table_private.voice p where p.game=g.id
          and p.pid<>who and p.until_at>at0 and not public.warmth_link__minor(p.pid)
          and warmth_table_private.ok_member(g.id,p.pid,g.gm))
    ) into allowed;
  elsif p_kind='room' then
    select exists(
      select from public.warmth_group_voice v join public.warmth_link_members m on m.room_id=v.room_id and m.user_id=who
      where v.room_id=p_room and v.user_id=who and v.sid=p_session and v.until_at>at0
        and public.warmth_link__may(p_room,who,'talk')
        and exists(select from public.warmth_group_voice p where p.room_id=v.room_id and p.user_id<>who and p.until_at>at0
          and not public.warmth_link__minor(p.user_id) and not public.warmth_link__is_blocked(who,p.user_id))
    ) into allowed;
  else
    select exists(
      select from warmth_air_private.shows s
      join warmth_air_private.line v on v.show_id=s.id and v.pid=who
      where s.id=p_room and v.sid=p_session and v.until_at>at0
        and warmth_air_private.phase(s)='live' and s.started+interval '3 hours'>at0
        and warmth_air_private.may_stream(s,who,v.speaks)
        and exists(select from warmth_air_private.line p where p.show_id=s.id
          and p.pid<>who and p.until_at>at0 and (v.speaks or p.speaks)
          and not public.warmth_link__is_blocked(who,p.pid)
          and warmth_air_private.may_stream(s,p.pid,p.speaks))
    ) into allowed;
  end if;
  if allowed is not true then raise exception 'LINK_ROUTE_DENIED: 通話已結束或授權已失效';end if;
  perform public.warmth_link__hit(who,'voice_route',12,interval '10 minutes','請稍後再連線');
  perform public.warmth_link__hit(who,'voice_route_day',120,interval '1 day','今日中繼連線已達上限');
  return jsonb_build_object('v',1,'ticket',gen_random_uuid(),'issued',floor(extract(epoch from clock_timestamp()))::bigint);
end $$;

/* ---------- 匯出我的資料、每天清理 ---------- */
create or replace function public.warmth_link__export_groups(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('name', r.name, 'joined_at', m.joined_at, 'nick', m.nick, 'owner', r.owner_id = p_me,
        'roles', (select coalesce(jsonb_agg(g.name), '[]'::jsonb) from public.warmth_group_people x join public.warmth_group_roles g on g.id = x.role_id where x.room_id = r.id and x.user_id = p_me)) order by m.joined_at), '[]'::jsonb)
      from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id where m.user_id = p_me and r.kind = 'group' and r.parent is null),
    'news', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'body', body, 'at', at) order by at), '[]'::jsonb) from public.warmth_group_news n where author = p_me
      and (edited_at is null or exists (select from public.warmth_link_members m where m.room_id = n.room_id and m.user_id = p_me))),   -- 離開之後可能被其他管理員改過
    'topics', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'body', body, 'tag', tag, 'photos', to_jsonb(photos), 'at', at) order by at), '[]'::jsonb) from public.warmth_group_topics where author = p_me),
    'replies', (select coalesce(jsonb_agg(jsonb_build_object('topic', case when p.author = p_me or p.edited_at is null or exists (select from public.warmth_link_members m where m.room_id = p.room_id and m.user_id = p_me) then p.title end, 'body', y.body, 'photos', to_jsonb(y.photos), 'at', y.at) order by y.at), '[]'::jsonb) from public.warmth_group_replies y join public.warmth_group_topics p on p.id = y.topic where y.author = p_me),
    'applications', (select coalesce(jsonb_agg(jsonb_build_object('group', case when exists (select from public.warmth_groups g where g.room_id = r.id and g.enter <> 'invite') or exists (select from public.warmth_link_members m where m.room_id = r.id and m.user_id = p_me) then r.name end, 'note', j.note, 'answers', j.answers, 'state', j.state, 'at', j.at) order by j.at), '[]'::jsonb) from public.warmth_group_joins j join public.warmth_link_rooms r on r.id = j.room_id where j.user_id = p_me and j.inviter is null))
$$;

create or replace function public.warmth_link__group_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_group_voice where until_at < now() - interval '5 minutes';
  delete from public.warmth_group_mutes where until_at < now() - interval '7 days';
  delete from public.warmth_group_joins where (state <> 'wait' and done_at < now() - interval '90 days') or at < now() - interval '180 days';
  delete from public.warmth_group_log where at < now() - interval '400 days';
  get diagnostics n = row_count;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-group-sweep', '53 19 * * *', 'select public.warmth_link__group_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_groups', 'warmth_group_roles', 'warmth_group_people', 'warmth_group_over', 'warmth_group_agreed', 'warmth_group_mutes', 'warmth_group_bans',
    'warmth_group_joins', 'warmth_group_news', 'warmth_group_news_seen', 'warmth_group_log', 'warmth_group_topics', 'warmth_group_replies',
    'warmth_group_topic_seen', 'warmth_group_voice', 'warmth_group_signals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__all_rights', 'warmth_link__role_rights', 'warmth_link__top_id', 'warmth_link__grant', 'warmth_link__role_ids', 'warmth_link__raw',
    'warmth_link__level', 'warmth_link__group', 'warmth_link__hush', 'warmth_link__rights', 'warmth_link__may', 'warmth_link__lead', 'warmth_link__need',
    'warmth_link__log', 'warmth_link__bump', 'warmth_link__staff', 'warmth_link__chan_sync', 'warmth_link__chan_follow', 'warmth_link__group_gone',
    'warmth_link__can_own', 'warmth_link__crown', 'warmth_link__heir', 'warmth_link__fix_owner', 'warmth_link__desk', 'warmth_link__above', 'warmth_link__let_in', 'warmth_link__take_back',
    'warmth_link__plain', 'warmth_link__bot_catch', 'warmth_link__fresh', 'warmth_link__bot_guard', 'warmth_link__speak', 'warmth_link__sent',
    'warmth_link__mark_gate', 'warmth_link__group_gate', 'warmth_link_rooms', 'warmth_link__group_json', 'warmth_link__spare', 'warmth_link_room', 'warmth_link_group_create', 'warmth_link_trio',
    'warmth_link_room_update', 'warmth_link_invite', 'warmth_link_remove', 'warmth_link_leave', 'warmth_link_owner_set', 'warmth_link_guest_remove',
    'warmth_link__roles_seed', 'warmth_link__role', 'warmth_link__pick_rights', 'warmth_link_role_save', 'warmth_link_role_drop',
    'warmth_link_role_give', 'warmth_link_role_view', 'warmth_link_chan_save', 'warmth_link_chan_drop', 'warmth_link_chan_sort',
    'warmth_link__group_code', 'warmth_link_group_get', 'warmth_link__clean_hosts', 'warmth_link_group_set', 'warmth_link_rules_ok',
    'warmth_link__notice_sync', 'warmth_link_notices', 'warmth_link_notice_save', 'warmth_link_notice_drop', 'warmth_link_notice_seen', 'warmth_link_join_look',
    'warmth_link_join_apply', 'warmth_link_join_cancel', 'warmth_link_joins', 'warmth_link_join_answer', 'warmth_link_mute', 'warmth_link_bans',
    'warmth_link_ban_off', 'warmth_link_wipe', 'warmth_link_group_pin', 'warmth_link_group_log', 'warmth_link__topic_json', 'warmth_link__topic',
    'warmth_link_forum', 'warmth_link_forum_get', 'warmth_link__forum_check', 'warmth_link_forum_save', 'warmth_link_forum_set', 'warmth_link_forum_drop',
    'warmth_link_forum_say', 'warmth_link_forum_unsay', 'warmth_link_room_voice', 'warmth_link__export_groups', 'warmth_link__group_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

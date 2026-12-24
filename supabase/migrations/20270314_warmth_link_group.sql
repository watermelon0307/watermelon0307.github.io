-- 群組管理：頻道、身分組與權限、禁言與發言規則、加入連結與審核、公告、管理記錄、群機器人。
--
-- 頻道是掛在群底下的聊天室（warmth_link_rooms.parent），有自己的訊息和已讀。誰在哪個頻道裡不用人維護：
-- 群成員、身分組或頻道的可見範圍一變，warmth_link__channel_sync 就把頻道的成員列對齊；所有讀取本來就看成員列，所以看不到的頻道從任何一支函式都讀不到。
-- 發言規則集中在 warmth_link__speak；禁言、全員禁言、公告頻道另外在 warmth_link_messages 上有一道觸發器，不經過 send 的舊功能（小遊戲邀請、AI 代答、改寫舊訊息）也繞不過去。
-- 群機器人只照規則說話，沒有 AI。它的話是 sender 空白的 system 訊息（meta.bot），舊版網頁會當成系統提示顯示。
-- 需要 20270311、20270312、20270313。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 資料表 ---------- */
alter table public.warmth_link_rooms add column if not exists parent uuid references public.warmth_link_rooms(id) on delete cascade;
create index if not exists warmth_link_rooms_parent on public.warmth_link_rooms (parent) where parent is not null;
alter table public.warmth_link_members add column if not exists hush_until timestamptz;   -- 禁言到什麼時候；只看主群那一列

create table if not exists public.warmth_link_group_rules (
  room_id uuid primary key references public.warmth_link_rooms(id) on delete cascade,
  intro text not null default '' check (char_length(intro) <= 300),
  rights text[] not null default '{talk,media,mini,invite,ai}',   -- 一般成員能做的
  quiet boolean not null default false,                            -- 全員禁言
  slow integer not null default 0 check (slow between 0 and 3600), -- 慢速模式：每個人隔幾秒才能再說一句
  flood boolean not null default true,                             -- 防洗版
  words text[] not null default '{}' check (cardinality(words) <= 100),
  review boolean not null default false,                           -- 加入要審核
  question text not null default '' check (char_length(question) <= 60),
  welcome text not null default '' check (char_length(welcome) <= 300)
);

create table if not exists public.warmth_link_roles (
  id uuid primary key,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 12),
  tone smallint not null default 0 check (tone between 0 and 7),
  pos integer not null,                                            -- 越小越高；群主永遠在最上面
  rights text[] not null default '{}',
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_link_roles_room on public.warmth_link_roles (room_id, pos);
create table if not exists public.warmth_link_role_members (
  role uuid not null references public.warmth_link_roles(id) on delete cascade,
  room_id uuid not null,
  user_id uuid not null,
  primary key (role, user_id),
  foreign key (room_id, user_id) references public.warmth_link_members(room_id, user_id) on delete cascade
);
create index if not exists warmth_link_role_members_user on public.warmth_link_role_members (room_id, user_id);

create table if not exists public.warmth_link_channels (
  room_id uuid primary key references public.warmth_link_rooms(id) on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'news')),
  about text not null default '' check (char_length(about) <= 60),
  cat text not null default '' check (char_length(cat) <= 16),     -- 分類只有一層，就是一個名字
  pos integer not null default 0,
  open boolean not null default true,                              -- 所有成員都看得到；false＝只有 channel_roles 裡的身分組
  past bigint                                                      -- 新加入的人看得到這則之後的訊息；null＝只看得到加入之後的
);
create table if not exists public.warmth_link_channel_roles (
  channel uuid not null references public.warmth_link_channels(room_id) on delete cascade,
  role uuid not null references public.warmth_link_roles(id) on delete cascade,
  primary key (channel, role)
);
create index if not exists warmth_link_channel_roles_role on public.warmth_link_channel_roles (role);

create table if not exists public.warmth_link_joins (
  code text primary key check (code ~ '^[2-9A-HJ-NP-Z]{10}$'),
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  by_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 16),
  uses integer check (uses between 1 and 100),                     -- null＝不限次數
  used integer not null default 0,
  expires_at timestamptz,                                          -- null＝一直有效
  at timestamptz not null default now()
);
create index if not exists warmth_link_joins_room on public.warmth_link_joins (room_id, at desc);
create table if not exists public.warmth_link_join_queue (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  by_id uuid references public.warmth_link_profiles(id) on delete set null,   -- 誰的連結、誰邀請的
  code text,
  answer text not null default '' check (char_length(answer) <= 200),
  state text not null default 'wait' check (state in ('wait', 'yes', 'no', 'back')),
  at timestamptz not null default now(),
  done_by uuid references public.warmth_link_profiles(id) on delete set null,
  done_at timestamptz
);
create unique index if not exists warmth_link_join_queue_wait on public.warmth_link_join_queue (room_id, user_id) where state = 'wait';
create index if not exists warmth_link_join_queue_user on public.warmth_link_join_queue (user_id, room_id, done_at desc);
create table if not exists public.warmth_link_bans (
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  by_id uuid references public.warmth_link_profiles(id) on delete set null,
  at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.warmth_link_news (
  id uuid primary key,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  by_id uuid references public.warmth_link_profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 40),
  body text not null default '' check (char_length(body) <= 2000),
  pin_at timestamptz,
  at timestamptz not null default clock_timestamp(),
  edited_at timestamptz,
  gone_at timestamptz                                              -- 刪掉之後 30 天內可以復原
);
create index if not exists warmth_link_news_room on public.warmth_link_news (room_id, at desc);
create table if not exists public.warmth_link_news_reads (
  news uuid not null references public.warmth_link_news(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  primary key (news, user_id)
);

create table if not exists public.warmth_link_bot_rules (
  id uuid primary key,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  kind text not null check (kind in ('reply', 'timer')),
  live boolean not null default true,
  say text not null check (char_length(say) between 1 and 500),
  words text[] not null default '{}' check (cardinality(words) <= 10),
  exact boolean not null default false,
  gap integer not null default 60 check (gap between 0 and 86400), -- 同一條規則隔幾秒才會再回
  days smallint[] not null default '{}',                           -- 0 是星期日；空的＝每天
  mins smallint not null default 0 check (mins between 0 and 1439),
  tz text not null default 'Asia/Taipei',
  channel uuid references public.warmth_link_rooms(id) on delete set null,
  next_at timestamptz,
  last_at timestamptz,
  by_id uuid references public.warmth_link_profiles(id) on delete set null,
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_link_bot_rules_room on public.warmth_link_bot_rules (room_id, kind);
create index if not exists warmth_link_bot_rules_due on public.warmth_link_bot_rules (next_at) where kind = 'timer' and live;

create table if not exists public.warmth_link_group_acts (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  by_id uuid references public.warmth_link_profiles(id) on delete set null,
  who_id uuid references public.warmth_link_profiles(id) on delete set null,
  act text not null check (act ~ '^[a-z_]{2,20}$'),
  data jsonb not null default '{}' check (octet_length(data::text) <= 2000),
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_link_group_acts_room on public.warmth_link_group_acts (room_id, id desc);

/* ---------- 權限與高低 ---------- */
-- 前五種一般成員平常就有，後面十種給管理用
create or replace function public.warmth_link__every_right() returns text[]
language sql immutable security definer set search_path = '' as $$
  select array['talk', 'media', 'mini', 'invite', 'ai', 'pin', 'notice', 'mute', 'kick', 'ban', 'review', 'channel', 'role', 'bot', 'edit']
$$;
create or replace function public.warmth_link__rights(p_root uuid, p_pid uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select case when exists (select from public.warmth_link_rooms where id = p_root and owner_id = p_pid) then public.warmth_link__every_right()
    else array(select unnest(coalesce((select g.rights from public.warmth_link_group_rules g where g.room_id = p_root), '{talk,media,mini,invite,ai}'))
      union select unnest(r.rights) from public.warmth_link_role_members m join public.warmth_link_roles r on r.id = m.role where m.room_id = p_root and m.user_id = p_pid) end
$$;
-- 數字越小地位越高：群主 0，再來是身分組的順序，沒有身分組的都一樣低。管理動作只能對數字比自己大的人做
create or replace function public.warmth_link__rank(p_root uuid, p_pid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when exists (select from public.warmth_link_rooms where id = p_root and owner_id = p_pid) then 0
    else coalesce((select min(r.pos) from public.warmth_link_role_members m join public.warmth_link_roles r on r.id = m.role where m.room_id = p_root and m.user_id = p_pid), 100000) end
$$;
create or replace function public.warmth_link__may(p_room uuid, p_me uuid, p_right text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select r.kind = 'direct' or p_right = any (public.warmth_link__rights(coalesce(r.parent, r.id), p_me))
    from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id where m.room_id = p_room and m.user_id = p_me), false)
$$;
create or replace function public.warmth_link__lead(p_room uuid, p_me uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select r.kind = 'direct' or 'edit' = any (public.warmth_link__rights(coalesce(r.parent, r.id), p_me)) from public.warmth_link_rooms r where r.id = p_room), false)
$$;
-- 有某種權限的所有人：通知審核的人用
create or replace function public.warmth_link__holders(p_root uuid, p_right text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select m.user_id from public.warmth_link_members m where m.room_id = p_root and p_right = any (public.warmth_link__rights(p_root, m.user_id)))
$$;

-- 會動到的一次鎖好，永遠照同一個順序：主群、頻道（照編號）、每個人的喚醒列（照編號）。
-- 送訊息也是先聊天室、再喚醒列，所以兩個人同時管理、或有人正在頻道裡說話，都不會互卡
create or replace function public.warmth_link__hold(p_root uuid, p_also uuid[] default '{}') returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform 1 from public.warmth_link_rooms where id = p_root for update;
  perform 1 from public.warmth_link_rooms where parent = p_root order by id for update;
  perform 1 from public.warmth_friend_pulse where pid in (select user_id from public.warmth_link_members where room_id = p_root) or pid = any (p_also) order by pid for update;
end $$;
-- 每一支管理函式的門：是成員、是群、有其中一種權限。p_lock＝要寫入；p_also＝除了現在的成員，還會動到的人
create or replace function public.warmth_link__group(p_room uuid, p_me uuid, p_rights text[] default null, p_lock boolean default true, p_also uuid[] default '{}') returns public.warmth_link_rooms
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; root uuid;
begin
  perform public.warmth_link__member(p_room, p_me);
  select coalesce(parent, id) into root from public.warmth_link_rooms where id = p_room;
  if p_lock then perform public.warmth_link__hold(root, p_also); end if;
  select * into r from public.warmth_link_rooms where id = root;
  if r.kind is distinct from 'group' then raise exception 'LINK_BAD: 私聊沒有這些設定'; end if;
  perform public.warmth_link__member(root, p_me);   -- 等鎖的時候可能已經被移出
  if p_rights is not null and not (p_rights && public.warmth_link__rights(root, p_me)) then raise exception 'LINK_FORBIDDEN: 你在這個群沒有這個權限，請群主幫忙'; end if;
  return r;
end $$;

-- 群的東西變了：版本加一，並叫醒每個成員（開著設定頁、聊天室的裝置會重新拿一次）
create or replace function public.warmth_link__group_wake(p_root uuid, p_also uuid[] default '{}') returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.warmth_link_rooms set rev = rev + 1 where id = p_root;
  perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p_root) || coalesce(p_also, '{}'), 'group');
end $$;

create or replace function public.warmth_link__act(p_root uuid, p_by uuid, p_act text, p_who uuid default null, p_data jsonb default '{}'::jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into public.warmth_link_group_acts(room_id, by_id, who_id, act, data) values (p_root, p_by, p_who, p_act, coalesce(p_data, '{}'::jsonb));
  delete from public.warmth_link_group_acts where room_id = p_root and id <= (select id from public.warmth_link_group_acts where room_id = p_root order by id desc offset 500 limit 1);
end $$;

-- 我看到的名字：備註、群暱稱、暱稱
create or replace function public.warmth_link__called(p_me uuid, p_root uuid, p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif((select remark from public.warmth_link_friends where user_id = p_me and friend_id = p), ''),
    nullif((select nick from public.warmth_link_members where room_id = p_root and user_id = p), ''), public.warmth_link__name(p))
$$;
create or replace function public.warmth_link__remain(p_until timestamptz) returns text
language sql stable security definer set search_path = '' as $$
  select case when s < 60 then '不到 1 分鐘' when s < 3600 then ceil(s / 60) || ' 分鐘' when s < 86400 then ceil(s / 3600) || ' 小時' else ceil(s / 86400) || ' 天' end
  from (select extract(epoch from p_until - clock_timestamp())::numeric s) x
$$;

/* ---------- 頻道的成員 ---------- */
create or replace function public.warmth_link__channel_sync(p_root uuid, p_who uuid default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_owner uuid;
begin
  if not exists (select from public.warmth_link_rooms where parent = p_root) then return; end if;
  perform 1 from public.warmth_link_rooms where parent = p_root order by id for update;   -- 正在頻道裡送出的那一則先寫完
  select owner_id into v_owner from public.warmth_link_rooms where id = p_root;
  with want as materialized (
    select r.id as ch, m.user_id, m.muted, r.last_id, coalesce(c.past, r.last_id) as seen_from
      from public.warmth_link_rooms r join public.warmth_link_channels c on c.room_id = r.id
      join public.warmth_link_members m on m.room_id = p_root and (p_who is null or m.user_id = p_who)
     where r.parent = p_root and (c.open or m.user_id = v_owner
        or exists (select from public.warmth_link_channel_roles x join public.warmth_link_role_members y on y.role = x.role and y.user_id = m.user_id where x.channel = r.id)
        or 'channel' = any (public.warmth_link__rights(p_root, m.user_id)))),
  gone as (
    delete from public.warmth_link_members d using public.warmth_link_rooms r
     where r.parent = p_root and d.room_id = r.id and (p_who is null or d.user_id = p_who) and not exists (select from want w where w.ch = d.room_id and w.user_id = d.user_id))
  insert into public.warmth_link_members(room_id, user_id, muted, last_read_id, cleared_before_id)
    select ch, user_id, muted, last_id, seen_from from want on conflict (room_id, user_id) do nothing;
end $$;
create or replace function public.warmth_link__channel_members() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid uuid := coalesce(new.room_id, old.room_id);
begin
  if exists (select from public.warmth_link_rooms where parent = rid) then perform public.warmth_link__channel_sync(rid, coalesce(new.user_id, old.user_id)); end if;
  return null;
end $$;
create or replace trigger warmth_link_channel_members after insert or delete on public.warmth_link_members for each row execute function public.warmth_link__channel_members();

-- 新的群：預設規則，加上一個現成的「管理員」身分組（不能再管理身分組，其他都可以）
create or replace function public.warmth_link__group_new() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.warmth_link_group_rules(room_id) values (new.id) on conflict do nothing;
  insert into public.warmth_link_roles(id, room_id, name, tone, pos, rights) values (gen_random_uuid(), new.id, '管理員', 0, 1, array_remove(public.warmth_link__every_right(), 'role'));
  return null;
end $$;
create or replace trigger warmth_link_group_new after insert on public.warmth_link_rooms for each row when (new.kind = 'group' and new.parent is null) execute function public.warmth_link__group_new();
with fresh as (insert into public.warmth_link_group_rules(room_id) select id from public.warmth_link_rooms where kind = 'group' and parent is null on conflict do nothing returning room_id)
  insert into public.warmth_link_roles(id, room_id, name, tone, pos, rights) select gen_random_uuid(), room_id, '管理員', 0, 1, array_remove(public.warmth_link__every_right(), 'role') from fresh;

-- 群主不在了誰接手：最早進群的人；同一批進來的（十秒內）看身分組高低。p_but＝還沒走、但是要走的那個人
create or replace function public.warmth_link__heir(p_root uuid, p_but uuid default null) returns uuid
language sql stable security definer set search_path = '' as $$
  with m as (select user_id, joined_at from public.warmth_link_members where room_id = p_root and user_id is distinct from p_but)
  select user_id from m where joined_at <= (select min(joined_at) from m) + interval '10 seconds' order by public.warmth_link__rank(p_root, user_id), joined_at, user_id limit 1
$$;
-- 換群主：頻道跟著換（別的函式認 owner_id），新群主身上的禁言解除，看得到的頻道重算
create or replace function public.warmth_link__owner_to(p_root uuid, p_pid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.warmth_link_rooms set owner_id = p_pid, rev = rev + 1 where id = p_root or parent = p_root;
  update public.warmth_link_members set hush_until = null where room_id = p_root and user_id = p_pid and hush_until is not null;
  perform public.warmth_link__channel_sync(p_root);
end $$;
create or replace function public.warmth_link__fix_owner(p_room uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; nx uuid;
begin
  select x.* into r from public.warmth_link_rooms x where x.id = (select coalesce(c.parent, c.id) from public.warmth_link_rooms c where c.id = p_room);
  if r.id is null or r.kind <> 'group' then return; end if;
  if r.owner_id is not null and exists (select from public.warmth_link_members where room_id = r.id and user_id = r.owner_id) then return; end if;
  perform 1 from public.warmth_link_rooms where id = r.id for update;
  nx := public.warmth_link__heir(r.id);
  if nx is null then delete from public.warmth_link_rooms where id = r.id; return; end if;
  perform public.warmth_link__owner_to(r.id, nx);
end $$;

/* ---------- 能不能說話 ---------- */
-- 現在不能說話的原因；可以說就是 null。mute 被禁言、quiet 全員禁言、news 公告頻道、talk 身分組不能發言
create or replace function public.warmth_link__gag(p_room uuid, p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_kind text; v_parent uuid; v_owner uuid; root uuid; h timestamptz; mine text[]; is_news boolean;
begin
  select kind, parent, owner_id into v_kind, v_parent, v_owner from public.warmth_link_rooms where id = p_room;
  if v_kind is distinct from 'group' or v_owner = p_me then return null; end if;
  root := coalesce(v_parent, p_room);
  mine := public.warmth_link__rights(root, p_me);
  is_news := v_parent is not null and exists (select from public.warmth_link_channels where room_id = p_room and kind = 'news');
  if is_news and not 'notice' = any (mine) then return '{"why":"news"}'::jsonb; end if;
  select hush_until into h from public.warmth_link_members where room_id = root and user_id = p_me;
  if h > clock_timestamp() then return jsonb_build_object('why', 'mute', 'until', h); end if;
  if is_news then return null; end if;
  if not 'mute' = any (mine) and exists (select from public.warmth_link_group_rules where room_id = root and quiet) then return '{"why":"quiet"}'::jsonb; end if;
  if not 'talk' = any (mine) then return '{"why":"talk"}'::jsonb; end if;
  return null;
end $$;
create or replace function public.warmth_link__gag_say(p_gag jsonb) returns text
language sql stable security definer set search_path = '' as $$
  select case p_gag ->> 'why' when 'mute' then '你被禁言了，還有 ' || public.warmth_link__remain((p_gag ->> 'until')::timestamptz) when 'quiet' then '現在是全員禁言，等管理員打開再說'
    when 'news' then '這個頻道只發公告，到別的頻道聊' else '你的身分組在這個群不能發言，請管理員幫忙' end
$$;
-- 比對用的樣子：全形變半形、小寫、拿掉空白和標點（含零寬字元）
create or replace function public.warmth_link__plain(p text) returns text
language sql immutable security definer set search_path = '' as $$
  select regexp_replace(normalize(lower(coalesce(p, '')), nfkc), '[[:space:][:punct:]\u200b-\u200f\u2060\ufeff、。「」『』【】《》〈〉…—～·・]+', '', 'g')
$$;
-- 找出句子裡第一個不能說的字詞。中文詞中間插空白、標點也算；英文和數字只比原樣，不然前後兩個字連起來會誤傷
create or replace function public.warmth_link__word(p_words text[], p_text text) returns text
language sql immutable security definer set search_path = '' as $$
  select w from unnest(p_words) w
   where strpos(normalize(lower(p_text), nfkc), normalize(lower(w), nfkc)) > 0
      or (w ~ '[^\x01-\x7f]' and public.warmth_link__plain(w) <> '' and strpos(public.warmth_link__plain(p_text), public.warmth_link__plain(w)) > 0)
   limit 1
$$;
create or replace function public.warmth_link__speak(p_room uuid, p_me uuid, p_kind text, p_body text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_kind text; v_parent uuid; root uuid; g public.warmth_link_group_rules; gag jsonb; mine text[]; t timestamptz; w text; bot boolean := p_kind = 'bot';
begin
  select kind, parent into v_kind, v_parent from public.warmth_link_rooms where id = p_room;
  if v_kind is distinct from 'group' then return; end if;
  root := coalesce(v_parent, p_room);
  gag := public.warmth_link__gag(p_room, p_me);
  if gag is not null then raise exception 'LINK_MUTED: %', public.warmth_link__gag_say(gag); end if;
  mine := public.warmth_link__rights(root, p_me);
  if p_kind in ('image', 'asset') and not 'media' = any (mine) then raise exception 'LINK_FORBIDDEN: 你的身分組在這個群不能傳圖片和檔案'; end if;
  if p_kind = 'mini' and not 'mini' = any (mine) then raise exception 'LINK_FORBIDDEN: 你的身分組在這個群不能用小程式'; end if;
  if bot and not 'ai' = any (mine) then raise exception 'LINK_FORBIDDEN: 你的身分組在這個群不能讓 AI 角色說話'; end if;
  select * into g from public.warmth_link_group_rules where room_id = root;
  if not 'mute' = any (mine) then
    if g.slow > 0 then
      select max(created_at) into t from public.warmth_link_messages where sender_id = p_me and room_id = p_room and kind <> 'system' and (kind = 'bot') = bot and created_at > clock_timestamp() - make_interval(secs => g.slow)
        and xmin <> pg_current_xact_id()::xid;   -- 同一次送出的兩個問題（direct_pair）算一次
      if t is not null then raise exception 'LINK_RATE: 慢速模式，再等 % 秒', greatest(1, ceil(extract(epoch from t + make_interval(secs => g.slow) - clock_timestamp())))::integer; end if;
    end if;
    if g.flood and not bot then
      if (select count(*) from public.warmth_link_messages where sender_id = p_me and room_id = p_room and kind <> 'system' and created_at > clock_timestamp() - interval '10 seconds') >= 20 then
        raise exception 'LINK_RATE: 說得太快了，停幾秒再傳'; end if;
      if p_kind = 'text' and (select count(*) from public.warmth_link_messages where sender_id = p_me and room_id = p_room and kind = 'text' and recalled_at is null
          and created_at > clock_timestamp() - interval '2 minutes' and body = btrim(p_body, E' \n\r\t')) >= 3 then raise exception 'LINK_RATE: 同一句話剛剛說過好幾次了，換一句吧'; end if;
    end if;
  end if;
  if cardinality(g.words) > 0 and coalesce(p_body, '') <> '' then
    w := public.warmth_link__word(g.words, p_body);
    if w is not null then raise exception 'LINK_FORBIDDEN: 這個群不能說「%」，改一下再傳', w; end if;
  end if;
end $$;
-- 最後一道門：不管從哪支函式來的
create or replace function public.warmth_link__say_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare gag jsonb := public.warmth_link__gag(new.room_id, new.sender_id); w text;
begin
  if gag is not null then raise exception 'LINK_MUTED: %', public.warmth_link__gag_say(gag); end if;
  -- 小程式分享、小遊戲邀請自己寫進訊息表，沒有走 send：整套發言規則在這裡補上
  if tg_op = 'INSERT' and new.kind = 'activity' then perform public.warmth_link__speak(new.room_id, new.sender_id, 'mini', new.body); end if;
  -- 自己做的表情就是一張圖：不能傳圖片的人也不能換個樣子傳，內建的表情不受影響
  if tg_op = 'INSERT' and new.kind = 'sticker' and new.meta ? 'img' and not public.warmth_link__may(new.room_id, new.sender_id, 'media') then raise exception 'LINK_FORBIDDEN: 你的身分組在這個群不能傳圖片，自己做的表情也算'; end if;
  if tg_op = 'UPDATE' then   -- 改寫舊訊息也要過禁用字詞
    select public.warmth_link__word(g.words, new.body) into w from public.warmth_link_rooms r join public.warmth_link_group_rules g on g.room_id = coalesce(r.parent, r.id) where r.id = new.room_id;
    if w is not null then raise exception 'LINK_FORBIDDEN: 這個群不能說「%」，改一下再存', w; end if;
  end if;
  return new;
end $$;
create or replace trigger warmth_link_gate before insert on public.warmth_link_messages for each row
  when (new.kind <> 'system' and new.sender_id is not null) execute function public.warmth_link__say_gate();
create or replace trigger warmth_link_gate_edit before update of body on public.warmth_link_messages for each row
  when (new.recalled_at is null and new.body is distinct from old.body and new.kind <> 'system' and new.sender_id is not null) execute function public.warmth_link__say_gate();
-- 帶 AI 角色進群也看身分組
create or replace function public.warmth_link__guest_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.warmth_link__may(new.room_id, new.owner_id, 'ai') then raise exception 'LINK_FORBIDDEN: 你的身分組在這個群不能帶 AI 角色進來'; end if;
  return new;
end $$;
create or replace trigger warmth_link_guest_gate before insert or update of key, name on public.warmth_link_guests for each row execute function public.warmth_link__guest_gate();
-- 小程式的寫入（20270315 的 __mini_room 會叫它）：身分組不能用小程式的人、正被禁言的人只能看
create or replace function public.warmth_link__mini_gate(p_root uuid, p_me uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare h timestamptz;
begin
  if not public.warmth_link__may(p_root, p_me, 'mini') then raise exception 'LINK_FORBIDDEN: 你的身分組在這個群不能用小程式，只能看'; end if;
  select hush_until into h from public.warmth_link_members where room_id = p_root and user_id = p_me;
  if h > clock_timestamp() then raise exception 'LINK_MUTED: 你被禁言了，還有 %', public.warmth_link__remain(h); end if;
end $$;

-- 機器人的定時公告要算沒讀，不然沒有人會看到；歡迎詞和自動回覆跟一般系統提示一樣不算
create or replace function public.warmth_link__unread(p_room uuid, p_me uuid, p_from bigint) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from (
    select 1 from public.warmth_link_messages m
     where m.room_id = p_room and m.id > p_from and (m.kind <> 'system' or m.meta ->> 'bot' = 'timer') and m.sender_id is distinct from p_me
       and not exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = m.sender_id)
     limit 100) x
$$;

/* ---------- 群機器人 ---------- */
create or replace function public.warmth_link__bot_say(p_room uuid, p_text text, p_how text, p_meta jsonb default '{}'::jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.warmth_link__post(p_room, null, 'system', left(p_text, 600), jsonb_build_object('bot', p_how) || coalesce(p_meta, '{}'::jsonb), null, '群機器人：' || left(p_text, 70));
end $$;
create or replace function public.warmth_link__bot_next(p_days smallint[], p_mins integer, p_tz text, p_after timestamptz) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select min(x.t) from (select ((p_after at time zone p_tz)::date + d + make_interval(mins => p_mins)) at time zone p_tz as t, extract(dow from (p_after at time zone p_tz)::date + d)::smallint as w from generate_series(0, 8) d) x
   where x.t > p_after and (cardinality(p_days) = 0 or x.w = any (p_days))
$$;
-- 到點了就說一次。錯過半天以上（沒有排程、也沒有人打開）就不補，直接排下一次
-- 等鎖最多 0.3 秒：群裡剛好有人在忙就算了，下一分鐘或下一個人打開時再說，絕不讓人的動作失敗
create or replace function public.warmth_link__bot_fire(p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = '' set lock_timeout = '300ms' as $$
declare b public.warmth_link_bot_rules; to_ uuid; ids uuid[]; root uuid; v_name text;
begin
  select room_id into root from public.warmth_link_bot_rules where id = p_id;
  select name into v_name from public.warmth_link_rooms where id = root for update;
  select * into b from public.warmth_link_bot_rules where id = p_id and kind = 'timer' and live and next_at <= clock_timestamp() for update;
  if b.id is null then return false; end if;
  update public.warmth_link_bot_rules set last_at = clock_timestamp(), next_at = public.warmth_link__bot_next(b.days, b.mins, b.tz, clock_timestamp()) where id = b.id;
  if b.next_at < clock_timestamp() - interval '12 hours' then return false; end if;
  to_ := coalesce(b.channel, b.room_id);
  perform public.warmth_link__bot_say(to_, b.say, 'timer');
  select array_agg(user_id) into ids from public.warmth_link_members where room_id = to_ and not muted;
  if ids is not null then perform public.warmth_link__push(ids, 'group', v_name, '群機器人發了定時公告', '/link/room/' || to_, 'bot:' || b.id); end if;
  return true;
end $$;
create or replace function public.warmth_link__bot_tick() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare i uuid; n integer := 0;
begin
  for i in select id from public.warmth_link_bot_rules where kind = 'timer' and live and next_at <= now() order by room_id, id limit 200 loop
    begin if public.warmth_link__bot_fire(i) then n := n + 1; end if; exception when others then null; end;   -- 一個群出錯不能害別的群沒有公告；下一分鐘再試
  end loop;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-group-bot', '* * * * *', 'select public.warmth_link__bot_tick()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;
-- 關鍵字自動回覆：有人說了一句，聊天室的「最後一則」更新之後才輪到機器人，順序才不會亂
create or replace function public.warmth_link__bot_hear() returns trigger
language plpgsql security definer set search_path = '' as $$
declare root uuid := coalesce(new.parent, new.id); s text; b public.warmth_link_bot_rules;
begin
  if not exists (select from public.warmth_link_bot_rules where room_id = root and kind = 'reply' and live)
    or exists (select from public.warmth_link_channels where room_id = new.id and kind = 'news') then return null; end if;
  select lower(btrim(body)) into s from public.warmth_link_messages where id = new.last_id and kind = 'text';
  if s is null then return null; end if;
  begin
    for b in select * from public.warmth_link_bot_rules where room_id = root and kind = 'reply' and live order by at, id loop
      if exists (select from unnest(b.words) w where case when b.exact then s = lower(w) else strpos(s, lower(w)) > 0 end) then
        update public.warmth_link_bot_rules set last_at = clock_timestamp() where id = b.id and (last_at is null or last_at <= clock_timestamp() - make_interval(secs => b.gap));
        if found then perform public.warmth_link__bot_say(new.id, replace(b.say, '{名字}', public.warmth_link__called(new.last_sender, root, new.last_sender)), 'reply', jsonb_build_object('to', new.last_id)); end if;
        exit;   -- 一句話最多回一次
      end if;
    end loop;
  exception when others then null;   -- 機器人出錯不能害人的訊息送不出去
  end;
  return null;
end $$;
create or replace trigger warmth_link_bot_hear after update of last_id on public.warmth_link_rooms for each row
  when (new.kind = 'group' and new.last_kind = 'text' and new.last_id > old.last_id and new.last_sender is not null) execute function public.warmth_link__bot_hear();

/* ---------- 聊天列表、聊天室資訊 ---------- */
create or replace function public.warmth_link__channels(p_root uuid, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'kind', c.kind, 'about', c.about, 'cat', c.cat, 'open', c.open, 'muted', m.muted, 'last', r.last_id, 'at', r.last_at,
      'unread', case when r.last_id > greatest(m.last_read_id, m.cleared_before_id) then public.warmth_link__unread(r.id, p_me, greatest(m.last_read_id, m.cleared_before_id)) else 0 end)
      order by c.pos, r.created_at, r.id), '[]'::jsonb)
    from public.warmth_link_rooms r join public.warmth_link_channels c on c.room_id = r.id join public.warmth_link_members m on m.room_id = r.id and m.user_id = p_me where r.parent = p_root
$$;
-- 主群自己（畫面上叫大廳）的那一格：沒讀、最後一則、免打擾
create or replace function public.warmth_link__lobby(p_root uuid, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'muted', m.muted, 'last', r.last_id, 'at', r.last_at,
      'unread', case when r.last_id > greatest(m.last_read_id, m.cleared_before_id) then public.warmth_link__unread(r.id, p_me, greatest(m.last_read_id, m.cleared_before_id)) else 0 end)
    from public.warmth_link_rooms r join public.warmth_link_members m on m.room_id = r.id and m.user_id = p_me where r.id = p_root
$$;
-- 頻道列上的數字：別的頻道有新訊息時只重拿這一小塊
create or replace function public.warmth_link_channels(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, null, false);
begin
  return jsonb_build_object('room', r.id, 'name', r.name, 'lobby', public.warmth_link__lobby(r.id, me), 'channels', public.warmth_link__channels(r.id, me));
end $$;

-- 我的聊天室：頻道另外放在 channels，沒讀的數字和最後一則併到群上
create or replace function public.warmth_link_rooms() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); out jsonb; sub jsonb; i uuid;
begin
  -- 定時公告到點了但排程沒有跑：誰先打開 App 就順手補上
  for i in select b.id from public.warmth_link_members m join public.warmth_link_bot_rules b on b.room_id = m.room_id and b.kind = 'timer' and b.live and b.next_at <= now() where m.user_id = me order by b.room_id, b.id limit 3 loop
    begin perform public.warmth_link__bot_fire(i); exception when others then null; end;
  end loop;
  begin perform public.warmth_link__flow_late(me); exception when others then null; end;   -- 聊天室的自動化也一樣（20270331）
  with mine as materialized (
    select r.id, r.parent, r.last_id, r.last_at, r.last_kind, r.last_text, r.last_sender, m.muted, m.pinned,
      case when r.last_id > greatest(m.last_read_id, m.cleared_before_id) then public.warmth_link__unread(r.id, me, greatest(m.last_read_id, m.cleared_before_id)) else 0 end as unread,
      r.last_id > 0 and r.last_id > m.cleared_before_id and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = r.last_sender) as shown
      from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id where m.user_id = me),
  newest as (select distinct on (coalesce(q.parent, q.id)) coalesce(q.parent, q.id) as top, q.* from mine q where q.shown order by coalesce(q.parent, q.id), q.last_id desc)
  select (select coalesce(jsonb_agg(x.j order by x.pinned desc, x.at desc), '[]'::jsonb) from (
      select q.pinned, t.at, jsonb_build_object('id', r.id, 'kind', r.kind, 'rev', r.rev, 'parent', null,
        'name', case when r.kind = 'group' then r.name else '' end,
        'avatar', case when r.kind = 'group' then r.avatar else null end,
        'n', (select count(*) from public.warmth_link_members mm where mm.room_id = r.id),
        'owner', coalesce(r.kind = 'group' and r.owner_id = me, false),
        'ai', exists (select from public.warmth_link_guests where room_id = r.id),
        'muted', q.muted, 'pinned', q.pinned, 'unread', least(t.unread, 100),
        'last', case when n.id is not null then jsonb_build_object('id', n.last_id, 'kind', n.last_kind, 'text', n.last_text, 'at', n.last_at, 'mine', coalesce(n.last_sender = me, false),
            'channel', case when n.parent is not null then n.id end,
            'by', case when r.kind = 'group' and n.last_kind <> 'system' and n.last_sender is not null and n.last_sender <> me
              then coalesce((select '#' || c.name || ' ' from public.warmth_link_rooms c where c.id = n.id and c.parent is not null), '') || public.warmth_link__called(me, r.id, n.last_sender) else '' end) end,
        'at', t.at,
        'peer', case when r.kind = 'direct' then (
            select public.warmth_link__pj(o.id) || jsonb_build_object(
                     'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = o.id), ''),
                     'friend', public.warmth_link__is_friend(me, o.id))
              from (select case when r.a_id = me then r.b_id else r.a_id end as id) o) end) as j
        from mine q join public.warmth_link_rooms r on r.id = q.id left join newest n on n.top = q.id
        cross join lateral (select greatest(q.last_at, max(c.last_at)) as at, q.unread + coalesce(sum(c.unread) filter (where q.muted or not c.muted), 0) as unread from mine c where c.parent = q.id) t
       where q.parent is null) x),
    (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'parent', q.parent, 'name', r.name, 'kind', c.kind, 'cat', c.cat, 'unread', q.unread, 'muted', q.muted) order by c.pos, r.created_at, r.id), '[]'::jsonb)
       from mine q join public.warmth_link_rooms r on r.id = q.id join public.warmth_link_channels c on c.room_id = q.id where q.parent is not null)
    into out, sub;
  return jsonb_build_object('rooms', out, 'channels', sub);
end $$;

create or replace function public.warmth_link__news_json(n public.warmth_link_news, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'pin', n.pin_at is not null, 'at', n.at, 'edited', n.edited_at, 'mine', coalesce(n.by_id = p_me, false),
    'by', case when n.by_id is not null then public.warmth_link__called(p_me, n.room_id, n.by_id) else '' end,
    'read', coalesce(n.by_id = p_me, false) or exists (select from public.warmth_link_news_reads x where x.news = n.id and x.user_id = p_me),
    -- 已讀只算現在還在群裡的人，發的人自己不算
    'reads', (select count(*) from public.warmth_link_news_reads x join public.warmth_link_members m on m.room_id = n.room_id and m.user_id = x.user_id where x.news = n.id and x.user_id is distinct from n.by_id),
    'of', (select count(*) from public.warmth_link_members m where m.room_id = n.room_id and m.user_id is distinct from n.by_id))
$$;

-- 聊天室資訊：成員、群主、公告、我的群暱稱、帶進來的角色；群還有身分組、頻道、我能做什麼、現在能不能說話
create or replace function public.warmth_link_room(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; top_ public.warmth_link_members; r public.warmth_link_rooms; g public.warmth_link_rooms; u public.warmth_link_group_rules;
  ms jsonb; gs jsonb; peer uuid; mine text[] := '{}'; t timestamptz; out jsonb; news public.warmth_link_news;
begin
  mem := public.warmth_link__member(p_room, me);
  perform public.warmth_link__fix_owner(p_room);
  select * into r from public.warmth_link_rooms where id = p_room;
  top_ := mem;
  if r.kind = 'group' then
    select * into g from public.warmth_link_rooms where id = coalesce(r.parent, r.id);
    select * into u from public.warmth_link_group_rules where room_id = g.id;
    select * into top_ from public.warmth_link_members where room_id = g.id and user_id = me;
    mine := public.warmth_link__rights(g.id, me);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'nick', coalesce(x.nick, m.nick), 'joined_at', coalesce(x.joined_at, m.joined_at),
           'me', p.id = me, 'owner', coalesce(p.id = r.owner_id, false),
           'friend', public.warmth_link__is_friend(me, p.id),
           'blocked', exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = p.id),
           'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = p.id), ''))
           || case when g.id is null then '{}'::jsonb else jsonb_strip_nulls(jsonb_build_object('rank', public.warmth_link__rank(g.id, p.id),
             'roles', (select jsonb_agg(q.id order by q.pos) from public.warmth_link_role_members y join public.warmth_link_roles q on q.id = y.role where y.room_id = g.id and y.user_id = p.id),
             'hush', case when x.hush_until > clock_timestamp() and (p.id = me or 'mute' = any (mine)) then x.hush_until end)) end
         order by coalesce(p.id = r.owner_id, false) desc, coalesce(x.joined_at, m.joined_at), p.id), '[]'::jsonb) into ms
    from public.warmth_link_members m join public.warmth_link_profiles p on p.id = m.user_id left join public.warmth_link_members x on x.room_id = g.id and x.user_id = m.user_id where m.room_id = p_room;
  select coalesce(jsonb_agg(jsonb_build_object('owner', q.owner_id, 'key', q.key, 'name', q.name, 'avatar', q.avatar, 'mine', q.owner_id = me) order by q.created_at), '[]'::jsonb) into gs
    from public.warmth_link_guests q where q.room_id = p_room;
  if r.kind = 'direct' then peer := case when r.a_id = me then r.b_id else r.a_id end; end if;
  out := jsonb_build_object('id', r.id, 'kind', r.kind, 'rev', r.rev, 'name', r.name, 'avatar', r.avatar, 'notice', case when r.parent is null then r.notice else '' end, 'owner', r.owner_id,
    'created_at', r.created_at, 'last_id', r.last_id, 'parent', r.parent,
    'me', jsonb_build_object('id', me, 'nick', top_.nick, 'muted', mem.muted, 'pinned', top_.pinned, 'owner', coalesce(r.owner_id = me, false)),
    'members', ms, 'guests', gs,
    'peer', case when peer is null then null else public.warmth_link__pj(peer) || jsonb_build_object(
              'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = peer), ''),
              'friend', public.warmth_link__is_friend(me, peer)) end);
  if g.id is null then return out; end if;
  if u.slow > 0 and not 'mute' = any (mine) then
    select max(created_at) + make_interval(secs => u.slow) into t from public.warmth_link_messages where sender_id = me and room_id = p_room and kind not in ('system', 'bot') and created_at > clock_timestamp() - make_interval(secs => u.slow);
  end if;
  -- 聊天室最上面的公告：最新一則我還沒看過的。加入之前發的，只有還置頂著的才提醒
  select n.* into news from public.warmth_link_news n where n.room_id = g.id and n.gone_at is null and n.by_id is distinct from me and (n.pin_at is not null or n.at > top_.joined_at)
     and not exists (select from public.warmth_link_news_reads x where x.news = n.id and x.user_id = me) order by n.at desc limit 1;
  return out || jsonb_build_object(
    'group', jsonb_build_object('id', g.id, 'name', g.name, 'avatar', case when r.parent is not null then g.avatar end, 'intro', u.intro, 'n', (select count(*) from public.warmth_link_members where room_id = g.id),
      'muted', top_.muted), 'lobby', public.warmth_link__lobby(g.id, me),
    'channel', (select jsonb_build_object('kind', c.kind, 'about', c.about, 'cat', c.cat, 'open', c.open) from public.warmth_link_channels c where c.room_id = r.id),
    'rights', to_jsonb(mine), 'rank', public.warmth_link__rank(g.id, me),
    'roles', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'tone', q.tone) order by q.pos), '[]'::jsonb) from public.warmth_link_roles q where q.room_id = g.id),
    'channels', public.warmth_link__channels(g.id, me),
    'gag', public.warmth_link__gag(p_room, me), 'slow', case when 'mute' = any (mine) then 0 else coalesce(u.slow, 0) end, 'wait', t,
    'fresh', case when news.id is not null then jsonb_build_object('id', news.id, 'title', news.title, 'at', news.at) end,
    'asks', case when 'review' = any (mine) then (select count(*) from public.warmth_link_join_queue where room_id = g.id and state = 'wait') else 0 end,
    'now', clock_timestamp());
end $$;

-- 群的設定頁要的全部東西。沒有權限的人拿到同一份，只是少了禁用字詞、待審核這些內容。
-- p_known：{ 人: 照片的指紋 }，沒變的照片不再傳；null＝一張都不傳（改完設定時用，畫面上本來就有）
create or replace function public.warmth_link__group_json(p_root uuid, me uuid, p_known jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r public.warmth_link_rooms; g public.warmth_link_group_rules; m public.warmth_link_members; mine text[]; my integer; ms jsonb;
begin
  select * into r from public.warmth_link_rooms where id = p_root;
  select * into g from public.warmth_link_group_rules where room_id = r.id;
  select * into m from public.warmth_link_members where room_id = r.id and user_id = me;
  mine := public.warmth_link__rights(r.id, me); my := public.warmth_link__rank(r.id, me);
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'face', f.face, 'avatar', case when p_known is not null and p_known ->> p.id::text is distinct from f.face then p.avatar end,
      'nick', nullif(x.nick, ''), 'joined', x.joined_at, 'me', nullif(p.id = me, false), 'owner', nullif(p.id = r.owner_id, false),
      'friend', nullif(public.warmth_link__is_friend(me, p.id), false), 'remark', nullif((select q.remark from public.warmth_link_friends q where q.user_id = me and q.friend_id = p.id), ''), 'rank', k.rank,
      'roles', (select jsonb_agg(q.id order by q.pos) from public.warmth_link_role_members y join public.warmth_link_roles q on q.id = y.role where y.room_id = r.id and y.user_id = p.id),
      'hush', case when x.hush_until > clock_timestamp() and (p.id = me or 'mute' = any (mine)) then x.hush_until end)) order by k.rank, x.joined_at, p.id) into ms
    from public.warmth_link_members x join public.warmth_link_profiles p on p.id = x.user_id cross join lateral (select public.warmth_link__rank(r.id, p.id) rank) k
      cross join lateral (select left(md5(coalesce(p.avatar, '')), 10) face) f where x.room_id = r.id;
  return jsonb_build_object('id', r.id, 'name', r.name, 'avatar', r.avatar, 'intro', g.intro, 'owner', r.owner_id, 'created', r.created_at, 'cap', 50, 'now', clock_timestamp(),
    'me', jsonb_build_object('id', me, 'nick', m.nick, 'muted', m.muted, 'pinned', m.pinned, 'owner', coalesce(r.owner_id = me, false), 'rank', my, 'rights', to_jsonb(mine), 'joined', m.joined_at, 'gag', public.warmth_link__gag(r.id, me)),
    'rights', to_jsonb(g.rights), 'quiet', g.quiet, 'slow', g.slow, 'flood', g.flood, 'review', g.review, 'question', g.question,
    'lobby', public.warmth_link__lobby(r.id, me), 'words', case when 'edit' = any (mine) then to_jsonb(g.words) end, 'welcome', case when 'bot' = any (mine) then g.welcome end,
    'roles', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'tone', q.tone, 'rights', to_jsonb(q.rights), 'mine', my < q.pos and 'role' = any (mine)) order by q.pos), '[]'::jsonb) from public.warmth_link_roles q where q.room_id = r.id),
    'channels', (select coalesce(jsonb_agg(z.value || jsonb_build_object('roles', (select coalesce(jsonb_agg(y.role), '[]'::jsonb) from public.warmth_link_channel_roles y where y.channel = (z.value ->> 'id')::uuid),
        'n', (select count(*) from public.warmth_link_members y where y.room_id = (z.value ->> 'id')::uuid)) order by z.ordinality), '[]'::jsonb) from jsonb_array_elements(public.warmth_link__channels(r.id, me)) with ordinality z),
    'members', ms,
    'news', (select coalesce(jsonb_agg(public.warmth_link__news_json(n, me) order by n.pin_at is null, n.at desc), '[]'::jsonb) from (select * from public.warmth_link_news where room_id = r.id and gone_at is null order by pin_at is null, at desc limit 5) n),
    'count', jsonb_build_object('news', (select count(*) from public.warmth_link_news where room_id = r.id and gone_at is null),
      'asks', case when 'review' = any (mine) then (select count(*) from public.warmth_link_join_queue where room_id = r.id and state = 'wait') end,
      'bans', case when 'ban' = any (mine) then (select count(*) from public.warmth_link_bans where room_id = r.id) end,
      'links', case when mine && array['invite', 'review'] then (select count(*) from public.warmth_link_joins j where j.room_id = r.id and (j.by_id = me or 'review' = any (mine)) and (j.expires_at is null or j.expires_at > now()) and (j.uses is null or j.used < j.uses)) end,
      'bots', case when 'bot' = any (mine) then (select count(*) from public.warmth_link_bot_rules where room_id = r.id and live) end));
end $$;
create or replace function public.warmth_link_group(p_room uuid, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, null, false);
begin
  perform public.warmth_link__hit(me, 'group_look', 600, interval '10 minutes', '看得太快了，等一下再試');
  perform public.warmth_link__fix_owner(r.id);
  return public.warmth_link__group_json(r.id, me, coalesce(p_known, '{}'::jsonb));
end $$;

/* ---------- 群名、頭像、公告、我的設定 ---------- */
-- 舊版網頁一個群只有一段「群公告」：讓它看到最上面那一則
create or replace function public.warmth_link__notice(p_root uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update public.warmth_link_rooms set notice = coalesce((select left(n.title || case when n.body <> '' then E'\n' || n.body else '' end, 500) from public.warmth_link_news n
    where n.room_id = p_root and n.gone_at is null order by n.pin_at is null, n.at desc limit 1), '') where id = p_root
$$;
-- 之前寫好的群公告搬成一則置頂的公告
insert into public.warmth_link_news(id, room_id, by_id, title, body, pin_at, at)
  select gen_random_uuid(), r.id, r.owner_id, coalesce(nullif(public.warmth_link__line(split_part(btrim(r.notice), E'\n', 1), 40), ''), '群公告'),
      case when char_length(split_part(btrim(r.notice), E'\n', 1)) > 40 then btrim(r.notice) else btrim(substr(btrim(r.notice), char_length(split_part(btrim(r.notice), E'\n', 1)) + 1), E' \n\r\t') end, now(), now()
    from public.warmth_link_rooms r where r.kind = 'group' and r.parent is null and btrim(r.notice) <> '' and not exists (select from public.warmth_link_news n where n.room_id = r.id);

create or replace function public.warmth_link_room_update(p_room uuid, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; root uuid; p jsonb := coalesce(p_patch, '{}'::jsonb); v text; mine text[]; one uuid;
begin
  perform public.warmth_link__member(p_room, me);
  if jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 內容格式不對'; end if;
  select coalesce(parent, id) into root from public.warmth_link_rooms where id = p_room;
  perform 1 from public.warmth_link_rooms where id = root for update;
  select * into r from public.warmth_link_rooms where id = p_room for update;
  if p ?| array['name', 'avatar', 'notice'] then
    if r.kind <> 'group' then raise exception 'LINK_BAD: 私聊沒有這些設定'; end if;
    mine := public.warmth_link__rights(root, me);
    if (p ? 'avatar' or (p ? 'name' and r.parent is null)) and not 'edit' = any (mine) then raise exception 'LINK_FORBIDDEN: 你在這個群不能改群名和群頭像，請群主幫忙'; end if;
    if p ? 'notice' and not 'notice' = any (mine) then raise exception 'LINK_FORBIDDEN: 你在這個群不能發公告，請群主幫忙'; end if;
    if p ? 'name' and r.parent is not null and not 'channel' = any (mine) then raise exception 'LINK_FORBIDDEN: 你在這個群不能管理頻道，請群主幫忙'; end if;
    if p ? 'name' then
      v := public.warmth_link__line(p ->> 'name', case when r.parent is null then 30 else 20 end);
      if v = '' then raise exception 'LINK_BAD: 群名不能空白'; end if;
      perform public.warmth_link__safe(v);
      if v <> r.name then
        update public.warmth_link_rooms set name = v where id = r.id;
        if r.parent is null then perform public.warmth_link__sys(root, me, public.warmth_link__name(me) || ' 把群名改成「' || v || '」');
        else update public.warmth_link_rooms set rev = rev + 1 where id = r.id; end if;
        perform public.warmth_link__act(root, me, case when r.parent is null then 'name' else 'channel_edit' end, null, jsonb_build_object('name', v, 'was', r.name));
      end if;
    end if;
    if p ? 'avatar' then
      update public.warmth_link_rooms set avatar = public.warmth_link__img(p ->> 'avatar', 204800, '群頭像'), rev = rev + 1 where id = root;
      perform public.warmth_link__act(root, me, 'avatar');
    end if;
    if p ? 'notice' then
      v := left(btrim(regexp_replace(coalesce(p ->> 'notice', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 500);
      if v is distinct from (select notice from public.warmth_link_rooms where id = root) then
        perform public.warmth_link__safe(v);
        select id into one from public.warmth_link_news where room_id = root and gone_at is null order by pin_at is null, at desc limit 1;
        if v = '' then update public.warmth_link_news set gone_at = now() where id = one;
        else insert into public.warmth_link_news(id, room_id, by_id, title, body, pin_at) values (gen_random_uuid(), root, me, '群公告', v, clock_timestamp()); end if;
        perform public.warmth_link__sys(root, me, public.warmth_link__name(me) || case when v = '' then ' 清除了群公告' else ' 更新了群公告' end, jsonb_build_object('notice', true));
        update public.warmth_link_rooms set notice = v where id = root;
        perform public.warmth_link__act(root, me, case when v = '' then 'news_drop' else 'news_new' end, null, jsonb_build_object('name', '群公告'));
      end if;
    end if;
    perform public.warmth_link__group_wake(root);
  end if;
  if p ? 'nick' then
    if r.kind <> 'group' then raise exception 'LINK_BAD: 私聊沒有群暱稱'; end if;
    v := public.warmth_link__line(p ->> 'nick', 24); perform public.warmth_link__safe(v);
    update public.warmth_link_members set nick = v where room_id = root and user_id = me;
    perform public.warmth_link__group_wake(root);
  end if;
  -- 免打擾：在群上開關，底下的頻道一起；在頻道上只管那一個
  if p ? 'muted' then update public.warmth_link_members m set muted = coalesce((p ->> 'muted')::boolean, false) from public.warmth_link_rooms x
    where x.id = m.room_id and m.user_id = me and (x.id = p_room or x.parent = p_room); end if;
  if p ? 'pinned' then update public.warmth_link_members set pinned = coalesce((p ->> 'pinned')::boolean, false) where room_id = root and user_id = me; end if;
  return public.warmth_link_room(p_room);
end $$;

-- 群的規則。每一項看各自的權限，改了就留記錄
create or replace function public.warmth_link_group_set(p_room uuid, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me); g public.warmth_link_group_rules; o public.warmth_link_group_rules; p jsonb := coalesce(p_patch, '{}'::jsonb); mine text[]; k text; v text[]; need text;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 內容格式不對'; end if;
  perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
  mine := public.warmth_link__rights(r.id, me);
  select * into g from public.warmth_link_group_rules where room_id = r.id for update; o := g;
  for k in select * from jsonb_object_keys(p) loop
    need := case when k in ('intro', 'flood', 'words') then 'edit' when k in ('quiet', 'slow') then 'mute' when k in ('review', 'question') then 'review' when k = 'rights' then 'role' when k = 'welcome' then 'bot' end;
    if need is null then raise exception 'LINK_BAD: 沒有這個設定'; end if;
    if not need = any (mine) then raise exception 'LINK_FORBIDDEN: 你在這個群沒有這個權限，請群主幫忙'; end if;
  end loop;
  if p ? 'intro' then g.intro := left(btrim(regexp_replace(coalesce(p ->> 'intro', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 300); end if;
  if p ? 'quiet' then g.quiet := coalesce((p ->> 'quiet')::boolean, false); end if;
  if p ? 'flood' then g.flood := coalesce((p ->> 'flood')::boolean, true); end if;
  if p ? 'slow' then g.slow := public.warmth_link__int(p, 'slow', 0, 3600); if g.slow is null then raise exception 'LINK_BAD: 慢速模式最長一小時'; end if; end if;
  if p ? 'review' then g.review := coalesce((p ->> 'review')::boolean, false); end if;
  if p ? 'question' then g.question := public.warmth_link__line(p ->> 'question', 60); end if;
  if p ? 'welcome' then g.welcome := left(btrim(regexp_replace(coalesce(p ->> 'welcome', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 300); end if;
  if p ? 'words' then
    if jsonb_typeof(p -> 'words') is distinct from 'array' or jsonb_array_length(p -> 'words') > 200 then raise exception 'LINK_LIMIT: 禁用字詞最多 100 個'; end if;
    select coalesce(array_agg(w order by n), '{}') into v from (select w, min(n) n from (select public.warmth_link__line(value, 20) w, ordinality n from jsonb_array_elements_text(p -> 'words') with ordinality) y where w <> '' group by w) z;
    if cardinality(v) > 100 then raise exception 'LINK_LIMIT: 禁用字詞最多 100 個'; end if;
    g.words := v;
  end if;
  if p ? 'rights' then
    if jsonb_typeof(p -> 'rights') is distinct from 'array' then raise exception 'LINK_BAD: 內容格式不對'; end if;
    v := array(select x from unnest(array['talk', 'media', 'mini', 'invite', 'ai']) x where p -> 'rights' ? x);
    if exists (select from unnest(v || g.rights) x where (x = any (v)) <> (x = any (g.rights)) and not x = any (mine)) then raise exception 'LINK_FORBIDDEN: 自己沒有的權限不能調整'; end if;
    g.rights := v;
  end if;
  perform public.warmth_link__safe(g.intro || ' ' || g.question || ' ' || g.welcome);
  if g is not distinct from o then return public.warmth_link__group_json(r.id, me, null); end if;
  update public.warmth_link_group_rules set intro = g.intro, rights = g.rights, quiet = g.quiet, slow = g.slow, flood = g.flood, words = g.words, review = g.review, question = g.question, welcome = g.welcome where room_id = r.id;
  if g.quiet <> o.quiet then
    perform public.warmth_link__sys(r.id, me, public.warmth_link__name(me) || case when g.quiet then ' 開啟了全員禁言' else ' 關閉了全員禁言' end);
    perform public.warmth_link__act(r.id, me, 'quiet', null, jsonb_build_object('on', g.quiet));
  end if;
  if g.slow <> o.slow then
    perform public.warmth_link__sys(r.id, me, public.warmth_link__name(me) || case when g.slow = 0 then ' 關閉了慢速模式' else ' 開啟了慢速模式，每 ' || case when g.slow < 60 then g.slow || ' 秒' else g.slow / 60 || ' 分鐘' end || '可以說一句' end);
    perform public.warmth_link__act(r.id, me, 'slow', null, jsonb_build_object('n', g.slow));
  end if;
  if g.intro <> o.intro then perform public.warmth_link__act(r.id, me, 'intro'); end if;
  if g.words <> o.words then perform public.warmth_link__act(r.id, me, 'words', null, jsonb_build_object('n', cardinality(g.words))); end if;
  if g.flood <> o.flood then perform public.warmth_link__act(r.id, me, 'flood', null, jsonb_build_object('on', g.flood)); end if;
  if g.review <> o.review then perform public.warmth_link__act(r.id, me, 'review', null, jsonb_build_object('on', g.review)); end if;
  if g.question <> o.question then perform public.warmth_link__act(r.id, me, 'question'); end if;
  if g.rights <> o.rights then perform public.warmth_link__act(r.id, me, 'rights'); end if;
  if g.welcome <> o.welcome then perform public.warmth_link__act(r.id, me, 'welcome', null, jsonb_build_object('on', g.welcome <> '')); end if;
  perform public.warmth_link__group_wake(r.id);
  return public.warmth_link__group_json(r.id, me, null);
end $$;

/* ---------- 建群、進群、離開 ---------- */
create or replace function public.warmth_link_group_create(p_name text, p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids uuid[] := public.warmth_link__invitable(me, p_ids); v_name text := public.warmth_link__line(p_name, 30); v uuid; names text;
begin
  if coalesce(array_length(ids, 1), 0) < 1 then raise exception 'LINK_BAD: 至少選一位好友'; end if;
  if array_length(ids, 1) + 1 > 50 then raise exception 'LINK_LIMIT: 一個群最多 50 人'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if (select count(*) from public.warmth_link_rooms where kind = 'group' and owner_id = me and parent is null) >= 100 then
    raise exception 'LINK_LIMIT: 你建立的群已經到上限（100 個）';
  end if;
  perform public.warmth_link__safe(v_name);
  if v_name = '' then
    select left(string_agg(nickname, '、' order by nickname), 26) into names from public.warmth_link_profiles where id = any(ids || me);
    v_name := left(coalesce(names, '聯機群聊'), 30);
  end if;
  insert into public.warmth_link_rooms(kind, name, owner_id) values ('group', v_name, me) returning id into v;
  insert into public.warmth_link_members(room_id, user_id) values (v, me);
  insert into public.warmth_link_members(room_id, user_id) select v, u from unnest(ids) u;
  perform public.warmth_link__sys(v, me, public.warmth_link__name(me) || ' 建立了群聊', '{}'::jsonb, true);
  return jsonb_build_object('room', v);
end $$;

-- 真的加入。呼叫的人要先鎖住主群、確認有空位。歡迎詞排在「誰加入了」後面
create or replace function public.warmth_link__enter(p_root uuid, p_ids uuid[], p_text text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_last bigint; w text; names text;
begin
  select last_id into v_last from public.warmth_link_rooms where id = p_root;
  insert into public.warmth_link_members(room_id, user_id, last_read_id, cleared_before_id) select p_root, u, v_last, v_last from unnest(p_ids) u;
  update public.warmth_link_join_queue set state = 'yes', done_at = now() where room_id = p_root and user_id = any (p_ids) and state = 'wait';
  perform public.warmth_link__sys(p_root, p_ids[1], p_text);
  select welcome into w from public.warmth_link_group_rules where room_id = p_root;
  if coalesce(w, '') <> '' then
    select string_agg(nickname, '、' order by nickname) into names from public.warmth_link_profiles where id = any (p_ids);
    perform public.warmth_link__bot_say(p_root, replace(w, '{名字}', left(names, 120)), 'welcome');
  end if;
  perform public.warmth_link__group_wake(p_root);
end $$;

create or replace function public.warmth_link_invite(p_room uuid, p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; ids uuid[]; n integer; names text; u uuid; k integer := 0;
begin
  perform public.warmth_link__member(p_room, me);
  if exists (select from public.warmth_link_rooms where id = p_room and kind <> 'group') then raise exception 'LINK_BAD: 私聊不能邀請別人，請發起群聊'; end if;
  r := public.warmth_link__group(p_room, me, null, true, p_ids[1:60]);
  if not public.warmth_link__may(r.id, me, 'invite') then raise exception 'LINK_FORBIDDEN: 這個群只有管理的人能邀請，請他們幫忙'; end if;
  ids := public.warmth_link__invitable(me, p_ids);
  select coalesce(array_agg(x), '{}') into ids from unnest(ids) x where not exists (select from public.warmth_link_members where room_id = r.id and user_id = x);
  if coalesce(array_length(ids, 1), 0) = 0 then return jsonb_build_object('added', 0, 'waiting', 0); end if;
  if exists (select from public.warmth_link_bans where room_id = r.id and user_id = any (ids)) then raise exception 'LINK_FORBIDDEN: 其中有人現在不能加入這個群，請先取消選擇'; end if;
  select count(*) into n from public.warmth_link_members where room_id = r.id;
  if n + array_length(ids, 1) > 50 then raise exception 'LINK_LIMIT: 一個群最多 50 人'; end if;
  -- 開了審核：自己不能審核的人邀請，一樣要等別人點頭
  if (select review from public.warmth_link_group_rules where room_id = r.id) and not public.warmth_link__may(r.id, me, 'review') then
    perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
    foreach u in array ids loop
      insert into public.warmth_link_join_queue(room_id, user_id, by_id) values (r.id, u, me) on conflict do nothing; k := k + 1;
    end loop;
    perform public.warmth_link__push(public.warmth_link__holders(r.id, 'review'), 'group', r.name, '有人申請加入，等你審核', '/link/social/group=' || r.id, 'join:' || r.id);
    perform public.warmth_link__group_wake(r.id);
    return jsonb_build_object('added', 0, 'waiting', k);
  end if;
  select string_agg(nickname, '、' order by nickname) into names from public.warmth_link_profiles where id = any(ids);
  perform public.warmth_link__enter(r.id, ids, public.warmth_link__name(me) || ' 邀請 ' || left(names, 120) || ' 加入群聊');
  foreach u in array ids loop perform public.warmth_link__act(r.id, me, 'invite', u); end loop;
  return jsonb_build_object('added', array_length(ids, 1), 'waiting', 0);
end $$;

-- 移出，可以選不讓他再加入。只能對地位比自己低的人
create or replace function public.warmth_link_kick(p_room uuid, p_user uuid, p_ban boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; ban_ boolean := coalesce(p_ban, false); n integer;
begin
  perform public.warmth_link__member(p_room, me);
  if exists (select from public.warmth_link_rooms where id = p_room and kind <> 'group') then raise exception 'LINK_BAD: 私聊不能移出成員'; end if;
  r := public.warmth_link__group(p_room, me);
  if not public.warmth_link__may(r.id, me, case when ban_ then 'ban' else 'kick' end) then raise exception 'LINK_FORBIDDEN: 你在這個群不能移出成員，請群主幫忙'; end if;
  if p_user = me then raise exception 'LINK_BAD: 不能移出自己，請用「退出群聊」'; end if;
  if not exists (select from public.warmth_link_members where room_id = r.id and user_id = p_user) then raise exception 'LINK_NOT_FOUND: 這個人不在群裡'; end if;
  if public.warmth_link__rank(r.id, p_user) <= public.warmth_link__rank(r.id, me) then raise exception 'LINK_FORBIDDEN: 不能移出身分跟你一樣或比你高的人'; end if;
  perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
  delete from public.warmth_link_joins where room_id = r.id and by_id = p_user;   -- 他發出去的邀請連結一起失效
  delete from public.warmth_link_members where room_id = r.id and user_id = p_user;
  get diagnostics n = row_count;
  if ban_ then
    if (select count(*) from public.warmth_link_bans where room_id = r.id) >= 500 then raise exception 'LINK_LIMIT: 黑名單滿了（500 人），先解除幾個'; end if;
    insert into public.warmth_link_bans(room_id, user_id, by_id) values (r.id, p_user, me) on conflict (room_id, user_id) do update set by_id = excluded.by_id, at = now();
  end if;
  perform public.warmth_link__sys(r.id, me, public.warmth_link__name(p_user) || ' 被移出了群聊');
  perform public.warmth_link__act(r.id, me, case when ban_ then 'ban' else 'kick' end, p_user);
  perform public.warmth_link__group_wake(r.id, array[p_user]);
  return jsonb_build_object('removed', n > 0, 'banned', ban_);
end $$;
create or replace function public.warmth_link_remove(p_room uuid, p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  return public.warmth_link_kick(p_room, p_user, false);
end $$;
create or replace function public.warmth_link_bans(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['ban'], false);
begin
  return jsonb_build_object('people', (select coalesce(jsonb_agg(public.warmth_link__pj(b.user_id) || jsonb_build_object('at', b.at, 'by', case when b.by_id is not null then public.warmth_link__called(me, r.id, b.by_id) else '' end) order by b.at desc), '[]'::jsonb)
    from public.warmth_link_bans b where b.room_id = r.id));
end $$;
create or replace function public.warmth_link_unban(p_room uuid, p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['ban']); n integer;
begin
  delete from public.warmth_link_bans where room_id = r.id and user_id = p_user;
  get diagnostics n = row_count;
  if n > 0 then perform public.warmth_link__act(r.id, me, 'unban', p_user); perform public.warmth_link__group_wake(r.id); end if;
  return jsonb_build_object('ok', n > 0);
end $$;
-- 禁言幾分鐘；0＝解除
create or replace function public.warmth_link_hush(p_room uuid, p_user uuid, p_minutes integer) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['mute']); v timestamptz;
begin
  if p_minutes is null or p_minutes not between 0 and 43200 then raise exception 'LINK_BAD: 禁言最長 30 天'; end if;
  if not exists (select from public.warmth_link_members where room_id = r.id and user_id = p_user) then raise exception 'LINK_NOT_FOUND: 這個人不在群裡'; end if;
  if public.warmth_link__rank(r.id, p_user) <= public.warmth_link__rank(r.id, me) then raise exception 'LINK_FORBIDDEN: 不能禁言身分跟你一樣或比你高的人'; end if;
  perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
  if p_minutes > 0 then v := clock_timestamp() + make_interval(mins => p_minutes); end if;
  update public.warmth_link_members set hush_until = v where room_id = r.id and user_id = p_user;
  perform public.warmth_link__act(r.id, me, case when p_minutes > 0 then 'hush' else 'unhush' end, p_user, case when p_minutes > 0 then jsonb_build_object('n', p_minutes) else '{}'::jsonb end);
  perform public.warmth_link__group_wake(r.id);
  return jsonb_build_object('until', v);
end $$;

create or replace function public.warmth_link_leave(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; nx uuid;
begin
  perform public.warmth_link__member(p_room, me);
  if exists (select from public.warmth_link_rooms where id = p_room and kind <> 'group') then raise exception 'LINK_BAD: 私聊不能退出；不想再聊可以刪除好友'; end if;
  r := public.warmth_link__group(p_room, me);
  delete from public.warmth_link_joins where room_id = r.id and by_id = me;
  delete from public.warmth_link_members where room_id = r.id and user_id = me;
  nx := public.warmth_link__heir(r.id);
  if nx is null then
    delete from public.warmth_link_rooms where id = r.id;
    return jsonb_build_object('left', true, 'deleted', true);
  end if;
  if r.owner_id = me then
    perform public.warmth_link__owner_to(r.id, nx);
    perform public.warmth_link__sys(r.id, me, public.warmth_link__name(me) || ' 退出了群聊，' || public.warmth_link__name(nx) || ' 成為新的群主');
  else
    perform public.warmth_link__sys(r.id, me, public.warmth_link__name(me) || ' 退出了群聊');
  end if;
  perform public.warmth_link__act(r.id, me, 'leave', me);
  perform public.warmth_link__group_wake(r.id, array[me]);
  return jsonb_build_object('left', true, 'deleted', false);
end $$;

create or replace function public.warmth_link_owner_set(p_room uuid, p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms;
begin
  perform public.warmth_link__member(p_room, me);
  if exists (select from public.warmth_link_rooms where id = p_room and kind <> 'group') then raise exception 'LINK_FORBIDDEN: 只有群主可以轉讓群主'; end if;
  r := public.warmth_link__group(p_room, me);
  if r.owner_id is distinct from me then raise exception 'LINK_FORBIDDEN: 只有群主可以轉讓群主'; end if;
  if p_user = me then return jsonb_build_object('owner', me); end if;
  if not exists (select from public.warmth_link_members where room_id = r.id and user_id = p_user) then raise exception 'LINK_NOT_FOUND: 這個人不在群裡'; end if;
  perform public.warmth_link__owner_to(r.id, p_user);
  perform public.warmth_link__sys(r.id, me, public.warmth_link__name(p_user) || ' 成為新的群主');
  perform public.warmth_link__act(r.id, me, 'owner', p_user);
  perform public.warmth_link__group_wake(r.id);
  return jsonb_build_object('owner', p_user);
end $$;

/* ---------- 身分組 ---------- */
create or replace function public.warmth_link_role_save(p_room uuid, p_id uuid, p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['role']); o public.warmth_link_roles; q public.warmth_link_roles; d jsonb := coalesce(p_data, '{}'::jsonb); mine text[]; v text[];
begin
  if p_id is null or jsonb_typeof(d) <> 'object' then raise exception 'LINK_BAD: 內容格式不對'; end if;
  perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
  mine := public.warmth_link__rights(r.id, me);
  select * into o from public.warmth_link_roles where id = p_id;
  if o.id is not null and o.room_id <> r.id then raise exception 'LINK_NOT_FOUND: 找不到這個身分組'; end if;
  if o.id is null then
    if (select count(*) from public.warmth_link_roles where room_id = r.id) >= 20 then raise exception 'LINK_LIMIT: 一個群最多 20 個身分組'; end if;
    q.id := p_id; q.room_id := r.id; q.name := ''; q.tone := 0; q.rights := '{}'; q.pos := coalesce((select max(pos) from public.warmth_link_roles where room_id = r.id), 0) + 1;
  else
    if o.pos <= public.warmth_link__rank(r.id, me) then raise exception 'LINK_FORBIDDEN: 只能改比自己低的身分組'; end if;
    q := o;
  end if;
  if d ? 'name' then q.name := public.warmth_link__line(d ->> 'name', 12); perform public.warmth_link__safe(q.name); end if;
  if q.name = '' then raise exception 'LINK_BAD: 幫身分組取個名字'; end if;
  if d ? 'tone' then q.tone := coalesce(public.warmth_link__int(d, 'tone', 0, 7), q.tone); end if;
  if d ? 'rights' then
    if jsonb_typeof(d -> 'rights') is distinct from 'array' then raise exception 'LINK_BAD: 內容格式不對'; end if;
    v := array(select x from unnest(public.warmth_link__every_right()) x where d -> 'rights' ? x);
    if exists (select from unnest(v || q.rights) x where (x = any (v)) <> (x = any (q.rights)) and not x = any (mine)) then raise exception 'LINK_FORBIDDEN: 自己沒有的權限不能給別人'; end if;
    q.rights := v;
  end if;
  insert into public.warmth_link_roles(id, room_id, name, tone, pos, rights) values (q.id, q.room_id, q.name, q.tone, q.pos, q.rights)
    on conflict (id) do update set name = excluded.name, tone = excluded.tone, rights = excluded.rights;
  if o.id is not null and ('channel' = any (o.rights)) <> ('channel' = any (q.rights)) then perform public.warmth_link__channel_sync(r.id); end if;
  if q is distinct from o then
    perform public.warmth_link__act(r.id, me, case when o.id is null then 'role_new' else 'role_edit' end, null, jsonb_build_object('name', q.name));
    perform public.warmth_link__group_wake(r.id);
  end if;
  return public.warmth_link__group_json(r.id, me, null);
end $$;
create or replace function public.warmth_link_role_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); q public.warmth_link_roles; r public.warmth_link_rooms;
begin
  select x.* into q from public.warmth_link_roles x join public.warmth_link_members m on m.room_id = x.room_id and m.user_id = me where x.id = p_id;
  if q.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個身分組'; end if;
  r := public.warmth_link__group(q.room_id, me, array['role']);
  if q.pos <= public.warmth_link__rank(r.id, me) then raise exception 'LINK_FORBIDDEN: 只能刪比自己低的身分組'; end if;
  delete from public.warmth_link_roles where id = q.id;
  perform public.warmth_link__channel_sync(r.id);
  perform public.warmth_link__act(r.id, me, 'role_drop', null, jsonb_build_object('name', q.name));
  perform public.warmth_link__group_wake(r.id);
  return public.warmth_link__group_json(r.id, me, null);
end $$;
-- 排順序＝排高低。自己和自己上面的不能動
create or replace function public.warmth_link_role_order(p_room uuid, p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['role']); my integer; head uuid[];
begin
  perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
  my := public.warmth_link__rank(r.id, me);
  head := array(select id from public.warmth_link_roles where room_id = r.id and pos <= my order by pos);
  if coalesce(cardinality(p_ids), 0) = 0 or cardinality(p_ids) > 20 or (cardinality(head) > 0 and p_ids[1:cardinality(head)] is distinct from head) then raise exception 'LINK_FORBIDDEN: 只能排比自己低的身分組'; end if;
  update public.warmth_link_roles q set pos = x.n from (select id, row_number() over (order by coalesce(array_position(p_ids, id), 1000), pos) n from public.warmth_link_roles where room_id = r.id) x where q.id = x.id and q.pos <> x.n;
  perform public.warmth_link__act(r.id, me, 'role_order');
  perform public.warmth_link__group_wake(r.id);
  return public.warmth_link__group_json(r.id, me, null);
end $$;
-- 一個人的身分組，整份給。只能動比自己低的人、比自己低的身分組
create or replace function public.warmth_link_role_give(p_room uuid, p_user uuid, p_roles uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['role']); my integer; want uuid[] := coalesce(p_roles, '{}'); mine text[]; names text;
begin
  if not exists (select from public.warmth_link_members where room_id = r.id and user_id = p_user) then raise exception 'LINK_NOT_FOUND: 這個人不在群裡'; end if;
  perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
  my := public.warmth_link__rank(r.id, me); mine := public.warmth_link__rights(r.id, me);
  if p_user <> me and public.warmth_link__rank(r.id, p_user) <= my then raise exception 'LINK_FORBIDDEN: 不能改身分跟你一樣或比你高的人'; end if;
  if exists (select from unnest(want) x where not exists (select from public.warmth_link_roles q where q.id = x and q.room_id = r.id)) then raise exception 'LINK_NOT_FOUND: 找不到這個身分組，重新整理一次'; end if;
  if exists (select from public.warmth_link_roles q where q.room_id = r.id
      and (q.id = any (want)) <> exists (select from public.warmth_link_role_members m where m.role = q.id and m.user_id = p_user)
      and (q.pos <= my or (q.id = any (want) and not q.rights <@ mine))) then raise exception 'LINK_FORBIDDEN: 只能給比自己低的身分組'; end if;
  delete from public.warmth_link_role_members where room_id = r.id and user_id = p_user and not role = any (want);
  insert into public.warmth_link_role_members(role, room_id, user_id) select distinct x, r.id, p_user from unnest(want) x on conflict do nothing;
  perform public.warmth_link__channel_sync(r.id, p_user);
  select string_agg(name, '、' order by pos) into names from public.warmth_link_roles where id = any (want);
  perform public.warmth_link__act(r.id, me, 'role_give', p_user, jsonb_build_object('name', left(coalesce(names, ''), 200)));
  perform public.warmth_link__group_wake(r.id);
  return public.warmth_link__group_json(r.id, me, null);
end $$;

/* ---------- 頻道 ---------- */
create or replace function public.warmth_link_channel_save(p_room uuid, p_id uuid, p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['channel']); c public.warmth_link_rooms; o public.warmth_link_channels; q public.warmth_link_channels; d jsonb := coalesce(p_data, '{}'::jsonb); v_name text; had uuid[]; want uuid[]; wider boolean := false;
begin
  if p_id is null or jsonb_typeof(d) <> 'object' then raise exception 'LINK_BAD: 內容格式不對'; end if;
  perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
  select * into c from public.warmth_link_rooms where id = p_id for update;
  if c.id is not null and c.parent is distinct from r.id then raise exception 'LINK_NOT_FOUND: 找不到這個頻道'; end if;
  v_name := case when d ? 'name' then public.warmth_link__line(d ->> 'name', 20) else coalesce(c.name, '') end;
  if v_name = '' then raise exception 'LINK_BAD: 幫頻道取個名字'; end if;
  if c.id is null then
    if (select count(*) from public.warmth_link_rooms where parent = r.id) >= 40 then raise exception 'LINK_LIMIT: 一個群最多 40 個頻道'; end if;
    q.room_id := p_id; q.kind := 'text'; q.about := ''; q.cat := ''; q.open := true; q.pos := coalesce((select max(x.pos) from public.warmth_link_channels x join public.warmth_link_rooms y on y.id = x.room_id where y.parent = r.id), 0) + 1;
    had := '{}';
  else
    select * into o from public.warmth_link_channels where room_id = p_id; q := o;
    had := array(select role from public.warmth_link_channel_roles where channel = p_id);
  end if;
  if d ? 'kind' then if d ->> 'kind' not in ('text', 'news') then raise exception 'LINK_BAD: 沒有這種頻道'; end if; q.kind := d ->> 'kind'; end if;
  if d ? 'about' then q.about := public.warmth_link__line(d ->> 'about', 60); end if;
  if d ? 'cat' then q.cat := public.warmth_link__line(d ->> 'cat', 16); end if;
  if d ? 'open' then q.open := coalesce((d ->> 'open')::boolean, true); end if;
  perform public.warmth_link__safe(v_name || ' ' || q.about || ' ' || q.cat);
  want := case when jsonb_typeof(d -> 'roles') = 'array' then array(select x.id from public.warmth_link_roles x where x.room_id = r.id and d -> 'roles' ? x.id::text) else had end;
  if c.id is null then
    q.past := case when q.kind = 'news' then 0 end;
    insert into public.warmth_link_rooms(id, kind, name, owner_id, parent) values (p_id, 'group', v_name, r.owner_id, r.id);
    insert into public.warmth_link_channels(room_id, kind, about, cat, pos, open, past) values (q.room_id, q.kind, q.about, q.cat, q.pos, q.open, q.past);
  else
    -- 開放給更多人看之前說的話，後來才看得到的人不會看到；公告頻道從這一刻起的公告，之後加入的人都看得到
    wider := (q.open and not o.open) or (not q.open and exists (select from unnest(want) x where not x = any (had)));
    if wider or q.kind <> o.kind then q.past := case when q.kind = 'news' then c.last_id end; end if;
    update public.warmth_link_channels set kind = q.kind, about = q.about, cat = q.cat, open = q.open, past = q.past where room_id = p_id;
    if v_name <> c.name or q is distinct from o then update public.warmth_link_rooms set name = v_name, rev = rev + 1 where id = p_id; end if;
  end if;
  delete from public.warmth_link_channel_roles where channel = p_id and not role = any (want);
  insert into public.warmth_link_channel_roles(channel, role) select p_id, x from unnest(want) x on conflict do nothing;
  perform public.warmth_link__channel_sync(r.id);
  if c.id is null then perform public.warmth_link__sys(p_id, me, public.warmth_link__name(me) || ' 建立了頻道'); end if;
  perform public.warmth_link__act(r.id, me, case when c.id is null then 'channel_new' else 'channel_edit' end, null, jsonb_build_object('name', v_name));
  perform public.warmth_link__group_wake(r.id);
  return public.warmth_link__group_json(r.id, me, null);
end $$;
create or replace function public.warmth_link_channel_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; c public.warmth_link_rooms;
begin
  select x.* into c from public.warmth_link_rooms x join public.warmth_link_members m on m.room_id = x.id and m.user_id = me where x.id = p_id and x.parent is not null;
  if c.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個頻道'; end if;
  r := public.warmth_link__group(c.parent, me, array['channel']);
  delete from public.warmth_link_rooms where id = c.id;
  perform public.warmth_link__act(r.id, me, 'channel_drop', null, jsonb_build_object('name', c.name));
  perform public.warmth_link__group_wake(r.id);
  return public.warmth_link__group_json(r.id, me, null);
end $$;
-- p_list：[{ id, cat }]，照新的先後
create or replace function public.warmth_link_channel_order(p_room uuid, p_list jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['channel']);
begin
  if jsonb_typeof(p_list) is distinct from 'array' or jsonb_array_length(p_list) not between 1 and 40 then raise exception 'LINK_BAD: 內容格式不對'; end if;
  perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
  perform public.warmth_link__safe((select string_agg(value ->> 'cat', ' ') from jsonb_array_elements(p_list)));
  update public.warmth_link_channels c set pos = x.n, cat = coalesce(x.cat, c.cat) from (
      select r2.id, row_number() over (order by coalesce(l.n, 1000), c2.pos, r2.created_at) n, l.cat from public.warmth_link_rooms r2 join public.warmth_link_channels c2 on c2.room_id = r2.id
        left join (select value ->> 'id' id, min(ordinality) n, min(case when value ? 'cat' then public.warmth_link__line(value ->> 'cat', 16) end) cat from jsonb_array_elements(p_list) with ordinality group by 1) l on l.id = r2.id::text
       where r2.parent = r.id) x where c.room_id = x.id;
  perform public.warmth_link__group_wake(r.id);
  return public.warmth_link__group_json(r.id, me, null);
end $$;

/* ---------- 加入連結與審核 ---------- */
-- 這個連結現在對我是什麼狀態：in 已經在裡面、wait 等審核、closed 現在不能加入（黑名單、剛被婉拒，不說是哪一種）、guard 受保護帳號、full 滿了、open 可以加入、gone 失效
create or replace function public.warmth_link__join_state(j public.warmth_link_joins, p_me uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when j.code is null then 'gone'
    when exists (select from public.warmth_link_members where room_id = j.room_id and user_id = p_me) then 'in'
    when exists (select from public.warmth_link_join_queue where room_id = j.room_id and user_id = p_me and state = 'wait') then 'wait'
    when j.expires_at <= now() or j.used >= j.uses or public.warmth_link__is_blocked(p_me, j.by_id) or not public.warmth_link__may(j.room_id, j.by_id, 'invite') then 'gone'
    when exists (select from public.warmth_link_bans where room_id = j.room_id and user_id = p_me)
      or exists (select from public.warmth_link_join_queue where room_id = j.room_id and user_id = p_me and state = 'no' and done_at > now() - interval '1 day') then 'closed'
    when public.warmth_link__minor(p_me) and not public.warmth_link__is_friend(p_me, j.by_id) then 'guard'
    when (select count(*) from public.warmth_link_members where room_id = j.room_id) >= 50 then 'full'
    else 'open' end
$$;
create or replace function public.warmth_link__join_code(p text) returns text
language sql immutable security definer set search_path = '' as $$ select upper(regexp_replace(left(coalesce(p, ''), 40), '[^0-9A-Za-z]', '', 'g')) $$;
create or replace function public.warmth_link__join_make(p_me uuid, p_root uuid, p_title text, p_uses integer, p_hours integer) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare s text;
begin
  -- 受保護帳號發出去的連結會讓不認識的人進到同一個群，要先開審核
  if public.warmth_link__minor(p_me) and not coalesce((select review from public.warmth_link_group_rules where room_id = p_root), false) then raise exception 'LINK_SAFETY: 受保護帳號要在開了審核的群才能發邀請連結'; end if;
  delete from public.warmth_link_joins where room_id = p_root and expires_at < now() - interval '30 days';
  if (select count(*) from public.warmth_link_joins where room_id = p_root and (expires_at is null or expires_at > now()) and (uses is null or used < uses)) >= 20 then raise exception 'LINK_LIMIT: 這個群已經有 20 個有效的連結，先停用幾個'; end if;
  loop
    s := left(public.warmth_link__code() || public.warmth_link__code(), 10);
    exit when not exists (select from public.warmth_link_joins where code = s);
  end loop;
  insert into public.warmth_link_joins(code, room_id, by_id, title, uses, expires_at) values (s, p_root, p_me, p_title, p_uses, now() + make_interval(hours => p_hours));
  return s;
end $$;
create or replace function public.warmth_link_joins(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['invite', 'review'], false); every_ boolean := public.warmth_link__may(p_room, me, 'review');
begin
  return jsonb_build_object('links', (select coalesce(jsonb_agg(jsonb_build_object('code', j.code, 'title', j.title, 'uses', j.uses, 'used', j.used, 'expires', j.expires_at, 'at', j.at, 'mine', j.by_id = me, 'by', public.warmth_link__called(me, r.id, j.by_id),
      'live', (j.expires_at is null or j.expires_at > now()) and (j.uses is null or j.used < j.uses) and public.warmth_link__may(r.id, j.by_id, 'invite')) order by j.at desc), '[]'::jsonb)
    from (select * from public.warmth_link_joins where room_id = r.id and (by_id = me or every_) order by at desc limit 40) j), 'every', every_);
end $$;
create or replace function public.warmth_link_join_new(p_room uuid, p_opts jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['invite']); o jsonb := coalesce(p_opts, '{}'::jsonb); n integer := public.warmth_link__int(o, 'uses', 1, 100); h integer := public.warmth_link__int(o, 'hours', 1, 8760); t text := public.warmth_link__line(o ->> 'title', 16); s text;
begin
  if (o ->> 'uses' is not null and n is null) or (o ->> 'hours' is not null and h is null) then raise exception 'LINK_BAD: 使用次數要在 1 到 100 次，期限最長一年'; end if;
  perform public.warmth_link__safe(t);
  perform public.warmth_link__hit(me, 'join_link', 20, interval '1 day', '今天建立的邀請連結已經到上限');
  s := public.warmth_link__join_make(me, r.id, t, n, h);
  perform public.warmth_link__act(r.id, me, 'link_new', null, jsonb_build_object('name', t));
  perform public.warmth_link__group_wake(r.id);
  return public.warmth_link_joins(r.id) || jsonb_build_object('code', s);
end $$;
create or replace function public.warmth_link_join_drop(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); j public.warmth_link_joins; r public.warmth_link_rooms;
begin
  select x.* into j from public.warmth_link_joins x join public.warmth_link_members m on m.room_id = x.room_id and m.user_id = me where x.code = public.warmth_link__join_code(p_code);
  if j.code is null then raise exception 'LINK_NOT_FOUND: 這個連結已經不在了'; end if;
  r := public.warmth_link__group(j.room_id, me);
  if j.by_id <> me and not (public.warmth_link__may(r.id, me, 'review') and public.warmth_link__rank(r.id, me) < public.warmth_link__rank(r.id, j.by_id)) then raise exception 'LINK_FORBIDDEN: 這個連結不是你建立的，請建立的人停用'; end if;
  delete from public.warmth_link_joins where code = j.code;
  perform public.warmth_link__act(r.id, me, 'link_drop', nullif(j.by_id, me), jsonb_build_object('name', j.title));
  perform public.warmth_link__group_wake(r.id);
  return jsonb_build_object('ok', true);
end $$;
-- 打開連結先看到什麼：群名、頭像、人數、誰邀請的、要不要審核。成員名單不給外面的人
create or replace function public.warmth_link_join_look(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); j public.warmth_link_joins; r public.warmth_link_rooms; g public.warmth_link_group_rules; st text;
begin
  perform public.warmth_link__hit(me, 'join_look', 60, interval '10 minutes', '看得太快了，等一下再試');
  select * into j from public.warmth_link_joins where code = public.warmth_link__join_code(p_code);
  st := public.warmth_link__join_state(j, me);
  if st = 'gone' then return jsonb_build_object('state', 'gone'); end if;
  select * into r from public.warmth_link_rooms where id = j.room_id; select * into g from public.warmth_link_group_rules where room_id = j.room_id;
  return jsonb_build_object('state', st, 'code', j.code, 'name', r.name, 'avatar', r.avatar, 'intro', g.intro, 'n', (select count(*) from public.warmth_link_members where room_id = r.id), 'cap', 50, 'review', g.review, 'question', case when g.review then g.question else '' end,
    'room', case when st = 'in' then r.id end, 'expires', j.expires_at,
    'by', public.warmth_link__pj(j.by_id) || jsonb_build_object('remark', coalesce((select remark from public.warmth_link_friends where user_id = me and friend_id = j.by_id), ''), 'me', j.by_id = me));
end $$;
create or replace function public.warmth_link_join_ask(p_code text, p_answer text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); j public.warmth_link_joins; r public.warmth_link_rooms; g public.warmth_link_group_rules; st text; a text := left(btrim(regexp_replace(coalesce(p_answer, ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 200);
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into j from public.warmth_link_joins where code = public.warmth_link__join_code(p_code);
  perform public.warmth_link__hold(j.room_id, array[me]);   -- 同時有很多人加入時一個一個來，不會超過 50 人
  select * into r from public.warmth_link_rooms where id = j.room_id;
  select * into j from public.warmth_link_joins where code = j.code;
  st := public.warmth_link__join_state(j, me);
  if st = 'in' then return jsonb_build_object('state', 'in', 'room', r.id); end if;
  if st = 'wait' then return jsonb_build_object('state', 'wait'); end if;
  if st = 'gone' then raise exception 'LINK_GONE: 這個連結已經失效，請群裡的人再給你一個'; end if;
  if st = 'closed' then raise exception 'LINK_FORBIDDEN: 現在不能加入這個群'; end if;
  if st = 'guard' then raise exception 'LINK_SAFETY: 受保護帳號只能加入好友邀請的群'; end if;
  if st = 'full' then raise exception 'LINK_LIMIT: 這個群已經滿了，等有人離開再試'; end if;
  perform public.warmth_link__hit(me, 'join', 20, interval '1 day', '今天加入的群太多了，明天再試');
  select * into g from public.warmth_link_group_rules where room_id = r.id;
  if g.review then
    if g.question <> '' and a = '' then raise exception 'LINK_BAD: 先回答問題再送出'; end if;
    perform public.warmth_link__safe(a);
    insert into public.warmth_link_join_queue(room_id, user_id, by_id, code, answer) values (r.id, me, j.by_id, j.code, a);
    perform public.warmth_link__push(public.warmth_link__holders(r.id, 'review'), 'group', r.name, '有人申請加入，等你審核', '/link/social/group=' || r.id, 'join:' || r.id);
    perform public.warmth_link__group_wake(r.id);
    return jsonb_build_object('state', 'wait');
  end if;
  update public.warmth_link_joins set used = used + 1 where code = j.code;
  perform public.warmth_link__enter(r.id, array[me], public.warmth_link__name(me) || ' 透過 ' || public.warmth_link__name(j.by_id) || ' 的邀請加入群聊');
  perform public.warmth_link__act(r.id, me, 'join', me, jsonb_build_object('name', public.warmth_link__name(j.by_id)));
  return jsonb_build_object('state', 'in', 'room', r.id);
end $$;
create or replace function public.warmth_link_join_undo(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid;
begin
  select room_id into rid from public.warmth_link_joins where code = public.warmth_link__join_code(p_code);
  update public.warmth_link_join_queue set state = 'back', done_at = now() where room_id = rid and user_id = me and state = 'wait';
  if found then perform public.warmth_link__wake(public.warmth_link__holders(rid, 'review'), 'group'); end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.warmth_link_join_list(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['review'], false);
begin
  return jsonb_build_object('question', (select question from public.warmth_link_group_rules where room_id = r.id),
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'person', public.warmth_link__pj(q.user_id) || jsonb_build_object('friend', public.warmth_link__is_friend(me, q.user_id), 'remark', coalesce((select remark from public.warmth_link_friends where user_id = me and friend_id = q.user_id), '')),
        'answer', q.answer, 'link', q.code is not null, 'by', case when q.by_id is not null then public.warmth_link__called(me, r.id, q.by_id) else '' end, 'at', q.at) order by q.at), '[]'::jsonb) from public.warmth_link_join_queue q where q.room_id = r.id and q.state = 'wait'),
    'done', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'person', public.warmth_link__pj(q.user_id), 'ok', q.state = 'yes', 'by', case when q.done_by is not null then public.warmth_link__called(me, r.id, q.done_by) else '' end, 'at', q.done_at) order by q.done_at desc), '[]'::jsonb)
      from (select * from public.warmth_link_join_queue where room_id = r.id and state in ('yes', 'no') and done_by is not null order by done_at desc limit 20) q));
end $$;
-- 通過或婉拒。婉拒的人一天之內不能再申請，畫面上只會看到「現在不能加入這個群」
create or replace function public.warmth_link_join_decide(p_id uuid, p_ok boolean, p_ban boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); q public.warmth_link_join_queue; r public.warmth_link_rooms;
begin
  select x.* into q from public.warmth_link_join_queue x join public.warmth_link_members m on m.room_id = x.room_id and m.user_id = me where x.id = p_id;
  if q.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個申請'; end if;
  r := public.warmth_link__group(q.room_id, me, array['review'], true, array[q.user_id]);
  if p_ban and not public.warmth_link__may(r.id, me, 'ban') then raise exception 'LINK_FORBIDDEN: 你在這個群不能加黑名單，請群主幫忙'; end if;
  select * into q from public.warmth_link_join_queue where id = p_id for update;
  if q.state <> 'wait' then return public.warmth_link_join_list(r.id) || '{"late":true}'::jsonb; end if;   -- 別的管理員先處理了
  if p_ok then
    if (select count(*) from public.warmth_link_members where room_id = r.id) >= 50 then raise exception 'LINK_LIMIT: 群已經滿了（50 人），等有人離開再通過'; end if;
    if not exists (select from public.warmth_link_members where room_id = r.id and user_id = q.user_id) then perform public.warmth_link__enter(r.id, array[q.user_id], public.warmth_link__name(q.user_id) || ' 加入群聊'); end if;
    update public.warmth_link_joins set used = used + 1 where code = q.code;
    perform public.warmth_link__push(array[q.user_id], 'group', r.name, '你的申請通過了', '/link/room/' || r.id, 'join-ok:' || r.id);
  end if;
  update public.warmth_link_join_queue set state = case when p_ok then 'yes' else 'no' end, done_by = me, done_at = now() where id = q.id;
  if p_ban and not p_ok then insert into public.warmth_link_bans(room_id, user_id, by_id) values (r.id, q.user_id, me) on conflict do nothing; end if;
  perform public.warmth_link__act(r.id, me, case when p_ok then 'approve' when p_ban then 'ban' else 'decline' end, q.user_id);
  perform public.warmth_link__group_wake(r.id, array[q.user_id]);
  return public.warmth_link_join_list(r.id);
end $$;

-- 群聊邀請卡片：附一個邀請碼。指定了自己的哪一個就用哪一個（只能用一次的不會變成不限次數）；沒指定就沿用還能用的，不然開一個七天的
create or replace function public.warmth_link__card_room(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid; r public.warmth_link_rooms; s text;
begin
  begin rid := (p_card ->> 'id')::uuid; exception when others then rid := null; end;
  select x.* into r from public.warmth_link_rooms x join public.warmth_link_members m on m.room_id = x.id and m.user_id = p_me where x.id = rid and x.kind = 'group';
  if r.parent is not null then select * into r from public.warmth_link_rooms where id = r.parent; end if;
  if r.id is null or not public.warmth_link__may(r.id, p_me, 'invite') then raise exception 'LINK_FORBIDDEN: 你不能邀請別人加入這個群'; end if;
  select code into s from public.warmth_link_joins where room_id = r.id and by_id = p_me and code = public.warmth_link__join_code(p_card ->> 'code') and (expires_at is null or expires_at > now()) and (uses is null or used < uses);
  if s is null then select code into s from public.warmth_link_joins where room_id = r.id and by_id = p_me and uses is null and (expires_at is null or expires_at > now() + interval '2 days') order by expires_at desc nulls first limit 1; end if;
  if s is null then
    perform public.warmth_link__hit(p_me, 'join_link', 20, interval '1 day', '今天建立的邀請連結已經到上限');
    s := public.warmth_link__join_make(p_me, r.id, '', null, 168);
  end if;
  return jsonb_build_object('id', r.id, 'code', s, 'title', r.name, 'sub', (select count(*) from public.warmth_link_members where room_id = r.id) || ' 位成員', 'body', '[群聊邀請] ' || r.name);
end $$;
-- 檢舉一個群：成員用群的編號；還沒加入的人用邀請碼。算在群主身上
create or replace function public.warmth_link__evidence_room(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r public.warmth_link_rooms; j public.warmth_link_joins;
begin
  if p_ref ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    select x.* into r from public.warmth_link_rooms x join public.warmth_link_members m on m.room_id = x.id and m.user_id = p_me where x.id = p_ref::uuid and x.kind = 'group';
    if r.parent is not null then select * into r from public.warmth_link_rooms where id = r.parent; end if;
  else
    select * into j from public.warmth_link_joins where code = public.warmth_link__join_code(p_ref);
    if public.warmth_link__join_state(j, p_me) <> 'gone' then select * into r from public.warmth_link_rooms where id = j.room_id; end if;
  end if;
  if r.id is null or r.owner_id is null then raise exception 'LINK_NOT_FOUND: 找不到這個群'; end if;
  return jsonb_build_object('target', r.owner_id, 'evidence', jsonb_build_object('room', r.id, 'name', r.name, 'intro', (select intro from public.warmth_link_group_rules where room_id = r.id), 'notice', left(r.notice, 200), 'n', (select count(*) from public.warmth_link_members where room_id = r.id)));
end $$;

/* ---------- 公告 ---------- */
create or replace function public.warmth_link_news(p_room uuid, p_before timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, null, false); out jsonb; total integer;
begin
  select coalesce(jsonb_agg(public.warmth_link__news_json(x.w, me) order by (x.w).pin_at is null, (x.w).at desc), '[]'::jsonb), count(*) into out, total from (
    select w from public.warmth_link_news w where w.room_id = r.id and w.gone_at is null and (p_before is null or (w.pin_at is null and w.at < p_before)) order by w.pin_at is null, w.at desc limit 30) x;
  return jsonb_build_object('items', out, 'more', total = 30, 'can', public.warmth_link__may(r.id, me, 'notice'), 'name', r.name);
end $$;
create or replace function public.warmth_link_news_save(p_room uuid, p_id uuid, p_title text, p_body text default '', p_pin boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['notice']); o public.warmth_link_news; t text := public.warmth_link__line(p_title, 40); b text := left(btrim(regexp_replace(coalesce(p_body, ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g'), E' \n\r\t'), 2000); ids uuid[];
begin
  if p_id is null then raise exception 'LINK_BAD: 內容格式不對'; end if;
  if t = '' then raise exception 'LINK_BAD: 公告要有標題'; end if;
  perform public.warmth_link__safe(t || ' ' || b);
  perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
  select * into o from public.warmth_link_news where id = p_id;
  if o.id is not null and o.room_id <> r.id then raise exception 'LINK_NOT_FOUND: 找不到這則公告'; end if;
  if p_pin and o.pin_at is null and (select count(*) from public.warmth_link_news where room_id = r.id and gone_at is null and pin_at is not null and id <> p_id) >= 5 then raise exception 'LINK_LIMIT: 最多置頂 5 則，先取消一則'; end if;
  if o.id is null then
    perform public.warmth_link__hit(me, 'news', 20, interval '1 day', '今天發的公告太多了，明天再發');
    delete from public.warmth_link_news where room_id = r.id and gone_at < now() - interval '30 days';
    delete from public.warmth_link_news where id in (select id from public.warmth_link_news where room_id = r.id and pin_at is null order by at desc offset 199);
    insert into public.warmth_link_news(id, room_id, by_id, title, body, pin_at) values (p_id, r.id, me, t, b, case when p_pin then clock_timestamp() end);
    perform public.warmth_link__sys(r.id, me, public.warmth_link__name(me) || ' 發布了公告「' || t || '」', jsonb_build_object('notice', true, 'news', p_id));
    perform public.warmth_link__act(r.id, me, 'news_new', null, jsonb_build_object('name', t));
    select array_agg(user_id) into ids from public.warmth_link_members where room_id = r.id and user_id <> me;
    if ids is not null then perform public.warmth_link__push(ids, 'group', r.name, '有新的群公告', '/link/room/' || r.id, 'news:' || r.id); end if;
  elsif (o.title, o.body, o.pin_at is not null, o.gone_at is null) is distinct from (t, b, coalesce(p_pin, false), true) then
    update public.warmth_link_news set title = t, body = b, pin_at = case when p_pin then coalesce(pin_at, clock_timestamp()) end, gone_at = null, edited_at = case when (title, body) is distinct from (t, b) then clock_timestamp() else edited_at end where id = p_id;
    perform public.warmth_link__act(r.id, me, 'news_edit', null, jsonb_build_object('name', t));
  end if;
  perform public.warmth_link__notice(r.id);
  perform public.warmth_link__group_wake(r.id);
  return (select public.warmth_link__news_json(n, me) from public.warmth_link_news n where n.id = p_id);
end $$;
create or replace function public.warmth_link_news_drop(p_id uuid, p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o public.warmth_link_news; r public.warmth_link_rooms;
begin
  select x.* into o from public.warmth_link_news x join public.warmth_link_members m on m.room_id = x.room_id and m.user_id = me where x.id = p_id;
  if o.id is null then raise exception 'LINK_NOT_FOUND: 找不到這則公告'; end if;
  r := public.warmth_link__group(o.room_id, me, array['notice']);
  if p_back and o.pin_at is not null and (select count(*) from public.warmth_link_news where room_id = r.id and gone_at is null and pin_at is not null) >= 5 then o.pin_at := null; end if;
  update public.warmth_link_news set gone_at = case when p_back then null else now() end, pin_at = o.pin_at where id = o.id;
  perform public.warmth_link__act(r.id, me, case when p_back then 'news_back' else 'news_drop' end, null, jsonb_build_object('name', o.title));
  perform public.warmth_link__notice(r.id);
  perform public.warmth_link__group_wake(r.id);
  return jsonb_build_object('gone', not p_back);
end $$;
create or replace function public.warmth_link_news_pin(p_id uuid, p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o public.warmth_link_news;
begin
  select x.* into o from public.warmth_link_news x join public.warmth_link_members m on m.room_id = x.room_id and m.user_id = me where x.id = p_id and x.gone_at is null;
  if o.id is null then raise exception 'LINK_NOT_FOUND: 找不到這則公告'; end if;
  return public.warmth_link_news_save(o.room_id, o.id, o.title, o.body, coalesce(p_on, false));
end $$;
create or replace function public.warmth_link_news_read(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid; n integer; total integer := 0;
begin
  for rid in select distinct x.room_id from public.warmth_link_news x join public.warmth_link_members m on m.room_id = x.room_id and m.user_id = me where x.id = any (p_ids[1:50]) order by 1 loop
    insert into public.warmth_link_news_reads(news, user_id) select x.id, me from public.warmth_link_news x where x.room_id = rid and x.id = any (p_ids[1:50]) on conflict do nothing;
    get diagnostics n = row_count; total := total + n;
    if n > 0 then
      perform public.warmth_link__wake(public.warmth_link__holders(rid, 'notice') || me, 'group');   -- 只有看得到「誰讀了」的人需要更新
      perform public.warmth_link__push_off(me, 'news:' || rid);
    end if;
  end loop;
  return jsonb_build_object('read', total);
end $$;
create or replace function public.warmth_link_news_readers(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o public.warmth_link_news;
begin
  select x.* into o from public.warmth_link_news x join public.warmth_link_members m on m.room_id = x.room_id and m.user_id = me where x.id = p_id and x.gone_at is null;
  if o.id is null or not (o.by_id = me or public.warmth_link__may(o.room_id, me, 'notice')) then raise exception 'LINK_NOT_FOUND: 找不到這則公告'; end if;
  return (select jsonb_build_object('read', coalesce(jsonb_agg(q.j order by q.at) filter (where q.at is not null), '[]'::jsonb), 'unread', coalesce(jsonb_agg(q.j order by q.joined_at) filter (where q.at is null), '[]'::jsonb))
    from (select public.warmth_link__pj(m.user_id) || jsonb_build_object('name', public.warmth_link__called(me, o.room_id, m.user_id), 'at', x.at) j, x.at, m.joined_at
      from public.warmth_link_members m left join public.warmth_link_news_reads x on x.news = o.id and x.user_id = m.user_id where m.room_id = o.room_id and m.user_id is distinct from o.by_id) q);
end $$;

/* ---------- 管理記錄 ---------- */
create or replace function public.warmth_link_group_log(p_room uuid, p_before bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['edit', 'review'], false); out jsonb; n integer;
begin
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', a.id, 'act', a.act, 'at', a.at, 'data', a.data,
      'by', case when a.by_id is not null then public.warmth_link__pj(a.by_id) || jsonb_build_object('name', public.warmth_link__called(me, r.id, a.by_id)) end,
      'who', case when a.who_id is not null then jsonb_build_object('id', a.who_id, 'name', public.warmth_link__called(me, r.id, a.who_id)) end)) order by a.id desc), '[]'::jsonb), count(*) into out, n
    from (select * from public.warmth_link_group_acts where room_id = r.id and (p_before is null or id < p_before) order by id desc limit 50) a;
  return jsonb_build_object('items', out, 'more', n = 50);
end $$;

/* ---------- 機器人的規則 ---------- */
create or replace function public.warmth_link_bots(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['bot'], false);
begin
  return jsonb_build_object('welcome', (select welcome from public.warmth_link_group_rules where room_id = r.id),
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'kind', b.kind, 'live', b.live, 'say', b.say, 'words', to_jsonb(b.words), 'exact', b.exact, 'gap', b.gap, 'days', to_jsonb(b.days), 'mins', b.mins, 'tz', b.tz,
        'channel', (select x.id from public.warmth_link_rooms x join public.warmth_link_members m on m.room_id = x.id and m.user_id = me where x.id = b.channel), 'next', b.next_at, 'last', b.last_at) order by b.at, b.id), '[]'::jsonb) from public.warmth_link_bot_rules b where b.room_id = r.id));
end $$;
create or replace function public.warmth_link_bot_save(p_room uuid, p_id uuid, p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms := public.warmth_link__group(p_room, me, array['bot']); o public.warmth_link_bot_rules; b public.warmth_link_bot_rules; d jsonb := coalesce(p_data, '{}'::jsonb);
begin
  if p_id is null or jsonb_typeof(d) <> 'object' then raise exception 'LINK_BAD: 內容格式不對'; end if;
  perform public.warmth_link__hit(me, 'group', 240, interval '10 minutes', '改得太快了，休息一下');
  select * into o from public.warmth_link_bot_rules where id = p_id;
  if o.id is not null and o.room_id <> r.id then raise exception 'LINK_NOT_FOUND: 找不到這條規則'; end if;
  if o.id is null then
    b.id := p_id; b.room_id := r.id; b.kind := d ->> 'kind'; b.live := true; b.say := ''; b.words := '{}'; b.exact := false; b.gap := 60; b.days := '{}'; b.mins := 480; b.tz := 'Asia/Taipei';
    if coalesce(b.kind, '') not in ('reply', 'timer') then raise exception 'LINK_BAD: 沒有這種規則'; end if;
    if (select count(*) from public.warmth_link_bot_rules where room_id = r.id and kind = b.kind) >= (case b.kind when 'reply' then 30 else 10 end) then raise exception 'LINK_LIMIT: 自動回覆最多 30 條，定時公告最多 10 則'; end if;
  else b := o; end if;
  if d ? 'live' then b.live := coalesce((d ->> 'live')::boolean, true); end if;
  if d ? 'say' then b.say := left(btrim(regexp_replace(coalesce(d ->> 'say', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 500); end if;
  if b.say = '' then raise exception 'LINK_BAD: 寫下機器人要說的話'; end if;
  perform public.warmth_link__safe(b.say);
  if b.kind = 'reply' then
    if d ? 'words' then
      if jsonb_typeof(d -> 'words') is distinct from 'array' then raise exception 'LINK_BAD: 內容格式不對'; end if;
      b.words := array(select w from (select public.warmth_link__line(value, 20) w, min(ordinality) n from jsonb_array_elements_text(d -> 'words') with ordinality group by 1) y where w <> '' order by n limit 10);
    end if;
    if cardinality(b.words) = 0 then raise exception 'LINK_BAD: 至少要有一個關鍵字'; end if;
    if d ? 'exact' then b.exact := coalesce((d ->> 'exact')::boolean, false); end if;
    if d ? 'gap' then b.gap := coalesce(public.warmth_link__int(d, 'gap', 0, 86400), b.gap); end if;
  else
    if d ? 'days' then
      if jsonb_typeof(d -> 'days') is distinct from 'array' then raise exception 'LINK_BAD: 內容格式不對'; end if;
      b.days := array(select x::smallint from generate_series(0, 6) x where d -> 'days' @> to_jsonb(x)); if cardinality(b.days) = 7 then b.days := '{}'; end if;
    end if;
    if d ? 'mins' then b.mins := public.warmth_link__int(d, 'mins', 0, 1439); if b.mins is null then raise exception 'LINK_BAD: 選一個時間'; end if; end if;
    if d ? 'tz' then begin perform now() at time zone (d ->> 'tz'); b.tz := left(d ->> 'tz', 60); exception when others then raise exception 'LINK_BAD: 不認得這個時區'; end; end if;
    if d ? 'channel' then b.channel := (select x.id from public.warmth_link_rooms x join public.warmth_link_members m on m.room_id = x.id and m.user_id = me where x.parent = r.id and x.id::text = d ->> 'channel'); end if;
    b.next_at := case when b.live then public.warmth_link__bot_next(b.days, b.mins, b.tz, clock_timestamp()) end;
  end if;
  insert into public.warmth_link_bot_rules(id, room_id, kind, live, say, words, exact, gap, days, mins, tz, channel, next_at, by_id) values (b.id, b.room_id, b.kind, b.live, b.say, b.words, b.exact, b.gap, b.days, b.mins, b.tz, b.channel, b.next_at, me)
    on conflict (id) do update set live = excluded.live, say = excluded.say, words = excluded.words, exact = excluded.exact, gap = excluded.gap, days = excluded.days, mins = excluded.mins, tz = excluded.tz, channel = excluded.channel, next_at = excluded.next_at;
  perform public.warmth_link__act(r.id, me, case when o.id is null then 'bot_new' else 'bot_edit' end, null, jsonb_build_object('kind', b.kind, 'name', left(b.say, 30)));
  perform public.warmth_link__group_wake(r.id);
  return public.warmth_link_bots(r.id);
end $$;
create or replace function public.warmth_link_bot_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_link_bot_rules; r public.warmth_link_rooms;
begin
  select x.* into b from public.warmth_link_bot_rules x join public.warmth_link_members m on m.room_id = x.room_id and m.user_id = me where x.id = p_id;
  if b.id is null then raise exception 'LINK_NOT_FOUND: 找不到這條規則'; end if;
  r := public.warmth_link__group(b.room_id, me, array['bot']);
  delete from public.warmth_link_bot_rules where id = b.id;
  perform public.warmth_link__act(r.id, me, 'bot_drop', null, jsonb_build_object('kind', b.kind, 'name', left(b.say, 30)));
  perform public.warmth_link__group_wake(r.id);
  return public.warmth_link_bots(r.id);
end $$;

/* ---------- 已經上線的「我的群」清單 ---------- */
-- 這幾支會列出（或數）我在的每一個群，頻道也是 kind = 'group'，要把它們排除。只加這一個條件，其餘照原本的定義；加過就跳過
do $$
declare f text; d text;
begin
  foreach f in array array['public.warmth_link_air_list(uuid,bigint)', 'public.warmth_link_isles_list()', 'public.warmth_link_coast_list()', 'public.warmth_link_casebook_peers()', 'public.warmth_link_contacts(jsonb)'] loop
    if to_regprocedure(f) is null then continue; end if;
    d := pg_get_functiondef(to_regprocedure(f));
    if d ~ 'parent.{0,3} is null' then continue; end if;
    execute regexp_replace(d, '(r\.kind ?= ?''group'')', '\1 and r.parent is null', 'g');
  end loop;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_group_rules', 'warmth_link_roles', 'warmth_link_role_members', 'warmth_link_channels', 'warmth_link_channel_roles', 'warmth_link_joins', 'warmth_link_join_queue',
    'warmth_link_bans', 'warmth_link_news', 'warmth_link_news_reads', 'warmth_link_bot_rules', 'warmth_link_group_acts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__every_right', 'warmth_link__rights', 'warmth_link__rank', 'warmth_link__may', 'warmth_link__lead', 'warmth_link__holders', 'warmth_link__hold', 'warmth_link__group', 'warmth_link__group_wake', 'warmth_link__act',
    'warmth_link__called', 'warmth_link__remain', 'warmth_link__channel_sync', 'warmth_link__channel_members', 'warmth_link__group_new', 'warmth_link__heir', 'warmth_link__owner_to', 'warmth_link__fix_owner', 'warmth_link__gag', 'warmth_link__gag_say',
    'warmth_link__plain', 'warmth_link__word', 'warmth_link__speak', 'warmth_link__say_gate', 'warmth_link__guest_gate', 'warmth_link__mini_gate', 'warmth_link__unread', 'warmth_link__bot_say', 'warmth_link__bot_next', 'warmth_link__bot_fire', 'warmth_link__bot_tick', 'warmth_link__bot_hear',
    'warmth_link__channels', 'warmth_link__lobby', 'warmth_link_channels', 'warmth_link_rooms', 'warmth_link__news_json', 'warmth_link_room', 'warmth_link__group_json', 'warmth_link_group', 'warmth_link__notice', 'warmth_link_room_update', 'warmth_link_group_set', 'warmth_link_group_create',
    'warmth_link__enter', 'warmth_link_invite', 'warmth_link_kick', 'warmth_link_remove', 'warmth_link_bans', 'warmth_link_unban', 'warmth_link_hush', 'warmth_link_leave', 'warmth_link_owner_set', 'warmth_link_role_save', 'warmth_link_role_drop',
    'warmth_link_role_order', 'warmth_link_role_give', 'warmth_link_channel_save', 'warmth_link_channel_drop', 'warmth_link_channel_order', 'warmth_link__join_state', 'warmth_link__join_code', 'warmth_link__join_make', 'warmth_link_joins',
    'warmth_link_join_new', 'warmth_link_join_drop', 'warmth_link_join_look', 'warmth_link_join_ask', 'warmth_link_join_undo', 'warmth_link_join_list', 'warmth_link_join_decide', 'warmth_link__card_room', 'warmth_link__evidence_room',
    'warmth_link_news', 'warmth_link_news_save', 'warmth_link_news_drop', 'warmth_link_news_pin', 'warmth_link_news_read', 'warmth_link_news_readers', 'warmth_link_group_log', 'warmth_link_bots', 'warmth_link_bot_save', 'warmth_link_bot_drop']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

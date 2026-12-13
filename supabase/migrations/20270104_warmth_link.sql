-- 餘溫 WARMTH · 聯機好友：用好友碼加真人朋友、聯機聊天、聯機群、一起跟角色聊天
--
-- 在 Supabase 後台 → SQL Editor 整份貼上執行（可以重複執行：只新增，不刪、不改任何既有資料表與資料）。
-- App 端：os/link-api.js（window.WarmthLink）→ os/Link.html。沒套用這份之前，那一頁會顯示「聯機功能還沒開通」。
--
-- 存什麼：
-- * 聯機名片 warmth_link_profiles：一個帳號一張。名片有自己的編號（id，下面叫 pid），其他表一律用 pid，
--   帳號的 auth.users id 只存在名片表裡、不會回傳給任何人；好友碼 code 是 8 碼（去掉 0／1／I／O 的 32 個字）。
-- * 好友申請 requests、好友 friends（兩個方向各一列，各自的備註）、封鎖 blocks。
-- * 聊天室 rooms（direct｜group）、成員 members、訊息 messages、帶進來的角色 guests、紅包與轉帳 packets／claims。
--
-- 權限：每張表都開 RLS、不給任何 policy，也收回 anon／authenticated 的權限；網頁只能經過下面的
-- SECURITY DEFINER 函式（warmth_link_*），函式裡用 auth.uid() 認人，每一支都自己檢查「是不是成員／是不是好友」，
-- 寄件人一律由伺服器填，不採用網頁送來的。
--
-- 訊息種類 kind：text、voice（body 是文字，由收到的人那台裝置唸出來；不上傳音檔）、sticker、image（壓過的 data URL）、
-- redpacket、transfer、bot（成員帶進來的角色說的話，由那位成員的裝置代發，sender 是那位成員）、system（只有伺服器會寫）。
--
-- 紅包、轉帳的錢是 App 裡的遊戲錢包（WARMTH PAY，存在每個人自己的裝置上，不是虹幣、不能儲值也不能提現）：
-- 伺服器只記「這一包有多少、分成幾份、誰領了哪一份」，金額單位是 0.1（amount＝金額×10 的整數）；扣款與入帳在各自的裝置上做。
-- 群紅包的拆法在發出去的當下由伺服器決定（拼手氣／平分），每人領一次；24 小時沒領完，發的人可以把剩下的領回一次。
--
-- 上限：文字 2000 字、圖片 400 KB、表情 100 KB、頭像 200 KB、每人每分鐘 30 則、每天 20 個好友申請、最多 200 位好友、
-- 群最多 50 人、一個人最多當 100 個群的群主、一個聊天室每位成員帶一個角色。
--
-- 錯誤：raise exception，訊息開頭是代碼。LINK_AUTH、LINK_NO_PROFILE、LINK_BAD、LINK_TOO_BIG、LINK_NOT_FOUND、
-- LINK_FORBIDDEN、LINK_NOT_FRIEND、LINK_BLOCKED、LINK_ALREADY、LINK_LIMIT、LINK_RATE、LINK_TOO_LATE、LINK_EXPIRED、LINK_GONE
--
-- 目前沒有檢舉與內容審核：只有封鎖、刪好友、重設好友碼。訊息沒有端對端加密，專案管理者在後台看得到內容。

-- ===================== 資料表 =====================

create table if not exists public.warmth_link_profiles (
  id          uuid primary key default gen_random_uuid(),            -- 名片編號（pid）：聯機功能裡認人用這個
  user_id     uuid not null unique references auth.users(id) on delete cascade,
  code        text not null unique check (code ~ '^[2-9A-HJ-NP-Z]{8}$'),
  nickname    text not null check (char_length(nickname) between 1 and 24),
  avatar      text check (avatar is null or octet_length(avatar) <= 204800),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.warmth_link_requests (
  id          bigint generated always as identity primary key,
  from_id     uuid not null references public.warmth_link_profiles(id) on delete cascade,
  to_id       uuid not null references public.warmth_link_profiles(id) on delete cascade,
  note        text not null default '' check (char_length(note) <= 60),
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'canceled')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  check (from_id <> to_id)
);
create unique index if not exists warmth_link_requests_pending on public.warmth_link_requests(from_id, to_id) where status = 'pending';
create index if not exists warmth_link_requests_to on public.warmth_link_requests(to_id, status, id desc);
create index if not exists warmth_link_requests_from on public.warmth_link_requests(from_id, id desc);

create table if not exists public.warmth_link_friends (
  user_id     uuid not null references public.warmth_link_profiles(id) on delete cascade,
  friend_id   uuid not null references public.warmth_link_profiles(id) on delete cascade,
  remark      text not null default '' check (char_length(remark) <= 24),
  created_at  timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create table if not exists public.warmth_link_blocks (
  user_id     uuid not null references public.warmth_link_profiles(id) on delete cascade,
  blocked_id  uuid not null references public.warmth_link_profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
create index if not exists warmth_link_blocks_rev on public.warmth_link_blocks(blocked_id, user_id);

create table if not exists public.warmth_link_rooms (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('direct', 'group')),
  name         text not null default '' check (char_length(name) <= 30),
  avatar       text check (avatar is null or octet_length(avatar) <= 204800),
  notice       text not null default '' check (char_length(notice) <= 500),
  owner_id     uuid references public.warmth_link_profiles(id) on delete set null,   -- 群主（direct 沒有）
  a_id         uuid references public.warmth_link_profiles(id) on delete cascade,    -- direct：兩個人（a_id < b_id）
  b_id         uuid references public.warmth_link_profiles(id) on delete cascade,
  rev          bigint not null default 1,                                            -- 群資料、成員、角色有變就 +1
  last_id      bigint not null default 0,
  last_at      timestamptz not null default now(),
  last_kind    text not null default '',
  last_text    text not null default '',
  last_sender  uuid,
  created_at   timestamptz not null default now(),
  check ((kind = 'direct') = (a_id is not null and b_id is not null)),
  check (a_id is null or a_id < b_id)
);
create unique index if not exists warmth_link_rooms_direct on public.warmth_link_rooms(a_id, b_id) where kind = 'direct';
create index if not exists warmth_link_rooms_owner on public.warmth_link_rooms(owner_id) where kind = 'group';

create table if not exists public.warmth_link_members (
  room_id            uuid not null references public.warmth_link_rooms(id) on delete cascade,
  user_id            uuid not null references public.warmth_link_profiles(id) on delete cascade,
  nick               text not null default '' check (char_length(nick) <= 24),   -- 我在這個群的暱稱
  muted              boolean not null default false,
  pinned             boolean not null default false,
  last_read_id       bigint not null default 0,
  cleared_before_id  bigint not null default 0,                                   -- 清空聊天記錄：只影響自己看到的
  joined_at          timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id)
);
create index if not exists warmth_link_members_user on public.warmth_link_members(user_id);

create table if not exists public.warmth_link_messages (
  id           bigint generated always as identity primary key,
  room_id      uuid not null references public.warmth_link_rooms(id) on delete cascade,
  sender_id    uuid references public.warmth_link_profiles(id) on delete set null,
  kind         text not null check (kind in ('text', 'voice', 'sticker', 'image', 'redpacket', 'transfer', 'system', 'bot')),
  body         text not null default '' check (char_length(body) <= 2000),
  meta         jsonb not null default '{}'::jsonb check (octet_length(meta::text) <= 450000),
  client_id    text check (client_id is null or char_length(client_id) <= 64),   -- 重送時認得出是同一則
  created_at   timestamptz not null default now(),
  recalled_at  timestamptz
);
create index if not exists warmth_link_messages_room on public.warmth_link_messages(room_id, id);
create index if not exists warmth_link_messages_sender on public.warmth_link_messages(sender_id, created_at);
create unique index if not exists warmth_link_messages_client on public.warmth_link_messages(sender_id, client_id) where client_id is not null;

-- 成員帶進來的角色：只有名字和頭像（人設不上傳）；一個聊天室每位成員一個
create table if not exists public.warmth_link_guests (
  room_id     uuid not null,
  owner_id    uuid not null,
  key         text not null default '' check (char_length(key) <= 40),
  name        text not null check (char_length(name) between 1 and 24),
  avatar      text check (avatar is null or octet_length(avatar) <= 102400),
  last_at     timestamptz,
  created_at  timestamptz not null default now(),
  primary key (room_id, owner_id),
  foreign key (room_id, owner_id) references public.warmth_link_members(room_id, user_id) on delete cascade
);

create table if not exists public.warmth_link_packets (
  id             bigint generated always as identity primary key,
  room_id        uuid not null references public.warmth_link_rooms(id) on delete cascade,
  msg_id         bigint,
  sender_id      uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind           text not null check (kind in ('redpacket', 'transfer')),
  to_id          uuid references public.warmth_link_profiles(id) on delete cascade,   -- 轉帳給誰
  mode           text not null default 'luck' check (mode in ('luck', 'even')),
  total          integer not null check (total between 1 and 2000000),              -- 金額×10
  count          integer not null check (count between 1 and 50),
  shares         integer[] not null,                                                 -- 發出去時就拆好，照領的順序拿
  claimed        integer not null default 0,
  claimed_total  integer not null default 0,
  note           text not null default '' check (char_length(note) <= 40),
  created_at     timestamptz not null default now(),
  expires_at     timestamptz not null default now() + interval '24 hours',
  refunded_at    timestamptz,
  refunded       integer not null default 0
);
create index if not exists warmth_link_packets_sender on public.warmth_link_packets(sender_id) where refunded_at is null;

create table if not exists public.warmth_link_claims (
  packet_id   bigint not null references public.warmth_link_packets(id) on delete cascade,
  user_id     uuid not null references public.warmth_link_profiles(id) on delete cascade,
  amount      integer not null check (amount > 0),
  created_at  timestamptz not null default clock_timestamp(),
  primary key (packet_id, user_id)
);

-- 次數限制用的紀錄（查好友碼、好友申請、重設好友碼）
create table if not exists public.warmth_link_rate (
  user_id  uuid not null references public.warmth_link_profiles(id) on delete cascade,
  what     text not null,
  at       timestamptz not null default clock_timestamp()
);
create index if not exists warmth_link_rate_idx on public.warmth_link_rate(user_id, what, at);

alter table public.warmth_link_profiles enable row level security;
alter table public.warmth_link_requests enable row level security;
alter table public.warmth_link_friends  enable row level security;
alter table public.warmth_link_blocks   enable row level security;
alter table public.warmth_link_rooms    enable row level security;
alter table public.warmth_link_members  enable row level security;
alter table public.warmth_link_messages enable row level security;
alter table public.warmth_link_guests   enable row level security;
alter table public.warmth_link_packets  enable row level security;
alter table public.warmth_link_claims   enable row level security;
alter table public.warmth_link_rate     enable row level security;
revoke all on public.warmth_link_profiles, public.warmth_link_requests, public.warmth_link_friends, public.warmth_link_blocks,
  public.warmth_link_rooms, public.warmth_link_members, public.warmth_link_messages, public.warmth_link_guests,
  public.warmth_link_packets, public.warmth_link_claims, public.warmth_link_rate from public, anon, authenticated;
do $$
declare s text;
begin
  foreach s in array array['warmth_link_requests_id_seq', 'warmth_link_messages_id_seq', 'warmth_link_packets_id_seq'] loop
    if to_regclass('public.' || s) is not null then execute format('revoke all on sequence public.%I from public, anon, authenticated', s); end if;
  end loop;
end $$;

-- ===================== 內部小工具（不給網頁叫） =====================

create or replace function public.warmth_link__uid() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'LINK_AUTH: 請先登入雲端帳號'; end if;
  return v;
end $$;

-- 我的名片編號（還沒有名片就報錯；網頁一打開會先叫 warmth_link_hello 建立）
create or replace function public.warmth_link__me() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from public.warmth_link_profiles where user_id = public.warmth_link__uid();
  if v is null then raise exception 'LINK_NO_PROFILE: 還沒有聯機名片，請先打開「聯機好友」'; end if;
  return v;
end $$;

-- 好友碼：8 碼，32 個不會看錯的字（沒有 0、1、I、O）。亂數來自 gen_random_uuid() 裡完全隨機的 8 個位元組
create or replace function public.warmth_link__code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare a constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; b bytea; s text; i integer;
begin
  loop
    b := uuid_send(gen_random_uuid()); s := '';
    foreach i in array array[0, 1, 2, 3, 4, 5, 10, 11] loop s := s || substr(a, (get_byte(b, i) % 32) + 1, 1); end loop;
    exit when not exists (select 1 from public.warmth_link_profiles where code = s);
  end loop;
  return s;
end $$;

-- 一行的短字（暱稱、備註、群名）：去掉控制字元與頭尾空白
create or replace function public.warmth_link__line(p text, p_max integer) returns text
language sql immutable set search_path = public as $$
  select left(btrim(regexp_replace(coalesce(p, ''), '[\x01-\x1F\x7F]+', ' ', 'g')), p_max)
$$;

-- 圖片只收 data URL（png／jpeg／webp／gif），不收任何網址
create or replace function public.warmth_link__img(p text, p_max integer, p_what text) returns text
language plpgsql immutable set search_path = public as $$
begin
  if p is null or p = '' then return null; end if;
  if octet_length(p) > p_max then raise exception 'LINK_TOO_BIG: %太大了（上限 % KB）', p_what, p_max / 1024; end if;
  if p !~ '^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$' then raise exception 'LINK_BAD: %的格式不對', p_what; end if;
  return p;
end $$;

-- jsonb 裡的整數（不是整數、超出範圍就回 null）
create or replace function public.warmth_link__int(p jsonb, p_key text, p_min integer, p_max integer) returns integer
language plpgsql immutable set search_path = public as $$
declare n numeric;
begin
  if p is null or jsonb_typeof(p -> p_key) is distinct from 'number' then return null; end if;
  n := (p ->> p_key)::numeric;
  if n <> trunc(n) or n < p_min or n > p_max then return null; end if;
  return n::integer;
end $$;

create or replace function public.warmth_link__hit(p_me uuid, p_what text, p_max integer, p_span interval, p_msg text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  delete from public.warmth_link_rate where user_id = p_me and what = p_what and at < clock_timestamp() - interval '2 days';
  select count(*) into n from public.warmth_link_rate where user_id = p_me and what = p_what and at > clock_timestamp() - p_span;
  if n >= p_max then raise exception 'LINK_RATE: %', p_msg; end if;
  insert into public.warmth_link_rate(user_id, what) values (p_me, p_what);
end $$;

create or replace function public.warmth_link__is_friend(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.warmth_link_friends where user_id = a and friend_id = b)
$$;

create or replace function public.warmth_link__is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.warmth_link_blocks where (user_id = a and blocked_id = b) or (user_id = b and blocked_id = a))
$$;

create or replace function public.warmth_link__name(p uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nickname from public.warmth_link_profiles where id = p), '已離開的朋友')
$$;

-- 給別人看的名片：只有編號、暱稱、頭像
create or replace function public.warmth_link__pj(p uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('id', id, 'nickname', nickname, 'avatar', avatar) from public.warmth_link_profiles where id = p),
                  jsonb_build_object('id', p, 'nickname', '已離開的朋友', 'avatar', null, 'gone', true))
$$;

-- 是不是這個聊天室的成員（不是就報錯；聊天室不存在也回同一句，不透露有沒有這個聊天室）
create or replace function public.warmth_link__member(p_room uuid, p_me uuid) returns public.warmth_link_members
language plpgsql stable security definer set search_path = public as $$
declare m public.warmth_link_members;
begin
  select * into m from public.warmth_link_members where room_id = p_room and user_id = p_me;
  if m.room_id is null then raise exception 'LINK_FORBIDDEN: 你不在這個聊天裡'; end if;
  return m;
end $$;

create or replace function public.warmth_link__mj(m public.warmth_link_messages) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('id', m.id, 'room', m.room_id, 'sender', m.sender_id, 'kind', m.kind,
    'body', case when m.recalled_at is null then m.body else '' end,
    'meta', case when m.recalled_at is null then m.meta else '{}'::jsonb end,
    'at', m.created_at, 'recalled', m.recalled_at is not null, 'cid', m.client_id)
$$;

-- 寫進一則訊息，順手更新聊天室的「最後一則」
create or replace function public.warmth_link__post(p_room uuid, p_sender uuid, p_kind text, p_body text, p_meta jsonb, p_client text, p_sum text)
returns public.warmth_link_messages
language plpgsql volatile security definer set search_path = public as $$
declare m public.warmth_link_messages;
begin
  insert into public.warmth_link_messages(room_id, sender_id, kind, body, meta, client_id, created_at)
  values (p_room, p_sender, p_kind, p_body, coalesce(p_meta, '{}'::jsonb), p_client, clock_timestamp())
  returning * into m;
  update public.warmth_link_rooms
     set last_id = m.id, last_at = m.created_at, last_kind = p_kind, last_text = left(coalesce(p_sum, ''), 80), last_sender = p_sender
   where id = p_room;
  return m;
end $$;

-- 系統提示（誰加入、誰離開、改了群名……）；p_bump＝群資料有變，讓大家重新讀一次群資訊
create or replace function public.warmth_link__sys(p_room uuid, p_actor uuid, p_text text, p_meta jsonb default '{}'::jsonb, p_bump boolean default true) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.warmth_link__post(p_room, p_actor, 'system', left(p_text, 200), p_meta, null, left(p_text, 80));
  if p_bump then update public.warmth_link_rooms set rev = rev + 1 where id = p_room; end if;
end $$;

-- 兩個好友的私聊：沒有就建立；有人刪過聊天就把他加回來（之前的記錄他那邊看不到）
create or replace function public.warmth_link__direct_room(p_a uuid, p_b uuid) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare lo uuid := least(p_a, p_b); hi uuid := greatest(p_a, p_b); v uuid; v_last bigint;
begin
  select id, last_id into v, v_last from public.warmth_link_rooms where kind = 'direct' and a_id = lo and b_id = hi;
  if v is null then
    begin
      insert into public.warmth_link_rooms(kind, a_id, b_id) values ('direct', lo, hi) returning id into v;
      v_last := 0;
    exception when unique_violation then
      select id, last_id into v, v_last from public.warmth_link_rooms where kind = 'direct' and a_id = lo and b_id = hi;
    end;
  end if;
  insert into public.warmth_link_members(room_id, user_id, last_read_id, cleared_before_id)
  select v, u, v_last, v_last from unnest(array[p_a, p_b]) u
  on conflict (room_id, user_id) do nothing;
  return v;
end $$;

-- 群主不見了（帳號刪除）→ 最早加入的人接手
create or replace function public.warmth_link__fix_owner(p_room uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare r public.warmth_link_rooms; nx uuid;
begin
  select * into r from public.warmth_link_rooms where id = p_room;
  if r.id is null or r.kind <> 'group' then return; end if;
  if r.owner_id is not null and exists (select 1 from public.warmth_link_members where room_id = p_room and user_id = r.owner_id) then return; end if;
  select user_id into nx from public.warmth_link_members where room_id = p_room order by joined_at, user_id limit 1;
  if nx is null then delete from public.warmth_link_rooms where id = p_room; return; end if;
  update public.warmth_link_rooms set owner_id = nx, rev = rev + 1 where id = p_room;
end $$;

-- 紅包怎麼拆：拼手氣（每份至少 1，也就是 0.1）或平分（除不盡的零頭給前面幾份）
create or replace function public.warmth_link__split(p_total integer, p_count integer, p_mode text) returns integer[]
language plpgsql volatile set search_path = public as $$
declare out integer[] := '{}'; remain integer := p_total; i integer; v integer; mx integer; base integer;
begin
  if p_mode = 'even' then
    base := p_total / p_count;
    for i in 1..p_count loop out := out || (base + case when i <= p_total % p_count then 1 else 0 end); end loop;
    return out;
  end if;
  for i in 1..p_count - 1 loop
    mx := greatest(1, floor(remain::numeric / (p_count - i + 1) * 2)::integer);
    v := 1 + floor(random() * mx)::integer;
    v := least(greatest(v, 1), remain - (p_count - i));
    out := out || v; remain := remain - v;
  end loop;
  return out || remain;
end $$;

-- 我在聊天室裡還沒讀的則數（最多數到 100；系統提示、自己說的、被我封鎖的人說的不算）
create or replace function public.warmth_link__unread(p_room uuid, p_me uuid, p_from bigint) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from (
    select 1 from public.warmth_link_messages m
     where m.room_id = p_room and m.id > p_from and m.kind <> 'system' and m.sender_id is distinct from p_me
       and not exists (select 1 from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = m.sender_id)
     limit 100) x
$$;

-- ===================== 名片與好友碼 =====================

-- 打開「聯機好友」時叫：沒有名片就建立（暱稱、頭像用 App 裡的），有了就原樣回傳（不覆蓋自己改過的）
create or replace function public.warmth_link_hello(p_nick text default null, p_avatar text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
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
  return jsonb_build_object('id', r.id, 'code', r.code, 'nickname', r.nickname, 'avatar', r.avatar, 'created_at', r.created_at);
end $$;

-- 改暱稱／頭像（p_nick 是 null 就不改；p_avatar 是 null 不改、空字串＝拿掉頭像）
create or replace function public.warmth_link_profile_set(p_nick text default null, p_avatar text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); v_nick text; r public.warmth_link_profiles;
begin
  if p_nick is not null then
    v_nick := public.warmth_link__line(p_nick, 24);
    if v_nick = '' then raise exception 'LINK_BAD: 暱稱不能空白'; end if;
    update public.warmth_link_profiles set nickname = v_nick, updated_at = now() where id = me;
  end if;
  if p_avatar is not null then
    update public.warmth_link_profiles set avatar = public.warmth_link__img(p_avatar, 204800, '頭像'), updated_at = now() where id = me;
  end if;
  select * into r from public.warmth_link_profiles where id = me;
  return jsonb_build_object('id', r.id, 'code', r.code, 'nickname', r.nickname, 'avatar', r.avatar, 'created_at', r.created_at);
end $$;

-- 換一組好友碼（舊的馬上失效；一天最多 3 次）
create or replace function public.warmth_link_code_reset() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); v text;
begin
  perform public.warmth_link__hit(me, 'code', 3, interval '1 day', '好友碼一天最多換 3 次');
  v := public.warmth_link__code();
  update public.warmth_link_profiles set code = v, updated_at = now() where id = me;
  return jsonb_build_object('code', v);
end $$;

create or replace function public.warmth_link__code_in(p text) returns text
language sql immutable set search_path = public as $$
  select upper(regexp_replace(coalesce(p, ''), '[^0-9A-Za-z]', '', 'g'))
$$;

-- 用好友碼找人：只回暱稱、頭像、好友碼和「你們現在的關係」。找不到、或對方封鎖了你，都是同一個 found=false
-- （不用 raise：raise 會把次數紀錄一起回滾，就擋不住一個一個亂猜好友碼）
create or replace function public.warmth_link_find(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); v text := public.warmth_link__code_in(p_code); r public.warmth_link_profiles; st text := 'none';
begin
  if v !~ '^[2-9A-HJ-NP-Z]{8}$' then raise exception 'LINK_BAD: 好友碼是 8 個字（英文和數字，沒有 0、1、I、O）'; end if;
  perform public.warmth_link__hit(me, 'find', 40, interval '10 minutes', '查得太頻繁了，等十分鐘再試');
  select * into r from public.warmth_link_profiles where code = v;
  if r.id is null or exists (select 1 from public.warmth_link_blocks where user_id = r.id and blocked_id = me) then
    return jsonb_build_object('found', false);
  end if;
  if r.id = me then st := 'self';
  elsif public.warmth_link__is_friend(me, r.id) then st := 'friend';
  elsif exists (select 1 from public.warmth_link_blocks where user_id = me and blocked_id = r.id) then st := 'blocked';
  elsif exists (select 1 from public.warmth_link_requests where from_id = me and to_id = r.id and status = 'pending') then st := 'pending_out';
  elsif exists (select 1 from public.warmth_link_requests where from_id = r.id and to_id = me and status = 'pending') then st := 'pending_in';
  end if;
  return jsonb_build_object('found', true, 'code', r.code, 'nickname', r.nickname, 'avatar', r.avatar, 'state', st);
end $$;

-- ===================== 好友申請 =====================

create or replace function public.warmth_link__befriend(p_a uuid, p_b uuid) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare na integer; nb integer; v_room uuid;
begin
  select count(*) into na from public.warmth_link_friends where user_id = p_a;
  select count(*) into nb from public.warmth_link_friends where user_id = p_b;
  if na >= 200 then raise exception 'LINK_LIMIT: 好友已經滿了（上限 200 位）'; end if;
  if nb >= 200 then raise exception 'LINK_LIMIT: 對方的好友已經滿了'; end if;
  insert into public.warmth_link_friends(user_id, friend_id) values (p_a, p_b), (p_b, p_a) on conflict do nothing;
  update public.warmth_link_requests set status = 'accepted', decided_at = now()
   where status = 'pending' and ((from_id = p_a and to_id = p_b) or (from_id = p_b and to_id = p_a));
  v_room := public.warmth_link__direct_room(p_a, p_b);
  perform public.warmth_link__sys(v_room, null, '你們已經是聯機好友了，打個招呼吧', '{}'::jsonb, true);
  return v_room;
end $$;

-- 送出好友申請（只能用好友碼）。對方已經先申請你 → 直接成為好友。找不到這個碼回 state=not_found（不 raise，理由同上）
create or replace function public.warmth_link_request(p_code text, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); v text := public.warmth_link__code_in(p_code); t public.warmth_link_profiles; v_note text := public.warmth_link__line(p_note, 60);
begin
  if v !~ '^[2-9A-HJ-NP-Z]{8}$' then raise exception 'LINK_BAD: 好友碼是 8 個字（英文和數字，沒有 0、1、I、O）'; end if;
  perform public.warmth_link__hit(me, 'find', 40, interval '10 minutes', '查得太頻繁了，等十分鐘再試');
  select * into t from public.warmth_link_profiles where code = v;
  if t.id is null then return jsonb_build_object('state', 'not_found'); end if;
  if t.id = me then raise exception 'LINK_BAD: 這是你自己的好友碼'; end if;
  if public.warmth_link__is_friend(me, t.id) then raise exception 'LINK_ALREADY: 你們已經是聯機好友了'; end if;
  if exists (select 1 from public.warmth_link_blocks where user_id = me and blocked_id = t.id) then
    raise exception 'LINK_BLOCKED: 你封鎖了對方，要先解除封鎖才能加好友';
  end if;
  if exists (select 1 from public.warmth_link_requests where from_id = me and to_id = t.id and status = 'pending') then
    return jsonb_build_object('state', 'pending_out');
  end if;
  perform public.warmth_link__hit(me, 'request', 20, interval '1 day', '今天的好友申請已經送滿 20 個了，明天再試');
  -- 對方封鎖了你：看起來跟送出去一樣，但對方不會收到
  if exists (select 1 from public.warmth_link_blocks where user_id = t.id and blocked_id = me) then
    return jsonb_build_object('state', 'pending_out');
  end if;
  if exists (select 1 from public.warmth_link_requests where from_id = t.id and to_id = me and status = 'pending') then
    return jsonb_build_object('state', 'friend', 'room', public.warmth_link__befriend(me, t.id));
  end if;
  insert into public.warmth_link_requests(from_id, to_id, note) values (me, t.id, v_note) on conflict do nothing;
  return jsonb_build_object('state', 'pending_out');
end $$;

-- 新的好友：收到的（等我回覆的）和我送出的（最近 50 個）
create or replace function public.warmth_link_requests() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); a jsonb; b jsonb;
begin
  select coalesce(jsonb_agg(x.j order by x.id desc), '[]'::jsonb) into a from (
    select r.id, jsonb_build_object('id', r.id, 'from', public.warmth_link__pj(r.from_id), 'note', r.note, 'at', r.created_at) j
      from public.warmth_link_requests r
     where r.to_id = me and r.status = 'pending' and not public.warmth_link__is_blocked(me, r.from_id)
     order by r.id desc limit 50) x;
  select coalesce(jsonb_agg(x.j order by x.id desc), '[]'::jsonb) into b from (
    select r.id, jsonb_build_object('id', r.id, 'to', jsonb_build_object('nickname', p.nickname, 'avatar', p.avatar), 'note', r.note,
             'status', case when r.status = 'declined' then 'pending' else r.status end, 'at', r.created_at) j   -- 被婉拒不告訴申請的人
      from public.warmth_link_requests r join public.warmth_link_profiles p on p.id = r.to_id
     where r.from_id = me and r.status in ('pending', 'declined', 'accepted')
     order by r.id desc limit 50) x;
  return jsonb_build_object('incoming', a, 'outgoing', b);
end $$;

-- 回覆好友申請：接受／婉拒（只有收到的人能回）
create or replace function public.warmth_link_respond(p_id bigint, p_accept boolean) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_requests;
begin
  select * into r from public.warmth_link_requests where id = p_id and to_id = me for update;
  if r.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個好友申請'; end if;
  if r.status <> 'pending' then raise exception 'LINK_ALREADY: 這個申請已經處理過了'; end if;
  if not coalesce(p_accept, false) then
    update public.warmth_link_requests set status = 'declined', decided_at = now() where id = r.id;
    return jsonb_build_object('state', 'declined');
  end if;
  if public.warmth_link__is_blocked(me, r.from_id) then raise exception 'LINK_BLOCKED: 你們之間有封鎖，不能加好友'; end if;
  return jsonb_build_object('state', 'friend', 'room', public.warmth_link__befriend(me, r.from_id), 'friend', public.warmth_link__pj(r.from_id));
end $$;

-- 收回我送出的申請
create or replace function public.warmth_link_request_cancel(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  update public.warmth_link_requests set status = 'canceled', decided_at = now() where id = p_id and from_id = me and status in ('pending', 'declined');
  get diagnostics n = row_count;
  return jsonb_build_object('canceled', n);
end $$;

-- ===================== 好友、備註、刪除、封鎖 =====================

create or replace function public.warmth_link_friends() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'remark', f.remark, 'since', f.created_at,
           'room', (select r.id from public.warmth_link_rooms r where r.kind = 'direct' and r.a_id = least(me, p.id) and r.b_id = greatest(me, p.id)))
         order by case when f.remark <> '' then f.remark else p.nickname end), '[]'::jsonb) into out
    from public.warmth_link_friends f join public.warmth_link_profiles p on p.id = f.friend_id
   where f.user_id = me;
  return jsonb_build_object('friends', out);
end $$;

create or replace function public.warmth_link_remark(p_friend uuid, p_remark text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); n integer; v text := public.warmth_link__line(p_remark, 24);
begin
  update public.warmth_link_friends set remark = v where user_id = me and friend_id = p_friend;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'LINK_NOT_FRIEND: 你們不是聯機好友'; end if;
  return jsonb_build_object('remark', v);
end $$;

-- 把私聊從「我的清單」拿掉；兩邊都拿掉了就整個刪除
create or replace function public.warmth_link__drop_direct(p_me uuid, p_other uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from public.warmth_link_rooms where kind = 'direct' and a_id = least(p_me, p_other) and b_id = greatest(p_me, p_other);
  if v is null then return; end if;
  delete from public.warmth_link_members where room_id = v and user_id = p_me;
  if not exists (select 1 from public.warmth_link_members where room_id = v) then delete from public.warmth_link_rooms where id = v;
  else update public.warmth_link_rooms set rev = rev + 1 where id = v; end if;
end $$;

-- 刪除聯機好友：兩邊都不再是好友；聊天從我這邊消失（對方那邊的記錄留著，但不能再傳）
create or replace function public.warmth_link_unfriend(p_friend uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  delete from public.warmth_link_friends where (user_id = me and friend_id = p_friend) or (user_id = p_friend and friend_id = me);
  get diagnostics n = row_count;
  perform public.warmth_link__drop_direct(me, p_friend);
  return jsonb_build_object('removed', n > 0);
end $$;

-- 封鎖：不再是好友、對方加不了你、傳不了訊息；同一個群裡對方說的話你也看不到
create or replace function public.warmth_link_block(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me();
begin
  if p_user is null or p_user = me then raise exception 'LINK_BAD: 不能封鎖自己'; end if;
  if not exists (select 1 from public.warmth_link_profiles where id = p_user) then raise exception 'LINK_NOT_FOUND: 找不到這個人'; end if;
  -- 只能封鎖有過交集的人：好友、同一個聊天室的成員、向你申請過好友的人
  if not (public.warmth_link__is_friend(me, p_user)
       or exists (select 1 from public.warmth_link_members a join public.warmth_link_members b on b.room_id = a.room_id where a.user_id = me and b.user_id = p_user)
       or exists (select 1 from public.warmth_link_rooms r where r.kind = 'direct' and r.a_id = least(me, p_user) and r.b_id = greatest(me, p_user))
       or exists (select 1 from public.warmth_link_requests where from_id = p_user and to_id = me)) then
    raise exception 'LINK_NOT_FOUND: 找不到這個人';
  end if;
  if (select count(*) from public.warmth_link_blocks where user_id = me) >= 500 then raise exception 'LINK_LIMIT: 封鎖名單滿了（上限 500 位）'; end if;
  insert into public.warmth_link_blocks(user_id, blocked_id) values (me, p_user) on conflict do nothing;
  delete from public.warmth_link_friends where (user_id = me and friend_id = p_user) or (user_id = p_user and friend_id = me);
  update public.warmth_link_requests set status = 'canceled', decided_at = now()
   where status = 'pending' and ((from_id = me and to_id = p_user) or (from_id = p_user and to_id = me));
  perform public.warmth_link__drop_direct(me, p_user);
  return jsonb_build_object('blocked', true);
end $$;

create or replace function public.warmth_link_unblock(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  delete from public.warmth_link_blocks where user_id = me and blocked_id = p_user;
  get diagnostics n = row_count;
  return jsonb_build_object('unblocked', n > 0);
end $$;

create or replace function public.warmth_link_blocks() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'at', b.created_at) order by b.created_at desc), '[]'::jsonb) into out
    from public.warmth_link_blocks b join public.warmth_link_profiles p on p.id = b.blocked_id where b.user_id = me;
  return jsonb_build_object('blocks', out);
end $$;

-- ===================== 聊天室 =====================

-- 打開和某位好友的私聊（沒有就建立）
create or replace function public.warmth_link_direct(p_friend uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me();
begin
  if not public.warmth_link__is_friend(me, p_friend) then raise exception 'LINK_NOT_FRIEND: 你們不是聯機好友'; end if;
  if public.warmth_link__is_blocked(me, p_friend) then raise exception 'LINK_BLOCKED: 你們之間有封鎖，不能聊天'; end if;
  return jsonb_build_object('room', public.warmth_link__direct_room(me, p_friend));
end $$;

-- 檢查要拉進群的人：都要是我的好友、彼此沒有封鎖
create or replace function public.warmth_link__invitable(p_me uuid, p_ids uuid[]) returns uuid[]
language plpgsql stable security definer set search_path = public as $$
declare ids uuid[]; u uuid;
begin
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(coalesce(p_ids, '{}'::uuid[])) x where x is not null and x <> p_me;
  foreach u in array ids loop
    if not public.warmth_link__is_friend(p_me, u) or public.warmth_link__is_blocked(p_me, u) then
      raise exception 'LINK_NOT_FRIEND: 只能邀請自己的聯機好友';
    end if;
  end loop;
  return ids;
end $$;

-- 發起聯機群聊：名字＋要拉的好友（至少一位）
create or replace function public.warmth_link_group_create(p_name text, p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); ids uuid[] := public.warmth_link__invitable(me, p_ids); v_name text := public.warmth_link__line(p_name, 30); v uuid; names text;
begin
  if coalesce(array_length(ids, 1), 0) < 1 then raise exception 'LINK_BAD: 至少選一位好友'; end if;
  if array_length(ids, 1) + 1 > 50 then raise exception 'LINK_LIMIT: 一個群最多 50 人'; end if;
  if (select count(*) from public.warmth_link_rooms where kind = 'group' and owner_id = me) >= 100 then
    raise exception 'LINK_LIMIT: 你建立的群已經到上限（100 個）';
  end if;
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

-- 我的聊天室：置頂的在前，再照最後一則的時間
create or replace function public.warmth_link_rooms() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); out jsonb;
begin
  select coalesce(jsonb_agg(x.j order by x.pinned desc, x.last_at desc), '[]'::jsonb) into out from (
    select m.pinned, r.last_at,
      jsonb_build_object('id', r.id, 'kind', r.kind, 'rev', r.rev,
        'name', case when r.kind = 'group' then r.name else '' end,
        'avatar', case when r.kind = 'group' then r.avatar else null end,
        'n', (select count(*) from public.warmth_link_members mm where mm.room_id = r.id),
        'owner', coalesce(r.kind = 'group' and r.owner_id = me, false),
        'muted', m.muted, 'pinned', m.pinned,
        'unread', public.warmth_link__unread(r.id, me, greatest(m.last_read_id, m.cleared_before_id)),
        'last', case when r.last_id > m.cleared_before_id and r.last_id > 0 then jsonb_build_object('id', r.last_id, 'kind', r.last_kind, 'text', r.last_text, 'at', r.last_at,
                  'mine', coalesce(r.last_sender = me, false),
                  'by', case when r.kind = 'group' and r.last_kind <> 'system' and r.last_sender is not null and r.last_sender <> me then
                          coalesce(nullif((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = r.last_sender), ''),
                                   nullif((select mm.nick from public.warmth_link_members mm where mm.room_id = r.id and mm.user_id = r.last_sender), ''),
                                   public.warmth_link__name(r.last_sender)) else '' end)
                else null end,
        'at', r.last_at,
        'peer', case when r.kind = 'direct' then (
            select public.warmth_link__pj(o.id) || jsonb_build_object(
                     'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = o.id), ''),
                     'friend', public.warmth_link__is_friend(me, o.id))
              from (select case when r.a_id = me then r.b_id else r.a_id end as id) o)
          else null end) j
      from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id
     where m.user_id = me) x;
  return jsonb_build_object('rooms', out);
end $$;

-- 聊天室資訊：成員、群主、公告、我的群暱稱、帶進來的角色
create or replace function public.warmth_link_room(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; ms jsonb; gs jsonb; peer uuid;
begin
  mem := public.warmth_link__member(p_room, me);
  perform public.warmth_link__fix_owner(p_room);
  select * into r from public.warmth_link_rooms where id = p_room;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'nick', m.nick, 'joined_at', m.joined_at,
           'me', p.id = me, 'owner', coalesce(p.id = r.owner_id, false),
           'friend', public.warmth_link__is_friend(me, p.id),
           'blocked', exists (select 1 from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = p.id),
           'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = p.id), ''))
         order by coalesce(p.id = r.owner_id, false) desc, m.joined_at, p.id), '[]'::jsonb) into ms
    from public.warmth_link_members m join public.warmth_link_profiles p on p.id = m.user_id where m.room_id = p_room;
  select coalesce(jsonb_agg(jsonb_build_object('owner', g.owner_id, 'key', g.key, 'name', g.name, 'avatar', g.avatar, 'mine', g.owner_id = me) order by g.created_at), '[]'::jsonb) into gs
    from public.warmth_link_guests g where g.room_id = p_room;
  if r.kind = 'direct' then peer := case when r.a_id = me then r.b_id else r.a_id end; end if;
  return jsonb_build_object('id', r.id, 'kind', r.kind, 'rev', r.rev, 'name', r.name, 'avatar', r.avatar, 'notice', r.notice, 'owner', r.owner_id,
    'created_at', r.created_at, 'last_id', r.last_id,
    'me', jsonb_build_object('id', me, 'nick', mem.nick, 'muted', mem.muted, 'pinned', mem.pinned, 'owner', coalesce(r.owner_id = me, false)),
    'members', ms, 'guests', gs,
    'peer', case when peer is null then null else public.warmth_link__pj(peer) || jsonb_build_object(
              'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = peer), ''),
              'friend', public.warmth_link__is_friend(me, peer)) end);
end $$;

-- 改聊天室：群名／群頭像／群公告只有群主能改；我的群暱稱、免打擾、置頂是自己的
create or replace function public.warmth_link_room_update(p_room uuid, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; p jsonb := coalesce(p_patch, '{}'::jsonb); v text;
begin
  mem := public.warmth_link__member(p_room, me);
  if jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 內容格式不對'; end if;
  select * into r from public.warmth_link_rooms where id = p_room for update;
  if p ?| array['name', 'avatar', 'notice'] then
    if r.kind <> 'group' then raise exception 'LINK_BAD: 私聊沒有這些設定'; end if;
    if r.owner_id is distinct from me then raise exception 'LINK_FORBIDDEN: 只有群主可以改群名、群頭像和群公告'; end if;
    if p ? 'name' then
      v := public.warmth_link__line(p ->> 'name', 30);
      if v = '' then raise exception 'LINK_BAD: 群名不能空白'; end if;
      if v <> r.name then
        update public.warmth_link_rooms set name = v where id = p_room;
        perform public.warmth_link__sys(p_room, me, public.warmth_link__name(me) || ' 把群名改成「' || v || '」');
      end if;
    end if;
    if p ? 'avatar' then
      update public.warmth_link_rooms set avatar = public.warmth_link__img(p ->> 'avatar', 204800, '群頭像'), rev = rev + 1 where id = p_room;
    end if;
    if p ? 'notice' then
      v := left(btrim(regexp_replace(coalesce(p ->> 'notice', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), 500);
      if v <> r.notice then
        update public.warmth_link_rooms set notice = v where id = p_room;
        perform public.warmth_link__sys(p_room, me, public.warmth_link__name(me) || case when v = '' then ' 清除了群公告' else ' 更新了群公告' end, jsonb_build_object('notice', true));
      end if;
    end if;
  end if;
  if p ? 'nick' then
    if r.kind <> 'group' then raise exception 'LINK_BAD: 私聊沒有群暱稱'; end if;
    update public.warmth_link_members set nick = public.warmth_link__line(p ->> 'nick', 24) where room_id = p_room and user_id = me;
    update public.warmth_link_rooms set rev = rev + 1 where id = p_room;
  end if;
  if p ? 'muted' then update public.warmth_link_members set muted = coalesce((p ->> 'muted')::boolean, false) where room_id = p_room and user_id = me; end if;
  if p ? 'pinned' then update public.warmth_link_members set pinned = coalesce((p ->> 'pinned')::boolean, false) where room_id = p_room and user_id = me; end if;
  return public.warmth_link_room(p_room);
end $$;

-- 邀請：群成員可以拉自己的好友
create or replace function public.warmth_link_invite(p_room uuid, p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; ids uuid[]; n integer; names text;
begin
  mem := public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;
  if r.kind <> 'group' then raise exception 'LINK_BAD: 私聊不能邀請別人，請發起群聊'; end if;
  ids := public.warmth_link__invitable(me, p_ids);
  select coalesce(array_agg(u), '{}') into ids from unnest(ids) u where not exists (select 1 from public.warmth_link_members where room_id = p_room and user_id = u);
  if coalesce(array_length(ids, 1), 0) = 0 then return jsonb_build_object('added', 0); end if;
  select count(*) into n from public.warmth_link_members where room_id = p_room;
  if n + array_length(ids, 1) > 50 then raise exception 'LINK_LIMIT: 一個群最多 50 人'; end if;
  insert into public.warmth_link_members(room_id, user_id, last_read_id, cleared_before_id) select p_room, u, r.last_id, r.last_id from unnest(ids) u;
  select string_agg(nickname, '、' order by nickname) into names from public.warmth_link_profiles where id = any(ids);
  perform public.warmth_link__sys(p_room, me, public.warmth_link__name(me) || ' 邀請 ' || left(names, 120) || ' 加入群聊');
  return jsonb_build_object('added', array_length(ids, 1));
end $$;

-- 移出：只有群主
create or replace function public.warmth_link_remove(p_room uuid, p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; n integer;
begin
  mem := public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;
  if r.kind <> 'group' then raise exception 'LINK_BAD: 私聊不能移出成員'; end if;
  if r.owner_id is distinct from me then raise exception 'LINK_FORBIDDEN: 只有群主可以移出成員'; end if;
  if p_user = me then raise exception 'LINK_BAD: 群主不能移出自己，請用「退出群聊」'; end if;
  delete from public.warmth_link_members where room_id = p_room and user_id = p_user;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'LINK_NOT_FOUND: 這個人不在群裡'; end if;
  perform public.warmth_link__sys(p_room, me, public.warmth_link__name(p_user) || ' 被移出了群聊');
  return jsonb_build_object('removed', true);
end $$;

-- 退出群聊：群主退出時交給最早加入的人；沒人了就刪掉
create or replace function public.warmth_link_leave(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; nx uuid;
begin
  mem := public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;
  if r.kind <> 'group' then raise exception 'LINK_BAD: 私聊不能退出；不想再聊可以刪除好友'; end if;
  delete from public.warmth_link_members where room_id = p_room and user_id = me;
  select user_id into nx from public.warmth_link_members where room_id = p_room order by joined_at, user_id limit 1;
  if nx is null then
    delete from public.warmth_link_rooms where id = p_room;
    return jsonb_build_object('left', true, 'deleted', true);
  end if;
  if r.owner_id = me then
    update public.warmth_link_rooms set owner_id = nx where id = p_room;
    perform public.warmth_link__sys(p_room, me, public.warmth_link__name(me) || ' 退出了群聊，' || public.warmth_link__name(nx) || ' 成為新的群主');
  else
    perform public.warmth_link__sys(p_room, me, public.warmth_link__name(me) || ' 退出了群聊');
  end if;
  return jsonb_build_object('left', true, 'deleted', false);
end $$;

-- 轉讓群主
create or replace function public.warmth_link_owner_set(p_room uuid, p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms;
begin
  mem := public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;
  if r.kind <> 'group' or r.owner_id is distinct from me then raise exception 'LINK_FORBIDDEN: 只有群主可以轉讓群主'; end if;
  if p_user = me then return jsonb_build_object('owner', me); end if;
  if not exists (select 1 from public.warmth_link_members where room_id = p_room and user_id = p_user) then raise exception 'LINK_NOT_FOUND: 這個人不在群裡'; end if;
  update public.warmth_link_rooms set owner_id = p_user where id = p_room;
  perform public.warmth_link__sys(p_room, me, public.warmth_link__name(p_user) || ' 成為新的群主');
  return jsonb_build_object('owner', p_user);
end $$;

-- ===================== 一起跟角色聊天：帶角色進來 =====================

-- 把自己的一個角色帶進聊天室（只上傳名字和頭像；一個聊天室每人一個，再叫一次＝換一個）
create or replace function public.warmth_link_guest_set(p_room uuid, p_name text, p_avatar text default null, p_key text default '') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; v_name text := public.warmth_link__line(p_name, 24); v_av text; old public.warmth_link_guests;
begin
  mem := public.warmth_link__member(p_room, me);
  if v_name = '' then raise exception 'LINK_BAD: 角色要有名字'; end if;
  v_av := public.warmth_link__img(p_avatar, 102400, '角色頭像');
  perform 1 from public.warmth_link_rooms where id = p_room for update;
  select * into old from public.warmth_link_guests where room_id = p_room and owner_id = me;
  insert into public.warmth_link_guests(room_id, owner_id, key, name, avatar) values (p_room, me, left(coalesce(p_key, ''), 40), v_name, v_av)
  on conflict (room_id, owner_id) do update set key = excluded.key, name = excluded.name, avatar = excluded.avatar;
  if old.room_id is null or old.name <> v_name then
    perform public.warmth_link__sys(p_room, me, public.warmth_link__name(me) || ' 帶了角色「' || v_name || '」進來', jsonb_build_object('guest', true));
  else
    update public.warmth_link_rooms set rev = rev + 1 where id = p_room;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- 讓角色離開（自己帶的；群主也可以請別人帶來的角色離開）
create or replace function public.warmth_link_guest_remove(p_room uuid, p_owner uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; who uuid; g public.warmth_link_guests;
begin
  mem := public.warmth_link__member(p_room, me);
  who := coalesce(p_owner, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;
  if who <> me and r.owner_id is distinct from me then raise exception 'LINK_FORBIDDEN: 只有帶角色來的人或群主可以請角色離開'; end if;
  delete from public.warmth_link_guests where room_id = p_room and owner_id = who returning * into g;
  if g.room_id is null then return jsonb_build_object('removed', false); end if;
  perform public.warmth_link__sys(p_room, me, '角色「' || g.name || '」離開了', jsonb_build_object('guest', true));
  return jsonb_build_object('removed', true);
end $$;

-- ===================== 訊息 =====================

-- 傳訊息。寄件人＝登入的人；紅包／轉帳在這裡建立（meta.amount 是金額×10 的整數）
create or replace function public.warmth_link_send(p_room uuid, p_kind text, p_body text default '', p_meta jsonb default '{}'::jsonb, p_client_id text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; m public.warmth_link_messages;
  k text := lower(btrim(coalesce(p_kind, ''))); body text := coalesce(p_body, ''); meta jsonb := coalesce(p_meta, '{}'::jsonb); o jsonb := '{}'::jsonb;
  cid text := nullif(left(btrim(coalesce(p_client_id, '')), 64), ''); peer uuid; n integer; sm text; g public.warmth_link_guests;
  amt integer; cnt integer; md text; note text; v_to uuid; pk bigint; v_img text; v_name text;
begin
  mem := public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;   -- 同一個聊天室一次寫一則，順序才一致
  if cid is not null then
    select * into m from public.warmth_link_messages where sender_id = me and client_id = cid;
    if m.id is not null then return public.warmth_link__mj(m); end if;   -- 重送：回原本那一則
  end if;
  if jsonb_typeof(meta) <> 'object' then raise exception 'LINK_BAD: 訊息格式不對'; end if;
  if r.kind = 'direct' then
    peer := case when r.a_id = me then r.b_id else r.a_id end;
    if public.warmth_link__is_blocked(me, peer) then raise exception 'LINK_BLOCKED: 你們之間有封鎖，不能傳訊息'; end if;
    if not public.warmth_link__is_friend(me, peer) then raise exception 'LINK_NOT_FRIEND: 你們已經不是聯機好友，不能再傳訊息'; end if;
  end if;
  select count(*) into n from public.warmth_link_messages where sender_id = me and kind <> 'system' and created_at > clock_timestamp() - interval '1 minute';
  if n >= 30 then raise exception 'LINK_RATE: 傳得太快了，休息一下再傳（每分鐘最多 30 則）'; end if;

  if k = 'text' then
    body := btrim(body, E' \n\r\t');
    if body = '' then raise exception 'LINK_BAD: 訊息是空的'; end if;
    if char_length(body) > 2000 then raise exception 'LINK_TOO_BIG: 訊息太長了（上限 2000 字）'; end if;
    sm := body;
  elsif k = 'voice' then
    body := btrim(body, E' \n\r\t');
    if body = '' then raise exception 'LINK_BAD: 語音是空的'; end if;
    if char_length(body) > 500 then raise exception 'LINK_TOO_BIG: 語音太長了（上限 500 字）'; end if;
    o := jsonb_build_object('dur', coalesce(public.warmth_link__int(meta, 'dur', 1, 120), least(60, greatest(1, char_length(body) / 4))));
    sm := '[語音] ' || body;
  elsif k = 'sticker' then
    v_name := public.warmth_link__line(meta ->> 'name', 40);
    if coalesce(meta ->> 'img', '') <> '' then
      o := jsonb_build_object('name', v_name, 'img', public.warmth_link__img(meta ->> 'img', 102400, '表情'));
    elsif coalesce(meta ->> 'id', '') ~ '^[A-Za-z0-9_.:-]{1,60}$' then
      o := jsonb_build_object('name', v_name, 'id', meta ->> 'id');
    else
      raise exception 'LINK_BAD: 表情的格式不對';
    end if;
    body := ''; sm := '[表情]' || case when v_name <> '' then ' ' || v_name else '' end;
  elsif k = 'image' then
    v_img := public.warmth_link__img(meta ->> 'img', 409600, '圖片');
    if v_img is null then raise exception 'LINK_BAD: 沒有圖片'; end if;
    o := jsonb_build_object('img', v_img, 'w', coalesce(public.warmth_link__int(meta, 'w', 1, 8000), 0), 'h', coalesce(public.warmth_link__int(meta, 'h', 1, 8000), 0));
    body := ''; sm := '[圖片]';
  elsif k = 'bot' then
    select * into g from public.warmth_link_guests where room_id = p_room and owner_id = me;
    if g.room_id is null then raise exception 'LINK_FORBIDDEN: 你沒有帶角色進這個聊天'; end if;
    if g.last_at is not null and g.last_at > clock_timestamp() - interval '6 seconds' then raise exception 'LINK_RATE: 角色說得太快了'; end if;
    body := btrim(body, E' \n\r\t');
    if body = '' then raise exception 'LINK_BAD: 訊息是空的'; end if;
    if char_length(body) > 2000 then raise exception 'LINK_TOO_BIG: 訊息太長了（上限 2000 字）'; end if;
    update public.warmth_link_guests set last_at = clock_timestamp() where room_id = p_room and owner_id = me;
    o := jsonb_build_object('name', g.name, 'key', g.key);
    sm := g.name || '：' || body;
  elsif k in ('redpacket', 'transfer') then
    amt := public.warmth_link__int(meta, 'amount', 1, 2000000);
    if amt is null then raise exception 'LINK_BAD: 金額要在 0.1 到 200000 之間'; end if;
    note := public.warmth_link__line(meta ->> 'note', 40);
    if k = 'transfer' then
      cnt := 1; md := 'even';
      if r.kind = 'direct' then v_to := peer;
      else
        begin v_to := (meta ->> 'to')::uuid; exception when others then v_to := null; end;
        if v_to is null or v_to = me or not exists (select 1 from public.warmth_link_members where room_id = p_room and user_id = v_to) then
          raise exception 'LINK_BAD: 請選一位群成員當收款人';
        end if;
      end if;
    else
      md := case when meta ->> 'mode' = 'even' then 'even' else 'luck' end;
      if r.kind = 'direct' then cnt := 1;
      else
        cnt := coalesce(public.warmth_link__int(meta, 'count', 1, 50), 0);
        select count(*) into n from public.warmth_link_members where room_id = p_room;
        if cnt < 1 or cnt > n then raise exception 'LINK_BAD: 紅包個數要在 1 到群人數（%）之間', n; end if;
      end if;
      if amt < cnt then raise exception 'LINK_BAD: 金額太少，每個紅包至少 0.1'; end if;
    end if;
    insert into public.warmth_link_packets(room_id, sender_id, kind, to_id, mode, total, count, shares, note)
    values (p_room, me, k, v_to, md, amt, cnt, public.warmth_link__split(amt, cnt, md), note) returning id into pk;
    o := jsonb_build_object('packet', pk, 'amount', amt, 'count', cnt, 'mode', md, 'note', note) ||
         case when v_to is null then '{}'::jsonb else jsonb_build_object('to', v_to, 'to_name', public.warmth_link__name(v_to)) end;
    body := note;
    sm := case when k = 'transfer' then '[轉帳]' else '[紅包]' end || case when note <> '' then ' ' || note else '' end;
  else
    raise exception 'LINK_BAD: 不支援的訊息種類';
  end if;

  m := public.warmth_link__post(p_room, me, k, body, o, cid, sm);
  if pk is not null then update public.warmth_link_packets set msg_id = m.id where id = pk; end if;
  update public.warmth_link_members set last_read_id = m.id where room_id = p_room and user_id = me;
  return public.warmth_link__mj(m);
end $$;

-- 讀訊息：p_after＝這個編號之後的新訊息（由舊到新）；不給＝最新的一頁；p_before＝往前翻。一次最多 100 則
create or replace function public.warmth_link_messages(p_room uuid, p_after bigint default null, p_before bigint default null, p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  out jsonb; n integer; v_seen bigint;
begin
  mem := public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room;
  if p_after is not null then
    select coalesce(jsonb_agg(public.warmth_link__mj(x) order by x.id), '[]'::jsonb), count(*) into out, n from (
      select m.* from public.warmth_link_messages m
       where m.room_id = p_room and m.id > greatest(p_after, mem.cleared_before_id)
         and (m.kind = 'system' or not exists (select 1 from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id))
       order by m.id asc limit lim + 1) x;
    if n > lim then out := out - lim; end if;
  else
    select coalesce(jsonb_agg(public.warmth_link__mj(x) order by x.id), '[]'::jsonb), count(*) into out, n from (
      select m.* from public.warmth_link_messages m
       where m.room_id = p_room and m.id > mem.cleared_before_id and (p_before is null or m.id < p_before)
         and (m.kind = 'system' or not exists (select 1 from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id))
       order by m.id desc limit lim + 1) x;
    if n > lim then out := out - 0; end if;
  end if;
  if r.kind = 'direct' then
    select last_read_id into v_seen from public.warmth_link_members where room_id = p_room and user_id <> me limit 1;
  end if;
  return jsonb_build_object('messages', out, 'more', n > lim, 'rev', r.rev, 'last_id', r.last_id, 'seen', coalesce(v_seen, 0), 'read', mem.last_read_id);
end $$;

-- 讀到哪裡了
create or replace function public.warmth_link_read(p_room uuid, p_upto bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; v_last bigint; v bigint;
begin
  mem := public.warmth_link__member(p_room, me);
  select last_id into v_last from public.warmth_link_rooms where id = p_room;
  v := greatest(mem.last_read_id, least(coalesce(p_upto, v_last), v_last));
  update public.warmth_link_members set last_read_id = v where room_id = p_room and user_id = me;
  return jsonb_build_object('read', v);
end $$;

-- 撤回自己 2 分鐘內的訊息（紅包、轉帳不能撤回）
create or replace function public.warmth_link_recall(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages; mem public.warmth_link_members;
begin
  select * into m from public.warmth_link_messages where id = p_id and sender_id = me for update;
  if m.id is null then raise exception 'LINK_NOT_FOUND: 找不到這則訊息'; end if;
  mem := public.warmth_link__member(m.room_id, me);
  if m.kind not in ('text', 'voice', 'sticker', 'image', 'bot') then raise exception 'LINK_BAD: 這種訊息不能撤回'; end if;
  if m.recalled_at is not null then return jsonb_build_object('recalled', true); end if;
  if m.created_at < clock_timestamp() - interval '2 minutes' then raise exception 'LINK_TOO_LATE: 超過 2 分鐘，不能撤回了'; end if;
  update public.warmth_link_messages set recalled_at = clock_timestamp(), body = '', meta = '{}'::jsonb where id = m.id;
  perform public.warmth_link__sys(m.room_id, me, public.warmth_link__name(me) || ' 撤回了一則訊息', jsonb_build_object('recall', m.id), false);
  return jsonb_build_object('recalled', true);
end $$;

-- 清空聊天記錄：只清我這邊看到的，別人的不動
create or replace function public.warmth_link_clear(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; v_last bigint;
begin
  mem := public.warmth_link__member(p_room, me);
  select last_id into v_last from public.warmth_link_rooms where id = p_room;
  update public.warmth_link_members set cleared_before_id = v_last, last_read_id = greatest(last_read_id, v_last) where room_id = p_room and user_id = me;
  return jsonb_build_object('cleared', v_last);
end $$;

-- ===================== 紅包、轉帳 =====================

create or replace function public.warmth_link__packet_j(pk public.warmth_link_packets, p_me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', pk.id, 'kind', pk.kind, 'room', pk.room_id, 'sender', pk.sender_id, 'sender_name', public.warmth_link__name(pk.sender_id),
    'to', pk.to_id, 'mode', pk.mode, 'amount', pk.total, 'count', pk.count, 'claimed', pk.claimed, 'claimed_amount', pk.claimed_total, 'note', pk.note,
    'at', pk.created_at, 'expires_at', pk.expires_at, 'expired', pk.refunded_at is not null or pk.expires_at <= clock_timestamp(), 'refunded', pk.refunded_at is not null,
    'mine', (select c.amount from public.warmth_link_claims c where c.packet_id = pk.id and c.user_id = p_me),
    'claims', coalesce((select jsonb_agg(jsonb_build_object('id', c.user_id, 'name', public.warmth_link__name(c.user_id), 'amount', c.amount, 'at', c.created_at) order by c.created_at)
                 from public.warmth_link_claims c where c.packet_id = pk.id), '[]'::jsonb))
$$;

-- 看一個紅包／轉帳：誰領了多少
create or replace function public.warmth_link_packet(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); pk public.warmth_link_packets; mem public.warmth_link_members;
begin
  select * into pk from public.warmth_link_packets where id = p_id;
  if pk.id is null then raise exception 'LINK_FORBIDDEN: 你不在這個聊天裡'; end if;
  mem := public.warmth_link__member(pk.room_id, me);
  return public.warmth_link__packet_j(pk, me);
end $$;

-- 領紅包／收轉帳：每人一次，同時按也只會有一個人拿到同一份。回傳 fresh＝這次才領到（網頁只在 fresh 時入帳）
create or replace function public.warmth_link_packet_claim(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); pk public.warmth_link_packets; mem public.warmth_link_members; r public.warmth_link_rooms; v integer; mine integer;
begin
  select * into pk from public.warmth_link_packets where id = p_id for update;
  if pk.id is null then raise exception 'LINK_FORBIDDEN: 你不在這個聊天裡'; end if;
  mem := public.warmth_link__member(pk.room_id, me);
  select amount into mine from public.warmth_link_claims where packet_id = pk.id and user_id = me;
  if mine is not null then
    return jsonb_build_object('amount', mine, 'fresh', false, 'packet', public.warmth_link__packet_j(pk, me));
  end if;
  select * into r from public.warmth_link_rooms where id = pk.room_id;
  if pk.kind = 'transfer' and pk.to_id is distinct from me then raise exception 'LINK_FORBIDDEN: 這筆轉帳不是給你的'; end if;
  if pk.kind = 'redpacket' and r.kind = 'direct' and pk.sender_id = me then raise exception 'LINK_FORBIDDEN: 這是你發給對方的紅包，等對方領取'; end if;
  if pk.refunded_at is not null or pk.expires_at <= clock_timestamp() then raise exception 'LINK_EXPIRED: 超過 24 小時，已經過期了'; end if;
  if pk.claimed >= pk.count then raise exception 'LINK_GONE: 手慢了，已經被領完了'; end if;
  v := pk.shares[pk.claimed + 1];
  insert into public.warmth_link_claims(packet_id, user_id, amount) values (pk.id, me, v);
  update public.warmth_link_packets set claimed = claimed + 1, claimed_total = claimed_total + v where id = pk.id returning * into pk;
  perform public.warmth_link__sys(pk.room_id, me,
    case when pk.kind = 'transfer' then public.warmth_link__name(me) || ' 收下了 ' || public.warmth_link__name(pk.sender_id) || ' 的轉帳'
         else public.warmth_link__name(me) || ' 領取了 ' || public.warmth_link__name(pk.sender_id) || ' 的紅包' end,
    jsonb_build_object('packet', pk.id), false);
  return jsonb_build_object('amount', v, 'fresh', true, 'packet', public.warmth_link__packet_j(pk, me));
end $$;

-- 領回過期沒領完的：把我發的、超過 24 小時的紅包／轉帳剩下的錢一次回給我（每一包只會回一次）
create or replace function public.warmth_link_packet_refund() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.warmth_link__me(); pk public.warmth_link_packets; total integer := 0; ids bigint[] := '{}';
begin
  for pk in select * from public.warmth_link_packets where sender_id = me and refunded_at is null and expires_at <= clock_timestamp() order by id for update loop
    update public.warmth_link_packets set refunded_at = clock_timestamp(), refunded = pk.total - pk.claimed_total where id = pk.id;
    if pk.total - pk.claimed_total > 0 then
      total := total + (pk.total - pk.claimed_total); ids := ids || pk.id;
    end if;
  end loop;
  return jsonb_build_object('amount', total, 'packets', to_jsonb(ids));
end $$;

-- ===================== 入口的小紅點 =====================

-- 沒讀的訊息（免打擾的聊天室不算）＋等我回覆的好友申請。還沒有名片就都是 0
create or replace function public.warmth_link_badge() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.warmth_link__uid(); me uuid; u integer; q integer;
begin
  select id into me from public.warmth_link_profiles where user_id = v_uid;
  if me is null then return jsonb_build_object('unread', 0, 'requests', 0); end if;
  select coalesce(sum(public.warmth_link__unread(m.room_id, me, greatest(m.last_read_id, m.cleared_before_id))), 0)::integer into u
    from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id
   where m.user_id = me and not m.muted and r.last_id > greatest(m.last_read_id, m.cleared_before_id);
  select count(*)::integer into q from public.warmth_link_requests r where r.to_id = me and r.status = 'pending' and not public.warmth_link__is_blocked(me, r.from_id);
  return jsonb_build_object('unread', u, 'requests', q);
end $$;

-- ===================== 權限：內部小工具誰都不給；warmth_link_* 只給登入的人 =====================

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure::text as sig, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'warmth\_link\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not like 'warmth\_link\_\_%' then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

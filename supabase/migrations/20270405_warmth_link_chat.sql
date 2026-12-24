-- 真人聊天進階：卡片、靜音、撤回、訊息串、轉發、收藏、書籤、提醒、定時、查找、已讀回執。
-- 送訊息的規則全部在 warmth_link__send；warmth_link_send 只是把「我」帶進去，定時訊息和轉發也走同一支。
--
-- 訊息串＝一間藏起來的聊天室：kind 'thread'，parent＝原本的聊天室，thread_of＝從哪一則開始。它沒有自己的成員，
--   看得到原本聊天室的人就看得到（問 warmth_link__seat）。其他函式問的是 warmth_link__member，一律得到「你不在這個聊天裡」，
--   所以聊天列表、群管理、AI 讀取、小程式都碰不到訊息串，不用每一支都記得排除。
-- 合併轉發＝把內容抄一份（warmth_link_bundles），原訊息之後收回也不影響；圖片和檔案每一則只抄一份，沒有人用了每天清掉。
-- 收藏、書籤、提醒只記訊息編號：看的時候才問看不看得到，對方收回之後只剩「原訊息已收回」。
begin;
set local lock_timeout = '5s';

/* ---------- 訊息種類多一種：card ---------- */
do $$ begin
  if not exists (select from pg_constraint where conrelid = 'public.warmth_link_messages'::regclass and conname = 'warmth_link_messages_kind_v2_ck') then
    alter table public.warmth_link_messages add constraint warmth_link_messages_kind_v2_ck
      check (kind in ('text', 'voice', 'sticker', 'image', 'redpacket', 'transfer', 'system', 'bot', 'asset', 'activity', 'card')) not valid;
  end if;
end $$;
alter table public.warmth_link_messages validate constraint warmth_link_messages_kind_v2_ck;
alter table public.warmth_link_messages drop constraint if exists warmth_link_messages_kind_check;

/* ---------- 資料表 ---------- */
alter table public.warmth_link_rooms add column if not exists parent uuid references public.warmth_link_rooms(id) on delete cascade;
alter table public.warmth_link_rooms add column if not exists thread_of bigint references public.warmth_link_messages(id) on delete cascade;
alter table public.warmth_link_rooms add column if not exists gone timestamptz;   -- 已經刪掉、沒有人進得去，內容等 __dust 分批清掉
create index if not exists warmth_link_rooms_gone on public.warmth_link_rooms (gone) where gone is not null;
-- 私聊的一邊走了（解除好友、封鎖）：{走的人: {nickname, avatar, face}}，那一刻的樣子。留著聊天的那一邊之後只看得到這一份，換了名字、照片都不會知道
alter table public.warmth_link_rooms add column if not exists was jsonb;
update public.warmth_link_rooms r set was = (select jsonb_build_object(p.id, jsonb_build_object('nickname', p.nickname, 'avatar', p.avatar, 'face', p.face)) from public.warmth_link_profiles p
    where p.id in (r.a_id, r.b_id) and not exists (select from public.warmth_link_members m where m.room_id = r.id and m.user_id = p.id) limit 1)
  where r.kind = 'direct' and r.was is null and (select count(*) from public.warmth_link_members m where m.room_id = r.id) = 1;
do $$ begin
  if not exists (select from pg_constraint where conrelid = 'public.warmth_link_rooms'::regclass and conname = 'warmth_link_rooms_kind_v2_ck') then
    alter table public.warmth_link_rooms add constraint warmth_link_rooms_kind_v2_ck check (kind in ('direct', 'group', 'thread')) not valid;
    alter table public.warmth_link_rooms add constraint warmth_link_rooms_thread_ck check ((kind = 'thread') = (thread_of is not null) and (kind <> 'thread' or parent is not null)) not valid;
  end if;
end $$;
alter table public.warmth_link_rooms validate constraint warmth_link_rooms_kind_v2_ck;
alter table public.warmth_link_rooms validate constraint warmth_link_rooms_thread_ck;
alter table public.warmth_link_rooms drop constraint if exists warmth_link_rooms_kind_check;
create unique index if not exists warmth_link_rooms_thread on public.warmth_link_rooms (thread_of) where thread_of is not null;
create index if not exists warmth_link_rooms_parent on public.warmth_link_rooms (parent) where parent is not null;

-- 誰在跟這個訊息串、看到哪裡。只是打開看過也會有一列（follow＝false），不會收到通知
create table if not exists public.warmth_link_threads (
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  follow boolean not null default true,
  last_read_id bigint not null default 0,
  primary key (room_id, pid)
);
create index if not exists warmth_link_threads_pid on public.warmth_link_threads (pid) where follow;

-- 圖片與影片的小圖：查找聊天記錄的九宮格用。跟訊息分開放，messages() 不會因此變重
create table if not exists public.warmth_link_thumbs (
  mid bigint primary key references public.warmth_link_messages(id) on delete cascade,
  data text not null check (octet_length(data) <= 24576)
);

-- 收藏：原本只有 (pid, mid)。加上收藏時間、備註；seq 是翻頁用的順序
alter table public.warmth_friend_marks add column if not exists at timestamptz not null default now();
alter table public.warmth_friend_marks add column if not exists note text not null default '' check (char_length(note) <= 200);
alter table public.warmth_friend_marks add column if not exists seq bigint generated always as identity;
create index if not exists warmth_friend_marks_seq on public.warmth_friend_marks (pid, seq desc);

-- 書籤：主題清單和書籤都只屬於自己
create table if not exists public.warmth_link_topics (
  id uuid primary key default gen_random_uuid(),
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  pos integer not null default 0,
  made timestamptz not null default now(),
  unique (pid, name)
);
create table if not exists public.warmth_link_bookmarks (
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  mid bigint not null references public.warmth_link_messages(id) on delete cascade,
  topic uuid references public.warmth_link_topics(id) on delete set null,
  note text not null default '' check (char_length(note) <= 200),
  made timestamptz not null default now(),
  primary key (pid, mid)
);
create index if not exists warmth_link_bookmarks_topic on public.warmth_link_bookmarks (topic) where topic is not null;
create index if not exists warmth_link_bookmarks_mid on public.warmth_link_bookmarks (mid);   -- 刪聊天室、刪帳號時每刪一則訊息都要查一次，沒有索引就是整張表找一遍
create index if not exists warmth_friend_marks_mid on public.warmth_friend_marks (mid);
create index if not exists warmth_friend_activities_invite on public.warmth_friend_activities (invite) where invite is not null;

-- 提醒：一則訊息一個人一個。時間到了變成 due，本人看過才刪
create table if not exists public.warmth_link_reminders (
  id uuid primary key default gen_random_uuid(),
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  mid bigint not null references public.warmth_link_messages(id) on delete cascade,
  due timestamptz not null,
  state text not null default 'wait' check (state in ('wait', 'due')),
  made timestamptz not null default now(),
  unique (pid, mid)
);
create index if not exists warmth_link_reminders_due on public.warmth_link_reminders (due) where state = 'wait';
create index if not exists warmth_link_reminders_mid on public.warmth_link_reminders (mid);

-- 定時訊息：送出去之後這一列就刪掉；送不出去變成 fail，why 是給本人看的原因
create table if not exists public.warmth_link_later (
  id uuid primary key,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  meta jsonb not null default '{}'::jsonb check (octet_length(meta::text) <= 2000),
  due timestamptz not null,
  run_at timestamptz not null,
  tries integer not null default 0,
  state text not null default 'wait' check (state in ('wait', 'fail')),
  why text not null default '',
  made timestamptz not null default now()
);
create index if not exists warmth_link_later_run on public.warmth_link_later (run_at) where state = 'wait';
create index if not exists warmth_link_later_mine on public.warmth_link_later (pid, room_id, due);

-- 合併轉發：一包＝標題加一列一列抄下來的內容。src 是原訊息編號，只用來找抄好的檔案，不給客戶端
create table if not exists public.warmth_link_bundles (
  id uuid primary key default gen_random_uuid(),
  owner uuid references public.warmth_link_profiles(id) on delete set null,
  title text not null,
  n integer not null,
  made timestamptz not null default now()
);
create table if not exists public.warmth_link_bundle_rows (
  bundle uuid not null references public.warmth_link_bundles(id) on delete cascade,
  i integer not null,
  kind text not null,
  name text not null,
  at timestamptz not null,
  body text not null default '',
  meta jsonb not null default '{}'::jsonb,
  child uuid references public.warmth_link_bundles(id),
  src bigint,
  primary key (bundle, i)
);
create index if not exists warmth_link_bundle_rows_child on public.warmth_link_bundle_rows (child) where child is not null;
create index if not exists warmth_link_bundle_rows_src on public.warmth_link_bundle_rows (src) where src is not null;
create table if not exists public.warmth_link_copies (
  src bigint primary key,
  mime text not null,
  data bytea not null check (octet_length(data) between 1 and 5242880),
  made timestamptz not null default now()
);

-- 查找聊天記錄：圖片、檔案那幾類和有網址的文字各有一個小索引，不用翻過整個聊天室
create index if not exists warmth_link_messages_media on public.warmth_link_messages (room_id, id) where kind in ('image', 'asset', 'voice', 'card', 'activity');
create index if not exists warmth_link_messages_url on public.warmth_link_messages (room_id, id) where kind = 'text' and body ~* 'https?://';
create index if not exists warmth_link_messages_merge on public.warmth_link_messages ((meta #>> '{card,id}')) where kind = 'card';

/* ---------- 我在哪裡 ---------- */
-- 我在這個聊天室的位子；訊息串借用原本聊天室的位子。不在裡面回 null（room_id 是空的）
create or replace function public.warmth_link__seat_of(p_room uuid, p_me uuid) returns public.warmth_link_members
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_members; up uuid;
begin
  select * into m from public.warmth_link_members where room_id = p_room and user_id = p_me;
  if m.room_id is not null then return m; end if;
  select parent into up from public.warmth_link_rooms where id = p_room and kind = 'thread';
  if up is null then return null; end if;
  select * into m from public.warmth_link_members where room_id = up and user_id = p_me;
  if m.room_id is null then return null; end if;
  m.room_id := p_room;
  m.pinned := false; m.typing_at := null; m.recording := false;
  m.last_read_id := coalesce((select last_read_id from public.warmth_link_threads where room_id = p_room and pid = p_me), 0);
  return m;
end $$;

create or replace function public.warmth_link__seat(p_room uuid, p_me uuid) returns public.warmth_link_members
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_members := public.warmth_link__seat_of(p_room, p_me);
begin
  if m.room_id is null then raise exception 'LINK_FORBIDDEN: 你不在這個聊天裡'; end if;
  return m;
end $$;

-- 訊息串屬於哪個聊天室；本來就是聊天室就回自己。封鎖、好友、發言權限都看這一間
create or replace function public.warmth_link__top(p_room uuid) returns public.warmth_link_rooms
language sql stable security definer set search_path = '' as $$
  select t.* from public.warmth_link_rooms r join public.warmth_link_rooms t on t.id = case when r.kind = 'thread' then r.parent else r.id end where r.id = p_room
$$;

-- 我現在看不看得到這一則（列表用；單則用 __visible，看不到會丟錯）
create or replace function public.warmth_link__sees(m public.warmth_link_messages, p_me uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select m.recalled_at is null and coalesce((select m.id > s.cleared_before_id from public.warmth_link__seat_of(m.room_id, p_me) s where s.room_id is not null), false)
    and not exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = m.sender_id)
$$;

create or replace function public.warmth_link__visible(mid bigint, me uuid) returns public.warmth_link_messages
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_messages;
begin
  select * into m from public.warmth_link_messages where id = mid;
  if m.id is null or not public.warmth_link__sees(m, me) then raise exception 'LINK_FORBIDDEN: 無法讀取這則訊息'; end if;
  return m;
end $$;

-- 後來才進來的人看不到之前的話。訊息串的編號可能比聊天室最後一則還新，要一起蓋過去
create or replace function public.warmth_link__late_seat() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.cleared_before_id > 0 then
    new.cleared_before_id := greatest(new.cleared_before_id, coalesce((select max(last_id) from public.warmth_link_rooms where parent = new.room_id and kind = 'thread'), 0));
  end if;
  return new;
end $$;
drop trigger if exists warmth_link_late_seat on public.warmth_link_members;
create trigger warmth_link_late_seat before insert on public.warmth_link_members for each row execute function public.warmth_link__late_seat();

-- 一則訊息底下的訊息串：{ id, n, at, who:[最近說話的三個人] }；還沒有人回就是 null
create or replace function public.warmth_link__thread(p_mid bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when c.n > 0 then jsonb_build_object('id', t.id, 'n', c.n, 'at', t.last_at, 'who', w.ids) end
    from public.warmth_link_rooms t
    cross join lateral (select count(*) n from (select from public.warmth_link_messages x where x.room_id = t.id and x.kind <> 'system' and x.recalled_at is null limit 999) y) c
    cross join lateral (select coalesce(jsonb_agg(z.sender_id order by z.last desc), '[]'::jsonb) ids from (
      select y.sender_id, max(y.id) last from (select x.id, x.sender_id from public.warmth_link_messages x where x.room_id = t.id and x.kind <> 'system' and x.recalled_at is null and x.sender_id is not null order by x.id desc limit 40) y
       group by y.sender_id order by 2 desc limit 3) z) w
   where t.thread_of = p_mid
$$;

create or replace function public.warmth_link__mj(m public.warmth_link_messages) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'room', m.room_id, 'sender', m.sender_id, 'kind', m.kind,
    'body', case when m.recalled_at is null then m.body else '' end,
    'meta', case when m.recalled_at is null then m.meta else '{}'::jsonb end,
    'reactions', case when m.recalled_at is null then public.warmth_link__reactions(m.id, public.warmth_link_my_pid()) else '[]'::jsonb end,
    'reply', m.reply_to, 'edited', m.edited_at, 'at', m.created_at, 'recalled', m.recalled_at is not null, 'cid', m.client_id)
    || coalesce((select jsonb_build_object('thread', t) from public.warmth_link__thread(m.id) t where t is not null), '{}'::jsonb)
$$;

/* ---------- 通知 ---------- */
-- 這個人要不要為了誰的訊息響一下：特別關注的人就算免打擾也算；隱藏的聊天、封鎖的人不算（隱藏一位好友只收起跟他的私聊，他在群裡說話照舊）。
-- 群隱藏了，底下的頻道也安靜（免打擾不用看上一層：關掉整個群的時候頻道已經跟著關，之後可以一個一個再打開）。推播、App 裡的提示、圖示上的數字用同一條
create or replace function public.warmth_link__loud(x public.warmth_link_members, p_from uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (f.special or not x.muted) and not (f.hidden and r.kind = 'direct') from public.warmth_link_friends f where f.user_id = x.user_id and f.friend_id = p_from), not x.muted)
      and not exists (select from public.warmth_link_blocks b where b.user_id = x.user_id and b.blocked_id = p_from)
      and not exists (select from public.warmth_link_prefs h where h.user_id = x.user_id and h.key = 'rooms.hidden' and (h.value ? r.id::text or h.value ? r.parent::text))
    from public.warmth_link_rooms r where r.id = x.room_id
$$;

-- 推播只說「誰傳了一則訊息」，不放內容
create or replace function public.warmth_link__sent(m public.warmth_link_messages, p_silent boolean default false) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; ids uuid[]; who text := public.warmth_link__name(m.sender_id);
begin
  if p_silent or m.sender_id is null or m.kind = 'system' then return; end if;
  r := public.warmth_link__top(m.room_id);
  if r.id = m.room_id then
    select array_agg(x.user_id) into ids from public.warmth_link_members x where x.room_id = r.id and x.user_id <> m.sender_id and public.warmth_link__loud(x, m.sender_id);
    perform public.warmth_link__push(ids, 'message', case when r.kind = 'group' then r.name else who end,
      case when r.kind = 'group' then who || ' 傳了一則訊息' else '傳了一則訊息' end, '/link/room/' || r.id, 'room:' || r.id);
  else   -- 訊息串：只通知有在跟的人
    select array_agg(x.user_id) into ids from public.warmth_link_threads f join public.warmth_link_members x on x.room_id = r.id and x.user_id = f.pid
     where f.room_id = m.room_id and f.follow and x.user_id <> m.sender_id and public.warmth_link__loud(x, m.sender_id);
    perform public.warmth_link__push(ids, 'message', case when r.kind = 'group' then r.name else who end,
      case when r.kind = 'group' then who || ' 在訊息串回覆' else '在訊息串回覆你' end, '/link/room/' || r.id || '/' || m.room_id, 'room:' || m.room_id);
  end if;
end $$;

create or replace function public.warmth_link__notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ids uuid[]; what text := 'list';
begin
  case tg_table_name
    when 'warmth_link_profiles' then
      insert into public.warmth_friend_pulse(pid) values(new.id) on conflict do nothing;
    when 'warmth_link_requests' then ids := array[new.from_id, new.to_id];
    when 'warmth_link_friends' then ids := array[coalesce(new.user_id, old.user_id)];
    when 'warmth_link_rooms' then
      ids := array(select user_id from public.warmth_link_members where room_id = case when new.kind = 'thread' then new.parent else new.id end);
      what := 'room';
    when 'warmth_link_members' then
      if tg_op = 'DELETE' then ids := array[old.user_id];
      elsif new.typing_at is distinct from old.typing_at then
        ids := array(select user_id from public.warmth_link_members where room_id = new.room_id and user_id <> new.user_id);
        what := 'typing';
      elsif new.last_read_id is distinct from old.last_read_id or new.delivered_id is distinct from old.delivered_id then
        -- 關掉已讀回執的人看到哪裡，只告訴他自己的其他裝置。
        -- 群組不顯示誰看過了，也只告訴他自己：不然五十人的群每一則訊息，四十九個人各看一次、每次都叫醒全群，一則就是兩千多次
        ids := array(select x.user_id from public.warmth_link_members x join public.warmth_link_rooms r on r.id = x.room_id where x.room_id = new.room_id
          and (x.user_id = new.user_id or (r.kind = 'direct' and (new.delivered_id is distinct from old.delivered_id or public.warmth_link__can(new.user_id, 'receipts')))));
        what := 'read';
      else ids := array[new.user_id]; end if;
  end case;
  if ids is not null then perform public.warmth_link__wake(ids, what); end if;
  return null;
end $$;

-- 未讀：聊天室裡的，加上我在跟的訊息串裡的（聊天列表、角標都用這一支）
create or replace function public.warmth_link__unread(p_room uuid, p_me uuid, p_from bigint) returns integer
language sql stable security definer set search_path = '' as $$
  select least(100, (select count(*) from (
      select from public.warmth_link_messages m
       where m.room_id = p_room and m.id > p_from and m.kind <> 'system' and m.sender_id is distinct from p_me
         and not exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = m.sender_id)
       limit 100) x)
    + (select count(*) from (
      select from public.warmth_link_rooms t join public.warmth_link_threads f on f.room_id = t.id and f.pid = p_me and f.follow
        join public.warmth_link_messages m on m.room_id = t.id and m.id > f.last_read_id
       where t.parent = p_room and t.kind = 'thread' and t.last_id > f.last_read_id and m.kind <> 'system' and m.recalled_at is null and m.sender_id is distinct from p_me
         and not exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = m.sender_id)
       limit 100) y))::integer
$$;

/* ---------- 卡片 ---------- */
-- 每一種卡片一支 warmth_link__card_<種類>(我, 聊天室, 客戶端給的)：檢查權限、自己查名字，回傳要存的東西。
-- 回傳裡的 body 是列表預覽和舊版看到的那一句，例如「[名片] 藍瀨」。
create or replace function public.warmth_link__card(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t text := p_card ->> 't'; o jsonb;
begin
  if jsonb_typeof(p_card) is distinct from 'object' or coalesce(t, '') !~ '^[a-z]{3,12}$' or to_regprocedure('public.warmth_link__card_' || t || '(uuid,uuid,jsonb)') is null then
    raise exception 'LINK_BAD: 這種卡片現在還不能傳'; end if;
  execute format('select public.%I($1, $2, $3)', 'warmth_link__card_' || t) into o using p_me, p_room, p_card;
  if jsonb_typeof(o) is distinct from 'object' then raise exception 'LINK_BAD: 這張卡片沒有東西可以傳'; end if;
  if length(o::text) > 60000 then raise exception 'LINK_TOO_BIG: 這張卡片太大了'; end if;
  return o || jsonb_build_object('t', t);
end $$;

-- 推薦名片：自己的，或好友的（對方要允許別人轉發他的名片）
create or replace function public.warmth_link__card_person(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t uuid; p public.warmth_link_profiles;
begin
  begin t := (p_card ->> 'id')::uuid; exception when others then t := null; end;
  if t is null or (t <> p_me and not public.warmth_link__is_friend(p_me, t)) then raise exception 'LINK_FORBIDDEN: 只能推薦自己或好友的名片'; end if;
  if t <> p_me and not public.warmth_link__can(t, 'card') then raise exception 'LINK_FORBIDDEN: 對方不開放別人推薦自己的名片'; end if;
  select * into p from public.warmth_link_profiles where id = t;
  return jsonb_build_object('id', p.id, 'name', p.nickname, 'handle', p.handle, 'body', '[名片] ' || p.nickname);
end $$;

/* ---------- 合併轉發 ---------- */
-- 抄到清單上的一句話：文字照寫，其他種類寫「[圖片]」這樣的說法
create or replace function public.warmth_link__gist(m public.warmth_link_messages, p_max integer default 40) returns text
language sql stable security definer set search_path = '' as $$
  select left(btrim(regexp_replace(case m.kind
    when 'text' then m.body when 'bot' then m.body when 'card' then m.body
    when 'activity' then m.body when 'system' then m.body
    when 'redpacket' then '[紅包] ' || m.body when 'transfer' then '[轉帳] ' || m.body
    when 'voice' then '[語音] ' || m.body
    when 'sticker' then '[表情] ' || coalesce(m.meta ->> 'name', '')
    when 'image' then '[圖片]'
    when 'asset' then case when m.meta ->> 'mime' like 'audio/%' then '[音訊] ' when m.meta ->> 'mime' like 'video/%' then '[影片] ' when m.meta ->> 'mime' like 'image/%' then '[圖片] ' else '[檔案] ' end || coalesce(m.meta ->> 'name', '')
    else '[訊息]' end, '\s+', ' ', 'g')), p_max)
$$;

create or replace function public.warmth_link__card_merge(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  ids bigint[]; m public.warmth_link_messages; top public.warmth_link_rooms; first_room uuid; b uuid := gen_random_uuid();
  names text[] := '{}'; who text; lines jsonb := '[]'::jsonb; ttl text; kid uuid; info jsonb; bytes bigint := 0; pic text; copy bigint[] := '{}';
begin
  if p_card ? 'from' then   -- 把收到的聊天記錄再轉出去：同一包，不用再抄
    m := public.warmth_link__visible((p_card ->> 'from')::bigint, p_me);
    if m.kind <> 'card' or m.meta #>> '{card,t}' is distinct from 'merge' then raise exception 'LINK_BAD: 這則不是聊天記錄'; end if;
    return (m.meta -> 'card') || jsonb_build_object('body', m.body);
  end if;
  begin
    select array_agg(distinct x::bigint order by x::bigint) into ids from jsonb_array_elements_text(p_card -> 'ids') x;
  exception when others then ids := null; end;
  if coalesce(cardinality(ids), 0) = 0 then raise exception 'LINK_BAD: 請選擇要轉發的訊息'; end if;
  if cardinality(ids) > 100 then raise exception 'LINK_LIMIT: 合併轉發一次最多 100 則'; end if;
  perform public.warmth_link__hit(p_me, 'merge', 60, interval '1 day', '今天合併轉發太多次了，明天再試');
  insert into public.warmth_link_bundles(id, owner, title, n) values (b, p_me, '聊天記錄', cardinality(ids));
  for i in 1 .. cardinality(ids) loop
    m := public.warmth_link__visible(ids[i], p_me);
    if m.kind not in ('text', 'bot', 'voice', 'sticker', 'image', 'asset', 'card') then raise exception 'LINK_BAD: 紅包、轉帳、邀請不能轉發'; end if;
    top := public.warmth_link__top(m.room_id);
    if first_room is null then first_room := top.id; elsif first_room <> top.id then raise exception 'LINK_BAD: 一次只能轉發同一個聊天室的訊息'; end if;
    who := case when m.kind = 'bot' then coalesce(m.meta ->> 'name', 'AI') else public.warmth_link__name(m.sender_id) end;
    if not who = any (names) then names := array_append(names, who); end if;
    kid := null; pic := null;
    info := case m.kind
      when 'voice' then jsonb_build_object('dur', m.meta -> 'dur')
      when 'sticker' then jsonb_build_object('name', m.meta -> 'name', 'id', m.meta -> 'id')
      when 'image' then jsonb_build_object('w', m.meta -> 'w', 'h', m.meta -> 'h')
      when 'asset' then m.meta - 'silent' else '{}'::jsonb end;
    if m.kind = 'card' and m.meta #>> '{card,t}' = 'merge' then
      kid := (m.meta #>> '{card,id}')::uuid;
      info := jsonb_build_object('title', m.meta #> '{card,title}', 'lines', m.meta #> '{card,lines}', 'n', m.meta #> '{card,n}');
    end if;   -- 其他卡片只留那一句話：裡面看不看得到，要問原本的人
    if m.kind in ('image', 'sticker') then pic := m.meta ->> 'img'; end if;
    if (pic is not null or m.kind = 'asset') and not exists (select from public.warmth_link_copies where src = m.id) then
      bytes := bytes + coalesce(case when m.kind = 'asset' then (select octet_length(f.content) from public.warmth_friend_assets f where f.id = m.id) else octet_length(pic) * 3 / 4 end, 0);
      if bytes > 25165824 then raise exception 'LINK_TOO_BIG: 圖片和檔案太多了，分幾次轉發'; end if;
      copy := copy || m.id;
    end if;
    insert into public.warmth_link_bundle_rows(bundle, i, kind, name, at, body, meta, child, src)
    values (b, i, m.kind, who, m.created_at, case when m.kind in ('text', 'bot', 'voice', 'card') then m.body else '' end, jsonb_strip_nulls(info), kid,
      case when pic is not null or m.kind = 'asset' then m.id end);
    if i <= 4 then lines := lines || to_jsonb(who || '：' || public.warmth_link__gist(m, 30)); end if;
  end loop;
  -- 每一則都看過、也放得下，才抄圖片和檔案（也占伺服器空間）：抄到一半才退回，占掉的磁碟不會馬上還
  if bytes > 0 then perform public.warmth_link__fits('database', 0, bytes); end if;
  insert into public.warmth_link_copies(src, mime, data) select x.id, x.meta ->> 'mime', f.content from public.warmth_link_messages x join public.warmth_friend_assets f on f.id = x.id where x.id = any (copy) and x.kind = 'asset' and x.recalled_at is null on conflict (src) do nothing;
  insert into public.warmth_link_copies(src, mime, data) select x.id, substring(x.meta ->> 'img' from '^data:([a-z]+/[a-z]+);'), decode(split_part(x.meta ->> 'img', ',', 2), 'base64') from public.warmth_link_messages x where x.id = any (copy) and x.kind <> 'asset' and x.recalled_at is null on conflict (src) do nothing;
  -- 標題只寫說話的人，不寫聊天室的名字：收到的人不一定在裡面
  ttl := left(case when cardinality(names) = 1 then names[1] || '的聊天記錄' when cardinality(names) = 2 then names[1] || '和' || names[2] || '的聊天記錄' else '群聊的聊天記錄' end, 80);
  update public.warmth_link_bundles x set title = ttl where x.id = b;
  return jsonb_build_object('id', b, 'title', ttl, 'lines', lines, 'n', cardinality(ids), 'body', '[聊天記錄] ' || ttl);
end $$;

-- 打開一包聊天記錄。要先看得到那張卡片；裡面還有一包就把路徑接著給（p_path），每一步都要真的在上一包裡面
create or replace function public.warmth_link__bundle(p_me uuid, p_msg bigint, p_path uuid[]) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_messages := public.warmth_link__visible(p_msg, p_me); b uuid; x uuid;
begin
  if m.kind <> 'card' or m.meta #>> '{card,t}' <> 'merge' then raise exception 'LINK_NOT_FOUND: 找不到這份聊天記錄'; end if;
  if coalesce(cardinality(p_path), 0) > 8 then raise exception 'LINK_BAD: 包太多層了'; end if;
  b := (m.meta #>> '{card,id}')::uuid;
  foreach x in array coalesce(p_path, '{}') loop
    if not exists (select from public.warmth_link_bundle_rows where bundle = b and child = x) then raise exception 'LINK_NOT_FOUND: 找不到這份聊天記錄'; end if;
    b := x;
  end loop;
  return b;
end $$;

create or replace function public.warmth_link_bundle(p_msg bigint, p_path uuid[] default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b uuid := public.warmth_link__bundle(me, p_msg, p_path);
begin
  return (select jsonb_build_object('id', x.id, 'title', x.title, 'n', x.n, 'made', x.made, 'rows', (select coalesce(jsonb_agg(jsonb_build_object(
      'i', r.i, 'kind', r.kind, 'name', r.name, 'at', r.at, 'body', r.body, 'meta', r.meta) || case when r.child is null then '{}'::jsonb else jsonb_build_object('child', r.child) end order by r.i), '[]'::jsonb)
      from public.warmth_link_bundle_rows r where r.bundle = x.id)) from public.warmth_link_bundles x where x.id = b);
end $$;

create or replace function public.warmth_link_bundle_file(p_msg bigint, p_i integer, p_path uuid[] default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b uuid := public.warmth_link__bundle(me, p_msg, p_path); o jsonb;
begin
  perform public.warmth_link__hit(me, 'download', 60, interval '1 minute', '下載太頻繁');
  select jsonb_build_object('mime', c.mime, 'name', coalesce(r.meta ->> 'name', ''), 'data', encode(c.data, 'base64')) into o
    from public.warmth_link_bundle_rows r join public.warmth_link_copies c on c.src = r.src where r.bundle = b and r.i = p_i;
  if o is null then raise exception 'LINK_NOT_FOUND: 找不到這個檔案'; end if;
  return o;
end $$;

/* ---------- 送出 ---------- */
-- 這個人在聊天裡傳過的檔案、影片、錄音加起來多大（撤回的不算）
create index if not exists warmth_link_messages_files on public.warmth_link_messages (sender_id) where kind = 'asset';
create or replace function public.warmth_link__sent_bytes(p_me uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when meta ->> 'size' ~ '^[0-9]{1,9}$' then (meta ->> 'size')::bigint else 0 end), 0)::bigint from public.warmth_link_messages where sender_id = p_me and kind = 'asset' and recalled_at is null;
$$;

create or replace function public.warmth_link__send(p_me uuid, p_room uuid, p_kind text, p_body text, p_meta jsonb, p_client_id text) returns public.warmth_link_messages
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := p_me; mem public.warmth_link_members; r public.warmth_link_rooms; top public.warmth_link_rooms; m public.warmth_link_messages;
  k text := lower(btrim(coalesce(p_kind, ''))); body text := coalesce(p_body, ''); meta jsonb := coalesce(p_meta, '{}'::jsonb); o jsonb := '{}'::jsonb;
  cid text := nullif(left(btrim(coalesce(p_client_id, '')), 64), ''); peer uuid; n integer; sm text; g public.warmth_link_guests;
  ref public.warmth_link_messages; src public.warmth_link_messages; raw bytea; mime text; fname text; thumb text;
  amt integer; cnt integer; md text; note text; v_to uuid; pk bigint; v_img text; v_name text;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text,1));
  -- 同一個聊天室一次寫一則，順序才一致。訊息串先鎖原本的聊天室再鎖自己，每個地方都照這個順序
  top := public.warmth_link__top(p_room);
  if top.id <> p_room then perform 1 from public.warmth_link_rooms where id = top.id for update; end if;
  select * into r from public.warmth_link_rooms where id = p_room for update;
  mem := public.warmth_link__seat(p_room, me);
  if cid is not null then
    select * into m from public.warmth_link_messages where sender_id = me and client_id = cid;
    if m.id is not null and (m.room_id<>p_room or m.id<=mem.cleared_before_id) then raise exception 'LINK_BAD: 訊息編號衝突'; end if;
    if m.id is not null then return m; end if;   -- 重送：回原本那一則
  end if;
  if jsonb_typeof(meta) <> 'object' then raise exception 'LINK_BAD: 訊息格式不對'; end if;
  if top.kind = 'direct' then
    peer := case when top.a_id = me then top.b_id else top.a_id end;
    -- 被封鎖、不再是好友、對方關掉「允許傳訊息」：說的話一樣，不讓人從這裡看出自己被封鎖（封鎖別人的那一邊已經不在這個聊天室）
    if public.warmth_link__is_blocked(me, peer) or not exists(select from public.warmth_link_friends where user_id=peer and friend_id=me and messages_on) then raise exception 'LINK_NOT_FRIEND: 你們目前無法傳訊息'; end if;
  end if;
  if r.kind = 'thread' and k in ('bot', 'redpacket', 'transfer') then raise exception 'LINK_BAD: 訊息串裡不能傳這個，請回到聊天室'; end if;
  -- 時間先算好（多包一層 select）：直接寫 clock_timestamp() 用不到索引，每說一句話就把自己以前說過的全部數一遍，說得越多越慢
  select count(*) into n from public.warmth_link_messages where sender_id = me and kind <> 'system' and created_at > (select clock_timestamp() - interval '1 minute');
  if n >= 30 then raise exception 'LINK_RATE: 傳得太快了，休息一下再傳（每分鐘最多 30 則）'; end if;

  perform public.warmth_link__speak(top.id, me, k, body);   -- 頻道權限、禁言、反垃圾
  perform public.warmth_link__safe(body);
  if meta ? 'reply' then
    ref:=public.warmth_link__visible((meta->>'reply')::bigint,me);
    if ref.room_id<>p_room then raise exception 'LINK_FORBIDDEN: 只能引用本聊天室的訊息'; end if;
  end if;
  if k = 'asset' and meta ? 'copy' then
    -- 轉發檔案：從看得到的那一則直接抄，不用手機下載再上傳
    src := public.warmth_link__visible((meta ->> 'copy')::bigint, me);
    if src.kind <> 'asset' then raise exception 'LINK_BAD: 這則不是檔案'; end if;
    perform public.warmth_link__hit(me, 'copy', 100, interval '1 day', '今天轉發太多檔案了，明天再試');
    select content into raw from public.warmth_friend_assets where id = src.id;
    if raw is null then raise exception 'LINK_GONE: 這個檔案已經不在了'; end if;
    perform public.warmth_link__fits('chat', public.warmth_link__sent_bytes(me), octet_length(raw), '你在聊天裡傳過的檔案滿了（%s MB），撤回一些舊的再傳');
    o := src.meta - 'silent'; mime := o ->> 'mime'; body := ''; sm := public.warmth_link__gist(src, 100);
  elsif k = 'asset' then
    perform public.warmth_link__hit(me,'upload',30,interval '1 day','今日附件已達上限');
    mime:=lower(split_part(meta->>'mime',';',1));
    -- 檔名照原本的字（中文、括號都留），只拿掉路徑符號、控制字元和看不見的方向符號（會把 .exe 倒過來寫）
    fname:=left(btrim(regexp_replace(coalesce(meta->>'name',''), '[\x01-\x1F\x7F/\\:*?"<>|\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]+', '', 'g')),80);
    if coalesce(mime,'') not in ('audio/webm','audio/ogg','audio/mp4','audio/mpeg','video/mp4','video/webm','image/gif','image/png','image/jpeg','image/webp','application/pdf','application/zip','text/plain','text/markdown')
      or coalesce(length(meta->>'data'),0) not between 4 and 6990508 then raise exception 'LINK_BAD: 不支援此附件類型或大小'; end if;
    raw:=decode(meta->>'data','base64');
    if octet_length(raw) not between 1 and 5242880 then raise exception 'LINK_TOO_BIG: 附件上限 5 MB'; end if;
    perform public.warmth_link__fits('chat', public.warmth_link__sent_bytes(me), octet_length(raw), '你在聊天裡傳過的檔案滿了（%s MB），撤回一些舊的再傳');
    o:=jsonb_build_object('name',fname,'mime',mime,'size',octet_length(raw));
    if mime like 'audio/%' then   -- 錄音：秒數、字幕（送出前本人看過的字）
      o := o || jsonb_strip_nulls(jsonb_build_object('rec', case when meta -> 'rec' = 'true'::jsonb then true end, 'dur', public.warmth_link__int(meta, 'dur', 1, 3600)));
      if jsonb_typeof(meta -> 'caption') = 'string' and btrim(meta ->> 'caption') <> '' then
        if char_length(meta ->> 'caption') > 2000 then raise exception 'LINK_TOO_BIG: 字幕太長了（上限 2000 字）'; end if;
        perform public.warmth_link__safe(meta ->> 'caption');
        o := o || jsonb_build_object('caption', btrim(meta ->> 'caption'));
      end if;
    end if;
    body:=''; sm:=case when o -> 'rec' = 'true'::jsonb then '[語音]' when mime like 'audio/%' then '[音訊]' when mime like 'video/%' then '[影片]' when mime='image/gif' then '[GIF]' when mime like 'image/%' then '[圖片]' else '[檔案]' end || case when o ? 'rec' then '' else ' ' || fname end;
  elsif k = 'text' then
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
    v_name := public.warmth_link__line(meta ->> 'name', 40); perform public.warmth_link__safe(v_name);
    if coalesce(meta ->> 'img', '') <> '' then
      o := jsonb_build_object('name', v_name, 'img', public.warmth_link__img(meta ->> 'img', 102400, '表情'));
      perform public.warmth_link__fits('database', 0, octet_length(o ->> 'img'));
    elsif coalesce(meta ->> 'id', '') ~ '^[A-Za-z0-9_.:-]{1,60}$' then
      o := jsonb_build_object('name', v_name, 'id', meta ->> 'id');
    else
      raise exception 'LINK_BAD: 表情的格式不對';
    end if;
    body := ''; sm := '[表情]' || case when v_name <> '' then ' ' || v_name else '' end;
  elsif k = 'image' then
    v_img := public.warmth_link__img(meta ->> 'img', 409600, '圖片');
    if v_img is null then raise exception 'LINK_BAD: 沒有圖片'; end if;
    perform public.warmth_link__hit(me, 'picture', 500, interval '1 day', '今天傳太多圖片了，明天再傳');
    perform public.warmth_link__fits('database', 0, octet_length(v_img));
    o := jsonb_build_object('img', v_img, 'w', coalesce(public.warmth_link__int(meta, 'w', 1, 8000), 0), 'h', coalesce(public.warmth_link__int(meta, 'h', 1, 8000), 0));
    body := ''; sm := '[圖片]';
  elsif k = 'bot' then
    if public.warmth_link__after(p_room) is null or meta->>'epoch' is distinct from r.ai_epoch::text then raise exception 'LINK_FORBIDDEN: AI 授權尚未完成或已變更'; end if;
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
    note := public.warmth_link__line(meta ->> 'note', 40); perform public.warmth_link__safe(note);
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
  elsif k = 'card' then
    -- 卡片：客戶端只給種類和編號，名字、標題、內容由伺服器自己查（warmth_link__card_<種類>）
    o := public.warmth_link__card(me, p_room, meta -> 'card');
    body := left(coalesce(nullif(btrim(o ->> 'body'), ''), '[卡片]'), 200); perform public.warmth_link__safe(body);
    o := jsonb_build_object('card', o - 'body'); sm := body;
  else
    raise exception 'LINK_BAD: 不支援的訊息種類';
  end if;
  if meta -> 'silent' = 'true'::jsonb then o := o || '{"silent":true}'::jsonb; end if;   -- 靜音傳送：對方照樣收到，只是不響、不推播

  m := public.warmth_link__post(p_room, me, k, body, o, cid, sm);
  if ref.id is not null then update public.warmth_link_messages set reply_to=ref.id where id=m.id returning * into m; end if;
  if raw is not null then insert into public.warmth_friend_assets values(m.id,raw); end if;
  if pk is not null then update public.warmth_link_packets set msg_id = m.id where id = pk; end if;
  if k = 'image' or (k = 'asset' and mime ~ '^(image|video)/') then
    thumb := coalesce((select data from public.warmth_link_thumbs where mid = src.id), meta ->> 'thumb');
    if octet_length(thumb) <= 24576 and thumb ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$' then insert into public.warmth_link_thumbs values (m.id, thumb); end if;
  end if;
  if r.kind = 'thread' then
    insert into public.warmth_link_threads(room_id, pid, last_read_id) values (r.id, me, m.id)
    on conflict (room_id, pid) do update set follow = true, last_read_id = greatest(public.warmth_link_threads.last_read_id, excluded.last_read_id);
    -- 聊天室那一則底下的「3 則回覆」要跟著變；列表也看得到有人在說話
    update public.warmth_link_rooms set rev = rev + 1, last_at = m.created_at, last_kind = 'text', last_text = left('[訊息串] ' || coalesce(sm, ''), 80), last_sender = me where id = top.id;
  elsif meta -> 'later' is distinct from 'true'::jsonb then   -- 定時送出的時候本人不一定在看，不能順便標成已讀
    update public.warmth_link_members set last_read_id = m.id where room_id = p_room and user_id = me;
  end if;
  perform public.warmth_link__sent(m, coalesce(m.meta -> 'silent' = 'true'::jsonb, false));
  return m;
end $$;

create or replace function public.warmth_link_send(p_room uuid, p_kind text, p_body text default '', p_meta jsonb default '{}'::jsonb, p_client_id text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  return public.warmth_link__mj(public.warmth_link__send(public.warmth_link__me(), p_room, p_kind, p_body, p_meta, p_client_id));
end $$;

-- 訊息串裡的話收回或改過了：聊天列表如果正好顯示那一則，也要跟著換掉，不能留著原本的字
create or replace function public.warmth_link__top_text(m public.warmth_link_messages, p_text text) returns void
language sql volatile security definer set search_path = '' as $$
  update public.warmth_link_rooms r set rev = r.rev + 1,
      last_text = case when r.last_at = m.created_at and r.last_text like '[訊息串] %' then left('[訊息串] ' || p_text, 80) else r.last_text end
    from public.warmth_link_rooms t where t.id = m.room_id and t.kind = 'thread' and r.id = t.parent
$$;

create or replace function public.warmth_link_recall(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages; top public.warmth_link_rooms;
begin
  -- 跟送出、管理者收回一樣的順序：先鎖聊天室，再動訊息
  select * into m from public.warmth_link_messages where id = p_id and sender_id = me;
  if m.id is null then raise exception 'LINK_NOT_FOUND: 找不到這則訊息'; end if;
  top := public.warmth_link__top(m.room_id);
  perform 1 from public.warmth_link_rooms where id = top.id for update;
  if top.id <> m.room_id then perform 1 from public.warmth_link_rooms where id = m.room_id for update; end if;   -- 訊息串也要先鎖：按表情的人是先鎖訊息串再碰訊息
  select * into m from public.warmth_link_messages where id = p_id and sender_id = me for update;
  if m.id is null then raise exception 'LINK_NOT_FOUND: 找不到這則訊息'; end if;
  perform public.warmth_link__seat(m.room_id, me);
  if m.kind not in ('text', 'voice', 'sticker', 'image', 'bot', 'asset', 'card') and not (m.kind = 'activity' and m.meta ->> 'type' = 'mini') then raise exception 'LINK_BAD: 這種訊息不能撤回'; end if;
  if m.recalled_at is not null then return jsonb_build_object('recalled', true); end if;
  if m.created_at < clock_timestamp() - interval '2 minutes' then raise exception 'LINK_TOO_LATE: 超過 2 分鐘，不能撤回了'; end if;
  update public.warmth_link_messages set recalled_at = clock_timestamp(), body = '', meta = '{}'::jsonb where id = m.id;
  delete from public.warmth_friend_assets where id=m.id;
  delete from public.warmth_link_thumbs where mid=m.id;
  delete from public.warmth_friend_reactions where mid=m.id;
  update public.warmth_link_rooms set pin=case when pin=m.id then null else pin end,rev=rev+1 where id=m.room_id;
  perform public.warmth_link__top_text(m, '撤回了一則訊息');   -- 「幾則回覆」少一則
  perform public.warmth_link__sys(m.room_id, me, public.warmth_link__name(me) || ' 撤回了一則訊息', jsonb_build_object('recall', m.id), false);
  return jsonb_build_object('recalled', true);
end $$;

/* ---------- 讀訊息、已讀、改訊息 ---------- */
create or replace function public.warmth_link_messages(p_room uuid, p_after bigint default null, p_before bigint default null, p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  out jsonb; n integer; v_seen bigint; v_delivered bigint;
begin
  mem := public.warmth_link__seat(p_room, me);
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
    select last_read_id,delivered_id into v_seen,v_delivered from public.warmth_link_members where room_id = p_room and user_id <> me limit 1;
    v_delivered := greatest(v_seen, v_delivered);
    -- 已讀回執是互相的：有一個人關掉，兩邊都只看得到「已送達」
    if not (public.warmth_link__can(me, 'receipts') and public.warmth_link__can(case when r.a_id = me then r.b_id else r.a_id end, 'receipts')) then v_seen := 0; end if;
  end if;
  return jsonb_build_object('messages', out, 'more', n > lim, 'rev', r.rev, 'last_id', r.last_id, 'seen', coalesce(v_seen, 0), 'read', mem.last_read_id,
    'delivered',greatest(0,v_seen,v_delivered),'cleared',mem.cleared_before_id);
end $$;

-- 看到哪裡了。p_upto 不給＝整個聊天室標成已讀，跟著的訊息串一起算
create or replace function public.warmth_link_read(p_room uuid, p_upto bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members := public.warmth_link__seat(p_room, me); r public.warmth_link_rooms; v bigint;
begin
  select * into r from public.warmth_link_rooms where id = p_room;
  v := greatest(mem.last_read_id, least(coalesce(p_upto, r.last_id), r.last_id));
  if r.kind = 'thread' then
    insert into public.warmth_link_threads(room_id, pid, follow, last_read_id) values (p_room, me, false, v)
    on conflict (room_id, pid) do update set last_read_id = greatest(public.warmth_link_threads.last_read_id, excluded.last_read_id) returning last_read_id into v;
    if v > mem.last_read_id then perform public.warmth_link__wake(array[me], 'read'); end if;   -- 自己的其他裝置、聊天列表
  else
    update public.warmth_link_members set last_read_id = greatest(last_read_id,v)
     where room_id = p_room and user_id = me and last_read_id < v;
    select last_read_id into v from public.warmth_link_members where room_id=p_room and user_id=me;
    if p_upto is null then
      update public.warmth_link_threads f set last_read_id = t.last_id from public.warmth_link_rooms t
       where t.id = f.room_id and t.parent = p_room and t.kind = 'thread' and f.pid = me and f.last_read_id < t.last_id;
      if found then perform public.warmth_link__wake(array[me], 'read'); end if;
    end if;
  end if;
  perform public.warmth_link__push_off(me, 'room:' || p_room);   -- 還沒送出的推播：已經看到了就不用再響
  return jsonb_build_object('read', v);
end $$;

create or replace function public.warmth_link_changes(p_room uuid, p_ids bigint[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); a public.warmth_link_members := public.warmth_link__seat(p_room, me);
begin
  return (select coalesce(jsonb_object_agg(m.id, jsonb_build_object('reactions', public.warmth_link__reactions(m.id, me))
      || case when m.edited_at is null then '{}'::jsonb else jsonb_build_object('edited', m.edited_at, 'body', m.body) end
      || coalesce((select jsonb_build_object('thread', t) from public.warmth_link__thread(m.id) t where t is not null), '{}'::jsonb)), '{}')
    from public.warmth_link_messages m where m.room_id = p_room and m.id = any (p_ids[1:100]) and m.id > a.cleared_before_id
      and m.recalled_at is null and (m.kind = 'system' or not exists (select from public.warmth_link_blocks where user_id = me and blocked_id = m.sender_id)));   -- 跟 messages() 給的一致：少給的那一則，畫面會當成收回
end $$;

-- 清空聊天記錄：只影響自己。訊息串的編號可能比聊天室最後一則新，一起清
create or replace function public.warmth_link_clear(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members := public.warmth_link__member(p_room, me); v_last bigint;
begin
  select greatest(r.last_id, coalesce((select max(t.last_id) from public.warmth_link_rooms t where t.parent = r.id and t.kind = 'thread'), 0)) into v_last from public.warmth_link_rooms r where r.id = p_room;
  update public.warmth_link_members set cleared_before_id = v_last, last_read_id = greatest(last_read_id, v_last) where room_id = p_room and user_id = me;
  update public.warmth_link_threads f set last_read_id = greatest(f.last_read_id, v_last) from public.warmth_link_rooms t where t.id = f.room_id and t.parent = p_room and f.pid = me;
  return jsonb_build_object('cleared', v_last);
end $$;

create or replace function public.warmth_link_react(p_id bigint, p_emoji text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages := public.warmth_link__visible(p_id, me); r public.warmth_link_rooms := public.warmth_link__top(m.room_id);
begin
  perform 1 from public.warmth_link_rooms where id = m.room_id for update;
  m := public.warmth_link__visible(p_id,me);
  if m.kind in ('system','activity') or public.warmth_link__is_blocked(me,m.sender_id) or
      (r.kind='direct' and not exists(select from public.warmth_link_friends
       where user_id=case when r.a_id=me then r.b_id else r.a_id end and friend_id=me and messages_on)) then
    raise exception 'LINK_FORBIDDEN: 無法回應這則訊息';
  end if;
  perform public.warmth_link__hit(me,'react',40,interval '1 minute','操作太頻繁');
  if p_emoji is null then
    delete from public.warmth_friend_reactions where pid=me and mid=p_id;
  elsif p_emoji in ('👍','❤️','😂','😮','😢','🙏') then
    insert into public.warmth_friend_reactions values (p_id,me,p_emoji)
    on conflict (mid,pid) do update set emoji=excluded.emoji;
  else raise exception 'LINK_BAD: 無效表情'; end if;
  update public.warmth_link_rooms set rev=rev+1 where id=m.room_id;
  return public.warmth_link__reactions(p_id,me);
end $$;

create or replace function public.warmth_link_manage(p_id bigint, p_action text, p_body text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages := public.warmth_link__visible(p_id, me); r public.warmth_link_rooms; top public.warmth_link_rooms := public.warmth_link__top(m.room_id);
begin
  if p_action='get' then return public.warmth_link__mj(m); end if;
  perform public.warmth_link__hit(me,'manage',40,interval '1 minute','操作太頻繁');
  if top.id<>m.room_id then perform 1 from public.warmth_link_rooms where id=top.id for update; end if;   -- 先鎖聊天室再鎖訊息串
  select * into r from public.warmth_link_rooms where id=m.room_id for update;
  if p_action='save' then
    perform public.warmth_link__favor(me, m.id);
  elsif p_action='unsave' then
    delete from public.warmth_friend_marks where pid=me and mid=m.id;
  elsif p_action='pin' and (r.owner_id=me or (r.kind='direct' and public.warmth_link__is_friend(r.a_id,r.b_id))) then
    update public.warmth_link_rooms set pin=case when pin=m.id then null else m.id end,rev=rev+1 where id=m.room_id;
  elsif p_action='edit' and m.kind='text' and m.sender_id=me and length(btrim(p_body)) between 1 and 2000
    and (top.kind='group' or exists(select from public.warmth_link_friends where user_id=case when top.a_id=me then top.b_id else top.a_id end and friend_id=me and messages_on)) then
    perform public.warmth_link__safe(p_body);
    update public.warmth_link_messages set body=btrim(p_body),edited_at=now() where id=m.id and recalled_at is null returning * into m;
    if not found then raise exception 'LINK_GONE: 訊息已撤回'; end if;
    update public.warmth_link_rooms set last_text=case when last_id=m.id then left(m.body,80) else last_text end,
      rev=rev+1 where id=m.room_id;
    perform public.warmth_link__top_text(m, m.body);
  else raise exception 'LINK_FORBIDDEN: 無法操作這則訊息'; end if;
  return public.warmth_link__mj(m);
end $$;

/* ---------- 訊息串 ---------- */
-- 打開一則訊息的訊息串；還沒有就開一間（沒有人回之前，聊天室裡看不到）
create or replace function public.warmth_link_thread(p_msg bigint default null, p_room uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages; r public.warmth_link_rooms; t public.warmth_link_rooms; f public.warmth_link_threads;
begin
  if p_room is not null then
    perform public.warmth_link__seat(p_room, me);
    select * into t from public.warmth_link_rooms where id = p_room and kind = 'thread';
    if t.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個訊息串'; end if;
  else
    m := public.warmth_link__visible(p_msg, me);
    select * into r from public.warmth_link_rooms where id = m.room_id;
    if r.kind = 'thread' or m.kind = 'system' then raise exception 'LINK_BAD: 這則不能開訊息串'; end if;
    select * into t from public.warmth_link_rooms where thread_of = m.id;
    if t.id is null then
      perform public.warmth_link__hit(me, 'thread', 60, interval '1 hour', '開太多訊息串了，等一下再試');
      if r.kind = 'direct' and not public.warmth_link__is_friend(r.a_id, r.b_id) then raise exception 'LINK_NOT_FRIEND: 你們現在不是好友'; end if;
      insert into public.warmth_link_rooms(kind, parent, thread_of) values ('thread', r.id, m.id) on conflict (thread_of) where thread_of is not null do nothing;
      select * into t from public.warmth_link_rooms where thread_of = m.id;
      -- 私聊兩個人都算在跟；群裡先只有寫原訊息的人，回過話的人會自己加進來
      insert into public.warmth_link_threads(room_id, pid) select t.id, x.user_id from public.warmth_link_members x
       where x.room_id = r.id and (r.kind = 'direct' or x.user_id = m.sender_id) on conflict do nothing;
    end if;
  end if;
  select * into f from public.warmth_link_threads where room_id = t.id and pid = me;
  select * into m from public.warmth_link_messages where id = t.thread_of;
  return jsonb_build_object('id', t.id, 'parent', t.parent, 'of', t.thread_of, 'rev', t.rev, 'last_id', t.last_id, 'follow', coalesce(f.follow, false), 'read', coalesce(f.last_read_id, 0),
    'root', case when public.warmth_link__sees(m, me) then public.warmth_link__mj(m) end);
end $$;

create or replace function public.warmth_link_follow(p_room uuid, p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_rooms;
begin
  perform public.warmth_link__seat(p_room, me);
  select * into t from public.warmth_link_rooms where id = p_room and kind = 'thread';
  if t.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個訊息串'; end if;
  insert into public.warmth_link_threads(room_id, pid, follow, last_read_id) values (p_room, me, p_on, t.last_id)
  on conflict (room_id, pid) do update set follow = p_on;
  return jsonb_build_object('follow', p_on);
end $$;

-- 聊天室裡的訊息串，最近有人說話的在前面
create or replace function public.warmth_link_threads(p_room uuid, p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members := public.warmth_link__member(p_room, me);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'of', q.thread_of, 'at', q.last_at, 'follow', q.follow, 'thread', q.info,
      'unread', case when q.follow then public.warmth_link__thread_unread(q.id, me) else 0 end,
      'last', case when q.last_sender is null or not public.warmth_link__is_blocked(me, q.last_sender) then jsonb_build_object('who', public.warmth_link__called(me, p_room, q.last_sender), 'mine', coalesce(q.last_sender = me, false), 'text', q.last_text) end,
      'root', case when public.warmth_link__sees(q.root, me) then jsonb_build_object('who', case when (q.root).kind = 'bot' then (q.root).meta ->> 'name' else public.warmth_link__called(me, p_room, (q.root).sender_id) end,
        'sender', (q.root).sender_id, 'mine', coalesce((q.root).sender_id = me, false), 'text', public.warmth_link__gist(q.root, 60), 'at', (q.root).created_at) end) order by q.last_at desc), '[]'::jsonb)
    from (select t.id, t.thread_of, t.last_at, t.last_text, t.last_sender, coalesce(f.follow, false) follow, public.warmth_link__thread(t.thread_of) info, m root
            from public.warmth_link_rooms t join public.warmth_link_messages m on m.id = t.thread_of left join public.warmth_link_threads f on f.room_id = t.id and f.pid = me
           where t.parent = p_room and t.kind = 'thread' and t.last_id > mem.cleared_before_id and (p_before is null or t.last_at < p_before)
           order by t.last_at desc limit 40) q where q.info is not null);
end $$;

create or replace function public.warmth_link__thread_unread(p_thread uuid, p_me uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from (select from public.warmth_link_messages m where m.room_id = p_thread and m.kind <> 'system' and m.recalled_at is null and m.sender_id is distinct from p_me
     and m.id > coalesce((select last_read_id from public.warmth_link_threads where room_id = p_thread and pid = p_me), 0)
     and not exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = m.sender_id) limit 100) x
$$;

/* ---------- 清單用的簡短版 ---------- */
-- 我怎麼叫這個人：備註 → 群裡的暱稱 → 名片上的名字
-- 已經走掉的那一邊當時的 {nickname, avatar, face}；人還在（或本來就是群）就是 null，用現在的
create or replace function public.warmth_link__was(p_room uuid, p_who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r.was -> p_who::text from public.warmth_link_rooms x join public.warmth_link_rooms r on r.id = coalesce(x.parent, x.id)
   where x.id = p_room and r.kind = 'direct' and r.was ? p_who::text and not exists (select from public.warmth_link_members m where m.room_id = r.id and m.user_id = p_who)
$$;
create or replace function public.warmth_link__called(p_me uuid, p_room uuid, p_who uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(f.remark, '') from public.warmth_link_friends f where f.user_id = p_me and f.friend_id = p_who),
    (select nullif(x.nick, '') from public.warmth_link_members x where x.room_id = p_room and x.user_id = p_who),
    public.warmth_link__was(p_room, p_who) ->> 'nickname', public.warmth_link__name(p_who))
$$;

-- 收藏、書籤、查找的一列：不含圖片原檔（圖片另外拿），文字太長就取關鍵字附近那一段
create or replace function public.warmth_link__lite(m public.warmth_link_messages, p_me uuid, p_query text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r public.warmth_link_rooms := public.warmth_link__top(m.room_id); t text; w text := lower(split_part(btrim(coalesce(p_query, '')), ' ', 1)); p integer; o jsonb;
begin
  t := case when m.kind in ('text', 'bot', 'voice', 'card') then m.body when m.kind in ('image') then '' when m.kind = 'activity' then coalesce(nullif(m.body, ''), m.meta ->> 'title', '') else coalesce(m.meta ->> 'caption', '') end;
  p := case when w = '' then 0 else strpos(lower(t), w) end;
  t := case when p > 40 then '…' || substr(t, p - 16, 180) else left(t, 220) end;
  o := jsonb_build_object('id', m.id, 'room', r.id, 'at', m.created_at, 'kind', m.kind, 'sender', m.sender_id, 'mine', coalesce(m.sender_id = p_me, false),
    'who', case when m.kind = 'bot' then coalesce(m.meta ->> 'name', 'AI') else public.warmth_link__called(p_me, r.id, m.sender_id) end, 'text', t,
    'thread', case when r.id <> m.room_id then m.room_id end, 'of', case when r.id <> m.room_id then (select thread_of from public.warmth_link_rooms where id = m.room_id) end,
    'thumb', case when m.kind in ('image', 'asset') then (select data from public.warmth_link_thumbs where mid = m.id) end);
  if m.kind in ('asset', 'voice', 'sticker', 'activity') then
    o := o || jsonb_build_object('name', m.meta -> 'name', 'mime', m.meta -> 'mime', 'size', m.meta -> 'size', 'dur', m.meta -> 'dur', 'rec', m.meta -> 'rec', 'app', m.meta -> 'app', 'item', m.meta -> 'item', 'sid', m.meta -> 'id');
  elsif m.kind = 'card' then o := o || jsonb_build_object('card', m.meta #> '{card,t}', 'n', m.meta #> '{card,n}'); end if;
  return jsonb_strip_nulls(o);
end $$;

-- 這則算哪一類：photo file link music voice card text
create or replace function public.warmth_link__sort(m public.warmth_link_messages) returns text
language sql immutable set search_path = '' as $$
  select case m.kind when 'image' then 'photo' when 'voice' then 'voice' when 'sticker' then 'text' when 'bot' then 'text'
    when 'asset' then case when m.meta ->> 'mime' ~ '^(image|video)/' then 'photo' when m.meta ->> 'mime' like 'audio/%' then case when m.meta -> 'rec' = 'true'::jsonb or m.meta ->> 'name' = '語音訊息' then 'voice' else 'music' end else 'file' end
    when 'activity' then case when m.meta ->> 'app' = 'music' then 'music' else 'card' end
    when 'text' then case when m.body ~* 'https?://' then 'link' else 'text' end else 'card' end
$$;

-- 這個聊天室在我這邊叫什麼（收藏跨聊天室，要說是哪裡的）
create or replace function public.warmth_link__place(p_room uuid, p_me uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when r.kind = 'group' then coalesce((select h.name || '・' from public.warmth_link_rooms h where h.id = r.parent), '') || r.name else public.warmth_link__called(p_me, r.id, case when r.a_id = p_me then r.b_id else r.a_id end) end from public.warmth_link_rooms r where r.id = p_room
$$;

/* ---------- 收藏 ---------- */
create or replace function public.warmth_link__favor(p_me uuid, p_mid bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if exists (select from public.warmth_friend_marks where pid = p_me and mid = p_mid) then return; end if;
  if (select count(*) from public.warmth_friend_marks where pid = p_me) >= 2000 then raise exception 'LINK_LIMIT: 收藏滿了（上限 2000 則），先整理一下'; end if;
  insert into public.warmth_friend_marks(pid, mid) values (p_me, p_mid) on conflict do nothing;
end $$;

-- 收藏、改備註、取消。取消不用看得到那一則（對方收回了也要能拿掉）
create or replace function public.warmth_link_favorite(p_ids bigint[], p_on boolean default true, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x bigint; n integer := 0;
begin
  if coalesce(cardinality(p_ids), 0) not between 1 and 100 then raise exception 'LINK_BAD: 一次最多 100 則'; end if;
  perform public.warmth_link__hit(me, 'favorite', 120, interval '1 minute', '操作太頻繁，等一下再試');
  if not p_on then delete from public.warmth_friend_marks where pid = me and mid = any (p_ids); get diagnostics n = row_count; return jsonb_build_object('n', n); end if;
  foreach x in array p_ids loop
    if not exists (select from public.warmth_friend_marks where pid = me and mid = x) then
      perform public.warmth_link__visible(x, me); perform public.warmth_link__favor(me, x); n := n + 1;
    end if;
    if p_note is not null then update public.warmth_friend_marks set note = left(btrim(p_note), 200) where pid = me and mid = x; end if;
  end loop;
  return jsonb_build_object('n', n);
end $$;

create or replace function public.warmth_link_favorites(p_kind text default 'all', p_query text default '', p_before bigint default null, p_limit integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); q text := lower(btrim(coalesce(p_query, ''))); lim integer := least(greatest(coalesce(p_limit, 30), 1), 60); k text := coalesce(p_kind, 'all'); acc jsonb := '[]'::jsonb; x record; ok boolean; n integer := 0; more boolean := false;
begin
  if k not in ('all', 'text', 'photo', 'file', 'link', 'music', 'voice', 'card') or length(q) > 80 then raise exception 'LINK_BAD: 請檢查搜尋條件'; end if;
  for x in select f.seq, f.at, f.note, m from public.warmth_friend_marks f join public.warmth_link_messages m on m.id = f.mid where f.pid = me and (p_before is null or f.seq < p_before) order by f.seq desc loop
    ok := public.warmth_link__sees(x.m, me);
    -- 看不到的只在「全部」裡留一列，不能靠搜尋猜出原本寫了什麼
    if not ok then if k <> 'all' or (q <> '' and strpos(lower(x.note), q) = 0) then continue; end if;
    else
      if k <> 'all' and public.warmth_link__sort(x.m) <> k then continue; end if;
      if q <> '' and strpos(lower(x.note || ' ' || (x.m).body || ' ' || case when (x.m).kind = 'image' then '' else coalesce((x.m).meta ->> 'name', '') || ' ' || coalesce((x.m).meta ->> 'caption', '') end
        || ' ' || public.warmth_link__called(me, (x.m).room_id, (x.m).sender_id)), q) = 0 then continue; end if;
    end if;
    if n >= lim then more := true; exit; end if;
    n := n + 1;
    acc := acc || jsonb_build_array(jsonb_build_object('seq', x.seq, 'saved', x.at, 'note', x.note) || case when ok
      then public.warmth_link__lite(x.m, me, q) || jsonb_build_object('place', public.warmth_link__place((public.warmth_link__top((x.m).room_id)).id, me), 'sort', public.warmth_link__sort(x.m))
      else jsonb_build_object('id', (x.m).id, 'gone', case when (x.m).recalled_at is not null then 'recalled' else 'hidden' end) end);
  end loop;
  return jsonb_build_object('rows', acc, 'more', more);
end $$;

/* ---------- 書籤 ---------- */
create or replace function public.warmth_link_topic(p_id uuid default null, p_name text default null, p_pos integer default null, p_drop boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_topics; nm text := public.warmth_link__line(p_name, 20);
begin
  perform public.warmth_link__hit(me, 'topic', 120, interval '1 hour', '操作太頻繁，等一下再試');
  if p_id is not null then select * into t from public.warmth_link_topics where id = p_id and pid = me; end if;
  if p_drop then delete from public.warmth_link_topics where id = t.id; return jsonb_build_object('gone', t.id is not null); end if;
  if t.id is null then
    if nm = '' then raise exception 'LINK_BAD: 主題要有名字'; end if;
    select * into t from public.warmth_link_topics where pid = me and name = nm;
    if t.id is null then
      if (select count(*) from public.warmth_link_topics where pid = me) >= 60 then raise exception 'LINK_LIMIT: 主題最多 60 個'; end if;
      insert into public.warmth_link_topics(id, pid, name, pos) values (coalesce(p_id, gen_random_uuid()), me, nm, coalesce(p_pos, (select coalesce(max(pos), 0) + 1 from public.warmth_link_topics where pid = me))) returning * into t;
    end if;
  else
    if nm <> '' and nm <> t.name and exists (select from public.warmth_link_topics where pid = me and name = nm) then raise exception 'LINK_BAD: 已經有這個主題了'; end if;
    update public.warmth_link_topics set name = case when nm = '' then name else nm end, pos = coalesce(p_pos, pos) where id = t.id returning * into t;
  end if;
  return jsonb_build_object('id', t.id, 'name', t.name, 'pos', t.pos);
end $$;

create or replace function public.warmth_link_bookmark(p_msg bigint, p_topic uuid default null, p_note text default null, p_on boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__hit(me, 'bookmark', 120, interval '1 minute', '操作太頻繁，等一下再試');
  if not p_on then delete from public.warmth_link_bookmarks where pid = me and mid = p_msg; return jsonb_build_object('on', false); end if;
  if not exists (select from public.warmth_link_bookmarks where pid = me and mid = p_msg) then
    if (public.warmth_link__visible(p_msg, me)).kind = 'system' then raise exception 'LINK_BAD: 系統訊息不能加書籤'; end if;
    if (select count(*) from public.warmth_link_bookmarks where pid = me) >= 2000 then raise exception 'LINK_LIMIT: 書籤滿了（上限 2000 個），先整理一下'; end if;
  end if;
  if p_topic is not null and not exists (select from public.warmth_link_topics where id = p_topic and pid = me) then raise exception 'LINK_NOT_FOUND: 找不到這個主題'; end if;
  insert into public.warmth_link_bookmarks(pid, mid, topic, note) values (me, p_msg, p_topic, left(btrim(coalesce(p_note, '')), 200))
  on conflict (pid, mid) do update set topic = excluded.topic, note = case when p_note is null then public.warmth_link_bookmarks.note else excluded.note end;
  return jsonb_build_object('on', true, 'topic', p_topic);
end $$;

-- 目錄：我的主題，和這個聊天室（不給就是全部）的書籤。最多 600 列，再多用 p_before（訊息編號）往前翻
create or replace function public.warmth_link_bookmarks(p_room uuid default null, p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object(
    'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'pos', t.pos) order by t.pos, t.made), '[]'::jsonb) from public.warmth_link_topics t where t.pid = me),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('topic', b.topic, 'note', b.note, 'made', b.made) || case when public.warmth_link__sees(b.m, me)
        then public.warmth_link__lite(b.m, me) || case when p_room is null then jsonb_build_object('place', public.warmth_link__place((public.warmth_link__top((b.m).room_id)).id, me)) else '{}'::jsonb end
        else jsonb_build_object('id', (b.m).id, 'gone', case when (b.m).recalled_at is not null then 'recalled' else 'hidden' end) end order by (b.m).id desc), '[]'::jsonb)
      from (select x.topic, x.note, x.made, m from public.warmth_link_bookmarks x join public.warmth_link_messages m on m.id = x.mid
             where x.pid = me and (p_before is null or x.mid < p_before)
               and (p_room is null or m.room_id = p_room or m.room_id in (select id from public.warmth_link_rooms where parent = p_room and kind = 'thread')) order by x.mid desc limit 600) b));
end $$;

/* ---------- 提醒 ---------- */
-- p_due 不給＝取消（看過了、不用了都算）
create or replace function public.warmth_link_remind(p_msg bigint, p_due timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x public.warmth_link_reminders;
begin
  if p_due is null then
    delete from public.warmth_link_reminders where pid = me and mid = p_msg returning * into x;
    if x.id is not null then perform public.warmth_link__push_off(me, 'remind:' || x.id); end if;
    return jsonb_build_object('on', false);
  end if;
  perform public.warmth_link__visible(p_msg, me);
  perform public.warmth_link__hit(me, 'remind', 60, interval '1 hour', '提醒設太多了，等一下再試');
  if p_due < now() + interval '20 seconds' or p_due > now() + interval '366 days' then raise exception 'LINK_BAD: 提醒時間要在一年之內，而且還沒過'; end if;
  if (select count(*) from public.warmth_link_reminders where pid = me) >= 200 then raise exception 'LINK_LIMIT: 提醒最多 200 個，先取消幾個'; end if;
  insert into public.warmth_link_reminders(pid, mid, due) values (me, p_msg, p_due)
  on conflict (pid, mid) do update set due = excluded.due, state = 'wait' returning * into x;
  perform public.warmth_link__wake(array[me], 'mine');
  return jsonb_build_object('on', true, 'id', x.id, 'due', x.due);
end $$;

create or replace function public.warmth_link_reminders(p_room uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('rid', x.id, 'due', x.due, 'state', x.state) || case when public.warmth_link__sees(x.m, me)
      then public.warmth_link__lite(x.m, me) || jsonb_build_object('place', public.warmth_link__place((public.warmth_link__top((x.m).room_id)).id, me))
      else jsonb_build_object('id', (x.m).id, 'gone', 'hidden') end order by x.due), '[]'::jsonb)
    from (select r.id, r.due, r.state, m from public.warmth_link_reminders r join public.warmth_link_messages m on m.id = r.mid
           where r.pid = me and (p_room is null or m.room_id = p_room or m.room_id in (select id from public.warmth_link_rooms where parent = p_room and kind = 'thread'))) x);
end $$;

/* ---------- 定時訊息 ---------- */
create or replace function public.warmth_link_later(p_room uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'room', x.room_id, 'body', x.body, 'meta', x.meta, 'due', x.due, 'state', x.state, 'why', x.why)
      || case when p_room is null then jsonb_build_object('place', public.warmth_link__place((public.warmth_link__top(x.room_id)).id, me)) else '{}'::jsonb end order by x.due), '[]'::jsonb)
    from public.warmth_link_later x where x.pid = me and (p_room is null or x.room_id = p_room));
end $$;

-- 新增或修改（編號由客戶端給，重送不會變兩則）
create or replace function public.warmth_link_later_set(p_id uuid, p_room uuid, p_body text, p_due timestamptz, p_meta jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; x public.warmth_link_later; peer uuid; b text := btrim(coalesce(p_body, ''), E' \n\r\t'); o jsonb := '{}'::jsonb;
begin
  perform public.warmth_link__seat(p_room, me);
  if p_id is null or b = '' or char_length(b) > 2000 then raise exception 'LINK_BAD: 訊息要在 1 到 2000 字之間'; end if;
  if p_due is null or p_due < now() + interval '20 seconds' or p_due > now() + interval '366 days' then raise exception 'LINK_BAD: 時間要在一年之內，而且還沒過'; end if;
  perform public.warmth_link__hit(me, 'later', 60, interval '1 hour', '定時訊息設太多了，等一下再試');
  perform public.warmth_link__safe(b);
  r := public.warmth_link__top(p_room);
  if r.kind = 'direct' then
    peer := case when r.a_id = me then r.b_id else r.a_id end;
    if public.warmth_link__is_blocked(me, peer) or not public.warmth_link__is_friend(me, peer) then raise exception 'LINK_NOT_FRIEND: 你們目前無法傳訊息'; end if;
  end if;
  if p_meta -> 'silent' = 'true'::jsonb then o := '{"silent":true}'::jsonb; end if;
  if p_meta ? 'reply' and (public.warmth_link__visible((p_meta ->> 'reply')::bigint, me)).room_id = p_room then o := o || jsonb_build_object('reply', (p_meta ->> 'reply')::bigint); end if;
  select * into x from public.warmth_link_later where id = p_id for update;
  if x.id is not null and (x.pid <> me or x.room_id <> p_room) then raise exception 'LINK_NOT_FOUND: 找不到這則定時訊息'; end if;
  if x.id is null and (select count(*) from public.warmth_link_later where pid = me and state = 'wait') >= 50 then raise exception 'LINK_LIMIT: 定時訊息最多 50 則，先取消幾則'; end if;
  insert into public.warmth_link_later(id, pid, room_id, body, meta, due, run_at) values (p_id, me, p_room, b, o, p_due, p_due)
  on conflict (id) do update set body = excluded.body, meta = excluded.meta, due = excluded.due, run_at = excluded.run_at, state = 'wait', why = '', tries = 0;
  perform public.warmth_link__wake(array[me], 'mine');
  return jsonb_build_object('id', p_id, 'due', p_due);
end $$;

create or replace function public.warmth_link_later_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  delete from public.warmth_link_later where id = p_id and pid = me; get diagnostics n = row_count;
  if n > 0 then perform public.warmth_link__wake(array[me], 'mine'); perform public.warmth_link__push_off(me, 'later:' || p_id); end if;
  return jsonb_build_object('gone', n > 0);
end $$;

-- 每分鐘一次：到時間的定時訊息送出去，到時間的提醒響一下
create or replace function public.warmth_link__chat_tick(p_max integer default 200) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare q uuid; x public.warmth_link_later; y public.warmth_link_reminders; sent integer := 0; bad integer := 0; rang integer := 0; msg text; code text; t0 timestamptz := clock_timestamp(); busy uuid[] := '{}'; top uuid; hold uuid;
begin
  -- 等不到鎖就下一分鐘再來：資料庫一秒後才判定死結，這裡先讓開，不會害正在傳訊息的人失敗。要叫的人最後一次叫（__wake_all）
  perform set_config('lock_timeout', '400ms', true); perform set_config('warmth.wakes', ';', true);
  -- 每個人輪流一則；這一輪等不到的人、聊天室不再等第二次：不然一個人占著自己的聊天室、裡面排五十則，每則都等，別人的就一直輪不到
  for q in select z.id from (select l.id, l.run_at, row_number() over (partition by l.pid order by l.due, l.id) turn from public.warmth_link_later l where l.state = 'wait' and l.run_at <= now()) z order by z.turn, z.run_at, z.id limit p_max loop
    exit when clock_timestamp() > t0 + interval '4 seconds';   -- 收到訊息的聊天室都鎖到整輪做完，太久的話裡面的人會傳不出去。剩下的下一分鐘接著送
    select * into x from public.warmth_link_later where id = q and state = 'wait' and run_at <= now() for update skip locked;
    if not found then continue; end if;
    top := (public.warmth_link__top(x.room_id)).id;
    if x.pid = any (busy) or top = any (busy) then continue; end if;
    perform set_config('warmth.from', x.pid::text, true);   -- 通知算在寫的人頭上（__push）
    begin
      hold := x.pid; perform pg_advisory_xact_lock(hashtextextended(x.pid::text, 1)); hold := top;   -- 跟 __send 一樣先鎖人再鎖聊天室：等不到的是哪一個，就只跳過哪一個
      -- 好友、封鎖、禁言都在 __send 裡重新檢查一次。cid 固定：同一則不會送兩次
      perform public.warmth_link__send(x.pid, x.room_id, 'text', x.body, x.meta || '{"later":true}'::jsonb, 'later:' || x.id);
      delete from public.warmth_link_later where id = x.id;
      perform public.warmth_link__wake(array[x.pid], 'mine');
      sent := sent + 1;
    exception when others then
      msg := sqlerrm; code := sqlstate;
      begin
        if code in ('55P03', '40P01', '40001') then busy := busy || hold; end if;
        if x.tries < 15 and (msg like 'LINK_RATE%' or code in ('55P03', '40P01', '40001')) then
          update public.warmth_link_later set tries = tries + 1, run_at = case when msg like 'LINK_RATE%' then now() + interval '50 seconds' else run_at end where id = x.id;   -- 等不到鎖的留在原位，下一分鐘還是它先
        elsif x.meta ? 'reply' and x.tries < 15 and msg like 'LINK_FORBIDDEN: 無法讀取%' then   -- 引用的那則被收回了：不要整則不送，拿掉引用再送一次
          update public.warmth_link_later set meta = meta - 'reply', tries = tries + 1, run_at = now() where id = x.id;
        else
          update public.warmth_link_later set state = 'fail', why = left(case when msg ~ '^LINK_[A-Z_]+:' then btrim(regexp_replace(msg, '^LINK_[A-Z_]+:', '')) else '伺服器沒有送成功' end, 120) where id = x.id;
          perform public.warmth_link__push(array[x.pid], 'message', '定時訊息沒有送出', '點開看原因，可以改時間再送', '/link/room/' || (public.warmth_link__top(x.room_id)).id, 'later:' || x.id, interval '0');
          perform public.warmth_link__wake(array[x.pid], 'mine');
          bad := bad + 1;
        end if;
      exception when others then null;   -- 連記下來都等不到鎖：這一則下一分鐘再說，別人的照樣送
      end;
    end;
  end loop;
  for y in select * from public.warmth_link_reminders where state = 'wait' and due <= now() order by due limit p_max for update skip locked loop
    exit when clock_timestamp() > t0 + interval '6 seconds';
    perform set_config('warmth.from', y.pid::text, true);
    begin
      update public.warmth_link_reminders set state = 'due' where id = y.id;
      perform public.warmth_link__push(array[y.pid], 'message', '訊息提醒', '你請我現在提醒你一則訊息',
        (select '/link/room/' || (public.warmth_link__top(m.room_id)).id from public.warmth_link_messages m where m.id = y.mid), 'remind:' || y.id, interval '0');
      perform public.warmth_link__wake(array[y.pid], 'mine');
      rang := rang + 1;
    exception when others then null;   -- 鎖住了：下一分鐘再響
    end;
  end loop;
  perform set_config('warmth.from', '', true); perform public.warmth_link__wake_all();
  return jsonb_build_object('sent', sent, 'fail', bad, 'rang', rang);
end $$;

/* ---------- 這個聊天室裡，只有我看得到的記號 ---------- */
create or replace function public.warmth_link_mine(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members := public.warmth_link__seat(p_room, me); top uuid := (public.warmth_link__top(p_room)).id;
begin
  return jsonb_build_object(
    'books', (select coalesce(jsonb_object_agg(x.mid, coalesce(x.topic::text, '')), '{}'::jsonb) from (select b.mid, b.topic from public.warmth_link_bookmarks b join public.warmth_link_messages m on m.id = b.mid where b.pid = me and m.room_id = p_room order by b.mid desc limit 1000) x),
    'favs', (select coalesce(jsonb_agg(x.mid), '[]'::jsonb) from (select f.mid from public.warmth_friend_marks f join public.warmth_link_messages m on m.id = f.mid where f.pid = me and m.room_id = p_room order by f.mid desc limit 1000) x),
    'reminds', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'due', x.due, 'state', x.state, 'mid', x.mid, 'thread', case when (x.m).room_id <> top then (x.m).room_id end, 'who', public.warmth_link__called(me, top, (x.m).sender_id),
        'text', case when public.warmth_link__sees(x.m, me) then public.warmth_link__gist(x.m, 60) end) order by x.due), '[]'::jsonb)
      from (select r.id, r.due, r.state, r.mid, m from public.warmth_link_reminders r join public.warmth_link_messages m on m.id = r.mid
             where r.pid = me and (m.room_id = top or m.room_id in (select id from public.warmth_link_rooms where parent = top and kind = 'thread')) order by r.due limit 100) x),
    'later', (select jsonb_build_object('n', count(*) filter (where state = 'wait'), 'fail', count(*) filter (where state = 'fail'), 'next', min(due) filter (where state = 'wait')) from public.warmth_link_later where pid = me and room_id = p_room),
    'threads', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'of', x.thread_of, 'unread', x.n) order by x.last_at desc), '[]'::jsonb) from (
        select t.id, t.thread_of, t.last_at, public.warmth_link__thread_unread(t.id, me) n from public.warmth_link_threads f join public.warmth_link_rooms t on t.id = f.room_id
         where f.pid = me and f.follow and t.parent = p_room and t.kind = 'thread' and t.last_id > f.last_read_id and t.last_id > mem.cleared_before_id) x where x.n > 0));
end $$;

/* ---------- 查找聊天記錄 ---------- */
-- 一次一頁，從新到舊。p_kind：all text photo file link music voice card。訊息串裡的也找得到（列上會寫是哪一串）
create or replace function public.warmth_link_find(p_room uuid, p_query text default '', p_kind text default 'all', p_sender uuid default null,
  p_since timestamptz default null, p_until timestamptz default null, p_before bigint default null, p_limit integer default 30) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); a public.warmth_link_members := public.warmth_link__member(p_room, me); q text := btrim(regexp_replace(lower(coalesce(p_query, '')), '\s+', ' ', 'g'));
  k text := coalesce(p_kind, 'all'); lim integer := least(greatest(coalesce(p_limit, 30), 1), 60); w text[]; cond text; sql text; ids bigint[]; first_w text;
begin
  if k not in ('all', 'text', 'photo', 'file', 'link', 'music', 'voice', 'card') or length(q) > 80 then raise exception 'LINK_BAD: 請檢查搜尋條件'; end if;
  perform public.warmth_link__hit(me, 'chat_find', 120, interval '1 minute', '查得太快了，等一下再試');   -- 跟找人（find）分開算
  w := case when q = '' then '{}'::text[] else (string_to_array(q, ' '))[1:5] end; first_w := w[1];
  -- 每一類各走自己的索引：先用種類篩掉，才不會為了看檔名把每張圖片的原檔都讀出來
  cond := case k
    when 'photo' then $c$ m.kind in ('image', 'asset', 'voice', 'card', 'activity') and (m.kind = 'image' or (m.kind = 'asset' and public.warmth_link__sort(m) = 'photo')) $c$
    when 'link' then $c$ m.kind = 'text' and m.body ~* 'https?://' $c$
    when 'text' then $c$ m.kind in ('text', 'bot') $c$
    when 'all' then $c$ m.kind <> 'system' $c$
    else $c$ m.kind in ('image', 'asset', 'voice', 'card', 'activity') and m.kind <> 'image' and public.warmth_link__sort(m) = $9 $c$ end;
  -- 每個詞都要出現。先找第一個詞，其他詞只在找到的那幾則裡再看
  if q <> '' then cond := cond || $c$ and case when m.kind in ('text', 'bot', 'voice', 'card') then strpos(lower(m.body), $7) > 0 and (cardinality($8) = 1 or not exists (select from unnest($8) z where strpos(lower(m.body), z) = 0))
      when m.kind in ('asset', 'sticker', 'activity') then not exists (select from unnest($8) z where strpos(lower(m.body || ' ' || coalesce(m.meta ->> 'name', '') || ' ' || coalesce(m.meta ->> 'caption', '') || ' ' || coalesce(m.meta ->> 'title', '')), z) = 0) else false end $c$; end if;
  sql := $c$ and m.id > $2 and ($3 is null or m.id < $3) and m.recalled_at is null and ($4 is null or m.sender_id = $4) and ($5 is null or m.created_at >= $5) and ($6 is null or m.created_at < $6)
    and not exists (select from public.warmth_link_blocks b where b.user_id = $10 and b.blocked_id = m.sender_id) and $c$ || cond || ' order by m.id desc limit $11';
  execute 'select array_agg(x.id order by x.id desc) from (select id from ((select m.id from public.warmth_link_messages m where m.room_id = $1' || sql || ')
    union all (select y.id from public.warmth_link_rooms t cross join lateral (select m.id from public.warmth_link_messages m where m.room_id = t.id' || sql || ') y where t.parent = $1 and t.kind = ''thread'')) z order by id desc limit $11) x'
    into ids using p_room, a.cleared_before_id, p_before, p_sender, p_since, p_until, first_w, w, k, me, lim + 1;
  return jsonb_build_object('more', coalesce(cardinality(ids), 0) > lim, 'rows', (select coalesce(jsonb_agg(public.warmth_link__lite(m, me, q) order by m.id desc), '[]'::jsonb) from public.warmth_link_messages m where m.id = any (ids[1:lim])));
end $$;

-- 聊天首頁的搜尋框：所有聊天室一起找說過的話，每個聊天室回最近的三則和總數。只看最近有說話的 50 個聊天室、每個最近 2000 則（more＝有聊天室更長，到裡面找）。
-- 隱藏的聊天不出現；頻道各自一列，名字是「群名・頻道」；訊息串到聊天室裡找
create or replace function public.warmth_link_find_all(p_query text) returns jsonb
language plpgsql volatile security definer set search_path = '' set jit = off as $$
declare me uuid := public.warmth_link__me(); q text := btrim(regexp_replace(lower(coalesce(p_query, '')), '\s+', ' ', 'g')); w text[]; v_away jsonb;
begin
  if q = '' or length(q) > 80 then raise exception 'LINK_BAD: 請檢查搜尋條件'; end if;
  perform public.warmth_link__hit(me, 'find_all', 40, interval '1 minute', '查得太快了，等一下再試');
  w := (string_to_array(q, ' '))[1:5];
  select coalesce((select h.value from public.warmth_link_prefs h where h.user_id = me and h.key = 'rooms.hidden'), '{}'::jsonb) into v_away;
  return (select jsonb_build_object('more', coalesce(bool_or(y.seen >= 2000), false), 'rooms', coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'title', public.warmth_link__place(y.id, me), 'n', y.n,
      'rows', (select jsonb_agg(public.warmth_link__lite(m, me, q) order by m.id desc) from public.warmth_link_messages m where m.id = any (y.ids[1:3]))) order by y.ids[1] desc) filter (where y.n > 0), '[]'::jsonb))
    from (select r.id, h.* from (select r.id, x.cleared_before_id from public.warmth_link_members x join public.warmth_link_rooms r on r.id = x.room_id
           where x.user_id = me and r.kind <> 'thread' and r.last_id is not null and not (v_away ? r.id::text or v_away ? coalesce(r.parent::text, ''))
             and not exists (select from public.warmth_link_friends f where r.kind = 'direct' and f.user_id = me and f.hidden and f.friend_id = case when r.a_id = me then r.b_id else r.a_id end)
           order by r.last_id desc limit 50) r
      cross join lateral (select count(*) seen, count(*) filter (where z.ok) n, array_agg(z.id order by z.id desc) filter (where z.ok) ids from (
        select m.id, m.kind in ('text', 'bot', 'voice', 'card') and m.recalled_at is null and not exists (select from unnest(w) t where strpos(lower(m.body), t) = 0)
            and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id) ok
          from public.warmth_link_messages m where m.room_id = r.id and m.id > r.cleared_before_id order by m.id desc limit 2000) z) h) y);
end $$;

-- 哪幾天有說過話：[{ d:'2026-12-23', n, id: 那天第一則 }]。p_shift＝使用者的時區跟 UTC 差幾分鐘
create or replace function public.warmth_link_chat_days(p_room uuid, p_since timestamptz, p_until timestamptz, p_shift integer default 480) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); a public.warmth_link_members := public.warmth_link__member(p_room, me); s interval := make_interval(mins => least(greatest(coalesce(p_shift, 0), -900), 900));
begin
  if p_since is null or p_until is null or p_until - p_since > interval '45 days' then raise exception 'LINK_BAD: 一次看一個月'; end if;
  return jsonb_build_object('days', (select coalesce(jsonb_agg(jsonb_build_object('d', x.d, 'n', x.n, 'id', x.id) order by x.d), '[]'::jsonb) from (
      select to_char((m.created_at + s) at time zone 'UTC', 'YYYY-MM-DD') d, count(*) n, min(m.id) id from public.warmth_link_messages m
       where m.room_id = p_room and m.id > a.cleared_before_id and m.created_at >= p_since and m.created_at < p_until and m.recalled_at is null and m.kind <> 'system'
         and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id) group by 1) x),
    'first', (select m.created_at from public.warmth_link_messages m where m.room_id = p_room and m.id > a.cleared_before_id order by m.id limit 1));
end $$;

/* ---------- 轉發 ---------- */
-- 把看得到的訊息送到別的聊天室：逐條，或合成一張卡片。每個聊天室各自成功或失敗，失敗的原因一起回來
create or replace function public.warmth_link_forward(p_ids bigint[], p_rooms uuid[], p_merge boolean default false, p_note text default '', p_client text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids bigint[]; rooms uuid[]; rid uuid; m public.warmth_link_messages; s public.warmth_link_messages; out jsonb := '[]'::jsonb; note text := btrim(coalesce(p_note, ''));
  cid text := left(coalesce(nullif(btrim(p_client), ''), gen_random_uuid()::text), 40); merged bigint; per integer; i integer; msg text; meta jsonb; k text;
begin
  select array_agg(distinct x order by x) into ids from unnest(p_ids) x where x is not null;
  select array_agg(distinct x order by x) into rooms from unnest(p_rooms) x where x is not null;   -- 照編號排：大家鎖聊天室的順序才一樣
  if coalesce(cardinality(ids), 0) = 0 or coalesce(cardinality(rooms), 0) = 0 then raise exception 'LINK_BAD: 請選擇訊息和要轉發給誰'; end if;
  if cardinality(rooms) > 9 then raise exception 'LINK_LIMIT: 一次最多轉發給 9 個聊天室'; end if;
  if char_length(note) > 500 then raise exception 'LINK_TOO_BIG: 附言太長了（上限 500 字）'; end if;
  per := case when p_merge then 1 else cardinality(ids) end + case when note <> '' then 1 else 0 end;
  if per * cardinality(rooms) > 30 then raise exception 'LINK_RATE: 一次最多送出 30 則，少選一點或改用合併轉發'; end if;
  perform public.warmth_link__hit(me, 'forward', 60, interval '10 minutes', '轉發太頻繁，等一下再試');
  foreach rid in array rooms loop
    begin
      if p_merge then
        s := public.warmth_link__send(me, rid, 'card', '', jsonb_build_object('card', case when merged is null then jsonb_build_object('t', 'merge', 'ids', to_jsonb(ids)) else jsonb_build_object('t', 'merge', 'from', merged) end), cid || ':m:' || left(rid::text, 8));
        merged := coalesce(merged, s.id);
      else
        for i in 1 .. cardinality(ids) loop
          m := public.warmth_link__visible(ids[i], me); k := m.kind;
          if k not in ('text', 'bot', 'voice', 'sticker', 'image', 'asset', 'card') then raise exception 'LINK_BAD: 紅包、轉帳、邀請不能轉發'; end if;
          meta := case k when 'asset' then jsonb_build_object('copy', m.id) when 'card' then jsonb_build_object('card', case when m.meta #>> '{card,t}' = 'merge' then jsonb_build_object('t', 'merge', 'from', m.id) else m.meta -> 'card' end)
            when 'image' then m.meta || jsonb_strip_nulls(jsonb_build_object('thumb', (select data from public.warmth_link_thumbs where mid = m.id))) when 'bot' then '{}'::jsonb else m.meta end - 'silent' - 'later' - 'reply';
          s := public.warmth_link__send(me, rid, case when k = 'bot' then 'text' else k end, m.body, meta, cid || ':' || i || ':' || left(rid::text, 8));
          -- 轉的是別人說的話：畫面上不特別標，但 AI 讀聊天的時候要跳過（原本說的人沒有同意過這個聊天室）
          if m.relay or m.sender_id is distinct from me then update public.warmth_link_messages set relay = true where id = s.id and not relay; end if;
        end loop;
      end if;
      if note <> '' then perform public.warmth_link__send(me, rid, 'text', note, '{}'::jsonb, cid || ':n:' || left(rid::text, 8)); end if;
      out := out || jsonb_build_object('room', rid, 'ok', true);
    exception when raise_exception then
      msg := sqlerrm;
      out := out || jsonb_build_object('room', rid, 'ok', false, 'code', substring(msg from '^(LINK_[A-Z_]+)'), 'why', left(btrim(regexp_replace(msg, '^LINK_[A-Z_]+:', '')), 120));
    end;
  end loop;
  return jsonb_build_object('rooms', out, 'n', (select count(*) from jsonb_array_elements(out) z where z -> 'ok' = 'true'::jsonb));
end $$;

/* ---------- 新訊息提醒與圖示上的數字 ---------- */
-- 主畫面「聊天」圖示的數字：會出聲的聊天裡還沒看的則數（免打擾、隱藏的不算），加上等我回覆的申請。取代 0403 的那一支
create or replace function public.warmth_link_badge() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := public.warmth_link__uid(); me uuid; u integer; q integer; w integer;
begin
  select id into me from public.warmth_link_profiles where user_id = v_uid;
  if me is null then return jsonb_build_object('unread', 0, 'requests', 0); end if;
  select coalesce(sum(public.warmth_link__unread(m.room_id, me, greatest(m.last_read_id, m.cleared_before_id))), 0)::integer into u
    from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id
   where m.user_id = me and (r.last_id > greatest(m.last_read_id, m.cleared_before_id) or exists (select from public.warmth_link_threads f where f.pid = me and f.follow and f.room_id in (select t.id from public.warmth_link_rooms t where t.parent = r.id)))
     and public.warmth_link__loud(m, case when r.kind = 'direct' then case when r.a_id = me then r.b_id else r.a_id end end);
  select count(*) filter (where r.kind = 'add')::integer, count(*) filter (where r.kind = 'talk')::integer into q, w from public.warmth_link_requests r
   where r.to_id = me and r.status = 'pending' and r.expires_at > now() and not public.warmth_link__is_blocked(me, r.from_id);
  return jsonb_build_object('unread', u, 'requests', q) || case when w > 0 then jsonb_build_object('strangers', w) else '{}'::jsonb end;
end $$;

-- 現在有哪些聊天有新訊息（一個聊天室只給最新的一則，最多 8 則）。p_after＝已經提醒過的最後一個編號，沒給就只回現在到哪裡。
-- 該不該出聲在這裡就決定好：免打擾（特別關注照樣響）、靜音傳送、隱藏、封鎖、沒有在跟的訊息串都不會出現。call＝還在等人接的通話
create or replace function public.warmth_link_news(p_after bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_last bigint; o jsonb;
begin
  select coalesce(max(greatest(r.last_id, (select max(t.last_id) from public.warmth_link_threads f join public.warmth_link_rooms t on t.id = f.room_id where f.pid = me and t.parent = r.id))), 0) into v_last
    from public.warmth_link_members x join public.warmth_link_rooms r on r.id = x.room_id where x.user_id = me;
  o := public.warmth_link_badge() || jsonb_build_object('last', greatest(v_last, coalesce(p_after, 0)), 'now', now(), 'items', '[]'::jsonb);
  if p_after is null then return o; end if;
  -- 剛到的好友申請、剛成為好友的人：正開著 App 的話跳一下；一分鐘以前的只算進數字
  o := o || jsonb_build_object(
    'asks', (select coalesce(jsonb_agg(q.j), '[]'::jsonb) from (
        select jsonb_build_object('id', r.id, 'name', p.nickname, 'avatar', p.avatar, 'text', public.warmth_link__veil(me, r.note), 'at', r.created_at) j
          from public.warmth_link_requests r join public.warmth_link_profiles p on p.id = r.from_id
         where r.to_id = me and r.status = 'pending' and r.kind = 'add' and r.created_at > now() - interval '1 minute' and not public.warmth_link__is_blocked(me, r.from_id)
         order by r.id desc limit 3) q),
    'pals', (select coalesce(jsonb_agg(q.j), '[]'::jsonb) from (
        select jsonb_build_object('id', p.id, 'name', p.nickname, 'avatar', p.avatar, 'at', f.created_at, 'asked', f.source -> 'out' = 'true'::jsonb, 'by', f.source ->> 'by',
            'room', (select d.id from public.warmth_link_rooms d where d.kind = 'direct' and d.a_id = least(me, p.id) and d.b_id = greatest(me, p.id) limit 1)) j
          from public.warmth_link_friends f join public.warmth_link_profiles p on p.id = f.friend_id
         where f.user_id = me and f.created_at > now() - interval '1 minute' order by f.created_at desc limit 3) q));
  return o || jsonb_build_object('items', (select coalesce(jsonb_agg(jsonb_build_object('id', q.mid, 'room', q.room, 'thread', q.thread, 'from', q.sender_id, 'who', public.warmth_link__called(me, q.room, q.sender_id),
      'title', public.warmth_link__place(q.room, me), 'group', q.kind = 'group', 'text', q.text, 'at', q.at, 'special', q.special, 'call', q.call) order by q.mid desc), '[]'::jsonb)
    from (
      select r.id room, null::uuid thread, r.kind, m.id mid, m.sender_id, public.warmth_link__gist(m, 80) text, m.created_at at, coalesce((select f.special from public.warmth_link_friends f where f.user_id = me and f.friend_id = m.sender_id), false) special,
          case when m.kind = 'activity' and m.meta ->> 'type' in ('voicecall', 'videocall') and m.created_at > now() - interval '45 seconds'
            and exists (select from public.warmth_friend_activities a where a.invite = m.id and a.phase = 'lobby') then m.meta ->> 'type' end call
        from public.warmth_link_members x join public.warmth_link_rooms r on r.id = x.room_id join public.warmth_link_messages m on m.id = r.last_id
       where x.user_id = me and r.last_id > greatest(p_after, x.last_read_id, x.cleared_before_id) and m.kind <> 'system' and m.sender_id <> me and m.recalled_at is null
         and m.meta -> 'silent' is distinct from 'true'::jsonb and public.warmth_link__loud(x, m.sender_id)
      union all
      select r.id, t.id, r.kind, m.id, m.sender_id, public.warmth_link__gist(m, 80), m.created_at, coalesce((select f.special from public.warmth_link_friends f where f.user_id = me and f.friend_id = m.sender_id), false), null::text
        from public.warmth_link_threads w join public.warmth_link_rooms t on t.id = w.room_id join public.warmth_link_rooms r on r.id = t.parent
        join public.warmth_link_members x on x.room_id = r.id and x.user_id = me join public.warmth_link_messages m on m.id = t.last_id
       where w.pid = me and w.follow and t.last_id > greatest(p_after, w.last_read_id, x.cleared_before_id) and m.kind <> 'system' and m.sender_id <> me and m.recalled_at is null
         and m.meta -> 'silent' is distinct from 'true'::jsonb and public.warmth_link__loud(x, m.sender_id)
      order by 4 desc limit 8) q));
end $$;

/* ---------- 刪掉整個聊天室 ---------- */
-- 話很多的（幾萬則）在按下去的當下刪不完，會被切斷：最後一個人永遠退不出去、頻道刪不掉、帳號也註銷不了。
-- 所以超過五千則的先讓誰都進不去（成員、加入方式馬上清掉），內容由 __dust 分批刪完，最後才刪聊天室本身
create or replace function public.warmth_link__room_drop(p_room uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare ids uuid[]; n integer;
begin
  with recursive t as (select id from public.warmth_link_rooms where id = p_room union select c.id from t join public.warmth_link_rooms c on c.parent = t.id) select array_agg(id) into ids from t;
  select count(*) into n from (select from public.warmth_link_messages where room_id = any (ids) limit 5001) x;
  if n <= 5000 then delete from public.warmth_link_rooms where id = p_room; return; end if;
  delete from public.warmth_link_later where room_id = any (ids);
  delete from public.warmth_groups where room_id = p_room; delete from public.warmth_group_joins where room_id = p_room;
  delete from public.warmth_link_members where room_id = any (ids);
  update public.warmth_link_rooms set gone = now(), kind = 'group', a_id = null, b_id = null, owner_id = null, parent = null, chan = null where id = p_room;
end $$;
create or replace function public.warmth_link__dust(p_for interval default interval '20 seconds') returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare r uuid; k uuid; c integer; n integer := 0; t0 timestamptz := clock_timestamp();
begin
  for r in select id from public.warmth_link_rooms where gone is not null order by gone limit 50 for update skip locked loop
    begin
      -- 先清子話題，再清本體：反過來的話，刪掉一則開話題的訊息會連帶刪掉整串，又變成一次刪太多
      for k in with recursive t as (select id, 0 d from public.warmth_link_rooms where id = r union select x.id, t.d + 1 from t join public.warmth_link_rooms x on x.parent = t.id) select id from t order by d desc loop
        loop
          delete from public.warmth_link_messages where id in (select id from public.warmth_link_messages where room_id = k limit 2000);
          get diagnostics c = row_count; n := n + c;
          exit when c = 0;
          if clock_timestamp() > t0 + p_for then return n; end if;   -- 剩下的下一輪
        end loop;
      end loop;
      delete from public.warmth_link_rooms where id = r;
    exception when others then raise warning '聊天室 % 還沒清完：%', r, sqlerrm; end;
    exit when clock_timestamp() > t0 + p_for;
  end loop;
  return n;
end $$;
-- 取代 20270104 的那一支：兩邊都不要這個聊天了，才整個刪掉
create or replace function public.warmth_link__drop_direct(p_me uuid, p_other uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v uuid; look jsonb;
begin
  select id into v from public.warmth_link_rooms where kind = 'direct' and a_id = least(p_me, p_other) and b_id = greatest(p_me, p_other);
  if v is null then return; end if;
  delete from public.warmth_link_members where room_id = v and user_id = p_me;
  if not found then return; end if;   -- 早就走了（先解除好友、後來才封鎖）：什麼都不動，對方那邊看不出又發生了什麼
  if not exists (select from public.warmth_link_members where room_id = v) then perform public.warmth_link__room_drop(v);
  else
    select jsonb_build_object('nickname', p.nickname, 'avatar', p.avatar, 'face', p.face) into look from public.warmth_link_profiles p where p.id = p_me;
    begin update public.warmth_link_rooms set rev = rev + 1, was = jsonb_build_object(p_me, look) where id = v;
    exception when others then   -- 照片算在走的人今天放的東西裡（20270505 的秤重）。滿了就不留照片，人一定走得了
      if sqlerrm !~ '^LINK_(LIMIT|FULL)' then raise; end if;
      update public.warmth_link_rooms set rev = rev + 1, was = jsonb_build_object(p_me, look || jsonb_build_object('avatar', null, 'face', left(md5(''), 10))) where id = v;
    end;
  end if;
end $$;

/* ---------- 每天清一次 ---------- */
create or replace function public.warmth_link__chat_sweep() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare a integer := 0; b integer := 0; n integer; r uuid;
begin
  -- 沒有任何訊息、也沒有別包用到的聊天記錄。一層一層往裡面清，所以做到沒有東西可清為止
  loop
    delete from public.warmth_link_bundles x where x.made < now() - interval '1 day'
      and not exists (select from public.warmth_link_messages m where m.kind = 'card' and m.meta #>> '{card,id}' = x.id::text)
      and not exists (select from public.warmth_link_bundle_rows r where r.child = x.id);
    get diagnostics n = row_count; a := a + n; exit when n = 0;
  end loop;
  delete from public.warmth_link_copies c where c.made < now() - interval '1 day' and not exists (select from public.warmth_link_bundle_rows r where r.src = c.src);
  get diagnostics b = row_count;
  delete from public.warmth_link_later where state = 'fail' and due < now() - interval '30 days';
  delete from public.warmth_link_reminders where state = 'due' and due < now() - interval '30 days';
  -- 斷開來往又加回來的：停在那一刻的那一份（有照片）用不到了。先鎖住再看一次兩個人是不是都在，不會清掉剛剛才留下的
  for r in select x.id from public.warmth_link_rooms x where x.was is not null and (select count(*) from public.warmth_link_members m where m.room_id = x.id) > 1 limit 2000 loop
    perform from public.warmth_link_rooms where id = r for update skip locked;
    if found then update public.warmth_link_rooms set was = null where id = r and (select count(*) from public.warmth_link_members m where m.room_id = r) > 1; end if;
  end loop;
  return jsonb_build_object('bundles', a, 'copies', b);
end $$;

do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-chat-tick', '* * * * *', 'select public.warmth_link__chat_tick()')$q$;
    execute $q$select cron.schedule('warmth-chat-sweep', '23 19 * * *', 'select public.warmth_link__chat_sweep()')$q$;
    execute $q$select cron.schedule('warmth-chat-dust', '*/5 * * * *', 'select public.warmth_link__dust()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 匯出 ---------- */
create or replace function public.warmth_link__export_chat(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'favorites', (select coalesce(jsonb_agg(jsonb_build_object('at', f.at, 'note', f.note) || case when public.warmth_link__sees(m, p_me) then jsonb_build_object('from', public.warmth_link__called(p_me, m.room_id, m.sender_id), 'sent', m.created_at, 'text', public.warmth_link__gist(m, 2000)) else '{"gone":true}'::jsonb end order by f.seq), '[]'::jsonb)
      from public.warmth_friend_marks f join public.warmth_link_messages m on m.id = f.mid where f.pid = p_me),
    'bookmarks', (select coalesce(jsonb_agg(jsonb_build_object('topic', t.name, 'note', b.note, 'at', b.made) || case when public.warmth_link__sees(m, p_me) then jsonb_build_object('from', public.warmth_link__called(p_me, m.room_id, m.sender_id), 'sent', m.created_at, 'text', public.warmth_link__gist(m, 2000)) else '{"gone":true}'::jsonb end order by b.made), '[]'::jsonb)
      from public.warmth_link_bookmarks b join public.warmth_link_messages m on m.id = b.mid left join public.warmth_link_topics t on t.id = b.topic where b.pid = p_me),
    'reminders', (select coalesce(jsonb_agg(jsonb_build_object('due', r.due, 'done', r.state = 'due') order by r.due), '[]'::jsonb) from public.warmth_link_reminders r where r.pid = p_me),
    'scheduled', (select coalesce(jsonb_agg(jsonb_build_object('due', l.due, 'text', l.body, 'failed', l.state = 'fail', 'why', l.why) order by l.due), '[]'::jsonb) from public.warmth_link_later l where l.pid = p_me))
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_threads', 'warmth_link_thumbs', 'warmth_link_topics', 'warmth_link_bookmarks', 'warmth_link_reminders', 'warmth_link_later',
    'warmth_link_bundles', 'warmth_link_bundle_rows', 'warmth_link_copies'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__seat_of', 'warmth_link__seat', 'warmth_link__top', 'warmth_link__sees', 'warmth_link__visible', 'warmth_link__late_seat',
    'warmth_link__thread', 'warmth_link__mj', 'warmth_link__loud', 'warmth_link__sent', 'warmth_link__notify', 'warmth_link__unread',
    'warmth_link__card', 'warmth_link__card_person', 'warmth_link__gist', 'warmth_link__card_merge', 'warmth_link__bundle', 'warmth_link_bundle',
    'warmth_link_bundle_file', 'warmth_link__sent_bytes', 'warmth_link__send', 'warmth_link_send', 'warmth_link__top_text', 'warmth_link_recall',
    'warmth_link_messages', 'warmth_link_read', 'warmth_link_changes', 'warmth_link_clear', 'warmth_link_react', 'warmth_link_manage',
    'warmth_link_thread', 'warmth_link_follow', 'warmth_link_threads', 'warmth_link__thread_unread', 'warmth_link__was', 'warmth_link__called', 'warmth_link__lite',
    'warmth_link__sort', 'warmth_link__place', 'warmth_link__favor', 'warmth_link_favorite', 'warmth_link_favorites', 'warmth_link_topic',
    'warmth_link_bookmark', 'warmth_link_bookmarks', 'warmth_link_remind', 'warmth_link_reminders', 'warmth_link_later', 'warmth_link_later_set',
    'warmth_link_later_drop', 'warmth_link__chat_tick', 'warmth_link_mine', 'warmth_link_find', 'warmth_link_find_all', 'warmth_link_chat_days',
    'warmth_link_forward', 'warmth_link_badge', 'warmth_link_news', 'warmth_link__room_drop', 'warmth_link__dust', 'warmth_link__drop_direct',
    'warmth_link__chat_sweep', 'warmth_link__export_chat']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

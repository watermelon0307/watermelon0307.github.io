-- 裝扮：頭像框、氣泡、聊天背景、進場、像素形象、表情包、主題工坊。
-- 需要 20270104、20270109、20270311、20270312、20270313。可以重複執行。
--
-- 一定要成立的事：
-- · 伺服器只收「選項」：樣式名、#rrggbb、範圍內的整數、自己放的圖。看不懂的欄位、網址、CSS 一律退回，別人的畫面不可能被塞東西。
-- · 別人看得到我的只有：頭像框、氣泡、進場、像素形象、代表色。背景和「對方的氣泡」是我自己的畫面，不會給出去。
-- · 封鎖（任一邊）、沒有這個人、沒有裝扮，回應完全一樣：就是沒有這一列。
-- · 兩個人共用的背景要兩邊都同意；任何一邊隨時可以換回自己的。
-- · 隱身的人不會有進場。
begin;
set local lock_timeout = '5s';

/* ---------- 表 ---------- */
-- 我的裝扮，一個人一列。look：{ frame, bubble, them, enter, pixel, bg, acc }，每一欄的格式見 __outfit_clean
create table if not exists public.warmth_link_outfits (
  user_id uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  look jsonb not null default '{}'::jsonb check (jsonb_typeof(look) = 'object' and octet_length(look::text) <= 6000),
  rev integer not null default 1,
  at timestamptz not null default now()
);
-- 只有這個聊天室這樣（只影響我自己的畫面）
create table if not exists public.warmth_link_outfit_rooms (
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  look jsonb not null default '{}'::jsonb check (jsonb_typeof(look) = 'object' and octet_length(look::text) <= 6000),
  at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists warmth_link_outfit_rooms_user on public.warmth_link_outfit_rooms (user_id);
-- 兩個人用同一張：ask 是還在等對方回答的那一張，答應之前不影響現在用的
create table if not exists public.warmth_link_backdrops (
  room_id uuid primary key references public.warmth_link_rooms(id) on delete cascade,
  look jsonb check (octet_length(look::text) <= 6000),
  by_id uuid references public.warmth_link_profiles(id) on delete set null,
  ask jsonb check (octet_length(ask::text) <= 6000),
  ask_by uuid references public.warmth_link_profiles(id) on delete set null,
  ask_at timestamptz,
  at timestamptz not null default now()
);
create index if not exists warmth_link_backdrops_by on public.warmth_link_backdrops (by_id);
create index if not exists warmth_link_backdrops_ask on public.warmth_link_backdrops (ask_by);
-- 上一次進場：同一個人在同一個聊天室十分鐘一次
create table if not exists public.warmth_link_entrances (
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists warmth_link_entrances_user on public.warmth_link_entrances (user_id);

create table if not exists public.warmth_link_themes (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  look jsonb not null check (jsonb_typeof(look) = 'object' and octet_length(look::text) <= 6000),
  who text not null default 'me' check (who in ('me', 'friends', 'all')),
  cover uuid references public.warmth_link_media(id) on delete set null,
  from_id uuid references public.warmth_link_themes(id) on delete set null,
  from_name text check (char_length(from_name) <= 20),
  held_at timestamptz,      -- 三個人檢舉過：先收起來等人看
  gone_at timestamptz,      -- 刪掉一小時內可以復原
  shared_at timestamptz,
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_link_themes_owner on public.warmth_link_themes (owner, at desc);
create index if not exists warmth_link_themes_new on public.warmth_link_themes (shared_at desc) where who = 'all' and gone_at is null and held_at is null;
create index if not exists warmth_link_themes_from on public.warmth_link_themes (from_id);
create index if not exists warmth_link_themes_cover on public.warmth_link_themes (cover);
create table if not exists public.warmth_link_theme_likes (
  theme uuid not null references public.warmth_link_themes(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  primary key (theme, user_id)
);
create index if not exists warmth_link_theme_likes_user on public.warmth_link_theme_likes (user_id, at desc);
create table if not exists public.warmth_link_theme_uses (
  theme uuid not null references public.warmth_link_themes(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  primary key (theme, user_id)
);
create index if not exists warmth_link_theme_uses_user on public.warmth_link_theme_uses (user_id);

create table if not exists public.warmth_link_sticker_packs (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  pos integer not null default 0,
  gone_at timestamptz,
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_link_sticker_packs_owner on public.warmth_link_sticker_packs (owner, pos);
create table if not exists public.warmth_link_stickers (
  id uuid primary key,
  pack uuid not null references public.warmth_link_sticker_packs(id) on delete cascade,
  media uuid not null references public.warmth_link_media(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 20),
  pos integer not null default 0,
  gone_at timestamptz,
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_link_stickers_pack on public.warmth_link_stickers (pack, pos);
create index if not exists warmth_link_stickers_media on public.warmth_link_stickers (media);

-- 東西真的沒了，它用到的圖也放掉
create or replace function public.warmth_link__outfit_end() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.warmth_link_media_uses where ref = any (case tg_table_name
    when 'warmth_link_outfits' then array['look:' || (to_jsonb(old) ->> 'user_id')]
    when 'warmth_link_outfit_rooms' then array['lookr:' || (to_jsonb(old) ->> 'room_id') || ':' || (to_jsonb(old) ->> 'user_id')]
    when 'warmth_link_backdrops' then array['drop:' || (to_jsonb(old) ->> 'room_id'), 'drop:' || (to_jsonb(old) ->> 'room_id') || ':ask']
    when 'warmth_link_themes' then array['theme:' || (to_jsonb(old) ->> 'id')]
    else array['sticker:' || (to_jsonb(old) ->> 'id')] end);
  return null;
end $$;
create or replace trigger warmth_link_outfit_end after delete on public.warmth_link_outfits for each row execute function public.warmth_link__outfit_end();
create or replace trigger warmth_link_outfit_room_end after delete on public.warmth_link_outfit_rooms for each row execute function public.warmth_link__outfit_end();
create or replace trigger warmth_link_backdrop_end after delete on public.warmth_link_backdrops for each row execute function public.warmth_link__outfit_end();
create or replace trigger warmth_link_theme_end after delete on public.warmth_link_themes for each row execute function public.warmth_link__outfit_end();
create or replace trigger warmth_link_sticker_end after delete on public.warmth_link_stickers for each row execute function public.warmth_link__outfit_end();

/* ---------- 一欄一欄檢查 ---------- */
create or replace function public.warmth_link__outfit_keys(p jsonb, p_keys text[], p_max integer, p_what text) returns void
language plpgsql immutable security definer set search_path = '' as $$
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'LINK_BAD: %的格式不對，重新選一次', p_what; end if;
  if octet_length(p::text) > p_max then raise exception 'LINK_TOO_BIG: %的資料太大', p_what; end if;
  if exists (select from jsonb_object_keys(p) k where k <> all (p_keys)) then raise exception 'LINK_BAD: %有看不懂的設定，更新 WARMTH 之後再試', p_what; end if;
end $$;
create or replace function public.warmth_link__outfit_hex(p jsonb, p_key text) returns text
language plpgsql immutable security definer set search_path = '' as $$
begin
  if jsonb_typeof(p -> p_key) is null or jsonb_typeof(p -> p_key) = 'null' then return null; end if;
  if jsonb_typeof(p -> p_key) <> 'string' or (p ->> p_key) !~ '^#[0-9a-f]{6}$' then raise exception 'LINK_BAD: 顏色的格式不對'; end if;
  return p ->> p_key;
end $$;
create or replace function public.warmth_link__outfit_num(p jsonb, p_key text, p_min integer, p_max integer) returns integer
language plpgsql immutable security definer set search_path = '' as $$
declare n integer;
begin
  if jsonb_typeof(p -> p_key) is null or jsonb_typeof(p -> p_key) = 'null' then return null; end if;
  n := public.warmth_link__int(p, p_key, p_min, p_max);
  if n is null then raise exception 'LINK_BAD: 數值超出範圍'; end if;
  return n;
end $$;
-- 樣式名：小寫英文。以後多了新的樣式，舊版會退回最素的那一種，不用動資料庫
create or replace function public.warmth_link__outfit_kind(p jsonb, p_what text) returns text
language plpgsql immutable security definer set search_path = '' as $$
begin
  if jsonb_typeof(p -> 'k') is distinct from 'string' or (p ->> 'k') !~ '^[a-z]{2,12}$' then raise exception 'LINK_BAD: 沒有這種%', p_what; end if;
  return p ->> 'k';
end $$;
-- 圖只能是自己放的、傳完的
create or replace function public.warmth_link__outfit_pic(p_me uuid, p jsonb, p_max integer) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid;
begin
  if jsonb_typeof(p -> 'm') is distinct from 'string' or (p ->> 'm') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'LINK_BAD: 圖片的格式不對'; end if;
  select f.id into v from public.warmth_link_media f where f.id = (p ->> 'm')::uuid and f.owner = p_me and f.have = f.parts and f.mime like 'image/%' and f.size <= p_max;
  if v is null then raise exception 'LINK_BAD: 圖片已經不在了，重新選一次'; end if;
  return v;
end $$;

-- 氣泡 { k 樣式, c 底色, l 線色, r 圓角 0–24, t 尾巴 }。底色不給＝跟著日夜
create or replace function public.warmth_link__outfit_bubble(p jsonb) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
begin
  perform public.warmth_link__outfit_keys(p, array['k', 'c', 'l', 'r', 't'], 300, '氣泡');
  if p ? 't' and coalesce(p ->> 't', 'none') not in ('none', 'nub', 'tail') then raise exception 'LINK_BAD: 沒有這種尾巴'; end if;
  return jsonb_strip_nulls(jsonb_build_object('k', public.warmth_link__outfit_kind(p, '氣泡'), 'c', public.warmth_link__outfit_hex(p, 'c'), 'l', public.warmth_link__outfit_hex(p, 'l'),
    'r', public.warmth_link__outfit_num(p, 'r', 0, 24), 't', p ->> 't'));
end $$;
-- 背景 { k:'photo', m 圖, blur 0–20, dim 0–70 } 或 { k 紙, c 主色 }
create or replace function public.warmth_link__outfit_bg(p_me uuid, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare k text;
begin
  perform public.warmth_link__outfit_keys(p, array['k', 'm', 'c', 'blur', 'dim'], 300, '背景'); k := public.warmth_link__outfit_kind(p, '背景');
  if k = 'photo' then
    return jsonb_strip_nulls(jsonb_build_object('k', k, 'm', public.warmth_link__outfit_pic(p_me, p, 1700000), 'blur', public.warmth_link__outfit_num(p, 'blur', 0, 20), 'dim', public.warmth_link__outfit_num(p, 'dim', 0, 70)));
  end if;
  if p ? 'm' then raise exception 'LINK_BAD: 這種背景不用圖片'; end if;
  return jsonb_strip_nulls(jsonb_build_object('k', k, 'c', public.warmth_link__outfit_hex(p, 'c')));
end $$;
-- 頭像框：畫好的一張透明圖。k 圖要蓋多大（頭像直徑的千分之幾）、c 小尺寸時那一圈的兩個顏色、s 不是圓形時頭像要照著剪的外形（−1000 到 1000 的點）
create or replace function public.warmth_link__outfit_frame(p_me uuid, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare n integer := null; v_name text;
begin
  perform public.warmth_link__outfit_keys(p, array['m', 'n', 'k', 'c', 's'], 2400, '頭像框');
  if jsonb_typeof(p -> 'c') is distinct from 'array' or jsonb_array_length(p -> 'c') not between 1 and 2 or exists (select from jsonb_array_elements(p -> 'c') x where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^#[0-9a-f]{6}$') then raise exception 'LINK_BAD: 頭像框的顏色不對'; end if;
  if p ? 's' then
    if jsonb_typeof(p -> 's') <> 'array' then raise exception 'LINK_BAD: 頭像框的外形不對'; end if;
    n := jsonb_array_length(p -> 's');
    if n not between 6 and 240 or n % 2 = 1 or exists (select from jsonb_array_elements(p -> 's') x where jsonb_typeof(x) <> 'number' or (x #>> '{}') !~ '^-?[0-9]{1,4}$') then raise exception 'LINK_BAD: 頭像框的外形不對'; end if;
  end if;
  if public.warmth_link__outfit_num(p, 'k', 1000, 2600) is null then raise exception 'LINK_BAD: 頭像框的大小不對'; end if;
  v_name := public.warmth_link__line(p ->> 'n', 24); perform public.warmth_link__safe(v_name);
  return jsonb_strip_nulls(jsonb_build_object('m', public.warmth_link__outfit_pic(p_me, p, 61440), 'n', nullif(v_name, ''), 'k', (p ->> 'k')::integer, 'c', p -> 'c', 's', case when n is not null then p -> 's' end));
end $$;
-- 進場 { k 動作, t 要說的一句（最多 12 字） }
create or replace function public.warmth_link__outfit_enter(p jsonb) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
declare t text := public.warmth_link__line(p ->> 't', 12);
begin
  perform public.warmth_link__outfit_keys(p, array['k', 't'], 300, '進場'); perform public.warmth_link__safe(t);
  return jsonb_strip_nulls(jsonb_build_object('k', public.warmth_link__outfit_kind(p, '進場'), 't', nullif(t, '')));
end $$;
-- 整套：只收 p_keys 裡的欄位。值是 null 的留著，讓呼叫的人知道「這一欄要清掉」
create or replace function public.warmth_link__outfit_clean(p_me uuid, p jsonb, p_keys text[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare k text; v jsonb; r jsonb := '{}'::jsonb;
begin
  perform public.warmth_link__outfit_keys(p, p_keys, 6000, '裝扮');
  for k, v in select * from jsonb_each(p) loop
    r := r || jsonb_build_object(k, case when jsonb_typeof(v) = 'null' then null else case k
      when 'bubble' then public.warmth_link__outfit_bubble(v)
      when 'them' then public.warmth_link__outfit_bubble(v)
      when 'bg' then public.warmth_link__outfit_bg(p_me, v)
      when 'frame' then public.warmth_link__outfit_frame(p_me, v)
      when 'enter' then public.warmth_link__outfit_enter(v)
      when 'acc' then to_jsonb(public.warmth_link__outfit_hex(p, 'acc'))
      when 'pixel' then to_jsonb(public.warmth_link__outfit_code(v)) end end);
  end loop;
  return r;
end $$;
-- 像素形象的短碼：p1 開頭，後面是每個部位的選項
create or replace function public.warmth_link__outfit_code(p jsonb) returns text
language plpgsql immutable security definer set search_path = '' as $$
begin
  if jsonb_typeof(p) is distinct from 'string' or (p #>> '{}') !~ '^p1[0-9a-z]{8,40}$' then raise exception 'LINK_BAD: 像素形象的資料不對'; end if;
  return p #>> '{}';
end $$;
create or replace function public.warmth_link__outfit_media(p_look jsonb) returns uuid[]
language sql immutable security definer set search_path = '' as $$
  select array_remove(array[(p_look #>> '{bg,m}')::uuid, (p_look #>> '{frame,m}')::uuid], null)
$$;
-- 用別人的主題：圖片複製一份成我的，原作者之後刪掉或收回，我這邊不會變成一片空白。同一張只複製一次
create or replace function public.warmth_link__outfit_take(p_me uuid, p_look jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare part text; f public.warmth_link_media; mine uuid; used bigint; r jsonb := p_look;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_me::text, 1));
  foreach part in array array['bg', 'frame'] loop
    continue when r #>> array[part, 'm'] is null; f := null; mine := null;
    select * into f from public.warmth_link_media where id = (r #>> array[part, 'm'])::uuid and have = parts;
    if f.id is null then r := r - part; continue; end if;
    continue when f.owner = p_me;
    select id into mine from public.warmth_link_media where owner = p_me and have = parts and info ->> 'from' = f.id::text limit 1;
    if mine is null then
      select coalesce(sum(size), 0) into used from public.warmth_link_media where owner = p_me;
      if used + f.size > 300 * 1024 * 1024 then raise exception 'LINK_LIMIT: 你的空間滿了（300 MB），先刪掉一些舊的照片或影片'; end if;
      mine := gen_random_uuid();
      insert into public.warmth_link_media(id, owner, mime, name, size, parts, have, info) values (mine, p_me, f.mime, '', f.size, f.parts, f.have, f.info || jsonb_build_object('from', f.id));
      insert into public.warmth_link_media_parts(media, n, content) select mine, n, content from public.warmth_link_media_parts where media = f.id;
    end if;
    r := jsonb_set(r, array[part, 'm'], to_jsonb(mine));
  end loop;
  return r;
end $$;

/* ---------- 我的裝扮 ---------- */
create or replace function public.warmth_link__outfit_j(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('look', look, 'rev', rev, 'at', at) from public.warmth_link_outfits where user_id = p_me), jsonb_build_object('look', '{}'::jsonb, 'rev', 0))
$$;
-- 告訴看得到我的人「有人換了裝扮」：只是提示，內容他們自己再來拿
create or replace function public.warmth_link__outfit_tell(p_me uuid) returns void
language sql volatile security definer set search_path = '' as $$
  select public.warmth_link__wake(array(select x from (select p_me as x union select friend_id from public.warmth_link_friends where user_id = p_me
    union select b.user_id from public.warmth_link_members a join public.warmth_link_members b on b.room_id = a.room_id where a.user_id = p_me) q order by x = p_me desc limit 600), 'home')
$$;
create or replace function public.warmth_link__outfit_put(p_me uuid, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare o public.warmth_link_outfits; v jsonb;
begin
  insert into public.warmth_link_outfits(user_id, rev) values (p_me, 0) on conflict do nothing;
  select * into o from public.warmth_link_outfits where user_id = p_me for update;
  v := jsonb_strip_nulls(o.look || p_patch);
  if v = o.look and o.rev > 0 then return public.warmth_link__outfit_j(p_me); end if;
  update public.warmth_link_outfits set look = v, rev = rev + 1, at = clock_timestamp() where user_id = p_me;
  perform public.warmth_link__media_use(p_me, 'look:' || p_me, public.warmth_link__outfit_media(v));
  if (v - array['bg', 'them']) is distinct from (o.look - array['bg', 'them']) then perform public.warmth_link__outfit_tell(p_me); else perform public.warmth_link__wake(array[p_me], 'home'); end if;
  return public.warmth_link__outfit_j(p_me);
end $$;
create or replace function public.warmth_link_outfit() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return public.warmth_link__outfit_j(me);
end $$;
-- 只給要改的欄位；值是 null＝拿掉
create or replace function public.warmth_link_outfit_set(p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__hit(me, 'outfit', 120, interval '1 hour', '換得太頻繁了，等一下再換');
  return public.warmth_link__outfit_put(me, public.warmth_link__outfit_clean(me, p_patch, array['frame', 'bubble', 'them', 'enter', 'pixel', 'bg', 'acc']));
end $$;

-- 別人身上的裝扮。好友和同一個聊天室的人看得到全部；其他人只看得到頭像框和像素形象，保護中的帳號什麼都不給
create or replace function public.warmth_link_wears(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  if coalesce(cardinality(p_ids), 0) > 60 then raise exception 'LINK_BAD: 一次最多問 60 位'; end if;
  return jsonb_build_object('people', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', o.user_id, 'v', o.rev, 'frame', o.look -> 'frame', 'pixel', o.look -> 'pixel',
      'bubble', case when n.near then o.look -> 'bubble' end, 'enter', case when n.near then o.look -> 'enter' end, 'acc', case when n.near then o.look -> 'acc' end)))
    from public.warmth_link_outfits o cross join lateral (select o.user_id = me or public.warmth_link__is_friend(me, o.user_id) or exists (
      select from public.warmth_link_members a join public.warmth_link_members b on b.room_id = a.room_id and b.user_id = o.user_id where a.user_id = me) as near) n
    where o.user_id = any (coalesce(p_ids, '{}')) and o.look ?| array['frame', 'pixel', 'bubble', 'enter', 'acc'] and not public.warmth_link__is_blocked(me, o.user_id) and (n.near or not public.warmth_link__minor(o.user_id))), '[]'::jsonb));
end $$;

/* ---------- 這個聊天室的樣子 ---------- */
create or replace function public.warmth_link__outfit_peer(p_room uuid, p_me uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case when kind = 'direct' then case when a_id = p_me then b_id else a_id end end from public.warmth_link_rooms where id = p_room
$$;
create or replace function public.warmth_link__outfit_room_j(p_room uuid, p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.warmth_link_backdrops; peer uuid := public.warmth_link__outfit_peer(p_room, p_me); near boolean;
begin
  near := peer is not null and not public.warmth_link__is_blocked(p_me, peer);
  if near then select * into d from public.warmth_link_backdrops where room_id = p_room; end if;
  return jsonb_build_object('mine', coalesce((select look from public.warmth_link_outfit_rooms where room_id = p_room and user_id = p_me), '{}'::jsonb),
    'can', near and public.warmth_link__is_friend(p_me, peer), 'now', clock_timestamp(),
    'shared', case when d.look is not null then jsonb_build_object('look', d.look, 'by', d.by_id, 'at', d.at) end,
    'ask', case when d.ask is not null and d.ask_by is not null then jsonb_build_object('look', d.ask, 'by', d.ask_by, 'mine', d.ask_by = p_me, 'at', d.ask_at) end);
end $$;
create or replace function public.warmth_link__outfit_room_put(p_me uuid, p_room uuid, p_patch jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v jsonb;
begin
  insert into public.warmth_link_outfit_rooms(room_id, user_id) values (p_room, p_me) on conflict do nothing;
  select jsonb_strip_nulls(look || p_patch) into v from public.warmth_link_outfit_rooms where room_id = p_room and user_id = p_me for update;
  if v = '{}'::jsonb then delete from public.warmth_link_outfit_rooms where room_id = p_room and user_id = p_me; return; end if;
  update public.warmth_link_outfit_rooms set look = v, at = clock_timestamp() where room_id = p_room and user_id = p_me;
  perform public.warmth_link__media_use(p_me, 'lookr:' || p_room || ':' || p_me, public.warmth_link__outfit_media(v));
end $$;
-- 不給 p_patch＝只是看
create or replace function public.warmth_link_outfit_room(p_room uuid, p_patch jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__member(p_room, me);
  if p_patch is not null then
    perform public.warmth_link__hit(me, 'outfit', 120, interval '1 hour', '換得太頻繁了，等一下再換');
    perform public.warmth_link__outfit_room_put(me, p_room, public.warmth_link__outfit_clean(me, p_patch, array['bubble', 'them', 'bg', 'acc']));
    perform public.warmth_link__wake(array[me], 'home');
  end if;
  return public.warmth_link__outfit_room_j(p_room, me);
end $$;

-- 兩個人用同一張。ask 提議（p_look：{ bg, bubble, acc, name }）、yes／no 對方回答、cancel 收回提議、off 換回自己的
create or replace function public.warmth_link__backdrop_ask(p_me uuid, p_room uuid, p_look jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare d public.warmth_link_backdrops; peer uuid; v jsonb; v_name text := public.warmth_link__line(p_look ->> 'name', 20);
begin
  perform public.warmth_link__member(p_room, p_me); peer := public.warmth_link__outfit_peer(p_room, p_me);
  if peer is null then raise exception 'LINK_BAD: 兩個人的聊天才能共用背景'; end if;
  if public.warmth_link__is_blocked(p_me, peer) or not public.warmth_link__is_friend(p_me, peer) then raise exception 'LINK_FORBIDDEN: 還不是好友，不能共用背景'; end if;
  perform public.warmth_link__hit(p_me, 'backdrop', 20, interval '1 day', '今天提議很多次了，明天再試'); perform public.warmth_link__safe(v_name);
  v := jsonb_strip_nulls(public.warmth_link__outfit_clean(p_me, p_look - 'name', array['bg', 'bubble', 'acc']));
  if v = '{}'::jsonb then raise exception 'LINK_BAD: 先選一張背景'; end if;
  if v_name <> '' then v := v || jsonb_build_object('name', v_name); end if;
  insert into public.warmth_link_backdrops(room_id) values (p_room) on conflict do nothing;
  select * into d from public.warmth_link_backdrops where room_id = p_room for update;
  if d.ask is not null and d.ask_by = peer then raise exception 'LINK_TOO_LATE: 對方剛提議了一張，先看看那一張'; end if;
  delete from public.warmth_link_media_uses where ref = 'drop:' || p_room || ':ask';
  update public.warmth_link_backdrops set ask = v, ask_by = p_me, ask_at = clock_timestamp() where room_id = p_room;
  perform public.warmth_link__media_use(p_me, 'drop:' || p_room || ':ask', public.warmth_link__outfit_media(v));
  if d.ask is null then perform public.warmth_link__sys(p_room, p_me, public.warmth_link__name(p_me) || ' 提議兩個人用同一張聊天背景', '{"t":"backdrop"}'::jsonb, false); end if;
  perform public.warmth_link__wake(array[p_me, peer], 'home');
end $$;
create or replace function public.warmth_link_backdrop(p_room uuid, p_action text, p_look jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); d public.warmth_link_backdrops; peer uuid; say text;
begin
  perform public.warmth_link__member(p_room, me); peer := public.warmth_link__outfit_peer(p_room, me);
  if p_action = 'ask' then perform public.warmth_link__backdrop_ask(me, p_room, p_look); return public.warmth_link__outfit_room_j(p_room, me); end if;
  if p_action is null or p_action not in ('yes', 'no', 'cancel', 'off') then raise exception 'LINK_BAD: 沒有這個動作'; end if;
  select * into d from public.warmth_link_backdrops where room_id = p_room for update;
  if p_action = 'off' then
    if d.look is not null then update public.warmth_link_backdrops set look = null, by_id = null, at = clock_timestamp() where room_id = p_room; delete from public.warmth_link_media_uses where ref = 'drop:' || p_room; say := public.warmth_link__name(me) || ' 換回自己的聊天背景'; end if;
  elsif d.ask is null or d.ask_by is null or (p_action = 'cancel') <> (d.ask_by = me) then raise exception 'LINK_TOO_LATE: 這個提議已經收回了';
  elsif p_action = 'yes' then
    if public.warmth_link__is_blocked(me, peer) or not public.warmth_link__is_friend(me, peer) then raise exception 'LINK_FORBIDDEN: 還不是好友，不能共用背景'; end if;
    delete from public.warmth_link_media_uses where ref = 'drop:' || p_room;
    update public.warmth_link_media_uses set ref = 'drop:' || p_room where ref = 'drop:' || p_room || ':ask';
    update public.warmth_link_backdrops set look = d.ask, by_id = d.ask_by, ask = null, ask_by = null, ask_at = null, at = clock_timestamp() where room_id = p_room;
    -- 答應了就是要看到一樣的：兩邊在這個聊天室自己設的先拿掉，之後想改還是可以改
    perform public.warmth_link__outfit_room_put(u, p_room, '{"bg":null,"bubble":null,"acc":null}'::jsonb) from unnest(array[me, peer]) u where exists (select from public.warmth_link_outfit_rooms where room_id = p_room and user_id = u);
    say := '現在兩個人用同一張聊天背景';
  else
    delete from public.warmth_link_media_uses where ref = 'drop:' || p_room || ':ask';
    update public.warmth_link_backdrops set ask = null, ask_by = null, ask_at = null where room_id = p_room;
  end if;
  if say is not null and peer is not null and not public.warmth_link__is_blocked(me, peer) then perform public.warmth_link__sys(p_room, me, say, '{"t":"backdrop"}'::jsonb, false); end if;
  if peer is not null then perform public.warmth_link__wake(array[me, peer], 'home'); end if;
  return public.warmth_link__outfit_room_j(p_room, me);
end $$;

/* ---------- 進場 ---------- */
-- 我打開聊天室。對方也正開著才看得到（他的畫面收到提示再來問 enters），沒開著就什麼都沒有。隱身、大群組不送
create or replace function public.warmth_link_enter(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); who uuid[]; ok boolean := false;
begin
  perform public.warmth_link__member(p_room, me);
  if not exists (select from public.warmth_link_outfits where user_id = me and look ? 'enter') or exists (select from public.warmth_link_profiles where id = me and presence = 'hidden') then return '{"on":false}'::jsonb; end if;
  select array_agg(user_id) into who from public.warmth_link_members where room_id = p_room and user_id <> me and not public.warmth_link__is_blocked(me, user_id);
  if coalesce(cardinality(who), 0) not between 1 and 30 then return '{"on":false}'::jsonb; end if;
  insert into public.warmth_link_entrances(room_id, user_id, at) values (p_room, me, clock_timestamp())
    on conflict (room_id, user_id) do update set at = excluded.at where public.warmth_link_entrances.at < clock_timestamp() - interval '10 minutes' returning true into ok;
  if ok then perform public.warmth_link__wake(who, 'home'); end if;
  return jsonb_build_object('on', coalesce(ok, false));
end $$;
create or replace function public.warmth_link_enters(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__member(p_room, me);
  return jsonb_build_object('people', coalesce((select jsonb_agg(jsonb_build_object('id', e.user_id, 'nickname', p.nickname, 'enter', o.look -> 'enter', 'at', e.at) order by e.at)
    from public.warmth_link_entrances e join public.warmth_link_outfits o on o.user_id = e.user_id and o.look ? 'enter' join public.warmth_link_profiles p on p.id = e.user_id and p.presence <> 'hidden'
    join public.warmth_link_members m on m.room_id = e.room_id and m.user_id = e.user_id
    where e.room_id = p_room and e.user_id <> me and e.at > clock_timestamp() - interval '20 seconds' and not public.warmth_link__is_blocked(me, e.user_id)), '[]'::jsonb));
end $$;

/* ---------- 主題 ---------- */
create or replace function public.warmth_link__theme_sees(p_me uuid, t public.warmth_link_themes) returns boolean
language sql stable security definer set search_path = '' as $$
  select t.id is not null and t.gone_at is null and (t.owner = p_me or (t.held_at is null and t.who <> 'me' and public.warmth_link__sees(p_me, t.owner, t.who)))
$$;
create or replace function public.warmth_link__theme_get(p_me uuid, p_id uuid) returns public.warmth_link_themes
language plpgsql stable security definer set search_path = '' as $$
declare t public.warmth_link_themes;
begin
  select * into t from public.warmth_link_themes where id = p_id;
  if not coalesce(public.warmth_link__theme_sees(p_me, t), false) then raise exception 'LINK_NOT_FOUND: 這個主題已經不在了，或沒有對你開放'; end if;
  return t;
end $$;
-- 出處：看得到原來那一個的人才看得到是誰做的，看不到的只知道名字
create or replace function public.warmth_link__theme_j(p_me uuid, t public.warmth_link_themes, p_full boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.warmth_link_themes; mine boolean := t.owner = p_me;
begin
  if t.from_id is not null then select * into s from public.warmth_link_themes where id = t.from_id; if not coalesce(public.warmth_link__theme_sees(p_me, s), false) then s := null; end if; end if;
  return jsonb_strip_nulls(jsonb_build_object('id', t.id, 'name', t.name, 'look', t.look, 'mine', mine, 'who', case when mine then t.who end, 'pass', case when t.who = 'all' and not public.warmth_link__minor(t.owner) or mine and t.who <> 'me' then true end, 'cover', t.cover, 'at', coalesce(case when not mine then t.shared_at end, t.at),
    'held', case when mine and t.held_at is not null then true end,
    'by', case when p_full then public.warmth_link__pj(t.owner) else jsonb_build_object('id', t.owner, 'nickname', public.warmth_link__name(t.owner)) end,
    'likes', (select count(*) from public.warmth_link_theme_likes where theme = t.id), 'liked', exists (select from public.warmth_link_theme_likes where theme = t.id and user_id = p_me),
    'uses', (select count(*) from public.warmth_link_theme_uses where theme = t.id),
    'from', case when t.from_name is not null then jsonb_build_object('name', t.from_name, 'id', s.id, 'by', case when s.id is not null then jsonb_build_object('id', s.owner, 'nickname', public.warmth_link__name(s.owner)) end) end));
end $$;
-- 一頁主題。大家的那一區照發布時間走索引，看到夠了就停；搜尋最多往回看三千個
create or replace function public.warmth_link__theme_rows(p_me uuid, p_tab text, p_pat text, p_before timestamptz, p_limit integer) returns table (t public.warmth_link_themes, k timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_to timestamptz := coalesce(p_before, 'infinity');
begin
  if p_tab = 'mine' then
    return query select x, x.at from public.warmth_link_themes x where x.owner = p_me and x.gone_at is null and x.at < v_to and (p_pat = '' or x.name ilike p_pat) order by x.at desc limit p_limit;
  elsif p_tab = 'liked' then
    return query select x, l.at from public.warmth_link_theme_likes l join public.warmth_link_themes x on x.id = l.theme join public.warmth_link_profiles p on p.id = x.owner
      where l.user_id = p_me and l.at < v_to and (p_pat = '' or x.name ilike p_pat or p.nickname ilike p_pat) and public.warmth_link__theme_sees(p_me, x) order by l.at desc limit p_limit;
  elsif p_tab = 'friends' then
    return query select x, x.shared_at from public.warmth_link_friends f join public.warmth_link_themes x on x.owner = f.friend_id join public.warmth_link_profiles p on p.id = x.owner
      where f.user_id = p_me and x.who <> 'me' and x.gone_at is null and x.shared_at < v_to and (p_pat = '' or x.name ilike p_pat or p.nickname ilike p_pat or f.remark ilike p_pat) and public.warmth_link__theme_sees(p_me, x) order by x.shared_at desc limit p_limit;
  else
    return query select q.y, q.at from (select y, y.shared_at as at from public.warmth_link_themes y where y.who = 'all' and y.gone_at is null and y.held_at is null and y.shared_at < v_to order by y.shared_at desc limit 3000) q join public.warmth_link_profiles p on p.id = (q.y).owner
      where (p_pat = '' or (q.y).name ilike p_pat or p.nickname ilike p_pat) and public.warmth_link__sees(p_me, (q.y).owner, 'all') order by q.at desc limit p_limit;
  end if;
end $$;
-- p_tab：mine 我的、friends 好友的、all 大家的、liked 我喜歡的。p_before：上一頁最後一個的 k
create or replace function public.warmth_link_themes(p_tab text default 'all', p_q text default '', p_before timestamptz default null, p_limit integer default 20) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); q text := public.warmth_link__line(p_q, 40); n integer := least(greatest(coalesce(p_limit, 20), 1), 40); r jsonb;
begin
  if p_tab is null or p_tab not in ('mine', 'friends', 'all', 'liked') then raise exception 'LINK_BAD: 沒有這一區'; end if;
  if q <> '' then perform public.warmth_link__hit(me, 'themes', 90, interval '10 minutes', '搜尋太頻繁了，等一下再試'); q := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'; end if;
  select coalesce(jsonb_agg(public.warmth_link__theme_j(me, x.t) || jsonb_build_object('k', x.k) order by x.k desc), '[]'::jsonb) into r from public.warmth_link__theme_rows(me, p_tab, q, p_before, n + 1) x;
  return jsonb_build_object('items', case when jsonb_array_length(r) > n then r - n else r end, 'more', jsonb_array_length(r) > n);
end $$;
create or replace function public.warmth_link_theme(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return public.warmth_link__theme_j(me, public.warmth_link__theme_get(me, p_id), true);
end $$;

create or replace function public.warmth_link__theme_room(p_me uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_me::text, 1));
  if (select count(*) from public.warmth_link_themes where owner = p_me and gone_at is null) >= 30 then raise exception 'LINK_LIMIT: 主題最多 30 個，先刪掉不要的'; end if;
end $$;
create or replace function public.warmth_link_theme_save(p_id uuid, p_name text, p_look jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_themes; v_name text := public.warmth_link__line(p_name, 20); v jsonb;
begin
  if p_id is null then raise exception 'LINK_BAD: 主題沒有編號，重新打開一次'; end if;
  if v_name = '' then raise exception 'LINK_BAD: 先給主題一個名字'; end if;
  perform public.warmth_link__safe(v_name); perform public.warmth_link__hit(me, 'theme', 120, interval '1 hour', '存得太頻繁了，等一下再存');
  v := jsonb_strip_nulls(public.warmth_link__outfit_clean(me, p_look, array['bubble', 'bg', 'frame', 'enter', 'acc']));
  if v = '{}'::jsonb then raise exception 'LINK_BAD: 至少選一樣，氣泡或背景'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into t from public.warmth_link_themes where id = p_id for update;
  if t.id is not null and (t.owner <> me or t.gone_at is not null) then raise exception 'LINK_NOT_FOUND: 這個主題已經不在了'; end if;
  if t.id is null then
    perform public.warmth_link__theme_room(me);
    insert into public.warmth_link_themes(id, owner, name, look) values (p_id, me, v_name, v) returning * into t;
  elsif t.look is distinct from v or t.name <> v_name then
    update public.warmth_link_themes set name = v_name, look = v, at = clock_timestamp(), cover = case when t.look = v then cover end where id = p_id returning * into t;   -- 樣子改了，舊封面就不對了
  end if;
  perform public.warmth_link__media_use(me, 'theme:' || t.id, public.warmth_link__outfit_media(v) || coalesce(array[t.cover], '{}'));
  return public.warmth_link__theme_j(me, t, true);
end $$;
-- 發布或收回。p_who：me 收回、friends 好友、all 所有人（保護中的帳號選所有人也只到好友）
create or replace function public.warmth_link_theme_share(p_id uuid, p_who text, p_cover uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_themes; v_cover uuid;
begin
  if p_who is null or p_who not in ('me', 'friends', 'all') then raise exception 'LINK_BAD: 選一下給誰看'; end if;
  select * into t from public.warmth_link_themes where id = p_id and owner = me and gone_at is null for update;
  if t.id is null then raise exception 'LINK_NOT_FOUND: 這個主題已經不在了'; end if;
  if t.held_at is not null and p_who <> 'me' then raise exception 'LINK_FORBIDDEN: 這個主題被檢舉了，處理好之前只有你看得到'; end if;
  if p_who <> 'me' then perform public.warmth_link__hit(me, 'themeshare', 40, interval '1 day', '今天發布很多次了，明天再來'); end if;
  if p_cover is not null then v_cover := public.warmth_link__outfit_pic(me, jsonb_build_object('m', p_cover), 700000); end if;
  update public.warmth_link_themes set who = p_who, cover = coalesce(v_cover, cover), shared_at = case when p_who = 'me' then null when t.who = 'me' or t.shared_at is null then clock_timestamp() else t.shared_at end where id = p_id returning * into t;
  perform public.warmth_link__media_use(me, 'theme:' || t.id, public.warmth_link__outfit_media(t.look) || coalesce(array[t.cover], '{}'));
  return public.warmth_link__theme_j(me, t, true);
end $$;
create or replace function public.warmth_link_theme_drop(p_id uuid, p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ok boolean;
begin
  if p_back then perform public.warmth_link__theme_room(me); end if;
  update public.warmth_link_themes set gone_at = case when p_back then null else clock_timestamp() end where id = p_id and owner = me and (gone_at is not null) = coalesce(p_back, false) returning true into ok;
  if ok is null and p_back then raise exception 'LINK_TOO_LATE: 太久了，已經清掉了'; end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.warmth_link_theme_like(p_id uuid, p_on boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_themes := public.warmth_link__theme_get(me, p_id);
begin
  if t.owner = me then raise exception 'LINK_BAD: 自己的主題不用按喜歡'; end if;
  perform public.warmth_link__hit(me, 'themelike', 200, interval '1 hour', '按得太快了，等一下再試');
  if p_on then insert into public.warmth_link_theme_likes(theme, user_id) values (p_id, me) on conflict do nothing; else delete from public.warmth_link_theme_likes where theme = p_id and user_id = me; end if;
  return jsonb_build_object('liked', coalesce(p_on, false), 'likes', (select count(*) from public.warmth_link_theme_likes where theme = p_id));
end $$;
-- 用這個主題。p_to：all 我所有的聊天、room 這個聊天室、both 跟對方提議一起用。p_parts：只要其中幾樣
create or replace function public.warmth_link_theme_use(p_id uuid, p_to text default 'all', p_room uuid default null, p_parts text[] default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_themes := public.warmth_link__theme_get(me, p_id); v jsonb; r jsonb; part text;
begin
  if p_to is null or p_to not in ('all', 'room', 'both') then raise exception 'LINK_BAD: 選一下要用在哪裡'; end if;
  perform public.warmth_link__hit(me, 'themeuse', 60, interval '1 hour', '換得太頻繁了，等一下再換');
  if p_to <> 'all' then perform public.warmth_link__member(p_room, me); end if;
  v := t.look;
  foreach part in array array['bubble', 'bg', 'frame', 'enter', 'acc'] loop if (p_parts is not null and part <> all (p_parts)) or (p_to <> 'all' and part in ('frame', 'enter')) then v := v - part; end if; end loop;
  v := public.warmth_link__outfit_take(me, v);
  if v = '{}'::jsonb then raise exception 'LINK_BAD: 至少選一樣'; end if;
  if p_to = 'all' then r := public.warmth_link__outfit_put(me, v);
  elsif p_to = 'room' then perform public.warmth_link__outfit_room_put(me, p_room, v); perform public.warmth_link__wake(array[me], 'home'); r := public.warmth_link__outfit_room_j(p_room, me);
  else perform public.warmth_link__backdrop_ask(me, p_room, v || jsonb_build_object('name', t.name)); r := public.warmth_link__outfit_room_j(p_room, me); end if;
  if t.owner <> me then insert into public.warmth_link_theme_uses(theme, user_id) values (p_id, me) on conflict do nothing; end if;
  return r;
end $$;
-- 複製一份來改：存成我自己的，附上出處。p_new 是新的編號，重送不會變兩份
create or replace function public.warmth_link_theme_copy(p_id uuid, p_new uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_themes; n public.warmth_link_themes;
begin
  if p_new is null then raise exception 'LINK_BAD: 主題沒有編號，重新打開一次'; end if;
  select * into n from public.warmth_link_themes where id = p_new;
  if n.id is not null then if n.owner <> me or n.gone_at is not null then raise exception 'LINK_BAD: 編號衝突，再試一次'; end if; return public.warmth_link__theme_j(me, n, true); end if;
  t := public.warmth_link__theme_get(me, p_id); perform public.warmth_link__hit(me, 'themeuse', 60, interval '1 hour', '換得太頻繁了，等一下再換'); perform public.warmth_link__theme_room(me);
  insert into public.warmth_link_themes(id, owner, name, look, from_id, from_name) values (p_new, me, t.name, public.warmth_link__outfit_take(me, t.look), case when t.owner <> me then t.id else t.from_id end, case when t.owner <> me then t.name else t.from_name end) returning * into n;
  perform public.warmth_link__media_use(me, 'theme:' || n.id, public.warmth_link__outfit_media(n.look));
  return public.warmth_link__theme_j(me, n, true);
end $$;

/* ---------- 分享與檢舉 ---------- */
create or replace function public.warmth_link__outfit_uuid(p text) returns uuid
language sql immutable security definer set search_path = '' as $$
  select case when p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p::uuid end
$$;
create or replace function public.warmth_link__card_theme(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.warmth_link_themes := public.warmth_link__theme_get(p_me, public.warmth_link__outfit_uuid(p_card ->> 'id'));
begin
  if t.who = 'me' then raise exception 'LINK_FORBIDDEN: 先發布給好友或所有人，對方才打得開'; end if;
  if t.owner <> p_me and (t.who <> 'all' or public.warmth_link__minor(t.owner)) then raise exception 'LINK_FORBIDDEN: 這個主題只給好友看，不能再轉出去'; end if;
  return jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.name, 'sub', left(public.warmth_link__name(t.owner), 40) || ' 的主題', 'cover', t.cover, 'body', '[主題] ' || t.name));
end $$;
create or replace function public.warmth_link__evidence_theme(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.warmth_link_themes := public.warmth_link__theme_get(p_me, public.warmth_link__outfit_uuid(p_ref));
begin
  return jsonb_build_object('target', t.owner, 'evidence', jsonb_strip_nulls(jsonb_build_object('name', t.name, 'text', t.look #>> '{enter,t}', 'cover', t.cover, 'photo', t.look #>> '{bg,m}')));
end $$;
create or replace function public.warmth_link__hide_theme(p_ref text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid;
begin
  update public.warmth_link_themes set held_at = coalesce(held_at, now()) where id = public.warmth_link__outfit_uuid(p_ref) returning owner into u;
  if u is not null then perform public.warmth_link__wake(array[u], 'home'); end if;
end $$;

/* ---------- 表情包 ---------- */
create or replace function public.warmth_link__packs_j(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('packs', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'm', s.media, 'name', s.name, 'w', f.info -> 'w', 'h', f.info -> 'h') order by s.pos, s.at) from public.warmth_link_stickers s join public.warmth_link_media f on f.id = s.media where s.pack = k.id and s.gone_at is null), '[]'::jsonb)) order by k.pos, k.at)
    from public.warmth_link_sticker_packs k where k.owner = p_me and k.gone_at is null), '[]'::jsonb))
$$;
create or replace function public.warmth_link_sticker_packs() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return public.warmth_link__packs_j(me);
end $$;
create or replace function public.warmth_link__pack(p_me uuid, p_id uuid) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare v uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_me::text, 1));
  select id into v from public.warmth_link_sticker_packs where id = p_id and owner = p_me and gone_at is null for update;
  if v is null then raise exception 'LINK_NOT_FOUND: 這個表情包已經不在了'; end if;
  return v;
end $$;
-- 新增或改名
create or replace function public.warmth_link_sticker_pack_save(p_id uuid, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_name text := public.warmth_link__line(p_name, 16); k public.warmth_link_sticker_packs;
begin
  if p_id is null or v_name = '' then raise exception 'LINK_BAD: 先給表情包一個名字'; end if;
  perform public.warmth_link__safe(v_name); perform public.warmth_link__hit(me, 'pack', 200, interval '1 hour', '改得太頻繁了，等一下再試'); perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into k from public.warmth_link_sticker_packs where id = p_id for update;
  if k.id is not null and (k.owner <> me or k.gone_at is not null) then raise exception 'LINK_NOT_FOUND: 這個表情包已經不在了'; end if;
  if k.id is null then
    if (select count(*) from public.warmth_link_sticker_packs where owner = me and gone_at is null) >= 20 then raise exception 'LINK_LIMIT: 表情包最多 20 個，先刪掉不要的'; end if;
    insert into public.warmth_link_sticker_packs(id, owner, name, pos) values (p_id, me, v_name, coalesce((select max(pos) + 1 from public.warmth_link_sticker_packs where owner = me), 0));
  else update public.warmth_link_sticker_packs set name = v_name where id = p_id; end if;
  return public.warmth_link__packs_j(me);
end $$;
create or replace function public.warmth_link_sticker_pack_drop(p_id uuid, p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ok boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if p_back and (select count(*) from public.warmth_link_sticker_packs where owner = me and gone_at is null) >= 20 then raise exception 'LINK_LIMIT: 表情包最多 20 個，先刪掉不要的'; end if;
  update public.warmth_link_sticker_packs set gone_at = case when p_back then null else clock_timestamp() end where id = p_id and owner = me and (gone_at is not null) = coalesce(p_back, false) returning true into ok;
  if ok is null and p_back then raise exception 'LINK_TOO_LATE: 太久了，已經清掉了'; end if;
  return public.warmth_link__packs_j(me);
end $$;
create or replace function public.warmth_link_sticker_add(p_id uuid, p_pack uuid, p_media uuid, p_name text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_name text := public.warmth_link__line(p_name, 20); k uuid; v_media uuid;
begin
  if p_id is null then raise exception 'LINK_BAD: 表情沒有編號，再試一次'; end if;
  k := public.warmth_link__pack(me, p_pack); perform public.warmth_link__safe(v_name);
  if exists (select from public.warmth_link_stickers s join public.warmth_link_sticker_packs x on x.id = s.pack where s.id = p_id and x.owner = me) then return public.warmth_link__packs_j(me); end if;
  if (select count(*) from public.warmth_link_stickers where pack = k and gone_at is null) >= 40 then raise exception 'LINK_LIMIT: 一個表情包最多 40 張，放到別的表情包'; end if;
  v_media := public.warmth_link__outfit_pic(me, jsonb_build_object('m', p_media), 102400);
  insert into public.warmth_link_stickers(id, pack, media, name, pos) values (p_id, k, v_media, v_name, coalesce((select max(pos) + 1 from public.warmth_link_stickers where pack = k), 0));
  perform public.warmth_link__media_use(me, 'sticker:' || p_id, array[v_media]);
  return public.warmth_link__packs_j(me);
end $$;
-- 改名字，或搬到另一個表情包（p_pack 不給＝不搬）
create or replace function public.warmth_link_sticker_set(p_id uuid, p_name text, p_pack uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_name text := public.warmth_link__line(p_name, 20); s public.warmth_link_stickers; k uuid;
begin
  perform public.warmth_link__safe(v_name); perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select a.* into s from public.warmth_link_stickers a join public.warmth_link_sticker_packs x on x.id = a.pack where a.id = p_id and x.owner = me and a.gone_at is null;
  if s.id is null then raise exception 'LINK_NOT_FOUND: 這張表情已經不在了'; end if;
  if p_pack is not null and p_pack <> s.pack then
    k := public.warmth_link__pack(me, p_pack);
    if (select count(*) from public.warmth_link_stickers where pack = k and gone_at is null) >= 40 then raise exception 'LINK_LIMIT: 一個表情包最多 40 張，放到別的表情包'; end if;
    update public.warmth_link_stickers set pack = k, pos = coalesce((select max(pos) + 1 from public.warmth_link_stickers where pack = k), 0) where id = p_id;
  end if;
  update public.warmth_link_stickers set name = v_name where id = p_id;
  return public.warmth_link__packs_j(me);
end $$;
create or replace function public.warmth_link_sticker_drop(p_ids uuid[], p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); k uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  update public.warmth_link_stickers s set gone_at = case when p_back then null else clock_timestamp() end from public.warmth_link_sticker_packs x
   where s.id = any (p_ids[1:40]) and x.id = s.pack and x.owner = me and (s.gone_at is not null) = coalesce(p_back, false);
  select s.pack into k from public.warmth_link_stickers s join public.warmth_link_sticker_packs x on x.id = s.pack where x.owner = me and s.gone_at is null group by s.pack having count(*) > 40 limit 1;
  if k is not null then raise exception 'LINK_LIMIT: 一個表情包最多 40 張'; end if;
  return public.warmth_link__packs_j(me);
end $$;
-- 排順序：p_pack 不給＝排表情包，給了＝排那一包裡的表情。沒列到的接在後面
create or replace function public.warmth_link_sticker_order(p_ids uuid[], p_pack uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__hit(me, 'pack', 200, interval '1 hour', '改得太頻繁了，等一下再試');
  if p_pack is null then
    perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
    update public.warmth_link_sticker_packs k set pos = o.n from (select id, row_number() over (order by array_position(p_ids[1:20], id) nulls last, pos, at) as n from public.warmth_link_sticker_packs where owner = me) o where k.id = o.id;
  else
    perform public.warmth_link__pack(me, p_pack);
    update public.warmth_link_stickers k set pos = o.n from (select id, row_number() over (order by array_position(p_ids[1:40], id) nulls last, pos, at) as n from public.warmth_link_stickers where pack = p_pack) o where k.id = o.id;
  end if;
  return public.warmth_link__packs_j(me);
end $$;

/* ---------- 每小時清理 ---------- */
create or replace function public.warmth_link__outfit_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_link_themes where gone_at < now() - interval '1 hour'; get diagnostics n = row_count;
  delete from public.warmth_link_stickers where gone_at < now() - interval '1 hour';
  delete from public.warmth_link_sticker_packs where gone_at < now() - interval '1 hour';
  delete from public.warmth_link_entrances where at < now() - interval '1 day';
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-outfit-sweep', '47 * * * *', 'select public.warmth_link__outfit_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_outfits', 'warmth_link_outfit_rooms', 'warmth_link_backdrops', 'warmth_link_entrances', 'warmth_link_themes', 'warmth_link_theme_likes', 'warmth_link_theme_uses', 'warmth_link_sticker_packs', 'warmth_link_stickers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__outfit_end', 'warmth_link__outfit_keys', 'warmth_link__outfit_hex', 'warmth_link__outfit_num', 'warmth_link__outfit_kind', 'warmth_link__outfit_pic', 'warmth_link__outfit_bubble', 'warmth_link__outfit_bg', 'warmth_link__outfit_frame', 'warmth_link__outfit_enter', 'warmth_link__outfit_clean', 'warmth_link__outfit_code', 'warmth_link__outfit_media', 'warmth_link__outfit_take',
    'warmth_link__outfit_j', 'warmth_link__outfit_tell', 'warmth_link__outfit_put', 'warmth_link_outfit', 'warmth_link_outfit_set', 'warmth_link_wears',
    'warmth_link__outfit_peer', 'warmth_link__outfit_room_j', 'warmth_link__outfit_room_put', 'warmth_link_outfit_room', 'warmth_link__backdrop_ask', 'warmth_link_backdrop', 'warmth_link_enter', 'warmth_link_enters',
    'warmth_link__theme_sees', 'warmth_link__theme_get', 'warmth_link__theme_j', 'warmth_link__theme_rows', 'warmth_link_themes', 'warmth_link_theme', 'warmth_link__theme_room', 'warmth_link_theme_save', 'warmth_link_theme_share', 'warmth_link_theme_drop', 'warmth_link_theme_like', 'warmth_link_theme_use', 'warmth_link_theme_copy',
    'warmth_link__outfit_uuid', 'warmth_link__card_theme', 'warmth_link__evidence_theme', 'warmth_link__hide_theme',
    'warmth_link__packs_j', 'warmth_link_sticker_packs', 'warmth_link__pack', 'warmth_link_sticker_pack_save', 'warmth_link_sticker_pack_drop', 'warmth_link_sticker_add', 'warmth_link_sticker_set', 'warmth_link_sticker_drop', 'warmth_link_sticker_order', 'warmth_link__outfit_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

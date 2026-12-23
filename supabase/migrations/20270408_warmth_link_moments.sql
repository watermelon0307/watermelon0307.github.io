-- 朋友圈：真人好友的動態。
-- 誰看得到，全部在這裡判斷（warmth_link__moment_sees）；網頁只負責畫。看不到的一律回「找不到」，不透露有這一則。
--   private 只有自己｜friends 我允許的好友｜picked、tags 指定的好友或標籤｜except 這些人以外的好友｜public 任何人
--   「允許查看動態」（好友那一列的 see_me）預設是關的，由使用者自己打開。關著的好友只看得到公開的，指定給他也看不到。
--   公開的：好友在時間線看得到；不是好友的人，要從名片、群組、搜尋找到過這個人，才能到他的主頁看。
--   封鎖對每一種都有效。受保護帳號不能公開；變成受保護之後，以前公開的也只剩允許的好友看得到。
--   「我不看他的」（自己那一列的 see_them）、隱藏的好友：只影響時間線、限時動態、通知，點進他的主頁還是看得到。
-- 別人的讚與留言：只看得到「作者的好友，而且也是我的好友」的（跟微信一樣）；回覆還要看得到被回覆的那個人。
-- 限時動態（until）時間一到就不再送出；本人之後在「過期的動態」還看得到，不會被刪。
-- 內容不會給 AI：這裡沒有任何一支函式把動態交給模型。
-- 需要 20270104_warmth_link、20270109_warmth_friends、20270403_warmth_link_contacts、20270404_warmth_link_base。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 資料 ---------- */
create table if not exists public.warmth_link_moments (
  id bigint generated always as identity primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  type text not null check (type ~ '^[a-z]{2,12}$'),
  body text not null default '' check (char_length(body) <= 60000),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 24000),
  media uuid[] not null default '{}' check (cardinality(media) <= 40),
  see text not null default 'friends' check (see in ('public', 'friends', 'tags', 'picked', 'except', 'private')),
  see_ids uuid[] not null default '{}' check (cardinality(see_ids) <= 500),   -- 好友編號或標籤編號
  men uuid[] not null default '{}' check (cardinality(men) <= 10),            -- 提醒誰看
  until timestamptz,                                                          -- 限時動態才有
  ckey uuid,                                                                  -- 客戶端編號：斷線重送不會變兩則
  at timestamptz not null default now(),
  edited_at timestamptz,
  gone boolean not null default false,
  gone_at timestamptz,
  held_at timestamptz,                                                        -- 三個不同的人檢舉：先收起來等人看
  judged_at timestamptz,                                                      -- 上次有人看過的時間，之後的檢舉才重新算
  unique (owner, ckey)
);
create index if not exists warmth_link_moments_owner on public.warmth_link_moments (owner, id desc) where not gone;
create index if not exists warmth_link_moments_story on public.warmth_link_moments (owner, until) where until is not null and not gone;

-- 共同動態的其他作者（發起人是 owner）。只有 20270427 的共同動態會寫；別的種類永遠是空的
do $$ begin
  if not exists (select from pg_attribute where attrelid = 'public.warmth_link_moments'::regclass and attname = 'co' and not attisdropped) then
    drop function if exists public.warmth_link__moment_words(uuid, jsonb, public.warmth_link_moments);   -- 它的預設值用到整列的型別，會擋住加欄位；下面會重建
    alter table public.warmth_link_moments add column co uuid[] not null default '{}';
  end if;
end $$;
create index if not exists warmth_link_moments_co on public.warmth_link_moments using gin (co) where co <> '{}';

create table if not exists public.warmth_link_moment_likes (
  moment bigint not null references public.warmth_link_moments(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (moment, pid)
);
create index if not exists warmth_link_moment_likes_pid on public.warmth_link_moment_likes (pid);

create table if not exists public.warmth_link_moment_comments (
  id bigint generated always as identity primary key,
  moment bigint not null references public.warmth_link_moments(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  to_id bigint references public.warmth_link_moment_comments(id) on delete set null,
  to_pid uuid references public.warmth_link_profiles(id) on delete set null,
  body text not null check (char_length(body) between 1 and 500),
  ckey uuid,
  at timestamptz not null default now(),
  held_at timestamptz,
  unique (pid, ckey)
);
create index if not exists warmth_link_moment_comments_moment on public.warmth_link_moment_comments (moment, id);
create index if not exists warmth_link_moment_comments_to on public.warmth_link_moment_comments (to_id) where to_id is not null;

create table if not exists public.warmth_link_moment_keeps (
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  moment bigint not null references public.warmth_link_moments(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (pid, moment)
);
create index if not exists warmth_link_moment_keeps_moment on public.warmth_link_moment_keeps (moment);

create table if not exists public.warmth_link_moment_hides (
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  moment bigint not null references public.warmth_link_moments(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (pid, moment)
);
create index if not exists warmth_link_moment_hides_moment on public.warmth_link_moment_hides (moment);

-- 限時動態誰看過（只有作者看得到名單；一般動態不記錄誰看過）
create table if not exists public.warmth_link_moment_views (
  moment bigint not null references public.warmth_link_moments(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (moment, pid)
);
create index if not exists warmth_link_moment_views_pid on public.warmth_link_moment_views (pid);

create table if not exists public.warmth_link_moment_notes (
  id bigint generated always as identity primary key,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,       -- 收到通知的人
  actor uuid not null references public.warmth_link_profiles(id) on delete cascade,
  moment bigint not null references public.warmth_link_moments(id) on delete cascade,
  kind text not null check (kind ~ '^[a-z]{3,12}$'),                                    -- like comment reply mention
  comment bigint references public.warmth_link_moment_comments(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists warmth_link_moment_notes_pid on public.warmth_link_moment_notes (pid, id desc);
create index if not exists warmth_link_moment_notes_moment on public.warmth_link_moment_notes (moment);
create index if not exists warmth_link_moment_notes_comment on public.warmth_link_moment_notes (comment) where comment is not null;   -- 刪一則留言要找它的通知：沒有索引，每天的清理會跑不完
create unique index if not exists warmth_link_moment_notes_once on public.warmth_link_moment_notes (pid, actor, moment, kind) where comment is null;

create table if not exists public.warmth_link_moment_marks (
  pid uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  feed_id bigint not null default 0,   -- 時間線看到哪一則
  note_id bigint not null default 0    -- 通知看到哪一則
);

/* ---------- 誰看得到 ---------- */
-- 這個人在不在名單裡：名單可以同時放好友和標籤。標籤看「現在」的成員，移出標籤就看不到了
create or replace function public.warmth_link__moment_in(p_owner uuid, p uuid, p_ids uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select p = any (p_ids) or exists (select from public.warmth_link_tag_members where pid = p_owner and friend = p and tag = any (p_ids))
$$;

create or replace function public.warmth_link__moment_sees(p_me uuid, m public.warmth_link_moments) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare yes boolean;
begin
  if m.id is null or m.gone then return false; end if;
  if m.owner = p_me then return true; end if;
  if m.co <> '{}' then   -- 共同動態：每位作者的設定都要通過（20270427）
    execute 'select public.warmth_link__joint_sees($1, $2)' into yes using p_me, m;
    return coalesce(yes, false);
  end if;
  return public.warmth_link__moment_lets(p_me, m);
end $$;

-- 只看發的那個人的設定
create or replace function public.warmth_link__moment_lets(p_me uuid, m public.warmth_link_moments) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if m.held_at is not null or m.see = 'private' or coalesce(m.until <= now(), false) or public.warmth_link__is_blocked(p_me, m.owner) then return false; end if;
  if m.see = 'public' and m.until is null and not public.warmth_link__minor(m.owner) then return true; end if;
  if not exists (select from public.warmth_link_friends f where f.user_id = m.owner and f.friend_id = p_me and f.see_me) then return false; end if;
  return case m.see when 'public' then true when 'friends' then true
    when 'except' then not public.warmth_link__moment_in(m.owner, p_me, m.see_ids)
    else public.warmth_link__moment_in(m.owner, p_me, m.see_ids) end;
end $$;

-- 刪掉標籤：「這些人以外的好友」選過它的動態，改記當時標籤裡的人，不然刪掉的那一刻他們就看得到以前避開他們的動態
create or replace function public.warmth_link__moment_tag_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.warmth_link_profiles where id = old.pid) then
    update public.warmth_link_moments m set see_ids = array(select x from (select x, 0 as o from unnest(m.see_ids) x where x <> old.id
        union select friend, 1 from public.warmth_link_tag_members where tag = old.id and friend <> all (m.see_ids)) z order by o limit 500)
     where m.owner = old.pid and m.see = 'except' and old.id = any (m.see_ids);
  end if;
  return old;
end $$;
drop trigger if exists warmth_link_moment_tag_gone on public.warmth_link_tags;
create trigger warmth_link_moment_tag_gone before delete on public.warmth_link_tags for each row execute function public.warmth_link__moment_tag_gone();

-- 誰的動態會進我的時間線：好友，而且我想看、沒有隱藏他。他讓不讓我看，交給上面那支一則一則判斷
create or replace function public.warmth_link__moment_pals(p_me uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select f.friend_id from public.warmth_link_friends f where f.user_id = p_me and f.see_them and not f.hidden
$$;

-- 時間線最新的 p_n 則。先照每個人的索引拿出一批候選（便宜），再一則一則判斷看不看得到；
-- 不夠就接著往下拿。這樣好友很多、或有人發了很多不給我看的，也不會漏、不會掃整張表
create or replace function public.warmth_link__moment_feed(p_me uuid, p_top bigint, p_n integer, p_own boolean default true) returns public.warmth_link_moments[]
language plpgsql stable security definer set search_path = '' as $$
declare z public.warmth_link_moments[] := '{}'; who uuid[]; lets boolean[]; mine uuid[]; top bigint := coalesce(p_top, 9223372036854775807); lot integer := least(40, 8 + p_n); ids bigint[]; x public.warmth_link_moments;
begin
  -- 好友沒有開「看我的動態」的，只有公開的看得到；指名給誰看的，先比對有沒有我（含我在他的哪些標籤裡）。看不到的一開始就不要拿：
  -- 有人放了幾千則不給我看的，一則一則跳過去要十幾秒，朋友圈就打不開
  select coalesce(array_agg(p), '{}'), coalesce(array_agg(exists (select from public.warmth_link_friends f where f.user_id = p and f.friend_id = p_me and f.see_me)), '{}') into who, lets from public.warmth_link__moment_pals(p_me) p;
  if p_own then who := who || p_me; lets := lets || true; end if;
  mine := array(select tag from public.warmth_link_tag_members where friend = p_me) || p_me;
  loop
    -- 只拿編號，從新到舊；最後還是一則一則用 __moment_sees 判斷
    ids := array(select m.id from (select a.id from unnest(who, lets) o(pid, lets) cross join lateral (select y.id from public.warmth_link_moments y where y.owner = o.pid and y.id < top and not y.gone and y.until is null
          and (y.owner = p_me or y.see = 'public' or o.lets and (y.see = 'friends' or y.see = 'except' and p_me <> all (y.see_ids) or y.see in ('tags', 'picked') and y.see_ids && mine)) order by y.id desc limit lot) a
      union (select y.id from public.warmth_link_moments y where y.co <> '{}' and y.co && who and y.id < top and not y.gone order by y.id desc limit lot)) m order by m.id desc limit lot);
    foreach top in array ids loop
      select * into x from public.warmth_link_moments where id = top;
      if public.warmth_link__moment_sees(p_me, x) and not exists (select from public.warmth_link_moment_hides h where h.pid = p_me and h.moment = x.id) then z := z || x; end if;
      exit when cardinality(z) >= p_n;
    end loop;
    exit when cardinality(ids) < lot or cardinality(z) >= p_n;
    lot := least(lot * 4, 2000);
  end loop;
  return z;
end $$;

-- 這一則有變化要通知哪些人（只說「有變」，內容各自再問一次）
create or replace function public.warmth_link__moment_crowd(m public.warmth_link_moments) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct g.user_id), '{}') || m.owner || m.co from public.warmth_link_friends g
   where g.friend_id = any (m.owner || m.co) and g.see_them and not g.hidden and m.see <> 'private' and public.warmth_link__moment_sees(g.user_id, m)
$$;

-- 拿一則來動作。p_pal：讚和留言只開放給好友（公開的動態，陌生人可以看，不能留言）
create or replace function public.warmth_link__moment_get(p_me uuid, p_id bigint, p_pal boolean default false) returns public.warmth_link_moments
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_moments;
begin
  select * into m from public.warmth_link_moments where id = p_id;
  if not public.warmth_link__moment_sees(p_me, m) or not (public.warmth_link__met(p_me, m.owner) or exists (select from unnest(m.co) c where public.warmth_link__met(p_me, c))) then raise exception 'LINK_NOT_FOUND: 看不到這則動態，可能已刪除或沒有開放'; end if;
  if p_pal and m.owner <> p_me and p_me <> all (m.co) and not public.warmth_link__is_friend(p_me, m.owner) and not exists (select from unnest(m.co) c where public.warmth_link__is_friend(p_me, c)) then raise exception 'LINK_NOT_FRIEND: 加為好友後才能互動'; end if;
  return m;
end $$;

/* ---------- 整理客戶端給的內容 ---------- */
create or replace function public.warmth_link__moment_uuid(p text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p::uuid end
$$;
-- 陣列裡的編號，照原本的順序、去掉重複與不是編號的
create or replace function public.warmth_link__moment_ids(p jsonb, p_max integer) returns uuid[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(z.x order by z.i), '{}') from (
    select public.warmth_link__moment_uuid(e.v) as x, min(e.i) as i from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality e(v, i)
     where public.warmth_link__moment_uuid(e.v) is not null group by 1 order by 2 limit p_max) z
$$;
-- 一段文字：保留換行，去掉其他控制字元，連續空行最多一行
create or replace function public.warmth_link__moment_text(p text, p_max integer, p_msg text) returns text
language plpgsql immutable set search_path = '' as $$
declare t text := btrim(regexp_replace(regexp_replace(replace(coalesce(p, ''), E'\r', ''), '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]+', '', 'g'), E'\n{4,}', E'\n\n\n', 'g'), E' \n\t');
begin
  if char_length(t) > p_max then raise exception 'LINK_TOO_BIG: %', p_msg; end if;
  return t;
end $$;
create or replace function public.warmth_link__moment_hex(p text) returns text
language sql immutable set search_path = '' as $$ select case when p ~* '^#[0-9a-f]{6}$' then lower(p) end $$;

-- 檔案的種類對不對、是不是都傳完了。順序照客戶端給的
create or replace function public.warmth_link__moment_files(p_me uuid, p_ids uuid[], p_kinds text[]) returns void
language plpgsql stable security definer set search_path = '' as $$
declare i integer; f public.warmth_link_media;
begin
  for i in 1 .. coalesce(cardinality(p_ids), 0) loop
    select * into f from public.warmth_link_media where id = p_ids[i] and owner = p_me;
    if f.id is null or f.have < f.parts then raise exception 'LINK_GONE: 檔案未上傳完成，請重新選擇'; end if;
    if split_part(f.mime, '/', 1) <> coalesce(p_kinds[i], p_kinds[cardinality(p_kinds)]) then raise exception 'LINK_BAD: 檔案格式不符，請重新選擇'; end if;
  end loop;
end $$;

-- 一種動態一支：warmth_link__mtype_<種類>(我, 客戶端給的整份, 檔案) → 要存的 data。不對就報錯。
-- 之後要加新的種類，新增一支同名規則的函式就會生效，不用改這裡。
create or replace function public.warmth_link__mtype_text(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a text := public.warmth_link__moment_hex(p -> 'data' ->> 'a'); b text := public.warmth_link__moment_hex(p -> 'data' ->> 'b');
begin
  if btrim(coalesce(p ->> 'text', '')) = '' then raise exception 'LINK_BAD: 請輸入內容'; end if;
  if cardinality(p_media) > 0 then raise exception 'LINK_BAD: 文字動態不支援檔案'; end if;
  return jsonb_strip_nulls(jsonb_build_object('a', a, 'b', coalesce(b, a)));   -- 限時動態的底色
end $$;
create or replace function public.warmth_link__mtype_image(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare caps jsonb;
begin
  if cardinality(p_media) not between 1 and 9 then raise exception 'LINK_BAD: 請選 1～9 張照片'; end if;
  perform public.warmth_link__moment_files(p_me, p_media, array['image']);
  select jsonb_agg(public.warmth_link__line(p -> 'data' -> 'caps' ->> (i - 1), 60) order by i) into caps from generate_series(1, cardinality(p_media)) i;
  return case when exists (select from jsonb_array_elements_text(caps) x where x <> '') then jsonb_build_object('caps', caps) else '{}'::jsonb end;
end $$;
-- 影片：第二個檔案是封面（客戶端從影片截的一格），時間線只讀封面，按播放才下載影片
create or replace function public.warmth_link__mtype_video(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s integer := public.warmth_link__int(p -> 'data', 'secs', 0, 3600);
begin
  if cardinality(p_media) not between 1 and 2 then raise exception 'LINK_BAD: 一次僅限一段影片'; end if;
  perform public.warmth_link__moment_files(p_me, p_media, array['video', 'image']);
  if s > 62 then raise exception 'LINK_TOO_BIG: 影片最長 60 秒'; end if;
  return jsonb_strip_nulls(jsonb_build_object('secs', s));
end $$;
-- 生活聲音：一段錄音，配一張圖，或一個「時刻」（例如 05:12、巷口）
create or replace function public.warmth_link__mtype_voice(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := p -> 'data'; s integer := public.warmth_link__int(d, 'secs', 1, 3600); w jsonb;
begin
  if cardinality(p_media) not between 1 and 2 then raise exception 'LINK_BAD: 請先錄音'; end if;
  perform public.warmth_link__moment_files(p_me, p_media, array['audio', 'image']);
  if s is null or s > 62 then raise exception 'LINK_TOO_BIG: 錄音最長 60 秒'; end if;
  select jsonb_agg(least(100, greatest(0, round(x::numeric)::integer)) order by i) into w
    from jsonb_array_elements_text(case when jsonb_typeof(d -> 'wave') = 'array' then d -> 'wave' else '[]'::jsonb end) with ordinality z(x, i) where i <= 64 and x ~ '^[0-9]{1,3}(\.[0-9]+)?$';
  return jsonb_strip_nulls(jsonb_build_object('secs', s, 'wave', w, 'time', case when d ->> 'time' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then d ->> 'time' end,
    'title', nullif(public.warmth_link__line(d ->> 'title', 30), '')));
end $$;
create or replace function public.warmth_link__mtype_music(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := p -> 'data'; t text := public.warmth_link__line(d ->> 'title', 80); u text := btrim(coalesce(d ->> 'url', ''));
begin
  if t = '' then raise exception 'LINK_BAD: 請輸入歌名'; end if;
  if cardinality(p_media) > 1 then raise exception 'LINK_BAD: 封面僅限一張'; end if;
  perform public.warmth_link__moment_files(p_me, p_media, array['image']);
  if u <> '' and (length(u) > 400 or u !~ '^https://[^\s<>"''\\]{4,}$') then raise exception 'LINK_BAD: 連結需以 https 開頭'; end if;
  return jsonb_strip_nulls(jsonb_build_object('title', t, 'artist', nullif(public.warmth_link__line(d ->> 'artist', 60), ''), 'album', nullif(public.warmth_link__line(d ->> 'album', 60), ''),
    'url', nullif(u, ''), 'from', case when d ->> 'from' = 'app' then 'app' else 'self' end));
end $$;
create or replace function public.warmth_link__mtype_mood(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := p -> 'data'; w text := public.warmth_link__line(d ->> 'word', 8); a text := public.warmth_link__moment_hex(d ->> 'a'); b text := public.warmth_link__moment_hex(d ->> 'b');
begin
  if w = '' then raise exception 'LINK_BAD: 請選擇情緒'; end if;
  if a is null or b is null then raise exception 'LINK_BAD: 請選兩個顏色'; end if;
  if cardinality(p_media) > 0 then raise exception 'LINK_BAD: 心情卡片不支援檔案'; end if;
  if char_length(coalesce(p ->> 'text', '')) > 120 then raise exception 'LINK_TOO_BIG: 最多 120 字'; end if;
  return jsonb_build_object('word', w, 'a', a, 'b', b, 'cut', coalesce(public.warmth_link__int(d, 'cut', 0, 9), 0));   -- cut：兩個顏色怎麼分
end $$;
-- 遊戲成績：app＝從遊戲結束的畫面帶進來的；self＝自己填的，卡片上會寫出來
create or replace function public.warmth_link__mtype_game(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := p -> 'data'; g text := public.warmth_link__line(d ->> 'game', 30); s text := public.warmth_link__line(d ->> 'score', 16); rows jsonb;
begin
  if g = '' or s = '' then raise exception 'LINK_BAD: 請填遊戲名稱與成績'; end if;
  if cardinality(p_media) > 1 then raise exception 'LINK_BAD: 圖片僅限一張'; end if;
  perform public.warmth_link__moment_files(p_me, p_media, array['image']);
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('n', public.warmth_link__line(x ->> 'n', 16), 's', public.warmth_link__line(x ->> 's', 12), 'me', case when x ->> 'me' = 'true' then true end)) order by i) into rows
    from jsonb_array_elements(case when jsonb_typeof(d -> 'board') = 'array' then d -> 'board' else '[]'::jsonb end) with ordinality z(x, i) where i <= 5 and jsonb_typeof(x) = 'object' and btrim(coalesce(x ->> 'n', '')) <> '';
  return jsonb_strip_nulls(jsonb_build_object('game', g, 'score', s, 'unit', nullif(public.warmth_link__line(d ->> 'unit', 6), ''), 'note', nullif(public.warmth_link__line(d ->> 'note', 40), ''),
    'best', case when d ->> 'best' = 'true' then true end, 'board', rows, 'from', case when d ->> 'from' = 'app' then 'app' else 'self' end));
end $$;
create or replace function public.warmth_link__mtype_oc(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := p -> 'data'; n text := public.warmth_link__line(d ->> 'name', 24); rows jsonb;
begin
  if n = '' then raise exception 'LINK_BAD: 請輸入角色名稱'; end if;
  if cardinality(p_media) not between 1 and 6 then raise exception 'LINK_BAD: 請選 1～6 張角色圖'; end if;
  if d ->> 'own' is distinct from 'true' then raise exception 'LINK_BAD: 請先確認為本人原創'; end if;
  perform public.warmth_link__moment_files(p_me, p_media, array['image']);
  select jsonb_agg(jsonb_build_array(public.warmth_link__line(x ->> 0, 8), public.warmth_link__line(x ->> 1, 80)) order by i) into rows
    from jsonb_array_elements(case when jsonb_typeof(d -> 'lines') = 'array' then d -> 'lines' else '[]'::jsonb end) with ordinality z(x, i) where i <= 6 and jsonb_typeof(x) = 'array' and btrim(coalesce(x ->> 1, '')) <> '';
  return jsonb_strip_nulls(jsonb_build_object('name', n, 'alias', nullif(public.warmth_link__line(d ->> 'alias', 40), ''), 'lines', rows, 'own', true, 'art', nullif(public.warmth_link__line(d ->> 'art', 30), '')));
end $$;
-- 創作進度：第幾次更新、上次到哪裡，由伺服器從同一個專案的前一則算
create or replace function public.warmth_link__mtype_progress(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := p -> 'data'; n text := public.warmth_link__line(d ->> 'project', 40); fin integer := public.warmth_link__int(d, 'done', 0, 1000000); tot integer := public.warmth_link__int(d, 'total', 1, 1000000); last jsonb; nth integer;
begin
  if n = '' then raise exception 'LINK_BAD: 請輸入專案名稱'; end if;
  if fin is null or tot is null or fin > tot then raise exception 'LINK_BAD: 完成數不能大於總數'; end if;
  if cardinality(p_media) > 2 then raise exception 'LINK_BAD: 圖片最多兩張'; end if;
  perform public.warmth_link__moment_files(p_me, p_media, array['image']);
  select count(*), (array_agg(x.data order by x.id desc))[1] into nth, last from public.warmth_link_moments x
   where x.owner = p_me and x.type = 'progress' and not x.gone and x.see <> 'private' and lower(x.data ->> 'project') = lower(n) and x.id < coalesce((p ->> 'id')::bigint, 9223372036854775807);
  return jsonb_strip_nulls(jsonb_build_object('project', n, 'done', fin, 'total', tot, 'unit', nullif(public.warmth_link__line(d ->> 'unit', 6), ''), 'nth', nth + 1,
    'was', case when public.warmth_link__int(last, 'total', 1, 1000000) = tot and public.warmth_link__int(last, 'done', 0, 1000000) <= fin then public.warmth_link__int(last, 'done', 0, 1000000) end));
end $$;
-- 長文章：全文只在打開時送，時間線送標題和開頭幾句。圖片寫成 ![說明](media:編號)，用到哪些由伺服器從內文找
create or replace function public.warmth_link__mtype_article(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text := public.warmth_link__line(p -> 'data' ->> 'title', 60); b text := coalesce(p ->> 'text', ''); c uuid := public.warmth_link__moment_uuid(p -> 'data' ->> 'cover');
begin
  if t = '' then raise exception 'LINK_BAD: 請輸入標題'; end if;
  if btrim(b) = '' then raise exception 'LINK_BAD: 請輸入內容'; end if;
  perform public.warmth_link__moment_files(p_me, p_media, array['image']);
  b := regexp_replace(b, E'```.*?```', ' ', 'g');
  b := regexp_replace(b, '!\[[^\]]*\]\([^)]*\)', ' ', 'g');
  b := regexp_replace(b, '\[([^\]]*)\]\([^)]*\)', '\1', 'g');
  b := regexp_replace(b, '^[ \t]*(#{1,6}|>+|[-*+]( \[[ xX]\])?|[0-9]{1,3}[.)])[ \t]+', '', 'gn');
  b := btrim(regexp_replace(regexp_replace(b, '[*_`~|#]+|-{3,}', '', 'g'), '\s+', ' ', 'g'));
  return jsonb_strip_nulls(jsonb_build_object('title', t, 'cover', case when c = any (p_media) then c end, 'lead', left(b, 120), 'chars', char_length(replace(b, ' ', ''))));
end $$;

-- 內容：文字、data、檔案。old 是正在改的那一則（種類不能換）
create or replace function public.warmth_link__moment_words(p_me uuid, p jsonb, old public.warmth_link_moments default null) returns public.warmth_link_moments
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_moments := old; files uuid[]; small uuid[]; tones jsonb; spot text := public.warmth_link__line(p -> 'data' ->> 'place', 24);
begin
  m.owner := p_me; m.type := coalesce(old.type, p ->> 'type');
  if coalesce(m.type, '') !~ '^[a-z]{2,12}$' or to_regprocedure('public.warmth_link__mtype_' || m.type || '(uuid,jsonb,uuid[])') is null then raise exception 'LINK_BAD: 暫不支援這種動態'; end if;
  m.body := public.warmth_link__moment_text(p ->> 'text', case when m.type = 'article' then 60000 else 3000 end, case when m.type = 'article' then '文章最多六萬字' else '動態最多三千字，可改寫成文章' end);
  perform public.warmth_link__safe(m.body);
  if m.type = 'article' then
    select coalesce(array_agg(distinct x), '{}') into files from (
      select public.warmth_link__moment_uuid(r[1]) as x from regexp_matches(m.body, '\]\(media:([0-9a-fA-F-]{36})\)', 'g') r
      union select public.warmth_link__moment_uuid(p -> 'data' ->> 'cover')) z where x is not null;
    if cardinality(files) > 40 then raise exception 'LINK_TOO_BIG: 一篇文章最多 40 張圖'; end if;
  else files := public.warmth_link__moment_ids(p -> 'media', 10); end if;
  execute format('select public.%I($1, $2, $3)', 'warmth_link__mtype_' || m.type) into m.data using p_me, p || jsonb_build_object('text', m.body), files;
  if jsonb_typeof(m.data) is distinct from 'object' then raise exception 'LINK_BAD: 動態的格式不對'; end if;
  perform public.warmth_link__safe(m.data::text);
  m.media := files;
  -- 好幾張圖的時候，時間線先讀小圖（th，跟 media 一張對一張），點開才讀大的；tint 是每張圖的平均色，還沒讀到時先墊著
  if m.type in ('image', 'oc') and cardinality(files) > 1 then
    small := public.warmth_link__moment_ids(p -> 'data' -> 'th', 9);
    if cardinality(small) = cardinality(files) then perform public.warmth_link__moment_files(p_me, small, array['image']); m.data := m.data || jsonb_build_object('th', to_jsonb(small)); end if;
  end if;
  if m.type <> 'article' and jsonb_typeof(p -> 'data' -> 'tint') = 'array' then
    select jsonb_agg(public.warmth_link__moment_hex(x) order by i) into tones from jsonb_array_elements_text(p -> 'data' -> 'tint') with ordinality z(x, i) where i <= cardinality(files);
    if tones is not null then m.data := m.data || jsonb_build_object('tint', tones); end if;
  end if;
  if spot <> '' then m.data := m.data || jsonb_build_object('place', spot); end if;   -- 自己填的地點，不是定位
  return m;
end $$;

-- 這一則用到的全部檔案（含小圖）：存內容時記下來，沒人用的才會被清掉
create or replace function public.warmth_link__moment_refs(m public.warmth_link_moments) returns uuid[]
language sql immutable set search_path = '' as $$ select m.media || public.warmth_link__moment_ids(m.data -> 'th', 9) $$;

-- 給誰看。沒選到人就不往下猜，請他重選；名單只留自己的好友和自己的標籤
create or replace function public.warmth_link__moment_aim(p_me uuid, p jsonb, a public.warmth_link_moments, p_story boolean) returns public.warmth_link_moments
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_moments := a; ids uuid[];
begin
  m.see := coalesce(p ->> 'see', a.see, 'friends');
  if m.see not in ('public', 'friends', 'tags', 'picked', 'except', 'private') then raise exception 'LINK_BAD: 請選擇可見對象'; end if;
  if m.see = 'public' and public.warmth_link__minor(p_me) then raise exception 'LINK_PROTECTED: 受保護帳號僅能給好友看'; end if;
  if m.see = 'public' and p_story then raise exception 'LINK_BAD: 限時動態僅限好友'; end if;
  ids := case when p ? 'see_ids' then public.warmth_link__moment_ids(p -> 'see_ids', 500) else coalesce(a.see_ids, '{}') end;
  if m.see in ('tags', 'picked', 'except') then
    select coalesce(array_agg(x), '{}') into ids from unnest(ids) x where exists (select from public.warmth_link_tags where id = x and pid = p_me) or public.warmth_link__is_friend(p_me, x)
      or m.see = 'except' and a.see = 'except' and x = any (a.see_ids);   -- 原本就不給看的，不是好友了也留著：以後加回來一樣看不到
    if cardinality(ids) = 0 and m.see <> 'except' then raise exception 'LINK_BAD: 請選擇可見對象'; end if;
    if cardinality(ids) = 0 then m.see := 'friends'; end if;
  else ids := '{}'; end if;
  m.see_ids := ids;
  if p ? 'men' then select coalesce(array_agg(x), '{}') into m.men from unnest(public.warmth_link__moment_ids(p -> 'men', 10)) x where public.warmth_link__is_friend(p_me, x); end if;
  m.men := case when m.see = 'private' then '{}' else coalesce(m.men, '{}') end;
  return m;
end $$;

/* ---------- 送出去的樣子 ---------- */
-- 每個檔案附上種類和長寬，畫面先留好位置，讀進來不會跳
create or replace function public.warmth_link__moment_media(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.id, 'mime', f.mime, 'w', f.info -> 'w', 'h', f.info -> 'h', 'size', f.size, 'gone', case when f.id is null then true end)) order by x.i), '[]'::jsonb)
    from unnest(p_ids) with ordinality x(id, i) left join public.warmth_link_media f on f.id = x.id
$$;

create or replace function public.warmth_link__moment_json(p_me uuid, m public.warmth_link_moments, p_full boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare own boolean := m.owner = p_me; o jsonb; x jsonb;
begin
  o := jsonb_build_object('id', m.id, 'by', m.owner, 'type', m.type, 'text', case when m.type = 'article' and not p_full then '' else m.body end, 'data', m.data,
    'media', case when m.type = 'article' and not p_full then public.warmth_link__moment_media(array_remove(array[public.warmth_link__moment_uuid(m.data ->> 'cover')], null)) else public.warmth_link__moment_media(m.media) end,
    'at', m.at, 'edited', m.edited_at, 'until', m.until, 'open', m.see = 'public' and (m.co = '{}' or m.data ->> 'open' = 'true'), 'co', to_jsonb(m.co),
    'liked', exists (select from public.warmth_link_moment_likes l where l.moment = m.id and l.pid = p_me),
    'kept', exists (select from public.warmth_link_moment_keeps k where k.moment = m.id and k.pid = p_me),
    -- 只送看得到的人，數字也只算這些，不洩漏「還有別人」
    'likes', (select coalesce(jsonb_agg(z.pid order by z.at), '[]'::jsonb) from (select l.pid, l.at from public.warmth_link_moment_likes l where l.moment = m.id
        and (l.pid in (p_me, m.owner) or l.pid = any (m.co) or (exists (select from public.warmth_link_friends a where a.user_id = m.owner and a.friend_id = l.pid) and (own or exists (select from public.warmth_link_friends b where b.user_id = p_me and b.friend_id = l.pid))))
        order by l.at limit case when p_full then 500 else 80 end) z),
    'comments', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', z.id, 'by', z.pid, 'to', z.to_pid, 'text', z.body, 'at', z.at)) order by z.id), '[]'::jsonb) from (select c.* from public.warmth_link_moment_comments c
        where c.moment = m.id and (c.held_at is null or c.pid = p_me)
          and (c.pid in (p_me, m.owner) or c.pid = any (m.co) or (exists (select from public.warmth_link_friends a where a.user_id = m.owner and a.friend_id = c.pid) and (own or exists (select from public.warmth_link_friends b where b.user_id = p_me and b.friend_id = c.pid))))
          and (c.to_pid is null or c.to_pid in (p_me, m.owner) or c.to_pid = any (m.co) or (exists (select from public.warmth_link_friends a where a.user_id = m.owner and a.friend_id = c.to_pid) and (own or exists (select from public.warmth_link_friends b where b.user_id = p_me and b.friend_id = c.to_pid))))
        order by c.id desc limit case when p_full then 500 else 30 end) z));
  if to_regprocedure('public.warmth_link__mview_' || m.type || '(uuid,public.warmth_link_moments)') is not null then   -- 投票結果這一類「每個人看到的不一樣」的種類自己算
    execute format('select public.%I($1, $2)', 'warmth_link__mview_' || m.type) into x using p_me, m;
    o := o || jsonb_build_object('data', m.data || coalesce(x, '{}'::jsonb));
  end if;
  if own then
    o := o || jsonb_build_object('see', m.see, 'see_ids', m.see_ids, 'men', m.men, 'held', m.held_at is not null);
    if m.until is not null then o := o || jsonb_build_object('views', (select count(*) from public.warmth_link_moment_views v where v.moment = m.id and public.warmth_link__is_friend(p_me, v.pid))); end if;
  elsif p_me = any (m.men) then o := o || jsonb_build_object('called', true);
  end if;
  return o;
end $$;

-- 這一頁會出現的人。p_known：{編號: 頭像指紋}，頭像沒變就不再傳一次
create or replace function public.warmth_link__moment_people(p_me uuid, p_list jsonb, p_known jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.id, jsonb_build_object('nickname', p.nickname, 'remark', coalesce(f.remark, ''), 'face', p.face, 'avatar', case when coalesce(p_known, '{}'::jsonb) ->> p.id::text = p.face then null else p.avatar end)), '{}'::jsonb)
    from (select distinct public.warmth_link__moment_uuid(v) as id from (
        select x ->> 'by' as v from jsonb_array_elements(p_list) x
        union all select l from jsonb_array_elements(p_list) x, jsonb_array_elements_text(case when jsonb_typeof(x -> 'co') = 'array' then x -> 'co' else '[]'::jsonb end) l
        union all select l from jsonb_array_elements(p_list) x, jsonb_array_elements_text(case when jsonb_typeof(x -> 'data' -> 'pids') = 'array' then x -> 'data' -> 'pids' else '[]'::jsonb end) l   -- 投票的人、提問的人（mview 算的）
        union all select l from jsonb_array_elements(p_list) x, jsonb_array_elements_text(case when jsonb_typeof(x -> 'likes') = 'array' then x -> 'likes' else '[]'::jsonb end) l
        union all select c ->> k from jsonb_array_elements(p_list) x, jsonb_array_elements(case when jsonb_typeof(x -> 'comments') = 'array' then x -> 'comments' else '[]'::jsonb end) c, unnest(array['by', 'to']) k) y) w
    join public.warmth_link_profiles p on p.id = w.id
    left join public.warmth_link_friends f on f.user_id = p_me and f.friend_id = p.id
$$;

create or replace function public.warmth_link__moment_page(p_me uuid, p_rows public.warmth_link_moments[], p_lim integer, p_known jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare list jsonb := '[]'::jsonb;
begin
  for k in 1 .. least(coalesce(cardinality(p_rows), 0), p_lim) loop list := list || jsonb_build_array(public.warmth_link__moment_json(p_me, p_rows[k])); end loop;
  return jsonb_build_object('list', list, 'next', case when cardinality(p_rows) > p_lim then (p_rows[p_lim]).id end, 'people', public.warmth_link__moment_people(p_me, list, p_known));
end $$;

/* ---------- 時間線、某個人的動態、單則 ---------- */
-- p_who 不給：我的時間線（自己的＋好友的）。給了：那個人的動態；不是好友只看得到公開的，而且要先從名片、群組或搜尋找到過他
create or replace function public.warmth_link_moments(p_before bigint default null, p_who uuid default null, p_known jsonb default '{}'::jsonb, p_limit integer default 20) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); lim integer := least(greatest(coalesce(p_limit, 20), 1), 40); top bigint := coalesce(p_before, 9223372036854775807); rows public.warmth_link_moments[]; o jsonb; pal boolean;
begin
  if p_who is null then
    return public.warmth_link__moment_page(me, public.warmth_link__moment_feed(me, top, lim + 1), lim, p_known);
  end if;
  pal := p_who = me or public.warmth_link__is_friend(me, p_who);
  if not pal then
    if public.warmth_link__is_blocked(me, p_who) or not public.warmth_link__met(me, p_who) then raise exception 'LINK_NOT_FOUND: 找不到這個人'; end if;
    perform public.warmth_link__hit(me, 'moment_visit', 300, interval '1 hour', '操作太頻繁，請稍後再試');
  end if;
  select array_agg(z) into rows from (select x.* from public.warmth_link_moments x
    where (x.owner = p_who or (x.co <> '{}' and x.co @> array[p_who])) and x.id < top and not x.gone and x.until is null and public.warmth_link__moment_sees(me, x) order by x.id desc limit lim + 1) z;
  o := public.warmth_link__moment_page(me, rows, lim, p_known);
  return o || jsonb_build_object('who', public.warmth_link__brief(me, p_who),
    'n', case when p_before is null then (select count(*) from public.warmth_link_moments x where (x.owner = p_who or (x.co <> '{}' and x.co @> array[p_who])) and not x.gone and x.until is null and public.warmth_link__moment_sees(me, x)) end);
end $$;

-- 打開一則。p_msg：從聊天裡的動態卡片打開時給那則訊息的編號（公開的動態可以這樣看，不用先找到過作者）
create or replace function public.warmth_link_moment(p_id bigint, p_msg bigint default null, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments; o jsonb; room uuid;
begin
  if p_msg is not null then
    select x.room_id into room from public.warmth_link_messages x join public.warmth_link_members y on y.room_id = x.room_id and y.user_id = me
     where x.id = p_msg and x.id > y.cleared_before_id and x.kind = 'card' and x.meta -> 'card' ->> 't' = 'moment' and x.meta -> 'card' ->> 'id' = p_id::text;
    select * into m from public.warmth_link_moments where id = p_id;
    if room is not null and m.see = 'public' and public.warmth_link__moment_sees(me, m) and not public.warmth_link__met(me, m.owner) then perform public.warmth_link__look(me, m.owner, 'moment', ''); end if;
  end if;
  m := public.warmth_link__moment_get(me, p_id);
  o := public.warmth_link__moment_json(me, m, true);
  return o || jsonb_build_object('people', public.warmth_link__moment_people(me, jsonb_build_array(o), p_known), 'pal', m.owner = me or public.warmth_link__is_friend(me, m.owner));
end $$;

/* ---------- 發布、修改、刪除 ---------- */
create or replace function public.warmth_link_moment_post(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments; k uuid := public.warmth_link__moment_uuid(p ->> 'key'); x uuid;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'LINK_BAD: 動態的格式不對'; end if;
  p := p - 'id';
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if k is not null then
    select * into m from public.warmth_link_moments where owner = me and ckey = k;
    if m.id is not null then return public.warmth_link__moment_json(me, m, true); end if;   -- 斷線重送：回原本那一則
  end if;
  perform public.warmth_link__hit(me, 'moment_fast', 20, interval '10 minutes', '發布太頻繁，請稍後再試');
  perform public.warmth_link__hit(me, 'moment', 60, interval '1 day', '已達今日發布上限');
  m := public.warmth_link__moment_aim(me, p, public.warmth_link__moment_words(me, p), p ->> 'story' = 'true');
  if p ->> 'story' = 'true' then
    if m.type not in ('text', 'image', 'video') or (m.type = 'image' and cardinality(m.media) > 1) then raise exception 'LINK_BAD: 限時動態僅限一張照片、一段影片或文字'; end if;
    m.until := now() + interval '24 hours';
  end if;
  insert into public.warmth_link_moments(owner, type, body, data, media, see, see_ids, men, until, ckey) values (me, m.type, m.body, m.data, m.media, m.see, m.see_ids, m.men, m.until, k) returning * into m;
  perform public.warmth_link__media_use(me, 'moment:' || m.id, public.warmth_link__moment_refs(m));
  foreach x in array m.men loop
    if public.warmth_link__moment_sees(x, m) and exists (select from public.warmth_link_friends where user_id = x and friend_id = me and see_them and not hidden) then perform public.warmth_link__moment_note(x, me, m.id, 'mention', null); end if;
  end loop;
  if m.see <> 'private' then perform public.warmth_link__wake(public.warmth_link__moment_crowd(m), 'moment'); end if;
  return public.warmth_link__moment_json(me, m, true);
end $$;

-- p 只放要改的：see＋see_ids（給誰看）、text、data、media。遊戲成績不能改，限時動態只能刪
create or replace function public.warmth_link_moment_edit(p_id bigint, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); a public.warmth_link_moments; m public.warmth_link_moments; words boolean := p ?| array['text', 'data', 'media']; crowd uuid[];
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'LINK_BAD: 動態的格式不對'; end if;
  select * into a from public.warmth_link_moments where id = p_id and owner = me and not gone for update;
  if a.id is null then raise exception 'LINK_NOT_FOUND: 動態已刪除'; end if;
  if a.until is not null then raise exception 'LINK_BAD: 限時動態無法編輯'; end if;
  perform public.warmth_link__hit(me, 'moment_edit', 60, interval '1 hour', '改得太頻繁，請稍後再試');
  crowd := public.warmth_link__moment_crowd(a); m := a;
  if words then m := public.warmth_link__moment_words(me, jsonb_build_object('text', a.body, 'data', a.data, 'media', to_jsonb(a.media)) || (p - case when a.type = 'game' then 'data' else '' end) || jsonb_build_object('id', a.id), a); end if;
  m := public.warmth_link__moment_aim(me, p - 'men', m, false);
  update public.warmth_link_moments set body = m.body, data = m.data, media = m.media, see = m.see, see_ids = m.see_ids, edited_at = case when words and (m.body, m.data, m.media) is distinct from (a.body, a.data, a.media) then now() else edited_at end
   where id = a.id returning * into m;
  if words then perform public.warmth_link__media_use(me, 'moment:' || m.id, public.warmth_link__moment_refs(m)); end if;
  select array_agg(distinct x) into crowd from unnest(crowd || public.warmth_link__moment_crowd(m)) x;
  perform public.warmth_link__wake(crowd, 'moment');
  return public.warmth_link__moment_json(me, m, true);
end $$;

-- 刪掉：馬上誰都看不到；一天內可以復原（p_back），之後連內容、留言、圖片一起清掉
create or replace function public.warmth_link_moment_drop(p_id bigint, p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments; crowd uuid[];
begin
  select * into m from public.warmth_link_moments where id = p_id and owner = me for update;
  if m.id is null then raise exception 'LINK_NOT_FOUND: 動態已刪除'; end if;
  if m.gone <> p_back then return jsonb_build_object('ok', true); end if;
  if not p_back then crowd := public.warmth_link__moment_crowd(m); end if;
  update public.warmth_link_moments set gone = not p_back, gone_at = case when p_back then null else now() end where id = p_id returning * into m;
  perform public.warmth_link__wake(case when p_back then public.warmth_link__moment_crowd(m) else crowd end, 'moment');
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 讚、留言、收藏、隱藏 ---------- */
-- 通知一件事：同一個人對同一則的讚只留一筆。被隱藏的好友不推播
create or replace function public.warmth_link__moment_note(p_to uuid, p_actor uuid, p_id bigint, p_kind text, p_comment bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_to is null or p_to = p_actor then return; end if;
  insert into public.warmth_link_moment_notes(pid, actor, moment, kind, comment) values (p_to, p_actor, p_id, p_kind, p_comment) on conflict do nothing;
  if not found then return; end if;
  if exists (select from public.warmth_link_friends where user_id = p_to and friend_id = p_actor and not hidden) then
    perform public.warmth_link__push(array[p_to], 'moment', public.warmth_link__name(p_actor),
      case p_kind when 'like' then '讚了你的動態' when 'comment' then '在你的動態留言' when 'reply' then '回覆了你的留言' when 'mention' then '發了一則動態，提醒你看' when 'ask' then '向你提問' when 'answer' then '回答了你的提問' when 'joint' then '發布了你們的共同動態' else '有新的互動' end,
      '/link/moment/' || p_id, 'moment:' || p_id, case when p_kind = 'like' then interval '40 seconds' else interval '6 seconds' end);
  end if;
end $$;

create or replace function public.warmth_link_moment_like(p_id bigint, p_on boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments := public.warmth_link__moment_get(me, p_id, true); o jsonb;
begin
  if coalesce(p_on, true) then
    if not exists (select from public.warmth_link_moment_likes where moment = p_id and pid = me) then
      perform public.warmth_link__hit(me, 'moment_like', 300, interval '1 hour', '操作太頻繁，請稍後再試');
      insert into public.warmth_link_moment_likes(moment, pid) values (p_id, me) on conflict do nothing;
      perform public.warmth_link__moment_note(x, me, p_id, 'like', null) from unnest(m.owner || m.co) x;
      perform public.warmth_link__wake(array[m.owner, me] || m.co, 'moment');
    end if;
  else
    delete from public.warmth_link_moment_likes where moment = p_id and pid = me;
    if found then
      delete from public.warmth_link_moment_notes where moment = p_id and actor = me and kind = 'like';
      perform public.warmth_link__wake(array[m.owner, me], 'moment');
    end if;
  end if;
  o := public.warmth_link__moment_json(me, m, false);
  return jsonb_build_object('id', p_id, 'liked', o -> 'liked', 'likes', o -> 'likes');
end $$;

create or replace function public.warmth_link_moment_say(p_id bigint, p_text text, p_to bigint default null, p_key uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments; c public.warmth_link_moment_comments; r public.warmth_link_moment_comments; t text;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if p_key is not null then
    select * into c from public.warmth_link_moment_comments where pid = me and ckey = p_key;
    if c.id is not null then return jsonb_strip_nulls(jsonb_build_object('id', c.id, 'by', me, 'to', c.to_pid, 'text', c.body, 'at', c.at)); end if;
  end if;
  m := public.warmth_link__moment_get(me, p_id, true);
  t := public.warmth_link__moment_text(p_text, 500, '留言最多 500 字');
  if t = '' then raise exception 'LINK_BAD: 請輸入留言'; end if;
  perform public.warmth_link__safe(t);
  if p_to is not null then
    select * into r from public.warmth_link_moment_comments where id = p_to and moment = p_id and held_at is null;
    if r.id is null or not (r.pid in (me, m.owner) or m.owner = me or public.warmth_link__is_friend(me, r.pid)) then raise exception 'LINK_NOT_FOUND: 留言已刪除'; end if;
  end if;
  perform public.warmth_link__hit(me, 'moment_say', 30, interval '5 minutes', '留言太頻繁，請稍後再試');
  perform public.warmth_link__hit(me, 'moment_say_day', 500, interval '1 day', '已達今日留言上限');
  if (select count(*) from public.warmth_link_moment_comments where moment = p_id) >= 500 then raise exception 'LINK_LIMIT: 留言已滿'; end if;
  insert into public.warmth_link_moment_comments(moment, pid, to_id, to_pid, body, ckey) values (p_id, me, r.id, nullif(r.pid, me), t, p_key) returning * into c;
  if c.to_pid is not null then perform public.warmth_link__moment_note(c.to_pid, me, p_id, 'reply', c.id); end if;
  perform public.warmth_link__moment_note(x, me, p_id, 'comment', c.id) from unnest(m.owner || m.co) x where x is distinct from c.to_pid;
  perform public.warmth_link__wake(array_remove(array[m.owner, me, c.to_pid] || m.co, null), 'moment');
  return jsonb_strip_nulls(jsonb_build_object('id', c.id, 'by', me, 'to', c.to_pid, 'text', c.body, 'at', c.at));
end $$;

-- 刪留言：自己的，或自己動態底下別人的
create or replace function public.warmth_link_moment_unsay(p_comment bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_moment_comments; own uuid;
begin
  select * into c from public.warmth_link_moment_comments where id = p_comment;
  select owner into own from public.warmth_link_moments where id = c.moment;
  if c.id is null or (c.pid <> me and own is distinct from me) then raise exception 'LINK_NOT_FOUND: 留言已刪除'; end if;
  delete from public.warmth_link_moment_comments where id = p_comment;
  perform public.warmth_link__wake(array_remove(array[own, me, c.pid], null), 'moment');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.warmth_link_moment_keep(p_id bigint, p_on boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments;
begin
  if coalesce(p_on, true) then
    m := public.warmth_link__moment_get(me, p_id);
    if m.until is not null then raise exception 'LINK_BAD: 限時動態無法收藏'; end if;
    if (select count(*) from public.warmth_link_moment_keeps where pid = me) >= 2000 then raise exception 'LINK_LIMIT: 收藏已滿'; end if;
    insert into public.warmth_link_moment_keeps(pid, moment) values (me, p_id) on conflict do nothing;
  else delete from public.warmth_link_moment_keeps where pid = me and moment = p_id; end if;
  return jsonb_build_object('id', p_id, 'kept', coalesce(p_on, true));
end $$;

-- 收藏的動態。作者刪掉或改成不給看的，只剩一格「已經看不到」，可以自己移除
create or replace function public.warmth_link_moment_kept(p_before timestamptz default null, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); list jsonb := '[]'::jsonb; k record; m public.warmth_link_moments; n integer := 0; last timestamptz;
begin
  for k in select x.moment, x.at from public.warmth_link_moment_keeps x where x.pid = me and x.at < coalesce(p_before, 'infinity') order by x.at desc limit 21 loop
    n := n + 1; exit when n > 20; last := k.at;
    select * into m from public.warmth_link_moments where id = k.moment;
    list := list || case when public.warmth_link__moment_sees(me, m) then jsonb_build_array(public.warmth_link__moment_json(me, m) || jsonb_build_object('kept_at', k.at)) else jsonb_build_array(jsonb_build_object('id', k.moment, 'lost', true, 'kept', true, 'kept_at', k.at)) end;
  end loop;
  return jsonb_build_object('list', list, 'next', case when n > 20 then last end, 'people', public.warmth_link__moment_people(me, list, p_known));
end $$;

create or replace function public.warmth_link_moment_hide(p_id bigint, p_on boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments;
begin
  if coalesce(p_on, true) then
    m := public.warmth_link__moment_get(me, p_id);
    if m.owner = me then raise exception 'LINK_BAD: 自己的動態可改為僅自己可見'; end if;
    insert into public.warmth_link_moment_hides(pid, moment) values (me, p_id) on conflict do nothing;
  else delete from public.warmth_link_moment_hides where pid = me and moment = p_id; end if;
  return jsonb_build_object('ok', true);
end $$;

-- 「允許查看動態」一次設好幾位（朋友圈第一次發給好友時會用到）。只動名單裡的，沒列到的不變
create or replace function public.warmth_link_moment_allow(p_on uuid[] default '{}', p_off uuid[] default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); hit uuid[];
begin
  perform public.warmth_link__hit(me, 'moment_allow', 60, interval '1 hour', '改得太頻繁，請稍後再試');
  with c as (update public.warmth_link_friends set see_me = friend_id = any (p_on) where user_id = me and friend_id = any (p_on || p_off) and see_me is distinct from (friend_id = any (p_on)) returning friend_id)
    select coalesce(array_agg(friend_id), '{}') into hit from c;
  if cardinality(hit) > 0 then perform public.warmth_link__wake(hit || me, 'moment'); perform public.warmth_link__wake(array[me], 'contacts'); end if;
  return jsonb_build_object('n', (select count(*) from public.warmth_link_friends where user_id = me and see_me));
end $$;

/* ---------- 限時動態 ---------- */
-- 還沒過期的，照人分好。seen：我看過了沒
create or replace function public.warmth_link_moment_stories(p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); list jsonb;
begin
  select coalesce(jsonb_agg(public.warmth_link__moment_json(me, z.m) || jsonb_build_object('seen', (z.m).owner = me or exists (select from public.warmth_link_moment_views v where v.moment = (z.m).id and v.pid = me)) order by (z.m).id), '[]'::jsonb) into list
    from (select x as m from public.warmth_link_moments x where x.until > now() and not x.gone and (x.owner = me or x.owner in (select public.warmth_link__moment_pals(me)))
      and not exists (select from public.warmth_link_moment_hides h where h.pid = me and h.moment = x.id) and public.warmth_link__moment_sees(me, x) order by x.id desc limit 200) z;
  return jsonb_build_object('list', list, 'people', public.warmth_link__moment_people(me, list, p_known));
end $$;

create or replace function public.warmth_link_moment_seen(p_ids bigint[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  insert into public.warmth_link_moment_views(moment, pid)
    select x.id, me from public.warmth_link_moments x where x.id = any (p_ids[1:100]) and x.until > now() and x.owner <> me and public.warmth_link__is_friend(me, x.owner) and public.warmth_link__moment_sees(me, x) on conflict do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('n', n);
end $$;

-- 誰看過我的限時動態：只有作者看得到，只列現在還是好友的
create or replace function public.warmth_link_moment_views(p_id bigint, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); list jsonb;
begin
  if not exists (select from public.warmth_link_moments where id = p_id and owner = me and until is not null and not gone) then raise exception 'LINK_NOT_FOUND: 限時動態已過期'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('by', v.pid, 'at', v.at, 'liked', exists (select from public.warmth_link_moment_likes l where l.moment = p_id and l.pid = v.pid)) order by v.at desc), '[]'::jsonb) into list
    from public.warmth_link_moment_views v where v.moment = p_id and public.warmth_link__is_friend(me, v.pid);
  return jsonb_build_object('list', list, 'people', public.warmth_link__moment_people(me, list, p_known));
end $$;

-- 過期的動態：只有本人
create or replace function public.warmth_link_moment_old(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rows public.warmth_link_moments[];
begin
  select array_agg(z) into rows from (select x.* from public.warmth_link_moments x where x.owner = me and not x.gone and x.until <= now() and x.id < coalesce(p_before, 9223372036854775807) order by x.id desc limit 31) z;
  return public.warmth_link__moment_page(me, rows, 30, '{}'::jsonb);
end $$;

/* ---------- 通知、未讀 ---------- */
create or replace function public.warmth_link__moment_notes(p_me uuid, p_after bigint, p_before bigint, p_lim integer) returns setof public.warmth_link_moment_notes
language sql stable security definer set search_path = '' as $$
  select n.* from public.warmth_link_moment_notes n join public.warmth_link_moments m on m.id = n.moment left join public.warmth_link_moment_comments c on c.id = n.comment
   where n.pid = p_me and n.id > p_after and n.id < p_before and c.held_at is null
     -- 一定看不到的先用便宜的方法跳過（跟 __moment_feed 同一套）：有人提到我幾千次、再把那則動態藏起來，紅點不能每次都一則一則問
     and (m.owner = p_me or m.co <> '{}' or m.see = 'public' or m.owner in (select f.user_id from public.warmth_link_friends f where f.friend_id = p_me and f.see_me)
       and (m.see = 'friends' or m.see = 'except' and p_me <> all (m.see_ids) or m.see in ('tags', 'picked') and m.see_ids && (array(select t.tag from public.warmth_link_tag_members t where t.friend = p_me) || p_me)))
     and public.warmth_link__is_friend(p_me, n.actor) and public.warmth_link__moment_sees(p_me, m)
   order by n.id desc limit p_lim
$$;
create or replace function public.warmth_link_moment_notes(p_before bigint default null, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); list jsonb; seen bigint := coalesce((select note_id from public.warmth_link_moment_marks where pid = me), 0); n integer; last bigint;
begin
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', z.id, 'kind', z.kind, 'by', z.actor, 'at', z.at, 'moment', z.moment, 'comment', z.comment, 'text', c.body, 'new', z.id > seen,
      'type', m.type, 'line', left(coalesce(nullif(m.data ->> 'title', ''), nullif(m.body, ''), m.data ->> 'name', m.data ->> 'project', m.data ->> 'word', m.data ->> 'game', m.data ->> 'q', ''), 40),
      'pic', (select f.id from unnest(m.media) with ordinality u(id, i) join public.warmth_link_media f on f.id = u.id where f.mime like 'image/%' order by u.i limit 1))) order by z.id desc), '[]'::jsonb), count(*), min(z.id) into list, n, last
    from public.warmth_link__moment_notes(me, 0, coalesce(p_before, 9223372036854775807), 40) z join public.warmth_link_moments m on m.id = z.moment left join public.warmth_link_moment_comments c on c.id = z.comment;
  return jsonb_build_object('list', list, 'next', case when n = 40 then last end, 'people', public.warmth_link__moment_people(me, list, p_known));
end $$;

-- 入口的紅點：幾個人讚了、留言了；好友有沒有新動態（最新是誰）；有沒有沒看過的限時動態
create or replace function public.warmth_link_moment_badge() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); k public.warmth_link_moment_marks; f public.warmth_link_moments; top public.warmth_link_moments[];
begin
  select * into k from public.warmth_link_moment_marks where pid = me;
  top := public.warmth_link__moment_feed(me, null, 1, false);
  if cardinality(top) > 0 and (top[1]).id > coalesce(k.feed_id, 0) and (top[1]).at > now() - interval '14 days' then f := top[1]; end if;
  return jsonb_build_object('notes', (select count(*) from public.warmth_link__moment_notes(me, coalesce(k.note_id, 0), 9223372036854775807, 100)),
    'feed', case when f.id is not null then jsonb_build_object('id', f.id, 'by', f.owner, 'at', f.at) end,
    'stories', exists (select from public.warmth_link_moments x where x.until > now() and not x.gone and x.owner in (select public.warmth_link__moment_pals(me)) and public.warmth_link__moment_sees(me, x)
      and not exists (select from public.warmth_link_moment_hides h where h.pid = me and h.moment = x.id) and not exists (select from public.warmth_link_moment_views v where v.moment = x.id and v.pid = me)));
end $$;

-- 記下看到哪裡。只往前，不往回（兩台裝置不會互相蓋掉）
create or replace function public.warmth_link_moment_read(p_feed bigint default null, p_note bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); top bigint := coalesce((select max(id) from public.warmth_link_moments), 0); tip bigint := coalesce((select max(id) from public.warmth_link_moment_notes where pid = me), 0); old public.warmth_link_moment_marks;
begin
  select * into old from public.warmth_link_moment_marks where pid = me;
  if old.pid is not null and old.feed_id >= coalesce(p_feed, 0) and old.note_id >= coalesce(p_note, 0) then return jsonb_build_object('ok', true); end if;
  insert into public.warmth_link_moment_marks(pid, feed_id, note_id) values (me, least(coalesce(p_feed, 0), top), least(coalesce(p_note, 0), tip))
    on conflict (pid) do update set feed_id = greatest(public.warmth_link_moment_marks.feed_id, excluded.feed_id), note_id = greatest(public.warmth_link_moment_marks.note_id, excluded.note_id);
  perform public.warmth_link__wake(array[me], 'moment');
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 檢舉 ---------- */
-- 檢舉一則動態，或底下的一則留言（p_comment）。看不到的不能檢舉。3 個不同的人檢舉就先收起來，只剩作者自己看得到，等人處理
create or replace function public.warmth_link_moment_report(p_id bigint, p_reason text, p_note text default '', p_comment bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments := public.warmth_link__moment_get(me, p_id); c public.warmth_link_moment_comments; n integer;
begin
  if p_comment is null then
    n := public.warmth_link__report(me, m.owner, 'moment', p_id::text, p_reason, p_note, jsonb_build_object('type', m.type, 'text', left(m.body, 1200), 'title', m.data ->> 'title', 'media', to_jsonb(m.media[1:9]), 'at', m.at));
    if n >= 3 then update public.warmth_link_moments set held_at = now() where id = p_id and held_at is null; if found then perform public.warmth_link__wake(array[m.owner], 'moment'); end if; end if;
    insert into public.warmth_link_moment_hides(pid, moment) values (me, p_id) on conflict do nothing;   -- 檢舉的人不用再看到
  else
    select * into c from public.warmth_link_moment_comments where id = p_comment and moment = p_id;
    if c.id is null or not (m.owner = me or c.pid = m.owner or public.warmth_link__is_friend(me, c.pid)) then raise exception 'LINK_NOT_FOUND: 留言已刪除'; end if;
    n := public.warmth_link__report(me, c.pid, 'mcomment', p_comment::text, p_reason, p_note, jsonb_build_object('moment', p_id, 'text', c.body, 'at', c.at));
    if n >= 3 then update public.warmth_link_moment_comments set held_at = now() where id = p_comment and held_at is null; end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;
-- 有人看過檢舉之後叫這一支（只有伺服器）：沒問題就放回去，有問題就拿掉
create or replace function public.warmth_link__moment_judge(p_id bigint, p_ok boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare m public.warmth_link_moments;
begin
  update public.warmth_link_moments set held_at = null, judged_at = now(), gone = gone or not p_ok, gone_at = case when p_ok then gone_at else now() end where id = p_id returning * into m;
  update public.warmth_link_reports set state = case when p_ok then 'kept' else 'removed' end, done_at = now() where kind = 'moment' and ref = p_id::text and state = 'open';
  if m.id is not null then perform public.warmth_link__wake(public.warmth_link__moment_crowd(m), 'moment'); end if;
end $$;

/* ---------- 傳到聊天 ---------- */
-- 自己的動態想傳到哪裡都可以；別人的只有公開的能傳（只給朋友看的，不能被轉出去）
create or replace function public.warmth_link__card_moment(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_moments; i bigint; line text; pic uuid; who text;
begin
  i := case when p_card ->> 'id' ~ '^[0-9]{1,18}$' then (p_card ->> 'id')::bigint end;
  if i is null then raise exception 'LINK_BAD: 找不到動態'; end if;
  m := public.warmth_link__moment_get(p_me, i);
  if m.owner <> p_me and (m.see <> 'public' or (m.co <> '{}' and m.data ->> 'open' is distinct from 'true')) then raise exception 'LINK_FORBIDDEN: 僅好友可見的動態無法轉傳'; end if;
  if m.until is not null then raise exception 'LINK_BAD: 限時動態無法轉傳'; end if;
  who := public.warmth_link__name(m.owner);
  line := left(regexp_replace(case m.type when 'article' then m.data ->> 'title' when 'oc' then m.data ->> 'name' when 'anon' then m.data ->> 'q' when 'year' then (m.data ->> 'year') || ' ' || (m.data ->> 'title') when 'progress' then (m.data ->> 'project') || ' ' || (m.data ->> 'done') || '/' || (m.data ->> 'total')
    when 'music' then concat_ws(' － ', m.data ->> 'title', m.data ->> 'artist') when 'mood' then concat_ws('　', m.data ->> 'word', nullif(m.body, '')) when 'game' then (m.data ->> 'game') || ' ' || (m.data ->> 'score') || coalesce(m.data ->> 'unit', '') else m.body end, '\s+', ' ', 'g'), 80);
  select f.id into pic from unnest(m.media) with ordinality u(id, n) join public.warmth_link_media f on f.id = u.id where f.mime like 'image/%' order by u.id::text = m.data ->> 'cover' desc nulls last, u.n limit 1;
  return jsonb_strip_nulls(jsonb_build_object('id', m.id, 'type', m.type, 'name', who, 'line', nullif(line, ''), 'pic', pic, 'n', nullif(cardinality(m.media), 0), 'body', '[動態] ' || coalesce(nullif(line, ''), who || ' 的動態')));
end $$;

/* ---------- 匯出、清理 ---------- */
create or replace function public.warmth_link__export_moments(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'type', m.type, 'text', m.body, 'data', m.data, 'media', m.media, 'see', m.see, 'until', m.until, 'at', m.at, 'edited', m.edited_at,
        'likes', (select count(*) from public.warmth_link_moment_likes l where l.moment = m.id), 'comments', (select count(*) from public.warmth_link_moment_comments c where c.moment = m.id)) order by m.id), '[]'::jsonb) from public.warmth_link_moments m where m.owner = p_me and not m.gone),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('moment', c.moment, 'text', c.body, 'at', c.at) order by c.id), '[]'::jsonb) from public.warmth_link_moment_comments c where c.pid = p_me),
    'likes', (select coalesce(jsonb_agg(jsonb_build_object('moment', l.moment, 'at', l.at) order by l.at), '[]'::jsonb) from public.warmth_link_moment_likes l where l.pid = p_me),
    'kept', (select coalesce(jsonb_agg(jsonb_build_object('moment', k.moment, 'at', k.at) order by k.at), '[]'::jsonb) from public.warmth_link_moment_keeps k where k.pid = p_me),
    'views', (select coalesce(jsonb_agg(jsonb_build_object('moment', v.moment, 'at', v.at) order by v.at), '[]'::jsonb) from public.warmth_link_moment_views v where v.pid = p_me))
$$;

-- 每天一次：刪掉的動態滿一天真的清掉；通知留 90 天；限時動態過期 30 天後不留誰看過；名單裡已經不存在的人與標籤拿掉
create or replace function public.warmth_link__moment_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_link_media_uses u using public.warmth_link_moments m where m.gone and m.gone_at < now() - interval '1 day' and u.ref = 'moment:' || m.id;
  delete from public.warmth_link_moments where gone and gone_at < now() - interval '1 day';
  get diagnostics n = row_count;
  delete from public.warmth_link_moment_notes where at < now() - interval '90 days';
  delete from public.warmth_link_moment_views v using public.warmth_link_moments m where m.id = v.moment and m.until < now() - interval '30 days';
  update public.warmth_link_moments m set see_ids = coalesce((select array_agg(x) from unnest(m.see_ids) x where exists (select from public.warmth_link_profiles where id = x) or exists (select from public.warmth_link_tags where id = x and pid = m.owner)), '{}')
   where m.see_ids <> '{}' and exists (select from unnest(m.see_ids) x where not exists (select from public.warmth_link_profiles where id = x) and not exists (select from public.warmth_link_tags where id = x and pid = m.owner));
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-moment-sweep', '53 19 * * *', 'select public.warmth_link__moment_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_moments', 'warmth_link_moment_likes', 'warmth_link_moment_comments', 'warmth_link_moment_keeps', 'warmth_link_moment_hides',
    'warmth_link_moment_views', 'warmth_link_moment_notes', 'warmth_link_moment_marks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__moment_in', 'warmth_link__moment_tag_gone', 'warmth_link__moment_sees', 'warmth_link__moment_lets', 'warmth_link__moment_pals', 'warmth_link__moment_feed', 'warmth_link__moment_crowd',
    'warmth_link__moment_get', 'warmth_link__moment_uuid', 'warmth_link__moment_ids', 'warmth_link__moment_text', 'warmth_link__moment_hex',
    'warmth_link__moment_files', 'warmth_link__mtype_text', 'warmth_link__mtype_image', 'warmth_link__mtype_video', 'warmth_link__mtype_voice',
    'warmth_link__mtype_music', 'warmth_link__mtype_mood', 'warmth_link__mtype_game', 'warmth_link__mtype_oc', 'warmth_link__mtype_progress',
    'warmth_link__mtype_article', 'warmth_link__moment_words', 'warmth_link__moment_refs', 'warmth_link__moment_aim', 'warmth_link__moment_media',
    'warmth_link__moment_json', 'warmth_link__moment_people', 'warmth_link__moment_page', 'warmth_link_moments', 'warmth_link_moment',
    'warmth_link_moment_post', 'warmth_link_moment_edit', 'warmth_link_moment_drop', 'warmth_link__moment_note', 'warmth_link_moment_like',
    'warmth_link_moment_say', 'warmth_link_moment_unsay', 'warmth_link_moment_keep', 'warmth_link_moment_kept', 'warmth_link_moment_hide',
    'warmth_link_moment_allow', 'warmth_link_moment_stories', 'warmth_link_moment_seen', 'warmth_link_moment_views', 'warmth_link_moment_old',
    'warmth_link__moment_notes', 'warmth_link_moment_notes', 'warmth_link_moment_badge', 'warmth_link_moment_read', 'warmth_link_moment_report',
    'warmth_link__moment_judge', 'warmth_link__card_moment', 'warmth_link__export_moments', 'warmth_link__moment_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

-- 同好匹配（自願參加、互相看得到才看得到）＋聊天裡的小遊戲問卷與成績卡。
-- 需要 20270403、20270404、20270405、20270406、20270407、20270409、20270411。可以重複執行。
--
-- 一定要成立的事：
-- · 預設沒有參加。沒有座位（warmth_link_match_seats.on_）的人，誰都抽不到，自己也看不到別人。
--   受保護（未成年）的帳號不能參加，也不會被抽到；中途變成受保護，馬上不算。
-- · 任何一方離開、封鎖、被檢舉藏起來，每一次讀都重新判斷，不靠當初抽到的紀錄。
-- · 回給客戶端的只有一次性代號 token（一對人一個，再抽到會換），沒有帳號編號、虹信號、UID、時間、總作品數。
--   暱稱、頭像、簽名、題材、遊戲偏好、交流習慣都要本人各自打開（show）才給；共同作品只列「我也有的」，用我這邊的寫法。
--   地區、社交帳號預設沒有，本人自己填了才公開（放在 lines 的 area、link）；地區寫到縣市，門牌路名不收。帳號資料裡的位置、手機、Email 從來不讀。
-- · 送出申請之後，「送出的申請」與封鎖名單也不能多漏：申請人那邊在對方接受之前只看到 label（20270403 的 outgoing、這裡的 blocks）。
-- · 相似度由伺服器算。資料不夠的那一項是 null，不補數字。
begin;
set local lock_timeout = '5s';

/* ---------- 表 ---------- */
create table if not exists public.warmth_link_match_seats (
  p uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  on_ boolean not null default false,
  kinds text[] not null default '{}' check (cardinality(kinds) <= 8),
  lines jsonb not null default '{}' check (jsonb_typeof(lines) = 'object' and octet_length(lines::text) <= 4000),   -- { anime: '一句話' }：寫給對方看的；area 地區、link 社交帳號，填了就是要公開
  lists uuid[] not null default '{}' check (cardinality(lists) <= 30),    -- 拿哪幾份坑單去比
  card boolean not null default false,                                    -- 公開名片上的興趣要不要拿去比
  game text[] not null default '{}' check (cardinality(game) <= 20),
  talk jsonb not null default '{}' check (jsonb_typeof(talk) = 'object' and octet_length(talk::text) <= 500),
  show text[] not null default '{}' check (show <@ array['nick', 'avatar', 'sign', 'topics', 'game', 'talk']),
  hidden boolean not null default false,        -- 三個不同的人檢舉過
  n integer not null default 0,                 -- 參加計算的作品數
  rev bigint not null default -1,               -- 照坑單的哪一個版本算的
  seen_at timestamptz not null default now(),   -- 六十天沒打開就先不給人看
  at timestamptz not null default now()
);
create index if not exists warmth_link_match_seats_kinds on public.warmth_link_match_seats using gin (kinds) where on_;

-- 作品 → 人：找候選用。給人看的內容不從這裡拿，每次都重新讀坑單
create table if not exists public.warmth_link_match_works (
  p uuid not null references public.warmth_link_match_seats(p) on delete cascade,
  k text not null,
  s real not null default 1,
  primary key (p, k)
);
create index if not exists warmth_link_match_works_k on public.warmth_link_match_works (k, p);

create table if not exists public.warmth_link_match_deals (
  token uuid not null default gen_random_uuid() unique,
  who uuid not null references public.warmth_link_profiles(id) on delete cascade,    -- 抽到的人
  mine uuid not null references public.warmth_link_profiles(id) on delete cascade,   -- 誰抽的
  act text not null default 'new' check (act in ('new', 'pass', 'never', 'sent')),
  made timestamptz not null default now(),
  primary key (mine, who)
);
create index if not exists warmth_link_match_deals_who on public.warmth_link_match_deals (who);
create index if not exists warmth_link_match_deals_day on public.warmth_link_match_deals (mine, made);

/* ---------- 內部 ---------- */
create or replace function public.warmth_link__match_live(p_who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.warmth_link_match_seats s where s.p = p_who and s.on_ and not s.hidden and s.seen_at > now() - interval '60 days') and not public.warmth_link__minor(p_who)
$$;
-- 這兩個人現在能不能在匹配裡看到彼此
-- 分成兩句：叫別的函式的放在 if 裡，計畫才留得住；全寫在同一句，抽一次要重新規劃幾千次
create or replace function public.warmth_link__match_ok(p_me uuid, p_who uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if (p_me <> p_who and public.warmth_link__match_live(p_me) and public.warmth_link__match_live(p_who)
    and not public.warmth_link__is_blocked(p_me, p_who) and not public.warmth_link__is_friend(p_me, p_who)) is not true then return false; end if;
  return exists (select from public.warmth_link_profiles where id = p_who and requests_on)
    and not exists (select from public.warmth_link_match_deals d where d.act = 'never' and ((d.mine = p_me and d.who = p_who) or (d.mine = p_who and d.who = p_me)));
end $$;

-- 參加計算的作品：本人選的坑單裡、別人本來就看得到的那幾筆（待確認、標了不給看的不算），棄坑、退坑、只是聽過的不算。想看算一半
create or replace function public.warmth_link__match_vec(p_who uuid) returns table (k text, title text, cat text, topic text, s real)
language sql stable security definer set search_path = '' as $$
  select z.k, z.title, z.cat, z.topic, z.s from (
    select distinct on (split_part(w.key, '@', 1)) split_part(w.key, '@', 1) k, left(w.title, 60) title, coalesce(w.cat, '') cat, coalesce(w.topic, '') topic, (case when w.state = 'want' then .5 else 1 end)::real s
      from public.warmth_link_match_seats t cross join lateral public.warmth_link__den_works(p_who, t.lists) w
     where t.p = p_who and w.kind <> all (array['goods', 'oshi', 'cafe', 'place', 'event', 'trpg', 'cosplay', 'artist', 'seiyuu', 'vtuber', 'vault'])
       and coalesce(w.state, 'wait') not in ('wait', 'drop', 'out', 'heard', 'unsure')
     order by split_part(w.key, '@', 1), w.state = 'want') z
  order by z.s desc, md5(z.k) limit 300
$$;
create or replace function public.warmth_link__match_index(p_who uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r bigint := coalesce((select rev from public.warmth_link_den_revs where owner = p_who), 0); c integer;
begin
  delete from public.warmth_link_match_works where p = p_who;
  insert into public.warmth_link_match_works(p, k, s) select p_who, v.k, v.s from public.warmth_link__match_vec(p_who) v;
  get diagnostics c = row_count;
  update public.warmth_link_match_seats set n = c, rev = r where p = p_who;
end $$;
-- 越少人有的作品，共同的時候越有分量
create or replace function public.warmth_link__match_w(p_total bigint, p_have bigint) returns double precision
language sql immutable set search_path = '' as $$ select greatest(.3, 1 + ln((p_total + 10.0) / (p_have + 2.0)))::double precision $$;

-- 名片上不認識的人也看得到的興趣（只有名片，不含坑單）
create or replace function public.warmth_link__match_likes(p_viewer uuid, p_who uuid) returns table (key text, name text)
language sql stable security definer set search_path = '' as $$
  select distinct on (l.key) l.key, left(l.name, 40) from public.warmth_link__likes(p_viewer, p_who) l
   where l.n < 1000 and (select s.card from public.warmth_link_match_seats s where s.p = p_who) order by l.key, l.n
$$;

create or replace function public.warmth_link__match_talk(a jsonb, b jsonb) returns integer
language plpgsql immutable set search_path = '' as $$
declare k text; x text; y text; n integer := 0; sum_ numeric := 0; i integer; j integer; scale text[];
begin
  foreach k in array array['reply', 'way', 'time', 'spoil', 'depth', 'first'] loop
    x := a ->> k; y := b ->> k; if x is null or y is null then continue; end if;
    n := n + 1;
    scale := case k when 'reply' then array['fast', 'free', 'slow'] when 'time' then array['day', 'eve', 'late'] when 'spoil' then array['no', 'warn', 'ok'] end;
    if x = y or x = 'any' or y = 'any' then sum_ := sum_ + 1;
    elsif scale is not null then i := array_position(scale, x); j := array_position(scale, y); sum_ := sum_ + case when abs(i - j) = 1 then .5 else 0 end; end if;
    -- 誰先開口：一個習慣先、一個習慣等，剛好合得來；兩個都等就不加分
    if k = 'first' and x = 'you' and y = 'you' then sum_ := sum_ - 1; elsif k = 'first' and x <> y and x <> 'any' and y <> 'any' then sum_ := sum_ + 1; end if;
  end loop;
  return case when n >= 3 then round(100 * sum_ / n) end;
end $$;
create or replace function public.warmth_link__match_game(a text[], b text[]) returns integer
language sql immutable set search_path = '' as $$
  select case when cardinality(a) >= 3 and cardinality(b) >= 3 then round(200.0 * (select count(*) from unnest(a) x where x = any (b)) / (cardinality(a) + cardinality(b)))::integer end
$$;

-- 四項相似度（0–100，資料不夠是 null）與共同的東西。jit 關掉：幾百筆的小計算，編譯比算還久
create or replace function public.warmth_link__match_score(p_me uuid, p_who uuid) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare a public.warmth_link_match_seats; b public.warmth_link_match_seats; total_ bigint; na integer; nb integer; w double precision; t double precision; c double precision; cat_ double precision; same jsonb; same_n integer; tops jsonb;
  v_works integer; v_types integer; v_game integer; v_talk integer; la integer; lb integer; lc integer; likes jsonb := '[]'; all_ integer;
begin
  select * into a from public.warmth_link_match_seats where p = p_me; select * into b from public.warmth_link_match_seats where p = p_who;
  select count(*) into total_ from public.warmth_link_match_seats where on_;
  with x as materialized (select * from public.warmth_link__match_vec(p_me)), y as materialized (select * from public.warmth_link__match_vec(p_who)),
  u as materialized (select z.k, public.warmth_link__match_w(total_, (select count(*) from (select 1 from public.warmth_link_match_works m where m.k = z.k limit 2000) q)) w from (select x.k from x union select y.k from y) z),
  j as (select x.k, x.title, x.cat, x.topic, u.w * u.w * x.s * y.s v, u.w w from x join y using (k) join u using (k)),
  tx as (select x.topic, sum(x.s) v from x where x.topic <> '' group by 1), ty as (select y.topic, sum(y.s) v from y where y.topic <> '' group by 1),
  cx as (select x.cat, sum(x.s) v from x where x.cat <> '' group by 1), cy as (select y.cat, sum(y.s) v from y where y.cat <> '' group by 1)
  select (select count(*) from x), (select count(*) from y),
    (select sum(j.v) from j) / nullif(sqrt((select sum(u.w * u.w * x.s * x.s) from x join u using (k)) * (select sum(u.w * u.w * y.s * y.s) from y join u using (k))), 0),
    (select sum(tx.v * ty.v) from tx join ty using (topic)) / nullif(sqrt((select sum(tx.v * tx.v) from tx) * (select sum(ty.v * ty.v) from ty)), 0),
    (select sum(cx.v * cy.v) from cx join cy using (cat)) / nullif(sqrt((select sum(cx.v * cx.v) from cx) * (select sum(cy.v * cy.v) from cy)), 0),
    (select coalesce(jsonb_agg(jsonb_build_object('title', q.title, 'cat', q.cat, 'topic', q.topic) order by q.w desc, q.k), '[]'::jsonb) from (select * from j order by j.w desc, j.k limit 14) q),
    (select count(*) from j),
    (select coalesce(jsonb_agg(q.topic order by q.v desc), '[]'::jsonb) from (select tx.topic, least(tx.v, ty.v) v from tx join ty using (topic) order by 2 desc, 1 limit 2) q)
  into na, nb, w, t, cat_, same, same_n, tops;
  if na >= 5 and nb >= 5 then
    v_works := round(100 * coalesce(w, 0));
    if t is not null or cat_ is not null then v_types := round(100 * (.7 * coalesce(t, 0) + .3 * coalesce(cat_, 0))); end if;
  end if;
  if a.card and b.card then
    select (select count(*) from public.warmth_link__match_likes(p_who, p_me)), (select count(*) from public.warmth_link__match_likes(p_me, p_who)) into la, lb;
    select count(*), coalesce(jsonb_agg(z.name) filter (where z.o <= 6), '[]'::jsonb) into lc, likes from (select m.name, row_number() over (order by m.key) o from public.warmth_link__match_likes(p_who, p_me) m join public.warmth_link__match_likes(p_me, p_who) y using (key)) z;
    if least(la, lb) >= 3 then
      c := lc::double precision / least(la, lb);
      v_types := round(case when v_types is null then case when least(la, lb) >= 5 then 100 * c end else .8 * v_types + 20 * c end);
    end if;
  end if;
  v_game := public.warmth_link__match_game(a.game, b.game); v_talk := public.warmth_link__match_talk(a.talk, b.talk);
  -- 總分：四項照 40／25／15／20 加權，沒有的那項不算在內；作品和興趣兩項都沒有，就沒有總分
  if v_works is not null or v_types is not null then
    all_ := round((coalesce(v_works * 40, 0) + coalesce(v_types * 25, 0) + coalesce(v_game * 15, 0) + coalesce(v_talk * 20, 0))::numeric
      / (case when v_works is null then 0 else 40 end + case when v_types is null then 0 else 25 end + case when v_game is null then 0 else 15 end + case when v_talk is null then 0 else 20 end));
  end if;
  return jsonb_build_object('all', all_, 'works', v_works, 'types', v_types, 'game', v_game, 'talk', v_talk, 'same', same, 'same_n', same_n, 'topics', tops, 'likes', likes);
end $$;

-- 對方看得到的那一面。只放本人打開的欄位
create or replace function public.warmth_link__match_face(p_who uuid, p_kinds text[] default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'kinds', (select jsonb_agg(k order by not (k = any (coalesce(p_kinds, '{}'))), o) from unnest(s.kinds) with ordinality q(k, o)),
    'lines', (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(s.lines) e where e.key = any (s.kinds)),
    'nick', case when 'nick' = any (s.show) then x.nickname end, 'avatar', case when 'avatar' = any (s.show) then x.avatar end, 'sign', case when 'sign' = any (s.show) then nullif(x.sign, '') end,
    'topics', case when 'topics' = any (s.show) then (select jsonb_agg(z.topic order by z.v desc, z.topic) from (select v.topic, sum(v.s) v from public.warmth_link__match_vec(p_who) v where v.topic <> '' group by 1 order by 2 desc, 1 limit 4) z) end,
    'game', case when 'game' = any (s.show) and cardinality(s.game) > 0 then to_jsonb(s.game) end, 'talk', case when 'talk' = any (s.show) and s.talk <> '{}'::jsonb then s.talk end,
    'area', s.lines ->> 'area', 'link', s.lines ->> 'link'))
  from public.warmth_link_match_seats s join public.warmth_link_profiles x on x.id = s.p where s.p = p_who
$$;
-- 在名單上怎麼稱呼一個還不認識的人：他公開了暱稱就用暱稱，不然是「動漫搭子」
create or replace function public.warmth_link__match_label(p_who uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when 'nick' = any (s.show) then x.nickname end from public.warmth_link_match_seats s join public.warmth_link_profiles x on x.id = s.p where s.p = p_who),
    (select case s.kinds[1] when 'anime' then '動漫' when 'film' then '觀影' when 'rhythm' then '音遊' when 'oc' then 'OC' when 'ja' then '日語學習' when 'trpg' then '跑團' when 'make' then '創作' when 'game' then '遊戲' end || '搭子' from public.warmth_link_match_seats s where s.p = p_who), '同好')
$$;
create or replace function public.warmth_link__match_words(p text, p_max integer) returns text
language plpgsql immutable set search_path = '' as $$
declare s text := public.warmth_link__line(p, p_max);
begin
  perform public.warmth_link__safe(s);
  if normalize(s, nfkc) ~* '(https?://|www\.|[a-z0-9._-]+@[a-z0-9-]+\.|\.(com|tw|net|me|cc)(?![a-z0-9_])|[0-9][0-9 -]{6,}[0-9]|(line|ig|instagram|telegram|discord|微信|賴|薇信|wechat|qq)[[:space:]]*(id)?[[:space:]]*[:：@])' then
    raise exception 'LINK_SAFETY: 一句話裡不能放聯絡方式，想公開請填在「給對方看的」';
  end if;
  return s;
end $$;
-- 本人自己填了才公開的兩格。地區：縣市、行政區可以，看得出是哪條路、哪一戶的不收（路竹、鼓樓這種地名照收）；社交帳號：只收平台與帳號
create or replace function public.warmth_link__match_own(p_key text, p text) returns text
language plpgsql immutable set search_path = '' as $$
declare s text := public.warmth_link__line(p, case p_key when 'area' then 12 else 40 end); t text := normalize(s, nfkc);
begin
  perform public.warmth_link__safe(s);
  if p_key = 'area' and t ~ '([0-9]|[一二三四五六七八九十百][段巷弄號号樓楼]|(路|街|大道)([一二三四五六七八九十]|$))' then raise exception 'LINK_SAFETY: 地區寫到縣市就好，不要寫地址'; end if;
  if p_key = 'link' and t ~* '(https?://|www\.|[a-z0-9._-]+@[a-z0-9-]+\.|[0-9][0-9 -]{6,}[0-9])' then raise exception 'LINK_SAFETY: 只寫平台與帳號，不收電話、Email 與網址'; end if;
  return s;
end $$;
create or replace function public.warmth_link__match_left(p_me uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, 5 - (select count(*) from public.warmth_link_match_deals where mine = p_me and made >= date_trunc('day', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei'))::integer
$$;
create or replace function public.warmth_link__match_state(p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare s public.warmth_link_match_seats;
begin
  if public.warmth_link__minor(p_me) then return jsonb_build_object('minor', true, 'on', false); end if;
  select * into s from public.warmth_link_match_seats where p = p_me;
  return jsonb_build_object('on', coalesce(s.on_, false), 'was', s.p is not null, 'hidden', coalesce(s.hidden, false), 'left', public.warmth_link__match_left(p_me),
    'seat', case when s.p is null then null else jsonb_build_object('kinds', to_jsonb(s.kinds), 'lines', s.lines, 'lists', to_jsonb(s.lists), 'card', s.card, 'game', to_jsonb(s.game), 'talk', s.talk, 'show', to_jsonb(s.show), 'n', s.n) end,
    'me', case when s.p is null then null else public.warmth_link__match_face(p_me) end,
    'deck', case when s.on_ and not s.hidden then (select coalesce(jsonb_agg(jsonb_build_object('token', d.token) || public.warmth_link__match_face(d.who, s.kinds) || jsonb_build_object('score', public.warmth_link__match_score(p_me, d.who)) order by d.made, d.token), '[]'::jsonb)
      from (select * from public.warmth_link_match_deals where mine = p_me and act = 'new' and made > now() - interval '14 days' order by made limit 12) d where public.warmth_link__match_ok(p_me, d.who)) else '[]'::jsonb end);
end $$;

/* ---------- 給 App 用 ---------- */
create or replace function public.warmth_link_match() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s public.warmth_link_match_seats;
begin
  perform public.warmth_link__hit(me, 'match', 120, interval '10 minutes', '看得太快了，等一下再試');
  select * into s from public.warmth_link_match_seats where p = me for update;
  if s.on_ then
    update public.warmth_link_match_seats set seen_at = now() where p = me;
    if s.rev is distinct from coalesce((select rev from public.warmth_link_den_revs where owner = me), 0) then perform public.warmth_link__match_index(me); end if;
  end if;
  return public.warmth_link__match_state(me);
end $$;

-- 參加，或改自己的設定。p_seat：{ kinds, lines, lists, card, game, talk, show }；沒給的不動。p_on＝true 才會開始讓別人看到
create or replace function public.warmth_link_match_set(p_seat jsonb, p_on boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s public.warmth_link_match_seats; j jsonb := coalesce(p_seat, '{}'); k text; v text; o jsonb := '{}'; was boolean;
  all_kinds constant text[] := array['anime', 'film', 'rhythm', 'oc', 'ja', 'trpg', 'make', 'game'];
  all_game constant text[] := array['rpg', 'act', 'gacha', 'rhythm', 'vn', 'sim', 'puzzle', 'fps', 'indie', 'card', 'phone', 'pc', 'switch', 'ps', 'xbox', 'solo', 'coop', 'versus', 'story', 'chill', 'hard'];
begin
  if public.warmth_link__minor(me) then raise exception 'LINK_PROTECTED: 受保護的帳號不開放同好匹配'; end if;
  if jsonb_typeof(j) <> 'object' then raise exception 'LINK_BAD: 設定的格式不對'; end if;
  perform public.warmth_link__hit(me, 'match_set', 60, interval '1 hour', '改得太頻繁了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  insert into public.warmth_link_match_seats(p) values (me) on conflict do nothing;
  select * into s from public.warmth_link_match_seats where p = me for update; was := s.on_;
  if j ? 'kinds' then s.kinds := array(select x from unnest(all_kinds) with ordinality q(x, i) where j -> 'kinds' ? x order by (select min(e.n) from jsonb_array_elements_text(j -> 'kinds') with ordinality e(t, n) where e.t = q.x)); end if;
  if j ? 'lines' and jsonb_typeof(j -> 'lines') = 'object' then
    foreach k in array all_kinds loop v := public.warmth_link__match_words(j -> 'lines' ->> k, 40); if v <> '' then o := o || jsonb_build_object(k, v); end if; end loop;
    foreach k in array array['area', 'link'] loop v := public.warmth_link__match_own(k, j -> 'lines' ->> k); if v <> '' then o := o || jsonb_build_object(k, v); end if; end loop;
    s.lines := o;
  end if;
  if j ? 'lists' then s.lists := array(select l.id from public.warmth_link_den_lists l where l.owner = me and l.gone is null and jsonb_typeof(j -> 'lists') = 'array' and j -> 'lists' ? l.id::text order by l.born limit 30); end if;
  if jsonb_typeof(j -> 'card') = 'boolean' then s.card := (j ->> 'card')::boolean; end if;
  if j ? 'game' then s.game := array(select x from unnest(all_game) x where j -> 'game' ? x); end if;
  if j ? 'talk' and jsonb_typeof(j -> 'talk') = 'object' then
    s.talk := jsonb_strip_nulls(jsonb_build_object(
      'reply', case when j -> 'talk' ->> 'reply' in ('fast', 'free', 'slow') then j -> 'talk' -> 'reply' end, 'way', case when j -> 'talk' ->> 'way' in ('text', 'voice', 'any') then j -> 'talk' -> 'way' end,
      'time', case when j -> 'talk' ->> 'time' in ('day', 'eve', 'late') then j -> 'talk' -> 'time' end, 'spoil', case when j -> 'talk' ->> 'spoil' in ('no', 'warn', 'ok') then j -> 'talk' -> 'spoil' end,
      'depth', case when j -> 'talk' ->> 'depth' in ('chat', 'long', 'any') then j -> 'talk' -> 'depth' end, 'first', case when j -> 'talk' ->> 'first' in ('me', 'you', 'any') then j -> 'talk' -> 'first' end));
  end if;
  if j ? 'show' then s.show := array(select x from unnest(array['nick', 'avatar', 'sign', 'topics', 'game', 'talk']) x where j -> 'show' ? x); end if;
  if coalesce(p_on, s.on_) and cardinality(s.kinds) = 0 then raise exception 'LINK_BAD: 至少選一種搭子'; end if;
  s.on_ := coalesce(p_on, s.on_);
  update public.warmth_link_match_seats set on_ = s.on_, kinds = s.kinds, lines = s.lines, lists = s.lists, card = s.card, game = s.game, talk = s.talk, show = s.show, at = now(), seen_at = now() where p = me;
  if s.on_ then perform public.warmth_link__match_index(me); else delete from public.warmth_link_match_works where p = me; end if;
  if was or s.on_ then perform public.warmth_link__wake(array(select mine from public.warmth_link_match_deals where who = me and act = 'new' limit 500) || me, 'match'); end if;
  return public.warmth_link__match_state(me);
end $$;

-- 離開：馬上從每個人那邊消失。p_wipe＝連設定與抽過的紀錄都刪掉。留下兩樣：今天已經抽過幾位（不能靠重來多抽）、「不再看到」的人（不然會又出現）
create or replace function public.warmth_link_match_leave(p_wipe boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids uuid[];
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  ids := array(select mine from public.warmth_link_match_deals where who = me and act = 'new' limit 500);
  update public.warmth_link_match_seats set on_ = false, at = now() where p = me;
  delete from public.warmth_link_match_works where p = me;
  if p_wipe then
    -- 被檢舉藏起來的不能靠重來洗掉
    delete from public.warmth_link_match_seats where p = me and not hidden;
    update public.warmth_link_match_seats set kinds = '{}', lines = '{}', lists = '{}', card = false, game = '{}', talk = '{}', show = '{}' where p = me;
    delete from public.warmth_link_match_deals where mine = me and act <> 'never' and made < date_trunc('day', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei';
  end if;
  perform public.warmth_link__wake(ids || me, 'match');
  return public.warmth_link__match_state(me);
end $$;

-- 抽今天的：手上最多五張，一天最多五位。先從作品找（作品 → 人），再從同一種搭子裡補
create or replace function public.warmth_link_match_draw() returns jsonb
language plpgsql volatile security definer set search_path = '' set jit = off as $$
declare me uuid := public.warmth_link__me(); s public.warmth_link_match_seats; room_ integer; total_ bigint;
begin
  perform public.warmth_link__hit(me, 'match_draw', 30, interval '1 hour', '抽得太頻繁了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into s from public.warmth_link_match_seats where p = me;
  if public.warmth_link__minor(me) then raise exception 'LINK_PROTECTED: 受保護的帳號不開放同好匹配'; end if;
  if s.p is null or not s.on_ then raise exception 'LINK_FORBIDDEN: 要先加入同好匹配'; end if;
  if s.hidden then raise exception 'LINK_FORBIDDEN: 你的匹配被檢舉，處理完之前先暫停'; end if;
  select least(public.warmth_link__match_left(me), 5 - count(*)) into room_ from public.warmth_link_match_deals d where d.mine = me and d.act = 'new' and d.made > now() - interval '14 days' and public.warmth_link__match_ok(me, d.who);
  if room_ > 0 then
    select count(*) into total_ from public.warmth_link_match_seats where on_;
    -- m 要先算好放著（materialized）：不然我的每一部作品配到幾個人，就重數幾次有多少人喜歡它，參加的人一多就抽不完
    with m as materialized (select w.k, w.s, public.warmth_link__match_w(total_, (select count(*) from (select 1 from public.warmth_link_match_works q where q.k = w.k limit 2000) z)) w from public.warmth_link_match_works w where w.p = me),
    hit as (select o.p, sum(m.w * m.w * m.s * o.s) v from m cross join lateral (select x.p, x.s from public.warmth_link_match_works x where x.k = m.k and x.p <> me limit 500) o group by o.p order by 2 desc limit 300),
    pal as (select t.p from public.warmth_link_match_seats t where t.on_ and t.kinds && s.kinds and t.p <> me order by t.seen_at desc limit 200),
    pool as (select p, max(v) v from (select hit.p, hit.v from hit union all select pal.p, 0 from pal) z group by p),
    fit as (select t.p, pool.v / sqrt(greatest(t.n, 5)) q, (select count(*) from unnest(t.kinds) k where k = any (s.kinds)) same,
        coalesce(public.warmth_link__match_game(s.game, t.game), 0) g, coalesce(public.warmth_link__match_talk(s.talk, t.talk), 0) h
      from pool join public.warmth_link_match_seats t on t.p = pool.p where t.kinds && s.kinds and public.warmth_link__match_ok(me, t.p)
        and not exists (select from public.warmth_link_match_deals d where d.mine = me and d.who = t.p and (d.act <> 'new' and d.made > now() - interval '30 days' or d.act = 'new' and d.made > now() - interval '14 days'))
        and not exists (select from public.warmth_link_requests r where r.status = 'pending' and ((r.from_id = me and r.to_id = t.p) or (r.from_id = t.p and r.to_id = me)))),
    pick as (select p from fit order by .55 * q / nullif((select max(q) from fit), 0) + .1 * least(same, 3) + .0015 * g + .0015 * h + .1 * random() desc nulls last, random() limit room_)
    insert into public.warmth_link_match_deals(mine, who) select me, p from pick
      on conflict (mine, who) do update set token = gen_random_uuid(), act = 'new', made = now();
  end if;
  return public.warmth_link__match_state(me);
end $$;

create or replace function public.warmth_link__match_deal(p_me uuid, p_token uuid) returns public.warmth_link_match_deals
language plpgsql stable security definer set search_path = '' as $$
declare d public.warmth_link_match_deals;
begin
  select * into d from public.warmth_link_match_deals where token = p_token and mine = p_me;
  if d.token is null then raise exception 'LINK_GONE: 這位同好已經離開了'; end if;
  return d;
end $$;

-- pass 這次先略過（三十天內不再出現）· never 不再看到（彼此都看不到）· block 封鎖這個帳號 · back 剛剛略過的放回來
create or replace function public.warmth_link_match_act(p_token uuid, p_act text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); d public.warmth_link_match_deals;
begin
  if coalesce(p_act, '') not in ('pass', 'never', 'block', 'back') then raise exception 'LINK_BAD: 沒有這個動作'; end if;
  perform public.warmth_link__hit(me, 'match_act', 200, interval '1 hour', '按得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  d := public.warmth_link__match_deal(me, p_token);
  if p_act = 'back' then
    update public.warmth_link_match_deals set act = 'new' where token = p_token and act = 'pass' and made > now() - interval '14 days';
  else
    if p_act = 'block' then
      perform public.warmth_link__pair_lock(me, d.who);
      if (select count(*) from public.warmth_link_blocks where user_id = me) >= 500 then raise exception 'LINK_LIMIT: 封鎖名單滿了（上限 500 位）'; end if;
      insert into public.warmth_link_blocks(user_id, blocked_id, label) values (me, d.who, public.warmth_link__match_label(d.who)) on conflict do nothing;
      perform public.warmth_link__cut(me, d.who);   -- 對方送來的申請在他那邊看起來還在等
    end if;
    update public.warmth_link_match_deals set act = case when p_act = 'pass' then 'pass' else 'never' end where token = p_token;
    if p_act <> 'pass' then perform public.warmth_link__wake(array[d.who], 'match'); end if;
  end if;
  return public.warmth_link__match_state(me);
end $$;

-- 送一句話：就是一般的好友申請，來源是「同好匹配」。對方有驗證問題會回 { state:'ask', question }
create or replace function public.warmth_link_match_ask(p_token uuid, p_note text, p_answer text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); d public.warmth_link_match_deals; r jsonb; v text := public.warmth_link__line(p_note, 60);
begin
  if v = '' then raise exception 'LINK_BAD: 先寫一句話再送'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  d := public.warmth_link__match_deal(me, p_token);
  if not public.warmth_link__match_ok(me, d.who) then raise exception 'LINK_GONE: 這位同好已經離開了'; end if;
  perform public.warmth_link__look(me, d.who, 'match', public.warmth_link__match_label(d.who));
  r := public.warmth_link_apply(d.who, v, jsonb_strip_nulls(jsonb_build_object('answer', p_answer)));
  if r ->> 'state' in ('pending_out', 'friend') then update public.warmth_link_match_deals set act = 'sent' where token = p_token; end if;
  if r ->> 'state' = 'not_found' then raise exception 'LINK_GONE: 這位同好已經離開了'; end if;
  return r;
end $$;

create or replace function public.warmth_link_match_report(p_token uuid, p_reason text, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); d public.warmth_link_match_deals; n integer;
begin
  d := public.warmth_link__match_deal(me, p_token);
  n := public.warmth_link__report(me, d.who, 'match', d.who::text, p_reason, p_note, coalesce(public.warmth_link__match_face(d.who), '{}'::jsonb) - 'avatar');
  update public.warmth_link_match_deals set act = 'never' where token = p_token;
  if n >= 3 then update public.warmth_link_match_seats set hidden = true where p = d.who; end if;
  perform public.warmth_link__wake(array[d.who], 'match');
  return public.warmth_link__match_state(me);
end $$;

/* ---------- 封鎖名單：從匹配封鎖的人，名單上只寫當時看得到的稱呼 ---------- */
-- 也不給帳號編號：拿著編號，解除封鎖之後就查得到對方公開坑單上的暱稱。給一次性的 ref，解除封鎖用它就好
alter table public.warmth_link_blocks add column if not exists label text;
alter table public.warmth_link_blocks add column if not exists ref uuid not null default gen_random_uuid();
create or replace function public.warmth_link_blocks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', case when b.label is null then p.id else b.ref end, 'nickname', coalesce(b.label, p.nickname), 'avatar', case when b.label is null then p.avatar end, 'at', b.created_at) order by b.created_at desc), '[]'::jsonb) into out
    from public.warmth_link_blocks b join public.warmth_link_profiles p on p.id = b.blocked_id where b.user_id = me;
  return jsonb_build_object('blocks', out);
end $$;
create or replace function public.warmth_link_unblock(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer; who uuid;
begin
  -- 其他跟 0403 的那一支一樣（改那邊時這裡要一起改）
  select blocked_id into who from public.warmth_link_blocks where user_id = me and (blocked_id = p_user or ref = p_user and label is not null);
  if who is null then return jsonb_build_object('unblocked', false); end if;
  perform public.warmth_link__pair_lock(me, who);
  delete from public.warmth_link_blocks where user_id = me and blocked_id = who;
  get diagnostics n = row_count;
  if n > 0 then update public.warmth_link_requests set status = 'expired', expires_at = now() where from_id = who and to_id = me and status = 'declined' and expires_at > now(); end if;
  return jsonb_build_object('unblocked', n > 0);
end $$;

/* ---------- 聊天小程式：交換問卷、小遊戲成績 ---------- */
-- paper 一次交換（data.q 出題的人挑的五題）· pick 另一個人挑的五題 · reply 對那些題目的回答：兩邊都寫完才打得開
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('arcade', 'paper', 'any', 'lead', 'lead', 'no', '{"like":{}}', false, false, 600, 500, 8000),
  ('arcade', 'pick',  'any', 'author', 'author', 'no', '{}', false, false, 3000, 500, 6000),
  ('arcade', 'reply', 'any', 'author', 'author', 'both', '{"like":{}}', false, false, 6000, 2000, 12000)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

-- 引擎把「結束」「過了截止」當成全部公開。交換問卷沒有結束：兩邊都寫完才打得開，出題的人也不能先結束來看；有人回答之後題目不能再換
-- 回答：每一題都要寫，交出去就不能改；看過別人的之後也不能刪掉重交
create or replace function public.warmth_link__paper_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare up public.warmth_mini_items; q jsonb; n integer;
begin
  if new.kind = 'reply' then
    if tg_op = 'UPDATE' then
      if not new.gone and not old.gone and (new.data -> 'a', new.parent) is distinct from (old.data -> 'a', old.parent) then raise exception 'LINK_TOO_LATE: 交出去的答案不能再改'; end if;
      return new;
    end if;
    select * into up from public.warmth_mini_items where id = new.parent;
    if up.id is null or up.app <> 'arcade' or up.kind <> 'paper' then raise exception 'LINK_BAD: 找不到這一份問卷'; end if;
    -- 兩個人交換：出題的人回答的是對方挑的題目
    q := up.data -> 'q';
    if new.author is not distinct from up.author and coalesce(up.data ->> 'all', '') in ('', '0', 'false') and exists (select from public.warmth_link_rooms where id = new.room_id and kind = 'direct') then
      select x.data -> 'q' into q from public.warmth_mini_items x where x.parent = up.id and x.kind = 'pick' and x.author is distinct from up.author and not x.gone order by x.made limit 1;
      if q is null then raise exception 'LINK_TOO_SOON: 等對方也挑好題目再寫'; end if;
    end if;
    n := case when jsonb_typeof(q) = 'array' then jsonb_array_length(q) else 0 end;
    if jsonb_typeof(new.data -> 'a') is distinct from 'array' or jsonb_array_length(new.data -> 'a') <> n
      or exists (select from jsonb_array_elements(new.data -> 'a') x where jsonb_typeof(x) <> 'string' or btrim(x #>> '{}') = '') then raise exception 'LINK_BAD: 還有題目沒有回答'; end if;
    if exists (select from public.warmth_mini_items x where x.parent = up.id and x.kind = 'reply' and x.author = new.author and x.gone)
      and exists (select from public.warmth_mini_items x where x.parent = up.id and x.kind = 'reply' and x.author is distinct from new.author) then raise exception 'LINK_ALREADY: 這一份你已經交過了'; end if;
    return new;
  end if;
  if new.state in ('done', 'closed') then raise exception 'LINK_BAD: 兩邊都寫完就會打開，不用結束'; end if;
  new.data := new.data - 'until';
  if tg_op = 'UPDATE' and not new.gone and new.data -> 'q' is distinct from old.data -> 'q' and exists (select from public.warmth_mini_items where kind = 'reply' and not gone and (parent = new.id or parent = new.parent)) then
    raise exception 'LINK_TOO_LATE: 已經有人回答，題目不能再改了'; end if;
  return new;
end $$;
drop trigger if exists warmth_mini_paper_guard on public.warmth_mini_items;
create trigger warmth_mini_paper_guard before insert or update of data, state, parent on public.warmth_mini_items
  for each row when (new.app = 'arcade' and new.kind in ('paper', 'pick', 'reply')) execute function public.warmth_link__paper_guard();

-- 自己玩的結果傳到聊天。成績是這台裝置算的，卡片只當作「他說他玩了這個」
create or replace function public.warmth_link__card_arcade(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g text := p_card ->> 'g'; name_ text; s text := public.warmth_link__line(p_card ->> 'score', 16); u text := public.warmth_link__line(p_card ->> 'unit', 6); v text := public.warmth_link__line(p_card ->> 'note', 60);
begin
  name_ := case g when 'dna' then '成分鑑定' when 'roles' then '角色知識王' when 'riddle' then '動漫猜謎' when 'scene' then '意境猜番' when 'shadow' then '剪影猜角色' when 'world' then '世界觀競賽' when 'years' then '年代挑戰' when 'bingo' then '主題賓果' when 'type' then '推角問卷' when 'hundred' then '百題問答' end;
  if name_ is null then raise exception 'LINK_BAD: 沒有這個小遊戲'; end if;
  perform public.warmth_link__safe(s || ' ' || v);
  return jsonb_strip_nulls(jsonb_build_object('g', g, 'name', name_, 'score', nullif(s, ''), 'unit', nullif(u, ''), 'note', nullif(v, ''), 'body', '[小遊戲] ' || name_ || case when s <> '' then ' ' || s || u else '' end));
end $$;

/* ---------- 匯出、清理 ---------- */
create or replace function public.warmth_link__export_match(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('seat', (select to_jsonb(s) - array['p', 'rev', 'hidden'] from public.warmth_link_match_seats s where s.p = p_me),
    'dealt', (select coalesce(jsonb_agg(jsonb_build_object('at', d.made, 'act', d.act) order by d.made), '[]'::jsonb) from public.warmth_link_match_deals d where d.mine = p_me))
$$;
create or replace function public.warmth_link__match_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_link_match_deals where act <> 'never' and made < now() - interval '60 days'; get diagnostics n = row_count;
  -- 半年沒打開的：當作離開，設定留著
  update public.warmth_link_match_seats set on_ = false where on_ and seen_at < now() - interval '180 days';
  delete from public.warmth_link_match_works w using public.warmth_link_match_seats s where s.p = w.p and not s.on_;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-match-sweep', '41 19 * * *', 'select public.warmth_link__match_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_match_seats', 'warmth_link_match_works', 'warmth_link_match_deals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__match_live', 'warmth_link__match_ok', 'warmth_link__match_vec', 'warmth_link__match_index', 'warmth_link__match_w',
    'warmth_link__match_likes', 'warmth_link__match_talk', 'warmth_link__match_game', 'warmth_link__match_score', 'warmth_link__match_face',
    'warmth_link__match_label', 'warmth_link__match_words', 'warmth_link__match_own', 'warmth_link__match_left', 'warmth_link__match_state', 'warmth_link_match',
    'warmth_link_match_set', 'warmth_link_match_leave', 'warmth_link_match_draw', 'warmth_link__match_deal', 'warmth_link_match_act',
    'warmth_link_match_ask', 'warmth_link_match_report', 'warmth_link_blocks', 'warmth_link_unblock', 'warmth_link__paper_guard', 'warmth_link__card_arcade', 'warmth_link__export_match',
    'warmth_link__match_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

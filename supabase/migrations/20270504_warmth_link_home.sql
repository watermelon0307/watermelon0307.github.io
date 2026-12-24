-- 個人主頁：版面與模組、徽章、作品牆、留言板。
--
-- 一定要成立的事：
--   · 主頁有兩份：draft（只有本人拿得到）和 pub（發布過的）。別人永遠只拿到 pub，而且是伺服器一塊一塊濾過的；
--     看不到的模組連「有這一塊」都不說。
--   · 模組自己的可見範圍再寬，裡面的名片、坑單、推角、動態仍照它們自己的權限（兩道都要過）。
--   · 受保護（未成年）帳號的「公開」一律當作「好友」。
--   · 徽章只從真的紀錄算出來，沒有任何一支函式收「我要這一枚」。
--   · 作品、留言是別人的字：只送純文字，限次，可以檢舉；三個不同的人檢舉就先收起來。
begin;
set local lock_timeout = '5s';

/* ---------- 資料 ---------- */
create table if not exists public.warmth_link_homes (
  owner uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  draft jsonb check (draft is null or octet_length(draft::text) <= 60000),
  pub jsonb check (pub is null or octet_length(pub::text) <= 60000),
  see text not null default 'all' check (see in ('all', 'friends', 'me')),   -- 整頁誰看得到；每個模組自己的在 doc 裡
  rev integer not null default 0,                                            -- 草稿改一次加一：兩台裝置同時改才知道撞到
  at timestamptz not null default now(),
  pub_at timestamptz,
  held_at timestamptz
);

create table if not exists public.warmth_link_works (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null default 'other' check (kind in ('art', 'oc', 'novel', 'project', 'photo', 'music', 'craft', 'other')),
  title text not null check (char_length(title) between 1 and 60),
  body text not null default '' check (char_length(body) <= 2000),
  link text not null default '' check (char_length(link) <= 400),
  media uuid[] not null default '{}' check (cardinality(media) <= 9),
  prog jsonb not null default '{}' check (octet_length(prog::text) <= 300),    -- { n 現在到第幾, of 共幾, u 單位, s going|done|rest }
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  own text not null default 'orig' check (own in ('orig', 'fan', 'with')),     -- 原創、二創、共同創作
  src jsonb not null default '{}' check (octet_length(src::text) <= 300),      -- 從哪裡帶進來：{ k:'oc|article|lumina', id }
  see text not null default 'all' check (see in ('all', 'friends', 'me')),
  pos integer not null default 0,
  born timestamptz not null default now(),
  at timestamptz not null default now(),
  held_at timestamptz
);
create index if not exists warmth_link_works_owner on public.warmth_link_works (owner, pos, born desc);
create table if not exists public.warmth_link_work_likes (
  work uuid not null references public.warmth_link_works(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (work, pid)
);
create index if not exists warmth_link_work_likes_pid on public.warmth_link_work_likes (pid);

create table if not exists public.warmth_link_home_notes (
  id bigint generated always as identity primary key,
  home uuid not null references public.warmth_link_profiles(id) on delete cascade,
  who uuid not null references public.warmth_link_profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  back text not null default '' check (char_length(back) <= 200),   -- 主人回的一句
  at timestamptz not null default now(),
  held_at timestamptz
);
create index if not exists warmth_link_home_notes_home on public.warmth_link_home_notes (home, id desc);
create index if not exists warmth_link_home_notes_who on public.warmth_link_home_notes (who);

create table if not exists public.warmth_link_badges (
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  id text not null check (id ~ '^[a-z][a-z-]{1,23}$'),
  at timestamptz not null default now(),
  primary key (owner, id)
);

/* ---------- 徽章：從真的紀錄算 ---------- */
create or replace function public.warmth_link__badge_calc(p uuid) returns setof text
language plpgsql stable security definer set search_path = '' as $$
declare born timestamptz; u uuid; yes boolean;
begin
  select created_at, user_id into born, u from public.warmth_link_profiles where id = p;
  if born is null then return; end if;
  if to_regclass('public.warmth_entitlements') is not null then
    execute 'select exists (select from public.warmth_entitlements where user_id = $1 and sku = ''badge-hello'')' into yes using u;
    if yes then return next 'badge-hello'; end if;
  end if;
  return query
  with d as (select extract(epoch from now() - born) / 86400 as n),
  pals as (select count(*) n, min(created_at) t from public.warmth_link_friends where user_id = p),
  mo as (select count(*) n, count(*) filter (where type = 'article') art, count(*) filter (where type = 'image') pic, count(*) filter (where type = 'voice') voc, count(*) filter (where type = 'progress') pro,
      count(*) filter (where co <> '{}') co from public.warmth_link_moments where owner = p and not gone),
  co as (select count(*) n from public.warmth_link_moments where p = any (co) and not gone),
  den as (select count(distinct i.key) n, count(distinct i.key) filter (where i.v ->> 'state' in ('done', 'again')) done from public.warmth_link_den_items i join public.warmth_link_den_lists l on l.id = i.list
      where i.owner = p and i.gone is null and l.gone is null and i.key <> '' and coalesce(i.v ->> 'state', 'wait') <> 'wait' and l.kind not in ('oshi', 'vault', 'goods', 'nest', 'oc', 'ocpast')),
  own as (select count(*) filter (where l.kind = 'oshi') oshi, count(*) filter (where l.kind = 'vault') vault, count(*) filter (where l.kind = 'oc') oc, count(*) filter (where l.kind = 'goods') goods
      from public.warmth_link_den_items i join public.warmth_link_den_lists l on l.id = i.list where i.owner = p and i.gone is null and l.gone is null),
  mini as (select count(*) filter (where app = 'diary' and kind = 'entry') diary, count(*) filter (where app = 'trail' and kind = 'step') trail, count(*) filter (where app = 'album' and kind = 'photo') photo,
      count(*) filter (where app = 'cowrite' and kind in ('part', 'work')) co, count(*) filter (where app = 'capsule' and kind = 'capsule' and opens <= now()) capsule, count(*) filter (where app = 'farm' and kind = 'log') farm,
      count(*) filter (where app = 'pet' and kind = 'care') pet, count(*) filter (where app = 'draw') draw from public.warmth_mini_items where author = p and not gone),
  -- 共同願望：自己許的，或按過「我也想」的，而且真的蓋了「做到了」
  wish as (select count(*) n from public.warmth_mini_items i where i.app = 'wish' and i.kind = 'wish' and i.state = 'done' and not i.gone and (i.author = p or exists (select from public.warmth_mini_marks m where m.item = i.id and m.kind = 'want' and m.pid = p))
      and exists (select from public.warmth_link_members x where x.room_id = i.room_id and x.user_id = p)),
  meet as (select count(*) n from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item where m.pid = p and m.kind = 'join' and m.value ->> 's' = 'yes' and i.app = 'calendar' and not i.gone and i.due < now()),
  film as (select count(*) n from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item where m.pid = p and m.kind = 'seen' and i.app = 'watch' and not i.gone),
  wk as (select count(*) n, (select count(*) from public.warmth_link_work_likes k join public.warmth_link_works w on w.id = k.work where w.owner = p) likes from public.warmth_link_works where owner = p),
  fest as (select count(distinct fest) n from public.warmth_link_wear_gifts where user_id = p),
  swaps as (select count(*) n from public.warmth_link_card_swaps where state = 'done' and p in (from_id, to_id)),
  hund as (select coalesce(max(case when jsonb_typeof(items) = 'array' then (select count(*) from jsonb_array_elements(items) z where coalesce(z ->> 'a', '') <> '') else 0 end), 0) n from public.warmth_link_card_sheets where owner = p and kind = 'hundred'),
  guest as (select count(*) n from public.warmth_link_home_notes where home = p and who <> p)
  select z.id from (select 'door' id, true ok
    union all select 'moon', n >= 30 from d union all select 'hundred-days', n >= 100 from d union all select 'year-ring', n >= 365 from d
    union all select 'hand', n >= 1 from pals union all select 'round-table', n >= 10 from pals union all select 'old-friend', t < now() - interval '365 days' from pals
    union all select 'guest', n >= 10 from guest
    union all select 'ink', n >= 1 from mo union all select 'essay', art >= 1 from mo union all select 'column', art >= 10 from mo union all select 'film', pic >= 10 from mo union all select 'voice', voc >= 1 from mo
    union all select 'joint', mo.co + co.n >= 1 from mo, co
    union all select 'shelf', n >= 10 from den union all select 'finis', done >= 10 from den union all select 'library', done >= 100 from den
    union all select 'cheer', oshi >= 1 from own union all select 'cabinet', vault >= 3 from own union all select 'born', oc >= 1 from own union all select 'hoard', goods >= 20 from own
    union all select 'card', exists (select from public.warmth_link_cards where owner = p) union all select 'exchange', n >= 1 from swaps union all select 'ask-hundred', n >= 100 from hund
    union all select 'wish', n >= 1 from wish union all select 'wishes', n >= 5 from wish union all select 'capsule', capsule >= 1 from mini union all select 'diary', diary >= 30 from mini
    union all select 'trail', trail >= 10 from mini union all select 'album', photo >= 50 from mini union all select 'gather', n >= 5 from meet union all select 'keeper', pet >= 30 from mini
    union all select 'harvest', farm >= 20 from mini union all select 'screening', n >= 3 from film union all select 'duet', mini.co >= 1 or draw >= 3 from mini
    union all select 'first-work', n >= 1 from wk union all select 'volume', n >= 10 from wk union all select 'kindred', likes >= 10 from wk
    union all select 'season', n >= 1 from fest union all select 'four-seasons', n >= 5 from fest) z where z.ok;
end $$;

-- 名片工坊、主頁都問這一支：這個人真的有這枚嗎
create or replace function public.warmth_link__badge_has(p uuid, p_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.warmth_link_badges where owner = p and id = p_id) or exists (select from public.warmth_link__badge_calc(p) x where x = p_id)
$$;

-- 我的徽章。剛拿到的在這裡記下日期（之後把內容刪了也不收回），new＝這一次才出現的
create or replace function public.warmth_link_badges() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); fresh text[];
begin
  with a as (insert into public.warmth_link_badges(owner, id) select me, x from public.warmth_link__badge_calc(me) x on conflict do nothing returning id) select coalesce(array_agg(id), '{}') into fresh from a;
  return jsonb_build_object('list', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'at', b.at, 'new', b.id = any (fresh)) order by b.at desc, b.id), '[]'::jsonb) from public.warmth_link_badges b where b.owner = me));
end $$;

/* ---------- 誰看得到 ---------- */
-- 2 自己、1 好友、0 認得出來的人（找到過、同群、有申請往來）、-1 當作沒有這個人
create or replace function public.warmth_link__hm_gate(p_me uuid, p_owner uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when p_owner is null or not exists (select from public.warmth_link_profiles where id = p_owner) then -1 when p_me = p_owner then 2
    when public.warmth_link__is_blocked(p_me, p_owner) then -1 when public.warmth_link__is_friend(p_me, p_owner) then 1
    when public.warmth_link__met(p_me, p_owner) or exists (select from public.warmth_link_cards where owner = p_owner and see = 'public' and main and not alias and hidden_at is null and not public.warmth_link__minor(p_owner) and not public.warmth_link__is_quiet(p_owner)) then 0 else -1 end
$$;
-- p_as：本人看「別人眼中的我」：other 不是好友、friend 好友（沒有標籤）、<標籤編號> 這個標籤裡的好友；一般是 null
create or replace function public.warmth_link__hm_sees(p_owner uuid, p_me uuid, p_as text, p_see text, p_ids jsonb default '[]'::jsonb) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare pal boolean;
begin
  if p_as is null and p_me = p_owner then return true; end if;
  if p_see = 'me' then return false; end if;
  pal := case when p_as is null then public.warmth_link__lets(p_owner, p_me) else p_as <> 'other' end;
  if p_see = 'all' then return pal or not (public.warmth_link__minor(p_owner) or public.warmth_link__is_quiet(p_owner)); end if;   -- 未成年、不公開（註銷中也是）：只剩好友看得到
  if not pal then return false; end if;
  if p_see = 'friends' then return true; end if;
  if p_as is not null then return coalesce(p_ids, '[]'::jsonb) @> to_jsonb(p_as); end if;
  return exists (select from public.warmth_link_tag_members where pid = p_owner and friend = p_me and coalesce(p_ids, '[]'::jsonb) @> to_jsonb(tag::text));
end $$;
-- 模組裡帶出來的坑單：照坑單自己的權限。本人在看自己的頁時，也只放「好友看得到的」，才不會以為別人也看得到
create or replace function public.warmth_link__hm_den(l public.warmth_link_den_lists, p_me uuid, p_as text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when l.gone is not null or l.hidden or l.veil then false
    when p_as is null and p_me <> l.owner then public.warmth_link__den_see(p_me, l) is not null
    when p_as = 'other' then l.see = 'public' and not public.warmth_link__minor(l.owner) else l.see in ('public', 'friends') end
$$;

/* ---------- 內容檢查 ---------- */
create or replace function public.warmth_link__hm_mod(p_me uuid, m jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text := m ->> 't'; o jsonb; d jsonb; r jsonb; y jsonb; l jsonb := '[]'; n integer := 0; f public.warmth_link_media; spec jsonb; item jsonb; most integer := 0; have text[];
begin
  if jsonb_typeof(m) is distinct from 'object' then raise exception 'LINK_BAD: 主頁的格式不對'; end if;
  spec := case t
    when 'about' then '{}' when 'works' then '{"n":[1,12]}' when 'oshi' then '{"n":[1,8]}' when 'lists' then '{}' when 'recent' then '{"n":[1,5]}' when 'badges' then '{}' when 'vault' then '{}'
    when 'song' then '{"t":"t40","by":"t40","x":"t80","snd":"uuid","img":"uuid","secs":[0,3600],"ok":"bool"}'
    when 'likes' then '{}' when 'notice' then '{"x":"t200"}' when 'quote' then '{"x":"t120","by":"t40"}' when 'board' then '{"who":{"in":["friends","met"]},"x":"t40"}'
    when 'chars' then '{}' when 'games' then '{}' when 'count' then '{"x":"t30","y":"bool"}' when 'photo' then '{"img":"uuid","x":"t60"}' when 'text' then '{"h":"t30","x":"t1200"}'
    when 'pix' then '{"x":"t30"}' end;
  if spec is null then return null; end if;   -- 比較新的版本才有的模組：不認得就不收
  o := jsonb_build_object('t', t, 'i', case when m ->> 'i' ~ '^[a-z0-9]{1,8}$' then m ->> 'i' else substr(md5(random()::text), 1, 6) end,
    'w', case when m ->> 'w' in ('h', 'f', 'b') then m ->> 'w' else 'f' end, 'see', case when m ->> 'see' in ('all', 'friends', 'tags', 'me') then m ->> 'see' else 'all' end);
  if o ->> 'see' = 'tags' then
    select coalesce(jsonb_agg(g.id), '[]'::jsonb) into r from public.warmth_link_tags g where g.pid = p_me and case when jsonb_typeof(m -> 'ids') = 'array' then m -> 'ids' @> to_jsonb(g.id::text) else false end;
    o := o || case when r = '[]'::jsonb then '{"see":"me"}'::jsonb else jsonb_build_object('ids', r) end;   -- 標籤都刪了：收窄，不放寬
  end if;
  if jsonb_typeof(m -> 'n') = 'string' and btrim(m ->> 'n') <> '' then o := o || jsonb_build_object('n', public.warmth_link__line(m ->> 'n', 8)); end if;
  d := public.warmth_link__pc_shape(case when jsonb_typeof(m -> 'd') = 'object' then m -> 'd' else '{}'::jsonb end, spec, false);
  -- 一份清單的模組：每一筆照自己的表檢查，沒有名字的不收
  item := case t when 'likes' then '{"t":"t16","v":[1,5]}' when 'chars' then '{"n":"t24","x":"t60","img":"uuid"}' when 'games' then '{"g":"t30","n":"t30","s":"t20","h":"t30"}' end;
  most := case t when 'likes' then 16 when 'chars' then 12 when 'games' then 8 when 'badges' then 6 when 'lists' then 6 when 'vault' then 6 else 0 end;
  if most > 0 and jsonb_typeof(m #> '{d,l}') = 'array' then
    if t = 'badges' then select array_agg(x) into have from (select id x from public.warmth_link_badges where owner = p_me union select public.warmth_link__badge_calc(p_me)) z; end if;   -- 先查好一次，不要每一筆都重算
    for r in select value from jsonb_array_elements(m #> '{d,l}') limit 60 loop
      exit when n >= most;
      if item is not null then
        if jsonb_typeof(r) <> 'object' then continue; end if;
        y := public.warmth_link__pc_shape(r, item, false);
        if not y ? (case t when 'likes' then 't' when 'chars' then 'n' else 'g' end) then continue; end if;
      elsif t = 'badges' then if (r #>> '{}' = any (have)) is not true then continue; end if; y := to_jsonb(r #>> '{}');
      else if r #>> '{}' !~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then continue; end if; y := to_jsonb(r #>> '{}'); end if;
      if l @> jsonb_build_array(y) then continue; end if;
      l := l || jsonb_build_array(y); n := n + 1;
    end loop;
    if n > 0 then d := d || jsonb_build_object('l', l); end if;
  end if;
  if t = 'count' then
    if m #>> '{d,d}' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then begin d := d || jsonb_build_object('d', (m #>> '{d,d}')::date); exception when others then null; end; end if;
  end if;
  if d ? 'snd' then
    select * into f from public.warmth_link_media where id = (d ->> 'snd')::uuid and owner = p_me;
    if f.id is null or f.mime not like 'audio/%' then d := d - 'snd' - 'secs' - 'ok';
    elsif f.size > 2097152 then raise exception 'LINK_TOO_BIG: 音樂最大 2 MB';
    elsif d -> 'ok' is distinct from 'true'::jsonb then raise exception 'LINK_BAD: 請先確認你有權使用這段音樂'; end if;
  end if;
  return o || jsonb_build_object('d', d);
end $$;

create or replace function public.warmth_link__hm_cover(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c jsonb;
begin
  if jsonb_typeof(p) is distinct from 'object' then return '{"k":"sky"}'; end if;
  c := public.warmth_link__pc_shape(p, '{"k":{"in":["sky","drift","img"]},"img":"uuid","y":[0,100],"mv":"bool","a":"hex","b":"hex","dim":[0,60]}', false);
  if not c ? 'k' or (c ->> 'k' = 'img' and not c ? 'img') then return '{"k":"sky"}'; end if;
  return c;
end $$;

create or replace function public.warmth_link__hm_doc(p_me uuid, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o jsonb; x jsonb; r jsonb; l jsonb := '[]'; ids text[] := '{}'; n integer := 0;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'LINK_BAD: 主頁的格式不對'; end if;
  if octet_length(p::text) > 200000 then raise exception 'LINK_TOO_BIG: 主頁的文字太多了，刪掉一些再存'; end if;   -- 先量再檢查
  o := jsonb_build_object('lay', case when p ->> 'lay' ~ '^[a-z]{3,12}$' then p ->> 'lay' else 'mist' end, 'cover', public.warmth_link__hm_cover(p -> 'cover'));
  if public.warmth_link__pc_hex(p -> 'acc') is not null then o := o || jsonb_build_object('acc', left(lower(p ->> 'acc'), 7)); end if;
  if jsonb_typeof(p -> 'css') = 'array' and p -> 'css' <> '[]'::jsonb then x := public.warmth_link__pc_css(p -> 'css'); if x <> '[]'::jsonb then o := o || jsonb_build_object('css', x); end if; end if;
  if jsonb_typeof(p -> 'mods') = 'array' then
    if jsonb_array_length(p -> 'mods') > 24 then raise exception 'LINK_LIMIT: 主頁最多放 24 個模組'; end if;
    for r in select value from jsonb_array_elements(p -> 'mods') loop
      x := public.warmth_link__hm_mod(p_me, r); if x is null then continue; end if;
      n := n + 1; if x ->> 'i' = any (ids) then x := x || jsonb_build_object('i', 'm' || n || substr(md5(random()::text), 1, 4)); end if; ids := ids || (x ->> 'i');
      l := l || jsonb_build_array(x);
    end loop;
  end if;
  o := o || jsonb_build_object('mods', l);
  if octet_length(o::text) > 40000 then raise exception 'LINK_TOO_BIG: 主頁的文字太多了，刪掉一些再存'; end if;
  perform public.warmth_link__safe(o::text);
  return o;
end $$;

/* ---------- 作品 ---------- */
create or replace function public.warmth_link__work_ok(w public.warmth_link_works, p_me uuid, p_as text default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select w.id is not null and (w.held_at is null or (p_as is null and p_me = w.owner)) and public.warmth_link__hm_sees(w.owner, p_me, p_as, w.see)
    and public.warmth_link__hm_sees(w.owner, p_me, p_as, coalesce((select h.see from public.warmth_link_homes h where h.owner = w.owner), 'all'))   -- 整頁關起來，作品也跟著看不到
$$;
create or replace function public.warmth_link__work_json(w public.warmth_link_works, p_me uuid, p_full boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', w.id, 'kind', w.kind, 'title', w.title, 'body', case when p_full then w.body else left(w.body, 160) end, 'link', w.link, 'media', public.warmth_link__moment_media(case when p_full then w.media else w.media[1:1] end), 'pics', cardinality(w.media),
    'prog', w.prog, 'tags', to_jsonb(w.tags), 'own', w.own, 'src', w.src, 'at', w.at, 'born', w.born,
    'likes', (select count(*) from public.warmth_link_work_likes k where k.work = w.id), 'liked', exists (select from public.warmth_link_work_likes k where k.work = w.id and k.pid = p_me))
    || case when w.owner = p_me then jsonb_build_object('see', w.see, 'held', w.held_at is not null) else '{}'::jsonb end
$$;

/* ---------- 把模組要的內容帶出來 ---------- */
create or replace function public.warmth_link__hm_card(p_owner uuid, p_me uuid, p_as text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.warmth_link_cards; d jsonb; other boolean := p_as = 'other'; v_own boolean := p_as is not null or p_me = p_owner; lv integer;
begin
  select x.* into c from public.warmth_link_cards x where x.owner = p_owner and not x.alias and x.hidden_at is null
    and case when v_own then x.see = 'public' and not (other and public.warmth_link__minor(p_owner)) or (x.see in ('friends', 'link') and not coalesce(other, false)) else public.warmth_link__pc_may(x, p_me) is not null end
    order by x.main desc, x.pos, x.made limit 1;
  if c.id is null then return null; end if;
  lv := case when v_own then (case when coalesce(other, false) then 0 else 1 end) else least(1, public.warmth_link__pc_level(c, p_me)) end;
  d := public.warmth_link__pc_show(c, c.data, case when v_own then null else p_me end, lv);
  return public.warmth_link__pc_mini(c, lv) || jsonb_build_object('look', jsonb_strip_nulls(jsonb_build_object('theme', c.look -> 'theme', 'accent', c.look -> 'accent', 'bg', c.look -> 'bg', 'frame', c.look -> 'frame')),
    'line', left(coalesce(public.warmth_link__pc_field(d, 'line') #>> '{}', ''), 60), 'intro', left(coalesce(public.warmth_link__pc_field(d, 'about') #>> '{}', ''), 160),
    'avatar', public.warmth_link__pc_field(d, 'avatar'), 'roman', public.warmth_link__pc_field(d, 'roman'),
    'tags', case when jsonb_typeof(public.warmth_link__pc_field(d, 'tags')) = 'array' then public.warmth_link__pc_field(d, 'tags') else '[]'::jsonb end);
end $$;

create or replace function public.warmth_link__hm_guest(g public.warmth_link_home_notes, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'who', (select jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar) from public.warmth_link_profiles p where p.id = g.who),
    'text', public.warmth_link__veil(p_me, g.body), 'back', public.warmth_link__veil(p_me, g.back), 'at', g.at, 'mine', g.who = p_me)
$$;
create or replace function public.warmth_link__hm_guests(p_home uuid, p_me uuid, p_before bigint, p_n integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.warmth_link__hm_guest(z, p_me) order by (z).id desc), '[]'::jsonb) from (select g.* from public.warmth_link_home_notes g where g.home = p_home and (p_before is null or g.id < p_before)
    and (g.held_at is null or g.who = p_me) and not public.warmth_link__is_blocked(p_me, g.who) and not public.warmth_link__is_blocked(p_home, g.who)   -- 主人封鎖的人：主人自己看不到、刪不掉，不能留給別人看
    and (p_me in (p_home, g.who) or not public.warmth_link__is_quiet(g.who) or public.warmth_link__is_friend(p_me, g.who)) order by g.id desc limit p_n) z   -- 不公開、註銷中的人寫過的：只剩主人和他的好友看得到
$$;

-- 一個模組給這個人看的內容。沒有東西就回 null（客戶端那一塊不出現）
create or replace function public.warmth_link__hm_x(p_owner uuid, p_me uuid, p_as text, m jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_t text := m ->> 't'; v_d jsonb := coalesce(m -> 'd', '{}'); res jsonb; cap integer := coalesce(trunc((v_d ->> 'n')::numeric)::integer, 0); tot integer; ids jsonb := v_d -> 'l'; me_ boolean := p_me = p_owner and p_as is null;
begin
  if v_t = 'about' then return public.warmth_link__hm_card(p_owner, p_me, p_as); end if;
  if v_t = 'works' then
    select count(*) into tot from public.warmth_link_works w where w.owner = p_owner and public.warmth_link__work_ok(w, p_me, p_as); if tot = 0 then return null; end if;
    select jsonb_agg(public.warmth_link__work_json(z, p_me, false) order by (z).pos, (z).born desc) into res from (select w.* from public.warmth_link_works w where w.owner = p_owner and public.warmth_link__work_ok(w, p_me, p_as) order by w.pos, w.born desc limit case when cap > 0 then cap else 6 end) z;
    return jsonb_build_object('n', tot, 'l', res);
  end if;
  if v_t in ('oshi', 'vault') then
    select jsonb_agg(z.j order by z.o, z.born desc), max(z.c) into res, tot from (
      select i.born, coalesce((i.v ->> 'ord')::numeric, 1e15) o, count(*) over () c,
        case when v_t = 'oshi' then jsonb_strip_nulls(jsonb_build_object('id', i.id, 'title', c.v -> 'title', 'cover', c.v -> 'cover', 'state', c.v -> 'state', 'k', c.v -> 'x.k', 'c', c.v -> 'x.c', 'pair', c.v -> 'x.pair', 'mem', c.v -> 'x.mem', 'work', coalesce(c.v -> 'f.work', c.v -> 'series')))
          else jsonb_build_object('id', i.id, 'v', c.v) end j
        from public.warmth_link_den_lists l cross join lateral public.warmth_link__den_open_items(l.id) i cross join lateral (select i.v - public.warmth_link__den_cut(l, 'see') v) c
       where l.owner = p_owner and l.kind = v_t and public.warmth_link__hm_den(l, p_me, p_as) and (v_t = 'oshi' or ids is null or ids @> to_jsonb(i.id::text)) and octet_length(i.v::text) < 30000
       order by case when ids is not null then (select min(q.n) from jsonb_array_elements_text(ids) with ordinality q(e, n) where q.e = i.id::text) end nulls last, 2, i.born desc limit case when v_t = 'vault' then 6 when cap > 0 then cap else 8 end) z;
    if res is null then return null; end if;
    return jsonb_build_object('n', tot, 'l', res);
  end if;
  if v_t = 'lists' then
    select jsonb_agg(public.warmth_link__den_face(z.l, 'see', 12) order by z.r, z.m desc, z.o, z.born) into res from (select l, coalesce((l.v ->> 'main')::boolean, false) m, coalesce((l.v ->> 'ord')::numeric, 1e15) o, l.born,
        coalesce((select min(q.n) from jsonb_array_elements_text(coalesce(ids, '[]'::jsonb)) with ordinality q(e, n) where q.e = l.id::text), 99) r
      from public.warmth_link_den_lists l where l.owner = p_owner and l.kind not in ('oshi', 'vault', 'goods', 'nest', 'oc', 'ocpast') and public.warmth_link__hm_den(l, p_me, p_as) and (ids is null or ids @> to_jsonb(l.id::text))
        and public.warmth_link__den_any(l.id) order by 5, 2 desc, 3, 4 limit 6) z;
    return case when res is not null then jsonb_build_object('l', res) end;
  end if;
  if v_t = 'recent' then
    select jsonb_agg((public.warmth_link__moment_json(p_me, z) - 'likes' - 'comments' - 'liked' - 'kept' - 'see' - 'see_ids' - 'men' - 'held' - 'open')
        || jsonb_build_object('text', left((z).body, 280)) || case when (z).type = 'article' then '{"text":""}'::jsonb else '{}'::jsonb end order by (z).id desc) into res
      from (select m2.* from public.warmth_link_moments m2 where m2.owner = p_owner and not m2.gone and m2.held_at is null and m2.until is null
        and case when p_as = 'other' then m2.see = 'public' and not public.warmth_link__minor(p_owner) when p_as is not null or p_me = p_owner then m2.see in ('public', 'friends') else public.warmth_link__moment_sees(p_me, m2) end
        order by m2.id desc limit case when cap > 0 then cap else 3 end) z;
    return case when res is not null then jsonb_build_object('l', res) end;
  end if;
  if v_t = 'badges' then
    if ids is not null then select jsonb_agg(e order by o) into res from jsonb_array_elements_text(ids) with ordinality q(e, o) where public.warmth_link__badge_has(p_owner, e);
    else select jsonb_agg(z.id order by z.t desc, z.id) into res from (select y.id, min(y.t) t from (select b.id, b.at t from public.warmth_link_badges b where b.owner = p_owner union all select c, now() from public.warmth_link__badge_calc(p_owner) c) y group by y.id order by 2 desc, 1 limit 6) z; end if;
    return case when res is not null then jsonb_build_object('l', res) end;
  end if;
  if v_t = 'likes' then
    if ids is not null then return jsonb_build_object('l', ids); end if;
    res := public.warmth_link__hm_card(p_owner, p_me, p_as) -> 'tags';
    return case when jsonb_array_length(coalesce(res, '[]'::jsonb)) > 0 then jsonb_build_object('l', res, 'from', 'card') end;
  end if;
  if v_t in ('chars', 'games') then return case when ids is not null then jsonb_build_object('l', ids) end; end if;
  if v_t = 'board' then
    return jsonb_build_object('l', public.warmth_link__hm_guests(p_owner, p_me, null, 4), 'n', (select count(*) from public.warmth_link_home_notes g where g.home = p_owner and (g.held_at is null or g.who = p_me)   -- 跟上面那幾則同一套條件：數字對不起來，就看得出有人被封鎖或被收起來
        and not exists (select from public.warmth_link_blocks b where (b.user_id in (p_me, p_owner) and b.blocked_id = g.who) or (b.user_id = g.who and b.blocked_id in (p_me, p_owner)))
        and (p_me in (p_owner, g.who) or not public.warmth_link__is_quiet(g.who) or public.warmth_link__is_friend(p_me, g.who))),
      'can', case when p_as is not null then p_as <> 'other' or v_d ->> 'who' = 'met' else me_ or public.warmth_link__is_friend(p_me, p_owner) or (v_d ->> 'who' = 'met' and not public.warmth_link__minor(p_owner)) end);
  end if;
  if v_t = 'pix' then res := public.warmth_link__worn_by(p_owner) -> 'pix'; return case when res is not null then jsonb_build_object('pix', res) end; end if;
  -- 其他模組的內容就是本人寫的那幾格
  return case when (v_t = 'song' and v_d ?| array['snd', 't']) or (v_t in ('notice', 'text', 'quote') and v_d ? 'x') or (v_t = 'count' and v_d ? 'd') or (v_t = 'photo' and v_d ? 'img') then '{}'::jsonb end;
end $$;

/* ---------- 看主頁 ---------- */
-- 還沒布置過的人：照這個順序，有東西的才會出現
create or replace function public.warmth_link__hm_start() returns jsonb
language sql immutable security definer set search_path = '' as $$
  select '{"lay":"mist","cover":{"k":"sky"},"mods":[{"i":"a1","t":"about","w":"f","see":"all","d":{}},{"i":"a2","t":"works","w":"f","see":"all","d":{}},{"i":"a3","t":"lists","w":"f","see":"all","d":{}},{"i":"a4","t":"oshi","w":"f","see":"all","d":{}},{"i":"a9","t":"vault","w":"f","see":"all","d":{}},{"i":"a5","t":"likes","w":"h","see":"all","d":{}},{"i":"a6","t":"badges","w":"h","see":"all","d":{}},{"i":"a8","t":"pix","w":"h","see":"all","d":{}},{"i":"a7","t":"recent","w":"f","see":"all","d":{}}]}'::jsonb
$$;
create or replace function public.warmth_link__hm_mods(p_owner uuid, p_me uuid, p_as text, p_mods jsonb, p_edit boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(case when p_edit or (p_me = p_owner and p_as is null) then z.m || jsonb_build_object('x', z.x) else (case when z.m ->> 't' in ('lists', 'vault') then z.m #- '{d,l}' else z.m end - 'see' - 'ids') || jsonb_build_object('x', z.x) end order by z.n), '[]'::jsonb)   -- 挑了哪幾份也不說：有幾份看不到就數得出來
    from (select m, n, public.warmth_link__hm_x(p_owner, p_me, p_as, m) x from jsonb_array_elements(coalesce(p_mods, '[]'::jsonb)) with ordinality q(m, n)
      where public.warmth_link__hm_sees(p_owner, p_me, p_as, m ->> 'see', m -> 'ids')) z where p_edit or z.x is not null
$$;

create or replace function public.warmth_link_home(p_user uuid default null, p_as text default null, p_draft boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w uuid := coalesce(p_user, me); g integer := public.warmth_link__hm_gate(me, w); h public.warmth_link_homes; doc jsonb; o jsonb; as_ text; shut boolean;
begin
  if g < 0 then raise exception 'LINK_NOT_FOUND: 找不到這個人的主頁'; end if;
  if g < 2 then perform public.warmth_link__hit(me, 'home', 400, interval '1 hour', '看得太快了，等一下再試'); end if;
  select * into h from public.warmth_link_homes where owner = w;
  if g = 2 and p_as is not null then as_ := case when p_as in ('other', 'friend') or p_as ~ '^[0-9a-f-]{36}$' then p_as end; end if;
  o := jsonb_build_object('who', public.warmth_link__brief(me, w) || jsonb_build_object('since', (select created_at::date from public.warmth_link_profiles where id = w)), 'set', h.pub is not null, 'mine', g = 2);
  if as_ is not null then o := jsonb_set(o, '{who,remark}', '""'); if as_ = 'other' then o := jsonb_set(o, '{who,mood}', 'null'::jsonb); end if; end if;
  shut := (g < 2 and h.held_at is not null) or not public.warmth_link__hm_sees(w, me, as_, coalesce(h.see, 'all'));
  if shut then return o || jsonb_build_object('shut', true, 'set', false); end if;
  doc := case when g = 2 and p_draft then coalesce(h.draft, h.pub, public.warmth_link__hm_start()) else coalesce(h.pub, public.warmth_link__hm_start()) end;
  o := o || jsonb_build_object('doc', (doc - 'mods') || jsonb_build_object('mods', public.warmth_link__hm_mods(w, me, as_, doc -> 'mods', g = 2 and p_draft and as_ is null)));
  if g = 2 and as_ is null then o := o || jsonb_build_object('see', coalesce(h.see, 'all'), 'rev', coalesce(h.rev, 0), 'dirty', h.draft is not null and h.draft is distinct from h.pub, 'pub_at', h.pub_at, 'held', h.held_at is not null); end if;
  return o;
end $$;

-- 朋友圈頂部、好友頁用：同一張封面
create or replace function public.warmth_link_home_brief(p_user uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w uuid := coalesce(p_user, me); h public.warmth_link_homes;
begin
  if public.warmth_link__hm_gate(me, w) < 0 then return null; end if;
  select * into h from public.warmth_link_homes where owner = w;
  if h.pub is null or (w <> me and h.held_at is not null) or not public.warmth_link__hm_sees(w, me, null, h.see) then return jsonb_build_object('set', false); end if;
  return jsonb_build_object('set', true, 'cover', h.pub -> 'cover', 'lay', h.pub -> 'lay', 'acc', h.pub -> 'acc');
end $$;

/* ---------- 布置 ---------- */
create or replace function public.warmth_link__hm_files(p_me uuid) returns void
language sql volatile security definer set search_path = '' as $$
  select public.warmth_link__media_use(p_me, 'home:' || p_me, (select public.warmth_link__pc_media(coalesce(h.draft::text, '') || ' ' || coalesce(h.pub::text, '')) from public.warmth_link_homes h where h.owner = p_me))
$$;
-- p_doc null＝丟掉草稿，回到發布過的。p_rev：我看到的是第幾次；別的裝置改過就回 newer，不蓋掉
create or replace function public.warmth_link_home_save(p_doc jsonb, p_publish boolean default false, p_rev integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); h public.warmth_link_homes; doc jsonb;
begin
  perform public.warmth_link__hit(me, 'home_save', 600, interval '1 hour', '存得太頻繁了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  insert into public.warmth_link_homes(owner) values (me) on conflict do nothing;
  select * into h from public.warmth_link_homes where owner = me for update;
  if p_rev is not null and p_rev <> h.rev then return jsonb_build_object('newer', true, 'rev', h.rev); end if;
  if p_doc is null then update public.warmth_link_homes set draft = null, rev = rev + 1, at = now() where owner = me returning * into h;
  else
    doc := public.warmth_link__hm_doc(me, p_doc);
    if p_publish then perform public.warmth_link__hit(me, 'home_pub', 60, interval '1 hour', '發布得太頻繁了，等一下再試'); end if;
    update public.warmth_link_homes set draft = case when p_publish then null else doc end, pub = case when p_publish then doc else pub end, pub_at = case when p_publish then now() else pub_at end, rev = rev + 1, at = now() where owner = me returning * into h;
  end if;
  perform public.warmth_link__hm_files(me);
  perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('rev', h.rev, 'dirty', h.draft is not null, 'set', h.pub is not null);
end $$;
create or replace function public.warmth_link_home_see(p_see text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  if coalesce(p_see, '') not in ('all', 'friends', 'me') then raise exception 'LINK_BAD: 沒有這個選項'; end if;
  insert into public.warmth_link_homes(owner, see) values (me, p_see) on conflict (owner) do update set see = excluded.see;
  return jsonb_build_object('see', p_see);
end $$;
-- 只換封面（朋友圈頂部也是這一張）：馬上生效，草稿裡的也一起換
create or replace function public.warmth_link_home_cover(p_cover jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c jsonb := public.warmth_link__hm_cover(p_cover);
begin
  perform public.warmth_link__hit(me, 'home_save', 600, interval '1 hour', '存得太頻繁了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  insert into public.warmth_link_homes(owner) values (me) on conflict do nothing;
  update public.warmth_link_homes set pub = coalesce(pub, public.warmth_link__hm_start()) || jsonb_build_object('cover', c), draft = case when draft is not null then draft || jsonb_build_object('cover', c) end, pub_at = now(), rev = rev + 1, at = now() where owner = me;
  perform public.warmth_link__hm_files(me); perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('cover', c);
end $$;

/* ---------- 作品牆 ---------- */
create or replace function public.warmth_link_works(p_user uuid default null, p_skip integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w uuid := coalesce(p_user, me); s integer := greatest(coalesce(p_skip, 0), 0);
begin
  if public.warmth_link__hm_gate(me, w) < 0 then raise exception 'LINK_NOT_FOUND: 找不到這個人'; end if;
  return jsonb_build_object('n', (select count(*) from public.warmth_link_works x where x.owner = w and public.warmth_link__work_ok(x, me)),
    'l', (select coalesce(jsonb_agg(public.warmth_link__work_json(z, me, false) order by (z).pos, (z).born desc), '[]'::jsonb) from (select x.* from public.warmth_link_works x where x.owner = w and public.warmth_link__work_ok(x, me) order by x.pos, x.born desc offset s limit 40) z));
end $$;
create or replace function public.warmth_link_work(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w public.warmth_link_works;
begin
  select * into w from public.warmth_link_works where id = p_id;
  if w.id is null or public.warmth_link__hm_gate(me, w.owner) < 0 or not public.warmth_link__work_ok(w, me) then return jsonb_build_object('gone', true); end if;
  return public.warmth_link__work_json(w, me, true) || jsonb_build_object('owner', public.warmth_link__brief(me, w.owner), 'mine', w.owner = me);
end $$;
create or replace function public.warmth_link_work_save(p_id uuid, p_work jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w public.warmth_link_works; v_title text := public.warmth_link__line(p_work ->> 'title', 60); v_link text := btrim(coalesce(p_work ->> 'link', '')); ids uuid[]; v_body text; g jsonb; v_tags text[];
begin
  if p_id is null or jsonb_typeof(p_work) is distinct from 'object' then raise exception 'LINK_BAD: 作品的格式不對'; end if;
  if v_title = '' then raise exception 'LINK_BAD: 先寫作品名稱'; end if;
  if v_link <> '' and (char_length(v_link) > 400 or v_link !~ '^https://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{2,5})?([/?#][^[:space:]<>"''\\`]*)?$') then raise exception 'LINK_BAD: 連結要用 https:// 開頭的完整網址'; end if;
  if coalesce(p_work ->> 'own', 'orig') not in ('orig', 'fan', 'with') then raise exception 'LINK_BAD: 選一種創作聲明'; end if;
  perform public.warmth_link__hit(me, 'work', 80, interval '1 hour', '存得太頻繁了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into w from public.warmth_link_works where id = p_id;
  if w.id is not null and w.owner <> me then raise exception 'LINK_NOT_FOUND: 找不到這件作品'; end if;
  if w.id is null and (select count(*) from public.warmth_link_works where owner = me) >= 200 then raise exception 'LINK_LIMIT: 作品最多 200 件'; end if;
  v_body := btrim(regexp_replace(regexp_replace(replace(coalesce(p_work ->> 'body', ''), E'\r', ''), '[\u0001-\u0009\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]+', ' ', 'g'), E'\n{4,}', E'\n\n\n', 'g'));
  if char_length(v_body) > 2000 then raise exception 'LINK_TOO_BIG: 說明最多 2000 字'; end if;
  perform public.warmth_link__safe(v_title || ' ' || v_body);
  select coalesce(array_agg(distinct x), '{}') into v_tags from (select public.warmth_link__line(e, 16) x from jsonb_array_elements_text(case when jsonb_typeof(p_work -> 'tags') = 'array' then p_work -> 'tags' else '[]' end) e limit 8) z where x <> '';
  g := public.warmth_link__pc_shape(case when jsonb_typeof(p_work -> 'prog') = 'object' then p_work -> 'prog' else '{}'::jsonb end, '{"n":[0,99999],"of":[0,99999],"u":"t6","s":{"in":["going","done","rest"]}}', false);
  -- 圖照放的順序；只收自己的
  select coalesce(array_agg(x order by o), '{}') into ids from (select e::uuid x, o from jsonb_array_elements_text(case when jsonb_typeof(p_work -> 'media') = 'array' then p_work -> 'media' else '[]' end) with ordinality q(e, o) where e ~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' limit 9) z
    where exists (select from public.warmth_link_media f where f.id = z.x and f.owner = me and f.have = f.parts and f.mime like 'image/%');
  insert into public.warmth_link_works(id, owner, kind, title, body, link, media, prog, tags, own, src, see, pos) values (p_id, me, case when p_work ->> 'kind' in ('art', 'oc', 'novel', 'project', 'photo', 'music', 'craft') then p_work ->> 'kind' else 'other' end, v_title, v_body, v_link, ids, g, v_tags, coalesce(p_work ->> 'own', 'orig'),
      public.warmth_link__pc_shape(case when jsonb_typeof(p_work -> 'src') = 'object' then p_work -> 'src' else '{}'::jsonb end, '{"k":{"in":["oc","article","lumina"]},"id":"t40"}', false),
      case when p_work ->> 'see' in ('friends', 'me') then p_work ->> 'see' else 'all' end, coalesce((select min(pos) - 1 from public.warmth_link_works where owner = me), 0))
    on conflict (id) do update set kind = excluded.kind, title = excluded.title, body = excluded.body, link = excluded.link, media = excluded.media, prog = excluded.prog, tags = excluded.tags, own = excluded.own, src = excluded.src, see = excluded.see, at = now() returning * into w;
  perform public.warmth_link__media_use(me, 'work:' || p_id, ids);
  return public.warmth_link__work_json(w, me, true) || jsonb_build_object('mine', true);
end $$;
create or replace function public.warmth_link_work_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  delete from public.warmth_link_works where id = p_id and owner = me; get diagnostics n = row_count;
  if n > 0 then perform public.warmth_link__media_use(me, 'work:' || p_id, '{}'); end if;
  return jsonb_build_object('gone', n);
end $$;
create or replace function public.warmth_link_work_sort(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__hit(me, 'work_sort', 120, interval '1 hour', '排得太頻繁了，等一下再試');   -- 兩百件一起換位置，每次都重寫幾百 KB
  -- 畫面只送看得到的那一頁：送來的照順序排前面，其他的照原本的順序接在後面。位置沒變的不寫
  update public.warmth_link_works w set pos = z.n from (select x.id, row_number() over (order by array_position(p_ids[1:200], x.id), x.pos, x.born desc) n from public.warmth_link_works x where x.owner = me) z where w.id = z.id and w.pos is distinct from z.n;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.warmth_link_work_like(p_id uuid, p_on boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w public.warmth_link_works;
begin
  select * into w from public.warmth_link_works where id = p_id;
  if w.id is null or public.warmth_link__hm_gate(me, w.owner) < 0 or not public.warmth_link__work_ok(w, me) then raise exception 'LINK_NOT_FOUND: 這件作品已經看不到了'; end if;
  if w.owner = me then raise exception 'LINK_BAD: 自己的作品不用按喜歡'; end if;
  perform public.warmth_link__hit(me, 'work_like', 200, interval '1 hour', '按得太快了，等一下再試');
  if p_on then insert into public.warmth_link_work_likes(work, pid) values (p_id, me) on conflict do nothing; else delete from public.warmth_link_work_likes where work = p_id and pid = me; end if;
  return jsonb_build_object('liked', p_on, 'likes', (select count(*) from public.warmth_link_work_likes where work = p_id));
end $$;

/* ---------- 留言板 ---------- */
-- 看得到留言板嗎：主頁開著、有放這個模組、模組的可見範圍包含我。rule：發布過的那一塊
create or replace function public.warmth_link__hm_board(p_home uuid, p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare h public.warmth_link_homes; m jsonb;
begin
  if public.warmth_link__hm_gate(p_me, p_home) < 0 then return null; end if;
  select * into h from public.warmth_link_homes where owner = p_home;
  if h.pub is null or (h.held_at is not null and p_me <> p_home) or not public.warmth_link__hm_sees(p_home, p_me, null, h.see) then return null; end if;
  select x into m from jsonb_array_elements(h.pub -> 'mods') x where x ->> 't' = 'board' and public.warmth_link__hm_sees(p_home, p_me, null, x ->> 'see', x -> 'ids') limit 1;
  return m;
end $$;
create or replace function public.warmth_link_wall(p_user uuid, p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m jsonb := public.warmth_link__hm_board(p_user, me); l jsonb;
begin
  if m is null then return jsonb_build_object('shut', true, 'l', '[]'::jsonb); end if;
  l := public.warmth_link__hm_guests(p_user, me, p_before, 30);
  return jsonb_build_object('l', l, 'more', jsonb_array_length(l) = 30, 'mine', p_user = me, 'can', p_user = me or public.warmth_link__is_friend(me, p_user) or (m #>> '{d,who}' = 'met' and not public.warmth_link__minor(p_user)));
end $$;
create or replace function public.warmth_link_wall_say(p_user uuid, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m jsonb := public.warmth_link__hm_board(p_user, me); s text := btrim(regexp_replace(coalesce(p_text, ''), '[\u0001-\u0009\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]+', ' ', 'g')); g public.warmth_link_home_notes;
begin
  if m is null then raise exception 'LINK_NOT_FOUND: 留言板已關閉'; end if;
  if p_user <> me and not public.warmth_link__is_friend(me, p_user) and (m #>> '{d,who}' is distinct from 'met' or public.warmth_link__minor(p_user)) then raise exception 'LINK_FORBIDDEN: 僅好友可以留言'; end if;
  if s = '' then raise exception 'LINK_BAD: 先寫一句話'; end if;
  if char_length(s) > 200 then raise exception 'LINK_TOO_BIG: 留言最多 200 字'; end if;
  if p_user <> me and s ~* '(https?://|www\.)' and not public.warmth_link__is_friend(me, p_user) then raise exception 'LINK_SAFETY: 還不是好友，不能傳連結'; end if;
  if to_regprocedure('public.warmth_link__held(uuid,text)') is not null then
    declare t timestamptz; begin execute 'select public.warmth_link__held($1, ''mute'')' into t using me; if t is not null then raise exception 'LINK_HELD: 暫停發言中，暫時不能留言'; end if; end;
  end if;
  perform public.warmth_link__safe(s);
  perform public.warmth_link__hit(me, 'guest', 30, interval '1 hour', '留言太快了，等一下再試');
  perform public.warmth_link__hit(me, 'guest:' || p_user, 10, interval '1 day', '今天在這裡留了很多話，明天再來');
  insert into public.warmth_link_home_notes(home, who, body) values (p_user, me, s) returning * into g;
  delete from public.warmth_link_home_notes where home = p_user and id in (select id from public.warmth_link_home_notes where home = p_user order by id desc offset 2000);
  if p_user <> me then
    perform public.warmth_link__wake(array[p_user], 'home');
    perform public.warmth_link__push(array[p_user], 'moment', public.warmth_link__name(me), '在你的主頁留言', '/link/social/home', 'guest:' || p_user, interval '20 seconds');
  end if;
  return public.warmth_link__hm_guest(g, me);
end $$;
-- 留言的人收回自己的；主人可以刪任何一則，也可以回一句（p_back）
create or replace function public.warmth_link_wall_drop(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  delete from public.warmth_link_home_notes where id = p_id and me in (who, home); get diagnostics n = row_count;
  return jsonb_build_object('gone', n);
end $$;
create or replace function public.warmth_link_wall_back(p_id bigint, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s text := public.warmth_link__line(p_text, 200); g public.warmth_link_home_notes;
begin
  perform public.warmth_link__safe(s); perform public.warmth_link__hit(me, 'guest', 30, interval '1 hour', '留言太快了，等一下再試');
  update public.warmth_link_home_notes set back = s where id = p_id and home = me and held_at is null and not public.warmth_link__is_blocked(me, who) returning * into g;   -- 清單上看不到的，也不能從這裡問出是誰
  if g.id is null then raise exception 'LINK_NOT_FOUND: 這則留言已經不在了'; end if;
  return public.warmth_link__hm_guest(g, me);
end $$;

/* ---------- 檢舉（report_send 會來問） ---------- */
-- 檢舉的內容會跟著檢舉人的資料匯出，所以只放他自己看得到的那幾塊；整頁都看不到的不能檢舉。
-- 只留寫的字，每一塊分到一樣長：最多存 1200 字，不然塞滿自訂樣式、或前面放一大段沒事的字，後台就看不到難聽的那一句
create or replace function public.warmth_link__reported_home(p_me uuid, p_ref text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('owner', h.owner, 'text', public.warmth_link__pc_words((select jsonb_agg(jsonb_build_array(m -> 'n', (m -> 'd') - 'who') order by n)
      from jsonb_array_elements(h.pub -> 'mods') with ordinality q(m, n) where public.warmth_link__hm_sees(h.owner, p_me, null, m ->> 'see', m -> 'ids')), 1150))
    from public.warmth_link_homes h where h.owner::text = p_ref and h.pub is not null and h.held_at is null and public.warmth_link__hm_gate(p_me, h.owner) >= 0 and public.warmth_link__hm_sees(h.owner, p_me, null, h.see)
$$;
create or replace function public.warmth_link__hush_home(p_ref text) returns void
language sql volatile security definer set search_path = '' as $$ update public.warmth_link_homes set held_at = now() where owner::text = p_ref and held_at is null $$;
create or replace function public.warmth_link__reported_work(p_me uuid, p_ref text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('owner', w.owner, 'text', concat_ws(E'\n', w.title, nullif(w.link, ''), nullif(array_to_string(w.tags, ' '), ''), w.body)) from public.warmth_link_works w where w.id::text = p_ref and public.warmth_link__hm_gate(p_me, w.owner) >= 0 and public.warmth_link__work_ok(w, p_me)
$$;
create or replace function public.warmth_link__hush_work(p_ref text) returns void
language sql volatile security definer set search_path = '' as $$ update public.warmth_link_works set held_at = now() where id::text = p_ref and held_at is null $$;
create or replace function public.warmth_link__reported_guest(p_me uuid, p_ref text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('owner', g.who, 'text', g.body) from public.warmth_link_home_notes g where g.id::text = p_ref and g.who <> p_me and g.held_at is null and public.warmth_link__hm_board(g.home, p_me) is not null and not public.warmth_link__is_blocked(p_me, g.who) and not public.warmth_link__is_blocked(g.home, g.who)
$$;
create or replace function public.warmth_link__hush_guest(p_ref text) returns void
language sql volatile security definer set search_path = '' as $$ update public.warmth_link_home_notes set held_at = now() where id::text = p_ref and held_at is null $$;

/* ---------- 匯出 ---------- */
create or replace function public.warmth_link__export_home(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('home', (select jsonb_build_object('published', h.pub, 'draft', h.draft, 'see', h.see, 'at', h.pub_at) from public.warmth_link_homes h where h.owner = p_me),
    'works', (select coalesce(jsonb_agg(jsonb_build_object('title', w.title, 'kind', w.kind, 'body', w.body, 'link', w.link, 'media', to_jsonb(w.media), 'progress', w.prog, 'tags', to_jsonb(w.tags), 'own', w.own, 'see', w.see, 'born', w.born, 'likes', (select count(*) from public.warmth_link_work_likes k where k.work = w.id)) order by w.pos), '[]'::jsonb) from public.warmth_link_works w where w.owner = p_me),
    'badges', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'at', b.at) order by b.at), '[]'::jsonb) from public.warmth_link_badges b where b.owner = p_me),
    'guests', (select coalesce(jsonb_agg(jsonb_build_object('from', case when public.warmth_link__is_blocked(p_me, g.who) then '' else public.warmth_link__name(g.who) end, 'text', g.body, 'back', g.back, 'at', g.at) order by g.id), '[]'::jsonb) from public.warmth_link_home_notes g where g.home = p_me),
    'left', (select coalesce(jsonb_agg(jsonb_build_object('at_home_of', case when public.warmth_link__hm_gate(p_me, g.home) >= 0 then public.warmth_link__name(g.home) else '' end, 'text', g.body, 'at', g.at) order by g.id), '[]'::jsonb) from public.warmth_link_home_notes g where g.who = p_me))
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_homes', 'warmth_link_works', 'warmth_link_work_likes', 'warmth_link_home_notes', 'warmth_link_badges'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__badge_calc', 'warmth_link__badge_has', 'warmth_link_badges', 'warmth_link__hm_gate', 'warmth_link__hm_sees', 'warmth_link__hm_den',
    'warmth_link__hm_mod', 'warmth_link__hm_cover', 'warmth_link__hm_doc', 'warmth_link__work_ok', 'warmth_link__work_json', 'warmth_link__hm_card',
    'warmth_link__hm_guest', 'warmth_link__hm_guests', 'warmth_link__hm_x', 'warmth_link__hm_start', 'warmth_link__hm_mods', 'warmth_link_home',
    'warmth_link_home_brief', 'warmth_link__hm_files', 'warmth_link_home_save', 'warmth_link_home_see', 'warmth_link_home_cover', 'warmth_link_works',
    'warmth_link_work', 'warmth_link_work_save', 'warmth_link_work_drop', 'warmth_link_work_sort', 'warmth_link_work_like', 'warmth_link__hm_board',
    'warmth_link_wall', 'warmth_link_wall_say', 'warmth_link_wall_drop', 'warmth_link_wall_back', 'warmth_link__reported_home', 'warmth_link__hush_home',
    'warmth_link__reported_work', 'warmth_link__hush_work', 'warmth_link__reported_guest', 'warmth_link__hush_guest', 'warmth_link__export_home']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

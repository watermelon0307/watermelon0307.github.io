-- 朋友圈的往來：投票、問答動態、匿名箱、共同動態、年度回顧。
-- 需要 20270408_warmth_link_moments（種類用 __mtype_<種類>／__mview_<種類> 接上去；moments.co 與 __joint_sees 是共同動態的）。可以重複執行。
--
-- 匿名（匿名箱、問答動態的匿名提問）一定要成立的事：
--   · 收的人拿到的每一份資料都沒有投稿人的編號，也沒有「這是匿名投稿的誰」的任何線索：
--     只給日期不給時間；同一天的順序是亂數（編號是隨機的）；投出後隔 5～45 分鐘才出現，通知也是那時候才到；
--     投的當下不送即時通知，不寫互動消息；被一般封鎖、解除好友、註銷帳號之後，那封信照樣留著（不然少掉哪一封就猜得到是誰）。
--   · 「封鎖這位投稿者」一封一筆：對同一個人的兩封各按一次，不會告訴他「已經封鎖過」，也不會讓別封跟著消失。
--   · 投稿人是誰只留在 warmth_link_asks.sender，網頁讀不到；檢舉處理用 __ask_who（只有伺服器）。投稿前會告訴投的人。
-- 匿名投票：結果滿 3 票才顯示分布；誰投了什麼永遠不送出去。
-- 共同動態：每位作者的可見範圍都要通過才看得到（最嚴的那個）；任何人都能退出，退出就把他的內容真的刪掉。
-- 年度回顧：只存本人勾選的，只有本人讀得到；要給別人看是另外發一則動態。
begin;
set local lock_timeout = '5s';

/* ---------- 資料 ---------- */
create table if not exists public.warmth_link_moment_votes (
  moment bigint not null references public.warmth_link_moments(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  picks integer[] not null check (cardinality(picks) between 1 and 10),
  at timestamptz not null default now(),
  primary key (moment, pid)
);
create index if not exists warmth_link_moment_votes_pid on public.warmth_link_moment_votes (pid);

create table if not exists public.warmth_link_boxes (
  pid uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  live boolean not null default false,
  who text not null default 'friends' check (who in ('friends', 'fof', 'link')),   -- 好友｜好友的好友｜知道連結的人
  title text not null default '' check (char_length(title) <= 40),
  sift boolean not null default true,                                              -- 不友善的先放到「已過濾」
  words text[] not null default '{}' check (cardinality(words) <= 30),             -- 自己加的過濾字
  code text not null unique,
  at timestamptz not null default now()
);

create table if not exists public.warmth_link_asks (
  id uuid primary key default gen_random_uuid(),   -- 隨機的：順序看不出先後
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,        -- 被問的人
  moment bigint references public.warmth_link_moments(id) on delete cascade,               -- 問答動態；空的＝匿名箱
  sender uuid references public.warmth_link_profiles(id) on delete set null,               -- 註銷之後信還在，只是查不到人
  anon boolean not null default true,
  body text not null check (char_length(body) between 1 and 300),
  at timestamptz not null default now(),
  show_at timestamptz not null default now(),      -- 到這個時間收的人才看得到
  cut boolean not null default false,              -- 被過濾的
  read_at timestamptz,
  answer text check (char_length(answer) <= 1000),
  open boolean not null default false,             -- 回答是公開的，或只給提問的人
  answered_at timestamptz,
  post bigint references public.warmth_link_moments(id) on delete set null,                -- 公開回答成的那一則
  told boolean not null default true,              -- 提問的人看過回答了沒
  gone boolean not null default false,
  ckey uuid,
  unique (sender, ckey)
);
create index if not exists warmth_link_asks_owner on public.warmth_link_asks (owner, show_at desc) where moment is null;
create index if not exists warmth_link_asks_moment on public.warmth_link_asks (moment) where moment is not null;
create index if not exists warmth_link_asks_sender on public.warmth_link_asks (sender, at desc);
create index if not exists warmth_link_asks_post on public.warmth_link_asks (post) where post is not null;

create table if not exists public.warmth_link_ask_blocks (
  ask uuid primary key,                            -- 哪一封信按的；一封一筆
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  sender uuid references public.warmth_link_profiles(id) on delete set null,
  line text not null default '',                   -- 那封信的開頭，讓本人認得是哪一個
  at timestamptz not null default now()
);
create index if not exists warmth_link_ask_blocks_owner on public.warmth_link_ask_blocks (owner, sender);
create index if not exists warmth_link_ask_blocks_sender on public.warmth_link_ask_blocks (sender);

create table if not exists public.warmth_link_joints (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000),
  rev integer not null default 1,                  -- 發起人改了內容就加一：大家要重新同意
  moment bigint unique references public.warmth_link_moments(id) on delete cascade,
  at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists warmth_link_joints_owner on public.warmth_link_joints (owner, at desc);
create table if not exists public.warmth_link_joint_people (
  joint uuid not null references public.warmth_link_joints(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  state text not null default 'asked' check (state in ('asked', 'in', 'no', 'out')),   -- 等他回｜同意｜不參加｜退出
  body text not null default '' check (char_length(body) <= 200),
  media uuid[] not null default '{}' check (cardinality(media) <= 4),
  see text not null default 'friends' check (see in ('public', 'friends', 'tags', 'picked', 'except')),
  see_ids uuid[] not null default '{}' check (cardinality(see_ids) <= 500),
  rev integer not null default 0,                  -- 同意的是哪一版
  at timestamptz not null default now(),
  primary key (joint, pid)
);
create index if not exists warmth_link_joint_people_pid on public.warmth_link_joint_people (pid, state);

create table if not exists public.warmth_link_yearbooks (
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  year integer not null check (year between 2000 and 2200),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 120000),
  media uuid[] not null default '{}' check (cardinality(media) <= 80),
  at timestamptz not null default now(),
  primary key (pid, year)
);

/* ---------- 投票 ---------- */
-- 有人投過之後，題目、選項、記名方式都不能改（改了等於改別人的票）
create or replace function public.warmth_link__mtype_poll(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := p -> 'data'; old public.warmth_link_moments; opts jsonb; n integer; e timestamptz;
begin
  if btrim(coalesce(p ->> 'text', '')) = '' then raise exception 'LINK_BAD: 請輸入題目'; end if;
  if char_length(p ->> 'text') > 200 then raise exception 'LINK_TOO_BIG: 題目最多 200 字'; end if;
  if cardinality(p_media) > 0 then raise exception 'LINK_BAD: 投票不支援檔案'; end if;
  if p ->> 'id' is not null then
    select * into old from public.warmth_link_moments where id = (p ->> 'id')::bigint;
    if exists (select from public.warmth_link_moment_votes where moment = old.id) then
      if p ->> 'text' <> old.body then raise exception 'LINK_BAD: 已有人投票，無法修改'; end if;
      return old.data;
    end if;
  end if;
  select jsonb_agg(z.t order by z.i), count(*) into opts, n from (
    select t, min(i) as i from (select public.warmth_link__line(x, 40) as t, i from jsonb_array_elements_text(case when jsonb_typeof(d -> 'opts') = 'array' then d -> 'opts' else '[]'::jsonb end) with ordinality q(x, i)) y where t <> '' group by t) z;
  if n not between 2 and 10 then raise exception 'LINK_BAD: 請填 2～10 個不同的選項'; end if;
  begin e := (d ->> 'ends')::timestamptz; exception when others then raise exception 'LINK_BAD: 截止時間不正確'; end;
  if e is not null and p ->> 'id' is null and e < now() + interval '4 minutes' then raise exception 'LINK_BAD: 截止時間至少 5 分鐘後'; end if;
  if e > now() + interval '366 days' then raise exception 'LINK_BAD: 截止時間最長一年'; end if;
  return jsonb_strip_nulls(jsonb_build_object('opts', opts, 'multi', coalesce(d ->> 'multi' = 'true', false), 'anon', coalesce(d ->> 'anon' = 'true', false), 'ends', e));
end $$;

-- 每個人看到的不一樣：沒投、也還沒截止，只知道幾個人投了。匿名的滿 3 票才有分布，而且永遠沒有名單
create or replace function public.warmth_link__mview_poll(p_me uuid, m public.warmth_link_moments) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare total integer; mine integer[]; hide boolean := coalesce((m.data ->> 'anon')::boolean, false); shut boolean := coalesce((m.data ->> 'ends')::timestamptz <= now(), false); own boolean := m.owner = p_me; k integer := jsonb_array_length(m.data -> 'opts'); sum jsonb; who jsonb; o jsonb;
begin
  select count(*) into total from public.warmth_link_moment_votes where moment = m.id;
  select picks into mine from public.warmth_link_moment_votes where moment = m.id and pid = p_me;
  o := jsonb_build_object('n', total, 'mine', to_jsonb(coalesce(mine, '{}'::integer[])), 'shut', shut, 'few', hide and total < 3);
  if not (own or mine is not null or shut) or (hide and total < 3) then return o; end if;
  select jsonb_agg((select count(*) from public.warmth_link_moment_votes v where v.moment = m.id and i = any (v.picks)) order by i) into sum from generate_series(0, k - 1) i;
  o := o || jsonb_build_object('sum', sum);
  if hide then return o; end if;
  -- 記名：名單只列看得到的人（作者的好友，而且也是我的好友），跟讚一樣；數字是全部的票
  select jsonb_agg((select coalesce(jsonb_agg(z.pid), '[]'::jsonb) from (select v.pid from public.warmth_link_moment_votes v where v.moment = m.id and i = any (v.picks)
      and (v.pid in (p_me, m.owner) or (public.warmth_link__is_friend(m.owner, v.pid) and (own or public.warmth_link__is_friend(p_me, v.pid)))) order by v.at limit 60) z) order by i) into who from generate_series(0, k - 1) i;
  return o || jsonb_build_object('who', who, 'pids', (select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from jsonb_array_elements(who) w, jsonb_array_elements(w) x));
end $$;

-- 投票、改票；空的＝收回。匿名的不通知作者「有變」，免得對著時間猜
create or replace function public.warmth_link_vote(p_id bigint, p_picks integer[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments; x integer[];
begin
  m := public.warmth_link__moment_get(me, p_id, true);
  if m.type <> 'poll' then raise exception 'LINK_BAD: 這不是投票'; end if;
  perform 1 from public.warmth_link_moments where id = p_id for share;   -- 跟「提早截止」排隊
  select * into m from public.warmth_link_moments where id = p_id;
  if (m.data ->> 'ends')::timestamptz <= now() then raise exception 'LINK_BAD: 投票已截止'; end if;
  perform public.warmth_link__hit(me, 'moment_vote', 120, interval '1 hour', '操作太頻繁，請稍後再試');
  select coalesce(array_agg(distinct p order by p), '{}') into x from unnest(p_picks[1:20]) p where p between 0 and jsonb_array_length(m.data -> 'opts') - 1;
  if cardinality(x) > 1 and m.data ->> 'multi' <> 'true' then raise exception 'LINK_BAD: 這題只能選一個'; end if;
  if cardinality(x) = 0 then delete from public.warmth_link_moment_votes where moment = p_id and pid = me;
  else insert into public.warmth_link_moment_votes(moment, pid, picks) values (p_id, me, x) on conflict (moment, pid) do update set picks = excluded.picks; end if;
  perform public.warmth_link__wake(case when m.data ->> 'anon' = 'true' then array[me] else array[m.owner, me] end, 'moment');
  return public.warmth_link__moment_json(me, m, true);
end $$;
create or replace function public.warmth_link_vote_end(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments;
begin
  update public.warmth_link_moments set data = data || jsonb_build_object('ends', now()) where id = p_id and owner = me and type = 'poll' and not gone and coalesce((data ->> 'ends')::timestamptz > now(), true) returning * into m;
  if m.id is null then raise exception 'LINK_NOT_FOUND: 投票已截止或已刪除'; end if;
  perform public.warmth_link__wake(public.warmth_link__moment_crowd(m), 'moment');
  return public.warmth_link__moment_json(me, m, true);
end $$;

/* ---------- 匿名用的檢查 ---------- */
-- 匿名的內容不能放連結、電話、帳號：這些最常拿來騷擾和詐騙
create or replace function public.warmth_link__ask_clean(p text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare t text := public.warmth_link__moment_text(p, 300, '最多 300 字'); s text;
begin
  if t = '' then raise exception 'LINK_BAD: 請輸入內容'; end if;
  perform public.warmth_link__safe(t);
  s := lower(translate(t, '０１２３４５６７８９．：／＠', '0123456789.:/@'));
  if s ~ '(https?:|www\.|://|[a-z0-9-]+\.(com|net|org|tw|cn|hk|io|me|gg|cc|jp|kr|link|xyz|app|shop|top|vip|info|co|ly|site|online)(?![a-z0-9_])|@[a-z0-9_.]{3,}|(line|wechat|telegram|discord|whatsapp|ig|qq|微信|加賴|飛機)\s*(id|號)?\s*[:=])' or regexp_replace(s, '[\s().+_-]', '', 'g') ~ '[0-9]{8,}' then
    raise exception 'LINK_BAD: 匿名訊息不能放連結、電話或帳號'; end if;
  return t;
end $$;
create or replace function public.warmth_link__rude(p text) returns boolean
language sql immutable set search_path = '' as $$
  select regexp_replace(lower(p), '[\s.*_、，-]', '', 'g') ~ '(去死|死一死|怎麼不死|怎么不死|去自殺|去自杀|白痴|白癡|智障|腦殘|脑残|弱智|低能|賤人|贱人|賤貨|贱货|婊子|妓女|破麻|母豬|母猪|死肥|醜八怪|丑八怪|操你|幹你|干你|肏|他媽|他妈|你媽死|你妈死|雞巴|鸡巴|約炮|约炮|做愛|做爱|裸照|奶子|騷貨|骚货|強姦|强奸|fuck|bitch|slut|whore|cunt|kys|killyourself)'
$$;
-- 停權：半年內被檢舉滿 3 則（看過覺得沒問題的不算），從最後一次起停 30 天。回到什麼時候，沒有就是空的
create or replace function public.warmth_link__ask_ban(p_me uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when count(distinct a.id) >= 3 and max(r.at) + interval '30 days' > now() then max(r.at) + interval '30 days' end
    from public.warmth_link_asks a join public.warmth_link_reports r on r.kind = 'ask' and r.ref = a.id::text and r.state <> 'kept' and r.at > now() - interval '180 days' where a.sender = p_me
$$;
-- 檢舉處理時查是誰（只有伺服器叫得到）
create or replace function public.warmth_link__ask_who(p_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select sender from public.warmth_link_asks where id = p_id $$;
-- 收的人看到的日期。只有日期
create or replace function public.warmth_link__ask_day(p timestamptz) returns text
language sql immutable set search_path = '' as $$ select to_char(p at time zone 'Asia/Taipei', 'YYYY-MM-DD') $$;

/* ---------- 匿名箱 ---------- */
create or replace function public.warmth_link__box_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare s text;
begin
  loop s := left(public.warmth_link__code() || public.warmth_link__code(), 12); exit when not exists (select from public.warmth_link_boxes where code = s); end loop;
  return s;
end $$;
-- 這個人現在能不能投：好友一定可以；好友的好友、知道連結的人看設定。受保護帳號（不管是收的還是投的）只限好友
create or replace function public.warmth_link__box_lets(p_me uuid, b public.warmth_link_boxes, p_code text default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(b.live, false) and b.pid <> p_me and not public.warmth_link__is_blocked(p_me, b.pid) and (public.warmth_link__is_friend(p_me, b.pid)
    or (not public.warmth_link__minor(b.pid) and not public.warmth_link__minor(p_me) and not public.warmth_link__is_quiet(b.pid) and (
      (b.who = 'link' and coalesce(b.code = p_code, false)) or (b.who = 'fof' and exists (select from public.warmth_link_friends x join public.warmth_link_friends y on y.user_id = x.friend_id and y.friend_id = b.pid where x.user_id = p_me)))))
$$;

-- 我的匿名箱：看設定，或改（p 只放要改的；renew:true 換一個連結，舊的失效）
create or replace function public.warmth_link_box(p jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); kid boolean := public.warmth_link__minor(me); b public.warmth_link_boxes; w text[]; t text;
begin
  if p is not null then
    if jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 設定的格式不對'; end if;
    perform public.warmth_link__hit(me, 'box_set', 60, interval '1 hour', '改得太頻繁，請稍後再試');
    insert into public.warmth_link_boxes(pid, code) values (me, public.warmth_link__box_code()) on conflict (pid) do nothing;
    if p ->> 'who' is not null and p ->> 'who' not in ('friends', 'fof', 'link') then raise exception 'LINK_BAD: 請選擇誰可以投'; end if;
    if kid and p ->> 'who' in ('fof', 'link') then raise exception 'LINK_PROTECTED: 受保護帳號僅開放好友投稿'; end if;
    t := public.warmth_link__line(p ->> 'title', 40); perform public.warmth_link__safe(t);
    if jsonb_typeof(p -> 'words') = 'array' then select coalesce(array_agg(x order by i), '{}') into w from (select public.warmth_link__line(v, 12) as x, min(i) as i from jsonb_array_elements_text(p -> 'words') with ordinality q(v, i) group by 1 order by 2 limit 30) z where x <> ''; end if;
    update public.warmth_link_boxes set live = case when jsonb_typeof(p -> 'live') = 'boolean' then (p ->> 'live')::boolean else live end, who = coalesce(p ->> 'who', who), title = case when p ? 'title' then t else title end,
      sift = case when jsonb_typeof(p -> 'sift') = 'boolean' then (p ->> 'sift')::boolean else sift end, words = coalesce(w, words), code = case when p ->> 'renew' = 'true' then public.warmth_link__box_code() else code end where pid = me;
  end if;
  select * into b from public.warmth_link_boxes where pid = me;
  return jsonb_build_object('live', coalesce(b.live, false), 'who', case when kid then 'friends' else coalesce(b.who, 'friends') end, 'title', coalesce(b.title, ''), 'sift', coalesce(b.sift, true), 'words', to_jsonb(coalesce(b.words, '{}'::text[])), 'code', b.code, 'protected', kid,
    'blocked', (select count(*) from public.warmth_link_ask_blocks where owner = me));
end $$;

-- 別人的匿名箱：投之前看到的。p_code＝從連結進來
create or replace function public.warmth_link_box_of(p_user uuid default null, p_code text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_link_boxes; who public.warmth_link_profiles; ok boolean;
begin
  if p_code is not null then
    perform public.warmth_link__hit(me, 'find', 40, interval '10 minutes', '查得太頻繁了');
    select * into b from public.warmth_link_boxes where code = upper(btrim(p_code));
    if b.pid is null or not b.live or (b.pid <> me and not public.warmth_link__box_lets(me, b, b.code)) then raise exception 'LINK_NOT_FOUND: 這個匿名箱已關閉'; end if;
  else
    if p_user is null or public.warmth_link__is_blocked(me, p_user) or not public.warmth_link__met(me, p_user) then raise exception 'LINK_NOT_FOUND: 找不到這個人'; end if;
    select * into b from public.warmth_link_boxes where pid = p_user;
  end if;
  select * into who from public.warmth_link_profiles where id = coalesce(b.pid, p_user);
  ok := public.warmth_link__box_lets(me, b, upper(btrim(p_code)));
  return jsonb_build_object('user', jsonb_build_object('id', who.id, 'nickname', who.nickname, 'avatar', who.avatar, 'remark', coalesce((select remark from public.warmth_link_friends where user_id = me and friend_id = who.id), '')),
    'live', coalesce(ok, false), 'title', case when ok then b.title else '' end, 'own', who.id = me,
    -- 只開放好友、好友又很少：投的人要知道很容易被猜到
    'few', coalesce(ok and b.who = 'friends' and (select count(*) from public.warmth_link_friends where user_id = b.pid) < 5, false),
    'left', greatest(0, 3 - (select count(*) from public.warmth_link_asks where sender = me and owner = who.id and moment is null and at > now() - interval '1 day')), 'ban', public.warmth_link__ask_ban(me));
end $$;

/* ---------- 提問：匿名箱（user 或 code）、問答動態（moment） ---------- */
create or replace function public.warmth_link_ask_send(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); k uuid := public.warmth_link__moment_uuid(p ->> 'key'); a public.warmth_link_asks; b public.warmth_link_boxes; m public.warmth_link_moments; ban timestamptz; t text; x text;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if k is not null then select * into a from public.warmth_link_asks where sender = me and ckey = k; if a.id is not null then return jsonb_build_object('id', a.id, 'anon', a.anon); end if; end if;
  if p ->> 'moment' ~ '^[0-9]{1,18}$' then
    m := public.warmth_link__moment_get(me, (p ->> 'moment')::bigint, true);
    if m.type <> 'ask' then raise exception 'LINK_BAD: 這則不收提問'; end if;
    if m.owner = me then raise exception 'LINK_BAD: 不能向自己提問'; end if;
    if m.data ->> 'shut' = 'true' then raise exception 'LINK_BAD: 已停止提問'; end if;
    a.moment := m.id; a.owner := m.owner; a.anon := coalesce(p ->> 'anon' = 'true', false);
    if a.anon and m.data ->> 'anon' <> 'true' then raise exception 'LINK_BAD: 這則不收匿名提問'; end if;
    if (select count(*) from public.warmth_link_asks where sender = me and moment = m.id) >= 5 then raise exception 'LINK_LIMIT: 每則最多問 5 題'; end if;
  else
    select * into b from public.warmth_link_boxes where case when p ->> 'code' is not null then code = upper(p ->> 'code') else pid = public.warmth_link__moment_uuid(p ->> 'user') end;
    if b.pid is null or public.warmth_link__box_lets(me, b, upper(p ->> 'code')) is not true then raise exception 'LINK_NOT_FOUND: 目前無法投稿'; end if;
    a.owner := b.pid; a.anon := true;
    if (select count(*) from public.warmth_link_asks where sender = me and owner = b.pid and moment is null and at > now() - interval '1 day') >= 3 then raise exception 'LINK_LIMIT: 同一個人每天最多 3 則'; end if;
  end if;
  a.cut := false; a.show_at := now();
  if a.anon then
    ban := public.warmth_link__ask_ban(me);
    if ban is not null then raise exception 'LINK_FORBIDDEN: 因多次遭檢舉，匿名投稿暫停至 % 月 % 日', extract(month from ban at time zone 'Asia/Taipei'), extract(day from ban at time zone 'Asia/Taipei'); end if;
    if exists (select from public.warmth_link_ask_blocks z where z.owner = a.owner and z.sender = me) then raise exception 'LINK_NOT_FOUND: 目前無法投稿'; end if;
    t := public.warmth_link__ask_clean(p ->> 'text');
    perform public.warmth_link__hit(me, 'ask_gap', 2, interval '5 minutes', '投稿太頻繁，請稍後再試');
    perform public.warmth_link__hit(me, 'ask_day', 10, interval '1 day', '已達今日匿名投稿上限');
    if exists (select from public.warmth_link_asks where sender = me and owner = a.owner and body = t and at > now() - interval '30 days') then raise exception 'LINK_BAD: 已經投過相同的內容'; end if;
    a.show_at := now() + interval '5 minutes' + random() * interval '40 minutes';
    if b.pid is null then select * into b from public.warmth_link_boxes where pid = a.owner; end if;   -- 問答動態也用本人的過濾設定
    a.cut := coalesce(b.sift, true) and public.warmth_link__rude(t);
    foreach x in array coalesce(b.words, '{}') loop a.cut := a.cut or position(lower(x) in lower(t)) > 0; end loop;
  else
    t := public.warmth_link__moment_text(p ->> 'text', 300, '最多 300 字'); if t = '' then raise exception 'LINK_BAD: 請輸入內容'; end if; perform public.warmth_link__safe(t);
    perform public.warmth_link__hit(me, 'ask_name', 30, interval '1 hour', '提問太頻繁，請稍後再試');
  end if;
  insert into public.warmth_link_asks(owner, moment, sender, anon, body, show_at, cut, ckey) values (a.owner, a.moment, me, a.anon, t, a.show_at, a.cut, k) returning * into a;
  if not a.anon then perform public.warmth_link__moment_note(a.owner, me, a.moment, 'ask', null); perform public.warmth_link__wake(array[a.owner, me], 'moment');
  else
    if not a.cut then perform public.warmth_link__push(array[a.owner], 'moment', case when a.moment is null then '匿名箱' else '問答' end, '收到一則匿名提問', case when a.moment is null then '/link/social/anon' else '/link/moment/' || a.moment end, 'ask:' || coalesce(a.moment::text, 'box'), a.show_at - now()); end if;
    perform public.warmth_link__wake(array[me], 'moment');   -- 只告訴投的人自己；收的人不送，不然時間對得上
  end if;
  return jsonb_build_object('id', a.id, 'anon', a.anon);
end $$;

-- 收的人看到的一則。匿名的只有這幾樣
create or replace function public.warmth_link__ask_json(a public.warmth_link_asks) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', a.id, 'text', a.body, 'anon', a.anon, 'by', case when not a.anon then a.sender end, 'day', public.warmth_link__ask_day(a.show_at), 'new', case when a.read_at is null and a.answer is null then true end,
    'answer', a.answer, 'open', case when a.answer is not null then a.open end, 'answered', a.answered_at, 'post', a.post))
$$;
-- 信箱：new 還沒回的｜done 回過的｜cut 被過濾的。順序＝日期、同一天隨機；游標是「日期|編號」
create or replace function public.warmth_link_asks_in(p_tab text default 'new', p_before text default null, p_limit integer default 30) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); lim integer := least(greatest(coalesce(p_limit, 30), 1), 60); d text := split_part(coalesce(p_before, ''), '|', 1); u uuid := public.warmth_link__moment_uuid(split_part(coalesce(p_before, ''), '|', 2)); list jsonb; ids uuid[]; last text; n integer;
begin
  select jsonb_agg(public.warmth_link__ask_json(z.a) order by z.k desc, (z.a).id), array_agg((z.a).id), count(*), (array_agg(z.k || '|' || (z.a).id order by z.k desc, (z.a).id))[lim] into list, ids, n, last from (
    select x as a, public.warmth_link__ask_day(x.show_at) as k from public.warmth_link_asks x where x.owner = me and x.moment is null and not x.gone and x.show_at <= now()
      and case p_tab when 'done' then x.answer is not null when 'cut' then x.answer is null and x.cut else x.answer is null and not x.cut end
      and (d = '' or public.warmth_link__ask_day(x.show_at) < d or (public.warmth_link__ask_day(x.show_at) = d and x.id > u)) order by 2 desc, x.id limit lim + 1) z;
  if n > lim then list := list - lim; ids := (select array_agg((e ->> 'id')::uuid) from jsonb_array_elements(list) e); end if;
  update public.warmth_link_asks set read_at = now() where id = any (ids) and read_at is null;
  return jsonb_build_object('list', coalesce(list, '[]'::jsonb), 'next', case when n > lim then last end,
    'n', jsonb_build_object('new', (select count(*) from public.warmth_link_asks x where x.owner = me and x.moment is null and not x.gone and x.show_at <= now() and x.answer is null and not x.cut), 'cut', (select count(*) from public.warmth_link_asks x where x.owner = me and x.moment is null and not x.gone and x.show_at <= now() and x.answer is null and x.cut)));
end $$;

create or replace function public.warmth_link__ask_mine(p_me uuid, p_id uuid) returns public.warmth_link_asks
language plpgsql volatile security definer set search_path = '' as $$
declare a public.warmth_link_asks;
begin
  select * into a from public.warmth_link_asks where id = p_id and owner = p_me and not gone and show_at <= now() for update;
  if a.id is null then raise exception 'LINK_NOT_FOUND: 這則已不在了'; end if;
  return a;
end $$;

-- 回答。匿名箱：how='post' 發成一則動態（p 帶 see、see_ids、look），'back' 只回給提問的人。問答動態：'post' 公開、'back' 只給提問的人
create or replace function public.warmth_link_ask_answer(p_id uuid, p_text text, p_how text default 'back', p jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); a public.warmth_link_asks; m public.warmth_link_moments; x public.warmth_link_moments; t text := public.warmth_link__moment_text(p_text, 1000, '回答最多 1000 字'); pub boolean := coalesce(p_how, '') = 'post';
begin
  if t = '' then raise exception 'LINK_BAD: 請輸入回答'; end if; perform public.warmth_link__safe(t);
  perform public.warmth_link__hit(me, 'ask_reply', 100, interval '1 hour', '操作太頻繁，請稍後再試');
  a := public.warmth_link__ask_mine(me, p_id);
  if a.answer is not null and a.moment is null then raise exception 'LINK_BAD: 已經回答過了'; end if;
  if pub and a.moment is null then
    perform public.warmth_link__hit(me, 'moment', 60, interval '1 day', '已達今日發布上限');
    m.owner := me; m.type := 'anon'; m.body := t; m.data := jsonb_build_object('q', a.body, 'look', coalesce(public.warmth_link__int(p, 'look', 0, 3), 0));
    x := public.warmth_link__moment_aim(me, coalesce(p, '{}'::jsonb) - 'men', m, false);
    insert into public.warmth_link_moments(owner, type, body, data, see, see_ids) values (me, 'anon', t, m.data, x.see, x.see_ids) returning * into m;
    a.post := m.id;
    if m.see <> 'private' then perform public.warmth_link__wake(public.warmth_link__moment_crowd(m), 'moment'); end if;
  end if;
  update public.warmth_link_asks set answer = t, open = pub, answered_at = now(), post = a.post, told = false, read_at = coalesce(read_at, now()) where id = a.id returning * into a;
  if a.sender is not null and not public.warmth_link__is_blocked(me, a.sender) then
    if a.moment is not null then perform public.warmth_link__moment_note(a.sender, me, a.moment, 'answer', null);
    else perform public.warmth_link__push(array[a.sender], 'moment', public.warmth_link__name(me), '回覆了你的匿名提問', '/link/social/anon=sent', 'askback:' || me); end if;
    perform public.warmth_link__wake(array[a.sender], 'moment');
  end if;
  if a.moment is not null then select * into m from public.warmth_link_moments where id = a.moment; if pub then perform public.warmth_link__wake(public.warmth_link__moment_crowd(m), 'moment'); end if; end if;
  return case when m.id is not null then public.warmth_link__moment_json(me, m, true) else jsonb_build_object('ok', true) end;
end $$;

create or replace function public.warmth_link_ask_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); a public.warmth_link_asks := public.warmth_link__ask_mine(me, p_id);
begin
  update public.warmth_link_asks set gone = true where id = a.id;
  perform public.warmth_link__wake(array[me], 'moment');
  return jsonb_build_object('ok', true);
end $$;
-- 封鎖這位投稿者：不說是誰。還沒送到的先收掉（本人不知道有那些）；已經收到的別封不動，不然會知道哪幾封是同一個人
create or replace function public.warmth_link_ask_block(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); a public.warmth_link_asks := public.warmth_link__ask_mine(me, p_id);
begin
  if not a.anon then raise exception 'LINK_BAD: 這則不是匿名的'; end if;
  insert into public.warmth_link_ask_blocks(ask, owner, sender, line) values (a.id, me, a.sender, left(regexp_replace(a.body, '\s+', ' ', 'g'), 24)) on conflict (ask) do nothing;
  delete from public.warmth_link_asks where owner = me and sender = a.sender and anon and show_at > now();
  update public.warmth_link_asks set gone = true where id = a.id;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.warmth_link_ask_blocks(p_off uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  if p_off is not null then delete from public.warmth_link_ask_blocks where ask = p_off and owner = me; end if;
  return jsonb_build_object('list', (select coalesce(jsonb_agg(jsonb_build_object('id', z.ask, 'line', z.line, 'at', z.at) order by z.at desc), '[]'::jsonb) from public.warmth_link_ask_blocks z where z.owner = me));
end $$;
create or replace function public.warmth_link_ask_report(p_id uuid, p_reason text, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); a public.warmth_link_asks := public.warmth_link__ask_mine(me, p_id);
begin
  -- target 留空、證據裡也不放是誰：檢舉紀錄會跟著本人的資料匯出，不能從那裡漏出去。平台用 __ask_who 查
  perform public.warmth_link__report(me, case when a.anon then null else a.sender end, 'ask', a.id::text, p_reason, p_note, jsonb_build_object('text', a.body, 'day', public.warmth_link__ask_day(a.show_at), 'moment', a.moment));
  update public.warmth_link_asks set gone = true where id = a.id;
  return jsonb_build_object('ok', true);
end $$;

-- 我投出去的：回答了沒。被過濾、被刪掉都只說「已送出」
create or replace function public.warmth_link_asks_out(p_before timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); list jsonb; n integer; last timestamptz;
begin
  select coalesce(jsonb_agg(z.j order by z.at desc) filter (where z.i <= 30), '[]'::jsonb), count(*), min(z.at) filter (where z.i <= 30) into list, n, last from (
    select a.at, row_number() over (order by a.at desc) as i, jsonb_strip_nulls(jsonb_build_object('id', a.id, 'text', a.body, 'anon', a.anon, 'at', a.at, 'moment', a.moment, 'way', case when a.show_at > now() then true end, 'answer', a.answer, 'answered', a.answered_at, 'new', case when not a.told then true end,
        'post', case when a.post is not null and public.warmth_link__moment_sees(me, (select m from public.warmth_link_moments m where m.id = a.post)) then a.post end,
        'to', jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'remark', coalesce(f.remark, '')))) as j
      from public.warmth_link_asks a join public.warmth_link_profiles p on p.id = a.owner left join public.warmth_link_friends f on f.user_id = me and f.friend_id = p.id
     where a.sender = me and a.at < coalesce(p_before, 'infinity') order by a.at desc limit 31) z;
  update public.warmth_link_asks set told = true where sender = me and not told;
  return jsonb_build_object('list', list, 'next', case when n > 30 then last end, 'ban', public.warmth_link__ask_ban(me));
end $$;
-- 收回：只有還沒送到的
create or replace function public.warmth_link_ask_undo(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from public.warmth_link_asks where id = p_id and sender = public.warmth_link__me() and show_at > now();
  if not found then raise exception 'LINK_GONE: 已經送達，無法收回'; end if;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 問答動態 ---------- */
create or replace function public.warmth_link__mtype_ask(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := p -> 'data';
begin
  if btrim(coalesce(p ->> 'text', '')) = '' then raise exception 'LINK_BAD: 請輸入主題'; end if;
  if char_length(p ->> 'text') > 200 then raise exception 'LINK_TOO_BIG: 主題最多 200 字'; end if;
  if cardinality(p_media) > 0 then raise exception 'LINK_BAD: 問答不支援檔案'; end if;
  return jsonb_build_object('anon', coalesce(d ->> 'anon' = 'true', false), 'shut', coalesce(d ->> 'shut' = 'true', false));
end $$;
-- 作者：全部的提問。提問的人：自己的。其他人：公開回答過的；提問的人是誰，要彼此都認識才寫名字
create or replace function public.warmth_link__mview_ask(p_me uuid, m public.warmth_link_moments) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare own boolean := m.owner = p_me; list jsonb; pids jsonb; wait integer; n integer;
begin
  select count(*) filter (where a.answer is null and not a.cut), count(*) filter (where a.answer is not null and a.open) into wait, n from public.warmth_link_asks a where a.moment = m.id and not a.gone and a.show_at <= now();
  select coalesce(jsonb_agg(z.j order by z.done, z.k desc, z.id), '[]'::jsonb), coalesce(jsonb_agg(distinct z.j -> 'by') filter (where z.j ? 'by'), '[]'::jsonb) into list, pids from (
    select a.id, (a.answer is not null)::integer * case when own then 1 else 0 end as done, public.warmth_link__ask_day(case when a.answer is not null then a.answered_at else a.show_at end) as k,
        jsonb_strip_nulls(jsonb_build_object('id', a.id, 'text', a.body, 'anon', a.anon, 'answer', a.answer, 'open', case when a.answer is not null then a.open end, 'day', public.warmth_link__ask_day(a.show_at),
          'mine', case when a.sender = p_me then true end, 'way', case when a.sender = p_me and a.show_at > now() then true end,
          'by', case when a.sender = p_me then a.sender when a.anon then null when own or public.warmth_link__is_friend(p_me, a.sender) then a.sender end)) as j
      from public.warmth_link_asks a where a.moment = m.id and (a.sender = p_me or (not a.gone and a.show_at <= now() and case when own then not a.cut else a.answer is not null and a.open end)) order by 2, 3 desc, a.id limit 60) z;
  return jsonb_build_object('asks', list, 'n', n, 'pids', pids) || case when own then jsonb_build_object('wait', wait) else '{}'::jsonb end;
end $$;

/* ---------- 共同動態 ---------- */
-- 每位作者自己選的對象也一樣：刪掉標籤時，「這些人以外的好友」改記當時標籤裡的人（發起人的那一份在 20270408）
create or replace function public.warmth_link__joint_tag_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.warmth_link_profiles where id = old.pid) then
    update public.warmth_link_joint_people z set see_ids = array(select x from (select x, 0 as o from unnest(z.see_ids) x where x <> old.id
        union select friend, 1 from public.warmth_link_tag_members where tag = old.id and friend <> all (z.see_ids)) q order by o limit 500)
     where z.pid = old.pid and z.see = 'except' and old.id = any (z.see_ids);
  end if;
  return old;
end $$;
drop trigger if exists warmth_link_joint_tag_gone on public.warmth_link_tags;
create trigger warmth_link_joint_tag_gone before delete on public.warmth_link_tags for each row execute function public.warmth_link__joint_tag_gone();

-- 看得到＝每一位作者的設定都讓他看。作者自己一定看得到（跟發起人互相封鎖就看不到，但還是可以退出）
create or replace function public.warmth_link__joint_sees(p_me uuid, m public.warmth_link_moments) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare x record; y public.warmth_link_moments := m;
begin
  if m.gone then return false; end if;
  if p_me = any (m.co) then return not public.warmth_link__is_blocked(p_me, m.owner); end if;
  if not public.warmth_link__moment_lets(p_me, m) then return false; end if;
  for x in select z.pid, z.see, z.see_ids from public.warmth_link_joints j join public.warmth_link_joint_people z on z.joint = j.id where j.moment = m.id and z.pid = any (m.co) loop
    y.owner := x.pid; y.see := x.see; y.see_ids := x.see_ids;
    if not public.warmth_link__moment_lets(p_me, y) then return false; end if;
  end loop;
  return true;
end $$;
-- 每位作者的一段。互相封鎖的作者看不到彼此那一段
create or replace function public.warmth_link__mview_joint(p_me uuid, m public.warmth_link_moments) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('joint', j.id, 'parts', (select coalesce(jsonb_agg(jsonb_build_object('by', x.pid, 'text', x.body, 'media', public.warmth_link__moment_media(x.media)) order by x.pid <> m.owner, x.at), '[]'::jsonb)
      from public.warmth_link_joint_people x where x.joint = j.id and x.state = 'in' and (x.pid = m.owner or x.pid = any (m.co)) and not public.warmth_link__is_blocked(p_me, x.pid)))
    from public.warmth_link_joints j where j.moment = m.id
$$;

create or replace function public.warmth_link__joint_json(p_me uuid, j public.warmth_link_joints) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', j.id, 'by', j.owner, 'own', j.owner = p_me, 'text', j.body, 'rev', j.rev, 'at', j.at, 'moment', j.moment,
    'aim', (select jsonb_build_object('see', x.see, 'see_ids', x.see_ids) from public.warmth_link_joint_people x where x.joint = j.id and x.pid = p_me),   -- 只給本人自己的設定
    'mine', (select case when x.state = 'in' and x.rev < j.rev then 'asked' else x.state end from public.warmth_link_joint_people x where x.joint = j.id and x.pid = p_me),
    'people', (select jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'remark', coalesce(f.remark, ''), 'state', case when x.state = 'in' and x.rev < j.rev then 'asked' else x.state end,
        'text', case when x.state = 'in' or x.pid = p_me then x.body else '' end, 'media', case when x.state = 'in' or x.pid = p_me then public.warmth_link__moment_media(x.media) else '[]'::jsonb end) order by x.pid <> j.owner, x.at)
      from public.warmth_link_joint_people x join public.warmth_link_profiles p on p.id = x.pid left join public.warmth_link_friends f on f.user_id = p_me and f.friend_id = p.id where x.joint = j.id and x.state <> 'out' and not public.warmth_link__is_blocked(p_me, x.pid))))
$$;
-- 拿一份來動作：我要在名單裡，而且還沒退出
create or replace function public.warmth_link__joint_get(p_me uuid, p_id uuid, p_lock boolean default false) returns public.warmth_link_joints
language plpgsql volatile security definer set search_path = '' as $$
declare j public.warmth_link_joints;
begin
  if p_lock then perform 1 from public.warmth_link_joints where id = p_id for update; end if;
  select * into j from public.warmth_link_joints where id = p_id and exists (select from public.warmth_link_joint_people x where x.joint = p_id and x.pid = p_me and x.state in ('asked', 'in'));
  if j.id is null then raise exception 'LINK_NOT_FOUND: 這份共同動態已不在了'; end if;
  return j;
end $$;
create or replace function public.warmth_link__joint_ids(p_id uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$ select coalesce(array_agg(pid), '{}') from public.warmth_link_joint_people where joint = p_id and state <> 'out' $$;
-- 我的那一段：一句話、照片、給誰看
create or replace function public.warmth_link__joint_fill(p_me uuid, p_id uuid, p jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare x public.warmth_link_joint_people; f uuid[]; m public.warmth_link_moments; s text;
begin
  select * into x from public.warmth_link_joint_people where joint = p_id and pid = p_me for update;
  s := case when p ? 'text' then public.warmth_link__moment_text(p ->> 'text', 200, '最多 200 字') else x.body end; perform public.warmth_link__safe(s);
  f := case when p ? 'media' then public.warmth_link__moment_ids(p -> 'media', 5) else x.media end;
  if cardinality(f) > 4 then raise exception 'LINK_TOO_BIG: 每人最多 4 張照片'; end if;
  perform public.warmth_link__moment_files(p_me, f, array['image']);
  m.see := x.see; m.see_ids := x.see_ids; m.men := '{}';
  if p ? 'see' then m := public.warmth_link__moment_aim(p_me, jsonb_build_object('see', p ->> 'see', 'see_ids', coalesce(p -> 'see_ids', '[]'::jsonb)), m, false); end if;
  if m.see = 'private' then raise exception 'LINK_BAD: 共同動態不能僅自己可見'; end if;
  update public.warmth_link_joint_people set body = s, media = f, see = m.see, see_ids = m.see_ids where joint = p_id and pid = p_me;
  perform public.warmth_link__media_use(p_me, 'joint:' || p_id || ':' || p_me, f);
end $$;

create or replace function public.warmth_link_joints() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('list', coalesce(jsonb_agg(public.warmth_link__joint_json(z.me, z.j) order by (z.j).at desc), '[]'::jsonb)) from (
    select me.id as me, j from (select public.warmth_link__me() id offset 0) me join public.warmth_link_joint_people x on x.pid = me.id and x.state in ('asked', 'in') join public.warmth_link_joints j on j.id = x.joint
     where not exists (select from public.warmth_link_moments m where m.id = j.moment and m.gone) and (x.state = 'in' or not public.warmth_link__is_blocked(me.id, j.owner)) order by j.at desc limit 60) z
$$;
create or replace function public.warmth_link_joint(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin return public.warmth_link__joint_json(me, public.warmth_link__joint_get(me, p_id)); end $$;

-- 發起、修改、加人（發起人）。p：{ id?, text, media, see, see_ids, people:[好友] }。改了文字或照片，已同意的人要重新同意
create or replace function public.warmth_link_joint_save(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i uuid := public.warmth_link__moment_uuid(p ->> 'id'); j public.warmth_link_joints; t text := public.warmth_link__moment_text(p ->> 'text', 1000, '最多 1000 字'); ask uuid[]; had uuid[]; old uuid[]; now_ uuid[];
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'LINK_BAD: 格式不對'; end if;
  perform public.warmth_link__safe(t); perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select coalesce(array_agg(x), '{}') into ask from unnest(public.warmth_link__moment_ids(p -> 'people', 20)) x where public.warmth_link__is_friend(me, x);
  if i is not null and exists (select from public.warmth_link_joints where id = i) then
    j := public.warmth_link__joint_get(me, i, true);
    if j.owner <> me then raise exception 'LINK_FORBIDDEN: 只有發起人能改'; end if;
    if j.moment is not null then raise exception 'LINK_BAD: 已經發布，無法修改'; end if;
  else
    if cardinality(ask) = 0 then raise exception 'LINK_BAD: 請選擇一起發的好友'; end if;
    perform public.warmth_link__hit(me, 'joint', 20, interval '1 day', '已達今日發起上限');
    insert into public.warmth_link_joints(id, owner, body) values (coalesce(i, gen_random_uuid()), me, t) returning * into j;
    insert into public.warmth_link_joint_people(joint, pid, state, rev) values (j.id, me, 'in', 1000000);
  end if;
  select media into old from public.warmth_link_joint_people where joint = j.id and pid = me;
  perform public.warmth_link__joint_fill(me, j.id, p - 'text');
  select media into now_ from public.warmth_link_joint_people where joint = j.id and pid = me;
  if t <> j.body or old <> now_ then update public.warmth_link_joints set body = t, rev = rev + 1 where id = j.id returning * into j; end if;
  had := public.warmth_link__joint_ids(j.id);
  if p ? 'people' then
    delete from public.warmth_link_joint_people where joint = j.id and pid <> me and pid <> all (ask) and state = 'asked';   -- 還沒回的可以收回；已同意的不能踢掉
    insert into public.warmth_link_joint_people(joint, pid) select j.id, x from unnest(ask) x on conflict (joint, pid) do update set state = 'asked', at = now() where public.warmth_link_joint_people.state = 'no';
  end if;
  if (select count(*) from public.warmth_link_joint_people where joint = j.id and state <> 'out') > 9 then raise exception 'LINK_LIMIT: 最多 9 個人一起發'; end if;
  perform public.warmth_link__push(array(select pid from public.warmth_link_joint_people where joint = j.id and state = 'asked' and pid <> all (had)), 'moment', public.warmth_link__name(me), '邀請你一起發動態', '/link/social/joint=' || j.id, 'joint:' || j.id);
  perform public.warmth_link__wake(had || public.warmth_link__joint_ids(j.id), 'moment');
  return public.warmth_link__joint_json(me, j);
end $$;

-- 被邀請的人：寫自己的一段（text、media、see）；ok:true 同意、false 不參加。發布後還能改「給誰看」
create or replace function public.warmth_link_joint_part(p_id uuid, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); j public.warmth_link_joints := public.warmth_link__joint_get(me, p_id, true); yes boolean;
begin
  perform public.warmth_link__hit(me, 'joint_part', 60, interval '1 hour', '操作太頻繁，請稍後再試');
  if j.moment is not null then
    if not p ? 'see' then raise exception 'LINK_BAD: 已經發布，無法修改'; end if;
    perform public.warmth_link__joint_fill(me, j.id, jsonb_build_object('see', p ->> 'see', 'see_ids', coalesce(p -> 'see_ids', '[]'::jsonb)));
    if j.owner = me then update public.warmth_link_moments m set see = x.see, see_ids = x.see_ids from public.warmth_link_joint_people x where m.id = j.moment and x.joint = j.id and x.pid = me; end if;
    perform public.warmth_link__joint_level(j.id);
  else
    if p ->> 'ok' = 'false' then
      if j.owner = me then raise exception 'LINK_BAD: 發起人請直接取消'; end if;
      update public.warmth_link_joint_people set state = 'no', body = '', media = '{}' where joint = j.id and pid = me;
      perform public.warmth_link__media_use(me, 'joint:' || j.id || ':' || me, '{}');
    else
      if not public.warmth_link__is_friend(me, j.owner) and j.owner <> me then raise exception 'LINK_NOT_FRIEND: 加為好友後才能一起發'; end if;
      perform public.warmth_link__joint_fill(me, j.id, p);
      if p ->> 'ok' = 'true' then
        if (p ->> 'rev')::integer is distinct from j.rev then raise exception 'LINK_BAD: 內容剛剛更新過，請再看一次'; end if;   -- 同意的一定是他看到的那一版
        yes := not exists (select from public.warmth_link_joint_people where joint = j.id and pid = me and state = 'in' and rev >= j.rev);
        update public.warmth_link_joint_people set state = 'in', rev = j.rev where joint = j.id and pid = me and pid <> j.owner;
        if yes and j.owner <> me then perform public.warmth_link__push(array[j.owner], 'moment', public.warmth_link__name(me), '同意一起發動態', '/link/social/joint=' || j.id, 'joint:' || j.id); end if;
      end if;
    end if;
  end if;
  perform public.warmth_link__wake(public.warmth_link__joint_ids(j.id), 'moment');
  return case when p ->> 'ok' = 'false' then jsonb_build_object('ok', true) else public.warmth_link__joint_json(me, j) end;
end $$;

-- 每位作者都是公開，才算公開（陌生人點得開、可以轉傳）
create or replace function public.warmth_link__joint_level(p_id uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update public.warmth_link_moments m set data = m.data || jsonb_build_object('open', m.see = 'public' and not exists (select from public.warmth_link_joint_people x where x.joint = p_id and x.pid = any (m.co) and x.see <> 'public'))
   where m.id = (select moment from public.warmth_link_joints where id = p_id)
$$;
-- 發布。還有人沒同意：p_now 才會先發，沒同意的人不會出現
create or replace function public.warmth_link_joint_send(p_id uuid, p_now boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); j public.warmth_link_joints := public.warmth_link__joint_get(me, p_id, true); m public.warmth_link_moments; mate uuid[]; n integer; mine public.warmth_link_joint_people;
begin
  if j.owner <> me then raise exception 'LINK_FORBIDDEN: 由發起人發布'; end if;
  if j.moment is not null then select * into m from public.warmth_link_moments where id = j.moment; return public.warmth_link__moment_json(me, m, true); end if;
  select coalesce(array_agg(pid order by at) filter (where state = 'in' and rev >= j.rev), '{}'), count(*) filter (where state = 'asked' or (state = 'in' and rev < j.rev)) into mate, n from public.warmth_link_joint_people
   where joint = j.id and pid <> me and public.warmth_link__is_friend(me, pid);
  if cardinality(mate) = 0 then raise exception 'LINK_BAD: 還沒有人同意'; end if;
  if n > 0 and not coalesce(p_now, false) then raise exception 'LINK_BAD: 尚有 % 位未同意', n; end if;
  select * into mine from public.warmth_link_joint_people where joint = j.id and pid = me;
  if j.body = '' and not exists (select from public.warmth_link_joint_people where joint = j.id and pid = any (mate || me) and (body <> '' or media <> '{}')) then raise exception 'LINK_BAD: 請輸入內容或加入照片'; end if;
  perform public.warmth_link__hit(me, 'moment', 60, interval '1 day', '已達今日發布上限');
  insert into public.warmth_link_moments(owner, type, body, data, see, see_ids, co) values (me, 'joint', j.body, '{}', mine.see, mine.see_ids, mate) returning * into m;
  perform public.warmth_link__media_use(x.pid, 'joint:' || j.id || ':' || x.pid, '{}') from public.warmth_link_joint_people x where x.joint = j.id and x.pid <> me and x.pid <> all (mate);
  delete from public.warmth_link_joint_people where joint = j.id and pid <> me and pid <> all (mate);   -- 沒同意的人：連他寫到一半的也不留
  update public.warmth_link_joints set moment = m.id, sent_at = now() where id = j.id;
  perform public.warmth_link__joint_level(j.id); select * into m from public.warmth_link_moments where id = m.id;
  perform public.warmth_link__moment_note(x, me, m.id, 'joint', null) from unnest(mate) x;
  perform public.warmth_link__wake(public.warmth_link__moment_crowd(m), 'moment');
  return public.warmth_link__moment_json(me, m, true);
end $$;
-- 退出：發布前後都可以，他的字和照片馬上刪掉。發起人要拿掉整則用刪除（joint_drop、moment_drop）
create or replace function public.warmth_link_joint_leave(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); j public.warmth_link_joints := public.warmth_link__joint_get(me, p_id, true); crowd uuid[] := public.warmth_link__joint_ids(p_id); m public.warmth_link_moments;
begin
  if j.owner = me then raise exception 'LINK_BAD: 發起人請直接刪除'; end if;
  if j.moment is not null then select * into m from public.warmth_link_moments where id = j.moment; crowd := crowd || public.warmth_link__moment_crowd(m); end if;
  update public.warmth_link_joint_people set state = 'out', body = '', media = '{}', see_ids = '{}', see = 'friends' where joint = j.id and pid = me;
  perform public.warmth_link__media_use(me, 'joint:' || j.id || ':' || me, '{}');
  update public.warmth_link_moments set co = array_remove(co, me) where id = j.moment;
  perform public.warmth_link__joint_level(j.id);
  perform public.warmth_link__wake(array(select distinct unnest(crowd)), 'moment');
  return jsonb_build_object('ok', true);
end $$;
-- 發起人取消還沒發的
create or replace function public.warmth_link_joint_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); j public.warmth_link_joints := public.warmth_link__joint_get(me, p_id, true); crowd uuid[] := public.warmth_link__joint_ids(p_id);
begin
  if j.owner <> me then raise exception 'LINK_FORBIDDEN: 只有發起人能取消'; end if;
  if j.moment is not null then raise exception 'LINK_BAD: 已經發布，請刪除那則動態'; end if;
  delete from public.warmth_link_media_uses where ref in (select 'joint:' || j.id || ':' || x.pid from public.warmth_link_joint_people x where x.joint = j.id);
  delete from public.warmth_link_joints where id = j.id;
  perform public.warmth_link__wake(crowd, 'moment');
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 年度回顧 ---------- */
-- 發成動態：翻頁的圖（本人裝置畫好的），第一張是封面
create or replace function public.warmth_link__mtype_year(p_me uuid, p jsonb, p_media uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := p -> 'data'; y integer := public.warmth_link__int(d, 'year', 2000, 2200);
begin
  if y is null then raise exception 'LINK_BAD: 請選擇年份'; end if;
  if cardinality(p_media) not between 1 and 9 then raise exception 'LINK_BAD: 請選 1～9 頁'; end if;
  perform public.warmth_link__moment_files(p_me, p_media, array['image']);
  return jsonb_strip_nulls(jsonb_build_object('year', y, 'title', nullif(public.warmth_link__line(d ->> 'title', 24), '')));
end $$;
create or replace function public.warmth_link_yearbooks(p_year integer default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('list', coalesce(jsonb_agg(jsonb_build_object('year', b.year, 'at', b.at, 'data', case when b.year = p_year then b.data else jsonb_strip_nulls(jsonb_build_object('title', b.data -> 'title', 'look', b.data -> 'look', 'n', jsonb_array_length(coalesce(b.data -> 'picks', '[]'::jsonb)))) end) order by b.year desc), '[]'::jsonb))
    from public.warmth_link_yearbooks b where b.pid = public.warmth_link__me()
$$;
create or replace function public.warmth_link_yearbook_save(p_year integer, p_data jsonb, p_media uuid[] default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); f uuid[];
begin
  if p_year is null or p_year not between 2000 and 2200 or (p_data is not null and jsonb_typeof(p_data) <> 'object') then raise exception 'LINK_BAD: 年度回顧的格式不對'; end if;
  perform public.warmth_link__hit(me, 'yearbook', 200, interval '1 hour', '儲存太頻繁，請稍後再試');
  if p_data is null then
    delete from public.warmth_link_yearbooks where pid = me and year = p_year; perform public.warmth_link__media_use(me, 'year:' || p_year || ':' || me, '{}'); return jsonb_build_object('ok', true);
  end if;
  if octet_length(p_data::text) > 120000 or cardinality(p_media) > 80 then raise exception 'LINK_TOO_BIG: 這一本太厚了，請少選幾則'; end if;
  if jsonb_array_length(case when jsonb_typeof(p_data -> 'picks') = 'array' then p_data -> 'picks' else '[]'::jsonb end) > 200 then raise exception 'LINK_TOO_BIG: 最多收錄 200 則'; end if;
  f := public.warmth_link__media_use(me, 'year:' || p_year || ':' || me, p_media);
  insert into public.warmth_link_yearbooks(pid, year, data, media) values (me, p_year, p_data, f) on conflict (pid, year) do update set data = excluded.data, media = excluded.media, at = now();
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 入口的數字、匯出、清理 ---------- */
-- 匿名箱未讀、有人回覆我、等我回的共同動態
create or replace function public.warmth_link_moment_desk() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'box', coalesce((select live from public.warmth_link_boxes where pid = me.id), false),
    'anon', (select count(*) from public.warmth_link_asks a where a.owner = me.id and a.moment is null and not a.gone and not a.cut and a.show_at <= now() and a.read_at is null and a.answer is null),
    'back', (select count(*) from public.warmth_link_asks a where a.sender = me.id and not a.told and a.moment is null),
    'joint', (select count(*) from public.warmth_link_joint_people x join public.warmth_link_joints j on j.id = x.joint where x.pid = me.id and j.owner <> me.id and j.moment is null and (x.state = 'asked' or (x.state = 'in' and x.rev < j.rev)) and not public.warmth_link__is_blocked(me.id, j.owner)))
  from (select public.warmth_link__me() id offset 0) me
$$;

-- 匯出：匿名收到的不寫是誰投的
create or replace function public.warmth_link__export_moments_more(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'box', (select jsonb_build_object('live', b.live, 'who', b.who, 'title', b.title, 'sift', b.sift, 'words', b.words) from public.warmth_link_boxes b where b.pid = p_me),
    'asks_in', (select coalesce(jsonb_agg(public.warmth_link__ask_json(a) order by public.warmth_link__ask_day(a.show_at), a.id), '[]'::jsonb) from public.warmth_link_asks a where a.owner = p_me and not a.gone and a.show_at <= now()),
    'asks_out', (select coalesce(jsonb_agg(jsonb_build_object('text', a.body, 'anon', a.anon, 'moment', a.moment, 'at', a.at, 'answer', a.answer) order by a.at), '[]'::jsonb) from public.warmth_link_asks a where a.sender = p_me),
    'votes', (select coalesce(jsonb_agg(jsonb_build_object('moment', v.moment, 'picks', v.picks, 'at', v.at) order by v.at), '[]'::jsonb) from public.warmth_link_moment_votes v where v.pid = p_me),
    'joints', (select coalesce(jsonb_agg(jsonb_build_object('id', x.joint, 'text', x.body, 'media', x.media, 'see', x.see, 'state', x.state, 'at', x.at) order by x.at), '[]'::jsonb) from public.warmth_link_joint_people x where x.pid = p_me),
    'yearbooks', (select coalesce(jsonb_agg(jsonb_build_object('year', y.year, 'data', y.data, 'media', y.media, 'at', y.at) order by y.year), '[]'::jsonb) from public.warmth_link_yearbooks y where y.pid = p_me))
$$;

-- 每天一次：刪掉的提問留 180 天（檢舉要查）；30 天沒發的共同動態收掉；刪掉的動態帶走的檔案紀錄一起清
create or replace function public.warmth_link__moments_more_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_link_asks where gone and show_at < now() - interval '180 days';
  delete from public.warmth_link_joints where moment is null and at < now() - interval '30 days'; get diagnostics n = row_count;
  delete from public.warmth_link_media_uses u where u.ref like 'joint:%' and not exists (select from public.warmth_link_joints j where j.id::text = split_part(u.ref, ':', 2));
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-moments-more-sweep', '57 19 * * *', 'select public.warmth_link__moments_more_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_moment_votes', 'warmth_link_boxes', 'warmth_link_asks', 'warmth_link_ask_blocks', 'warmth_link_joints', 'warmth_link_joint_people',
    'warmth_link_yearbooks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__mtype_poll', 'warmth_link__mview_poll', 'warmth_link_vote', 'warmth_link_vote_end', 'warmth_link__ask_clean', 'warmth_link__rude',
    'warmth_link__ask_ban', 'warmth_link__ask_who', 'warmth_link__ask_day', 'warmth_link__box_code', 'warmth_link__box_lets', 'warmth_link_box',
    'warmth_link_box_of', 'warmth_link_ask_send', 'warmth_link__ask_json', 'warmth_link_asks_in', 'warmth_link__ask_mine', 'warmth_link_ask_answer',
    'warmth_link_ask_drop', 'warmth_link_ask_block', 'warmth_link_ask_blocks', 'warmth_link_ask_report', 'warmth_link_asks_out', 'warmth_link_ask_undo',
    'warmth_link__mtype_ask', 'warmth_link__mview_ask', 'warmth_link__joint_tag_gone', 'warmth_link__joint_sees', 'warmth_link__mview_joint', 'warmth_link__joint_json',
    'warmth_link__joint_get', 'warmth_link__joint_ids', 'warmth_link__joint_fill', 'warmth_link_joints', 'warmth_link_joint', 'warmth_link_joint_save',
    'warmth_link_joint_part', 'warmth_link__joint_level', 'warmth_link_joint_send', 'warmth_link_joint_leave', 'warmth_link_joint_drop',
    'warmth_link__mtype_year', 'warmth_link_yearbooks', 'warmth_link_yearbook_save', 'warmth_link_moment_desk', 'warmth_link__export_moments_more',
    'warmth_link__moments_more_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

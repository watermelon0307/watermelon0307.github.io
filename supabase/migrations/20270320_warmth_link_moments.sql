-- 真人朋友圈：發動態、給誰看、六種回應、留言、互動消息、投票、限時與定時。
-- 需要 20270104、20270109、20270311、20270312、20270313。可以重複執行。
--
-- 一定要成立的事：
-- · 看不看得到只有一個地方判斷：__moment_ok。動態流、單獨一則、留言、回應、檔案編號、卡片、推播、喚醒都先問它。
-- · 留言和回應照「共同好友」：只看得到作者的、和自己好友的。數量也照看得到的算，不會說出還有幾個不認識的人。
-- · 給誰看是作者自己的事：除了作者本人，任何回傳都不會帶出可見範圍、排程、被檢舉的狀態。
begin;
set local lock_timeout = '5s';

create table if not exists public.warmth_link_moments (
  id uuid primary key,                                  -- 手機自己產生：斷線重送不會變兩則
  author uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null check (kind in ('text', 'photo', 'video', 'voice', 'mood', 'card', 'poll', 'ask', 'anon')),
  text text not null default '' check (char_length(text) <= 2000),
  body jsonb not null default '{}' check (octet_length(body::text) <= 16000),
  who text not null default 'friends' check (who in ('all', 'friends', 'tags', 'except', 'me')),
  tags uuid[] not null default '{}' check (cardinality(tags) <= 50),
  people uuid[] not null default '{}' check (cardinality(people) <= 500),
  shut uuid[] not null default '{}',                    -- 「不給這些標籤看」發布當下的那些人：之後刪掉標籤，他們也不會突然看得到
  at timestamptz not null default now(),                -- 發布時間；在未來＝定時發布
  until timestamptz,                                    -- 限時動態：到了只剩作者看得到
  edited_at timestamptz,
  gone_at timestamptz,                                  -- 刪掉一天內還能復原，之後每天的清理會真的刪
  hidden_at timestamptz,                                -- 太多人檢舉，先藏起來
  talk boolean not null default true,
  forward boolean not null default true,
  topics text[] not null default '{}' check (cardinality(topics) <= 5),
  mentions uuid[] not null default '{}' check (cardinality(mentions) <= 20),
  told boolean not null default true,                   -- 定時的還沒通知過是 false：真的發布那一刻才看有誰看得到，再通知
  made_at timestamptz not null default now()
);
create index if not exists warmth_link_moments_author on public.warmth_link_moments (author, at, id);
create index if not exists warmth_link_moments_due on public.warmth_link_moments (at) where not told;

create table if not exists public.warmth_link_moment_comments (
  id uuid primary key,
  n bigint generated always as identity,
  moment uuid not null references public.warmth_link_moments(id) on delete cascade,
  who uuid not null references public.warmth_link_profiles(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  reply uuid references public.warmth_link_moment_comments(id) on delete set null,
  reply_who uuid references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default now(),
  gone_at timestamptz,
  gone_by uuid,
  hidden_at timestamptz
);
create index if not exists warmth_link_moment_comments_of on public.warmth_link_moment_comments (moment, n);

create table if not exists public.warmth_link_moment_reacts (
  moment uuid not null references public.warmth_link_moments(id) on delete cascade,
  who uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null check (kind in ('flower', 'star', 'tea', 'umbrella', 'rice', 'cake')),
  at timestamptz not null default now(),
  primary key (moment, who)
);
create table if not exists public.warmth_link_moment_votes (
  moment uuid not null references public.warmth_link_moments(id) on delete cascade,
  who uuid not null references public.warmth_link_profiles(id) on delete cascade,
  picks smallint[] not null check (cardinality(picks) between 1 and 6),
  at timestamptz not null default now(),
  primary key (moment, who)
);
-- 互動消息：誰回應、留言、回覆、提到我。回應和提到一則只記一次
create table if not exists public.warmth_link_moment_notes (
  id bigint generated always as identity primary key,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  moment uuid not null references public.warmth_link_moments(id) on delete cascade,
  who uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null check (kind in ('react', 'comment', 'reply', 'mention')),
  comment uuid references public.warmth_link_moment_comments(id) on delete cascade,
  react text,
  at timestamptz not null default now()
);
create unique index if not exists warmth_link_moment_notes_once on public.warmth_link_moment_notes (pid, moment, who, kind) where kind in ('react', 'mention');
create index if not exists warmth_link_moment_notes_of on public.warmth_link_moment_notes (pid, at, id);
-- 看到哪裡了：seen_at 動態流、notes_at 互動消息
create table if not exists public.warmth_link_moment_marks (
  pid uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  seen_at timestamptz not null default '-infinity',
  notes_at timestamptz not null default '-infinity'
);

create or replace function public.warmth_link__moment_clean() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
begin delete from public.warmth_link_media_uses where ref = 'moment:' || old.id; return null; end $$;
drop trigger if exists warmth_link_moments_clean on public.warmth_link_moments;
create trigger warmth_link_moments_clean after delete on public.warmth_link_moments for each row execute function public.warmth_link__moment_clean();

/* ---------- 小工具 ---------- */
create or replace function public.warmth_link__moment_uuid(p text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then p::uuid end
$$;
create or replace function public.warmth_link__moment_list(p jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) = 'array' then array(select jsonb_array_elements_text(p) limit 600) else '{}'::text[] end
$$;
-- 多行文字：留換行，其他控制字元變空白，前後修乾淨
create or replace function public.warmth_link__moment_text(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(replace(coalesce(p, ''), E'\r\n', E'\n'), '[\x01-\x09\x0B-\x1F\x7F]+', ' ', 'g'), '\n{4,}', E'\n\n\n', 'g'), E' \n')
$$;

/* ---------- 看不看得到 ---------- */
-- 作者設定在 prefs 的 moments：{ who, tags, people } 是預設給誰看（只給畫面用）；days＝只顯示最近幾天；strangers＝false 時陌生人連「所有人」的也看不到
create or replace function public.warmth_link__moment_ok(p_me uuid, m public.warmth_link_moments) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare rule jsonb; door boolean; d integer;
begin
  if p_me is null or m.id is null or m.gone_at is not null then return false; end if;
  if m.author = p_me then return true; end if;
  if m.who = 'me' or m.hidden_at is not null or m.at > now() or coalesce(m.until <= now(), false) or p_me = any (m.shut) then return false; end if;
  select see_me into door from public.warmth_link_friends where user_id = m.author and friend_id = p_me;
  if door is false then return false; end if;   -- 作者沒讓這位好友看動態：「所有人」的也一樣看不到
  select value into rule from public.warmth_link_prefs where user_id = m.author and key = 'moments';
  if door is null and rule ->> 'strangers' = 'false' then return false; end if;
  d := public.warmth_link__int(rule, 'days', 1, 3650);
  if d is not null and m.at < now() - make_interval(days => d) then return false; end if;
  return public.warmth_link__sees(p_me, m.author, m.who, m.tags, m.people);
end $$;

-- 在 p_author 的動態底下，p_me 看不看得到 p_who 留下的東西（留言、回應）
create or replace function public.warmth_link__moment_hears(p_me uuid, p_author uuid, p_who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_who = p_me then true
    when public.warmth_link__is_blocked(p_me, p_who) then false
    when p_who = p_author or p_me = p_author then true
    when public.warmth_link__is_blocked(p_author, p_who) then false
    else public.warmth_link__is_friend(p_author, p_me) and public.warmth_link__is_friend(p_me, p_who)
  end
$$;

create or replace function public.warmth_link__moment_get(p_me uuid, p_id uuid) returns public.warmth_link_moments
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_moments;
begin
  select * into m from public.warmth_link_moments where id = p_id;
  if not public.warmth_link__moment_ok(p_me, m) then raise exception 'LINK_NOT_FOUND: 看不到這則動態，可能已經刪掉，或作者換了給誰看'; end if;
  return m;
end $$;

-- 現在看得到這則的好友（喚醒、推播用）。還沒到時間的，當成已經發布來算
create or replace function public.warmth_link__moment_viewers(m public.warmth_link_moments) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
begin
  m.at := least(m.at, now()); m.until := null;
  return array(select f.friend_id from public.warmth_link_friends f where f.user_id = m.author and f.see_me and public.warmth_link__moment_ok(f.friend_id, m));
end $$;

/* ---------- 變成畫面要的樣子 ---------- */
create or replace function public.warmth_link__moment_talk(p_me uuid, m public.warmth_link_moments, p_before bigint, p_limit integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.id, 'n', x.n, 'who', x.who, 'to', x.reply_who, 'text', x.text, 'at', x.at)) order by x.n), '[]'::jsonb) from (
    select c.* from public.warmth_link_moment_comments c
     where c.moment = m.id and c.gone_at is null and (c.hidden_at is null or c.who = p_me) and (p_before is null or c.n < p_before)
       and public.warmth_link__moment_hears(p_me, m.author, c.who) and (c.reply_who is null or public.warmth_link__moment_hears(p_me, m.author, c.reply_who))
     order by c.n desc limit p_limit) x
$$;
create or replace function public.warmth_link__moment_talks(p_me uuid, m public.warmth_link_moments) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.warmth_link_moment_comments c
   where c.moment = m.id and c.gone_at is null and (c.hidden_at is null or c.who = p_me)
     and public.warmth_link__moment_hears(p_me, m.author, c.who) and (c.reply_who is null or public.warmth_link__moment_hears(p_me, m.author, c.reply_who))
$$;

create or replace function public.warmth_link__moment_json(p_me uuid, m public.warmth_link_moments, p_talk integer default 3) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare own boolean := m.author = p_me; pal boolean := own or public.warmth_link__is_friend(m.author, p_me); poll jsonb := m.body -> 'poll'; my_picks smallint[]; over boolean; o jsonb; r jsonb;
begin
  if poll is not null then
    select picks into my_picks from public.warmth_link_moment_votes where moment = m.id and who = p_me;
    over := coalesce((poll ->> 'until')::timestamptz <= now(), false);
    -- 總票數是這一題的結果，大家都一樣；誰投了什麼不說，作者也看不到。還沒投的人先看不到票數，才不會被帶著走
    poll := poll || jsonb_build_object('over', over, 'mine', coalesce(to_jsonb(my_picks), '[]'::jsonb), 'total', (select count(*) from public.warmth_link_moment_votes where moment = m.id));
    if own or over or my_picks is not null then
      poll := poll || jsonb_build_object('sums', (select jsonb_agg((select count(*) from public.warmth_link_moment_votes v where v.moment = m.id and i = any (v.picks)) order by i) from generate_series(0, jsonb_array_length(poll -> 'options') - 1) i));
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('k', q.kind, 'n', q.n, 'who', q.who) order by q.n desc, q.first), '[]'::jsonb) into r from (
    select x.kind, count(*) as n, min(x.at) as first, (array_agg(x.who order by x.at))[1:20] as who from public.warmth_link_moment_reacts x
     where x.moment = m.id and public.warmth_link__moment_hears(p_me, m.author, x.who) group by x.kind) q;
  o := (m.body - 'poll') || jsonb_strip_nulls(jsonb_build_object('id', m.id, 'author', m.author, 'kind', m.kind, 'text', m.text, 'at', m.at, 'until', m.until, 'edited', m.edited_at is not null,
      'topics', to_jsonb(m.topics), 'poll', poll, 'pal', pal, 'talk', m.talk, 'forward', m.forward, 'reacts', r,
      'mine', (select x.kind from public.warmth_link_moment_reacts x where x.moment = m.id and x.who = p_me),
      'said', public.warmth_link__moment_talk(p_me, m, null, p_talk), 'talks', public.warmth_link__moment_talks(p_me, m)))
    || jsonb_build_object('tagged', (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(coalesce(m.body -> 'tagged', '[]'::jsonb)) x   -- 不認識的人只是文字，不給編號
         where (x ->> 'id')::uuid in (p_me, m.author) or public.warmth_link__is_friend(p_me, (x ->> 'id')::uuid)));
  if own then
    o := o || jsonb_strip_nulls(jsonb_build_object('who', m.who, 'tags', to_jsonb(m.tags), 'people', to_jsonb(m.people), 'state', case when m.at > now() then 'later' when m.hidden_at is not null then 'hidden' when m.until <= now() then 'past' end));
  end if;
  return o;
end $$;

-- 名字：備註、兩人說好的暱稱、對方的暱稱都給，畫面自己挑。頭像只給 p_faces 裡、而且這台裝置還沒看過的
create or replace function public.warmth_link__moment_people(p_me uuid, p_ids uuid[], p_faces uuid[], p_known jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.id, jsonb_strip_nulls(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'remark', nullif(f.remark, ''), 'nick', nullif(x.nick, ''), 'friend', f.friend_id is not null, 'face', h.face,
      'avatar', case when h.face is distinct from p_known ->> p.id::text then h.avatar end))), '{}'::jsonb)
    from public.warmth_link_profiles p
    left join public.warmth_link_friends f on f.user_id = p_me and f.friend_id = p.id
    left join public.warmth_link_pairs x on x.a = least(p_me, p.id) and x.b = greatest(p_me, p.id)
    left join lateral (select left(md5(coalesce(p.avatar, '')), 10) as face, p.avatar where p.id = any (p_faces)) h on true
   where p.id = any (p_ids)
$$;
-- 一疊動態裡提到的每個人。p_faces：0 不給頭像（按了回應、留言之後的回傳）、1 作者、2 留言的人也要（單獨一則的頁面）
create or replace function public.warmth_link__moment_pack(p_me uuid, p_posts jsonb, p_known jsonb default '{}'::jsonb, p_faces integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare ids uuid[]; faces uuid[];
begin
  select coalesce(array_agg(distinct v::uuid), '{}') into ids from (select jsonb_path_query(p_posts, '$[*].author') #>> '{}' as v) q;
  faces := case when p_faces > 0 then ids || p_me else '{}' end;
  if p_faces > 1 then faces := faces || array(select distinct (jsonb_path_query(p_posts, '$[*].said[*].who') #>> '{}')::uuid); end if;
  ids := ids || p_me || array(select distinct v::uuid from (
    select jsonb_path_query(p_posts, '$[*].reacts[*].who[*]') #>> '{}' as v union all select jsonb_path_query(p_posts, '$[*].said[*].who') #>> '{}'
    union all select jsonb_path_query(p_posts, '$[*].said[*].to') #>> '{}' union all select jsonb_path_query(p_posts, '$[*].tagged[*].id') #>> '{}') q);
  return public.warmth_link__moment_people(p_me, ids, faces, coalesce(p_known, '{}'::jsonb));
end $$;

-- 改了一則之後的回傳：這一則現在的樣子（頭像畫面已經有了，不再傳）
create or replace function public.warmth_link__moment_back(p_me uuid, m public.warmth_link_moments) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare j jsonb := public.warmth_link__moment_json(p_me, m);
begin return jsonb_build_object('post', j, 'people', public.warmth_link__moment_pack(p_me, jsonb_build_array(j))); end $$;

/* ---------- 內容 ---------- */
-- 檢查並整理要存的內容。d 可以是手機送來的，也可以是「舊的內容＋這次改的」；old＝已經存著的（卡片、心情沒換就照舊，不重新查）
create or replace function public.warmth_link__moment_body(p_me uuid, p_id uuid, d jsonb, old jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare b jsonb := '{}'::jsonb; x jsonb; o jsonb; ids uuid[] := '{}'; list jsonb := '[]'::jsonb; f public.warmth_link_media; p public.warmth_link_media; v text; n integer;
begin
  n := (case when jsonb_typeof(d -> 'photos') = 'array' and jsonb_array_length(d -> 'photos') > 0 then 1 else 0 end) + (case when jsonb_typeof(d -> 'video') = 'object' then 1 else 0 end) + (case when jsonb_typeof(d -> 'voice') = 'object' then 1 else 0 end);
  if n > 1 then raise exception 'LINK_BAD: 照片、影片、語音一次放一種'; end if;
  if jsonb_typeof(d -> 'photos') = 'array' and jsonb_array_length(d -> 'photos') > 0 then
    if jsonb_array_length(d -> 'photos') > 9 then raise exception 'LINK_LIMIT: 一則最多 9 張照片'; end if;
    for x in select value from jsonb_array_elements(d -> 'photos') loop
      select * into f from public.warmth_link_media where id = public.warmth_link__moment_uuid(x ->> 'id') and owner = p_me and have = parts and mime like 'image/%';
      if f.id is null then raise exception 'LINK_BAD: 有一張照片沒有傳完，拿掉再加一次'; end if;
      -- t＝小張的，動態流先看這張；沒有就用原圖
      select * into p from public.warmth_link_media where id = public.warmth_link__moment_uuid(x ->> 't') and owner = p_me and have = parts and mime like 'image/%';
      v := public.warmth_link__line(x ->> 'alt', 140); perform public.warmth_link__safe(v);
      list := list || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id', f.id, 't', p.id, 'w', coalesce(f.info -> 'w', to_jsonb(public.warmth_link__int(x, 'w', 1, 20000))), 'h', coalesce(f.info -> 'h', to_jsonb(public.warmth_link__int(x, 'h', 1, 20000))), 'alt', nullif(v, ''))));
      ids := ids || array_remove(array[f.id, p.id], null);
    end loop;
    b := b || jsonb_build_object('photos', list);
  elsif jsonb_typeof(d -> 'video') = 'object' then
    x := d -> 'video';
    select * into f from public.warmth_link_media where id = public.warmth_link__moment_uuid(x ->> 'id') and owner = p_me and have = parts and mime like 'video/%';
    if f.id is null then raise exception 'LINK_BAD: 影片沒有傳完，拿掉再加一次'; end if;
    if f.size > 20 * 1024 * 1024 then raise exception 'LINK_TOO_BIG: 影片最大 20 MB，剪短一點再放'; end if;
    select * into p from public.warmth_link_media where id = public.warmth_link__moment_uuid(x ->> 'poster') and owner = p_me and have = parts and mime like 'image/%';
    ids := array_remove(array[f.id, p.id], null);
    b := b || jsonb_build_object('video', jsonb_strip_nulls(jsonb_build_object('id', f.id, 'poster', p.id, 'w', coalesce(f.info -> 'w', p.info -> 'w'), 'h', coalesce(f.info -> 'h', p.info -> 'h'), 'secs', f.info -> 'secs')));
  elsif jsonb_typeof(d -> 'voice') = 'object' then
    x := d -> 'voice';
    select * into f from public.warmth_link_media where id = public.warmth_link__moment_uuid(x ->> 'id') and owner = p_me and have = parts and mime like 'audio/%';
    n := public.warmth_link__int(x, 'secs', 1, 61);
    if f.id is null or n is null then raise exception 'LINK_BAD: 語音沒有傳完，重錄一次'; end if;
    select coalesce(jsonb_agg(round(least(greatest(value::text::numeric, 0), 1), 2)), '[]'::jsonb) into list from (select value from jsonb_array_elements(case when jsonb_typeof(x -> 'wave') = 'array' then x -> 'wave' else '[]'::jsonb end) where jsonb_typeof(value) = 'number' limit 48) w;
    ids := array[f.id]; b := b || jsonb_build_object('voice', jsonb_build_object('id', f.id, 'secs', least(n, 60), 'wave', list));
  end if;
  perform public.warmth_link__media_use(p_me, 'moment:' || p_id, ids);

  v := public.warmth_link__line(d ->> 'place', 40);
  if v <> '' then perform public.warmth_link__safe(v); b := b || jsonb_build_object('place', v); end if;
  if jsonb_typeof(d -> 'mood') = 'object' then
    if d -> 'mood' = old -> 'mood' then b := b || jsonb_build_object('mood', d -> 'mood');
    else
      if coalesce(d -> 'mood' ->> 'key', '') not in ('study', 'game', 'busy', 'rest', 'work', 'music', 'read', 'travel', 'custom') then raise exception 'LINK_BAD: 沒有這種狀態'; end if;
      v := public.warmth_link__line(d -> 'mood' ->> 'text', 24); perform public.warmth_link__safe(v);
      if v = '' and d -> 'mood' ->> 'key' = 'custom' then raise exception 'LINK_BAD: 寫一下現在的狀態'; end if;
      b := b || jsonb_build_object('mood', jsonb_strip_nulls(jsonb_build_object('key', d -> 'mood' ->> 'key', 'icon', substring(d -> 'mood' ->> 'icon' from '^[a-z0-9-]{1,24}$'), 'text', v, 'emoji', nullif(left(btrim(coalesce(d -> 'mood' ->> 'emoji', '')), 8), ''))));
    end if;
  end if;
  if jsonb_typeof(d -> 'card') = 'object' then
    if d -> 'card' ->> 't' = old -> 'card' ->> 't' and d -> 'card' ->> 'id' = old -> 'card' ->> 'id' then b := b || jsonb_build_object('card', old -> 'card');
    else
      o := public.warmth_link__card(p_me, null, d -> 'card') - 'body';
      if octet_length(o::text) > 6000 then raise exception 'LINK_TOO_BIG: 這張卡片放不進動態'; end if;
      b := b || jsonb_build_object('card', o);
    end if;
  end if;
  if jsonb_typeof(d -> 'poll') = 'object' then
    x := d -> 'poll'; list := '[]'::jsonb;
    for v in select public.warmth_link__line(t, 40) from unnest(public.warmth_link__moment_list(x -> 'options')) t loop
      if v <> '' and not list ? v then perform public.warmth_link__safe(v); list := list || to_jsonb(v); end if;
    end loop;
    if jsonb_array_length(list) not between 2 and 6 then raise exception 'LINK_BAD: 投票要有 2 到 6 個不一樣的選項'; end if;
    n := public.warmth_link__int(x, 'hours', 1, 720);
    b := b || jsonb_build_object('poll', jsonb_strip_nulls(jsonb_build_object('options', list, 'multi', coalesce(x -> 'multi' = 'true'::jsonb, false), 'hours', n)));
  end if;
  if d -> 'ask' = 'true'::jsonb then b := b || '{"ask":true}'::jsonb; end if;
  if jsonb_typeof(d -> 'anon') = 'object' then
    v := public.warmth_link__moment_text(d -> 'anon' ->> 'ask');
    if v = '' or char_length(v) > 300 then raise exception 'LINK_BAD: 匿名的問題要在 300 字以內'; end if;
    perform public.warmth_link__safe(v); b := b || jsonb_build_object('anon', jsonb_build_object('ask', v));
  end if;
  if octet_length(b::text) > 15000 then raise exception 'LINK_TOO_BIG: 這則動態放的東西太多了'; end if;
  return b;
end $$;

-- 給誰看：標籤要是自己的、人要是自己的好友
create or replace function public.warmth_link__moment_who(p_me uuid, d jsonb, out who text, out tags uuid[], out people uuid[], out shut uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  who := coalesce(nullif(d ->> 'who', ''), 'friends'); tags := '{}'; people := '{}'; shut := '{}';
  if who not in ('all', 'friends', 'tags', 'except', 'me') then raise exception 'LINK_BAD: 選一下要給誰看'; end if;
  if who = 'all' and public.warmth_link__minor(p_me) then who := 'friends'; end if;
  if who in ('tags', 'except') then
    tags := array(select t.id from public.warmth_link_tags t where t.pid = p_me and t.id::text = any (public.warmth_link__moment_list(d -> 'tags')) limit 50);
    people := array(select f.friend_id from public.warmth_link_friends f where f.user_id = p_me and f.friend_id::text = any (public.warmth_link__moment_list(d -> 'people')) limit 500);
    if cardinality(tags) + cardinality(people) = 0 then raise exception 'LINK_BAD: 還沒選要給誰看，選一個標籤或一位好友'; end if;
    if who = 'except' then shut := array(select distinct g.friend from public.warmth_link_tag_members g where g.pid = p_me and g.tag = any (tags)); end if;
  end if;
end $$;

-- 寫好的內容 → 種類、話題、提到的人。p_old＝上次存的「提到誰」：對方後來改了暱稱，也不會因為我修錯字就掉了
create or replace function public.warmth_link__moment_fill(m public.warmth_link_moments, d jsonb, p_old jsonb default null) returns public.warmth_link_moments
language plpgsql stable security definer set search_path = '' as $$
declare said jsonb;
begin
  m.kind := case when m.body ? 'anon' then 'anon' when m.body ? 'poll' then 'poll' when m.body ? 'ask' then 'ask' when m.body ? 'video' then 'video' when m.body ? 'photos' then 'photo'
    when m.body ? 'voice' then 'voice' when m.body ? 'card' then 'card' when m.body ? 'mood' then 'mood' else 'text' end;
  if m.text = '' and m.kind in ('text', 'ask', 'anon', 'poll') then raise exception 'LINK_BAD: %', case m.kind when 'ask' then '寫下想問的事' when 'poll' then '寫下投票的題目' when 'anon' then '寫下回答' else '寫點什麼再發布' end; end if;
  select coalesce(array_agg(t order by o), '{}') into m.topics from (select lower(x[1]) as t, min(o) as o
    from regexp_matches(m.text, '(?<![A-Za-z0-9/&=#])#([^\s#@，。、！？；：「」『』（）()【】《》〈〉,.!?;:"''…~～]{1,30})', 'g') with ordinality r(x, o) where x[1] !~ '^\d+$' group by 1 order by 2 limit 5) q;
  -- 提到的人：真的是好友、而且文字裡真的有 @他的暱稱。名字用伺服器查到的，不信手機給的
  with old as (select (x ->> 'id')::uuid as id, x ->> 'name' as name from jsonb_array_elements(coalesce(p_old, '[]'::jsonb)) x),
    fresh as (select p.id, p.nickname as name from public.warmth_link_friends f join public.warmth_link_profiles p on p.id = f.friend_id
      where f.user_id = m.author and p.id::text = any (public.warmth_link__moment_list(d -> 'mentions')) and not exists (select from old where old.id = p.id and position('@' || old.name in m.text) > 0)),
    hit as (select id, name, position('@' || name in m.text) as pos from (select * from old union all select * from fresh) u where position('@' || name in m.text) > 0 order by 3, 1 limit 20)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by pos, id), '[]'::jsonb), coalesce(array_agg(id order by pos, id), '{}') into said, m.mentions from hit;
  m.body := (m.body - 'tagged') || case when cardinality(m.mentions) > 0 then jsonb_build_object('tagged', said) else '{}'::jsonb end;
  -- 投票的期限從發布那一刻算
  if m.body -> 'poll' ? 'hours' then m.body := jsonb_set(m.body, '{poll,until}', to_jsonb(m.at + make_interval(hours => (m.body -> 'poll' ->> 'hours')::integer))); end if;
  return m;
end $$;

/* ---------- 通知 ---------- */
create or replace function public.warmth_link__moment_name(p_to uuid, p_who uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(remark, '') from public.warmth_link_friends where user_id = p_to and friend_id = p_who), public.warmth_link__name(p_who))
$$;
-- 對方把我隱藏了、或說好不看我的動態，就不主動打擾
create or replace function public.warmth_link__moment_quiet(p_to uuid, p_who uuid, p_mute boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.warmth_link_friends where user_id = p_to and friend_id = p_who and (hidden or (p_mute and not see_them)))
$$;
-- 提到的人：記一筆互動，再推播。p_ids 之外的（看不到這則的）不通知
create or replace function public.warmth_link__moment_call(m public.warmth_link_moments, p_ids uuid[]) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid;
begin
  foreach u in array p_ids loop
    if public.warmth_link__moment_ok(u, m) and not public.warmth_link__moment_quiet(u, m.author, true) then
      insert into public.warmth_link_moment_notes(pid, moment, who, kind) values (u, m.id, m.author, 'mention') on conflict (pid, moment, who, kind) where kind in ('react', 'mention') do nothing;
      perform public.warmth_link__push(array[u], 'moment', public.warmth_link__moment_name(u, m.author), '在動態裡提到你', '/link/moment/' || m.id, 'moment:' || m.id);
    end if;
  end loop;
end $$;
-- 發布了：提到的人、把作者設成特別關注的人
create or replace function public.warmth_link__moment_tell(m public.warmth_link_moments, p_viewers uuid[]) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid;
begin
  perform public.warmth_link__moment_call(m, m.mentions);
  for u in select f.user_id from public.warmth_link_friends f where f.friend_id = m.author and f.special and f.see_them and not f.hidden and f.user_id = any (p_viewers) and not f.user_id = any (m.mentions) loop
    perform public.warmth_link__push(array[u], 'special', public.warmth_link__moment_name(u, m.author), '發了新動態', '/link/moment/' || m.id, 'moment-by:' || m.author);
  end loop;
end $$;
-- 刪掉、或改成不給這些人看：還沒送出去的推播收回來（對方可能設了安靜時段，隔天早上才會送）
create or replace function public.warmth_link__moment_hush(m public.warmth_link_moments, p_ids uuid[]) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid; newest boolean := not exists (select from public.warmth_link_moments x where x.author = m.author and x.at > m.at and x.at <= now() and x.gone_at is null);
begin
  foreach u in array p_ids loop
    perform public.warmth_link__push_off(u, 'moment:' || m.id);
    if newest then perform public.warmth_link__push_off(u, 'moment-by:' || m.author); end if;
  end loop;
end $$;
-- 定時的到時間了：有 cron 就每分鐘看一次；沒有的話，任何人打開朋友圈時順手處理
create or replace function public.warmth_link__moments_due() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare m public.warmth_link_moments; seen uuid[]; n integer := 0;
begin
  for m in select * from public.warmth_link_moments where not told and at <= now() order by at limit 20 for update skip locked loop
    update public.warmth_link_moments set told = true where id = m.id;
    if m.gone_at is null and m.hidden_at is null then
      seen := public.warmth_link__moment_viewers(m);
      perform public.warmth_link__moment_tell(m, seen);
      perform public.warmth_link__wake(seen || m.author, 'moment');
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

/* ---------- 發布、修改、刪除 ---------- */
-- d：{ text, photos:[{id,t,w,h,alt}], video:{id,poster}, voice:{id,secs,wave}, mood:{key,icon,text,emoji}, card:{t,id}, poll:{options,multi,hours}, ask, anon:{ask}, place,
--      who, tags, people, mentions:[編號], day24, at（定時）, talk, forward }
create or replace function public.warmth_link_moment_post(p_id uuid, p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); d jsonb := coalesce(p_data, '{}'::jsonb); m public.warmth_link_moments; a record; seen uuid[]; t timestamptz;
begin
  if p_id is null or jsonb_typeof(d) <> 'object' or octet_length(d::text) > 40000 then raise exception 'LINK_BAD: 這則動態的格式不對'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into m from public.warmth_link_moments where id = p_id;
  if m.id is not null then
    if m.author <> me then raise exception 'LINK_BAD: 編號重複了，再發布一次'; end if;
    return public.warmth_link__moment_back(me, m);
  end if;
  perform public.warmth_link__hit(me, 'moment', 60, interval '1 day', '今天發得夠多了，明天再發');
  if (select count(*) from public.warmth_link_moments where author = me) >= 5000 then raise exception 'LINK_LIMIT: 動態存滿了，先刪掉一些舊的'; end if;
  m.id := p_id; m.author := me; m.at := now(); m.made_at := now(); m.shut := '{}';
  if d ->> 'at' is not null then
    begin t := (d ->> 'at')::timestamptz; exception when others then raise exception 'LINK_BAD: 發布時間不對，重新選一次'; end;
    if t > now() + interval '90 days' then raise exception 'LINK_BAD: 最多排到 90 天後'; end if;
    if t > now() + interval '1 minute' then
      if (select count(*) from public.warmth_link_moments where author = me and at > now() and gone_at is null) >= 20 then raise exception 'LINK_LIMIT: 最多排 20 則，先等幾則發布'; end if;
      m.at := t;
    end if;
  end if;
  m.told := m.at <= now();
  m.until := case when d -> 'day24' = 'true'::jsonb then m.at + interval '24 hours' end;
  m.text := public.warmth_link__moment_text(d ->> 'text');
  if char_length(m.text) > 2000 then raise exception 'LINK_TOO_BIG: 文字最多 2000 字'; end if;
  perform public.warmth_link__safe(m.text);
  m.body := public.warmth_link__moment_body(me, p_id, d);
  m := public.warmth_link__moment_fill(m, d);
  select * into a from public.warmth_link__moment_who(me, d);
  m.who := a.who; m.tags := a.tags; m.people := a.people; m.shut := a.shut;
  m.talk := coalesce(d -> 'talk' <> 'false'::jsonb, true); m.forward := coalesce(d -> 'forward' <> 'false'::jsonb, true);
  insert into public.warmth_link_moments select m.*;
  seen := public.warmth_link__moment_viewers(m);
  if m.told then perform public.warmth_link__moment_tell(m, seen); end if;
  perform public.warmth_link__wake(case when m.told then seen || me else array[me] end, 'moment');
  return public.warmth_link__moment_back(me, m) || jsonb_build_object('reach', cardinality(seen));
end $$;

-- 只給要改的那幾項。photos、place… 給 null 就是拿掉；stay＝限時的留下來；now＝排程的現在就發布
create or replace function public.warmth_link_moment_edit(p_id uuid, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p jsonb := coalesce(p_patch, '{}'::jsonb); m public.warmth_link_moments; n public.warmth_link_moments; a record; d jsonb; later boolean; was uuid[]; seen uuid[]; t timestamptz;
begin
  if jsonb_typeof(p) <> 'object' or octet_length(p::text) > 40000 then raise exception 'LINK_BAD: 這則動態的格式不對'; end if;
  perform public.warmth_link__hit(me, 'moment_edit', 120, interval '1 hour', '改得太快了，等一下再試');
  select * into m from public.warmth_link_moments where id = p_id and author = me and gone_at is null for update;
  if m.id is null then raise exception 'LINK_NOT_FOUND: 看不到這則動態，可能已經刪掉了'; end if;
  n := m; later := m.at > now(); was := public.warmth_link__moment_viewers(m);
  if later and p -> 'now' = 'true'::jsonb then n.at := now();
  elsif later and p ->> 'at' is not null then
    begin t := (p ->> 'at')::timestamptz; exception when others then raise exception 'LINK_BAD: 發布時間不對，重新選一次'; end;
    if t > now() + interval '90 days' then raise exception 'LINK_BAD: 最多排到 90 天後'; end if;
    n.at := greatest(t, now());
  end if;
  if p ? 'text' then n.text := public.warmth_link__moment_text(p ->> 'text'); if char_length(n.text) > 2000 then raise exception 'LINK_TOO_BIG: 文字最多 2000 字'; end if; perform public.warmth_link__safe(n.text); end if;
  -- 投票發出去就不能換選項，不然已經投的人會變成投了別的
  d := m.body || (p - 'poll');
  if later and jsonb_typeof(p -> 'poll') = 'object' then d := d || jsonb_build_object('poll', p -> 'poll'); end if;
  n.body := public.warmth_link__moment_body(me, m.id, d, m.body);
  n := public.warmth_link__moment_fill(n, d, m.body -> 'tagged');
  if p ? 'who' then
    select * into a from public.warmth_link__moment_who(me, p);
    n.who := a.who; n.tags := a.tags; n.people := a.people; n.shut := case when m.who = 'except' and a.who = 'except' and a.tags && m.tags then array(select distinct x from unnest(m.shut || a.shut) x) else a.shut end;
  end if;
  if jsonb_typeof(p -> 'talk') = 'boolean' then n.talk := (p ->> 'talk')::boolean; end if;
  if jsonb_typeof(p -> 'forward') = 'boolean' then n.forward := (p ->> 'forward')::boolean; end if;
  if p -> 'stay' = 'true'::jsonb then n.until := null;
  elsif later then n.until := case when coalesce(p -> 'day24' = 'true'::jsonb, m.until is not null) then n.at + interval '24 hours' end; end if;
  if not later and (n.text, n.body) is distinct from (m.text, m.body) then n.edited_at := now(); end if;
  n.told := n.at <= now();
  update public.warmth_link_moments set kind = n.kind, text = n.text, body = n.body, who = n.who, tags = n.tags, people = n.people, shut = n.shut, at = n.at, until = n.until, edited_at = n.edited_at, talk = n.talk, forward = n.forward, topics = n.topics, mentions = n.mentions, told = n.told where id = m.id;
  seen := public.warmth_link__moment_viewers(n);
  if later then if n.told then perform public.warmth_link__moment_tell(n, seen); end if;
  else
    perform public.warmth_link__moment_hush(m, array(select x from unnest(was) x where not x = any (seen)));
    -- 說過的不再說一次；從文字裡拿掉的，通知也收回
    delete from public.warmth_link_moment_notes x where x.moment = m.id and x.kind = 'mention' and not x.pid = any (n.mentions);
    perform public.warmth_link__moment_call(n, array(select x from unnest(n.mentions) x where not x = any (m.mentions)));
  end if;
  perform public.warmth_link__wake(array(select distinct x from unnest(was || seen || me) x), 'moment');
  select * into n from public.warmth_link_moments where id = m.id;
  return public.warmth_link__moment_back(me, n);
end $$;

-- p_back＝復原（一天內）
create or replace function public.warmth_link_moment_drop(p_id uuid, p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments; seen uuid[];
begin
  perform public.warmth_link__hit(me, 'moment_edit', 120, interval '1 hour', '改得太快了，等一下再試');
  select * into m from public.warmth_link_moments where id = p_id and author = me for update;
  if m.id is null or (p_back and m.gone_at < now() - interval '1 day') then raise exception 'LINK_NOT_FOUND: 這則動態已經不在了'; end if;
  if p_back then m.gone_at := null; end if;
  seen := public.warmth_link__moment_viewers(m);
  update public.warmth_link_moments set gone_at = case when p_back then null else coalesce(gone_at, now()) end where id = p_id;
  if not p_back then perform public.warmth_link__moment_hush(m, seen); end if;
  perform public.warmth_link__wake(case when m.at > now() then array[me] else seen || me end, 'moment');
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 看 ---------- */
-- p_opts：{ user 只看一個人, topic 話題, special 只看特別關注, before:{at,id} 往下翻, limit, seen 打開動態流時把紅點清掉 }
create or replace function public.warmth_link_moments(p_opts jsonb default '{}'::jsonb, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o jsonb := coalesce(p_opts, '{}'::jsonb); v_user uuid := public.warmth_link__moment_uuid(o ->> 'user'); v_topic text := nullif(lower(public.warmth_link__line(o ->> 'topic', 30)), '');
  lim integer := coalesce(public.warmth_link__int(o, 'limit', 1, 30), 15); ids uuid[]; m public.warmth_link_moments; posts jsonb := '[]'::jsonb; n integer := 0; got integer; rounds integer := 0; more boolean := false;
  c_at timestamptz := 'infinity'; c_id uuid := 'ffffffff-ffff-ffff-ffff-ffffffffffff'; head jsonb;
begin
  perform public.warmth_link__hit(me, 'moment_read', 400, interval '5 minutes', '翻得太快了，等一下再看');
  if jsonb_typeof(o -> 'before') = 'object' then
    begin c_at := (o -> 'before' ->> 'at')::timestamptz; c_id := (o -> 'before' ->> 'id')::uuid; exception when others then raise exception 'LINK_BAD: 翻頁的位置不對，重新整理一次'; end;
    if c_at is null or c_id is null then raise exception 'LINK_BAD: 翻頁的位置不對，重新整理一次'; end if;
  else perform public.warmth_link__moments_due(); end if;
  if o ->> 'user' is not null then
    if v_user is null or (v_user <> me and public.warmth_link__is_blocked(me, v_user)) or not exists (select from public.warmth_link_profiles where id = v_user) then raise exception 'LINK_NOT_FOUND: 找不到這個人'; end if;
    ids := array[v_user];
    head := jsonb_strip_nulls(jsonb_build_object('user', v_user, 'state', public.warmth_link__state(me, v_user), 'days', case when v_user <> me then (select public.warmth_link__int(value, 'days', 1, 3650) from public.warmth_link_prefs where user_id = v_user and key = 'moments') end));
  else
    select coalesce(array_agg(f.friend_id), '{}') into ids from public.warmth_link_friends f join public.warmth_link_friends g on g.user_id = f.friend_id and g.friend_id = me
     where f.user_id = me and g.see_me and f.see_them and not f.hidden and (o -> 'special' is distinct from 'true'::jsonb or f.special);
    if o -> 'special' is distinct from 'true'::jsonb then ids := ids || me; end if;
  end if;
  -- 每個人先各拿一小段，合起來照時間排，再一則一則問看不看得到。看不到的多，就再往下拿，最多八輪
  <<pages>> loop
    got := 0; rounds := rounds + 1;
    for m in select z.* from (select x.id, x.at from unnest(ids) a(id) cross join lateral (
        select y.id, y.at from public.warmth_link_moments y where y.author = a.id and y.gone_at is null and (y.at, y.id) < (c_at, c_id) and (v_topic is null or v_topic = any (y.topics))
          and ((y.author = me and v_user is not null) or (y.at <= now() and (y.until is null or y.until > now()) and (y.author = me or (y.who <> 'me' and y.hidden_at is null))))
         order by y.at desc, y.id desc limit 40) x
        order by x.at desc, x.id desc limit 40) q join public.warmth_link_moments z on z.id = q.id order by z.at desc, z.id desc
    loop
      if n >= lim then more := true; exit pages; end if;
      got := got + 1; c_at := m.at; c_id := m.id;
      if public.warmth_link__moment_ok(me, m) then posts := posts || jsonb_build_array(public.warmth_link__moment_json(me, m)); n := n + 1; end if;
    end loop;
    exit when got < 40;
    if rounds >= 8 then more := true; exit; end if;
  end loop;
  if o -> 'seen' = 'true'::jsonb then
    insert into public.warmth_link_moment_marks(pid, seen_at) values (me, now()) on conflict (pid) do update set seen_at = excluded.seen_at;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('posts', posts, 'people', public.warmth_link__moment_pack(me, posts || case when v_user is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('author', v_user)) end, p_known, 1), 'next', case when more then jsonb_build_object('at', c_at, 'id', c_id) end, 'head', head));
end $$;

create or replace function public.warmth_link_moment(p_id uuid, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments; j jsonb;
begin
  perform public.warmth_link__hit(me, 'moment_read', 400, interval '5 minutes', '翻得太快了，等一下再看');
  m := public.warmth_link__moment_get(me, p_id); j := public.warmth_link__moment_json(me, m, 40);
  return jsonb_build_object('post', j, 'people', public.warmth_link__moment_pack(me, jsonb_build_array(j), p_known, 2));
end $$;
-- 更早的留言：p_before＝現在最上面那一則的 n
create or replace function public.warmth_link_moment_talk(p_id uuid, p_before bigint, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments; j jsonb;
begin
  perform public.warmth_link__hit(me, 'moment_read', 400, interval '5 minutes', '翻得太快了，等一下再看');
  m := public.warmth_link__moment_get(me, p_id); j := public.warmth_link__moment_talk(me, m, p_before, 40);
  return jsonb_build_object('said', j, 'people', public.warmth_link__moment_pack(me, jsonb_build_array(jsonb_build_object('author', m.author, 'said', j)), p_known, 2));
end $$;

/* ---------- 回應、投票、留言 ---------- */
-- 回應和留言只開放給作者的好友：「所有人」的動態陌生人看得到，但不能拿來搭話
create or replace function public.warmth_link__moment_join(p_me uuid, p_id uuid) returns public.warmth_link_moments
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_moments := public.warmth_link__moment_get(p_me, p_id);
begin
  if m.author <> p_me and not public.warmth_link__is_friend(m.author, p_me) then raise exception 'LINK_FORBIDDEN: 加好友之後才能回應'; end if;
  if m.at > now() then raise exception 'LINK_TOO_LATE: 這則還沒發布'; end if;
  return m;
end $$;
create or replace function public.warmth_link_moment_react(p_id uuid, p_kind text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments := public.warmth_link__moment_join(me, p_id); first boolean;
begin
  if p_kind is not null and p_kind not in ('flower', 'star', 'tea', 'umbrella', 'rice', 'cake') then raise exception 'LINK_BAD: 沒有這種回應'; end if;
  perform public.warmth_link__hit(me, 'moment_react', 200, interval '1 hour', '按得太快了，等一下再試');
  if p_kind is null then
    delete from public.warmth_link_moment_reacts where moment = p_id and who = me;
    update public.warmth_link_moment_notes set react = null where moment = p_id and who = me and kind = 'react';   -- 留著空的一筆：來回按不會一直推播
  else
    first := not exists (select from public.warmth_link_moment_notes where moment = p_id and who = me and kind = 'react');
    insert into public.warmth_link_moment_reacts(moment, who, kind) values (p_id, me, p_kind) on conflict (moment, who) do update set kind = excluded.kind;
    if m.author <> me then
      insert into public.warmth_link_moment_notes(pid, moment, who, kind, react) values (m.author, p_id, me, 'react', p_kind) on conflict (pid, moment, who, kind) where kind in ('react', 'mention') do update set react = excluded.react;
      if first and not public.warmth_link__moment_quiet(m.author, me, false) then
        perform public.warmth_link__push(array[m.author], 'moment', public.warmth_link__moment_name(m.author, me), '回應了你的動態', '/link/moment/' || p_id, 'moment:' || p_id, interval '20 seconds');
      end if;
    end if;
  end if;
  perform public.warmth_link__wake(array[me, m.author], 'moment');
  return public.warmth_link__moment_back(me, m);
end $$;

create or replace function public.warmth_link_moment_vote(p_id uuid, p_picks integer[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments := public.warmth_link__moment_join(me, p_id); poll jsonb := m.body -> 'poll'; v smallint[];
begin
  if poll is null then raise exception 'LINK_BAD: 這則沒有投票'; end if;
  if (poll ->> 'until')::timestamptz <= now() then raise exception 'LINK_TOO_LATE: 投票結束了'; end if;
  v := array(select distinct x::smallint from unnest(p_picks[1:20]) x where x between 0 and jsonb_array_length(poll -> 'options') - 1 order by 1);
  if cardinality(v) = 0 or (cardinality(v) > 1 and poll -> 'multi' is distinct from 'true'::jsonb) then raise exception 'LINK_BAD: 選一個選項'; end if;
  perform public.warmth_link__hit(me, 'moment_react', 200, interval '1 hour', '按得太快了，等一下再試');
  insert into public.warmth_link_moment_votes(moment, who, picks) values (p_id, me, v) on conflict (moment, who) do update set picks = excluded.picks, at = now();
  perform public.warmth_link__wake(array[me, m.author], 'moment');
  return public.warmth_link__moment_back(me, m);
end $$;

create or replace function public.warmth_link_moment_say(p_moment uuid, p_id uuid, p_text text, p_reply uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_moments := public.warmth_link__moment_join(me, p_moment); t text := public.warmth_link__moment_text(p_text); c public.warmth_link_moment_comments; old public.warmth_link_moment_comments; url text := '/link/moment/' || p_moment; near uuid[];
begin
  if p_id is null or t = '' then raise exception 'LINK_BAD: 還沒寫字'; end if;
  if char_length(t) > 500 then raise exception 'LINK_TOO_BIG: 留言最多 500 字'; end if;
  perform public.warmth_link__safe(t);
  select * into old from public.warmth_link_moment_comments where id = p_id;
  if old.id is not null then if old.who <> me or old.moment <> p_moment then raise exception 'LINK_BAD: 編號重複了，再送一次'; end if; return public.warmth_link__moment_back(me, m); end if;
  if not m.talk and m.author <> me then raise exception 'LINK_FORBIDDEN: 這則動態關閉了留言'; end if;
  if p_reply is not null then
    select * into c from public.warmth_link_moment_comments where id = p_reply and moment = p_moment and gone_at is null and hidden_at is null;
    if c.id is null or not public.warmth_link__moment_hears(me, m.author, c.who) then raise exception 'LINK_NOT_FOUND: 這則留言已經不在了'; end if;
  end if;
  perform public.warmth_link__hit(me, 'moment_say', 80, interval '10 minutes', '留言太快了，等一下再試');
  if (select count(*) from public.warmth_link_moment_comments where moment = p_moment) >= 3000 then raise exception 'LINK_LIMIT: 這則動態的留言滿了'; end if;
  insert into public.warmth_link_moment_comments(id, moment, who, text, reply, reply_who) values (p_id, p_moment, me, t, c.id, c.who) on conflict (id) do nothing;
  if not found then return public.warmth_link__moment_back(me, m); end if;   -- 同一則同時送了兩次
  if c.who is not null and c.who <> me and public.warmth_link__moment_ok(c.who, m) and public.warmth_link__moment_hears(c.who, m.author, me) then
    insert into public.warmth_link_moment_notes(pid, moment, who, kind, comment) values (c.who, p_moment, me, 'reply', p_id);
    if not public.warmth_link__moment_quiet(c.who, me, false) then perform public.warmth_link__push(array[c.who], 'moment', public.warmth_link__moment_name(c.who, me), '回覆了你的留言', url, 'moment:' || p_moment, interval '10 seconds'); end if;
  end if;
  if m.author <> me and m.author is distinct from c.who then
    insert into public.warmth_link_moment_notes(pid, moment, who, kind, comment) values (m.author, p_moment, me, 'comment', p_id);
    if not public.warmth_link__moment_quiet(m.author, me, false) then perform public.warmth_link__push(array[m.author], 'moment', public.warmth_link__moment_name(m.author, me), case when m.kind = 'ask' then '回答了你的問題' else '在你的動態留言' end, url, 'moment:' || p_moment, interval '10 seconds'); end if;
  end if;
  -- 正在看這則、又看得到我的人：一起互動過的共同好友
  near := array(select distinct x.who from (select who from public.warmth_link_moment_comments where moment = p_moment union select who from public.warmth_link_moment_reacts where moment = p_moment) x where public.warmth_link__moment_hears(x.who, m.author, me) limit 200);
  perform public.warmth_link__wake(near || m.author || me, 'moment');
  return public.warmth_link__moment_back(me, m);
end $$;

-- 自己的、或自己動態底下的任何一則。p_back＝復原（誰刪的誰復原）
create or replace function public.warmth_link_moment_unsay(p_id uuid, p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_moment_comments; m public.warmth_link_moments;
begin
  perform public.warmth_link__hit(me, 'moment_say', 80, interval '10 minutes', '改得太快了，等一下再試');
  select * into c from public.warmth_link_moment_comments where id = p_id for update;
  if c.id is not null then select * into m from public.warmth_link_moments where id = c.moment; end if;
  if c.id is null or me not in (c.who, m.author) or (p_back and c.gone_by is distinct from me) then raise exception 'LINK_NOT_FOUND: 這則留言已經不在了'; end if;
  update public.warmth_link_moment_comments set gone_at = case when p_back then null else coalesce(gone_at, now()) end, gone_by = case when p_back then null else coalesce(gone_by, me) end where id = p_id;
  perform public.warmth_link__wake(array_remove(array[me, m.author, c.who, c.reply_who], null), 'moment');
  -- 自己說過的話隨時可以收回，就算已經看不到那則動態
  return case when public.warmth_link__moment_ok(me, m) then public.warmth_link__moment_back(me, m) else '{"ok":true}'::jsonb end;
end $$;

/* ---------- 互動消息、紅點 ---------- */
create or replace function public.warmth_link__moment_note_ok(p_me uuid, x public.warmth_link_moment_notes) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_moments; c public.warmth_link_moment_comments;
begin
  select * into m from public.warmth_link_moments where id = x.moment;
  if not public.warmth_link__moment_ok(p_me, m) or not public.warmth_link__moment_hears(p_me, m.author, x.who) or public.warmth_link__moment_quiet(p_me, x.who, x.kind = 'mention') or (x.kind = 'react' and x.react is null) then return false; end if;
  if x.comment is not null then select * into c from public.warmth_link_moment_comments where id = x.comment; return c.id is not null and c.gone_at is null and c.hidden_at is null; end if;
  return true;
end $$;

create or replace function public.warmth_link_moment_notes(p_before jsonb default null, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c_at timestamptz := 'infinity'; c_id bigint := 9223372036854775807; old timestamptz; list jsonb; n integer; ids uuid[]; tail jsonb;
begin
  perform public.warmth_link__hit(me, 'moment_read', 400, interval '5 minutes', '翻得太快了，等一下再看');
  if jsonb_typeof(p_before) = 'object' then
    begin c_at := (p_before ->> 'at')::timestamptz; c_id := (p_before ->> 'id')::bigint; exception when others then raise exception 'LINK_BAD: 翻頁的位置不對，重新整理一次'; end;
  end if;
  select notes_at into old from public.warmth_link_moment_marks where pid = me;
  select coalesce(jsonb_agg(q.j order by q.at desc, q.id desc), '[]'::jsonb), count(*), coalesce(array_agg(distinct q.who), '{}') into list, n, ids from (
    select x.id, x.at, x.who, jsonb_strip_nulls(jsonb_build_object('id', x.id, 'at', x.at, 'kind', x.kind, 'who', x.who, 'react', x.react, 'fresh', x.at > coalesce(old, '-infinity'),
        'text', (select left(c.text, 120) from public.warmth_link_moment_comments c where c.id = x.comment), 'comment', x.comment,
        'moment', jsonb_strip_nulls(jsonb_build_object('id', m.id, 'mine', m.author = me, 'kind', m.kind, 'text', left(public.warmth_link__line(m.text, 80), 40), 'pic', coalesce(m.body #>> '{photos,0,t}', m.body #>> '{photos,0,id}', m.body #>> '{video,poster}'))))) as j
      from public.warmth_link_moment_notes x join public.warmth_link_moments m on m.id = x.moment
     where x.pid = me and (x.at, x.id) < (c_at, c_id) and public.warmth_link__moment_note_ok(me, x) order by x.at desc, x.id desc limit 30) q;
  tail := list -> -1;
  if p_before is null and list @> '[{"fresh":true}]' then   -- 別台裝置的紅點也要消；沒有新的就不叫，不然會一直互相叫
    insert into public.warmth_link_moment_marks(pid, notes_at) values (me, now()) on conflict (pid) do update set notes_at = excluded.notes_at;
    perform public.warmth_link__wake(array[me], 'moment');
  end if;
  return jsonb_strip_nulls(jsonb_build_object('list', list, 'people', public.warmth_link__moment_people(me, ids, ids, coalesce(p_known, '{}'::jsonb)), 'next', case when n = 30 then jsonb_build_object('at', tail -> 'at', 'id', tail -> 'id') end));
end $$;

-- notes＝沒看過的互動有幾則（最多算到 100）；fresh＝好友有新動態
create or replace function public.warmth_link_moment_badge() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); k public.warmth_link_moment_marks; since timestamptz;
begin
  perform public.warmth_link__hit(me, 'moment_badge', 400, interval '5 minutes', '問得太頻繁了，等一下再試');
  perform public.warmth_link__moments_due();
  select * into k from public.warmth_link_moment_marks where pid = me; since := greatest(coalesce(k.seen_at, '-infinity'), now() - interval '30 days');
  return jsonb_build_object(
    'notes', (select count(*) from (select 1 from public.warmth_link_moment_notes x where x.pid = me and x.at > coalesce(k.notes_at, '-infinity') and public.warmth_link__moment_note_ok(me, x) limit 100) q),
    'fresh', exists (select from public.warmth_link_friends f join public.warmth_link_friends g on g.user_id = f.friend_id and g.friend_id = me
      cross join lateral (select y as m from public.warmth_link_moments y where y.author = f.friend_id and y.at > since and y.at <= now() and y.gone_at is null and y.hidden_at is null and y.who <> 'me' and (y.until is null or y.until > now()) order by y.at desc limit 10) q
      where f.user_id = me and g.see_me and f.see_them and not f.hidden and public.warmth_link__moment_ok(me, q.m)));
end $$;

/* ---------- 給誰看的設定 ---------- */
-- 照這樣發，現在有幾位好友看得到。closed＝還沒讓他們看動態的好友
create or replace function public.warmth_link_moment_reach(p_who text default 'friends', p_tags uuid[] default null, p_people uuid[] default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids uuid[];
begin
  perform public.warmth_link__hit(me, 'moment_read', 400, interval '5 minutes', '改得太快了，等一下再試');
  ids := array(select f.friend_id from public.warmth_link_friends f where f.user_id = me and f.see_me and p_who is distinct from 'me' and public.warmth_link__sees(f.friend_id, me, coalesce(p_who, 'friends'), p_tags, p_people) order by f.created_at);
  return jsonb_build_object('n', cardinality(ids), 'ids', to_jsonb(ids[1:500]), 'friends', (select count(*) from public.warmth_link_friends where user_id = me), 'closed', (select count(*) from public.warmth_link_friends where user_id = me and not see_me));
end $$;
-- 寫的時候先看一眼要放進去的卡片長什麼樣子（標題和封面只有伺服器知道）。
-- 有些卡片一做出來就記下「分享過了」：現在只是看看，還沒發，所以做完就把那些紀錄退回去（變數留得住，寫進表裡的留不住）
create or replace function public.warmth_link_moment_card(p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o jsonb;
begin
  perform public.warmth_link__hit(me, 'moment_read', 400, interval '5 minutes', '換得太快了，等一下再試');
  begin
    o := public.warmth_link__card(me, null, p_card);
    raise exception 'LINK_PEEK: 只是先看看，不留下紀錄' using errcode = 'YW001';
  exception when sqlstate 'YW001' then null; end;
  return o - 'body';
end $$;
-- 草稿裡的照片、影片、語音先留著，不然兩天後會被當成沒人用的清掉。回傳還在的那些；給空的＝草稿沒有了
create or replace function public.warmth_link_moment_draft(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__hit(me, 'moment_draft', 200, interval '10 minutes', '存得太快了，等一下再試');
  if coalesce(cardinality(p_ids), 0) > 24 then raise exception 'LINK_LIMIT: 草稿裡的照片太多了'; end if;
  return jsonb_build_object('kept', to_jsonb(public.warmth_link__media_use(me, 'momentdraft:' || me, p_ids)));
end $$;
-- 一次改很多位：開放、關上我的動態；看、不看他們的動態
create or replace function public.warmth_link_moment_doors(p_open uuid[] default null, p_shut uuid[] default null, p_show uuid[] default null, p_mute uuid[] default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids uuid[];
begin
  if coalesce(cardinality(p_open), 0) + coalesce(cardinality(p_shut), 0) + coalesce(cardinality(p_show), 0) + coalesce(cardinality(p_mute), 0) > 2000 then raise exception 'LINK_LIMIT: 一次改太多人了，分幾次改'; end if;
  perform public.warmth_link__hit(me, 'moment_edit', 120, interval '1 hour', '改得太快了，等一下再試');
  with hit as (update public.warmth_link_friends set see_me = friend_id = any (coalesce(p_open, '{}')) where user_id = me and (friend_id = any (coalesce(p_open, '{}')) or friend_id = any (coalesce(p_shut, '{}'))) returning friend_id) select coalesce(array_agg(friend_id), '{}') into ids from hit;
  update public.warmth_link_friends set see_them = friend_id = any (coalesce(p_show, '{}')) where user_id = me and (friend_id = any (coalesce(p_show, '{}')) or friend_id = any (coalesce(p_mute, '{}')));
  perform public.warmth_link__wake(ids || me, 'moment');
  return jsonb_build_object('open', (select count(*) from public.warmth_link_friends where user_id = me and see_me), 'friends', (select count(*) from public.warmth_link_friends where user_id = me));
end $$;

/* ---------- 卡片、檢舉 ---------- */
-- 傳到聊天室：那裡每個人都看得到這則，才帶出開頭的字和封面；不然只說是誰的動態，點開由 __moment_ok 決定
create or replace function public.warmth_link__card_moment(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare m public.warmth_link_moments := public.warmth_link__moment_get(p_me, public.warmth_link__moment_uuid(p_card ->> 'id')); all_see boolean; maker text := public.warmth_link__name(m.author); t text;
begin
  if m.author <> p_me and not m.forward then raise exception 'LINK_FORBIDDEN: 作者沒有開放分享這則動態'; end if;
  if m.at > now() then raise exception 'LINK_TOO_LATE: 還沒發布的動態不能分享'; end if;
  if p_room is null then all_see := public.warmth_link__moment_ok(gen_random_uuid(), m);   -- 放進另一則動態：讀的人是誰都有可能，用一個陌生人來問
  else select count(*) <= 60 and bool_and(public.warmth_link__moment_ok(x.user_id, m)) into all_see from public.warmth_link_members x where x.room_id = p_room; end if;
  if coalesce(all_see, false) then
    t := coalesce(nullif(public.warmth_link__line(m.text, 60), ''), m.body #>> '{card,title}', nullif(m.body #>> '{mood,text}', ''), case m.kind when 'photo' then jsonb_array_length(m.body -> 'photos') || ' 張照片' when 'video' then '一段影片' when 'voice' then '一段語音' else maker || '的動態' end);
    return jsonb_strip_nulls(jsonb_build_object('id', m.id, 'title', left(t, 60), 'sub', maker, 'cover', coalesce(m.body #>> '{photos,0,t}', m.body #>> '{photos,0,id}', m.body #>> '{video,poster}'), 'body', '[動態] ' || maker));
  end if;
  return jsonb_build_object('id', m.id, 'title', maker || '的動態', 'body', '[動態] ' || maker);
end $$;

create or replace function public.warmth_link__evidence_moment(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_moments := public.warmth_link__moment_get(p_me, public.warmth_link__moment_uuid(p_ref));
begin return jsonb_build_object('target', m.author, 'evidence', jsonb_strip_nulls(jsonb_build_object('text', left(m.text, 500), 'kind', m.kind, 'photos', jsonb_array_length(m.body -> 'photos'), 'at', m.at))); end $$;
create or replace function public.warmth_link__evidence_comment(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.warmth_link_moment_comments; m public.warmth_link_moments;
begin
  select * into c from public.warmth_link_moment_comments where id = public.warmth_link__moment_uuid(p_ref) and gone_at is null;
  if c.id is not null then select * into m from public.warmth_link_moments where id = c.moment; end if;
  if c.id is null or not public.warmth_link__moment_ok(p_me, m) or not public.warmth_link__moment_hears(p_me, m.author, c.who) or (c.reply_who is not null and not public.warmth_link__moment_hears(p_me, m.author, c.reply_who)) then raise exception 'LINK_NOT_FOUND: 這則留言已經不在了'; end if;
  return jsonb_build_object('target', c.who, 'evidence', jsonb_build_object('text', c.text, 'at', c.at, 'moment', c.moment));
end $$;
create or replace function public.warmth_link__hide_moment(p_ref text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare m public.warmth_link_moments;
begin
  select * into m from public.warmth_link_moments where id = public.warmth_link__moment_uuid(p_ref) and hidden_at is null for update; if m.id is null then return; end if;
  perform public.warmth_link__wake(public.warmth_link__moment_viewers(m) || m.author, 'moment');
  update public.warmth_link_moments set hidden_at = now() where id = m.id;
end $$;
create or replace function public.warmth_link__hide_comment(p_ref text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v uuid;
begin
  update public.warmth_link_moment_comments c set hidden_at = coalesce(c.hidden_at, now()) where c.id = public.warmth_link__moment_uuid(p_ref) returning (select author from public.warmth_link_moments m where m.id = c.moment) into v;
  if v is not null then perform public.warmth_link__wake(array[v], 'moment'); end if;
end $$;

/* ---------- 每天的清理（沒有 cron 也不影響：看的時候都會看時間） ---------- */
create or replace function public.warmth_link__moments_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_link_moments where gone_at < now() - interval '1 day'; get diagnostics n = row_count;
  delete from public.warmth_link_moment_comments where gone_at < now() - interval '1 day';
  delete from public.warmth_link_moment_notes where at < now() - interval '120 days';
  -- 草稿放了九十天會被清掉，它留著的照片也放掉
  delete from public.warmth_link_media_uses u using public.warmth_link_media f where f.id = u.media and u.ref = 'momentdraft:' || f.owner and f.at < now() - interval '90 days'
    and not exists (select from public.warmth_link_prefs p where p.user_id = f.owner and p.key = 'draft:moment');
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-moments', '47 19 * * *', 'select public.warmth_link__moments_sweep()')$q$;
    execute $q$select cron.schedule('warmth-link-moments-due', '* * * * *', 'select public.warmth_link__moments_due()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_moments', 'warmth_link_moment_comments', 'warmth_link_moment_reacts', 'warmth_link_moment_votes', 'warmth_link_moment_notes', 'warmth_link_moment_marks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__moment_clean', 'warmth_link__moment_uuid', 'warmth_link__moment_list', 'warmth_link__moment_text', 'warmth_link__moment_ok', 'warmth_link__moment_hears', 'warmth_link__moment_get', 'warmth_link__moment_viewers',
    'warmth_link__moment_talk', 'warmth_link__moment_talks', 'warmth_link__moment_json', 'warmth_link__moment_people', 'warmth_link__moment_pack', 'warmth_link__moment_body', 'warmth_link__moment_who', 'warmth_link__moment_fill',
    'warmth_link__moment_name', 'warmth_link__moment_quiet', 'warmth_link__moment_call', 'warmth_link__moment_tell', 'warmth_link__moment_hush', 'warmth_link__moments_due', 'warmth_link__moment_join', 'warmth_link__moment_back', 'warmth_link__moment_note_ok', 'warmth_link__card_moment',
    'warmth_link__evidence_moment', 'warmth_link__evidence_comment', 'warmth_link__hide_moment', 'warmth_link__hide_comment', 'warmth_link__moments_sweep',
    'warmth_link_moments', 'warmth_link_moment', 'warmth_link_moment_talk', 'warmth_link_moment_post', 'warmth_link_moment_edit', 'warmth_link_moment_drop', 'warmth_link_moment_react', 'warmth_link_moment_vote',
    'warmth_link_moment_say', 'warmth_link_moment_unsay', 'warmth_link_moment_notes', 'warmth_link_moment_badge', 'warmth_link_moment_reach', 'warmth_link_moment_card', 'warmth_link_moment_draft', 'warmth_link_moment_doors']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

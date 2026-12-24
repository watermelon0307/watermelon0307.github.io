-- 個人主頁：一個人自己排的角落。主頁本身、留言板、來訪足跡。
-- 需要 20270104、20270109、20270311、20270312。可以重複執行。
--
-- 一定要成立的事：
-- · 看得到什麼由伺服器決定。不給看的方塊不會出現在回應裡，也不會露出「還有幾塊、還有幾則」。
-- · 沒有這個人、被封鎖、沒有對你開放、被檢舉後收起來，回應都是同一句 { open: false }。
-- · 來訪是兩個人都打開才有：自己沒開就不留足跡，也看不到別人的。沒有別的地方偷偷計數。
-- · 悄悄話只有主人和寫的人看得到，數目也不會算給別人聽。保護中帳號寫的字條，只有主人和他自己的好友看得到。
begin;
set local lock_timeout = '5s';

/* ---------- 表 ---------- */
create table if not exists public.warmth_link_homes (
  user_id uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  style text not null default 'mag' check (style in ('mag', 'diary', 'wall', 'ticket', 'post', 'plain')),
  accent smallint check (accent between 0 and 7),   -- null＝跟著這個人自己的顏色（頭像底色那一個）
  cover jsonb not null default '{}'::jsonb check (octet_length(cover::text) <= 300),
  facts jsonb not null default '[]'::jsonb check (jsonb_typeof(facts) = 'array' and octet_length(facts::text) <= 2000),
  layout jsonb not null default '[]'::jsonb check (jsonb_typeof(layout) = 'array' and octet_length(layout::text) <= 24000),
  who text not null default 'friends' check (who in ('all', 'friends', 'tags', 'except', 'me')),
  tags uuid[] not null default '{}',
  people uuid[] not null default '{}',
  guests text not null default 'friends' check (guests in ('all', 'friends', 'off')),   -- 誰可以留言：看得到主頁的人、好友、先不收
  visits boolean not null default false,      -- 來訪足跡：兩邊都打開才有
  show_count boolean not null default false,  -- 主頁上寫出「近 30 天幾位來過」
  rev integer not null default 0,
  held_at timestamptz,                        -- 三個人檢舉過：先收起來等人看
  at timestamptz
);
create table if not exists public.warmth_link_guestbook (
  id uuid primary key,
  home uuid not null references public.warmth_link_profiles(id) on delete cascade,
  author uuid not null references public.warmth_link_profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 200),
  paper smallint not null default 0 check (paper between 0 and 7),
  photo uuid references public.warmth_link_media(id) on delete set null,
  secret boolean not null default false,
  pinned_at timestamptz,
  hidden boolean not null default false,      -- 主人收起來：只剩主人和寫的人看得到
  held_at timestamptz,
  reply text not null default '' check (char_length(reply) <= 200),
  reply_at timestamptz,
  gone_at timestamptz,                        -- 刪掉一小時內可以復原，之後清掉
  gone_by uuid,
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_link_guestbook_home on public.warmth_link_guestbook (home, at desc, id desc);
create index if not exists warmth_link_guestbook_author on public.warmth_link_guestbook (author, at desc);
create index if not exists warmth_link_guestbook_gone on public.warmth_link_guestbook (gone_at) where gone_at is not null;
create table if not exists public.warmth_link_visits (
  home uuid not null references public.warmth_link_profiles(id) on delete cascade,
  visitor uuid not null references public.warmth_link_profiles(id) on delete cascade,
  day date not null,
  at timestamptz not null default now(),
  primary key (home, visitor, day)
);
create index if not exists warmth_link_visits_visitor on public.warmth_link_visits (visitor, at desc);
create index if not exists warmth_link_visits_at on public.warmth_link_visits (at);

-- 字條真的清掉的時候，它用到的照片也放掉
create or replace function public.warmth_link__slip_end() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.warmth_link_media_uses where ref = 'slip:' || old.id;
  return null;
end $$;
create or replace trigger warmth_link_slip_end after delete on public.warmth_link_guestbook for each row execute function public.warmth_link__slip_end();

/* ---------- 整理使用者給的內容 ---------- */
-- 可以分行的短文：去掉控制字元，空行最多留一行
create or replace function public.warmth_link__home_text(p text, p_max integer) returns text
language sql immutable security definer set search_path = '' as $$
  select left(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[\x01-\x09\x0B-\x1F\x7F]+', ' ', 'g'), E'\n[ \n]*\n', E'\n\n', 'g'), E' \n'), p_max)
$$;
create or replace function public.warmth_link__home_uuids(p jsonb) returns uuid[]
language sql immutable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x::uuid), '{}') from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) x
   where x ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;
-- 給誰看：標籤只收自己的、人只收好友。挑好的標籤後來都刪光了，就往「看不到」那一邊算
create or replace function public.warmth_link__home_audience(p_me uuid, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare w text := coalesce(p ->> 'who', 'friends'); t uuid[]; f uuid[];
begin
  if w not in ('all', 'friends', 'tags', 'except', 'me') then raise exception 'LINK_BAD: 選一個給誰看'; end if;
  if w = 'all' and public.warmth_link__minor(p_me) then w := 'friends'; end if;
  if w in ('tags', 'except') then
    select coalesce(array_agg(id), '{}') into t from public.warmth_link_tags where pid = p_me and id = any (public.warmth_link__home_uuids(p -> 'tags'));
    select coalesce(array_agg(friend_id), '{}') into f from public.warmth_link_friends where user_id = p_me and friend_id = any (public.warmth_link__home_uuids(p -> 'people'));
    if cardinality(t) + cardinality(f) = 0 then w := case w when 'tags' then 'me' else 'friends' end; end if;
    if cardinality(t) + cardinality(f) > 400 then raise exception 'LINK_LIMIT: 名單太長了，改用標籤比較快'; end if;
  end if;
  return jsonb_build_object('who', w, 'tags', to_jsonb(coalesce(t, '{}'::uuid[])), 'people', to_jsonb(coalesce(f, '{}'::uuid[])));
end $$;

-- 一塊方塊：只留認得的欄位。沒有內容的回 null（不存空的）
create or replace function public.warmth_link__home_block(p_me uuid, b jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text := b ->> 'type'; d jsonb := case when jsonb_typeof(b -> 'data') = 'object' then b -> 'data' else '{}'::jsonb end; items jsonb := '[]'::jsonb; look text; x jsonb; s text; s2 text; img text; n integer := 0; o jsonb; a jsonb; day date;
begin
  if jsonb_typeof(b) is distinct from 'object' or coalesce(b ->> 'id', '') !~ '^[a-z0-9]{2,16}$' then raise exception 'LINK_BAD: 主頁的內容格式不對，重新整理再試一次'; end if;
  if t is null or t not in ('text', 'photos', 'dates', 'now', 'links', 'guests', 'cards', 'moments', 'anon', 'lists', 'oshi', 'goods', 'vault', 'gifts') then
    raise exception 'LINK_BAD: 有一塊內容現在還放不進主頁'; end if;
  if t = 'text' then
    s := public.warmth_link__home_text(d ->> 'text', 400); if s = '' then return null; end if;
    look := case when d ->> 'look' in ('quote', 'list') then d ->> 'look' else 'plain' end;
    d := jsonb_strip_nulls(jsonb_build_object('look', look, 'text', s, 'by', case when look = 'quote' then nullif(public.warmth_link__line(d ->> 'by', 40), '') end));
  elsif t in ('photos', 'dates', 'now', 'links') then
    for x in select e from jsonb_array_elements(case when jsonb_typeof(d -> 'items') = 'array' then d -> 'items' else '[]'::jsonb end) e loop
      if jsonb_typeof(x) is distinct from 'object' then continue; end if;
      o := null; n := n + 1;
      if t = 'photos' then
        if n > 9 then raise exception 'LINK_LIMIT: 一面照片牆最多 9 張'; end if;
        if cardinality(public.warmth_link__home_uuids(jsonb_build_array(x -> 'id'))) = 1 then
          o := jsonb_strip_nulls(jsonb_build_object('id', x ->> 'id', 'cap', nullif(public.warmth_link__line(x ->> 'cap', 40), ''), 'w', public.warmth_link__int(x, 'w', 1, 9999), 'h', public.warmth_link__int(x, 'h', 1, 9999)));
        end if;
      elsif t = 'dates' then
        if n > 6 then raise exception 'LINK_LIMIT: 一塊最多 6 個日子'; end if;
        s := public.warmth_link__line(x ->> 't', 16);
        begin day := case when x ->> 'd' ~ '^[12][0-9]{3}-[0-9]{2}-[0-9]{2}$' then (x ->> 'd')::date end; exception when others then day := null; end;
        if s <> '' and day is null then raise exception 'LINK_BAD: 「%」的日期不對', s; end if;
        if s <> '' then o := jsonb_strip_nulls(jsonb_build_object('t', s, 'd', to_char(day, 'YYYY-MM-DD'), 'y', case when x ->> 'y' = 'true' then true end)); end if;
      elsif t = 'now' then
        if n > 6 then raise exception 'LINK_LIMIT: 「正在」最多放 6 樣'; end if;
        s := public.warmth_link__line(x ->> 't', 40); img := (public.warmth_link__home_uuids(jsonb_build_array(x -> 'img')))[1]::text;
        if s <> '' and x ->> 'k' in ('watch', 'listen', 'play', 'read') then
          o := jsonb_strip_nulls(jsonb_build_object('k', x ->> 'k', 't', s, 'by', nullif(public.warmth_link__line(x ->> 'by', 30), ''), 'img', img)); end if;
      else
        if n > 5 then raise exception 'LINK_LIMIT: 連結最多 5 個'; end if;
        s := public.warmth_link__line(x ->> 't', 24); s2 := btrim(coalesce(x ->> 'u', ''));
        if s2 = '' then continue; end if;
        if char_length(s2) > 300 or s2 !~* '^https?://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}(:[0-9]{2,5})?([/?#][^[:space:]<>"]*)?$' then raise exception 'LINK_BAD: 連結要是 https:// 開頭的完整網址'; end if;
        o := jsonb_strip_nulls(jsonb_build_object('t', nullif(s, ''), 'u', s2));
      end if;
      if o is not null then items := items || jsonb_build_array(o); end if;
    end loop;
    if jsonb_array_length(items) = 0 then return null; end if;
    d := jsonb_build_object('items', items) || case when t = 'photos' then jsonb_build_object('look', case when d ->> 'look' in ('film', 'wall', 'pile') then d ->> 'look' else 'grid' end) else '{}'::jsonb end;
  else d := '{}'::jsonb; end if;   -- 其他幾塊的內容各自去拿，這裡不存
  o := jsonb_strip_nulls(jsonb_build_object('id', b ->> 'id', 'type', t, 'size', case when b ->> 'size' = 'half' then 'half' else 'full' end,
    'title', nullif(public.warmth_link__line(b ->> 'title', 12), ''), 'off', case when b ->> 'off' = 'true' then true end));
  if d <> '{}'::jsonb then o := o || jsonb_build_object('data', d); end if;
  if b ->> 'who' is not null then
    a := public.warmth_link__home_audience(p_me, b);
    o := o || case when a ->> 'who' in ('tags', 'except') then a else jsonb_build_object('who', a ->> 'who') end;
  end if;
  return o;
end $$;

-- 主頁那一列；還沒動過主頁的人給一份預設的（預設值只寫在這裡）
create or replace function public.warmth_link__home_row(p uuid) returns public.warmth_link_homes
language plpgsql stable security definer set search_path = '' as $$
declare h public.warmth_link_homes;
begin
  select * into h from public.warmth_link_homes where user_id = p;
  if h.user_id is not null then return h; end if;
  h.user_id := p; h.style := 'mag'; h.cover := '{}'::jsonb; h.facts := '[]'::jsonb; h.who := 'friends'; h.tags := '{}'; h.people := '{}'; h.guests := 'friends'; h.visits := false; h.show_count := false; h.rev := 0;
  h.layout := '[{"id":"cards","type":"cards","size":"full"},{"id":"moments","type":"moments","size":"full"},{"id":"lists","type":"lists","size":"full"},{"id":"oshi","type":"oshi","size":"full"},{"id":"guests","type":"guests","size":"full"}]'::jsonb;
  return h;
end $$;

-- 把改過的欄位套上去；沒給的不動。發布和預覽走同一支，看到的就是存下來的
create or replace function public.warmth_link__home_clean(p_me uuid, h public.warmth_link_homes, p jsonb) returns public.warmth_link_homes
language plpgsql stable security definer set search_path = '' as $$
declare x jsonb; o jsonb; list jsonb; a jsonb; seen text[] := '{}'; k text; v text; own integer := 0;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 主頁的內容格式不對，重新整理再試一次'; end if;
  if octet_length(p::text) > 40000 then raise exception 'LINK_TOO_BIG: 主頁放太多了，先拿掉一兩塊再發布'; end if;
  if p ? 'style' then
    if coalesce(p ->> 'style', '') not in ('mag', 'diary', 'wall', 'ticket', 'post', 'plain') then raise exception 'LINK_BAD: 沒有這種樣式'; end if;
    h.style := p ->> 'style';
  end if;
  if p ? 'accent' then h.accent := public.warmth_link__int(p, 'accent', 0, 7); end if;
  if p ? 'cover' then
    x := p -> 'cover'; k := x ->> 'k';
    h.cover := case
      when k = 'photo' and cardinality(public.warmth_link__home_uuids(jsonb_build_array(x -> 'id'))) = 1 then
        jsonb_build_object('k', k, 'id', x ->> 'id', 'x', coalesce(public.warmth_link__int(x, 'x', 0, 100), 50), 'y', coalesce(public.warmth_link__int(x, 'y', 0, 100), 50))
      when k = 'art' and coalesce(x ->> 'n', '') ~ '^[a-z]{2,12}$' then jsonb_build_object('k', k, 'n', x ->> 'n')
      when k in ('tint', 'none') then jsonb_build_object('k', k)
      else '{}'::jsonb end;
  end if;
  if p ? 'who' then
    a := public.warmth_link__home_audience(p_me, p);
    h.who := a ->> 'who'; h.tags := public.warmth_link__home_uuids(a -> 'tags'); h.people := public.warmth_link__home_uuids(a -> 'people');
  end if;
  if p ? 'guests' then
    if coalesce(p ->> 'guests', '') not in ('all', 'friends', 'off') then raise exception 'LINK_BAD: 選一個誰可以留言'; end if;
    h.guests := p ->> 'guests';
  end if;
  if p ? 'facts' then
    list := '[]'::jsonb;
    for x in select e from jsonb_array_elements(case when jsonb_typeof(p -> 'facts') = 'array' then p -> 'facts' else '[]'::jsonb end) e loop
      k := x ->> 'k'; v := public.warmth_link__line(x ->> 'v', 20); o := null;
      if v = '' or k is null then continue; end if;
      if k in ('place', 'birth', 'star', 'pron') then
        if k = any (seen) then continue; end if;
        seen := seen || k;
        if k = 'birth' and v !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then raise exception 'LINK_BAD: 生日只要月和日'; end if;
        if k = 'star' and v not in ('牡羊座','金牛座','雙子座','巨蟹座','獅子座','處女座','天秤座','天蠍座','射手座','摩羯座','水瓶座','雙魚座') then continue; end if;
        o := jsonb_build_object('k', k, 'v', v);
      elsif k = 'own' then
        own := own + 1; if own > 3 then raise exception 'LINK_LIMIT: 自訂的資料最多 3 項'; end if;
        if public.warmth_link__line(x ->> 't', 6) = '' then continue; end if;
        o := jsonb_build_object('k', k, 't', public.warmth_link__line(x ->> 't', 6), 'v', v);
      end if;
      if o is not null then list := list || jsonb_build_array(o || case when x ->> 'all' = 'true' then '{"all":true}'::jsonb else '{}'::jsonb end); end if;
    end loop;
    perform public.warmth_link__safe(list::text); h.facts := list;
  end if;
  if p ? 'layout' then
    list := '[]'::jsonb; seen := '{}';
    if jsonb_typeof(p -> 'layout') is distinct from 'array' then raise exception 'LINK_BAD: 主頁的內容格式不對，重新整理再試一次'; end if;
    if jsonb_array_length(p -> 'layout') > 24 then raise exception 'LINK_LIMIT: 主頁最多放 24 塊'; end if;
    for x in select e from jsonb_array_elements(p -> 'layout') e loop
      o := public.warmth_link__home_block(p_me, x); if o is null then continue; end if;
      if o ->> 'id' = any (seen) then raise exception 'LINK_BAD: 有兩塊內容編號一樣，重新整理再試一次'; end if;
      seen := seen || (o ->> 'id');
      if o ->> 'type' not in ('text', 'photos', 'dates', 'now', 'links') then   -- 留言板、名片這些一頁只有一塊
        k := '=' || (o ->> 'type'); if k = any (seen) then continue; end if; seen := seen || k;
      end if;
      list := list || jsonb_build_array(o);
    end loop;
    perform public.warmth_link__safe(list::text);
    if octet_length(list::text) > 24000 then raise exception 'LINK_TOO_BIG: 主頁放太多了，先拿掉一兩塊再發布'; end if;
    h.layout := list;
  end if;
  return h;
end $$;

-- 用到哪些照片；還有把拿不到的照片從內容裡拿掉
create or replace function public.warmth_link__home_media(h public.warmth_link_homes) returns uuid[]
language sql immutable security definer set search_path = '' as $$
  select public.warmth_link__home_uuids(coalesce((select jsonb_agg(v) from (
    select h.cover -> 'id' v union all
    select i -> 'id' from jsonb_array_elements(h.layout) b, jsonb_array_elements(b -> 'data' -> 'items') i where b ->> 'type' = 'photos' union all
    select i -> 'img' from jsonb_array_elements(h.layout) b, jsonb_array_elements(b -> 'data' -> 'items') i where b ->> 'type' = 'now') x where jsonb_typeof(v) = 'string'), '[]'::jsonb))
$$;
create or replace function public.warmth_link__home_keep(h public.warmth_link_homes, p_good uuid[]) returns public.warmth_link_homes
language plpgsql immutable security definer set search_path = '' as $$
declare b jsonb; items jsonb; list jsonb := '[]'::jsonb;
begin
  if h.cover ? 'id' and not (h.cover ->> 'id')::uuid = any (p_good) then h.cover := '{}'::jsonb; end if;
  for b in select e from jsonb_array_elements(h.layout) e loop
    if b ->> 'type' = 'photos' then
      select coalesce(jsonb_agg(i order by n) filter (where (i ->> 'id')::uuid = any (p_good)), '[]'::jsonb) into items from jsonb_array_elements(b -> 'data' -> 'items') with ordinality e(i, n);
      if jsonb_array_length(items) = 0 then continue; end if;
      b := jsonb_set(b, '{data,items}', items);
    elsif b ->> 'type' = 'now' then
      select jsonb_agg(case when i ? 'img' and not (i ->> 'img')::uuid = any (p_good) then i - 'img' else i end order by n) into items from jsonb_array_elements(b -> 'data' -> 'items') with ordinality e(i, n);
      b := jsonb_set(b, '{data,items}', items);
    end if;
    list := list || jsonb_build_array(b);
  end loop;
  h.layout := list; return h;
end $$;

/* ---------- 誰看得到 ---------- */
create or replace function public.warmth_link__home_sees(p_me uuid, h public.warmth_link_homes) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.warmth_link_profiles where id = h.user_id)
    and (p_me = h.user_id or (h.held_at is null and public.warmth_link__sees(p_me, h.user_id, h.who, h.tags, h.people)))
$$;
-- 這一塊給不給這個人看（整頁看得到之後才問）
create or replace function public.warmth_link__home_shows(p_me uuid, h public.warmth_link_homes, b jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_me = h.user_id or (b ->> 'off' is distinct from 'true' and (b ->> 'who' is null
    or public.warmth_link__sees(p_me, h.user_id, b ->> 'who', public.warmth_link__home_uuids(b -> 'tags'), public.warmth_link__home_uuids(b -> 'people'))))
$$;
-- 留言板：'' 看不到、read 只能看、write 可以留。主人把留言板那一塊藏起來，整本就關上。
-- 陌生人要主人選了「看得到主頁的人都能留言」才看得到，別人的名字和頭像不會因為主頁公開就跟著公開。保護中的帳號不在陌生人那裡留名
create or replace function public.warmth_link__home_door(p_me uuid, h public.warmth_link_homes) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_me = h.user_id then 'write'
    when not public.warmth_link__home_sees(p_me, h) then ''
    when not exists (select from jsonb_array_elements(h.layout) b where b ->> 'type' = 'guests' and public.warmth_link__home_shows(p_me, h, b)) then ''
    when public.warmth_link__is_friend(h.user_id, p_me) then case when h.guests = 'off' then 'read' else 'write' end
    when h.guests = 'all' and not public.warmth_link__minor(p_me) then 'write' else '' end
$$;
-- 一張字條給不給這個人看（門開著之後才問）
create or replace function public.warmth_link__slip_sees(p_me uuid, g public.warmth_link_guestbook) returns boolean
language sql stable security definer set search_path = '' as $$
  select g.gone_at is null and not public.warmth_link__is_blocked(g.home, g.author) and (
    p_me in (g.home, g.author)
    or (not g.secret and not g.hidden and g.held_at is null and not public.warmth_link__is_blocked(p_me, g.author)
        and (not public.warmth_link__minor(g.author) or public.warmth_link__is_friend(g.author, p_me))))
$$;
create or replace function public.warmth_link__slip_json(p_me uuid, g public.warmth_link_guestbook) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', g.id, 'by', g.author, 'body', g.body, 'paper', g.paper, 'photo', g.photo, 'at', g.at,
    'secret', nullif(g.secret, false), 'pin', case when g.pinned_at is not null then true end, 'reply', nullif(g.reply, ''), 'reply_at', g.reply_at,
    'hidden', case when p_me = g.home then nullif(g.hidden, false) end, 'held', case when p_me = g.home and g.held_at is not null then true end,
    'mine', case when g.author = p_me then true end))
$$;
-- 名單：一個人只給一次，頭像沒變就不再傳
create or replace function public.warmth_link__slip_people(p_me uuid, p_ids uuid[], p_known jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'face', h.face, 'avatar', case when p_known ->> p.id::text = h.face then null else p.avatar end,
      'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = p_me and f.friend_id = p.id), ''), 'state', public.warmth_link__state(p_me, p.id))), '[]'::jsonb)
    from public.warmth_link_profiles p cross join lateral (select left(md5(coalesce(p.avatar, '')), 10) face) h where p.id = any (coalesce(p_ids, '{}'))
$$;
-- 主頁上的留言板那一塊：最近三張和總數（都只算這個人看得到的）
create or replace function public.warmth_link__slip_peek(p_me uuid, p_home uuid, p_known jsonb, p_names uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare notes jsonb; ids uuid[]; n integer;
begin
  select count(*) into n from public.warmth_link_guestbook g where g.home = p_home and public.warmth_link__slip_sees(p_me, g);
  select coalesce(jsonb_agg(public.warmth_link__slip_json(p_me, x.g) order by x.pin desc, x.at desc), '[]'::jsonb), array_agg(distinct (x.g).author) into notes, ids from (
    select g, g.pinned_at is not null pin, g.at from public.warmth_link_guestbook g where g.home = p_home and not g.hidden and public.warmth_link__slip_sees(p_me, g) order by (g.pinned_at is not null) desc, g.at desc limit 3) x;
  return jsonb_build_object('n', n, 'notes', notes, 'people', public.warmth_link__slip_people(p_names, ids, p_known));
end $$;

/* ---------- 看主頁 ---------- */
-- p_mask＝主人在預覽別人看到的樣子：對方給誰什麼備註、封鎖了誰、有沒有開足跡，都不能從預覽裡看出來
create or replace function public.warmth_link__home_view(p_me uuid, h public.warmth_link_homes, p_known jsonb default '{}'::jsonb, p_mask boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare mine boolean := p_me = h.user_id; pal boolean; b jsonb; blocks jsonb := '[]'::jsonb; door text; who_ jsonb; facts_ jsonb; book boolean := false; seen_ integer; asks boolean;
begin
  if not public.warmth_link__home_sees(p_me, h) then return jsonb_build_object('id', h.user_id, 'open', false); end if;
  pal := mine or public.warmth_link__is_friend(h.user_id, p_me); door := public.warmth_link__home_door(p_me, h);
  for b in select e from jsonb_array_elements(h.layout) e loop
    if not public.warmth_link__home_shows(p_me, h, b) or (b ->> 'type' = 'guests' and door = '') then continue; end if;
    if b ->> 'type' = 'guests' then book := true; end if;
    blocks := blocks || jsonb_build_array(case when mine then b else b - array['who', 'tags', 'people', 'off'] end);
  end loop;
  who_ := public.warmth_link__brief(case when p_mask then h.user_id else p_me end, h.user_id);
  if p_mask then who_ := (who_ - array['remark', 'mutual', 'ask']) || jsonb_build_object('state', case when pal then 'friend' else 'none' end, 'mood', public.warmth_link__mood(p_me, h.user_id)); end if;
  if not pal then
    who_ := who_ - 'mood'; if not public.warmth_link__can(h.user_id, 'handle') then who_ := who_ - 'handle'; end if;
  end if;
  select coalesce(jsonb_agg(case when mine then f else f - 'all' end order by n), '[]'::jsonb) into facts_ from jsonb_array_elements(h.facts) with ordinality e(f, n) where pal or f ->> 'all' = 'true';
  if h.visits and (mine or h.show_count) then
    select count(distinct v.visitor) into seen_ from public.warmth_link_visits v join public.warmth_link_homes o on o.user_id = v.visitor and o.visits where v.home = h.user_id and v.at > now() - interval '30 days';
  end if;
  select requests_on into asks from public.warmth_link_profiles where id = h.user_id;
  return jsonb_strip_nulls(jsonb_build_object('id', h.user_id, 'open', true, 'mine', mine, 'person', who_, 'style', h.style, 'accent', h.accent, 'at', h.at, 'seen', seen_,
      'guests', case when book then public.warmth_link__slip_peek(case when p_mask then gen_random_uuid() else p_me end, h.user_id, p_known, case when p_mask then h.user_id else p_me end) end))
    || jsonb_build_object('cover', h.cover, 'facts', facts_, 'blocks', blocks,
      'can', jsonb_build_object('write', book and door = 'write', 'book', book, 'photo', pal, 'add', not pal and asks, 'share', mine or (h.who = 'all' and not public.warmth_link__minor(h.user_id)),
        'trace', not p_mask and not mine and h.visits and (pal or not public.warmth_link__minor(p_me)) and coalesce((select o.visits from public.warmth_link_homes o where o.user_id = p_me), false)))
    || case when mine then jsonb_build_object('rev', h.rev, 'set', jsonb_build_object('who', h.who, 'tags', to_jsonb(h.tags), 'people', to_jsonb(h.people), 'guests', h.guests,
        'visits', h.visits, 'show', h.show_count, 'held', h.held_at is not null, 'protected', public.warmth_link__minor(h.user_id))) else '{}'::jsonb end;
end $$;

create or replace function public.warmth_link_home(p_user uuid default null, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); u uuid := coalesce(p_user, me); out jsonb;
begin
  perform public.warmth_link__hit(me, 'home_see', 300, interval '10 minutes', '開得太快了，等一下再看');
  out := public.warmth_link__home_view(me, public.warmth_link__home_row(u), coalesce(p_known, '{}'::jsonb));
  -- 從公開的主頁認識的人也能申請加好友：留下「在主頁看到」的紀錄。已經有別的來源（例如邀請連結）就不蓋掉它
  if (out ->> 'open')::boolean and me <> u and not public.warmth_link__is_friend(me, u) then
    insert into public.warmth_link_looks(viewer, pid, via, ref) values (me, u, 'home', '')
      on conflict (viewer, pid) do update set via = excluded.via, ref = '', at = now() where public.warmth_link_looks.at < now() - interval '2 days';
  end if;
  return out;
end $$;

-- 別人眼裡的樣子。p_as：null＝陌生人，或一位好友；p_draft＝還沒發布的內容
create or replace function public.warmth_link_home_preview(p_as uuid default null, p_draft jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); h public.warmth_link_homes := public.warmth_link__home_row(me);
begin
  perform public.warmth_link__hit(me, 'home_see', 300, interval '10 minutes', '開得太快了，等一下再看');
  if p_as is not null and not public.warmth_link__is_friend(me, p_as) then raise exception 'LINK_NOT_FRIEND: 只能預覽好友看到的樣子'; end if;
  if p_draft is not null then h := public.warmth_link__home_clean(me, h, p_draft); end if;
  return public.warmth_link__home_view(coalesce(p_as, gen_random_uuid()), h, '{}'::jsonb, true) || jsonb_build_object('preview', true);
end $$;

/* ---------- 發布 ---------- */
-- p_rev＝這台裝置改之前看到的版本。別台裝置先發布過就不蓋掉它，把現在的樣子還給你選
create or replace function public.warmth_link_home_set(p_patch jsonb, p_rev integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); h public.warmth_link_homes;
begin
  perform public.warmth_link__hit(me, 'home_set', 60, interval '10 minutes', '發布得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  h := public.warmth_link__home_row(me);
  if h.rev <> coalesce(p_rev, h.rev) then return jsonb_build_object('conflict', true, 'home', public.warmth_link__home_view(me, h)); end if;
  h := public.warmth_link__home_clean(me, h, p_patch);
  h := public.warmth_link__home_keep(h, public.warmth_link__media_use(me, 'home:' || me, public.warmth_link__home_media(h)));
  insert into public.warmth_link_homes(user_id, style, accent, cover, facts, layout, who, tags, people, guests, rev, at)
    values (me, h.style, h.accent, h.cover, h.facts, h.layout, h.who, h.tags, h.people, h.guests, h.rev + 1, now())
    on conflict (user_id) do update set style = excluded.style, accent = excluded.accent, cover = excluded.cover, facts = excluded.facts, layout = excluded.layout,
      who = excluded.who, tags = excluded.tags, people = excluded.people, guests = excluded.guests, rev = excluded.rev, at = excluded.at
    returning * into h;
  perform public.warmth_link__media_use(me, 'homedraft:' || me, '{}');
  perform public.warmth_link__wake(array(select friend_id from public.warmth_link_friends where user_id = me) || me, 'home');
  return public.warmth_link__home_view(me, h);
end $$;
-- 草稿用到的照片先留著，不然兩天後會被當成沒人用的清掉
create or replace function public.warmth_link_home_draft(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__hit(me, 'home_draft', 200, interval '10 minutes', '存得太快了，等一下再試');
  if coalesce(cardinality(p_ids), 0) > 120 then raise exception 'LINK_LIMIT: 照片太多了，先拿掉一些'; end if;
  return jsonb_build_object('kept', to_jsonb(public.warmth_link__media_use(me, 'homedraft:' || me, p_ids)));
end $$;

/* ---------- 留言板 ---------- */
create or replace function public.warmth_link_guestbook(p_user uuid default null, p_before uuid default null, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); u uuid := coalesce(p_user, me); h public.warmth_link_homes := public.warmth_link__home_row(u); door text; cur public.warmth_link_guestbook; notes jsonb; pins jsonb := '[]'::jsonb; ids uuid[]; more boolean; n integer;
begin
  perform public.warmth_link__hit(me, 'home_see', 300, interval '10 minutes', '開得太快了，等一下再看');
  door := public.warmth_link__home_door(me, h);
  if door = '' then return jsonb_build_object('id', u, 'open', false); end if;
  if p_before is not null then
    select * into cur from public.warmth_link_guestbook where id = p_before and home = u;
    if cur.id is null then raise exception 'LINK_NOT_FOUND: 留言板更新過了，重新打開一次'; end if;
  else
    select coalesce(jsonb_agg(public.warmth_link__slip_json(me, x.g) order by (x.g).pinned_at desc), '[]'::jsonb) into pins from (
      select g from public.warmth_link_guestbook g where g.home = u and g.pinned_at is not null and public.warmth_link__slip_sees(me, g) order by g.pinned_at desc limit 3) x;
  end if;
  select coalesce(jsonb_agg(public.warmth_link__slip_json(me, x.g) order by (x.g).at desc, (x.g).id desc) filter (where x.k <= 20), '[]'::jsonb), coalesce(max(x.k), 0) > 20 into notes, more from (
    select g, row_number() over (order by g.at desc, g.id desc) k from public.warmth_link_guestbook g
     where g.home = u and g.pinned_at is null and (p_before is null or (g.at, g.id) < (cur.at, cur.id)) and public.warmth_link__slip_sees(me, g) order by g.at desc, g.id desc limit 21) x;
  select count(*) into n from public.warmth_link_guestbook g where g.home = u and public.warmth_link__slip_sees(me, g);
  select array_agg(distinct (e ->> 'by')::uuid) into ids from jsonb_array_elements(pins || notes) e;
  return jsonb_build_object('id', u, 'open', true, 'mine', me = u, 'style', h.style, 'accent', h.accent, 'n', n, 'pinned', pins, 'notes', notes, 'more', more, 'who', case when h.who = 'all' and h.guests = 'all' then 'all' else 'friends' end,
    'people', public.warmth_link__slip_people(me, coalesce(ids, '{}') || u, coalesce(p_known, '{}'::jsonb)), 'can', jsonb_build_object('write', door = 'write', 'photo', me = u or public.warmth_link__is_friend(u, me)));
end $$;

create or replace function public.warmth_link_guestbook_put(p_id uuid, p_user uuid, p_body text, p_opts jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); u uuid := coalesce(p_user, me); g public.warmth_link_guestbook; o jsonb := coalesce(p_opts, '{}'::jsonb); s text := public.warmth_link__home_text(p_body, 200); pic uuid := (public.warmth_link__home_uuids(jsonb_build_array(o -> 'photo')))[1]; pal boolean := me = u or public.warmth_link__is_friend(u, me); lim integer;
begin
  if p_id is null then raise exception 'LINK_BAD: 少了編號，重新整理再試一次'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into g from public.warmth_link_guestbook where id = p_id;
  if g.id is not null then   -- 網路斷掉又送一次：給回原本那一張
    if g.author <> me or g.home <> u then raise exception 'LINK_BAD: 編號衝突，再按一次'; end if;
    return public.warmth_link__slip_json(me, g);
  end if;
  if public.warmth_link__home_door(me, public.warmth_link__home_row(u)) <> 'write' then raise exception 'LINK_FORBIDDEN: 這裡現在不能留言'; end if;
  if s = '' and pic is null then raise exception 'LINK_BAD: 先寫一句話'; end if;
  if pic is not null and not pal then raise exception 'LINK_FORBIDDEN: 加了好友才能附照片'; end if;
  perform public.warmth_link__safe(s);
  lim := case when pal then 10 else 3 end;
  if (select count(*) from public.warmth_link_guestbook where home = u and author = me and at > now() - interval '1 day') >= lim then raise exception 'LINK_LIMIT: 今天在這裡留過 % 張了，明天再來', lim; end if;
  if (select count(*) from public.warmth_link_guestbook where home = u and gone_at is null) >= 3000 then raise exception 'LINK_LIMIT: 這本留言板寫滿了'; end if;
  perform public.warmth_link__hit(me, 'slip', 40, interval '1 day', '今天留了很多張，明天再來');
  if pic is not null and cardinality(public.warmth_link__media_use(me, 'slip:' || p_id, array[pic])) = 0 then raise exception 'LINK_BAD: 照片沒有傳好，再選一次'; end if;
  insert into public.warmth_link_guestbook(id, home, author, body, paper, photo, secret)
    values (p_id, u, me, s, coalesce(public.warmth_link__int(o, 'paper', 0, 7), 0), pic, me <> u and coalesce(o ->> 'secret', '') = 'true') returning * into g;
  perform public.warmth_link__wake(array[u, me], 'home');
  if me <> u then
    perform public.warmth_link__push(array[u], 'home', public.warmth_link__name(me), case when g.secret then '在你的主頁留了一句悄悄話' else '在你的主頁留了一張字條' end, '/link/social/guestbook=' || u, 'slip:' || u, interval '20 seconds');
  end if;
  return public.warmth_link__slip_json(me, g);
end $$;

-- 主人：reply pin unpin hide show delete restore；寫的人：delete restore（刪掉的一小時內可以復原，誰刪的誰復原）
create or replace function public.warmth_link_guestbook_act(p_id uuid, p_action text, p_text text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_link_guestbook; s text;
begin
  perform public.warmth_link__hit(me, 'slip_act', 120, interval '10 minutes', '按得太快了，等一下再試');
  if p_action in ('pin', 'restore') then perform pg_advisory_xact_lock(hashtextextended(me::text, 1)); end if;
  select * into g from public.warmth_link_guestbook where id = p_id for update;
  if g.id is null or not (g.home = me or (g.author = me and p_action in ('delete', 'restore'))) or (g.gone_at is not null and p_action <> 'restore') or public.warmth_link__is_blocked(g.home, g.author) then
    raise exception 'LINK_NOT_FOUND: 這張字條已經不在了'; end if;
  case p_action
    when 'reply' then
      s := public.warmth_link__home_text(p_text, 200); perform public.warmth_link__safe(s);
      update public.warmth_link_guestbook set reply = s, reply_at = case when s = '' then null else now() end where id = p_id;
      if s <> '' and g.author <> me then
        perform public.warmth_link__push(array[g.author], 'home', public.warmth_link__name(me), '回了你的字條', '/link/social/guestbook=' || g.home, 'slipre:' || g.home, interval '10 seconds');
      end if;
    when 'pin' then
      if (select count(*) from public.warmth_link_guestbook where home = me and pinned_at is not null and gone_at is null and id <> p_id) >= 3 then raise exception 'LINK_LIMIT: 最多釘 3 張，先拿下一張'; end if;
      update public.warmth_link_guestbook set pinned_at = now() where id = p_id;
    when 'unpin' then update public.warmth_link_guestbook set pinned_at = null where id = p_id;
    when 'hide' then update public.warmth_link_guestbook set hidden = true, pinned_at = null where id = p_id;
    when 'show' then update public.warmth_link_guestbook set hidden = false where id = p_id;
    when 'delete' then update public.warmth_link_guestbook set gone_at = now(), gone_by = me where id = p_id;
    when 'restore' then
      if g.gone_at is not null and (g.gone_by <> me or g.gone_at < now() - interval '1 hour') then raise exception 'LINK_TOO_LATE: 過太久了，收不回來'; end if;
      update public.warmth_link_guestbook set gone_at = null, gone_by = null,
        pinned_at = case when (select count(*) from public.warmth_link_guestbook where home = g.home and pinned_at is not null and gone_at is null and id <> p_id) < 3 then pinned_at end where id = p_id;
    else raise exception 'LINK_BAD: 沒有這個動作';
  end case;
  select * into g from public.warmth_link_guestbook where id = p_id;
  perform public.warmth_link__wake(array[g.home, g.author], 'home');
  return public.warmth_link__slip_json(me, g) || case when g.gone_at is not null then '{"gone":true}'::jsonb else '{}'::jsonb end;
end $$;

/* ---------- 最近來訪 ---------- */
-- 打開別人的主頁時叫一次；同一天再叫只更新時間。兩邊都打開足跡才會記
create or replace function public.warmth_link_home_visit(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); h public.warmth_link_homes := public.warmth_link__home_row(p_user); fresh boolean;
begin
  if p_user is null or p_user = me or not h.visits or not (public.warmth_link__home_row(me)).visits or not public.warmth_link__home_sees(me, h) or (public.warmth_link__minor(me) and not public.warmth_link__is_friend(me, p_user)) then return jsonb_build_object('ok', false); end if;
  perform public.warmth_link__hit(me, 'visit', 300, interval '1 day', '今天逛了很多地方，明天再記');
  insert into public.warmth_link_visits(home, visitor, day) values (p_user, me, (now() at time zone 'Asia/Taipei')::date)
    on conflict (home, visitor, day) do update set at = now() returning xmax = 0 into fresh;
  if fresh then perform public.warmth_link__wake(array[p_user], 'home'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- in＝來過我這裡的，out＝我留在別人那裡的足跡。最近 30 天
create or replace function public.warmth_link_visitors(p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); h public.warmth_link_homes := public.warmth_link__home_row(me); came jsonb := '[]'::jsonb; went jsonb := '[]'::jsonb; ids uuid[];
begin
  perform public.warmth_link__hit(me, 'visitors', 120, interval '10 minutes', '開得太快了，等一下再看');
  if h.visits then
    select coalesce(jsonb_agg(jsonb_build_object('id', x.visitor, 'at', x.at) order by x.at desc), '[]'::jsonb) into came from (
      select v.visitor, v.at from public.warmth_link_visits v join public.warmth_link_homes o on o.user_id = v.visitor and o.visits
       where v.home = me and v.at > now() - interval '30 days' and not public.warmth_link__is_blocked(me, v.visitor) order by v.at desc limit 300) x;
    select coalesce(jsonb_agg(jsonb_build_object('id', x.home, 'at', x.at) order by x.at desc), '[]'::jsonb) into went from (
      select v.home, v.at from public.warmth_link_visits v where v.visitor = me and v.at > now() - interval '30 days' and not public.warmth_link__is_blocked(me, v.home) order by v.at desc limit 300) x;
  end if;
  select array_agg(distinct (e ->> 'id')::uuid) into ids from jsonb_array_elements(came || went) e;
  return jsonb_build_object('on', h.visits, 'show', h.show_count, 'in', came, 'out', went, 'people', public.warmth_link__slip_people(me, ids, coalesce(p_known, '{}'::jsonb)));
end $$;

-- 關掉足跡＝把我留在別人那裡的也一起收走
create or replace function public.warmth_link_visitors_set(p_on boolean default null, p_show boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); h public.warmth_link_homes;
begin
  perform public.warmth_link__hit(me, 'visit_set', 40, interval '10 minutes', '改得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  h := public.warmth_link__home_row(me);
  insert into public.warmth_link_homes values (h.*) on conflict (user_id) do nothing;
  update public.warmth_link_homes set visits = coalesce(p_on, visits), show_count = coalesce(p_show, show_count) and coalesce(p_on, visits) where user_id = me returning * into h;
  if not h.visits then delete from public.warmth_link_visits where visitor = me; end if;
  perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('on', h.visits, 'show', h.show_count);
end $$;
create or replace function public.warmth_link_visit_clear(p_user uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  perform public.warmth_link__hit(me, 'visit_set', 40, interval '10 minutes', '改得太快了，等一下再試');
  delete from public.warmth_link_visits where visitor = me and (p_user is null or home = p_user); get diagnostics n = row_count;
  return jsonb_build_object('gone', n);
end $$;

/* ---------- 分享與檢舉 ---------- */
-- 自己的主頁隨時能分享；別人的要公開的才行（卡片上有名字和簽名，會被沒看過的人看到）
create or replace function public.warmth_link__card_home(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := (public.warmth_link__home_uuids(jsonb_build_array(p_card -> 'id')))[1]; h public.warmth_link_homes := public.warmth_link__home_row(u); p public.warmth_link_profiles;
begin
  if u is null or not public.warmth_link__home_sees(p_me, h) or (u <> p_me and (h.who <> 'all' or public.warmth_link__minor(u))) then raise exception 'LINK_FORBIDDEN: 這個主頁不能分享'; end if;
  select * into p from public.warmth_link_profiles where id = u;
  return jsonb_strip_nulls(jsonb_build_object('id', u, 'title', left(p.nickname, 60), 'sub', coalesce(nullif(left(p.sign, 80), ''), '虹信號 ' || p.handle),
    'cover', case when h.cover ->> 'k' = 'photo' then h.cover ->> 'id' end, 'body', '[個人主頁] ' || p.nickname));
end $$;

create or replace function public.warmth_link__evidence_home(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := (public.warmth_link__home_uuids(jsonb_build_array(p_ref)))[1]; v jsonb;
begin
  if u is not null then v := public.warmth_link__home_view(p_me, public.warmth_link__home_row(u)); end if;
  if v is null or not (v ->> 'open')::boolean then raise exception 'LINK_NOT_FOUND: 這個主頁現在看不到'; end if;
  return jsonb_build_object('target', u, 'evidence', jsonb_strip_nulls(jsonb_build_object('name', v #>> '{person,nickname}', 'sign', v #>> '{person,sign}', 'cover', v #>> '{cover,id}',
    'text', (select left(string_agg(coalesce(b #>> '{data,text}', b #>> '{data,items}'), E'\n'), 1500) from jsonb_array_elements(v -> 'blocks') b where b ? 'data'))));
end $$;
create or replace function public.warmth_link__hide_home(p_ref text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := (public.warmth_link__home_uuids(jsonb_build_array(p_ref)))[1];
begin
  update public.warmth_link_homes set held_at = coalesce(held_at, now()) where user_id = u;
  if found then perform public.warmth_link__wake(array[u], 'home'); end if;
end $$;
create or replace function public.warmth_link__evidence_guestbook(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.warmth_link_guestbook;
begin
  select * into g from public.warmth_link_guestbook where id = (public.warmth_link__home_uuids(jsonb_build_array(p_ref)))[1];
  if g.id is null or public.warmth_link__home_door(p_me, public.warmth_link__home_row(g.home)) = '' or not public.warmth_link__slip_sees(p_me, g) then raise exception 'LINK_NOT_FOUND: 這張字條已經不在了'; end if;
  return jsonb_build_object('target', g.author, 'evidence', jsonb_strip_nulls(jsonb_build_object('text', g.body, 'photo', g.photo, 'home', g.home, 'at', g.at)));
end $$;
create or replace function public.warmth_link__hide_guestbook(p_ref text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.warmth_link_guestbook set held_at = coalesce(held_at, now()) where id = (public.warmth_link__home_uuids(jsonb_build_array(p_ref)))[1];
end $$;

/* ---------- 每天清理 ---------- */
create or replace function public.warmth_link__home_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_link_guestbook where gone_at < now() - interval '1 hour'; get diagnostics n = row_count;
  delete from public.warmth_link_visits where at < now() - interval '30 days';
  delete from public.warmth_link_media_uses u where u.ref like 'homedraft:%' and not exists (select from public.warmth_link_prefs p where 'homedraft:' || p.user_id = u.ref and p.key = 'draft:home');
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-home-sweep', '23 * * * *', 'select public.warmth_link__home_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_homes', 'warmth_link_guestbook', 'warmth_link_visits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__slip_end', 'warmth_link__home_text', 'warmth_link__home_uuids', 'warmth_link__home_audience', 'warmth_link__home_block', 'warmth_link__home_row', 'warmth_link__home_clean', 'warmth_link__home_media', 'warmth_link__home_keep',
    'warmth_link__home_sees', 'warmth_link__home_shows', 'warmth_link__home_door', 'warmth_link__home_view', 'warmth_link__slip_sees', 'warmth_link__slip_json', 'warmth_link__slip_people', 'warmth_link__slip_peek',
    'warmth_link_home', 'warmth_link_home_preview', 'warmth_link_home_set', 'warmth_link_home_draft', 'warmth_link_guestbook', 'warmth_link_guestbook_put', 'warmth_link_guestbook_act',
    'warmth_link_home_visit', 'warmth_link_visitors', 'warmth_link_visitors_set', 'warmth_link_visit_clear',
    'warmth_link__card_home', 'warmth_link__evidence_home', 'warmth_link__hide_home', 'warmth_link__evidence_guestbook', 'warmth_link__hide_guestbook', 'warmth_link__home_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

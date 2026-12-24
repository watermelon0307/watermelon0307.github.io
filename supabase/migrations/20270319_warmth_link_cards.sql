-- 自我介紹卡：自己做的名片、分享代碼、收藏別人的名片、傳到聊天室。
-- 需要 20270104、20270109、20270311、20270312、20270313。可以重複執行。
--
-- 一定要成立的事：
-- · 看不看得到只有一個地方判斷：warmth_link__cards_open。清單、代碼、收藏、轉傳、檢舉都走它。
-- · 分享代碼只在「所有人」的時候有用；保護中的帳號沒有代碼，「所有人」也只到好友。
-- · 本人把名片傳進聊天室或動態，看得到那則內容的人就打得開（內容裡帶著鑰匙）。改成只有自己、換代碼，鑰匙就換掉：之後再開放給好友，以前拿到的人不會跟著回來。
-- · 收藏的人看到的永遠是現在的名片；看不到了只留下名字，不留內容。
begin;
set local lock_timeout = '5s';

/* ---------- 名片 ---------- */
create table if not exists public.warmth_link_cards (
  id uuid primary key,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  purpose text not null default 'blank' check (purpose ~ '^[a-z]{2,12}$'),
  title text not null default '' check (char_length(title) <= 24),
  alt text not null default '' check (char_length(alt) <= 28),
  line text not null default '' check (char_length(line) <= 60),
  template text not null default 'press' check (template ~ '^[a-z]{2,16}$'),
  ink text not null default 'cotton' check (ink ~ '^[a-z]{2,16}$'),
  fields jsonb not null default '[]' check (jsonb_typeof(fields) = 'array' and octet_length(fields::text) <= 12000),
  photo uuid references public.warmth_link_media(id) on delete set null,
  crop jsonb not null default '{}' check (octet_length(crop::text) <= 200),
  who text not null default 'friends' check (who in ('all', 'friends', 'tags', 'except', 'me')),
  tags uuid[] not null default '{}' check (cardinality(tags) <= 40),
  people uuid[] not null default '{}' check (cardinality(people) <= 200),
  code text unique check (code ~ '^[2-9A-HJ-NP-Z]{12}$'),
  key text not null check (key ~ '^[2-9A-HJ-NP-Z]{12}$'),
  pos integer not null default 0,
  main boolean not null default false,
  hidden boolean not null default false,
  ver integer not null default 1,
  told integer not null default 1,               -- 收藏的人知道的是第幾版：同一版不重複叫
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  gone_at timestamptz                            -- 刪掉的先留著，按錯了可以復原；三十天後真的刪除
);
create index if not exists warmth_link_cards_user on public.warmth_link_cards (user_id, pos) where gone_at is null;
create unique index if not exists warmth_link_cards_main on public.warmth_link_cards (user_id) where main and gone_at is null;

-- 收藏的名片。name、purpose 是收藏那一刻的，對方收回之後只剩這些
create table if not exists public.warmth_link_card_keeps (
  n bigint generated always as identity primary key,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  card uuid references public.warmth_link_cards(id) on delete set null,
  name text not null default '' check (char_length(name) <= 24),
  purpose text not null default 'blank',
  note text not null default '' check (char_length(note) <= 200),
  folder text not null default '' check (char_length(folder) <= 10),
  key text not null default '',                  -- 靠聊天室裡的那一張打開的，之後也要打得開
  at timestamptz not null default now(),
  off_at timestamptz,                            -- 拿掉的先留一天，可以復原
  unique (user_id, card)
);
create index if not exists warmth_link_card_keeps_user on public.warmth_link_card_keeps (user_id, n desc) where off_at is null;
create index if not exists warmth_link_card_keeps_card on public.warmth_link_card_keeps (card) where off_at is null;

/* ---------- 內部 ---------- */
-- 分享代碼和鑰匙：12 個不會看錯的字，60 位元的亂數
create or replace function public.warmth_link__cards_key() returns text
language sql volatile security definer set search_path = '' as $$
  select string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', (get_byte(b.u, i) % 32) + 1, 1), '' order by i)
    from (select uuid_send(gen_random_uuid()) as u) b, unnest(array[0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 14, 15]) i
$$;

-- 這個人打不打得開這張名片。p_key 是他手上的代碼或鑰匙（沒有就空的）
create or replace function public.warmth_link__cards_open(p_me uuid, c public.warmth_link_cards, p_key text default '') returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when c.id is null or c.gone_at is not null then false
    when c.user_id = p_me then true
    when c.hidden or c.who = 'me' or public.warmth_link__is_blocked(p_me, c.user_id) then false
    when public.warmth_link__sees(p_me, c.user_id, c.who, c.tags, c.people) then true
    when coalesce(p_key, '') = '' or public.warmth_link__minor(c.user_id) then false
    else p_key = c.key or (c.who = 'all' and p_key = coalesce(c.code, '')) end
$$;

create or replace function public.warmth_link__cards_json(p_me uuid, c public.warmth_link_cards) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'purpose', c.purpose, 'title', c.title, 'alt', c.alt, 'line', c.line, 'template', c.template, 'ink', c.ink,
      'fields', c.fields, 'photo', c.photo, 'crop', c.crop, 'ver', c.ver, 'at', c.created_at, 'updated', c.updated_at,
      'code', case when c.who = 'all' and not public.warmth_link__minor(c.user_id) then c.code end)
    || case when c.user_id = p_me then jsonb_build_object('mine', true, 'who', c.who, 'tags', c.tags, 'people', c.people, 'main', c.main, 'hidden', c.hidden,
      'keeps', (select count(*) from public.warmth_link_card_keeps k where k.card = c.id and k.off_at is null)) else '{}'::jsonb end
$$;

-- 收到的欄位整理成乾淨的：種類不對就擋下來，太長的切掉，空的詞丟掉。n 是一共幾個字，text 給安全檢查用
create or replace function public.warmth_link__cards_fields(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare f jsonb; v jsonb; c jsonb; k text; l text; list text[]; d text; u text; a integer; b integer; clean jsonb := '[]'; words text[] := '{}';
begin
  if jsonb_typeof(p) is distinct from 'array' then raise exception 'LINK_BAD: 名片的欄位格式不對'; end if;
  if jsonb_array_length(p) > 14 then raise exception 'LINK_LIMIT: 一張名片最多 14 個欄位'; end if;
  for f in select x from jsonb_array_elements(p) x loop
    k := f ->> 'k'; v := f -> 'v'; l := public.warmth_link__line(f ->> 'l', 10);
    if k = 'text' then
      c := to_jsonb(public.warmth_link__line(case when jsonb_typeof(v) = 'string' then v #>> '{}' end, 160)); words := words || (c #>> '{}');
    elsif k in ('tags', 'like', 'nope') then
      select coalesce(array_agg(t order by i), '{}') into list from (
        select t, min(i) as i from (select public.warmth_link__line(x #>> '{}', 16) as t, i from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]' end) with ordinality e(x, i) where jsonb_typeof(x) = 'string') q
         where t <> '' group by t order by 2 limit 10) w;
      c := to_jsonb(list); words := words || list;
    elsif k = 'bar' then
      c := jsonb_build_object('t', public.warmth_link__line(v ->> 't', 24), 'n', coalesce(public.warmth_link__int(v, 'n', 0, 9999), 0), 'of', coalesce(public.warmth_link__int(v, 'of', 0, 9999), 0), 'u', public.warmth_link__line(v ->> 'u', 4));
      words := words || (c ->> 't') || (c ->> 'u');
    elsif k = 'when' then
      d := v ->> 'd'; a := public.warmth_link__int(v, 'a', 0, 23); b := public.warmth_link__int(v, 'b', 1, 30);
      if coalesce(d, '') !~ '^[01]{7}$' or a is null or b is null or b <= a or b - a > 24 then raise exception 'LINK_BAD: 時段填錯了，結束要晚於開始'; end if;
      c := jsonb_build_object('d', d, 'a', a, 'b', b);
    elsif k = 'link' then
      u := btrim(coalesce(v ->> 'u', ''));
      if u <> '' and (u !~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,24}(:[0-9]{2,5})?(/[^[:space:]<>"]*)?$' or char_length(u) > 200) then raise exception 'LINK_BAD: 連結要以 https:// 開頭，而且是完整的網址'; end if;
      c := jsonb_build_object('t', public.warmth_link__line(v ->> 't', 24), 'u', u); words := words || (c ->> 't') || u;
    elsif k = 'rows' then
      select coalesce(jsonb_agg(jsonb_build_array(x, y) order by i), '[]') into c from (
        select public.warmth_link__line(r ->> 0, 18) as x, public.warmth_link__line(r ->> 1, 18) as y, i from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]' end) with ordinality e(r, i) where jsonb_typeof(r) = 'array' limit 8) q
       where x <> '' or y <> '';
      words := words || array(select jsonb_array_elements_text(r) from jsonb_array_elements(c) r);
    else raise exception 'LINK_BAD: 名片的欄位格式不對'; end if;
    words := words || l; clean := clean || jsonb_build_array(jsonb_build_object('k', k, 'l', l, 'v', c));
  end loop;
  return jsonb_build_object('fields', clean, 'n', (select coalesce(sum(char_length(x)), 0) from unnest(words) x), 'text', array_to_string(words, ' '));
end $$;

-- 名片變了：自己的其他裝置、收藏的人重新讀一次
create or replace function public.warmth_link__cards_tell(c public.warmth_link_cards, p_keepers boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.warmth_link__wake(array[c.user_id], 'home');
  if p_keepers then perform public.warmth_link__wake(array(select user_id from public.warmth_link_card_keeps where card = c.id and off_at is null order by n desc limit 300), 'home'); end if;
end $$;

/* ---------- 我的名片 ---------- */
create or replace function public.warmth_link_cards() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object('max', 20, 'protected', public.warmth_link__minor(me), 'keeping', (select count(*) from public.warmth_link_card_keeps where user_id = me and off_at is null),
    'cards', (select coalesce(jsonb_agg(public.warmth_link__cards_json(me, c) order by c.pos, c.created_at, c.id), '[]'::jsonb) from public.warmth_link_cards c where c.user_id = me and c.gone_at is null));
end $$;

-- 新增或修改。p_data 只放要改的：purpose title alt line template ink fields photo crop who tags people main after（排在哪一張後面，新的才有用） done（改完了，通知收藏的人）
-- p_ver 是改之前看到的版本；別的裝置先改過就擋下來，內容一樣的重送不算。不給就直接蓋過去
create or replace function public.warmth_link_card_save(p_id uuid, p_data jsonb, p_ver integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); d jsonb := coalesce(p_data, '{}'::jsonb); o public.warmth_link_cards; c public.warmth_link_cards; f jsonb; fresh boolean := false; changed boolean; seen boolean; n numeric; k text; v_after integer;
begin
  if p_id is null or jsonb_typeof(d) <> 'object' or octet_length(d::text) > 40000 then raise exception 'LINK_BAD: 名片的格式不對'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into o from public.warmth_link_cards where id = p_id for update;
  if o.id is not null and o.user_id <> me then raise exception 'LINK_BAD: 名片編號重複，請重新開一張'; end if;
  if o.gone_at is not null then raise exception 'LINK_NOT_FOUND: 這張名片已經刪掉了'; end if;
  if o.id is null then
    if (select count(*) from public.warmth_link_cards where user_id = me and gone_at is null) >= 20 then raise exception 'LINK_LIMIT: 最多放 20 張名片，先刪掉不用的'; end if;
    perform public.warmth_link__hit(me, 'cardnew', 60, interval '1 day', '今天做的名片太多了，明天再做');
    select pos into v_after from public.warmth_link_cards where user_id = me and gone_at is null and id::text = d ->> 'after';
    if v_after is not null then update public.warmth_link_cards set pos = pos + 1 where user_id = me and pos > v_after; end if;
    insert into public.warmth_link_cards(id, user_id, key, pos) values (p_id, me, public.warmth_link__cards_key(), coalesce(v_after, (select max(pos) from public.warmth_link_cards where user_id = me), 0) + 1) returning * into o;
    fresh := true;
  else perform public.warmth_link__hit(me, 'cardsave', 900, interval '1 hour', '改得太快了，等一下再改'); end if;
  c := o;
  foreach k in array array['purpose', 'template', 'ink'] loop
    if d ? k and coalesce(d ->> k, '') !~ (case k when 'purpose' then '^[a-z]{2,12}$' else '^[a-z]{2,16}$' end) then raise exception 'LINK_BAD: 名片的格式不對'; end if;
  end loop;
  c.purpose := coalesce(d ->> 'purpose', c.purpose); c.template := coalesce(d ->> 'template', c.template); c.ink := coalesce(d ->> 'ink', c.ink);
  if d ? 'title' then c.title := public.warmth_link__line(d ->> 'title', 24); end if;
  if d ? 'alt' then c.alt := public.warmth_link__line(d ->> 'alt', 28); end if;
  if d ? 'line' then c.line := public.warmth_link__line(d ->> 'line', 60); end if;
  f := public.warmth_link__cards_fields(coalesce(d -> 'fields', c.fields)); c.fields := f -> 'fields';
  if char_length(c.title) + char_length(c.alt) + char_length(c.line) + (f ->> 'n')::integer > 700 then raise exception 'LINK_LIMIT: 名片上的字太多了，全部加起來最多 700 字'; end if;
  if d ?| array['title', 'alt', 'line', 'fields'] then perform public.warmth_link__safe(concat_ws(' ', c.title, c.alt, c.line, f ->> 'text')); end if;
  if d ? 'photo' then
    if d ->> 'photo' is null then c.photo := null; else
      begin c.photo := (public.warmth_link__media_use(me, 'card:' || p_id, array[(d ->> 'photo')::uuid]))[1]; exception when invalid_text_representation then c.photo := null; end;
      if c.photo is null then raise exception 'LINK_BAD: 照片沒有傳完，請再放一次'; end if;
    end if;
  end if;
  if jsonb_typeof(d -> 'crop') = 'object' then
    c.crop := '{}';
    foreach k in array array['x', 'y', 's'] loop
      if jsonb_typeof(d #> array['crop', k]) = 'number' then n := (d #>> array['crop', k])::numeric; c.crop := c.crop || jsonb_build_object(k, round(case k when 's' then least(4, greatest(1, n)) else least(1, greatest(0, n)) end, 4)); end if;
    end loop;
  end if;
  changed := (c.purpose, c.title, c.alt, c.line, c.template, c.ink, c.fields, c.photo, c.crop) is distinct from (o.purpose, o.title, o.alt, o.line, o.template, o.ink, o.fields, o.photo, o.crop);
  if not fresh and changed then
    if p_ver is not null and p_ver <> o.ver then raise exception 'LINK_STALE: 這張名片在別的裝置改過了'; end if;
    c.ver := o.ver + 1; c.updated_at := now();
  end if;
  if d ? 'who' then
    if coalesce(d ->> 'who', '') not in ('all', 'friends', 'tags', 'except', 'me') then raise exception 'LINK_BAD: 選一種可以看到的人'; end if;
    c.who := d ->> 'who';
    c.tags := case when c.who in ('tags', 'except') then array(select t.id from public.warmth_link_tags t where t.pid = me and t.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(d -> 'tags') = 'array' then d -> 'tags' else '[]' end)) order by t.id limit 40) else '{}' end;
    c.people := case when c.who in ('tags', 'except') then array(select x.friend_id from public.warmth_link_friends x where x.user_id = me and x.friend_id::text in (select jsonb_array_elements_text(case when jsonb_typeof(d -> 'people') = 'array' then d -> 'people' else '[]' end)) order by 1 limit 200) else '{}' end;
    if c.who in ('tags', 'except') and cardinality(c.tags) + cardinality(c.people) = 0 then raise exception 'LINK_BAD: 先選一個標籤或一位好友'; end if;
  end if;
  if c.who = 'me' and o.who <> 'me' then c.key := public.warmth_link__cards_key(); end if;
  seen := (c.who, c.tags, c.people) is distinct from (o.who, o.tags, o.people);
  if d -> 'main' = 'true'::jsonb or not exists (select from public.warmth_link_cards where user_id = me and main and gone_at is null) then
    update public.warmth_link_cards set main = false where user_id = me and main and gone_at is null and id <> p_id; c.main := true;
  end if;
  if seen or (d -> 'done' = 'true'::jsonb and c.told <> c.ver) then k := 'tell'; c.told := c.ver; else k := ''; end if;
  update public.warmth_link_cards set purpose = c.purpose, title = c.title, alt = c.alt, line = c.line, template = c.template, ink = c.ink, fields = c.fields, photo = c.photo, crop = c.crop,
    who = c.who, tags = c.tags, people = c.people, key = c.key, main = c.main, ver = c.ver, told = c.told, updated_at = c.updated_at where id = p_id returning * into c;
  if o.photo is not null and c.photo is distinct from o.photo then delete from public.warmth_link_media_uses where ref = 'card:' || p_id and media is distinct from c.photo; end if;
  if fresh or changed or seen or k = 'tell' or c.main <> o.main then perform public.warmth_link__cards_tell(c, k = 'tell'); end if;
  return public.warmth_link__cards_json(me, c);
end $$;

create or replace function public.warmth_link_card_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_cards; nxt uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  update public.warmth_link_cards set gone_at = now() where id = p_id and user_id = me and gone_at is null returning * into c;
  if c.id is null then raise exception 'LINK_NOT_FOUND: 這張名片已經不在了'; end if;
  if c.main then   -- 主名片刪掉了，下一張接手；復原的時候會還給它
    update public.warmth_link_cards set main = true where id = (select id from public.warmth_link_cards where user_id = me and gone_at is null order by pos, created_at, id limit 1) returning id into nxt;
  end if;
  with old as (delete from public.warmth_link_cards where user_id = me and gone_at < now() - interval '30 days' returning id)
    delete from public.warmth_link_media_uses where ref in (select 'card:' || id from old);
  perform public.warmth_link__cards_tell(c, true);
  return jsonb_build_object('gone', true, 'main', nxt);
end $$;

create or replace function public.warmth_link_card_restore(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_cards;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into c from public.warmth_link_cards where id = p_id and user_id = me for update;
  if c.id is null then raise exception 'LINK_NOT_FOUND: 這張名片已經不在了'; end if;
  if c.gone_at is not null then
    if (select count(*) from public.warmth_link_cards where user_id = me and gone_at is null) >= 20 then raise exception 'LINK_LIMIT: 最多放 20 張名片，先刪掉不用的'; end if;
    if c.main then update public.warmth_link_cards set main = false where user_id = me and main and gone_at is null; end if;
    update public.warmth_link_cards set gone_at = null, main = c.main or not exists (select from public.warmth_link_cards where user_id = me and main and gone_at is null) where id = p_id returning * into c;
    perform public.warmth_link__cards_tell(c, true);
  end if;
  return public.warmth_link__cards_json(me, c);
end $$;

-- 分享代碼。on＝打開（沒有就產生一組） new＝換一組，舊的立刻失效 off＝關掉。打開代碼等於讓拿到的人都能看，所以可見範圍一起改成所有人
create or replace function public.warmth_link_card_code(p_id uuid, p_action text default 'on') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_cards; v text;
begin
  if coalesce(p_action, '') not in ('on', 'new', 'off') then raise exception 'LINK_BAD: 沒有這個動作'; end if;
  select * into c from public.warmth_link_cards where id = p_id and user_id = me and gone_at is null for update;
  if c.id is null then raise exception 'LINK_NOT_FOUND: 這張名片已經不在了'; end if;
  if p_action = 'off' then
    update public.warmth_link_cards set code = null where id = p_id returning * into c;
  else
    if public.warmth_link__minor(me) then raise exception 'LINK_FORBIDDEN: 保護中的帳號不能用分享代碼，可以直接傳給好友'; end if;
    if p_action = 'new' or c.code is null then
      perform public.warmth_link__hit(me, 'cardcode:new', 30, interval '1 day', '今天換太多次代碼了，明天再換');
      loop v := public.warmth_link__cards_key(); exit when not exists (select from public.warmth_link_cards where code = v); end loop;
    end if;
    update public.warmth_link_cards set code = coalesce(v, code), key = case when p_action = 'new' then public.warmth_link__cards_key() else key end, who = 'all', tags = '{}', people = '{}' where id = p_id returning * into c;
  end if;
  perform public.warmth_link__cards_tell(c, false);
  return public.warmth_link__cards_json(me, c);
end $$;

/* ---------- 看名片 ---------- */
-- 三種找法：編號（p_code 可以一起給，是聊天室裡那一張帶著的鑰匙）、分享代碼、某個人（給主名片，沒有就給看得到的第一張）。
-- 找不到和沒開放是同一個答案；用回傳的不用錯誤，這樣猜代碼的次數才記得住
create or replace function public.warmth_link_card(p_id uuid default null, p_code text default null, p_user uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_cards; k text := public.warmth_link__code_in(left(p_code, 64)); owner public.warmth_link_profiles; kept public.warmth_link_card_keeps;
begin
  if p_id is not null then select * into c from public.warmth_link_cards where id = p_id;
    if c.id is not null and k = '' then select x.key into k from public.warmth_link_card_keeps x where x.user_id = me and x.card = c.id and x.off_at is null; end if;
  elsif k <> '' then
    perform public.warmth_link__hit(me, 'cardcode', 40, interval '10 minutes', '查得太頻繁了，等十分鐘再試');
    if k ~ '^[2-9A-HJ-NP-Z]{12}$' then select * into c from public.warmth_link_cards where code = k; end if;
  elsif p_user is not null then
    select x.* into c from public.warmth_link_cards x where x.user_id = p_user and x.gone_at is null and public.warmth_link__cards_open(me, x, '') order by x.main desc, x.pos, x.id limit 1;
  else raise exception 'LINK_BAD: 沒有指定要看哪一張名片'; end if;
  if not public.warmth_link__cards_open(me, c, k) then return jsonb_build_object('card', null); end if;
  select * into owner from public.warmth_link_profiles where id = c.user_id;
  -- 記得是從名片找到這個人的：可以打開他的名片、送申請。拿著邀請來的不要蓋掉，邀請有自己的通過方式
  if owner.id <> me and not public.warmth_link__is_friend(me, owner.id)
     and not exists (select from public.warmth_link_looks where viewer = me and pid = owner.id and via = 'invite' and at > now() - interval '2 days') then
    perform public.warmth_link__look(me, owner.id, 'card', c.title);
  end if;
  select * into kept from public.warmth_link_card_keeps where user_id = me and card = c.id and off_at is null;
  return jsonb_build_object('card', public.warmth_link__cards_json(me, c), 'person', public.warmth_link__brief(me, owner.id), 'mine', owner.id = me, 'open', owner.requests_on,
    'share', owner.id = me or (c.who = 'all' and not public.warmth_link__minor(owner.id) and public.warmth_link__can(owner.id, 'card')),
    'kept', case when kept.n is null then null else jsonb_build_object('note', kept.note, 'folder', kept.folder, 'at', kept.at) end,
    'others', (select coalesce(jsonb_agg(public.warmth_link__cards_json(me, x) order by x.main desc, x.pos, x.id), '[]'::jsonb) from (select * from public.warmth_link_cards x
      where x.user_id = owner.id and x.id <> c.id and x.gone_at is null and public.warmth_link__cards_open(me, x, '') order by x.main desc, x.pos, x.id limit 12) x));
end $$;

/* ---------- 收藏 ---------- */
-- p_data：{ on: false } 拿掉；{ on: true, note, folder, key } 收藏或改備註。沒寫的不動
create or replace function public.warmth_link_card_keep(p_id uuid, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); d jsonb := coalesce(p_data, '{}'::jsonb); c public.warmth_link_cards; x public.warmth_link_card_keeps; k text;
begin
  if p_id is null or jsonb_typeof(d) <> 'object' then raise exception 'LINK_BAD: 名片的格式不對'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into x from public.warmth_link_card_keeps where user_id = me and card = p_id for update;
  if d -> 'on' = 'false'::jsonb then
    update public.warmth_link_card_keeps set off_at = now() where n = x.n and off_at is null;
    delete from public.warmth_link_card_keeps where user_id = me and off_at < now() - interval '1 day';
    return jsonb_build_object('kept', null);
  end if;
  perform public.warmth_link__hit(me, 'cardkeep', 200, interval '1 hour', '收藏得太快了，等一下再收');
  perform public.warmth_link__safe(concat_ws(' ', d ->> 'note', d ->> 'folder'));
  if x.n is null or x.off_at is not null then
    if (select count(*) from public.warmth_link_card_keeps where user_id = me and off_at is null) >= 500 then raise exception 'LINK_LIMIT: 最多收藏 500 張名片，先整理一下'; end if;
  end if;
  select * into c from public.warmth_link_cards where id = p_id;
  k := public.warmth_link__code_in(left(d ->> 'key', 64)); if k is distinct from c.key then k := ''; end if;
  if x.n is null then
    if c.user_id = me then raise exception 'LINK_BAD: 自己的名片不用收藏'; end if;
    if not public.warmth_link__cards_open(me, c, k) then raise exception 'LINK_NOT_FOUND: 這張名片已經收回了'; end if;
    insert into public.warmth_link_card_keeps(user_id, card, name, purpose) values (me, c.id, left(coalesce(nullif(c.title, ''), public.warmth_link__name(c.user_id)), 24), c.purpose) returning * into x;   -- 名片上沒寫名字就記本人的名字
  end if;
  -- 先前是別的路徑收藏的，這次帶著鑰匙來就一起記住
  update public.warmth_link_card_keeps set off_at = null, key = case when k <> '' then k else key end, note = case when d ? 'note' then public.warmth_link__line(d ->> 'note', 200) else note end,
    folder = case when d ? 'folder' then public.warmth_link__line(d ->> 'folder', 10) else folder end where n = x.n returning * into x;
  return jsonb_build_object('kept', jsonb_build_object('note', x.note, 'folder', x.folder, 'at', x.at));
end $$;

-- 收藏的名片，一頁 24 張。p_only：{ purpose, folder, q }。看得到的給現在的樣子，看不到的只給名字
create or replace function public.warmth_link_kept(p_before bigint default null, p_only jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w jsonb := coalesce(p_only, '{}'::jsonb); q text := public.warmth_link__line(p_only ->> 'q', 30); out jsonb;
begin
  with mine as materialized (
    select k.n, k.card, k.note, k.folder, k.at, c as body, c.user_id as owner, coalesce(c.id is not null and public.warmth_link__cards_open(me, c, k.key), false) as ok, k.name, k.purpose as kind
      from public.warmth_link_card_keeps k left join public.warmth_link_cards c on c.id = k.card where k.user_id = me and k.off_at is null
  ), tidy as materialized (select m.*, case when ok then coalesce(nullif((body).title, ''), public.warmth_link__name(m.owner)) else name end as called, case when ok then (body).purpose else kind end as sort from mine m),
  page as (select * from tidy t where (p_before is null or t.n < p_before) and (w ->> 'purpose' is null or t.sort = w ->> 'purpose') and (w ->> 'folder' is null or t.folder = w ->> 'folder')
      and (q = '' or strpos(lower(concat_ws(' ', t.called, t.note, case when t.ok then (t.body).alt end, case when t.ok then public.warmth_link__name(t.owner) end)), lower(q)) > 0) order by n desc limit 25)
  select jsonb_build_object('total', (select count(*) from tidy), 'purposes', (select coalesce(jsonb_object_agg(sort, c), '{}'::jsonb) from (select sort, count(*) as c from tidy group by sort) x),
    'folders', (select coalesce(jsonb_agg(jsonb_build_object('name', folder, 'n', c) order by c desc, folder), '[]'::jsonb) from (select folder, count(*) as c from tidy where folder <> '' group by folder) x),
    'more', (select count(*) from page) > 24,
    'cards', (select coalesce(jsonb_agg(jsonb_build_object('n', p.n, 'id', p.card, 'note', p.note, 'folder', p.folder, 'at', p.at, 'name', p.called, 'purpose', p.sort, 'gone', not p.ok)
        || case when p.ok then jsonb_build_object('card', public.warmth_link__cards_json(me, p.body), 'by', public.warmth_link__name(p.owner)) else '{}'::jsonb end order by p.n desc), '[]'::jsonb) from (select * from page order by n desc limit 24) p)) into out;
  return out;
end $$;

-- 從收藏夾拿掉（對方已經收回、連編號都沒了的也可以）；p_back 是按錯了放回去
create or replace function public.warmth_link_kept_drop(p_n bigint, p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v integer;
begin
  update public.warmth_link_card_keeps set off_at = case when p_back then null else now() end where n = p_n and user_id = me and (off_at is null) <> coalesce(p_back, false);
  get diagnostics v = row_count; return jsonb_build_object('ok', v > 0);
end $$;

/* ---------- 傳到聊天室、動態 ---------- */
-- 自己的隨時可以傳；別人的要開放所有人，而且本人允許轉發。放進去的是縮好的內容（不到 4 KB，照片只有編號），聊天室裡直接畫得出來
create or replace function public.warmth_link__card_intro(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.warmth_link_cards; o jsonb; f jsonb;
begin
  if coalesce(p_card ->> 'id', '') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then select * into c from public.warmth_link_cards where id = (p_card ->> 'id')::uuid; end if;
  if not public.warmth_link__cards_open(p_me, c, '') then raise exception 'LINK_NOT_FOUND: 這張名片已經收回了，或不能轉傳'; end if;
  if c.user_id = p_me then
    if c.hidden then raise exception 'LINK_FORBIDDEN: 這張名片正在檢查，暫時不能分享'; end if;
    if c.who = 'me' then raise exception 'LINK_FORBIDDEN: 這張名片只有自己看得到，先改成好友或所有人'; end if;
  elsif c.who <> 'all' or public.warmth_link__minor(c.user_id) or not public.warmth_link__can(c.user_id, 'card') then raise exception 'LINK_FORBIDDEN: 對方沒有開放轉傳這張名片'; end if;
  f := c.fields;
  while octet_length(f::text) > 2800 loop f := f - (jsonb_array_length(f) - 1); end loop;   -- 很長的名片只帶前面幾項，點開才是全部
  o := jsonb_strip_nulls(jsonb_build_object('id', c.id, 'owner', c.user_id, 'by', public.warmth_link__name(c.user_id), 'purpose', c.purpose, 'template', c.template, 'ink', c.ink,
    'title', c.title, 'alt', nullif(c.alt, ''), 'sub', nullif(c.line, ''), 'cover', c.photo, 'crop', nullif(c.crop, '{}'::jsonb), 'fields', nullif(f, '[]'::jsonb), 'at', c.created_at,
    'code', case when c.who = 'all' and not public.warmth_link__minor(c.user_id) then c.code end,
    'k', case when c.user_id = p_me and not public.warmth_link__minor(p_me) then c.key end));
  return o || jsonb_build_object('body', '[自我介紹卡] ' || coalesce(nullif(c.title, ''), public.warmth_link__name(c.user_id)));
end $$;

/* ---------- 檢舉 ---------- */
create or replace function public.warmth_link__evidence_card(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.warmth_link_cards;
begin
  if coalesce(p_ref, '') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then select * into c from public.warmth_link_cards where id = p_ref::uuid; end if;
  -- 靠代碼或聊天室那一張看到的，打開的時候留了紀錄（looks），一樣可以檢舉
  if c.id is null or not (public.warmth_link__cards_open(p_me, c, '') or (c.gone_at is null and c.who <> 'me' and public.warmth_link__met(p_me, c.user_id))) then raise exception 'LINK_NOT_FOUND: 找不到這張名片'; end if;
  return jsonb_build_object('target', c.user_id, 'evidence', jsonb_strip_nulls(jsonb_build_object('title', c.title, 'alt', nullif(c.alt, ''), 'line', nullif(c.line, ''), 'purpose', c.purpose, 'photo', c.photo, 'fields', c.fields, 'ver', c.ver)));
end $$;
create or replace function public.warmth_link__hide_card(p_ref text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c public.warmth_link_cards;
begin
  update public.warmth_link_cards set hidden = true where id = p_ref::uuid and not hidden returning * into c;
  if c.id is not null then perform public.warmth_link__cards_tell(c, true); end if;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_cards', 'warmth_link_card_keeps'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__cards_key', 'warmth_link__cards_open', 'warmth_link__cards_json', 'warmth_link__cards_fields', 'warmth_link__cards_tell',
    'warmth_link_cards', 'warmth_link_card_save', 'warmth_link_card_drop', 'warmth_link_card_restore', 'warmth_link_card_code', 'warmth_link_card',
    'warmth_link_card_keep', 'warmth_link_kept', 'warmth_link_kept_drop', 'warmth_link__card_intro', 'warmth_link__evidence_card', 'warmth_link__hide_card']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

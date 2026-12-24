-- 坑單：動漫作品坑單與另外二十種興趣坑單的雲端那一份（同步、誰看得到、分享碼、傳到聊天）。
-- 需要 20270104、20270109、20270403、20270404、20270405。可以重複執行。
--
-- 一定要成立的事：
-- · 使用者的裝置是主要的那一份，這裡是同步與分享用的。每一個欄位各自帶時間：兩台裝置改不同的欄位，兩邊都留下；
--   改同一個欄位，後改的留下。刪除留一塊墓碑；刪掉之後又在別的裝置改它，算是「不刪了」。
-- · 別人看不看得到，全部在 __den_see 判斷：封鎖、解除好友、未成年、被檢舉藏起來，都在那裡。
--   好友設定裡「不讓他看我的朋友圈」只管朋友圈；坑單每一份有自己的範圍，不想給某個人看就用「指定好友」。
-- · 給別人看的一律經過 __den_show：待確認的、標了「不給別人看」的、設成只有自己看得到的欄位，連有沒有都不說。
--   評分與短評預設不給看；拿分享碼進來的，或本人另外打開，才給。
-- · 看不到、不存在、已收回，回的都是同一個 none，猜不出這份坑單在不在。
--   （不用 raise：raise 會把次數紀錄一起回滾，就擋不住一直亂猜分享碼的人。）
-- · 其他組可以在同一套表上放自己的收藏（推角、周邊、虛擬收藏）：kind 用自己的名字，欄位用 x. 開頭。
begin;
set local lock_timeout = '5s';

/* ---------- 表 ---------- */
create table if not exists public.warmth_link_den_revs (
  owner uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  rev bigint not null default 0,      -- 每動一列就加一；裝置記住看到第幾號，下次只拿後面的
  floor bigint not null default 0     -- 這個號碼以前的墓碑已經清掉了：比它舊的裝置要從頭對一次
);

create table if not exists public.warmth_link_den_lists (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null check (kind ~ '^[a-z]{2,16}$'),
  v jsonb not null default '{}' check (jsonb_typeof(v) = 'object' and octet_length(v::text) <= 60000),
  t jsonb not null default '{}' check (jsonb_typeof(t) = 'object' and octet_length(t::text) <= 8000),
  see text not null default 'me' check (see in ('me', 'friends', 'picked', 'public')),
  see_ids uuid[] not null default '{}' check (cardinality(see_ids) <= 500),
  reveal text[] not null default '{}' check (reveal <@ array['score', 'note']),
  code text unique check (code ~ '^[2-9A-HJ-NP-Z]{10}$'),
  hidden boolean not null default false,   -- 三個不同的人檢舉過，先只有本人看得到
  veil boolean not null default false,     -- 內容有不能給別人看的字
  rev bigint not null,
  born timestamptz not null default now(),
  at timestamptz not null default now(),
  gone timestamptz
);
create index if not exists warmth_link_den_lists_owner on public.warmth_link_den_lists (owner, rev);

create table if not exists public.warmth_link_den_items (
  id uuid primary key,
  list uuid not null references public.warmth_link_den_lists(id) on delete cascade,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  key text not null default '' check (char_length(key) <= 160),   -- 作品的比對鍵（os/den/works.mjs 算的）：w:編號@大類 或 t:正規化的名字@大類
  v jsonb not null default '{}' check (jsonb_typeof(v) = 'object' and octet_length(v::text) <= 30000),
  t jsonb not null default '{}' check (jsonb_typeof(t) = 'object' and octet_length(t::text) <= 8000),
  veil boolean not null default false,
  rev bigint not null,
  born timestamptz not null default now(),
  at timestamptz not null default now(),
  gone timestamptz
);
create index if not exists warmth_link_den_items_owner on public.warmth_link_den_items (owner, rev);
create index if not exists warmth_link_den_items_list on public.warmth_link_den_items (list);   -- 刪掉的也要：清掉整份坑單時要找它底下的

/* ---------- 一個欄位一個欄位檢查 ---------- */
-- 不合規定的值回 null（那一欄當作清空），不讓一筆怪資料害整批都存不上去。長度上限和 os/den/store.mjs 的 LIMIT 一致
create or replace function public.warmth_link__den_ok(p_what text, p_key text, p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare ty text := coalesce(jsonb_typeof(p), 'null'); s text; n numeric; cap integer;
begin
  if ty = 'null' then return null; end if;
  if p_key in ('gone', 'hide', 'main') then return case when ty = 'boolean' then p end; end if;
  if p_key = 'ord' then return case when ty = 'number' then p end; end if;
  if starts_with(p_key, 'x.') then return case when octet_length(p::text) <= 8000 then p end; end if;
  if p_what = 'item' then
    if p_key in ('title', 'sub', 'topic', 'series') then
      s := public.warmth_link__line(p #>> '{}', case p_key when 'title' then 120 when 'series' then 80 else 40 end);
      return case when ty = 'string' and s <> '' then to_jsonb(s) end;
    elsif p_key = 'cat' then return case when ty = 'string' and p #>> '{}' ~ '^[a-z]{2,12}$' then p end;
    elsif p_key = 'state' then
      return case when p #>> '{}' in ('done', 'doing', 'hold', 'drop', 'want', 'again', 'in', 'fade', 'out', 'heard', 'unsure', 'wait') then p end;
    elsif p_key in ('since', 'last') then return case when ty = 'string' and p #>> '{}' ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$' then p end;
    elsif p_key in ('year', 'times', 'score') then
      if ty <> 'number' then return null; end if;
      n := round((p #>> '{}')::numeric);
      return case when n between (case p_key when 'year' then 1800 else 0 end) and (case p_key when 'year' then 2200 when 'score' then 100 else 99999 end) then to_jsonb(n) end;
    elsif p_key = 'cover' then return case when ty = 'string' and p #>> '{}' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then p end;
    elsif p_key = 'note' then
      return case when ty = 'string' and btrim(p #>> '{}') <> '' then to_jsonb(left(regexp_replace(p #>> '{}', '[\x01-\x08\x0B-\x1F\x7F]+', '', 'g'), 1000)) end;
    elsif p_key in ('alt', 'tags') then
      if ty <> 'array' then return null; end if;
      cap := case p_key when 'alt' then 80 else 20 end;
      return (select jsonb_agg(x order by o) from (select public.warmth_link__line(e, cap) x, o from jsonb_array_elements_text(p) with ordinality q(e, o) where o <= 16) z where x <> '');
    elsif p_key = 'progress' then return case when ty = 'object' and octet_length(p::text) <= 200 then p end;
    elsif p_key = 'vers' then return case when ty = 'array' and jsonb_array_length(p) between 1 and 24 and octet_length(p::text) <= 9000 then p end;
    elsif starts_with(p_key, 'f.') then
      if ty = 'string' then return to_jsonb(left(p #>> '{}', 1000)); end if;
      return case when ty in ('number', 'boolean') or (ty = 'array' and jsonb_array_length(p) <= 24 and octet_length(p::text) <= 4000) then p end;
    end if;
  else
    if p_key = 'title' then s := public.warmth_link__line(p #>> '{}', 40); return case when ty = 'string' and s <> '' then to_jsonb(s) end;
    elsif p_key = 'note' then return case when ty = 'string' and btrim(p #>> '{}') <> '' then to_jsonb(left(p #>> '{}', 300)) end;
    elsif p_key = 'rate' then return case when p #>> '{}' in ('five', 'ten', 'off') then p end;
    elsif p_key in ('cover', 'view') then return case when ty = 'object' and octet_length(p::text) <= 2000 then p end;
    elsif p_key = 'fields' then return case when ty = 'array' and jsonb_array_length(p) <= 30 and octet_length(p::text) <= 24000 then p end;
    elsif p_key = 'priv' then return case when ty = 'array' and jsonb_array_length(p) <= 60 and octet_length(p::text) <= 2000 then p end;
    end if;
  end if;
  return null;
end $$;

-- 合併：n_t 裡有的欄位才是這次改的。比存著的新就換掉；一樣新或比較舊，留存著的（lost＝客戶端要改用這裡的）
create or replace function public.warmth_link__den_merge(p_what text, o_v jsonb, o_t jsonb, n_v jsonb, n_t jsonb, p_cap bigint) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare v jsonb := coalesce(o_v, '{}'); t jsonb := coalesce(o_t, '{}'); k text; raw jsonb; val jsonb; s bigint; lost boolean := false; dead boolean;
begin
  for k, raw in select key, value from jsonb_each(case when jsonb_typeof(n_t) = 'object' then n_t else '{}' end) limit 160 loop
    if k !~ '^(title|alt|cat|sub|topic|series|year|state|vers|since|last|times|progress|score|note|cover|tags|hide|gone|ord|main|list|fields|priv|view|rate|[fx]\.[a-z0-9]{1,16})$' or jsonb_typeof(raw) <> 'number' then continue; end if;
    s := least(greatest((raw #>> '{}')::numeric, 1), p_cap)::bigint;       -- 時鐘快的裝置不能把未來占走
    val := case when k = 'list' then n_v -> k else public.warmth_link__den_ok(p_what, k, n_v -> k) end;
    if s > coalesce((t ->> k)::bigint, 0) then
      v := case when val is null then v - k else v || jsonb_build_object(k, val) end;
      t := t || jsonb_build_object(k, s);
    elsif (v -> k) is distinct from val or s < coalesce((t ->> k)::bigint, 0) then lost := true; end if;
  end loop;
  -- 刪掉之後別的欄位又有更晚的修改＝不刪了
  dead := coalesce((v ->> 'gone')::boolean, false) and coalesce((t ->> 'gone')::bigint, 0) >= coalesce((select max(e.value::bigint) from jsonb_each_text(t) e where e.key <> 'gone'), 0);
  return jsonb_build_object('v', v, 't', t, 'lost', lost, 'dead', dead);
end $$;

-- 這段字能不能給別人看（不擋本人存，只是別人看不到）
create or replace function public.warmth_link__den_veil(p text) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  perform public.warmth_link__safe(p); return false;
exception when raise_exception then return true;
end $$;

-- 被暫停發言（20270505）是從什麼時候開始的；沒有被暫停＝infinity。坑單是整批同步，不能報錯（不然這台從此都存不上去）：
-- 之後才寫的新字、新圖照樣存，只是解除之前別人先看不到（下面看別人坑單的地方都比 at）。只改進度、分數的不算，at 不動
create or replace function public.warmth_link__den_since(p uuid) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare t timestamptz;
begin
  if to_regclass('public.warmth_link_holds') is not null then
    select min(at) into t from public.warmth_link_holds where user_id = p and lifted_at is null and level = 'mute' and (until is null or until > now()); end if;
  return coalesce(t, 'infinity');
end $$;
-- 這次有沒有多說什麼：新的字、新的圖，或把原本別人看不到的那一筆、那一欄打開
create or replace function public.warmth_link__den_said(p_what text, o jsonb, n jsonb) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if n #>> '{progress,unit}' = any (array['集', '話', '卷', '章', '頁', '首', '次']) then n := n #- '{progress,unit}'; end if;   -- 進度的單位，和 os/den 的選項一致
  if p_what = 'item' and (coalesce(o ->> 'state', 'wait') = 'wait' or coalesce((o ->> 'hide')::boolean, false) or o -> 'list' is distinct from n -> 'list')
    or p_what = 'list' and not coalesce(n -> 'priv', '[]'::jsonb) @> coalesce(o -> 'priv', '[]'::jsonb) then o := '{}'; end if;
  return public.warmth_link__wrote(n, o) or public.warmth_link__new_file(n, o);
end $$;

-- 內容裡提到的圖片（封面、圖片欄位、別組放在 x. 裡的）：登記「還在用」，沒登記的兩天後會被清掉
create or replace function public.warmth_link__den_media(p_me uuid, p_ref text, p_old text, p_new text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare pat constant text := '"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"';
begin
  if coalesce(p_old, '') !~ pat and coalesce(p_new, '') !~ pat then return; end if;
  perform public.warmth_link__media_use(p_me, p_ref, array(select distinct (m)[1]::uuid from regexp_matches(coalesce(p_new, ''), pat, 'g') m limit 60));
end $$;

-- 給本人的裝置
create or replace function public.warmth_link__den_list(l public.warmth_link_den_lists) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'kind', l.kind, 'v', l.v, 't', l.t, 'see', l.see, 'see_ids', to_jsonb(l.see_ids), 'reveal', to_jsonb(l.reveal), 'code', l.code, 'hidden', case when l.hidden then 'report' when l.veil then 'text' end,
    'rev', l.rev, 'born', (extract(epoch from l.born) * 1000)::bigint, 'dead', l.gone is not null)
$$;
create or replace function public.warmth_link__den_item(i public.warmth_link_den_items) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', i.id, 'list', i.list, 'key', i.key, 'v', i.v, 't', i.t, 'rev', i.rev, 'born', (extract(epoch from i.born) * 1000)::bigint, 'dead', i.gone is not null, 'veil', i.veil)
$$;

/* ---------- 同步 ---------- */
-- 拿這個號碼以後變過的。一次最多約 450 KB；more＝還有，拿著 rev 再來一次。reset＝太久沒同步，從 0 重新對。
-- 從 0 開始就是「全部拿一次」（不含墓碑）；全部拿的第二頁以後要帶 p_full，才不會又被當成太久沒同步
create or replace function public.warmth_link_den_pull(p_since bigint default 0, p_full boolean default false, p_max integer default 800) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); cur public.warmth_link_den_revs; since bigint := greatest(coalesce(p_since, 0), 0); upto bigint; o jsonb; stamp bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  page integer := least(greatest(coalesce(p_max, 800), 1), 1500); whole boolean := coalesce(p_full, false) or coalesce(p_since, 0) <= 0;
begin
  perform public.warmth_link__hit(me, 'den_pull', 240, interval '1 minute', '同步得太頻繁了，等一下會自己再試');
  select * into cur from public.warmth_link_den_revs where owner = me;
  if cur.owner is null or since >= cur.rev then return jsonb_build_object('rev', coalesce(cur.rev, 0), 'now', stamp, 'lists', '[]'::jsonb, 'items', '[]'::jsonb, 'more', false, 'reset', since > coalesce(cur.rev, 0)); end if;
  if not whole and since < cur.floor then return jsonb_build_object('rev', cur.rev, 'now', stamp, 'lists', '[]'::jsonb, 'items', '[]'::jsonb, 'more', false, 'reset', true); end if;
  with a as (
    (select l.rev, true as top, public.warmth_link__den_list(l) j from public.warmth_link_den_lists l where l.owner = me and l.rev > since and (not whole or l.gone is null) order by l.rev limit page)
    union all
    (select i.rev, false, public.warmth_link__den_item(i) from public.warmth_link_den_items i where i.owner = me and i.rev > since and (not whole or i.gone is null) order by i.rev limit page)),
  b as (select a.*, row_number() over (order by rev) n, sum(octet_length(j::text)) over (order by rev) size from a),
  c as (select * from b where n = 1 or (n <= page and size <= 440000))
  select max(rev), jsonb_build_object('lists', coalesce(jsonb_agg(j order by rev) filter (where top), '[]'::jsonb), 'items', coalesce(jsonb_agg(j order by rev) filter (where not top), '[]'::jsonb)) into upto, o from c;
  if not exists (select from public.warmth_link_den_lists where owner = me and rev > upto and (not whole or gone is null) union all select from public.warmth_link_den_items where owner = me and rev > upto and (not whole or gone is null)) then upto := null; end if;
  return o || jsonb_build_object('rev', coalesce(upto, cur.rev), 'now', stamp, 'more', upto is not null, 'reset', false);
end $$;

-- 存這台裝置改過的欄位。
-- p_lists [{ id, kind, v:{改過的欄位}, t:{欄位:毫秒} }]、p_items [{ id, list, key, kt, v, t }]；kt＝key 是照哪個時間的名稱算的。
-- 回傳 base（存之前的號碼）、rev（之後的）、fix（這裡有比較新的欄位，照這個改）、no（存不了的：不是你的、那份坑單不在了、太大）
create or replace function public.warmth_link_den_push(p_lists jsonb default '[]'::jsonb, p_items jsonb default '[]'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me(); stamp bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint; base bigint; cur bigint; x jsonb; m jsonb; v_id uuid; v_list uuid; uid constant text := '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
  l public.warmth_link_den_lists; i public.warmth_link_den_items; n_lists integer; n_items integer; bad boolean; v_key text;
  fix_l jsonb := '[]'; fix_i jsonb := '[]'; refused jsonb := '[]'; late bigint; hushed boolean := public.warmth_link__den_since(public.warmth_link__me()) < 'infinity';
begin
  if jsonb_typeof(p_lists) is distinct from 'array' or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'LINK_BAD: 坑單的格式不對'; end if;
  if jsonb_array_length(p_lists) > 200 or jsonb_array_length(p_items) > 1000 or octet_length(p_lists::text) + octet_length(p_items::text) > 1200000 then raise exception 'LINK_TOO_BIG: 一次傳太多了'; end if;
  perform public.warmth_link__hit(me, 'den_push', 120, interval '1 minute', '存得太頻繁了，等一下會自己再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  insert into public.warmth_link_den_revs(owner) values (me) on conflict do nothing;
  select rev into base from public.warmth_link_den_revs where owner = me for update; cur := base;
  bad := public.warmth_link__den_veil(p_lists::text || p_items::text);      -- 整批先看一次，有問題才一筆一筆看
  select count(*) into n_lists from public.warmth_link_den_lists where owner = me and gone is null;
  select count(*) into n_items from public.warmth_link_den_items where owner = me and gone is null;

  for x in select value from jsonb_array_elements(p_lists) loop
    if coalesce(x ->> 'id', '') !~ uid then continue; end if;
    v_id := (x ->> 'id')::uuid; l := null;
    select * into l from public.warmth_link_den_lists where id = v_id for update;
    if (l.id is not null and l.owner <> me) or (l.id is null and coalesce(x ->> 'kind', '') !~ '^[a-z]{2,16}$') then refused := refused || to_jsonb(v_id); continue; end if;
    m := public.warmth_link__den_merge('list', l.v, l.t, x -> 'v', x -> 't', stamp);
    if octet_length((m -> 'v')::text) > 60000 then refused := refused || to_jsonb(v_id); continue; end if;
    if l.id is null then
      if (m ->> 'dead')::boolean then continue; end if;
      if n_lists >= 200 then raise exception 'LINK_LIMIT: 坑單最多 200 份，先刪掉幾份用不到的'; end if;
      n_lists := n_lists + 1;
    end if;
    cur := cur + 1;
    -- 新的和改舊的分開寫：改舊的只算變大的部分（20270404 的 __weigh），放滿了還刪得掉
    if l.id is null then insert into public.warmth_link_den_lists(id, owner, kind, v, t, veil, rev, born, gone)
      values (v_id, me, x ->> 'kind', m -> 'v', m -> 't', bad and public.warmth_link__den_veil((m -> 'v')::text), cur, to_timestamp(least(greatest(coalesce(public.warmth_link__den_num(x -> 'born'), stamp), 0), stamp) / 1000.0), null);
    else update public.warmth_link_den_lists z set v = m -> 'v', t = m -> 't', rev = cur, at = case when hushed and not public.warmth_link__den_said('list', z.v, m -> 'v') then z.at else now() end,
        veil = (bad or z.veil) and public.warmth_link__den_veil((m -> 'v')::text),
        gone = case when (m ->> 'dead')::boolean then coalesce(z.gone, now()) end where z.id = v_id;
    end if;
    perform public.warmth_link__den_media(me, 'denlist:' || v_id, l.v::text, case when not (m ->> 'dead')::boolean then (m -> 'v')::text end);
    if (m ->> 'lost')::boolean then fix_l := fix_l || (select public.warmth_link__den_list(z) from public.warmth_link_den_lists z where z.id = v_id); end if;
  end loop;

  for x in select value from jsonb_array_elements(p_items) loop
    if coalesce(x ->> 'id', '') !~ uid then continue; end if;
    v_id := (x ->> 'id')::uuid; i := null;
    select * into i from public.warmth_link_den_items where id = v_id for update;
    if i.id is not null and i.owner <> me then refused := refused || to_jsonb(v_id); continue; end if;
    m := public.warmth_link__den_merge('item', i.v || jsonb_build_object('list', i.list), i.t, (case when jsonb_typeof(x -> 'v') = 'object' then x -> 'v' else '{}' end) || jsonb_build_object('list', x -> 'list'), x -> 't', stamp);
    v_list := case when m #>> '{v,list}' ~ uid then (m #>> '{v,list}')::uuid end;
    if v_list is null or octet_length((m -> 'v')::text) > 30000 or not exists (select from public.warmth_link_den_lists where id = v_list and owner = me) then refused := refused || to_jsonb(v_id); continue; end if;
    if i.id is null then
      if (m ->> 'dead')::boolean then continue; end if;
      if n_items >= 20000 then raise exception 'LINK_LIMIT: 全部坑單加起來最多 20000 筆，先清掉一些舊的'; end if;
      n_items := n_items + 1;
    end if;
    -- 名稱在別台裝置改過了，這台照舊名稱算的鍵就不能用
    v_key := case when jsonb_typeof(x -> 'key') = 'string' and coalesce(public.warmth_link__den_num(x -> 'kt'), 0) >= coalesce((i.t ->> 'title')::bigint, 0) then left(x ->> 'key', 160) else coalesce(i.key, '') end;
    cur := cur + 1;
    if i.id is null then insert into public.warmth_link_den_items(id, list, owner, key, v, t, veil, rev, born, gone)
      values (v_id, v_list, me, v_key, (m -> 'v') - 'list', m -> 't', bad and public.warmth_link__den_veil((m -> 'v')::text), cur, to_timestamp(least(greatest(coalesce(public.warmth_link__den_num(x -> 'born'), stamp), 0), stamp) / 1000.0), null);
    else update public.warmth_link_den_items z set list = v_list, key = v_key, v = (m -> 'v') - 'list', t = m -> 't', rev = cur,
        at = case when hushed and not public.warmth_link__den_said('item', z.v || jsonb_build_object('list', z.list), m -> 'v') then z.at else now() end,
        veil = (bad or z.veil) and public.warmth_link__den_veil((m -> 'v')::text),
        gone = case when (m ->> 'dead')::boolean then coalesce(z.gone, now()) end where z.id = v_id;
    end if;
    perform public.warmth_link__den_media(me, 'den:' || v_id, i.v::text, case when not (m ->> 'dead')::boolean then ((m -> 'v') - 'list')::text end);
    -- 坑單在別台刪掉了，這台後來又往裡面放東西：坑單留著
    late := case when not (m ->> 'dead')::boolean then (select max(value::bigint) from jsonb_each_text(m -> 't')) end;
    update public.warmth_link_den_lists z set v = z.v - 'gone', t = z.t || jsonb_build_object('gone', late), gone = null, rev = cur + 1, at = now()
     where z.id = v_list and z.gone is not null and late > coalesce((z.t ->> 'gone')::bigint, 0) returning z.* into l;
    if found then cur := cur + 1; fix_l := fix_l || public.warmth_link__den_list(l); end if;
    if (m ->> 'lost')::boolean then fix_i := fix_i || (select public.warmth_link__den_item(z) from public.warmth_link_den_items z where z.id = v_id); end if;
  end loop;

  if cur > base then
    update public.warmth_link_den_revs set rev = cur where owner = me;
    perform public.warmth_link__wake(array[me], 'den');
  end if;
  return jsonb_build_object('base', base, 'rev', cur, 'now', stamp, 'fix', jsonb_build_object('lists', fix_l, 'items', fix_i), 'no', refused);
end $$;

create or replace function public.warmth_link__den_num(p jsonb) returns bigint
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) = 'number' and abs((p #>> '{}')::numeric) < 9e15 then trunc((p #>> '{}')::numeric)::bigint end
$$;

/* ---------- 誰看得到 ---------- */
-- own＝我自己的；code＝拿分享碼進來的；see＝照公開權限看得到；null＝看不到（不說為什麼）
create or replace function public.warmth_link__den_see(p_me uuid, l public.warmth_link_den_lists, p_code text default null) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when l.id is null or l.gone is not null then null
    when l.owner = p_me then 'own'
    when l.hidden or l.veil or public.warmth_link__is_blocked(p_me, l.owner) or l.at > public.warmth_link__den_since(l.owner) then null
    when l.code is not null and l.code = public.warmth_link__code_in(p_code) and not public.warmth_link__minor(l.owner) and not public.warmth_link__is_quiet(l.owner) then 'code'
    when l.see = 'public' and not public.warmth_link__minor(l.owner) and not public.warmth_link__is_quiet(l.owner) then 'see'
    when l.see = 'me' or not public.warmth_link__lets(l.owner, p_me) then null
    when l.see <> 'picked' or p_me = any (l.see_ids) then 'see'
  end
$$;

-- 給這個人看的時候要拿掉哪些欄位：只有本人看得到的，和沒有打開的評分、短評
create or replace function public.warmth_link__den_cut(l public.warmth_link_den_lists, p_by text) returns text[]
language sql immutable set search_path = '' as $$
  select array['gone', 'hide'] || array(select e from jsonb_array_elements_text(case when jsonb_typeof(l.v -> 'priv') = 'array' then l.v -> 'priv' else '[]' end) e)
    || case when p_by = 'code' then '{}'::text[] else array(select e from unnest(array['score', 'note']) e where not e = any (l.reveal)) end
$$;
-- 別人看得到的那幾筆：待確認的、標了「不給別人看」的、有不能給人看的字的、被暫停發言之後才寫的都不算
create or replace function public.warmth_link__den_open_items(p_list uuid) returns setof public.warmth_link_den_items
language sql stable security definer set search_path = '' as $$
  select i.* from public.warmth_link_den_items i where i.list = p_list and i.gone is null and not i.veil and i.at <= (select public.warmth_link__den_since(l.owner) from public.warmth_link_den_lists l where l.id = p_list) and coalesce(i.v ->> 'state', 'wait') <> 'wait' and not coalesce((i.v ->> 'hide')::boolean, false)
$$;
-- 有沒有別人看得到的（同一套條件，找到一筆就停：幾千筆的坑單不用整份讀過）
create or replace function public.warmth_link__den_any(p_list uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.warmth_link_den_items i where i.list = p_list and i.gone is null and not i.veil and i.at <= (select public.warmth_link__den_since(l.owner) from public.warmth_link_den_lists l where l.id = p_list) and coalesce(i.v ->> 'state', 'wait') <> 'wait' and not coalesce((i.v ->> 'hide')::boolean, false))
$$;
-- 三個數字怎麼算（和 os/den/kinds.mjs 一致）：看完＝已看完、重刷中；還沒看完＝觀看中、暫時擱置；待看＝想看；推人的坑單第一個數字用 into（已入坑）
create or replace function public.warmth_link__den_sum(p_list uuid, p_all boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('n', count(*), 'done', count(*) filter (where s in ('done', 'again')), 'doing', count(*) filter (where s in ('doing', 'hold')), 'want', count(*) filter (where s = 'want'), 'into', count(*) filter (where s = 'in'), 'wait', count(*) filter (where s = 'wait'))
    from (select coalesce(i.v ->> 'state', 'wait') s from public.warmth_link_den_items i
      where i.list = p_list and i.gone is null and (p_all or (not i.veil and i.at <= (select public.warmth_link__den_since(l.owner) from public.warmth_link_den_lists l where l.id = p_list) and coalesce(i.v ->> 'state', 'wait') <> 'wait' and not coalesce((i.v ->> 'hide')::boolean, false)))) z
$$;
-- 一份坑單的封面資料（別人的首頁、名片、聊天卡片用）。peek＝最近動過的幾筆的名稱與封面
create or replace function public.warmth_link__den_face(l public.warmth_link_den_lists, p_by text, p_peek integer default 12) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'kind', l.kind, 'title', coalesce(l.v ->> 'title', ''), 'note', coalesce(l.v ->> 'note', ''), 'cover', coalesce(l.v -> 'cover', '{}'), 'main', coalesce((l.v ->> 'main')::boolean, false),
    'at', l.at, 'by', p_by, 'pub', l.see = 'public', 'peek', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('title', z.v -> 'title', 'cover', z.v -> 'cover', 'cat', z.v -> 'cat', 'state', z.v -> 'state')) order by z.at desc, z.rev desc), '[]'::jsonb)
      from (select o.v, o.at, o.rev from public.warmth_link_den_items o where o.list = l.id and o.gone is null and not o.veil and o.at <= (select public.warmth_link__den_since(l.owner)) and coalesce(o.v ->> 'state', 'wait') <> 'wait' and not coalesce((o.v ->> 'hide')::boolean, false)
        order by o.at desc, o.rev desc limit least(greatest(p_peek, 0), 24)) z)) || public.warmth_link__den_sum(l.id, p_by = 'own')
$$;

/* ---------- 公開權限與分享碼 ---------- */
-- 這幾樣只有連得上的時候才能改（離線時先說好了、其實沒改，比不能改更糟）。p_code：new 換一組新的、off 收回
create or replace function public.warmth_link_den_share(p_list uuid, p_see text default null, p_ids uuid[] default null, p_reveal text[] default null, p_code text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_den_lists; o public.warmth_link_den_lists; base bigint; v_code text; a constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; b bytea; n integer; picked uuid[]; w constant text[] := array['me', 'picked', 'friends', 'public'];
begin
  perform public.warmth_link__hit(me, 'den_share', 60, interval '10 minutes', '改得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into l from public.warmth_link_den_lists where id = p_list and owner = me and gone is null for update;
  if l.id is null then raise exception 'LINK_NOT_FOUND: 這份坑單還沒有同步上來，等一下再試'; end if;
  o := l;
  if p_see is not null then
    if p_see not in ('me', 'friends', 'picked', 'public') then raise exception 'LINK_BAD: 選一個看得到的範圍'; end if;
    if p_see = 'public' and public.warmth_link__minor(me) then raise exception 'LINK_PROTECTED: 受保護的帳號可以給好友看，不會公開給不認識的人'; end if;
    l.see := p_see;
  end if;
  if p_ids is not null then
    select coalesce(array_agg(distinct f.friend_id), '{}') into picked from public.warmth_link_friends f where f.user_id = me and f.friend_id = any (p_ids[1:500]);
    l.see_ids := picked;
  end if;
  if l.see = 'picked' and cardinality(l.see_ids) = 0 then raise exception 'LINK_BAD: 選至少一位好友'; end if;
  if p_reveal is not null then l.reveal := array(select distinct e from unnest(p_reveal) e where e in ('score', 'note')); end if;
  -- 被暫停發言的人：打開給更多人看也是說話（先存好再打開），收起來、縮小範圍照常
  if public.warmth_link__den_since(me) < 'infinity' and (p_code = 'new' or array_position(w, l.see) > array_position(w, o.see) or (l.see <> 'me' and not l.reveal <@ o.reveal) or (l.see = 'picked' and not l.see_ids <@ o.see_ids)) then
    perform public.warmth_link__not_muted(me); end if;
  if p_code = 'off' then l.code := null;
  elsif p_code = 'new' then
    if public.warmth_link__minor(me) then raise exception 'LINK_PROTECTED: 受保護的帳號不用分享碼，直接給好友看就可以'; end if;
    loop
      b := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()); v_code := '';
      foreach n in array array[0, 1, 2, 3, 4, 5, 16, 17, 18, 19] loop v_code := v_code || substr(a, (get_byte(b, n) % 32) + 1, 1); end loop;
      exit when not exists (select from public.warmth_link_den_lists where code = v_code);
    end loop;
    l.code := v_code;
  end if;
  update public.warmth_link_den_revs set rev = rev + 1 where owner = me returning rev - 1 into base;
  update public.warmth_link_den_lists set see = l.see, see_ids = l.see_ids, reveal = l.reveal, code = l.code, rev = base + 1 where id = l.id returning * into l;
  perform public.warmth_link__wake(array[me], 'den');
  return jsonb_build_object('list', public.warmth_link__den_list(l), 'base', base, 'rev', base + 1);
end $$;

/* ---------- 看別人的 ---------- */
-- 這個人有哪些坑單是我看得到的（個人主頁、名片、好友資料用）
create or replace function public.warmth_link_den_of(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o jsonb;
begin
  perform public.warmth_link__hit(me, 'den_of', 300, interval '10 minutes', '看得太快了，等一下再試');
  select coalesce(jsonb_agg(public.warmth_link__den_face(z.l, z.see) order by coalesce(((z.l).v ->> 'main')::boolean, false) desc, coalesce(((z.l).v ->> 'ord')::numeric, 1e15), (z.l).born), '[]'::jsonb) into o
    from (select l, public.warmth_link__den_see(me, l) see from public.warmth_link_den_lists l where l.owner = p_user and l.gone is null) z where z.see is not null;
  return jsonb_build_object('user', p_user, 'lists', o);
end $$;

-- 打開一份：用編號，或用分享碼。看不到回 { none:true }。p_after＝已經拿了幾筆
create or replace function public.warmth_link_den_open(p_id uuid default null, p_code text default null, p_after integer default 0, p_max integer default 300) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_den_lists; v_code text := public.warmth_link__code_in(p_code); seen text; cut text[]; rows_ jsonb; skip integer := greatest(coalesce(p_after, 0), 0); got integer; total integer;
begin
  perform public.warmth_link__hit(me, 'den_open', 600, interval '1 hour', '看得太快了，等一下再試');
  if p_id is not null then select * into l from public.warmth_link_den_lists where id = p_id;
  elsif v_code ~ '^[2-9A-HJ-NP-Z]{10}$' then
    perform public.warmth_link__hit(me, 'den_code', 60, interval '10 minutes', '試太多次了，等十分鐘再試');
    select * into l from public.warmth_link_den_lists where code = v_code;
  end if;
  seen := public.warmth_link__den_see(me, l, v_code);
  if seen is null then return jsonb_build_object('none', true); end if;
  cut := public.warmth_link__den_cut(l, seen);
  select count(*) into total from public.warmth_link__den_open_items(l.id);
  with a as (select i.*, row_number() over (order by coalesce((i.v ->> 'ord')::numeric, 1e15), i.born desc, i.id) n from public.warmth_link__den_open_items(l.id) i),
  b as (select n, jsonb_build_object('id', a.id, 'key', a.key, 'born', (extract(epoch from a.born) * 1000)::bigint, 'at', (extract(epoch from a.at) * 1000)::bigint, 'v', a.v - cut) j from a where n > skip order by n limit least(greatest(coalesce(p_max, 300), 1), 500)),
  c as (select *, sum(octet_length(j::text)) over (order by n) size from b)
  select coalesce(jsonb_agg(j order by n), '[]'::jsonb), count(*) into rows_, got from c where size <= 440000 or n = skip + 1;
  return public.warmth_link__den_face(l, seen, 0) || jsonb_build_object('rate', coalesce(l.v ->> 'rate', 'five'), 'reveal', case when seen = 'code' then to_jsonb(array['score', 'note']) else to_jsonb(l.reveal) end,
    'fields', (select coalesce(jsonb_agg(f), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(l.v -> 'fields') = 'array' then l.v -> 'fields' else '[]' end) f where not ('f.' || coalesce(f ->> 'id', '')) = any (cut)),
    'owner', public.warmth_link__pj(l.owner) || jsonb_build_object('friend', public.warmth_link__is_friend(me, l.owner), 'mine', l.owner = me), 'items', rows_, 'more', skip + got < total);
end $$;

-- 我和這個人的作品：都有的、對方有我沒有的。只看對方讓我看得到的坑單；同一部作品的不同改編算同一部，但各自寫出來
-- 只比作品；周邊、店家、地點、人物這些坑單不算進來
create or replace function public.warmth_link_den_same(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o jsonb;
begin
  perform public.warmth_link__hit(me, 'den_of', 300, interval '10 minutes', '看得太快了，等一下再試');
  with mine as (select distinct on (split_part(i.key, '@', 1)) split_part(i.key, '@', 1) k, i.v ->> 'state' st, split_part(i.key, '@', 2) cat from public.warmth_link_den_items i join public.warmth_link_den_lists l on l.id = i.list
      where i.owner = me and i.gone is null and l.gone is null and l.kind <> all (array['goods','oshi','cafe','place','event','trpg','cosplay','artist','seiyuu','vtuber']) and i.key <> '' and coalesce(i.v ->> 'state', 'wait') <> 'wait' order by split_part(i.key, '@', 1), i.at desc),
  theirs as (select distinct on (split_part(i.key, '@', 1)) split_part(i.key, '@', 1) k, i.v ->> 'title' title, i.v ->> 'state' st, i.v ->> 'topic' topic, split_part(i.key, '@', 2) cat, l.id list, i.at
      from public.warmth_link_den_lists l, lateral public.warmth_link__den_open_items(l.id) i where l.owner = p_user and l.gone is null and l.kind <> all (array['goods','oshi','cafe','place','event','trpg','cosplay','artist','seiyuu','vtuber']) and i.key <> '' and public.warmth_link__den_see(me, l) is not null order by split_part(i.key, '@', 1), i.at desc),
  j as (select t.*, m.st mine, m.cat my_cat from theirs t left join mine m using (k))
  select jsonb_build_object('user', p_user, 'mine', (select count(*) from mine), 'theirs', (select count(*) from theirs),
    'same', (select coalesce(jsonb_agg(jsonb_build_object('key', k, 'title', title, 'cat', cat, 'state', st, 'mine', mine, 'other', cat <> my_cat, 'list', list) order by at desc), '[]'::jsonb) from (select * from j where mine is not null order by at desc limit 300) a),
    'only', (select coalesce(jsonb_agg(jsonb_build_object('key', k, 'title', title, 'cat', cat, 'state', st, 'topic', topic, 'list', list) order by at desc), '[]'::jsonb) from (select * from j where mine is null and st not in ('drop', 'out') order by at desc limit 300) b)) into o;
  return o;
end $$;

create or replace function public.warmth_link_den_report(p_id uuid, p_reason text, p_note text default '', p_code text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_den_lists; n integer;
begin
  select * into l from public.warmth_link_den_lists where id = p_id;
  if public.warmth_link__den_see(me, l, p_code) is null then raise exception 'LINK_NOT_FOUND: 這份坑單已經看不到了'; end if;
  n := public.warmth_link__report(me, l.owner, 'list', l.id::text, p_reason, p_note, jsonb_build_object('title', l.v ->> 'title', 'note', l.v ->> 'note',
    'items', (select jsonb_agg(z.v ->> 'title') from (select o.v from public.warmth_link__den_open_items(l.id) o order by o.at desc limit 40) z)));
  if n >= 3 and not l.hidden then
    perform pg_advisory_xact_lock(hashtextextended(l.owner::text, 1));
    update public.warmth_link_den_revs set rev = rev + 1 where owner = l.owner returning rev into l.rev;
    update public.warmth_link_den_lists set hidden = true, rev = l.rev where id = l.id;
    perform public.warmth_link__wake(array[l.owner], 'den');
  end if;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 給其他功能用 ---------- */
-- 傳到聊天的卡片。客戶端只給 { id, code }；名稱、數量、看不看得到由這裡決定。
-- 別人的坑單：公開的，或別人給過你分享碼的，才能轉傳；只給好友看的不行
create or replace function public.warmth_link__card_list(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.warmth_link_den_lists; seen text; o jsonb;
begin
  if coalesce(p_card ->> 'id', '') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then select * into l from public.warmth_link_den_lists where id = (p_card ->> 'id')::uuid; end if;
  seen := public.warmth_link__den_see(p_me, l, p_card ->> 'code');
  if seen is null then raise exception 'LINK_NOT_FOUND: 這份坑單已經看不到了'; end if;
  if seen = 'own' and l.see = 'me' and (l.code is null or l.code <> public.warmth_link__code_in(p_card ->> 'code')) then raise exception 'LINK_BAD: 這份坑單現在只有你看得到，先決定要給誰看再傳'; end if;
  if seen = 'see' and l.see <> 'public' then raise exception 'LINK_FORBIDDEN: 這份坑單只給對方選的人看，不能轉傳'; end if;
  o := public.warmth_link__den_face(l, 'see', 3);
  return jsonb_build_object('id', l.id, 'kind', l.kind, 'title', o ->> 'title', 'cover', o -> 'cover', 'main', o -> 'main', 'n', o -> 'n', 'done', o -> 'done', 'doing', o -> 'doing', 'want', o -> 'want', 'into', o -> 'into',
    'peek', (select coalesce(jsonb_agg(e -> 'title'), '[]'::jsonb) from jsonb_array_elements(o -> 'peek') e), 'owner', jsonb_build_object('id', l.owner, 'name', public.warmth_link__name(l.owner)),
    'body', '[坑單] ' || coalesce(nullif(l.v ->> 'title', ''), '沒有名字')) || case when l.code is not null and l.code = public.warmth_link__code_in(p_card ->> 'code') then jsonb_build_object('code', l.code) else '{}' end;
end $$;

-- 一個人的作品（匹配、共同作品用；只有伺服器叫得到）。p_lists＝只看本人選的那幾份；不給就是全部。
-- 叫的人要自己確認本人同意過：這裡不管公開權限
create or replace function public.warmth_link__den_works(p uuid, p_lists uuid[] default null) returns table (key text, title text, cat text, topic text, state text, score integer, kind text, list uuid)
language sql stable security definer set search_path = '' as $$
  select i.key, i.v ->> 'title', i.v ->> 'cat', i.v ->> 'topic', i.v ->> 'state', (i.v ->> 'score')::integer, l.kind, l.id
    from public.warmth_link_den_lists l, lateral public.warmth_link__den_open_items(l.id) i
   where l.owner = p and l.gone is null and not l.hidden and i.key <> '' and (p_lists is null or l.id = any (p_lists))
$$;

create or replace function public.warmth_link__export_den(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('lists', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'see', l.see, 'see_ids', to_jsonb(l.see_ids), 'reveal', to_jsonb(l.reveal), 'code', l.code, 'born', l.born, 'at', l.at) || jsonb_build_object('data', l.v - 'gone') || jsonb_build_object(
      'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'key', i.key, 'born', i.born, 'at', i.at, 'data', i.v - 'gone') order by i.born), '[]'::jsonb) from public.warmth_link_den_items i where i.list = l.id and i.gone is null)) order by l.born)
    from public.warmth_link_den_lists l where l.owner = p_me and l.gone is null), '[]'::jsonb))
$$;

-- 每天清一次：刪掉六十天以上的墓碑。清到哪個號碼記在 floor，更久沒同步的裝置會從頭對一次
create or replace function public.warmth_link__den_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer := 0; k integer;
begin
  with dead as (select l.id, l.owner, l.rev from public.warmth_link_den_lists l where l.gone < now() - interval '60 days' limit 500),
  kids as (select i.id, i.owner, i.rev from public.warmth_link_den_items i where i.list in (select id from dead) or i.gone < now() - interval '60 days' limit 20000),
  high as (select owner, max(rev) rev from (select owner, rev from dead union all select owner, rev from kids) z group by owner),
  f as (update public.warmth_link_den_revs r set floor = greatest(r.floor, h.rev) from high h where h.owner = r.owner returning 1),
  u as (delete from public.warmth_link_media_uses m using (select 'denlist:' || id ref from dead union all select 'den:' || id from kids) z where m.ref = z.ref returning 1),
  a as (delete from public.warmth_link_den_items i using kids where i.id = kids.id returning 1)
  select count(*) into n from a;
  delete from public.warmth_link_den_lists l where l.gone < now() - interval '60 days' and not exists (select from public.warmth_link_den_items i where i.list = l.id);
  get diagnostics k = row_count;
  return n + k;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-den-sweep', '23 19 * * *', 'select public.warmth_link__den_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_den_revs', 'warmth_link_den_lists', 'warmth_link_den_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__den_ok', 'warmth_link__den_merge', 'warmth_link__den_veil', 'warmth_link__den_since', 'warmth_link__den_said', 'warmth_link__den_media', 'warmth_link__den_list', 'warmth_link__den_item',
    'warmth_link_den_pull', 'warmth_link_den_push', 'warmth_link__den_num', 'warmth_link__den_see', 'warmth_link__den_cut',
    'warmth_link__den_open_items', 'warmth_link__den_any', 'warmth_link__den_sum', 'warmth_link__den_face', 'warmth_link_den_share', 'warmth_link_den_of',
    'warmth_link_den_open', 'warmth_link_den_same', 'warmth_link_den_report', 'warmth_link__card_list', 'warmth_link__den_works',
    'warmth_link__export_den', 'warmth_link__den_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

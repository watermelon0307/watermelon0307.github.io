-- 自我介紹卡：一個人最多 12 張（日常交友、OC、動漫、遊戲、創作者、自訂），改版留舊版，互相交換、收進名片夾，
-- 自介問卷與 100 問，最近在看／在玩／在聽。需要 0104、0109、0303、0304、0305。可以重複執行。
--
-- 誰看得到、看得到哪幾欄，全部在這裡決定：看不到的欄位不會送出去，也不會說「有一欄你看不到」。
--   data = [{ k 欄位鍵, v 內容, see? 'friends'｜'me' }]，欄位有哪些寫在 os/profile/fields.mjs；這裡只認得需要特別處理的：
--     birthday 生日（照本人選的程度換算後才送出）、now 最近在看（另一張表，隨時更新不算改版）、hundred 100 問、sheet 問卷
--   data 和 look 裡的圖片編號一律用 img、聲音用 snd、網址用 url：這三個鍵會檢查。
-- 另一個身分（alias）：回傳裡完全沒有主人是誰，也不會出現在他的名片清單；檢舉用名片編號，伺服器自己知道是誰。
-- 內部函式一律叫 warmth_link__pc_…。聊天卡片用 warmth_link__card_<種類>(uuid,uuid,jsonb) 的名字找函式，內部函式取成那樣等於讓客戶端直接叫得到。
begin;
set local lock_timeout = '5s';

/* ---------- 名片 ---------- */
create table if not exists public.warmth_link_cards (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  purpose text not null check (purpose in ('daily', 'oc', 'anime', 'game', 'creator', 'custom')),
  title text not null default '' check (char_length(title) <= 24),
  data jsonb not null default '[]' check (jsonb_typeof(data) = 'array' and octet_length(data::text) <= 60000),
  look jsonb not null default '{}' check (jsonb_typeof(look) = 'object' and octet_length(look::text) <= 20000),
  see text not null default 'friends' check (see in ('public', 'friends', 'picked', 'link', 'private')),
  see_ids uuid[] not null default '{}' check (cardinality(see_ids) <= 200),
  main boolean not null default false,
  alias boolean not null default false,
  code text not null unique check (code ~ '^[2-9A-HJ-NP-Z]{10}$'),
  rev integer not null default 1,
  pos integer not null default 0,
  hidden_at timestamptz,                    -- 三個不同的人檢舉過：先收起來等人看
  made timestamptz not null default now(),
  at timestamptz not null default now(),
  check (not (main and alias))
);
create unique index if not exists warmth_link_cards_main on public.warmth_link_cards (owner) where main;
create index if not exists warmth_link_cards_owner on public.warmth_link_cards (owner, pos, made);

-- 版本：半小時內連續修改算同一版；取過名字的那一版不會再被蓋掉
create table if not exists public.warmth_link_card_versions (
  card uuid not null references public.warmth_link_cards(id) on delete cascade,
  n integer not null,
  title text not null default '',
  purpose text not null,
  data jsonb not null,
  look jsonb not null,
  label text not null default '' check (char_length(label) <= 20),
  at timestamptz not null default now(),
  primary key (card, n)
);

-- 交換：提出的人先給一張，對方選一張回給他，兩張才會互相收進名片夾
create table if not exists public.warmth_link_card_swaps (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  to_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  give uuid references public.warmth_link_cards(id) on delete set null,
  back uuid references public.warmth_link_cards(id) on delete set null,
  note text not null default '' check (char_length(note) <= 60),
  state text not null default 'wait' check (state in ('wait', 'done', 'no', 'gone')),
  at timestamptz not null default now(),
  done_at timestamptz,
  check (from_id <> to_id)
);
create unique index if not exists warmth_link_card_swaps_wait on public.warmth_link_card_swaps (from_id, to_id) where state = 'wait';
create index if not exists warmth_link_card_swaps_to on public.warmth_link_card_swaps (to_id, state);
create index if not exists warmth_link_card_swaps_give on public.warmth_link_card_swaps (give);
create index if not exists warmth_link_card_swaps_back on public.warmth_link_card_swaps (back);

-- 名片夾：snap 是收下當時、這個人看得到的樣子（follow 就一律給現在的）
create table if not exists public.warmth_link_card_kept (
  id uuid primary key default gen_random_uuid(),
  keeper uuid not null references public.warmth_link_profiles(id) on delete cascade,
  owner uuid references public.warmth_link_profiles(id) on delete set null,
  card uuid references public.warmth_link_cards(id) on delete set null,
  name text not null default '',            -- 收回之後夾子上還留著的名字
  purpose text not null default 'custom',
  snap jsonb not null default '{}',
  rev integer not null default 0,
  skip integer not null default 0,          -- 對方改版時選了「保留當時的」：到這一版為止不再問
  follow boolean not null default false,
  code text,                                -- 用分享碼看到的：換了分享碼就收回
  given boolean not null default false,     -- 本人傳過來的、交換來的
  via text not null default 'keep' check (via in ('keep', 'swap')),
  note text not null default '' check (char_length(note) <= 300),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  at timestamptz not null default now(),
  unique (keeper, card)
);
create index if not exists warmth_link_card_kept_keeper on public.warmth_link_card_kept (keeper, at desc);
create index if not exists warmth_link_card_kept_card on public.warmth_link_card_kept (card);

-- 問卷（自己寫的）與 100 問（一人一份）。items：問卷是 [{id,q,a,on}]，100 問是 {題號:{a,on}}；on＝公開
create table if not exists public.warmth_link_card_sheets (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null check (kind in ('own', 'hundred')),
  title text not null default '' check (char_length(title) <= 30),
  items jsonb not null default '[]' check (octet_length(items::text) <= 100000),
  rev integer not null default 1,
  made timestamptz not null default now(),
  at timestamptz not null default now()
);
create unique index if not exists warmth_link_card_sheets_hundred on public.warmth_link_card_sheets (owner) where kind = 'hundred';
create index if not exists warmth_link_card_sheets_owner on public.warmth_link_card_sheets (owner, at desc);
create table if not exists public.warmth_link_card_fills (
  sheet uuid not null references public.warmth_link_card_sheets(id) on delete cascade,
  who uuid not null references public.warmth_link_profiles(id) on delete cascade,
  answers jsonb not null default '{}' check (octet_length(answers::text) <= 60000),
  seen boolean not null default false,
  at timestamptz not null default now(),
  primary key (sheet, who)
);
create index if not exists warmth_link_card_fills_who on public.warmth_link_card_fills (who, at desc);

-- 最近在看、在玩、在聽：本人的裝置從公開的坑單帶上來，或自己寫。一人一份，更新不算改版
create table if not exists public.warmth_link_card_now (
  owner uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and octet_length(items::text) <= 8000),
  at timestamptz not null default now()
);

/* ---------- 內容檢查 ---------- */
-- 一層一層清：只留文字、數字、是否、陣列、物件；文字去掉控制字元與改變書寫方向的字；網址只收 https；img、snd 只收檔案編號
create or replace function public.warmth_link__pc_clean(v jsonb, p_depth integer default 0) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
declare t text := jsonb_typeof(v); s text; o jsonb; k text; x jsonb; n integer := 0;
begin
  if v is null or t = 'null' then return null; end if;
  if t = 'boolean' then return v; end if;
  if t = 'number' then
    if abs((v #>> '{}')::numeric) > 1000000000000 then return null; end if;
    return to_jsonb(round((v #>> '{}')::numeric, 4));
  end if;
  if t = 'string' then
    s := regexp_replace(replace(v #>> '{}', E'\r', ''), '[\u0001-\u0009\u000B-\u001F\u007F]+', ' ', 'g');
    s := btrim(regexp_replace(regexp_replace(s, '[\u202A-\u202E\u2066-\u2069\uFEFF]', '', 'g'), E'\n{4,}', E'\n\n\n', 'g'), E' \n');
    if char_length(s) > 1200 then raise exception 'LINK_TOO_BIG: 有一段字太長了，一段最多 1200 字'; end if;
    return to_jsonb(s);
  end if;
  if p_depth >= 5 then raise exception 'LINK_BAD: 名片的格式不對'; end if;
  if t = 'array' then
    if jsonb_array_length(v) > 60 then raise exception 'LINK_TOO_BIG: 一欄最多放 60 個'; end if;
    o := '[]'::jsonb;
    for x in select value from jsonb_array_elements(v) loop
      x := public.warmth_link__pc_clean(x, p_depth + 1);
      if x is not null and x not in ('""'::jsonb, '{}'::jsonb) then o := o || jsonb_build_array(x); end if;
    end loop;
    return o;
  end if;
  o := '{}'::jsonb;
  for k, x in select key, value from jsonb_each(v) loop
    n := n + 1;
    if n > 24 or k !~ '^[a-z][a-z0-9]{0,11}$' then raise exception 'LINK_BAD: 名片的格式不對'; end if;
    x := public.warmth_link__pc_clean(x, p_depth + 1);
    if x is null or x = '""'::jsonb then continue; end if;
    if k = 'url' then
      if jsonb_typeof(x) <> 'string' or char_length(x #>> '{}') > 400 or x #>> '{}' !~ '^https://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{2,5})?([/?#][^[:space:]<>"''\\`]*)?$' then
        raise exception 'LINK_BAD: 連結要用 https:// 開頭的完整網址'; end if;
    elsif k in ('img', 'snd') then
      if jsonb_typeof(x) <> 'string' or x #>> '{}' !~ '^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$' then continue; end if;
      x := to_jsonb(lower(x #>> '{}'));
    end if;
    o := o || jsonb_build_object(k, x);
  end loop;
  return o;
end $$;

-- 每一欄都要是它該有的形狀：字的欄位只收字；清單裡每一筆只有字、數字、是否；要放物件的只有下面這幾欄，底下也只到清單為止。
-- 看名片的畫面把「字」直接放進網頁元素，這裡放過一個物件，就可能變成那個元素的屬性：點了執行、蓋住整頁、去連站外的圖。
-- 加一種「內容是物件」的欄位時（os/profile/fields.mjs），要一起加進這裡的名單
create or replace function public.warmth_link__pc_fit(k text, v jsonb) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
declare t text := jsonb_typeof(v); x jsonb; y jsonb;
begin
  if v is null or t = 'string' then return v; end if;
  if t = 'object' then
    if k not in ('avatar', 'birthday', 'bounds', 'talk', 'now', 'hundred', 'sheet', 'pix', 'bg', 'opt') then raise exception 'LINK_BAD: 名片的格式不對'; end if;
    for x in select value from jsonb_each(v) loop
      if jsonb_typeof(x) = 'object' then raise exception 'LINK_BAD: 名片的格式不對'; end if;
      if jsonb_typeof(x) = 'array' then perform public.warmth_link__pc_fit('', x); end if;
    end loop;
    return v;
  end if;
  if t = 'array' then
    if k in ('name', 'roman', 'at', 'line', 'about', 'call', 'pronoun', 'status', 'mbti', 'zodiac', 'pace', 'voice', 'hours', 'sign', 'job', 'rank') then raise exception 'LINK_BAD: 名片的格式不對'; end if;
    for x in select value from jsonb_array_elements(v) loop
      if jsonb_typeof(x) = 'array' then raise exception 'LINK_BAD: 名片的格式不對'; end if;
      if jsonb_typeof(x) = 'object' then
        for y in select value from jsonb_each(x) loop if jsonb_typeof(y) in ('array', 'object') then raise exception 'LINK_BAD: 名片的格式不對'; end if; end loop;
      end if;
    end loop;
    return v;
  end if;
  return case when k in ('now', 'hundred') then v when t = 'number' then to_jsonb(trim_scale((v #>> '{}')::numeric)::text) else to_jsonb(v #>> '{}') end;   -- 單獨一個數字、是否：當字存
end $$;

-- 內容裡用到的檔案編號
create or replace function public.warmth_link__pc_media(p text) returns uuid[]
language sql immutable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct m[1]::uuid), '{}') from regexp_matches(coalesce(p, ''), '"(?:img|snd)": "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"', 'g') m
$$;

-- 生日：{ d 'YYYY-MM-DD' 或 'MM-DD', show 'full'｜'day'｜'sign' }。日期不對就當作沒填
create or replace function public.warmth_link__pc_birth(v jsonb) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
declare s text := v ->> 'd'; m text[]; w text := v ->> 'show';
begin
  m := regexp_match(coalesce(s, ''), '^(?:([0-9]{4})-)?([0-9]{2})-([0-9]{2})$');
  if m is null then return null; end if;
  begin perform make_date(coalesce(m[1], '2000')::integer, m[2]::integer, m[3]::integer); exception when others then return null; end;
  if m[1] is not null and m[1]::integer < 1900 then return null; end if;
  if w is null or w not in ('full', 'day', 'sign') then w := 'day'; end if;
  return jsonb_build_object('d', s, 'show', case when m[1] is null and w = 'full' then 'day' else w end);
end $$;
create or replace function public.warmth_link__pc_sign(p text) returns text
language sql immutable security definer set search_path = '' as $$
  select case when d < 120 then 'capricorn' when d < 219 then 'aquarius' when d < 321 then 'pisces' when d < 420 then 'aries' when d < 521 then 'taurus' when d < 622 then 'gemini'
    when d < 723 then 'cancer' when d < 823 then 'leo' when d < 923 then 'virgo' when d < 1024 then 'libra' when d < 1123 then 'scorpio' when d < 1222 then 'sagittarius' else 'capricorn' end
  from (select replace(right(p, 5), '-', '')::integer as d) x
$$;

-- 一張名片的全部欄位：清乾淨、鍵不重複、需要特別檢查的另外檢查。空的欄位不存
create or replace function public.warmth_link__pc_data(p_me uuid, p_data jsonb, p_alias boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare f jsonb; k text; v jsonb; o jsonb := '[]'; seen text[] := '{}'; s text;
begin
  if jsonb_typeof(p_data) is distinct from 'array' then raise exception 'LINK_BAD: 名片的格式不對'; end if;
  if jsonb_array_length(p_data) > 48 then raise exception 'LINK_TOO_BIG: 一張名片最多 48 欄'; end if;
  for f in select value from jsonb_array_elements(p_data) loop
    k := f ->> 'k';
    if jsonb_typeof(f) <> 'object' or coalesce(k, '') !~ '^[a-z][a-z0-9]{1,11}$' or k = any (seen) then raise exception 'LINK_BAD: 名片的格式不對'; end if;
    seen := seen || k; v := public.warmth_link__pc_fit(k, public.warmth_link__pc_clean(f -> 'v'));
    if v is null or v in ('""'::jsonb, '[]'::jsonb, '{}'::jsonb) then continue; end if;
    if k = 'birthday' then
      v := public.warmth_link__pc_birth(v); if v is null then continue; end if;
    elsif k = 'sheet' and not exists (select from public.warmth_link_card_sheets where id::text = v ->> 'id' and owner = p_me and kind = 'own') then continue;
    elsif k = 'talk' and v ->> 'snd' is null then continue;
    elsif k = 'now' and p_alias then continue;      -- 最近在看是跟著帳號走的，放在另一個身分上就看得出是同一個人
    end if;
    s := f ->> 'see';
    o := o || jsonb_build_array(jsonb_build_object('k', k, 'v', v) || case when s = 'me' or (s = 'friends' and p_alias) then '{"see":"me"}'::jsonb when s = 'friends' then '{"see":"friends"}'::jsonb else '{}'::jsonb end);
  end loop;
  if octet_length(o::text) > 60000 then raise exception 'LINK_TOO_BIG: 這張名片的內容太多了，刪掉一些再存'; end if;
  return o;
end $$;

-- 外觀。theme、accent、bg、frame 是基本的；layout、stickers、music、fx 是工坊（自由排版）用的，這裡只清內容、量大小。
-- css 現在一律不收：要先有白名單解析。之後要放寬就取代這一支
create or replace function public.warmth_link__pc_look(p_look jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o jsonb := '{}'; l jsonb := coalesce(p_look, '{}'::jsonb); x jsonb; k text;
begin
  if jsonb_typeof(l) <> 'object' then raise exception 'LINK_BAD: 名片外觀的格式不對'; end if;
  if coalesce(l -> 'css', 'null'::jsonb) not in ('null'::jsonb, '""'::jsonb) then raise exception 'LINK_BAD: 現在還不能放自訂樣式'; end if;
  if coalesce(l ->> 'theme', 'mist') !~ '^[a-z][a-z0-9]{1,23}$' then raise exception 'LINK_BAD: 沒有這個主題'; end if;
  o := jsonb_build_object('theme', coalesce(l ->> 'theme', 'mist'));
  if l ->> 'accent' ~ '^#[0-9a-fA-F]{6}$' then o := o || jsonb_build_object('accent', lower(l ->> 'accent')); end if;
  foreach k in array array['bg', 'frame', 'music', 'fx', 'opt'] loop
    x := public.warmth_link__pc_clean(l -> k); if k in ('bg', 'frame', 'opt') then x := public.warmth_link__pc_fit(k, x); end if;
    if x is not null and x not in ('""'::jsonb, '{}'::jsonb, '[]'::jsonb) and jsonb_typeof(x) in ('object', 'string') then
      if octet_length(x::text) > 2000 then raise exception 'LINK_TOO_BIG: 名片外觀的內容太多了'; end if;
      o := o || jsonb_build_object(k, x);
    end if;
  end loop;
  foreach k in array array['layout', 'stickers'] loop
    x := public.warmth_link__pc_clean(l -> k);
    if jsonb_typeof(x) = 'array' and x <> '[]'::jsonb then o := o || jsonb_build_object(k, x); end if;
  end loop;
  if octet_length(o::text) > 20000 then raise exception 'LINK_TOO_BIG: 名片外觀的內容太多了'; end if;
  return o;
end $$;

/* ---------- 看得到什麼 ---------- */
create or replace function public.warmth_link__pc_newcode() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare s text;
begin
  loop
    s := left(public.warmth_link__code() || public.warmth_link__code(), 10);
    exit when not exists (select from public.warmth_link_cards where code = s);
  end loop;
  return s;
end $$;

create or replace function public.warmth_link__pc_field(p_data jsonb, p_key text) returns jsonb
language sql immutable security definer set search_path = '' as $$
  select f -> 'v' from jsonb_array_elements(coalesce(p_data, '[]'::jsonb)) f where f ->> 'k' = p_key limit 1
$$;
-- 卡上的名字：卡片自己寫的 → 帳號暱稱（另一個身分沒有這個後備）。名字那一欄設成只給好友、只有自己看時，其他人看到的是暱稱。p_level 和 __pc_show 一樣，沒帶＝當成陌生人
drop function if exists public.warmth_link__pc_name(public.warmth_link_cards);
create or replace function public.warmth_link__pc_name(c public.warmth_link_cards, p_level integer default 0) returns text
language sql stable security definer set search_path = '' as $$
  select left(coalesce((select nullif(f ->> 'v', '') from jsonb_array_elements(c.data) f where f ->> 'k' = 'name' and (p_level > 1 or f ->> 'see' is null or (f ->> 'see' = 'friends' and p_level = 1)) limit 1), case when c.alias then nullif(c.title, '') else public.warmth_link__name(c.owner) end, '沒有名字'), 24)
$$;

-- 這個人為什麼看得到這張卡：own 自己的、open 照「誰看得到」、code 分享碼、msg 本人傳到聊天室的、swap 交換來的；看不到是 null
-- 有沒有因為封鎖而看不到。另一個身分只看主人有沒有封鎖我：我封鎖了誰、這張名片就跟著不見，等於說出它是誰的
create or replace function public.warmth_link__pc_shut(c public.warmth_link_cards, p_me uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when c.alias then exists (select from public.warmth_link_blocks where user_id = c.owner and blocked_id = p_me) else public.warmth_link__is_blocked(p_me, c.owner) end
$$;
create or replace function public.warmth_link__pc_may(c public.warmth_link_cards, p_me uuid, p_code text default null, p_msg bigint default null) returns text
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_messages; w text := c.see; pal boolean;
begin
  if c.id is null then return null; end if;
  if c.owner = p_me then return 'own'; end if;
  if c.hidden_at is not null or w = 'private' or public.warmth_link__pc_shut(c, p_me) then return null; end if;
  if w in ('public', 'link') and (public.warmth_link__minor(c.owner) or public.warmth_link__is_quiet(c.owner)) then w := 'friends'; end if;
  if w = 'public' then return 'open'; end if;
  if w = 'link' and p_code <> '' and public.warmth_link__code_in(p_code) = c.code then return 'code'; end if;
  pal := public.warmth_link__is_friend(p_me, c.owner);
  -- 有連結的人：好友不用連結也看得到。不然在好友限定的主要名片放上二維碼，好友頁反而空了；另一個身分還是只認連結
  if not c.alias and (w in ('friends', 'link') or (w = 'picked' and p_me = any (c.see_ids))) and public.warmth_link__lets(c.owner, p_me) then return 'open'; end if;
  if pal and exists (select from public.warmth_link_card_swaps s where (s.give = c.id and s.from_id = c.owner and s.to_id = p_me and s.state in ('wait', 'done')) or (s.back = c.id and s.to_id = c.owner and s.from_id = p_me and s.state = 'done')) then return 'swap'; end if;
  if p_msg is not null then
    begin m := public.warmth_link__visible(p_msg, p_me); exception when others then return null; end;
    if m.sender_id = c.owner and m.kind = 'card' and m.meta #>> '{card,t}' = 'profile' and m.meta #>> '{card,id}' = c.id::text
      and (pal or exists (select from public.warmth_link_rooms where id = m.room_id and kind = 'group')) then return 'msg'; end if;
  end if;
  return null;
end $$;

-- 會隨時變的那幾欄：最近在看、100 問、問卷。沒有東西可以看就是 null
create or replace function public.warmth_link__pc_more(c public.warmth_link_cards, p_me uuid, k text, v jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o jsonb; x jsonb; stamp timestamptz; m jsonb;
begin
  if k = 'now' then
    if c.alias then return null; end if;
    select items, at into x, stamp from public.warmth_link_card_now where owner = c.owner;
    if v -> 'mood' is distinct from 'false'::jsonb then m := public.warmth_link__mood(p_me, c.owner); end if;
    if coalesce(jsonb_array_length(x), 0) = 0 and m is null then return null; end if;
    return jsonb_strip_nulls(jsonb_build_object('items', coalesce(x, '[]'::jsonb), 'at', stamp, 'mood', m));
  elsif k = 'hundred' then
    select jsonb_agg(jsonb_build_object('q', e.key, 'a', e.value ->> 'a') order by e.key) into o from public.warmth_link_card_sheets s, jsonb_each(s.items) e
     where s.owner = c.owner and s.kind = 'hundred' and jsonb_typeof(s.items) = 'object' and e.value -> 'on' = 'true'::jsonb;
    return case when o is null then null else jsonb_build_object('items', o) end;
  elsif k = 'sheet' then
    select jsonb_build_object('id', s.id, 'title', s.title, 'items', (select jsonb_agg(jsonb_build_object('q', i ->> 'q', 'a', i ->> 'a') order by n) from jsonb_array_elements(s.items) with ordinality t(i, n) where i -> 'on' = 'true'::jsonb and coalesce(i ->> 'a', '') <> ''))
      into o from public.warmth_link_card_sheets s where s.id::text = v ->> 'id' and s.owner = c.owner and s.kind = 'own';
    return case when o -> 'items' is null or jsonb_typeof(o -> 'items') <> 'array' then null else o end;
  end if;
  return null;
end $$;

-- 這個人看得到的欄位。p_level：2 本人（連同每一欄的設定）、1 好友、0 其他人
create or replace function public.warmth_link__pc_show(c public.warmth_link_cards, p_data jsonb, p_me uuid, p_level integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare f jsonb; o jsonb := '[]'; v jsonb; x jsonb; k text; w text;
begin
  for f in select value from jsonb_array_elements(p_data) loop
    k := f ->> 'k'; v := f -> 'v'; x := null;
    if p_level < 2 then
      if f ->> 'see' = 'me' or (f ->> 'see' = 'friends' and p_level < 1) then continue; end if;
      if k = 'birthday' then
        w := v ->> 'show'; if w = 'full' and public.warmth_link__minor(c.owner) then w := 'day'; end if;   -- 受保護的帳號不顯示年份
        v := case w when 'full' then jsonb_build_object('show', w, 'd', v ->> 'd') when 'sign' then jsonb_build_object('show', w, 'sign', public.warmth_link__pc_sign(v ->> 'd')) else jsonb_build_object('show', 'day', 'd', right(v ->> 'd', 5)) end;
      end if;
    end if;
    if k in ('now', 'hundred', 'sheet') then
      x := public.warmth_link__pc_more(c, p_me, k, v);
      if x is null and p_level < 2 then continue; end if;
      if k = 'sheet' and c.alias and p_level < 2 then v := '{}'::jsonb; x := x - 'id'; end if;   -- 同一份問卷也可能用真身傳過，編號一對就知道是誰
    end if;
    o := o || jsonb_build_array(jsonb_build_object('k', k, 'v', v) || case when x is null then '{}'::jsonb else jsonb_build_object('x', x) end || case when p_level = 2 and f ? 'see' then jsonb_build_object('see', f -> 'see') else '{}'::jsonb end);
  end loop;
  return o;
end $$;

create or replace function public.warmth_link__pc_level(c public.warmth_link_cards, p_me uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when c.owner = p_me then 2 when c.alias then 0 when public.warmth_link__lets(c.owner, p_me) then 1 else 0 end   -- 另一個身分不分好友，不然會看出是哪個朋友
$$;

-- 列表用：100 問、問卷只說有幾題，內容打開才給
create or replace function public.warmth_link__pc_lite(p_data jsonb) returns jsonb
language sql immutable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(case when f ->> 'k' in ('hundred', 'sheet') and f ? 'x' then jsonb_set(f, '{x}', jsonb_build_object('title', f #> '{x,title}', 'n', jsonb_array_length(coalesce(f #> '{x,items}', '[]'::jsonb)))) else f end order by n), '[]'::jsonb)
  from jsonb_array_elements(coalesce(p_data, '[]'::jsonb)) with ordinality t(f, n)
$$;

-- p_as：本人看「別人眼中的樣子」，friend 或 other
create or replace function public.warmth_link__pc_json(c public.warmth_link_cards, p_me uuid, p_as text default null, p_lite boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare lv integer := public.warmth_link__pc_level(c, p_me); d jsonb;
begin
  if lv = 2 and p_as in ('friend', 'other') then lv := case when p_as = 'friend' and not c.alias then 1 else 0 end; end if;
  d := public.warmth_link__pc_show(c, c.data, p_me, lv);
  return jsonb_build_object('id', c.id, 'rev', c.rev, 'purpose', c.purpose, 'title', c.title, 'data', case when p_lite then public.warmth_link__pc_lite(d) else d end, 'look', c.look, 'at', c.at, 'main', c.main)
    || case when c.alias and lv < 2 then '{}'::jsonb when p_lite then jsonb_build_object('owner', jsonb_build_object('id', c.owner, 'nickname', public.warmth_link__name(c.owner))) else jsonb_build_object('owner', public.warmth_link__brief(p_me, c.owner)) end
    || case when lv = 2 then jsonb_build_object('mine', true, 'see', c.see, 'see_ids', to_jsonb(c.see_ids), 'alias', c.alias, 'code', c.code, 'made', c.made, 'hidden', c.hidden_at is not null,
        'keepers', (select count(*) from public.warmth_link_card_kept where card = c.id)) else '{}'::jsonb end;
end $$;

-- 小小一塊：聊天卡片（整個聊天室都看得到，照陌生人的樣子）、名片頁上的摘要
drop function if exists public.warmth_link__pc_mini(public.warmth_link_cards);
create or replace function public.warmth_link__pc_mini(c public.warmth_link_cards, p_level integer default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', public.warmth_link__pc_name(c, p_level), 'title', c.title, 'purpose', c.purpose, 'look', jsonb_strip_nulls(jsonb_build_object('theme', c.look -> 'theme', 'accent', c.look -> 'accent')))
$$;

/* ---------- 名片夾用的 ---------- */
create or replace function public.warmth_link__pc_snap(c public.warmth_link_cards, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', c.title, 'purpose', c.purpose, 'look', c.look, 'data', public.warmth_link__pc_show(c, c.data, p_me, least(1, public.warmth_link__pc_level(c, p_me))))
$$;
-- 比對有沒有改版：會自己變的欄位不算
create or replace function public.warmth_link__pc_plain(p jsonb) returns jsonb
language sql immutable security definer set search_path = '' as $$
  select jsonb_build_object('title', p -> 'title', 'purpose', p -> 'purpose', 'look', p -> 'look', 'data', (select coalesce(jsonb_agg(f order by n), '[]'::jsonb) from jsonb_array_elements(coalesce(p -> 'data', '[]'::jsonb)) with ordinality t(f, n) where f ->> 'k' not in ('birthday', 'now', 'hundred', 'sheet')))
$$;
create or replace function public.warmth_link__pc_kept_ok(k public.warmth_link_card_kept, c public.warmth_link_cards) returns boolean
language sql stable security definer set search_path = '' as $$
  select c.id is not null and (public.warmth_link__pc_may(c, k.keeper, k.code) is not null
    or (k.given and c.see <> 'private' and c.hidden_at is null and not public.warmth_link__pc_shut(c, k.keeper)))
$$;

-- 一格名片夾。沒收回：card 是要顯示的樣子，changed＝對方改版了、還沒選要不要換
create or replace function public.warmth_link__pc_kept_json(k public.warmth_link_card_kept, p_lite boolean, p_known jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.warmth_link_cards; o jsonb; now_ jsonb; s jsonb; hide text[]; newer boolean := false; p public.warmth_link_profiles; face text;
begin
  select * into c from public.warmth_link_cards where id = k.card;
  o := jsonb_build_object('id', k.id, 'at', k.at, 'via', k.via, 'note', k.note, 'tags', to_jsonb(k.tags), 'name', k.name, 'purpose', k.purpose, 'follow', k.follow);
  if not public.warmth_link__pc_kept_ok(k, c) then return o || '{"state":"gone"}'::jsonb; end if;
  now_ := public.warmth_link__pc_snap(c, k.keeper);
  if k.follow then s := now_;
  else
    newer := c.rev > greatest(k.rev, k.skip) and public.warmth_link__pc_plain(now_) is distinct from public.warmth_link__pc_plain(k.snap);
    -- 後來改成不公開的欄位，收藏裡的舊樣子也要拿掉；會自己變的欄位一律給現在的
    select coalesce(array_agg(f ->> 'k'), '{}') into hide from jsonb_array_elements(c.data) f where not exists (select from jsonb_array_elements(now_ -> 'data') g where g ->> 'k' = f ->> 'k');
    s := k.snap || jsonb_build_object('data', (select coalesce(jsonb_agg(coalesce(l.g, t.f) order by t.n), '[]'::jsonb) from jsonb_array_elements(k.snap -> 'data') with ordinality t(f, n)
      left join lateral (select g from jsonb_array_elements(now_ -> 'data') g where g ->> 'k' = t.f ->> 'k' and g ->> 'k' in ('birthday', 'now', 'hundred', 'sheet')) l on true
      where t.f ->> 'k' <> all (hide) and (l.g is not null or t.f ->> 'k' not in ('birthday', 'now', 'hundred', 'sheet'))));
  end if;
  if not c.alias then
    select * into p from public.warmth_link_profiles where id = c.owner; face := p.face;
    o := o || jsonb_build_object('who', jsonb_build_object('id', p.id, 'nickname', p.nickname, 'face', face, 'avatar', case when p_known ->> p.id::text = face then null else p.avatar end,
      'remark', coalesce((select remark from public.warmth_link_friends where user_id = k.keeper and friend_id = p.id), '')));
  end if;
  return o || jsonb_build_object('state', 'ok', 'changed', newer, 'card', s || jsonb_build_object('id', c.id, 'rev', case when k.follow then c.rev else k.rev end, 'data', case when p_lite then public.warmth_link__pc_lite(s -> 'data') else s -> 'data' end)
      || case when c.alias then '{}'::jsonb else jsonb_build_object('owner', jsonb_build_object('id', p.id, 'nickname', p.nickname)) end)
    || case when newer and not p_lite then jsonb_build_object('fresh', now_ || jsonb_build_object('id', c.id, 'rev', c.rev)) else '{}'::jsonb end;
end $$;

-- 收下（或換成新的）一張：存這個人現在看得到的樣子
create or replace function public.warmth_link__pc_keep(p_me uuid, c public.warmth_link_cards, p_via text, p_how text, p_code text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare v uuid; s jsonb := public.warmth_link__pc_snap(c, p_me); n integer;
begin
  select id into v from public.warmth_link_card_kept where keeper = p_me and card = c.id;
  if v is null then
    select count(*) into n from public.warmth_link_card_kept where keeper = p_me;
    if n >= 300 then raise exception 'LINK_LIMIT: 名片夾滿了（最多 300 張），先拿掉幾張'; end if;
  end if;
  insert into public.warmth_link_card_kept(keeper, owner, card, name, purpose, snap, rev, code, given, via)
    values (p_me, c.owner, c.id, public.warmth_link__pc_name(c, least(1, public.warmth_link__pc_level(c, p_me))), c.purpose, s, c.rev, case when p_how = 'code' then c.code end, p_how in ('msg', 'swap'), p_via)
  on conflict (keeper, card) do update set snap = excluded.snap, rev = excluded.rev, name = excluded.name, purpose = excluded.purpose, code = coalesce(excluded.code, public.warmth_link_card_kept.code),
    given = public.warmth_link_card_kept.given or excluded.given, via = case when excluded.via = 'swap' then 'swap' else public.warmth_link_card_kept.via end
  returning id into v;
  perform public.warmth_link__media_use(c.owner, 'kept:' || v, public.warmth_link__pc_media(s::text));
  return v;
end $$;

/* ---------- 刪除與解除好友 ---------- */
-- 刪掉的編號只有原本的主人能再用。不然別人拿同一個編號建一張，舊聊天裡的名片打開就變成他的
create table if not exists public.warmth_link_card_gone (
  id uuid primary key, owner uuid references public.warmth_link_profiles(id) on delete set null,   -- 帳號註銷了就是空的：誰都不能用
  at timestamptz not null default now());
-- 名片刪掉：別人收著的內容一起清掉（只剩夾子上的名字），還沒完成的交換作廢，檔案放掉
create or replace function public.warmth_link__pc_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.warmth_link_media_uses where ref = 'card:' || old.id or ref in (select 'kept:' || id from public.warmth_link_card_kept where card = old.id);
  update public.warmth_link_card_kept set snap = '{}'::jsonb, code = null, given = false where card = old.id;
  update public.warmth_link_card_swaps set state = 'gone' where (give = old.id or back = old.id) and state in ('wait', 'done');
  insert into public.warmth_link_card_gone(id, owner) values (old.id, (select id from public.warmth_link_profiles where id = old.owner)) on conflict (id) do update set owner = excluded.owner, at = now();
  return old;
end $$;
drop trigger if exists warmth_link_cards_gone on public.warmth_link_cards;
create trigger warmth_link_cards_gone before delete on public.warmth_link_cards for each row execute function public.warmth_link__pc_gone();
create or replace function public.warmth_link__pc_unkeep() returns trigger
language plpgsql security definer set search_path = '' as $$
begin delete from public.warmth_link_media_uses where ref = 'kept:' || old.id; return null; end $$;
drop trigger if exists warmth_link_card_kept_gone on public.warmth_link_card_kept;
create trigger warmth_link_card_kept_gone after delete on public.warmth_link_card_kept for each row execute function public.warmth_link__pc_unkeep();
-- 解除好友：互相交換的、傳過的都收回（公開的名片本來就看得到，但收著的那一份換成現在不是好友看得到的樣子，限好友的欄位不留下來）
create or replace function public.warmth_link__pc_part() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.warmth_link_card_swaps set state = 'gone' where state in ('wait', 'done') and ((from_id = old.user_id and to_id = old.friend_id) or (from_id = old.friend_id and to_id = old.user_id));
  update public.warmth_link_card_kept k set given = false, snap = case when c.alias then k.snap else public.warmth_link__pc_snap(c, k.keeper) end, rev = case when c.alias then k.rev else c.rev end, name = case when c.alias then k.name else public.warmth_link__pc_name(c) end
    from public.warmth_link_cards c where c.id = k.card and k.keeper = old.user_id and k.owner = old.friend_id;   -- 另一個身分照舊：跟著變就看得出是誰
  return null;
end $$;
-- 改成限好友、只有自己的欄位與排版零件：從別人收著的那一份真的拿掉。只在顯示時藏的話，之後把欄位刪了，舊的反而又看得到
create or replace function public.warmth_link__pc_trim() returns trigger
language plpgsql security definer set search_path = '' as $$
declare mine text[]; pals text[]; my_i text[]; pal_i text[];
begin
  select coalesce(array_agg(f ->> 'k') filter (where f ->> 'see' = 'me'), '{}'), coalesce(array_agg(f ->> 'k') filter (where f ->> 'see' = 'friends'), '{}') into mine, pals from jsonb_array_elements(new.data) f;
  select coalesce(array_agg(r ->> 'i') filter (where r ->> 'see' = 'me'), '{}'), coalesce(array_agg(r ->> 'i') filter (where r ->> 'see' = 'friends'), '{}') into my_i, pal_i
    from jsonb_array_elements(case when jsonb_typeof(new.look -> 'layout') = 'array' then new.look -> 'layout' else '[]'::jsonb end) r where r ? 'i';
  if mine || pals || my_i || pal_i = '{}' then return null; end if;
  update public.warmth_link_card_kept k set snap = z.s, name = case when 'name' = any (mine || pals) then z.nm else k.name end from (
    select t.id, public.warmth_link__pc_name(new, case when p.pal then 1 else 0 end) as nm, t.snap || case when jsonb_typeof(t.snap -> 'data') = 'array' then jsonb_build_object('data', (select coalesce(jsonb_agg(f order by n), '[]'::jsonb) from jsonb_array_elements(t.snap -> 'data') with ordinality e(f, n) where f ->> 'k' <> all (mine || case when p.pal then '{}' else pals end))) else '{}'::jsonb end
        || case when jsonb_typeof(t.snap #> '{look,layout}') = 'array' then jsonb_build_object('look', (t.snap -> 'look') || jsonb_build_object('layout', (select coalesce(jsonb_agg(r order by n), '[]'::jsonb) from jsonb_array_elements(t.snap #> '{look,layout}') with ordinality e(r, n)
          where coalesce(r ->> 'i', '') <> all (my_i || case when p.pal then '{}' else pal_i end)))) else '{}'::jsonb end as s
      from public.warmth_link_card_kept t cross join lateral (select not new.alias and public.warmth_link__is_friend(t.keeper, new.owner) as pal) p where t.card = new.id) z
   where k.id = z.id and k.snap is distinct from z.s;
  return null;
end $$;
drop trigger if exists warmth_link_cards_trim on public.warmth_link_cards;
create trigger warmth_link_cards_trim after update of data, look on public.warmth_link_cards for each row when ((old.data, old.look) is distinct from (new.data, new.look)) execute function public.warmth_link__pc_trim();
drop trigger if exists warmth_link_cards_part on public.warmth_link_friends;
create trigger warmth_link_cards_part after delete on public.warmth_link_friends for each row execute function public.warmth_link__pc_part();

/* ---------- 我的名片 ---------- */
create or replace function public.warmth_link_cards() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object('max', 12, 'minor', public.warmth_link__minor(me),
    'cards', (select coalesce(jsonb_agg(public.warmth_link__pc_json(c, me, null, true) order by c.pos, c.made), '[]'::jsonb) from public.warmth_link_cards c where c.owner = me),
    'swaps', (select count(*) from public.warmth_link_card_swaps s where s.to_id = me and s.state = 'wait' and public.warmth_link__is_friend(me, s.from_id)),
    'kept', (select count(*) from public.warmth_link_card_kept where keeper = me),
    'hundred', (select jsonb_build_object('n', count(*), 'open', count(*) filter (where e.value -> 'on' = 'true'::jsonb)) from public.warmth_link_card_sheets s, jsonb_each(s.items) e where s.owner = me and s.kind = 'hundred' and jsonb_typeof(s.items) = 'object'),
    'sheets', (select count(*) from public.warmth_link_card_sheets where owner = me and kind = 'own'),
    'fills', (select count(*) from public.warmth_link_card_fills f join public.warmth_link_card_sheets s on s.id = f.sheet where s.owner = me and not f.seen and not public.warmth_link__is_blocked(me, f.who)));
end $$;

-- 內容變了：記一版。p_new：一定要新的一版（還原舊版時）
create or replace function public.warmth_link__pc_version(c public.warmth_link_cards, p_new boolean default false) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare l public.warmth_link_card_versions; n_ integer;
begin
  select * into l from public.warmth_link_card_versions where card = c.id order by n desc limit 1;
  if l.card is not null and not p_new and l.label = '' and l.at > clock_timestamp() - interval '30 minutes' then
    update public.warmth_link_card_versions set title = c.title, purpose = c.purpose, data = c.data, look = c.look where card = c.id and n = l.n;
  else
    insert into public.warmth_link_card_versions(card, n, title, purpose, data, look, at) values (c.id, coalesce(l.n, 0) + 1, c.title, c.purpose, c.data, c.look, clock_timestamp());
    select count(*) into n_ from public.warmth_link_card_versions where card = c.id;
    if n_ > 60 then   -- 先丟沒取名字的舊版
      delete from public.warmth_link_card_versions v using (select x.n from public.warmth_link_card_versions x where x.card = c.id order by (x.label <> ''), x.n limit n_ - 60) o where v.card = c.id and v.n = o.n;
    end if;
  end if;
end $$;
-- 這張卡（現在的加上每一版）用到的檔案
create or replace function public.warmth_link__pc_files(c public.warmth_link_cards) returns uuid[]
language sql volatile security definer set search_path = '' as $$
  select public.warmth_link__media_use(c.owner, 'card:' || c.id, public.warmth_link__pc_media(c.data::text || c.look::text || coalesce((select string_agg(v.data::text || v.look::text, '') from public.warmth_link_card_versions v where v.card = c.id), '')))
$$;

-- 新增或修改。p_id 由這台裝置先產生：斷線重送不會變兩張。p_rev 是開始編輯時的版本，別台改過就把新的還給你自己決定
create or replace function public.warmth_link_card_save(p_id uuid, p_card jsonb, p_rev integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p jsonb := coalesce(p_card, '{}'::jsonb); c public.warmth_link_cards; o public.warmth_link_cards; n integer; fresh boolean; good uuid[]; ids uuid[];
begin
  if p_id is null or jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 名片的格式不對'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into o from public.warmth_link_cards where id = p_id for update;
  if o.id is not null and o.owner <> me then raise exception 'LINK_NOT_FOUND: 找不到這張名片'; end if;
  if o.id is not null and p_rev is not null and p_rev <> o.rev then return jsonb_build_object('stale', true, 'card', public.warmth_link__pc_json(o, me)); end if;
  perform public.warmth_link__hit(me, 'cardsave', 300, interval '1 day', '今天改太多次了，明天再改');
  fresh := o.id is null; c := o;
  if fresh then
    delete from public.warmth_link_card_gone where id = p_id and owner = me;   -- 自己刪掉又重送的：照樣可以
    if exists (select from public.warmth_link_card_gone where id = p_id) then raise exception 'LINK_NOT_FOUND: 找不到這張名片'; end if;
    select count(*) into n from public.warmth_link_cards where owner = me;
    if n >= 12 then raise exception 'LINK_LIMIT: 最多 12 張名片，先刪掉一張'; end if;
    c.id := p_id; c.owner := me; c.purpose := coalesce(p ->> 'purpose', 'daily'); c.title := ''; c.data := '[]'; c.look := '{"theme":"mist"}'; c.see := 'friends'; c.see_ids := '{}'; c.alias := false; c.main := false; c.rev := 0;
    c.pos := coalesce((select max(pos) + 1 from public.warmth_link_cards where owner = me), 0); c.made := now(); c.code := public.warmth_link__pc_newcode();
  end if;
  if p ? 'purpose' then c.purpose := p ->> 'purpose'; end if;
  if c.purpose is null or c.purpose not in ('daily', 'oc', 'anime', 'game', 'creator', 'custom') then raise exception 'LINK_BAD: 選一種用途'; end if;
  if p ? 'alias' then c.alias := coalesce((p ->> 'alias')::boolean, false); end if;
  if p ? 'title' then c.title := public.warmth_link__line(p ->> 'title', 24); end if;
  if p ? 'data' or c.alias is distinct from o.alias then c.data := public.warmth_link__pc_data(me, coalesce(p -> 'data', c.data), c.alias); end if;
  if p ? 'look' then c.look := public.warmth_link__pc_look(p -> 'look'); end if;
  if p ? 'see' then c.see := p ->> 'see'; end if;
  if c.see is null or c.see not in ('public', 'friends', 'picked', 'link', 'private') then raise exception 'LINK_BAD: 選誰看得到'; end if;
  if c.alias and c.see in ('friends', 'picked') then raise exception 'LINK_BAD: 另一個身分的名片不掛在你的帳號上，選「拿到連結的人」或「只有自己」'; end if;
  if c.see in ('public', 'link') and public.warmth_link__minor(me) then raise exception 'LINK_PROTECTED: 受保護的帳號，名片只能給好友看'; end if;
  if c.alias and coalesce(public.warmth_link__pc_field(c.data, 'name') #>> '{}', '') = '' then raise exception 'LINK_BAD: 另一個身分要有自己的名字'; end if;
  if p ? 'see_ids' then
    if jsonb_typeof(p -> 'see_ids') <> 'array' or jsonb_array_length(p -> 'see_ids') > 200 then raise exception 'LINK_BAD: 最多指定 200 位'; end if;
    select coalesce(array_agg(f.friend_id), '{}') into c.see_ids from public.warmth_link_friends f where f.user_id = me and f.friend_id::text in (select jsonb_array_elements_text(p -> 'see_ids'));
  end if;
  perform public.warmth_link__safe(c.title || ' ' || c.data::text);
  -- 主要名片：第一張自動就是；要換就指定另一張
  if c.alias then c.main := false;
  elsif p -> 'main' = 'true'::jsonb or not exists (select from public.warmth_link_cards where owner = me and main and id <> c.id) then c.main := true;
  end if;
  if c.main then update public.warmth_link_cards set main = false where owner = me and main and id <> c.id; end if;
  if fresh or (c.title, c.purpose, c.data, c.look) is distinct from (o.title, o.purpose, o.data, o.look) then c.rev := c.rev + 1; c.at := clock_timestamp(); end if;
  if fresh then
    insert into public.warmth_link_cards(id, owner, purpose, title, data, look, see, see_ids, main, alias, code, rev, pos, made, at) values (c.id, me, c.purpose, c.title, c.data, c.look, c.see, c.see_ids, c.main, c.alias, c.code, c.rev, c.pos, c.made, c.at);
  else
    update public.warmth_link_cards set purpose = c.purpose, title = c.title, data = c.data, look = c.look, see = c.see, see_ids = c.see_ids, main = c.main, alias = c.alias, rev = c.rev, at = c.at where id = c.id;
  end if;
  if not c.main and not c.alias and not exists (select from public.warmth_link_cards where owner = me and main) then update public.warmth_link_cards set main = true where id = c.id returning * into c; end if;
  if o.main and c.alias then   -- 原本的主要名片變成另一個身分：換下一張
    update public.warmth_link_cards set main = true where id = (select id from public.warmth_link_cards where owner = me and not alias order by pos, made limit 1);
  end if;
  if c.rev is distinct from o.rev then
    perform public.warmth_link__pc_version(c);
    good := public.warmth_link__pc_files(c);
    ids := public.warmth_link__pc_media(c.data::text || c.look::text);
    if exists (select unnest(ids) except select unnest(good) except select unnest(public.warmth_link__pc_media(coalesce(o.data::text, '') || coalesce(o.look::text, '')))) then
      raise exception 'LINK_BAD: 有圖片或聲音還沒傳完，重新放一次'; end if;
  end if;
  perform public.warmth_link__wake(array[me], 'cards');
  return public.warmth_link__pc_json(c, me);
end $$;

create or replace function public.warmth_link_card_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  delete from public.warmth_link_cards where id = p_id and owner = me returning main into w;
  if w is null then raise exception 'LINK_NOT_FOUND: 找不到這張名片'; end if;
  if w then update public.warmth_link_cards set main = true where id = (select id from public.warmth_link_cards where owner = me and not alias order by pos, made limit 1); end if;
  perform public.warmth_link__wake(array[me], 'cards');
  return public.warmth_link_cards();
end $$;

create or replace function public.warmth_link_card_sort(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  update public.warmth_link_cards c set pos = o.n from unnest(p_ids[1:12]) with ordinality o(id, n) where c.id = o.id and c.owner = me;
  perform public.warmth_link__wake(array[me], 'cards');
  return jsonb_build_object('ok', true);
end $$;

-- 換一組分享碼：舊的連結、二維碼、用舊碼收著的都失效
create or replace function public.warmth_link_card_code(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s text;
begin
  perform public.warmth_link__hit(me, 'cardnew', 20, interval '1 day', '今天換太多次了，明天再換');
  update public.warmth_link_cards set code = public.warmth_link__pc_newcode() where id = p_id and owner = me returning code into s;
  if s is null then raise exception 'LINK_NOT_FOUND: 找不到這張名片'; end if;
  return jsonb_build_object('code', s);
end $$;

/* ---------- 看一張 ---------- */
-- 用編號、分享碼、人（他的主要名片）、或聊天裡的那則訊息。看不到一律 { gone:true }，不說是沒有還是不給看
create or replace function public.warmth_link_card(p_id uuid default null, p_code text default null, p_user uuid default null, p_msg bigint default null, p_as text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_cards; k public.warmth_link_card_kept; s public.warmth_link_card_swaps; how text; o jsonb;
begin
  if coalesce(p_code, '') <> '' then
    perform public.warmth_link__hit(me, 'cardcode', 120, interval '10 minutes', '看得太快了，等一下再試');
    select * into c from public.warmth_link_cards where code = public.warmth_link__code_in(p_code);
  elsif p_id is not null then select * into c from public.warmth_link_cards where id = p_id;
  elsif p_user is not null then select * into c from public.warmth_link_cards where owner = p_user and main;
  end if;
  how := public.warmth_link__pc_may(c, me, p_code, p_msg);
  if c.id is not null and c.owner <> me then
    select * into k from public.warmth_link_card_kept where keeper = me and card = c.id;
    if how is null and k.id is not null and public.warmth_link__pc_kept_ok(k, c) then how := 'kept'; end if;
  end if;
  if how is null then return jsonb_build_object('gone', true); end if;
  o := public.warmth_link__pc_json(c, me, p_as) || jsonb_build_object('how', how, 'open', c.see = 'public' and how = 'open');   -- open：公開的，別人也能轉傳
  if c.owner = me then return o; end if;
  if k.id is not null then o := o || jsonb_build_object('kept', jsonb_build_object('id', k.id, 'follow', k.follow, 'changed', not k.follow and c.rev > greatest(k.rev, k.skip) and public.warmth_link__pc_plain(public.warmth_link__pc_snap(c, me)) is distinct from public.warmth_link__pc_plain(k.snap))); end if;
  select * into s from public.warmth_link_card_swaps where ((from_id = me and to_id = c.owner and state in ('wait', 'no')) or (from_id = c.owner and to_id = me and state = 'wait') or (state = 'done' and ((give = c.id and to_id = me) or (back = c.id and from_id = me))))
    order by (state = 'wait' and from_id <> me and give = c.id) desc, (state = 'done') desc, at desc limit 1;
  if s.id is not null and (not c.alias or c.id in (s.give, s.back)) then o := o || jsonb_build_object('swap', jsonb_build_object('id', s.id, 'dir', case when s.state = 'done' then 'done' when s.from_id = me then 'out' else 'in' end, 'note', case when s.state = 'wait' and s.to_id = me then s.note else '' end, 'here', c.id is not distinct from s.give or c.id is not distinct from s.back)); end if;
  -- 從公開的名片、分享碼認識的人：可以直接在這裡申請加好友
  if not c.alias and public.warmth_link__state(me, c.owner) = 'none' then perform public.warmth_link__look(me, c.owner, 'card', ''); end if;
  return o;
end $$;

-- 好友頁、名片頁上的一小塊：主要名片的摘要；沒有、或不給你看就是 null
create or replace function public.warmth_link_card_brief(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_cards; d jsonb; n integer;
begin
  select count(*) into n from public.warmth_link_cards x where x.owner = p_user and not x.alias and public.warmth_link__pc_may(x, me) is not null;
  select * into c from public.warmth_link_cards where owner = p_user and main;
  if n = 0 then return null; end if;
  if public.warmth_link__pc_may(c, me) is null then select x.* into c from public.warmth_link_cards x where x.owner = p_user and not x.alias and public.warmth_link__pc_may(x, me) is not null order by x.pos, x.made limit 1; end if;
  d := public.warmth_link__pc_show(c, c.data, me, least(1, public.warmth_link__pc_level(c, me)));
  return public.warmth_link__pc_mini(c, least(1, public.warmth_link__pc_level(c, me))) || jsonb_build_object('rev', c.rev, 'n', n, 'look', jsonb_strip_nulls(jsonb_build_object('theme', c.look -> 'theme', 'accent', c.look -> 'accent', 'bg', c.look -> 'bg', 'frame', c.look -> 'frame')),
    'line', left(coalesce(public.warmth_link__pc_field(d, 'line') #>> '{}', ''), 60), 'intro', left(coalesce(public.warmth_link__pc_field(d, 'about') #>> '{}', ''), 90),
    'avatar', public.warmth_link__pc_field(d, 'avatar'), 'roman', public.warmth_link__pc_field(d, 'roman'),
    'tags', (select coalesce(jsonb_agg(t order by n_), '[]'::jsonb) from (select value as t, ordinality as n_ from jsonb_array_elements(case when jsonb_typeof(public.warmth_link__pc_field(d, 'tags')) = 'array' then public.warmth_link__pc_field(d, 'tags') else '[]'::jsonb end) with ordinality limit 6) z));
end $$;

-- 這個人願意給我看的名片。另一個身分的不會在這裡，也不會說有
create or replace function public.warmth_link_card_list(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object('cards', (select coalesce(jsonb_agg(public.warmth_link__pc_json(c, me, case when c.owner = me then 'friend' end, true) order by c.main desc, c.pos, c.made), '[]'::jsonb)
    from public.warmth_link_cards c where c.owner = p_user and not c.alias and public.warmth_link__pc_may(c, me) is not null));
end $$;

/* ---------- 版本 ---------- */
create or replace function public.warmth_link_card_versions(p_id uuid, p_before integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_cards;
begin
  select * into c from public.warmth_link_cards where id = p_id and owner = me;
  if c.id is null then raise exception 'LINK_NOT_FOUND: 找不到這張名片'; end if;
  return jsonb_build_object('total', (select count(*) from public.warmth_link_card_versions where card = c.id), 'last', (select max(n) from public.warmth_link_card_versions where card = c.id),
    'dates', (select coalesce(jsonb_agg(jsonb_build_object('n', n, 'at', at, 'label', label) order by n desc), '[]'::jsonb) from public.warmth_link_card_versions where card = c.id),
    'versions', (select coalesce(jsonb_agg(jsonb_build_object('n', v.n, 'title', v.title, 'purpose', v.purpose, 'data', public.warmth_link__pc_lite(public.warmth_link__pc_show(c, v.data, me, 2)), 'look', v.look, 'label', v.label, 'at', v.at) order by v.n desc), '[]'::jsonb)
      from (select * from public.warmth_link_card_versions where card = c.id and (p_before is null or n < p_before) order by n desc limit 12) v));
end $$;

-- label 替這段時期取名字、restore 還原成新的一版、drop 刪掉這一版
create or replace function public.warmth_link_card_version(p_id uuid, p_n integer, p_act text, p_label text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_cards; v public.warmth_link_card_versions; s text := public.warmth_link__line(p_label, 20);
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into c from public.warmth_link_cards where id = p_id and owner = me for update;
  select * into v from public.warmth_link_card_versions where card = c.id and n = p_n;
  if v.card is null then raise exception 'LINK_NOT_FOUND: 找不到這一版'; end if;
  if p_act = 'label' then
    perform public.warmth_link__safe(s);
    update public.warmth_link_card_versions set label = s where card = c.id and n = p_n;
  elsif p_act = 'restore' then
    perform public.warmth_link__hit(me, 'cardsave', 300, interval '1 day', '今天改太多次了，明天再改');
    update public.warmth_link_cards set title = v.title, purpose = v.purpose, data = public.warmth_link__pc_data(me, v.data, c.alias), look = v.look, rev = rev + 1, at = clock_timestamp() where id = c.id returning * into c;
    perform public.warmth_link__pc_version(c, true); perform public.warmth_link__pc_files(c);
    perform public.warmth_link__wake(array[me], 'cards');
  elsif p_act = 'drop' then
    if p_n = (select max(n) from public.warmth_link_card_versions where card = c.id) then raise exception 'LINK_BAD: 現在這一版不能刪'; end if;
    delete from public.warmth_link_card_versions where card = c.id and n = p_n; perform public.warmth_link__pc_files(c);
  else raise exception 'LINK_BAD: 不認得這個動作';
  end if;
  return public.warmth_link__pc_json(c, me);
end $$;

/* ---------- 名片夾 ---------- */
create or replace function public.warmth_link_card_keep(p_id uuid, p_on boolean default true, p_code text default null, p_msg bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_cards; how text; v uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if not p_on then delete from public.warmth_link_card_kept where keeper = me and card = p_id; perform public.warmth_link__wake(array[me], 'cards'); return jsonb_build_object('kept', false); end if;
  select * into c from public.warmth_link_cards where id = p_id; how := public.warmth_link__pc_may(c, me, p_code, p_msg);
  if how is null then raise exception 'LINK_NOT_FOUND: 找不到這張名片，可能已經收回'; end if;
  if how = 'own' then raise exception 'LINK_BAD: 這是你自己的名片'; end if;
  perform public.warmth_link__hit(me, 'cardkeep', 120, interval '1 day', '今天收太多張了，明天再收');
  v := public.warmth_link__pc_keep(me, c, 'keep', how, p_code);
  perform public.warmth_link__wake(array[me], 'cards');
  return jsonb_build_object('kept', true, 'id', v);
end $$;

-- p_opts：{ id 只要這一格（連同新舊兩個樣子）｜ purpose、tag、q、before 上一頁最後一張的時間, n, known 頭像指紋 }
create or replace function public.warmth_link_card_kept(p_opts jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o jsonb := coalesce(p_opts, '{}'::jsonb); k public.warmth_link_card_kept; lim integer := coalesce(public.warmth_link__int(o, 'n', 1, 60), 40); q text := lower(public.warmth_link__line(o ->> 'q', 40)); cut timestamptz; rows_ jsonb;
begin
  if o ? 'id' then
    select * into k from public.warmth_link_card_kept where id::text = o ->> 'id' and keeper = me;
    if k.id is null then return jsonb_build_object('gone', true); end if;
    return public.warmth_link__pc_kept_json(k, false, '{}'::jsonb);
  end if;
  begin cut := (o ->> 'before')::timestamptz; exception when others then cut := null; end;
  select coalesce(jsonb_agg(public.warmth_link__pc_kept_json(x::public.warmth_link_card_kept, true, coalesce(o -> 'known', '{}'::jsonb)) order by x.at desc, x.id), '[]'::jsonb) into rows_ from (
    select * from public.warmth_link_card_kept t where t.keeper = me and (cut is null or t.at < cut) and (o ->> 'purpose' is null or t.purpose = o ->> 'purpose') and (o ->> 'tag' is null or o ->> 'tag' = any (t.tags))
      and (q = '' or position(q in lower(t.name || ' ' || t.note || ' ' || array_to_string(t.tags, ' ') || ' ' || coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = t.owner
        and exists (select from public.warmth_link_cards c where c.id = t.card and not c.alias)), ''))) > 0)   -- 另一個身分不能用我給本人的備註找到
    order by t.at desc, t.id limit lim) x;
  return jsonb_build_object('items', rows_, 'more', jsonb_array_length(rows_) = lim,
    'total', (select count(*) from public.warmth_link_card_kept where keeper = me),
    'purposes', (select coalesce(jsonb_object_agg(purpose, n), '{}'::jsonb) from (select purpose, count(*) as n from public.warmth_link_card_kept where keeper = me group by 1) z),
    'tags', (select coalesce(jsonb_agg(jsonb_build_object('t', t, 'n', n) order by n desc, t), '[]'::jsonb) from (select t, count(*) as n from public.warmth_link_card_kept x, unnest(x.tags) t where x.keeper = me group by 1) z));
end $$;

-- p_patch：note、tags、follow；take：'new' 換成新的樣子、'old' 保留當時的（這一版不再問）
create or replace function public.warmth_link_card_kept_set(p_id uuid, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); k public.warmth_link_card_kept; c public.warmth_link_cards; p jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  select * into k from public.warmth_link_card_kept where id = p_id and keeper = me for update;
  if k.id is null then raise exception 'LINK_NOT_FOUND: 名片夾裡沒有這一張'; end if;
  if p ? 'note' then k.note := left(btrim(coalesce(p ->> 'note', '')), 300); end if;
  if p ? 'tags' then
    if jsonb_typeof(p -> 'tags') <> 'array' then raise exception 'LINK_BAD: 標籤的格式不對'; end if;
    select coalesce(array_agg(t order by n), '{}') into k.tags from (select t, min(n) as n from (select public.warmth_link__line(value, 12) as t, ordinality as n from jsonb_array_elements_text(p -> 'tags') with ordinality) z where t <> '' group by t order by min(n) limit 8) y;
  end if;
  perform public.warmth_link__safe(k.note || ' ' || array_to_string(k.tags, ' '));
  select * into c from public.warmth_link_cards where id = k.card;
  if (p ? 'follow' or p ? 'take') and not public.warmth_link__pc_kept_ok(k, c) then raise exception 'LINK_GONE: 這張名片已經收回了'; end if;
  if p ->> 'take' = 'new' or (p ? 'follow' and k.follow is distinct from (p ->> 'follow')::boolean) then   -- 不再跟著更新的時候，把現在的樣子留下來
    perform public.warmth_link__hit(me, 'cardtake', 120, interval '1 day', '今天更新太多次了，明天再更新');   -- 每次都重寫一整份
    k.snap := public.warmth_link__pc_snap(c, me); k.rev := c.rev; k.name := public.warmth_link__pc_name(c, least(1, public.warmth_link__pc_level(c, me))); k.purpose := c.purpose;
    perform public.warmth_link__media_use(c.owner, 'kept:' || k.id, public.warmth_link__pc_media(k.snap::text));
  elsif p ->> 'take' = 'old' then k.skip := c.rev;
  end if;
  if p ? 'follow' then k.follow := coalesce((p ->> 'follow')::boolean, false); end if;
  update public.warmth_link_card_kept set note = k.note, tags = k.tags, follow = k.follow, snap = k.snap, rev = k.rev, skip = k.skip, name = k.name, purpose = k.purpose where id = k.id returning * into k;
  perform public.warmth_link__wake(array[me], 'cards');
  return public.warmth_link__pc_kept_json(k, false, '{}'::jsonb);
end $$;

create or replace function public.warmth_link_card_kept_drop(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  delete from public.warmth_link_card_kept where keeper = me and id = any (p_ids[1:100]); get diagnostics n = row_count;
  perform public.warmth_link__wake(array[me], 'cards');
  return jsonb_build_object('gone', n);
end $$;

/* ---------- 交換 ---------- */
create or replace function public.warmth_link__pc_swap_json(s public.warmth_link_card_swaps, p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o uuid := case when s.from_id = p_me then s.to_id else s.from_id end; c public.warmth_link_cards;
begin
  select * into c from public.warmth_link_cards where id = s.give;
  return jsonb_build_object('id', s.id, 'dir', case when s.from_id = p_me then 'out' else 'in' end, 'note', s.note, 'at', s.at,
    'state', case when s.state = 'no' and s.from_id = p_me then 'wait' else s.state end,      -- 對方說先不要：不告訴提出的人，跟好友申請一樣
    'who', public.warmth_link__pj(o) || jsonb_build_object('remark', coalesce((select remark from public.warmth_link_friends where user_id = p_me and friend_id = o), '')),
    'card', case when c.id is null then null else public.warmth_link__pc_json(c, p_me, case when c.owner = p_me then 'friend' end, true) end, 'back', s.back);
end $$;

create or replace function public.warmth_link_card_swaps() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  update public.warmth_link_card_swaps set state = 'gone' where state in ('wait', 'no') and at < now() - interval '60 days' and (from_id = me or to_id = me);
  return jsonb_build_object('items', (select coalesce(jsonb_agg(public.warmth_link__pc_swap_json(s, me) order by s.at desc), '[]'::jsonb) from (
    select * from public.warmth_link_card_swaps x where ((x.to_id = me and x.state = 'wait') or (x.from_id = me and x.state in ('wait', 'no'))) and x.give is not null and public.warmth_link__is_friend(me, case when x.from_id = me then x.to_id else x.from_id end)
    order by x.at desc limit 60) s));
end $$;

-- offer 遞一張給好友（p_user、p_card、p_note）、answer 選一張回給他（p_id、p_card）、decline 先不要、drop 收回（提出後反悔；或交換過之後兩邊一起收回）
create or replace function public.warmth_link_card_swap(p_act text, p_id uuid default null, p_user uuid default null, p_card uuid default null, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s public.warmth_link_card_swaps; c public.warmth_link_cards; g public.warmth_link_cards; act text := p_act; v_note text := public.warmth_link__line(p_note, 60); room uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if act = 'offer' then
    if p_user is null or p_user = me or not public.warmth_link__is_friend(me, p_user) then raise exception 'LINK_NOT_FRIEND: 只能跟好友交換名片'; end if;
    if public.warmth_link__is_blocked(me, p_user) then raise exception 'LINK_BLOCKED: 你們之間有封鎖，不能交換名片'; end if;
    select * into s from public.warmth_link_card_swaps where from_id = p_user and to_id = me and state = 'wait' for update;
    if s.id is not null then act := 'answer';     -- 對方剛好也遞了一張過來：直接當成互換
    elsif exists (select from public.warmth_link_card_swaps where from_id = me and to_id = p_user and state in ('wait', 'no') and at > now() - interval '7 days') then raise exception 'LINK_BAD: 你已經遞過一張給他了，等他回'; end if;
  elsif act in ('answer', 'decline', 'drop') then
    select * into s from public.warmth_link_card_swaps where id = p_id and (from_id = me or to_id = me) for update;
    if s.id is null or s.state = 'gone' then raise exception 'LINK_GONE: 這次交換已經收回了'; end if;
  else raise exception 'LINK_BAD: 不認得這個動作';
  end if;
  if act = 'decline' then
    if s.to_id <> me then raise exception 'LINK_FORBIDDEN: 這要對方決定'; end if;
    if s.state = 'wait' then update public.warmth_link_card_swaps set state = 'no', done_at = now() where id = s.id; end if;
    perform public.warmth_link__wake(array[me], 'cards'); return jsonb_build_object('state', 'no');
  elsif act = 'drop' then
    if s.state <> 'done' and s.from_id <> me then raise exception 'LINK_FORBIDDEN: 只有遞出去的人能收回'; end if;
    update public.warmth_link_card_swaps set state = 'gone' where id = s.id;
    update public.warmth_link_card_kept set given = false where (keeper = s.to_id and card = s.give) or (keeper = s.from_id and card = s.back);
    perform public.warmth_link__wake(array[s.from_id, s.to_id], 'cards'); return jsonb_build_object('state', 'gone');
  end if;
  if act = 'answer' then
    if s.to_id <> me then raise exception 'LINK_FORBIDDEN: 這要對方回'; end if;
    if s.state <> 'wait' then raise exception 'LINK_GONE: 這次交換已經結束了'; end if;
    if not public.warmth_link__is_friend(me, s.from_id) or public.warmth_link__is_blocked(me, s.from_id) then raise exception 'LINK_NOT_FRIEND: 你們現在不是好友，不能交換'; end if;
  end if;
  -- 要給出去的那一張
  select * into c from public.warmth_link_cards where id = p_card and owner = me;
  if c.id is null then raise exception 'LINK_BAD: 選一張你的名片'; end if;
  if c.see = 'private' then raise exception 'LINK_BAD: 這張設成只有自己看得到，先改「誰看得到」再給'; end if;
  if c.hidden_at is not null then raise exception 'LINK_FORBIDDEN: 這張名片被檢舉，等人看過才能再給別人'; end if;
  room := public.warmth_link__direct_room(me, case when act = 'offer' then p_user else s.from_id end);
  if act = 'offer' then
    perform public.warmth_link__hit(me, 'cardswap', 30, interval '1 day', '今天遞出太多張了，明天再遞');
    perform public.warmth_link__safe(v_note);
    update public.warmth_link_card_swaps set state = 'gone' where from_id = me and to_id = p_user and state in ('wait', 'no');
    insert into public.warmth_link_card_swaps(from_id, to_id, give, note) values (me, p_user, c.id, v_note) returning * into s;
  else
    select * into g from public.warmth_link_cards where id = s.give;
    if public.warmth_link__pc_may(g, me) is null then update public.warmth_link_card_swaps set state = 'gone' where id = s.id; return jsonb_build_object('state', 'gone'); end if;
    update public.warmth_link_card_swaps set state = 'done', back = c.id, done_at = now() where id = s.id returning * into s;
    perform public.warmth_link__pc_keep(me, g, 'swap', 'swap', null);
    perform public.warmth_link__pc_keep(s.from_id, c, 'swap', 'swap', null);
  end if;
  perform public.warmth_link__send(me, room, 'card', '', jsonb_build_object('card', jsonb_build_object('t', 'profile', 'id', c.id, 'swap', s.id)), 'swap:' || s.id || case when act = 'offer' then ':a' else ':b' end);
  perform public.warmth_link__wake(array[s.from_id, s.to_id], 'cards');
  return public.warmth_link__pc_swap_json(s, me) || jsonb_build_object('room', room);
end $$;

/* ---------- 聊天卡片 ---------- */
-- 自己的任何一張（只有自己看得到的除外）；別人的只能轉傳公開的，看不看得到仍照對方的設定
create or replace function public.warmth_link__card_profile(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.warmth_link_cards; s public.warmth_link_card_swaps;
begin
  select * into c from public.warmth_link_cards where id::text = p_card ->> 'id';
  if c.id is null or (c.owner <> p_me and public.warmth_link__pc_may(c, p_me) is null) then raise exception 'LINK_NOT_FOUND: 找不到這張名片'; end if;
  if c.owner <> p_me and c.see <> 'public' then raise exception 'LINK_FORBIDDEN: 這張名片不是公開的，只有本人能傳給別人'; end if;
  if c.see = 'private' then raise exception 'LINK_BAD: 這張設成只有自己看得到，先改「誰看得到」再傳'; end if;
  if c.hidden_at is not null then raise exception 'LINK_FORBIDDEN: 這張名片被檢舉，等人看過才能再傳'; end if;
  if p_card ? 'swap' then
    select * into s from public.warmth_link_card_swaps where id::text = p_card ->> 'swap' and ((from_id = p_me and give = c.id) or (to_id = p_me and back = c.id));
    if s.id is null then raise exception 'LINK_BAD: 這次交換已經不在了'; end if;
  end if;
  return public.warmth_link__pc_mini(c) || jsonb_build_object('rev', c.rev, 'body', '[自介卡] ' || public.warmth_link__pc_name(c))
    || case when s.id is null then '{}'::jsonb else jsonb_build_object('swap', s.id, 'note', case when s.from_id = p_me then s.note else '' end, 'back', s.to_id = p_me) end;
end $$;

/* ---------- 檢舉 ---------- */
-- 檢舉附的內容：p 是一塊一塊的清單，只留寫的字，每一塊分到一樣長。長度有上限，不這樣分的話，前面放一大段沒事的字，後台就看不到難聽的那一句
create or replace function public.warmth_link__pc_words(p jsonb, p_max integer) returns text
language sql immutable security definer set search_path = '' as $$
  select coalesce(string_agg(left(w.s, greatest(40, p_max / w.c::integer)), E'\n' order by w.n), '') from (select q.n, q.s, count(*) over () c from (
    select e.n, (select string_agg(v #>> '{}', ' ') from jsonb_path_query(e.v, 'strict $.**') v where jsonb_typeof(v) = 'string' and v #>> '{}' !~ '^[0-9a-f-]{36}$') s
      from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) with ordinality e(v, n)) q where q.s <> '') w
$$;
create or replace function public.warmth_link_card_report(p_id uuid, p_reason text, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_cards; seen jsonb; n integer;
begin
  select * into c from public.warmth_link_cards where id = p_id;
  -- 收著的、交換來的、在聊天裡看到的都能檢舉；已經看不到的卡也可以（剛被收回）
  if c.id is null then raise exception 'LINK_NOT_FOUND: 找不到這張名片'; end if;
  -- 檢舉紀錄會跟著檢舉人的資料匯出，所以 text 只放他自己看得到的欄位；現在看不到的，內容放在 desk，只有後台看得到
  if public.warmth_link__pc_may(c, me) is not null then seen := public.warmth_link__pc_show(c, c.data, me, least(1, public.warmth_link__pc_level(c, me))); end if;
  n := public.warmth_link__report(me, c.owner, 'card', c.id::text, p_reason, p_note, case when seen is not null then jsonb_build_object('title', c.title, 'purpose', c.purpose, 'alias', c.alias, 'text', left(public.warmth_link__pc_words(jsonb_path_query_array(seen, '$[*].v'), 2300), 2400))
    else jsonb_build_object('desk', jsonb_build_object('title', c.title, 'purpose', c.purpose, 'alias', c.alias, 'text', left(public.warmth_link__pc_words(jsonb_path_query_array(c.data, '$[*].v'), 2300), 2400))) end);
  if n >= 3 and c.hidden_at is null then update public.warmth_link_cards set hidden_at = now() where id = c.id; perform public.warmth_link__wake(array[c.owner], 'cards'); end if;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 最近在看、在玩、在聽 ---------- */
-- [{ c 類別, t 名稱, s 補充, at 日期, lib 從坑單帶來的 }]。只有放了「最近在看」那一欄的名片會帶出來
create or replace function public.warmth_link_card_now(p_items jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x jsonb; o jsonb := '[]'; i jsonb; r public.warmth_link_card_now;
begin
  if p_items is not null then
    x := public.warmth_link__pc_clean(p_items);
    if jsonb_typeof(x) is distinct from 'array' or jsonb_array_length(x) > 12 then raise exception 'LINK_BAD: 最近在看最多放 12 個'; end if;
    for i in select value from jsonb_array_elements(x) loop
      if coalesce(i ->> 't', '') = '' or coalesce(i ->> 'c', '') !~ '^[a-z]{2,10}$' then continue; end if;
      o := o || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('c', i ->> 'c', 't', left(i ->> 't', 60), 's', nullif(left(coalesce(i ->> 's', ''), 40), ''), 'at', substring(i ->> 'at' from '^[0-9]{4}-[0-9]{2}-[0-9]{2}'), 'lib', case when i -> 'lib' = 'true'::jsonb then true end)));
    end loop;
    perform public.warmth_link__safe(o::text);
    select * into r from public.warmth_link_card_now where owner = me;
    if r.items is distinct from o then
      perform public.warmth_link__hit(me, 'cardnow', 100, interval '1 day', '今天更新太多次了，明天再更新');
      insert into public.warmth_link_card_now(owner, items, at) values (me, o, now()) on conflict (owner) do update set items = excluded.items, at = excluded.at;
      perform public.warmth_link__wake(array[me], 'cards');
    end if;
  end if;
  select * into r from public.warmth_link_card_now where owner = me;
  return jsonb_build_object('items', coalesce(r.items, '[]'::jsonb), 'at', r.at);
end $$;

/* ---------- 100 問 ---------- */
-- p_patch：{ 題號: { a, on } 或 null（刪掉） }。只有我自己拿得到全部；別人只看得到放上名片、而且逐題選了公開的
create or replace function public.warmth_link_card_hundred(p_patch jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_card_sheets; k text; v jsonb; x jsonb; s text;
begin
  if p_patch is not null then
    if jsonb_typeof(p_patch) <> 'object' then raise exception 'LINK_BAD: 回答的格式不對'; end if;
    perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
    perform public.warmth_link__hit(me, 'hundred', 600, interval '1 day', '今天存太多次了，明天再繼續');
    insert into public.warmth_link_card_sheets(owner, kind, items) values (me, 'hundred', '{}') on conflict do nothing;
    select * into r from public.warmth_link_card_sheets where owner = me and kind = 'hundred' for update;
    x := r.items;
    for k, v in select key, value from jsonb_each(p_patch) loop
      if k !~ '^[a-z][0-9]{2,3}$' then raise exception 'LINK_BAD: 沒有這一題'; end if;
      s := btrim(regexp_replace(coalesce(v ->> 'a', ''), '[\u0001-\u0009\u000B-\u001F\u007F]+', ' ', 'g'));
      if char_length(s) > 200 then raise exception 'LINK_TOO_BIG: 一題最多 200 字'; end if;
      if s = '' then x := x - k; else perform public.warmth_link__safe(s); x := x || jsonb_build_object(k, jsonb_build_object('a', s, 'on', coalesce(v -> 'on' = 'true'::jsonb, false))); end if;
    end loop;
    if (select count(*) from jsonb_object_keys(x)) > 160 then raise exception 'LINK_TOO_BIG: 回答太多題了'; end if;
    update public.warmth_link_card_sheets set items = x, rev = rev + 1, at = now() where id = r.id;
  end if;
  select * into r from public.warmth_link_card_sheets where owner = me and kind = 'hundred';
  return jsonb_build_object('items', coalesce(r.items, '{}'::jsonb), 'at', r.at);
end $$;

/* ---------- 自介問卷 ---------- */
create or replace function public.warmth_link_card_sheets() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object(
    'mine', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'n', jsonb_array_length(s.items), 'at', s.at,
        'fills', (select count(*) from public.warmth_link_card_fills f where f.sheet = s.id and not public.warmth_link__is_blocked(me, f.who)), 'fresh', (select count(*) from public.warmth_link_card_fills f where f.sheet = s.id and not f.seen and not public.warmth_link__is_blocked(me, f.who))) order by s.at desc), '[]'::jsonb)
      from public.warmth_link_card_sheets s where s.owner = me and s.kind = 'own'),
    'filled', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'n', jsonb_array_length(s.items), 'at', f.at, 'who', public.warmth_link__pj(s.owner) || jsonb_build_object('remark', coalesce((select remark from public.warmth_link_friends where user_id = me and friend_id = s.owner), ''))) order by f.at desc), '[]'::jsonb)
      from public.warmth_link_card_fills f join public.warmth_link_card_sheets s on s.id = f.sheet where f.who = me and not public.warmth_link__is_blocked(me, s.owner)));
end $$;

create or replace function public.warmth_link_card_sheet_save(p_id uuid, p_title text, p_items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s public.warmth_link_card_sheets; i jsonb; o jsonb := '[]'; v_title text := public.warmth_link__line(p_title, 30); q text; a text; ids text[] := '{}'; n integer;
begin
  if p_id is null or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'LINK_BAD: 問卷的格式不對'; end if;
  if jsonb_array_length(p_items) not between 1 and 30 then raise exception 'LINK_BAD: 一份問卷要有 1 到 30 題'; end if;
  if v_title = '' then raise exception 'LINK_BAD: 替問卷取個名字'; end if;
  for i in select value from jsonb_array_elements(p_items) loop
    q := public.warmth_link__line(i ->> 'q', 60); a := btrim(coalesce(public.warmth_link__pc_clean(i -> 'a') #>> '{}', ''));
    if q = '' then continue; end if;
    if char_length(a) > 300 then raise exception 'LINK_TOO_BIG: 一題最多回答 300 字'; end if;
    if coalesce(i ->> 'id', '') !~ '^[a-z0-9]{2,12}$' or i ->> 'id' = any (ids) then raise exception 'LINK_BAD: 問卷的格式不對'; end if;
    ids := ids || (i ->> 'id');
    o := o || jsonb_build_array(jsonb_build_object('id', i ->> 'id', 'q', q, 'a', a, 'on', coalesce(i -> 'on' <> 'false'::jsonb, true)));
  end loop;
  if o = '[]'::jsonb then raise exception 'LINK_BAD: 至少寫一題'; end if;
  perform public.warmth_link__safe(v_title || ' ' || o::text);
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into s from public.warmth_link_card_sheets where id = p_id for update;
  if s.id is not null and (s.owner <> me or s.kind <> 'own') then raise exception 'LINK_NOT_FOUND: 找不到這份問卷'; end if;
  if s.id is null then
    select count(*) into n from public.warmth_link_card_sheets where owner = me and kind = 'own';
    if n >= 12 then raise exception 'LINK_LIMIT: 最多 12 份問卷，先刪掉一份'; end if;
  end if;
  perform public.warmth_link__hit(me, 'cardsheet', 200, interval '1 day', '今天改太多次了，明天再改');
  insert into public.warmth_link_card_sheets(id, owner, kind, title, items) values (p_id, me, 'own', v_title, o) on conflict (id) do update set title = excluded.title, items = excluded.items, rev = public.warmth_link_card_sheets.rev + 1, at = now();
  return public.warmth_link_card_sheet(p_id);
end $$;

create or replace function public.warmth_link_card_sheet_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  delete from public.warmth_link_card_sheets where id = p_id and owner = me and kind = 'own'; get diagnostics n = row_count;
  if n = 0 then delete from public.warmth_link_card_fills where sheet = p_id and who = me; get diagnostics n = row_count; end if;   -- 別人的問卷：收回我填的
  if n = 0 then raise exception 'LINK_NOT_FOUND: 找不到這份問卷'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- 能不能填：本人傳到聊天室的，或已經填過
create or replace function public.warmth_link__pc_sheet_ok(s public.warmth_link_card_sheets, p_me uuid, p_msg bigint) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_messages;
begin
  if s.id is null or s.kind <> 'own' then return false; end if;
  if s.owner = p_me then return true; end if;
  if public.warmth_link__is_blocked(p_me, s.owner) then return false; end if;
  if exists (select from public.warmth_link_card_fills where sheet = s.id and who = p_me) then return true; end if;
  if p_msg is null then return false; end if;
  begin m := public.warmth_link__visible(p_msg, p_me); exception when others then return false; end;
  return m.sender_id = s.owner and m.kind = 'card' and m.meta #>> '{card,t}' = 'asks' and m.meta #>> '{card,id}' = s.id::text;
end $$;

-- 出題的人：題目、我的回答、每個人填的。填的人：先看到題目，填完才看得到對方（有公開的）回答；別人填了什麼不會告訴你
create or replace function public.warmth_link_card_sheet(p_id uuid, p_msg bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s public.warmth_link_card_sheets; f public.warmth_link_card_fills; o jsonb;
begin
  select * into s from public.warmth_link_card_sheets where id = p_id;
  if not public.warmth_link__pc_sheet_ok(s, me, p_msg) then return jsonb_build_object('gone', true); end if;
  o := jsonb_build_object('id', s.id, 'title', s.title, 'at', s.at, 'rev', s.rev);
  if s.owner = me then
    update public.warmth_link_card_fills set seen = true where sheet = s.id and not seen;
    return o || jsonb_build_object('mine', true, 'items', s.items, 'fills', (select coalesce(jsonb_agg(jsonb_build_object('who', public.warmth_link__pj(x.who) || jsonb_build_object('remark', coalesce((select remark from public.warmth_link_friends where user_id = me and friend_id = x.who), '')), 'answers', x.answers, 'at', x.at) order by x.at desc), '[]'::jsonb)
      from public.warmth_link_card_fills x where x.sheet = s.id and not public.warmth_link__is_blocked(me, x.who)));
  end if;
  select * into f from public.warmth_link_card_fills where sheet = s.id and who = me;
  return o || jsonb_build_object('mine', false, 'owner', public.warmth_link__pj(s.owner) || jsonb_build_object('remark', coalesce((select remark from public.warmth_link_friends where user_id = me and friend_id = s.owner), '')),
    'items', (select jsonb_agg(jsonb_build_object('id', i ->> 'id', 'q', i ->> 'q') || case when f.sheet is not null and i -> 'on' = 'true'::jsonb and coalesce(i ->> 'a', '') <> '' then jsonb_build_object('a', i ->> 'a') else '{}'::jsonb end order by n) from jsonb_array_elements(s.items) with ordinality t(i, n)),
    'answers', coalesce(f.answers, '{}'::jsonb), 'filled', f.sheet is not null);
end $$;

create or replace function public.warmth_link_card_sheet_fill(p_id uuid, p_answers jsonb, p_msg bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s public.warmth_link_card_sheets; i jsonb; o jsonb := '{}'; a text; first_ boolean; m public.warmth_link_messages;
begin
  select * into s from public.warmth_link_card_sheets where id = p_id for share;
  if not public.warmth_link__pc_sheet_ok(s, me, p_msg) then raise exception 'LINK_NOT_FOUND: 這份問卷已經收回了'; end if;
  if s.owner = me then raise exception 'LINK_BAD: 這是你自己的問卷'; end if;
  if jsonb_typeof(p_answers) is distinct from 'object' then raise exception 'LINK_BAD: 回答的格式不對'; end if;
  for i in select value from jsonb_array_elements(s.items) loop
    a := btrim(coalesce(public.warmth_link__pc_clean(p_answers -> (i ->> 'id')) #>> '{}', ''));
    if char_length(a) > 300 then raise exception 'LINK_TOO_BIG: 一題最多回答 300 字'; end if;
    if a <> '' then o := o || jsonb_build_object(i ->> 'id', a); end if;
  end loop;
  if o = '{}'::jsonb then raise exception 'LINK_BAD: 至少回答一題'; end if;
  perform public.warmth_link__safe(o::text);
  perform public.warmth_link__hit(me, 'cardfill', 60, interval '1 day', '今天填太多份了，明天再填');
  first_ := not exists (select from public.warmth_link_card_fills where sheet = s.id and who = me);
  insert into public.warmth_link_card_fills(sheet, who, answers) values (s.id, me, o) on conflict (sheet, who) do update set answers = excluded.answers, seen = false, at = now();
  if first_ then
    if p_msg is not null then begin m := public.warmth_link__visible(p_msg, me); exception when others then m := null; end; end if;
    perform public.warmth_link__push(array[s.owner], 'message', public.warmth_link__name(me), '填好了你的問卷', case when m.room_id is null then '/link/social/asks=' || s.id else '/link/room/' || m.room_id end, 'asks:' || left(s.id::text, 18) || left(me::text, 8));
  end if;
  perform public.warmth_link__wake(array[s.owner], 'cards');
  return public.warmth_link_card_sheet(p_id, p_msg);
end $$;

create or replace function public.warmth_link__card_asks(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.warmth_link_card_sheets;
begin
  select * into s from public.warmth_link_card_sheets where id::text = p_card ->> 'id' and owner = p_me and kind = 'own';
  if s.id is null then raise exception 'LINK_NOT_FOUND: 找不到這份問卷'; end if;
  return jsonb_build_object('id', s.id, 'title', s.title, 'n', jsonb_array_length(s.items), 'first', s.items #>> '{0,q}', 'body', '[問卷] ' || s.title);
end $$;

/* ---------- 匯出（給個人資料匯出用） ---------- */
create or replace function public.warmth_link__export_cards(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'cards', (select coalesce(jsonb_agg(jsonb_build_object('title', c.title, 'purpose', c.purpose, 'see', c.see, 'main', c.main, 'alias', c.alias, 'data', c.data, 'look', c.look, 'made', c.made, 'at', c.at,
        'versions', (select coalesce(jsonb_agg(jsonb_build_object('n', v.n, 'label', v.label, 'title', v.title, 'data', v.data, 'at', v.at) order by v.n), '[]'::jsonb) from public.warmth_link_card_versions v where v.card = c.id)) order by c.pos, c.made), '[]'::jsonb) from public.warmth_link_cards c where c.owner = p_me),
    'kept', (select coalesce(jsonb_agg(jsonb_build_object('name', k.name, 'purpose', k.purpose, 'note', k.note, 'tags', to_jsonb(k.tags), 'via', k.via, 'at', k.at) order by k.at), '[]'::jsonb) from public.warmth_link_card_kept k where k.keeper = p_me),
    'swaps', (select coalesce(jsonb_agg(jsonb_build_object('with', public.warmth_link__known_as(p_me, case when s.from_id = p_me then s.to_id else s.from_id end), 'state', case when s.state = 'no' and s.from_id = p_me then 'wait' else s.state end, 'note', case when s.from_id = p_me then s.note else '' end, 'at', s.at) order by s.at), '[]'::jsonb) from public.warmth_link_card_swaps s where p_me in (s.from_id, s.to_id)),
    'sheets', (select coalesce(jsonb_agg(jsonb_build_object('kind', s.kind, 'title', s.title, 'items', s.items, 'at', s.at) order by s.made), '[]'::jsonb) from public.warmth_link_card_sheets s where s.owner = p_me),
    'answers', (select coalesce(jsonb_agg(jsonb_build_object('title', case when s.at <= f.at or s.owner = p_me or public.warmth_link__is_friend(p_me, s.owner) then s.title end, 'answers', f.answers, 'at', f.at) order by f.at), '[]'::jsonb) from public.warmth_link_card_fills f join public.warmth_link_card_sheets s on s.id = f.sheet where f.who = p_me),
    'now', (select jsonb_build_object('items', n.items, 'at', n.at) from public.warmth_link_card_now n where n.owner = p_me))
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_cards', 'warmth_link_card_versions', 'warmth_link_card_swaps', 'warmth_link_card_kept', 'warmth_link_card_sheets',
    'warmth_link_card_fills', 'warmth_link_card_now', 'warmth_link_card_gone'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__pc_clean', 'warmth_link__pc_fit', 'warmth_link__pc_media', 'warmth_link__pc_birth', 'warmth_link__pc_sign', 'warmth_link__pc_data', 'warmth_link__pc_look',
    'warmth_link__pc_newcode', 'warmth_link__pc_field', 'warmth_link__pc_name', 'warmth_link__pc_shut', 'warmth_link__pc_may', 'warmth_link__pc_more', 'warmth_link__pc_show',
    'warmth_link__pc_level', 'warmth_link__pc_lite', 'warmth_link__pc_json', 'warmth_link__pc_mini', 'warmth_link__pc_snap', 'warmth_link__pc_plain',
    'warmth_link__pc_kept_ok', 'warmth_link__pc_kept_json', 'warmth_link__pc_keep', 'warmth_link__pc_gone', 'warmth_link__pc_unkeep',
    'warmth_link__pc_part', 'warmth_link__pc_trim', 'warmth_link_cards', 'warmth_link__pc_version', 'warmth_link__pc_files', 'warmth_link_card_save', 'warmth_link_card_drop',
    'warmth_link_card_sort', 'warmth_link_card_code', 'warmth_link_card', 'warmth_link_card_brief', 'warmth_link_card_list', 'warmth_link_card_versions',
    'warmth_link_card_version', 'warmth_link_card_keep', 'warmth_link_card_kept', 'warmth_link_card_kept_set', 'warmth_link_card_kept_drop',
    'warmth_link__pc_swap_json', 'warmth_link_card_swaps', 'warmth_link_card_swap', 'warmth_link__card_profile', 'warmth_link__pc_words', 'warmth_link_card_report',
    'warmth_link_card_now', 'warmth_link_card_hundred', 'warmth_link_card_sheets', 'warmth_link_card_sheet_save', 'warmth_link_card_sheet_drop',
    'warmth_link__pc_sheet_ok', 'warmth_link_card_sheet', 'warmth_link_card_sheet_fill', 'warmth_link__card_asks', 'warmth_link__export_cards']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

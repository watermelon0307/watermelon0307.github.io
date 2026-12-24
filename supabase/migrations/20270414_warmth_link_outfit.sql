-- 社交裝扮：頭像框、氣泡、聊天背景、進場特效、像素形象、多套裝扮、表情包、主題工坊。
-- 需要 20270403、20270404、20270405、20270406。可以重複執行。
--
-- 一定要成立的事：
-- · 只存「圖庫編號、色碼、數字」這種固定欄位；CSS、網址、任何自由格式的東西都不收，畫面由各人的手機自己畫。
--   自己設計的頭像框也一樣：照欄位一個一個重組（__wear_design），沒列出來的一律不留。能寫字的只有框的名字（只有本人看得到）和框上那一行（帳號被暫停發言時不能寫新的）。
-- · 別人只看得到頭像框、氣泡、進場特效、像素形象與主題色，而且要是好友或同一個聊天室；互相封鎖就看不到。
--   在同一個聊天室裡封鎖的，看起來跟沒打扮的人一樣，不會少一個人（少一個人就等於告訴他被封鎖了）。
--   聊天背景是自己看的，要對方按「換上」才會變成兩個人一樣。借來的照片用在哪個聊天室，照片的主人查不到。
-- · 樣子真的有變才叫醒好友；連按、亂送編號不會一直吵到別人。
-- · 節日限定的頭像框只有那段時間能領，由伺服器的日期決定；領了就一直是他的。沒領的不能戴、也不能放進發布的主題。
-- · 表情包預設只有自己用；作者打開「允許收藏」別人才收得走。關掉之後才放進去的，以前收過的人也看不到。發布的主題不帶照片。
begin;
set local lock_timeout = '5s';

create table if not exists public.warmth_link_wear (
  user_id uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  data jsonb not null default '{}' check (octet_length(data::text) <= 14000),
  auto jsonb not null default '{}' check (octet_length(auto::text) <= 600),
  tz text not null default 'Asia/Taipei' check (char_length(tz) <= 64),
  birth text check (birth is null or birth ~ '^[0-9]{2}-[0-9]{2}$'),
  birth_at timestamptz,
  at timestamptz not null default now()
);
create table if not exists public.warmth_link_wear_sets (
  id uuid primary key,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 20),
  data jsonb not null default '{}' check (octet_length(data::text) <= 14000),
  made timestamptz not null default now(),
  at timestamptz not null default now()
);
create index if not exists warmth_link_wear_sets_user on public.warmth_link_wear_sets (user_id, made);
create table if not exists public.warmth_link_wear_rooms (
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  bg jsonb check (bg is null or octet_length(bg::text) <= 600),
  wear_set uuid references public.warmth_link_wear_sets(id) on delete set null,
  at timestamptz not null default now(),
  primary key (user_id, room_id)
);
create table if not exists public.warmth_link_wear_gifts (
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  fest text not null check (fest ~ '^[a-z]{3,16}$'),
  at timestamptz not null default now(),
  primary key (user_id, fest)
);
-- 邀請用同一張聊天背景
create table if not exists public.warmth_link_backdrops (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  bg jsonb not null,
  said jsonb not null default '{}',          -- { 成員: 'yes'｜'no' }
  at timestamptz not null default now()
);
create index if not exists warmth_link_backdrops_room on public.warmth_link_backdrops (room_id, at desc);

/* ---------- 欄位檢查 ---------- */
create or replace function public.warmth_link__hexc(p text) returns text
language sql immutable security definer set search_path = '' as $$ select case when p ~ '^#[0-9a-fA-F]{6}$' then upper(p) end $$;

-- 節日：什麼時候可以領。農曆的兩個（春節、七夕）照年份列出來；回傳這一輪的 {from, to}，不在期間內回 null
create or replace function public.warmth_link__fest(p_id text, p_day date, p_birth text default null) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
declare y integer := extract(year from p_day)::integer; a date; b date; k integer;
  spring constant date[] := array['2027-02-06','2028-01-26','2029-02-13','2030-02-03','2031-01-23','2032-02-11','2033-01-31','2034-02-19','2035-02-08','2036-01-28','2037-02-15','2038-02-04']::date[];
  seven constant date[] := array['2027-08-08','2028-08-26','2029-08-16','2030-08-05','2031-08-24','2032-08-12','2033-08-01','2034-08-20','2035-08-10','2036-08-28','2037-08-17','2038-08-07']::date[];
begin
  for k in -1..1 loop
    a := null; b := null;
    case p_id
      when 'newyear' then a := make_date(y + k, 12, 29); b := make_date(y + k + 1, 1, 5);
      when 'spring' then select d - 7, d + 15 into a, b from unnest(spring) d where extract(year from d) = y + k;
      when 'valentine' then a := make_date(y + k, 2, 10); b := make_date(y + k, 2, 16);
      when 'sakura' then a := make_date(y + k, 3, 15); b := make_date(y + k, 4, 20);
      when 'qixi' then select d - 4, d + 2 into a, b from unnest(seven) d where extract(year from d) = y + k;
      when 'halloween' then a := make_date(y + k, 10, 24); b := make_date(y + k, 11, 2);
      when 'xmas' then a := make_date(y + k, 12, 15); b := make_date(y + k, 12, 28);
      when 'birthday' then
        if p_birth ~ '^[0-9]{2}-[0-9]{2}$' then
          -- 2 月 29 日出生：平年算 3 月 1 日
          begin a := make_date(y + k, left(p_birth, 2)::integer, right(p_birth, 2)::integer); exception when others then a := make_date(y + k, 3, 1); end;
          b := a + 4; a := a - 3;
        end if;
      else return null;
    end case;
    if a is not null and p_day between a and b then return jsonb_build_object('from', a, 'to', b); end if;
  end loop;
  return null;
end $$;
create or replace function public.warmth_link__fests() returns text[]
language sql immutable security definer set search_path = '' as $$ select array['newyear','spring','valentine','sakura','qixi','halloween','xmas','birthday'] $$;
create or replace function public.warmth_link__wear_day(p_tz text) returns date
language plpgsql stable security definer set search_path = '' as $$
begin return (now() at time zone p_tz)::date; exception when others then return (now() at time zone 'Asia/Taipei')::date; end $$;

-- 設計檔的一層：只留 p_keys 列出來的欄位，值只能是數字、開關、色碼或短代號
create or replace function public.warmth_link__wear_bits(p jsonb, p_keys text[]) returns jsonb
language sql immutable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, p -> k), '{}'::jsonb) from unnest(p_keys) k
   where case jsonb_typeof(p -> k) when 'number' then case when length(p ->> k) <= 40 then abs((p ->> k)::numeric) <= 100000 end
     when 'string' then p ->> k ~ '^(#[0-9A-Fa-f]{6}|[A-Za-z0-9_+:-]{0,24})$' else jsonb_typeof(p -> k) = 'boolean' end
$$;
-- 一排裡的前幾個物件
create or replace function public.warmth_link__wear_rows(p jsonb, p_max integer) returns table(x jsonb, i bigint)
language sql immutable security definer set search_path = '' as $$
  select z.v, z.o from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality z(v, o) where jsonb_typeof(z.v) = 'object' order by z.o limit p_max
$$;
-- 自己設計的頭像框，欄位跟 os/frame-core.js 的 normalize 一樣。那邊多了欄位，這裡也要加，不然別人看到的框會少東西
create or replace function public.warmth_link__wear_design(c jsonb) returns jsonb
language sql immutable security definer set search_path = '' as $$
  select jsonb_strip_nulls(public.warmth_link__wear_bits(c, array['v','series']) || jsonb_build_object(
    'name', case when jsonb_typeof(c -> 'name') = 'string' then public.warmth_link__line(c ->> 'name', 40) end,
    'shape', public.warmth_link__wear_bits(c -> 'shape', array['id','R','w','round','seed']) || jsonb_build_object(
      'path', case when c #>> '{shape,path}' ~ '^[MmLlHhVvCcSsQqTtAaZz0-9eE ,.+-]*$' and length(c #>> '{shape,path}') <= 4000 then c #>> '{shape,path}' end,
      'pts', case when jsonb_typeof(c #> '{shape,pts}') = 'array' then (select coalesce(jsonb_agg(v order by o), '[]'::jsonb) from (select v, o from jsonb_array_elements(c #> '{shape,pts}') with ordinality z(v, o)
        where case when jsonb_typeof(v) = 'number' and length(v #>> '{}') <= 40 then abs((v #>> '{}')::numeric) <= 100000 end order by o limit 1600) p) end),
    'pal', public.warmth_link__wear_bits(c -> 'pal', array['a','b','c','grad','ang']),
    'mat', public.warmth_link__wear_bits(c -> 'mat', array['id','rough','op','refl','refr','glow','tex','thick']),
    'pat', public.warmth_link__wear_bits(c -> 'pat', array['id','col','scale','op']),
    'orn', (select coalesce(jsonb_agg(public.warmth_link__wear_bits(x, array['id','col','col2','n','size','side','arc','mat']) order by i), '[]'::jsonb) from public.warmth_link__wear_rows(c -> 'orn', 4)),
    'glow', public.warmth_link__wear_bits(c -> 'glow', array['col','str','size']),
    'hl', public.warmth_link__wear_bits(c -> 'hl', array['str','ang']),
    'decos', (select coalesce(jsonb_agg(public.warmth_link__wear_bits(x, array['id','m','layer','x','y','s','r','flip','op','mask','mat','hide','lock']) || jsonb_build_object('asset', x -> 'asset',
        'col', case when jsonb_typeof(x -> 'col') = 'object' then public.warmth_link__wear_bits(x -> 'col', array['a','b','c']) end,
        'mo', case when jsonb_typeof(x -> 'mo') = 'object' then public.warmth_link__wear_bits(x -> 'mo', array['id','amp','spd','delay','dur']) end,
        'kf', case when jsonb_typeof(x -> 'kf') = 'array' then (select coalesce(jsonb_agg(public.warmth_link__wear_bits(k.x, array['t','x','y','r','s','o']) order by k.i), '[]'::jsonb) from public.warmth_link__wear_rows(d.x -> 'kf', 12) k) end) order by i), '[]'::jsonb)
      from public.warmth_link__wear_rows(c -> 'decos', 24) d where x ->> 'asset' is null or x ->> 'asset' ~ '^pk:[a-z0-9_-]{1,30}$'),   -- 上傳的素材只在本人手機裡，拿掉
    'fx', (select coalesce(jsonb_agg(public.warmth_link__wear_bits(x, array['id','spd','n','amp','dir','delay','dur','loop','when','col']) order by i), '[]'::jsonb) from public.warmth_link__wear_rows(c -> 'fx', 3)),
    'text', public.warmth_link__wear_bits(c -> 'text', array['on','font','size','col','pos','sp']) || jsonb_build_object('v', case when jsonb_typeof(c #> '{text,v}') = 'string' then public.warmth_link__line(c #>> '{text,v}', 40) end),
    'anim', public.warmth_link__wear_bits(c -> 'anim', array['L','still']),
    'av', public.warmth_link__wear_bits(c -> 'av', array['z','x','y']),
    'layers', public.warmth_link__wear_bits(c -> 'layers', array['glow','back','avatar','frame','orn','hl','front','fx','text'])))
$$;
-- 帳號被暫停發言：別人看得到的新字、新圖都算說話，先不收
create or replace function public.warmth_link__not_muted(p_me uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare t timestamptz;
begin
  if p_me is null or to_regprocedure('public.warmth_link__held(uuid,text)') is null then return; end if;
  t := public.warmth_link__held(p_me, 'mute');
  if t is not null then raise exception 'LINK_HELD: 暫停發言中%', public.warmth_link__until(t); end if;
end $$;
-- 框上的字大家都看得到，也是說話；別人現在就看得到的那幾句（平常穿的、綁在聊天室的、白天晚上自動換的）可以繼續戴，只換顏色也可以。
-- 存著沒戴出來的不算：不然先存好十二套，被暫停之後再一套一套換上來講
create or replace function public.warmth_link__wear_say(p_me uuid, p_text text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(p_text, '') = '' or exists (select from public.warmth_link_wear where user_id = p_me and data #>> '{frame,cfg,text,v}' = p_text)
    or exists (select from public.warmth_link_wear_sets s where s.user_id = p_me and s.data #>> '{frame,cfg,text,v}' = p_text and (exists (select from public.warmth_link_wear_rooms r where r.user_id = p_me and r.wear_set = s.id)
      or exists (select from public.warmth_link_wear w where w.user_id = p_me and w.auto ->> 'on' = 'true' and s.id::text in (w.auto ->> 'day', w.auto ->> 'night')))) then return; end if;
  perform public.warmth_link__not_muted(p_me);
end $$;
-- 頭像框：{src 圖庫編號} 或 {fest 節日} 或 {cfg 自己設計的}
create or replace function public.warmth_link__wear_frame(p_me uuid, v jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c jsonb;
begin
  if jsonb_typeof(v) is distinct from 'object' then return null; end if;
  if v ->> 'src' ~ '^[a-z]{2,12}-[A-Za-z0-9-]{1,24}$' then return jsonb_build_object('src', v ->> 'src'); end if;
  if v ->> 'fest' = any (public.warmth_link__fests()) then
    if p_me is not null and not exists (select from public.warmth_link_wear_gifts g where g.user_id = p_me and g.fest = v ->> 'fest') then raise exception 'LINK_FORBIDDEN: 這款頭像框還沒有領取'; end if;
    return jsonb_build_object('fest', v ->> 'fest');
  end if;
  c := v -> 'cfg';
  if jsonb_typeof(c) is distinct from 'object' then return null; end if;
  if octet_length(c::text) <= 200000 then c := public.warmth_link__wear_design(c); end if;
  if octet_length(c::text) > 9000 then raise exception 'LINK_TOO_BIG: 這個頭像框太複雜，減少一些裝飾再戴'; end if;
  if c::text ~* '(https?:|data:|url\s*\(|javascript:|[<>])' then raise exception 'LINK_BAD: 這個頭像框裡有不能用的內容'; end if;
  perform public.warmth_link__safe(concat_ws(' ', c ->> 'name', c #>> '{text,v}')); perform public.warmth_link__wear_say(p_me, c #>> '{text,v}');
  return jsonb_build_object('cfg', c);
end $$;

-- 氣泡：跟 look-kit.js 的 bubbleSch 同一組欄位，多一個進場小動畫 pop
create or replace function public.warmth_link__wear_bub(v jsonb) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
declare o jsonb; k text;
begin
  if jsonb_typeof(v) is distinct from 'object' then return null; end if;
  o := jsonb_strip_nulls(jsonb_build_object('r', public.warmth_link__int(v, 'r', 2, 28), 'pad', public.warmth_link__int(v, 'pad', 6, 16), 'shadow', public.warmth_link__int(v, 'shadow', 0, 100),
    'tail', case when v ->> 'tail' in ('none','dot','sharp','corner') then v ->> 'tail' end, 'fill', case when v ->> 'fill' in ('solid','grad','glass','line') then v ->> 'fill' end,
    'shape', case when v ->> 'shape' ~ '^[a-z]{2,12}$' then v ->> 'shape' end, 'pop', case when v ->> 'pop' in ('rise','pop','fade','swing') then v ->> 'pop' end,
    'bd', case when v -> 'bd' = 'true'::jsonb then true end, 'dash', case when v -> 'dash' = 'true'::jsonb then true end));
  foreach k in array array['th','thInk','mi','mi2','miInk'] loop
    if public.warmth_link__hexc(v ->> k) is not null then o := o || jsonb_build_object(k, public.warmth_link__hexc(v ->> k)); end if;
  end loop;
  return case when o ? 'mi' then o end;
end $$;

-- 聊天背景：{k:'color',c:[色,色]}｜{k:'wall',id}｜{k:'img',id,dim}
create or replace function public.warmth_link__wear_bg(v jsonb) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
declare a text; b text;
begin
  if jsonb_typeof(v) is distinct from 'object' then return null; end if;
  if v ->> 'k' = 'color' then
    a := public.warmth_link__hexc(v #>> '{c,0}'); b := coalesce(public.warmth_link__hexc(v #>> '{c,1}'), a);
    return case when a is not null then jsonb_build_object('k', 'color', 'c', jsonb_build_array(a, b)) end;
  elsif v ->> 'k' = 'wall' and v ->> 'id' ~ '^[a-z0-9-]{2,24}$' then return jsonb_build_object('k', 'wall', 'id', v ->> 'id');
  elsif v ->> 'k' = 'img' and v ->> 'id' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    return jsonb_build_object('k', 'img', 'id', v ->> 'id', 'dim', coalesce(public.warmth_link__int(v, 'dim', 0, 70), 20)) || case when v ->> 'tone' in ('dark','light') then jsonb_build_object('tone', v ->> 'tone') else '{}'::jsonb end;
  end if;
  return null;
end $$;

-- 像素形象：代號與色票編號（os/profile/pixel.mjs）
create or replace function public.warmth_link__wear_pix(v jsonb) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
declare o jsonb := '{}'; k text;
begin
  if jsonb_typeof(v) is distinct from 'object' then return null; end if;
  foreach k in array array['hair','eye','face','top','low','pose'] loop if v ->> k ~ '^[a-z]{2,12}$' then o := o || jsonb_build_object(k, v ->> k); end if; end loop;
  foreach k in array array['hc','skin','ec','tc','lc'] loop if public.warmth_link__int(v, k, 0, 40) is not null then o := o || jsonb_build_object(k, public.warmth_link__int(v, k, 0, 40)); end if; end loop;
  if jsonb_typeof(v -> 'acc') = 'array' then o := o || jsonb_build_object('acc', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select x from jsonb_array_elements_text(v -> 'acc') x where x ~ '^[a-z]{2,12}$' limit 3) z)); end if;
  return case when o ? 'hair' then o end;
end $$;

-- 一整套。p_me 給 null＝不檢查節日框有沒有領（發布主題時另外處理）
create or replace function public.warmth_link__wear_clean(p_me uuid, v jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('frame', public.warmth_link__wear_frame(p_me, v -> 'frame'), 'bub', public.warmth_link__wear_bub(v -> 'bub'), 'bg', public.warmth_link__wear_bg(v -> 'bg'),
    'enter', case when v ->> 'enter' ~ '^[a-z]{2,12}$' then v ->> 'enter' end, 'pix', public.warmth_link__wear_pix(v -> 'pix'), 'acc', public.warmth_link__hexc(v ->> 'acc')))
$$;
-- 借來的照片用在哪裡，照片的主人不能知道（他的檔案清單看得到 ref）：記一個只有本人算得出來的代號
create or replace function public.warmth_link__lent(p_me uuid, p_ref text) returns text
language sql stable security definer set search_path = '' as $$ select 'lent:' || md5(p_ref || ':' || (select user_id from public.warmth_link_profiles where id = p_me)) $$;
-- 照片背景：編號要是自己的，或是別人邀我用、我答應過的那一張。p_soft＝不是這次選的（改名字、從自動換的那一套接過來）：照片不在了就回 false，不擋住別的
drop function if exists public.warmth_link__wear_photo(uuid, text, jsonb);
create or replace function public.warmth_link__wear_photo(p_me uuid, p_ref text, v jsonb, p_soft boolean default false) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare m uuid := case when v ->> 'k' = 'img' then (v ->> 'id')::uuid end; away text := public.warmth_link__lent(p_me, p_ref);
begin
  delete from public.warmth_link_media_uses where ref in (p_ref, away) and media is distinct from m;
  if m is null or cardinality(public.warmth_link__media_use(p_me, p_ref, array[m])) = 1 then return true; end if;
  if exists (select from public.warmth_link_backdrops b where b.bg ->> 'id' = m::text and b.said ->> p_me::text = 'yes') and exists (select from public.warmth_link_media where id = m) then
    insert into public.warmth_link_media_uses(media, ref) values (m, away) on conflict do nothing; return true;
  end if;
  if p_soft then return false; end if;
  raise exception 'LINK_NOT_FOUND: 這張照片已經不在了，重新選一張';
end $$;

/* ---------- 現在穿的 ---------- */
-- 這個人現在看起來的樣子：這個聊天室綁了哪一套 → 白天晚上自動換 → 平常穿的
create or replace function public.warmth_link__worn_by(p uuid, p_room uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare w public.warmth_link_wear; s uuid; o jsonb; hm text; day boolean;
begin
  if p_room is not null then
    select x.data || jsonb_build_object('set', x.id) into o from public.warmth_link_wear_rooms r join public.warmth_link_wear_sets x on x.id = r.wear_set where r.user_id = p and r.room_id = p_room;
    if o is not null then return o; end if;
  end if;
  select * into w from public.warmth_link_wear where user_id = p;
  if w.user_id is null then return '{}'; end if;
  if w.auto ->> 'on' = 'true' then
    begin hm := to_char(now() at time zone w.tz, 'HH24:MI'); exception when others then hm := to_char(now() at time zone 'Asia/Taipei', 'HH24:MI'); end;
    day := case when w.auto ->> 'from' <= w.auto ->> 'to' then hm >= w.auto ->> 'from' and hm < w.auto ->> 'to' else hm >= w.auto ->> 'from' or hm < w.auto ->> 'to' end;
    s := (w.auto ->> case when day then 'day' else 'night' end)::uuid;
    select x.data || jsonb_build_object('set', x.id) into o from public.warmth_link_wear_sets x where x.id = s and x.user_id = p;
    if o is not null then return o; end if;
  end if;
  return w.data;
end $$;
-- p_was＝改之前好友看到的樣子（worn_by）：一樣就只叫自己的其他裝置
drop function if exists public.warmth_link__wear_tell(uuid);
create or replace function public.warmth_link__wear_tell(p_me uuid, p_was jsonb) returns void
language sql volatile security definer set search_path = '' as $$
  select public.warmth_link__wake(array(select friend_id from public.warmth_link_friends where user_id = p_me and p_was - 'bg' - 'set' is distinct from public.warmth_link__worn_by(p_me) - 'bg' - 'set' union select p_me), 'look')
$$;

-- 裝扮頁要的全部
create or replace function public.warmth_link_outfit() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w public.warmth_link_wear; d date;
begin
  select * into w from public.warmth_link_wear where user_id = me; d := public.warmth_link__wear_day(coalesce(w.tz, 'Asia/Taipei'));
  return jsonb_build_object('wear', coalesce(w.data, '{}'), 'now', public.warmth_link__worn_by(me), 'auto', coalesce(w.auto, '{}'), 'birth', w.birth,
    'birth_wait', case when w.birth_at > now() - interval '300 days' then (w.birth_at + interval '300 days')::date end,
    'sets', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'data', s.data, 'rooms', (select coalesce(jsonb_agg(r.room_id), '[]'::jsonb) from public.warmth_link_wear_rooms r where r.wear_set = s.id)) order by s.made), '[]'::jsonb) from public.warmth_link_wear_sets s where s.user_id = me),
    'gifts', (select coalesce(jsonb_agg(g.fest order by g.at), '[]'::jsonb) from public.warmth_link_wear_gifts g where g.user_id = me),
    'open', (select coalesce(jsonb_object_agg(f, public.warmth_link__fest(f, d, w.birth) ->> 'to'), '{}'::jsonb) from unnest(public.warmth_link__fests()) f where public.warmth_link__fest(f, d, w.birth) is not null));
end $$;

-- 穿上：p_patch 只放要改的；null＝脫掉那一項。穿了之後「白天晚上自動換」會關掉，不然馬上又被換走
create or replace function public.warmth_link_wear(p_patch jsonb, p_tz text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v jsonb; k text; was public.warmth_link_wear; seen jsonb;
begin
  if jsonb_typeof(p_patch) is distinct from 'object' then raise exception 'LINK_BAD: 裝扮的格式不對'; end if;
  perform public.warmth_link__hit(me, 'wear', 60, interval '1 hour', '換得太快了，等一下再換');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1)); seen := public.warmth_link__worn_by(me);
  insert into public.warmth_link_wear(user_id) values (me) on conflict do nothing;
  select * into was from public.warmth_link_wear where user_id = me;
  v := was.data; if was.auto ->> 'on' = 'true' then v := public.warmth_link__worn_by(me); end if;
  v := v - 'set'; foreach k in array array['frame','bub','bg','enter','pix','acc'] loop if p_patch ? k then v := v - k; end if; end loop;
  v := v || public.warmth_link__wear_clean(me, jsonb_strip_nulls(p_patch));
  if p_patch ->> 'set' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' and exists (select from public.warmth_link_wear_sets where id = (p_patch ->> 'set')::uuid and user_id = me) then v := v || jsonb_build_object('set', p_patch ->> 'set'); end if;
  if p_patch ? 'bg' then perform public.warmth_link__wear_photo(me, 'wear:' || me, v -> 'bg');
  elsif was.auto ->> 'on' = 'true' and not public.warmth_link__wear_photo(me, 'wear:' || me, v -> 'bg', true) then v := v - 'bg'; end if;
  update public.warmth_link_wear set data = v, auto = case when auto ->> 'on' = 'true' then auto || '{"on":false}' else auto end, at = now(),
    tz = case when p_tz is not null and exists (select from pg_catalog.pg_timezone_names where name = p_tz) then p_tz else tz end where user_id = me;
  perform public.warmth_link__wear_tell(me, seen);
  return public.warmth_link_outfit();
end $$;

-- 別人（與我）現在的樣子：好友、同一個聊天室的人，還有剛找到、還沒加的人（名片上要看得到頭像框與名片色）。看不到的人不會出現在結果裡，不說為什麼；同一個聊天室裡封鎖的給空的，跟沒打扮的人一樣
create or replace function public.warmth_link_worn(p_ids uuid[], p_room uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_wear_rooms; o jsonb; b jsonb;
begin
  if p_room is not null then perform public.warmth_link__member(p_room, me); end if;
  select coalesce(jsonb_object_agg(z.id, z.v), '{}'::jsonb) into o from (
    select i.id, case when i.id = me then public.warmth_link__worn_by(me, p_room) - 'bg' - 'set' when public.warmth_link__is_blocked(me, i.id) then '{}'::jsonb else (public.warmth_link__worn_by(i.id, p_room) - 'bg' - 'set') #- '{frame,cfg,name}' end as v
      from (select distinct x as id from unnest(p_ids[1:200]) x where x is not null) i
     where i.id = me or public.warmth_link__is_friend(me, i.id) or exists (select from public.warmth_link_members a join public.warmth_link_members b using (room_id) where a.user_id = me and b.user_id = i.id)
        or (public.warmth_link__met(me, i.id) and not public.warmth_link__is_blocked(me, i.id))) z;
  if p_room is not null then
    select * into r from public.warmth_link_wear_rooms where user_id = me and room_id = p_room;
    b := coalesce(r.bg, public.warmth_link__worn_by(me, p_room) -> 'bg');
  end if;
  return jsonb_build_object('people', o) || case when p_room is null then '{}'::jsonb else jsonb_build_object('room', jsonb_build_object('bg', b, 'own', r.bg is not null, 'set', r.wear_set)) end;
end $$;

-- 他的頭像框上自己打的字，p_me 看得到的那幾種（跟 worn 同一套規則：好友、同一個聊天室、找到過的人，沒有封鎖）。檢舉帳號時當證據
create or replace function public.warmth_link__worn_text(p_me uuid, p_who uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(string_agg(distinct z.t, '、'), '') from (
      select public.warmth_link__worn_by(p_who) #>> '{frame,cfg,text,v}' t where public.warmth_link__met(p_me, p_who)
      union select public.warmth_link__worn_by(p_who, w.room_id) #>> '{frame,cfg,text,v}' from public.warmth_link_wear_rooms w join public.warmth_link_members a on a.room_id = w.room_id and a.user_id = p_me join public.warmth_link_members b on b.room_id = w.room_id and b.user_id = p_who
       where w.user_id = p_who and w.wear_set is not null) z
   where coalesce(z.t, '') <> '' and not public.warmth_link__is_blocked(p_me, p_who)
$$;

-- 換這個聊天室的背景，不叫醒人（呼叫的那一支最後一次叫完：分兩次的話，兩個人互相答應對方會卡死）
create or replace function public.warmth_link__wear_room_bg(p_me uuid, p_room uuid, p_bg jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v jsonb := public.warmth_link__wear_bg(p_bg);
begin
  if p_bg is not null and jsonb_typeof(p_bg) <> 'null' and v is null then raise exception 'LINK_BAD: 這個背景不能用'; end if;
  perform public.warmth_link__wear_photo(p_me, 'roombg:' || p_room || ':' || left(p_me::text, 30), v);
  insert into public.warmth_link_wear_rooms(user_id, room_id, bg) values (p_me, p_room, v) on conflict (user_id, room_id) do update set bg = excluded.bg, at = now();
  delete from public.warmth_link_wear_rooms where user_id = p_me and room_id = p_room and bg is null and wear_set is null;
end $$;
-- 這個聊天室的背景（p_bg）與綁哪一套（p_set）。p_what：'bg' 或 'set'；給 null＝拿掉
create or replace function public.warmth_link_wear_room(p_room uuid, p_what text, p_bg jsonb default null, p_set uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__member(p_room, me);
  perform public.warmth_link__hit(me, 'wear', 60, interval '1 hour', '換得太快了，等一下再換');
  if p_what = 'bg' then
    perform public.warmth_link__wear_room_bg(me, p_room, p_bg);
    perform public.warmth_link__wake(array[me], 'look');
  elsif p_what = 'set' then
    if p_set is not null and not exists (select from public.warmth_link_wear_sets where id = p_set and user_id = me) then raise exception 'LINK_NOT_FOUND: 這套裝扮已經刪掉了'; end if;
    perform public.warmth_link__wear_say(me, (select data #>> '{frame,cfg,text,v}' from public.warmth_link_wear_sets where id = p_set));
    insert into public.warmth_link_wear_rooms(user_id, room_id, wear_set) values (me, p_room, p_set) on conflict (user_id, room_id) do update set wear_set = excluded.wear_set, at = now();
    delete from public.warmth_link_wear_rooms where user_id = me and room_id = p_room and bg is null and wear_set is null;
    perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p_room), 'look');
  else raise exception 'LINK_BAD: 沒有這種設定'; end if;
  return public.warmth_link_worn(array[me], p_room);
end $$;

/* ---------- 邀請用同一張背景：聊天室裡的一張卡片 ---------- */
create or replace function public.warmth_link__card_backdrop(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v jsonb := public.warmth_link_worn(array[p_me], p_room) #> '{room,bg}'; b public.warmth_link_backdrops;
begin
  if v is null or jsonb_typeof(v) = 'null' then raise exception 'LINK_BAD: 先替這個聊天室選一張背景'; end if;
  if v ->> 'k' = 'img' and not exists (select from public.warmth_link_media where id = (v ->> 'id')::uuid and owner = p_me) then raise exception 'LINK_FORBIDDEN: 這張照片不是你放的，不能再邀請別人用'; end if;
  perform public.warmth_link__hit(p_me, 'backdrop', 20, interval '1 day', '今天邀請太多次了，明天再試');
  insert into public.warmth_link_backdrops(room_id, owner, bg) values (p_room, p_me, v) returning * into b;
  if v ->> 'k' = 'img' then insert into public.warmth_link_media_uses(media, ref) values ((v ->> 'id')::uuid, 'backdrop:' || b.id) on conflict do nothing; end if;
  return jsonb_build_object('id', b.id, 'bg', v, 'body', '[聊天背景] 想和你用同一張');
end $$;
-- p_yes 不給＝只問現在怎麼樣
create or replace function public.warmth_link_backdrop(p_id uuid, p_yes boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_link_backdrops; w text := case when p_yes then 'yes' else 'no' end; fresh boolean;
begin
  if p_yes is not null then perform public.warmth_link__hit(me, 'wear', 60, interval '1 hour', '換得太快了，等一下再換'); end if;
  select * into b from public.warmth_link_backdrops where id = p_id for update;
  if b.id is null or not exists (select from public.warmth_link_members where room_id = b.room_id and user_id = me) or public.warmth_link__is_blocked(me, b.owner)
    -- 要是他自己送的、還在的那張邀請：別種卡片的編號是送的人自己填的，填成一樣的不算
    or not exists (select from public.warmth_link_messages m where m.room_id = b.room_id and m.kind = 'card' and m.sender_id = b.owner and m.meta #>> '{card,t}' = 'backdrop' and m.meta #>> '{card,id}' = b.id::text and m.recalled_at is null) then
    raise exception 'LINK_NOT_FOUND: 這個邀請已經收回了'; end if;
  if p_yes is not null then
    if b.owner = me then raise exception 'LINK_BAD: 這是你送出的邀請'; end if;
    fresh := b.said ->> me::text is distinct from w;
    if fresh then update public.warmth_link_backdrops set said = said || jsonb_build_object(me::text, w) where id = b.id returning * into b; end if;
    if p_yes then perform public.warmth_link__wear_room_bg(me, b.room_id, b.bg); end if;
    perform public.warmth_link__wake(array[me] || case when fresh then array[b.owner] else '{}'::uuid[] end, 'look');   -- 同一個回答再按一次，不用再通知
  end if;
  return jsonb_build_object('mine', b.owner = me, 'said', b.said ->> me::text, 'yes', (select count(*) from jsonb_each_text(b.said) where value = 'yes'), 'no', (select count(*) from jsonb_each_text(b.said) where value = 'no'));
end $$;

/* ---------- 節日限定 ---------- */
create or replace function public.warmth_link_fest_claim(p_fest text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w public.warmth_link_wear;
begin
  select * into w from public.warmth_link_wear where user_id = me;
  if not coalesce(p_fest, '') = any (public.warmth_link__fests()) then raise exception 'LINK_NOT_FOUND: 沒有這款頭像框'; end if;
  if public.warmth_link__fest(p_fest, public.warmth_link__wear_day(coalesce(w.tz, 'Asia/Taipei')), w.birth) is null then raise exception 'LINK_GONE: 現在不是領取的時間'; end if;
  insert into public.warmth_link_wear_gifts(user_id, fest) values (me, p_fest) on conflict do nothing;
  return public.warmth_link_outfit();
end $$;
-- 生日只用來領生日款，不會給任何人看；300 天才能改一次
create or replace function public.warmth_link_wear_birth(p_day text, p_tz text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w public.warmth_link_wear;
begin
  begin if p_day !~ '^[0-9]{2}-[0-9]{2}$' then raise exception 'x'; end if; perform make_date(2000, left(p_day, 2)::integer, right(p_day, 2)::integer); exception when others then raise exception 'LINK_BAD: 這個日期不對'; end;
  insert into public.warmth_link_wear(user_id) values (me) on conflict do nothing;
  select * into w from public.warmth_link_wear where user_id = me for update;
  if w.birth = p_day then return public.warmth_link_outfit(); end if;
  if w.birth_at > now() - interval '300 days' then raise exception 'LINK_LIMIT: 生日 300 天內只能改一次'; end if;
  update public.warmth_link_wear set birth = p_day, birth_at = now(), tz = case when p_tz is not null and exists (select from pg_catalog.pg_timezone_names where name = p_tz) then p_tz else tz end where user_id = me;
  return public.warmth_link_outfit();
end $$;

/* ---------- 多套裝扮 ---------- */
create or replace function public.warmth_link_wear_set(p_id uuid, p_name text, p_data jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s public.warmth_link_wear_sets; v jsonb; nm text := public.warmth_link__line(p_name, 20); seen jsonb;
begin
  if p_id is null then raise exception 'LINK_BAD: 裝扮的格式不對'; end if;
  perform public.warmth_link__hit(me, 'wearset', 120, interval '1 hour', '存得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1)); seen := public.warmth_link__worn_by(me);
  select * into s from public.warmth_link_wear_sets where id = p_id;
  if s.id is not null and s.user_id <> me then raise exception 'LINK_NOT_FOUND: 這套裝扮已經刪掉了'; end if;
  if s.id is null and p_data is null then raise exception 'LINK_NOT_FOUND: 這套裝扮已經刪掉了'; end if;
  if s.id is null and (select count(*) from public.warmth_link_wear_sets where user_id = me) >= 12 then raise exception 'LINK_LIMIT: 最多 12 套，先刪掉一套'; end if;
  v := case when p_data is null then s.data else public.warmth_link__wear_clean(me, p_data) end;
  if not public.warmth_link__wear_photo(me, 'wearset:' || p_id, v -> 'bg', p_data is null) then v := v - 'bg'; end if;
  insert into public.warmth_link_wear_sets(id, user_id, name, data) values (p_id, me, coalesce(nullif(nm, ''), '未命名'), v)
    on conflict (id) do update set name = coalesce(nullif(nm, ''), public.warmth_link_wear_sets.name), data = excluded.data, at = now();
  -- 綁在聊天室的那一套，平常的樣子看不出有沒有變：當成有變
  perform public.warmth_link__wear_tell(me, case when s.data is distinct from v and exists (select from public.warmth_link_wear_rooms where user_id = me and wear_set = p_id) then null else seen end);
  return public.warmth_link_outfit();
end $$;
create or replace function public.warmth_link_wear_set_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); seen jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if not exists (select from public.warmth_link_wear_rooms where user_id = me and wear_set = p_id) then seen := public.warmth_link__worn_by(me); end if;
  delete from public.warmth_link_wear_sets where id = p_id and user_id = me;
  if not found then return public.warmth_link_outfit(); end if;
  delete from public.warmth_link_media_uses where ref in ('wearset:' || p_id, public.warmth_link__lent(me, 'wearset:' || p_id));
  update public.warmth_link_wear set auto = auto || '{"on":false}' where user_id = me and (auto ->> 'day' = p_id::text or auto ->> 'night' = p_id::text);
  delete from public.warmth_link_wear_rooms where user_id = me and bg is null and wear_set is null;
  perform public.warmth_link__wear_tell(me, seen);
  return public.warmth_link_outfit();
end $$;
-- 白天、晚上自動換：{ on, day, night, from, to }。伺服器照本人的時區算，不用開著 App
create or replace function public.warmth_link_wear_auto(p_auto jsonb, p_tz text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o jsonb; k text; seen jsonb;
begin
  perform public.warmth_link__hit(me, 'wear', 60, interval '1 hour', '換得太快了，等一下再換');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1)); seen := public.warmth_link__worn_by(me);
  o := jsonb_build_object('on', coalesce(p_auto -> 'on' = 'true'::jsonb, false), 'from', case when p_auto ->> 'from' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then p_auto ->> 'from' else '07:00' end, 'to', case when p_auto ->> 'to' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then p_auto ->> 'to' else '19:00' end);
  foreach k in array array['day','night'] loop
    if p_auto ->> k ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' and exists (select from public.warmth_link_wear_sets where id = (p_auto ->> k)::uuid and user_id = me) then o := o || jsonb_build_object(k, p_auto ->> k); end if;
  end loop;
  if o -> 'on' = 'true'::jsonb and not (o ? 'day' and o ? 'night') then raise exception 'LINK_BAD: 白天和晚上各選一套'; end if;
  if o ->> 'from' = o ->> 'to' then raise exception 'LINK_BAD: 開始和結束不能是同一個時間'; end if;
  if o -> 'on' = 'true'::jsonb then perform public.warmth_link__wear_say(me, s.data #>> '{frame,cfg,text,v}') from public.warmth_link_wear_sets s where s.user_id = me and s.id::text in (o ->> 'day', o ->> 'night'); end if;
  insert into public.warmth_link_wear(user_id) values (me) on conflict do nothing;
  update public.warmth_link_wear set auto = o, tz = case when p_tz is not null and exists (select from pg_catalog.pg_timezone_names where name = p_tz) then p_tz else tz end, at = now() where user_id = me;
  perform public.warmth_link__wear_tell(me, seen);
  return public.warmth_link_outfit();
end $$;

/* ---------- 表情包 ---------- */
create table if not exists public.warmth_link_sticker_packs (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 20),
  share boolean not null default false,
  hush boolean not null default false,             -- 三個人檢舉過：先收起來
  n double precision not null default 0,
  at timestamptz not null default now()
);
alter table public.warmth_link_sticker_packs add column if not exists shut_at timestamptz;   -- 什麼時候關掉分享：之後才放進去的，以前收過的人看不到
create index if not exists warmth_link_sticker_packs_owner on public.warmth_link_sticker_packs (owner, n);
create table if not exists public.warmth_link_stickers (
  id uuid primary key,
  pack uuid not null references public.warmth_link_sticker_packs(id) on delete cascade,
  media uuid not null references public.warmth_link_media(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 20),
  w smallint not null default 0, h smallint not null default 0,
  anim boolean not null default false,
  n double precision not null default 0,
  at timestamptz not null default now()
);
create index if not exists warmth_link_stickers_pack on public.warmth_link_stickers (pack, n);
create index if not exists warmth_link_stickers_media on public.warmth_link_stickers (media);
create table if not exists public.warmth_link_sticker_kept (
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  pack uuid not null references public.warmth_link_sticker_packs(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (user_id, pack)
);
create index if not exists warmth_link_sticker_kept_pack on public.warmth_link_sticker_kept (pack);

-- 這個編號的表情包、主題，之前有沒有因為檢舉收起來（還在等人看，或最後一次判的是移除）。刪掉再用同一個編號存一次，還是收著：不然以前傳出去的卡片又打得開。
-- 判過之後又檢舉一次的那筆會變回 open：看同一次判的其他筆，都沒有就當成移除
create or replace function public.warmth_link__was_hushed(p_kind text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(distinct reporter) from public.warmth_link_reports where kind = p_kind and ref = p_id::text and done_at is null) > 2
    or coalesce((select state <> 'kept' from public.warmth_link_reports where kind = p_kind and ref = p_id::text and done_at is not null order by done_at desc, state = 'open', id desc limit 1), false)
$$;
-- 作者打開分享的這一包，我能不能看到、能不能知道是誰做的：卡片會被轉傳到作者不認識的人那裡，所以帳號不公開的只給好友，受保護的只給見過他的人（好友、同一個聊天室…）
create or replace function public.warmth_link__pack_near(p_me uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_me = p_owner or public.warmth_link__is_friend(p_me, p_owner) or (not public.warmth_link__is_quiet(p_owner) and (not public.warmth_link__minor(p_owner) or public.warmth_link__met(p_me, p_owner)))
$$;
-- 這一包裡 p_at 放進去的那張，我看得到嗎（整包看不看得到是 __pack_see）
create or replace function public.warmth_link__pack_has(p_me uuid, p public.warmth_link_sticker_packs, p_at timestamptz) returns boolean
language sql immutable security definer set search_path = '' as $$ select p.owner = p_me or p.share or coalesce(p_at <= p.shut_at, false) $$;
-- 作者關掉分享、也不是好友了：以前收下的還能用，但不再告訴他作者現在叫什麼（空的）
create or replace function public.warmth_link__pack_json(p_me uuid, p public.warmth_link_sticker_packs, p_max integer default 120) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'mine', p.owner = p_me, 'share', p.share and not p.hush, 'hush', case when p.owner = p_me then p.hush else false end, 'owner', jsonb_build_object('id', p.owner, 'name', case when public.warmth_link__is_friend(p_me, p.owner) or ((p.share or p.owner = p_me) and public.warmth_link__pack_near(p_me, p.owner)) then public.warmth_link__name(p.owner) else '' end),
    'got', exists (select from public.warmth_link_sticker_kept k where k.user_id = p_me and k.pack = p.id), 'fans', case when p.owner = p_me then (select count(*) from public.warmth_link_sticker_kept k where k.pack = p.id) end,
    'count', (select count(*) from public.warmth_link_stickers s where s.pack = p.id and public.warmth_link__pack_has(p_me, p, s.at)),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'm', s.media, 'name', s.name, 'w', s.w, 'h', s.h, 'anim', s.anim) order by s.n, s.at), '[]'::jsonb) from (select * from public.warmth_link_stickers x where x.pack = p.id and public.warmth_link__pack_has(p_me, p, x.at) order by x.n, x.at limit p_max) s))
$$;
-- 我的加上我收下的（作者封鎖我、或整包被收起來的不給）
create or replace function public.warmth_link_stickers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object('mine', (select coalesce(jsonb_agg(public.warmth_link__pack_json(me, p) order by p.n, p.at), '[]'::jsonb) from public.warmth_link_sticker_packs p where p.owner = me),
    'kept', (select coalesce(jsonb_agg(public.warmth_link__pack_json(me, p) order by k.at desc), '[]'::jsonb) from public.warmth_link_sticker_kept k join public.warmth_link_sticker_packs p on p.id = k.pack where k.user_id = me and not p.hush and not public.warmth_link__is_blocked(me, p.owner)));
end $$;
create or replace function public.warmth_link__my_pack(p_me uuid, p_id uuid) returns public.warmth_link_sticker_packs
language plpgsql stable security definer set search_path = '' as $$
declare p public.warmth_link_sticker_packs;
begin
  select * into p from public.warmth_link_sticker_packs where id = p_id and owner = p_me;
  if p.id is null then raise exception 'LINK_NOT_FOUND: 這包表情已經不在了'; end if;
  return p;
end $$;
create or replace function public.warmth_link_sticker_pack_save(p_id uuid, p_name text, p_share boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p public.warmth_link_sticker_packs; nm text := public.warmth_link__line(p_name, 20);
begin
  if p_id is null then raise exception 'LINK_BAD: 表情包的格式不對'; end if;
  perform public.warmth_link__hit(me, 'stkedit', 300, interval '1 hour', '改得太快了，等一下再試'); perform public.warmth_link__safe(nm);
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into p from public.warmth_link_sticker_packs where id = p_id;
  if p.id is not null and p.owner <> me then raise exception 'LINK_NOT_FOUND: 這包表情已經不在了'; end if;
  if p.id is null and (select count(*) from public.warmth_link_sticker_packs where owner = me) >= 30 then raise exception 'LINK_LIMIT: 最多 30 包，先刪掉一包'; end if;
  if p.id is null then p.hush := public.warmth_link__was_hushed('stickers', p_id); end if;
  if p.hush and coalesce(p_share, false) then raise exception 'LINK_FORBIDDEN: 這包被檢舉了，審核之前不能分享'; end if;
  insert into public.warmth_link_sticker_packs(id, owner, name, share, hush, n) values (p_id, me, coalesce(nullif(nm, ''), '我的表情'), coalesce(p_share, false), p.hush, (select coalesce(max(x.n), 0) + 1 from public.warmth_link_sticker_packs x where x.owner = me))
    on conflict (id) do update set name = coalesce(nullif(nm, ''), public.warmth_link_sticker_packs.name), share = coalesce(p_share, public.warmth_link_sticker_packs.share),
      shut_at = case when coalesce(p_share, public.warmth_link_sticker_packs.share) then null when public.warmth_link_sticker_packs.share then clock_timestamp() else public.warmth_link_sticker_packs.shut_at end;
  perform public.warmth_link__wake(array[me], 'stickers');
  return public.warmth_link_stickers();
end $$;
create or replace function public.warmth_link_sticker_pack_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids uuid[];
begin
  perform public.warmth_link__my_pack(me, p_id); ids := array(select user_id from public.warmth_link_sticker_kept where pack = p_id limit 500);
  delete from public.warmth_link_media_uses where ref in (select 'stk:' || s.id from public.warmth_link_stickers s where s.pack = p_id);
  delete from public.warmth_link_sticker_packs where id = p_id;
  perform public.warmth_link__wake(ids || me, 'stickers');
  return public.warmth_link_stickers();
end $$;
-- 放進一包：[{ id, m 檔案編號, name, w, h, anim }]，一次最多 40 張；一張最大 300 KB（保留透明與動畫）
create or replace function public.warmth_link_stickers_put(p_pack uuid, p_items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x jsonb; f public.warmth_link_media; base double precision; c integer; i integer := 0; sid uuid;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 40 then raise exception 'LINK_BAD: 一次最多放 40 張'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1)); if (public.warmth_link__my_pack(me, p_pack)).share then perform public.warmth_link__not_muted(me); end if;   -- 收下這包的人會直接看到新圖
  perform public.warmth_link__hit(me, 'stkput', 60, interval '1 hour', '放得太快了，等一下再試');
  select count(*), coalesce(max(n), 0) into c, base from public.warmth_link_stickers where pack = p_pack;
  if c + jsonb_array_length(p_items) > 120 then raise exception 'LINK_LIMIT: 一包最多 120 張，放到另一包'; end if;
  for x in select value from jsonb_array_elements(p_items) loop
    begin sid := (x ->> 'id')::uuid; if sid is null then raise exception 'x'; end if; select * into f from public.warmth_link_media where id = (x ->> 'm')::uuid and owner = me and have = parts and mime like 'image/%'; exception when others then raise exception 'LINK_BAD: 表情的格式不對'; end;
    if f.id is null then raise exception 'LINK_NOT_FOUND: 有一張圖沒有傳完，再放一次'; end if;
    if f.size > 307200 then raise exception 'LINK_TOO_BIG: 一張表情最大 300 KB'; end if;
    perform public.warmth_link__safe(x ->> 'name'); i := i + 1;
    if exists (select from public.warmth_link_stickers where id = sid) then continue; end if;
    insert into public.warmth_link_stickers(id, pack, media, name, w, h, anim, n, at) values (sid, p_pack, f.id, public.warmth_link__line(x ->> 'name', 20), coalesce(public.warmth_link__int(x, 'w', 1, 2000), 0), coalesce(public.warmth_link__int(x, 'h', 1, 2000), 0), coalesce(x -> 'anim' = 'true'::jsonb, false), base + i, clock_timestamp());
    perform public.warmth_link__media_use(me, 'stk:' || sid, array[f.id]);
  end loop;
  perform public.warmth_link__wake(array[me], 'stickers');
  return public.warmth_link_stickers();
end $$;
-- p_do：name（p_ids 一張、p_to 名字）、move（p_to 包的編號）、sort（p_ids 照新的順序）、drop；packs＝p_ids 是包的新順序
create or replace function public.warmth_link_stickers_set(p_do text, p_ids uuid[], p_to text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mine uuid[]; t uuid; base double precision;
begin
  perform public.warmth_link__hit(me, 'stkedit', 300, interval '1 hour', '改得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if p_do = 'packs' then
    update public.warmth_link_sticker_packs p set n = o.i from unnest(p_ids[1:40]) with ordinality o(id, i) where p.id = o.id and p.owner = me;
  else
    mine := array(select s.id from public.warmth_link_stickers s join public.warmth_link_sticker_packs p on p.id = s.pack where p.owner = me and s.id = any (p_ids[1:200]));
    if cardinality(mine) = 0 then raise exception 'LINK_NOT_FOUND: 這張表情已經不在了'; end if;
    if p_do = 'name' then perform public.warmth_link__safe(p_to); update public.warmth_link_stickers set name = public.warmth_link__line(p_to, 20) where id = mine[1];
    elsif p_do = 'move' then
      begin t := p_to::uuid; exception when others then t := null; end; if (public.warmth_link__my_pack(me, t)).share then perform public.warmth_link__not_muted(me); end if;
      if (select count(*) from public.warmth_link_stickers where pack = t) + cardinality(mine) > 120 then raise exception 'LINK_LIMIT: 一包最多 120 張，放到另一包'; end if;
      select coalesce(max(n), 0) into base from public.warmth_link_stickers where pack = t;
      update public.warmth_link_stickers s set pack = t, n = base + o.i, at = clock_timestamp() from unnest(p_ids[1:200]) with ordinality o(id, i) where s.id = o.id and s.id = any (mine);
    elsif p_do = 'sort' then update public.warmth_link_stickers s set n = o.i from unnest(p_ids[1:200]) with ordinality o(id, i) where s.id = o.id and s.id = any (mine);
    elsif p_do = 'drop' then
      delete from public.warmth_link_media_uses where ref in (select 'stk:' || x from unnest(mine) x);
      delete from public.warmth_link_stickers where id = any (mine);
    else raise exception 'LINK_BAD: 沒有這個動作'; end if;
  end if;
  perform public.warmth_link__wake(array[me], 'stickers');
  return public.warmth_link_stickers();
end $$;
-- 我看得到這一包嗎：自己的、收下的、或作者允許分享的
create or replace function public.warmth_link__pack_see(p_me uuid, p_id uuid) returns public.warmth_link_sticker_packs
language plpgsql stable security definer set search_path = '' as $$
declare p public.warmth_link_sticker_packs;
begin
  select * into p from public.warmth_link_sticker_packs where id = p_id;
  if p.id is null or (p.owner <> p_me and (p.hush or public.warmth_link__is_blocked(p_me, p.owner) or not (p.share and public.warmth_link__pack_near(p_me, p.owner) or exists (select from public.warmth_link_sticker_kept k where k.user_id = p_me and k.pack = p.id)))) then   -- 收過的人一直打得開
    raise exception 'LINK_NOT_FOUND: 這包表情已經不分享了'; end if;
  return p;
end $$;
create or replace function public.warmth_link_sticker_pack(p_id uuid, p_keep boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p public.warmth_link_sticker_packs;
begin
  if p_keep = false then delete from public.warmth_link_sticker_kept where user_id = me and pack = p_id; perform public.warmth_link__wake(array[me], 'stickers'); return jsonb_build_object('id', p_id, 'got', false); end if;
  p := public.warmth_link__pack_see(me, p_id);
  if p_keep then
    if p.owner = me then raise exception 'LINK_BAD: 這是你自己的表情包'; end if;
    if (select count(*) from public.warmth_link_sticker_kept where user_id = me) >= 60 then raise exception 'LINK_LIMIT: 最多收下 60 包，先拿掉幾包'; end if;
    insert into public.warmth_link_sticker_kept(user_id, pack) values (me, p.id) on conflict do nothing;
    perform public.warmth_link__wake(array[me], 'stickers');
  end if;
  return public.warmth_link__pack_json(me, p);
end $$;

-- 傳一張表情。{ id } 表情編號，或 { m } 自己的圖（從 AI 聊天的表情庫傳過來的）。圖檔留在個人媒體，訊息只放編號，所以透明和動畫都在
create or replace function public.warmth_link__card_sticker(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare s public.warmth_link_stickers; f public.warmth_link_media; nm text; p public.warmth_link_sticker_packs;
begin
  begin
    if p_card ? 'id' then select * into s from public.warmth_link_stickers where id = (p_card ->> 'id')::uuid; end if;
    select * into f from public.warmth_link_media where id = coalesce(s.media, (p_card ->> 'm')::uuid) and have = parts and mime like 'image/%' and size <= 307200;
  exception when others then f := null; end;
  -- 手機會連圖檔編號一起帶來：不一樣，就是作者刪掉之後，別人拿同一個編號放了別張圖，不能替他傳出去
  if f.id is null or (s.id is not null and p_card ->> 'm' is distinct from s.media::text and p_card ->> 'm' is not null) then raise exception 'LINK_NOT_FOUND: 這張表情已經不在了'; end if;
  if s.id is not null then p := public.warmth_link__pack_see(p_me, s.pack); end if;
  if (s.id is null and f.owner <> p_me) or (s.id is not null and not public.warmth_link__pack_has(p_me, p, s.at)) then raise exception 'LINK_NOT_FOUND: 這張表情已經不在了'; end if;
  nm := coalesce(nullif(s.name, ''), public.warmth_link__line(p_card ->> 'name', 20), ''); perform public.warmth_link__safe(nm);
  -- 之後從表情包刪掉，聊天裡傳過的還看得到。別人做的：不讓作者看到用在哪個聊天室
  insert into public.warmth_link_media_uses(media, ref) values (f.id, case when f.owner = p_me then 'chatstk:' || p_room else 'lent:' || md5('chatstk:' || p_room) end) on conflict do nothing;
  return jsonb_strip_nulls(jsonb_build_object('m', f.id, 'name', nm, 'w', coalesce(nullif(s.w, 0), public.warmth_link__int(p_card, 'w', 1, 2000)), 'h', coalesce(nullif(s.h, 0), public.warmth_link__int(p_card, 'h', 1, 2000)),
    'pack', case when p.share and not p.hush then p.id end, 'body', '[表情] ' || nm));
end $$;
create or replace function public.warmth_link__card_stickers(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.warmth_link_sticker_packs; o jsonb;
begin
  begin p := public.warmth_link__pack_see(p_me, (p_card ->> 'id')::uuid); exception when invalid_text_representation then raise exception 'LINK_BAD: 沒有這包表情'; end;
  if p.hush then raise exception 'LINK_FORBIDDEN: 這包被檢舉了，審核之前不能分享'; end if;
  if not p.share then raise exception 'LINK_FORBIDDEN: 先打開「允許收藏」再分享'; end if;
  o := public.warmth_link__pack_json(p_me, p, 4); if (o ->> 'count')::integer = 0 then raise exception 'LINK_BAD: 這包還沒有表情'; end if;
  -- 卡片整個聊天室都看得到：作者自己傳才寫名字，別人轉傳一律不寫，打開來看得到的人才知道是誰做的。只有受保護、不公開的人不寫的話，轉傳的人就猜得出來
  return jsonb_build_object('id', p.id, 'name', p.name, 'n', o -> 'count', 'by', case when p.owner = p_me then public.warmth_link__name(p_me) else '' end, 'peek', (select jsonb_agg(e -> 'm') from jsonb_array_elements(o -> 'items') e), 'body', '[表情包] ' || p.name);
end $$;
create or replace function public.warmth_link__reported_stickers(p_me uuid, p_ref text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('owner', p.owner, 'text', '表情包「' || p.name || '」 ' || coalesce((select string_agg(s.name, '、') from (select name from public.warmth_link_stickers where pack = p.id and name <> '' and public.warmth_link__pack_has(p_me, p, at) limit 20) s), ''))
    from public.warmth_link_sticker_packs p where p.id::text = p_ref and p.owner <> p_me and not public.warmth_link__is_blocked(p_me, p.owner) and (p.share or exists (select from public.warmth_link_sticker_kept k where k.user_id = p_me and k.pack = p.id))
$$;
create or replace function public.warmth_link__hush_stickers(p_ref text) returns void
language sql volatile security definer set search_path = '' as $$ update public.warmth_link_sticker_packs set hush = true where id::text = p_ref $$;
-- 聊天室不在了：放開裡面傳過的表情和背景邀請用到的圖
create or replace function public.warmth_link__wear_room_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.warmth_link_media_uses where ref in ('chatstk:' || old.id, 'lent:' || md5('chatstk:' || old.id)) or ref in (select 'backdrop:' || b.id from public.warmth_link_backdrops b where b.room_id = old.id)
    or ref in (select x from public.warmth_link_wear_rooms r, lateral (select 'roombg:' || old.id || ':' || left(r.user_id::text, 30) k) z, lateral unnest(array[z.k, public.warmth_link__lent(r.user_id, z.k)]) x where r.room_id = old.id);
  return old;
end $$;
drop trigger if exists warmth_link_wear_room_gone on public.warmth_link_rooms;
create trigger warmth_link_wear_room_gone before delete on public.warmth_link_rooms for each row execute function public.warmth_link__wear_room_gone();
-- 借別人的照片當背景的人註銷：放開那幾張，不然主人刪掉邀請之後，照片還一直算在他的用量裡。要在個人資料刪掉之前算，記號裡用到他的帳號
create or replace function public.warmth_link__wear_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.warmth_link_media_uses where ref in (select public.warmth_link__lent(old.id, x.k) from (select 'wear:' || old.id k union all select 'wearset:' || s.id from public.warmth_link_wear_sets s where s.user_id = old.id
    union all select 'roombg:' || r.room_id || ':' || left(old.id::text, 30) from public.warmth_link_wear_rooms r where r.user_id = old.id) x);
  return old;
end $$;
drop trigger if exists warmth_link_wear_leave on public.warmth_link_profiles;
create trigger warmth_link_wear_leave before delete on public.warmth_link_profiles for each row execute function public.warmth_link__wear_leave();

/* ---------- 主題工坊 ---------- */
-- 為什麼不放市場（Market）：市場的種類寫在前端、Edge、SQL 三份白名單裡，一種只收一樣東西，也不認得好友、封鎖和未成年保護；
-- 這裡一份主題是一整套裝扮，要能只給好友看，也要用同一套檢舉，所以自己一張表。
create table if not exists public.warmth_link_themes (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  note text not null default '' check (char_length(note) <= 80),
  data jsonb not null check (octet_length(data::text) <= 14000),
  see text not null default 'friends' check (see in ('friends', 'all')),
  hush boolean not null default false,
  likes integer not null default 0,
  uses integer not null default 0,
  at timestamptz not null default now(),
  up timestamptz not null default now()
);
create index if not exists warmth_link_themes_new on public.warmth_link_themes (at desc) where see = 'all' and not hush;
create index if not exists warmth_link_themes_hot on public.warmth_link_themes (likes desc, at desc) where see = 'all' and not hush;
create index if not exists warmth_link_themes_owner on public.warmth_link_themes (owner, at desc);
create table if not exists public.warmth_link_theme_marks (
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  theme uuid not null references public.warmth_link_themes(id) on delete cascade,
  liked boolean not null default false,
  used boolean not null default false,
  at timestamptz not null default now(),
  primary key (user_id, theme)
);
create index if not exists warmth_link_theme_marks_theme on public.warmth_link_theme_marks (theme);

-- 公開的主題，現在能不能給陌生人看：作者後來變成受保護、或帳號不公開，就跟只給好友看的一樣
create or replace function public.warmth_link__theme_open(t public.warmth_link_themes) returns boolean
language sql stable security definer set search_path = '' as $$ select t.see = 'all' and not public.warmth_link__minor(t.owner) and not public.warmth_link__is_quiet(t.owner) $$;
create or replace function public.warmth_link__theme_ok(p_me uuid, t public.warmth_link_themes) returns boolean
language sql stable security definer set search_path = '' as $$
  select t.id is not null and (t.owner = p_me or (not t.hush and not public.warmth_link__is_blocked(p_me, t.owner) and (public.warmth_link__lets(t.owner, p_me) or (t.see = 'all' and not public.warmth_link__minor(p_me) and public.warmth_link__theme_open(t)))))
$$;
create or replace function public.warmth_link__theme_json(p_me uuid, t public.warmth_link_themes) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'name', t.name, 'note', t.note, 'data', case when t.owner = p_me then t.data else t.data #- '{frame,cfg,name}' end, 'see', case when t.owner = p_me or public.warmth_link__theme_open(t) then t.see else 'friends' end, 'mine', t.owner = p_me, 'hush', t.owner = p_me and t.hush, 'likes', t.likes, 'uses', t.uses, 'at', t.at,
    'owner', jsonb_build_object('id', t.owner, 'name', public.warmth_link__name(t.owner)), 'liked', coalesce((select m.liked from public.warmth_link_theme_marks m where m.user_id = p_me and m.theme = t.id), false))
$$;
-- p_tab：friends 好友做的、new 最新、hot 最多人喜歡、mine 我的、liked 我喜歡的。受保護的帳號只看得到好友做的
create or replace function public.warmth_link_themes(p_tab text default 'new', p_skip integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); kid boolean := public.warmth_link__minor(me); o jsonb := '[]'; s integer := least(greatest(coalesce(p_skip, 0), 0), 2000); t public.warmth_link_themes; apart uuid[]; n integer := 0;
begin
  if p_tab in ('mine', 'liked', 'friends') then
    select coalesce(jsonb_agg(public.warmth_link__theme_json(me, z.t) order by z.i), '[]'::jsonb) into o from (
      select x as t, row_number() over (order by x.at desc) i from public.warmth_link_themes x
       where case p_tab when 'mine' then x.owner = me
         when 'liked' then exists (select from public.warmth_link_theme_marks m where m.user_id = me and m.theme = x.id and m.liked) and public.warmth_link__theme_ok(me, x)
         else x.owner <> me and not x.hush and exists (select from public.warmth_link_friends f where f.user_id = me and f.friend_id = x.owner) and public.warmth_link__theme_ok(me, x) end
       order by x.at desc limit 25 offset s) z;
  elsif not kid then   -- 公開的可能有好幾萬個：照順序一個一個看，湊滿一頁就停，不要每次都把全部檢查一遍
    apart := array(select blocked_id from public.warmth_link_blocks where user_id = me union select user_id from public.warmth_link_blocks where blocked_id = me);
    for t in execute 'select * from public.warmth_link_themes where see = ''all'' and not hush order by ' || case when p_tab = 'hot' then 'likes desc, ' else '' end || 'at desc' loop
      continue when t.owner = any (apart) or not public.warmth_link__theme_open(t);
      n := n + 1; continue when n <= s;
      o := o || public.warmth_link__theme_json(me, t); exit when n = s + 25;
    end loop;
  end if;
  return jsonb_build_object('list', case when jsonb_array_length(o) > 24 then o - 24 else o end, 'more', jsonb_array_length(o) > 24, 'kid', kid);
end $$;
create or replace function public.warmth_link_theme(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_themes;
begin
  select * into t from public.warmth_link_themes where id = p_id;
  if not public.warmth_link__theme_ok(me, t) then raise exception 'LINK_NOT_FOUND: 這個主題已經不在了'; end if;
  return public.warmth_link__theme_json(me, t);
end $$;
-- 發布或修改。照片背景不能發布（別人的手機拿不到，也可能是私人照片）；節日框換成一般款由客戶端先處理，這裡再擋一次
create or replace function public.warmth_link_theme_save(p_id uuid, p_name text, p_note text default '', p_see text default 'friends', p_data jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_themes; v jsonb; nm text := public.warmth_link__line(p_name, 20); nt text := public.warmth_link__line(p_note, 80); se text := case when p_see = 'all' then 'all' else 'friends' end;
begin
  if p_id is null or coalesce(nm, '') = '' then raise exception 'LINK_BAD: 替主題取個名字'; end if;
  perform public.warmth_link__safe(concat_ws(' ', nm, nt));
  if se = 'all' and public.warmth_link__minor(me) then raise exception 'LINK_PROTECTED: 受保護的帳號只能分享給好友'; end if;
  perform public.warmth_link__hit(me, 'theme', 20, interval '1 day', '今天發布太多次了，明天再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into t from public.warmth_link_themes where id = p_id;
  if t.id is not null and t.owner <> me then raise exception 'LINK_NOT_FOUND: 這個主題已經不在了'; end if;
  if t.id is null and (select count(*) from public.warmth_link_themes where owner = me) >= 40 then raise exception 'LINK_LIMIT: 最多發布 40 個主題，先刪掉幾個'; end if;
  if t.id is null then t.hush := public.warmth_link__was_hushed('theme', p_id); end if;
  if se = 'all' and t.see is distinct from 'all' then perform public.warmth_link__not_muted(me); end if;   -- 從只給好友改成公開，也是說給更多人聽
  v := case when p_data is null then t.data else public.warmth_link__wear_clean(me, p_data) - 'pix' end;
  if v #>> '{bg,k}' = 'img' then raise exception 'LINK_BAD: 照片背景不能一起發布，換成圖庫或顏色'; end if;
  if v ? 'frame' and v -> 'frame' ? 'fest' then raise exception 'LINK_BAD: 節日限定的頭像框不能發布'; end if;
  if v is null or v = '{}'::jsonb or not (v ?| array['frame', 'bub', 'bg']) then raise exception 'LINK_BAD: 至少要有頭像框、氣泡或背景'; end if;
  insert into public.warmth_link_themes(id, owner, name, note, data, see, hush) values (p_id, me, nm, coalesce(nt, ''), v, se, t.hush)
    on conflict (id) do update set name = excluded.name, note = excluded.note, data = excluded.data, see = excluded.see, up = now();
  select * into t from public.warmth_link_themes where id = p_id;
  return public.warmth_link__theme_json(me, t);
end $$;
create or replace function public.warmth_link_theme_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin delete from public.warmth_link_themes where id = p_id and owner = me; return jsonb_build_object('gone', found); end $$;
-- p_do：like（p_on）、use（套用過，一個人只算一次）
create or replace function public.warmth_link_theme_mark(p_id uuid, p_do text, p_on boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); t public.warmth_link_themes; m public.warmth_link_theme_marks;
begin
  select * into t from public.warmth_link_themes where id = p_id for update;
  if not public.warmth_link__theme_ok(me, t) then raise exception 'LINK_NOT_FOUND: 這個主題已經不在了'; end if;
  perform public.warmth_link__hit(me, 'thememark', 200, interval '1 hour', '按得太快了，等一下再試');
  insert into public.warmth_link_theme_marks(user_id, theme) values (me, p_id) on conflict do nothing;
  select * into m from public.warmth_link_theme_marks where user_id = me and theme = p_id;
  if p_do = 'like' and m.liked <> coalesce(p_on, true) then
    update public.warmth_link_theme_marks set liked = not m.liked where user_id = me and theme = p_id;
    update public.warmth_link_themes set likes = greatest(0, likes + case when m.liked then -1 else 1 end) where id = p_id returning * into t;
  elsif p_do = 'use' and not m.used and t.owner <> me then
    update public.warmth_link_theme_marks set used = true where user_id = me and theme = p_id;
    update public.warmth_link_themes set uses = uses + 1 where id = p_id returning * into t;
  end if;
  return public.warmth_link__theme_json(me, t);
end $$;
create or replace function public.warmth_link__card_theme(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.warmth_link_themes;
begin
  begin select * into t from public.warmth_link_themes where id = (p_card ->> 'id')::uuid; exception when others then t := null; end;
  if not public.warmth_link__theme_ok(p_me, t) or t.hush then raise exception 'LINK_NOT_FOUND: 這個主題已經不在了'; end if;
  if t.owner <> p_me and not public.warmth_link__theme_open(t) then raise exception 'LINK_FORBIDDEN: 這個主題只給作者的好友用'; end if;
  return jsonb_build_object('id', t.id, 'name', t.name, 'by', public.warmth_link__name(t.owner), 'data', t.data #- '{frame,cfg,name}', 'body', '[主題] ' || t.name);
end $$;
create or replace function public.warmth_link__reported_theme(p_me uuid, p_ref text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('owner', t.owner, 'text', '主題「' || t.name || '」 ' || t.note || coalesce(' 框上的字：' || nullif(t.data #>> '{frame,cfg,text,v}', ''), '')) from public.warmth_link_themes t where t.id::text = p_ref and t.owner <> p_me and public.warmth_link__theme_ok(p_me, t)
$$;
create or replace function public.warmth_link__hush_theme(p_ref text) returns void
language sql volatile security definer set search_path = '' as $$ update public.warmth_link_themes set hush = true where id::text = p_ref $$;

/* ---------- 匯出 ---------- */
create or replace function public.warmth_link__export_outfit(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('wear', (select to_jsonb(w) - 'user_id' from public.warmth_link_wear w where w.user_id = p_me),
    'sets', (select coalesce(jsonb_agg(to_jsonb(s) - 'user_id'), '[]'::jsonb) from public.warmth_link_wear_sets s where s.user_id = p_me),
    'rooms', (select coalesce(jsonb_agg(to_jsonb(r) - 'user_id'), '[]'::jsonb) from public.warmth_link_wear_rooms r where r.user_id = p_me),
    'festival', (select coalesce(jsonb_agg(g.fest), '[]'::jsonb) from public.warmth_link_wear_gifts g where g.user_id = p_me),
    'stickers', (select coalesce(jsonb_agg(public.warmth_link__pack_json(p_me, p)), '[]'::jsonb) from public.warmth_link_sticker_packs p where p.owner = p_me),
    'stickers_kept', (select coalesce(jsonb_agg(k.pack), '[]'::jsonb) from public.warmth_link_sticker_kept k where k.user_id = p_me),
    'themes', (select coalesce(jsonb_agg(to_jsonb(t) - 'owner'), '[]'::jsonb) from public.warmth_link_themes t where t.owner = p_me),
    'theme_likes', (select coalesce(jsonb_agg(m.theme), '[]'::jsonb) from public.warmth_link_theme_marks m where m.user_id = p_me and m.liked))
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_wear', 'warmth_link_wear_sets', 'warmth_link_wear_rooms', 'warmth_link_wear_gifts', 'warmth_link_backdrops',
    'warmth_link_sticker_packs', 'warmth_link_stickers', 'warmth_link_sticker_kept', 'warmth_link_themes', 'warmth_link_theme_marks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__hexc', 'warmth_link__fest', 'warmth_link__fests', 'warmth_link__wear_day', 'warmth_link__wear_bits', 'warmth_link__wear_rows',
    'warmth_link__wear_design', 'warmth_link__not_muted', 'warmth_link__wear_say', 'warmth_link__wear_frame', 'warmth_link__wear_bub',
    'warmth_link__wear_bg', 'warmth_link__wear_pix', 'warmth_link__wear_clean', 'warmth_link__lent', 'warmth_link__wear_photo', 'warmth_link__worn_by',
    'warmth_link__wear_tell', 'warmth_link_outfit', 'warmth_link_wear', 'warmth_link_worn', 'warmth_link__worn_text', 'warmth_link__wear_room_bg',
    'warmth_link_wear_room', 'warmth_link__card_backdrop', 'warmth_link_backdrop', 'warmth_link_fest_claim', 'warmth_link_wear_birth',
    'warmth_link_wear_set', 'warmth_link_wear_set_drop', 'warmth_link_wear_auto', 'warmth_link__was_hushed', 'warmth_link__pack_near',
    'warmth_link__pack_has', 'warmth_link__pack_json', 'warmth_link_stickers', 'warmth_link__my_pack', 'warmth_link_sticker_pack_save',
    'warmth_link_sticker_pack_drop', 'warmth_link_stickers_put', 'warmth_link_stickers_set', 'warmth_link__pack_see', 'warmth_link_sticker_pack',
    'warmth_link__card_sticker', 'warmth_link__card_stickers', 'warmth_link__reported_stickers', 'warmth_link__hush_stickers',
    'warmth_link__wear_room_gone', 'warmth_link__wear_leave', 'warmth_link__theme_open', 'warmth_link__theme_ok', 'warmth_link__theme_json',
    'warmth_link_themes', 'warmth_link_theme', 'warmth_link_theme_save', 'warmth_link_theme_drop', 'warmth_link_theme_mark', 'warmth_link__card_theme',
    'warmth_link__reported_theme', 'warmth_link__hush_theme', 'warmth_link__export_outfit']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

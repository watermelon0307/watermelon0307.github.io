-- 名片美化工坊：外觀設定的檢查（自由排版、背景、粒子、音樂、自訂樣式），與別人看得到哪些零件。
--   look = { theme, accent, bg, frame, opt, layout:[零件], back:{底}, fx:{粒子}, music:{音樂}, css:[規則] }
-- 一定要成立的事：
--   · 自訂樣式只收「已經解析成數值」的清單，字串一律不收；選得到的零件、屬性、上下限都在這裡再檢查一次（跟 os/profile/safecss.mjs 同一張表）。
--   · 看不到的零件不送出去：零件自己設了誰能看，或它顯示的那一欄對方看不到，整個零件拿掉。
--   · 二維碼只有公開或「有連結的人」的名片才畫；音樂只收自己上傳、2 MB 以內、勾選過有權使用的聲音檔；徽章只收伺服器確認擁有的。
-- 需要 20270404、20270411。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 小工具 ---------- */
create or replace function public.warmth_link__pc_num(v jsonb, lo numeric, hi numeric) returns jsonb
language sql immutable security definer set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' then to_jsonb(round(least(hi, greatest(lo, (v #>> '{}')::numeric)), 2)) end
$$;
create or replace function public.warmth_link__pc_hex(v jsonb) returns jsonb
language sql immutable security definer set search_path = '' as $$
  select case when jsonb_typeof(v) = 'string' and v #>> '{}' ~* '^#([0-9a-f]{6}|[0-9a-f]{8})$' then to_jsonb(lower(v #>> '{}')) end
$$;
-- 照一張表檢查一個物件：表裡沒有的鍵一律不收。kind：[下限, 上限]＝數字、"hex"＝顏色、"bool"、"uuid"、"key"＝代號、"t40"＝最多 40 字、{"in":[…]}＝列舉
create or replace function public.warmth_link__pc_shape(v jsonb, t jsonb, p_strict boolean) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
declare o jsonb := '{}'; k text; x jsonb; r jsonb; y jsonb; s text;
begin
  for k, x in select key, value from jsonb_each(v) loop
    r := t -> k; y := null;
    if r is null then if p_strict then raise exception 'LINK_BAD: 自訂樣式裡有不支援的內容'; end if; continue; end if;
    if jsonb_typeof(x) = 'null' then continue; end if;
    s := case when jsonb_typeof(r) = 'string' then r #>> '{}' end;
    if jsonb_typeof(r) = 'array' then y := public.warmth_link__pc_num(x, (r ->> 0)::numeric, (r ->> 1)::numeric);
    elsif jsonb_typeof(r) = 'object' then if r -> 'in' @> jsonb_build_array(x) then y := x; end if;
    elsif s = 'hex' then y := public.warmth_link__pc_hex(x);
    elsif s = 'bool' then if x = 'true'::jsonb then y := x; end if; if x = 'false'::jsonb then continue; end if;
    elsif s = 'uuid' then if x #>> '{}' ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then y := to_jsonb(lower(x #>> '{}')); end if;
    elsif s = 'key' then if jsonb_typeof(x) = 'string' and x #>> '{}' ~ '^[a-z][a-z0-9-]{0,31}$' then y := x; end if;
    elsif s = 'id' then if jsonb_typeof(x) = 'string' and x #>> '{}' ~ '^[a-z0-9]{1,6}$' then y := x; end if;
    elsif s ~ '^t[0-9]+$' and jsonb_typeof(x) = 'string' then y := public.warmth_link__pc_clean(x); if char_length(y #>> '{}') > substr(s, 2)::integer then raise exception 'LINK_TOO_BIG: 有一段文字太長了'; end if; if y = '""'::jsonb then continue; end if;
    end if;
    if y is null then if p_strict then raise exception 'LINK_BAD: 自訂樣式的數值不對'; end if; continue; end if;
    o := o || jsonb_build_object(k, y);
  end loop;
  return o;
end $$;

/* ---------- 自訂樣式 ---------- */
create or replace function public.warmth_link__pc_css(p jsonb) returns jsonb
language plpgsql immutable security definer set search_path = '' as $$
declare o jsonb := '[]'; r jsonb; x jsonb; y jsonb; k text; seen text[] := '{}'; g jsonb;
  plain constant jsonb := '{"s":{"in":["card","cover","name","roman","at","line","bio","tag","avatar","title","block","facts","quote","works","bars","likes","links","note","text"]},
    "fs":[10,72],"fw":[300,900],"le":[-0.1,1],"ls":[-2,20],"lh":[0.8,3],"fg":"hex","bg":"hex","br":[0,999],"pd":[0,24],"op":[0.1,1],"ro":[-45,45],
    "ta":{"in":["left","center","right","justify"]},"it":{"in":["normal","italic"]},"td":{"in":["none","underline","line-through"]},"ff":{"in":["serif","sans-serif","monospace","cursive"]}}';
  shade constant jsonb := '{"x":[-20,20],"y":[-20,20],"b":[0,40],"c":"hex"}';
begin
  if jsonb_typeof(p) <> 'array' then raise exception 'LINK_BAD: 自訂樣式的格式不對'; end if;
  if jsonb_array_length(p) > 40 then raise exception 'LINK_TOO_BIG: 自訂樣式最多 40 條'; end if;
  for r in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(r) <> 'object' then raise exception 'LINK_BAD: 自訂樣式的格式不對'; end if;
    y := public.warmth_link__pc_shape(r - array['gr', 'bo', 'sh', 'ts'], plain, true);
    if y ->> 's' is null or y ->> 's' = any (seen) then raise exception 'LINK_BAD: 自訂樣式的格式不對'; end if;
    seen := seen || (y ->> 's');
    foreach k in array array['bo', 'sh', 'ts'] loop
      x := r -> k; if x is null or jsonb_typeof(x) = 'null' then continue; end if;
      if jsonb_typeof(x) <> 'object' then raise exception 'LINK_BAD: 自訂樣式的數值不對'; end if;
      x := public.warmth_link__pc_shape(x, case when k = 'bo' then '{"w":[0,8],"s":{"in":["solid","dashed","dotted","double"]},"c":"hex"}'::jsonb else shade end, true);
      if not x ?& (case when k = 'bo' then array['w', 's', 'c'] else array['x', 'y', 'c'] end) then raise exception 'LINK_BAD: 自訂樣式的數值不對'; end if;
      y := y || jsonb_build_object(k, x);
    end loop;
    if r ? 'gr' then
      if jsonb_typeof(r -> 'gr') <> 'object' or jsonb_typeof(r #> '{gr,c}') is distinct from 'array' or jsonb_array_length(r #> '{gr,c}') not between 2 and 4 then raise exception 'LINK_BAD: 自訂樣式的漸層不對'; end if;
      select jsonb_agg(public.warmth_link__pc_hex(value) order by ordinality) into g from jsonb_array_elements(r #> '{gr,c}') with ordinality;
      if g @> '[null]'::jsonb then raise exception 'LINK_BAD: 自訂樣式的漸層不對'; end if;
      y := y || jsonb_build_object('gr', jsonb_build_object('a', coalesce(public.warmth_link__pc_num(r #> '{gr,a}', 0, 360), '180'::jsonb), 'c', g));
    end if;
    if y - 's' <> '{}'::jsonb then o := o || jsonb_build_array(y); end if;
  end loop;
  return o;
end $$;

/* ---------- 自由排版：每種零件收哪些設定 ---------- */
create or replace function public.warmth_link__pc_layout(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o jsonb := '[]'; r jsonb; y jsonb; m jsonb; n integer := 0; ids text[] := '{}'; own boolean;
  every constant jsonb := '{"t":"key","i":"id","x":[-120,480],"y":[-120,600],"w":[4,720],"h":[1,900],"r":[-180,180],"o":[0.05,1],"lk":"bool","fl":"bool","see":{"in":["friends","me"]}}';
  word constant jsonb := '{"z":[7,160],"fw":[300,900],"fo":{"in":["sans","serif","latin","black","mono","px"]},"c":"hex","b":"hex","al":{"in":["left","center","right"]},"lh":[0.8,3],"ls":[-0.1,1],"vr":"bool","it":"bool"}';
  shape constant jsonb := '{"sh":{"in":["rect","round","circle","arch","hex","soft"]},"bw":[0,16],"bc":"hex"}';
begin
  if jsonb_typeof(p) <> 'array' then raise exception 'LINK_BAD: 排版的格式不對'; end if;
  if jsonb_array_length(p) > 40 then raise exception 'LINK_TOO_BIG: 一張名片最多放 40 個零件'; end if;
  for r in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(r) <> 'object' then raise exception 'LINK_BAD: 排版的格式不對'; end if;
    m := case r ->> 't'
      when 'f' then word || '{"k":"key"}' when 'txt' then word || '{"tx":"t120"}' when 'tags' then word || '{"k":"key","st":[0,3],"n":[1,12]}' when 'works' then word || '{"k":"key","n":[1,6]}'
      when 'face' then shape when 'img' then shape || '{"img":"uuid"}' when 'box' then shape || '{"c":"hex","c2":"hex","ga":[0,360]}'
      when 'line' then '{"st":{"in":["solid","dash","dot","wave","double"]},"lw":[0.5,16],"c":"hex"}' when 'stk' then '{"k":"key","c":"hex"}' when 'radar' then '{"k":{"in":["bars","stats"]},"c":"hex","z":[7,30]}'
      when 'qr' then '{}' when 'music' then '{"c":"hex"}' when 'talk' then '{"c":"hex","b":"hex"}' when 'person' then '{"ps":{"in":["stand","bust"]}}' when 'pet' then '{"sp":"key","ct":[0,7],"sg":[0,2],"m":{"in":["open","happy","sleep"]}}'
      when 'l2d' then '{"k":{"in":["dafeiyu"]}}' when 'bdg' then '{"k":"key"}' end;
    if m is null then continue; end if;   -- 比較新的版本才有的零件：不認得就不收
    y := public.warmth_link__pc_shape(r, every || m, false);
    if not y ?& array['x', 'y', 'w'] then raise exception 'LINK_BAD: 排版的格式不對'; end if;
    if (y ->> 't' in ('f', 'tags', 'works', 'stk', 'bdg') and not y ? 'k') or (y ->> 't' = 'img' and not y ? 'img') or (y ->> 't' = 'txt' and not y ? 'tx') then continue; end if;
    if y ->> 't' = 'bdg' then
      own := false;
      if to_regprocedure('public.warmth_link__badge_has(uuid,text)') is not null then execute 'select public.warmth_link__badge_has($1, $2)' into own using public.warmth_link__me(), y ->> 'k'; end if;
      if own is not true then continue; end if;
    end if;
    n := n + 1; if y ->> 'i' is null or y ->> 'i' = any (ids) then y := y || jsonb_build_object('i', 'p' || n); end if; ids := ids || (y ->> 'i');
    o := o || jsonb_build_array(y);
  end loop;
  return o;
end $$;

/* ---------- 外觀 ---------- */
create or replace function public.warmth_link__pc_look(p_look jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o jsonb := '{}'; l jsonb := coalesce(p_look, '{}'::jsonb); x jsonb; k text; f public.warmth_link_media;
begin
  if jsonb_typeof(l) <> 'object' then raise exception 'LINK_BAD: 名片外觀的格式不對'; end if;
  if coalesce(l ->> 'theme', 'mist') !~ '^[a-z][a-z0-9]{1,23}$' then raise exception 'LINK_BAD: 沒有這個主題'; end if;
  o := jsonb_build_object('theme', coalesce(l ->> 'theme', 'mist'));
  if l ->> 'accent' ~ '^#[0-9a-fA-F]{6}$' then o := o || jsonb_build_object('accent', lower(l ->> 'accent')); end if;
  foreach k in array array['bg', 'frame', 'opt'] loop
    x := public.warmth_link__pc_clean(l -> k); if k = 'frame' and coalesce(x #>> '{}', '') !~ '^[A-Za-z0-9_-]{1,60}$' then continue; end if;   -- 頭像框只存目錄裡的編號，網址不收
    x := public.warmth_link__pc_fit(k, x);
    if x is not null and x not in ('""'::jsonb, '{}'::jsonb, '[]'::jsonb) and jsonb_typeof(x) in ('object', 'string') then
      if octet_length(x::text) > 2000 then raise exception 'LINK_TOO_BIG: 名片外觀的內容太多了'; end if;
      o := o || jsonb_build_object(k, x);
    end if;
  end loop;
  x := public.warmth_link__pc_fit('', public.warmth_link__pc_clean(l -> 'stickers')); if jsonb_typeof(x) = 'array' and x <> '[]'::jsonb then o := o || jsonb_build_object('stickers', x); end if;
  if coalesce(l -> 'css', 'null'::jsonb) not in ('null'::jsonb, '""'::jsonb, '[]'::jsonb) then
    x := public.warmth_link__pc_css(l -> 'css'); if x <> '[]'::jsonb then o := o || jsonb_build_object('css', x); end if;
  end if;
  if jsonb_typeof(l -> 'layout') = 'array' then o := o || jsonb_build_object('layout', public.warmth_link__pc_layout(l -> 'layout')); end if;
  if jsonb_typeof(l -> 'back') = 'object' then
    x := public.warmth_link__pc_shape(l -> 'back', '{"k":{"in":["none","color","grad","img"]},"a":"hex","b":"hex","g":[0,360],"img":"uuid","dim":[0,90]}', false);
    if x ? 'k' and (x ->> 'k' <> 'img' or x ? 'img') then o := o || jsonb_build_object('back', x); end if;
  end if;
  if jsonb_typeof(l -> 'fx') = 'object' then
    x := public.warmth_link__pc_shape(l -> 'fx', '{"k":{"in":["snow","petal","leaf","rain","bubble","star","firefly","dust","feather"]},"c":"hex","n":[1,3]}', false);
    if x ? 'k' then o := o || jsonb_build_object('fx', x); end if;
  end if;
  if jsonb_typeof(l -> 'music') = 'object' and l -> 'music' <> '{}'::jsonb then
    x := public.warmth_link__pc_shape(l -> 'music', '{"snd":"uuid","secs":[0,1200],"t":"t40","by":"t40","ok":"bool"}', false);
    if not x ? 'snd' then raise exception 'LINK_BAD: 沒有音樂檔'; end if;
    if not x ? 'ok' then raise exception 'LINK_BAD: 請先確認你有權使用這段音樂'; end if;
    select * into f from public.warmth_link_media where id = (x ->> 'snd')::uuid;
    if f.id is null or f.owner <> public.warmth_link__me() or f.mime not like 'audio/%' then raise exception 'LINK_BAD: 找不到這個音樂檔，請重新上傳'; end if;
    if f.size > 2097152 then raise exception 'LINK_TOO_BIG: 音樂最大 2 MB'; end if;
    o := o || jsonb_build_object('music', x);
  end if;
  if octet_length(o::text) > 20000 then raise exception 'LINK_TOO_BIG: 名片外觀的內容太多了'; end if;   -- 跟表格的上限一樣，才說得出原因
  return o;
end $$;

/* ---------- 別人看得到的外觀 ---------- */
create or replace function public.warmth_link__pc_lookfor(p_look jsonb, p_data jsonb, p_level integer, p_open boolean) returns jsonb
language sql immutable security definer set search_path = '' as $$
  select case when p_level >= 2 then p_look else
    case when p_open then p_look when p_look #> '{opt,qr}' is not null then jsonb_set(p_look, '{opt}', (p_look -> 'opt') - 'qr') else p_look end
    || case when jsonb_typeof(p_look -> 'layout') <> 'array' or p_look -> 'layout' is null then '{}'::jsonb else jsonb_build_object('layout', (
      select coalesce(jsonb_agg(r - 'see' - 'lk' order by n), '[]'::jsonb) from jsonb_array_elements(p_look -> 'layout') with ordinality z(r, n)
      where coalesce(r ->> 'see', '') <> 'me' and (coalesce(r ->> 'see', '') <> 'friends' or p_level >= 1) and (r ->> 't' <> 'qr' or p_open)
        and (case r ->> 't' when 'f' then r ->> 'k' when 'tags' then r ->> 'k' when 'works' then r ->> 'k' when 'radar' then coalesce(r ->> 'k', 'bars') when 'person' then 'pix' when 'talk' then 'talk' end is null
          or exists (select from jsonb_array_elements(p_data) d where d ->> 'k' = case r ->> 't' when 'radar' then coalesce(r ->> 'k', 'bars') when 'person' then 'pix' when 'talk' then 'talk' else r ->> 'k' end)))) end end
$$;

create or replace function public.warmth_link__pc_json(c public.warmth_link_cards, p_me uuid, p_as text default null, p_lite boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare lv integer := public.warmth_link__pc_level(c, p_me); d jsonb; w jsonb; k jsonb; opened boolean := c.see in ('public', 'link') and c.hidden_at is null;
begin
  if lv = 2 and p_as in ('friend', 'other') then lv := case when p_as = 'friend' and not c.alias then 1 else 0 end; end if;
  d := public.warmth_link__pc_show(c, c.data, p_me, lv);
  k := public.warmth_link__pc_lookfor(c.look, d, lv, opened);
  if not (c.alias and lv < 2) then
    w := case when p_lite then jsonb_build_object('id', c.owner, 'nickname', public.warmth_link__name(c.owner)) else public.warmth_link__brief(p_me, c.owner) end;
    -- 像素身分證的證號：關掉「用 UID 找到我」的人不會送出去
    if c.look ->> 'theme' = 'idcard' and (lv = 2 or public.warmth_link__can(c.owner, 'uid')) then w := w || jsonb_build_object('uid', (select uid from public.warmth_link_profiles where id = c.owner)); end if;
  end if;
  return jsonb_build_object('id', c.id, 'rev', c.rev, 'purpose', c.purpose, 'title', c.title, 'data', case when p_lite then public.warmth_link__pc_lite(d) else d end, 'look', k, 'at', c.at, 'main', c.main)
    || case when w is null then '{}'::jsonb else jsonb_build_object('owner', w) end
    || case when lv = 2 then jsonb_build_object('mine', true, 'see', c.see, 'see_ids', to_jsonb(c.see_ids), 'alias', c.alias, 'code', c.code, 'made', c.made, 'hidden', c.hidden_at is not null,
        'keepers', (select count(*) from public.warmth_link_card_kept where card = c.id))
      when opened and (k #> '{opt,qr}' is not null or k -> 'layout' @> '[{"t":"qr"}]'::jsonb) then jsonb_build_object('code', c.code) else '{}'::jsonb end;
end $$;

create or replace function public.warmth_link__pc_snap(c public.warmth_link_cards, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', c.title, 'purpose', c.purpose, 'look', public.warmth_link__pc_lookfor(c.look, d, least(1, public.warmth_link__pc_level(c, p_me)), false), 'data', d)
  from (select public.warmth_link__pc_show(c, c.data, p_me, least(1, public.warmth_link__pc_level(c, p_me))) as d) z
$$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__pc_num', 'warmth_link__pc_hex', 'warmth_link__pc_shape', 'warmth_link__pc_css', 'warmth_link__pc_layout', 'warmth_link__pc_look',
    'warmth_link__pc_lookfor', 'warmth_link__pc_json', 'warmth_link__pc_snap']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

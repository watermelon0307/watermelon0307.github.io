-- 共同寵物、像素農場、共享空間（os/mini/pet、farm、nest）。
-- 一定要成立的事：
--   1. 飽足、心情、成長、親密、倉庫、收成只能由這裡的函式寫；觸發器擋掉用 warmth_link_mini_put 直接改數字。
--   2. 時間只看伺服器。不在的時候照樣長、照樣餓，但都有底線：寵物不會生病也不會死，作物不會枯。
--   3. 沒有隨機、沒有付費、沒有排行。找到小東西、換到東西都有寫得出來的條件。
-- 需要 20270407_warmth_link_mini。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 規則 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('pet',  'pet',   'any', 'any',    'lead',   'no', '{"like":{}}', false, false, 6,    300, 12000),
  ('pet',  'care',  'any', 'author', 'author', 'no', '{}',          false, false, 4000, 200, 600),     -- 誰做了什麼，留 16 天
  ('pet',  'day',   'any', 'any',    'lead',   'no', '{"like":{}}', false, false, 8000, 200, 6000),    -- 一天一頁的日記，一直留著
  ('farm', 'farm',  'any', 'any',    'lead',   'no', '{"like":{}}', false, false, 1,    300, 20000),
  ('farm', 'plot',  'any', 'any',    'lead',   'no', '{}',          false, false, 60,   100, 1000),
  ('farm', 'log',   'any', 'author', 'author', 'no', '{}',          false, false, 4000, 200, 600),
  ('nest', 'room',  'any', 'any',    'lead',   'no', '{"like":{},"here":{"size":200}}', false, true, 12, 500, 60000),
  ('nest', 'visit', 'any', 'author', 'lead',   'no', '{"like":{}}', false, false, 2000, 500, 600)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

-- 一個聊天室一塊田、一格一筆、一天一頁：同時按也不會變兩個
create unique index if not exists warmth_mini_items_farm on public.warmth_mini_items (room_id) where app = 'farm' and kind = 'farm' and not gone;
create unique index if not exists warmth_mini_items_plot on public.warmth_mini_items (room_id, slot) where app = 'farm' and kind = 'plot' and not gone;
create unique index if not exists warmth_mini_items_petday on public.warmth_mini_items (parent, slot) where app = 'pet' and kind = 'day' and not gone;

/* ---------- 小工具 ---------- */
create or replace function public.warmth_link__pets_ms(t timestamptz) returns bigint
language sql immutable set search_path = '' as $$ select floor(extract(epoch from t) * 1000)::bigint $$;

create or replace function public.warmth_link__pets_zone(p text) returns text
language plpgsql stable set search_path = '' as $$
begin
  if p ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+){1,2}$' then perform now() at time zone p; return p; end if;
  return 'Asia/Taipei';
exception when others then return 'Asia/Taipei';
end $$;

-- 物件裡的某個數字加減；變成 0 就拿掉那個鍵
create or replace function public.warmth_link__pets_add(j jsonb, k text, n integer) returns jsonb
language sql immutable set search_path = '' as $$
  select case when x.v > 0 then coalesce(j, '{}'::jsonb) || jsonb_build_object(k, x.v) else coalesce(j, '{}'::jsonb) - k end
    from (select coalesce((j ->> k)::integer, 0) + n v) x
$$;

/* ---------- 目錄（os/mini/pet-state.mjs、farm-data.mjs 有一樣的一份，測試會比對） ---------- */
create or replace function public.warmth_link__pet_coats(p text) returns integer
language sql immutable set search_path = '' as $$
  select x.n from (values ('cat', 4), ('dog', 4), ('rabbit', 4), ('fox', 3), ('hamster', 3), ('penguin', 3), ('dragon', 3), ('mist', 3)) x(k, n) where x.k = p
$$;
create or replace function public.warmth_link__pet_likes(p_sp text, p_food text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_food = any (case p_sp when 'cat' then array['fish', 'pudding'] when 'dog' then array['sweetpotato', 'biscuit'] when 'rabbit' then array['carrot', 'soup']
    when 'fox' then array['grape', 'jam'] when 'hamster' then array['sunflower', 'popcorn'] when 'penguin' then array['fish', 'melon']
    when 'dragon' then array['pumpkin', 'pudding'] when 'mist' then array['strawberry', 'jam'] end), false)
$$;
-- 吃了加多少 { 飽足, 心情 }；花不能吃
create or replace function public.warmth_link__pet_food(p text) returns integer[]
language sql immutable set search_path = '' as $$
  select case when p = 'meal' then array[34, 2]
    when p in ('biscuit', 'fish', 'jam', 'popcorn', 'pudding', 'soup') then array[14, 22]
    when p in ('turnip', 'carrot', 'potato', 'strawberry', 'tomato', 'eggplant', 'corn', 'melon', 'sunflower', 'sweetpotato', 'pumpkin', 'grape', 'spinach', 'daikon', 'cabbage') then array[26, 8] end
$$;
-- 能穿的東西：穿在哪、要多親密、要先找到什麼、是不是用收成換的
create or replace function public.warmth_link__pet_wear(p text, out slot text, out bond integer, out found text, out own boolean) returns record
language sql immutable set search_path = '' as $$
  select x.slot, x.bond, x.found, x.own from (values
    ('ribbon', 'head', 0, null, false), ('beret', 'head', 0, null, false), ('beanie', 'head', 40, null, false), ('nightcap', 'head', 80, null, false), ('crown', 'head', 160, null, false),
    ('wreath', 'head', 0, 'petal', false), ('party', 'head', 0, 'polaroid', false), ('straw', 'head', 0, null, true), ('pumpkinhat', 'head', 0, null, true), ('sunpin', 'head', 0, null, true),
    ('glasses', 'face', 20, null, false), ('shades', 'face', 110, null, false),
    ('scarf', 'neck', 0, null, false), ('bandana', 'neck', 30, null, false), ('bowtie', 'neck', 60, null, false), ('bell', 'neck', 0, 'bell', false),
    ('pack', 'back', 90, null, false), ('cape', 'back', 130, null, false), ('wings', 'back', 200, null, false)
  ) x(k, slot, bond, found, own) where x.k = p
$$;
-- 作物：幾小時熟、摘完再等幾小時（0＝要重種）、一格收幾個、哪幾個月能種、種子是不是本來就有
create or replace function public.warmth_link__farm_crop(p text, out hours numeric, out again numeric, out n integer, out months integer[], out free boolean) returns record
language sql immutable set search_path = '' as $$
  select x.hours, x.again, x.n, x.months, x.free from (values
    ('turnip', 4, 0, 1, array[3, 4, 5], true), ('carrot', 6, 0, 1, array[9, 10, 11, 12, 1, 2, 3, 4, 5], true), ('potato', 8, 0, 2, array[2, 3, 4, 5], false),
    ('strawberry', 12, 8, 2, array[12, 1, 2, 3, 4], false), ('tulip', 10, 0, 1, array[3, 4, 5], false),
    ('tomato', 10, 8, 2, array[6, 7, 8, 9], true), ('eggplant', 12, 8, 1, array[6, 7, 8, 9, 10, 11], true), ('corn', 16, 0, 2, array[6, 7, 8], false),
    ('melon', 24, 0, 1, array[6, 7, 8], false), ('sunflower', 14, 0, 1, array[6, 7, 8, 9], false),
    ('sweetpotato', 8, 0, 2, array[9, 10, 11], true), ('pumpkin', 24, 0, 1, array[9, 10, 11], false), ('grape', 16, 12, 2, array[8, 9, 10, 11], false),
    ('spinach', 4, 0, 1, array[12, 1, 2, 3], true), ('daikon', 8, 0, 1, array[11, 12, 1, 2], true), ('cabbage', 12, 0, 1, array[12, 1, 2, 3, 4], false), ('snowdrop', 14, 0, 1, array[12, 1, 2], false)
  ) x(k, hours, again, n, months, free) where x.k = p
$$;
-- 用收成換東西：seed＝學會種、food＝給寵物的點心、deco＝田邊的裝飾、home＝房間的家具、wear＝寵物的穿戴。most＝最多幾個
create or replace function public.warmth_link__farm_trade(p text, out what text, out k text, out n integer, out most integer, out need jsonb) returns record
language sql immutable set search_path = '' as $$
  select split_part(x.key, '-', 1), split_part(x.key, '-', 2), x.n, x.most, x.need::jsonb from (values
    ('seed-potato', 1, 1, '{"turnip":6}'), ('seed-tulip', 1, 1, '{"turnip":8}'), ('seed-strawberry', 1, 1, '{"carrot":8}'), ('seed-cabbage', 1, 1, '{"spinach":6}'), ('seed-snowdrop', 1, 1, '{"daikon":6}'),
    ('seed-corn', 1, 1, '{"tomato":8}'), ('seed-sunflower', 1, 1, '{"eggplant":6}'), ('seed-melon', 1, 1, '{"tomato":8,"eggplant":4}'), ('seed-pumpkin', 1, 1, '{"sweetpotato":8}'), ('seed-grape', 1, 1, '{"eggplant":8}'),
    ('food-biscuit', 2, 99, '{"carrot":2}'), ('food-fish', 2, 99, '{"daikon":2}'), ('food-soup', 2, 99, '{"cabbage":1,"carrot":1}'), ('food-jam', 2, 99, '{"strawberry":3}'),
    ('food-popcorn', 2, 99, '{"corn":2}'), ('food-pudding', 2, 99, '{"pumpkin":1}'),
    ('deco-scarecrow', 1, 1, '{"carrot":10}'), ('deco-mailbox', 1, 1, '{"spinach":10}'), ('deco-bench', 1, 1, '{"daikon":12}'), ('deco-snowman', 1, 1, '{"snowdrop":6}'), ('deco-lantern', 1, 1, '{"cabbage":8}'),
    ('deco-well', 1, 1, '{"potato":14}'), ('deco-flowerbed', 1, 1, '{"tulip":8}'), ('deco-birdhouse', 1, 1, '{"eggplant":12}'), ('deco-mill', 1, 1, '{"corn":16}'), ('deco-pond', 1, 1, '{"melon":6}'),
    ('deco-hive', 1, 1, '{"sunflower":8}'), ('deco-cart', 1, 1, '{"sweetpotato":14}'), ('deco-swing', 1, 1, '{"grape":12}'), ('deco-jack', 1, 1, '{"pumpkin":4}'),
    ('home-haystool', 1, 4, '{"carrot":6}'), ('home-cratecase', 1, 2, '{"turnip":10}'), ('home-daikonpillow', 1, 4, '{"daikon":8}'), ('home-berrypouf', 1, 4, '{"strawberry":8}'), ('home-cabbagebed', 1, 2, '{"cabbage":6}'),
    ('home-snowglobe', 1, 2, '{"snowdrop":5}'), ('home-tulipwreath', 1, 2, '{"tulip":6}'), ('home-cornlamp', 1, 2, '{"corn":10}'), ('home-melonrug', 1, 2, '{"melon":4}'), ('home-sunpot', 1, 2, '{"sunflower":5}'),
    ('home-pumpkinseat', 1, 4, '{"pumpkin":4}'), ('home-grapelights', 1, 2, '{"grape":8}'),
    ('wear-straw', 1, 1, '{"spinach":8}'), ('wear-sunpin', 1, 1, '{"sunflower":3}'), ('wear-pumpkinhat', 1, 1, '{"pumpkin":2}')
  ) x(key, n, most, need) where x.key = p
$$;

/* ---------- 只有這裡能改數字 ---------- */
-- 家具最多 90 件，每件的位置、方向要是合理的數字；用收成換的家具，換到幾件才能擺幾件
create or replace function public.warmth_link__nest_check(p_room uuid, d jsonb) returns void
language plpgsql stable security definer set search_path = '' as $$
declare n integer; bad integer; own jsonb; k_ text; c integer;
begin
  select count(*), count(*) filter (where jsonb_typeof(e.value) <> 'object' or coalesce(e.value ->> 'k', '') !~ '^[a-z][a-z0-9]{1,23}$' or octet_length(e.value::text) > 400
      or coalesce(e.value ->> 'x', '') !~ '^-?[0-9]{1,3}(\.[0-9]+)?$' or coalesce(e.value ->> 'y', '') !~ '^-?[0-9]{1,3}(\.[0-9]+)?$' or coalesce(e.value ->> 'r', '0') !~ '^[0-3]$')
    into n, bad from jsonb_each(d) e where e.key like 'f\_%';
  if n > 90 then raise exception 'LINK_LIMIT: 一間房間最多放 90 件'; end if;
  if bad > 0 then raise exception 'LINK_BAD: 有一件家具的位置不對'; end if;
  select data -> 'own' into own from public.warmth_mini_items where room_id = p_room and app = 'farm' and kind = 'farm' and not gone;
  for k_, c in select e.value ->> 'k', count(*) from jsonb_each(d) e where e.key like 'f\_%' group by 1 loop
    if (select x.need from public.warmth_link__farm_trade('home-' || k_) x) is not null and c > coalesce((own ->> k_)::integer, 0) then raise exception 'LINK_FORBIDDEN: 這件家具要先在農場換到'; end if;
  end loop;
end $$;

create or replace function public.warmth_link__pets_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if coalesce(current_setting('warmth.pets', true), '') = 'on' then return new; end if;   -- 這個檔案自己的函式在寫；瀏覽器設不了這個值
  if new.app = 'nest' then
    if new.kind = 'room' and not new.gone and (tg_op = 'INSERT' or new.data is distinct from old.data or old.gone) then perform public.warmth_link__nest_check(new.room_id, new.data); end if;
    return new;
  end if;
  if tg_op = 'INSERT' then raise exception 'LINK_PROTECTED: 這裡的內容由伺服器記錄，不能直接新增'; end if;
  if (new.data, new.state, new.slot, new.parent, new.due, new.opens, new.duty, new.pos, new.vault) is distinct from (old.data, old.state, old.slot, old.parent, old.due, old.opens, old.duty, old.pos, old.vault)
    or (new.title is distinct from old.title and new.kind not in ('pet', 'farm')) or (new.body is distinct from old.body and new.body <> '') then
    raise exception 'LINK_PROTECTED: 這些數字由伺服器計算，不能直接改';
  end if;
  if new.kind = 'pet' and new.title is distinct from old.title and char_length(new.title) not between 1 and 12 then raise exception 'LINK_BAD: 名字要 1 到 12 個字'; end if;
  if new.kind = 'farm' and char_length(new.title) > 12 then raise exception 'LINK_BAD: 名字最多 12 個字'; end if;
  if new.app = 'farm' and new.kind in ('farm', 'plot') and new.gone and not old.gone then raise exception 'LINK_PROTECTED: 田是大家的，不能刪掉'; end if;
  if new.kind = 'pet' and old.gone and not new.gone and (select count(*) from public.warmth_mini_items where room_id = new.room_id and app = 'pet' and kind = 'pet' and not gone) >= 6 then
    raise exception 'LINK_LIMIT: 這裡已經有 6 隻了'; end if;
  return new;
end $$;
drop trigger if exists warmth_mini_pets on public.warmth_mini_items;
create trigger warmth_mini_pets before insert or update on public.warmth_mini_items for each row when (new.app in ('pet', 'farm', 'nest')) execute function public.warmth_link__pets_guard();

/* ---------- 共同寵物 ---------- */
-- 現在的狀態：存下來的數字減掉過了多久。再久沒來也只會停在底線
create or replace function public.warmth_link__pet_now(d jsonb, p_at bigint, out full_ numeric, out joy_ numeric, out clean_ numeric) returns record
language sql immutable set search_path = '' as $$
  select greatest(8, round((d ->> 'full')::numeric - x.h * 2, 1)), greatest(12, round((d ->> 'joy')::numeric - x.h * 1.5, 1)), greatest(10, round((d ->> 'clean')::numeric - x.h * 0.9, 1))
    from (select greatest(0, p_at - (d ->> 'at')::numeric) / 3600000 h) x
$$;

create or replace function public.warmth_link_pet_adopt(p_room uuid, p_id uuid, p_name text, p_sp text, p_coat integer default 0, p_zone text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); i public.warmth_mini_items; v bigint; now_ timestamptz := clock_timestamp(); t bigint := public.warmth_link__pets_ms(now_);
  name_ text := public.warmth_link__line(p_name, 13); z text := public.warmth_link__pets_zone(p_zone); today text := to_char(now_ at time zone z, 'YYYY-MM-DD'); did uuid := gen_random_uuid();
begin
  if p_id is null or char_length(name_) not between 1 and 12 then raise exception 'LINK_BAD: 名字要 1 到 12 個字'; end if;
  if p_coat is null or p_coat < 0 or p_coat >= coalesce(public.warmth_link__pet_coats(p_sp), 0) then raise exception 'LINK_BAD: 這個版本還沒有這種寵物'; end if;
  perform public.warmth_link__safe(name_);
  perform public.warmth_link__hit(me, 'pet_adopt', 20, interval '1 hour', '領養得太快了，晚點再來');
  v := public.warmth_link__mini_rev(rid);
  select * into i from public.warmth_mini_items where id = p_id;
  if i.id is not null then
    if i.room_id <> rid or i.app <> 'pet' then raise exception 'LINK_FORBIDDEN: 這個東西不屬於這裡'; end if;
    return jsonb_build_object('items', jsonb_build_array(public.warmth_link__mini_json(i, me)));   -- 重送同一次領養
  end if;
  if (select count(*) from public.warmth_mini_items where room_id = rid and app = 'pet' and kind = 'pet' and not gone) >= 6 then raise exception 'LINK_LIMIT: 這裡已經有 6 隻了'; end if;
  perform set_config('warmth.pets', 'on', true);
  -- 寵物是大家的：不寫 author，領養的人註銷了牠也還在
  insert into public.warmth_mini_items(id, room_id, app, kind, title, data, pos, rev, ver, made, changed, editor) values (p_id, rid, 'pet', 'pet', name_,
    jsonb_build_object('sp', p_sp, 'coat', p_coat, 'tz', z, 'born', t, 'from', me, 'full', 60, 'joy', 70, 'clean', 80, 'at', t, 'bond', 0, 'stage', 0, 'turns', 0, 'both', 0, 'streak', 0, 'best', 0, 'acts', 0, 'patted', 0,
      'found', '{}'::jsonb, 'wear', '{}'::jsonb), t, v, 1, now_, now_, me);
  insert into public.warmth_mini_items(id, room_id, app, kind, parent, slot, data, pos, rev, ver, made, changed, editor) values (did, rid, 'pet', 'day', p_id, today, jsonb_build_object('came', me, 'first', t, 'last', t), t, v, 1, now_, now_, me);
  perform set_config('warmth.pets', '', true);
  insert into public.warmth_mini_apps(room_id, app, adder, pos) values (rid, 'pet', me, (select count(*) from public.warmth_mini_apps where room_id = rid)) on conflict do nothing;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('items', (select jsonb_agg(public.warmth_link__mini_json(x, me)) from public.warmth_mini_items x where x.id in (p_id, did)));
end $$;

-- 餵、玩、洗、摸。牠現在不需要的不算數（done:false），不扣東西也不加親密
create or replace function public.warmth_link_pet_care(p_pet uuid, p_act text, p_food text default null, p_n integer default 1) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; f public.warmth_mini_items; y public.warmth_mini_items; rid uuid; v bigint; now_ timestamptz := clock_timestamp(); t bigint := public.warmth_link__pets_ms(now_);
  d jsonb; s record; w jsonb; mine jsonb; full_ numeric; joy_ numeric; clean_ numeric; eff integer[]; why text; food text := coalesce(nullif(p_food, ''), 'meal'); n_ integer := least(greatest(coalesce(p_n, 1), 1), 30);
  here_ timestamp; today text; hour_ integer; month_ integer; gain integer := 0; turn_ boolean := false; both_ boolean := false; liked boolean := false; away numeric; streak integer; bond_ integer; stage_ integer; age numeric; new_ text; ids uuid[]; cid uuid;
begin
  if p_act is null or p_act not in ('feed', 'play', 'wash', 'pat') then raise exception 'LINK_BAD: 沒有這個動作'; end if;
  select * into i from public.warmth_mini_items where id = p_pet and app = 'pet' and kind = 'pet' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 牠已經不在這裡了'; end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  perform public.warmth_link__hit(me, 'pet', 90, interval '1 minute', '慢慢來，牠不會跑掉');
  v := public.warmth_link__mini_rev(rid);
  select * into i from public.warmth_mini_items where id = p_pet and not gone for update;
  if i.id is null then raise exception 'LINK_GONE: 牠已經不在這裡了'; end if;
  d := i.data; select * into s from public.warmth_link__pet_now(d, t);
  full_ := s.full_; joy_ := s.joy_; clean_ := s.clean_;
  why := case when p_act = 'feed' and full_ > 90 then 'full' when p_act = 'play' and joy_ > 94 then 'calm' when p_act = 'wash' and clean_ > 90 then 'clean' end;
  if why is not null then return jsonb_build_object('done', false, 'why', why, 'items', jsonb_build_array(public.warmth_link__mini_json(i, me))); end if;
  here_ := now_ at time zone (d ->> 'tz'); today := to_char(here_, 'YYYY-MM-DD'); hour_ := extract(hour from here_); month_ := extract(month from here_);
  away := case when d #>> '{last,at}' is not null then (t - (d #>> '{last,at}')::numeric) / 3600000 else 0 end; ids := array[i.id];
  perform set_config('warmth.pets', 'on', true);

  if p_act = 'feed' then
    eff := public.warmth_link__pet_food(food);
    if eff is null then raise exception 'LINK_BAD: 牠不吃這個'; end if;
    if food <> 'meal' then
      select * into f from public.warmth_mini_items where room_id = rid and app = 'farm' and kind = 'farm' and not gone for update;
      if coalesce((f.data -> 'barn' ->> food)::integer, 0) < 1 then raise exception 'LINK_LIMIT: 倉庫裡沒有了'; end if;
      update public.warmth_mini_items set data = jsonb_set(data, '{barn}', public.warmth_link__pets_add(data -> 'barn', food, -1)), rev = v, ver = ver + 1, changed = now_, editor = me where id = f.id;
      ids := ids || f.id;
    end if;
    liked := public.warmth_link__pet_likes(d ->> 'sp', food);
    full_ := least(100, full_ + eff[1]); joy_ := least(100, joy_ + eff[2] + case when liked then 10 else 0 end); gain := case when liked then 5 else 3 end;
  elsif p_act = 'play' then joy_ := least(100, joy_ + 28); full_ := greatest(8, full_ - 5); clean_ := greatest(10, clean_ - 4); gain := 3;
  elsif p_act = 'wash' then clean_ := 100; gain := 3;
  else
    joy_ := least(100, joy_ + least(6, n_));   -- 摸多少次都可以，親密半小時算一次
    if t - coalesce((d -> 'pats' ->> me::text)::bigint, 0) > 1800000 then gain := 1; d := jsonb_set(d, '{pats}', coalesce(d -> 'pats', '{}'::jsonb) || jsonb_build_object(me::text, t)); end if;
  end if;

  -- 輪流：上一次照顧（不算摸）的是別人，多一點親密
  if p_act <> 'pat' then
    if d ->> 'turn' is not null and d ->> 'turn' <> me::text then turn_ := true; gain := gain + 2; end if;
    d := d || jsonb_build_object('turn', me, 'turns', (d ->> 'turns')::integer + turn_::integer);
  end if;

  -- 今天這一頁
  select * into y from public.warmth_mini_items where parent = i.id and app = 'pet' and kind = 'day' and slot = today and not gone for update;
  w := coalesce(y.data, jsonb_build_object('first', t)); mine := coalesce(w -> 'who' -> (me::text), '{}'::jsonb);
  if mine = '{}'::jsonb and jsonb_typeof(w -> 'who') = 'object' and not coalesce((w ->> 'both')::boolean, false) then both_ := true; gain := gain + 4; w := w || '{"both":true}'; end if;
  mine := public.warmth_link__pets_add(mine, p_act, case when p_act = 'pat' then n_ else 1 end);
  w := w || jsonb_build_object('who', coalesce(w -> 'who', '{}'::jsonb) || jsonb_build_object(me::text, mine), 'last', t);
  if p_act = 'feed' then w := w || jsonb_build_object('food', public.warmth_link__pets_add(w -> 'food', food, 1)); end if;
  if away >= 30 then w := w || jsonb_build_object('away', round(away)); end if;
  streak := case d ->> 'day' when today then (d ->> 'streak')::integer when to_char(here_ - interval '1 day', 'YYYY-MM-DD') then (d ->> 'streak')::integer + 1 else 1 end;

  bond_ := (d ->> 'bond')::integer + gain; age := (t - (d ->> 'born')::numeric) / 86400000; stage_ := (d ->> 'stage')::integer;
  if stage_ = 0 and bond_ >= 40 and age >= 2 then stage_ := 1; elsif stage_ = 1 and bond_ >= 160 and age >= 10 then stage_ := 2; end if;
  if stage_ <> (d ->> 'stage')::integer then w := w || jsonb_build_object('grew', stage_); d := d || jsonb_build_object('grew', coalesce(d -> 'grew', '{}'::jsonb) || jsonb_build_object(stage_::text, t)); end if;

  d := d || jsonb_build_object('full', full_, 'joy', joy_, 'clean', clean_, 'at', t, 'bond', bond_, 'stage', stage_, 'last', jsonb_build_object('p', me, 'a', p_act, 'at', t), 'day', today,
    'streak', streak, 'best', greatest(streak, (d ->> 'best')::integer), 'both', (d ->> 'both')::integer + both_::integer, 'acts', (d ->> 'acts')::integer + 1, 'patted', (d ->> 'patted')::integer + case when p_act = 'pat' then n_ else 0 end);

  -- 牠找到的小東西：一次最多一樣，會錯過的條件排前面
  select x.k into new_ from (values
      (1, 'letter', away >= 72), (2, 'moon', hour_ between 0 and 3), (3, 'dew', hour_ between 5 and 6), (4, 'fav', liked), (5, 'seed', p_act = 'feed' and food <> 'meal'), (6, 'crumb', p_act = 'feed'), (7, 'thread', p_act = 'play'), (8, 'bubble', p_act = 'wash'),
      (9, 'ring', stage_ = 2), (10, 'button', (d ->> 'both')::integer >= 1), (11, 'marble', streak >= 3), (12, 'shell', streak >= 7), (13, 'bell', streak >= 14), (14, 'star', (d ->> 'turns')::integer >= 10), (15, 'stone', (d ->> 'turns')::integer >= 30),
      (16, 'coin', bond_ >= 100), (17, 'polaroid', age >= 30), (18, 'cake', age >= 365), (19, 'feather', (d ->> 'patted')::integer >= 30),
      (20, 'petal', month_ in (3, 4, 5) and age >= 1), (21, 'wave', month_ in (6, 7, 8) and age >= 1), (22, 'maple', month_ in (9, 10, 11) and age >= 1), (23, 'snow', month_ in (12, 1, 2) and age >= 1),
      (24, 'key', age >= 1 and exists (select from public.warmth_mini_items h where h.room_id = rid and h.app = 'nest' and h.kind = 'room' and not h.gone and (select count(*) from jsonb_object_keys(h.data) q where q like 'f\_%') >= 10))
    ) x(o, k, ok) where x.ok and not (d -> 'found' ? x.k) order by x.o limit 1;
  if new_ is not null then
    d := jsonb_set(d, '{found}', (d -> 'found') || jsonb_build_object(new_, jsonb_build_array(t, me)));
    w := w || jsonb_build_object('found', coalesce(w -> 'found', '[]'::jsonb) || to_jsonb(new_));
  end if;

  update public.warmth_mini_items set data = d, rev = v, ver = ver + 1, changed = now_, editor = me where id = i.id;
  if y.id is null then
    y.id := gen_random_uuid();
    insert into public.warmth_mini_items(id, room_id, app, kind, parent, slot, data, pos, rev, ver, made, changed, editor) values (y.id, rid, 'pet', 'day', i.id, today, w, t, v, 1, now_, now_, me);
  else update public.warmth_mini_items set data = w, rev = v, ver = ver + 1, changed = now_, editor = me where id = y.id; end if;

  -- 一筆一筆的紀錄：連續摸牠算同一筆；超過 16 天的收掉（日記還在）
  if p_act = 'pat' then
    update public.warmth_mini_items set data = public.warmth_link__pets_add(data, 'n', n_), rev = v, ver = ver + 1, changed = now_
      where id = (select id from public.warmth_mini_items where parent = i.id and kind = 'care' and slot = 'pat' and author = me and not gone and made > now_ - interval '15 minutes' order by made desc limit 1) returning id into cid;
  end if;
  if cid is null then
    cid := gen_random_uuid();
    insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, slot, data, pos, rev, ver, made, changed, editor) values (cid, rid, 'pet', 'care', me, i.id, p_act,
      jsonb_strip_nulls(jsonb_build_object('n', case when p_act = 'pat' then n_ else 1 end, 'food', case when p_act = 'feed' and food <> 'meal' then food end)), t, v, 1, now_, now_, me);
  end if;
  update public.warmth_mini_items set gone = true, rev = v, changed = now_ where parent = i.id and kind = 'care' and not gone and made < now_ - interval '16 days';
  perform set_config('warmth.pets', '', true);
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_strip_nulls(jsonb_build_object('done', true, 'gain', gain, 'turn', turn_, 'both', both_, 'liked', liked, 'found', new_, 'grew', case when w ? 'grew' and stage_ <> (i.data ->> 'stage')::integer then stage_ end, 'away', case when away >= 30 then round(away) end,
    'items', (select jsonb_agg(public.warmth_link__mini_json(x, me)) from public.warmth_mini_items x where x.id = any (ids || y.id || cid))));
end $$;

-- 換裝。p_key 空的＝脫掉
create or replace function public.warmth_link_pet_wear(p_pet uuid, p_slot text, p_key text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; c record; rid uuid; v bigint; w jsonb;
begin
  if p_slot is null or p_slot not in ('head', 'face', 'neck', 'back') then raise exception 'LINK_BAD: 不能穿在這裡'; end if;
  select * into i from public.warmth_mini_items where id = p_pet and app = 'pet' and kind = 'pet' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 牠已經不在這裡了'; end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  perform public.warmth_link__hit(me, 'pet', 90, interval '1 minute', '慢慢來，牠不會跑掉');
  v := public.warmth_link__mini_rev(rid);
  select * into i from public.warmth_mini_items where id = p_pet and not gone for update;
  if i.id is null then raise exception 'LINK_GONE: 牠已經不在這裡了'; end if;
  w := coalesce(i.data -> 'wear', '{}'::jsonb) - p_slot;
  if p_key is not null then
    select * into c from public.warmth_link__pet_wear(p_key);
    if c.slot is distinct from p_slot then raise exception 'LINK_BAD: 不能穿在這裡'; end if;
    if (i.data ->> 'bond')::integer < c.bond or (c.found is not null and not (i.data -> 'found' ? c.found))
      or (c.own and not exists (select from public.warmth_mini_items where room_id = rid and app = 'farm' and kind = 'farm' and not gone and (data -> 'own' ->> p_key)::integer > 0)) then raise exception 'LINK_FORBIDDEN: 這件還沒有拿到'; end if;
    w := w || jsonb_build_object(p_slot, p_key);
  end if;
  perform set_config('warmth.pets', 'on', true);
  update public.warmth_mini_items set data = jsonb_set(data, '{wear}', w), rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me where id = i.id returning * into i;
  perform set_config('warmth.pets', '', true);
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('items', jsonb_build_array(public.warmth_link__mini_json(i, me)));
end $$;

/* ---------- 像素農場 ---------- */
create or replace function public.warmth_link_farm_start(p_room uuid, p_zone text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); f public.warmth_mini_items; v bigint; now_ timestamptz := clock_timestamp(); t bigint := public.warmth_link__pets_ms(now_);
begin
  perform public.warmth_link__hit(me, 'farm', 120, interval '1 minute', '動得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  select * into f from public.warmth_mini_items where room_id = rid and app = 'farm' and kind = 'farm' and not gone;
  if f.id is null then
    perform set_config('warmth.pets', 'on', true);
    insert into public.warmth_mini_items(id, room_id, app, kind, data, pos, rev, ver, made, changed, editor) values (gen_random_uuid(), rid, 'farm', 'farm',
      jsonb_build_object('tz', public.warmth_link__pets_zone(p_zone), 'since', t, 'from', me, 'size', 12, 'got', 0, 'barn', '{}'::jsonb, 'know', '{}'::jsonb, 'own', '{}'::jsonb, 'place', '{}'::jsonb, 'sum', '{}'::jsonb), t, v, 1, now_, now_, me) returning * into f;
    perform set_config('warmth.pets', '', true);
    insert into public.warmth_mini_apps(room_id, app, adder, pos) values (rid, 'farm', me, (select count(*) from public.warmth_mini_apps where room_id = rid)) on conflict do nothing;
    perform public.warmth_link__mini_wake(rid, me);
  end if;
  return jsonb_build_object('items', jsonb_build_array(public.warmth_link__mini_json(f, me)));
end $$;

-- 長了多久（毫秒）：澆過水的那段算兩倍
create or replace function public.warmth_link__farm_grown(d jsonb, p_at bigint) returns bigint
language sql immutable set search_path = '' as $$
  select (d ->> 'base')::bigint + greatest(0, p_at - x.a) + greatest(0, least(p_at, (d ->> 'wet')::bigint) - x.a) from (select (d ->> 'at')::bigint a) x
$$;

-- 一次可以做很多格。做不了的格子跳過，回傳真的做了哪幾格
create or replace function public.warmth_link_farm_work(p_room uuid, p_act text, p_cells integer[], p_crop text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); f public.warmth_mini_items; p public.warmth_mini_items; v bigint; now_ timestamptz := clock_timestamp(); t bigint := public.warmth_link__pets_ms(now_);
  d jsonb; c record; q jsonb; cell integer; did integer[] := '{}'; ids uuid[] := '{}'; got jsonb := '{}'; extra integer := 0; month_ integer; size_ integer; k text; n_ integer; st text; old_ integer; lid uuid; lead_ boolean;
begin
  if p_act is null or p_act not in ('till', 'plant', 'water', 'pick', 'clear') then raise exception 'LINK_BAD: 沒有這個動作'; end if;
  if coalesce(cardinality(p_cells), 0) not between 1 and 60 then raise exception 'LINK_BAD: 沒有選到田'; end if;
  perform public.warmth_link__hit(me, 'farm', 120, interval '1 minute', '動得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);   -- 同一個聊天室的寫入在這裡排隊：兩個人同時收同一格，只有一個收得到
  select * into f from public.warmth_mini_items where room_id = rid and app = 'farm' and kind = 'farm' and not gone for update;
  if f.id is null then raise exception 'LINK_GONE: 這裡還沒有田'; end if;
  d := f.data; size_ := (d ->> 'size')::integer; month_ := extract(month from now_ at time zone (d ->> 'tz')); lead_ := public.warmth_link__lead(rid, me);
  if p_act = 'plant' then
    select * into c from public.warmth_link__farm_crop(p_crop);
    if c.hours is null then raise exception 'LINK_BAD: 這個版本還沒有這種作物'; end if;
    if not (month_ = any (c.months)) then raise exception 'LINK_BAD: 這個季節種不起來'; end if;
    if not c.free and not (d -> 'know' ? p_crop) then raise exception 'LINK_FORBIDDEN: 還沒有這種種子'; end if;
  end if;
  perform set_config('warmth.pets', 'on', true);
  for cell in select distinct x from unnest(p_cells) x where x >= 0 and x < size_ order by x loop
    p := null; select * into p from public.warmth_mini_items where room_id = rid and app = 'farm' and kind = 'plot' and slot = cell::text and not gone for update;
    q := coalesce(p.data, '{}'::jsonb); st := coalesce(p.state, '');
    if p_act = 'till' then
      if st <> '' then continue; end if;
      st := 'till'; q := '{}';
    elsif p_act = 'plant' then
      if st <> 'till' then continue; end if;
      st := 'grow'; q := jsonb_build_object('crop', p_crop, 'at', t, 'base', 0, 'wet', 0, 'by', me);
      if c.again > 0 then q := q || '{"left":3}'; end if;
    elsif st <> 'grow' then continue;
    else
      k := q ->> 'crop'; select * into c from public.warmth_link__farm_crop(k);
      if p_act = 'water' then
        if public.warmth_link__farm_grown(q, t) >= c.hours * 3600000 or (q ->> 'wet')::bigint - t > 10800000 then continue; end if;   -- 熟了、或還很濕，就不用澆
        q := q || jsonb_build_object('base', public.warmth_link__farm_grown(q, t), 'at', t, 'wet', t + 21600000);
        if q ->> 'by' <> me::text and q ->> 'help' is null then q := q || jsonb_build_object('help', me); end if;
      elsif p_act = 'pick' then
        if public.warmth_link__farm_grown(q, t) < c.hours * 3600000 then continue; end if;
        n_ := c.n + (q ? 'help')::integer; extra := extra + (q ? 'help')::integer;   -- 有人幫忙澆過水，多收一個
        got := public.warmth_link__pets_add(got, k, n_);
        if c.again > 0 and coalesce((q ->> 'left')::integer, 0) > 0 then
          q := (q - 'help') || jsonb_build_object('base', ((c.hours - c.again) * 3600000)::bigint, 'at', t, 'wet', 0, 'left', (q ->> 'left')::integer - 1);
        else st := 'till'; q := '{}'; end if;
      else
        if q ->> 'by' <> me::text and not lead_ then continue; end if;   -- 別人種的，只有本人和管理者能鏟掉
        st := 'till'; q := '{}';
      end if;
    end if;
    if p.id is null then
      p.id := gen_random_uuid();
      insert into public.warmth_mini_items(id, room_id, app, kind, parent, slot, state, data, pos, rev, ver, made, changed, editor) values (p.id, rid, 'farm', 'plot', f.id, cell::text, st, q, cell, v, 1, now_, now_, me);
    else update public.warmth_mini_items set state = st, data = q, rev = v, ver = ver + 1, changed = now_, editor = me where id = p.id; end if;
    did := did || cell; ids := ids || p.id;
  end loop;
  if cardinality(did) = 0 then perform set_config('warmth.pets', '', true);
    return jsonb_build_object('did', '[]'::jsonb, 'items', (select coalesce(jsonb_agg(public.warmth_link__mini_json(x, me)), '[]'::jsonb) from public.warmth_mini_items x where x.room_id = rid and x.app = 'farm' and x.kind = 'plot' and not x.gone and x.slot = any (p_cells::text[])));
  end if;

  if p_act = 'pick' then
    old_ := size_;
    for k, n_ in select key, value::text::integer from jsonb_each(got) loop
      d := d || jsonb_build_object('barn', public.warmth_link__pets_add(d -> 'barn', k, n_), 'sum', public.warmth_link__pets_add(d -> 'sum', k, n_), 'got', (d ->> 'got')::integer + n_);
    end loop;
    n_ := (d ->> 'got')::integer; size_ := 12 + 6 * ((n_ >= 10)::integer + (n_ >= 30)::integer + (n_ >= 60)::integer + (n_ >= 100)::integer);   -- 收得多，田就會變大
    d := d || jsonb_build_object('size', greatest(old_, size_));
    update public.warmth_mini_items set data = d, rev = v, ver = ver + 1, changed = now_, editor = me where id = f.id;
    ids := ids || f.id;
  end if;
  -- 一小時內做同一件事算一筆；超過 16 天的收掉
  update public.warmth_mini_items set data = data || jsonb_build_object('n', (data ->> 'n')::integer + cardinality(did)), rev = v, ver = ver + 1, changed = now_
    where id = (select id from public.warmth_mini_items where room_id = rid and app = 'farm' and kind = 'log' and slot = p_act and author = me and not gone and made > now_ - interval '1 hour' order by made desc limit 1) returning id into lid;
  if lid is null then
    lid := gen_random_uuid();
    insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, slot, data, pos, rev, ver, made, changed, editor) values (lid, rid, 'farm', 'log', me, f.id, p_act, jsonb_strip_nulls(jsonb_build_object('n', cardinality(did), 'crop', coalesce(p_crop, k))), t, v, 1, now_, now_, me);
  end if;
  update public.warmth_mini_items set gone = true, rev = v, changed = now_ where parent = f.id and kind = 'log' and not gone and made < now_ - interval '16 days';
  perform set_config('warmth.pets', '', true);
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_strip_nulls(jsonb_build_object('did', to_jsonb(did), 'got', case when p_act = 'pick' then got end, 'extra', nullif(extra, 0), 'wider', case when p_act = 'pick' and size_ > old_ then size_ end,
    'items', (select jsonb_agg(public.warmth_link__mini_json(x, me)) from public.warmth_mini_items x where x.id = any (ids || lid))));
end $$;

-- 用收成換東西
create or replace function public.warmth_link_farm_trade(p_room uuid, p_key text, p_n integer default 1) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); f public.warmth_mini_items; c record; d jsonb; v bigint; k_ text; n_ integer; times integer := coalesce(p_n, 1); have integer; box text;
begin
  select * into c from public.warmth_link__farm_trade(p_key);
  if c.need is null then raise exception 'LINK_BAD: 這個版本還沒有這個東西'; end if;
  if times not between 1 and 20 then raise exception 'LINK_BAD: 一次最多換 20 份'; end if;
  perform public.warmth_link__hit(me, 'farm', 120, interval '1 minute', '動得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  select * into f from public.warmth_mini_items where room_id = rid and app = 'farm' and kind = 'farm' and not gone for update;
  if f.id is null then raise exception 'LINK_GONE: 這裡還沒有田'; end if;
  d := f.data; box := case c.what when 'food' then 'barn' else 'own' end;
  have := case when c.what = 'seed' then (d -> 'know' ? c.k)::integer else coalesce((d -> box ->> c.k)::integer, 0) end;
  if have + c.n * times > c.most then raise exception 'LINK_LIMIT: %', case when c.what = 'seed' then '這種已經會種了' when c.what = 'food' then '放不下了，先餵一點' else '已經有了' end; end if;
  for k_, n_ in select key, value::text::integer * times from jsonb_each(c.need) loop
    if coalesce((d -> 'barn' ->> k_)::integer, 0) < n_ then raise exception 'LINK_LIMIT: 收成還不夠'; end if;
    d := jsonb_set(d, '{barn}', public.warmth_link__pets_add(d -> 'barn', k_, -n_));
  end loop;
  if c.what = 'seed' then d := jsonb_set(d, '{know}', (d -> 'know') || jsonb_build_object(c.k, public.warmth_link__pets_ms(clock_timestamp())));
  else d := jsonb_set(d, array[box], public.warmth_link__pets_add(d -> box, c.k, c.n * times)); end if;
  perform set_config('warmth.pets', 'on', true);
  update public.warmth_mini_items set data = d, rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me where id = f.id returning * into f;
  perform set_config('warmth.pets', '', true);
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('items', jsonb_build_array(public.warmth_link__mini_json(f, me)));
end $$;

-- 田邊的位置放哪個裝飾。同一個只能放一個地方；p_key 空的＝收起來
create or replace function public.warmth_link_farm_place(p_room uuid, p_spot integer, p_key text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); f public.warmth_mini_items; pl jsonb; v bigint;
begin
  if p_spot is null or p_spot not between 0 and 11 then raise exception 'LINK_BAD: 這裡不能放'; end if;
  perform public.warmth_link__hit(me, 'farm', 120, interval '1 minute', '動得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  select * into f from public.warmth_mini_items where room_id = rid and app = 'farm' and kind = 'farm' and not gone for update;
  if f.id is null then raise exception 'LINK_GONE: 這裡還沒有田'; end if;
  if p_key is not null and ((select x.need from public.warmth_link__farm_trade('deco-' || p_key) x) is null or coalesce((f.data -> 'own' ->> p_key)::integer, 0) < 1) then raise exception 'LINK_FORBIDDEN: 還沒有這個裝飾'; end if;
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into pl from jsonb_each(f.data -> 'place') where key <> p_spot::text and value #>> '{}' is distinct from p_key;
  if p_key is not null then pl := pl || jsonb_build_object(p_spot::text, p_key); end if;
  perform set_config('warmth.pets', 'on', true);
  update public.warmth_mini_items set data = jsonb_set(data, '{place}', pl), rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me where id = f.id returning * into f;
  perform set_config('warmth.pets', '', true);
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('items', jsonb_build_array(public.warmth_link__mini_json(f, me)));
end $$;

/* ---------- 匯出 ---------- */
-- 我照顧過的寵物（每天做了什麼）、我在農場做的事。不含別人做了什麼
create or replace function public.warmth_link__export_pets(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pets', (select coalesce(jsonb_agg(jsonb_build_object('room', i.room_id, 'name', i.title, 'kind', i.data ->> 'sp', 'since', i.made, 'bond', (i.data ->> 'bond')::integer,
        'days', (select coalesce(jsonb_object_agg(y.slot, y.data -> 'who' -> (p_me::text)), '{}'::jsonb) from public.warmth_mini_items y where y.parent = i.id and y.kind = 'day' and not y.gone and y.data -> 'who' ? p_me::text)) order by i.made), '[]'::jsonb)
      from public.warmth_mini_items i join public.warmth_link_members m on m.room_id = i.room_id and m.user_id = p_me where i.app = 'pet' and i.kind = 'pet' and not i.gone),
    'farm', (select coalesce(jsonb_agg(jsonb_build_object('room', l.room_id, 'did', l.slot, 'n', l.data -> 'n', 'at', l.made) order by l.made), '[]'::jsonb) from public.warmth_mini_items l where l.app = 'farm' and l.kind = 'log' and l.author = p_me and not l.gone))
$$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__pets_ms', 'warmth_link__pets_zone', 'warmth_link__pets_add', 'warmth_link__pet_coats', 'warmth_link__pet_likes',
    'warmth_link__pet_food', 'warmth_link__pet_wear', 'warmth_link__farm_crop', 'warmth_link__farm_trade', 'warmth_link__nest_check',
    'warmth_link__pets_guard', 'warmth_link__pet_now', 'warmth_link_pet_adopt', 'warmth_link_pet_care', 'warmth_link_pet_wear', 'warmth_link_farm_start',
    'warmth_link__farm_grown', 'warmth_link_farm_work', 'warmth_link_farm_trade', 'warmth_link_farm_place', 'warmth_link__export_pets']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

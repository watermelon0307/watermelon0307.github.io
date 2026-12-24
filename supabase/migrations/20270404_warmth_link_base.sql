-- 真人社交功能共用的底子：設定同步、個人媒體、推播、檢舉、AI 讀取授權、權限與訊息的掛勾。
-- 需要 20270104、20270109、20270403。可以重複執行。
--
-- 一定要成立的事：
-- · 使用者的瀏覽器不能直接讀寫任何一張表，只能用下面的函式；要查什麼、能不能看，全部在伺服器判斷。
-- · AI 只讀得到「本人同意過、同意的範圍之內」的訊息。沒同意的人的話不會出現在 __ai_lines 的結果裡，連有幾則都不說。
-- · 推播只說「誰傳了訊息」，不放訊息內容（通知會經過 Apple、Google 的伺服器，鎖屏上也看得到）。
begin;
set local lock_timeout = '5s';

/* ---------- 一行的短字：暱稱、備註、群名、標題 ---------- */
-- 換掉 20270104 的那一個。除了控制字元，也拿掉會把旁邊的字倒過來的方向記號、看不見的字，疊很多層的符號最多留三層。
-- 整句都是看不見的字就當作沒寫：不然會有人的名字是一片空白，看不出是誰。表情要用的 200D、FE0F 和阿拉伯文要用的 200C 留著。
create or replace function public.warmth_link__line(p text, p_max integer) returns text
language sql immutable set search_path = '' as $$
  select case when t ~ '[^\s\u00A0\u00AD\u034F\u061C\u115F\u1160\u1680\u17B4\u17B5\u180B-\u180F\u2000-\u200F\u2028-\u202F\u205F-\u206F\u2800\u3000\u3164\uFE00-\uFE0F\uFEFF\uFFA0]' then t else '' end
    from (select left(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''), '[\x01-\x1F\x7F\u0085\u2028\u2029]+', ' ', 'g'),
      '[\u200B\u202A-\u202E\u2060-\u206F\uFEFF]+', '', 'g'),
      '([\u0300-\u036F\u0483-\u0489\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F]{3})[\u0300-\u036F\u0483-\u0489\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F]+', '\1', 'g')), p_max) as t) x
$$;
-- 以前就取好的名字也照新的規則整理一次
update public.warmth_link_profiles set nickname = coalesce(nullif(public.warmth_link__line(nickname, 24), ''), '旅人') where nickname <> public.warmth_link__line(nickname, 24);
update public.warmth_link_rooms set name = public.warmth_link__line(name, 30) where kind = 'group' and name <> public.warmth_link__line(name, 30);

/* ---------- 設定：跟著帳號走的小東西（草稿、常用回覆、裝扮、通知偏好） ---------- */
create table if not exists public.warmth_link_prefs (
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  key text not null check (key ~ '^[a-z][A-Za-z0-9_.:-]{0,89}$'),
  value jsonb not null check (octet_length(value::text) <= 32768),
  at timestamptz not null default now(),
  primary key (user_id, key)
);

create or replace function public.warmth_link_prefs(p_prefix text default '') returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, jsonb_build_object('v', value, 'at', at)), '{}'::jsonb)
    from public.warmth_link_prefs where user_id = public.warmth_link__me() and starts_with(key, coalesce(p_prefix, ''))
$$;

-- p_value 是 null 就是刪掉。p_at＝這台裝置改它的時間：比伺服器舊的不收，回傳比較新的那一份
create or replace function public.warmth_link_pref_set(p_key text, p_value jsonb default null, p_at timestamptz default now()) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); old public.warmth_link_prefs; stamp timestamptz := least(coalesce(p_at, now()), now());
begin
  if coalesce(p_key, '') !~ '^[a-z][A-Za-z0-9_.:-]{0,89}$' then raise exception 'LINK_BAD: 設定的名稱不對'; end if;
  if octet_length(p_value::text) > 32768 then raise exception 'LINK_TOO_BIG: 這份設定太大了'; end if;
  perform public.warmth_link__hit(me, 'pref', 240, interval '1 minute', '存得太快了，等一下再試');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into old from public.warmth_link_prefs where user_id = me and key = p_key;
  if old.at > stamp then return jsonb_build_object('key', p_key, 'v', old.value, 'at', old.at, 'newer', true); end if;
  if p_value is null or jsonb_typeof(p_value) = 'null' then delete from public.warmth_link_prefs where user_id = me and key = p_key;
  else
    if old.key is null and (select count(*) from public.warmth_link_prefs where user_id = me) >= 600 then raise exception 'LINK_LIMIT: 存的東西太多了，先清掉一些舊的'; end if;
    if old.key is null then insert into public.warmth_link_prefs(user_id, key, value, at) values (me, p_key, p_value, stamp);
    else update public.warmth_link_prefs set value = p_value, at = stamp where user_id = me and key = p_key; end if;   -- 分開寫：改舊的只算變大的部分（__weigh）
  end if;
  perform public.warmth_link__wake(array[me], 'prefs');
  return jsonb_build_object('key', p_key, 'v', p_value, 'at', stamp);
end $$;

/* ---------- 空間上限：寫在表裡，店主在 Supabase 後台改了數字就生效，不用重新部署 ---------- */
-- 照片、影片和檔案都存在資料庫裡。免費方案的資料庫上限是 500 MB，超過會整個變成唯讀（聊天、錢包、存檔都不能寫），
-- 所以先停在 400：到了這裡只是不收新的照片和檔案，文字照常（文字也到 460 才停，不讓它走到唯讀）。升級方案之後把 database 改大（例如 7000），其他幾項也可以跟著放寬。
create table if not exists public.warmth_link_limits (
  name text primary key check (name ~ '^[a-z_]{2,30}$'),
  mb integer not null check (mb between 1 and 1000000),
  about text not null default ''
);
insert into public.warmth_link_limits(name, mb, about) values
  ('database', 400, '整個資料庫到這個大小，就先不收新的照片、影片和檔案'),
  ('person', 60, '每個人的照片、聲音與影片（名片、朋友圈、坑單）'),
  ('room', 60, '每個聊天室小程式裡的照片'),
  ('chat', 120, '每個人在聊天裡傳過的檔案、影片和錄音'),
  ('files', 100, '每個聊天室的檔案庫'),
  ('files_person', 200, '每個人放進所有檔案庫的總量'),
  ('day', 80, '每個人連續 24 小時裡放進來的所有東西（文字、照片、檔案；放了又刪的也算）')
on conflict (name) do nothing;
-- 不會跟著交易退回的計數（下面兩支用；為什麼要這樣記，見 __weigh）
do $$ declare t text; begin
  foreach t in array array(select 'warmth_link_meter_' || i from generate_series(0, 127) i) || 'warmth_link_meter_ok'::text loop
    execute format('create sequence if not exists public.%I', t);
    execute format('revoke all on sequence public.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;
-- 這一類（p_name）已經用了 p_used，再放 p_add 位元組放不放得下；放不下就擋下來。p_full＝這一類滿了要說的話，%s 換成上限的 MB。
-- p_spare＝可以多用百分之幾：照片停了之後，文字還有一點餘地
drop function if exists public.warmth_link__fits(text, bigint, bigint, text);
create or replace function public.warmth_link__fits(p_name text, p_used bigint, p_add bigint, p_full text default '', p_spare integer default 0) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare lim integer := (select mb from public.warmth_link_limits where name = p_name); whole bigint := (select mb::bigint * 1048576 from public.warmth_link_limits where name = 'database'); size bigint;
begin
  if p_used + p_add > lim * 10485.76 * (100 + p_spare) then raise exception 'LINK_LIMIT: %', replace(p_full, '%s', lim::text); end if;
  size := pg_catalog.pg_database_size(pg_catalog.current_database()) + p_add;
  perform setval('public.warmth_link_meter_ok', case when size <= whole then extract(epoch from clock_timestamp())::bigint + 20 else 1 end);   -- 量過放得下：20 秒內的小東西不用再量
  if size > whole / 100 * (100 + p_spare) then raise exception 'LINK_FULL: 伺服器的空間快滿了，暫時不能放新的東西'; end if;
end $$;

/* ---------- 次數與份量 ---------- */
-- 跟 20270109 的一樣，差別是記法：一分鐘 900 次以前是 900 列，一個帳號光是計次一天就能寫幾百 MB。現在上限大的，同一小段時間（期限的二十分之一）
-- 併成一列、n 是次數；上限小的還是一次一列。過了期限的在下次用到時清掉，再也沒用到的由每天的 __base_sweep 清
alter table public.warmth_link_rate add column if not exists n bigint not null default 1;
create or replace function public.warmth_link__hit(p_me uuid, p_what text, p_max integer, p_span interval, p_msg text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare t timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_me::text || p_what, 0));
  t := clock_timestamp();
  if (select coalesce(sum(n), 0) from public.warmth_link_rate where user_id = p_me and what = p_what and at > t - p_span) >= p_max then raise exception 'LINK_RATE: %', p_msg; end if;
  if p_max > 40 then
    update public.warmth_link_rate set n = n + 1 where ctid = (select r.ctid from public.warmth_link_rate r where r.user_id = p_me and r.what = p_what and r.at > t - p_span / 20 order by r.at desc limit 1);
    if found then return; end if;
  end if;
  delete from public.warmth_link_rate where user_id = p_me and what = p_what and at <= t - p_span;   -- 每種次數只有一種期限（space-abuse 會檢查）。以前留兩天：同一件事整天每幾秒做一次，光是計次就幾百 MB
  insert into public.warmth_link_rate(user_id, what, at) values (p_me, p_what, t);
end $$;

-- 每一張會長大的表，寫進去「之前」都在這裡秤重（哪些表：20270505）。只看各種東西自己的次數不夠：幾十種加起來、放了又刪、改了又改，一天寫得了好幾 GB。
-- · 一天：新放的，加上改舊的時候變大的部分，連續 24 小時最多 day MB。放滿了還是能收回、能刪。
-- · 一小時：寫進磁碟的也最多 day MB，沒成功的也算（改舊的算一半：舊的那一份整理過就能再用）。寫到一半被退回，佔掉的磁碟不會馬上還，次數和上面那個卻跟著退回去了：
--   同一個壞請求一直送，十幾秒就能塞滿 500 MB。sequence 不會跟著退回，所以記在 128 個 sequence 裡：每個人每小時換兩個，兩個都滿了才算——別人剛好跟塞滿的人撞到其中一個，不會被連累。
-- · 不到 8 KB 的（文字）兩種上限和整個資料庫都多讓 15%：照片放滿了還能說話。沒有變大的（刪除、改短）讓 50%：文字也停了還能刪。
--   雲端存檔（20261206）不算進一天的量，每小時可以寫兩倍，也不看整個資料庫滿了沒有：備份最後才能停。四千個檔案的人整個小時一直自動存也用不到這麼多，只擋得到故意灌的。
-- · 以 8 KB 為一格，不滿一格的照比例抽；沒抽到的，同一個請求只看第一次有沒有滿。
-- · 排程、AI 代寫、註銷不算在誰頭上（沒有 auth.uid()）。
create or replace function public.warmth_link__weigh() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare size bigint := 400; kept bigint := 0; wrote bigint := 400; r double precision := random(); a integer; b integer;
  who uuid := auth.uid(); me uuid; sec bigint := extract(epoch from clock_timestamp())::bigint; base bigint := (sec / 3600) << 24; h bigint; slot regclass; t bigint; tick bigint; used bigint;
begin
  if who is null then return new; end if;
  if tg_argv[0] = 'step' then wrote := 12288;   -- step＝每做一次就多一小列、留很久的紀錄：不看大小，照次數算（一小時大約一萬次）
  elsif tg_nargs = 0 or tg_argv[0] <> 'row' then   -- row＝大段內容沒有動，只重寫那一列本身（改編號、刪除、復原；一次可能好幾千列）
    size := pg_column_size(new); size := size + 400 + least(size / 4, 2048);   -- 索引和分段存放的零頭，照實際量的加
    kept := size; wrote := size;
    if tg_op = 'UPDATE' then
      kept := octet_length(new::text) - octet_length(old::text);
      if tg_nargs > 0 then if old.gone is null and new.gone is not null then kept := kept - 100; end if; end if;   -- 坑單的刪除是在同一列記一筆「刪掉了」
      kept := greatest(kept, 0); wrote := greatest(size / 2, kept);
    elsif tg_argv[0] = 'over' then kept := 0; wrote := size / 2;   -- 每次都蓋掉同一列（草稿）：留下來的永遠只有一份
    elsif tg_argv[0] = 'save' then kept := 0; wrote := size * 2;   -- 雲端存檔：舊的清單抄一份、新的再寫一份
    end if;
  end if;
  a := floor(wrote / 8192.0 + r); b := floor(kept / 8192.0 + r);
  if a = 0 and current_setting('warmth.weighed', true) = '1' then return new; end if;
  select id into me from public.warmth_link_profiles where user_id = who;   -- 還沒開過好友的帳號（只有帳號身分那幾張表遇得到）沒有這一列：只看每小時寫了多少
  h := hashtextextended(coalesce(me, who)::text, base + 'public.warmth_link_rate'::regclass::oid::bigint);
  foreach slot in array array['public.warmth_link_meter_' || (h & 63), 'public.warmth_link_meter_' || (64 + ((h >> 6) & 63))]::regclass[] loop
    if a > 0 then
      select max(nextval(slot)) into t from generate_series(1, a);
      if t < base then t := setval(slot, base + a); end if;   -- 新的一個小時
    else t := greatest(pg_sequence_last_value(slot), base); end if;
    tick := least(tick, t);
  end loop;
  used := (tick - base) * 8192;
  if kept > 0 then used := greatest(used, (select coalesce(sum(n), 0) from public.warmth_link_rate where user_id = me and what = 'bytes' and at > now() - interval '1 day') + b * 8192); end if;
  -- 滿了、平均每多 1 MB、或 20 秒內沒有人量過：連整個資料庫一起看
  if used + 8192 > (select mb from public.warmth_link_limits where name = 'day') * 1048576::bigint or random() * 128 < a or coalesce(pg_sequence_last_value('public.warmth_link_meter_ok'), 0) < sec then
    perform public.warmth_link__fits('day', used, 8192, '今天放的東西太多了（一天最多 %s MB），晚一點再繼續', case when tg_argv[0] = 'save' then 100 when size >= 8192 then 0 when kept = 0 then 50 else 15 end);
  end if;
  if b > 0 and me is not null then   -- 自己的另一個請求正在記就不等它，另開一列
    update public.warmth_link_rate set n = n + b * 8192 where ctid = (select x.ctid from public.warmth_link_rate x where x.user_id = me and x.what = 'bytes' and x.at > now() - interval '1 hour' order by x.at desc limit 1 for update skip locked);
    if not found then insert into public.warmth_link_rate(user_id, what, n) values (me, 'bytes', b * 8192); end if;
  end if;
  perform set_config('warmth.weighed', '1', true);
  return new;
end $$;

/* ---------- 叫醒：告訴那些人的裝置有新東西 ---------- */
-- 20270109 的那一支，多了「先記著」。排程一輪會處理很多聊天室，每處理一個就叫一次的話，那些人的那一列從第一個開始鎖到整輪做完，這段時間誰傳訊息
-- 給他們都卡住；同一列在一個交易裡改幾百次也越改越慢。所以排程先 set_config('warmth.wakes', ';', true)，最後 __wake_all() 一次叫完。
-- 一個人十分鐘最多叫醒 90,000 人次（「正在輸入」和「看到哪裡」超過 20,000 就先停），再多的不叫：每叫一次，對方的手機就重新讀一次聊天列表。
-- 正常玩到底也用不完：十六個人同行、一直走不停，十分鐘是 56,000。
-- 五十人的群裡一直切換「正在輸入」、一直刪掉又復原，一個人就能讓整個伺服器忙不過來。內容照樣存好，對方下次讀取就看得到。
create or replace function public.warmth_link__wake(ids uuid[], what text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare held text := coalesce(current_setting('warmth.wakes', true), ''); one text; me uuid; used bigint; topic_ text := what;
begin
  if held <> '' then
    one := what || '=' || array_to_string(ids, ',') || ';';
    if strpos(held, ';' || one) = 0 then perform set_config('warmth.wakes', held || one, true); end if;
    return;
  end if;
  if coalesce(cardinality(ids), 0) = 0 then return; end if;
  if auth.uid() is not null then select id into me from public.warmth_link_profiles where user_id = auth.uid(); end if;   -- 排程和 AI 代寫不算在誰頭上
  if me is not null then
    select coalesce(sum(r.n), 0) into used from public.warmth_link_rate r where r.user_id = me and r.what = 'wake' and r.at > now() - interval '10 minutes';
    if used > (case when topic_ in ('typing', 'read') then 20000 else 90000 end) then return; end if;
    -- 兩分鐘記一列。自己的另一個請求正在記就不等它，另開一列
    update public.warmth_link_rate x set n = x.n + cardinality(ids) where x.ctid = (select r.ctid from public.warmth_link_rate r where r.user_id = me and r.what = 'wake' and r.at > now() - interval '2 minutes' order by r.at desc limit 1 for update skip locked);
    if not found then
      delete from public.warmth_link_rate x where x.ctid = any (array(select r.ctid from public.warmth_link_rate r where r.user_id = me and r.what = 'wake' and r.at < now() - interval '10 minutes' for update skip locked));
      insert into public.warmth_link_rate(user_id, what, n) values (me, 'wake', cardinality(ids));
    end if;
  end if;
  update public.warmth_friend_pulse set rev = rev + 1, topic = topic_ where pid in (select pid from public.warmth_friend_pulse where pid = any (ids) order by pid for update);
end $$;
create or replace function public.warmth_link__wake_all() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r record; held text := coalesce(current_setting('warmth.wakes', true), '');
begin
  perform set_config('warmth.wakes', '', true); perform set_config('lock_timeout', '300ms', true);
  for r in select split_part(x, '=', 1) what, array_agg(distinct i::uuid) ids from unnest(string_to_array(held, ';')) x, unnest(string_to_array(split_part(x, '=', 2), ',')) i where i <> '' group by 1 order by 1 loop
    begin perform public.warmth_link__wake(r.ids, r.what);
    exception when lock_not_available then   -- 有幾個人的那一列正被別人改著（那邊做完也會叫到他）：叫得到的先叫，不要整批作廢
      update public.warmth_friend_pulse set rev = rev + 1, topic = r.what where pid in (select pid from public.warmth_friend_pulse where pid = any (r.ids) for update skip locked);
    end;
  end loop;
end $$;

/* ---------- 個人媒體：名片、主頁、朋友圈用的圖片、聲音、短影片 ---------- */
-- 一個檔案切成好幾段放（一段最多約 540 KB），手機上傳到一半斷線可以接著傳。
-- 誰看得到：編號是猜不到的 128 位元，只會出現在「已經通過可見範圍檢查」的內容裡；另外互相封鎖就拿不到。
create table if not exists public.warmth_link_media (
  id uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  mime text not null,
  name text not null default '' check (char_length(name) <= 120),
  size integer not null default 0,
  parts smallint not null default 1 check (parts between 1 and 48),
  have smallint not null default 0,
  info jsonb not null default '{}' check (octet_length(info::text) <= 2000),
  at timestamptz not null default now()
);
create index if not exists warmth_link_media_owner on public.warmth_link_media (owner, at desc);
create table if not exists public.warmth_link_media_parts (
  media uuid not null references public.warmth_link_media(id) on delete cascade,
  n smallint not null,
  content bytea not null check (octet_length(content) between 1 and 545000),
  primary key (media, n)
);
-- 哪些內容還在用這個檔案。放上去兩天還沒有人用，每天的清理會刪掉
create table if not exists public.warmth_link_media_uses (
  media uuid not null references public.warmth_link_media(id) on delete cascade,
  ref text not null check (char_length(ref) between 3 and 80),
  primary key (media, ref)
);
create index if not exists warmth_link_media_uses_ref on public.warmth_link_media_uses (ref);

create or replace function public.warmth_link_media_put(p_id uuid, p_data text, p_info jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_mime text; part integer := coalesce((p_info ->> 'part')::integer, 0); total integer := coalesce((p_info ->> 'of')::integer, 1); f public.warmth_link_media; raw bytea; used bigint; lim integer;
begin
  v_mime := substring(p_data from '^data:((?:image/(?:png|jpeg|webp|gif)|audio/(?:webm|mp4|mpeg|ogg|aac|wav)|video/(?:mp4|webm|quicktime)))(?:;[a-z0-9=._,-]+)*;base64,[A-Za-z0-9+/]+=*$');
  if p_id is null or v_mime is null then raise exception 'LINK_BAD: 不支援這種檔案'; end if;
  if octet_length(p_data) > 727000 or part < 0 or total not between 1 and 48 or part >= total then raise exception 'LINK_TOO_BIG: 檔案太大，壓縮之後再放'; end if;
  lim := case when v_mime like 'image/%' then 3 when v_mime like 'audio/%' then 10 else 48 end;
  if total > lim then raise exception 'LINK_TOO_BIG: %', case when v_mime like 'video/%' then '影片最大 25 MB，剪短一點再放' when v_mime like 'audio/%' then '聲音檔最大 5 MB' else '圖片太大，壓縮之後再放' end; end if;
  raw := decode(split_part(p_data, ',', 2), 'base64');
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into f from public.warmth_link_media where id = p_id for update;
  if f.id is not null and (f.owner <> me or f.mime <> v_mime or f.parts <> total) then raise exception 'LINK_BAD: 檔案編號衝突，重新選一次'; end if;
  if f.id is null then
    perform public.warmth_link__hit(me, 'media', 300, interval '1 day', '今天放的檔案已經到上限，明天再放');
    insert into public.warmth_link_media(id, owner, mime, name, parts, info) values (p_id, me, v_mime, public.warmth_link__line(p_info ->> 'name', 120), total,
      jsonb_strip_nulls(jsonb_build_object('w', public.warmth_link__int(p_info, 'w', 1, 20000), 'h', public.warmth_link__int(p_info, 'h', 1, 20000), 'secs', public.warmth_link__int(p_info, 'secs', 0, 36000)))) returning * into f;
  end if;
  if not exists (select from public.warmth_link_media_parts where media = p_id and n = part) then
    select coalesce(sum(size), 0) into used from public.warmth_link_media where owner = me;
    perform public.warmth_link__fits('person', used, octet_length(raw), '你的空間滿了（%s MB），先刪掉一些舊的照片或影片');
    insert into public.warmth_link_media_parts(media, n, content) values (p_id, part, raw);
    update public.warmth_link_media set size = size + octet_length(raw), have = have + 1 where id = p_id returning * into f;
  end if;
  return jsonb_build_object('id', f.id, 'have', f.have, 'parts', f.parts, 'ready', f.have = f.parts);
end $$;

create or replace function public.warmth_link_media(p_id uuid, p_part integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); f public.warmth_link_media; c bytea;
begin
  select * into f from public.warmth_link_media where id = p_id;
  -- 只看主人有沒有封鎖我：連我封鎖他也擋的話，封鎖一下就知道「另一個身分」名片上的圖是誰的
  if f.id is null or f.have < f.parts or (f.owner <> me and exists (select from public.warmth_link_blocks where user_id = f.owner and blocked_id = me)) then raise exception 'LINK_NOT_FOUND: 這個檔案已經不在了'; end if;
  select content into c from public.warmth_link_media_parts where media = p_id and n = coalesce(p_part, 0);
  if c is null then raise exception 'LINK_NOT_FOUND: 這個檔案已經不在了'; end if;
  return jsonb_build_object('id', f.id, 'mime', f.mime, 'name', f.name, 'size', f.size, 'parts', f.parts, 'info', f.info, 'data', 'data:' || f.mime || ';base64,' || translate(encode(c, 'base64'), E'\n', ''));
end $$;

-- 我放過的檔案（管理空間、匯出用）
create or replace function public.warmth_link_media_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('bytes', coalesce(sum(f.size), 0), 'max', (select mb::bigint * 1048576 from public.warmth_link_limits where name = 'person'), 'files', coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'mime', f.mime, 'name', f.name, 'size', f.size, 'parts', f.parts, 'info', f.info, 'at', f.at,
      'uses', (select coalesce(jsonb_agg(u.ref), '[]'::jsonb) from public.warmth_link_media_uses u where u.media = f.id)) order by f.at desc), '[]'::jsonb))
    from (select * from public.warmth_link_media where owner = public.warmth_link__me() and have = parts order by at desc limit 2000) f
$$;
create or replace function public.warmth_link_media_drop(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  delete from public.warmth_link_media where id = any (p_ids[1:200]) and owner = me;
  get diagnostics n = row_count;
  return jsonb_build_object('gone', n);
end $$;

-- 給別的功能用：這份內容（ref，例如 moment:123）現在用到 ids 這些檔案。只收自己的、傳完的；其他編號直接丟掉，回傳真的能用的
create or replace function public.warmth_link__media_use(p_me uuid, p_ref text, p_ids uuid[]) returns uuid[]
language plpgsql volatile security definer set search_path = '' as $$
declare good uuid[];
begin
  select coalesce(array_agg(f.id), '{}') into good from public.warmth_link_media f where f.id = any (coalesce(p_ids, '{}')) and f.owner = p_me and f.have = f.parts;
  delete from public.warmth_link_media_uses where ref = p_ref and not media = any (good);
  insert into public.warmth_link_media_uses(media, ref) select x, p_ref from unnest(good) x
    where not exists (select from public.warmth_link_media_uses u where u.media = x and u.ref = p_ref) on conflict do nothing;   -- 登記過的不再寫一次：每一列都要秤重（20270505）
  return good;
end $$;

/* ---------- 推播：要不要通知、通知誰 ---------- */
-- p_kind：message request mention special moment mini group；使用者可以在設定 notify 裡一項一項關。
-- 同一個 p_tag 在送出之前只會有一則；還沒送出就看過了，用 __push_off 收回
-- p_url 要用 yw-device-web.js 的 openTarget 看得懂的：/link/room/<聊天室> /link/social/<路徑> /link/moment/<編號> /link/mini/<聊天室>/<小程式>/<項目>
create or replace function public.warmth_link__push(p_ids uuid[], p_kind text, p_title text, p_body text, p_url text, p_tag text, p_after interval default interval '6 seconds') returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if to_regclass('public.warmth_push_queue') is null or coalesce(cardinality(p_ids), 0) = 0 then return; end if;
  execute $q$
    insert into public.warmth_push_queue(id, user_id, device_id, kind, title, body, url, tag, due_at)
    select 'link:' || $6 || ':' || p.id, p.user_id, null, 'message', left($3, 60), left($4, 120), $5, left('link:' || $6, 100), now() + $7
      from public.warmth_link_profiles p
     where p.id = any ($1) and exists (select from public.warmth_push_subs s where s.user_id = p.user_id)
       and coalesce((select n.value ->> $2 from public.warmth_link_prefs n where n.user_id = p.id and n.key = 'notify'), 'true') <> 'false'
    on conflict (id) do update set title = excluded.title, body = excluded.body, url = excluded.url, due_at = excluded.due_at, sent_at = null, cancelled_at = null
      where public.warmth_push_queue.sent_at is not null or public.warmth_push_queue.cancelled_at is not null
  $q$ using p_ids, p_kind, p_title, p_body, p_url, p_tag, p_after;
exception when undefined_table or undefined_column or check_violation then null;   -- 推播沒裝好不能害訊息送不出去
end $$;
create or replace function public.warmth_link__push_off(p_me uuid, p_tag text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if to_regclass('public.warmth_push_queue') is null then return; end if;
  execute 'update public.warmth_push_queue set cancelled_at = now() where id = $1 and sent_at is null and cancelled_at is null' using 'link:' || p_tag || ':' || p_me;
exception when undefined_table or undefined_column then null;
end $$;

/* ---------- 檢舉：訊息、帳號以外的東西（動態、名片、公開坑單、小程式內容） ---------- */
create table if not exists public.warmth_link_reports (
  id bigint generated always as identity primary key,
  reporter uuid references public.warmth_link_profiles(id) on delete set null,
  target uuid references public.warmth_link_profiles(id) on delete set null,
  kind text not null check (kind ~ '^[a-z]{3,20}$'),
  ref text not null check (char_length(ref) between 1 and 80),
  reason text not null check (reason in ('騷擾','詐騙','不當內容','兒少安全','侵權','其他')),
  note text not null default '' check (char_length(note) <= 300),
  evidence jsonb not null default '{}' check (octet_length(evidence::text) <= 8000),
  state text not null default 'open' check (state in ('open','kept','removed')),
  at timestamptz not null default now(),
  done_at timestamptz,
  unique (reporter, kind, ref)
);
create index if not exists warmth_link_reports_open on public.warmth_link_reports (at) where state = 'open';
-- 回傳有幾個不同的人檢舉過。公開的內容累積到 3 個人就先藏起來等人看（由各功能自己藏）
create or replace function public.warmth_link__report(p_me uuid, p_target uuid, p_kind text, p_ref text, p_reason text, p_note text, p_evidence jsonb default '{}'::jsonb) returns integer
language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce(p_reason, '') not in ('騷擾','詐騙','不當內容','兒少安全','侵權','其他') then raise exception 'LINK_BAD: 選一個檢舉原因'; end if;
  if p_target = p_me then raise exception 'LINK_BAD: 不能檢舉自己'; end if;
  perform public.warmth_link__hit(p_me, 'report', 10, interval '1 day', '今天的檢舉已達上限');
  insert into public.warmth_link_reports(reporter, target, kind, ref, reason, note, evidence) values (p_me, p_target, p_kind, p_ref, p_reason, left(coalesce(p_note, ''), 300), coalesce(p_evidence, '{}'))
    on conflict (reporter, kind, ref) do update set reason = excluded.reason, note = excluded.note, at = now(), state = 'open';
  -- 幾個不同的人檢舉了，滿 3 個就先收起來。後台處理過的（done_at 有值）不再算：判過沒事的，同一批人再按一次不能又把它收起來
  return (select count(distinct reporter) from public.warmth_link_reports where kind = p_kind and ref = p_ref and done_at is null);
end $$;

/* ---------- AI 讀取授權：一個聊天室、一個用途、一個人，各自同意 ---------- */
-- since＝AI 最早能讀到哪裡：同意當下，或（本人勾選「包括之前的」）從頭開始。離開聊天室，授權跟著刪掉
create table if not exists public.warmth_link_ai_scopes (
  room_id uuid not null,
  user_id uuid not null,
  feature text not null check (feature in ('digest','memory','memoir','host','theme','translate','assist')),
  since timestamptz not null default now(),
  at timestamptz not null default now(),
  primary key (room_id, feature, user_id),
  foreign key (room_id, user_id) references public.warmth_link_members(room_id, user_id) on delete cascade
);
create index if not exists warmth_link_ai_scopes_user on public.warmth_link_ai_scopes (user_id);

create or replace function public.warmth_link_ai_scope(p_room uuid, p_feature text, p_on boolean default null, p_past boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids uuid[]; out jsonb;
begin
  perform public.warmth_link__member(p_room, me);
  if coalesce(p_feature, '') not in ('digest','memory','memoir','host','theme','translate','assist') then raise exception 'LINK_BAD: 沒有這種用途'; end if;
  if p_on is not null then
    perform public.warmth_link__hit(me, 'ai_scope', 60, interval '10 minutes', '改得太快了，等一下再試');
    if p_on then
      insert into public.warmth_link_ai_scopes(room_id, user_id, feature, since) values (p_room, me, p_feature, case when p_past then '-infinity'::timestamptz else now() end)
        on conflict (room_id, feature, user_id) do update set at = now(),   -- 再同意一次、沒勾「包括之前的」：原本包括之前的就改成從現在開始，畫面寫什麼就是什麼
          since = case when p_past then '-infinity'::timestamptz when public.warmth_link_ai_scopes.since = '-infinity' then now() else public.warmth_link_ai_scopes.since end;
    else delete from public.warmth_link_ai_scopes where room_id = p_room and user_id = me and feature = p_feature; end if;
    select array_agg(user_id) into ids from public.warmth_link_members where room_id = p_room;
    perform public.warmth_link__wake(ids, 'ai');
  end if;
  select jsonb_agg(jsonb_build_object('id', m.user_id, 'on', s.user_id is not null, 'all', coalesce(s.since = '-infinity', false), 'since', case when s.since > '-infinity' then s.since end) order by m.joined_at) into out
    from public.warmth_link_members m left join public.warmth_link_ai_scopes s on s.room_id = m.room_id and s.user_id = m.user_id and s.feature = p_feature where m.room_id = p_room;
  return jsonb_build_object('room', p_room, 'feature', p_feature, 'people', out, 'mine', coalesce((select x -> 'on' from jsonb_array_elements(out) x where x ->> 'id' = me::text), 'false'::jsonb),
    'ok', not exists (select from jsonb_array_elements(out) x where x ->> 'on' = 'false'));
end $$;

-- 我同意過的全部（AI 權限中心）；p_clear＝全部收回
create or replace function public.warmth_link_ai_scopes(p_clear boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  if p_clear then delete from public.warmth_link_ai_scopes where user_id = me; end if;
  return jsonb_build_object('scopes', (select coalesce(jsonb_agg(jsonb_build_object('room', s.room_id, 'feature', s.feature, 'all', s.since = '-infinity', 'since', case when s.since > '-infinity' then s.since end, 'at', s.at,
      'kind', r.kind, 'name', case when r.kind = 'group' then r.name else coalesce(nullif((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = o.id), ''),
        case when exists (select from public.warmth_link_members x where x.room_id = r.id and x.user_id = o.id) then public.warmth_link__name(o.id) else '' end) end) order by s.at desc), '[]'::jsonb)
    from public.warmth_link_ai_scopes s join public.warmth_link_rooms r on r.id = s.room_id, lateral (select case when r.a_id = me then r.b_id else r.a_id end id) o where s.user_id = me));
end $$;

-- 只給伺服器自己的 Edge Function 用（service_role）。p_caller 是登入帳號的編號（auth.users.id），由函式驗過登入之後帶進來。
-- 回傳 { ok, lines:[{id,at,by,mine,text}], people:[同意的人的暱稱], missing:還沒同意的人數 }；不含沒同意的人說的話
-- 說話的人清空過、離開再回來之前的話也不給（他自己都看不到了，「包括之前的」不會包括這些）；逐則轉發進來的別人的話（relay）沒有問過原本說的人，也不給
alter table public.warmth_link_messages add column if not exists relay boolean not null default false;
create or replace function public.warmth_link__ai_lines(p_caller uuid, p_room uuid, p_feature text, p_from timestamptz default null, p_to timestamptz default null, p_max integer default 400) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid; mem public.warmth_link_members; lines jsonb; yes jsonb; missing_ integer;
begin
  select id into me from public.warmth_link_profiles where user_id = p_caller;
  select * into mem from public.warmth_link_members where room_id = p_room and user_id = me;
  if mem.room_id is null then return jsonb_build_object('ok', false, 'why', 'member'); end if;
  if not exists (select from public.warmth_link_ai_scopes where room_id = p_room and user_id = me and feature = p_feature) then return jsonb_build_object('ok', false, 'why', 'consent'); end if;
  select coalesce(jsonb_agg(public.warmth_link__name(s.user_id)), '[]'::jsonb) into yes from public.warmth_link_ai_scopes s where s.room_id = p_room and s.feature = p_feature;
  select count(*) into missing_ from public.warmth_link_members m where m.room_id = p_room and not exists (select from public.warmth_link_ai_scopes s where s.room_id = p_room and s.user_id = m.user_id and s.feature = p_feature);
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'at', x.created_at, 'by', public.warmth_link__name(x.sender_id), 'mine', x.sender_id = me, 'text', left(x.body, 500)) order by x.id), '[]'::jsonb) into lines from (
    select m.id, m.created_at, m.sender_id, m.body from public.warmth_link_messages m
      join public.warmth_link_ai_scopes s on s.room_id = m.room_id and s.user_id = m.sender_id and s.feature = p_feature and m.created_at >= s.since
      join public.warmth_link_members w on w.room_id = m.room_id and w.user_id = m.sender_id and m.id > w.cleared_before_id
     where m.room_id = p_room and m.kind = 'text' and not m.relay and m.recalled_at is null and m.id > mem.cleared_before_id and btrim(m.body) <> ''
       and (p_from is null or m.created_at >= p_from) and (p_to is null or m.created_at < p_to)
       and not exists (select from public.warmth_link_blocks b where (b.user_id = me and b.blocked_id = m.sender_id) or (b.user_id = m.sender_id and b.blocked_id = me))
     order by m.id desc limit least(greatest(coalesce(p_max, 400), 1), 1000)) x;
  return jsonb_build_object('ok', true, 'lines', lines, 'people', yes, 'missing', missing_);
end $$;

/* ---------- 掛勾：先給最簡單的規則，群組身分組（後面的 migration）會換成完整版 ---------- */
-- 這個人在這個聊天室能不能做這件事。私聊兩個人都能；群組一般成員能說話、放檔案、邀請，其他的要管理者
create or replace function public.warmth_link__may(p_room uuid, p_me uuid, p_right text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id
    where m.room_id = p_room and m.user_id = p_me and (r.kind = 'direct' or p_right in ('talk', 'media', 'mini', 'invite', 'ai') or r.owner_id = p_me))
$$;
-- 送出一則訊息之前：不能說話就在這裡擋下來
create or replace function public.warmth_link__speak(p_room uuid, p_me uuid, p_kind text, p_body text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.warmth_link__may(p_room, p_me, 'talk') then raise exception 'LINK_FORBIDDEN: 這裡現在不能發言'; end if;
end $$;
-- 一則訊息存好之後：通知不在線上的人。p_silent＝靜音傳送
create or replace function public.warmth_link__sent(m public.warmth_link_messages, p_silent boolean default false) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; ids uuid[];
begin
  if p_silent or m.sender_id is null or m.kind = 'system' then return; end if;
  select * into r from public.warmth_link_rooms where id = m.room_id;
  select array_agg(x.user_id) into ids from public.warmth_link_members x where x.room_id = m.room_id and x.user_id <> m.sender_id and not x.muted
    and not exists (select from public.warmth_link_blocks b where b.user_id = x.user_id and b.blocked_id = m.sender_id)
    and not exists (select from public.warmth_link_friends f where f.user_id = x.user_id and f.friend_id = m.sender_id and f.hidden);
  if ids is null then return; end if;
  perform public.warmth_link__push(ids, 'message', case when r.kind = 'group' then r.name else public.warmth_link__name(m.sender_id) end,
    case when r.kind = 'group' then public.warmth_link__name(m.sender_id) || ' 傳了一則訊息' else '傳了一則訊息' end, '/link/room/' || m.room_id, 'room:' || m.room_id);
end $$;

create or replace function public.warmth_link__base_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_link_media f where (f.at < now() - interval '2 days' and not exists (select from public.warmth_link_media_uses u where u.media = f.id)) or (f.have < f.parts and f.at < now() - interval '1 day');
  get diagnostics n = row_count;
  delete from public.warmth_link_prefs where key like 'draft:%' and at < now() - interval '90 days';
  delete from public.warmth_link_rate where at < now() - interval '3 days';   -- 沒有超過一天的期限；再也沒用到的那幾種，平常沒有人清
  -- 送過的通知：大群裡一件事就是幾百則，不等 push.sql 的七天
  if to_regclass('public.warmth_push_queue') is not null then execute $q$delete from public.warmth_push_queue where starts_with(id, 'link:') and coalesce(sent_at, cancelled_at, due_at) < now() - interval '1 day'$q$; end if;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-sweep', '41 19 * * *', 'select public.warmth_link__base_sweep()')$q$;
    -- 排程工具自己的執行紀錄沒有人清：每分鐘的排程一天各一千多列，放著會慢慢把資料庫塞滿。留兩天，夠查問題（supabase/sql/flow-clock-health.sql 看 12 小時）。
    execute $q$select cron.schedule('warmth-cron-log', '7 18 * * *', $c$delete from cron.job_run_details where start_time < now() - interval '2 days'$c$)$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_prefs', 'warmth_link_limits', 'warmth_link_media', 'warmth_link_media_parts', 'warmth_link_media_uses', 'warmth_link_reports',
    'warmth_link_ai_scopes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link_prefs', 'warmth_link_pref_set', 'warmth_link__fits', 'warmth_link__hit', 'warmth_link__weigh', 'warmth_link__wake',
    'warmth_link__wake_all', 'warmth_link_media_put', 'warmth_link_media', 'warmth_link_media_mine', 'warmth_link_media_drop', 'warmth_link__media_use',
    'warmth_link__push', 'warmth_link__push_off', 'warmth_link__report', 'warmth_link_ai_scope', 'warmth_link_ai_scopes', 'warmth_link__ai_lines',
    'warmth_link__may', 'warmth_link__speak', 'warmth_link__sent', 'warmth_link__base_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.proname = any (array['warmth_link__ai_lines']) then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

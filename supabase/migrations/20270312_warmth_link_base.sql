-- 真人社交功能共用的底子：設定同步、個人媒體、推播、檢舉、AI 讀取授權、權限與訊息的掛勾。
-- 需要 20270104、20270109、20270311。可以重複執行。
--
-- 一定要成立的事：
-- · 使用者的瀏覽器不能直接讀寫任何一張表，只能用下面的函式；要查什麼、能不能看，全部在伺服器判斷。
-- · AI 只讀得到「本人同意過、同意的範圍之內」的訊息。沒同意的人的話不會出現在 __ai_lines 的結果裡，連有幾則都不說。
-- · 推播只說「誰傳了訊息」，不放訊息內容（通知會經過 Apple、Google 的伺服器，鎖屏上也看得到）。
begin;
set local lock_timeout = '5s';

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
    insert into public.warmth_link_prefs(user_id, key, value, at) values (me, p_key, p_value, stamp) on conflict (user_id, key) do update set value = excluded.value, at = excluded.at;
  end if;
  perform public.warmth_link__wake(array[me], 'prefs');
  return jsonb_build_object('key', p_key, 'v', p_value, 'at', stamp);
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
    if used + octet_length(raw) > 300 * 1024 * 1024 then raise exception 'LINK_LIMIT: 你的空間滿了（300 MB），先刪掉一些舊的照片或影片'; end if;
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
  if f.id is null or f.have < f.parts or (f.owner <> me and public.warmth_link__is_blocked(me, f.owner)) then raise exception 'LINK_NOT_FOUND: 這個檔案已經不在了'; end if;
  select content into c from public.warmth_link_media_parts where media = p_id and n = coalesce(p_part, 0);
  if c is null then raise exception 'LINK_NOT_FOUND: 這個檔案已經不在了'; end if;
  return jsonb_build_object('id', f.id, 'mime', f.mime, 'name', f.name, 'size', f.size, 'parts', f.parts, 'info', f.info, 'data', 'data:' || f.mime || ';base64,' || translate(encode(c, 'base64'), E'\n', ''));
end $$;

-- 我放過的檔案（管理空間、匯出用）
create or replace function public.warmth_link_media_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('bytes', coalesce(sum(f.size), 0), 'max', 300 * 1024 * 1024, 'files', coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'mime', f.mime, 'name', f.name, 'size', f.size, 'parts', f.parts, 'info', f.info, 'at', f.at,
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
  insert into public.warmth_link_media_uses(media, ref) select x, p_ref from unnest(good) x on conflict do nothing;
  return good;
end $$;

/* ---------- 推播：要不要通知、通知誰 ---------- */
-- p_kind：message mention special request moment mini group gift remind home。使用者的設定存在 prefs 的 notify：
--   { <種類>: false＝不要這一種, quiet: { on, from:'23:00', to:'07:00', tz, except, remind }, loud: { mention, special } }
--   quiet＝勿擾時段，時段裡的通知等結束那一刻才送；except＝特別關注的人照樣通知，remind＝自己設的提醒照樣響（兩個沒寫都當成要）。
--   loud＝設成免打擾的聊天室裡，有人提到我、特別關注的人說話，還是要通知（沒寫就是不要）。
-- 同一個 p_tag 在送出之前只會有一則；還沒送出就看過了，用 __push_off 收回（聊天室由 20270317 的觸發器自己收）。
-- p_url 要用 yw-device-web.js 的 openTarget 看得懂的：/link/room/<聊天室> /link/social/<路徑> /link/moment/<編號> /link/mini/<聊天室>/<小程式>/<項目>

-- 這則通知什麼時候送。時段用本人的時區算，可以跨午夜；開始和結束一樣就當成沒有設
create or replace function public.warmth_link__due(p_set jsonb, p_kind text, p_at timestamptz) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare q jsonb := p_set -> 'quiet'; a time; b time; tz text; here timestamp;
begin
  if coalesce(q ->> 'on', 'false') <> 'true' or (p_kind = 'special' and coalesce(q ->> 'except', 'true') = 'true') or (p_kind = 'remind' and coalesce(q ->> 'remind', 'true') = 'true') then return p_at; end if;
  a := (q ->> 'from')::time; b := (q ->> 'to')::time; tz := coalesce(nullif(q ->> 'tz', ''), 'Asia/Taipei'); here := p_at at time zone tz;
  return case
    when a < b and here::time >= a and here::time < b then (here::date + b) at time zone tz
    when a > b and here::time >= a then (here::date + 1 + b) at time zone tz
    when a > b and here::time < b then (here::date + b) at time zone tz
    else p_at end;
exception when others then return p_at;   -- 設定壞了，寧可照常通知，不要讓訊息不見
end $$;

create or replace function public.warmth_link__push(p_ids uuid[], p_kind text, p_title text, p_body text, p_url text, p_tag text, p_after interval default interval '6 seconds') returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if to_regclass('public.warmth_push_queue') is null or coalesce(cardinality(p_ids), 0) = 0 then return; end if;
  -- 還沒送出的那一則不動（訊息一直來也不會一直往後延）；只有新的要更早送才換掉它：勿擾時段壓著的，被特別關注的人叫醒
  execute $q$
    insert into public.warmth_push_queue as q (id, user_id, device_id, kind, title, body, url, tag, due_at)
    select 'link:' || $6 || ':' || p.id, p.user_id, null, case when $2 = 'remind' then 'reminder' else 'message' end, left($3, 60), left($4, 120), $5, left('link:' || $6, 100),
        public.warmth_link__due(n.value, $2, now() + $7)
      from public.warmth_link_profiles p left join public.warmth_link_prefs n on n.user_id = p.id and n.key = 'notify'
     where p.id = any ($1) and exists (select from public.warmth_push_subs s where s.user_id = p.user_id) and coalesce(n.value ->> $2, 'true') <> 'false'
    on conflict (id) do update set kind = excluded.kind, title = excluded.title, body = excluded.body, url = excluded.url, due_at = excluded.due_at, sent_at = null, cancelled_at = null
      where q.sent_at is not null or q.cancelled_at is not null or excluded.due_at < q.due_at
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
  return (select count(distinct reporter) from public.warmth_link_reports where kind = p_kind and ref = p_ref);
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
        on conflict (room_id, feature, user_id) do update set since = case when p_past then '-infinity'::timestamptz else public.warmth_link_ai_scopes.since end, at = now();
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
      'kind', r.kind, 'name', case when r.kind = 'group' then r.name else coalesce(nullif((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = o.id), ''), public.warmth_link__name(o.id)) end) order by s.at desc), '[]'::jsonb)
    from public.warmth_link_ai_scopes s join public.warmth_link_rooms r on r.id = s.room_id, lateral (select case when r.a_id = me then r.b_id else r.a_id end id) o where s.user_id = me));
end $$;

-- 只給伺服器自己的 Edge Function 用（service_role）。p_caller 是登入帳號的編號（auth.users.id），由函式驗過登入之後帶進來。
-- 回傳 { ok, lines:[{id,at,by,mine,text}], people:[同意的人的暱稱], missing:還沒同意的人數 }；不含沒同意的人說的話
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
     where m.room_id = p_room and m.kind = 'text' and m.recalled_at is null and m.id > mem.cleared_before_id and btrim(m.body) <> ''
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
-- 一則訊息存好之後：通知不在線上的人。p_silent＝靜音傳送。每個人收到的可能不一樣：
--   提到我＝訊息的 meta.mentions 有我（['<編號>', …]、[{id}, …] 或含 'all'；沒有標記就看文字裡有沒有「@我的名字」），或引用了我說的話。
--   提到我自成一則（tag 用 at:），不會被後面的一般訊息蓋掉。關掉「提到我」「特別關注」只是不特別，還是照一般訊息算。
create or replace function public.warmth_link__sent(m public.warmth_link_messages, p_silent boolean default false) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; at_ jsonb := m.meta -> 'mentions'; up uuid; head text; place text := ''; many boolean; g record;
begin
  if p_silent or m.sender_id is null or m.kind = 'system' then return; end if;
  select * into r from public.warmth_link_rooms where id = m.room_id;
  many := r.kind = 'group'; head := coalesce(nullif(r.name, ''), '群聊');
  begin up := r.parent; exception when undefined_column then up := null; end;   -- 頻道的欄位到 20270315 才有
  if up is not null then place := '在「' || head || '」'; select coalesce(nullif(p.name, ''), '群聊') into head from public.warmth_link_rooms p where p.id = up; end if;
  for g in
    select y.pal, y.bot, y.hit, y.kind, array_agg(y.pid) as ids from (
      select x.pid, x.pal, x.bot, case when x.said and x.at_on then '提到了你' when x.quoted and x.at_on then '回覆了你' end as hit,
          case when x.fav and x.fav_on then 'special' when (x.said or x.quoted) and x.at_on then 'mention' when coalesce(x.s ->> 'message', 'true') <> 'false' then 'message' end as kind
        from (
          select a.user_id as pid, a.muted, n.value as s, coalesce(f.special, false) as fav, coalesce(nullif(f.remark, ''), public.warmth_link__name(m.sender_id)) as pal,
              case when m.kind = 'bot' then coalesce(nullif(m.meta ->> 'name', ''), '角色') end as bot,
              coalesce(n.value ->> 'mention', 'true') <> 'false' as at_on, coalesce(n.value ->> 'special', 'true') <> 'false' as fav_on,
              many and case when jsonb_typeof(at_) = 'array' then at_ ? 'all' or at_ ? a.user_id::text or at_ @> jsonb_build_array(jsonb_build_object('id', a.user_id))
                else m.kind = 'text' and (strpos(m.body, '@' || p.nickname) > 0 or (a.nick <> '' and strpos(m.body, '@' || a.nick) > 0)) end as said,
              many and m.reply_to is not null and exists (select from public.warmth_link_messages o where o.id = m.reply_to and o.sender_id = a.user_id) as quoted
            from public.warmth_link_members a join public.warmth_link_profiles p on p.id = a.user_id
              left join public.warmth_link_friends f on f.user_id = a.user_id and f.friend_id = m.sender_id
              left join public.warmth_link_prefs n on n.user_id = a.user_id and n.key = 'notify'
           where a.room_id = m.room_id and a.user_id <> m.sender_id and not coalesce(f.hidden, false)
             and not exists (select from public.warmth_link_blocks b where b.user_id = a.user_id and b.blocked_id = m.sender_id)) x
       where not x.muted or ((x.said or x.quoted) and x.at_on and x.s -> 'loud' ->> 'mention' = 'true') or (x.fav and x.fav_on and x.s -> 'loud' ->> 'special' = 'true')) y
     where y.kind is not null group by y.pal, y.bot, y.hit, y.kind
  loop
    perform public.warmth_link__push(g.ids, g.kind, case when many then head else g.pal end,
      case when many or g.bot is not null then coalesce(g.bot, g.pal) || ' ' || place else '' end || coalesce(g.hit, '傳了一則訊息'),
      '/link/room/' || m.room_id, case when g.hit is null then 'room:' else 'at:' end || m.room_id);
  end loop;
end $$;

create or replace function public.warmth_link__base_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_link_media f where (f.at < now() - interval '2 days' and not exists (select from public.warmth_link_media_uses u where u.media = f.id)) or (f.have < f.parts and f.at < now() - interval '1 day');
  get diagnostics n = row_count;
  delete from public.warmth_link_prefs where key like 'draft:%' and at < now() - interval '90 days';
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-sweep', '41 19 * * *', 'select public.warmth_link__base_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 誰看得到 ---------- */
-- 主頁、名片、動態、坑單共用同一套「給誰看」。me＝只有自己；friends＝好友；tags＝帶這些標籤的（或名單裡的）好友；except＝這些標籤和名單以外的好友；all＝所有人。
-- 封鎖一律看不到；保護中的帳號選「所有人」也只到好友。
create or replace function public.warmth_link__sees(p_me uuid, p_owner uuid, p_who text, p_tags uuid[] default null, p_people uuid[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_me = p_owner then true
    when p_me is null or p_owner is null or public.warmth_link__is_blocked(p_me, p_owner) then false
    when p_who = 'all' and not public.warmth_link__minor(p_owner) then true
    when p_who not in ('all', 'friends', 'tags', 'except') or not public.warmth_link__is_friend(p_owner, p_me) then false
    when p_who in ('all', 'friends') then true
    else (p_who = 'tags') = (p_me = any (coalesce(p_people, '{}')) or exists (
      select from public.warmth_link_tag_members where pid = p_owner and friend = p_me and tag = any (coalesce(p_tags, '{}'))))
  end
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_prefs', 'warmth_link_media', 'warmth_link_media_parts', 'warmth_link_media_uses', 'warmth_link_reports', 'warmth_link_ai_scopes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link_prefs', 'warmth_link_pref_set', 'warmth_link_media_put', 'warmth_link_media', 'warmth_link_media_mine', 'warmth_link_media_drop',
    'warmth_link__media_use', 'warmth_link__due', 'warmth_link__push', 'warmth_link__push_off', 'warmth_link__report', 'warmth_link_ai_scope', 'warmth_link_ai_scopes',
    'warmth_link__ai_lines', 'warmth_link__may', 'warmth_link__speak', 'warmth_link__sent', 'warmth_link__base_sweep', 'warmth_link__sees']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.proname = any (array['warmth_link__ai_lines']) then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

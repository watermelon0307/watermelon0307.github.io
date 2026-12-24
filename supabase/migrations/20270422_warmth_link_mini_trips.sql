-- 一起學習（os/mini/study）要的伺服器規則，加上旅行、學習的幾個上限。
--   測驗：答案和解釋由伺服器收著（vault），交卷才批改、才看得到；成績只有出題的人和作答的人看得到。
--   自習室：同一個計時器，到點的通知由伺服器排（手機鎖著也收得到）；暫停、跳過時一起改。
--   學習計畫：多一種 study/plan。
--   觀影清單：多一個標記 at（自己補到第幾集）。seen 只在看完時放，足跡和回顧靠它算「一起看完」。
-- 旅行手帳、閱讀清單的資料沿用 20270407 的規則表。
-- 需要 20270404_warmth_link_base、20270407_warmth_link_mini。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 規則 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('travel', 'trip', 'any', 'any',    'lead',   'no', '{"star":{}}',                       false, false, 80,   4000, 16000),   -- 每天的標題、匯率都放在 data
  ('watch',  'film', 'any', 'any',    'lead',   'no', '{"score":{"size":400},"seen":{"size":100},"at":{"size":120},"want":{}}', false, false, 2000, 2000, 6000),
  ('study',  'log',  'any', 'author', 'author', 'no', '{"like":{}}',                       false, false, 5000, 500,  1500),    -- 一個人一個月一筆，日子當鍵
  ('study',  'quiz', 'any', 'author', 'lead',   'no', '{"star":{}}',                       false, false, 500,  2000, 40000),   -- 成績不放標記（標記全群看得到），放 warmth_study_tries
  ('study',  'plan', 'any', 'any',    'lead',   'no', '{"tick":{"size":1200},"like":{}}',  false, false, 100,  2000, 6000)     -- 每個人自己打勾的次數記在自己的標記
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

/* ---------- 成績 ---------- */
create table if not exists public.warmth_study_tries (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  quiz uuid not null references public.warmth_mini_items(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 24000),
  good text[] not null default '{}',      -- 答對、答錯的題目編號
  bad text[] not null default '{}',
  whole boolean not null default true,    -- 整份做完；false＝從題庫抽的幾題
  secs integer not null default 0 check (secs between 0 and 86400),
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_study_tries_quiz on public.warmth_study_tries (quiz, pid, at desc);
create index if not exists warmth_study_tries_pid on public.warmth_study_tries (pid);
create index if not exists warmth_study_tries_room on public.warmth_study_tries (room_id, at desc);

/* ---------- 題目：答案另外收 ---------- */
-- 比對填空：全形半形、大小寫、空白、句尾標點不算錯
create or replace function public.warmth_link__study_plain(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(lower(regexp_replace(normalize(coalesce(p, ''), NFKC), '\s+', '', 'g')), '[。．.，,、！!？?；;：:]+$', '')
$$;

create or replace function public.warmth_link__study_right(p_kind text, p_key jsonb, p_answer jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if p_answer is null or p_key is null or jsonb_typeof(p_answer) = 'null' then return false; end if;
  if p_kind = 'yes' then return p_answer = p_key; end if;
  if p_kind = 'pick' then return jsonb_typeof(p_answer) = 'array' and p_answer @> p_key and p_key @> p_answer; end if;
  return jsonb_typeof(p_answer) = 'string' and exists (select from jsonb_array_elements_text(p_key) x where public.warmth_link__study_plain(x) = public.warmth_link__study_plain(p_answer #>> '{}'));
end $$;

-- 存進來的題目 { id, t:'pick|yes|fill', q, o?, a, w?, s?, p? }：a（答案）、w（解釋）搬進 vault，其他的留在 data 給大家看。
-- 改題目時沒有帶 a 的那幾題，沿用原本收著的答案。
create or replace function public.warmth_link__study_seal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare q jsonb; n integer := 0; k text; t text; a jsonb; w text; o jsonb; was jsonb := '{}'::jsonb; keep jsonb := '{}'::jsonb; face jsonb := '[]'::jsonb; seen text[] := '{}'; words text := ''; size_ integer;
begin
  if tg_op = 'UPDATE' then
    if new.data is not distinct from old.data then new.vault := old.vault; return new; end if;
    was := coalesce(old.vault, '{}'::jsonb);
  end if;
  if jsonb_typeof(new.data -> 'q') is distinct from 'array' or new.data -> 'q' = '[]'::jsonb then raise exception 'LINK_BAD: 還沒有題目'; end if;
  if jsonb_array_length(new.data -> 'q') > 100 then raise exception 'LINK_LIMIT: 一份最多 100 題，分成兩份'; end if;
  for q in select * from jsonb_array_elements(new.data -> 'q') loop
    n := n + 1; k := q ->> 'id'; t := q ->> 't';
    if jsonb_typeof(q) <> 'object' or coalesce(k, '') !~ '^[a-z0-9]{1,16}$' or k = any (seen) or coalesce(t, '') not in ('pick', 'yes', 'fill') then raise exception 'LINK_BAD: 第 % 題的格式不對', n; end if;
    seen := seen || k;
    if length(btrim(coalesce(q ->> 'q', ''))) not between 1 and 500 then raise exception 'LINK_BAD: 第 % 題的題目要有 1 到 500 個字', n; end if;
    if q ? 'a' and jsonb_typeof(q -> 'a') <> 'null' then a := q -> 'a'; w := left(coalesce(q ->> 'w', ''), 800);
    else a := was -> k -> 'a'; w := coalesce(was -> k ->> 'w', ''); end if;
    o := null; size_ := 0;
    if t = 'pick' then
      o := q -> 'o';
      if jsonb_typeof(o) is distinct from 'array' then raise exception 'LINK_BAD: 第 % 題要有 2 到 8 個選項', n; end if;
      size_ := jsonb_array_length(o);
      if size_ not between 2 and 8 or exists (select from jsonb_array_elements(o) x where jsonb_typeof(x) <> 'string' or length(btrim(x #>> '{}')) not between 1 and 200) then raise exception 'LINK_BAD: 第 % 題要有 2 到 8 個選項', n; end if;
      if jsonb_typeof(a) is distinct from 'array' or jsonb_array_length(a) not between 1 and size_
        or exists (select from jsonb_array_elements(a) x where jsonb_typeof(x) <> 'number' or x::text !~ '^[0-9]$' or x::text::integer >= size_)
        or (select count(distinct x) from jsonb_array_elements(a) x) <> jsonb_array_length(a) then raise exception 'LINK_BAD: 第 % 題還沒選正確答案', n; end if;
    elsif t = 'yes' then
      if jsonb_typeof(a) is distinct from 'boolean' then raise exception 'LINK_BAD: 第 % 題還沒選對或錯', n; end if;
    else
      if jsonb_typeof(a) = 'string' then a := jsonb_build_array(a); end if;
      if jsonb_typeof(a) is distinct from 'array' or jsonb_array_length(a) not between 1 and 8
        or exists (select from jsonb_array_elements(a) x where jsonb_typeof(x) <> 'string' or length(x #>> '{}') > 80 or public.warmth_link__study_plain(x #>> '{}') = '') then raise exception 'LINK_BAD: 第 % 題還沒寫答案', n; end if;
    end if;
    keep := keep || jsonb_build_object(k, jsonb_strip_nulls(jsonb_build_object('a', a, 'w', nullif(w, ''))));
    face := face || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id', k, 't', t, 'q', btrim(q ->> 'q'), 'o', o, 'm', case when t = 'pick' and jsonb_array_length(a) > 1 then true end,
      's', nullif(left(btrim(coalesce(q ->> 's', '')), 20), ''), 'p', case when q ->> 'p' ~ '^[0-9a-f-]{36}$' then q ->> 'p' end)));
    words := words || ' ' || (q ->> 'q') || ' ' || coalesce(o::text, '') || ' ' || w;
  end loop;
  perform public.warmth_link__safe(words);
  new.data := jsonb_set(new.data, '{q}', face); new.vault := keep;
  return new;
end $$;
drop trigger if exists warmth_study_seal on public.warmth_mini_items;
create trigger warmth_study_seal before insert or update of data on public.warmth_mini_items
  for each row when (new.app = 'study' and new.kind = 'quiz') execute function public.warmth_link__study_seal();

create or replace function public.warmth_link__study_try(t public.warmth_study_tries, p_full boolean) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'quiz', t.quiz, 'pid', t.pid, 'good', t.good, 'bad', t.bad, 'whole', t.whole, 'secs', t.secs, 'at', t.at)
    || case when p_full then jsonb_build_object('answers', t.answers) else '{}'::jsonb end
$$;

-- 交卷。p_answers＝{ 測驗編號: { 題目編號: 答案 } }：一份就是整份交，好幾份就是從題庫抽的。沒寫的題目給 null。
-- 回傳這次的成績，還有這幾題的答案與解釋。
create or replace function public.warmth_link_study_hand(p_room uuid, p_answers jsonb, p_secs integer default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); qz text; ans jsonb; i public.warmth_mini_items; q jsonb; k text; v bigint; ok text[]; no_ text[]; kept jsonb; total integer;
  row_ public.warmth_study_tries; tries jsonb := '[]'::jsonb; keys jsonb := '{}'::jsonb; key_ jsonb; full_ boolean; owners uuid[] := '{}'; n integer; hushed boolean := false;
begin
  n := case when jsonb_typeof(p_answers) = 'object' then (select count(*) from jsonb_object_keys(p_answers)) else 0 end;
  if n < 1 then raise exception 'LINK_BAD: 沒有要交的答案'; end if;
  if n > 40 or octet_length(p_answers::text) > 60000 then raise exception 'LINK_TOO_BIG: 一次交太多了，分幾次'; end if;
  perform public.warmth_link__hit(me, 'quiz', 40, interval '10 minutes', '交得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  if to_regprocedure('public.warmth_link__held(uuid,text)') is not null then hushed := public.warmth_link__held(me, 'mute') is not null; end if;
  for qz, ans in select * from jsonb_each(p_answers) loop
    if qz !~ '^[0-9a-f-]{36}$' or jsonb_typeof(ans) <> 'object' then raise exception 'LINK_BAD: 答案的格式不對'; end if;
    select * into i from public.warmth_mini_items where id = qz::uuid and room_id = rid and app = 'study' and kind = 'quiz' and not gone for update;
    if i.id is null then raise exception 'LINK_GONE: 這份題目已經不在了'; end if;
    ok := '{}'; no_ := '{}'; kept := '{}'; key_ := '{}'; total := 0;
    for q in select * from jsonb_array_elements(i.data -> 'q') loop
      total := total + 1; k := q ->> 'id';
      if not ans ? k then continue; end if;
      if octet_length((ans -> k)::text) > 1000 then raise exception 'LINK_TOO_BIG: 答案太長了'; end if;
      if public.warmth_link__study_right(q ->> 't', i.vault -> k -> 'a', ans -> k) then ok := ok || k; else no_ := no_ || k; end if;
      kept := kept || jsonb_build_object(k, case when hushed and k = any (no_) and i.author is distinct from me and (ans -> k)::text !~ '^([][0-9, ]*|true|false)$' then null else ans -> k end);   -- 暫停發言的人照樣能作答；答錯的字不留給出題的人看
      key_ := key_ || jsonb_build_object(k, i.vault -> k);
    end loop;
    if cardinality(ok) + cardinality(no_) = 0 then raise exception 'LINK_GONE: 題目改過了，重新打開再做'; end if;
    full_ := n = 1 and cardinality(ok) + cardinality(no_) = total;
    insert into public.warmth_study_tries(room_id, quiz, pid, answers, good, bad, whole, secs) values (rid, i.id, me, kept, ok, no_, full_, greatest(0, least(86400, coalesce(p_secs, 0)))) returning * into row_;
    delete from public.warmth_study_tries where quiz = i.id and pid = me and id not in (select id from public.warmth_study_tries where quiz = i.id and pid = me order by at desc limit 30);
    update public.warmth_mini_items set rev = v where id = i.id;   -- 出題的人那邊靠這個知道有新的成績
    tries := tries || jsonb_build_array(public.warmth_link__study_try(row_, true)); keys := keys || jsonb_build_object(i.id, key_);
    if i.author is distinct from me and i.author is not null and not public.warmth_link__is_blocked(i.author, me) then
      owners := owners || i.author;
      if full_ then perform public.warmth_link__push(array[i.author], 'mini', public.warmth_link__name(me), '做完了你出的題目', '/link/mini/' || rid || '/study/' || i.id, 'quiz:' || i.id); end if;
    end if;
  end loop;
  if cardinality(owners) > 0 then perform public.warmth_link__wake(owners, 'mini'); end if;
  return jsonb_build_object('tries', tries, 'keys', keys);
end $$;

-- 看得到的成績：我自己做的，和別人做我出的題目。給 p_quiz 就連當時寫的答案一起
create or replace function public.warmth_link_study_tries(p_room uuid, p_quiz uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me);
begin
  return jsonb_build_object('tries', (select coalesce(jsonb_agg(public.warmth_link__study_try(x, p_quiz is not null) order by x.at desc), '[]'::jsonb) from (
    select t.* from public.warmth_study_tries t join public.warmth_mini_items i on i.id = t.quiz and not i.gone
     where t.room_id = rid and (t.pid = me or i.author = me) and (p_quiz is null or t.quiz = p_quiz)
       and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = t.pid)
     order by t.at desc limit case when p_quiz is null then 600 else 200 end) x));
end $$;

-- 答案與解釋：出題的人看全部；其他人只看自己交過的那幾題
create or replace function public.warmth_link_study_key(p_quiz uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; mine text[];
begin
  select * into i from public.warmth_mini_items where id = p_quiz and app = 'study' and kind = 'quiz' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這份題目已經不在了'; end if;
  perform public.warmth_link__mini_room(i.room_id, me);
  if i.author = me or i.state = 'done' then return jsonb_build_object('key', coalesce(i.vault, '{}'::jsonb)); end if;
  select array_agg(distinct x) into mine from public.warmth_study_tries t cross join lateral unnest(t.good || t.bad) x where t.quiz = i.id and t.pid = me;
  return jsonb_build_object('key', (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(i.vault) where key = any (coalesce(mine, '{}'))));
end $$;

/* ---------- 自習室：到點的通知 ---------- */
-- 計時器放在 room.data：f 專注、r 休息、l 長休息（分鐘）、k 幾輪一次長休息、t0 開始的時間（毫秒）、hold 暫停時已經過了多久。
-- 接下來的兩個轉折（專注結束、休息結束）。算法跟 os/mini/study-model.mjs 的 turn() 一樣，兩邊要一起改。
create or replace function public.warmth_link__study_next(d jsonb, p_now bigint) returns table (at_ bigint, phase text, mins integer)
language plpgsql immutable set search_path = '' as $$
declare f integer; r integer; l integer; k integer; t0 bigint; one bigint; base bigint; t bigint; n integer; i integer;
begin
  if coalesce(d ->> 't0', '') !~ '^[0-9]{12,14}$' or d ? 'hold' then return; end if;
  f := case when d ->> 'f' ~ '^[0-9]{1,3}$' then greatest(1, (d ->> 'f')::integer) else 25 end; r := case when d ->> 'r' ~ '^[0-9]{1,3}$' then greatest(1, (d ->> 'r')::integer) else 5 end;
  l := case when d ->> 'l' ~ '^[0-9]{1,3}$' then greatest(1, (d ->> 'l')::integer) else 15 end; k := case when d ->> 'k' ~ '^[0-9]{1,2}$' then greatest(1, (d ->> 'k')::integer) else 4 end;
  t0 := (d ->> 't0')::bigint; if p_now < t0 then return; end if;
  one := (k * f + (k - 1) * r + l) * 60000::bigint; base := t0 + ((p_now - t0) / one) * one; n := 0; t := base;
  for i in 1..(2 * k + 2) loop
    if i % 2 = 1 then t := t + f * 60000::bigint; phase := case when ((i + 1) / 2 - 1) % k = k - 1 then 'long' else 'rest' end; mins := case when phase = 'long' then l else r end;
    else t := t + (case when (i / 2 - 1) % k = k - 1 then l else r end) * 60000::bigint; phase := 'focus'; mins := f; end if;
    if t > p_now then at_ := t; n := n + 1; return next; if n = 2 then return; end if; end if;
  end loop;
end $$;

-- p_who：me＝只排我的；all＝計時器剛開始、暫停、跳過，在場的人全部重排；off＝我正看著畫面，先不用通知我
create or replace function public.warmth_link_study_bell(p_item uuid, p_who text default 'me') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; rid uuid; now_ bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint; there uuid[]; p uuid; j integer := 0; x record;
begin
  if coalesce(p_who, '') not in ('me', 'all', 'off') then raise exception 'LINK_BAD: 沒有這個操作'; end if;
  select * into i from public.warmth_mini_items where id = p_item and app = 'study' and kind = 'room' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這間自習室已經不在了'; end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  perform public.warmth_link__hit(me, 'bell', 60, interval '10 minutes', '按得太快了，休息一下');
  select coalesce(array_agg(m.pid order by m.pid), '{}') into there from public.warmth_mini_marks m where m.item = i.id and m.kind = 'here' and (p_who = 'all' or m.pid = me)
    and case when m.value ->> 'until' ~ '^[0-9]{12,14}$' then (m.value ->> 'until')::bigint > now_ else false end;
  foreach p in array (case when me = any (there) then there else there || me end) loop
    for j in 1..2 loop perform public.warmth_link__push_off(p, 'study:' || i.id || ':' || j); end loop;
  end loop;
  if p_who = 'off' or cardinality(there) = 0 then return jsonb_build_object('n', 0); end if;
  j := 0;
  for x in select * from public.warmth_link__study_next(i.data, now_) loop
    j := j + 1;
    perform public.warmth_link__push(there, 'mini', case x.phase when 'focus' then '休息結束' else '專注結束' end,
      case x.phase when 'focus' then '下一輪 ' || x.mins || ' 分鐘' when 'long' then '長休息 ' || x.mins || ' 分鐘' else '休息 ' || x.mins || ' 分鐘' end,
      '/link/mini/' || rid || '/study/' || i.id, 'study:' || i.id || ':' || j, make_interval(secs => (x.at_ - now_) / 1000.0));
  end loop;
  return jsonb_build_object('n', j);
end $$;

/* ---------- 匯出 ---------- */
create or replace function public.warmth_link__export_study(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('quiz', case when public.warmth_link__mini_seen(p_me, i, t.at) then i.title end, 'right', cardinality(t.good), 'wrong', cardinality(t.bad), 'whole', t.whole, 'seconds', t.secs, 'answers', t.answers, 'at', t.at) order by t.at), '[]'::jsonb)
  from public.warmth_study_tries t join public.warmth_mini_items i on i.id = t.quiz where t.pid = p_me
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_study_tries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__study_plain', 'warmth_link__study_right', 'warmth_link__study_seal', 'warmth_link__study_try', 'warmth_link_study_hand',
    'warmth_link_study_tries', 'warmth_link_study_key', 'warmth_link__study_next', 'warmth_link_study_bell', 'warmth_link__export_study']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

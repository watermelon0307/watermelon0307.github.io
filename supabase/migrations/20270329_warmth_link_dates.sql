-- 共同日程的提醒、投票的選票檢查、問答區的通知。
-- 需要 20270312（__push）、20270314（__called）與 20270315（warmth_mini_items、warmth_mini_marks）。可以重複執行。
--
-- 為什麼要在伺服器做：
-- · 提醒要在 App 關著的時候也會響，而且每週重複的活動每一次都要響。
-- · 投票的「匿名」「截止才公開」「一人最多選幾個」是對投票的人的承諾，不能只靠畫面守住。
begin;
set local lock_timeout = '5s';

/* ---------- 投票：選票對不對 ---------- */
-- data：options 選項（空字串＝留給大家加的空位）；many、max 複選；rank 排名次；secret 匿名；show=closed 截止才公開；open 可以自己加選項。
-- 選票 {o:[…]}：一般是選項的編號；排名投票是「名次 × 12 ＋ 編號」，照名次排好（匿名的時候只拿得到每個數字出現幾次，名次才不會不見）。
create or replace function public.warmth_link__poll_real(i public.warmth_mini_items) returns integer[]
language sql stable security definer set search_path = '' as $$
  select array(select (n - 1)::integer from jsonb_array_elements(case when jsonb_typeof(i.data -> 'options') = 'array' then i.data -> 'options' else '[]'::jsonb end) with ordinality o(v, n)
      where jsonb_typeof(v) = 'string' and btrim(v #>> '{}') <> '')
    || array(select (c.data ->> 'i')::integer from public.warmth_mini_items c where c.parent = i.id and c.app = 'poll' and c.kind = 'option' and not c.gone and c.data ->> 'i' ~ '^\d{1,2}$')
$$;

create or replace function public.warmth_link__poll_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare i public.warmth_mini_items; o jsonb := new.value -> 'o'; ids integer[]; real_ integer[]; late_ boolean;
begin
  if new.kind not in ('vote', 'late') then return new; end if;
  select * into i from public.warmth_mini_items where id = new.item;
  if i.app <> 'poll' or i.kind <> 'poll' then return new; end if;
  -- 記名、截止才公開的票放 late（截止前伺服器只給票數），其他放 vote。放錯格子等於提早公開
  late_ := i.data ->> 'show' = 'closed' and coalesce(i.data ->> 'secret', '') <> 'true';
  if (new.kind = 'late') <> coalesce(late_, false) then raise exception 'LINK_BAD: 投票的規則剛剛改過，重新打開再投一次'; end if;
  if jsonb_typeof(o) is distinct from 'array' or jsonb_array_length(o) not between 1 and 12 or exists (select from jsonb_array_elements(o) x where jsonb_typeof(x) <> 'number' or x::text !~ '^\d{1,3}$') then raise exception 'LINK_BAD: 選項不對，重新整理一下再投'; end if;
  ids := array(select x::integer from jsonb_array_elements_text(o) with ordinality t(x, n) order by n);
  real_ := public.warmth_link__poll_real(i);
  if i.data ->> 'rank' = 'true' then
    if exists (select from unnest(ids) with ordinality t(c, n) where c / 12 <> n - 1 or not (c % 12) = any (real_)) or (select count(distinct c % 12) from unnest(ids) c) <> cardinality(ids) then raise exception 'LINK_BAD: 名次不對，重新整理一下再投'; end if;
  else
    if not ids <@ real_ or (select count(distinct c) from unnest(ids) c) <> cardinality(ids) then raise exception 'LINK_BAD: 這個選項已經不在了，重新整理一下再投'; end if;
    if cardinality(ids) > (case when i.data ->> 'many' = 'true' then coalesce(public.warmth_link__int(i.data, 'max', 1, 12), 12) else 1 end) then raise exception 'LINK_BAD: 超過可以選的數目了'; end if;
  end if;
  new.value := jsonb_build_object('o', o);
  return new;
end $$;
drop trigger if exists warmth_link_poll_vote on public.warmth_mini_marks;
create trigger warmth_link_poll_vote before insert or update on public.warmth_mini_marks for each row when (new.kind in ('vote', 'late')) execute function public.warmth_link__poll_vote();

-- 有人投了之後，規則和已經有的選項就鎖住：匿名不能改成記名，選項不能換成別的意思。題目、說明、截止時間、加新選項照常
create or replace function public.warmth_link__poll_lock() returns trigger
language plpgsql security definer set search_path = '' as $$
declare up public.warmth_mini_items; k text; n integer;
begin
  if new.app <> 'poll' then return new; end if;
  if new.kind = 'poll' then
    if tg_op = 'INSERT' or new.gone or not exists (select from public.warmth_mini_marks where item = new.id and kind in ('vote', 'late')) then return new; end if;
    foreach k in array array['secret', 'show', 'many', 'max', 'rank'] loop
      if (old.data -> k) is distinct from (new.data -> k) then raise exception 'LINK_BAD: 已經有人投了，投票的方式不能再改'; end if;
    end loop;
    if exists (select from jsonb_array_elements(case when jsonb_typeof(old.data -> 'options') = 'array' then old.data -> 'options' else '[]'::jsonb end) with ordinality o(v, at_)
        where jsonb_typeof(v) = 'string' and v <> '""'::jsonb and v is distinct from new.data -> 'options' -> (at_ - 1)::integer) then raise exception 'LINK_BAD: 已經有人投了，選項只能加、不能改'; end if;
    return new;
  end if;
  -- 大家自己加的選項：編號由伺服器給，兩個人同時加也不會撞在一起
  if new.kind <> 'option' then return new; end if;
  select * into up from public.warmth_mini_items where id = new.parent and app = 'poll' and kind = 'poll' and not gone;
  if tg_op = 'UPDATE' then
    if new.gone and not old.gone or up.id is null then return new; end if;
    if (old.data -> 'i') is distinct from (new.data -> 'i') or old.parent is distinct from new.parent then raise exception 'LINK_BAD: 選項不能搬到別的投票'; end if;
    if old.title is distinct from new.title and exists (select from public.warmth_mini_marks m cross join lateral jsonb_array_elements_text(m.value -> 'o') c where m.item = up.id and m.kind in ('vote', 'late') and c::integer % 12 = (old.data ->> 'i')::integer) then raise exception 'LINK_BAD: 已經有人投了，選項不能再改'; end if;
    return new;
  end if;
  if up.id is null then raise exception 'LINK_GONE: 這個投票已經不在了'; end if;
  if public.warmth_link__mini_closed(up) then raise exception 'LINK_TOO_LATE: 已經截止了'; end if;
  if up.data ->> 'open' is distinct from 'true' and not public.warmth_link__mini_may(up, 'lead', up.room_id, new.author) then raise exception 'LINK_FORBIDDEN: 這個投票不能自己加選項'; end if;
  if btrim(new.title) = '' then raise exception 'LINK_BAD: 寫一下選項是什麼'; end if;
  -- 刪掉的選項也算用過：編號重複利用的話，舊的票會變成投給新的選項
  select min(x) into n from generate_series(0, 11) x where not x = any (public.warmth_link__poll_real(up)) and not exists (select from public.warmth_mini_items c where c.parent = up.id and c.kind = 'option' and c.data ->> 'i' = x::text);
  if n is null then raise exception 'LINK_LIMIT: 選項最多 12 個'; end if;
  new.data := new.data || jsonb_build_object('i', n);
  return new;
end $$;
drop trigger if exists warmth_link_poll_lock on public.warmth_mini_items;
create trigger warmth_link_poll_lock before insert or update of title, data, parent, gone on public.warmth_mini_items for each row when (new.app = 'poll') execute function public.warmth_link__poll_lock();

/* ---------- 日程：下一次是什麼時候 ---------- */
create or replace function public.warmth_link__cal_zone(p_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(p_name, '') !~ '^[A-Za-z0-9_+/-]{1,64}$' then return 'Asia/Taipei'; end if;
  perform now() at time zone p_name; return p_name;
exception when others then return 'Asia/Taipei';
end $$;

-- p_after 之後第一次開始的時間。算法跟 os/mini/calendar/days.mjs 的 times() 一樣：照牆上的時間重複，沒有那一天的月份跳過
create or replace function public.warmth_link__cal_next(i public.warmth_mini_items, p_after timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := i.data; z text := public.warmth_link__cal_zone(i.data ->> 'tz'); r text := i.data ->> 'repeat'; w timestamp; a timestamp := p_after at time zone z; t timestamp; last_ date; step integer; n integer;
begin
  if i.due is null then return null; end if;
  w := case when d ->> 'allDay' = 'true' and d ->> 'start' ~ '^\d{4}-\d{2}-\d{2}' then left(d ->> 'start', 10)::date::timestamp else i.due at time zone z end;
  if r is null or r not in ('day', 'week', 'week2', 'month', 'year') then return case when w at time zone z > p_after then w at time zone z end; end if;
  step := case r when 'day' then 1 when 'week' then 7 when 'week2' then 14 end;
  if d ->> 'stop' ~ '^\d{4}-\d{2}-\d{2}$' then last_ := (d ->> 'stop')::date; end if;
  n := greatest(0, case when step is not null then (a::date - w::date) / step
    when r = 'month' then (extract(year from a) - extract(year from w)) * 12 + extract(month from a) - extract(month from w) else extract(year from a) - extract(year from w) end)::integer;
  for x in 0..800 loop
    t := w + case when step is not null then make_interval(days => step * n) when r = 'month' then make_interval(months => n) else make_interval(years => n) end;
    n := n + 1;
    if t::date > last_ then return null; end if;
    continue when (step is null and extract(day from t) <> extract(day from w)) or d ? ('x' || to_char(t, 'YYYY-MM-DD'));
    if t at time zone z > p_after then return t at time zone z; end if;
  end loop;
  return null;
exception when others then return null;   -- 日期寫壞了：不提醒就好，不能讓活動存不進去
end $$;

/* ---------- 日程：提醒 ---------- */
-- 每個有提醒的活動只記「下一次要響的時間」，響過再算下一次
create table if not exists public.warmth_link_rings (
  item uuid primary key references public.warmth_mini_items(id) on delete cascade,
  at timestamptz not null,
  start timestamptz not null,   -- 那一次活動的開始
  off integer not null          -- 提前幾分鐘；整天的活動可以是負的（當天早上 9 點＝-540）
);
create index if not exists warmth_link_rings_at on public.warmth_link_rings (at);

create or replace function public.warmth_link__ring_set(i public.warmth_mini_items, p_after timestamptz) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare m integer; s timestamptz; best timestamptz; start_ timestamptz; off_ integer;
begin
  if not i.gone and i.state = '' and i.due is not null and jsonb_typeof(i.data -> 'remind') = 'array' then
    for m in select x::integer from jsonb_array_elements_text(i.data -> 'remind') x where x ~ '^-?\d{1,5}$' limit 5 loop
      continue when m not between -1440 and 40320;
      s := public.warmth_link__cal_next(i, p_after + make_interval(mins => m));
      if s is not null and (best is null or s - make_interval(mins => m) < best) then best := s - make_interval(mins => m); start_ := s; off_ := m; end if;
    end loop;
  end if;
  if best is null then delete from public.warmth_link_rings where item = i.id;
  else insert into public.warmth_link_rings(item, at, start, off) values (i.id, best, start_, off_) on conflict (item) do update set at = excluded.at, start = excluded.start, off = excluded.off; end if;
end $$;

-- 這一次要通知誰：被邀的人裡，說不能到的不吵；關掉聊天提醒的，只有說過會到才通知
create or replace function public.warmth_link__cal_who(i public.warmth_mini_items, p_start timestamptz) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select m.user_id from public.warmth_link_members m
      left join public.warmth_mini_marks j on j.item = i.id and j.kind = 'join' and j.pid = m.user_id
      cross join lateral (select coalesce(j.value -> 'x' ->> to_char(p_start at time zone public.warmth_link__cal_zone(i.data ->> 'tz'), 'YYYYMMDD'), j.value ->> 's') as s) v
    where m.room_id = i.room_id and v.s is distinct from 'no' and (v.s is not null or not m.muted)
      and (jsonb_typeof(i.data -> 'who') is distinct from 'array' or i.data -> 'who' ? m.user_id::text)
      and not exists (select from public.warmth_link_blocks b where b.user_id = m.user_id and b.blocked_id = i.author))
$$;

create or replace function public.warmth_link__cal_when(i public.warmth_mini_items, p_start timestamptz) returns text
language plpgsql stable security definer set search_path = '' as $$
declare z text := public.warmth_link__cal_zone(i.data ->> 'tz'); s timestamp := p_start at time zone z; g integer := s::date - (now() at time zone z)::date;
begin
  return case g when 0 then '今天' when 1 then '明天' when 2 then '後天' else extract(month from s)::integer || ' 月 ' || extract(day from s)::integer || ' 日' end
    || case when i.data ->> 'allDay' = 'true' then '' else ' ' || to_char(s, 'HH24:MI') end
    || case when coalesce(i.data ->> 'place', '') <> '' then '，' || left(i.data ->> 'place', 40) else '' end;
end $$;

create or replace function public.warmth_link__cal_ring() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ids uuid[]; say text; tag text;
begin
  perform public.warmth_link__ring_set(new, now());
  if tg_op = 'INSERT' or new.gone or old.gone or (new.state = old.state and new.due is not distinct from old.due and (new.data -> 'end') is not distinct from (old.data -> 'end') and (new.data -> 'place') is not distinct from (old.data -> 'place')) then return null; end if;
  if old.state = 'find' and new.state = '' then say := '時間定了：' || public.warmth_link__cal_when(new, new.due); tag := 'cal-set:';
  elsif new.state = 'canceled' and old.state = '' then say := '這次取消了'; tag := 'cal-off:';
  elsif new.state = '' and old.state = 'canceled' then
    -- 按錯馬上改回來：把還沒送出去的「取消了」收回就好；已經送出去的才再說一聲
    if old.changed > now() - interval '1 minute' then perform public.warmth_link__push_off(p, 'cal-off:' || new.id) from unnest(public.warmth_link__cal_who(new, coalesce(new.due, now()))) p; return null; end if;
    say := '照常舉行：' || public.warmth_link__cal_when(new, coalesce(public.warmth_link__cal_next(new, now()), new.due)); tag := 'cal-set:';
  elsif new.state = '' and old.state = '' and exists (select from public.warmth_mini_marks where item = new.id and kind = 'join' and value ->> 's' <> 'no') then say := '時間或地點改了，再確認一次能不能到'; tag := 'cal-move:';
  else return null; end if;
  ids := array_remove(public.warmth_link__cal_who(new, coalesce(new.due, now())), new.editor);
  perform public.warmth_link__push(ids, 'mini', left(new.title, 60), say, '/link/mini/' || new.room_id || '/calendar/' || new.id, tag || new.id, interval '1 minute');
  return null;
end $$;
drop trigger if exists warmth_link_cal_ring on public.warmth_mini_items;
create trigger warmth_link_cal_ring after insert or update of data, due, state, gone on public.warmth_mini_items for each row when (new.app = 'calendar' and new.kind = 'event') execute function public.warmth_link__cal_ring();

-- 每分鐘叫一次：時間到的提醒送出去，再排下一次。排程停過一陣子、晚了二十分鐘以上的就不補
create or replace function public.warmth_link__ring_tick() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rings; i public.warmth_mini_items; n integer := 0;
begin
  for r in select * from public.warmth_link_rings where at <= now() order by at limit 500 for update skip locked loop
    select * into i from public.warmth_mini_items where id = r.item;
    if r.at > now() - interval '20 minutes' then
      perform public.warmth_link__push(public.warmth_link__cal_who(i, r.start), 'remind', left(i.title, 60), public.warmth_link__cal_when(i, r.start), '/link/mini/' || i.room_id || '/calendar/' || i.id,
        'cal:' || i.id || ':' || (extract(epoch from r.start) / 60)::bigint || ':' || r.off, interval '0');
      n := n + 1;
    end if;
    perform public.warmth_link__ring_set(i, greatest(r.at, now() - interval '20 minutes'));
  end loop;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-rings', '* * * * *', 'select public.warmth_link__ring_tick()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 問答區：有人回答了我的問題、我的回答被選成正解 ---------- */
-- 只通知那一個人：還在聊天室、沒有關掉聊天提醒、沒有封鎖對方。一分鐘內改變主意（刪掉、不選了）就當沒發生過
create or replace function public.warmth_link__faq_ring() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ask public.warmth_mini_items := new; from_ uuid := new.editor; to_ uuid; old_ uuid; say text; tag text;
begin
  if new.kind = 'reply' then
    select * into ask from public.warmth_mini_items where id = new.parent;
    to_ := ask.author; tag := 'faq:' || ask.id;
    if tg_op = 'UPDATE' then
      if not new.gone or old.gone then return null; end if;
      perform public.warmth_link__push_off(to_, tag);   -- 同一分鐘裡還有別人也答了：改說那個人
      select x.author into from_ from public.warmth_mini_items x where x.parent = ask.id and x.kind = 'reply' and not x.gone and x.author <> to_ and x.made > now() - interval '1 minute' order by x.made desc limit 1;
      if from_ is null then return null; end if;
    end if;
    say := public.warmth_link__called(to_, new.room_id, from_) || '回答了你的問題';
  elsif new.kind = 'ask' and tg_op = 'UPDATE' and not new.gone and (new.data ->> 'best') is distinct from (old.data ->> 'best') then
    tag := 'faq-best:' || new.id;
    select author into old_ from public.warmth_mini_items where id::text = old.data ->> 'best' and parent = new.id;
    if old_ is not null then perform public.warmth_link__push_off(old_, tag); end if;
    select author into to_ from public.warmth_mini_items where id::text = new.data ->> 'best' and parent = new.id and kind = 'reply' and not gone;
    say := '你的回答被選成正解';
  end if;
  if to_ is null or to_ = new.editor or not exists (
    select from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id
     where m.room_id = new.room_id and m.user_id = to_ and not m.muted and not public.warmth_link__is_blocked(to_, from_) and (r.kind <> 'direct' or public.warmth_link__is_friend(r.a_id, r.b_id))) then return null; end if;
  perform public.warmth_link__push(array[to_], 'mini', say, left(ask.title, 60), '/link/mini/' || new.room_id || '/faq/' || ask.id, tag, interval '1 minute');
  return null;
end $$;
drop trigger if exists warmth_link_faq_ring on public.warmth_mini_items;
create trigger warmth_link_faq_ring after insert or update of data, gone on public.warmth_mini_items for each row when (new.app = 'faq') execute function public.warmth_link__faq_ring();

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  execute 'alter table public.warmth_link_rings enable row level security';
  execute 'revoke all on public.warmth_link_rings from public, anon, authenticated, service_role';
  -- 只處理這個檔案自己的函式：全部是內部用的，誰都不開放
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__poll_real', 'warmth_link__poll_vote', 'warmth_link__poll_lock', 'warmth_link__cal_zone', 'warmth_link__cal_next', 'warmth_link__ring_set',
    'warmth_link__cal_who', 'warmth_link__cal_when', 'warmth_link__cal_ring', 'warmth_link__ring_tick', 'warmth_link__faq_ring']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

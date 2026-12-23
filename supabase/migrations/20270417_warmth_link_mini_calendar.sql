-- 共同日程與投票（os/mini/calendar、os/mini/poll）要的伺服器規則。
-- 一定要成立的事：
--   1. 新的約定先是「還沒確認」（state=ask）。私聊要兩個人都說可以、群組由發起的人決定（或全員都可以），才會變成日程。
--      私聊新增的、從聊天認出來的，就算客戶端送「已確定」也會被改成還沒確認。
--   2. 改了時間，別人之前的回覆要重新確認；報名有上限時，照先後排候補，有人退出就遞補。
--   3. 投票有人投過之後，選項只能往後加、不能改字；匿名的永遠不能改成記名。排序的分數由這裡算，客戶端送來的不算數。
--   4. 投票只會結算一次。「每週觀影會」選出來的那一部，結算時順便放進共同日程與觀影清單。
--   5. 提醒由伺服器排（手機鎖著也收得到），每個人可以改自己的；改時間、取消、封鎖、解除好友就不提醒。推播只說「多久後有約」，不放標題。
-- 需要 20270403_warmth_link_contacts、20270404_warmth_link_base、20270407_warmth_link_mini。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 規則 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('calendar', 'event', 'any', 'lead', 'lead', 'no', '{"join":{"size":400,"stale":["start","end","place"]},"like":{}}', false, false, 1500, 2000, 6000),
  ('poll',     'poll',  'any', 'lead', 'lead', 'no', '{"vote":{"size":300,"secret":"opt","close":true},"like":{}}',     false, false, 600,  1000, 12000)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

-- 同一句話不會變成兩個約定；到期的投票找得快
create unique index if not exists warmth_mini_items_calmsg on public.warmth_mini_items (room_id, (data ->> 'msg')) where app = 'calendar' and kind = 'event' and not gone and data ? 'msg';
create index if not exists warmth_mini_items_polluntil on public.warmth_mini_items ((data ->> 'until')) where app = 'poll' and kind = 'poll' and not gone and state = '' and data ? 'until';

-- 下一次要提醒誰。told＝哪一次已經提醒過了，同一次不會提醒兩遍
create table if not exists public.warmth_mini_bells (
  item uuid not null references public.warmth_mini_items(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  ring timestamptz,
  at timestamptz,
  told timestamptz,
  primary key (item, pid)
);
create index if not exists warmth_mini_bells_ring on public.warmth_mini_bells (ring) where ring is not null;
create index if not exists warmth_mini_bells_pid on public.warmth_mini_bells (pid);

/* ---------- 時間 ---------- */
create or replace function public.warmth_link__cal_zone(p text) returns text
language plpgsql stable set search_path = '' as $$
begin
  if p ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}$' then perform now() at time zone p; return p; end if;
  return 'Asia/Taipei';
exception when others then return 'Asia/Taipei';
end $$;

-- 從 p_after 開始的下一次。重複的活動照「活動當地的時鐘」算，日光節約不會差一小時；31 號遇到小月是月底（os/mini/calendar-core.mjs 有一樣的一份）
create or replace function public.warmth_link__cal_next(p_due timestamptz, d jsonb, p_after timestamptz) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare z text; b timestamp; a timestamp; step interval; n integer; t timestamptz; day_ text;
begin
  if p_due is null then return null; end if;
  if coalesce(d ->> 'repeat', '') not in ('week', 'month', 'year') then return case when p_due >= p_after then p_due end; end if;
  z := public.warmth_link__cal_zone(d ->> 'tz'); b := p_due at time zone z; a := p_after at time zone z;
  case d ->> 'repeat'
    when 'week' then step := '7 days'; n := floor(extract(epoch from a - b) / 604800);
    when 'month' then step := '1 month'; n := (extract(year from a) - extract(year from b)) * 12 + extract(month from a) - extract(month from b);
    else step := '1 year'; n := extract(year from a) - extract(year from b);
  end case;
  n := greatest(0, n - 1);
  for k in n .. n + 130 loop
    t := (b + k * step) at time zone z; day_ := to_char(b + k * step, 'YYYY-MM-DD');
    if day_ > coalesce(d ->> 'stop', '9999') then return null; end if;
    if t >= p_after and not coalesce(d -> 'skip' ? day_, false) then return t; end if;
  end loop;
  return null;
end $$;

/* ---------- 報名 ---------- */
-- 說「會到」的人排第幾個（1 開始）；沒有要到就是 null。已經離開聊天室的人不佔位子
create or replace function public.warmth_link__cal_seat(p_item uuid, p_pid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select x.n::integer from (select m.pid, row_number() over (order by m.at, m.pid) n from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item
      join public.warmth_link_members u on u.room_id = i.room_id and u.user_id = m.pid
    where m.item = p_item and m.kind = 'join' and m.value ->> 's' = 'yes') x where x.pid = p_pid
$$;

-- 要參加的人是不是全部都說可以（改過時間的要重新說）
create or replace function public.warmth_link__cal_agreed(i public.warmth_mini_items) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select from public.warmth_link_members u where u.room_id = i.room_id
    and (jsonb_typeof(i.data -> 'who') is distinct from 'array' or i.data -> 'who' ? u.user_id::text)
    and not exists (select from public.warmth_mini_marks m where m.item = i.id and m.kind = 'join' and m.pid = u.user_id and m.value ->> 's' = 'yes' and not m.value ? 'stale'))
$$;

-- 重新算提醒：每個人自己設的優先，沒設就用活動的；候補、不會到、已取消的不提醒
create or replace function public.warmth_link__cal_bells(p_item uuid, p_pid uuid default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare i public.warmth_mini_items; k record; r integer; t timestamptz; cap integer; live boolean; was public.warmth_mini_bells;
begin
  select * into i from public.warmth_mini_items where id = p_item;
  if i.id is null then return; end if;
  live := not i.gone and i.state = ''; cap := public.warmth_link__int(i.data, 'cap', 2, 999);
  for k in select m.pid, m.value from public.warmth_mini_marks m where m.item = p_item and m.kind = 'join' and (p_pid is null or m.pid = p_pid or cap is not null) loop
    r := case when k.value ? 'r' then public.warmth_link__int(k.value, 'r', -1439, 40320) else public.warmth_link__int(i.data, 'remind', -1439, 40320) end;
    t := null; was := null;
    select * into was from public.warmth_mini_bells where item = p_item and pid = k.pid;
    if live and r is not null and (k.value ->> 's' = 'maybe' or k.value ->> 's' = 'yes' and (cap is null or public.warmth_link__cal_seat(p_item, k.pid) <= cap)) then
      t := public.warmth_link__cal_next(i.due, i.data, now() + make_interval(mins => r));
      while t is not null and (t = was.told or coalesce(k.value -> 'not' ? to_char(t at time zone public.warmth_link__cal_zone(i.data ->> 'tz'), 'YYYY-MM-DD'), false)) loop
        t := public.warmth_link__cal_next(i.due, i.data, t + interval '1 minute');
      end loop;
    end if;
    if t is null then
      if was.item is null then continue; end if;
      update public.warmth_mini_bells set ring = null, at = null where item = p_item and pid = k.pid;
      if not live or r is null or k.value ->> 's' not in ('yes', 'maybe') or i.due is distinct from was.told then perform public.warmth_link__push_off(k.pid, 'cal:' || p_item); end if;
    elsif was.at is distinct from t or was.ring is distinct from t - make_interval(mins => r) then
      insert into public.warmth_mini_bells(item, pid, ring, at) values (p_item, k.pid, t - make_interval(mins => r), t) on conflict (item, pid) do update set ring = excluded.ring, at = excluded.at;
      if was.told is null or was.told < now() then perform public.warmth_link__push_off(k.pid, 'cal:' || p_item); end if;
    end if;
  end loop;
  update public.warmth_mini_bells b set ring = null, at = null where b.item = p_item and b.ring is not null
    and not exists (select from public.warmth_mini_marks m where m.item = b.item and m.pid = b.pid and m.kind = 'join');
end $$;

/* ---------- 活動存進來之前 ---------- */
create or replace function public.warmth_link__cal_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d jsonb := new.data; o jsonb := '{}'::jsonb; back boolean := false; direct boolean; z text; s date; e date; t timestamptz; who jsonb; n integer;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if new.gone then return new; end if;
  if tg_op = 'UPDATE' then
    back := old.gone; o := old.data;
    if not back and (new.title, new.body, new.data, new.due, new.state) is not distinct from (old.title, old.body, old.data, old.due, old.state) then return new; end if;   -- 只是有人回覆
  end if;
  select kind = 'direct' into direct from public.warmth_link_rooms where id = new.room_id;
  if btrim(new.title) = '' then raise exception 'LINK_BAD: 先寫是什麼事'; end if;
  if new.state not in ('', 'ask', 'canceled') then raise exception 'LINK_BAD: 沒有這種狀態'; end if;
  z := public.warmth_link__cal_zone(d ->> 'tz'); d := d || jsonb_build_object('tz', z);
  begin
    if d ->> 'allDay' = 'true' then
      if coalesce(d ->> 'start', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce(d ->> 'end', '2000-01-01') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'x'; end if;
      s := (d ->> 'start')::date; e := coalesce((d ->> 'end')::date, s);
      if e < s or e > s + 366 then raise exception 'x'; end if;
      if e = s then d := d - 'end'; end if;
      new.due := s::timestamp at time zone z;
    else
      d := d - 'allDay' - 'start';
      if d ? 'end' then
        if d ->> 'end' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]+)?)?Z$' then raise exception 'x'; end if;
        t := (d ->> 'end')::timestamptz;
        if t <= new.due or t > new.due + interval '32 days' then raise exception 'x'; end if;
      end if;
    end if;
    if new.due is null or new.due < now() - interval '80 years' or new.due > now() + interval '80 years' then raise exception 'x'; end if;
  exception when others then raise exception 'LINK_BAD: 開始和結束的時間不對，再選一次'; end;
  if coalesce(d ->> 'repeat', '') not in ('week', 'month', 'year') then d := d - 'repeat' - 'stop' - 'skip'; end if;
  if coalesce(d ->> 'stop', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then d := d - 'stop'; end if;
  if jsonb_typeof(d -> 'skip') = 'array' then
    d := d || jsonb_build_object('skip', (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from (select distinct x from jsonb_array_elements_text(d -> 'skip') x where x ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' order by x desc limit 120) q));
  else d := d - 'skip'; end if;
  if public.warmth_link__int(d, 'remind', -1439, 40320) is null then d := d - 'remind'; end if;
  n := public.warmth_link__int(d, 'cap', 2, 999);
  if direct or n is null then d := d - 'cap'; end if;
  if direct or jsonb_typeof(d -> 'who') is distinct from 'array' then d := d - 'who';
  else
    select jsonb_agg(u.user_id order by u.user_id) into who from public.warmth_link_members u where u.room_id = new.room_id and d -> 'who' ? u.user_id::text;
    if jsonb_array_length(who) > 100 then raise exception 'LINK_LIMIT: 一次最多選 100 個人，要找全部的人就不用選'; end if;
    d := case when who is null then d - 'who' else d || jsonb_build_object('who', who) end;
  end if;
  if public.warmth_link__line(d ->> 'place', 80) = '' then d := d - 'place';
  else d := d || jsonb_build_object('place', public.warmth_link__line(d ->> 'place', 80)); perform public.warmth_link__safe(d ->> 'place'); end if;
  if coalesce(d ->> 'msg', '') !~ '^[0-9]{1,19}$' then d := d - 'msg';
  elsif exists (select from public.warmth_mini_items x where x.room_id = new.room_id and x.app = 'calendar' and x.kind = 'event' and not x.gone and x.data ->> 'msg' = d ->> 'msg' and x.id <> new.id) then
    raise exception 'LINK_ALREADY: 這句話已經加過了';
  end if;

  -- 沒有人確認過的不能直接是日程：私聊新增的、從聊天認出來的，一律先問（觀影會是大家投出來的，結算時由伺服器放進來）
  if tg_op = 'INSERT' and new.state = '' and (direct or d ? 'msg') and coalesce(current_setting('warmth.cal', true), '') <> 'on' then new.state := 'ask'; end if;
  -- sure＝真的約好過（只有這裡能寫）；私聊沒有兩個人都說可以，不能變成日程
  d := (d - 'sure' - 'moved') || case when o ? 'sure' then '{"sure":true}'::jsonb else '{}'::jsonb end;
  if tg_op = 'UPDATE' and not back then
    if new.state = 'ask' and old.state <> 'ask' and d ? 'sure' then raise exception 'LINK_BAD: 這件事已經定下來了'; end if;
    if new.state = '' and not d ? 'sure' and direct and not public.warmth_link__cal_agreed(new) then raise exception 'LINK_FORBIDDEN: 要兩個人都說可以，才會放進日程'; end if;
    if (new.due, d -> 'end', d -> 'allDay', d -> 'repeat') is distinct from (old.due, o -> 'end', o -> 'allDay', o -> 'repeat') then d := d || '{"moved":"time"}';
    elsif d -> 'place' is distinct from o -> 'place' then d := d || '{"moved":"place"}';
    elsif o ? 'moved' then d := d || jsonb_build_object('moved', o -> 'moved'); end if;
  end if;
  if new.state = '' then d := d || '{"sure":true}'; end if;
  new.data := d;
  return new;
end $$;
drop trigger if exists warmth_cal_item on public.warmth_mini_items;
create trigger warmth_cal_item before insert or update on public.warmth_mini_items
  for each row when (new.app = 'calendar' and new.kind = 'event') execute function public.warmth_link__cal_item();

/* ---------- 活動存好之後：建立的人算會到、通知大家、重排提醒 ---------- */
create or replace function public.warmth_link__cal_told() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.warmth_link_rooms; moved boolean; actor uuid := coalesce(new.editor, new.author); ids uuid[]; url text := '/link/mini/' || new.room_id || '/calendar/' || new.id; line text; say text;
begin
  if tg_op = 'INSERT' then
    if new.author is not null and not new.gone and exists (select from public.warmth_link_members where room_id = new.room_id and user_id = new.author) then
      insert into public.warmth_mini_marks(item, pid, kind, value) values (new.id, new.author, 'join', '{"s":"yes"}') on conflict do nothing;
    end if;
    return null;
  end if;
  if (new.title, new.data, new.due, new.state, new.gone) is not distinct from (old.title, old.data, old.due, old.state, old.gone) then return null; end if;
  moved := not new.gone and not old.gone and (new.due, new.data -> 'end', new.data -> 'place') is distinct from (old.due, old.data -> 'end', old.data -> 'place');
  -- 還在喬時間：改的人等於說可以，其他人要重新確認。要在這裡就標舊，不然會拿舊的「可以」湊成全員同意
  if moved and new.state = 'ask' and coalesce(current_setting('warmth.cal', true), '') <> 'on' then
    update public.warmth_mini_marks set value = value || '{"stale":true}' where item = new.id and kind = 'join' and pid is distinct from actor and not value ? 'stale';
    if exists (select from public.warmth_link_members where room_id = new.room_id and user_id = actor) then
      insert into public.warmth_mini_marks(item, pid, kind, value) values (new.id, actor, 'join', '{"s":"yes"}') on conflict (item, kind, pid) do update set value = '{"s":"yes"}';
    end if;
  end if;
  perform public.warmth_link__cal_bells(new.id);
  if new.gone or old.gone then return null; end if;

  select * into r from public.warmth_link_rooms where id = new.room_id;
  if old.state = 'ask' and new.state = '' then line := '「' || left(new.title, 60) || '」約好了，已放進共同日程'; say := '約好了，已放進共同日程';
  elsif old.state = '' and new.state = 'canceled' then line := public.warmth_link__name(actor) || ' 取消了「' || left(new.title, 60) || '」'; say := '取消了一個約定';
  elsif new.state = '' and (new.due, new.data -> 'end') is distinct from (old.due, old.data -> 'end')
    and exists (select from public.warmth_mini_marks where item = new.id and kind = 'join' and pid is distinct from actor and value ->> 's' in ('yes', 'maybe')) then
    say := '約定的時間改了，再確認一次';
    -- 連續調好幾次時間，聊天裡只說一次
    if not exists (select from public.warmth_link_messages where room_id = new.room_id and kind = 'system' and meta ->> 'moved' = new.id::text and created_at > now() - interval '10 minutes') then
      line := public.warmth_link__name(actor) || ' 改了「' || left(new.title, 60) || '」的時間';
    end if;
  end if;
  if line is not null then perform public.warmth_link__sys(new.room_id, actor, line, jsonb_strip_nulls(jsonb_build_object('app', 'calendar', 'item', new.id, 'moved', case when say like '%時間改了%' then new.id end)), false); end if;
  if say is not null then
    select array_agg(m.pid) into ids from public.warmth_mini_marks m join public.warmth_link_members u on u.room_id = new.room_id and u.user_id = m.pid
      where m.item = new.id and m.kind = 'join' and m.pid is distinct from actor and m.value ->> 's' in ('yes', 'maybe')
        and not exists (select from public.warmth_link_blocks b where b.user_id = m.pid and b.blocked_id = actor);
    perform public.warmth_link__push(ids, 'mini', case when r.kind = 'group' then r.name else public.warmth_link__name(actor) end, say, url, 'plan:' || new.id);
  end if;
  return null;
end $$;
drop trigger if exists warmth_cal_told on public.warmth_mini_items;
create trigger warmth_cal_told after insert or update on public.warmth_mini_items
  for each row when (new.app = 'calendar' and new.kind = 'event') execute function public.warmth_link__cal_told();

/* ---------- 回覆與投票 ---------- */
create or replace function public.warmth_link__cal_mark() returns trigger
language plpgsql security definer set search_path = '' as $$
declare i public.warmth_mini_items; v jsonb := new.value; x jsonb;
begin
  select * into i from public.warmth_mini_items where id = new.item;
  if i.app = 'poll' and new.kind = 'vote' then
    if exists (select from jsonb_array_elements_text(v -> 'o') q where i.data -> 'options' -> q::integer ->> 'off' = 'true') then raise exception 'LINK_GONE: 這個選項已經收起來了，重新選一個'; end if;
    return new;
  end if;
  if i.app is distinct from 'calendar' or new.kind <> 'join' then return new; end if;
  if tg_op = 'UPDATE' and v = old.value || '{"stale":true}'::jsonb then return new; end if;   -- 改了時間，伺服器在標舊的回覆
  if i.state = 'canceled' then raise exception 'LINK_TOO_LATE: 這個約定已經取消了'; end if;
  if jsonb_typeof(v) <> 'object' or coalesce(v ->> 's', '') not in ('yes', 'maybe', 'no', 'alt') then raise exception 'LINK_BAD: 回覆的格式不對'; end if;
  x := jsonb_build_object('s', v -> 's');
  if v ->> 's' = 'alt' then
    begin
      if v ->> 't' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]+)?)?Z$' or (v ->> 't')::timestamptz not between now() - interval '1 day' and now() + interval '5 years' then raise exception 'x'; end if;
    exception when others then raise exception 'LINK_BAD: 想改成什麼時候，再選一次'; end;
    x := x || jsonb_build_object('t', v -> 't');
  end if;
  if public.warmth_link__int(v, 'r', -1439, 40320) is not null or v -> 'r' = 'false'::jsonb then x := x || jsonb_build_object('r', v -> 'r'); end if;
  if i.data ? 'repeat' and jsonb_typeof(v -> 'not') = 'array' then
    x := x || jsonb_build_object('not', (select coalesce(jsonb_agg(d order by d), '[]'::jsonb) from (select distinct d from jsonb_array_elements_text(v -> 'not') d where d ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and d >= to_char(now() - interval '2 days', 'YYYY-MM-DD') order by d limit 20) q));
  end if;
  new.value := x;
  if tg_op = 'UPDATE' and old.value ->> 's' = 'yes' and x ->> 's' = 'yes' then new.at := old.at; end if;   -- 重新確認、改提醒，都不會掉到候補後面
  return new;
end $$;
drop trigger if exists warmth_cal_mark on public.warmth_mini_marks;
create trigger warmth_cal_mark before insert or update on public.warmth_mini_marks
  for each row when (new.kind in ('join', 'vote')) execute function public.warmth_link__cal_mark();

-- 排序投票的分數：排越前面越高分。匿名的投票大家只看得到總分
create or replace function public.warmth_link__poll_score(p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform set_config('warmth.cal', 'on', true);
  update public.warmth_mini_items i set data = i.data || jsonb_build_object('sum', (select coalesce(jsonb_object_agg(q.o, q.s), '{}'::jsonb) from (
      select x.o, sum(jsonb_array_length(i.data -> 'options') - x.n + 1) s from public.warmth_mini_marks m cross join lateral jsonb_array_elements_text(m.value -> 'o') with ordinality x(o, n)
       where m.item = i.id and m.kind = 'vote' group by x.o) q)) where i.id = p_id;
  perform set_config('warmth.cal', '', true);
end $$;

create or replace function public.warmth_link__cal_marked() returns trigger
language plpgsql security definer set search_path = '' as $$
declare i public.warmth_mini_items; m public.warmth_mini_marks; was boolean := false; yes boolean := false; since timestamptz; cap integer; up uuid; r public.warmth_link_rooms;
begin
  m := case when tg_op = 'DELETE' then old else new end;
  select * into i from public.warmth_mini_items where id = m.item;
  if i.id is null or i.gone then return null; end if;
  if i.app = 'poll' and m.kind = 'vote' then
    if i.data ->> 'rank' = 'true' and i.state = '' then perform public.warmth_link__poll_score(i.id); end if;
    return null;
  end if;
  if i.app <> 'calendar' or m.kind <> 'join' then return null; end if;
  if tg_op <> 'INSERT' then was := old.value ->> 's' = 'yes'; since := old.at; end if;   -- 改口的那一刻 at 會更新，看有沒有位子要用原本說「會到」的時間
  if tg_op <> 'DELETE' then yes := new.value ->> 's' = 'yes'; end if;
  cap := public.warmth_link__int(i.data, 'cap', 2, 999);
  -- 原本有位子的人退出：候補的第一個遞補
  if cap is not null and was and not yes and i.state = '' and i.due > now() - interval '1 day'
    and (select count(*) from public.warmth_mini_marks where item = i.id and kind = 'join' and value ->> 's' = 'yes' and at < since) < cap then
    select pid into up from public.warmth_mini_marks where item = i.id and kind = 'join' and value ->> 's' = 'yes' order by at, pid offset cap - 1 limit 1;
    if up is not null and exists (select from public.warmth_link_members where room_id = i.room_id and user_id = up) then
      select * into r from public.warmth_link_rooms where id = i.room_id;
      perform public.warmth_link__push(array[up], 'mini', r.name, '有位子了，輪到你', '/link/mini/' || i.room_id || '/calendar/' || i.id, 'seat:' || i.id);
    end if;
  end if;
  if i.state = 'ask' and yes and not m.value ? 'stale' and public.warmth_link__cal_agreed(i) then
    update public.warmth_mini_items set state = '', editor = m.pid, ver = ver + 1, changed = clock_timestamp() where id = i.id;   -- 全員都可以：放進日程
  else perform public.warmth_link__cal_bells(i.id, m.pid); end if;
  return null;
end $$;
drop trigger if exists warmth_cal_marked on public.warmth_mini_marks;
create trigger warmth_cal_marked after insert or update on public.warmth_mini_marks
  for each row when (new.kind in ('join', 'vote')) execute function public.warmth_link__cal_marked();
drop trigger if exists warmth_cal_unmarked on public.warmth_mini_marks;
create trigger warmth_cal_unmarked after delete on public.warmth_mini_marks
  for each row when (old.kind in ('join', 'vote')) execute function public.warmth_link__cal_marked();

-- 群組裡有人提了別的時間：發起的人按「就這個時間」。提的人和我算會到，其他人重新確認
create or replace function public.warmth_link_cal_take(p_id uuid, p_pid uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; rid uuid; v bigint; m jsonb; t timestamptz; d jsonb; z text;
begin
  select * into i from public.warmth_mini_items where id = p_id and app = 'calendar' and kind = 'event' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  select * into i from public.warmth_mini_items where id = p_id and not gone for update;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  if not public.warmth_link__mini_may(i, 'lead', rid, me) then raise exception 'LINK_FORBIDDEN: 只有發起的人可以改時間'; end if;
  select value into m from public.warmth_mini_marks where item = p_id and kind = 'join' and pid = p_pid;
  if m ->> 's' is distinct from 'alt' then raise exception 'LINK_GONE: 對方已經改了回覆，重新看一下'; end if;
  t := (m ->> 't')::timestamptz; d := i.data; z := public.warmth_link__cal_zone(d ->> 'tz');
  perform set_config('warmth.cal', 'on', true);
  if d ->> 'allDay' = 'true' then
    if d ? 'end' then d := d || jsonb_build_object('end', ((t at time zone z)::date + ((d ->> 'end')::date - (d ->> 'start')::date))::text); end if;
    d := d || jsonb_build_object('start', (t at time zone z)::date::text);
  elsif d ? 'end' then d := d || jsonb_build_object('end', to_char((t + ((d ->> 'end')::timestamptz - i.due)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')); end if;
  update public.warmth_mini_items set due = t, data = d, rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me where id = p_id;
  perform set_config('warmth.cal', '', true);
  update public.warmth_mini_marks set value = value || '{"stale":true}' where item = p_id and kind = 'join' and pid not in (p_pid, me) and not value ? 'stale';
  insert into public.warmth_mini_marks(item, pid, kind, value) select p_id, x, 'join', '{"s":"yes"}' from unnest(array[p_pid, me]) x where exists (select from public.warmth_link_members where room_id = rid and user_id = x)
    on conflict (item, kind, pid) do update set value = '{"s":"yes"}';
  update public.warmth_mini_items set rev = v where id = p_id returning * into i;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('item', public.warmth_link__mini_json(i, me));
end $$;

/* ---------- 投票 ---------- */
create or replace function public.warmth_link__poll_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d jsonb := new.data; was jsonb := '{}'::jsonb; past jsonb := '[]'::jsonb; list jsonb := '[]'::jsonb; o jsonb; x jsonb; old_ jsonb; n integer := 0; live integer := 0; voted boolean := false; t text; seen text[] := '{}'; k text; words text := ''; u timestamptz;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if new.gone or coalesce(current_setting('warmth.cal', true), '') = 'on' then return new; end if;
  if tg_op = 'UPDATE' then
    if (new.title, new.body, new.data, new.state) is not distinct from (old.title, old.body, old.data, old.state) then return new; end if;
    was := old.data; past := coalesce(was -> 'options', '[]'::jsonb);
    if not old.gone then
      if old.state = 'closed' then raise exception 'LINK_TOO_LATE: 投票已經結束了'; end if;
      if new.state is distinct from old.state then raise exception 'LINK_BAD: 結束投票要用結算'; end if;
    end if;
    voted := exists (select from public.warmth_mini_marks where item = new.id and kind = 'vote');
  elsif new.state <> '' then raise exception 'LINK_BAD: 沒有這種狀態'; end if;
  if btrim(new.title) = '' then raise exception 'LINK_BAD: 先寫要投什麼'; end if;
  if jsonb_typeof(d -> 'options') is distinct from 'array' then raise exception 'LINK_BAD: 還沒有選項'; end if;
  if jsonb_array_length(d -> 'options') > 30 then raise exception 'LINK_LIMIT: 最多 30 個選項'; end if;
  if d ->> 'secret' = 'true' then d := d || '{"secret":true}'; else d := d - 'secret'; end if;
  if d ->> 'rank' = 'true' then d := d || '{"rank":true,"many":true}'; else d := d - 'rank'; end if;
  if d ->> 'many' = 'true' then d := d || '{"many":true}'; else d := d - 'many'; end if;
  if d ->> 'add' = 'true' then d := d || '{"add":true}'; else d := d - 'add'; end if;
  if voted then
    if jsonb_array_length(d -> 'options') < jsonb_array_length(past) then raise exception 'LINK_TOO_LATE: 已經有人投票，選項只能再加，不能拿掉'; end if;
    foreach k in array array['many', 'rank', 'secret'] loop
      if d -> k is distinct from was -> k then raise exception 'LINK_TOO_LATE: 已經有人投票，不能再改投票方式'; end if;
    end loop;
  end if;
  for o in select * from jsonb_array_elements(d -> 'options') loop
    if jsonb_typeof(o) = 'string' then o := jsonb_build_object('t', o); end if;   -- 只給字也可以
    old_ := past -> n; t := public.warmth_link__line(o ->> 't', 60);
    if t = '' then raise exception 'LINK_BAD: 有一個選項還沒寫'; end if;
    if voted and old_ is not null and old_ ->> 't' is distinct from t then raise exception 'LINK_TOO_LATE: 已經有人投票，選項不能改字'; end if;
    x := jsonb_build_object('t', t);
    if o ->> 'w' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then x := x || jsonb_build_object('w', o -> 'w'); end if;
    -- 誰加的只有伺服器寫；匿名投票不記
    if old_ is not null then if old_ ? 'u' then x := x || jsonb_build_object('u', old_ -> 'u'); end if;
    elsif tg_op = 'UPDATE' and new.editor is distinct from new.author and not d ? 'secret' then x := x || jsonb_build_object('u', new.editor); end if;
    if o ->> 'off' = 'true' then
      if voted and coalesce(old_ ->> 'off', '') <> 'true' and exists (select from public.warmth_mini_marks m where m.item = new.id and m.kind = 'vote' and m.value -> 'o' @> to_jsonb(n)) then raise exception 'LINK_TOO_LATE: 已經有人選了這個，不能收起來'; end if;
      x := x || '{"off":true}';
    else
      if lower(t) = any (seen) then raise exception 'LINK_ALREADY: 已經有「%」了', t; end if;
      seen := seen || lower(t); live := live + 1;
    end if;
    list := list || jsonb_build_array(x); words := words || ' ' || t; n := n + 1;
  end loop;
  if live < 2 and not d ? 'add' then raise exception 'LINK_BAD: 至少要兩個選項'; end if;
  perform public.warmth_link__safe(words);
  d := d || jsonb_build_object('options', list);
  -- 每週觀影會：什麼時候一起看
  if jsonb_typeof(d -> 'club') = 'object' then
    begin
      u := (d -> 'club' ->> 'at')::timestamptz;
      if u is null or u > now() + interval '1 year' or (was -> 'club' ->> 'at' is distinct from d -> 'club' ->> 'at' and u < now() + interval '1 minute') then raise exception 'x'; end if;
    exception when others then raise exception 'LINK_BAD: 一起看的時間要在之後'; end;
    d := d || jsonb_build_object('club', jsonb_strip_nulls(jsonb_build_object('at', to_char(u at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'len', coalesce(public.warmth_link__int(d -> 'club', 'len', 10, 900), 120),
      'tz', public.warmth_link__cal_zone(d -> 'club' ->> 'tz'), 'place', nullif(public.warmth_link__line(d -> 'club' ->> 'place', 80), ''))));
    perform public.warmth_link__safe(coalesce(d -> 'club' ->> 'place', ''));
    if not d ? 'until' or (d ->> 'until') > (d -> 'club' ->> 'at') then d := d || jsonb_build_object('until', d -> 'club' ->> 'at'); end if;
  else d := d - 'club'; end if;
  if d ? 'until' then
    begin
      u := (d ->> 'until')::timestamptz;
      if u > now() + interval '1 year' or (was ->> 'until' is distinct from to_char(u at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') and u < now() + interval '30 seconds') then raise exception 'x'; end if;
    exception when others then raise exception 'LINK_BAD: 截止的時間要在之後'; end;
    d := d || jsonb_build_object('until', to_char(u at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
  end if;
  -- 結果只有伺服器能寫
  foreach k in array array['sum', 'win', 'n', 'closed', 'event', 'film'] loop
    d := case when was ? k then d || jsonb_build_object(k, was -> k) else d - k end;
  end loop;
  new.data := d;
  return new;
end $$;
drop trigger if exists warmth_poll_item on public.warmth_mini_items;
create trigger warmth_poll_item before insert or update on public.warmth_mini_items
  for each row when (new.app = 'poll' and new.kind = 'poll') execute function public.warmth_link__poll_item();

create or replace function public.warmth_link_poll_add(p_id uuid, p_text text, p_work uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; rid uuid; v bigint; s text := public.warmth_link__line(p_text, 60); n integer;
begin
  select * into i from public.warmth_mini_items where id = p_id and app = 'poll' and kind = 'poll' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  if s = '' then raise exception 'LINK_BAD: 先寫要加什麼'; end if;
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  select * into i from public.warmth_mini_items where id = p_id and not gone for update;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  if public.warmth_link__mini_closed(i) then raise exception 'LINK_TOO_LATE: 投票已經結束了'; end if;
  if i.data ->> 'add' is distinct from 'true' and not public.warmth_link__mini_may(i, 'lead', rid, me) then raise exception 'LINK_FORBIDDEN: 這個投票不能再加選項'; end if;
  select x.n - 1 into n from jsonb_array_elements(i.data -> 'options') with ordinality x(o, n) where lower(x.o ->> 't') = lower(s) and coalesce(x.o ->> 'off', '') <> 'true' limit 1;
  if n is not null then return jsonb_build_object('item', public.warmth_link__mini_json(i, me), 'at', n, 'again', true); end if;   -- 已經有一樣的
  update public.warmth_mini_items set data = jsonb_set(data, '{options}', (data -> 'options') || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('t', s, 'w', p_work)))),
    rev = v, ver = ver + 1, changed = clock_timestamp(), editor = case when data ? 'secret' then author else me end where id = p_id returning * into i;
  if i.data ->> 'rank' = 'true' then perform public.warmth_link__poll_score(p_id); select * into i from public.warmth_mini_items where id = p_id; end if;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('item', public.warmth_link__mini_json(i, me), 'at', jsonb_array_length(i.data -> 'options') - 1);
end $$;

-- 結算：只做一次。p_actor 是空的＝時間到了，伺服器自己結的。同票的觀影會要再挑一部（p_pick）
create or replace function public.warmth_link__poll_settle(p_id uuid, p_actor uuid, p_pick integer) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare i public.warmth_mini_items; r public.warmth_link_rooms; v bigint; rid uuid; n integer; win integer[]; o jsonb; who uuid; t timestamptz; ev uuid; fm uuid; line text; first_ boolean; hs uuid[];
begin
  select room_id into rid from public.warmth_mini_items where id = p_id and app = 'poll' and kind = 'poll' and not gone;
  if rid is null then return; end if;
  v := public.warmth_link__mini_rev(rid);
  select * into i from public.warmth_mini_items where id = p_id and not gone for update;
  first_ := i.state = '';
  if i.id is null or not first_ and (p_pick is null or i.data ? 'event' or not i.data ? 'club') then return; end if;
  select count(*) into n from public.warmth_mini_marks where item = p_id and kind = 'vote';
  with s as (select x.o::integer o, case when i.data ->> 'rank' = 'true' then sum(jsonb_array_length(i.data -> 'options') - x.n + 1) else count(*) end c
      from public.warmth_mini_marks m cross join lateral jsonb_array_elements_text(m.value -> 'o') with ordinality x(o, n) where m.item = p_id and m.kind = 'vote' group by 1)
    select array_agg(s.o order by s.o) into win from s where s.c = (select max(c) from s);
  win := coalesce(win, '{}');
  if p_pick = any (win) or (n = 0 and p_pick between 0 and jsonb_array_length(i.data -> 'options') - 1) then win := array[p_pick]; end if;
  perform set_config('warmth.cal', 'on', true);
  update public.warmth_mini_items set state = 'closed', data = data || jsonb_build_object('win', to_jsonb(win), 'n', n, 'closed', coalesce(data -> 'closed', to_jsonb(to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))),
    rev = v, ver = ver + 1, changed = clock_timestamp(), editor = coalesce(p_actor, editor) where id = p_id returning * into i;
  perform set_config('warmth.cal', '', true);

  o := case when cardinality(win) = 1 then i.data -> 'options' -> win[1] end;
  if o is not null and i.data ? 'club' and not i.data ? 'event' then
    t := (i.data -> 'club' ->> 'at')::timestamptz;
    who := coalesce(p_actor, (select author from public.warmth_mini_items x join public.warmth_link_members u on u.room_id = rid and u.user_id = x.author where x.id = p_id), (select user_id from public.warmth_link_members where room_id = rid order by joined_at limit 1));
    -- 片名是出題的人或加選項的人寫的，不是掛名的人：一起記著，AI 才會連他們的同意一起問。匿名的投票看不出是誰加的，就算每一個人
    select coalesce(array_agg(distinct x), '{}') into hs from unnest(i.hands || i.author || case when i.data ? 'secret' then array(select user_id from public.warmth_link_members where room_id = rid) else '{}' end) x where x <> who;
    fm := (select x.id from public.warmth_mini_items x where x.id::text = o ->> 'w' and x.room_id = rid and x.app = 'watch' and x.kind = 'film' and not x.gone);
    if fm is null and exists (select from public.warmth_mini_kinds where app = 'watch' and kind = 'film') then
      fm := md5('film:' || p_id || ':' || win[1])::uuid;
      insert into public.warmth_mini_items(id, room_id, app, kind, author, title, data, rev, ver, editor, pos, hands) values (fm, rid, 'watch', 'film', who, o ->> 't', jsonb_build_object('poll', p_id), v, 1, who, -extract(epoch from now()), hs) on conflict (id) do nothing;
    end if;
    ev := md5('cal:' || p_id)::uuid;
    perform set_config('warmth.cal', 'on', true);
    insert into public.warmth_mini_items(id, room_id, app, kind, author, title, data, due, rev, ver, editor, hands) values (ev, rid, 'calendar', 'event', who, left('一起看《' || (o ->> 't') || '》', 120),
      jsonb_strip_nulls(jsonb_build_object('tz', i.data -> 'club' -> 'tz', 'end', to_char((t + make_interval(mins => (i.data -> 'club' ->> 'len')::integer)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'place', i.data -> 'club' -> 'place', 'remind', 30, 'poll', p_id, 'film', fm)), t, v, 1, who, hs) on conflict (id) do nothing;
    perform set_config('warmth.cal', '', true);
    insert into public.warmth_mini_apps(room_id, app, adder, pos) select rid, a, who, (select count(*) from public.warmth_mini_apps where room_id = rid) from unnest(array['calendar', 'watch']) a on conflict do nothing;
    perform set_config('warmth.cal', 'on', true);
    update public.warmth_mini_items set data = data || jsonb_strip_nulls(jsonb_build_object('event', ev, 'film', fm)) where id = p_id;
    perform set_config('warmth.cal', '', true);
    line := '這次看《' || (o ->> 't') || '》，已放進共同日程';
  elsif first_ and n > 0 then
    line := case when o is null then '「' || left(i.title, 50) || '」投完了，結果同票' else '「' || left(i.title, 50) || '」選了「' || (o ->> 't') || '」' end;
  elsif first_ then line := '「' || left(i.title, 50) || '」截止了，沒有人投票'; end if;
  if line is not null then perform public.warmth_link__sys(rid, coalesce(p_actor, i.author), line, jsonb_build_object('app', 'poll', 'item', p_id), false); end if;
  if first_ and n > 0 then
    select * into r from public.warmth_link_rooms where id = rid;
    perform public.warmth_link__push((select array_agg(user_id) from public.warmth_link_members u where u.room_id = rid and u.user_id is distinct from p_actor
        and not exists (select from public.warmth_link_blocks b where b.user_id = u.user_id and b.blocked_id = i.author)), 'mini',
      case when r.kind = 'group' then r.name else public.warmth_link__name(i.author) end, '投票結果出來了', '/link/mini/' || rid || '/poll/' || p_id, 'poll:' || p_id);
  end if;
  perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = rid and user_id is distinct from p_actor), 'mini');
end $$;

-- 結束投票：發起的人隨時可以；已經過了截止時間，誰打開都可以幫忙結算（結果一樣，只會算一次）
create or replace function public.warmth_link_poll_close(p_id uuid, p_pick integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; rid uuid; lead_ boolean;
begin
  select * into i from public.warmth_mini_items where id = p_id and app = 'poll' and kind = 'poll' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  lead_ := public.warmth_link__mini_may(i, 'lead', rid, me);
  if not lead_ and not public.warmth_link__mini_closed(i) then raise exception 'LINK_FORBIDDEN: 只有發起的人可以結束投票'; end if;
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
  perform public.warmth_link__poll_settle(p_id, case when lead_ and (i.data ->> 'until' is null or (i.data ->> 'until')::timestamptz > now() or p_pick is not null) then me end, case when lead_ then p_pick end);
  select * into i from public.warmth_mini_items where id = p_id;
  return jsonb_build_object('item', public.warmth_link__mini_json(i, me));
end $$;

/* ---------- 每五分鐘：到期的投票、該提醒的活動 ---------- */
create or replace function public.warmth_link__cal_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare k record; b record; i public.warmth_mini_items; r public.warmth_link_rooms; peer uuid; n integer := 0; gap integer; soon text; t0 timestamptz := clock_timestamp(); busy uuid[] := '{}';
begin
  -- 有聊天室正忙著就先跳過（下一輪再做），不等它；要叫的人最後一次叫。一輪最多幾秒，沒輪到的五分鐘後接著做。
  -- 每個人輪流一件（turn）：一個人同時到期幾千件，不會把別人的擠到後面
  perform set_config('lock_timeout', '400ms', true); perform set_config('warmth.wakes', ';', true);
  for k in select x.* from (select id, room_id, author, data ->> 'until' u, row_number() over (partition by author order by data ->> 'until') turn from public.warmth_mini_items
      where app = 'poll' and kind = 'poll' and not gone and state = '' and data ? 'until' and data ->> 'until' <= to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) x order by x.turn, x.u limit 300 loop
    exit when clock_timestamp() > t0 + interval '4 seconds';
    if k.room_id = any (busy) then continue; end if;
    begin perform set_config('warmth.from', coalesce(k.author::text, ''), true); perform public.warmth_link__poll_settle(k.id, null, null); n := n + 1;
    exception when lock_not_available then busy := busy || k.room_id;
    when others then raise notice '投票 % 沒有結算：%', k.id, sqlerrm; end;
  end loop;
  for k in select x.item, x.pid from (select item, pid, ring, row_number() over (partition by pid order by ring) turn from public.warmth_mini_bells where ring <= now() + interval '5 minutes') x order by x.turn, x.ring limit 5000 loop
    exit when clock_timestamp() > t0 + interval '6 seconds';
    select * into b from public.warmth_mini_bells where item = k.item and pid = k.pid and ring <= now() + interval '5 minutes' for update skip locked;
    if not found then continue; end if;
    begin   -- 一個提醒出錯，不能讓所有人的提醒都停掉
      update public.warmth_mini_bells set told = b.at, ring = null, at = null where item = b.item and pid = b.pid;
      select * into i from public.warmth_mini_items where id = b.item;
      if i.gone or i.state <> '' then continue; end if;
      select * into r from public.warmth_link_rooms where id = i.room_id;
      if not exists (select from public.warmth_link_members where room_id = r.id and user_id = b.pid) then continue; end if;
      peer := case when r.kind = 'direct' then case when r.a_id = b.pid then r.b_id else r.a_id end end;
      if peer is not null and (public.warmth_link__is_blocked(b.pid, peer) or not public.warmth_link__is_friend(b.pid, peer)) then continue; end if;
      if exists (select from public.warmth_link_blocks x where x.user_id = b.pid and x.blocked_id = i.author) then continue; end if;
      if b.ring > now() - interval '1 hour' then
        gap := round(extract(epoch from b.at - b.ring) / 60);
        -- 說「多久之後」，不寫幾點：伺服器不知道他的手機在哪個時區
        soon := case when i.data ->> 'allDay' = 'true' then case when gap <= 0 then '今天' when gap <= 1440 then '明天' else ceil(gap / 1440.0) || ' 天後' end
          when gap <= 0 then '現在' when gap < 60 then gap || ' 分鐘後' when gap % 1440 = 0 then (gap / 1440) || ' 天後' when gap % 60 = 0 then (gap / 60) || ' 小時後' else (gap / 60) || ' 小時 ' || (gap % 60) || ' 分後' end;
        perform set_config('warmth.from', b.pid::text, true);
        perform public.warmth_link__push(array[b.pid], 'mini', case when peer is null then r.name else public.warmth_link__name(peer) end, soon || '有約',
          '/link/mini/' || r.id || '/calendar/' || i.id, 'cal:' || i.id, greatest(b.ring - now(), interval '0'));
        n := n + 1;
      end if;
      if i.data ? 'repeat' then perform public.warmth_link__cal_bells(i.id, b.pid); end if;
    exception when lock_not_available then null;   -- 有人正在改這個約定：下一輪再響
    when others then
      raise notice '提醒 % 沒有響：%', b.item, sqlerrm;
      update public.warmth_mini_bells set told = b.at, ring = null, at = null where item = b.item and pid = b.pid;   -- 不要每一輪都再錯一次
    end;
  end loop;
  perform set_config('warmth.from', '', true); perform public.warmth_link__wake_all();
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-cal-sweep', '*/5 * * * *', 'select public.warmth_link__cal_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 給日程總表與桌面小組件 ---------- */
-- 我所有聊天室的約定、紀念日與寵物。只有本人看得到；解除好友、封鎖的不給
create or replace function public.warmth_link_cal_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select public.warmth_link__me() id),
  rooms as (
    select r.id, r.kind, r.name, p.id peer, coalesce(nullif(f.remark, ''), p.nickname) nick
      from me join public.warmth_link_members m on m.user_id = me.id join public.warmth_link_rooms r on r.id = m.room_id and r.parent is null
      left join public.warmth_link_profiles p on r.kind = 'direct' and p.id = case when r.a_id = me.id then r.b_id else r.a_id end
      left join public.warmth_link_friends f on f.user_id = me.id and f.friend_id = p.id
     where r.kind = 'group' or (f.friend_id is not null and not public.warmth_link__is_blocked(me.id, p.id))
  ),
  ev as (
    select i.*, (select value from public.warmth_mini_marks where item = i.id and kind = 'join' and pid = me.id) mine,
        case when i.data ? 'cap' then public.warmth_link__cal_seat(i.id, me.id) end seat,
        (select count(*) from public.warmth_mini_marks where item = i.id and kind = 'join' and value ->> 's' = 'yes') yes
      from me cross join rooms join public.warmth_mini_items i on i.room_id = rooms.id and i.app = 'calendar' and i.kind = 'event' and not i.gone and i.state in ('', 'ask')
        and (i.data ? 'repeat' or i.due > now() - interval '45 days' or (i.data ->> 'allDay' = 'true' and i.data ? 'end' and i.due > now() - interval '400 days'))
     where not exists (select from public.warmth_link_blocks b where b.user_id = me.id and b.blocked_id = i.author)
     order by (i.data ? 'repeat' or i.due > now() - interval '1 day') desc, abs(extract(epoch from i.due - now())) limit 300
  ),
  days as (
    select d.*, case when d.a = me.id then d.b else d.a end friend, d.author = me.id mine from me join public.warmth_link_days d on me.id in (d.a, d.b) and d.state = 'ok' and (d.author = me.id or d.shared)
      and public.warmth_link__is_friend(me.id, case when d.a = me.id then d.b else d.a end) order by d.day limit 300
  ),
  pets as (
    select i.* from me cross join rooms join public.warmth_mini_items i on i.room_id = rooms.id and i.app = 'pet' and i.kind = 'pet' and not i.gone
     where not exists (select from public.warmth_link_blocks b where b.user_id = me.id and b.blocked_id = i.author) order by i.made limit 60
  )
  select jsonb_build_object('now', now(),
    'rooms', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', id, 'name', case when kind = 'group' then name else nick end, 'peer', peer))), '[]'::jsonb) from rooms
       where exists (select from ev where room_id = rooms.id) or exists (select from pets where room_id = rooms.id) or kind = 'direct'),
    'events', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', id, 'room', room_id, 'title', title, 'due', due, 'state', nullif(state, ''), 'ver', ver, 'yes', yes, 'author', author,
        'answer', mine ->> 's', 'stale', mine -> 'stale', 'not', mine -> 'not', 'seat', seat,
        'data', jsonb_build_object('start', data -> 'start', 'end', data -> 'end', 'allDay', data -> 'allDay', 'tz', data -> 'tz', 'place', data -> 'place', 'repeat', data -> 'repeat', 'stop', data -> 'stop', 'skip', data -> 'skip', 'cap', data -> 'cap', 'who', data -> 'who')))), '[]'::jsonb) from ev),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'friend', friend, 'kind', kind, 'title', title, 'day', day, 'yearly', yearly, 'mine', mine)), '[]'::jsonb) from days),
    'pets', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', id, 'room', room_id, 'title', title, 'data', jsonb_build_object('sp', data -> 'sp', 'coat', data -> 'coat', 'stage', data -> 'stage', 'wear', data -> 'wear',
        'full', data -> 'full', 'joy', data -> 'joy', 'clean', data -> 'clean', 'at', data -> 'at', 'born', data -> 'born')))), '[]'::jsonb) from pets))
$$;

-- 資料匯出：我建立的約定與投票、我的回覆、我投了什麼（匿名投票也只給本人）
create or replace function public.warmth_link__export_calendar(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'events', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('title', title, 'note', nullif(body, ''), 'at', due, 'end', data -> 'end', 'place', data -> 'place', 'repeat', data -> 'repeat', 'state', nullif(state, ''), 'made', made)) order by due), '[]'::jsonb)
      from public.warmth_link__mini_wrote(p_me, array['calendar']) where kind = 'event'),
    'replies', (select coalesce(jsonb_agg(jsonb_build_object('title', i.title, 'at', i.due, 'reply', m.value ->> 's', 'when', m.at) order by m.at), '[]'::jsonb)
      from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item and i.app = 'calendar' and not i.gone where m.pid = p_me and m.kind = 'join' and public.warmth_link__mini_seen(p_me, i, m.at)),
    'polls', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'options', (select jsonb_agg(o ->> 't') from jsonb_array_elements(data -> 'options') o), 'made', made) order by made), '[]'::jsonb)
      from public.warmth_link__mini_wrote(p_me, array['poll']) where kind = 'poll'),
    'votes', (select coalesce(jsonb_agg(jsonb_build_object('title', i.title, 'picked', (select jsonb_agg(i.data -> 'options' -> x::integer ->> 't') from jsonb_array_elements_text(m.value -> 'o') x), 'when', m.at) order by m.at), '[]'::jsonb)
      from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item and i.app = 'poll' and not i.gone where m.pid = p_me and m.kind = 'vote' and public.warmth_link__mini_seen(p_me, i, m.at)))
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_mini_bells'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__cal_zone', 'warmth_link__cal_next', 'warmth_link__cal_seat', 'warmth_link__cal_agreed', 'warmth_link__cal_bells',
    'warmth_link__cal_item', 'warmth_link__cal_told', 'warmth_link__cal_mark', 'warmth_link__poll_score', 'warmth_link__cal_marked',
    'warmth_link_cal_take', 'warmth_link__poll_item', 'warmth_link_poll_add', 'warmth_link__poll_settle', 'warmth_link_poll_close',
    'warmth_link__cal_sweep', 'warmth_link_cal_mine', 'warmth_link__export_calendar']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

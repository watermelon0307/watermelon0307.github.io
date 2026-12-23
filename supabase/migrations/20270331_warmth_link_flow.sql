-- 自動化（os/mini/flow.mjs）和一起學習（os/mini/study.mjs）要在伺服器上做的事。
-- 需要 20270312（__push）、20270314（群組權限）、20270315（warmth_mini_items、warmth_mini_marks）、20270329（__cal_next）。可以重複執行。
--
-- 自動化
-- · 規則是 flow/rule（只有管理者能寫）：data.on 什麼時候、data.do 做什麼，格式由 __flow_check 檢查；due 是下一次要看的時間。
--   做過的事是 flow/run，只有這裡能寫，誰都不能假造。
-- · 時間類的每分鐘看一次（__flow_tick）。「有人加入」「有人說到」先排進 warmth_link_flow_queue，由同一支一起處理：
--   絕不在別人送訊息、進群的那一刻做事，做壞了也不會害人的動作失敗。
-- · 沒有排程的時候：誰先打開 App（20270314 的 rooms）或打開自動化那一頁，就順手補上。錯過半天以上就不補。
-- · 不會連鎖：自動化說的話是沒有寄件人的 system 訊息，不會觸發任何規則；它開的待辦和投票（data.auto）只有「說一句」「提醒」的規則會看。
-- · 每次做之前都重看一次：設定的人還在不在、還是不是管理者、能不能說話。不行就停下來，並寫明原因。
--
-- 學習
-- · 測驗的答案放在出題者自己的答案卷（study/sheet，hide = both：自己交卷了才打得開別人的），對答案在伺服器上做。
-- · 番茄鐘每一段結束的通知，在有人坐下、開始、暫停的時候就先排好時間，手機鎖著也會響。
--
-- 只能由伺服器寫的欄位怎麼擋：客戶端（mini_put）碰不到 vault，所以伺服器自己寫的時候在 vault 放一張通行證，觸發器看到就放行並擦掉。
begin;
set local lock_timeout = '5s';

create table if not exists public.warmth_link_flow_queue (
  id bigint generated always as identity primary key,
  rule uuid not null references public.warmth_mini_items(id) on delete cascade,
  slot text not null check (char_length(slot) <= 80),
  what jsonb not null default '{}'::jsonb check (octet_length(what::text) <= 400),
  at timestamptz not null default clock_timestamp(),
  unique (rule, slot)
);
create index if not exists warmth_mini_items_flow on public.warmth_mini_items (room_id, due) where app = 'flow' and kind = 'rule' and state = '' and not gone;
-- 同一條規則、同一次，只會有一筆紀錄
create unique index if not exists warmth_mini_items_flow_run on public.warmth_mini_items (parent, slot) where app = 'flow' and kind = 'run' and slot <> '';

/* ---------- 自動化：小工具 ---------- */
create or replace function public.warmth_link__flow_zone(p text) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(p, '') !~ '^[A-Za-z0-9_+/-]{1,64}$' then return 'Asia/Taipei'; end if;
  perform now() at time zone p; return p;
exception when others then return 'Asia/Taipei';
end $$;

-- 寫給整個聊天室看的名字：群暱稱或暱稱，不用任何人的備註
create or replace function public.warmth_link__flow_names(p_room uuid, p_ids uuid[]) returns text
language sql stable security definer set search_path = '' as $$
  select string_agg(x.n, '、' order by x.o) filter (where x.o <= 6) || case when count(*) > 6 then '等 ' || count(*) || ' 個人' else '' end
    from (select coalesce(nullif(m.nick, ''), p.nickname) as n, row_number() over (order by m.joined_at, m.user_id) as o
      from public.warmth_link_members m join public.warmth_link_profiles p on p.id = m.user_id where m.room_id = p_room and m.user_id = any (p_ids)) x
$$;

-- 把 {名字}、{待辦} 換成這一次的內容；不認得的照原樣留著
create or replace function public.warmth_link__flow_fill(p_text text, p_vars jsonb, p_max integer) returns text
language plpgsql immutable security definer set search_path = '' as $$
declare k text; x text; out text := coalesce(p_text, '');
begin
  for k, x in select key, value from jsonb_each_text(coalesce(p_vars, '{}'::jsonb)) loop out := replace(out, '{' || k || '}', coalesce(x, '')); end loop;
  return left(btrim(out), p_max);
end $$;

-- 規則寫得對不對。說的是人話，直接給使用者看
create or replace function public.warmth_link__flow_check(p_room uuid, o jsonb, d jsonb) returns void
language plpgsql stable security definer set search_path = '' as $$
declare k text := o ->> 't'; t text := d ->> 't'; s text := btrim(coalesce(d ->> 'text', '')); w jsonb; big integer;
  uu constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'; hm constant text := '^([01]\d|2[0-3]):[0-5]\d$';
begin
  if jsonb_typeof(o) is distinct from 'object' or jsonb_typeof(d) is distinct from 'object' then raise exception 'LINK_BAD: 規則還沒寫完'; end if;
  if k is null or k not in ('time', 'date', 'join', 'late', 'poll', 'word') then raise exception 'LINK_BAD: 選一下什麼時候'; end if;
  if k in ('time', 'date') and coalesce(o ->> 'at', '') !~ hm then raise exception 'LINK_BAD: 選一下幾點'; end if;
  if k = 'time' then
    if coalesce(o ->> 'every', '') not in ('day', 'week', 'month') then raise exception 'LINK_BAD: 選每天、每週或每個月'; end if;
    if o ->> 'every' = 'week' then
      if jsonb_typeof(o -> 'days') is distinct from 'array' then raise exception 'LINK_BAD: 選一下星期幾'; end if;
      if jsonb_array_length(o -> 'days') not between 1 and 7 or exists (select from jsonb_array_elements(o -> 'days') x where x::text !~ '^[0-6]$') then raise exception 'LINK_BAD: 選一下星期幾'; end if;
    elsif o ->> 'every' = 'month' and public.warmth_link__int(o, 'day', 1, 31) is null then raise exception 'LINK_BAD: 選一下每個月的哪一天'; end if;
  elsif k = 'date' then
    if public.warmth_link__int(o, 'before', 0, 60) is null then raise exception 'LINK_BAD: 最多提前 60 天'; end if;
    if o ? 'item' then
      if coalesce(o ->> 'item', '') !~ uu then raise exception 'LINK_BAD: 重新選一次是哪個日程'; end if;
      if not exists (select from public.warmth_mini_items where id = (o ->> 'item')::uuid and room_id = p_room and app = 'calendar' and kind = 'event' and not gone and state = '') then raise exception 'LINK_GONE: 那個日程已經不在了，換一個'; end if;
    else
      if coalesce(o ->> 'day', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'LINK_BAD: 選一下是哪一天'; end if;
      begin perform (o ->> 'day')::date; exception when others then raise exception 'LINK_BAD: 日期不對，重新選一次'; end;
    end if;
    if char_length(coalesce(o ->> 'name', '')) > 120 then raise exception 'LINK_TOO_BIG: 日子的名字太長了'; end if;
  elsif k = 'join' then
    if not exists (select from public.warmth_link_rooms where id = p_room and kind = 'group') then raise exception 'LINK_BAD: 兩個人的聊天不會有人加入'; end if;
  elsif k = 'late' then
    if public.warmth_link__int(o, 'after', 0, 720) is null then raise exception 'LINK_BAD: 過期多久要在 30 天以內'; end if;
  elsif k = 'poll' then
    if public.warmth_link__int(o, 'before', 0, 72) is null then raise exception 'LINK_BAD: 最多在截止前 72 小時'; end if;
  else
    w := o -> 'words';
    if jsonb_typeof(w) is distinct from 'array' then raise exception 'LINK_BAD: 寫一個關鍵字'; end if;
    if jsonb_array_length(w) not between 1 and 10 or exists (select from jsonb_array_elements(w) x where jsonb_typeof(x) <> 'string' or char_length(btrim(x #>> '{}')) not between 1 and 20) then raise exception 'LINK_BAD: 關鍵字 1 到 10 個，每個最多 20 字'; end if;
  end if;

  if t is null or t not in ('say', 'remind', 'todo', 'event', 'poll', 'note') then raise exception 'LINK_BAD: 選一下要做什麼'; end if;
  big := case when t in ('say', 'note') then 500 when t = 'remind' then 200 else 100 end;
  if s = '' then raise exception 'LINK_BAD: %', case t when 'say' then '寫一下要說什麼' when 'remind' then '寫一下提醒什麼' when 'note' then '寫一下要加什麼' when 'poll' then '寫一下要問什麼' else '寫一下名稱' end; end if;
  if char_length(s) > big then raise exception 'LINK_TOO_BIG: 最多 % 字', big; end if;
  perform public.warmth_link__safe(s);
  if t = 'say' and d ? 'at' then
    if coalesce(d ->> 'at', '') !~ uu then raise exception 'LINK_BAD: 重新選一次頻道'; end if;
    if not exists (select from public.warmth_link_rooms r join public.warmth_link_channels c on c.room_id = r.id where r.id = (d ->> 'at')::uuid and r.parent = p_room and c.kind <> 'news') then raise exception 'LINK_GONE: 那個頻道不能用，換一個'; end if;
  elsif t = 'remind' then
    w := d -> 'who';
    if jsonb_typeof(w) = 'array' then
      if jsonb_array_length(w) not between 1 and 50 or exists (select from jsonb_array_elements(w) x where coalesce(x #>> '{}', '') !~ uu) then raise exception 'LINK_BAD: 選一下提醒誰'; end if;
    elsif coalesce(w #>> '{}', '') = 'them' then
      if k in ('time', 'date') then raise exception 'LINK_BAD: 選一下提醒誰'; end if;
    elsif coalesce(w #>> '{}', '') <> 'all' then raise exception 'LINK_BAD: 選一下提醒誰'; end if;
  elsif t in ('todo', 'event') then
    if d ? 'days' and public.warmth_link__int(d, 'days', 0, 60) is null then raise exception 'LINK_BAD: 最多排到 60 天後'; end if;
    if t = 'event' and not d ? 'days' then raise exception 'LINK_BAD: 選一下幾天後'; end if;
    if d ? 'at' and coalesce(d ->> 'at', '') !~ hm then raise exception 'LINK_BAD: 選一下幾點'; end if;
    if t = 'todo' and d ? 'duty' and coalesce(d ->> 'duty', '') <> 'them' and coalesce(d ->> 'duty', '') !~ uu then raise exception 'LINK_BAD: 選一下誰負責'; end if;
  elsif t = 'poll' then
    w := d -> 'options';
    if jsonb_typeof(w) is distinct from 'array' then raise exception 'LINK_BAD: 至少要有兩個選項'; end if;
    if jsonb_array_length(w) not between 2 and 12 or exists (select from jsonb_array_elements(w) x where jsonb_typeof(x) <> 'string' or char_length(btrim(x #>> '{}')) not between 1 and 60) then raise exception 'LINK_BAD: 選項 2 到 12 個，每個最多 60 字'; end if;
    if (select count(distinct btrim(x #>> '{}')) from jsonb_array_elements(w) x) <> jsonb_array_length(w) then raise exception 'LINK_BAD: 有兩個選項一樣'; end if;
    if public.warmth_link__int(d, 'hours', 1, 720) is null then raise exception 'LINK_BAD: 選一下投多久'; end if;
    perform public.warmth_link__safe(w::text);
  elsif t = 'note' then
    if coalesce(d ->> 'page', '') !~ uu then raise exception 'LINK_BAD: 選一下寫進哪一頁'; end if;
    if not exists (select from public.warmth_mini_items where id = (d ->> 'page')::uuid and room_id = p_room and app = 'notes' and kind = 'page' and not gone) then raise exception 'LINK_GONE: 那一頁筆記已經不在了，換一頁'; end if;
  end if;
end $$;

-- p_after 之後下一次要看的時間。待辦、投票看的是「最近一個會到的時間」，最久十五分鐘看一次（中間可能有人新增）
create or replace function public.warmth_link__flow_next(p_room uuid, p_rule jsonb, p_after timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare o jsonb := p_rule -> 'on'; talk boolean := p_rule -> 'do' ->> 't' in ('say', 'remind'); z text := public.warmth_link__flow_zone(p_rule -> 'on' ->> 'tz'); a timestamp := p_after at time zone z; day_ date; t timestamptz; s timestamptz; clock_ time;
  i public.warmth_mini_items; early integer; want date; w interval;
begin
  case o ->> 't'
  when 'time' then
    clock_ := (o ->> 'at')::time;
    if o ->> 'every' = 'month' then
      for n in 0..2 loop   -- 沒有 31 日的月份算最後一天
        day_ := (date_trunc('month', a) + make_interval(months => n))::date;
        day_ := least(day_ + (o ->> 'day')::integer - 1, (day_ + interval '1 month' - interval '1 day')::date);
        t := (day_ + clock_) at time zone z; if t > p_after then return t; end if;
      end loop;
      return null;
    end if;
    for n in 0..8 loop
      day_ := a::date + n; continue when o ->> 'every' = 'week' and not (o -> 'days') @> to_jsonb(extract(dow from day_)::integer);
      t := (day_ + clock_) at time zone z; if t > p_after then return t; end if;
    end loop;
    return null;
  when 'date' then
    clock_ := (o ->> 'at')::time; early := coalesce(public.warmth_link__int(o, 'before', 0, 60), 0);
    if o ? 'item' then
      select * into i from public.warmth_mini_items where id = (o ->> 'item')::uuid and app = 'calendar' and kind = 'event' and not gone and state = '';
      if i.id is null then return null; end if;
      s := p_after - interval '1 day';
      for n in 1..90 loop
        s := public.warmth_link__cal_next(i, s); exit when s is null;
        t := ((s at time zone z)::date - early + clock_) at time zone z; if t > p_after then return t; end if;
      end loop;
      return null;
    end if;
    want := (o ->> 'day')::date;
    if o ->> 'yearly' is distinct from 'true' then t := (want - early + clock_) at time zone z; return case when t > p_after then t end; end if;
    for n in extract(year from a)::integer .. extract(year from a)::integer + 2 loop   -- 2 月 29 日在平年算 28 日
      day_ := make_date(n, extract(month from want)::integer, 1); day_ := least(day_ + extract(day from want)::integer - 1, (day_ + interval '1 month' - interval '1 day')::date);
      t := (day_ - early + clock_) at time zone z; if t > p_after then return t; end if;
    end loop;
    return null;
  when 'late' then
    w := make_interval(hours => (o ->> 'after')::integer);
    select min(x.due) + w into t from public.warmth_mini_items x where x.room_id = p_room and x.app = 'todo' and x.kind = 'task' and not x.gone and x.state <> 'done' and (talk or not x.data ? 'auto') and x.due + w > p_after;
    return greatest(p_after + interval '30 seconds', least(t, p_after + interval '15 minutes'));
  when 'poll' then
    w := make_interval(hours => (o ->> 'before')::integer);
    select min((x.data ->> 'until')::timestamptz) - w into t from public.warmth_mini_items x where x.room_id = p_room and x.app = 'poll' and x.kind = 'poll' and not x.gone and x.state not in ('done', 'closed') and (talk or not x.data ? 'auto')
      and case when x.data ->> 'until' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' then (x.data ->> 'until')::timestamptz - w > p_after else false end;
    return greatest(p_after + interval '30 seconds', least(t, p_after + interval '15 minutes'));
  else return null;   -- 有人加入、有人說到：看佇列
  end case;
end $$;

-- 規則怎麼存。管理者改了規則就從現在重新算；換了內容才重新檢查
create or replace function public.warmth_link__flow_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare fresh boolean := tg_op = 'INSERT'; moved boolean;
begin
  if new.vault is not null then new.vault := null; return new; end if;   -- 自動化自己寫的
  if new.kind = 'run' then
    if fresh or (new.title, new.state, new.data, new.parent) is distinct from (old.title, old.state, old.data, old.parent) then raise exception 'LINK_FORBIDDEN: 這份紀錄是自動化自己寫的'; end if;
    return new;
  end if;
  if new.gone then new.due := null; return new; end if;
  if fresh or old.gone then
    if (select count(*) from public.warmth_mini_items where room_id = new.room_id and app = 'flow' and kind = 'rule' and not gone and id <> new.id) >= 30 then raise exception 'LINK_LIMIT: 規則最多 30 條，先刪掉用不到的'; end if;
  end if;
  moved := fresh or (new.data -> 'on', new.data -> 'do') is distinct from (old.data -> 'on', old.data -> 'do');
  if not moved and not old.gone and new.state = old.state then return new; end if;
  if moved and (new.data ? 'on' or new.data ? 'do') then perform public.warmth_link__flow_check(new.room_id, new.data -> 'on', new.data -> 'do'); end if;
  if new.state = '' then new.data := new.data - 'why'; end if;
  new.opens := now();   -- 待辦、投票只看這之後才到時間的，剛寫好的規則不會把舊帳一次翻出來
  new.due := case when new.state = '' and new.data ? 'on' then public.warmth_link__flow_next(new.room_id, new.data, now()) end;
  if new.due is null and new.state = '' and new.data -> 'on' ->> 't' in ('time', 'date') and (fresh or not old.gone) then raise exception 'LINK_BAD: 這個時間已經過了，選以後的日子'; end if;
  return new;
end $$;
create or replace trigger warmth_link_flow_guard before insert or update on public.warmth_mini_items for each row when (new.app = 'flow') execute function public.warmth_link__flow_guard();

-- 日程改了時間、改了名字、取消或刪掉：跟著它的規則一起改
create or replace function public.warmth_link__flow_moved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.warmth_mini_items i set vault = '"flow"', rev = new.rev, ver = i.ver + 1,
      state = case when new.gone or new.state <> '' then 'off' else i.state end,
      due = case when new.gone or new.state <> '' or i.state <> '' then null else public.warmth_link__flow_next(i.room_id, i.data, now()) end,
      data = jsonb_set(i.data, '{on,name}', to_jsonb(new.title)) || case when new.gone then '{"why":"那個日程刪掉了"}'::jsonb when new.state = 'canceled' then '{"why":"那個日程取消了"}' when new.state <> '' then '{"why":"那個日程還在找時間"}' else '{}' end
    where i.room_id = new.room_id and i.app = 'flow' and i.kind = 'rule' and not i.gone and i.data -> 'on' ->> 'item' = new.id::text;
  return null;
exception when others then return null;   -- 自動化出錯不能害人改不了日程
end $$;
create or replace trigger warmth_link_flow_moved after update of title, due, data, state, gone on public.warmth_mini_items for each row
  when (new.app = 'calendar' and new.kind = 'event' and (old.title, old.due, old.data, old.state, old.gone) is distinct from (new.title, new.due, new.data, new.state, new.gone)) execute function public.warmth_link__flow_moved();

/* ---------- 自動化：聽到什麼先記下來 ---------- */
create or replace function public.warmth_link__flow_join() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.warmth_link_flow_queue(rule, slot, what)
    select i.id, 'join:' || f.user_id || ':' || floor(extract(epoch from clock_timestamp()))::bigint, jsonb_build_object('p', f.user_id)
      from fresh f join public.warmth_mini_items i on i.room_id = f.room_id and i.app = 'flow' and i.kind = 'rule' and i.state = '' and not i.gone and i.data -> 'on' ->> 't' = 'join'
      join public.warmth_link_rooms r on r.id = f.room_id and r.kind = 'group' and r.parent is null
    on conflict do nothing;
  return null;
exception when others then return null;   -- 自動化出錯不能害人進不了群
end $$;
create or replace trigger warmth_link_flow_join after insert on public.warmth_link_members referencing new table as fresh for each statement execute function public.warmth_link__flow_join();

create or replace function public.warmth_link__flow_hear() returns trigger
language plpgsql security definer set search_path = '' as $$
declare root uuid := coalesce(new.parent, new.id); s text;
begin
  if not exists (select from public.warmth_mini_items where room_id = root and app = 'flow' and kind = 'rule' and state = '' and not gone and data -> 'on' ->> 't' = 'word') then return null; end if;
  -- 只聽大家都看得到的地方：不公開的頻道裡說的話，不能被搬進全群都看得到的待辦和筆記
  if new.parent is not null and not exists (select from public.warmth_link_channels where room_id = new.id and open) then return null; end if;
  select lower(normalize(body, nfkc)) into s from public.warmth_link_messages where id = new.last_id and kind = 'text';
  if s is null then return null; end if;
  insert into public.warmth_link_flow_queue(rule, slot, what)
    select i.id, 'word:' || new.last_id, jsonb_build_object('m', new.last_id)
      from public.warmth_mini_items i where i.room_id = root and i.app = 'flow' and i.kind = 'rule' and i.state = '' and not i.gone and i.data -> 'on' ->> 't' = 'word'
        and exists (select from jsonb_array_elements_text(i.data -> 'on' -> 'words') w where strpos(s, lower(normalize(btrim(w), nfkc))) > 0)
    on conflict do nothing;
  return null;
exception when others then return null;   -- 自動化出錯不能害人的訊息送不出去
end $$;
create or replace trigger warmth_link_flow_hear after update of last_id on public.warmth_link_rooms for each row
  when (new.last_kind = 'text' and new.last_id > old.last_id and new.last_sender is not null) execute function public.warmth_link__flow_hear();

/* ---------- 自動化：做一次 ---------- */
-- 設定的人現在還能不能讓它做。stop＝停下規則；skip＝這次先不做
create or replace function public.warmth_link__flow_ban(p_room uuid, p_who uuid, p_do text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r public.warmth_link_rooms; peer uuid;
begin
  select * into r from public.warmth_link_rooms where id = p_room;
  if p_who is null or not exists (select from public.warmth_link_members where room_id = p_room and user_id = p_who) then return '{"stop":"設定的人已經不在這裡了"}'; end if;
  if r.kind = 'direct' then
    peer := case when r.a_id = p_who then r.b_id else r.a_id end;
    if public.warmth_link__is_blocked(p_who, peer) or public.warmth_link__is_blocked(peer, p_who) or not public.warmth_link__is_friend(p_who, peer) then return '{"stop":"你們現在不是好友"}'; end if;
    return null;
  end if;
  if not public.warmth_link__lead(p_room, p_who) then return '{"stop":"設定的人已經不是管理者了"}'; end if;
  if p_do in ('say', 'remind') and public.warmth_link__gag(p_room, p_who) is not null or not public.warmth_link__may(p_room, p_who, 'mini') then return '{"skip":"設定的人現在不能發言"}'; end if;
  return null;
end $$;

create or replace function public.warmth_link__flow_put(p_room uuid, p_app text, p_kind text, p_title text, p_data jsonb, p_due timestamptz, p_duty uuid, p_by uuid, p_rev bigint) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare x uuid := gen_random_uuid();
begin
  if (select count(*) from public.warmth_mini_items where room_id = p_room and app = p_app and kind = p_kind and not gone) >= (select most from public.warmth_mini_kinds where app = p_app and kind = p_kind) then raise exception 'LINK_LIMIT: 那裡已經放滿了，先整理一下'; end if;
  insert into public.warmth_mini_items(id, room_id, app, kind, author, title, data, due, duty, pos, rev, ver, editor)
    values (x, p_room, p_app, p_kind, p_by, left(p_title, 120), jsonb_strip_nulls(p_data), p_due, p_duty,
      coalesce((select max(pos) from public.warmth_mini_items where room_id = p_room and app = p_app and kind = p_kind and not gone), 0) + 1024, p_rev, 1, p_by);
  insert into public.warmth_mini_apps(room_id, app, adder, pos) values (p_room, p_app, p_by, (select count(*) from public.warmth_mini_apps where room_id = p_room)) on conflict do nothing;
  return x;
end $$;

-- 開好的投票、日程放一張卡片到聊天裡，點了就打開。發不出去（慢速模式之類）就改成一行字，不能害投票沒開成
create or replace function public.warmth_link__flow_card(p_room uuid, p_by uuid, p_app text, p_kind text, p_item uuid, p_text text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  begin
    perform public.warmth_link__post(p_room, p_by, 'activity', left(p_text, 60), jsonb_build_object('type', 'mini', 'activity', p_item, 'app', p_app, 'kind', p_kind, 'item', p_item, 'auto', true), 'flow:' || p_item, left(p_text, 80));
  exception when lock_not_available or deadlock_detected then raise;
    when others then perform public.warmth_link__post(p_room, null, 'system', p_text, '{"bot":"timer"}'::jsonb, null, left(p_text, 80));
  end;
end $$;

-- 真的動手。c：{ v:{替換的字}, them:[這次說的是誰], who:怎麼稱呼, room:在哪個頻道 }。回傳 { title: 做了什麼, data }
create or replace function public.warmth_link__flow_act(i public.warmth_mini_items, p_slot text, c jsonb, p_by uuid, p_try boolean, p_rev bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare d jsonb := i.data -> 'do'; z text := public.warmth_link__flow_zone(i.data -> 'on' ->> 'tz'); k text := d ->> 't'; s text; tag text := case when p_try then '自動化試跑' else '自動化' end;
  spot uuid := i.room_id; them uuid[]; ids uuid[]; who uuid; t timestamptz; today date; x uuid; m public.warmth_link_messages; p public.warmth_mini_items; names text; big integer; w text;
begin
  today := (now() at time zone z)::date;
  them := array(select h.user_id from public.warmth_link_members h where h.room_id = i.room_id and case when jsonb_typeof(c -> 'them') = 'array' then c -> 'them' ? h.user_id::text else false end);
  s := public.warmth_link__flow_fill(d ->> 'text', c -> 'v', case when k in ('say', 'note') then 900 when k = 'remind' then 300 else 120 end);
  if s = '' then raise exception 'LINK_BAD: 換好內容之後是空的'; end if;
  perform public.warmth_link__safe(s);
  select public.warmth_link__word(g.words, s) into w from public.warmth_link_group_rules g where g.room_id = i.room_id;
  if w is not null then raise exception 'LINK_FORBIDDEN: 這個群不能說「%」', w; end if;
  if k = 'say' then
    select r.id into x from public.warmth_link_rooms r where r.parent = i.room_id and r.id::text = coalesce(d ->> 'at', c ->> 'room');
    spot := coalesce(x, spot); s := tag || '：' || s;
    m := public.warmth_link__post(spot, null, 'system', s, jsonb_strip_nulls(jsonb_build_object('bot', 'timer', 'flow', i.id)), null, left(s, 80));
    if d ->> 'ring' = 'true' and not p_try then
      perform public.warmth_link__push(array(select h.user_id from public.warmth_link_members h where h.room_id = spot and not h.muted), 'mini',
        coalesce(nullif((select name from public.warmth_link_rooms where id = i.room_id), ''), '自動化'), '自動化說了一句話', '/link/room/' || spot, 'flow:' || i.id);
    end if;
    return jsonb_build_object('title', left('說了：' || substr(s, char_length(tag) + 2), 120), 'data', jsonb_build_object('t', k));
  elsif k = 'remind' then
    ids := case when jsonb_typeof(d -> 'who') = 'array' then array(select h.user_id from public.warmth_link_members h where h.room_id = i.room_id and d -> 'who' ? h.user_id::text)
      when d ->> 'who' = 'them' and cardinality(them) > 0 then them
      else array(select h.user_id from public.warmth_link_members h where h.room_id = i.room_id) end;
    if cardinality(ids) = 0 then raise exception 'LINK_GONE: 要提醒的人都不在這裡了'; end if;
    names := case when c ? 'who' and d ->> 'who' = 'them' then c ->> 'who' when cardinality(ids) > 1 and cardinality(ids) = (select count(*) from public.warmth_link_members h where h.room_id = i.room_id) then '大家' else public.warmth_link__flow_names(i.room_id, ids) end;
    perform public.warmth_link__push(ids, 'remind', tag || '提醒', left(s, 120), '/link/room/' || i.room_id, left('flow:' || coalesce(i.id::text, 'try') || ':' || p_slot, 90), interval '0');
    s := tag || '提醒' || names || '：' || s;
    perform public.warmth_link__post(i.room_id, null, 'system', s, jsonb_strip_nulls(jsonb_build_object('bot', 'timer', 'flow', i.id)), null, left(s, 80));
    return jsonb_build_object('title', left('提醒了' || substr(s, char_length(tag) + 3), 120), 'data', jsonb_build_object('t', k));
  elsif k in ('todo', 'event') then
    if d ? 'days' then t := (today + (d ->> 'days')::integer + coalesce(d ->> 'at', case when k = 'todo' then '18:00' else '00:00' end)::time) at time zone z; end if;
    if k = 'todo' then
      who := case when d ->> 'duty' = 'them' then them[1] else (select h.user_id from public.warmth_link_members h where h.room_id = i.room_id and h.user_id::text = d ->> 'duty') end;
      x := public.warmth_link__flow_put(i.room_id, 'todo', 'task', s, jsonb_build_object('auto', coalesce(i.id::text, 'try')), t, who, p_by, p_rev);
      return jsonb_build_object('title', left('加了待辦：' || s, 120), 'data', jsonb_build_object('t', k, 'app', 'todo', 'item', x));
    end if;
    x := public.warmth_link__flow_put(i.room_id, 'calendar', 'event', s, jsonb_build_object('auto', coalesce(i.id::text, 'try'), 'tz', z, 'allDay', case when not d ? 'at' then true end,
        'start', case when d ? 'at' then to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') else to_char(today + (d ->> 'days')::integer, 'YYYY-MM-DD') end,
        'end', case when d ? 'at' then to_char((t + interval '1 hour') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end), t, null, p_by, p_rev);
    perform public.warmth_link__flow_card(i.room_id, p_by, 'calendar', 'event', x, tag || '排的：' || s);
    return jsonb_build_object('title', left('排了日程：' || s, 120), 'data', jsonb_build_object('t', k, 'app', 'calendar', 'item', x));
  elsif k = 'poll' then
    x := public.warmth_link__flow_put(i.room_id, 'poll', 'poll', s, jsonb_build_object('auto', coalesce(i.id::text, 'try'), 'options', d -> 'options', 'many', case when d ->> 'many' = 'true' then true end,
        'until', to_char((now() + make_interval(hours => (d ->> 'hours')::integer)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), null, null, p_by, p_rev);
    perform public.warmth_link__flow_card(i.room_id, p_by, 'poll', 'poll', x, tag || '開的：' || s);
    return jsonb_build_object('title', left('開了投票：' || s, 120), 'data', jsonb_build_object('t', k, 'app', 'poll', 'item', x));
  end if;
  -- 寫進筆記：接在最後一行後面，跟有人在編輯一樣算一個新版本，舊的留在版本紀錄裡
  select * into p from public.warmth_mini_items where id = (d ->> 'page')::uuid and room_id = i.room_id and app = 'notes' and kind = 'page' and not gone for no key update;
  if p.id is null then raise exception 'LINK_GONE: 那一頁筆記已經不在了'; end if;
  select body into big from public.warmth_mini_kinds where app = 'notes' and kind = 'page';
  w := case when btrim(p.body, E' \n') = '' then '' else rtrim(p.body, E' \n') || E'\n' end || s;
  if length(w) > big then raise exception 'LINK_TOO_BIG: 那一頁筆記已經寫滿了'; end if;
  insert into public.warmth_mini_past(item, ver, title, body, data, editor) values (p.id, p.ver, p.title, p.body, p.data, p.editor) on conflict do nothing;
  delete from public.warmth_mini_past where item = p.id and ver not in (select ver from public.warmth_mini_past where item = p.id order by ver desc limit 20);
  update public.warmth_mini_items set body = w, rev = p_rev, ver = ver + 1, changed = clock_timestamp(), editor = p_by where id = p.id;
  return jsonb_build_object('title', left('寫進「' || left(coalesce(nullif(p.title, ''), '沒有標題的一頁'), 30) || '」：' || s, 120), 'data', jsonb_build_object('t', k, 'app', 'notes', 'item', p.id));
end $$;

create or replace function public.warmth_link__flow_log(i public.warmth_mini_items, p_slot text, p_state text, p_title text, p_data jsonb, p_by uuid, p_rev bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare x uuid := gen_random_uuid(); cut timestamptz;
begin
  insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, slot, title, data, state, rev, ver, editor, vault)
    values (x, i.room_id, 'flow', 'run', (select id from public.warmth_link_profiles where id = p_by), i.id, left(p_slot, 40), left(p_title, 120), coalesce(p_data, '{}'::jsonb), p_state, p_rev, 1, p_by, '"flow"');
  -- 每個聊天室留最近 300 筆
  select made into cut from public.warmth_mini_items where room_id = i.room_id and app = 'flow' and kind = 'run' and not gone order by made desc offset 300 limit 1;
  if cut is not null then update public.warmth_mini_items set gone = true, rev = p_rev, changed = clock_timestamp() where room_id = i.room_id and app = 'flow' and kind = 'run' and not gone and made <= cut; end if;
  return jsonb_build_object('id', x, 'state', p_state, 'title', left(p_title, 120));
end $$;

create or replace function public.warmth_link__flow_stop(p_id uuid, p_why text, p_rev bigint) returns void
language sql volatile security definer set search_path = '' as $$
  update public.warmth_mini_items set state = 'off', data = data || jsonb_build_object('why', p_why), due = null, rev = p_rev, ver = ver + 1, vault = '"flow"' where id = p_id
$$;

-- 做一次並記下來。同一條規則的同一次（p_slot）只會做一次
create or replace function public.warmth_link__flow_run(i public.warmth_mini_items, p_slot text, c jsonb, p_try boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v bigint; who uuid := coalesce(i.editor, i.author); no jsonb; r jsonb; out jsonb; cap text := 'cap:' || to_char(now(), 'YYYYMMDD'); say text;
begin
  if not p_try and exists (select from public.warmth_mini_items where parent = i.id and kind = 'run' and slot = left(p_slot, 40)) then return null; end if;
  v := public.warmth_link__mini_rev(i.room_id);
  no := public.warmth_link__flow_ban(i.room_id, who, i.data -> 'do' ->> 't');
  if no ? 'stop' then
    perform public.warmth_link__flow_stop(i.id, no ->> 'stop', v);
    out := public.warmth_link__flow_log(i, p_slot, 'stop', '停下來了：' || (no ->> 'stop'), '{}', who, v);
  elsif no is not null then out := public.warmth_link__flow_log(i, p_slot, 'skip', '這次沒做：' || (no ->> 'skip'), '{}', who, v);
  elsif not p_try and (select count(*) from public.warmth_mini_items where parent = i.id and kind = 'run' and made > now() - interval '1 day') >= 60 then
    if exists (select from public.warmth_mini_items where parent = i.id and kind = 'run' and slot = cap) then return null; end if;
    out := public.warmth_link__flow_log(i, cap, 'skip', '今天已經做了 60 次，明天再繼續', '{}', who, v);
  else
    begin
      r := public.warmth_link__flow_act(i, p_slot, c, who, p_try, v);
      out := public.warmth_link__flow_log(i, p_slot, case when p_try then 'try' else 'ok' end, r ->> 'title', r -> 'data', who, v);
    exception when lock_not_available or deadlock_detected or query_canceled then raise;   -- 剛好有人在忙：這次當作沒發生，下一分鐘再來
      when others then
        say := case when sqlerrm ~ '^LINK_[A-Z_]+: ' then regexp_replace(sqlerrm, '^LINK_[A-Z_]+: ', '') else '伺服器出了點問題' end;
        out := public.warmth_link__flow_log(i, p_slot, 'fail', '沒做成：' || say, '{}', who, v);
        if sqlerrm like 'LINK_GONE:%' and not p_try then perform public.warmth_link__flow_stop(i.id, say, v); end if;   -- 要寫的那一頁、要提醒的人不在了，再試也一樣
    end;
  end if;
  perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = i.room_id), 'mini');
  return out;
end $$;

/* ---------- 自動化：這一次說的是什麼 ---------- */
create or replace function public.warmth_link__flow_vars(o jsonb, p_at timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare day_ date := (p_at at time zone public.warmth_link__flow_zone(o ->> 'tz'))::date; v jsonb; i public.warmth_mini_items; early integer; y integer;
begin
  v := jsonb_build_object('日期', extract(month from day_)::integer || ' 月 ' || extract(day from day_)::integer || ' 日', '星期', '星期' || substr('日一二三四五六', extract(dow from day_)::integer + 1, 1));
  if o ->> 't' = 'date' then
    early := coalesce(public.warmth_link__int(o, 'before', 0, 60), 0);
    if o ? 'item' then select * into i from public.warmth_mini_items where id = (o ->> 'item')::uuid; y := extract(year from i.due); else y := left(o ->> 'day', 4)::integer; end if;
    v := v || jsonb_build_object('日子', coalesce(nullif(i.title, ''), nullif(o ->> 'name', ''), '那一天'), '天數', early, '幾年', greatest(0, extract(year from day_ + early)::integer - coalesce(y, 0)));
  end if;
  return v;
end $$;

-- 投票最多人選的是什麼。截止之後大家本來就看得到，匿名的也只說票數
create or replace function public.warmth_link__flow_tally(i public.warmth_mini_items) returns text
language plpgsql stable security definer set search_path = '' as $$
declare out text;
begin
  if i.data ->> 'rank' = 'true' then return '打開投票看結果'; end if;
  with votes as (select c::integer as n, count(*) as many from public.warmth_mini_marks m cross join lateral jsonb_array_elements_text(case when jsonb_typeof(m.value -> 'o') = 'array' then m.value -> 'o' else '[]'::jsonb end) c
      where m.item = i.id and m.kind in ('vote', 'late') group by 1),
    best as (select n, many from votes where many = (select max(many) from votes))
  select '最多人選' || string_agg(coalesce(nullif(i.data -> 'options' ->> b.n, ''), (select x.title from public.warmth_mini_items x where x.parent = i.id and x.kind = 'option' and x.data ->> 'i' = b.n::text limit 1), '某個選項'), '、' order by b.n) || '（' || max(b.many) || ' 票）' into out from best b;
  return coalesce(out, '沒有人投票');
exception when others then return '打開投票看結果';
end $$;

create or replace function public.warmth_link__flow_poll(i public.warmth_mini_items) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare rest uuid[]; names text;
begin
  rest := array(select m.user_id from public.warmth_link_members m where m.room_id = i.room_id and not exists (select from public.warmth_mini_marks k where k.item = i.id and k.kind in ('vote', 'late') and k.pid = m.user_id));
  -- 匿名投票連「誰投了」也不說
  names := case when coalesce(i.data ->> 'secret', '') = 'true' then '還沒投的人' else coalesce(public.warmth_link__flow_names(i.room_id, rest), '大家') end;
  return jsonb_build_object('v', jsonb_build_object('投票', i.title, '名字', names, '結果', case when public.warmth_link__mini_closed(i) then public.warmth_link__flow_tally(i) else '還沒截止' end), 'them', to_jsonb(rest), 'who', names, 'none', cardinality(rest) = 0);
end $$;

/* ---------- 自動化：輪到誰了 ---------- */
-- 一條到時間的規則。先鎖聊天室再鎖規則，跟一般寫入同一個順序
create or replace function public.warmth_link__flow_due(p_id uuid) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid; i public.warmth_mini_items; o jsonb; t_now timestamptz; s timestamptz; vars jsonb; x record; n integer := 0; ctx jsonb; w interval; talk boolean; ids uuid[];
begin
  select room_id into rid from public.warmth_mini_items where id = p_id;
  insert into public.warmth_mini_rooms(room_id) values (rid) on conflict do nothing;
  perform 1 from public.warmth_mini_rooms where room_id = rid for update;
  t_now := clock_timestamp();
  select * into i from public.warmth_mini_items where id = p_id and app = 'flow' and kind = 'rule' and state = '' and not gone and due <= t_now for no key update;
  if i.id is null then return 0; end if;
  o := i.data -> 'on'; talk := i.data -> 'do' ->> 't' in ('say', 'remind');
  update public.warmth_mini_items set vault = '"flow"', due = public.warmth_link__flow_next(rid, i.data, t_now), opens = case when o ->> 't' in ('late', 'poll') then t_now else opens end,
    rev = case when o ->> 't' in ('time', 'date') then public.warmth_link__mini_rev(rid) else rev end where id = i.id;
  if exists (select from public.warmth_mini_apps where room_id = rid and app = 'flow' and config ->> 'off' = 'true') then return 0; end if;   -- 全部暫停
  if o ->> 't' in ('time', 'date') then
    if i.due < t_now - interval '12 hours' then   -- 隔了好幾天才有人打開：半天之內的那一次還是要做，更早的就算了
      s := public.warmth_link__flow_next(rid, i.data, t_now - interval '12 hours');
      if s is null or s > t_now then
        perform public.warmth_link__flow_log(i, to_char(i.due at time zone 'UTC', 'YYYYMMDDHH24MI'), 'skip', '這次沒做：到時間的時候沒有人打開 App，隔太久就不補了', '{}', coalesce(i.editor, i.author), public.warmth_link__mini_rev(rid));
        return 0;
      end if;
      i.due := s;
    end if;
    if public.warmth_link__flow_run(i, to_char(i.due at time zone 'UTC', 'YYYYMMDDHH24MI'), jsonb_build_object('v', public.warmth_link__flow_vars(o, i.due))) is not null then n := 1; end if;
    return n;
  end if;
  vars := public.warmth_link__flow_vars(o, t_now);
  if o ->> 't' = 'late' then
    w := make_interval(hours => (o ->> 'after')::integer);
    -- 同一輪過期的寫在同一句裡，不洗版
    select string_agg(t.title, '、' order by t.due) filter (where t.r <= 5) || case when count(*) > 5 then '等 ' || count(*) || ' 件' else '' end as what, array_agg(distinct t.duty) filter (where t.duty is not null) as duty into x from (
      select q.title, q.due, q.duty, row_number() over (order by q.due, q.id) as r from public.warmth_mini_items q where q.room_id = rid and q.app = 'todo' and q.kind = 'task' and not q.gone and q.state <> 'done' and (talk or not q.data ? 'auto')
        and q.due + w > i.opens and q.due + w <= t_now) t;
    if x.what is null then return 0; end if;
    ids := coalesce(x.duty, '{}'::uuid[]);
    ctx := jsonb_build_object('v', vars || jsonb_build_object('待辦', x.what, '名字', coalesce(public.warmth_link__flow_names(rid, ids), '大家')), 'them', to_jsonb(ids));
    if public.warmth_link__flow_run(i, 'late:' || to_char(t_now at time zone 'UTC', 'YYYYMMDDHH24MISS'), ctx) is not null then n := 1; end if;
  elsif o ->> 't' = 'poll' then
    w := make_interval(hours => (o ->> 'before')::integer);
    for x in select q.id from public.warmth_mini_items q where q.room_id = rid and q.app = 'poll' and q.kind = 'poll' and not q.gone and (talk or not q.data ? 'auto')
        and not exists (select from public.warmth_mini_items h where h.parent = i.id and h.kind = 'run' and h.slot = 'poll:' || md5(q.id::text))
        and case when q.state in ('done', 'closed') then w = interval '0' and q.changed > i.opens   -- 提早截止也算截止
          when q.data ->> 'until' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' then greatest((q.data ->> 'until')::timestamptz - w, q.made) > i.opens and (q.data ->> 'until')::timestamptz - w <= t_now
            and (w = interval '0' or (q.data ->> 'until')::timestamptz > t_now) else false end
        order by q.made limit 5 loop
      select public.warmth_link__flow_poll(q) into ctx from public.warmth_mini_items q where q.id = x.id;
      if (ctx ->> 'none')::boolean and w > interval '0' then continue; end if;   -- 每個人都投了，就不用再催
      if public.warmth_link__flow_run(i, 'poll:' || md5(x.id::text), jsonb_set(ctx, '{v}', vars || (ctx -> 'v'))) is not null then n := n + 1; end if;
    end loop;
  end if;
  return n;
end $$;

-- 排在佇列裡的：有人加入（同一批寫在同一句）、有人說到關鍵字
create or replace function public.warmth_link__flow_heard(p_id uuid) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid; i public.warmth_mini_items; o jsonb; q record; ids uuid[]; last_ bigint; m public.warmth_link_messages; vars jsonb; w text; flat text; rest text; n integer := 0;
begin
  select room_id into rid from public.warmth_mini_items where id = p_id;
  insert into public.warmth_mini_rooms(room_id) values (rid) on conflict do nothing;
  perform 1 from public.warmth_mini_rooms where room_id = rid for update;
  select * into i from public.warmth_mini_items where id = p_id and app = 'flow' and kind = 'rule' and state = '' and not gone for no key update;
  o := i.data -> 'on';
  if i.id is null or exists (select from public.warmth_mini_apps where room_id = rid and app = 'flow' and config ->> 'off' = 'true') then delete from public.warmth_link_flow_queue where rule = p_id; return 0; end if;
  vars := public.warmth_link__flow_vars(o, clock_timestamp());
  if o ->> 't' = 'join' then
    with took as (delete from public.warmth_link_flow_queue where rule = p_id returning id, what)
      select array_agg(distinct (what ->> 'p')::uuid), max(id) into ids, last_ from took;
    ids := array(select user_id from public.warmth_link_members where room_id = rid and user_id = any (ids));   -- 進來又走了的不算
    if cardinality(ids) = 0 then return 0; end if;
    if public.warmth_link__flow_run(i, 'join:' || last_, jsonb_build_object('v', vars || jsonb_build_object('名字', public.warmth_link__flow_names(rid, ids)), 'them', to_jsonb(ids))) is not null then n := 1; end if;
    return n;
  end if;
  for q in with took as (delete from public.warmth_link_flow_queue where id in (select id from public.warmth_link_flow_queue where rule = p_id order by id limit 10) returning id, what) select * from took order by id loop
    select * into m from public.warmth_link_messages where id = (q.what ->> 'm')::bigint and kind = 'text' and recalled_at is null;
    continue when m.id is null or o ->> 't' <> 'word' or m.created_at < now() - interval '12 hours';
    -- 說話、提醒的五分鐘內只回一次，不跟著每一句洗版
    continue when i.data -> 'do' ->> 't' in ('say', 'remind') and exists (select from public.warmth_mini_items where parent = i.id and kind = 'run' and state = 'ok' and made > now() - interval '5 minutes');
    -- 找出是哪個關鍵字、後面接著說什麼。全形變半形之後字數不同的話位置對不上，就用原本的樣子找
    w := null; flat := lower(normalize(m.body, nfkc)); if char_length(flat) <> char_length(m.body) then flat := lower(m.body); end if;
    select x.k into w from (select lower(normalize(btrim(y), nfkc)) as k from jsonb_array_elements_text(o -> 'words') y) x where strpos(flat, x.k) > 0 order by strpos(flat, x.k), char_length(x.k) desc limit 1;
    rest := case when w is null then '' else btrim(substr(m.body, strpos(flat, w) + char_length(w)), E' \n\t：:，,。.、；;') end;
    if public.warmth_link__flow_run(i, 'word:' || m.id, jsonb_build_object('v', vars || jsonb_build_object('名字', coalesce(public.warmth_link__flow_names(rid, array[m.sender_id]), '有人'), '這句話', left(m.body, 200), '後面的話', left(coalesce(nullif(rest, ''), m.body), 200)),
        'them', jsonb_build_array(m.sender_id), 'room', m.room_id)) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- 每分鐘叫一次。一條出錯不能害別條沒做；等鎖最多半秒，讓人的動作先過
create or replace function public.warmth_link__flow_tick(p_rooms uuid[] default null, p_most integer default 200) returns integer
language plpgsql volatile security definer set search_path = '' set lock_timeout = '500ms' as $$
declare x uuid; n integer := 0;
begin
  for x in select id from public.warmth_mini_items where app = 'flow' and kind = 'rule' and state = '' and not gone and due <= clock_timestamp() and (p_rooms is null or room_id = any (p_rooms)) order by room_id, due limit p_most loop
    begin n := n + public.warmth_link__flow_due(x);
    exception when lock_not_available or deadlock_detected then null;
      when others then
        begin update public.warmth_mini_items set due = clock_timestamp() + interval '1 hour', vault = '"flow"' where id = x; exception when others then null; end;   -- 壞掉的那一條晚點再試，不要每分鐘都撞
    end;
  end loop;
  for x in select distinct q.rule from public.warmth_link_flow_queue q join public.warmth_mini_items i on i.id = q.rule where p_rooms is null or i.room_id = any (p_rooms) limit p_most loop
    begin n := n + public.warmth_link__flow_heard(x);
    exception when lock_not_available or deadlock_detected then null;
      when others then delete from public.warmth_link_flow_queue where rule = x;
    end;
  end loop;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-flow', '* * * * *', 'select public.warmth_link__flow_tick()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

-- 排程沒有跑的時候：打開 App 的人順手補上自己聊天室裡遲了一分半以上的。有排程就什麼都不做
create or replace function public.warmth_link__flow_late(p_me uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare rooms uuid[];
begin
  rooms := array(select m.room_id from public.warmth_link_members m where m.user_id = p_me and exists (select from public.warmth_mini_items i where i.room_id = m.room_id and i.app = 'flow' and i.kind = 'rule' and i.state = '' and not i.gone
      and (i.due < now() - interval '90 seconds' or exists (select from public.warmth_link_flow_queue q where q.rule = i.id and q.at < now() - interval '90 seconds'))) limit 3);
  if cardinality(rooms) > 0 then perform public.warmth_link__flow_tick(rooms, 5); end if;
end $$;

/* ---------- 自動化：給 App 用 ---------- */
-- 打開自動化那一頁：到時間的先做掉
create or replace function public.warmth_link_flow_due(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me);
begin
  return jsonb_build_object('n', public.warmth_link__flow_tick(array[rid], 10));
end $$;

-- 試跑。p_go 為 false：只算給我看會說什麼、接下來幾次是什麼時候；true：真的做一次，做的事前面都寫「試跑」
create or replace function public.warmth_link_flow_try(p_room uuid, p_rule jsonb, p_id uuid default null, p_go boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); i public.warmth_mini_items; o jsonb := p_rule -> 'on'; d jsonb := p_rule -> 'do'; x public.warmth_mini_items;
  c jsonb; v jsonb; t timestamptz := clock_timestamp(); times jsonb := '[]'; ran jsonb; will jsonb; w text; first timestamptz;
begin
  if not public.warmth_link__lead(rid, me) then raise exception 'LINK_FORBIDDEN: 只有管理者可以試跑'; end if;
  perform public.warmth_link__hit(me, 'flow', 120, interval '10 minutes', '試得太快了，休息一下');
  perform public.warmth_link__flow_check(rid, o, d);
  if p_id is not null then select * into i from public.warmth_mini_items where id = p_id and room_id = rid and app = 'flow' and kind = 'rule' and not gone; end if;
  i.room_id := rid; i.author := me; i.editor := me; i.data := jsonb_build_object('on', o, 'do', d);
  if o ->> 't' in ('time', 'date') then
    for n in 1..3 loop t := public.warmth_link__flow_next(rid, i.data, t); exit when t is null; times := times || to_jsonb(t); end loop;
  end if;
  first := coalesce((times ->> 0)::timestamptz, clock_timestamp());
  v := public.warmth_link__flow_vars(o, first); c := jsonb_build_object('v', v, 'them', jsonb_build_array(me));
  -- 要別人做了什麼才會發生的，拿現在有的東西當例子
  if o ->> 't' = 'late' then
    select * into x from public.warmth_mini_items where room_id = rid and app = 'todo' and kind = 'task' and not gone and state <> 'done' order by due nulls last limit 1;
    c := jsonb_build_object('v', v || jsonb_build_object('待辦', coalesce(nullif(x.title, ''), '倒垃圾'), '名字', coalesce(public.warmth_link__flow_names(rid, array[x.duty]), '大家')), 'them', case when x.duty is null then '[]'::jsonb else jsonb_build_array(x.duty) end);
  elsif o ->> 't' = 'poll' then
    select * into x from public.warmth_mini_items where room_id = rid and app = 'poll' and kind = 'poll' and not gone order by made desc limit 1;
    if x.id is null then c := jsonb_set(c, '{v}', v || jsonb_build_object('投票', '週末去哪', '名字', '大家', '結果', '最多人選看展（3 票）')); else c := public.warmth_link__flow_poll(x); c := jsonb_set(c, '{v}', v || (c -> 'v')); end if;
  elsif o ->> 't' in ('join', 'word') then
    w := btrim(coalesce(o -> 'words' ->> 0, ''));
    c := jsonb_set(c, '{v}', v || jsonb_build_object('名字', public.warmth_link__flow_names(rid, array[me]), '這句話', w || '帶雨傘', '後面的話', '帶雨傘'));
  end if;
  if p_go then ran := public.warmth_link__flow_run(i, 'try:' || replace(gen_random_uuid()::text, '-', ''), c, true); end if;
  will := jsonb_strip_nulls(jsonb_build_object('t', d ->> 't', 'text', public.warmth_link__flow_fill(d ->> 'text', c -> 'v', 900),
    'who', case when d ->> 't' <> 'remind' then null when jsonb_typeof(d -> 'who') = 'array' then coalesce(public.warmth_link__flow_names(rid, array(select (y #>> '{}')::uuid from jsonb_array_elements(d -> 'who') y)), '已經不在的人')
      when d ->> 'who' = 'them' and jsonb_array_length(c -> 'them') > 0 then coalesce(c ->> 'who', public.warmth_link__flow_names(rid, array(select (y #>> '{}')::uuid from jsonb_array_elements(c -> 'them') y))) else '大家' end,
    'day', case when d ? 'days' then to_char((first at time zone public.warmth_link__flow_zone(o ->> 'tz'))::date + (d ->> 'days')::integer, 'YYYY-MM-DD') end));
  return jsonb_build_object('next', times, 'will', will, 'ran', ran);
end $$;

/* ---------- 學習：測驗 ---------- */
-- 簡答怎麼算一樣：全形半形、大小寫、空白、標點都不計較
create or replace function public.warmth_link__study_plain(p text) returns text
language sql immutable security definer set search_path = '' as $$
  select regexp_replace(lower(normalize(coalesce(p, ''), nfkc)), '[[:space:][:punct:]、。「」『』《》〈〉…—～・·]+', '', 'g')
$$;

create or replace function public.warmth_link__study_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.vault is not null then new.vault := null; return new; end if;   -- 下面幾支函式自己寫的
  if new.kind = 'quiz' then
    if tg_op = 'INSERT' and new.data ? 'qs' or tg_op = 'UPDATE' and (new.data -> 'qs') is distinct from (old.data -> 'qs') then raise exception 'LINK_BAD: 題目要從出題的畫面存'; end if;
  elsif tg_op = 'INSERT' or (new.title, new.body, new.state, new.data, new.parent) is distinct from (old.title, old.body, old.state, old.data, old.parent) then raise exception 'LINK_FORBIDDEN: 交出去的答案不能改'; end if;
  return new;
end $$;
create or replace trigger warmth_link_study_guard before insert or update of title, body, data, state, parent, vault on public.warmth_mini_items for each row when (new.app = 'study' and new.kind in ('quiz', 'sheet')) execute function public.warmth_link__study_guard();

-- 放一份答案卷，並讓其他人的那幾份重新算一次看不看得到
create or replace function public.warmth_link__study_sheet(p_room uuid, p_quiz uuid, p_id uuid, p_me uuid, p_data jsonb, p_rev bigint) returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, data, rev, ver, editor, vault) values (p_id, p_room, 'study', 'sheet', p_me, p_quiz, p_data, p_rev, 1, p_me, '"study"');
  update public.warmth_mini_items set rev = p_rev where parent = p_quiz and app = 'study' and kind = 'sheet';
$$;

-- 出題或改題。p_quiz：{ title, about, from, qs:[{ t:'one'|'tf'|'say', q, o:[選項], a: 第幾個／是非／[可以接受的答案], why }] }
create or replace function public.warmth_link_study_quiz(p_room uuid, p_id uuid, p_quiz jsonb, p_ver integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); x jsonb; qs jsonb := '[]'; key_ jsonb := '[]'; n integer := 0; t text; q text; o jsonb; a jsonb; r jsonb; i public.warmth_mini_items; v bigint;
begin
  if p_id is null or jsonb_typeof(p_quiz -> 'qs') is distinct from 'array' then raise exception 'LINK_BAD: 內容的格式不對'; end if;
  if jsonb_array_length(p_quiz -> 'qs') not between 1 and 40 then raise exception 'LINK_BAD: 至少一題，最多 40 題'; end if;
  if btrim(coalesce(p_quiz ->> 'title', '')) = '' then raise exception 'LINK_BAD: 給這份測驗一個名字'; end if;
  if exists (select from public.warmth_mini_items where parent = p_id and app = 'study' and kind = 'sheet' and not gone and author is distinct from me) then raise exception 'LINK_TOO_LATE: 已經有人交卷，題目不能再改；可以複製成新的一份'; end if;
  for x in select value from jsonb_array_elements(p_quiz -> 'qs') loop
    n := n + 1; t := x ->> 't'; q := btrim(coalesce(x ->> 'q', '')); o := null; a := x -> 'a';
    if q = '' then raise exception 'LINK_BAD: 第 % 題還沒寫題目', n; end if;
    if char_length(q) > 300 then raise exception 'LINK_TOO_BIG: 第 % 題太長了，最多 300 字', n; end if;
    if t = 'one' then
      if jsonb_typeof(x -> 'o') is distinct from 'array' then raise exception 'LINK_BAD: 第 % 題至少要兩個選項', n; end if;
      select coalesce(jsonb_agg(left(btrim(y #>> '{}'), 80) order by e), '[]'::jsonb) into o from jsonb_array_elements(x -> 'o') with ordinality z(y, e);
      if jsonb_array_length(o) not between 2 and 6 or o @> '""'::jsonb then raise exception 'LINK_BAD: 第 % 題的選項要寫滿，2 到 6 個', n; end if;
      if (select count(distinct y) from jsonb_array_elements(o) y) <> jsonb_array_length(o) then raise exception 'LINK_BAD: 第 % 題有兩個選項一樣', n; end if;
      if jsonb_typeof(a) is distinct from 'number' or public.warmth_link__int(x, 'a', 0, jsonb_array_length(o) - 1) is null then raise exception 'LINK_BAD: 第 % 題還沒選正確答案', n; end if;
    elsif t = 'tf' then
      if jsonb_typeof(a) is distinct from 'boolean' then raise exception 'LINK_BAD: 第 % 題還沒選對或錯', n; end if;
    elsif t = 'say' then
      if jsonb_typeof(a) is distinct from 'array' then raise exception 'LINK_BAD: 第 % 題還沒寫答案', n; end if;
      select coalesce(jsonb_agg(left(btrim(y #>> '{}'), 60) order by e), '[]'::jsonb) into a from jsonb_array_elements(a) with ordinality z(y, e) where public.warmth_link__study_plain(y #>> '{}') <> '';
      if jsonb_array_length(a) not between 1 and 8 then raise exception 'LINK_BAD: 第 % 題要寫一到八個可以接受的答案', n; end if;
    else raise exception 'LINK_BAD: 第 % 題的題型不對', n; end if;
    qs := qs || jsonb_strip_nulls(jsonb_build_object('t', t, 'q', q, 'o', o));
    key_ := key_ || jsonb_strip_nulls(jsonb_build_object('a', a, 'why', nullif(left(btrim(coalesce(x ->> 'why', '')), 300), '')));
  end loop;
  if octet_length(qs::text) > 60000 or octet_length(key_::text) > 60000 then raise exception 'LINK_TOO_BIG: 題目太長了，拆成兩份'; end if;
  perform public.warmth_link__safe(left(qs::text, 20000)); perform public.warmth_link__safe(left(key_::text, 20000));
  -- 誰能改、有沒有撞到別的版本，跟一般的小程式內容走同一套檢查
  r := public.warmth_link_mini_put(p_room, 'study', 'quiz', p_id, jsonb_build_object('title', p_quiz ->> 'title', 'body', left(coalesce(p_quiz ->> 'about', ''), 500), 'data', jsonb_build_object('from', nullif(left(p_quiz ->> 'from', 40), ''))), p_ver);
  if r ? 'conflict' or r ? 'again' then return r; end if;
  update public.warmth_mini_items set data = data || jsonb_build_object('qs', qs), vault = '"study"' where id = p_id returning * into i;
  update public.warmth_mini_items set data = jsonb_build_object('key', key_), rev = i.rev, ver = ver + 1, changed = clock_timestamp(), editor = me, vault = '"study"' where parent = p_id and app = 'study' and kind = 'sheet' and author = me and not gone;
  if not found then perform public.warmth_link__study_sheet(rid, p_id, gen_random_uuid(), me, jsonb_build_object('key', key_), i.rev); end if;
  return jsonb_build_object('item', public.warmth_link__mini_json(i, me));
end $$;

-- 交卷：伺服器對答案。交過就不能再交（刪掉自己那一份也不行，答案已經看過了）；出題的人退回才能重考
create or replace function public.warmth_link_study_hand(p_id uuid, p_sheet uuid, p_answers jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; rid uuid; k jsonb; qs jsonb; n integer; got jsonb := '[]'; good jsonb := '[]'; hit integer := 0; a jsonb; want jsonb; t text; ok boolean; v bigint;
begin
  select * into i from public.warmth_mini_items where id = p_id and app = 'study' and kind = 'quiz' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這份測驗已經不在了'; end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  if p_sheet is null or jsonb_typeof(p_answers) is distinct from 'array' then raise exception 'LINK_BAD: 內容的格式不對'; end if;
  if i.author = me then raise exception 'LINK_FORBIDDEN: 自己出的題不能自己考'; end if;
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);   -- 同一個聊天室的寫入排隊：同時按兩次也只會有一份
  if exists (select from public.warmth_mini_items where id = p_sheet and author = me and parent = p_id and not gone) then return jsonb_build_object('again', true); end if;
  if public.warmth_link__mini_closed(i) then raise exception 'LINK_TOO_LATE: 答案已經公布，不能再交了'; end if;
  if exists (select from public.warmth_mini_items where parent = p_id and kind = 'sheet' and author = me and (not gone or editor is not distinct from me)) then raise exception 'LINK_ALREADY: 這份你已經交過了'; end if;
  if (select count(*) from public.warmth_mini_items where room_id = rid and app = 'study' and kind = 'sheet' and not gone) >= (select most from public.warmth_mini_kinds where app = 'study' and kind = 'sheet') then raise exception 'LINK_LIMIT: 這裡已經放滿了，先刪掉舊的測驗'; end if;
  select data -> 'key' into k from public.warmth_mini_items where parent = p_id and kind = 'sheet' and author = i.author and not gone and data ? 'key';
  if k is null then raise exception 'LINK_GONE: 出題的人離開了，這份不能再交'; end if;
  qs := i.data -> 'qs'; n := jsonb_array_length(qs);
  if jsonb_array_length(p_answers) <> n then raise exception 'LINK_BAD: 題目剛剛改過，重新打開再作答'; end if;
  for x in 0..n - 1 loop
    t := qs -> x ->> 't'; a := p_answers -> x; want := k -> x -> 'a'; ok := false;
    if t = 'say' then
      a := case when jsonb_typeof(a) = 'string' then to_jsonb(left(btrim(a #>> '{}'), 60)) else 'null'::jsonb end;
      ok := public.warmth_link__study_plain(a #>> '{}') <> '' and exists (select from jsonb_array_elements_text(want) y where public.warmth_link__study_plain(y) = public.warmth_link__study_plain(a #>> '{}'));
    elsif t = 'tf' then a := case when jsonb_typeof(a) = 'boolean' then a else 'null'::jsonb end; ok := a = want;
    else a := case when jsonb_typeof(a) = 'number' then a else 'null'::jsonb end; ok := a = want; end if;
    got := got || jsonb_build_array(a); good := good || jsonb_build_array(ok); if ok then hit := hit + 1; end if;
  end loop;
  perform public.warmth_link__safe(got::text);
  perform public.warmth_link__study_sheet(rid, p_id, p_sheet, me, jsonb_build_object('a', got, 'ok', good, 'n', hit, 'of', n), v);
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('n', hit, 'of', n);
end $$;

-- 簡答改判：意思對了但字不一樣，出題的人說了算。p_n 空白＝整份退回去重考
create or replace function public.warmth_link_study_judge(p_sheet uuid, p_n integer default null, p_ok boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s public.warmth_mini_items; i public.warmth_mini_items; rid uuid; v bigint; good jsonb;
begin
  select * into s from public.warmth_mini_items where id = p_sheet and app = 'study' and kind = 'sheet' and not gone;
  select * into i from public.warmth_mini_items where id = s.parent and not gone;
  if s.id is null or i.id is null then raise exception 'LINK_GONE: 這份答案已經不在了'; end if;
  rid := public.warmth_link__mini_room(s.room_id, me, true);
  if i.author is distinct from me or s.author = me then raise exception 'LINK_FORBIDDEN: 只有出題的人可以改判'; end if;
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  if p_n is null then
    update public.warmth_mini_items set gone = true, rev = v, changed = clock_timestamp(), editor = me where id = s.id;
    update public.warmth_mini_items set rev = v where parent = i.id and app = 'study' and kind = 'sheet';   -- 他又看不到別人的答案了
  else
    select * into s from public.warmth_mini_items where id = p_sheet for update;
    if p_ok is null or p_n < 0 or p_n >= coalesce(jsonb_array_length(s.data -> 'ok'), 0) then raise exception 'LINK_BAD: 找不到這一題'; end if;
    good := jsonb_set(s.data -> 'ok', array[p_n::text], to_jsonb(p_ok));
    update public.warmth_mini_items set data = data || jsonb_build_object('ok', good, 'n', (select count(*) from jsonb_array_elements(good) y where y = 'true'::jsonb)), rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me, vault = '"study"' where id = s.id;
  end if;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 學習：一次放很多張單字卡 ---------- */
-- p_words：[{ id, t 正面, b 背面, ex 例句 }]，一次最多 300 張。重送同一批不會變成兩份
create or replace function public.warmth_link_study_words(p_deck uuid, p_words jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); k public.warmth_mini_items; rid uuid; v bigint; n integer; base double precision; have integer; most_ integer;
begin
  select * into k from public.warmth_mini_items where id = p_deck and app = 'study' and kind = 'deck' and not gone;
  if k.id is null then raise exception 'LINK_GONE: 這疊單字卡已經不在了'; end if;
  rid := public.warmth_link__mini_room(k.room_id, me, true);
  if jsonb_typeof(p_words) is distinct from 'array' then raise exception 'LINK_BAD: 內容的格式不對'; end if;
  if jsonb_array_length(p_words) not between 1 and 300 then raise exception 'LINK_BAD: 一次最多放 300 張'; end if;
  if octet_length(p_words::text) > 400000 then raise exception 'LINK_TOO_BIG: 一次放太多字了，分幾次放'; end if;
  perform public.warmth_link__safe(left(p_words::text, 100000));
  perform public.warmth_link__hit(me, 'words', 40, interval '1 hour', '放得很勤，等一下再繼續');
  v := public.warmth_link__mini_rev(rid);
  select count(*), coalesce(max(pos), 0) into have, base from public.warmth_mini_items where room_id = rid and app = 'study' and kind = 'word' and not gone;
  select most into most_ from public.warmth_mini_kinds where app = 'study' and kind = 'word';
  if have + jsonb_array_length(p_words) > most_ then raise exception 'LINK_LIMIT: 這個聊天室的單字卡最多 % 張，先整理一下', most_; end if;
  begin
    insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, title, body, data, pos, rev, ver, editor)
      select x.id, rid, 'study', 'word', me, p_deck, x.t, x.b, jsonb_strip_nulls(jsonb_build_object('ex', nullif(x.ex, ''))), base + 1024 * x.o, v, 1, me
        from (select (y ->> 'id')::uuid as id, public.warmth_link__line(y ->> 't', 120) as t, left(btrim(coalesce(y ->> 'b', '')), 1000) as b, public.warmth_link__line(y ->> 'ex', 300) as ex, o from jsonb_array_elements(p_words) with ordinality z(y, o)) x
       where x.t <> '' on conflict (id) do nothing;
  exception when invalid_text_representation or not_null_violation then raise exception 'LINK_BAD: 內容的格式不對'; end;
  get diagnostics n = row_count;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('n', n);
end $$;

/* ---------- 學習：番茄鐘的鈴 ---------- */
-- data：t0 開始的時刻、f 專注幾分、r 休息幾分、l 每四輪的長休息、n 幾輪、p 暫停在哪一刻、s 這一場的編號。
-- 每個人的畫面用同一套算法（os/mini/study/clock.mjs 的 bells），所以不用有人負責「換到下一段」
create or replace function public.warmth_link__study_bells(d jsonb) returns table (k integer, ring timestamptz, what text, round_ integer, mins integer)
language plpgsql stable security definer set search_path = '' as $$
declare t timestamptz; f integer := public.warmth_link__int(d, 'f', 1, 180); r integer := public.warmth_link__int(d, 'r', 1, 60); l integer := public.warmth_link__int(d, 'l', 1, 90); n integer := public.warmth_link__int(d, 'n', 1, 8);
begin
  if f is null or r is null or l is null or n is null or coalesce(d ->> 't0', '') !~ '^\d{4}-\d{2}-\d{2}T' or d ? 'p' then return; end if;
  t := (d ->> 't0')::timestamptz;
  for x in 1..n loop
    t := t + make_interval(mins => f); k := x * 2 - 1; ring := t; round_ := x; what := case when x = n then 'end' else 'rest' end; mins := case when x % 4 = 0 then l else r end; return next;
    exit when x = n;
    t := t + make_interval(mins => mins); k := x * 2; ring := t; what := 'work'; round_ := x + 1; mins := f; return next;
  end loop;
exception when others then return;
end $$;

-- 先把這一場還沒響的都取消，再照現在的時間排：開始、暫停、延長、坐下、離開都走這一條
create or replace function public.warmth_link__study_plan(p_item uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare i public.warmth_mini_items; ids uuid[]; b record;
begin
  select * into i from public.warmth_mini_items where id = p_item and app = 'study' and kind = 'room';
  if i.id is null or to_regclass('public.warmth_push_queue') is null then return; end if;
  execute $q$update public.warmth_push_queue set cancelled_at = now() where sent_at is null and cancelled_at is null
      and id = any (array(select 'link:study:' || $1 || ':' || k || ':' || m.user_id from public.warmth_link_members m cross join generate_series(1, 16) k where m.room_id = $2))$q$ using i.id, i.room_id;
  if i.gone then return; end if;
  -- 坐在這一場的人；自己關掉提醒的（q）不吵
  ids := array(select h.pid from public.warmth_mini_marks h join public.warmth_link_members m on m.room_id = i.room_id and m.user_id = h.pid where h.item = i.id and h.kind = 'here' and h.value ->> 's' = i.data ->> 's' and not h.value ? 'q');
  if cardinality(ids) = 0 then return; end if;
  for b in select * from public.warmth_link__study_bells(i.data) x where x.ring > now() loop
    perform public.warmth_link__push(ids, 'remind', case b.what when 'work' then '第 ' || b.round_ || ' 輪開始' when 'rest' then '第 ' || b.round_ || ' 輪讀完了' else '這幾輪都讀完了' end,
      case b.what when 'work' then '一起讀 ' || b.mins || ' 分鐘' when 'rest' then '休息 ' || b.mins || ' 分鐘，起來動一動' else '分鐘數記在自習室裡' end,
      '/link/mini/' || i.room_id || '/study/' || i.id, 'study:' || i.id || ':' || b.k, b.ring - now());
  end loop;
exception when undefined_table or undefined_column then null;   -- 推播沒裝好，讀書照樣可以讀
end $$;
create or replace function public.warmth_link__study_ring() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'warmth_mini_items' then
    if tg_op = 'UPDATE' and (new.data, new.gone) is not distinct from (old.data, old.gone) then return null; end if;
    perform public.warmth_link__study_plan(new.id);
  elsif tg_op = 'DELETE' then perform public.warmth_link__study_plan(old.item);
  elsif tg_op = 'INSERT' or (new.value ->> 's', new.value ? 'q') is distinct from (old.value ->> 's', old.value ? 'q') then perform public.warmth_link__study_plan(new.item); end if;
  return null;
end $$;
create or replace trigger warmth_link_study_ring after insert or update of data, gone on public.warmth_mini_items for each row when (new.app = 'study' and new.kind = 'room') execute function public.warmth_link__study_ring();
create or replace trigger warmth_link_study_sit after insert or update of value on public.warmth_mini_marks for each row when (new.kind = 'here') execute function public.warmth_link__study_ring();
create or replace trigger warmth_link_study_rise after delete on public.warmth_mini_marks for each row when (old.kind = 'here') execute function public.warmth_link__study_ring();

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  execute 'alter table public.warmth_link_flow_queue enable row level security';
  execute 'revoke all on public.warmth_link_flow_queue from public, anon, authenticated, service_role';
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__flow_zone', 'warmth_link__flow_names', 'warmth_link__flow_fill', 'warmth_link__flow_check', 'warmth_link__flow_next', 'warmth_link__flow_guard', 'warmth_link__flow_moved', 'warmth_link__flow_join', 'warmth_link__flow_hear',
    'warmth_link__flow_ban', 'warmth_link__flow_put', 'warmth_link__flow_card', 'warmth_link__flow_act', 'warmth_link__flow_log', 'warmth_link__flow_stop', 'warmth_link__flow_run', 'warmth_link__flow_vars', 'warmth_link__flow_tally', 'warmth_link__flow_poll',
    'warmth_link__flow_due', 'warmth_link__flow_heard', 'warmth_link__flow_tick', 'warmth_link__flow_late', 'warmth_link_flow_due', 'warmth_link_flow_try',
    'warmth_link__study_plain', 'warmth_link__study_guard', 'warmth_link__study_sheet', 'warmth_link_study_quiz', 'warmth_link_study_hand', 'warmth_link_study_judge', 'warmth_link_study_words', 'warmth_link__study_bells', 'warmth_link__study_plan', 'warmth_link__study_ring']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

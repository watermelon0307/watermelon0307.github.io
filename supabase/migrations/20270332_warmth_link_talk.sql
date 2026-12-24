-- 作品討論室、交換片單、年度榜單：小程式規則表（20270315）寫不出來的那幾條。
-- 1. 討論室：發言照「看到第幾話」打開。規則表的 close 讓同步只送「第幾話、誰寫的」，內容不會送到還沒看到那裡的裝置；
--    要讀用 warmth_link_talk_open，由伺服器拿自己標的進度比對。誰按了什麼回應也一樣。
-- 2. 交換片單：兩個人的靠規則表的 both（你交了才看得到我的）。群組由伺服器抽籤，每個人只問得到自己要送給誰；
--    全部的人都交了、或期限到了，一起拆開；拆開之後不能再改。
-- 3. 年度榜單：選票放進 vault，開票之前「投了誰」不離開資料庫。截止之後不能再投、不能重開；票數在那一刻算好存起來。
--    要不要公開每個人的選票先說好：有人投了之後，不能從不公開改成公開。
-- 4. 通知：等你交、拆開了、開票了、有人回你。只說有事，不帶內容。
-- 需要 20270312_warmth_link_base、20270315_warmth_link_mini。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 內部 ---------- */
-- 這件事可以通知誰：還在聊天室裡、沒有靜音、沒有互相封鎖；私聊要還是好友。p_from＝做這件事的人（自己不用通知）
create or replace function public.warmth_link__fan_ids(p_room uuid, p_from uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.user_id), '{}') from public.warmth_link_members x join public.warmth_link_rooms r on r.id = x.room_id
   where x.room_id = p_room and x.user_id is distinct from p_from and not x.muted
     and (r.kind <> 'direct' or public.warmth_link__is_friend(r.a_id, r.b_id))
     and (p_from is null or not public.warmth_link__is_blocked(x.user_id, p_from))
     and not exists (select from public.warmth_link_friends f where f.user_id = x.user_id and f.friend_id = p_from and f.hidden)
$$;

-- jsonb 裡的一串編號（不是陣列、不是編號的都略過）
create or replace function public.warmth_link__fan_who(p jsonb) returns uuid[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(x.v::uuid order by x.n), '{}') from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality x(v, n)
   where x.v ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' and x.n <= 100
$$;

-- 時間欄位 → 規則表看得懂的截止時間（__mini_closed 讀 data.until）
create or replace function public.warmth_link__fan_until(d jsonb, p_due timestamptz) returns jsonb
language sql immutable set search_path = '' as $$
  select case when p_due is null then d - 'until' else (d - 'until') || jsonb_build_object('until', to_char(p_due at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) end
$$;

/* ---------- 作品討論室 ---------- */
-- 這則發言我現在能不能讀：自己寫的，或我標的進度到了。回覆至少跟著它回的那一則
create or replace function public.warmth_link__talk_may(i public.warmth_mini_items, p_me uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare up public.warmth_mini_items; topic uuid := i.parent; unit double precision := i.pos; pass integer;
begin
  if not exists (select from public.warmth_link_members where room_id = i.room_id and user_id = p_me)
    or exists (select from public.warmth_link_blocks where user_id = p_me and blocked_id = i.author) then return false; end if;
  if i.author = p_me then return true; end if;
  select * into up from public.warmth_mini_items where id = i.parent;
  if up.kind in ('post', 'note') then topic := up.parent; unit := greatest(unit, up.pos); end if;   -- note＝讀書會的筆記（books）：pos 是第幾頁，標記 page 的 see 是我讀到哪
  select public.warmth_link__int(value, case i.app when 'books' then 'see' else 'u' end, 0, 99999) into pass from public.warmth_mini_marks where item = topic and kind = case i.app when 'books' then 'page' else 'pass' end and pid = p_me;
  return unit <= coalesce(pass, 0);
end $$;

-- 打開這幾則發言的內容。還不能讀的不會出現在結果裡，也不說為什麼
create or replace function public.warmth_link_talk_open(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object('now', now(), 'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'rev', i.rev, 'body', i.body, 'data', i.data,
      'marks', (select coalesce(jsonb_agg(jsonb_build_object('p', m.pid, 'k', m.kind, 'v', m.value, 'at', m.at) order by m.at), '[]'::jsonb) from public.warmth_mini_marks m where m.item = i.id and m.kind = 'like'))), '[]'::jsonb)
    from public.warmth_mini_items i where i.id = any (p_ids[1:120]) and (i.app, i.kind) in (('talk', 'post'), ('books', 'note')) and not i.gone and public.warmth_link__talk_may(i, me)));
end $$;

-- 在一則發言旁邊留一個記號；p_value 是 null 就拿掉。規則表的 mini_mark 對封著的東西一律拒絕，所以另外寫一支
create or replace function public.warmth_link_talk_like(p_id uuid, p_value text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; rid uuid; v bigint;
begin
  select * into i from public.warmth_mini_items where id = p_id and (app, kind) in (('talk', 'post'), ('books', 'note')) and not gone;
  if i.id is null or not public.warmth_link__talk_may(i, me) then raise exception 'LINK_NOT_FOUND: 這一則現在打不開'; end if;
  if p_value !~ '^[a-z]{2,10}$' then raise exception 'LINK_BAD: 沒有這個記號'; end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  if p_value is null then delete from public.warmth_mini_marks where item = i.id and pid = me and kind = 'like';
  else insert into public.warmth_mini_marks(item, pid, kind, value) values (i.id, me, 'like', to_jsonb(p_value)) on conflict (item, kind, pid) do update set value = excluded.value, at = clock_timestamp(); end if;
  update public.warmth_mini_items set rev = v where id = i.id;
  perform public.warmth_link__mini_wake(rid, me);
  return public.warmth_link_talk_open(array[i.id]);
end $$;

/* ---------- 交換片單 ---------- */
-- 抽籤是排成一個圈，每個人送給下一個；有人離開聊天室就跳過他，圈不會斷
create or replace function public.warmth_link__swap_next(r public.warmth_mini_items, p_me uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  with o as (select id, n from unnest(public.warmth_link__fan_who(r.vault -> 'ring')) with ordinality x(id, n)), m as (select n from o where id = p_me)
  select o.id from o cross join m join public.warmth_link_members h on h.room_id = r.room_id and h.user_id = o.id where o.id <> p_me order by o.n <= m.n, o.n limit 1
$$;

-- 還沒交的人（還在聊天室裡的才算）
create or replace function public.warmth_link__swap_wait(r public.warmth_mini_items) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.user_id), '{}') from public.warmth_link_members m join public.warmth_link_rooms k on k.id = m.room_id
   where m.room_id = r.room_id and (k.kind = 'direct' or m.user_id = any (public.warmth_link__fan_who(r.data -> 'who')))
     and not exists (select from public.warmth_mini_items p where p.parent = r.id and p.kind = 'pick' and p.author = m.user_id and not p.gone)
$$;

-- 抽籤（mode=all 就只是把名單定下來）。p_back＝還沒有人交的時候，退回去重新報名
create or replace function public.warmth_link_swap_draw(p_id uuid, p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_mini_items; rid uuid; v bigint; ids uuid[]; ring uuid[];
begin
  select * into r from public.warmth_mini_items where id = p_id and app = 'swap' and kind = 'round' and not gone;
  if r.id is null or not exists (select from public.warmth_link_members where room_id = r.room_id and user_id = me) then raise exception 'LINK_NOT_FOUND: 找不到這一輪交換'; end if;
  rid := public.warmth_link__mini_room(r.room_id, me, true);
  if r.data ->> 'mode' = 'pair' then raise exception 'LINK_BAD: 兩個人不用抽籤，各自寫就好'; end if;
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  select * into r from public.warmth_mini_items where id = p_id and not gone for update;
  if r.id is null then raise exception 'LINK_GONE: 這一輪已經不在了'; end if;
  if not public.warmth_link__mini_may(r, 'lead', rid, me) then raise exception 'LINK_FORBIDDEN: 發起的人或管理者才能開始'; end if;
  if r.state = 'done' or exists (select from public.warmth_mini_items p where p.parent = r.id and p.kind = 'pick' and not p.gone) then raise exception 'LINK_TOO_LATE: 已經有人交了，名單不能再動'; end if;
  if p_back then
    if r.state = '' then return jsonb_build_object('item', public.warmth_link__mini_json(r, me)); end if;
    update public.warmth_mini_items set state = '', data = data - 'who', vault = null, rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me where id = r.id returning * into r;
  else
    if r.state = 'drawn' then return jsonb_build_object('item', public.warmth_link__mini_json(r, me), 'to', public.warmth_link__swap_next(r, me)); end if;   -- 兩個人同時按、手機重送：第一次的結果算數
    if r.due <= now() then raise exception 'LINK_BAD: 期限已經過了，先改日期再開始'; end if;
    select coalesce(array_agg(g.pid order by g.at, g.pid), '{}') into ids from public.warmth_mini_marks g join public.warmth_link_members m on m.room_id = r.room_id and m.user_id = g.pid where g.item = r.id and g.kind = 'join';
    if cardinality(ids) < (case when r.data ->> 'mode' = 'all' then 2 else 3 end) then
      raise exception 'LINK_BAD: %', case when r.data ->> 'mode' = 'all' then '至少兩個人才能開始' else '至少三個人才抽得起來' end;
    end if;
    -- gen_random_uuid 是作業系統給的亂數，猜不到。互相封鎖的兩個人盡量不排在一起；真的排不開就照抽，不說出來
    for n in 1..60 loop
      select array_agg(x order by gen_random_uuid()) into ring from unnest(ids) x;
      exit when not exists (select from unnest(ring) with ordinality a(id, k) join unnest(ring) with ordinality b(id, k) on b.k = a.k % cardinality(ring) + 1 where public.warmth_link__is_blocked(a.id, b.id));
    end loop;
    update public.warmth_mini_items set state = 'drawn', data = data || jsonb_build_object('who', to_jsonb(ids)), vault = case when data ->> 'mode' = 'all' then '{}'::jsonb else jsonb_build_object('ring', to_jsonb(ring)) end,
      rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me where id = r.id returning * into r;
  end if;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('item', public.warmth_link__mini_json(r, me), 'to', public.warmth_link__swap_next(r, me));
end $$;

-- 我抽到誰。只回答問的人自己的
create or replace function public.warmth_link_swap_to(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_mini_items;
begin
  select * into r from public.warmth_mini_items where id = p_id and app = 'swap' and kind = 'round' and not gone;
  if r.id is null or not exists (select from public.warmth_link_members where room_id = r.room_id and user_id = me) then raise exception 'LINK_NOT_FOUND: 找不到這一輪交換'; end if;
  return jsonb_build_object('to', public.warmth_link__swap_next(r, me));
end $$;

/* ---------- 年度榜單 ---------- */
-- 第一名給最多分，往下一名少一分。同分先比第一名的次數，再比有幾張票寫到；還是一樣就並列
create or replace function public.warmth_link__rank_count(y public.warmth_mini_items) returns jsonb
language sql stable security definer set search_path = '' as $$
  with b as (
    select b.slot, b.id, t.v, t.o from public.warmth_mini_items b cross join lateral (
        select c.id v, row_number() over (order by x.n) o from unnest(public.warmth_link__fan_who(b.vault -> 'top')) with ordinality x(id, n)
          join public.warmth_mini_items c on c.id = x.id and c.kind = 'nominee' and c.parent::text = b.slot and not c.gone) t
      where b.parent = y.id and b.kind = 'ballot' and not b.gone),
    s as (select slot, v, sum(coalesce(public.warmth_link__int(y.data, 'n', 3, 5), 3) + 1 - o)::integer p, count(*) filter (where o = 1)::integer f, count(*)::integer c from b group by slot, v),
    r as (select s.*, rank() over (partition by slot order by p desc, f desc, c desc)::integer k from s)
  select coalesce(jsonb_object_agg(q.slot, q.j), '{}'::jsonb) from (
    select r.slot, jsonb_build_object('n', (select count(distinct b.id) from b where b.slot = r.slot),
        'list', jsonb_agg(jsonb_build_object('id', r.v, 't', i.title, 'p', r.p, 'f', r.f, 'c', r.c, 'r', r.k) order by r.k, i.title, r.v)) j
      from r join public.warmth_mini_items i on i.id = r.v group by r.slot) q
$$;

-- 這一年的選票：我投了什麼；開票之後的結果；說好要公開的話，每個人投了什麼。過了截止時間，第一個來看的人順手把票算好
create or replace function public.warmth_link_ranking(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); y public.warmth_mini_items; v bigint;
begin
  select * into y from public.warmth_mini_items where id = p_id and app = 'ranking' and kind = 'year' and not gone;
  if y.id is null or not exists (select from public.warmth_link_members where room_id = y.room_id and user_id = me) then raise exception 'LINK_NOT_FOUND: 找不到這份榜單'; end if;
  if y.state <> 'done' and public.warmth_link__mini_closed(y) then perform public.warmth_link__rank_close(y.id); select * into y from public.warmth_mini_items where id = p_id; end if;
  return jsonb_build_object('now', now(), 'done', y.state = 'done',
    'mine', (select coalesce(jsonb_object_agg(b.slot, b.vault -> 'top'), '{}'::jsonb) from public.warmth_mini_items b where b.parent = y.id and b.kind = 'ballot' and b.author = me and b.slot <> '' and not b.gone),
    'tally', case when y.state = 'done' then y.vault -> 'tally' end,
    'ballots', case when y.state = 'done' and y.data ->> 'open' = 'true' then (select coalesce(jsonb_agg(jsonb_build_object('a', b.slot, 'p', b.author, 'top', b.vault -> 'top') order by b.made), '[]'::jsonb)
      from public.warmth_mini_items b where b.parent = y.id and b.kind = 'ballot' and b.slot <> '' and not b.gone and b.author is not null
        and not exists (select from public.warmth_link_blocks k where k.user_id = me and k.blocked_id = b.author)) end);
end $$;

-- 時間到了，開票。沒有人投就先不開，讓發起的人改期限
create or replace function public.warmth_link__rank_close(p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare y public.warmth_mini_items; v bigint;
begin
  select * into y from public.warmth_mini_items where id = p_id;
  if not exists (select from public.warmth_mini_items where parent = p_id and kind = 'ballot' and not gone) then return false; end if;
  v := public.warmth_link__mini_rev(y.room_id);
  select * into y from public.warmth_mini_items where id = p_id for update;
  if y.gone or y.state = 'done' or not public.warmth_link__mini_closed(y) then return false; end if;
  update public.warmth_mini_items set state = 'done', rev = v, ver = ver + 1, changed = clock_timestamp(), editor = null where id = p_id;
  update public.warmth_mini_items set rev = v where parent = p_id and kind = 'ballot' and not gone;
  perform public.warmth_link__mini_wake(y.room_id, '00000000-0000-0000-0000-000000000000');
  return true;
end $$;

/* ---------- 寫進去之前 ---------- */
create or replace function public.warmth_link__fan_in() returns trigger
language plpgsql security definer set search_path = '' as $$
declare up public.warmth_mini_items; y public.warmth_mini_items; born boolean := tg_op = 'INSERT'; pair boolean; had boolean; t text; ids uuid[]; x jsonb;
begin
  if not born then
    -- 復原一張選票或一份清單，但後來又寫了新的：留新的
    if old.gone and not new.gone and new.kind in ('pick', 'ballot') and exists (select from public.warmth_mini_items o where o.parent = new.parent and o.kind = new.kind and o.author = new.author and o.slot = new.slot and o.id <> new.id and not o.gone) then
      raise exception 'LINK_ALREADY: 你後來又寫了一份，這份舊的不能復原';
    end if;
    -- 刪除、復原、註銷帳號（作者變空白）、伺服器自己改的（抽籤放進 vault、存好之後那支觸發器）都不是有人在改內容
    if pg_trigger_depth() > 1 or new.gone is distinct from old.gone or new.author is distinct from old.author or new.vault is distinct from old.vault
      or (new.parent, new.slot, new.title, new.body, new.data, new.state, new.pos, new.due) is not distinct from (old.parent, old.slot, old.title, old.body, old.data, old.state, old.pos, old.due) then return new; end if;
    if new.parent is distinct from old.parent then raise exception 'LINK_BAD: 這個不能搬到別的地方'; end if;
  end if;
  perform public.warmth_link__safe(left(new.data::text, 20000));

  if new.kind = 'topic' then
    -- 上層「結束了」會讓底下的發言全部公開，所以討論沒有這種狀態
    new.data := new.data - 'until';
    if new.state in ('done', 'closed') then new.state := 'over'; end if;

  elsif new.kind = 'post' then
    select * into up from public.warmth_mini_items where id = new.parent;
    if up.id is null or (up.kind = 'post' and not exists (select from public.warmth_mini_items where id = up.parent and kind = 'topic')) then raise exception 'LINK_BAD: 要寫在一個討論裡'; end if;
    -- 標題、狀態、slot 不會被封起來，不能放內容；第幾話放在 pos。回覆至少跟著它回的那一則
    new.title := ''; new.state := ''; new.slot := new.id::text;
    new.pos := least(greatest(trunc(new.pos), case when up.kind = 'post' then up.pos else 0 end), 9999);
    if new.data ? 'v' then
      if up.kind <> 'post' or up.data ->> 'th' is distinct from 'true' or new.data ->> 'v' not in ('yes', 'half', 'no') then raise exception 'LINK_BAD: 只有猜測可以對答案'; end if;
      if born and exists (select from public.warmth_mini_items where parent = up.id and author = new.author and data ? 'v' and not gone) then raise exception 'LINK_ALREADY: 你對過答案了，改原本那一則就好'; end if;
    elsif btrim(new.body, E' \t\r\n　') = '' and btrim(coalesce(new.data ->> 'line', ''), ' 　') = '' and coalesce(jsonb_array_length(case when jsonb_typeof(new.data -> 'img') = 'array' then new.data -> 'img' end), 0) = 0 then raise exception 'LINK_BAD: 先寫一句再送出';   -- line＝抄下來的一句台詞
    end if;

  elsif new.app = 'swap' then
    pair := exists (select from public.warmth_link_rooms where id = new.room_id and kind = 'direct');
    if new.kind = 'round' then
      t := case when pair then 'pair' when not born and old.state <> '' then old.data ->> 'mode' when new.data ->> 'mode' = 'all' then 'all' else 'draw' end;
      new.data := (new.data - 'who') || jsonb_build_object('mode', t, 'n', coalesce(public.warmth_link__int(new.data, 'n', 1, 10), 5));
      if not born and old.data ? 'who' then new.data := new.data || jsonb_build_object('who', old.data -> 'who'); end if;   -- 名單只有抽籤那一支能動
      new.data := public.warmth_link__fan_until(new.data, case when not pair then new.due end);   -- 兩個人的不會時間到就自己打開：沒交的人看不到對方的
      if born or pair then new.state := '';
      elsif new.state is distinct from old.state and not (old.state = 'drawn' and new.state = 'done') then raise exception 'LINK_BAD: 這一輪現在不能這樣改';
      elsif old.state <> '' then
        if public.warmth_link__mini_closed(old) and not public.warmth_link__mini_closed(new) then raise exception 'LINK_TOO_LATE: 已經拆開了，不能再封回去'; end if;
        if public.warmth_link__mini_closed(new) and not public.warmth_link__mini_closed(old) then
          if not exists (select from public.warmth_mini_items where parent = new.id and kind = 'pick' and not gone) then raise exception 'LINK_BAD: 還沒有人交，拆開也是空的'; end if;
          if new.editor = any (public.warmth_link__swap_wait(new)) then raise exception 'LINK_FORBIDDEN: 先交出自己的，才能提早拆開'; end if;
        end if;
      end if;
    else
      select * into up from public.warmth_mini_items where id = new.parent and kind = 'round';
      if up.id is null then raise exception 'LINK_BAD: 要放在一輪交換裡'; end if;
      if jsonb_typeof(new.data -> 'items') is distinct from 'array' or jsonb_array_length(new.data -> 'items') not between 1 and 10
        or exists (select from jsonb_array_elements(new.data -> 'items') e where jsonb_typeof(e) <> 'object' or btrim(coalesce(e ->> 't', ''), ' 　') = '' or char_length(e ->> 't') > 120) then raise exception 'LINK_BAD: 清單要有一到十樣，每一樣都要有名字'; end if;
      if born then
        if not pair and up.state = '' then raise exception 'LINK_TOO_LATE: 還沒開始，等發起的人把名單定下來'; end if;
        if not pair and not (new.author = any (public.warmth_link__fan_who(up.data -> 'who'))) then raise exception 'LINK_FORBIDDEN: 這一輪你沒有報名'; end if;
        if exists (select from public.warmth_mini_items where parent = up.id and kind = 'pick' and author = new.author and id <> new.id and not gone) then raise exception 'LINK_ALREADY: 這一輪你已經交了'; end if;
        new.slot := case when pair then '' else new.author::text end;   -- 群組：slot 各不相同，自己交了也看不到別人的，要等一起拆開
      elsif (case when pair then exists (select from public.warmth_mini_items where parent = up.id and kind = 'pick' and author <> new.author and not gone) else public.warmth_link__mini_closed(up) end) then
        raise exception 'LINK_TOO_LATE: 已經拆開了，不能再改';
      end if;
      new.state := '';
      t := case up.data ->> 'mode' when 'all' then 'all' when 'draw' then public.warmth_link__swap_next(up, new.author)::text else (select user_id::text from public.warmth_link_members where room_id = new.room_id and user_id <> new.author limit 1) end;
      new.data := (new.data - 'to') || jsonb_strip_nulls(jsonb_build_object('to', t));   -- 給誰由伺服器寫，不能自己挑
    end if;

  elsif new.kind = 'year' then
    new.data := public.warmth_link__fan_until(new.data, new.due) || jsonb_build_object('n', coalesce(public.warmth_link__int(new.data, 'n', 3, 5), 3));
    if born then new.state := '';
    else
      if new.state not in ('', 'done') then new.state := old.state; end if;
      had := exists (select from public.warmth_mini_items where parent = new.id and kind = 'ballot' and not gone);
      if had and public.warmth_link__mini_closed(old) and (not public.warmth_link__mini_closed(new) or (new.data -> 'n', new.data -> 'open') is distinct from (old.data -> 'n', old.data -> 'open')) then raise exception 'LINK_TOO_LATE: 已經截止了，不能再改'; end if;
      if had and new.data -> 'n' is distinct from old.data -> 'n' then raise exception 'LINK_TOO_LATE: 有人投過了，不能再改要排幾名'; end if;
      if had and new.data ->> 'open' = 'true' and old.data ->> 'open' is distinct from 'true' then raise exception 'LINK_FORBIDDEN: 有人在「不公開」的時候投了，不能改成公開'; end if;
      if new.state = 'done' and old.state <> 'done' then new.vault := jsonb_build_object('tally', public.warmth_link__rank_count(new)); end if;
    end if;

  elsif new.app = 'ranking' then
    select * into up from public.warmth_mini_items where id = new.parent;
    if new.kind = 'nominee' then select * into y from public.warmth_mini_items where id = up.parent; else y := up; end if;
    if y.id is null or y.kind <> 'year' or (new.kind = 'nominee' and up.kind <> 'award') then raise exception 'LINK_BAD: 要放在一份榜單裡'; end if;
    if public.warmth_link__mini_closed(y) then raise exception 'LINK_TOO_LATE: 已經截止了'; end if;
    new.state := '';
    if new.kind <> 'ballot' then
      if new.title = '' then raise exception 'LINK_BAD: 先寫名字'; end if;
      if exists (select from public.warmth_mini_items where parent = new.parent and kind = new.kind and id <> new.id and not gone and lower(title) = lower(new.title)) then raise exception 'LINK_ALREADY: 這個已經有了'; end if;
    else
      x := coalesce(new.data -> 'top', case when not born then old.vault -> 'top' end, '[]'::jsonb);
      if new.slot <> '' then
        if not exists (select from public.warmth_mini_items where parent = y.id and kind = 'award' and id::text = new.slot and not gone) then raise exception 'LINK_GONE: 這個獎項已經拿掉了'; end if;
        ids := public.warmth_link__fan_who(x);
        if jsonb_typeof(x) <> 'array' or cardinality(ids) <> jsonb_array_length(x) or cardinality(ids) not between 1 and (y.data ->> 'n')::integer or (select count(distinct v) from unnest(ids) v) <> cardinality(ids)
          or (select count(*) from public.warmth_mini_items where id = any (ids) and kind = 'nominee' and parent::text = new.slot and not gone) <> cardinality(ids) then raise exception 'LINK_BAD: 提名剛剛有變動，看一下再投'; end if;
      end if;
      new.vault := jsonb_build_object('top', x); new.data := new.data - 'top'; new.title := ''; new.body := '';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists warmth_mini_fan_in on public.warmth_mini_items;
create trigger warmth_mini_fan_in before insert or update on public.warmth_mini_items for each row
  when (new.app in ('talk', 'swap', 'ranking')) execute function public.warmth_link__fan_in();

/* ---------- 存好之後：一起拆開、通知 ---------- */
create or replace function public.warmth_link__fan_out() returns trigger
language plpgsql security definer set search_path = '' as $$
declare up public.warmth_mini_items; root public.warmth_mini_items; ids uuid[]; born boolean := tg_op = 'INSERT'; me_ text := public.warmth_link__name(new.editor); url text := '/link/mini/' || new.room_id || '/' || new.app || '/';
begin
  if new.kind = 'round' and born then
    insert into public.warmth_mini_marks(item, pid, kind) select new.id, new.author, 'join' where new.data ->> 'mode' <> 'pair' on conflict do nothing;   -- 發起的人自己先算一份
  elsif new.kind = 'round' and new.state is distinct from old.state and not new.gone then
    ids := array(select unnest(public.warmth_link__fan_ids(new.room_id, new.editor)) intersect select unnest(public.warmth_link__fan_who(new.data -> 'who')));
    if new.state = 'drawn' then perform public.warmth_link__push(ids, 'mini', left(coalesce(nullif(new.title, ''), '交換片單'), 60), case new.data ->> 'mode' when 'all' then '名單定了，可以開始寫你的清單' else '抽好了，看看你要寫給誰' end, url || new.id, 'swap:' || new.id);
    elsif new.state = 'done' then perform public.warmth_link__push(ids, 'mini', left(coalesce(nullif(new.title, ''), '交換片單'), 60), '清單都拆開了，看看你收到什麼', url || new.id, 'swap:' || new.id); end if;

  elsif new.kind = 'pick' and not new.gone and (born or old.gone) then
    select * into up from public.warmth_mini_items where id = new.parent;
    if up.data ->> 'mode' = 'pair' then
      perform public.warmth_link__push(public.warmth_link__fan_ids(new.room_id, new.author), 'mini', me_, case when cardinality(public.warmth_link__swap_wait(up)) = 0 then '也交了，可以拆開了' else '寫好一份清單了，等你的' end, url || up.id, 'swap:' || up.id);
    elsif up.state = 'drawn' and cardinality(public.warmth_link__swap_wait(up)) = 0 then
      update public.warmth_mini_items set state = 'done', rev = new.rev, ver = ver + 1, changed = clock_timestamp(), editor = new.author where id = up.id;
      update public.warmth_mini_items set rev = new.rev where parent = up.id and kind = 'pick' and not gone;
    end if;

  elsif new.kind = 'year' and not born and new.state = 'done' and old.state <> 'done' then
    perform public.warmth_link__push(public.warmth_link__fan_ids(new.room_id, new.editor), 'mini', left(new.title, 60), '開票了，結果在信封裡', url || new.id, 'ranking:' || new.id);

  elsif new.kind = 'post' and born then
    -- 只通知看到那裡的人。還沒看到的人，連「有人在聊第 9 話」都不說
    select * into up from public.warmth_mini_items where id = new.parent;
    if up.kind = 'post' then root := up; select * into up from public.warmth_mini_items where id = root.parent; end if;
    select coalesce(array_agg(g.pid), '{}') into ids from public.warmth_mini_marks g where g.item = up.id and g.kind = 'pass' and public.warmth_link__int(g.value, 'u', 0, 9999) >= new.pos
      and g.pid = any (public.warmth_link__fan_ids(new.room_id, new.author)) and (root.id is null or g.pid = root.author);
    perform public.warmth_link__push(ids, 'mini', left(up.title, 60), me_ || case when root.id is not null then '回了你的留言' when new.data ->> 'th' = 'true' then '寫了一個猜測' else '留了一則' end, url || new.id,
      case when root.id is null then 'talk:' || up.id else 'talk-re:' || root.id end, interval '20 seconds');
  end if;
  return null;
end $$;
drop trigger if exists warmth_mini_fan_out on public.warmth_mini_items;
create trigger warmth_mini_fan_out after insert or update on public.warmth_mini_items for each row
  when (new.app in ('talk', 'swap', 'ranking')) execute function public.warmth_link__fan_out();

/* ---------- 每五分鐘：截止了就開票；剩一天還沒交、還沒投的，輕輕提醒一次 ---------- */
create or replace function public.warmth_link__fan_tick() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare i public.warmth_mini_items; ids uuid[]; n integer := 0;
begin
  for i in select * from public.warmth_mini_items where app = 'ranking' and kind = 'year' and not gone and state = '' and due <= now() and due > now() - interval '30 days' order by due limit 200 loop
    if public.warmth_link__rank_close(i.id) then n := n + 1; end if;
  end loop;
  for i in select * from public.warmth_mini_items where not gone and due > now() and due <= now() + interval '1 day' and ((app = 'ranking' and kind = 'year' and state = '') or (app = 'swap' and kind = 'round')) order by due limit 500 loop
    if i.app = 'swap' then
      continue when i.state = 'done' or (i.data ->> 'mode' <> 'pair' and i.state = '');
      ids := public.warmth_link__swap_wait(i);
    else
      ids := array(select m.user_id from public.warmth_link_members m where m.room_id = i.room_id and not exists (select from public.warmth_mini_items b where b.parent = i.id and b.kind = 'ballot' and b.author = m.user_id and not b.gone));
    end if;
    ids := array(select unnest(ids) intersect select unnest(public.warmth_link__fan_ids(i.room_id, null)));
    -- told＝伺服器自己記的「提醒過了」，規則表裡沒有這種標記，不會送到任何人的裝置
    with t as (insert into public.warmth_mini_marks(item, pid, kind) select i.id, x, 'told' from unnest(ids) x on conflict do nothing returning pid) select coalesce(array_agg(pid), '{}') into ids from t;
    perform public.warmth_link__push(ids, 'mini', left(coalesce(nullif(i.title, ''), '交換片單'), 60), case when i.app = 'swap' then '還剩不到一天，你的清單還沒交' else '還剩不到一天，你還沒投票' end, '/link/mini/' || i.room_id || '/' || i.app || '/' || i.id,
      case when i.app = 'swap' then 'swap:' else 'ranking:' end || i.id, interval '0 seconds');
    n := n + cardinality(ids);
  end loop;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-mini-fan', '3-59/5 * * * *', 'select public.warmth_link__fan_tick()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__fan_ids', 'warmth_link__fan_who', 'warmth_link__fan_until', 'warmth_link__talk_may', 'warmth_link__swap_next', 'warmth_link__swap_wait', 'warmth_link__rank_count', 'warmth_link__rank_close',
    'warmth_link__fan_in', 'warmth_link__fan_out', 'warmth_link__fan_tick', 'warmth_link_talk_open', 'warmth_link_talk_like', 'warmth_link_swap_draw', 'warmth_link_swap_to', 'warmth_link_ranking']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

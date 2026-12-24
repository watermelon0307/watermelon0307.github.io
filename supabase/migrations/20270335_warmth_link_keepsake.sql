-- 共同記憶、交換日記、時間膠囊：小程式規則表（20270315）寫不出來的那幾條。
-- 1. 時間膠囊可以只寫給一個人，或寫給以後的自己：內容放進 vault，到了日子也只有收信的人和寫的人拿得到。
-- 2. 交換日記：輪流寫的順序由伺服器排；同一天各寫的本子不能中途改成看得到對方的寫法。
-- 3. 共同記憶：記下當時有誰，要這些人都點頭才算數；不在場的人不能改。
-- 4. 通知：輪到誰寫、等誰點頭、膠囊打開了。只說有事，不帶內容；同一件事只通知一次。
-- 需要 20270312_warmth_link_base、20270315_warmth_link_mini。可以重複執行。
begin;
set local lock_timeout = '5s';

create index if not exists warmth_mini_items_opens on public.warmth_mini_items (opens) where opens is not null and not gone;
create index if not exists warmth_mini_items_entry on public.warmth_mini_items (made) where app = 'diary' and kind = 'entry' and not gone;

/* ---------- 內部 ---------- */
-- 這件事可以通知誰：還在聊天室裡、沒有靜音、沒有互相封鎖；私聊要還是好友。p_from＝做這件事的人（自己不用通知）
create or replace function public.warmth_link__keep_ids(p_room uuid, p_from uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.user_id), '{}') from public.warmth_link_members x join public.warmth_link_rooms r on r.id = x.room_id
   where x.room_id = p_room and x.user_id is distinct from p_from and not x.muted
     and (r.kind <> 'direct' or public.warmth_link__is_friend(r.a_id, r.b_id))
     and (p_from is null or not public.warmth_link__is_blocked(x.user_id, p_from))
     and not exists (select from public.warmth_link_friends f where f.user_id = x.user_id and f.friend_id = p_from and f.hidden)
$$;

-- jsonb 裡的一串人（不是陣列就當作沒有）
create or replace function public.warmth_link__keep_who(p jsonb) returns uuid[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(x.v::uuid order by x.n), '{}') from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality x(v, n)
   where x.v ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' and x.n <= 50
$$;

-- 一份名單：只留下現在在聊天室裡、或本來就在名單上的人。空的就用原本的名單，再沒有就是現在的每一個人（開的人排第一個）
create or replace function public.warmth_link__keep_set(p_new jsonb, p_old jsonb, p_room uuid, p_author uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  with a as (select array(select x.id from unnest(public.warmth_link__keep_who(p_new)) with ordinality x(id, n)
      where x.id = any (public.warmth_link__keep_who(p_old)) or exists (select from public.warmth_link_members m where m.room_id = p_room and m.user_id = x.id) group by x.id order by min(x.n)) v)
  select case when cardinality(a.v) > 0 then a.v when cardinality(public.warmth_link__keep_who(p_old)) > 0 then public.warmth_link__keep_who(p_old)
    else array(select m.user_id from public.warmth_link_members m where m.room_id = p_room order by m.user_id <> p_author, m.joined_at, m.user_id) end from a
$$;

-- 型別不對的欄位拿掉：一個人亂送的資料，不能讓另一個人的畫面打不開。照片、貼紙、批註裡面壞掉的那幾筆也一樣
create or replace function public.warmth_link__keep_tidy(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(e.k, case when e.k in ('photos', 'stick', 'notes') then
        (select coalesce(jsonb_agg(x.v order by x.n), '[]') from jsonb_array_elements(e.v) with ordinality x(v, n)
          where jsonb_typeof(x.v -> case e.k when 'photos' then 'id' when 'stick' then 'k' else 'text' end) = 'string')
      when e.k = 'voice' and jsonb_typeof(e.v -> 'wave') is distinct from 'array' then e.v - 'wave' else e.v end), '{}')
    from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e(k, v)
   where case when e.k in ('photos', 'stick', 'notes') then jsonb_typeof(e.v) = 'array'
     when e.k in ('cover', 'paper', 'mode', 'sky', 'face', 'rough', 'place', 'mood', 'to') then jsonb_typeof(e.v) = 'string'
     when e.k in ('edited', 'at') then jsonb_typeof(e.v) = 'number'
     when e.k = 'voice' then jsonb_typeof(e.v -> 'id') = 'string'
     when e.k = 'two' then jsonb_typeof(e.v -> 'body') = 'string'
     when e.k = 'date' then (e.v #>> '{}') ~ '^(19|20|21)\d{2}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$'
     when e.k = 'day' then (e.v #>> '{}') ~ '^(19|20|21)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
     else true end
$$;

-- 輪流寫的日記現在在誰手上：從上一個寫的人往下數，第一個還在聊天室裡的人；一個都不在就是開本子的人
create or replace function public.warmth_link__diary_turn(b public.warmth_mini_items) returns uuid
language sql stable security definer set search_path = '' as $$
  with o as (select id, n from unnest(public.warmth_link__keep_who(b.data -> 'order')) with ordinality x(id, n)),
    l as (select coalesce((select o.n from o where o.id = (select e.author from public.warmth_mini_items e where e.parent = b.id and e.kind = 'entry' and not e.gone order by e.pos desc limit 1)), 0) n)
  select coalesce((select o.id from o cross join l join public.warmth_link_members m on m.room_id = b.room_id and m.user_id = o.id order by o.n <= l.n, o.n limit 1), b.author)
$$;

/* ---------- 寫進去之前 ---------- */
create or replace function public.warmth_link__keep_in() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b public.warmth_mini_items; ids uuid[]; whom text; turn uuid; last_ timestamptz; blank boolean := btrim(new.body, E' \t\r\n　') = '';
begin
  -- 寫好的一頁和旁邊的字留在原來的位置：換頁碼、換本子，輪流的順序就亂了
  if tg_op = 'UPDATE' and new.kind in ('entry', 'note') then new.parent := old.parent; new.slot := old.slot; new.pos := old.pos; end if;
  -- 按讚、刪除、復原、註銷帳號（作者變空白）都不是在改內容
  if tg_op = 'UPDATE' and (new.gone is distinct from old.gone or new.author is distinct from old.author
    or (new.title, new.body, new.data, new.state) is not distinct from (old.title, old.body, old.data, old.state)) then return new; end if;
  new.data := public.warmth_link__keep_tidy(new.data);

  if new.app = 'memory' then
    perform public.warmth_link__safe(left(new.data::text, 20000));
    if tg_op = 'INSERT' then
      -- 沒有指定就是現在聊天室裡的每一個人。一定要記下來：之後才加入的人，不會讓舊的回憶變回「還沒點頭」
      ids := public.warmth_link__keep_set(new.data -> 'who', null, new.room_id, new.author);
      if not (new.author = any (ids)) then ids := new.author || ids; end if;
    else
      if jsonb_typeof(old.data -> 'who') = 'array' and not (new.editor = any (public.warmth_link__keep_who(old.data -> 'who'))) and not public.warmth_link__lead(new.room_id, new.editor) then
        raise exception 'LINK_FORBIDDEN: 這是當時在場的人的回憶，你不能改';
      end if;
      ids := public.warmth_link__keep_set(new.data -> 'who', old.data -> 'who', new.room_id, new.author);
    end if;
    new.data := new.data || jsonb_build_object('who', to_jsonb(ids));

  elsif new.kind = 'book' then
    if tg_op = 'INSERT' then
      if new.data ->> 'mode' is distinct from 'swap' then new.data := new.data || '{"mode":"turn"}'; end if;
      new.data := new.data || jsonb_build_object('order', to_jsonb(public.warmth_link__keep_set(new.data -> 'order', null, new.room_id, new.author)));
    else
      if new.data ->> 'mode' is distinct from old.data ->> 'mode' then raise exception 'LINK_BAD: 寫法在開本子的時候就定了，想換就再開一本'; end if;
      new.data := new.data || jsonb_build_object('order', to_jsonb(public.warmth_link__keep_set(new.data -> 'order', old.data -> 'order', new.room_id, new.author)));
    end if;
    -- 上層「結束了」會讓同一天各寫的內容全部公開，所以日記本不能有這種狀態；寫完了用 full
    new.data := new.data - 'until';
    if new.state in ('done', 'closed') then new.state := 'full'; end if;

  elsif new.kind = 'entry' then
    select * into b from public.warmth_mini_items where id = new.parent and kind = 'book';
    if b.id is null then raise exception 'LINK_BAD: 要寫在一本日記裡'; end if;
    -- 世界上最早過到今天的地方比 UTC 快 14 小時
    if greatest(new.data ->> 'day', case when b.data ->> 'mode' = 'swap' and new.slot ~ '^\d{4}-' then new.slot end) > to_char(now() at time zone 'UTC' + interval '14 hours', 'YYYY-MM-DD') and (tg_op = 'INSERT' or new.data ->> 'day' is distinct from old.data ->> 'day') then
      raise exception 'LINK_BAD: 還沒到那一天'; end if;
    perform public.warmth_link__safe(left(new.data::text, 20000));
    -- 空白的一頁不算寫了：不然誰都可以交白卷去看對方的
    if blank and coalesce(jsonb_array_length(case when jsonb_typeof(new.data -> 'photos') = 'array' then new.data -> 'photos' end), 0) = 0
      and not (b.data ->> 'mode' = 'turn' and coalesce(new.data ->> 'skip', '') = 'true') then raise exception 'LINK_BAD: 至少寫一句再收起來'; end if;
    if tg_op = 'INSERT' then
      if b.state = 'full' then raise exception 'LINK_TOO_LATE: 這一本已經寫完了，再開一本吧'; end if;
      ids := public.warmth_link__keep_who(b.data -> 'order');
      if cardinality(ids) > 0 and not (new.author = any (ids)) then raise exception 'LINK_FORBIDDEN: 這一本是別人在寫的，你可以再開一本'; end if;
      if b.data ->> 'mode' = 'swap' then
        if new.slot !~ '^(19|20|21)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then raise exception 'LINK_BAD: 日期不對，重新選一次'; end if;
      else
        -- 頁碼由伺服器排。不是自己的那一輪不能寫，除非本子在別人那裡擱了三天
        turn := public.warmth_link__diary_turn(b);
        select coalesce(max(e.made), b.made) into last_ from public.warmth_mini_items e where e.parent = b.id and e.kind = 'entry' and not e.gone;
        if new.author <> turn and last_ > now() - interval '3 days' then raise exception 'LINK_TOO_LATE: 本子現在在%那裡，等這一頁寫好', public.warmth_link__name(turn); end if;
        new.pos := (select coalesce(max(e.pos), 0) + 1 from public.warmth_mini_items e where e.parent = b.id and e.kind = 'entry');
        new.slot := new.pos::integer::text;
      end if;
    end if;

  elsif new.kind = 'note' and tg_op = 'INSERT' then
    -- 同一天各寫的本子：批註寫在自己那一頁裡，跟著同一條規則封著。另外存一筆的話，還沒寫的人會先看到
    if exists (select from public.warmth_mini_items e join public.warmth_mini_items k on k.id = e.parent where e.id = new.parent and k.data ->> 'mode' = 'swap') then
      raise exception 'LINK_BAD: 這一本的批註要寫在自己那一頁';
    end if;

  elsif new.kind = 'capsule' and tg_op = 'INSERT' then
    new.state := '';
    whom := coalesce(nullif(new.data ->> 'to', ''), 'us');
    if whom = new.author::text then whom := 'me'; end if;
    if whom not in ('us', 'me') and not exists (select from public.warmth_link_members where room_id = new.room_id and user_id::text = whom) then raise exception 'LINK_BAD: 收信的人不在這個聊天裡'; end if;
    if octet_length((new.data -> 'wax')::text) > 300 then raise exception 'LINK_TOO_BIG: 封蠟的設定太長了'; end if;
    -- 封起來之後不能再改，所以照片和錄音少一個都不行。檔案是寫信的人的，記下來才不會被清掉
    select coalesce(array_agg(distinct x.v::uuid), '{}') into ids from (
      select p ->> 'id' v from jsonb_array_elements(case when jsonb_typeof(new.data -> 'photos') = 'array' then new.data -> 'photos' else '[]'::jsonb end) p union all select new.data -> 'voice' ->> 'id') x
      where x.v ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
    if blank and cardinality(ids) = 0 then raise exception 'LINK_BAD: 信還是空白的'; end if;
    if cardinality(public.warmth_link__media_use(new.author, 'capsule:' || new.id, ids)) < cardinality(ids) then raise exception 'LINK_BAD: 有照片或錄音還沒傳好，再封一次'; end if;
    if whom = 'us' then new.data := new.data - 'to';
    else
      new.vault := jsonb_build_object('body', new.body, 'data', new.data, 'marks', '[]'::jsonb);
      new.body := '';
      new.data := jsonb_strip_nulls(jsonb_build_object('to', whom, 'wax', new.data -> 'wax'));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists warmth_mini_keep_in on public.warmth_mini_items;
create trigger warmth_mini_keep_in before insert or update on public.warmth_mini_items for each row
  when (new.app in ('memory', 'diary', 'capsule')) execute function public.warmth_link__keep_in();

/* ---------- 存好之後：通知 ---------- */
create or replace function public.warmth_link__keep_news() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b public.warmth_mini_items; ids uuid[]; wrote uuid[]; me_ text := public.warmth_link__name(new.editor); url text;
begin
  if tg_op = 'UPDATE' and (new.gone is distinct from old.gone or new.author is distinct from old.author) then return null; end if;
  if new.app = 'memory' and (tg_op = 'INSERT' or (new.title, new.body, new.data) is distinct from (old.title, old.body, old.data)) then
    ids := array(select unnest(public.warmth_link__keep_ids(new.room_id, new.editor)) intersect select unnest(public.warmth_link__keep_who(new.data -> 'who')));
    perform public.warmth_link__push(ids, 'mini', me_, case when tg_op = 'INSERT' then '寫下一個回憶，等你點頭' else '記得的不太一樣，等你看看' end,
      '/link/mini/' || new.room_id || '/memory/' || new.id, 'memory:' || new.room_id);
  elsif new.kind = 'entry' and tg_op = 'INSERT' then
    select * into b from public.warmth_mini_items where id = new.parent;
    ids := public.warmth_link__keep_ids(new.room_id, new.author);
    url := '/link/mini/' || new.room_id || '/diary/' || new.id;
    perform public.warmth_link__push_off(new.author, 'diary:' || b.id);   -- 自己寫好了，還沒送出的「輪到你」就不用送了
    if b.data ->> 'mode' = 'swap' then
      wrote := array(select e.author from public.warmth_mini_items e where e.parent = b.id and e.kind = 'entry' and e.slot = new.slot and not e.gone);
      if cardinality(public.warmth_link__keep_who(b.data -> 'order')) > 0 then ids := array(select unnest(ids) intersect select unnest(public.warmth_link__keep_who(b.data -> 'order'))); end if;
      perform public.warmth_link__push(array(select unnest(ids) intersect select unnest(wrote)), 'mini', me_, '也寫好了，可以打開來看', url, 'diary:' || b.id);
      if new.slot >= to_char(now() at time zone 'Asia/Taipei' - interval '1 day', 'YYYY-MM-DD') then
        perform public.warmth_link__push(array(select unnest(ids) except select unnest(wrote)), 'mini', me_, '寫好一頁日記了，等你的', url, 'diary:' || b.id);
      end if;
    else
      perform public.warmth_link__push(array(select unnest(ids) intersect select public.warmth_link__diary_turn(b)), 'mini', me_,
        case when new.data ->> 'skip' = 'true' then '這次先跳過，日記輪到你' else '寫好了，日記輪到你' end, url, 'diary:' || b.id);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists warmth_mini_keep_news on public.warmth_mini_items;
create trigger warmth_mini_keep_news after insert or update on public.warmth_mini_items for each row
  when (new.app in ('memory', 'diary') and not new.gone) execute function public.warmth_link__keep_news();

-- 最後一個人點頭：告訴其他人這件事收好了
create or replace function public.warmth_link__keep_agree() returns trigger
language plpgsql security definer set search_path = '' as $$
declare i public.warmth_mini_items; need uuid[];
begin
  select * into i from public.warmth_mini_items where id = new.item and app = 'memory' and not gone;
  if i.id is null then return null; end if;
  need := array(select unnest(public.warmth_link__keep_who(i.data -> 'who')) intersect select user_id from public.warmth_link_members where room_id = i.room_id);
  if cardinality(need) < 2 or not (new.pid = any (need)) or exists (select from unnest(need) x where not exists (select from public.warmth_mini_marks m where m.item = i.id and m.kind = 'agree' and m.pid = x)) then return null; end if;
  perform public.warmth_link__push(array(select unnest(public.warmth_link__keep_ids(i.room_id, new.pid)) intersect select unnest(need)), 'mini', public.warmth_link__name(new.pid),
    case when cardinality(need) = 2 then '也記得，這件事收好了' else '點頭了，大家都記得，收好了' end, '/link/mini/' || i.room_id || '/memory/' || i.id, 'memory:' || i.room_id);
  return null;
end $$;
drop trigger if exists warmth_mini_keep_agree on public.warmth_mini_marks;
create trigger warmth_mini_keep_agree after insert on public.warmth_mini_marks for each row when (new.kind = 'agree') execute function public.warmth_link__keep_agree();

/* ---------- 只給一個人的膠囊 ---------- */
-- 一般的標記大家都看得到，私人的信要走 warmth_link_capsule。told＝伺服器自己記的「通知過了」
create or replace function public.warmth_link__keep_hush() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.warmth_mini_items where id = new.item and app = 'capsule' and vault is not null) then raise exception 'LINK_FORBIDDEN: 這封信不是寫給大家的'; end if;
  return new;
end $$;
drop trigger if exists warmth_mini_keep_hush on public.warmth_mini_marks;
create trigger warmth_mini_keep_hush before insert or update on public.warmth_mini_marks for each row when (new.kind in ('like', 'seen', 'say')) execute function public.warmth_link__keep_hush();

-- 打開一封只給我的（或我寫的）信。p_act＝{seen:true}、{like:'heart'}、{say:'一句話'}；值是 null 就拿掉
create or replace function public.warmth_link_capsule(p_id uuid, p_act jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; k text; v jsonb; list jsonb; rid uuid;
begin
  select * into i from public.warmth_mini_items where id = p_id and app = 'capsule' and not gone;
  if i.id is null or i.vault is null or not coalesce(i.author = me or i.data ->> 'to' = me::text, false)
    or not exists (select from public.warmth_link_members where room_id = i.room_id and user_id = me)
    or exists (select from public.warmth_link_blocks where user_id = me and blocked_id = i.author) then raise exception 'LINK_NOT_FOUND: 找不到這封信'; end if;
  if i.opens > now() then raise exception 'LINK_FORBIDDEN: 還沒到打開的日子'; end if;
  if p_act is not null then
    if jsonb_typeof(p_act) <> 'object' then raise exception 'LINK_BAD: 內容的格式不對'; end if;
    rid := public.warmth_link__mini_room(i.room_id, me, true);
    perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
    perform public.warmth_link__mini_rev(rid);
    select * into i from public.warmth_mini_items where id = p_id and not gone for update;
    if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
    list := i.vault -> 'marks';
    for k, v in select * from jsonb_each(p_act) loop
      if k not in ('seen', 'like', 'say') then raise exception 'LINK_BAD: 這裡不能這樣標記'; end if;
      if octet_length(v::text) > (case k when 'say' then 900 else 40 end) then raise exception 'LINK_TOO_BIG: 內容太長了'; end if;
      perform public.warmth_link__safe(v::text);
      list := (select coalesce(jsonb_agg(x order by n), '[]'::jsonb) from jsonb_array_elements(list) with ordinality t(x, n) where not (x ->> 'p' = me::text and x ->> 'k' = k));
      if v not in ('null'::jsonb, 'false'::jsonb) then list := list || jsonb_build_array(jsonb_build_object('p', me, 'k', k, 'v', v, 'at', clock_timestamp())); end if;
    end loop;
    update public.warmth_mini_items set vault = jsonb_set(vault, '{marks}', list), rev = (select rev from public.warmth_mini_rooms where room_id = rid) where id = i.id returning * into i;
    perform public.warmth_link__mini_wake(rid, me);
  end if;
  return jsonb_build_object('now', now(), 'item', public.warmth_link__mini_json(i, me) || jsonb_build_object('body', i.vault -> 'body', 'data', i.vault -> 'data', 'marks', i.vault -> 'marks'));
end $$;

-- 信真的消失之後（刪掉滿 30 天、註銷、聊天室沒了），照片和錄音才放手
create or replace function public.warmth_link__keep_free() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.warmth_link_media_uses where ref = 'capsule:' || old.id;
  return null;
end $$;
drop trigger if exists warmth_mini_keep_free on public.warmth_mini_items;
create trigger warmth_mini_keep_free after delete on public.warmth_mini_items for each row when (old.app = 'capsule') execute function public.warmth_link__keep_free();

/* ---------- 每五分鐘：到日子的膠囊、擱了兩天的日記 ---------- */
create or replace function public.warmth_link__keep_tick() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare i public.warmth_mini_items; b public.warmth_mini_items; ids uuid[]; whom text; turn uuid; n integer := 0; who text; url text;
begin
  for i in select x.* from public.warmth_mini_items x where x.app = 'capsule' and x.kind = 'capsule' and not x.gone and x.opens between now() - interval '2 days' and now()
      and not exists (select from public.warmth_mini_marks m where m.item = x.id and m.kind = 'told') order by x.opens limit 500 loop
    whom := coalesce(i.data ->> 'to', 'us'); who := public.warmth_link__name(i.author); url := '/link/mini/' || i.room_id || '/capsule/' || i.id;
    insert into public.warmth_mini_marks(item, pid, kind) select i.id, m.user_id, 'told' from public.warmth_link_members m where m.room_id = i.room_id on conflict do nothing;
    ids := public.warmth_link__keep_ids(i.room_id, i.author);
    if whom = 'us' then perform public.warmth_link__push(ids, 'mini', '時間膠囊到日子了', who || '寫給大家的信，現在可以打開了', url, 'capsule:' || i.id, interval '0 seconds');
    elsif whom <> 'me' then perform public.warmth_link__push(array(select unnest(ids) intersect select whom::uuid), 'mini', '時間膠囊到日子了', who || '寫給你的信，現在可以打開了', url, 'capsule:' || i.id, interval '0 seconds'); end if;
    if exists (select from public.warmth_link_members where room_id = i.room_id and user_id = i.author and not muted) then
      perform public.warmth_link__push(array[i.author], 'mini', '時間膠囊到日子了', case whom when 'me' then '你寫給自己的信，現在可以打開了' else '你封起來的那封信，現在可以打開了' end, url, 'capsule:' || i.id, interval '0 seconds');
    end if;
    n := n + 1;
  end loop;
  -- 本子在同一個人手上兩天了，白天輕輕提醒一次；開本子的人可以關掉
  if extract(hour from now() at time zone 'Asia/Taipei') between 10 and 21 then
    for i in select e.* from public.warmth_mini_items e where e.app = 'diary' and e.kind = 'entry' and not e.gone and e.made between now() - interval '6 days' and now() - interval '2 days'
        and not exists (select from public.warmth_mini_items l where l.parent = e.parent and l.kind = 'entry' and not l.gone and l.pos > e.pos)
        and not exists (select from public.warmth_mini_marks m where m.item = e.id and m.kind = 'told') limit 500 loop
      select * into b from public.warmth_mini_items where id = i.parent and not gone and data ->> 'mode' = 'turn' and state <> 'full' and data -> 'nudge' is distinct from 'false'::jsonb;
      continue when b.id is null;
      turn := public.warmth_link__diary_turn(b);
      insert into public.warmth_mini_marks(item, pid, kind) values (i.id, turn, 'told') on conflict do nothing;
      ids := array(select unnest(public.warmth_link__keep_ids(b.room_id, i.author)) intersect select turn);
      perform public.warmth_link__push(ids, 'mini', '日記還在你這裡', '有空的時候寫幾句，再交給下一個人', '/link/mini/' || b.room_id || '/diary/' || b.id, 'diary:' || b.id, interval '0 seconds');
      n := n + cardinality(ids);
    end loop;
  end if;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-mini-keep', '*/5 * * * *', 'select public.warmth_link__keep_tick()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__keep_ids', 'warmth_link__keep_who', 'warmth_link__keep_set', 'warmth_link__keep_tidy', 'warmth_link__diary_turn', 'warmth_link__keep_in', 'warmth_link__keep_news', 'warmth_link__keep_agree',
    'warmth_link__keep_hush', 'warmth_link__keep_free', 'warmth_link__keep_tick', 'warmth_link_capsule']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

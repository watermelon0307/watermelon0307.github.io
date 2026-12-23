-- ANGEL CLUB：共同坑單、作品討論室、年度榜單、交換片單、問答區的伺服器規則。
-- 資料都在 20270407 的 warmth_mini_items，這裡只補這五個小程式才需要的事，一定要成立的有：
--   共同坑單  每個人分享的那幾部是自己的標記（mine），收回就刪掉；沒有人分享的作品整筆清空。解除好友、離開聊天之後也收得回來
--   防劇透    內容有 data.at（看到第幾集才適合看）的，進度（標記 pass）還沒到的人，伺服器不送出內容，只說「有一則、在第幾集」
--             要先看的人自己按（warmth_link_club_peek），只對他打開那一則
--   年度榜單  誰投給誰永遠不送出；總票數要到揭曉之後才拿得到（warmth_link_club_result）；揭曉之後不能再改票、不能再延期
--   交換片單  說好的人都交了才一起打開；打開之後不能改、不能刪掉重交
--   復原      跟新寫一筆照一樣的規矩（一人一票、一部作品一間討論室…）；管理者刪掉的，寫的人不能自己放回來
--   註銷      群組裡別人已經用到的留著、拿掉名字和他寫的字，其他的清空（warmth_link__club_leave）
-- 需要 20270404、20270407、20270420。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 規則表 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('library', 'work',   'any', 'lead',   'lead',   'no',    '{"mine":{"size":300}}', false, false, 5000, 10, 1000),
  ('library', 'pitch',  'any', 'author', 'lead',   'no',    '{"take":{"who":"other","size":900},"like":{}}', false, false, 2000, 2000, 3000),
  ('library', 'plan',   'any', 'any',    'lead',   'no',    '{"pass":{"size":100}}', false, false, 300, 500, 4000),
  ('library', 'say',    'any', 'author', 'lead',   'no',    '{"like":{}}', false, false, 10000, 300, 300),
  ('library', 'scene',  'any', 'author', 'lead',   'no',    '{"up":{}}', false, false, 6000, 300, 300),
  ('talk',    'topic',  'any', 'lead',   'lead',   'no',    '{"star":{},"pass":{"size":100}}', false, false, 1000, 1000, 4000),
  ('talk',    'ep',     'any', 'any',    'lead',   'no',    '{}', false, false, 6000, 80, 200),
  ('talk',    'post',   'any', 'author', 'lead',   'no',    '{"like":{}}', false, false, 20000, 2000, 1000),
  ('swap',    'round',  'any', 'lead',   'lead',   'no',    '{"like":{}}', false, false, 400, 1000, 4000),
  ('swap',    'pick',   'any', 'author', 'author', 'both',  '{"like":{}}', false, false, 3000, 1000, 8000),
  ('swap',    'note',   'any', 'author', 'author', 'no',    '{"like":{}}', false, false, 12000, 1000, 300),
  ('ranking', 'year',   'any', 'lead',   'lead',   'no',    '{"like":{}}', false, false, 60, 1000, 8000),
  ('ranking', 'pick',   'any', 'author', 'lead',   'no',    '{}', false, false, 6000, 200, 1000),
  ('ranking', 'ballot', 'any', 'author', 'author', 'close', '{}', false, false, 20000, 10, 200)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;
create index if not exists warmth_mini_items_clubkey on public.warmth_mini_items (room_id, app, kind, (data ->> 'key')) where app in ('library', 'talk') and not gone and data ? 'key';

/* ---------- 小工具 ---------- */
create or replace function public.warmth_link__club_num(p jsonb, p_key text, p_max integer) returns integer
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p -> p_key) = 'number' and (p ->> p_key)::numeric between 0 and p_max then trunc((p ->> p_key)::numeric)::integer end
$$;
-- 編號陣列；裡面有一個不是編號就當作沒有
create or replace function public.warmth_link__club_ids(p jsonb) returns uuid[]
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) = 'array' and not exists (select from jsonb_array_elements(p) x where jsonb_typeof(x) <> 'string' or x #>> '{}' !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
    then array(select (x #>> '{}')::uuid from jsonb_array_elements(p) with ordinality t(x, n) order by n) end
$$;
-- 一部作品：只留比對用的鍵和類別
create or replace function public.warmth_link__club_work(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('key', case when jsonb_typeof(p -> 'key') = 'string' then nullif(left(p ->> 'key', 160), '') end, 'cat', case when p ->> 'cat' ~ '^[a-z]{2,16}$' then p ->> 'cat' end))
$$;
-- 約好每週看幾集（os/mini/pace.mjs）：格式不對的那一格不留
create or replace function public.warmth_link__club_pace(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select nullif(jsonb_strip_nulls(jsonb_build_object('from', case when p ->> 'from' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then p ->> 'from' end, 'at', public.warmth_link__club_num(p, 'at', 3000), 'per', nullif(public.warmth_link__club_num(p, 'per', 3000), 0),
    'day', public.warmth_link__club_num(p, 'day', 6), 't', case when p ->> 't' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then p ->> 't' end)), '{}'::jsonb)
$$;
-- 這些人都還在這個聊天室；p_old 是本來就選好的，走掉了也留著
create or replace function public.warmth_link__club_here(p_room uuid, p_ids uuid[], p_old uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select from unnest(p_ids) p where p <> all (coalesce(p_old, '{}')) and not exists (select from public.warmth_link_members m where m.room_id = p_room and m.user_id = p))
$$;
-- 交換片單打開了沒：至少兩個人交了，說好的人裡還在這個聊天室的也都交了；打開過就是打開過（data.open）。註銷的人交過的那一份（作者空白）還算
create or replace function public.warmth_link__club_open(r public.warmth_mini_items) returns boolean
language sql stable security definer set search_path = '' as $$
  select r.data ? 'open' or (select count(*) from public.warmth_mini_items x where x.parent = r.id and x.app = 'swap' and x.kind = 'pick' and not x.gone and (x.author is null or x.author = any (public.warmth_link__club_ids(r.data -> 'who')))) > 1
    and not exists (select from public.warmth_link_members m where m.room_id = r.room_id and m.user_id = any (public.warmth_link__club_ids(r.data -> 'who'))
      and not exists (select from public.warmth_mini_items x where x.parent = r.id and x.app = 'swap' and x.kind = 'pick' and x.author = m.user_id and not x.gone))
$$;
-- 這一份是給誰的：who 裡排在後面的那一個（最後一個給第一個）。給片單的人註銷了，只留下他排第幾個（data.i）
create or replace function public.warmth_link__club_turn(r public.warmth_mini_items, p public.warmth_mini_items) returns integer
language sql immutable set search_path = '' as $$
  select coalesce(array_position(public.warmth_link__club_ids(r.data -> 'who'), p.author), public.warmth_link__club_num(p.data, 'i', 8)) % jsonb_array_length(r.data -> 'who') + 1
$$;
-- 剛好湊齊的時候記下來。不記的話，把沒交的人移出去再加回來，就能看完別人的再改自己的
create or replace function public.warmth_link__club_opened(r public.warmth_mini_items, v bigint) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare was text := coalesce(current_setting('warmth.club', true), '');
begin
  if public.warmth_link__club_open(r) is not true then return false; end if;
  if not r.data ? 'open' then
    perform set_config('warmth.club', '1', true);
    update public.warmth_mini_items set data = data || '{"open":true}', rev = v where id = r.id;
    update public.warmth_mini_items set rev = v where parent = r.id and kind = 'pick' and not gone;
    perform set_config('warmth.club', was, true);
  end if;
  return true;
end $$;
-- 這一輪的片單和感想都再送一次（剛剛才看得到的人，手機裡那一份是蓋住的）
create or replace function public.warmth_link__club_again(p_round uuid, v bigint) returns void
language sql volatile security definer set search_path = '' as $$
  update public.warmth_mini_items x set rev = v where not x.gone and x.rev <> v and (x.parent = p_round and x.kind = 'pick' or x.kind = 'note' and x.parent in (select p.id from public.warmth_mini_items p where p.parent = p_round and p.kind = 'pick'))
$$;
-- 補番、交換片單都做完了沒：只等還在這個聊天室的人，加入之後走掉的不能讓別人永遠完成不了
create or replace function public.warmth_link__club_full(i public.warmth_mini_items) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare n integer; ids uuid[];
begin
  if i.gone or i.state = 'done' then return false; end if;
  if i.kind = 'plan' then
    n := public.warmth_link__club_num(i.data, 'of', 3000);
    return (select count(*) >= 2 and bool_and(coalesce(public.warmth_link__club_num(m.value, 'n', 9999), 0) >= n or not exists (select from public.warmth_link_members x where x.room_id = i.room_id and x.user_id = m.pid))
      from public.warmth_mini_marks m where m.item = i.id and m.kind = 'pass');
  end if;
  n := (i.data ->> 'n')::integer; ids := public.warmth_link__club_ids(i.data -> 'who');
  return public.warmth_link__club_open(i) and not exists (select from public.warmth_mini_items p where p.parent = i.id and p.kind = 'pick' and not p.gone
    and exists (select from public.warmth_link_members x where x.room_id = i.room_id and x.user_id = ids[public.warmth_link__club_turn(i, p)])
    and (select count(*) from public.warmth_mini_items q where q.parent = p.id and q.kind = 'note' and not q.gone) < n);
end $$;
create or replace function public.warmth_link__club_finish(i public.warmth_mini_items, v bigint) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare was text := coalesce(current_setting('warmth.club', true), '');
begin
  if public.warmth_link__club_full(i) is not true then return false; end if;
  perform set_config('warmth.club', '1', true);
  update public.warmth_mini_items set state = 'done', data = data || jsonb_build_object('done', to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD')), rev = v, ver = ver + 1, changed = clock_timestamp() where id = i.id;
  if i.kind = 'round' then perform public.warmth_link__club_again(i.id, v); end if;                       -- 沒交的人這時候才看得到
  perform set_config('warmth.club', was, true);
  return true;
end $$;
-- 一部作品的名字：現在還分享著的人裡，最多人用的那一個；一樣多就用先放的。每個人給的名字放在 vault，不送出去
create or replace function public.warmth_link__club_title(i public.warmth_mini_items) returns text
language sql stable security definer set search_path = '' as $$
  select i.vault ->> m.pid::text from public.warmth_mini_marks m where m.item = i.id and m.kind = 'mine' and i.vault ? m.pid::text group by 1 order by count(*) desc, min(m.at) limit 1
$$;
-- 這幾種內容現在為什麼還不能看：spoil 超過我的進度、kept 選票（永遠不送出）、both 還沒交齊；看得到就回 null
create or replace function public.warmth_link__club_seal(i public.warmth_mini_items, p_me uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_at integer; r public.warmth_mini_items;
begin
  if i.author = p_me then return null; end if;
  if i.app = 'ranking' then return case when i.kind = 'ballot' then 'kept' end; end if;
  if i.app = 'swap' then
    if i.kind not in ('pick', 'note') then return null; end if;
    select * into r from public.warmth_mini_items where id = i.parent;
    if i.kind = 'note' then return case when r.id is not null then public.warmth_link__club_seal(r, p_me) end; end if;   -- 感想跟著那一份片單
    -- 說好要交的人，自己還沒交就看不到別人的，打開之後也一樣：不然離開聊天室等大家交齊，再被加回來就看光了，還能照著交。整輪結束就不能再交了，大家都能看
    return case when public.warmth_link__club_open(r) and (r.state = 'done' or not (p_me = any (public.warmth_link__club_ids(r.data -> 'who')) and not exists (select from public.warmth_mini_items x where x.parent = r.id and x.kind = 'pick' and x.author = p_me and not x.gone))) then null else 'both' end;
  end if;
  if (i.app, i.kind) not in (('talk', 'post'), ('talk', 'ep'), ('library', 'say'), ('library', 'scene')) then return null; end if;
  v_at := public.warmth_link__club_num(i.data, 'at', 9999);
  if coalesce(v_at, 0) = 0 then return null; end if;
  if exists (select from public.warmth_mini_marks where item = i.parent and kind = 'pass' and pid = p_me and coalesce(public.warmth_link__club_num(value, 'n', 9999), 0) >= v_at) then return null; end if;
  if exists (select from public.warmth_mini_marks where item = i.id and kind = 'peek' and pid = p_me) then return null; end if;
  return 'spoil';
end $$;

/* ---------- 引擎：多問一次上面的規則 ---------- */
-- 跟 20270420 的一樣，多一件事：這五個小程式照 club_seal
create or replace function public.warmth_link__mini_seal(i public.warmth_mini_items, p_me uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare h text; p public.warmth_mini_items;
begin
  if i.app in ('library', 'talk', 'ranking', 'swap') then return public.warmth_link__club_seal(i, p_me); end if;
  select hide into h from public.warmth_mini_kinds where app = i.app and kind = i.kind;
  if h = 'until' then return case when i.opens > now() then 'until' end; end if;
  if h = 'no' and i.parent is null then return null; end if;
  if h <> 'no' and i.author = p_me then return null; end if;
  if i.parent is not null then select * into p from public.warmth_mini_items where id = i.parent; end if;
  if h = 'no' then return case when p.id is not null and public.warmth_link__mini_seal(p, p_me) is not null then 'both' end; end if;
  if h = 'close' then return case when public.warmth_link__mini_closed(p) then null else 'close' end; end if;
  if h = 'swap' and p.data ->> 'mode' is distinct from 'swap' then return null; end if;
  if h = 'swap' and i.state = 'keep' then return 'keep'; end if;   -- 寫的人選了先不分享
  return case when p.id is not null and public.warmth_link__mini_closed(p) then null
    when exists (select from public.warmth_mini_items x where x.room_id = i.room_id and x.app = i.app and x.kind = i.kind and x.author = p_me
      and x.parent is not distinct from i.parent and x.slot = i.slot and not x.gone and (h <> 'swap' or x.state <> 'keep')) then null else 'both' end;   -- 我那一頁也要分享了才換得到
end $$;

-- 跟 20270420 的一樣，多三件事：被進度擋住的只說「第幾集」；這五個小程式裡，我封鎖的人留的標記不給我；分享的作品，我也分享了就用我取的名字，沒有就用現在還分享著的人給的
create or replace function public.warmth_link__mini_json(i public.warmth_mini_items, p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare seal text := public.warmth_link__mini_seal(i, p_me); pol jsonb; open_ jsonb; show text[] := '{}'; hush jsonb := '{}'; k text; m jsonb; club boolean := i.app in ('library', 'talk', 'ranking', 'swap', 'faq');
begin
  if i.gone then return jsonb_build_object('id', i.id, 'app', i.app, 'kind', i.kind, 'rev', i.rev, 'gone', true); end if;
  select marks into pol from public.warmth_mini_kinds where app = i.app and kind = i.kind;
  for k, m in select * from jsonb_each(pol) loop
    if public.warmth_link__mini_secret(i, m) then
      hush := hush || jsonb_build_object(k, (select jsonb_build_object('n', count(*), 'mine', (select value from public.warmth_mini_marks where item = i.id and kind = k and pid = p_me),
          'tally', case when m ->> 'secret' <> 'late' then (select coalesce(jsonb_object_agg(o, c), '{}'::jsonb) from (
              select o, count(*) c from public.warmth_mini_marks v cross join lateral jsonb_array_elements_text(case when jsonb_typeof(v.value -> 'o') = 'array' then v.value -> 'o' else '[]'::jsonb end) o
              where v.item = i.id and v.kind = k group by o) t) end) from public.warmth_mini_marks where item = i.id and kind = k));
    else show := show || k; end if;
  end loop;
  -- 一次拿完（不是每一種標記查一次）：一頁四百件，快一倍
  select coalesce(jsonb_agg(jsonb_build_object('p', pid, 'k', kind, 'v', value, 'at', at) order by array_position(show, kind), at), '[]'::jsonb) into open_ from public.warmth_mini_marks
   where item = i.id and kind = any (show) and (seal is null or pid = p_me)
     and not (club and exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = pid));
  return jsonb_strip_nulls(jsonb_build_object('id', i.id, 'app', i.app, 'kind', i.kind, 'author', i.author, 'parent', i.parent, 'slot', nullif(i.slot, ''),
      'state', nullif(i.state, ''), 'due', i.due, 'opens', i.opens, 'duty', i.duty, 'editor', i.editor, 'sealed', seal))
    || jsonb_build_object('pos', i.pos, 'rev', i.rev, 'ver', i.ver, 'made', i.made, 'changed', i.changed, 'marks', open_,
      'title', case when seal is null or seal = 'until' then case when i.app = 'library' and i.kind = 'work' then coalesce(i.vault ->> p_me::text, public.warmth_link__club_title(i), i.title) else i.title end else '' end,
      'body', case when seal is null then i.body else '' end,
      'data', case when seal is null then i.data when seal = 'until' then jsonb_strip_nulls(jsonb_build_object('wax', i.data -> 'wax', 'to', i.data -> 'to'))
        when seal = 'spoil' then jsonb_build_object('at', i.data -> 'at') else '{}'::jsonb end)
    || case when hush = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('hush', hush) end
    || case when i.vault is not null and i.state = 'done' then jsonb_build_object('vault', i.vault) else '{}'::jsonb end;
end $$;

/* ---------- 每一種內容的檢查 ---------- */
-- 復原單獨一筆（不是跟著上面那一層一起回來）：刪掉的時候可以，現在不一定還可以，跟新寫一筆照一樣的規矩。p_by＝誰刪的
create or replace function public.warmth_link__club_back(i public.warmth_mini_items, up public.warmth_mini_items, p_by uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare same integer;   -- 這段時間他又寫了幾筆一樣位置的
begin
  if p_by is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;                                -- 註銷的人留下的空殼
  if p_by is distinct from i.editor and not public.warmth_link__lead(i.room_id, i.editor) then raise exception 'LINK_FORBIDDEN: 不是你刪掉的，不能復原'; end if;
  if i.app = 'swap' or i.app = 'ranking' and i.kind <> 'year' then select count(*) into same from public.warmth_mini_items x where x.parent = i.parent and x.kind = i.kind and x.slot = i.slot and x.author = i.author and x.id <> i.id and not x.gone; end if;
  if i.app = 'talk' and i.kind = 'topic' then
    if exists (select from public.warmth_mini_items x where x.room_id = i.room_id and x.app = 'talk' and x.kind = 'topic' and not x.gone and x.id <> i.id and x.data ->> 'key' = i.data ->> 'key') then raise exception 'LINK_ALREADY: 這部作品已經有討論室了'; end if;
  elsif i.app = 'talk' and i.kind = 'ep' then
    if exists (select from public.warmth_mini_items x where x.parent = i.parent and x.kind = 'ep' and x.slot = i.slot and x.id <> i.id and not x.gone) then raise exception 'LINK_ALREADY: 這一集已經有標題了'; end if;
  elsif i.app = 'swap' and i.kind = 'pick' then
    if public.warmth_link__club_open(up) then raise exception 'LINK_TOO_LATE: 已經打開了，片單不能再換'; end if;
    if same > 0 then raise exception 'LINK_ALREADY: 你已經重新交過了'; end if;
    if (i.author = any (public.warmth_link__club_ids(up.data -> 'who'))) is not true or jsonb_array_length(i.data -> 'w') <> (up.data ->> 'n')::integer then raise exception 'LINK_BAD: 人或數量改過了，重新交一份'; end if;
  elsif i.app = 'swap' and i.kind = 'note' then
    if same > 0 then raise exception 'LINK_ALREADY: 這一部你已經寫過了'; end if;
  elsif i.app = 'ranking' and i.kind = 'pick' then
    if up.state <> '' then raise exception 'LINK_TOO_LATE: 提名已經結束了'; end if;
    if not exists (select from jsonb_array_elements(up.data -> 'awards') x where x ->> 'id' = i.slot) then raise exception 'LINK_BAD: 沒有這個獎項'; end if;
    if exists (select from public.warmth_mini_items x where x.parent = i.parent and x.kind = 'pick' and x.slot = i.slot and x.id <> i.id and not x.gone and lower(x.title) = lower(i.title) and coalesce(x.data ->> 'from', '') = coalesce(i.data ->> 'from', '')) then raise exception 'LINK_ALREADY: 已經有人提名了'; end if;
    if same >= 5 then raise exception 'LINK_LIMIT: 一個獎項每人最多提 5 個'; end if;
  elsif i.app = 'ranking' and i.kind = 'ballot' then
    if public.warmth_link__mini_closed(up) then raise exception 'LINK_TOO_LATE: 已經截止了'; end if;
    if up.state <> 'vote' then raise exception 'LINK_TOO_SOON: 還沒開始投票'; end if;
    if same > 0 then raise exception 'LINK_ALREADY: 這一格你已經投過了'; end if;
    if not exists (select from public.warmth_mini_items x where x.id::text = i.data ->> 'v' and x.parent = i.parent and x.kind = 'pick' and x.slot = i.slot and not x.gone) then raise exception 'LINK_BAD: 這個提名不在了，重新整理一下'; end if;
  end if;
end $$;

-- data 每一種都照清單重新組過：只留這個小程式用得到的欄位、對的型別。別人的畫面會直接拿來用，不能讓人塞別的東西進來
create or replace function public.warmth_link__club_guard() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare fresh boolean := tg_op = 'INSERT'; up public.warmth_mini_items; d jsonb := new.data; o jsonb; a jsonb := '[]'; n integer; ids uuid[]; was uuid[]; t timestamptz; sys boolean := coalesce(current_setting('warmth.club', true), '') = '1';
begin
  if not fresh and (new.title, new.body, new.data, new.state, new.slot, new.parent, new.gone) is not distinct from (old.title, old.body, old.data, old.state, old.slot, old.parent, old.gone) then return new; end if;
  if not fresh and (coalesce(current_setting('warmth.leave', true), '') = 'on' or new.author is distinct from old.author) then return new; end if;   -- 有人註銷
  if new.app = 'library' and new.kind = 'work' and not sys then raise exception 'LINK_FORBIDDEN: 這裡的作品來自大家分享的坑單，要改請改自己的坑單'; end if;
  if new.parent is not null then select * into up from public.warmth_mini_items where id = new.parent; end if;
  if not fresh and new.gone is distinct from old.gone then
    -- 上面那一層也是這一次才復原的，就是整串一起回來；還沒輪到它的，做完再看（club_after）
    if not new.gone and not sys and not coalesce(up.gone or up.rev = new.rev, false) then perform public.warmth_link__club_back(new, up, old.editor); end if;
    return new;
  end if;
  if sys then return new; end if;
  if not fresh and (new.slot, new.parent) is distinct from (old.slot, old.parent) then raise exception 'LINK_BAD: 這個不能搬到別的地方'; end if;

  if new.app = 'library' and new.kind = 'pitch' then
    if new.title = '' or btrim(new.body) = '' then raise exception 'LINK_BAD: 選一部作品，寫下理由'; end if;
    new.state := ''; new.slot := ''; new.data := public.warmth_link__club_work(d);
    if d ? 'to' then
      ids := public.warmth_link__club_ids(d -> 'to'); if not fresh then was := public.warmth_link__club_ids(old.data -> 'to'); end if;
      if ids is null or cardinality(ids) not between 1 and 30 or new.author = any (ids) or not public.warmth_link__club_here(new.room_id, ids, was) then raise exception 'LINK_BAD: 選一下要推薦給誰'; end if;
      new.data := new.data || jsonb_build_object('to', ids);
    end if;

  elsif new.app = 'library' and new.kind = 'plan' then
    n := public.warmth_link__club_num(d, 'of', 3000); new.slot := ''; if new.state <> 'done' then new.state := ''; end if;
    new.data := public.warmth_link__club_work(d) || jsonb_strip_nulls(jsonb_build_object('of', n, 'at', public.warmth_link__club_num(d, 'at', 3000), 'pace', public.warmth_link__club_pace(d -> 'pace')));
    if new.title = '' or not new.data ? 'key' then raise exception 'LINK_BAD: 先選一部作品'; end if;
    if coalesce(n, 0) < 1 then raise exception 'LINK_BAD: 填一下總共幾集'; end if;
    if not fresh and old.author is distinct from new.editor and not public.warmth_link__lead(new.room_id, new.editor)
      and (new.title, new.body, new.data - 'pace', new.state) is distinct from (old.title, old.body, old.data - 'pace' - 'done', old.state) then raise exception 'LINK_FORBIDDEN: 只有開這一次的人或管理者可以改'; end if;
    if new.state = 'done' then new.data := new.data || jsonb_build_object('done', coalesce(case when not fresh and old.state = 'done' then old.data ->> 'done' end, to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD'))); end if;

  elsif new.kind in ('say', 'scene') and new.app = 'library' then
    if up.id is null or up.kind <> 'plan' then raise exception 'LINK_BAD: 找不到這一次補番'; end if;
    if btrim(new.body) = '' then raise exception 'LINK_BAD: 還沒寫內容'; end if;
    new.title := ''; new.state := ''; new.slot := '';                                                     -- 標題會跟著卡片發出去，內容一律放 body
    new.data := jsonb_strip_nulls(jsonb_build_object('at', nullif(public.warmth_link__club_num(d, 'at', 9999), 0), 'end', case when d ->> 'end' = 'true' then true end));

  elsif new.app = 'talk' and new.kind = 'topic' then
    new.state := ''; new.slot := ''; ids := public.warmth_link__club_ids(jsonb_build_array(d -> 'pin'));
    new.data := public.warmth_link__club_work(d) || jsonb_strip_nulls(jsonb_build_object('of', public.warmth_link__club_num(d, 'of', 9999), 'pin', ids[1]));
    if new.title = '' or not new.data ? 'key' then raise exception 'LINK_BAD: 先選一部作品'; end if;
    if (fresh or new.data ->> 'key' is distinct from old.data ->> 'key') and exists (select from public.warmth_mini_items x where x.room_id = new.room_id and x.app = 'talk' and x.kind = 'topic' and not x.gone and x.id <> new.id and x.data ->> 'key' = new.data ->> 'key') then
      raise exception 'LINK_ALREADY: 這部作品已經有討論室了'; end if;

  elsif new.app = 'talk' and new.kind = 'ep' then
    if up.id is null or up.kind <> 'topic' or new.slot !~ '^[1-9][0-9]{0,3}$' then raise exception 'LINK_BAD: 找不到這一集'; end if;
    if fresh and exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'ep' and x.slot = new.slot and not x.gone) then raise exception 'LINK_ALREADY: 這一集已經有標題了'; end if;
    if btrim(new.body) = '' then raise exception 'LINK_BAD: 還沒寫標題'; end if;
    if not fresh and public.warmth_link__club_seal(old, new.editor) is not null then raise exception 'LINK_FORBIDDEN: 看到這一集之後才能改'; end if;
    new.title := ''; new.state := ''; new.data := jsonb_build_object('at', new.slot::integer);

  elsif new.app = 'talk' and new.kind = 'post' then
    if up.id is null or up.kind <> 'topic' then raise exception 'LINK_BAD: 找不到這個討論室'; end if;
    if btrim(new.body) = '' then raise exception 'LINK_BAD: 還沒寫內容'; end if;
    n := coalesce(public.warmth_link__club_num(d, 'at', 9999), 0);
    if d ->> 're' is not null then
      ids := public.warmth_link__club_ids(jsonb_build_array(d -> 're'));
      select coalesce(public.warmth_link__club_num(x.data, 'at', 9999), 0) into n from public.warmth_mini_items x where x.id = ids[1] and x.parent = new.parent and x.kind = 'post';
      if n is null then raise exception 'LINK_GONE: 要回覆的那一則不在了'; end if;
      n := greatest(n, coalesce(public.warmth_link__club_num(d, 'at', 9999), 0));                          -- 回覆不能比原本的先被看到
    end if;
    new.title := ''; new.state := ''; new.slot := '';
    new.data := jsonb_strip_nulls(jsonb_build_object('at', nullif(n, 0), 're', ids[1], 't', case when d ->> 't' = 'review' then 'review' end, 'r', case when d ->> 't' = 'review' then public.warmth_link__club_num(d, 'r', 100) end));

  elsif new.app = 'swap' and new.kind = 'round' then
    ids := public.warmth_link__club_ids(d -> 'who'); n := public.warmth_link__club_num(d, 'n', 5); if not fresh then was := public.warmth_link__club_ids(old.data -> 'who'); end if;
    if not fresh and (ids is distinct from was or n is distinct from public.warmth_link__club_num(old.data, 'n', 5)) and exists (select from public.warmth_mini_items x where x.parent = new.id and x.kind = 'pick' and not x.gone) then
      raise exception 'LINK_TOO_LATE: 已經有人交了，不能再換人或改數量'; end if;
    if coalesce(n, 0) < 1 or ids is null or cardinality(ids) not between 2 and 8 or (select count(distinct p) from unnest(ids) p) <> cardinality(ids) or not public.warmth_link__club_here(new.room_id, ids, was) then raise exception 'LINK_BAD: 選好要交換的人和數量'; end if;
    new.state := case when fresh then '' else old.state end; new.slot := '';                               -- 完成由伺服器算
    new.data := jsonb_strip_nulls(jsonb_build_object('n', n, 'who', ids, 'open', case when not fresh then old.data -> 'open' end, 'done', case when not fresh then old.data -> 'done' end));

  elsif new.app = 'swap' and new.kind = 'pick' then
    ids := public.warmth_link__club_ids(up.data -> 'who');
    if up.id is null or up.kind <> 'round' or (new.author = any (ids)) is not true or new.slot <> '' then raise exception 'LINK_FORBIDDEN: 這一次沒有你'; end if;
    if not fresh and public.warmth_link__club_open(up) then raise exception 'LINK_TOO_LATE: 已經打開了，片單不能再改'; end if;
    n := (up.data ->> 'n')::integer; new.title := ''; new.state := '';
    if jsonb_typeof(d -> 'w') is distinct from 'array' or jsonb_array_length(d -> 'w') <> n then raise exception 'LINK_BAD: 要選滿 % 部', n; end if;
    for o in select * from jsonb_array_elements(d -> 'w') loop
      if jsonb_typeof(o -> 't') is distinct from 'string' or char_length(btrim(o ->> 't')) not between 1 and 120 or o ? 'y' and jsonb_typeof(o -> 'y') <> 'string' or char_length(o ->> 'y') > 200 then raise exception 'LINK_BAD: 有一部沒寫完整'; end if;
      a := a || jsonb_strip_nulls(jsonb_build_object('t', o -> 't', 'y', o -> 'y', 'k', case when jsonb_typeof(o -> 'k') = 'string' then left(o ->> 'k', 160) end, 'c', case when o ->> 'c' ~ '^[a-z]{2,16}$' then o ->> 'c' end));
    end loop;
    new.data := jsonb_build_object('w', a);
    perform public.warmth_link__safe(a::text);

  elsif new.app = 'swap' and new.kind = 'note' then
    if up.id is null or up.kind <> 'pick' or public.warmth_link__club_seal(up, new.author) is not null or up.author = new.author then raise exception 'LINK_FORBIDDEN: 還不能打開'; end if;
    if new.slot !~ '^[0-9]$' or new.slot::integer >= jsonb_array_length(up.data -> 'w') then raise exception 'LINK_BAD: 找不到這一部'; end if;
    if new.author is distinct from (select (public.warmth_link__club_ids(r.data -> 'who'))[public.warmth_link__club_turn(r, up)] from public.warmth_mini_items r where r.id = up.parent) then raise exception 'LINK_FORBIDDEN: 這一份是給別人的'; end if;
    if fresh and exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'note' and x.slot = new.slot and x.author = new.author and not x.gone) then raise exception 'LINK_ALREADY: 這一部你已經寫過了'; end if;
    new.title := ''; new.state := ''; new.data := jsonb_strip_nulls(jsonb_build_object('r', public.warmth_link__club_num(d, 'r', 100)));

  elsif new.app = 'ranking' and new.kind = 'year' then
    if not fresh and public.warmth_link__mini_closed(old) then
      if (new.data, new.title) is distinct from (old.data, old.title) or new.state <> 'done' then raise exception 'LINK_TOO_LATE: 已經揭曉了，不能再改'; end if;
      return new;
    end if;
    if fresh then new.state := ''; end if; new.slot := '';
    if new.state not in ('', 'vote', 'done') then raise exception 'LINK_BAD: 沒有這個步驟'; end if;
    if not fresh and old.state = '' and new.state = 'done' then raise exception 'LINK_BAD: 要先投票才能揭曉'; end if;
    if not fresh and old.state = 'vote' and new.state = '' and exists (select from public.warmth_mini_items where parent = new.id and kind = 'ballot' and not gone) then raise exception 'LINK_TOO_LATE: 已經有人投票了，不能回到提名'; end if;
    if new.title = '' or jsonb_typeof(d -> 'awards') is distinct from 'array' or jsonb_array_length(d -> 'awards') not between 1 and 20 then raise exception 'LINK_BAD: 至少要有一個獎項'; end if;
    for o in select * from jsonb_array_elements(d -> 'awards') loop
      if coalesce(o ->> 'id', '') !~ '^[a-z0-9]{1,12}$' or jsonb_typeof(o -> 'n') is distinct from 'string' or char_length(btrim(o ->> 'n')) not between 1 and 20 then raise exception 'LINK_BAD: 有一個獎項沒寫名字'; end if;
      a := a || jsonb_strip_nulls(jsonb_build_object('id', o ->> 'id', 'n', btrim(o ->> 'n'), 'k', case when o ->> 'k' = 'c' then 'c' end));
    end loop;
    if (select count(distinct x ->> 'id') from jsonb_array_elements(a) x) <> jsonb_array_length(a) then raise exception 'LINK_BAD: 獎項重複了'; end if;
    if not fresh and old.state = 'vote' and a is distinct from old.data -> 'awards' then raise exception 'LINK_TOO_LATE: 開始投票之後，獎項不能再改'; end if;
    new.data := jsonb_build_object('awards', a);
    -- 截止時間存成固定的寫法：mini_closed 只認這一種，換個寫法就會永遠不截止
    if new.state <> '' and not fresh and old.data ? 'until' and (new.state = 'done' or d -> 'until' = old.data -> 'until') then new.data := new.data || jsonb_build_object('until', old.data -> 'until');
    elsif new.state = 'vote' and d ->> 'until' is not null then
      begin t := (d ->> 'until')::timestamptz; if t <= now() or t > now() + interval '400 days' then raise exception 'x'; end if;
      exception when others then raise exception 'LINK_BAD: 截止時間要在未來'; end;
      new.data := new.data || jsonb_build_object('until', to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
    end if;
    if new.state = 'vote' and not exists (select from public.warmth_mini_items where parent = new.id and kind = 'pick' and not gone) then raise exception 'LINK_BAD: 還沒有人提名'; end if;
    perform public.warmth_link__safe(a::text);

  elsif new.app = 'ranking' and new.kind = 'pick' then
    if up.id is null or up.kind <> 'year' then raise exception 'LINK_BAD: 找不到這份榜單'; end if;
    if up.state <> '' then raise exception 'LINK_TOO_LATE: 提名已經結束了'; end if;
    if new.title = '' then raise exception 'LINK_BAD: 還沒寫提名'; end if;
    new.state := ''; new.data := public.warmth_link__club_work(d) || jsonb_strip_nulls(jsonb_build_object('from', case when jsonb_typeof(d -> 'from') = 'string' then nullif(public.warmth_link__line(d ->> 'from', 120), '') end));
    perform public.warmth_link__safe(new.data ->> 'from');
    if not exists (select from jsonb_array_elements(up.data -> 'awards') x where x ->> 'id' = new.slot) then raise exception 'LINK_BAD: 沒有這個獎項'; end if;
    if exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'pick' and x.slot = new.slot and x.id <> new.id and not x.gone and lower(x.title) = lower(new.title) and coalesce(x.data ->> 'from', '') = coalesce(new.data ->> 'from', '')) then raise exception 'LINK_ALREADY: 已經有人提名了'; end if;
    if fresh and (select count(*) from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'pick' and x.slot = new.slot and x.author = new.author and not x.gone) >= 5 then raise exception 'LINK_LIMIT: 一個獎項每人最多提 5 個'; end if;

  elsif new.app = 'ranking' and new.kind = 'ballot' then
    if up.id is null or up.kind <> 'year' then raise exception 'LINK_BAD: 找不到這份榜單'; end if;
    if public.warmth_link__mini_closed(up) then raise exception 'LINK_TOO_LATE: 已經截止了'; end if;
    if up.state <> 'vote' then raise exception 'LINK_TOO_SOON: 還沒開始投票'; end if;
    ids := public.warmth_link__club_ids(jsonb_build_array(d -> 'v'));
    if ids is null or not exists (select from public.warmth_mini_items x where x.id = ids[1] and x.parent = new.parent and x.kind = 'pick' and x.slot = new.slot and not x.gone) then raise exception 'LINK_BAD: 這個提名不在了，重新整理一下'; end if;
    new.title := ''; new.body := ''; new.state := ''; new.data := jsonb_build_object('v', ids[1]);

  elsif new.app = 'faq' and new.kind = 'ask' then
    if new.title = '' then raise exception 'LINK_BAD: 先寫問題'; end if;
    -- 名字掛的是提問的人：管理者（私聊的對方也算）可以置頂、採用、刪掉，不能替他改寫
    if not fresh and new.editor is distinct from old.author and (new.title, new.body, new.data -> 'tags') is distinct from (old.title, old.body, old.data -> 'tags') then raise exception 'LINK_FORBIDDEN: 只有提問的人可以改內容'; end if;
    n := case when coalesce(d ->> 'pin', 'false') not in ('false', '0', '') then 1 end;
    if n is distinct from (case when not fresh and old.data ? 'pin' then 1 end) and not public.warmth_link__lead(new.room_id, new.editor) then raise exception 'LINK_FORBIDDEN: 只有管理者可以置頂'; end if;
    ids := public.warmth_link__club_ids(jsonb_build_array(d -> 'ok'));
    if d ->> 'ok' is not null and (fresh or d -> 'ok' is distinct from old.data -> 'ok') and not exists (select from public.warmth_mini_items x where x.id = ids[1] and x.parent = new.id and x.kind = 'reply' and not x.gone) then raise exception 'LINK_GONE: 這個回答不在了'; end if;
    select jsonb_agg(x.t order by x.i) into a from (select public.warmth_link__line(v #>> '{}', 12) t, min(i) i from jsonb_array_elements(case when jsonb_typeof(d -> 'tags') = 'array' then d -> 'tags' else '[]' end) with ordinality e(v, i) where jsonb_typeof(v) = 'string' group by 1 order by 2) x where x.t <> '' and x.i <= 5;
    perform public.warmth_link__safe(a::text);
    new.data := jsonb_strip_nulls(jsonb_build_object('tags', a, 'pin', n, 'ok', ids[1])); new.slot := '';
    new.state := case when ids[1] is not null then 'done' else '' end;
  elsif new.app = 'faq' and new.kind = 'reply' then
    if up.id is null or up.kind <> 'ask' then raise exception 'LINK_BAD: 找不到這個問題'; end if;
    if btrim(new.body) = '' then raise exception 'LINK_BAD: 還沒寫內容'; end if;
    new.state := ''; new.slot := ''; new.data := '{}';
  end if;
  return new;
end $$;
drop trigger if exists warmth_club_guard on public.warmth_mini_items;
create trigger warmth_club_guard before insert or update on public.warmth_mini_items for each row when (new.app in ('library', 'talk', 'ranking', 'swap', 'faq')) execute function public.warmth_link__club_guard();

/* ---------- 標記：分享的作品、看到第幾集 ---------- */
create or replace function public.warmth_link__club_mark() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare i public.warmth_mini_items; n integer; h jsonb; d integer := (now() at time zone 'Asia/Taipei')::date - date '2020-01-01';
begin
  if new.kind not in ('mine', 'pass', 'take') then return new; end if;
  select * into i from public.warmth_mini_items where id = new.item;
  if i.app = 'library' and new.kind = 'mine' then
    -- 分享一律走 club_share（要能發言、有上限、要給名字）；這裡只能改已經分享的那幾部、或收回
    if tg_op = 'INSERT' and coalesce(current_setting('warmth.club', true), '') <> '1' and not exists (select from public.warmth_mini_marks where item = new.item and kind = 'mine' and pid = new.pid) then raise exception 'LINK_FORBIDDEN: 要從自己的坑單分享'; end if;
    if coalesce(new.value ->> 's', '') not in ('done', 'doing', 'hold', 'drop', 'want', 'again', 'in', 'fade', 'out', 'heard') then raise exception 'LINK_BAD: 狀態不對'; end if;
    new.value := jsonb_strip_nulls(jsonb_build_object('s', new.value -> 's', 'n', public.warmth_link__club_num(new.value, 'n', 99999), 'of', public.warmth_link__club_num(new.value, 'of', 99999), 'r', public.warmth_link__club_num(new.value, 'r', 100)));
  elsif new.kind = 'pass' and i.app in ('library', 'talk') then
    n := public.warmth_link__club_num(new.value, 'n', 9999);
    if n is null then raise exception 'LINK_BAD: 進度不對'; end if;
    -- 每天最後的進度留著，紀念冊畫得出一路怎麼看的。最多 60 天，再多就抽掉中間的
    h := case when tg_op = 'UPDATE' and jsonb_typeof(old.value -> 'h') = 'array' then old.value -> 'h' else '[]'::jsonb end;
    if jsonb_array_length(h) > 0 and (h -> -1 ->> 0)::integer = d then h := h - (-1); end if;
    if jsonb_array_length(h) >= 60 then h := h - 1; end if;
    new.value := jsonb_build_object('n', n, 'h', h || jsonb_build_array(jsonb_build_array(d, n)));
  elsif i.app = 'library' and new.kind = 'take' then
    if coalesce(new.value ->> 's', '') not in ('take', 'seen', 'later') then raise exception 'LINK_BAD: 沒有這個回覆'; end if;
    if i.data ? 'to' and not (new.pid = any (public.warmth_link__club_ids(i.data -> 'to'))) then raise exception 'LINK_FORBIDDEN: 這封是推薦給別人的'; end if;
    new.value := jsonb_strip_nulls(jsonb_build_object('s', new.value -> 's', 'say', nullif(left(btrim(coalesce(new.value ->> 'say', '')), 200), '')));
    if new.value ? 'say' and exists (select from public.warmth_link_rooms where id = i.room_id and kind = 'group') then perform public.warmth_link__need(i.room_id, new.pid, 'mini'); end if;   -- 寫字就是說話，再短都一樣
  end if;
  return new;
end $$;
drop trigger if exists warmth_club_mark on public.warmth_mini_marks;
create trigger warmth_club_mark before insert or update on public.warmth_mini_marks for each row execute function public.warmth_link__club_mark();

-- 進度變了：剛好跨過去的內容重新送一次；同一部作品在補番、討論室的進度一起動。大家都看完了，這一次就完成
create or replace function public.warmth_link__club_marked() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare i public.warmth_mini_items; m public.warmth_mini_marks := coalesce(new, old); v bigint; a integer; b integer; x record; name_ text; was text := coalesce(current_setting('warmth.club', true), '');
begin
  if m.kind not in ('mine', 'pass') then return null; end if;
  select * into i from public.warmth_mini_items where id = m.item;
  if i.id is null or i.app not in ('library', 'talk') then return null; end if;
  if tg_op = 'DELETE' and not exists (select from public.warmth_link_rooms where id = i.room_id) then return null; end if;   -- 整個聊天室都要刪了（帳號註銷、解散）
  if m.kind = 'mine' then
    -- 收回：他給的名字跟著拿掉；沒有人分享了就整筆清空。rev 用這個聊天室現在的（收回的那一邊先加好：club_share、club_left、mini_mark、club_leave）
    if tg_op = 'DELETE' and i.kind = 'work' and not i.gone then
      select rev into v from public.warmth_mini_rooms where room_id = i.room_id; name_ := public.warmth_link__club_title(i);
      perform set_config('warmth.club', '1', true);
      if not exists (select from public.warmth_mini_marks where item = i.id and kind = 'mine') then
        update public.warmth_mini_items set gone = true, title = '', data = '{}', vault = null, changed = clock_timestamp(), rev = coalesce(v, rev) where id = i.id;
      else
        update public.warmth_mini_items set vault = vault - m.pid::text, changed = clock_timestamp(), rev = coalesce(v, rev) where id = i.id;
        -- 被暫停發言的人收回、離開：換成別人給的名字會被當成他在寫字。換不了就先不換，不能因此收不回來；送出去的時候 mini_json 會再挑一次
        if name_ <> i.title then begin update public.warmth_mini_items set title = name_ where id = i.id; exception when raise_exception then null; end; end if;
      end if;
      perform set_config('warmth.club', was, true);
    end if;
    return null;
  end if;
  if tg_op = 'UPDATE' then if new.value -> 'n' = old.value -> 'n' then return null; end if; end if;
  a := case when tg_op = 'INSERT' then 0 else coalesce(public.warmth_link__club_num(old.value, 'n', 9999), 0) end;
  b := case when tg_op = 'DELETE' then 0 else coalesce(public.warmth_link__club_num(new.value, 'n', 9999), 0) end;
  select rev into v from public.warmth_mini_rooms where room_id = i.room_id;
  if a <> b then
    update public.warmth_mini_items c set rev = v where c.parent = i.id and c.kind in ('post', 'ep', 'say', 'scene') and not c.gone
      and coalesce(public.warmth_link__club_num(c.data, 'at', 9999), 0) > least(a, b) and coalesce(public.warmth_link__club_num(c.data, 'at', 9999), 0) <= greatest(a, b);
  end if;
  if i.app = 'library' and i.kind = 'plan' then perform public.warmth_link__club_finish(i, v); end if;
  if tg_op = 'DELETE' or pg_trigger_depth() > 1 then return null; end if;
  for x in select o.id, o.app, o.kind, o.data from public.warmth_mini_items o where o.room_id = i.room_id and o.id <> i.id and not o.gone and (o.app, o.kind) in (('talk', 'topic'), ('library', 'plan'), ('library', 'work'))
      and o.data ->> 'key' = i.data ->> 'key' and not (o.kind = 'plan' and o.state = 'done') loop
    if x.kind = 'work' then
      update public.warmth_mini_marks set value = value || jsonb_build_object('n', b) where item = x.id and kind = 'mine' and pid = m.pid and value ? 'of' and b <= (value ->> 'of')::integer;
    elsif x.kind = 'topic' then
      insert into public.warmth_mini_marks(item, pid, kind, value) values (x.id, m.pid, 'pass', new.value) on conflict (item, kind, pid) do update set value = excluded.value, at = clock_timestamp();
    else
      update public.warmth_mini_marks set value = jsonb_build_object('n', least(b, coalesce(public.warmth_link__club_num(x.data, 'of', 3000), b))), at = clock_timestamp() where item = x.id and kind = 'pass' and pid = m.pid;   -- 沒有參加的人不會被拉進去
    end if;
    if found then update public.warmth_mini_items set rev = v where id = x.id; end if;
  end loop;
  return null;
end $$;
drop trigger if exists warmth_club_marked on public.warmth_mini_marks;
create trigger warmth_club_marked after insert or update or delete on public.warmth_mini_marks for each row execute function public.warmth_link__club_marked();

/* ---------- 寫好之後 ---------- */
-- 同一個聊天室的同一個小程式只排一則推播：連寫十則安利、十個回覆，對方手機也只響一次。私聊裡關掉他的訊息的人不通知：不然改寫小程式就能讓對方一直響
create or replace function public.warmth_link__club_tell(p_room uuid, p_from uuid, p_ids uuid[], p_title text, p_body text, p_app text, p_item uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare ids uuid[];
begin
  select array_agg(distinct m.user_id) into ids from public.warmth_link_members m where m.room_id = p_room and m.user_id = any (p_ids) and m.user_id is distinct from p_from and not m.muted
    and not exists (select from public.warmth_link_blocks b where (b.user_id = m.user_id and b.blocked_id = p_from) or (b.user_id = p_from and b.blocked_id = m.user_id))
    and not exists (select from public.warmth_link_rooms r join public.warmth_link_friends f on f.user_id = m.user_id and f.friend_id = p_from and not f.messages_on where r.id = p_room and r.kind = 'direct');
  if ids is not null then perform public.warmth_link__push(ids, 'mini', p_title, p_body, '/link/mini/' || p_room || '/' || p_app || '/' || p_item, p_app || ':' || p_room); end if;
end $$;
create or replace function public.warmth_link__club_after() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare up public.warmth_mini_items; ids uuid[]; everyone uuid[]; who_ text;
begin
  if coalesce(current_setting('warmth.leave', true), '') = 'on' then return null; end if;                 -- 有人註銷：該留的、該拿掉的都在 club_leave
  if tg_op = 'UPDATE' and new.gone is distinct from old.gone then
    if new.parent is null then return null; end if;
    select * into up from public.warmth_mini_items where id = new.parent;                                 -- 整串一起刪、一起復原的，這時候上面那一層也已經改好了
    if not new.gone then
      if up.gone then raise exception 'LINK_GONE: 上一層已經不在了'; end if;
      if new.app = 'swap' and new.kind = 'pick' then perform public.warmth_link__club_opened(up, new.rev);
      elsif new.app = 'swap' and new.kind = 'note' then perform public.warmth_link__club_finish(x, new.rev) from public.warmth_mini_items x where x.id = up.parent; end if;
    elsif up.gone then null;
    elsif new.app = 'swap' and new.kind = 'pick' then                                                     -- 打開之後不能刪掉重交；整輪一起刪可以
      if up.data ? 'open' then raise exception 'LINK_TOO_LATE: 已經打開了，片單不能再拿掉'; end if;
    elsif new.app = 'ranking' and new.kind = 'pick' then
      if up.state <> '' then raise exception 'LINK_TOO_LATE: 開始投票之後，提名不能再拿掉'; end if;
    elsif new.app = 'ranking' and new.kind = 'ballot' then                                                -- 票數一變，就看得出他投給誰
      if public.warmth_link__mini_closed(up) then raise exception 'LINK_TOO_LATE: 已經揭曉了，不能再收回'; end if;
    elsif new.app = 'faq' and new.kind = 'reply' and up.data ->> 'ok' = new.id::text then                 -- 採用的回答不見了：回到還沒解決
      perform set_config('warmth.club', '1', true);
      update public.warmth_mini_items set data = data - 'ok', state = '', rev = new.rev, ver = ver + 1, changed = clock_timestamp() where id = up.id;
      perform set_config('warmth.club', '', true);
    end if;
    return null;
  end if;
  if new.gone then return null; end if;
  if tg_op = 'UPDATE' then
    if new.app = 'ranking' and new.kind = 'year' and new.state is distinct from old.state and new.state in ('vote', 'done') then
      select array_agg(user_id) into everyone from public.warmth_link_members where room_id = new.room_id;
      perform public.warmth_link__club_tell(new.room_id, new.editor, everyone, '年度榜單', case new.state when 'vote' then '開始投票了' else '可以揭曉了' end, 'ranking', new.id);
    end if;
    return null;
  end if;
  who_ := public.warmth_link__name(new.author);
  if new.parent is not null then select * into up from public.warmth_mini_items where id = new.parent; end if;
  if new.app = 'talk' and new.kind = 'topic' then
    insert into public.warmth_mini_marks(item, pid, kind, value) select new.id, k.pid, 'pass', k.value from public.warmth_mini_items p join public.warmth_mini_marks k on k.item = p.id and k.kind = 'pass'
      where p.room_id = new.room_id and p.app = 'library' and p.kind = 'plan' and not p.gone and p.data ->> 'key' = new.data ->> 'key' order by k.at desc on conflict do nothing;
  elsif new.app = 'library' and new.kind = 'plan' then
    insert into public.warmth_mini_marks(item, pid, kind, value) values (new.id, new.author, 'pass', jsonb_build_object('n', coalesce(public.warmth_link__club_num(new.data, 'at', 3000), 0))) on conflict do nothing;
  elsif new.app = 'library' and new.kind = 'pitch' then
    if new.data ? 'to' then perform public.warmth_link__club_tell(new.room_id, new.author, public.warmth_link__club_ids(new.data -> 'to'), '安利', who_ || ' 推薦了一部作品給你', 'library', new.id); end if;
  elsif new.app = 'talk' and new.kind = 'post' and new.data ->> 're' is not null then
    perform public.warmth_link__club_tell(new.room_id, new.author, array(select author from public.warmth_mini_items where id = (new.data ->> 're')::uuid), '作品討論室', who_ || ' 回覆了你', 'talk', new.parent);
  elsif new.app = 'faq' and new.kind = 'reply' then
    perform public.warmth_link__club_tell(new.room_id, new.author, array[up.author], '問答區', who_ || ' 回答了你的問題', 'faq', new.parent);
  elsif new.app = 'swap' and new.kind = 'pick' then
    ids := public.warmth_link__club_ids(up.data -> 'who');
    if up.data ? 'open' then perform public.warmth_link__club_again(up.id, new.rev); end if;              -- 晚交的人，交了才看得到
    perform public.warmth_link__club_tell(new.room_id, new.author, ids, '交換片單', case when public.warmth_link__club_opened(up, new.rev) then '都交了，可以打開了' else who_ || ' 交好了' end, 'swap', up.id);
  elsif new.app = 'swap' and new.kind = 'note' then
    perform public.warmth_link__club_finish(x, new.rev) from public.warmth_mini_items x where x.id = up.parent;   -- 每個人都把收到的看完：這一輪完成
  end if;
  return null;
end $$;
drop trigger if exists warmth_club_after on public.warmth_mini_items;
create trigger warmth_club_after after insert or update on public.warmth_mini_items for each row when (new.app in ('library', 'talk', 'ranking', 'swap', 'faq')) execute function public.warmth_link__club_after();

/* ---------- 離開聊天室：分享過的一起收回，也不用再等他 ---------- */
-- 管理動作的開場，跟 20270413 的一樣，多一件事：先排小程式的寫入順序，再鎖聊天室。
-- 離開、移出成員會收回他分享的作品，那也要排小程式的順序；順序反過來的話，剛好有人在這裡的小程式寫東西，兩邊會互相等，資料庫只好砍掉其中一個
create or replace function public.warmth_link__desk(p_room uuid, p_me uuid, p_right text) returns public.warmth_link_rooms
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; top_ uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_me::text, 1));
  perform public.warmth_link__member(p_room, p_me);
  top_ := public.warmth_link__top_id(p_room);
  perform 1 from public.warmth_mini_rooms where room_id = top_ for update;
  select * into r from public.warmth_link_rooms where id = top_ for update;
  if r.kind is distinct from 'group' then raise exception 'LINK_BAD: 私聊沒有這些設定'; end if;
  perform public.warmth_link__member(top_, p_me);
  if p_right is not null then perform public.warmth_link__need(top_, p_me, p_right); end if;
  return r;
end $$;
create or replace function public.warmth_link__club_left() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare v bigint; r public.warmth_mini_items;
begin
  if not exists (select from public.warmth_link_rooms where id = old.room_id) then return null; end if;   -- 整個聊天室都要刪了
  if exists (select from public.warmth_mini_items i join public.warmth_mini_marks m on m.item = i.id where i.room_id = old.room_id and i.app = 'library' and i.kind = 'work' and m.pid = old.user_id and m.kind = 'mine') then
    v := public.warmth_link__mini_rev(old.room_id);
    delete from public.warmth_mini_marks m using public.warmth_mini_items i where i.id = m.item and i.room_id = old.room_id and i.app = 'library' and i.kind = 'work' and m.pid = old.user_id and m.kind = 'mine';
  end if;
  -- 不用再等他：只差他沒交的片單打開；只差他沒看完的補番、片單完成
  for r in select x.* from public.warmth_mini_items x where x.room_id = old.room_id and not x.gone and x.state <> 'done' and (x.app = 'swap' and x.kind = 'round' and x.data -> 'who' ? old.user_id::text
      or x.app = 'library' and x.kind = 'plan' and exists (select from public.warmth_mini_marks m where m.item = x.id and m.kind = 'pass' and m.pid = old.user_id)) loop
    if r.kind = 'round' and not r.data ? 'open' then
      if public.warmth_link__club_open(r) then v := coalesce(v, public.warmth_link__mini_rev(old.room_id)); perform public.warmth_link__club_opened(r, v); end if;
    elsif public.warmth_link__club_full(r) then v := coalesce(v, public.warmth_link__mini_rev(old.room_id)); perform public.warmth_link__club_finish(r, v); end if;
  end loop;
  if v is not null and coalesce(current_setting('warmth.leave', true), '') <> 'on' then perform public.warmth_link__mini_wake(old.room_id, old.user_id); end if;
  return null;
end $$;
drop trigger if exists warmth_club_left on public.warmth_link_members;
create trigger warmth_club_left after delete on public.warmth_link_members for each row execute function public.warmth_link__club_left();
-- 解除好友、封鎖也會離開那個私聊：一樣先排小程式、再鎖聊天室，最後才叫醒兩個人。
-- 順序反過來的話，對方只要一直傳訊息或寫小程式，就能讓我的「封鎖」一直失敗。註銷會先分批清掉私聊和好友（20270506），走別的順序，不管
create or replace function public.warmth_link__club_part() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare r uuid;
begin
  if coalesce(current_setting('warmth.leave', true), '') = 'on' or coalesce(current_setting('warmth.wakes', true), '') <> '' then return old; end if;
  select id into r from public.warmth_link_rooms where kind = 'direct' and a_id = least(old.user_id, old.friend_id) and b_id = greatest(old.user_id, old.friend_id);
  perform 1 from public.warmth_mini_rooms where room_id = r for update;
  perform 1 from public.warmth_link_rooms where id = r for update;
  perform 1 from public.warmth_link_members where room_id = r order by user_id for update;
  perform 1 from public.warmth_friend_pulse where pid in (old.user_id, old.friend_id) order by pid for update;
  return old;
end $$;
drop trigger if exists warmth_club_part on public.warmth_link_friends;
create trigger warmth_club_part before delete on public.warmth_link_friends for each row execute function public.warmth_link__club_part();

/* ---------- 有人註銷 ---------- */
-- 比 20270407 的 mini_leave 早一步（照名字排）。只管群組，私聊會整個刪掉。
--   別人已經用到的留著，只拿掉名字和他寫的字：打開過的片單、開始投票之後的提名、揭曉過的票（票數一變就看得出他投給誰）、還有別人在裡面的補番和討論室
--   其他的清空成「已刪除」，不直接刪列：別人手機裡存著的那一份，下次打開要收得到才會消失。
--   這裡不叫醒別人：叫醒會占住好友那一列，後面還要刪私聊，剛好有人在那裡傳訊息就會互相等
create or replace function public.warmth_link__club_leave() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare r uuid; v bigint; ids uuid[]; club text[] := array['library', 'talk', 'ranking', 'swap', 'faq'];
begin
  for r in select x.id from public.warmth_link_rooms x where x.kind = 'group' and x.id in (
      select room_id from public.warmth_mini_items where author = old.id and app = any (club) union select room_id from public.warmth_link_members where user_id = old.id
      union select i.room_id from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item where m.pid = old.id and i.app = any (club)) order by x.id loop
    continue when not exists (select from public.warmth_mini_items where room_id = r and app = any (club));
    v := public.warmth_link__mini_rev(r);
    update public.warmth_mini_items q set data = q.data - 'ok', state = '', editor = nullif(q.editor, old.id), rev = v, ver = q.ver + 1 from public.warmth_mini_items a
      where q.room_id = r and q.app = 'faq' and q.kind = 'ask' and q.author is distinct from old.id and not q.gone and a.parent = q.id and a.author = old.id and a.id::text = q.data ->> 'ok';
    update public.warmth_mini_items b set author = null, editor = null, data = b.data || jsonb_build_object('x', y.x), rev = v
      from (select z.id, gen_random_uuid() x from public.warmth_mini_items z where z.room_id = r and z.app = 'ranking' and z.kind = 'year' and not z.gone and public.warmth_link__mini_closed(z)) y
      where b.parent = y.id and b.kind = 'ballot' and b.author = old.id and not b.gone;
    for k in 1..2 loop   -- 先片單，再裝著片單的那一輪
      update public.warmth_mini_items p set author = null, editor = null, body = '', rev = v,
          data = p.data || jsonb_strip_nulls(jsonb_build_object('w', (select jsonb_agg(w - 'y' order by n) from jsonb_array_elements(case when jsonb_typeof(p.data -> 'w') = 'array' then p.data -> 'w' else '[]' end) with ordinality e(w, n) where jsonb_typeof(w) = 'object'), 'i', case when p.app = 'swap' and p.kind = 'pick' then array_position(public.warmth_link__club_ids(up.data -> 'who'), old.id) end))
        from public.warmth_mini_items p2 left join public.warmth_mini_items up on up.id = p2.parent
        where p.id = p2.id and p.room_id = r and p.app = any (club) and p.author = old.id and not p.gone and (exists (select from public.warmth_mini_items c where c.parent = p.id and not c.gone and c.author is distinct from old.id)
          or p.app = 'swap' and p.kind = 'pick' and public.warmth_link__club_open(up) or p.app = 'ranking' and p.kind = 'pick' and up.state <> ''
          or p.kind = 'plan' and exists (select from public.warmth_mini_marks m where m.item = p.id and m.kind = 'pass' and m.pid <> old.id));
    end loop;
    update public.warmth_mini_items set gone = true, title = '', body = '', data = '{}', state = '', slot = '', author = null, editor = null, changed = clock_timestamp(), rev = v where room_id = r and app = any (club) and author = old.id;
    ids := array(select distinct m.item from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item where m.pid = old.id and i.room_id = r and i.app = any (club));
    delete from public.warmth_mini_marks where pid = old.id and item = any (ids);
    -- 一筆只改一次（改過的 rev 已經是 v）：同一個交易裡改第二次，資料庫會回頭去鎖聊天室
    update public.warmth_mini_items set editor = nullif(editor, old.id), rev = v where room_id = r and app = any (club) and rev <> v and (editor = old.id or id = any (ids) and not gone);
  end loop;
  return old;
end $$;
drop trigger if exists warmth_club_leave on public.warmth_link_profiles;
create trigger warmth_club_leave before delete on public.warmth_link_profiles for each row execute function public.warmth_link__club_leave();

/* ---------- 給 App 用 ---------- */
-- 分享與收回。p_put：[{ k 比對鍵, t 名字, c 類別, s 狀態, n, of, r 評分 }]；p_off：[比對鍵…] 或 'all'。收回在解除好友之後也可以
create or replace function public.warmth_link_club_share(p_room uuid, p_put jsonb default '[]'::jsonb, p_off jsonb default '[]'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); putting boolean := jsonb_typeof(p_put) = 'array' and p_put <> '[]'::jsonb; rid uuid := public.warmth_link__mini_room(p_room, v_me, putting); v bigint; o jsonb; w uuid; key_ text; t_ text; n integer := 0; skip integer := 0; hold integer; whole integer; off_ text[]; ids uuid[];
begin
  if putting and (jsonb_array_length(p_put) > 300 or octet_length(p_put::text) > 300000) or jsonb_typeof(p_off) = 'array' and jsonb_array_length(p_off) > 2000 then raise exception 'LINK_TOO_BIG: 一次太多了，分幾批再試'; end if;
  perform public.warmth_link__hit(v_me, 'club', 60, interval '1 minute', '改得太快了，休息一下');
  if putting and to_regprocedure('public.warmth_link__need(uuid,uuid,text)') is not null and exists (select from public.warmth_link_rooms where id = rid and kind = 'group') then perform public.warmth_link__need(rid, v_me, 'mini'); end if;
  v := public.warmth_link__mini_rev(rid);
  if p_off = '"all"'::jsonb or (jsonb_typeof(p_off) = 'array' and p_off <> '[]'::jsonb) then
    -- 先找出是哪幾部再刪。寫成一句的話，資料庫可能每一部都把整張清單看一遍，要好幾秒，這段時間整個聊天室的小程式都在等
    if jsonb_typeof(p_off) = 'array' then off_ := array(select distinct x from jsonb_array_elements_text(p_off) x); end if;
    ids := array(select w.item from (select m.item, i.data ->> 'key' as k from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item where m.pid = v_me and m.kind = 'mine' and i.room_id = rid and i.app = 'library' and i.kind = 'work' offset 0) w where off_ is null or w.k in (select unnest(off_)));
    delete from public.warmth_mini_marks where pid = v_me and kind = 'mine' and item = any (ids);
  end if;
  if putting then
    select count(*) into hold from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item where i.room_id = rid and i.app = 'library' and i.kind = 'work' and m.kind = 'mine' and m.pid = v_me;
    perform set_config('warmth.club', '1', true);
    for o in select * from jsonb_array_elements(p_put) loop
      key_ := o ->> 'k'; t_ := public.warmth_link__line(case when jsonb_typeof(o -> 't') = 'string' then o ->> 't' end, 120);
      if coalesce(key_, '') !~ '^[wt]:' or char_length(key_) > 160 or t_ = '' then skip := skip + 1; continue; end if;
      begin
        perform public.warmth_link__safe(t_);
        select id into w from public.warmth_mini_items where room_id = rid and app = 'library' and kind = 'work' and not gone and data ? 'key' and data ->> 'key' = key_ limit 1;   -- 要寫 data ? 'key'，不然用不到索引
        if w is null or not exists (select from public.warmth_mini_marks where item = w and kind = 'mine' and pid = v_me) then
          if hold >= 1500 then skip := skip + 1; continue; end if; hold := hold + 1;
        end if;
        if w is null then
          perform public.warmth_link__not_muted(v_me);   -- 暫停發言的人：新的片名也是寫給大家看的字，這一部先跳過
          if whole is null then select count(*) into whole from public.warmth_mini_items where room_id = rid and app = 'library' and kind = 'work' and not gone; end if;   -- 整間鎖著，數一次就好
          if whole >= 5000 then skip := skip + 1; continue; end if;
          w := gen_random_uuid();   -- 不記是誰先分享的：他收回之後不能還看得出來
          insert into public.warmth_mini_items(id, room_id, app, kind, author, title, data, vault, rev) values (w, rid, 'library', 'work', null, t_, public.warmth_link__club_work(jsonb_build_object('key', key_, 'cat', o -> 'c')), jsonb_build_object(v_me, t_), v);
          insert into public.warmth_mini_marks(item, pid, kind, value) values (w, v_me, 'mine', o); whole := whole + 1;
        else
          update public.warmth_mini_items set rev = v, vault = coalesce(vault, '{}') || jsonb_build_object(v_me, t_) where id = w;
          insert into public.warmth_mini_marks(item, pid, kind, value) values (w, v_me, 'mine', o) on conflict (item, kind, pid) do update set value = excluded.value, at = clock_timestamp();
          update public.warmth_mini_items i set title = public.warmth_link__club_title(i) where i.id = w and i.title <> public.warmth_link__club_title(i);
        end if;
        n := n + 1;
      exception when raise_exception then
        if sqlerrm ~ '^LINK_(LIMIT|FULL):' then raise; end if;   -- 放滿了：整批停下來並說出原因，不能當成「跳過幾部」
        skip := skip + 1; end;
    end loop;
    perform set_config('warmth.club', '', true);
    insert into public.warmth_mini_apps(room_id, app, adder, pos) values (rid, 'library', v_me, (select count(*) from public.warmth_mini_apps where room_id = rid)) on conflict do nothing;
  end if;
  perform public.warmth_link__mini_wake(rid, v_me);
  return jsonb_build_object('n', n, 'skip', skip);
end $$;

-- 我自己要先看這一則（防劇透擋住的）。只對我打開這一則，別人不會知道
create or replace function public.warmth_link_club_peek(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); i public.warmth_mini_items;
begin
  select * into i from public.warmth_mini_items where id = p_id and not gone and app in ('talk', 'library');
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  perform public.warmth_link__mini_room(i.room_id, v_me);
  if exists (select from public.warmth_link_blocks where user_id = v_me and blocked_id = i.author) then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  if public.warmth_link__club_seal(i, v_me) = 'spoil' then insert into public.warmth_mini_marks(item, pid, kind) values (i.id, v_me, 'peek') on conflict do nothing; end if;
  return jsonb_build_object('item', public.warmth_link__mini_json(i, v_me));
end $$;

-- 年度榜單的總票數。揭曉之前誰都拿不到，開榜單的人也一樣；揭曉之後也不說誰投給誰
create or replace function public.warmth_link_club_result(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); i public.warmth_mini_items;
begin
  select * into i from public.warmth_mini_items where id = p_id and app = 'ranking' and kind = 'year' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  perform public.warmth_link__mini_room(i.room_id, v_me);
  if not public.warmth_link__mini_closed(i) then raise exception 'LINK_TOO_SOON: 還沒揭曉，誰都看不到票數'; end if;
  -- 一個人一個獎項只算一票（最後留下的那一張）。註銷的人的票沒有名字，用 x 分開算
  return (with b as (select distinct on (z.slot, z.who) z.* from (select slot, coalesce(author::text, data ->> 'x', id::text) who, data ->> 'v' v, made from public.warmth_mini_items where parent = i.id and kind = 'ballot' and not gone and data ? 'v') z order by z.slot, z.who, z.made desc)
    select jsonb_build_object('voters', (select count(distinct who) from b), 'awards', (select coalesce(jsonb_object_agg(slot, t), '{}'::jsonb) from (select slot, jsonb_object_agg(v, c) t from (select slot, v, count(*) c from b group by 1, 2) q group by slot) y)));
end $$;

/* ---------- 匯出 ---------- */
create or replace function public.warmth_link__export_club(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'room', room_id, 'app', app, 'kind', kind, 'parent', parent, 'title', title, 'body', body, 'data', data, 'at', made) order by made), '[]'::jsonb)
      from public.warmth_link__mini_wrote(p_me, array['library', 'talk', 'ranking', 'swap', 'faq'])),
    'shared', (select coalesce(jsonb_agg(jsonb_build_object('room', i.room_id, 'title', case when m.kind = 'mine' then coalesce(i.vault ->> p_me::text, i.title) else i.title end, 'value', m.value, 'at', m.at) order by m.at), '[]'::jsonb)
      from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item where m.pid = p_me and m.kind in ('mine', 'pass', 'take') and i.app in ('library', 'talk') and not i.gone and public.warmth_link__mini_seen(p_me, i, m.at)))
$$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__club_num', 'warmth_link__club_ids', 'warmth_link__club_work', 'warmth_link__club_pace', 'warmth_link__club_here',
    'warmth_link__club_open', 'warmth_link__club_turn', 'warmth_link__club_opened', 'warmth_link__club_again', 'warmth_link__club_full',
    'warmth_link__club_finish', 'warmth_link__club_title', 'warmth_link__club_seal', 'warmth_link__mini_seal', 'warmth_link__mini_json',
    'warmth_link__club_back', 'warmth_link__club_guard', 'warmth_link__club_mark', 'warmth_link__club_marked', 'warmth_link__club_tell',
    'warmth_link__club_after', 'warmth_link__desk', 'warmth_link__club_left', 'warmth_link__club_part', 'warmth_link__club_leave',
    'warmth_link_club_share', 'warmth_link_club_peek', 'warmth_link_club_result', 'warmth_link__export_club']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

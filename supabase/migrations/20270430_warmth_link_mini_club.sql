-- ANGEL CLUB：共同坑單、作品討論室、年度榜單、交換片單、問答區的伺服器規則。
-- 資料都在 20270407 的 warmth_mini_items，這裡只補這五個小程式才需要的事，一定要成立的有：
--   共同坑單  每個人分享的那幾部是自己的標記（mine），收回就刪掉；沒有人分享的作品整筆清空。解除好友、離開聊天之後也收得回來
--   防劇透    內容有 data.at（看到第幾集才適合看）的，進度（標記 pass）還沒到的人，伺服器不送出內容，只說「有一則、在第幾集」
--             要先看的人自己按（warmth_link_club_peek），只對他打開那一則
--   年度榜單  誰投給誰永遠不送出；總票數要到揭曉之後才拿得到（warmth_link_club_result）；揭曉之後不能再改票、不能再延期
--   交換片單  說好的人都交了才一起打開；打開之後不能改、不能刪掉重交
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
-- 交換片單：說好的人裡，還在這個聊天室的都交了
create or replace function public.warmth_link__club_open(r public.warmth_mini_items) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) > 0 and bool_and(exists (select from public.warmth_mini_items x where x.parent = r.id and x.app = 'swap' and x.kind = 'pick' and x.author = w.p and not x.gone))
    from unnest(public.warmth_link__club_ids(r.data -> 'who')) w(p)
   where exists (select from public.warmth_link_members m where m.room_id = r.room_id and m.user_id = w.p)
      or exists (select from public.warmth_mini_items x where x.parent = r.id and x.kind = 'pick' and x.author = w.p and not x.gone)
$$;
-- 這幾種內容現在為什麼還不能看：spoil 超過我的進度、kept 選票（永遠不送出）、both 還沒交齊；看得到就回 null
create or replace function public.warmth_link__club_seal(i public.warmth_mini_items, p_me uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_at integer; r public.warmth_mini_items;
begin
  if i.author = p_me then return null; end if;
  if i.app = 'ranking' then return case when i.kind = 'ballot' then 'kept' end; end if;
  if i.app = 'swap' then
    if i.kind <> 'pick' then return null; end if;
    select * into r from public.warmth_mini_items where id = i.parent;
    return case when public.warmth_link__club_open(r) then null else 'both' end;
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
  return case when p.id is not null and public.warmth_link__mini_closed(p) then null
    when exists (select from public.warmth_mini_items x where x.room_id = i.room_id and x.app = i.app and x.kind = i.kind and x.author = p_me
      and x.parent is not distinct from i.parent and x.slot = i.slot and not x.gone) then null else 'both' end;
end $$;

-- 跟 20270420 的一樣，多兩件事：被進度擋住的只說「第幾集」；這五個小程式裡，我封鎖的人留的標記不給我
create or replace function public.warmth_link__mini_json(i public.warmth_mini_items, p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare seal text := public.warmth_link__mini_seal(i, p_me); pol jsonb; open_ jsonb := '[]'; hush jsonb := '{}'; k text; m jsonb; club boolean := i.app in ('library', 'talk', 'ranking', 'swap', 'faq');
begin
  if i.gone then return jsonb_build_object('id', i.id, 'app', i.app, 'kind', i.kind, 'rev', i.rev, 'gone', true); end if;
  select marks into pol from public.warmth_mini_kinds where app = i.app and kind = i.kind;
  for k, m in select * from jsonb_each(pol) loop
    if public.warmth_link__mini_secret(i, m) then
      hush := hush || jsonb_build_object(k, (select jsonb_build_object('n', count(*), 'mine', (select value from public.warmth_mini_marks where item = i.id and kind = k and pid = p_me),
          'tally', case when m ->> 'secret' <> 'late' then (select coalesce(jsonb_object_agg(o, c), '{}'::jsonb) from (
              select o, count(*) c from public.warmth_mini_marks v cross join lateral jsonb_array_elements_text(case when jsonb_typeof(v.value -> 'o') = 'array' then v.value -> 'o' else '[]'::jsonb end) o
              where v.item = i.id and v.kind = k group by o) t) end) from public.warmth_mini_marks where item = i.id and kind = k));
    else
      open_ := open_ || (select coalesce(jsonb_agg(jsonb_build_object('p', pid, 'k', kind, 'v', value, 'at', at) order by at), '[]'::jsonb) from public.warmth_mini_marks
        where item = i.id and kind = k and (seal is null or pid = p_me)
          and not (club and exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = pid)));
    end if;
  end loop;
  return jsonb_strip_nulls(jsonb_build_object('id', i.id, 'app', i.app, 'kind', i.kind, 'author', i.author, 'parent', i.parent, 'slot', nullif(i.slot, ''),
      'state', nullif(i.state, ''), 'due', i.due, 'opens', i.opens, 'duty', i.duty, 'editor', i.editor, 'sealed', seal))
    || jsonb_build_object('pos', i.pos, 'rev', i.rev, 'ver', i.ver, 'made', i.made, 'changed', i.changed, 'marks', open_,
      'title', case when seal is null or seal = 'until' then i.title else '' end,
      'body', case when seal is null then i.body else '' end,
      'data', case when seal is null then i.data when seal = 'until' then jsonb_strip_nulls(jsonb_build_object('wax', i.data -> 'wax', 'to', i.data -> 'to'))
        when seal = 'spoil' then jsonb_build_object('at', i.data -> 'at') else '{}'::jsonb end)
    || case when hush = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('hush', hush) end
    || case when i.vault is not null and i.state = 'done' then jsonb_build_object('vault', i.vault) else '{}'::jsonb end;
end $$;

/* ---------- 每一種內容的檢查 ---------- */
create or replace function public.warmth_link__club_guard() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare fresh boolean := tg_op = 'INSERT'; up public.warmth_mini_items; o jsonb; n integer; ids uuid[]; sys boolean := coalesce(current_setting('warmth.club', true), '') = '1';
begin
  if not fresh and (new.title, new.body, new.data, new.state, new.slot, new.parent, new.gone) is not distinct from (old.title, old.body, old.data, old.state, old.slot, old.parent, old.gone) then return new; end if;
  if not fresh and new.author is distinct from old.author then return new; end if;                       -- 作者註銷
  if new.app = 'library' and new.kind = 'work' and not sys then raise exception 'LINK_FORBIDDEN: 這裡的作品來自大家分享的坑單，要改請改自己的坑單'; end if;
  if not fresh and new.gone is distinct from old.gone then
    if new.app = 'ranking' and new.kind = 'ballot' and not new.gone and exists (select from public.warmth_mini_items p where p.id = new.parent and public.warmth_link__mini_closed(p)) then raise exception 'LINK_TOO_LATE: 已經揭曉了'; end if;
    return new;
  end if;
  if sys then return new; end if;
  if not fresh and (new.slot, new.parent) is distinct from (old.slot, old.parent) then raise exception 'LINK_BAD: 這個不能搬到別的地方'; end if;
  if new.parent is not null then select * into up from public.warmth_mini_items where id = new.parent; end if;

  if new.app = 'library' and new.kind = 'pitch' then
    if new.title = '' or btrim(new.body) = '' then raise exception 'LINK_BAD: 選一部作品，寫下理由'; end if;
    if new.data ? 'to' then
      ids := public.warmth_link__club_ids(new.data -> 'to');
      if ids is null or cardinality(ids) not between 1 and 30 or new.author = any (ids)
        or (fresh and exists (select from unnest(ids) p where not exists (select from public.warmth_link_members m where m.room_id = new.room_id and m.user_id = p))) then raise exception 'LINK_BAD: 選一下要推薦給誰'; end if;
    end if;

  elsif new.app = 'library' and new.kind = 'plan' then
    if new.title = '' or coalesce(new.data ->> 'key', '') = '' then raise exception 'LINK_BAD: 先選一部作品'; end if;
    if coalesce(public.warmth_link__club_num(new.data, 'of', 3000), 0) < 1 then raise exception 'LINK_BAD: 填一下總共幾集'; end if;
    if not fresh and old.author is distinct from new.editor and not public.warmth_link__lead(new.room_id, new.editor)
      and ((new.title, new.body, new.data - 'pace') is distinct from (old.title, old.body, old.data - 'pace') or new.state is distinct from old.state) then raise exception 'LINK_FORBIDDEN: 只有開這一次的人或管理者可以改'; end if;
    if new.state not in ('', 'done') then new.state := ''; end if;
    if new.state = 'done' then
      if fresh or old.state <> 'done' then new.data := new.data || jsonb_build_object('done', to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD')); end if;
    else new.data := new.data - 'done'; end if;

  elsif new.kind in ('say', 'scene') and new.app = 'library' then
    if up.id is null or up.kind <> 'plan' then raise exception 'LINK_BAD: 找不到這一次補番'; end if;
    if btrim(new.body) = '' then raise exception 'LINK_BAD: 還沒寫內容'; end if;
    new.title := '';                                                                                      -- 標題會跟著卡片發出去，內容一律放 body
    new.data := jsonb_strip_nulls(jsonb_build_object('at', nullif(public.warmth_link__club_num(new.data, 'at', 9999), 0), 'end', case when new.data ->> 'end' = 'true' then true end));

  elsif new.app = 'talk' and new.kind = 'topic' then
    if new.title = '' or coalesce(new.data ->> 'key', '') = '' then raise exception 'LINK_BAD: 先選一部作品'; end if;
    if (fresh or new.data ->> 'key' is distinct from old.data ->> 'key') and exists (select from public.warmth_mini_items x where x.room_id = new.room_id and x.app = 'talk' and x.kind = 'topic' and not x.gone and x.id <> new.id and x.data ->> 'key' = new.data ->> 'key') then
      raise exception 'LINK_ALREADY: 這部作品已經有討論室了'; end if;

  elsif new.app = 'talk' and new.kind = 'ep' then
    if up.id is null or up.kind <> 'topic' or new.slot !~ '^[1-9][0-9]{0,3}$' then raise exception 'LINK_BAD: 找不到這一集'; end if;
    if fresh and exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'ep' and x.slot = new.slot and not x.gone) then raise exception 'LINK_ALREADY: 這一集已經有標題了'; end if;
    if btrim(new.body) = '' then raise exception 'LINK_BAD: 還沒寫標題'; end if;
    if not fresh and public.warmth_link__club_seal(old, new.editor) is not null then raise exception 'LINK_FORBIDDEN: 看到這一集之後才能改'; end if;
    new.title := ''; new.data := jsonb_build_object('at', new.slot::integer);

  elsif new.app = 'talk' and new.kind = 'post' then
    if up.id is null or up.kind <> 'topic' then raise exception 'LINK_BAD: 找不到這個討論室'; end if;
    if btrim(new.body) = '' then raise exception 'LINK_BAD: 還沒寫內容'; end if;
    n := coalesce(public.warmth_link__club_num(new.data, 'at', 9999), 0); o := null;
    if new.data ->> 're' is not null then
      ids := public.warmth_link__club_ids(jsonb_build_array(new.data -> 're'));
      select coalesce(public.warmth_link__club_num(x.data, 'at', 9999), 0) into n from public.warmth_mini_items x where x.id = ids[1] and x.parent = new.parent and x.kind = 'post';
      if n is null then raise exception 'LINK_GONE: 要回覆的那一則不在了'; end if;
      n := greatest(n, coalesce(public.warmth_link__club_num(new.data, 'at', 9999), 0));                  -- 回覆不能比原本的先被看到
    end if;
    new.title := '';
    new.data := jsonb_strip_nulls(jsonb_build_object('at', nullif(n, 0), 're', new.data -> 're', 't', case when new.data ->> 't' = 'review' then 'review' end, 'r', case when new.data ->> 't' = 'review' then public.warmth_link__club_num(new.data, 'r', 100) end));

  elsif new.app = 'swap' and new.kind = 'round' then
    ids := public.warmth_link__club_ids(new.data -> 'who'); n := public.warmth_link__club_num(new.data, 'n', 5);
    if not fresh and exists (select from public.warmth_mini_items x where x.parent = new.id and x.kind = 'pick' and not x.gone) and (new.data -> 'who', new.data -> 'n') is distinct from (old.data -> 'who', old.data -> 'n') then
      raise exception 'LINK_TOO_LATE: 已經有人交了，不能再換人或改數量'; end if;
    if coalesce(n, 0) < 1 or ids is null or cardinality(ids) not between 2 and 8 or (select count(distinct p) from unnest(ids) p) <> cardinality(ids)
      or (fresh and exists (select from unnest(ids) p where not exists (select from public.warmth_link_members m where m.room_id = new.room_id and m.user_id = p))) then raise exception 'LINK_BAD: 選好要交換的人和數量'; end if;
    new.state := case when fresh then '' else old.state end;                                              -- 完成由伺服器算
    new.data := case when fresh or not old.data ? 'done' then new.data - 'done' else new.data || jsonb_build_object('done', old.data -> 'done') end;

  elsif new.app = 'swap' and new.kind = 'pick' then
    ids := public.warmth_link__club_ids(up.data -> 'who');
    if up.id is null or up.kind <> 'round' or not (new.author = any (ids)) or new.slot <> '' then raise exception 'LINK_FORBIDDEN: 這一次沒有你'; end if;
    if not fresh and public.warmth_link__club_open(up) then raise exception 'LINK_TOO_LATE: 已經打開了，片單不能再改'; end if;
    n := (up.data ->> 'n')::integer; new.title := '';
    if jsonb_typeof(new.data -> 'w') is distinct from 'array' or jsonb_array_length(new.data -> 'w') <> n then raise exception 'LINK_BAD: 要選滿 % 部', n; end if;
    for o in select * from jsonb_array_elements(new.data -> 'w') loop
      if jsonb_typeof(o) <> 'object' or char_length(btrim(coalesce(o ->> 't', ''))) not between 1 and 120 or char_length(coalesce(o ->> 'y', '')) > 200 then raise exception 'LINK_BAD: 有一部沒寫完整'; end if;
    end loop;
    perform public.warmth_link__safe((new.data -> 'w')::text);

  elsif new.app = 'swap' and new.kind = 'note' then
    if up.id is null or up.kind <> 'pick' or public.warmth_link__club_seal(up, new.author) is not null or up.author = new.author then raise exception 'LINK_FORBIDDEN: 還不能打開'; end if;
    if new.slot !~ '^[0-9]$' or new.slot::integer >= jsonb_array_length(up.data -> 'w') then raise exception 'LINK_BAD: 找不到這一部'; end if;
    select public.warmth_link__club_ids(r.data -> 'who') into ids from public.warmth_mini_items r where r.id = up.parent;
    n := array_position(ids, up.author);
    if ids[n % cardinality(ids) + 1] is distinct from new.author then raise exception 'LINK_FORBIDDEN: 這一份是給別人的'; end if;
    if fresh and exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'note' and x.slot = new.slot and x.author = new.author and not x.gone) then raise exception 'LINK_ALREADY: 這一部你已經寫過了'; end if;
    new.title := ''; new.data := jsonb_strip_nulls(jsonb_build_object('r', public.warmth_link__club_num(new.data, 'r', 100)));

  elsif new.app = 'ranking' and new.kind = 'year' then
    if not fresh and public.warmth_link__mini_closed(old) then
      if (new.data, new.title) is distinct from (old.data, old.title) or new.state <> 'done' then raise exception 'LINK_TOO_LATE: 已經揭曉了，不能再改'; end if;
      return new;
    end if;
    if fresh then new.state := ''; end if;
    if new.state not in ('', 'vote', 'done') then raise exception 'LINK_BAD: 沒有這個步驟'; end if;
    if not fresh and old.state = '' and new.state = 'done' then raise exception 'LINK_BAD: 要先投票才能揭曉'; end if;
    if not fresh and old.state = 'vote' and new.state = '' and exists (select from public.warmth_mini_items where parent = new.id and kind = 'ballot' and not gone) then raise exception 'LINK_TOO_LATE: 已經有人投票了，不能回到提名'; end if;
    if new.title = '' or jsonb_typeof(new.data -> 'awards') is distinct from 'array' or jsonb_array_length(new.data -> 'awards') not between 1 and 20 then raise exception 'LINK_BAD: 至少要有一個獎項'; end if;
    for o in select * from jsonb_array_elements(new.data -> 'awards') loop
      if coalesce(o ->> 'id', '') !~ '^[a-z0-9]{1,12}$' or char_length(btrim(coalesce(o ->> 'n', ''))) not between 1 and 20 then raise exception 'LINK_BAD: 有一個獎項沒寫名字'; end if;
    end loop;
    if (select count(distinct x ->> 'id') from jsonb_array_elements(new.data -> 'awards') x) <> jsonb_array_length(new.data -> 'awards') then raise exception 'LINK_BAD: 獎項重複了'; end if;
    if not fresh and old.state = 'vote' and new.data -> 'awards' is distinct from old.data -> 'awards' then raise exception 'LINK_TOO_LATE: 開始投票之後，獎項不能再改'; end if;
    if new.state = '' then new.data := new.data - 'until';
    elsif new.state = 'vote' and new.data ? 'until' and (fresh or new.data -> 'until' is distinct from old.data -> 'until') then
      begin if (new.data ->> 'until')::timestamptz <= now() or (new.data ->> 'until')::timestamptz > now() + interval '400 days' then raise exception 'x'; end if;
      exception when others then raise exception 'LINK_BAD: 截止時間要在未來'; end;
    end if;
    if new.state = 'vote' and not exists (select from public.warmth_mini_items where parent = new.id and kind = 'pick' and not gone) then raise exception 'LINK_BAD: 還沒有人提名'; end if;
    perform public.warmth_link__safe((new.data -> 'awards')::text);

  elsif new.app = 'ranking' and new.kind = 'pick' then
    if up.id is null or up.kind <> 'year' then raise exception 'LINK_BAD: 找不到這份榜單'; end if;
    if up.state <> '' then raise exception 'LINK_TOO_LATE: 提名已經結束了'; end if;
    if new.title = '' then raise exception 'LINK_BAD: 還沒寫提名'; end if;
    if not exists (select from jsonb_array_elements(up.data -> 'awards') x where x ->> 'id' = new.slot) then raise exception 'LINK_BAD: 沒有這個獎項'; end if;
    if exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'pick' and x.slot = new.slot and x.id <> new.id and not x.gone and lower(x.title) = lower(new.title) and coalesce(x.data ->> 'from', '') = coalesce(new.data ->> 'from', '')) then raise exception 'LINK_ALREADY: 已經有人提名了'; end if;
    if fresh and (select count(*) from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'pick' and x.slot = new.slot and x.author = new.author and not x.gone) >= 5 then raise exception 'LINK_LIMIT: 一個獎項每人最多提 5 個'; end if;

  elsif new.app = 'ranking' and new.kind = 'ballot' then
    if up.id is null or up.kind <> 'year' then raise exception 'LINK_BAD: 找不到這份榜單'; end if;
    if public.warmth_link__mini_closed(up) then raise exception 'LINK_TOO_LATE: 已經截止了'; end if;
    if up.state <> 'vote' then raise exception 'LINK_TOO_SOON: 還沒開始投票'; end if;
    ids := public.warmth_link__club_ids(jsonb_build_array(new.data -> 'v'));
    if ids is null or not exists (select from public.warmth_mini_items x where x.id = ids[1] and x.parent = new.parent and x.kind = 'pick' and x.slot = new.slot and not x.gone) then raise exception 'LINK_BAD: 這個提名不在了，重新整理一下'; end if;
    new.title := ''; new.body := ''; new.data := jsonb_build_object('v', new.data -> 'v');

  elsif new.app = 'faq' and new.kind = 'ask' then
    if new.title = '' then raise exception 'LINK_BAD: 先寫問題'; end if;
    if new.data -> 'pin' is distinct from (case when fresh then null else old.data -> 'pin' end) and not public.warmth_link__lead(new.room_id, new.editor) then raise exception 'LINK_FORBIDDEN: 只有管理者可以置頂'; end if;
    if new.data ->> 'ok' is not null and (fresh or new.data -> 'ok' is distinct from old.data -> 'ok') then
      ids := public.warmth_link__club_ids(jsonb_build_array(new.data -> 'ok'));
      if ids is null or not exists (select from public.warmth_mini_items x where x.id = ids[1] and x.parent = new.id and x.kind = 'reply' and not x.gone) then raise exception 'LINK_GONE: 這個回答不在了'; end if;
    end if;
    new.state := case when new.data ->> 'ok' is not null then 'done' else '' end;
  elsif new.app = 'faq' and new.kind = 'reply' then
    if up.id is null or up.kind <> 'ask' then raise exception 'LINK_BAD: 找不到這個問題'; end if;
    if btrim(new.body) = '' then raise exception 'LINK_BAD: 還沒寫內容'; end if;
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
  end if;
  return new;
end $$;
drop trigger if exists warmth_club_mark on public.warmth_mini_marks;
create trigger warmth_club_mark before insert or update on public.warmth_mini_marks for each row execute function public.warmth_link__club_mark();

-- 進度變了：剛好跨過去的內容重新送一次；同一部作品在補番、討論室的進度一起動。大家都看完了，這一次就完成
create or replace function public.warmth_link__club_marked() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare i public.warmth_mini_items; m public.warmth_mini_marks := coalesce(new, old); v bigint; a integer; b integer; x record;
begin
  if m.kind not in ('mine', 'pass') then return null; end if;
  select * into i from public.warmth_mini_items where id = m.item;
  if i.id is null or i.app not in ('library', 'talk') then return null; end if;
  if tg_op = 'DELETE' and not exists (select from public.warmth_link_rooms where id = i.room_id) then return null; end if;   -- 整個聊天室都要刪了（帳號註銷、解散）
  if m.kind = 'mine' then
    if tg_op = 'DELETE' and i.kind = 'work' and not i.gone and not exists (select from public.warmth_mini_marks where item = i.id and kind = 'mine') then
      perform set_config('warmth.club', '1', true);
      update public.warmth_mini_items set gone = true, title = '', data = '{}', changed = clock_timestamp(), rev = public.warmth_link__mini_rev(i.room_id) where id = i.id;
      perform set_config('warmth.club', '', true);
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
  if tg_op = 'DELETE' then return null; end if;
  if i.app = 'library' and i.kind = 'plan' and i.state = '' and b >= coalesce(public.warmth_link__club_num(i.data, 'of', 3000), 9999)
    and (select count(*) >= 2 and bool_and(coalesce(public.warmth_link__club_num(value, 'n', 9999), 0) >= (i.data ->> 'of')::integer) from public.warmth_mini_marks where item = i.id and kind = 'pass') then
    perform set_config('warmth.club', '1', true);
    update public.warmth_mini_items set state = 'done', data = data || jsonb_build_object('done', to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD')), rev = v, ver = ver + 1, changed = clock_timestamp() where id = i.id;
    perform set_config('warmth.club', '', true);
  end if;
  if pg_trigger_depth() > 1 then return null; end if;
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
create or replace function public.warmth_link__club_tell(p_room uuid, p_from uuid, p_ids uuid[], p_title text, p_body text, p_app text, p_item uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare ids uuid[];
begin
  select array_agg(distinct m.user_id) into ids from public.warmth_link_members m where m.room_id = p_room and m.user_id = any (p_ids) and m.user_id is distinct from p_from and not m.muted
    and not exists (select from public.warmth_link_blocks b where (b.user_id = m.user_id and b.blocked_id = p_from) or (b.user_id = p_from and b.blocked_id = m.user_id));
  if ids is not null then perform public.warmth_link__push(ids, 'mini', p_title, p_body, '/link/mini/' || p_room || '/' || p_app || '/' || p_item, p_app || ':' || p_item); end if;
end $$;
create or replace function public.warmth_link__club_after() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare up public.warmth_mini_items; r public.warmth_mini_items; ids uuid[]; everyone uuid[]; who_ text := public.warmth_link__name(new.author);
begin
  if new.app = 'swap' and new.kind = 'pick' and new.gone then     -- 打開之後不能刪掉重交；整輪一起刪可以
    if tg_op = 'UPDATE' and not old.gone then
      select * into up from public.warmth_mini_items where id = new.parent;
      if not up.gone and not exists (select from unnest(public.warmth_link__club_ids(up.data -> 'who')) w(p) where w.p <> new.author and exists (select from public.warmth_link_members m where m.room_id = up.room_id and m.user_id = w.p)
          and not exists (select from public.warmth_mini_items x where x.parent = up.id and x.kind = 'pick' and x.author = w.p and not x.gone)) then raise exception 'LINK_TOO_LATE: 已經打開了，片單不能再拿掉'; end if;
    end if;
    return null;
  end if;
  if new.gone then
    if new.app = 'ranking' and new.kind = 'pick' and tg_op = 'UPDATE' and not old.gone and exists (select from public.warmth_mini_items where id = new.parent and state <> '' and not gone) then raise exception 'LINK_TOO_LATE: 開始投票之後，提名不能再拿掉'; end if;
    return null;
  end if;
  if tg_op = 'UPDATE' then
    if new.app = 'ranking' and new.kind = 'year' and new.state is distinct from old.state and new.state in ('vote', 'done') then
      select array_agg(user_id) into everyone from public.warmth_link_members where room_id = new.room_id;
      perform public.warmth_link__club_tell(new.room_id, new.editor, everyone, '年度榜單', case new.state when 'vote' then '開始投票了' else '可以揭曉了' end, 'ranking', new.id);
    end if;
    return null;
  end if;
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
    perform public.warmth_link__club_tell(new.room_id, new.author, ids, '交換片單', case when public.warmth_link__club_open(up) then '都交了，可以打開了' else who_ || ' 交好了' end, 'swap', up.id);
  elsif new.app = 'swap' and new.kind = 'note' then
    -- 每個人都把收到的看完：這一輪完成
    select * into r from public.warmth_mini_items where id = up.parent;
    if r.state <> 'done' and (select count(*) from public.warmth_mini_items p join public.warmth_mini_items q on q.parent = p.id and q.kind = 'note' and not q.gone where p.parent = r.id and p.kind = 'pick' and not p.gone)
        >= (select count(*) from public.warmth_mini_items p where p.parent = r.id and p.kind = 'pick' and not p.gone) * (r.data ->> 'n')::integer then
      perform set_config('warmth.club', '1', true);
      update public.warmth_mini_items set state = 'done', data = data || jsonb_build_object('done', to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD')), rev = new.rev, ver = ver + 1, changed = clock_timestamp() where id = r.id;
      perform set_config('warmth.club', '', true);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists warmth_club_after on public.warmth_mini_items;
create trigger warmth_club_after after insert or update on public.warmth_mini_items for each row when (new.app in ('library', 'talk', 'ranking', 'swap', 'faq')) execute function public.warmth_link__club_after();

/* ---------- 離開聊天室：分享過的一起收回 ---------- */
create or replace function public.warmth_link__club_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from public.warmth_link_rooms where id = old.room_id) then return null; end if;   -- 整個聊天室都要刪了
  if exists (select from public.warmth_mini_items i join public.warmth_mini_marks m on m.item = i.id where i.room_id = old.room_id and i.app = 'library' and i.kind = 'work' and m.pid = old.user_id and m.kind = 'mine') then
    update public.warmth_mini_items i set rev = v.rev from (select public.warmth_link__mini_rev(old.room_id) rev) v where i.room_id = old.room_id and i.app = 'library' and i.kind = 'work' and not i.gone
      and exists (select from public.warmth_mini_marks m where m.item = i.id and m.pid = old.user_id and m.kind = 'mine');
    delete from public.warmth_mini_marks m using public.warmth_mini_items i where i.id = m.item and i.room_id = old.room_id and i.app = 'library' and i.kind = 'work' and m.pid = old.user_id and m.kind = 'mine';
    perform public.warmth_link__mini_wake(old.room_id, old.user_id);
  end if;
  return null;
end $$;
drop trigger if exists warmth_club_left on public.warmth_link_members;
create trigger warmth_club_left after delete on public.warmth_link_members for each row execute function public.warmth_link__club_left();

/* ---------- 給 App 用 ---------- */
-- 分享與收回。p_put：[{ k 比對鍵, t 名字, c 類別, s 狀態, n, of, r 評分 }]；p_off：[比對鍵…] 或 'all'。收回在解除好友之後也可以
create or replace function public.warmth_link_club_share(p_room uuid, p_put jsonb default '[]'::jsonb, p_off jsonb default '[]'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); putting boolean := jsonb_typeof(p_put) = 'array' and p_put <> '[]'::jsonb; rid uuid := public.warmth_link__mini_room(p_room, v_me, putting); v bigint; o jsonb; w uuid; key_ text; t_ text; n integer := 0; skip integer := 0; hold integer;
begin
  if putting and (jsonb_array_length(p_put) > 300 or octet_length(p_put::text) > 300000) then raise exception 'LINK_TOO_BIG: 一次太多了，分幾批再試'; end if;
  perform public.warmth_link__hit(v_me, 'club', 60, interval '1 minute', '改得太快了，休息一下');
  if putting and to_regprocedure('public.warmth_link__need(uuid,uuid,text)') is not null and exists (select from public.warmth_link_rooms where id = rid and kind = 'group') then perform public.warmth_link__need(rid, v_me, 'mini'); end if;
  v := public.warmth_link__mini_rev(rid);
  if p_off = '"all"'::jsonb or (jsonb_typeof(p_off) = 'array' and p_off <> '[]'::jsonb) then
    update public.warmth_mini_items i set rev = v where i.room_id = rid and i.app = 'library' and i.kind = 'work' and not i.gone and (p_off = '"all"'::jsonb or p_off ? (i.data ->> 'key'))
      and exists (select from public.warmth_mini_marks m where m.item = i.id and m.kind = 'mine' and m.pid = v_me);
    delete from public.warmth_mini_marks m using public.warmth_mini_items i where i.id = m.item and i.room_id = rid and i.app = 'library' and i.kind = 'work' and m.kind = 'mine' and m.pid = v_me
      and (p_off = '"all"'::jsonb or p_off ? (i.data ->> 'key'));
  end if;
  if putting then
    select count(*) into hold from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item where i.room_id = rid and i.app = 'library' and i.kind = 'work' and m.kind = 'mine' and m.pid = v_me;
    perform set_config('warmth.club', '1', true);
    for o in select * from jsonb_array_elements(p_put) loop
      key_ := o ->> 'k'; t_ := public.warmth_link__line(o ->> 't', 120);
      if coalesce(key_, '') !~ '^[wt]:' or char_length(key_) > 160 or t_ = '' then skip := skip + 1; continue; end if;
      begin
        perform public.warmth_link__safe(t_);
        select id into w from public.warmth_mini_items where room_id = rid and app = 'library' and kind = 'work' and not gone and data ->> 'key' = key_ limit 1;
        if w is null or not exists (select from public.warmth_mini_marks where item = w and kind = 'mine' and pid = v_me) then
          if hold >= 1500 then skip := skip + 1; continue; end if; hold := hold + 1;
        end if;
        if w is null then
          if (select count(*) from public.warmth_mini_items where room_id = rid and app = 'library' and kind = 'work' and not gone) >= 5000 then skip := skip + 1; continue; end if;
          w := gen_random_uuid();   -- 不記是誰先分享的：他收回之後不能還看得出來
          insert into public.warmth_mini_items(id, room_id, app, kind, author, title, data, rev) values (w, rid, 'library', 'work', null, t_,
            jsonb_strip_nulls(jsonb_build_object('key', key_, 'cat', case when o ->> 'c' ~ '^[a-z]{2,16}$' then o ->> 'c' end)), v);
        else update public.warmth_mini_items set rev = v where id = w; end if;
        insert into public.warmth_mini_marks(item, pid, kind, value) values (w, v_me, 'mine', o) on conflict (item, kind, pid) do update set value = excluded.value, at = clock_timestamp();
        n := n + 1;
      exception when raise_exception then skip := skip + 1; end;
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
  return jsonb_build_object('voters', (select count(distinct author) from public.warmth_mini_items where parent = i.id and kind = 'ballot' and not gone),
    'awards', (select coalesce(jsonb_object_agg(slot, t), '{}'::jsonb) from (select slot, jsonb_object_agg(v, c) t from (
        select b.slot, b.data ->> 'v' v, count(*) c from public.warmth_mini_items b where b.parent = i.id and b.kind = 'ballot' and not b.gone and b.data ? 'v' group by 1, 2) q group by slot) z));
end $$;

/* ---------- 匯出 ---------- */
create or replace function public.warmth_link__export_club(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'room', room_id, 'app', app, 'kind', kind, 'parent', parent, 'title', title, 'body', body, 'data', data, 'at', made) order by made), '[]'::jsonb)
      from public.warmth_mini_items where author = p_me and not gone and app in ('library', 'talk', 'ranking', 'swap', 'faq')),
    'shared', (select coalesce(jsonb_agg(jsonb_build_object('room', i.room_id, 'title', i.title, 'value', m.value, 'at', m.at) order by m.at), '[]'::jsonb)
      from public.warmth_mini_marks m join public.warmth_mini_items i on i.id = m.item where m.pid = p_me and m.kind in ('mine', 'pass', 'take') and i.app in ('library', 'talk') and not i.gone))
$$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__club_num', 'warmth_link__club_ids', 'warmth_link__club_open', 'warmth_link__club_seal', 'warmth_link__mini_seal',
    'warmth_link__mini_json', 'warmth_link__club_guard', 'warmth_link__club_mark', 'warmth_link__club_marked', 'warmth_link__club_tell',
    'warmth_link__club_after', 'warmth_link__club_left', 'warmth_link_club_share', 'warmth_link_club_peek', 'warmth_link_club_result',
    'warmth_link__export_club']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

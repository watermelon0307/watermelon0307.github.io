-- 共享資料庫、參考板與便利貼、專案管理（os/mini/table、board、project）要的規則與兩支共用函式。
--   warmth_link_mini_many  一次改很多個：匯入表格、整理一面牆、把卡片搬到別欄。整批一起成功或一起失敗。
--   warmth_link_mini_here  我在看、手上正拿著什麼：只記在標記裡，只叫醒「也正在看」的人，拖曳時才不會吵到整個群組。
-- 權限、上限、好友已解除就唯讀，都沿用 20270407 的規則表。需要 20270407_warmth_link_mini。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 規則 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('table',   'sheet',   'any', 'any',    'lead', 'no', '{"star":{},"here":{"size":300}}',  false, true,  60,   2000, 24000),
  ('board',   'board',   'any', 'any',    'lead', 'no', '{"star":{},"here":{"size":2000}}', false, false, 60,   500,  4000),
  ('project', 'project', 'any', 'any',    'lead', 'no', '{"star":{},"here":{"size":300}}',  false, false, 80,   4000, 12000),
  ('project', 'stone',   'any', 'any',    'any',  'no', '{}',                               false, false, 600,  500,  600),   -- 里程碑：due 是哪一天，state=done 到了
  ('project', 'doc',     'any', 'any',    'any',  'no', '{}',                               false, false, 1000, 500,  1200)   -- 專案的文件：連到筆記、參考板、表格或網址
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

/* ---------- 一次很多個 ---------- */
-- p_ops：[{ id, kind, item }]＝新增；[{ id, item }]＝改；[{ id, drop:true }]＝刪掉。最多 400 個。
-- 改的時候不比版本（後到的算數，data 一樣是合併），所以只拿來改位置、順序、搬欄這類東西；改字請用 warmth_link_mini_put。
create or replace function public.warmth_link_mini_many(p_room uuid, p_app text, p_ops jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); lead_ boolean; n integer; v bigint;
  op jsonb; p jsonb; k public.warmth_mini_kinds; i public.warmth_mini_items; fresh boolean; held integer := 0; seen_parent uuid; seen_duty uuid; ids uuid[] := '{}';
begin
  n := case when jsonb_typeof(p_ops) = 'array' then jsonb_array_length(p_ops) else 0 end;
  if n < 1 then raise exception 'LINK_BAD: 沒有要改的東西'; end if;
  if n > 400 or octet_length(p_ops::text) > 3000000 then raise exception 'LINK_TOO_BIG: 一次太多了，分成幾批再試'; end if;
  perform public.warmth_link__hit(me, 'many', 90, interval '1 minute', '改得太快了，休息一下');
  lead_ := public.warmth_link__lead(rid, me);
  v := public.warmth_link__mini_rev(rid);   -- 同一個聊天室的寫入在這裡排隊
  for op in select * from jsonb_array_elements(p_ops) loop
    i := null; p := coalesce(op -> 'item', '{}'::jsonb);
    begin
      select * into i from public.warmth_mini_items where id = (op ->> 'id')::uuid for update;
      fresh := i.id is null;
      if fresh then i.id := (op ->> 'id')::uuid; end if;
    exception when invalid_text_representation then raise exception 'LINK_BAD: 編號的格式不對'; end;
    if i.id is null or jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 內容的格式不對'; end if;

    if fresh then
      if op ->> 'kind' is null then
        if (op ->> 'drop') = 'true' then continue; end if;   -- 要刪的已經不在了
        raise exception 'LINK_GONE: 有一個已經不在了，重新整理再試';
      end if;
      if k.kind is distinct from op ->> 'kind' then
        select * into k from public.warmth_mini_kinds where app = p_app and kind = op ->> 'kind';
        if k.app is null then raise exception 'LINK_BAD: 這個版本還沒有這種內容'; end if;
        select count(*) into held from public.warmth_mini_items where room_id = rid and app = p_app and kind = k.kind and not gone;
      end if;
      if k.hide <> 'no' or k.agree then raise exception 'LINK_BAD: 這種內容要一個一個寫'; end if;
      if k.post = 'lead' and not lead_ then raise exception 'LINK_FORBIDDEN: 只有管理者可以新增'; end if;
      held := held + 1;
      if held > k.most then raise exception 'LINK_LIMIT: 這裡最多放 % 個，先整理一下', k.most; end if;
      i.room_id := rid; i.app := p_app; i.kind := k.kind; i.author := me; i.slot := left(coalesce(p ->> 'slot', ''), 40); i.title := ''; i.body := ''; i.data := '{}'; i.state := '';
      i.pos := 0; i.ver := 0; i.made := clock_timestamp(); i.gone := false;
    else
      if i.room_id <> rid or i.app <> p_app then raise exception 'LINK_FORBIDDEN: 這個東西不屬於這裡'; end if;
      if k.kind is distinct from i.kind then
        select * into k from public.warmth_mini_kinds where app = p_app and kind = i.kind;
        select count(*) into held from public.warmth_mini_items where room_id = rid and app = p_app and kind = k.kind and not gone;
      end if;
      if op ->> 'kind' is not null then ids := ids || i.id; continue; end if;   -- 重送同一批新增
      if (op ->> 'drop') = 'true' then
        if i.gone then continue; end if;
        if not public.warmth_link__mini_may(i, k.lose, rid, me) then raise exception 'LINK_FORBIDDEN: 裡面有你不能刪的東西'; end if;
        with recursive tree as (select id from public.warmth_mini_items where id = i.id union select c.id from public.warmth_mini_items c join tree t on c.parent = t.id)
          update public.warmth_mini_items x set gone = true, rev = v, editor = me, changed = clock_timestamp(), pulled = case when lead_ and x.author is distinct from me then 1 else 0 end from tree where x.id = tree.id and not x.gone;
        ids := ids || i.id; continue;
      end if;
      if i.gone then raise exception 'LINK_GONE: 有一個已經被刪掉了，重新整理再試'; end if;
      if k.hide <> 'no' or k.agree or k.history then raise exception 'LINK_BAD: 這種內容要一個一個改'; end if;
      if not public.warmth_link__mini_may(i, k.edit, rid, me) then raise exception 'LINK_FORBIDDEN: 裡面有你不能改的東西'; end if;
    end if;

    if p ? 'title' then i.title := left(btrim(regexp_replace(coalesce(p ->> 'title', ''), '[[:cntrl:]]+', ' ', 'g')), 120); end if;
    if p ? 'body' then i.body := coalesce(p ->> 'body', ''); end if;
    if jsonb_typeof(p -> 'data') = 'object' then i.data := jsonb_strip_nulls(i.data || (p -> 'data')); end if;
    if p ? 'state' then i.state := left(coalesce(p ->> 'state', ''), 40); end if;
    begin
      if p ? 'due' then i.due := (p ->> 'due')::timestamptz; end if;
      if p ? 'duty' then i.duty := (p ->> 'duty')::uuid; end if;
      if p ? 'pos' then i.pos := (p ->> 'pos')::double precision; end if;
      if p ? 'parent' then i.parent := (p ->> 'parent')::uuid; end if;
      if i.due not between '1000-01-01' and '3000-01-01' or abs(i.pos) > 1e15 then raise exception 'x'; end if;   -- 跟 mini_put 一樣：'infinity'、'NaN' 不收
    exception when others then raise exception 'LINK_BAD: 日期或編號的格式不對'; end;
    if length(i.body) > k.body then raise exception 'LINK_TOO_BIG: 內文最多 % 字', k.body; end if;
    if octet_length(i.data::text) > k.data then raise exception 'LINK_TOO_BIG: 其中一列的內容太多了，拆開再存'; end if;
    perform public.warmth_link__safe(i.title || ' ' || left(i.body, 20000));
    if i.duty is not null and i.duty is distinct from seen_duty then
      if not exists (select from public.warmth_link_members where room_id = rid and user_id = i.duty) then raise exception 'LINK_BAD: 負責的人不在這個聊天裡'; end if;
      seen_duty := i.duty;
    end if;
    if i.parent is not null and i.parent is distinct from seen_parent then
      if i.parent = i.id or not exists (select from public.warmth_mini_items where id = i.parent and room_id = rid and app = p_app and not gone) then raise exception 'LINK_GONE: 上一層已經不在了'; end if;
      seen_parent := i.parent;
    end if;

    if fresh then
      insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, slot, title, body, data, state, due, duty, pos, rev, ver, made, changed, editor)
        values (i.id, rid, p_app, i.kind, me, i.parent, i.slot, i.title, i.body, i.data, i.state, i.due, i.duty, i.pos, v, 1, i.made, clock_timestamp(), me);
    else
      update public.warmth_mini_items set parent = i.parent, title = i.title, body = i.body, data = i.data, state = i.state, due = i.due, duty = i.duty, pos = i.pos,
        rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me where id = i.id;
    end if;
    ids := ids || i.id;
  end loop;
  insert into public.warmth_mini_apps(room_id, app, adder, pos) values (rid, p_app, me, (select count(*) from public.warmth_mini_apps where room_id = rid)) on conflict do nothing;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('rev', v, 'items', (select coalesce(jsonb_agg(public.warmth_link__mini_json(x, me)), '[]'::jsonb) from public.warmth_mini_items x where x.id = any (ids)));
end $$;

/* ---------- 在場 ---------- */
-- 「我在看這一份」加上手上正在動的東西（拖到哪、在改哪一格）。p_value 給 null＝離開。
-- 值變了、或上次超過 40 秒才算一次變更；只叫醒 100 秒內也在看同一份的人。
create or replace function public.warmth_link_mini_here(p_item uuid, p_value jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; rid uuid; pol jsonb; was public.warmth_mini_marks; loud boolean; v bigint; wipe boolean := p_value is null or p_value = 'null'::jsonb;
begin
  select * into i from public.warmth_mini_items where id = p_item and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  select marks -> 'here' into pol from public.warmth_mini_kinds where app = i.app and kind = i.kind;
  if pol is null then raise exception 'LINK_BAD: 這裡不能這樣標記'; end if;
  if not wipe and (jsonb_typeof(p_value) <> 'object' or octet_length(p_value::text) > coalesce((pol ->> 'size')::integer, 100)) then raise exception 'LINK_TOO_BIG: 內容太長了'; end if;
  perform public.warmth_link__hit(me, 'here', 200, interval '1 minute', '動得太快了，休息一下');
  select * into was from public.warmth_mini_marks where item = i.id and kind = 'here' and pid = me;
  loud := case when wipe then was.item is not null else was.item is null or was.value is distinct from p_value or was.at < clock_timestamp() - interval '40 seconds' end;
  if loud then
    v := public.warmth_link__mini_rev(rid);   -- 鎖的順序跟其他寫入一樣：聊天室 → 東西 → 標記
    update public.warmth_mini_items set rev = v where id = i.id;
  end if;
  if wipe then delete from public.warmth_mini_marks where item = i.id and kind = 'here' and pid = me;
  else
    insert into public.warmth_mini_marks(item, pid, kind, value) values (i.id, me, 'here', p_value)
      on conflict (item, kind, pid) do update set value = excluded.value, at = clock_timestamp();
  end if;
  if loud then
    delete from public.warmth_mini_marks where item = i.id and kind = 'here' and at < clock_timestamp() - interval '10 minutes';
    perform public.warmth_link__wake(array(select pid from public.warmth_mini_marks where item = i.id and kind = 'here' and pid <> me and at > clock_timestamp() - interval '100 seconds'), 'mini');
  end if;
  return jsonb_build_object('n', (select count(*) from public.warmth_mini_marks where item = i.id and kind = 'here' and at > clock_timestamp() - interval '100 seconds'));
end $$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link_mini_many', 'warmth_link_mini_here']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

-- ANGEL MEMORY：共同記憶、交換日記、時間膠囊、願望牆、好友足跡的伺服器規則。
-- 資料都在 20270407 的 warmth_mini_items，這裡只補這五個小程式才需要的事，一定要成立的有：
--   共同記憶  收進去了沒有由伺服器算：該簽名的人全部簽了才是 state='kept'，客戶端說了不算；收回簽名就退回提議
--   交換日記  寫法（共同／交換）開始之後不能換，不然換一下就能偷看；回覆只能寫在看得到的那一頁
--   時間膠囊  日子還沒到，裡面的照片、錄音連寫的人也拿不到；到了那天才通知大家
--   好友足跡  warmth_link_mini_trail 把這個聊天室「一起完成的事」排成一條時間線；沒有地點
-- 需要 20270404、20270407。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 規則 ---------- */
-- agree 的值可以是手寫的簽名（一段線條）；pass＝先不收（可以寫一句原因）。刪除改成作者或管理者；私聊兩個人都是管理者，所以下面再用觸發器限制成提議的人
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('memory', 'memory', 'any', 'any', 'lead', 'no', '{"agree":{"size":1600},"pass":{"size":400},"like":{}}', true, true, 2000, 4000, 6000)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

/* ---------- 還沒打開的東西，旁邊的也不能先露出來 ---------- */
-- 跟 20270407 的一樣，多一件事：上層還蓋著（對方今天的日記），寫在它底下的回覆也一起蓋著
create or replace function public.warmth_link__mini_seal(i public.warmth_mini_items, p_me uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare h text; p public.warmth_mini_items;
begin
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

-- 跟 20270407 的一樣，多一件事：還蓋著的時候，只給我自己的標記（別人寫在標記裡的話也是內容）
create or replace function public.warmth_link__mini_json(i public.warmth_mini_items, p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare seal text := public.warmth_link__mini_seal(i, p_me); pol jsonb; open_ jsonb := '[]'; hush jsonb := '{}'; k text; m jsonb;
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
        where item = i.id and kind = k and (seal is null or pid = p_me));
    end if;
  end loop;
  return jsonb_strip_nulls(jsonb_build_object('id', i.id, 'app', i.app, 'kind', i.kind, 'author', i.author, 'parent', i.parent, 'slot', nullif(i.slot, ''),
      'state', nullif(i.state, ''), 'due', i.due, 'opens', i.opens, 'duty', i.duty, 'editor', i.editor, 'sealed', seal))
    || jsonb_build_object('pos', i.pos, 'rev', i.rev, 'ver', i.ver, 'made', i.made, 'changed', i.changed, 'marks', open_,
      'title', case when seal is null or seal = 'until' then i.title else '' end,
      'body', case when seal is null then i.body else '' end,
      'data', case when seal is null then i.data when seal = 'until' then jsonb_strip_nulls(jsonb_build_object('wax', i.data -> 'wax', 'to', i.data -> 'to')) else '{}'::jsonb end)
    || case when hush = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('hush', hush) end
    || case when i.vault is not null and i.state = 'done' then jsonb_build_object('vault', i.vault) else '{}'::jsonb end;
end $$;

-- 跟 20270407 的一樣，多一件事：還封著的膠囊，裡面的照片與錄音誰都拿不到（寫的人自己知道編號，也不行）。
-- 只算寫信的人自己放的檔案：不能把別人的照片寫進膠囊，讓大家都打不開
create or replace function public.warmth_link_mini_blob(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_mini_blobs;
begin
  select * into b from public.warmth_mini_blobs where id = p_id;
  if b.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個檔案'; end if;
  perform public.warmth_link__mini_room(b.room_id, me);
  if exists (select from public.warmth_mini_items i where i.room_id = b.room_id and i.app = 'capsule' and i.author = b.author and not i.gone and i.opens > now() and strpos(i.data::text, b.id::text) > 0) then
    raise exception 'LINK_FORBIDDEN: 這封信還沒到打開的日子';
  end if;
  return jsonb_build_object('id', b.id, 'name', b.name, 'mime', b.mime, 'data', b.data);
end $$;

/* ---------- 共同記憶：該簽名的人都簽了才算收進去 ---------- */
-- 這一頁要誰簽名。私聊：兩個人。群組：寫下的時候就在的人；人多的群可以只請在場的人（data.who，至少要有提議的人以外的一位）。
-- 後來才加入的人、看不到這一頁的人（封鎖了寫的人）不用簽
create or replace function public.warmth_link__memory_need(i public.warmth_mini_items) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare r public.warmth_link_rooms; need uuid[]; there uuid[];
begin
  select * into r from public.warmth_link_rooms where id = i.room_id;
  if r.kind = 'direct' then return array[r.a_id, r.b_id]; end if;
  select coalesce(array_agg(m.user_id), '{}') into need from public.warmth_link_members m where m.room_id = i.room_id and m.joined_at <= i.made
    and not exists (select from public.warmth_link_blocks b where b.user_id = m.user_id and b.blocked_id = i.author);
  if jsonb_typeof(i.data -> 'who') = 'array' then
    select coalesce(array_agg(x), '{}') into there from unnest(need) x where (i.data -> 'who') ? x::text;
    if exists (select from unnest(there) x where x is distinct from i.author) then return there; end if;
  end if;
  return need;
end $$;

-- 有人說「先不收」就不算，就算他不在要簽名的人裡面
create or replace function public.warmth_link__memory_kept(i public.warmth_mini_items) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare need uuid[] := public.warmth_link__memory_need(i);
begin
  if cardinality(need) = 0 then return i.state = 'kept'; end if;   -- 當時的人都離開了：維持原樣
  return not exists (select from unnest(need) x where not exists (select from public.warmth_mini_marks where item = i.id and kind = 'agree' and pid = x))
    and not exists (select from public.warmth_mini_marks p join public.warmth_link_members m on m.room_id = i.room_id and m.user_id = p.pid where p.item = i.id and p.kind = 'pass');
end $$;

create or replace function public.warmth_link__memory_state() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.state := ''; return new; end if;
  if new.gone and not old.gone then
    if old.state = 'kept' then raise exception 'LINK_FORBIDDEN: 已經收進去的，要先收回簽名才能撤回'; end if;
    if new.author is not null and new.editor is distinct from new.author and exists (select from public.warmth_link_rooms where id = new.room_id and kind = 'direct') then
      raise exception 'LINK_FORBIDDEN: 只有提議的人可以撤回'; end if;
  end if;
  new.state := case when public.warmth_link__memory_kept(new) then 'kept' else '' end;
  return new;
end $$;
drop trigger if exists warmth_memory_state on public.warmth_mini_items;
create trigger warmth_memory_state before insert or update on public.warmth_mini_items for each row when (new.app = 'memory') execute function public.warmth_link__memory_state();

-- 簽名、收回、先不收之後重算。簽名和「先不收」只能有一個
create or replace function public.warmth_link__memory_signed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_item uuid := case when tg_op = 'DELETE' then old.item else new.item end;
begin
  if tg_op = 'DELETE' then
    -- 帳號刪掉帶走的簽名不算收回：已經收進去的那一頁，留給還在的人
    if not exists (select from public.warmth_link_profiles where id = old.pid) then return null; end if;
  elsif exists (select from public.warmth_mini_items where id = v_item and app = 'memory') then
    delete from public.warmth_mini_marks where item = v_item and pid = new.pid and kind = case new.kind when 'agree' then 'pass' else 'agree' end;
  end if;
  update public.warmth_mini_items i set state = i.state where i.id = v_item and i.app = 'memory' and not i.gone and (i.state = 'kept') is distinct from public.warmth_link__memory_kept(i);
  return null;
end $$;
drop trigger if exists warmth_memory_signed on public.warmth_mini_marks;
create trigger warmth_memory_signed after insert or update on public.warmth_mini_marks for each row when (new.kind in ('agree', 'pass')) execute function public.warmth_link__memory_signed();
drop trigger if exists warmth_memory_unsigned on public.warmth_mini_marks;
create trigger warmth_memory_unsigned after delete on public.warmth_mini_marks for each row when (old.kind in ('agree', 'pass')) execute function public.warmth_link__memory_signed();

-- 新的一頁、改過的一頁：請要簽名的人來看。內容改了，別人之前的簽名和「先不收」都不算了（mini_put 也會清簽名，這裡再守一次，別的寫入路徑也繞不過）
create or replace function public.warmth_link__memory_ring() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ids uuid[]; v_who uuid := coalesce(new.editor, new.author);
begin
  if tg_op = 'UPDATE' then
    if (old.title, old.body, old.data) is not distinct from (new.title, new.body, new.data) or new.gone then return null; end if;
    delete from public.warmth_mini_marks where item = new.id and (kind = 'pass' or (kind = 'agree' and pid is distinct from new.editor));
  end if;
  select array_agg(x) into ids from unnest(public.warmth_link__memory_need(new)) x where x is distinct from v_who;
  perform public.warmth_link__push(ids, 'mini', '共同記憶', public.warmth_link__name(v_who) || case when tg_op = 'INSERT' then ' 寫了一頁，等你簽名' else ' 改了一頁，等你再看一次' end,
    '/link/mini/' || new.room_id || '/memory/' || new.id, 'memory:' || new.room_id, interval '20 seconds');
  return null;
end $$;
drop trigger if exists warmth_memory_ring on public.warmth_mini_items;
create trigger warmth_memory_ring after insert or update on public.warmth_mini_items for each row when (new.app = 'memory') execute function public.warmth_link__memory_ring();

/* ---------- 交換日記 ---------- */
create or replace function public.warmth_link__diary_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.warmth_mini_items;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if new.kind = 'book' then
    if tg_op = 'UPDATE' and coalesce(new.data ->> 'mode', '') is distinct from coalesce(old.data ->> 'mode', '') then raise exception 'LINK_BAD: 開始之後就不能換寫法了，可以另外開一本'; end if;
    -- 引擎把「結束」當成全部公開。交換日記沒有結束，只有收起來（state=shelf）
    if new.data ->> 'mode' = 'swap' and (new.state in ('done', 'closed') or new.data ? 'until') then raise exception 'LINK_BAD: 交換日記不能設結束，要收起來可以放回書架'; end if;
    return new;
  end if;
  select * into p from public.warmth_mini_items where id = new.parent;
  -- state='keep'：寫好了、先不分享。只有交換日記有；分享出去就不能再收回（要收回就刪掉這一頁）
  if new.kind = 'entry' and (new.state <> 'keep' or p.data ->> 'mode' is distinct from 'swap') then new.state := ''; end if;
  if tg_op = 'UPDATE' and new.state = 'keep' and old.state <> 'keep' then raise exception 'LINK_BAD: 已經分享的不能收回，可以刪除這一頁'; end if;
  if tg_op = 'UPDATE' and new.parent is not distinct from old.parent and new.slot is not distinct from old.slot then return new; end if;
  if tg_op = 'UPDATE' then raise exception 'LINK_BAD: 寫好的不能搬到別的地方'; end if;
  if new.kind = 'entry' then
    if p.kind is distinct from 'book' then raise exception 'LINK_BAD: 先選要寫在哪一本'; end if;
    if new.slot !~ '^[0-9]{4}-(0[0-9]|1[0-2])-([0-2][0-9]|3[01])(~[0-9a-z]{1,8})?$' or (p.data ->> 'mode' = 'swap' and strpos(new.slot, '~') > 0) then raise exception 'LINK_BAD: 日期不對，重新整理一下再寫'; end if;
    if tg_op = 'INSERT' and p.data ->> 'mode' = 'swap' and btrim(new.title) = '' and btrim(new.body) = '' and not (jsonb_typeof(new.data -> 'pics') = 'array' and new.data -> 'pics' <> '[]') then raise exception 'LINK_BAD: 先寫一點，或放一張照片'; end if;   -- 空的一頁不能換到對方那一頁
  elsif new.kind = 'note' then
    if p.kind is distinct from 'entry' then raise exception 'LINK_BAD: 回覆要寫在某一頁旁邊'; end if;
    if public.warmth_link__mini_seal(p, new.author) is not null then raise exception 'LINK_FORBIDDEN: 這一頁還沒打開'; end if;
  end if;
  return new;
end $$;
drop trigger if exists warmth_diary_guard on public.warmth_mini_items;
create trigger warmth_diary_guard before insert or update on public.warmth_mini_items for each row when (new.app = 'diary') execute function public.warmth_link__diary_guard();

-- 我寫了（或刪了、分享了）這一天：別人那一頁打開（或蓋回去），寫在旁邊的回覆也要重新拿一次。私聊順便告訴對方「寫好了」，不說寫了什麼；先不分享的不通知
create or replace function public.warmth_link__diary_open() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b public.warmth_mini_items; ids uuid[]; v_both boolean; v_late boolean := tg_op = 'UPDATE' and new.state is distinct from old.state;
begin
  if v_late then
    update public.warmth_mini_items e set rev = new.rev where e.room_id = new.room_id and e.app = 'diary' and e.kind = 'entry' and e.parent is not distinct from new.parent and e.slot = new.slot and e.id <> new.id and not e.gone and e.rev < new.rev;
  end if;
  update public.warmth_mini_items c set rev = new.rev from public.warmth_mini_items e
    where e.room_id = new.room_id and e.app = 'diary' and e.kind = 'entry' and e.parent is not distinct from new.parent and e.slot = new.slot and c.parent = e.id and not c.gone and c.rev < new.rev;
  if (tg_op = 'INSERT' or v_late) and new.state <> 'keep' and exists (select from public.warmth_link_rooms where id = new.room_id and kind = 'direct')
    and (v_late or public.warmth_link__day_of(new.slot) between (now() - interval '40 hours')::date and (now() + interval '14 hours')::date) then
    select * into b from public.warmth_mini_items where id = new.parent;
    ids := array(select user_id from public.warmth_link_members where room_id = new.room_id and user_id <> new.author);
    v_both := exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'entry' and x.slot = new.slot and x.author = any (ids) and x.state <> 'keep' and not x.gone);
    perform public.warmth_link__push(ids, 'mini', case when b.data ->> 'mode' = 'swap' then '交換日記' else '共同日記' end,
      case when b.data ->> 'mode' <> 'swap' or b.data ->> 'mode' is null then public.warmth_link__name(new.author) || ' 寫了一篇'
        when v_both then '兩頁都寫好了，可以打開看' else public.warmth_link__name(new.author) || ' 那一頁寫好了，等你的' end,
      '/link/mini/' || new.room_id || '/diary/' || new.id, 'diary:' || new.parent, interval '20 seconds');
  end if;
  return null;
end $$;
drop trigger if exists warmth_diary_open on public.warmth_mini_items;
create trigger warmth_diary_open after insert or update of gone on public.warmth_mini_items for each row when (new.app = 'diary' and new.kind = 'entry') execute function public.warmth_link__diary_open();
drop trigger if exists warmth_diary_share on public.warmth_mini_items;
create trigger warmth_diary_share after update of state on public.warmth_mini_items for each row when (new.app = 'diary' and new.kind = 'entry' and old.state is distinct from new.state) execute function public.warmth_link__diary_open();

/* ---------- 時間膠囊：到了日子通知大家 ---------- */
create index if not exists warmth_mini_items_opens on public.warmth_mini_items (opens) where opens is not null and state = '' and not gone;
create or replace function public.warmth_link__capsule_ring() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare i record; v bigint; ids uuid[]; n integer := 0; t0 timestamptz := clock_timestamp(); busy uuid[] := '{}'; told text[] := '{}'; k text; t text;
begin
  -- 有聊天室正忙著就先跳過（下一分鐘再開），不等它；要叫的人最後一次叫。每個人輪流一封（turn），一個人同時到期幾百封不會擠掉別人的
  perform set_config('lock_timeout', '400ms', true); perform set_config('warmth.wakes', ';', true);
  for i in select x.* from (select id, room_id, author, title, opens, row_number() over (partition by author order by opens) turn from public.warmth_mini_items where app = 'capsule' and opens <= now() and state = '' and not gone) x order by x.turn, x.opens limit 200 loop
    exit when clock_timestamp() > t0 + interval '4 seconds';
    if i.room_id = any (busy) then continue; end if;
    begin   -- 一封出錯不能連累別的聊天室
      v := public.warmth_link__mini_rev(i.room_id);   -- 先鎖聊天室再鎖內容，跟 mini_put 同一個順序
      update public.warmth_mini_items set state = 'open', rev = v where id = i.id and state = '' and not gone and opens <= now();
      if found then
        ids := array(select user_id from public.warmth_link_members where room_id = i.room_id);
        perform public.warmth_link__wake(ids, 'mini');
        perform set_config('warmth.from', coalesce(i.author::text, ''), true);
        perform public.warmth_link__push(ids, 'mini', '時間膠囊', '有一封信到了打開的日子', '/link/mini/' || i.room_id || '/capsule/' || i.id, 'capsule:' || i.id, interval '0');
        n := n + 1;
        -- 聊天裡也放一張卡片，沒開通知的人才看得到。寫的人離開了、斷開來往、對方不收訊息就不放；同一個人在同一個聊天室一次最多三張
        k := i.room_id || ':' || i.author;
        if i.author = any (ids) and cardinality(array_positions(told, k)) < 3 and not exists (select from public.warmth_link_rooms r where r.id = i.room_id and r.kind = 'direct' and (public.warmth_link__is_blocked(r.a_id, r.b_id)
            or not exists (select from public.warmth_link_friends f where f.user_id = case when r.a_id = i.author then r.b_id else r.a_id end and f.friend_id = i.author and f.messages_on))) then
          begin
            t := '可以打開了：' || coalesce(nullif(public.warmth_link__line(i.title, 50), ''), '一封信'); perform public.warmth_link__safe(t);
            perform public.warmth_link__post(i.room_id, i.author, 'activity', t, jsonb_build_object('type', 'mini', 'activity', i.id, 'app', 'capsule', 'kind', 'capsule', 'item', i.id), 'capsule:' || i.id, t);
            told := told || k;
          exception when lock_not_available or deadlock_detected then raise;   -- 聊天室正忙：整封下一分鐘再開
          when others then null; end;   -- 放不進去（寫的人被禁言之類），信照樣打開
        end if;
      end if;
    exception when lock_not_available then busy := busy || i.room_id;
    when others then raise warning '時間膠囊 % 沒有打開：%', i.id, sqlerrm; end;
  end loop;
  perform set_config('warmth.from', '', true);
  perform public.warmth_link__wake_all();
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-capsule-ring', '* * * * *', 'select public.warmth_link__capsule_ring()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 好友足跡 ---------- */
create or replace function public.warmth_link__day_of(p text) returns date
language plpgsql immutable set search_path = '' as $$
begin
  return case when p ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then left(p, 10)::date end;
exception when others then return null;
end $$;

-- 這個聊天室一起完成過的事，一件一列。只有已經發生、我看得到的；沒有任何地點欄位。
-- 日期：自己填的那一天（data.done、data.day、data.end）優先，沒有就用完成的時間
-- 不用 jit：這一句很長，資料庫估得很貴，會先花半秒把它編譯過，真的查只要二十毫秒
create or replace function public.warmth_link__trail(p_room uuid, p_me uuid, p_tz text)
returns table (id uuid, app text, kind text, type text, at timestamptz, day date, title text, note text, pics jsonb, who uuid[], author uuid, made timestamptz)
language plpgsql stable security definer set search_path = '' set jit = off as $$
#variable_conflict use_column
declare today date := (now() at time zone p_tz)::date;
begin
  return query
  with base as (
    select i.*, array(select m.pid from public.warmth_mini_marks m where m.item = i.id and m.kind = case i.app when 'calendar' then 'join' when 'memory' then 'agree' when 'wish' then 'want' when 'watch' then 'seen' end
        and (i.app <> 'calendar' or m.value ->> 's' = 'yes') order by m.at) as ticks
      from public.warmth_mini_items i
     where i.room_id = p_room and not i.gone
       and (i.app, i.kind) in (('trail', 'step'), ('wish', 'wish'), ('watch', 'film'), ('cinema', 'show'), ('books', 'book'), ('travel', 'trip'), ('calendar', 'event'), ('tacit', 'round'), ('arcade', 'round'),
         ('swap', 'round'), ('host', 'game'), ('cowrite', 'work'), ('draw', 'canvas'), ('project', 'project'), ('capsule', 'capsule'), ('memory', 'memory'))
       and not exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = i.author)
  ), found as (
    select b.*, case
        when b.app = 'trail' then 'step'
        when b.app = 'capsule' then case when b.opens <= now() then 'letter' end
        when b.app = 'calendar' then case when b.due < now() and b.state <> 'canceled' and b.data ->> 'repeat' is null and cardinality(b.ticks) >= 2 then 'meet' end
        when b.app = 'memory' then case when b.state = 'kept' and coalesce(b.data ->> 't', 'past') <> 'like' then 'keep' end
        when b.app = 'watch' then case when b.state = 'done' or cardinality(b.ticks) >= 2 then 'watch' end
        when b.app = 'travel' then case when b.state = 'done' or public.warmth_link__day_of(b.data ->> 'end') < today then 'trip' end
        when b.state <> 'done' then null
        when b.app = 'wish' then 'wish' when b.app = 'cinema' then 'watch' when b.app = 'books' then 'read'
        when b.app in ('cowrite', 'draw', 'project') then 'make' else 'play' end as type,
      case b.app when 'calendar' then null when 'capsule' then null when 'trail' then public.warmth_link__day_of(b.data ->> 'day') when 'memory' then public.warmth_link__day_of(b.data ->> 'day')
        when 'travel' then coalesce(public.warmth_link__day_of(b.data ->> 'end'), public.warmth_link__day_of(b.data ->> 'done')) else public.warmth_link__day_of(b.data ->> 'done') end as own,
      case b.app when 'calendar' then b.due when 'capsule' then b.opens when 'trail' then b.made
        when 'memory' then coalesce((select max(m.at) from public.warmth_mini_marks m where m.item = b.id and m.kind = 'agree'), b.changed) else b.changed end as ts
      from base b
  ), dated as (
    select f.*, coalesce(f.own, (f.ts at time zone p_tz)::date) as d from found f where f.type is not null
  )
  select x.id, x.app, x.kind, x.type, case when x.own is null or x.own = (x.ts at time zone p_tz)::date then x.ts else (x.own + time '12:00') at time zone p_tz end, x.d,
      x.title, case x.app when 'wish' then left(coalesce(x.data ->> 'note', ''), 160) when 'memory' then left(x.body, 160) when 'trail' then left(x.body, 160) else '' end,
      (select coalesce(jsonb_agg(p.v), '[]'::jsonb) from (
          select v from (select case jsonb_typeof(e) when 'string' then e #>> '{}' when 'object' then e ->> 'id' end as v
              from jsonb_array_elements(case when jsonb_typeof(x.data -> 'pics') = 'array' and jsonb_array_length(x.data -> 'pics') > 0 then x.data -> 'pics' else jsonb_build_array(x.data -> 'cover', x.data -> 'image', x.data -> 'pic') end) e) q
           where v ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' limit 6) p),
      case when x.app in ('tacit', 'arcade', 'swap', 'host', 'cowrite', 'draw') then array(select distinct c.author from public.warmth_mini_items c where c.parent = x.id and not c.gone and c.author is not null)
        when x.app = 'wish' then array(select distinct w from unnest(x.ticks || x.author) w where w is not null) else x.ticks end,
      x.author, x.made
    from dated x where x.d <= today + 1
      -- 願望做到之後寫成的記憶：同一件事，路上只留一個腳印
      and not (x.app = 'memory' and exists (select from public.warmth_mini_items w where w.id::text = x.data ->> 'from' and w.room_id = x.room_id and w.app = 'wish' and w.state = 'done' and not w.gone));

  -- 小程式出現之前就有的「一起玩」：聊天裡的井字棋、一起畫、一起聽、一起專心
  if to_regclass('public.warmth_friend_activities') is not null then
    return query execute $q$
      select a.id, 'link', a.kind, 'play', a.started_at, (a.started_at at time zone $2)::date,
        case a.kind when 'grid' then '下了一盤井字棋' when 'draw' then '一起畫了一張' when 'music' then '一起聽歌' when 'video' then '一起看影片' else '一起專心了一段' end,
        '', '[]'::jsonb, a.players, a.host, a.started_at
      from public.warmth_friend_activities a where a.room_id = $1 and a.phase = 'done' and a.started_at is not null and a.kind in ('grid', 'draw', 'music', 'video', 'study') and cardinality(a.players) >= 2
    $q$ using p_room, p_tz;
  end if;
  if to_regclass('warmth_play_private.games') is not null then
    return query execute $q$
      select g.id, 'play', g.mode, 'play', g.updated_at, (g.updated_at at time zone $2)::date,
        case g.mode when 'farm' then '晴田小舖，一起完成了' when 'bake' then '月台烘焙屋，一起完成了' when 'canal' then '引水花園，一起完成了' when 'kitchen' then '潮汐食堂，一起完成了' else '一起玩完了一局' end,
        '', '[]'::jsonb, array[g.host, g.guest], g.host, g.created_at
      from warmth_play_private.games g where g.room = $1 and g.phase = 'won'
    $q$ using p_room, p_tz;
  end if;
  if to_regclass('warmth_cases_private.sessions') is not null then
    return query execute $q$
      select s.id, 'case', 'case', 'play', s.created_at, (s.created_at at time zone $2)::date, '霧港調查社，破了一個案子', '', '[]'::jsonb,
        array(select t.pid from warmth_cases_private.seats t where t.game = s.id and t.seat is not null), s.host, s.created_at
      from warmth_cases_private.sessions s where s.room = $1 and s.phase = 'solved'
    $q$ using p_room, p_tz;
  end if;
end $$;

-- 新的在前面，一次 p_limit 件。next 不是空的，就拿它當下一次的 p_before。月份與類型的數量只在第一頁給
create or replace function public.warmth_link_mini_trail(p_room uuid, p_before timestamptz default null, p_type text default null, p_month text default null, p_tz text default 'Asia/Taipei', p_limit integer default 40) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me); r public.warmth_link_rooms; tz text := coalesce(p_tz, 'Asia/Taipei');
  lim integer := least(greatest(coalesce(p_limit, 40), 1), 100); out jsonb;
begin
  begin perform now() at time zone tz; exception when others then tz := 'Asia/Taipei'; end;
  select * into r from public.warmth_link_rooms where id = rid;
  with every as materialized (select * from public.warmth_link__trail(rid, me, tz)),
    shown as (select * from every e where (p_type is null or e.type = p_type) and (p_month is null or to_char(e.day, 'YYYY-MM') = p_month)),
    rest as (select * from shown s where p_before is null or s.at < p_before),
    pageful as (select * from rest order by at desc fetch first (lim) rows with ties)   -- 同一個時間的一起給，下一頁才不會漏
  select jsonb_build_object('room', rid, 'now', now(),
      'start', jsonb_build_object('kind', case when r.kind = 'direct' then 'friend' else 'group' end,
        'at', least(r.created_at, (select min(f.created_at) from public.warmth_link_friends f where r.kind = 'direct' and f.user_id = r.a_id and f.friend_id = r.b_id))),
      'items', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p.id, 'app', p.app, 'kind', p.kind, 'type', p.type, 'at', p.at, 'day', p.day, 'title', p.title, 'note', nullif(p.note, ''),
          'pics', p.pics, 'who', to_jsonb(p.who), 'author', p.author, 'made', p.made)) order by p.at desc, p.id), '[]'::jsonb) from pageful p),
      'next', case when (select count(*) from rest) > (select count(*) from pageful) then (select min(at) from pageful) end)
    || case when p_before is null then jsonb_build_object('total', (select count(*) from shown),
      'months', (select coalesce(jsonb_agg(jsonb_build_object('m', m, 'n', n) order by m desc), '[]'::jsonb) from (select to_char(e.day, 'YYYY-MM') m, count(*) n from every e where p_type is null or e.type = p_type group by 1) x),
      'types', (select coalesce(jsonb_agg(jsonb_build_object('t', t, 'n', n) order by n desc, t), '[]'::jsonb) from (select e.type t, count(*) n from every e where p_month is null or to_char(e.day, 'YYYY-MM') = p_month group by 1) x))
      else '{}'::jsonb end into out;
  return out;
end $$;

/* ---------- 匯出：我寫的 ---------- */
-- 還封著的膠囊只給信封上的字：連自己也要等到那一天
create or replace function public.warmth_link__export_memory(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.app, x.items), '{}'::jsonb) from (
    select i.app, jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', i.id, 'kind', i.kind, 'room', i.room_id, 'in', public.warmth_link__place(r.id, p_me),
        'title', nullif(i.title, ''), 'day', nullif(i.slot, ''), 'state', nullif(i.state, ''), 'made', i.made, 'opens', i.opens,
        'body', case when i.app = 'capsule' and i.opens > now() then null else nullif(i.body, '') end,
        'data', case when i.app = 'capsule' and i.opens > now() then jsonb_strip_nulls(jsonb_build_object('to', i.data -> 'to')) else i.data end,
        'sealed', case when i.app = 'capsule' and i.opens > now() then true end)) order by i.made) as items
      from public.warmth_link__mini_wrote(p_me, array['memory', 'diary', 'capsule', 'wish', 'trail']) i join public.warmth_link_rooms r on r.id = i.room_id group by i.app) x
$$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__mini_seal', 'warmth_link__mini_json', 'warmth_link_mini_blob', 'warmth_link__memory_need', 'warmth_link__memory_kept',
    'warmth_link__memory_state', 'warmth_link__memory_signed', 'warmth_link__memory_ring', 'warmth_link__diary_guard', 'warmth_link__diary_open',
    'warmth_link__capsule_ring', 'warmth_link__day_of', 'warmth_link__trail', 'warmth_link_mini_trail', 'warmth_link__export_memory']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

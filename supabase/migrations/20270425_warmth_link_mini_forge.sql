-- 自訂小程式、自動化、共同待辦的加強、一起玩的邀請卡。
--   一起玩：warmth_link_game_new 開一間房並發邀請卡；warmth_link_game_look 告訴卡片現在有誰、還能不能進。
--   自訂小程式：程式放在 warmth_mini_programs（一版一列），清單只帶名字和大小；它存的資料是 forge/store，只有這個聊天室讀得到。
--   自動化：規則是 flow/rule，做了什麼記在 flow/run。只在伺服器執行，關鍵字只在這裡比對，不送去任何地方。
--   待辦：到期提醒、重複、子項、從哪一則訊息來。
-- 一定要成立的事：自動化做出來的東西不會再觸發自動化；每個聊天室 20 條規則、每小時 30 次；規則出錯不能害訊息送不出去。
-- 需要 20270117（你畫我猜）、20270404、20270405、20270407、20270413、20270417。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 規則表 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('todo',  'task',  'any',  'any',  'any',  'no', '{"done":{"size":60},"like":{}}', false, false, 3000, 2000, 4000),
  ('forge', 'app',   'any',  'lead', 'lead', 'no', '{"like":{},"use":{"size":60}}', false, false, 30, 0, 2000),
  ('forge', 'store', 'any',  'any',  'any',  'no', '{}', false, false, 6000, 0, 8000),
  ('flow',  'rule',  'lead', 'lead', 'lead', 'no', '{}', false, false, 20, 0, 3000),
  ('flow',  'run',   'lead', 'lead', 'lead', 'no', '{}', false, false, 1000, 0, 1000)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

/* ==================== 一起玩 ==================== */
create table if not exists public.warmth_link_game_later (
  mid bigint not null references public.warmth_link_messages(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (mid, pid)
);
create index if not exists warmth_link_game_later_pid on public.warmth_link_game_later (pid);

-- 邀請卡：只收「我現在就在裡面」的房間，房間碼和名字由伺服器自己查
create or replace function public.warmth_link__card_game(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.warmth_link_party_rooms;
begin
  select * into g from public.warmth_link_party_rooms where code = upper(btrim(coalesce(p_card ->> 'code', ''))) and phase <> 'closed';
  if g.id is null or not exists (select from public.warmth_link_party_seats where room = g.id and pid = p_me and left_at is null) then
    raise exception 'LINK_GONE: 這個遊戲房間已經關閉，重新開一間'; end if;
  return jsonb_build_object('g', 'draw', 'id', g.id, 'code', g.code, 'fam', g.fam, 'mode', g.mode,
    'body', '[一起玩] ' || case g.fam when 'guess' then '你畫我猜' else '傳話接力' end);
end $$;

-- 開一間你畫我猜並把邀請卡發到聊天。有受保護的帳號在場，就開成全年齡房間，他才進得來
create or replace function public.warmth_link_game_new(p_room uuid, p_mode text, p_client text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); m public.warmth_link_messages; g jsonb;
begin
  if coalesce(p_client, '') !~ '^[A-Za-z0-9-]{8,60}$' then raise exception 'LINK_BAD: 內容的格式不對'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into m from public.warmth_link_messages where sender_id = me and client_id = p_client;
  if m.id is not null then return public.warmth_link__mj(m); end if;
  g := public.warmth_link_party_create(p_mode, null, null, exists (select from public.warmth_link_members where room_id = rid and public.warmth_link__minor(user_id)));
  m := public.warmth_link__send(me, p_room, 'card', '', jsonb_build_object('card', jsonb_build_object('t', 'game', 'code', g ->> 'code')), p_client);
  return public.warmth_link__mj(m);
end $$;

-- 這幾張邀請卡現在的樣子。open 等人、play 玩到一半、over 結束了；in＝已經在裡面的人
create or replace function public.warmth_link_game_look(p_ids bigint[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages; out jsonb := '[]'::jsonb; ph text; who jsonb; top_ integer; id_ uuid;
begin
  for m in select * from public.warmth_link_messages where id = any (p_ids[1:20]) order by id loop
    if not public.warmth_link__sees(m, me) then continue; end if;
    ph := 'over'; who := '[]'::jsonb; top_ := 2;
    if m.kind = 'card' and m.meta #>> '{card,t}' = 'game' then
      top_ := 16;
      select case when r.phase = 'lobby' then 'open' when r.phase in ('closed', 'done') then 'over' else 'play' end,
          (select coalesce(jsonb_agg(s.pid order by s.seat), '[]'::jsonb) from public.warmth_link_party_seats s where s.room = r.id and s.pid is not null and s.left_at is null and s.seat < 100)
        into ph, who from public.warmth_link_party_rooms r where r.id = (m.meta #>> '{card,id}')::uuid;
    elsif m.kind = 'activity' and m.meta ->> 'type' in ('play', 'casebook') and m.meta ->> 'activity' ~ '^[0-9a-f-]{36}$' then
      id_ := (m.meta ->> 'activity')::uuid;
      if m.meta ->> 'type' = 'play' and to_regclass('warmth_play_private.games') is not null then
        execute $q$select case warmth_play_private.phase(g) when 'offer' then 'open' when 'active' then 'play' when 'paused' then 'play' else 'over' end,
            case when g.phase = 'offer' then jsonb_build_array(g.host) else jsonb_build_array(g.host, g.guest) end
          from warmth_play_private.games g where g.id = $1 and g.invite = $2$q$ into ph, who using id_, m.id;
      elsif m.meta ->> 'type' = 'casebook' and to_regclass('warmth_cases_private.sessions') is not null then
        top_ := 6;
        execute $q$select case when g.until_at <= now() or g.phase = 'closed' then 'over' when g.phase = 'lobby' then 'open' when g.phase in ('search', 'radio') then 'play' else 'over' end,
            (select coalesce(jsonb_agg(s.pid order by s.seat), '[]'::jsonb) from warmth_cases_private.seats s where s.game = g.id and s.seat is not null)
          from warmth_cases_private.sessions g where g.id = $1 and g.invite = $2$q$ into ph, who using id_, m.id;
      end if;
    else continue; end if;
    out := out || jsonb_build_object('id', m.id, 'phase', coalesce(ph, 'over'), 'in', coalesce(who, '[]'::jsonb), 'most', top_,
      'later', (select coalesce(jsonb_agg(l.pid order by l.at), '[]'::jsonb) from public.warmth_link_game_later l where l.mid = m.id and not coalesce(who, '[]'::jsonb) ? l.pid::text));
  end loop;
  return jsonb_build_object('games', out);
end $$;

-- 晚點：讓發邀請的人知道不用等
create or replace function public.warmth_link_game_later(p_id bigint, p_on boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages := public.warmth_link__visible(p_id, me);
begin
  if not (m.kind = 'card' and m.meta #>> '{card,t}' = 'game' or m.kind = 'activity' and m.meta ->> 'type' in ('play', 'casebook')) or m.sender_id = me then raise exception 'LINK_BAD: 這則不是給你的邀請'; end if;
  perform public.warmth_link__hit(me, 'game_later', 30, interval '1 minute', '按得太快了，休息一下');
  if p_on then insert into public.warmth_link_game_later(mid, pid) values (p_id, me) on conflict do nothing;
  else delete from public.warmth_link_game_later where mid = p_id and pid = me; end if;
  perform public.warmth_link__wake(array[m.sender_id], 'game');
  return public.warmth_link_game_look(array[p_id]);
end $$;

/* ==================== 共同待辦 ==================== */
create table if not exists public.warmth_todo_bells (
  item uuid primary key references public.warmth_mini_items(id) on delete cascade,
  ring timestamptz not null
);
create index if not exists warmth_todo_bells_ring on public.warmth_todo_bells (ring);

-- 重複的待辦下一次是什麼時候：照那個地方的時鐘走，跳過已經過去的
create or replace function public.warmth_link__todo_next(p_due timestamptz, p_rep text, p_tz text, p_after timestamptz) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare z text := public.warmth_link__cal_zone(p_tz); b timestamp := p_due at time zone z; t timestamptz; n integer := 0; step interval;
begin
  if p_due is null or not isfinite(p_due) or p_rep not in ('day', 'week', 'month') then return null; end if;
  step := case p_rep when 'day' then interval '1 day' when 'week' then interval '7 days' else interval '1 month' end;
  if p_after > p_due then n := greatest(0, floor(extract(epoch from p_after - p_due) / extract(epoch from step))::integer - 1); end if;
  loop
    n := n + 1; t := (b + n * step) at time zone z;   -- 從最初那天往後數：31 號每月重複，不會越縮越短
    if t > p_after then return t; end if;
  end loop;
end $$;

create or replace function public.warmth_link__todo_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d jsonb := new.data; o jsonb := '{}'::jsonb; up public.warmth_mini_items; m public.warmth_link_messages;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if new.gone then return new; end if;
  if tg_op = 'UPDATE' then o := old.data; end if;
  if btrim(new.title) = '' then raise exception 'LINK_BAD: 先寫要做什麼'; end if;
  if new.state not in ('', 'done') then raise exception 'LINK_BAD: 沒有這種狀態'; end if;
  if new.parent is not null and (tg_op = 'INSERT' or new.parent is distinct from old.parent) then
    select * into up from public.warmth_mini_items where id = new.parent;
    if up.kind = 'task' then
      if exists (select from public.warmth_mini_items where id = up.parent and kind = 'task') or exists (select from public.warmth_mini_items where parent = new.id and not gone) then raise exception 'LINK_BAD: 子項底下不能再放子項'; end if;
    end if;
  end if;
  if public.warmth_link__int(d, 'remind', 0, 20160) is null or new.due is null then d := d - 'remind'; end if;
  if coalesce(d ->> 'repeat', '') not in ('day', 'week', 'month') or new.due is null then d := d - 'repeat'; end if;
  d := d || jsonb_build_object('tz', public.warmth_link__cal_zone(d ->> 'tz'));
  if not d ? 'repeat' and not d ? 'remind' then d := d - 'tz'; end if;
  -- 出處：真的是這個聊天室（或它的頻道）裡、寫的人看得到的那一則；是誰說的由伺服器查
  if d -> 'msg' is distinct from o -> 'msg' or d -> 'from' is distinct from o -> 'from' then
    d := d - 'from' - 'chan';
    if coalesce(d ->> 'msg', '') ~ '^[0-9]{1,18}$' then
      select * into m from public.warmth_link_messages where id = (d ->> 'msg')::bigint;
      if m.id is null or new.editor is null or not public.warmth_link__sees(m, new.editor) or (public.warmth_link__top(m.room_id)).id <> new.room_id
        and (public.warmth_link__top(m.room_id)).parent is distinct from new.room_id then raise exception 'LINK_GONE: 找不到原本那則訊息'; end if;
      d := d || jsonb_strip_nulls(jsonb_build_object('msg', m.id, 'from', m.sender_id, 'chan', case when m.room_id <> new.room_id then m.room_id end));
    else d := d - 'msg'; end if;
  end if;
  -- 做好的時間與人：之後別人改備註，不會變成是他做的
  if new.state = 'done' then
    d := (d - 'by' - 'at') || case when tg_op = 'UPDATE' and old.state = 'done' then jsonb_strip_nulls(jsonb_build_object('by', o -> 'by', 'at', o -> 'at')) else jsonb_build_object('by', new.editor, 'at', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) end;
  else d := d - 'by' - 'at'; end if;
  new.data := d;
  return new;
end $$;
drop trigger if exists warmth_todo_item on public.warmth_mini_items;
create trigger warmth_todo_item before insert or update on public.warmth_mini_items
  for each row when (new.app = 'todo' and new.kind = 'task') execute function public.warmth_link__todo_item();

create or replace function public.warmth_link__todo_told() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t timestamptz; nid uuid; r public.warmth_link_rooms; fresh boolean := tg_op = 'INSERT'; ring_ timestamptz; c public.warmth_mini_items;
begin
  -- 提醒
  ring_ := case when new.gone or new.state = 'done' or not new.data ? 'remind' then null else new.due - make_interval(mins => (new.data ->> 'remind')::integer) end;
  if ring_ is null or ring_ < now() - interval '1 minute' then
    if not fresh then delete from public.warmth_todo_bells where item = new.id; end if;
  elsif fresh or (old.due, old.data -> 'remind', old.state, old.gone) is distinct from (new.due, new.data -> 'remind', new.state, new.gone) then
    insert into public.warmth_todo_bells(item, ring) values (new.id, ring_) on conflict (item) do update set ring = excluded.ring;
  end if;
  -- 重複：做好一次就排下一次。編號由這一筆和日期算出來，按兩次也只會有一筆
  if new.data ? 'repeat' and not new.gone and not fresh and old.state is distinct from new.state then
    nid := md5(new.id::text || new.due::text || 'next')::uuid;
    if new.state = 'done' then
      t := public.warmth_link__todo_next(new.due, new.data ->> 'repeat', new.data ->> 'tz', greatest(new.due, now()));
      if t is not null and (select count(*) from public.warmth_mini_items where room_id = new.room_id and app = 'todo' and kind = 'task' and not gone) < 3000 then
        insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, title, body, data, due, duty, pos, rev, ver, editor)
          values (nid, new.room_id, 'todo', 'task', new.author, new.parent, new.title, new.body, new.data - 'by' - 'at' - 'msg' - 'from' - 'chan', t, new.duty, new.pos, new.rev, 1, new.editor)
          on conflict (id) do update set gone = false, state = '', due = excluded.due, rev = excluded.rev where public.warmth_mini_items.gone;
        for c in select * from public.warmth_mini_items where parent = new.id and kind = 'task' and not gone loop
          insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, title, body, data, duty, pos, rev, ver, editor)
            values (md5(c.id::text || nid::text)::uuid, c.room_id, 'todo', 'task', c.author, nid, c.title, c.body, c.data - 'by' - 'at' - 'msg' - 'from' - 'chan', c.duty, c.pos, new.rev, 1, new.editor)
            on conflict (id) do update set gone = false, state = '', rev = excluded.rev where public.warmth_mini_items.gone;
        end loop;
      end if;
    else   -- 按錯了、改回沒做好：剛排出來、還沒有人動過的下一次收回去
      update public.warmth_mini_items set gone = true, rev = new.rev, changed = clock_timestamp() where (id = nid or parent = nid) and state = '' and not gone
        and not exists (select from public.warmth_mini_items x where x.id = nid and (x.ver > 1 or x.state <> ''));
    end if;
  end if;
  -- 分給別人：跟他說一聲
  if new.duty is not null and not new.gone and new.state = '' and new.duty is distinct from new.editor and (fresh or old.duty is distinct from new.duty) and not (fresh and new.ver = 1 and new.made < now() - interval '1 minute') then
    select * into r from public.warmth_link_rooms where id = new.room_id;
    if not exists (select from public.warmth_link_blocks where user_id = new.duty and blocked_id = new.editor) then
      perform public.warmth_link__push(array[new.duty], 'mini', case when r.kind = 'group' then r.name else public.warmth_link__name(new.editor) end, '分給你一件待辦', '/link/mini/' || new.room_id || '/todo/' || new.id, 'todo:' || new.id);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists warmth_todo_told on public.warmth_mini_items;
create trigger warmth_todo_told after insert or update on public.warmth_mini_items
  for each row when (new.app = 'todo' and new.kind = 'task') execute function public.warmth_link__todo_told();

-- 到時間了：提醒負責的人；沒有分給誰，就提醒聊天室裡沒關通知的人。不寫是哪件事（鎖定畫面看得到）
create or replace function public.warmth_link__todo_ring() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare k uuid; b record; i public.warmth_mini_items; r public.warmth_link_rooms; ids uuid[]; n integer := 0; gap integer; t0 timestamptz := clock_timestamp();
begin
  -- 每個人輪流一件：一個人同時到期幾千件，不會把別人的擠到後面
  for k in select x.item from (select t.item, t.ring, row_number() over (partition by m.author order by t.ring) turn from public.warmth_todo_bells t join public.warmth_mini_items m on m.id = t.item where t.ring <= now()) x order by x.turn, x.ring limit 1000 loop
    exit when clock_timestamp() > t0 + interval '2 seconds';   -- 剩下的下一分鐘接著做
    select * into b from public.warmth_todo_bells where item = k and ring <= now() for update skip locked;
    if not found then continue; end if;
    begin   -- 一件出錯，不能讓別人的提醒和自動化都停掉
      delete from public.warmth_todo_bells where item = b.item;
      select * into i from public.warmth_mini_items where id = b.item;
      if i.gone or i.state <> '' or b.ring < now() - interval '3 hours' then continue; end if;
      select * into r from public.warmth_link_rooms where id = i.room_id;
      if r.kind = 'direct' and (public.warmth_link__is_blocked(r.a_id, r.b_id) or not public.warmth_link__is_friend(r.a_id, r.b_id)) then continue; end if;
      select array_agg(x.user_id) into ids from public.warmth_link_members x where x.room_id = r.id and (x.user_id = i.duty or i.duty is null and not x.muted)
        and not exists (select from public.warmth_link_blocks k where k.user_id = x.user_id and k.blocked_id = i.author);
      gap := round(extract(epoch from i.due - now()) / 60);
      perform set_config('warmth.from', coalesce(i.author::text, ''), true);
      perform public.warmth_link__push(ids, 'mini', case when r.kind = 'group' then r.name else '共同待辦' end,
        case when gap < 1 then '有一件待辦到期了' when gap < 60 then '有一件待辦 ' || gap || ' 分鐘後到期' when gap < 1440 then '有一件待辦 ' || round(gap / 60.0) || ' 小時後到期' else '有一件待辦 ' || round(gap / 1440.0) || ' 天後到期' end,
        '/link/mini/' || r.id || '/todo/' || i.id, 'todo:' || i.id, interval '0');
      n := n + 1;
    exception when others then
      raise notice '待辦 % 沒有提醒：%', b.item, sqlerrm;
      if sqlstate <> '55P03' then delete from public.warmth_todo_bells where item = b.item; end if;   -- 不是在等鎖：不要每分鐘都再錯一次
    end;
  end loop;
  perform set_config('warmth.from', '', true);
  return n;
end $$;

-- 分給我、還沒做好的：放進「待辦與行事曆」。只讀不複製，勾了就是勾原本那一件
create or replace function public.warmth_link_todo_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', now(), 'items', coalesce(jsonb_agg(x.j order by x.due nulls last, x.made), '[]'::jsonb)) from (
    select i.due, i.made, jsonb_strip_nulls(jsonb_build_object('id', i.id, 'room', i.room_id, 'ver', i.ver, 'title', i.title, 'due', i.due, 'repeat', i.data -> 'repeat',
        'name', case when r.kind = 'group' then r.name else coalesce(nullif(f.remark, ''), p.nickname) end)) j
      from (select public.warmth_link__me() id offset 0) me join public.warmth_link_members m on m.user_id = me.id join public.warmth_link_rooms r on r.id = m.room_id and r.parent is null
        join public.warmth_mini_items i on i.room_id = r.id and i.app = 'todo' and i.kind = 'task' and i.duty = me.id and i.state = '' and not i.gone
        left join public.warmth_link_profiles p on r.kind = 'direct' and p.id = case when r.a_id = me.id then r.b_id else r.a_id end
        left join public.warmth_link_friends f on f.user_id = me.id and f.friend_id = p.id
     where (r.kind = 'group' or f.friend_id is not null and not public.warmth_link__is_blocked(me.id, p.id))
       and not exists (select from public.warmth_link_blocks b where b.user_id = me.id and b.blocked_id = i.author)
     order by i.due nulls last, i.made limit 100) x
$$;

/* ==================== 自訂小程式 ==================== */
create table if not exists public.warmth_mini_programs (
  item uuid not null references public.warmth_mini_items(id) on delete cascade,
  ver integer not null,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  html text not null check (length(html) between 40 and 150000),
  note text not null default '' check (char_length(note) <= 120),
  author uuid references public.warmth_link_profiles(id) on delete set null,
  at timestamptz not null default clock_timestamp(),
  primary key (item, ver)
);
create index if not exists warmth_mini_programs_author on public.warmth_mini_programs (author);
create index if not exists warmth_mini_programs_room on public.warmth_mini_programs (room_id);
-- 程式佔的空間算在聊天室的照片空間裡，刪掉就還回去
create or replace function public.warmth_link__forge_bytes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then update public.warmth_mini_rooms set bytes = greatest(0, bytes - octet_length(old.html)) where room_id = old.room_id;
  else update public.warmth_mini_rooms set bytes = bytes + octet_length(new.html) where room_id = new.room_id; end if;
  return null;
end $$;
drop trigger if exists warmth_forge_bytes on public.warmth_mini_programs;
create trigger warmth_forge_bytes after insert or delete on public.warmth_mini_programs for each row execute function public.warmth_link__forge_bytes();

create or replace function public.warmth_link__forge_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare on_ boolean := coalesce(current_setting('warmth.forge', true), '') = 'on'; d jsonb := new.data; up public.warmth_mini_items; boss boolean;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if new.kind = 'app' then
    if not on_ then
      if tg_op = 'INSERT' then raise exception 'LINK_BAD: 小程式要從「自訂小程式」裡放進來'; end if;
      -- 名字、說明、圖示可以改；哪一版、誰做的、多大，只有存程式的那一支能寫
      d := (d - 'v' - 'size' - 'maker' - 'ai') || jsonb_strip_nulls(jsonb_build_object('v', old.data -> 'v', 'size', old.data -> 'size', 'maker', old.data -> 'maker', 'ai', old.data -> 'ai'));
    end if;
    if not new.gone and btrim(new.title) = '' then raise exception 'LINK_BAD: 幫它取個名字'; end if;
    perform public.warmth_link__safe(coalesce(d ->> 'about', ''));
    new.data := jsonb_strip_nulls(d || jsonb_build_object('about', nullif(public.warmth_link__line(d ->> 'about', 60), '')));
    return new;
  end if;
  -- 小程式存的資料。slot 是它自己取的分類：my_ 開頭的只有寫的人能改，luck_ 開頭的由伺服器抽號碼、之後不能改
  if new.parent is null or new.slot !~ '^[a-z][a-z0-9_]{0,23}$' then raise exception 'LINK_BAD: 小程式存的資料格式不對'; end if;
  select * into up from public.warmth_mini_items where id = new.parent;
  if up.kind is distinct from 'app' then raise exception 'LINK_BAD: 小程式存的資料格式不對'; end if;
  if tg_op = 'INSERT' then
    if (select count(*) from public.warmth_mini_items where parent = new.parent and not gone) >= 1500 then raise exception 'LINK_LIMIT: 這個小程式存滿了（1500 筆），先清掉一些'; end if;
    if new.slot like 'luck\_%' then new.data := new.data || jsonb_build_object('luck', round(random()::numeric, 9)); end if;
    return new;
  end if;
  if new.parent is distinct from old.parent then raise exception 'LINK_BAD: 小程式存的資料格式不對'; end if;
  boss := up.author is not distinct from new.editor or public.warmth_link__lead(new.room_id, new.editor);
  if new.slot like 'my\_%' and old.author is distinct from new.editor and not (boss and new.gone is distinct from old.gone) then raise exception 'LINK_FORBIDDEN: 這一筆只有寫的人能改'; end if;
  if new.slot like 'luck\_%' and (new.data is distinct from old.data or new.gone is distinct from old.gone and not boss) then raise exception 'LINK_FORBIDDEN: 抽出來的結果不能改'; end if;
  return new;
end $$;
drop trigger if exists warmth_forge_item on public.warmth_mini_items;
create trigger warmth_forge_item before insert or update of title, data, gone, parent, body on public.warmth_mini_items
  for each row when (new.app = 'forge') execute function public.warmth_link__forge_item();

-- 放進聊天室，或存成新的一版。留最近 6 版。p_ver＝我看到的那一筆（別人剛改過就回最新的，不蓋掉）
-- p_by＝這段程式是誰寫的（退版時是原本那個人，不是按退版的人，畫面上的「誰做的」才不會騙人）
create or replace function public.warmth_link__forge_put(p_room uuid, p_id uuid, p_item jsonb, p_ver integer, p_by uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); r jsonb; n integer; h text := coalesce(p_item ->> 'html', ''); d jsonb;
begin
  if p_id is null or jsonb_typeof(p_item) is distinct from 'object' then raise exception 'LINK_BAD: 內容的格式不對'; end if;
  if length(h) < 40 then raise exception 'LINK_BAD: 裡面沒有程式'; end if;
  if length(h) > 150000 then raise exception 'LINK_TOO_BIG: 程式太大了，最多 15 萬字'; end if;
  perform public.warmth_link__hit(me, 'forge', 40, interval '1 day', '今天存太多次了，明天再試');
  select coalesce(max(ver), 0) + 1 into n from public.warmth_mini_programs where item = p_id;
  d := jsonb_build_object('icon', case when p_item ->> 'icon' ~ '^[a-z][a-z0-9-]{1,30}$' then p_item -> 'icon' end, 'tone', case when p_item ->> 'tone' ~ '^t[0-7]$' then p_item -> 'tone' end,
    'about', p_item -> 'about', 'tpl', case when p_item ->> 'tpl' ~ '^[a-z]{2,16}$' then p_item -> 'tpl' end, 'ai', case when p_item -> 'ai' = 'true'::jsonb then true end, 'v', n, 'size', length(h), 'maker', p_by);
  perform set_config('warmth.forge', 'on', true);
  r := public.warmth_link_mini_put(p_room, 'forge', 'app', p_id, jsonb_build_object('title', p_item -> 'title', 'data', d), p_ver);
  perform set_config('warmth.forge', '', true);
  if r ? 'conflict' or r ? 'again' then return r; end if;
  insert into public.warmth_mini_programs(item, ver, room_id, html, note, author) values (p_id, n, rid, h, public.warmth_link__line(p_item ->> 'note', 120), p_by);
  delete from public.warmth_mini_programs where item = p_id and ver <= n - 6;
  perform public.warmth_link__fits('room', (select bytes from public.warmth_mini_rooms where room_id = rid), 0, '這個聊天室的空間滿了（%s MB），先刪掉一些');
  return r;
end $$;
create or replace function public.warmth_link_forge_save(p_room uuid, p_id uuid, p_item jsonb, p_ver integer default null) returns jsonb
language sql volatile security definer set search_path = '' as $$ select public.warmth_link__forge_put(p_room, p_id, p_item, p_ver, public.warmth_link__me()) $$;

create or replace function public.warmth_link__forge_app(p_id uuid, p_me uuid, p_write boolean default false) returns public.warmth_mini_items
language plpgsql stable security definer set search_path = '' as $$
declare i public.warmth_mini_items;
begin
  select * into i from public.warmth_mini_items where id = p_id and app = 'forge' and kind = 'app';
  if i.id is null or not exists (select from public.warmth_link_members where room_id = i.room_id and user_id = p_me)
    or exists (select from public.warmth_link_blocks where user_id = p_me and blocked_id = i.author) then raise exception 'LINK_NOT_FOUND: 找不到這個小程式'; end if;
  perform public.warmth_link__mini_room(i.room_id, p_me, p_write);
  if i.gone then raise exception 'LINK_GONE: 這個小程式已經被移除'; end if;
  return i;
end $$;

create or replace function public.warmth_link_forge_code(p_id uuid, p_v integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items := public.warmth_link__forge_app(p_id, me); p public.warmth_mini_programs;
begin
  select * into p from public.warmth_mini_programs where item = i.id and ver = coalesce(p_v, (i.data ->> 'v')::integer);
  if p.item is null then raise exception 'LINK_GONE: 這一版已經不在了'; end if;
  return jsonb_build_object('v', p.ver, 'html', p.html, 'author', p.author, 'at', p.at, 'note', p.note);
end $$;

create or replace function public.warmth_link_forge_past(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items := public.warmth_link__forge_app(p_id, me);
begin
  return jsonb_build_object('now', i.data -> 'v', 'past', (select coalesce(jsonb_agg(jsonb_build_object('v', ver, 'author', author, 'at', at, 'note', note, 'size', length(html)) order by ver desc), '[]'::jsonb) from public.warmth_mini_programs where item = i.id));
end $$;

-- 退回某一版：把那一版抄成最新的一版，中間的還在
create or replace function public.warmth_link_forge_back(p_id uuid, p_v integer) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items := public.warmth_link__forge_app(p_id, me, true); h text; who uuid;
begin
  select html, author into h, who from public.warmth_mini_programs where item = i.id and ver = p_v;
  if h is null then raise exception 'LINK_GONE: 這一版已經不在了'; end if;
  return public.warmth_link__forge_put(i.room_id, i.id, i.data || jsonb_build_object('title', i.title, 'html', h, 'note', '退回第 ' || p_v || ' 版'), i.ver, who);
end $$;

-- 檢舉（0406 的 report_send 會叫這一支）：對象是寫這一版的人，證據是名稱、說明和程式的開頭
create or replace function public.warmth_link__reported_forge(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i public.warmth_mini_items; p public.warmth_mini_programs;
begin
  if coalesce(p_ref, '') !~ '^[0-9a-f-]{36}$' then return null; end if;
  i := public.warmth_link__forge_app(p_ref::uuid, p_me);
  select * into p from public.warmth_mini_programs where item = i.id and ver = (i.data ->> 'v')::integer;
  return jsonb_build_object('owner', coalesce(p.author, i.author), 'text', '自訂小程式「' || i.title || '」第 ' || (i.data ->> 'v') || ' 版 ' || coalesce(i.data ->> 'about', '') || E'\n' || left(coalesce(p.html, ''), 900));
end $$;

/* ==================== 自動化 ==================== */
create table if not exists public.warmth_mini_flow_next (
  item uuid primary key references public.warmth_mini_items(id) on delete cascade,
  run_at timestamptz not null
);
create index if not exists warmth_mini_flow_next_at on public.warmth_mini_flow_next (run_at);
create table if not exists public.warmth_mini_flow_queue (
  id bigint generated always as identity primary key,
  item uuid not null references public.warmth_mini_items(id) on delete cascade,
  who uuid references public.warmth_link_profiles(id) on delete cascade,
  what text not null default '',
  tries integer not null default 0,
  at timestamptz not null default now()
);
create index if not exists warmth_mini_flow_queue_item on public.warmth_mini_flow_queue (item);
create index if not exists warmth_mini_flow_queue_who on public.warmth_mini_flow_queue (who);
-- 算「這一小時做了幾次」用的
create index if not exists warmth_mini_items_runs on public.warmth_mini_items (room_id, made) where app = 'flow' and kind = 'run';
create index if not exists warmth_mini_items_rules on public.warmth_mini_items (room_id) where app = 'flow' and kind = 'rule' and not gone and state = '';

create or replace function public.warmth_link__flow_when(d jsonb, p_after timestamptz) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare w jsonb := d -> 'when'; z text := public.warmth_link__cal_zone(w ->> 'tz'); t timestamptz; day_ date := (p_after at time zone z)::date;
begin
  if w ->> 't' is distinct from 'time' then return null; end if;
  if w ? 'date' then t := ((w ->> 'date')::date + (w ->> 'at')::time) at time zone z; return case when t > p_after then t end; end if;
  for k in 0 .. 8 loop
    t := (day_ + k + (w ->> 'at')::time) at time zone z;
    if t > p_after and (w -> 'days') @> to_jsonb(extract(isodow from day_ + k)::integer) then return t; end if;
  end loop;
  return null;
end $$;

-- 白話寫出「什麼時候」，給聊天裡的提示和執行紀錄
create or replace function public.warmth_link__flow_say(d jsonb) returns text
language sql stable set search_path = '' as $$
  select case d #>> '{when,t}' when 'event' then '有新的共同活動' when 'done' then '有待辦完成' when 'join' then '有人加入' when 'word' then '訊息出現「' || (d #>> '{when,w}') || '」' else '到了設定的時間' end
$$;

create or replace function public.warmth_link__flow_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d jsonb := new.data; w jsonb := d -> 'when'; t jsonb := d -> 'then'; direct boolean; txt text; x jsonb; days_ jsonb;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if new.kind = 'run' then   -- 執行紀錄只有伺服器寫得進來，之後只能刪
    if coalesce(current_setting('warmth.flow', true), '') <> 'on' and (tg_op = 'INSERT' or (new.title, new.data) is distinct from (old.title, old.data)) then raise exception 'LINK_FORBIDDEN: 執行紀錄不能改'; end if;
    return new;
  end if;
  if new.gone then return new; end if;
  -- 規則用誰的名字執行：最後決定它做什麼、把它打開的那個人。不能改別人的規則，讓別人「說」自己沒說過的話
  if tg_op = 'UPDATE' and new.state = '' and new.author is not null and new.editor is not null and new.editor <> new.author and coalesce(current_setting('warmth.flow', true), '') <> 'on'
    and (new.data, new.state, new.gone) is distinct from (old.data, old.state, old.gone) then new.author := new.editor; end if;
  if tg_op = 'UPDATE' and old.gone and (select count(*) from public.warmth_mini_items where room_id = new.room_id and app = 'flow' and kind = 'rule' and not gone) >= 20 then raise exception 'LINK_LIMIT: 這裡已經有 20 條規則了'; end if;
  if new.state not in ('', 'off') then raise exception 'LINK_BAD: 沒有這種狀態'; end if;
  if w is null or t is null then new.state := 'off'; new.data := '{}'::jsonb; return new; end if;   -- 還沒寫完的規則：放著，不會執行
  select kind = 'direct' into direct from public.warmth_link_rooms where id = new.room_id;

  case w ->> 't'
    when 'event', 'done' then x := jsonb_build_object('t', w -> 't');
    when 'join' then if direct then raise exception 'LINK_BAD: 兩個人的聊天沒有「有人加入」'; end if; x := '{"t":"join"}';
    when 'word' then
      txt := public.warmth_link__line(w ->> 'w', 20);
      if char_length(txt) < 2 then raise exception 'LINK_BAD: 關鍵字至少 2 個字'; end if;
      x := jsonb_build_object('t', 'word', 'w', txt);
    when 'time' then
      begin
        if coalesce(w ->> 'at', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'x'; end if;
        x := jsonb_build_object('t', 'time', 'at', w -> 'at', 'tz', public.warmth_link__cal_zone(w ->> 'tz'));
        if w ? 'date' then x := x || jsonb_build_object('date', ((w ->> 'date')::date)::text);
        else
          select jsonb_agg(n order by n) into days_ from (select distinct (v #>> '{}')::integer n from jsonb_array_elements(w -> 'days') v where v #>> '{}' ~ '^[1-7]$') q;
          if days_ is null then raise exception 'x'; end if;
          x := x || jsonb_build_object('days', days_);
        end if;
      exception when others then raise exception 'LINK_BAD: 時間的設定不對，再選一次'; end;
    else raise exception 'LINK_BAD: 沒有這種時機';
  end case;
  d := jsonb_build_object('when', x);

  txt := left(btrim(regexp_replace(coalesce(t ->> 'text', ''), '[[:cntrl:]]+', ' ', 'g')), 120);
  if txt = '' then raise exception 'LINK_BAD: 寫一下要說什麼'; end if;
  perform public.warmth_link__safe(txt || ' ' || coalesce(x ->> 'w', ''));
  case t ->> 't'
    when 'say' then x := jsonb_build_object('t', 'say', 'loud', t -> 'loud' = 'true'::jsonb);
    when 'todo' then x := jsonb_strip_nulls(jsonb_build_object('t', 'todo', 'days', public.warmth_link__int(t, 'days', 0, 60)));
    when 'event' then
      if coalesce(t ->> 'at', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'LINK_BAD: 活動要有時間'; end if;
      x := jsonb_build_object('t', 'event', 'days', coalesce(public.warmth_link__int(t, 'days', 1, 60), 7), 'at', t -> 'at');
    when 'news' then if direct then raise exception 'LINK_BAD: 兩個人的聊天沒有公告'; end if; x := '{"t":"news"}';
    else raise exception 'LINK_BAD: 沒有這種動作';
  end case;
  new.data := d || jsonb_build_object('then', x || jsonb_build_object('text', txt), 'tz', public.warmth_link__cal_zone(coalesce(new.data ->> 'tz', w ->> 'tz')));
  if btrim(new.title) = '' then new.title := left(txt, 40); end if;
  if new.state = '' and d #>> '{when,t}' = 'time' and public.warmth_link__flow_when(new.data, now()) is null then
    if tg_op = 'INSERT' or old.data -> 'when' is distinct from new.data -> 'when' or old.state <> '' then raise exception 'LINK_BAD: 這個時間已經過了，再選一次'; end if;
    new.state := 'off';
  end if;
  return new;
end $$;
drop trigger if exists warmth_flow_item on public.warmth_mini_items;
create trigger warmth_flow_item before insert or update on public.warmth_mini_items
  for each row when (new.app = 'flow') execute function public.warmth_link__flow_item();

create or replace function public.warmth_link__flow_told() returns trigger
language plpgsql security definer set search_path = '' as $$
declare live boolean := not new.gone and new.state = ''; was boolean := false; t timestamptz; word_ boolean := new.data #>> '{when,t}' = 'word';
begin
  if tg_op = 'UPDATE' then
    was := not old.gone and old.state = '';
    if (live, new.data) is not distinct from (was, old.data) then return null; end if;
  end if;
  t := case when live then public.warmth_link__flow_when(new.data, now()) end;
  if t is null then delete from public.warmth_mini_flow_next where item = new.id;
  else insert into public.warmth_mini_flow_next(item, run_at) values (new.id, t) on conflict (item) do update set run_at = excluded.run_at; end if;
  if not live then delete from public.warmth_mini_flow_queue where item = new.id; end if;
  -- 會看訊息的規則：打開、改字、關掉，聊天室裡每個人都看得到
  if coalesce(current_setting('warmth.flow', true), '') <> 'on' then
    if live and word_ and (not was or old.data #>> '{when,w}' is distinct from new.data #>> '{when,w}') then
      perform public.warmth_link__sys(new.room_id, new.editor, public.warmth_link__name(new.editor) || ' 開啟了自動化：訊息出現「' || (new.data #>> '{when,w}') || '」時執行', jsonb_build_object('app', 'flow', 'item', new.id), false);
    elsif was and old.data #>> '{when,t}' = 'word' and not (live and word_) then
      perform public.warmth_link__sys(new.room_id, new.editor, public.warmth_link__name(new.editor) || ' 關閉了自動化：訊息出現「' || (old.data #>> '{when,w}') || '」時執行', jsonb_build_object('app', 'flow', 'item', new.id), false);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists warmth_flow_told on public.warmth_mini_items;
create trigger warmth_flow_told after insert or update on public.warmth_mini_items
  for each row when (new.app = 'flow' and new.kind = 'rule') execute function public.warmth_link__flow_told();

-- 記一筆執行紀錄，只留最近 60 筆
create or replace function public.warmth_link__flow_log(i public.warmth_mini_items, p_ok boolean, p_title text, p_why text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := public.warmth_link__mini_rev(i.room_id);
begin
  insert into public.warmth_mini_items(id, room_id, app, kind, parent, title, data, rev, ver) values (gen_random_uuid(), i.room_id, 'flow', 'run', i.id, left(p_title, 120),
    jsonb_strip_nulls(jsonb_build_object('ok', p_ok, 'why', left(p_why, 120), 'when', i.data #> '{when,t}', 'then', i.data #> '{then,t}')), v, 1);
  update public.warmth_mini_items set gone = true, rev = v, changed = clock_timestamp() where room_id = i.room_id and app = 'flow' and kind = 'run' and not gone
    and id not in (select id from public.warmth_mini_items where room_id = i.room_id and app = 'flow' and kind = 'run' and not gone order by made desc limit 60);
end $$;

-- 真的去做。做的事都直接寫資料表，不經過會再觸發規則的那幾條路
create or replace function public.warmth_link__flow_do(i public.warmth_mini_items, p_who uuid, p_what text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; a jsonb := i.data -> 'then'; txt text; z text := public.warmth_link__cal_zone(i.data ->> 'tz'); v bigint; n uuid := gen_random_uuid(); due_ timestamptz; ids uuid[]; boss uuid := i.author; label text;
begin
  select * into r from public.warmth_link_rooms where id = i.room_id;
  if boss is null or not exists (select from public.warmth_link_members where room_id = r.id and user_id = boss) or not public.warmth_link__lead(r.id, boss) then raise exception 'LINK_FORBIDDEN: 建立規則的人已經不是管理者'; end if;
  if r.kind = 'direct' and (public.warmth_link__is_blocked(r.a_id, r.b_id) or not public.warmth_link__is_friend(r.a_id, r.b_id)) then raise exception 'LINK_NOT_FRIEND: 你們現在不是好友'; end if;
  txt := left(replace(replace(a ->> 'text', '{誰}', coalesce(public.warmth_link__name(p_who), '有人')), '{什麼}', coalesce(nullif(p_what, ''), '這件事')), 160);
  perform public.warmth_link__safe(txt);
  label := case a ->> 't' when 'say' then '提醒：' when 'todo' then '新增待辦：' when 'event' then '提議活動：' else '發布公告：' end || txt;
  case a ->> 't'
    when 'say' then
      perform public.warmth_link__sys(r.id, boss, txt, jsonb_build_object('app', 'flow', 'item', i.id, 'auto', true), false);
      if a -> 'loud' = 'true'::jsonb then
        select array_agg(x.user_id) into ids from public.warmth_link_members x where x.room_id = r.id and not x.muted and not exists (select from public.warmth_link_blocks b where b.user_id = x.user_id and b.blocked_id = boss);
        perform set_config('warmth.from', boss::text, true);
        perform public.warmth_link__push(ids, 'mini', case when r.kind = 'group' then r.name else '自動化' end, '有一則自動提醒', '/link/room/' || r.id, 'flow:' || i.id);
        perform set_config('warmth.from', '', true);
      end if;
    when 'todo' then
      if (select count(*) from public.warmth_mini_items where room_id = r.id and app = 'todo' and kind = 'task' and not gone) >= 3000 then raise exception 'LINK_LIMIT: 待辦已經放滿了'; end if;
      due_ := case when a ? 'days' then ((now() at time zone z)::date + (a ->> 'days')::integer + time '21:00') at time zone z end;
      if due_ < now() then due_ := ((now() at time zone z)::date + time '23:59') at time zone z; end if;
      v := public.warmth_link__mini_rev(r.id);
      insert into public.warmth_mini_items(id, room_id, app, kind, author, title, due, data, pos, rev, ver, editor) values (n, r.id, 'todo', 'task', boss, left(txt, 120), due_, jsonb_build_object('flow', i.id), extract(epoch from now()), v, 1, boss);
      insert into public.warmth_mini_apps(room_id, app, adder, pos) values (r.id, 'todo', boss, (select count(*) from public.warmth_mini_apps where room_id = r.id)) on conflict do nothing;
    when 'event' then
      if (select count(*) from public.warmth_mini_items where room_id = r.id and app = 'calendar' and kind = 'event' and not gone) >= 1500 then raise exception 'LINK_LIMIT: 共同日程已經放滿了'; end if;
      due_ := ((now() at time zone z)::date + (a ->> 'days')::integer + (a ->> 'at')::time) at time zone z;
      v := public.warmth_link__mini_rev(r.id);
      insert into public.warmth_mini_items(id, room_id, app, kind, author, title, due, state, data, rev, ver, editor, hands) values (n, r.id, 'calendar', 'event', boss, left(txt, 120), due_, 'ask', jsonb_build_object('tz', z, 'flow', i.id), v, 1, boss,
        i.hands || case when strpos(a ->> 'text', '{什麼}') > 0 then array(select user_id from public.warmth_link_members where room_id = r.id and user_id <> boss) else '{}' end);   -- 「什麼」是別人寫的標題：AI 要大家都同意才讀
      insert into public.warmth_mini_apps(room_id, app, adder, pos) values (r.id, 'calendar', boss, (select count(*) from public.warmth_mini_apps where room_id = r.id)) on conflict do nothing;
      perform public.warmth_link__post(r.id, boss, 'activity', left(txt, 60), jsonb_build_object('type', 'mini', 'activity', n, 'app', 'calendar', 'kind', 'event', 'item', n), 'flow:' || n, left(txt, 60));
    when 'news' then
      if not public.warmth_link__may(r.id, boss, 'announce') then raise exception 'LINK_FORBIDDEN: 建立規則的人不能發公告'; end if;
      if (select count(*) from public.warmth_group_news where room_id = r.id) >= 500 then raise exception 'LINK_LIMIT: 公告太多了，先刪掉一些舊的'; end if;
      insert into public.warmth_group_news(id, room_id, author, title, body) values (n, r.id, boss, left(txt, 60), case when char_length(txt) > 60 then txt else '' end);
      perform public.warmth_link__sys(r.id, boss, '自動化發布了公告「' || left(txt, 60) || '」', jsonb_build_object('news', n));
      perform public.warmth_link__notice_sync(r.id);
  end case;
  perform public.warmth_link__flow_log(i, true, label, null);
  perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = r.id), 'mini');
end $$;

-- 執行一條規則。算次數、記錄、出錯只記在紀錄裡。回傳 false＝現在鎖住了，等一下再試
create or replace function public.warmth_link__flow_run(p_item uuid, p_who uuid, p_what text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare i public.warmth_mini_items; n integer; bad integer; was text := current_setting('lock_timeout'); ok boolean := true; msg text;
begin
  select * into i from public.warmth_mini_items where id = p_item and app = 'flow' and kind = 'rule' and not gone and state = '';
  if i.id is null then return true; end if;
  perform set_config('warmth.flow', 'on', true); perform set_config('lock_timeout', '400ms', true);
  begin
    perform 1 from public.warmth_mini_rooms where room_id = i.room_id for update;   -- 同一個聊天室一次做一條，次數才算得準
    select count(*) filter (where data ->> 'ok' = 'true'), count(*) filter (where data ->> 'ok' = 'false' and parent = i.id and made > i.changed) into n, bad from public.warmth_mini_items where room_id = i.room_id and app = 'flow' and kind = 'run' and made > now() - interval '1 hour';
    if bad >= 3 then null;   -- 改過之後，這一小時已經三次做不成（紀錄裡寫了原因）：先不試。不算的話，一次勾完一百件待辦，每件都把二十條做不成的規則全部再試一遍，整個群鎖住四十秒
    elsif n >= 30 then
      if not exists (select from public.warmth_mini_items where room_id = i.room_id and app = 'flow' and kind = 'run' and not gone and data ->> 'why' like '這一小時%' and made > now() - interval '1 hour') then
        perform public.warmth_link__flow_log(i, false, '暫停執行', '這一小時已經執行 30 次，先休息一下'); end if;
    else
      begin perform public.warmth_link__flow_do(i, p_who, p_what);
      exception when lock_not_available or deadlock_detected then raise;
      when others then
        msg := case when sqlerrm ~ '^LINK_[A-Z_]+:' then btrim(regexp_replace(sqlerrm, '^LINK_[A-Z_]+:', '')) else '沒有做成功' end;
        perform public.warmth_link__flow_log(i, false, coalesce(i.title, ''), msg);
        if sqlerrm like 'LINK_FORBIDDEN%' then update public.warmth_mini_items set state = 'off', rev = public.warmth_link__mini_rev(i.room_id), ver = ver + 1, changed = clock_timestamp() where id = i.id; end if;
      end;
    end if;
  exception when lock_not_available or deadlock_detected then ok := false;
  when others then raise notice '自動化 % 沒有執行：%', p_item, sqlerrm; end;
  perform set_config('lock_timeout', was, true); perform set_config('warmth.flow', '', true);
  return ok;
end $$;

create or replace function public.warmth_link__flow_fire(p_room uuid, p_on text, p_who uuid, p_what text, p_body text default '') returns void
language plpgsql volatile security definer set search_path = '' as $$
declare k record; b text := lower(p_body); busy boolean := false; rest boolean; bad uuid[];
begin
  -- 一次改幾百件會來這裡幾百次：這一小時已經做滿、也記過「先休息一下」的，一直做不成的，不用每一條再進去看（跟 __flow_run 同一個算法）
  select count(*) filter (where x.data ->> 'ok' = 'true') >= 30 and coalesce(bool_or(x.data ->> 'why' like '這一小時%' and not x.gone), false), coalesce(array_agg(x.parent) filter (where x.data ->> 'ok' = 'false' and x.made > r.changed), '{}') into rest, bad
    from public.warmth_mini_items x left join public.warmth_mini_items r on r.id = x.parent where x.room_id = p_room and x.app = 'flow' and x.kind = 'run' and x.made > now() - interval '1 hour';
  if rest then return; end if;
  for k in select id, author from public.warmth_mini_items where room_id = p_room and app = 'flow' and kind = 'rule' and not gone and state = '' and data #>> '{when,t}' = p_on
      and (p_on <> 'word' or strpos(b, lower(data #>> '{when,w}')) > 0) and cardinality(array_positions(bad, id)) < 3 order by pos, made limit 20 loop
    busy := busy or not public.warmth_link__flow_run(k.id, p_who, p_what);   -- 有一條等不到，剩下的就不用每條再等一次：都排到下一分鐘
    if busy then insert into public.warmth_mini_flow_queue(item, who, what) values (k.id, p_who, left(p_what, 120)); end if;
  end loop;
end $$;

-- 等整個動作都存好了才看規則（deferred）：訊息的順序、活動有沒有真的約好，到那時才確定。規則怎麼壞都不能害原本的動作失敗
create or replace function public.warmth_link__flow_seen() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m public.warmth_link_messages;
begin
  if tg_table_name = 'warmth_link_messages' then
    if not exists (select from public.warmth_mini_items where room_id = new.room_id and app = 'flow' and kind = 'rule' and not gone and state = '' and data #>> '{when,t}' = 'word') then return null; end if;
    select * into m from public.warmth_link_messages where id = new.id and recalled_at is null;
    if m.id is not null then perform public.warmth_link__flow_fire(m.room_id, 'word', m.sender_id, '', m.body); end if;
  elsif tg_table_name = 'warmth_link_members' then
    -- 開群那一刻的成員、頻道的名單不算「加入」
    if exists (select from public.warmth_link_rooms where id = new.room_id and kind = 'group' and parent is null and owner_id <> new.user_id and created_at < now())
      and exists (select from public.warmth_link_members where room_id = new.room_id and user_id = new.user_id) then perform public.warmth_link__flow_fire(new.room_id, 'join', new.user_id, ''); end if;
  elsif not (new.data ? 'flow' and new.app = 'calendar') and exists (select from public.warmth_mini_items where id = new.id and not gone and state = new.state) then
    perform public.warmth_link__flow_fire(new.room_id, case new.app when 'todo' then 'done' else 'event' end, coalesce(new.editor, new.author), new.title);
  end if;
  return null;
exception when others then raise notice '自動化沒有執行：%', sqlerrm; return null;
end $$;
drop trigger if exists warmth_flow_word on public.warmth_link_messages;
create constraint trigger warmth_flow_word after insert on public.warmth_link_messages deferrable initially deferred
  for each row when (new.kind = 'text' and new.sender_id is not null) execute function public.warmth_link__flow_seen();
drop trigger if exists warmth_flow_join on public.warmth_link_members;
create constraint trigger warmth_flow_join after insert on public.warmth_link_members deferrable initially deferred
  for each row execute function public.warmth_link__flow_seen();
drop trigger if exists warmth_flow_new on public.warmth_mini_items;
create constraint trigger warmth_flow_new after insert on public.warmth_mini_items deferrable initially deferred
  for each row when (new.app = 'calendar' and new.kind = 'event' and new.state = '' and not new.gone) execute function public.warmth_link__flow_seen();
drop trigger if exists warmth_flow_turn on public.warmth_mini_items;
create constraint trigger warmth_flow_turn after update on public.warmth_mini_items deferrable initially deferred
  for each row when (not new.gone and not old.gone and (new.app = 'calendar' and new.kind = 'event' and new.state = '' and old.state = 'ask' or new.app = 'todo' and new.kind = 'task' and new.state = 'done' and old.state <> 'done'))
  execute function public.warmth_link__flow_seen();

-- 每分鐘：到時間的規則、剛才鎖住沒做成的、該提醒的待辦
create or replace function public.warmth_link__flow_tick() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare k record; q uuid; v bigint; busy uuid[] := '{}'; i public.warmth_mini_items; t timestamptz; n integer := 0; t0 timestamptz := clock_timestamp();
begin
  -- 做完的聊天室都鎖到整輪結束：太久的話裡面的人會傳不出去，所以一輪最多幾秒，沒輪到的下一分鐘接著做。要叫的人最後一次叫（__wake_all）
  perform set_config('lock_timeout', '400ms', true); perform set_config('warmth.wakes', ';', true);
  -- 每個人輪流一條；正忙著的聊天室這一輪不再等它，不然它的幾十條規則每條都等一次，就輪不到別人
  for v in select x.id from (select f.id, row_number() over (partition by m.author order by f.id) turn from public.warmth_mini_flow_queue f join public.warmth_mini_items m on m.id = f.item) x order by x.turn, x.id limit 500 loop
    exit when clock_timestamp() > t0 + interval '2 seconds';
    select f.*, m.room_id into k from public.warmth_mini_flow_queue f join public.warmth_mini_items m on m.id = f.item where f.id = v for update of f skip locked;
    if not found then continue; end if;
    if k.tries >= 10 or k.at < now() - interval '1 hour' then delete from public.warmth_mini_flow_queue where id = k.id; n := n + 1;
    elsif k.room_id = any (busy) then continue;
    elsif public.warmth_link__flow_run(k.item, k.who, k.what) then delete from public.warmth_mini_flow_queue where id = k.id; n := n + 1;
    else busy := busy || k.room_id; update public.warmth_mini_flow_queue set tries = tries + 1 where id = k.id; end if;
  end loop;
  for q in select x.item from (select f.item, f.run_at, row_number() over (partition by m.author order by f.run_at) turn from public.warmth_mini_flow_next f join public.warmth_mini_items m on m.id = f.item where f.run_at <= now()) x order by x.turn, x.run_at limit 500 loop
    exit when clock_timestamp() > t0 + interval '4 seconds';
    select * into k from public.warmth_mini_flow_next where item = q and run_at <= now() for update skip locked;
    if not found then continue; end if;
    begin   -- 一條規則出錯，不能讓所有聊天室的自動化都停掉
      select * into i from public.warmth_mini_items where id = k.item;
      if i.room_id = any (busy) then continue; end if;
      -- 伺服器停了很久才回來：超過兩小時的就跳過，不要半夜補一堆提醒
      if k.run_at > now() - interval '2 hours' and not public.warmth_link__flow_run(k.item, null, '') then busy := busy || i.room_id; continue; end if;
      t := public.warmth_link__flow_when(i.data, now());
      if t is not null then update public.warmth_mini_flow_next set run_at = t where item = k.item;
      else   -- 只有一次的：做完就關掉
        delete from public.warmth_mini_flow_next where item = k.item;
        perform set_config('warmth.flow', 'on', true);
        update public.warmth_mini_items set state = 'off', rev = public.warmth_link__mini_rev(i.room_id), ver = ver + 1, changed = clock_timestamp() where id = k.item and state = '';
        perform set_config('warmth.flow', '', true);
      end if;
      n := n + 1;
    exception when lock_not_available then busy := busy || i.room_id;   -- 那個聊天室正忙著：下一分鐘再做
    when others then
      raise notice '自動化 % 沒有排下一次：%', k.item, sqlerrm;
      delete from public.warmth_mini_flow_next where item = k.item;   -- 不要每分鐘都再錯一次；改一下規則就會重新排
    end;
  end loop;
  n := n + public.warmth_link__todo_ring();
  perform public.warmth_link__wake_all();
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-flow-tick', '* * * * *', 'select public.warmth_link__flow_tick()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 匯出 ---------- */
create or replace function public.warmth_link__export_forge(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'todos', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('title', title, 'note', nullif(body, ''), 'due', due, 'done', state = 'done', 'mine', duty = p_me, 'made', made)) order by made), '[]'::jsonb)
      from (
      select * from public.warmth_link__mini_wrote(p_me, array['todo'])
      union all select * from public.warmth_mini_items i where i.app = 'todo' and i.duty = p_me and i.author is distinct from p_me and not i.gone and public.warmth_link__mini_seen(p_me, i)) x where kind = 'task'),
    'programs', (select coalesce(jsonb_agg(jsonb_build_object('title', case when public.warmth_link__mini_seen(p_me, i, p.at) then i.title end, 'version', p.ver, 'at', p.at, 'html', p.html) order by p.at), '[]'::jsonb)
      from public.warmth_mini_programs p join public.warmth_mini_items i on i.id = p.item and not i.gone where p.author = p_me),
    'records', (select coalesce(jsonb_agg(jsonb_build_object('app', case when public.warmth_link__mini_seen(p_me, u, i.changed) then u.title end, 'group', i.slot, 'data', i.data, 'at', i.made) order by i.made), '[]'::jsonb)
      from public.warmth_link__mini_wrote(p_me, array['forge']) i join public.warmth_mini_items u on u.id = i.parent where i.kind = 'store'),
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'rule', data, 'on', state = '', 'made', made) order by made), '[]'::jsonb)
      from public.warmth_link__mini_wrote(p_me, array['flow']) where kind = 'rule'))
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_game_later', 'warmth_todo_bells', 'warmth_mini_programs', 'warmth_mini_flow_next', 'warmth_mini_flow_queue'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__card_game', 'warmth_link_game_new', 'warmth_link_game_look', 'warmth_link_game_later', 'warmth_link__todo_next',
    'warmth_link__todo_item', 'warmth_link__todo_told', 'warmth_link__todo_ring', 'warmth_link_todo_mine', 'warmth_link__forge_bytes',
    'warmth_link__forge_item', 'warmth_link__forge_put', 'warmth_link_forge_save', 'warmth_link__forge_app', 'warmth_link_forge_code',
    'warmth_link_forge_past', 'warmth_link_forge_back', 'warmth_link__reported_forge', 'warmth_link__flow_when', 'warmth_link__flow_say',
    'warmth_link__flow_item', 'warmth_link__flow_told', 'warmth_link__flow_log', 'warmth_link__flow_do', 'warmth_link__flow_run',
    'warmth_link__flow_fire', 'warmth_link__flow_seen', 'warmth_link__flow_tick', 'warmth_link__export_forge']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

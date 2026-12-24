-- 真人好友的畫面要用的、已經整理好的資料：好友頁、時間軸、群聊清單、群成員和我的關係；加上好友申請的通知與紀念日提醒。
-- 通訊錄、申請、標籤、分組、共同暱稱、紀念日本身在 20270311，這裡不重複，只把好幾張表拼成一個畫面要的樣子。
-- 可以重複執行。內容一律經過這裡的函式拿，資料表不直接開放。
begin;
set local lock_timeout = '5s';

/* ---------- 好友頁 ---------- */
-- 我們都認識的人（只給編號，畫面自己從通訊錄拿名字）。對方關掉「共同好友」就整個不給；
-- 中間那個人自己關掉的，也不會讓別人從這裡看出來他認識誰
create or replace function public.warmth_link__common(me uuid, p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.warmth_link__can(p, 'mutual') then (
    select coalesce(jsonb_agg(x.friend_id order by x.created_at), '[]'::jsonb) from public.warmth_link_friends x
      join public.warmth_link_friends y on y.user_id = p and y.friend_id = x.friend_id
     where x.user_id = me and public.warmth_link__can(x.friend_id, 'mutual')) end
$$;

-- 一位好友的全部：跟通訊錄的一列同樣的欄位，再加上最近在線、共同暱稱的提議、共同好友、一起在的群、紀念日。
-- 不是好友時只回 state。gone＝對方刪掉我或封鎖我（兩種看起來一模一樣），我這邊還留著聊天室
create or replace function public.warmth_link_friend(p_friend uuid, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); p public.warmth_link_profiles; f public.warmth_link_friends; x public.warmth_link_pairs;
  v_room uuid; v_state text; v_face text; v_avatar text; seen_ok boolean;
begin
  select * into p from public.warmth_link_profiles where id = p_friend;
  if p.id is null then return jsonb_build_object('state', 'none'); end if;
  perform public.warmth_link__hit(me, 'people', 900, interval '10 minutes', '看得太快了，等一下再試');
  v_state := public.warmth_link__state(me, p.id);
  select r.id into v_room from public.warmth_link_rooms r join public.warmth_link_members m on m.room_id = r.id and m.user_id = me
   where r.kind = 'direct' and r.a_id = least(me, p.id) and r.b_id = greatest(me, p.id);
  v_face := left(md5(coalesce(p.avatar, '')), 10);
  v_avatar := case when p_known ->> p.id::text = v_face then null else p.avatar end;
  if v_state <> 'friend' then
    if v_room is null or v_state = 'blocked' then return jsonb_build_object('state', v_state); end if;
    return jsonb_build_object('state', 'gone', 'asked', v_state = 'pending_out', 'asks', v_state = 'pending_in', 'id', p.id, 'nickname', p.nickname, 'face', v_face, 'avatar', v_avatar, 'room', v_room);
  end if;
  select * into f from public.warmth_link_friends where user_id = me and friend_id = p.id;
  select * into x from public.warmth_link_pairs where a = least(me, p.id) and b = greatest(me, p.id);
  seen_ok := p.presence <> 'hidden' and not public.warmth_link__minor(p.id);
  return jsonb_build_object('state', 'friend', 'id', p.id, 'nickname', p.nickname, 'handle', p.handle, 'sign', p.sign, 'face', v_face, 'avatar', v_avatar,
      'remark', f.remark, 'memo', f.memo, 'folder', f.folder, 'starred', f.starred, 'hidden', f.hidden, 'special', f.special, 'ring', f.ring,
      'since', f.created_at, 'source', f.source, 'see_me', f.see_me, 'see_them', f.see_them, 'messages', f.messages_on, 'invites', f.invites_on,
      'tags', (select coalesce(jsonb_agg(t.tag), '[]'::jsonb) from public.warmth_link_tag_members t where t.pid = me and t.friend = p.id),
      'nick', coalesce(x.nick, ''), 'mood', public.warmth_link__mood(me, p.id), 'room', v_room,
      'online', case when seen_ok and p.active_at > now() - interval '65 seconds' then p.presence end)
    || jsonb_build_object('seen', case when seen_ok then date_trunc('minute', p.active_at) end,
      'want', coalesce(x.want, ''), 'want_mine', coalesce(x.want_by = me, false), 'nick_at', x.nick_at,
      'common', public.warmth_link__common(me, p.id),
      'groups', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'n', g.n) order by g.at desc), '[]'::jsonb) from (
          select r.id, r.name, coalesce(r.last_at, r.created_at) at, (select count(*) from public.warmth_link_members c where c.room_id = r.id) n
            from public.warmth_link_rooms r join public.warmth_link_members m on m.room_id = r.id and m.user_id = me join public.warmth_link_members o on o.room_id = r.id and o.user_id = p.id
           where r.kind = 'group' and r.parent is null order by at desc limit 60) g),
      'days', public.warmth_link_days(p.id) -> 'days');
end $$;

/* ---------- 時間軸 ---------- */
-- 小程式的東西各自把日期放在不同的欄位。只記得哪一年、哪個月、哪個季節的，排在那段時間的開頭；沒寫或寫得不對就用放進去的那一天
create or replace function public.warmth_link__day_of(p_data jsonb, p_at timestamptz) returns date
language plpgsql stable security definer set search_path = '' as $$
declare v text; made date := (p_at at time zone 'Asia/Taipei')::date;
begin
  foreach v in array array[p_data ->> 'date', p_data ->> 'day', p_data ->> 'start', p_data ->> 'from'] loop
    begin
      if v ~ '^\d{4}-\d{2}-\d{2}' then return left(v, 10)::date; end if;
      if v ~ '^\d{4}-\d{2}$' then return least((v || '-01')::date, made); end if;
      if v ~ '^\d{4}$' then return least((v || case p_data ->> 'rough' when '春天' then '-04' when '夏天' then '-07' when '秋天' then '-10' when '冬天' then '-12' when '年底' then '-12' else '-01' end || '-01')::date, made); end if;
    exception when others then null; end;
  end loop;
  return made;
end $$;

-- 只放兩個人都看得到的事：成為好友、共同暱稱、共同的日子、共同記憶、相冊、時間膠囊、旅行、足跡（還有我自己寫的，標明只有我看得到）。
-- 不會出現聊天內容。p_before＝上一頁最後一筆的 { at, id }
create or replace function public.warmth_link_timeline(p_friend uuid, p_before jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_a uuid := least(me, p_friend); v_b uuid := greatest(me, p_friend); v_room uuid; cut timestamptz; cut_id text; today date := (now() + interval '14 hours')::date; out jsonb; n integer;
begin
  if not public.warmth_link__is_friend(me, p_friend) then raise exception 'LINK_NOT_FRIEND: 你們不是好友'; end if;
  perform public.warmth_link__hit(me, 'people', 900, interval '10 minutes', '看得太快了，等一下再試');
  if p_before is not null then
    begin cut := (p_before ->> 'at')::timestamptz; cut_id := p_before ->> 'id'; exception when others then cut := null; end;
    if cut is null or cut_id is null then raise exception 'LINK_BAD: 讀不到更早的紀錄'; end if;
  end if;
  select id into v_room from public.warmth_link_rooms where kind = 'direct' and a_id = v_a and b_id = v_b;
  with it as (
    select 'friend' id, 'friend' k, f.created_at at, null::date d, '' title, '' body, '{}'::jsonb x from public.warmth_link_friends f where f.user_id = me and f.friend_id = p_friend
    union all
    select 'nick', 'nick', q.nick_at, null, q.nick, '', '{}' from public.warmth_link_pairs q where q.a = v_a and q.b = v_b and q.nick <> '' and q.nick_at is not null
    union all
    select y.id::text, y.kind, (y.day + time '12:00') at time zone 'UTC', y.day, y.title, y.body, jsonb_build_object('mine', y.author = me, 'shared', y.shared, 'yearly', y.yearly)
      from public.warmth_link_days y where y.a = v_a and y.b = v_b and y.state = 'ok' and (y.shared or y.author = me) and y.day <= today
    union all
    select z.id::text, z.app, (z.d + time '12:00') at time zone 'UTC', z.d, z.title, '', jsonb_build_object('item', z.id, 'kind', z.kind) || z.more from (
      select i.id, i.app, i.kind, i.title, case when i.app = 'capsule' and i.opens <= now() then (i.opens at time zone 'Asia/Taipei')::date
          when i.app in ('album', 'capsule') then (i.made at time zone 'Asia/Taipei')::date else public.warmth_link__day_of(i.data, i.made) end d,
        case i.app when 'album' then jsonb_build_object('n', (select count(*) from public.warmth_mini_items c where c.parent = i.id and c.kind = 'photo' and not c.gone))
          when 'capsule' then jsonb_build_object('opens', i.opens, 'open', i.opens <= now())
          -- 共同記憶可以只記得大概：畫面寫「夏天」「8 月」，不要假裝知道是哪一天
          when 'memory' then jsonb_build_object('about', case when i.data ->> 'date' ~ '^\d{4}-\d{2}-\d{2}' then null when i.data ->> 'date' ~ '^\d{4}-\d{2}$' then ltrim(right(i.data ->> 'date', 2), '0') || ' 月'
            else coalesce(nullif(left(i.data ->> 'rough', 12), ''), case when i.data ->> 'date' ~ '^\d{4}$' then '這一年' else '不記得哪天' end) end) else '{}'::jsonb end more
        from public.warmth_mini_items i
       where i.room_id = v_room and not i.gone and i.title <> '' and (i.app, i.kind) in (('memory', 'memory'), ('album', 'album'), ('capsule', 'capsule'), ('travel', 'trip'), ('trail', 'step'))
         -- 空的相冊、還沒定日期的旅行不算一件事
         and (i.app <> 'album' or exists (select from public.warmth_mini_items c where c.parent = i.id and c.kind = 'photo' and not c.gone))
         and (i.app <> 'travel' or public.warmth_link__day_of(i.data, null) is not null)
         -- 共同記憶要兩個人都同意過才算數
         and (i.app <> 'memory' or not exists (select from public.warmth_link_members m where m.room_id = v_room
            and not exists (select from public.warmth_mini_marks g where g.item = i.id and g.pid = m.user_id and g.kind = 'agree')))) z where z.d <= today)
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', s.id, 'k', s.k, 'at', s.at, 'day', s.d, 'title', nullif(s.title, ''), 'body', nullif(s.body, ''))) || s.x order by s.at desc, s.id desc) filter (where s.rn <= 40), '[]'::jsonb), count(*)
    into out, n from (select it.*, row_number() over (order by it.at desc, it.id desc) rn from it where cut is null or (it.at, it.id) < (cut, cut_id) order by it.at desc, it.id desc limit 41) s;
  return jsonb_build_object('items', out, 'more', n > 40, 'room', v_room);
end $$;

/* ---------- 群聊 ---------- */
-- 我在的群（頻道不算）。頭像拼圖要用的人每個只給一次，照片沒變就不再傳
create or replace function public.warmth_link_groups(p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); k jsonb := coalesce(p_known, '{}'::jsonb); a jsonb; b jsonb;
begin
  perform public.warmth_link__hit(me, 'people', 900, interval '10 minutes', '看得太快了，等一下再試');
  with mine as (
    select r.id, r.name, r.avatar, r.owner_id, r.created_at, coalesce(r.last_at, r.created_at) at, m.muted, m.pinned, m.joined_at
      from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id where m.user_id = me and r.kind = 'group' and r.parent is null order by at desc limit 300),
  seat as (
    select g.id room, s.user_id, count(*) over (partition by g.id) n, row_number() over (partition by g.id order by s.user_id = me, s.user_id is distinct from g.owner_id, s.joined_at, s.user_id) rn
      from mine g join public.warmth_link_members s on s.room_id = g.id),
  top as (select room, user_id, rn from seat where rn <= 4 and not exists (select from public.warmth_link_blocks x where x.user_id = me and x.blocked_id = seat.user_id))
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'face', h.face, 'avatar', case when k ->> g.id::text = h.face then null else g.avatar end,
      'n', (select max(n) from seat where seat.room = g.id), 'mine', g.owner_id = me, 'at', g.at, 'joined', g.joined_at, 'muted', g.muted, 'pinned', g.pinned,
      'people', (select coalesce(jsonb_agg(top.user_id order by top.rn), '[]'::jsonb) from top where top.room = g.id)) order by g.at desc), '[]'::jsonb),
    (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'face', q.face, 'avatar', case when k ->> p.id::text = q.face then null else p.avatar end)), '[]'::jsonb)
      from public.warmth_link_profiles p cross join lateral (select left(md5(coalesce(p.avatar, '')), 10) face) q where p.id in (select user_id from top))
    into a, b from mine g cross join lateral (select left(md5(coalesce(g.avatar, '')), 10) face) h;
  return jsonb_build_object('groups', a, 'people', b);
end $$;

-- 一個群的成員，連同我跟每個人的關係。add＝對方收好友申請、也開著「群裡可以加我」；被封鎖不會從這裡看出來
create or replace function public.warmth_link_roster(p_room uuid, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; k jsonb := coalesce(p_known, '{}'::jsonb); out jsonb;
begin
  perform public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room;
  if r.kind <> 'group' then raise exception 'LINK_BAD: 這不是群聊'; end if;
  perform public.warmth_link__hit(me, 'people', 900, interval '10 minutes', '看得太快了，等一下再試');
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'nick', m.nick, 'remark', coalesce(f.remark, ''), 'handle', case when s.state in ('friend', 'self') then p.handle end,
      'face', q.face, 'avatar', case when k ->> p.id::text = q.face then null else p.avatar end, 'owner', r.owner_id = p.id, 'state', s.state,
      'add', s.state = 'pending_in' or (s.state in ('none', 'pending_out') and p.requests_on and public.warmth_link__can(p.id, 'group')),
      'joined', m.joined_at) order by m.joined_at, p.id), '[]'::jsonb) into out
    from public.warmth_link_members m join public.warmth_link_profiles p on p.id = m.user_id
    left join public.warmth_link_friends f on f.user_id = me and f.friend_id = p.id
    cross join lateral (select left(md5(coalesce(p.avatar, '')), 10) face) q cross join lateral (select public.warmth_link__state(me, p.id) state) s
   where m.room_id = p_room;
  return jsonb_build_object('room', jsonb_build_object('id', r.id, 'name', r.name), 'people', out);
end $$;

/* ---------- 補上的動作 ---------- */
-- 陌生訊息一次清掉：等於每一則都婉拒，寫的人不會知道
create or replace function public.warmth_link_strangers_clear() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  update public.warmth_link_requests set status = 'declined', decided_at = now() where to_id = me and kind = 'talk' and status = 'pending';
  get diagnostics n = row_count;
  return jsonb_build_object('cleared', n);
end $$;

-- 標籤、同一層分組的先後：照給的編號重排，沒列到的不動
create or replace function public.warmth_link_people_sort(p_kind text, p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  if p_kind not in ('tag', 'folder') or coalesce(cardinality(p_ids), 0) not between 1 and 100 then raise exception 'LINK_BAD: 排序的內容不對'; end if;
  perform public.warmth_link__hit(me, 'sort', 240, interval '10 minutes', '改得太快了，休息一下');
  if p_kind = 'tag' then
    update public.warmth_link_tags t set pos = o.n from unnest(p_ids) with ordinality o(id, n) where t.id = o.id and t.pid = me and t.pos <> o.n;
  else
    update public.warmth_link_folders t set pos = o.n from unnest(p_ids) with ordinality o(id, n) where t.id = o.id and t.pid = me and t.pos <> o.n;
  end if;
  perform public.warmth_link__wake(array[me], 'list');
  return jsonb_build_object('ok', true);
end $$;

-- 一個分組裡有哪些人：照給的名單對齊，沒列到的回到「不分組」。一次選好一群人，不用一位一位改
create or replace function public.warmth_link_folder_fill(p_id uuid, p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids uuid[] := coalesce(p_ids, '{}');
begin
  if cardinality(ids) > 500 then raise exception 'LINK_BAD: 名單太長了'; end if;
  perform public.warmth_link__hit(me, 'folder', 120, interval '10 minutes', '改得太快了，休息一下');
  if not exists (select from public.warmth_link_folders where id = p_id and pid = me) then raise exception 'LINK_NOT_FOUND: 找不到這個分組'; end if;
  update public.warmth_link_friends set folder = null where user_id = me and folder = p_id and friend_id <> all (ids);
  update public.warmth_link_friends set folder = p_id where user_id = me and friend_id = any (ids) and folder is distinct from p_id;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 通知 ---------- */
-- 好友申請、申請裡的回覆、共同暱稱和共同日子的提議。通知裡不放對方寫的字；陌生訊息只進清單，不推播
create or replace function public.warmth_link__ask_push() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare other uuid; q public.warmth_link_requests;
begin
  if tg_table_name = 'warmth_link_requests' then
    if new.kind = 'add' and new.status = 'pending' and (tg_op = 'INSERT' or old.kind <> 'add') then
      perform public.warmth_link__push(array[new.to_id], 'request', '新的好友申請', public.warmth_link__name(new.from_id) || ' 想加你為好友', '/link/social/requests', 'request:' || new.id);
    elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status <> 'pending' then
      perform public.warmth_link__push_off(new.to_id, 'request:' || new.id);
      if new.status = 'accepted' and new.kind = 'add' then
        perform public.warmth_link__push(array[new.from_id], 'request', public.warmth_link__name(new.to_id), '接受了你的好友申請', '/link/social/friend=' || new.to_id, 'friend:' || new.to_id);
      end if;
    end if;
  elsif tg_table_name = 'warmth_link_request_notes' then
    select r.* into q from public.warmth_link_requests r where r.id = new.req;
    other := case when new.sender = q.from_id then q.to_id else q.from_id end;
    -- 申請的人自己補充的話不吵對方；對方回過了，才是對話。被婉拒的還能寫，但不會通知
    if q.status = 'pending' and (q.to_id = new.sender or exists (select from public.warmth_link_request_notes n where n.req = new.req and n.sender = other)) then
      perform public.warmth_link__push(array[other], 'request', public.warmth_link__name(new.sender), '回覆了你', '/link/social/' || case q.kind when 'talk' then 'strangers' else 'requests' end, 'note:' || new.req);
    end if;
  elsif tg_table_name = 'warmth_link_pairs' then
    if tg_op = 'UPDATE' and old.want_by is not null and (new.want_by is distinct from old.want_by) then
      perform public.warmth_link__push_off(case when old.want_by = new.a then new.b else new.a end, 'nick:' || old.want_by);
    end if;
    if new.want <> '' and new.want_by is not null and (tg_op = 'INSERT' or (new.want, new.want_by) is distinct from (old.want, old.want_by)) then
      perform public.warmth_link__push(array[case when new.want_by = new.a then new.b else new.a end], 'request', public.warmth_link__name(new.want_by), '想和你用同一個共同暱稱', '/link/social/friend=' || new.want_by, 'nick:' || new.want_by);
    end if;
  else
    other := case when new.author = new.a then new.b else new.a end;
    if new.shared and new.state = 'wait' and (tg_op = 'INSERT' or old.state <> 'wait' or not old.shared) then
      perform public.warmth_link__push(array[other], 'request', public.warmth_link__name(new.author), '想和你一起記住一個日子', '/link/social/friend=' || new.author, 'day-ask:' || new.id);
    elsif tg_op = 'UPDATE' and old.shared and old.state = 'wait' and not (new.shared and new.state = 'wait') then
      perform public.warmth_link__push_off(other, 'day-ask:' || new.id);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists warmth_link_ask_push on public.warmth_link_requests;
create trigger warmth_link_ask_push after insert or update of status, kind on public.warmth_link_requests for each row execute function public.warmth_link__ask_push();
drop trigger if exists warmth_link_ask_push on public.warmth_link_request_notes;
create trigger warmth_link_ask_push after insert on public.warmth_link_request_notes for each row execute function public.warmth_link__ask_push();
drop trigger if exists warmth_link_ask_push on public.warmth_link_pairs;
create trigger warmth_link_ask_push after insert or update of want, want_by on public.warmth_link_pairs for each row execute function public.warmth_link__ask_push();
drop trigger if exists warmth_link_ask_push on public.warmth_link_days;
create trigger warmth_link_ask_push after insert or update of shared, state on public.warmth_link_days for each row execute function public.warmth_link__ask_push();

/* ---------- 紀念日提醒 ---------- */
alter table public.warmth_link_days add column if not exists reminded date;   -- 已經提醒過哪一次：同一天重跑不會再吵一次
-- 從 p_from 起的下一次。2 月 29 日在平年算 2 月 28 日；過了就不再有的回 null
create or replace function public.warmth_link__day_next(p_day date, p_yearly boolean, p_from date) returns date
language sql immutable set search_path = '' as $$
  select case when not p_yearly or p_day >= p_from then case when p_day >= p_from then p_day end
    else (select min(y.d) from (select (p_day + make_interval(years => extract(year from p_from)::integer - extract(year from p_day)::integer + g))::date d from generate_series(0, 1) g) y where y.d >= p_from) end
$$;
create or replace function public.warmth_link__day_remind(p_today date default (now() at time zone 'Asia/Taipei')::date) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare x record; who uuid; other uuid; n integer := 0; v_name text; tail text;
begin
  for x in
    update public.warmth_link_days d set reminded = e.nxt
      from (select id, public.warmth_link__day_next(day, yearly, p_today + remind) nxt from public.warmth_link_days where remind >= 0) e
     where d.id = e.id and e.nxt = p_today + d.remind and d.reminded is distinct from e.nxt
     returning d.*, e.nxt as nxt
  loop
    tail := case when x.nxt > p_today then '還有 ' || (x.nxt - p_today) || ' 天'
      when x.yearly and x.nxt > x.day then '今天滿 ' || (extract(year from x.nxt) - extract(year from x.day))::integer || ' 年' else '就是今天' end;
    foreach who in array case when x.shared and x.state = 'ok' then array[x.a, x.b] else array[x.author] end loop
      other := case when who = x.a then x.b else x.a end;
      select coalesce(nullif(f.remark, ''), p.nickname) into v_name from public.warmth_link_friends f join public.warmth_link_profiles p on p.id = f.friend_id where f.user_id = who and f.friend_id = other;
      continue when v_name is null;
      perform public.warmth_link__push(array[who], 'remind', x.title, '和' || v_name || '，' || tail, '/link/social/friend=' || other, 'day:' || x.id || ':' || x.nxt, interval '0 seconds');
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
-- 台灣時間早上九點。沒有 pg_cron 的地方就只有畫面上的「今天」，不影響其他功能
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-days', '0 1 * * *', 'select public.warmth_link__day_remind()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式（這裡沒有新的資料表）
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__common', 'warmth_link_friend', 'warmth_link__day_of', 'warmth_link_timeline', 'warmth_link_groups', 'warmth_link_roster',
    'warmth_link_strangers_clear', 'warmth_link_people_sort', 'warmth_link_folder_fill', 'warmth_link__ask_push', 'warmth_link__day_next', 'warmth_link__day_remind']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

-- 共同相冊、回憶拼貼、回憶冊、共同週報（os/mini/album* collage* yearbook* weekly*）。需要 20270407_warmth_link_mini。可以重複執行。
-- 一定要成立的事：
-- · 照片的原圖和縮圖分開放，縮圖一次拿一批；放一張照片是一個動作：沒放成就什麼都不留下。
-- · 回憶冊的「完成」由這裡決定：書裡的每個人都同意才算，內容一改就退回編輯中，客戶端自己填 done 沒有用。
-- · 週報的稿子在自己交稿之前看不到別人的；沒勾進去的東西不會送到伺服器，所以也不會有人知道。
begin;
set local lock_timeout = '5s';

/* ---------- 規則 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('collage',  'collage', 'any', 'any',    'lead',   'no',   '{"like":{},"here":{"size":200}}', false, false, 200, 1000, 120000),
  ('weekly',   'week',    'any', 'any',    'lead',   'no',   '{"like":{}}', false, false, 600, 2000, 8000),
  ('weekly',   'part',    'any', 'author', 'author', 'both', '{}', false, false, 6000, 2000, 24000),
  ('yearbook', 'book',    'any', 'any',    'lead',   'no',   '{"agree":{},"like":{}}', true, true, 60, 8000, 200000)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

create table if not exists public.warmth_mini_thumbs (
  blob uuid primary key references public.warmth_mini_blobs(id) on delete cascade,
  data text not null check (octet_length(data) between 24 and 60000)
);

/* ---------- 照片 ---------- */
-- 放一張：原圖、縮圖、相冊裡的那一列一起成立。p_item 不給＝只放檔案（拼貼、回憶冊臨時加的照片）。同一個編號重送不會變兩張
create or replace function public.warmth_link_album_put(p_room uuid, p_id uuid, p_data text, p_thumb text default null, p_item jsonb default null, p_name text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); b public.warmth_mini_blobs;
  re constant text := '^data:(image/(?:png|jpeg|webp|gif));base64,[A-Za-z0-9+/]+=*$'; v_mime text; v_size integer; total bigint; out jsonb;
begin
  if p_id is null then raise exception 'LINK_BAD: 內容的格式不對'; end if;
  select * into b from public.warmth_mini_blobs where id = p_id;
  if b.id is not null and (b.room_id <> rid or b.author <> me) then raise exception 'LINK_BAD: 這張照片沒有放成，再放一次'; end if;
  if b.id is null then
    v_mime := substring(p_data from re);
    if v_mime is null or (p_thumb is not null and p_thumb !~ re) then raise exception 'LINK_BAD: 只能放圖片'; end if;
    v_size := octet_length(p_data) + coalesce(octet_length(p_thumb), 0);
    if v_size > 720000 or octet_length(coalesce(p_thumb, '')) > 60000 then raise exception 'LINK_TOO_BIG: 照片太大，壓縮之後再放'; end if;
    perform public.warmth_link__hit(me, 'photo', 500, interval '1 day', '今天已經放了 500 張，明天再放');
    perform public.warmth_link__mini_rev(rid);
    update public.warmth_mini_rooms set bytes = bytes + v_size where room_id = rid returning bytes into total;
    perform public.warmth_link__fits('room', total - v_size, v_size, '這個聊天室的照片空間滿了（%s MB），到「最近刪除」清掉一些');
    insert into public.warmth_mini_blobs(id, room_id, author, name, mime, size, data) values (p_id, rid, me, public.warmth_link__line(p_name, 120), v_mime, v_size, p_data);
    if p_thumb is not null then insert into public.warmth_mini_thumbs(blob, data) values (p_id, p_thumb); end if;
  end if;
  if p_item is null then return jsonb_build_object('id', p_id); end if;
  out := public.warmth_link_mini_put(p_room, 'album', 'photo', p_id, p_item || jsonb_build_object('data', coalesce(p_item -> 'data', '{}'::jsonb) || jsonb_build_object('blob', p_id)), null);
  -- 兩個人的聊天才通知（群組太吵）；一批照片只通知一次
  if out ->> 'again' is null and exists (select from public.warmth_link_rooms where id = rid and kind = 'direct') then
    perform public.warmth_link__push(array(select user_id from public.warmth_link_members where room_id = rid and user_id <> me), 'mini', public.warmth_link__name(me), '放了新照片到共同相冊',
      '/link/mini/' || rid || '/album', 'album:' || rid, interval '3 minutes');
  end if;
  return out;
end $$;

-- 一次拿一批縮圖 { 編號: data URL }；沒有縮圖的不會在裡面（用原圖）
create or replace function public.warmth_link_album_thumbs(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(t.blob, t.data), '{}'::jsonb) from (select public.warmth_link__me() id) me
    join public.warmth_mini_blobs b on b.id = any (p_ids[1:48]) join public.warmth_mini_thumbs t on t.blob = b.id
   where exists (select from public.warmth_link_members m where m.room_id = b.room_id and m.user_id = me.id)
$$;

-- 一次搬很多張。只搬我可以改的，回傳搬了幾張
create or replace function public.warmth_link_album_move(p_ids uuid[], p_album uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid; v bigint; n integer;
begin
  if coalesce(cardinality(p_ids), 0) not between 1 and 300 then raise exception 'LINK_BAD: 一次最多搬 300 張'; end if;
  select room_id into rid from public.warmth_mini_items where id = any (p_ids) and app = 'album' and kind = 'photo' and not gone limit 1;
  if rid is null then raise exception 'LINK_GONE: 這些照片已經不在了'; end if;
  rid := public.warmth_link__mini_room(rid, me, true);
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '改得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  if p_album is not null and not exists (select from public.warmth_mini_items where id = p_album and room_id = rid and app = 'album' and kind = 'album' and not gone) then raise exception 'LINK_GONE: 這一本已經不在了'; end if;
  update public.warmth_mini_items i set parent = p_album, rev = v, ver = i.ver + 1, changed = clock_timestamp(), editor = me
   where i.id = any (p_ids) and i.room_id = rid and i.app = 'album' and i.kind = 'photo' and not i.gone and i.parent is distinct from p_album and public.warmth_link__mini_may(i, 'lead', rid, me);
  get diagnostics n = row_count;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('n', n);
end $$;

-- 一次刪很多張（或一次復原）：不能刪的跳過
create or replace function public.warmth_link_album_drop(p_ids uuid[], p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x uuid; n integer := 0;
begin
  if me is null or coalesce(cardinality(p_ids), 0) not between 1 and 300 then raise exception 'LINK_BAD: 一次最多 300 張'; end if;
  foreach x in array p_ids loop
    begin
      if exists (select from public.warmth_mini_items where id = x and app = 'album' and kind = 'photo' and gone = p_back) then perform public.warmth_link_mini_drop(x, p_back); n := n + 1; end if;
    exception when raise_exception then if sqlerrm not like 'LINK_FORBIDDEN%' and sqlerrm not like 'LINK_GONE%' then raise; end if; end;
  end loop;
  return jsonb_build_object('n', n);
end $$;

-- 拿掉一本相冊。照片留在「全部」；p_all＝連照片一起刪，但別人放的、我不能刪的還是留著
create or replace function public.warmth_link_album_close(p_id uuid, p_all boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; rid uuid; v bigint; n integer;
begin
  select * into i from public.warmth_mini_items where id = p_id and app = 'album' and kind = 'album' and not gone;
  if i.id is null then return jsonb_build_object('gone', true); end if;
  rid := public.warmth_link__mini_room(i.room_id, me, true);
  if not public.warmth_link__mini_may(i, 'lead', rid, me) then raise exception 'LINK_FORBIDDEN: 只有做這一本的人或管理者可以拿掉它'; end if;
  v := public.warmth_link__mini_rev(rid);
  update public.warmth_mini_items c set parent = null, rev = v, ver = c.ver + 1 where c.parent = p_id and not c.gone and not (p_all and public.warmth_link__mini_may(c, 'lead', rid, me));
  get diagnostics n = row_count;
  perform public.warmth_link_mini_drop(p_id);
  return jsonb_build_object('gone', true, 'kept', n);
end $$;

-- 最近刪除：30 天內刪掉的照片。自己放的，管理者看得到全部
create or replace function public.warmth_link_album_bin(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me);
begin
  return jsonb_build_object('now', now(), 'bytes', coalesce((select bytes from public.warmth_mini_rooms where room_id = rid), 0), 'most', (select mb::bigint * 1048576 from public.warmth_link_limits where name = 'room'),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'author', x.author, 'changed', x.changed, 'editor', x.editor, 'data', x.data, 'body', x.body) order by x.changed desc), '[]'::jsonb)
      from (select i.* from public.warmth_mini_items i where i.room_id = rid and i.app = 'album' and i.kind = 'photo' and i.gone and i.changed > now() - interval '30 days'
        and public.warmth_link__mini_may(i, 'lead', rid, me) and not public.warmth_link__is_blocked(me, i.author) order by i.changed desc limit 300) x));
end $$;

-- 永久刪除：空間馬上還回來。拼貼、回憶冊、筆記、聊天室外觀還在用的檔案留著；別人放的檔案只有管理者刪得掉
create or replace function public.warmth_link_album_purge(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid; files uuid[]; n integer;
begin
  if coalesce(cardinality(p_ids), 0) not between 1 and 300 then raise exception 'LINK_BAD: 一次最多 300 張'; end if;
  select room_id into rid from public.warmth_mini_items where id = any (p_ids) and app = 'album' and kind = 'photo' and gone limit 1;
  if rid is null then return jsonb_build_object('n', 0); end if;
  rid := public.warmth_link__mini_room(rid, me, true);
  with dead as (delete from public.warmth_mini_items i where i.id = any (p_ids) and i.room_id = rid and i.app = 'album' and i.kind = 'photo' and i.gone and public.warmth_link__mini_may(i, 'lead', rid, me) returning i.data ->> 'blob' f)
    select array_agg(f::uuid) filter (where f ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'), count(*) into files, n from dead;
  delete from public.warmth_mini_blobs b where b.id = any (files) and b.room_id = rid and (b.author = me or public.warmth_link__lead(rid, me))
    and not exists (select from public.warmth_mini_items i where i.room_id = rid and (strpos(i.data::text, b.id::text) > 0 or strpos(i.body, b.id::text) > 0))
    and not exists (select from public.warmth_mini_items i join public.warmth_mini_past h on h.item = i.id where i.room_id = rid and (strpos(h.data::text, b.id::text) > 0 or strpos(h.body, b.id::text) > 0))
    and not exists (select from public.warmth_mini_apps c where c.room_id = rid and strpos(c.config::text, b.id::text) > 0);
  return jsonb_build_object('n', n, 'bytes', coalesce((select bytes from public.warmth_mini_rooms where room_id = rid), 0));
end $$;

/* ---------- 回憶冊：誰要同意、什麼時候算完成 ---------- */
-- 書裡提到的編號（人、照片）
create or replace function public.warmth_link__book_refs(p jsonb) returns uuid[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct m[1]::uuid), '{}') from regexp_matches(p::text, '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', 'g') m
$$;
-- 兩個人的聊天＝兩個人；群組＝做書的人、書裡寫到的人、書裡每張照片是誰放的。已經離開的人不用等
create or replace function public.warmth_link__book_who(i public.warmth_mini_items) returns uuid[]
language sql stable security definer set search_path = '' as $$
  with ref as (select public.warmth_link__book_refs(i.data) ids)
  select coalesce(array_agg(m.user_id), '{}') from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id cross join ref where m.room_id = i.room_id
    and (r.kind = 'direct' or m.user_id = i.author or m.user_id = any (ref.ids)
      or exists (select from public.warmth_mini_blobs b where b.id = any (ref.ids) and b.room_id = i.room_id and b.author = m.user_id))
$$;
create or replace function public.warmth_link__book_ok(i public.warmth_mini_items) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select from unnest(public.warmth_link__book_who(i)) w where not exists (select from public.warmth_mini_marks m where m.item = i.id and m.kind = 'agree' and m.pid = w))
    and (select count(*) from public.warmth_mini_marks m where m.item = i.id and m.kind = 'agree') >= 2
$$;
-- 這本書要等誰同意（畫面上列名字用）
create or replace function public.warmth_link_book_who(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i public.warmth_mini_items;
begin
  select * into i from public.warmth_mini_items where id = p_id and app = 'yearbook' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這本回憶冊已經不在了'; end if;
  perform public.warmth_link__mini_room(i.room_id, public.warmth_link__me());
  return jsonb_build_object('who', to_jsonb(public.warmth_link__book_who(i)));
end $$;
-- state：空＝編輯中、ask＝請大家看、done＝完成
create or replace function public.warmth_link__book_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n integer; whole integer;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if new.app = 'yearbook' then
    if tg_op = 'INSERT' then new.state := ''; return new; end if;
    if (old.title, old.body, old.data) is distinct from (new.title, new.body, new.data) then
      if new.state = 'done' or new.state = old.state then new.state := ''; end if;   -- 內容改了：之前的同意不算數，重新請大家看
    elsif new.state = 'done' and old.state <> 'done' and not public.warmth_link__book_ok(new) then raise exception 'LINK_FORBIDDEN: 書裡的每個人都同意之後才算完成';
    elsif new.state = 'ask' and old.state <> 'ask' and public.warmth_link__book_ok(new) then new.state := 'done'; end if;
  elsif new.kind = 'week' then
    -- 引擎把「結束」「過了截止」當成全部公開：只有出刊（done）能打開，而且要照下面的規矩
    if new.state not in ('', 'done') then raise exception 'LINK_BAD: 沒有這種狀態'; end if;
    new.data := new.data - 'until';
    if new.state <> 'done' or (tg_op = 'UPDATE' and old.state = 'done') then return new; end if;
    select count(*) into n from public.warmth_mini_items where parent = new.id and kind = 'part' and not gone;
    select case when r.kind = 'direct' then 2 else least(2, (select count(*) from public.warmth_link_members where room_id = r.id)) end into whole from public.warmth_link_rooms r where r.id = new.room_id;
    if n < whole or not exists (select from public.warmth_mini_items where parent = new.id and kind = 'part' and not gone and author = new.editor) then raise exception 'LINK_FORBIDDEN: 自己交了稿、而且至少兩個人交了，才能出刊'; end if;
  elsif new.kind = 'part' and tg_op = 'INSERT' and btrim(new.title) = '' and btrim(new.body) = '' and not (jsonb_typeof(new.data -> 'items') = 'array' and new.data -> 'items' <> '[]') then
    raise exception 'LINK_BAD: 選一樣東西，或寫一句話再交稿';   -- 空的稿子不能換到大家的稿子
  end if;
  return new;
end $$;
drop trigger if exists warmth_mini_book_guard on public.warmth_mini_items;
create trigger warmth_mini_book_guard before insert or update of title, body, data, state on public.warmth_mini_items
  for each row when (new.app in ('yearbook', 'weekly')) execute function public.warmth_link__book_guard();

-- 請大家看、做好了：通知還沒看過的人
create or replace function public.warmth_link__book_tell() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who uuid[]; url text := '/link/mini/' || new.room_id || '/yearbook/' || new.id;
begin
  if new.state = 'ask' then
    who := array(select w from unnest(public.warmth_link__book_who(new)) w where w is distinct from new.editor and not exists (select from public.warmth_mini_marks m where m.item = new.id and m.kind = 'agree' and m.pid = w));
    perform public.warmth_link__push(who, 'mini', public.warmth_link__name(new.editor), '做了一本回憶冊，請你看過同意', url, 'book:' || new.id, interval '6 seconds');
  elsif new.state = 'done' then
    perform public.warmth_link__push(array(select w from unnest(public.warmth_link__book_who(new)) w where w is distinct from new.editor), 'mini', '回憶冊做好了', '大家都同意了，打開看看', url, 'book:' || new.id, interval '6 seconds');
  end if;
  return null;
end $$;
drop trigger if exists warmth_mini_book_tell on public.warmth_mini_items;
create trigger warmth_mini_book_tell after update of state on public.warmth_mini_items
  for each row when (new.app = 'yearbook' and new.state is distinct from old.state and new.state <> '') execute function public.warmth_link__book_tell();

-- 最後一個人按下同意的那一刻，書就完成；有人收回同意，就不算完成
create or replace function public.warmth_link__book_agree() returns trigger
language plpgsql security definer set search_path = '' as $$
declare i public.warmth_mini_items;
begin
  select * into i from public.warmth_mini_items where id = coalesce(new.item, old.item) and app = 'yearbook' and not gone;
  if i.id is null then return null; end if;
  if tg_op = 'DELETE' then update public.warmth_mini_items set state = 'ask' where id = i.id and state = 'done';
  elsif i.state = 'ask' and public.warmth_link__book_ok(i) then update public.warmth_mini_items set state = 'done', editor = new.pid where id = i.id; end if;
  return null;
end $$;
drop trigger if exists warmth_mini_book_agree on public.warmth_mini_marks;
create trigger warmth_mini_book_agree after insert on public.warmth_mini_marks for each row when (new.kind = 'agree') execute function public.warmth_link__book_agree();
drop trigger if exists warmth_mini_book_back on public.warmth_mini_marks;
create trigger warmth_mini_book_back after delete on public.warmth_mini_marks for each row when (old.kind = 'agree') execute function public.warmth_link__book_agree();

/* ---------- 週報 ---------- */
-- 有人交稿了：告訴還沒交的人（只說交了，不說交了什麼）。兩個人的聊天，第二份交進來就出刊
create or replace function public.warmth_link__week_in() returns trigger
language plpgsql security definer set search_path = '' as $$
declare direct boolean; url text := '/link/mini/' || new.room_id || '/weekly/' || new.parent;
begin
  select kind = 'direct' into direct from public.warmth_link_rooms where id = new.room_id;
  if direct and (select count(distinct author) from public.warmth_mini_items where parent = new.parent and kind = 'part' and not gone) >= 2 then
    update public.warmth_mini_items set state = 'done', editor = new.author, rev = new.rev, ver = ver + 1 where id = new.parent and state <> 'done';   -- rev 要跟著動，對方才同步得到
    perform public.warmth_link__push(array(select user_id from public.warmth_link_members where room_id = new.room_id and user_id <> new.author), 'mini', public.warmth_link__name(new.author), '也交稿了，這週的週報出刊了', url, 'week:' || new.parent, interval '6 seconds');
  else
    perform public.warmth_link__push(array(select m.user_id from public.warmth_link_members m where m.room_id = new.room_id and m.user_id <> new.author
        and not exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'part' and x.author = m.user_id and not x.gone)),
      'mini', public.warmth_link__name(new.author), '交了這週的稿，換你了', url, 'week:' || new.parent, interval '10 seconds');
  end if;
  return null;
end $$;
drop trigger if exists warmth_mini_week_in on public.warmth_mini_items;
create trigger warmth_mini_week_in after insert on public.warmth_mini_items for each row when (new.app = 'weekly' and new.kind = 'part') execute function public.warmth_link__week_in();

-- 一段時間裡這個聊天室做過的事：週報、回憶冊挑材料用。只有我本來就看得到的（封起來的日記、膠囊不在裡面）。每一種最多 120 件
create or replace function public.warmth_link_weekly_finds(p_room uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me);
begin
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '800 days' then raise exception 'LINK_BAD: 期間不對，換一段時間'; end if;
  return jsonb_build_object('now', now(), 'items', (select coalesce(jsonb_agg(z.j order by z.at), '[]'::jsonb) from (
    select y.*, row_number() over (partition by y.k order by y.at desc) n from (
      select f.k, f.at, jsonb_strip_nulls(jsonb_build_object('k', f.k, 'id', i.id, 'app', i.app, 'kind', i.kind, 't', nullif(i.title, ''), 's', nullif(left(i.body, case when i.app in ('diary', 'memory') then 4000 else 300 end), ''), 'at', f.at, 'by', i.author, 'ed', i.editor,
          'd', nullif(jsonb_strip_nulls(jsonb_build_object('blob', i.data -> 'blob', 'w', i.data -> 'w', 'h', i.data -> 'h', 'pics', i.data -> 'pics', 'cover', i.data -> 'cover', 'place', i.data -> 'place', 'type', i.data -> 'type')), '{}'::jsonb))) j
        from public.warmth_mini_items i cross join lateral (select
          case when i.kind = 'photo' and i.app in ('album', 'travel') then 'photo'
            when i.state = 'done' and (i.app, i.kind) in (('todo', 'task'), ('project', 'card')) then 'todo'
            when i.state = 'done' and (i.app, i.kind) = ('wish', 'wish') then 'wish'
            when (i.app, i.kind) = ('watch', 'film') then 'film' when i.state = 'done' and (i.app, i.kind) = ('cinema', 'show') then 'film'
            when (i.app, i.kind) = ('books', 'book') then 'book'
            when (i.app, i.kind) = ('calendar', 'event') and i.state not like 'cancel%' and i.due <= now() and i.data ->> 'repeat' is null then 'day'
            when i.state in ('done', 'closed') and (i.app, i.kind) in (('tacit', 'round'), ('arcade', 'round'), ('host', 'game'), ('swap', 'round')) then 'play'
            when (i.app, i.kind) in (('draw', 'canvas'), ('cowrite', 'work')) then 'play'
            when (i.app, i.kind) = ('trail', 'step') then 'step' when (i.app, i.kind) = ('memory', 'memory') then 'memory' when (i.app, i.kind) = ('diary', 'entry') then 'diary' when (i.app, i.kind) = ('travel', 'trip') then 'trip' end k,
          case when (i.app, i.kind) in (('album', 'photo'), ('travel', 'photo'), ('draw', 'canvas'), ('cowrite', 'work'), ('diary', 'entry')) then i.made
            when (i.app, i.kind) in (('calendar', 'event'), ('travel', 'trip')) then i.due when (i.app, i.kind) = ('trail', 'step') then coalesce(i.due, i.made)
            when (i.app, i.kind) in (('watch', 'film'), ('books', 'book')) then coalesce((select max(m.at) from public.warmth_mini_marks m where m.item = i.id and m.kind in ('seen', 'score') and m.at >= p_from and m.at < p_to), case when i.state = 'done' then i.changed end)
            -- 共同記憶：每個人都同意了才算；同意到齊的那一刻
            when (i.app, i.kind) = ('memory', 'memory') then (select case when not exists (select from public.warmth_link_members w where w.room_id = rid and not exists (select from public.warmth_mini_marks a where a.item = i.id and a.kind = 'agree' and a.pid = w.user_id)) then max(m.at) end from public.warmth_mini_marks m where m.item = i.id and m.kind = 'agree')
            else i.changed end at) f
       where i.room_id = rid and not i.gone and f.k is not null and f.at >= p_from and f.at < p_to and public.warmth_link__mini_seal(i, me) is null
         and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = i.author)
         -- 日記：每個人都已經看得到的才算（自己寫好、對方還沒打開的不在裡面，才不會從這裡先漏出去）
         and (i.app <> 'diary' or not exists (select from public.warmth_link_members w where w.room_id = rid and public.warmth_link__mini_seal(i, w.user_id) is not null))
      union all
      -- 聊天裡一起開的活動（遊戲、一起聽、通話…），同一種併成一件
      select 'play', max(m.created_at), jsonb_build_object('k', 'play', 'id', 'chat:' || (m.meta ->> 'type') || ':' || coalesce(m.meta ->> 'mode', ''), 'app', m.meta ->> 'type', 't', max(m.body), 'n', count(*), 'at', max(m.created_at))
        from public.warmth_link_messages m where m.room_id = rid and m.kind = 'activity' and m.recalled_at is null and m.meta ->> 'type' is distinct from 'mini' and m.created_at >= p_from and m.created_at < p_to
       group by m.meta ->> 'type', m.meta ->> 'mode') y) z where z.n <= 120),
    'talk', (select jsonb_build_object('n', count(*), 'days', count(distinct (created_at at time zone 'Asia/Taipei')::date)) from public.warmth_link_messages where room_id = rid and recalled_at is null and kind not in ('system', 'bot') and created_at >= p_from and created_at < p_to));
end $$;

-- 我交過的每一份稿（各個聊天室都算）：年度回顧用
create or replace function public.warmth_link_weekly_mine(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('items', coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'room', x.room_id, 'week', x.week, 'body', x.body, 'data', x.data, 'at', x.made) order by x.made), '[]'::jsonb))
    from (select i.*, w.slot week from (select public.warmth_link__me() id) me join public.warmth_mini_items i on i.author = me.id and i.app = 'weekly' and i.kind = 'part' and not i.gone and i.made >= p_from and i.made < p_to
      join public.warmth_mini_items w on w.id = i.parent and not w.gone join public.warmth_link_members m on m.room_id = i.room_id and m.user_id = me.id order by i.made desc limit 400) x
$$;

/* ---------- 匯出：我放的、我寫的（檔案只列編號，用 mini_blob 拿） ---------- */
create or replace function public.warmth_link__export_album(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object('room', room_id, 'app', app, 'kind', kind, 'title', title, 'body', body, 'data', data, 'made', made) order by made), '[]'::jsonb)
      from public.warmth_mini_items where author = p_me and not gone and app in ('album', 'collage', 'weekly', 'yearbook')),
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'room', room_id, 'name', name, 'mime', mime, 'size', size, 'at', at) order by at), '[]'::jsonb)
      from public.warmth_mini_blobs where author = p_me))
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_mini_thumbs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link_album_put', 'warmth_link_album_thumbs', 'warmth_link_album_move', 'warmth_link_album_drop', 'warmth_link_album_close',
    'warmth_link_album_bin', 'warmth_link_album_purge', 'warmth_link__book_refs', 'warmth_link__book_who', 'warmth_link__book_ok',
    'warmth_link_book_who', 'warmth_link__book_guard', 'warmth_link__book_tell', 'warmth_link__book_agree', 'warmth_link__week_in',
    'warmth_link_weekly_finds', 'warmth_link_weekly_mine', 'warmth_link__export_album']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

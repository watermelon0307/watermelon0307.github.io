-- 共享筆記（含 Wiki、FAQ、設定集三種書架）、檔案庫、收藏夾：規則，與大檔案的存放。
--   warmth_mini_files／warmth_mini_file_parts：檔案庫的檔案，切成一塊一塊存；每檔 20 MB；每個聊天室與每個人的總量寫在 warmth_link_limits（files、files_person，0404），店主可以改。
--   照片、錄音照舊走 warmth_mini_blobs（每張 720 KB 以內）；這裡收任何種類的檔案，內容原樣收、原樣還，能不能預覽由客戶端判斷。
-- 權限、好友已解除就唯讀，都沿用 20270407 的規則表。需要 20270407_warmth_link_mini。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 規則 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('notes', 'shelf',  'any', 'any',    'lead', 'no', '{"star":{}}', false, true, 60, 20000, 8000),   -- data.type：空白＝資料夾、wiki、faq、lore（設定集）；body＝首頁的介紹
  ('notes', 'page',   'any', 'any',    'lead', 'no', '{"like":{},"star":{},"here":{"size":200}}', false, true, 600, 60000, 20000),
  ('files', 'folder', 'any', 'any',    'lead', 'no', '{}', false, false, 200, 200, 1000),
  ('files', 'file',   'any', 'lead',   'lead', 'no', '{"star":{},"like":{}}', false, false, 2000, 2000, 4000),
  ('files', 'ver',    'any', 'author', 'lead', 'no', '{}', false, false, 6000, 1000, 2000),           -- 同一個檔案的新版本：parent 是那個檔案，舊的都留著
  ('clips', 'clip',   'any', 'lead',   'lead', 'no', '{"star":{},"like":{},"say":{"size":600}}', false, false, 3000, 8000, 6000)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

-- 刪掉資料夾、書架會連裡面的一起刪。裡面有別人放的東西時，只有管理者可以（私聊兩個人都是管理者）
create or replace function public.warmth_link__mini_keep() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.warmth_mini_items c where c.parent = old.id and (not c.gone or c.rev = new.rev) and c.author is distinct from new.editor)
    and not public.warmth_link__lead(old.room_id, new.editor) then raise exception 'LINK_FORBIDDEN: 裡面有別人放的東西，請管理者刪除，或先移出來'; end if;
  return new;
end $$;
drop trigger if exists warmth_mini_keep on public.warmth_mini_items;
create trigger warmth_mini_keep before update of gone on public.warmth_mini_items for each row
  when (new.gone and not old.gone and ((old.app = 'notes' and old.kind = 'shelf') or (old.app = 'files' and old.kind = 'folder'))) execute function public.warmth_link__mini_keep();

-- 註銷帳號：一起寫過的筆記留給還在的人，只拿掉名字；只有自己寫過的照舊跟著刪掉。
-- 名字排在 warmth_mini_leave 前面，所以先執行
create or replace function public.warmth_link__mini_handover() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.warmth_mini_items i set author = null where i.author = old.id and i.app = 'notes' and i.kind = 'page'
    and ((i.editor is not null and i.editor <> old.id) or exists (select from public.warmth_mini_past h where h.item = i.id and h.editor is not null and h.editor <> old.id));
  return old;
end $$;
drop trigger if exists warmth_mini_handover on public.warmth_link_profiles;
create trigger warmth_mini_handover before delete on public.warmth_link_profiles for each row execute function public.warmth_link__mini_handover();

/* ---------- 大檔案 ---------- */
create table if not exists public.warmth_mini_files (
  id uuid primary key,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  author uuid not null references public.warmth_link_profiles(id) on delete cascade,
  name text not null default '',
  mime text not null default 'application/octet-stream',
  size integer not null check (size between 1 and 20971520),
  parts integer not null check (parts between 1 and 60),
  have integer not null default 0,   -- 收到幾塊；等於 parts 才算傳完
  at timestamptz not null default now()
);
create index if not exists warmth_mini_files_room on public.warmth_mini_files (room_id);
create index if not exists warmth_mini_files_author on public.warmth_mini_files (author);
create table if not exists public.warmth_mini_file_parts (
  file uuid not null references public.warmth_mini_files(id) on delete cascade,
  n integer not null,
  content bytea not null,
  primary key (file, n)
);
alter table public.warmth_mini_file_parts alter column content set storage external;   -- 影音、壓縮檔再壓也不會變小

-- 第一塊帶 p_info：{ name, mime, size, of }。同一塊重送不會變兩份，斷線可以從沒收到的那一塊接下去
create or replace function public.warmth_link_mini_file_put(p_room uuid, p_id uuid, p_part integer, p_data text, p_info jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); f public.warmth_mini_files; raw bytea; v_size numeric; v_of integer; v_mime text; n integer; got bigint;
begin
  if p_id is null or p_part is null or p_data is null or p_data !~ '^[A-Za-z0-9+/]+=*$' then raise exception 'LINK_BAD: 檔案讀不到，重新選一次'; end if;
  if length(p_data) > 727000 then raise exception 'LINK_TOO_BIG: 一塊太大了，重新整理再試'; end if;
  begin raw := decode(p_data, 'base64'); exception when others then raise exception 'LINK_BAD: 檔案讀不到，重新選一次'; end;
  select * into f from public.warmth_mini_files where id = p_id for update;
  if f.id is null then
    v_size := case when jsonb_typeof(p_info -> 'size') = 'number' then (p_info ->> 'size')::numeric end; v_of := public.warmth_link__int(p_info, 'of', 1, 60);
    if v_size is null or v_size < 1 or v_of is null then raise exception 'LINK_BAD: 檔案讀不到，重新選一次'; end if;
    if v_size > 20971520 then raise exception 'LINK_TOO_BIG: 每個檔案最大 20 MB'; end if;
    v_mime := lower(coalesce(p_info ->> 'mime', '')); if v_mime !~ '^[a-z0-9][a-z0-9.+-]{0,60}/[a-z0-9][a-z0-9.+-]{0,80}$' then v_mime := 'application/octet-stream'; end if;
    perform public.warmth_link__need(rid, me, 'mini');   -- 被禁言、沒有小程式權限的人不能放檔案
    perform public.warmth_link__hit(me, 'file', 200, interval '1 day', '今天放的檔案已經到上限，明天再放');
    insert into public.warmth_mini_rooms(room_id) values (rid) on conflict do nothing;
    perform 1 from public.warmth_mini_rooms where room_id = rid for update;   -- 同一個聊天室排隊，兩個人同時放也不會超過上限
    perform public.warmth_link__fits('files', (select coalesce(sum(size), 0) from public.warmth_mini_files where room_id = rid), v_size::bigint, '檔案庫滿了（%s MB），先刪掉一些舊檔案');
    perform public.warmth_link__fits('files_person', (select coalesce(sum(size), 0) from public.warmth_mini_files where author = me), v_size::bigint, '你放的檔案已經有 %s MB，先刪掉一些舊檔案');
    insert into public.warmth_mini_files(id, room_id, author, name, mime, size, parts) values (p_id, rid, me, public.warmth_link__line(p_info ->> 'name', 160), v_mime, v_size::integer, v_of) returning * into f;
  elsif f.author <> me or f.room_id <> rid then raise exception 'LINK_BAD: 檔案編號衝突，重新選一次';
  end if;
  if p_part < 0 or p_part >= f.parts then raise exception 'LINK_BAD: 檔案讀不到，重新選一次'; end if;
  insert into public.warmth_mini_file_parts(file, n, content) values (f.id, p_part, raw) on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then
    select sum(octet_length(content)) into got from public.warmth_mini_file_parts where file = f.id;
    update public.warmth_mini_files set have = have + 1 where id = f.id returning * into f;
    if got > f.size or (f.have = f.parts and got <> f.size) then raise exception 'LINK_BAD: 檔案沒有傳完整，重新放一次'; end if;
  end if;
  return jsonb_build_object('id', f.id, 'have', f.have, 'parts', f.parts, 'ready', f.have = f.parts);
end $$;

-- 不給 p_part＝只要資料；給了就連同那一塊的內容（base64）
create or replace function public.warmth_link_mini_file(p_id uuid, p_part integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); f public.warmth_mini_files; c bytea;
begin
  select * into f from public.warmth_mini_files where id = p_id;
  if f.id is null then raise exception 'LINK_NOT_FOUND: 這個檔案已經不在了'; end if;
  perform public.warmth_link__mini_room(f.room_id, me);
  if f.have < f.parts then raise exception 'LINK_NOT_FOUND: 這個檔案還沒有傳完'; end if;
  if p_part is not null then
    select content into c from public.warmth_mini_file_parts where file = f.id and n = p_part;
    if c is null then raise exception 'LINK_NOT_FOUND: 這個檔案已經不在了'; end if;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('id', f.id, 'name', f.name, 'mime', f.mime, 'size', f.size, 'parts', f.parts, 'author', f.author, 'at', f.at,
    'data', case when c is not null then translate(encode(c, 'base64'), E'\n', '') end));
end $$;

-- 用掉多少空間
create or replace function public.warmth_link_mini_files(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me);
begin
  return (select jsonb_build_object('used', coalesce(sum(size), 0), 'n', count(*), 'most', (select mb::bigint * 1048576 from public.warmth_link_limits where name = 'files'), 'one', 20971520) from public.warmth_mini_files where room_id = rid);
end $$;

-- 真的刪掉內容、把空間還回來。還有別的地方在用的不刪
create or replace function public.warmth_link_mini_file_drop(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); f public.warmth_mini_files; n integer := 0;
begin
  if coalesce(cardinality(p_ids), 0) > 100 then raise exception 'LINK_TOO_BIG: 一次最多刪 100 個'; end if;
  for f in select * from public.warmth_mini_files where id = any (p_ids) for update loop
    if not exists (select from public.warmth_link_members where room_id = f.room_id and user_id = me) then continue; end if;
    if f.author <> me and not public.warmth_link__lead(f.room_id, me) then continue; end if;
    if exists (select from public.warmth_mini_items i where i.room_id = f.room_id and not i.gone and (strpos(i.data::text, f.id::text) > 0 or strpos(i.body, f.id::text) > 0)) then continue; end if;
    delete from public.warmth_mini_files where id = f.id; n := n + 1;
  end loop;
  return jsonb_build_object('n', n);
end $$;

create or replace function public.warmth_link__files_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer; r uuid; dead uuid[] := '{}'; t0 timestamptz := clock_timestamp();
begin
  -- 傳一半就放棄的、兩天前放的但沒有任何內容（含舊版本）還提到的。一個聊天室只看一遍（__mini_refs）；沒看完的明天接著看
  for r in select x.room_id from (select distinct room_id from public.warmth_mini_files where at < now() - interval '2 days') x order by random() loop
    exit when clock_timestamp() > t0 + interval '40 seconds';
    dead := dead || array(select id from public.warmth_mini_files where room_id = r and at < now() - interval '2 days' except select unnest(public.warmth_link__mini_refs(r)));
  end loop;
  delete from public.warmth_mini_files f where f.id = any (dead) or (f.have < f.parts and f.at < now() - interval '1 day');
  get diagnostics n = row_count; return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-mini-files', '37 19 * * *', 'select public.warmth_link__files_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 匯出我的資料 ---------- */
create or replace function public.warmth_link__export_notes(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'room', room_id, 'app', app, 'kind', kind, 'in', parent, 'title', title, 'body', body, 'data', data, 'made', made, 'changed', changed) order by made), '[]'::jsonb)
      from public.warmth_link__mini_wrote(p_me, array['notes', 'files', 'clips'])),
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'room', room_id, 'name', name, 'mime', mime, 'size', size, 'at', at) order by at), '[]'::jsonb)
      from public.warmth_mini_files where author = p_me and have = parts))
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_mini_files', 'warmth_mini_file_parts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__mini_keep', 'warmth_link__mini_handover', 'warmth_link_mini_file_put', 'warmth_link_mini_file', 'warmth_link_mini_files',
    'warmth_link_mini_file_drop', 'warmth_link__files_sweep', 'warmth_link__export_notes']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

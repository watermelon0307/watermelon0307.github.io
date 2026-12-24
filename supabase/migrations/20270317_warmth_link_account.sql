-- 帳號：這次登入算不算數、登入的裝置、AI 權限總表、匯出之前的點數、註銷之前要先處理的群組。
-- 需要 20270104、20270109、20270311、20270312、20270314。可以重複執行。
--
-- 一定要成立的事：
-- · 被登出的裝置，好友系統立刻不理它（登入憑證最長還有一小時的效期，不能等它自己過期）。
-- · 開了兩步驟驗證的帳號，只輸入過密碼的那一次登入什麼都拿不到。沒有開的帳號完全不受影響。
-- · 登入裝置只看得到自己的，也不回傳 IP。
begin;
set local lock_timeout = '5s';

/* ---------- 這次登入算不算數 ---------- */
-- 好友系統的每一個函式都從 __uid() 開始，所以只在這裡檢查一次。
-- auth 裡的表是 Supabase 的：欄位可能會改、測試環境可能沒有。查不到就當成沒有這項限制，不能讓所有人都進不來。
create or replace function public.warmth_link__gate(p_uid uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare c jsonb; sid uuid; gone boolean := false; half boolean := false;
begin
  c := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  if c is null then return; end if;
  if coalesce(c ->> 'session_id', '') ~ '^[0-9a-f-]{36}$' then
    sid := (c ->> 'session_id')::uuid;
    begin gone := not exists (select from auth.sessions s where s.id = sid and s.user_id = p_uid);
    exception when undefined_table or undefined_column or insufficient_privilege then gone := false; end;
  end if;
  if gone then raise exception 'LINK_AUTH: 這台裝置已經被登出，重新登入再繼續'; end if;
  if coalesce(c ->> 'aal', 'aal1') <> 'aal2' then
    begin half := exists (select from auth.mfa_factors f where f.user_id = p_uid and f.status::text = 'verified');
    exception when undefined_table or undefined_column or insufficient_privilege then half := false; end;
  end if;
  if half then raise exception 'LINK_MFA: 這個帳號開了兩步驟驗證，重新登入並輸入 6 位數'; end if;
end $$;

create or replace function public.warmth_link__uid() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'LINK_AUTH: 請先登入雲端帳號'; end if;
  perform public.warmth_link__gate(v);
  return v;
end $$;

/* ---------- 登入的裝置 ---------- */
-- two＝那次登入有沒有過兩步驟驗證；seen＝最後一次換新憑證（用著的時候大約每小時一次）
create or replace function public.warmth_link_sessions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := public.warmth_link__uid(); mine text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'; out jsonb;
begin
  begin
    select coalesce(jsonb_agg(jsonb_build_object('id', x.j ->> 'id', 'mine', coalesce(x.j ->> 'id' = mine, false), 'at', x.j -> 'created_at', 'seen', x.seen,
        'agent', left(coalesce(x.j ->> 'user_agent', ''), 400), 'two', coalesce(x.j ->> 'aal' = 'aal2', false)) order by coalesce(x.j ->> 'id' = mine, false) desc, x.seen desc), '[]'::jsonb) into out
      from (select w.j, greatest((w.j ->> 'refreshed_at')::timestamp at time zone 'utc', (w.j ->> 'updated_at')::timestamptz, (w.j ->> 'created_at')::timestamptz) as seen
              from (select to_jsonb(s) as j from auth.sessions s where s.user_id = uid) w
             where w.j ->> 'not_after' is null or (w.j ->> 'not_after')::timestamptz > now() order by 2 desc limit 60) x;
  exception when undefined_table or undefined_column or insufficient_privilege then out := null; end;
  return jsonb_build_object('ok', out is not null, 'sessions', coalesce(out, '[]'::jsonb));
end $$;

-- 登出別台：p_id 是 null＝這台以外的全部。這台自己要用一般的登出。
-- 那台的通知也一起停：訂閱沒有記是哪一次登入，用瀏覽器的名稱（去掉版本號）對，這台（p_device）一定留著
create or replace function public.warmth_link_session_end(p_id uuid default null, p_device text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); uid uuid := public.warmth_link__uid(); mine uuid; n integer := 0; k integer := 0; ua text[]; own text;
begin
  mine := nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id', '')::uuid;
  if p_id = mine then raise exception 'LINK_BAD: 這台要用「登出」'; end if;
  if mine is null and p_id is null then raise exception 'LINK_BAD: 認不出現在這台裝置，重新登入再試'; end if;
  perform public.warmth_link__hit(me, 'session', 40, interval '10 minutes', '登出得太快了，等一下再試');
  begin
    select left(regexp_replace(coalesce(s.user_agent, ''), '[0-9._]+', '', 'g'), 180) into own from auth.sessions s where s.id = mine;
    with d as (delete from auth.sessions s where s.user_id = uid and s.id is distinct from mine and (p_id is null or s.id = p_id) returning s.user_agent)
      select count(*), array_agg(distinct left(regexp_replace(coalesce(d.user_agent, ''), '[0-9._]+', '', 'g'), 180)) into n, ua from d;
  exception when undefined_table or undefined_column or insufficient_privilege then raise exception 'LINK_BAD: 現在不能單獨登出一台，改用「登出其他裝置」'; end;
  if n > 0 and to_regclass('public.warmth_push_subs') is not null then
    begin
      execute $q$with d as (delete from public.warmth_push_subs s where s.user_id = $1 and case when $2 <> '' then s.device_id <> $2 else left(regexp_replace(coalesce(s.ua, ''), '[0-9._]+', '', 'g'), 180) <> $5 end
          and ($3 or left(regexp_replace(coalesce(s.ua, ''), '[0-9._]+', '', 'g'), 180) = any ($4)) returning 1) select count(*) from d$q$ into k using uid, coalesce(p_device, ''), p_id is null, ua, coalesce(own, '');
    exception when undefined_table or undefined_column then k := 0; end;
  end if;
  return jsonb_build_object('ended', n, 'quiet', k);
end $$;

/* ---------- 這台裝置的通知 ---------- */
-- 伺服器還留著這台的訂閱嗎：推播服務退件幾次就會刪掉，那台裝置自己不會知道。這個環境沒有裝推播就是 null
create or replace function public.warmth_link_push_here(p_device text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := public.warmth_link__uid(); yes boolean;
begin
  if to_regclass('public.warmth_push_subs') is not null then
    begin execute 'select exists (select from public.warmth_push_subs where user_id = $1 and device_id = $2)' into yes using uid, coalesce(p_device, '');
    exception when undefined_table or undefined_column then yes := null; end;
  end if;
  return jsonb_build_object('on', yes);
end $$;

/* ---------- AI 權限總表 ---------- */
-- 我同意過的全部，一個聊天室一筆：features＝一項一項的用途（20270312 的 ai_scopes）；guest＝聊天室裡的角色能不能讀新訊息（members.ai_after）。
-- p_set＝順便改：[{room, feature, on, since}]，feature 也可以是 guest（只能關，要再同意得看過範圍，回聊天室按）。
--   since 是關掉之前的範圍，關錯了按復原才接得回去；null＝從頭開始。只影響自己說的話，別人同意了什麼不在這裡顯示
create or replace function public.warmth_link_ai_mine(p_set jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); x jsonb; rid uuid; f text; from_ timestamptz; hit uuid[] := '{}'; guests uuid[] := '{}'; ids uuid[];
begin
  if p_set is not null then
    if jsonb_typeof(p_set) <> 'array' or jsonb_array_length(p_set) not between 1 and 400 then raise exception 'LINK_BAD: 沒有要改的項目'; end if;
    perform public.warmth_link__hit(me, 'ai_scope', 60, interval '10 minutes', '改得太快了，等一下再試');
    for x in select value from jsonb_array_elements(p_set) loop
      begin rid := (x ->> 'room')::uuid; exception when others then rid := null; end;
      f := x ->> 'feature';
      if rid is null or coalesce(f, '') not in ('digest','memory','memoir','host','theme','translate','assist','guest') then raise exception 'LINK_BAD: 沒有這種用途'; end if;
      if f = 'guest' then
        if x -> 'on' = 'true'::jsonb then raise exception 'LINK_BAD: 角色要重新讀聊天，回聊天室的「AI 授權」看過範圍再同意'; end if;
        update public.warmth_link_members set ai_after = null where room_id = rid and user_id = me and ai_after is not null;
        if found then guests := guests || rid; end if;
      elsif x -> 'on' = 'true'::jsonb then
        if not exists (select from public.warmth_link_members where room_id = rid and user_id = me) then continue; end if;   -- 已經不在那個聊天室
        begin from_ := least(coalesce(nullif(x ->> 'since', '')::timestamptz, '-infinity'), now()); exception when others then raise exception 'LINK_BAD: 時間格式不對，重新整理再試一次'; end;
        insert into public.warmth_link_ai_scopes(room_id, user_id, feature, since) values (rid, me, f, from_) on conflict do nothing;
        if found then hit := hit || rid; end if;
      else
        delete from public.warmth_link_ai_scopes where room_id = rid and user_id = me and feature = f;
        if found then hit := hit || rid; end if;
      end if;
    end loop;
    -- 角色的授權少了一個人，手上的憑證就作廢（跟 warmth_link_ai 一樣換掉 ai_epoch）
    if cardinality(guests) > 0 then update public.warmth_link_rooms set rev = rev + 1, ai_epoch = gen_random_uuid() where id = any (guests); end if;
    if cardinality(hit) > 0 then
      select array_agg(distinct m.user_id) into ids from public.warmth_link_members m where m.room_id = any (hit);
      perform public.warmth_link__wake(ids, 'ai');
    end if;
  end if;
  return jsonb_build_object('rooms', (select coalesce(jsonb_agg(z.j order by z.at desc nulls last), '[]'::jsonb) from (
    select greatest((select max(s.at) from public.warmth_link_ai_scopes s where s.room_id = r.id and s.user_id = me), g.at) as at,
      jsonb_build_object('room', r.id, 'kind', r.kind, 'name', case when r.kind = 'group' then r.name else coalesce(nullif(fr.remark, ''), public.warmth_link__name(o.id)) end,
        'avatar', case when r.kind = 'group' then r.avatar else (select p.avatar from public.warmth_link_profiles p where p.id = o.id) end, 'peer', o.id, 'from', a.joined_at,
        'features', (select coalesce(jsonb_agg(jsonb_build_object('feature', s.feature, 'since', case when s.since > '-infinity' then s.since end, 'at', s.at) order by s.at desc), '[]'::jsonb)
          from public.warmth_link_ai_scopes s where s.room_id = r.id and s.user_id = me),
        'guest', case when a.ai_after is not null then jsonb_build_object('since', g.at, 'names', (select coalesce(jsonb_agg(q.name order by q.created_at), '[]'::jsonb) from public.warmth_link_guests q where q.room_id = r.id)) end) as j
      from public.warmth_link_members a join public.warmth_link_rooms r on r.id = a.room_id
        cross join lateral (select case when r.kind = 'direct' then case when r.a_id = me then r.b_id else r.a_id end end as id) o
        left join public.warmth_link_friends fr on fr.user_id = me and fr.friend_id = o.id
        left join lateral (select coalesce((select m.created_at from public.warmth_link_messages m where m.id = a.ai_after), a.joined_at) as at where a.ai_after is not null) g on true
     where a.user_id = me and (a.ai_after is not null or exists (select from public.warmth_link_ai_scopes s where s.room_id = r.id and s.user_id = me))) z));
end $$;

/* ---------- 匯出之前先點數 ---------- */
-- 每一種有幾筆、每個聊天室從哪一則開始拿、照片大約多大（p_since＝只要這個時間以後的聊天）。內容一律走原本的函式，這裡只給數字。
-- 名片、動態、坑單…的表在後面的檔案才建立，所以用文字組查詢；那張表還沒有就是 null，畫面不寫數字
create or replace function public.warmth_link_export_sizes(p_since timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n jsonb := '{}'; c bigint; k text; q text;
  off uuid[] := array(select blocked_id from public.warmth_link_blocks where user_id = me);   -- 先查一次封鎖了誰：好幾萬則訊息一則一則去查要一秒
begin
  perform public.warmth_link__hit(me, 'export_sizes', 90, interval '10 minutes', '看得太快了，等一下再試');
  for k, q in select * from (values
    ('friends', 'warmth_link_friends where user_id = $1'), ('tags', 'warmth_link_tags where pid = $1'), ('days', 'warmth_link_days where $1 in (a, b)'),
    ('moments', 'warmth_link_moments where author = $1 and gone_at is null'), ('cards', 'warmth_link_cards where user_id = $1 and gone_at is null'), ('kept', 'warmth_link_card_keeps where user_id = $1 and off_at is null'),
    ('home', 'warmth_link_homes where user_id = $1'), ('guests', 'warmth_link_guestbook where home = $1'), ('gifts', 'warmth_link_gifts where receiver = $1 and opened_at is not null'),
    ('works', 'warmth_link_works where user_id = $1 and gone_at is null'), ('lists', 'warmth_link_lists where user_id = $1 and gone_at is null'), ('oshi', 'warmth_link_oshi where owner = $1 and not gone'),
    ('goods', 'warmth_link_goods where owner = $1 and not gone'), ('vault', 'warmth_link_vault where owner = $1 and not gone'), ('favs', 'warmth_link_favs where pid = $1 and gone_at is null'), ('marks', 'warmth_link_bookmarks where pid = $1')) v(k, q) loop
    begin execute 'select count(*) from public.' || q into c using me; exception when undefined_table or undefined_column then c := null; end;
    n := n || jsonb_build_object(k, c);
  end loop;
  return jsonb_build_object('n', n,
    'rooms', (select coalesce(jsonb_object_agg(m.room_id, jsonb_build_object('after', a.id, 'n', s.n, 'bytes', s.bytes)), '{}'::jsonb)
        from public.warmth_link_members m
        cross join lateral (select greatest(m.cleared_before_id, coalesce((select x.id from public.warmth_link_messages x where x.room_id = m.room_id and x.created_at < p_since order by x.created_at desc, x.id desc limit 1), 0)) as id) a
        -- 照片直接放在訊息裡：pg_column_size 量的是存起來的大小，不用把每一張讀出來
        cross join lateral (select count(*) as n, coalesce(sum(case x.kind when 'image' then pg_catalog.pg_column_size(x.meta) when 'asset' then public.warmth_link__int(x.meta, 'size', 0, 100000000) end), 0) as bytes
            from public.warmth_link_messages x where x.room_id = m.room_id and x.id > a.id and (x.kind = 'system' or x.sender_id is null or x.sender_id <> all (off))) s
       where m.user_id = me),
    'mini', (select coalesce(jsonb_object_agg(z.room_id, z.n), '{}'::jsonb) from (select i.room_id, count(*) as n from public.warmth_mini_items i join public.warmth_link_members m on m.room_id = i.room_id and m.user_id = me where not i.gone group by i.room_id) z),
    'media', (select jsonb_build_object('n', count(*), 'bytes', coalesce(sum(size), 0)) from public.warmth_link_media where owner = me));
end $$;

/* ---------- 註銷之前 ---------- */
-- 我離開會影響到誰：好友、私聊（兩邊一起消失）、我是群主的群。heir＝沒有處理的話會自動接手的人
create or replace function public.warmth_link_farewell() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object(
    'friends', (select count(*) from public.warmth_link_friends where user_id = me),
    'chats', (select count(*) from public.warmth_link_rooms where kind = 'direct' and me in (a_id, b_id)),
    'groups', (select count(*) from public.warmth_link_members a join public.warmth_link_rooms r on r.id = a.room_id where a.user_id = me and r.kind = 'group' and to_jsonb(r) ->> 'parent' is null),
    'owned', (select coalesce(jsonb_agg(jsonb_build_object('room', r.id, 'name', r.name, 'avatar', r.avatar, 'n', (select count(*) from public.warmth_link_members c where c.room_id = r.id),
        'heir', (select jsonb_build_object('id', c.user_id, 'name', coalesce(nullif(f.remark, ''), nullif(c.nick, ''), public.warmth_link__name(c.user_id)), 'avatar', p.avatar)
          from public.warmth_link_members c join public.warmth_link_profiles p on p.id = c.user_id left join public.warmth_link_friends f on f.user_id = me and f.friend_id = c.user_id
         where c.room_id = r.id and c.user_id = public.warmth_link__heir(r.id, me))) order by r.last_at desc), '[]'::jsonb)
      from public.warmth_link_rooms r where r.kind = 'group' and r.owner_id = me and to_jsonb(r) ->> 'parent' is null));
end $$;

-- 解散群組：所有人的記錄一起消失，不能復原。只有群主可以
create or replace function public.warmth_link_dissolve(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; ids uuid[];
begin
  perform public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;
  if r.kind <> 'group' or r.owner_id is distinct from me then raise exception 'LINK_FORBIDDEN: 只有群主可以解散群組'; end if;
  if to_jsonb(r) ->> 'parent' is not null then raise exception 'LINK_BAD: 頻道請到「群組管理」裡刪除'; end if;
  select array_agg(user_id) into ids from public.warmth_link_members where room_id = p_room;
  delete from public.warmth_link_rooms where id = p_room;
  perform public.warmth_link__wake(ids, 'list');
  return jsonb_build_object('gone', true);
end $$;

-- 群裡最後一個人註銷之後，那個群誰也打不開，說過的話卻還在伺服器上：跟著刪掉。頻道跟著群走，不看它自己剩幾個人
create or replace function public.warmth_link__empty_off() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from public.warmth_link_rooms r where r.id in (select room_id from gone) and r.kind = 'group' and r.parent is null and not exists (select from public.warmth_link_members m where m.room_id = r.id);
  return null;
end $$;
drop trigger if exists warmth_link_empty_off on public.warmth_link_members;
create trigger warmth_link_empty_off after delete on public.warmth_link_members referencing old table as gone for each statement execute function public.warmth_link__empty_off();

/* ---------- 看過了就不用再通知 ---------- */
-- 訊息的通知晚 6 秒才送，這段時間對方已經讀到最新一則，就把還沒送出的收回來（正在聊天的人手機不會一直響）
create or replace function public.warmth_link__seen_off() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
begin
  if new.last_read_id >= coalesce((select last_id from public.warmth_link_rooms where id = new.room_id), 0) then
    perform public.warmth_link__push_off(new.user_id, 'room:' || new.room_id);
    perform public.warmth_link__push_off(new.user_id, 'at:' || new.room_id);
  end if;
  return null;
end $$;
drop trigger if exists warmth_link_seen_off on public.warmth_link_members;
create trigger warmth_link_seen_off after update of last_read_id on public.warmth_link_members for each row when (new.last_read_id > old.last_read_id) execute function public.warmth_link__seen_off();

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__gate', 'warmth_link__uid', 'warmth_link_sessions', 'warmth_link_session_end', 'warmth_link_push_here', 'warmth_link_ai_mine', 'warmth_link_export_sizes', 'warmth_link_farewell', 'warmth_link_dissolve', 'warmth_link__empty_off', 'warmth_link__seen_off']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

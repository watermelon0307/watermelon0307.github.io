-- 真人聊天進階：卡片訊息、靜音傳送、撤回卡片。
-- 送訊息的規則全部在 warmth_link__send；warmth_link_send 只是把「我」帶進去，之後定時訊息也走同一支。
begin;
set local lock_timeout = '5s';

/* ---------- 訊息種類多一種：card ---------- */
do $$ begin
  if not exists (select from pg_constraint where conrelid = 'public.warmth_link_messages'::regclass and conname = 'warmth_link_messages_kind_v2_ck') then
    alter table public.warmth_link_messages add constraint warmth_link_messages_kind_v2_ck
      check (kind in ('text', 'voice', 'sticker', 'image', 'redpacket', 'transfer', 'system', 'bot', 'asset', 'activity', 'card')) not valid;
  end if;
end $$;
alter table public.warmth_link_messages validate constraint warmth_link_messages_kind_v2_ck;
alter table public.warmth_link_messages drop constraint if exists warmth_link_messages_kind_check;

/* ---------- 卡片 ---------- */
-- 每一種卡片一支 warmth_link__card_<種類>(我, 聊天室, 客戶端給的)：檢查權限、自己查名字，回傳要存的東西。
-- 回傳裡的 body 是列表預覽和舊版看到的那一句，例如「[名片] 藍瀨」。
create or replace function public.warmth_link__card(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t text := p_card ->> 't'; o jsonb;
begin
  if jsonb_typeof(p_card) is distinct from 'object' or coalesce(t, '') !~ '^[a-z]{3,12}$' or to_regprocedure('public.warmth_link__card_' || t || '(uuid,uuid,jsonb)') is null then
    raise exception 'LINK_BAD: 這種卡片現在還不能傳'; end if;
  execute format('select public.%I($1, $2, $3)', 'warmth_link__card_' || t) into o using p_me, p_room, p_card;
  if jsonb_typeof(o) is distinct from 'object' then raise exception 'LINK_BAD: 這張卡片沒有東西可以傳'; end if;
  if length(o::text) > 60000 then raise exception 'LINK_TOO_BIG: 這張卡片太大了'; end if;
  return o || jsonb_build_object('t', t);
end $$;

-- 推薦名片：自己的，或好友的（對方要允許別人轉發他的名片）
create or replace function public.warmth_link__card_person(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t uuid; p public.warmth_link_profiles;
begin
  begin t := (p_card ->> 'id')::uuid; exception when others then t := null; end;
  if t is null or (t <> p_me and not public.warmth_link__is_friend(p_me, t)) then raise exception 'LINK_FORBIDDEN: 只能推薦自己或好友的名片'; end if;
  if t <> p_me and not public.warmth_link__can(t, 'card') then raise exception 'LINK_FORBIDDEN: 對方不開放別人推薦自己的名片'; end if;
  select * into p from public.warmth_link_profiles where id = t;
  return jsonb_build_object('id', p.id, 'name', p.nickname, 'handle', p.handle, 'body', '[名片] ' || p.nickname);
end $$;

/* ---------- 送出、撤回 ---------- */
create or replace function public.warmth_link__send(p_me uuid, p_room uuid, p_kind text, p_body text, p_meta jsonb, p_client_id text) returns public.warmth_link_messages
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := p_me; mem public.warmth_link_members; r public.warmth_link_rooms; m public.warmth_link_messages;
  k text := lower(btrim(coalesce(p_kind, ''))); body text := coalesce(p_body, ''); meta jsonb := coalesce(p_meta, '{}'::jsonb); o jsonb := '{}'::jsonb;
  cid text := nullif(left(btrim(coalesce(p_client_id, '')), 64), ''); peer uuid; n integer; sm text; g public.warmth_link_guests;
  ref public.warmth_link_messages; raw bytea; mime text; fname text;
  amt integer; cnt integer; md text; note text; v_to uuid; pk bigint; v_img text; v_name text;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text,1));
  select * into r from public.warmth_link_rooms where id = p_room for update;   -- 同一個聊天室一次寫一則，順序才一致
  mem := public.warmth_link__member(p_room, me);
  if cid is not null then
    select * into m from public.warmth_link_messages where sender_id = me and client_id = cid;
    if m.id is not null and (m.room_id<>p_room or m.id<=mem.cleared_before_id) then raise exception 'LINK_BAD: 訊息編號衝突'; end if;
    if m.id is not null then return m; end if;   -- 重送：回原本那一則
  end if;
  if jsonb_typeof(meta) <> 'object' then raise exception 'LINK_BAD: 訊息格式不對'; end if;
  if r.kind = 'direct' then
    peer := case when r.a_id = me then r.b_id else r.a_id end;
    if public.warmth_link__is_blocked(me, peer) then raise exception 'LINK_BLOCKED: 你們之間有封鎖，不能傳訊息'; end if;
    if not exists(select from public.warmth_link_friends where user_id=peer and friend_id=me and messages_on) then raise exception 'LINK_NOT_FRIEND: 你們目前無法傳訊息'; end if;
  end if;
  select count(*) into n from public.warmth_link_messages where sender_id = me and kind <> 'system' and created_at > clock_timestamp() - interval '1 minute';
  if n >= 30 then raise exception 'LINK_RATE: 傳得太快了，休息一下再傳（每分鐘最多 30 則）'; end if;

  perform public.warmth_link__speak(p_room, me, k, body);   -- 頻道權限、禁言、反垃圾
  perform public.warmth_link__safe(body);
  if meta ? 'reply' then
    ref:=public.warmth_link__visible((meta->>'reply')::bigint,me);
    if ref.room_id<>p_room then raise exception 'LINK_FORBIDDEN: 只能引用本聊天室的訊息'; end if;
  end if;
  if k = 'asset' then
    perform public.warmth_link__hit(me,'upload',30,interval '1 day','今日附件已達上限');
    mime:=lower(split_part(meta->>'mime',';',1));
    fname:=left(btrim(regexp_replace(coalesce(meta->>'name',''), '[\x01-\x1F\x7F/\\:*?"<>|\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]', '', 'g')),80);   -- 拿掉路徑、控制字元和會把副檔名顛倒的字；中文檔名照留
    if coalesce(mime,'') not in ('audio/webm','audio/ogg','audio/mp4','audio/mpeg','video/mp4','video/webm','image/gif','image/png','image/jpeg','image/webp','application/pdf','application/zip','text/plain','text/markdown')
      or coalesce(length(meta->>'data'),0) not between 4 and 6990508 then raise exception 'LINK_BAD: 不支援此附件類型或大小'; end if;
    raw:=decode(meta->>'data','base64');
    if octet_length(raw) not between 1 and 5242880 then raise exception 'LINK_TOO_BIG: 附件上限 5 MB'; end if;
    o:=jsonb_build_object('name',fname,'mime',mime,'size',octet_length(raw));
    -- 語音：長度、波形，還有錄的人看過的字幕（內文）一起留著；別種附件不帶文字
    if mime like 'audio/%' then
      o:=o||jsonb_strip_nulls(jsonb_build_object('secs',public.warmth_link__int(meta,'secs',1,3600),'wave',substring(meta->>'wave' from '^[0-9a-z]{8,64}$')));
      body:=left(btrim(coalesce(body,''),E' \n\r\t'),500);
    else body:=''; end if;
    sm:=case when mime like 'audio/%' then '[音訊]' when mime like 'video/%' then '[影片]' when mime='image/gif' then '[GIF]' when mime like 'image/%' then '[圖片]' else '[檔案]' end || ' ' || fname;
  elsif k = 'text' then
    body := btrim(body, E' \n\r\t');
    if body = '' then raise exception 'LINK_BAD: 訊息是空的'; end if;
    if char_length(body) > 2000 then raise exception 'LINK_TOO_BIG: 訊息太長了（上限 2000 字）'; end if;
    -- 群組裡 @ 到的人：客戶端給編號，只留真的在這裡的成員；'all'＝所有人，要有發公告的權限。通知照這一欄送（warmth_link__sent）
    if r.kind = 'group' and jsonb_typeof(meta -> 'mentions') = 'array' then
      select jsonb_agg(x.id) into o from (
        select 'all' as id where meta -> 'mentions' ? 'all' and public.warmth_link__may(p_room, me, 'notice')
        union all (select a.user_id::text from public.warmth_link_members a where a.room_id = p_room and a.user_id <> me and meta -> 'mentions' ? a.user_id::text limit 50)) x;
      o := case when o is null then '{}'::jsonb else jsonb_build_object('mentions', o) end;
    end if;
    sm := body;
  elsif k = 'voice' then
    body := btrim(body, E' \n\r\t');
    if body = '' then raise exception 'LINK_BAD: 語音是空的'; end if;
    if char_length(body) > 500 then raise exception 'LINK_TOO_BIG: 語音太長了（上限 500 字）'; end if;
    o := jsonb_build_object('dur', coalesce(public.warmth_link__int(meta, 'dur', 1, 120), least(60, greatest(1, char_length(body) / 4))));
    sm := '[語音] ' || body;
  elsif k = 'sticker' then
    v_name := public.warmth_link__line(meta ->> 'name', 40);
    if coalesce(meta ->> 'img', '') <> '' then
      o := jsonb_build_object('name', v_name, 'img', public.warmth_link__img(meta ->> 'img', 102400, '表情'));
    elsif coalesce(meta ->> 'id', '') ~ '^[A-Za-z0-9_.:-]{1,60}$' then
      o := jsonb_build_object('name', v_name, 'id', meta ->> 'id');
    else
      raise exception 'LINK_BAD: 表情的格式不對';
    end if;
    body := ''; sm := '[表情]' || case when v_name <> '' then ' ' || v_name else '' end;
  elsif k = 'image' then
    v_img := public.warmth_link__img(meta ->> 'img', 409600, '圖片');
    if v_img is null then raise exception 'LINK_BAD: 沒有圖片'; end if;
    o := jsonb_build_object('img', v_img, 'w', coalesce(public.warmth_link__int(meta, 'w', 1, 8000), 0), 'h', coalesce(public.warmth_link__int(meta, 'h', 1, 8000), 0));
    body := ''; sm := '[圖片]';
  elsif k = 'bot' then
    if public.warmth_link__after(p_room) is null or meta->>'epoch' is distinct from r.ai_epoch::text then raise exception 'LINK_FORBIDDEN: AI 授權尚未完成或已變更'; end if;
    select * into g from public.warmth_link_guests where room_id = p_room and owner_id = me;
    if g.room_id is null then raise exception 'LINK_FORBIDDEN: 你沒有帶角色進這個聊天'; end if;
    if g.last_at is not null and g.last_at > clock_timestamp() - interval '6 seconds' then raise exception 'LINK_RATE: 角色說得太快了'; end if;
    body := btrim(body, E' \n\r\t');
    if body = '' then raise exception 'LINK_BAD: 訊息是空的'; end if;
    if char_length(body) > 2000 then raise exception 'LINK_TOO_BIG: 訊息太長了（上限 2000 字）'; end if;
    update public.warmth_link_guests set last_at = clock_timestamp() where room_id = p_room and owner_id = me;
    o := jsonb_build_object('name', g.name, 'key', g.key);
    sm := g.name || '：' || body;
  elsif k in ('redpacket', 'transfer') then
    amt := public.warmth_link__int(meta, 'amount', 1, 2000000);
    if amt is null then raise exception 'LINK_BAD: 金額要在 0.1 到 200000 之間'; end if;
    note := public.warmth_link__line(meta ->> 'note', 40);
    if k = 'transfer' then
      cnt := 1; md := 'even';
      if r.kind = 'direct' then v_to := peer;
      else
        begin v_to := (meta ->> 'to')::uuid; exception when others then v_to := null; end;
        if v_to is null or v_to = me or not exists (select 1 from public.warmth_link_members where room_id = p_room and user_id = v_to) then
          raise exception 'LINK_BAD: 請選一位群成員當收款人';
        end if;
      end if;
    else
      md := case when meta ->> 'mode' = 'even' then 'even' else 'luck' end;
      if r.kind = 'direct' then cnt := 1;
      else
        cnt := coalesce(public.warmth_link__int(meta, 'count', 1, 50), 0);
        select count(*) into n from public.warmth_link_members where room_id = p_room;
        if cnt < 1 or cnt > n then raise exception 'LINK_BAD: 紅包個數要在 1 到群人數（%）之間', n; end if;
      end if;
      if amt < cnt then raise exception 'LINK_BAD: 金額太少，每個紅包至少 0.1'; end if;
    end if;
    insert into public.warmth_link_packets(room_id, sender_id, kind, to_id, mode, total, count, shares, note)
    values (p_room, me, k, v_to, md, amt, cnt, public.warmth_link__split(amt, cnt, md), note) returning id into pk;
    o := jsonb_build_object('packet', pk, 'amount', amt, 'count', cnt, 'mode', md, 'note', note) ||
         case when v_to is null then '{}'::jsonb else jsonb_build_object('to', v_to, 'to_name', public.warmth_link__name(v_to)) end;
    body := note;
    sm := case when k = 'transfer' then '[轉帳]' else '[紅包]' end || case when note <> '' then ' ' || note else '' end;
  elsif k = 'card' then
    -- 卡片：客戶端只給種類和編號，名字、標題、內容由伺服器自己查（warmth_link__card_<種類>）
    o := public.warmth_link__card(me, p_room, meta -> 'card');
    body := left(coalesce(nullif(btrim(o ->> 'body'), ''), '[卡片]'), 200); perform public.warmth_link__safe(body);
    o := jsonb_build_object('card', o - 'body'); sm := body;
  else
    raise exception 'LINK_BAD: 不支援的訊息種類';
  end if;
  if meta -> 'silent' = 'true'::jsonb then o := o || '{"silent":true}'::jsonb; end if;   -- 靜音傳送：對方照樣收到，只是不響、不推播

  m := public.warmth_link__post(p_room, me, k, body, o, cid, sm);
  if ref.id is not null then update public.warmth_link_messages set reply_to=ref.id where id=m.id returning * into m; end if;
  if raw is not null then insert into public.warmth_friend_assets values(m.id,raw); end if;
  if pk is not null then update public.warmth_link_packets set msg_id = m.id where id = pk; end if;
  if coalesce(cid, '') not like 'later:%' then update public.warmth_link_members set last_read_id = m.id where room_id = p_room and user_id = me; end if;   -- 定時訊息是排程送的，本人不一定看過前面的
  perform public.warmth_link__sent(m, coalesce(m.meta -> 'silent' = 'true'::jsonb, false));
  return m;
end $$;

create or replace function public.warmth_link_send(p_room uuid, p_kind text, p_body text default '', p_meta jsonb default '{}'::jsonb, p_client_id text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  return public.warmth_link__mj(public.warmth_link__send(public.warmth_link__me(), p_room, p_kind, p_body, p_meta, p_client_id));
end $$;

create or replace function public.warmth_link_recall(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages; mem public.warmth_link_members;
begin
  select * into m from public.warmth_link_messages where id = p_id and sender_id = me for update;
  if m.id is null then raise exception 'LINK_NOT_FOUND: 找不到這則訊息'; end if;
  mem := public.warmth_link__member(m.room_id, me);
  if m.kind not in ('text', 'voice', 'sticker', 'image', 'bot', 'asset', 'card') and not (m.kind = 'activity' and m.meta ->> 'type' = 'mini') then raise exception 'LINK_BAD: 這種訊息不能撤回'; end if;
  if m.recalled_at is not null then return jsonb_build_object('recalled', true); end if;
  if m.created_at < clock_timestamp() - interval '2 minutes' then raise exception 'LINK_TOO_LATE: 超過 2 分鐘，不能撤回了'; end if;
  update public.warmth_link_messages set recalled_at = clock_timestamp(), body = '', meta = '{}'::jsonb where id = m.id;
  delete from public.warmth_friend_assets where id=m.id;
  delete from public.warmth_friend_reactions where mid=m.id;
  update public.warmth_link_rooms set pin=case when pin=m.id then null else pin end,rev=rev+1 where id=m.room_id;
  perform public.warmth_link__sys(m.room_id, me, public.warmth_link__name(me) || ' 撤回了一則訊息', jsonb_build_object('recall', m.id), false);
  return jsonb_build_object('recalled', true);
end $$;

/* ---------- 讀到哪裡 ---------- */
-- 跟 20270109 的同一支一樣，只多了 receipts 那一行：隱私裡的「讓對方知道我讀了」關掉，對方只看得到已送達
create or replace function public.warmth_link_messages(p_room uuid, p_after bigint default null, p_before bigint default null, p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  out jsonb; n integer; v_seen bigint; v_delivered bigint; peer uuid;
begin
  mem := public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room;
  if p_after is not null then
    select coalesce(jsonb_agg(public.warmth_link__mj(x) order by x.id), '[]'::jsonb), count(*) into out, n from (
      select m.* from public.warmth_link_messages m
       where m.room_id = p_room and m.id > greatest(p_after, mem.cleared_before_id)
         and (m.kind = 'system' or not exists (select 1 from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id))
       order by m.id asc limit lim + 1) x;
    if n > lim then out := out - lim; end if;
  else
    select coalesce(jsonb_agg(public.warmth_link__mj(x) order by x.id), '[]'::jsonb), count(*) into out, n from (
      select m.* from public.warmth_link_messages m
       where m.room_id = p_room and m.id > mem.cleared_before_id and (p_before is null or m.id < p_before)
         and (m.kind = 'system' or not exists (select 1 from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id))
       order by m.id desc limit lim + 1) x;
    if n > lim then out := out - 0; end if;
  end if;
  if r.kind = 'direct' then
    select last_read_id, greatest(last_read_id, delivered_id), user_id into v_seen, v_delivered, peer from public.warmth_link_members where room_id = p_room and user_id <> me limit 1;
    if not public.warmth_link__can(peer, 'receipts') then v_seen := 0; end if;   -- 對方不讓別人知道讀了沒：只看得到已送達
  end if;
  return jsonb_build_object('messages', out, 'more', n > lim, 'rev', r.rev, 'last_id', r.last_id, 'seen', coalesce(v_seen, 0), 'read', mem.last_read_id,
    'delivered',greatest(0,v_seen,v_delivered),'cleared',mem.cleared_before_id);
end $$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__card', 'warmth_link__card_person', 'warmth_link__send', 'warmth_link_send', 'warmth_link_recall', 'warmth_link_messages']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

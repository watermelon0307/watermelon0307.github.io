-- 檢舉的共同入口：帳號、訊息、動態、名片、坑單、裝扮……都走 report_item。
-- 每一種內容由它自己的檔案提供兩個內部函式，這裡照名字找，找不到就不收：
--   warmth_link__evidence_<種類>(誰檢舉, 編號) → {target, evidence, ref?}，看不到的內容要丟 LINK_NOT_FOUND
--   warmth_link__hide_<種類>(編號)             → 公開內容才有；三個不同的人檢舉後先藏起來，等人看過
-- 另外讓隱私裡的「讓對方知道我讀了」真的有用（warmth_link_messages 的 seen）。
-- 需要 20270311（名片）、20270312（檢舉紀錄）、20270313（訊息）。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 帳號 ---------- */
-- 有過交集就能檢舉：看得到名片的、自己找到過的、有申請往來的、已經封鎖的；對方封鎖了我也還能檢舉
create or replace function public.warmth_link__evidence_user(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.warmth_link_profiles;
begin
  if coalesce(p_ref, '') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then select * into p from public.warmth_link_profiles where id = p_ref::uuid; end if;
  if p.id is null or not (public.warmth_link__met(p_me, p.id)
      or exists (select from public.warmth_link_looks where viewer = p_me and pid = p.id)
      or exists (select from public.warmth_link_blocks where user_id = p_me and blocked_id = p.id)
      or exists (select from public.warmth_link_requests where (from_id = p.id and to_id = p_me) or (from_id = p_me and to_id = p.id))
      or exists (select from public.warmth_link_rooms where kind = 'direct' and a_id = least(p_me, p.id) and b_id = greatest(p_me, p.id))) then
    raise exception 'LINK_NOT_FOUND: 找不到這個人';
  end if;
  return jsonb_build_object('target', p.id, 'evidence', jsonb_strip_nulls(jsonb_build_object('name', p.nickname, 'handle', p.handle,
    'sign', nullif(p.sign, ''), 'mood', nullif(public.warmth_link__mood(p_me, p.id) ->> 'text', ''))));
end $$;

/* ---------- 訊息 ---------- */
create or replace function public.warmth_link__quote(m public.warmth_link_messages, p_max integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'who', case when m.kind = 'bot' then left(coalesce(m.meta ->> 'name', ''), 24) || '（AI）' else public.warmth_link__name(m.sender_id) end,
    'by', m.sender_id, 'kind', m.kind, 'at', m.created_at,
    'text', coalesce(nullif(public.warmth_link__line(m.body, p_max), ''), '[' || case m.kind when 'image' then '圖片' when 'sticker' then '表情' when 'asset' then '檔案' when 'redpacket' then '紅包' when 'transfer' then '轉帳' else m.kind end || ']'
      || coalesce(' ' || nullif(public.warmth_link__line(m.meta ->> 'name', 60), ''), '')))
$$;
-- p_ref：「123」只有這一則；「123+5」連同前五則。只收自己看得到的，紀錄一律記在同一則底下
create or replace function public.warmth_link__evidence_message(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_messages; x public.warmth_link_messages; lines jsonb; k bigint; n integer := 0;
begin
  if coalesce(p_ref, '') !~ '^[0-9]{1,18}(\+5)?$' then raise exception 'LINK_NOT_FOUND: 找不到這則訊息'; end if;
  begin m := public.warmth_link__visible(split_part(p_ref, '+', 1)::bigint, p_me);
  exception when raise_exception then raise exception 'LINK_NOT_FOUND: 這則訊息已經收回，或你看不到了'; end;
  if m.sender_id is null or m.kind = 'system' then raise exception 'LINK_BAD: 系統訊息不用檢舉'; end if;
  lines := jsonb_build_array(public.warmth_link__quote(m, 500));
  if p_ref like '%+5' then
    for k in select id from public.warmth_link_messages where room_id = m.room_id and id < m.id and kind <> 'system' and sender_id is not null and recalled_at is null order by id desc limit 40 loop
      begin x := public.warmth_link__visible(k, p_me); exception when raise_exception then continue; end;
      lines := jsonb_build_array(public.warmth_link__quote(x, 160)) || lines; n := n + 1;   -- 前後文短一點，六則加起來也放得下
      exit when n = 5;
    end loop;
  end if;
  return jsonb_build_object('target', m.sender_id, 'ref', m.id::text, 'evidence', jsonb_build_object('room', m.room_id, 'lines', lines));
end $$;

/* ---------- 送出檢舉 ---------- */
create or replace function public.warmth_link_report_item(p_kind text, p_ref text, p_reason text, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); k text := coalesce(p_kind, ''); r text := btrim(coalesce(p_ref, '')); o jsonb; proof jsonb; old jsonb; n integer; gone boolean := false;
begin
  if k !~ '^[a-z]{3,20}$' or to_regprocedure('public.warmth_link__evidence_' || k || '(uuid,text)') is null then raise exception 'LINK_BAD: 這裡不能直接檢舉，請打開對方的名片再檢舉'; end if;
  if char_length(r) not between 1 and 80 then raise exception 'LINK_NOT_FOUND: 找不到要檢舉的內容'; end if;
  execute format('select public.%I($1, $2)', 'warmth_link__evidence_' || k) into o using me, r;
  if jsonb_typeof(o) is distinct from 'object' then raise exception 'LINK_NOT_FOUND: 找不到要檢舉的內容'; end if;
  r := coalesce(o ->> 'ref', r); proof := coalesce(o -> 'evidence', '{}'::jsonb);
  if octet_length(proof::text) > 8000 then proof := jsonb_build_object('text', left(proof::text, 1800)); end if;
  perform pg_advisory_xact_lock(hashtextextended('report:' || k || ':' || r, 0));   -- 兩個人同時檢舉也數得對
  select evidence into old from public.warmth_link_reports where reporter = me and kind = k and ref = r;
  perform public.warmth_link__report(me, (o ->> 'target')::uuid, k, r, p_reason, btrim(coalesce(p_note, '')), proof);
  -- 再檢舉一次只換原因和補充；第一次看到的內容留著，對方事後改掉也查得到
  if old - 'again' is distinct from proof and old is not null and octet_length((old || jsonb_build_object('again', proof))::text) <= 8000 then
    update public.warmth_link_reports set evidence = old || jsonb_build_object('again', proof) where reporter = me and kind = k and ref = r;
  end if;
  select count(distinct reporter) into n from public.warmth_link_reports where kind = k and ref = r and state = 'open';   -- 看過沒問題的不再算
  if n >= 3 and to_regprocedure('public.warmth_link__hide_' || k || '(text)') is not null then
    execute format('select public.%I($1)', 'warmth_link__hide_' || k) using r; gone := true;
  end if;
  return jsonb_build_object('count', n, 'hidden', gone);
end $$;

/* ---------- 讓對方知道我讀了 ---------- */
-- 跟 20270109 的同一支一樣，只多了 receipts 那一行。要改這支函式的人，兩個地方都要看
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
    'warmth_link__evidence_user', 'warmth_link__quote', 'warmth_link__evidence_message', 'warmth_link_report_item', 'warmth_link_messages']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

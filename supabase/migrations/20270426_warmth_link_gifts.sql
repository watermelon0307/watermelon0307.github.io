-- 虛擬禮物：聊天裡送的免費小東西，拆開、回謝、收進「收到的禮物」。
-- 需要 20270403、20270404、20270405。可以重複執行。
--
-- 一定要成立的事：
-- · 全部免費，不碰虹幣與錢包。每人每天（台北時間）最多送 5 份，由這裡數，收回訊息也不會把次數還回來。
-- · 只能送給好友：不是好友、封鎖了、不在這個聊天室都送不出去。對方設了不收我的訊息，禮物、附的話、回謝也一樣不收。
-- · 附的話和回謝只有送的人與收的人看得到；群組裡其他人只知道誰送給誰、拆了沒。
-- · 收到的禮物預設只有自己看得到；自己打開之後好友看得到「有哪幾種」，不寫誰送的、寫了什麼。關掉「允許查看資料」的好友看不到，跟沒打開一樣。
-- · 禮物不能轉發：同一個編號只能送一次。
-- · 解除好友或封鎖之後，清單和匯出只留送的那時候的名字，查不到對方現在叫什麼、長怎樣；封鎖之後才拆的，送的人看不出來。
-- · 附的話和回謝可以檢舉（report_send 的 gift）：聊天裡那則訊息沒有這些字，只檢舉訊息的話管理員看不到。
begin;
set local lock_timeout = '5s';

create table if not exists public.warmth_link_gifts (
  id uuid primary key,
  kind text not null check (kind ~ '^[a-z]{2,12}$'),
  note text not null default '' check (char_length(note) <= 60),
  from_id uuid references public.warmth_link_profiles(id) on delete set null,
  to_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  room_id uuid references public.warmth_link_rooms(id) on delete set null,
  at timestamptz not null default now(),
  opened_at timestamptz,
  thanks text not null default '' check (char_length(thanks) <= 60),
  thanks_at timestamptz,
  hidden boolean not null default false,      -- 收的人從架上拿掉
  back boolean not null default false         -- 還沒拆就被送的人撤回
);
-- 送的時候兩個人叫什麼。還是好友就用現在的名字；不是了才用這個。註銷的人清掉（下面的觸發器）
alter table public.warmth_link_gifts add column if not exists from_name text not null default '', add column if not exists to_name text not null default '';
create index if not exists warmth_link_gifts_to on public.warmth_link_gifts (to_id, at desc);
create index if not exists warmth_link_gifts_from on public.warmth_link_gifts (from_id, at desc);
create index if not exists warmth_link_gifts_room on public.warmth_link_gifts (room_id);

-- 有哪些禮物。名字放在這裡，聊天列表那一句才寫得出來；圖是手機自己畫的（os/link/gift-art.mjs），要加新的兩邊一起加
create or replace function public.warmth_link__gift_name(p_kind text) returns text
language sql immutable security definer set search_path = '' as $$
  select case p_kind when 'tea' then '一杯熱茶' when 'star' then '一顆星' when 'memo' then '一張便條' when 'flower' then '一朵花' when 'umbrella' then '一把傘' when 'hug' then '一個擁抱'
    when 'moon' then '一彎月亮' when 'candy' then '一顆糖' when 'shell' then '一枚貝殼' when 'lamp' then '一盞小燈' when 'cake' then '一塊蛋糕' when 'clover' then '一株幸運草'
    when 'boat' then '一艘紙船' when 'mitten' then '一雙手套' when 'plane' then '一架紙飛機' when 'song' then '一首小曲' end
$$;
create or replace function public.warmth_link__gift_left(p_me uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, 5 - (select count(*) from public.warmth_link_gifts where from_id = p_me and at >= (date_trunc('day', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei')))::integer
$$;

-- 現在能不能說話給他：是好友、沒有封鎖、他沒有設不收我的訊息
create or replace function public.warmth_link__gift_may(p_me uuid, p_to uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not public.warmth_link__is_blocked(p_me, p_to) and public.warmth_link__is_friend(p_me, p_to) and exists (select from public.warmth_link_friends where user_id = p_to and friend_id = p_me and messages_on)
$$;

/* ---------- 送：聊天卡片 {t:'gift', id, kind, note, to} ---------- */
create or replace function public.warmth_link__card_gift(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare top public.warmth_link_rooms := public.warmth_link__top(p_room); v uuid; gid uuid; k text := p_card ->> 'kind'; nm text := public.warmth_link__gift_name(p_card ->> 'kind'); note text := public.warmth_link__line(p_card ->> 'note', 60);
begin
  if nm is null then raise exception 'LINK_BAD: 沒有這種禮物'; end if;
  begin gid := (p_card ->> 'id')::uuid; exception when others then gid := null; end;
  if gid is null then raise exception 'LINK_BAD: 禮物的格式不對'; end if;
  if exists (select from public.warmth_link_gifts where id = gid) then raise exception 'LINK_BAD: 禮物不能轉發'; end if;
  if top.kind = 'direct' then v := case when top.a_id = p_me then top.b_id else top.a_id end;
  else
    begin v := (p_card ->> 'to')::uuid; exception when others then v := null; end;
    if v is null or v = p_me or not exists (select from public.warmth_link_members where room_id = top.id and user_id = v) then raise exception 'LINK_BAD: 請選一位群成員'; end if;
  end if;
  if v is null or public.warmth_link__is_blocked(p_me, v) or not public.warmth_link__is_friend(p_me, v) then raise exception 'LINK_NOT_FRIEND: 僅能送給好友'; end if;
  if not public.warmth_link__gift_may(p_me, v) then raise exception 'LINK_NOT_FRIEND: 你們目前無法傳訊息'; end if;
  perform public.warmth_link__safe(note);
  -- __send 已經鎖住這個人，兩台手機一起送也不會超過
  if public.warmth_link__gift_left(p_me) = 0 then raise exception 'LINK_LIMIT: 今天的 5 份禮物送完了，明天再送'; end if;
  insert into public.warmth_link_gifts(id, kind, note, from_id, to_id, room_id, from_name, to_name) values (gid, k, note, p_me, v, top.id, public.warmth_link__name(p_me), public.warmth_link__name(v));
  -- 不在這裡叫醒對方：訊息存好就會通知。先占住他那一列，兩個人在兩個群同時互相送就會互相等
  -- 附的話不寫進卡片：群組裡其他人也讀得到卡片
  return jsonb_build_object('id', gid, 'kind', k, 'to', v, 'to_name', public.warmth_link__name(v), 'body', '[禮物] 一份小禮物');
end $$;

-- 撤回訊息：還沒拆就收回；拆過的留在對方那裡
create or replace function public.warmth_link__gift_recall() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.warmth_link_gifts set back = true, note = '' where id::text = old.meta #>> '{card,id}' and from_id = old.sender_id and opened_at is null;
  return null;
end $$;
drop trigger if exists warmth_link_gift_recall on public.warmth_link_messages;
create trigger warmth_link_gift_recall after update of recalled_at on public.warmth_link_messages
  for each row when (old.recalled_at is null and new.recalled_at is not null and old.kind = 'card' and old.meta #>> '{card,t}' = 'gift') execute function public.warmth_link__gift_recall();

-- 送的人註銷（from_id 變成空的）：他的名字和他寫的話一起拿掉，禮物留著
create or replace function public.warmth_link__gift_orphan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.from_name := ''; new.note := '';
  return new;
end $$;
drop trigger if exists warmth_link_gift_orphan on public.warmth_link_gifts;
create trigger warmth_link_gift_orphan before update of from_id on public.warmth_link_gifts for each row when (old.from_id is not null and new.from_id is null) execute function public.warmth_link__gift_orphan();

/* ---------- 看、拆、回謝 ---------- */
-- 封鎖之後才拆的，送的人看起來一直是「還沒拆」
create or replace function public.warmth_link__gift_json(g public.warmth_link_gifts, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'kind', g.kind, 'at', g.at, 'opened', g.opened_at is not null and not (g.from_id is not distinct from p_me and exists (select from public.warmth_link_blocks b
      where ((b.user_id = g.to_id and b.blocked_id = g.from_id) or (b.user_id = g.from_id and b.blocked_id = g.to_id)) and b.created_at <= g.opened_at)), 'mine', coalesce(g.from_id = p_me, false), 'forme', g.to_id = p_me)
    || case when p_me = g.from_id or p_me = g.to_id then jsonb_build_object('note', g.note, 'thanks', g.thanks) else '{}'::jsonb end
$$;
-- 畫面上那幾張卡片現在怎麼樣。看不到的不回，也不說它存在
create or replace function public.warmth_link_gift_look(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return coalesce((select jsonb_agg(public.warmth_link__gift_json(g, me)) from public.warmth_link_gifts g
    where g.id = any (p_ids[1:60]) and not g.back and (g.to_id = me or g.from_id = me or exists (select from public.warmth_link_members m where m.room_id = g.room_id and m.user_id = me))), '[]'::jsonb);
end $$;
create or replace function public.warmth_link_gift_open(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_link_gifts;
begin
  select * into g from public.warmth_link_gifts where id = p_id and to_id = me and not back for update;
  if g.id is null then raise exception 'LINK_NOT_FOUND: 找不到這份禮物'; end if;
  if g.opened_at is null then
    update public.warmth_link_gifts set opened_at = now() where id = g.id returning * into g;
    if g.from_id is not null and not public.warmth_link__is_blocked(me, g.from_id) then perform public.warmth_link__wake(array[g.from_id], 'gift'); end if;
  end if;
  return public.warmth_link__gift_json(g, me);
end $$;
create or replace function public.warmth_link_gift_thank(p_id uuid, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_link_gifts; t text := public.warmth_link__line(p_text, 60);
begin
  select * into g from public.warmth_link_gifts where id = p_id and to_id = me and not back for update;
  if g.id is null then raise exception 'LINK_NOT_FOUND: 找不到這份禮物'; end if;
  if t = '' then raise exception 'LINK_BAD: 還沒寫內容'; end if;
  if g.from_id is null or public.warmth_link__is_blocked(me, g.from_id) or not public.warmth_link__is_friend(me, g.from_id) then raise exception 'LINK_NOT_FRIEND: 對方已不是好友，無法回謝'; end if;
  if not public.warmth_link__gift_may(me, g.from_id) then raise exception 'LINK_NOT_FRIEND: 你們目前無法傳訊息'; end if;
  perform public.warmth_link__hit(me, 'thank', 60, interval '1 hour', '操作太頻繁，等一下再試');
  perform public.warmth_link__safe(t);
  update public.warmth_link_gifts set thanks = t, thanks_at = now(), opened_at = coalesce(opened_at, now()) where id = g.id returning * into g;
  perform public.warmth_link__wake(array[g.from_id], 'gift');
  return public.warmth_link__gift_json(g, me);
end $$;

/* ---------- 收到的禮物 ---------- */
-- 誰送的。不帶大頭貼：同一個人送很多份，一張圖不用每一份都再傳一次；畫面從好友清單拿
create or replace function public.warmth_link__gift_from(g public.warmth_link_gifts, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when g.from_id is null then null when public.warmth_link__is_friend(p_me, g.from_id) then public.warmth_link__pj(g.from_id) - 'avatar'
    else jsonb_build_object('id', g.from_id, 'nickname', coalesce(nullif(g.from_name, ''), '以前的好友')) end
$$;
-- 不給 p_user：我的，連同今天還能送幾份、好友看不看得到。給 p_user：好友打開了才有，只有種類與數量
create or replace function public.warmth_link_gifts(p_user uuid default null, p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); shown boolean;
begin
  if p_user is not null and p_user <> me then
    if public.warmth_link__is_blocked(me, p_user) or not public.warmth_link__is_friend(me, p_user) then raise exception 'LINK_NOT_FOUND: 找不到這個人'; end if;
    shown := public.warmth_link__lets(p_user, me) and coalesce((select value ->> 'show' = 'true' from public.warmth_link_prefs where user_id = p_user and key = 'gifts'), false);
    if not shown then return jsonb_build_object('show', false, 'n', 0, 'kinds', '[]'::jsonb); end if;
    return (select jsonb_build_object('show', true, 'n', coalesce(sum(z.n), 0), 'kinds', coalesce(jsonb_agg(jsonb_build_object('kind', z.kind, 'n', z.n) order by z.n desc, z.kind), '[]'::jsonb))
      from (select kind, count(*) n from public.warmth_link_gifts where to_id = p_user and opened_at is not null and not hidden and not back group by kind) z);
  end if;
  return jsonb_build_object('left', public.warmth_link__gift_left(me), 'max', 5,
    'show', coalesce((select value ->> 'show' = 'true' from public.warmth_link_prefs where user_id = me and key = 'gifts'), false),
    'n', (select count(*) from public.warmth_link_gifts where to_id = me and not hidden and not back),
    'wait', (select count(*) from public.warmth_link_gifts where to_id = me and not hidden and not back and opened_at is null),
    'list', (select coalesce(jsonb_agg(public.warmth_link__gift_json(z.g, me) || jsonb_build_object('from', public.warmth_link__gift_from(z.g, me), 'friend', public.warmth_link__is_friend(me, (z.g).from_id)) order by (z.g).at desc), '[]'::jsonb)
      from (select g from public.warmth_link_gifts g where g.to_id = me and not g.hidden and not g.back and (p_before is null or g.at < p_before) order by g.at desc limit 60) z));
end $$;
create or replace function public.warmth_link_gift_drop(p_id uuid, p_on boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  update public.warmth_link_gifts set hidden = coalesce(p_on, true) where id = p_id and to_id = me and not back;
  if not found then raise exception 'LINK_NOT_FOUND: 找不到這份禮物'; end if;
  return jsonb_build_object('id', p_id, 'hidden', coalesce(p_on, true));
end $$;

create or replace function public.warmth_link__export_gifts(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'received', coalesce((select jsonb_agg(jsonb_build_object('kind', public.warmth_link__gift_name(kind), 'from', coalesce(public.warmth_link__gift_from(g, p_me) ->> 'nickname', '已註銷的帳號'), 'note', note, 'thanks', thanks, 'at', at, 'opened_at', opened_at) order by at) from public.warmth_link_gifts g where to_id = p_me and not back), '[]'::jsonb),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('kind', public.warmth_link__gift_name(kind), 'to', case when public.warmth_link__is_friend(p_me, to_id) then public.warmth_link__name(to_id) else coalesce(nullif(to_name, ''), '以前的好友') end, 'note', note, 'thanks', thanks, 'at', at) order by at) from public.warmth_link_gifts where from_id = p_me and not back), '[]'::jsonb))
$$;

-- 檢舉附的話或回謝：只有收到那句話的人能檢舉
create or replace function public.warmth_link__reported_gift(p_me uuid, p_ref text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when g.to_id = p_me then jsonb_build_object('owner', g.from_id, 'text', public.warmth_link__gift_name(g.kind) || case when g.note <> '' then '，附的話：' || g.note else '' end)
      else jsonb_build_object('owner', g.to_id, 'text', '回謝：' || g.thanks) end
    from public.warmth_link_gifts g where g.id::text = p_ref and not g.back and (g.to_id = p_me and g.from_id is not null or g.from_id = p_me and g.thanks <> '')
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_gifts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__gift_name', 'warmth_link__gift_left', 'warmth_link__gift_may', 'warmth_link__card_gift', 'warmth_link__gift_recall',
    'warmth_link__gift_orphan', 'warmth_link__gift_json', 'warmth_link_gift_look', 'warmth_link_gift_open', 'warmth_link_gift_thank',
    'warmth_link__gift_from', 'warmth_link_gifts', 'warmth_link_gift_drop', 'warmth_link__export_gifts', 'warmth_link__reported_gift']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

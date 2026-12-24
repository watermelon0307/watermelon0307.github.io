-- 聊天的工具：訊息串、引用帶原文、跳到任何一則、搜尋、收藏、書籤、提醒、定時傳送、合併轉發與逐條轉發。
-- 需要 20270104、20270109、20270311–20270313。可以重複執行。
--
-- 一定要成立的事：
-- · 看得到才能用：人在聊天室裡、訊息在自己清空記錄之後、沒有撤回、說話的人沒有被我封鎖。每一支都重新檢查。
-- · 定時傳送和轉發最後都走 warmth_link__send，權限在送出的那一刻算；排程兩次同時跑也只會有一則。
-- · 合併轉發的聊天記錄是一份不會變的副本，但撤回和看不到的訊息不會被收進去。
-- · 撤回：書籤與提醒跟著消失；別人收藏的副本把內容清掉，只留「已撤回」；兩分鐘內做成的聊天記錄把那一行拿掉。
begin;
set local lock_timeout = '5s';

/* ---------- 訊息串：回覆同一則的歸在一起 ---------- */
alter table public.warmth_link_messages add column if not exists thread bigint;   -- 這一串的第一則；自己不是回覆就是空的
create index if not exists warmth_link_messages_thread on public.warmth_link_messages (thread, id) where thread is not null;
create index if not exists warmth_link_messages_room_at on public.warmth_link_messages (room_id, created_at);
create index if not exists warmth_link_messages_card on public.warmth_link_messages ((meta -> 'card' ->> 'id')) where kind = 'card';

create or replace function public.warmth_link__threads() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
begin
  new.thread := null;
  if new.reply_to is not null then select coalesce(r.thread, r.id) into new.thread from public.warmth_link_messages r where r.id = new.reply_to and r.room_id = new.room_id; end if;
  return new;
end $$;
drop trigger if exists warmth_link_threads on public.warmth_link_messages;
create trigger warmth_link_threads before insert or update of reply_to on public.warmth_link_messages for each row execute function public.warmth_link__threads();

-- 以前的回覆補上：一層一層往下
do $$
declare n integer;
begin
  for i in 1 .. 400 loop
    update public.warmth_link_messages m set thread = coalesce(r.thread, r.id) from public.warmth_link_messages r
     where m.thread is null and m.reply_to is not null and r.id = m.reply_to and r.room_id = m.room_id and (r.reply_to is null or r.thread is not null);
    get diagnostics n = row_count; exit when n = 0;
  end loop;
end $$;

/* ---------- 小工具 ---------- */
-- 大家看到的名字：群暱稱，沒有就是名片上的暱稱。給別人看的東西只能用這個，不能用我自己的備註
create or replace function public.warmth_link__shown(p_room uuid, p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif((select nick from public.warmth_link_members where room_id = p_room and user_id = p), ''), public.warmth_link__name(p))
$$;
-- 我看到的名字：備註優先
create or replace function public.warmth_link__who(p_me uuid, p_room uuid, p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif((select remark from public.warmth_link_friends where user_id = p_me and friend_id = p), ''), public.warmth_link__shown(p_room, p))
$$;
-- 我看到的聊天室名字：私聊是對方，頻道前面加上群名
create or replace function public.warmth_link__place(p_me uuid, p_room uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when r.kind = 'direct' then public.warmth_link__who(p_me, r.id, case when r.a_id = p_me then r.b_id else r.a_id end)
      else case when g.id is null then '' else coalesce(nullif(g.name, ''), '群聊') || ' #' end || coalesce(nullif(r.name, ''), '群聊') end
    from public.warmth_link_rooms r left join public.warmth_link_rooms g on g.id = r.parent where r.id = p_room
$$;
-- 一則訊息縮成一句：引用、聊天記錄、清單都用這一句。不帶金額、不帶圖片內容
create or replace function public.warmth_link__gist(p_kind text, p_body text, p_meta jsonb, p_max integer default 80) returns text
language sql immutable set search_path = '' as $$
  select left(case
    when p_kind in ('text', 'bot') then public.warmth_link__line(p_body, p_max)
    when p_kind = 'voice' then '[語音] ' || public.warmth_link__line(p_body, p_max)
    when p_kind = 'image' then '[圖片]'
    when p_kind = 'sticker' then '[表情]'
    when p_kind = 'redpacket' then '[紅包]'
    when p_kind = 'transfer' then '[轉帳]'
    when p_kind = 'asset' then btrim(case when p_meta ->> 'mime' = 'image/gif' then '[GIF]' when p_meta ->> 'mime' like 'image/%' then '[圖片]' when p_meta ->> 'mime' like 'video/%' then '[影片]'
      when p_meta ->> 'mime' like 'audio/%' then '[音訊]' else '[檔案]' end || ' ' || coalesce(p_meta ->> 'name', ''))
    else coalesce(nullif(public.warmth_link__line(p_body, p_max), ''), '[訊息]') end, p_max)
$$;
-- 分類：搜尋和收藏的篩選。有網址的文字算連結
create or replace function public.warmth_link__sort(p_kind text, p_mime text, p_body text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_kind in ('text', 'bot') then case when p_body ~* 'https?://[^\s]' then 'link' else 'text' end
    when p_kind = 'image' or (p_kind = 'asset' and p_mime like 'image/%') then 'image'
    when p_kind = 'asset' and p_mime like 'video/%' then 'video'
    when p_kind = 'voice' or (p_kind = 'asset' and p_mime like 'audio/%') then 'voice'
    when p_kind = 'asset' then 'file'
    when p_kind in ('card', 'activity') then 'card'
    else 'other' end
$$;
-- 這個聊天室的內容能不能帶走。群組設定裡有「不可轉發」（no_forward）就不行；還沒有這個欄位就當成可以
create or replace function public.warmth_link__sealed(p_room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select to_jsonb(r) ->> 'no_forward' = 'true' from public.warmth_link_rooms r where r.id = p_room), false)
$$;

/* ---------- 訊息的樣子：多了回覆數和引用的原文 ---------- */
-- 看得到的回覆有幾則（畫面只寫到 99）
create or replace function public.warmth_link__replies(p_id bigint, p_me uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from (select from public.warmth_link_messages m where m.thread = p_id and m.recalled_at is null
    and not exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = m.sender_id) limit 100) x
$$;
-- 引用的那一句：撤回、清空、封鎖之後就沒有
create or replace function public.warmth_link__ref(p_id bigint, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'sender', m.sender_id, 'kind', m.kind, 'text', public.warmth_link__gist(m.kind, m.body, m.meta, 80),
      'name', case when m.kind = 'bot' then left(coalesce(m.meta ->> 'name', ''), 24) else public.warmth_link__shown(m.room_id, m.sender_id) end)
    from public.warmth_link_messages m join public.warmth_link_members a on a.room_id = m.room_id and a.user_id = p_me
   where m.id = p_id and m.recalled_at is null and m.id > a.cleared_before_id
     and not exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = m.sender_id)
$$;

create or replace function public.warmth_link__mj(m public.warmth_link_messages) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'room', m.room_id, 'sender', m.sender_id, 'kind', m.kind,
      'body', case when m.recalled_at is null then m.body else '' end,
      'meta', case when m.recalled_at is null then m.meta else '{}'::jsonb end,
      'reactions', case when m.recalled_at is null then public.warmth_link__reactions(m.id, w.me) else '[]'::jsonb end,
      'reply', m.reply_to, 'edited', m.edited_at, 'at', m.created_at, 'recalled', m.recalled_at is not null, 'cid', m.client_id)
    || case when m.recalled_at is not null or m.kind = 'system' then '{}'::jsonb
      when m.reply_to is not null then jsonb_build_object('thread', m.thread, 'ref', public.warmth_link__ref(m.reply_to, w.me))
      else coalesce((select jsonb_build_object('n', x.n) from (select public.warmth_link__replies(m.id, w.me) as n) x where x.n > 0), '{}'::jsonb) end
    from (select public.warmth_link_my_pid() as me offset 0) w
$$;

-- 表情回應：一人一個，再按一次收回。以前只有六個，現在多一整排可以挑（有哪些由下面的函式把關）
alter table public.warmth_friend_reactions drop constraint if exists warmth_friend_reactions_emoji_check;
alter table public.warmth_friend_reactions add constraint warmth_friend_reactions_emoji_check check (char_length(emoji) between 1 and 8);
create or replace function public.warmth_link_react(p_id bigint, p_emoji text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages; r public.warmth_link_rooms;
begin
  m := public.warmth_link__visible(p_id, me);
  select * into r from public.warmth_link_rooms where id = m.room_id for update;
  m := public.warmth_link__visible(p_id, me);
  if m.kind in ('system', 'activity') or public.warmth_link__is_blocked(me, m.sender_id)
    or (r.kind = 'direct' and not exists (select from public.warmth_link_friends where user_id = case when r.a_id = me then r.b_id else r.a_id end and friend_id = me and messages_on)) then
    raise exception 'LINK_FORBIDDEN: 無法回應這則訊息';
  end if;
  perform public.warmth_link__hit(me, 'react', 40, interval '1 minute', '操作太頻繁');
  if p_emoji is null then delete from public.warmth_friend_reactions where pid = me and mid = p_id;
  elsif p_emoji = any (array['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '🔥', '👏', '🥰', '😍', '🤣', '😊', '😎', '🤔', '🥺', '😭', '😡', '👀', '💪', '👌', '🙌', '👋', '🤝', '✨', '💯', '💔', '🌙', '☕', '🍀', '🎂', '🌸', '⭐', '✅', '❌', '❓']) then
    insert into public.warmth_friend_reactions values (p_id, me, p_emoji) on conflict (mid, pid) do update set emoji = excluded.emoji;
  else raise exception 'LINK_BAD: 無效表情'; end if;
  update public.warmth_link_rooms set rev = rev + 1 where id = m.room_id;
  return public.warmth_link__reactions(p_id, me);
end $$;

-- 已經在畫面上的訊息有沒有變：回應、編輯、回覆數、引用的原文還在不在
create or replace function public.warmth_link_changes(p_room uuid, p_ids bigint[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); a public.warmth_link_members := public.warmth_link__member(p_room, me);
begin
  return (select coalesce(jsonb_object_agg(m.id, jsonb_build_object('reactions', public.warmth_link__reactions(m.id, me))
        || case when m.edited_at is null then '{}'::jsonb else jsonb_build_object('edited', m.edited_at, 'body', m.body) end
        || case when m.kind = 'system' then '{}'::jsonb when m.reply_to is null then jsonb_build_object('n', public.warmth_link__replies(m.id, me)) else jsonb_build_object('ref', public.warmth_link__ref(m.reply_to, me)) end), '{}')
    from public.warmth_link_messages m where m.room_id = p_room and m.id = any (p_ids[1:100]) and m.id > a.cleared_before_id
      and m.recalled_at is null and not exists (select from public.warmth_link_blocks where user_id = me and blocked_id = m.sender_id));
end $$;

-- 跳到一則訊息：前後各拿一半。p_at＝跳到那個時間（月曆）。gone＝那一則已經看不到，還是給它附近的
create or replace function public.warmth_link_around(p_room uuid, p_id bigint default null, p_at timestamptz default null, p_limit integer default 40) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members := public.warmth_link__member(p_room, me);
  half integer := least(greatest(coalesce(p_limit, 40), 10), 80) / 2; t bigint := p_id; up jsonb; down jsonb; nu integer; nd integer;
begin
  perform public.warmth_link__hit(me, 'around', 90, interval '1 minute', '翻得太快了，休息一下');
  if t is null and p_at is not null then
    select m.id into t from public.warmth_link_messages m where m.room_id = p_room and m.created_at >= p_at and m.id > mem.cleared_before_id and m.recalled_at is null
      and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id) order by m.created_at, m.id limit 1;
  end if;
  if t is null then select last_id into t from public.warmth_link_rooms where id = p_room; end if;
  t := greatest(t, mem.cleared_before_id + 1);
  select coalesce(jsonb_agg(public.warmth_link__mj(x) order by x.id), '[]'::jsonb), count(*) into up, nu from (
    select m.* from public.warmth_link_messages m where m.room_id = p_room and m.id > mem.cleared_before_id and m.id <= t
       and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id and m.kind <> 'system')
     order by m.id desc limit half + 1) x;
  if nu > half then up := up - 0; end if;
  select coalesce(jsonb_agg(public.warmth_link__mj(x) order by x.id), '[]'::jsonb), count(*) into down, nd from (
    select m.* from public.warmth_link_messages m where m.room_id = p_room and m.id > t
       and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id and m.kind <> 'system')
     order by m.id limit half + 1) x;
  if nd > half then down := down - half; end if;
  return jsonb_build_object('messages', up || down, 'target', t, 'more', nu > half, 'newer', nd > half,
    'gone', not exists (select from public.warmth_link_messages m where m.id = t and m.room_id = p_room and m.recalled_at is null
      and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id)));
end $$;

-- 一整串：第一則和所有回覆。p_id 給第一則或任何一則回覆都可以；第一則看不到了，回覆還是看得到
create or replace function public.warmth_link_thread(p_room uuid, p_id bigint, p_before bigint default null, p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members := public.warmth_link__member(p_room, me);
  lim integer := least(greatest(coalesce(p_limit, 50), 1), 100); m public.warmth_link_messages; head bigint; root_ jsonb; list jsonb; n integer;
begin
  select * into m from public.warmth_link_messages where id = p_id and room_id = p_room;
  head := coalesce(m.thread, m.id);
  select public.warmth_link__mj(x) into root_ from public.warmth_link_messages x where x.id = head and x.id > mem.cleared_before_id and x.recalled_at is null and x.kind <> 'system'
    and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = x.sender_id);
  select coalesce(jsonb_agg(public.warmth_link__mj(x) order by x.id), '[]'::jsonb), count(*) into list, n from (
    select r.* from public.warmth_link_messages r where r.thread = head and r.room_id = p_room and r.id > mem.cleared_before_id and (p_before is null or r.id < p_before) and r.recalled_at is null
       and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = r.sender_id)
     order by r.id desc limit lim + 1) x;
  if root_ is null and n = 0 then raise exception 'LINK_NOT_FOUND: 這串訊息已經看不到了'; end if;
  if n > lim then list := list - 0; end if;
  return jsonb_build_object('id', head, 'root', root_, 'replies', list, 'more', n > lim, 'n', public.warmth_link__replies(head, me));
end $$;

/* ---------- 搜尋 ---------- */
-- 從新到舊一段一段看，看到夠了、時間到了就停，回 next 讓人繼續找更早的。
-- 圖片的內容（meta.img）一次都不碰，所以大聊天室也不會慢。
create or replace function public.warmth_link__seek(p_me uuid, p_room uuid, p_words text[], p_o jsonb, p_before bigint, p_max integer, p_ms integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  till timestamptz := clock_timestamp() + make_interval(secs => p_ms / 1000.0); lo bigint; hi bigint := coalesce(p_before, 9223372036854775807); last_ bigint;
  r record; what text := nullif(p_o ->> 'type', 'all'); from_ uuid; off_ uuid[]; hay text; s text; p integer; w text; v text;
  hits jsonb := '[]'; n integer := 0; seen integer := 0; batch integer; stop boolean := false;
begin
  select cleared_before_id into lo from public.warmth_link_members where room_id = p_room and user_id = p_me;
  if lo is null then return jsonb_build_object('hits', hits, 'next', null); end if;
  if p_o ->> 'from' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then from_ := (p_o ->> 'from')::uuid; end if;
  off_ := array(select blocked_id from public.warmth_link_blocks where user_id = p_me);
  if p_o ->> 'since' is not null then
    select coalesce(min(x.id) - 1, 9223372036854775807) into last_ from (select id from public.warmth_link_messages where room_id = p_room and created_at >= (p_o ->> 'since')::timestamptz order by created_at, id limit 1) x;
    lo := greatest(lo, last_);
  end if;
  if p_o ->> 'until' is not null then
    select min(x.id) into last_ from (select id from public.warmth_link_messages where room_id = p_room and created_at >= (p_o ->> 'until')::timestamptz order by created_at, id limit 1) x;
    if last_ is not null then hi := least(hi, last_); end if;
  end if;
  while not stop loop
    batch := 0;
    for r in
      select m.id, m.kind, m.sender_id, m.created_at, m.body, case when m.kind in ('asset', 'card', 'bot') then m.meta end as meta
        from public.warmth_link_messages m where m.room_id = p_room and m.id > lo and m.id < hi and m.recalled_at is null and m.kind <> 'system' order by m.id desc limit 300
    loop
      batch := batch + 1; seen := seen + 1; hi := r.id;
      if from_ is not null and r.sender_id is distinct from from_ then continue; end if;
      if r.sender_id = any (off_) then continue; end if;
      s := public.warmth_link__sort(r.kind, r.meta ->> 'mime', r.body);
      if what is not null and s <> what and not (what = 'text' and s = 'link') then continue; end if;
      hay := concat_ws(' ', nullif(r.body, ''), r.meta ->> 'name', r.meta -> 'card' ->> 'title', r.meta -> 'card' ->> 'name'); v := lower(hay); p := 0;
      foreach w in array p_words loop
        p := strpos(v, w); exit when p = 0;
      end loop;
      if cardinality(p_words) > 0 then if p = 0 then continue; end if; p := strpos(v, p_words[1]); end if;
      hits := hits || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id', r.id, 'at', r.created_at, 'kind', r.kind, 'sort', s, 'sender', r.sender_id,
        'by', case when r.kind = 'bot' then coalesce(r.meta ->> 'name', '') else public.warmth_link__who(p_me, p_room, r.sender_id) end,
        'text', case when r.kind in ('text', 'bot', 'voice', 'card', 'activity') then case when p > 25 then '…' else '' end || public.warmth_link__line(substr(hay, greatest(1, p - 24), 160), 160) || case when char_length(hay) >= greatest(1, p - 24) + 160 then '…' else '' end else public.warmth_link__gist(r.kind, r.body, null, 20) end,
        'mime', r.meta ->> 'mime', 'name', case when r.kind = 'asset' then r.meta ->> 'name' end, 'size', r.meta -> 'size', 't', r.meta -> 'card' ->> 't')));
      n := n + 1; if n >= p_max then stop := true; exit; end if;
    end loop;
    if batch < 300 and not stop then return jsonb_build_object('hits', hits, 'next', null); end if;
    if seen >= 30000 or clock_timestamp() > till then stop := true; end if;
  end loop;
  return jsonb_build_object('hits', hits, 'next', case when exists (select from public.warmth_link_messages where room_id = p_room and id > lo and id < hi and recalled_at is null and kind <> 'system') then hi end);
end $$;

-- p_room 是空的就找全部聊天室：照最近說話的順序一個一個找，每個先給三則。
-- p_opts：{ type: all text link image video voice file card, from: 誰說的, since, until, after: 全部聊天室要繼續往下找的時間 }
create or replace function public.warmth_link_seek(p_room uuid default null, p_query text default '', p_opts jsonb default '{}'::jsonb, p_before bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o jsonb := coalesce(p_opts, '{}'::jsonb); words text[]; till timestamptz; r record; one jsonb; out jsonb := '[]'; cur timestamptz; n integer := 0;
begin
  if char_length(coalesce(p_query, '')) > 80 or jsonb_typeof(o) <> 'object' or coalesce(o ->> 'type', 'all') not in ('all', 'text', 'link', 'image', 'video', 'voice', 'file', 'card') then raise exception 'LINK_BAD: 請檢查搜尋條件'; end if;
  begin perform (o ->> 'since')::timestamptz, (o ->> 'until')::timestamptz; cur := (o ->> 'after')::timestamptz;
  exception when others then raise exception 'LINK_BAD: 日期的格式不對'; end;
  words := array(select x.w from (select w, min(i) i from regexp_split_to_table(lower(btrim(coalesce(p_query, ''))), '\s+') with ordinality t(w, i) where w <> '' group by w) x order by x.i limit 6);
  perform public.warmth_link__hit(me, 'seek', 90, interval '1 minute', '搜尋得太快了，等一下再試');
  if p_room is not null then
    perform public.warmth_link__member(p_room, me);
    return public.warmth_link__seek(me, p_room, words, o, p_before, 40, 700);
  end if;
  if cardinality(words) = 0 and coalesce(o ->> 'type', 'all') = 'all' then raise exception 'LINK_BAD: 輸入要找的字'; end if;
  till := clock_timestamp() + interval '1 second';
  for r in select g.id, g.kind, g.last_at
      from public.warmth_link_members a join public.warmth_link_rooms g on g.id = a.room_id where a.user_id = me and (cur is null or g.last_at < cur) order by g.last_at desc limit 200
  loop
    one := public.warmth_link__seek(me, r.id, words, o, null, 3, 250); cur := r.last_at;
    if jsonb_array_length(one -> 'hits') > 0 then out := out || jsonb_build_array(jsonb_build_object('room', r.id, 'kind', r.kind, 'name', public.warmth_link__place(me, r.id), 'hits', one -> 'hits', 'more', one -> 'next' <> 'null'::jsonb)); n := n + 1; end if;
    exit when n >= 15 or clock_timestamp() > till;
  end loop;
  return jsonb_build_object('rooms', out, 'after', case when exists (select from public.warmth_link_members a join public.warmth_link_rooms g on g.id = a.room_id where a.user_id = me and g.last_at < cur) then cur end);
end $$;

-- 哪幾天有訊息。客戶端給每一天的開始時間（多給一個當結尾），伺服器就不用知道時區
create or replace function public.warmth_link_talk_days(p_room uuid, p_marks timestamptz[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members := public.warmth_link__member(p_room, me);
begin
  if coalesce(cardinality(p_marks), 0) not between 2 and 43 then raise exception 'LINK_BAD: 日期的格式不對'; end if;
  perform public.warmth_link__hit(me, 'around', 90, interval '1 minute', '翻得太快了，休息一下');
  return jsonb_build_object(
    'days', (select coalesce(jsonb_agg(i - 1 order by i), '[]'::jsonb) from generate_series(1, cardinality(p_marks) - 1) i where exists (
      select from public.warmth_link_messages m where m.room_id = p_room and m.created_at >= p_marks[i] and m.created_at < p_marks[i + 1] and m.id > mem.cleared_before_id and m.recalled_at is null and m.kind <> 'system'
        and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id))),
    'first', (select m.created_at from public.warmth_link_messages m where m.room_id = p_room and m.id > mem.cleared_before_id order by m.id limit 1));
end $$;

/* ---------- 副本：收藏和聊天記錄裡的圖片、檔案。一樣的內容只存一份 ---------- */
create table if not exists public.warmth_link_copies (
  sum text primary key check (sum ~ '^[0-9a-f]{64}$'),
  mime text not null,
  content bytea not null check (octet_length(content) between 1 and 5242880),
  at timestamptz not null default now()
);
alter table public.warmth_link_copies alter column content set storage external;   -- 圖片本來就壓過了
create index if not exists warmth_link_copies_at on public.warmth_link_copies (at);

-- 把一則訊息裡的圖片或檔案存成副本，回 {copy, size}；沒有東西可以存、太大就是 null
create or replace function public.warmth_link__copy(m public.warmth_link_messages, p_max integer) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare raw bytea; kind_ text; src text; s text;
begin
  if m.kind in ('image', 'sticker') then
    src := m.meta ->> 'img'; if src is null then return null; end if;
    kind_ := split_part(split_part(src, ';', 1), ':', 2); raw := decode(split_part(src, ',', 2), 'base64');
  elsif m.kind = 'asset' and coalesce((m.meta ->> 'size')::integer, 0) <= p_max then
    kind_ := m.meta ->> 'mime'; select content into raw from public.warmth_friend_assets where id = m.id;
  end if;
  if raw is null or octet_length(raw) not between 1 and p_max then return null; end if;
  s := encode(sha256(raw), 'hex');
  insert into public.warmth_link_copies(sum, mime, content) values (s, kind_, raw) on conflict (sum) do update set at = now();
  return jsonb_build_object('copy', s, 'size', octet_length(raw));
end $$;
create or replace function public.warmth_link__copy_url(p_sum text) returns text
language sql stable security definer set search_path = '' as $$
  select 'data:' || mime || ';base64,' || translate(encode(content, 'base64'), E'\n', '') from public.warmth_link_copies where sum = p_sum
$$;

/* ---------- 收藏 ---------- */
-- 收藏是我自己的一份副本：離開聊天室、清空記錄、解除好友都還在。例外：
--   對方撤回了，內容一起清掉，只留「已撤回」那一列（自己撤回自己的不清）；封鎖一個人的期間，他說過的話不會出現在收藏裡。
create table if not exists public.warmth_link_favs (
  id uuid primary key default gen_random_uuid(),
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  mid bigint not null, room uuid not null, place text not null default '',   -- 從哪裡來的：聊天室可能已經不在了，記下當時的名字
  author uuid references public.warmth_link_profiles(id) on delete set null, by_name text not null default '',
  kind text not null, sort text not null, body text not null default '', meta jsonb not null default '{}',
  copy text references public.warmth_link_copies(sum), size integer not null default 0,
  tags text[] not null default '{}' check (cardinality(tags) <= 8), note text not null default '' check (char_length(note) <= 200),
  said_at timestamptz not null, at timestamptz not null default clock_timestamp(), gone_at timestamptz, wiped boolean not null default false,
  unique (pid, mid)
);
create index if not exists warmth_link_favs_list on public.warmth_link_favs (pid, at desc);
create index if not exists warmth_link_favs_mid on public.warmth_link_favs (mid);
create index if not exists warmth_link_favs_copy on public.warmth_link_favs (copy) where copy is not null;

create or replace function public.warmth_link__fav(p_me uuid, m public.warmth_link_messages) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare f public.warmth_link_favs; c jsonb; n integer; mb bigint; v uuid;
begin
  if m.kind = 'system' then raise exception 'LINK_BAD: 這種訊息不能收藏'; end if;
  if public.warmth_link__sealed(m.room_id) then raise exception 'LINK_FORBIDDEN: 這個群組的內容不能收藏或轉發'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_me::text || ':fav', 1));
  select * into f from public.warmth_link_favs where pid = p_me and mid = m.id;
  if f.id is not null then
    if f.gone_at is not null then update public.warmth_link_favs set gone_at = null, at = clock_timestamp() where id = f.id; end if;
    return f.id;
  end if;
  select count(*), coalesce(sum(size), 0) into n, mb from public.warmth_link_favs where pid = p_me and gone_at is null;
  c := public.warmth_link__copy(m, 5242880);
  if n >= 2000 or mb + coalesce((c ->> 'size')::integer, 0) > 52428800 then raise exception 'LINK_LIMIT: 收藏滿了（2000 則或 50 MB），先刪掉一些'; end if;
  insert into public.warmth_link_favs(pid, mid, room, place, author, by_name, kind, sort, body, meta, copy, size, said_at)
  values (p_me, m.id, m.room_id, public.warmth_link__place(p_me, m.room_id), m.sender_id,
    case when m.kind = 'bot' then left(coalesce(m.meta ->> 'name', ''), 40) else public.warmth_link__shown(m.room_id, m.sender_id) end, m.kind, public.warmth_link__sort(m.kind, m.meta ->> 'mime', m.body),
    case when m.kind in ('text', 'voice', 'bot', 'card') then m.body else public.warmth_link__gist(m.kind, m.body, m.meta, 120) end,
    case when m.kind in ('redpacket', 'transfer', 'activity') then '{}'::jsonb else m.meta - array['img', 'data', 'silent', 'mentions', 'reply', 'key', 'epoch'] end,
    c ->> 'copy', coalesce((c ->> 'size')::integer, 0), m.created_at)
  returning id into v;
  return v;
end $$;

-- 以前的收藏只是一個記號：搬過來變成副本。搬完那張表就是空的，之後不再用
do $$
declare k record; m public.warmth_link_messages;
begin
  for k in delete from public.warmth_friend_marks returning pid, mid loop
    begin
      m := public.warmth_link__visible(k.mid, k.pid); perform public.warmth_link__fav(k.pid, m);
    exception when raise_exception then null;   -- 已經看不到的就不留
    end;
  end loop;
end $$;

-- 一次收藏幾則（多選）。看不到的跳過，回真的收進去的
create or replace function public.warmth_link_fav_save(p_mids bigint[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i bigint; m public.warmth_link_messages; ids uuid[] := '{}'; mids bigint[] := '{}';
begin
  if coalesce(cardinality(p_mids), 0) not between 1 and 100 then raise exception 'LINK_BAD: 一次最多收藏 100 則'; end if;
  perform public.warmth_link__hit(me, 'fav', 60, interval '1 minute', '操作太頻繁，休息一下');
  foreach i in array array(select distinct x from unnest(p_mids) x order by x) loop
    perform from public.warmth_link_messages where id = i for share;   -- 對方剛好同時撤回：排隊，不然會留下一份沒被收走的
    begin m := public.warmth_link__visible(i, me); exception when raise_exception then continue; end;
    if m.kind <> 'system' then ids := ids || public.warmth_link__fav(me, m); mids := mids || i; end if;
  end loop;
  if cardinality(ids) = 0 then raise exception 'LINK_NOT_FOUND: 這則訊息已經看不到了'; end if;
  return jsonb_build_object('ids', to_jsonb(ids), 'mids', to_jsonb(mids));
end $$;

-- p_opts：{ type, query, tag, room }。live＝原本那一則還看得到，可以跳過去
create or replace function public.warmth_link_favs(p_opts jsonb default '{}'::jsonb, p_before timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o jsonb := coalesce(p_opts, '{}'::jsonb); what text := nullif(o ->> 'type', 'all'); words text[]; list jsonb; n integer; r uuid;
begin
  if jsonb_typeof(o) <> 'object' or char_length(coalesce(o ->> 'query', '')) > 80 then raise exception 'LINK_BAD: 請檢查搜尋條件'; end if;
  if o ->> 'room' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then r := (o ->> 'room')::uuid; end if;
  perform public.warmth_link__hit(me, 'favs', 120, interval '1 minute', '操作太頻繁，休息一下');
  words := array(select w from regexp_split_to_table(lower(btrim(coalesce(o ->> 'query', ''))), '\s+') w where w <> '' limit 6);
  select coalesce(jsonb_agg(x.j order by x.at desc), '[]'::jsonb), count(*) into list, n from (
    select f.at, jsonb_strip_nulls(jsonb_build_object('id', f.id, 'mid', f.mid, 'room', f.room, 'place', f.place, 'author', f.author, 'kind', f.kind, 'sort', f.sort, 'body', f.body,
        'by', coalesce(nullif((select remark from public.warmth_link_friends where user_id = me and friend_id = f.author), ''), f.by_name),
        'meta', f.meta, 'has', f.copy is not null, 'size', nullif(f.size, 0), 'tags', f.tags, 'note', nullif(f.note, ''), 'said', f.said_at, 'at', f.at, 'wiped', f.wiped,
        'live', exists (select from public.warmth_link_messages m join public.warmth_link_members a on a.room_id = m.room_id and a.user_id = me where m.id = f.mid and m.recalled_at is null and m.id > a.cleared_before_id))) as j
      from public.warmth_link_favs f
     where f.pid = me and f.gone_at is null and (p_before is null or f.at < p_before) and (r is null or f.room = r)
       and (what is null or f.sort = what or (what = 'text' and f.sort = 'link')) and (coalesce(o ->> 'tag', '') = '' or o ->> 'tag' = any (f.tags))
       and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = f.author)
       and not exists (select from unnest(words) w where strpos(lower(concat_ws(' ', f.body, f.note, f.by_name, f.place, f.meta ->> 'name', f.meta -> 'card' ->> 'title', array_to_string(f.tags, ' '))), w) = 0)
     order by f.at desc limit 41) x;
  if n > 40 then list := list - 40; end if;
  return jsonb_build_object('favs', list, 'more', n > 40) || case when p_before is not null then '{}'::jsonb else jsonb_build_object(
    'n', (select count(*) from public.warmth_link_favs where pid = me and gone_at is null), 'size', (select coalesce(sum(size), 0) from public.warmth_link_favs where pid = me and gone_at is null),
    'tags', (select coalesce(jsonb_agg(t.tag order by t.k desc, t.tag), '[]'::jsonb) from (select u.tag, count(*) k from public.warmth_link_favs f, unnest(f.tags) as u(tag) where f.pid = me and f.gone_at is null group by u.tag limit 60) t)) end;
end $$;

create or replace function public.warmth_link_fav_set(p_id uuid, p_tags text[] default null, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); f public.warmth_link_favs; t text[];
begin
  perform public.warmth_link__hit(me, 'fav', 60, interval '1 minute', '操作太頻繁，休息一下');
  if p_tags is not null then t := array(select x.v from (select public.warmth_link__line(u.v, 12) v, min(u.i) i from unnest(p_tags) with ordinality u(v, i) group by 1) x where x.v <> '' order by x.i limit 8); end if;
  update public.warmth_link_favs set tags = coalesce(t, tags), note = coalesce(left(btrim(p_note), 200), note) where id = p_id and pid = me and gone_at is null returning * into f;
  if f.id is null then raise exception 'LINK_NOT_FOUND: 找不到這則收藏'; end if;
  return jsonb_build_object('tags', to_jsonb(f.tags), 'note', f.note);
end $$;

-- 刪掉；p_back＝按錯了接回來（七天內）
create or replace function public.warmth_link_fav_drop(p_ids uuid[], p_back boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  update public.warmth_link_favs set gone_at = case when coalesce(p_back, false) then null else now() end where id = any (p_ids[1:200]) and pid = me and (gone_at is null) <> coalesce(p_back, false);
  get diagnostics n = row_count;
  return jsonb_build_object('n', n);
end $$;

create or replace function public.warmth_link_fav_file(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); f public.warmth_link_favs;
begin
  perform public.warmth_link__hit(me, 'copy', 240, interval '1 minute', '下載太頻繁');
  select * into f from public.warmth_link_favs where id = p_id and pid = me and gone_at is null and copy is not null;
  if f.id is null or exists (select from public.warmth_link_blocks where user_id = me and blocked_id = f.author) then raise exception 'LINK_NOT_FOUND: 找不到這個檔案'; end if;
  return jsonb_build_object('name', coalesce(f.meta ->> 'name', ''), 'size', f.size, 'data', public.warmth_link__copy_url(f.copy));
end $$;

-- 把收藏傳到聊天室：用留下來的那一份，原本那一則不在了也可以。語音和角色說的話用文字傳，不冒充是我錄的、我說的
create or replace function public.warmth_link_fav_send(p_id uuid, p_room uuid, p_client_id text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); f public.warmth_link_favs; o jsonb := '{}'; k text; b text;
begin
  select * into f from public.warmth_link_favs where id = p_id and pid = me and gone_at is null and not wiped;
  if f.id is null or exists (select from public.warmth_link_blocks where user_id = me and blocked_id = f.author) then raise exception 'LINK_NOT_FOUND: 找不到這則收藏'; end if;
  k := f.kind; b := f.body;
  if k = 'text' then o := f.meta;
  elsif k = 'voice' then k := 'text';
  elsif k = 'bot' then k := 'text'; b := left(f.by_name || '：' || f.body, 2000);
  elsif k = 'card' then o := jsonb_build_object('card', jsonb_build_object('t', f.meta -> 'card' ->> 't', 'id', f.meta -> 'card' -> 'id'));
  elsif k = 'image' then o := f.meta || jsonb_build_object('img', public.warmth_link__copy_url(f.copy));
  elsif k = 'sticker' then o := f.meta || case when f.copy is null then '{}'::jsonb else jsonb_build_object('img', public.warmth_link__copy_url(f.copy)) end;
  elsif k = 'asset' and f.copy is not null then o := f.meta || jsonb_build_object('data', split_part(public.warmth_link__copy_url(f.copy), ',', 2));
  else raise exception 'LINK_BAD: 這種訊息不能轉發'; end if;
  return public.warmth_link__mj(public.warmth_link__send(me, p_room, k, b, o, p_client_id));
end $$;

-- 舊的入口：單則收藏、取消收藏、這個聊天室的收藏。釘選照身分組的權限
create or replace function public.warmth_link_manage(p_id bigint, p_action text, p_body text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages := public.warmth_link__visible(p_id, me); r public.warmth_link_rooms;
begin
  if p_action = 'get' then return public.warmth_link__mj(m); end if;
  perform public.warmth_link__hit(me, 'manage', 40, interval '1 minute', '操作太頻繁');
  if p_action = 'save' then perform public.warmth_link__fav(me, m); return public.warmth_link__mj(m); end if;
  if p_action = 'unsave' then update public.warmth_link_favs set gone_at = now() where pid = me and mid = m.id and gone_at is null; return public.warmth_link__mj(m); end if;
  select * into r from public.warmth_link_rooms where id = m.room_id for update;
  if p_action = 'pin' and ((r.kind = 'group' and public.warmth_link__may(r.id, me, 'pin')) or (r.kind = 'direct' and public.warmth_link__is_friend(r.a_id, r.b_id))) then
    update public.warmth_link_rooms set pin = case when pin = m.id then null else m.id end, rev = rev + 1 where id = m.room_id;
  elsif p_action = 'edit' and m.kind = 'text' and m.sender_id = me and length(btrim(p_body)) between 1 and 2000
    and ((r.kind = 'group' and public.warmth_link__may(r.id, me, 'talk')) or exists (select from public.warmth_link_friends where user_id = case when r.a_id = me then r.b_id else r.a_id end and friend_id = me and messages_on)) then
    perform public.warmth_link__safe(p_body);
    update public.warmth_link_messages set body = btrim(p_body), edited_at = now() where id = m.id and recalled_at is null returning * into m;
    if not found then raise exception 'LINK_GONE: 訊息已撤回'; end if;
    update public.warmth_link_rooms set last_text = case when last_id = m.id then left(m.body, 80) else last_text end, rev = rev + 1 where id = m.room_id;
  else raise exception 'LINK_FORBIDDEN: 無法操作這則訊息'; end if;
  return public.warmth_link__mj(m);
end $$;
create or replace function public.warmth_link_saved(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();   -- 先確認登入：寫在查詢裡面的話，聊天室是空的時候不會執行到
begin
  return (select coalesce(jsonb_agg(public.warmth_link__mj(x.m) order by (x.m).id desc), '[]') from (
    select m from public.warmth_link_favs s join public.warmth_link_messages m on m.id = s.mid join public.warmth_link_members a on a.room_id = m.room_id and a.user_id = s.pid
     where s.pid = me and s.gone_at is null and m.room_id = p_room and m.id > a.cleared_before_id and m.recalled_at is null
       and not exists (select from public.warmth_link_blocks where user_id = s.pid and blocked_id = m.sender_id)
     order by m.id desc limit 50) x);
end $$;

/* ---------- 書籤：只有我看得到的目錄 ---------- */
create table if not exists public.warmth_link_bookmarks (
  pid uuid not null, mid bigint not null references public.warmth_link_messages(id) on delete cascade, room uuid not null,
  label text not null default '' check (char_length(label) <= 40), mark smallint not null default 0 check (mark between 0 and 5), at timestamptz not null default now(),
  primary key (pid, mid), foreign key (room, pid) references public.warmth_link_members(room_id, user_id) on delete cascade
);
create index if not exists warmth_link_bookmarks_mid on public.warmth_link_bookmarks (mid);
create index if not exists warmth_link_bookmarks_room on public.warmth_link_bookmarks (room, pid, mid);

create or replace function public.warmth_link_bookmark(p_id bigint, p_label text default '', p_mark integer default 0, p_on boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages; b public.warmth_link_bookmarks;
begin
  perform public.warmth_link__hit(me, 'mark', 60, interval '1 minute', '操作太頻繁，休息一下');
  if not coalesce(p_on, true) then delete from public.warmth_link_bookmarks where pid = me and mid = p_id; return jsonb_build_object('on', false); end if;
  m := public.warmth_link__visible(p_id, me);
  if m.kind = 'system' then raise exception 'LINK_BAD: 這種訊息不能夾書籤'; end if;
  if coalesce(p_mark, 0) not between 0 and 5 then raise exception 'LINK_BAD: 沒有這種書籤'; end if;
  if (select count(*) from public.warmth_link_bookmarks where pid = me and room = m.room_id and mid <> m.id) >= 500 then raise exception 'LINK_LIMIT: 這個聊天室的書籤滿了（500 個）'; end if;
  insert into public.warmth_link_bookmarks(pid, mid, room, label, mark) values (me, m.id, m.room_id, public.warmth_link__line(p_label, 40), coalesce(p_mark, 0))
    on conflict (pid, mid) do update set label = excluded.label, mark = excluded.mark returning * into b;
  return jsonb_build_object('on', true, 'label', b.label, 'mark', b.mark);
end $$;

create or replace function public.warmth_link_bookmarks(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members := public.warmth_link__member(p_room, me);
begin
  return jsonb_build_object('marks', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'label', b.label, 'mark', b.mark, 'at', b.at, 'said', m.created_at, 'sender', m.sender_id, 'kind', m.kind,
      'by', case when m.kind = 'bot' then left(coalesce(m.meta ->> 'name', ''), 24) else public.warmth_link__who(me, p_room, m.sender_id) end, 'text', public.warmth_link__gist(m.kind, m.body, m.meta, 120)) order by m.id), '[]'::jsonb)
    from public.warmth_link_bookmarks b join public.warmth_link_messages m on m.id = b.mid
   where b.pid = me and b.room = p_room and m.recalled_at is null and m.id > mem.cleared_before_id and not exists (select from public.warmth_link_blocks k where k.user_id = me and k.blocked_id = m.sender_id)));
end $$;

/* ---------- 合併轉發：一份不會再變的聊天記錄 ---------- */
-- 名字、時間、文字、縮圖都是做的那一刻抄下來的，收到的人不用在原本的聊天室裡。people 只放大家看到的名字，不放編號。
-- items 的順序和 mids 一樣；kids＝裡面夾著的別份聊天記錄，最多包三層，再深的只留標題、打不開。
create table if not exists public.warmth_link_bundles (
  id uuid primary key,
  owner uuid references public.warmth_link_profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 60), n integer not null check (n between 1 and 100), depth integer not null default 1 check (depth between 1 and 3),
  people text[] not null, items jsonb not null check (octet_length(items::text) <= 1500000), mids bigint[] not null, kids uuid[] not null default '{}',
  at timestamptz not null default now()
);
create index if not exists warmth_link_bundles_at on public.warmth_link_bundles (at);
create table if not exists public.warmth_link_bundle_files (
  bundle uuid not null references public.warmth_link_bundles(id) on delete cascade, n integer not null,
  copy text not null references public.warmth_link_copies(sum), primary key (bundle, n)
);
create index if not exists warmth_link_bundle_files_copy on public.warmth_link_bundle_files (copy);

-- 中文和英數字接在一起時中間空一格，中文和中文不用
create or replace function public.warmth_link__near(p_a text, p_b text) returns text
language sql immutable set search_path = '' as $$
  select p_a || case when (p_a ~ '[A-Za-z0-9]$') <> (p_b ~ '^[A-Za-z0-9]') then ' ' else '' end || p_b
$$;
-- 卡片上看到的：標題、幾則、前三句
create or replace function public.warmth_link__bundle_card(b public.warmth_link_bundles) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('t', 'bundle', 'id', b.id, 'title', b.title, 'sub', b.n || ' 則訊息', 'n', b.n, 'lines', (
    select jsonb_agg(left(b.people[(i.v ->> 'by')::integer + 1] || '：' || public.warmth_link__line(coalesce(i.v ->> 'text', ''), 60), 60) order by i.k)
      from jsonb_array_elements(b.items) with ordinality i(v, k) where i.k <= 3))
$$;

-- 看得到的人：做的人、聊天室裡看得到那張卡片的人、收藏了那張卡片的人。p_via＝從外層一路點進來的那幾份
create or replace function public.warmth_link__bundle_open(p_me uuid, p_id uuid, p_via uuid[] default '{}') returns public.warmth_link_bundles
language plpgsql stable security definer set search_path = '' as $$
declare road uuid[] := coalesce(p_via, '{}') || p_id; b public.warmth_link_bundles;
begin
  if p_id is null or cardinality(road) > 3 then raise exception 'LINK_NOT_FOUND: 這份聊天記錄打不開了'; end if;
  for i in 2 .. cardinality(road) loop
    if not exists (select from public.warmth_link_bundles x where x.id = road[i - 1] and road[i] = any (x.kids)) then raise exception 'LINK_NOT_FOUND: 這份聊天記錄打不開了'; end if;
  end loop;
  if not exists (select from public.warmth_link_bundles x where x.id = road[1] and x.owner = p_me)
    and not exists (select from public.warmth_link_messages m join public.warmth_link_members a on a.room_id = m.room_id and a.user_id = p_me
      where m.kind = 'card' and m.meta -> 'card' ->> 'id' = road[1]::text and m.meta -> 'card' ->> 't' = 'bundle' and m.recalled_at is null and m.id > a.cleared_before_id
        and not exists (select from public.warmth_link_blocks k where k.user_id = p_me and k.blocked_id = m.sender_id))
    and not exists (select from public.warmth_link_favs f where f.pid = p_me and f.kind = 'card' and f.gone_at is null and not f.wiped and f.meta -> 'card' ->> 'id' = road[1]::text and f.meta -> 'card' ->> 't' = 'bundle') then
    raise exception 'LINK_NOT_FOUND: 這份聊天記錄打不開了';
  end if;
  select * into b from public.warmth_link_bundles where id = p_id;
  if b.id is null then raise exception 'LINK_NOT_FOUND: 這份聊天記錄打不開了'; end if;
  return b;
end $$;

-- p_id 由客戶端先想好：重送會拿到同一份
create or replace function public.warmth_link_bundle_new(p_id uuid, p_room uuid, p_ids bigint[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me(); mem public.warmth_link_members := public.warmth_link__member(p_room, me); b public.warmth_link_bundles; m public.warmth_link_messages;
  people text[] := '{}'; keys text[] := '{}'; items jsonb := '[]'; mids bigint[] := '{}'; kids uuid[] := '{}'; deep integer := 1; files jsonb := '[]'; pics integer := 0; bytes integer := 0;
  who text; key_ text; w integer; it jsonb; c jsonb; q jsonb; d integer; brief text[]; title text;
begin
  if p_id is null or coalesce(cardinality(p_ids), 0) not between 1 and 100 then raise exception 'LINK_BAD: 一次可以合併 1 到 100 則'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text || ':bundle', 1));
  select * into b from public.warmth_link_bundles where id = p_id;
  if b.id is not null then
    if b.owner is distinct from me then raise exception 'LINK_BAD: 編號衝突，再試一次'; end if;
    return public.warmth_link__bundle_card(b);
  end if;
  if public.warmth_link__sealed(p_room) then raise exception 'LINK_FORBIDDEN: 這個群組的內容不能收藏或轉發'; end if;
  perform public.warmth_link__hit(me, 'bundle', 80, interval '1 day', '今天的合併轉發已經到上限了');
  for m in select x.* from public.warmth_link_messages x where x.id = any (p_ids) and x.room_id = p_room and x.id > mem.cleared_before_id and x.recalled_at is null and x.kind <> 'system'
      and not exists (select from public.warmth_link_blocks k where k.user_id = me and k.blocked_id = x.sender_id) order by x.id
  loop
    who := case when m.kind = 'bot' then left(coalesce(nullif(m.meta ->> 'name', ''), '角色'), 24) else public.warmth_link__shown(p_room, m.sender_id) end;
    key_ := case when m.kind = 'bot' then 'ai:' || who else coalesce(m.sender_id::text, who) end;
    w := array_position(keys, key_); if w is null then keys := keys || key_; people := people || who; w := cardinality(keys); end if;
    it := jsonb_build_object('by', w - 1, 'at', m.created_at, 'kind', m.kind, 'text', case when m.kind in ('text', 'voice', 'bot', 'card') then m.body else public.warmth_link__gist(m.kind, m.body, m.meta, 120) end);
    if m.kind in ('image', 'sticker', 'asset') then
      it := it || jsonb_strip_nulls(jsonb_build_object('name', m.meta ->> 'name', 'mime', m.meta ->> 'mime', 'size', m.meta -> 'size', 'w', m.meta -> 'w', 'h', m.meta -> 'h', 'sid', m.meta ->> 'id'));
      if pics < 30 and bytes < 6000000 and (m.kind <> 'asset' or m.meta ->> 'mime' like 'image/%') then
        c := public.warmth_link__copy(m, 1500000);
        if c is not null then files := files || jsonb_build_array(jsonb_build_object('n', cardinality(mids), 'copy', c ->> 'copy')); pics := pics + 1; bytes := bytes + (c ->> 'size')::integer; it := it || '{"pic":true}'; end if;
      end if;
    elsif m.kind = 'card' then
      c := m.meta -> 'card'; it := it || jsonb_build_object('card', jsonb_strip_nulls(jsonb_build_object('t', c ->> 't', 'title', coalesce(c ->> 'title', c ->> 'name'), 'sub', c ->> 'sub', 'n', c -> 'n', 'lines', c -> 'lines')));
      if c ->> 't' = 'bundle' then
        select x.depth into d from public.warmth_link_bundles x where x.id::text = c ->> 'id';
        if d < 3 then kids := kids || (c ->> 'id')::uuid; deep := greatest(deep, d + 1); it := jsonb_set(it, '{card,id}', c -> 'id'); end if;
      end if;
    end if;
    if m.reply_to is not null then q := public.warmth_link__ref(m.reply_to, me); if q is not null then it := it || jsonb_build_object('quote', jsonb_build_object('name', q ->> 'name', 'text', q ->> 'text')); end if; end if;
    items := items || jsonb_build_array(it); mids := mids || m.id;
  end loop;
  if cardinality(mids) = 0 then raise exception 'LINK_NOT_FOUND: 選的訊息都看不到了'; end if;
  -- 標題最多寫兩個人，太長的名字收短：卡片只有一點點寬，全名在記錄裡面
  brief := array(select case when char_length(x) > 12 then left(x, 11) || '…' else x end from unnest(people[1:2]) with ordinality u(x, i) order by u.i);
  title := case cardinality(people) when 1 then brief[1] when 2 then public.warmth_link__near(public.warmth_link__near(brief[1], '與'), brief[2]) else public.warmth_link__near(brief[1] || '、' || brief[2], '等 ') || cardinality(people) || ' 人' end;
  title := public.warmth_link__near(title, '的聊天記錄');
  insert into public.warmth_link_bundles(id, owner, title, n, depth, people, items, mids, kids) values (p_id, me, title, cardinality(mids), deep, people, items, mids, kids) returning * into b;
  insert into public.warmth_link_bundle_files(bundle, n, copy) select p_id, (f ->> 'n')::integer, f ->> 'copy' from jsonb_array_elements(files) f;
  return public.warmth_link__bundle_card(b);
end $$;

create or replace function public.warmth_link_bundle(p_id uuid, p_via uuid[] default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_link_bundles;
begin
  perform public.warmth_link__hit(me, 'copy', 240, interval '1 minute', '下載太頻繁');
  b := public.warmth_link__bundle_open(me, p_id, p_via);
  return jsonb_build_object('id', b.id, 'title', b.title, 'n', b.n, 'at', b.at, 'people', to_jsonb(b.people), 'items', b.items);
end $$;
create or replace function public.warmth_link_bundle_pic(p_id uuid, p_n integer, p_via uuid[] default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_link_bundles; s text;
begin
  perform public.warmth_link__hit(me, 'copy', 240, interval '1 minute', '下載太頻繁');
  b := public.warmth_link__bundle_open(me, p_id, p_via);
  select copy into s from public.warmth_link_bundle_files where bundle = b.id and n = p_n;
  if s is null then raise exception 'LINK_NOT_FOUND: 沒有這張圖片'; end if;
  return jsonb_build_object('data', public.warmth_link__copy_url(s));
end $$;
-- 傳到聊天室的卡片：看得到這份記錄的人才能再傳出去。只能傳到聊天室，不能貼到動態
create or replace function public.warmth_link__card_bundle(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t uuid; b public.warmth_link_bundles;
begin
  if p_room is null then raise exception 'LINK_BAD: 聊天記錄只能傳到聊天室'; end if;
  begin t := (p_card ->> 'id')::uuid; exception when others then t := null; end;
  b := public.warmth_link__bundle_open(p_me, t);
  return public.warmth_link__bundle_card(b) || jsonb_build_object('body', '[聊天記錄] ' || b.title);
end $$;

-- 逐條轉發：一次一個聊天室，照原本的順序一則一則送。同一個 p_key 重送不會變兩份。
-- 紅包、轉帳、共同活動帶不走；語音和角色說的話用文字傳；別人不開放轉的名片會跳過
create or replace function public.warmth_link_forward(p_ids bigint[], p_room uuid, p_key text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i bigint; m public.warmth_link_messages; k text; b text; o jsonb; n integer := 0; skip integer := 0;
begin
  if coalesce(cardinality(p_ids), 0) not between 1 and 30 or coalesce(p_key, '') !~ '^[A-Za-z0-9-]{8,64}$' then raise exception 'LINK_BAD: 逐條轉發一次最多 30 則'; end if;
  perform public.warmth_link__member(p_room, me);
  perform public.warmth_link__hit(me, 'forward', 60, interval '1 hour', '轉發得太頻繁了，休息一下');
  foreach i in array array(select distinct x from unnest(p_ids) x order by x) loop
    begin m := public.warmth_link__visible(i, me); exception when raise_exception then skip := skip + 1; continue; end;
    if public.warmth_link__sealed(m.room_id) then raise exception 'LINK_FORBIDDEN: 這個群組的內容不能收藏或轉發'; end if;
    k := m.kind; b := m.body; o := '{}';
    if k = 'text' then o := m.meta - array['silent', 'mentions', 'reply'];
    elsif k = 'voice' then k := 'text';
    elsif k = 'bot' then k := 'text'; b := left(coalesce(nullif(m.meta ->> 'name', ''), '角色') || '：' || m.body, 2000);
    elsif k in ('image', 'sticker') then o := m.meta;
    elsif k = 'asset' then select m.meta || jsonb_build_object('data', translate(encode(a.content, 'base64'), E'\n', '')) into o from public.warmth_friend_assets a where a.id = m.id;
    elsif k = 'card' then o := jsonb_build_object('card', jsonb_build_object('t', m.meta -> 'card' ->> 't', 'id', m.meta -> 'card' -> 'id'));
    else skip := skip + 1; continue; end if;
    if k = 'card' then   -- 這張卡片我不能傳就跳過；其他的錯（被封鎖、傳太快、禁言）整批停下來
      begin perform public.warmth_link__card(me, p_room, o -> 'card'); exception when raise_exception then skip := skip + 1; continue; end;
    end if;
    perform public.warmth_link__send(me, p_room, k, b, o, 'fw:' || md5(p_key || ':' || p_room || ':' || i)); n := n + 1;
  end loop;
  if n = 0 then raise exception 'LINK_BAD: 選的這些都不能轉發'; end if;
  return jsonb_build_object('sent', n, 'skipped', skip);
end $$;

/* ---------- 提醒與定時傳送 ---------- */
create table if not exists public.warmth_link_reminders (
  id uuid primary key, pid uuid not null, mid bigint not null references public.warmth_link_messages(id) on delete cascade, room uuid not null,
  due timestamptz not null, note text not null default '' check (char_length(note) <= 60), state text not null default 'wait' check (state in ('wait', 'rung')),
  at timestamptz not null default now(), rung_at timestamptz,
  foreign key (room, pid) references public.warmth_link_members(room_id, user_id) on delete cascade
);
create index if not exists warmth_link_reminders_due on public.warmth_link_reminders (due) where state = 'wait';
create index if not exists warmth_link_reminders_pid on public.warmth_link_reminders (pid, due);
create index if not exists warmth_link_reminders_mid on public.warmth_link_reminders (mid);
-- 等著送的文字。room 不跟著成員資格走：被移出群組之後，本人要看得到「沒有送出」和原因
create table if not exists public.warmth_link_outbox (
  id uuid primary key, pid uuid not null references public.warmth_link_profiles(id) on delete cascade, room uuid not null references public.warmth_link_rooms(id) on delete cascade, place text not null default '',
  body text not null, meta jsonb not null default '{}' check (jsonb_typeof(meta) = 'object' and octet_length(meta::text) <= 8000),
  due timestamptz not null, state text not null default 'wait' check (state in ('wait', 'sent', 'failed')), why text not null default '', tries integer not null default 0, mid bigint,
  at timestamptz not null default now(), done_at timestamptz
);
create index if not exists warmth_link_outbox_due on public.warmth_link_outbox (due) where state = 'wait';
create index if not exists warmth_link_outbox_pid on public.warmth_link_outbox (pid, state, due);
create index if not exists warmth_link_outbox_room on public.warmth_link_outbox (room);

-- 每分鐘的排程有沒有開。沒有的話，定時的東西等本人打開程式才會送，畫面要說清楚
create or replace function public.warmth_link__cron() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v boolean;
begin
  if to_regclass('cron.job') is null then return false; end if;
  execute 'select exists (select from cron.job where jobname = $1 and active)' into v using 'warmth-link-later';
  return coalesce(v, false);
exception when others then return false;
end $$;

-- 時間到了的一批。排程叫的時候 p_me 是空的；本人打開程式時只處理自己的。
-- 不等別人手上的鎖（本人正在送別的、聊天室正忙）：這一分鐘拿不到就下一分鐘再來。同一則兩邊同時處理也只會有一則：列鎖加上固定的 client_id
create or replace function public.warmth_link__later(p_me uuid default null, p_max integer default 40) returns integer
language plpgsql volatile security definer set search_path = '' set lock_timeout = '600ms' as $$
declare o public.warmth_link_outbox; x record; m public.warmth_link_messages; msg text; n integer := 0;
begin
  for o in select * from public.warmth_link_outbox where state = 'wait' and due <= clock_timestamp() and (p_me is null or pid = p_me) order by due, at limit p_max for update skip locked loop
    begin
      continue when not pg_try_advisory_xact_lock(hashtextextended(o.pid::text, 1));
      perform 1 from public.warmth_link_rooms where id = o.room for update skip locked; continue when not found;
      if o.meta ? 'reply' and public.warmth_link__ref((o.meta ->> 'reply')::bigint, o.pid) is null then o.meta := o.meta - 'reply'; end if;   -- 引用的那一則已經收回：照樣送，不帶引用
      m := public.warmth_link__send(o.pid, o.room, 'text', o.body, o.meta, 'later:' || o.id);
      update public.warmth_link_outbox set state = 'sent', mid = m.id, body = '', meta = '{}', why = '', done_at = now() where id = o.id; n := n + 1;
    exception when others then
      get stacked diagnostics msg = message_text;
      if o.tries < 30 and (sqlstate in ('55P03', '40P01') or starts_with(msg, 'LINK_RATE')) then update public.warmth_link_outbox set tries = tries + 1 where id = o.id;
      else
        update public.warmth_link_outbox set state = 'failed', done_at = now(), why = case when msg ~ '^LINK_[A-Z_]+: ' then left(regexp_replace(msg, '^LINK_[A-Z_]+: ', ''), 80) else '送出的時候出了問題' end where id = o.id;
        perform public.warmth_link__push(array[o.pid], 'remind', '定時訊息沒有送出', '打開看原因，改好可以再送一次', '/link/social/schedule', 'later:' || o.id, interval '0');
        perform public.warmth_link__wake(array[o.pid], 'prefs');
      end if;
    end;
  end loop;
  for x in update public.warmth_link_reminders r set state = 'rung', rung_at = now()
      where r.id in (select id from public.warmth_link_reminders where state = 'wait' and due <= clock_timestamp() and (p_me is null or pid = p_me) order by due limit 200 for update skip locked) returning r.id, r.pid, r.mid, r.room
  loop
    if public.warmth_link__ref(x.mid, x.pid) is null then delete from public.warmth_link_reminders where id = x.id; continue; end if;   -- 已經看不到的訊息不用提醒
    n := n + 1;
    if p_me is null then
      select public.warmth_link__who(x.pid, x.room, k.sender_id) into msg from public.warmth_link_messages k where k.id = x.mid;
      perform public.warmth_link__push(array[x.pid], 'remind', '你設的提醒', '回去看 ' || msg || ' 傳的那一則', '/link/room/' || x.room, 'remind:' || x.id, interval '0');
      perform public.warmth_link__wake(array[x.pid], 'prefs');
    end if;
  end loop;
  return n;
end $$;

create or replace function public.warmth_link__outbox_json(o public.warmth_link_outbox) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'room', o.room, 'place', case when exists (select from public.warmth_link_members where room_id = o.room and user_id = o.pid) then public.warmth_link__place(o.pid, o.room) else o.place end,
    'body', o.body, 'silent', coalesce(o.meta -> 'silent' = 'true'::jsonb, false), 'meta', o.meta, 'ref', case when o.meta ? 'reply' then public.warmth_link__ref((o.meta ->> 'reply')::bigint, o.pid) end, 'due', o.due, 'state', o.state, 'why', o.why, 'at', o.at)
$$;
create or replace function public.warmth_link__reminder_json(r public.warmth_link_reminders) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'mid', r.mid, 'room', r.room, 'place', public.warmth_link__place(r.pid, r.room), 'due', r.due, 'state', r.state, 'note', r.note, 'said', m.created_at, 'kind', m.kind,
    'by', case when m.kind = 'bot' then left(coalesce(m.meta ->> 'name', ''), 24) else public.warmth_link__who(r.pid, r.room, m.sender_id) end, 'text', public.warmth_link__gist(m.kind, m.body, m.meta, 120))
    from public.warmth_link_messages m join public.warmth_link_members a on a.room_id = m.room_id and a.user_id = r.pid
   where m.id = r.mid and m.recalled_at is null and m.id > a.cleared_before_id and not exists (select from public.warmth_link_blocks k where k.user_id = r.pid and k.blocked_id = m.sender_id)
$$;

-- 提醒我這則：同一個 p_id 再叫一次就是改時間
create or replace function public.warmth_link_remind(p_id uuid, p_mid bigint, p_due timestamptz, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages; r public.warmth_link_reminders;
begin
  if p_id is null or p_due is null or p_due < now() - interval '1 minute' or p_due > now() + interval '366 days' then raise exception 'LINK_BAD: 時間要在現在之後的一年內'; end if;
  perform public.warmth_link__hit(me, 'remind', 60, interval '10 minutes', '操作太頻繁，休息一下');
  m := public.warmth_link__visible(p_mid, me);
  perform pg_advisory_xact_lock(hashtextextended(me::text || ':remind', 1));
  if (select count(*) from public.warmth_link_reminders where pid = me and state = 'wait' and id <> p_id) >= 200 then raise exception 'LINK_LIMIT: 提醒滿了（200 個），先取消一些'; end if;
  insert into public.warmth_link_reminders(id, pid, mid, room, due, note) values (p_id, me, m.id, m.room_id, p_due, public.warmth_link__line(p_note, 60))
    on conflict (id) do update set due = excluded.due, note = excluded.note, state = 'wait', rung_at = null where public.warmth_link_reminders.pid = me and public.warmth_link_reminders.mid = excluded.mid returning * into r;
  if r.id is null then raise exception 'LINK_BAD: 編號衝突，再試一次'; end if;
  perform public.warmth_link__push_off(me, 'remind:' || p_id);
  return public.warmth_link__reminder_json(r);
end $$;
create or replace function public.warmth_link_remind_drop(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer; i uuid;
begin
  delete from public.warmth_link_reminders where id = any (p_ids[1:200]) and pid = me; get diagnostics n = row_count;
  foreach i in array coalesce(p_ids[1:200], '{}') loop perform public.warmth_link__push_off(me, 'remind:' || i); end loop;
  return jsonb_build_object('n', n);
end $$;

-- 排一則定時訊息，或改還沒送出的那一則。p_meta 和 warmth_link_send 一樣：reply、silent、mentions
create or replace function public.warmth_link_later_put(p_id uuid, p_room uuid, p_body text, p_due timestamptz, p_meta jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); r public.warmth_link_rooms; o public.warmth_link_outbox; peer uuid; b text := btrim(coalesce(p_body, ''), E' \n\r\t'); meta jsonb := coalesce(p_meta, '{}'::jsonb); ref public.warmth_link_messages;
begin
  if p_id is null or p_due is null or p_due < now() - interval '1 minute' or p_due > now() + interval '366 days' then raise exception 'LINK_BAD: 時間要在現在之後的一年內'; end if;
  if b = '' then raise exception 'LINK_BAD: 訊息是空的'; end if;
  if char_length(b) > 2000 then raise exception 'LINK_TOO_BIG: 訊息太長了（上限 2000 字）'; end if;
  if jsonb_typeof(meta) <> 'object' or octet_length(meta::text) > 8000 then raise exception 'LINK_BAD: 訊息格式不對'; end if;
  perform public.warmth_link__member(p_room, me); perform public.warmth_link__safe(b);
  perform public.warmth_link__hit(me, 'later', 120, interval '1 hour', '操作太頻繁，休息一下');
  select * into r from public.warmth_link_rooms where id = p_room;
  if r.kind = 'direct' then
    peer := case when r.a_id = me then r.b_id else r.a_id end;
    if public.warmth_link__is_blocked(me, peer) or not exists (select from public.warmth_link_friends where user_id = peer and friend_id = me and messages_on) then raise exception 'LINK_NOT_FRIEND: 你們目前無法傳訊息'; end if;
  end if;
  if meta ? 'reply' then
    if meta ->> 'reply' !~ '^[0-9]{1,18}$' then raise exception 'LINK_BAD: 訊息格式不對'; end if;
    ref := public.warmth_link__visible((meta ->> 'reply')::bigint, me);
    if ref.room_id <> p_room then raise exception 'LINK_FORBIDDEN: 只能引用本聊天室的訊息'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text || ':later', 1));
  select * into o from public.warmth_link_outbox where id = p_id for update;
  if o.id is not null and (o.pid <> me or o.room <> p_room) then raise exception 'LINK_BAD: 編號衝突，再試一次'; end if;
  if o.state = 'sent' then raise exception 'LINK_GONE: 這則已經送出去了'; end if;
  if (select count(*) from public.warmth_link_outbox where pid = me and state = 'wait' and id <> p_id) >= 100 then raise exception 'LINK_LIMIT: 定時訊息滿了（100 則），先取消一些'; end if;
  insert into public.warmth_link_outbox(id, pid, room, place, body, meta, due) values (p_id, me, p_room, public.warmth_link__place(me, p_room), b, meta, p_due)
    on conflict (id) do update set body = excluded.body, meta = excluded.meta, due = excluded.due, state = 'wait', why = '', tries = 0, done_at = null returning * into o;
  perform public.warmth_link__push_off(me, 'later:' || p_id);
  return public.warmth_link__outbox_json(o);
end $$;
-- 取消。gone＝已經送出去了，來不及
create or replace function public.warmth_link_later_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o public.warmth_link_outbox;
begin
  select * into o from public.warmth_link_outbox where id = p_id and pid = me for update;
  if o.state = 'sent' then return jsonb_build_object('gone', true); end if;
  delete from public.warmth_link_outbox where id = o.id; perform public.warmth_link__push_off(me, 'later:' || p_id);
  return jsonb_build_object('gone', false);
end $$;
create or replace function public.warmth_link_later_list(p_room uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object('cron', public.warmth_link__cron(),
    'outbox', (select coalesce(jsonb_agg(public.warmth_link__outbox_json(o) order by o.due, o.at), '[]'::jsonb) from public.warmth_link_outbox o where o.pid = me and o.state <> 'sent' and (p_room is null or o.room = p_room)),
    'reminders', (select coalesce(jsonb_agg(x.j order by x.due), '[]'::jsonb) from (select r.due, public.warmth_link__reminder_json(r) as j from public.warmth_link_reminders r where r.pid = me and (p_room is null or r.room = p_room)) x where x.j is not null));
end $$;
-- 打開程式、時間到的時候叫：把我自己到期的處理掉，回剛響的提醒、沒送成的，還有下一次是什麼時候
create or replace function public.warmth_link_later_due() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__hit(me, 'due', 300, interval '10 minutes', '操作太頻繁，休息一下');
  perform public.warmth_link__later(me, 20);
  return jsonb_build_object('cron', public.warmth_link__cron(),
    'next', least((select min(due) from public.warmth_link_outbox where pid = me and state = 'wait'), (select min(due) from public.warmth_link_reminders where pid = me and state = 'wait')),
    'rung', (select coalesce(jsonb_agg(x.j order by x.due), '[]'::jsonb) from (select r.due, public.warmth_link__reminder_json(r) as j from public.warmth_link_reminders r where r.pid = me and r.state = 'rung' order by r.due desc limit 20) x where x.j is not null),
    'failed', (select coalesce(jsonb_agg(public.warmth_link__outbox_json(o) order by o.due), '[]'::jsonb) from (select * from public.warmth_link_outbox where pid = me and state = 'failed' order by due desc limit 20) o));
end $$;

/* ---------- 打開聊天室時一次拿齊我自己的記號 ---------- */
create or replace function public.warmth_link_extras(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members := public.warmth_link__member(p_room, me);
begin
  return jsonb_build_object('sealed', public.warmth_link__sealed(p_room), 'cron', public.warmth_link__cron(), 'all', public.warmth_link__may(p_room, me, 'notice'),
    'marks', (select coalesce(jsonb_object_agg(mid, mark), '{}'::jsonb) from public.warmth_link_bookmarks where pid = me and room = p_room and mid > mem.cleared_before_id),
    'favs', (select coalesce(jsonb_agg(mid), '[]'::jsonb) from (select mid from public.warmth_link_favs where pid = me and room = p_room and gone_at is null order by mid desc limit 1000) x),
    'reminds', (select coalesce(jsonb_object_agg(mid, due), '{}'::jsonb) from (select mid, min(due) as due from public.warmth_link_reminders where pid = me and room = p_room and state = 'wait' group by mid) x),
    'later', (select count(*) from public.warmth_link_outbox where pid = me and room = p_room and state = 'wait'));
end $$;

/* ---------- 撤回：記號、別人的副本、剛做好的聊天記錄一起收 ---------- */
create or replace function public.warmth_link__recalled() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare b public.warmth_link_bundles; k integer; card jsonb;
begin
  delete from public.warmth_link_bookmarks where mid = new.id;
  delete from public.warmth_link_reminders where mid = new.id;
  update public.warmth_link_favs set body = '', meta = '{}', copy = null, size = 0, by_name = '', wiped = true where mid = new.id and pid is distinct from new.sender_id;
  -- 兩分鐘內才能撤回，所以只要看剛做好的那幾份：這一則自己，還有引用了它的那幾則
  for b in select x.* from public.warmth_link_bundles x where x.at > now() - interval '10 minutes'
      and (new.id = any (x.mids) or exists (select from public.warmth_link_messages q where q.id = any (x.mids) and q.reply_to = new.id)) for update loop
    for k in select u.i - 1 from unnest(b.mids) with ordinality u(mid, i) join public.warmth_link_messages q on q.id = u.mid where q.reply_to = new.id loop b.items := b.items #- array[k::text, 'quote']; end loop;
    k := array_position(b.mids, new.id) - 1;
    if k is not null then
      delete from public.warmth_link_bundle_files where bundle = b.id and n = k;
      b.items := jsonb_set(b.items, array[k::text], jsonb_build_object('by', b.items -> k -> 'by', 'at', b.items -> k -> 'at', 'kind', 'gone', 'text', '（已撤回）'));
    end if;
    update public.warmth_link_bundles set items = b.items where id = b.id;
    card := public.warmth_link__bundle_card(b);
    update public.warmth_link_messages set meta = jsonb_set(meta, '{card,lines}', card -> 'lines') where kind = 'card' and meta -> 'card' ->> 'id' = b.id::text and recalled_at is null;
    update public.warmth_link_favs set meta = jsonb_set(meta, '{card,lines}', card -> 'lines') where kind = 'card' and at > now() - interval '10 minutes' and meta -> 'card' ->> 'id' = b.id::text;
  end loop;
  return null;
end $$;
drop trigger if exists warmth_link_recalled on public.warmth_link_messages;
create trigger warmth_link_recalled after update of recalled_at on public.warmth_link_messages for each row when (old.recalled_at is null and new.recalled_at is not null) execute function public.warmth_link__recalled();

/* ---------- 打掃與排程 ---------- */
create or replace function public.warmth_link__extras_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_link_favs where gone_at < now() - interval '7 days';
  delete from public.warmth_link_outbox where (state = 'sent' and done_at < now() - interval '7 days') or (state = 'failed' and done_at < now() - interval '60 days');
  delete from public.warmth_link_reminders where state = 'rung' and rung_at < now() - interval '30 days';
  -- 沒有人看得到的聊天記錄：不在任何訊息、收藏、別份記錄裡
  delete from public.warmth_link_bundles b where b.at < now() - interval '2 days'
    and not exists (select from public.warmth_link_messages m where m.kind = 'card' and m.meta -> 'card' ->> 'id' = b.id::text)
    and not exists (select from public.warmth_link_favs f where f.kind = 'card' and f.meta -> 'card' ->> 'id' = b.id::text)
    and not exists (select from public.warmth_link_bundles p where b.id = any (p.kids));
  delete from public.warmth_link_copies c where c.at < now() - interval '1 day' and not exists (select from public.warmth_link_favs f where f.copy = c.sum) and not exists (select from public.warmth_link_bundle_files f where f.copy = c.sum);
  get diagnostics n = row_count;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-later', '* * * * *', 'select public.warmth_link__later()')$q$;
    execute $q$select cron.schedule('warmth-link-extras-sweep', '13 19 * * *', 'select public.warmth_link__extras_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_copies', 'warmth_link_favs', 'warmth_link_bookmarks', 'warmth_link_bundles', 'warmth_link_bundle_files', 'warmth_link_reminders', 'warmth_link_outbox'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__threads', 'warmth_link__shown', 'warmth_link__who', 'warmth_link__gist', 'warmth_link__sort', 'warmth_link__sealed', 'warmth_link__replies', 'warmth_link__ref', 'warmth_link__mj',
    'warmth_link_react', 'warmth_link_changes', 'warmth_link_around', 'warmth_link_thread', 'warmth_link__seek', 'warmth_link_seek', 'warmth_link_talk_days', 'warmth_link__copy', 'warmth_link__copy_url',
    'warmth_link__fav', 'warmth_link_fav_save', 'warmth_link_favs', 'warmth_link_fav_set', 'warmth_link_fav_drop', 'warmth_link_fav_file', 'warmth_link_fav_send', 'warmth_link_manage', 'warmth_link_saved',
    'warmth_link_bookmark', 'warmth_link_bookmarks', 'warmth_link__near', 'warmth_link__bundle_card', 'warmth_link__bundle_open', 'warmth_link_bundle_new', 'warmth_link_bundle', 'warmth_link_bundle_pic', 'warmth_link__card_bundle',
    'warmth_link_forward', 'warmth_link__cron', 'warmth_link__later', 'warmth_link__place', 'warmth_link__outbox_json', 'warmth_link__reminder_json', 'warmth_link_remind', 'warmth_link_remind_drop',
    'warmth_link_later_put', 'warmth_link_later_drop', 'warmth_link_later_list', 'warmth_link_later_due', 'warmth_link_extras', 'warmth_link__recalled', 'warmth_link__extras_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

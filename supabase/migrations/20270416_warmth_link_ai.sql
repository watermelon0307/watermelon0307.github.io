-- AI 能讀什麼、讀過什麼，以及 AI 主持人（小程式 host）。
-- 需要 20270404（同意）、20270407（小程式）。扣款那張表（20270412）有就用、沒有也裝得起來。可以重複執行。
--
-- 一定要成立的事：
-- · AI 只拿得到「本人同意、在同意範圍之內」的東西；內容由伺服器自己查，不收客戶端送來的「聊天內容」。
-- · 私聊要兩個人都同意；做給大家的（回憶冊、讀共同記憶的空間主題）要全部的人同意。
-- · 還沒打開的膠囊、對方還看不到的日記、沒收進去的共同記憶，不管誰同意都不給。
-- · 湯底、詞、誰是臥底只存在 vault：這一局結束之前，任何人的瀏覽器都拿不到。真人主持人例外，本人才拿得到。
-- · 主持人的回答只有伺服器能寫。瀏覽器直接改（mini_put）會被擋下來。
-- · AI 每讀一次就留一筆「誰、用在哪裡、什麼時候」，聊天室裡的人都看得到；不記內容。
begin;
set local lock_timeout = '5s';

/* ---------- 誰用 AI 讀過這裡 ---------- */
create table if not exists public.warmth_link_ai_uses (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  feature text not null check (feature in ('digest','memory','memoir','host','theme','translate','assist')),
  at timestamptz not null default now()
);
create index if not exists warmth_link_ai_uses_room on public.warmth_link_ai_uses (room_id, id desc);
create index if not exists warmth_link_ai_uses_user on public.warmth_link_ai_uses (user_id);

/* ---------- 能不能讀 ---------- */
-- 回傳 { ok, why, me, name, kind, minor, yes:[同意的人], missing }。why：member｜friend（不是好友、有封鎖）｜consent（我還沒同意）｜waiting（還差別人）
-- p_was＝開始生成時同意的那些人：交付之前再問一次，少一個就不算
create or replace function public.warmth_link__ai_gate(p_caller uuid, p_room uuid, p_feature text, p_was uuid[] default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid; r public.warmth_link_rooms; peer uuid; yes uuid[]; missing_ integer; why text; n integer;
begin
  select id into v_me from public.warmth_link_profiles where user_id = p_caller;
  select x.* into r from public.warmth_link_rooms x join public.warmth_link_members m on m.room_id = x.id and m.user_id = v_me where x.id = p_room;
  if r.id is null then return jsonb_build_object('ok', false, 'why', 'member'); end if;
  if r.kind = 'direct' then
    peer := case when r.a_id = v_me then r.b_id else r.a_id end;
    if public.warmth_link__is_blocked(v_me, peer) or not public.warmth_link__is_friend(v_me, peer) then return jsonb_build_object('ok', false, 'why', 'friend'); end if;
  end if;
  select coalesce(array_agg(s.user_id order by s.user_id), '{}') into yes from public.warmth_link_ai_scopes s join public.warmth_link_members m on m.room_id = s.room_id and m.user_id = s.user_id
    where s.room_id = p_room and s.feature = p_feature and not public.warmth_link__is_blocked(v_me, s.user_id);
  select count(*) into n from public.warmth_link_members where room_id = p_room;
  missing_ := n - cardinality(yes);
  why := case when not (v_me = any (yes)) then 'consent'
    when p_feature in ('translate', 'assist', 'host') and r.kind = 'group' then null             -- 群組：只讀同意的人的話，自己同意就能用
    when p_feature = 'host' then null                                                            -- 主持人只讀遊戲裡對它說的話，每個人開口之前各自同意
    when missing_ > 0 and (r.kind = 'direct' or p_feature in ('memoir', 'theme')) then 'waiting'
    when cardinality(yes) < 2 then 'waiting' end;
  if why is null and p_was is not null and not (p_was <@ yes) then why := 'changed'; end if;
  return jsonb_build_object('ok', why is null, 'why', why, 'me', v_me, 'name', public.warmth_link__name(v_me), 'kind', r.kind, 'minor', public.warmth_link__minor(v_me), 'yes', to_jsonb(yes), 'missing', missing_);
end $$;

-- 小程式裡 AI 可以讀的內容。作者和每一個改過它的人（hands）都同意、同意之後才寫的（或同意包含以前的；別人後來改一下不算新寫的）、而且這個聊天室的每個人現在都看得到
create or replace function public.warmth_link__ai_items(p_caller uuid, p_room uuid, p_feature text, p_app text default null, p_ids uuid[] default null, p_max integer default 300) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid; rid uuid;
begin
  select id into v_me from public.warmth_link_profiles where user_id = p_caller;
  select coalesce(r.parent, r.id) into rid from public.warmth_link_rooms r join public.warmth_link_members m on m.room_id = r.id and m.user_id = v_me where r.id = p_room;
  if rid is null or not exists (select from public.warmth_link_ai_scopes where room_id = p_room and user_id = v_me and feature = p_feature) then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'app', x.app, 'kind', x.kind, 'by', public.warmth_link__name(x.author), 'mine', x.author = v_me, 'at', x.made, 'title', x.title, 'body', left(x.body, 1200),
      'data', case when x.app = 'weekly' then x.data - 'items' when octet_length(x.data::text) <= 2000 then x.data else '{}'::jsonb end) order by x.made), '[]'::jsonb) from (
    select i.* from public.warmth_mini_items i join public.warmth_link_ai_scopes s on s.room_id = p_room and s.user_id = i.author and s.feature = p_feature and i.made >= s.since
     where i.room_id = rid and not i.gone and i.app = any (array['memory', 'diary', 'album', 'capsule', 'wish', 'travel', 'trail', 'weekly', 'pet', 'nest', 'watch', 'books', 'cowrite', 'calendar'])
       and (p_app is null or i.app = p_app) and (p_ids is null or i.id = any (p_ids)) and (i.app <> 'memory' or i.state = 'kept')
       and (btrim(i.title) <> '' or btrim(i.body) <> '')
       and not public.warmth_link__is_blocked(v_me, i.author)
       and not exists (select from unnest(i.hands) x where not exists (select from public.warmth_link_ai_scopes t where t.room_id = p_room and t.user_id = x and t.feature = p_feature and i.made >= t.since) or public.warmth_link__is_blocked(v_me, x))
       -- 從聊天收進來的那句話是別人說的：說的人也要同意
       and (i.app <> 'memory' or coalesce(i.data #>> '{quote,p}', i.author::text) = i.author::text or exists (select from public.warmth_link_ai_scopes t where t.room_id = p_room and t.user_id::text = i.data #>> '{quote,p}' and t.feature = p_feature and i.made >= t.since and not public.warmth_link__is_blocked(v_me, t.user_id)))
       and not exists (select from public.warmth_link_members m where m.room_id = rid and public.warmth_link__mini_seal(i, m.user_id) is not null)
     order by i.made desc limit least(greatest(coalesce(p_max, 300), 1), 400)) x);
end $$;

-- 群裡的 AI 成員讀到的最近 20 句。跟 0223 的一樣，只差一件事：逐則轉發進來的別人的話只留位置、不給內容（原本說的人不在這裡，沒有授權過）。
-- 不能整則拿掉：最後一句的編號要對得上，不然角色會一直以為還有新的話
create or replace function public.warmth_link__circle_lines(
  p_room uuid, p_owner uuid, p_host uuid, p_cutoff bigint, p_cloud boolean, p_role jsonb
) returns jsonb language sql stable security invoker set search_path = '' as $$
  with seats as (
    select user_id, row_number() over (order by joined_at, user_id) as seat
    from public.warmth_link_members where room_id = p_room
  ), recent as (
    select id, kind, sender_id, body, meta, reply_to, relay from public.warmth_link_messages
     where room_id = p_room and id > p_cutoff and recalled_at is null
       and kind in ('text','bot') order by id desc limit 20
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'who', case when x.kind = 'bot' then x.meta->>'name' else public.warmth_link__name(x.sender_id) end,
    'bot', x.kind = 'bot', 'id', x.id, 'text', case when x.relay then '（轉發的訊息，內容不提供）' else left(x.body,300) end, 'reply', q.id,
    'host', x.kind = 'text' and x.sender_id = p_host,
    'seat', s.seat,
    'to_me', warmth_link_private.addressed(x.meta,p_owner)
  ) || case when p_cloud then jsonb_build_object(
    'self', x.kind = 'bot' and x.sender_id = p_owner,
    'owner', x.kind = 'text' and x.sender_id = p_owner,
    'by', case when x.kind = 'bot' and g.key is not null then public.warmth_link__name(g.owner_id) end,
    'tie', p_role->'ties'->>(case when x.kind = 'text' then 'm:' || s.user_id::text
                                  else 'g:' || s.user_id::text || ':' || g.key end)
  ) else jsonb_build_object('me', x.sender_id = p_owner, 'member', s.user_id, 'guest', g.key) end)
  order by x.id), '[]'::jsonb)
  from recent x
    left join recent q on q.id = x.reply_to and q.id < x.id
    left join seats s on s.user_id = x.sender_id
    left join public.warmth_link_guests g on x.kind = 'bot' and g.room_id = p_room
      and g.owner_id = x.sender_id and g.key = x.meta->>'key'
$$;

-- 幾則指定的訊息（翻譯用）。說話的人沒同意、他清空或離開之前的、逐則轉發進來的別人的話，都不會出現
create or replace function public.warmth_link__ai_text(p_caller uuid, p_room uuid, p_ids bigint[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'text', left(m.body, 2000)) order by m.id), '[]'::jsonb)
  from public.warmth_link_profiles p join public.warmth_link_members mem on mem.room_id = p_room and mem.user_id = p.id
    join public.warmth_link_messages m on m.room_id = p_room and m.id = any (p_ids[1:20]) and m.id > mem.cleared_before_id and m.kind in ('text', 'bot') and not m.relay and m.recalled_at is null
    join public.warmth_link_ai_scopes s on s.room_id = p_room and s.user_id = m.sender_id and s.feature = 'translate' and m.created_at >= s.since
    join public.warmth_link_members w on w.room_id = p_room and w.user_id = m.sender_id and m.id > w.cleared_before_id
  where p.user_id = p_caller and exists (select from public.warmth_link_ai_scopes where room_id = p_room and user_id = p.id and feature = 'translate')
    and not public.warmth_link__is_blocked(p.id, m.sender_id)
$$;

-- Edge Function 用的一支：先看能不能讀，可以才把內容帶出去。p_app＝'chat' 讀聊天，其他是小程式，null＝全部小程式
-- 同意的是哪一種用途，就只能讀同意面板上寫的那一種內容（os/social/actions.mjs 的 FEATURES、SHARED）：翻譯一則一則來、主持人只看遊戲，都不從這裡讀
create or replace function public.warmth_link__ai_read(p_caller uuid, p_room uuid, p_feature text, p_app text default 'chat', p_ids uuid[] default null, p_from timestamptz default null, p_to timestamptz default null, p_max integer default 400) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g jsonb := public.warmth_link__ai_gate(p_caller, p_room, p_feature);
begin
  if not (g -> 'ok')::boolean then return g; end if;
  if (case when p_feature in ('digest', 'assist') then p_app = 'chat' when p_feature = 'memory' then p_app = 'memory' when p_feature in ('memoir', 'theme') then p_app is distinct from 'chat' else false end) is not true then
    raise exception 'LINK_BAD: 這種用途不能讀這裡的內容'; end if;
  if p_app = 'chat' then return g || jsonb_build_object('lines', public.warmth_link__ai_lines(p_caller, p_room, p_feature, p_from, p_to, p_max) -> 'lines'); end if;
  return g || jsonb_build_object('items', public.warmth_link__ai_items(p_caller, p_room, p_feature, p_app, p_ids, p_max));
end $$;
-- 自己接模型的人：同一份規則、同一份內容，由自己的 App 拿去問自己的模型
create or replace function public.warmth_link_ai_read(p_room uuid, p_feature text, p_app text default 'chat', p_ids uuid[] default null, p_from timestamptz default null, p_to timestamptz default null, p_max integer default 400) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); g jsonb;
begin
  if p_feature = 'host' then raise exception 'LINK_BAD: 這個功能只能用餘溫官方'; end if;
  perform public.warmth_link__hit(v_me, 'ai_read', 30, interval '10 minutes', '用得太快了，等一下再試');
  g := public.warmth_link__ai_read(auth.uid(), p_room, p_feature, p_app, p_ids, p_from, p_to, p_max);
  if (g -> 'ok')::boolean then insert into public.warmth_link_ai_uses(room_id, user_id, feature) values (p_room, v_me, p_feature); end if;
  return g - 'yes';
end $$;

create or replace function public.warmth_link__ai_used(p_caller uuid, p_room uuid, p_feature text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid;
begin
  select id into v_me from public.warmth_link_profiles where user_id = p_caller;
  -- 翻譯一則一則來：同一個小時只記一筆
  if p_feature in ('translate', 'host') and exists (select from public.warmth_link_ai_uses where room_id = p_room and user_id = v_me and feature = p_feature and at > now() - interval '1 hour') then return; end if;
  insert into public.warmth_link_ai_uses(room_id, user_id, feature) select p_room, v_me, p_feature where v_me is not null and exists (select from public.warmth_link_rooms where id = p_room);
  delete from public.warmth_link_ai_uses where room_id = p_room and at < now() - interval '180 days';
end $$;

-- 這個聊天室的 AI 權限一覽：每個用途誰同意了、最近誰用過
create or replace function public.warmth_link_ai_view(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__member(p_room, v_me);
  return jsonb_build_object('room', p_room, 'people', (select count(*) from public.warmth_link_members where room_id = p_room),
    'scopes', (select coalesce(jsonb_object_agg(f.feature, f.v), '{}'::jsonb) from (select s.feature, jsonb_build_object('mine', bool_or(s.user_id = v_me), 'all', bool_or(s.user_id = v_me and s.since = '-infinity'), 'n', count(*), 'who', jsonb_agg(s.user_id order by s.at)) v
      from public.warmth_link_ai_scopes s where s.room_id = p_room group by s.feature) f),
    'uses', (select coalesce(jsonb_agg(jsonb_build_object('who', u.user_id, 'feature', u.feature, 'at', u.at) order by u.id desc), '[]'::jsonb) from (select * from public.warmth_link_ai_uses where room_id = p_room order by id desc limit 20) u));
end $$;

-- 我用過的付費 AI：花了多少、結果還在不在（留 30 天）。p_drop＝刪掉那一份結果（扣款紀錄留著）
create or replace function public.warmth_link_ai_history(p_before timestamptz default null, p_drop uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); out jsonb := '[]';
begin
  if to_regclass('public.warmth_action_reservations') is null then return jsonb_build_object('list', out); end if;
  if p_drop is not null then execute 'update public.warmth_action_reservations set result = null where user_id = $1 and request_id = $2 and state <> ''reserved''' using auth.uid(), p_drop; end if;
  execute $q$select coalesce(jsonb_agg(jsonb_build_object('id', x.request_id, 'action', x.action, 'about', x.about, 'scope', x.scope, 'rc', x.rc, 'state', x.state, 'at', x.started_at, 'data', x.result) order by x.started_at desc), '[]'::jsonb)
    from (select * from public.warmth_action_reservations where user_id = $1 and ($2 is null or started_at < $2) order by started_at desc limit 40) x$q$ into out using auth.uid(), p_before;
  return jsonb_build_object('list', out);
end $$;
-- 聊天裡的兩種卡片（由 warmth_link__card 依名字找到）
-- 請大家同意：只有用途，按了各自決定；同一種用途十分鐘一張
create or replace function public.warmth_link__card_consent(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare f text := p_card ->> 'feature'; label text;
begin
  label := case f when 'digest' then '聊天摘要' when 'memory' then '整理共同記憶' when 'memoir' then '好友回憶冊' when 'host' then 'AI 主持人' when 'theme' then '共同空間主題' when 'translate' then '翻譯官' when 'assist' then 'AI 助手' end;
  if label is null then raise exception 'LINK_BAD: 沒有這種用途'; end if;
  perform public.warmth_link__hit(p_me, 'ai_ask_' || f || '_' || left(p_room::text, 8), 1, interval '10 minutes', '剛剛已經問過了，等對方回覆');
  return jsonb_build_object('feature', f, 'body', '[AI 授權] ' || label);
end $$;
-- 把摘要傳到聊天：內容從我自己的付費紀錄拿，不收客戶端送來的文字；只能傳回原本那個聊天室
create or replace function public.warmth_link__card_digest(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if to_regclass('public.warmth_action_reservations') is not null and coalesce(p_card ->> 'id', '') ~ '^[0-9a-f-]{36}$' then
    execute 'select x.result from public.warmth_action_reservations x join public.warmth_link_profiles p on p.user_id = x.user_id where p.id = $1 and x.request_id = $2 and x.action = ''chat-digest'' and x.state = ''complete'' and x.scope = $3'
      into r using p_me, (p_card ->> 'id')::uuid, 'room:' || p_room;
  end if;
  if r is null then raise exception 'LINK_NOT_FOUND: 找不到這份摘要'; end if;
  return jsonb_strip_nulls(jsonb_build_object('title', r -> 'title', 'n', r -> 'n', 'from', r -> 'from', 'to', r -> 'to', 'points', r -> 'points', 'decisions', r -> 'decisions', 'todos', r -> 'todos', 'voices', r -> 'voices', 'body', '[聊天摘要] ' || (r ->> 'title')));
end $$;

create or replace function public.warmth_link__export_ai(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('scopes', (select coalesce(jsonb_agg(jsonb_build_object('room', room_id, 'feature', feature, 'all', since = '-infinity', 'at', at)), '[]'::jsonb) from public.warmth_link_ai_scopes where user_id = p_me),
    'uses', (select coalesce(jsonb_agg(jsonb_build_object('room', room_id, 'feature', feature, 'at', at) order by id), '[]'::jsonb) from public.warmth_link_ai_uses where user_id = p_me),
    'games', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'body', body, 'data', data, 'at', made) order by made), '[]'::jsonb) from public.warmth_mini_items where app = 'host' and author = p_me and not gone))
$$;

/* ---------- 主持人：題庫、投票 ---------- */
create table if not exists public.warmth_link_host_bank (
  id text primary key check (id ~ '^[a-z]{2,6}-[0-9]{2}$'),
  t text not null check (t in ('soup', 'word', 'lies', 'spy', 'talk')),
  title text not null default '',
  body text not null default '',
  vault jsonb not null
);
create table if not exists public.warmth_link_host_votes (
  game uuid not null references public.warmth_mini_items(id) on delete cascade,
  round integer not null,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  v text not null check (length(v) <= 40),
  primary key (game, round, pid)
);
create index if not exists warmth_link_host_votes_pid on public.warmth_link_host_votes (pid);
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('host', 'game', 'any', 'lead',   'lead', 'no', '{"here":{"size":200},"like":{}}', false, false, 300, 2000, 20000),
  ('host', 'turn', 'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 20000, 600, 2000)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide, marks = excluded.marks, most = excluded.most, body = excluded.body, data = excluded.data;

-- 主持人的東西只能從下面的函式寫；瀏覽器用 mini_put 直接改會被擋
create or replace function public.warmth_link__host_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if current_setting('warmth.host', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then raise exception 'LINK_BAD: 從「開一局」開始'; end if;
  if (new.kind, new.parent, new.title, new.body, new.data, new.vault, new.state) is distinct from (old.kind, old.parent, old.title, old.body, old.data, old.vault, old.state) then raise exception 'LINK_FORBIDDEN: 這一局的內容不能直接改'; end if;
  return new;
end $$;
drop trigger if exists warmth_host_guard on public.warmth_mini_items;
create trigger warmth_host_guard before insert or update on public.warmth_mini_items for each row when (new.app = 'host') execute function public.warmth_link__host_guard();

-- 主持人的動作要讓所有人都更新，包括動手的那個人（AI 回答的時候，問的人也在等）
create or replace function public.warmth_link__host_wake(p_room uuid) returns void
language sql volatile security definer set search_path = '' as $$
  select public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p_room), 'mini')
$$;

-- 開一局（題庫、AI 都走這裡）。d＝公開的資料
create or replace function public.warmth_link__host_make(p_me uuid, p_room uuid, p_id uuid, p_title text, p_body text, d jsonb, p_vault jsonb) returns public.warmth_mini_items
language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid := public.warmth_link__mini_room(p_room, p_me, true); i public.warmth_mini_items; rev_ bigint; label text;
begin
  select * into i from public.warmth_mini_items where id = p_id;
  if i.id is not null then if i.room_id = rid and i.app = 'host' and i.author = p_me then return i; end if; raise exception 'LINK_BAD: 編號重複了'; end if;
  if (select count(*) from public.warmth_mini_items where room_id = rid and app = 'host' and kind = 'game' and not gone) >= 300 then raise exception 'LINK_LIMIT: 這裡的紀錄滿了，先刪掉幾局'; end if;
  rev_ := public.warmth_link__mini_rev(rid);
  perform set_config('warmth.host', 'on', true);
  insert into public.warmth_mini_items(id, room_id, app, kind, author, title, body, data, vault, rev, editor) values (p_id, rid, 'host', 'game', p_me, left(p_title, 120), left(p_body, 2000), d, p_vault, rev_, p_me) returning * into i;
  perform set_config('warmth.host', '', true);
  insert into public.warmth_mini_apps(room_id, app, adder, pos) values (rid, 'host', p_me, (select count(*) from public.warmth_mini_apps where room_id = rid)) on conflict do nothing;
  perform public.warmth_link__mini_wake(rid, p_me);
  label := case d ->> 't' when 'soup' then '海龜湯' when 'word' then '猜詞' when 'lies' then '真假話' when 'spy' then '誰是臥底' else '話題討論' end;
  perform public.warmth_link__push(array(select user_id from public.warmth_link_members where room_id = rid and user_id <> p_me), 'mini', label, public.warmth_link__name(p_me) || ' 開了一局', '/link/mini/' || rid || '/host/' || p_id, 'host:' || rid, interval '10 seconds');
  return i;
end $$;

-- 一局開始時公開的樣子
create or replace function public.warmth_link__host_first(p_type text, p_by text, p_me uuid, p_vault jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('t', p_type, 'by', p_by) || case p_type
    when 'soup' then jsonb_build_object('hints', '[]'::jsonb) when 'word' then jsonb_build_object('hints', '[]'::jsonb)
    when 'lies' then jsonb_build_object('phase', 'vote', 'round', 0, 'rounds', jsonb_array_length(p_vault -> 'rounds'), 'now', p_vault -> 'rounds' -> 0 -> 's', 'voted', '[]'::jsonb, 'show', '[]'::jsonb)
    when 'spy' then jsonb_build_object('phase', 'join', 'round', 0, 'play', jsonb_build_array(p_me), 'out', '[]'::jsonb, 'voted', '[]'::jsonb, 'show', '[]'::jsonb)
    else jsonb_build_object('round', 0, 'rounds', jsonb_array_length(p_vault -> 'qs'), 'now', p_vault -> 'qs' -> 0) end
$$;

-- 不花虹幣的一局：從原創題庫抽一題沒玩過的。海龜湯、猜詞由開局的人當主持人
create or replace function public.warmth_link_host_deal(p_room uuid, p_id uuid, p_type text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, v_me, true); b public.warmth_link_host_bank; i public.warmth_mini_items; d jsonb;
begin
  perform public.warmth_link__hit(v_me, 'host_new', 20, interval '1 hour', '開得太快了，先玩完這一局');
  select x.* into b from public.warmth_link_host_bank x left join lateral (select max(g.made) last_ from public.warmth_mini_items g where g.room_id = rid and g.app = 'host' and g.vault ->> 'bank' = x.id) u on true
    where x.t = p_type order by u.last_ nulls first, random() limit 1;
  if b.id is null then raise exception 'LINK_BAD: 沒有這種玩法'; end if;
  d := public.warmth_link__host_first(b.t, case when b.t in ('soup', 'word') then 'me' else 'bank' end, v_me, b.vault);
  if b.t in ('soup', 'word') then d := d || jsonb_build_object('host', v_me); end if;
  i := public.warmth_link__host_make(v_me, p_room, p_id, b.title, b.body, d, b.vault || jsonb_build_object('bank', b.id));
  return public.warmth_link__mini_json(i, v_me);
end $$;

-- 只給我一個人看的：真人主持人的謎底、我拿到的詞、我這一輪投了什麼
create or replace function public.warmth_link_host_mine(p_game uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); i public.warmth_mini_items;
begin
  select * into i from public.warmth_mini_items where id = p_game and app = 'host' and kind = 'game' and not gone;
  if i.id is null or not exists (select from public.warmth_link_members where room_id = i.room_id and user_id = v_me) then raise exception 'LINK_NOT_FOUND: 找不到這一局'; end if;
  return jsonb_strip_nulls(jsonb_build_object('secret', case when i.data ->> 'by' = 'me' and i.data ->> 'host' = v_me::text then i.vault - 'bank' end, 'word', i.vault -> 'words' ->> v_me::text,
    'vote', (select v from public.warmth_link_host_votes where game = i.id and pid = v_me and round = coalesce((i.data ->> 'round')::integer, 0))));
end $$;

-- 誰是臥底：這一輪投完了，結算。同票就再來一輪；臥底出局是平民贏，剩兩個人還沒抓到是臥底贏
create or replace function public.warmth_link__host_count(i public.warmth_mini_items) returns public.warmth_mini_items
language plpgsql volatile security definer set search_path = '' as $$
declare r integer := (i.data ->> 'round')::integer; votes jsonb; top_ text; n integer; tie integer; live integer;
begin
  select coalesce(jsonb_object_agg(pid, v), '{}'::jsonb) into votes from public.warmth_link_host_votes where game = i.id and round = r;
  select v, c into top_, n from (select v, count(*) c from public.warmth_link_host_votes where game = i.id and round = r group by v) t order by c desc limit 1;
  select count(*) into tie from (select v from public.warmth_link_host_votes where game = i.id and round = r group by v having count(*) = n) t;
  if tie <> 1 then top_ := null; end if;
  i.data := i.data || jsonb_strip_nulls(jsonb_build_object('show', (i.data -> 'show') || jsonb_strip_nulls(jsonb_build_object('r', r, 'votes', votes, 'out', top_)), 'out', case when top_ is null then i.data -> 'out' else (i.data -> 'out') || to_jsonb(top_) end));
  live := jsonb_array_length(i.data -> 'play') - jsonb_array_length(i.data -> 'out');
  if top_ = i.vault ->> 'spy' then i.state := 'done'; i.data := i.data || '{"won":"team"}';
  elsif live <= 2 then i.state := 'done'; i.data := i.data || '{"won":"spy"}';
  else i.data := i.data || jsonb_build_object('phase', 'say', 'round', r + 1, 'voted', '[]'::jsonb); end if;
  return i;
end $$;

-- 遊戲裡的一個動作（不經過 AI 的都在這裡）
create or replace function public.warmth_link_host_do(p_game uuid, p_do text, p_id uuid default null, p_v jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); i public.warmth_mini_items; t_ public.warmth_mini_items; d jsonb; rev_ bigint; kind_ text; r integer; txt text := btrim(coalesce(p_v ->> 'text', '')); a text; n integer; live uuid[]; me_ text; pair jsonb; score jsonb; mine boolean;
begin
  me_ := v_me::text;
  select * into i from public.warmth_mini_items where id = p_game and app = 'host' and kind = 'game' and not gone;
  if i.id is null then raise exception 'LINK_NOT_FOUND: 找不到這一局'; end if;
  perform public.warmth_link__mini_room(i.room_id, v_me, true);
  perform public.warmth_link__hit(v_me, 'host', 60, interval '1 minute', '太快了，等一下再試');
  rev_ := public.warmth_link__mini_rev(i.room_id);
  select * into i from public.warmth_mini_items where id = p_game for update;
  if i.state = 'done' then raise exception 'LINK_GONE: 這一局已經結束了'; end if;
  d := i.data; kind_ := d ->> 't'; r := coalesce((d ->> 'round')::integer, 0);
  mine := i.author = v_me or public.warmth_link__lead(i.room_id, v_me);
  perform set_config('warmth.host', 'on', true);

  if p_do in ('ask', 'guess', 'say') then
    if txt = '' or length(txt) > 300 then raise exception 'LINK_BAD: 寫 1 到 300 個字'; end if;
    perform public.warmth_link__safe(txt);
    if p_id is null then raise exception 'LINK_BAD: 少了編號'; end if;
    if exists (select from public.warmth_mini_items where id = p_id and author = v_me) then return public.warmth_link__mini_json(i, v_me); end if;   -- 重送同一則
    if p_do in ('ask', 'guess') then
      if kind_ not in ('soup', 'word') or d ->> 'by' <> 'me' then raise exception 'LINK_BAD: 這一局不能這樣問'; end if;
      if d ->> 'host' = me_ then raise exception 'LINK_BAD: 你是主持人，等大家問'; end if;
    elsif kind_ = 'spy' then
      if d ->> 'phase' <> 'say' then raise exception 'LINK_BAD: 現在不是描述的時候'; end if;
      if not (d -> 'play') ? me_ or (d -> 'out') ? me_ then raise exception 'LINK_FORBIDDEN: 你不在這一輪裡'; end if;
      if strpos(lower(txt), lower(i.vault -> 'words' ->> me_)) > 0 then raise exception 'LINK_BAD: 不能直接說出你的詞'; end if;
      if exists (select from public.warmth_mini_items x where x.parent = i.id and x.author = v_me and not x.gone and (x.data ->> 'r')::integer = r) then raise exception 'LINK_ALREADY: 這一輪你說過了'; end if;
    elsif kind_ <> 'talk' then raise exception 'LINK_BAD: 這一局不能這樣說'; end if;
    insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, body, data, rev, editor)
      values (p_id, i.room_id, 'host', 'turn', v_me, i.id, txt, jsonb_build_object('k', p_do, 'r', r), rev_, v_me);
    if kind_ = 'spy' and (select count(distinct x.author) from public.warmth_mini_items x where x.parent = i.id and not x.gone and (x.data ->> 'r')::integer = r) >= jsonb_array_length(d -> 'play') - jsonb_array_length(d -> 'out') then d := d || '{"phase":"vote","voted":[]}'; end if;

  elsif p_do = 'judge' then
    if d ->> 'by' <> 'me' or d ->> 'host' <> me_ then raise exception 'LINK_FORBIDDEN: 只有主持人可以回答'; end if;
    a := p_v ->> 'a'; if a not in ('yes', 'no', 'part', 'skip', 'hit') then raise exception 'LINK_BAD: 選一個回答'; end if;
    select * into t_ from public.warmth_mini_items where id = p_id and parent = i.id and kind = 'turn' and not gone for update;
    if t_.id is null then raise exception 'LINK_NOT_FOUND: 找不到這個問題'; end if;
    update public.warmth_mini_items set data = data || jsonb_strip_nulls(jsonb_build_object('a', a, 'say', nullif(public.warmth_link__line(txt, 80), ''))), rev = rev_, ver = ver + 1, changed = clock_timestamp() where id = t_.id;
    if a = 'hit' then d := d || jsonb_build_object('win', t_.author); i.state := 'done'; end if;

  elsif p_do = 'hint' then
    if kind_ not in ('soup', 'word') then raise exception 'LINK_BAD: 這一局沒有提示'; end if;
    if d ->> 'by' = 'me' and d ->> 'host' <> me_ then raise exception 'LINK_FORBIDDEN: 請主持人給提示'; end if;
    n := jsonb_array_length(d -> 'hints'); if n >= jsonb_array_length(i.vault -> 'hints') then raise exception 'LINK_LIMIT: 提示都給完了'; end if;
    d := d || jsonb_build_object('hints', (d -> 'hints') || (i.vault -> 'hints' -> n));

  elsif p_do in ('join', 'leave') then
    if kind_ <> 'spy' or d ->> 'phase' <> 'join' then raise exception 'LINK_BAD: 已經開始了，等下一局'; end if;
    if p_do = 'leave' then d := d || jsonb_build_object('play', (d -> 'play') - me_);
    elsif not (d -> 'play') ? me_ then
      if jsonb_array_length(d -> 'play') >= 12 then raise exception 'LINK_LIMIT: 最多 12 個人'; end if;
      d := d || jsonb_build_object('play', (d -> 'play') || to_jsonb(me_));
    end if;

  elsif p_do = 'start' then
    if kind_ <> 'spy' or d ->> 'phase' <> 'join' then raise exception 'LINK_BAD: 已經開始了'; end if;
    if not (d -> 'play') ? me_ and not mine then raise exception 'LINK_FORBIDDEN: 先加入再開始'; end if;
    live := array(select x::uuid from jsonb_array_elements_text(d -> 'play') x where exists (select from public.warmth_link_members where room_id = i.room_id and user_id = x::uuid));
    if cardinality(live) < 3 then raise exception 'LINK_BAD: 至少要 3 個人'; end if;
    pair := i.vault -> 'pair'; if random() < .5 then pair := jsonb_build_array(pair -> 1, pair -> 0); end if;
    a := live[1 + floor(random() * cardinality(live))::integer]::text;
    i.vault := i.vault || jsonb_build_object('spy', a, 'words', (select jsonb_object_agg(x, case when x::text = a then pair ->> 1 else pair ->> 0 end) from unnest(live) x));
    d := d || jsonb_build_object('phase', 'say', 'round', 1, 'play', to_jsonb(live));

  elsif p_do = 'vote' then
    if kind_ not in ('lies', 'spy') or d ->> 'phase' <> 'vote' then raise exception 'LINK_BAD: 現在不能投票'; end if;
    a := p_v ->> 'v';
    if kind_ = 'lies' then if a is null or a not in ('0', '1', '2') then raise exception 'LINK_BAD: 選一句'; end if;
    else
      if not (d -> 'play') ? me_ or (d -> 'out') ? me_ then raise exception 'LINK_FORBIDDEN: 你不在這一輪裡'; end if;
      if a is null or a = me_ or not (d -> 'play') ? a or (d -> 'out') ? a then raise exception 'LINK_BAD: 選一個還在場上的人'; end if;
    end if;
    insert into public.warmth_link_host_votes(game, round, pid, v) values (i.id, r, v_me, a) on conflict (game, round, pid) do update set v = excluded.v;
    if not (d -> 'voted') ? me_ then d := d || jsonb_build_object('voted', (d -> 'voted') || to_jsonb(me_)); end if;
    if kind_ = 'spy' and jsonb_array_length(d -> 'voted') >= jsonb_array_length(d -> 'play') - jsonb_array_length(d -> 'out') then i.data := d; i := public.warmth_link__host_count(i); d := i.data; end if;

  elsif p_do = 'show' then
    if kind_ <> 'lies' or d ->> 'phase' <> 'vote' then raise exception 'LINK_BAD: 還不能揭曉'; end if;
    if not (d -> 'voted') ? me_ then raise exception 'LINK_BAD: 先選一句再揭曉'; end if;
    pair := i.vault -> 'rounds' -> r;
    d := d || jsonb_build_object('phase', 'show', 'show', (d -> 'show') || jsonb_build_object('s', pair -> 's', 'lie', pair -> 'lie', 'why', pair -> 'why',
      'votes', (select coalesce(jsonb_object_agg(pid, v), '{}'::jsonb) from public.warmth_link_host_votes where game = i.id and round = r)));

  elsif p_do = 'next' then
    if kind_ = 'lies' and d ->> 'phase' = 'show' or kind_ = 'talk' then
      if r + 1 >= (d ->> 'rounds')::integer then i.state := 'done';
      elsif kind_ = 'talk' then d := d || jsonb_build_object('round', r + 1, 'now', i.vault -> 'qs' -> (r + 1));
      else d := d || jsonb_build_object('phase', 'vote', 'round', r + 1, 'now', i.vault -> 'rounds' -> (r + 1) -> 's', 'voted', '[]'::jsonb); end if;
    elsif kind_ = 'spy' and d ->> 'phase' in ('say', 'vote') then   -- 有人不在：開局的人可以先往下走
      if not mine then raise exception 'LINK_FORBIDDEN: 請開局的人往下走'; end if;
      if d ->> 'phase' = 'say' then
        if not exists (select from public.warmth_mini_items x where x.parent = i.id and not x.gone and (x.data ->> 'r')::integer = r) then raise exception 'LINK_BAD: 還沒有人描述'; end if;
        d := d || '{"phase":"vote","voted":[]}';
      else
        if jsonb_array_length(d -> 'voted') < 2 then raise exception 'LINK_BAD: 至少兩個人投了才能算'; end if;
        i.data := d; i := public.warmth_link__host_count(i); d := i.data;
      end if;
    else raise exception 'LINK_BAD: 現在不能往下走'; end if;

  elsif p_do = 'open' then
    if not mine and d ->> 'host' is distinct from me_ then raise exception 'LINK_FORBIDDEN: 請開局的人揭曉'; end if;
    i.state := 'done';
  else raise exception 'LINK_BAD: 沒有這個動作'; end if;

  if i.state = 'done' then
    d := d || jsonb_build_object('done', to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD'));
    if kind_ = 'lies' then   -- 每個人猜中幾題
      select coalesce(jsonb_object_agg(p, c), '{}'::jsonb) into score from (select v.key p, count(*) filter (where v.value = s.x ->> 'lie') c from jsonb_array_elements(d -> 'show') s(x), jsonb_each_text(s.x -> 'votes') v group by v.key) q;
      d := d || jsonb_build_object('score', score);
    end if;
  end if;
  update public.warmth_mini_items set data = d, vault = i.vault, state = i.state, rev = rev_, ver = ver + 1, changed = clock_timestamp(), editor = v_me where id = i.id returning * into i;
  perform set_config('warmth.host', '', true);
  perform public.warmth_link__mini_wake(i.room_id, v_me);
  return public.warmth_link__mini_json(i, v_me);
end $$;

/* ---------- 主持人：AI 的部分（只有 Edge Function 叫得到） ---------- */
-- 扣款保留好、題目也生成好之後才開局。p_game：{ t, lv, title, body, vault, max }；p_drop＝扣款沒有成立，把這一局收掉
create or replace function public.warmth_link__host_new(p_caller uuid, p_room uuid, p_id uuid, p_game jsonb default null, p_drop boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid; i public.warmth_mini_items; d jsonb;
begin
  select id into v_me from public.warmth_link_profiles where user_id = p_caller;
  if v_me is null then raise exception 'LINK_FORBIDDEN: 你不在這個聊天裡'; end if;
  if p_drop then
    select * into i from public.warmth_mini_items where id = p_id and app = 'host' and author = v_me;
    if i.id is not null then
      perform set_config('warmth.host', 'on', true);
      update public.warmth_mini_items set gone = true, rev = public.warmth_link__mini_rev(i.room_id), ver = ver + 1 where id = p_id;
      perform set_config('warmth.host', '', true); perform public.warmth_link__host_wake(i.room_id);
    end if;
    return jsonb_build_object('ok', true);
  end if;
  perform public.warmth_link__safe((p_game ->> 'title') || ' ' || (p_game ->> 'body') || ' ' || (p_game ->> 'vault'));
  d := public.warmth_link__host_first(p_game ->> 't', 'ai', v_me, p_game -> 'vault') || jsonb_build_object('lv', coalesce((p_game ->> 'lv')::integer, 2), 'max', (p_game ->> 'max')::integer, 'left', (p_game ->> 'max')::integer, 'ends', now() + interval '24 hours');
  i := public.warmth_link__host_make(v_me, p_room, p_id, p_game ->> 'title', p_game ->> 'body', d, p_game -> 'vault');
  return jsonb_build_object('ok', true, 'game', i.id, 'room', i.room_id);
end $$;

-- 問 AI 主持人一句：先記下來（大家馬上看到問題），扣一次回答，把謎底交給 Edge。同一個編號重送不會多扣
create or replace function public.warmth_link__host_turn(p_caller uuid, p_game uuid, p_id uuid, p_k text, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid; i public.warmth_mini_items; t_ public.warmth_mini_items; rev_ bigint; left_ integer; txt text := btrim(coalesce(p_text, ''));
begin
  select id into v_me from public.warmth_link_profiles where user_id = p_caller;
  select * into i from public.warmth_mini_items where id = p_game and app = 'host' and kind = 'game' and not gone;
  if i.id is null or not exists (select from public.warmth_link_members where room_id = i.room_id and user_id = v_me) then raise exception 'LINK_NOT_FOUND: 找不到這一局'; end if;
  perform public.warmth_link__mini_room(i.room_id, v_me, true);
  if not exists (select from public.warmth_link_ai_scopes where room_id = i.room_id and user_id = v_me and feature = 'host') then return jsonb_build_object('ok', false, 'why', 'consent'); end if;
  rev_ := public.warmth_link__mini_rev(i.room_id);
  select * into i from public.warmth_mini_items where id = p_game for update;
  if i.data ->> 'by' <> 'ai' then raise exception 'LINK_BAD: 這一局的主持人不是 AI'; end if;
  select * into t_ from public.warmth_mini_items where id = p_id for update;
  if t_.id is not null then
    if t_.author is distinct from v_me or t_.parent is distinct from i.id then raise exception 'LINK_BAD: 編號重複了'; end if;
    if not t_.gone and not (t_.data ? 'wait') then return jsonb_build_object('ok', true, 'done', true); end if;
    if not t_.gone and t_.changed > clock_timestamp() - interval '60 seconds' then return jsonb_build_object('ok', false, 'why', 'running'); end if;
  end if;
  if i.state = 'done' then raise exception 'LINK_GONE: 這一局已經結束了'; end if;
  if (i.data ->> 'ends')::timestamptz < now() then raise exception 'LINK_GONE: 這一局超過 24 小時了，揭曉後再開一局'; end if;
  left_ := (i.data ->> 'left')::integer;
  if t_.id is null or t_.gone then   -- 卡住重試的那一則，次數已經算過了
    if left_ <= 0 then raise exception 'LINK_LIMIT: 這一局的回答用完了，可以揭曉'; end if;
    perform public.warmth_link__hit(v_me, 'host_ai', 12, interval '1 minute', '問得太快了，等 AI 一下');
    left_ := left_ - 1;
  end if;
  if not ((i.data ->> 't' in ('soup', 'word') and p_k in ('ask', 'guess')) or (i.data ->> 't' = 'talk' and p_k = 'follow')) then raise exception 'LINK_BAD: 這一局不能這樣問'; end if;
  if p_k = 'follow' then txt := ''; elsif txt = '' or length(txt) > 200 then raise exception 'LINK_BAD: 寫 1 到 200 個字'; end if;
  perform public.warmth_link__safe(txt);
  perform set_config('warmth.host', 'on', true);
  insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, body, data, rev, editor)
    values (p_id, i.room_id, 'host', 'turn', v_me, i.id, txt, jsonb_build_object('k', p_k, 'r', coalesce((i.data ->> 'round')::integer, 0), 'wait', true), rev_, v_me)
    on conflict (id) do update set gone = false, body = excluded.body, data = excluded.data, rev = excluded.rev, changed = clock_timestamp();
  update public.warmth_mini_items set data = data || jsonb_build_object('left', left_), rev = rev_, ver = ver + 1 where id = i.id;
  perform set_config('warmth.host', '', true);
  perform public.warmth_link__host_wake(i.room_id);
  return jsonb_build_object('ok', true, 'room', i.room_id, 't', i.data ->> 't', 'lv', i.data -> 'lv', 'title', i.title, 'body', i.body, 'vault', i.vault, 'now', i.data -> 'now', 'text', txt, 'left', left_,
    -- 只給主持人看「同意了的人」在這一局、同意之後說過的話
    'log', (select coalesce(jsonb_agg(jsonb_build_object('by', public.warmth_link__name(x.author), 'k', x.data ->> 'k', 'text', x.body, 'a', x.data ->> 'a', 'say', x.data ->> 'say') order by x.rev), '[]'::jsonb) from (
      select y.* from public.warmth_mini_items y join public.warmth_link_ai_scopes s on s.room_id = y.room_id and s.user_id = y.author and s.feature = 'host' and y.made >= s.since
       where not public.warmth_link__is_blocked(v_me, y.author) and y.parent = i.id and y.id <> p_id and not y.gone and not y.data ? 'wait' and (i.data ->> 't' <> 'talk' or y.data ->> 'r' = coalesce(i.data ->> 'round', '0')) order by y.rev desc limit 16) x));
end $$;

-- AI 回答好了（或沒有回答成功：p_reply 是 null，那一則收掉、次數還回去）
create or replace function public.warmth_link__host_reply(p_caller uuid, p_turn uuid, p_reply jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid; t_ public.warmth_mini_items; rev_ bigint;
begin
  select id into v_me from public.warmth_link_profiles where user_id = p_caller;
  select * into t_ from public.warmth_mini_items where id = p_turn and app = 'host' and kind = 'turn' and author = v_me;
  if t_.id is null then return jsonb_build_object('ok', false); end if;
  rev_ := public.warmth_link__mini_rev(t_.room_id);
  select * into t_ from public.warmth_mini_items where id = p_turn for update;
  if t_.gone or not t_.data ? 'wait' then return jsonb_build_object('ok', false, 'late', true); end if;
  perform set_config('warmth.host', 'on', true);
  if p_reply is null then
    update public.warmth_mini_items set gone = true, rev = rev_, ver = ver + 1 where id = t_.id;
    update public.warmth_mini_items set data = data || jsonb_build_object('left', (data ->> 'left')::integer + 1), rev = rev_, ver = ver + 1 where id = t_.parent;
  else
    update public.warmth_mini_items set data = (data - 'wait') || jsonb_strip_nulls(jsonb_build_object('a', p_reply ->> 'a', 'say', nullif(public.warmth_link__line(p_reply ->> 'say', 160), ''), 'hit', p_reply -> 'hit')), rev = rev_, ver = ver + 1, changed = clock_timestamp() where id = t_.id;
    if (p_reply -> 'win') = 'true'::jsonb then
      update public.warmth_mini_items set state = 'done', data = data || jsonb_build_object('win', v_me, 'done', to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD')), rev = rev_, ver = ver + 1, changed = clock_timestamp() where id = t_.parent and state <> 'done';
    end if;
  end if;
  perform set_config('warmth.host', '', true);
  perform public.warmth_link__host_wake(t_.room_id);
  return jsonb_build_object('ok', true);
end $$;

/* ---------- 原創題庫（全部自己寫的；真假話是查得到的常識） ---------- */
insert into public.warmth_link_host_bank(id, t, title, body, vault) values
('soup-01','soup','沒有寄出的信','老先生每週三寄一封信，信上的地址並不存在。郵差每一次都認真收下。','{"truth":"信是寫給過世的妻子，地址是兩人以前住的房子，早就拆掉了。第一封信曾被退回，郵差看見老先生拆開自己的信時難過的樣子。從此他把信收進郵局的盒子，每年除夕還一張沒有署名的明信片。","keys":["收信的人已經過世","地址是拆掉的老家","郵差不想讓他再收到退信"],"hints":["地址以前是真的","郵差曾經把信退回去過","收信的人是他的太太"]}'),
('soup-02','soup','七樓的燈','她總是最晚下班。離開之前，她會把七樓所有的燈打開。','{"truth":"媽媽住在公司對面的醫院，窗戶正對七樓。燈全部亮起來，是在告訴媽媽：我下班了，現在走過去。","keys":["燈是給對面的人看的","媽媽在對面住院","燈亮代表她要過去了"],"hints":["跟工作沒有關係","有人在等這個燈","對面那棟是醫院"]}'),
('soup-03','soup','只賣半個','麵包店每天剩下最後一個麵包時，老闆只肯賣半個。奇怪的是，門口開始有人排隊買那半個。','{"truth":"有位老太太買不起一整個，也不肯收免費的。老闆就說店裡的規矩是最後一個只賣半個、半價。知道的客人也來買半個，好讓她不覺得自己特別。","keys":["規矩是為了一個人編的","老太太買不起又不收免費的","其他客人是來陪她的"],"hints":["半個比較好賣不是原因","規矩是為了某一個人","排隊的人其實都買得起整個"]}'),
('soup-04','soup','安靜的冠軍','校隊贏了決賽，全場沒有一點歡呼聲，選手卻笑得很開心。','{"truth":"這是啟聰學校的比賽。觀眾舉起雙手在空中搖動，那就是他們的掌聲。","keys":["學校是啟聰學校","觀眾用手勢鼓掌"],"hints":["觀眾都很高興","大家有做一個動作","他們聽不見"]}'),
('soup-05','soup','借不走的書','圖書館有一本書，十年來沒有人借走，卻是全館翻得最舊的一本。','{"truth":"那是館員放的空白本子，書背上貼了限館內閱覽。來的人在裡面留言，下一個人接著回，十年就這樣寫滿了。","keys":["書本來是空白的","大家在上面留言","規定不能借出去"],"hints":["它沒有作者","來的人不只是讀它","一開始每一頁都是空的"]}'),
('soup-06','soup','快十分鐘的鐘','餐館牆上的鐘永遠快十分鐘，老闆從不讓人調準。','{"truth":"最後一班公車就在店門口。曾有客人忘了時間，走夜路受了傷。老闆把鐘調快，讓大家都趕得上車。","keys":["為了讓客人早點離開","跟末班車有關","以前有人錯過車受傷"],"hints":["老闆不是想早點打烊","跟門口的東西有關","以前發生過一件事"]}'),
('soup-07','soup','背影合照','攝影師替全村拍合照，每個人都背對鏡頭。大家卻說這是最好的一張。','{"truth":"村子要蓋水庫，明天大家就得搬走。拍照的時候，所有人不約而同轉過身，再看一次自己的家。","keys":["村子要消失了","大家轉身看自己的家"],"hints":["攝影師本來要拍正面","大家同時在看一樣東西","那是他們在這裡的最後一天"]}'),
('soup-08','soup','三下腳步聲','她一個人住。每天晚上，要聽見樓上三下腳步聲，她才睡得著。','{"truth":"樓上住著獨居的老奶奶。她們約好，睡前踏三下代表今天平安；沒聽見，她就上樓看看。","keys":["腳步聲是約好的暗號","樓上的人獨居","代表平安"],"hints":["她認識樓上的人","三下是故意的","沒有聲音她會上樓"]}'),
('soup-09','soup','退回的禮物','他收到禮物，沒有拆就退了回去。送禮的人高興得哭了。','{"truth":"他在很遠的地方工作，好幾年沒回家。出門前說好：哪天把禮物原封不動退回來，就代表我要回去，當面拆。","keys":["兩個人早就約好","退回代表要回家"],"hints":["他很喜歡送禮的人","退回是一個訊號","他們很久沒見面了"]}'),
('soup-10','soup','晴天的傘','有一家店，只在晴天把傘放到門口借人；一下雨，傘就全部收起來。','{"truth":"對面公車站的頂棚是透明的，擋雨不擋太陽。老人家在那裡等車會中暑，老闆的傘是借來遮陽的。","keys":["傘是用來遮太陽的","給對面等公車的人","公車站擋得住雨"],"hints":["傘沒有壞","借的人不會走太遠","想想對面的公車站"]}'),
('word-01','word','每天都看得到','它一直跟著你，卻從來不說話。','{"answer":"影子","alias":["人影"],"hints":["中午的時候最短","關燈就不見了","兩個字"]}'),
('word-02','word','書桌上','越用越小，越小越捨不得丟。','{"answer":"橡皮擦","alias":["擦子","橡皮"],"hints":["它專門處理錯誤","用完會留下屑屑","三個字"]}'),
('word-03','word','出門會用到','不用的時候很重，要用的時候常常不在身邊。','{"answer":"雨傘","alias":["傘"],"hints":["很容易忘在別的地方","它會開也會收","跟天氣有關"]}'),
('word-04','word','一個地方','很多人在這裡說再見，也有很多人在這裡等。','{"answer":"月台","alias":["火車月台","站台"],"hints":["這裡有一條不能跨過的線","時間到了大家一起動","在車站裡"]}'),
('word-05','word','看不見的東西','你先開口，它才會回答，而且只會說你說過的話。','{"answer":"回音","alias":["回聲"],"hints":["在山谷裡比較容易遇到","它總是慢一點","跟聲音有關"]}'),
('word-06','word','小小的','背面黏黏的，出過很多趟遠門。','{"answer":"郵票","alias":[],"hints":["有人專門收集它","它有鋸齒邊","貼在信封上"]}'),
('word-07','word','家裡','半夜打開它的門，通常是想找點什麼。','{"answer":"冰箱","alias":[],"hints":["門一開燈就亮","它一直在小聲嗡嗡","在廚房"]}'),
('word-08','word','辦公室與家','寫滿了要記得的事，最後卻常被忘記。','{"answer":"便利貼","alias":["便條紙","便條"],"hints":["常常是黃色的","可以撕下來再貼","會黏在螢幕邊"]}'),
('word-09','word','每天碰得到','你一天有三分之一的時間靠著它，卻很少看它。','{"answer":"枕頭","alias":[],"hints":["軟的","它知道你的夢話","在床上"]}'),
('word-10','word','口袋裡','它自己走不遠，卻能讓你回家。','{"answer":"鑰匙","alias":["鎖匙"],"hints":["掉了會很慌","它跟另一樣東西成對","金屬做的"]}'),
('lies-01','lies','動物','三句裡有一句是假的。','{"rounds":[{"s":["章魚有三顆心臟","海獺睡覺時會牽著同伴的手","北極熊的皮膚是白色的"],"lie":2,"why":"毛看起來是白的，底下的皮膚是黑色。"},{"s":["長頸鹿的頸椎比人多很多塊","袋熊的便便是方塊形的","烏鴉認得人的臉"],"lie":0,"why":"長頸鹿和人一樣，頸椎都是七塊，只是每一塊都很長。"},{"s":["蝴蝶用腳嚐味道","金魚的記憶只有三秒","鯊魚身上沒有硬骨頭"],"lie":1,"why":"實驗裡的金魚可以記住好幾個月前學過的事。"},{"s":["企鵝有膝蓋","樹懶大約一週才下樹上一次廁所","蜘蛛是一種昆蟲"],"lie":2,"why":"蜘蛛有八隻腳，屬於蛛形綱。"}]}'),
('lies-02','lies','食物','三句裡有一句是假的。','{"rounds":[{"s":["蜂蜜放很多年也不太會壞","香蕉在植物學上算漿果","花生是長在樹上的堅果"],"lie":2,"why":"花生是豆科，果莢長在土裡。"},{"s":["辣是舌頭嚐到的一種味道","草莓表面的小點其實是果實","番茄在植物學上是水果"],"lie":0,"why":"辣是痛和熱的感覺，不是味覺。"},{"s":["蘋果放進水裡會浮起來","抹茶和紅茶來自同一種植物","冷凍蔬菜幾乎沒有營養"],"lie":2,"why":"採收後很快急凍，養分大多留得住。"},{"s":["新鮮鳳梨能讓肉變軟","白巧克力裡有可可粉","小黃瓜有九成以上是水"],"lie":1,"why":"白巧克力用的是可可脂，沒有可可粉，所以是白的。"}]}'),
('lies-03','lies','天空與地球','三句裡有一句是假的。','{"rounds":[{"s":["金星自轉一圈比繞太陽一圈還久","站在月球上看得見長城","太陽佔了太陽系九成九以上的質量"],"lie":1,"why":"從月球看，長城細得看不見。"},{"s":["夏天比較熱，是因為地球離太陽比較近","閃電的溫度比太陽表面高","土星的平均密度比水小"],"lie":0,"why":"季節來自地軸傾斜。北半球的夏天，地球其實離太陽比較遠。"},{"s":["南極是地球上最大的沙漠","一朵普通的積雲有幾百公噸重","聲音在水裡跑得比在空氣裡慢"],"lie":2,"why":"聲音在水裡大約快四倍。"},{"s":["國際太空站一天繞地球大約十六圈","月亮自己會發光","彩虹其實可以是完整的圓"],"lie":1,"why":"月光是反射的太陽光。"}]}'),
('spy-01','spy','誰是臥底','','{"pair":["牛奶","豆漿"]}'),('spy-02','spy','誰是臥底','','{"pair":["火車","高鐵"]}'),('spy-03','spy','誰是臥底','','{"pair":["相簿","日記本"]}'),
('spy-04','spy','誰是臥底','','{"pair":["雨傘","雨衣"]}'),('spy-05','spy','誰是臥底','','{"pair":["枕頭","棉被"]}'),('spy-06','spy','誰是臥底','','{"pair":["鋼筆","毛筆"]}'),
('spy-07','spy','誰是臥底','','{"pair":["電影院","劇場"]}'),('spy-08','spy','誰是臥底','','{"pair":["泡麵","拉麵"]}'),('spy-09','spy','誰是臥底','','{"pair":["手錶","鬧鐘"]}'),
('spy-10','spy','誰是臥底','','{"pair":["月亮","路燈"]}'),('spy-11','spy','誰是臥底','','{"pair":["便利商店","超市"]}'),('spy-12','spy','誰是臥底','','{"pair":["貓","狐狸"]}'),
('talk-01','talk','最近的生活','不用想太久，第一個想到的就好。','{"qs":["這星期最放鬆的十分鐘是什麼時候？","最近常聽的一首歌？","手機裡最新的一張照片拍了什麼？","最近學會的一件小事？","有什麼事一直拖著還沒做？","下星期最期待什麼？"]}'),
('talk-02','talk','小時候','慢慢說，細節越小越好。','{"qs":["小時候覺得最好吃的東西？","那時候最怕什麼？","放學後都在做什麼？","收藏過什麼奇怪的東西？","曾經堅持相信、後來發現不是真的事？","想跟十歲的自己說一句什麼？"]}'),
('talk-03','talk','如果','沒有正確答案。','{"qs":["如果每天多出一小時，你會拿來做什麼？","如果只能留下三樣東西，會是哪三樣？","如果可以搬去任何地方住一年？","如果能馬上學會一種樂器？","如果今天不用擔心錢？","如果我們一起開一家店，賣什麼？"]}'),
('talk-04','talk','喜歡的作品','小心劇透，沒看過的人先說一聲。','{"qs":["最想忘記劇情、重看一次的作品？","哪個角色最像你？","哪一首主題曲一聽就會想起什麼？","大家都說好、你卻看不下去的？","想推薦給在場某個人的一部？","最想住進去的作品世界？"]}'),
('talk-05','talk','一起出門','說不定真的會去。','{"qs":["想在哪個季節出門？","海邊、山上還是城市？","誰負責查路、誰負責拍照？","旅行一定要帶的東西？","最能接受的早起時間？","選一個大家最近就能去的地方。"]}'),
('talk-06','talk','平常沒說的','想跳過就跳過。','{"qs":["最近被誰照顧到了？","什麼話你聽到會很開心？","累的時候希望別人怎麼對你？","有什麼事想謝謝在場的人？","最近對自己滿意的一點？","希望半年後我們還在做什麼？"]}')
on conflict (id) do update set t = excluded.t, title = excluded.title, body = excluded.body, vault = excluded.vault;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_ai_uses', 'warmth_link_host_bank', 'warmth_link_host_votes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__ai_gate', 'warmth_link__ai_items', 'warmth_link__circle_lines', 'warmth_link__ai_text', 'warmth_link__ai_read', 'warmth_link_ai_read', 'warmth_link__ai_used',
    'warmth_link_ai_view', 'warmth_link_ai_history', 'warmth_link__card_consent', 'warmth_link__card_digest', 'warmth_link__export_ai',
    'warmth_link__host_guard', 'warmth_link__host_wake', 'warmth_link__host_make', 'warmth_link__host_first', 'warmth_link_host_deal',
    'warmth_link_host_mine', 'warmth_link__host_count', 'warmth_link_host_do', 'warmth_link__host_new', 'warmth_link__host_turn',
    'warmth_link__host_reply']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.proname = any (array['warmth_link__ai_gate', 'warmth_link__ai_read', 'warmth_link__ai_text', 'warmth_link__ai_used', 'warmth_link__host_new', 'warmth_link__host_turn',
    'warmth_link__host_reply']) then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

-- 真人好友：帳號安全、AI 權限中心、登入裝置、檢舉處理、資料匯出。
-- 每件事都由伺服器判斷；畫面只負責顯示。可以重複執行。
-- · 兩步驟驗證：開了的帳號，只輸入密碼的登入（aal1）碰不到任何好友功能。
-- · 登入裝置：從別台登出後，那台手上還沒過期的權杖立刻失效，不用等一小時。
-- · 檢舉處理：警告、暫停發言、不公開、停用；結果寄給雙方。
begin;
set local lock_timeout = '5s';

/* ---------- 資料 ---------- */
create table if not exists public.warmth_link_holds (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  level text not null check (level in ('warn', 'mute', 'hide', 'stop')),
  until timestamptz,                       -- null＝沒有期限
  reason text not null default '' check (char_length(reason) <= 200),
  at timestamptz not null default now(),
  lifted_at timestamptz);
create index if not exists warmth_link_holds_live on public.warmth_link_holds(user_id) where lifted_at is null;

create table if not exists public.warmth_link_letters (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null check (kind in ('report', 'removed', 'hold', 'lift')),
  title text not null check (char_length(title) <= 40),
  body text not null default '' check (char_length(body) <= 400),
  at timestamptz not null default now(),
  read_at timestamptz);
create index if not exists warmth_link_letters_mine on public.warmth_link_letters(user_id, id desc);

-- 不公開（註銷等待中、或被管理員設成不公開）：記住本人原本的選擇，解除時還原
create table if not exists public.warmth_link_quiet (
  user_id uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  why text[] not null default '{}',
  searchable boolean not null, requests_on boolean not null,
  at timestamptz not null default now());

-- 自己退出過的群：30 天內退出兩次，別人就不能再直接拉回去（手滑退出一次還能請朋友拉回來）
create table if not exists public.warmth_link_left (
  room_id uuid not null, user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  n integer not null default 1, at timestamptz not null default now(), primary key (room_id, user_id));

alter table public.warmth_link_ai_uses add column if not exists n integer;
alter table public.warmth_friend_reports add column if not exists state text not null default 'open';
alter table public.warmth_friend_reports add column if not exists done_at timestamptz;
alter table public.warmth_link_party_reports add column if not exists state text not null default 'open';
alter table public.warmth_link_party_reports add column if not exists done_at timestamptz;
create index if not exists warmth_friend_reports_open on public.warmth_friend_reports(created_at) where state = 'open';

/* ---------- 登入是不是還算數 ---------- */
-- null＝可以；second＝還差第二步；gone＝這台已經被登出
create or replace function public.warmth_link__gate() returns text
language plpgsql stable security definer set search_path = '' as $$
declare c jsonb; u uuid := auth.uid(); yes boolean;
begin
  begin c := nullif(current_setting('request.jwt.claims', true), '')::jsonb; exception when others then return null; end;
  if c is null or u is null then return null; end if;
  if c ->> 'session_id' ~ '^[0-9a-f-]{36}$' and to_regclass('auth.sessions') is not null then
    begin
      execute 'select exists (select from auth.sessions where id = $1 and user_id = $2)' into yes using (c ->> 'session_id')::uuid, u;
      if not yes then return 'gone'; end if;
    exception when insufficient_privilege or undefined_column then null;   -- 平台不讓讀：維持原本的一小時過期
    end;
  end if;
  if c ->> 'aal' = 'aal1' and to_regclass('auth.mfa_factors') is not null then
    begin
      execute 'select exists (select from auth.mfa_factors where user_id = $1 and status::text = ''verified'')' into yes using u;
      if yes then return 'second'; end if;
    exception when insufficient_privilege or undefined_column then null;
    end;
  end if;
  return null;
end $$;

create or replace function public.warmth_link__uid() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := auth.uid(); g text;
begin
  if v is null then raise exception 'LINK_AUTH: 請先登入雲端帳號'; end if;
  g := public.warmth_link__gate();
  if g = 'gone' then raise exception 'LINK_AUTH: 這台裝置已登出，請重新登入'; end if;
  if g = 'second' then raise exception 'LINK_SECOND: 還差一步，請完成兩步驟驗證'; end if;
  return v;
end $$;

/* ---------- 停權 ---------- */
create or replace function public.warmth_link__held(p uuid, p_level text) returns timestamptz
language sql stable security definer set search_path = '' as $$
  -- 還在期限內就回到期日；沒有期限回 infinity；沒有就 null
  select max(coalesce(until, 'infinity')) from public.warmth_link_holds
   where user_id = p and lifted_at is null and level = p_level and (until is null or until > now())
$$;

-- 停用的人仍要能看原因、匯出資料、註銷：這幾個功能用這一個
create or replace function public.warmth_link__self_id() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid;
begin
  select id into v from public.warmth_link_profiles where user_id = public.warmth_link__uid();
  if v is null then raise exception 'LINK_NO_PROFILE: 先打開通訊錄，就能開始加好友'; end if;
  return v;
end $$;

create or replace function public.warmth_link__until(p timestamptz) returns text
language sql stable set search_path = '' as $$
  select case when p = 'infinity' then '' else '，至 ' || to_char(p at time zone 'Asia/Taipei', 'FMMM 月 FMDD 日 HH24:MI') end
$$;

create or replace function public.warmth_link__me() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := public.warmth_link__self_id(); t timestamptz := public.warmth_link__held(v, 'stop');
begin
  -- 匯出自己的資料（warmth_link_export_read）時照樣可以讀；這個記號只有資料庫自己設得到
  if t is not null and coalesce(current_setting('warmth.takeout', true), '') <> '1' then raise exception 'LINK_HELD: 好友功能已停用%', public.warmth_link__until(t); end if;
  return v;
end $$;

-- 暫停發言：不管從哪個功能送出，寫進資料表之前都擋下來。停用的人：排好的訊息、設好的自動化也不再替他說話
create or replace function public.warmth_link__hush() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who uuid; t timestamptz; auto boolean := coalesce(current_setting('warmth.flow', true), '') = 'on';
begin
  if not exists (select from public.warmth_link_holds where lifted_at is null and level in ('mute', 'stop') and (until is null or until > now())) then return new; end if;
  execute format('select ($1).%I', tg_argv[0]) into who using new;
  if tg_table_name = 'warmth_link_messages' then
    if new.kind = 'system' and new.meta -> 'auto' is distinct from 'true'::jsonb then return new; end if;   -- 自動化的提醒是他寫的字
  -- 別人的動作替他多寫的一筆（朋友做完重複待辦，自動排下一次）不算他發言，更不能因為他被暫停就害別人做不了
  elsif not auto and (pg_trigger_depth() > 1 or who is distinct from public.warmth_link_my_pid()) then return new; end if;
  t := public.warmth_link__held(who, 'mute');
  if t is not null then
    if auto then raise exception 'LINK_HELD: 這次沒有執行'; end if;   -- 執行紀錄整個聊天室都看得到，不說是誰被處分
    raise exception 'LINK_HELD: 暫停發言中%', public.warmth_link__until(t);
  end if;
  t := public.warmth_link__held(who, 'stop');
  if t is not null then
    if auto then raise exception 'LINK_HELD: 這次沒有執行'; end if;
    raise exception 'LINK_HELD: 好友功能已停用%', public.warmth_link__until(t);
  end if;
  return new;
end $$;

-- 有沒有寫下新的字。清空、拿掉、照抄原本就有的都不算；整包的資料（jsonb）裡，代號、編號、顏色、時間、表情也不算；花體、圈圈、方塊、點字的字母算字
create or replace function public.warmth_link__wrote(n jsonb, o jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when n is null or n = 'null'::jsonb or n is not distinct from o then false
    when jsonb_typeof(n) = 'string' then btrim(n #>> '{}', E' \n\r\t') <> ''
    else exists (
      select from (
        select v #>> '{}' s from jsonb_path_query(n, 'strict $.**') v where jsonb_typeof(v) = 'string' and v #>> '{}' !~ '^([a-z0-9_.:#-]{1,24}|#[0-9a-fA-F]{3,8}|[0-9a-fA-F-]{36}|[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(Z|[+-][0-9:]+)?)$'
        union all select v #>> '{}' from jsonb_path_query(n, 'strict $.** ? (@.type() == "object").keyvalue() ? (@.key like_regex "^(v|a|q|tx|text|title|name|note|line|say)$").value') v where jsonb_typeof(v) = 'string' and v #>> '{}' !~ '^#[0-9a-fA-F]{3,8}$'
      ) x where s ~ '[0-9A-Za-z\u00C0-\u1FFF\u2070-\u209C\u2100-\u218B\u2460-\u24FF\u2800-\u28FF\u2C00-\uD7FF\uF900-\uFDFF\uFE70-\uFEFC\uFF10-\uFFDC\U00010000-\U0001EFFF\U0001F100-\U0001F1E5\U00020000-\U0003FFFF]'
        and s not in (select v #>> '{}' from jsonb_path_query(coalesce(o, 'null'), 'strict $.**') v where jsonb_typeof(v) = 'string')) end
$$;
-- 換上新的圖片、聲音、檔案也是說話：原本沒有的編號，而且真的指到一個檔案
create or replace function public.warmth_link__new_file(n jsonb, o jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select n is distinct from o and exists (
    select from (select distinct case when s ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then s::uuid end u from (select v #>> '{}' s from jsonb_path_query(n, 'strict $.**') v where jsonb_typeof(v) = 'string') a) b
     where u is not null and u::text not in (select lower(v #>> '{}') from jsonb_path_query(coalesce(o, 'null'), 'strict $.**') v where jsonb_typeof(v) = 'string')
       and (exists (select from public.warmth_link_media where id = u) or exists (select from public.warmth_mini_blobs where id = u) or exists (select from public.warmth_mini_files where id = u)))
$$;
-- 暫停發言的另一半：把舊的內容改掉、換名字、換圖、改簽名和群介紹，一樣是說話。只看現在動手的人。清空、收回、刪除、勾選、投票、退出都不擋
create or replace function public.warmth_link__hush_text() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t timestamptz; n jsonb; o jsonb := '{}'; k text; w constant text[] := array['me', 'private', 'link', 'picked', 'tags', 'except', 'friends', 'all', 'public'];   -- 看得到的人由少到多
begin
  if auth.uid() is null or not exists (select from public.warmth_link_holds where lifted_at is null and level = 'mute' and (until is null or until > now())) then return new; end if;
  t := public.warmth_link__held(public.warmth_link_my_pid(), 'mute');
  if t is null then return new; end if;
  n := to_jsonb(new);
  if tg_op = 'UPDATE' then o := to_jsonb(old);
  elsif n ? 'id' then execute format('select to_jsonb(x) from %s x where x.id = ($1).id', tg_relid::regclass) into o using new; end if;   -- 「有就改、沒有就新增」的存法，跟原本那一份比：不然連停止分享、改成只有自己看都按不了
  -- 小程式、動態：自己寫的、處分之前就刪掉的，現在放回來等於再發一次；處分之後才刪的（按錯了）照樣能復原。勾完重複的待辦、系統補出來的下一次不算
  if pg_trigger_depth() = 1 and o -> 'gone' = 'true'::jsonb and n -> 'gone' = 'false'::jsonb and coalesce(n ->> 'author', n ->> 'owner') = public.warmth_link_my_pid()::text and coalesce(o ->> 'changed', o ->> 'gone_at')::timestamptz < (select min(at) from public.warmth_link_holds where user_id = public.warmth_link_my_pid() and lifted_at is null and level = 'mute' and (until is null or until > now())) then
    raise exception 'LINK_HELD: 暫停發言中%', public.warmth_link__until(t); end if;
  if tg_op = 'INSERT' and (pg_trigger_depth() > 1 or n ->> 'kind' in ('owner', 'admin', 'host', 'maker', 'member')) then return new; end if;   -- 系統自己補的：下一次的待辦、群裡內建的身分組
  -- 本來只有自己（或只有幾個人）看得到的，打開給更多人看也是說話：不然先存好、被暫停之後再打開，照樣講得出來。收起來、縮小範圍不擋
  if array_position(w, n ->> 'see') > array_position(w, o ->> 'see') or o ->> 'see' in ('picked', 'tags') and n ->> 'see' in ('picked', 'tags') and not o -> 'see_ids' @> (n -> 'see_ids') or o ->> 'see' = 'except' and n ->> 'see' = 'except' and not n -> 'see_ids' @> (o -> 'see_ids')
    or o -> 'shared' = 'false' and n -> 'shared' = 'true' or o -> 'share' = 'false' and n -> 'share' = 'true' or o -> 'live' = 'false' and n -> 'live' = 'true' then o := null; end if;
  if tg_table_name = 'cuts' then select jsonb_object_agg(x, o) into o from unnest(tg_argv) x;   -- 共同剪接：把目前的版本搬進提案、搬進同步草稿，不是寫新的字
  elsif tg_table_name = 'warmth_link_homes' then   -- 主頁每一塊各自選誰看得到：給所有人看的跟原本給所有人看的比，其他的跟原本別人看得到的比；只給自己看的不算
    foreach k in array array['$.pub.mods[*] ? (@.see == "all")', '$.pub.mods[*] ? (@.see != "me")'] loop
      n := jsonb_set(n, array[k], jsonb_path_query_array(n, k::jsonpath)); o := jsonb_set(coalesce(o, '{}'), array[k], jsonb_path_query_array(coalesce(o, '{}'), k::jsonpath));
      if public.warmth_link__wrote(n -> k, o -> k) or public.warmth_link__new_file(n -> k, o -> k) then raise exception 'LINK_HELD: 暫停發言中%', public.warmth_link__until(t); end if;
    end loop;
    n := n #- '{pub,mods}';
  end if;
  foreach k in array tg_argv loop
    continue when k = 'see';
    -- 派對裡出的題、畫的畫（連同畫的題目）：畫裡的字沒辦法比對，畫了就算。輪到他就照「沒有出題」「沒有畫」處理，別人照常玩
    if tg_table_name like 'warmth\_link\_party\_%' and (k in ('choices', 'draw', 'body') and jsonb_typeof(n -> k) in ('array', 'object') and n -> k is distinct from o -> k or n ->> 'kind' in ('draw', 'frame', 'panel'))
      or public.warmth_link__wrote(n -> k, o -> k) or public.warmth_link__new_file(n -> k, o -> k) then raise exception 'LINK_HELD: 暫停發言中%', public.warmth_link__until(t); end if;
  end loop;
  return new;
end $$;
-- 以後加了別人看得到文字的表，要加進下面兩份清單：第一份＝新增時看作者，第二份＝看有沒有寫下新的字、換上新的圖（空的欄位＝新增和修改都看，u＝只看修改，i＝只看新增）
do $$ declare r record; c text;
begin
  for r in select tgname, tgrelid::regclass::text t from pg_catalog.pg_trigger where not tgisinternal and tgfoid in ('public.warmth_link__hush()'::regprocedure, 'public.warmth_link__hush_text()'::regprocedure) loop
    execute format('drop trigger %I on %s', r.tgname, r.t);
  end loop;
  for r in select * from (values
    ('public.warmth_link_messages', 'sender_id', ''), ('public.warmth_link_requests', 'from_id', ''), ('public.warmth_link_request_notes', 'sender', ''), ('public.warmth_link_moments', 'owner', ''), ('public.warmth_link_moment_comments', 'pid', ''),
    ('public.warmth_link_asks', 'sender', ''), ('public.warmth_group_topics', 'author', ''), ('public.warmth_group_replies', 'author', ''), ('public.warmth_group_news', 'author', ''), ('public.warmth_mini_items', 'author', ''), ('public.warmth_draw_ink', 'author', ''),
    ('public.warmth_link_home_notes', 'who', ''), ('warmth_studio_private.takes', 'author', ''), ('warmth_studio_private.edits', 'proposer', ''),
    ('warmth_table_private.ledger', 'actor', $w$new.op in ('say', 'narrate', 'act', 'npc', 'card', 'checkpoint', 'finish')$w$)) x(t, who, cond) where to_regclass(x.t) is not null loop
    execute format('create trigger warmth_link_hush before insert on %s for each row %s execute function public.warmth_link__hush(%L)', r.t, case when r.cond <> '' then 'when (' || r.cond || ')' else '' end, r.who);
  end loop;
  for r in select * from (values
    ('public.warmth_link_messages', 'u', array['body'], ''), ('public.warmth_link_requests', 'u', array['note', 'answer'], ''), ('public.warmth_link_moments', 'u', array['body', 'data', 'media', 'see', 'gone'], ''), ('public.warmth_link_asks', 'u', array['answer'], ''),
    ('public.warmth_group_topics', 'u', array['title', 'body', 'tag', 'photos'], ''), ('public.warmth_group_replies', 'u', array['body', 'photos'], ''), ('public.warmth_group_news', 'u', array['title', 'body'], ''),
    ('public.warmth_mini_items', 'u', array['title', 'body', 'data', 'vault', 'gone'], 'not new.gone'), ('public.warmth_mini_marks', '', array['value'], ''), ('public.warmth_mini_programs', '', array['html', 'note'], ''), ('public.warmth_mini_apps', '', array['config'], ''),
    ('public.warmth_link_profiles', 'u', array['nickname', 'handle', 'sign', 'avatar', 'mood', 'ask'], ''), ('public.warmth_link_rooms', '', array['name', 'topic', 'tags', 'avatar'], ''), ('public.warmth_link_members', 'u', array['nick'], ''),
    ('public.warmth_groups', '', array['about', 'hello', 'rules', 'questions', 'bot'], ''), ('public.warmth_group_roles', '', array['name'], ''), ('public.warmth_group_plans', '', array['title'], ''), ('public.warmth_group_joins', '', array['note', 'answers'], ''), ('public.warmth_group_mutes', '', array['why'], ''),
    ('public.warmth_link_boxes', '', array['title', 'live'], ''), ('public.warmth_link_joints', '', array['body'], ''), ('public.warmth_link_joint_people', '', array['body', 'media'], ''), ('public.warmth_link_match_seats', '', array['lines'], ''),
    ('public.warmth_link_cards', '', array['title', 'data', 'look'], ''), ('public.warmth_link_card_sheets', '', array['title', 'items'], ''), ('public.warmth_link_card_fills', '', array['answers'], ''), ('public.warmth_link_card_swaps', '', array['note'], ''), ('public.warmth_link_card_now', '', array['items'], ''),
    ('public.warmth_link_days', '', array['title', 'body'], 'new.shared'), ('public.warmth_link_pairs', '', array['want'], ''), ('public.warmth_link_gifts', '', array['note', 'thanks'], ''), ('public.warmth_link_guests', '', array['name', 'avatar'], ''),
    ('public.warmth_link_themes', '', array['name', 'note'], ''), ('public.warmth_link_sticker_packs', '', array['name'], ''), ('public.warmth_link_stickers', '', array['name'], ''), ('public.warmth_link_homes', '', array['pub', 'see'], ''), ('public.warmth_link_works', '', array['title', 'body', 'link', 'tags', 'media'], ''), ('public.warmth_link_home_notes', 'u', array['back'], ''),
    ('public.warmth_link_party_rooms', '', array['cfg'], ''), ('public.warmth_link_party_chat', 'i', array['txt'], 'new.seat is not null'), ('public.warmth_link_party_drafts', '', array['txt', 'draw'], ''), ('public.warmth_link_party_pages', 'i', array['txt', 'draw'], 'not new.auto'),
    ('public.warmth_link_party_turns', 'u', array['choices'], ''), ('public.warmth_link_party_ops', 'i', array['body'], ''),
    ('public.warmth_link_party_seats', '', array['ai'], 'new.ai is not null'), ('public.warmth_link_party_fx', 'i', array['v'], $w$new.kind = 'comment'$w$),
    ('warmth_air_private.shows', '', array['title'], ''), ('warmth_air_private.entries', 'i', array['words', 'artist', 'track'], ''),
    ('warmth_table_private.games', '', array['title'], ''), ('warmth_table_private.pawns', '', array['name', 'career'], ''), ('warmth_table_private.saves', '', array['caption'], ''), ('warmth_studio_private.projects', 'i', array['title', 'body'], ''), ('warmth_studio_private.cuts', 'u', array['proposal', 'live'], '')
  ) x(t, ev, cols, cond) where to_regclass(x.t) is not null loop
    foreach c in array r.cols loop
      if not exists (select from pg_catalog.pg_attribute where attrelid = to_regclass(r.t) and attname = c and not attisdropped) then raise exception '暫停發言的清單寫錯了：% 沒有 %', r.t, c; end if;
    end loop;
    select string_agg(quote_ident(x), ', ') into c from unnest(r.cols) x;
    execute format('create trigger warmth_link_hush_text before %s on %s for each row %s execute function public.warmth_link__hush_text(%s)',
      case r.ev when 'i' then 'insert' when 'u' then 'update of ' || c else 'insert or update of ' || c end, r.t, case when r.cond <> '' then 'when (' || r.cond || ')' else '' end, (select string_agg(quote_literal(x), ', ') from unnest(r.cols) x));
  end loop;
end $$;

/* ---------- 不公開 ---------- */
create or replace function public.warmth_link__quiet_set(p uuid, p_why text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.warmth_link_quiet;
begin
  if p is null then return; end if;
  perform 1 from public.warmth_link_profiles where id = p for no key update;   -- 不用 for update：好友正在傳訊息給他時會互相等
  if p_on then
    insert into public.warmth_link_quiet(user_id, why, searchable, requests_on) select id, array[p_why], searchable, requests_on from public.warmth_link_profiles where id = p
      on conflict (user_id) do update set why = case when p_why = any (public.warmth_link_quiet.why) then public.warmth_link_quiet.why else public.warmth_link_quiet.why || p_why end;
    update public.warmth_link_profiles set searchable = false, requests_on = false where id = p;
  else
    update public.warmth_link_quiet set why = array_remove(why, p_why) where user_id = p returning * into q;
    if q.user_id is not null and q.why = '{}' then
      delete from public.warmth_link_quiet where user_id = p;
      update public.warmth_link_profiles set searchable = q.searchable and not public.warmth_link__minor(p), requests_on = q.requests_on where id = p;
    end if;
  end if;
end $$;

-- 不公開期間改隱私設定：先記著，等解除才生效
create or replace function public.warmth_link__quiet_keep() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (new.searchable or new.requests_on) then return new; end if;
  update public.warmth_link_quiet set searchable = searchable or new.searchable, requests_on = requests_on or new.requests_on where user_id = new.id;
  if found then new.searchable := false; new.requests_on := false; end if;
  return new;
end $$;
drop trigger if exists warmth_link_quiet_keep on public.warmth_link_profiles;
create trigger warmth_link_quiet_keep before update of searchable, requests_on on public.warmth_link_profiles for each row execute function public.warmth_link__quiet_keep();

-- 不公開期間在隱私設定裡改的、看到的，都是這一份（20270403 的 warmth_link_privacy 會問）。p_options 空＝只看
create or replace function public.warmth_link__quiet_pick(p uuid, p_options jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_options ?| array['requests', 'searchable'] then
    update public.warmth_link_quiet set requests_on = coalesce((p_options ->> 'requests')::boolean, requests_on), searchable = coalesce((p_options ->> 'searchable')::boolean, searchable) where user_id = p;
  end if;
  return (select jsonb_build_object('requests', requests_on, 'searchable', searchable) from public.warmth_link_quiet where user_id = p);
end $$;

create or replace function public.warmth_link__is_quiet(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select from public.warmth_link_quiet where user_id = p) $$;

create or replace function public.warmth_link__can(p uuid, k text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when k in ('handle', 'uid', 'phone', 'group', 'card', 'strangers', 'mood') and public.warmth_link__minor(p) then false
    when k in ('handle', 'uid', 'phone', 'group', 'card', 'strangers') and public.warmth_link__is_quiet(p) then false
    else coalesce((select (privacy ->> k)::boolean from public.warmth_link_profiles where id = p), k <> 'phone') end
$$;

create or replace function public.warmth_link__moment_lets(p_me uuid, m public.warmth_link_moments) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if m.held_at is not null or m.see = 'private' or coalesce(m.until <= now(), false) or public.warmth_link__is_blocked(p_me, m.owner) then return false; end if;
  if m.see = 'public' and m.until is null and not public.warmth_link__minor(m.owner) and not public.warmth_link__is_quiet(m.owner) then return true; end if;
  if not exists (select from public.warmth_link_friends f where f.user_id = m.owner and f.friend_id = p_me and f.see_me) then return false; end if;
  return case m.see when 'public' then true when 'friends' then true
    when 'except' then not public.warmth_link__moment_in(m.owner, p_me, m.see_ids)
    else public.warmth_link__moment_in(m.owner, p_me, m.see_ids) end;
end $$;

/* ---------- 註銷中的好友 ---------- */
create or replace function public.warmth_link__fading(p uuid) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare t timestamptz;
begin
  if to_regclass('public.warmth_account_closings') is null then return null; end if;
  execute 'select c.due_at from public.warmth_account_closings c join public.warmth_link_profiles a on a.user_id = c.user_id where a.id = $1' into t using p;
  return t;
end $$;

create or replace function public.warmth_link__brief(me uuid, p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'nickname', x.nickname, 'avatar', x.avatar, 'handle', x.handle, 'sign', x.sign,
    'state', public.warmth_link__state(me, x.id), 'mutual', public.warmth_link__mutual(me, x.id),
    'ask', case when x.ask is null then null else x.ask ->> 'q' end,
    'talk', x.requests_on and public.warmth_link__can(x.id, 'strangers'), 'card', public.warmth_link__can(x.id, 'card'),
    'remark', coalesce((select remark from public.warmth_link_friends where user_id = me and friend_id = x.id), ''),
    'mood', public.warmth_link__mood(me, x.id))
    -- 註銷日期只給好友看：好友才需要先存下聊天
    || case when public.warmth_link__is_friend(me, x.id) and public.warmth_link__fading(x.id) is not null then jsonb_build_object('closing', public.warmth_link__fading(x.id)) else '{}'::jsonb end
  from public.warmth_link_profiles x where x.id = p
$$;

-- 正在註銷的好友：{ 編號: 刪除日 }
create or replace function public.warmth_link_fading() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); out jsonb;
begin
  if to_regclass('public.warmth_account_closings') is null then return '{}'; end if;
  execute 'select coalesce(jsonb_object_agg(a.id, c.due_at), ''{}''::jsonb) from public.warmth_link_friends f join public.warmth_link_profiles a on a.id = f.friend_id
    join public.warmth_account_closings c on c.user_id = a.user_id where f.user_id = $1' into out using me;
  return out;
end $$;

/* ---------- AI 權限中心 ---------- */
create or replace function public.warmth_link__room_called(p_me uuid, p_room uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when r.kind = 'direct' then public.warmth_link__called(p_me, r.id, case when r.a_id = p_me then r.b_id else r.a_id end) else r.name end from public.warmth_link_rooms r where r.id = p_room
$$;

-- 我開放了什麼、最近誰用 AI 讀過我在的聊天室。p_before＝往前翻
create or replace function public.warmth_link_ai_center(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); uses jsonb; o jsonb;
begin
  select coalesce(jsonb_agg(z.j order by z.id desc), '[]'::jsonb) into uses from (
    select u.id, jsonb_build_object('id', u.id, 'room', u.room_id, 'name', public.warmth_link__room_called(v_me, u.room_id), 'kind', r.kind, 'who', case when u.user_id = v_me then null else public.warmth_link__called(v_me, u.room_id, u.user_id) end,
        'mine', u.user_id = v_me, 'feature', u.feature, 'n', u.n, 'at', u.at) j
      from public.warmth_link_ai_uses u join public.warmth_link_members m on m.room_id = u.room_id and m.user_id = v_me join public.warmth_link_rooms r on r.id = u.room_id
     where u.at >= m.joined_at and (p_before is null or u.id < p_before) order by u.id desc limit 31) z;
  o := jsonb_build_object('uses', case when jsonb_array_length(uses) > 30 then uses - 30 else uses end, 'more', jsonb_array_length(uses) > 30);
  if p_before is not null then return o; end if;
  return o || jsonb_build_object(
    'scopes', (select coalesce(jsonb_agg(jsonb_build_object('room', s.room_id, 'name', public.warmth_link__room_called(v_me, s.room_id), 'kind', r.kind, 'feature', s.feature, 'all', s.since = '-infinity', 'since', case when s.since > '-infinity' then s.since end, 'at', s.at) order by s.at desc), '[]'::jsonb)
      from public.warmth_link_ai_scopes s join public.warmth_link_rooms r on r.id = s.room_id where s.user_id = v_me),
    -- 帶進聊天室的 AI 角色：我同意它們讀新對話的聊天室
    'chars', (select coalesce(jsonb_agg(jsonb_build_object('room', r.id, 'name', public.warmth_link__room_called(v_me, r.id), 'kind', r.kind,
        'who', (select coalesce(jsonb_agg(g.name order by g.created_at), '[]'::jsonb) from public.warmth_link_guests g where g.room_id = r.id)) order by r.last_at desc nulls last), '[]'::jsonb)
      from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id where m.user_id = v_me and m.ai_after is not null));
end $$;

-- 收回。p_room 空＝全部聊天室；p_feature 空＝全部用途（'chars'＝聊天室裡的 AI 角色）；p_results＝連同 AI 為我寫好的內容
create or replace function public.warmth_link_ai_stop(p_room uuid default null, p_feature text default null, p_results boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__self_id(); ids uuid[] := '{}'; more uuid[]; r uuid; n integer := 0;
begin
  if p_feature is distinct from 'chars' then
    with gone as (delete from public.warmth_link_ai_scopes where user_id = v_me and (p_room is null or room_id = p_room) and (p_feature is null or feature = p_feature) returning room_id)
      select coalesce(array_agg(distinct room_id), '{}'), count(*) into ids, n from gone;
  end if;
  if p_feature is null or p_feature = 'chars' then
    for r in select room_id from public.warmth_link_members where user_id = v_me and ai_after is not null and (p_room is null or room_id = p_room) order by room_id loop
      perform 1 from public.warmth_link_rooms where id = r for update;   -- 跟角色回話用同一把鎖：收回之後就寫不進來
      update public.warmth_link_members set ai_after = null where user_id = v_me and room_id = r;
      update public.warmth_link_rooms set rev = rev + 1, ai_epoch = gen_random_uuid() where id = r;
      ids := ids || r; n := n + 1;
    end loop;
  end if;
  select array_agg(distinct user_id) into more from public.warmth_link_members where room_id = any (ids);
  perform public.warmth_link__wake(more, 'ai');
  if p_results and to_regclass('public.warmth_action_reservations') is not null then
    execute 'update public.warmth_action_reservations set result = null where user_id = $1 and result is not null and state <> ''reserved''' using auth.uid();
  end if;
  return jsonb_build_object('n', n);
end $$;

-- 讀了幾則：llm 用這一個；自己的模型走下面的 ai_read
create or replace function public.warmth_link__ai_noted(p_caller uuid, p_room uuid, p_feature text, p_n integer default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.warmth_link__ai_used(p_caller, p_room, p_feature);
  if p_n is null or p_n < 1 then return; end if;
  update public.warmth_link_ai_uses set n = coalesce(n, 0) + p_n where id = (select u.id from public.warmth_link_ai_uses u join public.warmth_link_profiles a on a.id = u.user_id
    where u.room_id = p_room and a.user_id = p_caller and u.feature = p_feature order by u.id desc limit 1);
end $$;

create or replace function public.warmth_link_ai_read(p_room uuid, p_feature text, p_app text default 'chat', p_ids uuid[] default null, p_from timestamptz default null, p_to timestamptz default null, p_max integer default 400) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__me(); g jsonb;
begin
  if p_feature = 'host' then raise exception 'LINK_BAD: 這個功能只能用餘溫官方'; end if;
  perform public.warmth_link__hit(v_me, 'ai_read', 30, interval '10 minutes', '用得太快了，等一下再試');
  g := public.warmth_link__ai_read(auth.uid(), p_room, p_feature, p_app, p_ids, p_from, p_to, p_max);
  if (g -> 'ok')::boolean then
    insert into public.warmth_link_ai_uses(room_id, user_id, feature, n) values (p_room, v_me, p_feature, coalesce(jsonb_array_length(g -> 'lines'), jsonb_array_length(g -> 'items')));
  end if;
  return g - 'yes';
end $$;

/* ---------- 登入裝置 ---------- */
create or replace function public.warmth_link__session() returns uuid
language plpgsql stable set search_path = '' as $$
begin return (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id')::uuid; exception when others then return null; end $$;

create or replace function public.warmth_link_devices() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.warmth_link__uid(); here uuid := public.warmth_link__session(); out jsonb;
begin
  if to_regclass('auth.sessions') is null then return jsonb_build_object('ok', false); end if;
  begin
    execute $q$select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'here', s.id = $2, 'ua', left(coalesce(s.user_agent, ''), 300), 'at', s.created_at,
        'seen', greatest(s.refreshed_at at time zone 'utc', s.created_at), 'second', coalesce(s.aal::text = 'aal2', false)) order by (s.id = $2) desc nulls last, coalesce(s.refreshed_at at time zone 'utc', s.created_at) desc), '[]'::jsonb)
      from (select * from auth.sessions where user_id = $1 and (not_after is null or not_after > now()) order by created_at desc limit 60) s$q$ into out using u, here;
  exception when insufficient_privilege or undefined_column then return jsonb_build_object('ok', false);
  end;
  return jsonb_build_object('ok', true, 'list', out);
end $$;

-- 同一台裝置更新過瀏覽器，版本數字會變：比對時不看數字
create or replace function public.warmth_link__ua(p text) returns text
language sql immutable set search_path = '' as $$ select regexp_replace(coalesce(p, ''), '[0-9._]+', '', 'g') $$;
-- 通知記得是哪一次登入開的（push 函式寫的）：登出那一台，就只停那一台
do $$ begin
  if to_regclass('public.warmth_push_subs') is not null then alter table public.warmth_push_subs add column if not exists session_id uuid; end if;
end $$;

-- p_id 空＝除了這台以外全部；p_device＝這台的推播裝置編號（只有它會留著）。空字串＝這台沒有開通知；沒帶＝不動通知（註銷流程自己會清）
create or replace function public.warmth_link_device_drop(p_id uuid default null, p_device text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.warmth_link__uid(); here uuid := public.warmth_link__session(); n integer; v_ua text;
begin
  if here is null then raise exception 'LINK_BAD: 請重新登入後再試'; end if;
  if p_id = here then raise exception 'LINK_BAD: 這是目前的裝置，請用登出'; end if;
  begin
    if p_id is not null then execute 'select user_agent from auth.sessions where id = $1 and user_id = $2' into v_ua using p_id, u; end if;
    execute 'delete from auth.sessions where user_id = $1 and id <> $2 and ($3 is null or id = $3)' using u, here, p_id;
    get diagnostics n = row_count;
  exception when insufficient_privilege or undefined_table then raise exception 'LINK_LATER: 目前不能單獨登出，請改用登出其他裝置';
  end;
  -- 登出的裝置不該再收到訊息通知。沒記到是哪一次登入開的（以前開的，或那台後來重新登入過）：用裝置的樣子認；別台一台都不剩了，就全部停掉（樣子是那台自己報的，不能只靠它）
  if to_regclass('public.warmth_push_subs') is not null and p_device is not null then
    begin
      execute $q$delete from public.warmth_push_subs s where s.user_id = $1 and s.device_id <> $2 and s.session_id is distinct from $3 and ($4 is null or s.session_id = $4
        or ((s.session_id is null or not exists (select from auth.sessions a where a.id = s.session_id)) and (coalesce(s.ua, '') <> '' and starts_with(public.warmth_link__ua($5), public.warmth_link__ua(s.ua))
          or not exists (select from auth.sessions a where a.user_id = $1 and a.id <> $3 and (a.not_after is null or a.not_after > now())))))$q$ using u, p_device, here, p_id, v_ua;
    exception when undefined_column then null; end;
  end if;
  perform public.warmth_link__wake((select array_agg(id) from public.warmth_link_profiles where user_id = u), 'devices');
  return jsonb_build_object('n', n);
end $$;

/* ---------- 通知：勿擾時段 ---------- */
-- 設定存在偏好 notify 裡：{ quiet, from:'23:00', to:'07:00', tz }。時段內的等到結束再送
create or replace function public.warmth_link__rest(p jsonb, p_kind text) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare t timestamp; a time; b time; tz text := coalesce(p ->> 'tz', 'Asia/Taipei');
begin
  if p ->> 'quiet' is distinct from 'true' or p_kind = 'special' then return null; end if;
  t := now() at time zone tz; a := (p ->> 'from')::time; b := (p ->> 'to')::time;
  if a = b then return null; end if;
  if a < b then if t::time >= a and t::time < b then return (t::date + b) at time zone tz; end if;
  elsif t::time >= a then return (t::date + 1 + b) at time zone tz;
  elsif t::time < b then return (t::date + b) at time zone tz; end if;
  return null;
exception when others then return null;   -- 時區或時間寫壞了：照常通知
end $$;

-- 一個人（或他設的待辦、膠囊、自動化）讓別人多出來的通知有上限：十分鐘兩千則、一天一萬則。五十人的群放一件待辦就是四十九則，不擋的話幾分鐘就能塞滿資料庫。
-- 超過的只是不跳通知，內容照樣在。聊天的通知一個聊天室只有一則、重複用，不算。排程替誰跳的寫在 warmth.from。
-- 推播全站一分鐘只送得出一百則（supabase/functions/push 的 TICK_MAX），先到期的先送，晚了半小時的就不送：一個人一次引起幾百則，大家的通知（角色傳的、日程提醒、
-- 別人的訊息）就都卡在後面。所以每個人一分鐘只排五十則，多的一分鐘一分鐘往後排，別人的插得進來。私聊不用排：訊息一分鐘本來就最多三十則
create or replace function public.warmth_link__push(p_ids uuid[], p_kind text, p_title text, p_body text, p_url text, p_tag text, p_after interval default interval '6 seconds') returns void
language plpgsql security definer set search_path = '' as $$
declare v_from uuid; a bigint; b bigint; n integer; chat boolean := p_kind = 'message' and starts_with(p_tag, 'room:');
begin
  if to_regclass('public.warmth_push_queue') is null or coalesce(cardinality(p_ids), 0) = 0 then return; end if;
  v_from := coalesce(nullif(current_setting('warmth.from', true), '')::uuid, public.warmth_link_my_pid());
  select coalesce(sum(r.n) filter (where r.at > now() - interval '10 minutes'), 0), coalesce(sum(r.n), 0) into a, b from public.warmth_link_rate r where r.user_id = v_from and r.what = 'push' and r.at > now() - interval '1 day';
  if not chat and (a >= 2000 or b >= 10000) then return; end if;
  if v_from is null or (chat and cardinality(p_ids) < 3) then a := null; end if;
  -- k.n＝這個人十分鐘裡已經引起幾則。聊天的那一種沒有記，從他還在哪些群說過話算
  execute $q$
    with k as (select $8 + (select count(*) from public.warmth_link_members m join public.warmth_link_profiles u on u.id = m.user_id
        where $9 is not null and m.room_id in (select y.room_id from public.warmth_link_messages y where y.sender_id = $9 and y.kind <> 'system' and y.created_at > (select now() - interval '10 minutes')) and 'room:' || m.room_id <> $6
          and exists (select from public.warmth_push_subs s where s.user_id = u.user_id)) n),
    x as (insert into public.warmth_push_queue(id, user_id, device_id, kind, title, body, url, tag, due_at)
    select 'link:' || $6 || ':' || p.id, p.user_id, null, 'message', left(case when n.value ->> 'plain' = 'true' then '餘溫' else $3 end, 60), left(case when n.value ->> 'plain' = 'true' then '有新的通知' else $4 end, 120), $5, left('link:' || $6, 100),
        greatest(now() + $7 + coalesce((k.n + row_number() over (order by p.id) - 1) / 50, 0) * interval '1 minute', public.warmth_link__rest(n.value, $2))
      from k cross join public.warmth_link_profiles p left join public.warmth_link_prefs n on n.user_id = p.id and n.key = 'notify'
     where p.id = any ($1) and exists (select from public.warmth_push_subs s where s.user_id = p.user_id) and coalesce(n.value ->> $2, 'true') <> 'false'
    on conflict (id) do update set title = excluded.title, body = excluded.body, url = excluded.url, due_at = excluded.due_at, sent_at = null, cancelled_at = null
      where public.warmth_push_queue.sent_at is not null or public.warmth_push_queue.cancelled_at is not null or excluded.due_at < public.warmth_push_queue.due_at returning xmax = 0 fresh) select count(*) from x where fresh
  $q$ into n using p_ids, p_kind, p_title, p_body, p_url, p_tag, p_after, a, case when chat then v_from end;
  if not chat and v_from is not null and n > 0 then insert into public.warmth_link_rate(user_id, what, n) values (v_from, 'push', n); end if;
exception when undefined_table or undefined_column or check_violation then null;   -- 推播沒裝好不能害訊息送不出去
end $$;

/* ---------- 不受歡迎的拉群 ---------- */
create or replace function public.warmth_link__room_new() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'group' and new.parent is null and new.owner_id is not null and auth.uid() is not null then
    perform public.warmth_link__hit(new.owner_id, 'group_new', 30, interval '1 day', '今天建立的群太多了，明天再試');
  end if;
  return new;
end $$;
drop trigger if exists warmth_link_room_new on public.warmth_link_rooms;
create trigger warmth_link_room_new before insert on public.warmth_link_rooms for each row execute function public.warmth_link__room_new();

create or replace function public.warmth_link__room_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- 只記「自己按退出」；被移除、群解散、帳號刪除都不算
  if auth.uid() is not null and exists (select from public.warmth_link_profiles where id = old.user_id and user_id = auth.uid())
     and exists (select from public.warmth_link_rooms where id = old.room_id and kind = 'group' and parent is null) then
    insert into public.warmth_link_left(room_id, user_id) values (old.room_id, old.user_id) on conflict (room_id, user_id)
      do update set n = case when public.warmth_link_left.at < now() - interval '30 days' then 1 else public.warmth_link_left.n + 1 end, at = now();
  end if;
  return null;
end $$;
create or replace function public.warmth_link__room_back() returns trigger
language plpgsql security definer set search_path = '' as $$
declare x public.warmth_link_left;
begin
  select * into x from public.warmth_link_left where room_id = new.room_id and user_id = new.user_id;
  if x.n is null or x.n < 2 or x.at < now() - interval '30 days' or auth.uid() is null then return new; end if;
  if exists (select from public.warmth_link_profiles where id = new.user_id and user_id = auth.uid())
     or (to_regclass('public.warmth_group_joins') is not null and exists (select from public.warmth_group_joins j where j.room_id = new.room_id and j.user_id = new.user_id and j.inviter is null and j.at > x.at)) then
    delete from public.warmth_link_left where room_id = new.room_id and user_id = new.user_id; return new;   -- 自己想回來的
  end if;
  raise exception 'LINK_FORBIDDEN: 對方不想再被加入這個群，要由對方自己申請';
end $$;
drop trigger if exists warmth_link_room_left on public.warmth_link_members;
create trigger warmth_link_room_left after delete on public.warmth_link_members for each row execute function public.warmth_link__room_left();
drop trigger if exists warmth_link_room_back on public.warmth_link_members;
create trigger warmth_link_room_back before insert on public.warmth_link_members for each row execute function public.warmth_link__room_back();

-- 本來沒有限次的三種打擾：反覆改群名或換角色洗出系統訊息、一直提共同暱稱、一直邀請一起留下紀念日
create or replace function public.warmth_link__pester() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if auth.uid() is null then return new; end if;   -- 伺服器自己寫的（註銷通知、下架）不算
  select id into v from public.warmth_link_profiles where user_id = auth.uid();
  if v is null then return new; end if;
  if tg_argv[0] = 'sys' then perform public.warmth_link__hit(v, 'sys_line', 60, interval '10 minutes', '操作太頻繁，請稍後再試');
  elsif tg_argv[0] = 'pair' then perform public.warmth_link__hit(v, 'pair_offer', 20, interval '1 day', '今天提議太多次了，明天再試');
  else perform public.warmth_link__hit(v, 'day_ask', 40, interval '1 day', '今天邀請太多次了，明天再試'); end if;
  return new;
end $$;
drop trigger if exists warmth_link_pester on public.warmth_link_messages;
create trigger warmth_link_pester before insert on public.warmth_link_messages for each row when (new.kind = 'system') execute function public.warmth_link__pester('sys');
do $$ begin
  if to_regclass('public.warmth_link_pairs') is not null then
    drop trigger if exists warmth_link_pester on public.warmth_link_pairs;
    create trigger warmth_link_pester before update of want on public.warmth_link_pairs for each row when (new.want <> '' and new.want is distinct from old.want) execute function public.warmth_link__pester('pair');
  end if;
  if to_regclass('public.warmth_link_days') is not null then
    drop trigger if exists warmth_link_pester on public.warmth_link_days;
    create trigger warmth_link_pester before insert or update of title, day, shared on public.warmth_link_days for each row when (new.shared and new.state = 'wait') execute function public.warmth_link__pester('day');
  end if;
end $$;

-- 使用者自己寫得進大段文字、圖片、檔案的表，都在寫進去之前秤重（20270404 的 __weigh）。以後加了新的表，也要加進這裡。
-- 不秤的：系統訊息（上面有限次）、收回和刪除（滿了也要能刪）、只有短字或數字的表（各有筆數或次數的上限）、排程和伺服器寫的
do $$ declare r record; begin
  for r in select * from (values
    ('warmth_link_messages', 'insert or update of body, meta', $w$new.kind <> 'system' and new.recalled_at is null$w$),
    ('warmth_link_thumbs', 'insert', ''), ('warmth_friend_assets', 'insert', ''), ('warmth_link_copies', 'insert', ''), ('warmth_link_bundle_rows', 'insert', ''), ('warmth_link_later', 'insert', ''),
    ('warmth_link_media_parts', 'insert', ''), ('warmth_link_media_uses', 'insert', ''), ('warmth_link_prefs', 'insert or update of value', ''), ('warmth_link_guests', 'insert', ''),
    ('warmth_link_profiles', 'update of avatar', 'new.avatar is distinct from old.avatar'), ('warmth_link_rooms', 'insert or update of avatar, was', 'new.avatar is not null or pg_column_size(new.was) > 4000'),
    ('warmth_link_moments', 'insert or update of body, data', ''), ('warmth_link_moment_comments', 'insert', ''), ('warmth_link_yearbooks', 'insert', ''), ('warmth_link_asks', 'insert', ''),
    ('warmth_link_joints', 'insert or update of body', ''), ('warmth_link_joint_people', 'update of body, media', ''),
    ('warmth_link_den_lists', 'insert or update of v', ''), ('warmth_link_den_items', 'insert or update of v', ''),
    ('warmth_link_cards', 'insert or update of data, look', ''), ('warmth_link_card_versions', 'insert or update of data, look', ''), ('warmth_link_card_kept', 'insert', ''),
    ('warmth_link_card_sheets', 'insert or update of items', ''), ('warmth_link_card_fills', 'insert', ''), ('warmth_link_card_now', 'insert', ''), ('warmth_link_match_seats', 'update of lines, talk', ''),
    ('warmth_groups', 'update of about, hello, questions, rules, bot', ''), ('warmth_group_joins', 'insert', ''), ('warmth_group_topics', 'insert or update of body', ''), ('warmth_group_replies', 'insert or update of body', ''),
    ('warmth_group_news', 'insert or update of body', ''), ('warmth_group_signals', 'insert', ''), ('warmth_stage_signals', 'insert', ''),
    ('warmth_link_wear', 'update of data', ''), ('warmth_link_wear_sets', 'insert', ''), ('warmth_link_themes', 'insert', ''), ('warmth_link_stickers', 'insert', ''),
    ('warmth_mini_items', 'insert or update of title, body, data, vault', 'not new.gone'), ('warmth_mini_past', 'insert', ''), ('warmth_mini_marks', 'insert or update of value', ''), ('warmth_mini_apps', 'insert or update of config', ''),
    ('warmth_mini_blobs', 'insert', ''), ('warmth_mini_thumbs', 'insert', ''), ('warmth_mini_file_parts', 'insert', ''), ('warmth_mini_programs', 'insert', ''),
    ('warmth_draw_ink', 'insert', ''), ('warmth_draw_here', 'insert or update of live', 'new.live is not null'), ('warmth_study_tries', 'insert', ''),
    ('warmth_link_homes', 'insert or update of draft, pub', ''), ('warmth_link_works', 'insert or update of body, prog, src', ''), ('warmth_link_home_notes', 'insert', ''),
    -- 一起玩（20270117）：一個人就能開五個房間、請角色坐滿、每一頁都自己交，一個房間幾百 MB，不到一小時就塞滿。時間到自動補交的（auto）、系統的話不算：那是誰的畫面剛好先問到，就由誰寫進去
    ('warmth_link_party_pages', 'insert', 'not new.auto'), ('warmth_link_party_drafts', 'insert', ''), ('warmth_link_party_ops', 'insert', ''), ('warmth_link_party_fx', 'insert', ''),
    ('warmth_link_party_chat', 'insert', $w$new.kind in ('chat', 'guess', 'known', 'line')$w$), ('warmth_link_party_seats', 'insert or update of ai', 'new.ai is not null'), ('warmth_link_party_rooms', 'insert or update of cfg', ''),
    -- 早就上線的跑團、電台、雙人小遊戲、共同創作（202701xx）：每一步都留一份、從來不清。跑團的存檔點一份可以到 70 KB、一分鐘 90 份，一個人不到一個半小時就塞滿
    ('warmth_table_private.saves', 'insert', ''), ('warmth_table_private.ledger', 'insert', ''), ('warmth_table_private.games', 'insert', ''), ('warmth_table_private.notes', 'insert or update of body', ''), ('warmth_table_private.editions', 'insert', ''),
    ('warmth_air_private.entries', 'insert', ''), ('warmth_air_private.productions', 'insert', ''), ('warmth_play_private.actions', 'insert', ''), ('warmth_studio_private.projects', 'insert', ''), ('warmth_studio_private.edits', 'insert', ''), ('warmth_studio_private.takes', 'insert', ''),
    -- 帳號身分（20261204）：頭像加封面一次 900 KB、沒有次數限制，一直換的話二十秒就塞滿 500 MB；每改一次還多一列留一年的紀錄。
    -- 沒有圖片的那種不秤：第一次登入就會建一列，資料庫快滿的時候新的人也要進得來
    ('warmth_identities', 'insert or update of avatar, cover, profile, settings', 'coalesce(octet_length(new.avatar), 0) + coalesce(octet_length(new.cover), 0) + octet_length(new.profile::text) + octet_length(new.settings::text) > 8000'), ('warmth_identity_audit', 'insert', ''),
    -- 投稿到角色庫、劇本庫（20261212、20261232）：投稿一天有件數上限，改自己投過的沒有。全站討論區（20261229）一天十篇，數的是還在的：發了就刪，等於沒有上限
    ('warmth_char_library', 'insert or update of avatar, card, persona', ''), ('warmth_script_library', 'insert or update of cover, card', ''), ('warmth_forum_posts', 'insert', ''),
    -- 雲端存檔（20261206、20261231）：每存一次都把上一份清單留成舊版本，一份最多 2 MB、沒有次數限制，一個帳號二十幾秒就能塞滿 500 MB。只擋一直灌的（'save'）
    ('warmth_save_history', 'insert', '')
  ) x(t, ev, cond) cross join lateral to_regclass(case when x.t like '%.%' then x.t else 'public.' || x.t end) tab where tab is not null loop
    execute format('drop trigger if exists warmth_weigh on %s', r.tab);
    execute format('create trigger warmth_weigh before %s on %s for each row %s execute function public.warmth_link__weigh(%s)', r.ev, r.tab, case when r.cond <> '' then 'when (' || r.cond || ')' else '' end, case when r.t like '%\_den\_%' then '''gone''' when r.t like '%\_drafts' then '''over''' when r.t like '%\_audit' then '''step''' when r.t like '%\_save\_history' then '''save''' else '' end);
  end loop;
  -- 刪一整張表格、改讀到哪裡，一次會重寫好幾千列
  drop trigger if exists warmth_weigh_row on public.warmth_mini_items;
  create trigger warmth_weigh_row before update on public.warmth_mini_items for each row execute function public.warmth_link__weigh('row');
end $$;

-- 停用、不公開、註銷中的人不接群主（20270413 的 __heir 和轉讓群主都問這一個）
create or replace function public.warmth_link__can_own(p_top uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.warmth_link__held(p_user, 'stop') is null and not public.warmth_link__is_quiet(p_user)
    and not (public.warmth_link__minor(p_user) and exists (select from public.warmth_groups where room_id = p_top and enter <> 'invite'))
$$;

-- 帳號刪除時自己當群主的群：交給管理員或最早加入的人；只剩自己的群一起刪掉，不留沒人進得去的群
create or replace function public.warmth_link__room_pass() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  for r in select id from public.warmth_link_rooms where owner_id = old.id and kind = 'group' and parent is null order by id loop
    delete from public.warmth_link_members where room_id = r and user_id = old.id;
    perform public.warmth_link__fix_owner(r);
  end loop;
  return old;
end $$;
drop trigger if exists warmth_link_room_pass on public.warmth_link_profiles;
create trigger warmth_link_room_pass before delete on public.warmth_link_profiles for each row execute function public.warmth_link__room_pass();

/* ---------- 刪掉的編號 ---------- */
-- 圖片與聲音、表情包、主題、聊天室裡的照片和檔案，編號是手機自己取的；刪掉之後，以前的動態、名片、聊天卡片、日記裡還留著那個編號。
-- 表情包和主題只有原本的主人能再用：不然別人拿同一個編號放一張圖，就出現在他的名片和他傳過的訊息裡（名片自己另外記在 warmth_link_card_gone）。
-- 傳完的圖片、聲音、檔案，連主人也不能再用：不然給人看過的照片能悄悄換成別張，不會寫「已編輯」，被檢舉、被暫停發言之後也換得掉。
-- 坑單不放進來：換帳號、註銷後重新註冊的人，手機上那一份要能帶過去
create table if not exists public.warmth_link_gone_ids (
  id uuid primary key, owner uuid references public.warmth_link_profiles(id) on delete set null,   -- 帳號註銷了就是空的：誰都不能用
  at timestamptz not null default now());
create index if not exists warmth_link_gone_ids_owner on public.warmth_link_gone_ids (owner) where owner is not null;
create or replace function public.warmth_link__gone_id() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g public.warmth_link_gone_ids; who uuid;
begin
  if tg_op = 'DELETE' then
    if tg_argv[0] = 'author' then who := old.author; else who := old.owner; end if;
    if tg_table_name = 'warmth_mini_blobs' then who := null; elsif tg_table_name in ('warmth_link_media', 'warmth_mini_files') then if old.have = old.parts then who := null; end if; end if;   -- 沒傳完的，本人可以從頭再傳
    insert into public.warmth_link_gone_ids(id, owner) values (old.id, (select id from public.warmth_link_profiles where id = who)) on conflict (id) do update set owner = excluded.owner, at = now();
    return null;
  end if;
  if tg_argv[0] = 'author' then who := new.author; else who := new.owner; end if;
  select * into g from public.warmth_link_gone_ids where id = new.id;
  if g.id is null then return new; end if;
  if g.owner is distinct from who then raise exception 'LINK_BAD: 編號衝突，重新選一次'; end if;
  delete from public.warmth_link_gone_ids where id = new.id;
  return new;
end $$;
do $$ declare t text; c text; begin
  for t, c in select * from (values ('warmth_link_media', 'owner'), ('warmth_link_sticker_packs', 'owner'), ('warmth_link_themes', 'owner'), ('warmth_mini_blobs', 'author'), ('warmth_mini_files', 'author')) v(a, b) loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists warmth_gone_id on public.%I', t); execute format('drop trigger if exists warmth_gone_id_back on public.%I', t);
    execute format('create trigger warmth_gone_id after delete on public.%I for each row execute function public.warmth_link__gone_id(%L)', t, c);
    execute format('create trigger warmth_gone_id_back before insert on public.%I for each row execute function public.warmth_link__gone_id(%L)', t, c);
  end loop;
end $$;

/* ---------- 官方通知與帳號狀態 ---------- */
create or replace function public.warmth_link__letter(p uuid, p_kind text, p_title text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p is null then return; end if;
  insert into public.warmth_link_letters(user_id, kind, title, body) values (p, p_kind, left(p_title, 40), left(p_body, 400));
  delete from public.warmth_link_letters where user_id = p and at < now() - interval '400 days';
  perform public.warmth_link__wake(array[p], 'letters');
  perform public.warmth_link__push(array[p], 'request', p_title, left(p_body, 120), '/link/social/safety', 'letter');
end $$;

create or replace function public.warmth_link_standing(p_read boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__self_id(); out jsonb;
begin
  out := jsonb_build_object(
    'holds', (select coalesce(jsonb_agg(jsonb_build_object('level', level, 'until', until, 'reason', reason, 'at', at) order by at desc), '[]'::jsonb) from public.warmth_link_holds
      where user_id = v_me and lifted_at is null and level <> 'warn' and (until is null or until > now())),
    'letters', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'kind', z.kind, 'title', z.title, 'body', z.body, 'at', z.at, 'new', z.read_at is null) order by z.id desc), '[]'::jsonb)
      from (select * from public.warmth_link_letters where user_id = v_me order by id desc limit 50) z),
    'news', (select count(*) from public.warmth_link_letters where user_id = v_me and read_at is null));
  if p_read then update public.warmth_link_letters set read_at = now() where user_id = v_me and read_at is null; end if;
  return out;
end $$;

/* ---------- 處理檢舉（只給營運後台） ---------- */
-- 下架或還原一則內容（p_who：誰寫的，同一份東西兩個人都寫了字的時候才用到）。回傳有沒有這種內容可以動。
-- 新增一種可以檢舉的內容（warmth_link__reported_<種類>），這裡也要加：不加的話，滿 3 個人檢舉收起來之後就再也救不回來
drop function if exists public.warmth_link__take(text, text, boolean);
create or replace function public.warmth_link__take(p_kind text, p_ref text, p_down boolean, p_who uuid default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare m public.warmth_link_messages; who uuid; n integer := 0;
begin
  if p_kind = 'message' and p_ref ~ '^[0-9]{1,18}$' then
    if not p_down then return true; end if;
    select * into m from public.warmth_link_messages where id = p_ref::bigint for update;
    if m.id is null or m.recalled_at is not null then return true; end if;
    update public.warmth_link_messages set recalled_at = clock_timestamp(), body = '', meta = '{}'::jsonb where id = m.id;
    delete from public.warmth_friend_assets where id = m.id; delete from public.warmth_friend_reactions where mid = m.id;
    if to_regclass('public.warmth_link_thumbs') is not null then execute 'delete from public.warmth_link_thumbs where mid = $1' using m.id; end if;
    update public.warmth_link_rooms set pin = case when pin = m.id then null else pin end, rev = rev + 1, last_text = case when last_id = m.id then '訊息已移除' else last_text end where id = m.room_id;
    perform public.warmth_link__sys(m.room_id, null, '一則訊息已被移除', jsonb_build_object('recall', m.id), false);
    return true;
  elsif p_kind = 'moment' and p_ref ~ '^[0-9]{1,18}$' then perform public.warmth_link__moment_judge(p_ref::bigint, not p_down); return true;
  elsif p_kind = 'mcomment' and p_ref ~ '^[0-9]{1,18}$' then update public.warmth_link_moment_comments set held_at = case when p_down then now() end where id = p_ref::bigint; return true;
  elsif p_kind = 'ask' and p_ref ~ '^[0-9a-f-]{36}$' then if p_down then update public.warmth_link_asks set gone = true where id = p_ref::uuid; end if; return true;
  elsif p_kind = 'card' and p_ref ~ '^[0-9a-f-]{36}$' then
    update public.warmth_link_cards set hidden_at = case when p_down then coalesce(hidden_at, now()) end where id = p_ref::uuid returning owner into who;
    perform public.warmth_link__wake(array[who], 'cards'); return true;
  elsif p_kind = 'list' and p_ref ~ '^[0-9a-f-]{36}$' then
    select owner into who from public.warmth_link_den_lists where id = p_ref::uuid;
    if who is not null then
      perform pg_advisory_xact_lock(hashtextextended(who::text, 1));
      update public.warmth_link_den_revs set rev = rev + 1 where owner = who;
      update public.warmth_link_den_lists set hidden = p_down, rev = (select rev from public.warmth_link_den_revs where owner = who) where id = p_ref::uuid;
      perform public.warmth_link__wake(array[who], 'den');
    end if; return true;
  elsif p_kind = 'match' and p_ref ~ '^[0-9a-f-]{36}$' then update public.warmth_link_match_seats set hidden = p_down where p = p_ref::uuid; return true;
  elsif p_kind = 'theme' then update public.warmth_link_themes set hush = p_down where id::text = p_ref; return true;
  elsif p_kind = 'stickers' then update public.warmth_link_sticker_packs set hush = p_down where id::text = p_ref; return true;
  elsif p_kind = 'forge' and p_ref ~ '^[0-9a-f-]{36}$' then   -- 下架的，寫的人和群的管理者都放不回來（pulled＝2）
    select room_id into who from public.warmth_mini_items where id = p_ref::uuid and app = 'forge';
    if who is not null then
      n := public.warmth_link__mini_rev(who);
      if p_down then update public.warmth_mini_items set gone = true, pulled = 2, changed = clock_timestamp(), rev = n where id = p_ref::uuid;
      else update public.warmth_mini_items set gone = false, pulled = 0, changed = clock_timestamp(), rev = n where id = p_ref::uuid and gone and pulled = 2; end if;
      perform public.warmth_link__mini_wake(who, '00000000-0000-0000-0000-000000000000');
    end if; return true;
  elsif p_kind = 'home' and p_ref ~ '^[0-9a-f-]{36}$' then
    update public.warmth_link_homes set held_at = case when p_down then coalesce(held_at, now()) end where owner = p_ref::uuid returning owner into who;
    perform public.warmth_link__wake(array[who], 'home'); return true;
  elsif p_kind = 'work' and p_ref ~ '^[0-9a-f-]{36}$' then
    update public.warmth_link_works set held_at = case when p_down then coalesce(held_at, now()) end where id = p_ref::uuid returning owner into who;
    perform public.warmth_link__wake(array[who], 'home'); return true;
  elsif p_kind = 'guest' and p_ref ~ '^[0-9]{1,18}$' then
    update public.warmth_link_home_notes set held_at = case when p_down then coalesce(held_at, now()) end where id = p_ref::bigint returning home into who;
    perform public.warmth_link__wake(array[who], 'home'); return true;
  elsif p_kind = 'gift' and p_ref ~ '^[0-9a-f-]{36}$' then   -- 只拿掉被檢舉的那一句，禮物和另一個人寫的留著
    if p_down then update public.warmth_link_gifts set note = case when from_id = p_who then '' else note end, thanks = case when to_id = p_who then '' else thanks end where id = p_ref::uuid; end if; return true;
  end if;
  return false;
end $$;

-- 三個來源合成一份：r＝新的檢舉、f＝聊天與申請、p＝派對
create or replace function public.warmth_link__desk_rows() returns table (src text, id bigint, reporter uuid, target uuid, kind text, ref text, reason text, note text, evidence jsonb, state text, at timestamptz, done_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select 'r', r.id, r.reporter, r.target, r.kind, r.ref, r.reason, r.note, r.evidence, r.state, r.at, r.done_at from public.warmth_link_reports r
  union all select 'f', f.id, f.reporter, f.target, case when f.message_id is null then 'account' else 'message' end, coalesce(f.message_id::text, f.target::text, ''), f.reason, '', jsonb_build_object('text', coalesce(f.evidence, '')), f.state, f.created_at, f.done_at from public.warmth_friend_reports f
  union all select 'p', p.id, p.reporter, p.target, 'party', coalesce(p.room::text || ':' || coalesce(p.n::text, '-'), p.id::text), p.reason, '', jsonb_build_object('text', coalesce(p.evidence, '')), p.state, p.created_at, p.done_at from public.warmth_link_party_reports p
$$;

create or replace function public.warmth_link_desk(p_state text default 'open', p_before timestamptz default null, p_who uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare rows jsonb; n integer;
begin
  -- 三張檢舉表整份只讀兩次：一次數次數（f），一次拿這一頁的內容。每一筆都回頭重讀的話，檢舉一多後台就打不開
  with f as materialized (select x.src, x.id, x.reporter, x.target, x.kind, x.ref, x.state, x.at from public.warmth_link__desk_rows() x),
  p as (select f.src, f.id from f where (p_state is null or (p_state = 'open') = (f.state = 'open')) and (p_before is null or f.at < p_before) and (p_who is null or f.target = p_who) order by f.at desc limit 40)
  select (select count(*) from f where state = 'open'), coalesce(jsonb_agg(z.j order by z.at desc), '[]'::jsonb) into n, rows from (
    select d.at, jsonb_build_object('src', d.src, 'id', d.id, 'kind', d.kind, 'ref', d.ref, 'reason', d.reason, 'note', d.note, 'evidence', d.evidence, 'state', d.state, 'at', d.at, 'done', d.done_at,
        'same', (select count(distinct x.reporter) from f x where x.kind = d.kind and x.ref = d.ref),
        'reporter', (select jsonb_build_object('id', a.id, 'nickname', a.nickname, 'handle', a.handle, 'n', (select count(*) from f x where x.reporter = a.id), 'kept', (select count(*) from f x where x.reporter = a.id and x.state = 'kept')) from public.warmth_link_profiles a where a.id = d.reporter),
        -- 匿名提問：證據裡不放是誰，只有後台查得到
        'target', (select jsonb_build_object('id', a.id, 'nickname', a.nickname, 'handle', a.handle, 'minor', public.warmth_link__minor(a.id), 'removed', (select count(*) from f x where x.target = a.id and x.state = 'removed'),
            'holds', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'level', h.level, 'until', h.until, 'reason', h.reason, 'at', h.at, 'live', h.lifted_at is null and (h.until is null or h.until > now())) order by h.id desc), '[]'::jsonb) from public.warmth_link_holds h where h.user_id = a.id))
          from public.warmth_link_profiles a where a.id = public.warmth_link__desk_who(d.kind, d.ref, d.target))) j
      from p join public.warmth_link__desk_rows() d on d.src = p.src and d.id = p.id) z;
  return jsonb_build_object('list', rows, 'open', n);
end $$;

create or replace function public.warmth_link__desk_who(p_kind text, p_ref text, p_target uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := p_target;
begin
  if v is null and p_kind = 'ask' and p_ref ~ '^[0-9a-f-]{36}$' and to_regclass('public.warmth_link_asks') is not null then execute 'select sender from public.warmth_link_asks where id = $1' into v using p_ref::uuid; end if;
  return v;
end $$;

-- p：{ act:'keep'|'remove', level?, days?, reason?, lift? }；days 0＝沒有期限
create or replace function public.warmth_link_desk_do(p_src text, p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d record; act text := p ->> 'act'; lv text := nullif(p ->> 'level', ''); days integer := coalesce((p ->> 'days')::integer, 0); why text := btrim(left(coalesce(p ->> 'reason', ''), 200));
  who uuid; what text; upto timestamptz; x uuid; done boolean;
begin
  if p ->> 'lift' is not null then   -- 解除限制
    update public.warmth_link_holds set lifted_at = now() where id = (p ->> 'lift')::bigint and lifted_at is null returning user_id, level into who, lv;
    if who is null then raise exception 'LINK_NOT_FOUND: 已經解除了'; end if;
    if public.warmth_link__held(who, 'hide') is null and public.warmth_link__held(who, 'stop') is null then perform public.warmth_link__quiet_set(who, 'hold', false); end if;
    perform public.warmth_link__letter(who, 'lift', '限制已解除', '好友功能已恢復正常。');
    return jsonb_build_object('ok', true);
  end if;
  select * into d from public.warmth_link__desk_rows() z where z.src = p_src and z.id = p_id;
  if d.id is null then raise exception 'LINK_NOT_FOUND: 找不到這筆檢舉'; end if;
  if act is null or act not in ('keep', 'remove') then raise exception 'LINK_BAD: 選一個處理方式'; end if;
  if lv is not null and lv not in ('warn', 'mute', 'hide', 'stop') then raise exception 'LINK_BAD: 沒有這種限制'; end if;
  who := public.warmth_link__desk_who(d.kind, d.ref, d.target);
  what := case d.kind when 'message' then '訊息' when 'moment' then '動態' when 'mcomment' then '留言' when 'ask' then '提問' when 'card' then '名片' when 'list' then '坑單' when 'match' then '配對名片' when 'theme' then '主題' when 'stickers' then '貼圖' when 'forge' then '小程式' when 'party' then '派對發言'
    when 'home' then '主頁' when 'work' then '作品' when 'guest' then '主頁留言' when 'gift' then '禮物附的話' when 'account' then '帳號' else '內容' end;
  done := d.kind <> 'account' and public.warmth_link__take(d.kind, d.ref, act = 'remove', who);
  if act = 'remove' and lv is not null and who is not null then
    upto := case when lv = 'warn' or days < 1 then null else now() + make_interval(days => least(days, 3650)) end;
    insert into public.warmth_link_holds(user_id, level, until, reason) values (who, lv, upto, why);
    if lv in ('hide', 'stop') then perform public.warmth_link__quiet_set(who, 'hold', true); end if;
  end if;
  if act = 'remove' and who is not null then
    perform public.warmth_link__letter(who, case when lv in ('mute', 'hide', 'stop') then 'hold' else 'removed' end,
      case lv when 'warn' then '帳號警告' when 'mute' then '暫停發言' when 'hide' then '帳號暫不公開' when 'stop' then '好友功能已停用' else what || '已移除' end,
      concat_ws(E'\n', case when done then '你的' || what || '因「' || d.reason || '」移除。' else '收到關於「' || d.reason || '」的檢舉。' end, nullif(why, ''),
        case when lv in ('mute', 'hide', 'stop') then case when upto is null then '沒有期限。' else '至 ' || to_char(upto at time zone 'Asia/Taipei', 'YYYY 年 FMMM 月 FMDD 日 HH24:MI') || '。' end end));
  end if;
  -- 同一件事一起結案，每位檢舉的人都收到結果；不透露處分內容
  for x in select distinct z.reporter from public.warmth_link__desk_rows() z where z.kind = d.kind and z.ref = d.ref and (z.state = 'open' or (z.src = p_src and z.id = p_id)) and z.reporter is not null loop
    perform public.warmth_link__letter(x, 'report', '檢舉結果', case when act = 'keep' then '你檢舉的' || what || '沒有違反規範。' when done then '你檢舉的' || what || '已移除。' else '你檢舉的帳號已處理。' end);
  end loop;
  update public.warmth_link_reports set state = case act when 'keep' then 'kept' else 'removed' end, done_at = now() where (kind = d.kind and ref = d.ref and (state = 'open' or done_at = now())) or (p_src = 'r' and id = p_id);
  update public.warmth_friend_reports set state = case act when 'keep' then 'kept' else 'removed' end, done_at = now()
    where (p_src = 'f' and id = p_id) or (state = 'open' and ((d.kind = 'message' and message_id::text = d.ref) or (d.kind = 'account' and message_id is null and target::text = d.ref)));
  if p_src = 'p' then update public.warmth_link_party_reports set state = case act when 'keep' then 'kept' else 'removed' end, done_at = now() where id = p_id or (state = 'open' and d.ref = room::text || ':' || n::text); end if;
  return jsonb_build_object('ok', true, 'who', who);
end $$;

-- 每天整理一次：結案 180 天後清掉證據；到期的「不公開」解除
create or replace function public.warmth_link_safety_sweep() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a integer; b integer; x uuid;
begin
  update public.warmth_link_reports set evidence = '{}', note = '' where state <> 'open' and done_at < now() - interval '180 days' and (evidence <> '{}' or note <> ''); get diagnostics a = row_count;
  update public.warmth_friend_reports set evidence = null where state <> 'open' and done_at < now() - interval '180 days' and evidence is not null; get diagnostics b = row_count;
  update public.warmth_link_party_reports set evidence = null where state <> 'open' and done_at < now() - interval '180 days' and evidence is not null;
  for x in select user_id from public.warmth_link_quiet where 'hold' = any (why) loop
    if public.warmth_link__held(x, 'hide') is null and public.warmth_link__held(x, 'stop') is null then perform public.warmth_link__quiet_set(x, 'hold', false); end if;
  end loop;
  delete from public.warmth_link_left where at < now() - interval '30 days';
  return jsonb_build_object('cleared', a + b);
end $$;

do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-safety', '23 18 * * *', 'select public.warmth_link_safety_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 資料匯出 ---------- */
create or replace function public.warmth_link__export_me(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('profile', jsonb_build_object('nickname', p.nickname, 'handle', p.handle, 'uid', p.uid, 'code', p.code, 'sign', p.sign, 'avatar', p.avatar, 'mood', p.mood, 'since', p.created_at),
    'privacy', coalesce(p.privacy, '{}'::jsonb) || jsonb_build_object('searchable', p.searchable, 'requests', p.requests_on, 'presence', p.presence),
    'settings', (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from public.warmth_link_prefs where user_id = p_me),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(b.label, public.warmth_link__name(b.blocked_id)), 'at', b.created_at) order by b.created_at), '[]'::jsonb) from public.warmth_link_blocks b where b.user_id = p_me))
  from public.warmth_link_profiles p where p.id = p_me
$$;
create or replace function public.warmth_link__export_safety(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    -- 證據裡只給後台看的（desk）不給；派對的證據可能是這一題的答案、猜中的人才看得到的話，也不給
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'reason', d.reason, 'note', d.note, 'content', case when d.src = 'p' then '{}'::jsonb else d.evidence - 'desk' end, 'state', d.state, 'at', d.at) order by d.at), '[]'::jsonb) from public.warmth_link__desk_rows() d where d.reporter = p_me),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'body', body, 'at', at) order by id), '[]'::jsonb) from public.warmth_link_letters where user_id = p_me),
    'holds', (select coalesce(jsonb_agg(jsonb_build_object('level', level, 'reason', reason, 'at', at, 'until', until, 'lifted', lifted_at) order by id), '[]'::jsonb) from public.warmth_link_holds where user_id = p_me))
$$;
create or replace function public.warmth_link__export_rooms(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'chan', r.chan, 'name', public.warmth_link__room_called(p_me, r.id), 'in', (select g.name from public.warmth_link_rooms g where g.id = r.parent), 'joined', m.joined_at,
      'people', (select coalesce(jsonb_object_agg(x.user_id, public.warmth_link__called(p_me, r.id, x.user_id)), '{}'::jsonb) from public.warmth_link_members x where x.room_id = r.id)) order by r.last_at desc nulls last), '[]'::jsonb)
    from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id where m.user_id = p_me and r.last_id > m.cleared_before_id))
$$;

-- 不屬於哪一組的零碎互動：表情回應、紅包與轉帳、聊天背景、一起錄音與電台
create or replace function public.warmth_link__export_play(p_me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o jsonb; x jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('emoji', e.emoji, 'text', left(m.body, 80), 'room', public.warmth_link__room_called(p_me, m.room_id), 'at', m.created_at) order by m.id), '[]'::jsonb) into x
    from public.warmth_friend_reactions e join public.warmth_link_messages m on m.id = e.mid where e.pid = p_me and public.warmth_link__sees(m, p_me);
  o := jsonb_build_object('reactions', x);
  select coalesce(jsonb_agg(jsonb_build_object('kind', case p.kind when 'transfer' then '轉帳' else '紅包' end, 'to', case when p.to_id is null then null else public.warmth_link__called(p_me, p.room_id, p.to_id) end,
      'room', public.warmth_link__room_called(p_me, p.room_id), 'total', p.total, 'claimed', p.claimed_total, 'refunded', p.refunded, 'note', p.note, 'at', p.created_at) order by p.id), '[]'::jsonb) into x
    from public.warmth_link_packets p where p.sender_id = p_me;
  o := o || jsonb_build_object('packets', x);
  select coalesce(jsonb_agg(jsonb_build_object('kind', case p.kind when 'transfer' then '轉帳' else '紅包' end, 'from', case when p.sender_id is null then null else public.warmth_link__called(p_me, p.room_id, p.sender_id) end, 'amount', c.amount, 'at', c.created_at) order by c.created_at), '[]'::jsonb) into x
    from public.warmth_link_claims c join public.warmth_link_packets p on p.id = c.packet_id where c.user_id = p_me;
  o := o || jsonb_build_object('claims', x);
  if to_regclass('public.warmth_link_backdrops') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''room'', public.warmth_link__room_called($1, room_id), ''bg'', bg, ''at'', at) order by at), ''[]''::jsonb) from public.warmth_link_backdrops where owner = $1' into x using p_me;
    o := o || jsonb_build_object('backdrops', x);
  end if;
  if to_regclass('warmth_studio_private.projects') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''title'', title, ''at'', created_at) order by created_at), ''[]''::jsonb) from warmth_studio_private.projects where $1 in (host, guest)' into x using p_me;
    o := o || jsonb_build_object('recordings', x);
  end if;
  if to_regclass('warmth_air_private.shows') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''title'', title, ''at'', created) order by created), ''[]''::jsonb) from warmth_air_private.shows where owner = $1' into x using p_me;
    o := o || jsonb_build_object('shows', x);
  end if;
  return o;
end $$;

-- 不帶 p_part：開始一次匯出，回傳有哪些部分；之後六小時內一份一份拿
create or replace function public.warmth_link_export(p_part text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__self_id(); out jsonb;
begin
  if p_part is null then
    perform public.warmth_link__hit(v_me, 'export', 6, interval '1 day', '今天匯出太多次了，明天再試');
    return jsonb_build_object('parts', (select coalesce(jsonb_agg(z.k order by z.k), '[]'::jsonb) from (select distinct substr(proname::text, 21) k from pg_catalog.pg_proc
      where pronamespace = 'public'::regnamespace and proname ~ '^warmth_link__export_[a-z_]{2,30}$' and pg_catalog.oidvectortypes(proargtypes) = 'uuid') z));
  end if;
  if p_part !~ '^[a-z_]{2,30}$' or to_regprocedure('public.warmth_link__export_' || p_part || '(uuid)') is null then raise exception 'LINK_NOT_FOUND: 沒有這份資料'; end if;
  if not exists (select from public.warmth_link_rate where user_id = v_me and what = 'export' and at > clock_timestamp() - interval '6 hours') then raise exception 'LINK_BAD: 請重新開始匯出'; end if;
  perform public.warmth_link__hit(v_me, 'export_part', 400, interval '1 day', '今天匯出太多次了，明天再試');
  execute format('select public.%I($1)', 'warmth_link__export_' || p_part) into out using v_me;
  return coalesce(out, '{}'::jsonb);
end $$;

-- 匯出時讀聊天與檔案：看得到什麼完全照原本的函式，差別只有好友功能停用時也讀得到自己的
create or replace function public.warmth_link_export_read(p_what text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.warmth_link__self_id(); out jsonb;
begin
  if not exists (select from public.warmth_link_rate where user_id = v_me and what = 'export' and at > clock_timestamp() - interval '6 hours') then raise exception 'LINK_BAD: 請重新開始匯出'; end if;
  perform set_config('warmth.takeout', '1', true);
  if p_what = 'messages' then out := public.warmth_link_messages(p_room => (p ->> 'room')::uuid, p_before => (p ->> 'before')::bigint, p_limit => 100);
  elsif p_what = 'asset' then out := public.warmth_link_asset((p ->> 'id')::bigint);
  elsif p_what = 'media' then out := public.warmth_link_media(p_id => (p ->> 'id')::uuid, p_part => coalesce((p ->> 'part')::integer, 0));
  elsif p_what = 'blob' then out := public.warmth_link_mini_blob((p ->> 'id')::uuid);
  elsif p_what = 'file' then out := public.warmth_link_mini_file(p_id => (p ->> 'id')::uuid, p_part => coalesce((p ->> 'part')::integer, 0));
  else raise exception 'LINK_NOT_FOUND: 沒有這份資料'; end if;
  perform set_config('warmth.takeout', '', true);
  return out;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_holds', 'warmth_link_letters', 'warmth_link_quiet', 'warmth_link_left', 'warmth_link_gone_ids'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__gate', 'warmth_link__uid', 'warmth_link__held', 'warmth_link__self_id', 'warmth_link__until', 'warmth_link__me', 'warmth_link__hush', 'warmth_link__wrote', 'warmth_link__new_file', 'warmth_link__hush_text',
    'warmth_link__quiet_set', 'warmth_link__quiet_keep', 'warmth_link__quiet_pick', 'warmth_link__is_quiet', 'warmth_link__can', 'warmth_link__moment_lets', 'warmth_link__fading',
    'warmth_link__brief', 'warmth_link_fading', 'warmth_link__room_called', 'warmth_link_ai_center', 'warmth_link_ai_stop', 'warmth_link__ai_noted',
    'warmth_link_ai_read', 'warmth_link__session', 'warmth_link_devices', 'warmth_link__ua', 'warmth_link_device_drop', 'warmth_link__rest', 'warmth_link__push',
    'warmth_link__room_new', 'warmth_link__pester', 'warmth_link__can_own', 'warmth_link__room_pass', 'warmth_link__gone_id', 'warmth_link__export_play', 'warmth_link__room_left', 'warmth_link__room_back', 'warmth_link__letter', 'warmth_link_standing', 'warmth_link__take',
    'warmth_link__desk_rows', 'warmth_link_desk', 'warmth_link__desk_who', 'warmth_link_desk_do', 'warmth_link_safety_sweep', 'warmth_link__export_me',
    'warmth_link__export_safety', 'warmth_link__export_rooms', 'warmth_link_export', 'warmth_link_export_read']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') and f.proname <> all (array['warmth_link_desk', 'warmth_link_desk_do', 'warmth_link_safety_sweep', 'warmth_link__ai_noted']) then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.proname = any (array['warmth_link_desk', 'warmth_link_desk_do', 'warmth_link_safety_sweep', 'warmth_link__ai_noted']) then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

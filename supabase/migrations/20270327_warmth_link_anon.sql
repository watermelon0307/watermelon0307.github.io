-- 匿名箱與年度回顧。
-- 需要 20270104、20270109、20270311、20270312。動態、坑單、周邊、禮物在的話，年度回顧會用到；不在就跳過那一頁。可以重複執行。
--
-- 匿名箱一定要成立的事：
-- · 主人查不到是誰投的。給主人的只有：伺服器隨機產生的信件編號、內容、哪一天送到，和主人自己做過的事。
--   沒有時間、沒有先後（同一天照編號排，編號是亂數），不說寄件人還在不在，也不說兩封信是不是同一個人。擋下來的事只告訴投信的人。
-- · 信不是馬上送到：整點和半點一起收，至少留 5 分鐘。主人沒辦法拿「剛剛誰在線上」去對時間，所以投信那一刻不喚醒、也不推播。
-- · 「不收這個人的信」是擋一封信背後的人，一封一筆。那個人之後照樣投得進來，看起來一切正常，主人收不到就是了。
-- · 封鎖、刪好友、刪帳號，都不會讓已經送到的信不見：信一不見就知道是誰了。
-- · 檢舉一封信，回報裡的 target 是空的：封鎖陌生人的條件之一是「我檢舉過他」，寫進去就能拿封鎖一個一個試出來。
--   管理員處理時，用 warmth_link_reports（kind = 'anon'）的 ref 找 warmth_link_anon.id，再看 sender。投信的人投之前就看得到這件事。
-- · 受保護的帳號：不管是投信的還是收信的，都只能跟好友。
begin;
set local lock_timeout = '5s';

create table if not exists public.warmth_link_anon_boxes (
  user_id uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  open boolean not null default false,
  who text not null default 'friends' check (who in ('friends', 'link', 'all')),   -- 好友一定可以；link＝拿到連結的人；all＝看得到入口的人都可以
  prompt text not null default '' check (char_length(prompt) <= 60),
  code text not null unique check (code ~ '^[2-9A-HJ-NP-Z]{12}$'),
  made_at timestamptz not null default now(),
  changed_at timestamptz not null default now()
);

create table if not exists public.warmth_link_anon (
  id uuid primary key default gen_random_uuid(),        -- 主人看得到的編號，和投信的手機送來的 client 沒有關係
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  sender uuid references public.warmth_link_profiles(id) on delete set null,   -- 只有這個檔案的函式碰得到；任何給主人的回傳都不能帶出來
  client uuid not null,
  text text not null check (char_length(text) between 1 and 300),
  held boolean not null default false,                  -- 有難聽的話或連結：主人自己決定要不要打開
  void boolean not null default false,                  -- 主人不收這個人的信：投信的人看起來一切正常
  at timestamptz not null default now(),                -- 投進去的時間，只給投信的人看
  shown_at timestamptz not null,                        -- 哪一班收信送到
  seen_at timestamptz,
  opened_at timestamptz,
  aside_at timestamptz,
  gone_at timestamptz,                                  -- 主人丟掉
  off_at timestamptz,                                   -- 投信的人從自己的列表收掉
  answer text not null default '' check (char_length(answer) <= 1000),
  place text check (place in ('page', 'only')),         -- 回答放在箱子的頁面上，或只給投信的人
  moment uuid,                                          -- 也發成了哪一則動態
  answered_at timestamptz,
  edited_at timestamptz,
  read_at timestamptz,                                  -- 投信的人看過回答了；不告訴主人
  hidden_at timestamptz,                                -- 太多人檢舉，先從頁面上藏起來
  reported_at timestamptz,                              -- 主人檢舉過：留著，不清掉
  check ((answered_at is null) = (place is null))
);
create index if not exists warmth_link_anon_owner on public.warmth_link_anon (owner, shown_at);
create index if not exists warmth_link_anon_page on public.warmth_link_anon (owner, answered_at) where answered_at is not null;
create index if not exists warmth_link_anon_sender on public.warmth_link_anon (sender, at);
create unique index if not exists warmth_link_anon_client on public.warmth_link_anon (sender, client) where sender is not null;

-- 不收誰的信：一封信一筆。同一個人的兩封信擋兩次就是兩筆，主人不會因此知道是同一個人
create table if not exists public.warmth_link_anon_blocks (
  letter uuid primary key,
  owner uuid not null references public.warmth_link_profiles(id) on delete cascade,
  sender uuid references public.warmth_link_profiles(id) on delete set null,
  excerpt text not null default '' check (char_length(excerpt) <= 40),
  at timestamptz not null default now()
);
create index if not exists warmth_link_anon_blocks_of on public.warmth_link_anon_blocks (owner, sender);

/* ---------- 小工具 ---------- */
-- 下一次收信：整點和半點
create or replace function public.warmth_link__anon_slot(p_lead interval default interval '0') returns timestamptz
language sql stable security definer set search_path = '' as $$
  select to_timestamp((floor(extract(epoch from now() + p_lead) / 1800) + 1) * 1800)
$$;
create or replace function public.warmth_link__anon_day(p timestamptz) returns date
language sql immutable set search_path = '' as $$ select (p at time zone 'Asia/Taipei')::date $$;
-- 留換行，其他控制字元變空白；空行最多一行。看不見的字、會讓整行左右顛倒的字拿掉（U+200D 是表情符號要用的，留著）；拿掉以後什麼都看不到就當作沒寫
create or replace function public.warmth_link__anon_text(p text) returns text
language sql immutable set search_path = '' as $$
  select case when t ~ '[^\s\u00A0\u115F\u1160\u1680\u2000-\u200A\u200D\u202F\u205F\u2800\u3000\u3164\uFE00-\uFE0F\uFFA0]' then t else '' end from (select btrim(regexp_replace(regexp_replace(regexp_replace(
    replace(coalesce(p, ''), E'\r\n', E'\n'), '[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]+', '', 'g'), '[\x01-\x09\x0B-\x1F\x7F\u2028\u2029]+', ' ', 'g'), '\n[ \n]*\n', E'\n\n', 'g'), E' \n\u3000') as t) x
$$;
create or replace function public.warmth_link__anon_uuid(p text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then p::uuid end
$$;
-- 難聽的話、威脅、連結：不擋，但是要主人自己決定打開。中間塞空白、標點、看不見的字，或寫成全形也認得
create or replace function public.warmth_link__anon_rude(p text) returns boolean
language sql immutable set search_path = '' as $$
  select t ~ '(https?://|www\.|[a-z0-9-]+\.(com|net|org|tw|cn|hk|cc|io|me|xyz|top|link|shop|app)(?![a-z0-9]))'
    or regexp_replace(t, '[\s,.!?~*_|/\\=+()<>\[\]{}"''`@#$%^&:;，。、！？…～·．：；（）「」『』—-]+', '', 'g') ~
      ('幹你|干你娘|操你|操妳|肏|雞掰|鸡掰|機掰|机掰|你媽死|你妈死|死全家|全家死|(?<!過|出|回|过)去死(?!亡|掉的)|怎麼不死|怎么不死|死一死|早點死|早点死|去自殺|去自杀|跳樓吧|跳楼吧'
      || '|賤人|贱人|賤貨|贱货|婊子|臭婊|蕩婦|荡妇|破麻|母豬|母猪|妓女|公車妹|智障|白痴|白癡|腦殘|脑残|低能兒|低能儿|人渣|敗類|败类|雜種|杂种|王八蛋|狗雜|你是垃圾|垃圾人|醜八怪|丑八怪|死胖子|死肥|肥豬|肥猪|死三八|噁心死|恶心死|看到你就想吐'
      || '|強姦|强奸|強暴你|强暴你|輪姦|轮奸|約炮|约炮|約砲|裸照|裸體照|裸体照|打死你|殺了你|杀了你|殺死你|杀死你|砍死你|弄死你|打斷你|打断你|知道你住哪|知道你家在'
      || '|fuck|bitch|slut|whore|retard|faggot|cunt|nmsl|cnm|killyourself|kys(?![a-z])')
    from (select normalize(lower(regexp_replace(coalesce(p, ''), '[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE00-\uFE0F\uFEFF]', '', 'g')), nfkc) as t) x
$$;
-- 這個人現在能不能投：沒開、換了連結、被封鎖、受保護，外面看起來都一樣
create or replace function public.warmth_link__anon_may(p_me uuid, b public.warmth_link_anon_boxes, p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(b.user_id is not null and b.open and b.user_id <> p_me and not public.warmth_link__is_blocked(p_me, b.user_id) and (public.warmth_link__is_friend(b.user_id, p_me)
    or (not public.warmth_link__minor(p_me) and not public.warmth_link__minor(b.user_id) and (b.who = 'all' or (b.who = 'link' and b.code = p_code)))), false)
$$;
create or replace function public.warmth_link__anon_find(p_me uuid, p_user uuid, p_code text) returns public.warmth_link_anon_boxes
language plpgsql stable security definer set search_path = '' as $$
declare b public.warmth_link_anon_boxes; c text := left(upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')), 40);
begin
  if p_user is not null then select * into b from public.warmth_link_anon_boxes where user_id = p_user;
  elsif c <> '' then select * into b from public.warmth_link_anon_boxes where code = c; end if;
  if b.user_id = p_me or public.warmth_link__anon_may(p_me, b, c) then return b; end if;
  raise exception 'LINK_NOT_FOUND: 這個匿名箱沒有開，或是連結換過了';
end $$;
create or replace function public.warmth_link__anon_code() returns text
language sql volatile security definer set search_path = '' as $$
  select string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', (get_byte(r.b, case when i < 6 then i else i + 3 end) & 31) + 1, 1), '' order by i)   -- 避開 uuid 裡固定的那兩個位元組
    from (select uuid_send(gen_random_uuid()) as b) r, generate_series(0, 11) i
$$;
-- 名片：頭像只給這台裝置還沒看過的
create or replace function public.warmth_link__anon_who(p_me uuid, p_id uuid, p_known jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'remark', nullif(f.remark, ''), 'nick', nullif(x.nick, ''), 'friend', f.friend_id is not null, 'face', h.face,
      'avatar', case when h.face is distinct from p_known ->> p.id::text then p.avatar end))
    from public.warmth_link_profiles p
    left join public.warmth_link_friends f on f.user_id = p_me and f.friend_id = p.id
    left join public.warmth_link_pairs x on x.a = least(p_me, p.id) and x.b = greatest(p_me, p.id)
    cross join lateral (select left(md5(coalesce(p.avatar, '')), 10) as face) h
   where p.id = p_id
$$;
-- 也發成了動態：這個人看得到才給編號，不然點了只會看到「看不到這則動態」
create or replace function public.warmth_link__anon_post(p_me uuid, p_id uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare ok boolean;
begin
  if p_id is null or to_regclass('public.warmth_link_moments') is null then return null; end if;
  execute 'select public.warmth_link__moment_ok($1, m) from public.warmth_link_moments m where m.id = $2' into ok using p_me, p_id;
  return case when ok then p_id end;
exception when undefined_function or undefined_table or undefined_column then return null;
end $$;
-- 一封信，給主人看的樣子。欄位一個一個寫出來：不能用 to_jsonb，寄件人和時間都在同一列
create or replace function public.warmth_link__anon_letter(l public.warmth_link_anon) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', l.id, 'day', public.warmth_link__anon_day(l.shown_at), 'fresh', case when l.seen_at is null then true end,
    'held', case when l.held then true end, 'text', case when not l.held or l.opened_at is not null then l.text end,
    'aside', case when l.aside_at is not null then true end, 'blocked', case when exists (select from public.warmth_link_anon_blocks where letter = l.id) then true end,
    'reported', case when l.reported_at is not null then true end,
    'answer', nullif(l.answer, ''), 'place', l.place, 'post', public.warmth_link__anon_post(l.owner, l.moment), 'answered', public.warmth_link__anon_day(l.answered_at),
    'edited', case when l.edited_at is not null then true end, 'hidden', case when l.hidden_at is not null then true end))
$$;
-- 主人拿得到的信：已經送到、沒有擋掉、沒有丟掉
create or replace function public.warmth_link__anon_mine(p_me uuid, p_id uuid, p_gone boolean default false) returns public.warmth_link_anon
language plpgsql volatile security definer set search_path = '' as $$
declare l public.warmth_link_anon;
begin
  select * into l from public.warmth_link_anon where id = p_id and owner = p_me and not void and shown_at <= now() and (p_gone or gone_at is null) for update;
  if l.id is null then raise exception 'LINK_NOT_FOUND: 這封信已經不在了'; end if;
  return l;
end $$;

/* ---------- 我的箱子 ---------- */
create or replace function public.warmth_link_anon() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_link_anon_boxes; n jsonb;
begin
  select * into b from public.warmth_link_anon_boxes where user_id = me;
  select jsonb_build_object('fresh', count(*) filter (where answered_at is null and aside_at is null and seen_at is null), 'wait', count(*) filter (where answered_at is null and aside_at is null),
      'aside', count(*) filter (where answered_at is null and aside_at is not null), 'done', count(*) filter (where answered_at is not null),
      'blocks', (select count(*) from public.warmth_link_anon_blocks where owner = me)) into n
    from public.warmth_link_anon where owner = me and not void and gone_at is null and shown_at <= now();
  return jsonb_build_object('n', n, 'next', public.warmth_link__anon_slot(),
    'box', jsonb_strip_nulls(jsonb_build_object('open', coalesce(b.open, false), 'who', coalesce(b.who, 'friends'), 'prompt', coalesce(b.prompt, ''), 'code', b.code, 'only', case when public.warmth_link__minor(me) then true end)),
    'sent', (select jsonb_build_object('n', count(*), 'fresh', count(*) filter (where answered_at is not null and gone_at is null and read_at is null)) from public.warmth_link_anon
       where sender = me and off_at is null and not public.warmth_link__is_blocked(me, owner)),
    'pals', (select coalesce(jsonb_agg(f.friend_id order by x.changed_at desc), '[]'::jsonb) from public.warmth_link_friends f join public.warmth_link_anon_boxes x on x.user_id = f.friend_id and x.open
       where f.user_id = me and not public.warmth_link__is_blocked(me, f.friend_id)));
end $$;

-- p_patch：open、who、prompt、code（true＝換一個連結，舊的就打不開了）
create or replace function public.warmth_link_anon_set(p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_link_anon_boxes; p jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'LINK_BAD: 設定的格式不對'; end if;
  perform public.warmth_link__hit(me, 'anon_set', 120, interval '1 day', '今天改太多次了，明天再改');
  insert into public.warmth_link_anon_boxes(user_id, code) values (me, public.warmth_link__anon_code()) on conflict (user_id) do nothing;
  select * into b from public.warmth_link_anon_boxes where user_id = me for update;
  if p ? 'open' then b.open := p -> 'open' = 'true'::jsonb; end if;
  if p ? 'who' then
    if coalesce(p ->> 'who', '') not in ('friends', 'link', 'all') then raise exception 'LINK_BAD: 選一下誰可以投'; end if;
    b.who := p ->> 'who';
  end if;
  if public.warmth_link__minor(me) then b.who := 'friends'; end if;
  if p ? 'prompt' then b.prompt := public.warmth_link__line(public.warmth_link__anon_text(p ->> 'prompt'), 60); perform public.warmth_link__safe(b.prompt); end if;
  if p -> 'code' = 'true'::jsonb then b.code := public.warmth_link__anon_code(); end if;
  update public.warmth_link_anon_boxes set open = b.open, who = b.who, prompt = b.prompt, code = b.code, changed_at = now() where user_id = me;
  return public.warmth_link_anon();
end $$;

-- 信：wait 還沒回、aside 放一邊、done 回過。p_after＝上一頁最後一封的編號
create or replace function public.warmth_link_anon_letters(p_tab text default 'wait', p_after uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_anon; ids uuid[]; more boolean; o jsonb;
begin
  if coalesce(p_tab, '') not in ('wait', 'aside', 'done') then raise exception 'LINK_BAD: 沒有這一頁'; end if;
  if p_after is not null then
    select * into c from public.warmth_link_anon where id = p_after and owner = me and not void;
    if c.id is null then return jsonb_build_object('items', '[]'::jsonb, 'more', false); end if;
  end if;
  -- 還沒回的照哪一天送到，同一天照編號（亂數）：先後看不出來。另外兩種照主人自己做事的時間
  select array_agg(x.id order by x.o) into ids from (
    select l.id, row_number() over (order by case p_tab when 'done' then l.answered_at when 'aside' then l.aside_at else public.warmth_link__anon_day(l.shown_at)::timestamptz end desc, l.id) as o
      from public.warmth_link_anon l
     where l.owner = me and not l.void and l.gone_at is null and l.shown_at <= now()
       and case p_tab when 'done' then l.answered_at is not null when 'aside' then l.answered_at is null and l.aside_at is not null else l.answered_at is null and l.aside_at is null end
       and (c.id is null or case p_tab
         when 'done' then (l.answered_at, c.id) < (c.answered_at, l.id)
         when 'aside' then (l.aside_at, c.id) < (c.aside_at, l.id)
         else (public.warmth_link__anon_day(l.shown_at), c.id) < (public.warmth_link__anon_day(c.shown_at), l.id) end)
     order by 2 limit 31) x;
  more := coalesce(cardinality(ids), 0) > 30; ids := ids[1:30];
  select coalesce(jsonb_agg(public.warmth_link__anon_letter(l) order by u.o), '[]'::jsonb) into o from unnest(ids) with ordinality u(id, o) join public.warmth_link_anon l on l.id = u.id;
  update public.warmth_link_anon set seen_at = now() where id = any (ids) and seen_at is null;
  return jsonb_build_object('items', o, 'more', more);
end $$;

-- 有難聽的話的那幾封：主人自己決定打開
create or replace function public.warmth_link_anon_open(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_anon;
begin
  l := public.warmth_link__anon_mine(me, p_id);
  l.opened_at := coalesce(l.opened_at, now());
  update public.warmth_link_anon set opened_at = l.opened_at where id = l.id;
  return public.warmth_link__anon_letter(l);
end $$;

-- 回答，或改掉回過的。p_place：page 放在箱子的頁面上、only 只給投信的人；p_moment 是同時發成的那一則動態
create or replace function public.warmth_link_anon_answer(p_id uuid, p_text text, p_place text default 'page', p_moment uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_anon; t text := public.warmth_link__anon_text(p_text); first boolean; own boolean := false;
begin
  if t = '' then raise exception 'LINK_BAD: 寫下回答'; end if;
  if char_length(t) > 1000 then raise exception 'LINK_TOO_BIG: 回答最多 1000 字'; end if;
  if coalesce(p_place, '') not in ('page', 'only') then raise exception 'LINK_BAD: 選一下回答放在哪裡'; end if;
  perform public.warmth_link__safe(t);
  l := public.warmth_link__anon_mine(me, p_id);
  if l.held and l.opened_at is null then raise exception 'LINK_BAD: 先把信打開再回答'; end if;
  perform public.warmth_link__hit(me, 'anon_answer', 300, interval '1 day', '今天回得夠多了，明天再回');
  if p_moment is not null and to_regclass('public.warmth_link_moments') is not null then
    execute 'select exists (select from public.warmth_link_moments where id = $1 and author = $2)' into own using p_moment, me;
  end if;
  if p_moment is not null and not own then raise exception 'LINK_NOT_FOUND: 找不到剛剛發的那則動態'; end if;
  first := l.answered_at is null;
  l.edited_at := case when first then null when l.answer <> t then now() else l.edited_at end;
  l.answer := t; l.place := p_place; l.moment := coalesce(p_moment, l.moment); l.answered_at := coalesce(l.answered_at, now()); l.aside_at := null;
  update public.warmth_link_anon set answer = l.answer, place = l.place, moment = l.moment, answered_at = l.answered_at, edited_at = l.edited_at, aside_at = null where id = l.id;
  -- 晚 1 到 11 分鐘才通知：兩個人坐在一起時，一回答對方的手機就響，等於說出來了。內容也不說是誰的箱子
  if first and l.sender is not null and not public.warmth_link__is_blocked(me, l.sender) then
    perform public.warmth_link__push(array[l.sender], 'home', '匿名箱', '你投的一封信有回答了', '/link/social/anon=sent', 'anon-answer:' || l.id, make_interval(secs => 60 + floor(random() * 600)));
  end if;
  return public.warmth_link__anon_letter(l);
end $$;

-- 對一封信做什麼：aside 放一邊、back 拿回來、drop 丟掉、undrop 復原、block 不收這個人的信、unblock 再收、page 放到頁面上、only 從頁面拿下來、take 收回回答
create or replace function public.warmth_link_anon_act(p_id uuid, p_do text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_anon; k text := coalesce(p_do, '');
begin
  if k not in ('aside', 'back', 'drop', 'undrop', 'block', 'unblock', 'page', 'only', 'take') then raise exception 'LINK_BAD: 不能這樣做'; end if;
  perform public.warmth_link__hit(me, 'anon_act', 600, interval '1 hour', '動作太快了，等一下再試');
  if k = 'unblock' then   -- 信清掉之後也還能解除
    delete from public.warmth_link_anon_blocks where letter = p_id and owner = me; return jsonb_build_object('id', p_id);
  end if;
  l := public.warmth_link__anon_mine(me, p_id, k = 'undrop');
  if k in ('page', 'only', 'take') and l.answered_at is null then raise exception 'LINK_BAD: 這封信還沒回答'; end if;
  if k = 'block' then
    perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
    if (select count(*) from public.warmth_link_anon_blocks where owner = me) >= 500 then raise exception 'LINK_LIMIT: 不收的名單滿了，先放出幾個'; end if;
    insert into public.warmth_link_anon_blocks(letter, owner, sender, excerpt) values (l.id, me, l.sender, case when l.held and l.opened_at is null then '' else left(regexp_replace(l.text, '\s+', ' ', 'g'), 40) end) on conflict (letter) do nothing;
    if l.answered_at is null then l.gone_at := now(); end if;   -- 沒回的那封一起丟掉；復原是 unblock 加 undrop
  elsif k = 'take' then
    l.answer := ''; l.place := null; l.moment := null; l.answered_at := null; l.edited_at := null; l.hidden_at := null; l.read_at := null;
    if l.sender is not null then perform public.warmth_link__push_off(l.sender, 'anon-answer:' || l.id); end if;
  elsif k in ('page', 'only') then l.place := k;
  elsif k in ('aside', 'back') then l.aside_at := case when k = 'aside' then coalesce(l.aside_at, now()) end;
  else l.gone_at := case when k = 'drop' then coalesce(l.gone_at, now()) end;
    if k = 'drop' and l.sender is not null then perform public.warmth_link__push_off(l.sender, 'anon-answer:' || l.id); end if;
  end if;
  update public.warmth_link_anon set answer = l.answer, place = l.place, moment = l.moment, answered_at = l.answered_at, edited_at = l.edited_at, hidden_at = l.hidden_at, read_at = l.read_at, aside_at = l.aside_at, gone_at = l.gone_at where id = l.id;
  return public.warmth_link__anon_letter(l);
end $$;

create or replace function public.warmth_link_anon_blocks() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.letter, 'text', b.excerpt, 'day', public.warmth_link__anon_day(b.at)) order by b.at desc, b.letter), '[]'::jsonb)
    from (select public.warmth_link__me() as id) me join public.warmth_link_anon_blocks b on b.owner = me.id
$$;

/* ---------- 別人的箱子 ---------- */
-- 箱子的頁面：主人、那句話、公開的問答。mine 只標自己投的，別人的不說
create or replace function public.warmth_link_anon_box(p_user uuid default null, p_code text default null, p_after uuid default null, p_limit integer default 20) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_link_anon_boxes; c public.warmth_link_anon; lim integer := least(greatest(coalesce(p_limit, 20), 1), 40); o jsonb; trail boolean := false; own boolean;
begin
  perform public.warmth_link__hit(me, 'anon_box', 600, interval '1 hour', '看得太快了，等一下再看');
  b := public.warmth_link__anon_find(me, p_user, p_code); own := b.user_id = me;
  if p_after is not null then select * into c from public.warmth_link_anon where id = p_after and owner = b.user_id and answered_at is not null; end if;
  select coalesce(jsonb_agg(q.j order by q.o), '[]'::jsonb) into o from (
    select row_number() over (order by l.answered_at desc, l.id) as o, jsonb_strip_nulls(jsonb_build_object('id', l.id, 'ask', l.text, 'answer', l.answer, 'day', public.warmth_link__anon_day(l.answered_at),
        'edited', case when l.edited_at is not null then true end, 'mine', case when l.sender = me then true end)) as j
      from public.warmth_link_anon l
     where l.owner = b.user_id and l.answered_at is not null and l.place = 'page' and l.gone_at is null and l.hidden_at is null and (p_after is null or (l.answered_at, c.id) < (c.answered_at, l.id))
     order by 1 limit lim + 1) q;
  -- 我開著來訪足跡：從主頁點進來投信，對方的訪客裡會有今天的我。投之前要說
  if not own and to_regclass('public.warmth_link_homes') is not null then
    begin execute 'select visits from public.warmth_link_homes where user_id = $1' into trail using me; exception when undefined_column then trail := false; end;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('owner', public.warmth_link__anon_who(me, b.user_id), 'open', b.open, 'who', b.who, 'prompt', b.prompt, 'mine', case when own then true end, 'code', case when own then b.code end,
      'next', public.warmth_link__anon_slot(interval '5 minutes'), 'trail', case when trail then true end))
    || jsonb_build_object('items', case when jsonb_array_length(o) > lim then o - lim else o end, 'more', jsonb_array_length(o) > lim);
end $$;

-- 投一封。有難聽的話或連結時先不存，回 { rude: true } 讓人改；p_sure 還是要投，主人那邊會先蓋著
create or replace function public.warmth_link_anon_ask(p_user uuid, p_code text, p_text text, p_client uuid, p_sure boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); b public.warmth_link_anon_boxes; l public.warmth_link_anon; t text := public.warmth_link__anon_text(p_text);
begin
  if p_client is null then raise exception 'LINK_BAD: 這封信的格式不對'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into l from public.warmth_link_anon where sender = me and client = p_client;
  if l.id is not null then return jsonb_build_object('id', l.id, 'due', l.shown_at); end if;   -- 斷線重送
  b := public.warmth_link__anon_find(me, p_user, p_code);
  if b.user_id = me then raise exception 'LINK_BAD: 這是你自己的匿名箱'; end if;
  if t = '' then raise exception 'LINK_BAD: 寫點什麼再投'; end if;
  if char_length(t) > 300 then raise exception 'LINK_TOO_BIG: 一封信最多 300 字'; end if;
  perform public.warmth_link__safe(t);
  l.held := public.warmth_link__anon_rude(t);
  if l.held and not coalesce(p_sure, false) then return jsonb_build_object('rude', true); end if;
  if (select count(*) from public.warmth_link_anon where sender = me and owner = b.user_id and at > now() - interval '1 day') >= 3 then raise exception 'LINK_RATE: 一天最多投三封給同一個人，明天再投'; end if;
  perform public.warmth_link__hit(me, 'anon', 20, interval '1 day', '今天投得夠多了，明天再投');
  if (select count(*) from public.warmth_link_anon where owner = b.user_id and answered_at is null and gone_at is null and not void) >= 500 then raise exception 'LINK_LIMIT: 這個匿名箱塞滿了，過一陣子再投'; end if;
  l.void := exists (select from public.warmth_link_anon_blocks where owner = b.user_id and sender = me);
  l.shown_at := public.warmth_link__anon_slot(interval '5 minutes');
  insert into public.warmth_link_anon(owner, sender, client, text, held, void, shown_at) values (b.user_id, me, p_client, t, l.held, l.void, l.shown_at) returning * into l;
  -- 同一班的信合成一則通知，到了收信的時間才送
  if not l.void then perform public.warmth_link__push(array[b.user_id], 'home', '匿名箱', '收到新的信', '/link/social/anon', 'anon:' || extract(epoch from l.shown_at)::bigint, l.shown_at - now()); end if;
  return jsonb_build_object('id', l.id, 'due', l.shown_at);
end $$;

-- 我投過的。被丟掉、放一邊、擋掉，都只看得到「還沒回」
create or replace function public.warmth_link_anon_sent(p_after uuid default null, p_known jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); c public.warmth_link_anon; ids uuid[]; more boolean; o jsonb; who jsonb;
begin
  if p_after is not null then select * into c from public.warmth_link_anon where id = p_after and sender = me; end if;
  select array_agg(x.id order by x.at desc, x.id) into ids from (
    select l.id, l.at from public.warmth_link_anon l where l.sender = me and l.off_at is null and not public.warmth_link__is_blocked(me, l.owner) and (p_after is null or (l.at, c.id) < (c.at, l.id))
     order by l.at desc, l.id limit 31) x;
  more := coalesce(cardinality(ids), 0) > 30; ids := ids[1:30];
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', l.id, 'to', l.owner, 'text', l.text, 'at', l.at, 'due', case when l.shown_at > now() then l.shown_at end,
      'state', case when l.shown_at > now() then 'way' when l.answered_at is null then 'sent' when l.gone_at is not null then 'back' else 'done' end)
      || case when l.answered_at is not null and l.gone_at is null then jsonb_build_object('answer', l.answer, 'day', public.warmth_link__anon_day(l.answered_at), 'page', l.place = 'page' and l.hidden_at is null,
        'post', public.warmth_link__anon_post(me, l.moment), 'fresh', l.read_at is null, 'edited', case when l.edited_at is not null then true end) else '{}'::jsonb end) order by u.o), '[]'::jsonb) into o
    from unnest(ids) with ordinality u(id, o) join public.warmth_link_anon l on l.id = u.id;
  select coalesce(jsonb_object_agg(x.owner, public.warmth_link__anon_who(me, x.owner, case when jsonb_typeof(p_known) = 'object' then p_known else '{}'::jsonb end)), '{}'::jsonb) into who
    from (select distinct owner from public.warmth_link_anon where id = any (ids)) x;
  update public.warmth_link_anon set read_at = now() where id = any (ids) and answered_at is not null and gone_at is null and read_at is null;
  return jsonb_build_object('items', o, 'more', more, 'people', who);
end $$;

-- recall 還沒送到之前拿回來（整封刪掉，字還給手機）、off 從我的列表收掉、on 放回來
create or replace function public.warmth_link_anon_sent_act(p_id uuid, p_do text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_anon;
begin
  if coalesce(p_do, '') not in ('recall', 'off', 'on') then raise exception 'LINK_BAD: 不能這樣做'; end if;
  select * into l from public.warmth_link_anon where id = p_id and sender = me for update;
  if l.id is null then raise exception 'LINK_NOT_FOUND: 找不到這封信'; end if;
  if p_do = 'recall' then
    if l.shown_at <= now() then raise exception 'LINK_TOO_LATE: 信已經送到了，拿不回來'; end if;
    delete from public.warmth_link_anon where id = l.id;
    if not exists (select from public.warmth_link_anon where owner = l.owner and shown_at = l.shown_at and not void) then perform public.warmth_link__push_off(l.owner, 'anon:' || extract(epoch from l.shown_at)::bigint); end if;
    return jsonb_build_object('text', l.text);
  end if;
  update public.warmth_link_anon set off_at = case when p_do = 'off' then coalesce(off_at, now()) end where id = l.id;
  return jsonb_build_object('id', l.id);
end $$;

/* ---------- 卡片、檢舉 ---------- */
create or replace function public.warmth_link__card_anon(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b public.warmth_link_anon_boxes;
begin
  select * into b from public.warmth_link_anon_boxes where user_id = p_me;   -- 只能傳自己的
  if b.user_id is null or not b.open then raise exception 'LINK_BAD: 先打開匿名箱，再傳給別人'; end if;
  return jsonb_build_object('id', b.code, 'title', coalesce(nullif(b.prompt, ''), '有話想跟我說嗎'), 'sub', '不會知道是誰投的', 'body', '[匿名箱] ' || coalesce(nullif(b.prompt, ''), '有話想跟我說嗎'));
end $$;

-- 主人檢舉一封信：target 留空（理由在檔案開頭）。看的人檢舉一則公開的回答：target 是主人
create or replace function public.warmth_link__evidence_anon(p_me uuid, p_ref text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare l public.warmth_link_anon; b public.warmth_link_anon_boxes;
begin
  select * into l from public.warmth_link_anon where id = public.warmth_link__anon_uuid(left(p_ref, 36)) and gone_at is null;
  if l.owner = p_me and not l.void and l.shown_at <= now() then
    update public.warmth_link_anon set reported_at = coalesce(reported_at, now()) where id = l.id;
    return jsonb_build_object('target', null, 'ref', l.id, 'evidence', jsonb_build_object('text', l.text, 'day', public.warmth_link__anon_day(l.shown_at), 'side', 'letter'));
  end if;
  if l.id is not null and l.owner <> p_me and l.answered_at is not null and l.hidden_at is null then
    select * into b from public.warmth_link_anon_boxes where user_id = l.owner;
    if l.sender = p_me or (l.place = 'page' and public.warmth_link__anon_may(p_me, b, b.code)) then
      return jsonb_build_object('target', l.owner, 'ref', l.id || ':answer', 'evidence', jsonb_build_object('ask', l.text, 'answer', l.answer, 'side', 'answer'));
    end if;
  end if;
  raise exception 'LINK_NOT_FOUND: 找不到要檢舉的內容';
end $$;
create or replace function public.warmth_link__hide_anon(p_ref text) returns void
language sql volatile security definer set search_path = '' as $$
  update public.warmth_link_anon set hidden_at = coalesce(hidden_at, now()) where p_ref like '%:answer' and id = public.warmth_link__anon_uuid(left(p_ref, 36)) and answered_at is not null
$$;

-- 每天整理。沒回的信放一年；丟掉的要等投信的人也收掉才真的刪，不然那個人會從「不見了」知道被丟掉。檢舉過的都留著
create or replace function public.warmth_link__anon_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_link_anon where reported_at is null and ((answered_at is null and shown_at < now() - interval '1 year') or (gone_at < now() - interval '1 day' and (off_at < now() - interval '1 day' or sender is null)) or (void and sender is null));
  get diagnostics n = row_count;
  update public.warmth_link_anon set sender = null where sender is not null and reported_at is null and off_at < now() - interval '30 days';   -- 投信的人收掉一個月：連是誰投的都不留
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-anon-sweep', '19 20 * * *', 'select public.warmth_link__anon_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 年度回顧：只有自己的數字 ---------- */
-- 別的功能還沒裝、欄位改了名字：那一頁就沒有，其他頁照常。p_sql 只會是下面寫好的字，$1 我、$2 從、$3 到
create or replace function public.warmth_link__year_ask(p_sql text, p_me uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o jsonb;
begin
  execute p_sql into o using p_me, p_from, p_to; return o;
exception when undefined_table or undefined_column or undefined_function or datatype_mismatch or invalid_text_representation or raise_exception then return null;
end $$;

create or replace function public.warmth_link_year_mine(p_year integer) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); tz text := 'Asia/Taipei'; t0 timestamptz; t1 timestamptz; born timestamptz; y integer := p_year; o jsonb; m integer[]; r record;
begin
  if y is null or y not between 2000 and extract(year from now() at time zone tz)::integer then raise exception 'LINK_BAD: 選一個已經開始的年份'; end if;
  perform public.warmth_link__hit(me, 'year', 60, interval '1 hour', '翻得太快了，等一下再看');
  t0 := make_timestamp(y, 1, 1, 0, 0, 0) at time zone tz; t1 := make_timestamp(y + 1, 1, 1, 0, 0, 0) at time zone tz;
  select created_at into born from public.warmth_link_profiles where id = me;
  o := jsonb_build_object('year', y, 'born', (born at time zone tz)::date, 'now', now(),
    'friends', (select jsonb_build_object('now', count(*), 'new', count(*) filter (where created_at >= t0 and created_at < t1), 'days', ((least(now(), t1) at time zone tz)::date - (min(created_at) at time zone tz)::date),
        'first', (min(created_at) filter (where created_at >= t0 and created_at < t1) at time zone tz)::date) from public.warmth_link_friends where user_id = me and created_at < t1));

  -- 說過的話：只數，不看內容
  select count(*)::integer as n, coalesce(sum(char_length(body)) filter (where kind = 'text'), 0)::integer as chars, count(distinct day)::integer as days, count(distinct room_id)::integer as rooms,
      array_agg(hour) as hours, count(*) filter (where kind = 'voice')::integer as voice, count(*) filter (where kind = 'sticker')::integer as sticker, count(*) filter (where kind = 'image')::integer as image into r
    from (select kind, body, room_id, (created_at at time zone tz)::date as day, extract(hour from created_at at time zone tz)::integer as hour from public.warmth_link_messages
      where sender_id = me and created_at >= t0 and created_at < t1 and recalled_at is null and kind not in ('system', 'activity', 'bot')) q;
  o := o || jsonb_build_object('talk', jsonb_build_object('n', r.n, 'chars', r.chars, 'days', r.days, 'rooms', r.rooms, 'voice', r.voice, 'sticker', r.sticker, 'image', r.image,
    'hours', (select jsonb_agg(coalesce(c.n, 0) order by h) from generate_series(0, 23) h left join (select x, count(*) as n from unnest(r.hours) x group by 1) c on c.x = h),
    'daily', (select jsonb_agg(coalesce(c.n, 0) order by g) from generate_series(0, make_date(y + 1, 1, 1) - make_date(y, 1, 1) - 1) g left join (select (created_at at time zone tz)::date - make_date(y, 1, 1) as d, count(*) as n from public.warmth_link_messages
      where sender_id = me and created_at >= t0 and created_at < t1 and recalled_at is null and kind not in ('system', 'activity', 'bot') group by 1) c on c.d = g),
    'best', (select jsonb_build_object('day', d, 'n', n) from (select (created_at at time zone tz)::date as d, count(*) as n from public.warmth_link_messages
      where sender_id = me and created_at >= t0 and created_at < t1 and recalled_at is null and kind not in ('system', 'activity', 'bot') group by 1 order by 2 desc, 1 limit 1) z)));

  -- 一起做過的事：聊天室小程式裡我放的、我按的
  o := o || jsonb_build_object('mini', (select jsonb_build_object('n', coalesce(sum(n), 0), 'apps', count(distinct app), 'list', coalesce(jsonb_agg(jsonb_build_object('app', app, 'kind', kind, 'n', n) order by n desc, app, kind), '[]'::jsonb)) from (
      select app, kind, count(*)::integer as n from public.warmth_mini_items where author = me and not gone and made >= t0 and made < t1 group by 1, 2) q)
    || jsonb_build_object('marks', (select count(*) from public.warmth_mini_marks where pid = me and at >= t0 and at < t1)));

  -- 紀念日：標題只給自己寫的
  o := o || jsonb_build_object('days', (select jsonb_build_object('n', count(*), 'new', count(*) filter (where created_at >= t0), 'list', coalesce(jsonb_agg(jsonb_build_object('title', title, 'day', day, 'yearly', yearly) order by to_char(day, 'MMDD'), id) filter (where author = me), '[]'::jsonb))
    from (select * from public.warmth_link_days d where me in (d.a, d.b) and (d.author = me or (d.shared and d.state = 'ok')) and d.created_at < t1 and (d.yearly or (d.day >= (t0 at time zone tz)::date and d.day < (t1 at time zone tz)::date)) and d.day < (t1 at time zone tz)::date limit 200) q));

  -- 動態：照片只挑好友看得到、沒有藏起來的，每個月輪著挑
  o := o || jsonb_build_object('posts', public.warmth_link__year_ask($q$
    with p as (select * from public.warmth_link_moments where author = $1 and at >= $2 and at < $3 and at <= now() and gone_at is null),
      f as (select x ->> 'id' as id, x ->> 't' as t, p.at, row_number() over (partition by date_trunc('month', p.at at time zone 'Asia/Taipei') order by p.at, x.o) as k from p, jsonb_array_elements(coalesce(p.body -> 'photos', '[]'::jsonb)) with ordinality x(x, o)
        where p.who <> 'me' and p.until is null and p.hidden_at is null)
    select jsonb_build_object('n', (select count(*) from p), 'photos', (select coalesce(sum(jsonb_array_length(coalesce(body -> 'photos', '[]'::jsonb))), 0) from p),
      'reacts', (select count(*) from public.warmth_link_moment_reacts x join p on p.id = x.moment where x.who <> $1), 'said', (select count(*) from public.warmth_link_moment_comments x join p on p.id = x.moment where x.who <> $1 and x.gone_at is null),
      'pics', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', id, 't', t, 'm', extract(month from at at time zone 'Asia/Taipei')::integer)) order by at), '[]'::jsonb) from (select * from f order by k, at limit 12) q),
      'first', (select (min(at) at time zone 'Asia/Taipei')::date from p))$q$, me, t0, t1),
    'gifts', public.warmth_link__year_ask($q$select public.warmth_link__gift_year($1, extract(year from $2 + interval '1 day')::integer) - 'first'$q$, me, t0, t1),   -- first 有送的人，拿掉
    'works', public.warmth_link__year_ask($q$select public.warmth_link_library_mine(extract(year from $2 + interval '1 day')::integer)$q$, me, t0, t1),
    'goods', public.warmth_link__year_ask($q$select public.warmth_link_goods_mine(extract(year from $2 + interval '1 day')::integer) - 'spent' - 'oshi'$q$, me, t0, t1),
    'box', (select jsonb_build_object('in', count(*) filter (where owner = me and not void and shown_at <= now()), 'answered', count(*) filter (where owner = me and answered_at is not null), 'out', count(*) filter (where sender = me and off_at is null))
      from public.warmth_link_anon where (owner = me or sender = me) and shown_at >= t0 and shown_at < t1));

  -- 每個月做了多少事：訊息、小程式、動態加在一起，只拿來比哪個月最忙
  select array_agg(coalesce(c.n, 0) order by g) into m from generate_series(1, 12) g left join (
    select extract(month from t at time zone tz)::integer as k, count(*)::integer as n from (
      select created_at as t from public.warmth_link_messages where sender_id = me and created_at >= t0 and created_at < t1 and recalled_at is null and kind not in ('system', 'activity', 'bot')
      union all select made from public.warmth_mini_items where author = me and not gone and made >= t0 and made < t1) q group by 1) c on c.k = g;
  return o || jsonb_build_object('months', to_jsonb(m), 'posts_months', public.warmth_link__year_ask($q$
      select jsonb_agg(coalesce(c.n, 0) order by g) from generate_series(1, 12) g left join (select extract(month from at at time zone 'Asia/Taipei')::integer as k, count(*) as n
        from public.warmth_link_moments where author = $1 and at >= $2 and at < $3 and at <= now() and gone_at is null group by 1) c on c.k = g$q$, me, t0, t1));
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_anon_boxes', 'warmth_link_anon', 'warmth_link_anon_blocks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__anon_slot', 'warmth_link__anon_day', 'warmth_link__anon_text', 'warmth_link__anon_uuid', 'warmth_link__anon_rude', 'warmth_link__anon_may', 'warmth_link__anon_find', 'warmth_link__anon_code',
    'warmth_link__anon_who', 'warmth_link__anon_post', 'warmth_link__anon_letter', 'warmth_link__anon_mine', 'warmth_link_anon', 'warmth_link_anon_set', 'warmth_link_anon_letters', 'warmth_link_anon_open',
    'warmth_link_anon_answer', 'warmth_link_anon_act', 'warmth_link_anon_blocks', 'warmth_link_anon_box', 'warmth_link_anon_ask', 'warmth_link_anon_sent', 'warmth_link_anon_sent_act',
    'warmth_link__card_anon', 'warmth_link__evidence_anon', 'warmth_link__hide_anon', 'warmth_link__anon_sweep', 'warmth_link__year_ask', 'warmth_link_year_mine']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

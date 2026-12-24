-- 虛擬禮物：一個物件加一張字條。型錄、送出（用虹幣）、約好時間送達、拆開、道謝、禮物櫃。
-- 需要 20270104、20270109、20270311、20270312、20270313。虹幣用 warmth_coins_spend／warmth_coins_refund（20270107 那一版）；沒裝的環境只能送免費的。可以重複執行。
--
-- 一定要成立的事：
-- · 價錢只看型錄。客戶端帶來的價錢只拿來對：跟按鈕上寫的不一樣就一毛都不扣，請他再確認。
-- · 扣虹幣、記下禮物、把卡片放進聊天室是同一筆交易，哪一步不成都當作沒發生。
-- · 同一個編號重送，拿回原本那一份；內容改過就拒絕。
-- · 會退虹幣的只有三種：送達前自己取消、約好的時間到了卻送不到、還沒拆就收回。每一份最多退一次。
-- · 沒拆開以前，除了送的人，誰都問不出裡面是什麼。字條只有兩個人看得到，兩個人都點頭才給別人看。
-- · 禮物不能轉送，不能換回虹幣，也沒有任何排行。
-- 鎖的順序（大家都照這個順序就不會互相卡住）：送的人 → 訊息 → 禮物 → 聊天室 → 錢包。整批送達只拿得到的才做，不等別人。
begin;
set local lock_timeout = '5s';

/* ---------- 表 ---------- */
create table if not exists public.warmth_link_gift_kinds (
  id     text primary key check (id ~ '^[a-z]{3,16}$'),
  name   text not null check (char_length(name) between 1 and 12),
  line   text not null default '' check (char_length(line) <= 30),
  tier   smallint not null check (tier between 0 and 3),
  price  integer not null check (price between 0 and 2000),
  since  text check (since ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),   -- 當季才有的：每年從幾月幾日
  until  text check (until ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),   -- 到幾月幾日（可以跨年）
  pos    smallint not null default 0,
  live   boolean not null default true,
  check ((tier = 0) = (price = 0)),
  check ((since is null) = (until is null))
);

create table if not exists public.warmth_link_gifts (
  id         uuid primary key default gen_random_uuid(),
  client     uuid not null,                                                       -- 客戶端產生：重送認得出是同一份，也是虹幣帳上的 gift:<編號>
  sender     uuid references public.warmth_link_profiles(id) on delete set null,
  receiver   uuid references public.warmth_link_profiles(id) on delete set null,
  payer      uuid,                                                                -- 付虹幣的登入帳號，退回要用；帳號註銷後清掉
  grp        boolean not null default false,                                      -- 在群裡送的
  room       uuid references public.warmth_link_rooms(id) on delete set null,
  msg        bigint references public.warmth_link_messages(id) on delete set null,
  kind       text not null references public.warmth_link_gift_kinds(id),
  note       text not null default '' check (char_length(note) <= 120),
  wrap       text not null check (wrap ~ '^(kraft|grid|bloom|stripe|night|score)-(twine|cream|brick|moss|navy)$'),
  price      integer not null check (price >= 0),
  state      text not null check (state in ('sending', 'wait', 'sent', 'back')),  -- sending 只在送出的那一筆交易裡出現
  due        timestamptz,                                                         -- 約好的送達時間
  made_at    timestamptz not null default clock_timestamp(),
  sent_at    timestamptz,
  opened_at  timestamptz,
  thanks     text not null default '' check (char_length(thanks) <= 60),
  thanked_at timestamptz,
  hidden     boolean not null default false,                                      -- 收件人收起來：訪客看不到
  fav        smallint check (fav between 1 and 5),                                -- 最上面那一層的位置
  yes_from   boolean not null default false,                                      -- 字條可不可以給別人看：兩個人都點頭才算
  yes_to     boolean not null default false,
  why        text not null default '',                                            -- 退回的原因：cancel recall gone blocked friend left minor error
  back_at    timestamptz,
  refunded   integer,                                                             -- 真的回到錢包的虹幣（簽到送的過了當天就作廢）
  unique (sender, client)
);
create index if not exists warmth_link_gifts_got on public.warmth_link_gifts (receiver, opened_at desc) where state = 'sent';
create index if not exists warmth_link_gifts_sent on public.warmth_link_gifts (sender, made_at desc);
create index if not exists warmth_link_gifts_due on public.warmth_link_gifts (due) where state = 'wait';
create index if not exists warmth_link_gifts_msg on public.warmth_link_gifts (msg) where msg is not null;
create index if not exists warmth_link_gifts_room on public.warmth_link_gifts (room) where room is not null;

-- 禮物櫃給誰看；沒有這一列就是好友
create table if not exists public.warmth_link_gift_shelves (
  pid    uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  who    text not null default 'friends' check (who in ('all', 'friends', 'tags', 'except', 'me')),
  tags   uuid[] not null default '{}',
  people uuid[] not null default '{}',
  at     timestamptz not null default now()
);

/* ---------- 型錄 ---------- */
-- 改價錢、下架、換季都改這張表（live＝false 是不再賣，已經送出去的照樣看得到）。編號對應 os/profile/gift-art 裡的畫
insert into public.warmth_link_gift_kinds (id, name, line, tier, price, since, until, pos) values
  ('orange',   '橘子',       '剛摘的，葉子還在',         0,   0, null, null, 10),
  ('ginkgo',   '銀杏葉',     '路上撿到最完整的一片',     0,   0, null, null, 11),
  ('postcard', '舊明信片',   '舊書店抽屜裡找到的',       0,   0, null, null, 12),
  ('bookmark', '押花書籤',   '壓了整個春天',             0,   0, null, null, 13),
  ('candy',    '牛奶糖',     '口袋裡一直有一顆',         0,   0, null, null, 14),
  ('shell',    '貝殼',       '放在耳邊，聽得到一點海',   0,   0, null, null, 15),
  ('melon',    '西瓜',       '冰過的',                   0,   0, '06-01', '09-07', 16),
  ('coffee',   '手沖咖啡',   '水溫剛好，慢慢喝',         1,  20, null, null, 20),
  ('cocoa',    '熱可可',     '棉花糖正在融化',           1,  20, null, null, 21),
  ('ticket',   '電影票',     '兩張，位子連在一起',       1,  20, null, null, 22),
  ('candle',   '蠟燭',       '可以點一整個晚上',         1,  20, null, null, 23),
  ('matches',  '火柴盒',     '老旅館櫃檯拿的',           1,  20, null, null, 24),
  ('riceball', '飯糰',       '梅子口味，還是溫的',       1,  20, null, null, 25),
  ('warmer',   '暖手寶',     '套子是手織的',             1,  20, null, null, 26),
  ('cake',     '草莓蛋糕',   '最上面那顆留給你',         1,  20, null, null, 27),
  ('sakura',   '櫻花枝',     '插在水裡還會再開',         1,  20, '03-01', '04-20', 28),
  ('mooncake', '月餅',       '切成四塊，配茶',           1,  20, '09-01', '10-12', 29),
  ('pumpkin',  '南瓜',       '可以煮湯，也可以擺著',     1,  20, '10-10', '11-10', 30),
  ('flowers',  '一束洋桔梗', '花苞還沒全開',             2,  60, null, null, 40),
  ('umbrella', '雨傘',       '晚一點可能會下雨',         2,  60, null, null, 41),
  ('lamp',     '小夜燈',     '不刺眼，剛好看得到路',     2,  60, null, null, 42),
  ('scarf',    '毛線圍巾',   '夠長，可以多繞一圈',       2,  60, null, null, 43),
  ('record',   '唱片',       '從 B 面第二首開始聽',      2,  60, null, null, 44),
  ('novel',    '文庫本',     '包好書套了',               2,  60, null, null, 45),
  ('plant',    '小盆栽',     '一個星期澆一次水',         2,  60, null, null, 46),
  ('mitten',   '手套',       '用繩子連著，不會掉一隻',   2,  60, null, null, 47),
  ('teapot',   '陶壺',       '倒茶的時候不會滴',         2,  60, null, null, 48),
  ('chime',    '風鈴',       '有風的時候才響',           2,  60, '06-01', '09-07', 49),
  ('wreath',   '冬青花圈',   '掛在門上，一直到新年',     2,  60, '12-01', '01-06', 50),
  ('narciss',  '水仙',       '過年前後開花',             2,  60, '01-07', '02-28', 51),
  ('pen',      '鋼筆',       '筆尖還沒沾過墨水',         3, 180, null, null, 60),
  ('starmap',  '星圖',       '轉到今天晚上的天空',       3, 180, null, null, 61),
  ('camera',   '底片相機',   '裡面有一捲三十六張的',     3, 180, null, null, 62),
  ('musicbox', '音樂盒',     '轉十二圈，剛好一首',       3, 180, null, null, 63),
  ('globe',    '雪景球',     '搖一搖就下雪',             3, 180, null, null, 64),
  ('watch',    '懷錶',       '每天上一次發條',           3, 180, null, null, 65)
on conflict (id) do update set name = excluded.name, line = excluded.line, tier = excluded.tier, price = excluded.price, since = excluded.since, until = excluded.until, pos = excluded.pos;

create or replace function public.warmth_link__gift_season(k public.warmth_link_gift_kinds, p_day date) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when k.since is null then true
    when k.since <= k.until then to_char(p_day, 'MM-DD') between k.since and k.until
    else to_char(p_day, 'MM-DD') >= k.since or to_char(p_day, 'MM-DD') <= k.until end
$$;
create or replace function public.warmth_link__gift_today() returns date
language sql stable security definer set search_path = '' as $$ select (now() at time zone 'Asia/Taipei')::date $$;
-- 可以分行的短文：去掉控制字元，空行最多留一行
create or replace function public.warmth_link__gift_text(p text) returns text
language sql immutable security definer set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[\x01-\x09\x0B-\x1F\x7F]+', ' ', 'g'), E'\n[ \n]*\n', E'\n\n', 'g'), E' \n')
$$;
create or replace function public.warmth_link__gift_uuid(p text) returns uuid
language sql immutable security definer set search_path = '' as $$
  select case when p ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then p::uuid end
$$;

/* ---------- 虹幣 ---------- */
-- 只有這幾支碰錢包。收費用 spend：會算進本人設的每日上限，跟其他花費一起算
create or replace function public.warmth_link__gift_pay(p_user uuid, p_price integer, p_ref text, p_note text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare o jsonb;
begin
  if to_regprocedure('public.warmth_coins_spend(uuid,bigint,text,text,text,bigint,timestamptz)') is null then raise exception 'LINK_COINS: 虹幣還沒開通，先送免費的吧'; end if;
  execute 'select public.warmth_coins_spend($1, $2, $3, $4, $5, null::bigint, null::timestamptz)::jsonb' into o using p_user, p_price::bigint, 'spend'::text, p_ref, p_note;
  if coalesce((o ->> 'dup')::boolean, false) then raise exception 'LINK_BAD: 這份禮物的編號用過了，請重新送一次'; end if;   -- 帳上扣過、禮物卻不在：不能當成付過了
  if coalesce((o ->> 'ok')::boolean, false) then return; end if;
  if coalesce((o ->> 'cap')::boolean, false) then raise exception 'LINK_CAP: 再送就超過你設的每日虹幣上限了'; end if;
  raise exception 'LINK_COINS: 還差 % 虹幣', p_price - coalesce((o ->> 'coins')::bigint, 0);
end $$;
create or replace function public.warmth_link__gift_coins(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare o jsonb;
begin
  if to_regprocedure('public.warmth_wallet_view(uuid)') is null then return null; end if;
  execute 'select public.warmth_wallet_view($1)::jsonb' into o using p_user;
  return jsonb_build_object('coins', o -> 'coins', 'today', o -> 'daily');
end $$;
-- 鎖住付錢的錢包：ok、none（帳號註銷了，沒有錢包可以退）、busy（別人正在用，只有不等的時候才會有）
create or replace function public.warmth_link__gift_purse(p_user uuid, p_wait boolean default true) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare hit integer;
begin
  if p_user is null or to_regprocedure('public.warmth_coins_refund(uuid,text,bigint,text)') is null then return 'none'; end if;
  execute 'select 1 from public.warmth_wallets where user_id = $1 for update' || case when p_wait then '' else ' skip locked' end into hit using p_user;
  if hit is not null then return 'ok'; end if;
  if p_wait then return 'none'; end if;
  execute 'select 1 from public.warmth_wallets where user_id = $1' into hit using p_user;
  return case when hit is null then 'none' else 'busy' end;
end $$;
-- 退回一份禮物，虹幣只退一次。回傳 false＝這份已經結束了。叫的人要先鎖住這一列
create or replace function public.warmth_link__gift_back(p_id uuid, p_why text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare g public.warmth_link_gifts; o jsonb; got integer;
begin
  select * into g from public.warmth_link_gifts where id = p_id and state in ('wait', 'sent') and opened_at is null for update;
  if g.id is null then return false; end if;
  if g.price > 0 then
    got := 0;
    if public.warmth_link__gift_purse(g.payer) = 'ok' then
      execute 'select public.warmth_coins_refund($1, $2, $3, $4)::jsonb' into o using g.payer, 'gift:' || g.client, g.price::bigint, '禮物退回'::text;
      got := coalesce((o ->> 'refunded')::integer, 0);
    end if;
  end if;
  -- 只寫一次：同一筆交易寫兩次會重查外鍵，拿著錢包去等聊天室的鎖，會跟正在送禮的人互卡
  update public.warmth_link_gifts set state = 'back', why = p_why, back_at = clock_timestamp(), fav = null, refunded = got where id = g.id;
  return true;
end $$;
-- 會被叫醒的人一次鎖好，照編號。鎖的順序全檔案都一樣：送的人 → 訊息 → 禮物 → 聊天室 → 錢包 → 喚醒列
create or replace function public.warmth_link__gift_line(p_rooms uuid[], p_also uuid[]) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform 1 from public.warmth_friend_pulse p where p.pid = any (p_also) or p.pid in (select a.user_id from public.warmth_link_members a where a.room_id = any (p_rooms)) order by p.pid for update;
end $$;

/* ---------- 給誰看到什麼 ---------- */
-- 看的人叫得出名字的才給名字：自己、好友；p_know＝這兩個人本來就在同一份禮物或同一個群裡。叫法跟別的畫面一樣：我給的備註 → 兩個人說好的暱稱 → 他自己的暱稱
create or replace function public.warmth_link__gift_who(p_me uuid, p_pid uuid, p_know boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when p_pid is null then case when p_know then jsonb_build_object('name', '已離開的朋友', 'gone', true) end
    when p_know or p_me = p_pid or public.warmth_link__is_friend(p_me, p_pid) then jsonb_build_object('id', p_pid,
      'name', coalesce((select nullif(remark, '') from public.warmth_link_friends where user_id = p_me and friend_id = p_pid),
        (select nullif(x.nick, '') from public.warmth_link_pairs x where x.a = least(p_me, p_pid) and x.b = greatest(p_me, p_pid)), public.warmth_link__name(p_pid))) end
$$;
create or replace function public.warmth_link__gift_shelf(p_owner uuid) returns public.warmth_link_gift_shelves
language sql stable security definer set search_path = '' as $$
  select coalesce((select s from public.warmth_link_gift_shelves s where s.pid = p_owner), row(p_owner, 'friends', '{}'::uuid[], '{}'::uuid[], now())::public.warmth_link_gift_shelves)
$$;
create or replace function public.warmth_link__gift_sees(p_me uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.warmth_link_profiles where id = p_owner) and public.warmth_link__sees(p_me, p_owner, s.who, s.tags, s.people) from public.warmth_link__gift_shelf(p_owner) s
$$;
-- 一份禮物的樣子。送的人、收的人看到的不一樣；訪客只看得到物件、日期，認識的才有名字
create or replace function public.warmth_link__gift_json(p_me uuid, g public.warmth_link_gifts, p_full boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare k public.warmth_link_gift_kinds; sent boolean := g.sender is not distinct from p_me; got boolean := g.receiver is not distinct from p_me; seen boolean := g.opened_at is not null; o jsonb;
  know boolean := sent or got or (g.grp and exists (select from public.warmth_link_members where room_id = g.room and user_id = p_me));
begin
  o := jsonb_build_object('id', g.id, 'wrap', g.wrap, 'at', coalesce(g.sent_at, g.made_at), 'open', g.opened_at, 'side', case when sent then 'from' when got then 'to' else 'see' end,
    'from', public.warmth_link__gift_who(p_me, g.sender, know));
  if sent or seen then
    select * into k from public.warmth_link_gift_kinds where id = g.kind;
    o := o || jsonb_build_object('kind', g.kind, 'name', k.name) || case when p_full then jsonb_build_object('line', k.line) else '{}'::jsonb end;
  end if;
  if sent or not got then o := o || jsonb_build_object('to', public.warmth_link__gift_who(p_me, g.receiver, know)); end if;
  if got and seen then o := o || jsonb_build_object('hidden', g.hidden, 'fav', g.fav, 'thanked', g.thanked_at is not null); end if;
  if sent then o := o || jsonb_build_object('state', g.state, 'due', g.due, 'price', g.price, 'thanked', g.thanked_at is not null)
    || case when g.state = 'back' then jsonb_build_object('why', case when g.why in ('cancel', 'recall') then g.why else 'lost' end, 'refunded', g.refunded, 'back', g.back_at) else '{}'::jsonb end; end if;   -- 送不到的細節（例如被封鎖）不說
  if p_full then
    if sent or (got and seen) then
      o := o || jsonb_build_object('note', g.note, 'thanks', nullif(g.thanks, ''), 'yes', jsonb_build_object('me', case when sent then g.yes_from else g.yes_to end, 'them', case when sent then g.yes_to else g.yes_from end), 'grp', g.grp,
        'room', case when g.room is not null and exists (select from public.warmth_link_members where room_id = g.room and user_id = p_me) then g.room end);
    elsif not got and seen and g.yes_from and g.yes_to then o := o || jsonb_build_object('note', g.note); end if;
  end if;
  return jsonb_strip_nulls(o);
end $$;
-- 這份禮物現在能不能看：送的人、收的人、（拆開之後）同一個群的人和看得到禮物櫃的人。自己封鎖的人送的都不看
create or replace function public.warmth_link__gift_read(p_me uuid, p_id uuid) returns public.warmth_link_gifts
language plpgsql stable security definer set search_path = '' as $$
declare g public.warmth_link_gifts;
begin
  select * into g from public.warmth_link_gifts where id = p_id;
  if g.id is null or not (g.sender is not distinct from p_me
      or (g.receiver is not distinct from p_me and g.state = 'sent' and not exists (select from public.warmth_link_blocks where user_id = p_me and blocked_id = g.sender))
      or (g.receiver is not null and g.state = 'sent' and g.opened_at is not null and not exists (select from public.warmth_link_blocks where user_id = p_me and blocked_id = g.sender)
        and ((g.grp and exists (select from public.warmth_link_members where room_id = g.room and user_id = p_me)) or (not g.hidden and public.warmth_link__gift_sees(p_me, g.receiver))))) then
    raise exception 'LINK_NOT_FOUND: 找不到這份禮物';
  end if;
  return g;
end $$;

/* ---------- 送達 ---------- */
-- 為什麼送不到；null＝可以送。送出前和約好的時間到了各檢查一次
create or replace function public.warmth_link__gift_stuck(g public.warmth_link_gifts) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if g.sender is null or g.receiver is null then return 'gone'; end if;
  if public.warmth_link__is_blocked(g.sender, g.receiver) then return 'blocked'; end if;
  if g.grp and (select count(*) from public.warmth_link_members where room_id = g.room and user_id in (g.sender, g.receiver)) < 2 then return 'left'; end if;
  if not g.grp and not (public.warmth_link__is_friend(g.sender, g.receiver) and exists (select from public.warmth_link_friends where user_id = g.receiver and friend_id = g.sender and messages_on)) then return 'friend'; end if;
  if (public.warmth_link__minor(g.sender) or public.warmth_link__minor(g.receiver)) and (g.price > 0 or not public.warmth_link__is_friend(g.sender, g.receiver)) then return 'minor'; end if;
  return null;
end $$;
-- 聊天室裡的卡片。只收「這一筆交易裡正要送出」的禮物，自己拼一張卡片是傳不出去的。裡面是什麼不寫在卡片上
create or replace function public.warmth_link__card_gift(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.warmth_link_gifts;
begin
  select * into g from public.warmth_link_gifts where id = public.warmth_link__gift_uuid(p_card ->> 'id') and sender = p_me and room = p_room and state = 'sending';
  if g.id is null then raise exception 'LINK_FORBIDDEN: 禮物要從「虛擬禮物」送出'; end if;
  return jsonb_build_object('id', g.id, 'to', g.receiver, 'to_name', public.warmth_link__name(g.receiver), 'wrap', g.wrap, 'body', '[禮物] 給 ' || public.warmth_link__name(g.receiver));
end $$;
create or replace function public.warmth_link__gift_deliver(p_id uuid) returns public.warmth_link_messages
language plpgsql volatile security definer set search_path = '' as $$
declare g public.warmth_link_gifts; m public.warmth_link_messages; r uuid; pal text; quiet boolean;
begin
  select * into g from public.warmth_link_gifts where id = p_id;
  r := case when g.grp then g.room else public.warmth_link__direct_room(g.sender, g.receiver) end;
  update public.warmth_link_gifts set state = 'sending', room = r where id = g.id returning * into g;
  -- 一般訊息的通知關掉（silent），改送「禮物」這一種，而且只通知收禮物的人；存好之後把 silent 拿掉，打開 App 的人照樣聽得到
  m := public.warmth_link__send(g.sender, r, 'card', '', jsonb_build_object('silent', true, 'card', jsonb_build_object('t', 'gift', 'id', g.id)), 'gift-' || g.client);
  if m.meta #>> '{card,id}' is distinct from g.id::text then raise exception 'LINK_BAD: 這份禮物的編號用過了，請重新送一次'; end if;
  update public.warmth_link_messages set meta = meta - 'silent' where id = m.id returning * into m;
  update public.warmth_link_gifts set state = 'sent', msg = m.id, sent_at = m.created_at where id = g.id;
  select public.warmth_link__gift_who(g.receiver, g.sender, true) ->> 'name', a.muted or coalesce(f.hidden, false) into pal, quiet
    from public.warmth_link_members a left join public.warmth_link_friends f on f.user_id = a.user_id and f.friend_id = g.sender where a.room_id = r and a.user_id = g.receiver;
  if not coalesce(quiet, false) then
    perform public.warmth_link__push(array[g.receiver], 'gift', pal, case when g.grp then '在群裡送了一份禮物給你' else '送了一份禮物給你' end, '/link/room/' || r, 'at:' || r);   -- at: 那一格讀過就會自己收回
  end if;
  perform public.warmth_link__wake(array[g.sender, g.receiver], 'home');   -- 收的人的櫃子、送的人開著的清單
  return m;
end $$;
-- 約好的時間到了。每分鐘跑一次；沒有排程的環境，打開禮物的人也會順手叫到（p_who＝只看跟他有關的）
create or replace function public.warmth_link__gifts_due(p_who uuid default null, p_max integer default 120) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare ids uuid[]; g public.warmth_link_gifts; n integer := 0; stop text; r uuid;
begin
  ids := array(select x.id from public.warmth_link_gifts x where x.state = 'wait' and x.due <= clock_timestamp() and (p_who is null or p_who in (x.sender, x.receiver)) order by x.due, x.id limit p_max for update skip locked);
  if cardinality(ids) = 0 then return 0; end if;
  -- 這一批要叫醒的人先鎖好；後面的聊天室和錢包都是拿不到就跳過，不會等
  perform public.warmth_link__gift_line((select array_agg(x.room) from public.warmth_link_gifts x where x.id = any (ids)), (select array_agg(x.sender) || array_agg(x.receiver) from public.warmth_link_gifts x where x.id = any (ids)));
  for g in select * from public.warmth_link_gifts where id = any (ids) order by due, id loop
    if g.sender is not null and not pg_try_advisory_xact_lock(hashtextextended(g.sender::text, 1)) then continue; end if;   -- 他正在傳別的東西，下一分鐘再送
    stop := public.warmth_link__gift_stuck(g);
    if stop is null then
      r := case when g.grp then g.room else (select x.id from public.warmth_link_rooms x where x.kind = 'direct' and x.a_id = least(g.sender, g.receiver) and x.b_id = greatest(g.sender, g.receiver)) end;
      perform 1 from public.warmth_link_rooms where id = r for update skip locked;
      if not found and exists (select from public.warmth_link_rooms where id = r) then continue; end if;
      begin
        perform public.warmth_link__gift_deliver(g.id); n := n + 1; continue;
      exception when others then
        if sqlstate <> 'P0001' or sqlerrm like 'LINK_RATE%' then raise notice '禮物 % 晚一點再送：%', g.id, sqlerrm; continue; end if;   -- 資料庫忙、一分鐘傳太多則：等一下再試
        stop := 'error';   -- 不能發言、內容不合規定：送不到了
      end;
    end if;
    begin
      if g.price > 0 and public.warmth_link__gift_purse(g.payer, false) = 'busy' then continue; end if;
      if public.warmth_link__gift_back(g.id, stop) then
        n := n + 1;
        if g.sender is not null then
          perform public.warmth_link__push(array[g.sender], 'gift', '禮物沒有送到', '約好時間的「' || (select name from public.warmth_link_gift_kinds where id = g.kind) || '」退回來了', '/link/social/gifts=sent', 'giftback:' || g.id);
          perform public.warmth_link__wake(array[g.sender], 'home');
        end if;
      end if;
    exception when others then raise warning '禮物 % 退不回去：%', g.id, sqlerrm;   -- 留在 wait，下次再試，不影響其他人的
    end;
  end loop;
  return n;
end $$;

/* ---------- 送出 ---------- */
create or replace function public.warmth_link__gift_receipt(p_me uuid, p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare g public.warmth_link_gifts; m public.warmth_link_messages;
begin
  select * into g from public.warmth_link_gifts where id = p_id;
  if g.msg is not null then select * into m from public.warmth_link_messages where id = g.msg; end if;
  return jsonb_build_object('gift', public.warmth_link__gift_json(p_me, g, true), 'message', case when m.id is not null then public.warmth_link__mj(m) end, 'purse', public.warmth_link__gift_coins(public.warmth_link__uid()));
end $$;
-- p_room 給聊天室；不給就是跟 p_to 的私聊。p_price＝按鈕上寫的價錢，只拿來對。p_at＝約好的時間（不給就是現在）
create or replace function public.warmth_link_gift_send(p_room uuid, p_to uuid, p_gift text, p_note text default '', p_wrap text default 'kraft-twine', p_at timestamptz default null, p_client uuid default null, p_price integer default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me(); r public.warmth_link_rooms; k public.warmth_link_gift_kinds; g public.warmth_link_gifts; dest uuid := p_to; words text := public.warmth_link__gift_text(p_note); today date := public.warmth_link__gift_today(); stop text;
begin
  if p_client is null then raise exception 'LINK_BAD: 少了禮物的編號'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));   -- 同一個人一份一份來：連點兩下、兩台裝置同時送，後面的看得到前面的
  select * into g from public.warmth_link_gifts where sender = me and client = p_client;
  if g.id is not null then
    if g.kind is distinct from p_gift or g.note is distinct from words or g.wrap is distinct from p_wrap or (p_to is not null and g.receiver is not null and g.receiver <> p_to) or (p_room is not null and g.room is not null and g.room <> p_room)
        or (p_at is null) <> (g.due is null) or abs(extract(epoch from (coalesce(p_at, now()) - coalesce(g.due, now())))) > 1 then
      raise exception 'LINK_SENT: 這份禮物已經送出，內容不能再改'; end if;
    return public.warmth_link__gift_receipt(me, g.id);
  end if;

  -- 送給誰
  if p_room is null then
    if dest is null or dest = me or not public.warmth_link__is_friend(me, dest) then raise exception 'LINK_NOT_FRIEND: 只能送給好友'; end if;
    select * into r from public.warmth_link_rooms where id = public.warmth_link__direct_room(me, dest) for update;
  else
    perform public.warmth_link__member(p_room, me);
    select * into r from public.warmth_link_rooms where id = p_room for update;
    if r.kind = 'direct' then
      if dest is not null and dest not in (r.a_id, r.b_id) then raise exception 'LINK_BAD: 他不在這個聊天裡'; end if;
      dest := case when r.a_id = me then r.b_id else r.a_id end;
    elsif dest is null or dest = me or not exists (select from public.warmth_link_members where room_id = r.id and user_id = dest) then raise exception 'LINK_BAD: 選一位群裡的人'; end if;
  end if;

  -- 送什麼
  select * into k from public.warmth_link_gift_kinds where id = p_gift and live;
  if k.id is null then raise exception 'LINK_NOT_FOUND: 這份禮物現在沒有了'; end if;
  if not public.warmth_link__gift_season(k, today) then raise exception 'LINK_NOT_FOUND: 「%」過季了，明年再來', k.name; end if;
  if p_price is not null and p_price <> k.price then raise exception 'LINK_PRICE: 「%」現在是 % 虹幣，請再確認一次', k.name, k.price; end if;
  if char_length(words) > 120 then raise exception 'LINK_TOO_BIG: 字條最多 120 個字'; end if;
  perform public.warmth_link__safe(words);
  if coalesce(p_wrap, '') !~ '^(kraft|grid|bloom|stripe|night|score)-(twine|cream|brick|moss|navy)$' then raise exception 'LINK_BAD: 沒有這種包裝'; end if;
  if p_at is not null and p_at < now() + interval '30 seconds' then raise exception 'LINK_BAD: 送達時間要選還沒到的'; end if;
  if p_at > now() + interval '400 days' then raise exception 'LINK_BAD: 最久可以約在一年後'; end if;

  g.id := gen_random_uuid(); g.sender := me; g.receiver := dest; g.grp := r.kind = 'group'; g.room := r.id; g.price := k.price;
  stop := public.warmth_link__gift_stuck(g);
  if stop = 'blocked' then raise exception 'LINK_BLOCKED: 現在不能送禮物給他'; end if;
  if stop = 'minor' then raise exception 'LINK_MINOR: %', case when public.warmth_link__minor(me) then '保護中的帳號只能送免費的禮物給好友' else '他只收好友送的免費禮物' end; end if;
  if stop is not null then raise exception 'LINK_NOT_FRIEND: 你們目前無法傳訊息，禮物也送不到'; end if;
  if k.price = 0 and exists (select from public.warmth_link_gifts where sender = me and receiver = dest and price = 0 and state <> 'back' and (made_at at time zone 'Asia/Taipei')::date = today) then
    raise exception 'LINK_LIMIT: 今天已經送過他一份免費的，明天再來'; end if;
  if p_at is not null and (select count(*) from public.warmth_link_gifts where sender = me and state = 'wait') >= 20 then raise exception 'LINK_LIMIT: 約好時間的禮物最多 20 份'; end if;
  perform public.warmth_link__hit(me, 'gift', 30, interval '1 day', '今天送出的禮物很多了，明天再送');

  -- 付虹幣、記下來、送出：同一筆交易
  if k.price > 0 then perform public.warmth_link__gift_pay(public.warmth_link__uid(), k.price, 'gift:' || p_client, '送出禮物：' || k.name); end if;
  insert into public.warmth_link_gifts (id, client, sender, receiver, payer, grp, room, kind, note, wrap, price, state, due)
  values (g.id, p_client, me, dest, case when k.price > 0 then public.warmth_link__uid() end, g.grp, r.id, k.id, words, p_wrap, k.price, 'wait', p_at);
  if p_at is null then perform public.warmth_link__gift_deliver(g.id); end if;
  return public.warmth_link__gift_receipt(me, g.id);
end $$;

-- 約好時間、還沒送達的可以取消，虹幣退回來
create or replace function public.warmth_link_gift_cancel(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_link_gifts;
begin
  select * into g from public.warmth_link_gifts where id = p_id and sender = me for update;
  if g.id is null then raise exception 'LINK_NOT_FOUND: 找不到這份禮物'; end if;
  if g.state = 'sent' then raise exception 'LINK_TOO_LATE: 已經送到了，不能取消'; end if;
  if public.warmth_link__gift_back(g.id, 'cancel') then perform public.warmth_link__wake(array[me], 'home'); end if;   -- 已經退回的不會再退一次
  return public.warmth_link__gift_receipt(me, g.id);
end $$;

-- 在聊天室收回那張卡片（兩分鐘內）：還沒拆就連禮物一起收回、退虹幣；拆開了就不能收回
create or replace function public.warmth_link__gift_recalled() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare g public.warmth_link_gifts;
begin
  select * into g from public.warmth_link_gifts where msg = old.id for update;
  if g.id is null or g.state <> 'sent' then return null; end if;
  if g.opened_at is not null then
    if exists (select from public.warmth_link_profiles where id = g.sender and user_id = auth.uid()) then raise exception 'LINK_TOO_LATE: 禮物已經拆開了，不能收回'; end if;
    return null;   -- 群主移除訊息：拆開的禮物還在收件人的櫃子裡
  end if;
  perform 1 from public.warmth_link_rooms where id = old.room_id for update;
  perform public.warmth_link__gift_back(g.id, 'recall');
  perform public.warmth_link__gift_line(array[old.room_id], array[g.sender, g.receiver]);
  perform public.warmth_link__push_off(g.receiver, 'at:' || old.room_id);
  perform public.warmth_link__wake(array[g.receiver], 'home');
  return null;
end $$;
create or replace trigger warmth_link_gift_recalled after update of recalled_at on public.warmth_link_messages for each row
  when (old.recalled_at is null and new.recalled_at is not null and old.kind = 'card' and old.meta #>> '{card,t}' = 'gift') execute function public.warmth_link__gift_recalled();

/* ---------- 拆開、道謝 ---------- */
create or replace function public.warmth_link_gift_open(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_link_gifts; k public.warmth_link_gift_kinds; m public.warmth_link_messages; mid bigint; here boolean;
begin
  g := public.warmth_link__gift_read(me, p_id); mid := g.msg;
  if g.receiver is distinct from me then raise exception 'LINK_FORBIDDEN: 要本人才能拆'; end if;
  if mid is not null then perform 1 from public.warmth_link_messages where id = mid for update; end if;
  select * into g from public.warmth_link_gifts where id = p_id for update;
  if g.state <> 'sent' then raise exception 'LINK_NOT_FOUND: 這份禮物已經收回了'; end if;
  if g.opened_at is null then
    update public.warmth_link_gifts set opened_at = clock_timestamp() where id = g.id returning * into g;
    select * into k from public.warmth_link_gift_kinds where id = g.kind;
    here := g.room is not null and exists (select from public.warmth_link_members where room_id = g.room and user_id = me);
    if g.room is not null then perform 1 from public.warmth_link_rooms where id = g.room for update; end if;
    perform public.warmth_link__gift_line(array[g.room], array[me, g.sender]);
    if here then
      -- 卡片上這時候才寫是什麼；字條不寫（群裡的人看得到卡片，看不到字條）
      update public.warmth_link_messages set meta = jsonb_set(meta, '{card}', (meta -> 'card') || jsonb_build_object('open', g.opened_at, 'kind', g.kind, 'name', k.name)) where id = g.msg and recalled_at is null;
      perform public.warmth_link__sys(g.room, me, public.warmth_link__name(me) || case when g.sender is null then ' 拆開了一份禮物：' else ' 拆開了 ' || public.warmth_link__name(g.sender) || ' 送的' end || k.name,
        jsonb_build_object('gift', g.id, 'open', g.opened_at, 'kind', g.kind, 'name', k.name), false);
      -- 剛寫的那一行跟著回去：打開的紙和「拆開了」同一個畫面出現，不會先跳一下（聊天室鎖著，最後一則就是它）
      select * into m from public.warmth_link_messages where room_id = g.room order by id desc limit 1;
      perform public.warmth_link__push_off(me, 'at:' || g.room);
    end if;
    perform public.warmth_link__wake(array[me, g.sender], 'home');
  end if;
  return jsonb_build_object('gift', public.warmth_link__gift_json(me, g, true), 'message', case when m.meta ->> 'gift' = g.id::text then public.warmth_link__mj(m) end);
end $$;

-- 一句謝謝，引用那張卡片傳回聊天室。一份禮物一次；原本的聊天已經不在，就傳到兩個人的私聊
create or replace function public.warmth_link_gift_thank(p_id uuid, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_link_gifts; m public.warmth_link_messages; words text := public.warmth_link__gift_text(p_text); r uuid; ref bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  g := public.warmth_link__gift_read(me, p_id);
  if g.receiver is distinct from me then raise exception 'LINK_FORBIDDEN: 這不是送給你的'; end if;
  select * into g from public.warmth_link_gifts where id = p_id for update;
  if g.opened_at is null then raise exception 'LINK_BAD: 先拆開再道謝'; end if;
  if g.thanked_at is null then
    if words = '' then raise exception 'LINK_BAD: 寫一句話再送'; end if;
    if char_length(words) > 60 then raise exception 'LINK_TOO_BIG: 最多 60 個字'; end if;
    if g.sender is null then raise exception 'LINK_NOT_FOUND: 他已經離開了，收不到'; end if;
    if g.room is not null and (select count(*) from public.warmth_link_members where room_id = g.room and user_id in (me, g.sender)) = 2 then
      r := g.room;
      begin ref := (public.warmth_link__visible(g.msg, me)).id; exception when raise_exception then ref := null; end;
    elsif public.warmth_link__is_friend(me, g.sender) then r := public.warmth_link__direct_room(me, g.sender);
    else raise exception 'LINK_NOT_FRIEND: 你們現在不是好友，收不到'; end if;
    m := public.warmth_link__send(me, r, 'text', words, case when ref is null then '{}'::jsonb else jsonb_build_object('reply', ref) end, 'thanks-' || g.id);
    update public.warmth_link_gifts set thanks = words, thanked_at = clock_timestamp() where id = g.id returning * into g;
    perform public.warmth_link__wake(array[me, g.sender], 'home');   -- 送的人開著的那一頁、我的另一台裝置
  end if;
  return jsonb_build_object('gift', public.warmth_link__gift_json(me, g, true), 'message', case when m.id is not null then public.warmth_link__mj(m) end, 'room', r);
end $$;

/* ---------- 看 ---------- */
-- 型錄加上我現在的情況。p_to＝要送的人：今天還能不能送他免費的、是不是只能送免費的、他的生日（他的主頁給我看才有）
create or replace function public.warmth_link_gift_shop(p_to uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); today date := public.warmth_link__gift_today(); pal boolean := p_to is not null and public.warmth_link__is_friend(me, p_to); birth text; kinds jsonb;
begin
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', k.id, 'name', k.name, 'line', k.line, 'tier', k.tier, 'price', k.price, 'until', k.until)) order by k.tier, k.since is null, k.pos), '[]'::jsonb) into kinds
    from public.warmth_link_gift_kinds k where k.live and public.warmth_link__gift_season(k, today);
  if pal and to_regprocedure('public.warmth_link__home_sees(uuid,public.warmth_link_homes)') is not null then
    begin
      execute $q$select f ->> 'v' from public.warmth_link_homes h, jsonb_array_elements(h.facts) f where h.user_id = $1 and f ->> 'k' = 'birth' and public.warmth_link__home_sees($2, h) limit 1$q$ into birth using p_to, me;
    exception when others then birth := null; end;   -- 主頁改版也不影響送禮
  end if;
  return jsonb_strip_nulls(jsonb_build_object('kinds', kinds, 'purse', public.warmth_link__gift_coins(public.warmth_link__uid()), 'to', case when pal then public.warmth_link__gift_who(me, p_to, true) end, 'birth', birth,
    'plain', case when public.warmth_link__minor(me) then 'me' when pal and public.warmth_link__minor(p_to) then 'them' end,   -- 只能送免費的，是因為我還是因為他
    'free', p_to is null or not exists (select from public.warmth_link_gifts where sender = me and receiver = p_to and price = 0 and state <> 'back' and (made_at at time zone 'Asia/Taipei')::date = today)));
end $$;

-- 聊天室裡看得到的那幾張卡片現在怎麼樣了（別的裝置拆開的、對方剛拆開的）
create or replace function public.warmth_link_gift_cards(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object('gifts', (select coalesce(jsonb_agg(public.warmth_link__gift_json(me, g, true) order by g.made_at), '[]'::jsonb) from public.warmth_link_gifts g
    where g.id = any (p_ids[1:100]) and g.state = 'sent' and (me in (g.sender, g.receiver) or exists (select from public.warmth_link_members a where a.room_id = g.room and a.user_id = me))
      and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = g.sender)));
end $$;
create or replace function public.warmth_link_gift(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object('gift', public.warmth_link__gift_json(me, public.warmth_link__gift_read(me, p_id), true));
end $$;

-- 一個人的禮物櫃。p_before＝上一頁最後一件的拆開時間；p_part＝'hidden' 只看自己收起來的
create or replace function public.warmth_link_gifts(p_user uuid default null, p_before timestamptz default null, p_limit integer default 60, p_part text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); who uuid := coalesce(p_user, me); mine boolean := who = me; lim integer := least(greatest(coalesce(p_limit, 60), 1), 100); put boolean := mine and p_part = 'hidden';
  items jsonb; favs jsonb; sealed jsonb; total integer; givers integer; tail timestamptz; pal boolean; s public.warmth_link_gift_shelves := public.warmth_link__gift_shelf(who);
begin
  pal := not mine and public.warmth_link__is_friend(me, who);   -- 是好友才送得了禮物，櫃子沒有開給他看也一樣
  if not mine and not public.warmth_link__gift_sees(me, who) then return jsonb_strip_nulls(jsonb_build_object('open', false, 'pal', nullif(pal, false), 'person', case when pal then public.warmth_link__gift_who(me, who, true) end)); end if;   -- 沒有這個人、被封鎖、沒有對我開放：同一句話
  if p_before is null then perform public.warmth_link__gifts_due(me, 20); end if;
  select coalesce(jsonb_agg(x.j order by x.o desc, x.id), '[]'::jsonb), min(x.o) into items, tail from (
    select g.id, g.opened_at as o, public.warmth_link__gift_json(me, g) as j from public.warmth_link_gifts g
     where g.receiver = who and g.state = 'sent' and g.opened_at is not null and g.hidden = put and (p_before is null or g.opened_at < p_before)
       and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = g.sender)
     order by g.opened_at desc, g.id limit lim) x;
  if p_before is not null then return jsonb_build_object('open', true, 'items', items, 'next', case when jsonb_array_length(items) = lim then tail end); end if;
  select count(*), count(distinct g.sender) into total, givers from public.warmth_link_gifts g
   where g.receiver = who and g.state = 'sent' and g.opened_at is not null and g.hidden = put and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = g.sender);
  select coalesce(jsonb_agg(public.warmth_link__gift_json(me, g) order by g.fav, g.opened_at), '[]'::jsonb) into favs from public.warmth_link_gifts g
   where g.receiver = who and g.state = 'sent' and g.opened_at is not null and not g.hidden and g.fav is not null and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = g.sender);
  if mine then
    select coalesce(jsonb_agg(public.warmth_link__gift_json(me, g) order by g.sent_at desc), '[]'::jsonb) into sealed from public.warmth_link_gifts g
     where g.receiver = me and g.state = 'sent' and g.opened_at is null and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = g.sender);
  end if;
  return jsonb_build_object('open', true, 'mine', mine, 'person', public.warmth_link__gift_who(me, who, true), 'total', total, 'items', items, 'favs', favs, 'next', case when jsonb_array_length(items) = lim then tail end)
    || case when mine then jsonb_build_object('sealed', sealed, 'givers', givers, 'seen', jsonb_build_object('who', s.who, 'tags', s.tags, 'people', s.people),
      'put', (select count(*) from public.warmth_link_gifts g where g.receiver = me and g.state = 'sent' and g.opened_at is not null and g.hidden)) else jsonb_build_object('pal', pal) end;
end $$;

-- 我送出的。第一頁另外給還在等時間的（wait）
create or replace function public.warmth_link_gift_mine(p_before timestamptz default null, p_limit integer default 40) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); lim integer := least(greatest(coalesce(p_limit, 40), 1), 100); items jsonb; wait jsonb; tail timestamptz;
begin
  if p_before is null then perform public.warmth_link__gifts_due(me, 20); end if;
  select coalesce(jsonb_agg(x.j order by x.o desc, x.id), '[]'::jsonb), min(x.o) into items, tail from (
    select g.id, g.made_at as o, public.warmth_link__gift_json(me, g) || jsonb_build_object('made', g.made_at) as j from public.warmth_link_gifts g
     where g.sender = me and g.state in ('sent', 'back') and (p_before is null or g.made_at < p_before) order by g.made_at desc, g.id limit lim) x;
  if p_before is null then
    select coalesce(jsonb_agg(public.warmth_link__gift_json(me, g) order by g.due), '[]'::jsonb) into wait from public.warmth_link_gifts g where g.sender = me and g.state = 'wait';
  end if;
  return jsonb_strip_nulls(jsonb_build_object('items', items, 'wait', wait, 'next', case when jsonb_array_length(items) = lim then tail end));
end $$;

/* ---------- 整理 ---------- */
-- p_set：{ hidden: 收起來 }（收件人）、{ yes: 字條可以給別人看 }（兩邊各自點頭）
create or replace function public.warmth_link_gift_set(p_id uuid, p_set jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_link_gifts;
begin
  if jsonb_typeof(p_set) is distinct from 'object' then raise exception 'LINK_BAD: 設定的格式不對'; end if;
  g := public.warmth_link__gift_read(me, p_id);
  if me is distinct from g.sender and me is distinct from g.receiver then raise exception 'LINK_FORBIDDEN: 這不是你的禮物'; end if;
  if jsonb_typeof(p_set -> 'hidden') = 'boolean' and g.receiver = me then
    update public.warmth_link_gifts set hidden = (p_set ->> 'hidden')::boolean, fav = case when (p_set ->> 'hidden')::boolean then null else fav end where id = g.id;
  end if;
  if jsonb_typeof(p_set -> 'yes') = 'boolean' then
    update public.warmth_link_gifts set yes_from = case when sender = me then (p_set ->> 'yes')::boolean else yes_from end, yes_to = case when receiver = me then (p_set ->> 'yes')::boolean else yes_to end where id = g.id;
    perform public.warmth_link__wake(array[g.sender, g.receiver], 'home');
  end if;
  select * into g from public.warmth_link_gifts where id = g.id;
  return jsonb_build_object('gift', public.warmth_link__gift_json(me, g, true));
end $$;
-- 最上面那一層：照順序最多五件。整組一起給，加、拿掉、換位置都是同一支
create or replace function public.warmth_link_gift_favs(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); ids uuid[] := array(select x from (select x, min(i) as i from unnest(coalesce(p_ids, '{}')) with ordinality u(x, i) where x is not null group by x) d order by i);
begin
  if cardinality(ids) > 5 then raise exception 'LINK_LIMIT: 最上面一層放五件，先拿下一件'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text || 'favs', 0));
  if (select count(*) from public.warmth_link_gifts where id = any (ids) and receiver = me and state = 'sent' and opened_at is not null and not hidden) <> cardinality(ids) then raise exception 'LINK_NOT_FOUND: 有一件已經不在櫃子裡了'; end if;
  update public.warmth_link_gifts set fav = array_position(ids, id) where receiver = me and fav is distinct from array_position(ids, id) and (fav is not null or id = any (ids));
  return jsonb_build_object('ids', to_jsonb(ids));
end $$;
-- 禮物櫃給誰看
create or replace function public.warmth_link_gift_seen(p_who text default null, p_tags uuid[] default '{}', p_people uuid[] default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); s public.warmth_link_gift_shelves;
begin
  if p_who is not null then
    if p_who not in ('all', 'friends', 'tags', 'except', 'me') then raise exception 'LINK_BAD: 沒有這種範圍'; end if;
    insert into public.warmth_link_gift_shelves as t (pid, who, tags, people) values (me, p_who, case when p_who in ('tags', 'except') then coalesce(p_tags[1:60], '{}') else '{}' end, case when p_who in ('tags', 'except') then coalesce(p_people[1:500], '{}') else '{}' end)
    on conflict (pid) do update set who = excluded.who, tags = excluded.tags, people = excluded.people, at = now();
  end if;
  s := public.warmth_link__gift_shelf(me);
  return jsonb_build_object('who', s.who, 'tags', s.tags, 'people', s.people);
end $$;

/* ---------- 年度回顧 ---------- */
-- 只有自己的數字，不算錢。first＝這一年收到的第一份
create or replace function public.warmth_link__gift_year(p_me uuid, p_year integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with g as (select * from public.warmth_link_gifts where state = 'sent' and p_me in (sender, receiver) and extract(year from sent_at at time zone 'Asia/Taipei') = p_year),
    got as (select * from g where receiver = p_me and opened_at is not null and not hidden and not exists (select from public.warmth_link_blocks b where b.user_id = p_me and b.blocked_id = g.sender))
  select jsonb_build_object('sent', (select count(*) from g where sender = p_me), 'got', (select count(*) from got),
    'to', (select count(distinct receiver) from g where sender = p_me), 'from', (select count(distinct sender) from got), 'thanks', (select count(*) from got where thanked_at is not null),
    'kinds', (select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'name', x.name, 'n', x.n) order by x.n desc, x.pos), '[]'::jsonb) from (
      select got.kind, k.name, k.pos, count(*) as n from got join public.warmth_link_gift_kinds k on k.id = got.kind group by 1, 2, 3 order by 4 desc, 3 limit 5) x),
    'first', (select jsonb_build_object('id', got.id, 'kind', got.kind, 'name', k.name, 'at', got.sent_at, 'from', public.warmth_link__gift_who(p_me, got.sender, true)) from got join public.warmth_link_gift_kinds k on k.id = got.kind order by got.sent_at limit 1))
$$;
create or replace function public.warmth_link_gift_year(p_year integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return public.warmth_link__gift_year(public.warmth_link__me(), p_year);
end $$;

/* ---------- 檢舉 ---------- */
create or replace function public.warmth_link__evidence_gift(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.warmth_link_gifts := public.warmth_link__gift_read(p_me, public.warmth_link__gift_uuid(p_ref)); j jsonb := public.warmth_link__gift_json(p_me, g, true);
begin
  if g.sender is null or not (j ? 'note') then raise exception 'LINK_NOT_FOUND: 看不到這張字條'; end if;
  return jsonb_build_object('target', g.sender, 'evidence', jsonb_build_object('text', g.note, 'gift', g.kind, 'at', g.sent_at));
end $$;
-- 三個不同的人檢舉過：字條先不給別人看，禮物還在收件人手上
create or replace function public.warmth_link__hide_gift(p_ref text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.warmth_link_gifts set yes_from = false, yes_to = false where id = public.warmth_link__gift_uuid(p_ref);
end $$;

/* ---------- 每分鐘送達、每天清理 ---------- */
create or replace function public.warmth_link__gifts_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  update public.warmth_link_gifts set payer = null where payer is not null and sender is null and state <> 'wait';
  delete from public.warmth_link_gifts where sender is null and receiver is null and state <> 'wait'; get diagnostics n = row_count;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-gifts-due', '* * * * *', 'select public.warmth_link__gifts_due()')$q$;
    execute $q$select cron.schedule('warmth-link-gifts-sweep', '37 19 * * *', 'select public.warmth_link__gifts_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_gift_kinds', 'warmth_link_gifts', 'warmth_link_gift_shelves'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__gift_season', 'warmth_link__gift_today', 'warmth_link__gift_text', 'warmth_link__gift_uuid', 'warmth_link__gift_pay', 'warmth_link__gift_coins', 'warmth_link__gift_purse', 'warmth_link__gift_back', 'warmth_link__gift_who', 'warmth_link__gift_shelf',
    'warmth_link__gift_sees', 'warmth_link__gift_json', 'warmth_link__gift_read', 'warmth_link__gift_stuck', 'warmth_link__card_gift', 'warmth_link__gift_deliver', 'warmth_link__gifts_due', 'warmth_link__gift_receipt', 'warmth_link__gift_recalled', 'warmth_link__gift_line',
    'warmth_link__gift_year', 'warmth_link__evidence_gift', 'warmth_link__hide_gift', 'warmth_link__gifts_sweep',
    'warmth_link_gift_send', 'warmth_link_gift_cancel', 'warmth_link_gift_open', 'warmth_link_gift_thank', 'warmth_link_gift_shop', 'warmth_link_gift_cards', 'warmth_link_gift', 'warmth_link_gifts', 'warmth_link_gift_mine', 'warmth_link_gift_set',
    'warmth_link_gift_favs', 'warmth_link_gift_seen', 'warmth_link_gift_year']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

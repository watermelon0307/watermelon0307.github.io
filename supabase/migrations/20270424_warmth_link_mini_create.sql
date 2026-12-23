-- 默契問答、共同畫板、共同創作（接力小說、OC 設定、同人創作室）的規則，加上畫板的筆畫。
--   warmth_link_draw  一支做完：送出我畫的、拿別人畫的、知道誰也在這張紙前面。
-- 筆畫不放在 warmth_mini_items：小程式會把整個聊天室的項目都同步下來，一張畫幾千筆太重，所以自己一張表，只拿正在看的那一張。
-- 默契問答「都寫完才打開」由 20270407 的規則 both 擋；這裡再補三件事：沒有真的作答不算交、交了不能改、看過別人的不能刪掉重交。
-- 需要 20270407_warmth_link_mini。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 規則 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('tacit',   'round',  'any', 'lead',   'lead',   'no',   '{"open":{}}',           false, false, 1000,  500,   20000),
  ('tacit',   'answer', 'any', 'author', 'author', 'both', '{}',                    false, false, 8000,  200,   12000),   -- data.a 作答、data.g 猜的、data.say 翻開之後聊的一句
  ('tacit',   'ask',    'any', 'author', 'lead',   'no',   '{}',                    false, false, 400,   200,   3000),    -- 自己出的題目，放進這個聊天室的題庫
  ('draw',    'canvas', 'any', 'any',    'lead',   'no',   '{"like":{}}',           false, false, 300,   500,   30000),   -- data：紙的大小與顏色、圖層名字、色票、參考圖、縮圖
  ('cowrite', 'work',   'any', 'any',    'lead',   'no',   '{"star":{},"like":{},"here":{"size":60}}', false, true,  200,   8000,  24000),   -- data.t：story 接力小說、oc 設定稿、comic 漫畫（一頁＝一個 part，data.canvas 指到共同畫板的那張紙）
  ('cowrite', 'part',   'any', 'any',    'lead',   'no',   '{"like":{},"pick":{}}', false, true,  10000, 12000, 6000),
  ('cowrite', 'studio', 'any', 'lead',   'lead',   'no',   '{"star":{},"read":{}}', false, true,  40,    6000,  12000)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;
-- 筆畫改存 warmth_draw_ink，原本留的那一種不開放
delete from public.warmth_mini_kinds k where k.app = 'draw' and k.kind = 'ink' and not exists (select from public.warmth_mini_items i where i.app = 'draw' and i.kind = 'ink');

/* ---------- 畫板 ---------- */
create table if not exists public.warmth_draw_sheets (
  canvas uuid primary key references public.warmth_mini_items(id) on delete cascade,
  n bigint not null default 0,          -- 最後一批的順序：大家看到的先後都照這個
  strokes integer not null default 0,
  bytes bigint not null default 0,
  secret text not null default gen_random_uuid()::text || gen_random_uuid()::text   -- 即時頻道的鑰匙從這裡算，只給進得來的人
);
create table if not exists public.warmth_draw_ink (
  canvas uuid not null references public.warmth_mini_items(id) on delete cascade,
  n bigint not null,
  batch uuid not null,                  -- 同一批重送不會畫兩次
  author uuid references public.warmth_link_profiles(id) on delete set null,
  ops jsonb not null check (jsonb_typeof(ops) = 'array' and octet_length(ops::text) <= 24000),
  at timestamptz not null default clock_timestamp(),
  primary key (canvas, n),
  unique (canvas, batch)
);
create index if not exists warmth_draw_ink_author on public.warmth_draw_ink (author);
create table if not exists public.warmth_draw_here (
  canvas uuid not null references public.warmth_mini_items(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  cast_ boolean not null default false,  -- 他連得上即時頻道，就不用再用資料庫叫醒
  live jsonb check (octet_length(live::text) <= 16000),   -- 連不上即時頻道時，正在畫的那一筆放這裡
  win timestamptz not null default now(),
  hits integer not null default 0,
  primary key (canvas, pid)
);
create index if not exists warmth_draw_here_pid on public.warmth_draw_here (pid);

-- 一個動作的格式對不對。畫面只會收到檢查過的東西
create or replace function public.warmth_link__draw_op(o jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(o) is distinct from 'object' then return false; end if;
  if o ->> 'k' in ('u', 'r') then
    return jsonb_typeof(o -> 'x') = 'array' and jsonb_array_length(o -> 'x') between 1 and 400 and o - array['k', 'x'] = '{}'::jsonb
      and not exists (select from jsonb_array_elements(o -> 'x') x where jsonb_typeof(x) <> 'string' or x #>> '{}' !~ '^[a-z0-9]{6,20}$');
  end if;
  if coalesce(o ->> 'i', '') !~ '^[a-z0-9]{6,20}$' then return false; end if;
  if o ->> 'k' = 'c' then return coalesce(o ->> 'l', '0') ~ '^[0-2]$' and o - array['k', 'i', 'l'] = '{}'::jsonb; end if;
  -- 字與對話框：t 內容、b 樣子、x y 中心、w 字的大小、q 尾巴指向哪裡
  if o ->> 'k' = 't' then
    return coalesce(o ->> 'l', '') ~ '^[0-2]$' and coalesce(o ->> 'c', '') ~ '^#[0-9a-f]{6}$' and o ->> 'b' in ('plain', 'say', 'think', 'shout', 'box') and jsonb_typeof(o -> 't') = 'string' and length(btrim(o ->> 't')) between 1 and 80
      and coalesce(o ->> 'x', '') ~ '^[0-9]{1,4}$' and coalesce(o ->> 'y', '') ~ '^[0-9]{1,4}$' and coalesce(o ->> 'w', '') ~ '^[0-9]{2,3}$' and coalesce(o ->> 'q', '0') ~ '^[0-4]$' and coalesce(o ->> 'v', '0') ~ '^[01]$'
      and o - array['k', 'i', 'l', 'c', 'b', 't', 'x', 'y', 'w', 'q', 'v'] = '{}'::jsonb;
  end if;
  if coalesce(o ->> 'l', '') !~ '^[0-2]$' or coalesce(o ->> 'p', '') !~ '^[A-Za-z0-9+/]{4,}={0,2}$' or coalesce(o ->> 'o', '1') !~ '^(1|0?\.[0-9]{1,3})$' then return false; end if;
  if o ->> 'k' = 'f' then return coalesce(o ->> 'c', '') ~ '^#[0-9a-f]{6}$' and o - array['k', 'i', 'l', 'c', 'o', 'p'] = '{}'::jsonb; end if;
  return o ->> 'k' = 's' and o ->> 'b' in ('pencil', 'ink', 'marker', 'glow', 'soft', 'eraser') and coalesce(o ->> 'c', '#000000') ~ '^#[0-9a-f]{6}$'
    and coalesce(o ->> 'w', '') ~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' and (o ->> 'w')::numeric between 0.5 and 400 and o - array['k', 'i', 'l', 'b', 'c', 'w', 'o', 'p'] = '{}'::jsonb;
end $$;

-- p_since：我已經有到第幾批。p_ops＋p_batch：我新畫的。p_here：我也在這張紙前面 { cast: 連得上即時頻道, live: 正在畫的那一筆, bye: 離開 }
create or replace function public.warmth_link_draw(p_canvas uuid, p_since bigint default 0, p_batch uuid default null, p_ops jsonb default null, p_here jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; s public.warmth_draw_sheets; h public.warmth_draw_here; rid uuid; may_ boolean := true; came boolean := false;
  got bigint; size_ integer; count_ integer; rows_ jsonb; last_ bigint; ids uuid[]; key_ text; here_ jsonb;
begin
  select * into i from public.warmth_mini_items where id = p_canvas and app = 'draw' and kind = 'canvas';
  if i.id is null or not exists (select from public.warmth_link_members where room_id = i.room_id and user_id = me) then raise exception 'LINK_NOT_FOUND: 找不到這張畫'; end if;
  if i.gone then raise exception 'LINK_GONE: 這張畫已經被刪掉了'; end if;
  begin
    rid := public.warmth_link__mini_room(i.room_id, me, true);
  exception when raise_exception then
    if sqlerrm not like 'LINK_NOT_FRIEND%' or p_ops is not null then raise; end if;
    rid := public.warmth_link__mini_room(i.room_id, me); may_ := false;
  end;
  -- 群組裡被禁言、沒有小程式權限的人只能看。筆畫不經過 warmth_mini_items，要在這裡問
  if may_ and not public.warmth_link__may(rid, me, 'mini') then
    if p_ops is not null then perform public.warmth_link__need(rid, me, 'mini'); end if;
    may_ := false;
  end if;

  if p_here is not null and may_ then
    if p_here ->> 'bye' = 'true' then
      delete from public.warmth_draw_here where canvas = i.id and pid = me;
      came := found;
    else
      if p_here ? 'live' and jsonb_typeof(p_here -> 'live') = 'object' and octet_length((p_here -> 'live')::text) > 16000 then raise exception 'LINK_TOO_BIG: 這一筆太長了'; end if;
      select * into h from public.warmth_draw_here where canvas = i.id and pid = me for update;
      came := h.pid is null or h.at < clock_timestamp() - interval '25 seconds';
      if h.pid is null then delete from public.warmth_draw_here where canvas = i.id and at < now() - interval '1 day'; end if;
      if h.pid is null then insert into public.warmth_draw_here(canvas, pid, hits) values (i.id, me, 0) on conflict (canvas, pid) do nothing; end if;
      update public.warmth_draw_here x set at = clock_timestamp(), cast_ = coalesce(p_here ->> 'cast', '') = 'true', live = case when jsonb_typeof(p_here -> 'live') = 'object' then p_here -> 'live' end,
          win = case when x.win < now() - interval '1 minute' then now() else x.win end, hits = case when x.win < now() - interval '1 minute' then 1 else x.hits + 1 end
        where x.canvas = i.id and x.pid = me returning * into h;
      if h.hits > 900 then raise exception 'LINK_RATE: 畫得太快了，休息一下'; end if;
    end if;
  end if;

  insert into public.warmth_draw_sheets(canvas) values (i.id) on conflict do nothing;
  if p_ops is not null then
    size_ := octet_length(p_ops::text); count_ := case when jsonb_typeof(p_ops) = 'array' then jsonb_array_length(p_ops) else 0 end;
    if p_batch is null or count_ not between 1 and 80 then raise exception 'LINK_BAD: 筆畫的格式不對'; end if;
    if size_ > 24000 then raise exception 'LINK_TOO_BIG: 這一筆太長了'; end if;
    if exists (select from jsonb_array_elements(p_ops) o where not public.warmth_link__draw_op(o)) then raise exception 'LINK_BAD: 筆畫的格式不對'; end if;
    perform public.warmth_link__safe((select string_agg(o ->> 't', ' ') from jsonb_array_elements(p_ops) o where o ->> 'k' = 't'));
    if exists (select from jsonb_array_elements(p_ops) o where o ->> 'k' = 'c') and i.author is distinct from me and not public.warmth_link__lead(rid, me) then
      raise exception 'LINK_FORBIDDEN: 只有開這張紙的人或管理者可以整張清掉'; end if;
    select * into s from public.warmth_draw_sheets where canvas = i.id for update;   -- 同一張紙的筆畫在這裡排隊
    select n into got from public.warmth_draw_ink where canvas = i.id and batch = p_batch;
    if got is null then
      perform public.warmth_link__hit(me, 'draw', 900, interval '1 minute', '畫得太快了，休息一下');
      if s.bytes / 200000 <> (s.bytes + size_) / 200000 then   -- 每多 200 KB 看一次整個聊天室的畫占了多少
        perform public.warmth_link__fits('room', (select coalesce(sum(x.bytes), 0)::bigint from public.warmth_mini_items c join public.warmth_draw_sheets x on x.canvas = c.id where c.room_id = i.room_id and c.app = 'draw' and c.kind = 'canvas'), size_, '這個聊天室的畫滿了（%s MB），刪掉用不到的，最多 30 天後會空出來');
      end if;
      if s.strokes + count_ > 30000 or s.bytes + size_ > 9000000 then raise exception 'LINK_LIMIT: 這張紙畫滿了，拿一張新的吧'; end if;
      update public.warmth_draw_sheets set n = n + 1, strokes = strokes + count_, bytes = bytes + size_ where canvas = i.id returning n into got;
      insert into public.warmth_draw_ink(canvas, n, batch, author, ops) values (i.id, got, p_batch, me, p_ops);
    end if;
  end if;

  if p_ops is not null or came or (h.live is not null) then
    select array_agg(x.pid) into ids from public.warmth_draw_here x where x.canvas = i.id and x.pid <> me and x.at > clock_timestamp() - interval '40 seconds' and (not x.cast_ or came or not coalesce(h.cast_, false));   -- 我連不上即時頻道，就連得上的人也要叫
    if ids is not null then perform public.warmth_link__wake(ids, 'draw'); end if;
  end if;

  select * into s from public.warmth_draw_sheets where canvas = i.id;
  select coalesce(jsonb_agg(jsonb_build_array(x.n, x.author, floor(extract(epoch from x.at) * 1000), x.ops) order by x.n) filter (where not x.mute), '[]'::jsonb), max(x.n) into rows_, last_ from (
    select k.n, k.author, k.at, k.ops, k.size - octet_length(k.ops::text) before_, exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = k.author) mute
      from (select j.*, sum(octet_length(j.ops::text)) over (order by j.n) size from (select * from public.warmth_draw_ink where canvas = i.id and n > coalesce(p_since, 0) order by n limit 2500) j) k) x
   where x.before_ < 1200000;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', x.pid, 'live', case when x.at > clock_timestamp() - interval '4 seconds' then x.live end)) order by x.pid), '[]'::jsonb) into here_
    from public.warmth_draw_here x where x.canvas = i.id and x.pid <> me and x.at > clock_timestamp() - interval '25 seconds'
     and not exists (select from public.warmth_link_blocks b where (b.user_id = me and b.blocked_id = x.pid) or (b.user_id = x.pid and b.blocked_id = me));
  -- 鑰匙跟著「能畫的人」走：有人離開、加入、被禁言、拿掉小程式權限就換一把，那個人聽不到、也插不進之後的
  if may_ then
    select encode(sha256(convert_to(s.secret || '|' || string_agg(m.user_id::text, ',' order by m.user_id), 'UTF8')), 'hex') into key_ from public.warmth_link_members m where m.room_id = rid
      and public.warmth_link__may(rid, m.user_id, 'mini');
  end if;
  return jsonb_strip_nulls(jsonb_build_object('now', now(), 'n', coalesce(last_, p_since, 0), 'top', s.n, 'mine', got, 'full', s.strokes, 'ok', may_, 'lead', i.author = me or public.warmth_link__lead(rid, me),
      'cast', case when key_ is not null then jsonb_build_object('t', 'wd-' || left(encode(sha256(convert_to('t|' || key_, 'UTF8')), 'hex'), 40), 'k', key_) end))
    || jsonb_build_object('rows', rows_, 'here', here_);
end $$;

/* ---------- 內容的規則 ---------- */
-- 接力小說接在 p_prev 後面輪到誰。有人讓出這一棒（data.turn = { at: 接在哪一段, p: 給誰 }）就是那個人；名單上只剩一個人、或上一段是名單外的人寫的，就不擋
create or replace function public.warmth_link__cowrite_next(w public.warmth_mini_items, p_prev uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare everyone uuid[]; spot integer; last_ uuid;
begin
  select array_agg(m.user_id order by x.ordinality) into everyone from jsonb_array_elements_text(w.data -> 'who') with ordinality x join public.warmth_link_members m on m.room_id = w.room_id and m.user_id::text = x.value;
  if everyone is null or cardinality(everyone) < 2 then return null; end if;
  if w.data #>> '{turn,at}' = p_prev::text and w.data #>> '{turn,p}' = any (array(select x::text from unnest(everyone) x)) then return (w.data #>> '{turn,p}')::uuid; end if;
  select author into last_ from public.warmth_mini_items where id = p_prev;
  spot := array_position(everyone, last_); if spot is null then return null; end if;
  return everyone[spot % cardinality(everyone) + 1];
end $$;

create or replace function public.warmth_link__create_guard() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare up public.warmth_mini_items; q jsonb; a jsonb; o jsonb; v jsonb; g jsonb; n integer; m integer; skip integer := 0; next_ uuid; fresh boolean := tg_op = 'INSERT';
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if not fresh and (new.gone or old.gone or new.author is distinct from old.author) then return new; end if;   -- 刪掉、復原、作者註銷
  if new.app = 'tacit' and new.kind = 'round' then
    -- 引擎把「結束」「過了截止」當成全部公開：沒作答的人不能先結束來看別人的
    new.data := new.data - 'until';
    if new.state is distinct from (case when fresh then '' else old.state end) then
      if fresh or new.state <> 'done' then raise exception 'LINK_BAD: 沒有這種狀態'; end if;
      if not exists (select from public.warmth_mini_items where parent = new.id and kind = 'answer' and author = new.editor and not gone) then raise exception 'LINK_FORBIDDEN: 自己答完才能結束這一輪'; end if;
    end if;
    q := new.data -> 'q';
    if q is not distinct from (case when fresh then null else old.data -> 'q' end) then return new; end if;   -- 沒有題目的一輪什麼也做不了，畫面不會顯示
    if not fresh and exists (select from public.warmth_mini_items where parent = new.id and kind = 'answer' and not gone) then raise exception 'LINK_TOO_LATE: 已經有人作答，題目不能再改了'; end if;
    n := case when jsonb_typeof(q) = 'array' then jsonb_array_length(q) else 0 end;
    if n not between 1 and 20 then raise exception 'LINK_BAD: 一輪要有 1 到 20 題'; end if;
    for o in select * from jsonb_array_elements(q) loop
      m := case when jsonb_typeof(o -> 'o') = 'array' then jsonb_array_length(o -> 'o') else 0 end;
      if coalesce(length(btrim(o ->> 't')), 0) not between 1 and 120 or coalesce(o ->> 'k', '') not in ('ab', 'pick', 'text', 'guess')
        or not (case o ->> 'k' when 'ab' then m = 2 when 'pick' then m between 2 and 8 when 'guess' then m between 2 and 8 else m = 0 end)
        or exists (select from jsonb_array_elements(case when m > 0 then o -> 'o' else '[]'::jsonb end) x where jsonb_typeof(x) <> 'string' or length(btrim(x #>> '{}')) not between 1 and 40) then
        raise exception 'LINK_BAD: 有一題沒寫完整'; end if;
    end loop;
    perform public.warmth_link__safe(q::text);

  elsif new.app = 'tacit' and new.kind = 'answer' then
    if not fresh then
      if (old.data -> 'a', old.data -> 'g', old.parent) is distinct from (new.data -> 'a', new.data -> 'g', new.parent) then raise exception 'LINK_TOO_LATE: 交出去的答案不能再改'; end if;
      perform public.warmth_link__safe((new.data -> 'say')::text);
      return new;
    end if;
    select * into up from public.warmth_mini_items where id = new.parent;
    q := up.data -> 'q'; a := new.data -> 'a'; g := new.data -> 'g';
    if up.id is null or up.kind <> 'round' or new.slot <> '' then raise exception 'LINK_BAD: 找不到這一輪'; end if;
    if q is null then return new; end if;
    if jsonb_typeof(a) is distinct from 'array' or jsonb_array_length(a) <> jsonb_array_length(q) or (g is not null and jsonb_typeof(g) <> 'array') then raise exception 'LINK_BAD: 還有題目沒有作答'; end if;
    for n in 0 .. jsonb_array_length(q) - 1 loop
      o := q -> n; v := a -> n; m := case when jsonb_typeof(o -> 'o') = 'array' then jsonb_array_length(o -> 'o') else 0 end;
      if v is null or v = 'null'::jsonb then skip := skip + 1;
      elsif o ->> 'k' = 'text' then
        if jsonb_typeof(v) <> 'string' or length(btrim(v #>> '{}')) not between 1 and 200 then raise exception 'LINK_BAD: 還有題目沒有作答'; end if;
      else
        if jsonb_typeof(v) <> 'number' or v::text !~ '^[0-9]$' or v::text::integer >= m then raise exception 'LINK_BAD: 還有題目沒有作答'; end if;
        if o ->> 'k' = 'guess' and (jsonb_typeof(g -> n) is distinct from 'number' or (g -> n)::text !~ '^[0-9]$' or (g -> n)::text::integer >= m) then raise exception 'LINK_BAD: 還有題目沒有猜'; end if;
      end if;
    end loop;
    if skip > 2 or skip >= jsonb_array_length(q) then raise exception 'LINK_BAD: 最多跳過兩題，其他的寫完才能交'; end if;
    -- 看過別人的答案之後，不能把自己的刪掉重交
    if exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'answer' and x.author = new.author and x.gone)
      and exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'answer' and x.author is distinct from new.author) then raise exception 'LINK_ALREADY: 這一輪你已經交過了'; end if;
    perform public.warmth_link__safe(a::text);

  elsif new.app = 'draw' and new.kind = 'canvas' then
    if coalesce(new.data ->> 'w', '') !~ '^[0-9]{3,4}$' or coalesce(new.data ->> 'h', '') !~ '^[0-9]{3,4}$' then raise exception 'LINK_BAD: 紙的大小不對'; end if;
    if (new.data ->> 'w')::integer not between 256 and 4096 or (new.data ->> 'h')::integer not between 256 and 4096 or (new.data ->> 'w')::bigint * (new.data ->> 'h')::bigint > 4600000 then raise exception 'LINK_BAD: 紙的大小不對'; end if;
    if not fresh and (new.data -> 'w', new.data -> 'h') is distinct from (old.data -> 'w', old.data -> 'h') then raise exception 'LINK_BAD: 開始畫之後不能改紙的大小'; end if;

  elsif new.app = 'cowrite' and new.kind = 'work' then
    if coalesce(new.data ->> 't', '') not in ('story', 'oc', 'comic') then raise exception 'LINK_BAD: 沒有這種作品'; end if;
    -- 小說先換成設定稿，別人寫的段落就誰都能改了
    if not fresh and new.data ->> 't' is distinct from old.data ->> 't' then raise exception 'LINK_BAD: 開始之後不能換成別種作品'; end if;
    -- 設定稿、漫畫大家一起補；小說的書名、開場、約定只有開這本的人或管理者能改（輪到誰例外）
    if not fresh and old.data ->> 't' = 'story' and (old.title, old.body, old.state, old.data - 'turn') is distinct from (new.title, new.body, new.state, new.data - 'turn')
      and old.author is distinct from new.editor and not public.warmth_link__lead(new.room_id, new.editor) then raise exception 'LINK_FORBIDDEN: 只有開這本的人或管理者可以改這裡'; end if;
    -- 輪到誰：正輪到的人可以讓給別人；其他人要開這本的人或管理者才能改
    if not fresh and old.data ->> 't' = 'story' and old.data ->> 'order' = 'turn' and new.data -> 'turn' is distinct from old.data -> 'turn' and old.author is distinct from new.editor and not public.warmth_link__lead(new.room_id, new.editor)
      and public.warmth_link__cowrite_next(old, case when new.data #>> '{turn,at}' ~ '^[0-9a-f-]{36}$' then (new.data #>> '{turn,at}')::uuid end) is distinct from new.editor then raise exception 'LINK_FORBIDDEN: 還沒輪到你，不能換人'; end if;

  elsif new.app = 'cowrite' and new.kind = 'part' then
    if not fresh and new.parent is distinct from old.parent then raise exception 'LINK_BAD: 寫好的不能搬到別的作品'; end if;
    select * into up from public.warmth_mini_items where id = new.parent;
    if up.id is null or up.kind <> 'work' then raise exception 'LINK_BAD: 找不到這個作品'; end if;
    if fresh and up.state = 'done' then raise exception 'LINK_TOO_LATE: 這一篇已經寫完了'; end if;
    -- 小說的每一段只有寫的人能改；設定稿的關係與故事、漫畫的分頁，大家都能改
    if not fresh and up.data ->> 't' = 'story' and new.author is distinct from new.editor then raise exception 'LINK_FORBIDDEN: 只有寫這一段的人可以改'; end if;
    if up.data ->> 't' = 'story' then
      if btrim(new.body) = '' then raise exception 'LINK_BAD: 還沒寫內容'; end if;
      if (fresh or new.body is distinct from old.body) and up.data ->> 'max' ~ '^[0-9]{2,4}$' and length(regexp_replace(new.body, '\s', '', 'g')) > (up.data ->> 'max')::integer then raise exception 'LINK_TOO_BIG: 說好一段最多 % 字', up.data ->> 'max'; end if;
      if new.data ->> 'prev' is not null and (new.data ->> 'prev' !~ '^[0-9a-f-]{36}$' or not exists (select from public.warmth_mini_items x where x.id = (new.data ->> 'prev')::uuid and x.parent = new.parent and x.kind = 'part')) then raise exception 'LINK_BAD: 接不上前面那一段'; end if;
      if not fresh and new.data -> 'prev' is distinct from old.data -> 'prev' then raise exception 'LINK_BAD: 接在哪一段後面不能改'; end if;
      -- 說好輪流：接在最後面的那一段要輪到才能寫；「另一種寫法」（前面那一段已經有人接了）誰都可以
      if fresh and up.data ->> 'order' = 'turn' and jsonb_typeof(up.data -> 'who') = 'array' and new.data ->> 'prev' is not null
        and not exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'part' and not x.gone and x.data ->> 'prev' = new.data ->> 'prev') then
        next_ := public.warmth_link__cowrite_next(up, (new.data ->> 'prev')::uuid);
        if next_ is not null and next_ <> new.author then raise exception 'LINK_TOO_SOON: 還沒輪到你，等對方寫完這一段'; end if;
      end if;
    end if;
    if up.data ->> 't' = 'comic' and (fresh or new.data -> 'canvas' is distinct from old.data -> 'canvas') then
      if coalesce(new.data ->> 'canvas', '') !~ '^[0-9a-f-]{36}$' or not exists (select from public.warmth_mini_items x where x.id = (new.data ->> 'canvas')::uuid and x.room_id = new.room_id and x.app = 'draw' and x.kind = 'canvas' and not x.gone) then raise exception 'LINK_BAD: 找不到這一頁的紙'; end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists warmth_mini_create_guard on public.warmth_mini_items;
create trigger warmth_mini_create_guard before insert or update on public.warmth_mini_items for each row when (new.app in ('tacit', 'draw', 'cowrite')) execute function public.warmth_link__create_guard();

-- 只在「輪到你了」「都寫好了」的時候推播，不帶任何內容
create or replace function public.warmth_link__create_after() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare up public.warmth_mini_items; ids uuid[]; everyone uuid[]; next_ uuid; said text;
begin
  if to_regprocedure('public.warmth_link__push(uuid[],text,text,text,text,text,interval)') is null then return null; end if;
  select array_agg(m.user_id) into everyone from public.warmth_link_members m where m.room_id = new.room_id;
  if new.kind = 'answer' then
    if exists (select from unnest(everyone) p where not exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'answer' and x.author = p and not x.gone)) then return null; end if;
    ids := array_remove(everyone, new.author); said := case when cardinality(everyone) = 2 then '兩個人都寫好了，可以一起打開' else '大家都寫好了，可以一起打開' end;
    perform public.warmth_link__push(array(select p from unnest(ids) p join public.warmth_link_members m on m.room_id = new.room_id and m.user_id = p and not m.muted
      where not exists (select from public.warmth_link_blocks b where b.user_id = p and b.blocked_id = new.author)), 'mini', '默契問答', said, '/link/mini/' || new.room_id || '/tacit/' || new.parent, 'tacit:' || new.parent);
    return null;
  end if;
  select * into up from public.warmth_mini_items where id = new.parent;
  if up.data ->> 't' is distinct from 'story' or up.data ->> 'order' is distinct from 'turn' or jsonb_typeof(up.data -> 'who') is distinct from 'array' then return null; end if;
  -- 「另一種寫法」不算接棒
  if new.data ->> 'prev' is not null and exists (select from public.warmth_mini_items x where x.parent = new.parent and x.kind = 'part' and not x.gone and x.id <> new.id and x.data ->> 'prev' = new.data ->> 'prev') then return null; end if;
  next_ := public.warmth_link__cowrite_next(up, new.id);
  if next_ is null or next_ = new.author then return null; end if;
  if exists (select from public.warmth_link_members m where m.room_id = new.room_id and m.user_id = next_ and not m.muted) and not exists (select from public.warmth_link_blocks b where b.user_id = next_ and b.blocked_id = new.author) then
    perform public.warmth_link__push(array[next_], 'mini', '共同創作', '輪到你接下去寫了', '/link/mini/' || new.room_id || '/cowrite/' || new.parent, 'cowrite:' || new.parent);
  end if;
  return null;
end $$;
drop trigger if exists warmth_mini_create_after on public.warmth_mini_items;
create trigger warmth_mini_create_after after insert on public.warmth_mini_items for each row
  when ((new.app = 'tacit' and new.kind = 'answer') or (new.app = 'cowrite' and new.kind = 'part')) execute function public.warmth_link__create_after();

/* ---------- 註銷與匯出 ---------- */
-- 要在 warmth_mini_leave 之前（觸發器照名字排）：一起畫的紙，開紙的人走了，別人的筆畫要留著
create or replace function public.warmth_link__draw_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.warmth_mini_items i set author = null where i.author = old.id and i.app = 'draw' and i.kind = 'canvas'
    and exists (select from public.warmth_draw_ink k where k.canvas = i.id and k.author is distinct from old.id);
  return old;
end $$;
drop trigger if exists warmth_draw_leave on public.warmth_link_profiles;
create trigger warmth_draw_leave before delete on public.warmth_link_profiles for each row execute function public.warmth_link__draw_leave();

-- 我畫過的筆畫（最近三千批，每張畫分開）
create or replace function public.warmth_link__export_draw(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('drawings', coalesce(jsonb_agg(d.j order by d.first_), '[]'::jsonb)) from (
    select min(k.at) first_, jsonb_build_object('canvas', k.canvas, 'title', max(i.title) filter (where public.warmth_link__mini_seen(p_me, i, k.at)), 'width', max(i.data ->> 'w'), 'height', max(i.data ->> 'h'), 'from', min(k.at), 'to', max(k.at), 'ops', jsonb_agg(k.ops order by k.n)) j
      from (select * from public.warmth_draw_ink where author = p_me order by at desc limit 3000) k join public.warmth_mini_items i on i.id = k.canvas group by k.canvas) d
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_draw_sheets', 'warmth_draw_ink', 'warmth_draw_here'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__draw_op', 'warmth_link_draw', 'warmth_link__cowrite_next', 'warmth_link__create_guard', 'warmth_link__create_after', 'warmth_link__draw_leave',
    'warmth_link__export_draw']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

-- 一起聽、一起看、群組音樂台、直播。
--   warmth_link_stage(p_room, p_app, p_item, p_op, p)   播放、暫停、跳轉、下一首、誰在場。時間由伺服器蓋章，每一台裝置照同一個時間推算進度
--   warmth_link_stage_now(p_room)                       這個聊天室現在有沒有人在聽、在看、在直播（頂列那一條用）
--   warmth_link_live(p_item, …)                         直播間的座位與連線信號；畫面是主播直接傳給觀眾，不經過也不存在這裡
-- 一定要成立的事：
-- · 進度（data.play）、主持人、排歌方式只有這裡的函式能改；「只有主持人能控制」由伺服器擋。
-- · 來源只收三種：這個聊天室裡、由本人放上來並確認有權分享的檔案；站內原創曲；YouTube／bilibili 的影片編號（用官方播放器）。
-- · 直播最多 8 位觀眾；受保護的帳號不能開也不能看；互相封鎖的人連不上。
-- 需要 20270407_warmth_link_mini、20270413_warmth_link_groups、20270418_warmth_link_mini_notes（檔案）。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 規則 ---------- */
insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values
  ('music',  'deck',  'any', 'lead',   'lead', 'no', '{}', false, false, 1, 500, 4000),           -- data.play 進度、who 誰能控制、host 主持人、order 排法、loop；由 warmth_link_stage 建立
  ('music',  'track', 'any', 'any',    'lead', 'no', '{"like":{}}', false, false, 400, 8000, 2000),   -- body＝歌詞；細節看下面的檢查
  ('cinema', 'show',  'any', 'lead',   'lead', 'no', '{"like":{},"come":{},"rate":{"size":700}}', false, false, 300, 1000, 4000),
  ('cinema', 'note',  'any', 'author', 'lead', 'no', '{"like":{}}', false, false, 20000, 80, 200),    -- 彈幕：data.t 第幾秒、c 顏色、spoil 有劇透
  ('live',   'live',  'any', 'lead',   'lead', 'no', '{"like":{}}', false, false, 300, 600, 3000),
  ('live',   'say',   'any', 'author', 'lead', 'no', '{}', false, false, 20000, 120, 100)
on conflict (app, kind) do update set post = excluded.post, edit = excluded.edit, lose = excluded.lose, hide = excluded.hide,
  marks = excluded.marks, agree = excluded.agree, history = excluded.history, most = excluded.most, body = excluded.body, data = excluded.data;

create table if not exists public.warmth_stage_here (
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  app text not null check (app in ('music', 'cinema')),
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  item uuid not null,
  at timestamptz not null default clock_timestamp(),
  v jsonb not null default '{}'::jsonb check (octet_length(v::text) <= 200),   -- solo 自己聽、ready 準備好了
  primary key (room_id, app, pid)
);
create index if not exists warmth_stage_here_pid on public.warmth_stage_here (pid);
create table if not exists public.warmth_stage_lives (
  item uuid primary key references public.warmth_mini_items(id) on delete cascade,
  likes integer not null default 0
);
create table if not exists public.warmth_stage_seats (
  item uuid not null references public.warmth_mini_items(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  sid uuid not null,
  host boolean not null default false,
  until_at timestamptz not null,
  primary key (item, pid)
);
create unique index if not exists warmth_stage_seats_sid on public.warmth_stage_seats (item, sid);   -- 連線資料照 sid 送：兩個人不能用同一個
create index if not exists warmth_stage_seats_pid on public.warmth_stage_seats (pid);
create table if not exists public.warmth_stage_signals (
  id bigint generated always as identity primary key,
  item uuid not null references public.warmth_mini_items(id) on delete cascade,
  sender uuid not null,
  peer uuid not null,
  msg jsonb not null check (octet_length(msg::text) <= 32768),
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_stage_signals_peer on public.warmth_stage_signals (item, peer, id);

/* ---------- 小工具 ---------- */
create or replace function public.warmth_link__stage_ms(t timestamptz default clock_timestamp()) returns bigint
language sql volatile set search_path = '' as $$ select floor(extract(epoch from t) * 1000)::bigint $$;

create or replace function public.warmth_link__stage_num(p jsonb, k text, lo numeric, hi numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p -> k) = 'number' and (p ->> k)::numeric between lo and hi then round((p ->> k)::numeric, 3) end
$$;
-- 在 p_ms 那一刻播到第幾秒
create or replace function public.warmth_link__stage_pos(play jsonb, p_ms bigint, p_dur numeric default null) returns numeric
language sql immutable set search_path = '' as $$
  select greatest(0, least(coalesce(p_dur, 86400), coalesce((play ->> 'pos')::numeric, 0) + case when play ->> 'on' = 'true' then greatest(0, p_ms - (play ->> 'at')::bigint) / 1000.0 else 0 end))::numeric(10, 3)
$$;

-- 接下來哪一首：還沒放過的，照順序／票數／輪流。畫面上的排列用同一個規則（os/mini/music-deck.mjs 的 order）
create or replace function public.warmth_link__stage_next(p_room uuid, p_cur uuid, p_order text) returns uuid
language sql stable security definer set search_path = '' as $$
  select x.id from (
    select i.id, i.pos, i.made, (select count(*) from public.warmth_mini_marks m where m.item = i.id and m.kind = 'like') likes,
      row_number() over (partition by i.author order by i.pos, i.made, i.id) turn
    from public.warmth_mini_items i where i.room_id = p_room and i.app = 'music' and i.kind = 'track' and not i.gone and i.state <> 'done' and i.id is distinct from p_cur) x
  order by case p_order when 'vote' then -x.likes when 'turn' then x.turn else 0 end, x.pos, x.made, x.id limit 1
$$;

create or replace function public.warmth_link__stage_here(p_room uuid, p_app text, p_item uuid, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('p', h.pid, 'v', h.v) order by h.pid = p_me desc, h.pid), '[]'::jsonb) from public.warmth_stage_here h
   where h.room_id = p_room and h.app = p_app and h.item = p_item and h.at > clock_timestamp() - interval '50 seconds'
     and exists (select from public.warmth_link_members m where m.room_id = p_room and m.user_id = h.pid)
     and (h.pid = p_me or not public.warmth_link__is_blocked(p_me, h.pid))
$$;

-- 也通知自己：同一個人可能開著兩台裝置
create or replace function public.warmth_link__stage_tell(p_room uuid, p_me uuid) returns void
language sql volatile security definer set search_path = '' as $$
  select public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = p_room), 'stage')
$$;

/* ---------- 內容的檢查 ---------- */
create or replace function public.warmth_link__stage_guard() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare d jsonb := new.data; o jsonb := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end; fresh boolean := tg_op = 'INSERT'; f public.warmth_mini_files; deck jsonb; who uuid := new.editor;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('warmth.leave', true), '') = 'on' then return new; end if;   -- 有人註銷，只是拿掉他的名字
  if current_setting('warmth.stage', true) = 'on' then return new; end if;
  if not fresh and (new.gone is distinct from old.gone or new.author is distinct from old.author or who is null
    or (new.title, new.body, new.data, new.state, new.pos, new.due, new.parent, new.duty) is not distinct from (old.title, old.body, old.data, old.state, old.pos, old.due, old.parent, old.duty)) then return new; end if;
  if new.kind = 'deck' then raise exception 'LINK_FORBIDDEN: 播放只能用播放鍵控制'; end if;

  -- 檔案：這個聊天室裡、我自己放上來的，而且勾了「有權分享」
  if d ->> 'src' = 'file' and (d -> 'ref') is distinct from (o -> 'ref') then
    if coalesce(d ->> 'ref', '') !~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then raise exception 'LINK_BAD: 檔案讀不到，重新選一次'; end if;
    select * into f from public.warmth_mini_files where id = (d ->> 'ref')::uuid and room_id = new.room_id and author = who;
    if f.id is null or f.have < f.parts then raise exception 'LINK_NOT_FOUND: 檔案還沒有傳完，重新放一次'; end if;
    if d ->> 'ok' is distinct from 'true' then raise exception 'LINK_FORBIDDEN: 請先確認你有權分享這個檔案'; end if;
    if new.app = 'music' and (f.mime !~ '^audio/' or f.size > 8388608) then raise exception 'LINK_TOO_BIG: 歌曲請用 8 MB 以內的音樂檔'; end if;
    if new.app = 'cinema' and f.mime !~ '^(audio|video)/' then raise exception 'LINK_BAD: 這不是影片檔'; end if;
  end if;

  if new.kind = 'track' then
    d := case when o ? 'last' then d || jsonb_build_object('last', o -> 'last') else d - 'last' end; new.data := d;   -- 上次放到它的時間只有伺服器寫
    if new.title = '' then raise exception 'LINK_BAD: 先寫歌名'; end if;
    if new.state is distinct from (case when fresh then '' else old.state end) then raise exception 'LINK_FORBIDDEN: 播放只能用播放鍵控制'; end if;
    if fresh then
      if not (case d ->> 'src' when 'file' then true when 'orig' then d ->> 'ref' in ('orbit', 'paper', 'signal', 'rain', 'sunrise', 'pool', 'kite', 'midnight', 'garden') when 'yt' then d ->> 'ref' ~ '^[A-Za-z0-9_-]{11}$' else false end)
        then raise exception 'LINK_BAD: 只能放自己有權分享的檔案、站內原創曲或 YouTube 影片'; end if;
    elsif (d - 'dur') is distinct from (o - 'dur') and ((d -> 'src', d -> 'ref') is distinct from (o -> 'src', o -> 'ref') or new.author is distinct from who and not public.warmth_link__lead(new.room_id, who))
      or new.title is distinct from old.title and new.author is distinct from who and not public.warmth_link__lead(new.room_id, who) then raise exception 'LINK_FORBIDDEN: 只有點歌的人或管理者可以改'; end if;
    if d ? 'dur' and public.warmth_link__stage_num(d, 'dur', 1, 36000) is null then raise exception 'LINK_BAD: 歌曲長度不對'; end if;
    if length(coalesce(d ->> 'by', '')) > 60 then raise exception 'LINK_TOO_BIG: 演出者最多 60 字'; end if;
    perform public.warmth_link__safe(d ->> 'by');
    -- 順序：自己點的歌隨時能移；別人的歌，主持人模式下只有主持人能移
    if not fresh and new.pos is distinct from old.pos and new.author is distinct from who and not public.warmth_link__lead(new.room_id, who) then
      select data into deck from public.warmth_mini_items where room_id = new.room_id and app = 'music' and kind = 'deck' and not gone limit 1;
      if deck ->> 'who' = 'host' and deck ->> 'host' is distinct from who::text then raise exception 'LINK_FORBIDDEN: 現在只有主持人可以排歌'; end if;
    end if;

  elsif new.kind = 'show' then
    if new.title = '' then raise exception 'LINK_BAD: 先寫片名'; end if;
    if d ? 'dur' and public.warmth_link__stage_num(d, 'dur', 0, 86400) is null then raise exception 'LINK_BAD: 影片長度不對'; end if;
    if (d -> 'play', d -> 'who', d -> 'host') is distinct from (o -> 'play', o -> 'who', o -> 'host') or new.state is distinct from (case when fresh then '' else old.state end) then raise exception 'LINK_FORBIDDEN: 播放只能用播放鍵控制'; end if;
    if fresh or (d -> 'src', d -> 'ref') is distinct from (o -> 'src', o -> 'ref') then
      if not fresh and old.state <> '' then raise exception 'LINK_TOO_LATE: 已經開演，不能換片'; end if;
      if not (case d ->> 'src' when 'file' then true when 'own' then true when 'yt' then d ->> 'ref' ~ '^[A-Za-z0-9_-]{11}$' when 'bili' then d ->> 'ref' ~ '^(BV[0-9A-Za-z]{10}|av[0-9]{1,14})$' else false end)
        then raise exception 'LINK_BAD: 只能放自己有權分享的檔案，或 YouTube、bilibili 的影片'; end if;
    end if;

  elsif new.kind = 'note' then
    if new.parent is null or not exists (select from public.warmth_mini_items where id = new.parent and kind = 'show') then raise exception 'LINK_GONE: 這場放映已經不在了'; end if;
    if btrim(new.body) = '' or public.warmth_link__stage_num(d, 't', 0, 86400) is null then raise exception 'LINK_BAD: 彈幕沒有寫字'; end if;
    if fresh then perform public.warmth_link__hit(who, 'danmaku', 40, interval '1 minute', '彈幕發得太快了'); end if;

  elsif new.kind = 'live' then
    if fresh then
      if new.title = '' then new.title := '直播'; end if;
      if d ->> 'src' not in ('screen', 'camera', 'board') then raise exception 'LINK_BAD: 選一種直播方式'; end if;
      if d ->> 'src' <> 'board' and public.warmth_link__minor(who) then raise exception 'LINK_CALL_PROTECTED: 帳號保護已限制直播'; end if;
      if coalesce((select config ->> 'who' from public.warmth_mini_apps where room_id = new.room_id and app = 'live'), 'all') = 'lead' and not public.warmth_link__lead(new.room_id, who) then raise exception 'LINK_FORBIDDEN: 這個群只有管理者可以直播'; end if;
      -- 畫板直播沒有座位：跟 stage_now 一樣，六小時內沒結束的都算還在播
      if exists (select from public.warmth_mini_items i left join public.warmth_stage_seats s on s.item = i.id and s.host and s.until_at > clock_timestamp()
        where i.room_id = new.room_id and i.app = 'live' and i.kind = 'live' and i.state = 'on' and not i.gone and i.author <> who
          and (s.item is not null or i.data ->> 'src' = 'board' and i.made > now() - interval '6 hours')) then raise exception 'LINK_ALREADY: 已經有人在直播了'; end if;
      perform set_config('warmth.stage', 'on', true);   -- 上一場沒有正常結束的，一起收掉
      update public.warmth_mini_items set state = 'done', rev = new.rev where room_id = new.room_id and app = 'live' and kind = 'live' and state = 'on' and not gone;
      perform set_config('warmth.stage', '', true);
      new.state := 'on';
    else
      if old.state = 'done' and new.state <> 'done' then raise exception 'LINK_TOO_LATE: 直播已經結束了'; end if;
      if new.author is distinct from who and (new.title, new.body, new.data) is distinct from (old.title, old.body, old.data) then raise exception 'LINK_FORBIDDEN: 只有主播可以改'; end if;
      if (d -> 'src') is distinct from (o -> 'src') then raise exception 'LINK_BAD: 直播方式不能改'; end if;
      if new.state = 'done' and old.state <> 'done' then delete from public.warmth_stage_seats where item = new.id; perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = new.room_id), 'stage'); end if;
    end if;

  elsif new.kind = 'say' then
    if new.parent is null or not exists (select from public.warmth_mini_items where id = new.parent and kind = 'live' and state = 'on') then raise exception 'LINK_GONE: 直播已經結束了'; end if;
    if btrim(new.body) = '' then raise exception 'LINK_BAD: 還沒寫字'; end if;
    if fresh then perform public.warmth_link__hit(who, 'live_say', 40, interval '1 minute', '說得太快了，休息一下'); end if;
  end if;
  return new;
end $$;
drop trigger if exists stage_guard on public.warmth_mini_items;
create trigger stage_guard before insert or update on public.warmth_mini_items for each row when (new.app in ('music', 'cinema', 'live')) execute function public.warmth_link__stage_guard();

/* ---------- 播放 ---------- */
-- p_op：look 只看 · here 我在場（每 20 秒一次，p 放 solo、ready）· bye 離開
--   play {t?, pos?} · pause {pos?} · seek {pos} · next {n} 換下一首（n＝我看到第幾次切換，慢一步的不會連跳兩首）· prev {n} · start 開演（倒數三秒）· over 散場 · set {who, host, order, loop}
create or replace function public.warmth_link_stage(p_room uuid, p_app text, p_item uuid default null, p_op text default 'look', p jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid; i public.warmth_mini_items; c public.warmth_mini_items; a jsonb := case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end; pl jsonb; d jsonb; v bigint; ms bigint; seen timestamptz;
  dur numeric; at_ numeric; want uuid; came boolean := false; told boolean := false; alone boolean; changed boolean := false; boss boolean; next_ uuid; pause_ boolean := false; st text;
begin
  if p_app not in ('music', 'cinema') or p_op not in ('look', 'here', 'bye', 'play', 'pause', 'seek', 'next', 'prev', 'start', 'over', 'set') then raise exception 'LINK_BAD: 沒有這個動作'; end if;
  rid := public.warmth_link__mini_room(p_room, me, p_op not in ('look', 'bye'));
  if p_op not in ('look', 'here', 'bye') then
    perform public.warmth_link__need(rid, me, 'mini');
    perform public.warmth_link__hit(me, 'stage', 90, interval '1 minute', '按得太快了，等一下再試');
    v := public.warmth_link__mini_rev(rid);   -- 同一個聊天室排隊：兩個人同時按，先到的算數
  end if;
  if p_app = 'music' then
    select * into i from public.warmth_mini_items where room_id = rid and app = 'music' and kind = 'deck' and not gone limit 1;
    if i.id is null and p_op not in ('look', 'bye') then
      if v is null then v := public.warmth_link__mini_rev(rid); select * into i from public.warmth_mini_items where room_id = rid and app = 'music' and kind = 'deck' and not gone limit 1; end if;
      if i.id is null then
        perform set_config('warmth.stage', 'on', true);
        insert into public.warmth_mini_items(id, room_id, app, kind, author, title, data, rev) values (gen_random_uuid(), rid, 'music', 'deck', null, '音樂台', jsonb_build_object('who', 'all', 'host', me, 'order', case when exists (select from public.warmth_link_rooms where id = rid and kind = 'group') then 'vote' else 'list' end, 'loop', true, 'play', '{"pos":0,"on":false,"n":0}'::jsonb), v) returning * into i;
        insert into public.warmth_mini_apps(room_id, app, adder, pos) values (rid, 'music', me, (select count(*) from public.warmth_mini_apps where room_id = rid)) on conflict do nothing;
        perform set_config('warmth.stage', '', true); changed := true;
      end if;
    end if;
  else
    select * into i from public.warmth_mini_items where id = p_item and room_id = rid and app = 'cinema' and kind = 'show' and not gone;
    if i.id is null then raise exception 'LINK_GONE: 這場放映已經不在了'; end if;
  end if;
  ms := public.warmth_link__stage_ms();
  if i.id is null then return jsonb_build_object('now', ms, 'here', '[]'::jsonb); end if;
  if v is not null then select * into i from public.warmth_mini_items where id = i.id for update; end if;

  -- 誰在場
  if p_op = 'bye' then
    delete from public.warmth_stage_here where room_id = rid and app = p_app and pid = me; came := found;
  elsif p_op <> 'look' then
    if p_op = 'here' then told := exists (select from public.warmth_stage_here h where h.room_id = rid and h.app = p_app and h.pid = me and h.v is distinct from jsonb_strip_nulls(jsonb_build_object('solo', case when a ->> 'solo' = 'true' then true end, 'ready', case when a ->> 'ready' = 'true' then true end))); end if;
    select at into seen from public.warmth_stage_here where room_id = rid and app = p_app and pid = me and item = i.id;
    came := seen is null or seen < clock_timestamp() - interval '50 seconds';
    if came then select max(at) into seen from public.warmth_stage_here where room_id = rid and app = p_app and item = i.id; end if;
    insert into public.warmth_stage_here as h (room_id, app, pid, item, v) values (rid, p_app, me, i.id, jsonb_strip_nulls(jsonb_build_object('solo', case when a ->> 'solo' = 'true' then true end, 'ready', case when a ->> 'ready' = 'true' then true end)))
      on conflict (room_id, app, pid) do update set item = excluded.item, at = clock_timestamp(), v = case when p_op = 'here' then excluded.v else h.v end;
  end if;
  alone := not exists (select from public.warmth_stage_here where room_id = rid and app = p_app and item = i.id and pid <> me and at > clock_timestamp() - interval '50 seconds');
  pl := coalesce(i.data -> 'play', '{"pos":0,"on":false,"n":0}'::jsonb);
  -- 大家都走了還在播：停在最後有人的那一刻，下次進來從那裡接
  pause_ := pl ->> 'on' = 'true' and alone and (p_op = 'bye' and came or p_op = 'here' and came and coalesce(seen, clock_timestamp()) < clock_timestamp() - interval '50 seconds');
  if pause_ and v is null then
    v := public.warmth_link__mini_rev(rid); select * into i from public.warmth_mini_items where id = i.id for update; pl := i.data -> 'play';
  end if;
  if p_app = 'music' and pl ->> 't' is not null then select * into c from public.warmth_mini_items where id = (pl ->> 't')::uuid and not gone; else c := null; end if;
  dur := case when p_app = 'music' then (c.data ->> 'dur')::numeric else (i.data ->> 'dur')::numeric end;
  at_ := public.warmth_link__stage_pos(pl, ms, dur);
  d := i.data; st := i.state;

  if pause_ then
    pl := pl || jsonb_build_object('on', false, 'pos', public.warmth_link__stage_pos(pl, case when p_op = 'bye' then ms else public.warmth_link__stage_ms(seen) end, dur), 'at', ms); changed := true;
  elsif p_op not in ('look', 'here', 'bye') then
    boss := d ->> 'who' is distinct from 'host' or d ->> 'host' = me::text or p_app = 'cinema' and i.author = me and not d ? 'host' or public.warmth_link__lead(rid, me) and not exists (select from public.warmth_link_rooms where id = rid and kind = 'direct');
    -- 放完自己會換下一首：這不算誰在控制，誰先到都可以
    if not boss and not (p_op = 'next' and pl ->> 'on' = 'true' and dur is not null and at_ >= dur - 1.5) then raise exception 'LINK_FORBIDDEN: 現在只有主持人可以控制'; end if;
    if p_app = 'cinema' and p_op in ('next', 'prev') or p_app = 'music' and p_op in ('start', 'over') then raise exception 'LINK_BAD: 沒有這個動作'; end if;
    if p_app = 'cinema' and st = 'done' and p_op <> 'set' then raise exception 'LINK_TOO_LATE: 這場已經散場了'; end if;

    if p_op = 'set' then
      if a ? 'who' and a ->> 'who' in ('all', 'host') then d := d || jsonb_build_object('who', a ->> 'who'); end if;
      if a ? 'host' then
        if coalesce(a ->> 'host', '') !~ '^[0-9a-f-]{36}$' or not exists (select from public.warmth_link_members where room_id = rid and user_id = (a ->> 'host')::uuid) then raise exception 'LINK_BAD: 主持人要是這裡的成員'; end if;
        d := d || jsonb_build_object('host', a ->> 'host');
      end if;
      if a ->> 'who' = 'host' and not d ? 'host' then d := d || jsonb_build_object('host', me); end if;
      if a ->> 'order' in ('list', 'vote', 'turn') then d := d || jsonb_build_object('order', a ->> 'order'); end if;
      if jsonb_typeof(a -> 'loop') = 'boolean' then d := d || jsonb_build_object('loop', a -> 'loop'); end if;
    elsif p_op = 'pause' then
      -- 按的人聽到哪裡就停在哪裡（跟伺服器算的差太多就不採用）
      pl := pl || jsonb_build_object('on', false, 'pos', case when abs(coalesce(public.warmth_link__stage_num(a, 'pos', 0, 86400), -99) - at_) < 3 then public.warmth_link__stage_num(a, 'pos', 0, 86400) else at_ end, 'at', ms, 'by', me);
    elsif p_op = 'seek' then
      at_ := public.warmth_link__stage_num(a, 'pos', 0, 86400); if at_ is null then raise exception 'LINK_BAD: 跳轉的位置不對'; end if;
      pl := pl || jsonb_build_object('pos', least(at_, coalesce(dur, at_)), 'at', ms, 'by', me);
    elsif p_op = 'start' then
      pl := pl || jsonb_build_object('on', true, 'pos', coalesce(public.warmth_link__stage_num(a, 'pos', 0, 86400), 0), 'at', ms + 4000, 'by', me); st := 'play';
      d := d || jsonb_build_object('began', ms);
    elsif p_op = 'over' then
      pl := pl || jsonb_build_object('on', false, 'pos', at_, 'at', ms, 'by', me); st := 'done';
    elsif p_op = 'play' and (p_app = 'cinema' or a ->> 't' is null and c.id is not null) then
      if p_app = 'cinema' and st = '' then raise exception 'LINK_BAD: 還沒有開演'; end if;
      if pl ->> 'on' is distinct from 'true' then
        at_ := coalesce(public.warmth_link__stage_num(a, 'pos', 0, 86400), at_); if dur is not null and at_ >= dur - 1 then at_ := 0; end if;
        pl := pl || jsonb_build_object('on', true, 'pos', at_, 'at', ms, 'by', me);
      end if;
    else   -- 換歌：play {t}、next、prev，或台上還沒有歌的時候按播放
      if p_op in ('next', 'prev') and (a ->> 'n') is distinct from (pl ->> 'n') then   -- 別人已經切過了
        if came then perform public.warmth_link__stage_tell(rid, me); end if;
        return jsonb_build_object('now', ms, 'item', public.warmth_link__mini_json(i, me), 'here', public.warmth_link__stage_here(rid, p_app, i.id, me), 'late', true);
      end if;
      perform set_config('warmth.stage', 'on', true);
      if p_op = 'play' and a ->> 't' is not null then
        begin next_ := (a ->> 't')::uuid; exception when others then raise exception 'LINK_BAD: 找不到這首歌'; end;
        if not exists (select from public.warmth_mini_items where id = next_ and room_id = rid and app = 'music' and kind = 'track' and not gone) then raise exception 'LINK_GONE: 這首歌已經拿掉了'; end if;
      elsif p_op = 'prev' then
        select id into next_ from public.warmth_mini_items where room_id = rid and app = 'music' and kind = 'track' and not gone and state = 'done' and id is distinct from c.id order by (data ->> 'last')::bigint desc nulls last limit 1;
        if next_ is null then next_ := c.id; end if;
      else
        next_ := public.warmth_link__stage_next(rid, c.id, d ->> 'order');
        if next_ is null and d ->> 'loop' = 'true' then
          update public.warmth_mini_items set state = '', rev = v where room_id = rid and app = 'music' and kind = 'track' and not gone and state = 'done';
          next_ := coalesce(public.warmth_link__stage_next(rid, c.id, d ->> 'order'), c.id);
        end if;
      end if;
      if c.id is not null and c.id is distinct from next_ then update public.warmth_mini_items set state = case when p_op = 'prev' then '' else 'done' end, data = data || jsonb_build_object('last', ms), rev = v where id = c.id; end if;
      if next_ is null then pl := pl || jsonb_build_object('on', false, 'pos', 0, 'at', ms, 'n', coalesce((pl ->> 'n')::int, 0) + 1);   -- 全部放完了
      else
        update public.warmth_mini_items set state = '', rev = v where id = next_ and state <> '';
        pl := pl || jsonb_build_object('t', next_, 'on', true, 'pos', 0, 'at', ms, 'by', me, 'n', coalesce((pl ->> 'n')::int, 0) + 1);
      end if;
      perform set_config('warmth.stage', '', true);
    end if;
    changed := true;
  end if;

  if changed and v is not null then
    perform set_config('warmth.stage', 'on', true);
    update public.warmth_mini_items set data = d || jsonb_build_object('play', pl), state = st, rev = v, ver = ver + 1, changed = clock_timestamp(), editor = case when p_op in ('here', 'bye') then null else me end where id = i.id returning * into i;
    perform set_config('warmth.stage', '', true);
    perform public.warmth_link__mini_wake(rid, me);
  end if;
  if came or changed or told then perform public.warmth_link__stage_tell(rid, me); end if;
  return jsonb_build_object('now', public.warmth_link__stage_ms(), 'item', public.warmth_link__mini_json(i, me), 'here', public.warmth_link__stage_here(rid, p_app, i.id, me));
end $$;

create or replace function public.warmth_link_stage_now(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me); i public.warmth_mini_items; h jsonb; out jsonb := '{}'; t text;
begin
  select * into i from public.warmth_mini_items where room_id = rid and app = 'music' and kind = 'deck' and not gone limit 1;
  if i.id is not null then
    h := public.warmth_link__stage_here(rid, 'music', i.id, me);
    if h <> '[]'::jsonb then
      select title into t from public.warmth_mini_items where id = (i.data #>> '{play,t}')::uuid and not gone and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = author);
      out := out || jsonb_build_object('music', jsonb_strip_nulls(jsonb_build_object('id', i.id, 'title', t, 'on', i.data #> '{play,on}', 'here', (select jsonb_agg(x -> 'p') from jsonb_array_elements(h) x))));
    end if;
  end if;
  for i in select * from public.warmth_mini_items x where x.room_id = rid and x.app = 'cinema' and x.kind = 'show' and not x.gone and x.state <> 'done' and x.id in (select item from public.warmth_stage_here where room_id = rid and app = 'cinema' and at > clock_timestamp() - interval '50 seconds')
    and not exists (select from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = x.author) order by x.changed desc limit 1 loop
    out := out || jsonb_build_object('cinema', jsonb_build_object('id', i.id, 'title', i.title, 'state', i.state, 'here', (select jsonb_agg(x -> 'p') from jsonb_array_elements(public.warmth_link__stage_here(rid, 'cinema', i.id, me)) x)));
  end loop;
  select x.* into i from public.warmth_mini_items x left join public.warmth_stage_seats s on s.item = x.id and s.host and s.until_at > clock_timestamp()
    where (s.item is not null or x.data ->> 'src' = 'board' and x.made > now() - interval '6 hours') and x.room_id = rid and x.app = 'live' and x.kind = 'live' and x.state = 'on' and not x.gone and not public.warmth_link__is_blocked(me, x.author) limit 1;
  if i.id is not null then out := out || jsonb_build_object('live', jsonb_build_object('id', i.id, 'title', i.title, 'by', i.author, 'src', i.data ->> 'src', 'n', (select count(*) from public.warmth_stage_seats where item = i.id and not host and until_at > clock_timestamp()))); end if;
  return out || jsonb_build_object('now', public.warmth_link__stage_ms());
end $$;

/* ---------- 直播間 ---------- */
-- enter／sync／signal／leave 跟語音頻道同一套規矩；主播只跟觀眾連，觀眾之間不連。like：p_body {n} 送幾個喜歡
create or replace function public.warmth_link_live(p_item uuid, p_action text, p_session uuid, p_after bigint default 0, p_to uuid default null, p_body jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); i public.warmth_mini_items; s public.warmth_stage_seats; o public.warmth_stage_seats; t timestamptz; moved boolean := false; n integer; peers_ jsonb; mail jsonb; crowd jsonb; tell uuid[];
begin
  if p_action is null or p_action not in ('enter', 'sync', 'signal', 'leave', 'like') or p_session is null or p_after is null or p_after < 0 then raise exception 'LINK_BAD: 直播操作的格式不對'; end if;
  select * into i from public.warmth_mini_items where id = p_item and app = 'live' and kind = 'live';
  if i.id is null then raise exception 'LINK_NOT_FOUND: 找不到這場直播'; end if;
  perform pg_advisory_xact_lock(hashtextextended('live:' || i.id::text, 0));
  if p_action = 'leave' then
    delete from public.warmth_stage_seats where item = i.id and pid = me and sid = p_session;
    if found then perform public.warmth_link__wake(array(select pid from public.warmth_stage_seats where item = i.id and pid <> me), 'stage'); end if;
    return jsonb_build_object('left', true);
  end if;
  perform public.warmth_link__mini_room(i.room_id, me, true);
  select * into i from public.warmth_mini_items where id = i.id;
  if i.gone or i.state <> 'on' then raise exception 'LINK_GONE: 直播已經結束了'; end if;
  if i.data ->> 'src' = 'board' then raise exception 'LINK_BAD: 畫板直播請直接打開畫板'; end if;
  if public.warmth_link__minor(me) then raise exception 'LINK_CALL_PROTECTED: 帳號保護已限制直播'; end if;
  if i.author <> me and public.warmth_link__is_blocked(me, i.author) then raise exception 'LINK_NOT_FOUND: 找不到這場直播'; end if;
  if i.author = me then perform public.warmth_link__need(i.room_id, me, 'mini'); end if;   -- 被禁言、拿掉小程式權限的主播不能繼續播
  t := clock_timestamp();
  -- 斷線的、已經不在這個聊天室的，座位都收掉：主播下一次更新就不再把畫面給他
  delete from public.warmth_stage_seats x where x.item = i.id and (x.until_at <= t or not exists (select from public.warmth_link_members m where m.room_id = i.room_id and m.user_id = x.pid) or x.host and not public.warmth_link__may(i.room_id, x.pid, 'mini')); get diagnostics n = row_count; moved := n > 0;
  delete from public.warmth_stage_signals where item = i.id and at < t - interval '45 seconds';
  select * into s from public.warmth_stage_seats where item = i.id and pid = me;
  if p_action = 'enter' and s.sid is distinct from p_session then
    perform public.warmth_link__hit(me, 'live_join', 30, interval '10 minutes', '進出得太頻繁，等一下再試');
    -- 連線編號別人看得到（要拿來連線），所以不能拿別人的坐進來；用過的編號留下的信也清掉
    if exists (select from public.warmth_stage_seats where item = i.id and sid = p_session) then raise exception 'LINK_BAD: 連線沒有成功，重新進來一次'; end if;
    delete from public.warmth_stage_signals where item = i.id and p_session in (sender, peer);
    delete from public.warmth_stage_seats where item = i.id and pid = me;
    if i.author <> me then
      if not exists (select from public.warmth_stage_seats where item = i.id and host) then raise exception 'LINK_WAIT: 主播還沒有連上，等一下再進來'; end if;
      if (select count(*) from public.warmth_stage_seats where item = i.id and not host) >= 8 then raise exception 'LINK_LIMIT: 直播間最多 8 位觀眾，現在滿了'; end if;
    end if;
    insert into public.warmth_stage_seats(item, pid, sid, host, until_at) values (i.id, me, p_session, i.author = me, t + interval '35 seconds') returning * into s;
    insert into public.warmth_stage_lives(item) values (i.id) on conflict do nothing;
    if s.host then perform public.warmth_link__stage_tell(i.room_id, me); end if;
    moved := true;
  else
    if s.sid is distinct from p_session then raise exception 'LINK_GONE: 直播已經斷線，或在另一台裝置打開了'; end if;
    update public.warmth_stage_seats set until_at = t + interval '35 seconds' where item = i.id and pid = me;
  end if;
  if p_action = 'like' then
    perform public.warmth_link__hit(me, 'live_like', 60, interval '1 minute', '按得太快了，休息一下');
    update public.warmth_stage_lives set likes = least(likes + coalesce(public.warmth_link__int(p_body, 'n', 1, 30), 1), 99999999) where item = i.id; moved := true;
  end if;
  if moved then perform public.warmth_link__wake(array(select pid from public.warmth_stage_seats where item = i.id and pid <> me), 'stage'); end if;
  if p_action = 'signal' then
    if p_session = p_to or jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text) > 32768 or (p_body - array['type', 'sdp']) <> '{}' or coalesce(p_body ->> 'type', '') not in ('offer', 'answer')
      or jsonb_typeof(p_body -> 'sdp') is distinct from 'string' or left(p_body ->> 'sdp', 3) <> 'v=0' then raise exception 'LINK_BAD: 直播連線內容有誤'; end if;
    select * into o from public.warmth_stage_seats where item = i.id and sid = p_to;
    if o.sid is null or o.host = s.host or public.warmth_link__is_blocked(me, o.pid) then raise exception 'LINK_GONE: 對方已經離開直播'; end if;
    perform public.warmth_link__hit(me, 'live_sdp', 80, interval '1 minute', '請稍後重新連線');
    insert into public.warmth_stage_signals(item, sender, peer, msg) values (i.id, p_session, p_to, p_body);
    perform public.warmth_link__wake(array[o.pid], 'stage');
    return jsonb_build_object('sent', true);
  end if;
  perform public.warmth_link__hit(me, 'live_sync', 150, interval '1 minute', '請稍後更新直播');
  delete from public.warmth_stage_signals where item = i.id and peer = p_session and id <= p_after;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.sid, 'user', x.pid) order by x.sid), '[]'::jsonb) into peers_ from public.warmth_stage_seats x where x.item = i.id and x.host <> s.host and not public.warmth_link__is_blocked(me, x.pid);
  select coalesce(jsonb_agg(x.pid order by x.pid), '[]'::jsonb) into crowd from public.warmth_stage_seats x where x.item = i.id and not x.host and (x.pid = me or not public.warmth_link__is_blocked(me, x.pid));
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'from', q.sender, 'body', q.msg) order by q.id), '[]'::jsonb) into mail
    from (select g.* from public.warmth_stage_signals g join public.warmth_stage_seats x on x.item = g.item and x.sid = g.sender where g.item = i.id and g.peer = p_session and g.id > p_after order by g.id limit 16) q;
  return jsonb_build_object('id', p_session, 'host', s.host, 'lease', 35, 'peers', peers_, 'pending', mail, 'crowd', crowd, 'likes', (select likes from public.warmth_stage_lives where item = i.id));
end $$;


-- 通話中繼的短期憑證：跟 0413 的那一支一樣，多認得直播（p_kind＝'live'）。改那邊的規則時，這裡要一起改；單獨重跑 0413 之後也要再跑一次這個檔
create or replace function public.warmth_link_voice_route(
  p_kind text,p_room uuid,p_session uuid default null
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  at0 timestamptz;
  allowed boolean:=false;
begin
  if p_room is null or p_kind is null or p_kind not in('direct','air','table','room','live')
      or (p_kind='direct')<>(p_session is null) then
    raise exception 'LINK_ROUTE_INPUT: 請確認通話類型與連線編號';
  end if;
  if public.warmth_link__minor(who) then
    raise exception 'LINK_CALL_PROTECTED: 帳號保護已限制即時通話';
  end if;
  at0:=clock_timestamp();
  if p_kind='direct' then
    -- Only during initial call setup. The caller needs to make an offer
    -- first. Only the original invited friend may subsequently answer.
    select exists(
      select from public.warmth_friend_activities a
      join public.warmth_link_rooms r on r.id=a.room_id and r.kind='direct'
      join public.warmth_link_messages m on m.id=a.invite and m.room_id=r.id
      join public.warmth_link_friends f on f.user_id=a.host and f.friend_id=case when a.host=r.a_id then r.b_id else r.a_id end
      join public.warmth_link_friends b on b.user_id=f.friend_id and b.friend_id=a.host
      left join public.warmth_friend_calls c on c.id=a.id
      where a.id=p_room and a.kind in ('voicecall','videocall') and a.phase='lobby'
        and m.created_at+interval '2 minutes'>at0
        and f.created_at<=m.created_at and b.created_at<=m.created_at
        and not public.warmth_link__minor(a.host) and not public.warmth_link__minor(f.friend_id)
        and warmth_link_private.pair_visible(who,a.host,f.friend_id,f.created_at,b.created_at,a.room_id,a.invite,a.kind,a.id)
        and ((who=a.host and c.id is null) or
          (who=f.friend_id and c.offer is not null and c.answer is null and c.expires_at>at0))
    ) into allowed;
  elsif p_kind='table' then
    select exists(
      select from warmth_table_private.games g
      join warmth_table_private.voice v on v.game=g.id and v.pid=who
      where g.id=p_room and g.phase<>'finished' and v.sid=p_session and v.until_at>at0
        and warmth_table_private.ok_member(g.id,who,g.gm)
        and exists(select from warmth_table_private.voice p where p.game=g.id
          and p.pid<>who and p.until_at>at0 and not public.warmth_link__minor(p.pid)
          and warmth_table_private.ok_member(g.id,p.pid,g.gm))
    ) into allowed;
  elsif p_kind='room' then
    select exists(
      select from public.warmth_group_voice v join public.warmth_link_members m on m.room_id=v.room_id and m.user_id=who
      where v.room_id=p_room and v.user_id=who and v.sid=p_session and v.until_at>at0
        and public.warmth_link__may(p_room,who,'talk')
        and exists(select from public.warmth_group_voice p where p.room_id=v.room_id and p.user_id<>who and p.until_at>at0
          and not public.warmth_link__minor(p.user_id) and not public.warmth_link__is_blocked(who,p.user_id))
    ) into allowed;
  elsif p_kind='live' then
    -- 直播：只有主播和觀眾之間要連
    select exists(
      select from public.warmth_stage_seats v join public.warmth_mini_items i on i.id=v.item and i.state='on' and not i.gone
      join public.warmth_link_members m on m.room_id=i.room_id and m.user_id=who
      where v.item=p_room and v.pid=who and v.sid=p_session and v.until_at>at0
        and (not v.host or public.warmth_link__may(i.room_id,who,'mini'))
        and exists(select from public.warmth_stage_seats p where p.item=v.item and p.host<>v.host and p.until_at>at0
          and not public.warmth_link__minor(p.pid) and not public.warmth_link__is_blocked(who,p.pid))
    ) into allowed;
  else
    select exists(
      select from warmth_air_private.shows s
      join warmth_air_private.line v on v.show_id=s.id and v.pid=who
      where s.id=p_room and v.sid=p_session and v.until_at>at0
        and warmth_air_private.phase(s)='live' and s.started+interval '3 hours'>at0
        and warmth_air_private.may_stream(s,who,v.speaks)
        and exists(select from warmth_air_private.line p where p.show_id=s.id
          and p.pid<>who and p.until_at>at0 and (v.speaks or p.speaks)
          and not public.warmth_link__is_blocked(who,p.pid)
          and warmth_air_private.may_stream(s,p.pid,p.speaks))
    ) into allowed;
  end if;
  if allowed is not true then raise exception 'LINK_ROUTE_DENIED: 通話已結束或授權已失效';end if;
  perform public.warmth_link__hit(who,'voice_route',12,interval '10 minutes','請稍後再連線');
  perform public.warmth_link__hit(who,'voice_route_day',120,interval '1 day','今日中繼連線已達上限');
  return jsonb_build_object('v',1,'ticket',gen_random_uuid(),'issued',floor(extract(epoch from clock_timestamp()))::bigint);
end $$;

/* ---------- 每天清理、匯出我的資料 ---------- */
create or replace function public.warmth_link__stage_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.warmth_stage_here where at < now() - interval '1 day';
  delete from public.warmth_stage_signals where at < now() - interval '10 minutes';
  delete from public.warmth_stage_seats where until_at < now() - interval '10 minutes';
  get diagnostics n = row_count; return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-stage-sweep', '19 20 * * *', 'select public.warmth_link__stage_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

create or replace function public.warmth_link__export_stage(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('items', coalesce(jsonb_agg(jsonb_build_object('room', i.room_id, 'app', i.app, 'kind', i.kind, 'title', i.title, 'body', i.body, 'data', i.data - 'play' - 'host', 'made', i.made,
      'rate', (select value from public.warmth_mini_marks m where m.item = i.id and m.kind = 'rate' and m.pid = p_me)) order by i.made), '[]'::jsonb))
  from (select * from public.warmth_link__mini_wrote(p_me, array['music', 'cinema', 'live'])
    union all select i.* from public.warmth_mini_items i join public.warmth_mini_marks m on m.item = i.id and m.kind = 'rate' and m.pid = p_me
      where i.author is distinct from p_me and not i.gone and i.app in ('music', 'cinema', 'live') and public.warmth_link__mini_seen(p_me, i, m.at)) i
$$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_stage_here', 'warmth_stage_lives', 'warmth_stage_seats', 'warmth_stage_signals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__stage_ms', 'warmth_link__stage_num', 'warmth_link__stage_pos', 'warmth_link__stage_next', 'warmth_link__stage_here',
    'warmth_link__stage_tell', 'warmth_link__stage_guard', 'warmth_link_stage', 'warmth_link_stage_now', 'warmth_link_live', 'warmth_link_voice_route',
    'warmth_link__stage_sweep', 'warmth_link__export_stage']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

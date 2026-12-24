-- ANGEL MINI：一起聽、一起看、直播間。
-- 內容還是 warmth_mini_items 的一列；這裡只放一定要由伺服器決定的事：
--   時間軸現在是第幾秒、誰能按播放、換歌大家只換一次、幾票才跳過、同一個位子不能坐兩個人、
--   直播最多幾個人看、誰是主播、連線用的短期訊號。
-- 播放的狀態寫在 data：playing、pos（秒）、at（pos 是哪個時刻的，伺服器時間、毫秒）、by（誰按的）、act（按了什麼）、n（第幾次動作）。
-- 需要 20270315_warmth_link_mini。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 小工具 ---------- */
create or replace function public.warmth_link__tick() returns bigint
language sql volatile set search_path = '' as $$ select floor(extract(epoch from clock_timestamp()) * 1000)::bigint $$;

create or replace function public.warmth_link__num(d jsonb, k text, lo double precision, hi double precision, def double precision default null) returns double precision
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(d -> k) = 'number' then least(hi, greatest(lo, (d ->> k)::double precision)) else def end
$$;

create or replace function public.warmth_link__uuid(s text) returns uuid
language sql immutable set search_path = '' as $$
  select case when s ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then s::uuid end
$$;

-- 時間軸上現在是第幾秒：在播就從 at 往後算，不會超過片長
create or replace function public.warmth_link__play_pos(d jsonb) returns double precision
language sql volatile set search_path = '' as $$
  select greatest(0, least(coalesce(public.warmth_link__num(d, 'len', 0, 1e9) / 1000, 1e6),
    public.warmth_link__num(d, 'pos', 0, 1e6, 0)
      + case when d ->> 'playing' = 'true' then greatest(0, public.warmth_link__tick() - public.warmth_link__num(d, 'at', 0, 1e14, 0)) / 1000.0 else 0 end))
$$;

-- 現在真的在場的人：手機每半分鐘回報一次，超過 70 秒沒消息就不算
create or replace function public.warmth_link__play_here(p_item uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select k.pid from public.warmth_mini_marks k join public.warmth_mini_items i on i.id = k.item
      join public.warmth_link_members m on m.room_id = i.room_id and m.user_id = k.pid
    where k.item = p_item and k.kind = 'here' and k.at > clock_timestamp() - interval '70 seconds' order by k.at)
$$;

/* ---------- 音樂台：一個聊天室一台，不屬於哪一個人 ---------- */
create or replace function public.warmth_link_deck(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); i public.warmth_mini_items; v bigint;
begin
  perform public.warmth_link__hit(me, 'play', 180, interval '1 minute', '按得太快了，等一下');
  v := public.warmth_link__mini_rev(rid);   -- 兩個人同時第一次打開也只會有一台
  select * into i from public.warmth_mini_items where room_id = rid and app = 'music' and kind = 'deck' and not gone order by made limit 1;
  if i.id is null then
    insert into public.warmth_mini_items(id, room_id, app, kind, author, rev, data) values (gen_random_uuid(), rid, 'music', 'deck', null, v, '{"playing":false,"pos":0,"n":0}') returning * into i;
    insert into public.warmth_mini_apps(room_id, app, adder, pos) values (rid, 'music', me, (select count(*) from public.warmth_mini_apps where room_id = rid)) on conflict do nothing;
    perform public.warmth_link__mini_wake(rid, me);
  end if;
  return jsonb_build_object('now', public.warmth_link__tick(), 'item', public.warmth_link__mini_json(i, me));
end $$;

-- 換到下一首、上一首或指定的一首；回傳音樂台新的 data。呼叫的人已經鎖住這台
create or replace function public.warmth_link__turn(i public.warmth_mini_items, p_me uuid, p_to text, p_end boolean, p_lead double precision, v bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare o jsonb := i.data; c public.warmth_mini_items; n public.warmth_mini_items; t bigint := public.warmth_link__tick(); lo double precision; hi double precision; loop_ text := coalesce(o ->> 'loop', '');
begin
  select * into c from public.warmth_mini_items where id = public.warmth_link__uuid(o ->> 'track') and room_id = i.room_id and app = 'music' and kind = 'track' and not gone;
  if p_end and loop_ = 'one' and c.id is not null then n := c;
  elsif p_to = 'prev' then
    select * into n from public.warmth_mini_items where room_id = i.room_id and app = 'music' and kind = 'track' and not gone and state = 'played' and id is distinct from c.id
      order by public.warmth_link__num(data, 'when', 0, 1e14, 0) desc limit 1;
    if n.id is null then n := c; end if;
  elsif coalesce(p_to, 'next') = 'next' then
    select * into n from public.warmth_mini_items where room_id = i.room_id and app = 'music' and kind = 'track' and not gone and state = '' and id is distinct from c.id order by pos, made, id limit 1;
    if n.id is null and loop_ = 'all' then n := c; end if;
  else
    select * into n from public.warmth_mini_items where id = public.warmth_link__uuid(p_to) and room_id = i.room_id and app = 'music' and kind = 'track' and not gone;
    if n.id is null then raise exception 'LINK_GONE: 這首歌已經不在清單裡了'; end if;
  end if;
  if c.id is not null and c.id is distinct from n.id then
    select min(pos), max(pos) into lo, hi from public.warmth_mini_items where room_id = i.room_id and app = 'music' and kind = 'track' and not gone and state = '';
    update public.warmth_mini_items set rev = v, ver = ver + 1, changed = clock_timestamp(),
        state = case when p_to = 'prev' or loop_ = 'all' then '' else 'played' end,
        pos = case when p_to = 'prev' then coalesce(lo, 0) - 1024 when loop_ = 'all' then greatest(coalesce(hi, 0), c.pos) + 1024 else c.pos end,
        data = case when p_to = 'prev' then data else data || jsonb_build_object('when', t, 'with', to_jsonb((public.warmth_link__play_here(i.id))[1:12])) end
      where id = c.id;
    delete from public.warmth_mini_marks where item = c.id and kind = 'skip';
    -- 聽過的留最近一千首，再早的連同那時候送的話一起收掉
    with old as (select id from public.warmth_mini_items where room_id = i.room_id and app = 'music' and kind = 'track' and not gone and state = 'played' order by changed desc offset 1000)
      update public.warmth_mini_items x set gone = true, rev = v, changed = clock_timestamp() from old where x.id = old.id or x.parent = old.id;
  end if;
  if n.id is null then return o || jsonb_build_object('track', null, 'len', null, 'playing', false, 'pos', 0, 'at', t, 'by', p_me, 'act', 'stop'); end if;
  if n.id is distinct from c.id then update public.warmth_mini_items set state = 'on', rev = v, ver = ver + 1 where id = n.id; end if;
  return o || jsonb_build_object('track', n.id, 'len', n.data -> 'ms', 'playing', true, 'pos', 0, 'at', t + p_lead::bigint, 'by', p_me, 'act', 'turn');
end $$;

/* ---------- 播放控制：一起聽的音樂台、一起看的放映 ---------- */
-- p_act：
--   here   我在場（{ on:false } 離開；{ s } 狀態、{ o } 我的檔案差幾秒）。每半分鐘叫一次，沒有變化就不吵別人
--   play pause seek（{ pos, lead } lead＝幾毫秒之後才開始，給大家一起倒數）、len（{ ms } 片長，誰先讀到誰寫）
--   set    { who:'any'|'lead', loop:''|'all'|'one' }
--   一起聽：turn（{ from, to:'next'|'prev'|編號, why:'end' } from 對不上就是別人已經換了）、skip（想跳過，一半的人就換）、move（{ id, before }）
--   一起看：start、back（回來了）、ask（想停一下）、seat（{ s:'D5' }）、src（換片子）、end、undo
create or replace function public.warmth_link_play(p_id uuid, p_act text, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me(); d jsonb := coalesce(p_data, '{}'::jsonb); i public.warmth_mini_items; c public.warmth_mini_items; b public.warmth_mini_items; o jsonb; st text; val jsonb;
  rid uuid; direct boolean; show boolean; lead boolean; may boolean; v bigint; t bigint; pos double precision; wait_ double precision; here uuid[]; votes integer; hit boolean := true; x double precision; y double precision;
begin
  if jsonb_typeof(d) <> 'object' then raise exception 'LINK_BAD: 內容的格式不對'; end if;
  select * into i from public.warmth_mini_items where id = p_id and not gone;
  if i.id is null or not ((i.app = 'music' and i.kind = 'deck') or (i.app = 'cinema' and i.kind = 'show'))
    or exists (select from public.warmth_link_blocks where user_id = me and blocked_id = i.author) then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  show := i.app = 'cinema';
  select kind = 'direct' into direct from public.warmth_link_rooms where id = i.room_id;
  rid := public.warmth_link__mini_room(i.room_id, me, direct or p_act <> 'here');   -- 被禁言的人不能按，但是可以一起聽
  perform public.warmth_link__hit(me, 'play', 180, interval '1 minute', '按得太快了，等一下');

  if p_act = 'here' then
    val := jsonb_strip_nulls(jsonb_build_object('s', left(d ->> 's', 8), 'o', round(public.warmth_link__num(d, 'o', -3600, 3600)::numeric, 1)));
    if d ->> 'on' = 'false' then
      delete from public.warmth_mini_marks where item = i.id and kind in ('here', 'ask') and pid = me; hit := found;
      if hit then v := public.warmth_link__mini_rev(rid); end if;
    else
      update public.warmth_mini_marks set at = clock_timestamp() where item = i.id and kind = 'here' and pid = me and value = val and at > clock_timestamp() - interval '70 seconds';
      hit := not found;
      if hit then
        v := public.warmth_link__mini_rev(rid);
        insert into public.warmth_mini_marks(item, pid, kind, value) values (i.id, me, 'here', val) on conflict (item, kind, pid) do update set value = excluded.value, at = clock_timestamp();
      end if;
    end if;
    if hit then
      update public.warmth_mini_items set rev = v where id = i.id;
      perform public.warmth_link__mini_wake(rid, me);
    end if;
    select * into i from public.warmth_mini_items where id = i.id;
    return jsonb_build_object('now', public.warmth_link__tick(), 'item', public.warmth_link__mini_json(i, me));
  end if;

  v := public.warmth_link__mini_rev(rid);
  select * into i from public.warmth_mini_items where id = p_id and not gone for update;
  if i.id is null then raise exception 'LINK_GONE: 這個已經不在了'; end if;
  o := i.data; st := i.state; t := public.warmth_link__tick(); pos := public.warmth_link__play_pos(o); here := public.warmth_link__play_here(i.id);
  -- 兩個人的聊天沒有管理者（兩邊都算）：放映只認開場的那個人，不然「只有放映的人能控制」擋不住對方
  lead := (show and i.author = me) or (not (show and direct) and public.warmth_link__lead(rid, me));
  may := lead or coalesce(o ->> 'who', 'any') <> 'lead';
  wait_ := public.warmth_link__num(d, 'lead', 0, 15000, 0);
  if show and st = 'done' and p_act not in ('undo', 'len') then raise exception 'LINK_TOO_LATE: 這一場已經散場了'; end if;
  if not may and p_act in ('play', 'pause', 'seek', 'start', 'back', 'src', 'end', 'undo', 'move', 'set') then
    raise exception 'LINK_FORBIDDEN: %', case when show then '這一場只有放映的人能控制，可以按「想停一下」' else '現在只有管理者能控制播放' end; end if;

  if p_act = 'play' and not show and public.warmth_link__uuid(o ->> 'track') is null then p_act := 'turn'; d := '{"to":"next"}'; end if;
  case
    when p_act = 'play' then
      if o ->> 'playing' = 'true' and not d ? 'pos' then hit := false;
      else o := o || jsonb_build_object('playing', true, 'pos', round(public.warmth_link__num(d, 'pos', 0, 1e6, pos)::numeric, 3), 'at', t + wait_::bigint, 'by', me, 'act', 'play', 'wait', null); end if;
    when p_act = 'pause' then
      if o ->> 'playing' is distinct from 'true' and d ->> 'why' is null then hit := false;
      else
        o := o || jsonb_build_object('playing', false, 'pos', round(public.warmth_link__num(d, 'pos', 0, 1e6, pos)::numeric, 3), 'at', t, 'by', me, 'act', case when d ->> 'why' = 'wc' then 'wc' else 'pause' end);
        if d ->> 'why' = 'wc' and not coalesce(o -> 'wait', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('p', me)) then
          o := jsonb_set(o, '{wait}', coalesce(o -> 'wait', '[]'::jsonb) || jsonb_build_object('p', me, 'at', t)); end if;
      end if;
      delete from public.warmth_mini_marks where item = i.id and kind = 'ask';
    when p_act = 'seek' then
      o := o || jsonb_build_object('pos', round(public.warmth_link__num(d, 'pos', 0, 1e6, pos)::numeric, 3), 'at', t + case when o ->> 'playing' = 'true' then wait_ else 0 end::bigint, 'by', me, 'act', 'seek');
    when p_act = 'len' then
      x := public.warmth_link__num(d, 'ms', 1000, 86400000); y := public.warmth_link__num(o, 'len', 0, 1e9);
      if x is null or abs(x - coalesce(y, 0)) < 1500 or (y is not null and not lead) or (not show and d ->> 'id' is distinct from o ->> 'track') then hit := false;
      else
        o := o || jsonb_build_object('len', round(x::numeric));
        if not show then update public.warmth_mini_items set data = data || jsonb_build_object('ms', round(x::numeric)), rev = v, ver = ver + 1 where id = public.warmth_link__uuid(o ->> 'track'); end if;
      end if;
    when p_act = 'set' then
      if d ? 'who' then
        if not lead then raise exception 'LINK_FORBIDDEN: 只有管理者可以改誰能控制'; end if;
        o := o || jsonb_build_object('who', case when d ->> 'who' = 'lead' then 'lead' end); end if;
      if d ? 'loop' and not show then o := o || jsonb_build_object('loop', case when d ->> 'loop' in ('all', 'one') then d ->> 'loop' end); end if;

    -- 一起聽
    when p_act = 'turn' and not show then
      if d ? 'from' and (d ->> 'from') is distinct from (o ->> 'track') then hit := false;   -- 別人的手機先換了
      elsif d ->> 'why' = 'end' then
        -- 放到底了：誰先回報都只換一次；時間明明還沒到的不算
        if o ->> 'playing' is distinct from 'true' or pos < coalesce(public.warmth_link__num(o, 'len', 0, 1e9) / 1000 - 5, 0) then hit := false;
        else o := public.warmth_link__turn(i, me, 'next', true, 900, v); end if;
      else
        if not may then raise exception 'LINK_FORBIDDEN: 現在只有管理者能控制播放'; end if;
        select * into c from public.warmth_mini_items where id = public.warmth_link__uuid(o ->> 'track') and not gone;
        if not lead and c.id is not null and c.author is distinct from me and cardinality(here) > 2 then raise exception 'LINK_VOTE: 這首是別人放的，按「想跳過」讓大家決定'; end if;
        o := public.warmth_link__turn(i, me, d ->> 'to', false, public.warmth_link__num(d, 'lead', 0, 15000, 900), v);
      end if;
    when p_act = 'skip' and not show then
      select * into c from public.warmth_mini_items where id = public.warmth_link__uuid(o ->> 'track') and room_id = rid and kind = 'track' and not gone;
      if c.id is null or (d ? 'from' and d ->> 'from' is distinct from c.id::text) then hit := false;
      elsif d ->> 'on' = 'false' then
        delete from public.warmth_mini_marks where item = c.id and kind = 'skip' and pid = me;
        update public.warmth_mini_items set rev = v where id = c.id;
      else
        if not me = any (here) then raise exception 'LINK_FORBIDDEN: 加入一起聽之後才能投票跳過'; end if;
        insert into public.warmth_mini_marks(item, pid, kind) values (c.id, me, 'skip') on conflict do nothing;
        select count(*) into votes from public.warmth_mini_marks where item = c.id and kind = 'skip' and pid = any (here);
        if lead or (c.author = me and may) or votes * 2 >= cardinality(here) then o := public.warmth_link__turn(i, me, 'next', false, 900, v) || '{"act":"skip"}';
        else update public.warmth_mini_items set rev = v where id = c.id; end if;
      end if;
    when p_act = 'move' and not show then
      select * into c from public.warmth_mini_items where id = public.warmth_link__uuid(d ->> 'id') and room_id = rid and app = 'music' and kind = 'track' and state = '' and not gone;
      select * into b from public.warmth_mini_items where id = public.warmth_link__uuid(d ->> 'before') and room_id = rid and app = 'music' and kind = 'track' and state = '' and not gone;
      if c.id is null or b.id = c.id then hit := false;
      else
        select max(q.pos) into x from public.warmth_mini_items q where q.room_id = rid and q.app = 'music' and q.kind = 'track' and q.state = '' and not q.gone and q.id <> c.id and (b.id is null or q.pos < b.pos);
        c.pos := case when b.id is null then coalesce(x, 0) + 1024 when x is null then b.pos - 1024 else (x + b.pos) / 2 end;
        update public.warmth_mini_items set pos = c.pos, rev = v, ver = ver + 1 where id = c.id;
        if b.id is not null and x is not null and b.pos - x < 0.001 then   -- 插太多次，中間沒有空位了：重新排過
          with r as (select q.id, row_number() over (order by q.pos, q.id = b.id, q.made, q.id) * 1024 as p from public.warmth_mini_items q where q.room_id = rid and q.app = 'music' and q.kind = 'track' and q.state = '' and not q.gone)
            update public.warmth_mini_items q set pos = r.p, rev = v, ver = ver + 1 from r where q.id = r.id;
        end if;
      end if;

    -- 一起看
    when p_act = 'start' and show then
      if jsonb_typeof(o -> 'src') is distinct from 'object' then raise exception 'LINK_BAD: 先選好要看的影片'; end if;
      if st <> 'on' then
        perform public.warmth_link__push(array(select k.pid from public.warmth_mini_marks k join public.warmth_link_members m on m.room_id = rid and m.user_id = k.pid
            where k.item = i.id and k.kind = 'seat' and k.pid <> me and not k.pid = any (here)), 'mini', left(i.title, 60), '燈暗了，正片要開始', '/link/mini/' || rid || '/cinema/' || i.id, 'show:' || i.id, interval '0');
      end if;
      st := 'on';
      o := o || jsonb_build_object('playing', true, 'pos', round(public.warmth_link__num(d, 'pos', 0, 1e6, pos)::numeric, 3), 'at', t + wait_::bigint, 'by', me, 'act', 'start', 'wait', null, 'began', coalesce(o -> 'began', to_jsonb(t)));
    when p_act = 'back' and show then
      val := (select jsonb_agg(w) from jsonb_array_elements(coalesce(o -> 'wait', '[]'::jsonb)) w where w ->> 'p' <> me::text);
      o := o || jsonb_build_object('wait', val, 'by', me, 'act', 'back');
      if val is null and d ->> 'play' = 'true' then o := o || jsonb_build_object('playing', true, 'at', t + wait_::bigint); end if;
    when p_act = 'ask' and show then
      if d ->> 'on' = 'false' then delete from public.warmth_mini_marks where item = i.id and kind = 'ask' and pid = me;
      else insert into public.warmth_mini_marks(item, pid, kind) values (i.id, me, 'ask') on conflict (item, kind, pid) do update set at = clock_timestamp(); end if;
    when p_act = 'seat' and show then
      if d ->> 's' is null then delete from public.warmth_mini_marks where item = i.id and kind = 'seat' and pid = me;
      else
        if d ->> 's' !~ '^[A-H]([1-9]|1[0-2])$' then raise exception 'LINK_BAD: 沒有這個位子'; end if;
        if exists (select from public.warmth_mini_marks where item = i.id and kind = 'seat' and pid <> me and value ->> 's' = d ->> 's') then raise exception 'LINK_TAKEN: 這個位子剛剛有人坐了，換一個'; end if;
        insert into public.warmth_mini_marks(item, pid, kind, value) values (i.id, me, 'seat', jsonb_build_object('s', d ->> 's')) on conflict (item, kind, pid) do update set value = excluded.value, at = clock_timestamp();
      end if;
    when p_act = 'src' and show then
      if jsonb_typeof(d -> 'src') is distinct from 'object' or octet_length((d -> 'src')::text) > 2000 or not coalesce(d -> 'src' ->> 't', '') in ('yt', 'bili', 'dy', 'url', 'file', 'chat', 'ext')
        or coalesce(d -> 'src' ->> 'u', 'https://') !~ '^https?://' then raise exception 'LINK_BAD: 這個影片來源不能用'; end if;
      o := o || jsonb_build_object('src', d -> 'src', 'len', round(public.warmth_link__num(d, 'len', 1000, 86400000)::numeric), 'playing', false, 'pos', 0, 'at', t, 'by', me, 'act', 'src', 'wait', null);
    when p_act = 'end' and show then
      st := 'done'; o := o || jsonb_build_object('playing', false, 'pos', round(pos::numeric, 3), 'at', t, 'by', me, 'act', 'end', 'over', t, 'wait', null, 'with', to_jsonb(here[1:30]));
      delete from public.warmth_mini_marks where item = i.id and kind = 'ask';
    when p_act = 'undo' and show then
      if st <> 'done' or public.warmth_link__num(o, 'over', 0, 1e14, 0) < t - 900000 then hit := false;
      else st := 'on'; o := o || jsonb_build_object('over', null, 'with', null, 'by', me, 'act', 'undo'); end if;
    else raise exception 'LINK_BAD: 沒有這個操作';
  end case;

  if hit then
    if o is distinct from i.data then o := o || jsonb_build_object('n', public.warmth_link__num(i.data, 'n', 0, 1e12, 0) + 1); end if;
    o := jsonb_strip_nulls(o);
    if octet_length(o::text) > 8000 then raise exception 'LINK_TOO_BIG: 內容太多了'; end if;
    update public.warmth_mini_items set data = o, state = st, rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me where id = i.id;
    perform public.warmth_link__mini_wake(rid, me);
  end if;
  select * into i from public.warmth_mini_items where id = i.id;
  return jsonb_build_object('now', public.warmth_link__tick(), 'item', public.warmth_link__mini_json(i, me), 'done', hit);
end $$;

/* ---------- 電影票：傳到聊天裡的卡片 ---------- */
create or replace function public.warmth_link__card_ticket(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare rid uuid := public.warmth_link__mini_room(p_room, p_me); i public.warmth_mini_items; tz text; w timestamp; seat text;
begin
  select * into i from public.warmth_mini_items where id = public.warmth_link__uuid(p_card ->> 'id') and room_id = rid and app = 'cinema' and kind = 'show' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這個聊天室裡沒有這一場，可能已經拿掉了'; end if;
  begin tz := coalesce(nullif(i.data ->> 'tz', ''), 'Asia/Taipei'); w := i.due at time zone tz; exception when others then w := i.due at time zone 'Asia/Taipei'; end;
  select value ->> 's' into seat from public.warmth_mini_marks where item = i.id and kind = 'seat' and pid = p_me;
  return jsonb_strip_nulls(jsonb_build_object('id', i.id, 'room', rid, 'title', left(i.title, 60), 'due', i.due, 'seat', seat, 'src', i.data -> 'src' ->> 't', 'len', i.data -> 'len',
    'sub', case when w is null then '等大家到齊就開演' else extract(month from w)::integer || ' 月 ' || extract(day from w)::integer || ' 日 ' || to_char(w, 'HH24:MI') || ' 開演' end,
    'body', '[電影票] ' || left(i.title, 60)));
end $$;

/* ---------- 直播間 ---------- */
create table if not exists public.warmth_live_seats (
  item uuid not null references public.warmth_mini_items(id) on delete cascade,
  pid uuid not null references public.warmth_link_profiles(id) on delete cascade,
  sid uuid not null unique,                -- 這一次連線；重新整理、換角色都會換一個
  role text not null check (role in ('host', 'voice', 'watch')),
  since timestamptz not null default clock_timestamp(),
  until_at timestamptz not null,           -- 30 秒沒有回報就不算在場
  primary key (item, pid)
);
create index if not exists warmth_live_seats_pid on public.warmth_live_seats (pid);
create table if not exists public.warmth_live_signals (
  id bigint generated always as identity primary key,
  to_sid uuid not null references public.warmth_live_seats(sid) on delete cascade,
  from_sid uuid not null,
  body jsonb not null check (octet_length(body::text) <= 48000),
  at timestamptz not null default clock_timestamp()
);
create index if not exists warmth_live_signals_to on public.warmth_live_signals (to_sid, id);

-- 收掉一場：連線全部放掉，留言和截圖留著
create or replace function public.warmth_link__live_end(p_id uuid, p_over bigint, p_by uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare i public.warmth_mini_items; v bigint;
begin
  select * into i from public.warmth_mini_items where id = p_id;
  v := public.warmth_link__mini_rev(i.room_id);
  select * into i from public.warmth_mini_items where id = p_id and state <> 'done' for update;
  if i.id is null then return; end if;
  update public.warmth_mini_items set state = 'done', rev = v, ver = ver + 1, changed = clock_timestamp(), editor = coalesce(p_by, editor),
      data = jsonb_strip_nulls(i.data || jsonb_build_object('over', p_over, 'secs', greatest(0, round((p_over - public.warmth_link__num(i.data, 'began', 0, 1e14, p_over)) / 1000)), 'next', null, 'voice', null, 'off', null, 'now', null)) where id = i.id;
  delete from public.warmth_live_seats where item = i.id;
  delete from public.warmth_mini_marks where item = i.id and kind in ('hand', 'here');
  perform public.warmth_link__wake(array(select user_id from public.warmth_link_members where room_id = i.room_id), 'mini');
end $$;

-- p_act：
--   look   看現在有誰（不用進場）    enter 進場（主播、上麥的人、觀眾由伺服器決定）    sync 續約並拿連線訊號（{ got:[收過的編號] }）
--   signal { to, body }    leave    set { title, mode, off, mic }（主播）    shot { id }（主播留一張畫面）
--   call   { p, on } 主播請人上麥、請下麥，或自己下麥    pass { p } 交給誰播（null＝取消）    take 我接手    end 結束
create or replace function public.warmth_link_live(p_id uuid, p_act text default 'look', p_session uuid default null, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me(); d jsonb := coalesce(p_data, '{}'::jsonb); i public.warmth_mini_items; o jsonb; st text; rid uuid; host uuid; lead boolean; v bigint; t bigint; n integer; who uuid; r text; ttl text;
  s public.warmth_live_seats; to_ public.warmth_live_seats; bump boolean := false; seats_ jsonb; pending jsonb := '[]'; ids uuid[];
begin
  select * into i from public.warmth_mini_items where id = p_id and app = 'live' and kind = 'live' and not gone;
  if i.id is null then raise exception 'LINK_GONE: 這場直播已經不在了'; end if;
  host := coalesce(public.warmth_link__uuid(i.data ->> 'host'), i.author);
  rid := public.warmth_link__mini_room(i.room_id, me, p_act not in ('look', 'leave') and (p_act in ('set', 'shot', 'call', 'pass', 'take') or me is not distinct from host
    or exists (select from public.warmth_link_rooms where id = i.room_id and kind = 'direct')));   -- 被禁言的人不能開台、不能上麥，但是可以看
  if me is distinct from host and public.warmth_link__is_blocked(me, host) then raise exception 'LINK_GONE: 這場直播已經不在了'; end if;
  lead := public.warmth_link__lead(rid, me);

  -- 主播斷線一分鐘沒回來，就當作結束
  select * into s from public.warmth_live_seats where item = i.id and role = 'host';
  if i.state = 'on' and p_act <> 'enter' and (s.sid is null or s.until_at < clock_timestamp() - interval '60 seconds') then
    perform public.warmth_link__live_end(i.id, case when s.sid is null then public.warmth_link__tick() else floor(extract(epoch from s.until_at) * 1000)::bigint end, null);
    select * into i from public.warmth_mini_items where id = p_id;
  end if;

  if p_act = 'signal' then
    perform public.warmth_link__hit(me, 'live_sig', 240, interval '1 minute', '連線太頻繁，等一下再試');
    select * into s from public.warmth_live_seats where item = i.id and pid = me and sid = p_session and until_at > clock_timestamp();
    select * into to_ from public.warmth_live_seats where item = i.id and sid = public.warmth_link__uuid(d ->> 'to') and until_at > clock_timestamp();
    if s.sid is null then raise exception 'LINK_SEAT: 連線中斷了，重新進來一次'; end if;
    if to_.sid is null then return jsonb_build_object('gone', true); end if;
    if (s.role = 'watch' and to_.role = 'watch') or s.sid = to_.sid or public.warmth_link__is_blocked(me, to_.pid) then raise exception 'LINK_FORBIDDEN: 這兩個人不需要連線'; end if;
    if coalesce(d -> 'body' ->> 'type', '') not in ('offer', 'answer') or jsonb_typeof(d -> 'body' -> 'sdp') is distinct from 'string' or length(d -> 'body' ->> 'sdp') > 40000 then raise exception 'LINK_BAD: 連線資料的格式不對'; end if;
    if (select count(*) from public.warmth_live_signals where to_sid = to_.sid) >= 60 then raise exception 'LINK_LIMIT: 對方還沒回應，等一下再試'; end if;
    insert into public.warmth_live_signals(to_sid, from_sid, body) values (to_.sid, s.sid, jsonb_build_object('type', d -> 'body' ->> 'type', 'sdp', d -> 'body' ->> 'sdp'));
    perform public.warmth_link__wake(array[to_.pid], 'mini');
    return jsonb_build_object('now', public.warmth_link__tick());
  end if;

  if p_act = 'sync' then
    perform public.warmth_link__hit(me, 'live_sync', 240, interval '1 minute', '連線太頻繁，等一下再試');
    update public.warmth_live_seats set until_at = clock_timestamp() + interval '30 seconds' where item = i.id and pid = me and sid = p_session returning * into s;
    if i.state = 'on' and s.sid is null then
      if exists (select from public.warmth_live_seats where pid = me and until_at > clock_timestamp()) then raise exception 'LINK_MOVED: 你在另一個畫面進了直播間，這邊先停下來'; end if;   -- 不然兩台裝置會一直互相搶
      raise exception 'LINK_SEAT: 連線中斷了，重新進來一次';
    end if;
    delete from public.warmth_live_signals where to_sid = s.sid and d -> 'got' @> to_jsonb(id);   -- 收過的才刪：照編號大小刪會漏掉晚一點才寫進來的
    pending := (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'from', x.from_sid, 'body', x.body) order by x.id), '[]'::jsonb) from (select * from public.warmth_live_signals where to_sid = s.sid order by id limit 30) x);
  elsif p_act <> 'look' then
    perform public.warmth_link__hit(me, 'live', 60, interval '1 minute', '按得太快了，等一下');
    if p_act in ('enter', 'take') and public.warmth_link__minor(me) then raise exception 'LINK_CALL_PROTECTED: 受保護的帳號不能進直播，留言還是看得到'; end if;
    v := public.warmth_link__mini_rev(rid);
    select * into i from public.warmth_mini_items where id = p_id and not gone for update;
    if i.id is null then raise exception 'LINK_GONE: 這場直播已經不在了'; end if;
    o := i.data; st := i.state; ttl := i.title; t := public.warmth_link__tick(); host := coalesce(public.warmth_link__uuid(o ->> 'host'), i.author);
    if st = 'done' and p_act not in ('leave', 'end') then raise exception 'LINK_TOO_LATE: 這場已經結束了'; end if;
    if p_act in ('set', 'shot', 'pass') and me is distinct from host and not (p_act = 'pass' and d ->> 'p' is null and coalesce(o ->> 'next', '') = me::text) then raise exception 'LINK_FORBIDDEN: 只有現在的主播可以改'; end if;
    case p_act
      when 'enter' then
        if p_session is null then raise exception 'LINK_BAD: 沒有連線編號'; end if;
        perform public.warmth_link__hit(me, 'live_in', 40, interval '10 minutes', '進出太多次了，等幾分鐘再試');
        r := case when me is not distinct from host then 'host' when o -> 'voice' ? me::text then 'voice' else 'watch' end;
        if r = 'host' then
          select x.title into ttl from public.warmth_mini_items x join public.warmth_live_seats q on q.item = x.id and q.role = 'host' and q.until_at > clock_timestamp()
            where x.room_id = rid and x.app = 'live' and x.id <> i.id and x.state = 'on' and not x.gone limit 1;
          if ttl is not null then raise exception 'LINK_BUSY: 「%」還在播，等它結束再開', left(ttl, 30); end if;
          ttl := i.title;
          if st <> 'on' then
            st := 'on'; o := o || jsonb_build_object('host', me, 'began', t);
            perform public.warmth_link__push(array(select m.user_id from public.warmth_link_members m where m.room_id = rid and m.user_id <> me and not m.muted and not public.warmth_link__is_blocked(me, m.user_id)),
              'mini', left(coalesce(nullif(i.title, ''), '直播'), 60), public.warmth_link__name(me) || '開台了', '/link/mini/' || rid || '/live/' || i.id, 'live:' || i.id, interval '0');
          end if;
        else
          if st <> 'on' then raise exception 'LINK_WAIT: 還沒開始，開始的時候這裡會亮起來'; end if;
          select count(*) into n from public.warmth_live_seats where item = i.id and role <> 'host' and pid <> me and until_at > clock_timestamp();
          if n >= 6 then raise exception 'LINK_FULL: 最多六個人同時看，現在滿了。留言還是看得到'; end if;
          o := o || jsonb_build_object('seen', (select to_jsonb(array(select distinct x from jsonb_array_elements_text(coalesce(o -> 'seen', '[]'::jsonb) || to_jsonb(me::text)) x limit 40))));
        end if;
        delete from public.warmth_live_seats where pid = me or (item = i.id and until_at < clock_timestamp() - interval '5 minutes');   -- 一個人一次只在一個地方
        insert into public.warmth_live_seats(item, pid, sid, role, until_at) values (i.id, me, p_session, r, clock_timestamp() + interval '30 seconds');
        bump := true;
      when 'leave' then
        delete from public.warmth_live_seats where item = i.id and pid = me and (p_session is null or sid = p_session) and role <> 'host'; bump := found;
        if bump and o -> 'voice' ? me::text then o := o || jsonb_build_object('voice', (o -> 'voice') - me::text); end if;
        if d ->> 'end' = 'true' and me is not distinct from host then perform public.warmth_link__live_end(i.id, t, me); bump := false; end if;
      when 'end' then
        if me is distinct from host and not lead then raise exception 'LINK_FORBIDDEN: 只有主播或管理者可以結束'; end if;
        if st <> 'done' then perform public.warmth_link__live_end(i.id, t, me); end if;
      when 'set' then
        if d ? 'title' then ttl := public.warmth_link__line(d ->> 'title', 60); perform public.warmth_link__safe(ttl); end if;
        o := o || jsonb_strip_nulls(jsonb_build_object('mode', case when d ->> 'mode' in ('cam', 'screen', 'voice') then d ->> 'mode' end))
          || case when d ? 'off' then jsonb_build_object('off', case when d ->> 'off' = 'true' then true end) else '{}'::jsonb end
          || case when d ? 'mic' then jsonb_build_object('mic', case when d ->> 'mic' = 'false' then false end) else '{}'::jsonb end;
        bump := true;
      when 'shot' then
        if not exists (select from public.warmth_mini_blobs where id = public.warmth_link__uuid(d ->> 'id') and room_id = rid and author = me and mime like 'image/%') then raise exception 'LINK_GONE: 找不到這張畫面'; end if;
        if jsonb_array_length(coalesce(o -> 'shots', '[]'::jsonb)) >= 6 then raise exception 'LINK_LIMIT: 一場最多留六張'; end if;
        o := o || jsonb_build_object('shots', coalesce(o -> 'shots', '[]'::jsonb) || jsonb_build_object('id', d ->> 'id', 's', greatest(0, round((t - public.warmth_link__num(o, 'began', 0, 1e14, t)) / 1000)))); bump := true;
      when 'call' then
        who := public.warmth_link__uuid(d ->> 'p');
        if who is null or not (me is not distinct from host or (me = who and coalesce(d ->> 'on', '') = 'false')) then raise exception 'LINK_FORBIDDEN: 只有主播可以請人上麥'; end if;
        if d ->> 'on' = 'false' then o := o || jsonb_build_object('voice', coalesce(o -> 'voice', '[]'::jsonb) - who::text);
        elsif not coalesce(o -> 'voice', '[]'::jsonb) ? who::text then
          if jsonb_array_length(coalesce(o -> 'voice', '[]'::jsonb)) >= 2 then raise exception 'LINK_LIMIT: 最多兩個人一起上麥，先請一位下麥'; end if;
          if who is not distinct from host or not exists (select from public.warmth_live_seats where item = i.id and pid = who and until_at > clock_timestamp()) then raise exception 'LINK_GONE: 他已經離開直播間了'; end if;
          o := o || jsonb_build_object('voice', coalesce(o -> 'voice', '[]'::jsonb) || to_jsonb(who::text));
        end if;
        delete from public.warmth_mini_marks where item = i.id and kind = 'hand' and pid = who; bump := true;
      when 'pass' then
        who := public.warmth_link__uuid(d ->> 'p');
        if who is not null and (who = me or public.warmth_link__minor(who) or not exists (select from public.warmth_live_seats where item = i.id and pid = who and until_at > clock_timestamp())) then raise exception 'LINK_GONE: 他已經離開直播間了'; end if;
        o := o || jsonb_build_object('next', who); bump := true;
      when 'take' then
        if o ->> 'next' is distinct from me::text then raise exception 'LINK_GONE: 交接已經取消了'; end if;
        o := o || jsonb_build_object('host', me, 'next', null, 'mode', null, 'off', null, 'mic', null, 'voice', coalesce(o -> 'voice', '[]'::jsonb) - me::text,
          'hosts', coalesce(o -> 'hosts', jsonb_build_array(jsonb_build_object('p', host))) || jsonb_build_object('p', me, 's', greatest(0, round((t - public.warmth_link__num(o, 'began', 0, 1e14, t)) / 1000))));
        update public.warmth_live_seats set role = 'watch' where item = i.id and pid = host;
        update public.warmth_live_seats set role = 'host', until_at = clock_timestamp() + interval '30 seconds' where item = i.id and pid = me;
        bump := true;
      else raise exception 'LINK_BAD: 沒有這個操作';
    end case;
    if bump then
      select count(*) filter (where role <> 'host') into n from public.warmth_live_seats where item = i.id and until_at > clock_timestamp();
      o := jsonb_strip_nulls(o || jsonb_build_object('now', n, 'peak', greatest(n, public.warmth_link__num(o, 'peak', 0, 1000, 0))));
      update public.warmth_mini_items set data = o, state = st, title = ttl, rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me where id = i.id;
      perform public.warmth_link__mini_wake(rid, me);
    end if;
    select * into i from public.warmth_mini_items where id = p_id;
  end if;

  select * into s from public.warmth_live_seats where item = i.id and pid = me and sid = p_session;
  seats_ := (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', q.pid, 'role', q.role, 'sid', case when s.sid is not null then q.sid end, 'late', case when q.until_at < clock_timestamp() then true end)) order by q.since), '[]'::jsonb)
    from public.warmth_live_seats q where q.item = i.id and (q.until_at > clock_timestamp() or (q.role = 'host' and q.until_at > clock_timestamp() - interval '60 seconds')) and (q.pid = me or not public.warmth_link__is_blocked(me, q.pid)));
  return jsonb_strip_nulls(jsonb_build_object('now', public.warmth_link__tick(), 'role', s.role, 'lease', case when s.sid is not null then 30 end)) || jsonb_build_object('seats', seats_, 'pending', pending, 'item', public.warmth_link__mini_json(i, me));
end $$;

/* ---------- 這個聊天室現在正在做什麼：聊天室頂列下面那一條 ---------- */
create or replace function public.warmth_link_onair(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me);
begin
  return jsonb_build_object('now', public.warmth_link__tick(), 'on', (select coalesce(jsonb_agg(jsonb_build_object('app', q.app, 'id', q.id, 'title', q.title, 'with', to_jsonb(q.who), 'host', q.host) order by q.o, q.at desc), '[]'::jsonb) from (
    select 1 as o, i.app, i.id, i.title, coalesce(public.warmth_link__uuid(i.data ->> 'host'), i.author) as host, i.changed as at,
        array(select s.pid from public.warmth_live_seats s where s.item = i.id and s.until_at > clock_timestamp() and not public.warmth_link__is_blocked(me, s.pid) order by s.since) as who
      from public.warmth_mini_items i where i.room_id = rid and i.app = 'live' and i.kind = 'live' and i.state = 'on' and not i.gone and not public.warmth_link__is_blocked(me, coalesce(public.warmth_link__uuid(i.data ->> 'host'), i.author))
        and exists (select from public.warmth_live_seats s where s.item = i.id and s.role = 'host' and s.until_at > clock_timestamp() - interval '60 seconds')
    union all
    select 2, i.app, i.id, i.title, null, i.changed, array(select x from unnest(public.warmth_link__play_here(i.id)) x where not public.warmth_link__is_blocked(me, x))
      from public.warmth_mini_items i where i.room_id = rid and i.app = 'cinema' and i.kind = 'show' and i.state = 'on' and not i.gone and not public.warmth_link__is_blocked(me, i.author)
    union all
    select 3, i.app, i.id, (select case when public.warmth_link__is_blocked(me, t.author) then '' else t.title end from public.warmth_mini_items t where t.id = public.warmth_link__uuid(i.data ->> 'track')), null, i.changed,
        array(select x from unnest(public.warmth_link__play_here(i.id)) x where not public.warmth_link__is_blocked(me, x))
      from public.warmth_mini_items i where i.room_id = rid and i.app = 'music' and i.kind = 'deck' and not i.gone and i.data ->> 'track' is not null) q where cardinality(q.who) > 0));
end $$;

/* ---------- 中繼（TURN）：直播間也用同一支 voice-route，不用改 Edge Function ---------- */
-- voice-route 只認得 direct／air／table。直播間用 table 加自己的項目編號與連線編號來要；不是直播間的照舊交給原本那一支（20270125）
do $$ begin
  if to_regprocedure('public.warmth_link_voice_route(text,uuid,uuid)') is not null
    and strpos((select prosrc from pg_proc where oid = to_regprocedure('public.warmth_link_voice_route(text,uuid,uuid)')), 'warmth_live_seats') = 0 then
    drop function if exists public.warmth_link__voice_route_was(text, uuid, uuid);
    alter function public.warmth_link_voice_route(text, uuid, uuid) rename to warmth_link__voice_route_was;
  end if;
end $$;
create or replace function public.warmth_link_voice_route(p_kind text, p_room uuid, p_session uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  if p_kind = 'table' and exists (select from public.warmth_live_seats s join public.warmth_mini_items i on i.id = s.item and i.state = 'on' and not i.gone
      join public.warmth_link_members m on m.room_id = i.room_id and m.user_id = me where s.item = p_room and s.pid = me and s.sid = p_session and s.until_at > clock_timestamp()) then
    if public.warmth_link__minor(me) then raise exception 'LINK_CALL_PROTECTED: 帳號保護已限制即時通話'; end if;
    perform public.warmth_link__hit(me, 'voice_route', 12, interval '10 minutes', '請稍後再連線');
    perform public.warmth_link__hit(me, 'voice_route_day', 120, interval '1 day', '今日中繼連線已達上限');
    return jsonb_build_object('v', 1, 'ticket', gen_random_uuid(), 'issued', floor(extract(epoch from clock_timestamp()))::bigint);
  end if;
  if to_regprocedure('public.warmth_link__voice_route_was(text,uuid,uuid)') is null then raise exception 'LINK_ROUTE_DENIED: 通話已結束或授權已失效'; end if;
  return public.warmth_link__voice_route_was(p_kind, p_room, p_session);
end $$;

/* ---------- 清理：沒有人叫也會收 ---------- */
create or replace function public.warmth_link__live_sweep() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select i.id, (select max(s.until_at) from public.warmth_live_seats s where s.item = i.id and s.role = 'host') as last from public.warmth_mini_items i
    where i.app = 'live' and i.kind = 'live' and i.state = 'on' and not i.gone and not exists (select from public.warmth_live_seats s where s.item = i.id and s.role = 'host' and s.until_at > clock_timestamp() - interval '60 seconds') limit 200 loop
    perform public.warmth_link__live_end(r.id, floor(extract(epoch from coalesce(r.last, clock_timestamp())) * 1000)::bigint, null); n := n + 1;
  end loop;
  delete from public.warmth_live_seats where until_at < clock_timestamp() - interval '10 minutes';
  delete from public.warmth_live_signals where at < clock_timestamp() - interval '10 minutes';
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-live-sweep', '*/10 * * * *', 'select public.warmth_link__live_sweep()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_live_seats', 'warmth_live_signals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__tick', 'warmth_link__num', 'warmth_link__uuid', 'warmth_link__play_pos', 'warmth_link__play_here', 'warmth_link_deck', 'warmth_link__turn', 'warmth_link_play',
    'warmth_link__card_ticket', 'warmth_link__live_end', 'warmth_link_live', 'warmth_link_onair', 'warmth_link__voice_route_was', 'warmth_link_voice_route', 'warmth_link__live_sweep']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

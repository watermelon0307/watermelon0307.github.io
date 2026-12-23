-- 一位好友的所有事：關係卡、認識時間軸、共同暱稱、紀念日提醒、狀態與在線狀態給誰看、誰可以加我、
-- 共用的檢舉、專屬鈴聲的檔案、群聊清單、好友資料匯出。
-- 需要 20270104、20270109、20270403、20270404、20270405。可以重複執行。
--
-- 一定要成立的事：
-- · 關係卡與時間軸只有兩個人現在是好友才看得到，而且只放兩個人本來就都看得到的東西：小程式只數件數，
--   封起來的內容（時間膠囊、交換日記）不帶標題；我替對方取的備註、標籤、分組永遠不會出現在對方看得到的地方。
-- · 共同興趣只用雙方自己公開的名片與坑單。沒有公開就是沒有，不從聊天內容猜。
-- · 檢舉的對象由伺服器自己查（訊息是誰傳的、內容是誰的），不相信瀏覽器說的；附上的訊息由伺服器自己抄，只收檢舉人看得到的。
-- · 好友資料匯出只有「我本來就看得到」的欄位，不含手機號碼、Email、登入帳號的編號。
-- 小程式（0307）與更後面的表，這支先跑、看不到：一律先用 to_regclass／to_regprocedure 問，再用動態 SQL。
begin;
set local lock_timeout = '5s';

-- 頻道的上層群組。0307 也有同一行，誰先跑都可以
alter table public.warmth_link_rooms add column if not exists parent uuid references public.warmth_link_rooms(id) on delete cascade;
alter table public.warmth_link_rooms add column if not exists face text generated always as (left(md5(coalesce(avatar, '')), 10)) stored;   -- 群頭像的短碼，跟 profiles.face 一樣

/* ---------- 共同暱稱是哪一天定下來的 ---------- */
alter table public.warmth_link_pairs add column if not exists nick_at timestamptz;
create or replace function public.warmth_link__pair_nick_at() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.nick is distinct from old.nick then new.nick_at := case when new.nick <> '' then now() end; end if;
  return new;
end $$;
drop trigger if exists warmth_link_pair_nick_at on public.warmth_link_pairs;
create trigger warmth_link_pair_nick_at before update on public.warmth_link_pairs for each row execute function public.warmth_link__pair_nick_at();

/* ---------- 分組最多四層：連同裡面的分組一起算 ---------- */
-- folder_save 只從要放進去的那一層往上數。把一個底下還有分組的資料夾搬進別的資料夾，要再加上它自己底下有幾層
create or replace function public.warmth_link__folder_deep() returns trigger
language plpgsql security definer set search_path = '' as $$
declare above integer; below integer;
begin
  if new.parent is null or new.parent is not distinct from old.parent then return new; end if;
  with recursive up as (
    select id, parent, 1 as n from public.warmth_link_folders where id = new.parent
    union all select f.id, f.parent, up.n + 1 from public.warmth_link_folders f join up on f.id = up.parent where up.n < 9
  ) select max(n) into above from up;
  with recursive down as (
    select id, 1 as n from public.warmth_link_folders where id = new.id
    union all select f.id, down.n + 1 from public.warmth_link_folders f join down on f.parent = down.id where down.n < 9
  ) select max(n) into below from down;
  if coalesce(above, 0) + coalesce(below, 1) > 4 then raise exception 'LINK_LIMIT: 分組最多四層'; end if;
  return new;
end $$;
drop trigger if exists warmth_link_folder_deep on public.warmth_link_folders;
create trigger warmth_link_folder_deep before update of parent on public.warmth_link_folders for each row execute function public.warmth_link__folder_deep();

/* ---------- 狀態與在線狀態：給誰看 ---------- */
-- 放在 profiles.privacy 裡，和 0303 的開關同一格（privacy() 是合併，不會蓋掉）：
--   adds        誰可以申請加我：all（預設）、mutual（有共同好友或同一個群的人）
--   presence_to 誰看得到我在線上：friends（預設）、all（看得到我名片的人）。完全不給看＝presence 'hidden'（預設）
--   mood_to     狀態給誰看：{"k":"all"}、{"k":"only"|"not","tags":[標籤],"ids":[好友]}。完全不給看＝privacy.mood false
create or replace function public.warmth_link__mood_to(p uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select case coalesce(x.privacy #>> '{mood_to,k}', 'all') when 'only' then y.hit when 'not' then not y.hit else true end
    from public.warmth_link_profiles x cross join lateral (select coalesce(x.privacy #> '{mood_to,ids}' ? viewer::text, false)
      or exists (select from public.warmth_link_tag_members t where t.pid = p and t.friend = viewer and x.privacy #> '{mood_to,tags}' ? t.tag::text) as hit) y
    where x.id = p), false)
$$;

-- 刪掉標籤：狀態選了「不給這些人看」的，改記當時標籤裡的人，不然刪掉的那一刻他們就看得到
create or replace function public.warmth_link__mood_tag_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.warmth_link_profiles x set privacy = jsonb_set(x.privacy, '{mood_to}', x.privacy -> 'mood_to' || jsonb_build_object('tags', coalesce(x.privacy #> '{mood_to,tags}', '[]'::jsonb) - old.id::text,
      'ids', (select coalesce(jsonb_agg(i), '[]'::jsonb) from (select jsonb_array_elements_text(coalesce(x.privacy #> '{mood_to,ids}', '[]'::jsonb)) i union select friend::text from public.warmth_link_tag_members where tag = old.id) z)))
   where x.id = old.pid and x.privacy #>> '{mood_to,k}' = 'not' and x.privacy #> '{mood_to,tags}' ? old.id::text;
  return old;
end $$;
drop trigger if exists warmth_link_mood_tag_gone on public.warmth_link_tags;
create trigger warmth_link_mood_tag_gone before delete on public.warmth_link_tags for each row execute function public.warmth_link__mood_tag_gone();

-- 換掉 0303 的同名函式：多問一句「這個人在不在我選的範圍裡」。通訊錄、名片、好友頁都從這裡拿狀態。
-- 寫成 plpgsql：裡面還叫了三支函式，寫成 sql 的話每一位好友都要重新規劃一次，五百位好友的通訊錄要多等半秒
create or replace function public.warmth_link__mood(me uuid, p uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m jsonb;
begin
  select x.mood into m from public.warmth_link_profiles x where x.id = p and x.mood is not null;
  if m is null or (m ->> 'until')::timestamptz <= now() then return null; end if;
  return case when p = me or (public.warmth_link__lets(p, me) and public.warmth_link__can(p, 'mood') and public.warmth_link__mood_to(p, me)) then m end;
end $$;

-- p 現在在不在線上，p_me 有沒有權看：online、busy，看不到就是 null
create or replace function public.warmth_link__online(p_me uuid, p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select presence from public.warmth_link_profiles where id = p and presence <> 'hidden' and active_at > now() - interval '65 seconds'
    and not public.warmth_link__minor(p) and not public.warmth_link__is_blocked(p_me, p)
    and (p = p_me or public.warmth_link__lets(p, p_me) or (privacy ->> 'presence_to' = 'all' and public.warmth_link__met(p_me, p)))
$$;

-- 聊天室上面的「在線」：換掉 0109 的同名函式，最後那段改問上面這一支（同一套規則，不讓看資料的好友這裡也看不到）
create or replace function public.warmth_link_status(p_room uuid default null, p_action text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); who text; busy boolean; state text;
begin
  update public.warmth_link_profiles set active_at = now() where id = me and presence <> 'hidden' and (active_at is null or active_at < now() - interval '20 seconds');
  if p_room is null then return '{}'::jsonb; end if;
  perform public.warmth_link__member(p_room, me);
  if p_action in ('typing', 'recording', 'stop') then
    update public.warmth_link_members set typing_at = case when p_action <> 'stop' then now() end, recording = p_action = 'recording'
     where room_id = p_room and user_id = me and (typing_at is null or typing_at < now() - interval '2 seconds' or p_action = 'stop')
       and exists (select from public.warmth_link_profiles where id = me and presence <> 'hidden') and not public.warmth_link__minor(me);
  end if;
  select p.nickname, m.recording into who, busy from public.warmth_link_members m join public.warmth_link_profiles p on p.id = m.user_id
   where m.room_id = p_room and p.id <> me and m.typing_at > now() - interval '6 seconds' and p.presence <> 'hidden' and not public.warmth_link__is_blocked(me, p.id) and not public.warmth_link__minor(p.id)
     and (exists (select from public.warmth_link_rooms where id = p_room and kind = 'group') or exists (select from public.warmth_link_friends where user_id = me and friend_id = p.id and messages_on))
   order by m.typing_at desc limit 1;
  select public.warmth_link__online(me, m.user_id) into state from public.warmth_link_members m
   where m.room_id = p_room and m.user_id <> me and public.warmth_link__is_friend(me, m.user_id) and public.warmth_link__online(me, m.user_id) is not null limit 1;
  return jsonb_build_object('who', who, 'recording', busy, 'presence', state);
end $$;

-- 名片上的小狀態：還不是好友的人也可以問，答案照對方的設定
create or replace function public.warmth_link_peek(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  if p_user is null or not public.warmth_link__met(me, p_user) then return '{}'::jsonb; end if;
  return jsonb_strip_nulls(jsonb_build_object('online', public.warmth_link__online(me, p_user), 'mood', public.warmth_link__mood(me, p_user)));
end $$;

create or replace function public.warmth_link_privacy_more(p_options jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o jsonb := p_options; clean jsonb := '{}'; k text; v_tags jsonb; v_ids jsonb; r public.warmth_link_profiles;
begin
  if o is not null then
    if jsonb_typeof(o) <> 'object' then raise exception 'LINK_BAD: 設定的格式不對'; end if;
    perform public.warmth_link__hit(me, 'privacy_more', 60, interval '10 minutes', '改得太快了，等一下再試');
    if o ? 'adds' then
      if coalesce(o ->> 'adds', '') not in ('all', 'mutual') then raise exception 'LINK_BAD: 沒有這個選項'; end if;
      clean := clean || jsonb_build_object('adds', o ->> 'adds');
    end if;
    if o ? 'presence_to' then
      if coalesce(o ->> 'presence_to', '') not in ('friends', 'all') then raise exception 'LINK_BAD: 沒有這個選項'; end if;
      clean := clean || jsonb_build_object('presence_to', o ->> 'presence_to');
    end if;
    if o ? 'mood_to' then
      k := coalesce(o #>> '{mood_to,k}', '');
      if k not in ('all', 'only', 'not') then raise exception 'LINK_BAD: 沒有這個選項'; end if;
      -- 只留真的是我的標籤、我的好友；別的編號直接丟掉
      select coalesce(jsonb_agg(t.id), '[]'::jsonb) into v_tags from public.warmth_link_tags t where t.pid = me and coalesce(o #> '{mood_to,tags}' ? t.id::text, false);
      select coalesce(jsonb_agg(x.friend_id), '[]'::jsonb) into v_ids from (select f.friend_id from public.warmth_link_friends f
        where f.user_id = me and coalesce(o #> '{mood_to,ids}' ? f.friend_id::text, false) order by f.created_at limit 500) x;   -- 跟好友的上限一樣：刪掉標籤換成的名單可能很長，少一個就是多給一個人看
      -- 原本就除外的人，不是好友了也留著：以後加回來一樣看不到
      if k = 'not' then
        select v_ids || coalesce(jsonb_agg(y), '[]'::jsonb) into v_ids from (select z.y from public.warmth_link_profiles p cross join lateral jsonb_array_elements_text(case when p.privacy #>> '{mood_to,k}' = 'not' then coalesce(p.privacy #> '{mood_to,ids}', '[]'::jsonb) else '[]'::jsonb end) z(y)
          where p.id = me and coalesce(o #> '{mood_to,ids}' ? z.y, false) and not v_ids ? z.y limit 500) q;
      end if;
      if k <> 'all' and jsonb_array_length(v_tags) + jsonb_array_length(v_ids) = 0 then raise exception 'LINK_BAD: 至少選擇一位好友'; end if;
      clean := clean || jsonb_build_object('mood_to', case when k = 'all' then jsonb_build_object('k', 'all') else jsonb_build_object('k', k, 'tags', v_tags, 'ids', v_ids) end);
    end if;
    update public.warmth_link_profiles set privacy = privacy || clean where id = me;
    if clean ?| array['mood_to', 'presence_to'] then
      perform public.warmth_link__wake(array(select friend_id from public.warmth_link_friends where user_id = me), 'mood');
    end if;
  end if;
  select * into r from public.warmth_link_profiles where id = me;
  return jsonb_build_object('adds', coalesce(r.privacy ->> 'adds', 'all'), 'presence_to', coalesce(r.privacy ->> 'presence_to', 'friends'),
    'mood_to', coalesce(r.privacy -> 'mood_to', '{"k":"all"}'::jsonb));
end $$;

-- 「只有共同好友或同群的人可以加我」。自己給出去的邀請連結、好友碼、QR、面對面不受影響：那是本人已經同意過的
create or replace function public.warmth_link__adds_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'add' or new.status <> 'pending' or (tg_op = 'UPDATE' and old.kind = 'add') then return new; end if;
  if coalesce(new.source ->> 'by', '') in ('invite', 'code', 'qr', 'meet') then return new; end if;
  if (select privacy ->> 'adds' from public.warmth_link_profiles where id = new.to_id) is distinct from 'mutual' then return new; end if;
  if exists (select from public.warmth_link_friends x join public.warmth_link_friends y on y.friend_id = x.friend_id and y.user_id = new.to_id where x.user_id = new.from_id)
    or exists (select from public.warmth_link_members x join public.warmth_link_members y using (room_id) where x.user_id = new.from_id and y.user_id = new.to_id) then return new; end if;
  raise exception 'LINK_FORBIDDEN: 對方僅接受有共同好友或同群的人';
end $$;
drop trigger if exists warmth_link_adds_guard on public.warmth_link_requests;
create trigger warmth_link_adds_guard before insert or update of kind on public.warmth_link_requests for each row execute function public.warmth_link__adds_guard();

/* ---------- 一起做過的事 ---------- */
-- 小程式裡寫的日子（YYYY-MM-DD）；不是日子就是空的，不讓一筆壞資料弄壞整張卡
create or replace function public.warmth_link__on_day(p text) returns date
language plpgsql immutable set search_path = '' as $$
begin
  return case when p ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then p::date end;
exception when others then return null;
end $$;

-- 一間聊天室裡真的一起做過的事，一列一件。k：play 玩 · draw 畫 · study 學習 · music 聽 · watch 看 · read 讀 · call 通話 · tacit 默契問答 ·
-- diary 日記 · photo 照片 · write 創作 · todo 待辦 · pet 寵物 · meet 赴約 · wish 願望 · memory 記憶 · travel 旅行 · capsule 時間膠囊 · step 足跡。
-- title 只給雙方本來就看得到的名字
create or replace function public.warmth_link__did(p_room uuid) returns table (k text, at timestamptz, title text, app text, item uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  -- 聊天室的雙人活動：要真的開始過（兩個人都按了準備）才算
  return query select case a.kind when 'grid' then 'play' when 'video' then 'watch' when 'voicecall' then 'call' when 'videocall' then 'call' else a.kind end,
      m.created_at, case when a.kind in ('music', 'video', 'voicecall', 'videocall') then '' else m.body end, ''::text, null::uuid
    from public.warmth_friend_activities a join public.warmth_link_messages m on m.id = a.invite
   where a.room_id = p_room and m.recalled_at is null and (a.started_at is not null or a.seconds > 0);
  if to_regclass('warmth_play_private.games') is not null then
    return query execute $q$ select 'play'::text, g.created_at, case g.mode when 'farm' then '晴田小舖' when 'bake' then '月台烘焙屋' when 'canal' then '引水花園' when 'kitchen' then '潮汐食堂' else '' end, ''::text, null::uuid
      from warmth_play_private.games g where g.room = $1 and g.moves > 0 $q$ using p_room;
  end if;
  if to_regclass('public.warmth_mini_items') is not null then
    return query execute $q$
      select x.k, x.at, case when x.k in ('diary', 'photo', 'todo') then '' else x.title end, x.app, x.id from (
        select i.id, i.app, i.title,
          -- 寫了是哪一天的就用那一天，不然用真的發生的時間
          coalesce((public.warmth_link__on_day(case i.app when 'memory' then i.data ->> 'day' when 'trail' then i.data ->> 'day' when 'travel' then coalesce(i.data ->> 'end', i.data ->> 'done') else i.data ->> 'done' end) + time '12:00') at time zone 'Asia/Taipei',
            case when i.app in ('diary', 'album', 'draw', 'cowrite', 'pet', 'trail') then i.made when i.app = 'calendar' then i.due when i.app = 'capsule' then i.opens else i.changed end) as at,
          case i.app || '.' || i.kind when 'arcade.round' then 'play' when 'host.game' then 'play' when 'swap.round' then 'play' when 'draw.canvas' then 'draw' when 'tacit.round' then 'tacit' when 'cinema.show' then 'watch' when 'watch.film' then 'watch'
            when 'books.book' then 'read' when 'diary.entry' then 'diary' when 'album.photo' then 'photo' when 'cowrite.work' then 'write' when 'todo.task' then 'todo' when 'pet.pet' then 'pet' when 'calendar.event' then 'meet'
            when 'wish.wish' then 'wish' when 'memory.memory' then 'memory' when 'travel.trip' then 'travel' when 'capsule.capsule' then 'capsule' when 'trail.step' then 'step' end as k
        from public.warmth_mini_items i where i.room_id = $1 and not i.gone and case i.app || '.' || i.kind
          when 'diary.entry' then true when 'album.photo' then true when 'draw.canvas' then true when 'cowrite.work' then true when 'pet.pet' then true when 'trail.step' then true
          when 'arcade.round' then i.state = 'done' or (select count(distinct s.author) from public.warmth_mini_items s where s.parent = i.id and not s.gone) > 1
          when 'tacit.round' then i.state = 'done' or (select count(distinct s.author) from public.warmth_mini_items s where s.parent = i.id and not s.gone) > 1
          when 'watch.film' then i.state = 'done' or (select count(*) from public.warmth_mini_marks s where s.item = i.id and s.kind = 'seen') > 1
          -- 共同記憶：要簽的人都簽了，20270420 會把它標成 kept；在那之前用「對方同意了」判斷
          when 'memory.memory' then i.state = 'kept' or (to_regprocedure('public.warmth_link__memory_need(public.warmth_mini_items)') is null and not exists (select from public.warmth_link_members w where w.room_id = $1 and w.user_id <> i.author
            and not exists (select from public.warmth_mini_marks s where s.item = i.id and s.kind = 'agree' and s.pid = w.user_id)))
          when 'travel.trip' then i.state = 'done' or public.warmth_link__on_day(i.data ->> 'end') < (now() at time zone 'Asia/Taipei')::date
          when 'calendar.event' then i.due < now() and i.state <> 'canceled' and i.data ->> 'repeat' is null
            and (select count(*) from public.warmth_mini_marks s where s.item = i.id and s.kind = 'join' and s.value ->> 's' = 'yes') > 1
          when 'capsule.capsule' then i.opens <= now()
          when 'host.game' then i.state = 'done' when 'swap.round' then i.state = 'done' when 'cinema.show' then i.state = 'done' when 'books.book' then i.state = 'done'
          when 'todo.task' then i.state = 'done' when 'wish.wish' then i.state = 'done'
          else false end) x $q$ using p_room;
  end if;
end $$;

/* ---------- 共同興趣 ---------- */
-- 同一個名字：大小寫、全形半形、空白不同都算
create or replace function public.warmth_link__like_key(p text) returns text
language sql immutable set search_path = '' as $$ select lower(regexp_replace(normalize(coalesce(p, ''), nfkc), '[[:space:]]+', '', 'g')) $$;

-- 這個人讓 p_viewer 看得到的興趣與作品：名片（20270411）的興趣欄位、坑單（20270409）的作品。給不給看由那兩邊的規則決定；
-- 還沒裝、或那邊改了樣子，就當作沒有公開，不猜。坑單的作品另外用作品編號比對，兩個人寫法不同也認得出是同一部
drop function if exists public.warmth_link__likes(uuid, uuid);
create or replace function public.warmth_link__likes(p_viewer uuid, p_user uuid) returns table (key text, name text, n bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regclass('public.warmth_link_cards') is not null then
    begin
      return query execute $q$
        select public.warmth_link__like_key(e ->> 't'), btrim(e ->> 't'), row_number() over (order by array_position(array['works', 'oshi', 'anime', 'game', 'games', 'book', 'music', 'song', 'bars', 'makes', 'tags'], f ->> 'k'))
          from public.warmth_link_cards c
            cross join lateral jsonb_array_elements(public.warmth_link__pc_show(c, c.data, $1, least(1, public.warmth_link__pc_level(c, $1)))) f
            cross join lateral jsonb_array_elements(case when jsonb_typeof(f -> 'v') = 'array' then f -> 'v' else '[]'::jsonb end) e
         where c.owner = $2 and not c.alias and public.warmth_link__pc_may(c, $1) is not null and btrim(coalesce(e ->> 't', '')) <> ''
           and f ->> 'k' in ('works', 'oshi', 'anime', 'game', 'games', 'book', 'music', 'song', 'bars', 'makes', 'tags')
           and not (f ->> 'k' = 'tags' and e ->> 't' in ('慢熱', '夜貓子', '社恐', '話癆', '路癡', '隨性'))   -- 個性不是興趣
         limit 600 $q$ using p_viewer, p_user;
    exception when others then null;   -- 別的功能壞掉，不能害好友頁打不開
    end;
  end if;
  if to_regclass('public.warmth_link_den_items') is not null then
    begin
      return query execute $q$
        select k.key, btrim(z.title), 1000 + z.n   -- 先挑最近的兩千部，再整理書名：整理一萬個書名要零點幾秒
          from (select i.v ->> 'title' as title, i.key, row_number() over (order by i.at desc) as n
              from public.warmth_link_den_lists l cross join lateral public.warmth_link__den_open_items(l.id) i
             where l.owner = $2 and l.gone is null and public.warmth_link__den_see($1, l) is not null
               and btrim(coalesce(i.v ->> 'title', '')) <> '' and coalesce(i.v ->> 'state', '') not in ('drop', 'out')
             order by i.at desc limit 2000) z
            cross join lateral (values (public.warmth_link__like_key(z.title)), (split_part(z.key, '@', 1))) k(key)
         where k.key <> '' $q$ using p_viewer, p_user;
    exception when others then null;
    end;
  end if;
end $$;
-- 兩個人都公開喜歡的，顯示用我這邊的寫法，最多 12 個
create or replace function public.warmth_link__both_like(p_me uuid, p_friend uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with hit as (select m.name, min(m.n) as n from public.warmth_link__likes(p_friend, p_me) m where m.key in (select t.key from public.warmth_link__likes(p_me, p_friend) t) group by m.name),
    one as (select distinct on (public.warmth_link__like_key(h.name)) h.name, h.n from hit h order by public.warmth_link__like_key(h.name), h.n)
  select coalesce(jsonb_agg(left(z.name, 40) order by z.n), '[]'::jsonb) from (select * from one order by n limit 12) z
$$;

/* ---------- 好友頁：關係卡與認識時間軸 ---------- */
create or replace function public.warmth_link_bond(p_friend uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); f public.warmth_link_friends; x public.warmth_link_pairs; v_room uuid; mem public.warmth_link_members; did jsonb := '{}'; line jsonb := '[]';
begin
  select * into f from public.warmth_link_friends where user_id = me and friend_id = p_friend;
  if f.user_id is null then raise exception 'LINK_NOT_FRIEND: 目前不是好友'; end if;
  select * into x from public.warmth_link_pairs where a = least(me, p_friend) and b = greatest(me, p_friend);
  select id into v_room from public.warmth_link_rooms where kind = 'direct' and a_id = least(me, p_friend) and b_id = greatest(me, p_friend);
  select * into mem from public.warmth_link_members where room_id = v_room and user_id = me;
  if mem.room_id is not null then
    with d as materialized (select * from public.warmth_link__did(v_room)),
      first_of as (select distinct on (d.k) d.k, d.at, d.title, d.app, d.item from d where d.k in ('play', 'draw', 'music', 'watch', 'diary', 'study', 'tacit', 'read', 'write', 'photo', 'pet', 'meet') order by d.k, d.at),
      kept as (select * from (select d.* from d where d.k in ('wish', 'memory', 'travel', 'capsule', 'step') order by d.at desc limit 200) y)
    select coalesce((select jsonb_object_agg(n.k, n.c) from (select d.k, count(*) c from d group by d.k) n), '{}'::jsonb),
      coalesce((select jsonb_agg(z.j order by z.at) from (
        select o.at, jsonb_strip_nulls(jsonb_build_object('k', 'first', 'w', o.k, 'at', o.at, 't', nullif(o.title, ''), 'app', nullif(o.app, ''), 'item', o.item)) j from first_of o
        union all select o.at, jsonb_strip_nulls(jsonb_build_object('k', o.k, 'at', o.at, 't', nullif(o.title, ''), 'app', nullif(o.app, ''), 'item', o.item)) from kept o) z), '[]'::jsonb) into did, line;
  end if;
  return jsonb_build_object('since', f.created_at, 'source', f.source, 'room', mem.room_id, 'muted', coalesce(mem.muted, false), 'pinned', coalesce(mem.pinned, false),
    'nick', jsonb_build_object('nick', coalesce(x.nick, ''), 'at', x.nick_at, 'want', coalesce(x.want, ''), 'mine', coalesce(x.want_by = me, false)),
    'did', did, 'line', line, 'days', public.warmth_link_days(p_friend) -> 'days', 'likes', public.warmth_link__both_like(me, p_friend),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.last_at desc), '[]'::jsonb) from (
      select r.id, r.name, r.last_at from public.warmth_link_members m1 join public.warmth_link_members m2 on m2.room_id = m1.room_id and m2.user_id = p_friend
        join public.warmth_link_rooms r on r.id = m1.room_id where m1.user_id = me and r.kind = 'group' and r.parent is null order by r.last_at desc limit 50) g),
    -- 共同好友：對方願意公開才有，名單裡只有自己也願意公開的人（0303 的同一套規則）
    'mutual', public.warmth_link__mutual(me, p_friend),
    'friends', (select coalesce(jsonb_agg(z.id), '[]'::jsonb) from (select who.id from public.warmth_link__mutuals(me, p_friend) who(id) limit 30) z),
    'card', public.warmth_link__can(p_friend, 'card'));
end $$;

/* ---------- 聊天卡片：關係卡、共同暱稱、一起留下的日子 ---------- */
create or replace function public.warmth_link__pair_of(p_me uuid, p_room uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid;
begin
  select case when r.a_id = p_me then r.b_id else r.a_id end into v from public.warmth_link_rooms r where r.id = p_room and r.kind = 'direct' and p_me in (r.a_id, r.b_id);
  if v is null or not public.warmth_link__is_friend(p_me, v) then raise exception 'LINK_FORBIDDEN: 僅能傳給這位好友'; end if;
  return v;
end $$;
create or replace function public.warmth_link__card_bond(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := public.warmth_link__pair_of(p_me, p_room); f public.warmth_link_friends; n text; did jsonb;
begin
  select * into f from public.warmth_link_friends where user_id = p_me and friend_id = v;
  select nick into n from public.warmth_link_pairs where a = least(p_me, v) and b = greatest(p_me, v);
  select coalesce(jsonb_object_agg(d.k, d.c), '{}'::jsonb) into did from (select k, count(*) c from public.warmth_link__did(p_room) group by k) d;
  return jsonb_build_object('since', f.created_at, 'at', now(), 'nick', coalesce(n, ''), 'who', jsonb_build_array(public.warmth_link__name(p_me), public.warmth_link__name(v)), 'did', did, 'likes', public.warmth_link__both_like(p_me, v),
    'body', '[關係卡] ' || coalesce(nullif(n, ''), public.warmth_link__name(p_me) || ' 與 ' || public.warmth_link__name(v)));
end $$;
create or replace function public.warmth_link__card_nick(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := public.warmth_link__pair_of(p_me, p_room); n text;
begin
  select want into n from public.warmth_link_pairs where a = least(p_me, v) and b = greatest(p_me, v) and want <> '' and want_by = p_me;
  if n is null then raise exception 'LINK_GONE: 提議已結束'; end if;
  return jsonb_build_object('nick', n, 'body', '[共同暱稱] ' || n);
end $$;
create or replace function public.warmth_link__card_day(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := public.warmth_link__pair_of(p_me, p_room); d public.warmth_link_days;
begin
  select * into d from public.warmth_link_days where id::text = p_card ->> 'id' and a = least(p_me, v) and b = greatest(p_me, v) and author = p_me and shared;
  if d.id is null then raise exception 'LINK_NOT_FOUND: 找不到這一筆'; end if;
  return jsonb_build_object('id', d.id, 'title', d.title, 'day', d.day, 'kind', d.kind, 'body', '[一起留下] ' || d.title);
end $$;

/* ---------- 紀念日提醒 ---------- */
-- 每天早上九點（台北）看一次：今天剛好是「提前 remind 天」的日子就通知。只說有一個日子快到了，不把名稱放上鎖定畫面
create or replace function public.warmth_link__days_due(p_today date default null) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare d public.warmth_link_days; today date := coalesce(p_today, (now() at time zone 'Asia/Taipei')::date); nxt date; who uuid; n integer := 0; gap integer;
begin
  for d in select * from public.warmth_link_days where remind >= 0 and state = 'ok' loop
    begin   -- 一個日子出錯，不能讓大家今天都收不到
      nxt := d.day;
      if d.yearly then
        nxt := (d.day + make_interval(years => extract(year from today)::integer - extract(year from d.day)::integer))::date;   -- 2/29 在平年會落在 2/28
        if nxt < today then nxt := (d.day + make_interval(years => extract(year from today)::integer + 1 - extract(year from d.day)::integer))::date; end if;
      end if;
      gap := nxt - today;
      if gap <> d.remind then continue; end if;
      foreach who in array case when d.shared then array[d.a, d.b] else array[d.author] end loop
        perform set_config('warmth.from', d.author::text, true);
        perform public.warmth_link__push(array[who], 'special', '紀念日', case when gap = 0 then '今天是和' else '再過 ' || gap || ' 天，是和' end || public.warmth_link__name(case when who = d.a then d.b else d.a end) || '的一個日子',
          '/link/social/friend=' || case when who = d.a then d.b else d.a end, 'day:' || d.id || ':' || to_char(nxt, 'YYYYMMDD'), interval '1 minute');
        n := n + 1;
      end loop;
    exception when others then raise notice '紀念日 % 沒有提醒：%', d.id, sqlerrm; end;
  end loop;
  return n;
end $$;
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('warmth-link-days', '0 1 * * *', 'select public.warmth_link__days_due()')$q$;
  end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 封鎖：沒有往來的人也可以（看到公開的動態、坑單就能封鎖作者） ---------- */
create or replace function public.warmth_link__block_any(p_me uuid, p_user uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_user is null or p_user = p_me then raise exception 'LINK_BAD: 不能將自己加入黑名單'; end if;
  perform public.warmth_link__pair_lock(p_me, p_user);
  begin
    perform public.warmth_link_block(p_user);   -- 有過往來：一起解除好友、離開私聊、取消申請
  exception when others then
    if sqlerrm not like 'LINK_NOT_FOUND%' then raise; end if;
    if not exists (select from public.warmth_link_profiles where id = p_user) then raise; end if;
    if (select count(*) from public.warmth_link_blocks where user_id = p_me) >= 500 then raise exception 'LINK_LIMIT: 黑名單已滿（500 位）'; end if;
    insert into public.warmth_link_blocks(user_id, blocked_id) values (p_me, p_user) on conflict do nothing;
    perform public.warmth_link__cut(p_me, p_user);
  end;
end $$;

/* ---------- 檢舉：帳號、訊息，以及各功能的公開內容 ---------- */
-- p_kind：account（帳號）、message（訊息，p_ref＝訊息編號）、其他＝各功能自己的內容。
-- 其他種類由那個功能提供 warmth_link__reported_<kind>(誰檢舉, 編號) → {owner, text}，看不到就回 null；
-- 三個不同的人檢舉過，再叫 warmth_link__hush_<kind>(編號) 先藏起來（有寫才叫）。
-- p_mids：檢舉人自己勾選要一起送的訊息，最多 10 則；伺服器只收兩個人之間、檢舉人現在看得到的
create or replace function public.warmth_link_report_send(p_user uuid, p_kind text, p_ref text default null, p_reason text default null, p_note text default '', p_mids bigint[] default null, p_block boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); k text := coalesce(p_kind, ''); v_to uuid; v_ref text := left(coalesce(p_ref, ''), 80); o jsonb; proof jsonb := '{}'; m public.warmth_link_messages; n integer; cut integer := 160; said jsonb; cap text;
begin
  if k !~ '^[a-z]{3,20}$' then raise exception 'LINK_BAD: 沒有這種檢舉'; end if;
  if k = 'account' then
    -- 不要求認識：看到公開的動態、名片、坑單就能檢舉那個人。編號猜不到，不會變成查帳號的方法
    if not exists (select from public.warmth_link_profiles where id = p_user) then raise exception 'LINK_NOT_FOUND: 找不到這個帳號'; end if;
    v_to := p_user; v_ref := p_user::text;
    if to_regprocedure('public.warmth_link__worn_text(uuid,uuid)') is not null then   -- 頭像框上自己打的字：檢舉的人看得到的才記
      execute 'select public.warmth_link__worn_text($1, $2)' into cap using me, p_user;
      if cap <> '' then proof := jsonb_build_object('text', left('框上的字：' || cap, 300)); end if;
    end if;
  elsif k = 'message' then
    if v_ref !~ '^[0-9]{1,18}$' then raise exception 'LINK_NOT_FOUND: 找不到這則訊息'; end if;
    m := public.warmth_link__visible(v_ref::bigint, me);
    if m.sender_id is null or m.kind = 'system' then raise exception 'LINK_BAD: 這則訊息不能檢舉'; end if;
    v_to := m.sender_id;
    proof := jsonb_build_object('kind', m.kind, 'at', m.created_at, 'text', left(m.body, 500));
  else
    if to_regprocedure('public.warmth_link__reported_' || k || '(uuid,text)') is null then raise exception 'LINK_BAD: 請改為檢舉帳號'; end if;
    execute format('select public.%I($1, $2)', 'warmth_link__reported_' || k) into o using me, v_ref;
    if o ->> 'owner' is null then raise exception 'LINK_NOT_FOUND: 內容已不存在'; end if;
    v_to := (o ->> 'owner')::uuid;
    proof := jsonb_build_object('text', left(coalesce(o ->> 'text', ''), 1200));
  end if;
  if coalesce(cardinality(p_mids), 0) > 0 and k in ('account', 'message') then
    loop
      select jsonb_agg(jsonb_build_object('id', x.id, 'mine', x.sender_id = me, 'kind', x.kind, 'at', x.created_at, 'text', left(x.body, cut)) order by x.id) into said from (
        select y.* from public.warmth_link_messages y join public.warmth_link_members a on a.room_id = y.room_id and a.user_id = me
         where y.id = any (p_mids[1:10]) and y.id > a.cleared_before_id and y.recalled_at is null and y.kind <> 'system' and y.sender_id in (me, v_to) order by y.id limit 10) x;
      exit when cut < 20 or octet_length((proof || jsonb_build_object('messages', said))::text) <= 7800;
      cut := cut / 2;
    end loop;
    if said is not null then proof := proof || jsonb_build_object('messages', said); end if;
  end if;
  n := public.warmth_link__report(me, v_to, k, v_ref, p_reason, btrim(regexp_replace(coalesce(p_note, ''), '[\x01-\x08\x0B\x0C\x0E-\x1F]', '', 'g')), proof);
  update public.warmth_link_reports set evidence = proof where reporter = me and kind = k and ref = v_ref;   -- 同一件事再檢舉一次：證據換成新的
  if n >= 3 and to_regprocedure('public.warmth_link__hush_' || k || '(text)') is not null then
    execute format('select public.%I($1)', 'warmth_link__hush_' || k) using v_ref;
  end if;
  if coalesce(p_block, false) then perform public.warmth_link__block_any(me, v_to); end if;
  return jsonb_build_object('ok', true, 'blocked', coalesce(p_block, false));
end $$;

-- 檢舉時可以勾選的訊息：只有我和對方說的、我現在看得到的。檢舉帳號給最近 20 則；檢舉一則訊息給它前後的
create or replace function public.warmth_link_report_lines(p_user uuid, p_mid bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_room uuid; v_to uuid := p_user; m public.warmth_link_messages;
begin
  if p_mid is not null then
    m := public.warmth_link__visible(p_mid, me); v_room := m.room_id; v_to := m.sender_id;
  else
    select r.id into v_room from public.warmth_link_rooms r where r.kind = 'direct' and r.a_id = least(me, p_user) and r.b_id = greatest(me, p_user);
  end if;
  return jsonb_build_object('lines', (
    with ok as (select y.id, y.sender_id, y.kind, y.created_at, y.body from public.warmth_link_messages y join public.warmth_link_members a on a.room_id = y.room_id and a.user_id = me
        where y.room_id = v_room and y.id > a.cleared_before_id and y.recalled_at is null and y.kind <> 'system' and y.sender_id in (me, v_to)),
      near as ((select * from ok where p_mid is null or id <= p_mid order by id desc limit case when p_mid is null then 20 else 14 end)
        union all (select * from ok where id > p_mid order by id limit 6))
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'mine', sender_id = me, 'kind', kind, 'at', created_at, 'text', left(body, 160)) order by id), '[]'::jsonb) from near));
end $$;

/* ---------- 專屬鈴聲：上傳的聲音還在用 ---------- */
-- 哪一段給誰，存在 prefs 'ring:<好友>'；這裡只負責讓每天的清理知道這些檔案還要
create or replace function public.warmth_link_ring_files(p_ids uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  if coalesce(cardinality(p_ids), 0) > 12 then raise exception 'LINK_LIMIT: 自訂鈴聲最多 12 段'; end if;
  return to_jsonb(public.warmth_link__media_use(me, 'ring:' || me, coalesce(p_ids, '{}')));
end $$;

/* ---------- 群聊清單 ---------- */
-- p_known：{群編號: 頭像指紋}，沒變就不再傳一次。頻道不算，只列主群
create or replace function public.warmth_link_groups(p_known jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('groups', coalesce(jsonb_agg(x.j order by x.pinned desc, x.last_at desc), '[]'::jsonb)) from (
    select m.pinned, r.last_at, jsonb_build_object('id', r.id, 'name', r.name, 'owner', coalesce(r.owner_id = who.id, false), 'muted', m.muted, 'pinned', m.pinned, 'at', r.last_at, 'nick', m.nick,
      'n', (select count(*) from public.warmth_link_members c where c.room_id = r.id), 'ai', exists (select from public.warmth_link_guests g where g.room_id = r.id),
      'face', r.face, 'avatar', case when p_known ->> r.id::text = r.face then null else r.avatar end,
      'heads', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'nickname', z.nickname) order by z.joined_at), '[]'::jsonb) from (
        select p.id, p.nickname, c.joined_at from public.warmth_link_members c join public.warmth_link_profiles p on p.id = c.user_id where c.room_id = r.id and c.user_id <> who.id order by c.joined_at limit 3) z)) j
    from (select public.warmth_link__me() as id offset 0) who join public.warmth_link_members m on m.user_id = who.id join public.warmth_link_rooms r on r.id = m.room_id
    where r.kind = 'group' and r.parent is null) x
$$;

/* ---------- 好友資料匯出 ---------- */
create or replace function public.warmth_link__export_friend(p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with recursive path as (
    select id, name, name::text as full_name, 1 as n from public.warmth_link_folders where pid = p_me and parent is null
    union all select f.id, f.name, path.full_name || ' / ' || f.name, path.n + 1 from public.warmth_link_folders f join path on f.parent = path.id where path.n < 9)
  select jsonb_build_object(
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'handle', p.handle, 'remark', f.remark, 'memo', f.memo,
        'nick', coalesce((select x.nick from public.warmth_link_pairs x where x.a = least(p_me, p.id) and x.b = greatest(p_me, p.id)), ''),
        'tags', (select coalesce(jsonb_agg(t.name order by t.pos, t.created_at), '[]'::jsonb) from public.warmth_link_tag_members m join public.warmth_link_tags t on t.id = m.tag where m.pid = p_me and m.friend = p.id),
        'folder', coalesce((select full_name from path where path.id = f.folder), ''), 'starred', f.starred, 'since', f.created_at, 'source', f.source - 'at',
        'days', (select coalesce(jsonb_agg(jsonb_build_object('title', d.title, 'body', d.body, 'day', d.day, 'yearly', d.yearly, 'shared', d.shared) order by d.day), '[]'::jsonb) from public.warmth_link_days d
          where d.a = least(p_me, p.id) and d.b = greatest(p_me, p.id) and (d.author = p_me or (d.shared and d.state = 'ok')))) order by f.created_at), '[]'::jsonb)
      from public.warmth_link_friends f join public.warmth_link_profiles p on p.id = f.friend_id where f.user_id = p_me),
    'tags', (select coalesce(jsonb_agg(name order by pos, created_at), '[]'::jsonb) from public.warmth_link_tags where pid = p_me),
    'folders', (select coalesce(jsonb_agg(full_name order by full_name), '[]'::jsonb) from path))
$$;
create or replace function public.warmth_link_friend_export() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__hit(me, 'friend_export', 20, interval '1 day', '今天匯出太多次了，明天再試');
  return public.warmth_link__export_friend(me);
end $$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__pair_nick_at', 'warmth_link__folder_deep', 'warmth_link__mood_to', 'warmth_link__mood_tag_gone', 'warmth_link__mood', 'warmth_link__online', 'warmth_link_status', 'warmth_link_peek',
    'warmth_link_privacy_more', 'warmth_link__adds_guard', 'warmth_link__on_day', 'warmth_link__did', 'warmth_link__like_key', 'warmth_link__likes',
    'warmth_link__both_like', 'warmth_link_bond', 'warmth_link__pair_of', 'warmth_link__card_bond', 'warmth_link__card_nick', 'warmth_link__card_day',
    'warmth_link__days_due', 'warmth_link__block_any', 'warmth_link_report_send', 'warmth_link_report_lines', 'warmth_link_ring_files',
    'warmth_link_groups', 'warmth_link__export_friend', 'warmth_link_friend_export']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

-- 通訊錄 · 和每位好友的共同活動（通訊錄的篩選、遊戲搭子用）
--
-- 只回數量與時間，不回任何內容：共同群聊幾個、最近一次一起玩小程式是什麼時候、還沒做完的共同待辦幾件。
-- 只算我自己也在裡面的聊天室；一起玩過＝同一個聊天室的遊戲類小程式，兩個人都真的動過（發起、作答、留言、照顧…）。
begin;
set local lock_timeout = '5s';

create or replace function public.warmth_link_ties() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); apps text[] := array['tacit', 'host', 'draw', 'cowrite', 'pet', 'farm', 'nest', 'arcade']; r jsonb;
begin
  with pals as (select friend_id pid from public.warmth_link_friends where user_id = me),
  seats as (select o.room_id, o.user_id pid, x.kind, x.parent from public.warmth_link_members mine
      join public.warmth_link_rooms x on x.id = mine.room_id join public.warmth_link_members o on o.room_id = mine.room_id and o.user_id <> me
     where mine.user_id = me and o.user_id in (select pid from pals)),
  spots as (select distinct room_id from seats),
  acts as (select i.room_id, i.author pid, max(i.made) at from public.warmth_mini_items i where i.room_id in (select room_id from spots) and i.app = any (apps) and not i.gone and i.author is not null group by 1, 2
    union all
    select i.room_id, k.pid, max(k.at) from public.warmth_mini_marks k join public.warmth_mini_items i on i.id = k.item where i.room_id in (select room_id from spots) and i.app = any (apps) and not i.gone group by 1, 2),
  did as (select room_id, pid, max(at) at from acts group by 1, 2),
  play as (select b.pid, max(least(a.at, b.at)) at from did a join did b on b.room_id = a.room_id and b.pid <> me where a.pid = me and b.pid in (select pid from pals) group by 1),
  team as (select pid, count(*) n from seats where kind = 'group' and parent is null group by 1),
  jobs as (select s.pid, count(*) n from seats s join public.warmth_mini_items i on i.room_id = s.room_id and i.app = 'todo' and i.kind = 'task' and not i.gone and i.state <> 'done'
     where s.kind = 'direct' or (i.duty = s.pid and i.author = me) or (i.duty = me and i.author = s.pid) group by 1)
  select coalesce(jsonb_object_agg(p.pid, jsonb_strip_nulls(jsonb_build_object('groups', team.n, 'played', play.at, 'todos', jobs.n))) filter (where team.n is not null or play.at is not null or jobs.n is not null), '{}'::jsonb)
    into r from pals p left join team using (pid) left join play using (pid) left join jobs using (pid);
  return r;
end $$;
comment on function public.warmth_link_ties() is '和每位好友的共同群聊數、最近一起玩、共同待辦數（只有數量與時間）';

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link_ties']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

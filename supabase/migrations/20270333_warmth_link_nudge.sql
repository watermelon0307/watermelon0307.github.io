-- 共同寵物、像素農場的「每天提醒一次」：只提醒自己，伺服器只排下一次。
-- 打開小程式的時候才會再排下一次，所以沒有回來的人最多收到一則，不會天天被催。
-- 設定（要不要、幾點）是自己的偏好，放在 20270312 的 warmth_link_prefs；這裡只有排程。
-- 需要 20270312_warmth_link_base（__push）、20270315_warmth_link_mini（__mini_room）。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 內部 ---------- */
create or replace function public.warmth_link__nudge_off(p_me uuid, p_room uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare a text;
begin
  foreach a in array array['pet', 'farm'] loop perform public.warmth_link__push_off(p_me, 'nudge:' || a || ':' || p_room); end loop;
end $$;

-- 離開聊天室、不再是好友：還沒響的那一則一起收掉
create or replace function public.warmth_link__nudge_end() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare r uuid;
begin
  if tg_table_name = 'warmth_link_members' then perform public.warmth_link__nudge_off(old.user_id, old.room_id);
  else
    for r in select id from public.warmth_link_rooms where kind = 'direct' and a_id = least(old.user_id, old.friend_id) and b_id = greatest(old.user_id, old.friend_id) loop
      perform public.warmth_link__nudge_off(old.user_id, r);
    end loop;
  end if;
  return null;
end $$;
drop trigger if exists warmth_link_nudge_left on public.warmth_link_members;
create trigger warmth_link_nudge_left after delete on public.warmth_link_members for each row execute function public.warmth_link__nudge_end();
drop trigger if exists warmth_link_nudge_apart on public.warmth_link_friends;
create trigger warmth_link_nudge_apart after delete on public.warmth_link_friends for each row execute function public.warmth_link__nudge_end();

/* ---------- 排下一次，或取消（p_at 是 null） ---------- */
-- 回傳 ready：這個帳號有沒有開通知的裝置。沒有的話提醒不會響，畫面要講清楚
create or replace function public.warmth_link_mini_nudge(p_room uuid, p_app text, p_at timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid; tag text; name_ text; ready boolean := false;
begin
  if p_app is null or p_app not in ('pet', 'farm') then raise exception 'LINK_BAD: 這個小程式沒有提醒'; end if;
  perform public.warmth_link__hit(me, 'nudge', 60, interval '10 minutes', '太快了，等一下再改');
  -- 頻道的資料在群組那裡，所以提醒也算群組的；取消不需要還在裡面
  if p_at is null then
    select coalesce(parent, id) into rid from public.warmth_link_rooms where id = p_room;
    perform public.warmth_link__push_off(me, 'nudge:' || p_app || ':' || coalesce(rid, p_room));
    return jsonb_build_object('at', null, 'ready', true);
  end if;
  rid := public.warmth_link__mini_room(p_room, me, true);
  if p_at not between now() + interval '1 minute' and now() + interval '28 hours' then raise exception 'LINK_BAD: 提醒的時間不對，重新選一次'; end if;
  tag := 'nudge:' || p_app || ':' || rid;
  select nullif(btrim(title), '') into name_ from public.warmth_mini_items where room_id = rid and app = p_app and kind = p_app and not gone order by made, id limit 1;
  perform public.warmth_link__push_off(me, tag);   -- 還沒送出的那一則不會往後延，先收掉再排新的
  perform public.warmth_link__push(array[me], 'remind', coalesce(name_, case p_app when 'pet' then '共同寵物' else '像素農場' end),
    case p_app when 'pet' then '有空的話，去看看牠今天在做什麼' else '田裡又長大了一點，有空去看看' end, '/link/mini/' || p_room || '/' || p_app, tag, p_at - now());
  if to_regclass('public.warmth_push_subs') is not null then
    execute 'select exists (select from public.warmth_push_subs s join public.warmth_link_profiles p on p.user_id = s.user_id where p.id = $1)' into ready using me;
  end if;
  return jsonb_build_object('at', p_at, 'ready', ready);
end $$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array['warmth_link__nudge_off', 'warmth_link__nudge_end', 'warmth_link_mini_nudge']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

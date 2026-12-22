-- WARMTH PLAY / 潮汐食堂. Extend the private, all-ages two-friend game.
-- Existing invitations, revisions, nonces, RLS and visibility stay in place.
begin;
set local lock_timeout = '6s';

-- Install a replacement constraint before retiring the original restriction.
-- Never rewrite or remove an old board or receipt.
do $$
begin
  if not exists (select from pg_constraint where conrelid='warmth_play_private.games'::regclass
       and conname='games_menu_check') then
    alter table warmth_play_private.games add constraint games_menu_check
      check (mode in ('farm','bake','canal','kitchen')) not valid;
  end if;
end $$;
alter table warmth_play_private.games validate constraint games_menu_check;
alter table warmth_play_private.games drop constraint if exists games_mode_check;

-- The two seats each own one pan. A lunch is sent out when each seat has
-- supplied one of its sides. Each batch makes two portions of one ingredient.
create or replace function warmth_play_private.kitchen_start(layout int)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare menu jsonb; orders jsonb; pan jsonb:='{"food":0,"portions":0,"due":0}';
begin
  menu:=case layout
    when 0 then '[[1,3],[1,4],[2,3]]'::jsonb
    when 1 then '[[1,3],[2,3],[1,4],[2,4]]'::jsonb
    when 2 then '[[1,2],[3,4],[1,4],[2,3],[1,3],[2,4]]'::jsonb
  end;
  if menu is null then raise exception 'LINK_PLAY_INPUT: 請核對料理關卡'; end if;
  select jsonb_agg(jsonb_build_object('want',item,'sides',jsonb_build_array(0,0)) order by n)
    into orders from jsonb_array_elements(menu) with ordinality as r(item,n);
  return jsonb_build_object('pans',jsonb_build_array(pan,pan),'orders',orders,'batches',0,'frozen',0);
end $$;

create or replace function warmth_play_private.kitchen_fits(dish jsonb,seat int,food int)
returns boolean language sql immutable strict set search_path = '' as $$
  select coalesce((dish->'sides'->>(seat-1))::int=0 and (dish->'sides'->>(2-seat))::int<>food
    and (dish->'want') @> jsonb_build_array(food),false)
$$;

-- Pause the countdown for both cooks. Only time that remained at the pause
-- is added back. Offline pans finish normally while an active room is closed.
create or replace function warmth_play_private.kitchen_clock(board jsonb,should_pause boolean,instant bigint)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare paused bigint:=(board->>'frozen')::bigint; due bigint; i int;
begin
  if should_pause then return jsonb_set(board,'{frozen}',to_jsonb(instant)); end if;
  if paused is null or paused<1 then raise exception 'LINK_PLAY_STALE: 請重新核對房間'; end if;
  for i in 0..1 loop
    due:=(board->'pans'->i->>'due')::bigint;
    if due>paused then
      board:=jsonb_set(board,array['pans',i::text,'due'],to_jsonb(instant+due-paused));
    end if;
  end loop;
  return jsonb_set(board,'{frozen}','0');
end $$;

create or replace function warmth_play_private.kitchen_step(
  g warmth_play_private.games,seat int,op text,slot int,food int,instant bigint
) returns warmth_play_private.games language plpgsql immutable set search_path = '' as $$
declare board jsonb:=g.board; pan jsonb:=g.board->'pans'->(seat-1);
  remains int:=(pan->>'portions')::int; now_food int:=(pan->>'food')::int;
  dish jsonb; duration int;
begin
  if seat not in (1,2) or slot is null or slot<0 or food is null or food not between 1 and 4 then
    raise exception 'LINK_PLAY_INPUT: 請核對餐點與位置';
  end if;
  if op='cook' then
    if slot<>seat-1 then raise exception 'LINK_PLAY_TURN: 只能使用自己的鍋子'; end if;
    -- A teammate might already have filled the last matching space. In
    -- that case the remaining food is retired and a new batch is possible.
    if remains>0 and exists (select from jsonb_array_elements(board->'orders') d
        where warmth_play_private.kitchen_fits(d,seat,now_food)) then
      raise exception 'LINK_PLAY_USE: 還有可以裝進便當的配菜';
    end if;
    if not exists (select from jsonb_array_elements(board->'orders') d
        where warmth_play_private.kitchen_fits(d,seat,food)) then
      raise exception 'LINK_PLAY_DISH: 請核對還缺的配菜';
    end if;
    duration:=(array[6,4,5,7])[food];
    pan:=jsonb_build_object('food',food,'due',instant+1000*duration,'portions',2);
    board:=jsonb_set(board,'{batches}',to_jsonb((board->>'batches')::int+1));
  elsif op='pack' then
    dish:=board->'orders'->slot;
    if dish is null or remains<1 or food<>now_food or not warmth_play_private.kitchen_fits(dish,seat,food) then
      raise exception 'LINK_PLAY_DISH: 請核對便當、配菜和已裝好的位置';
    end if;
    if instant<(pan->>'due')::bigint then raise exception 'LINK_PLAY_HEAT: 料理還沒完成'; end if;
    board:=jsonb_set(board,array['orders',slot::text,'sides',(seat-1)::text],to_jsonb(food));
    pan:=case when remains=1 then '{"food":0,"portions":0,"due":0}'::jsonb
         else jsonb_set(pan,'{portions}',to_jsonb(remains-1)) end;
    if not exists (select from jsonb_array_elements(board->'orders') d where (d->'sides') @> '[0]'::jsonb)
      then g.phase:='won'; end if;
  else
    raise exception 'LINK_PLAY_INPUT: 未知廚房操作';
  end if;
  g.board:=jsonb_set(board,array['pans',(seat-1)::text],pan);
  g.moves:=g.moves+1;
  return g;
end $$;

create or replace function public.warmth_link_play_list(p_filter text default 'open',p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); items jsonb; cursor_id bigint;
  expanded boolean:=p_filter in ('menu:open','menu:won','menu:closed');
begin
  -- Older clients reject a whole page if any mode is unrecognised.
  if expanded then p_filter:=substr(p_filter,6); end if;
  if p_filter is null or p_filter not in ('open','won','closed') then raise exception 'LINK_PLAY_INPUT: 未知列表'; end if;
  with catalog as materialized (
    select g.seq,warmth_play_private.cover(g,who) entry from warmth_play_private.games g
    where who in(g.host,g.guest) and (p_before is null or g.seq<p_before)
      and (expanded or g.mode<>'kitchen')
      and case p_filter when 'open' then warmth_play_private.phase(g) in ('offer','paused','active')
        when 'won' then g.phase='won' else warmth_play_private.phase(g) in ('closed','expired') end
      and warmth_play_private.allowed(g,who)
    order by g.seq desc limit 21
  ) select coalesce(jsonb_agg(entry order by seq desc),'[]'::jsonb),
      case when count(*)>20 then (array_agg(seq order by seq desc))[20] end
    into items,cursor_id from catalog;
  return jsonb_build_object('games',items-20,'before',cursor_id::text,'v',1);
end $$;

-- Compact projection of the caller's address book and outgoing settings.
-- No avatars, private peer flags, chat IDs or other profile fields needed.
create or replace function public.warmth_link_play_peers()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); people jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.nickname,'remark',f.remark)
    order by coalesce(nullif(f.remark,''),p.nickname),p.id),'[]'::jsonb) into people
    from public.warmth_link_friends f join public.warmth_link_profiles p on p.id=f.friend_id
    where f.user_id=who and f.invites_on and f.messages_on;
  return jsonb_build_object('v',1,'people',people,'kitchen',true);
end $$;

-- Sending an invitation is always a separate, explicitly confirmed action.
-- It is the only game call that can write a message, with a fixed title.
create or replace function public.warmth_link_play_offer(
  p_me uuid,p_friend uuid,p_mode text,p_layout int,p_nonce uuid,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_play_private.games; rid uuid; title text;
  new_id uuid:=gen_random_uuid(); m public.warmth_link_messages; a timestamptz; b timestamptz;
  sig bytea:=sha256(convert_to(jsonb_build_array('offer',p_friend,p_mode,p_layout)::text,'UTF8')); prev jsonb;
begin
  if who is distinct from p_me or p_confirm is not true then raise exception 'LINK_PLAY_CONFIRM: 請重新核對邀請對象'; end if;
  if p_friend is null or p_friend=who or p_mode is null or p_mode not in ('farm','bake','canal','kitchen')
    or p_layout is null or p_layout not between 0 and 2 then raise exception 'LINK_PLAY_INPUT: 邀請資料有誤'; end if;
  prev:=warmth_play_private.receipt(who,p_nonce,sig);
  if prev is not null then return prev; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text,1));
  if not public.warmth_link__is_friend(who,p_friend) or public.warmth_link__is_blocked(who,p_friend) then
    raise exception 'LINK_PLAY_ACCESS: 請核對雙方的好友與邀請設定';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('play:'||least(who,p_friend)::text||greatest(who,p_friend)::text,0));
  rid:=public.warmth_link__direct_room(who,p_friend);
  perform 1 from public.warmth_link_rooms where id=rid for update;
  if public.warmth_link__peer(rid,who) is distinct from p_friend then raise exception 'LINK_PLAY_ACCESS: 請核對好友與邀請設定'; end if;
  select created_at into a from public.warmth_link_friends where user_id=who and friend_id=p_friend;
  select created_at into b from public.warmth_link_friends where user_id=p_friend and friend_id=who;
  if exists(select from warmth_play_private.games x where x.room=rid and x.mode=p_mode and x.phase not in ('won','closed')
    and warmth_play_private.phase(x)<>'expired' and warmth_play_private.allowed(x,who)) then
    raise exception 'LINK_PLAY_OPEN: 這位好友已有同款遊戲進行中';
  end if;
  perform public.warmth_link__hit(who,'invite',6,interval '1 minute','邀請過於頻繁');
  perform public.warmth_link__hit(who,'play_day',30,interval '1 day','今天的遊戲邀請已達上限');
  title:='WARMTH PLAY · '||case p_mode when 'farm' then '晴田小舖' when 'bake' then '月台烘焙屋'
    when 'kitchen' then '潮汐食堂' else '引水花園' end;
  m:=public.warmth_link__post(rid,who,'activity',title,
    jsonb_build_object('activity',new_id,'type','play','mode',p_mode,'layout',p_layout),
    'play-'||p_nonce::text,title);
  insert into warmth_play_private.games(id,room,invite,host,guest,first_friends,second_friends,mode,layout)
    values(new_id,rid,m.id,who,p_friend,a,b,p_mode,p_layout) returning * into g;
  if not warmth_play_private.allowed(g,who) then raise exception 'LINK_PLAY_ACCESS: 請核對雙方的好友與邀請設定'; end if;
  return warmth_play_private.commit_action(g,who,p_nonce,sig,'offer',null,null);
end $$;

create or replace function public.warmth_link_play_act(
  p_game uuid,p_rev int,p_nonce uuid,p_op text,p_slot int default null,p_choice int default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); g warmth_play_private.games; seat int; sig bytea; prev jsonb;
begin
  if p_game is null or p_rev is null or p_rev<1 or p_op is null
     or p_op not in ('accept','close','pause','resume','sow','water','pick','add','bake','serve','turn','cook','pack')
     or p_op in ('accept','close','pause','resume') and (p_slot is not null or p_choice is not null)
     or p_slot not between 0 and 15 or p_choice not between -1 and 4 then
    raise exception 'LINK_PLAY_INPUT: 請核對操作參數';
  end if;
  sig:=sha256(convert_to(jsonb_build_array('act',p_game,p_rev,p_op,p_slot,p_choice)::text,'UTF8'));
  prev:=warmth_play_private.receipt(who,p_nonce,sig);
  if prev is not null then return prev; end if;
  select * into g from warmth_play_private.games where id=p_game and who in (host,guest) for update;
  if not found or not warmth_play_private.allowed(g,who) then raise exception 'LINK_PLAY_ACCESS: 已無法使用這個房間'; end if;
  if warmth_play_private.phase(g) in ('won','closed','expired') then raise exception 'LINK_PLAY_DONE: 對局已結束'; end if;
  if g.rev<>p_rev then
    -- An independent tray can merge. A kitchen action may follow only
    -- the other seat's cooking and packing. Always recheck the live recipe,
    -- stove contents and deadlines while holding the game lock.
    if not (g.mode='bake' and g.phase='active' and p_op in ('add','bake','serve') and p_slot is not null
      and p_rev between 2 and g.rev-1 and not exists(
        select from warmth_play_private.actions a where a.game=g.id and a.rev>p_rev and (a.slot is null or a.slot=p_slot)
      )
      or g.mode='kitchen' and g.phase='active' and p_op in ('cook','pack')
        and p_rev between 2 and g.rev-1 and not exists(
          select from warmth_play_private.actions a where a.game=g.id and a.rev>p_rev
            and (a.pid=who or a.op not in ('cook','pack'))
        )) then raise exception 'LINK_PLAY_STALE: 進度已更新，請核對後再行動'; end if;
  end if;
  seat:=case when who=g.host then 1 else 2 end;
  if g.rev>=480 and p_op<>'close' then raise exception 'LINK_PLAY_LIMIT: 這場已達步數上限，請結束後再開一場'; end if;
  if p_op='close' then
    g.phase:='closed';g.turn:=0;g.board:='{}';
  elsif p_op='accept' and seat=2 and g.phase='offer' then
    g.phase:='active';
    g.turn:=case when g.mode in ('bake','kitchen') then 0 else 1 end;
    g.board:=case when g.mode='kitchen' then warmth_play_private.kitchen_start(g.layout)
      else warmth_play_private.opening(g.mode,g.layout,g.id) end;
  elsif p_op='pause' and g.phase='active' then
    if g.mode='kitchen' then
      g.board:=warmth_play_private.kitchen_clock(g.board,true,warmth_play_private.clock_ms());
    end if;
    g.phase:='paused';
  elsif p_op='resume' and g.phase='paused' then
    if g.mode='kitchen' then
      g.board:=warmth_play_private.kitchen_clock(g.board,false,warmth_play_private.clock_ms());
    end if;
    g.phase:='active';
  elsif p_op in ('accept','pause','resume') or g.phase<>'active' then
    raise exception 'LINK_PLAY_TURN: 目前不能進行這個操作';
  elsif g.mode='kitchen' then
    g:=warmth_play_private.kitchen_step(g,seat,p_op,p_slot,p_choice,warmth_play_private.clock_ms());
  elsif p_op in ('cook','pack') then
    raise exception 'LINK_PLAY_INPUT: 請核對遊戲模式';
  else
    g:=warmth_play_private.step(g,seat,p_op,p_slot,p_choice,warmth_play_private.clock_ms());
  end if;
  if p_op<>'close' then perform public.warmth_link__hit(who,'play_move',90,interval '1 minute','動作太頻繁，請稍後再試'); end if;
  update warmth_play_private.games set board=g.board,phase=g.phase,moves=g.moves,turn=g.turn,rev=g.rev+1,updated_at=clock_timestamp()
    where id=g.id returning * into g;
  if not warmth_play_private.allowed(g,who) then raise exception 'LINK_PLAY_ACCESS: 已無法使用這個房間'; end if;
  return warmth_play_private.commit_action(g,who,p_nonce,sig,p_op,p_slot,p_choice);
end $$;

revoke all on all functions in schema warmth_play_private from public,anon,authenticated;
revoke all on function public.warmth_link_play_offer(uuid,uuid,text,int,uuid,boolean),
  public.warmth_link_play_act(uuid,int,uuid,text,int,int),
  public.warmth_link_play_list(text,bigint), public.warmth_link_play_state(uuid,int),
  public.warmth_link_play_peers(), public.warmth_link_play_lookup(uuid),
  public.warmth_link_play_history(uuid,int) from public,anon,authenticated;
grant execute on function public.warmth_link_play_offer(uuid,uuid,text,int,uuid,boolean),
  public.warmth_link_play_act(uuid,int,uuid,text,int,int),
  public.warmth_link_play_list(text,bigint), public.warmth_link_play_state(uuid,int),
  public.warmth_link_play_peers(), public.warmth_link_play_lookup(uuid),
  public.warmth_link_play_history(uuid,int) to authenticated;
notify pgrst,'reload schema';
commit;

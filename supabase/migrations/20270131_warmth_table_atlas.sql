-- One private chart per scene. The original public board remains a separate
-- set of clue pins, links, a shared marker and the per-turn movement bit.
begin;
set local lock_timeout='5s';
alter table warmth_table_private.games
  add column if not exists charts jsonb not null default '{}'::jsonb;

-- Positions are zero-based row-major offsets. A value of -1 means that a
-- point is not on the tactical layer. No URLs, labels or executable fields.
create or replace function warmth_table_private.atlas_indices(v jsonb,n integer,pieces boolean)
returns jsonb language plpgsql immutable set search_path='' as $$
declare item jsonb; pos integer; result integer[]:='{}';
begin
  if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v)<>n then
    raise exception 'LINK_TABLE_INPUT: 地圖物件的數量與這一幕不符'; end if;
  for item in select value from jsonb_array_elements(v) loop
    if jsonb_typeof(item) is distinct from 'number' or item::text !~ '^(-1|[0-9]{1,2})$' then
      raise exception 'LINK_TABLE_INPUT: 位置不正確'; end if;
    pos:=item::text::integer;
    if pos>95 or (pieces and pos>=0 and pos=any(result)) then
      raise exception 'LINK_TABLE_INPUT: 人物不能重疊，物件須在地圖內'; end if;
    result:=array_append(result,pos);
  end loop;
  return to_jsonb(result);
end $$;

create or replace function warmth_table_private.atlas_validate(g warmth_table_private.games,s jsonb,v jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare tiles text:=v->>'tiles'; known text:=v->>'seen'; positions jsonb; spots jsonb; n int; point int;
begin
  if v-array['scene','tiles','seen','actors','spots','confirm']<>'{}'::jsonb
    or jsonb_typeof(v->'tiles') is distinct from 'string'
    or jsonb_typeof(v->'seen') is distinct from 'string'
    or tiles !~ '^[pxwbr]{96}$' or known !~ '^[01]{96}$'
    or length(translate(tiles,'xw',''))<8 then
    raise exception 'LINK_TABLE_INPUT: 地形不完整或可站立的格子不足八格'; end if;
  select count(*) into n from jsonb_array_elements(g.story->'npcs') where s->'npcs' ? (value->>'id');
  positions:=warmth_table_private.atlas_indices(v->'actors',n,true);
  spots:=warmth_table_private.atlas_indices(v->'spots',jsonb_array_length(s->'spots'),false);
  for point in select value::int from jsonb_array_elements_text(positions||spots) loop
    if point>=0 and substr(tiles,point+1,1) in ('x','w') then
      raise exception 'LINK_TABLE_INPUT: 請把人物和調查點放在能通行的格子'; end if;
  end loop;
  return jsonb_build_object('tiles',tiles,'seen',known,'actors',positions,'spots',spots);
end $$;

-- The row is already locked by the campaign action. Preserve positions on
-- entry unless the destination is blocked. In that case find the nearest
-- free passable square, with deterministic seat and reading-order tie breaks.
create or replace function warmth_table_private.atlas_arrive()
returns trigger language plpgsql set search_path='' as $$
declare
  chart jsonb:=new.charts->new.scene; tiles text; known text; p record;
  origin int; dest int; cell int; marker integer;
begin
  if chart is null or new.phase not in ('active','paused') then return new; end if;
  tiles:=chart->>'tiles';known:=chart->>'seen';
  for p in select seat,x,y from warmth_table_private.pawns where game=new.id order by seat loop
    origin:=p.y*12+p.x;
    if substr(tiles,origin+1,1) in ('x','w') then
      if old.phase<>'lobby' and old.scene=new.scene and old.charts is distinct from new.charts then
        raise exception 'LINK_TABLE_RULE: 地形不能蓋住已在場的角色'; end if;
      select n into dest from generate_series(0,95) n where substr(tiles,n+1,1) not in ('x','w')
        and not exists(select 1 from warmth_table_private.pawns where game=new.id and x=n%12 and y=n/12)
        order by abs(n%12-p.x)+abs(n/12-p.y),n limit 1;
      if dest is null then raise exception 'LINK_TABLE_RULE: 沒有可用的入場位置'; end if;
      update warmth_table_private.pawns set x=dest%12,y=dest/12 where game=new.id and seat=p.seat;
      origin:=dest;
    end if;
    foreach cell in array array[origin,origin-1,origin+1,origin-12,origin+12] loop
      if cell between 0 and 95 and abs(origin%12-cell%12)+abs(origin/12-cell/12)<=1 then
        known:=overlay(known placing '1' from cell+1 for 1);
      end if;
    end loop;
  end loop;
  if known is distinct from chart->>'seen' then
    new.charts:=jsonb_set(new.charts,array[new.scene,'seen'],to_jsonb(known),false);
  end if;
  if new.board ? 'marker' then
    marker:=(new.board#>>'{marker,x}')::int+12*(new.board#>>'{marker,y}')::int;
    if substr(known,marker+1,1)<>'1' then new.board:=new.board-'marker'; end if;
  end if;
  return new;
end $$;
drop trigger if exists warmth_table_atlas_arrive on warmth_table_private.games;
create trigger warmth_table_atlas_arrive before update of rev,charts on warmth_table_private.games
for each row when (new.charts<>'{}'::jsonb) execute function warmth_table_private.atlas_arrive();

-- All moves use the same four-point allowance as the base game. A rough
-- tile costs two points. Neither the requested path nor a client score is trusted.
create or replace function warmth_table_private.atlas_cost(g warmth_table_private.games,src integer,dst integer)
returns integer language sql stable set search_path='' as $$
  with recursive land as (
    select n as cell,case substr(g.charts->g.scene->>'tiles',n+1,1) when 'r' then 2 else 1 end as weight
    from generate_series(0,95) n where substr(g.charts->g.scene->>'seen',n+1,1)='1'
      and substr(g.charts->g.scene->>'tiles',n+1,1) in ('p','b','r')
      and not exists (select 1 from warmth_table_private.pawns where game=g.id and x=n%12 and y=n/12)
  ), reach(cell,cost) as (
    select src,0
    union
    select l.cell,r.cost+l.weight from reach r join land l
      on abs(l.cell%12-r.cell%12)+abs(l.cell/12-r.cell/12)=1
    where r.cost+l.weight<=4
  )
  select min(cost) from reach where cell=dst and cost>0
$$;

-- Build one public projection. Unmapped points remain freely available.
-- Hidden terrain, private coordinates, inactive scenes and raw masks never
-- enter a public snapshot, journal or AI player projection.
create or replace function warmth_table_private.atlas_public(data jsonb,chart jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
  shown text:=''; seen text:=chart->>'seen'; tiles text:=chart->>'tiles'; actor jsonb; info jsonb;
  actors jsonb:='[]'; people jsonb:='[]'; visible jsonb:='[]'; idx int:=0; cell int; i int;
begin
  if chart is null then return data; end if;
  for i in 1..96 loop
    shown:=shown||case when substr(seen,i,1)='1' then substr(tiles,i,1) else '?' end;
  end loop;
  for actor in select value from jsonb_array_elements(chart->'actors') loop
    cell:=actor::text::int;
    if cell=-1 or substr(seen,cell+1,1)='1' then
      if cell>=0 then
        actors:=actors||jsonb_build_object('i',jsonb_array_length(people),'cell',cell);
      end if;
      people:=people||(data#>'{scene,npcs}'->idx);
    end if;
    idx:=idx+1;
  end loop;
  for info in select value from jsonb_array_elements(data#>'{scene,spots}') loop
    cell:=(chart->'spots'->>((info->>'i')::int))::int;
    if cell=-1 then
      visible:=visible||(info-'at');
    elsif cell>=0 and substr(seen,cell+1,1)='1' then
      -- Legacy readers use 1000 x 600 normalized positions.
      visible:=visible||(info||jsonb_build_object('at',jsonb_build_array((cell%12*1000+500)/12,cell/12*75+37)));
    end if;
  end loop;
  data:=jsonb_set(data,'{scene,npcs}',people);
  data:=jsonb_set(data,'{scene,spots}',visible);
  return jsonb_set(data,'{board,atlas}',jsonb_build_object('tiles',shown,'actors',actors));
end $$;

-- Keep the original entry point and return fields for all existing readers.
create or replace function warmth_table_private.stage(g warmth_table_private.games)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare s jsonb; data jsonb; spots jsonb:='[]'; exits jsonb:='[]'; finales jsonb:='[]';
        npcs jsonb:='[]'; visible jsonb:='[]'; item jsonb; i int; key text; label text; ending jsonb;
begin
  data:=jsonb_build_object('title',g.title,'rules',g.rules,'phase',g.phase,'rev',g.rev,'round',g.round_no,
    'chapter',g.chapter,'turn',g.turn_no,'atlasVersion',1,'module',g.story->>'title','hook',g.story->>'hook');
  if g.phase='lobby' then return data; end if;
  s:=warmth_table_private.node(g);
  i:=0;
  for item in select value from jsonb_array_elements(s->'spots') loop
    spots:=spots||jsonb_build_object('i',i,'label',item->>'label','at',item->'at','attr',item#>>'{check,attr}',
      'used',(g.scene||':'||i::text)=any(g.spent));
    i:=i+1;
  end loop;
  i:=0;
  for item in select value from jsonb_array_elements(s->'exits') loop
    if not ((item->>'to')=any(g.lost)) then
      exits:=exits||jsonb_build_object('i',i,'label',item->>'label',
        'ready',not exists(select from jsonb_array_elements_text(item->'need') v where not (v=any(g.revealed))));
    end if;
    i:=i+1;
  end loop;
  i:=0;
  for item in select value from jsonb_array_elements(s->'finale') loop
    finales:=finales||jsonb_build_object('i',i,'label',item->>'label',
      'ready',not exists(select from jsonb_array_elements_text(item->'need') v where not (v=any(g.revealed))));
    i:=i+1;
  end loop;
  for item in select value from jsonb_array_elements(g.story->'npcs') where s->'npcs' ? (value->>'id') loop
    npcs:=npcs||jsonb_build_object('name',item->>'name','role',item->>'role','look',item->>'look');
  end loop;
  foreach key in array g.revealed loop
    select value into item from jsonb_array_elements(g.story->'clues') where value->>'id'=key;
    if found then visible:=visible||jsonb_build_object('name',item->>'name','text',item->>'text'); end if;
  end loop;
  if g.ending is not null then
    select jsonb_build_object('name',value->>'name','text',value->>'text') into ending
      from jsonb_array_elements(g.story->'endings') where value->>'id'=g.ending;
  end if;
  return warmth_table_private.atlas_public(data||jsonb_build_object('scene',jsonb_build_object('name',s->>'name','read',s->>'read',
    'spots',spots,'npcs',npcs,'exits',exits,'finales',finales),
    'clues',visible,'board',g.board,'ending',ending),g.charts->g.scene);
end $$;

create or replace function public.warmth_link_table_director(p_game uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g warmth_table_private.games;
begin
  g:=warmth_table_private.require_member(p_game,public.warmth_link__me(),true);
  return jsonb_build_object('game',g.id,'rev',g.rev,'story',g.story,'scene',g.scene,'revealed',g.revealed,'charts',g.charts,'atlasVersion',1);
end $$;

-- Keep the battle rules, movement receipt, seat/turn checks and numeric
-- updates in one place. The former RPC is now reachable only from this gate.
do $move$
begin
  if to_regprocedure('warmth_table_private.warmth_link_table_change(uuid,bigint,uuid,text,jsonb)') is null then
    alter function public.warmth_link_table_change(uuid,bigint,uuid,text,jsonb)
      set schema warmth_table_private;
  end if;
end $move$;
revoke all on function warmth_table_private.warmth_link_table_change(uuid,bigint,uuid,text,jsonb)
  from public,anon,authenticated,service_role;

create or replace function public.warmth_link_table_change(
  p_game uuid,p_rev bigint,p_nonce uuid,p_action text,p_body jsonb default '{}')
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  g warmth_table_private.games; pawn warmth_table_private.pawns;
  sig bytea; prior jsonb; scene_id text; item jsonb; chart jsonb; idx int; slot int; dest int; origin int;
begin
  if p_action not in ('chart','move','spot','marker','npc') or p_action is null then
    return warmth_table_private.warmth_link_table_change(p_game,p_rev,p_nonce,p_action,p_body);
  end if;
  if p_game is null or p_rev is null or jsonb_typeof(p_body) is distinct from 'object'
      or octet_length(p_body::text)>10240 then raise exception 'LINK_TABLE_INPUT: 操作格式無效'; end if;
  sig:=sha256(convert_to(jsonb_build_array('change',p_game,p_rev,p_action,p_body)::text,'UTF8'));
  prior:=warmth_table_private.receipt(who,p_nonce,sig);
  if prior is not null then return prior; end if;
  select * into g from warmth_table_private.games where id=p_game for update;
  if not found or not warmth_table_private.ok_member(p_game,who,g.gm) then
    raise exception 'LINK_TABLE_ACCESS: 無權讀取這場戰役或成員資格已變動'; end if;
  if p_rev<>g.rev then raise exception 'LINK_TABLE_STALE: 戰役已變動，請核對最新進度再操作'; end if;
  if p_action='chart' then
    if g.gm<>who then raise exception 'LINK_TABLE_HOST: 只有主持人能調整戰術地圖'; end if;
    if g.phase='finished' then raise exception 'LINK_TABLE_PHASE: 已結團，紀錄已封存'; end if;
    if p_body->'confirm' is distinct from 'true'::jsonb or jsonb_typeof(p_body->'scene') is distinct from 'string' then
      raise exception 'LINK_TABLE_INPUT: 請先確認場景與地圖'; end if;
    scene_id:=p_body->>'scene';
    select value into item from jsonb_array_elements(g.story->'scenes') where value->>'id'=scene_id;
    if not found then raise exception 'LINK_TABLE_INPUT: 找不到這一幕'; end if;
    perform public.warmth_link__hit(who,'table_changes',90,'1 minute','操作過於頻繁，請稍後再試');
    if p_body ? 'reset' then
      if p_body->'reset' is distinct from 'true'::jsonb or p_body-array['scene','reset','confirm']<>'{}' or
         not (g.charts ? scene_id) then raise exception 'LINK_TABLE_INPUT: 請確認要還原的地圖'; end if;
      g.charts:=g.charts-scene_id;
    else
      chart:=warmth_table_private.atlas_validate(g,item,p_body);
      g.charts:=jsonb_set(g.charts,array[scene_id],chart);
    end if;
    update warmth_table_private.games set rev=rev+1,updated_at=clock_timestamp(),charts=g.charts
      where id=p_game returning * into g;
    -- No scene identifier, lengths, mask, future destination or host data in the journal.
    return warmth_table_private.commit_action(g,who,p_nonce,sig,'chart','{}'::jsonb);
  end if;

  chart:=g.charts->g.scene;
  if chart is not null and g.phase='active' then
    if p_action='npc' then
      -- The speaking index is in the public, filtered list, exactly as it
      -- appears to both old and current hosts. Never index a hidden speaker.
      if who<>g.gm then raise exception 'LINK_TABLE_HOST: 只有主持人能操作人物'; end if;
      if p_body-array['i','text']<>'{}' then raise exception 'LINK_TABLE_INPUT: 無效人物操作'; end if;
      idx:=warmth_table_private.num(p_body,'i',0,15);
      item:=warmth_table_private.stage(g)#>'{scene,npcs}'->idx;
      if item is null then raise exception 'LINK_TABLE_INPUT: 找不到這名在場人物'; end if;
      item:=jsonb_build_object('name',item->>'name','text',warmth_table_private.txt(p_body->'text',1500,true));
      perform public.warmth_link__hit(who,'table_changes',90,'1 minute','操作過於頻繁，請稍後再試');
      update warmth_table_private.games set rev=rev+1,updated_at=clock_timestamp() where id=p_game returning * into g;
      return warmth_table_private.commit_action(g,who,p_nonce,sig,'npc',item,warmth_table_private.can_model(g.id,g.gm));
    elsif p_action='marker' then
      if who<>g.gm then raise exception 'LINK_TABLE_HOST: 只有主持人能放置標記'; end if;
      dest:=warmth_table_private.num(p_body,'x',0,11)+12*warmth_table_private.num(p_body,'y',0,7);
      if substr(chart->>'seen',dest+1,1)<>'1' then
        raise exception 'LINK_TABLE_RULE: 這格尚未探索'; end if;
    else
      slot:=warmth_table_private.num(p_body,'seat',1,8);
      select * into pawn from warmth_table_private.pawns where game=p_game and seat=slot;
      if not found or pawn.owner<>who then raise exception 'LINK_TABLE_SEAT: 只能操作自己的角色'; end if;
      if slot is distinct from g.turn_no then raise exception 'LINK_TABLE_TURN: 還沒有輪到這個角色'; end if;
      origin:=pawn.y*12+pawn.x;
      if p_action='move' then
        dest:=warmth_table_private.num(p_body,'x',0,11)+12*warmth_table_private.num(p_body,'y',0,7);
        if warmth_table_private.atlas_cost(g,origin,dest) is null then
          raise exception 'LINK_TABLE_MOVE: 請在已探索的路上移動，最遠四點'; end if;
      else
        idx:=warmth_table_private.num(p_body,'i',0,11);
        dest:=(chart->'spots'->>idx)::int;
        if dest is null or (dest>=0 and (substr(chart->>'seen',dest+1,1)<>'1'
          or abs(pawn.x-dest%12)+abs(pawn.y-dest/12)>1)) then
          raise exception 'LINK_TABLE_RULE: 只能調查附近已探索的地點'; end if;
      end if;
    end if;
  end if;
  return warmth_table_private.warmth_link_table_change(p_game,p_rev,p_nonce,p_action,p_body);
end $$;

revoke all on function
  warmth_table_private.atlas_indices(jsonb,integer,boolean),
  warmth_table_private.atlas_validate(warmth_table_private.games,jsonb,jsonb),
  warmth_table_private.atlas_arrive(),
  warmth_table_private.atlas_cost(warmth_table_private.games,integer,integer),
  warmth_table_private.atlas_public(jsonb,jsonb),
  warmth_table_private.stage(warmth_table_private.games),
  public.warmth_link_table_director(uuid),
  public.warmth_link_table_change(uuid,bigint,uuid,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_table_director(uuid),
  public.warmth_link_table_change(uuid,bigint,uuid,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;

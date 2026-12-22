-- Group scheduling shares a room, its membership and the existing per-user
-- realtime channel. Poll titles and votes never enter the chat transcript.
-- Depends on 20270104_warmth_link and 20270109_warmth_friends.
begin;
set local lock_timeout = '3s';

create table if not exists public.warmth_group_plans (
  id uuid primary key,
  room_id uuid not null,
  creator uuid not null,
  title text not null check (char_length(title) between 1 and 40),
  starts bigint[] not null check (cardinality(starts) between 2 and 6),
  minutes integer not null check (minutes in (15,30,45,60,90,120,150,180)),
  chosen smallint check (chosen between 1 and cardinality(starts)),
  cancelled boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  ends_ms bigint not null,
  unique(room_id,id),
  foreign key (room_id,creator) references public.warmth_link_members(room_id,user_id) on delete cascade
);
create index if not exists warmth_group_plans_room_end on public.warmth_group_plans(room_id,ends_ms);

-- One seat per eligible human present at creation. Deleting a membership
-- removes that person's seat even if the same account later rejoins.
create table if not exists public.warmth_group_plan_seats (
  plan_id uuid not null,
  room_id uuid not null,
  pid uuid not null,
  vote integer not null default 0 check (vote>=0),
  marker uuid not null default gen_random_uuid(),
  choices integer[] check (cardinality(choices)<=6),
  primary key (plan_id,pid),
  foreign key (room_id,plan_id) references public.warmth_group_plans(room_id,id) on delete cascade,
  foreign key (room_id,pid) references public.warmth_link_members(room_id,user_id) on delete cascade
);
create index if not exists warmth_group_plan_audience on public.warmth_group_plan_seats(room_id,pid);
alter table public.warmth_group_plans enable row level security;
alter table public.warmth_group_plan_seats enable row level security;
revoke all on public.warmth_group_plans,public.warmth_group_plan_seats from public,anon,authenticated,service_role;

-- Existing group members need no new friend relationship. An explicit
-- restriction or block still takes priority, including after a poll starts.
create or replace function public.warmth_link__plan_pair(a uuid,b uuid) returns boolean
language sql stable set search_path = '' as $$
  select a=b or (
    not public.warmth_link__is_blocked(a,b)
    and not exists (
      select from public.warmth_link_friends f
      where ((f.user_id=a and f.friend_id=b) or (f.user_id=b and f.friend_id=a))
        and not (f.messages_on and f.invites_on)
    )
  )
$$;

create or replace function public.warmth_link__plan_view(
  plan public.warmth_group_plans, viewer uuid, group_owner uuid
) returns jsonb language sql stable set search_path = '' as $$
  with audience as materialized (
    select s.pid,s.vote,s.choices,s.marker
    from public.warmth_group_plan_seats s
    where s.plan_id=plan.id
      and public.warmth_link__plan_pair(s.pid,plan.creator)
      and public.warmth_link__plan_pair(s.pid,viewer)
  ), tally as (
    select count(*) as participants,count(choices) as replies,
      -- A change token for this view only. Authorization is always checked
      -- from the current room, seat and restrictions, never from the token.
      md5(plan.id::text||':'||coalesce(plan.chosen,0)::text||':'||
        string_agg(marker::text,',' order by marker)) as version
    from audience
  )
  select jsonb_build_object(
    'id',plan.id,'title',plan.title,'minutes',plan.minutes,'starts',plan.starts,
    'organizer',coalesce(nullif(m.nick,''),p.nickname),
    'mine',plan.creator=viewer,'canCancel',plan.creator=viewer or group_owner=viewer,
    'chosen',plan.chosen,'ends',plan.ends_ms,
    'version',tally.version,'audience',tally.participants,'responses',tally.replies,
    'vote',self.vote,'choices',self.choices,
    'counts',array(select (select count(*) from audience a where i=any(a.choices))
      from generate_subscripts(plan.starts,1) i order by i)
  )
  from tally cross join audience self
    join public.warmth_link_members m on m.room_id=plan.room_id and m.user_id=plan.creator
    join public.warmth_link_profiles p on p.id=m.user_id
  where self.pid=viewer and not plan.cancelled
$$;

-- All mutations serialize on the existing room row, as do membership
-- changes. Two different people can submit concurrently. A second device
-- of the same person must supply that person's latest ballot revision.
create or replace function public.warmth_link_plans(
  p_room uuid,p_action text default 'list',p_input jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid:=public.warmth_link__me();
  r public.warmth_link_rooms;
  plan public.warmth_group_plans;
  seat public.warmth_group_plan_seats;
  audience uuid[];
  notify_ids uuid[];
  version text;
  now_ms bigint;
  action_id uuid;
  summary jsonb;
  result jsonb;
  changed boolean:=false;
  name text;
  minutes_in integer;
  starts_in bigint[];
  picks integer[];
  slot integer;
  expected integer;
  k integer;
begin
  if p_action is null or p_action not in ('counts','list','create','vote','withdraw','confirm','cancel')
     or jsonb_typeof(p_input) is distinct from 'object' or octet_length(p_input::text)>1600 then
    raise exception 'LINK_BAD: 請重新開啟揪團';
  end if;
  perform public.warmth_link__member(p_room,me);
  if p_action in ('counts','list') then
    select * into r from public.warmth_link_rooms where id=p_room;
  else
    select * into r from public.warmth_link_rooms where id=p_room for update;
  end if;
  if r.kind is distinct from 'group' then raise exception 'LINK_FORBIDDEN: 只有真人群組能使用揪團'; end if;
  perform public.warmth_link__member(p_room,me);
  now_ms:=floor(extract(epoch from clock_timestamp())*1000);
  -- In the unopened room header only show how many polls need a reply.
  -- No titles, calendar times, ballots, or membership list here.
  if p_action='counts' then
    if p_input<>'{}'::jsonb then raise exception 'LINK_BAD: 請重新開啟揪團'; end if;
    select jsonb_build_object('room',p_room,'total',count(*),
        'pending',count(*) filter(where s.choices is null and e.chosen is null and e.starts[1]>now_ms))
      into result
      from public.warmth_group_plans e
      join public.warmth_group_plan_seats s on s.plan_id=e.id and s.pid=me
      where e.room_id=p_room and not e.cancelled and e.ends_ms>now_ms
        and public.warmth_link__plan_pair(e.creator,me);
    return result;
  end if;
  select array_agg(m.user_id order by m.user_id),
    md5(r.id::text||':'||r.rev::text||':'||string_agg(m.user_id::text||'@'||extract(epoch from m.joined_at)::text,',' order by m.user_id))
  into audience,version
  from public.warmth_link_members m
  where m.room_id=p_room and public.warmth_link__plan_pair(me,m.user_id);

  if p_action='list' then
    if p_input<>'{}'::jsonb then raise exception 'LINK_BAD: 讀取揪團不需要其他資料'; end if;
  else
    if coalesce(p_input->>'id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
      raise exception 'LINK_BAD: 活動編號不正確';
    end if;
    action_id:=(p_input->>'id')::uuid;
    select * into plan from public.warmth_group_plans where room_id=p_room and id=action_id for update;
  end if;

  if p_action='create' then
    if p_input-array['id','title','minutes','starts','audienceVersion']<>'{}'::jsonb
      or jsonb_typeof(p_input->'title') is distinct from 'string'
      or jsonb_typeof(p_input->'minutes') is distinct from 'number'
      or jsonb_typeof(p_input->'starts') is distinct from 'array'
      or jsonb_typeof(p_input->'audienceVersion') is distinct from 'string' then
      raise exception 'LINK_BAD: 請檢查揪團內容';
    end if;
    name:=btrim(p_input->>'title');
    if char_length(name) not between 1 and 40 or name !~ U&'[^[:space:]\00A0\1680\2000-\200A\202F\205F\3000]'
      or name ~ U&'[[:cntrl:]\200B-\200F\2028-\202E\2060-\2069\FEFF]' then
      raise exception 'LINK_BAD: 請輸入四十字以內的單行活動名稱';
    end if;
    perform public.warmth_link__safe(name);
    if (p_input->>'minutes') not in ('15','30','45','60','90','120','150','180')
      or jsonb_array_length(p_input->'starts') not between 2 and 6 then
      raise exception 'LINK_BAD: 請選擇活動長度與二到六個時段';
    end if;
    minutes_in:=(p_input->>'minutes')::integer;
    starts_in:='{}';
    for k in 0..jsonb_array_length(p_input->'starts')-1 loop
      if jsonb_typeof(p_input->'starts'->k)<>'number' or p_input->'starts'->>k !~ '^[0-9]{13}$' then
        raise exception 'LINK_BAD: 時段格式不正確';
      end if;
      starts_in:=array_append(starts_in,(p_input->'starts'->>k)::bigint);
      if starts_in[k+1]%300000<>0 or (k>0 and starts_in[k+1]<=starts_in[k]) then
        raise exception 'LINK_BAD: 時段請依時間排列，每五分鐘一格，不可重複';
      end if;
    end loop;
    if plan.id is not null then
      if plan.creator<>me or plan.cancelled or plan.ends_ms<=now_ms or plan.title<>name
        or plan.starts<>starts_in or plan.minutes<>minutes_in then
        raise exception 'LINK_STALE: 請重新整理揪團清單';
      end if;
    else
      if (p_input->>'audienceVersion') is distinct from version then
        raise exception 'LINK_STALE: 成員已變更，請重新核對';
      end if;
      if cardinality(audience)<2 then raise exception 'LINK_FORBIDDEN: 需要其他可以一起參加的成員'; end if;
      if starts_in[1]<now_ms+300000 or starts_in[cardinality(starts_in)]>now_ms+7776000000 then
        raise exception 'LINK_BAD: 請選五分鐘後到九十天內的時間';
      end if;
      perform public.warmth_link__hit(me,'plans_new',10,interval '1 day','一天最多發起十次揪團');
      delete from public.warmth_group_plans where room_id=p_room and ends_ms<now_ms-604800000;
      if (select count(*) from public.warmth_group_plans where room_id=p_room and ends_ms>now_ms and not cancelled)>=24
        or (select count(*) from public.warmth_group_plans where room_id=p_room and creator=me and chosen is null
             and not cancelled and ends_ms>now_ms)>=4 then
        raise exception 'LINK_LIMIT: 同一人最多四場待決定，每群最多二十四場進行中';
      end if;
      insert into public.warmth_group_plans(id,room_id,creator,title,starts,minutes,ends_ms)
      values(action_id,p_room,me,name,starts_in,minutes_in,starts_in[cardinality(starts_in)]+60000*minutes_in)
      on conflict do nothing returning * into plan;
      if not found then raise exception 'LINK_STALE: 請重新核對此場活動'; end if;
      insert into public.warmth_group_plan_seats(plan_id,room_id,pid)
        select action_id,p_room,id from unnest(audience) id;
      changed:=true;
    end if;
  elsif p_action<>'list' then
    select * into seat from public.warmth_group_plan_seats where room_id=p_room and pid=me and plan_id=action_id for update;
    if seat.pid is null or plan.id is null or not public.warmth_link__plan_pair(me,plan.creator) then
      raise exception 'LINK_FORBIDDEN: 目前無法參加這場揪團';
    end if;
    if plan.cancelled and p_action<>'cancel' or not plan.cancelled and plan.ends_ms<=now_ms then
      raise exception 'LINK_GONE: 這場活動已經結束或取消';
    end if;

    if p_action in ('vote','withdraw') then
      if p_input-array['id','vote','choices']<>'{}'::jsonb
        or jsonb_typeof(p_input->'vote') is distinct from 'number' or p_input->>'vote' !~ '^[0-9]{1,9}$'
        or (p_action='withdraw' and p_input?'choices') then
        raise exception 'LINK_BAD: 請重新讀取自己的選擇';
      end if;
      expected:=(p_input->>'vote')::integer;
      if p_action='vote' then
        if jsonb_typeof(p_input->'choices') is distinct from 'array' then
          raise exception 'LINK_BAD: 請重新選擇時段';
        end if;
        if jsonb_array_length(p_input->'choices')>cardinality(plan.starts)
          or exists(select from jsonb_array_elements(p_input->'choices') j where j::text !~ '^[1-6]$') then
          raise exception 'LINK_BAD: 只能勾選列出的時段';
        end if;
        picks:=array(select distinct n::integer from jsonb_array_elements_text(p_input->'choices') n order by 1);
        if cardinality(picks)<>jsonb_array_length(p_input->'choices') or picks[cardinality(picks)]>cardinality(plan.starts) then
          raise exception 'LINK_BAD: 請檢查是否有重複或無效的時段';
        end if;
      end if;
      if seat.vote<>expected and not (seat.vote=expected+1 and seat.choices is not distinct from picks) then
        raise exception 'LINK_STALE: 你在其他裝置改過投票，請重新核對';
      end if;
      if seat.choices is distinct from picks then
        if p_action='vote' and (plan.chosen is not null or now_ms>=plan.starts[1]) then
          raise exception 'LINK_GONE: 投票已截止，請看最新結果';
        end if;
        perform public.warmth_link__hit(me,'plans_vote',30,interval '5 minutes','修改太頻繁，請稍後再試');
        update public.warmth_group_plan_seats set vote=vote+1,choices=picks,marker=gen_random_uuid() where plan_id=action_id and pid=me;
        changed:=true;
      end if;
    else
      if plan.creator<>me and not (p_action='cancel' and r.owner_id is not distinct from me) then
        raise exception 'LINK_FORBIDDEN: 只有發起人能敲定時間，群主可取消';
      end if;
      if p_input-array['id','version','slot']<>'{}'::jsonb
        or jsonb_typeof(p_input->'version') is distinct from 'string'
        or (p_action='cancel' and p_input?'slot') then
        raise exception 'LINK_BAD: 請先核對投票結果';
      end if;
      if p_action='confirm' then
        if jsonb_typeof(p_input->'slot') is distinct from 'number' or p_input->>'slot' !~ '^[1-6]$' then
          raise exception 'LINK_BAD: 請先選擇時間';
        end if;
        slot:=(p_input->>'slot')::integer;
        if slot>cardinality(plan.starts) then raise exception 'LINK_BAD: 時段不存在'; end if;
      end if;
      if not plan.cancelled and (p_action='cancel' or plan.chosen is distinct from slot) then
        summary:=public.warmth_link__plan_view(plan,me,r.owner_id);
        if summary is null or summary->>'version' is distinct from p_input->>'version' then
          raise exception 'LINK_STALE: 投票結果已改變，請重新核對';
        end if;
        if p_action='confirm' then
          if plan.chosen is not null or plan.starts[slot]<=now_ms then
            raise exception 'LINK_GONE: 已經敲定時間或時段已過';
          end if;
          if coalesce((summary->'counts'->>(slot-1))::integer,0)=0 then
            raise exception 'LINK_BAD: 請選有成員能參加的時段';
          end if;
          update public.warmth_group_plans set chosen=slot,ends_ms=starts[slot]+minutes*60000 where id=action_id;
        else
          update public.warmth_group_plans set cancelled=true,ends_ms=now_ms where id=action_id;
          update public.warmth_group_plan_seats set choices=null where plan_id=action_id;
        end if;
        changed:=true;
      end if;
    end if;
  end if;

  if changed then
    select array_agg(s.pid) into notify_ids from public.warmth_group_plan_seats s
      where s.plan_id=action_id and s.pid=any(audience)
        and public.warmth_link__plan_pair(plan.creator,s.pid);
    perform public.warmth_link__wake(notify_ids,'plans');
  end if;
  -- Return a fresh view, never a cached result from a previous identity.
  select coalesce(jsonb_agg(v.info order by v.created_at desc,v.id) filter (where v.info is not null),'[]'::jsonb)
    into result from (
      select e.created_at,e.id,public.warmth_link__plan_view(e,me,r.owner_id) as info
      from public.warmth_group_plans e
      join public.warmth_group_plan_seats s on s.plan_id=e.id and s.pid=me
      where e.room_id=p_room and not e.cancelled and e.ends_ms>now_ms
    ) v;
  return jsonb_build_object('room',r.id,'now',now_ms,'audienceVersion',version,
    'audience',cardinality(audience),'items',result,'changed',changed);
end $$;

revoke all on function public.warmth_link__plan_pair(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.warmth_link__plan_view(public.warmth_group_plans,uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.warmth_link_plans(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_plans(uuid,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;

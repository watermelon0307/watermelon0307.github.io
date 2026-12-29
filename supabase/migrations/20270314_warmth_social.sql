-- WARMTH SOCIAL. Requires warmth_link and warmth_friends.
-- The pair must be mutual friends. Both opt in before either can post.
-- Neither the feed nor any AI, search or Realtime payload receives the content.
begin;
set local lock_timeout = '3s';

create table if not exists public.warmth_social_spaces(
  a uuid not null, b uuid not null, check (a<b), primary key(a,b),
  space_id uuid not null unique default gen_random_uuid(),
  version uuid not null default gen_random_uuid(),
  a_ok boolean not null default false, b_ok boolean not null default false,
  foreign key(a,b) references public.warmth_link_friends(user_id,friend_id) on delete cascade,
  foreign key(b,a) references public.warmth_link_friends(user_id,friend_id) on delete cascade
);
create table if not exists public.warmth_social_items(
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.warmth_social_spaces(space_id) on delete cascade,
  author uuid not null references public.warmth_link_profiles(id) on delete cascade,
  kind text not null check (kind in ('todo','note','diary','event','favorite')),
  body text not null check (length(body) between 1 and 500),
  event_day date, done boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  check ((kind='event') = (event_day is not null)),
  check (kind='todo' or not done)
);
create index if not exists warmth_social_spaces_reverse on public.warmth_social_spaces(b,a);
create index if not exists warmth_social_items_recent on public.warmth_social_items(space_id,created_at desc);
alter table public.warmth_social_spaces enable row level security;
alter table public.warmth_social_items enable row level security;
revoke all on public.warmth_social_spaces, public.warmth_social_items from public,anon,authenticated,service_role;

create or replace function public.warmth_link_social_space(
  p_friend uuid, p_action text default 'view', p_version uuid default null,
  p_item uuid default null, p_kind text default null, p_body text default null,
  p_day date default null
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid:=public.warmth_link__me();
  lo uuid:=least(me,p_friend);
  hi uuid:=greatest(me,p_friend);
  space public.warmth_social_spaces%rowtype;
  permitted boolean;
  v_body text:=btrim(p_body);
  items jsonb:='[]';
begin
  if p_friend is null or me=p_friend or p_action is null or
     p_action not in ('view','join','leave','add','toggle','remove') then
    raise exception 'LINK_BAD: 請確認操作';
  end if;
  -- Same lock order from either end, including the very first opt-in.
  perform 1 from public.warmth_link_friends
    where (user_id,friend_id) in ((lo,hi),(hi,lo)) order by user_id for update;
  select count(*)=2 and bool_and(messages_on and invites_on) into permitted
    from public.warmth_link_friends where (user_id,friend_id) in ((lo,hi),(hi,lo));
  select * into space from public.warmth_social_spaces where a=lo and b=hi for update;
  -- Withdrawal is always possible, including after restricting interaction.
  if p_action='leave' then
    delete from public.warmth_social_spaces where a=lo and b=hi and version=p_version;
    if not found then raise exception 'LINK_GONE: 空間已更新，請重新開啟'; end if;
    perform public.warmth_link__wake(array[lo,hi],'social');
    return jsonb_build_object('closed',true);
  end if;
  if not permitted or public.warmth_link__is_blocked(lo,hi)
     or public.warmth_link__minor(lo) is distinct from public.warmth_link__minor(hi) then
    if p_action='view' and space.space_id is not null then
      return jsonb_build_object('restricted',true,'version',space.version);
    end if;
    raise exception 'LINK_FORBIDDEN: 目前的好友關係或隱私設定不允許開啟空間';
  end if;
  -- The prior version is only a cache hint. Re-check access above on every view.
  if p_action='view' and space.version=p_version then
    return jsonb_build_object('unchanged',true);
  end if;
  if p_action<>'view' then
    if p_version is distinct from space.version then
      raise exception 'LINK_GONE: 空間已更新，請重新開啟';
    end if;
    if p_action='join' then
      perform public.warmth_link__hit(me,'social-join',20,interval '1 day','今天已達空間邀請上限');
      insert into public.warmth_social_spaces as s(a,b,a_ok,b_ok) values(lo,hi,me=lo,me=hi)
        on conflict(a,b) do update set a_ok=s.a_ok or excluded.a_ok,b_ok=s.b_ok or excluded.b_ok;
    else
      if not coalesce(space.a_ok and space.b_ok,false) then
        raise exception 'LINK_FORBIDDEN: 需要雙方同意才能分享內容';
      end if;
      perform public.warmth_link__hit(me,'social-item',30,interval '1 minute','操作太頻繁，請稍候');
      if p_action='add' then
        if p_kind is null or p_kind not in ('todo','note','diary','event','favorite')
           or v_body is null or length(v_body) not between 1 and 500 or v_body !~ '[^[:space:]]'
           or (p_kind='event')<>(p_day is not null) or (p_day is not null and p_day not between date '0001-01-01' and date '9999-12-31') then
          raise exception 'LINK_BAD: 請確認分享類型、內容與日期';
        end if;
        perform public.warmth_link__safe(v_body);
        if (select count(*) from public.warmth_social_items where space_id=space.space_id)>=200 then
          raise exception 'LINK_LIMIT: 空間已有 200 筆紀錄，請先整理';
        end if;
        insert into public.warmth_social_items(space_id,author,kind,body,event_day)
          values(space.space_id,me,p_kind,v_body,p_day);
      elsif p_action='toggle' then
        update public.warmth_social_items set done=not done
          where space_id=space.space_id and id=p_item and kind='todo';
        if not found then raise exception 'LINK_GONE: 找不到這項待辦'; end if;
      else
        delete from public.warmth_social_items
          where space_id=space.space_id and id=p_item and author=me;
        if not found then raise exception 'LINK_FORBIDDEN: 只能刪除自己分享的內容'; end if;
      end if;
    end if;
    update public.warmth_social_spaces set version=gen_random_uuid() where a=lo and b=hi returning * into space;
    perform public.warmth_link__wake(array[lo,hi],'social');
  end if;
  if space.a_ok and space.b_ok then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',id,'mine',author=me,'text',body,'kind',kind,'date',event_day,'done',done,'at',created_at
    ) order by created_at desc,id),'[]'::jsonb) into items
    from public.warmth_social_items where space_id=space.space_id;
  end if;
  return jsonb_build_object('version',space.version,
    'mine',coalesce(case when me=lo then space.a_ok else space.b_ok end,false),
    'theirs',coalesce(case when me=hi then space.a_ok else space.b_ok end,false),'items',items);
end
$$;
revoke all on function public.warmth_link_social_space(uuid,text,uuid,uuid,text,text,date) from public,anon,service_role;
grant execute on function public.warmth_link_social_space(uuid,text,uuid,uuid,text,text,date) to authenticated;

-- Optional private directory snapshot. The account owns the group order.
-- Keep membership on the friendship edge so removing a friend also erases
-- membership and stars, even if that profile later becomes a friend again.
create table if not exists public.warmth_social_directories(
  owner_id uuid primary key references public.warmth_link_profiles on delete cascade,
  version uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default clock_timestamp(),
  groups text[] not null default '{}'
);
create table if not exists public.warmth_social_entries(
  owner_id uuid not null references public.warmth_social_directories on delete cascade,
  friend_id uuid not null,
  star integer,
  folders int[] not null,
  primary key(owner_id,friend_id),
  foreign key(owner_id,friend_id) references public.warmth_link_friends(user_id,friend_id) on delete cascade
);
alter table public.warmth_social_directories enable row level security;
alter table public.warmth_social_entries enable row level security;
revoke all on public.warmth_social_directories,public.warmth_social_entries from public,anon,authenticated,service_role;

create or replace function public.warmth_link_social_directory(
 p_action text default 'view', p_version uuid default null,
 p_groups jsonb default null, p_stars uuid[] default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=public.warmth_link__me();
 saved public.warmth_social_directories%rowtype;
 labels text[];
 output jsonb;
 stars uuid[];
begin
 if p_action is null or p_action not in ('view','save','clear') then
   raise exception 'LINK_BAD: 請確認操作';
 end if;
 if p_action<>'view' then
   perform 1 from public.warmth_link_profiles where id=me for update;
 end if;
 select * into saved from public.warmth_social_directories where owner_id=me for share;
 if p_action<>'view' and p_version is distinct from saved.version then
   raise exception 'LINK_GONE: 其他裝置已更新分組，請重新核對';
 end if;
 if p_action='clear' then
   delete from public.warmth_social_directories where owner_id=me;
   return jsonb_build_object('cleared',true);
 elsif p_action='save' then
   perform public.warmth_link__hit(me,'social-directory',15,interval '1 minute','同步次數過多，請稍後再試');
   if jsonb_typeof(p_groups) is distinct from 'array' or octet_length(p_groups::text)>524288
     or p_stars is null or cardinality(p_stars)>200 or coalesce(array_ndims(p_stars),1)<>1
     or cardinality(p_stars)<>(select count(distinct x) from unnest(p_stars) x) then
     raise exception 'LINK_BAD: 請核對分組格式與大小';
   end if;
   if exists(select from jsonb_array_elements(p_groups) g
      where jsonb_typeof(g->'name') is distinct from 'string'
        or length(btrim(g->>'name')) not between 1 and 24
        or jsonb_typeof(g->'ids') is distinct from 'array') then
     raise exception 'LINK_BAD: 請核對分組名稱與名單';
   end if;
   labels:=array(select btrim(g->>'name') from jsonb_array_elements(p_groups) with ordinality as t(g,i) order by i);
   if cardinality(labels)<>(select count(distinct n) from unnest(labels) n) then
     raise exception 'LINK_BAD: 分組名稱重複';
   end if;
   insert into public.warmth_social_directories(owner_id,groups) values(me,labels)
     on conflict(owner_id) do update set groups=excluded.groups,version=gen_random_uuid(),updated_at=clock_timestamp()
     returning * into saved;
   delete from public.warmth_social_entries where owner_id=me;
   insert into public.warmth_social_entries(owner_id,friend_id,star,folders)
     with members as (
       select member::uuid as id,i::integer as pos from jsonb_array_elements(p_groups) with ordinality as t(g,i)
       cross join lateral jsonb_array_elements_text(g->'ids') as u(member)
       union all select unnest(p_stars),null
     )
     select me,id,array_position(p_stars,id),coalesce(array_agg(distinct pos order by pos) filter(where pos is not null),'{}'::integer[])
     from members group by id;
 end if;
 select coalesce(array_agg(friend_id order by star),'{}'::uuid[]) into stars
   from public.warmth_social_entries where owner_id=me and star is not null;
 with members as (
   select i,jsonb_agg(friend_id order by friend_id) as ids
   from public.warmth_social_entries cross join lateral unnest(folders) i where owner_id=me group by i
 )
 select coalesce(jsonb_agg(jsonb_build_object('name',label,'ids',coalesce(ids,'[]')) order by i),'[]') into output
   from unnest(saved.groups) with ordinality g(label,i) left join members using(i);
 return jsonb_build_object('version',saved.version,'updatedAt',saved.updated_at,'stars',stars,'groups',output);
exception when foreign_key_violation or invalid_text_representation or not_null_violation then
 raise exception 'LINK_BAD: 好友名單已改變，請重新整理';
end
$$;
revoke all on function public.warmth_link_social_directory(text,uuid,jsonb,uuid[]) from public,anon,service_role;
grant execute on function public.warmth_link_social_directory(text,uuid,jsonb,uuid[]) to authenticated;

-- Time-limited custom status. Store one grant per current friendship. Existing
-- privacy settings, online timeout and child protections always take priority.
create table if not exists public.warmth_social_status(
  owner_id uuid not null, viewer uuid not null,
  label text not null check (length(label) between 1 and 22),
  expires_at timestamptz not null,
  primary key(owner_id,viewer),
  foreign key(owner_id,viewer) references public.warmth_link_friends(user_id,friend_id) on delete cascade
);
create index if not exists warmth_social_status_viewer on public.warmth_social_status(viewer);
alter table public.warmth_social_status enable row level security;
revoke all on public.warmth_social_status from public,anon,authenticated,service_role;

create or replace function public.warmth_link__social_hide() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from public.warmth_social_status where owner_id=new.id;
  return new;
end
$$;
revoke all on function public.warmth_link__social_hide() from public,anon,authenticated,service_role;
create or replace trigger warmth_social_hidden after update of presence on public.warmth_link_profiles
  for each row when (new.presence='hidden') execute function public.warmth_link__social_hide();

create or replace function public.warmth_link_social_roster(
 p_action text default 'view', p_label text default null, p_minutes int default null, p_viewers uuid[] default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=public.warmth_link__me();
 hidden boolean;
 mine jsonb;
 statuses jsonb;
 pending jsonb;
 protected boolean:=public.warmth_link__minor(me);
begin
 if p_action is null or p_action not in ('view','set','clear') then raise exception 'LINK_BAD: 請確認操作'; end if;
 if p_action<>'view' then
   perform 1 from public.warmth_link_profiles where id=me for update;
 end if;
 select presence='hidden' or protected into hidden from public.warmth_link_profiles where id=me;
 if p_action='set' then
   if hidden then raise exception 'LINK_FORBIDDEN: 目前隱身，無法分享狀態'; end if;
   if p_minutes is null or p_minutes not in (30,60,240,480) or coalesce(cardinality(p_viewers),0) not between 1 and 200
      or p_label is null or length(btrim(p_label)) not between 1 and 22 or p_label ~ '[[:cntrl:]]' then
     raise exception 'LINK_BAD: 請確認狀態、對象與時間';
   end if;
   perform public.warmth_link__safe(p_label);
   if exists(select from unnest(p_viewers) v where v is null or not exists (
     select from public.warmth_link_friends f
     join public.warmth_link_friends other on other.user_id=f.friend_id and other.friend_id=f.user_id
     where f.user_id=me and f.friend_id=v and f.messages_on and other.messages_on
       and not public.warmth_link__is_blocked(me,v) and not public.warmth_link__minor(v)
   )) then
     raise exception 'LINK_BAD: 請重新核對好友與狀態分享權限';
   end if;
   perform public.warmth_link__hit(me,'social-status',10,interval '1 minute','更新狀態次數過多，請稍後再試');
   delete from public.warmth_social_status where owner_id=me;
   insert into public.warmth_social_status(owner_id,viewer,label,expires_at)
     select distinct me,id,btrim(p_label),now()+make_interval(mins=>p_minutes) from unnest(p_viewers) id;
 elsif p_action='clear' then
   delete from public.warmth_social_status where owner_id=me;
 end if;
 if not hidden then
   select jsonb_build_object('label',label,'until',expires_at,'viewers',array_agg(viewer))
     into mine from public.warmth_social_status where owner_id=me and expires_at>now()
     group by label,expires_at;
 end if;
 -- No last seen times, current activity or contacts outside the viewer's roster.
 with eligible as materialized (
   select f.friend_id as pid, f.invites_on and other.invites_on as can_invite,
          public.warmth_link__minor(f.friend_id) as is_minor
   from public.warmth_link_friends f
   join public.warmth_link_friends other on other.user_id=f.friend_id and other.friend_id=f.user_id
   where f.user_id=me and f.messages_on and other.messages_on
     and not public.warmth_link__is_blocked(me,f.friend_id)
 )
 select coalesce(jsonb_object_agg(e.pid,coalesce(s.label,case p.presence when 'online' then '在線' else '忙碌' end))
     filter(where p.presence<>'hidden' and p.active_at>now()-interval '65 seconds' and not e.is_minor and not protected),'{}'),
   coalesce(jsonb_agg(e.pid) filter(where e.can_invite and e.is_minor=protected and
     ((sp.a=me and not sp.a_ok and sp.b_ok) or (sp.b=me and not sp.b_ok and sp.a_ok))),'[]')
 into statuses,pending
 from eligible e join public.warmth_link_profiles p on p.id=e.pid
 left join public.warmth_social_status s on s.owner_id=e.pid and s.viewer=me and s.expires_at>now()
 left join public.warmth_social_spaces sp on sp.a=least(me,e.pid) and sp.b=greatest(me,e.pid);
 return jsonb_build_object('mine',mine,'statuses',statuses,'pending',pending);
exception when foreign_key_violation or not_null_violation then
 raise exception 'LINK_BAD: 請重新核對好友名單';
end
$$;
revoke all on function public.warmth_link_social_roster(text,text,int,uuid[]) from public,anon,service_role;
grant execute on function public.warmth_link_social_roster(text,text,int,uuid[]) to authenticated;
commit;

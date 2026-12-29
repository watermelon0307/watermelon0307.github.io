-- ANGEL.NET · ephemeral small audio stages. Only a verified voice permit
-- authorizes access. Room text is moderated separately from encrypted media.
begin;
set local lock_timeout='3s';

create table if not exists warmth_stars.stages (
  id uuid primary key default gen_random_uuid(),
  host uuid unique not null references public.warmth_link_profiles(id) on delete cascade,
  cohort uuid not null,
  channel uuid not null unique default gen_random_uuid(),
  world text not null references warmth_stars.planets(id) on delete cascade,
  title text not null,
  kind text not null check(kind in ('talk','radio','study','game','debate','language','trpg','blind','sing')),
  capacity smallint not null check(capacity in (6,8,12)),
  friends boolean not null default false,
  passhash text, focus_until timestamptz, topic_tag text,
  created timestamptz not null default clock_timestamp(),
  expires timestamptz not null default (clock_timestamp()+interval '60 minutes')
);
create index if not exists stages_scope on warmth_stars.stages(cohort,created desc);
create index if not exists stages_expiry on warmth_stars.stages(expires);
create table if not exists warmth_stars.audience (
  room uuid not null references warmth_stars.stages(id) on delete cascade,
  person uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  proof uuid not null,
  actor uuid unique not null default gen_random_uuid(),
  ticket uuid unique not null, pub text not null,
  position_ smallint check(position_ between 1 and 12), requested timestamptz,
  mic boolean not null default false, hold boolean not null default false,
  choice smallint check(choice in (1,2)),
  window_start timestamptz not null default clock_timestamp(), window_count smallint not null default 0,
  arrived timestamptz not null default clock_timestamp(), seen timestamptz not null default clock_timestamp(),
  check(position_ is null or requested is null),
  check(not mic or (position_ is not null and not hold)),
  unique(room,position_), unique(room,pub)
);
create index if not exists stages_attended on warmth_stars.audience(room,arrived);
create table if not exists warmth_stars.stage_bans (
  room uuid references warmth_stars.stages(id) on delete cascade,
  person uuid references public.warmth_link_profiles(id) on delete cascade,
  primary key(room,person)
);
create table if not exists warmth_stars.stage_chat (
  id uuid primary key default gen_random_uuid(),
  room uuid not null references warmth_stars.stages(id) on delete cascade,
  actor uuid not null, body text not null, kind text not null default 'text',
  created timestamptz not null default clock_timestamp()
);
create index if not exists stage_chat_recent on warmth_stars.stage_chat(room,created desc);
-- A short-lived receipt lets someone report abuse even if a host immediately
-- dismisses them. No IPs, media, key material or message content here.
create table if not exists warmth_stars.stage_receipts (
  room uuid not null, actor uuid primary key, person uuid not null references public.warmth_link_profiles(id) on delete cascade,
  ticket uuid unique not null, arrived timestamptz not null, departed timestamptz
);
create index if not exists stage_receipts_recent on warmth_stars.stage_receipts(person,arrived);
create index if not exists stage_receipts_expiry on warmth_stars.stage_receipts(arrived);
alter table warmth_stars.stages enable row level security;
alter table warmth_stars.audience enable row level security;
alter table warmth_stars.stage_bans enable row level security;
alter table warmth_stars.stage_chat enable row level security;
alter table warmth_stars.stage_receipts enable row level security;
revoke all on all tables in schema warmth_stars from public,anon,authenticated,service_role;

create or replace function warmth_stars.stage_exit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update warmth_stars.stage_receipts set departed=least(clock_timestamp(),old.seen+interval '16 seconds')
    where actor=old.actor;
  if old.position_=1 then delete from warmth_stars.stages where id=old.room; end if;
  return null;
end $$;
create or replace trigger stage_exit after delete on warmth_stars.audience
 for each row execute function warmth_stars.stage_exit();

-- Revoke before a permission change can be reversed. Cross-user privacy
-- changes eject the non-host if one party is the host and otherwise the actor.
create or replace function warmth_stars.stage_revoke()
returns trigger language plpgsql security definer set search_path='' as $$
declare x uuid; y uuid; exiting uuid;
begin
  if tg_table_name='members' then
    delete from warmth_stars.audience where person=old.person;
    return null;
  elsif tg_table_name='blocks' then
    x:=new.person; y:=new.other;
  elsif tg_table_name='warmth_link_blocks' then
    x:=new.user_id; y:=new.blocked_id;
  else
    if tg_op='UPDATE' and new.messages_on and new.invites_on then return null; end if;
    x:=old.user_id; y:=old.friend_id;
  end if;
  select case when a.position_=1 then y else x end into exiting
    from warmth_stars.audience a join warmth_stars.audience b using(room) where a.person=x and b.person=y;
  if exiting is not null then delete from warmth_stars.audience where person=exiting; end if;
  return null;
end $$;
create or replace trigger stage_authority after update or delete on warmth_echo.members
 for each row execute function warmth_stars.stage_revoke();
create or replace trigger stage_anon_block after insert on warmth_echo.blocks
 for each row execute function warmth_stars.stage_revoke();
create or replace trigger stage_friend_block after insert on public.warmth_link_blocks
 for each row execute function warmth_stars.stage_revoke();
create or replace trigger stage_permission after delete or update of messages_on,invites_on on public.warmth_link_friends
 for each row execute function warmth_stars.stage_revoke();

create or replace function warmth_stars.stage_allowed(x uuid, s warmth_stars.stages)
returns boolean language sql stable set search_path='' as $$
 select coalesce(s.expires>statement_timestamp() and exists(select from warmth_echo.member_of(x) m
    where m.band='18+' and m.voice and m.cohort=s.cohort)
   and warmth_stars.in_scope(x,s.world) and not exists(
     select from warmth_stars.stage_bans b where b.room=s.id and b.person=x)
   and (not s.friends or x=s.host or public.warmth_link__social_pair(x,s.host))
   and exists(select from warmth_stars.audience a where a.room=s.id and a.person=s.host
     and a.seen>statement_timestamp()-interval '16 seconds')
   and not exists(select from warmth_stars.audience a
     left join lateral warmth_echo.member_of(a.person) m on true
     where a.room=s.id and (m.proof is distinct from a.proof or not m.voice or m.band<>'18+'
       or m.cohort<>s.cohort or (a.person<>x and not warmth_echo.allowed(x,a.person,'daily')))),false)
$$;
create or replace function warmth_stars.stage_view(x uuid, s warmth_stars.stages)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('state','active','id',s.id,'title',s.title,'kind',s.kind,'world',s.world,'tag',s.topic_tag,
  'size',s.capacity,'ends',s.expires,'now',statement_timestamp(),'focusUntil',s.focus_until,
  'channel',s.channel,'self',u.actor,'friends',s.friends,'locked',s.passhash is not null,
  'members',(select jsonb_agg(jsonb_build_object('id',a.actor,'key',a.pub,'seat',a.position_,
    'requested',a.requested is not null,'mic',a.mic,'held',a.hold) order by a.requested,a.arrived)
    from warmth_stars.audience a where a.room=s.id),
  'chat',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'actor',q.actor,'text',q.body,
     'created',q.created,'kind',q.kind) order by q.created)
     from (select * from warmth_stars.stage_chat c where c.room=s.id and c.created>=u.arrived
       order by c.created desc limit 32) q),'[]'::jsonb),
  'choice',u.choice,'tally',(select jsonb_build_array(count(*) filter(where choice=1),count(*) filter(where choice=2))
    from warmth_stars.audience a where a.room=s.id))
 from warmth_stars.audience u where u.person=x and u.room=s.id
$$;
revoke all on all functions in schema warmth_stars from public,anon,authenticated,service_role;


create or replace function public.warmth_link_stage(
 p_action text default 'list',p_ticket uuid default null,p_pub text default null,
 p_data jsonb default '{}',p_peer uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 x uuid:=public.warmth_link__me();
 m warmth_echo.members:=warmth_echo.member_of(x);
 now_ timestamptz:=clock_timestamp();
 closed constant jsonb:='{"state":"closed"}'::jsonb;
 unavailable constant jsonb:='{"error":"房間或密碼不符、已滿或已關閉"}'::jsonb;
 s warmth_stars.stages; mine warmth_stars.audience; peer warmth_stars.audience;
 dest uuid; y uuid; seat_ smallint; raw_ text; label_ text; report_ text;
 kind_ text:=coalesce(p_data->>'kind',''); world_ text:=coalesce(p_data->>'world','');
 tag_ text:=nullif(p_data->>'tag','');
 pass_ text:=coalesce(p_data->>'password','');
begin
 if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>2800 or
    p_action is null or p_action not in ('list','create','join','random','poll','request','cancel','approve',
      'reject','mute','unlock','remove','release','kick','chat','mic','vote','roll','study','leave','block','report')
    then raise exception 'LINK_BAD: 不支援的操作'; end if;
 if p_action<>'list' and p_ticket is null then raise exception 'LINK_BAD: 缺少房間憑證'; end if;
 perform pg_advisory_xact_lock(hashtextextended('stage-user:'||x::text,0));
 if p_action='leave' then
   delete from warmth_stars.audience where person=x and ticket=p_ticket;
   if not found then
     perform public.warmth_link__hit(x,'stage_cancel',24,interval '10 minutes','請稍候');
     insert into warmth_echo.cancelled values(x,p_ticket,now_+interval '2 minutes') on conflict do nothing;
   end if;
   return closed;
 elsif p_action in ('block','report') then
   select b.person into y from warmth_stars.stage_receipts a join warmth_stars.stage_receipts b using(room)
     where a.person=x and a.ticket=p_ticket and b.actor=p_peer and a.person<>b.person
       and least(a.arrived,b.arrived)>now_-interval '24 hours'
       and a.arrived<=coalesce(b.departed,now_) and b.arrived<=coalesce(a.departed,now_);
   if y is null then raise exception 'LINK_GONE: 沒有共同在場的紀錄'; end if;
   report_:=case when p_action='report' then coalesce(p_data->>'reason','') end;
   perform warmth_stars.safety(x,y,report_,'stage');
   delete from warmth_stars.audience where person=x and ticket=p_ticket;
   return closed||jsonb_build_object('blocked',true,'reported',report_ is not null);
 end if;
 if not coalesce(m.voice and m.band='18+',false) then
   delete from warmth_stars.audience where person=x;
   if p_action='poll' then return closed; end if;
   raise exception 'LINK_PROTECTED: 語音房需要有效的同齡群組與語音許可';
 end if;

 if p_action in ('list','create','join','random') then
   delete from warmth_stars.stages where id in (
     select g.id from warmth_stars.stages g left join warmth_stars.audience h on h.person=g.host
       where g.expires<=now_ or h.person is null or h.seen<=now_-interval '16 seconds' limit 16);
   delete from warmth_stars.stage_receipts where actor in (
     select actor from warmth_stars.stage_receipts where arrived<now_-interval '24 hours' limit 64);
   delete from warmth_echo.cancelled where person=x and expires<=now_;
 end if;
 if p_action='list' then
   perform public.warmth_link__hit(x,'stage_list',36,interval '1 minute','請稍候再整理');
   return (select coalesce(jsonb_agg(row_to_json(r)),'[]'::jsonb) from
    (select g.id,g.world,g.title,g.kind,g.topic_tag as tag,g.capacity as size,g.friends,g.passhash is not null as locked,
       (select count(*) from warmth_stars.audience u where u.room=g.id and u.seen>now_-interval '16 seconds') as count
     from warmth_stars.stages g where g.cohort=m.cohort and (kind_='' or g.kind=kind_) and
       (world_='' or world_=g.world) and (tag_ is null or g.topic_tag=tag_) and warmth_stars.stage_allowed(x,g)
       order by g.created desc limit 32) r);
 end if;
 if p_action in ('create','join','random') then
   if p_pub is null or octet_length(p_pub)<>87 or p_pub !~ '^B[A-P][A-Za-z0-9_-]{85}$' then
     raise exception 'LINK_BAD: 無法開啟加密語音'; end if;
   if exists(select from warmth_echo.cancelled where person=x and ticket=p_ticket and expires>now_) then return closed; end if;
   delete from warmth_stars.audience where person=x and seen<=now_-interval '16 seconds';
   select * into mine from warmth_stars.audience where person=x;
   if mine.person is not null then
     if mine.ticket<>p_ticket or mine.pub<>p_pub then return '{"error":"請先離開另一個語音房間，或等候連線逾時"}'::jsonb; end if;
     dest:=mine.room; p_action:='poll';
   elsif exists(select from warmth_stars.stage_receipts where ticket=p_ticket) then
     return closed;
   else
     perform public.warmth_link__hit(x,'stage_join',12,interval '5 minutes','請稍候再試');
     if p_action='create' then
       perform public.warmth_link__hit(x,'stage_create',6,interval '10 minutes','請稍候再開房');
       if not warmth_stars.in_scope(x,world_) or kind_ not in ('talk','radio','study','game','debate','language','trpg','blind','sing')
         or coalesce(p_data->>'size','') not in ('6','8','12') or
         (pass_<>'' and (char_length(btrim(pass_)) not between 6 and 48 or octet_length(pass_)>72)) then
         raise exception 'LINK_BAD: 請選擇星球和房間設定，密碼需 6 至 48 字且不超過 72 位元組'; end if;
       if tag_ is not null and warmth_stars.tag_planet(tag_) is distinct from
           (select coalesce(parent,id) from warmth_stars.planets where id=world_) then
         raise exception 'LINK_BAD: 請選擇這個星球的公開話題'; end if;
       label_:=warmth_stars.clean(p_data->>'title',30,false);
       insert into warmth_stars.stages(host,cohort,world,title,kind,capacity,friends,passhash,topic_tag)
         values(x,m.cohort,world_,label_,kind_,(p_data->>'size')::int,
           coalesce(p_data->'friends'='true'::jsonb,false),
           case when pass_<>'' then extensions.crypt(pass_,extensions.gen_salt('bf',8)) end,tag_)
         returning id into dest;
     elsif p_action='join' then
       dest:=(p_data->>'id')::uuid;
     else
       select g.id into dest from warmth_stars.stages g
         where g.kind='blind' and g.cohort=m.cohort and g.passhash is null and not g.friends
           and (world_='' or world_=g.world) and (tag_ is null or g.topic_tag=tag_) and warmth_stars.stage_allowed(x,g)
           and (select count(*) from warmth_stars.audience a where a.room=g.id)<g.capacity+4
         order by random() limit 1;
       if dest is null then return '{"error":"目前沒有合適的多人盲盒，可以自己開一間。"}'::jsonb; end if;
     end if;
   end if;
 else
   select room into dest from warmth_stars.audience where person=x and ticket=p_ticket;
   if dest is null then return closed; end if;
 end if;

 -- Serialize seat allocation, host commands and admission within the room.
 select * into s from warmth_stars.stages where id=dest and cohort=m.cohort for update;
 if not found then return case when p_action in ('join','random') then unavailable else closed end; end if;
 now_:=clock_timestamp();
 delete from warmth_stars.audience where room=dest and seen<=now_-interval '16 seconds';
 if s.expires<=now_ then delete from warmth_stars.stages where id=dest; return closed; end if;
 if p_action in ('create','join','random') then
   if p_action<>'create' and (not warmth_stars.stage_allowed(x,s)
     or (select count(*) from warmth_stars.audience a where a.room=dest)>=s.capacity+4
     or exists(select from warmth_stars.audience a where a.room=dest and a.pub=p_pub)) then
     return unavailable; end if;
   if p_action='join' and s.passhash is not null and
     (octet_length(pass_)>72 or extensions.crypt(pass_,s.passhash) is distinct from s.passhash)
     then return unavailable; end if;
   insert into warmth_stars.audience(room,person,proof,ticket,pub,position_)
     values(dest,x,m.proof,p_ticket,p_pub,case when p_action='create' then 1 end) returning * into mine;
   insert into warmth_stars.stage_receipts(room,person,actor,ticket,arrived) values(dest,x,mine.actor,p_ticket,mine.arrived);
 else
   select * into mine from warmth_stars.audience where person=x and ticket=p_ticket and room=dest for update;
   if not found or mine.proof<>m.proof or not warmth_stars.stage_allowed(x,s) then
     delete from warmth_stars.audience where person=x and ticket=p_ticket;
     return closed; end if;
   -- Bound heartbeats and mic toggles without writing one rate-log row per
   -- poll. Leaving, revocation, blocking and reporting are never throttled.
   if mine.window_count>=22 and mine.window_start>now_-interval '5 seconds' then
     raise exception 'LINK_RATE: 請放慢操作速度';
   end if;
   if p_action not in ('poll','mic','cancel','release') then
     perform public.warmth_link__hit(x,'stage_action',45,interval '1 minute','請放慢操作速度');
   end if;
   if p_action in ('approve','reject','mute','unlock','remove','kick','study') and x<>s.host then
     raise exception 'LINK_FORBIDDEN: 僅限主持人操作'; end if;
   if p_action in ('approve','reject','mute','unlock','remove','kick') then
     select * into peer from warmth_stars.audience where room=dest and actor=p_peer and person<>x;
     if not found then return '{"error":"對方已經離開"}'::jsonb; end if;
   end if;
   if p_action='request' then
     update warmth_stars.audience set requested=now_ where person=x and requested is null and position_ is null;
   elsif p_action='cancel' then
     update warmth_stars.audience set requested=null where person=x;
   elsif p_action='approve' then
     if peer.requested is null then return '{"error":"已取消上麥申請"}'::jsonb; end if;
     select i into seat_ from generate_series(2,s.capacity) i
       where not exists(select from warmth_stars.audience a where a.room=dest and a.position_=i) order by i limit 1;
     if seat_ is null then return '{"error":"目前沒有空麥位"}'::jsonb; end if;
     update warmth_stars.audience set position_=seat_,requested=null,hold=false,mic=false where person=peer.person;
   elsif p_action='reject' then
     update warmth_stars.audience set requested=null where person=peer.person;
   elsif p_action='mic' then
     if mine.position_ is null or mine.hold then return '{"error":"請先申請上麥並確認麥位"}'::jsonb; end if;
     update warmth_stars.audience set mic=coalesce(p_data->'enabled'='true'::jsonb,false) where person=x;
   elsif p_action in ('mute','unlock') then
     update warmth_stars.audience set mic=false,hold=p_action='mute' where person=peer.person and position_ is not null;
   elsif p_action in ('remove','release') then
     update warmth_stars.audience set mic=false,hold=false,position_=null,requested=null
       where person=(case when p_action='release' then x else peer.person end) and position_ is distinct from 1;
   elsif p_action='kick' then
     insert into warmth_stars.stage_bans values(dest,peer.person) on conflict do nothing;
     delete from warmth_stars.audience where person=peer.person;
   elsif p_action in ('chat','roll') then
     perform public.warmth_link__hit(x,'stage_chat',8,interval '15 seconds','請放慢發言速度');
     if p_action='chat' then raw_:=warmth_stars.clean(p_data->>'text',180,false);
     elsif s.kind in ('game','trpg') then raw_:=(1+floor(random()*20))::int::text;
     else raise exception 'LINK_BAD: 此房間未開放故事骰'; end if;
     insert into warmth_stars.stage_chat(room,actor,body,kind) values(dest,mine.actor,raw_,p_action);
     delete from warmth_stars.stage_chat where id in (
       select id from warmth_stars.stage_chat where room=dest order by created desc offset 64);
   elsif p_action='study' then
     if s.kind<>'study' then raise exception 'LINK_BAD: 請在自習室啟用'; end if;
     update warmth_stars.stages set focus_until=case when p_data->'enabled'='true'::jsonb
       then least(now_+interval '25 minutes',s.expires) end where id=dest returning * into s;
   elsif p_action='vote' then
     if s.kind<>'debate' or coalesce(p_data->>'choice','') not in ('1','2') then
       raise exception 'LINK_BAD: 請選擇辯論立場'; end if;
     update warmth_stars.audience set choice=(p_data->>'choice')::int where person=x;
   end if;
   update warmth_stars.audience set seen=now_,
     window_start=case when window_start<=now_-interval '5 seconds' then now_ else window_start end,
     window_count=case when window_start<=now_-interval '5 seconds' then 1 else window_count+1 end
     where person=x and ticket=p_ticket;
 end if;
 return coalesce(warmth_stars.stage_view(x,s),closed);
end $$;
revoke all on function public.warmth_link_stage(text,uuid,text,jsonb,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_stage(text,uuid,text,jsonb,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;

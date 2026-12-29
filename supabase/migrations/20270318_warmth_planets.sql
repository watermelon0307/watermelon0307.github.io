-- ANGEL.NET · verified peer communities. Unlike ECHO, public contributions can
-- be read by moderators. They do not contain the author's Link identity.
begin;
set local lock_timeout='3s';
create table if not exists warmth_stars.posts(
 id uuid primary key default gen_random_uuid(), author uuid not null references public.warmth_link_profiles on delete cascade,
 proof uuid not null, planet text not null references warmth_stars.planets on delete cascade,
 cohort uuid not null, band text not null,
 kind text not null check(kind in ('post','mood','music','story','journal','trip','work','poll','letter','event','party','chat','art','radio','question')),
 body text not null check(length(body) between 1 and 500), anonymous boolean not null default true,
 receive boolean not null default false, subject text not null default '', choices text[], pinned boolean not null default false,
 starts timestamptz, created timestamptz not null default clock_timestamp(), opens timestamptz not null default clock_timestamp(),
 recipient uuid references public.warmth_link_profiles on delete cascade,
 recipient_proof uuid, topic_tag text,
 check((recipient is not null)=(kind='question'))
);
create index if not exists star_posts_topic on warmth_stars.posts(cohort,band,topic_tag,opens desc) where topic_tag is not null;
create index if not exists star_posts_scope on warmth_stars.posts(cohort,band,opens desc);
create index if not exists star_posts_planet on warmth_stars.posts(planet,cohort,opens desc);
create index if not exists star_posts_author on warmth_stars.posts(author,created desc);
create index if not exists star_posts_recipient on warmth_stars.posts(recipient,created desc);
create table if not exists warmth_stars.responses(
 id uuid primary key default gen_random_uuid(), post uuid not null references warmth_stars.posts on delete cascade,
 author uuid not null references public.warmth_link_profiles on delete cascade,proof uuid not null,
 body text not null check(length(body) between 1 and 220),created timestamptz not null default clock_timestamp()
);
create index if not exists star_responses_post on warmth_stars.responses(post,created);
create index if not exists star_responses_author on warmth_stars.responses(author);
create table if not exists warmth_stars.marks(
 post uuid references warmth_stars.posts on delete cascade,
 person uuid references public.warmth_link_profiles on delete cascade, proof uuid not null,
 mark text check(mark in ('save','skip','like','vote','attend')),
 option_ smallint not null default 0, primary key(post,person,mark)
);
create index if not exists star_marks_person on warmth_stars.marks(person,mark);
-- An invitation is always addressed to an anonymous, scoped object, never to
-- a supplied Link ID. No free-form direct message accompanies it.
create table if not exists warmth_stars.meetings(
 id uuid primary key default gen_random_uuid(),
 sender uuid not null references public.warmth_link_profiles on delete cascade,
 recipient uuid not null references public.warmth_link_profiles on delete cascade,
 from_proof uuid not null,to_proof uuid not null,
 source uuid not null, label text not null,
 accepted boolean not null default false,
 created timestamptz not null default clock_timestamp(),
 expires timestamptz not null default clock_timestamp()+interval '7 days',
 check(sender<>recipient)
);
create index if not exists stars_meets_sender on warmth_stars.meetings(sender,expires);
create index if not exists stars_meets_recipient on warmth_stars.meetings(recipient,expires);
create unique index if not exists star_meet_pair on warmth_stars.meetings(least(sender,recipient),greatest(sender,recipient));
create table if not exists warmth_stars.decisions(
 person uuid references public.warmth_link_profiles on delete cascade,
 other uuid references public.warmth_link_profiles on delete cascade,
 until_ timestamptz not null, primary key(person,other)
);
alter table warmth_stars.posts enable row level security;
alter table warmth_stars.responses enable row level security;
alter table warmth_stars.marks enable row level security;
alter table warmth_stars.meetings enable row level security;
alter table warmth_stars.decisions enable row level security;
revoke all on all tables in schema warmth_stars from public,anon,authenticated,service_role;
create or replace function warmth_stars.peer(x uuid, y uuid, proof_ uuid)
returns boolean language sql stable set search_path='' as $$
 select proof_=(warmth_echo.member_of(y)).proof and (x=y or warmth_echo.allowed(x,y,'daily'))
$$;
create or replace function warmth_stars.readable(x uuid,p warmth_stars.posts)
returns boolean language sql stable set search_path='' as $$
  select coalesce(warmth_stars.peer(x,p.author,p.proof) and warmth_stars.in_scope(x,p.planet)
    and (p.recipient is null or (x in (p.author,p.recipient)
      and p.recipient_proof=(warmth_echo.member_of(p.recipient)).proof
      and warmth_echo.allowed(p.author,p.recipient,'daily')))
    and (x=p.author or p.opens<=statement_timestamp())
    and (p.kind<>'chat' or (p.created>statement_timestamp()-interval '24 hours' and
      exists(select from warmth_stars.subscriptions k where k.person=x and k.planet=p.planet))),false)
$$;
create or replace function warmth_stars.present(x uuid,p warmth_stars.posts)
returns jsonb language sql stable set search_path='' as $$
  with acceptable as (
    select * from warmth_stars.marks m where m.post=p.id and m.mark not in ('skip','save')
      and warmth_stars.peer(x,m.person,m.proof)
  ), own as (
    select * from warmth_stars.marks m where m.post=p.id and m.person=x and m.proof=(warmth_echo.member_of(x)).proof
  )
  select jsonb_build_object('id',p.id,'planet',p.planet,'kind',p.kind,'text',p.body,
    'mine',p.author=x,'toMe',coalesce(p.recipient=x,false),'anonymous',p.anonymous,
    'alias',case when p.author=x then '我' when not p.anonymous and warmth_stars.visible(x,p.author)
        then (select alias from warmth_stars.profiles where person=p.author) else '匿名旅人' end,
    'card',case when not p.anonymous and warmth_stars.visible(x,p.author)
        then (select handle from warmth_stars.profiles where person=p.author) end,
    'receive',p.receive and p.author<>x,'tag',p.topic_tag,'subject',p.subject,'pinned',p.pinned,
    'created',p.created,'opens',p.opens,'starts',p.starts,'choices',p.choices,
    'votes',case when p.choices is not null then
       (select jsonb_agg((select count(*) from acceptable a where a.mark='vote' and a.option_=i) order by i)
        from generate_subscripts(p.choices,1) i) end,
    'myVote',(select option_ from own where mark='vote'),
    'saved',exists(select from own where mark='save'),'liked',exists(select from own where mark='like'),
    'attending',exists(select from own where mark='attend'),
    'likes',(select count(*) from acceptable where mark='like'),
    'going',(select count(*) from acceptable where mark='attend'),
    'count',(select count(*) from warmth_stars.responses r where r.post=p.id and warmth_stars.peer(x,r.author,r.proof)))
    where warmth_stars.readable(x,p)
$$;
-- An invite cannot outlive its recipient's consent. A hidden card also
-- receives a different handle, so re-disclosure will not revive an old invite.
create or replace function warmth_stars.forget_source()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='profiles' then
    if old.handle is distinct from new.handle or not new.requests or new.disclosure is null then
      delete from warmth_stars.meetings where recipient=old.person and source=old.handle;
    end if;
  else
    delete from warmth_stars.meetings where source=old.id and not accepted;
  end if;
  return null;
end $$;
create or replace trigger stars_card_consent after update of handle,disclosure,requests on warmth_stars.profiles
 for each row execute function warmth_stars.forget_source();
create or replace trigger stars_post_consent after delete on warmth_stars.posts
 for each row when (old.receive) execute function warmth_stars.forget_source();
create index if not exists stars_meets_source on warmth_stars.meetings(source);

create or replace function warmth_stars.invitation(x uuid,ref uuid)
returns warmth_stars.meetings language sql stable set search_path='' as $$
 select m from warmth_stars.meetings m where m.id=ref and x in (m.sender,m.recipient)
   and m.from_proof=(warmth_echo.member_of(m.sender)).proof and m.to_proof=(warmth_echo.member_of(m.recipient)).proof
   and m.expires>statement_timestamp() and warmth_echo.allowed(m.sender,m.recipient,'daily')
   and case when m.label='星友卡' then exists(select from warmth_stars.profiles q
         where q.person=m.recipient and q.handle=m.source and q.requests and q.disclosure=m.to_proof)
       else m.accepted or exists(select from warmth_stars.posts p
         where p.id=m.source and p.receive and p.author=m.recipient and warmth_stars.readable(m.sender,p)) end
$$;
create or replace function warmth_stars.meeting_list(x uuid)
returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'incoming',x=m.recipient,'label',m.label,
   'accepted',m.accepted,'created',m.created,'expires',m.expires) order by m.created desc),'[]'::jsonb)
 from (select * from warmth_stars.meetings k where x in (k.sender,k.recipient)
   and (warmth_stars.invitation(x,k.id)).id is not null order by k.created desc limit 64) m
$$;
create or replace function warmth_stars.safety(x uuid,y uuid,reason_ text,source_ text)
returns void language plpgsql set search_path='' as $$
begin
  if x=y or y is null then raise exception 'LINK_GONE: 找不到對象'; end if;
  if reason_ is not null then
    if reason_ not in ('harassment','contact','minor','spam','threat') then raise exception 'LINK_BAD: 請選擇原因'; end if;
    perform public.warmth_link__hit(x,'stars-report',20,interval '1 day','已達上限，請先封鎖');
    insert into public.warmth_friend_reports(reporter,target,reason) values(x,y,'stars/'||source_||'/'||reason_);
  end if;
  insert into warmth_echo.blocks(person,other) values(x,y) on conflict do nothing;
  delete from warmth_stars.follows where (person,other) in ((x,y),(y,x));
  delete from warmth_stars.meetings where (sender,recipient) in ((x,y),(y,x));
  delete from warmth_echo.rooms where (a,b) in ((x,y),(y,x));
  delete from warmth_echo.seats where room is null and (person,target) in ((x,y),(y,x));
end $$;
revoke all on all functions in schema warmth_stars from public,anon,authenticated,service_role;

create or replace function public.warmth_link_planet(
 p_action text default 'list',p_planet text default null,p_ref uuid default null,p_data jsonb default '{}',
 p_before timestamptz default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  x uuid:=public.warmth_link__me();
  m warmth_echo.members:=warmth_echo.member_of(x);
  item warmth_stars.posts; world warmth_stars.planets;
  meeting warmth_stars.meetings; response warmth_stars.responses;
  result jsonb; y uuid; label_ text; source_ text;
  kind_ text:=coalesce(p_data->>'kind','post');
  filter_ text:=coalesce(p_data->>'filter','all');
  input_ text; options_ text[]; code_ text; detail text;
  anon_ boolean:=coalesce(p_data->'anonymous'<>'false'::jsonb,true);
  at_ timestamptz; opens_ timestamptz:=statement_timestamp();
  tag_ text:=nullif(p_data->>'tag','');
  cursor_rank int; cursor_id uuid; n int; when_ timestamptz:=statement_timestamp();
begin
  if p_action is null or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>8000 then
    raise exception 'LINK_BAD: 無法處理內容'; end if;
  if p_action='erase' then
    delete from warmth_stars.posts where id=p_ref and x in (author,recipient);
    return '{"ok":true}'::jsonb;
  elsif p_action='erase_reply' then
    delete from warmth_stars.responses where id=p_ref and author=x;
    return '{"ok":true}'::jsonb;
  elsif p_action='decline' then
    delete from warmth_stars.meetings where id=p_ref and x in (sender,recipient) returning * into meeting;
    if found and x=meeting.recipient then
      insert into warmth_stars.decisions values(x,meeting.sender,when_+interval '7 days')
        on conflict(person,other) do update set until_=excluded.until_;
    end if;
    return warmth_stars.meeting_list(x);
  end if;
  if m.person is null then raise exception 'LINK_FORBIDDEN: 需要有效的同齡群組核驗'; end if;
  if p_planet is not null then
    if not warmth_stars.in_scope(x,p_planet) then raise exception 'LINK_GONE: 無法查看這個星球'; end if;
    select * into world from warmth_stars.planets where id=p_planet;
  end if;
  if p_action='list' then
    if filter_ not in ('all','following','joined','anonymous','mine','saved','mail','out','questions','chat','events','party','radio','recommend') then
      raise exception 'LINK_BAD: 請確認分頁'; end if;
    if p_before is not null then
      cursor_rank:=coalesce((p_data->'cursor'->>'r')::int,0);
      cursor_id:=(p_data->'cursor'->>'id')::uuid;
    end if;
    return coalesce((select jsonb_agg(warmth_stars.present(x,t.post) ||
        jsonb_build_object('cursor',jsonb_build_object('r',t.rank_,'id',t.id))
        order by t.rank_ desc,t.ts desc,t.id desc)
      from (
        -- Preserve the same ordering and cursor for every access level. Cheap
        -- metadata ordering can run before access checks. Check readability
        -- before the LIMIT, never hydrate or count a hidden post for the UI.
        select ordered.* from (
        select ranked.* from (select p as post,p.id,p.opens ts,case
          when p_planet is not null and p.pinned then 3
          when filter_='recommend' and p.topic_tag in(select tag from warmth_stars.picks where person=x and matching) then 2
          when filter_='recommend' and p.planet in(select planet from warmth_stars.picks where person=x and matching) then 1
          else 0 end rank_
        from warmth_stars.posts p
        where p.cohort=m.cohort and p.band=m.band and (p_planet is null or p.planet=p_planet)
          and (tag_ is null or p.topic_tag=tag_)
          and case filter_
          when 'chat' then p.kind='chat' and p_planet is not null
          when 'events' then p.kind='event' and p.starts>when_-interval '1 hour'
          when 'party' then p.kind='party'
          when 'radio' then p.kind='radio'
          when 'mail' then p.kind='letter' and p.author<>x and not exists(select from warmth_stars.marks
              where person=x and post=p.id and mark='skip' and proof=m.proof)
          when 'questions' then p.kind='question' and p.recipient=x
          when 'out' then p.kind in ('question','letter') and p.author=x
          when 'mine' then p.kind not in ('chat','question','letter') and p.author=x
          when 'saved' then exists(select from warmth_stars.marks
              where person=x and post=p.id and mark='save' and proof=m.proof)
          else p.kind not in ('chat','letter','question') and
            case filter_
              when 'anonymous' then p.anonymous
              when 'following' then not p.anonymous and warmth_stars.visible(x,p.author) and exists(
                select from warmth_stars.follows where person=x and other=p.author and proof=m.proof and other_proof=p.proof)
              when 'joined' then exists(select from warmth_stars.subscriptions where person=x and planet=p.planet)
              else true end
            end
        ) ranked where p_before is null or
          (cursor_id is null and ranked.ts<p_before) or
          (cursor_id is not null and (ranked.rank_,ranked.ts,ranked.id)<(cursor_rank,p_before,cursor_id))
        order by ranked.rank_ desc,ranked.ts desc,ranked.id desc offset 0
        ) ordered where warmth_stars.readable(x,ordered.post)
        limit case when filter_='chat' then 36 else 20 end
      ) t),'[]'::jsonb);
  elsif p_action='meetings' then
    return warmth_stars.meeting_list(x);
  elsif p_action='accept' then
    meeting:=warmth_stars.invitation(x,p_ref);
    if meeting.id is null or x<>meeting.recipient then raise exception 'LINK_GONE: 邀請已過期'; end if;
    update warmth_stars.meetings set accepted=true,expires=when_+interval '30 days'
      where id=p_ref and not accepted;
    return warmth_stars.meeting_list(x);
  elsif p_action='post' then
    if world.id is null or not exists(select from warmth_stars.subscriptions where person=x and planet=p_planet) then
      raise exception 'LINK_FORBIDDEN: 請先加入星球'; end if;
    if tag_ is not null and (kind_ in ('question','chat','letter')
         or warmth_stars.tag_planet(tag_) is distinct from coalesce(world.parent,world.id)) then
      raise exception 'LINK_BAD: 請選擇這個星球的公開話題'; end if;
    if kind_='mood' then anon_:=true; end if;
    perform public.warmth_link__hit(x,case when kind_='chat' then 'stars-chat' else 'stars-post' end,
      case when kind_='chat' then 16 else 12 end,interval '1 minute','請稍候再發佈');
    if kind_='chat' then
      delete from warmth_stars.posts where id in (select id from warmth_stars.posts
         where kind='chat' and created<=when_-interval '24 hours' limit 40 for update skip locked);
      anon_:=true;
    else perform public.warmth_link__hit(x,'stars-publish',45,interval '1 day','今天已達發佈上限'); end if;
    input_:=warmth_stars.clean(p_data->>'text',case when kind_='chat' then 180 when kind_='question' then 140 else 500 end,false);
    detail:=warmth_stars.clean(p_data->>'subject',42);
    if kind_='question' then
      select person into y from warmth_stars.profiles where handle=p_ref and requests and warmth_stars.visible(x,person);
      if y is null then raise exception 'LINK_FORBIDDEN: 對方未開放匿名提問'; end if;
      anon_:=true;
      perform public.warmth_link__hit(x,'stars-question',5,interval '1 day','今天已達提問上限');
    elsif kind_='letter' then
      anon_:=true;
      if detail not in ('心情信','提問信','音樂信','故事信','未來信','明信片','匿名祝福','每日主題信') then
        raise exception 'LINK_BAD: 請選擇信件類型'; end if;
      if detail='未來信' then
        opens_:=(p_data->>'starts')::timestamptz;
        if opens_ is null or opens_<=when_ or opens_>when_+interval '30 days' then
          raise exception 'LINK_BAD: 請選擇未來 30 天內的時間'; end if;
      end if;
    elsif kind_='event' then
      at_:=(p_data->>'starts')::timestamptz;
      if at_ is null or at_<=when_ or at_>when_+interval '180 days' then raise exception 'LINK_BAD: 請選擇 180 天內的活動時間'; end if;
    elsif kind_='poll' or (kind_='party' and p_data?'choices') then
      if jsonb_typeof(p_data->'choices') is distinct from 'array' or jsonb_array_length(p_data->'choices') not between 2 and 6 then
        raise exception 'LINK_BAD: 請提供 2 至 6 個選項'; end if;
      select array_agg(warmth_stars.clean(value,36,false)) into options_ from jsonb_array_elements_text(p_data->'choices');
      if cardinality(options_)<>(select count(distinct v) from unnest(options_) v) then
        raise exception 'LINK_BAD: 選項不能重複'; end if;
    end if;
    if not anon_ and not exists(select from warmth_stars.profiles where person=x and disclosure=m.proof) then
      raise exception 'LINK_FORBIDDEN: 請改用匿名發佈，或先選擇展示星友卡'; end if;
    insert into warmth_stars.posts(author,planet,proof,cohort,band,kind,body,subject,choices,created,opens,starts,anonymous,receive,recipient,recipient_proof,topic_tag)
    values(x,p_planet,m.proof,m.cohort,m.band,kind_,input_,detail,options_,when_,opens_,at_,anon_,
      kind_<>'chat' and coalesce(p_data->'receive'='true'::jsonb,false),y,(warmth_echo.member_of(y)).proof,tag_)
      returning * into item;
    return warmth_stars.present(x,item);
  end if;

  if p_action in ('invite','block','report') then
    source_:=coalesce(p_data->>'source','post');
    if source_='card' then
      select person,alias into y,label_ from warmth_stars.profiles
        where handle=p_ref and warmth_stars.visible(x,person) and (p_action<>'invite' or requests);
      label_:='星友卡';
    elsif source_='post' then
      select author,case when p.kind='letter' then '星之來信' when p.kind='question' then '匿名提問' else '星球動態' end
        into y,label_ from warmth_stars.posts p where p.id=p_ref and warmth_stars.readable(x,p)
          and (p_action<>'invite' or p.receive);
    elsif source_='reply' and p_action<>'invite' then
      select r.author into y from warmth_stars.responses r join warmth_stars.posts p on p.id=r.post
        where r.id=p_ref and warmth_stars.readable(x,p) and warmth_stars.peer(x,r.author,r.proof);
    elsif source_='meeting' and p_action<>'invite' then
      meeting:=warmth_stars.invitation(x,p_ref);
      y:=case when x=meeting.sender then meeting.recipient else meeting.sender end;
    end if;
    if y is null or y=x or not warmth_echo.allowed(x,y,'daily') then raise exception 'LINK_GONE: 無法聯絡對方'; end if;
    if p_action in ('block','report') then
      perform warmth_stars.safety(x,y,case when p_action='report' then coalesce(p_data->>'reason','') end,
                                 source_||'/'||p_ref::text);
      return '{"ok":true}'::jsonb;
    end if;
    perform pg_advisory_xact_lock(hashtextextended('star-meet:'||least(x,y)::text||greatest(x,y)::text,0));
    perform public.warmth_link__hit(x,'stars-invite',10,interval '1 day','今天已達邀請上限');
    delete from warmth_stars.meetings where (sender,recipient) in ((x,y),(y,x)) and
      (warmth_stars.invitation(x,id)).id is null;
    if exists(select from warmth_stars.decisions where person=y and other=x and until_>when_) then
      raise exception 'LINK_GONE: 暫時無法發送邀請'; end if;
    insert into warmth_stars.meetings(sender,recipient,from_proof,to_proof,source,label)
       values(x,y,m.proof,(warmth_echo.member_of(y)).proof,p_ref,label_) on conflict do nothing;
    return warmth_stars.meeting_list(x);
  end if;

  select * into item from warmth_stars.posts p where id=p_ref and warmth_stars.readable(x,p);
  if item.id is null then raise exception 'LINK_GONE: 內容已移除或無法查看'; end if;
  if p_action='view' then
    return warmth_stars.present(x,item)||jsonb_build_object('replies',
      coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'text',q.body,'mine',q.author=x,'author',q.author=item.author,
         'created',q.created) order by q.created) from (
        select * from warmth_stars.responses where post=item.id and warmth_stars.peer(x,author,proof)
        order by created desc limit 60) q),'[]'::jsonb));
  end if;
  perform public.warmth_link__hit(x,'stars-interact',60,interval '1 minute','操作太快，請稍後');
  if p_action='reply' then
    if item.kind='chat' or (item.kind='question' and x<>item.recipient)
      or item.opens>when_ then raise exception 'LINK_FORBIDDEN: 無法回覆這則內容'; end if;
    perform public.warmth_link__hit(x,'stars-reply',8,interval '1 minute','請放慢回覆速度');
    insert into warmth_stars.responses(post,author,proof,body)
      values(item.id,x,m.proof,warmth_stars.clean(p_data->>'text',220,false));
  elsif p_action='pin' then
    if not exists(select from warmth_stars.planets where id=item.planet and owner=x)
      or item.kind in ('chat','question','letter') then raise exception 'LINK_FORBIDDEN: 目前不能置頂'; end if;
    update warmth_stars.posts set pinned=not pinned where id=item.id returning * into item;
  elsif p_action in ('like','save','skip','attend','vote') then
    if (p_action='attend' and (item.kind<>'event' or item.starts<=when_))
      or (p_action='skip' and item.kind<>'letter') then raise exception 'LINK_BAD: 請確認活動狀態'; end if;
    n:=0;
    if p_action='vote' then
      n:=(p_data->>'option')::integer;
      if item.choices is null or n is null or n not between 1 and cardinality(item.choices) then
        raise exception 'LINK_BAD: 請選擇有效選項'; end if;
    end if;
    insert into warmth_stars.marks(post,person,proof,mark,option_) values(item.id,x,m.proof,p_action,n)
      on conflict(post,person,mark) do update set option_=excluded.option_,proof=excluded.proof;
  elsif p_action in ('unlike','unsave','unattend') then
    delete from warmth_stars.marks where person=x and post=item.id and mark=substr(p_action,3);
  else raise exception 'LINK_BAD: 不支援的星球操作'; end if;
  return warmth_stars.present(x,item);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range or check_violation then
  raise exception 'LINK_BAD: 請檢查內容與時間';
end $$;
revoke all on function public.warmth_link_planet(text,text,uuid,jsonb,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_planet(text,text,uuid,jsonb,timestamptz) to authenticated;
notify pgrst, 'reload schema';
commit;

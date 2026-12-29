-- WARMTH SOCIAL • private text posts. Apply after warmth_social.
-- No profile pictures, private notes, addresses, post bodies or IDs in Realtime.
begin;
set local lock_timeout='3s';

create table if not exists public.warmth_social_posts(
  id uuid primary key default gen_random_uuid(),
  author uuid not null references public.warmth_link_profiles(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  body text not null check(length(body) between 1 and 300),
  unique(id,author)
);
create index if not exists warmth_social_posts_by_author on public.warmth_social_posts(author,created_at desc,id desc);
create table if not exists public.warmth_social_audience(
  post uuid not null, author uuid not null, viewer uuid not null,
  liked boolean not null default false,
  primary key(post,viewer),
  foreign key(post,author) references public.warmth_social_posts(id,author) on delete cascade,
  foreign key(author,viewer) references public.warmth_link_friends(user_id,friend_id) on delete cascade,
  foreign key(viewer,author) references public.warmth_link_friends(user_id,friend_id) on delete cascade
);
create index if not exists warmth_social_audience_viewer on public.warmth_social_audience(viewer,author);
create index if not exists warmth_social_audience_author on public.warmth_social_audience(author,viewer);
create table if not exists public.warmth_social_comments(
  id uuid primary key default gen_random_uuid(),
  post uuid not null references public.warmth_social_posts on delete cascade,
  sender uuid not null references public.warmth_link_profiles on delete cascade,
  recipient uuid not null references public.warmth_link_profiles on delete cascade,
  -- A reply stays in the same two-person thread as the initial comment.
  viewer uuid not null,
  body text not null check(length(body) between 1 and 200),
  created_at timestamptz not null default clock_timestamp(),
  foreign key(post,viewer) references public.warmth_social_audience(post,viewer) on delete cascade,
  check (sender<>recipient and viewer in (sender,recipient))
);
create index if not exists warmth_social_comments_thread on public.warmth_social_comments(post,viewer,created_at);
alter table public.warmth_social_posts enable row level security;
alter table public.warmth_social_audience enable row level security;
alter table public.warmth_social_comments enable row level security;
revoke all on public.warmth_social_posts,public.warmth_social_audience,public.warmth_social_comments from public,anon,authenticated,service_role;

create or replace function public.warmth_link__social_pair(x uuid,y uuid)
returns boolean language sql stable set search_path='' as $$
 select x<>y and not public.warmth_link__is_blocked(x,y)
   and public.warmth_link__minor(x)=public.warmth_link__minor(y)
   and exists(select from public.warmth_link_friends f where f.user_id=x and f.friend_id=y and f.messages_on and f.invites_on)
   and exists(select from public.warmth_link_friends f where f.user_id=y and f.friend_id=x and f.messages_on and f.invites_on)
$$;
revoke all on function public.warmth_link__social_pair(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function public.warmth_link_social_feed(
 p_action text default 'view',p_post uuid default null,p_body text default null,
 p_viewers uuid[] default null,p_liked boolean default null,p_peer uuid default null,
 p_comment uuid default null,p_before uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=public.warmth_link__me();
 author_id uuid;
 target uuid;
 peer_id uuid;
 post_id uuid;
 notice uuid[];
 boundary timestamptz;
 output jsonb;
begin
 if p_action='view' then
   if p_before is not null then
     select p.created_at into boundary from public.warmth_social_posts p
       where p.id=p_before and (p.author=me or (exists(select from public.warmth_social_audience a
          where a.post=p.id and a.viewer=me) and public.warmth_link__social_pair(p.author,me)));
     if boundary is null then raise exception 'LINK_GONE: 動態已變更，請重新整理'; end if;
   end if;
   -- Check a relationship once per participating friend, not on each past
   -- post. Do not materialize bodies for old pages or ineligible readers.
   with authors as materialized (
     select distinct a.author from public.warmth_social_audience a where a.viewer=me
   ), eligible as materialized (
     select author from authors where public.warmth_link__social_pair(author,me)
   ), visible as materialized (
     select p.*,false as liked from public.warmth_social_posts p where p.author=me
       and (boundary is null or (p.created_at,p.id)<(boundary,p_before))
     union all
     select p.*,a.liked from public.warmth_social_audience a join public.warmth_social_posts p on p.id=a.post
       join eligible e on e.author=a.author
       where a.viewer=me and (boundary is null or (p.created_at,p.id)<(boundary,p_before))
     order by created_at desc,id desc limit 21
   ), page as (select * from visible order by created_at desc,id desc limit 20),
   -- Keep the author's own grants visible for withdrawal even when access
   -- is suspended. Replies and likes still need current authorization.
   grants as materialized (
     select a.* from page p join public.warmth_social_audience a on a.post=p.id
       where a.viewer=me or p.author=me
   ), peers as materialized (
     select distinct viewer from grants where author=me
   ), permitted as materialized (
     select viewer from peers where public.warmth_link__social_pair(me,viewer)
   ), audience as materialized (
     select g.* from grants g where g.viewer=me or g.viewer in (select viewer from permitted)
   )
   select jsonb_build_object('more',(select count(*)>20 from visible),
     'posts',coalesce(jsonb_agg(jsonb_build_object(
       'id',p.id,'user',p.author,'text',p.body,'at',p.created_at,'liked',p.liked,
       'viewers',case when p.author=me then (select coalesce(jsonb_agg(a.viewer order by a.viewer),'[]') from grants a where a.post=p.id) end,
       'likes',(select count(*) from audience a where a.post=p.id and a.liked),
       'comments',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'user',c.sender,
          'peer',c.viewer,'text',c.body) order by c.created_at,c.id),'[]')
         from public.warmth_social_comments c join audience a on a.post=c.post and a.viewer=c.viewer
         where c.post=p.id and me in (c.sender,c.recipient))
     ) order by p.created_at desc,p.id desc),'[]')) into output from page p;
   return output;
 end if;
 if p_action is null or p_action not in ('publish','delete','like','comment','uncomment','withdraw','hide') then
   raise exception 'LINK_BAD: 未知的動態操作';
 end if;
 if p_action in ('publish','comment','like') then
   perform public.warmth_link__hit(me,'social-feed',30,interval '1 minute','操作太頻繁，請稍候');
 end if;
 if p_action in ('publish','comment') and (p_body is null or p_body !~ '[^[:space:]]'
      or length(p_body)>case when p_action='publish' then 300 else 200 end) then
   raise exception 'LINK_BAD: 請確認文字內容與長度';
 end if;
 if p_action in ('publish','comment') then perform public.warmth_link__safe(p_body); end if;
 if p_action='publish' then
   if coalesce(cardinality(p_viewers),0)>200 then raise exception 'LINK_BAD: 分享對象超過上限'; end if;
   perform public.warmth_link__hit(me,'social-post',30,interval '1 day','今天已達動態上限');
   if exists(select from unnest(p_viewers) v where v is null or not public.warmth_link__social_pair(me,v)) then
     raise exception 'LINK_FORBIDDEN: 好友或權限已變更，請重新選擇分享對象';
   end if;
   insert into public.warmth_social_posts(author,body) values(me,btrim(p_body)) returning id into post_id;
   insert into public.warmth_social_audience(post,author,viewer) select distinct post_id,me,v from unnest(p_viewers) v;
   notice:=p_viewers;
 elsif p_action='delete' then
   select array_agg(viewer) into notice from public.warmth_social_audience where post=p_post and author=me;
   delete from public.warmth_social_posts where id=p_post and author=me;
   if not found then raise exception 'LINK_GONE: 無法刪除這則動態'; end if;
 elsif p_action='uncomment' then
   delete from public.warmth_social_comments where id=p_comment and sender=me and post=p_post returning recipient into peer_id;
   if not found then raise exception 'LINK_GONE: 無法刪除這則留言'; end if;
   notice:=array[peer_id];
 elsif p_action='withdraw' then
   delete from public.warmth_social_audience where post=p_post and author=me and viewer=p_peer;
   if not found then raise exception 'LINK_GONE: 這項分享已失效'; end if;
   notice:=array[p_peer];
 elsif p_action='hide' then
   delete from public.warmth_social_audience where post=p_post and viewer=me returning author into peer_id;
   if not found then raise exception 'LINK_GONE: 這項分享已失效'; end if;
   notice:=array[peer_id];
 else
   select author into author_id from public.warmth_social_posts where id=p_post for update;
   target:=case when author_id=me then p_peer else me end;
   peer_id:=case when author_id=me then target else author_id end;
   if author_id is null or target is null or not public.warmth_link__social_pair(me,peer_id)
     or not exists(select from public.warmth_social_audience where post=p_post and viewer=target)
     or (author_id=me and (p_action='like' or not exists(select from public.warmth_social_comments
         where post=p_post and sender=target and recipient=me))) then
      raise exception 'LINK_FORBIDDEN: 無法與這則動態互動';
   end if;
   if p_action='like' then
     if p_liked is null then raise exception 'LINK_BAD: 請確認喜歡狀態'; end if;
     update public.warmth_social_audience set liked=p_liked where post=p_post and viewer=target;
   else
     if (select count(*) from public.warmth_social_comments where post=p_post)>=100 then
       raise exception 'LINK_LIMIT: 這則動態的留言已滿';
     end if;
     insert into public.warmth_social_comments(post,sender,recipient,viewer,body)
       values(p_post,me,peer_id,target,btrim(p_body));
   end if;
   notice:=array[peer_id];
 end if;
 perform public.warmth_link__wake(array_append(notice,me),'social-feed');
 return jsonb_build_object('ok',true,'id',post_id);
end
$$;
revoke all on function public.warmth_link_social_feed(text,uuid,text,uuid[],boolean,uuid,uuid,uuid) from public,anon,service_role;
grant execute on function public.warmth_link_social_feed(text,uuid,text,uuid[],boolean,uuid,uuid,uuid) to authenticated;
commit;

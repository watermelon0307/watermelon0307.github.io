-- ANGEL Studio: a private, two-person reading and editing desk. Existing
-- Link identities, invites and safety rules, existing Stage document format.
begin;
set local lock_timeout='6s';
create schema if not exists warmth_studio_private;
revoke all on schema warmth_studio_private from public,anon,authenticated,service_role;
alter default privileges in schema warmth_studio_private revoke execute on functions from public;

-- One policy for collaboration, games and future two-person activities.
-- It pins the exact invitation, both friendship generations, room membership
-- and clear/recall watermarks. A copied activity id is never an invitation.
create or replace function warmth_link_private.pair_visible(
  who uuid,host uuid,guest uuid,host_since timestamptz,guest_since timestamptz,
  rid uuid,invitation bigint,kind_name text,activity_id uuid
) returns boolean language sql stable set search_path='' as $$
  select coalesce(who in(host,guest) and not public.warmth_link__is_blocked(host,guest)
    and exists (select from public.warmth_link_rooms r
      join public.warmth_link_friends f on f.user_id=host and f.friend_id=guest
      join public.warmth_link_friends b on b.user_id=guest and b.friend_id=host
      join public.warmth_link_messages m on m.room_id=r.id and m.id=invitation
      join public.warmth_link_members a on a.room_id=r.id and a.user_id=host
      join public.warmth_link_members z on z.room_id=r.id and z.user_id=guest
      where r.id=rid and r.kind='direct' and r.a_id=least(host,guest) and r.b_id=greatest(host,guest)
        and f.messages_on and f.invites_on and b.messages_on and b.invites_on
        and f.created_at=host_since and b.created_at=guest_since
        and m.kind='activity' and m.sender_id=host and m.recalled_at is null
        and m.id>a.cleared_before_id and m.id>z.cleared_before_id
        and m.meta->>'type'=kind_name and m.meta->>'activity'=activity_id::text),false)
$$;
revoke all on function warmth_link_private.pair_visible(uuid,uuid,uuid,timestamptz,timestamptz,uuid,bigint,text,uuid)
  from public,anon,authenticated,service_role;
create or replace function warmth_play_private.allowed(g warmth_play_private.games,who uuid)
returns boolean language sql stable set search_path='' as $$
  select warmth_link_private.pair_visible(who,g.host,g.guest,g.first_friends,g.second_friends,g.room,g.invite,'play',g.id)
$$;
revoke all on function warmth_play_private.allowed(warmth_play_private.games,uuid) from public,anon,authenticated,service_role;

create table if not exists warmth_studio_private.projects(
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  host uuid not null references public.warmth_link_profiles(id) on delete cascade,
  guest uuid not null references public.warmth_link_profiles(id) on delete cascade,
  host_since timestamptz not null,guest_since timestamptz not null,
  room uuid not null references public.warmth_link_rooms(id) on delete cascade,
  invite bigint not null unique references public.warmth_link_messages(id) on delete cascade,
  kind text not null check(kind in ('stage','text')),
  phase text not null default 'offer' check(phase in ('offer','open','closed','declined','expired')),
  title text not null check(char_length(title)<=60),
  body jsonb check(body is null or octet_length(body::text)<=196608),
  digest text not null,
  revision int not null default 1 check(revision>0),
  tick int not null default 1 check(tick>0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(host<>guest),
  check((phase in ('open','offer'))=(body is not null)),
  check(body is not null or (title='' and digest=''))
);
create index if not exists studio_host on warmth_studio_private.projects(host,seq desc);
create index if not exists studio_guest on warmth_studio_private.projects(guest,seq desc);
create index if not exists studio_room on warmth_studio_private.projects(room,phase);
create index if not exists studio_expire on warmth_studio_private.projects(phase,updated_at) where body is not null;

-- Each proposal changes one typed field. No arbitrary JSON pointer or
-- executable markup is accepted. Archived edits give both writers a diff.
create table if not exists warmth_studio_private.edits(
  n bigint generated always as identity primary key,
  project uuid not null references warmth_studio_private.projects on delete cascade,
  proposer uuid not null references public.warmth_link_profiles on delete cascade,
  at timestamptz not null default now(),
  base int not null check(base>0),
  path text not null check(char_length(path)<=24),
  before_value text not null check(char_length(before_value)<=800),
  after_value text not null check(char_length(after_value)<=800),
  state text not null default 'pending' check(state in ('pending','accepted','rejected','withdrawn')),
  decided_at timestamptz,
  applied int,
  check(before_value<>after_value),
  check((applied is not null)=(state='accepted')),
  unique(project,applied)
);
create index if not exists studio_changes on warmth_studio_private.edits(project,n desc);
create unique index if not exists studio_pending on warmth_studio_private.edits(project,proposer,path) where state='pending';
create table if not exists warmth_studio_private.receipts(
  pid uuid not null references public.warmth_link_profiles on delete cascade,
  nonce uuid not null,project uuid not null references warmth_studio_private.projects on delete cascade,
  op text not null, tick int not null, revision int not null,
  signature bytea not null, at timestamptz not null default now(),
  primary key(pid,nonce),unique(project,tick)
);
alter table warmth_studio_private.projects enable row level security;
alter table warmth_studio_private.edits enable row level security;
alter table warmth_studio_private.receipts enable row level security;
revoke all on all tables in schema warmth_studio_private from public,anon,authenticated,service_role;
revoke all on all sequences in schema warmth_studio_private from public,anon,authenticated,service_role;

create or replace function warmth_studio_private.visible(x warmth_studio_private.projects,who uuid)
returns boolean language sql stable set search_path='' as $$
  select warmth_link_private.pair_visible(who,x.host,x.guest,x.host_since,x.guest_since,x.room,x.invite,'studio',x.id)
$$;
create or replace function warmth_studio_private.phase(x warmth_studio_private.projects)
returns text language sql stable set search_path='' as $$
  select case when x.phase='offer' and x.created_at+interval '1 day'<=statement_timestamp() then 'expired'
              when x.phase='open' and x.updated_at+interval '30 days'<=statement_timestamp() then 'expired'
              else x.phase end
$$;
create or replace function warmth_studio_private.digest(title0 text,doc jsonb)
returns text language sql immutable set search_path='' as $$
  select encode(sha256(convert_to(jsonb_build_array(title0,doc)::text,'UTF8')),'hex')
$$;

-- Project data has no Link message text, device paths, actor cards or
-- rehearsal progress. Even licensed manuscripts must pass the text filter.
create or replace function warmth_studio_private.validate(kind0 text,title0 text,doc jsonb)
returns void language plpgsql immutable set search_path='' as $$
declare entry jsonb; words text:=''; count0 int:=0;
begin
  if kind0 is null or kind0 not in ('text','stage') or title0 is null or doc is null or
    jsonb_typeof(doc) is distinct from 'object' or octet_length(doc::text)>196608 then
    raise exception 'LINK_STUDIO_DOCUMENT: 請核對作品格式及大小';
  end if;
  perform warmth_air_private.stage_text(to_jsonb(title0),60);
  if kind0='stage' then
    perform warmth_air_private.validate_script(doc);
    -- A collaborative script must round-trip through the local director.
    -- PostgreSQL counts code points, the existing file format counts UTF-16
    -- code units. The JSONB representation includes separator whitespace,
    -- so bound the stored form conservatively before accepting the change.
    if octet_length(doc::text)>131072 or exists(
      with scenes as (select value s from jsonb_array_elements(doc->'scenes')),
      fields as (
        select value->>'name' v,32 lim from jsonb_array_elements(doc->'roles')
        union all select s->>'title',60 from scenes
        union all select value->>'text',600 from scenes,jsonb_array_elements(s->'lines')
        union all select value->>'caption',72 from scenes,jsonb_array_elements(s->'choices'))
      select from fields where char_length(v)+regexp_count(v,U&'[\+010000-\+10FFFF]')>lim
    ) then raise exception 'LINK_FESTIVAL_SCRIPT: 超出劇本欄位或容量上限'; end if;
    select string_agg(z.v#>>'{}',' ') into words
      from jsonb_path_query(doc,'$.** ? (@.type() == "string")'::jsonpath) z(v);
  else
    if doc-array['format','lines']<>'{}'::jsonb or doc->>'format' is distinct from 'warmth.text/1'
        or jsonb_typeof(doc->'lines') is distinct from 'array' then
      raise exception 'LINK_STUDIO_DOCUMENT: 文字稿格式有誤';
    end if;
    if jsonb_array_length(doc->'lines') not between 1 and 120 then
      raise exception 'LINK_STUDIO_DOCUMENT: 文字稿限一百二十段';
    end if;
    for entry in select value from jsonb_array_elements(doc->'lines') loop
      if entry='""'::jsonb then words:=words||chr(10);continue;end if;
      words:=words||warmth_air_private.stage_text(entry,800)||chr(10);
      count0:=count0+1;
    end loop;
    if count0=0 or char_length(words)>8001 then raise exception 'LINK_STUDIO_DOCUMENT: 請檢查字數'; end if;
  end if;
  if normalize(title0||' '||words,NFKC) ~ '[0-9]{6,}' then
    raise exception 'LINK_SAFETY: 請移除長數字與聯絡資料';
  end if;
  perform public.warmth_link__safe(title0||' '||words);
end $$;

-- Canonical paths use zero-based indices. An exact format whitelist is
-- vital: an empty role note must never be a valid editing target.
create or replace function warmth_studio_private.path(kind0 text,code text)
returns text[] language plpgsql immutable set search_path='' as $$
declare k text[];
begin
  if code is null or char_length(code)>24 then raise exception 'LINK_STUDIO_FIELD: 欄位不存在';end if;
  k:=string_to_array(code,'.');
  if kind0='text' and code~'^text\.(0|[1-9][0-9]{0,2})$' then
    return array['lines',k[2]];
  elsif kind0='stage' then
    if code~'^(name|scene|set)\.(0|[1-9][0-9]?)$' then
      if k[1]='name' then return array['roles',k[2],'name']; end if;
      return array['scenes',k[2],case when k[1]='scene' then 'title' else 'set' end];
    elsif code~'^(line|role|feeling|caption|to)\.(0|[1-9][0-9]?)\.(0|[1-9][0-9]?)$' then
      return array['scenes',k[2],case when k[1] in ('caption','to') then 'choices' else 'lines' end,
        k[3],case when k[1]='line' then 'text' else k[1] end];
    end if;
  end if;
  raise exception 'LINK_STUDIO_FIELD: 欄位不存在';
end $$;

create or replace function warmth_studio_private.value_at(x warmth_studio_private.projects,code text)
returns text language plpgsql immutable set search_path='' as $$
declare v text;
begin
  if code='title' then return x.title; end if;
  v:=x.body#>>warmth_studio_private.path(x.kind,code);
  if v is null then raise exception 'LINK_STUDIO_FIELD: 欄位不存在'; end if;
  return v;
end $$;
create or replace function warmth_studio_private.amend(x warmth_studio_private.projects,code text,old0 text,new0 text)
returns warmth_studio_private.projects language plpgsql immutable set search_path='' as $$
begin
  if old0 is null or new0 is null or char_length(new0)>800 or old0=new0 then
    raise exception 'LINK_STUDIO_FIELD: 請檢查修改內容';
  end if;
  if warmth_studio_private.value_at(x,code) is distinct from old0 then
    raise exception 'LINK_STUDIO_CONFLICT: 這段已經變更';
  end if;
  if code='title' then x.title:=new0;
  else x.body:=jsonb_set(x.body,warmth_studio_private.path(x.kind,code),to_jsonb(new0),false);
  end if;
  perform warmth_studio_private.validate(x.kind,x.title,x.body);
  x.digest:=warmth_studio_private.digest(x.title,x.body);
  return x;
end $$;

create or replace function warmth_studio_private.receipt(who uuid,nonce0 uuid,sig bytea)
returns jsonb language plpgsql set search_path='' as $$
declare r warmth_studio_private.receipts; x warmth_studio_private.projects;
begin
  if nonce0 is null then raise exception 'LINK_STUDIO_REQUEST: 請求編號有誤'; end if;
  perform pg_advisory_xact_lock(hashtextextended('studio:'||who::text,0));
  select * into r from warmth_studio_private.receipts where pid=who and nonce=nonce0;
  if not found then return null; end if;
  if r.signature is distinct from sig then raise exception 'LINK_STUDIO_REQUEST: 請求內容已改變'; end if;
  select * into x from warmth_studio_private.projects where id=r.project;
  if not found or not warmth_studio_private.visible(x,who) then raise exception 'LINK_STUDIO_ACCESS: 無權開啟這份合作'; end if;
  return jsonb_build_object('id',r.project,'tick',r.tick,'revision',r.revision,'duplicate',true);
end $$;
create or replace function warmth_studio_private.commit_action(
  x warmth_studio_private.projects,who uuid,nonce0 uuid,sig bytea,op0 text
) returns jsonb language plpgsql set search_path='' as $$
begin
  insert into warmth_studio_private.receipts(pid,nonce,project,signature,op,tick,revision)
    values(who,nonce0,x.id,sig,op0,x.tick,x.revision);
  perform public.warmth_link__wake(array[x.host,x.guest],'studio');
  return jsonb_build_object('id',x.id,'tick',x.tick,'revision',x.revision,'duplicate',false);
end $$;

-- Public representations start with metadata only. Invitations never carry
-- draft titles, snippets or author contact details into a private message.
create or replace function warmth_studio_private.cover(x warmth_studio_private.projects,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',x.id,'seq',x.seq::text,'kind',x.kind,'phase',s.phase,
    'host',x.host=who,'peer',p.nickname,'remark',f.remark,'revision',x.revision,'tick',x.tick,
    'title',case when s.phase='open' or (s.phase='offer' and x.host=who) then x.title else '' end,
    'at',x.updated_at,'until',case when s.phase='open' then x.updated_at+interval '30 days'
      when s.phase='offer' then x.created_at+interval '1 day' end,
    'waiting',case when s.phase='open' then (select count(*) from warmth_studio_private.edits e
      where e.project=x.id and e.state='pending' and e.proposer<>who) else 0 end)
    from public.warmth_link_profiles p join public.warmth_link_friends f on f.user_id=who and f.friend_id=p.id
    cross join lateral (select warmth_studio_private.phase(x) phase) s
    where p.id=case when x.host=who then x.guest else x.host end
$$;
-- Optimistic merge by field. An edit to a different line may land without
-- invalidating the proposal, but any intervening write to the same field
-- (even a change back to the original text) requires a fresh proposal.
create or replace function warmth_studio_private.replaced(pid0 uuid,code text,base0 int)
returns boolean language sql stable set search_path='' as $$
  select exists(select from warmth_studio_private.edits e
    where e.project=pid0 and e.path=code and e.applied>base0)
$$;

create or replace function warmth_studio_private.change_card(x warmth_studio_private.projects,e warmth_studio_private.edits,who uuid)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('id',e.n::text,'mine',e.proposer=who,'path',e.path,'state',e.state,
    'before',e.before_value,'after',e.after_value,'base',e.base,'applied',e.applied,'at',e.at,'decision',e.decided_at,
    'conflict',case when e.state='pending' then warmth_studio_private.replaced(x.id,e.path,e.base)
      or warmth_studio_private.value_at(x,e.path) is distinct from e.before_value else false end)
$$;

create or replace function public.warmth_link_studio_peers()
returns jsonb language sql stable security definer set search_path='' as $$
  select public.warmth_link_play_peers()
$$;
create or replace function public.warmth_link_studio_list(p_filter text,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); result jsonb;
begin
  if p_filter is null or p_filter not in ('desk','inbox','archive') then
    raise exception 'LINK_STUDIO_INPUT: 請選擇清單';
  end if;
  select coalesce(jsonb_agg(item order by seq desc),'[]') into result from (
    select a.seq,warmth_studio_private.cover(a,who) item
      from warmth_studio_private.projects a
      where who in (a.host,a.guest) and (p_before is null or a.seq<p_before)
        and (case when p_filter='archive' then warmth_studio_private.phase(a) in ('expired','closed','declined')
                  when p_filter='inbox' then a.guest=who and warmth_studio_private.phase(a)='offer'
                  else warmth_studio_private.phase(a) in ('open','offer') end)
        and warmth_studio_private.visible(a,who)
      order by a.seq desc limit 21
  ) entries;
  return jsonb_build_object('items',result-20,'next',case when jsonb_array_length(result)>20 then result#>>'{19,seq}' end);
end $$;

create or replace function public.warmth_link_studio_state(p_id uuid,p_known int default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  x warmth_studio_private.projects;
  result jsonb; pending jsonb;
begin
  select * into x from warmth_studio_private.projects where id=p_id;
  if not found or not warmth_studio_private.visible(x,who) then
    raise exception 'LINK_STUDIO_ACCESS: 請核對好友、邀請與私聊設定';
  end if;
  result:=warmth_studio_private.cover(x,who);
  if result->>'phase'<>'open' then return result;end if;
  if p_known=x.tick then return result||'{"same":true}'::jsonb;end if;
  select coalesce(jsonb_agg(warmth_studio_private.change_card(x,e,who) order by e.n desc),'[]') into pending
    from warmth_studio_private.edits e where e.project=x.id and e.state='pending';
  return result||jsonb_build_object('body',x.body,'digest',x.digest,'changes',pending);
end $$;

create or replace function public.warmth_link_studio_history(p_id uuid,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); x warmth_studio_private.projects; result jsonb;
begin
  select * into x from warmth_studio_private.projects where id=p_id;
  if not found or not warmth_studio_private.visible(x,who) or warmth_studio_private.phase(x)<>'open' then
    raise exception 'LINK_STUDIO_ACCESS: 目前無法讀取記錄';
  end if;
  select coalesce(jsonb_agg(row0 order by n desc),'[]') into result from (
    select e.n,warmth_studio_private.change_card(x,e,who) row0 from warmth_studio_private.edits e where
      e.project=x.id and e.state<>'pending' and (p_before is null or e.n<p_before) order by e.n desc limit 21
  ) page;
  return jsonb_build_object('id',x.id,'tick',x.tick,'items',result-20,'next',
    case when jsonb_array_length(result)>20 then result#>>'{19,id}' end);
end $$;

-- Status lookup is safe across a tab restart: the nonce cannot authorise
-- an invitation, a merge, a deletion or a write.
create or replace function public.warmth_link_studio_lookup(p_nonce uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); found0 jsonb;
begin
  select jsonb_build_object('received',true,'id',x.id,'op',r.op,'tick',r.tick,'revision',r.revision) into found0
    from warmth_studio_private.receipts r join warmth_studio_private.projects x on x.id=r.project
    where r.pid=who and r.nonce=p_nonce and warmth_studio_private.visible(x,who);
  return coalesce(found0,'{"received":false}'::jsonb);
end $$;


-- Immediately hide abandoned desks by deadline even if nobody returns.
-- New activity scavenges a bounded batch with no always-on worker.
create or replace function warmth_studio_private.sweep()
returns void language plpgsql set search_path='' as $$
declare old_ids uuid[];
begin
  select array_agg(q.id) into old_ids from (
    select p.id from warmth_studio_private.projects p
      where p.body is not null and ((p.phase='offer' and p.updated_at<=now()-interval '1 day')
        or (p.phase='open' and p.updated_at<=now()-interval '30 days'))
      order by p.updated_at limit 24 for update skip locked) q;
  if old_ids is null then return;end if;
  delete from warmth_studio_private.edits where project=any(old_ids);
  update warmth_studio_private.projects set phase='expired',body=null,digest='',title='',tick=tick+1
    where id=any(old_ids);
end $$;
create or replace function public.warmth_link_studio_offer(
  p_me uuid,p_friend uuid,p_kind text,p_title text,p_body jsonb,p_nonce uuid,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); rid uuid;
  a timestamptz; b timestamptz; x warmth_studio_private.projects;
  invite0 public.warmth_link_messages; key0 uuid:=gen_random_uuid(); seal text; sig bytea; prev jsonb; txt text;
begin
  if p_me is distinct from who or p_confirm is not true or p_friend is null or p_friend=who then
    raise exception 'LINK_STUDIO_CONFIRM: 請核對邀請對象與內容';
  end if;
  if p_body is null or octet_length(p_body::text)>196608 or char_length(p_title)>60 or
     p_kind is null or p_kind not in ('stage','text') then
    raise exception 'LINK_STUDIO_DOCUMENT: 請檢查標題和稿件大小';
  end if;
  seal:=warmth_studio_private.digest(p_title,p_body);
  sig:=sha256(convert_to(jsonb_build_array('offer',p_friend,p_kind,seal)::text,'UTF8'));
  prev:=warmth_studio_private.receipt(who,p_nonce,sig);
  if prev is not null then return prev; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text,1));
  if not public.warmth_link__is_friend(who,p_friend) or public.warmth_link__is_blocked(who,p_friend) then
    raise exception 'LINK_STUDIO_ACCESS: 請核對好友與邀請權限';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('quill:'||least(who,p_friend)::text||greatest(who,p_friend)::text,0));
  rid:=public.warmth_link__direct_room(who,p_friend);
  perform 1 from public.warmth_link_rooms where id=rid for update;
  if public.warmth_link__peer(rid,who) is distinct from p_friend then
    raise exception 'LINK_STUDIO_ACCESS: 請核對好友與邀請權限';
  end if;
  select created_at into a from public.warmth_link_friends where user_id=who and friend_id=p_friend
    and messages_on and invites_on;
  select created_at into b from public.warmth_link_friends where user_id=p_friend and friend_id=who
    and messages_on and invites_on;
  if a is null or b is null then raise exception 'LINK_STUDIO_ACCESS: 雙方都要開啟私聊與邀請'; end if;
  if exists(select from warmth_studio_private.projects p where p.room=rid and p.kind=p_kind and p.digest=seal
      and warmth_studio_private.phase(p) in ('open','offer') and warmth_studio_private.visible(p,who)) then
    raise exception 'LINK_STUDIO_EXISTS: 已經有同樣的合作';
  end if;
  perform public.warmth_link__hit(who,'invite',6,'1 minute','邀請過於頻繁');
  perform public.warmth_link__hit(who,'studio_day',10,'1 day','今天的合作邀請已達上限');
  perform warmth_studio_private.validate(p_kind,p_title,p_body);
  perform warmth_studio_private.sweep();
  txt:='ANGEL Studio · '||case p_kind when 'stage' then '共同編劇' else '共同寫作' end;
  invite0:=public.warmth_link__post(rid,who,'activity',txt,
    jsonb_build_object('type','studio','activity',key0,'kind',p_kind),
    'studio-'||p_nonce::text,txt);
  insert into warmth_studio_private.projects(id,host,guest,room,invite,host_since,guest_since,kind,title,body,digest)
    values(key0,who,p_friend,rid,invite0.id,a,b,p_kind,p_title,p_body,seal) returning * into x;
  if warmth_studio_private.visible(x,who) is not true then
    raise exception 'LINK_STUDIO_ACCESS: 請核對好友與邀請權限';
  end if;
  return warmth_studio_private.commit_action(x,who,p_nonce,sig,'offer');
end $$;


create or replace function public.warmth_link_studio_propose(
  p_id uuid,p_me uuid,p_nonce uuid,p_base int,p_path text,p_old text,p_new text,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); x warmth_studio_private.projects; sig bytea; prev jsonb;
begin
  if p_me is distinct from who or p_confirm is not true then
    raise exception 'LINK_STUDIO_CONFIRM: 請確認這項修改';
  end if;
  if p_id is null or p_base is null or p_base<1 or p_path is null or char_length(p_path)>24 or
    p_old is null or p_new is null or char_length(p_old)>800 or char_length(p_new)>800 then
    raise exception 'LINK_STUDIO_FIELD: 修改資料格式有誤';
  end if;
  sig:=sha256(convert_to(jsonb_build_array('propose',p_id,p_base,p_path,p_old,p_new)::text,'UTF8'));
  prev:=warmth_studio_private.receipt(who,p_nonce,sig);
  if prev is not null then return prev;end if;
  select * into x from warmth_studio_private.projects where id=p_id for update;
  if not found or not warmth_studio_private.visible(x,who) or warmth_studio_private.phase(x)<>'open' then
    raise exception 'LINK_STUDIO_ACCESS: 請核對邀請與合作狀態';
  end if;
  if p_base>x.revision or warmth_studio_private.replaced(x.id,p_path,p_base) then
    raise exception 'LINK_STUDIO_CONFLICT: 這段已經變更，請重新核對';
  end if;
  if exists(select from warmth_studio_private.edits e where e.project=x.id and e.path=p_path
    and e.proposer=who and e.state='pending') then
    raise exception 'LINK_STUDIO_PENDING: 你已在這個段落提出過修改';
  end if;
  if (select count(*) from warmth_studio_private.edits e where e.project=x.id and e.proposer=who and e.state='pending')>=12 then
    raise exception 'LINK_STUDIO_LIMIT: 請先核對或撤回未決提案';
  end if;
  perform public.warmth_link__hit(who,'studio_propose',30,'1 minute','提案過於頻繁');
  perform public.warmth_link__hit(who,'studio_daily_edits',300,'1 day','今天的提案已達上限');
  perform warmth_studio_private.amend(x,p_path,p_old,p_new);
  insert into warmth_studio_private.edits(project,proposer,base,path,before_value,after_value)
    values(x.id,who,p_base,p_path,p_old,p_new);
  update warmth_studio_private.projects set updated_at=clock_timestamp(),tick=tick+1 where id=x.id returning * into x;
  return warmth_studio_private.commit_action(x,who,p_nonce,sig,'propose');
end $$;

create or replace function public.warmth_link_studio_act(
  p_id uuid,p_me uuid,p_nonce uuid,p_tick int,p_op text,p_edit bigint,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); x warmth_studio_private.projects;
  e warmth_studio_private.edits; sig bytea; prev jsonb; ph text; at0 timestamptz;
begin
  if p_me is distinct from who or p_confirm is not true then raise exception 'LINK_STUDIO_CONFIRM: 請確認操作';end if;
  if p_op is null or p_op not in ('join','decline','close','accept','reject','withdraw')
    or (p_op in ('accept','reject','withdraw'))<>(p_edit is not null) or p_tick is null or p_tick<1 then
    raise exception 'LINK_STUDIO_INPUT: 請核對操作';
  end if;
  sig:=sha256(convert_to(jsonb_build_array('act',p_id,p_tick,p_op,p_edit)::text,'UTF8'));
  prev:=warmth_studio_private.receipt(who,p_nonce,sig);
  if prev is not null then return prev; end if;
  select * into x from warmth_studio_private.projects where id=p_id for update;
  if not found or not warmth_studio_private.visible(x,who) then
    raise exception 'LINK_STUDIO_ACCESS: 請核對好友與邀請權限';
  end if;
  at0:=clock_timestamp();
  ph:=warmth_studio_private.phase(x);
  if x.tick<>p_tick or ph not in ('offer','open') then raise exception 'LINK_STUDIO_CHANGED: 合作狀態已變更'; end if;
  if p_op in ('decline','join') then
    if ph<>'offer' or who<>x.guest then raise exception 'LINK_STUDIO_ACCESS: 只有受邀人可回覆'; end if;
    x.phase:=case p_op when 'join' then 'open' else 'declined' end;
  elsif p_op='close' then
    if ph='offer' and who<>x.host then raise exception 'LINK_STUDIO_ACCESS: 只有邀請人可取消';end if;
    x.phase:='closed';
  else
    if ph<>'open' then raise exception 'LINK_STUDIO_ACCESS: 尚未開始合作';end if;
    select * into e from warmth_studio_private.edits where n=p_edit and project=x.id and state='pending' for update;
    if not found then raise exception 'LINK_STUDIO_CHANGED: 提案已變更';end if;
    if (p_op='withdraw')<>(e.proposer=who) then
      raise exception 'LINK_STUDIO_ACCESS: 只能核對對方的提案，或撤回自己的提案';
    end if;
    perform public.warmth_link__hit(who,'studio_decision',60,'1 minute','核對次數過多');
    if p_op='accept' then
      if warmth_studio_private.replaced(x.id,e.path,e.base) then
        raise exception 'LINK_STUDIO_CONFLICT: 這段已經變更，請重新提案';
      end if;
      x:=warmth_studio_private.amend(x,e.path,e.before_value,e.after_value);
      x.revision:=x.revision+1;
    end if;
    update warmth_studio_private.edits set
      state=case p_op when 'accept' then 'accepted' when 'reject' then 'rejected' else 'withdrawn' end,
      decided_at=at0,applied=case when p_op='accept' then x.revision end
      where n=e.n;
  end if;
  if x.phase in ('declined','closed') then
    delete from warmth_studio_private.edits where project=x.id;
    x.body:=null;x.title:='';x.digest:='';
  end if;
  update warmth_studio_private.projects set phase=x.phase,body=x.body,title=x.title,digest=x.digest,
    revision=x.revision,updated_at=at0,tick=tick+1 where id=x.id returning * into x;
  return warmth_studio_private.commit_action(x,who,p_nonce,sig,p_op);
end $$;


-- Grant only the checked entry points.
revoke all on all functions in schema warmth_studio_private from public,anon,authenticated,service_role;
revoke all on function public.warmth_link_studio_peers(),
  public.warmth_link_studio_list(text,bigint),
  public.warmth_link_studio_state(uuid,int),
  public.warmth_link_studio_history(uuid,bigint),
  public.warmth_link_studio_lookup(uuid),
  public.warmth_link_studio_offer(uuid,uuid,text,text,jsonb,uuid,boolean),
  public.warmth_link_studio_propose(uuid,uuid,uuid,int,text,text,text,boolean),
  public.warmth_link_studio_act(uuid,uuid,uuid,int,text,bigint,boolean) from public,anon,authenticated;
grant execute on function public.warmth_link_studio_peers(),
  public.warmth_link_studio_list(text,bigint),
  public.warmth_link_studio_state(uuid,int),
  public.warmth_link_studio_history(uuid,bigint),
  public.warmth_link_studio_lookup(uuid),
  public.warmth_link_studio_offer(uuid,uuid,text,text,jsonb,uuid,boolean),
  public.warmth_link_studio_propose(uuid,uuid,uuid,int,text,text,text,boolean),
  public.warmth_link_studio_act(uuid,uuid,uuid,int,text,bigint,boolean) to authenticated;
notify pgrst, 'reload schema';
commit;

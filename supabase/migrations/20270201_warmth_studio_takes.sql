-- Short, asynchronous rehearsal clips between two consenting coauthors.
-- Existing offer, membership, account, change ticks and durable receipts.
-- Raw media is never returned from a list, state, wake or receipt.
begin;
set local lock_timeout='5s';

create table if not exists warmth_studio_private.passes(
  project uuid primary key references warmth_studio_private.projects(id) on delete cascade,
  owner_mode text not null default 'off' check(owner_mode in('off','audio','video')),
  writer_mode text not null default 'off' check(writer_mode in('off','audio','video')),
  until_at timestamptz not null default clock_timestamp()+interval '1 day',
  check(owner_mode<>'off' or writer_mode<>'off')
);
create index if not exists studio_pass_expiry on warmth_studio_private.passes(until_at);

-- Each eighth of a second contains 2,000 mono PCM16 samples and/or one
-- 160x90 (or 90x160) RGB565 frame. No user-supplied codec, MIME or URL.
create table if not exists warmth_studio_private.takes(
  id uuid primary key default gen_random_uuid(),
  project uuid not null references warmth_studio_private.passes(project) on delete cascade,
  author uuid not null references public.warmth_link_profiles(id) on delete cascade,
  path text not null check(length(path)<=24), revision integer not null check(revision>0),
  frames integer not null check(frames between 4 and 48),
  shape text not null check(shape in('audio','wide','tall')),
  sound boolean not null, data bytea not null, at timestamptz not null default clock_timestamp(),
  check(shape<>'audio' or sound),
  check(octet_length(data)=frames*(case when sound then 4000 else 0 end+case when shape='audio' then 0 else 28800 end)),
  unique(project,author)
);
create index if not exists studio_take_author on warmth_studio_private.takes(author);

create table if not exists warmth_studio_private.marks(
  clip uuid not null references warmth_studio_private.takes(id) on delete cascade,
  author uuid not null references public.warmth_link_profiles(id) on delete cascade,
  frame int not null check(frame between 0 and 47),
  note text not null check(note in ('keep','pause','slower','faster','repeat','clearer','framing')),
  primary key(clip,author,frame)
);
alter table warmth_studio_private.passes enable row level security;
alter table warmth_studio_private.takes enable row level security;
alter table warmth_studio_private.marks enable row level security;
revoke all on warmth_studio_private.passes,warmth_studio_private.takes,warmth_studio_private.marks
  from public,anon,authenticated,service_role;

create or replace function warmth_studio_private.sharing(permit warmth_studio_private.passes)
returns text language sql immutable set search_path='' as $$
  select case when permit.project is null or 'off' in (permit.owner_mode,permit.writer_mode) then 'off'
    when permit.owner_mode='video' and permit.writer_mode='video' then 'video' else 'audio' end
$$;
-- Deadline checks apply even if the cleanup batch hasn't run. State includes
-- only numeric markers, revision/path and format, never a recording.
create or replace function warmth_studio_private.samples(x warmth_studio_private.projects,who uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  permit warmth_studio_private.passes; result jsonb:='[]'; mode0 text;
begin
  select * into permit from warmth_studio_private.passes where project=x.id and until_at>statement_timestamp();
  mode0:=warmth_studio_private.sharing(permit);
  if mode0<>'off' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',a.id,'mine',a.author=who,'path',a.path,'revision',a.revision,
      'shape',a.shape,'frames',a.frames,'sound',a.sound,'at',a.at,
      'marks',(select coalesce(jsonb_agg(jsonb_build_object('mine',m.author=who,'frame',m.frame,'note',m.note)
        order by m.frame,m.author=who desc),'[]') from warmth_studio_private.marks m where m.clip=a.id)
      ) order by a.author=who desc),'[]') into result
      from warmth_studio_private.takes a where a.project=x.id and (a.shape='audio' or mode0='video');
  end if;
  return jsonb_build_object('v',1,'own',coalesce(case when x.host=who then permit.owner_mode else permit.writer_mode end,'off'),
    'peer',coalesce(case when x.host=who then permit.writer_mode else permit.owner_mode end,'off'),
    'mode',mode0,'items',result,'until',permit.until_at,'now',statement_timestamp());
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
  result:=result||jsonb_build_object('samples',warmth_studio_private.samples(x,who));
  if p_known=x.tick then return result||'{"same":true}'::jsonb;end if;
  select coalesce(jsonb_agg(warmth_studio_private.change_card(x,e,who) order by e.n desc),'[]') into pending
    from warmth_studio_private.edits e where e.project=x.id and e.state='pending';
  return result||jsonb_build_object('body',x.body,'digest',x.digest,'changes',pending);
end $$;

-- Closing, blocking, unfriending or disabling messages/invites is permanent
-- for this grant. Re-enabling the friendship never resumes media exchange.
create or replace function warmth_studio_private.drop_passes()
returns trigger language plpgsql security definer set search_path='' as $$
declare a uuid; b uuid;
begin
  if tg_table_name='projects' then
    delete from warmth_studio_private.passes where project=new.id;
    return new;
  elsif tg_table_name='warmth_link_blocks' then
    a:=new.user_id;b:=new.blocked_id;
  else
    a:=old.user_id;b:=old.friend_id;
  end if;
  delete from warmth_studio_private.passes p using warmth_studio_private.projects x where p.project=x.id
    and ((x.host=a and x.guest=b) or (x.host=b and x.guest=a));
  return null;
end $$;
drop trigger if exists studio_close_passes on warmth_studio_private.projects;
create trigger studio_close_passes after update of phase on warmth_studio_private.projects
  for each row when(new.phase<>'open') execute function warmth_studio_private.drop_passes();
drop trigger if exists studio_block_passes on public.warmth_link_blocks;
create constraint trigger studio_block_passes after insert on public.warmth_link_blocks
  deferrable initially deferred for each row execute function warmth_studio_private.drop_passes();
drop trigger if exists studio_disconnect_passes on public.warmth_link_friends;
create trigger studio_disconnect_passes after delete on public.warmth_link_friends
  for each row execute function warmth_studio_private.drop_passes();
drop trigger if exists studio_disable_passes on public.warmth_link_friends;
create trigger studio_disable_passes after update of messages_on,invites_on on public.warmth_link_friends
  for each row when(not new.messages_on or not new.invites_on) execute function warmth_studio_private.drop_passes();

-- No bearer URLs. Recheck both parties on every explicit preview. A stale
-- page cannot obtain the replacement uploaded by the same person.
create or replace function public.warmth_link_studio_listen(
  p_id uuid,p_me uuid,p_tick int,p_clip uuid
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  x warmth_studio_private.projects; permit warmth_studio_private.passes;
  mode0 text; item warmth_studio_private.takes;
begin
  -- Serialize an account's read allowance across tabs and projects.
  -- A revocation already taking the desk lock wins over a stale read.
  perform pg_advisory_xact_lock(hashtextextended('studio:'||who::text,0));
  select * into x from warmth_studio_private.projects where id=p_id and who in (host,guest) for share;
  if not found or p_me is distinct from who or not warmth_studio_private.visible(x,who)
     or warmth_studio_private.phase(x)<>'open' then raise exception 'LINK_STUDIO_ACCESS: 無法讀取這份試錄'; end if;
  if x.tick is distinct from p_tick then raise exception 'LINK_STUDIO_CHANGED: 合作進度已更新'; end if;
  select * into permit from warmth_studio_private.passes where project=x.id and until_at>clock_timestamp() for share;
  mode0:=warmth_studio_private.sharing(permit);
  if mode0='off' then raise exception 'LINK_STUDIO_OPTIN: 試錄授權已失效'; end if;
  select * into item from warmth_studio_private.takes where project=x.id and id=p_clip
    and (shape='audio' or mode0='video');
  if not found then raise exception 'LINK_STUDIO_CHANGED: 找不到試錄'; end if;
  perform public.warmth_link__hit(who,'studio_listen',20,'1 minute','讀取次數過多，請稍後再試');
  if permit.until_at<=clock_timestamp() then raise exception 'LINK_STUDIO_OPTIN: 試錄授權已失效'; end if;
  return jsonb_build_object('id',item.id,'tick',x.tick,'bytes',replace(encode(item.data,'base64'),E'\n',''),
    'now',clock_timestamp(),'until',permit.until_at);
end $$;
-- Mutating requests bind to the same desk tick, expiry and receipt
-- namespace as text edits. A response lost during upload never needs
-- automatic re-submission of the binary data.
create or replace function public.warmth_link_studio_sample(
  p_id uuid,p_me uuid,p_nonce uuid,p_tick int,p_op text,p_confirm boolean,
  p_until timestamptz,p_body jsonb,p_bytes text default ''
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); x warmth_studio_private.projects;
  permit warmth_studio_private.passes; item warmth_studio_private.takes;
  sig bytea; prev jsonb; mine boolean; mode0 text; choice text; line0 text;
  n int; raw bytea; shape0 text; sound0 boolean; bytes0 int; expired uuid[];
begin
  if p_me is distinct from who or p_confirm is not true then raise exception 'LINK_STUDIO_CONFIRM: 請先確認操作'; end if;
  if p_op is null or p_op not in('grant','revoke','post','remove','mark','unmark') or
     p_tick is null or p_tick<1 or p_id is null or p_nonce is null or p_bytes is null or
     (p_op<>'post' and p_bytes<>'') or octet_length(p_bytes)>2099200 or
     jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>512 then
    raise exception 'LINK_STUDIO_INPUT: 試錄格式或大小不符'; end if;
  sig:=sha256(convert_to(jsonb_build_array('sample',p_id,p_tick,p_op,extract(epoch from p_until),p_body)::text,'UTF8')
    ||sha256(convert_to(p_bytes,'UTF8')));
  prev:=warmth_studio_private.receipt(who,p_nonce,sig);
  if prev is not null then return prev; end if;
  select * into x from warmth_studio_private.projects where id=p_id for update;
  if not found or who not in(x.host,x.guest) or warmth_studio_private.phase(x)<>'open' then
    raise exception 'LINK_STUDIO_ACCESS: 無法操作這個工作室'; end if;
  -- Lock both directions in a consistent order before the grant row.
  perform 1 from public.warmth_link_friends where (user_id=x.host and friend_id=x.guest)
    or (user_id=x.guest and friend_id=x.host) order by user_id for share;
  if not warmth_studio_private.visible(x,who) then raise exception 'LINK_STUDIO_ACCESS: 請核對好友及邀請設定';end if;
  if p_tick<>x.tick then raise exception 'LINK_STUDIO_CHANGED: 合作進度已更新'; end if;
  mine:=x.host=who;
  select * into permit from warmth_studio_private.passes where project=p_id for update;
  if permit.until_at<=clock_timestamp() then
    delete from warmth_studio_private.passes where project=p_id;
    permit:=null;
  end if;
  if p_until is distinct from permit.until_at then raise exception 'LINK_STUDIO_CHANGED: 試錄授權已變動';end if;
  mode0:=warmth_studio_private.sharing(permit);
  if p_op='grant' then
    choice:=p_body->>'mode';
    if choice is null or choice not in('video','audio') or p_body-'mode'<>'{}'
       or coalesce(case when mine then permit.owner_mode else permit.writer_mode end,'off')<>'off' then
      raise exception 'LINK_STUDIO_OPTIN: 請重新核對分享範圍';end if;
    perform public.warmth_link__hit(who,'studio_grant',10,'1 hour','授權過於頻繁');
    -- Idle desks cannot serve expired data. Reclaim a bounded batch without
    -- touching active projects, receipts, or the original manuscripts.
    select array_agg(q.project) into expired from (select project from warmth_studio_private.passes
      where until_at<=clock_timestamp() order by until_at limit 12 for update skip locked) q;
    delete from warmth_studio_private.passes where project=any(expired);
    if permit.project is null then
      insert into warmth_studio_private.passes(project,owner_mode,writer_mode)
        values(p_id,case when mine then choice else 'off' end,case when mine then 'off' else choice end);
    else
      update warmth_studio_private.passes set owner_mode=case when mine then choice else owner_mode end,
        writer_mode=case when mine then writer_mode else choice end where project=p_id;
    end if;
  elsif p_op='revoke' then
    if p_body<>'{}' or permit.project is null then raise exception 'LINK_STUDIO_OPTIN: 試錄未開放'; end if;
    delete from warmth_studio_private.passes where project=p_id;
  else
    if mode0='off' then raise exception 'LINK_STUDIO_OPTIN: 試錄需雙方同意';end if;
    if p_op='post' then
      if p_body-array['path','frames','shape','sound','rights']<>'{}'
        or p_body->'rights' is distinct from 'true'::jsonb or jsonb_typeof(p_body->'path') is distinct from 'string'
        or jsonb_typeof(p_body->'frames') is distinct from 'number' or p_body->>'frames' !~ '^[1-9][0-9]?$'
        or jsonb_typeof(p_body->'shape') is distinct from 'string'
        or jsonb_typeof(p_body->'sound') is distinct from 'boolean' then
        raise exception 'LINK_STUDIO_INPUT: 請核對片段與授權'; end if;
      shape0:=p_body->>'shape';n:=(p_body->>'frames')::int;sound0:=(p_body->>'sound')::boolean;line0:=p_body->>'path';
      if not ((x.kind='text' and line0 like 'text.%') or (x.kind='stage' and line0 like 'line.%')) then
        raise exception 'LINK_STUDIO_FIELD: 請選擇台詞或段落';end if;
      if btrim(warmth_studio_private.value_at(x,line0))='' then
        raise exception 'LINK_STUDIO_FIELD: 請選擇有內容的一行';end if;
      if shape0 not in ('audio','tall','wide') or n not between 4 and 48 or (shape0='audio' and not sound0) then
        raise exception 'LINK_STUDIO_INPUT: 請核對試錄規格';end if;
      if shape0<>'audio' and mode0<>'video' then raise exception 'LINK_STUDIO_OPTIN: 雙方尚未同意影像';end if;
      if exists(select from warmth_studio_private.takes where project=p_id and author=who) then
        raise exception 'LINK_STUDIO_TAKEN: 請先撤回自己的上一段試錄';end if;
      bytes0:=n*((case when sound0 then 4000 else 0 end)+(case when shape0='audio' then 0 else 28800 end));
      if octet_length(p_bytes)<>4*((bytes0+2)/3) then raise exception 'LINK_STUDIO_INPUT: 片段長度不符';end if;
      begin
        raw:=decode(p_bytes,'base64');
      exception when data_exception then raise exception 'LINK_STUDIO_INPUT: 試錄格式錯誤';
      end;
      if octet_length(raw)<>bytes0 or replace(encode(raw,'base64'),E'\n','')<>p_bytes then
        raise exception 'LINK_STUDIO_INPUT: 不完整的試錄';end if;
      perform public.warmth_link__hit(who,'studio_take',8,'1 day','今天的試錄次數已達上限');
      perform public.warmth_link__hit(who,'upload',30,'1 day','今日附件已達上限');
      insert into warmth_studio_private.takes(project,author,path,revision,frames,shape,sound,data)
        values(x.id,who,line0,x.revision,n,shape0,sound0,raw);
    else
      if jsonb_typeof(p_body->'id') is distinct from 'string' then raise exception 'LINK_STUDIO_INPUT: 請選擇試錄';end if;
      select * into item from warmth_studio_private.takes where project=p_id and id::text=p_body->>'id';
      if not found or (item.shape<>'audio' and mode0<>'video') then raise exception 'LINK_STUDIO_CHANGED: 試錄已變動'; end if;
      if p_op='remove' then
        if item.author<>who or p_body-'id'<>'{}' then raise exception 'LINK_STUDIO_AUTHOR: 只能撤回自己的試錄'; end if;
        delete from warmth_studio_private.takes where id=item.id;
      else
        if jsonb_typeof(p_body->'frame') is distinct from 'number' or p_body->>'frame' !~ '^(0|[1-9][0-9]?)$'
          or (p_op='mark' and p_body-array['id','frame','note']<>'{}')
          or (p_op='unmark' and p_body-array['id','frame']<>'{}') then
          raise exception 'LINK_STUDIO_INPUT: 時間標記不正確'; end if;
        n:=(p_body->>'frame')::int;
        if n>=item.frames then raise exception 'LINK_STUDIO_INPUT: 時間超出範圍'; end if;
        perform public.warmth_link__hit(who,'studio_mark',30,'1 minute','標記過於頻繁');
        if p_op='mark' then
          choice:=p_body->>'note';
          if choice is null or choice not in ('keep','pause','slower','faster','repeat','clearer','framing')
            or (choice='framing' and item.shape='audio') then raise exception 'LINK_STUDIO_INPUT: 請選擇標記內容';end if;
          if (select count(*) from warmth_studio_private.marks where clip=item.id and author=who)>=8 then
            raise exception 'LINK_STUDIO_MARKS: 每人每段最多八個標記';end if;
          insert into warmth_studio_private.marks(clip,author,frame,note) values(item.id,who,n,choice) on conflict do nothing;
        else
          delete from warmth_studio_private.marks where clip=item.id and author=who and frame=n;
        end if;
        if not found then raise exception 'LINK_STUDIO_CHANGED: 標記已變動'; end if;
      end if;
    end if;
  end if;
  if p_op<>'revoke' and permit.until_at<=clock_timestamp() then raise exception 'LINK_STUDIO_OPTIN: 試錄授權已到期'; end if;
  -- A clip/timing mark changes the desk tick, never the manuscript revision.
  update warmth_studio_private.projects set tick=tick+1 where id=p_id returning * into x;
  return warmth_studio_private.commit_action(x,who,p_nonce,sig,'sample_'||p_op);
end $$;
revoke all on function warmth_studio_private.sharing(warmth_studio_private.passes),
  warmth_studio_private.samples(warmth_studio_private.projects,uuid),
  warmth_studio_private.drop_passes(),
  public.warmth_link_studio_state(uuid,int),
  public.warmth_link_studio_listen(uuid,uuid,int,uuid),
  public.warmth_link_studio_sample(uuid,uuid,uuid,int,text,boolean,timestamptz,jsonb,text)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_studio_state(uuid,int),
  public.warmth_link_studio_listen(uuid,uuid,int,uuid),
  public.warmth_link_studio_sample(uuid,uuid,uuid,int,text,boolean,timestamptz,jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;

-- Opt-in co-editing of a cut list. No file contents, paths, object URLs or media permissions.
begin;
set local lock_timeout='5s';

create table if not exists warmth_studio_private.cuts(
  project uuid primary key references warmth_studio_private.projects(id) on delete cascade,
  token uuid not null default gen_random_uuid(),
  host_on boolean not null, guest_on boolean not null,
  until_at timestamptz not null default clock_timestamp()+interval '1 day',
  version int not null default 0 check(version>=0),
  plan jsonb check(plan is null or octet_length(plan::text)<=49152),
  proposal jsonb check(proposal is null or octet_length(proposal::text)<=49152),
  by_host boolean,
  check(host_on or guest_on),
  check((version=0)=(plan is null)),
  check((by_host is null)=(proposal is null)),
  check((host_on and guest_on) or (plan is null and proposal is null))
);
create index if not exists studio_cut_expiry on warmth_studio_private.cuts(until_at);
alter table warmth_studio_private.cuts enable row level security;
revoke all on warmth_studio_private.cuts from public,anon,authenticated,service_role;

-- Match reel-model.mjs. No coercion of booleans, strings, fractional numbers
-- or nulls. JSONB drops duplicate keys before validation and storage.
create or replace function warmth_studio_private.cut_number(v jsonb,lo int,hi int)
returns int language plpgsql immutable set search_path='' as $$
begin
  if jsonb_typeof(v)='number' and (v#>>'{}') ~ '^(0|[1-9][0-9]{0,8})$' then
    if (v#>>'{}')::int between lo and hi then return (v#>>'{}')::int; end if;
  end if;
  raise exception 'LINK_STUDIO_CUT: 剪接數值超出範圍';
end $$;

create or replace function warmth_studio_private.cut_asset(a jsonb)
returns int language plpgsql immutable set search_path='' as $$
declare image boolean:=a->>'kind'='photo';
begin
  if jsonb_typeof(a) is distinct from 'object' then raise exception 'LINK_STUDIO_CUT: 請核對素材資料';end if;
  if a-array['hash','kind','ticks','bytes']<>'{}'::jsonb or (a->>'kind') is null
    or a->>'kind' not in ('photo','audio','video') or jsonb_typeof(a->'hash') is distinct from 'string'
    or a->>'hash' !~ '^[a-f0-9]{64}$' then raise exception 'LINK_STUDIO_CUT: 請核對素材指紋及種類';end if;
  perform warmth_studio_private.cut_number(a->'bytes',1,case when image then 12582912 else 67108864 end);
  return warmth_studio_private.cut_number(a->'ticks',case when image then 3000 else 3 end,3000);
end $$;

create or replace function warmth_studio_private.cut_text(v jsonb,lim int)
returns text language plpgsql immutable set search_path='' as $$
declare s text;
begin
  s:=warmth_air_private.stage_text(v,lim);
  -- Reject text that would change in normalize() after review.
  if s<>normalize(s,NFC) or s ~ U&'[\2028\2029]' or
     s ~ U&'^[[:space:]\00A0\1680\2000-\200A\202F\205F\3000\FEFF]|[[:space:]\00A0\1680\2000-\200A\202F\205F\3000\FEFF]$'
     or s ~* '(://|data:|javascript:|blob:|file:)' then
    raise exception 'LINK_STUDIO_CUT: 請檢查片名或字幕';
  end if;
  return s;
end $$;

create or replace function warmth_studio_private.validate_cut(doc jsonb)
returns void language plpgsql immutable set search_path='' as $$
declare
  line jsonb; a jsonb; music jsonb:=doc->'music'; media jsonb[]:='{}';
  words text; first_tick int; last_tick int; total int:=0; lim int; timed boolean;
  volume_limit int; meta record; total_bytes int:=0;
begin
  if jsonb_typeof(doc) is distinct from 'object' or octet_length(doc::text)>49152 then
    raise exception 'LINK_STUDIO_CUT: 請核對剪輯清單';end if;
  if doc-array['format','title','canvas','palette','clips','music']<>'{}'::jsonb
    or doc->>'format' is distinct from 'warmth.cut/1'
    or coalesce(doc->>'canvas','') not in('wide','tall','square')
    or coalesce(doc->>'palette','') not in('night','sea','rose')
    or jsonb_typeof(doc->'clips') is distinct from 'array' or music is null then
    raise exception 'LINK_STUDIO_CUT: 請核對畫面和清單格式';end if;
  words:=warmth_studio_private.cut_text(doc->'title',48);
  if jsonb_array_length(doc->'clips') not between 1 and 48 then
    raise exception 'LINK_STUDIO_CUT: 請選擇一至四十八段';end if;
  for line in select value from jsonb_array_elements(doc->'clips') loop
    if jsonb_typeof(line)<>'object' then raise exception 'LINK_STUDIO_CUT: 請核對片段';end if;
    if line-array['media','caption','from','to','fit','volume','fade']<>'{}'::jsonb
      or coalesce(line->>'fit','') not in('contain','cover') then
      raise exception 'LINK_STUDIO_CUT: 請核對片段格式';end if;
    a:=line->'media';
    if a='null'::jsonb then
      lim:=3000; timed:=false;
    else
      lim:=warmth_studio_private.cut_asset(a);
      timed:=a->>'kind'<>'photo';
      media:=array_append(media,a);
    end if;
    if a='null'::jsonb or line->'caption' is distinct from '""'::jsonb then
      words:=words||' '||warmth_studio_private.cut_text(line->'caption',80);
    end if;
    first_tick:=warmth_studio_private.cut_number(line->'from',0,case when timed then lim-3 else 0 end);
    last_tick:=warmth_studio_private.cut_number(line->'to',first_tick+3,lim);
    volume_limit:=case when timed then 100 else 0 end;
    perform warmth_studio_private.cut_number(line->'volume',0,volume_limit);
    perform warmth_studio_private.cut_number(line->'fade',0,least(20,(last_tick-first_tick)/2));
    total:=total+last_tick-first_tick;
  end loop;
  if total>3000 then raise exception 'LINK_STUDIO_CUT: 總長不能超過五分鐘'; end if;
  if music<>'null'::jsonb then
    if jsonb_typeof(music)<>'object' then raise exception 'LINK_STUDIO_CUT: 請核對配樂'; end if;
    a:=music->'media';
    if music-array['media','start','offset','volume']<>'{}'::jsonb or a->>'kind' is distinct from 'audio' then
      raise exception 'LINK_STUDIO_CUT: 請核對配樂格式';end if;
    lim:=warmth_studio_private.cut_asset(a);
    media:=array_append(media,a);
    perform warmth_studio_private.cut_number(music->'start',0,2997);
    perform warmth_studio_private.cut_number(music->'offset',0,lim-3);
    perform warmth_studio_private.cut_number(music->'volume',0,100);
  end if;
  for meta in select count(distinct v) as versions,max((v->>'bytes')::int) as bytes0
        from unnest(media) v group by v->>'hash' loop
    total_bytes:=total_bytes+meta.bytes0;
    if meta.versions<>1 or total_bytes>201326592 then raise exception 'LINK_STUDIO_CUT: 素材不一致或超過容量';end if;
  end loop;
  if normalize(words,NFKC) ~ '[0-9]{6,}' then raise exception 'LINK_SAFETY: 請移除長數字和聯絡資料'; end if;
  perform public.warmth_link__safe(words);
end $$;

-- Never resume a prior grant after closing, blocking or disabling invites.
create or replace function warmth_studio_private.drop_cuts()
returns trigger language plpgsql security definer set search_path='' as $$
declare a uuid; b uuid;
begin
  if tg_table_name='projects' then
    delete from warmth_studio_private.cuts where project=new.id;
    return new;
  elsif tg_table_name='warmth_link_blocks' then
    a:=new.user_id;b:=new.blocked_id;
  else
    a:=old.user_id;b:=old.friend_id;
  end if;
  delete from warmth_studio_private.cuts d using warmth_studio_private.projects x where d.project=x.id
    and ((x.host=a and x.guest=b) or (x.host=b and x.guest=a));
  return null;
end $$;
drop trigger if exists studio_close_cuts on warmth_studio_private.projects;
create trigger studio_close_cuts after update of phase on warmth_studio_private.projects
  for each row when(new.phase<>'open') execute function warmth_studio_private.drop_cuts();
drop trigger if exists studio_block_cuts on public.warmth_link_blocks;
create constraint trigger studio_block_cuts after insert on public.warmth_link_blocks
  deferrable initially deferred for each row execute function warmth_studio_private.drop_cuts();
drop trigger if exists studio_disconnect_cuts on public.warmth_link_friends;
create trigger studio_disconnect_cuts after delete on public.warmth_link_friends
  for each row execute function warmth_studio_private.drop_cuts();
drop trigger if exists studio_disable_cuts on public.warmth_link_friends;
create trigger studio_disable_cuts after update of messages_on,invites_on on public.warmth_link_friends
  for each row when(not new.messages_on or not new.invites_on) execute function warmth_studio_private.drop_cuts();

-- The shared cut is fetched explicitly. Other Studio surfaces (including
-- state, history and notifications) never fetch captions or fingerprints.
create or replace function public.warmth_link_studio_cut_view(
  p_id uuid,p_me uuid,p_tick int,p_known uuid default null
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); x warmth_studio_private.projects;
  d warmth_studio_private.cuts; r jsonb; host0 boolean; now0 timestamptz;
begin
  select * into x from warmth_studio_private.projects where id=p_id and who in(host,guest) for share;
  if not found or who is distinct from p_me or not warmth_studio_private.visible(x,who)
      or warmth_studio_private.phase(x)<>'open' then raise exception 'LINK_STUDIO_ACCESS: 無法讀取這份合作';end if;
  if p_tick is distinct from x.tick then raise exception 'LINK_STUDIO_CHANGED: 合作進度已更新';end if;
  host0:=x.host=who;
  select * into d from warmth_studio_private.cuts where project=x.id for share;
  now0:=clock_timestamp();
  r:=jsonb_build_object('v',1,'id',x.id,'tick',x.tick,'now',now0);
  if d.project is null or d.until_at<=now0 then return r||'{"token":null}'::jsonb;end if;
  r:=r||jsonb_build_object('token',d.token,'until',d.until_at);
  if p_known=d.token then return r||'{"same":true}'::jsonb;end if;
  return r||jsonb_build_object('own',case when host0 then d.host_on else d.guest_on end,
      'peer',case when host0 then d.guest_on else d.host_on end,'version',d.version,
      'plan',d.plan,'proposal',d.proposal,'mine',d.by_host=host0);
end $$;

-- Each mutation rotates the token, even when withdrawing and resubmitting
-- the same plan. A stale review cannot approve a replacement or new grant.
create or replace function public.warmth_link_studio_cut(
  p_id uuid,p_me uuid,p_nonce uuid,p_tick int,p_op text,p_confirm boolean,p_token uuid,p_body jsonb
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); x warmth_studio_private.projects;
  d warmth_studio_private.cuts; mine boolean; prev jsonb; sig bytea;
begin
  if p_me is distinct from who or p_confirm is not true then raise exception 'LINK_STUDIO_CONFIRM: 請先確認操作';end if;
  if p_id is null or p_nonce is null or p_tick is null or p_tick<1 or p_op is null
     or p_op not in('grant','revoke','submit','approve','withdraw','reject')
     or jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>49152
     or (p_op<>'submit' and p_body<>'{}'::jsonb) then raise exception 'LINK_STUDIO_INPUT: 請核對剪接操作';end if;
  sig:=sha256(convert_to(jsonb_build_array('cut',p_id,p_tick,p_op,p_token,p_body)::text,'UTF8'));
  prev:=warmth_studio_private.receipt(who,p_nonce,sig);
  if prev is not null then return prev; end if;
  select * into x from warmth_studio_private.projects where id=p_id and who in(host,guest) for update;
  if not found or warmth_studio_private.phase(x)<>'open' then raise exception 'LINK_STUDIO_ACCESS: 無法操作這份合作';end if;
  perform 1 from public.warmth_link_friends where (user_id=x.host and friend_id=x.guest)
    or (user_id=x.guest and friend_id=x.host) order by user_id for share;
  if not warmth_studio_private.visible(x,who) then raise exception 'LINK_STUDIO_ACCESS: 請核對好友及邀請設定';end if;
  if p_tick<>x.tick then raise exception 'LINK_STUDIO_CHANGED: 合作進度已更新';end if;
  mine:=x.host=who;
  select * into d from warmth_studio_private.cuts where project=p_id for update;
  if d.until_at<=clock_timestamp() then
    delete from warmth_studio_private.cuts where project=p_id;
    d:=null;
  end if;
  if d.token is distinct from p_token then raise exception 'LINK_STUDIO_CHANGED: 共同剪接已變動';end if;
  if p_op='grant' then
    if (case when mine then d.host_on else d.guest_on end) then
      raise exception 'LINK_STUDIO_OPTIN: 已開啟共同剪接';end if;
    perform public.warmth_link__hit(who,'studio_cut_grant',10,'1 hour','授權過於頻繁');
    delete from warmth_studio_private.cuts c using
      (select project from warmth_studio_private.cuts where until_at<=clock_timestamp() and project<>p_id
        order by until_at limit 12 for update skip locked) old0 where c.project=old0.project;
    if d.project is null then
      insert into warmth_studio_private.cuts(project,host_on,guest_on,until_at)
        values(p_id,mine,not mine,least(clock_timestamp()+interval '1 day',x.updated_at+interval '30 days'))
        returning * into d;
    else
      update warmth_studio_private.cuts set host_on=true,guest_on=true,token=gen_random_uuid()
        where project=p_id returning * into d;
    end if;
  elsif p_op='revoke' then
    if d.project is null then raise exception 'LINK_STUDIO_OPTIN: 共同剪接未開放';end if;
    delete from warmth_studio_private.cuts where project=p_id;
  else
    if d.project is null or not(d.host_on and d.guest_on) then
      raise exception 'LINK_STUDIO_OPTIN: 需要雙方開啟共同剪接';end if;
    if p_op='submit' then
      if d.proposal is not null or d.plan=p_body then raise exception 'LINK_STUDIO_CHANGED: 請核對現有版本';end if;
      perform public.warmth_link__hit(who,'studio_cut_submit',12,'1 minute','提案過於頻繁');
      perform warmth_studio_private.validate_cut(p_body);
      update warmth_studio_private.cuts set proposal=p_body,by_host=mine,token=gen_random_uuid()
        where project=p_id returning * into d;
    else
      if d.proposal is null or ((p_op='withdraw')<>(mine=d.by_host)) then
        raise exception 'LINK_STUDIO_REVIEW: 請核對提案與審閱者';end if;
      update warmth_studio_private.cuts set token=gen_random_uuid(),
        version=version+case when p_op='approve' then 1 else 0 end,
        plan=case when p_op='approve' then proposal else plan end,proposal=null,by_host=null
        where project=p_id returning * into d;
    end if;
  end if;
  if p_op<>'revoke' and d.until_at<=clock_timestamp() then
    raise exception 'LINK_STUDIO_OPTIN: 共同剪接已到期';end if;
  update warmth_studio_private.projects set tick=tick+1 where id=p_id returning * into x;
  return warmth_studio_private.commit_action(x,who,p_nonce,sig,'cut_'||p_op);
end $$;
revoke all on function warmth_studio_private.cut_number(jsonb,int,int),
  warmth_studio_private.cut_asset(jsonb),warmth_studio_private.cut_text(jsonb,int),
  warmth_studio_private.validate_cut(jsonb),warmth_studio_private.drop_cuts(),
  public.warmth_link_studio_cut_view(uuid,uuid,int,uuid),
  public.warmth_link_studio_cut(uuid,uuid,uuid,int,text,boolean,uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_studio_cut_view(uuid,uuid,int,uuid),
  public.warmth_link_studio_cut(uuid,uuid,uuid,int,text,boolean,uuid,jsonb)
  to authenticated;
notify pgrst,'reload schema';
commit;

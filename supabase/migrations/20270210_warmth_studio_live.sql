begin;
set local lock_timeout='5s';
-- An active working copy lives on the same private row as its parent
-- grant. Revocation, blocking and expiry cannot leave a second store.
alter table warmth_studio_private.cuts add column if not exists live jsonb;
do $$
begin
  if not exists(select from pg_constraint where conrelid='warmth_studio_private.cuts'::regclass
    and conname='studio_cut_working') then
    alter table warmth_studio_private.cuts add constraint studio_cut_working
      check(live is null or (host_on and guest_on and plan is not null and proposal is null
        and jsonb_typeof(live)='object' and octet_length(live::text)<=57344));
  end if;
end $$;

-- Media references and sequence order remain immutable within this room.
-- The checked list codec verifies the composition, including overlaps across
-- two independently edited sound blocks, before any action is committed.
create or replace function warmth_studio_private.live_edit(
  current_live jsonb,p_session uuid,seen_tick integer,next_tick integer,data jsonb,is_host boolean
) returns jsonb language plpgsql set search_path='' as $$
declare
  part text:=data->>'slot'; patch jsonb:=data->'value'; path0 text[]; prior jsonb;
  source0 jsonb:=current_live->'work'; changed jsonb; expected int; fields text[];
begin
  if current_live is null or not current_live?'id' or p_session is null
      or current_live->>'id' is distinct from p_session::text or seen_tick>=next_tick then
    raise exception 'LINK_STUDIO_CHANGED: 共剪已結束';end if;
  if data-array['slot','stamp','value']<>'{}'::jsonb or octet_length(data::text)>2048
      or jsonb_typeof(patch) is distinct from 'object' or jsonb_typeof(data->'slot') is distinct from 'string'
      or part!~'^(settings|music|clip/(0|[1-9][0-9]?)|layer/(0|[1-9][0-9]?))$' then
    raise exception 'LINK_STUDIO_INPUT: 請核對要同步的區段';end if;
  expected:=coalesce((current_live->'stamps'->>part)::int,(current_live->>'start')::int);
  if data->'stamp' is distinct from to_jsonb(expected) or seen_tick<expected then
    raise exception 'LINK_STUDIO_CONFLICT: 這個區段已更新';end if;
  if part='settings' then
    fields:=array['title','canvas','palette'];
    changed:=source0||patch;
  else
    if part='music' then path0:=array['music'];
    elsif part like 'clip/%' then path0:=array['clips',split_part(part,'/',2)];
    else path0:=array['layers',split_part(part,'/',2)];
    end if;
    prior:=source0#>path0;
    if jsonb_typeof(prior) is distinct from 'object' then
      raise exception 'LINK_STUDIO_INPUT: 找不到剪輯區段';end if;
    fields:=array(select jsonb_object_keys(prior-'media'));
    changed:=jsonb_set(source0,path0,prior||patch,false);
  end if;
  if patch-fields<>'{}'::jsonb or not patch?&fields then
    raise exception 'LINK_STUDIO_INPUT: 只能調整既有素材的剪接設定';end if;
  if changed=source0 then raise exception 'LINK_STUDIO_CHANGED: 沒有變更';end if;
  perform warmth_studio_private.validate_cut(changed);
  return current_live||jsonb_build_object('work',changed,'last',part,'writer',is_host,
    'stamps',(current_live->'stamps')||jsonb_build_object(part,next_tick));
end $$;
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
  r:=jsonb_build_object('v',1,'id',x.id,'tick',x.tick,'now',now0,'layers',true,'coediting',true);
  if d.project is null or d.until_at<=now0 then return r||'{"token":null}'::jsonb;end if;
  r:=r||jsonb_build_object('token',d.token,'until',d.until_at);
  if p_known=d.token then return r||'{"same":true}'::jsonb;end if;
  return r||jsonb_build_object('own',case when host0 then d.host_on else d.guest_on end,
      'peer',case when host0 then d.guest_on else d.host_on end,'version',d.version,
      'mine_tracks',case when host0 then d.host_tracks else d.guest_tracks end,
      'peer_tracks',case when host0 then d.guest_tracks else d.host_tracks end,
      'live',case when d.live is not null then (d.live-array['host','writer'])||
        jsonb_build_object('mine',(d.live->>'host')::boolean=host0,'by_me',(d.live->>'writer')::boolean=host0) end,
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
     or p_op not in('grant','tracks','revoke','submit','approve','withdraw','reject',
       'pair','patch','finish','dissolve')
     or jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>49152
     or (p_op not in ('submit','patch') and p_body<>'{}'::jsonb) then raise exception 'LINK_STUDIO_INPUT: 請核對剪接操作';end if;
  sig:=sha256(convert_to(jsonb_build_array('cut',p_id,p_tick,p_op,p_token,p_body)::text,'UTF8'));
  prev:=warmth_studio_private.receipt(who,p_nonce,sig);
  if prev is not null then return prev; end if;
  select * into x from warmth_studio_private.projects where id=p_id and who in(host,guest) for update;
  if not found or warmth_studio_private.phase(x)<>'open' then raise exception 'LINK_STUDIO_ACCESS: 無法操作這份合作';end if;
  perform 1 from public.warmth_link_friends where (user_id=x.host and friend_id=x.guest)
    or (user_id=x.guest and friend_id=x.host) order by user_id for share;
  if not warmth_studio_private.visible(x,who) then raise exception 'LINK_STUDIO_ACCESS: 請核對好友及邀請設定';end if;
  -- Only a block change may be concurrent. Its p_token must equal
  -- this live session ID and its block stamp must still match.
  if p_op<>'patch' and p_tick<>x.tick then raise exception 'LINK_STUDIO_CHANGED: 合作進度已更新';end if;
  mine:=x.host=who;
  select * into d from warmth_studio_private.cuts where project=p_id for update;
  if d.until_at<=clock_timestamp() then
    delete from warmth_studio_private.cuts where project=p_id;
    d:=null;
  end if;
  if p_op<>'patch' and d.token is distinct from p_token then raise exception 'LINK_STUDIO_CHANGED: 共同剪接已變動';end if;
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
    if p_op='pair' then
      if d.proposal is not null or d.plan is null then
        raise exception 'LINK_STUDIO_REVIEW: 請先採用共同版本';end if;
      if d.live?'id' or (d.live->>'host')::boolean=mine then
        raise exception 'LINK_STUDIO_OPTIN: 已送出同步邀請';end if;
      perform public.warmth_link__hit(who,'studio_cut_live',24,'1 hour','邀請過於頻繁');
      update warmth_studio_private.cuts set token=gen_random_uuid(),
        live=case when d.live is null then jsonb_build_object('host',mine)
          else d.live||jsonb_build_object('id',gen_random_uuid(),'start',x.tick+1,
            'stamps','{}'::jsonb,'work',d.plan) end where project=p_id returning * into d;
    elsif p_op='patch' then
      perform public.warmth_link__hit(who,'studio_cut_patch',40,'1 minute','同步過於頻繁');
      update warmth_studio_private.cuts set token=gen_random_uuid(),
        live=warmth_studio_private.live_edit(d.live,p_token,p_tick,x.tick+1,p_body,mine)
        where project=p_id returning * into d;
    elsif p_op='dissolve' then
      if d.live is null then raise exception 'LINK_STUDIO_CHANGED: 同步已結束';end if;
      update warmth_studio_private.cuts set token=gen_random_uuid(),live=null
        where project=p_id returning * into d;
    elsif p_op='finish' then
      if d.live->'work' is null or d.live->'work'=d.plan then
        raise exception 'LINK_STUDIO_REVIEW: 請先確認新修改';end if;
      perform public.warmth_link__hit(who,'studio_cut_submit',12,'1 minute','提案過於頻繁');
      perform warmth_studio_private.validate_cut(d.live->'work');
      update warmth_studio_private.cuts set token=gen_random_uuid(),proposal=d.live->'work',
        by_host=mine,live=null where project=p_id returning * into d;
    elsif d.live is not null then
      raise exception 'LINK_STUDIO_REVIEW: 請先處理同步草稿';
    elsif p_op='tracks' then
      if (case when mine then d.host_tracks else d.guest_tracks end) then
        raise exception 'LINK_STUDIO_OPTIN: 已同意多軌共剪';end if;
      if d.proposal is not null then raise exception 'LINK_STUDIO_REVIEW: 請先處理現有提案';end if;
      update warmth_studio_private.cuts
        set host_tracks=host_tracks or mine,guest_tracks=guest_tracks or not mine,token=gen_random_uuid()
        where project=p_id returning * into d;
    elsif p_op='submit' then
      if p_body->>'format'='warmth.cut/2' and not (d.host_tracks and d.guest_tracks) then
        raise exception 'LINK_STUDIO_OPTIN: 多軌共剪需要雙方另行同意';end if;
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
revoke all on function warmth_studio_private.live_edit(jsonb,uuid,integer,integer,jsonb,boolean),
  public.warmth_link_studio_cut_view(uuid,uuid,int,uuid),
  public.warmth_link_studio_cut(uuid,uuid,uuid,int,text,boolean,uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_studio_cut_view(uuid,uuid,int,uuid),
  public.warmth_link_studio_cut(uuid,uuid,uuid,int,text,boolean,uuid,jsonb)
  to authenticated;
notify pgrst,'reload schema';
commit;

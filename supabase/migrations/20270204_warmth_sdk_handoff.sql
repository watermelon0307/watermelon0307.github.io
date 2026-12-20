-- Per-app signing authority, not private key migration. Apply after SDK 1.
-- Signatures are verified by the authenticated Edge route before this
-- service-only transaction. Clients verify the full lineage independently.
begin;
set local lock_timeout = '6s';

create table if not exists warmth_sdk_private.handoffs(
  owner_id uuid not null,
  app text not null,
  nonce text not null check(nonce ~ '^[0-9a-f]{32}$'),
  seq int not null check(seq between 1 and 32),
  state text not null check(state in ('request','approval','activation','cancel')),
  expires bigint not null,
  payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=2048),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(owner_id,nonce),
  foreign key(owner_id,app) references warmth_sdk_private.publishers(owner_id,app) on delete cascade
);
create unique index if not exists warmth_sdk_handoff_link on warmth_sdk_private.handoffs(owner_id,app,seq)
  where state='activation';
create index if not exists warmth_sdk_handoff_age on warmth_sdk_private.handoffs(owner_id,created_at);
alter table warmth_sdk_private.handoffs enable row level security;
revoke all on table warmth_sdk_private.handoffs from public,anon,authenticated,service_role;

-- Only the issuer may see the active offer and current key binding.
-- An intervening release invalidates a pending exchange, even if its
-- signature has already been approved on the original device.
create or replace function public.warmth_sdk_station(p_user uuid,p_app text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  signer warmth_sdk_private.publishers; live jsonb; history jsonb;
  clock_s bigint:=floor(extract(epoch from statement_timestamp()))::bigint;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入'; end if;
  if p_app is null or char_length(p_app)>64 or p_app!~'^[a-z][a-z0-9]*(-[a-z0-9]+)*(\.[a-z][a-z0-9]*(-[a-z0-9]+)*){2,5}$'
    then raise exception 'MARKET_FIELD: 請檢查套件編號'; end if;
  select * into signer from warmth_sdk_private.publishers where owner_id=p_user and app=p_app;
  if found then
    select coalesce(jsonb_agg(h.payload order by h.seq),'[]'::jsonb) into history
      from warmth_sdk_private.handoffs h where h.owner_id=p_user and h.app=p_app and h.state='activation';
    select jsonb_build_object('state',h.state,'record',h.payload) into live
      from warmth_sdk_private.handoffs h where h.owner_id=p_user and h.app=p_app
        and h.state in ('request','approval') and h.seq=jsonb_array_length(history)+1 and h.expires>clock_s
        and h.payload->>'version'=array_to_string(signer.highest,'.') and h.payload->>'previous'=signer.signing_key
      order by h.created_at desc limit 1;
  end if;
  return jsonb_build_object('server',clock_s,'issuer',warmth_sdk_private.issuer(p_user),'app',p_app,
    'key',signer.signing_key,'version',array_to_string(signer.highest,'.'),
    'pending',live,'history',coalesce(history,'[]'::jsonb));
end $$;

create or replace function public.warmth_sdk_handoff(
  p_user uuid,p_app text,p_step text,p_record jsonb,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  signer warmth_sdk_private.publishers; old warmth_sdk_private.handoffs;
  who text; token text; gen int; current_seq int; expiry bigint; epoch_s bigint; duplicate boolean:=false;
  core jsonb; prior jsonb; next_key text;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入'; end if;
  if p_confirm is not true or p_app is null or char_length(p_app)>64 or
    p_step is null or p_step not in ('request','approval','activation','cancel') or
    jsonb_typeof(p_record) is distinct from 'object' or octet_length(p_record::text)>2048 or
    jsonb_typeof(p_record->'nonce') is distinct from 'string' or p_record->>'nonce'!~'^[a-f0-9]{32}$'
    then raise exception 'MARKET_FIELD: 請核對換機資料'; end if;
  token:=p_record->>'nonce';
  who:=warmth_sdk_private.issuer(p_user);
  perform pg_advisory_xact_lock(hashtextextended('warmth-market:'||p_user::text,0));
  select * into signer from warmth_sdk_private.publishers where owner_id=p_user and app=p_app for update;
  if not found then raise exception 'MARKET_NONE: 找不到這個應用'; end if;
  select * into old from warmth_sdk_private.handoffs where owner_id=p_user and nonce=token for update;
  if old.app is not null and old.app<>p_app then raise exception 'MARKET_DUP: 請求編號已使用'; end if;
  epoch_s:=floor(extract(epoch from clock_timestamp()))::bigint;

  if p_step='cancel' then
    if p_record<>jsonb_build_object('nonce',token) or old.app is null or old.state='activation'
      then raise exception 'MARKET_STALE: 請重新核對發行權'; end if;
    duplicate:=old.state='cancel';
    if not duplicate then
      update warmth_sdk_private.handoffs set state='cancel',updated_at=clock_timestamp()
        where owner_id=p_user and nonce=token;
    end if;
    return jsonb_build_object('nonce',token,'state','cancel','duplicate',duplicate);
  end if;

  -- Only a canonical set of public fields. The service supplies identity,
  -- the current authority/version comes exclusively from publishers.
  core:=p_record-array['request','approval','activation'];
  if core->>'format' is distinct from 'warmth.handoff/1' or core->>'app' is distinct from p_app or
    core->>'issuer' is distinct from who or core-array['format','issuer','app','seq','version','previous','replacement','nonce','expires']<>'{}'::jsonb
    or jsonb_typeof(core->'version') is distinct from 'string'
    or jsonb_typeof(core->'previous') is distinct from 'string' or jsonb_typeof(core->'replacement') is distinct from 'string'
    or jsonb_typeof(core->'seq') is distinct from 'number' or core->>'seq'!~'^[1-9][0-9]?$'
    or jsonb_typeof(core->'expires') is distinct from 'number' or core->>'expires'!~'^[1-9][0-9]{9}$'
    or core->>'replacement'!~'^04[a-f0-9]{128}$' or core->>'replacement'=core->>'previous'
    or jsonb_typeof(p_record->'request') is distinct from 'string' or p_record->>'request'!~'^[a-f0-9]{128}$'
    or (case when p_step='request' then p_record?'approval' else
       jsonb_typeof(p_record->'approval') is distinct from 'string' or p_record->>'approval'!~'^[a-f0-9]{128}$' end)
    or (case when p_step<>'activation' then p_record?'activation' else
       jsonb_typeof(p_record->'activation') is distinct from 'string' or p_record->>'activation'!~'^[a-f0-9]{128}$' end)
    then raise exception 'MARKET_SEAL: 請重新核對換機簽章'; end if;
  expiry:=(core->>'expires')::bigint; gen:=(core->>'seq')::int; next_key:=core->>'replacement';
  prior:=p_record-p_step;
  if old.app is not null then
    if old.state='cancel' then raise exception 'MARKET_STALE: 已取消換機'; end if;
    -- Compare signed input, not the fresh randomized signature for this
    -- action. Retrying the exact operation may only return a receipt.
    if old.payload-array['request','approval','activation']<>core or
      (p_step<>'request' and old.payload->>'request' is distinct from prior->>'request') or
      (p_step='activation' and old.payload->>'approval' is distinct from prior->>'approval')
      then raise exception 'MARKET_DUP: 請求編號已使用'; end if;
    if p_step='request' or old.state=p_step or old.state='activation' then
      return jsonb_build_object('nonce',token,'state',old.state,'duplicate',true);
    end if;
  end if;
  if expiry<=epoch_s or expiry>epoch_s+900 then raise exception 'MARKET_STALE: 請重新申請換機'; end if;
  select count(*) into current_seq from warmth_sdk_private.handoffs
    where owner_id=p_user and app=p_app and state='activation';
  if gen<>current_seq+1 or gen>32 or core->>'previous'<>signer.signing_key or
     core->>'version'<>array_to_string(signer.highest,'.') or exists(
       select from warmth_sdk_private.handoffs h where h.owner_id=p_user and h.app=p_app and h.state='activation'
         and h.payload->>'previous'=next_key)
    then raise exception 'MARKET_STALE: 發行資料已變動'; end if;

  if p_step='request' then
    if exists(select from warmth_sdk_private.handoffs h
       where h.owner_id=p_user and h.app=p_app and h.state in ('request','approval')
         and h.seq=gen and h.expires>epoch_s and h.payload->>'version'=core->>'version') then
      raise exception 'MARKET_STALE: 已有待確認的換機申請';
    end if;
    if (select count(*) from warmth_sdk_private.handoffs h where h.owner_id=p_user
      and h.created_at>clock_timestamp()-interval '1 day')>=12 then raise exception 'MARKET_RATE: 請稍後再申請換機'; end if;
    -- Expired/cancelled requests may be removed only after they cannot
    -- become active or affect rate limits. Never prune the signer history.
    delete from warmth_sdk_private.handoffs where owner_id=p_user and state<>'activation'
      and expires<=epoch_s and created_at<clock_timestamp()-interval '2 days';
    insert into warmth_sdk_private.handoffs(owner_id,app,nonce,seq,state,expires,payload)
      values(p_user,p_app,token,gen,p_step,expiry,p_record);
  else
    if old.state is distinct from (case when p_step='approval' then 'request' else 'approval' end)
      or prior is distinct from old.payload then raise exception 'MARKET_STALE: 請重新核對發行權'; end if;
    update warmth_sdk_private.handoffs set state=p_step,payload=p_record,updated_at=clock_timestamp()
      where owner_id=p_user and app=p_app and nonce=token;
    if p_step='activation' then
      update warmth_sdk_private.publishers set signing_key=next_key where owner_id=p_user and app=p_app;
    end if;
  end if;
  return jsonb_build_object('nonce',token,'state',p_step,'duplicate',false);
end $$;

-- A released version only carries delegations completed before it. Never
-- disclose a pending request or a later transition in an older download.
create or replace function public.warmth_sdk_fetch(p_user uuid,p_id bigint,p_pin text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare edition jsonb;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入'; end if;
  select jsonb_build_object('id',i.id::text,'pkg',d.source::jsonb,'seal',d.seal) ||
        case when x.history is null then '{}'::jsonb else jsonb_build_object('history',x.history) end into edition
    from warmth_sdk_private.editions d join public.warmth_market_items i on i.id=d.item_id and i.author_id=d.owner_id
    cross join lateral (
      select jsonb_agg(h.payload order by h.seq) as history from warmth_sdk_private.handoffs h
        where h.owner_id=d.owner_id and h.app=d.app and h.state='activation'
         and string_to_array(h.payload->>'version','.')::int[] < string_to_array(d.version,'.')::int[]
    ) x
    where i.id=p_id and i.kind='sdk' and i.status='approved' and d.withdrawn_at is null
      and d.seal->>'pin'=p_pin and i.content->>'sha'=p_pin and d.seal->>'issuer'=warmth_sdk_private.issuer(i.author_id);
  if edition is null then raise exception 'MARKET_GONE: 版本尚未核准、已下架或已變更'; end if;
  return edition;
end $$;

revoke all on function public.warmth_sdk_station(uuid,text),
  public.warmth_sdk_handoff(uuid,text,text,jsonb,boolean),public.warmth_sdk_fetch(uuid,bigint,text)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_sdk_station(uuid,text),
  public.warmth_sdk_handoff(uuid,text,text,jsonb,boolean),public.warmth_sdk_fetch(uuid,bigint,text) to service_role;
notify pgrst,'reload schema';
commit;

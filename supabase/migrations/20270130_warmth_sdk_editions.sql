-- SDK 1 editions. Follow 20270123 and all later upgrades. Only the
-- authenticated Edge market handler can submit an already verified release.
-- Public rows hold an index, never source, a user UUID or private material.
begin;
create schema if not exists warmth_sdk_private;
revoke all on schema warmth_sdk_private from public,anon,authenticated,service_role;
create table if not exists warmth_sdk_private.publishers(
  owner_id uuid not null references auth.users(id) on delete cascade,
  app text not null,
  signing_key text not null check(signing_key ~ '^04[0-9a-f]{128}$'),
  highest int[] not null check(array_length(highest,1)=3),
  last_id bigint not null,
  primary key(owner_id,app)
);
create table if not exists warmth_sdk_private.editions(
  item_id bigint primary key references public.warmth_market_items(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  app text not null,
  version text not null,
  seal jsonb not null,
  source text not null check(octet_length(source) between 1 and 400000),
  withdrawn_at timestamptz,
  unique(owner_id,app,version)
);
alter table warmth_sdk_private.publishers enable row level security;
alter table warmth_sdk_private.editions enable row level security;
revoke all on table warmth_sdk_private.publishers,warmth_sdk_private.editions from public,anon,authenticated,service_role;
create index if not exists warmth_sdk_editions_owner_idx on warmth_sdk_private.editions(owner_id,item_id desc);

-- An independent public alias binds each signature to its submitting
-- account. The underlying login identifier is never included in a package.
create or replace function warmth_sdk_private.issuer(who uuid)
returns text language sql immutable strict set search_path='' as $$
  select encode(sha256(convert_to('warmth.release/1:'||who::text,'UTF8')),'hex')
$$;
revoke all on function warmth_sdk_private.issuer(uuid) from public,anon,authenticated,service_role;

-- Replace the narrow checks only after their supersets are validated.
-- Up to three five-digit numeric components and two dots for SDK only.
do $$
begin
  if not exists(select from pg_constraint where conrelid='public.warmth_market_items'::regclass and conname='warmth_market_items_kind_v4_ck') then
    alter table public.warmth_market_items add constraint warmth_market_items_kind_v4_ck
      check(kind in ('app','theme','statusbar','wallpaper','icons','bubble','table','stage','sdk')) not valid;
    alter table public.warmth_market_items validate constraint warmth_market_items_kind_v4_ck;
  end if;
  if not exists(select from pg_constraint where conrelid='public.warmth_market_items'::regclass and conname='warmth_market_items_len_v4_ck') then
    alter table public.warmth_market_items add constraint warmth_market_items_len_v4_ck
      check(char_length(author_name)<=24 and char_length(btrim(title)) between 1 and 30 and char_length(descr)<=300
        and char_length(version) between 1 and (case when kind='sdk' then 17 else 16 end)) not valid;
    alter table public.warmth_market_items validate constraint warmth_market_items_len_v4_ck;
  end if;
  alter table public.warmth_market_items drop constraint if exists warmth_market_items_kind_v3_ck;
  alter table public.warmth_market_items drop constraint if exists warmth_market_items_len_ck;
end $$;

-- Preserve existing triggers, projections and review queues for non-SDK work.
create or replace function public.warmth_market_items__guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f text; e text; n1 integer; n2 integer; tg text[];
begin
  if tg_op = 'UPDATE' then
    if old.kind='sdk' then
      new.author_name:=old.author_name; new.title:=old.title; new.descr:=old.descr;
      new.preview:=old.preview; new.tags:=old.tags; new.version:=old.version;
      if new.status='approved' and old.status<>'approved' and not exists(
        select from warmth_sdk_private.editions d where d.item_id=old.id and d.withdrawn_at is null
          and d.owner_id=old.author_id and d.seal->>'pin'=old.content->>'sha'
      ) then raise exception 'MARKET_NONE: 作品已撤回或沒有已驗證的發行檔'; end if;
    end if;
    if old.kind='stage' then
      -- New prompts, credits or scene text need a new full review.
      new.author_name:=old.author_name; new.title:=old.title; new.descr:=old.descr;
      new.preview:=old.preview; new.tags:=old.tags; new.version:=old.version;
      if new.status='approved' and old.status<>'approved' and not exists(
        select from warmth_air_private.productions p where p.item_id=old.id and p.withdrawn is null
          and p.checksum=old.content->>'sha'
      ) then raise exception 'MARKET_NONE: 作者已撤回這場演出或缺少送審稿'; end if;
    end if;
    if old.kind='table' and new.status='approved' and old.status<>'approved' and not exists(
      select from warmth_table_private.editions e where e.item_id=old.id and e.withdrawn_at is null
    ) then raise exception 'MARKET_NONE: 作者已撤回這份模組或缺少原稿'; end if;
    -- 玩家沒有修改的權限；這裡只有營運與計數會進來。內容、作者、種類一律不能改
    new.author_id := old.author_id; new.kind := old.kind; new.content := old.content; new.size := old.size; new.created_at := old.created_at;
    if new.status is distinct from old.status or new.review_note is distinct from old.review_note then new.updated_at := now(); end if;
    return new;
  end if;
  if new.author_id is null then raise exception 'MARKET_AUTH: 請先登入餘溫帳號'; end if;

  new.title := left(btrim(coalesce(new.title, '')), 30);
  new.descr := left(btrim(coalesce(new.descr, '')), 300);
  new.author_name := left(btrim(coalesce(new.author_name, '')), 24);
  new.version := coalesce(nullif(left(btrim(coalesce(new.version, '')), case when new.kind='sdk' then 17 else 16 end), ''), '1');
  select coalesce(array_agg(t order by o), '{}') into tg from (
    select distinct on (lower(t)) t, o from (
      select left(btrim(regexp_replace(x, '[#,，、\s]+', ' ', 'g')), 12) as t, o from unnest(coalesce(new.tags, '{}')) with ordinality as u(x, o)) a
    where t <> '' order by lower(t), o) b;
  new.tags := tg[1:5];
  if new.title = '' then raise exception 'MARKET_EMPTY: 幫作品取個名字'; end if;
  if new.kind not in ('app', 'theme', 'statusbar', 'wallpaper', 'icons', 'bubble', 'table', 'stage', 'sdk') then raise exception 'MARKET_KIND: 沒有這個種類'; end if;

  if new.kind in ('table','stage','sdk') then
    if jsonb_typeof(new.content) is distinct from 'object'
      or new.content - array['format','sha','bytes'] <> '{}'::jsonb
      or new.content->>'format' is distinct from ('warmth.'||new.kind||'.edition/1')
      or coalesce(new.content->>'sha','') !~ '^[0-9a-f]{64}$'
      or coalesce(new.content->>'bytes','') !~ '^[0-9]{1,6}$'
      or new.preview is not null then raise exception 'MARKET_SHAPE: 作品索引格式不符'; end if;
  else
    e := public.warmth_market__shape(new.kind, new.content);
  end if;
  if e is not null then raise exception '%', e; end if;
  new.size := octet_length(new.content::text);
  if new.size > 600000 then raise exception 'MARKET_SIZE: 內容太大了（整份最多 600KB）'; end if;

  f := public.warmth_market__flag(concat_ws(' ', new.title, new.descr, array_to_string(new.tags, ' '), new.author_name, public.warmth_market__words(new.kind, new.content)));
  if f is not null then raise exception '%', public.warmth_market__msg(f); end if;

  select count(*) filter (where created_at > now() - interval '1 minute'), count(*)
    into n1, n2
    from public.warmth_market_items where author_id = new.author_id and created_at > now() - interval '1 day';
  if n1 >= 1 then raise exception 'MARKET_RATE: 上傳太快了，一分鐘後再試'; end if;
  if n2 >= 5 then raise exception 'MARKET_RATE: 一天最多上傳 5 件，明天再來'; end if;

  new.downloads := 0; new.likes := 0; new.reports := 0;
  new.created_at := now(); new.updated_at := now(); new.reviewed_at := null;
  new.status := 'pending'; new.hidden_by := ''; new.review_note := '';
  if new.kind not in ('app','table','stage','sdk') and new.preview is null and coalesce(new.content->>'image', '') = '' and coalesce(new.content->'wallpaper'->>'image', '') = ''
     and not public.warmth_market__cfg('market_review', true) then
    new.status := 'approved';
  end if;
  return new;
end $$;

-- Anonymous assets and ordinary installers never expose restricted editions.
create or replace function public.warmth_market_list(p_user uuid, p_kind text, p_sort text, p_q text, p_mine boolean, p_offset integer, p_limit integer)
returns json language sql stable security definer set search_path = public as $$
  with q as (select nullif(btrim(replace(replace(replace(coalesce(p_q, ''), '\', ''), '%', ''), '_', '')), '') as s)
  select coalesce(json_agg(z.j order by z.rn), '[]'::json) from (
    select row_number() over (order by
             case when p_sort = 'hot' then (i.downloads + i.likes * 3 + 1)::float8 / power(extract(epoch from (now() - i.created_at)) / 86400 + 2, 0.8) end desc nulls last,
             i.id desc) as rn,
           json_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'descr', left(i.descr, 140), 'tags', i.tags, 'version', i.version,
             'author_tag', i.author_tag, 'author_name', i.author_name, 'size', i.size, 'preview', i.preview, 'peek', public.warmth_market__peek(i.kind, i.content),
             'downloads', i.downloads, 'likes', i.likes, 'status', i.status,
             'review_note', case when i.author_id = p_user then i.review_note else '' end,
             'created_at', i.created_at, 'updated_at', i.updated_at, 'mine', p_user is not null and i.author_id = p_user,
             'liked', p_user is not null and exists (select 1 from public.warmth_market_likes l where l.item_id = i.id and l.user_id = p_user)) as j
      from public.warmth_market_items i, q
     where (case when coalesce(p_mine, false) then p_user is not null and i.author_id = p_user else i.status = 'approved' end)
       and i.kind not in ('table','stage','sdk')
       and (coalesce(p_kind, '') = '' or i.kind = p_kind)
       and (q.s is null or i.title ilike '%' || q.s || '%' or i.descr ilike '%' || q.s || '%' or i.author_name ilike '%' || q.s || '%'
            or exists (select 1 from unnest(i.tags) t where t ilike '%' || q.s || '%'))
     order by 1
    offset greatest(0, coalesce(p_offset, 0))
     limit greatest(1, least(coalesce(p_limit, 20), 50))
  ) z
$$;

create or replace function public.warmth_market_get(p_user uuid, p_id bigint) returns json
language sql stable security definer set search_path = pg_catalog,public as $$
  select case when i.id is null then null else json_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'descr', i.descr, 'tags', i.tags, 'version', i.version,
    'author_tag', i.author_tag, 'author_name', i.author_name, 'size', i.size, 'preview', i.preview, 'content', i.content,
    'downloads', i.downloads, 'likes', i.likes, 'status', i.status,
    'rights', s.rights,
    'previous_id', case when i.author_id=p_user or prior.status='approved' then prior.id else null end,
    'review_note', case when i.author_id = p_user then i.review_note else '' end,
    'created_at', i.created_at, 'updated_at', i.updated_at, 'mine', p_user is not null and i.author_id = p_user,
    'liked', p_user is not null and exists (select 1 from public.warmth_market_likes l where l.item_id = i.id and l.user_id = p_user)) end
  from (select 1) one
  left join public.warmth_market_items i on i.id = p_id and i.kind not in ('table','stage','sdk') and (i.status = 'approved' or (p_user is not null and i.author_id = p_user))
  left join public.warmth_market_submissions s on s.item_id=i.id and s.author_id=i.author_id
  left join public.warmth_market_items prior on prior.id=s.previous_id and prior.author_id=i.author_id
$$;

-- The existing service-only moderation endpoint reads the full manuscript.
create or replace function public.warmth_admin_market_get(p_id bigint) returns json
language sql stable security definer set search_path=pg_catalog,public as $$
  select json_build_object('id',i.id,'kind',i.kind,'title',i.title,'status',i.status,
    'content',case when i.kind='table' then jsonb_build_object(
      'manifest',i.content,'module',e.story,'withdrawn',e.withdrawn_at is not null)
      when i.kind='sdk' then jsonb_build_object('manifest',i.content,'pkg',d.source::jsonb,'seal',d.seal,'withdrawn',d.withdrawn_at is not null)
      when i.kind='stage' then jsonb_build_object('manifest',i.content,'script',p.script,'withdrawn',p.withdrawn is not null)
      else i.content end,'preview',i.preview,'version',i.version,'rights',s.rights,
    'previous_id',s.previous_id,'previous_version',prev.version)
    from public.warmth_market_items i
    left join public.warmth_market_submissions s on s.item_id=i.id and s.author_id=i.author_id
    left join public.warmth_market_items prev on prev.id=s.previous_id and prev.author_id=i.author_id
    left join warmth_table_private.editions e on e.item_id=i.id
    left join warmth_sdk_private.editions d on d.item_id=i.id
    left join warmth_air_private.productions p on p.item_id=i.id
    where i.id=p_id
$$;



-- The request goes through the SDK-specific Edge verifier, never the
-- generic market upload route. Keep the signed source and receipt atomic.
create or replace function public.warmth_sdk_submit(
  p_user uuid,p_operation text,p_source text,p_seal jsonb,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  pkg jsonb;
  spec jsonb;
  app_id text;
  v text;
  serial int[];
  k text;
  stamp bytea;
  prev bigint;
  signer warmth_sdk_private.publishers;
  receipt public.warmth_market_submissions;
  item public.warmth_market_items;
  ed warmth_sdk_private.editions;
  repeated boolean:=false;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入'; end if;
  if p_confirm is not true or p_operation is null or p_operation!~'^[0-9a-f]{32}$'
    or p_source is null or octet_length(p_source) not between 1 and 400000
    or jsonb_typeof(p_seal) is distinct from 'object' then
    raise exception 'MARKET_FIELD: 請核對發行資料和授權';
  end if;
  k:=p_seal->>'key';
  if p_seal-array['format','issuer','key','pin','signature','rights']<>'{}'::jsonb
    or p_seal->>'format' is distinct from 'warmth.release/1'
    or p_seal->>'issuer' is distinct from warmth_sdk_private.issuer(p_user)
    or p_seal->>'pin' is distinct from encode(sha256(convert_to(p_source,'UTF8')),'hex')
    or coalesce(p_seal->>'rights','') not in ('original','licensed')
    or coalesce(k,'')!~'^04[0-9a-f]{128}$'
    or coalesce(p_seal->>'signature','')!~'^[0-9a-f]{128}$'
    or exists(select from jsonb_each(p_seal) a where jsonb_typeof(a.value)<>'string') then
    raise exception 'MARKET_SEAL: 發行資料與登入者或原稿不符';
  end if;
  pkg:=p_source::jsonb; spec:=pkg->'sdk'; app_id:=spec->>'id'; v:=spec->>'version';
  if jsonb_typeof(pkg) is distinct from 'object' or jsonb_typeof(spec) is distinct from 'object'
    or jsonb_typeof(spec->'permissions') is distinct from 'array'
    or jsonb_typeof(pkg->'icon') is distinct from 'object' then raise exception 'MARKET_SHAPE: 套件格式有誤'; end if;
  if pkg-array['schema','schemaVersion','sdk','icon','name','author','description','html']<>'{}'::jsonb
    or pkg->>'schema' is distinct from 'warmth.app' or pkg->'schemaVersion' is distinct from '1'::jsonb
    or (pkg->'icon')-array['color','emoji']<>'{}'::jsonb or coalesce(pkg#>>'{icon,color}','')!~'^#[A-F0-9]{6}$'
    or coalesce(length(pkg#>>'{icon,emoji}'),0) not between 1 and 8
    or exists(select from jsonb_each(pkg->'icon') a where jsonb_typeof(a.value)<>'string')
    or spec-array['id','api','version','permissions']<>'{}'::jsonb or spec->'api' is distinct from '1'::jsonb
    or coalesce(app_id,'')!~'^[a-z][a-z0-9]*(-[a-z0-9]+)*(\.[a-z][a-z0-9]*(-[a-z0-9]+)*){2,5}$' or length(app_id)>64
    or coalesce(v,'')!~'^(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){2}$'
    or spec->'permissions' not in ('[]'::jsonb,'["agenda.propose"]'::jsonb,'["notes.propose"]'::jsonb,
      '["agenda.propose","notes.propose"]'::jsonb)
    or exists(select from unnest(array['html','author','name','description']) f where jsonb_typeof(pkg->f) is distinct from 'string')
    or coalesce(length(btrim(pkg->>'author')),0) not between 1 and 24 or length(pkg->>'description')>80
    or coalesce(length(btrim(pkg->>'name')),0) not between 1 and 16 or btrim(pkg->>'html')=''
    or octet_length(pkg->>'html')>150000 then raise exception 'MARKET_SHAPE: 套件欄位有誤'; end if;
  if public.warmth_market__flag(concat_ws(' ',app_id,pkg#>>'{icon,emoji}',pkg->>'html')) is not null
    then raise exception 'MARKET_TEXT: 請檢查應用內容'; end if;
  serial:=string_to_array(v,'.')::int[];
  stamp:=sha256(convert_to(jsonb_build_array('sdk/1',p_seal-'signature')::text,'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended('warmth-market:'||p_user::text,0));
  select * into receipt from public.warmth_market_submissions where author_id=p_user and operation_id=p_operation;
  if found then
    if receipt.fingerprint<>stamp then raise exception 'MARKET_DUP: 已提交不同內容'; end if;
    select * into ed from warmth_sdk_private.editions where item_id=receipt.item_id and owner_id=p_user;
    if not found then raise exception 'MARKET_GONE: 已移除的版本不能重新提交'; end if;
    repeated:=true;
  else
    select * into ed from warmth_sdk_private.editions where owner_id=p_user and app=app_id and version=v;
    if found then
      if ed.seal-'signature'<>p_seal-'signature' then raise exception 'MARKET_VERSION: 版本號已使用'; end if;
      repeated:=true;
    end if;
  end if;
  if repeated then
    select * into item from public.warmth_market_items where id=ed.item_id and author_id=p_user and kind='sdk';
    if not found or ed.withdrawn_at is not null then raise exception 'MARKET_GONE: 作品已撤回'; end if;
  else
    select * into signer from warmth_sdk_private.publishers where owner_id=p_user and app=app_id for update;
    if found then
      if signer.signing_key<>k then raise exception 'MARKET_SIGNER: 請使用相同的發行金鑰'; end if;
      if serial<=signer.highest then raise exception 'MARKET_VERSION: 請提高版本號'; end if;
      prev:=signer.last_id;
    end if;
    insert into public.warmth_market_items(author_id,author_name,kind,title,descr,tags,version,content)
      values(p_user,pkg->>'author','sdk',pkg->>'name',pkg->>'description',array['SDK 1'],v,
        jsonb_build_object('format','warmth.sdk.edition/1','sha',p_seal->>'pin','bytes',octet_length(p_source)))
      returning * into item;
    insert into warmth_sdk_private.publishers(owner_id,app,signing_key,highest,last_id)
      values(p_user,app_id,k,serial,item.id) on conflict(owner_id,app)
      do update set highest=excluded.highest,last_id=excluded.last_id;
    insert into warmth_sdk_private.editions(item_id,owner_id,app,version,seal,source)
      values(item.id,p_user,app_id,v,p_seal,p_source);
    insert into public.warmth_market_submissions(author_id,operation_id,fingerprint,item_id,rights,previous_id)
      values(p_user,p_operation,stamp,item.id,p_seal->>'rights',prev);
  end if;
  return jsonb_build_object('id',item.id::text,'status',item.status,'pin',p_seal->>'pin','duplicate',repeated);
end $$;

create or replace function public.warmth_sdk_catalog(p_user uuid,p_mine boolean,p_query text,p_before bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare response jsonb;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入'; end if;
  if p_mine is null or char_length(coalesce(p_query,''))>64 or p_before<=0 then
    raise exception 'MARKET_FIELD: 請檢查查詢條件';
  end if;
  with shortlist as materialized (
    select i.id,i.created_at,i.title,i.descr,i.author_name,i.status,i.review_note,d.app,d.version,
      d.owner_id,d.seal,d.withdrawn_at,d.source,i.content->'bytes' bytes
    from warmth_sdk_private.editions d join public.warmth_market_items i
      on i.id=d.item_id and i.author_id=d.owner_id and i.kind='sdk' and i.content->>'sha'=d.seal->>'pin'
    where (case when p_mine then d.owner_id=p_user else i.status='approved' and d.withdrawn_at is null end)
      and (p_before is null or i.id<p_before)
      and (coalesce(btrim(p_query),'')='' or strpos(lower(concat_ws(' ',i.title,i.author_name,d.app)),lower(btrim(p_query)))>0)
    order by i.id desc limit 21
  ), page as (select * from shortlist order by id desc limit 20)
  select jsonb_build_object('issuer',warmth_sdk_private.issuer(p_user),
    'next',case when (select count(*) from shortlist)>20 then min(id)::text end,
    'items',coalesce(jsonb_agg(jsonb_build_object(
      'id',id::text,'app',app,'version',version,'name',title,'description',descr,'author',author_name,
      'mine',owner_id=p_user,'status',case when withdrawn_at is null then status else 'withdrawn' end,
      'review',case when owner_id=p_user then review_note else '' end,
      'bytes',bytes,'published',created_at,'key',seal->>'key','pin',seal->>'pin',
      'rights',seal->>'rights','issuer',seal->>'issuer',
      'permissions',source::jsonb#>'{sdk,permissions}') order by id desc),'[]'::jsonb))
  into response from page;
  return response;
end $$;

create or replace function public.warmth_sdk_fetch(p_user uuid,p_id bigint,p_pin text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare edition jsonb;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入'; end if;
  select jsonb_build_object('id',i.id::text,'pkg',d.source::jsonb,'seal',d.seal) into edition
    from warmth_sdk_private.editions d join public.warmth_market_items i on i.id=d.item_id and i.author_id=d.owner_id
    where i.id=p_id and i.kind='sdk' and i.status='approved' and d.withdrawn_at is null
      and d.seal->>'pin'=p_pin and i.content->>'sha'=p_pin and d.seal->>'issuer'=warmth_sdk_private.issuer(i.author_id);
  if edition is null then raise exception 'MARKET_GONE: 版本尚未核准、已下架或已變更'; end if;
  return edition;
end $$;

-- Withdraw hides this version, retaining the receipt and the key binding.
-- Removing an account remains subject to the existing auth.users cascades.
create or replace function public.warmth_sdk_withdraw(p_user uuid,p_id bigint,p_pin text,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare checked timestamptz;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入'; end if;
  if p_confirm is not true then raise exception 'MARKET_FIELD: 請先確認撤回'; end if;
  select d.withdrawn_at into checked
    from public.warmth_market_items i join warmth_sdk_private.editions d on d.item_id=i.id and d.owner_id=i.author_id
    where i.kind='sdk' and i.id=p_id and i.author_id=p_user and d.seal->>'pin'=p_pin for update of i,d;
  if not found then raise exception 'MARKET_NONE: 找不到自己送審的版本'; end if;
  if checked is null then
    update warmth_sdk_private.editions set withdrawn_at=now() where item_id=p_id;
    update public.warmth_market_items set status='hidden',hidden_by='',review_note='作者已撤回' where id=p_id;
  end if;
  return jsonb_build_object('id',p_id::text,'withdrawn',true);
end $$;

revoke all on function public.warmth_market_items__guard(),
  public.warmth_market_list(uuid,text,text,text,boolean,integer,integer),
  public.warmth_market_get(uuid,bigint),public.warmth_admin_market_get(bigint),
  public.warmth_sdk_submit(uuid,text,text,jsonb,boolean),public.warmth_sdk_catalog(uuid,boolean,text,bigint),
  public.warmth_sdk_fetch(uuid,bigint,text),public.warmth_sdk_withdraw(uuid,bigint,text,boolean)
  from public,anon,authenticated;
grant execute on function public.warmth_market_list(uuid,text,text,text,boolean,integer,integer),
  public.warmth_market_get(uuid,bigint),public.warmth_admin_market_get(bigint),
  public.warmth_sdk_submit(uuid,text,text,jsonb,boolean),public.warmth_sdk_catalog(uuid,boolean,text,bigint),
  public.warmth_sdk_fetch(uuid,bigint,text),public.warmth_sdk_withdraw(uuid,bigint,text,boolean)
  to service_role;
commit;

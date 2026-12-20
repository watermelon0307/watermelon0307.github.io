-- Private album snapshots. A revision points to immutable Storage objects,
-- not a second set of image bytes or a public bucket. No legacy rows or
-- files are converted at deploy time. Only the account's own client can
-- opt a scope in, after preserving a checked copy of its original manifest.
create table if not exists public.warmth_album_versions (
  account_id uuid not null references auth.users(id) on delete cascade,
  scope text not null,
  rev bigint not null check (rev >= 0),
  manifest text not null check (manifest ~ '^v2/m/[a-f0-9]{64}$'),
  bytes bigint not null check (bytes between 1 and 33554432),
  refs text[] not null check (cardinality(refs) <= 10000),
  created_at timestamptz not null default clock_timestamp(),
  primary key(account_id,scope,rev)
);
alter table public.warmth_album_versions enable row level security;
revoke all on public.warmth_album_versions from public,anon,authenticated;

-- Auth and identity ownership stay with WARMTH CORE.
create or replace function public.warmth_album__legacy(p_owner uuid,p_scope text)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
  select jsonb_build_object('rev',0,'file','manifest.json','bytes',(o.metadata->>'size')::bigint,
    'token',concat('legacy:',o.id,':',extract(epoch from o.updated_at),':',o.metadata->>'eTag'),
    'at',o.updated_at)
  from storage.objects o where o.bucket_id='warmth-saves'
    and o.name=p_owner::text||'/'||p_scope||'/album/manifest.json'
$$;
revoke all on function public.warmth_album__legacy(uuid,text) from public,anon,authenticated;

create or replace function public.warmth_album_state(p_scope text default 'origin')
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare
  u uuid:=public.warmth_save__uid();
  s text:=public.warmth_save__scope(u,p_scope);
  h jsonb;
begin
  select jsonb_agg(jsonb_build_object('rev',v.rev,'file',v.manifest,'bytes',v.bytes,'at',v.created_at,
      'token','rev:'||v.rev::text) order by v.rev desc)
    into h from public.warmth_album_versions v where v.account_id=u and v.scope=s;
  return jsonb_build_object('scope',s,'versions',coalesce(h,'[]'::jsonb),
    'head',coalesce(h->0,public.warmth_album__legacy(u,s),
      jsonb_build_object('rev',0,'token','empty','bytes',0,'file',null)));
end $$;
revoke all on function public.warmth_album_state(text) from public,anon;
grant execute on function public.warmth_album_state(text) to authenticated;

-- Only the album prefix is affected. The original owner and quota
-- policies still apply. Older clients can keep working on unconverted
-- scopes. They cannot replace a converted manifest or purge its files.
create or replace function public.warmth_album__allowed(p_name text,p_action text)
returns boolean language plpgsql stable security definer set search_path=pg_catalog as $$
declare
  u uuid:=auth.uid();
  s text:=split_part(p_name,'/',2);
  f text;
  active boolean;
begin
  if u is null or split_part(p_name,'/',1)<>u::text or split_part(p_name,'/',3)<>'album' then return false; end if;
  f:=substr(p_name,length(u::text||'/'||s||'/album/')+1);
  if p_action='delete' then
    return f<>'manifest.json' and not exists(select 1 from public.warmth_album_versions v
      where v.account_id=u and v.scope=s and (v.manifest=f or f=any(v.refs)))
      or (f='manifest.json' and not exists(select 1 from public.warmth_album_versions v where v.account_id=u and v.scope=s));
  end if;
  if p_action='update' and f like 'v2/%' then return false; end if;
  if p_action='insert' and f like 'v2/%' then
    return f ~ '^v2/[moe]/[a-f0-9]{64}$' and public.warmth_save__scope(u,s)=s;
  end if;
  select exists(select 1 from public.warmth_album_versions v where v.account_id=u and v.scope=s) into active;
  return not active;
end $$;
revoke all on function public.warmth_album__allowed(text,text) from public,anon;
grant execute on function public.warmth_album__allowed(text,text) to authenticated;

-- Never broaden an existing policy. SERVICE_ROLE account deletion and
-- unrelated buckets (including creator assets) retain their own policies.
drop policy if exists "warmth album legacy readers" on storage.objects;
create policy "warmth album legacy readers" on storage.objects as restrictive for select to authenticated
  using(case when bucket_id='warmth-saves' and name like '%/%/album/manifest.json'
    then public.warmth_album__allowed(name,'read') else true end);
drop policy if exists "warmth album version inserts" on storage.objects;
create policy "warmth album version inserts" on storage.objects as restrictive for insert to authenticated
  with check(case when bucket_id='warmth-saves' and split_part(name,'/',3)='album'
    then public.warmth_album__allowed(name,'insert') else true end);
drop policy if exists "warmth album version updates" on storage.objects;
create policy "warmth album version updates" on storage.objects as restrictive for update to authenticated
  using(case when bucket_id='warmth-saves' and split_part(name,'/',3)='album'
    then public.warmth_album__allowed(name,'update') else true end)
  with check(case when bucket_id='warmth-saves' and split_part(name,'/',3)='album'
    then public.warmth_album__allowed(name,'update') else true end);
drop policy if exists "warmth album retained files" on storage.objects;
create policy "warmth album retained files" on storage.objects as restrictive for delete to authenticated
  using(case when bucket_id='warmth-saves' and split_part(name,'/',3)='album'
    then public.warmth_album__allowed(name,'delete') else true end);

-- Check the account, scope, file kind and actual stored objects under the
-- same transaction as the new revision. Staged uploads have no effect
-- until this point. A cancelled upload cannot become a partial backup.
create or replace function public.warmth_album__check(
  p_owner uuid,p_scope text,p_file text,p_refs text[]
) returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare
  root text:=p_owner::text||'/'||p_scope||'/album/';
  files text[];
  n integer;
  stored bigint;
begin
  if p_file is null or p_file !~ '^v2/m/[a-f0-9]{64}$' or p_refs is null or cardinality(p_refs)>10000
    or coalesce(array_ndims(p_refs),1)<>1
    or exists(select 1 from unnest(p_refs) x where x is null or x !~ '^(v2/)?[oe]/[a-f0-9]{64}$')
  then raise exception 'ALBUM_BAD: 相簿清單格式不符'; end if;
  select array_agg(distinct root||f) into files from unnest(array_append(p_refs,p_file)) f;
  -- Lock in a consistent order, including older original/edited files.
  perform 1 from storage.objects o where o.bucket_id='warmth-saves' and o.name=any(files)
    and (o.metadata->>'size')::bigint between 1 and 104857600 order by o.name for share;
  get diagnostics n=row_count;
  if n<>cardinality(files) then raise exception 'ALBUM_MISSING: 圖檔尚未全部上傳'; end if;
  select (o.metadata->>'size')::bigint into stored from storage.objects o where o.bucket_id='warmth-saves' and o.name=root||p_file;
  if stored is null or stored not between 1 and 33554432 then raise exception 'ALBUM_BAD: 清單大小不符'; end if;
  return stored;
end $$;
revoke all on function public.warmth_album__check(uuid,text,text,text[]) from public,anon,authenticated;

create or replace function public.warmth_album_commit(
  p_scope text,p_expected text,p_file text,p_refs text[],
  p_legacy_file text default null,p_legacy_refs text[] default '{}'::text[]
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  u uuid:=public.warmth_save__uid();
  s text:=public.warmth_save__scope(u,p_scope);
  first_file text:=u::text||'/'||s||'/album/manifest.json';
  head public.warmth_album_versions;
  legacy jsonb;
  v bigint;
  n bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('album:'||u::text||':'||s,0));
  select * into head from public.warmth_album_versions where account_id=u and scope=s order by rev desc limit 1 for update;
  if found then
    if head.manifest=p_file and head.refs@>p_refs and head.refs<@p_refs then
      return jsonb_build_object('status','unchanged','rev',head.rev,'token','rev:'||head.rev);
    end if;
    if p_expected is distinct from 'rev:'||head.rev or p_legacy_file is not null then
      raise exception 'ALBUM_STALE: 另一台裝置已儲存，請重新比對';
    end if;
    v:=head.rev+1;
  else
    perform 1 from storage.objects where bucket_id='warmth-saves' and name=first_file for update;
    legacy:=public.warmth_album__legacy(u,s);
    if p_expected is distinct from coalesce(legacy->>'token','empty') then
      raise exception 'ALBUM_STALE: 初次同步時檔案已變更';
    end if;
    if legacy is not null then
      n:=public.warmth_album__check(u,s,p_legacy_file,p_legacy_refs);
      if n is distinct from (legacy->>'bytes')::bigint then
        raise exception 'ALBUM_BAD: 原先的清單未備份';
      end if;
      insert into public.warmth_album_versions(account_id,scope,rev,manifest,bytes,refs,created_at)
        values(u,s,0,p_legacy_file,n,p_legacy_refs,(legacy->>'at')::timestamptz);
    elsif p_legacy_file is not null then raise exception 'ALBUM_BAD: 沒有舊版清單'; end if;
    v:=1;
  end if;
  n:=public.warmth_album__check(u,s,p_file,p_refs);
  insert into public.warmth_album_versions(account_id,scope,rev,manifest,bytes,refs)
    values(u,s,v,p_file,n,p_refs);
  -- Six recoverable revisions, including the live version. Pruning a
  -- reference is not a Storage deletion.
  delete from public.warmth_album_versions where account_id=u and scope=s and rev<v-5;
  return jsonb_build_object('status','saved','rev',v,'token','rev:'||v);
end $$;
revoke all on function public.warmth_album_commit(text,text,text,text[],text,text[]) from public,anon;
grant execute on function public.warmth_album_commit(text,text,text,text[],text,text[]) to authenticated;
notify pgrst,'reload schema';

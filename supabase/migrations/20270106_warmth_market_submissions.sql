-- Requires 20261230_warmth_market.sql. Apply before the matching Edge function.
-- Keep receipts after item deletion to prevent a lost response recreating a deleted work.
-- No preview, content, credentials or profile data are duplicated in the receipt.
begin;
create table if not exists public.warmth_market_submissions (
  author_id uuid not null references auth.users(id) on delete cascade,
  operation_id text not null check (operation_id ~ '^[a-f0-9]{32}$'),
  fingerprint bytea not null,
  item_id bigint not null unique,
  rights text not null check (rights in ('original','licensed')),
  previous_id bigint,
  submitted_at timestamptz not null default now(),
  primary key(author_id,operation_id)
);
alter table public.warmth_market_submissions enable row level security;
revoke all on table public.warmth_market_submissions from public, anon, authenticated;

-- The old RPC still owns moderation, posting limits and validation. A retry of an
-- accepted request returns the current status before it reaches the rate check.
create or replace function public.warmth_market_submit(
  p_user uuid, p_operation text, p_rights text, p_previous bigint,
  p_author_name text, p_kind text, p_title text, p_descr text,
  p_tags text[], p_version text, p_content jsonb, p_preview text
) returns json language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  prior public.warmth_market_submissions;
  item public.warmth_market_items;
  result json;
  stamp bytea;
begin
  if p_user is null then raise exception 'MARKET_AUTH: 請先登入'; end if;
  if p_operation is null or p_operation !~ '^[a-f0-9]{32}$' or p_rights is null or p_rights not in ('original','licensed') then
    raise exception 'MARKET_FIELD: 請確認作品識別碼與授權聲明';
  end if;
  stamp := sha256(convert_to(jsonb_build_array(p_rights,p_previous,p_author_name,p_kind,p_title,p_descr,p_tags,p_version,p_content,p_preview)::text,'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended('warmth-market:' || p_user::text,0));
  select * into prior from public.warmth_market_submissions where author_id=p_user and operation_id=p_operation;
  if found then
    if prior.fingerprint <> stamp then
      raise exception 'MARKET_DUP: 這次送審的內容已變更，請先核對我的上傳';
    end if;
    select * into item from public.warmth_market_items where id=prior.item_id and author_id=p_user;
    if not found then raise exception 'MARKET_GONE: 之前送出的作品已刪除，請另建新稿'; end if;
    return json_build_object('id',item.id,'status',item.status,'size',item.size,'author_tag',item.author_tag,'duplicate',true);
  end if;
  if p_previous is not null then
    select * into item from public.warmth_market_items where id=p_previous and author_id=p_user and kind=p_kind for share;
    if not found then raise exception 'MARKET_NONE: 找不到自己的原始作品'; end if;
    if item.version = coalesce(nullif(left(btrim(p_version),16),''),'1') then raise exception 'MARKET_FIELD: 請填寫不同的版本號'; end if;
  end if;
  result := public.warmth_market_upload(p_user,p_author_name,p_kind,p_title,p_descr,p_tags,p_version,p_content,p_preview);
  insert into public.warmth_market_submissions(author_id,operation_id,fingerprint,item_id,rights,previous_id)
    values(p_user,p_operation,stamp,(result->>'id')::bigint,p_rights,p_previous);
  return result;
end $$;
revoke all on function public.warmth_market_submit(uuid,text,text,bigint,text,text,text,text,text[],text,jsonb,text) from public, anon, authenticated;
grant execute on function public.warmth_market_submit(uuid,text,text,bigint,text,text,text,text,text[],text,jsonb,text) to service_role;

-- Reuse the same public/author visibility gate for the predecessor.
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
  left join public.warmth_market_items i on i.id = p_id and (i.status = 'approved' or (p_user is not null and i.author_id = p_user))
  left join public.warmth_market_submissions s on s.item_id=i.id and s.author_id=i.author_id
  left join public.warmth_market_items prior on prior.id=s.previous_id and prior.author_id=i.author_id
$$;

revoke all on function public.warmth_market_get(uuid,bigint) from public, anon, authenticated;
grant execute on function public.warmth_market_get(uuid,bigint) to service_role;
-- Reviewers need the declaration and release relationship, never the operation key.
create or replace function public.warmth_admin_market_get(p_id bigint) returns json
language sql stable security definer set search_path=pg_catalog,public as $$
  select json_build_object('id',i.id,'kind',i.kind,'title',i.title,'status',i.status,
    'content',i.content,'preview',i.preview,'version',i.version,'rights',s.rights,
    'previous_id',s.previous_id,'previous_version',prev.version)
    from public.warmth_market_items i
    left join public.warmth_market_submissions s on s.item_id=i.id and s.author_id=i.author_id
    left join public.warmth_market_items prev on prev.id=s.previous_id and prev.author_id=i.author_id
    where i.id=p_id
$$;
revoke all on function public.warmth_admin_market_get(bigint) from public, anon, authenticated;
grant execute on function public.warmth_admin_market_get(bigint) to service_role;
commit;

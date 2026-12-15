-- Reject a delayed save or deletion even when another device removed and
-- recreated the slot, resetting rev to 1. Existing clients keep their RPCs.
-- The row lock and the write belong to one Postgres transaction.
begin;

create or replace function public.warmth_save__lock_version(
  p_scope text, p_expect bigint, p_updated_at timestamptz
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_acct uuid := public.warmth_save__uid();
  v_scope text := public.warmth_save__scope(v_acct, p_scope);
begin
  perform 1 from public.warmth_saves
   where account_id = v_acct and scope = v_scope
     and rev = p_expect and updated_at = p_updated_at
   for update;
  if not found then
    raise exception 'SAVE_CONFLICT: 存檔已變更，請核對最新版本';
  end if;
end $$;

create or replace function public.warmth_save_commit_version(
  p_scope text, p_expect bigint, p_updated_at timestamptz, p_manifest jsonb,
  p_summary jsonb default '{}'::jsonb, p_device_id text default '', p_device_name text default ''
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.warmth_save__lock_version(p_scope, p_expect, p_updated_at);
  return public.warmth_save_commit(p_scope, p_expect, p_manifest, p_summary, p_device_id, p_device_name);
end $$;

create or replace function public.warmth_save_delete_version(
  p_scope text, p_expect bigint, p_updated_at timestamptz
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.warmth_save__lock_version(p_scope, p_expect, p_updated_at);
  return public.warmth_save_delete(p_scope);
end $$;

-- Advertise both checks on the existing list, get and commit responses.
-- A fresh installation still uses p_expect=0 with the original unique key.
create or replace function public.warmth_save__j(r public.warmth_saves, p_full boolean) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'scope', r.scope, 'rev', r.rev, 'summary', r.summary, 'size', r.size,
    'device_id', r.device_id, 'device_name', r.device_name,
    'created_at', r.created_at, 'updated_at', r.updated_at, 'revision_guard', 1
  ) || case when p_full then jsonb_build_object('manifest', r.manifest) else '{}'::jsonb end
$$;

revoke all on function public.warmth_save__j(public.warmth_saves,boolean) from public, anon, authenticated;
revoke all on function public.warmth_save__lock_version(text,bigint,timestamptz) from public, anon, authenticated;
revoke all on function public.warmth_save_commit_version(text,bigint,timestamptz,jsonb,jsonb,text,text) from public, anon;
revoke all on function public.warmth_save_delete_version(text,bigint,timestamptz) from public, anon;
grant execute on function public.warmth_save_commit_version(text,bigint,timestamptz,jsonb,jsonb,text,text) to authenticated;
grant execute on function public.warmth_save_delete_version(text,bigint,timestamptz) to authenticated;

commit;

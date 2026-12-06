-- 聊天監控的「存取紀錄」開關（warmth_config 的 chat_audit）
--   內測期間：關（預設）。營運查看、搜尋對話不留紀錄，也不用先填名字。
--   正式上線或送商店審核前：要打開（後台 → 安全與權限，或 update warmth_config set value = 'true' where key = 'chat_audit'）。
-- 只改兩支營運用的函式和加一支開關函式；不動任何資料表的資料。

insert into public.warmth_config(key, value) values ('chat_audit', 'false'::jsonb) on conflict (key) do nothing;

create or replace function public.warmth_chat_audit_on() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::boolean from warmth_config where key = 'chat_audit'), true)
$$;

-- 營運：讀／改開關（p_on 是 null 就只讀）
create or replace function public.warmth_admin_chat_audit(p_on boolean) returns json
language plpgsql security definer set search_path = public as $$
begin
  if p_on is not null then
    insert into warmth_config(key, value) values ('chat_audit', to_jsonb(p_on))
      on conflict (key) do update set value = excluded.value;
  end if;
  return json_build_object('on', warmth_chat_audit_on());
end $$;

create or replace function public.warmth_admin_chat_list(p_filter text, p_q text, p_limit integer, p_who text) returns json
language plpgsql security definer set search_path = public, auth as $$
declare q text := nullif(trim(coalesce(p_q, '')), ''); pat text; out json; audit boolean := warmth_chat_audit_on();
begin
  if q is not null then
    pat := '%' || replace(replace(replace(left(q, 40), '\', '\\'), '%', '\%'), '_', '\_') || '%';
    if audit then
      if coalesce(trim(p_who), '') = '' then raise exception 'CHAT_WHO: 要先填你的名字'; end if;
      insert into warmth_ops_access_log(who, action, detail) values (left(p_who, 30), 'search', left(q, 40));
    end if;
  end if;
  select coalesce(json_agg(r), '[]'::json) into out from (
    select c.id, warmth_user_code(c.user_id) as user_code, c.conv_type, c.char_name, c.n, c.flags, c.flag_kinds,
           c.reported_at, c.report_reason, c.first_at, c.last_at,
           case when pat is null then null else (select count(*) from warmth_chat_msgs m where m.conv = c.id and m.content ilike pat) end as hits
    from warmth_chat_convs c
    where (coalesce(p_filter, '') in ('', 'all')
           or (p_filter = 'flagged' and c.flags > 0)
           or (p_filter = 'reported' and c.reported_at is not null))
      and (pat is null
           or c.char_name ilike pat
           or warmth_user_code(c.user_id) = upper(q)
           or exists (select 1 from warmth_chat_msgs m where m.conv = c.id and m.content ilike pat))
    order by c.last_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) r;
  return out;
end $$;

create or replace function public.warmth_admin_chat_view(p_id bigint, p_who text, p_after bigint) returns json
language plpgsql security definer set search_path = public, auth as $$
declare c warmth_chat_convs; code text; lid bigint; msgs json; audit boolean := warmth_chat_audit_on();
begin
  if audit and coalesce(trim(p_who), '') = '' then raise exception 'CHAT_WHO: 要先填你的名字'; end if;
  select * into c from warmth_chat_convs where id = p_id;
  if not found then raise exception 'CHAT_NONE: 找不到這段對話'; end if;
  code := warmth_user_code(c.user_id);
  if audit then
    update warmth_ops_access_log set last_at = now(), times = times + 1
      where id = (select id from warmth_ops_access_log where who = left(p_who, 30) and action = 'view' and conv = p_id and last_at > now() - interval '5 minutes' order by last_at desc limit 1)
      returning id into lid;
    if lid is null then
      insert into warmth_ops_access_log(who, action, conv, user_code, char_name) values (left(p_who, 30), 'view', p_id, code, c.char_name) returning id into lid;
    end if;
  end if;
  select coalesce(json_agg(x order by x.id), '[]'::json) into msgs from (
    select m.id, m.sender, m.sender_name, m.kind, m.content, m.flag, m.at from warmth_chat_msgs m
    where m.conv = p_id and m.id > coalesce(p_after, 0) order by m.id desc limit 300
  ) x;
  return json_build_object('conv', json_build_object('id', c.id, 'user_code', code, 'conv_type', c.conv_type, 'char_name', c.char_name, 'n', c.n, 'flags', c.flags,
           'flag_kinds', c.flag_kinds, 'reported_at', c.reported_at, 'report_reason', c.report_reason, 'first_at', c.first_at, 'last_at', c.last_at),
         'messages', msgs, 'logged', lid, 'audit', audit);
end $$;

do $$
declare f text;
begin
  foreach f in array array['warmth_chat_audit_on()', 'warmth_admin_chat_audit(boolean)',
    'warmth_admin_chat_list(text, text, integer, text)', 'warmth_admin_chat_view(bigint, text, bigint)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

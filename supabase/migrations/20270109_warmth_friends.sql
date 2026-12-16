-- WARMTH Friends. Apply after 20270104_warmth_link.sql, in order.
-- No messages, auth IDs, device tokens or profile details in the Realtime publication.
begin;

alter table public.warmth_link_profiles
  add column if not exists searchable boolean not null default false,
  add column if not exists requests_on boolean not null default true,
  add column if not exists presence text not null default 'hidden' check (presence in ('hidden','busy','online')),
  add column if not exists active_at timestamptz;
alter table public.warmth_link_friends
  add column if not exists label text not null default '',
  add column if not exists messages_on boolean not null default true,
  add column if not exists invites_on boolean not null default true;
alter table public.warmth_link_members
  add column if not exists ai_after bigint,
  add column if not exists delivered_id bigint not null default 0,
  add column if not exists typing_at timestamptz,
  add column if not exists recording boolean not null default false;
alter table public.warmth_link_rooms
  add column if not exists book text not null default '',
  add column if not exists pin bigint;
alter table public.warmth_link_messages
  add column if not exists edited_at timestamptz,
  add column if not exists reply_to bigint;
alter table public.warmth_link_messages drop constraint if exists warmth_link_messages_kind_check;
alter table public.warmth_link_messages add constraint warmth_link_messages_kind_check
  check(kind in ('text','voice','sticker','image','redpacket','transfer','system','bot','asset','activity'));

create table if not exists public.warmth_friend_pulse (
  pid uuid primary key references public.warmth_link_profiles on delete cascade,
  rev bigint not null default 0, topic text not null default 'list'
);
create table if not exists public.warmth_friend_reports (
  id bigint generated always as identity primary key,
  reporter uuid references public.warmth_link_profiles on delete set null,
  target uuid references public.warmth_link_profiles on delete set null,
  message_id bigint, reason text not null, evidence text, created_at timestamptz not null default now()
);
create table if not exists public.warmth_friend_assets (
  id bigint primary key references public.warmth_link_messages on delete cascade,
  content bytea not null check (octet_length(content) between 1 and 5242880)
);
create table if not exists public.warmth_friend_marks (
  pid uuid references public.warmth_link_profiles on delete cascade,
  mid bigint references public.warmth_link_messages on delete cascade,
  primary key(pid,mid)
);
alter table public.warmth_friend_pulse enable row level security;
alter table public.warmth_friend_reports enable row level security;
alter table public.warmth_friend_assets enable row level security;
alter table public.warmth_friend_marks enable row level security;
revoke all on public.warmth_friend_pulse,public.warmth_friend_reports,public.warmth_friend_assets,public.warmth_friend_marks from public,anon,authenticated;

create or replace function public.warmth_link_my_pid() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.warmth_link_profiles where user_id = auth.uid()
$$;
drop policy if exists self on public.warmth_friend_pulse;
create policy self on public.warmth_friend_pulse for select to authenticated using (pid = (select public.warmth_link_my_pid()));
grant select on public.warmth_friend_pulse to authenticated;
insert into public.warmth_friend_pulse(pid) select id from public.warmth_link_profiles on conflict do nothing;
do $$
begin
  if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables)
     and not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='warmth_friend_pulse') then
    alter publication supabase_realtime add table public.warmth_friend_pulse;
  end if;
end $$;

-- Update in stable order. Events are hints only. The authenticated RPC remains authoritative.
create or replace function public.warmth_link__wake(ids uuid[], what text) returns void
language sql security definer set search_path = '' as $$
  update public.warmth_friend_pulse set rev=rev+1,topic=what where pid in (
    select pid from public.warmth_friend_pulse where pid=any(ids) order by pid for update
  )
$$;
create or replace function public.warmth_link__notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ids uuid[]; what text := 'list';
begin
  case tg_table_name
    when 'warmth_link_profiles' then
      insert into public.warmth_friend_pulse(pid) values(new.id) on conflict do nothing;
    when 'warmth_link_requests' then ids:=array[new.from_id,new.to_id];
    when 'warmth_link_friends' then ids:=array[coalesce(new.user_id,old.user_id)];
    when 'warmth_link_rooms' then
      ids:=array(select user_id from public.warmth_link_members where room_id=new.id);
      what:='room';
    when 'warmth_link_members' then
      if tg_op='DELETE' then ids:=array[old.user_id];
      elsif new.typing_at is distinct from old.typing_at then
        ids:=array(select user_id from public.warmth_link_members where room_id=new.room_id and user_id<>new.user_id);
        what:='typing';
      elsif new.last_read_id is distinct from old.last_read_id or new.delivered_id is distinct from old.delivered_id then
        ids:=array(select user_id from public.warmth_link_members where room_id=new.room_id);
        what:='read';
      else ids:=array[new.user_id]; end if;
  end case;
  if ids is not null then perform public.warmth_link__wake(ids,what); end if;
  return null;
end $$;
create or replace trigger friends_new after insert on public.warmth_link_profiles for each row execute function public.warmth_link__notify();
create or replace trigger friends_request after insert or update on public.warmth_link_requests for each row execute function public.warmth_link__notify();
create or replace trigger friends_changed after update or delete on public.warmth_link_friends for each row execute function public.warmth_link__notify();
create or replace trigger friends_room after update on public.warmth_link_rooms for each row execute function public.warmth_link__notify();
create or replace trigger friends_member after update of muted,pinned,last_read_id,delivered_id,cleared_before_id,typing_at on public.warmth_link_members for each row when (old.* is distinct from new.*) execute function public.warmth_link__notify();
create or replace trigger friends_depart after delete on public.warmth_link_members for each row execute function public.warmth_link__notify();

-- Server-side account protection, including installations with the billing caps module.
create or replace function public.warmth_link__minor(p uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare flag boolean:=false;
begin
  if to_regclass('public.warmth_caps') is not null then
    select c.caps->>'minor' in ('true','1') into flag from public.warmth_caps c join public.warmth_link_profiles a using(user_id) where a.id=p;
  end if;
  return coalesce(flag,false);
end $$;
create or replace function public.warmth_link_privacy(p_options jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); protected boolean:=public.warmth_link__minor(me);
begin
  if p_options is not null then
    update public.warmth_link_profiles set
      requests_on=coalesce((p_options->>'requests')::boolean,requests_on),
      searchable=not protected and coalesce((p_options->>'searchable')::boolean,searchable),
      presence=case when protected then 'hidden' else coalesce(p_options->>'presence',presence) end
    where id=me;
  end if;
  return (select jsonb_build_object('requests',requests_on,'searchable',searchable and not protected,'protected',protected,
    'presence',case when protected then 'hidden' else presence end) from public.warmth_link_profiles where id=me);
end $$;

create or replace function public.warmth_link_search(p_query text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); q text:=btrim(p_query);
begin
  perform public.warmth_link__hit(me,'find',40,interval '10 minutes','查得太頻繁了');
  if coalesce(length(q),0) not between 1 and 36 then raise exception 'LINK_BAD: 請輸入完整暱稱或餘溫 ID'; end if;
  return coalesce((select jsonb_agg(public.warmth_link__pj(id)) from (
    select id from public.warmth_link_profiles where id<>me and searchable and requests_on
      and (lower(nickname)=lower(q) or id::text=lower(q))
      and not public.warmth_link__minor(id) and not public.warmth_link__is_blocked(me,id) order by id limit 10
  ) x),'[]');
end $$;
create index if not exists warmth_friend_names on public.warmth_link_profiles(lower(nickname)) where searchable;

create or replace function public.warmth_link_request_id(p_id uuid,p_note text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); v text;
begin
  select code into v from public.warmth_link_profiles where id=p_id and searchable and requests_on
    and not public.warmth_link__minor(id) and not public.warmth_link__is_blocked(me,id) for share;
  if v is null then
    perform public.warmth_link__hit(me,'find',40,interval '10 minutes','查得太頻繁了');
    return jsonb_build_object('state','not_found');
  end if;
  return public.warmth_link_request(v,p_note);
end $$;
create or replace function public.warmth_link_preferences(p_friend uuid,p_options jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me();
begin
  update public.warmth_link_friends set label=coalesce(left(btrim(p_options->>'label'),16),label),
    messages_on=coalesce((p_options->>'messages')::boolean,messages_on),
    invites_on=coalesce((p_options->>'invites')::boolean,invites_on)
    where user_id=me and friend_id=p_friend;
  if not found then raise exception 'LINK_NOT_FRIEND: 你們不是好友'; end if;
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.warmth_link_report(p_user uuid,p_reason text,p_id bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); proof text;
begin
  if p_user=me or coalesce(p_reason,'') not in ('騷擾','詐騙','不當內容','兒少安全','其他') then raise exception 'LINK_BAD: 請確認檢舉對象及原因'; end if;
  if p_id is not null then
    select left(m.body,500) into proof from public.warmth_link_messages m join public.warmth_link_members a using(room_id)
    where a.user_id=me and m.sender_id=p_user and m.id=p_id and m.id>a.cleared_before_id and m.recalled_at is null;
    if not found then raise exception 'LINK_FORBIDDEN: 無法檢舉此訊息'; end if;
  elsif not (public.warmth_link__is_friend(me,p_user)
      or exists(select from public.warmth_link_requests where from_id=p_user and to_id=me)
      or exists(select from public.warmth_link_members a join public.warmth_link_members b using(room_id) where a.user_id=me and b.user_id=p_user)) then
    raise exception 'LINK_FORBIDDEN: 無法檢舉此帳號';
  end if;
  perform public.warmth_link__hit(me,'report',10,interval '1 day','今天的檢舉已達上限');
  insert into public.warmth_friend_reports(reporter,target,reason,message_id,evidence) values(me,p_user,p_reason,p_id,proof);
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.warmth_link__safe(t text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if t ~* '(未成年|兒童|儿童|小學生|小学生|國中生|初中生).{0,15}(裸照|性交|做愛|做爱|援交|約炮|约炮)|傳裸照|发裸照|給我裸照|傳驗證碼給我|把验证码发给我' then
    raise exception 'LINK_SAFETY: 內容可能危及隱私或兒少安全，無法送出';
  end if;
end $$;
create or replace function public.warmth_link__hit(p_me uuid, p_what text, p_max integer, p_span interval, p_msg text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_me::text||p_what,0));
  delete from public.warmth_link_rate where user_id = p_me and what = p_what and at < clock_timestamp() - interval '2 days';
  select count(*) into n from public.warmth_link_rate where user_id = p_me and what = p_what and at > clock_timestamp() - p_span;
  if n >= p_max then raise exception 'LINK_RATE: %', p_msg; end if;
  insert into public.warmth_link_rate(user_id, what) values (p_me, p_what);
end $$;

create or replace function public.warmth_link_request(p_code text, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v text := public.warmth_link__code_in(p_code); t public.warmth_link_profiles; v_note text := public.warmth_link__line(p_note, 60);
begin
  if v !~ '^[2-9A-HJ-NP-Z]{8}$' then raise exception 'LINK_BAD: 好友碼是 8 個字（英文和數字，沒有 0、1、I、O）'; end if;
  perform public.warmth_link__hit(me, 'find', 40, interval '10 minutes', '查得太頻繁了，等十分鐘再試');
  select * into t from public.warmth_link_profiles where code = v;
  if t.id is null or not t.requests_on then return jsonb_build_object('state', 'not_found'); end if;
  if t.id = me then raise exception 'LINK_BAD: 這是你自己的好友碼'; end if;
  if public.warmth_link__is_friend(me, t.id) then raise exception 'LINK_ALREADY: 你們已經是聯機好友了'; end if;
  if exists (select 1 from public.warmth_link_blocks where user_id = me and blocked_id = t.id) then
    raise exception 'LINK_BLOCKED: 你封鎖了對方，要先解除封鎖才能加好友';
  end if;
  if exists (select 1 from public.warmth_link_requests where from_id = me and to_id = t.id and status = 'pending') then
    return jsonb_build_object('state', 'pending_out');
  end if;
  perform public.warmth_link__hit(me, 'request', 20, interval '1 day', '今天的好友申請已經送滿 20 個了，明天再試');
  -- 對方封鎖了你：看起來跟送出去一樣，但對方不會收到
  if exists (select 1 from public.warmth_link_blocks where user_id = t.id and blocked_id = me) then
    return jsonb_build_object('state', 'pending_out');
  end if;
  if exists (select 1 from public.warmth_link_requests where from_id = t.id and to_id = me and status = 'pending') then
    return jsonb_build_object('state', 'friend', 'room', public.warmth_link__befriend(me, t.id));
  end if;
  perform public.warmth_link__safe(v_note);
  if public.warmth_link__minor(t.id) and v_note ~* '(https?://|www\.|[0-9]{6})' then raise exception 'LINK_SAFETY: 驗證訊息請勿包含連結或聯絡資料'; end if;
  insert into public.warmth_link_requests(from_id, to_id, note) values (me, t.id, v_note) on conflict do nothing;
  return jsonb_build_object('state', 'pending_out');
end $$;

create or replace function public.warmth_link__invitable(p_me uuid, p_ids uuid[]) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare ids uuid[]; u uuid;
begin
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(coalesce(p_ids, '{}'::uuid[])) x where x is not null and x <> p_me;
  foreach u in array ids loop
    if not exists(select from public.warmth_link_friends where user_id=u and friend_id=p_me and invites_on) or public.warmth_link__is_blocked(p_me, u) then
      raise exception 'LINK_NOT_FRIEND: 只能邀請自己的聯機好友';
    end if;
  end loop;
  return ids;
end $$;

create or replace function public.warmth_link_friends() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar, 'remark', f.remark, 'since', f.created_at,
           'label',f.label,'messages',f.messages_on,'invites',f.invites_on,
           'room', (select r.id from public.warmth_link_rooms r where r.kind = 'direct' and r.a_id = least(me, p.id) and r.b_id = greatest(me, p.id)))
         order by f.label, case when f.remark <> '' then f.remark else p.nickname end), '[]'::jsonb) into out
    from public.warmth_link_friends f join public.warmth_link_profiles p on p.id = f.friend_id
   where f.user_id = me;
  return jsonb_build_object('friends', out);
end $$;

create or replace function public.warmth_link__post(p_room uuid, p_sender uuid, p_kind text, p_body text, p_meta jsonb, p_client text, p_sum text)
returns public.warmth_link_messages
language plpgsql volatile security definer set search_path = '' as $$
declare m public.warmth_link_messages;
begin
  perform 1 from public.warmth_link_rooms where id=p_room for update;
  insert into public.warmth_link_messages(room_id, sender_id, kind, body, meta, client_id, created_at)
  values (p_room, p_sender, p_kind, p_body, coalesce(p_meta, '{}'::jsonb), p_client, clock_timestamp())
  returning * into m;
  update public.warmth_link_rooms
     set last_id = m.id, last_at = m.created_at, last_kind = p_kind, last_text = left(coalesce(p_sum, ''), 80), last_sender = p_sender
   where id = p_room;
  return m;
end $$;

-- Receiving a preview in an authenticated inbox is delivery, not a read receipt.
create or replace function public.warmth_link_delivered(p_ids bigint[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me();
begin
  update public.warmth_link_members h set delivered_id=d.mid
    from (select m.room_id,max(m.id) mid from public.warmth_link_messages m
      join public.warmth_link_rooms r on r.id=m.room_id and r.kind='direct'
      where m.id=any(p_ids[1:100]) and m.sender_id<>me and m.kind<>'system' and m.recalled_at is null
        and public.warmth_link__is_friend(me,m.sender_id)
      group by m.room_id) d
    where h.room_id=d.room_id and h.user_id=me and d.mid>greatest(h.delivered_id,h.cleared_before_id,h.last_read_id);
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.warmth_link_messages(p_room uuid, p_after bigint default null, p_before bigint default null, p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  out jsonb; n integer; v_seen bigint; v_delivered bigint;
begin
  mem := public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room;
  if p_after is not null then
    select coalesce(jsonb_agg(public.warmth_link__mj(x) order by x.id), '[]'::jsonb), count(*) into out, n from (
      select m.* from public.warmth_link_messages m
       where m.room_id = p_room and m.id > greatest(p_after, mem.cleared_before_id)
         and (m.kind = 'system' or not exists (select 1 from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id))
       order by m.id asc limit lim + 1) x;
    if n > lim then out := out - lim; end if;
  else
    select coalesce(jsonb_agg(public.warmth_link__mj(x) order by x.id), '[]'::jsonb), count(*) into out, n from (
      select m.* from public.warmth_link_messages m
       where m.room_id = p_room and m.id > mem.cleared_before_id and (p_before is null or m.id < p_before)
         and (m.kind = 'system' or not exists (select 1 from public.warmth_link_blocks b where b.user_id = me and b.blocked_id = m.sender_id))
       order by m.id desc limit lim + 1) x;
    if n > lim then out := out - 0; end if;
  end if;
  if r.kind = 'direct' then
    select last_read_id,delivered_id into v_seen,v_delivered from public.warmth_link_members where room_id = p_room and user_id <> me limit 1;
  end if;
  return jsonb_build_object('messages', out, 'more', n > lim, 'rev', r.rev, 'last_id', r.last_id, 'seen', coalesce(v_seen, 0), 'read', mem.last_read_id,
    'delivered',greatest(0,v_seen,v_delivered),'cleared',mem.cleared_before_id);
end $$;

create or replace function public.warmth_link_read(p_room uuid, p_upto bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); mem public.warmth_link_members; v_last bigint; v bigint;
begin
  mem := public.warmth_link__member(p_room, me);
  select last_id into v_last from public.warmth_link_rooms where id = p_room;
  v := greatest(mem.last_read_id, least(coalesce(p_upto, v_last), v_last));
  update public.warmth_link_members set last_read_id = greatest(last_read_id,v)
   where room_id = p_room and user_id = me and last_read_id < v;
  select last_read_id into v from public.warmth_link_members where room_id=p_room and user_id=me;
  return jsonb_build_object('read', v);
end $$;

create or replace function public.warmth_link_rooms() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); out jsonb;
begin
  select coalesce(jsonb_agg(x.j order by x.pinned desc, x.last_at desc), '[]'::jsonb) into out from (
    select m.pinned, r.last_at,
      jsonb_build_object('id', r.id, 'kind', r.kind, 'rev', r.rev,
        'name', case when r.kind = 'group' then r.name else '' end,
        'avatar', case when r.kind = 'group' then r.avatar else null end,
        'n', (select count(*) from public.warmth_link_members mm where mm.room_id = r.id),
        'owner', coalesce(r.kind = 'group' and r.owner_id = me, false),
        'ai', exists(select from public.warmth_link_guests where room_id=r.id),
        'muted', m.muted, 'pinned', m.pinned,
        'unread', public.warmth_link__unread(r.id, me, greatest(m.last_read_id, m.cleared_before_id)),
        'last', case when r.last_id > m.cleared_before_id and r.last_id > 0 and (r.last_sender is null or not exists(
                  select from public.warmth_link_blocks where user_id=me and blocked_id=r.last_sender)) then jsonb_build_object('id', r.last_id, 'kind', r.last_kind, 'text', r.last_text, 'at', r.last_at,
                  'mine', coalesce(r.last_sender = me, false),
                  'by', case when r.kind = 'group' and r.last_kind <> 'system' and r.last_sender is not null and r.last_sender <> me then
                          coalesce(nullif((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = r.last_sender), ''),
                                   nullif((select mm.nick from public.warmth_link_members mm where mm.room_id = r.id and mm.user_id = r.last_sender), ''),
                                   public.warmth_link__name(r.last_sender)) else '' end)
                else null end,
        'at', r.last_at,
        'peer', case when r.kind = 'direct' then (
            select public.warmth_link__pj(o.id) || jsonb_build_object(
                     'remark', coalesce((select f.remark from public.warmth_link_friends f where f.user_id = me and f.friend_id = o.id), ''),
                     'friend', public.warmth_link__is_friend(me, o.id))
              from (select case when r.a_id = me then r.b_id else r.a_id end as id) o)
          else null end) j
      from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id
     where m.user_id = me) x;
  return jsonb_build_object('rooms', out);
end $$;

create table if not exists public.warmth_friend_reactions (
  mid bigint references public.warmth_link_messages on delete cascade,
  pid uuid references public.warmth_link_profiles on delete cascade,
  emoji text not null check (emoji in ('👍','❤️','😂','😮','😢','🙏')),
  primary key(mid,pid)
);
alter table public.warmth_friend_reactions enable row level security;
revoke all on public.warmth_friend_reactions from public,anon,authenticated;
create or replace function public.warmth_link__reactions(mid_ bigint,me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by emoji),'[]') from (
    select emoji,count(*) n,bool_or(pid=me) mine from public.warmth_friend_reactions
    where mid=mid_ and not public.warmth_link__is_blocked(me,pid)
    group by emoji
  ) q
$$;

create or replace function public.warmth_link__mj(m public.warmth_link_messages) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'room', m.room_id, 'sender', m.sender_id, 'kind', m.kind,
    'body', case when m.recalled_at is null then m.body else '' end,
    'meta', case when m.recalled_at is null then m.meta else '{}'::jsonb end,
    'reactions',case when m.recalled_at is null then public.warmth_link__reactions(m.id,public.warmth_link_my_pid()) else '[]'::jsonb end,
    'reply',m.reply_to,'edited',m.edited_at,'at', m.created_at, 'recalled', m.recalled_at is not null, 'cid', m.client_id)
$$;

create or replace function public.warmth_link_recall(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); m public.warmth_link_messages; mem public.warmth_link_members;
begin
  select * into m from public.warmth_link_messages where id = p_id and sender_id = me for update;
  if m.id is null then raise exception 'LINK_NOT_FOUND: 找不到這則訊息'; end if;
  mem := public.warmth_link__member(m.room_id, me);
  if m.kind not in ('text', 'voice', 'sticker', 'image', 'bot','asset') then raise exception 'LINK_BAD: 這種訊息不能撤回'; end if;
  if m.recalled_at is not null then return jsonb_build_object('recalled', true); end if;
  if m.created_at < clock_timestamp() - interval '2 minutes' then raise exception 'LINK_TOO_LATE: 超過 2 分鐘，不能撤回了'; end if;
  update public.warmth_link_messages set recalled_at = clock_timestamp(), body = '', meta = '{}'::jsonb where id = m.id;
  delete from public.warmth_friend_assets where id=m.id;
  delete from public.warmth_friend_reactions where mid=m.id;
  update public.warmth_link_rooms set pin=case when pin=m.id then null else pin end,rev=rev+1 where id=m.room_id;
  perform public.warmth_link__sys(m.room_id, me, public.warmth_link__name(me) || ' 撤回了一則訊息', jsonb_build_object('recall', m.id), false);
  return jsonb_build_object('recalled', true);
end $$;


alter table public.warmth_link_rooms add column if not exists ai_epoch uuid not null default gen_random_uuid();
create or replace function public.warmth_link__reset_ai() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid uuid:=coalesce(new.room_id,old.room_id);
begin
  if tg_table_name='warmth_link_members' and not exists(
    select 1 from public.warmth_link_guests where room_id=rid
  ) then return null; end if;
  update public.warmth_link_members set ai_after=null where room_id=rid and ai_after is not null;
  update public.warmth_link_rooms set ai_epoch=gen_random_uuid(),rev=rev+1 where id=rid;
  return null;
end $$;
create or replace trigger friends_reset_members after insert or delete on public.warmth_link_members
  for each row execute function public.warmth_link__reset_ai();
create or replace trigger friends_reset_guests after insert or delete or update of key,name on public.warmth_link_guests
  for each row execute function public.warmth_link__reset_ai();

-- Only messages written after the last participant opted in. Never fetch another room's memory.
create or replace function public.warmth_link__after(rid uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select case when bool_and(ai_after is not null)
    and exists(select from public.warmth_link_guests where room_id=rid)
    and not exists(select 1 from public.warmth_link_rooms r where id=rid and kind='direct' and
      (select count(*) from public.warmth_link_friends f where f.messages_on and
        ((f.user_id=r.a_id and f.friend_id=r.b_id) or (f.user_id=r.b_id and f.friend_id=r.a_id)))<>2)
    and not exists(select from public.warmth_link_members a join public.warmth_link_members b using(room_id)
      join public.warmth_link_blocks d on d.user_id=a.user_id and d.blocked_id=b.user_id where a.room_id=rid)
    then max(greatest(ai_after,cleared_before_id)) end from public.warmth_link_members where room_id=rid
$$;
create or replace function public.warmth_link_ai(p_room uuid,p_consent boolean default null,p_book text default null,p_context boolean default false,p_expected uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); r public.warmth_link_rooms; a public.warmth_link_members; cutoff bigint; lines jsonb;
begin
  select * into r from public.warmth_link_rooms where id=p_room for update;
  a:=public.warmth_link__member(p_room,me);
  if p_book is not null then
    if r.owner_id is distinct from me or length(p_book)>1500 then raise exception 'LINK_FORBIDDEN: 只有群主能修改群世界書（1500 字內）'; end if;
    perform public.warmth_link__safe(p_book);
    update public.warmth_link_members set ai_after=null where room_id=p_room;
    update public.warmth_link_rooms set book=p_book,rev=rev+1,ai_epoch=gen_random_uuid() where id=p_room returning * into r;
    a.ai_after:=null;
  end if;
  if p_consent and (p_expected is distinct from r.ai_epoch or not exists(
      select 1 from public.warmth_link_guests where room_id=p_room)) then
    raise exception 'LINK_GONE: AI 或授權範圍已變更，請重新查看';
  end if;
  if p_consent is not null and p_consent<>(a.ai_after is not null) then
    update public.warmth_link_members set ai_after=case when p_consent then r.last_id end
      where user_id=me and room_id=p_room returning * into a;
    update public.warmth_link_rooms set rev=rev+1,ai_epoch=case when p_consent then ai_epoch else gen_random_uuid() end
      where id=p_room returning * into r;
  end if;
  cutoff:=public.warmth_link__after(p_room);
  if p_context then
    if cutoff is null or not exists(select from public.warmth_link_guests where owner_id=me and room_id=p_room) then
      raise exception 'LINK_FORBIDDEN: 所有成員同意後，AI 才能讀取新對話';
    end if;
    select jsonb_agg(jsonb_build_object('who',case when kind='bot' then meta->>'name' else public.warmth_link__name(sender_id) end,
      'bot',kind='bot','me',sender_id=me,'text',left(body,300),'id',id) order by id) into lines
      from (select * from public.warmth_link_messages where room_id=p_room and id>cutoff and recalled_at is null
            and kind in ('text','bot') order by id desc limit 20) x;
  end if;
  return jsonb_build_object('consent',a.ai_after is not null,'enabled',cutoff is not null,'epoch',r.ai_epoch,
    'guests',coalesce((select jsonb_agg(jsonb_build_object('owner',owner_id,'name',name)) from public.warmth_link_guests where room_id=p_room),'[]'),
    'lines',coalesce(lines,'[]'),'book',r.book,'pin',case when r.pin>a.cleared_before_id then r.pin end);
end $$;

create or replace function public.warmth_link_status(p_room uuid default null,p_action text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); who text; busy boolean; state text;
begin
  update public.warmth_link_profiles set active_at=now() where id=me and presence<>'hidden'
    and (active_at is null or active_at<now()-interval '20 seconds');
  if p_room is null then return '{}'::jsonb; end if;
  perform public.warmth_link__member(p_room,me);
  if p_action in ('typing','recording','stop') then
    update public.warmth_link_members set typing_at=case when p_action<>'stop' then now() end, recording=p_action='recording'
     where room_id=p_room and user_id=me and (typing_at is null or typing_at<now()-interval '2 seconds' or p_action='stop')
       and exists(select from public.warmth_link_profiles where id=me and presence<>'hidden') and not public.warmth_link__minor(me);
  end if;
  select p.nickname,m.recording into who,busy from public.warmth_link_members m join public.warmth_link_profiles p on p.id=m.user_id
    where m.room_id=p_room and p.id<>me and m.typing_at>now()-interval '6 seconds' and p.presence<>'hidden'
      and not public.warmth_link__is_blocked(me,p.id) and not public.warmth_link__minor(p.id)
      and (exists(select from public.warmth_link_rooms where id=p_room and kind='group')
        or exists(select from public.warmth_link_friends where user_id=me and friend_id=p.id and messages_on))
    order by m.typing_at desc limit 1;
  select p.presence into state from public.warmth_link_members m join public.warmth_link_profiles p on p.id=m.user_id
    where m.room_id=p_room and p.id<>me and p.active_at>now()-interval '65 seconds'
      and public.warmth_link__is_friend(me,p.id) and not public.warmth_link__minor(p.id) limit 1;
  return jsonb_build_object('who',who,'recording',busy,'presence',state);
end $$;

-- Membership, history cutoff and blocks must also apply to references and downloads.
create or replace function public.warmth_link__visible(mid bigint,me uuid) returns public.warmth_link_messages
language plpgsql stable security definer set search_path = '' as $$
declare m public.warmth_link_messages;
begin
  select x.* into m from public.warmth_link_messages x join public.warmth_link_members a using(room_id)
    where x.id=mid and x.id>a.cleared_before_id and a.user_id=me and x.recalled_at is null
      and not exists(select from public.warmth_link_blocks where user_id=me and blocked_id=x.sender_id);
  if not found then raise exception 'LINK_FORBIDDEN: 無法讀取這則訊息'; end if;
  return m;
end $$;

create or replace function public.warmth_link_react(p_id bigint,p_emoji text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); m public.warmth_link_messages; r public.warmth_link_rooms;
begin
  m:=public.warmth_link__visible(p_id,me);
  select * into r from public.warmth_link_rooms where id=m.room_id for update;
  m:=public.warmth_link__visible(p_id,me);
  if m.kind in ('system','activity') or public.warmth_link__is_blocked(me,m.sender_id) or
      (r.kind='direct' and not exists(select from public.warmth_link_friends
       where user_id=case when r.a_id=me then r.b_id else r.a_id end and friend_id=me and messages_on)) then
    raise exception 'LINK_FORBIDDEN: 無法回應這則訊息';
  end if;
  perform public.warmth_link__hit(me,'react',40,interval '1 minute','操作太頻繁');
  if p_emoji is null then
    delete from public.warmth_friend_reactions where pid=me and mid=p_id;
  elsif p_emoji in ('👍','❤️','😂','😮','😢','🙏') then
    insert into public.warmth_friend_reactions values (p_id,me,p_emoji)
    on conflict (mid,pid) do update set emoji=excluded.emoji;
  else raise exception 'LINK_BAD: 無效表情'; end if;
  update public.warmth_link_rooms set rev=rev+1 where id=m.room_id;
  return public.warmth_link__reactions(p_id,me);
end $$;

create or replace function public.warmth_link_asset(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); m public.warmth_link_messages:=public.warmth_link__visible(p_id,me);
begin
  perform public.warmth_link__hit(me,'download',60,interval '1 minute','下載太頻繁');
  return (select m.meta||jsonb_build_object('data',encode(content,'base64')) from public.warmth_friend_assets where id=m.id);
end $$;

create or replace function public.warmth_link_manage(p_id bigint,p_action text,p_body text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); m public.warmth_link_messages:=public.warmth_link__visible(p_id,me);
  r public.warmth_link_rooms;
begin
  if p_action='get' then return public.warmth_link__mj(m); end if;
  perform public.warmth_link__hit(me,'manage',40,interval '1 minute','操作太頻繁');
  select * into r from public.warmth_link_rooms where id=m.room_id for update;
  if p_action='save' then
    insert into public.warmth_friend_marks values(me,m.id) on conflict do nothing;
  elsif p_action='unsave' then
    delete from public.warmth_friend_marks where pid=me and mid=m.id;
  elsif p_action='pin' and (r.owner_id=me or (r.kind='direct' and public.warmth_link__is_friend(r.a_id,r.b_id))) then
    update public.warmth_link_rooms set pin=case when pin=m.id then null else m.id end,rev=rev+1 where id=m.room_id;
  elsif p_action='edit' and m.kind='text' and m.sender_id=me and length(btrim(p_body)) between 1 and 2000
    and (r.kind='group' or exists(select from public.warmth_link_friends where user_id=case when r.a_id=me then r.b_id else r.a_id end and friend_id=me and messages_on)) then
    perform public.warmth_link__safe(p_body);
    update public.warmth_link_messages set body=btrim(p_body),edited_at=now() where id=m.id and recalled_at is null returning * into m;
    if not found then raise exception 'LINK_GONE: 訊息已撤回'; end if;
    update public.warmth_link_rooms set last_text=case when last_id=m.id then left(m.body,80) else last_text end,
      rev=rev+1 where id=m.room_id;
  else raise exception 'LINK_FORBIDDEN: 無法操作這則訊息'; end if;
  return public.warmth_link__mj(m);
end $$;
create or replace function public.warmth_link_saved(p_room uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.warmth_link__mj(x.m) order by (x.m).id desc),'[]') from (
    select m from public.warmth_friend_marks s join public.warmth_link_messages m on m.id=s.mid
      join public.warmth_link_members a on a.room_id=m.room_id and a.user_id=s.pid
      where s.pid=public.warmth_link__me() and m.room_id=p_room and m.id>a.cleared_before_id and m.recalled_at is null
      and not exists(select from public.warmth_link_blocks where user_id=s.pid and blocked_id=m.sender_id)
      order by m.id desc limit 50
  ) x
$$;
create or replace function public.warmth_link_send(p_room uuid, p_kind text, p_body text default '', p_meta jsonb default '{}'::jsonb, p_client_id text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me(); mem public.warmth_link_members; r public.warmth_link_rooms; m public.warmth_link_messages;
  k text := lower(btrim(coalesce(p_kind, ''))); body text := coalesce(p_body, ''); meta jsonb := coalesce(p_meta, '{}'::jsonb); o jsonb := '{}'::jsonb;
  cid text := nullif(left(btrim(coalesce(p_client_id, '')), 64), ''); peer uuid; n integer; sm text; g public.warmth_link_guests;
  ref public.warmth_link_messages; raw bytea; mime text; fname text;
  amt integer; cnt integer; md text; note text; v_to uuid; pk bigint; v_img text; v_name text;
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text,1));
  select * into r from public.warmth_link_rooms where id = p_room for update;   -- 同一個聊天室一次寫一則，順序才一致
  mem := public.warmth_link__member(p_room, me);
  if cid is not null then
    select * into m from public.warmth_link_messages where sender_id = me and client_id = cid;
    if m.id is not null and (m.room_id<>p_room or m.id<=mem.cleared_before_id) then raise exception 'LINK_BAD: 訊息編號衝突'; end if;
    if m.id is not null then return public.warmth_link__mj(m); end if;   -- 重送：回原本那一則
  end if;
  if jsonb_typeof(meta) <> 'object' then raise exception 'LINK_BAD: 訊息格式不對'; end if;
  if r.kind = 'direct' then
    peer := case when r.a_id = me then r.b_id else r.a_id end;
    if public.warmth_link__is_blocked(me, peer) then raise exception 'LINK_BLOCKED: 你們之間有封鎖，不能傳訊息'; end if;
    if not exists(select from public.warmth_link_friends where user_id=peer and friend_id=me and messages_on) then raise exception 'LINK_NOT_FRIEND: 你們目前無法傳訊息'; end if;
  end if;
  select count(*) into n from public.warmth_link_messages where sender_id = me and kind <> 'system' and created_at > clock_timestamp() - interval '1 minute';
  if n >= 30 then raise exception 'LINK_RATE: 傳得太快了，休息一下再傳（每分鐘最多 30 則）'; end if;

  perform public.warmth_link__safe(body);
  if meta ? 'reply' then
    ref:=public.warmth_link__visible((meta->>'reply')::bigint,me);
    if ref.room_id<>p_room then raise exception 'LINK_FORBIDDEN: 只能引用本聊天室的訊息'; end if;
  end if;
  if k = 'asset' then
    perform public.warmth_link__hit(me,'upload',30,interval '1 day','今日附件已達上限');
    mime:=lower(split_part(meta->>'mime',';',1));
    fname:=left(regexp_replace(coalesce(meta->>'name',''), '[^[:alnum:] _.-]', '', 'g'),80);
    if coalesce(mime,'') not in ('audio/webm','audio/ogg','audio/mp4','audio/mpeg','video/mp4','video/webm','image/gif','image/png','image/jpeg','image/webp','application/pdf','application/zip','text/plain','text/markdown')
      or coalesce(length(meta->>'data'),0) not between 4 and 6990508 then raise exception 'LINK_BAD: 不支援此附件類型或大小'; end if;
    raw:=decode(meta->>'data','base64');
    if octet_length(raw) not between 1 and 5242880 then raise exception 'LINK_TOO_BIG: 附件上限 5 MB'; end if;
    o:=jsonb_build_object('name',fname,'mime',mime,'size',octet_length(raw));
    body:=''; sm:=case when mime like 'audio/%' then '[音訊]' when mime like 'video/%' then '[影片]' when mime='image/gif' then '[GIF]' when mime like 'image/%' then '[圖片]' else '[檔案]' end || ' ' || fname;
  elsif k = 'text' then
    body := btrim(body, E' \n\r\t');
    if body = '' then raise exception 'LINK_BAD: 訊息是空的'; end if;
    if char_length(body) > 2000 then raise exception 'LINK_TOO_BIG: 訊息太長了（上限 2000 字）'; end if;
    sm := body;
  elsif k = 'voice' then
    body := btrim(body, E' \n\r\t');
    if body = '' then raise exception 'LINK_BAD: 語音是空的'; end if;
    if char_length(body) > 500 then raise exception 'LINK_TOO_BIG: 語音太長了（上限 500 字）'; end if;
    o := jsonb_build_object('dur', coalesce(public.warmth_link__int(meta, 'dur', 1, 120), least(60, greatest(1, char_length(body) / 4))));
    sm := '[語音] ' || body;
  elsif k = 'sticker' then
    v_name := public.warmth_link__line(meta ->> 'name', 40);
    if coalesce(meta ->> 'img', '') <> '' then
      o := jsonb_build_object('name', v_name, 'img', public.warmth_link__img(meta ->> 'img', 102400, '表情'));
    elsif coalesce(meta ->> 'id', '') ~ '^[A-Za-z0-9_.:-]{1,60}$' then
      o := jsonb_build_object('name', v_name, 'id', meta ->> 'id');
    else
      raise exception 'LINK_BAD: 表情的格式不對';
    end if;
    body := ''; sm := '[表情]' || case when v_name <> '' then ' ' || v_name else '' end;
  elsif k = 'image' then
    v_img := public.warmth_link__img(meta ->> 'img', 409600, '圖片');
    if v_img is null then raise exception 'LINK_BAD: 沒有圖片'; end if;
    o := jsonb_build_object('img', v_img, 'w', coalesce(public.warmth_link__int(meta, 'w', 1, 8000), 0), 'h', coalesce(public.warmth_link__int(meta, 'h', 1, 8000), 0));
    body := ''; sm := '[圖片]';
  elsif k = 'bot' then
    if public.warmth_link__after(p_room) is null or meta->>'epoch' is distinct from r.ai_epoch::text then raise exception 'LINK_FORBIDDEN: AI 授權尚未完成或已變更'; end if;
    select * into g from public.warmth_link_guests where room_id = p_room and owner_id = me;
    if g.room_id is null then raise exception 'LINK_FORBIDDEN: 你沒有帶角色進這個聊天'; end if;
    if g.last_at is not null and g.last_at > clock_timestamp() - interval '6 seconds' then raise exception 'LINK_RATE: 角色說得太快了'; end if;
    body := btrim(body, E' \n\r\t');
    if body = '' then raise exception 'LINK_BAD: 訊息是空的'; end if;
    if char_length(body) > 2000 then raise exception 'LINK_TOO_BIG: 訊息太長了（上限 2000 字）'; end if;
    update public.warmth_link_guests set last_at = clock_timestamp() where room_id = p_room and owner_id = me;
    o := jsonb_build_object('name', g.name, 'key', g.key);
    sm := g.name || '：' || body;
  elsif k in ('redpacket', 'transfer') then
    amt := public.warmth_link__int(meta, 'amount', 1, 2000000);
    if amt is null then raise exception 'LINK_BAD: 金額要在 0.1 到 200000 之間'; end if;
    note := public.warmth_link__line(meta ->> 'note', 40);
    if k = 'transfer' then
      cnt := 1; md := 'even';
      if r.kind = 'direct' then v_to := peer;
      else
        begin v_to := (meta ->> 'to')::uuid; exception when others then v_to := null; end;
        if v_to is null or v_to = me or not exists (select 1 from public.warmth_link_members where room_id = p_room and user_id = v_to) then
          raise exception 'LINK_BAD: 請選一位群成員當收款人';
        end if;
      end if;
    else
      md := case when meta ->> 'mode' = 'even' then 'even' else 'luck' end;
      if r.kind = 'direct' then cnt := 1;
      else
        cnt := coalesce(public.warmth_link__int(meta, 'count', 1, 50), 0);
        select count(*) into n from public.warmth_link_members where room_id = p_room;
        if cnt < 1 or cnt > n then raise exception 'LINK_BAD: 紅包個數要在 1 到群人數（%）之間', n; end if;
      end if;
      if amt < cnt then raise exception 'LINK_BAD: 金額太少，每個紅包至少 0.1'; end if;
    end if;
    insert into public.warmth_link_packets(room_id, sender_id, kind, to_id, mode, total, count, shares, note)
    values (p_room, me, k, v_to, md, amt, cnt, public.warmth_link__split(amt, cnt, md), note) returning id into pk;
    o := jsonb_build_object('packet', pk, 'amount', amt, 'count', cnt, 'mode', md, 'note', note) ||
         case when v_to is null then '{}'::jsonb else jsonb_build_object('to', v_to, 'to_name', public.warmth_link__name(v_to)) end;
    body := note;
    sm := case when k = 'transfer' then '[轉帳]' else '[紅包]' end || case when note <> '' then ' ' || note else '' end;
  else
    raise exception 'LINK_BAD: 不支援的訊息種類';
  end if;

  m := public.warmth_link__post(p_room, me, k, body, o, cid, sm);
  if ref.id is not null then update public.warmth_link_messages set reply_to=ref.id where id=m.id returning * into m; end if;
  if raw is not null then insert into public.warmth_friend_assets values(m.id,raw); end if;
  if pk is not null then update public.warmth_link_packets set msg_id = m.id where id = pk; end if;
  update public.warmth_link_members set last_read_id = m.id where room_id = p_room and user_id = me;
  return public.warmth_link__mj(m);
end $$;


create or replace function public.warmth_link_changes(p_room uuid,p_ids bigint[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); a public.warmth_link_members:=public.warmth_link__member(p_room,me);
begin
  return (select coalesce(jsonb_object_agg(m.id,jsonb_build_object('reactions',public.warmth_link__reactions(m.id,me)) || case when m.edited_at is null then '{}'::jsonb
    else jsonb_build_object('edited',m.edited_at,'body',m.body) end),'{}')
    from public.warmth_link_messages m where m.room_id=p_room and m.id=any(p_ids[1:100]) and m.id>a.cleared_before_id
      and m.recalled_at is null and not exists(select from public.warmth_link_blocks where user_id=me and blocked_id=m.sender_id));
end $$;

-- Text projection for search and user-initiated downloads. Never return blobs, URLs or SDP.
create or replace function public.warmth_link_history(p_room uuid,p_before bigint default null,p_query text default '',
  p_filter text default 'all',p_since timestamptz default null,p_until timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); a public.warmth_link_members:=public.warmth_link__member(p_room,me);
begin
  if length(p_query)>80 or p_filter not in ('all','images','files') then raise exception 'LINK_BAD: 請檢查搜尋條件'; end if;
  perform public.warmth_link__hit(me,'history',90,interval '1 minute','查詢太頻繁，請稍後再試');
  return (select coalesce(jsonb_agg(to_jsonb(q) order by id desc),'[]') from (
    select id,created_at as at,kind,body,edited_at as edited,reply_to as reply,
           case when kind='bot' then 'AI · '||(meta->>'name') when kind='system' then '系統'
                else public.warmth_link__name(sender_id) end as author,
           case when kind in ('sticker','asset') then meta->>'name' end as filename,
           case when kind='asset' then meta->>'mime' end as mime
    from public.warmth_link_messages m where room_id=p_room and id>a.cleared_before_id
      and (p_before is null or id<p_before) and recalled_at is null
      and (p_since is null or created_at>=p_since) and (p_until is null or created_at<p_until)
      and (p_filter='all' or (p_filter='images' and (kind='image' or (kind='asset' and meta->>'mime' like 'image/%')))
           or (p_filter='files' and kind='asset'))
      and (coalesce(p_query,'')='' or strpos(lower(body||' '||coalesce(meta->>'name','')),lower(p_query))>0)
      and (kind='system' or not exists(select from public.warmth_link_blocks where user_id=me and blocked_id=m.sender_id))
    order by id desc limit 100) q);
end $$;

-- Together v1: private two-person rooms. The invitation is a real, ordered message.
create table if not exists public.warmth_friend_activities (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.warmth_link_rooms on delete cascade,
  host uuid not null references public.warmth_link_profiles on delete cascade,
  players uuid[] not null, ready uuid[] not null default '{}',
  kind text not null,
  phase text not null default 'lobby' check(phase in ('lobby','playing','done')),
  rev integer not null default 1, invite bigint references public.warmth_link_messages on delete cascade,
  started_at timestamptz, seconds numeric not null default 0, track bigint,
  board text not null default '.........', turn_id uuid, winner uuid,
  strokes jsonb not null default '[]'
);
alter table public.warmth_friend_activities drop constraint if exists warmth_friend_activities_kind_check;
alter table public.warmth_friend_activities add constraint warmth_friend_activities_kind_check
  check(kind in ('grid','study','draw','music','video','voicecall','videocall'));
create index if not exists warmth_friend_activity_room on public.warmth_friend_activities(room_id);
alter table public.warmth_friend_activities enable row level security;
revoke all on public.warmth_friend_activities from public,anon,authenticated;

create or replace function public.warmth_link__peer(rid uuid,me uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare peer uuid;
begin
  perform public.warmth_link__member(rid,me);
  select case when a_id=me then b_id else a_id end into peer from public.warmth_link_rooms where id=rid and kind='direct';
  if peer is null or public.warmth_link__is_blocked(me,peer) or
    (select count(*) from public.warmth_link_friends where messages_on and invites_on and
      ((user_id=peer and friend_id=me) or (user_id=me and friend_id=peer)))<>2 then
    raise exception 'LINK_FORBIDDEN: 僅限雙方允許邀請的真人好友私聊';
  end if;
  return peer;
end $$;

create or replace function public.warmth_link_create_activity(p_room uuid,p_type text,p_client_id text,p_track bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); peer uuid; a public.warmth_friend_activities; m public.warmth_link_messages;
  title text; cid text:=nullif(left(btrim(p_client_id),64),'');
begin
  perform pg_advisory_xact_lock(hashtextextended(me::text,1));
  perform 1 from public.warmth_link_rooms where id=p_room for update;
  peer:=public.warmth_link__peer(p_room,me);
  select * into m from public.warmth_link_messages where sender_id=me and client_id=cid;
  if found then
    if m.room_id<>p_room or m.kind<>'activity' then raise exception 'LINK_BAD: 訊息編號衝突'; end if;
    return public.warmth_link__mj(public.warmth_link__visible(m.id,me));
  end if;
  perform public.warmth_link__hit(me,'invite',6,interval '1 minute','邀請過於頻繁');
  title:=case p_type when 'grid' then '圈圈叉叉' when 'study' then '一起學習' when 'draw' then '一起畫畫'
    when 'voicecall' then '語音通話' when 'videocall' then '視訊通話' when 'music' then '一起聽歌' when 'video' then '一起看影片' end;
  if p_type in ('voicecall','videocall') and (public.warmth_link__minor(me) or public.warmth_link__minor(peer)) then
    raise exception 'LINK_FORBIDDEN: 受保護帳號無法使用直接影音通話';
  end if;
  if title is null or cid is null then raise exception 'LINK_BAD: 請確認活動類型'; end if;
  if p_type in ('music','video') then
    m:=public.warmth_link__visible(p_track,me);
    if m.room_id<>p_room or m.kind<>'asset' or split_part(m.meta->>'mime','/',1)<>(case when p_type='music' then 'audio' else 'video' end) then
      raise exception 'LINK_BAD: 請選擇本聊天的影音附件'; end if;
  else p_track:=null; end if;
  insert into public.warmth_friend_activities(room_id,host,players,kind,track)
    values(p_room,me,array[me],p_type,p_track) returning * into a;
  m:=public.warmth_link__post(p_room,me,'activity',title,jsonb_build_object('activity',a.id,'type',p_type),cid,title);
  update public.warmth_friend_activities set invite=m.id where id=a.id;
  return public.warmth_link__mj(m);
end $$;

create or replace function public.warmth_link_activity(p_id uuid,p_action text default 'get',p_rev integer default null,p_arg jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); peer uuid; a public.warmth_friend_activities; pos int; mark text;
  line int[]; pt jsonb; v_now timestamptz:=clock_timestamp(); allowed boolean;
begin
  select * into a from public.warmth_friend_activities where id=p_id for update;
  peer:=public.warmth_link__peer(a.room_id,me);
  perform public.warmth_link__visible(a.invite,me);
  if a.track is not null then perform public.warmth_link__visible(a.track,me); end if;
  if a.kind='study' and a.phase='playing' and a.started_at<=v_now-interval '25 minutes' then
    a.phase:='done';
  end if;
  if p_action is distinct from 'get' then
    if a.phase='done' or (p_rev is distinct from a.rev and p_action not in ('stroke','ready','unready','transfer')) then
      raise exception 'LINK_GONE: 房間已變更，請重新確認';
    end if;
    perform public.warmth_link__hit(me,'activity',180,interval '1 minute','操作太快了');
    if a.kind in ('voicecall','videocall') then raise exception 'LINK_FORBIDDEN: 請使用通話操作'; end if;
    allowed:=me=any(a.players);
    if p_action='join' and not allowed and a.phase='lobby' and cardinality(a.players)=1 then
      a.players:=array_append(a.players,me);
    elsif not allowed then raise exception 'LINK_FORBIDDEN: 請先加入';
    elsif p_action='leave' then
      a.players:=array_remove(a.players,me); a.ready:='{}';
      if cardinality(a.players)=0 or a.phase='playing' then a.phase:='done'; end if;
      a.host:=coalesce(a.players[1],me);
    elsif p_action='transfer' and me=a.host and peer=any(a.players) then
      a.host:=peer;
    elsif p_action in ('ready','unready') and a.phase='lobby' then
      a.ready:=array_remove(a.ready,me);
      if p_action='ready' then a.ready:=array_append(a.ready,me); end if;
    elsif p_action='start' and a.phase='lobby' and me=a.host and cardinality(a.ready)=2 then
      a.phase:='playing';a.turn_id:=a.players[1];a.started_at:=v_now;
    elsif p_action='finish' and me=a.host then a.phase:='done';
    elsif a.phase<>'playing' then raise exception 'LINK_FORBIDDEN: 請等兩人準備好，由房主開始';
    elsif p_action='move' and a.kind='grid' and a.turn_id=me then
      pos:=public.warmth_link__int(p_arg,'cell',1,9);
      if pos is null or substr(a.board,pos,1)<>'.' then raise exception 'LINK_BAD: 請選空格'; end if;
      mark:=case when a.players[1]=me then 'O' else 'X' end;
      a.board:=overlay(a.board placing mark from pos for 1);
      a.turn_id:=peer;
      foreach line slice 1 in array array[[1,2,3],[4,5,6],[7,8,9],[1,4,7],[2,5,8],[3,6,9],[1,5,9],[3,5,7]] loop
        if substr(a.board,line[1],1)=mark and substr(a.board,line[2],1)=mark and substr(a.board,line[3],1)=mark then
          a.winner:=me; a.phase:='done';
        end if;
      end loop;
      if strpos(a.board,'.')=0 then a.phase:='done'; end if;
    elsif p_action='stroke' and a.kind='draw' then
      if jsonb_typeof(p_arg) is distinct from 'array' or length(p_arg::text)>2500 or jsonb_array_length(a.strokes)>=300 then
        raise exception 'LINK_LIMIT: 筆畫過長或畫布已滿（300 筆）'; end if;
      for pt in select value from jsonb_array_elements(p_arg) loop
        if pt::text !~ '^\[[0-9]{1,3}, [0-9]{1,3}\]$' then raise exception 'LINK_BAD: 座標錯誤'; end if;
      end loop;
      a.strokes:=a.strokes||jsonb_build_array(jsonb_build_object('ink',me=a.players[1],'points',p_arg));
    elsif p_action='pause' and me=a.host and a.track is not null and a.started_at is not null then
      a.seconds:=a.seconds+extract(epoch from v_now-a.started_at); a.started_at:=null;
    elsif p_action='resume' and me=a.host and a.track is not null and a.started_at is null then a.started_at:=v_now;
    else raise exception 'LINK_FORBIDDEN: 無法執行這個操作'; end if;
    update public.warmth_friend_activities set host=a.host,players=a.players,ready=a.ready,phase=a.phase,rev=a.rev+1,
      started_at=a.started_at,seconds=a.seconds,board=a.board,turn_id=a.turn_id,winner=a.winner,strokes=a.strokes
      where id=a.id returning * into a;
    perform public.warmth_link__wake(array[me,peer],'activity');
  end if;
  return to_jsonb(a)||jsonb_build_object('elapsed',a.seconds+coalesce(extract(epoch from v_now-a.started_at),0));
end $$;
-- Call signaling stays separate from messages. A call can only be answered by the invited peer.
create table if not exists public.warmth_friend_calls (
  id uuid primary key references public.warmth_friend_activities on delete cascade,
  offer text not null, answer text, expires_at timestamptz not null default now()+interval '2 minutes'
);
alter table public.warmth_friend_calls enable row level security;
revoke all on public.warmth_friend_calls from public,anon,authenticated;
create or replace function public.warmth_link_call(p_id uuid,p_action text default 'get',p_sdp text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid:=public.warmth_link__me(); peer uuid; a public.warmth_friend_activities; x public.warmth_friend_calls; m public.warmth_link_messages;
begin
  select * into a from public.warmth_friend_activities where id=p_id and kind in ('voicecall','videocall') for update;
  peer:=public.warmth_link__peer(a.room_id,me);
  m:=public.warmth_link__visible(a.invite,me);
  if p_action<>'end' and (public.warmth_link__minor(me) or public.warmth_link__minor(peer)) then
    raise exception 'LINK_FORBIDDEN: 受保護帳號無法使用直接影音通話';
  end if;
  select * into x from public.warmth_friend_calls where id=a.id;
  if a.phase='done' or (a.phase='lobby' and now()>m.created_at+interval '2 minutes') or
     (a.phase='playing' and now()>a.started_at+interval '2 hours') then
    delete from public.warmth_friend_calls where id=a.id;
    return jsonb_build_object('state','ended');
  end if;
  if p_action<>'get' then
    perform public.warmth_link__hit(me,'call',20,interval '1 minute','通話操作過於頻繁');
    delete from public.warmth_friend_calls where expires_at<now();
    if p_action='end' then
      delete from public.warmth_friend_calls where id=a.id;
      update public.warmth_friend_activities set phase='done' where id=a.id;
    elsif coalesce(octet_length(p_sdp),0) not between 16 and 65536 or left(p_sdp,3)<>'v=0' then
      raise exception 'LINK_BAD: 通話格式錯誤';
    elsif p_action='offer' and me=a.host and x.id is null and a.phase='lobby' then
      insert into public.warmth_friend_calls(id,offer) values(a.id,p_sdp);
    elsif p_action='answer' and me<>a.host and x.id is not null and a.phase='lobby' then
      update public.warmth_friend_calls set answer=p_sdp,expires_at=now()+interval '2 minutes' where id=a.id;
      update public.warmth_friend_activities set phase='playing',started_at=now(),players=array_append(players,me) where id=a.id;
    else raise exception 'LINK_FORBIDDEN: 此通話已由其他裝置接通或已結束'; end if;
    perform public.warmth_link__wake(array[me,peer],'activity');
    return jsonb_build_object('ok',true);
  end if;
  return jsonb_build_object('host',a.host=me,'video',a.kind='videocall','state',a.phase,
    'sdp',case when x.expires_at>=now() then case when a.host=me then x.answer else x.offer end end);
end $$;

-- Public endpoints only. Never grant internal helpers to the gateway.
do $$
declare f record;
begin
  for f in select oid::regprocedure as sig,proname from pg_proc where pronamespace='public'::regnamespace and starts_with(proname,'warmth_link_')
  loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if not starts_with(f.proname,'warmth_link__') then execute format('grant execute on function %s to authenticated',f.sig); end if;
  end loop;
end $$;
notify pgrst,'reload schema';
commit;

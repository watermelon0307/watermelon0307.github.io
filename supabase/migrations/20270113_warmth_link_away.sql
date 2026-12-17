-- WARMTH Friends · 主人不在時，帶進聊天室的角色也能說話。Apply after 20270109_warmth_friends.sql, in order.
--
-- 帶角色進聊天室的人（主人）預設把角色卡（人設，App 送 1200 字以內）存在這裡；聊天室裡可以關掉，關掉就清空。
-- 角色卡只有後端（service role 的 warmth_link__away_*）讀得到：沒有任何函式把人設回給成員，主人自己也拿不回來。
-- 主人的 App 開著、那台裝置會回話時，照舊由主人的裝置回，並且每 25 秒報一次「我在」（warmth_link_guest_alive）；
-- 超過 60 秒沒報（或 App 放到背景），叫到角色的成員的 App 就請官方模型代說（supabase/functions/llm 的 POST /link/away）。
-- 費用扣叫到角色的那個人：只能為自己說的話（或自己帶來的角色說的話）請別人的角色接話。
-- 代說的話跟主人裝置說的一樣記在角色名下（kind 'bot'、meta {name, key}、client_id 'away:觸發的那則:看到哪一則'），
-- 也受同樣的限制：全員同意 AI 讀取、同一角色 6 秒一句、角色之間連著最多 4 句、內容檢查。
-- 不改 warmth_link_guests 的 key／name（改了會重設全員授權），不加進 Realtime。
begin;

create table if not exists public.warmth_friend_cards (
  room_id     uuid not null,
  owner_id    uuid not null,
  key         text not null check (char_length(key) <= 40),
  persona     text not null default '' check (char_length(persona) <= 4000),   -- 空字串：沒開「我不在時也能聊」（這一列只記主人在不在）
  every       boolean not null default false,                                   -- 主人設的「每句都回」（代說時只在一對一聊天室算數）
  alive_at    timestamptz,                                                      -- 主人的裝置最後一次報「我在」
  done_id     bigint not null default 0,                                        -- 代說時看過的最後一則：之前的都算回過了
  busy_until  timestamptz,                                                      -- 正在代說：同一個角色一次只寫一句
  busy_token  uuid,
  updated_at  timestamptz not null default now(),
  primary key (room_id, owner_id),
  foreign key (room_id, owner_id) references public.warmth_link_guests(room_id, owner_id) on delete cascade
);
alter table public.warmth_friend_cards enable row level security;
revoke all on public.warmth_friend_cards from public, anon, authenticated;

-- 同一位主人在這個聊天室換了一個角色：舊角色卡立刻刪掉，不留在伺服器上
create or replace function public.warmth_link__card_reset() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.warmth_friend_cards where room_id = new.room_id and owner_id = new.owner_id and key is distinct from new.key;
  return null;
end $$;
create or replace trigger friends_card_reset after update of key on public.warmth_link_guests
  for each row execute function public.warmth_link__card_reset();

-- 主人存角色卡。p_persona 空白或 null＝關掉並清空；p_key 要是現在帶著的這個角色（換了、離開了就是 LINK_GONE）
create or replace function public.warmth_link_guest_card(p_room uuid, p_key text, p_persona text default null, p_every boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_link_guests; v text := btrim(coalesce(p_persona, ''), E' \n\r\t');
begin
  perform public.warmth_link__member(p_room, me);
  select * into g from public.warmth_link_guests where room_id = p_room and owner_id = me;
  if g.room_id is null or g.key is distinct from coalesce(p_key, '') then raise exception 'LINK_GONE: 你帶來的角色已經換了或離開了'; end if;
  if v = '' then
    update public.warmth_friend_cards set persona = '', busy_until = null, busy_token = null, updated_at = clock_timestamp()
     where room_id = p_room and owner_id = me;
    return jsonb_build_object('away', false);
  end if;
  if char_length(v) > 4000 then raise exception 'LINK_TOO_BIG: 角色設定太長了（上限 4000 字）'; end if;
  perform public.warmth_link__safe(v);
  perform public.warmth_link__hit(me, 'card', 120, interval '1 hour', '角色卡改得太頻繁了，等一下再試');
  insert into public.warmth_friend_cards(room_id, owner_id, key, persona, every, updated_at)
  values (p_room, me, g.key, v, coalesce(p_every, false), clock_timestamp())
  on conflict (room_id, owner_id) do update set key = excluded.key, persona = excluded.persona, every = excluded.every, updated_at = excluded.updated_at;
  return jsonb_build_object('away', true);
end $$;

-- 主人的裝置報「我在」：App 開著、這台裝置會回話時每 25 秒一次。p_off＝App 放到背景，馬上讓別人的 App 接手代說
create or replace function public.warmth_link_guest_alive(p_rooms uuid[], p_off boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  insert into public.warmth_friend_cards(room_id, owner_id, key, alive_at)
  select g.room_id, g.owner_id, g.key, case when p_off then null else clock_timestamp() end
    from public.warmth_link_guests g where g.owner_id = me and g.room_id = any((coalesce(p_rooms, '{}'::uuid[]))[1:50])
  on conflict (room_id, owner_id) do update set alive_at = excluded.alive_at;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'n', n);
end $$;

-- 這個聊天室裡哪些角色在主人不在時也能說話（成員都能查；不含人設，也不透露主人現在在不在）
create or replace function public.warmth_link_guest_cards(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__member(p_room, me);
  return coalesce((select jsonb_agg(jsonb_build_object('owner', c.owner_id, 'key', c.key, 'every', c.every, 'mine', c.owner_id = me) order by c.owner_id)
    from public.warmth_friend_cards c join public.warmth_link_guests g on g.room_id = c.room_id and g.owner_id = c.owner_id and g.key = c.key
   where c.room_id = p_room and c.persona <> ''), '[]'::jsonb);
end $$;

-- 後端（service role）：叫到角色的人想請官方模型代說。p_caller 是後端驗過登入的 auth.users id。
-- 可以的話佔住這個角色 120 秒（token），回人設、對話與提示詞要用的資料；不行回 skip（again：過這麼多毫秒可以再問一次）。
-- wait：觸發的那句先叫到名字、而且會回話的角色還沒說，後端等一下再問（p_hold false 就不等了）。
create or replace function public.warmth_link__away_claim(p_room uuid, p_owner uuid, p_trigger bigint, p_caller uuid, p_hold boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid; r public.warmth_link_rooms; g public.warmth_link_guests; c public.warmth_friend_cards; t public.warmth_link_messages;
  cutoff bigint; tl text; pos integer; run integer; lines jsonb; seen bigint; tok uuid;
begin
  select id into me from public.warmth_link_profiles where user_id = p_caller;
  if me is null or me = p_owner or not exists(select from public.warmth_link_members where room_id = p_room and user_id = me) then
    return jsonb_build_object('skip', 'member');                -- 主人自己的角色由主人的裝置回
  end if;
  select * into r from public.warmth_link_rooms where id = p_room for update;
  select * into g from public.warmth_link_guests where room_id = p_room and owner_id = p_owner;
  select * into c from public.warmth_friend_cards where room_id = p_room and owner_id = p_owner for update;
  if g.room_id is null or c.room_id is null or c.persona = '' or c.key is distinct from g.key then return jsonb_build_object('skip', 'card'); end if;
  cutoff := public.warmth_link__after(p_room);
  if cutoff is null then return jsonb_build_object('skip', 'consent'); end if;
  select * into t from public.warmth_link_messages where id = p_trigger and room_id = p_room;
  -- 誰在聊就扣誰：只能為自己說的話，或自己帶來的角色說的話
  if t.id is null or t.id <= cutoff or t.recalled_at is not null or t.kind not in ('text', 'bot') or t.sender_id <> me then
    return jsonb_build_object('skip', 'trigger');
  end if;
  if t.id <= c.done_id then return jsonb_build_object('skip', 'done'); end if;
  -- 有叫到角色：名字、引用角色說的話，或「每句都回」（只在一對一聊天室；群裡沒叫名字不代說，免得大家說一句就被扣一次）
  tl := lower(t.body); pos := strpos(tl, lower(g.name));
  if pos = 0 and not (c.every and r.kind = 'direct') and not exists(
      select from public.warmth_link_messages q where q.id = t.reply_to and q.room_id = p_room and q.kind = 'bot' and q.sender_id = p_owner) then
    return jsonb_build_object('skip', 'call');
  end if;
  -- 最後一句真人的文字之後，角色連著說了幾句（跟主人裝置的規則一樣，最多 4 句）
  select count(*) into run from public.warmth_link_messages
   where room_id = p_room and id > cutoff and kind = 'bot' and recalled_at is null
     and id > coalesce((select max(id) from public.warmth_link_messages where room_id = p_room and kind = 'text' and recalled_at is null), 0);
  if t.kind = 'bot' and run >= 4 then return jsonb_build_object('skip', 'run'); end if;
  if c.alive_at > clock_timestamp() - interval '60 seconds' then return jsonb_build_object('skip', 'later', 'again', 20000); end if;
  if c.busy_until > clock_timestamp() then return jsonb_build_object('skip', 'later', 'again', 8000); end if;
  if p_hold and pos > 0 and exists(
      select from public.warmth_link_guests o
        join public.warmth_friend_cards oc on oc.room_id = o.room_id and oc.owner_id = o.owner_id and oc.key = o.key
       where o.room_id = p_room and o.owner_id <> p_owner and not (t.kind = 'bot' and o.owner_id = t.sender_id)
         and strpos(tl, lower(o.name)) between 1 and pos - 1
         and (oc.persona <> '' or oc.alive_at > clock_timestamp() - interval '60 seconds')
         and not exists(select from public.warmth_link_messages b where b.room_id = p_room and b.id > t.id and b.kind = 'bot' and b.sender_id = o.owner_id)) then
    return jsonb_build_object('wait', true);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('who', case when x.kind = 'bot' then x.meta->>'name' else public.warmth_link__name(x.sender_id) end,
      'bot', x.kind = 'bot', 'self', x.kind = 'bot' and x.sender_id = p_owner, 'owner', x.kind <> 'bot' and x.sender_id = p_owner,
      'text', left(x.body, 300), 'id', x.id) order by x.id), '[]'::jsonb), max(x.id)
    into lines, seen
    from (select * from public.warmth_link_messages where room_id = p_room and id > cutoff and recalled_at is null
            and kind in ('text', 'bot') order by id desc limit 20) x;
  tok := gen_random_uuid();
  update public.warmth_friend_cards set busy_until = clock_timestamp() + interval '120 seconds', busy_token = tok
   where room_id = p_room and owner_id = p_owner;
  return jsonb_build_object('token', tok, 'epoch', r.ai_epoch, 'seen', greatest(coalesce(seen, 0), t.id), 'trigger', t.id, 'run', run,
    'name', g.name, 'persona', c.persona, 'owner_name', public.warmth_link__name(p_owner), 'book', r.book, 'kind', r.kind,
    'guests', coalesce((select jsonb_agg(o.name order by o.created_at) from public.warmth_link_guests o where o.room_id = p_room and o.owner_id <> p_owner), '[]'::jsonb),
    'minor', exists(select from public.warmth_link_members m where m.room_id = p_room and public.warmth_link__minor(m.user_id)),
    'lines', lines);
end $$;

-- 後端：代說的那一句貼到聊天室，記在主人帶來的角色名下。只有佔住的那一次（token）能貼；
-- 授權、角色變了，或主人自己的裝置已經先回了，就不貼（skip）。wait：同一個角色 6 秒內說過話，過這麼多毫秒再貼。
create or replace function public.warmth_link__away_post(p_room uuid, p_owner uuid, p_token uuid, p_body text, p_trigger bigint, p_seen bigint, p_epoch uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.warmth_link_rooms; g public.warmth_link_guests; c public.warmth_friend_cards; m public.warmth_link_messages;
  body text := left(btrim(coalesce(p_body, ''), E' \n\r\t'), 2000); why text;
begin
  select * into r from public.warmth_link_rooms where id = p_room for update;
  select * into c from public.warmth_friend_cards where room_id = p_room and owner_id = p_owner for update;
  if c.room_id is null or p_token is null or c.busy_token is distinct from p_token then return jsonb_build_object('skip', 'lost'); end if;
  select * into g from public.warmth_link_guests where room_id = p_room and owner_id = p_owner;
  if g.room_id is null or g.key is distinct from c.key or c.persona = '' then why := 'card';
  elsif public.warmth_link__after(p_room) is null or r.ai_epoch is distinct from p_epoch then why := 'consent';
  elsif exists(select from public.warmth_link_messages b where b.room_id = p_room and b.id > p_trigger and b.kind = 'bot' and b.sender_id = p_owner
                 and b.recalled_at is null and coalesce(b.client_id, '') not like 'away:%') then why := 'answered';
  elsif body = '' then why := 'empty';
  end if;
  if why is null then
    begin perform public.warmth_link__safe(body); exception when others then why := 'safety'; end;
  end if;
  if why is not null then
    update public.warmth_friend_cards set busy_until = null, busy_token = null where room_id = p_room and owner_id = p_owner;
    return jsonb_build_object('skip', why);
  end if;
  if g.last_at > clock_timestamp() - interval '6 seconds' then
    return jsonb_build_object('wait', greatest(200, ceil(extract(epoch from (g.last_at + interval '6 seconds' - clock_timestamp())) * 1000)::integer + 200));
  end if;
  m := public.warmth_link__post(p_room, p_owner, 'bot', body, jsonb_build_object('name', g.name, 'key', g.key),
    'away:' || p_trigger || ':' || p_seen, g.name || '：' || body);
  update public.warmth_link_guests set last_at = clock_timestamp() where room_id = p_room and owner_id = p_owner;
  update public.warmth_friend_cards set done_id = greatest(done_id, p_seen), busy_until = null, busy_token = null
   where room_id = p_room and owner_id = p_owner;
  return jsonb_build_object('msg', public.warmth_link__mj(m));
end $$;

-- 後端：沒寫成（額度用完、模型出錯）就放開，讓之後還能再代說
create or replace function public.warmth_link__away_release(p_room uuid, p_owner uuid, p_token uuid) returns jsonb
language sql volatile security definer set search_path = '' as $$
  with u as (update public.warmth_friend_cards set busy_until = null, busy_token = null
              where room_id = p_room and owner_id = p_owner and busy_token = p_token returning 1)
  select jsonb_build_object('ok', exists(select from u))
$$;

-- 主人用的三支給登入的人；warmth_link__away_* 只給後端（service role）；其他內部小工具誰都不給
do $$
declare f record;
begin
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('warmth_link_guest_card', 'warmth_link_guest_alive', 'warmth_link_guest_cards', 'warmth_link__card_reset',
                    'warmth_link__away_claim', 'warmth_link__away_post', 'warmth_link__away_release')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if starts_with(f.proname, 'warmth_link__away_') then execute format('grant execute on function %s to service_role', f.sig);
    elsif not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

-- 註銷帳號：提出後等 10 天才真的刪除，期間隨時可以撤回。可以重複執行。
-- 先跑 20270505_warmth_link_safety.sql。
-- 只有 Edge Function「account」（service role）能提出、撤回、執行；本人的登入憑證只能查日期。
-- 為什麼要等：讓人反悔、讓好友有時間存下聊天，也避免註銷再註冊重複領新用戶的免費額度。
begin;
set local lock_timeout = '5s';

create table if not exists public.warmth_account_closings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  asked_at timestamptz not null default now(),
  due_at timestamptz not null,
  started_at timestamptz,             -- 開始刪除的時間：之後不能撤回
  tried_at timestamptz,
  tries integer not null default 0,
  stuck text);
create index if not exists warmth_account_closings_due on public.warmth_account_closings(due_at);

-- 刪掉的帳號留下的雜湊：只用來判斷「這個新帳號是不是已經領過新用戶優惠」。400 天後刪除。
-- m: 信箱、p: 手機、d: 裝置、y: 付款人。都是 HMAC，沒有金鑰就算不出原本是什麼
create table if not exists public.warmth_gone_marks (
  mark text primary key check (mark ~ '^[mpdy]:[A-Za-z0-9:_.-]{8,160}$'),
  at timestamptz not null default now(),
  until timestamptz not null default now() + interval '400 days');

create or replace function public.warmth_account__days() returns interval language sql immutable set search_path = '' as $$ select interval '10 days' $$;

-- 還有錢沒處理完就不能註銷
create or replace function public.warmth_account__owed(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare bal bigint := 0; pend integer := 0;
begin
  if to_regclass('public.warmth_creator_ledger') is null then return false; end if;
  execute 'select coalesce(sum(amount_fen), 0) from public.warmth_creator_ledger where creator_id = $1' into bal using p_user;
  execute 'select count(*) from public.warmth_creator_withdrawals where creator_id = $1 and status = ''requested''' into pend using p_user;
  return bal > 0 or pend > 0;
end $$;

-- 告訴每位好友一次：聊天會消失，要留的先存
create or replace function public.warmth_account__tell(p_user uuid, p_due timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pid uuid; r record; v_text text; ids uuid[] := '{}';
begin
  if to_regclass('public.warmth_link_profiles') is null then return; end if;
  select id into v_pid from public.warmth_link_profiles where user_id = p_user;
  if v_pid is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_pid::text, 1));   -- 跟他自己傳訊息的順序一樣（先鎖自己，再鎖聊天室），兩邊才不會互相等
  perform public.warmth_link__quiet_set(v_pid, 'closing', p_due is not null);
  v_text := case when p_due is null then '帳號已取消註銷，聊天會繼續保留' else '帳號將於 ' || to_char(p_due at time zone 'Asia/Taipei', 'FMMM 月 FMDD 日') || '註銷，這裡的聊天會一併刪除，想留的內容請先備份' end;
  for r in select x.id, f.friend_id from public.warmth_link_friends f join public.warmth_link_rooms x on x.kind = 'direct' and x.a_id = least(v_pid, f.friend_id) and x.b_id = greatest(v_pid, f.friend_id) where f.user_id = v_pid order by x.id loop
    perform public.warmth_link__sys(r.id, v_pid, public.warmth_link__name(v_pid) || ' 的' || v_text, jsonb_build_object('closing', p_due));
    ids := ids || r.friend_id;
  end loop;
  perform public.warmth_link__wake(ids || v_pid, 'message');
end $$;

create or replace function public.warmth_account_close(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.warmth_account_closings; n integer; v_pid uuid := (select id from public.warmth_link_profiles where user_id = p_user);
begin
  if public.warmth_account__owed(p_user) then return jsonb_build_object('ok', false, 'reason', 'creator_balance'); end if;
  -- 提出、撤回、開始刪除都先鎖自己，再動 closings：一邊撤回一邊又提出的，才不會算漏次數，也不會互相等
  if v_pid is not null then perform pg_advisory_xact_lock(hashtextextended(v_pid::text, 1)); end if;
  -- 提出和撤回都會通知每一位好友：一天最多提出三次，不能拿來洗聊天
  if v_pid is not null and not exists (select from public.warmth_account_closings where user_id = p_user) then
    if (select count(*) from public.warmth_link_rate where user_id = v_pid and what = 'closing' and at > now() - interval '1 day') >= 3 then return jsonb_build_object('ok', false, 'reason', 'often'); end if;
    insert into public.warmth_link_rate(user_id, what) values (v_pid, 'closing');
  end if;
  insert into public.warmth_account_closings(user_id, due_at) values (p_user, now() + public.warmth_account__days()) on conflict (user_id) do nothing;
  get diagnostics n = row_count;
  select * into c from public.warmth_account_closings where user_id = p_user;
  if n > 0 then perform public.warmth_account__tell(p_user, c.due_at); end if;   -- 再按一次不會重算日期，也不會再通知
  return jsonb_build_object('ok', true, 'asked', c.asked_at, 'due', c.due_at);
end $$;

create or replace function public.warmth_account_keep(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.warmth_account_closings;
begin
  perform pg_advisory_xact_lock(hashtextextended(id::text, 1)) from public.warmth_link_profiles where user_id = p_user;
  select * into c from public.warmth_account_closings where user_id = p_user for update;
  if c.user_id is null then return jsonb_build_object('ok', true, 'already', true); end if;
  if c.started_at is not null then return jsonb_build_object('ok', false, 'reason', 'started'); end if;
  delete from public.warmth_account_closings where user_id = p_user;
  perform public.warmth_account__tell(p_user, null);
  return jsonb_build_object('ok', true);
end $$;

-- 先提出註銷、之後才打開好友功能的人：一開始就不公開
create or replace function public.warmth_account__late() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.warmth_account_closings where user_id = new.user_id) then perform public.warmth_link__quiet_set(new.id, 'closing', true); end if;
  return null;
end $$;
drop trigger if exists warmth_account_late on public.warmth_link_profiles;
create trigger warmth_account_late after insert on public.warmth_link_profiles for each row execute function public.warmth_account__late();

-- 給本人與 llm 查：沒有在註銷就是 null
create or replace function public.warmth_account_closing(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('asked', asked_at, 'due', due_at, 'started', started_at is not null, 'stuck', stuck) from public.warmth_account_closings where user_id = p_user
$$;
create or replace function public.warmth_account_state() returns jsonb
language sql stable security definer set search_path = '' as $$ select jsonb_build_object('closing', public.warmth_account_closing(auth.uid())) $$;

-- 到期的帳號，一次拿幾個；拿走的 15 分鐘內別人不會重複處理。試過還清不掉的排後面，不會一直擋住別人
create or replace function public.warmth_account_due(p_max integer default 5) returns uuid[]
language sql security definer set search_path = '' as $$
  with x as (select user_id from public.warmth_account_closings where due_at <= now() and (tried_at is null or tried_at < now() - least(interval '1 day', interval '15 minutes' * (1 + tries))) order by tries, due_at limit least(greatest(coalesce(p_max, 5), 1), 20) for update skip locked),
    y as (update public.warmth_account_closings c set tried_at = now(), tries = tries + 1 from x where c.user_id = x.user_id returning c.user_id)
  select coalesce(array_agg(user_id), '{}') from y
$$;

-- 幾年的聊天一次刪不完：登入服務刪一個帳號只等十秒，超過就整個作廢，那個帳號永遠刪不掉。所以先分批清掉最重的：
-- 私聊、在群裡說過的話（留著，換成沒有名字）、好友。回 true 才算清完；沒清完的下一輪接著清。別人正在用的那個聊天室先跳過
create or replace function public.warmth_account__clear(p_user uuid, p_for interval default interval '6 seconds') returns boolean
language plpgsql security definer set search_path = '' as $$
declare v uuid; r uuid; n integer; done boolean := true; t0 timestamptz := clock_timestamp();
begin
  if to_regprocedure('public.warmth_link__room_drop(uuid)') is null then return true; end if;
  select id into v from public.warmth_link_profiles where user_id = p_user;
  if v is null then return true; end if;
  perform pg_advisory_xact_lock(hashtextextended(v::text, 1));
  perform set_config('lock_timeout', '500ms', true); perform set_config('warmth.wakes', ';', true);   -- 要叫的人最後一次叫（__wake_all）
  for r in select id from public.warmth_link_rooms where kind = 'direct' and v in (a_id, b_id) order by id loop
    if clock_timestamp() > t0 + p_for then done := false; exit; end if;
    begin perform public.warmth_link__room_drop(r); exception when lock_not_available then done := false; end;
  end loop;
  while done loop
    update public.warmth_link_messages set sender_id = null where id in (select id from public.warmth_link_messages where sender_id = v limit 2000);
    get diagnostics n = row_count; exit when n = 0;
    done := clock_timestamp() < t0 + p_for;
  end loop;
  while done loop
    delete from public.warmth_link_friends where (user_id, friend_id) in (select user_id, friend_id from public.warmth_link_friends where v in (user_id, friend_id) limit 50);
    get diagnostics n = row_count; exit when n = 0;
    done := clock_timestamp() < t0 + p_for;
  end loop;
  perform public.warmth_link__wake_all();
  return done;
end $$;

-- 真的開始刪：再確認一次日期與欠款，留下雜湊。回 false 就先不要刪帳號（reason=busy：東西太多，下一輪接著清）
create or replace function public.warmth_account_begin(p_user uuid, p_marks text[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.warmth_account_closings;
begin
  perform pg_advisory_xact_lock(hashtextextended(id::text, 1)) from public.warmth_link_profiles where user_id = p_user;
  select * into c from public.warmth_account_closings where user_id = p_user for update;
  if c.user_id is null or c.due_at > now() then return jsonb_build_object('ok', false, 'reason', 'not_due'); end if;
  if public.warmth_account__owed(p_user) then update public.warmth_account_closings set stuck = 'creator_balance' where user_id = p_user; return jsonb_build_object('ok', false, 'reason', 'creator_balance'); end if;
  update public.warmth_account_closings set started_at = coalesce(started_at, now()), stuck = null where user_id = p_user;
  insert into public.warmth_gone_marks(mark) select distinct m from unnest(coalesce(p_marks, '{}')) m where m ~ '^[mp]:[A-Za-z0-9_-]{8,160}$' on conflict (mark) do update set at = now(), until = excluded.until;
  if to_regclass('public.warmth_claim_marks') is not null then   -- 領新人禮當時的裝置、信箱、手機：註銷前才換掉信箱的，原本那個也記得
    execute 'insert into public.warmth_gone_marks(mark) select distinct mark from public.warmth_claim_marks where user_id = $1 and kind = ''welcome'' and mark ~ ''^[dmp]:[A-Za-z0-9_-]{8,160}$'' on conflict (mark) do update set at = now(), until = excluded.until' using p_user;
  end if;
  begin   -- 付款人：首充雙倍依檔位記
    execute 'insert into public.warmth_gone_marks(mark) select distinct k from public.warmth_orders o, lateral (values (''y:'' || o.payer_key), (''y:'' || o.payer_key || '':'' || o.sku)) v(k)
      where o.user_id = $1 and o.kind = ''coins'' and o.status = ''paid'' and k ~ ''^y:[A-Za-z0-9:_.-]{8,160}$'' on conflict (mark) do update set at = now(), until = excluded.until' using p_user;
  exception when undefined_table or undefined_column then null; end;
  if not public.warmth_account__clear(p_user) then return jsonb_build_object('ok', false, 'reason', 'busy'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.warmth_gone_hit(p_marks text[]) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select from public.warmth_gone_marks where mark = any (p_marks) and until > now()) $$;

create or replace function public.warmth_account_sweep() returns void
language sql security definer set search_path = '' as $$ delete from public.warmth_gone_marks where until < now() $$;

/* ---------- 兩步驟驗證也擋雲端存檔 ---------- */
create or replace function public.warmth_second_ok() returns boolean
language sql stable security definer set search_path = '' as $$ select public.warmth_link__gate() is null $$;

do $$ begin
  if to_regprocedure('public.warmth_save__uid()') is not null then
    execute $f$create or replace function public.warmth_save__uid() returns uuid language plpgsql stable security definer set search_path = '' as $b$
      declare v uuid := auth.uid();
      begin
        if v is null then raise exception 'SAVE_AUTH: 請先登入雲端帳號'; end if;
        if not public.warmth_second_ok() then raise exception 'SAVE_AUTH: 請重新登入並完成兩步驟驗證'; end if;
        return v;
      end $b$ $f$;
  end if;
  if to_regprocedure('public.warmth_idn__uid()') is not null then
    execute $f$create or replace function public.warmth_idn__uid() returns uuid language plpgsql stable security definer set search_path = '' as $b$
      declare v uuid := auth.uid();
      begin
        if v is null then raise exception 'IDN_AUTH: 請先登入雲端帳號'; end if;
        if not public.warmth_second_ok() then raise exception 'IDN_AUTH: 請重新登入並完成兩步驟驗證'; end if;
        return v;
      end $b$ $f$;
  end if;
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "warmth second step" on storage.objects';
    execute $p$create policy "warmth second step" on storage.objects as restrictive for all to authenticated
      using (bucket_id not in ('warmth-saves', 'studio') or (select public.warmth_second_ok())) with check (bucket_id not in ('warmth-saves', 'studio') or (select public.warmth_second_ok())) $p$;
  end if;
exception when insufficient_privilege then raise notice '存檔的兩步驟檢查沒有套用：%', sqlerrm;
end $$;

-- 錢與訂單也是：只過了密碼、或已經被登出的登入，看不到也動不了。會員等級與剩餘額度每個畫面都要看，不擋（下單、扣款在 llm 那邊本來就要第二步）
do $$
declare t text; fn regprocedure; src text;
begin
  foreach t in array array['warmth_orders', 'warmth_coin_tx', 'warmth_wallets', 'warmth_qpack_tx', 'warmth_charges', 'warmth_usage', 'warmth_creators', 'warmth_creator_ledger', 'warmth_creator_withdrawals', 'warmth_market_orders', 'warmth_market_refunds', 'warmth_feedback'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists "warmth second step" on public.%I', t);
    execute format('create policy "warmth second step" on public.%I as restrictive for select to authenticated using ((select public.warmth_second_ok()))', t);
  end loop;
  -- 角色庫、劇本庫、論壇：看還是大家都能看；用這個帳號放上去、按讚、檢舉別人、改和刪，都要第二步
  foreach t in array array['warmth_char_library', 'warmth_script_library', 'warmth_forum_posts', 'warmth_forum_comments', 'warmth_forum_likes', 'warmth_char_library_reports', 'warmth_script_library_reports', 'warmth_forum_reports'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists "warmth second step add" on public.%I', t);
    execute format('create policy "warmth second step add" on public.%I as restrictive for insert to authenticated with check ((select public.warmth_second_ok()))', t);
  end loop;
  foreach t in array array['warmth_char_library', 'warmth_script_library', 'warmth_forum_posts', 'warmth_forum_comments', 'warmth_forum_likes'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists "warmth second step edit" on public.%I', t);
    execute format('drop policy if exists "warmth second step drop" on public.%I', t);
    execute format('create policy "warmth second step edit" on public.%I as restrictive for update to authenticated using ((select public.warmth_second_ok()))', t);
    execute format('create policy "warmth second step drop" on public.%I as restrictive for delete to authenticated using ((select public.warmth_second_ok()))', t);
  end loop;
  -- 創作者收益與提現的函式在 20261214：在「請先登入」後面多問一句。那支重跑過的話，這支也要再跑一次
  foreach fn in array array[to_regprocedure('public.warmth_creator_summary()'), to_regprocedure('public.warmth_creator_withdraw(bigint)')] loop
    if fn is null then continue; end if;
    src := pg_get_functiondef(fn);
    if strpos(src, 'warmth_second_ok') > 0 then continue; end if;
    if strpos(src, $a$raise exception 'MARKET_AUTH: 請先登入'; end if;$a$) = 0 then raise exception '% 的寫法變了，兩步驟的檢查沒有加上去', fn; end if;
    execute replace(src, $a$raise exception 'MARKET_AUTH: 請先登入'; end if;$a$, $a$raise exception 'MARKET_AUTH: 請先登入'; end if;
  if not public.warmth_second_ok() then raise exception 'MARKET_AUTH: 請重新登入並完成兩步驟驗證'; end if;$a$);
  end loop;
end $$;

/* ---------- 資料匯出：帳號本身 ---------- */
create or replace function public.warmth_account_export() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); out jsonb := '{}'; x jsonb; r text[];
begin
  if u is null or not public.warmth_second_ok() then raise exception 'LINK_AUTH: 請先登入'; end if;
  -- 表名、帳號欄位、要的欄位。客服回覆與審核內部欄位不在內
  foreach r slice 1 in array array[
    ['orders', 'warmth_orders', 'user_id', 'code, kind, sku, title, amount_cny, status, channel, created_at, paid_at', 'created_at'],
    ['coins', 'warmth_coin_tx', 'user_id', 'amount, balance, kind, note, created_at', 'created_at'],
    ['membership', 'warmth_members', 'user_id', 'tier, tier_until, pass_tier, pass_until', 'updated_at'],
    ['identities', 'warmth_identities', 'account_id', 'nickname, handle, bio, status, created_at', 'created_at'],
    ['feedback', 'warmth_feedback', 'user_id', 'kind, title, body, contact, status, reply, created_at', 'created_at'],
    ['forumPosts', 'warmth_forum_posts', 'author_id', 'title, body, board, anon, status, likes, comments, created_at', 'created_at'],
    ['forumComments', 'warmth_forum_comments', 'author_id', 'body, anon, status, created_at', 'created_at']] loop
    if to_regclass('public.' || r[2]) is null then continue; end if;
    begin
      execute format('select coalesce(jsonb_agg(to_jsonb(z)), ''[]''::jsonb) from (select %s from public.%I where %I = $1 order by %s limit 5000) z', r[4], r[2], r[3], r[5]) into x using u;
      out := out || jsonb_build_object(r[1], x);
    exception when undefined_column then null; end;
  end loop;
  return out || jsonb_build_object('account', (select jsonb_build_object('email', a.email, 'created', to_jsonb(a) -> 'created_at', 'phone', to_jsonb(a) -> 'phone') from auth.users a where a.id = u));
end $$;

do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then execute $q$select cron.schedule('warmth-gone-marks', '37 18 * * *', 'select public.warmth_account_sweep()')$q$; end if;
exception when others then raise notice 'cron 沒有開：%', sqlerrm;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_account_closings', 'warmth_gone_marks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_account__days', 'warmth_account__owed', 'warmth_account__tell', 'warmth_account_close', 'warmth_account_keep', 'warmth_account__late', 'warmth_account_closing',
    'warmth_account_state', 'warmth_account_due', 'warmth_account__clear', 'warmth_account_begin', 'warmth_gone_hit', 'warmth_account_sweep',
    'warmth_second_ok', 'warmth_account_export']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if f.proname !~ '__' and f.proname <> all (array['warmth_account_close', 'warmth_account_keep', 'warmth_account_closing', 'warmth_account_due', 'warmth_account_begin', 'warmth_gone_hit',
    'warmth_account_sweep']) then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.proname = any (array['warmth_account_close', 'warmth_account_keep', 'warmth_account_closing', 'warmth_account_due', 'warmth_account_begin', 'warmth_gone_hit',
    'warmth_account_sweep']) then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

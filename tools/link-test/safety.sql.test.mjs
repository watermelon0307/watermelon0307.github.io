// 帳號安全：兩步驟、登出的裝置、AI 權限、停權、檢舉處理、匯出、十天註銷、騷擾防護。只用本機臨時 PostgreSQL。
// 重點都是「不該能做的真的做不到」，不是畫面藏起來。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), J = JSON.stringify
await withRoomDatabase('20270505_warmth_link_safety.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const closing = await readFile(new URL('../../supabase/migrations/20270506_warmth_account_closing.sql', import.meta.url), 'utf8')
  await db.query(closing); await db.query(closing)
  const fails = (p, code, why) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}${why ? '（' + why + '）' : ''}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const [a, b, c, d, z] = await Promise.all(['阿玄', '小滿', 'Kai', '丁', '路人'].map((n) => person(n)))
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const ab = await pal(a, b), ac = await pal(a, c)
  const say = (p, room, text) => p.call('send', room, 'text', text)

  // ---------- 看不到、叫不動 ----------
  for (const t of ['warmth_link_holds', 'warmth_link_letters', 'warmth_link_quiet', 'warmth_link_left', 'warmth_account_closings', 'warmth_gone_marks'])
    assert.equal(await one(`select has_table_privilege('authenticated','public.${t}','select') or has_table_privilege('anon','public.${t}','select') v`), false, t)
  const open = await one(`select coalesce(jsonb_agg(proname order by proname),'[]') v from pg_proc where pronamespace='public'::regnamespace and (proname ~ '^warmth_(account|gone|second)' or proname in ('warmth_link_desk','warmth_link_desk_do','warmth_link_safety_sweep') or proname ~ '^warmth_link__(gate|held|self_id|quiet|take|desk|letter|export|fading|ai_noted)') and has_function_privilege('authenticated', oid, 'execute')`)
  assert.deepEqual(open, ['warmth_account_export', 'warmth_account_state', 'warmth_second_ok'])
  assert.equal(await one(`select count(*)::int v from pg_proc where pronamespace='public'::regnamespace and proname ~ '^warmth_(link_(desk|standing|devices|export|ai_center|ai_stop)|account_)' and has_function_privilege('anon', oid, 'execute')`), 0)
  ok('後台與內部函式、資料表都叫不動；匿名什麼都不行')

  // ---------- 兩步驟與登出 ----------
  await db.query(`create table auth.sessions(id uuid primary key, user_id uuid references auth.users(id) on delete cascade, created_at timestamptz default now(), refreshed_at timestamp, user_agent text, aal text, not_after timestamptz);
    create table auth.mfa_factors(id uuid primary key, user_id uuid references auth.users(id) on delete cascade, status text)`)
  const s1 = id(), s2 = id(), s3 = id()
  for (const [s, u] of [[s1, a], [s2, a], [s3, b]]) await db.query('insert into auth.sessions(id,user_id,user_agent,aal) values($1,$2,$3,$4)', [s, u.uid, 'UA ' + s.slice(0, 4), 'aal1'])
  const login = async (p, sid, aal = 'aal1') => { const x = await session(p); await x.c.query("select set_config('request.jwt.claims',$1,false)", [J({ sub: p.uid, session_id: sid, aal })]); return x }
  const a1 = await login(a, s1), a2 = await login(a, s2), a1b = await login(a, s1, 'aal2')
  assert.equal((await a1.call('contacts')).friends.length, 2)
  let list = (await a1.call('devices')).list
  assert.deepEqual([list.length, list[0].id, list[0].here, list.some((x) => 'ip' in x)], [2, s1, true, false], '只列自己的，不給 IP')
  await fails(a1.call('device_drop', s1), 'LINK_BAD', '這台要用登出')
  assert.equal((await a1.call('device_drop', s3)).n, 0, '別人的登入動不了'); assert.equal(await one('select count(*)::int v from auth.sessions where id=$1', s3), 1)
  assert.equal((await a1.call('device_drop', s2)).n, 1); await fails(a2.call('contacts'), 'LINK_AUTH', '權杖還沒過期也立刻失效'); await fails(a2.call('devices'), 'LINK_AUTH')
  await db.query("insert into auth.mfa_factors values($1,$2,'unverified')", [id(), a.uid]); await a1.call('contacts')
  await db.query("update auth.mfa_factors set status='verified' where user_id=$1", [a.uid])
  for (const [m, ...v] of [['contacts'], ['rooms'], ['devices'], ['export'], ['ai_stop'], ['standing']]) await fails(a1.call(m, ...v), 'LINK_SECOND', m)
  assert.equal((await a1b.call('contacts')).friends.length, 2)
  assert.equal((await a1.c.query('select public.warmth_second_ok() v')).rows[0].v, false); assert.equal((await a1b.c.query('select public.warmth_second_ok() v')).rows[0].v, true)
  await fails(a1.c.query('select public.warmth_account_export()'), 'LINK_AUTH')
  await db.query('delete from auth.mfa_factors'); ok('開了兩步驟就一定要過第二步；登出別台立刻生效；看不到也動不了別人的登入')

  // ---------- AI 權限中心 ----------
  await a.call('ai_scope', ab, 'digest', true, true); await b.call('ai_scope', ab, 'digest', true); await a.call('ai_scope', ac, 'memory', true)
  await say(a, ab, '週六去看展'); await say(b, ab, '好啊幾點')
  const got = await b.call('ai_read', ab, 'digest'); assert.equal(got.ok, true)
  let hub = await a.call('ai_center'); assert.deepEqual([hub.scopes.length, hub.uses.length, hub.uses[0].n, hub.uses[0].mine, hub.uses[0].who, hub.uses[0].name], [2, 1, got.lines.length, false, '小滿', '小滿'])
  assert.equal((await c.call('ai_center')).uses.length, 0, '不在那個聊天室的人看不到')
  await a.call('guest_set', ab, '晏晏', null, 'c1').catch(() => a.call('guest_set', ab, '晏晏'))
  const epoch = (await b.call('ai', ab)).epoch; await b.call('ai', ab, true, null, false, epoch)
  assert.deepEqual((await b.call('ai_center')).chars.map((x) => x.who[0]), ['晏晏'])
  assert.equal((await b.call('ai_stop', ab, 'chars')).n, 1); const after = await b.call('ai', ab); assert.ok(!after.consent && after.epoch !== epoch, '角色正在寫的回覆也作廢')
  assert.equal((await a.call('ai_stop', ac, 'memory')).n, 1); assert.equal((await a.call('ai_center')).scopes.length, 1)
  await a.call('ai_stop'); assert.equal((await a.call('ai_center')).scopes.length, 0); assert.equal((await b.call('ai_read', ab, 'digest')).ok, false, '有一個人收回，誰都不能再讀')
  assert.equal((await b.call('ai_center')).scopes.length, 1, '只收回自己的')
  ok('權限中心：看得到誰讀過幾則；單項、全部都能收回；只動自己的')

  // ---------- 檢舉處理 ----------
  const mid = await one("select id::text v from warmth_link_messages where sender_id=$1 and kind='text' order by id desc limit 1", b.id)
  await a.call('report_send', b.id, 'message', mid, '騷擾', '', null, false); await a.call('report', b.id, '詐騙')
  let desk = await one('select public.warmth_link_desk() v'); assert.equal(desk.open, 2); const q = desk.list.find((x) => x.kind === 'message')
  assert.deepEqual([q.evidence.text, q.target.nickname, q.reporter.nickname], ['好啊幾點', '小滿', '阿玄'])
  await fails(db.query('select public.warmth_link_desk_do($1,$2,$3)', [q.src, q.id, J({ act: 'nope' })]), 'LINK_BAD')
  await db.query('select public.warmth_link_desk_do($1,$2,$3)', [q.src, q.id, J({ act: 'remove', level: 'mute', days: 3, reason: '請停止騷擾' })])
  assert.ok((await a.call('messages', ab)).messages.find((m) => String(m.id) === mid).recalled, '訊息真的拿掉了')
  await fails(say(b, ab, '還在嗎'), 'LINK_HELD'); await fails(b.call('request', z.code, '嗨'), 'LINK_HELD'); await b.call('messages', ab)
  const mail = await b.call('standing'); assert.deepEqual([mail.holds[0].level, mail.news], ['mute', 1]); assert.match(mail.letters[0].body, /騷擾[\s\S]*請停止騷擾[\s\S]*至 /)
  assert.ok(!J(mail).includes('阿玄'), '不說是誰檢舉的')
  const mine = await a.call('standing', true); assert.equal(mine.letters[0].body, '你檢舉的訊息已移除。'); assert.equal((await a.call('standing')).news, 0)
  desk = await one('select public.warmth_link_desk() v'); assert.equal(desk.open, 1)
  await db.query('select public.warmth_link_desk_do($1,$2,$3)', ['', 0, J({ lift: q.target && (await one('select max(id)::int v from warmth_link_holds')) })]); await say(b, ab, '抱歉')
  const f = desk.list[0]; await db.query('select public.warmth_link_desk_do($1,$2,$3)', [f.src, f.id, J({ act: 'keep' })]); assert.equal(await one('select (public.warmth_link_desk()->>\'open\')::int v'), 0)
  // 停用：什麼都做不了，但看得到原因、拿得走資料
  await a.call('report', b.id, '詐騙'); const g = (await one('select public.warmth_link_desk() v')).list[0]
  await db.query('select public.warmth_link_desk_do($1,$2,$3)', [g.src, g.id, J({ act: 'remove', level: 'stop', days: 0 })])
  for (const [m, ...v] of [['contacts'], ['messages', ab], ['send', ab, 'text', 'x'], ['moments']]) await fails(b.call(m, ...v), 'LINK_HELD', m)
  assert.equal((await b.call('standing')).holds[0].level, 'stop'); assert.ok((await b.call('export')).parts.includes('me')); assert.ok((await b.call('export_read', 'messages', J({ room: ab }))).messages.length > 1); await fails(b.call('messages', ab), 'LINK_HELD', '匯出以外還是讀不到'); assert.equal((await z.call('request', b.code, '')).state, 'not_found')
  await db.query('select public.warmth_link_desk_do($1,$2,$3)', ['', 0, J({ lift: await one('select max(id)::int v from warmth_link_holds') })]); assert.equal((await b.call('contacts')).friends.length, 1); assert.equal((await z.call('request', b.code, '')).state, 'pending_out')
  await db.query("update warmth_friend_reports set done_at=now()-interval '181 days'; update warmth_link_reports set done_at=now()-interval '181 days'"); await db.query('select public.warmth_link_safety_sweep()')
  assert.equal(await one('select count(*)::int v from warmth_friend_reports where evidence is not null'), 0)
  ok('檢舉：下架、暫停發言、停用、解除都生效；雙方收到結果、不透露是誰；證據到期清掉')

  // ---------- 匯出 ----------
  const parts = (await a.call('export')).parts; assert.ok(['me', 'friend', 'chat', 'play', 'moments', 'safety', 'rooms', 'ai'].every((x) => parts.includes(x)), J(parts))
  for (const p of parts) { const x = J(await a.call('export', p)); assert.ok(!/@test\.invalid|user_id/.test(x), p + ' 不含別人的信箱與登入編號') }
  for (const p of ['me(uuid)', 'nope', '_x', "me'; drop"]) await fails(a.call('export', p), 'LINK_NOT_FOUND')
  assert.ok(parts.includes('play')); assert.deepEqual(parts, (await one("select jsonb_agg(substr(proname,21) order by proname) v from pg_proc where pronamespace='public'::regnamespace and proname ~ '^warmth_link__export_'")), '每一組寫的匯出都有列進來')
  await fails(z.call('export', 'me'), 'LINK_BAD', '要先開始一次'); await fails(z.call('export_read', 'messages', J({ room: ab })), 'LINK_BAD', '要先開始一次'); await z.call('export'); await assert.rejects(z.call('export_read', 'messages', J({ room: ab })), /LINK_/, '別人的聊天拿不到'); await fails(a.call('export_read', 'nope', '{}'), 'LINK_NOT_FOUND'); for (let i = 1; i < 6; i++) await a.call('export'); await fails(a.call('export'), 'LINK_RATE')
  ok('匯出：每一份都拿得到、只有自己的；不能亂叫別的函式')

  // ---------- 十天註銷 ----------
  await a.call('privacy', J({ searchable: true, requests: true })).catch(() => {}); await db.query('update warmth_link_profiles set searchable=true, requests_on=true where id=$1', [a.id])
  const r1 = await one('select public.warmth_account_close($1) v', a.uid), days = (Date.parse(r1.due) - Date.parse(r1.asked)) / 864e5; assert.equal(days, 10)
  const r2 = await one('select public.warmth_account_close($1) v', a.uid); assert.equal(r2.due, r1.due, '再按一次不會重算')
  const lines = async () => (await b.call('messages', ab)).messages.filter((m) => m.kind === 'system' && /註銷/.test(m.body)).map((m) => m.body)
  assert.equal((await lines()).length, 1); assert.ok((await b.call('fading'))[a.id]); assert.deepEqual(await z.call('fading'), {})
  assert.equal((await d.call('request', a.code, '')).state, 'not_found', '註銷中不能再被加'); await say(a, ab, '還是能聊天')
  assert.deepEqual([await one('select requests_on v from warmth_link_profiles where id=$1', a.id)], [false])
  assert.deepEqual(await one('select public.warmth_account_due() v'), []); assert.equal((await one('select public.warmth_account_begin($1) v', a.uid)).reason, 'not_due')
  await db.query('select public.warmth_account_keep($1)', [a.uid]); assert.equal((await lines()).length, 2); assert.equal(await one('select searchable and requests_on v from warmth_link_profiles where id=$1', a.id), true, '撤回後恢復原本的設定')
  // 到期：留下雜湊、好友那邊的聊天消失、群裡的留言變成已離開的成員
  const grp = (await a.call('group_create', '週末', [b.id, c.id])).room; await say(a, grp, '群裡的話'); const solo = (await a.call('group_create', '只剩我', [c.id])).room; await c.call('leave', solo)
  await db.query('select public.warmth_account_close($1)', [a.uid]); await db.query("update warmth_account_closings set due_at=now()-interval '1 minute'")
  assert.deepEqual(await one('select public.warmth_account_due() v'), [a.uid]); assert.deepEqual(await one('select public.warmth_account_due() v'), [], '同時只有一個在刪')
  assert.equal((await one('select public.warmth_account_begin($1,$2) v', a.uid, ['m:abcdefgh1234', 'bad'])).ok, true); assert.equal((await one('select public.warmth_account_keep($1) v', a.uid)).reason, 'started')
  await db.query('delete from auth.users where id=$1', [a.uid])
  assert.equal(await one("select public.warmth_gone_hit(array['m:abcdefgh1234']) v"), true); assert.equal(await one("select public.warmth_gone_hit(array['m:zzzzzzzz1234']) v"), false)
  await fails(b.call('messages', ab), 'LINK_'); const left = (await b.call('messages', grp)).messages.find((m) => m.body === '群裡的話'); assert.equal(left.sender, null, '群裡的話留著，但不再連到任何人')
  assert.ok([b.id, c.id].includes(await one('select owner_id v from warmth_link_rooms where id=$1', grp)), '群主交給還在的人'); assert.equal(await one('select count(*)::int v from warmth_link_rooms where id=$1', solo), 0, '沒有人的群不留著')
  assert.equal((await b.call('contacts')).friends.length, 0); assert.equal(await one('select count(*)::int v from warmth_account_closings'), 0)
  ok('註銷：等十天、可撤回、好友會先知道、到期才刪；刪完只留雜湊')

  // ---------- 騷擾防護 ----------
  const bc = await pal(b, c), g2 = (await b.call('group_create', '硬拉群', [c.id])).room
  await c.call('leave', g2); assert.equal((await b.call('invite', g2, [c.id])).added, 1); await c.call('leave', g2); await fails(b.call('invite', g2, [c.id]), 'LINK_FORBIDDEN', '退出後不能一直被拉回去')
  for (let i = 0; i < 20; i++) await b.call('pair_nick', c.id, 'offer', '名字' + i); await fails(b.call('pair_nick', c.id, 'offer', '再一個'), 'LINK_RATE', '共同暱稱不能一直提')
  let flood = 0; for (let i = 0; i < 70 && !flood; i++) await b.call('guest_set', bc, '角色' + i).catch((e) => { assert.match(e.message, /^LINK_RATE/); flood = i }); assert.ok(flood > 20, '一直換角色會停'); assert.equal((await b.call('send', bc, 'text', '說話不受影響')).id > 0, true)
  await c.call('block', b.id)
  assert.equal((await b.call('request', c.code, '')).state, 'pending_out', '被封鎖不會說破'); assert.equal((await c.call('requests')).incoming.length, 0)
  await fails(b.call('send', bc, 'text', '喂'), 'LINK_'); await fails(b.call('group_create', '再拉', [c.id]), 'LINK_'); await fails(b.call('direct', c.id), 'LINK_')
  await fails(b.call('moments', null, c.id), 'LINK_'); await fails(b.call('box_of', c.id), 'LINK_'); await fails(b.call('create_activity', bc, 'voicecall', id()), 'LINK_'); assert.deepEqual((await b.call('den_of', c.id)).lists, [])
  ok('共同暱稱、角色進出都有限次；封鎖後：訊息、通話、拉群、動態、提問箱、坑單全部擋住，對方看不出來')
})

// 帳號：推播規則（勿擾、提到我、特別關注、免打擾）、登入的裝置、兩步驟驗證、AI 權限總表、註銷。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomBytes, randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
const at = (path) => new URL('../../supabase/' + path, import.meta.url)
const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
const UA = {
  phone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
  phoneOld: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
}

await withRoomDatabase('20270317_warmth_link_account.sql', async ({ db, connect, person, load }) => {
  await load(); await load()
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const all = async (sql, ...v) => (await db.query(sql, v)).rows
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), d = await person('小白')
  const ab = await pal(a, b); await pal(a, c); await pal(b, c); await pal(a, d)
  assert.equal((await a.call('sessions')).ok, false, '沒有 auth.sessions 也不會壞')
  ok('沒有 Supabase 的登入表時，一切照舊')

  // ---------- 勿擾時段 ----------
  const due = (set, kind, when) => one('select to_char(public.warmth_link__due($1, $2, $3) at time zone \'utc\', \'MM-DD HH24:MI\') v', JSON.stringify(set), kind, when)
  const night = { quiet: { on: true, from: '23:00', to: '07:00', tz: 'Asia/Taipei' } }
  assert.equal(await due(night, 'message', '2027-03-20T15:30Z'), '03-20 23:00', '台北 23:30 → 隔天 07:00')
  assert.equal(await due(night, 'message', '2027-03-20T18:00Z'), '03-20 23:00', '台北 02:00 → 當天 07:00')
  assert.equal(await due(night, 'message', '2027-03-20T23:00Z'), '03-20 23:00', '台北 07:00 整，已經結束')
  assert.equal(await due(night, 'message', '2027-03-20T14:59Z'), '03-20 14:59', '還沒開始')
  assert.equal(await due({ quiet: { ...night.quiet, tz: 'America/New_York' } }, 'message', '2027-03-20T15:30Z'), '03-20 15:30', '同一個時刻，紐約是中午')
  assert.equal(await due({ quiet: { ...night.quiet, tz: 'America/New_York' } }, 'message', '2027-03-14T04:30Z'), '03-14 11:00', '換日光節約時間的那一晚，還是當地的 07:00')
  const noon = { quiet: { on: true, from: '13:00', to: '14:30', tz: 'Asia/Taipei' } }
  assert.equal(await due(noon, 'group', '2027-03-20T05:10Z'), '03-20 06:30'); assert.equal(await due(noon, 'group', '2027-03-20T06:30Z'), '03-20 06:30'); assert.equal(await due(noon, 'group', '2027-03-20T04:00Z'), '03-20 04:00')
  assert.equal(await due(night, 'special', '2027-03-20T15:30Z'), '03-20 15:30', '特別關注照樣通知'); assert.equal(await due({ quiet: { ...night.quiet, except: false } }, 'special', '2027-03-20T15:30Z'), '03-20 23:00')
  assert.equal(await due(night, 'remind', '2027-03-20T15:30Z'), '03-20 15:30', '自己設的提醒照樣響'); assert.equal(await due({ quiet: { ...night.quiet, remind: false } }, 'remind', '2027-03-20T15:30Z'), '03-20 23:00')
  for (const bad of [{ quiet: { ...night.quiet, on: false } }, { quiet: { ...night.quiet, tz: 'Mars/Base' } }, { quiet: { on: true, from: '25:99', to: 'x' } }, { quiet: { on: true, from: '08:00', to: '08:00' } }, { quiet: 7 }, {}, null, []]) assert.equal(await due(bad, 'message', '2027-03-20T15:30Z'), '03-20 15:30')
  ok('勿擾時段：跨午夜、時區、日光節約時間、特別關注和提醒例外；設定壞了照常通知')

  // ---------- 通知 ----------
  const push = await readFile(at('sql/push.sql'), 'utf8')
  for (const t of ['warmth_push_subs', 'warmth_push_queue']) await db.query(new RegExp(`create table if not exists public\\.${t} \\([\\s\\S]*?\\n\\);`).exec(push)[0])
  const sub = (p, device, ua) => db.query('insert into public.warmth_push_subs(user_id, device_id, endpoint, p256dh, auth, ua) values ($1,$2,$3,$4,$4,$5)', [p.uid, device, 'https://push.invalid/' + id(), 'k', ua])
  for (const p of [a, b, c, d]) await sub(p, 'dev-' + p.id.slice(0, 8), UA.phone)
  const who = Object.fromEntries([a, b, c, d].map((p) => [p.uid, p.nickname]))
  const queue = async () => (await all('select user_id, kind, title, body, url, tag, due_at > now() + interval \'1 minute\' late from public.warmth_push_queue where sent_at is null and cancelled_at is null order by title, body')).map((x) => ({ ...x, to: who[x.user_id], user_id: undefined }))
  const brief = async () => (await queue()).map((x) => `${x.to}：${x.title}｜${x.body}${x.late ? '（晚點）' : ''}`).sort()
  const wipe = () => db.query('delete from public.warmth_push_queue')
  const set = (p, v) => p.call('pref_set', 'notify', JSON.stringify(v))
  const now = await one(`select to_char(now() at time zone 'Asia/Taipei', 'HH24:MI') v`), hour = (h) => { const [x, y] = now.split(':').map(Number); return String((x + h + 24) % 24).padStart(2, '0') + ':' + String(y).padStart(2, '0') }
  const sleeping = { on: true, from: hour(-1), to: hour(2), tz: 'Asia/Taipei' }

  await a.call('send', ab, 'text', '今晚的電影改到八點')
  assert.deepEqual(await brief(), ['藍瀨：小安｜傳了一則訊息']); assert.equal((await queue())[0].url, '/link/room/' + ab)
  assert.ok(!JSON.stringify(await queue()).includes('電影'), '通知裡沒有訊息內容')
  await b.call('read', ab); assert.deepEqual(await brief(), [], '還沒送出就看過了，收回來'); await wipe()
  await b.call('friend_set', a.id, '{"remark":"安安"}'); await a.call('send', ab, 'text', '嗨'); assert.deepEqual(await brief(), ['藍瀨：安安｜傳了一則訊息'], '用我幫他取的備註'); await wipe()
  await b.call('friend_set', a.id, '{"remark":""}')
  await set(b, { message: false }); await a.call('send', ab, 'text', '在嗎'); assert.deepEqual(await brief(), [], '關掉訊息就不通知')
  await set(b, { quiet: sleeping }); await a.call('send', ab, 'text', '睡了嗎'); assert.deepEqual(await brief(), ['藍瀨：小安｜傳了一則訊息（晚點）'])
  const wait = await one(`select to_char(due_at at time zone 'Asia/Taipei', 'HH24:MI') v from public.warmth_push_queue`); assert.equal(wait, sleeping.to, '等到勿擾結束')
  await a.call('send', ab, 'text', '明天說'); assert.equal((await queue()).length, 1, '同一個聊天室還是只有一則')
  await b.call('friend_set', a.id, '{"special":true}'); await a.call('send', ab, 'text', '急事')
  assert.deepEqual(await brief(), ['藍瀨：小安｜傳了一則訊息'], '特別關注的人把壓著的那一則提前叫出來'); await wipe()
  await set(b, { quiet: { ...sleeping, except: false } }); await a.call('send', ab, 'text', '急事 2'); assert.deepEqual(await brief(), ['藍瀨：小安｜傳了一則訊息（晚點）']); await wipe()
  await b.call('friend_set', a.id, '{"special":false}'); await set(b, {})
  await db.query('select public.warmth_link__push($1, $2, $3, $4, $5, $6, interval \'3 hours\')', [[b.id], 'remind', '提醒', '你要自己記得的事', '/link/room/' + ab, 'remind:1'])
  assert.equal(await one('select kind v from public.warmth_push_queue'), 'reminder'); await wipe()
  ok('一對一：不帶內容、備註名、看過就收回、關掉不送、勿擾延後、特別關注提前')

  const trio = (await a.call('group_create', '週末去哪', [b.id, c.id, d.id])).id ?? (await a.call('rooms')).rooms.find((x) => x.kind === 'group').id
  await wipe(); await a.call('send', trio, 'text', '早安')
  assert.deepEqual(await brief(), ['Akira：週末去哪｜小安 傳了一則訊息', '小白：週末去哪｜小安 傳了一則訊息', '藍瀨：週末去哪｜小安 傳了一則訊息']); await wipe()
  await a.call('send', trio, 'text', '@藍瀨 你帶傘嗎'); assert.deepEqual(await brief(), ['Akira：週末去哪｜小安 傳了一則訊息', '小白：週末去哪｜小安 傳了一則訊息', '藍瀨：週末去哪｜小安 提到了你'])
  await a.call('send', trio, 'text', '算了我帶'); assert.equal((await queue()).filter((x) => x.to === '藍瀨').length, 2, '提到我的那一則不會被蓋掉')
  await b.call('read', trio); assert.equal((await queue()).filter((x) => x.to === '藍瀨').length, 0); await wipe()
  const said = await c.call('send', trio, 'text', '我可以開車'); await wipe()
  await a.call('send', trio, 'text', '太好了', JSON.stringify({ reply: said.id })); assert.ok((await brief()).includes('Akira：週末去哪｜小安 回覆了你')); await wipe()
  const marked = async (mentions) => { await db.query(`select public.warmth_link__sent(jsonb_populate_record(m, jsonb_build_object('meta', jsonb_build_object('mentions', $2::jsonb)))) from public.warmth_link_messages m where id = $1`, [said.id, JSON.stringify(mentions)]); const x = (await queue()).filter((q) => q.body.endsWith('提到了你')).map((q) => q.to).sort(); await wipe(); return x }
  assert.deepEqual(await marked([a.id]), ['小安']); assert.deepEqual(await marked([{ id: d.id }, b.id]), ['小白', '藍瀨']); assert.deepEqual(await marked(['all']), ['小安', '小白', '藍瀨']); assert.deepEqual(await marked([]), [])
  await b.call('room_update', trio, '{"muted":true}'); await a.call('send', trio, 'text', '@藍瀨 看一下'); assert.ok(!(await brief()).some((x) => x.startsWith('藍瀨')), '免打擾就是免打擾'); await wipe()
  await set(b, { loud: { mention: true } }); await a.call('send', trio, 'text', '@藍瀨 看一下'); assert.ok((await brief()).includes('藍瀨：週末去哪｜小安 提到了你'), '自己選了提到我要通知'); await wipe()
  await a.call('send', trio, 'text', '沒事了'); assert.ok(!(await brief()).some((x) => x.startsWith('藍瀨'))); await wipe()
  await set(b, { mention: false, loud: { mention: true, special: true } }); await a.call('send', trio, 'text', '@藍瀨 在嗎'); assert.ok(!(await brief()).some((x) => x.startsWith('藍瀨')), '提到我關掉了，免打擾就不破例'); await wipe()
  await b.call('friend_set', a.id, '{"special":true}'); await a.call('send', trio, 'text', '在嗎'); assert.ok((await brief()).includes('藍瀨：週末去哪｜小安 傳了一則訊息'), '特別關注的人在免打擾的群裡說話'); await wipe()
  await b.call('friend_set', a.id, '{"special":false}'); await b.call('room_update', trio, '{"muted":false}'); await set(b, { message: false }); await a.call('send', trio, 'text', '一般訊息'); await a.call('send', trio, 'text', '@藍瀨 只有這則')
  assert.deepEqual((await brief()).filter((x) => x.startsWith('藍瀨')), ['藍瀨：週末去哪｜小安 提到了你'], '只留提到我'); await wipe(); await set(b, {})
  await a.call('send', trio, 'text', '悄悄說', '{"silent":true}'); assert.deepEqual(await brief(), [], '靜音傳送不通知')
  await d.call('block', a.id); await a.call('send', trio, 'text', '聽得到嗎'); assert.ok(!(await brief()).some((x) => x.startsWith('小白')), '封鎖的人說話不通知'); await d.call('unblock', a.id); await wipe()
  ok('群組：提到我、回覆我、名單標記、免打擾和破例、只留提到我、靜音、封鎖')

  // ---------- AI 權限總表 ----------
  assert.deepEqual((await a.call('ai_mine')).rooms, [])
  await a.call('ai_scope', trio, 'digest', true); await a.call('ai_scope', trio, 'translate', true, true); await a.call('ai_scope', ab, 'memory', true); await b.call('ai_scope', trio, 'digest', true)
  let mine = (await a.call('ai_mine')).rooms; assert.deepEqual(mine.map((x) => [x.name, x.features.map((f) => f.feature).sort().join()]), [['藍瀨', 'memory'], ['週末去哪', 'digest,translate']]); assert.equal(mine[1].from, await one('select to_jsonb(joined_at) v from public.warmth_link_members where room_id = $1 and user_id = $2', trio, a.id), '畫面上那條線的開頭：我加入的時間')
  const group = mine[1]; assert.equal(group.features.find((f) => f.feature === 'translate').since, null, '包括之前的'); assert.ok(group.features.find((f) => f.feature === 'digest').since); assert.equal(group.guest, null); assert.equal(mine[0].peer, b.id)
  assert.ok(!JSON.stringify(mine).includes('people'), '不說別人同意了沒')
  const since = group.features.find((f) => f.feature === 'digest').since
  mine = (await a.call('ai_mine', JSON.stringify([{ room: trio, feature: 'digest', on: false }]))).rooms; assert.deepEqual(mine.find((x) => x.room === trio).features.map((f) => f.feature), ['translate'])
  assert.equal((await b.call('ai_mine')).rooms.length, 1, '不會動到別人的')
  mine = (await a.call('ai_mine', JSON.stringify([{ room: trio, feature: 'digest', on: true, since }]))).rooms; assert.equal(mine.find((x) => x.room === trio).features.find((f) => f.feature === 'digest').since, since, '復原接回原本的範圍')
  await a.call('ai_mine', JSON.stringify([{ room: trio, feature: 'assist', on: true, since: '2099-01-01T00:00:00Z' }])); assert.ok(await one(`select since <= now() v from public.warmth_link_ai_scopes where feature = 'assist'`), '開始時間不能在未來')
  await c.call('ai_mine', JSON.stringify([{ room: ab, feature: 'digest', on: true }])); assert.deepEqual((await c.call('ai_mine')).rooms, [], '不在裡面的聊天室不算')
  await fails(a.call('ai_mine', JSON.stringify([{ room: trio, feature: 'mind', on: true }])), 'LINK_BAD'); for (const bad of ['{}', '[]', '"x"', '7', 'null', '[7]', '[null]', '[[]]', '[{}]', '[{"room":"x","feature":"digest"}]', JSON.stringify([{ room: trio, feature: ['digest'], on: true }]), JSON.stringify([{ room: trio, feature: 'assist', on: true, since: '昨天' }]), JSON.stringify(Array(401).fill({ room: trio, feature: 'digest', on: false }))]) await fails(a.call('ai_mine', bad), 'LINK_BAD')
  await fails(a.call('ai_mine', JSON.stringify([{ room: trio, feature: 'guest', on: true }])), 'LINK_BAD')
  await a.call('guest_set', ab, '沈硯', null, 'shen'); const epoch = (await a.call('ai', ab)).epoch
  await a.call('ai', ab, true, null, false, epoch); await b.call('ai', ab, true, null, false, epoch); assert.equal((await b.call('ai', ab)).enabled, true)
  assert.deepEqual((await a.call('ai_mine')).rooms.find((x) => x.room === ab).guest.names, ['沈硯'])
  await a.call('ai_mine', JSON.stringify([{ room: ab, feature: 'guest', on: false }])); const after = await b.call('ai', ab)
  assert.equal(after.enabled, false); assert.equal(after.consent, true); assert.notEqual(after.epoch, epoch); assert.equal((await a.call('ai_mine')).rooms.find((x) => x.room === ab).guest, null)
  const pulse = await one('select rev v from public.warmth_friend_pulse where pid = $1', b.id)
  const list = (await a.call('ai_mine')).rooms.flatMap((r) => r.features.map((f) => ({ room: r.room, feature: f.feature, on: false }))); assert.deepEqual((await a.call('ai_mine', JSON.stringify(list))).rooms, [], '全部收回')
  assert.ok(BigInt(await one('select rev v from public.warmth_friend_pulse where pid = $1', b.id)) > BigInt(pulse), '同一個聊天室的人馬上知道')
  ok('AI 權限：只有自己的、一項一項收回、復原接回原本的範圍、角色的授權作廢、全部收回')

  // ---------- 登入的裝置 ----------
  const stub = await readFile(new URL('../social-test/supabase-stub.sql', import.meta.url), 'utf8')
  for (const t of ['auth.sessions', 'auth.refresh_tokens', 'auth.mfa_factors']) { const x = new RegExp(`create table if not exists ${t.replace('.', '\\.')} \\([\\s\\S]*?\\);`).exec(stub); assert.ok(x, 'supabase-stub.sql 裡要有 ' + t); await db.query(x[0]) }
  const login = async (p, ua, aal = 'aal1') => {
    const s = await one('insert into auth.sessions(user_id, user_agent, ip, aal) values ($1,$2,$3,$4) returning id v', p.uid, ua, '203.0.113.77', aal)
    const k = await connect(); const claims = (x) => k.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [p.uid, JSON.stringify({ sub: p.uid, session_id: s, aal, ...x })])
    await claims(); await k.query('set role authenticated')
    return { id: s, claims, call: async (m, ...v) => (await k.query(`select public.warmth_link_${m}(${v.map((_, i) => '$' + (i + 1)).join(',')}) v`, v)).rows[0].v }
  }
  const phone = await login(a, UA.phone), mac = await login(a, UA.mac), pad = await login(a, UA.phoneOld), other = await login(b, UA.mac)
  let seen = await phone.call('sessions'); assert.equal(seen.ok, true); assert.deepEqual(seen.sessions.map((s) => s.mine), [true, false, false]); assert.equal(seen.sessions[0].id, phone.id)
  assert.ok(!JSON.stringify(seen).includes('203.0'), '不回傳 IP'); assert.ok(!seen.sessions.some((s) => s.id === other.id), '別人的登入看不到'); assert.ok(seen.sessions.every((s) => s.agent && s.seen && s.at))
  await db.query('delete from public.warmth_push_subs where user_id = $1', [a.uid]); await sub(a, 'phone-1', UA.phone); await sub(a, 'mac-1', UA.mac); await sub(a, 'old-1', UA.phoneOld)
  await fails(phone.call('session_end', phone.id), 'LINK_BAD'); assert.equal((await phone.call('session_end', other.id, 'phone-1')).ended, 0, '登出不了別人'); assert.equal((await other.call('sessions')).sessions.length, 1)
  await db.query(`insert into auth.refresh_tokens(token, session_id, user_id) values ('r-mac', $1, $2)`, [mac.id, a.uid])
  assert.deepEqual(await phone.call('session_end', mac.id, 'phone-1'), { ended: 1, quiet: 1 }); await fails(mac.call('rooms'), 'LINK_AUTH'); await fails(mac.call('hello', '小安'), 'LINK_AUTH')
  assert.equal(await one(`select count(*)::int v from auth.refresh_tokens where token = 'r-mac'`), 0, '換不到新的登入憑證')
  assert.deepEqual([(await phone.call('push_here', 'phone-1')).on, (await phone.call('push_here', 'mac-1')).on, (await phone.call('push_here', null)).on, (await other.call('push_here', 'phone-1')).on], [true, false, false, false], '這台的訂閱還在不在，只看得到自己的')
  assert.ok((await phone.call('rooms')).rooms.length); assert.deepEqual((await all('select device_id from public.warmth_push_subs where user_id = $1 order by 1', a.uid)).map((x) => x.device_id), ['old-1', 'phone-1'])
  await login(a, UA.mac); assert.deepEqual(await phone.call('session_end', null, 'phone-1'), { ended: 2, quiet: 1 }); await fails(pad.call('rooms'), 'LINK_AUTH')
  assert.deepEqual((await phone.call('sessions')).sessions.map((s) => s.id), [phone.id]); assert.deepEqual((await all('select device_id from public.warmth_push_subs where user_id = $1', a.uid)).map((x) => x.device_id), ['phone-1'], '這台的通知留著')
  await phone.claims({ session_id: undefined }); await fails(phone.call('session_end', null), 'LINK_BAD'); await phone.claims({ session_id: 'x' }); assert.ok((await phone.call('rooms')).rooms); await phone.claims()
  ok('登入裝置：只看得到自己的、沒有 IP、登出別台馬上失效而且不再收通知、這台留著')

  // ---------- 兩步驟驗證 ----------
  const factor = await one(`insert into auth.mfa_factors(user_id, friendly_name, factor_type, status, secret) values ($1, 'iPhone', 'totp', 'unverified', 'x') returning id v`, a.uid)
  assert.ok((await phone.call('rooms')).rooms, '還沒驗證完的不算')
  await db.query(`update auth.mfa_factors set status = 'verified' where id = $1`, [factor])
  for (const [m, ...v] of [['rooms'], ['sessions'], ['send', ab, 'text', '不該送出'], ['prefs', ''], ['hello', '小安'], ['session_end', null], ['ai_mine'], ['farewell']]) await fails(phone.call(m, ...v), 'LINK_MFA')
  const full = await login(a, UA.phone, 'aal2'); assert.ok((await full.call('rooms')).rooms.length); assert.equal((await full.call('sessions')).sessions.find((s) => s.mine).two, true)
  assert.ok((await other.call('rooms')).rooms.length, '沒有開的人不受影響'); assert.ok((await b.call('rooms')).rooms.length)
  await db.query('delete from auth.mfa_factors'); assert.ok((await phone.call('rooms')).rooms.length, '關掉之後照舊')
  await db.query('drop table auth.mfa_factors; drop table auth.sessions cascade'); assert.ok((await phone.call('rooms')).rooms.length, '表不見了也不會把大家擋在外面')
  ok('兩步驟驗證：只輸入過密碼的登入什麼都拿不到，沒有開的帳號不受影響')

  // ---------- 群主離開之前 ----------
  let bye = await a.call('farewell'); assert.equal(bye.friends, 2, '封鎖過的不算好友'); assert.equal(bye.chats, 3); assert.equal(bye.groups, 1); assert.deepEqual(bye.owned.map((x) => [x.name, x.n, x.heir.id]), [['週末去哪', 4, await one('select user_id v from public.warmth_link_members where room_id = $1 and user_id <> $2 order by joined_at, user_id limit 1', trio, a.id)]])
  await fails(b.call('dissolve', trio), 'LINK_FORBIDDEN'); await fails(b.call('dissolve', ab), 'LINK_FORBIDDEN'); const out = await person('路人'); await fails(out.call('dissolve', trio), 'LINK_FORBIDDEN'); await fails(a.call('dissolve', id()), 'LINK_FORBIDDEN')
  await a.call('owner_set', trio, c.id); assert.deepEqual((await a.call('farewell')).owned, []); await fails(a.call('dissolve', trio), 'LINK_FORBIDDEN')
  assert.deepEqual(await c.call('dissolve', trio), { gone: true }); assert.ok(!(await b.call('rooms')).rooms.some((x) => x.id === trio)); await fails(b.call('messages', trio), 'LINK_FORBIDDEN')
  ok('註銷前：列出我是群主的群、轉讓、解散')
})

// ---------- 註銷：用最新的全部資料表 ----------
await withRoomDatabase(null, async ({ db, person }) => {
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  // 跟著帳號一層一層刪掉的表，有沒有哪個外鍵會喊停
  const stuck = (await db.query(`with recursive gone(t) as (select 'auth.users'::regclass::oid union select c.conrelid from pg_constraint c join gone g on c.confrelid = g.t where c.contype = 'f' and c.confdeltype = 'c')
    select c.conrelid::regclass::text || '.' || c.conname v from pg_constraint c join gone g on c.confrelid = g.t where c.contype = 'f' and c.confdeltype in ('a', 'r')`)).rows.map((x) => x.v)
  assert.deepEqual(stuck, [], '這些外鍵會擋住刪除帳號')
  const a = await person('要離開的人'), b = await person('留下的人'), c = await person('Akira'); const ab = await pal(a, b), room = (await pal(a, c), await a.call('group_create', '讀書會', [b.id, c.id])), gid = room.id ?? (await a.call('rooms')).rooms.find((x) => x.kind === 'group').id
  await a.call('send', ab, 'text', '私聊的話'); await a.call('send', gid, 'text', '群裡的話'); await b.call('send', gid, 'text', '收到')
  await a.call('pref_set', 'notify', '{}'); await a.call('ai_scope', gid, 'digest', true); await a.call('media_put', id(), 'data:image/png;base64,' + Buffer.from('x').toString('base64'), '{}')
  await b.call('friend_set', a.id, '{"remark":"老朋友"}')
  await a.call('group_create', '只有我', [b.id]); const solo = (await a.call('rooms')).rooms.find((x) => x.name === '只有我').id; await b.call('leave', solo); await a.call('send', solo, 'text', '寫給自己的')
  // ---------- 匯出之前先點數 ----------
  const size = await a.call('export_sizes'), read = async (p, room, from) => (await p.call('messages', room, from)).messages
  assert.deepEqual(Object.entries(size.n).filter(([, v]) => typeof v !== 'number').map(([k]) => k), [], '每一張表都數得到：有人改了表名或欄位，這裡要跟著改')
  assert.equal(size.n.friends, 2); assert.equal(size.media.n, 1); assert.equal(size.media.bytes, 1); assert.equal(size.mini[gid] ?? 0, 0)
  assert.deepEqual(Object.keys(size.rooms).sort(), (await a.call('rooms')).rooms.map((x) => x.id).sort(), '只有我在的聊天室')
  for (const r of [ab, gid, solo]) assert.equal((await read(a, r, size.rooms[r].after)).length, size.rooms[r].n, '照著從這一則拿，剛好拿完')
  const [first, second] = await read(a, gid, size.rooms[gid].after); await db.query(`update public.warmth_link_messages set created_at = now() - interval '2 years' where id = $1`, [first.id])
  const year = await a.call('export_sizes', new Date(Date.now() - 365 * 864e5).toISOString()); assert.equal(year.rooms[gid].n, size.rooms[gid].n - 1); assert.equal((await read(a, gid, year.rooms[gid].after))[0].id, second.id, '期間以前的不拿')
  assert.equal(size.rooms[gid].bytes, 0); await a.call('send', gid, 'image', '', JSON.stringify({ img: 'data:image/png;base64,' + randomBytes(3000).toString('base64'), w: 9, h: 9 }))
  const heavy = (await a.call('export_sizes')).rooms[gid]; assert.ok(heavy.bytes > 2500 && heavy.bytes < 6000, '照片大約多大：' + heavy.bytes)
  const old = await a.call('export_sizes', new Date(Date.now() + 864e5).toISOString()); assert.equal(old.rooms[gid].n, 0); assert.deepEqual(await read(a, gid, old.rooms[gid].after), [])
  await b.call('mini_put', gid, 'todo', 'task', id(), '{"title":"借場地"}'); assert.equal((await a.call('export_sizes')).mini[gid], 1); assert.ok(!((await c.call('export_sizes')).rooms[ab]), '別人的私聊數不到')
  await c.call('send', gid, 'text', '我也收到'); const heard = (await a.call('export_sizes')).rooms[gid].n; await a.call('block', c.id)
  assert.equal((await a.call('export_sizes')).rooms[gid].n, heard - 1, '封鎖的人說的話看不到，也不數'); assert.equal((await read(a, gid, size.rooms[gid].after)).length, heard - 1)
  for (const t of ['infinity', '-infinity', '0001-01-01T00:00:00Z', '9999-12-31T00:00:00Z']) assert.ok((await a.call('export_sizes', t)).rooms, '奇怪的時間也只是數字')
  for (const x of [null, id(), ab]) await assert.rejects(a.call('dissolve', x), /^error: LINK_/, '不是群、不存在的群'); await fails(a.call('session_end', id()), 'LINK_BAD: 現在不能單獨登出'); assert.ok(!(await a.call('push_here', 'x'.repeat(5000))).on)
  ok('匯出前的點數：每一種都有、期間、封鎖的人、別人的都不算')

  const bye = await a.call('farewell'), heir = bye.owned.find((x) => x.room === gid).heir.id; assert.equal(bye.owned.find((x) => x.room === solo).heir, null, '沒有別人可以接手')
  await a.call('send', gid, 'text', '最後一句')
  await db.query('delete from auth.users where id = $1', [a.uid])
  assert.equal(await one('select count(*)::int v from public.warmth_link_rooms where id = $1', solo), 0, '只有自己的群跟著刪掉'); assert.equal(await one(`select count(*)::int v from public.warmth_link_messages where body = '寫給自己的'`), 0)
  for (const t of ['warmth_link_profiles where id', 'warmth_link_prefs where user_id', 'warmth_link_media where owner', 'warmth_link_ai_scopes where user_id', 'warmth_link_members where user_id', 'warmth_link_friends where friend_id', 'warmth_link_messages where sender_id']) assert.equal(await one(`select count(*)::int v from public.${t} = $1`, a.id), 0, t)
  const rooms = (await b.call('rooms')).rooms; assert.ok(!rooms.some((x) => x.id === ab), '私聊兩邊一起消失'); assert.ok(!(await b.call('contacts')).friends.some((f) => f.id === a.id))
  const left = (await b.call('messages', gid)).messages; const line = left.find((m) => m.body === '群裡的話'); assert.ok(line && line.sender === null, '群裡說過的話留著，名字不見了')
  const last = rooms.find((x) => x.id === gid).last; assert.deepEqual([last.text, last.by, last.mine], ['最後一句', '已離開的朋友', false], '聊天列表也不寫他的名字'); assert.equal((await b.call('room', gid)).members.length, 2)   // 群主在有人打開群組的時候補上
  assert.equal(await one('select owner_id v from public.warmth_link_rooms where id = $1', gid), heir, '群主交給註銷頁說的那個人')
  ok('刪除帳號：沒有東西擋住，私聊和只有自己的群消失、群組訊息留下但不再有名字、群主自動交接')
})

// ---------- 全部的 migration 一起：後來加的函式和表也守同樣的規則 ----------
await withRoomDatabase(null, async ({ db, connect, person }) => {
  const stub = await readFile(new URL('../social-test/supabase-stub.sql', import.meta.url), 'utf8'), rows = async (sql, ...v) => (await db.query(sql, v)).rows
  for (const t of ['auth.sessions', 'auth.refresh_tokens', 'auth.mfa_factors']) await db.query(new RegExp(`create table if not exists ${t.replace('.', '\\.')} \\([\\s\\S]*?\\);`).exec(stub)[0])
  const a = await person('小安'), s = (await rows(`insert into auth.sessions(user_id, user_agent, aal) values ($1, 'x', 'aal1') returning id`, a.uid))[0].id, k = await connect()
  await k.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [a.uid, JSON.stringify({ sub: a.uid, session_id: s, aal: 'aal1' })]); await k.query('set role authenticated')
  const open = await rows(`select p.proname name, array(select format_type(t, null) from unnest(p.proargtypes) with ordinality u(t, i) order by i limit p.pronargs - p.pronargdefaults) need
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'warmth\\_link\\_%' and p.proname not like 'warmth\\_link\\_\\_%' and p.prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute')`)
  const input = {   // 這兩支先看參數再看是誰：給它看得過去的參數
    warmth_link_guest_review: `null::uuid, null, null::uuid, 'read'`, warmth_link_direct_pair: `null::uuid, null::uuid, 'sweep-12345', gen_random_uuid(), 'a', '在嗎', gen_random_uuid(), 'b', '在嗎'`
  }, own = 'warmth_link_my_pid → "' + a.id + '"'   // 只回自己的編號
  const every = async (code) => { const loose = []; for (const f of open) try { const v = (await k.query(`select public.${f.name}(${input[f.name] || f.need.map((t) => `null::${t}`).join(', ')}) v`)).rows[0]?.v; loose.push(f.name + ' → ' + JSON.stringify(v)?.slice(0, 80)) } catch (e) { if (!e.message.startsWith(code)) loose.push(f.name + '：' + e.message.slice(0, 80)) } return loose }
  await db.query(`insert into auth.mfa_factors(user_id, friendly_name, factor_type, status, secret) values ($1, 'iPhone', 'totp', 'verified', 'x')`, [a.uid]); assert.deepEqual(await every('LINK_MFA'), [own])
  await db.query('delete from auth.mfa_factors'); await db.query('delete from auth.sessions'); assert.deepEqual(await every('LINK_AUTH'), [own])
  ok(`${open.length} 個開放的函式：只輸入過密碼、或已經被登出的裝置，一個都叫不動`)
  const stuck = await rows(`with recursive gone(t) as (select 'auth.users'::regclass::oid union select c.conrelid from pg_constraint c join gone g on c.confrelid = g.t where c.contype = 'f' and c.confdeltype = 'c')
    select c.conrelid::regclass::text || '.' || c.conname v from pg_constraint c join gone g on c.confrelid = g.t where c.contype = 'f' and c.confdeltype in ('a', 'r')`)
  assert.deepEqual(stuck, [], '刪除帳號會被這些表擋住'); ok('刪除帳號：每一張表都不會擋住')
})

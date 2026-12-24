// 自動化、測驗、單字卡、番茄鐘的鈴（20270331）。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'
import { nexts } from '../../os/mini/flow/when.mjs'
import { amend, bells, earned, fit, length, merge, MIN, read, resume, skip, sum, week } from '../../os/mini/study/clock.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, connect, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const all = async (sql, ...v) => (await db.query(sql, v)).rows, one = async (sql, ...v) => (await all(sql, ...v))[0]?.v
  const join = async (name) => {
    const p = await person(name), s = await session(p); p.c = s.c
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !(Array.isArray(args[x]) && !/words|answers/.test(x)) ? JSON.stringify(args[x]) : args[x])))).rows[0].v }
    p.put = async (app, kind, item, opt = {}) => (await p.rpc('mini_put', { p_room: opt.room ?? group, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })).item
    p.set = async (x, item) => p.put(x.app, x.kind, item, { room: x.room, id: x.id, ver: (await p.see(x)).ver })
    p.see = async (x) => (await p.rpc('mini_get', { p_ids: [x.id] })).items[0]
    p.list = async (app, kind, room = group) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.filter((x) => !kind || x.kind === kind)
    p.mark = (x, kind, value = true) => p.rpc('mini_mark', { p_id: x.id, p_kind: kind, p_value: JSON.stringify(value) })
    p.say = (body, room = group) => p.rpc('send', { p_room: room, p_kind: 'text', p_body: body, p_client_id: id() })
    p.rule = (on, act, opt = {}) => p.put('flow', 'rule', { data: { on, do: act } }, opt)
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c); await friend(a, z)
  const group = (await a.call('group_create', '日系同好', [b.id, c.id])).room
  const push = await readFile(new URL('../../supabase/sql/push.sql', import.meta.url), 'utf8')
  for (const t of ['warmth_push_subs', 'warmth_push_queue']) await db.query(new RegExp(`create table if not exists public\\.${t} \\([\\s\\S]*?\\n\\);`).exec(push)[0])
  for (const x of [a, b, c]) await db.query('insert into public.warmth_push_subs(user_id, device_id, endpoint, p256dh, auth, ua) values ($1,$2,$3,$4,$4,$5)', [x.uid, 'phone-' + x.id.slice(0, 6), 'https://push.invalid/' + x.id, 'k'.repeat(40), 'Mozilla iPhone'])
  const nick = (u) => [a, b, c].find((x) => x.uid === u).nickname
  const rung = async () => { const r = (await all('select user_id, title, body, url, kind, due_at from public.warmth_push_queue where cancelled_at is null order by due_at, title, body')).map((x) => ({ ...x, who: nick(x.user_id) })); await db.query('delete from public.warmth_push_queue'); return r }
  const tick = () => one('select public.warmth_link__flow_tick() v')
  // 把時鐘撥過去：到點的規則不用真的等。同一分鐘只會做一次，所以每撥一次就換一分鐘
  let turn = 0
  const early = (x, how = ++turn % 9 * 61 + 1 + ' seconds') => db.query(`update public.warmth_mini_items set vault = '"flow"', due = now() - $2::interval where id = $1`, [x.id, how])
  const last = async (room = group) => (await all('select kind, sender_id, body, meta from public.warmth_link_messages where room_id = $1 order by id desc limit 1', room))[0]
  const said = async (room = group) => (await all("select body from public.warmth_link_messages where room_id = $1 and meta ? 'bot' order by id", room)).map((x) => x.body)
  const runs = async (x) => (await all("select state, title, slot, data from public.warmth_mini_items where parent = $1 and kind = 'run' order by made", x.id))
  const TZ = 'Asia/Taipei', daily = { t: 'time', every: 'day', at: '21:00', tz: TZ }, say = (text, more) => ({ t: 'say', text, ...more })
  const wipe = async () => { for (const x of await a.list('flow', 'rule')) await a.rpc('mini_drop', { p_id: x.id }) }

  // ---------- 規則寫得對不對、誰能寫 ----------
  await fails(b.rule(daily, say('晚安')), 'LINK_FORBIDDEN')
  await fails(z.rule(daily, say('晚安')), 'LINK_FORBIDDEN')
  const bad = [[{}, say('x')], [{ t: 'time', every: 'day' }, say('x')], [{ ...daily, at: '25:00' }, say('x')], [{ ...daily, every: 'week', days: [] }, say('x')], [{ ...daily, every: 'week', days: [7] }, say('x')], [{ ...daily, every: 'month', day: 32 }, say('x')],
    [{ t: 'date', day: '2027-02-30', at: '09:00', before: 0 }, say('x')], [{ t: 'date', day: '2027-02-03', at: '09:00', before: 61 }, say('x')], [{ t: 'word', words: [] }, say('x')], [{ t: 'word', words: ['x'.repeat(21)] }, say('x')], [{ t: 'late', after: 999 }, say('x')],
    [daily, say(' ')], [daily, { t: 'remind', text: 'x', who: 'them' }], [daily, { t: 'remind', text: 'x', who: [] }], [daily, { t: 'poll', text: 'x', options: ['一'], hours: 24 }], [daily, { t: 'poll', text: 'x', options: ['一', '一'], hours: 24 }],
    [daily, { t: 'poll', text: 'x', options: ['一', '二'] }], [daily, { t: 'event', text: 'x' }], [daily, { t: 'note', text: 'x', page: 'x' }], [daily, { t: 'hack', text: 'x' }], [daily, 'x']]
  for (const [on, act] of bad) await fails(a.rule(on, act), 'LINK_BAD')
  await fails(a.rule(daily, say('x'.repeat(501))), 'LINK_TOO_BIG')
  await fails(a.rule({ t: 'date', item: id(), before: 0, at: '09:00' }, say('x')), 'LINK_GONE')
  await fails(a.rule(daily, { t: 'note', text: 'x', page: id() }), 'LINK_GONE')
  await fails(a.rule({ t: 'date', day: '2020-01-01', at: '09:00', before: 0 }, say('x')), 'LINK_BAD')
  await fails(a.rule({ t: 'join' }, say('x'), { room: ab }), 'LINK_BAD')
  let r = await a.rule(daily, say('晚安，{日期}{星期}'))
  assert.equal(Date.parse(r.due), nexts(daily, Date.now(), { n: 1 })[0]); assert.ok(r.opens)
  await fails(b.rpc('mini_drop', { p_id: r.id }), 'LINK_FORBIDDEN')
  await fails(a.put('flow', 'run', { title: '假的紀錄', parent: r.id }), 'LINK_FORBIDDEN')
  const twenty = []; for (let i = 0; i < 29; i++) twenty.push(await a.rule(daily, say('第 ' + i)))
  await fails(a.rule(daily, say('第三十一條')), 'LINK_LIMIT')
  for (const x of twenty) await a.rpc('mini_drop', { p_id: x.id })
  ok(`規則：${bad.length + 6} 種寫錯都擋下來並說明；一般成員和路人不能寫；做過的紀錄不能假造；最多 30 條`)

  // ---------- 下一次：資料庫跟畫面算的一樣 ----------
  const rnd = (() => { let n = 20270331; return (k) => { n = (n * 1103515245 + 12345) & 0x7fffffff; return n % k } })(), two = (n) => String(n).padStart(2, '0')
  let same = 0
  for (let i = 0; i < 500; i++) {
    const tz = ['Asia/Taipei', 'America/New_York', 'Europe/London', 'Asia/Kolkata'][rnd(4)], at = two(i % 5 ? rnd(24) : 1 + rnd(2)) + ':' + two(rnd(60)), day = `${2024 + rnd(5)}-${two(1 + rnd(12))}-${two(1 + rnd(28))}`
    const on = [{ t: 'time', every: 'day' }, { t: 'time', every: 'week', days: [rnd(7), rnd(7)] }, { t: 'time', every: 'month', day: 1 + rnd(31) }, { t: 'date', day: i % 9 ? day : '2024-02-29', before: rnd(20), yearly: rnd(3) > 0 }][rnd(4)]
    Object.assign(on, { tz, at }); let after = Date.UTC(2026, rnd(24), 1 + rnd(28), rnd(24), rnd(60))
    if (i % 5 === 0) after = [Date.UTC(2027, 2, 13, 20), Date.UTC(2027, 10, 6, 20), Date.UTC(2027, 2, 27, 20), Date.UTC(2027, 9, 30, 20)][rnd(4)] + rnd(600) * 6e4   // 日光節約時間換的那幾天
    const v = await one('select public.warmth_link__flow_next($1, $2, $3) v', group, JSON.stringify({ on, do: { t: 'say' } }), new Date(after))
    assert.equal(v?.getTime() ?? null, nexts(on, after, { n: 1 })[0] ?? null, JSON.stringify({ on, after: new Date(after) })); same++
  }
  ok(`下一次的時間：${same} 條隨機的規則，資料庫和畫面算出來一樣（含日光節約時間、31 日、2 月 29 日）`)

  // ---------- 到時間了 ----------
  assert.equal(await tick(), 0, '還沒到'); const n0 = (await said()).length
  await early(r); const c2 = await connect()
  const both = await Promise.all([tick(), c2.query('select public.warmth_link__flow_tick() v').then((x) => x.rows[0].v)])
  assert.equal(both[0] + both[1], 1, '兩個排程同時跑也只做一次')
  let m = await last(); const today = new Date(Date.now() + 8 * 36e5)
  assert.equal(m.kind, 'system'); assert.equal(m.sender_id, null); assert.equal(m.body, `自動化：晚安，${today.getUTCMonth() + 1} 月 ${today.getUTCDate()} 日星期${'日一二三四五六'[today.getUTCDay()]}`); assert.equal(m.meta.flow, r.id)
  assert.equal((await said()).length, n0 + 1)
  let see = await b.see(r); assert.ok(Date.parse(see.due) > Date.now()); assert.deepEqual((await runs(r)).map((x) => x.state), ['ok'])
  assert.ok((await b.list('flow', 'run'))[0].title.startsWith('說了：晚安'))
  assert.equal(await tick(), 0, '同一次不會再做')
  const slot = (await runs(r))[0].slot; await db.query(`update public.warmth_mini_items set vault = '"flow"', due = to_timestamp($2, 'YYYYMMDDHH24MI')::timestamp at time zone 'UTC' where id = $1`, [r.id, slot]); assert.equal(await tick(), 0, '時間被撥回去也認得做過了')
  assert.equal((await b.call('rooms')).rooms.find((x) => x.id === group).unread > 0, true, '自動化說的話算沒讀')
  assert.equal((await rung()).length, 0, '沒有選「通知大家」就不推播')
  r = await a.set(r, { data: { do: say('晚安', { ring: true }) } }); await early(r); await tick()
  assert.deepEqual((await rung()).map((x) => [x.who, x.body]).sort(), [a, b, c].map((x) => [x.nickname, '自動化說了一句話']).sort())
  ok('到時間：說一句話，標明是自動化；兩個排程同時跑、時間撥回去都只做一次；選了才推播')

  // ---------- 暫停、錯過 ----------
  await a.set(r, { state: 'off' }); assert.equal((await a.see(r)).due, undefined); await a.set(r, { state: '' }); assert.ok((await a.see(r)).due)
  await early(r, '5 days'); const day5 = await one(`select public.warmth_link__flow_next($1, $2, now() - interval '12 hours') v`, group, JSON.stringify({ on: daily, do: say('x') }))
  const did = await tick(); assert.equal(did, day5 <= new Date() ? 1 : 0, '半天內的那一次補做，更早的不補')
  if (!did) assert.equal((await runs(r)).at(-1).state, 'skip')
  await a.rpc('mini_apps', { p_room: group, p_action: 'config', p_app: 'flow', p_data: { off: true } }); const n1 = (await said()).length; await early(r); await tick(); assert.equal((await said()).length, n1, '全部暫停')
  assert.ok(Date.parse((await a.see(r)).due) > Date.now()); await a.rpc('mini_apps', { p_room: group, p_action: 'config', p_app: 'flow', p_data: { off: null } })
  ok('暫停、全部暫停；隔很久才有人打開只補半天內的那一次')

  // ---------- 沒有排程：打開 App 的人順手補上 ----------
  await early(r, '30 seconds'); let n = (await said()).length; await b.call('rooms'); assert.equal((await said()).length, n, '才遲一下：排程可能正要跑，不搶')
  await early(r, '21 minutes'); await b.call('rooms'); assert.equal((await said()).length, n + 1, '遲了一分半以上，打開 App 的人補上')
  await early(await a.rule(daily, say('早點睡')), '10 seconds'); await fails(z.rpc('flow_due', { p_room: group }), 'LINK_FORBIDDEN'); assert.equal((await b.rpc('flow_due', { p_room: group })).n, 1)
  await wipe()
  ok('沒有排程也會動：有人打開 App 或打開自動化那一頁就補上')

  // ---------- 有人加入 ----------
  r = await a.rule({ t: 'join' }, say('歡迎 {名字}，先看公告'))
  await a.rpc('invite', { p_room: group, p_ids: [z.id] }); const inn = await one('select count(*)::int v from public.warmth_link_members where room_id = $1 and user_id = $2', group, z.id)
  if (!inn) await db.query('insert into public.warmth_link_members(room_id, user_id) values ($1, $2)', [group, z.id])
  n = (await said()).length; assert.equal(await one('select count(*)::int v from public.warmth_link_flow_queue'), 1, '進群的當下只記下來'); await tick()
  assert.equal((await last()).body, '自動化：歡迎 路人，先看公告'); assert.equal(await tick(), 0)
  await z.call('leave', group); await tick(); await wipe()
  ok('有人加入：進來的當下只記下來，下一次才說歡迎；用的是暱稱，不是誰的備註')

  // ---------- 有人說到 ----------
  r = await a.rule({ t: 'word', words: ['記得買', 'ＴＩＣＫＥＴ'] }, { t: 'todo', text: '{後面的話}', duty: 'them', days: 1, at: '20:00' })
  const talk = await a.rule({ t: 'word', words: ['記得'] }, say('{名字} 說了記得'))
  await b.say('對了 記得買：衛生紙'); assert.equal((await a.list('todo', 'task')).length, 0, '說話的當下不做事'); await tick()
  let [t] = await a.list('todo', 'task'); assert.equal(t.title, '衛生紙'); assert.equal(t.duty, b.id); assert.equal(t.author, a.id); assert.equal(t.data.auto, r.id)
  assert.equal(new Date(t.due).toISOString().slice(11, 16), '12:00'); assert.equal((await last()).body, '自動化：阿落 說了記得')
  await c.say('ticket 兩張'); await tick(); assert.equal((await a.list('todo', 'task')).length, 2, '全形半形、大小寫都認得')
  await c.say('記得記得記得'); await tick(); assert.equal((await said()).filter((x) => x.includes('說了記得')).length, 1, '五分鐘內不重複說'); assert.equal((await runs(talk)).length, 1)
  await b.say('你好'); assert.equal(await one('select count(*)::int v from public.warmth_link_flow_queue'), 0)
  await db.query(`select public.warmth_link__post($1, null, 'system', '自動化：記得買東西', '{"bot":"timer"}', null, '')`, [group]); assert.equal(await one('select count(*)::int v from public.warmth_link_flow_queue'), 0, '自動化說的話不會觸發自動化')
  const hid = id(), pub = id(); await a.rpc('channel_save', { p_room: group, p_id: hid, p_data: { name: '管理員', open: false } }); await a.rpc('channel_save', { p_room: group, p_id: pub, p_data: { name: '閒聊' } })
  await a.say('記得買祕密', hid); assert.equal(await one('select count(*)::int v from public.warmth_link_flow_queue'), 0, '不公開的頻道不聽')
  await db.query(`update public.warmth_mini_items set made = made - interval '10 minutes' where parent = $1`, [talk.id]); await b.say('記得帶傘', pub); await tick(); assert.equal((await last(pub)).body, '自動化：阿落 說了記得', '在哪個頻道說的就回在那裡')
  const news = await a.rule(daily, say('公告', { at: pub })); await early(news); await tick(); assert.equal((await last(pub)).body, '自動化：公告'); await fails(a.rule(daily, say('x', { at: id() })), 'LINK_GONE')
  await wipe()
  ok('有人說到關鍵字：先記下來再做、認得全形和大小寫、五分鐘內不重複說、不聽自動化自己和不公開的頻道、回在原本的頻道')

  // ---------- 待辦過期 ----------
  r = await a.rule({ t: 'late', after: 0 }, { t: 'remind', text: '{待辦} 過期了', who: 'them' })
  const old = await a.put('todo', 'task', { title: '早就過期的', due: new Date(Date.now() - 864e5).toISOString(), duty: c.id })
  const t1 = await a.put('todo', 'task', { title: '訂位', due: new Date(Date.now() + 400).toISOString(), duty: b.id }), t2 = await a.put('todo', 'task', { title: '買票', due: new Date(Date.now() + 500).toISOString(), duty: c.id }), t3 = await a.put('todo', 'task', { title: '做完的', due: new Date(Date.now() + 300).toISOString(), state: 'done' })
  await new Promise((f) => setTimeout(f, 700)); await rung(); await early(r); await tick()
  assert.match((await last()).body, /^自動化提醒(阿落、Haru|Haru、阿落)：訂位、買票 過期了$/); assert.deepEqual((await rung()).map((x) => [x.who, x.kind, x.body]).sort(), [['Haru', 'reminder', '訂位、買票 過期了'], ['阿落', 'reminder', '訂位、買票 過期了']])
  await early(r); assert.equal(await tick(), 0, '同一件只說一次'); assert.ok(old && t1 && t2 && t3)
  see = await one('select due v from public.warmth_mini_items where id = $1', r.id); assert.ok(see > new Date() && see <= new Date(Date.now() + 16 * 6e4)); await wipe()
  ok('待辦過期：一起過期的寫成一句、只提醒負責的人、只說一次；設規則之前就過期的不翻舊帳')

  // ---------- 投票截止 ----------
  r = await a.rule({ t: 'poll', before: 0 }, say('{投票}：{結果}')); const urge = await a.rule({ t: 'poll', before: 1 }, { t: 'remind', text: '{投票} 快截止了', who: 'them' }), loop = await a.rule({ t: 'poll', before: 0 }, { t: 'poll', text: '再投一次', options: ['一', '二'], hours: 1 })
  const poll = await b.put('poll', 'poll', { title: '週末去哪', data: { options: ['看展', '唱歌'], until: new Date(Date.now() + 1500).toISOString() } }); await a.mark(poll, 'vote', { o: [0] }); await b.mark(poll, 'vote', { o: [0] })
  await early(urge); await tick(); assert.equal((await last()).body, '自動化提醒Haru：週末去哪 快截止了', '只催還沒投的人')
  await new Promise((f) => setTimeout(f, 1700)); await early(r); await early(urge); await tick(); assert.equal((await last()).body, '自動化：週末去哪：最多人選看展（2 票）')
  await early(loop); await tick(); const made = (await a.list('poll', 'poll')).find((x) => x.data.auto); assert.equal(made.title, '再投一次'); assert.deepEqual(made.data.options, ['一', '二']); m = await last(); assert.equal(m.kind, 'activity'); assert.equal(m.meta.item, made.id)
  await a.set(made, { state: 'done' }); await early(loop); await early(r); await tick(); assert.equal((await a.list('poll', 'poll')).filter((x) => x.data.auto).length, 1, '自動化開的投票截止，不會再開一個新的'); assert.equal((await last()).body, '自動化：再投一次：沒有人投票', '但是會說結果')
  const anon = await b.put('poll', 'poll', { title: '誰遲到', data: { options: ['甲', '乙'], secret: true, until: new Date(Date.now() + 6e5).toISOString() } }); await a.mark(anon, 'vote', { o: [1] }); await early(urge); await tick(); assert.equal((await last()).body, '自動化提醒還沒投的人：誰遲到 快截止了', '匿名投票不說誰沒投'); await wipe()
  ok('投票截止：公布結果、只催還沒投的人、匿名的不露名字、自動化開的投票不會連鎖')

  // ---------- 日子到了 ----------
  const ev = await b.put('calendar', 'event', { title: '看展', due: new Date(Date.now() + 5 * 864e5).toISOString(), data: { tz: TZ, start: new Date(Date.now() + 5 * 864e5).toISOString() } })
  r = await a.rule({ t: 'date', item: ev.id, name: '看展', before: 2, at: '09:00', tz: TZ }, say('還有 {天數} 天就是{日子}')); const due1 = r.due
  await b.set(ev, { title: '看畢業展', due: new Date(Date.now() + 9 * 864e5).toISOString(), data: { start: new Date(Date.now() + 9 * 864e5).toISOString() } })
  see = await a.see(r); assert.equal((Date.parse(see.due) - Date.parse(due1)) / 864e5, 4, '活動改期，規則跟著改'); assert.equal(see.data.on.name, '看畢業展')
  await early(r); await tick(); assert.equal((await last()).body, '自動化：還有 2 天就是看畢業展')
  await b.rpc('mini_drop', { p_id: ev.id }); see = await a.see(r); assert.equal(see.state, 'off'); assert.equal(see.data.why, '那個日程刪掉了')
  r = await a.rule({ t: 'date', day: '2024-03-07', name: '在一起', yearly: true, before: 0, at: '09:00', tz: TZ }, say('{日子}第 {幾年} 年')); assert.equal(r.due.slice(0, 13), nextYear('03-07')); await early(r); await tick()
  const once = await a.rule({ t: 'date', day: nextDay(3), name: '開幕', before: 0, at: '09:00', tz: TZ }, say('今天{日子}')); await db.query(`update public.warmth_mini_items set vault = '"flow"', due = now() - interval '1 hour', data = jsonb_set(data, '{on,day}', to_jsonb($2::text)) where id = $1`, [once.id, nextDay(-1)]); await tick(); assert.equal((await last()).body, '自動化：今天開幕'); assert.equal((await a.see(once)).due, undefined, '只有一次的做完就停'); assert.equal((await a.see(once)).state, undefined); await wipe()
  function nextYear(md) { const t = new Date(Date.now() + 8 * 36e5), y = t.getUTCFullYear(), d = Date.parse(y + '-' + md + 'T09:00:00+08:00'); return new Date(d > Date.now() ? d : Date.parse(y + 1 + '-' + md + 'T09:00:00+08:00')).toISOString().slice(0, 13) }
  function nextDay(k) { return new Date(Date.now() + 8 * 36e5 + k * 864e5).toISOString().slice(0, 10) }
  ok('日子到了：提前幾天、每年一次、只有一次；日程改期或改名規則跟著改，刪掉就停下來並說原因')

  // ---------- 其他動作 ----------
  const page = await b.put('notes', 'page', { title: '讀書會', body: '第一行\n' })
  const note = await a.rule(daily, { t: 'note', text: '{日期} 記一筆', page: page.id }), evr = await a.rule(daily, { t: 'event', text: '讀書會', days: 3 }), evt = await a.rule(daily, { t: 'event', text: '聚餐', days: 0, at: '23:30' }), rem = await a.rule(daily, { t: 'remind', text: '倒垃圾', who: [b.id] })
  await rung(); for (const x of [note, evr, evt, rem]) await early(x); assert.equal(await tick(), 4)
  see = await b.see(page); assert.match(see.body, /^第一行\n\d+ 月 \d+ 日 記一筆$/); assert.equal(see.ver, 2); assert.equal((await b.rpc('mini_past', { p_id: page.id })).past[0].body, '第一行\n', '舊的留在版本紀錄')
  const evs = await b.list('calendar', 'event'), whole = evs.find((x) => x.title === '讀書會'), short = evs.find((x) => x.title === '聚餐'); assert.equal(whole.data.start, nextDay(3)); assert.equal(whole.data.allDay, true); assert.equal(Date.parse(whole.due), Date.parse(nextDay(3) + 'T00:00:00+08:00')); assert.equal(Date.parse(short.data.start), Date.parse(nextDay(0) + 'T23:30:00+08:00')); assert.equal(Date.parse(short.data.end) - Date.parse(short.data.start), 36e5)
  assert.deepEqual((await rung()).filter((x) => x.kind === 'reminder').map((x) => [x.who, x.title, x.body]), [['阿落', '自動化提醒', '倒垃圾']])
  await b.rpc('mini_drop', { p_id: page.id }); await early(note); await tick(); see = await a.see(note); assert.equal(see.state, 'off'); assert.match(see.data.why, /筆記已經不在/); assert.equal((await runs(note)).at(-1).state, 'fail'); await wipe()
  ok('提醒某人、排日程（整天和有時間）、寫進筆記（舊的留在版本紀錄）；要寫的那一頁刪掉了就停下來')

  // ---------- 設定的人還能不能 ----------
  r = await a.rule(daily, say('晚安')); await db.query(`update public.warmth_mini_items set editor = $2, vault = '"flow"' where id = $1`, [r.id, b.id]); await early(r); n = (await said()).length; await tick()
  see = await a.see(r); assert.equal(see.state, 'off'); assert.equal(see.data.why, '設定的人已經不是管理者了'); assert.equal((await said()).length, n); assert.equal((await runs(r)).at(-1).state, 'stop')
  await a.set(r, { state: '' }); see = await a.see(r); assert.equal(see.data.why, undefined, '別的管理者打開就由他負責'); await early(r); assert.equal(await tick(), 1)
  const duo = await b.rule(daily, say('晚安'), { room: ab }); await early(duo); await tick(); assert.equal((await last(ab)).body, '自動化：晚安')
  await a.call('remove_friend', b.id).catch(() => a.call('unfriend', b.id)); await early(duo); await tick(); assert.equal(await one('select data ->> $2 v from public.warmth_mini_items where id = $1', duo.id, 'why'), '你們現在不是好友'); await wipe()
  ok('每次做之前重看一次：不是管理者、離開了、不是好友，就停下來並寫明原因')

  // ---------- 試跑 ----------
  await fails(b.rpc('flow_try', { p_room: group, p_rule: { on: daily, do: say('x') } }), 'LINK_FORBIDDEN'); await fails(a.rpc('flow_try', { p_room: group, p_rule: { on: daily, do: say('') } }), 'LINK_BAD')
  n = (await said()).length; let tr = await a.rpc('flow_try', { p_room: group, p_rule: { on: { t: 'word', words: ['記得'] }, do: { t: 'remind', text: '{後面的話}', who: 'them' } } }); assert.deepEqual([tr.will.text, tr.will.who, tr.next.length], ['帶雨傘', '藍瀨', 0]); assert.equal((await said()).length, n, '只是看看')
  tr = await a.rpc('flow_try', { p_room: group, p_rule: { on: { ...daily, every: 'week', days: [5] }, do: say('週末去哪') } }); assert.equal(tr.next.length, 3); assert.equal(Date.parse(tr.next[1]) - Date.parse(tr.next[0]), 7 * 864e5)
  tr = await a.rpc('flow_try', { p_room: group, p_rule: { on: daily, do: say('試試看', { ring: true }) }, p_go: true }); assert.equal(tr.ran.state, 'try'); assert.equal((await last()).body, '自動化試跑：試試看'); assert.equal((await rung()).length, 0, '試跑不吵醒大家')
  ok('試跑：先看會說什麼、接下來三次；真的試一次會標明是試跑，也不推播')

  // ---------- 出題、交卷 ----------
  const quiz = id(), qs = [{ t: 'one', q: '「木漏れ日」是', o: ['樹葉間的陽光', '夕陽'], a: 0, why: '從葉子之間漏下來的光' }, { t: 'tf', q: '京都在關東', a: false }, { t: 'say', q: '食べる 的意思', a: ['吃', 'eat'] }]
  const make = (who, p_quiz, p_ver = null, p_id = quiz) => who.rpc('study_quiz', { p_room: group, p_id, p_quiz, p_ver })
  for (const x of [{ ...qs[0], o: ['一'] }, { ...qs[0], o: ['一', '一'] }, { ...qs[0], a: 2 }, { ...qs[0], a: null }, { ...qs[1], a: 'no' }, { ...qs[2], a: ['、'] }, { ...qs[2], q: ' ' }, { t: 'x', q: 'x' }]) await fails(make(b, { title: '日文', qs: [x] }), 'LINK_BAD')
  await fails(make(z, { title: '日文', qs }), 'LINK_FORBIDDEN'); let q = (await make(b, { title: '日文小考', about: '第三課', qs })).item
  assert.deepEqual(q.data.qs, [{ t: 'one', q: '「木漏れ日」是', o: ['樹葉間的陽光', '夕陽'] }, { t: 'tf', q: '京都在關東' }, { t: 'say', q: '食べる 的意思' }])
  assert.equal((await make(b, { title: '重送', qs })).again, true)
  for (const who of [a, c]) assert.ok(!/漏下來的光|eat/.test(JSON.stringify(await who.list('study'))), '答案沒有出現在題目裡')
  await fails(a.put('study', 'sheet', { parent: quiz, data: { n: 3, of: 3, ok: [true, true, true], a: [0, false, '吃'] } }), 'LINK_FORBIDDEN'); await fails(b.set({ id: quiz, app: 'study', kind: 'quiz' }, { data: { qs: [] } }), 'LINK_BAD'); await fails(b.rpc('study_hand', { p_id: quiz, p_sheet: id(), p_answers: [0, false, '吃'] }), 'LINK_FORBIDDEN')
  q = (await make(b, { title: '日文小考', qs: [...qs.slice(0, 2), { ...qs[2], q: '食べる 是什麼' }] }, 1)).item; assert.equal(q.data.qs[2].q, '食べる 是什麼'); await fails(a.rpc('study_hand', { p_id: quiz, p_sheet: id(), p_answers: [0] }), 'LINK_BAD')
  const mine = id(), hand = () => a.rpc('study_hand', { p_id: quiz, p_sheet: mine, p_answers: [0, true, ' Ｅａｔ。'] }); assert.deepEqual(await hand(), { n: 2, of: 3 }); assert.equal((await hand()).again, true)
  let sheets = await a.list('study', 'sheet'); assert.equal(sheets.length, 2); assert.equal(sheets.find((x) => x.author === b.id).data.key[0].why, '從葉子之間漏下來的光', '交了就看得到答案'); assert.ok(!JSON.stringify(await c.list('study')).includes('漏下來的光'), '還沒交的人還是看不到')
  assert.equal((await b.list('study', 'sheet')).find((x) => x.author === a.id).data.n, 2, '出題的人看得到每個人的')
  await fails(a.set({ id: mine, app: 'study', kind: 'sheet' }, { data: { n: 3 } }), 'LINK_FORBIDDEN'); await fails(make(b, { title: '改題目', qs }, 2), 'LINK_TOO_LATE')
  await a.rpc('mini_drop', { p_id: mine }); await fails(a.rpc('study_hand', { p_id: quiz, p_sheet: id(), p_answers: [0, false, '吃'] }), 'LINK_ALREADY'); await a.rpc('mini_drop', { p_id: mine, p_back: true })
  await fails(a.rpc('study_judge', { p_sheet: mine, p_n: 1, p_ok: true }), 'LINK_FORBIDDEN'); await fails(b.rpc('study_judge', { p_sheet: mine, p_n: 9, p_ok: true }), 'LINK_BAD'); await b.rpc('study_judge', { p_sheet: mine, p_n: 1, p_ok: true }); assert.deepEqual((await a.see({ id: mine })).data.n, 3)
  await b.rpc('study_judge', { p_sheet: mine }); assert.ok(!JSON.stringify(await a.list('study')).includes('漏下來的光'), '退回之後又蓋起來'); assert.deepEqual(await a.rpc('study_hand', { p_id: quiz, p_sheet: id(), p_answers: [0, false, null] }), { n: 2, of: 3 })
  await b.set({ id: quiz, app: 'study', kind: 'quiz' }, { state: 'done' }); assert.ok(JSON.stringify(await c.list('study')).includes('漏下來的光'), '公布之後大家都看得到'); await fails(c.rpc('study_hand', { p_id: quiz, p_sheet: id(), p_answers: [0, false, '吃'] }), 'LINK_TOO_LATE')
  ok('測驗：交卷之前拿不到答案、分數由伺服器算、不能假造也不能刪掉重考；出題的人可以改判、退回、公布')

  // ---------- 單字卡 ----------
  const deck = await b.put('study', 'deck', { title: 'N3 動詞' }), words = Array.from({ length: 300 }, (_, i) => ({ id: id(), t: '單字 ' + i, b: '意思 ' + i, ex: i % 2 ? '例句' : '' }))
  assert.equal((await a.rpc('study_words', { p_deck: deck.id, p_words: words })).n, 300); assert.equal((await a.rpc('study_words', { p_deck: deck.id, p_words: words })).n, 0, '重送不會變兩份')
  await fails(a.rpc('study_words', { p_deck: deck.id, p_words: [...words, words[0]] }), 'LINK_BAD'); await fails(z.rpc('study_words', { p_deck: deck.id, p_words: words.slice(0, 1) }), 'LINK_FORBIDDEN'); await fails(a.rpc('study_words', { p_deck: deck.id, p_words: [{ id: 'x', t: 'x' }] }), 'LINK_BAD')
  let cards = (await one("select jsonb_agg(jsonb_build_object('t', title, 'b', body, 'ex', data ->> 'ex') order by pos) v from public.warmth_mini_items where parent = $1 and not gone", deck.id)); assert.deepEqual([cards.length, cards[1].t, cards[299].b, cards[1].ex, cards[0].ex], [300, '單字 1', '意思 299', '例句', null])
  await b.rpc('mini_drop', { p_id: deck.id }); assert.equal(await one('select count(*)::int v from public.warmth_mini_items where parent = $1 and not gone', deck.id), 0); await b.rpc('mini_drop', { p_id: deck.id, p_back: true }); assert.equal(await one('select count(*)::int v from public.warmth_mini_items where parent = $1 and not gone', deck.id), 300, '整疊刪掉再復原，一張都不少')
  ok('單字卡：一次放 300 張、重送不重複、順序照貼上的；整疊復原一張不少')

  // ---------- 番茄鐘 ----------
  for (const d of [{ f: 25, r: 5, l: 15, n: 4 }, { f: 50, r: 10, l: 20, n: 3 }, { f: 1, r: 1, l: 2, n: 8 }, { f: 25, r: 5, l: 15, n: 1 }, { f: 25, r: 5, l: 15, n: 4, p: new Date().toISOString() }]) { const x = { s: 'x', t0: '2026-12-23T03:04:05.000Z', ...d }, v = await all('select * from public.warmth_link__study_bells($1)', JSON.stringify(x)); assert.deepEqual(v.map((o) => ({ k: o.k, at: o.ring.getTime(), what: o.what, round: o.round_, mins: o.mins })), bells(x)) }
  await rung(); const d0 = { s: 'one', t0: new Date().toISOString(), f: 25, r: 5, l: 15, n: 2 }; let desk = await a.put('study', 'room', { title: '自習室', data: d0 }); assert.equal((await rung()).length, 0, '沒有人坐著就不響')
  await a.mark(desk, 'here', { s: 'one', o: 0, g: '第三章' }); await b.mark(desk, 'here', { s: 'one', o: 0 }); await c.mark(desk, 'here', { s: 'one', o: 0, q: 1 }); await z.mark(desk, 'here', { s: 'one' }).catch(() => {})
  let ring = await rung(); assert.deepEqual([...new Set(ring.map((x) => x.who))].sort(), ['藍瀨', '阿落'].sort(), '自己關掉提醒的不吵'); assert.deepEqual(ring.filter((x) => x.who === '阿落').map((x) => [x.title, x.body, Math.round((x.due_at - Date.parse(d0.t0)) / MIN)]), [['第 1 輪讀完了', '休息 5 分鐘，起來動一動', 25], ['第 2 輪開始', '一起讀 25 分鐘', 30], ['這幾輪都讀完了', '分鐘數記在自習室裡', 55]])
  await a.mark(desk, 'here', { s: 'one', o: 0, g: '換一個目標' }); assert.equal((await rung()).length, 0, '改目標不用重排')
  await a.mark(desk, 'here', { s: 'one', o: 0, q: 1 }); await a.mark(desk, 'here', { s: 'one', o: 0 }); desk = await b.set(desk, { data: { p: new Date().toISOString() } }); assert.equal((await rung()).length, 0, '暫停就全部取消')
  await b.set(desk, { data: { p: null } }); await b.mark(desk, 'here', null); assert.deepEqual([...new Set((await rung()).map((x) => x.who))], ['藍瀨'], '離開座位的人不再響')
  ok('番茄鐘：資料庫和畫面的鈴一樣；坐著的人才會響，暫停、離開、關掉提醒都會取消')
  // ---------- 讀了多久：同一場在哪台裝置算都一樣，重開 App 再算一次也不會變多 ----------
  { const d = { s: 'x', t0: '2026-12-23T01:00:00.000Z', f: 25, r: 5, l: 15, n: 4 }, T = Date.parse(d.t0), at = (m) => T + m * MIN, len = (...v) => earned(...v).map((x) => x.len)
    assert.deepEqual([len(d, { o: 0 }, at(24)), len(d, { o: 0 }, at(25)), len(d, { o: 0 }, at(56)), len(d, { o: 0 }, at(40), true), len(d, { o: 10 * MIN }, at(60)), len(d, { o: 0 }, at(500))], [[], [25], [25, 25], [25, 10], [15, 25], [25, 25, 25, 25]], '讀完一輪才算；中途走的算到那時候；晚到的從坐下開始')
    const p = { ...d, p: new Date(at(12)).toISOString() }; assert.equal(read(p, at(90)).left, 13 * MIN, '暫停就停在那一刻'); assert.equal(read({ ...d, ...resume(p, at(30)) }, at(31)).left, 12 * MIN); assert.equal(read({ ...d, ...skip(d, at(27)) }, at(27)).round, 2, '跳過休息就是下一輪'); assert.equal(read(d, T + length(d)), null)
    const one1 = earned(d, { o: 0 }, at(56)).map((x) => [x.at, x.len]), day1 = merge([], one1); assert.equal(sum(day1), 50); assert.equal(merge(day1, one1), null, '再算一次沒有新的'); const fixed = amend(day1, 30); assert.equal(sum(fixed), 30); assert.equal(merge(fixed, one1), null, '自己改過的不會被加回來'); assert.equal(sum(merge(fixed, [[1200, 25]])), 55, '改過之後新讀的照加')
    assert.deepEqual(week('2027-01-03'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'], '禮拜跨年也對')
    const data = {}; for (let k = 1; k <= 31; k++) { const f = String(k).padStart(2, '0'); data['d' + f] = Array.from({ length: 40 }, (_, j) => [j * 30, 25]); data['g' + f] = ['把線性代數第三章的習題寫完', '背五十個單字']; }
    const cut = fit({}, data), kept = Object.fromEntries(Object.entries(cut).filter(([, v]) => v)); for (let k = 1; k <= 31; k++) assert.equal(sum(kept['d' + String(k).padStart(2, '0')]), 1000)
    const row = await a.put('study', 'log', { slot: '2026-12', data: kept }); assert.equal(sum(row.data.d31), 1000); await fails(a.put('study', 'log', { slot: '2026-11', data }), 'LINK_TOO_LONG').catch(() => fails(a.put('study', 'log', { slot: '2026-10', data }), 'LINK_'))
    ok('讀書紀錄：每一輪只算一次、自己改過的不會被加回來；寫滿一個月也放得進一列，分鐘數一分不少') }
})

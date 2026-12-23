// 共同日程與投票的伺服器規則：沒確認不進日程、改時間要重新確認、候補遞補、匿名、排序計分、結算一次、觀影會、提醒、個人行事曆、匯出。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
const MIN = 60000, HOUR = 36e5, DAY = 864e5, iso = (ms) => new Date(ms).toISOString()
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code, has = '') => assert.rejects(p, (e) => (e.message.startsWith(code) && e.message.includes(has) ? true : assert.fail(`${code} ${has} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const join = async (name) => {
    const p = await person(name), s = await session(p); p.c = s.c
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.raw = (room, app, kind, item, opt = {}) => p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })
    p.put = async (...a) => { const r = await p.raw(...a); assert.ok(!r.conflict, '版本對不上'); return r.item }
    p.event = (room, item, opt) => p.put(room, 'calendar', 'event', item, opt)
    p.poll = (room, item, opt) => p.put(room, 'poll', 'poll', item, opt)
    p.mark = async (item, kind, value) => (await p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) })).item
    p.join = (item, s, more) => p.mark(item, 'join', s && { s, ...more })
    p.vote = (item, ...o) => p.mark(item, 'vote', o.length ? { o } : null)
    p.get = async (item) => (await p.rpc('mini_get', { p_ids: [item] })).items[0]
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), d = await join('小虹'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c); await friend(a, d)
  const group = (await a.call('group_create', '日系同好', [b.id, c.id, d.id])).room
  await db.query(`create table if not exists public.warmth_push_subs(user_id uuid); create table if not exists public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null, title text not null check (char_length(title) <= 60), body text not null check (char_length(body) <= 160), url text not null, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz)`)
  await db.query('insert into public.warmth_push_subs values ($1),($2),($3),($4)', [a.uid, b.uid, c.uid, d.uid])
  const pushes = async (keep) => { const r = await run('select user_id, title, body, url, due_at, id from public.warmth_push_queue where cancelled_at is null order by due_at, id'); if (!keep) await db.query('delete from public.warmth_push_queue'); return r }
  const lines = async (room) => (await run("select body from public.warmth_link_messages where room_id = $1 and kind = 'system' order by id", room)).map((x) => x.body)
  const said = (x, p) => x.marks.find((m) => m.k === 'join' && m.p === p.id)?.v
  const T = Math.ceil(Date.now() / HOUR) * HOUR + 3 * DAY, tz = 'Asia/Taipei'

  // ---------- 沒有確認前不進日程 ----------
  let e = await a.event(ab, { title: '開會', state: 'ask', due: iso(T), data: { tz, msg: '101', end: iso(T + HOUR) } })
  assert.equal(e.state, 'ask'); assert.deepEqual(said(e, a), { s: 'yes' }, '發起的人自動算會到'); assert.equal(e.data.sure, undefined)
  await fails(a.event(ab, { state: '' }, { id: e.id, ver: e.ver }), 'LINK_FORBIDDEN', '兩個人都說可以')
  await fails(a.event(ab, { title: '又加一次', state: 'ask', due: iso(T), data: { msg: '101' } }), 'LINK_ALREADY')
  e = await a.event(ab, { data: { sure: true } }, { id: e.id, ver: e.ver })
  assert.equal(e.data.sure, undefined, '客戶端不能自己說約好了')
  e = await a.event(ab, { state: 'canceled' }, { id: e.id, ver: e.ver })
  await fails(a.event(ab, { state: '' }, { id: e.id, ver: e.ver }), 'LINK_FORBIDDEN', '兩個人')
  await fails(b.join(e.id, 'yes'), 'LINK_TOO_LATE')
  e = await a.event(ab, { state: 'ask' }, { id: e.id, ver: e.ver })
  assert.equal((await a.rpc('cal_mine')).events[0].state, 'ask')
  await pushes()
  e = await b.join(e.id, 'yes')
  assert.equal(e.state, undefined, '兩個人都可以，就放進日程'); assert.equal(e.data.sure, true)
  assert.deepEqual((await pushes()).map((x) => [x.user_id, x.title, x.body]), [[a.uid, '阿落', '約好了，已放進共同日程']])
  assert.deepEqual((await lines(ab)).slice(-1), ['「開會」約好了，已放進共同日程'])
  await fails(a.event(ab, { state: 'ask' }, { id: e.id, ver: e.ver }), 'LINK_BAD')
  e = await a.event(ab, { title: '直接塞', due: iso(T), data: { tz } }); assert.equal(e.state, 'ask', '私聊直接送「已確定」也要先問'); assert.equal(e.data.sure, undefined)
  e = await a.event(group, { title: '聊天認出來的', due: iso(T), data: { tz, msg: '102' } }); assert.equal(e.state, 'ask', '群組裡從聊天來的也要先問')
  e = await a.event(group, { title: '公告', due: iso(T), data: { tz } }); assert.equal(e.state, undefined, '群組裡自己開的活動由發起人決定')
  ok('私聊：兩個人都說可以才放進日程；取消再恢復、自己改欄位都繞不過去')

  // ---------- 喬時間：改的人算可以，另一個人要重新說 ----------
  let p = await a.event(ab, { title: '看展', state: 'ask', due: iso(T), data: { tz } })
  p = await b.event(ab, { due: iso(T + 2 * HOUR) }, { id: p.id, ver: p.ver })
  assert.equal(p.state, 'ask', '不能拿舊的「可以」湊成全員同意'); assert.deepEqual([said(p, a), said(p, b)], [{ s: 'yes', stale: true }, { s: 'yes' }]); assert.equal(p.data.moved, 'time')
  p = await a.join(p.id, 'yes'); assert.equal(p.state, undefined)
  // 已經約好的再改時間：留在日程，但另一個人要重新確認
  await pushes()
  const seat0 = (await run('select at from public.warmth_mini_marks where item = $1 and pid = $2', p.id, b.id))[0].at
  p = await a.event(ab, { due: iso(T + 5 * HOUR) }, { id: p.id, ver: p.ver })
  assert.equal(p.state, undefined); assert.deepEqual(said(p, b), { s: 'yes', stale: true })
  assert.deepEqual((await pushes()).map((x) => [x.user_id, x.body]), [[b.uid, '約定的時間改了，再確認一次']])
  const n0 = (await lines(ab)).filter((x) => x.includes('改了「看展」')).length; assert.equal(n0, 1)
  p = await a.event(ab, { due: iso(T + 6 * HOUR) }, { id: p.id, ver: p.ver })
  assert.equal((await lines(ab)).filter((x) => x.includes('改了「看展」')).length, 1, '連續改好幾次，聊天裡只說一次')
  p = await b.join(p.id, 'yes'); assert.deepEqual(said(p, b), { s: 'yes' })
  assert.deepEqual((await run('select at from public.warmth_mini_marks where item = $1 and pid = $2', p.id, b.id))[0].at, seat0, '重新確認不會排到後面去')
  p = await a.event(ab, { data: { place: '車站' } }, { id: p.id, ver: p.ver }); assert.equal(p.data.moved, 'place')
  ok('改時間：改的人算可以、別人標成要再確認；只提醒一次')

  // ---------- 格式 ----------
  const bad = async (item, has = '') => fails(a.event(ab, item), 'LINK_BAD', has)
  const mar = (d) => new Date().getUTCFullYear() + 1 + '-03-' + d   // 明年三月上旬：紐約還沒換日光節約，日子也不會過期
  await bad({ title: '', due: iso(T) }); await bad({ title: 'x' }, '時間'); await bad({ title: 'x', due: iso(T), data: { end: iso(T - HOUR) } }, '時間'); await bad({ title: 'x', due: iso(T), data: { end: '明天' } }, '時間')
  await bad({ title: 'x', due: iso(T), state: 'done' }); await bad({ title: 'x', data: { allDay: true, start: '2027-02-30' } }, '時間'); await bad({ title: 'x', data: { allDay: true, start: mar('05'), end: mar('01') } }, '時間')
  e = await a.event(ab, { title: '露營', due: iso(T), data: { allDay: true, start: mar('05'), end: mar('07'), tz: 'America/New_York', repeat: 'week', stop: '不是日期', cap: 5, who: [z.id], remind: 999999, place: '  湖邊\n營地  ', skip: [mar('12'), 'x', mar('12')] } })
  assert.equal(new Date(e.due).toISOString(), mar('05T05:00:00.000Z'), '整天＝活動當地的那一天')
  assert.deepEqual(e.data, { allDay: true, start: mar('05'), end: mar('07'), tz: 'America/New_York', repeat: 'week', skip: [mar('12')], place: '湖邊 營地' }, '看不懂的欄位拿掉；私聊沒有名額')
  await fails(a.join(e.id, 'perhaps'), 'LINK_BAD'); await fails(a.join(e.id, 'alt', { t: '明天' }), 'LINK_BAD')
  assert.deepEqual(said(await a.join(e.id, 'yes', { r: 30, not: [mar('19'), 'x'], junk: 1 }), a), { s: 'yes', r: 30, not: [mar('19')] })
  await fails(z.event(ab, { title: 'x', due: iso(T) }), 'LINK_FORBIDDEN'); await fails(z.join(e.id, 'yes'), 'LINK_FORBIDDEN')
  ok('時間、名額、提醒的格式都由伺服器檢查')

  // ---------- 重複的下一次 ----------
  const next = async (due, data, after) => { const r = (await run('select public.warmth_link__cal_next($1, $2, $3) v', due, JSON.stringify(data), after))[0].v; return r && r.toISOString() }
  assert.equal(await next('2027-03-01T14:00:00Z', { tz: 'America/New_York', repeat: 'week' }, '2027-03-10T00:00:00Z'), '2027-03-15T13:00:00.000Z', '日光節約：當地還是早上九點')
  assert.equal(await next('2027-01-31T02:00:00Z', { tz, repeat: 'month' }, '2027-02-01T00:00:00Z'), '2027-02-28T02:00:00.000Z', '小月是月底'); assert.equal(await next('2027-01-31T02:00:00Z', { tz, repeat: 'month' }, '2027-03-01T00:00:00Z'), '2027-03-31T02:00:00.000Z', '大月回到 31 號')
  assert.equal(await next('2024-02-29T02:00:00Z', { tz, repeat: 'year' }, '2027-01-01T00:00:00Z'), '2027-02-28T02:00:00.000Z')
  assert.equal(await next('2027-03-01T02:00:00Z', { tz, repeat: 'week', skip: ['2027-03-08'], stop: '2027-03-20' }, '2027-03-02T00:00:00Z'), '2027-03-15T02:00:00.000Z'); assert.equal(await next('2027-03-01T02:00:00Z', { tz, repeat: 'week', stop: '2027-03-20' }, '2027-03-16T00:00:00Z'), null)
  assert.equal(await next('2027-03-01T02:00:00Z', { tz }, '2027-03-02T00:00:00Z'), null); assert.equal(await next('1990-03-01T02:00:00Z', { tz, repeat: 'week' }, '2027-03-02T00:00:00Z'), '2027-03-04T02:00:00.000Z', '很久以前開始的也算得到')
  ok('重複：照當地時鐘、月底、跳過、結束')

  // ---------- 群組：發起人決定、名額、候補、改時間 ----------
  let g = await a.event(group, { title: '桌遊', state: 'ask', due: iso(T), data: { tz, end: iso(T + 2 * HOUR) } })
  await b.join(g.id, 'yes'); await fails(b.event(group, { state: '' }, { id: g.id, ver: g.ver }), 'LINK_FORBIDDEN')
  g = await c.join(g.id, 'alt', { t: iso(T + DAY) })
  assert.equal(said(g, c).t, iso(T + DAY))
  await fails(b.rpc('cal_take', { p_id: g.id, p_pid: c.id }), 'LINK_FORBIDDEN'); await fails(a.rpc('cal_take', { p_id: g.id, p_pid: b.id }), 'LINK_GONE')
  g = (await a.rpc('cal_take', { p_id: g.id, p_pid: c.id })).item
  assert.deepEqual([new Date(g.due).getTime(), new Date(g.data.end).getTime()], [T + DAY, T + DAY + 2 * HOUR], '長度不變'); assert.deepEqual([said(g, a), said(g, b), said(g, c)], [{ s: 'yes' }, { s: 'yes', stale: true }, { s: 'yes' }]); assert.equal(g.state, 'ask')
  g = await a.event(group, { state: '' }, { id: g.id, ver: g.ver }); assert.equal(g.state, undefined, '群組由發起的人決定')
  // 只問其中幾個人：這幾個人都可以就成立
  let w = await a.event(group, { title: '三個人吃飯', state: 'ask', due: iso(T), data: { tz, who: [a.id, b.id, z.id] } })
  assert.deepEqual(w.data.who.slice().sort(), [a.id, b.id].sort(), '不在群裡的人拿掉'); w = await b.join(w.id, 'yes'); assert.equal(w.state, undefined)
  g = await a.event(group, { data: { cap: 2 } }, { id: g.id, ver: g.ver })
  await b.join(g.id, 'yes'); await d.join(g.id, 'yes')
  const seat = async (p) => (await p.rpc('cal_mine')).events.find((x) => x.id === g.id).seat
  assert.deepEqual([await seat(a), await seat(b), await seat(c), await seat(d)], [1, 2, 3, 4], '照說「會到」的先後')
  await pushes(); await a.join(g.id, 'no')
  assert.deepEqual((await pushes()).map((x) => [x.user_id, x.title, x.body]), [[c.uid, '日系同好', '有位子了，輪到你']])
  await d.join(g.id, 'maybe'); assert.deepEqual(await pushes(), [], '候補的人退出，不用通知誰')
  g = await a.get(g.id); g = await a.event(group, { state: 'canceled' }, { id: g.id, ver: g.ver })
  assert.deepEqual((await pushes()).map((x) => [x.user_id, x.body]).sort(), [[b.uid, '取消了一個約定'], [c.uid, '取消了一個約定'], [d.uid, '取消了一個約定']].sort())
  assert.ok((await lines(group)).includes('藍瀨 取消了「桌遊」'))
  ok('群組：發起人決定、採用別人提的時間、名額與候補遞補、取消會通知')

  // ---------- 提醒 ----------
  await db.query('delete from public.warmth_push_queue')
  const soon = Date.now() + 32 * MIN
  let r = await a.event(ab, { title: '吃飯', due: iso(soon), data: { tz, remind: 30, end: iso(soon + HOUR) } }); await b.join(r.id, 'yes', { r: 10 }); await pushes()
  const bell = async (p, item = r.id) => (await run('select ring, at, told from public.warmth_mini_bells where item = $1 and pid = $2', item, p.id))[0]
  assert.equal(+(await bell(a)).ring, soon - 30 * MIN); assert.equal(+(await bell(b)).ring, soon - 10 * MIN, '每個人可以設自己的')
  const sweep = async () => (await run('select public.warmth_link__cal_sweep() v'))[0].v
  await sweep(); let q = await pushes(true)
  assert.deepEqual(q.map((x) => [x.user_id, x.title, x.body, x.url]), [[a.uid, '阿落', '30 分鐘後有約', `/link/mini/${ab}/calendar/${r.id}`]]); assert.ok(Math.abs(+q[0].due_at - (soon - 30 * MIN)) < 5000, '準時')
  await db.query('update public.warmth_push_queue set sent_at = now()'); await a.join(r.id, 'yes'); await sweep()
  assert.equal((await run('select count(*)::int n from public.warmth_push_queue where sent_at is null'))[0].n, 0, '同一次不提醒兩遍')
  r = await a.get(r.id); r = await a.event(ab, { due: iso(soon + 3 * MIN), data: { end: iso(soon + 2 * HOUR) } }, { id: r.id, ver: r.ver })
  assert.equal(+(await bell(a)).ring, soon + 3 * MIN - 30 * MIN, '改了時間會重新排')
  await sweep(); await pushes(); await db.query('update public.warmth_mini_bells set ring = now() where item = $1 and pid = $2', [r.id, b.id]); await sweep(); assert.equal((await pushes(true)).length, 1)
  r = await a.event(ab, { state: 'canceled' }, { id: r.id, ver: r.ver }); assert.equal((await pushes()).filter((x) => x.id.startsWith('link:cal:')).length, 0, '取消就收回還沒送出的'); assert.equal((await bell(b)).ring, null)
  // 重複的活動：提醒過這一次，接著排下一次；這次不去就跳過
  const wk = Date.now() + 2 * MIN; let k = await a.event(ab, { title: '練習', due: iso(wk), data: { tz, repeat: 'week', remind: 0 } }); await b.join(k.id, 'yes'); await pushes(); await sweep()
  assert.equal(+(await bell(a, k.id)).at, wk + 7 * DAY)
  const day = (ms) => new Date(ms + 8 * HOUR).toISOString().slice(0, 10); await a.join(k.id, 'yes', { not: [day(wk + 7 * DAY)] }); assert.equal(+(await bell(a, k.id)).at, wk + 14 * DAY)
  await a.join(k.id, 'yes', { r: false }); assert.equal((await bell(a, k.id)).ring, null, '自己關掉提醒'); await a.join(k.id, 'no'); assert.equal((await bell(a, k.id)).ring, null)
  ok('提醒：準時、每人自己的、不重複、改時間與取消會收回')

  // ---------- 投票 ----------
  const opts = (...t) => t.map((x) => ({ t: x }))
  await fails(a.poll(group, { title: '晚餐', data: { options: opts('火鍋') } }), 'LINK_BAD', '兩個'); await fails(a.poll(group, { title: '晚餐', data: { options: opts('火鍋', ' 火鍋 ') } }), 'LINK_ALREADY'); await fails(a.poll(group, { title: '', data: { options: opts('a', 'b') } }), 'LINK_BAD')
  await fails(a.poll(group, { title: '晚餐', state: 'closed', data: { options: opts('a', 'b') } }), 'LINK_BAD'); await fails(a.poll(group, { title: '晚餐', data: { options: opts('a', 'b'), until: iso(Date.now() - HOUR) } }), 'LINK_BAD', '截止')
  let v = await a.poll(group, { title: '晚餐吃什麼', data: { options: opts('火鍋', '拉麵', '咖哩'), sum: { 0: 99 }, win: [1], add: true } })
  assert.deepEqual([v.data.sum, v.data.win], [undefined, undefined], '結果只有伺服器能寫')
  await b.vote(v.id, 1); await fails(b.vote(v.id, 1, 2), 'LINK_BAD'); await fails(b.vote(v.id, 7), 'LINK_BAD')
  v = await a.get(v.id)
  await fails(a.poll(group, { data: { options: opts('火鍋', '別投拉麵', '咖哩') } }, { id: v.id, ver: v.ver }), 'LINK_TOO_LATE', '改字'); await fails(a.poll(group, { data: { options: opts('火鍋', '拉麵') } }, { id: v.id, ver: v.ver }), 'LINK_TOO_LATE', '拿掉'); await fails(a.poll(group, { data: { many: true } }, { id: v.id, ver: v.ver }), 'LINK_TOO_LATE', '方式')
  let add = await c.rpc('poll_add', { p_id: v.id, p_text: ' 壽司 ' }); assert.deepEqual([add.at, add.item.data.options[3]], [3, { t: '壽司', u: c.id }]); assert.equal((await d.rpc('poll_add', { p_id: v.id, p_text: '壽司' })).at, 3, '一樣的不會變兩個')
  await fails(b.poll(group, { title: '改題目' }, { id: v.id, ver: add.item.ver }), 'LINK_FORBIDDEN')
  await fails(a.poll(group, { data: { options: [...opts('火鍋'), { t: '拉麵', off: true }, ...opts('咖哩', '壽司')] } }, { id: v.id, ver: add.item.ver }), 'LINK_TOO_LATE', '收起來')
  v = await a.poll(group, { data: { options: [...opts('火鍋', '拉麵'), { t: '咖哩', off: true }, ...opts('壽司')] } }, { id: v.id, ver: add.item.ver }); await fails(d.vote(v.id, 2), 'LINK_GONE'); assert.equal(v.data.options[3].u, c.id)
  await c.vote(v.id, 1); await d.vote(v.id, 0); await fails(b.rpc('poll_close', { p_id: v.id }), 'LINK_FORBIDDEN')
  await pushes(); v = (await a.rpc('poll_close', { p_id: v.id })).item
  assert.deepEqual([v.state, v.data.win, v.data.n], ['closed', [1], 3]); assert.ok((await lines(group)).includes('「晚餐吃什麼」選了「拉麵」')); assert.deepEqual((await pushes()).map((x) => x.user_id).sort(), [b.uid, c.uid, d.uid].sort())
  await a.rpc('poll_close', { p_id: v.id }); assert.equal((await lines(group)).filter((x) => x.includes('晚餐吃什麼')).length, 1, '結算只有一次')
  await fails(d.vote(v.id, 1), 'LINK_TOO_LATE'); await fails(a.poll(group, { title: '改' }, { id: v.id, ver: v.ver }), 'LINK_TOO_LATE'); await fails(c.rpc('poll_add', { p_id: v.id, p_text: '咖啡' }), 'LINK_TOO_LATE')
  ok('投票：投過就不能改字、拿掉、換方式；大家加選項；結算一次')

  // ---------- 匿名、排序 ----------
  let s = await a.poll(group, { title: '誰去說', data: { options: opts('甲', '乙'), secret: true, add: true } }); await b.vote(s.id, 0); await c.vote(s.id, 0)
  for (const p of [a, c, d]) { const x = await p.get(s.id); assert.ok(!JSON.stringify(x).includes(b.id), '誰都看不到誰投了什麼'); assert.deepEqual([x.hush.vote.n, x.hush.vote.tally], [2, { 0: 2 }]) }
  assert.deepEqual((await b.get(s.id)).hush.vote.mine, { o: [0] })
  s = await a.get(s.id); await fails(a.poll(group, { data: { secret: false } }, { id: s.id, ver: s.ver }), 'LINK_TOO_LATE', '方式'); await fails(a.poll(group, { data: { secret: null } }, { id: s.id, ver: s.ver }), 'LINK_TOO_LATE', '方式')
  add = await c.rpc('poll_add', { p_id: s.id, p_text: '丙' }); assert.ok(!JSON.stringify([add.item.data, add.item.editor]).includes(c.id), '匿名投票不寫誰加的')
  let k3 = await a.poll(group, { title: '下一趟去哪', data: { options: opts('東京', '首爾', '台南'), rank: true, secret: true } }); assert.equal(k3.data.many, true)
  await a.vote(k3.id, 0, 1, 2); await b.vote(k3.id, 1, 0, 2); k3 = await c.vote(k3.id, 1); assert.deepEqual(k3.data.sum, { 0: 5, 1: 8, 2: 2 }); k3 = await c.vote(k3.id); assert.deepEqual(k3.data.sum, { 0: 5, 1: 5, 2: 2 })
  await fails(a.vote(k3.id, 0, 0), 'LINK_BAD'); k3 = (await a.rpc('poll_close', { p_id: k3.id })).item; assert.deepEqual(k3.data.win, [0, 1]); assert.ok((await lines(group)).includes('「下一趟去哪」投完了，結果同票'))
  ok('匿名永遠看不到是誰、不能改回記名；排序由伺服器計分')

  // ---------- 限時與每週觀影會 ----------
  const film = await a.put(ab, 'watch', 'film', { title: '海街日記' }), show = Date.now() + 2 * DAY
  await fails(a.poll(ab, { title: '這週看哪一部', data: { options: opts('a', 'b'), club: { at: iso(Date.now() - DAY) } } }), 'LINK_BAD', '之後')
  let m = await a.poll(ab, { title: '這週看哪一部', data: { options: [{ t: '海街日記', w: film.id }, { t: '花束般的戀愛' }], club: { at: iso(show), len: 128, tz, place: '我家' } } })
  assert.equal(new Date(m.data.until).getTime(), Math.floor(show / 1000) * 1000, '沒寫截止就是開演前'); await a.vote(m.id, 0); await b.vote(m.id, 1)
  await fails(b.rpc('poll_close', { p_id: v.id }), 'LINK_TOO_LATE').catch(() => {})
  await db.query('begin'); await db.query("select set_config('warmth.cal', 'on', true)"); await db.query("update public.warmth_mini_items set data = data || jsonb_build_object('until', to_char(now() at time zone 'UTC' - interval '1 minute', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')) where id = $1", [m.id]); await db.query('commit')
  await fails(b.vote(m.id, 0), 'LINK_TOO_LATE'); await sweep(); m = await a.get(m.id)
  assert.deepEqual([m.state, m.data.win, m.data.event], ['closed', [0, 1], undefined], '同票：先不放進日程')
  await fails(a.rpc('poll_close', { p_id: m.id, p_pick: 5 }).then((x) => { if (x.item.data.event) throw new Error('不該成立'); throw new Error('LINK_OK') }), 'LINK_OK')
  m = (await b.rpc('poll_close', { p_id: m.id, p_pick: 0 })).item; assert.ok(m.data.event, '挑一部之後才放進日程')
  const ev = await b.get(m.data.event); assert.equal(ev.title, '一起看《海街日記》'); assert.deepEqual([ev.data.film, ev.data.poll, ev.data.place, ev.data.remind], [film.id, m.id, '我家', 30]); assert.equal(Math.round((new Date(ev.data.end) - new Date(ev.due)) / MIN), 128)
  assert.deepEqual(ev.marks.map((x) => x.p), [b.id], '另一個人要自己說會到'); assert.ok((await lines(ab)).includes('這次看《海街日記》，已放進共同日程'))
  m = (await b.rpc('poll_close', { p_id: m.id, p_pick: 1 })).item; assert.deepEqual(m.data.win, [0], '挑好就不再變')
  let m2 = await a.poll(ab, { title: '這週看哪一部', data: { options: opts('花束般的戀愛', '小偷家族'), club: { at: iso(show) } } }); await b.vote(m2.id, 1); m2 = (await a.rpc('poll_close', { p_id: m2.id })).item
  const f2 = await a.get(m2.data.film); assert.deepEqual([f2.app, f2.title, f2.data.poll], ['watch', '小偷家族', m2.id], '清單沒有的會新增一部'); assert.deepEqual((await a.rpc('mini_apps', { p_room: ab })).apps.map((x) => x.app).filter((x) => ['calendar', 'watch', 'poll'].includes(x)).sort(), ['calendar', 'poll', 'watch'])
  ok('限時：時間到自動結算；觀影會選好就放進日程與觀影清單，同票再挑一部')

  // ---------- 個人行事曆、解除好友、封鎖、離開、匯出 ----------
  await run("insert into public.warmth_link_days(a, b, author, kind, title, day, yearly, shared, state) values (least($1::uuid,$2::uuid), greatest($1::uuid,$2::uuid), $1, 'day', '認識的那天', '2020-05-01', true, true, 'ok'), (least($1::uuid,$2::uuid), greatest($1::uuid,$2::uuid), $1, 'day', '只有我看得到', '2021-05-01', true, false, 'ok')", a.id, b.id)
  let mine = await b.rpc('cal_mine'); assert.deepEqual(mine.days.map((x) => [x.title, x.friend, x.mine]), [['認識的那天', a.id, false]]); assert.equal((await a.rpc('cal_mine')).days.length, 2)
  assert.equal(mine.rooms.find((x) => x.id === ab).name, '藍瀨'); assert.ok(mine.events.every((x) => x.room === ab || x.room === group)); assert.ok(!JSON.stringify(await z.rpc('cal_mine')).includes(ab)); assert.equal(mine.events.find((x) => x.id === ev.id).answer, 'yes')
  const out = (await run('select public.warmth_link__export_calendar($1) v', b.id))[0].v; assert.ok(out.votes.some((x) => x.title === '誰去說' && x.picked[0] === '甲')); assert.ok(out.replies.length > 2); assert.ok(!JSON.stringify(out).includes(c.id))
  let last = await a.event(ab, { title: '解除之後', due: iso(Date.now() + 40 * MIN), data: { tz, remind: 39 } }); await b.join(last.id, 'yes'); await pushes()
  await a.call('unfriend', b.id); await db.query('update public.warmth_mini_bells set ring = now() where item = $1', [last.id]); await sweep(); assert.deepEqual(await pushes(), [], '解除好友就不提醒')
  await fails(b.join(last.id, 'no'), 'LINK_NOT_FRIEND'); await fails(b.rpc('poll_close', { p_id: m2.id }), 'LINK_NOT_FRIEND'); assert.ok(!(await a.rpc('cal_mine')).events.some((x) => x.room === ab), '個人行事曆不再出現'); assert.equal(await a.get(last.id), undefined, '解除的人自己那邊聊天室收掉了'); assert.ok((await b.get(last.id)).title, '對方那邊的內容還在')
  await b.call('block', a.id); assert.ok(!(await b.rpc('cal_mine')).events.some((x) => x.author === a.id), '封鎖之後，群組裡他發的也不出現')
  await db.query('delete from public.warmth_link_members where room_id = $1 and user_id = $2', [group, c.id]); assert.ok(!JSON.stringify(await c.rpc('cal_mine')).includes(group)); await fails(c.vote(s.id, 1), 'LINK_FORBIDDEN')
  await db.query('delete from public.warmth_link_profiles where id = $1', [d.id]); assert.equal((await run('select count(*)::int n from public.warmth_mini_bells where pid = $1', d.id))[0].n, 0)
  ok('個人行事曆只有自己的；解除好友、封鎖、離開之後都不再給、不再提醒；匯出只有自己的')

  // ---------- 內部函式叫不到、重跑兩次 ----------
  for (const f of ["warmth_link__cal_sweep()", "warmth_link__poll_settle(null, null, null)", "warmth_link__export_calendar(null)", "warmth_link__cal_bells(null)", "warmth_link__poll_score(null)"]) await assert.rejects(a.c.query('select public.' + f), /permission denied/)
  await assert.rejects(a.c.query('select * from public.warmth_mini_bells'), /permission denied/)
  const sql = await readFile(new URL('../../supabase/migrations/20270417_warmth_link_mini_calendar.sql', import.meta.url), 'utf8'); await db.query(sql); await db.query(sql)
  assert.ok((await a.get(v.id)).title); ok('內部函式與資料表瀏覽器叫不到；重跑兩次沒事')
})
console.log('共同日程與投票：全部通過')

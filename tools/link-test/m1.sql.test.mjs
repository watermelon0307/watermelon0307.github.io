// 共同日程的提醒、投票的選票檢查（20270329）。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'
import { times, plus } from '../../os/mini/calendar/days.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const all = async (sql, ...v) => (await db.query(sql, v)).rows
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v }
    p.put = async (app, kind, item, opt = {}) => (await p.rpc('mini_put', { p_room: opt.room ?? room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })).item
    p.set = async (x, item) => p.put(x.app, x.kind, item, { id: x.id, ver: (await p.see(x)).ver })
    p.mark = (x, kind, value = true) => p.rpc('mini_mark', { p_id: x.id, p_kind: kind, p_value: JSON.stringify(value) })
    p.see = async (x) => (await p.rpc('mini_get', { p_ids: [x.id] })).items[0]
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  await friend(a, b); await friend(a, c)
  const room = (await a.call('group_create', '日系同好', [b.id, c.id])).room

  // ---------- 投票：能選幾個 ----------
  let p = await a.put('poll', 'poll', { title: '吃什麼', data: { options: ['火鍋', '拉麵', '燒肉', '', ''], many: true, max: 2 } })
  await b.mark(p, 'vote', { o: [0, 2] })
  await fails(b.mark(p, 'vote', { o: [0, 1, 2] }), 'LINK_BAD')
  await fails(b.mark(p, 'vote', { o: [3] }), 'LINK_BAD')
  await fails(b.mark(p, 'late', { o: [1] }), 'LINK_BAD')
  await fails(z.mark(p, 'vote', { o: [1] }), 'LINK_FORBIDDEN')
  assert.deepEqual((await c.see(p)).marks.map((m) => [m.p, m.v.o]), [[b.id, [0, 2]]])
  ok('投票：最多選幾個由伺服器擋；空的選項、放錯格子的票不收')

  // ---------- 投了之後規則就鎖住 ----------
  for (const data of [{ secret: true }, { many: null }, { max: 3 }, { rank: true }, { show: 'closed' }, { options: ['火鍋', '壽司', '燒肉', '', ''] }, { options: ['火鍋', '拉麵'] }]) await fails(a.set(p, { data }), 'LINK_BAD')
  p = await a.set(p, { title: '今天吃什麼', data: { options: ['火鍋', '拉麵', '燒肉', '壽司', ''], until: new Date(Date.now() + 9e5).toISOString() } })
  assert.equal(p.data.options[3], '壽司')
  const hid = await a.put('poll', 'poll', { title: '誰遲到最多', data: { options: ['甲', '乙'], secret: true } })
  await b.mark(hid, 'vote', { o: [1] })
  await fails(a.set(hid, { data: { secret: null } }), 'LINK_BAD')
  await fails(a.set(hid, { data: { secret: false } }), 'LINK_BAD')
  assert.ok(!JSON.stringify(await a.see(hid)).includes(b.id), '匿名投票不能事後改成記名')
  await b.mark(hid, 'vote', null)
  await a.set(hid, { data: { secret: null } })
  ok('有人投了之後：匿名改不成記名、選項換不成別的意思；加選項、改題目與截止時間照常；票都收回就能改')

  // ---------- 截止才公開 ----------
  p = await a.put('poll', 'poll', { title: '尾牙表演', data: { options: ['唱歌', '魔術'], show: 'closed' } })
  await fails(b.mark(p, 'vote', { o: [0] }), 'LINK_BAD')
  await b.mark(p, 'late', { o: [0] }); await c.mark(p, 'late', { o: [1] })
  await fails(b.mark(p, 'late', { o: [0, 1] }), 'LINK_BAD'); await fails(b.mark(p, 'late', { o: ['x'] }), 'LINK_BAD'); await fails(b.mark(p, 'late', { o: 5 }), 'LINK_BAD')
  let s = await a.see(p)
  assert.deepEqual([s.marks, s.hush.late], [[], { n: 2, mine: null, tally: null }], '截止前連出題的人都只知道有幾個人投了')
  await a.set(p, { state: 'done' })
  assert.deepEqual((await b.see(p)).marks.map((m) => [m.p, m.v.o[0]]).sort(), [[b.id, 0], [c.id, 1]].sort())
  await fails(b.mark(p, 'late', { o: [1] }), 'LINK_TOO_LATE')
  ok('截止才公開的投票：截止前伺服器只給人數，截止後才給誰投了什麼')

  // ---------- 排名 ----------
  p = await a.put('poll', 'poll', { title: '旅行去哪', data: { options: ['京都', '台南', '首爾', ...Array(141).fill('')], many: true, rank: true, secret: true } })
  await b.mark(p, 'vote', { o: [2, 12, 25] })   // 首爾、京都、台南
  await c.mark(p, 'vote', { o: [0] })
  assert.deepEqual((await a.see(p)).hush.vote.tally, { 0: 1, 2: 1, 12: 1, 25: 1 })
  for (const o of [[12], [0, 13, 13], [0, 12], [0, 25], [1, 15], [0, 1]]) await fails(c.mark(p, 'vote', { o }), 'LINK_BAD')
  ok('排名投票：名次要連續、同一個選項不能排兩次；匿名也算得出名次分數')

  // ---------- 大家自己加選項 ----------
  p = await a.put('poll', 'poll', { title: '聖誕交換禮物主題', data: { options: ['紅色', '五百元以下', ...Array(10).fill('')], open: true, many: true } })
  const add = (who, title) => who.put('poll', 'option', { title, parent: p.id, data: { i: 0 } })
  const got = await Promise.all([add(b, '手作'), add(c, '二手書'), add(b, '零食')])
  assert.deepEqual(got.map((x) => x.data.i).sort(), [2, 3, 4], '同時加也各自拿到不同的編號，客戶端給的編號不算數')
  await a.mark(p, 'vote', { o: [0, got[0].data.i] })
  await fails(b.set(got[0], { title: '買的' }), 'LINK_BAD')
  await fails(c.set(got[0], { title: '別人的' }), 'LINK_FORBIDDEN')
  await b.set(got[2], { title: '台灣零食' })
  await fails(b.set(got[2], { data: { i: 9 } }), 'LINK_BAD')
  await b.rpc('mini_drop', { p_id: got[0].id })
  await fails(c.mark(p, 'vote', { o: [got[0].data.i] }), 'LINK_BAD')
  assert.equal((await add(c, '香氛')).data.i, 5, '刪掉的編號不再用：舊的票不會變成投給別的選項')
  for (let i = 0; i < 6; i++) await add(c, '第 ' + i + ' 個')
  await fails(add(c, '太多了'), 'LINK_LIMIT')
  await fails(add(c, ' '), 'LINK_BAD')
  await a.set(p, { state: 'done' }); await fails(add(c, '晚了'), 'LINK_TOO_LATE')
  const shut = await a.put('poll', 'poll', { title: '不能加', data: { options: ['好', '不好', ''] } })
  await fails(b.put('poll', 'option', { title: '隨便', parent: shut.id }), 'LINK_FORBIDDEN')
  assert.equal((await a.put('poll', 'option', { title: '都可以', parent: shut.id })).data.i, 2, '出題的人隨時能加')
  ok('自己加選項：伺服器排編號、同時加不撞、有人投了不能改、刪掉的編號不重複利用、最多 12 個')

  // ---------- 生日只有本人能填；封面大家都能換 ----------
  const day = await b.put('calendar', 'day', { title: '生日', data: { day: '05-17' } })
  await fails(a.set(day, { data: { day: '01-01' } }), 'LINK_FORBIDDEN'); await fails(a.rpc('mini_drop', { p_id: day.id }), 'LINK_FORBIDDEN')
  const cover = await b.put('calendar', 'cover', { slot: '2027-01', data: { pic: id() } }); await c.set(cover, { data: { pic: id() } })
  await fails(z.put('calendar', 'day', { title: '闖入' }), 'LINK_FORBIDDEN')
  ok('日程：生日只有本人能改能刪（群主也不行），月曆的照片大家都能換')

  // ---------- 下一次：資料庫跟畫面算的一樣 ----------
  await db.query(`create or replace function pg_temp.nxt(d jsonb, due timestamptz, after timestamptz) returns timestamptz language plpgsql as $$ declare i public.warmth_mini_items; begin i.data := d; i.due := due; return public.warmth_link__cal_next(i, after); end $$`)
  const rnd = (() => { let n = 20270329; return (k) => { n = (n * 1103515245 + 12345) & 0x7fffffff; return n % k } })()
  let same = 0
  for (let i = 0; i < 400; i++) {
    const tz = ['Asia/Taipei', 'America/New_York', 'Europe/London', 'Asia/Kolkata'][rnd(4)], repeat = [null, 'day', 'week', 'week2', 'month', 'year'][rnd(6)], allDay = rnd(4) === 0, first = plus('2026-01-01', rnd(800)), due = Date.parse(first) + rnd(1440) * 6e4
    const d = { tz, start: allDay ? first : new Date(due).toISOString(), ...(allDay && { allDay: true }), ...(repeat && { repeat }), ...(repeat && rnd(3) === 0 && { stop: plus(first, rnd(700)) }) }, x = { id: 'x', due, data: d }
    if (repeat) for (const o of times(x, first, plus(first, 60)).slice(0, 5)) if (rnd(3) === 0) d['x' + o.on] = 1
    if (allDay && tz !== 'Asia/Taipei') continue   // 整天的活動在畫面上是日期，不分時區
    const after = Date.parse(plus(first, rnd(500) - 50)) + rnd(1440) * 6e4, k = new Date(after).toISOString().slice(0, 10)
    const mine = allDay ? times(x, plus(k, -1), plus(k, 1600)).map((o) => Date.parse(o.on + 'T00:00:00+08:00')).find((t) => t > after) : times(x, plus(k, -1), plus(k, 1600)).map((o) => o.start).find((t) => t > after)
    const [{ v }] = await all('select pg_temp.nxt($1, $2, $3) v', JSON.stringify(d), new Date(due), new Date(after))
    assert.equal(v?.getTime() ?? null, mine ?? null, JSON.stringify({ d, due: new Date(due), after: new Date(after) })); same++
  }
  ok(`重複活動的下一次：${same} 組隨機的活動，資料庫和畫面算出來一樣（含日光節約時間、跳過、31 日）`)

  // ---------- 提醒 ----------
  const push = await readFile(new URL('../../supabase/sql/push.sql', import.meta.url), 'utf8')
  for (const t of ['warmth_push_subs', 'warmth_push_queue']) await db.query(new RegExp(`create table if not exists public\\.${t} \\([\\s\\S]*?\\n\\);`).exec(push)[0])
  for (const x of [a, b, c]) await db.query('insert into public.warmth_push_subs(user_id, device_id, endpoint, p256dh, auth, ua) values ($1,$2,$3,$4,$4,$5)', [x.uid, 'phone-' + x.id.slice(0, 6), 'https://push.invalid/' + x.id, 'k'.repeat(40), 'Mozilla iPhone'])
  const name = (u) => [a, b, c].find((x) => x.uid === u).nickname, tick = async () => (await all('select public.warmth_link__ring_tick() v'))[0].v
  const sent = async () => { const r = (await all('select user_id, title, body, url, kind from public.warmth_push_queue where cancelled_at is null order by title, body')).map((x) => ({ ...x, who: name(x.user_id) })); await db.query('delete from public.warmth_push_queue'); return r }
  const ring = async (x) => (await all('select at, start, off from public.warmth_link_rings where item = $1', x.id))[0], soon = (m) => new Date(Math.ceil(Date.now() / 6e4) * 6e4 + m * 6e4)
  // 把時間撥到「剛好該響」：活動和排好的提醒一起往前移，不經過觸發器
  const warp = async (x, late = 5) => { const r = await ring(x), move = r.at.getTime() - Date.now() + late * 1000; await db.query('set session_replication_role = replica'); await db.query("update public.warmth_mini_items set due = due - $2 * interval '1 millisecond' where id = $1", [x.id, move]); await db.query("update public.warmth_link_rings set at = at - $2 * interval '1 millisecond', start = start - $2 * interval '1 millisecond' where item = $1", [x.id, move]); await db.query('set session_replication_role = origin'); return (await ring(x)).start }
  const event = (title, start, data = {}) => a.put('calendar', 'event', { title, due: start.toISOString(), data: { start: start.toISOString(), tz: 'Asia/Taipei', ...data } })
  let e = await event('線下聚會', soon(120), { remind: [60, 1440], place: '台北車站' })
  assert.equal((await ring(e)).off, 60, '一天前已經過了，只剩一小時前那一次'); assert.equal((await ring(e)).at.getTime(), soon(60).getTime()); assert.equal(await tick(), 0)
  await b.mark(e, 'join', { s: 'no' }); await warp(e)
  assert.equal(await tick(), 1); s = await sent()
  assert.deepEqual(s.map((x) => x.who).sort(), ['Haru', '藍瀨'].sort(), '說不能到的人不吵'); assert.match(s[0].body, /^(今天|明天) \d\d:\d\d，台北車站$/); assert.equal(s[0].url, `/link/mini/${room}/calendar/${e.id}`); assert.ok(/remind/.test(s[0].kind))
  assert.equal(await ring(e), undefined, '響完最後一次就沒有了'); assert.equal(await tick(), 0)
  e = await event('每週讀書會', soon(30), { remind: [10], repeat: 'week', who: [b.id, c.id] })
  const first = await warp(e), on = new Date(first.getTime() + 8 * 36e5).toISOString().slice(0, 10).replaceAll('-', '')
  await b.mark(e, 'join', { s: 'yes', x: { [on]: 'no' } }); assert.equal(await tick(), 1)
  assert.deepEqual((await sent()).map((x) => x.who), ['Haru'], '只問兩個人；其中一個說這一次不到')
  assert.equal((await ring(e)).start.getTime() - first.getTime(), 7 * 864e5, '接著排下星期的')
  await warp(e, 3 * 3600); assert.equal(await tick(), 0, '晚太久的不補'); assert.ok((await ring(e)).at > new Date())
  await db.query('update public.warmth_link_members set muted = true where room_id = $1 and user_id = $2', [room, c.id])
  await b.mark(e, 'join', { s: 'yes' }); await warp(e); await tick(); assert.deepEqual((await sent()).map((x) => x.who), ['阿落'], '關掉聊天提醒又沒回覆的人不吵')
  await db.query('update public.warmth_link_members set muted = false where room_id = $1', [room])
  await a.set(e, { data: { remind: null } }); assert.equal(await ring(e), undefined); await a.set(e, { data: { remind: [5] } }); assert.ok(await ring(e)); await a.rpc('mini_drop', { p_id: e.id }); assert.equal(await ring(e), undefined, '刪掉就不響'); await a.rpc('mini_drop', { p_id: e.id, p_back: true }); assert.ok(await ring(e), '復原就再排')
  e = await a.put('calendar', 'event', { title: '去日月潭', due: '2027-06-04T16:00:00Z', data: { allDay: true, start: '2027-06-05', end: '2027-06-06', tz: 'Asia/Taipei', remind: [-540, 240] } })
  assert.equal((await ring(e)).at.toISOString(), '2027-06-04T12:00:00.000Z', '整天的活動：前一天晚上 8 點'); await a.set(e, { data: { remind: [-540] } }); assert.equal((await ring(e)).at.toISOString(), '2027-06-05T01:00:00.000Z', '當天早上 9 點')
  for (const data of [{ tz: 'Moon/Base', remind: [5] }, { repeat: 'never', remind: ['x', 99999, 5] }, { start: '壞掉的', repeat: 'week', stop: '2027-99-99', remind: [5] }]) assert.ok((await a.put('calendar', 'event', { title: '怪日期', due: '2027-08-01T00:00:00Z', data })).id, '寫壞的資料不會讓活動存不進去')
  ok('提醒：照提前時間響、每週自動排下一次、整天的活動、只通知被邀而且沒說不去的人、刪掉與改時間都跟著變')

  // ---------- 改時間、取消、定下時間 ----------
  await sent(); e = await event('看展', soon(3000)); await b.mark(e, 'join', { s: 'yes' }); assert.deepEqual(await sent(), [])
  await a.set(e, { due: soon(4000).toISOString(), data: { start: soon(4000).toISOString() } }); s = await sent(); assert.deepEqual(s.map((x) => [x.who, x.body]).sort(), [['Haru', '時間或地點改了，再確認一次能不能到'], ['阿落', '時間或地點改了，再確認一次能不能到']].sort())
  assert.equal((await b.see(e)).marks[0].v.stale, true)
  await a.set(e, { title: '看展覽', body: '記得帶票' }); assert.deepEqual(await sent(), [], '改名字、改說明不通知')
  await a.set(e, { state: 'canceled' }); await a.set(e, { state: '' }); assert.deepEqual(await sent(), [], '按錯馬上改回來，誰都不吵')
  await a.set(e, { state: 'canceled' }); s = await sent(); assert.equal(s.length, 2); assert.equal(s[0].body, '這次取消了')
  await db.query('set session_replication_role = replica'); await db.query("update public.warmth_mini_items set changed = changed - interval '5 minutes' where id = $1", [e.id]); await db.query('set session_replication_role = origin')
  await a.set(e, { state: '' }); s = await sent(); assert.deepEqual(s.map((x) => x.who).sort(), ['Haru', '阿落'].sort()); assert.match(s[0].body, /^照常舉行：.+ \d\d:\d\d$/)
  e = await a.put('calendar', 'event', { title: '桌遊夜', state: 'find', data: { slots: ['2027-02-06T11:00:00.000Z', '2027-02-07T11:00:00.000Z'], len: 120, remind: [60] } }); assert.equal(await ring(e), undefined)
  await b.mark(e, 'free', { y: [30029460], n: [30030900] }); await a.set(e, { state: '', due: '2027-02-06T11:00:00Z', data: { start: '2027-02-06T11:00:00Z', slots: null, len: null } })
  s = await sent(); assert.deepEqual(s.map((x) => x.body), ['時間定了：2 月 6 日 19:00', '時間定了：2 月 6 日 19:00']); assert.ok(await ring(e))
  ok('改時間、取消、定下時間、又照常舉行：通知別人一次，不通知自己；改名字不吵人，按錯馬上改回來也不吵')

  // ---------- 問答區 ----------
  await a.call('remark', b.id, '小落').catch(() => {})
  const q1 = await a.put('faq', 'ask', { title: '平常都約在哪裡集合', body: '每次都有人跑錯' }); assert.deepEqual(await sent(), [], '問問題不吵人，要發到聊天才會')
  const r1 = await b.put('faq', 'reply', { body: '4 號出口', parent: q1.id }); s = await sent()
  assert.deepEqual(s.map((x) => [x.who, x.body, x.url]), [['藍瀨', '平常都約在哪裡集合', `/link/mini/${room}/faq/${q1.id}`]]); assert.match(s[0].title, /^(阿落|小落)回答了你的問題$/)
  await a.put('faq', 'reply', { body: '補充：有電梯那一側', parent: q1.id }); assert.deepEqual(await sent(), [], '自己回自己不通知')
  const r2 = await b.put('faq', 'reply', { body: '講錯了', parent: q1.id }); await c.put('faq', 'reply', { body: '電梯在左邊', parent: q1.id }); await b.rpc('mini_drop', { p_id: r2.id }); assert.deepEqual((await sent()).map((x) => x.title), ['Haru回答了你的問題'], '刪掉的人不提，改說另一個答的人')
  await db.query('set session_replication_role = replica'); await db.query("update public.warmth_mini_items set made = made - interval '5 minutes' where parent = $1", [q1.id]); await db.query('set session_replication_role = origin')
  const r3 = await c.put('faq', 'reply', { body: '算了', parent: q1.id }); await c.rpc('mini_drop', { p_id: r3.id }); assert.deepEqual(await sent(), [], '馬上又刪掉的回答不通知')
  await a.set(q1, { state: 'done', data: { best: r1.id } }); assert.deepEqual((await sent()).map((x) => [x.who, x.title, x.body]), [['阿落', '你的回答被選成正解', '平常都約在哪裡集合']])
  await a.set(q1, { state: '', data: { best: null } }); await a.set(q1, { state: 'done', data: { best: r1.id } }); await a.set(q1, { state: '', data: { best: null } }); assert.deepEqual(await sent(), [], '選了又取消，還沒送出去的收回')
  await a.set(q1, { data: { best: id() } }); await a.set(q1, { data: { best: '亂寫' } }); assert.deepEqual(await sent(), [], '不存在的回答不會出錯')
  await fails(b.set(q1, { data: { best: r1.id } }), 'LINK_FORBIDDEN'); await fails(b.set(q1, { title: '改別人的題目' }), 'LINK_FORBIDDEN')
  await b.mark(r1, 'up').then(() => assert.fail('不能給自己的回答按有用'), () => {}); await c.mark(r1, 'up'); assert.deepEqual((await a.see(r1)).marks.map((m) => [m.p, m.k]), [[c.id, 'up']])
  await db.query('update public.warmth_link_members set muted = true where room_id = $1 and user_id = $2', [room, a.id]); await c.put('faq', 'reply', { body: '還是老地方', parent: q1.id }); assert.deepEqual(await sent(), [], '關掉聊天提醒就不通知')
  await db.query('update public.warmth_link_members set muted = false where room_id = $1', [room]); await fails(z.put('faq', 'reply', { body: '路過', parent: q1.id }), 'LINK_FORBIDDEN')
  ok('問答區：有人回答只通知發問的人、選成正解只通知回答的人；一分鐘內反悔就收回；別人選不了正解')
})

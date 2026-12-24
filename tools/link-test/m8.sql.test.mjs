// 回憶拼貼、共同週報、回憶冊的資料規則：兩個人同時改不同的東西會合在一起；「可以付印／可以裝訂」在內容改過之後一定要重新按；大小、版本、不是好友。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, person, session }) => {
  void db
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) && !(args[x] instanceof Date) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.put = (room, app, kind, item, opt = {}) => p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })
    p.one = async (room, app, item) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.find((x) => x.id === item)
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: value === null ? null : JSON.stringify(value) })
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const agree = (x) => (x.marks || []).filter((m) => m.k === 'agree').map((m) => m.p).sort()
  const a = await join('予安'), b = await join('小棠'), c = await join('阿凱'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c)

  // ---------- 拼貼：一樣東西一個欄位，兩個人同時拼 ----------
  const sheet = (await a.put(ab, 'collage', 'collage', { title: '花蓮', data: { f: 'tall', 'e:aa': { t: 't', s: '海', x: 10, y: 10 }, 'e:bb': { t: 't', s: '風', x: 20, y: 20 } } })).item
  const mine = (await a.put(ab, 'collage', 'collage', { data: { 'e:aa': { t: 't', s: '海', x: 99, y: 10 } } }, { id: sheet.id, ver: 1 })).item
  const late = await b.put(ab, 'collage', 'collage', { data: { 'e:bb': { t: 't', s: '風', x: 77, y: 20 } } }, { id: sheet.id, ver: 1 })
  assert.equal(late.conflict, true, '舊的版本不會直接蓋上去'); assert.equal(late.item.data['e:aa'].x, 99)
  const both = (await b.put(ab, 'collage', 'collage', { data: { 'e:bb': { t: 't', s: '風', x: 77, y: 20 } } }, { id: sheet.id, ver: late.item.ver })).item
  assert.equal(both.data['e:aa'].x, 99); assert.equal(both.data['e:bb'].x, 77); assert.ok(mine.ver < both.ver)
  assert.equal('e:aa' in (await a.put(ab, 'collage', 'collage', { data: { 'e:aa': null } }, { id: sheet.id, ver: both.ver })).item.data, false, '拿掉一樣，別樣不動')
  await a.mark(sheet.id, 'here', { e: 'e'.repeat(60) }); assert.equal((await b.one(ab, 'collage', sheet.id)).marks.find((m) => m.k === 'here').v.e.length, 60, '正在動哪一樣，對方看得到')
  await fails(a.mark(sheet.id, 'here', { e: 'x'.repeat(200) }), 'LINK_TOO_BIG'); await fails(z.mark(sheet.id, 'here', {}), 'LINK_FORBIDDEN')
  await fails(a.put(ab, 'collage', 'collage', { data: { x: 'y'.repeat(41000) } }), 'LINK_TOO_BIG')
  await b.rpc('mini_drop', { p_id: sheet.id }); const gone = await a.one(ab, 'collage', sheet.id); assert.equal(!gone || gone.gone, true)
  await b.rpc('mini_drop', { p_id: sheet.id, p_back: true }); assert.equal((await a.one(ab, 'collage', sheet.id)).data['e:bb'].x, 77)
  ok('拼貼：不同的東西合在一起、正在動哪一樣、大小、刪掉可以復原')

  // ---------- 共同週報：改過就要重新看過 ----------
  const wid = id(), first = await a.put(ab, 'weekly', 'week', { slot: '2026-W51', title: '迷路的一週', body: '從向山繞出來', data: { name: '我們的週報' } }, { id: wid })
  const twice = await b.put(ab, 'weekly', 'week', { slot: '2026-W51', title: '我也按了開始', data: { name: '別的名字' } }, { id: wid })
  assert.equal(twice.again, true); assert.equal(twice.item.title, '迷路的一週', '兩個人同時開同一期，只有一份'); assert.equal(first.item.slot, '2026-W51')
  let w = (await a.put(ab, 'weekly', 'week', { data: { ask: { by: a.id, at: 1 }, need: [a.id, b.id] } }, { id: wid, ver: 1 })).item
  assert.deepEqual(agree(w), [a.id], '送印的人自己算看過')
  await b.mark(wid, 'agree'); w = await a.one(ab, 'weekly', wid); assert.deepEqual(agree(w), [a.id, b.id].sort())
  w = (await b.put(ab, 'weekly', 'week', { data: { ['say:' + b.id]: '這一週很好' } }, { id: wid, ver: w.ver })).item
  assert.deepEqual(agree(w), [b.id], '多寫一句也算改過，另一個人要再看一次')
  w = (await a.put(ab, 'weekly', 'week', { body: '改一個字' }, { id: wid, ver: w.ver })).item; assert.deepEqual(agree(w), [a.id])
  await a.mark(wid, 'like'); assert.deepEqual(agree(await b.one(ab, 'weekly', wid)), [a.id], '按喜歡不影響')
  await fails(z.mark(wid, 'agree'), 'LINK_FORBIDDEN'); await fails(a.put(ab, 'weekly', 'week', { data: { x: 'y'.repeat(20500) } }), 'LINK_TOO_BIG')
  ok('共同週報：同一週只有一期、內容一改「看過」就只剩改的人')

  // ---------- 回憶冊：同意、版本 ----------
  const book = (await a.put(ab, 'yearbook', 'book', { title: '我們的二〇二六', data: { from: '2026-01-01', to: '2026-12-31', cover: { c: 0, l: 'label' }, 'p:aa': { t: 'give', s: '給你', z: 1024 } } })).item
  let y = (await a.put(ab, 'yearbook', 'book', { data: { ask: { by: a.id, at: 1 }, need: [a.id, b.id] } }, { id: book.id, ver: book.ver })).item
  await b.mark(book.id, 'agree'); y = await b.one(ab, 'yearbook', book.id); assert.deepEqual(agree(y), [a.id, b.id].sort(), '兩個人都看過，裝訂')
  y = (await b.put(ab, 'yearbook', 'book', { data: { 'p:aa': { t: 'give', s: '給我們', z: 1024 } } }, { id: book.id, ver: y.ver })).item; assert.deepEqual(agree(y), [b.id], '改一頁就要再問一次')
  y = (await b.put(ab, 'yearbook', 'book', { title: '換書名' }, { id: book.id, ver: y.ver })).item; assert.deepEqual(agree(y), [b.id])
  const old = (await a.rpc('mini_past', { p_id: book.id })).past; assert.ok(old.length >= 2); assert.ok(old.some((o) => o.data['p:aa'].s === '給你'), '以前的版本留著，換得回去')
  await fails(z.rpc('mini_past', { p_id: book.id }), 'LINK_FORBIDDEN'); await fails(z.mark(book.id, 'agree'), 'LINK_FORBIDDEN'); await fails(a.put(ab, 'yearbook', 'book', { data: { x: 'y'.repeat(60100) } }), 'LINK_TOO_BIG')
  assert.ok((await a.put(ab, 'yearbook', 'book', { data: Object.fromEntries(Array.from({ length: 48 }, (_, i) => ['p:' + i, { t: 'grid', z: i, h: '標題標題標題', ph: Array.from({ length: 6 }, () => ({ b: id(), w: 1200, h: 900, s: '圖說' })) }])) }, {})).item.id, '滿滿 48 個跨頁放得下')
  ok('回憶冊：都同意才算數、改了要重問、以前的版本、裝得下整本')

  // ---------- 不是好友了 ----------
  await b.rpc('unfriend', { p_friend: a.id })
  for (const [app, kind, item] of [['collage', 'collage', sheet.id], ['weekly', 'week', wid], ['yearbook', 'book', book.id]]) {
    assert.equal((await a.one(ab, app, item)).id, item, '還看得到'); await fails(a.put(ab, app, kind, { title: '改' }, { id: item, ver: 1 }), 'LINK_NOT_FRIEND'); await fails(a.put(ab, app, kind, { title: '新的' }), 'LINK_NOT_FRIEND'); await fails(a.mark(item, app === 'collage' ? 'here' : 'agree', app === 'collage' ? {} : true), 'LINK_NOT_FRIEND')
  }
  ok('不是好友了：三個都只能看')
})

// 共同畫板、共同創作在伺服器上的規則：摺起來的畫、猜的題目、蓋著寫的正文，沒打開之前連內容都不送；角色卡一改，之前的同意就重來。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const join = async (name) => {
    const p = await person(name), s = await session(p), bind = (x) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? JSON.stringify(x) : x)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => bind(args[x])))).rows[0].v }
    p.put = async (room, app, kind, item, opt = {}) => { const r = await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null }); return opt.raw ? r : r.item }
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: value === null ? null : JSON.stringify(value) })
    p.all = async (room, app) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items
    p.one = async (room, app, item) => (await p.all(room, app)).find((x) => x.id === item)
    p.now = async (item) => (await p.rpc('mini_get', { p_ids: [item] })).items[0]
    p.drop = (item) => p.rpc('mini_drop', { p_id: item })
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('安安'), b = await join('小魚'), c = await join('阿哲'), z = await join('路人'), ab = await friend(a, b); await friend(a, c); const group = (await a.call('group_create', '週五畫圖社', [b.id, c.id])).room

  // ---------- 畫布、筆畫、快照 ----------
  const sheet = await a.put(ab, 'draw', 'canvas', { title: '貓', data: { mode: 'free', La1: { n: '圖層一', o: 100, z: 1 } } })
  const two = await b.put(ab, 'draw', 'canvas', { data: { Lb2: { n: '圖層二', o: 80, z: 2 } } }, { id: sheet.id, ver: sheet.ver }); assert.deepEqual(Object.keys(two.data).sort(), ['La1', 'Lb2', 'mode'], '兩個人各加一層，不會蓋掉對方的')
  const ink = await a.put(ab, 'draw', 'ink', { parent: sheet.id, data: { s1: { t: 'pencil', l: 'a1', p: 'AAAA' } } }); await fails(b.put(ab, 'draw', 'ink', { data: { s1: null } }, { id: ink.id, ver: ink.ver }), 'LINK_FORBIDDEN'); await fails(a.put(ab, 'draw', 'ink', { parent: sheet.id, data: { s1: { p: 'x'.repeat(24000) } } }), 'LINK_TOO_BIG')
  assert.equal((await a.put(ab, 'draw', 'ink', { data: { s2: { t: 'ink', p: 'BBBB' } } }, { id: ink.id, ver: ink.ver })).data.s1.p, 'AAAA', '同一列接著加，前面的筆畫還在')
  const flat = id(), one = await a.put(ab, 'draw', 'snap', { parent: sheet.id, data: { b: 'blob-a' } }, { id: flat }), other = await b.put(ab, 'draw', 'snap', { parent: sheet.id, data: { b: 'blob-b' } }, { id: flat, raw: true }); assert.deepEqual([other.again, other.item.data.b, other.item.ver], [true, 'blob-a', one.ver], '兩個人同時做同一張快照，只會有一張'); await b.drop(ink.id); assert.equal((await a.one(ab, 'draw', ink.id))?.busy ?? 'gone', 'gone', '收進快照之後，誰都可以把舊的筆畫列清掉')
  const mine = await b.put(group, 'draw', 'canvas', { title: '小魚的' }); await fails(c.drop(mine.id), 'LINK_FORBIDDEN'); await a.drop(mine.id); ok('畫布：圖層各改各的，別人的筆畫改不了，快照只有一張，群組裡只有作者和管理者能丟')

  // ---------- 接力：摺起來的那一格 ----------
  const fold = await a.put(ab, 'draw', 'canvas', { data: { mode: 'fold', n: 2 } }), half = await a.put(ab, 'draw', 'fold', { parent: fold.id, slot: '0', data: { x: { t: 'crayon', p: 'SECRET' } } }); let seen = await b.one(ab, 'draw', half.id)
  assert.equal(seen.sealed, 'close'); assert.ok(!JSON.stringify(await b.all(ab, 'draw')).includes('SECRET') && !JSON.stringify(await b.now(half.id)).includes('SECRET'), '沒打開之前，畫了什麼不會送來'); assert.equal((await a.one(ab, 'draw', half.id)).data.x.p, 'SECRET', '自己畫的自己看得到')
  await fails(a.put(ab, 'draw', 'fold', { parent: fold.id, slot: '0', data: {} }), 'LINK_ALREADY'); await a.put(ab, 'draw', 'canvas', { state: 'done' }, { id: fold.id, ver: fold.ver }); assert.equal((await b.one(ab, 'draw', half.id)).data.x.p, 'SECRET', '打開之後兩邊都看得到'); await fails(b.put(ab, 'draw', 'fold', { parent: fold.id, slot: '1', data: {} }), 'LINK_TOO_LATE'); ok('接力：摺起來的內容不會先送出去，打開就都看得到')

  // ---------- 你畫我猜 ----------
  const game = await a.put(ab, 'draw', 'canvas', { data: { mode: 'guess', salt: 's', h: 'fingerprint' } }), word = await a.put(ab, 'draw', 'word', { parent: game.id, slot: 'w', title: '電風扇' }); assert.equal((await b.one(ab, 'draw', word.id)).sealed, 'close'); assert.ok(!JSON.stringify(await b.all(ab, 'draw')).includes('電風扇'), '題目不會先送到猜的人那裡')
  const guess = await b.put(ab, 'draw', 'guess', { parent: game.id, title: '吹風機' }); await a.mark(guess.id, 'warm'); await fails(b.mark(guess.id, 'warm'), 'LINK_FORBIDDEN'); await fails(a.put(ab, 'draw', 'guess', { title: '改別人的' }, { id: guess.id, ver: guess.ver }), 'LINK_FORBIDDEN')
  await b.put(ab, 'draw', 'canvas', { state: 'done' }, { id: game.id, ver: game.ver }); assert.equal((await b.one(ab, 'draw', word.id)).title, '電風扇', '公布之後才看得到題目'); ok('你畫我猜：題目蓋著，自己不能說自己「近了」')

  // ---------- 小說 ----------
  const novel = await a.put(group, 'cowrite', 'work', { title: '雨停之後', data: { type: 'novel', order: [a.id, b.id, c.id] } }); await fails(b.put(group, 'cowrite', 'work', { title: '改名' }, { id: novel.id, ver: novel.ver }), 'LINK_FORBIDDEN'); for (const [k, v] of [['pen', { k: 'x' }], ['pass', id()], ['out', true], ['star', true]]) await b.mark(novel.id, k, v); await fails(b.mark(novel.id, 'pass', 'x'.repeat(80)), 'LINK_'); await fails(b.mark(novel.id, 'pick', true), 'LINK_BAD')
  const p1 = await b.put(group, 'cowrite', 'part', { parent: novel.id, body: '雨是在末班車開走之後才停的。' }); await fails(a.put(group, 'cowrite', 'part', { body: '管理者也不能替別人改' }, { id: p1.id, ver: p1.ver }), 'LINK_FORBIDDEN'); await fails(c.drop(p1.id), 'LINK_FORBIDDEN'); await fails(b.put(group, 'cowrite', 'part', { parent: novel.id, body: '字'.repeat(12001) }), 'LINK_TOO_BIG')
  await c.mark(p1.id, 'like'); await c.mark(p1.id, 'pick'); assert.equal((await a.one(group, 'cowrite', p1.id)).marks.length, 2); const p2 = await b.put(group, 'cowrite', 'part', { body: '雨停了。' }, { id: p1.id, ver: p1.ver }); assert.equal(p2.marks.length, 2, '改字不會洗掉別人的喜歡')
  const shut = await a.put(group, 'cowrite', 'work', { data: { type: 'novel', blind: true } }), k = id(), leaf = await b.put(group, 'cowrite', 'leaf', { parent: shut.id, slot: k, body: '門後面是一間廚房。' }); await b.put(group, 'cowrite', 'part', { parent: shut.id, data: { blind: true, n: 8, last: '她沒有回頭。' } }, { id: k })
  assert.equal((await c.one(group, 'cowrite', leaf.id)).sealed, 'close'); assert.ok(!JSON.stringify([await c.all(group, 'cowrite'), await c.now(leaf.id)]).includes('廚房'), '蓋著寫的正文不會先送出去'); await fails(c.rpc('mini_past', { p_id: leaf.id }), 'LINK_FORBIDDEN'); await fails(c.put(group, 'cowrite', 'leaf', { body: '偷改' }, { id: leaf.id, ver: leaf.ver }), 'LINK_FORBIDDEN')
  await a.put(group, 'cowrite', 'work', { state: 'done' }, { id: shut.id, ver: shut.ver }); assert.equal((await c.one(group, 'cowrite', leaf.id)).body, '門後面是一間廚房。', '寫完打開就看得到'); ok('小說：一段只有寫的人能改，蓋著寫的正文打開之前不會送出去')

  // ---------- 設定集、角色 ----------
  const book = await a.put(ab, 'cowrite', 'work', { data: { type: 'oc', own: [a.id, b.id] } }), oc = await a.put(ab, 'cowrite', 'entry', { parent: book.id, title: '阿澈', data: { 'f:年齡': '19' } }); let t = await b.put(ab, 'cowrite', 'entry', { data: { 'f:身高': '176' } }, { id: oc.id, ver: oc.ver }); assert.deepEqual(t.data, { 'f:年齡': '19', 'f:身高': '176' }); assert.deepEqual((await b.rpc('mini_past', { p_id: oc.id })).past.map((x) => [x.editor, x.data]), [[a.id, { 'f:年齡': '19' }]], '改之前是什麼、誰寫的查得到'); const stale = await a.put(ab, 'cowrite', 'entry', { data: { 'f:年齡': '20' } }, { id: oc.id, ver: oc.ver, raw: true }); assert.equal(stale.conflict, true, '拿舊的來改會先告訴你')
  let am = await b.put(ab, 'cowrite', 'amend', { parent: oc.id, title: '年齡', data: { set: { 'f:年齡': '21' }, was: { 'f:年齡': '19' } } }); const yes = async () => (await a.one(ab, 'cowrite', am.id)).marks.filter((m) => m.k === 'agree').map((m) => m.p).sort(); assert.deepEqual(await yes(), [b.id], '提議的人自動算同意'); await a.mark(am.id, 'agree'); assert.deepEqual(await yes(), [a.id, b.id].sort())
  am = await b.now(am.id); am = await b.put(ab, 'cowrite', 'amend', { data: { set: { 'f:年齡': '99' }, was: { 'f:年齡': '19' } } }, { id: am.id, ver: am.ver }); assert.deepEqual(await yes(), [b.id], '內容一改，之前的同意不算數'); await a.mark(am.id, 'agree'); am = await a.now(am.id); await a.put(ab, 'cowrite', 'amend', { state: 'in' }, { id: am.id, ver: am.ver }); assert.deepEqual(await yes(), [a.id, b.id].sort(), '只是標成換上去了，章都還在')
  await fails(a.put(ab, 'cowrite', 'note', { parent: oc.id, body: '字'.repeat(1001) }), 'LINK_TOO_BIG'); ok('角色：兩個人都能改、改了什麼查得到，提議一改就要重新蓋章')

  // ---------- 外面的人、離開的人、封鎖的人 ----------
  for (const [x, code] of [[z, 'LINK_']]) { await fails(x.all(ab, 'cowrite'), code); await fails(x.put(ab, 'cowrite', 'part', { parent: book.id, body: '嗨' }), code); await fails(x.put(ab, 'draw', 'ink', { parent: sheet.id, data: {} }), code); await fails(x.mark(oc.id, 'like'), code); await fails(x.rpc('mini_past', { p_id: oc.id }), code); assert.deepEqual((await x.rpc('mini_get', { p_ids: [oc.id, sheet.id] })).items, []) }
  await fails(c.put(ab, 'draw', 'ink', { parent: sheet.id, data: {} }), 'LINK_'); await c.call('leave', group); await fails(c.put(group, 'cowrite', 'part', { parent: novel.id, body: '離開之後' }), 'LINK_'); await fails(c.mark(p1.id, 'like'), 'LINK_'); assert.equal((await a.one(group, 'cowrite', p1.id)).author, b.id, '離開的人和留下的人寫的都還在')
  await b.call('block', a.id); await fails(a.put(ab, 'draw', 'ink', { parent: sheet.id, data: {} }), 'LINK_'); await fails(b.put(ab, 'cowrite', 'entry', { parent: book.id, title: '新的' }), 'LINK_'); ok('不在這個聊天裡、離開了、封鎖了，都不能寫；外面的人什麼都看不到')
})

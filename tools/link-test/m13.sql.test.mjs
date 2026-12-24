// 共同坑單、觀影清單、閱讀清單在伺服器上的規則：我剪了票才看得到別人的分數、讀到那一頁才拿得到筆記、傳單只有別人能回。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  await db.query(await readFile(new URL('../../supabase/migrations/20270332_warmth_link_talk.sql', import.meta.url), 'utf8'))   // talk_open、talk_like：讀書會的筆記也走這裡
  const join = async (name) => {
    const p = await person(name), s = await session(p), bind = (x) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? JSON.stringify(x) : x)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => bind(args[x])))).rows[0].v }
    p.put = async (room, app, kind, item, opt = {}) => { const r = await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null }); return opt.raw ? r : r.item }
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) })
    p.sync = (room, app) => p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })
    p.one = async (room, app, item) => (await p.sync(room, app)).items.find((x) => x.id === item)
    p.read = async (...ids) => (await p.rpc('talk_open', { p_ids: ids })).posts
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('安安'), b = await join('小魚'), c = await join('阿哲'), z = await join('路人'), ab = await friend(a, b); await friend(a, c)
  const group = (await a.call('group_create', '週五電影社', [b.id, c.id])).room

  // ---------- 觀影清單 ----------
  const film = await a.put(ab, 'watch', 'film', { title: '東京物語', data: { y: '1953', min: 136, day: '2026-12-06', with: [a.id, b.id] } })
  assert.equal((await b.put(ab, 'watch', 'film', { data: { on: '2026-12-25' } }, { id: film.id, ver: film.ver })).data.on, '2026-12-25', '片子兩個人都能改')
  const mine = await b.put(ab, 'watch', 'review', { parent: film.id, body: '看完馬上打電話回家。', data: { r: 10, s: 'fish' } })
  let seen = await a.one(ab, 'watch', mine.id); assert.equal(seen.sealed, 'both'); assert.ok(!JSON.stringify(await a.sync(ab, 'watch')).includes('打電話') && seen.data.r === undefined, '我還沒剪票，對方的分數和短評不會送來')
  assert.ok(!JSON.stringify(await a.rpc('mini_get', { p_ids: [mine.id] })).includes('打電話')); await fails(a.rpc('mini_past', { p_id: mine.id }), 'LINK_FORBIDDEN'); await fails(a.mark(mine.id, 'like'), 'LINK_FORBIDDEN')
  const reply = await a.put(ab, 'watch', 'review', { parent: film.id, body: '最後只剩爸爸坐在那裡。', data: { r: 9 } })
  seen = await a.one(ab, 'watch', mine.id); assert.deepEqual([seen.sealed, seen.data.r, seen.body], [undefined, 10, '看完馬上打電話回家。'], '剪了就一起打開'); assert.equal((await b.one(ab, 'watch', reply.id)).data.r, 9)
  await fails(a.put(ab, 'watch', 'review', { parent: film.id, data: { r: 3 } }), 'LINK_ALREADY'); await fails(b.put(ab, 'watch', 'review', { data: { r: 1 } }, { id: reply.id, ver: reply.ver }), 'LINK_FORBIDDEN')
  await a.mark(film.id, 'seen', { d: '2026-12-06' }); await fails(a.mark(film.id, 'score', 9), 'LINK_BAD'); ok('觀影清單：分數各打各的，自己剪了票才看得到別人的；一人一張')

  // ---------- 共同坑單 ----------
  const work = await a.put(group, 'library', 'work', { title: '葬送的芙莉蓮', data: { kind: 'anime', total: 28 } }), log = Array.from({ length: 110 }, (_, i) => (2300 + i).toString(36) + ':' + (1000 + i)).join(',')
  await a.mark(work.id, 'mine', { s: 'doing', p: 1109, r: 9, d: '2026-12-23', h: log }); await b.mark(work.id, 'mine', { s: 'done', p: 28 }); await c.mark(work.id, 'want')
  assert.deepEqual((await c.one(group, 'library', work.id)).marks.map((m) => [m.p, m.k]).sort(), [[a.id, 'mine'], [b.id, 'mine'], [c.id, 'want']].sort(), '每個人的進度各記各的，一百一十筆紀錄放得下'); await fails(a.mark(work.id, 'mine', { h: 'x'.repeat(2000) }), 'LINK_TOO_BIG')
  const pitch = await b.put(group, 'library', 'pitch', { title: '蟲師', body: '每一集都像在山裡走一晚。', data: { warn: ['慢熱'], to: [a.id] } })
  await fails(b.mark(pitch.id, 'take', { a: 'in' }), 'LINK_FORBIDDEN'); await a.mark(pitch.id, 'take', { a: 'in', done: '2026-12-23', r: 9, say: '海邊那一集我看了三遍。' }); await fails(c.put(group, 'library', 'pitch', { body: '亂改' }, { id: pitch.id, ver: pitch.ver }), 'LINK_FORBIDDEN')
  assert.equal((await b.one(group, 'library', pitch.id)).marks[0].v.say, '海邊那一集我看了三遍。'); ok('共同坑單：進度各記各的；傳單只有寫的人能改，自己不能收下自己的')

  // ---------- 閱讀清單 ----------
  const book = await a.put(group, 'books', 'book', { title: '百年孤寂', data: { by: '馬奎斯', pages: 417 } }), note = (p, page, body, parent = book.id, data = { t: 'talk', p: page }) => p.put(group, 'books', 'note', { parent, pos: page, slot: id(), body, data })
  await a.mark(book.id, 'page', { p: 187, see: 187 }); await b.mark(book.id, 'page', { p: 87, see: 87 })
  const n187 = await note(a, 187, '奧雷里亞諾又開始做小金魚了', book.id, { t: 'quote', p: 187, pic: id() }), n42 = await note(a, 42, '多年以後，面對行刑隊'), end = await note(a, 99998, '讀完整本再聊')
  const box = await b.sync(group, 'books'); assert.ok(!/小金魚|行刑隊|整本/.test(JSON.stringify(box)), '同步只說第幾頁、誰寫的')
  assert.deepEqual(box.items.filter((x) => x.kind === 'note').map((x) => [x.pos, x.sealed, x.author === a.id]).sort((x, y) => x[0] - y[0]), [[42, 'close', true], [187, 'close', true], [99998, 'close', true]])
  assert.deepEqual((await b.read(n187.id, n42.id, end.id)).map((x) => x.body), ['多年以後，面對行刑隊'], '讀到 87 頁：42 頁的打得開，187 頁的不行'); assert.deepEqual(await c.read(n42.id), [], '還沒開始讀的人什麼都打不開'); assert.deepEqual(await z.read(n42.id), [], '不在聊天室的人讀不到')
  await fails(b.rpc('talk_like', { p_id: n187.id, p_value: 'heart' }), 'LINK_NOT_FOUND'); await fails(b.mark(n187.id, 'like'), 'LINK_FORBIDDEN'); assert.deepEqual((await b.rpc('talk_like', { p_id: n42.id, p_value: 'heart' })).posts[0].marks.map((m) => [m.p, m.v]), [[b.id, 'heart']])
  const early = await note(b, 1, '我也喜歡這句', n187.id); await a.mark(book.id, 'page', { p: 100, see: 100 }); assert.deepEqual(await a.read(early.id), [], '回覆至少跟著它回的那一則：偷寫成第 1 頁也沒用'); assert.equal((await a.read(n187.id)).length, 1, '自己寫的一直看得到')
  await b.mark(book.id, 'page', { p: 90, see: 99999 }); assert.equal((await b.read(n187.id, end.id)).length, 2, '自己決定全部打開'); await b.mark(book.id, 'page', { p: 90, see: 'all' }); assert.deepEqual(await b.read(n42.id), [], '進度寫壞了當作還沒讀'); await b.mark(book.id, 'page', { p: 200, see: 200 }); assert.equal((await b.read(n187.id))[0].data.t, 'quote')
  await b.mark(book.id, 'score', { r: 9, say: '名字記不住沒關係。' }); await fails(b.put(group, 'books', 'note', { body: '改' }, { id: n42.id, ver: n42.ver }), 'LINK_FORBIDDEN')
  await b.call('block', a.id); assert.deepEqual(await b.read(n42.id), [], '封鎖的人寫的不送'); ok('閱讀清單：筆記照讀到第幾頁打開，內容、照片編號都不會先送到還沒讀到的裝置')
})

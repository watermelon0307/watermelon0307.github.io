// 默契問答、共同畫板、共同創作的規則：沒答完拿不到對方的答案、交了不能改、同一批筆畫不會畫兩次、離開的人拿不到新的鑰匙。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !(x === 'p_ids') ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.put = (room, app, kind, item, opt = {}) => p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })
    p.sync = (room, app = null, since = 0) => p.rpc('mini', { p_room: room, p_app: app, p_since: since })
    p.one = async (room, app, item) => (await p.sync(room, app)).items.find((x) => x.id === item)
    p.draw = (canvas, o = {}) => p.rpc('draw', { p_canvas: canvas, p_since: o.since ?? 0, p_batch: o.batch ?? (o.ops ? id() : null), p_ops: o.ops ?? null, p_here: o.here ?? null })
    p.pulse = async () => Number((await run('select rev from warmth_friend_pulse where pid = $1', p.id))[0]?.rev ?? 0)
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c)
  const group = (await a.call('group_create', '同好會', [b.id, c.id])).room

  // ---------- 默契問答：題目 ----------
  const q = [{ k: 'ab', t: '海還是山', o: ['海', '山'] }, { k: 'pick', t: '早餐', o: ['蛋餅', '飯糰', '不吃'] }, { k: 'text', t: '最近常聽的歌' }, { k: 'guess', t: '下雨天', o: ['出門', '在家'] }]
  for (const bad of [[], [{ k: 'ab', t: '少一個', o: ['一'] }], [{ k: 'pick', t: '', o: ['一', '二'] }], [{ k: 'text', t: '多了選項', o: ['一'] }], [{ k: 'x', t: '沒有這種題' }], Array(21).fill(q[2])])
    await fails(a.put(ab, 'tacit', 'round', { title: '一輪', data: { q: bad } }), 'LINK_BAD')
  const round = (await a.put(ab, 'tacit', 'round', { title: '日常', data: { q, deck: 'day' } })).item
  assert.deepEqual((await b.one(ab, 'tacit', round.id)).data.q, q)
  ok('題目寫不完整就開不了一輪')

  // ---------- 默契問答：沒答完拿不到 ----------
  const mine = { a: [0, 2, '夜に駆ける', 1], g: [null, null, null, 0] }
  await fails(a.put(ab, 'tacit', 'answer', { parent: round.id, data: { a: [0, 2, '歌'] } }), 'LINK_BAD')
  await fails(a.put(ab, 'tacit', 'answer', { parent: round.id, data: { a: [0, 3, '歌', 1], g: mine.g } }), 'LINK_BAD')
  await fails(a.put(ab, 'tacit', 'answer', { parent: round.id, data: { a: [0, 1, '  ', 1], g: mine.g } }), 'LINK_BAD')
  await fails(a.put(ab, 'tacit', 'answer', { parent: round.id, data: { a: [0, 1, '歌', 1] } }), 'LINK_BAD')
  const one = (await a.put(ab, 'tacit', 'answer', { parent: round.id, data: mine })).item
  for (const look of [await b.one(ab, 'tacit', one.id), (await b.rpc('mini_get', { p_ids: [one.id] })).items[0]]) {
    assert.equal(look.sealed, 'both'); assert.ok(!JSON.stringify(look).includes('夜に'), '還沒作答，伺服器不給內容'); assert.deepEqual(look.data, {})
  }
  await fails(b.rpc('mini_past', { p_id: one.id }), 'LINK_FORBIDDEN')
  await fails(b.put(ab, 'tacit', 'answer', { parent: round.id, data: { a: [null, null, null, null] } }), 'LINK_BAD')
  await fails(b.put(ab, 'tacit', 'answer', { parent: round.id, data: { a: [null, null, null, 0], g: [null, null, null, 0] } }), 'LINK_BAD')
  await fails(b.put(ab, 'tacit', 'answer', { parent: round.id, slot: 'x', data: { a: [0, 0, '歌', 0], g: [null, null, null, 0] } }), 'LINK_BAD')
  assert.equal((await b.one(ab, 'tacit', one.id)).sealed, 'both', '空白交卷換不到對方的答案')
  let since = (await a.sync(ab, 'tacit')).rev
  const two = (await b.put(ab, 'tacit', 'answer', { parent: round.id, data: { a: [0, null, '踊り子', 0], g: [null, null, null, 1] } })).item
  assert.deepEqual((await b.one(ab, 'tacit', one.id)).data, mine)
  assert.equal((await a.sync(ab, 'tacit', since)).items.find((x) => x.id === two.id).data.a[2], '踊り子', '先交的人也會收到')
  ok('兩個人都答完才打開；空白、少一題、選項超出範圍都不算')

  // ---------- 默契問答：交了就不能改 ----------
  await fails(b.put(ab, 'tacit', 'answer', { data: { a: [1, 0, '改了', 0] } }, { id: two.id, ver: 1 }), 'LINK_TOO_LATE')
  await fails(b.put(ab, 'tacit', 'answer', { data: { g: [null, null, null, 0] } }, { id: two.id, ver: 1 }), 'LINK_TOO_LATE')
  assert.deepEqual((await b.put(ab, 'tacit', 'answer', { data: { say: { 0: '下次去看海' } } }, { id: two.id, ver: 1 })).item.data.say, { 0: '下次去看海' })
  await fails(a.put(ab, 'tacit', 'round', { data: { q: q.slice(0, 2) } }, { id: round.id, ver: 1 }), 'LINK_TOO_LATE')
  await b.rpc('mini_drop', { p_id: two.id })
  await fails(b.put(ab, 'tacit', 'answer', { parent: round.id, data: { a: [0, 2, '抄你的', 1], g: mine.g } }), 'LINK_ALREADY')
  await b.rpc('mini_drop', { p_id: two.id, p_back: true })
  assert.equal((await a.one(ab, 'tacit', two.id)).data.a[2], '踊り子')
  ok('翻開之後不能改答案，也不能刪掉重交；可以就某一題留一句')

  const big = (await c.put(group, 'tacit', 'round', { title: '一起', data: { q: q.slice(0, 1) } })).item
  await c.put(group, 'tacit', 'answer', { parent: big.id, data: { a: [0] } })
  await a.put(group, 'tacit', 'answer', { parent: big.id, data: { a: [1] } })
  assert.equal((await a.sync(group, 'tacit')).items.filter((x) => x.kind === 'answer' && !x.sealed).length, 2)
  assert.equal((await b.sync(group, 'tacit')).items.filter((x) => x.kind === 'answer' && x.sealed === 'both').length, 2)
  ok('群組裡：自己答完就看得到其他答完的人，還沒答的人看不到')

  // ---------- 畫板 ----------
  const pts = Buffer.alloc(24, 7).toString('base64'), stroke = (n = 1, x = {}) => ({ k: 's', i: 'stroke' + String(n).padStart(4, '0'), l: 0, b: 'ink', c: '#27313d', w: 6, p: pts, ...x })
  await fails(a.put(ab, 'draw', 'canvas', { title: '太大', data: { w: 4096, h: 4096 } }), 'LINK_BAD')
  await fails(a.put(ab, 'draw', 'canvas', { title: '沒有大小' }), 'LINK_BAD')
  const sheet = (await a.put(ab, 'draw', 'canvas', { title: '海邊', data: { w: 1536, h: 2048 } })).item
  await fails(b.put(ab, 'draw', 'canvas', { data: { w: 2048 } }, { id: sheet.id, ver: 1 }), 'LINK_BAD')
  await fails(z.draw(sheet.id), 'LINK_NOT_FOUND'); await fails(a.draw(id()), 'LINK_NOT_FOUND')
  const batch = id(), first = await a.draw(sheet.id, { batch, ops: [stroke(1), stroke(2)] })
  assert.equal(first.mine, 1); assert.equal((await a.draw(sheet.id, { batch, ops: [stroke(1), stroke(2)] })).mine, 1)
  let r = await b.draw(sheet.id)
  assert.equal(r.rows.length, 1); assert.deepEqual([r.rows[0][0], r.rows[0][1], r.rows[0][3].length], [1, a.id, 2]); assert.equal(r.top, 1)
  await b.draw(sheet.id, { ops: [stroke(3, { b: 'eraser' }), { k: 'u', x: ['stroke0003'] }] })
  r = await a.draw(sheet.id, { since: 1 })
  assert.deepEqual(r.rows.map((x) => [x[0], x[1], x[3].map((o) => o.k)]), [[2, b.id, ['s', 'u']]])
  assert.equal((await a.draw(sheet.id, { since: 2 })).rows.length, 0)
  ok('筆畫照伺服器的順序；同一批重送只算一次；只拿新的')

  for (const bad of [{ k: 's' }, stroke(4, { c: 'red' }), stroke(4, { b: 'oil' }), stroke(4, { l: 3 }), stroke(4, { w: 9999 }), stroke(4, { p: '<b>' }), stroke(4, { evil: 1 }), stroke(4, { i: 'x' }), { k: 'u', x: [] }, { k: 'u', x: ['<img>'] }, { k: 'f', i: 'fill0001', l: 1, p: pts }, 'x', null])
    await fails(a.draw(sheet.id, { ops: [bad] }), 'LINK_BAD')
  const word = (x = {}) => ({ k: 't', i: 'word0001', l: 2, b: 'say', c: '#1d2430', t: '要不要下去走走', x: 200, y: 300, w: 40, ...x })
  await a.draw(sheet.id, { ops: [word()] }); await fails(a.draw(sheet.id, { ops: [word({ t: '' })] }), 'LINK_BAD'); await fails(a.draw(sheet.id, { ops: [word({ t: '字'.repeat(81) })] }), 'LINK_BAD'); await fails(a.draw(sheet.id, { ops: [word({ b: 'star' })] }), 'LINK_BAD')
  await fails(a.draw(sheet.id, { ops: [] }), 'LINK_BAD'); await fails(a.draw(sheet.id, { ops: Array(81).fill(stroke(5)) }), 'LINK_BAD')
  await fails(a.draw(sheet.id, { ops: [stroke(5, { p: 'A'.repeat(24000) })] }), 'LINK_TOO_BIG')
  assert.equal((await a.draw(sheet.id, { ops: [{ k: 'f', i: 'fill0001', l: 1, c: '#aabbcc', o: 0.5, p: pts }, { k: 'c', i: 'clear001', l: null }] })).mine, 4)
  const gs = (await c.put(group, 'draw', 'canvas', { title: '群畫', data: { w: 1024, h: 1024 } })).item
  await fails(b.draw(gs.id, { ops: [{ k: 'c', i: 'clear002' }] }), 'LINK_FORBIDDEN')
  await a.draw(gs.id, { ops: [{ k: 'c', i: 'clear003' }] }); await c.draw(gs.id, { ops: [{ k: 'c', i: 'clear004', l: 2 }] })
  ok('不認得的筆、顏色、欄位、太長的一批都不收；整張清掉只有開紙的人或管理者')

  // ---------- 在場、叫醒 ----------
  let pb = await b.pulse()
  await a.draw(sheet.id, { ops: [stroke(6)] }); assert.equal(await b.pulse(), pb, '沒在看的人不會被吵')
  await b.draw(sheet.id, { here: { cast: false } }); pb = await b.pulse()
  r = await a.draw(sheet.id, { here: { cast: true } }); assert.deepEqual(r.here.map((x) => x.p), [b.id])
  assert.ok(await b.pulse() > pb, '有人來了要知道'); pb = await b.pulse()
  await a.draw(sheet.id, { ops: [stroke(7)], here: { cast: true } }); assert.equal(await b.pulse(), pb + 1)
  await a.draw(sheet.id, { here: { cast: false, live: { b: 'ink', p: pts } } })
  assert.deepEqual((await b.draw(sheet.id, { here: { cast: false } })).here[0].live, { b: 'ink', p: pts })
  await b.draw(sheet.id, { here: { cast: true } }); pb = await b.pulse()
  await a.draw(sheet.id, { ops: [stroke(8)], here: { cast: true } }); assert.equal(await b.pulse(), pb, '連得上即時頻道的人不用再叫一次')
  await a.draw(sheet.id, { here: { bye: true } }); assert.equal((await b.draw(sheet.id)).here.length, 0)
  await db.query('update warmth_draw_here set hits = 900 where pid = $1', [b.id]); await fails(b.draw(sheet.id, { here: {} }), 'LINK_RATE')
  await db.query('update warmth_draw_here set hits = 0 where pid = $1', [b.id])
  ok('只叫醒也在這張紙前面、又連不上即時頻道的人；離開就不在名單上')

  // ---------- 鑰匙 ----------
  const k1 = (await a.draw(gs.id)).cast, k2 = (await b.draw(gs.id)).cast
  assert.match(k1.t, /^wd-[0-9a-f]{40}$/); assert.match(k1.k, /^[0-9a-f]{64}$/); assert.deepEqual(k1, k2); assert.notDeepEqual(k1, (await a.draw(sheet.id)).cast)
  await b.call('leave', group)
  await fails(b.draw(gs.id), 'LINK_NOT_FOUND')
  const k3 = (await a.draw(gs.id)).cast; assert.notEqual(k3.t, k1.t); assert.notEqual(k3.k, k1.k)
  ok('即時頻道的鑰匙只給進得來的人；有人離開就換一把')

  // ---------- 封鎖、解除好友、註銷 ----------
  await c.draw(gs.id, { ops: [stroke(9)] })
  await a.call('block', c.id)
  r = await a.draw(gs.id); assert.ok(!r.rows.some((x) => x[1] === c.id)); assert.equal(r.n, r.top, '看不到的也要往前推，不會一直重抓')
  await a.call('unfriend', b.id)
  await fails(a.draw(sheet.id), 'LINK_NOT_FOUND')
  r = await b.draw(sheet.id, { here: { cast: true } }); assert.equal(r.ok, false); assert.equal(r.cast, undefined); assert.ok(r.rows.length > 0, '還能看以前一起畫的')
  await fails(b.draw(sheet.id, { ops: [stroke(10)] }), 'LINK_NOT_FRIEND')
  ok('封鎖的人的筆畫看不到；不是好友之後只能看，也拿不到鑰匙')

  // ---------- 共同創作 ----------
  await a.call('unblock', c.id); await friend(a, c)
  const g2 = (await c.call('group_create', '寫作組', [a.id])).room
  await fails(c.put(g2, 'cowrite', 'work', { title: '沒有種類' }), 'LINK_BAD')
  const story = (await c.put(g2, 'cowrite', 'work', { title: '雨停之前', body: '開場', data: { t: 'story', max: 20, order: 'turn', who: [c.id, a.id] } })).item
  await fails(a.put(g2, 'cowrite', 'part', { body: '沒有作品' }), 'LINK_BAD')
  await fails(a.put(g2, 'cowrite', 'part', { parent: story.id, body: ' ' }), 'LINK_BAD')
  await fails(a.put(g2, 'cowrite', 'part', { parent: story.id, body: '字'.repeat(21) }), 'LINK_TOO_BIG')
  const p1 = (await a.put(g2, 'cowrite', 'part', { parent: story.id, body: '字 '.repeat(20) })).item
  await fails(c.put(g2, 'cowrite', 'part', { parent: story.id, body: '接錯地方', data: { prev: id() } }), 'LINK_BAD')
  const p2 = (await c.put(g2, 'cowrite', 'part', { parent: story.id, body: '接下去', data: { prev: p1.id } })).item
  await fails(c.put(g2, 'cowrite', 'part', { parent: story.id, body: '還沒輪到', data: { prev: p2.id } }), 'LINK_TOO_SOON')
  await c.put(g2, 'cowrite', 'part', { parent: story.id, body: '另一種寫法', data: { prev: p1.id } })
  await fails(c.put(g2, 'cowrite', 'part', { data: { prev: null } }, { id: p2.id, ver: 1 }), 'LINK_BAD')
  await fails(a.put(g2, 'cowrite', 'part', { body: '改別人的' }, { id: p2.id, ver: 1 }), 'LINK_FORBIDDEN')
  await c.put(g2, 'cowrite', 'part', { body: '改過的一段' }, { id: p2.id, ver: 1 })
  assert.deepEqual((await a.rpc('mini_past', { p_id: p2.id })).past.map((x) => x.body), ['接下去'], '舊版本留著')
  ok('接力小說：約定的字數、接在哪一段、只能改自己寫的，都由伺服器判斷')

  const g3 = (await a.call('group_create', '同人', [c.id])).room
  const novel = (await a.put(g3, 'cowrite', 'work', { title: '群裡的小說', data: { t: 'story' } })).item, oc = (await a.put(g3, 'cowrite', 'work', { title: '未命名角色', data: { t: 'oc' } })).item
  await fails(c.put(g3, 'cowrite', 'work', { title: '搶改書名' }, { id: novel.id, ver: 1 }), 'LINK_FORBIDDEN')
  assert.equal((await c.put(g3, 'cowrite', 'work', { data: { turn: c.id } }, { id: novel.id, ver: 1 })).item.data.turn, c.id)
  assert.equal((await c.put(g3, 'cowrite', 'work', { title: '澪', data: { age: '17' } }, { id: oc.id, ver: 1 })).item.title, '澪')
  const mind = (await a.put(g3, 'cowrite', 'part', { parent: oc.id, title: '雨天', body: '撿到一把傘', data: { at: 'tale' } })).item
  assert.equal((await c.put(g3, 'cowrite', 'part', { body: '撿到兩把傘' }, { id: mind.id, ver: 1 })).item.body, '撿到兩把傘')
  const manga = (await a.put(g3, 'cowrite', 'work', { title: '四格', data: { t: 'comic' } })).item, leaf = (await c.put(g3, 'draw', 'canvas', { title: '', data: { w: 1500, h: 2130, frame: 'four', work: manga.id } })).item
  await fails(a.put(g3, 'cowrite', 'part', { parent: manga.id }), 'LINK_BAD')
  await fails(a.put(g3, 'cowrite', 'part', { parent: manga.id, data: { canvas: id() } }), 'LINK_BAD')
  const page = (await c.put(g3, 'cowrite', 'part', { parent: manga.id, data: { canvas: leaf.id } })).item
  assert.equal((await a.put(g3, 'cowrite', 'part', { body: '第一格：下雨了' }, { id: page.id, ver: 1 })).item.body, '第一格：下雨了')
  const away = (await a.put(g2, 'draw', 'canvas', { title: '別的聊天室', data: { w: 1024, h: 1024 } })).item
  await fails(a.put(g3, 'cowrite', 'part', { parent: manga.id, data: { canvas: away.id } }), 'LINK_BAD')
  ok('漫畫的一頁要連到同一個聊天室的畫板；設定稿的小故事、漫畫的分鏡大家都能改')
  await a.put(g3, 'cowrite', 'work', { state: 'done' }, { id: novel.id, ver: 2 })
  await fails(c.put(g3, 'cowrite', 'part', { parent: novel.id, body: '再寫一段' }), 'LINK_TOO_LATE')
  const relay = (await a.put(g3, 'cowrite', 'work', { title: '輪流', data: { t: 'story', order: 'turn', who: [a.id, c.id] } })).item, r1 = (await a.put(g3, 'cowrite', 'part', { parent: relay.id, body: '第一段' })).item
  await fails(a.put(g3, 'cowrite', 'part', { parent: relay.id, body: '搶著寫', data: { prev: r1.id } }), 'LINK_TOO_SOON')
  await c.put(g3, 'cowrite', 'work', { data: { turn: { at: r1.id, p: a.id } } }, { id: relay.id, ver: 1 }); await a.put(g3, 'cowrite', 'part', { parent: relay.id, body: '他讓我寫', data: { prev: r1.id } })
  await fails(c.put(g3, 'cowrite', 'work', { data: { turn: { at: id(), p: c.id } } }, { id: relay.id, ver: 2 }), 'LINK_FORBIDDEN')
  ok('輪流：沒輪到寫不了；正輪到的人可以讓給別人，其他人不能自己換')
  const den = (await c.put(g3, 'cowrite', 'studio', { title: '某部作品', body: '二創，與原作無關', data: { warn: ['劇透'] } })).item
  await a.rpc('mini_mark', { p_id: den.id, p_kind: 'read', p_value: true })
  const d2 = await join('新人'); await friend(d2, a); await a.call('invite', g3, [d2.id])
  await fails(d2.put(g3, 'cowrite', 'studio', { body: '改規則' }, { id: den.id, ver: 1 }), 'LINK_FORBIDDEN')
  ok('設定稿大家都能補；小說的設定、創作室的規則只有開的人或管理者能改；完結就不能再接')

  const keep = (await c.put(g3, 'draw', 'canvas', { title: '一起畫的', data: { w: 1024, h: 1024 } })).item, solo = (await c.put(g3, 'draw', 'canvas', { title: '自己畫的', data: { w: 1024, h: 1024 } })).item
  await c.draw(keep.id, { ops: [stroke(1)] }); await a.draw(keep.id, { ops: [stroke(2)] }); await c.draw(solo.id, { ops: [stroke(3)] })
  await c.put(g3, 'cowrite', 'part', { parent: oc.id, body: '怕貓', data: { at: 'mind' } })
  const box = (await run('select public.warmth_link__export_draw($1) v', c.id))[0].v
  assert.ok(box.drawings.some((x) => x.title === '自己畫的' && x.ops[0][0].i === 'stroke0003')); assert.ok(!JSON.stringify(box).includes('stroke0002'), '只匯出自己畫的')
  await db.query('delete from warmth_link_profiles where id = $1', [c.id])
  const left = (await a.sync(g3, 'draw')).items.map((x) => [x.title, x.author ?? null])
  assert.deepEqual(left, [['一起畫的', null]], '別人也畫過的紙留著，只拿掉名字')
  assert.deepEqual((await a.draw(keep.id)).rows.map((x) => x[1]), [null, a.id])
  assert.equal((await run('select count(*)::int n from warmth_draw_ink where canvas = $1', solo.id))[0].n, 0)
  ok('註銷：自己的畫帶走，一起畫的留給別人；匯出只有自己的筆畫')

  // ---------- 很多筆 ----------
  const long = (await a.put(g3, 'draw', 'canvas', { title: '很多', data: { w: 1024, h: 1024 } })).item
  await a.draw(long.id, { ops: [stroke(1)] })
  await db.query(`insert into warmth_draw_ink(canvas, n, batch, author, ops) select $1, g, gen_random_uuid(), $2, jsonb_build_array(jsonb_build_object('k','s','i','many'||lpad(g::text,6,'0'),'l',0,'b','ink','c','#000000','w',4,'p',repeat('A',900))) from generate_series(2, 4000) g`, [long.id, a.id])
  await db.query('update warmth_draw_sheets set n = 4000, strokes = 4000 where canvas = $1', [long.id])
  let from = 0, got = 0, pages = 0; for (; pages < 20; pages++) { r = await d2.draw(long.id, { since: from }); got += r.rows.length; assert.ok(JSON.stringify(r).length < 1600000); from = r.n; if (r.n >= r.top) break }
  assert.equal(got, 4000)
  await db.query('update warmth_draw_sheets set strokes = 30000 where canvas = $1', [long.id]); await fails(a.draw(long.id, { ops: [stroke(2)] }), 'LINK_LIMIT')
  ok('幾千筆分頁拿得完，一頁不超過一點六 MB；滿了會說')

  const open_ = await run(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated',p.oid,'execute')`)
  assert.deepEqual(open_, [])
  const tables = await run(`select c.relname from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname like 'warmth\\_draw\\_%' and (not c.relrowsecurity or has_table_privilege('authenticated',c.oid,'select'))`)
  assert.deepEqual(tables, [])
  ok('資料表與內部函式不能直接用')
})

await withRoomDatabase('20270424_warmth_link_mini_create.sql', async ({ load }) => { await load(); await load(); ok('同一個 migration 跑兩次也沒事') })

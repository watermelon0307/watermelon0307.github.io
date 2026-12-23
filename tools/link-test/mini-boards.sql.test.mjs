// 共享資料庫、參考板、專案管理的規則：一次很多個（匯入、整理、搬欄）、在場標記、誰進得來。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270419_warmth_link_mini_boards.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const val = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.put = (room, app, kind, item, opt = {}) => p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })
    p.many = (room, app, ops) => p.rpc('mini_many', { p_room: room, p_app: app, p_ops: ops })
    p.here = (item, value = {}) => p.rpc('mini_here', { p_item: item, p_value: value })
    p.sync = (room, app, since = 0) => p.rpc('mini', { p_room: room, p_app: app, p_since: since })
    return p
  }
  const pal = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await pal(a, b); await pal(a, c)
  const group = (await a.call('group_create', '日系同好', [b.id, c.id])).room

  // ---------- 一次很多個 ----------
  const sheet = (await a.put(ab, 'table', 'sheet', { title: '旅行預算', data: { c_t: { n: '項目', t: 'text', o: 0 } } })).item
  const rows = Array.from({ length: 300 }, (_, i) => ({ id: id(), kind: 'row', item: { title: '第 ' + i + ' 筆', parent: sheet.id, pos: i, data: { n: i } } }))
  const r = await a.many(ab, 'table', rows)
  assert.equal(r.items.length, 300); assert.ok(r.items.every((x) => x.ver === 1 && x.rev === r.rev))
  assert.equal((await a.many(ab, 'table', rows)).items.length, 300, '同一批重送不會變兩份')
  const got = await b.sync(ab, 'table'); assert.equal(got.items.filter((x) => x.kind === 'row').length, 300)
  // 兩個人同時改不同格，都留下
  await b.put(ab, 'table', 'row', { data: { who: 'b' } }, { id: rows[0].id, ver: 1 })
  const both = await a.many(ab, 'table', [{ id: rows[0].id, item: { data: { n: 999, gone: null } } }, { id: rows[1].id, drop: true }])
  assert.deepEqual(both.items.find((x) => x.id === rows[0].id).data, { n: 999, who: 'b' })
  assert.equal(both.items.find((x) => x.id === rows[1].id).gone, true)
  await b.rpc('mini_drop', { p_id: rows[1].id, p_back: true })
  assert.equal((await b.sync(ab, 'table')).items.find((x) => x.id === rows[1].id).title, '第 1 筆')
  // 一個不對，整批都不算
  const good = { id: id(), kind: 'row', item: { title: '好的', parent: sheet.id } }
  await fails(a.many(ab, 'table', [good, { id: id(), kind: 'row', item: { title: '壞的', parent: id() } }]), 'LINK_GONE')
  await fails(a.many(ab, 'table', [good, { id: id(), kind: 'nope', item: {} }]), 'LINK_BAD')
  await fails(a.many(ab, 'table', [good, { id: '不是編號', kind: 'row', item: {} }]), 'LINK_BAD')
  await fails(a.many(ab, 'table', [good, { id: id(), kind: 'row', item: { data: { x: 'y'.repeat(12100) } } }]), 'LINK_TOO_BIG')
  assert.ok(!(await a.sync(ab, 'table')).items.some((x) => x.id === good.id), '整批一起成功或一起失敗')
  await fails(a.many(ab, 'table', []), 'LINK_BAD')
  await fails(a.many(ab, 'table', Array.from({ length: 401 }, () => ({ id: id(), kind: 'row', item: {} }))), 'LINK_TOO_BIG')
  await fails(a.many(ab, 'table', [{ id: sheet.id, item: { title: '改表格' } }]), 'LINK_BAD')
  await fails(a.many(ab, 'table', [{ id: id(), item: { title: '沒有這個' } }]), 'LINK_GONE')
  ok('一次新增、修改、刪除很多個：整批一起算、重送不重複、別人改的別格還在')

  // ---------- 誰進得來 ----------
  await fails(z.many(ab, 'table', [good]), 'LINK_FORBIDDEN')
  await fails(a.many(group, 'table', [{ id: rows[0].id, item: { title: '搬家' } }]), 'LINK_FORBIDDEN')
  await fails(a.many(ab, 'board', [{ id: rows[0].id, item: { title: '換成別的小程式' } }]), 'LINK_FORBIDDEN')
  await fails(a.many(ab, 'tacit', [{ id: id(), kind: 'answer', item: { body: '偷看' } }]), 'LINK_BAD')
  await fails(a.many(ab, 'memory', [{ id: id(), kind: 'memory', item: { title: '跳過同意' } }]), 'LINK_BAD')
  await fails(a.many(group, 'project', [{ id: id(), kind: 'card', item: { duty: z.id } }]), 'LINK_BAD')
  const log = (await b.put(group, 'project', 'log', { body: '今天畫完線稿' })).item
  await fails(c.many(group, 'project', [{ id: log.id, item: { body: '改別人的' } }]), 'LINK_FORBIDDEN')
  await fails(c.many(group, 'project', [{ id: log.id, drop: true }]), 'LINK_FORBIDDEN')
  assert.equal((await a.many(group, 'project', [{ id: log.id, drop: true }])).items[0].gone, true, '群主可以刪')
  ok('不是成員、別的聊天室、要一起打開或要同意的內容、別人的進度，都不能用整批的方式繞過去')

  // ---------- 在場 ----------
  const wall = (await a.put(group, 'board', 'board', { title: '參考' })).item, pulse = async (p) => +(await val('select rev v from public.warmth_friend_pulse where pid = $1', p.id))
  await a.here(wall.id); let [pb, pc] = [await pulse(b), await pulse(c)]
  assert.equal((await b.here(wall.id)).n, 2); [pb, pc] = [await pulse(b), await pulse(c)]
  await a.here(wall.id, { pins: [[id(), 10, 20]] })
  assert.equal(await pulse(b), pb + 1, '也在看的人會知道'); assert.equal(await pulse(c), pc, '沒在看的人不會被吵醒')
  const rev = (await b.sync(group, 'board')).rev; await b.here(wall.id); assert.equal((await b.sync(group, 'board')).rev, rev, '沒變就不算一次變更')
  assert.deepEqual((await b.sync(group, 'board')).items.find((x) => x.id === wall.id).marks.map((m) => [m.p, m.k]).sort(), [[a.id, 'here'], [b.id, 'here']].sort())
  await a.here(wall.id, null); assert.deepEqual((await b.sync(group, 'board')).items.find((x) => x.id === wall.id).marks.map((m) => m.p), [b.id])
  await db.query(`update public.warmth_mini_marks set at = now() - interval '20 minutes' where item = $1`, [wall.id])
  await c.here(wall.id); assert.equal(+(await val(`select count(*) v from public.warmth_mini_marks where item = $1`, wall.id)), 1, '離開很久的會清掉')
  await fails(z.here(wall.id), 'LINK_FORBIDDEN'); await fails(a.here(wall.id, { x: 'y'.repeat(2100) }), 'LINK_TOO_BIG'); await fails(a.here(log.id), 'LINK_GONE')
  await fails(a.here((await a.put(group, 'board', 'pin', { parent: wall.id })).item.id), 'LINK_BAD')
  ok('在場與拖曳：只叫醒也在看的人，沒變不吵，離開就清掉')

  // ---------- 專案 ----------
  const pj = (await a.put(group, 'project', 'project', { title: '短篇集', data: { l_1: { n: '大綱', o: 1 } } })).item
  const card = (await b.put(group, 'project', 'card', { title: '第一章', parent: pj.id, state: '1', duty: c.id })).item
  await c.put(group, 'project', 'stone', { title: '初稿', parent: pj.id, due: '2027-02-01T00:00:00Z' }); await c.put(group, 'project', 'doc', { title: '設定集', parent: pj.id, data: { app: 'notes' } })
  await b.put(group, 'project', 'log', { body: '留言', parent: card.id })
  await fails(b.rpc('mini_drop', { p_id: pj.id }), 'LINK_FORBIDDEN')
  await a.rpc('mini_drop', { p_id: pj.id })
  assert.equal((await c.sync(group, 'project')).items.filter((x) => !x.gone && x.id !== log.id).length, 0, '刪掉專案，底下的卡片、里程碑、文件、留言一起收起來')
  ok('專案底下的里程碑與文件')

  // ---------- 不再是好友 ----------
  await a.call('unfriend', b.id)
  await fails(a.many(ab, 'table', [{ id: rows[0].id, item: { data: { n: 1 } } }]), 'LINK_FORBIDDEN')   // 解除的那一方已經不在聊天裡
  await fails(b.many(ab, 'table', [{ id: rows[0].id, item: { data: { n: 1 } } }]), 'LINK_NOT_FRIEND'); await fails(b.here(sheet.id), 'LINK_NOT_FRIEND')
  assert.ok((await b.sync(ab, 'table')).items.length > 300, '還看得到')
  ok('解除好友之後只能看')

  // ---------- 限次 ----------
  await db.query('delete from public.warmth_link_rate'); const w2 = (await c.put(group, 'board', 'pin', { parent: wall.id })).item
  for (let i = 0; i < 90; i++) await c.many(group, 'board', [{ id: w2.id, item: { data: { x: i } } }])
  await fails(c.many(group, 'board', [{ id: w2.id, item: { data: { x: 1 } } }]), 'LINK_RATE')
  ok('一分鐘最多九十批')
})

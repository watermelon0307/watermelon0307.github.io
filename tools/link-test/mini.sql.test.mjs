// 聊天室小程式的資料規則：誰能改、什麼時候看得到、版本衝突、匿名投票、全員同意、圖片、統計。只用本機臨時 PostgreSQL。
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
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) && !(args[x] instanceof Date) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.put = (room, app, kind, item, opt = {}) => p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })
    p.sync = (room, app = null, since = 0) => p.rpc('mini', { p_room: room, p_app: app, p_since: since })
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) })
    p.one = async (room, app, item) => (await p.sync(room, app)).items.find((x) => x.id === item)
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c)
  const group = (await a.call('group_create', '日系同好', [b.id, c.id])).room

  // ---------- 新增、同步、衝突 ----------
  const t1 = (await a.put(ab, 'todo', 'task', { title: '買 漫展 門票', due: '2027-01-02T10:00:00Z', duty: b.id, data: { prio: 2, x: null } })).item
  assert.equal(t1.ver, 1); assert.equal(t1.duty, b.id); assert.deepEqual(t1.data, { prio: 2 })
  let s = await b.sync(ab, 'todo')
  assert.equal(s.items.length, 1); assert.equal(s.lead, true)
  const again = await a.put(ab, 'todo', 'task', { title: '重送' }, { id: t1.id })
  assert.equal(again.again, true); assert.equal(again.item.title, '買 漫展 門票', '同一筆新增重送不會變兩筆，也不會蓋掉')
  const t2 = (await b.put(ab, 'todo', 'task', { state: 'done', data: { note: 'ok' } }, { id: t1.id, ver: 1 })).item
  assert.equal(t2.ver, 2); assert.deepEqual(t2.data, { prio: 2, note: 'ok' })
  const clash = await a.put(ab, 'todo', 'task', { title: '舊的畫面' }, { id: t1.id, ver: 1 })
  assert.equal(clash.conflict, true); assert.equal(clash.item.state, 'done')
  const since = (await a.sync(ab, 'todo')).rev
  assert.equal((await a.sync(ab, 'todo', since)).items.length, 0)
  await b.rpc('mini_drop', { p_id: t1.id })
  s = await a.sync(ab, 'todo', since)
  assert.equal(s.items[0].gone, true); assert.equal(s.items[0].title, undefined)
  await fails(a.put(ab, 'todo', 'task', { title: 'x' }, { id: t1.id, ver: 2 }), 'LINK_GONE')
  await b.rpc('mini_drop', { p_id: t1.id, p_back: true })
  assert.equal((await a.one(ab, 'todo', t1.id)).title, '買 漫展 門票')
  ok('新增、增量同步、重送不重複、版本衝突不蓋掉別人、刪除可以復原')

  // ---------- 誰進得來 ----------
  await fails(z.sync(ab, 'todo'), 'LINK_FORBIDDEN')
  await fails(z.put(ab, 'todo', 'task', { title: '闖入' }), 'LINK_FORBIDDEN')
  await fails(z.mark(t1.id, 'done'), 'LINK_FORBIDDEN')
  await fails(z.rpc('mini_drop', { p_id: t1.id }), 'LINK_FORBIDDEN')
  assert.equal((await z.rpc('mini_get', { p_ids: [t1.id] })).items.length, 0)
  await fails(a.put(group, 'todo', 'task', { title: '搬家' }, { id: t1.id, ver: 4 }), 'LINK_FORBIDDEN')
  await fails(a.put(ab, 'todo', 'nope', {}), 'LINK_BAD')
  await fails(a.put(ab, 'todo', 'task', { duty: z.id }), 'LINK_BAD')
  await fails(a.put(ab, 'todo', 'task', { due: '不是日期' }), 'LINK_BAD')
  await fails(a.put(ab, 'todo', 'task', { body: 'x'.repeat(2001) }), 'LINK_TOO_BIG')
  await fails(a.put(ab, 'todo', 'task', { data: { x: 'y'.repeat(4100) } }), 'LINK_TOO_BIG')
  ok('不在聊天室的人看不到、改不了；負責人要在場；大小有上限')

  // ---------- 誰能改 ----------
  const note = (await b.put(group, 'faq', 'reply', { body: '看官網' , parent: (await c.put(group, 'faq', 'ask', { title: '幾點集合' })).item.id })).item
  await fails(c.put(group, 'faq', 'reply', { body: '改別人的' }, { id: note.id, ver: 1 }), 'LINK_FORBIDDEN')
  await fails(c.rpc('mini_drop', { p_id: note.id }), 'LINK_FORBIDDEN')
  await fails(b.mark(note.id, 'up'), 'LINK_FORBIDDEN')
  assert.equal((await c.mark(note.id, 'up')).item.marks[0].p, c.id)
  await a.rpc('mini_drop', { p_id: note.id })
  await fails(b.put(group, 'flow', 'rule', { title: '歡迎' }), 'LINK_FORBIDDEN')
  assert.ok((await a.put(group, 'flow', 'rule', { title: '歡迎' })).item.id)
  ok('回答只有作者能改、群主可以刪、不能推自己的回答、自動化規則只有管理者能加')

  // ---------- 投票 ----------
  const poll = (await a.put(group, 'poll', 'poll', { title: '週末去哪', data: { options: ['看展', '唱歌', '睡覺'], secret: true, many: false } })).item
  await b.mark(poll.id, 'vote', { o: [1] }); await c.mark(poll.id, 'vote', { o: [1] })
  let p = await a.one(group, 'poll', poll.id)
  assert.deepEqual(p.marks, []); assert.deepEqual(p.hush.vote, { n: 2, mine: null, tally: { 1: 2 } })
  assert.ok(!JSON.stringify(p).includes(b.id), '匿名投票不洩漏是誰投的')
  assert.deepEqual((await b.one(group, 'poll', poll.id)).hush.vote.mine, { o: [1] })
  for (const bad of [{ o: [3] }, { o: [0, 1] }, { o: [] }, { o: ['1'] }, { o: [-1] }, {}]) await fails(b.mark(poll.id, 'vote', bad), 'LINK_BAD')
  await b.mark(poll.id, 'vote', null)
  assert.equal((await a.one(group, 'poll', poll.id)).hush.vote.n, 1)
  const open = (await a.put(group, 'poll', 'poll', { title: '記名', data: { options: ['好', '不好'], many: true, until: new Date(Date.now() + 60000).toISOString() } })).item
  await b.mark(open.id, 'vote', { o: [0, 1], extra: 1 })
  assert.deepEqual((await a.one(group, 'poll', open.id)).marks.map((m) => [m.p, m.v]), [[b.id, { o: [0, 1] }]])
  await a.put(group, 'poll', 'poll', { data: { until: new Date(Date.now() - 1000).toISOString() } }, { id: open.id, ver: 1 })
  await fails(c.mark(open.id, 'vote', { o: [0] }), 'LINK_TOO_LATE')
  ok('投票：匿名只給票數、記名給名字、單選多選、截止後不能投')

  // ---------- 活動報名改時間 ----------
  const ev = (await a.put(group, 'calendar', 'event', { title: '線下聚會', due: '2027-01-09T06:00:00Z', data: { start: '2027-01-09T06:00:00Z' } })).item
  await b.mark(ev.id, 'join', { s: 'yes' }); await a.mark(ev.id, 'join', { s: 'yes' })
  await a.put(group, 'calendar', 'event', { due: '2027-01-10T06:00:00Z', data: { start: '2027-01-10T06:00:00Z' } }, { id: ev.id, ver: 1 })
  p = await b.one(group, 'calendar', ev.id)
  assert.deepEqual(p.marks.map((m) => [m.p === b.id, !!m.v.stale]).sort(), [[false, false], [true, true]].sort())
  const mine = await b.rpc('mini_mine', { p_from: '2027-01-01T00:00:00Z', p_to: '2027-02-01T00:00:00Z' })
  assert.deepEqual(mine.items.map((x) => [x.title, x.name, x.answer ?? null]), [['線下聚會', '日系同好', 'yes']])
  const wk = (await a.put(group, 'calendar', 'event', { title: '週六練舞', due: '2026-12-05T06:00:00Z', data: { start: '2026-12-05T06:00:00Z', repeat: 'week', tz: 'Asia/Taipei', 'x2027-01-09': 1, stop: '2027-01-30' } })).item
  const span = async (from, to) => (await b.rpc('mini_mine', { p_from: from, p_to: to })).items.map((x) => x.title)
  assert.deepEqual((await b.rpc('mini_mine', { p_from: '2027-01-01T00:00:00Z', p_to: '2027-02-01T00:00:00Z' })).items.find((x) => x.id === wk.id).data, { start: '2026-12-05T06:00:00Z', repeat: 'week', tz: 'Asia/Taipei', 'x2027-01-09': 1, stop: '2027-01-30' })
  assert.deepEqual([await span('2027-03-01T00:00:00Z', '2027-03-08T00:00:00Z'), await span('2026-11-01T00:00:00Z', '2026-11-08T00:00:00Z')], [[], []])
  await a.rpc('mini_drop', { p_id: wk.id })
  ok('活動改時間後，別人的報名標成需要重新確認；行程可以跨聊天室列出來')

  // ---------- 交換日記 ----------
  const book = (await a.put(ab, 'diary', 'book', { title: '交換日記', data: { mode: 'swap' } })).item
  const plain = (await a.put(ab, 'diary', 'book', { title: '共同日記' })).item
  const d1 = (await a.put(ab, 'diary', 'entry', { parent: book.id, slot: '2026-12-23', title: '秘密', body: '今天很想你', data: { mood: 'sun' } })).item
  p = await b.one(ab, 'diary', d1.id)
  assert.equal(p.sealed, 'both'); assert.ok(!JSON.stringify(p).includes('想你') && !JSON.stringify(p).includes('秘密') && !JSON.stringify(p).includes('sun'))
  await fails(b.mark(d1.id, 'like'), 'LINK_FORBIDDEN')
  const rev = (await b.sync(ab, 'diary')).rev
  await b.put(ab, 'diary', 'entry', { parent: book.id, slot: '2026-12-23', body: '我也是' })
  s = await b.sync(ab, 'diary', rev)
  assert.equal(s.items.find((x) => x.id === d1.id).body, '今天很想你', '自己寫了之後，增量同步就拿得到對方的')
  await fails(a.put(ab, 'diary', 'entry', { parent: book.id, slot: '2026-12-23', body: '再一篇' }), 'LINK_ALREADY')
  const d2 = (await a.put(ab, 'diary', 'entry', { parent: plain.id, slot: '2026-12-23', body: '公開的' })).item
  assert.equal((await b.one(ab, 'diary', d2.id)).body, '公開的')
  await fails(b.put(ab, 'diary', 'entry', { body: '竄改' }, { id: d2.id, ver: 1 }), 'LINK_FORBIDDEN')
  ok('交換日記：自己寫完才看得到對方那一天；共同日記直接看得到；只能改自己的')

  // ---------- 時間膠囊 ----------
  await fails(a.put(ab, 'capsule', 'capsule', { title: '給未來', body: 'x', opens: new Date(Date.now() - 1000).toISOString() }), 'LINK_BAD')
  const cap = (await a.put(ab, 'capsule', 'capsule', { title: '給未來的我們', body: '埋起來的話', opens: new Date(Date.now() + 86400000).toISOString(), data: { wax: 'blue', blobs: ['x'] } })).item
  for (const who of [a, b]) {
    p = await who.one(ab, 'capsule', cap.id)
    assert.equal(p.sealed, 'until'); assert.equal(p.title, '給未來的我們'); assert.deepEqual(p.data, { wax: 'blue' })
    assert.ok(!JSON.stringify(p).includes('埋起來'), '還沒到時間，連寫的人都看不到內容')
  }
  await fails(a.put(ab, 'capsule', 'capsule', { opens: new Date(Date.now() + 100000).toISOString() }, { id: cap.id, ver: 1 }), 'LINK_TOO_LATE')
  await fails(b.rpc('mini_drop', { p_id: cap.id }), 'LINK_FORBIDDEN')
  await db.query("update warmth_mini_items set opens = now() - interval '1 second' where id = $1", [cap.id])
  assert.equal((await b.rpc('mini_get', { p_ids: [cap.id] })).items[0].body, '埋起來的話')
  ok('時間膠囊：到時間之前伺服器不給內容，不能偷改時間')

  // ---------- 共同記憶 ----------
  const mem = (await a.put(ab, 'memory', 'memory', { title: '第一次一起看展', body: '在下雨' })).item
  assert.deepEqual(mem.marks.map((m) => m.p), [a.id])
  await b.mark(mem.id, 'agree')
  assert.equal((await a.one(ab, 'memory', mem.id)).marks.length, 2)
  p = (await b.put(ab, 'memory', 'memory', { body: '其實沒下雨' }, { id: mem.id, ver: 1 })).item
  assert.deepEqual(p.marks.map((m) => m.p), [b.id], '改了內容就要重新同意')
  assert.equal((await a.rpc('mini_past', { p_id: mem.id })).past[0].body, '在下雨')
  await fails(z.rpc('mini_past', { p_id: mem.id }), 'LINK_FORBIDDEN')
  ok('共同記憶：兩個人都能改，改了之前的同意就作廢，舊版本留著')

  // ---------- 默契問答、年度投票 ----------
  const round = (await a.put(group, 'tacit', 'round', { title: '默契', data: { qs: [1, 2] } })).item
  await a.put(group, 'tacit', 'answer', { parent: round.id, data: { a: [0, 1] } })
  assert.equal((await b.sync(group, 'tacit')).items.find((x) => x.kind === 'answer').sealed, 'both')
  await a.put(group, 'tacit', 'round', { state: 'done' }, { id: round.id, ver: 1 })
  assert.deepEqual((await b.sync(group, 'tacit')).items.find((x) => x.kind === 'answer').data, { a: [0, 1] }, '結束之後大家都看得到')
  await fails(b.put(group, 'tacit', 'answer', { parent: round.id, data: { a: [0, 1] } }), 'LINK_TOO_LATE')
  const year = (await a.put(group, 'ranking', 'year', { title: '2026 年度榜單' })).item
  await a.put(group, 'ranking', 'ballot', { parent: year.id, data: { top: ['葬送的芙莉蓮'] } })
  await b.put(group, 'ranking', 'ballot', { parent: year.id, data: { top: ['魔法少女小圓'] } })
  assert.equal((await c.sync(group, 'ranking')).items.filter((x) => x.sealed === 'close').length, 2)
  const r1 = (await c.sync(group, 'ranking')).rev
  await a.put(group, 'ranking', 'year', { state: 'done' }, { id: year.id, ver: 1 })
  assert.equal((await c.sync(group, 'ranking', r1)).items.filter((x) => x.kind === 'ballot' && !x.sealed).length, 2)
  ok('默契問答要自己答完、榜單要等結束才公開')

  // ---------- 謎底 ----------
  const soup = (await a.put(group, 'host', 'game', { title: '海龜湯', body: '湯面' })).item
  await db.query(`update warmth_mini_items set vault = '{"truth":"湯底"}' where id = $1`, [soup.id])
  assert.ok(!JSON.stringify(await a.sync(group, 'host')).includes('湯底'))
  await a.put(group, 'host', 'game', { state: 'done' }, { id: soup.id, ver: 1 })
  assert.equal((await b.one(group, 'host', soup.id)).vault.truth, '湯底')
  ok('謎底在結束之前，連主持的人也拿不到')

  // ---------- 圖片 ----------
  const img = 'data:image/png;base64,iVBORw0KGgo='
  const bid = id()
  await a.rpc('mini_blob_put', { p_room: ab, p_id: bid, p_data: img, p_name: '票根.png' })
  await a.rpc('mini_blob_put', { p_room: ab, p_id: bid, p_data: img })
  assert.equal((await b.rpc('mini_blob', { p_id: bid })).data, img)
  await fails(z.rpc('mini_blob', { p_id: bid }), 'LINK_FORBIDDEN')
  await fails(a.rpc('mini_blob_put', { p_room: ab, p_id: id(), p_data: 'data:text/html;base64,PGI+' }), 'LINK_BAD')
  await fails(a.rpc('mini_blob_put', { p_room: ab, p_id: id(), p_data: 'data:image/svg+xml;base64,PGI+' }), 'LINK_BAD')
  assert.equal((await a.rpc('mini_apps', { p_room: ab })).bytes, img.length)
  await a.rpc('mini_blob_drop', { p_id: bid })
  assert.equal((await a.rpc('mini_apps', { p_room: ab })).bytes, 0)
  const kept = id(), lost = id(), fresh = id()
  for (const x of [kept, lost, fresh]) await a.rpc('mini_blob_put', { p_room: ab, p_id: x, p_data: img })
  const clip = (await a.put(ab, 'clips', 'clip', { title: '票根', data: { image: kept } })).item
  await db.query(`update warmth_mini_blobs set at = now() - interval '3 days' where id = any($1)`, [[kept, lost]])
  await db.query('select public.warmth_link__mini_sweep()')
  assert.deepEqual((await run('select id from warmth_mini_blobs where room_id=$1 order by at', ab)).map((x) => x.id ?? x), [kept, fresh], '還有人用的、剛放的都留著')
  assert.equal((await a.rpc('mini_apps', { p_room: ab })).bytes, img.length * 2)
  await a.call('mini_drop', clip.id); for (const x of [kept, fresh]) await a.rpc('mini_blob_drop', { p_id: x })
  ok('圖片只給聊天室的人看，不收網頁與 SVG，容量有記帳；沒人用的檔案會清掉、空間會還回來')

  // ---------- 一次變很多 ----------
  const pile = (await a.put(ab, 'album', 'album', { title: '海邊' })).item
  await db.query(`insert into warmth_mini_items(id, room_id, app, kind, author, parent, title, rev) select gen_random_uuid(), $1, 'album', 'photo', $2, $3, 'p' || g, 900000 + least(g, 395) from generate_series(1, 420) g`, [ab, a.id, pile.id])
  await db.query('update warmth_mini_rooms set rev = 900500 where room_id = $1', [ab])
  const seen = new Set(); let from = pile.rev; for (let i = 0; i < 5; i++) { const r = await a.sync(ab, 'album', from); r.items.forEach((x) => seen.add(x.id)); from = r.rev; if (!r.more) break }
  assert.equal(seen.size, 420)
  await db.query(`delete from warmth_mini_items where app = 'album' and room_id = $1`, [ab])
  ok('同一次變動超過一頁，也不會漏')

  // ---------- 小程式清單與分享卡 ----------
  s = await b.rpc('mini_apps', { p_room: group })
  assert.deepEqual(s.apps.map((x) => x.app), ['faq', 'flow', 'poll', 'calendar', 'tacit', 'ranking', 'host'])
  await fails(b.rpc('mini_apps', { p_room: group, p_action: 'remove', p_app: 'poll' }), 'LINK_FORBIDDEN')
  await b.rpc('mini_apps', { p_room: group, p_action: 'add', p_app: 'draw' })
  await a.rpc('mini_apps', { p_room: group, p_action: 'order', p_app: 'poll', p_data: { apps: ['poll', 'draw'] } })
  await a.rpc('mini_apps', { p_room: group, p_action: 'remove', p_app: 'faq' })
  assert.ok(!(await b.rpc('mini_apps', { p_room: group })).apps.some((x) => x.app === 'faq'))
  const card = await b.rpc('mini_share', { p_room: group, p_app: 'poll', p_item: poll.id, p_client: 'c1' })
  assert.equal(card.kind, 'activity'); assert.deepEqual(card.meta, { type: 'mini', activity: poll.id, app: 'poll', kind: 'poll', item: poll.id }); assert.equal(card.body, '週末去哪')
  assert.equal((await b.rpc('mini_share', { p_room: group, p_app: 'poll', p_item: poll.id, p_client: 'c1' })).id, card.id)
  await fails(b.rpc('mini_share', { p_room: group, p_app: 'poll', p_item: mem.id }), 'LINK_GONE')
  await fails(z.rpc('mini_share', { p_room: group, p_app: 'poll' }), 'LINK_FORBIDDEN')
  const st = await b.rpc('mini_stats', { p_room: group, p_from: new Date(Date.now() - 86400000), p_to: new Date(Date.now() + 86400000) })
  assert.ok(st.items.some((x) => x.app === 'poll' && x.n === 2) && st.messages.some((x) => x.kind === 'activity'))
  assert.ok(!JSON.stringify(st).includes('週末'), '統計只有數量')
  ok('小程式清單、排序、收起入口；卡片分享到聊天；統計不含內容')

  // ---------- 同時改同一筆 ----------
  const race = (await a.put(ab, 'wish', 'wish', { title: '去看海' })).item
  const both = await Promise.all([a.put(ab, 'wish', 'wish', { state: 'doing' }, { id: race.id, ver: 1 }), b.put(ab, 'wish', 'wish', { state: 'done' }, { id: race.id, ver: 1 })])
  assert.equal(both.filter((x) => x.conflict).length, 1)
  const many = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? a : b).put(ab, 'wish', 'wish', { title: '願望' + i })))
  const revs = many.map((x) => x.item.rev)
  assert.equal(new Set(revs).size, 12)
  assert.equal((await b.sync(ab, 'wish', Math.min(...revs) - 1)).items.length, 12)
  ok('兩個人同時改，只有一個成功；同時新增不會漏掉同步')

  // ---------- 絕交、封鎖、註銷 ----------
  await a.call('unfriend', b.id)
  await fails(a.sync(ab, 'wish'), 'LINK_FORBIDDEN')
  assert.ok((await b.sync(ab, 'wish')).items.length > 0, '對方還能看以前一起留下的')
  await fails(b.put(ab, 'wish', 'wish', { title: '自己玩' }), 'LINK_NOT_FRIEND')
  const trip = (await b.put(group, 'travel', 'trip', { title: '京都' })).item
  await c.put(group, 'travel', 'stop', { title: '鴨川', parent: trip.id })
  await b.put(group, 'travel', 'trip', { title: 'B 自己的' })
  await db.query('delete from warmth_link_profiles where id=$1', [b.id])
  s = (await c.sync(group, 'travel')).items
  assert.deepEqual(s.map((x) => [x.title, x.author ?? null]).sort(), [['京都', null], ['鴨川', c.id]].sort(), '帳號刪除後，只留下別人也有寫東西的那一本')
  ok('不是好友之後只能看；註銷會帶走自己的內容，不連累別人')

  const open_ = await run(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated',p.oid,'execute')`)
  assert.deepEqual(open_, [])
  const tables = await run(`select c.relname from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname like 'warmth\\_mini\\_%' and (not c.relrowsecurity or has_table_privilege('authenticated',c.oid,'select'))`)
  assert.deepEqual(tables, [])
  ok('資料表不能直接讀寫')
})

await withRoomDatabase('20270315_warmth_link_mini.sql', async ({ load }) => { await load(); await load(); ok('同一個 migration 跑兩次也沒事') })

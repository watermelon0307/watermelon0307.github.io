// 共同記憶、交換日記、時間膠囊、願望牆、足跡的伺服器規則。只用本機臨時 PostgreSQL。
//   $D/sqltest.sh tools/link-test/mini-memory.sql.test.mjs（見 tools/link-test/mini.sql.test.mjs 的說明）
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
    p.put = async (room, app, kind, item, opt = {}) => (await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })).item
    p.all = async (room, app) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items
    p.one = async (room, app, item) => (await p.all(room, app)).find((x) => x.id === item)
    p.mark = async (item, kind, value = true) => (await p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) })).item
    p.drop = (item, back = false) => p.rpc('mini_drop', { p_id: item, p_back: back })
    p.trail = (room, o = {}) => p.rpc('mini_trail', { p_room: room, ...o })
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c)
  const group = (await a.call('group_create', '日系同好', [b.id, c.id])).room
  // 推播的表在正式環境是另外一份 SQL，這裡放一個一樣的
  await db.query(`create table if not exists public.warmth_push_subs(user_id uuid); create table if not exists public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null, title text not null check (char_length(title) <= 60), body text not null check (char_length(body) <= 120), url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz)`)
  await db.query('insert into public.warmth_push_subs values ($1),($2),($3)', [a.uid, b.uid, c.uid])
  const pushes = async () => { const r = await run('select user_id, title, body, url from public.warmth_push_queue order by due_at, id'); await db.query('delete from public.warmth_push_queue'); return r }

  // ---------- 共同記憶：兩個人 ----------
  let m = await a.put(ab, 'memory', 'memory', { title: '每年一起去看一次海', state: 'kept', data: { t: 'promise' } })
  assert.equal(m.state, undefined, '自己寫的 state 不算數')
  assert.deepEqual(m.marks.map((x) => [x.k, x.p]), [['agree', a.id]])
  let q = await pushes()
  assert.deepEqual(q.map((x) => x.user_id), [b.uid], '只通知要簽名的人')
  assert.ok(!JSON.stringify(q).includes('看一次海'), '推播不放內容')
  await fails(z.mark(m.id, 'agree'), 'LINK_FORBIDDEN')
  assert.equal((await a.mark(m.id, 'agree')).state, undefined, '同一個人簽兩次還是一個人')
  assert.equal((await b.mark(m.id, 'agree')).state, 'kept')
  assert.equal((await a.one(ab, 'memory', m.id)).state, 'kept')
  m = await a.put(ab, 'memory', 'memory', { state: '' }, { id: m.id, ver: m.ver })
  assert.equal(m.state, 'kept', '客戶端也不能把它改成沒收')
  await fails(a.drop(m.id), 'LINK_FORBIDDEN')
  assert.equal((await b.mark(m.id, 'agree', null)).state, undefined, '收回簽名就退回提議')
  await fails(b.drop(m.id), 'LINK_FORBIDDEN')
  await b.mark(m.id, 'agree')
  m = await b.put(ab, 'memory', 'memory', { title: '每年一起去看兩次海' }, { id: m.id, ver: m.ver })
  assert.equal(m.state, undefined, '改了內容要重新簽名'); assert.deepEqual(m.marks.map((x) => x.p), [b.id])
  assert.deepEqual((await pushes()).map((x) => x.user_id), [a.uid])
  m = await a.mark(m.id, 'pass', { t: '兩次有點多，一次就好' })
  assert.deepEqual(m.marks.map((x) => [x.k, x.p]).sort(), [['agree', b.id], ['pass', a.id]].sort())
  m = await a.mark(m.id, 'agree')
  assert.equal(m.state, 'kept'); assert.ok(!m.marks.some((x) => x.k === 'pass'), '簽名之後，先不收就拿掉')
  await a.mark(m.id, 'agree', null); await a.mark(m.id, 'pass', { t: '再想想' })
  m = await b.put(ab, 'memory', 'memory', { body: '那就一次' }, { id: m.id, ver: m.ver })
  assert.ok(!m.marks.some((x) => x.k === 'pass'), '內容改了，之前的先不收也不算')
  assert.equal((await b.rpc('mini_past', { p_id: m.id })).past.length > 0, true)
  const lone = await a.put(ab, 'memory', 'memory', { title: '寫錯了' })
  await a.drop(lone.id); assert.equal(await a.one(ab, 'memory', lone.id), undefined)
  await a.drop(lone.id, true); assert.equal((await b.mark(lone.id, 'agree')).state, 'kept', '撤回可以復原，復原後照樣要簽名')
  ok('共同記憶：兩個人都簽了才算，客戶端改不了狀態；收回、改內容、先不收都會退回提議；只有提議的人能撤回')

  // ---------- 共同記憶：群組 ----------
  let g = await a.put(group, 'memory', 'memory', { title: '第一次線下聚會' })
  assert.equal((await b.mark(g.id, 'agree')).state, undefined)
  assert.equal((await c.mark(g.id, 'agree')).state, 'kept')
  await pushes()
  g = await a.put(group, 'memory', 'memory', { title: '只有兩個人在場', data: { who: [a.id, c.id] } })
  assert.deepEqual((await pushes()).filter((x) => x.url.endsWith(g.id)).map((x) => x.user_id), [c.uid], '只請在場的人')
  assert.equal((await c.mark(g.id, 'agree')).state, 'kept')
  assert.equal((await b.mark(g.id, 'pass', { t: '那天我也在' })).state, undefined, '不在名單上的人也可以說先不收')
  g = await a.put(group, 'memory', 'memory', { title: '自己說了算', data: { who: [a.id] } })
  assert.equal(g.state, undefined, '只寫自己不算')
  g = await a.put(group, 'memory', 'memory', { title: '等一個走掉的人' })
  await b.mark(g.id, 'agree')
  const d = await join('後來的人'); await friend(a, d)
  await a.call('invite', group, [d.id])
  assert.equal((await a.one(group, 'memory', g.id)).state, undefined)
  await c.call('leave', group)
  assert.equal((await a.mark(g.id, 'agree')).state, 'kept', '走掉的人、後來的人都不用等')
  assert.equal((await d.one(group, 'memory', g.id)).title, '等一個走掉的人')
  const old = await a.put(group, 'memory', 'memory', { title: '群主可以清掉別人留下的' }), left = await b.put(group, 'memory', 'memory', { title: '沒人簽的提議' })
  await fails(b.drop(old.id), 'LINK_FORBIDDEN'); await a.drop(left.id)
  ok('群組：當時在的人都要簽；可以只請在場的人，但不能只有自己；任何人都能說先不收；離開與後來加入的人不用等')

  // ---------- 交換日記 ----------
  await pushes()
  const book = await a.put(ab, 'diary', 'book', { title: '交換日記', data: { mode: 'swap' } }), plain = await b.put(ab, 'diary', 'book', { title: '共同日記', data: { mode: 'join' } })
  const day = new Date().toISOString().slice(0, 10)
  const mine = await a.put(ab, 'diary', 'entry', { parent: book.id, slot: day, body: '今天很想你', data: { head: '秘密標題', mood: 'sun', pics: [id()] } })
  q = await pushes(); assert.deepEqual(q.map((x) => x.user_id), [b.uid]); assert.ok(!JSON.stringify(q).match(/想你|秘密/))
  const ps = await a.put(ab, 'diary', 'note', { parent: mine.id, body: '補一句：其實有哭' })
  let see = await b.all(ab, 'diary')
  assert.ok(!JSON.stringify(see).match(/想你|秘密|sun|有哭/), '還沒寫的人，內容、心情、旁邊的回覆都拿不到')
  assert.equal(see.find((x) => x.id === mine.id).sealed, 'both'); assert.equal(see.find((x) => x.id === mine.id).slot, day, '只看得到「寫好了」')
  assert.ok(!JSON.stringify(await b.rpc('mini_get', { p_ids: [mine.id, ps.id] })).match(/想你|秘密|有哭/))
  assert.ok(!JSON.stringify(await b.rpc('mini', { p_room: ab, p_app: null, p_since: 0 })).match(/想你|有哭/), '不指定小程式也一樣')
  await fails(b.put(ab, 'diary', 'note', { parent: mine.id, body: '偷偷回' }), 'LINK_FORBIDDEN')
  await fails(b.mark(mine.id, 'seen'), 'LINK_FORBIDDEN')
  // 想辦法偷看：換寫法、宣布結束、改到別本
  await fails(b.put(ab, 'diary', 'book', { data: { mode: 'join' } }, { id: book.id, ver: 1 }), 'LINK_BAD')
  await fails(b.put(ab, 'diary', 'book', { data: { mode: null } }, { id: book.id, ver: 1 }), 'LINK_BAD')
  await fails(b.put(ab, 'diary', 'book', { state: 'done' }, { id: book.id, ver: 1 }), 'LINK_BAD')
  await fails(b.put(ab, 'diary', 'book', { state: 'closed' }, { id: book.id, ver: 1 }), 'LINK_BAD')
  await fails(b.put(ab, 'diary', 'book', { data: { until: '2020-01-01T00:00:00Z' } }, { id: book.id, ver: 1 }), 'LINK_BAD')
  await fails(b.put(ab, 'diary', 'book', { title: '一開始就結束', state: 'done', data: { mode: 'swap' } }), 'LINK_BAD')
  await fails(a.put(ab, 'diary', 'entry', { parent: plain.id }, { id: mine.id, ver: 1 }), 'LINK_BAD')
  await fails(b.put(ab, 'diary', 'entry', { parent: book.id, slot: day + '~2', body: 'x' }), 'LINK_BAD')
  await fails(b.put(ab, 'diary', 'entry', { slot: day, body: '沒有本子' }), 'LINK_BAD')
  await fails(b.put(ab, 'diary', 'entry', { parent: book.id, slot: '昨天', body: 'x' }), 'LINK_BAD')
  await b.put(ab, 'diary', 'book', { state: 'shelf' }, { id: book.id, ver: 1 })
  assert.equal((await b.one(ab, 'diary', mine.id)).sealed, 'both', '收回書架不會把它打開')
  const from = (await b.rpc('mini', { p_room: ab, p_app: 'diary', p_since: 0 })).rev
  const reply = await b.put(ab, 'diary', 'entry', { parent: book.id, slot: day, body: '我也是' })
  see = (await b.rpc('mini', { p_room: ab, p_app: 'diary', p_since: from })).items
  assert.equal(see.find((x) => x.id === mine.id).body, '今天很想你'); assert.equal(see.find((x) => x.id === ps.id).body, '補一句：其實有哭', '寫好之後，旁邊的回覆也一起拿得到')
  assert.match((await pushes())[0].body, /兩頁都寫好了/)
  assert.equal((await a.one(ab, 'diary', reply.id)).body, '我也是')
  await b.put(ab, 'diary', 'note', { parent: mine.id, body: '抱抱' })
  await b.drop(reply.id)
  assert.equal((await b.one(ab, 'diary', mine.id)).sealed, 'both', '刪掉自己那一頁，對方的又蓋回去'); assert.equal((await b.one(ab, 'diary', ps.id)).body, '')
  await b.drop(reply.id, true); assert.equal((await b.one(ab, 'diary', ps.id)).body, '補一句：其實有哭')
  // 寫好了、先不分享：只有自己看得到，也換不到對方的；分享之後才一起打開，而且不能再收回去
  const ago = new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10), open1 = await a.put(ab, 'diary', 'entry', { parent: book.id, slot: ago, body: 'A 分享的' }); await pushes()
  const keep = await b.put(ab, 'diary', 'entry', { parent: book.id, slot: ago, body: 'B 還在想要不要說', state: 'keep' }); assert.equal(keep.state, 'keep'); const memo = await b.put(ab, 'diary', 'note', { parent: keep.id, body: '其實是在說你' })
  assert.deepEqual(await pushes(), [], '先不分享的不通知'); assert.equal((await b.one(ab, 'diary', open1.id)).sealed, 'both', '自己沒分享就換不到'); assert.equal((await b.one(ab, 'diary', keep.id)).body, 'B 還在想要不要說')
  see = await a.all(ab, 'diary'); assert.equal(see.find((x) => x.id === keep.id).sealed, 'keep'); assert.ok(!JSON.stringify(see).match(/要不要說|在說你/), '內容和旁邊的回覆都拿不到'); await fails(a.put(ab, 'diary', 'note', { parent: keep.id, body: '說啦' }), 'LINK_FORBIDDEN'); await fails(a.rpc('mini_past', { p_id: keep.id }), 'LINK_FORBIDDEN')
  await fails(a.put(ab, 'diary', 'entry', { state: '' }, { id: keep.id, ver: keep.ver }), 'LINK_FORBIDDEN'); assert.ok(!JSON.stringify((await run('select public.warmth_link__export_memory($1) v', a.id))[0].v).includes('要不要說'))
  const k0 = [(await a.rpc('mini', { p_room: ab, p_app: 'diary', p_since: 0 })).rev, (await b.rpc('mini', { p_room: ab, p_app: 'diary', p_since: 0 })).rev], gave = await b.put(ab, 'diary', 'entry', { state: '' }, { id: keep.id, ver: keep.ver }); assert.equal(gave.state, undefined)
  assert.equal((await b.rpc('mini', { p_room: ab, p_app: 'diary', p_since: k0[1] })).items.find((x) => x.id === open1.id).body, 'A 分享的', '分享之後，對方那一頁跟著送過來'); see = (await a.rpc('mini', { p_room: ab, p_app: 'diary', p_since: k0[0] })).items
  assert.equal(see.find((x) => x.id === keep.id).body, 'B 還在想要不要說'); assert.equal(see.find((x) => x.id === memo.id).body, '其實是在說你'); assert.match((await pushes())[0].body, /兩頁都寫好了/, '晚幾天才分享也會通知')
  await fails(b.put(ab, 'diary', 'entry', { state: 'keep' }, { id: keep.id, ver: gave.ver }), 'LINK_BAD'); assert.equal((await b.put(ab, 'diary', 'entry', { parent: plain.id, slot: day, body: '共同日記沒有先不分享', state: 'keep' })).state, undefined); await b.drop((await b.all(ab, 'diary')).find((x) => x.body === '共同日記沒有先不分享').id)
  const second = await a.put(ab, 'diary', 'entry', { parent: plain.id, slot: day, body: '第一篇' }); await a.put(ab, 'diary', 'entry', { parent: plain.id, slot: day + '~k3', body: '同一天第二篇' })
  assert.equal((await b.one(ab, 'diary', second.id)).body, '第一篇', '共同日記直接看得到')
  // 三個人的交換日記：回覆不能漏給還沒寫的人
  const gb = await a.put(group, 'diary', 'book', { title: '三個人', data: { mode: 'swap' } })
  const ga = await a.put(group, 'diary', 'entry', { parent: gb.id, slot: day, body: 'A 的一天' }); await b.put(group, 'diary', 'entry', { parent: gb.id, slot: day, body: 'B 的一天' })
  await b.put(group, 'diary', 'note', { parent: ga.id, body: '原來你昨天去面試' }); await b.mark(ga.id, 'like')
  const dd = JSON.stringify(await d.all(group, 'diary')); assert.ok(!dd.match(/面試|一天/)); assert.ok(!dd.includes('"like"'))
  ok('交換日記：單邊拿不到（內容、心情、照片、回覆、標記），換寫法、宣布結束、搬走都打不開；寫好就一起打開，刪掉又蓋回去；先不分享的誰都拿不到，也換不到別人的')

  // ---------- 時間膠囊 ----------
  const img = 'data:image/png;base64,iVBORw0KGgo=', pic = id()
  await a.rpc('mini_blob_put', { p_room: ab, p_id: pic, p_data: img })
  const cap = await a.put(ab, 'capsule', 'capsule', { title: '給一年後的我們', body: '埋起來的話', opens: new Date(Date.now() + 864e5).toISOString(), data: { to: '我們', wax: { c: 2, pics: 1 }, pics: [pic], head: '標題' } })
  assert.equal(cap.sealed, 'until', '封起來那一刻，連寫的人拿到的都沒有內容'); assert.ok(!JSON.stringify(cap).match(/埋起來|標題/) && !JSON.stringify(cap).includes(pic))
  for (const who of [a, b]) {
    const x = await who.one(ab, 'capsule', cap.id)
    assert.equal(x.body, ''); assert.deepEqual(x.data, { to: '我們', wax: { c: 2, pics: 1 } }); assert.equal(x.title, '給一年後的我們')
    await fails(who.rpc('mini_blob', { p_id: pic }), 'LINK_FORBIDDEN')
    await fails(who.mark(cap.id, 'seen'), 'LINK_FORBIDDEN')
    await fails(who.rpc('mini_past', { p_id: cap.id }), 'LINK_FORBIDDEN')
  }
  await fails(a.put(ab, 'capsule', 'capsule', { opens: new Date(Date.now() + 90000).toISOString() }, { id: cap.id, ver: 1 }), 'LINK_TOO_LATE')
  const mineOut = (await run('select public.warmth_link__export_memory($1) v', a.id))[0].v
  assert.ok(!JSON.stringify(mineOut.capsule).match(/埋起來|標題/) && !JSON.stringify(mineOut).includes(pic), '匯出也不會先把信打開'); assert.equal(mineOut.capsule[0].sealed, true)
  assert.ok(JSON.stringify(mineOut.diary).includes('今天很想你') && !JSON.stringify(mineOut.diary).includes('我也是'), '匯出只有自己寫的')
  await pushes(); assert.equal((await run('select public.warmth_link__capsule_ring() n'))[0].n, 0)
  await db.query("update warmth_mini_items set opens = now() - interval '1 second' where id = $1", [cap.id])
  const before = (await b.rpc('mini', { p_room: ab, p_app: 'capsule', p_since: 0 })).rev
  assert.equal((await run('select public.warmth_link__capsule_ring() n'))[0].n, 1); assert.equal((await run('select public.warmth_link__capsule_ring() n'))[0].n, 0, '只通知一次')
  q = await pushes(); assert.deepEqual(q.map((x) => x.user_id).sort(), [a.uid, b.uid].sort(), '到了那天兩個人都通知'); assert.ok(!JSON.stringify(q).match(/埋起來|給一年後/))
  // 沒開通知的人：聊天裡也有一張卡片，只有一張、只寫信封上的字
  const cards = (item) => run("select room_id, sender_id, kind, body, meta from public.warmth_link_messages where client_id = 'capsule:' || $1::text", item)
  const [card] = await cards(cap.id); assert.equal((await cards(cap.id)).length, 1); assert.deepEqual([card.room_id, card.sender_id, card.kind, card.body, card.meta.app, card.meta.item], [ab, a.id, 'activity', '可以打開了：給一年後的我們', 'capsule', cap.id])
  assert.ok(!JSON.stringify(card).match(/埋起來|標題/)); assert.equal((await b.call('rooms')).rooms.find((x) => x.id === ab).last.text, '可以打開了：給一年後的我們', '聊天列表也看得到')
  assert.equal((await b.rpc('mini', { p_room: ab, p_app: 'capsule', p_since: before })).items[0].body, '埋起來的話'); assert.equal((await b.rpc('mini_blob', { p_id: pic })).data, img)
  await b.mark(cap.id, 'seen'); await fails(b.drop(cap.id), 'LINK_FORBIDDEN')
  await fails(a.put(ab, 'capsule', 'capsule', { body: '改寫歷史' }, { id: cap.id, ver: 1 }), 'LINK_TOO_LATE')
  // 卡片放不進去的時候，信照樣準時打開：對方不收訊息、寫的人離開了、一次很多封
  const due = async (room, who, n = 1) => { const l = []; for (let k = 0; k < n; k++) l.push((await who.put(room, 'capsule', 'capsule', { title: '信 ' + k, body: '嗨', opens: new Date(Date.now() + 864e5).toISOString() })).id); await db.query("update warmth_mini_items set opens = now() - interval '1 second' where id = any ($1)", [l]); return l }
  const opened = async (l) => (await run('select state from public.warmth_mini_items where id = any ($1)', l)).every((x) => x.state === 'open')
  await db.query('update public.warmth_link_friends set messages_on = false where user_id = $1 and friend_id = $2', [b.id, a.id])
  const hush = await due(ab, a); await run('select public.warmth_link__capsule_ring()'); assert.ok(await opened(hush)); assert.equal((await cards(hush[0])).length, 0, '對方不收訊息：不放卡片')
  await db.query('update public.warmth_link_friends set messages_on = true where user_id = $1 and friend_id = $2', [b.id, a.id])
  const trio = (await a.call('group_create', '膠囊群', [b.id, c.id])).room, gone_ = await due(trio, c), many = await due(trio, b, 5); await c.call('leave', trio)
  await run('select public.warmth_link__capsule_ring()'); assert.ok(await opened([...gone_, ...many])); assert.equal((await cards(gone_[0])).length, 0, '寫的人離開了')
  assert.equal((await Promise.all(many.map(cards))).flat().length, 3, '同一個人一次最多三張'); await pushes()
  ok('時間膠囊：到期前連寫的人也拿不到內容、照片、匯出；到了那天通知一次、聊天裡一張卡片，兩個人一起打開；打開後也不能改')

  // ---------- 足跡 ----------
  const w1 = await a.put(ab, 'wish', 'wish', { title: '一起看日出' }), w2 = await b.put(ab, 'wish', 'wish', { title: '還沒做到的' })
  await b.put(ab, 'wish', 'wish', { state: 'done', data: { done: '2026-05-04', note: '冷到發抖', pics: [pic] } }, { id: w1.id, ver: 1 })
  const from1 = await a.put(ab, 'memory', 'memory', { title: '一起看日出', data: { t: 'past', from: w1.id, day: '2026-05-04' } }); await b.mark(from1.id, 'agree')
  const past = await a.put(ab, 'memory', 'memory', { title: '第一次見面', body: '在車站', data: { t: 'past', day: '2025-11-02' } }); await b.mark(past.id, 'agree')
  const like = await a.put(ab, 'memory', 'memory', { title: '不吃香菜', data: { t: 'like' } }); await b.mark(like.id, 'agree')
  await a.put(ab, 'memory', 'memory', { title: '還沒簽的回憶', data: { t: 'past', day: '2026-01-01' } })
  await a.put(ab, 'capsule', 'capsule', { title: '還封著', body: '不能說', opens: new Date(Date.now() + 864e5).toISOString() })
  await a.put(ab, 'trail', 'step', { title: '半夜聊到四點', data: { day: '2026-03-09', place: '不該出現的地點' } })
  await a.put(ab, 'watch', 'film', { title: '孤獨搖滾', state: 'done', data: { done: '2026-05-20' } })
  const film = await a.put(ab, 'watch', 'film', { title: '只有一個人看完' }); await a.mark(film.id, 'seen', { ep: 12 })
  await a.put(ab, 'travel', 'trip', { title: '京都', data: { start: '2026-06-01', end: '2026-06-05' } }); await a.put(ab, 'travel', 'trip', { title: '以後才要去', data: { end: '2099-01-01' } })
  const ev = await a.put(ab, 'calendar', 'event', { title: '吃火鍋', due: '2026-07-01T10:00:00Z' }); await a.mark(ev.id, 'join', { s: 'yes' }); await b.mark(ev.id, 'join', { s: 'yes' })
  const solo = await a.put(ab, 'calendar', 'event', { title: '我自己的牙醫', due: '2026-07-02T10:00:00Z' }); await a.mark(solo.id, 'join', { s: 'yes' })
  await a.put(group, 'trail', 'step', { title: '群組的事', data: { day: '2026-03-10' } })
  let t = await b.trail(ab)
  const titles = t.items.map((x) => x.title)
  for (const x of ['一起看日出', '第一次見面', '半夜聊到四點', '孤獨搖滾', '京都', '吃火鍋', '給一年後的我們']) assert.ok(titles.includes(x), x)
  for (const x of ['還沒做到的', '不吃香菜', '還沒簽的回憶', '還封著', '只有一個人看完', '以後才要去', '我自己的牙醫', '群組的事']) assert.ok(!titles.includes(x), '不該有：' + x)
  assert.equal(titles.filter((x) => x === '一起看日出').length, 1, '同一件事只留一個腳印')
  const sun = t.items.find((x) => x.title === '一起看日出')
  assert.equal(sun.day, '2026-05-04'); assert.deepEqual(sun.pics, [pic]); assert.equal(sun.note, '冷到發抖'); assert.equal(sun.type, 'wish')
  assert.ok(!JSON.stringify(t).includes('地點'), '不帶地點')
  assert.deepEqual([...t.items].sort((x, y) => new Date(y.at) - new Date(x.at)).map((x) => x.id), t.items.map((x) => x.id))
  assert.ok(t.start.at && t.start.kind === 'friend'); assert.equal(t.total, t.items.length); assert.equal(t.next, null)
  assert.deepEqual((await a.trail(ab, { p_type: 'wish' })).items.map((x) => x.title), ['一起看日出'])
  assert.deepEqual((await a.trail(ab, { p_month: '2026-05' })).items.map((x) => x.title), ['孤獨搖滾', '一起看日出'])
  const pages = []; let cur = null; do { const r = await a.trail(ab, { p_before: cur, p_limit: 2 }); pages.push(...r.items); cur = r.next } while (cur)
  assert.deepEqual(pages.map((x) => x.id).sort(), t.items.map((x) => x.id).sort(), '分頁不漏不重複')
  await fails(z.trail(ab), 'LINK_FORBIDDEN'); assert.ok((await a.trail(ab, { p_tz: '亂寫' })).items.length > 0)
  await db.query(`insert into public.warmth_friend_activities(id, room_id, host, players, ready, kind, phase, started_at) select gen_random_uuid(), $1, $2, array[$2, $3]::uuid[], '{}', 'grid', 'done', '2026-08-08T12:00:00Z'`, [ab, a.id, b.id]).catch((e) => assert.fail(e.message))
  assert.equal((await b.trail(ab, { p_type: 'play' })).items[0].title, '下了一盤井字棋')
  await db.query(`insert into warmth_mini_items(id, room_id, app, kind, author, title, data, rev) select gen_random_uuid(), $1, 'trail', 'step', $2, 's' || g, jsonb_build_object('day', '2024-02-02'), 1 from generate_series(1, 130) g`, [ab, a.id])
  const seen = new Set(); cur = null; for (let i = 0; i < 9; i++) { const r = await a.trail(ab, { p_before: cur }); r.items.forEach((x) => seen.add(x.id)); cur = r.next; if (!cur) break }
  assert.equal(seen.size, (await a.trail(ab)).total, '同一天很多件也不會漏')
  ok('足跡：只有這個聊天室、真的一起完成、我看得到的；沒做完的、還封著的、沒同意的、地點都不在；月份與類型、分頁')

  // ---------- 封鎖、絕交 ----------
  await d.call('block', b.id)
  await b.put(group, 'trail', 'step', { title: '封鎖的人寫的', data: { day: '2026-04-01' } })
  assert.ok(!JSON.stringify(await d.trail(group)).includes('封鎖的人寫的')); assert.ok(JSON.stringify(await a.trail(group)).includes('封鎖的人寫的'))
  const bb = await b.put(group, 'memory', 'memory', { title: '他看不到的' })
  assert.equal((await a.mark(bb.id, 'agree')).state, 'kept', '看不到的人不用等他簽')
  await a.call('unfriend', b.id)
  await fails(b.mark(m.id, 'agree'), 'LINK_NOT_FRIEND'); await fails(b.put(ab, 'trail', 'step', { title: 'x' }), 'LINK_NOT_FRIEND')
  assert.ok((await b.trail(ab)).items.length > 0, '不是好友之後，以前的還看得到')
  await fails(a.trail(ab), 'LINK_FORBIDDEN')
  ok('封鎖的人寫的看不到；不是好友之後只能看')

  const open_ = await run(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated',p.oid,'execute')`)
  assert.deepEqual(open_, []); ok('內部函式瀏覽器叫不到')
})
await withRoomDatabase('20270420_warmth_link_mini_memory.sql', async ({ load }) => { await load(); await load(); ok('同一個 migration 跑兩次也沒事') })

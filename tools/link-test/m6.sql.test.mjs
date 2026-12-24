// 共同相冊、願望牆、收藏夾在伺服器上的規則：誰能改誰的、每個人的標記、大小上限、不在聊天室和不是好友的人。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const join = async (name) => {
    const p = await person(name), s = await session(p), bind = (x) => (x !== null && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Date) ? JSON.stringify(x) : x)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => bind(args[x])))).rows[0].v }
    p.put = async (room, app, kind, item, opt = {}) => (await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })).item
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: value === null ? null : JSON.stringify(value) })
    p.one = async (room, app, item) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.find((x) => x.id === item)
    p.drop = (item, back = false) => p.rpc('mini_drop', { p_id: item, p_back: back })
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c); const group = (await a.call('group_create', '花蓮三人行', [b.id, c.id])).room   // a 建的，a 能管理

  // ---------- 相冊 ----------
  const book = await b.put(group, 'album', 'album', { title: '海邊' }), pic = await b.put(group, 'album', 'photo', { parent: book.id, title: '第一眼看到海', data: { blob: id(), thumb: id(), w: 1600, h: 1200, c: '#8899aa', hash: 'f'.repeat(32), taken: '2026-12-14T17:05' } })
  await fails(c.put(group, 'album', 'photo', { title: '改別人的圖說' }, { id: pic.id, ver: 1 }), 'LINK_FORBIDDEN'); await fails(c.drop(pic.id), 'LINK_FORBIDDEN'); assert.equal((await a.put(group, 'album', 'photo', { title: '海' }, { id: pic.id, ver: 1 })).title, '海', '管理的人可以改')
  assert.equal((await c.put(group, 'album', 'album', { title: '東海岸' }, { id: book.id, ver: 1 })).title, '東海岸', '相冊的名字大家都能改'); await fails(c.drop(book.id), 'LINK_FORBIDDEN')
  await c.mark(pic.id, 'like'); await b.mark(pic.id, 'like'); assert.equal((await a.one(group, 'album', pic.id)).marks.length, 2); await c.mark(pic.id, 'like', null); assert.deepEqual((await a.one(group, 'album', pic.id)).marks.map((m) => m.p), [b.id])
  const said = await c.put(group, 'album', 'note', { parent: pic.id, body: '那時候好安靜' }); await fails(b.put(group, 'album', 'note', { body: '改別人的話' }, { id: said.id, ver: 1 }), 'LINK_FORBIDDEN'); await fails(b.put(group, 'album', 'note', { body: '長'.repeat(501), parent: pic.id }), 'LINK_TOO_BIG')
  await b.drop(book.id); assert.equal(await a.one(group, 'album', pic.id), undefined, '相冊收掉，照片跟著收'); await b.drop(book.id, true); assert.equal((await a.one(group, 'album', pic.id)).title, '海', '復原的時候照片一起回來')
  assert.equal((await b.put(group, 'album', 'photo', { parent: book.id, title: '重送' }, { id: pic.id })).title, '海', '同一張照片送兩次只有一張')
  ok('相冊：照片誰放的誰改，管理的人也可以；留言只有自己能改；一起收掉、一起復原')

  // ---------- 願望牆 ----------
  const wish = await a.put(ab, 'wish', 'wish', { title: '看一次日出', data: { cat: 'see', tags: ['cheap'] } }); await a.mark(wish.id, 'want'); await b.mark(wish.id, 'want')
  await b.put(ab, 'wish', 'wish', { data: { day: '2026-12-31' } }, { id: wish.id, ver: 1 }); assert.deepEqual((await a.one(ab, 'wish', wish.id)).data, { cat: 'see', tags: ['cheap'], day: '2026-12-31' }, '對方也能定日子，只動那一格')
  await a.mark(wish.id, 'say', { t: '冷'.repeat(120) }); await b.mark(wish.id, 'say', { t: '值得' }); const w = await a.one(ab, 'wish', wish.id); assert.deepEqual(w.marks.filter((m) => m.k === 'say').map((m) => m.v.t.length).sort((x, y) => x - y), [2, 120], '一個人一句，互相不蓋掉'); assert.equal(w.marks.filter((m) => m.k === 'want').length, 2)
  await b.mark(wish.id, 'say', { t: '下次還要' }); assert.equal((await a.one(ab, 'wish', wish.id)).marks.filter((m) => m.k === 'say' && m.p === b.id)[0].v.t, '下次還要'); await fails(b.mark(wish.id, 'say', { t: '長'.repeat(400) }), 'LINK_TOO_BIG'); await fails(b.mark(wish.id, 'want', { x: '長'.repeat(60) }), 'LINK_TOO_BIG'); await fails(b.mark(wish.id, 'nope'), 'LINK_BAD')
  ok('願望牆：兩個人都能改，我也想、我想說各是各的，太長的不收')

  // ---------- 收藏夾 ----------
  const pile = await b.put(group, 'clips', 'box', { title: '花蓮行程' }), clip = await b.put(group, 'clips', 'clip', { title: '早餐店', body: '五點半開門', data: { t: 'link', url: 'https://example.com/a', tags: ['花蓮'], box: pile.id, why: '我查過了' } })
  await fails(c.put(group, 'clips', 'clip', { title: '改別人剪的' }, { id: clip.id, ver: 1 }), 'LINK_FORBIDDEN'); await fails(c.drop(clip.id), 'LINK_FORBIDDEN'); assert.equal((await c.put(group, 'clips', 'box', { title: '花蓮' }, { id: pile.id, ver: 1 })).title, '花蓮', '一疊的名字大家都能改'); await fails(c.drop(pile.id), 'LINK_FORBIDDEN')
  await c.mark(clip.id, 'seen'); await c.mark(clip.id, 'star'); assert.deepEqual((await b.one(group, 'clips', clip.id)).marks.map((m) => m.k).sort(), ['seen', 'star']); await c.mark(clip.id, 'seen', null); assert.deepEqual((await b.one(group, 'clips', clip.id)).marks.map((m) => m.k), ['star'], '標成沒看過')
  await a.drop(pile.id); assert.equal((await b.one(group, 'clips', clip.id)).title, '早餐店', '一疊拿掉，裡面的剪報還在'); await a.drop(pile.id, true)
  await fails(b.put(group, 'clips', 'clip', { body: '長'.repeat(8001) }), 'LINK_TOO_BIG'); assert.equal((await b.put(group, 'clips', 'clip', { title: '長'.repeat(200) })).title.length, 120, '標題最多 120 個字'); await fails(b.put(group, 'clips', 'clip', { data: { url: 'https://example.com/' + 'a'.repeat(6000) } }), 'LINK_TOO_BIG')
  await db.query(`insert into warmth_mini_items(id, room_id, app, kind, author, title) select gen_random_uuid(), $1, 'clips', 'box', $2, 'x' || g from generate_series(1, 59) g`, [group, b.id]); await fails(b.put(group, 'clips', 'box', { title: '第六十一疊' }), 'LINK_LIMIT')
  ok('收藏夾：剪的人和管理的人才能改，看過和星號各是各的；拿掉一疊，剪報還在；有上限')

  // ---------- 外面的人、離開的人、不是好友了 ----------
  for (const [app, item] of [['album', pic.id], ['wish', wish.id], ['clips', clip.id]]) { const room = app === 'wish' ? ab : group; await fails(z.rpc('mini', { p_room: room, p_app: app, p_since: 0 }), 'LINK_FORBIDDEN'); await fails(z.mark(item, app === 'album' ? 'like' : 'star'), 'LINK_FORBIDDEN'); await fails(z.put(room, app, { album: 'album', wish: 'wish', clips: 'box' }[app], { title: '闖入' }), 'LINK_FORBIDDEN'); assert.equal((await z.rpc('mini_get', { p_ids: [item] })).items.length, 0) }
  await a.call('kick', group, b.id, false); await fails(b.rpc('mini', { p_room: group, p_app: 'clips', p_since: 0 }), 'LINK_FORBIDDEN'); await fails(b.put(group, 'clips', 'clip', { title: '回來改' }, { id: clip.id, ver: 1 }), 'LINK_FORBIDDEN'); assert.equal((await c.one(group, 'clips', clip.id)).author, b.id, '離開的人剪的還在，也看得出是誰')
  await a.call('unfriend', b.id); assert.equal((await b.one(ab, 'wish', wish.id)).title, '看一次日出', '不是好友了還看得到以前的'); for (const p of [a, b]) { await fails(p.put(ab, 'wish', 'wish', { title: '再約' }), 'LINK_'); await fails(p.put(ab, 'wish', 'wish', { title: '改' }, { id: wish.id, ver: 2 }), 'LINK_'); await fails(p.mark(wish.id, 'want', null), 'LINK_') }
  ok('外面的人什麼都碰不到；離開的人留下的東西還在；不是好友了只能看')
})

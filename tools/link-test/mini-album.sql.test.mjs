// 共同相冊、拼貼、回憶冊、週報的規則：放照片、縮圖、搬移、刪除與空間、全員同意才算完成、週報交稿前互相看不到。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270421_warmth_link_mini_album.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const val = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.c = s.c
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) && !(args[x] instanceof Date) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.put = (room, app, kind, item, opt = {}) => p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })
    p.photo = (room, item = {}, opt = {}) => p.rpc('album_put', { p_room: room, p_id: opt.id ?? id(), p_data: opt.data ?? JPG, p_thumb: opt.thumb === undefined ? THUMB : opt.thumb, p_item: item })
    p.sync = async (room, app, since = 0) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: since })).items
    p.one = async (room, app, x) => (await p.sync(room, app)).find((i) => i.id === x)
    p.mark = (x, kind, value = true) => p.rpc('mini_mark', { p_id: x, p_kind: kind, p_value: JSON.stringify(value) })
    return p
  }
  const pal = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const pad = (n) => 'data:image/jpeg;base64,' + 'A'.repeat(n) + '=', JPG = pad(4000), THUMB = pad(400)
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await pal(a, b); await pal(a, c)
  const group = (await a.call('group_create', '日系同好', [b.id, c.id])).room
  const bytes = (room) => val('select bytes::integer v from public.warmth_mini_rooms where room_id=$1', room)

  // ---------- 放照片：原圖、縮圖、那一列一起成立 ----------
  const trip = (await a.put(ab, 'album', 'album', { title: '十二月的海' })).item
  const p1 = (await a.photo(ab, { body: '等日出', parent: trip.id, data: { w: 1600, h: 1200, at: 1 } })).item
  assert.equal(p1.data.blob, p1.id); assert.equal(p1.body, '等日出'); assert.equal(p1.parent, trip.id)
  assert.equal((await a.photo(ab, { body: '重送' }, { id: p1.id })).again, true)
  assert.equal(await val('select count(*)::int v from public.warmth_mini_blobs where room_id=$1', ab), 1)
  assert.equal(await bytes(ab), JPG.length + THUMB.length)
  assert.deepEqual(await b.rpc('album_thumbs', { p_ids: [p1.id, id()] }), { [p1.id]: THUMB })
  assert.equal((await b.rpc('mini_blob', { p_id: p1.id })).data, JPG)
  assert.deepEqual(await z.rpc('album_thumbs', { p_ids: [p1.id] }), {})
  await fails(z.photo(ab), 'LINK_FORBIDDEN')
  await fails(a.photo(ab, {}, { data: 'data:image/svg+xml;base64,AAAA' }), 'LINK_BAD')
  await fails(a.photo(ab, {}, { thumb: 'https://x.test/a.jpg' }), 'LINK_BAD')
  await fails(a.photo(ab, {}, { data: pad(730000) }), 'LINK_TOO_BIG')
  await fails(b.photo(ab, {}, { id: p1.id }), 'LINK_BAD')
  await fails(a.photo(ab, { parent: id() }), 'LINK_GONE')
  assert.equal(await bytes(ab), JPG.length + THUMB.length, '沒放成就不留檔案、不占空間')
  assert.deepEqual(Object.keys(await a.photo(ab, null)), ['id'], '只放檔案，不進相冊')
  ok('放照片一次成立，重送不會變兩張，外人拿不到縮圖')

  // ---------- 搬移、拿掉相冊、刪除、空間 ----------
  const g1 = (await b.photo(group, { data: { at: 2 } })).item, g2 = (await c.photo(group, { data: { at: 3 } })).item
  const galbum = (await b.put(group, 'album', 'album', { title: '漫展' })).item
  assert.equal((await b.rpc('album_move', { p_ids: [g1.id, g2.id], p_album: galbum.id })).n, 1, '一般成員只搬得動自己放的')
  assert.equal((await a.rpc('album_move', { p_ids: [g1.id, g2.id], p_album: galbum.id })).n, 1, '群主搬得動別人的')
  await fails(a.rpc('album_move', { p_ids: [g1.id], p_album: trip.id }), 'LINK_GONE')
  await fails(z.rpc('album_move', { p_ids: [g1.id], p_album: null }), 'LINK_FORBIDDEN')
  await fails(c.rpc('album_close', { p_id: galbum.id }), 'LINK_FORBIDDEN')
  assert.equal((await b.rpc('album_close', { p_id: galbum.id, p_all: true })).kept, 1, '連照片一起刪時，別人放的留著')
  let s = await a.sync(group, 'album')
  assert.ok(!s.some((x) => x.id === galbum.id || x.id === g1.id)); assert.equal(s.find((x) => x.id === g2.id).parent, undefined)
  assert.equal((await b.rpc('album_drop', { p_ids: [g2.id] })).n, 0); assert.equal((await c.rpc('album_drop', { p_ids: [g2.id] })).n, 1)
  assert.deepEqual((await c.rpc('album_bin', { p_room: group })).items.map((x) => x.id), [g2.id])
  assert.equal((await a.rpc('album_bin', { p_room: group })).items.length, 2)
  await c.rpc('album_drop', { p_ids: [g2.id], p_back: true }); assert.ok(await a.one(group, 'album', g2.id))
  const before = await bytes(group); await b.rpc('album_purge', { p_ids: [g1.id, g2.id] })
  assert.equal(await bytes(group), before - JPG.length - THUMB.length, '永久刪除馬上還空間，還在用的不動')
  // 拼貼還在用的照片：相冊那一列不見了，檔案要留著
  const used = (await a.photo(ab, { data: {} })).item
  await b.put(ab, 'collage', 'collage', { title: '海', data: { e_1: { t: 'pic', b: used.id } } })
  await a.rpc('album_drop', { p_ids: [used.id] }); await a.rpc('album_purge', { p_ids: [used.id] })
  assert.equal((await b.rpc('mini_blob', { p_id: used.id })).id, used.id)
  ok('搬移、收起相冊、最近刪除、永久刪除：權限與空間都對')

  // ---------- 回憶冊：每個人同意才算完成 ----------
  const book = (await a.put(ab, 'yearbook', 'book', { title: '十二月', state: 'done', data: { order: ['c'], p_c: { k: 'cover' } } })).item
  assert.equal(book.state, undefined, '新增時填 done 沒有用'); assert.deepEqual(book.marks.map((m) => m.p), [a.id])
  await fails(a.put(ab, 'yearbook', 'book', { state: 'done' }, { id: book.id, ver: 1 }), 'LINK_FORBIDDEN')
  await b.mark(book.id, 'agree')
  assert.equal((await a.one(ab, 'yearbook', book.id)).state, undefined, '還在編輯：提早同意不算')
  let v = (await a.put(ab, 'yearbook', 'book', { data: { p_c: { k: 'cover', t: '海' } } }, { id: book.id, ver: 1 })).item
  assert.deepEqual(v.marks.map((m) => m.p), [a.id], '改了內容，對方的同意要重來')
  v = (await a.put(ab, 'yearbook', 'book', { state: 'ask' }, { id: book.id, ver: v.ver })).item; assert.equal(v.state, 'ask')
  await b.mark(book.id, 'agree'); v = await a.one(ab, 'yearbook', book.id); assert.equal(v.state, 'done')
  await b.mark(book.id, 'agree', null); assert.equal((await a.one(ab, 'yearbook', book.id)).state, 'ask', '收回同意就不算完成')
  await b.mark(book.id, 'agree'); v = await a.one(ab, 'yearbook', book.id); assert.equal(v.state, 'done')
  v = (await b.put(ab, 'yearbook', 'book', { data: { p_c: { k: 'cover', t: '改' } } }, { id: book.id, ver: v.ver })).item
  assert.equal(v.state, undefined); assert.deepEqual(v.marks.map((m) => m.p), [b.id])
  // 群組：書裡有誰的照片、寫到誰，就要誰同意
  const gb = (await b.put(group, 'yearbook', 'book', { title: '社團', data: { p_1: { k: 'photo', b: g2.id } } })).item
  await b.put(group, 'yearbook', 'book', { state: 'ask' }, { id: gb.id, ver: 1 })
  await a.mark(gb.id, 'agree'); assert.equal((await b.one(group, 'yearbook', gb.id)).state, 'ask', '照片是 Haru 放的，要等他')
  await c.mark(gb.id, 'agree'); assert.equal((await b.one(group, 'yearbook', gb.id)).state, 'done')
  ok('回憶冊：全員同意才完成，改了要重來，收回就退回')

  // ---------- 週報：交稿前互相看不到，兩份都到就出刊 ----------
  const wid = id(), week = { title: '第 52 週', slot: '2026-W52', data: { from: '2026-12-21', to: '2026-12-27' } }
  await a.put(ab, 'weekly', 'week', week, { id: wid }); assert.equal((await b.put(ab, 'weekly', 'week', week, { id: wid })).again, true)
  await fails(a.put(ab, 'weekly', 'week', { state: 'done' }, { id: wid, ver: 1 }), 'LINK_FORBIDDEN')
  const mine = (await a.put(ab, 'weekly', 'part', { parent: wid, body: '秘密的一句話', data: { items: [{ k: 'todo', t: '買票' }] } })).item
  let seen = (await b.sync(ab, 'weekly')).find((x) => x.id === mine.id)
  assert.equal(seen.sealed, 'both'); assert.equal(seen.body, ''); assert.deepEqual(seen.data, {}); assert.ok(!JSON.stringify(await b.sync(ab, 'weekly')).includes('買票'))
  await fails(b.put(ab, 'weekly', 'part', { body: '改別人的' }, { id: mine.id, ver: 1 }), 'LINK_FORBIDDEN')
  const rev = (await a.rpc('mini', { p_room: ab, p_app: 'weekly', p_since: 0 })).rev; await b.put(ab, 'weekly', 'part', { parent: wid, body: '我也好了' })
  assert.ok((await a.sync(ab, 'weekly', rev)).some((x) => x.id === wid && x.state === 'done'), '出刊要跟著增量同步過去')
  seen = await b.sync(ab, 'weekly'); assert.equal(seen.find((x) => x.id === mine.id).body, '秘密的一句話'); assert.equal(seen.find((x) => x.id === wid).state, 'done')
  assert.equal((await a.rpc('weekly_mine', { p_from: '2026-01-01', p_to: '2100-01-01' })).items.length, 1); assert.equal((await z.rpc('weekly_mine', { p_from: '2026-01-01', p_to: '2100-01-01' })).items.length, 0)
  const gw = id(); await a.put(group, 'weekly', 'week', { ...week }, { id: gw })
  const ga = (await a.put(group, 'weekly', 'part', { parent: gw, body: '甲' })).item; await fails(a.put(group, 'weekly', 'week', { state: 'done' }, { id: gw, ver: 1 }), 'LINK_FORBIDDEN')
  await b.put(group, 'weekly', 'part', { parent: gw, body: '乙' }); await fails(c.put(group, 'weekly', 'week', { state: 'done' }, { id: gw, ver: 1 }), 'LINK_FORBIDDEN')
  assert.equal((await c.one(group, 'weekly', ga.id)).sealed, 'both'); await b.put(group, 'weekly', 'week', { state: 'done' }, { id: gw, ver: 1 })
  assert.equal((await c.one(group, 'weekly', ga.id)).body, '甲', '出刊之後大家都看得到')
  ok('週報：沒交稿看不到別人的，兩個人都交了自動出刊，群組至少兩份')

  // ---------- 這段時間做過的事 ----------
  const task = (await a.put(ab, 'todo', 'task', { title: '訂位' })).item; await b.put(ab, 'todo', 'task', { state: 'done' }, { id: task.id, ver: 1 }); await a.put(ab, 'todo', 'task', { title: '沒做完' })
  await a.put(ab, 'capsule', 'capsule', { title: '給以後', body: 'x', opens: '2040-01-01T00:00:00Z' })
  const mem = (await a.put(ab, 'memory', 'memory', { title: '第一次見面' })).item, span = { p_room: ab, p_from: new Date(Date.now() - 864e5), p_to: new Date(Date.now() + 864e5) }
  const keys = async (p) => (await p.rpc('weekly_finds', span)).items.map((x) => x.k + ':' + (x.t || ''))
  let found = await keys(b); assert.ok(found.includes('todo:訂位') && found.includes('photo:')); assert.ok(!found.some((x) => /沒做完|給以後|第一次見面/.test(x)))
  await b.mark(mem.id, 'agree'); assert.ok((await keys(b)).includes('memory:第一次見面'), '共同記憶要兩個人都同意')
  const day0 = new Date().toISOString().slice(0, 10), dy = (await a.put(ab, 'diary', 'book', { title: '日記', data: { mode: 'swap' } })).item
  await a.put(ab, 'diary', 'entry', { parent: dy.id, slot: day0, body: '還沒打開的日記' }); const diary = async (p) => (await p.rpc('weekly_finds', span)).items.filter((x) => x.k === 'diary').map((x) => x.s)
  assert.deepEqual(await diary(a), [], '對方還沒打開之前，自己的也不能拿去做書'); assert.deepEqual(await diary(b), [])
  await b.put(ab, 'diary', 'entry', { parent: dy.id, slot: day0, body: '我的這一頁' }); assert.equal((await diary(a)).length, 2)
  await fails(z.rpc('weekly_finds', span), 'LINK_FORBIDDEN'); await fails(a.rpc('weekly_finds', { ...span, p_from: new Date(0) }), 'LINK_BAD')
  ok('做過的事：只列看得到、真的完成的')

  // ---------- 解除好友、封鎖、匯出、內部函式 ----------
  await a.call('unfriend', b.id)
  await fails(b.photo(ab), 'LINK_NOT_FRIEND'); await fails(b.rpc('album_drop', { p_ids: [p1.id] }), 'LINK_NOT_FRIEND'); await fails(b.rpc('album_move', { p_ids: [p1.id], p_album: null }), 'LINK_NOT_FRIEND')
  assert.equal((await b.one(ab, 'album', p1.id)).body, '等日出', '還看得到，不能改')
  await fails(a.rpc('album_bin', { p_room: ab }), 'LINK_FORBIDDEN')
  const bp = (await b.photo(group, { data: {} })).item, day = { p_room: group, p_from: span.p_from, p_to: span.p_to }, has = async () => (await a.rpc('weekly_finds', day)).items.some((x) => x.id === bp.id)
  assert.ok(await has()); await a.call('block', b.id); assert.ok(!(await has())); assert.ok(!(await a.one(group, 'album', bp.id)))
  await b.rpc('album_drop', { p_ids: [bp.id] }); assert.ok(!(await a.rpc('album_bin', { p_room: group })).items.some((x) => x.author === b.id), '封鎖的人放的照片哪裡都看不到')
  const out = await val('select public.warmth_link__export_album($1) v', a.id)
  assert.ok(out.items.some((x) => x.body === '等日出') && out.files.length >= 2 && !JSON.stringify(out).includes('我也好了'))
  for (const f of ['__export_album', '__book_ok', '__book_who', '__book_refs']) assert.equal((await db.query("select has_function_privilege('authenticated', oid, 'execute') v from pg_proc where proname=$1", ['warmth_link' + f])).rows[0].v, false)
  await assert.rejects(a.c.query('select * from public.warmth_mini_thumbs'), /permission denied/)
  await db.query('delete from auth.users where id=$1', [c.uid]).catch(() => {}); await db.query('delete from public.warmth_link_profiles where id=$1', [c.id])
  assert.equal(await val('select count(*)::int v from public.warmth_mini_blobs where author=$1', c.id), 0)
  ok('解除好友後只能看、匯出只有自己的、內部函式與表格叫不到、註銷清得乾淨')
})

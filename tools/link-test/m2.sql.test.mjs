// 共享筆記、檔案庫在伺服器上的規則：誰能寫、誰能改、版本衝突不蓋掉別人、檔案一段一段放、上限、刪除與復原。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v }
    p.put = (room, app, kind, item, opt = {}) => p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })
    p.sync = (room, app, since = 0) => p.rpc('mini', { p_room: room, p_app: app, p_since: since })
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) })
    p.blob = (room, data, bid = id()) => p.rpc('mini_blob_put', { p_room: room, p_id: bid, p_data: data, p_name: '一段' }).then(() => bid)
    p.drop = (x, back = false) => p.rpc('mini_drop', { p_id: x, p_back: back })
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('予安'), b = await join('阿原'), c = await join('美緒'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c); const group = (await a.call('group_create', '每年一次', [b.id, c.id])).room
  const text = (n) => 'data:text/plain;base64,' + Buffer.alloc(n, 7).toString('base64')

  // ---------- 筆記：大家都能改，舊的版本蓋不掉新的 ----------
  const page = (await a.put(group, 'notes', 'page', { title: '京都五天', body: '第一行\n第二行', pos: 1024, data: { icon: 'plane' } })).item
  assert.equal((await b.put(group, 'notes', 'page', { body: '第一行，改過\n第二行' }, { id: page.id, ver: 1 })).item.ver, 2)
  const late = await c.put(group, 'notes', 'page', { body: '第一行\n第二行，也改過' }, { id: page.id, ver: 1 })
  assert.equal(late.conflict, true); assert.equal(late.item.body, '第一行，改過\n第二行', '用舊的版本存：不蓋掉，把現在的內容給回去讓前端合併')
  assert.equal((await c.rpc('mini_past', { p_id: page.id })).past[0].body, '第一行\n第二行')
  await a.put(group, 'notes', 'page', { body: '字'.repeat(60000) }, { id: page.id, ver: 2 }); await fails(a.put(group, 'notes', 'page', { body: '字'.repeat(60001) }, { id: page.id, ver: 3 }), 'LINK_TOO_BIG')
  await b.mark(page.id, 'at', { i: 3, s: '第二行' }); await b.mark(page.id, 'star'); assert.equal((await c.sync(group, 'notes')).items.find((x) => x.id === page.id).marks.length, 2); await fails(b.mark(page.id, 'at', { i: 1, s: 'x'.repeat(200) }), 'LINK_TOO_BIG')
  for (const f of [() => z.sync(group, 'notes'), () => z.put(group, 'notes', 'page', { title: '闖入' }), () => z.put(group, 'notes', 'page', { title: '闖入' }, { id: page.id, ver: 3 }), () => z.rpc('mini_past', { p_id: page.id }), () => z.mark(page.id, 'star'), () => z.drop(page.id)]) await fails(f(), 'LINK_FORBIDDEN')
  ok('筆記：成員都能改、舊版本存不進去、六萬字為止、在寫哪裡的標記有上限、外人什麼都做不了')

  // ---------- 版次：別人改不了 ----------
  const ed = (await b.put(group, 'notes', 'edition', { parent: page.id, pos: 1, data: { b: id(), v: 1, pics: Array.from({ length: 60 }, () => id()) } })).item
  await fails(a.put(group, 'files', 'version', { title: 'x' }, { id: ed.id, ver: 1 }), 'LINK_FORBIDDEN'); await fails(c.put(group, 'notes', 'edition', { title: '偷改' }, { id: ed.id, ver: 1 }), 'LINK_FORBIDDEN'); await fails(c.drop(ed.id), 'LINK_FORBIDDEN')
  assert.equal((await a.put(group, 'notes', 'edition', { title: '交出去的那一版' }, { id: ed.id, ver: 1 })).item.title, '交出去的那一版', '管理者可以')
  const kid = (await c.put(group, 'notes', 'page', { title: '住宿比較', parent: page.id })).item, spot = (await c.put(group, 'notes', 'spot', { title: '我的意見', parent: kid.id })).item
  await fails(b.drop(page.id), 'LINK_FORBIDDEN'); await a.drop(page.id); let s = await b.sync(group, 'notes'); assert.deepEqual(s.items.map((x) => x.id), [], '底下的頁、版次、段落一起收走')
  await a.drop(page.id, true); s = await b.sync(group, 'notes'); assert.deepEqual(s.items.map((x) => x.id).sort(), [page.id, ed.id, kid.id, spot.id].sort()); await c.drop(kid.id); await fails(b.drop(kid.id, true), 'LINK_FORBIDDEN'); await c.drop(kid.id, true)
  ok('筆記：版次只有留的人和管理者能動；刪一頁連底下的一起，刪的人放得回來，別人放不回來')

  // ---------- 檔案：抽屜和名字大家整理，內容只有放的人能換 ----------
  const box = (await b.put(ab, 'files', 'folder', { title: '合約', data: { tone: 1 } })).item, p1 = await a.blob(ab, text(539973)), p2 = await a.blob(ab, text(1000)), th = await a.blob(ab, 'data:image/jpeg;base64,/9j/4AAQ')
  await fails(a.blob(ab, text(540001)), 'LINK_TOO_BIG'); for (const bad of ['data:text/html;base64,PGI+', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:text/plain,abc', 'data:text/plain;base64,<b>', 'x']) await fails(a.blob(ab, bad), 'LINK_BAD')
  await a.blob(ab, text(5), p1); assert.equal((await b.rpc('mini_blob', { p_id: p1 })).data.length, text(539973).length, '同一段重送：還是原本那一段')
  const file = (await a.put(ab, 'files', 'file', { title: '租約', parent: box.id })).item, v1 = (await a.put(ab, 'files', 'version', { title: '租約.pdf', parent: file.id, data: { s: 540973, p: [p1, p2], t: th, m: 'application/pdf' } })).item
  assert.equal((await b.put(ab, 'files', 'file', { title: '租約 2027', body: '簽好的那份' }, { id: file.id, ver: 1 })).item.title, '租約 2027')
  await fails(c.rpc('mini_blob', { p_id: p1 }), 'LINK_FORBIDDEN'); await fails(c.sync(ab, 'files'), 'LINK_FORBIDDEN'); await fails(z.rpc('mini_blob', { p_id: p1 }), 'LINK_FORBIDDEN')
  const gf = (await b.put(group, 'files', 'file', { title: '花費' })).item, gv = (await b.put(group, 'files', 'version', { title: '花費.xlsx', parent: gf.id, data: { s: 9, p: [] } })).item
  await fails(c.put(group, 'files', 'version', { data: { p: [id()] } }, { id: gv.id, ver: 1 }), 'LINK_FORBIDDEN'); await fails(c.drop(gv.id), 'LINK_FORBIDDEN'); await fails(c.drop(gf.id), 'LINK_FORBIDDEN')
  const gv2 = (await c.put(group, 'files', 'version', { title: '花費.xlsx', parent: gf.id, body: '補上車錢', data: { s: 10, p: [] } })).item; assert.equal(gv2.author, c.id, '誰都可以放新的一版，原本那一版還在'); await a.drop(gv.id); await b.mark(gf.id, 'star'); await fails(b.mark(box.id, 'star'), 'LINK_BAD')
  const many = Array.from({ length: 39 }, () => id()); await a.put(ab, 'files', 'version', { title: '大檔.mov', parent: file.id, body: '改'.repeat(500), data: { s: 20 * 1048576, m: 'video/quicktime', f: 'f'.repeat(32), t: id(), p: many, v: Array(48).fill(.99), x: '字'.repeat(420), w: 1920, h: 1080, d: 61.5, g: { m: 123456789, p: a.id, t: Date.now() } } }); await fails(a.put(ab, 'files', 'version', { parent: file.id, data: { x: '字'.repeat(6000) } }), 'LINK_TOO_BIG')
  ok('檔案：一段最大 72 萬字、不收網頁和向量圖、重送不會蓋掉；名字大家改得到，內容只有放的人和管理者')

  // ---------- 空間、刪除 ----------
  const used = async () => (await a.rpc('mini_apps', { p_room: ab })).bytes, before = await used(); assert.equal(before, text(539973).length + text(1000).length + 'data:image/jpeg;base64,/9j/4AAQ'.length)
  await b.rpc('mini_blob_drop', { p_id: p2 }); assert.equal(await used(), before - text(1000).length, '兩個人的聊天，兩個人都是管理者'); const own = await b.blob(group, text(10)); await fails(c.rpc('mini_blob_drop', { p_id: own }), 'LINK_FORBIDDEN'); await a.rpc('mini_blob_drop', { p_id: own })
  await b.drop(box.id); assert.equal((await a.sync(ab, 'files')).items.length, 0, '抽屜、檔案、每一版一起'); await fails(a.put(ab, 'files', 'version', { parent: file.id, data: {} }), 'LINK_GONE'); await b.drop(box.id, true); assert.equal((await a.sync(ab, 'files')).items.length, 4); void v1
  await db.query("update warmth_mini_items set changed = now() - interval '31 days', gone = true, editor = $2 where id = $1", [box.id, (await db.query('select user_id from warmth_link_profiles where pid = $1', [b.id]).catch(() => ({ rows: [{}] }))).rows[0].user_id ?? b.uid ?? b.id]); await fails(b.drop(box.id, true), 'LINK_GONE')
  await db.query('update warmth_mini_rooms set bytes = 200 * 1024 * 1024 - 100 where room_id = $1', [ab]); await fails(a.blob(ab, text(1000)), 'LINK_LIMIT')
  ok('空間：刪掉就還回去、滿了就不收；抽屜刪掉連裡面一起，三十天內放得回來')

  // ---------- 一天的量、離開的人 ----------
  const left = await b.blob(group, text(8)); let n = 0; for (; n < 300; n++) try { await c.blob(group, text(4)) } catch (e) { assert.ok(e.message.startsWith('LINK_RATE') && e.message.includes('今天'), e.message); break } assert.ok(n >= 150 && n < 300, '一天有上限：' + n)
  await a.rpc('remove', { p_room: group, p_id: c.id }).catch(() => a.rpc('remove', { p_room: group, p_user: c.id })); await fails(c.sync(group, 'files'), 'LINK_FORBIDDEN'); await fails(c.put(group, 'files', 'file', { title: 'x' }), 'LINK_FORBIDDEN'); await fails(c.rpc('mini_blob', { p_id: left }), 'LINK_FORBIDDEN')
  ok('一天放的段數有上限；離開聊天室的人拿不到任何東西')
})

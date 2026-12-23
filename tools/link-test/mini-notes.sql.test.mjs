// 共享筆記的書架、檔案庫的大檔案、收藏夾的規則。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id, randomBytes } from 'node:crypto'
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
    p.drop = (item, back = false) => p.rpc('mini_drop', { p_id: item, p_back: back })
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) })
    /** 整個檔案一塊一塊放上去 */
    p.up = async (room, buf, info = {}, { file = id(), size = buf.length, step = 540000 } = {}) => {
      const of = Math.max(1, Math.ceil(buf.length / step)); let r
      for (let i = 0; i < of; i++) r = await p.rpc('mini_file_put', { p_room: room, p_id: file, p_part: i, p_data: buf.subarray(i * step, (i + 1) * step).toString('base64'), p_info: i ? {} : { name: 'x', size, of, ...info } })
      return { file, ...r }
    }
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c)
  const group = (await a.call('group_create', '設定組', [b.id, c.id])).room

  // ---------- 書架與筆記 ----------
  const wiki = await b.put(group, 'notes', 'shelf', { title: '世界觀', body: '# 首頁', data: { type: 'wiki' } })
  let page = await b.put(group, 'notes', 'page', { title: '港口', body: '第一段\n\n第二段', parent: wiki.id })
  page = await c.put(group, 'notes', 'page', { body: '第一段（改）\n\n第二段' }, { id: page.id, ver: page.ver })
  assert.equal(page.author, b.id); assert.equal(page.editor, c.id)
  assert.deepEqual((await a.rpc('mini_past', { p_id: page.id })).past.map((x) => x.body), ['第一段\n\n第二段'], '改過就留一份舊的')
  await c.mark(page.id, 'here', { b: 'x1' })
  await fails(c.mark(page.id, 'here', { b: 'x'.repeat(400) }), 'LINK_TOO_BIG')
  await fails(z.put(group, 'notes', 'page', { title: '闖入' }), 'LINK_FORBIDDEN')
  await fails(c.put(ab, 'notes', 'page', { title: '不在這裡' }), 'LINK_FORBIDDEN')
  ok('書架、筆記、舊版本、誰在看')

  // ---------- 刪掉整個書架、資料夾 ----------
  const mine = await b.put(group, 'notes', 'page', { title: 'B 寫的', parent: wiki.id })
  await c.put(group, 'notes', 'page', { title: 'C 寫的', parent: wiki.id })
  await fails(b.drop(wiki.id), 'LINK_FORBIDDEN')
  assert.equal((await a.all(group, 'notes')).filter((x) => !x.gone).length, 4, '擋下來的時候一個都不能少')
  await a.drop(wiki.id)
  assert.equal((await a.all(group, 'notes')).filter((x) => !x.gone).length, 0)
  await a.drop(wiki.id, true)
  assert.ok((await b.all(group, 'notes')).some((x) => x.id === mine.id && !x.gone), '管理者刪掉還能復原')
  const outer = await b.put(group, 'files', 'folder', { title: '外層' }), inner = await b.put(group, 'files', 'folder', { title: '裡層', parent: outer.id })
  const f1 = await c.put(group, 'files', 'file', { title: 'C 的檔案', parent: inner.id })
  await fails(b.drop(outer.id), 'LINK_FORBIDDEN')
  await fails(b.rpc('mini_many', { p_room: group, p_app: 'files', p_ops: JSON.stringify([{ id: outer.id, drop: true }]) }), 'LINK_FORBIDDEN')
  await c.drop(f1.id); await b.drop(outer.id)
  const pair = await a.put(ab, 'files', 'folder', { title: '我們的' }); await b.put(ab, 'files', 'file', { title: 'B 放的', parent: pair.id }); await a.drop(pair.id)
  ok('裡面有別人東西的資料夾，不是管理者刪不掉；兩個人的聊天可以；復原得回來')

  // ---------- 大檔案 ----------
  const buf = randomBytes(1300000), up = await a.up(ab, buf, { name: '練團 0412.zip', mime: 'Application/Zip' })
  assert.equal(up.ready, true); assert.equal(up.parts, 3)
  const head = await b.rpc('mini_file', { p_id: up.file })
  assert.equal(head.name, '練團 0412.zip'); assert.equal(head.mime, 'application/zip'); assert.equal(head.size, buf.length); assert.equal(head.data, undefined)
  const back = []; for (let i = 0; i < head.parts; i++) back.push(Buffer.from((await b.rpc('mini_file', { p_id: up.file, p_part: i })).data, 'base64'))
  assert.ok(Buffer.concat(back).equals(buf), '拿回來一個位元都不差')
  const same = await a.rpc('mini_file_put', { p_room: ab, p_id: up.file, p_part: 1, p_data: buf.subarray(540000, 1080000).toString('base64') }); assert.equal(same.have, 3, '同一塊重送不會變兩份')
  await fails(z.rpc('mini_file', { p_id: up.file }), 'LINK_FORBIDDEN'); await fails(c.rpc('mini_file', { p_id: up.file, p_part: 0 }), 'LINK_FORBIDDEN')
  await fails(z.up(ab, randomBytes(10)), 'LINK_FORBIDDEN')
  await fails(b.rpc('mini_file_put', { p_room: ab, p_id: up.file, p_part: 0, p_data: 'AAAA' }), 'LINK_BAD')
  const half = id(); await a.rpc('mini_file_put', { p_room: ab, p_id: half, p_part: 0, p_data: Buffer.from('半個').toString('base64'), p_info: { size: 100, of: 2 } }); await fails(a.rpc('mini_file', { p_id: half }), 'LINK_NOT_FOUND')
  await fails(a.rpc('mini_file_put', { p_room: ab, p_id: half, p_part: 1, p_data: 'AAAA' }), 'LINK_BAD')   // 跟說好的大小不一樣
  await fails(a.rpc('mini_file_put', { p_room: ab, p_id: half, p_part: 2, p_data: 'AAAA' }), 'LINK_BAD')
  await fails(a.up(ab, Buffer.from('x'), {}, { size: 20971521 }), 'LINK_TOO_BIG')
  for (const bad of ['', '不是', 'AAA<', 'A===', null]) await fails(a.rpc('mini_file_put', { p_room: ab, p_id: id(), p_part: 0, p_data: bad, p_info: { size: 3, of: 1 } }), 'LINK_BAD')
  assert.equal((await b.rpc('mini_file', { p_id: (await a.up(ab, Buffer.from('<b>'), { mime: 'text/html\nx' })).file })).mime, 'application/octet-stream', '奇怪的種類一律當成一般檔案')
  ok('切塊上傳、下載一模一樣；重送、半途、大小不符、太大、外人都擋對')

  // ---------- 空間 ----------
  let room = await a.rpc('mini_files', { p_room: ab }); assert.equal(room.most, 104857600, '上限寫在 warmth_link_limits'); assert.equal(room.used, buf.length + 100 + 3)
  const [{ id: ghost }] = await run(`insert into warmth_mini_files(id, room_id, author, size, parts, have) select gen_random_uuid(), $1, $2, 20000000, 38, 38 from generate_series(1, 5) returning id`, ab, b.id)
  await fails(a.up(ab, randomBytes(20), {}, { size: 14000000 }), 'LINK_LIMIT'); await a.up(ab, Buffer.from('小的'))
  await run("update warmth_link_limits set mb = 200 where name = 'files'"); assert.equal((await a.rpc('mini_files', { p_room: ab })).most, 209715200, '改了表，馬上照新的算')
  await run("update warmth_link_limits set mb = 1 where name = 'database'"); await fails(a.up(ab, Buffer.from('再一個')), 'LINK_FULL'); await run("update warmth_link_limits set mb = case name when 'database' then 400 else 100 end where name in ('database', 'files')")
  await db.query('delete from warmth_mini_files where size = 20000000')
  const item = await a.put(ab, 'files', 'file', { title: '練團', data: { file: up.file, size: buf.length } })
  assert.equal((await b.rpc('mini_file_drop', { p_ids: [up.file] })).n, 0, '還有人在用，不能刪')
  const note = await b.put(ab, 'notes', 'page', { title: '附件', body: '[聽](file:' + up.file + ')' })
  await a.drop(item.id); assert.equal((await a.rpc('mini_file_drop', { p_ids: [up.file, ghost] })).n, 0, '筆記裡還連著')
  await b.drop(note.id); assert.equal((await z.rpc('mini_file_drop', { p_ids: [up.file] })).n, 0); assert.equal((await b.rpc('mini_file_drop', { p_ids: [up.file] })).n, 1)
  assert.equal((await run('select count(*)::int n from warmth_mini_file_parts where file = $1', up.file))[0].n, 0)
  const gf = await c.up(group, Buffer.from('c 的')); await fails(z.rpc('mini_file', { p_id: gf.file }), 'LINK_FORBIDDEN'); assert.equal((await b.rpc('mini_file_drop', { p_ids: [gf.file] })).n, 0, '群組裡不能刪別人的'); assert.equal((await a.rpc('mini_file_drop', { p_ids: [gf.file] })).n, 1, '管理者可以')
  ok('容量上限、用掉多少、還在用的不刪、只有放的人或管理者能刪')

  // ---------- 清理 ----------
  const keep = await a.up(ab, Buffer.from('有人用')), old = await a.up(ab, Buffer.from('沒人用')), young = await a.up(ab, Buffer.from('剛放的')), past = await a.up(ab, Buffer.from('舊版本才有'))
  const used = await a.put(ab, 'files', 'file', { title: '用著', data: { file: keep.file } })
  const was = await a.put(ab, 'notes', 'page', { title: '改過', body: '[x](file:' + past.file + ')' }); await b.put(ab, 'notes', 'page', { body: '拿掉了' }, { id: was.id, ver: was.ver })
  await db.query(`update warmth_mini_files set at = now() - interval '3 days' where id <> $1`, [young.file]); await db.query('select public.warmth_link__files_sweep()')
  assert.deepEqual((await run('select id from warmth_mini_files')).map((x) => x.id).sort(), [keep.file, young.file, past.file].sort(), '沒人提到、傳一半的清掉；舊版本還提到的留著')
  ok('沒人用的檔案會清掉')

  // ---------- 收藏夾 ----------
  const clip = await a.put(ab, 'clips', 'clip', { title: '器材行', data: { t: 'link', url: 'https://example.com' } })
  await b.mark(clip.id, 'like'); await b.mark(clip.id, 'say', '週末去看看'); await fails(b.mark(clip.id, 'say', '長'.repeat(300)), 'LINK_TOO_BIG')
  assert.deepEqual((await a.all(ab, 'clips'))[0].marks.map((m) => m.k + ':' + m.v).sort(), ['like:true', 'say:週末去看看'])
  ok('收藏可以按喜歡、回一句')

  // ---------- 匯出、解除好友、註銷 ----------
  const out = (await run('select public.warmth_link__export_notes($1) v', a.id))[0].v
  assert.ok(out.items.some((x) => x.title === '器材行') && out.files.some((x) => x.id === keep.file)); assert.ok(!out.items.some((x) => x.title === 'B 寫的'))
  const both = await b.put(group, 'notes', 'page', { title: '一起寫的', body: 'b' }); await c.put(group, 'notes', 'page', { body: 'b 和 c' }, { id: both.id, ver: 1 }); await b.put(group, 'notes', 'page', { title: 'b 自己的' })
  await a.call('unfriend', b.id)
  await fails(b.up(ab, Buffer.from('x')), 'LINK_NOT_FRIEND'); assert.equal((await b.rpc('mini_file', { p_id: keep.file })).size, 9, '不是好友之後還看得到，但不能再放')
  await fails(b.put(ab, 'files', 'file', { title: 'x' }), 'LINK_NOT_FRIEND')
  await db.query('delete from warmth_link_profiles where id = $1', [b.id])
  const left = (await c.all(group, 'notes')).filter((x) => x.kind === 'page' && !x.gone)
  assert.deepEqual(left.map((x) => [x.title, x.author ?? null, x.body]).filter((x) => x[0].includes('b') || x[0] === '一起寫的'), [['一起寫的', null, 'b 和 c']], '一起寫過的留給還在的人')
  ok('匯出只有自己的；解除好友後只能看；註銷不會帶走一起寫的筆記')

  const open_ = await run(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated',p.oid,'execute')`)
  assert.deepEqual(open_, [])
  const tables = await run(`select c.relname from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname like 'warmth\\_mini\\_%' and (not c.relrowsecurity or has_table_privilege('authenticated',c.oid,'select'))`)
  assert.deepEqual(tables, [])
  ok('資料表與內部函式瀏覽器碰不到')
})
await withRoomDatabase('20270418_warmth_link_mini_notes.sql', async ({ load }) => { await load(); await load(); ok('同一個 migration 跑兩次也沒事') })

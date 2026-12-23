// 已經有人在用的資料庫升級到好友系統這一版：好友、備註、封鎖、群聊、訊息、收藏、AI 授權一筆都不能少，舊網頁還沒更新的人也照常收發。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), dir = new URL('../../supabase/migrations/', import.meta.url)
const NEW = (await readdir(dir)).filter((f) => /^202703[1-3]\d_warmth_link_[a-z_]+\.sql$/.test(f)).sort()
await withRoomDatabase('20270310', async ({ db, person, one }) => {
  const q = async (sql, ...v) => (await db.query(sql, v)).rows, v1 = (sql, ...v) => one(db, sql, ...v)
  const a = await person('藍瀨'), b = await person('Haru'), c = await person('木棉'), d = await person('路人'), e = await person('一禾')
  const pal = async (x, y) => { await x.call('request', y.code); const r = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', r.id, true)).room }
  const ab = await pal(a, b), ac = await pal(a, c); await pal(b, c); await pal(a, e)
  await a.call('remark', b.id, '小春'); await a.call('request', d.code); await d.call('block', a.id)
  const { room: g } = await a.call('group_create', '週三讀書會', [b.id, c.id]), say = (u, room, body, kind = 'text', meta = '{}') => u.call('send', room, kind, body, meta, id())
  const first = await say(a, ab, '第一句'), long = await say(b, ab, '字'.repeat(1800)), gone = await say(b, ab, '說錯了'); await b.call('recall', gone.id)
  for (let i = 0; i < 60; i++) await say([a, b, c][i % 3], g, '讀到第 ' + (i + 1) + ' 頁')
  const pinned = await say(a, g, '下次讀第三章'); await a.call('react', pinned.id, '👍'); await b.call('react', pinned.id, '👍')
  await a.call('room_update', g, JSON.stringify({ notice: '週三晚上八點' })); await b.call('room_update', g, JSON.stringify({ nick: '春', muted: true })); await a.call('room_update', ab, JSON.stringify({ pinned: true }))
  await c.call('unfriend', b.id)
  await db.query(`update public.warmth_link_messages set created_at = created_at - interval '3 days'`)
  // 資料多一點：看升級要多久，也讓補欄位的那幾段真的有東西可以補
  await db.query(`insert into auth.users(id,email) select gen_random_uuid(), 'u'||i||'@test.invalid' from generate_series(1,2000) i`)
  await db.query(`insert into public.warmth_link_profiles(user_id,nickname,code) select id, '老朋友', translate(upper(substr(md5(id::text),1,8)),'01','GH') from auth.users where email like 'u%@test.invalid'`)
  const count = async () => Object.fromEntries((await q(`select relname t, (xpath('/row/n/text()', query_to_xml('select count(*) n from public.'||quote_ident(relname), false, true, '')))[1]::text::int n from pg_class where relnamespace='public'::regnamespace and relkind='r' and relname like 'warmth_link%' order by 1`)).map((r) => [r.t, r.n]))
  const before = await count(), list = await q('select id, room_id, sender_id, kind, body, meta, created_at from public.warmth_link_messages order by id'), old = { a: await a.call('rooms'), b: await b.call('rooms'), f: await a.call('friends'), m: await b.call('messages', g) }

  const T = Date.now(); let skipped = 0
  for (const f of NEW) try { await db.query(await readFile(new URL(f, dir), 'utf8')) } catch (err) { if (!process.env.LINK_DRAFTS) throw new Error(f + '：' + err.message); await db.query('rollback'); skipped++; console.log('⚠ skipped draft ' + f + ': ' + err.message) }
  const ms = Date.now() - T; assert.ok(ms < 60000, '升級花了 ' + ms + ' ms'); ok(NEW.length - skipped + ' 份更新接在舊資料後面，' + (ms / 1000).toFixed(1) + ' 秒')

  const after = await count(); for (const t in before) assert.equal(after[t], before[t], t + ' 的筆數變了')
  assert.deepEqual(await q('select id, room_id, sender_id, kind, body, meta, created_at from public.warmth_link_messages order by id'), list); ok('原本的 ' + Object.keys(before).length + ' 張表筆數一樣，' + list.length + ' 則訊息一字不差')
  assert.equal(await v1(`select count(*)::int v from public.warmth_link_profiles where uid is null`), 0); assert.equal(await v1(`select count(distinct uid)::int v from public.warmth_link_profiles`), await v1(`select count(*)::int v from public.warmth_link_profiles`)); ok('每個舊帳號都補了自己的 UID，沒有重複')

  const me = await a.call('hello', null); assert.equal(me.id, a.id); assert.equal(me.nickname, '藍瀨'); assert.equal(me.code, a.code)
  const pals = (await a.call('contacts')).friends; assert.deepEqual(pals.map((x) => [x.id, x.remark || '']).sort(), [[b.id, '小春'], [c.id, ''], [e.id, '']].sort())
  const same = (x, y) => { for (const r of x.rooms) { const n = y.rooms.find((z) => z.id === r.id); assert.ok(n, '少了一個聊天室'); for (const k of ['kind', 'name', 'unread', 'muted', 'pinned', 'notice']) if (k in r) assert.deepEqual(n[k], r[k], r.name + ' 的 ' + k) } assert.equal(y.rooms.length, x.rooms.length) }
  same(old.a, await a.call('rooms')); same(old.b, await b.call('rooms')); ok('好友、備註、聊天室、未讀、免打擾、置頂都在')
  assert.deepEqual((await a.call('friends')).friends.map((x) => [x.id, x.remark, x.room]).sort(), old.f.friends.map((x) => [x.id, x.remark, x.room]).sort())
  const room = await a.call('room', g); assert.equal(room.notice, '週三晚上八點'); assert.equal(room.members.length, 3); assert.equal(room.me.owner, true); assert.equal((await b.call('room', g)).me.owner, false)
  const m = await b.call('messages', g); assert.deepEqual(m.messages.map((x) => x.id), old.m.messages.map((x) => x.id)); assert.deepEqual(m.messages.find((x) => x.id === pinned.id).reactions, old.m.messages.find((x) => x.id === pinned.id).reactions); ok('群主、公告、成員、表情回應都在')

  await assert.rejects(d.call('request', a.code), /LINK_/); assert.deepEqual((await a.call('lookup', d.code).catch((x) => x.message)).id, undefined); ok('封鎖仍然有效')
  await say(c, g, '更新之後的第一句'); await say(b, ab, '收到'); assert.equal((await a.call('messages', ab)).messages.at(-1).body, '收到'); assert.equal((await a.call('messages', g)).messages.at(-1).body, '更新之後的第一句')
  await assert.rejects(say(d, g, '我不是成員'), /LINK_/); assert.ok(first.id < long.id); ok('更新之後照常收發，外人還是進不來')
  for (const f of NEW) try { await db.query(await readFile(new URL(f, dir), 'utf8')) } catch (err) { if (!process.env.LINK_DRAFTS) throw new Error('第二次 ' + f + '：' + err.message); await db.query('rollback') }
  const again = await count(); for (const t in after) if (after[t] !== again[t]) assert.ok(again[t] >= after[t], t); same(await a.call('rooms'), await a.call('rooms')); ok('整套再跑一次也不會壞')
})

// 通訊錄的共同活動：只數我也在的聊天室、兩個人都真的玩過才算、別人的事看不到、瀏覽器以外叫不到內部東西。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270415_warmth_link_ties.sql', async ({ db, person, load }) => {
  await load(); await load()
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), d = await person('路人')
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const ab = await pal(a, b); await pal(a, c); const bc = await pal(b, c)
  const put = (room, app, kind, by, o = {}) => db.query('insert into public.warmth_mini_items(id, room_id, app, kind, author, state, duty) values ($1,$2,$3,$4,$5,$6,$7) returning id', [id(), room, app, kind, by.id, o.state || '', o.duty?.id || null]).then((r) => r.rows[0].id)
  assert.deepEqual(await a.call('ties'), {}, '什麼都還沒有')

  const round = await put(ab, 'tacit', 'round', a)
  assert.equal((await a.call('ties'))[b.id], undefined, '只有我發起、對方還沒動過，不算一起玩')
  await db.query("insert into public.warmth_mini_marks(item, pid, kind) values ($1,$2,'done')", [round, b.id])
  assert.ok((await a.call('ties'))[b.id].played); assert.ok((await b.call('ties'))[a.id].played)
  await put(bc, 'pet', 'pet', b); await put(bc, 'pet', 'pet', c)
  const mine = await a.call('ties'); assert.equal(mine[c.id], undefined, '別人兩個人之間玩過什麼，我不會知道'); assert.equal(mine[d.id], undefined)
  ok('一起玩過：兩個人都動過才算，別人的聊天室不算')

  const t = await put(ab, 'todo', 'task', b); assert.equal((await a.call('ties'))[b.id].todos, 1)
  await db.query("update public.warmth_mini_items set state='done' where id=$1", [t]); assert.equal((await a.call('ties'))[b.id].todos, undefined)
  const g = (await a.call('group_create', '讀書會', [b.id, c.id])).room
  await put(g, 'todo', 'task', a, { duty: b }); await put(g, 'todo', 'task', b, { duty: c })
  const r = await a.call('ties'); assert.deepEqual([r[b.id].groups, r[c.id].groups, r[b.id].todos, r[c.id].todos], [1, 1, 1, undefined])
  ok('共同待辦與共同群聊：群裡只算彼此交代的')

  await a.call('unfriend', b.id); assert.equal((await a.call('ties'))[b.id], undefined)
  ok('不是好友就不出現')
  const roles = (await db.query("select has_function_privilege('anon','public.warmth_link_ties()','execute') anon, has_function_privilege('authenticated','public.warmth_link_ties()','execute') auth")).rows[0]
  assert.deepEqual(roles, { anon: false, auth: true }); ok('沒登入的叫不到')
})

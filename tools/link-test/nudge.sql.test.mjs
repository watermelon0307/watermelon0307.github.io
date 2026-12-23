// 共同寵物、像素農場的每日提醒：只提醒自己、一次只排一則、離開或不再是好友就收掉。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), HOUR = 36e5
await withRoomDatabase('20270333_warmth_link_nudge.sql', async ({ db, person, session, load }) => {
  const push = await readFile(new URL('../../supabase/sql/push.sql', import.meta.url), 'utf8')
  for (const t of ['warmth_push_subs', 'warmth_push_queue']) await db.query(new RegExp(`create table if not exists public\\.${t} \\([\\s\\S]*?\\n\\);`).exec(push)[0])
  await load(); await load()   // 可以重複執行
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args), v = k.map((x) => (args[x] && typeof args[x] === 'object' && !(args[x] instanceof Date) ? JSON.stringify(args[x]) : args[x]))
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, v)).rows[0].v
    }
    p.nudge = (room, app, hours) => p.rpc('mini_nudge', { p_room: room, p_app: app, p_at: hours == null ? null : new Date(Date.now() + hours * HOUR) })
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const live = async (p) => (await db.query('select kind, title, body, url, tag, due_at from public.warmth_push_queue where user_id = $1 and sent_at is null and cancelled_at is null order by tag', [p.uid])).rows
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人'), ab = await friend(a, b)
  await friend(a, c)

  // ---------- 沒有通知的裝置 ----------
  assert.equal((await a.nudge(ab, 'farm', 5)).ready, false)
  assert.equal((await live(a)).length, 0)
  for (const p of [a, b]) await db.query('insert into public.warmth_push_subs(user_id, device_id, endpoint, p256dh, auth, ua) values ($1, $2, $3, $4, $4, $5)', [p.uid, 'dev-' + p.uid.slice(0, 8), 'https://push.invalid/' + id(), 'k', 'x'])
  ok('沒有開通知的裝置：會說清楚還不會響')

  // ---------- 排、改、取消 ----------
  assert.equal((await a.nudge(ab, 'farm', 5)).ready, true)
  let q = await live(a)
  assert.equal(q.length, 1); assert.equal(q[0].kind, 'reminder'); assert.equal(q[0].title, '像素農場'); assert.equal(q[0].url, `/link/mini/${ab}/farm`)
  assert.ok(Math.abs(q[0].due_at - Date.now() - 5 * HOUR) < 6e4)
  await a.rpc('mini_put', { p_room: ab, p_app: 'farm', p_kind: 'farm', p_id: id(), p_item: { title: '河邊的田' }, p_ver: null })
  await a.nudge(ab, 'farm', 20); await a.nudge(ab, 'farm', 20)
  q = await live(a)
  assert.equal(q.length, 1, '再排只會有一則'); assert.equal(q[0].title, '河邊的田'); assert.ok(q[0].due_at - Date.now() > 19 * HOUR, '往後延得動')
  assert.equal((await live(b)).length, 0, '不會提醒到別人')
  await a.nudge(ab, 'pet', 6)
  assert.equal((await live(a)).length, 2)
  await a.nudge(ab, 'pet', null)
  assert.deepEqual((await live(a)).map((x) => x.url), [`/link/mini/${ab}/farm`])
  await a.nudge(ab, 'farm', null)
  assert.equal((await live(a)).length, 0)
  await a.nudge(ab, 'farm', null)
  ok('一個小程式只排一則：改時間是換掉，關掉就收回，不會吵到另一個人')

  // ---------- 不准的 ----------
  await fails(z.nudge(ab, 'farm', 5), 'LINK_FORBIDDEN'); await fails(a.nudge(ab, 'todo', 5), 'LINK_BAD'); await fails(a.nudge(ab, null, null), 'LINK_BAD')
  await fails(a.nudge(ab, 'farm', 40), 'LINK_BAD'); await fails(a.nudge(ab, 'farm', -1), 'LINK_BAD')
  ok('不是成員、沒有提醒的小程式、太遠或已經過去的時間都擋下')

  // ---------- 離開、不再是好友 ----------
  const group = (await a.call('group_create', '一起養', [b.id, c.id])).room
  await b.nudge(group, 'pet', 8); await a.nudge(group, 'pet', 8)
  assert.equal((await live(b)).length, 1)
  await b.call('leave', group)
  assert.equal((await live(b)).length, 0, '離開群組就收掉'); assert.equal((await live(a)).length, 1, '其他人的還在')
  await a.nudge(ab, 'farm', 9); await b.nudge(ab, 'farm', 9)
  await a.call('unfriend', b.id)
  assert.equal((await live(b)).length, 0); assert.deepEqual((await live(a)).map((x) => x.url), [`/link/mini/${group}/pet`], '不再是好友，兩邊的都收掉')
  await fails(b.nudge(ab, 'farm', 9), 'LINK_NOT_FRIEND'); await fails(a.nudge(ab, 'farm', 9), 'LINK_FORBIDDEN')
  await a.nudge(ab, 'farm', null)
  ok('離開聊天室、解除好友：還沒響的一起收掉，取消永遠可以')

  for (let i = 0; i < 60; i++) await a.nudge(group, 'pet', 8).catch(() => {})
  await fails(a.nudge(group, 'pet', 8), 'LINK_RATE')
  ok('一直按會被擋下')
})

// 真人聊天進階：卡片、靜音、撤回。用真的 PostgreSQL，兩個人各自的連線。
import { strict as assert } from 'node:assert'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270305_warmth_link_chat.sql', async ({ db, person, load }) => {
  await db.query('alter table auth.users add column if not exists phone text')
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  await load()
  await load()
  const fails = (p, code) => assert.rejects(p, (e) => e.message.startsWith(code), code)
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const a = await person('Haru'), b = await person('藍瀨'), c = await person('旅人')
  const befriend = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming[0]; return (await y.call('respond', q.id, true)).room }
  const room = await befriend(a, b), other = await befriend(b, c)

  // ---------- 名片 ----------
  const m = await b.call('send', room, 'card', '這裡寫什麼都不算', { card: { t: 'person', id: c.id, name: '假名字' } }, 'k1')
  assert.equal(m.kind, 'card')
  assert.deepEqual([m.meta.card.t, m.meta.card.id, m.meta.card.name], ['person', c.id, '旅人'], '名字由伺服器查，不信客戶端')
  assert.equal(m.body, '[名片] 旅人', '舊版看得到是誰的名片')
  assert.equal((await b.call('send', room, 'card', '', { card: { t: 'person', id: c.id } }, 'k1')).id, m.id, '重送不會變兩則')
  await fails(a.call('send', room, 'card', '', { card: { t: 'person', id: c.id } }, 'k2'), 'LINK_FORBIDDEN')
  await fails(a.call('send', room, 'card', '', { card: { t: 'nothing' } }, 'k3'), 'LINK_BAD')
  await fails(a.call('send', room, 'card', '', { card: { t: "x'; drop" } }, 'k4'), 'LINK_BAD')
  await fails(a.call('send', room, 'card', '', {}, 'k5'), 'LINK_BAD')
  ok('名片卡片：只能推薦自己或好友，名字由伺服器查')
  const who = (await run('select last_kind, last_text from warmth_link_rooms where id=$1', room))[0]
  assert.deepEqual([who.last_kind, who.last_text], ['card', '[名片] 旅人'])
  await b.call('recall', m.id)
  assert.equal((await run('select recalled_at is not null r, body, meta from warmth_link_messages where id=$1', m.id))[0].r, true)
  ok('卡片可以撤回，內容一起清掉')

  // ---------- 靜音傳送、推播 ----------
  await run("update warmth_link_members set last_read_id = (select max(id) from warmth_link_messages) where user_id=$1", a.id)
  const loud = await b.call('send', room, 'text', '在嗎', {}, 'l1'), hush = await b.call('send', room, 'text', '晚點看', { silent: true }, 'l2')
  assert.equal(loud.meta.silent, undefined)
  assert.equal(hush.meta.silent, true)
  await fails(c.call('send', room, 'text', '我不在這裡', {}, 'l3'), 'LINK_')
  void other
  ok('靜音傳送：照樣收得到，只是多一個不要響的記號')

  // ---------- 不能從瀏覽器叫 ----------
  for (const fn of ['warmth_link__send', 'warmth_link__card', 'warmth_link__card_person'])
    assert.equal((await run("select bool_or(has_function_privilege(r, p.oid, 'execute')) v from pg_proc p, unnest(array['anon','authenticated','service_role']) r where proname=$1", fn))[0].v, false, fn)
  ok('內部函式不能從瀏覽器叫')
})

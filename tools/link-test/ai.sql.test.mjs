// AI 能讀什麼、AI 主持人：同意、範圍、還沒打開的東西、封鎖、謎底不外流。只用本機臨時 PostgreSQL。
//   node tools/link-test/ai.sql.test.mjs
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), J = JSON.stringify
await withRoomDatabase(null, async ({ db, person, connect }) => {
  const { readFile } = await import('node:fs/promises')
  await db.query(await readFile(new URL('../../supabase/migrations/20270416_warmth_link_ai.sql', import.meta.url), 'utf8'))   // 重跑一次不出錯
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const svc = await connect(); await svc.query('set role service_role')
  const sv = async (fn, ...v) => (await svc.query(`select public.warmth_link__${fn}(${v.map((_, i) => '$' + (i + 1)).join(',')}) v`, v)).rows[0].v
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), out = await person('路人')
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const ab = await pal(a, b); await pal(a, c)
  const say = async (p, room, t) => (await p.call('send', room, 'text', t, '{}', id())).id
  const read = (p, room, f, app = 'chat', ids = null, max = 400) => sv('ai_read', p.uid, room, f, app, ids, null, null, max)
  const texts = (r) => (r.lines || []).map((x) => x.text)

  // ---------- 私聊：兩個人都要同意 ----------
  await say(a, ab, '以前的話'); const old = await say(b, ab, '以前的回答')
  assert.equal((await read(a, ab, 'digest')).why, 'consent')
  await a.call('ai_scope', ab, 'digest', true, true)
  let r = await read(a, ab, 'digest'); assert.deepEqual([r.ok, r.why, r.missing, r.lines], [false, 'waiting', 1, undefined], '只有一方同意：什麼都不給，連自己的也不給')
  assert.equal((await read(b, ab, 'digest')).why, 'consent')
  await b.call('ai_scope', ab, 'digest', true, false); await say(b, ab, '同意之後說的')
  r = await read(a, ab, 'digest'); assert.deepEqual(texts(r), ['以前的話', '同意之後說的'], '對方只同意之後的：以前的不給')
  assert.equal((await read(a, ab, 'memory')).why, 'consent', '一種用途的同意不能拿去做別的')
  const was = r.yes; assert.equal((await sv('ai_gate', a.uid, ab, 'digest', was)).ok, true)
  await b.call('ai_scope', ab, 'digest', false)
  assert.equal((await sv('ai_gate', a.uid, ab, 'digest', was)).ok, false); assert.equal((await read(a, ab, 'digest')).ok, false)
  ok('私聊只有一方同意時擋下；範圍照本人選的；收回之後馬上讀不到')
  assert.equal((await read(out, ab, 'digest')).why, 'member')
  await fails(out.call('ai_view', ab), 'LINK_FORBIDDEN'); await fails(out.call('ai_scope', ab, 'digest', true), 'LINK_FORBIDDEN')
  ok('不在聊天室的人讀不到、也不能同意')

  // ---------- 群組：只讀同意的人 ----------
  const g = (await a.call('group_create', '週末', [b.id, c.id])).room
  for (const p of [a, b, c]) await say(p, g, p.nickname + '說話')
  await a.call('ai_scope', g, 'digest', true, true); assert.equal((await read(a, g, 'digest')).why, 'waiting', '群組裡只有自己同意也不行')
  await b.call('ai_scope', g, 'digest', true, true)
  r = await read(a, g, 'digest'); assert.deepEqual(texts(r), ['小安說話', '藍瀨說話']); assert.equal(r.missing, 1)
  for (const p of [a, b]) await p.call('ai_scope', g, 'memoir', true, true)
  assert.equal((await read(a, g, 'memoir', null)).why, 'waiting', '回憶冊要全部的人同意')
  ok('群組只拿同意的人說的話；回憶冊要每個人都同意')

  // ---------- 翻譯：說話的人沒同意就不給 ----------
  const m = await say(b, ab, 'こんにちは'); await a.call('ai_scope', ab, 'translate', true, true)
  assert.deepEqual(await sv('ai_text', a.uid, ab, [m]), []); await b.call('ai_scope', ab, 'translate', true, true)
  assert.deepEqual((await sv('ai_text', a.uid, ab, [m, old])).map((x) => x.text), ['以前的回答', 'こんにちは']); assert.deepEqual(await sv('ai_text', out.uid, ab, [m]), [])
  ok('翻譯只拿得到同意的人的那幾則')

  // ---------- 小程式內容：還沒打開的不給 ----------
  const pal2 = ab; for (const p of [a, b]) await p.call('ai_scope', pal2, 'memoir', true, true)
  const put = (p, app, kind, item, iid = id()) => p.call('mini_put', pal2, app, kind, iid, J(item), null).then((x) => x.item.id)
  await put(a, 'wish', 'wish', { title: '去看海' })
  await put(b, 'capsule', 'capsule', { title: '給明年', body: '還不能看', opens: new Date(Date.now() + 864e5).toISOString() })
  const book = await put(a, 'diary', 'book', { title: '我們的日記', data: { mode: 'swap' } })
  await put(b, 'diary', 'entry', { body: '還沒交換的一頁', parent: book, slot: new Date().toISOString().slice(0, 10) })
  await put(a, 'memory', 'memory', { title: '還沒收進去的', body: '草稿', data: { t: 'past' } })
  for (const p of [a, b]) { r = await read(p, pal2, 'memoir', null); assert.ok(r.items.some((x) => x.title === '去看海')); assert.ok(!J(r.items).match(/還不能看|還沒交換|給明年|還沒收進去/), '寫的人自己呼叫也不給') }
  ok('沒開封的膠囊、還沒交換的日記、沒收進去的記憶，誰來要都不給')

  // ---------- 自己接模型的人：同一份規則 ----------
  assert.equal((await a.call('ai_read', ab, 'digest')).ok, false); r = await a.call('ai_read', g, 'digest'); assert.deepEqual(texts(r), ['小安說話', '藍瀨說話']); assert.equal(r.yes, undefined)
  await fails(a.call('ai_read', ab, 'host'), 'LINK_BAD')
  const view = await b.call('ai_view', g); assert.equal(view.uses[0].who, a.id); assert.equal(view.scopes.digest.n, 2); assert.equal(view.scopes.digest.mine, true)
  await sv('ai_used', a.uid, ab, 'translate'); await sv('ai_used', a.uid, ab, 'translate'); assert.equal((await b.call('ai_view', ab)).uses.length, 1)
  ok('誰在什麼時候用 AI 讀過，聊天室裡的人都看得到')

  // ---------- 主持人：真人 ----------
  const game = id(); r = await a.call('host_deal', ab, game, 'soup'); assert.equal(r.vault, undefined); assert.ok(!J(r).includes('truth'))
  assert.ok((await a.call('host_mine', game)).secret.truth); assert.equal((await b.call('host_mine', game)).secret, undefined); await fails(out.call('host_mine', game), 'LINK_NOT_FOUND')
  const all = await b.call('mini', ab, 'host', 0); assert.ok(!J(all).match(/truth|keys/), '同步的資料裡沒有謎底')
  const q = id(); await b.call('host_do', game, 'ask', q, J({ text: '他還活著嗎' })); await b.call('host_do', game, 'ask', q, J({ text: '他還活著嗎' }))
  await fails(a.call('host_do', game, 'ask', id(), J({ text: '自問' })), 'LINK_BAD'); await fails(b.call('host_do', game, 'judge', q, J({ a: 'yes' })), 'LINK_FORBIDDEN'); await fails(b.call('host_do', game, 'hint'), 'LINK_FORBIDDEN')
  await a.call('host_do', game, 'judge', q, J({ a: 'yes', text: '可以這樣說' })); await a.call('host_do', game, 'hint')
  let list = (await b.call('mini', ab, 'host', 0)).items; assert.equal(list.filter((x) => x.kind === 'turn').length, 1); assert.equal(list.find((x) => x.id === q).data.a, 'yes'); assert.equal(list.find((x) => x.id === game).data.hints.length, 1)
  const gi = list.find((x) => x.id === game)
  await fails(b.call('mini_put', ab, 'host', 'game', game, J({ state: 'done' }), gi.ver), 'LINK_FORBIDDEN'); await fails(b.call('mini_put', ab, 'host', 'turn', q, J({ data: { a: 'hit' } }), list.find((x) => x.id === q).ver), 'LINK_FORBIDDEN'); await fails(b.call('mini_put', ab, 'host', 'game', id(), J({ title: '假的' }), null), 'LINK_BAD')
  const q2 = id(); await b.call('host_do', game, 'guess', q2, J({ text: '我知道了' })); r = await a.call('host_do', game, 'judge', q2, J({ a: 'hit' })); assert.equal(r.state, 'done'); assert.ok(r.vault.truth); assert.equal(r.data.win, b.id)
  await fails(b.call('host_do', game, 'ask', id(), J({ text: '再問' })), 'LINK_GONE'); await fails(out.call('host_do', game, 'open'), 'LINK_')
  ok('真人主持：謎底只有主持人拿得到，回答只有主持人能寫，瀏覽器改不了紀錄')

  // ---------- 題庫不重複、真假話 ----------
  const seen = new Set(); for (let i = 0; i < 9; i++) { const x = id(); await a.call('host_deal', g, x, 'soup'); seen.add((await a.call('host_mine', x)).secret.truth) } assert.equal(seen.size, 9)
  const lies = id(); await a.call('host_deal', ab, lies, 'lies'); await fails(b.call('host_do', lies, 'show'), 'LINK_BAD')
  for (let i = 0; i < 4; i++) { await a.call('host_do', lies, 'vote', null, J({ v: '0' })); r = await b.call('host_do', lies, 'vote', null, J({ v: '1' })); assert.deepEqual([r.data.voted.length, J(r).includes('"why"') && i === 0], [2, false]); r = await b.call('host_do', lies, 'show'); assert.equal(r.data.show.length, i + 1); r = await a.call('host_do', lies, 'next') }
  assert.equal(r.state, 'done'); assert.equal(Object.keys(r.data.score).length, 2)
  ok('題庫不會重複給；真假話揭曉前看不到答案和別人選什麼')

  // ---------- 誰是臥底 ----------
  const spy = id(); await a.call('host_deal', g, spy, 'spy'); await b.call('host_do', spy, 'join'); await fails(b.call('host_do', spy, 'start'), 'LINK_BAD'); await c.call('host_do', spy, 'join'); await b.call('host_do', spy, 'start')
  const words = await Promise.all([a, b, c].map(async (p) => (await p.call('host_mine', spy)).word)); assert.equal(new Set(words).size, 2)
  await fails(a.call('host_do', spy, 'say', id(), J({ text: '就是' + words[0] })), 'LINK_BAD')
  for (const p of [a, b, c]) r = await p.call('host_do', spy, 'say', id(), J({ text: '常常看到' })); assert.equal(r.data.phase, 'vote'); assert.ok(!J(r).includes(words[0]))
  const pp = [a, b, c], odd = pp[words.findIndex((w) => words.filter((x) => x === w).length === 1)], rest = pp.filter((p) => p !== odd)
  await fails(a.call('host_do', spy, 'vote', null, J({ v: a.id })), 'LINK_BAD'); await odd.call('host_do', spy, 'vote', null, J({ v: rest[0].id })); for (const p of rest) r = await p.call('host_do', spy, 'vote', null, J({ v: odd.id }))
  assert.deepEqual([r.state, r.data.won, r.vault.spy], ['done', 'team', odd.id])
  ok('誰是臥底：各自只看得到自己的詞，全部投完自動結算')

  // ---------- 主持人：AI ----------
  const ai = id(), gameOf = (o = {}) => J({ t: 'soup', lv: 2, title: '測試湯', body: '湯面', max: 2, vault: { truth: '秘密湯底', keys: ['關鍵'], hints: ['一', '二'] }, ...o })
  await sv('host_new', a.uid, ab, ai, gameOf()); await sv('host_new', a.uid, ab, ai, gameOf())
  assert.equal((await a.call('host_mine', ai)).secret, undefined, 'AI 主持：付錢的人也看不到')
  const t1 = id(); assert.equal((await sv('host_turn', b.uid, ai, t1, 'ask', '跟人有關嗎')).why, 'consent')
  await b.call('ai_scope', ab, 'host', true); r = await sv('host_turn', b.uid, ai, t1, 'ask', '跟人有關嗎'); assert.equal(r.vault.truth, '秘密湯底'); assert.equal(r.left, 1)
  assert.equal((await sv('host_turn', b.uid, ai, t1, 'ask', '跟人有關嗎')).why, 'running'); await sv('host_reply', b.uid, t1, null)
  const left = async () => (await a.call('mini', ab, 'host', 0)).items.find((x) => x.id === ai).data.left; assert.equal(await left(), 2, '沒回答成功：次數還回去')
  await sv('host_turn', b.uid, ai, t1, 'ask', '跟人有關嗎'); await sv('host_reply', b.uid, t1, J({ a: 'yes', say: '有關' })); assert.equal((await sv('host_turn', b.uid, ai, t1, 'ask', '跟人有關嗎')).done, true); assert.equal(await left(), 1)
  const t2 = id(); await sv('host_turn', b.uid, ai, t2, 'guess', '我猜到了'); await fails(sv('host_turn', b.uid, ai, id(), 'ask', '還有嗎'), 'LINK_LIMIT'); await sv('host_reply', b.uid, t2, J({ a: 'hit', say: '對', win: true }))
  r = (await a.call('mini', ab, 'host', 0)).items.find((x) => x.id === ai); assert.deepEqual([r.state, r.vault.truth, r.data.win], ['done', '秘密湯底', b.id])
  const bad = id(); await sv('host_new', a.uid, ab, bad, gameOf()); await sv('host_new', a.uid, ab, bad, null, true); assert.equal((await b.call('mini', ab, 'host', 0)).items.some((x) => x.id === bad), false)
  ok('AI 主持：先同意才能問，重送不多扣次數，沒回答成功會還，次數用完就停')

  // ---------- 傳到聊天的兩種卡片 ----------
  const card = (p, room, c) => p.call('send', room, 'card', '', J({ card: c }), id()), dg = id(), acct = (p) => p.uid
  await db.query("create table if not exists public.warmth_action_reservations(user_id uuid, request_id uuid, action text, scope text, rc bigint, state text, result jsonb)")   // 這支只載入社交的 migrations；付費紀錄的真規則在 action-concurrency 與 ai-route
  await db.query("insert into public.warmth_action_reservations(request_id,user_id,action,scope,rc,state,result) values($1,$2,'chat-digest',$3,200,'complete',$4)", [dg, acct(a), 'room:' + ab, J({ title: '去看海', n: 3, from: 1, to: 2, points: ['九點集合'], decisions: [], todos: [], voices: [] })])
  r = await card(a, ab, { t: 'digest', id: dg, title: '假的標題' }); assert.ok(J(r).includes('去看海') && !J(r).includes('假的標題'), '內容由伺服器拿，不收客戶端的字')
  await fails(card(b, ab, { t: 'digest', id: dg }), 'LINK_NOT_FOUND'); await fails(card(a, g, { t: 'digest', id: dg }), 'LINK_NOT_FOUND')
  await card(a, ab, { t: 'consent', feature: 'memoir' }); await fails(card(a, ab, { t: 'consent', feature: 'memoir' }), 'LINK_'); await fails(card(a, ab, { t: 'consent', feature: '別的' }), 'LINK_BAD')
  await db.query('drop table public.warmth_action_reservations')
  ok('摘要卡只能傳自己的、傳回原本的聊天室；邀請同意十分鐘一次')

  // ---------- 內部函式、匯出、解除好友 ----------
  const web = await connect(); await web.query("select set_config('request.jwt.claim.sub',$1,false)", [a.uid]); await web.query('set role authenticated')
  for (const s of [`ai_read('${a.uid}','${ab}','digest')`, `ai_items('${a.uid}','${ab}','digest')`, `ai_text('${a.uid}','${ab}',array[1]::bigint[])`, `host_new('${a.uid}','${ab}','${id()}')`, `host_turn('${a.uid}','${ai}','${id()}','ask','x')`, `host_reply('${a.uid}','${t1}','{}')`, `export_ai('${a.id}')`]) await assert.rejects(web.query('select public.warmth_link__' + s), /permission denied/)
  for (const t of ['warmth_link_ai_uses', 'warmth_link_host_bank', 'warmth_link_host_votes']) await assert.rejects(web.query('select * from public.' + t), /permission denied/)
  const ex = (await db.query('select public.warmth_link__export_ai($1) v', [a.id])).rows[0].v; assert.ok(ex.scopes.length && ex.games.length); assert.ok(!J(ex).includes('秘密湯底'))
  assert.deepEqual((await a.call('ai_history')).list, [])
  await a.call('unfriend', b.id); assert.equal((await read(a, ab, 'translate')).ok, false); assert.equal((await read(b, ab, 'translate')).why, 'friend'); await fails(sv('host_turn', b.uid, ai, id(), 'ask', 'x'), 'LINK_NOT_FRIEND')
  assert.equal((await read(a, g, 'digest')).ok, true); await a.call('block', b.id); assert.equal((await read(a, g, 'digest')).why, 'waiting', '封鎖的人不算同意'); await a.call('unblock', b.id)
  ok('內部函式瀏覽器叫不到；解除好友之後 AI 什麼都讀不到')
})

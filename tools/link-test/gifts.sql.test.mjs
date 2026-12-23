// 虛擬禮物：只送好友、每天五份、附的話只有兩個人看得到、拆開與回謝、撤回、收到的禮物與好友可見、匯出。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270426_warmth_link_gifts.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = (sql, ...v) => db.query(sql, v), one = async (sql, ...v) => Object.values((await run(sql, ...v)).rows[0] ?? {})[0]
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), z = await person('路人')
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const ab = await pal(a, b), ac = await pal(a, c), bz = await pal(b, z)
  let n = 0; const give = async (p, room, card = {}) => { const g = card.id || id(), m = await p.call('send', room, 'card', '這句會被換掉', { card: { t: 'gift', kind: 'tea', ...card, id: g } }, 'g' + ++n); return { g, m: m.message ?? m } }
  const look = async (p, g) => (await p.call('gift_look', [g]))[0], left = async (p) => (await p.call('gifts')).left
  const rows = () => one('select count(*)::int from warmth_link_gifts')

  // ---------- 送出 ----------
  const first = await give(a, ab, { kind: 'lamp', note: '  今天辛苦了，早點睡。 ', to: c.id, price: 9 })
  assert.deepEqual(first.m.meta.card, { t: 'gift', id: first.g, kind: 'lamp', to: b.id, to_name: '藍瀨' }, '一對一只會送給對方；附的話與多餘的欄位不進卡片'); assert.equal(first.m.body, '[禮物] 一份小禮物', '還沒拆不寫是什麼')
  assert.equal((await look(b, first.g)).note, '今天辛苦了，早點睡。'); assert.equal((await look(a, first.g)).mine, true)
  for (const bad of [{ kind: 'gold' }, { kind: "tea'; drop" }, { kind: null }, { id: '不是編號' }]) await fails(give(a, ab, bad), 'LINK_BAD')
  await fails(give(a, ab, { id: first.g }), 'LINK_BAD: 禮物不能轉發'); await fails(give(b, bz, { id: first.g }), 'LINK_BAD: 禮物不能轉發')
  await fails(give(a, bz), 'LINK_'); assert.equal(await rows(), 1, '沒送成的不留下東西')
  ok('一對一送給對方；卡片裡沒有附的話；沒有的種類、重複的編號、別人的聊天室都送不出去')

  // ---------- 拆開與回謝 ----------
  for (const p of [a, c, z]) { await fails(p.call('gift_open', first.g), 'LINK_NOT_FOUND'); await fails(p.call('gift_thank', first.g, '我拆的'), 'LINK_NOT_FOUND'); await fails(p.call('gift_drop', first.g), 'LINK_NOT_FOUND') }
  assert.equal(await look(c, first.g), undefined, '不在聊天室的人問不到'); assert.equal((await look(b, first.g)).opened, false)
  const seen = await b.call('gift_open', first.g), when = await one('select opened_at::text from warmth_link_gifts where id=$1', first.g); assert.equal(seen.opened, true)
  await b.call('gift_open', first.g); assert.equal(await one('select opened_at::text from warmth_link_gifts where id=$1', first.g), when, '再拆一次時間不變')
  await fails(b.call('gift_thank', first.g, '   '), 'LINK_BAD'); await b.call('gift_thank', first.g, '有你真好'); assert.equal((await look(a, first.g)).thanks, '有你真好')
  ok('只有收的人能拆、能回謝、能移除；重複拆不會改時間；送的人看得到回謝')

  // ---------- 群組 ----------
  const g3 = (await a.call('group_create', '海邊小隊', [b.id, c.id])).room
  await fails(give(a, g3), 'LINK_BAD: 請選一位群成員'); await fails(give(a, g3, { to: a.id }), 'LINK_BAD'); await fails(give(a, g3, { to: z.id }), 'LINK_BAD'); await fails(give(b, g3, { to: c.id }), 'LINK_NOT_FRIEND: 僅能送給好友')
  const g1 = await give(a, g3, { to: b.id, kind: 'cake', note: '偷偷跟你說' }); await b.call('gift_open', g1.g); await b.call('gift_thank', g1.g, '只回給你')
  const other = await look(c, g1.g); assert.deepEqual([other.kind, other.opened, other.note, other.thanks], ['cake', true, undefined, undefined])
  for (const what of [await c.call('messages', g3), other, await c.call('rooms')]) assert.doesNotMatch(JSON.stringify(what), /偷偷跟你說|只回給你/)
  ok('群組裡要指定好友；其他群成員看得到拆了沒，看不到附的話與回謝')

  // ---------- 每天五份 ----------
  assert.equal(await left(a), 3); const last = []; for (let i = 0; i < 3; i++) last.push(await give(a, i ? ac : ab, { kind: 'star' }))
  assert.equal(await left(a), 0); await fails(give(a, ab), 'LINK_LIMIT: 今天的 5 份禮物送完了'); assert.equal(await left(b), 5, '收禮物不算次數')
  await a.call('recall', last[0].m.id); assert.equal(await left(a), 0, '收回不還次數'); await fails(give(a, ab), 'LINK_LIMIT')
  assert.equal(await look(b, last[0].g), undefined); await fails(b.call('gift_open', last[0].g), 'LINK_NOT_FOUND')
  await a.call('recall', first.m.id); assert.equal((await b.call('gifts')).list.some((x) => x.id === first.g && x.note), true, '拆過的留在對方那裡')
  await run("update warmth_link_gifts set at = at - interval '1 day' where from_id=$1", a.id); assert.equal(await left(a), 5, '隔天重新算')
  // 兩台手機同時送最後一份：各自一條連線，第一台還沒存好，第二台要等它，然後被擋
  for (let i = 0; i < 4; i++) await give(a, ac)
  const p1 = await session({ uid: a.uid }), p2 = await session({ uid: a.uid }); await p1.c.query('begin'); await give(p1, ab); let done = false
  const late = give(p2, ac).then(() => 'sent', (e) => e.message).finally(() => { done = true }); await new Promise((r) => setTimeout(r, 250)); assert.equal(done, false, '第二台在等'); await p1.c.query('commit')
  assert.match(await late, /^LINK_LIMIT/); assert.equal(await left(a), 0)
  ok('每天五份由伺服器數；收回不還；沒拆的收回就消失、拆過的留著；同時送也不會超過')

  // ---------- 收到的禮物 ----------
  let mine = await b.call('gifts'); assert.equal(mine.show, false); assert.ok(mine.list.every((x) => x.from.id === a.id && x.friend)); assert.deepEqual(mine.list.map((x) => x.at), mine.list.map((x) => x.at).sort().reverse())
  assert.deepEqual(await a.call('gifts', b.id), { show: false, n: 0, kinds: [] }, '預設好友看不到'); await fails(c.call('gifts', b.id), 'LINK_NOT_FOUND')
  await b.call('pref_set', 'gifts', JSON.stringify({ show: true })); const open = await a.call('gifts', b.id); assert.deepEqual(open.kinds, [{ kind: 'cake', n: 1 }, { kind: 'lamp', n: 1 }], '只有拆開的種類與數量'); assert.deepEqual(Object.keys(open).sort(), ['kinds', 'n', 'show'])
  await b.call('gift_drop', first.g); assert.equal((await a.call('gifts', b.id)).n, 1); assert.equal((await b.call('gifts')).list.some((x) => x.id === first.g), false); await b.call('gift_drop', first.g, false); assert.equal((await a.call('gifts', b.id)).n, 2)
  await run("insert into warmth_link_gifts(id, kind, from_id, to_id, at) select gen_random_uuid(), 'boat', $1, $2, now() - interval '9 days' - i * interval '1 minute' from generate_series(1, 70) i", a.id, b.id)
  mine = await b.call('gifts'); assert.equal(mine.list.length, 60); const next = await b.call('gifts', null, mine.list.at(-1).at); assert.equal(mine.list.length + next.list.length, mine.n); assert.equal(new Set([...mine.list, ...next.list].map((x) => x.id)).size, mine.n)
  ok('收到的禮物預設只有自己看得到；打開後好友只看得到種類與數量；移除能復原；很多份分頁拿')

  // ---------- 不是好友了、封鎖了 ----------
  await run('delete from warmth_link_gifts where from_id=$1 and to_id=$2 and kind=$3', a.id, b.id, 'boat'); await a.call('unfriend', b.id)
  await fails(give(b, ab), 'LINK_'); await fails(a.call('gifts', b.id), 'LINK_NOT_FOUND'); await fails(b.call('gift_thank', first.g, '再說一次'), 'LINK_NOT_FRIEND')
  await fails(give(b, g3, { to: a.id }), 'LINK_NOT_FRIEND'); await c.call('block', a.id); await fails(give(c, g3, { to: a.id }), 'LINK_'); await fails(c.call('gifts', a.id), 'LINK_NOT_FOUND')
  ok('解除好友或封鎖之後送不出去、看不到，也不能再回謝')

  // ---------- 匯出、註銷、權限 ----------
  const out = await one('select public.warmth_link__export_gifts($1)', b.id); assert.equal(out.received.find((x) => x.kind === '一盞小燈').thanks, '有你真好')
  await run('delete from auth.users where id=$1', a.uid); mine = await b.call('gifts'); assert.ok(mine.list.length > 0 && mine.list.every((x) => x.from === null && x.friend !== true), '送的人註銷，禮物還在，寫不出是誰')
  const priv = (await run("select proname from pg_proc where pronamespace='public'::regnamespace and (proname like 'warmth\\_link\\_\\_gift%' or proname in ('warmth_link__card_gift','warmth_link__export_gifts')) and (has_function_privilege('authenticated', oid, 'execute') or has_function_privilege('anon', oid, 'execute'))")).rows; assert.deepEqual(priv, [])
  assert.equal(await one("select has_table_privilege('authenticated','public.warmth_link_gifts','select') or has_table_privilege('anon','public.warmth_link_gifts','select')"), false); assert.equal(await one("select has_function_privilege('anon','public.warmth_link_gift_open(uuid)','execute')"), false)
  const before = await rows(); await load(); assert.equal(await rows(), before, '再跑一次遷移，資料都在')
  ok('匯出有收到與送出的；註銷後不留名字；資料表與內部函式都不能直接碰；遷移可以重跑')
})

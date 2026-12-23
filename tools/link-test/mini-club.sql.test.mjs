// 同好小程式的伺服器規則：超過進度的內容不送出、收回分享後別人拿不到、揭曉之前拿不到票數、片單都交了才打開。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), FILE = '20270430_warmth_link_mini_club.sql'
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v }
    p.raw = (sql, v) => s.c.query(sql, v)
    p.put = async (room, app, kind, item, opt = {}) => (await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })).item
    p.sync = async (room, app, since = 0) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: since }))
    p.one = async (item) => (await p.rpc('mini_get', { p_ids: [item] })).items[0]
    p.edit = async (item, patch) => { const x = await p.one(item); return p.put(x.room, x.app, x.kind, patch, { id: item, ver: x.ver }) }
    p.mark = async (item, kind, value) => (await p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: value === null ? null : JSON.stringify(value) })).item
    p.drop = (item) => p.rpc('mini_drop', { p_id: item })
    p.share = (room, put, off = []) => p.rpc('club_share', { p_room: room, p_put: JSON.stringify(put), p_off: JSON.stringify(off) })
    p.shelf = async (room) => (await p.sync(room, 'library')).items.filter((x) => x.kind === 'work')
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c); const g = (await a.call('group_create', '追番小隊', [b.id, c.id])).room
  const W = (k, t, s, more) => ({ k: 'w:' + k + '@anime', t, c: 'anime', s, ...more })

  // ---------- 分享與收回 ----------
  assert.deepEqual(await a.share(g, [W('frieren', '葬送的芙莉蓮', 'done', { n: 28, of: 28, r: 95 }), W('bocchi', '孤獨搖滾', 'want'), { k: 'bad', t: 'x', s: 'done' }, W('x', '壞狀態', 'wait')]), { n: 2, skip: 2 })
  await b.share(g, [W('frieren', '葬送的芙莉蓮', 'doing', { n: 9, of: 28 })])
  let shelf = await c.shelf(g), fr = shelf.find((x) => x.title === '葬送的芙莉蓮')
  assert.equal(shelf.length, 2, '同一部合在一起'); assert.equal(fr.marks.length, 2); assert.equal(fr.author, undefined, '不說是誰先放的'); assert.equal(fr.editor, undefined)
  await fails(z.share(g, [W('a', 'a', 'done')]), 'LINK_FORBIDDEN'); await fails(z.sync(g, 'library'), 'LINK_FORBIDDEN')
  await fails(b.put(g, 'library', 'work', { title: '硬塞的', data: { key: 'w:zz@anime' } }), 'LINK_FORBIDDEN')
  await fails(a.drop(fr.id), 'LINK_FORBIDDEN'); await fails(a.put(g, 'library', 'work', { title: '改名' }, { id: fr.id, ver: fr.ver }), 'LINK_FORBIDDEN')
  const since = (await c.sync(g, 'library')).rev
  await a.share(g, [], 'all')
  const after = (await c.sync(g, 'library', since)).items
  assert.equal(after.find((x) => x.id === fr.id).marks.length, 1); assert.equal(JSON.stringify(after).includes(a.id), false, '收回之後別人那邊沒有我')
  assert.equal(after.filter((x) => x.gone).length, 1, '沒有人分享的作品就不在了')
  const [ghost] = await run(`select title, data from public.warmth_mini_items where app = 'library' and kind = 'work' and gone`); assert.deepEqual([ghost.title, ghost.data], ['', {}], '伺服器也不留著名字')
  await b.share(ab, [W('nana', 'NANA', 'again')]); await run(`delete from public.warmth_link_friends where user_id = any ($1) and friend_id = any ($1)`, [a.id, b.id])
  await fails(b.share(ab, [W('k', 'K', 'done')]), 'LINK_NOT_FRIEND'); await b.share(ab, [], ['w:nana@anime']); assert.equal((await a.shelf(ab)).length, 0)
  await run(`insert into public.warmth_link_friends(user_id, friend_id) values ($1, $2), ($2, $1) on conflict do nothing`, a.id, b.id)
  ok('分享是自願的：收回、解除好友後收回，別人都拿不到；作品只能從自己的坑單來')

  // ---------- 防劇透 ----------
  const topic = await a.put(g, 'talk', 'topic', { title: '葬送的芙莉蓮', data: { key: 'w:frieren@anime', of: 28 } })
  await fails(b.put(g, 'talk', 'topic', { title: '又一個', data: { key: 'w:frieren@anime' } }), 'LINK_ALREADY')
  await a.mark(topic.id, 'pass', { n: 28 }); await b.mark(topic.id, 'pass', { n: 9 })
  const say = (p, body, at, more) => p.put(g, 'talk', 'post', { title: '標題也不能漏', body, parent: topic.id, data: { at, ...more } })
  const late = await say(a, '第十集的祕密是鐘聲', 10), soon = await say(a, '第三集好安靜', 3), free = await say(a, '音樂好聽', 0)
  await a.put(g, 'talk', 'ep', { body: '強大的魔法使', parent: topic.id, slot: '10' })
  const leak = (x) => /祕密|標題也不能漏|強大的魔法使/.test(JSON.stringify(x))
  let seen = (await b.sync(g, 'talk')); assert.equal(leak(seen), false)
  assert.deepEqual(seen.items.filter((x) => x.sealed).map((x) => [x.kind, x.sealed, x.data.at, x.body]), [['post', 'spoil', 10, ''], ['ep', 'spoil', 10, '']])
  assert.equal(seen.items.find((x) => x.id === soon.id).body, '第三集好安靜'); assert.equal((await c.one(soon.id)).sealed, 'spoil', '沒說看到哪裡的人，只看得到不含劇透的'); assert.equal((await c.one(free.id)).body, '音樂好聽')
  await fails(b.mark(late.id, 'like', true), 'LINK_FORBIDDEN'); await fails(b.rpc('mini_past', { p_id: late.id }), 'LINK_FORBIDDEN')
  assert.equal(leak(await b.rpc('mini_share', { p_room: g, p_app: 'talk', p_item: late.id })), false, '發到聊天的卡片也不能漏')
  const re = await say(a, '回覆：祕密就是那個', 0, { re: late.id }); assert.equal(re.data.at, 10, '回覆不會比原本的先被看到'); assert.equal(leak(await b.one(re.id)), false)
  const peek = (await b.rpc('club_peek', { p_id: late.id })).item; assert.equal(peek.body, '第十集的祕密是鐘聲'); assert.equal((await c.one(late.id)).body, '', '只打開給按的人'); assert.equal((await b.one(re.id)).body, '')
  await fails(z.rpc('club_peek', { p_id: late.id }), 'LINK_FORBIDDEN')
  const r0 = (await b.sync(g, 'talk')).rev; await b.mark(topic.id, 'pass', { n: 10 }); seen = (await b.sync(g, 'talk', r0)).items
  assert.ok(seen.some((x) => x.id === re.id && x.body), '看到那一集，內容自己送過來'); await b.mark(topic.id, 'pass', { n: 2 }); assert.equal((await b.one(soon.id)).body, '')
  await fails(b.edit((await b.sync(g, 'talk')).items.find((x) => x.kind === 'ep').id, { body: '亂改' }), 'LINK_FORBIDDEN')
  await b.call('block', a.id).catch(() => b.rpc('block', { p_user: a.id })); assert.equal(JSON.stringify((await b.sync(g, 'talk')).items).includes(a.id), false, '封鎖的人：內容和進度都不給我')
  await run(`delete from public.warmth_link_blocks`)
  for (const [x, y] of [[a, b], [a, c]]) await run(`insert into public.warmth_link_friends(user_id, friend_id) values ($1, $2), ($2, $1) on conflict do nothing`, x.id, y.id)
  ok('超過進度的討論、回覆、集數標題，伺服器都不送出；自己按才打開那一則')

  // ---------- 共同補番 ----------
  await b.share(g, [W('frieren', '葬送的芙莉蓮', 'doing', { n: 9, of: 28 })])
  const plan = await a.put(g, 'library', 'plan', { title: '葬送的芙莉蓮', data: { key: 'w:frieren@anime', of: 28 } }); assert.equal((await a.one(plan.id)).marks[0].v.n, 0, '開的人一起參加')
  await b.mark(plan.id, 'pass', { n: 12 })
  assert.equal((await b.one(topic.id)).marks.find((m) => m.p === b.id && m.k === 'pass').v.n, 12, '討論室的進度一起動'); assert.equal((await c.shelf(g)).find((x) => x.data.key === 'w:frieren@anime').marks.find((m) => m.p === b.id).v.n, 12)
  const scene = await b.put(g, 'library', 'scene', { title: '漏', body: '第十二集的花田', parent: plan.id, data: { at: 12 } }); assert.equal((await a.one(scene.id)).body, ''); assert.equal((await a.one(scene.id)).title, '')
  await fails(a.mark(scene.id, 'up', true), 'LINK_FORBIDDEN')
  await c.edit(plan.id, { data: { pace: { per: 3 } } }); await fails(c.edit(plan.id, { data: { of: 1 } }), 'LINK_FORBIDDEN')
  await a.mark(plan.id, 'pass', { n: 28 }); assert.equal((await a.one(plan.id)).state, undefined); await b.mark(plan.id, 'pass', { n: 28 })
  const fin = await c.one(plan.id); assert.equal(fin.state, 'done'); assert.match(fin.data.done, /^\d{4}-\d\d-\d\d$/); assert.ok(fin.marks[0].v.h.length >= 1)
  ok('共同補番：進度跟討論室同步，參加的人都看完才算完成，名場面照進度送出')

  // ---------- 互相安利 ----------
  const pitch = await a.put(g, 'library', 'pitch', { title: 'NANA', body: '去看', data: { key: 'w:nana@anime', to: [b.id] } })
  await fails(a.mark(pitch.id, 'take', { s: 'take' }), 'LINK_FORBIDDEN'); await fails(c.mark(pitch.id, 'take', { s: 'take' }), 'LINK_FORBIDDEN')
  await b.mark(pitch.id, 'take', { s: 'seen', say: '謝謝你' }); await fails(b.mark(pitch.id, 'take', { s: 'xx' }), 'LINK_BAD')
  await fails(a.put(g, 'library', 'pitch', { title: 'NANA', body: '去看', data: { to: [z.id] } }), 'LINK_BAD'); await fails(a.put(g, 'library', 'pitch', { title: 'NANA', body: '' }), 'LINK_BAD')
  ok('安利：只有收到的人能回覆')

  // ---------- 年度榜單 ----------
  const awards = [{ id: 'best', n: '年度動畫' }, { id: 'cry', n: '最好哭' }], year = await a.put(g, 'ranking', 'year', { title: '2026 年度榜單', state: 'done', data: { awards } }); assert.equal(year.state, undefined, '不能一開始就揭曉')
  const n1 = await a.put(g, 'ranking', 'pick', { title: '芙莉蓮', parent: year.id, slot: 'best' }), n2 = await b.put(g, 'ranking', 'pick', { title: '迷宮飯', parent: year.id, slot: 'best' })
  await fails(c.put(g, 'ranking', 'pick', { title: '芙莉蓮', parent: year.id, slot: 'best' }), 'LINK_ALREADY'); await fails(c.put(g, 'ranking', 'pick', { title: 'X', parent: year.id, slot: 'nope' }), 'LINK_BAD')
  await fails(b.put(g, 'ranking', 'ballot', { parent: year.id, slot: 'best', data: { v: n1.id } }), 'LINK_TOO_SOON'); await fails(a.edit(year.id, { state: 'done' }), 'LINK_BAD')
  await fails(b.edit(year.id, { state: 'vote' }), 'LINK_FORBIDDEN'); await a.edit(year.id, { state: 'vote' })
  const vote = (p, v) => p.put(g, 'ranking', 'ballot', { title: '投給誰', parent: year.id, slot: 'best', data: { v } })
  const bb = await vote(b, n1.id); await vote(c, n1.id); await fails(vote(c, n2.id), 'LINK_ALREADY'); await fails(vote(a, id()), 'LINK_BAD')
  for (const p of [a, c]) { const t = (await p.sync(g, 'ranking')).items.find((x) => x.id === bb.id); assert.deepEqual([t.sealed, t.data, t.title], ['kept', {}, '']) }
  for (const p of [a, b, c]) await fails(p.rpc('club_result', { p_id: year.id }), 'LINK_TOO_SOON')
  await fails(a.drop(n2.id), 'LINK_TOO_LATE'); await fails(a.edit(year.id, { data: { awards: awards.slice(1) } }), 'LINK_TOO_LATE'); await fails(a.edit(year.id, { state: '' }), 'LINK_TOO_LATE')
  await b.edit(bb.id, { data: { v: n2.id } }); await a.edit(year.id, { state: 'done' })
  assert.deepEqual(await b.rpc('club_result', { p_id: year.id }), { voters: 2, awards: { best: { [n1.id]: 1, [n2.id]: 1 } } })
  assert.equal((await a.one(bb.id)).sealed, 'kept', '揭曉之後也不說誰投給誰'); await fails(b.edit(bb.id, { data: { v: n1.id } }), 'LINK_TOO_LATE'); await fails(vote(a, n1.id), 'LINK_TOO_LATE'); await fails(a.edit(year.id, { state: 'vote' }), 'LINK_TOO_LATE'); await fails(z.rpc('club_result', { p_id: year.id }), 'LINK_FORBIDDEN')
  // 時間到了自己截止：不能延期、不能再投
  const y2 = await a.put(g, 'ranking', 'year', { title: '2025', data: { awards } }), m1 = await a.put(g, 'ranking', 'pick', { title: '甲', parent: y2.id, slot: 'best' }); await fails(a.edit(y2.id, { state: 'vote', data: { until: '2020-01-01T00:00:00Z' } }), 'LINK_BAD')
  await a.edit(y2.id, { state: 'vote', data: { until: new Date(Date.now() + 36e5).toISOString() } }); await run(`select set_config('warmth.club', '1', false)`); await run(`update public.warmth_mini_items set data = data || '{"until":"2020-01-01T00:00:00Z"}' where id = $1`, y2.id); await run(`select set_config('warmth.club', '', false)`)
  await fails(b.put(g, 'ranking', 'ballot', { parent: y2.id, slot: 'best', data: { v: m1.id } }), 'LINK_TOO_LATE'); await fails(a.edit(y2.id, { data: { until: new Date(Date.now() + 36e5).toISOString() } }), 'LINK_TOO_LATE'); assert.equal((await c.rpc('club_result', { p_id: y2.id })).voters, 0)
  await a.edit(y2.id, { state: 'done' }); await a.drop(y2.id)
  ok('年度榜單：截止前誰都拿不到票數（開榜單的人也一樣），選票永遠不公開，揭曉後不能改')

  // ---------- 交換片單 ----------
  const list = (...t) => ({ w: t.map((x) => ({ t: x, y: '因為' + x })) })
  const round = await a.put(g, 'swap', 'round', { title: '冬天的片單', state: 'done', data: { n: 2, who: [a.id, b.id, c.id] } }); assert.equal(round.state, undefined)
  const hand = (p, ...t) => p.put(g, 'swap', 'pick', { title: '漏', parent: round.id, data: list(...t) })
  await fails(hand(a, '只有一部'), 'LINK_BAD'); const pa = await hand(a, '甲', '乙'), pb = await hand(b, '丙', '丁')
  assert.deepEqual([(await b.one(pa.id)).sealed, (await b.one(pa.id)).data, (await b.one(pa.id)).title], ['both', {}, ''], '還有人沒交，誰都看不到')
  await fails(a.edit(round.id, { data: { who: [a.id, b.id] } }), 'LINK_TOO_LATE'); assert.equal((await b.rpc('mini_share', { p_room: g, p_app: 'swap', p_item: pa.id })).body.includes('漏'), false)
  await a.edit(round.id, { state: 'done' }); assert.equal((await b.one(pa.id)).sealed, 'both', '改狀態也偷看不到')
  const pc = await hand(c, '戊', '己'); assert.equal((await b.one(pa.id)).data.w[0].t, '甲'); await fails(a.edit(pa.id, { data: list('改', '了') }), 'LINK_TOO_LATE'); await fails(a.drop(pa.id), 'LINK_TOO_LATE')
  const note = (p, pick, slot) => p.put(g, 'swap', 'note', { body: '好看', parent: pick, slot, data: { r: 90 } })
  await fails(note(c, pa.id, '0'), 'LINK_FORBIDDEN'); await note(b, pa.id, '0'); await fails(note(b, pa.id, '0'), 'LINK_ALREADY'); await fails(note(b, pa.id, '5'), 'LINK_BAD'); await note(b, pa.id, '1'); await note(c, pb.id, '0'); await note(c, pb.id, '1'); await note(a, pc.id, '0')
  assert.equal((await a.one(round.id)).state, undefined); await note(a, pc.id, '1'); assert.equal((await a.one(round.id)).state, 'done')
  assert.ok((await a.rpc('mini_trail', { p_room: g })).items.some((x) => x.app === 'swap'), '完成的一輪會出現在足跡'); await a.drop(round.id); assert.equal((await b.sync(g, 'swap')).items.length, 0, '整輪可以刪')
  ok('交換片單：都交了才一起打開，打開之後不能改也不能重交，看完自己完成')

  // ---------- 問答區 ----------
  const ask = await b.put(g, 'faq', 'ask', { title: '去哪裡看？', data: { tags: ['新手'] } }), rep = await c.put(g, 'faq', 'reply', { body: '電視台官網', parent: ask.id })
  await fails(b.edit(ask.id, { data: { pin: true } }), 'LINK_FORBIDDEN'); await a.edit(ask.id, { data: { pin: true } }); await fails(c.edit(ask.id, { data: { ok: rep.id } }), 'LINK_FORBIDDEN')
  assert.equal((await b.edit(ask.id, { data: { ok: rep.id } })).state, 'done'); assert.equal((await b.edit(ask.id, { data: { ok: null } })).state, undefined); await fails(b.edit(ask.id, { data: { ok: id() } }), 'LINK_GONE')
  ok('問答區：發問的人採納，管理者置頂')

  // ---------- 離開、註銷、匯出、重跑 ----------
  await c.share(g, [W('mushishi', '蟲師', 'done')]); await c.rpc('leave', { p_room: g }).catch(() => c.call('group_leave', g))
  assert.equal((await run(`select count(*)::int n from public.warmth_link_members where room_id = $1 and user_id = $2`, g, c.id))[0].n, 0); assert.equal((await a.shelf(g)).some((x) => x.title === '蟲師'), false, '離開之後，分享的一起收回')
  const [out] = await run(`select public.warmth_link__export_club($1) v`, b.id); assert.ok(out.v.items.length > 3 && out.v.shared.length > 0)
  await fails(b.raw(`select public.warmth_link__export_club($1)`, [b.id]), 'permission denied'); await fails(b.raw(`select public.warmth_link__club_open(null)`), 'permission denied')
  const sql = await readFile(new URL('../../supabase/migrations/' + FILE, import.meta.url), 'utf8'); await db.query(sql); await db.query(sql); assert.equal((await b.one(late.id)).body, '第十集的祕密是鐘聲')
  await run(`delete from public.warmth_link_profiles where id = $1`, b.id); assert.equal((await a.shelf(g)).length, 0); await run(`delete from public.warmth_link_rooms where id = $1`, g)
  // 兩個人的聊天室裡有分享：其中一位註銷，聊天室跟著刪，不能因為收回分享而刪不掉
  const [ac] = await run(`select m.room_id v from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id where r.kind = 'direct' and m.user_id = $1`, c.id)
  await c.share(ac.v, [W('mushishi', '蟲師', 'done')]); await run(`delete from auth.users where id = $1`, c.uid)
  assert.equal((await run(`select count(*)::int n from public.warmth_mini_items where room_id = $1`, ac.v))[0].n, 0)
  ok('離開、註銷都會收回分享；內部函式叫不到；migration 重跑兩次沒事')
})

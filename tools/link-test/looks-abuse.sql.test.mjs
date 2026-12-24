// 裝扮、禮物、共同坑單、討論室、交換片單、年度榜單、問答區的對抗式驗收：手上只有普通登入帳號，直接呼叫開放的函式、傳任何參數。
// 每一段都是曾經真的做得到的事：灌票、看到還沒交齊的片單、把管理者刪掉的放回來、塞怪資料、已經說不收了還一直送。只用本機臨時 PostgreSQL。
//   只跑其中幾段：node looks-abuse.sql.test.mjs 榜單 禮物
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { withRoomDatabase } from './rooms-postgres.mjs'

const J = JSON.stringify, nap = (ms) => new Promise((r) => setTimeout(r, ms)), only = process.argv.slice(2), bad = []
await withRoomDatabase(null, async ({ db, connect: open, session: seat }) => {
  // 人很多：每一段做完就把連線還回去
  let used = []
  const connect = async () => { const c = await open(); used.push(c); return c }
  const session = async (p) => { const s = await seat(p); used.push(s.c); return s }
  const run = async (sql, ...v) => (await db.query(sql, v)).rows, one = async (sql, ...v) => (await run(sql, ...v))[0]?.v
  const calm = () => run('delete from public.warmth_link_rate')
  const person = async (name) => {
    const uid = id(); await run('insert into auth.users(id,email) values ($1,$2)', uid, uid + '@test.invalid')
    const { call } = await session({ uid }), p = { ...(await call('hello', name)), call, uid, nickname: name }
    p.put = async (room, app, kind, item, opt = {}) => (await call('mini_put', room, app, kind, opt.id ?? id(), J(item), opt.ver ?? null)).item
    p.get = async (item) => (await call('mini_get', [item])).items[0]
    p.edit = async (item, change) => { const [x] = await run('select room_id, app, kind, ver from public.warmth_mini_items where id = $1', item); return p.put(x.room_id, x.app, x.kind, change, { id: item, ver: x.ver }) }
    p.drop = (item) => call('mini_drop', item, false); p.back = (item) => call('mini_drop', item, true)
    p.mark = async (item, kind, value = true) => (await call('mini_mark', item, kind, value === null ? null : J(value))).item
    p.sync = async (room, app) => (await call('mini', room, app, 0)).items
    p.share = (room, put, off = []) => call('club_share', room, J(put), J(off))
    p.card = (room, x, client = id()) => call('send', room, 'card', '', J({ card: x }), client)
    p.photo = async (size = 1000) => { const x = id(); await run("insert into public.warmth_link_media(id, owner, name, mime, size, parts, have) values ($1,$2,'x','image/png',$3,1,1)", x, p.id, size); return x }
    return p
  }
  await run('alter table auth.users add column if not exists phone text')
  await run("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  await run('create table if not exists public.warmth_push_subs(user_id uuid)')
  await run('create table if not exists public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text, title text, body text, url text, tag text, due_at timestamptz, sent_at timestamptz, cancelled_at timestamptz)')
  const fails = (p, code, why = '') => assert.rejects(p, (e) => e.message.startsWith(code) || assert.fail(`${code} ← ${e.message} ${why}`))
  const quiet = (p) => p.catch((e) => { if (!/^LINK_[A-Z_]+: /.test(e.message)) throw e })
  const step = async (name, fn) => {
    if (only.length && !only.some((x) => name.includes(x))) return
    try { await calm(); await fn(); console.log('✓ ' + name) } catch (e) { bad.push(name); console.log('✗ ' + name + '\n    ' + String(e.message).split('\n').slice(0, 6).join('\n    ') + (e.where ? '\n    ' + e.where.split('\n').slice(0, 2).join(' ← ') : '')) }
    await Promise.all(used.map((c) => c.end().catch(() => {}))); used = []
  }
  const minor = (p) => run("insert into public.warmth_caps values ($1, '{\"minor\":true}') on conflict (user_id) do update set caps = excluded.caps", p.uid)
  const crew = async (...names) => { const out = []; for (const n of names) out.push(await person(n)); return out }
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const group = async (boss, name, ...who) => { for (const p of who) if (!await one('select public.warmth_link__is_friend($1,$2) v', boss.id, p.id)) await pal(boss, p); return (await boss.call('group_create', name, who.map((p) => p.id))).room }
  const push = async (p) => { await run('insert into public.warmth_push_subs values ($1)', p.uid) }, pushed = (p) => one("select count(*)::int v from public.warmth_push_queue where user_id = $1", p.uid)
  // 開著交易的一條連線：先做到一半，別人插隊，再讓它完成
  const hold = async (p) => { const s = await session(p); await s.c.query('begin'); return { call: s.call, done: () => s.c.query('commit') } }
  const kill = (p) => run('delete from auth.users where id = $1', p.uid)

  /* ---------- 年度榜單 ---------- */
  const best = [{ id: 'best', n: '年度動畫' }]
  const poll = async (boss, room, ...titles) => { const y = await boss.put(room, 'ranking', 'year', { title: '2026 年度榜單', data: { awards: best } }), picks = []; for (const t of titles) picks.push(await boss.put(room, 'ranking', 'pick', { title: t, parent: y.id, slot: 'best' })); return { y, picks } }
  const vote = (p, room, y, pick) => p.put(room, 'ranking', 'ballot', { parent: y.id, slot: 'best', data: { v: pick.id } })

  await step('年度榜單：投了又刪、刪了又復原，一個人還是只有一票', async () => {
    const [a, b, c] = await crew('開榜的', '灌票的', '正常投'), g = await group(a, '榜單群', b, c), { y, picks: [p1, p2] } = await poll(a, g, '甲', '乙'); await a.edit(y.id, { state: 'vote' })
    const old = []; for (let i = 0; i < 3; i++) { const x = await vote(b, g, y, p1); await b.drop(x.id); old.push(x.id) }
    await vote(b, g, y, p1); for (const x of old) await quiet(b.back(x)); await vote(c, g, y, p2); await a.edit(y.id, { state: 'done' })
    assert.deepEqual((await a.call('club_result', y.id)).awards.best, { [p1.id]: 1, [p2.id]: 1 })
  })

  await step('年度榜單：揭曉之後拿掉選票，票數不能跟著變（一比就知道他投誰）', async () => {
    const [a, b, c] = await crew('開榜二', '反悔的', '旁邊的'), g = await group(a, '揭曉群', b, c), { y, picks: [p1, p2] } = await poll(a, g, '甲', '乙'); await a.edit(y.id, { state: 'vote' })
    const mine = await vote(b, g, y, p1); await vote(c, g, y, p2); await a.edit(y.id, { state: 'done' })
    const before = await a.call('club_result', y.id); await fails(b.drop(mine.id), 'LINK_TOO_LATE'); assert.deepEqual(await a.call('club_result', y.id), before)
  })

  await step('年度榜單：揭曉過的整份刪掉，還能復原，票數一樣', async () => {
    const [a, b, c] = await crew('開榜三', '投票三', '再一位'), g = await group(a, '復原群', b, c), { y, picks: [p1] } = await poll(a, g, '甲', '乙'); await a.edit(y.id, { state: 'vote' })
    await vote(b, g, y, p1); await vote(c, g, y, p1); await a.edit(y.id, { state: 'done' }); const before = await a.call('club_result', y.id)
    await a.drop(y.id); await a.back(y.id); assert.deepEqual(await a.call('club_result', y.id), before)
  })

  await step('年度榜單：開始投票之後，不能靠復原再加提名；復原也不能重複、不能超過五個', async () => {
    const [a, b] = await crew('開榜四', '偷加的'), g = await group(a, '提名群', b), { y } = await poll(a, g, '甲')
    const nom = (p, t) => p.put(g, 'ranking', 'pick', { title: t, parent: y.id, slot: 'best' })
    const x = await nom(b, '乙'); await b.drop(x.id); await nom(a, '乙'); await fails(b.back(x.id), 'LINK_ALREADY')
    const six = await nom(b, '六'); await b.drop(six.id); for (const t of ['一', '二', '三', '四', '五']) await nom(b, t); await fails(b.back(six.id), 'LINK_LIMIT')
    await a.edit(y.id, { state: 'vote' }); await fails(b.back(six.id), 'LINK_TOO_LATE')
  })

  await step('年度榜單：截止時間換寫法，時間到了一樣要截止', async () => {
    const [a, b] = await crew('開榜五', '晚來的'), g = await group(a, '截止群', b), day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10)
    for (const until of [day + ' 10:00+08', day.replaceAll('-', '/') + ' 10:00+08', Number(day.replaceAll('-', '')), day + 'T10:00+08:00', new Date(day + 'T02:00:00Z').toISOString()]) {
      const { y } = await poll(a, g, '甲'); await quiet(a.edit(y.id, { state: 'vote', data: { until } })); const now = (await a.get(y.id)).data.until; if (now === undefined) continue   // 不收也可以
      assert.match(now, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, '寫進去的格式：' + now); if (typeof until === 'string') assert.equal(Date.parse(now), Date.parse(day + 'T02:00:00Z'), '同一個時間')
    }
  })

  /* ---------- 交換片單 ---------- */
  const list = (...t) => ({ w: t.map((x) => ({ t: x, y: '因為' + x })) })
  const hand = (p, room, r, ...t) => p.put(room, 'swap', 'pick', { parent: r.id, data: list(...t) })
  const sealed = async (p, x) => { const got = await p.get(x.id); assert.ok(got.sealed && !J(got).includes('因為'), '不該看到：' + J(got)) }

  await step('交換片單：說好的人被換成不在這裡的人、或是走掉了，也不能只打開我的', async () => {
    const [a, b, c] = await crew('設局的', '老實交的', '旁觀的'), g = await group(a, '片單群', b, c)
    const r = await a.put(g, 'swap', 'round', { title: '冬天', data: { n: 1, who: [a.id, b.id] } }); await quiet(a.edit(r.id, { data: { who: [b.id, id()] } })); const now = (await a.get(r.id)).data.who
    if (now.includes(b.id)) { const p = await hand(b, g, r, '甲'); await sealed(a, p); await sealed(c, p) }
    const r2 = await a.put(g, 'swap', 'round', { title: '春天', data: { n: 1, who: [b.id, c.id] } }), p2 = await hand(b, g, r2, '乙'); await a.call('remove', g, c.id); await sealed(a, p2)
    await b.edit(p2.id, { data: list('換一部') }); await b.drop(p2.id)   // 沒打開之前，自己的都還能改、能拿回來
  })

  await step('交換片單：打開之後，不能把以前刪掉的那一份換回來', async () => {
    const [a, b] = await crew('先交的', '看了想換'), g = await group(a, '換片群', b), r = await a.put(g, 'swap', 'round', { title: '夏天', data: { n: 1, who: [a.id, b.id] } })
    const old = await hand(b, g, r, '舊的'); await b.drop(old.id); await hand(b, g, r, '新的'); await fails(b.back(old.id), 'LINK_ALREADY'); await hand(a, g, r, '甲')
    await fails(b.back(old.id), 'LINK_TOO_LATE'); assert.equal((await a.sync(g, 'swap')).filter((x) => x.kind === 'pick' && !x.gone).length, 2)
  })

  await step('交換片單：把沒交的人移出去偷看，再加回來，自己那一份也不能再改', async () => {
    const [a, b, c] = await crew('當管理的', '交好的', '還沒交的'), g = await group(a, '偷看群', b, c), r = await a.put(g, 'swap', 'round', { title: '換', data: { n: 1, who: [a.id, b.id, c.id] } })
    const pa = await hand(a, g, r, '甲'), pb = await hand(b, g, r, '乙'); await sealed(a, pb); await a.call('remove', g, c.id); assert.equal((await a.get(pb.id)).data.w[0].t, '乙', '走掉的人不用等'); await a.call('invite', g, [c.id])
    await fails(a.edit(pa.id, { data: list('看完別人的再改') }), 'LINK_TOO_LATE'); await fails(a.drop(pa.id), 'LINK_TOO_LATE'); assert.equal((await b.get(pa.id)).data.w[0].t, '甲', '打開過的不會又關起來'); await hand(c, g, r, '丙')
  })

  await step('交換片單：還沒交就離開、等大家打開再被加回來，一樣要先交才看得到', async () => {
    const [a, b, c, d] = await crew('交好一', '交好二', '溜走又回來', '沒參加的'), g = await group(a, '回來群', b, c, d), r = await a.put(g, 'swap', 'round', { title: '換', data: { n: 1, who: [a.id, b.id, c.id] } })
    const pa = await hand(a, g, r, '甲'), pb = await hand(b, g, r, '乙'); await c.call('leave', g); assert.equal((await d.get(pb.id)).data.w[0].t, '乙', '走掉的人不用等，打開了'); await a.call('invite', g, [c.id]); const n = await b.put(g, 'swap', 'note', { parent: pa.id, slot: '0', body: '甲真好看' })
    for (const x of [pa, pb]) await sealed(c, x); const first = await c.call('mini', g, 'swap', 0); assert.ok(!/甲|乙|好看/.test(J(first)), J(first)); await fails(c.put(g, 'swap', 'note', { parent: pb.id, slot: '0', body: '先寫' }), 'LINK_FORBIDDEN')
    await hand(c, g, r, '丙'); const then = (await c.call('mini', g, 'swap', first.rev)).items, got = (x) => then.find((i) => i.id === x.id); for (const x of [pa, pb]) assert.ok(got(x)?.data.w, '交了就看得到：' + J(got(x))); assert.equal(got(n)?.body, '甲真好看', '感想也要再送一次'); assert.equal((await a.sync(g, 'swap')).filter((x) => x.kind === 'pick' && x.data.w).length, 3)
    // 整輪結束就不能再交了：回來的人直接看得到，不會停在「還沒交你的」又交不出去
    const r2 = await a.put(g, 'swap', 'round', { title: '再換', data: { n: 1, who: [a.id, b.id, c.id] } }), p2 = await hand(a, g, r2, '丁'), p3 = await hand(b, g, r2, '戊'); await a.call('remove', g, c.id); await b.put(g, 'swap', 'note', { parent: p2.id, slot: '0', body: '看完了' }); assert.equal((await a.get(r2.id)).state, 'done'); await a.call('invite', g, [c.id]); assert.equal((await c.get(p3.id)).data.w[0].t, '戊')
  })

  await step('交換片單：片名、理由只收文字，數量只收整數', async () => {
    const [a, b] = await crew('塞東西的', '收片單的'), g = await group(a, '怪資料群', b)
    const r = await a.put(g, 'swap', 'round', { title: '秋天', data: { n: 1.5, who: [a.id, b.id] } }).catch((e) => { if (!e.message.startsWith('LINK_')) throw e }); if (r) await hand(b, g, r, '甲')
    const r2 = await a.put(g, 'swap', 'round', { title: '秋天二', data: { n: 1, who: [a.id, b.id], evil: { onclick: 'x' } } }); assert.equal(r2.data.evil, undefined)
    const p = await a.put(g, 'swap', 'pick', { parent: r2.id, data: { w: [{ t: { onclick: 'alert(1)' }, y: ['x'], c: { toString: 1 }, k: 5 }], more: 'x' } }).catch((e) => { if (!e.message.startsWith('LINK_')) throw e })
    if (p) for (const x of p.data.w) for (const v of Object.values(x)) assert.equal(typeof v, 'string', J(p.data))
  })

  /* ---------- 復原 ---------- */
  await step('管理者刪掉的發言、回答、安利，寫的人不能自己放回來', async () => {
    const [a, b, c] = await crew('管理的', '亂講的', '成員'), g = await group(a, '清理群', b, c)
    const topic = await a.put(g, 'talk', 'topic', { title: '孤獨搖滾', data: { key: 'w:bocchi@anime' } }), ask = await a.put(g, 'faq', 'ask', { title: '去哪裡看' }), plan = await a.put(g, 'library', 'plan', { title: '孤獨搖滾', data: { key: 'w:bocchi@anime', of: 12 } })
    const made = [await b.put(g, 'talk', 'post', { parent: topic.id, body: '難聽的話' }), await b.put(g, 'faq', 'reply', { parent: ask.id, body: '難聽的話' }), await b.put(g, 'library', 'pitch', { title: '某部', body: '難聽的話' }), await b.put(g, 'library', 'say', { parent: plan.id, body: '難聽的話' }), await b.put(g, 'faq', 'ask', { title: '難聽的話' })]
    for (const x of made) { await a.drop(x.id); await fails(b.back(x.id), 'LINK_FORBIDDEN'); assert.equal(await one('select gone v from public.warmth_mini_items where id=$1', x.id), true) }
    await a.back(made[0].id); await b.drop(made[0].id); await b.back(made[0].id); assert.equal((await c.get(made[0].id)).body, '難聽的話', '自己刪的自己能復原')
    const own = await b.put(g, 'talk', 'topic', { title: 'NANA', data: { key: 'w:nana@anime' } }), bad_ = await c.put(g, 'talk', 'post', { parent: own.id, body: '難聽的話' }); await a.drop(bad_.id); await quiet(b.back(own.id)); assert.equal(await one('select gone v from public.warmth_mini_items where id=$1', bad_.id), true, '開房的人也不能整串放回來')
    await a.drop(topic.id); await fails(b.back(made[0].id), 'LINK_'); await a.back(topic.id); assert.equal((await c.get(made[0].id)).body, '難聽的話', '整間一起復原，裡面的都在')
  })

  await step('討論室：復原不能弄出兩間一樣的、同一集兩個標題；上面那層沒了，不能單獨放回來', async () => {
    const [a, b] = await crew('開房的', '也開房的'), g = await group(a, '討論群', b), t = (p) => p.put(g, 'talk', 'topic', { title: '孤獨搖滾', data: { key: 'w:bocchi@anime' } })
    const t1 = await t(b); await b.drop(t1.id); const t2 = await t(a); await fails(b.back(t1.id), 'LINK_ALREADY')
    const ep = (p) => p.put(g, 'talk', 'ep', { parent: t2.id, slot: '1', body: '第一集' }), e1 = await ep(b); await b.drop(e1.id); await ep(a); await fails(b.back(e1.id), 'LINK_ALREADY')
    const post = await b.put(g, 'talk', 'post', { parent: t2.id, body: '嗨' }); await b.drop(post.id); await a.drop(t2.id); await fails(b.back(post.id), 'LINK_GONE')
  })

  /* ---------- 怪資料 ---------- */
  await step('怪數字不會讓進度卡住', async () => {
    const [a, b] = await crew('開補番的', '一起補的'), g = await group(a, '補番群', b)
    const x = await a.put(g, 'library', 'plan', { title: '孤獨搖滾', data: { key: 'w:bocchi@anime', of: 12.5 } }).catch((e) => { if (!e.message.startsWith('LINK_')) throw e })
    if (x) { await b.mark(x.id, 'pass', { n: 12 }); await a.mark(x.id, 'pass', { n: 12 }) }
    const t = await a.put(g, 'talk', 'topic', { title: '孤獨搖滾', data: { key: 'w:bocchi@anime' } }); await b.mark(t.id, 'pass', { n: 12 }); await b.mark(t.id, 'pass', { n: 13 })
  })

  await step('分類、出處、標籤、釘選只收文字，不收物件（一筆就能讓整頁打不開）', async () => {
    const [a, b] = await crew('塞資料的', '打開的'), g = await group(a, '資料群', b), evil = { toString: 1, valueOf: 1, onclick: 'alert(1)' }, key = 'w:bocchi@anime'
    const flat = (d) => { for (const [k, v] of Object.entries(d)) assert.ok(typeof v !== 'object' || ['to', 'tags', 'awards', 'pace', 'who', 'w'].includes(k), k + '＝' + J(v)); assert.ok(!J(d).includes('onclick'), J(d)) }
    const put = async (app, kind, item) => { const x = await a.put(g, app, kind, item).catch((e) => { if (!e.message.startsWith('LINK_')) throw e }); if (x) flat((await b.get(x.id)).data); return x }
    await put('talk', 'topic', { title: '一', data: { key, cat: evil, pin: evil, of: evil, more: evil } }); await put('library', 'plan', { title: '一', data: { key, cat: evil, of: 12, at: evil, pace: evil } }); await put('library', 'pitch', { title: '一', body: '看', data: { key, cat: evil } }); await put('library', 'pitch', { title: '一', body: '看', data: { key: evil } })
    await put('faq', 'ask', { title: '一', data: { tags: [evil, '好'], more: evil } }); const q = await a.put(g, 'faq', 'ask', { title: '二' }); await put('faq', 'reply', { parent: q.id, body: '一', data: { more: evil } })
    const y = await put('ranking', 'year', { title: '一', data: { awards: [{ id: 'best', n: '獎', k: evil }], more: evil } }); if (y) { await put('ranking', 'pick', { title: '一', parent: y.id, slot: 'best', data: { key: evil, cat: evil, from: evil } }) }
    const plan = await a.put(g, 'library', 'plan', { title: '二', data: { key: 'w:x@anime', of: 12, pace: { from: '2026-12-20', at: 0, per: 3, day: 0, t: '21:00' } } }); assert.deepEqual(plan.data.pace, { from: '2026-12-20', at: 0, per: 3, day: 0, t: '21:00' }, '正常的照收')
    const p2 = await b.edit(plan.id, { data: { pace: { note: '藏在這裡的一段話', per: evil } } }).catch(() => null); if (p2) assert.ok(!J(p2.data).includes('藏在這裡'))
  })

  await step('被禁言的人，不能在安利的回覆裡說話，也不能換個入口分享', async () => {
    const [a, b, c] = await crew('群主', '被禁言的', '收安利的'), g = await group(a, '禁言群', b, c), x = await c.put(g, 'library', 'pitch', { title: 'NANA', body: '去看' })
    await a.call('mute', g, b.id, 60)
    await fails(b.put(g, 'library', 'pitch', { title: 'NANA', body: '去看' }), 'LINK_'); await fails(b.mark(x.id, 'take', { s: 'seen', say: '你很煩' }), 'LINK_')
    await c.share(g, [{ k: 'w:nana@anime', t: 'NANA', s: 'done' }]); const w = (await b.sync(g, 'library')).find((i) => i.kind === 'work'); await fails(b.share(g, [{ k: 'w:nana@anime', t: 'NANA', s: 'done' }]), 'LINK_'); await fails(b.mark(w.id, 'mine', { s: 'done' }), 'LINK_', '換一個入口分享')
  })

  await step('共同坑單：第一個分享的人亂取的名字，不會掛在後來的人身上', async () => {
    const [a, b, c] = await crew('亂取的', '正常分享', '看清單'), g = await group(a, '坑單群', b, c), key = 'w:frieren@anime'
    await a.share(g, [{ k: key, t: '某某某是笨蛋', c: 'anime', s: 'done' }]); await b.share(g, [{ k: key, t: '葬送的芙莉蓮', c: 'anime', s: 'done' }])
    await a.share(g, [], 'all'); const [w] = (await c.sync(g, 'library')).filter((x) => x.kind === 'work' && !x.gone); assert.equal(w.title, '葬送的芙莉蓮')
    // 兩個人各取各的名字：我也分享了的，看到的是我自己取的那個
    const room = (await b.call('direct', a.id)).room, name_ = async (p) => (await p.sync(room, 'library')).find((x) => x.kind === 'work').title; await a.share(room, [{ k: key, t: '某某某是笨蛋', c: 'anime', s: 'done' }]); await b.share(room, [{ k: key, t: '葬送的芙莉蓮', c: 'anime', s: 'done' }])
    assert.equal(await name_(b), '葬送的芙莉蓮'); assert.equal(await name_(a), '某某某是笨蛋')
  })

  await step('共同坑單：帳號被暫停發言，照樣能收回分享、離開群；別人用的名字換回來', async () => {
    const [a, b, c] = await crew('被暫停的', '一起分享', '也有分享'), work = (t) => [{ k: 'w:frieren@anime', t, s: 'done' }, { k: 'w:nana@anime', t, s: 'done' }], held = "insert into public.warmth_link_holds(user_id, level, reason) values ($1, 'mute', '測試')"
    for (const out of [(g) => a.share(g, [], ['w:frieren@anime']), (g) => a.call('leave', g)]) {
      const g = await group(b, '分享群', a, c); await a.share(g, work('亂取的名字')); await b.share(g, work('芙莉蓮')); await run(held, a.id); await out(g); await run('delete from public.warmth_link_holds')
      const x = (await b.sync(g, 'library')).find((i) => i.data.key === 'w:frieren@anime'); assert.ok(!x.marks.some((m) => m.p === a.id), J(x)); assert.equal(x.title, '芙莉蓮')
    }
  })
  await step('共同坑單：暫停發言的帳號，不能拿片名當留言；改進度、跟大家同一部照常', async () => {
    const [a, b] = await crew('被暫停的', '看到的人'), g = await group(b, '片名群', a), one_ = (k, t, s) => [{ k, t, s }], shown = async () => (await b.sync(g, 'library')).filter((x) => x.kind === 'work').map((x) => x.title + (x.marks.some((m) => m.p === a.id) ? '＋' : '')).sort()
    await a.share(g, one_('t:舊的', '舊的', 'want')); await b.share(g, one_('w:nana@anime', '娜娜', 'done')); await run("insert into public.warmth_link_holds(user_id, level, reason) values ($1, 'mute', '測試')", a.id)
    assert.deepEqual(await a.share(g, one_('t:新的', '你們都很笨', 'done')), { n: 0, skip: 1 }); assert.deepEqual(await a.share(g, one_('t:舊的', '你們都很笨', 'done')), { n: 0, skip: 1 })
    assert.deepEqual(await a.share(g, [...one_('t:舊的', '舊的', 'done'), ...one_('w:nana@anime', '娜娜', 'done')]), { n: 2, skip: 0 }); assert.deepEqual(await shown(), ['娜娜＋', '舊的＋'])
    await run('delete from public.warmth_link_holds'); assert.deepEqual(await a.share(g, one_('t:新的', '新的', 'done')), { n: 1, skip: 0 })
  })

  await step('共同坑單：收回的清單塞幾十萬筆，不能讓整個聊天室的小程式都在等他', async () => {
    // 每一部都要跟整張清單比一次：自己先分享六百部，清單越長、占住越久（一千五百部配三十萬筆，會到資料庫切斷為止）
    const [a, b] = await crew('塞爆的', '在等的'), g = await group(a, '塞爆群', b); for (let i = 0; i < 2; i++) await a.share(g, Array.from({ length: 300 }, (_, k) => ({ k: 'w:' + i + '-' + k, t: '第' + k, s: 'done' })))
    const huge = Array.from({ length: 300000 }, (_, i) => 'w:沒有這部' + i), took = async (fn) => { const t = Date.now(); await fn(); return Date.now() - t }, n = await took(() => fails(a.share(g, [], huge), 'LINK_TOO_BIG')); assert.ok(n < 1500, '一次占住 ' + n + ' 毫秒')
    assert.ok(await took(() => a.share(g, [], [...huge.slice(0, 1999), 'w:0-0'])) < 1500); assert.equal((await b.sync(g, 'library')).filter((x) => x.kind === 'work').length, 599, '正常的收回照樣做得到')
  })

  await step('推播：一直寫安利、一直回覆，手機上同一個小程式只排一則', async () => {
    const [a, b] = await crew('洗推播', '手機的主人'), g = await group(a, '推播群', b); await push(b)
    for (let i = 0; i < 8; i++) await a.put(g, 'library', 'pitch', { title: '第' + i, body: '看', data: { to: [b.id] } })
    assert.equal(await pushed(b), 1)
  })
  await step('推播：私聊裡關掉對方的訊息之後，他不能改寫小程式讓我的手機一直響', async () => {
    const [a, b] = await crew('一直來的', '想安靜的'), room = await pal(a, b); await push(b); const q = await b.put(room, 'faq', 'ask', { title: '問一下' }), t = await b.put(room, 'talk', 'topic', { title: '作品', data: { key: 't:作品' } }), po = await b.put(room, 'talk', 'post', { parent: t.id, body: '好看' })
    const noise = async () => { await calm(); const r = await a.put(room, 'swap', 'round', { title: '換', data: { n: 1, who: [a.id, b.id] } }); await hand(a, room, r, '甲'); await a.put(room, 'library', 'pitch', { title: '這部', body: '理我', data: { to: [b.id] } }); await a.put(room, 'faq', 'reply', { parent: q.id, body: '理我' }); await a.put(room, 'talk', 'post', { parent: t.id, body: '理我', data: { re: po.id } }) }
    await b.call('friend_set', a.id, J({ messages: false })); await noise(); assert.deepEqual(await run('select title, body from public.warmth_push_queue where user_id = $1', b.uid), [])
    await b.call('friend_set', a.id, J({ messages: true })); await noise(); assert.equal(await pushed(b), 4, '平常照樣通知')
  })

  /* ---------- 註銷、拿掉之後 ---------- */
  await step('交換片單：有人註銷，他寫的理由跟著拿掉，片名和感想還在', async () => {
    const [a, b, c] = await crew('要走的', '留下的', '旁觀二'), g = await group(b, '註銷片單群', a, c), r = await b.put(g, 'swap', 'round', { title: '換', data: { n: 1, who: [a.id, b.id] } })
    const pa = await hand(a, g, r, '甲'), pb = await hand(b, g, r, '乙'); await b.put(g, 'swap', 'note', { parent: pa.id, slot: '0', body: '好看' }); await kill(a)
    const x = await b.get(pa.id); assert.equal(x.data.w[0].t, '甲', J(x)); assert.ok(!J(x).includes('因為'), J(x)); assert.equal((await c.get(pb.id)).data.w[0].t, '乙', '打開過的，不會因為有人註銷又關起來')
    await b.drop((await b.sync(g, 'swap')).find((i) => i.kind === 'note').id); await b.put(g, 'swap', 'note', { parent: pa.id, slot: '0', body: '重看一次' }); await fails(c.put(g, 'swap', 'note', { parent: pa.id, slot: '0', body: '插嘴' }), 'LINK_FORBIDDEN')
    for (const p of [b, c]) { await fails(p.edit(pa.id, { data: list('換掉他的') }), 'LINK_'); await fails(p.drop(pa.id), 'LINK_') }
  })

  await step('年度榜單：揭曉之後有人註銷，票數和提名都不變', async () => {
    const [a, b, c, d] = await crew('開榜六', '要註銷的', '投票六', '投票七'), g = await group(a, '註銷榜單群', b, c, d), { y, picks: [p2] } = await poll(a, g, '乙')
    const p1 = await b.put(g, 'ranking', 'pick', { title: '甲', body: '我推這部', parent: y.id, slot: 'best' }); await a.edit(y.id, { state: 'vote' }); await vote(b, g, y, p1); await vote(c, g, y, p1); await vote(d, g, y, p2); await a.edit(y.id, { state: 'done' })
    const before = await a.call('club_result', y.id); await kill(b); assert.deepEqual(await a.call('club_result', y.id), before, '一比就知道他投給誰'); const x = await a.get(p1.id); assert.equal(x.title, '甲', '有票的提名沒有名字：' + J(x)); assert.ok(!J(x).includes('我推這部') && !J(await c.sync(g, 'ranking')).includes(b.id))
  })

  await step('問答區：採用的回答不見了，問題回到還沒解決', async () => {
    const [a, b, c] = await crew('發問的', '回答的', '看的人'), g = await group(a, '採用群', b, c)
    for (const [how, gone] of [['自己刪', (x) => b.drop(x)], ['管理者刪', (x) => a.drop(x)], ['註銷', () => kill(b)]]) {
      const q = await a.put(g, 'faq', 'ask', { title: how }), r = await b.put(g, 'faq', 'reply', { parent: q.id, body: '電視台官網' }); await a.edit(q.id, { data: { ok: r.id } }); const { rev } = await c.call('mini', g, 'faq', 0)
      await gone(r.id); const now = await c.get(q.id); assert.deepEqual([now.state, now.data.ok], [undefined, undefined], how + '：' + J(now)); assert.ok((await c.call('mini', g, 'faq', rev)).items.some((x) => x.id === q.id), how + '：別的手機也要知道')
    }
  })

  await step('問答區：別人問的問題，管理者、私聊的對方都不能改寫（名字還掛著他）', async () => {
    const [a, b] = await crew('管理者', '發問的二'), g = await group(a, '改寫群', b)
    for (const r of [g, (await b.call('direct', a.id)).room]) {
      const q = await b.put(r, 'faq', 'ask', { title: '去哪裡看', body: '想補番', data: { tags: ['新手'] } }); for (const x of [{ title: '我是笨蛋' }, { body: '我是笨蛋' }, { data: { tags: ['笨蛋'] } }]) await fails(a.edit(q.id, x), 'LINK_FORBIDDEN', J(x))
      await fails(a.call('mini_many', r, 'faq', J([{ id: q.id, item: { title: '我是笨蛋' } }])), 'LINK_FORBIDDEN'); const y = await a.put(r, 'faq', 'reply', { parent: q.id, body: '電視台' })
      await a.edit(q.id, { data: { pin: true } }); await a.edit(q.id, { data: { ok: y.id } }); await b.edit(q.id, { title: '去哪裡看第二季' }); const x = await b.get(q.id); assert.deepEqual([x.title, x.body, x.data.tags, x.data.pin, x.state], ['去哪裡看第二季', '想補番', ['新手'], 1, 'done'], '置頂、採用照樣做得到')
    }
  })

  await step('註銷之後，別人手機裡留著的那一份也要收得到通知', async () => {
    const [a, b, c] = await crew('註銷的人', '留下二', '另一台手機'), g = await group(b, '註銷同步群', a, c), key = 'w:frieren@anime', W = [{ k: key, t: '葬送的芙莉蓮', c: 'anime', s: 'done' }]
    const q = await b.put(g, 'faq', 'ask', { title: '去哪裡看' }), r = await a.put(g, 'faq', 'reply', { parent: q.id, body: '我寫的回答' }), mine = await a.put(g, 'faq', 'ask', { title: '我問的' }), kept = await a.put(g, 'faq', 'ask', { title: '有人回的', body: '我的補充' }); await b.put(g, 'faq', 'reply', { parent: kept.id, body: '回你' })
    const pitch = await b.put(g, 'library', 'pitch', { title: 'NANA', body: '去看' }); await a.mark(pitch.id, 'take', { s: 'seen', say: '我看完哭了' }); await b.share(g, W); await a.share(g, W)
    const was = [await c.call('mini', g, 'faq', 0), await c.call('mini', g, 'library', 0)]; assert.ok(/我寫的回答/.test(J(was)) && /我看完哭了/.test(J(was))); await kill(a)
    const phone = new Map(was.flatMap((x) => x.items).map((x) => [x.id, x])); for (const [app, x] of [['faq', was[0]], ['library', was[1]]]) for (const i of (await c.call('mini', g, app, x.rev)).items) i.gone ? phone.delete(i.id) : phone.set(i.id, i)
    const left = J([...phone.values()]); assert.ok(!/我寫的回答|我問的|我的補充|我看完哭了/.test(left), left); assert.ok(!left.includes(a.id), left); assert.ok(phone.has(kept.id) && phone.get(kept.id).title === '有人回的' && !phone.has(r.id) && !phone.has(mine.id))
    await quiet(b.back(r.id)); assert.ok(!(await c.sync(g, 'faq')).some((x) => x.id === r.id && !x.gone), '清掉的不能變成一則空白的放回來')
  })

  await step('補番、交換片單：加入之後就走掉，不能讓別人永遠完成不了', async () => {
    const [a, b, c] = await crew('一起補的', '也在補的', '加入就走'), g = await group(a, '補番群', b, c), plan = (t) => a.put(g, 'library', 'plan', { title: t, data: { key: 'w:' + t + '@anime', of: 3 } })
    const p1 = await plan('nana'), p2 = await plan('xxxholic'), r = await a.put(g, 'swap', 'round', { title: '換', data: { n: 1, who: [a.id, b.id, c.id] } }), pa = await hand(a, g, r, '甲'), pb = await hand(b, g, r, '乙'), pc = await hand(c, g, r, '丙')
    for (const x of [p1, p2]) await c.mark(x.id, 'pass', { n: 1 }); for (const p of [a, b]) await p.mark(p2.id, 'pass', { n: 3 }); assert.notEqual((await a.get(p2.id)).state, 'done', '他還在，要等他')
    await b.mark(p1.id, 'pass', { n: 3 }); await a.put(g, 'swap', 'note', { parent: pc.id, slot: '0', body: '好看' }); await c.call('leave', g); assert.equal((await a.get(p2.id)).state, 'done', '只差走掉的那個人')
    await a.mark(p1.id, 'pass', { n: 3 }); assert.equal((await a.get(p1.id)).state, 'done', '走掉的人不用等'); await b.put(g, 'swap', 'note', { parent: pa.id, slot: '0', body: '也好看' }); assert.equal((await a.get(r.id)).state, 'done', '收到乙那一份的人走了，不用等')
  })

  await step('有人離開群，同時別人正在寫東西，不會互相卡死', async () => {
    const [a, b, c] = await crew('群主三', '要離開的', '正在寫的'), g = await group(a, '離開群', b, c), other = await pal(b, c), X = id(), gate = await connect(); await b.share(g, [{ k: 'w:frieren@anime', t: '葬送的芙莉蓮', s: 'done' }])
    // 別處佔住同一個編號：正在寫的人已經排到這個聊天室的寫入順序，停在新增那一步
    await gate.query('begin'); await gate.query("insert into public.warmth_mini_items(id, room_id, app, kind, author, title, rev) values ($1, $2, 'faq', 'ask', $3, '佔位', 1)", [X, other, a.id]); const p1 = c.put(g, 'faq', 'ask', { title: '問一下' }, { id: X }); await nap(200); const p2 = b.call('leave', g); await nap(200); await gate.query('rollback')
    for (const x of await Promise.allSettled([p1, p2])) assert.equal(x.status, 'fulfilled', x.reason?.message); assert.equal((await a.sync(g, 'library')).filter((x) => x.kind === 'work').length, 0)
  })

  await step('封鎖、解除好友：對方正在寫小程式、傳訊息，也一定按得成，不會互相卡死', async () => {
    for (const cut of ['block', 'unfriend']) for (const how of ['寫小程式', '傳訊息']) {
      const [a, b, c] = await crew('一直寫的', '要離開他的', '佔位的'), room = await pal(a, b), other = await pal(b, c), X = id(), gate = await connect(); await b.share(room, [{ k: 'w:nana@anime', t: 'NANA', s: 'done' }])
      // 別處佔住同一個編號：對方已經排到這個聊天室的寫入順序，停在新增那一步。這時候按下封鎖，再放他繼續
      await gate.query('begin'); await gate.query('set local session_replication_role = replica')
      if (how === '寫小程式') await gate.query("insert into public.warmth_mini_items(id, room_id, app, kind, author, title, rev) values ($1, $2, 'faq', 'ask', $3, '佔位', 1)", [X, other, c.id])
      else await gate.query("insert into public.warmth_link_messages(room_id, sender_id, kind, body, client_id) values ($1, $2, 'text', '佔位', $3)", [other, a.id, X])
      const p1 = how === '寫小程式' ? a.put(room, 'faq', 'ask', { title: '別走' }, { id: X }) : a.call('send', room, 'text', '別走', '{}', X); await nap(200); const p2 = b.call(cut, a.id); await nap(200); await gate.query('rollback')
      const [x, y] = await Promise.allSettled([p1, p2]); assert.equal(y.status, 'fulfilled', cut + '：' + y.reason?.message); assert.ok(x.status === 'fulfilled' || /^LINK_/.test(x.reason.message), how + '：' + x.reason?.message)
      assert.equal(await one('select public.warmth_link__is_friend($1,$2) v', a.id, b.id), false)
    }
  })

  /* ---------- 禮物 ---------- */
  const give = (p, room, card = {}) => p.card(room, { t: 'gift', kind: 'tea', id: id(), ...card })
  await step('禮物：對方說了不收我的訊息，不能改用禮物附的話、回謝來講', async () => {
    const [a, b, c] = await crew('一直講的', '不想聽的', '同群的'), g = await group(a, '禮物群', b, c)
    await b.call('friend_set', a.id, J({ messages: false })); await fails(give(a, g, { to: b.id, note: '為什麼不回我' }), 'LINK_NOT_FRIEND'); assert.equal((await b.call('gifts')).n, 0)
    await b.call('friend_set', a.id, J({ messages: true })); const m = await give(a, g, { to: b.id }), x = m.meta.card.id; await a.call('friend_set', b.id, J({ messages: false }))
    await fails(b.call('gift_thank', x, '你才是'), 'LINK_NOT_FRIEND'); assert.equal((await b.call('gift_open', x)).opened, true, '拆禮物不受影響')
  })

  await step('禮物：封鎖或解除好友之後，禮物清單和匯出不會一直告訴他對方現在叫什麼、長怎樣', async () => {
    for (const cut of ['block', 'unfriend']) {
      const [a, b] = await crew('送的人', '收的人'), room = await pal(a, b); await give(a, room, { note: '給你' }); await give(b, room); await a.call(cut, b.id)
      await run("update public.warmth_link_profiles set nickname = '搬家後的新名字', avatar = 'data:image/png;base64,TkVXRkFDRQ==' where id = $1", a.id)
      const mine = await b.call('gifts'); assert.ok(!/新名字|TkVXRkFDRQ/.test(J(mine)), cut + '：' + J(mine)); assert.deepEqual([mine.list[0].from.nickname, mine.list[0].note], ['送的人', '給你'], '當時的名字和附的話還在')
      const out = await one('select public.warmth_link__export_gifts($1) v', b.id); assert.ok(!J(out).includes('新名字'), J(out)); assert.deepEqual([out.received[0].from, out.sent[0].to], ['送的人', '送的人'])
    }
  })

  await step('禮物：封鎖之後才拆，送的人看不出來', async () => {
    const [a, b] = await crew('等他拆的', '封鎖他的'), room = await pal(a, b), m1 = await give(a, room), m2 = await give(a, room), look = async () => (await a.call('gift_look', [m1.meta.card.id, m2.meta.card.id])).map((x) => [x.id === m1.meta.card.id, x.opened]).sort()
    await b.call('gift_open', m1.meta.card.id); await b.call('block', a.id); const was = await look(); await b.call('gift_open', m2.meta.card.id); assert.deepEqual(await look(), was)
  })

  await step('禮物：清單不會每一份都再帶一次大頭貼', async () => {
    const [a, b] = await crew('大頭貼很大', '收很多的'), room = await pal(a, b); await run('update public.warmth_link_profiles set avatar = $2 where id = $1', a.id, 'data:image/png;base64,' + 'A'.repeat(150000))
    for (let i = 0; i < 5; i++) await give(a, room); const size = J(await b.call('gifts')).length; assert.ok(size < 20000, '五份禮物回了 ' + size + ' 字')
  })

  await step('禮物：附的話、回謝寫了難聽的，檢舉得到，管理員看得到那句話', async () => {
    const [a, b, c] = await crew('罵人的', '被罵的', '旁邊的人'), room = await pal(a, b), g = id(), h_ = id(); await give(a, room, { id: g, note: '你真的很討厭' }); await give(b, room, { id: h_ }); await a.call('gift_open', h_); await a.call('gift_thank', h_, '誰要你的東西')
    const send = (p, ref) => p.call('report_send', null, 'gift', ref, '騷擾', '', null, false), proof = (ref) => one("select evidence ->> 'text' v from public.warmth_link_reports where kind = 'gift' and ref = $1 and target = $2", ref, a.id)
    await send(b, g); await send(b, h_); assert.match(await proof(g), /你真的很討厭/); assert.match(await proof(h_), /誰要你的東西/)
    for (const [p, ref] of [[a, g], [c, g], [c, h_]]) await fails(send(p, ref), 'LINK_NOT_FOUND', '不是收到的人')
  })

  await step('禮物：送的人註銷，名字和他寫的話不留下', async () => {
    const [a, b] = await crew('要註銷的人', '留著禮物的'), room = await pal(a, b), g = id(); await give(a, room, { id: g, note: '藏在這裡的一段話' }); await b.call('gift_open', g); await kill(a)
    const x = (await b.call('gifts')).list.find((i) => i.id === g), out = await one('select public.warmth_link__export_gifts($1) v', b.id), row = await one('select to_jsonb(g) v from public.warmth_link_gifts g where id = $1', g); assert.equal(x.from, null); assert.equal(x.opened, true)
    assert.ok(!/要註銷的人|藏在這裡/.test(J([x, out, row])), J([x, out, row]))
  })

  await step('禮物：兩個人同時在兩個群互相送，不會互相卡死', async () => {
    const [a, b] = await crew('左邊的', '右邊的'), g1 = await group(a, '一群', b), g2 = await group(a, '二群', b), gate = await connect()
    await gate.query('begin'); await gate.query('lock table public.warmth_link_messages in share mode'); const two = [give(a, g1, { to: b.id }), give(b, g2, { to: a.id })]; await nap(400); await gate.query('commit')
    for (const r of await Promise.allSettled(two)) assert.equal(r.status, 'fulfilled', r.reason?.message)
  })

  /* ---------- 裝扮 ---------- */
  const worn = async (p, who, room = null) => (await p.call('worn', [who.id], room)).people[who.id]
  await step('頭像框：設計檔只留得下固定欄位，塞不進網址、藏字、怪物件', async () => {
    const [a, b] = await crew('藏東西的', '看到的'), room = await pal(a, b)
    const real = { v: 1, name: '海邊的框', series: 'diy', shape: { id: 'free', R: 176, w: 22.5, round: 0.35, seed: 7, path: 'M0,-10 L10 10.5 C1e-3 2 3 4 5 6Z', pts: [1, 2.5, -3] }, pal: { a: '#F6B8CF', b: '#FFF3F7', c: '#D9779C', grad: 'linear', ang: -135 }, mat: { id: 'pearl', rough: 0.45, op: 1, refl: 0.45, refr: 0, glow: 0.05, tex: 0.4, thick: 0.75 }, pat: { id: 'none', col: 'b+', scale: 1, op: 0.45 }, orn: [{ id: 'star', col: 'a', col2: 'c-', n: 1, size: 1, side: 'out', arc: 'full', mat: null }], glow: { col: '#A1B2C3', str: 0.45, size: 0.5 }, hl: { str: 0.5, ang: -135 },
      decos: [{ id: 'd1', m: null, asset: 'pk:s01', layer: 'front', x: 0.3, y: -1, s: 1, r: 0, flip: false, op: 1, mask: 'none', mat: null, col: { a: '#F6B8CF', b: null, c: null }, mo: { id: 'float', amp: 1, spd: 1, delay: 0, dur: null }, kf: [{ t: 0, x: 0, y: 1, r: 0, s: 1, o: 1 }], hide: false, lock: false }], fx: [{ id: 'spark', spd: 1, n: 0.5, amp: 0.5, dir: -1, delay: 0, dur: null, loop: 'loop', when: 'always', col: 'a' }], text: { on: true, v: '晴天 ☀', font: 'round', size: 0.5, col: 'c', pos: 'bottom', sp: 0.12 }, anim: { L: 3, still: false }, av: { z: 1, x: 0, y: 0 }, layers: { glow: 1, back: 1, avatar: 1, frame: 1, orn: 1, hl: 1, front: 0, fx: 1, text: 1 } }
    await a.call('wear', J({ frame: { cfg: real } })); const { name: mine, ...shown } = JSON.parse(J(real, (k, v) => (v === null ? undefined : v))); assert.deepEqual((await worn(b, a)).frame.cfg, shown, '正常的設計檔一個欄位都不能少（框的名字只有本人看得到）'); assert.equal((await a.call('outfit')).now.frame.cfg.name, mine)
    const T = id(); await a.call('theme_save', T, '主題', '', 'all', J({ frame: { cfg: real } })); await a.card(room, { t: 'theme', id: T }); const out = J([await b.call('theme', T), await b.call('themes', 'new', 0), await b.call('messages', room)]); assert.ok(out.includes('晴天') && !out.includes(mine), '主題、主題卡片也不帶框的名字'); assert.equal((await a.call('theme', T)).data.frame.cfg.name, mine)
    const bait = '藏在這裡的一段話', web = '//evil.example/x.png', evil = { ...real, [bait]: 1, note: bait, more: { a: [bait] }, series: bait, shape: { ...real.shape, path: 'M0 0 ' + bait, id: bait, link: web, pts: [1, bait, web] }, pal: { ...real.pal, a: bait, bg: 'image-set("' + web + '")' }, pat: web, decos: [{ ...real.decos[0], asset: web, note: bait }, { ...real.decos[0], src: web, name: bait, mo: { id: bait, u: web }, kf: [{ t: bait, u: web }], col: { a: web, z: bait } }], fx: [bait, { id: web }], orn: { a: bait }, text: { ...real.text, font: bait, href: web }, layers: { glow: bait, x: web } }
    await a.call('wear', J({ frame: { cfg: evil } })); const got = J((await worn(b, a)).frame.cfg); assert.ok(!/evil|藏在/.test(got), got)
    await a.call('theme_save', id(), '主題', '', 'friends', J({ frame: { cfg: evil } })); const pub = J((await b.call('themes', 'friends', 0)).list); assert.ok(!/evil|藏在/.test(pub), pub)
  })

  await step('頭像框：工坊裡現成的、禮包送的、手畫的，留下來的跟原本一樣', async () => {
    // 客戶端（os/frame-core.js 的 normalize）多了欄位、伺服器（__wear_design）沒跟著加，別人看到的框就會少東西：這裡會紅
    const off = () => {}, w = { console, addEventListener: off, setTimeout: off, requestAnimationFrame: off, navigator: {}, localStorage: { getItem: () => null, setItem: off }, matchMedia: () => ({ matches: false, addEventListener: off }), document: { addEventListener: off, createElement: () => ({ getContext: () => null, style: {} }) }, Path2D: class { addPath() {} }, Image: class {} }; w.window = w.self = w
    const box = vm.createContext(w); for (const f of ['core', 'art', 'lib', 'pack', 'gift']) vm.runInContext(readFileSync(new URL(`../../os/frame-${f}.js`, import.meta.url), 'utf8'), box)
    const FK = w.FrameKit, mine = { name: '手畫的 框 ☀', shape: { id: 'free', round: 0.12345678901234567, path: 'M0,0 L10.5-3e-7 C1 2,3 4,5 6Z', pts: Array.from({ length: 300 }, (_, i) => Math.sin(i / 48) * 163.123456789) }, text: { on: true, v: '晴天 & 雨天', font: 'kai' }, orn: Object.keys(FK.ORN).slice(0, 4).map((k) => ({ id: k, mat: 'pearl' })), decos: Object.keys(FK.MOT).slice(0, 24).map((m, i) => ({ m, x: 1e-9, y: 0.1 + 0.2, col: { a: '#aabbcc' }, mo: { id: 'float', dur: 3 }, kf: [{ t: 0.1 * i, x: 1, y: 2, r: 3, s: 4, o: 0.5 }] })), fx: ['spark', 'twinkle', 'ringflow'].map((k) => ({ id: k, when: 'tap', col: 'a+' })) }
    const tidy = (o) => (Array.isArray(o) ? o.map(tidy) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().filter((k) => o[k] !== null).map((k) => [k, tidy(o[k])])) : o)
    const all = [...FK.library(), ...w.FrameGift.list.map((x) => x.cfg), mine].map((c) => { const { src, ...x } = JSON.parse(J(FK.normalize(c))); for (const d of x.decos) delete d.name; return x }); assert.ok(all.length > 400 && all.at(-1).decos.length === 24 && all.at(-1).orn.length === 4, '框都載入了：' + all.length)
    const got = await one('select jsonb_agg(public.warmth_link__wear_design(jsonb_strip_nulls(x)) order by i) v from jsonb_array_elements($1::jsonb) with ordinality z(x, i)', J(all)); for (const [i, x] of all.entries()) assert.equal(J(tidy(got[i])), J(tidy(x)), x.name)
  })

  await step('頭像框：沒領的節日款，換哪個入口、換什麼寫法都穿不上', async () => {
    const [a, b] = await crew('想硬穿的', '領到的人'), room = await pal(a, b), W = id(), B = id(), all = await one('select public.warmth_link__fests() v'); assert.ok(all.length >= 8); await a.call('wear_set', W, '平常', J({ enter: 'snow' }))
    for (const f of all) {
      await calm(); for (const frame of [{ fest: f }, { fest: f, cfg: {}, src: '' }]) { await fails(a.call('wear', J({ frame })), 'LINK_FORBIDDEN'); for (const set of [id(), W]) await fails(a.call('wear_set', set, '硬穿', J({ frame })), 'LINK_FORBIDDEN'); await fails(a.call('theme_save', id(), '硬發', '', 'friends', J({ frame, bg: { k: 'wall', id: 'rain' } })), 'LINK_FORBIDDEN') }
      for (const frame of [{ fest: [f] }, { fest: { 0: f } }, { fest: f + ' ' }, { fest: f.toUpperCase() }, { cfg: { v: 1, fest: f, src: f, name: '框' } }, { src: f }, [{ fest: f }], J({ fest: f })]) { await quiet(a.call('wear', J({ frame }))); await quiet(a.call('wear_set', W, '平常', J({ frame }))) }   // 收不收都可以，就是不能留下節日款
      const o = await a.call('outfit'), seen = (await b.call('worn', [a.id], room)).people[a.id]; for (const x of [o.wear, o.now, seen, ...o.sets.map((s) => s.data)]) assert.ok(!J(x).includes(f), f + ' ← ' + J(x))
    }
    // 別人領的、別人的整套，也借不到
    await run("insert into public.warmth_link_wear_gifts(user_id, fest) values ($1, 'xmas')", b.id); await b.call('wear_set', B, '聖誕', J({ frame: { fest: 'xmas' } })); await b.call('wear', J({ frame: { fest: 'xmas' } })); assert.equal((await a.call('worn', [b.id])).people[b.id].frame.fest, 'xmas'); await fails(b.call('theme_save', id(), '轉送', '', 'friends', J({ frame: { fest: 'xmas' }, bg: { k: 'wall', id: 'rain' } })), 'LINK_BAD')
    await fails(a.call('wear', J({ frame: { fest: 'xmas' } })), 'LINK_FORBIDDEN'); await fails(a.call('wear_room', room, 'set', null, B), 'LINK_NOT_FOUND'); await fails(a.call('wear_auto', J({ on: true, day: B, night: B })), 'LINK_BAD'); await a.call('wear', J({ set: B, enter: 'snow' })); assert.ok(!J((await a.call('outfit')).now).includes(B)); await fails(a.call('wear_set', B, '搶走', null), 'LINK_NOT_FOUND')
    const s = await session(a); for (const sql of ["insert into public.warmth_link_wear_gifts(user_id, fest) values ('" + a.id + "', 'xmas')", "update public.warmth_link_wear set data = '{\"frame\":{\"fest\":\"xmas\"}}'", 'select * from public.warmth_link_wear_sets', "select public.warmth_link__wear_clean(null, '{}')"]) await assert.rejects(s.c.query(sql), (e) => e.code === '42501', sql)
  })

  await step('表情包：被檢舉收起來的，不能再用卡片發出去', async () => {
    const [a, b] = await crew('被檢舉的', '收卡片的'), room = await pal(a, b), K = id(), m = await a.photo(); await a.call('sticker_pack_save', K, '壞東西', true); await a.call('stickers_put', K, J([{ id: id(), m, name: '壞', w: 9, h: 9 }]))
    await a.card(room, { t: 'stickers', id: K }); await run('select public.warmth_link__hush_stickers($1)', K); await fails(a.card(room, { t: 'stickers', id: K }), 'LINK_FORBIDDEN')
  })

  await step('表情包：關掉分享之後放進去的新圖，以前收過的人看不到、也傳不出去', async () => {
    const [a, b] = await crew('放私人照的', '收過的'), room = await pal(a, b), K = id(), old = id(), secret = id(), moved = id(), K2 = id(), [m1, m2, m3] = [await a.photo(), await a.photo(), await a.photo()], one_ = (i, m, name) => J([{ id: i, m, name, w: 9, h: 9 }])
    await a.call('sticker_pack_save', K, '貓', true); await a.call('stickers_put', K, one_(old, m1, '舊的')); await b.call('sticker_pack', K, true); await a.call('sticker_pack_save', K, '貓', false)
    await a.call('stickers_put', K, one_(secret, m2, '只給自己看')); await a.call('sticker_pack_save', K2, '私人', false); await a.call('stickers_put', K2, one_(moved, m3, '搬過來的')); await a.call('stickers_set', 'move', [moved], K)
    for (const p of [(await b.call('stickers')).kept[0], await b.call('sticker_pack', K, null)]) { assert.deepEqual(p.items.map((x) => x.name), ['舊的'], '收過的那些還能用'); assert.equal(p.count, 1) }
    await b.card(room, { t: 'sticker', id: old }); for (const x of [secret, moved]) await fails(b.card(room, { t: 'sticker', id: x }), 'LINK_NOT_FOUND'); assert.equal((await a.call('stickers')).mine[0].items.length, 3)
    await b.call('report_send', null, 'stickers', K, '騷擾', '', null, false); const proof = await one("select evidence ->> 'text' v from public.warmth_link_reports where kind = 'stickers' and ref = $1", K); assert.ok(proof.includes('舊的') && !/只給自己看|搬過來的/.test(proof), proof)
    // 不再是好友：收下的還能用，但看不到他現在叫什麼；是好友、或還開著分享就看得到
    const by = async () => (await b.call('stickers')).kept[0].owner.name; assert.equal(await by(), '放私人照的'); await a.call('unfriend', b.id); await run("update public.warmth_link_profiles set nickname = '新的名字' where id = $1", a.id); assert.equal(await by(), ''); assert.equal((await b.call('sticker_pack', K, null)).owner.name, '')
    await a.call('sticker_pack_save', K, '貓', true); assert.equal((await b.call('stickers')).kept[0].items.length, 3, '再打開就都看得到'); assert.equal(await by(), '新的名字')
  })

  await step('裝扮：連按、亂送編號，不會一直叫醒所有好友', async () => {
    const [a, b] = await crew('一直按的', '被叫醒的'), room = await pal(a, b), beat = () => one('select rev v from public.warmth_friend_pulse where pid = $1', b.id); await a.call('wear_room', room, 'bg', J({ k: 'wall', id: 'moon' }))
    const card = await a.card(room, { t: 'backdrop' }), at = async (fn) => { await calm(); const was = Number(await beat()); let stop = ''; for (let i = 0; i < 130 && !stop; i++) await fn(i).catch((e) => { stop = e.message }); return [Number(await beat()) - was, stop] }
    for (const [what, fn] of [['刪掉不存在的一套', () => a.call('wear_set_drop', id())], ['白天晚上自動換', (i) => a.call('wear_auto', J({ on: false, from: '07:' + String(10 + i % 40), to: '19:00' }))]]) { const [n, stop] = await at(fn); assert.ok(n <= 60, what + '叫醒了 ' + n + ' 次'); if (n) assert.match(stop, /^LINK_RATE/, what) }
    await calm(); const was = Number(await one('select rev v from public.warmth_friend_pulse where pid = $1', a.id)); for (let i = 0; i < 20; i++) await b.call('backdrop', card.meta.card.id, false); assert.ok(Number(await one('select rev v from public.warmth_friend_pulse where pid = $1', a.id)) - was <= 1, '同一個回答只通知一次')
  })

  await step('裝扮、表情包：編號亂填，只會收到看得懂的說法', async () => {
    const [a] = await crew('亂填的人'), K = id(), m = await a.photo(), junk = ['-'.repeat(36), '0'.repeat(36), '', null, 5, true, [], {}]; await a.call('sticker_pack_save', K, '包', false)
    for (const set of junk) await a.call('wear', J({ set, enter: 'snow' })); assert.deepEqual((await a.call('outfit')).now, { enter: 'snow' })   // 不認得的編號當作沒填，其他的照樣穿上
    for (const x of junk) { await fails(a.call('stickers_put', K, J([{ id: x, m, name: '貼', w: 9, h: 9 }])), 'LINK_BAD'); await fails(a.call('stickers_put', K, J([{ id: id(), m: x, name: '貼', w: 9, h: 9 }])), 'LINK_') }
  })

  await step('背景邀請：收回之後，對方不能自己用同一個編號送份禮物把它救回來', async () => {
    const [a, b] = await crew('後悔的', '不放手的'), room = await pal(a, b), P = await a.photo(); await a.call('wear_room', room, 'bg', J({ k: 'img', id: P, dim: 20 })); const m = await a.card(room, { t: 'backdrop' }), B = m.meta.card.id; await a.call('recall', m.id)
    await b.card(room, { t: 'gift', kind: 'tea', id: B }); await fails(b.call('backdrop', B, true), 'LINK_NOT_FOUND'); assert.equal((await b.call('worn', [], room)).room.bg ?? null, null)
  })

  await step('背景照片：借出去的，主人看不到別人用在哪個聊天室', async () => {
    const [a, b, c] = await crew('借照片的', '拿去用的', '另一個朋友'), room = await pal(a, b), other = await pal(b, c), P = await a.photo(); await a.call('wear_room', room, 'bg', J({ k: 'img', id: P, dim: 20 })); const m = await a.card(room, { t: 'backdrop' })
    await b.call('backdrop', m.meta.card.id, true); await b.call('wear_room', other, 'bg', J({ k: 'img', id: P, dim: 20 })); const S = id(); await b.call('wear_set', S, '借的', J({ bg: { k: 'img', id: P, dim: 0 } })); await b.call('wear', J({ bg: { k: 'img', id: P, dim: 0 } }))
    const uses = (await a.call('media_mine')).files.find((x) => x.id === P).uses, all = J(uses); assert.ok(!all.includes(other) && !all.includes(b.id.slice(0, 30)) && !all.includes(S), all)
    await b.call('wear_room', other, 'bg', null); await b.call('wear_room', room, 'bg', null); await b.call('wear_set_drop', S); await b.call('wear', J({ bg: null })); assert.equal((await a.call('media_mine')).files.find((x) => x.id === P).uses.length, uses.length - 4, '不用了就放開')
  })
  await step('背景照片：借去用的人註銷了，照片就放開，不會一直佔著主人的用量', async () => {
    const [a, b, c] = await crew('借出的人', '要註銷的', '同群的'), g = await group(a, '借用群', b, c), P = await a.photo(), img = J({ k: 'img', id: P, dim: 0 }), uses = async () => (await a.call('media_mine')).files.find((x) => x.id === P).uses.length; await a.call('wear_room', g, 'bg', img)
    const before = await uses(); await b.call('backdrop', (await a.card(g, { t: 'backdrop' })).meta.card.id, true); const base = await uses(); await b.call('wear_set', id(), '借的', J({ bg: { k: 'img', id: P, dim: 0 } })); await b.call('wear', J({ bg: { k: 'img', id: P, dim: 0 } })); assert.equal(await uses(), base + 2)
    await kill(b); assert.equal(await uses(), before + 1, '只剩自己的背景和那張邀請')
  })

  await step('背景照片：借來的被主人刪掉之後，不能害我換不了別的、改不了名', async () => {
    const [a, b] = await crew('刪照片的', '還在用的'), room = await pal(a, b), P = await a.photo(), S = id(), N = id(), img = { k: 'img', id: P, dim: 0 }; await a.call('wear_room', room, 'bg', J(img)); await b.call('backdrop', (await a.card(room, { t: 'backdrop' })).meta.card.id, true)
    await b.call('wear_set', S, '白天', J({ bg: img, enter: 'snow' })); await b.call('wear_set', N, '晚上', J({ bg: img, enter: 'snow' })); await b.call('wear_auto', J({ on: true, day: S, night: N })); await a.call('media_drop', [P])
    const one_ = (await b.call('wear_set', S, '改個名字')).sets.find((x) => x.id === S); assert.deepEqual([one_.name, one_.data], ['改個名字', { enter: 'snow' }]); assert.deepEqual((await b.call('wear', J({ enter: 'leaf' }))).wear, { enter: 'leaf' }, '不在的照片拿掉，其他照換')
    await fails(b.call('wear', J({ bg: img })), 'LINK_NOT_FOUND', '自己再選一次要說清楚')
  })

  await step('表情包：別人在哪個聊天室用過我的表情，看不到', async () => {
    const [a, b, c] = await crew('做表情的', '收下來用的', '聊天的另一邊'), room = await pal(a, b), other = await pal(b, c), K = id(), S = id(), m = await a.photo(); await a.call('sticker_pack_save', K, '貓', true); await a.call('stickers_put', K, J([{ id: S, m, name: '貓', w: 9, h: 9 }]))
    await b.call('sticker_pack', K, true); await b.card(other, { t: 'sticker', id: S }); await a.card(room, { t: 'sticker', id: S }); const uses = () => a.call('media_mine').then((x) => x.files.find((f) => f.id === m).uses)
    assert.ok(!J(await uses()).includes(other), J(await uses())); const n = (await uses()).length; await run('delete from public.warmth_link_rooms where id = $1', other); assert.equal((await uses()).length, n - 1, '聊天室不在了就放開'); await run('delete from public.warmth_link_rooms where id = $1', room); assert.equal((await uses()).length, n - 2)
  })

  await step('暫停發言的帳號，不能改用頭像框上的字說話', async () => {
    const [a, b] = await crew('被暫停的人', '看得到的人'), room = await pal(a, b), S = id(), say = (v) => ({ frame: { cfg: { name: '框', text: { on: true, v } } } }), pic = { frame: { cfg: { name: '框', pal: { a: '#AABBCC' }, text: { on: true, v: '以前寫的' } } } }
    await a.call('wear', J(say('以前寫的'))); await run("insert into public.warmth_link_holds(user_id, level, reason) values ($1, 'mute', '測試')", a.id)
    try {
      await fails(a.call('wear', J(say('你們都很笨'))), 'LINK_HELD'); await fails(a.call('wear_set', S, '一套', J(say('你們都很笨'))), 'LINK_HELD'); await fails(a.call('theme_save', id(), '', '', 'friends', J(say('你們都很笨'))), 'LINK_')
      await a.call('wear', J(pic)); await a.call('wear', J({ enter: 'snow' })); await a.call('wear_set', S, '一套', J(pic)); assert.equal((await worn(b, a, room)).frame.cfg.text.v, '以前寫的', '換顏色、換別的不受影響')
      const T = id(); await run("insert into public.warmth_link_themes(id, owner, name, data) values ($1, $2, '主題', $3)", T, a.id, J({ bg: { k: 'wall', id: 'rain' } })); await fails(a.call('theme_save', T, '主題', '', 'friends', J(say('你們都很笨'))), 'LINK_HELD')
      // 框的名字沒有人看得到，改了也傳不到別人那裡
      const hid = { frame: { cfg: { name: '你們都很笨', text: { on: true, v: '以前寫的' } } } }; await a.call('wear_set', S, '一套', J(hid)); await a.call('wear_room', room, 'set', null, S); await a.call('wear', J(hid)); const all = J([await b.call('worn', [a.id], room), await b.call('worn', [a.id])]); assert.ok(all.includes('以前寫的') && !all.includes('你們都很笨'), all)
    } finally { await run('delete from public.warmth_link_holds') }
  })

  await step('暫停發言的帳號，不能把事先存好、沒戴過的字一套一套換上來講；本來就戴著的照舊', async () => {
    const [a, b] = await crew('存了好幾套的人', '看得到的人'), room = await pal(a, b), say = (v) => J({ frame: { cfg: { text: { on: true, v } } } }), [now, day, bound, hid1, hid2] = [0, 1, 2, 3, 4].map(() => id()), seen = async (r = null) => (await worn(b, a, r))?.frame?.cfg?.text?.v
    for (const [s, v] of [[now, '平常的'], [day, '白天的'], [bound, '聊天室的'], [hid1, '你們都很笨'], [hid2, '滾出去']]) await a.call('wear_set', s, v, say(v)); await a.call('wear', say('平常的')); await a.call('wear_room', room, 'set', null, bound)
    await run("insert into public.warmth_link_holds(user_id, level, reason) values ($1, 'mute', '測試')", a.id)
    try {
      for (const v of ['你們都很笨', '滾出去']) await fails(a.call('wear', say(v)), 'LINK_HELD'); await fails(a.call('wear_room', room, 'set', null, hid1), 'LINK_HELD'); await fails(a.call('wear_auto', J({ on: true, day, night: hid2 })), 'LINK_HELD'); await fails(a.call('wear_set', bound, '改掉', say('滾出去')), 'LINK_HELD')
      assert.deepEqual([await seen(), await seen(room)], ['平常的', '聊天室的']); await a.call('wear', say('聊天室的')); await a.call('wear', say('平常的')).then(() => assert.fail('換掉之後就不是大家看得到的了'), (e) => assert.match(e.message, /^LINK_HELD/))
      await a.call('wear', J({ frame: { src: 'sweet-9-2' } })); await a.call('wear_room', room, 'set', null, null); await a.call('wear_auto', J({ on: false, day, night: hid2 })); await a.call('wear_set_drop', hid1); assert.deepEqual([await seen(), await seen(room)], [undefined, undefined], '換成沒有字的、拿掉、刪掉都可以')
    } finally { await run('delete from public.warmth_link_holds') }
    await a.call('wear_auto', J({ on: true, day, night: day })); assert.equal(await seen(), '白天的', '解除之後照常')
  })

  await step('暫停發言的帳號，不能把只給好友的主題改成公開、不能把以前刪掉的主題再放出來', async () => {
    const [a, b] = await crew('存了主題的人', '陌生人'), [F, O] = [id(), id()], wall = J({ bg: { k: 'wall', id: 'rain' } }); await a.call('theme_save', F, '你們都很笨', '', 'friends', wall); await a.call('theme_save', O, '滾出去', '', 'all', wall); await a.call('theme_drop', O)
    await run("insert into public.warmth_link_holds(user_id, level, reason) values ($1, 'mute', '測試')", a.id)
    try { await fails(a.call('theme_save', F, '你們都很笨', '', 'all', null), 'LINK_HELD'); await fails(a.call('theme_save', O, '滾出去', '', 'all', wall), 'LINK_HELD'); for (const T of [F, O]) await fails(b.call('theme', T), 'LINK_NOT_FOUND') } finally { await run('delete from public.warmth_link_holds') }
    await a.call('theme_save', F, '你們都很笨', '', 'all', null); await b.call('theme', F)
  })

  await step('暫停發言的帳號，不能把以前刪掉的字放回來；處分之後按錯刪掉的救得回來', async () => {
    const [a, b] = await crew('被暫停的人', '同群的人'), g = await group(b, '放回來群', a), t = await b.put(g, 'talk', 'topic', { title: 'NANA', data: { key: 'w:nana@anime' } }), at = async (x) => (await b.get(x.id))?.gone !== true
    const mk = async () => [await a.put(g, 'talk', 'post', { parent: t.id, body: '你們都很笨' }), await a.put(g, 'faq', 'ask', { title: '你們都很笨' }), await a.put(g, 'library', 'pitch', { title: 'NANA', body: '你們都很笨' }), await a.put(g, 'todo', 'task', { title: '你們都很笨' })], old = await mk(), now = await mk()
    for (const x of old) await a.drop(x.id); await run("insert into public.warmth_link_holds(user_id, level, reason) values ($1, 'mute', '測試')", a.id)
    try { for (const x of old) { await fails(a.back(x.id), 'LINK_HELD', x.app); assert.equal(await at(x), false) } for (const x of now) { await a.drop(x.id); await a.back(x.id); assert.equal(await at(x), true, x.app) } } finally { await run('delete from public.warmth_link_holds') }
    for (const x of old) { await a.back(x.id); assert.equal(await at(x), true, '解除之後照常') }
    // 沒有字的照片、朋友圈的動態也一樣；群主放回別人的、勾完重複的待辦（系統補出下一次）照常
    await calm(); const pic = async () => { const m = id(); await a.call('mini_blob_put', g, m, 'data:image/png;base64,iVBORw0KGgo=', 'x'); return a.put(g, 'album', 'photo', { data: { m, w: 9, h: 9 } }) }, post = async () => (await a.call('moment_post', J({ type: 'text', text: '你們都很笨', see: 'friends' }))).id, shown = async (m) => !(await run('select gone from public.warmth_link_moments where id = $1', m))[0].gone
    const [p1, p2, m1, m2, mine] = [await pic(), await pic(), await post(), await post(), await a.put(g, 'talk', 'post', { parent: t.id, body: '好看' })], set = async (x, state) => a.put(g, 'todo', 'task', { state }, { id: x.id, ver: (await a.get(x.id)).ver })
    const job = await b.put(g, 'todo', 'task', { title: '倒垃圾', due: new Date(Date.now() + 864e5).toISOString(), data: { repeat: 'day', tz: 'Asia/Taipei' } }), next = async () => (await run("select gone from public.warmth_mini_items where room_id = $1 and app = 'todo' and title = '倒垃圾' and id <> $2", g, job.id))[0]?.gone; await set(job, 'done'); await set(job, ''); assert.equal(await next(), true)
    await a.drop(p1.id); await a.call('moment_drop', m1, false); await b.drop(mine.id); await run("insert into public.warmth_link_holds(user_id, level, reason) values ($1, 'mute', '測試')", a.id)
    try {
      await fails(a.back(p1.id), 'LINK_HELD'); await fails(a.call('moment_drop', m1, true), 'LINK_HELD'); assert.deepEqual([await at(p1), await shown(m1)], [false, false])
      await a.drop(p2.id); await a.back(p2.id); await a.call('moment_drop', m2, false); await a.call('moment_drop', m2, true); assert.deepEqual([await at(p2), await shown(m2)], [true, true]); await b.back(mine.id); assert.equal(await at(mine), true); await set(job, 'done'); assert.equal(await next(), false)
    } finally { await run('delete from public.warmth_link_holds') }
    const his = await a.put(g, 'talk', 'post', { parent: t.id, body: '也好看' }); await b.drop(his.id); await run("insert into public.warmth_link_holds(user_id, level, reason) values ($1, 'mute', '測試')", b.id); try { await b.back(his.id); assert.equal(await at(his), true) } finally { await run('delete from public.warmth_link_holds') }
  })

  await step('暫停發言的帳號，不能往別人收下的表情包放新圖說話', async () => {
    const [a, b] = await crew('被暫停的人', '收下的人'), open_ = id(), own = id(), pic = async () => J([{ id: id(), m: await a.photo(), name: '', w: 9, h: 9 }]), seen = async () => (await b.call('stickers')).kept[0].items.length
    for (const [k, share] of [[open_, true], [own, false]]) { await a.call('sticker_pack_save', k, '貓', share); await a.call('stickers_put', k, await pic()) } await b.call('sticker_pack', open_, true); await run("insert into public.warmth_link_holds(user_id, level, reason) values ($1, 'mute', '測試')", a.id)
    try {
      await fails(a.call('stickers_put', open_, await pic()), 'LINK_HELD'); const r = await a.call('stickers_put', own, await pic()), mine = r.mine.find((p) => p.id === own); assert.equal(mine.items.length, 2, '只有自己看得到的照常'); await fails(a.call('stickers_set', 'move', [mine.items[1].id], open_), 'LINK_HELD')
      await a.call('sticker_pack_save', own, '貓', true).then(() => assert.fail('暫停期間不能把私人的打開'), (e) => assert.match(e.message, /^LINK_HELD/)); assert.equal(await seen(), 1)
    } finally { await run('delete from public.warmth_link_holds') }
    await a.call('stickers_put', open_, await pic()); assert.equal(await seen(), 2)
  })
  await step('主題：框上的字寫了難聽的，檢舉得到，管理員看得到那句話', async () => {
    const [a, b] = await crew('做主題罵人的', '檢舉主題的'), T = id(); await a.call('theme_save', T, '夏日', '', 'all', J({ frame: { cfg: { v: 1, shape: { id: 'circle', R: 176, w: 19 }, text: { on: true, v: '你真的很討厭' } } } }))
    await b.call('report_send', null, 'theme', T, '騷擾', '', null, false); assert.match(await one("select evidence ->> 'text' v from public.warmth_link_reports where kind = 'theme' and ref = $1", T), /你真的很討厭/)
  })

  await step('主題、表情包：被檢舉收起來之後，刪掉再用同一個編號存一次，舊的卡片還是打不開', async () => {
    const [a, b, c, d, z] = await crew('被檢舉的作者', '檢舉一', '檢舉二', '檢舉三', '後來的人'), wall = J({ bg: { k: 'wall', id: 'rain' } }), open_ = async (T, K) => [await z.call('theme', T), await z.call('sticker_pack', K, null)], shut = async (T, K) => { await fails(z.call('theme', T), 'LINK_NOT_FOUND'); await fails(z.call('sticker_pack', K, null), 'LINK_NOT_FOUND') }
    const make = async () => { const T = id(), K = id(); await a.call('theme_save', T, '難看的', '', 'all', wall); await a.call('sticker_pack_save', K, '難看的', true); return [T, K] }, again = async (T, K) => { await a.call('theme_drop', T); await a.call('sticker_pack_drop', K); await a.call('theme_save', T, '難看的', '', 'all', wall); await a.call('sticker_pack_save', K, '難看的', false); return quiet(a.call('sticker_pack_save', K, '難看的', true)) }
    const say = (p, T, K) => Promise.all([['theme', T], ['stickers', K]].map(([k, x]) => p.call('report_send', null, k, x, '不當內容', '', null, false))), judge = async (act, T, K) => { for (const [k, x] of [['theme', T], ['stickers', K]]) await run("select public.warmth_link_desk_do('r', (select id from public.warmth_link_reports where kind = $1 and ref = $2 order by id limit 1), $3)", k, x, J({ act })) }
    // 滿三個人檢舉，還在等人看
    const one_ = await make(); await open_(...one_); for (const p of [b, c, d]) await say(p, ...one_); await shut(...one_); await again(...one_); await shut(...one_); assert.equal((await a.call('theme', one_[0])).hush, true, '作者看得到在審核'); await fails(a.call('sticker_pack_save', one_[1], '難看的', true), 'LINK_FORBIDDEN')
    // 一個人檢舉，管理員判移除；改判沒事之後，同一個編號又能用
    const two = await make(); await say(b, ...two); await judge('remove', ...two); await shut(...two); await again(...two); await shut(...two); await judge('keep', ...two); await again(...two); await open_(...two)
    // 判移除之後，同夥（或本來檢舉的人）再檢舉一次，那筆紀錄會變回等人看：不能因此當成沒判過
    for (const who of [[b], [b, c]]) { await calm(); const x = await make(); for (const p of [b, c]) await say(p, ...x); await judge('remove', ...x); for (const p of who) for (const [k, i] of [['theme', x[0]], ['stickers', x[1]]]) await quiet(p.call('report_send', null, k, i, '不當內容', '', null, false)); await again(...x); await shut(...x) }
    // 沒有人檢舉過的，刪掉再放照常
    const three = await make(); await again(...three); await open_(...three)
  })

  await step('表情包：作者刪掉的那一張，別人拿同一個編號放別的圖，收下的人不會替他傳出去', async () => {
    const [a, b, c] = await crew('原本的作者', '接手編號的人', '收下來用的人'), room = await pal(a, c), K = id(), K2 = id(), S = id(), m = await a.photo(), sent = { t: 'sticker', id: S, m, name: '貓', w: 9, h: 9 }   // 手機傳的就是這樣（os/link/skin.mjs）
    await a.call('sticker_pack_save', K, '貓', true); await a.call('stickers_put', K, J([{ id: S, m, name: '貓', w: 9, h: 9 }])); await c.call('sticker_pack', K, true); assert.equal((await c.card(room, sent)).meta.card.m, m); await a.call('stickers_set', 'drop', [S])
    await b.call('sticker_pack_save', K2, '狗', true); await b.call('stickers_put', K2, J([{ id: S, m: await b.photo(), name: '難看的圖', w: 9, h: 9 }])); await fails(c.card(room, sent), 'LINK_NOT_FOUND')
    const mine = await c.photo(); assert.equal((await c.card(room, { t: 'sticker', m: mine, name: '自己的' })).meta.card.m, mine, '從 AI 聊天的表情庫傳自己的圖照常')
  })

  await step('表情包：受保護的帳號做的，卡片轉傳到陌生人那裡打不開、也不寫是誰；好友、同群、收過的照常', async () => {
    const [kid, f, g1, z] = await crew('受保護的', '他的好友', '同一個群的', '陌生人'), away = await pal(f, z), K = id(); await kid.call('sticker_pack_save', K, '我畫的', true); await kid.call('stickers_put', K, J([{ id: id(), m: await kid.photo(), name: '我', w: 9, h: 9 }])); const g = await group(f, '同一個班', kid, g1); await minor(kid)
    await fails(z.call('sticker_pack', K, null), 'LINK_NOT_FOUND'); const card = await f.card(away, { t: 'stickers', id: K }); assert.ok(!J(card).includes('受保護的') && !J(await z.call('messages', away)).includes('受保護的')); await fails(z.call('sticker_pack', K, true), 'LINK_NOT_FOUND')
    const K2 = id(); await f.call('sticker_pack_save', K2, '一般帳號的', true); await f.call('stickers_put', K2, J([{ id: id(), m: await f.photo(), name: '他', w: 9, h: 9 }])); await z.call('sticker_pack', K2, true); assert.equal((await z.card(away, { t: 'stickers', id: K2 })).meta.card.by, card.meta.card.by, '轉傳誰做的都一樣不寫名字，猜不出作者是不是受保護'); assert.equal((await z.call('sticker_pack', K2, null)).owner.name, '他的好友')
    assert.equal((await kid.card(g, { t: 'stickers', id: K })).meta.card.by, '受保護的'); for (const p of [f, g1]) assert.equal((await p.call('sticker_pack', K, true)).owner.name, '受保護的')
    await g1.call('leave', g); const [kept] = (await g1.call('stickers')).kept; assert.deepEqual([kept.name, kept.items.length, kept.owner.name], ['我畫的', 1, ''], '收下的還能用，但不再告訴他作者叫什麼')
  })

  await step('主題、收到的禮物：關掉「允許查看資料」的好友，只看得到公開的', async () => {
    const [a, b, c] = await crew('主人', '被關掉的好友', '一般的好友'), rb = await pal(a, b); await pal(a, c); const gift = id(), F = id(), P = id(), wall = J({ bg: { k: 'wall', id: 'rain' } }); await give(b, rb, { id: gift }); await a.call('gift_open', gift); await a.call('pref_set', 'gifts', J({ show: true })); await a.call('theme_save', F, '只給好友的', '', 'friends', wall); await a.call('theme_save', P, '公開的', '', 'all', wall)
    const sees = async (p) => [(await p.call('gifts', a.id)).n, (await p.call('themes', 'friends', 0)).list.map((x) => x.name).sort().join()]; assert.deepEqual([await sees(b), await sees(c)], [[1, '公開的,只給好友的'], [1, '公開的,只給好友的']])
    await a.call('friend_set', b.id, J({ data: false })); assert.deepEqual(await sees(b), [0, '公開的']); await fails(b.call('theme', F), 'LINK_NOT_FOUND'); await b.call('theme', P); assert.deepEqual(await b.call('gifts', a.id), await (async () => { await a.call('pref_set', 'gifts', J({ show: false })); return b.call('gifts', a.id) })(), '跟主人沒打開一樣，看不出是被關的')
    await a.call('pref_set', 'gifts', J({ show: true })); assert.deepEqual(await sees(c), [1, '公開的,只給好友的'])
  })

  await step('主題：帳號改成受保護之後，以前公開的主題陌生人看不到了', async () => {
    const [a, b, z] = await crew('變成受保護', '他的好友', '陌生人'); await pal(a, b); const T = id(); await a.call('theme_save', T, '雨天', '', 'all', J({ bg: { k: 'wall', id: 'rain' } })); const has = async (p, tab) => (await p.call('themes', tab, 0)).list.some((x) => x.id === T); for (const tab of ['new', 'hot']) assert.equal(await has(z, tab), true)
    await minor(a); for (const tab of ['new', 'hot']) assert.equal(await has(z, tab), false); await fails(z.call('theme', T), 'LINK_NOT_FOUND'); assert.equal(await has(b, 'friends'), true); await b.call('theme', T)
  })

  await step('主題工坊：公開的主題很多，打開一頁不會把全部檢查一遍', async () => {
    const [z, a, b] = await crew('看主題的', '作者甲', '作者乙'), c = await connect(); await run("insert into public.warmth_link_themes(id, owner, name, data, see, likes) select gen_random_uuid(), case when g % 2 = 0 then $1::uuid else $2::uuid end, '主題' || g, '{\"bg\":{\"k\":\"wall\",\"id\":\"rain\"}}', 'all', g % 97 from generate_series(1, 3000) g", a.id, b.id); await run('analyze public.warmth_link_themes')
    try {
      for (const tab of ['new', 'hot']) {   // 數得出呼叫了幾次函式，不看時間（機器忙的時候不準）
        await c.query('begin'); await c.query("set local track_functions = 'all'"); await c.query("select set_config('request.jwt.claim.sub', $1, true)", [z.uid]); const { list } = (await c.query('select public.warmth_link_themes($1, 0) v', [tab])).rows[0].v, n = (await c.query('select sum(calls)::int v from pg_stat_xact_user_functions')).rows[0].v; await c.query('rollback')
        assert.equal(list.length, 24); assert.ok(n < 1000, tab + ' 呼叫了 ' + n + ' 次')
      }
    } finally { await run("delete from public.warmth_link_themes where owner in ($1, $2)", a.id, b.id) }
  })

  await step('群組裡被封鎖，從裝扮看不出來', async () => {
    const [o, a, b] = await crew('群主二', '封鎖人的', '被封鎖的'), g = await group(o, '看不出來', a, b); await a.call('wear', J({ enter: 'snow' }))
    assert.equal((await worn(b, a, g)).enter, 'snow'); await a.call('block', b.id); for (const room of [g, null]) for (const [p, who] of [[b, a], [a, b]]) assert.deepEqual(await worn(p, who, room), {}, '跟沒打扮的人一樣')
  })

  await step('背景邀請：兩個人同時答應對方，不會互相卡死', async () => {
    const [a, b] = await crew('甲方', '乙方'), room = await pal(a, b), other = await group(a, '兩人群', b); await a.call('wear_room', room, 'bg', J({ k: 'wall', id: 'moon' })); await b.call('wear_room', other, 'bg', J({ k: 'wall', id: 'rain' }))
    const x = (await a.card(room, { t: 'backdrop' })).meta.card.id, y = (await b.card(other, { t: 'backdrop' })).meta.card.id, [hi, lo] = a.id > b.id ? [a, b] : [b, a], gate = await connect()
    for (const first of [hi, lo]) {
      const second = first === hi ? lo : hi, of = (p) => (p === a ? y : x); await calm(); await gate.query('begin'); await gate.query('select 1 from public.warmth_friend_pulse where pid = $1 for update', [first.id])
      const p1 = first.call('backdrop', of(first), true); await nap(150); const p2 = second.call('backdrop', of(second), true); await nap(150); await gate.query('commit'); for (const r of await Promise.allSettled([p1, p2])) assert.equal(r.status, 'fulfilled', r.reason?.message)
      await run("update public.warmth_link_backdrops set said = '{}'")
    }
  })

  /* ---------- 掃一遍 ---------- */
  // 秘密都放好之後，把每一支開放的函式用別人的身分、已知的全部編號叫一遍（叫完就退回），結果和錯誤訊息裡一個字都不能出現。
  // 新加的函式會自動掃到。本來就是「看了才給」的（club_peek）和要連到外面的不掃
  await step('每一支開放的函式都用別人的身分叫一遍，秘密一個字都不能出現', async () => {
    const [o, a, b, c, z] = await crew('掃描群主', '有秘密的', '他的好友', '同群的人', '路過的人'); await pal(o, a); await pal(o, b); await pal(o, c); const ab = await pal(a, b), g = await group(o, '掃描群', a, b, c), wall = J({ k: 'wall', id: 'zqmine' })
    const round = await a.put(g, 'swap', 'round', { title: '片單', data: { n: 1, who: [a.id, b.id] } }), pick = await a.put(g, 'swap', 'pick', { parent: round.id, data: { w: [{ t: 'zqsealed', y: 'zqsealed' }] } }), { y, picks: [p1] } = await poll(o, g, '甲', '乙'); await o.edit(y.id, { state: 'vote' }); const ballot = await vote(a, g, y, p1)
    const topic = await a.put(g, 'talk', 'topic', { title: '芙莉蓮', data: { key: 'w:f@anime', of: 28 } }); await a.put(g, 'talk', 'post', { title: 'zqspoil', body: 'zqspoil', parent: topic.id, data: { at: 9 } }); await a.put(g, 'library', 'pitch', { title: 'zqgroup', body: 'zqgroup' }); const ask = await a.put(g, 'faq', 'ask', { title: 'zqgroup' })
    const gift = id(); await give(a, g, { id: gift, to: b.id, note: 'zqgift' }); await b.call('gift_open', gift); await b.call('gift_thank', gift, 'zqgift'); const L = id(), at = Date.now(); await a.call('den_push', J([{ id: L, kind: 'anime', v: { title: 'zqmine' }, t: { title: at } }]), J([{ id: id(), list: L, key: 't:zqmine', v: { title: 'zqmine' }, t: { title: at } }]))
    const K = id(), S = id(), T = id(), W = id(); await a.call('sticker_pack_save', K, 'zqmine', false); await a.call('stickers_put', K, J([{ id: S, m: await a.photo(), name: 'zqmine', w: 9, h: 9 }])); await a.call('theme_save', T, 'zqfriend', 'zqfriend', 'friends', J({ bg: { k: 'wall', id: 'rain' } }))
    await a.call('wear_set', W, 'zqmine', J({ bg: { k: 'wall', id: 'zqmine' } })); await a.call('wear', J({ bg: { k: 'wall', id: 'zqmine' }, enter: 'snow' })); await a.call('wear_room', g, 'bg', wall); await a.call('pref_set', 'draft:x', J('zqmine')); await a.call('remark', b.id, 'zqmine'); await a.call('send', ab, 'text', 'zqdirect', '{}', id()); await a.call('moment_post', J({ type: 'text', text: 'zqfriend', see: 'friends' }))
    const mine = ['zqmine', 'zqsealed', 'zqspoil'], roles = [[b, mine], [c, [...mine, 'zqgift', 'zqdirect', 'zqfriend']], [z, [...mine, 'zqgift', 'zqdirect', 'zqfriend', 'zqgroup']]], uuids = [a.id, b.id, g, ab, round.id, pick.id, y.id, p1.id, ballot.id, topic.id, ask.id, gift, L, K, S, T, W], bigs = (await run('select id from public.warmth_link_messages where room_id = any ($1) union all select id from public.warmth_link_moments where owner = $2', [g, ab], a.id)).map((x) => Number(x.id))
    const words = { p_app: ['talk', 'swap', 'ranking', 'faq', 'library'], p_kind: ['gift', 'stickers', 'theme', 'mini', 'text', 'all'], p_tab: ['new', 'friends', 'liked'], p_part: ['me', 'chats', 'social', 'groups', 'mini', 'outfit'], p_ref: uuids, p_code: [a.code], p_key: [a.code] }
    const pool = (name, ty) => ({ uuid: name === 'p_room' ? [g, ab] : uuids, 'uuid[]': [uuids], bigint: /before|since|after|from|rev|ops|fx|chat|upto|seen/.test(name) ? [0, 9e15] : bigs, 'bigint[]': [bigs], integer: [0, 1], 'integer[]': [[0]], boolean: [true, false], jsonb: ['{}', '[]'], 'text[]': [['x']], text: words[name] || ['list', 'get', 'look', 'zq', ''] }[ty] ?? (/^timestamp/.test(ty) ? ['2000-01-01', '2100-01-01'] : [null]))
    const fns = await run("select p.proname n, coalesce(p.proargnames, '{}') names, (select coalesce(json_agg(format_type(t, null) order by i), '[]') from unnest(p.proargtypes::oid[]) with ordinality u(t, i)) types, p.pronargdefaults d from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute') and p.proname ~ '^warmth_link_' and p.proname !~ '^warmth_link_(club_peek$|begin_turn|send_|party_|direct_|media_put|mini_blob_put|album_put|mini_file_put|call|voice_route)' order by 1")
    const leaks = new Set(), reached = {}, open_ = ['zqgroup', 'zqgift', 'zqfriend', 'zqdirect'], seesVote = new RegExp('"id":"' + ballot.id + '"[^{}]*([{][^{}]*[}])?[^{}]*' + p1.id); let done = 0
    const fire = async (s, [p, no], name, args, sql = args.map((_, i) => '$' + (i + 1)).join(', ')) => {
      let out; await s.c.query('begin'); try { out = J((await s.c.query('select public.' + name + '(' + sql + ') v', args)).rows); done++ } catch (e) { out = e.message } await s.c.query('rollback')
      const given = J(args); for (const w of open_) if (out.includes(w)) (reached[w] ||= new Set()).add(p.nickname)
      for (const w of no) if (out.includes(w) && !given.includes(w)) leaks.add(name + ' 讓' + p.nickname + '看到 ' + w)
      if (seesVote.test(out) && !given.includes(p1.id)) leaks.add(name + ' 讓' + p.nickname + '看到選票')
    }
    await Promise.all(roles.map(async (role) => {
      const s = await session(role[0])
      for (const f of fns) {
        const ps = f.names.slice(0, f.types.length).map((name, i) => ({ name, must: i < f.types.length - f.d, pool: pool(name, f.types[i]) })), rounds = Math.max(ps.length > 1 ? 4 : 1, ...ps.map((x) => x.pool.length))
        for (let i = 0; i < rounds; i++) { const use = ps.filter((x, k) => x.must || (i + k) % 3), args = use.map((x, k) => x.pool[(i + (k ? Math.floor(i / x.pool.length) : 0)) % x.pool.length]); await fire(s, role, f.n, args, use.map((x, k) => x.name + ' => $' + (k + 1)).join(', ')) }
      }
      for (const x of await run('select id, room_id, app, kind, ver from public.warmth_mini_items where room_id = $1', g)) {
        for (const [item, ver] of [['{}', null], ['{}', x.ver], [J({ state: 'done' }), x.ver], [J({ data: { open: true } }), x.ver], [J({ body: 'x' }), x.ver - 1]]) await fire(s, role, 'warmth_link_mini_put', [g, x.app, x.kind, x.id, item, ver])
        for (const k of ['done', 'mine', 'up', 'seen', 'take', 'like', 'star']) await fire(s, role, 'warmth_link_mini_mark', [x.id, k, 'true'])
        await fire(s, role, 'warmth_link_mini_many', [g, x.app, J([{ id: x.id, kind: x.kind, item: {}, ver: x.ver }])]); await fire(s, role, 'warmth_link_mini_share', [g, x.app, x.id, '', null])
      }
      for (const x of uuids) {
        for (const t of ['stickers', 'sticker', 'theme', 'backdrop', 'gift']) await fire(s, role, 'warmth_link_send', [g, 'card', '', J({ card: { t, id: x, m: x, kind: 'tea', to: a.id } }), id()])
        for (const k of ['gift', 'stickers', 'theme', 'mini']) await fire(s, role, 'warmth_link_report_send', [null, k, x, '騷擾', '', null, false])
      }
    }))
    assert.deepEqual([...leaks], []); assert.ok(done > 1000, '真的有叫成功：' + done); for (const w of open_) assert.ok(reached[w]?.size, '應該看得到的人看得到 ' + w)
  })
})
if (bad.length) { console.log(`\n${bad.length} 項沒過`); process.exitCode = 1 } else console.log('\n全部通過')

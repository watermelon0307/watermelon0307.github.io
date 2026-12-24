// 作品討論室、交換片單、年度榜單在伺服器上的規則：雷不到沒看到的人、抽籤誰也偷看不到、選票開票前不外流。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), FILE = '../../supabase/migrations/20270332_warmth_link_talk.sql'
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const sql = await readFile(new URL(FILE, import.meta.url), 'utf8')
  await db.query(sql); await db.query(sql)
  // 推播排隊的表在另一個檔案（要先裝 pg_net），這裡只建它的形狀
  await db.query(`create table if not exists public.warmth_push_subs (id uuid primary key default gen_random_uuid(), user_id uuid not null);
    create table if not exists public.warmth_push_queue (id text primary key, user_id uuid not null, device_id text, kind text not null check (kind in ('message', 'call', 'reminder', 'nudge')), title text not null check (char_length(title) <= 60),
      body text not null check (char_length(body) <= 120), url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz, created_at timestamptz not null default now())`)
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    await run('insert into public.warmth_push_subs(user_id) values ($1)', p.uid)
    const bind = (x) => (x !== null && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Date) ? JSON.stringify(x) : x)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => bind(args[x])))).rows[0].v }
    p.put = async (room, app, kind, item, opt = {}) => { const r = await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null }); return opt.raw ? r : r.item }
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) })
    p.sync = (room, app = null, since = 0) => p.rpc('mini', { p_room: room, p_app: app, p_since: since })
    p.one = async (room, app, item) => (await p.sync(room, app)).items.find((x) => x.id === item)
    p.read = async (...ids) => (await p.rpc('talk_open', { p_ids: ids })).posts
    p.news = async () => { const r = await run('select title, body, url, tag from public.warmth_push_queue where user_id = $1 and sent_at is null and cancelled_at is null order by tag', p.uid); await run('update public.warmth_push_queue set sent_at = now() where user_id = $1', p.uid); return r }
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), d = await join('小魚'), z = await join('路人'), all = [a, b, c, d]
  const ab = await friend(a, b); await friend(a, c); await friend(a, d)
  const group = (await a.call('group_create', '日系同好', [b.id, c.id, d.id])).room
  const later = (min) => new Date(Date.now() + min * 60000).toISOString(), hush = async () => { for (const x of [...all, z]) await x.news() }
  // 時間過了 min 分鐘的樣子：不經過觸發器，直接改表
  const rewind = (item, min) => db.query(`begin; set local session_replication_role = replica; update public.warmth_mini_items set due = now() - interval '${min} minutes', data = data || jsonb_build_object('until', to_char((now() - interval '${min} minutes') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) where id = '${item}'; commit`)
  await hush()

  // ---------- 作品討論室 ----------
  const topic = await a.put(group, 'talk', 'topic', { title: '葬送的芙莉蓮', state: 'done', data: { unit: '話', n: 28, until: '2020-01-01T00:00:00Z' } })
  assert.equal(topic.state, 'over'); assert.equal(topic.data.until, undefined, '討論沒有「結束了就全部公開」這種狀態')
  await a.mark(topic.id, 'pass', { u: 9 }); await b.mark(topic.id, 'pass', { u: 3 })
  const say = (p, unit, body, more = {}, parent = topic.id) => p.put(group, 'talk', 'post', { parent, slot: id(), pos: unit, body, title: '偷塞在標題：' + body, state: 'done', ...more })
  const p9 = await say(a, 9, '沒想到南方勇者早就知道了', { data: { img: [id()], at: 754 } }), p3 = await say(a, 3, '欣梅爾的銅像'), p0 = await say(c, 0, '這部適合睡前看嗎')
  assert.equal(p9.body, '沒想到南方勇者早就知道了', '自己寫的自己看得到'); assert.deepEqual([p9.title, p9.state, p9.slot], ['', undefined, p9.id], '標題、狀態、slot 不能偷放內容')
  let seen = await b.sync(group, 'talk')
  assert.ok(!JSON.stringify(seen).includes('南方勇者') && !JSON.stringify(seen).includes('欣梅爾'), '同步不送任何發言的字'); assert.equal(seen.items.filter((x) => x.sealed === 'close').length, 3)
  assert.deepEqual(seen.items.filter((x) => x.kind === 'post').map((x) => [x.pos, x.author === a.id]).sort(), [[0, false], [3, true], [9, true]], '看得到第幾話有幾則、誰寫的')
  assert.ok(!JSON.stringify(await b.rpc('mini_get', { p_ids: [p9.id] })).includes('南方勇者')); await fails(b.rpc('mini_past', { p_id: p9.id }), 'LINK_FORBIDDEN')
  assert.deepEqual((await b.read(p9.id, p3.id, p0.id)).map((x) => x.body).sort(), ['欣梅爾的銅像', '這部適合睡前看嗎'], '看到第 3 話：第 3 話和不分話的打得開，第 9 話不行')
  assert.deepEqual((await c.read(p9.id, p3.id, p0.id)).map((x) => x.id), [p0.id], '沒標進度就是還沒開始看')
  for (const f of [b.put(group, 'talk', 'post', { body: '改' }, { id: p9.id, ver: 1 }), b.mark(p9.id, 'like')]) await fails(f, 'LINK_FORBIDDEN')
  await fails(b.rpc('talk_like', { p_id: p9.id, p_value: 'cry' }), 'LINK_NOT_FOUND'); await fails(z.rpc('talk_like', { p_id: p3.id, p_value: 'cry' }), 'LINK_NOT_FOUND'); assert.deepEqual(await z.read(p3.id, p0.id), [], '不在聊天室的人什麼都讀不到')
  const mid = (await b.rpc('talk_like', { p_id: p3.id, p_value: 'cry' })).posts[0]; assert.deepEqual(mid.marks.map((m) => [m.p, m.v]), [[b.id, 'cry']])
  const kept = await c.one(group, 'talk', p3.id); assert.deepEqual(kept.marks, []); assert.equal(kept.hush.like.n, 1); assert.ok(!JSON.stringify(kept).includes('cry'), '沒看到那裡的人只知道有幾個回應')
  await fails(b.rpc('talk_like', { p_id: p3.id, p_value: '😭' }), 'LINK_BAD'); assert.deepEqual((await b.rpc('talk_like', { p_id: p3.id })).posts[0].marks, [])
  await b.mark(topic.id, 'pass', { u: 9 }); assert.equal((await b.read(p9.id))[0].data.at, 754); await b.mark(topic.id, 'pass', { u: 'x' }); assert.deepEqual(await b.read(p9.id), [], '進度寫壞了當作還沒看'); await b.mark(topic.id, 'pass', { u: 3 })
  ok('討論室：沒看到那裡的人，內容、圖片編號、回應都不會送到他的裝置；進度到了才打得開')

  const re = await say(b, 1, '我也這樣覺得', {}, p3.id); assert.equal(re.pos, 3, '回覆至少跟著它回的那一則')
  await a.put(group, 'talk', 'post', { pos: 8 }, { id: p3.id, ver: 1 }); assert.equal((await c.mark(topic.id, 'pass', { u: 5 })).item.id, topic.id); assert.deepEqual(await c.read(re.id, p3.id), [], '原本那則往後移，底下的回覆跟著封起來'); await a.put(group, 'talk', 'post', { pos: 3 }, { id: p3.id, ver: 2 })
  await fails(say(b, 3, '回覆的回覆', {}, re.id), 'LINK_BAD'); await fails(say(b, 3, ' 　\n'), 'LINK_BAD'); await fails(say(b, 3, '', { data: { line: ' 　' } }), 'LINK_BAD'); assert.deepEqual((await b.read((await say(b, 3, '', { data: { line: '要是欣梅爾的話一定會這麼做' } })).id))[0].data.line, '要是欣梅爾的話一定會這麼做', '只抄一句台詞也可以'); await fails(a.put(group, 'talk', 'post', { slot: id(), body: '沒有放在討論裡' }), 'LINK_BAD'); await fails(say(b, 3, '傳驗證碼給我'), 'LINK_SAFETY')
  await fails(a.put(group, 'talk', 'post', { parent: p9.id }, { id: p3.id, ver: 3 }), 'LINK_BAD'); assert.equal((await say(b, 1e9, '很後面')).pos, 9999); assert.equal((await say(b, -4, '前面')).pos, 0)
  const th = await say(b, 3, '老師就是魔族', { data: { th: true } }), v1 = await say(a, 9, '', { data: { v: 'yes' } }, th.id); assert.equal(v1.pos, 9)
  assert.deepEqual(await b.read(v1.id), [], '對答案本身也是雷：還沒看到那裡的人不知道有人對過答案'); assert.equal((await b.one(group, 'talk', v1.id)).sealed, 'close')
  await fails(say(a, 9, '', { data: { v: 'no' } }, th.id), 'LINK_ALREADY'); await fails(say(a, 9, '', { data: { v: 'yes' } }, p3.id), 'LINK_BAD'); await fails(say(a, 9, '', { data: { v: '對' } }, th.id), 'LINK_BAD')
  await c.call('block', b.id); assert.deepEqual(await c.read(th.id), [], '封鎖的人寫的不會出現'); await c.call('unblock', b.id)
  ok('討論室：回覆跟著原本那則、猜測與對答案、空白與亂放都擋下來')

  await hush(); await c.mark(topic.id, 'pass', { u: 3 }); const q = await say(a, 9, '第九話的最後一幕')
  assert.deepEqual([await b.news(), await c.news(), await d.news()], [[], [], []], '沒看到那裡的人不會收到通知')
  await say(a, 2, '第二話的早餐'); let n = await b.news(); assert.equal(n.length, 1); assert.equal(n[0].title, '葬送的芙莉蓮'); assert.equal(n[0].body, '藍瀨留了一則'); assert.ok(!JSON.stringify(n).includes('早餐')); assert.equal((await c.news()).length, 1); assert.equal((await d.news()).length, 0, '沒有在追的人不吵')
  const r2 = await say(c, 3, '真的', {}, th.id); n = await b.news(); assert.deepEqual(n.map((x) => [x.body, x.url]), [['Haru回了你的留言', `/link/mini/${group}/talk/${r2.id}`]]); assert.equal((await a.news()).length, 0)
  await a.rpc('mini_drop', { p_id: th.id }); assert.ok(!(await b.sync(group, 'talk')).items.some((x) => x.parent === th.id), '管理者刪掉一則，底下的回覆一起收起來'); await a.rpc('mini_drop', { p_id: th.id, p_back: true }); assert.equal((await b.sync(group, 'talk')).items.filter((x) => x.parent === th.id).length, 2)
  assert.equal((await a.read(q.id))[0].body, '第九話的最後一幕')
  ok('討論室：通知只給看到那裡的人，不帶內容；刪掉可以復原')

  // ---------- 兩個人交換 ----------
  const items = (...t) => ({ data: { items: t.map((x) => ({ t: x, n: '因為' + x })) } })
  const r1 = await a.put(ab, 'swap', 'round', { title: '冬天看的', due: later(60), data: { n: 3, mode: 'draw', until: '2020-01-01T00:00:00Z', who: [z.id] } })
  assert.deepEqual([r1.data.mode, r1.data.until, r1.data.who, r1.data.n], ['pair', undefined, undefined, 3], '兩個人就是互相交換；不會時間到就自己打開')
  await fails(b.rpc('swap_draw', { p_id: r1.id }), 'LINK_BAD'); await fails(a.put(ab, 'swap', 'pick', { parent: r1.id, data: { items: [] } }), 'LINK_BAD'); await fails(a.put(ab, 'swap', 'pick', { parent: r1.id, data: { items: [{ t: ' ' }] } }), 'LINK_BAD')
  const k1 = await a.put(ab, 'swap', 'pick', { parent: r1.id, body: '慢慢看', ...items('夏目友人帳', '蟲師'), data: { ...items('夏目友人帳', '蟲師').data, to: z.id } }); assert.equal(k1.data.to, b.id, '給誰由伺服器寫')
  n = await b.news(); assert.equal(n[0].body, '寫好一份清單了，等你的'); assert.ok(!JSON.stringify(n).includes('夏目'))
  assert.equal((await b.one(ab, 'swap', k1.id)).sealed, 'both'); assert.ok(!JSON.stringify(await b.sync(ab, 'swap')).includes('蟲師'))
  await fails(a.put(ab, 'swap', 'pick', { parent: r1.id, ...items('再一份') }), 'LINK_ALREADY'); for (const s of ['done', 'closed']) assert.equal((await a.put(ab, 'swap', 'round', { state: s }, { id: r1.id, ver: (await a.one(ab, 'swap', r1.id)).ver })).state, undefined, '不能用改狀態偷看')
  const k1b = await a.put(ab, 'swap', 'pick', items('夏目友人帳', '蟲師', '乒乓'), { id: k1.id, ver: 1 }); assert.equal(k1b.data.items.length, 3, '對方還沒交之前可以改')
  const k2 = await b.put(ab, 'swap', 'pick', { parent: r1.id, ...items('海街日記') }); assert.equal(k2.sealed, undefined); assert.match((await a.news())[0].body, /可以拆開了/)
  assert.deepEqual((await b.one(ab, 'swap', k1.id)).data.items.map((x) => x.t), ['夏目友人帳', '蟲師', '乒乓']); assert.deepEqual((await a.one(ab, 'swap', k2.id)).data.items.map((x) => x.t), ['海街日記'])
  await fails(a.put(ab, 'swap', 'pick', items('偷換'), { id: k1.id, ver: 2 }), 'LINK_TOO_LATE'); await fails(a.mark(k1.id, 'done', { x: 1 }), 'LINK_FORBIDDEN')
  const long = Object.fromEntries([...Array(10)].map((_, i) => ['i' + i, { r: 'love', t: '看完那天晚上一直睡不著，又從第一集開始看了一次，謝謝你把它留給我，下次換我' , d: 2500 }])); assert.ok(JSON.stringify(long).length > 0); assert.equal(Object.keys((await b.mark(k1.id, 'done', long)).item.marks[0].v).length, 10, '十樣都寫滿一句話也放得下')
  await fails(z.sync(ab, 'swap'), 'LINK_FORBIDDEN'); await fails(z.rpc('swap_to', { p_id: r1.id }), 'LINK_NOT_FOUND')
  ok('交換片單：兩邊都交了才看得到，拆開之後不能改，給誰由伺服器寫')

  // ---------- 群組抽籤 ----------
  await hush(); const g = await b.put(group, 'swap', 'round', { title: '交換歌單', due: later(600), data: { n: 5 } }); assert.equal(g.data.mode, 'draw'); assert.deepEqual(g.marks.map((m) => [m.p, m.k]), [[b.id, 'join']], '發起的人自己先算一份')
  await fails(b.rpc('swap_draw', { p_id: g.id }), 'LINK_BAD'); for (const p of [a, c, d]) await p.mark(g.id, 'join'); await fails(a.put(group, 'swap', 'pick', { parent: g.id, ...items('早交') }), 'LINK_TOO_LATE')
  await fails(c.rpc('swap_draw', { p_id: g.id }), 'LINK_FORBIDDEN'); await fails(z.rpc('swap_draw', { p_id: g.id }), 'LINK_NOT_FOUND')
  const drawn = await b.rpc('swap_draw', { p_id: g.id }); assert.equal(drawn.item.state, 'drawn'); assert.deepEqual(new Set(drawn.item.data.who), new Set(all.map((x) => x.id)))
  const to = Object.fromEntries(await Promise.all(all.map(async (p) => [p.id, (await p.rpc('swap_to', { p_id: g.id })).to]))); assert.equal(to[b.id], drawn.to)
  { let at = a.id; const ring = new Set(); do { ring.add(at); at = to[at] } while (!ring.has(at)); assert.equal(ring.size, 4, '一個圈，沒有人送給自己、沒有人落單') }
  for (const p of all) { const dump = JSON.stringify(await p.sync(group, 'swap')); assert.ok(!dump.includes('ring') && !dump.includes('vault'), '籤沒有跟著同步出去') }
  assert.equal((await b.rpc('swap_draw', { p_id: g.id })).to, drawn.to, '再按一次不會重抽'); assert.match((await c.news())[0].body, /看看你要寫給誰/)
  assert.equal((await b.rpc('swap_draw', { p_id: g.id, p_back: true })).item.state, undefined); await b.rpc('swap_draw', { p_id: g.id })
  const t2 = Object.fromEntries(await Promise.all(all.map(async (p) => [p.id, (await p.rpc('swap_to', { p_id: g.id })).to])))
  await hush(); const got = {}
  for (const p of [a, b, c]) got[p.id] = await p.put(group, 'swap', 'pick', { parent: g.id, ...items(p.nickname + '的歌'), data: { ...items(p.nickname + '的歌').data, to: z.id } })
  for (const p of [a, b, c]) assert.equal(got[p.id].data.to, t2[p.id])
  await fails(b.rpc('swap_draw', { p_id: g.id, p_back: true }), 'LINK_TOO_LATE')
  assert.ok(!JSON.stringify(await a.sync(group, 'swap')).includes('阿落的歌'), '自己交了也還看不到別人的'); assert.equal((await a.one(group, 'swap', got[b.id].id)).sealed, 'both')
  await fails(d.put(group, 'swap', 'round', { due: later(-1) }, { id: g.id, ver: (await d.one(group, 'swap', g.id)).ver }), 'LINK_FORBIDDEN'); await fails(a.put(group, 'swap', 'pick', { parent: g.id, slot: 'x', ...items('第二份') }), 'LINK_ALREADY')
  got[d.id] = await d.put(group, 'swap', 'pick', { parent: g.id, ...items('小魚的歌') })
  const open_ = await a.sync(group, 'swap'), done = open_.items.find((x) => x.id === g.id); assert.equal(done.state, 'done', '最後一個人交了就一起拆開'); assert.equal(open_.items.filter((x) => x.kind === 'pick' && x.parent === g.id && !x.sealed).length, 4)
  assert.equal(done.vault.ring.length, 4, '拆開之後才看得到誰抽到誰'); assert.match((await a.news())[0].body, /都拆開了/); assert.equal((await d.news()).length, 0, '最後交的那個人自己不用通知')
  await fails(a.put(group, 'swap', 'pick', items('改'), { id: got[a.id].id, ver: 1 }), 'LINK_TOO_LATE')
  ok('群組抽籤：一個圈、只問得到自己的、交齊了一起拆開，拆開前誰都看不到')

  // 提早拆開、期限、有人離開
  const mk = async (mode, who) => { const r = await b.put(group, 'swap', 'round', { title: mode, due: later(600), data: { mode } }); for (const p of who) await p.mark(r.id, 'join'); await b.rpc('swap_draw', { p_id: r.id }); return b.one(group, 'swap', r.id) }
  let e = await mk('all', [a, c]); await fails(d.put(group, 'swap', 'pick', { parent: e.id, ...items('沒報名') }), 'LINK_FORBIDDEN')
  await fails(b.put(group, 'swap', 'round', { state: 'done' }, { id: e.id, ver: e.ver }), 'LINK_BAD'); const ea = await a.put(group, 'swap', 'pick', { parent: e.id, ...items('給大家') }); assert.equal(ea.data.to, 'all')
  await fails(b.put(group, 'swap', 'round', { state: 'done' }, { id: e.id, ver: e.ver }), 'LINK_FORBIDDEN'); await fails(b.put(group, 'swap', 'round', { due: later(-5) }, { id: e.id, ver: e.ver }), 'LINK_FORBIDDEN')
  await b.put(group, 'swap', 'pick', { parent: e.id, ...items('我也交了') }); e = await b.put(group, 'swap', 'round', { state: 'done' }, { id: e.id, ver: e.ver }); assert.equal(e.state, 'done'); assert.equal((await d.one(group, 'swap', ea.id)).sealed, undefined)
  await fails(c.put(group, 'swap', 'pick', { parent: e.id, ...items('太晚') }), 'LINK_TOO_LATE'); await fails(b.put(group, 'swap', 'round', { state: '' }, { id: e.id, ver: e.ver }), 'LINK_BAD')
  let f = await mk('draw', [a, c, d]); const fa = await a.put(group, 'swap', 'pick', { parent: f.id, ...items('準時') }); await rewind(f.id, 1); assert.equal((await b.one(group, 'swap', fa.id)).sealed, undefined, '期限到了，交了的先拆開')
  f = await b.one(group, 'swap', f.id); assert.equal(f.vault, undefined, '還有人沒交，籤先不公開'); await fails(b.put(group, 'swap', 'round', { due: later(60) }, { id: f.id, ver: f.ver }), 'LINK_TOO_LATE')
  await Promise.all([b, c, d].map((p) => p.put(group, 'swap', 'pick', { parent: f.id, ...items('遲交') }))); assert.equal((await a.one(group, 'swap', f.id)).state, 'done', '三個人同一秒交，也只有最後一個把它收起來')
  const m = await mk('draw', [a, c, d]), before = Object.fromEntries(await Promise.all(all.map(async (p) => [p.id, (await p.rpc('swap_to', { p_id: m.id })).to])))
  ok('群組：要先交出自己的才能提早拆；期限到了先拆交了的，遲交的還可以補')

  // ---------- 年度榜單 ----------
  await hush(); const year = await a.put(group, 'ranking', 'year', { title: '2026 年度榜單', due: later(60), data: { y: 2026, n: 3 } }); assert.ok(year.data.until)
  const best = await a.put(group, 'ranking', 'award', { parent: year.id, title: '最佳動畫' }), food = await a.put(group, 'ranking', 'award', { parent: year.id, title: '年度吃什麼' })
  await fails(a.put(group, 'ranking', 'award', { parent: year.id, title: '最佳動畫' }), 'LINK_ALREADY'); await fails(b.put(group, 'ranking', 'nominee', { parent: year.id, title: '放錯地方' }), 'LINK_BAD')
  const nom = async (p, aw, t) => (await p.put(group, 'ranking', 'nominee', { parent: aw.id, title: t })).id
  const [n1, n2, n3, n4] = [await nom(a, best, '葬送的芙莉蓮'), await nom(b, best, '藥師少女的獨語'), await nom(c, best, '迷宮飯'), await nom(d, best, '怪獸8號')], f1 = await nom(b, food, '巷口的牛肉麵')
  await fails(nom(c, best, '迷宮飯'), 'LINK_ALREADY'); await fails(c.put(group, 'ranking', 'nominee', { title: '改別人的' }, { id: n1, ver: 1 }), 'LINK_FORBIDDEN')
  const vote = (p, aw, top, opt) => p.put(group, 'ranking', 'ballot', { parent: year.id, slot: aw.id, data: { top } }, opt)
  for (const bad of [[], [n1, n1], [n1, n2, n3, n4], [f1], ['x'], [z.id]]) await fails(vote(a, best, bad), 'LINK_BAD'); await fails(a.put(group, 'ranking', 'ballot', { parent: year.id, slot: id(), data: { top: [n1] } }), 'LINK_GONE')
  const va = await vote(a, best, [n1, n2, n3]); assert.ok(!JSON.stringify(va).includes(n1), '選票存好就不再送出來，連自己的裝置都要用問的'); await vote(b, best, [n2, n1]); await vote(c, best, [n1, n3]); await vote(d, best, [n3, n2, n1]); await vote(d, food, [f1])
  await fails(vote(a, best, [n2]), 'LINK_ALREADY'); let v = await b.rpc('ranking', { p_id: year.id }); assert.deepEqual([v.mine, v.done, v.tally, v.ballots], [{ [best.id]: [n2, n1] }, false, null, null])
  for (const p of all) { const dump = await p.sync(group, 'ranking'); assert.ok(!dump.items.some((x) => x.kind === 'ballot' && JSON.stringify(x).includes(n1)), '開票前看不到任何選票的內容'); assert.equal(dump.items.filter((x) => x.kind === 'ballot').length, 5) }
  await vote(a, best, [n1, n3, n2], { id: va.id, ver: 1 }); await vote(a, best, [n1, n2, n3], { id: va.id, ver: 2 })
  await fails(a.put(group, 'ranking', 'year', { data: { open: true } }, { id: year.id, ver: 1 }), 'LINK_FORBIDDEN'); await fails(a.put(group, 'ranking', 'year', { data: { n: 5 } }, { id: year.id, ver: 1 }), 'LINK_TOO_LATE'); await fails(z.rpc('ranking', { p_id: year.id }), 'LINK_NOT_FOUND'); await fails(b.put(group, 'ranking', 'year', { state: 'done' }, { id: year.id, ver: 1 }), 'LINK_FORBIDDEN')
  assert.equal((await a.put(group, 'ranking', 'year', { title: '2026 年度榜單，四個人' }, { id: year.id, ver: 1 })).title, '2026 年度榜單，四個人'); await hush()
  // 芙莉蓮 3+2+3+1=9、藥師 2+3+2=7、迷宮飯 1+2+3=6
  const shut = await a.put(group, 'ranking', 'year', { state: 'done' }, { id: year.id, ver: 2 }), tally = shut.vault.tally[best.id]
  assert.deepEqual(tally.list.map((x) => [x.t, x.p, x.f, x.c, x.r]), [['葬送的芙莉蓮', 9, 2, 4, 1], ['藥師少女的獨語', 7, 1, 3, 2], ['迷宮飯', 6, 1, 3, 3]]); assert.equal(tally.n, 4); assert.equal(shut.vault.tally[food.id].list[0].t, '巷口的牛肉麵')
  assert.match((await c.news())[0].body, /開票/); v = await b.rpc('ranking', { p_id: year.id }); assert.equal(v.done, true); assert.equal(v.ballots, null, '沒說好要公開，就不說誰投了什麼'); assert.ok(!(await b.sync(group, 'ranking')).items.some((x) => x.kind === 'ballot' && JSON.stringify(x).includes(n1)))
  await fails(vote(a, best, [n2], { id: va.id, ver: 3 }), 'LINK_TOO_LATE'); await fails(a.put(group, 'ranking', 'year', { state: '' }, { id: year.id, ver: 3 }), 'LINK_TOO_LATE'); await fails(nom(a, best, '太晚了'), 'LINK_TOO_LATE'); await fails(a.put(group, 'ranking', 'year', { data: { open: true } }, { id: year.id, ver: 3 }), 'LINK_TOO_LATE')
  await a.rpc('mini_drop', { p_id: va.id }); assert.equal((await b.rpc('ranking', { p_id: year.id })).tally[best.id].n, 4, '開票之後，結果不會再變')
  ok('年度榜單：開票前連自己的選票都不隨便送出來；截止後不能再投、不能重開，結果定下來就不變')

  // 平手、公開選票、時間到自己開
  const y2 = await b.put(group, 'ranking', 'year', { title: '2025', due: later(60), data: { n: 5, open: true } }), aw = await b.put(group, 'ranking', 'award', { parent: y2.id, title: '最催淚' }), [o1, o2, o3] = [await nom(a, aw, '甲'), await nom(a, aw, '乙'), await nom(a, aw, '丙')]
  const v2 = (p, top) => p.put(group, 'ranking', 'ballot', { parent: y2.id, slot: aw.id, data: { top } }); await v2(a, [o1, o2]); await v2(b, [o2, o1]); await v2(c, [o3]); await rewind(y2.id, 1); await fails(v2(d, [o1]), 'LINK_TOO_LATE')
  assert.equal((await c.one(group, 'ranking', y2.id)).vault, undefined); v = await c.rpc('ranking', { p_id: y2.id }); assert.equal(v.done, true, '過了截止時間，第一個來看的人就開票'); assert.deepEqual(v.tally[aw.id].list.map((x) => [x.t, x.r, x.p]), [['乙', 1, 9], ['甲', 1, 9], ['丙', 3, 5]], '平手並列，下一個是第三'); assert.deepEqual(v.ballots.map((x) => [x.p, x.top.length]), [[a.id, 2], [b.id, 2], [c.id, 1]])
  const y3 = await b.put(group, 'ranking', 'year', { title: '沒有人投', due: later(60) }); await rewind(y3.id, 1); assert.equal((await b.rpc('ranking', { p_id: y3.id })).done, false); assert.equal((await b.put(group, 'ranking', 'year', { due: later(90) }, { id: y3.id, ver: 1 })).state, undefined, '沒有人投的可以改期限')
  ok('年度榜單：平手並列、說好公開就看得到每張票、時間到自動開票')

  // ---------- 定時：開票、提醒 ----------
  await hush(); const aw3 = await b.put(group, 'ranking', 'award', { parent: y3.id, title: '年度地點' }), o4 = await nom(b, aw3, '河堤'); await b.put(group, 'ranking', 'ballot', { parent: y3.id, slot: aw3.id, data: { top: [o4] } })
  assert.ok((await run('select public.warmth_link__fan_tick() n'))[0].n > 0); assert.equal((await b.news()).filter((x) => /沒投票/.test(x.body)).length, 0, '投過的人不用提醒'); n = await a.news(); assert.ok(n.some((x) => x.title === '沒有人投' && /還沒投票/.test(x.body))); assert.ok(n.some((x) => /清單還沒交/.test(x.body)))
  await run('select public.warmth_link__fan_tick()'); assert.equal((await a.news()).length, 0, '同一件事只提醒一次'); await rewind(y3.id, 1); await run('select public.warmth_link__fan_tick()'); assert.equal((await a.one(group, 'ranking', y3.id)).state, 'done'); assert.match((await a.news()).find((x) => x.title === '沒有人投').body, /開票/)
  assert.ok(!JSON.stringify(await a.sync(group)).includes('told'))
  ok('定時：剩一天提醒一次還沒做的人；截止了自動開票並通知')

  // ---------- 有人離開、註銷 ----------
  const gone = Object.entries(before).find(([x]) => x === c.id), giver = Object.keys(before).find((x) => before[x] === c.id); await c.call('leave', group)
  assert.equal((await all.find((p) => p.id === giver).rpc('swap_to', { p_id: m.id })).to, gone[1], '抽到的人離開了，就送給他原本要送的那一位')
  assert.deepEqual(await c.read(p0.id), [], '離開之後連自己寫的都讀不到'); await fails(c.rpc('ranking', { p_id: year.id }), 'LINK_NOT_FOUND')
  await run('delete from public.warmth_link_profiles where id = $1', d.id); assert.ok((await a.sync(group, 'ranking')).items.length > 0); assert.equal((await a.rpc('ranking', { p_id: year.id })).tally[best.id].list[0].t, '葬送的芙莉蓮')
  ok('有人離開或註銷：圈不會斷，結果不會變')
})

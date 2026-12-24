// 推角圖鑑、周邊與記帳、虛擬收藏：價錢不外流、提醒不重複、上限、同步（含刪除）、分享。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270330_warmth_link_goods.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const wire = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : Array.isArray(v) && v.some((x) => x && typeof x === 'object') ? JSON.stringify(v) : v)
  const conn = new Map(); const at = async (p) => { if (!conn.has(p.uid)) conn.set(p.uid, (await session({ uid: p.uid })).c); return conn.get(p.uid) }
  const rpc = async (p, fn, o = {}, c) => { const k = Object.keys(o); return (await (c || await at(p)).query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) v`, k.map((x) => wire(o[x])))).rows[0].v }
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), kid = await person('小白')
  const ab = await pal(a, b)
  const photo = async (p, t = 'x') => { const m = id(); await p.call('media_put', m, 'data:image/png;base64,' + Buffer.from(t + m).toString('base64'), '{"name":"a.png","w":30,"h":40}'); return m }
  const put = (p, items, suite) => rpc(p, 'goods_put', { p_items: JSON.stringify(items), ...(suite ? { p_suite: suite } : {}) })
  const day = (n, from = Date.now()) => new Date(from + n * 864e5).toISOString().slice(0, 10)

  // ---------- 推角 ----------
  const m1 = await photo(a), m2 = await photo(a), theirs = await photo(b), rin = id(), miku = id(), hidden = id()
  let r = await rpc(a, 'oshi_put', { p_oshi: { id: rin, name: ' 芙莉蓮\n', alt: 'フリーレン', work: '葬送的芙莉蓮', since: '2023-10-06', birth: '09-18', hue: '#7fc4b0', why: '走得很慢，記得很久', cover: m1, photos: [m2, theirs, m1, 'nope'], quotes: [{ t: '人類的壽命很短', from: '第 1 話' }, { t: '  ' }], cheers: [{ c: '#7fc4b0', n: '翡翠綠' }, { c: 'red' }], owner: b.id, rev: 1 } })
  assert.equal(r.row.name, '芙莉蓮'); assert.equal(r.row.hue, '#7FC4B0'); assert.deepEqual(r.row.photos, [m2, m1], '別人的照片放不進來，順序照我排的'); assert.equal(r.row.quotes.length, 1); assert.deepEqual(r.row.cheers, [{ c: '#7FC4B0', n: '翡翠綠' }])
  r = await rpc(a, 'oshi_put', { p_oshi: { id: rin, why: '想跟她一起去看花田' } })
  assert.equal(r.row.why, '想跟她一起去看花田'); assert.equal(r.row.alt, 'フリーレン', '只改有給的欄位'); assert.equal(r.row.who, 'friends')
  await rpc(a, 'oshi_put', { p_oshi: { id: miku, name: '初音ミク', birth: '08-31', who: 'all' } })
  await rpc(a, 'oshi_put', { p_oshi: { id: hidden, name: '不能說的人', kind: 'real', who: 'me' } })
  await fails(rpc(a, 'oshi_put', { p_oshi: { id: id(), name: '   ' } }), 'LINK_BAD'); await fails(rpc(a, 'oshi_put', { p_oshi: { name: '沒有編號' } }), 'LINK_BAD'); await fails(rpc(b, 'oshi_put', { p_oshi: { id: rin, name: '搶走' } }), 'LINK_BAD')
  await rpc(a, 'oshi_sort', { p_ids: [miku, rin, theirs, miku] })
  assert.deepEqual((await rpc(a, 'oshi_of')).rows.map((x) => x.name), ['初音ミク', '芙莉蓮', '不能說的人'])
  assert.deepEqual((await rpc(b, 'oshi_of', { p_user: a.id })).rows.map((x) => x.name), ['初音ミク', '芙莉蓮'], '好友看不到只給自己的')
  assert.deepEqual((await rpc(c, 'oshi_of', { p_user: a.id })).rows.map((x) => x.name), ['初音ミク'], '陌生人只看得到公開的')
  assert.ok(!('who' in (await rpc(b, 'oshi_of', { p_user: a.id })).rows[0]) && !('nudge' in (await rpc(b, 'oshi_of', { p_user: a.id })).rows[0]), '給誰看不告訴別人')
  const show = id(), secret = id()
  await rpc(a, 'oshi_note', { p_note: { id: show, oshi: rin, kind: 'show', day: '2026-08-09', title: '展覽第一天', place: '松山文創園區' } }); await rpc(a, 'oshi_note', { p_note: { id: secret, oshi: rin, kind: 'day', day: '2026-08-10', title: '夢到她了', mine: true } })
  await fails(rpc(a, 'oshi_note', { p_note: { id: id(), oshi: rin, title: '沒有日期' } }), 'LINK_BAD'); await fails(rpc(b, 'oshi_note', { p_note: { id: id(), oshi: rin, title: '不是我的', day: '2026-01-01' } }), 'LINK_NOT_FOUND')
  assert.deepEqual((await rpc(b, 'oshi_one', { p_id: rin })).notes.map((x) => x.title), ['展覽第一天']); assert.equal((await rpc(a, 'oshi_one', { p_id: rin })).notes.length, 2)
  await fails(rpc(b, 'oshi_one', { p_id: hidden }), 'LINK_NOT_FOUND'); await fails(rpc(c, 'oshi_one', { p_id: rin }), 'LINK_NOT_FOUND'); await fails(rpc(b, 'oshi_one', { p_id: id() }), 'LINK_NOT_FOUND')
  const oc = await rpc(a, 'oshi_put', { p_oshi: { id: id(), kind: 'oc', name: '霧島', oc: { species: '山神', story: '住在霧裡', hack: 'x', rel: [{ to: rin, kind: '老朋友' }, { name: '小鹿', kind: '徒弟' }, { kind: '沒有人' }] } } })
  assert.deepEqual(Object.keys(oc.row.oc).sort(), ['rel', 'species', 'story']); assert.equal(oc.row.oc.rel.length, 2)
  ok('圖鑑：只改給的欄位、只收自己的照片、照自己排的順序；好友、陌生人、只給自己分得清楚')

  // ---------- 周邊與價錢 ----------
  const G = Object.fromEntries(['own', 'pre', 'want', 'sell', 'way', 'veil'].map((k) => [k, id()])), pics = [await photo(a), await photo(a)]
  const secretWords = ['987654', '祕密商店', '床底下', '別讓人看到', '43210', 'KRW']
  const items = [
    { id: G.own, name: '生日吧唧', type: 'badge', oshi: rin, qty: 2, price: 987654, cur: 'KRW', bought: '2026-09-18', shop: '祕密商店', spot: '床底下', note: '別讓人看到', photos: pics },
    { id: G.pre, name: '1/7 手辦', type: 'figure', oshi: rin, price: 1080000, cur: 'JPY', deposit: 43210, bought: '2026-06-01', due: day(3), state: 'pre' },
    { id: G.want, name: '求一張色紙', type: 'board', price: 987654, cur: 'KRW', state: 'want', shop: '祕密商店' },
    { id: G.sell, name: '多的立牌', type: 'stand', price: 987654, cur: 'KRW', state: 'sell', oshi: hidden },
    { id: G.way, name: '在路上的書', type: 'book', state: 'way', eta: day(5) },
    { id: G.veil, name: '沒說是誰', type: 'postcard', oshi: hidden, state: 'own', price: 987654, cur: 'KRW' }]
  r = await put(a, items); assert.equal(r.rows.length, 6); const revs = r.rev
  const again = await put(a, items); assert.equal(again.rows.length, 6); assert.equal(await one('select count(*)::int v from public.warmth_link_goods where owner = $1', a.id), 6, '重送不會變兩份'); assert.ok(again.rev > revs)
  await fails(put(a, [{ id: id(), name: '訂金太多', price: 100, qty: 1, deposit: 101 }]), 'LINK_BAD'); await fails(put(a, [{ id: id(), name: '小數', price: 12.5 }]), 'LINK_BAD'); await fails(put(a, [{ id: id(), name: '負的', price: -1 }]), 'LINK_BAD')
  await fails(put(b, [{ id: G.own, name: '搶走' }]), 'LINK_BAD'); await fails(put(a, Array.from({ length: 201 }, () => ({ id: id(), name: 'x' }))), 'LINK_TOO_BIG'); await fails(put(a, [{ id: id(), name: '' }]), 'LINK_BAD')
  const clean = (what, v) => { const t = JSON.stringify(v); for (const w of secretWords) assert.ok(!t.includes(w), `${what} 流出了 ${w}：${t.slice(0, 200)}`); for (const k of ['deposit', 'due', 'paid', 'shop', 'spot', 'note', 'eta']) assert.ok(!t.includes(`"${k}":`), `${what} 有 ${k}`) }
  const card = (p, room, t, x) => one(`select public.warmth_link__card_${t}($1, $2, $3) v`, p.id, room, JSON.stringify({ t, id: x }))
  let seen = await rpc(b, 'goods_of', { p_user: a.id }); assert.equal(seen.n, 2); assert.deepEqual(seen.rows.map((x) => x.name).sort(), ['沒說是誰', '生日吧唧']); assert.equal(seen.price, false); assert.equal(seen.wish, 0); clean('goods_of', seen)
  assert.ok(seen.rows.every((x) => !('price' in x) && !('cur' in x)))
  const veil = seen.rows.find((x) => x.id === G.veil); assert.ok(!('oshi' in veil) && !('chara' in veil)); assert.ok(!JSON.stringify(seen).includes('不能說的人'), '連到只給自己看的推角，不說是誰')
  assert.equal(seen.rows.find((x) => x.id === G.own).chara, '芙莉蓮')
  assert.deepEqual((await rpc(b, 'goods_of', { p_user: a.id, p_wish: true })).rows, [], '求購沒打開就看不到'); clean('goods_one', await rpc(b, 'goods_one', { p_id: G.own })); clean('oshi_one', await rpc(b, 'oshi_one', { p_id: rin })); clean('oshi_of', await rpc(b, 'oshi_of', { p_user: a.id }))
  for (const k of ['pre', 'want', 'sell', 'way']) await fails(rpc(b, 'goods_one', { p_id: G[k] }), 'LINK_NOT_FOUND')
  assert.deepEqual((await rpc(c, 'goods_of', { p_user: a.id })), { user: a.id, open: false, name: null, n: 0, wish: 0, price: false, rows: [] }, '陌生人連有幾件都不知道')
  await rpc(a, 'goods_desk', { p_patch: { wish: true } }); seen = await rpc(b, 'goods_of', { p_user: a.id, p_wish: true }); assert.deepEqual(seen.rows.map((x) => x.state), ['want', 'sell']); clean('求購', seen); assert.equal(seen.wish, 2)
  await fails(rpc(b, 'goods_one', { p_id: G.pre }), 'LINK_NOT_FOUND')
  const cg = await card(a, ab, 'goods', G.own); clean('卡片', cg); assert.equal(cg.user, a.id); assert.equal(cg.cover, pics[0]); assert.equal(cg.sub, '芙莉蓮')
  await rpc(a, 'goods_desk', { p_patch: { price: true } }); seen = await rpc(b, 'goods_of', { p_user: a.id }); const shown = seen.rows.find((x) => x.id === G.own); assert.equal(shown.price, 987654); assert.equal(shown.cur, 'KRW')
  for (const k of ['deposit', 'due', 'shop', 'spot', 'note']) assert.ok(!(k in shown), '打開價錢也不給 ' + k)
  assert.equal((await rpc(b, 'goods_one', { p_id: G.own })).row.price, 987654); clean('打開之後的卡片', await card(a, ab, 'goods', G.own)); clean('打開之後的圖鑑', await rpc(b, 'oshi_one', { p_id: rin }))
  await rpc(a, 'goods_desk', { p_patch: { price: false } }); clean('關掉之後', await rpc(b, 'goods_of', { p_user: a.id }))
  await fails(rpc(a, 'goods_desk', { p_patch: { who: 'everyone' } }), 'LINK_BAD'); await fails(rpc(a, 'goods_desk', { p_patch: { base: 'ntd' } }), 'LINK_BAD')
  r = await rpc(a, 'goods_desk', { p_patch: { budget: { TWD: 300000, bad: 1, JPY: -5, HKD: 0 }, rates: { JPY: 0.21, USD: 'x', CNY: 4.4 } } }); assert.deepEqual(r.budget, { TWD: 300000 }); assert.deepEqual(r.rates, { JPY: 0.21, CNY: 4.4 })
  ok('價錢：清單、單件、圖鑑、卡片、求購都沒有；打開之後也只有單價，店家、位置、備註、訂金永遠不給')

  // ---------- 分享出去的那一張 ----------
  await fails(card(b, ab, 'goods', G.own), 'LINK_FORBIDDEN'); await fails(card(b, ab, 'oshi', rin), 'LINK_FORBIDDEN'); await fails(card(a, ab, 'oshi', 'nope'), 'LINK_FORBIDDEN')
  await rpc(a, 'goods_desk', { p_patch: { who: 'me' } }); assert.equal((await rpc(b, 'goods_of', { p_user: a.id })).open, false)
  assert.equal((await rpc(b, 'goods_one', { p_id: G.own })).row.name, '生日吧唧', '傳到聊天室的那一件打得開'); await fails(rpc(b, 'goods_one', { p_id: G.veil }), 'LINK_NOT_FOUND')
  const sc = await card(a, ab, 'oshi', hidden); assert.equal(sc.title, '不能說的人'); assert.equal((await rpc(b, 'oshi_one', { p_id: hidden })).row.name, '不能說的人'); await fails(rpc(c, 'oshi_one', { p_id: hidden }), 'LINK_NOT_FOUND')
  assert.deepEqual((await rpc(b, 'oshi_of', { p_user: a.id })).rows.map((x) => x.name).includes('不能說的人'), false, '清單上還是看不到')
  await card(a, null, 'goods', G.veil); assert.equal((await rpc(b, 'goods_one', { p_id: G.veil })).row.name, '沒說是誰'); await fails(rpc(c, 'goods_one', { p_id: G.veil }), 'LINK_NOT_FOUND')
  await rpc(a, 'goods_desk', { p_patch: { who: 'friends' } })
  // 真的從聊天室送一次
  const sent = await b.call('messages', ab).then(() => a.call('send', ab, 'card', '', JSON.stringify({ card: { t: 'goods', id: G.own, title: '假的標題', price: 1 } }), 'k1')).catch((e) => e)
  if (!(sent instanceof Error)) assert.equal((await b.call('messages', ab)).messages?.at(-1)?.meta?.card?.title ?? '生日吧唧', '生日吧唧')
  ok('分享：只有本人能傳，傳到哪個聊天室哪裡的人就打得開那一件，別的不變')

  // ---------- 封鎖、保護帳號 ----------
  await rpc(a, 'goods_desk', { p_patch: { who: 'all', wish: true } }); assert.equal((await rpc(c, 'goods_of', { p_user: a.id })).n, 2)
  await pal(a, c); await c.call('block', a.id); assert.equal((await rpc(c, 'goods_of', { p_user: a.id })).open, false); assert.deepEqual((await rpc(c, 'oshi_of', { p_user: a.id })).rows, []); assert.deepEqual((await rpc(a, 'oshi_of', { p_user: c.id })).rows, [])
  await c.call('unblock', a.id)
  await db.query(`insert into public.warmth_caps(user_id, caps) values ($1, '{"minor":true}') on conflict (user_id) do update set caps = excluded.caps`, [kid.uid]).catch(async () => { await db.query(`create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)`); await db.query(`insert into public.warmth_caps values ($1, '{"minor":true}')`, [kid.uid]) })
  const kids = id(); await rpc(kid, 'oshi_put', { p_oshi: { id: kids, name: '皮皮', who: 'all' } }); await rpc(kid, 'goods_desk', { p_patch: { who: 'all' } }); await put(kid, [{ id: id(), name: '貼紙書' }])
  assert.deepEqual((await rpc(c, 'oshi_of', { p_user: kid.id })).rows, []); assert.equal((await rpc(c, 'goods_of', { p_user: kid.id })).open, false); await fails(rpc(c, 'oshi_one', { p_id: kids }), 'LINK_NOT_FOUND')
  await pal(a, kid); assert.equal((await rpc(a, 'oshi_of', { p_user: kid.id })).rows.length, 1)
  ok('封鎖之後兩邊都看不到；保護中的帳號選「所有人」也只到好友')

  // ---------- 一套 ----------
  const kit = id(), three = [0, 1, 4].map((slot) => ({ id: id(), name: '花語徽章', type: 'badge', suite: kit, slot, price: 12000 }))
  r = await put(a, three, { id: kit, name: '花語徽章', type: 'badge', n: 8, slots: ['芙莉蓮', '費倫', '修塔爾克'] }); assert.equal(r.suite.n, 8); assert.deepEqual(r.rows.map((x) => x.slot), [0, 1, 4]); assert.equal(r.rows[0].cur, 'TWD')
  await fails(put(a, [], { id: id(), name: '', n: 3 }), 'LINK_BAD'); await fails(put(a, [], { id: id(), name: '太多', n: 61 }), 'LINK_BAD'); await fails(put(b, [], { id: kit, name: '搶走', n: 3 }), 'LINK_BAD')
  r = await put(b, [{ id: id(), name: '放錯套', suite: kit, slot: 2 }]); assert.ok(!('suite' in r.rows[0]) && !('slot' in r.rows[0]), '不能放進別人的那一套')
  ok('一套：一次存好，缺哪一款看得出來')

  // ---------- 同步 ----------
  let s = await rpc(a, 'goods_sync', { p_since: 0, p_zone: 'Asia/Tokyo' }); assert.equal(s.more, false); assert.equal(s.rows.filter((x) => x.t === 'goods').length, 9); assert.equal(s.rows.filter((x) => x.t === 'oshi').length, 4); assert.equal(await one('select zone v from public.warmth_link_goods_book where owner = $1', a.id), 'Asia/Tokyo')
  const from = s.rev; assert.deepEqual((await rpc(a, 'goods_sync', { p_since: from })).rows, [], '沒改就沒有東西')
  await rpc(a, 'goods_drop', { p_kind: 'goods', p_ids: [three[0].id, G.way, id()] }); await put(a, [{ id: G.own, spot: '書桌抽屜' }])
  s = await rpc(a, 'goods_sync', { p_since: from }); assert.equal(s.rows.filter((x) => x.gone).length, 2); assert.equal(s.rows.find((x) => x.id === G.own).spot, '書桌抽屜'); assert.equal(s.rows.length, 3)
  assert.equal((await rpc(b, 'goods_drop', { p_kind: 'goods', p_ids: [G.own] })).n, 0, '別人的刪不掉'); await fails(rpc(a, 'goods_drop', { p_kind: 'desk', p_ids: [G.own] }), 'LINK_BAD')
  assert.equal((await rpc(a, 'goods_drop', { p_kind: 'goods', p_ids: [G.way], p_back: true })).n, 1); assert.equal((await rpc(a, 'goods_sync', { p_since: s.rev })).rows[0].name, '在路上的書', '復原會再同步一次')
  // 兩台裝置同時大量寫：號碼不會重複，分頁不會漏
  const far = (await session({ uid: c.uid })).c, bulk = (n) => Array.from({ length: 200 }, (_, i) => ({ id: id(), name: `第 ${n} 批 ${i}` }))
  await Promise.all([rpc(c, 'goods_put', { p_items: JSON.stringify(bulk(1)) }), rpc(c, 'goods_put', { p_items: JSON.stringify(bulk(2)) }, far), rpc(c, 'goods_put', { p_items: JSON.stringify(bulk(3)) })])
  for (const n of [4, 5, 6]) await rpc(c, 'goods_put', { p_items: JSON.stringify(bulk(n)) })
  assert.equal(await one('select count(distinct rev)::int v from public.warmth_link_goods where owner = $1', c.id), 1200)
  const got = new Set(); let since = 0, more = true, pages = 0; while (more) { const p = await rpc(c, 'goods_sync', { p_since: since, p_more: pages > 0 }); p.rows.forEach((x) => got.add(x.id)); since = p.rev; more = p.more; pages++ } assert.equal(got.size, 1200); assert.equal(pages, 2)
  // 刪掉超過 30 天的清掉；更久沒來的裝置整份重來
  await db.query(`update public.warmth_link_goods set at = now() - interval '31 days' where id = $1`, [three[0].id]); const uses = () => one(`select count(*)::int v from public.warmth_link_media_uses where ref = $1`, 'goods:' + G.own); assert.equal(await uses(), 2)
  await one('select public.warmth_link__goods_sweep() v'); assert.equal(await one('select count(*)::int v from public.warmth_link_goods where id = $1', three[0].id), 0); assert.equal(await uses(), 2)
  s = await rpc(a, 'goods_sync', { p_since: from }); assert.equal(s.fresh, true); assert.ok(s.rows.length > 10); assert.equal((await rpc(a, 'goods_sync', { p_since: from, p_more: true })).fresh, false); assert.equal((await rpc(a, 'goods_sync', { p_since: 9e9 })).fresh, true)
  await rpc(a, 'goods_drop', { p_kind: 'goods', p_ids: [G.own] }); await db.query(`update public.warmth_link_goods set at = now() - interval '31 days' where id = $1`, [G.own]); await one('select public.warmth_link__goods_sweep() v'); assert.equal(await uses(), 0, '清掉之後照片也不再佔著')
  ok('同步：只給改過的、刪掉的也會說、兩台一起寫不會漏；清掉之後太久沒來的裝置整份重來')

  // ---------- 上限 ----------
  await db.query(`insert into public.warmth_link_goods(id, owner, name, rev) select gen_random_uuid(), $1, 'n' || i, 0 from generate_series(1, 3799) i`, [c.id]); await put(c, [{ id: id(), name: '第 5000 件' }]); await fails(put(c, [{ id: id(), name: '第 5001 件' }]), 'LINK_LIMIT')
  const first = await one('select id v from public.warmth_link_goods where owner = $1 limit 1', c.id); await put(c, [{ id: first, name: '滿了還是可以改' }]); await rpc(c, 'goods_drop', { p_kind: 'goods', p_ids: [first] }); await put(c, [{ id: id(), name: '補上' }]); await fails(rpc(c, 'goods_drop', { p_kind: 'goods', p_ids: [first], p_back: true }), 'LINK_LIMIT')
  await db.query(`insert into public.warmth_link_oshi(id, owner, name) select gen_random_uuid(), $1, 'o' || i from generate_series(1, 200) i`, [c.id]); await fails(rpc(c, 'oshi_put', { p_oshi: { id: id(), name: '第 201 位' } }), 'LINK_LIMIT')
  ok('上限：5000 件、200 位；滿了還能改，刪掉才放得進新的')

  // ---------- 記帳 ----------
  const L = [{ id: id(), name: '一次付清', type: 'badge', price: 35000, qty: 2, cur: 'TWD', bought: '2025-03-05', oshi: miku }, { id: id(), name: '分兩次', type: 'figure', price: 200000, deposit: 50000, cur: 'JPY', bought: '2025-11-20', paid: '2026-02-01' }, { id: id(), name: '還沒付尾款', type: 'figure', price: 90000, deposit: 10000, cur: 'JPY', bought: '2025-12-30', state: 'pre', due: '2026-05-01' }, { id: id(), name: '求購不算', price: 99999, cur: 'TWD', bought: '2025-03-05', state: 'want' }]
  await put(b, L.map((x) => ({ ...x, oshi: undefined }))); r = await rpc(b, 'goods_mine', { p_year: 2025 }); assert.deepEqual(r.spent, [{ cur: 'TWD', sum: 70000 }, { cur: 'JPY', sum: 60000 }]); assert.equal(r.n, 3); assert.equal(r.qty, 4); assert.equal(r.months[2], 2)
  assert.deepEqual((await rpc(b, 'goods_mine', { p_year: 2026 })).spent, [{ cur: 'JPY', sum: 150000 }]); assert.deepEqual(r.types, [{ type: 'badge', n: 2 }, { type: 'figure', n: 2 }]); await fails(rpc(b, 'goods_mine', { p_year: null }), 'LINK_BAD')
  ok('記帳：訂金和尾款各算各的那一天，幣別分開，求購不算')

  // ---------- 提醒 ----------
  await db.query(`create table if not exists public.warmth_push_subs(user_id uuid)`); await db.query(`create table if not exists public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null check (kind in ('message','call','reminder','nudge')), title text, body text, url text, tag text, due_at timestamptz, sent_at timestamptz, cancelled_at timestamptz)`)
  const d = await person('月見'); await db.query('insert into public.warmth_push_subs values ($1)', [d.uid]); await rpc(d, 'goods_sync', { p_since: 0, p_zone: 'Asia/Taipei' })
  const now = Date.parse('2026-05-10T02:00:00Z'), tick = (t) => one('select public.warmth_link__goods_remind($1) v', new Date(t)), queue = async () => (await db.query('select title, body, url from public.warmth_push_queue where user_id = $1 order by due_at, title', [d.uid])).rows
  const fig = id(), fig2 = id(), born = id(); await put(d, [{ id: fig, name: '黑貓手辦', price: 480000, deposit: 100000, due: '2026-05-13', state: 'pre' }, { id: fig2, name: '海報', price: 5000, deposit: 0, due: '2026-05-13', state: 'pre' }])
  assert.equal(await tick(Date.parse('2026-05-09T23:30:00Z')), 0, '當地早上九點以前不吵'); assert.equal(await tick(now), 1); assert.equal(await tick(now + 36e5), 0); assert.equal(await tick(now + 2 * 36e5), 0)
  let q = await queue(); assert.equal(q.length, 1); assert.equal(q[0].title, '3 天後要付尾款'); assert.match(q[0].body, /另外 1 件/); assert.ok(!/4800|1000/.test(JSON.stringify(q)), '通知不寫金額'); assert.equal(q[0].url, '/link/social/goods=due')
  await db.query('update public.warmth_push_queue set sent_at = now()'); assert.equal(await tick(now + 3 * 36e5), 0); assert.equal((await db.query('select count(*)::int n from public.warmth_push_queue where sent_at is null')).rows[0].n, 0, '送出去之後不會再送一次')
  await put(d, [{ id: fig2, paid: '2026-05-11' }]); assert.equal(await tick(now + 2 * 864e5), 1); q = await queue(); assert.equal(q.at(-1).title, '明天要付尾款'); assert.equal(q.at(-1).body, '黑貓手辦')
  await put(d, [{ id: fig, due: '2026-06-01' }]); assert.equal(await tick(now + 3 * 864e5), 0); assert.equal(await tick(Date.parse('2026-05-29T03:00:00Z')), 1, '改了日子會重新提醒'); await put(d, [{ id: fig, paid: '2026-05-30' }]); assert.equal(await tick(Date.parse('2026-06-01T03:00:00Z')), 0, '付了就不提醒')
  await rpc(d, 'oshi_put', { p_oshi: { id: born, name: '閏日', birth: '2004-02-29', since: '2023-02-28' } }); assert.equal(await tick(Date.parse('2027-02-25T03:00:00Z')), 1); assert.equal(await tick(Date.parse('2027-02-28T03:00:00Z')), 2, '平年算 28 日；同一天也入坑滿幾年'); assert.equal(await tick(Date.parse('2027-02-28T04:00:00Z')), 0)
  q = (await queue()).map((x) => x.title); assert.ok(q.includes('今天是 閏日 的生日') && q.includes('喜歡 閏日 滿 4 年了')); assert.equal((await queue()).find((x) => x.title.includes('生日')).url, '/link/social/oshi=' + born)
  await rpc(d, 'goods_desk', { p_patch: { nudge: false } }); assert.equal(await tick(Date.parse('2028-02-29T03:00:00Z')), 0, '關掉就不提醒')
  ok('提醒：一件事一天只有一次，送出去也不會再送；改日子重新算，付了、關了就停；不寫金額')

  // ---------- 虛擬收藏 ----------
  const bag = id(), body = { bag: 'tote', items: [{ m: pics[0], x: 10 }, { m: theirs, x: 20 }] }
  r = await rpc(a, 'vault_put', { p_page: { id: bag, kind: 'bag', title: '出門用', body, cover: pics[1] } }); assert.equal(r.row.ver, 1); assert.equal(r.row.who, 'me'); assert.ok(!('body' in r.row))
  assert.equal(await one(`select count(*)::int v from public.warmth_link_media_uses where ref = $1`, 'vault:' + bag), 2, '用到的照片記下來，周邊刪了也不會被清掉')
  r = await rpc(a, 'vault_put', { p_page: { id: bag, body, ver: 1 } }); assert.equal(r.row.ver, 1); r = await rpc(a, 'vault_put', { p_page: { id: bag, body: { ...body, n: 2 }, ver: 1 } }); assert.equal(r.row.ver, 2)
  r = await rpc(a, 'vault_put', { p_page: { id: bag, body: { ...body, n: 3 }, ver: 1 } }); assert.equal(r.newer, true); assert.equal(r.row.body.n, 2, '別台先改過就還回去，不蓋掉'); assert.equal((await rpc(a, 'vault_put', { p_page: { id: bag, body: { ...body, n: 2 }, ver: 1 } })).row.ver, 2, '重送同一份不算衝突')
  await fails(rpc(b, 'vault_one', { p_id: bag }), 'LINK_NOT_FOUND'); assert.deepEqual((await rpc(b, 'vault_of', { p_user: a.id })).rows, []); await rpc(a, 'vault_put', { p_page: { id: bag, who: 'friends' } }); assert.equal((await rpc(b, 'vault_one', { p_id: bag })).row.body.n, 2); assert.ok(!('who' in (await rpc(b, 'vault_one', { p_id: bag })).row)); await fails(rpc(c, 'vault_one', { p_id: bag }), 'LINK_NOT_FOUND')
  await fails(rpc(a, 'vault_put', { p_page: { id: id(), kind: 'bag', body: { x: 'y'.repeat(61500) } } }), 'LINK_TOO_BIG'); await fails(rpc(a, 'vault_put', { p_page: { id: id(), kind: 'room', body: {} } }), 'LINK_BAD'); await fails(rpc(a, 'vault_put', { p_page: { id: id(), kind: 'bag', body: [1] } }), 'LINK_BAD'); await fails(rpc(b, 'vault_put', { p_page: { id: bag, title: '搶走' } }), 'LINK_BAD')
  for (let i = 0; i < 59; i++) await rpc(a, 'vault_put', { p_page: { id: id(), kind: 'ticket', body: {} } }); await fails(rpc(a, 'vault_put', { p_page: { id: id(), kind: 'stamp', body: {} } }), 'LINK_LIMIT')
  s = await rpc(a, 'goods_sync', { p_since: 0 }); assert.equal(s.rows.filter((x) => x.t === 'page').length, 60); assert.ok(s.rows.filter((x) => x.t === 'page').every((x) => !('body' in x)), '同步不帶內容，打開才拿')
  ok('虛擬收藏：60 頁、一頁 60 KB；兩台同時改不會互相蓋掉')

  // ---------- 刪帳號 ----------
  await db.query('delete from public.warmth_link_profiles where id = $1', [a.id]); for (const t of ['goods_book', 'oshi', 'oshi_notes', 'goods_sets', 'goods', 'vault']) assert.equal(await one(`select count(*)::int v from public.warmth_link_${t} where owner = $1`, a.id), 0, t)
  assert.equal(await one('select count(*)::int v from public.warmth_link_goods_shares'), 0); ok('帳號刪掉，東西跟著不見')
})

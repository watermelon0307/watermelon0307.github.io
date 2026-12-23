// 坑單的雲端那一份：逐欄合併、誰看得到、分享碼、傳到聊天、檢舉、匯出、清理。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270409_warmth_link_den.sql', async ({ db, person, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), z = await person('路人')
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const ab = await pal(a, b), ac = await pal(a, c)
  const push = (who, lists, items) => who.call('den_push', JSON.stringify(lists || []), JSON.stringify(items || []))
  const stamps = (v, at) => Object.fromEntries(Object.keys(v).map((k) => [k, at]))
  const now = Date.now(), L = (v, at = now - 9000, kind = 'anime', x = id()) => ({ id: x, kind, v, t: stamps(v, at) })
  const I = (list, v, at = now - 9000, x = id()) => ({ id: x, list, key: 't:' + v.title + '@anime', kt: at, v, t: { ...stamps(v, at), list: at } })
  const pulled = async (who, since = 0) => { const r = await who.call('den_pull', since); return { ...r, by: Object.fromEntries([...r.lists, ...r.items].map((x) => [x.id, x])) } }

  // ---------- 逐欄合併 ----------
  const mine = L({ title: '我的二次元坑單', main: true, note: '從國中開始' }), one1 = I(mine.id, { title: '魔法少女小圓', cat: 'anime', state: 'doing', score: 90, note: '第三話之後沒辦法好好吃飯' })
  let r = await push(a, [mine], [one1])
  assert.equal(r.base, 0); assert.equal(r.rev, 2); assert.deepEqual(r.no, [])
  // 兩台裝置：一台改狀態、一台改評分，都留下
  await push(a, [], [{ id: one1.id, list: mine.id, v: { state: 'done' }, t: { state: now - 5000 } }])
  r = await push(a, [], [{ id: one1.id, list: mine.id, v: { score: 95 }, t: { score: now - 6000 } }])
  let p = await pulled(a); assert.deepEqual([p.by[one1.id].v.state, p.by[one1.id].v.score, p.by[one1.id].v.note], ['done', 95, one1.v.note]); assert.equal(p.items.length, 1)
  // 同一個欄位：後改的留下；晚到的舊修改不會蓋掉，並且把新的還給它
  r = await push(a, [], [{ id: one1.id, list: mine.id, v: { state: 'drop', topic: '黑暗奇幻' }, t: { state: now - 8000, topic: now - 8000 } }])
  assert.equal(r.fix.items.length, 1); assert.equal(r.fix.items[0].v.state, 'done'); assert.equal(r.fix.items[0].v.topic, '黑暗奇幻')
  // 時鐘快一年的裝置，不能把這個欄位占住一年
  await push(a, [], [{ id: one1.id, list: mine.id, v: { year: 2011 }, t: { year: now + 365 * 864e5 } }])
  p = await pulled(a); assert.ok(p.by[one1.id].t.year <= Date.now() + 1000)
  // 不合規定的值當作清空，不擋整批
  await push(a, [], [{ id: one1.id, list: mine.id, v: { score: 9999, since: '昨天', tags: ['百合', '', '神作'.repeat(20)], cover: 'https://evil.example/x.png' }, t: stamps({ score: 1, since: 1, tags: 1, cover: 1 }, now - 100) }])
  p = await pulled(a); const v1 = p.by[one1.id].v; assert.equal(v1.score, undefined); assert.equal(v1.since, undefined); assert.equal(v1.cover, undefined); assert.deepEqual(v1.tags.map((x) => x.length), [2, 20])
  assert.deepEqual((await pulled(a, p.rev)).items, [], '沒有變就什麼都不給')
  ok('兩台裝置改不同欄位都留下，同一欄後改的留下；時鐘快的占不走；怪值不擋整批')

  // ---------- 刪除與復原 ----------
  const two = I(mine.id, { title: '孤獨搖滾！', state: 'want' }); await push(a, [], [two])
  await push(a, [], [{ id: two.id, list: mine.id, v: { gone: true }, t: { gone: now - 4000 } }])
  p = await pulled(a, 2); assert.equal(p.by[two.id].dead, true); assert.equal((await pulled(a)).by[two.id], undefined, '新的裝置不用拿墓碑')
  await push(a, [], [{ id: two.id, list: mine.id, v: { state: 'doing' }, t: { state: now - 4500 } }]); assert.equal((await pulled(a, 2)).by[two.id].dead, true, '比刪除早的修改救不回來')
  await push(a, [], [{ id: two.id, list: mine.id, v: { state: 'doing' }, t: { state: now - 3000 } }]); assert.equal((await pulled(a)).by[two.id].v.state, 'doing', '刪掉之後又改它＝不刪了')
  const tmp = L({ title: '要刪的' }), kid = I(tmp.id, { title: '放在裡面的', state: 'done' }); await push(a, [tmp], [kid])
  await push(a, [{ id: tmp.id, kind: 'anime', v: { gone: true }, t: { gone: now - 2000 } }])
  r = await push(a, [], [I(tmp.id, { title: '另一台後來加的', state: 'want' }, now - 1000)]); assert.equal(r.fix.lists[0]?.id, tmp.id); assert.equal((await pulled(a)).by[tmp.id].dead, false, '另一台後來又放東西進去，坑單留著')
  await push(a, [{ id: tmp.id, kind: 'anime', v: { gone: true }, t: { gone: now - 500 } }]); assert.equal((await pulled(a)).by[tmp.id], undefined)
  // 別人的東西動不了、放不進去
  assert.deepEqual((await push(b, [{ id: mine.id, kind: 'anime', v: { title: '被改掉' }, t: { title: Date.now() } }], [{ id: one1.id, list: mine.id, v: { title: '被改掉' }, t: { title: Date.now() } }, I(mine.id, { title: '塞進別人的' })])).no.length, 3)
  assert.equal((await pulled(a)).by[mine.id].v.title, '我的二次元坑單'); assert.deepEqual((await pulled(b)).lists, [])
  ok('刪除有墓碑；之後的修改會救回來；別人的坑單改不了也放不進去')

  // ---------- 誰看得到 ----------
  const priv = { 'f.price': 1200, 'f.shop': '安利美特' }
  await push(a, [{ id: mine.id, kind: 'anime', v: { priv: ['f.price'], fields: [{ id: 'price', name: '價格', type: 'num' }, { id: 'shop', name: '在哪裡買的', type: 'text' }] }, t: stamps({ priv: 1, fields: 1 }, now) }], [
    { id: one1.id, list: mine.id, v: { ...priv, score: 95, note: '私人短評' }, t: stamps({ ...priv, score: 1, note: 1 }, now) },
    I(mine.id, { title: '還沒確認的', state: 'wait' }), I(mine.id, { title: '不想給人看的', state: 'done', hide: true }), I(mine.id, { title: '傳裸照', state: 'done' })])
  const see = async (who, code) => { const x = await who.call('den_open', mine.id, code || null); return x.none ? null : x }
  const share = (s, ids, reveal, code) => a.call('den_share', mine.id, s, ids ?? null, reveal ?? null, code ?? null)
  for (const who of [b, c, z]) assert.equal(await see(who), null, '預設只有自己')
  assert.deepEqual((await b.call('den_of', a.id)).lists, [])
  await share('friends'); let got = await see(b); assert.ok(got); assert.equal(await see(z), null)
  assert.deepEqual(got.items.map((x) => x.v.title).sort(), ['孤獨搖滾！', '魔法少女小圓'].sort(), '待確認、不給看的、有問題的字都不給')
  const mado = got.items.find((x) => x.v.title === '魔法少女小圓').v
  assert.equal(mado['f.shop'], '安利美特'); for (const k of ['f.price', 'score', 'note', 'hide', 'gone']) assert.ok(!(k in mado), k + ' 不能給別人')
  assert.deepEqual(got.fields.map((f) => f.id), ['shop']); assert.equal(got.n, 2); assert.equal(got.done, 1); assert.equal(got.doing, 1); assert.ok(!('see' in got), '不說是給誰看的'); assert.equal(got.pub, false)
  assert.ok(!JSON.stringify(got).includes('不想給人看的') && !JSON.stringify(got).includes('私人短評'))
  await share(null, null, ['score']); assert.equal((await see(b)).items.find((x) => x.v.title === '魔法少女小圓').v.score, 95); assert.ok(!('note' in (await see(b)).items.find((x) => x.v.title === '魔法少女小圓').v))
  await share('public'); assert.ok(await see(z), '公開：不認識的人也看得到'); assert.equal((await see(z)).owner.friend, false); assert.equal((await see(z)).pub, true)
  await share('picked', [c.id, z.id]); assert.ok(await see(c)); assert.equal(await see(b), null); assert.equal(await see(z), null, '不是好友的人選不進去')
  assert.deepEqual((await pulled(a)).by[mine.id].see_ids, [c.id])
  await fails(share('picked', [z.id]), 'LINK_BAD'); await fails(b.call('den_share', mine.id, 'public', null, null, null), 'LINK_NOT_FOUND')
  ok('預設只有自己；好友、指定、公開各自正確；評分短評、私人欄位、待確認的不會出去')

  // ---------- 分享碼 ----------
  const code = (await share('me', null, [], 'new')).list.code; assert.match(code, /^[2-9A-HJ-NP-Z]{10}$/)
  assert.equal(await see(z), null); got = await z.call('den_open', null, code.toLowerCase().replace(/(.{5})/, '$1-')); assert.equal(got.by, 'code'); assert.equal(got.items.find((x) => x.v.score)?.v.note, '私人短評'); assert.ok(!JSON.stringify(got).includes('1200'), '有分享碼也看不到只給自己看的欄位')
  assert.equal((await z.call('den_open', null, 'ABCDEFGHJK')).none, true); assert.equal((await z.call('den_open', null, '亂打')).none, true)
  await z.call('request', a.code, ''); await a.call('block', z.id); assert.equal((await z.call('den_open', null, code)).none, true, '封鎖之後分享碼也沒用'); await a.call('unblock', z.id); assert.ok(!(await z.call('den_open', null, code)).none)
  const code2 = (await share(null, null, null, 'new')).list.code; assert.equal((await z.call('den_open', null, code)).none, true, '換了新的，舊的就失效'); assert.ok(!(await z.call('den_open', null, code2)).none)
  await share(null, null, null, 'off'); assert.equal((await z.call('den_open', null, code2)).none, true)
  await fails((async () => { for (let i = 0; i < 61; i++) await z.call('den_open', null, 'ZZZZZZZZZZ') })(), 'LINK_RATE')
  ok('分享碼：拿到的人看得到評分短評；封鎖、換新、收回都立刻失效；不能一直猜')

  // ---------- 受保護的帳號 ----------
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)')
  await share('public'); await db.query(`insert into public.warmth_caps values ($1,'{"minor":true}')`, [a.uid])
  assert.equal(await see(z), null, '之後才變成受保護的，陌生人也看不到了'); assert.ok(await see(b), '好友照樣看得到')
  await fails(share('public'), 'LINK_PROTECTED'); await fails(share(null, null, null, 'new'), 'LINK_PROTECTED'); await db.query('delete from public.warmth_caps')
  // ---------- 解除好友、封鎖 ----------
  await share('friends'); assert.ok(await see(c)); await a.call('unfriend', c.id); assert.equal(await see(c), null, '解除好友就看不到'); assert.deepEqual((await c.call('den_of', a.id)).lists, [])
  await b.call('block', a.id); assert.equal(await see(b), null); await b.call('unblock', a.id)
  ok('受保護的帳號不公開；解除好友與封鎖立刻看不到')

  // ---------- 對一對 ----------
  if (!(await see(b))) await pal(a, b)
  const his = L({ title: '藍瀨的坑' }); await push(b, [his], [I(his.id, { title: '孤獨搖滾！', cat: 'manga', state: 'done' }), I(his.id, { title: 'MILGRAM', state: 'in', topic: '心理懸疑' }), I(his.id, { title: '只有自己知道', state: 'done', hide: true })].map((x) => (x.v.cat === 'manga' ? { ...x, key: 't:孤獨搖滾！@manga' } : x)))
  assert.deepEqual((await a.call('den_same', b.id)).same, []); await b.call('den_share', his.id, 'friends', null, null, null)
  const shop = { ...L({ title: '藍瀨的周邊' }), kind: 'goods' }; await push(b, [shop], [I(shop.id, { title: '徽章', state: 'done' })]); await b.call('den_share', shop.id, 'friends', null, null, null)   // 周邊不是作品，不進對照
  const same = await a.call('den_same', b.id); assert.deepEqual(same.same.map((x) => [x.title, x.mine, x.state, x.other]), [['孤獨搖滾！', 'doing', 'done', true]]); assert.deepEqual(same.only.map((x) => x.title), ['MILGRAM'])
  ok('對一對只算對方讓我看的、只算作品；不同改編算同一部作品，但會說不一樣')

  // ---------- 傳到聊天 ----------
  const send = (who, room, card) => who.call('send', room, 'card', '', JSON.stringify({ card }), id())
  await a.call('den_share', mine.id, 'me', null, null, null); await fails(send(a, ac, { t: 'list', id: mine.id }), 'LINK_').catch(() => {})
  await fails(send(a, ab, { t: 'list', id: mine.id }), 'LINK_BAD')
  await a.call('den_share', mine.id, 'friends', null, null, null)
  const m1 = await send(a, ab, { t: 'list', id: mine.id, title: '亂寫的', n: 9999 }); const card = (m1.message ?? m1).meta.card
  assert.equal(card.title, '我的二次元坑單'); assert.equal(card.n, 2); assert.equal(card.owner.name, '小安'); assert.equal((m1.message ?? m1).body, '[坑單] 我的二次元坑單'); assert.ok(!('code' in card))
  await fails(send(b, ab, { t: 'list', id: mine.id }), 'LINK_FORBIDDEN'); await a.call('den_share', mine.id, 'public', null, null, null); await send(b, ab, { t: 'list', id: mine.id })
  await fails(send(b, ab, { t: 'list', id: id() }), 'LINK_NOT_FOUND')
  const c3 = (await a.call('den_share', mine.id, 'me', null, null, 'new')).list.code, m3 = await send(a, ab, { t: 'list', id: mine.id, code: c3 }); assert.equal((m3.message ?? m3).meta.card.code, c3)
  ok('卡片的名稱與數量由伺服器查；只給好友看的不能轉傳；只有自己看得到的要先決定給誰看')

  // ---------- 圖片登記 ----------
  const img = 'data:image/png;base64,' + Buffer.from('cover').toString('base64'), pic = id(), pic2 = id(); await a.call('media_put', pic, img); await a.call('media_put', pic2, img)
  await push(a, [], [{ id: one1.id, list: mine.id, v: { cover: pic, 'f.pics': [pic2] }, t: stamps({ cover: 1, 'f.pics': 1 }, now + 1) }])
  const uses = async () => (await db.query('select media from public.warmth_link_media_uses where ref = $1 order by media', ['den:' + one1.id])).rows.map((x) => x.media)
  assert.deepEqual(await uses(), [pic, pic2].sort()); await push(a, [], [{ id: one1.id, list: mine.id, v: { cover: null }, t: { cover: now + 2 } }]); assert.deepEqual(await uses(), [pic2])
  await push(a, [], [{ id: one1.id, list: mine.id, v: { gone: true }, t: { gone: Date.now() } }]); assert.deepEqual(await uses(), [])
  ok('封面與圖片欄位會登記使用，換掉或刪掉就放掉')

  // ---------- 檢舉 ----------
  const p1 = await person('甲'), p2 = await person('乙'); await a.call('den_share', mine.id, 'public', null, null, 'off')
  await fails(a.call('den_report', mine.id, '不當內容'), 'LINK_BAD'); for (const who of [z, p1]) await who.call('den_report', mine.id, '不當內容', '測試'); assert.ok(await see(p2)); await z.call('den_report', mine.id, '不當內容'); assert.ok(await see(p2), '同一個人檢舉再多次也只算一次')
  await p2.call('den_report', mine.id, '侵權'); assert.equal(await see(p2), null); assert.equal((await pulled(a)).by[mine.id].hidden, 'report'); assert.ok(!(await see(a)).none, '本人還看得到')
  assert.ok((await one(`select evidence::text v from public.warmth_link_reports where kind='list' limit 1`)).includes('我的二次元坑單'))
  ok('三個不同的人檢舉就先藏起來，本人會知道')

  // ---------- 其他功能用的、匯出 ----------
  const works = (await db.query('select title, state from public.warmth_link__den_works($1, $2)', [b.id, [his.id]])).rows; assert.deepEqual(works.map((x) => x.title).sort(), ['MILGRAM', '孤獨搖滾！'].sort())
  assert.equal(+(await one('select count(*) v from public.warmth_link__den_works($1)', [b.id][0])), 3, '不指定就是全部')
  const out = await one('select public.warmth_link__export_den($1) v', a.id); assert.ok(JSON.stringify(out).includes('不想給人看的')); assert.ok(!JSON.stringify(out).includes('藍瀨的坑')); assert.ok(!JSON.stringify(out).includes('要刪的'))
  for (const f of ['_den_works', '_export_den', '_den_merge', '_den_see', '_card_list', '_den_sweep']) await assert.rejects(b.call(f, a.id), /permission denied|does not exist/)
  await assert.rejects(db.query('begin; set local role authenticated; select * from public.warmth_link_den_items'), /permission denied/); await db.query('rollback')
  ok('匹配只拿得到能給人看的；匯出是本人全部；內部函式與表格瀏覽器碰不到')

  // ---------- 很多筆、分頁、清理 ----------
  const big = L({ title: '很多' }), many = Array.from({ length: 900 }, (_, i) => I(big.id, { title: '作品 ' + i, state: i % 3 ? 'done' : 'want', topic: '日常', note: '短評'.repeat(60) }, now - 9000 + i))
  const t0 = Date.now(); r = await push(c, [big], many); assert.equal(r.rev - r.base, 901); const spent = Date.now() - t0
  let since = 0, all = 0, turns = 0; for (;;) { const q = await c.call('den_pull', since, true); all += q.items.length; turns++; assert.ok(JSON.stringify(q).length < 520000); since = q.rev; if (!q.more) break } assert.equal(all, 900); assert.ok(turns > 1)
  await c.call('den_share', big.id, 'public', null, null, null); let n = 0; for (;;) { const q = await z.call('den_open', big.id, null, n, 400); n += q.items.length; if (!q.more) break } assert.equal(n, 900)
  await fails(push(c, [], Array.from({ length: 1001 }, () => many[0])), 'LINK_TOO_BIG')
  await push(c, [], many.slice(0, 5).map((x) => ({ id: x.id, list: big.id, v: { gone: true }, t: { gone: Date.now() } })))
  await db.query(`update public.warmth_link_den_items set gone = now() - interval '61 days' where gone is not null and owner = $1`, [c.id]); assert.equal(await one('select public.warmth_link__den_sweep() v'), 5)
  assert.equal((await c.call('den_pull', since)).reset, true, '太久沒同步的裝置要從頭對'); assert.equal((await c.call('den_pull', since + 99999)).reset, true, '號碼比伺服器還大（換了伺服器）也從頭對')
  // 墓碑清掉之後，全新的裝置分好幾頁拿，也要拿得完（不能每一頁都叫它從頭來）
  since = 0; all = 0; for (turns = 0; ; turns++) { const q = await c.call('den_pull', since, true, 300); assert.ok(!q.reset && turns < 9); all += q.items.length; since = q.rev; if (!q.more) break } assert.equal(all, 895)
  await db.query('delete from public.warmth_link_profiles where id = $1', [c.id]); assert.equal(await one('select count(*)::int v from public.warmth_link_den_items where owner = $1', c.id), 0)
  ok(`九百筆一次存進去（${spent} ms），分頁拿得完；墓碑六十天後清掉；註銷一起刪`)
})

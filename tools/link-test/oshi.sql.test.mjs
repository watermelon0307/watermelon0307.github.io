// 推角圖鑑、周邊、虛擬收藏的伺服器規則：預設不公開的一件都看不到、周邊的價格與放哪裡拿掉、封鎖後打不開、不算進作品對照。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270501_warmth_link_oshi.sql', async ({ db, person, load }) => {
  await load(); await load()
  const a = await person('小安'), b = await person('藍瀨'), z = await person('路人')
  await a.call('request', b.code, ''); const q = (await b.call('requests')).incoming.find((r) => r.from.id === a.id); await b.call('respond', q.id, true)
  const at = Date.now() - 9000, stamps = (v) => Object.fromEntries(Object.keys(v).map((k) => [k, at]))
  const L = (kind, v) => ({ id: id(), kind, v, t: stamps(v) }), I = (list, v) => ({ id: id(), list, key: 't:' + v.title + '@' + (v.cat || ''), kt: at, v, t: { ...stamps(v), list: at } })
  const push = (who, lists, items) => who.call('den_push', JSON.stringify(lists), JSON.stringify(items)), open = (who, l) => who.call('den_open', l.id, null, 0)

  const vault = L('vault', { title: '虛擬收藏', rate: 'off' }), show = I(vault.id, { title: '雨夜痛包', state: 'done', hide: false, 'x.t': 'bag', 'x.d': { f: 'ita' } }), secret = I(vault.id, { title: '不給看的票根', state: 'done', hide: true, 'x.t': 'ticket', 'x.d': { d: '2026-03-14', p: '出町柳' } })
  let r = await push(a, [vault], [show, secret]); assert.deepEqual(r.no, [])
  assert.equal((await b.call('den_of', a.id)).lists.length, 0); ok('虛擬收藏一開始僅自己可見')
  await a.call('den_share', vault.id, 'friends', null, null, null); r = await open(b, vault)
  assert.deepEqual(r.items.map((i) => i.v.title), ['雨夜痛包']); assert.equal(r.items[0].v['x.d'].f, 'ita'); assert.ok(!JSON.stringify([r, await b.call('den_of', a.id)]).includes('不給看')); ok('開放給好友之後，只看得到放到主頁的那一件，連名稱和數量都不漏')
  assert.equal((await b.call('den_of', a.id)).lists[0].n, 1)
  assert.ok((await open(z, vault)).none); ok('不是好友打不開')

  const goods = L('goods', { title: '周邊收藏', priv: ['note', 'f.cost', 'f.place', 'x.cur', 'x.ship', 'x.shop'] }), g = I(goods.id, { title: '生日徽章', state: 'done', note: '拍賣搶的', 'f.cost': 350, 'f.place': '床底第二箱', 'x.cur': 'JPY', 'x.ship': 60, 'x.shop': '某店', 'f.type': '徽章' })
  await push(a, [goods], [g]); await a.call('den_share', goods.id, 'friends', null, null, null); r = await open(b, goods)
  assert.equal(r.items[0].v['f.type'], '徽章'); for (const k of ['note', 'f.cost', 'f.place', 'x.cur', 'x.ship', 'x.shop']) assert.ok(!(k in r.items[0].v), k); ok('周邊的價格、運費、放在哪裡、來源、備註由伺服器拿掉')

  // 兩邊都做了同名的東西，不能從對照裡看出來
  const mine = L('vault', { title: '虛擬收藏' }), same = L('anime', { title: '坑單' }), same2 = L('anime', { title: '坑單' })
  await push(b, [mine, same2], [I(mine.id, { title: '雨夜痛包', state: 'done', hide: true, 'x.t': 'bag' }), I(same2.id, { title: '冰菓', cat: 'anime', state: 'done' })]); await push(a, [same], [I(same.id, { title: '冰菓', cat: 'anime', state: 'done' })]); await a.call('den_share', same.id, 'friends', null, null, null)
  r = await b.call('den_same', a.id); assert.deepEqual(r.same.map((x) => x.title), ['冰菓']); assert.deepEqual(r.only, []); ok('和朋友對照只算作品，不算虛擬收藏')
  assert.deepEqual((await db.query('select title from public.warmth_link__den_works($1)', [a.id])).rows.map((x) => x.title).sort(), ['冰菓', '生日徽章']); ok('同好匹配拿不到虛擬收藏')

  await a.call('block', b.id); assert.ok((await open(b, vault)).none); ok('封鎖之後打不開')
  await a.call('den_share', vault.id, 'me', null, null, null); assert.equal((await open(a, vault)).items.length >= 1, true); ok('收回後自己照樣看得到')
  const n = (await db.query(`select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'warmth_link__den_works' and has_function_privilege('authenticated', p.oid, 'execute')`)).rows; assert.equal(n.length, 0); ok('內部函式前端叫不到')
})

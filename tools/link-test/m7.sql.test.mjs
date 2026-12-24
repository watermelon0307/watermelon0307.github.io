// 旅行手帳、好友足跡的資料規則：誰能改行程、花費、腳印，誰能刪，離開的人和外人碰不碰得到。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.put = (room, app, kind, item, opt = {}) => p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null }).then((r) => Object.assign(r.item, { conflict: r.conflict, again: r.again }))
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) }).then((r) => r.item)
    p.drop = (item, back = false) => p.rpc('mini_drop', { p_id: item, p_back: back })
    p.all = (room, app) => p.rpc('mini', { p_room: room, p_app: app, p_since: 0 }).then((r) => r.items)
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('小滿'), b = await join('蘇柚'), c = await join('阿昊'), z = await join('路人')
  await friend(a, b); await friend(a, c)
  const g = (await a.call('group_create', '出去走走', [b.id, c.id])).room, direct = await friend(b, c)

  // ---------- 一趟旅行：大家都能排，只有開本子的人和管理者能丟 ----------
  const trip = await b.put(g, 'travel', 'trip', { title: '京都看櫻花', data: { dest: '京都', from: '2027-04-02', to: '2027-04-06', r_JPY: '0.2135' } })
  const trip2 = await c.put(g, 'travel', 'trip', { data: { to: '2027-04-07' } }, { id: trip.id, ver: trip.ver })
  assert.equal(trip2.data.to, '2027-04-07'); assert.equal(trip2.data.r_JPY, '0.2135', '匯率各自一欄，改日期不會蓋掉')
  const stop = await c.put(g, 'travel', 'stop', { title: '清水寺', parent: trip.id, data: { d: 1, at: '10:50', go: { by: 'bus', min: 22 } } })
  const moved = await b.put(g, 'travel', 'stop', { data: { d: 2 }, pos: 2048 }, { id: stop.id, ver: stop.ver })
  assert.equal(moved.data.d, 2); assert.equal(moved.data.at, '10:50'); assert.equal(moved.pos, 2048)
  const late = await a.put(g, 'travel', 'stop', { data: { at: '09:00' } }, { id: stop.id, ver: stop.ver })
  assert.equal(late.conflict, true); assert.equal(late.data.d, 2, '拿舊版本來改，會先拿到對方剛移好的樣子')
  await c.mark(stop.id, 'been'); assert.equal((await a.mark(stop.id, 'like')).marks.length, 2)
  await fails(c.mark(stop.id, 'line', '不能'), 'LINK_')
  await fails(c.drop(trip.id), 'LINK_FORBIDDEN')
  ok('行程大家都能改，衝突會拿到最新的；整趟只有開的人和管理者能刪')

  // ---------- 手帳頁：每個人一句話 ----------
  const day = await a.put(g, 'travel', 'day', { title: '到了', parent: trip.id, slot: 'd1', data: { d: 1, tpl: 'pair' } })
  await a.mark(day.id, 'line', '一出車站就聞到醬油的味道。'); const said = await b.mark(day.id, 'line', '蛋捲排了二十分鐘。'.repeat(8))
  assert.equal(said.marks.filter((m) => m.k === 'line').length, 2, '兩個人的話各自一份，不會互相蓋掉')
  await fails(a.mark(day.id, 'line', '長'.repeat(400)), 'LINK_')
  await b.mark(day.id, 'line', null); assert.equal((await c.all(g, 'travel')).find((x) => x.id === day.id).marks.length, 1)
  ok('手帳頁一人一句話，長度有上限，可以拿掉自己的')

  // ---------- 花費：記的人和管理者能改，別人只能看；收到錢自己按 ----------
  const cost = await b.put(g, 'travel', 'cost', { title: '湯豆腐', parent: trip.id, data: { amt: 13200, cur: 'JPY', cat: 'eat', by: b.id, who: [a.id, b.id, c.id] } })
  await fails(c.put(g, 'travel', 'cost', { data: { amt: 1 } }, { id: cost.id, ver: cost.ver }), 'LINK_FORBIDDEN'); await fails(c.drop(cost.id), 'LINK_FORBIDDEN')
  assert.equal((await a.put(g, 'travel', 'cost', { data: { amt: 13300 } }, { id: cost.id, ver: cost.ver })).data.amt, 13300, '管理者可以幫忙改')
  const paid = await c.put(g, 'travel', 'cost', { parent: trip.id, data: { amt: 3000, cur: 'TWD', pay: { from: c.id, to: a.id } } })
  assert.equal((await a.mark(paid.id, 'ok')).marks[0].p, a.id); await fails(a.mark(paid.id, 'like'), 'LINK_')
  ok('花費只有記的人和管理者能改，收款由收的人自己標')

  // ---------- 行李、照片 ----------
  const pack = await c.put(g, 'travel', 'pack', { title: '延長線', parent: trip.id, data: { cat: 'power', t: 'one' } }), taken = await b.put(g, 'travel', 'pack', { duty: b.id, state: 'done' }, { id: pack.id, ver: pack.ver })
  assert.equal(taken.duty, b.id); await fails(b.put(g, 'travel', 'pack', { duty: z.id }, { id: pack.id, ver: taken.ver }), 'LINK_BAD'); await b.drop(pack.id)
  const photo = await b.put(g, 'travel', 'photo', { parent: trip.id, data: { blob: id(), w: 900, h: 600, d: 1 } }); await fails(c.drop(photo.id), 'LINK_FORBIDDEN'); await a.drop(photo.id)
  ok('行李誰都能認領和拿掉，照片只有放的人和管理者能刪')

  // ---------- 整趟刪掉再復原 ----------
  await b.drop(trip.id); assert.equal((await c.all(g, 'travel')).filter((x) => !x.gone).length, 0)
  await b.drop(trip.id, true); const back = (await c.all(g, 'travel')).filter((x) => !x.gone).map((x) => x.id)
  assert.ok([trip.id, stop.id, day.id, cost.id].every((x) => back.includes(x))); assert.ok(!back.includes(pack.id), '之前就刪掉的不會跟著回來')
  ok('整趟刪掉可以復原，連同裡面的東西')

  // ---------- 足跡：事情是大家的，腳印是自己的 ----------
  const step = await a.put(g, 'trail', 'step', { title: '草嶺古道', data: { date: '2026-11-15', place: '貢寮' } }), mine = await a.put(g, 'trail', 'print', { parent: step.id, body: '風好大', data: { sole: 'lug' } }), hers = await b.put(g, 'trail', 'print', { parent: step.id, body: '帽子飛走了', data: { sole: 'run' } })
  assert.equal((await c.put(g, 'trail', 'step', { title: '草嶺古道看芒花' }, { id: step.id, ver: step.ver })).title, '草嶺古道看芒花')
  await fails(a.put(g, 'trail', 'print', { body: '改別人的' }, { id: hers.id, ver: hers.ver }), 'LINK_FORBIDDEN'); await fails(a.drop(hers.id), 'LINK_FORBIDDEN')
  assert.equal((await b.mark(mine.id, 'like')).marks.length, 1); await fails(c.drop(step.id), 'LINK_FORBIDDEN')
  await b.drop(hers.id); await b.drop(hers.id, true); assert.equal((await c.all(g, 'trail')).find((x) => x.id === hers.id).body, '帽子飛走了')
  ok('事情大家都能補充，別人的腳印連管理者都不能改、不能拿掉')
  await fails(b.put(g, 'trail', 'print', { parent: id(), body: '沒有這件事' }), 'LINK_GONE')
  await a.drop(step.id); assert.equal((await b.all(g, 'trail')).filter((x) => !x.gone).length, 0); await fails(b.put(g, 'trail', 'print', { parent: step.id }), 'LINK_GONE')
  ok('整件事拿掉，上面的腳印一起不見')

  // ---------- 兩個人的聊天：兩邊都能定起點 ----------
  await b.rpc('mini_apps', { p_room: direct, p_action: 'add', p_app: 'trail' }); await b.rpc('mini_apps', { p_room: direct, p_action: 'config', p_app: 'trail', p_data: { since: '2023-08-20' } })
  const set = await c.rpc('mini_apps', { p_room: direct, p_action: 'config', p_app: 'trail', p_data: { since: '2023-08-21' } }); assert.equal(set.apps.find((x) => x.app === 'trail').config.since, '2023-08-21')
  await b.rpc('mini_apps', { p_room: g, p_action: 'add', p_app: 'trail' }); await fails(b.rpc('mini_apps', { p_room: g, p_action: 'config', p_app: 'trail', p_data: { since: '2020-01-01' } }), 'LINK_FORBIDDEN')
  ok('從哪一天算起：兩個人的聊天都能改，群組只有管理者')

  // ---------- 外人、離開的人 ----------
  for (const app of ['travel', 'trail']) await fails(z.all(g, app), 'LINK_'); await fails(z.put(g, 'trail', 'step', { title: '闖進來' }), 'LINK_'); await fails(z.mark(stop.id, 'like'), 'LINK_'); await fails(z.drop(stop.id), 'LINK_')
  await c.rpc('leave', { p_room: g }); await fails(c.all(g, 'travel'), 'LINK_'); await fails(c.put(g, 'travel', 'stop', { title: '人走了還在排' }), 'LINK_'); await fails(c.mark(stop.id, 'been'), 'LINK_')
  assert.ok((await a.all(g, 'travel')).some((x) => x.id === stop.id), '離開的人排的行程還留著')
  ok('外人看不到也改不了；離開之後就碰不到，留下的東西還在')
})

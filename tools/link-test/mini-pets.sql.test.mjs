// 共同寵物、像素農場、共享空間的伺服器規則：時間由伺服器算、同一格不能收兩次、數量不能亂填。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'
import { FOODS, GROW, LIKES, THINGS, WEAR, petNow } from '../../os/mini/pet-state.mjs'
import { CROPS, SIZES, TRADES, grown, look } from '../../os/mini/farm-data.mjs'
import { SPECIES } from '../../os/mini/pet-draw.mjs'

const ok = (t) => console.log('✓ ' + t), HOUR = 3600000
// 當地現在是幾點的時區。半夜 0–3 點會撿到月亮碎片、清晨 5–6 點是晨露，所以平常的測試固定在當地中午，不管這支什麼時候跑
const at = (hour) => { const n = ((new Date().getUTCHours() - hour + 36) % 24) - 12; return 'Etc/GMT' + (n > 0 ? '+' + n : n || '') }
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  // 把時間往回撥：只有資料庫管理員做得到，瀏覽器沒有這條路
  const back = async (item, sql, ...v) => { await run('begin'); await run(`select set_config('warmth.pets', 'on', true)`); await run(`update public.warmth_mini_items set ${sql} where id = $1`, item, ...v); await run('commit') }
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.sql = (sql, v) => s.c.query(sql, v)
    p.put = (room, app, kind, item, opt = {}) => p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })
    p.all = async (room, app, kind) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.filter((x) => !kind || x.kind === kind)
    p.care = (pet, act, food, n) => p.rpc('pet_care', { p_pet: pet, p_act: act, p_food: food ?? null, p_n: n ?? 1 })
    p.work = (room, act, cells, crop) => p.rpc('farm_work', { p_room: room, p_act: act, p_cells: cells, p_crop: crop ?? null })
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b), ac = await friend(a, c)
  const group = (await a.call('group_create', '一起養', [b.id, c.id])).room

  // ---------- 前端跟伺服器的目錄要一樣 ----------
  for (const [k, s] of Object.entries(SPECIES)) {
    assert.equal((await run('select public.warmth_link__pet_coats($1) n', k))[0].n, s.coats.length, k)
    for (const f of FOODS) assert.equal((await run('select public.warmth_link__pet_likes($1, $2) y', k, f))[0].y, LIKES[k].includes(f), k + f)
  }
  for (const f of FOODS) assert.ok((await run('select public.warmth_link__pet_food($1) e', f))[0].e, f)
  assert.equal((await run(`select public.warmth_link__pet_food('tulip') e`))[0].e, null)
  for (const [k, w] of Object.entries(WEAR)) { const [r] = await run('select * from public.warmth_link__pet_wear($1)', k); assert.deepEqual([r.slot, r.bond, r.found ?? undefined, r.own], [w.slot, w.bond, w.found, !!w.own], k); if (w.found) assert.ok(THINGS[w.found]) }
  for (const [k, w] of Object.entries(CROPS)) { const [r] = await run('select * from public.warmth_link__farm_crop($1)', k); assert.deepEqual([+r.hours, +r.again, r.n, r.months, r.free], [w.hours, w.again, w.n, w.months, w.free], k) }
  for (const t of TRADES) { const [r] = await run('select * from public.warmth_link__farm_trade($1)', t.key); assert.deepEqual([r.what, r.k, r.n, r.most, r.need], [t.what, t.k, t.n, t.most, t.need], t.key); for (const n in t.need) assert.ok(CROPS[n]) }
  assert.equal((await run('select need from public.warmth_link__farm_trade($1)', 'deco-gold'))[0].need, null)
  for (let m = 1; m <= 12; m++) assert.ok(Object.values(CROPS).filter((x) => x.free && x.months.includes(m)).length >= 1, m + ' 月要有不用換就能種的')
  ok('前端跟伺服器的寵物、穿戴、作物、交換表一樣；每個月都有得種')

  // ---------- 領養與照顧 ----------
  const pid = id()
  await fails(a.rpc('pet_adopt', { p_room: ab, p_id: pid, p_name: '  ', p_sp: 'cat' }), 'LINK_BAD')
  await fails(a.rpc('pet_adopt', { p_room: ab, p_id: pid, p_name: '麻糬', p_sp: 'unicorn' }), 'LINK_BAD')
  await fails(a.rpc('pet_adopt', { p_room: ab, p_id: pid, p_name: '麻糬', p_sp: 'cat', p_coat: 9 }), 'LINK_BAD')
  await fails(z.rpc('pet_adopt', { p_room: ab, p_id: pid, p_name: '闖入', p_sp: 'cat' }), 'LINK_FORBIDDEN')
  await a.rpc('pet_adopt', { p_room: ab, p_id: pid, p_name: '麻糬', p_sp: 'cat', p_coat: 1, p_zone: at(12) })
  await a.rpc('pet_adopt', { p_room: ab, p_id: pid, p_name: '再一次', p_sp: 'dog' })
  let pet = (await b.all(ab, 'pet', 'pet'))[0]
  assert.equal((await b.all(ab, 'pet', 'pet')).length, 1); assert.equal(pet.title, '麻糬'); assert.equal(pet.data.sp, 'cat'); assert.equal(pet.data.full, 60); assert.equal(pet.data.bond, 0); assert.equal(pet.author, undefined)
  let r = await a.care(pid, 'feed')
  assert.equal(r.done, true); assert.equal(r.gain, 3); assert.equal(r.found, 'crumb')
  pet = r.items.find((x) => x.kind === 'pet'); assert.ok(pet.data.full > 93 && pet.data.full <= 94); assert.equal(pet.data.last.p, a.id)
  r = await b.care(pid, 'feed'); assert.equal(r.done, false); assert.equal(r.why, 'full', '吃飽了就不算')
  r = await b.care(pid, 'play')
  assert.equal(r.turn, true); assert.equal(r.both, true); assert.equal(r.gain, 3 + 2 + 4, '輪流加 2，兩個人今天都來加 4')
  r = await a.care(pid, 'pat', null, 12); assert.equal(r.gain, 1); r = await a.care(pid, 'pat', null, 999); assert.equal(r.gain, 0, '半小時只算一次')
  const care = await b.all(ab, 'pet', 'care'); assert.equal(care.filter((x) => x.slot === 'pat').length, 1); assert.equal(care.find((x) => x.slot === 'pat').data.n, 42, '一次最多 30 下，連著摸算同一筆')
  let day = (await b.all(ab, 'pet', 'day'))[0]
  assert.equal(day.data.who[a.id].feed, 1); assert.equal(day.data.who[b.id].play, 1); assert.equal(day.data.both, true); assert.equal(day.data.came, a.id)
  await fails(a.care(pid, 'fly'), 'LINK_BAD'); await fails(a.care(pid, 'wash', null, -5).then((x) => { if (x.done) throw new Error('LINK_OK') }), 'LINK_OK')
  await fails(z.care(pid, 'pat'), 'LINK_FORBIDDEN'); await fails(a.care(id(), 'pat'), 'LINK_GONE')
  for (const [hour, found] of [[1, 'moon'], [5, 'dew']]) { const it = id(); await a.rpc('pet_adopt', { p_room: ac, p_id: it, p_name: '夜貓', p_sp: 'cat', p_zone: at(hour) }); assert.equal((await a.care(it, 'feed')).found, found, hour + ' 點來看牠') }
  ok('領養、餵、玩、洗、摸：重送不會多一隻，飽了不算，輪流與同一天都來有加成')

  // ---------- 時間由伺服器算 ----------
  await back(pid, `data = data || jsonb_build_object('at', (data->>'at')::bigint - 10 * 3600000, 'full', 90, 'joy', 80, 'clean', 100)`)
  pet = (await a.all(ab, 'pet', 'pet'))[0]; const now = Date.parse((await a.rpc('mini', { p_room: ab, p_app: 'pet', p_since: 0 })).now), s = petNow(pet.data, now)
  const [srv] = await run('select * from public.warmth_link__pet_now($1, $2)', JSON.stringify(pet.data), now)
  assert.deepEqual([+srv.full_, +srv.joy_, +srv.clean_], [s.full, s.joy, s.clean], '前端算的跟伺服器一樣')
  await back(pid, `data = data || jsonb_build_object('at', (data->>'at')::bigint - 90 * 86400000::bigint)`)
  const [low] = await run('select * from public.warmth_link__pet_now((select data from public.warmth_mini_items where id = $1), $2)', pid, now)
  assert.deepEqual([+low.full_, +low.joy_, +low.clean_], [8, 12, 10], '三個月沒來也只停在底線')
  await back(pid, `data = jsonb_set(data || jsonb_build_object('day', '2001-01-01'), '{last,at}', to_jsonb((data#>>'{last,at}')::bigint - 80 * 3600000::bigint))`)
  r = await b.care(pid, 'wash'); assert.equal(r.found, 'letter'); assert.ok(r.away >= 79); assert.equal(r.items.find((x) => x.kind === 'pet').data.streak, 1)
  ok('狀態照伺服器時間變，跟前端算的一樣，有底線')

  // ---------- 成長 ----------
  await back(pid, `data = data || jsonb_build_object('bond', 39, 'joy', 40, 'at', $2::bigint)`, now)
  r = await a.care(pid, 'play'); assert.equal(r.grew, undefined, '親密夠了，日子還不夠')
  await back(pid, `data = data || jsonb_build_object('born', (data->>'born')::bigint - 3 * 86400000::bigint)`)
  r = await b.care(pid, 'pat'); assert.equal(r.grew, 1); assert.equal(r.items.find((x) => x.kind === 'day').data.grew, 1)
  r = await b.care(pid, 'pat'); assert.equal(r.grew, undefined, '只說一次'); assert.equal(GROW[0].bond, 40); assert.equal(GROW[0].days, 2)
  await fails(a.rpc('pet_wear', { p_pet: pid, p_slot: 'back', p_key: 'wings' }), 'LINK_FORBIDDEN'); await fails(a.rpc('pet_wear', { p_pet: pid, p_slot: 'face', p_key: 'beret' }), 'LINK_BAD'); await fails(a.rpc('pet_wear', { p_pet: pid, p_slot: 'neck', p_key: 'bell' }), 'LINK_FORBIDDEN'); await fails(a.rpc('pet_wear', { p_pet: pid, p_slot: 'head', p_key: 'straw' }), 'LINK_FORBIDDEN')
  await b.rpc('pet_wear', { p_pet: pid, p_slot: 'head', p_key: 'beret' }); await a.rpc('pet_wear', { p_pet: pid, p_slot: 'neck', p_key: 'scarf' })
  assert.deepEqual((await a.all(ab, 'pet', 'pet'))[0].data.wear, { head: 'beret', neck: 'scarf' })
  await a.rpc('pet_wear', { p_pet: pid, p_slot: 'head' }); assert.deepEqual((await a.all(ab, 'pet', 'pet'))[0].data.wear, { neck: 'scarf' })
  ok('成長要親密也要日子；還沒拿到的不能穿')

  // ---------- 數字不能亂填 ----------
  pet = (await a.all(ab, 'pet', 'pet'))[0]
  await fails(a.put(ab, 'pet', 'pet', { data: { bond: 9999 } }, { id: pid, ver: pet.ver }), 'LINK_PROTECTED')
  await fails(a.put(ab, 'pet', 'pet', { title: '假的', data: { sp: 'cat', bond: 9999 } }), 'LINK_PROTECTED')
  await fails(a.put(ab, 'pet', 'pet', { title: '' }, { id: pid, ver: pet.ver }), 'LINK_BAD')
  await fails(a.put(ab, 'pet', 'care', { data: { n: 500 } }), 'LINK_PROTECTED'); await fails(a.put(ab, 'pet', 'day', { slot: '2027-01-01', data: { who: {} } }), 'LINK_PROTECTED')
  const mine = (await a.all(ab, 'pet', 'care')).find((x) => x.author === a.id); await fails(a.put(ab, 'pet', 'care', { data: { n: 500 } }, { id: mine.id, ver: mine.ver }), 'LINK_PROTECTED')
  await fails(a.rpc('mini_many', { p_room: ab, p_app: 'pet', p_ops: JSON.stringify([{ id: pid, item: { data: { bond: 5000 } } }]) }).catch((e) => { if (/does not exist/.test(e.message)) throw new Error('LINK_PROTECTED（沒有 mini_many）'); throw e }), 'LINK_PROTECTED')
  await a.put(ab, 'pet', 'pet', { title: '麻糬糰子' }, { id: pid, ver: pet.ver }); await b.rpc('mini_mark', { p_id: pid, p_kind: 'like', p_value: 'true' })
  assert.equal((await a.all(ab, 'pet', 'pet'))[0].title, '麻糬糰子')
  await assert.rejects(a.sql(`select public.warmth_link__pets_guard()`)); await assert.rejects(a.sql(`select * from public.warmth_link__pet_now('{}', 1)`), /permission denied/); await assert.rejects(a.sql(`select public.warmth_link__export_pets($1)`, [a.id]), /permission denied/); await assert.rejects(a.sql('select * from public.warmth_mini_items'), /permission denied/)
  ok('不能直接改數字、不能自己寫紀錄；可以改名字、按讚；內部函式叫不到')

  // ---------- 農場 ----------
  await fails(a.work(ab, 'till', [0]), 'LINK_GONE')
  await a.rpc('farm_start', { p_room: ab, p_zone: 'Asia/Taipei' }); await b.rpc('farm_start', { p_room: ab, p_zone: 'Europe/Paris' })
  let farm = (await b.all(ab, 'farm', 'farm')); assert.equal(farm.length, 1); farm = farm[0]; assert.equal(farm.data.size, 12); assert.equal(farm.data.tz, 'Asia/Taipei')
  const month = +new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', month: 'numeric' }).format(now), can = Object.keys(CROPS).find((k) => CROPS[k].free && CROPS[k].months.includes(month)), cannot = Object.keys(CROPS).find((k) => !CROPS[k].months.includes(month)), locked = Object.keys(CROPS).find((k) => !CROPS[k].free && CROPS[k].months.includes(month))
  await fails(a.work(ab, 'plant', [0], cannot), 'LINK_BAD'); if (locked) await fails(a.work(ab, 'plant', [0], locked), 'LINK_FORBIDDEN'); await fails(a.work(ab, 'plant', [0], 'money'), 'LINK_BAD')
  assert.deepEqual((await a.work(ab, 'plant', [0], can)).did, [], '沒翻過土不能種')
  assert.deepEqual((await a.work(ab, 'till', [0, 1, 2, 2, 40, -1])).did, [0, 1, 2], '超出田的格子不算、重複的算一次')
  assert.deepEqual((await b.work(ab, 'plant', [0, 1], can)).did, [0, 1])
  assert.deepEqual((await a.work(ab, 'pick', [0, 1])).did, [], '還沒熟')
  assert.deepEqual((await a.work(ab, 'water', [0])).did, [0]); assert.deepEqual((await b.work(ab, 'water', [0])).did, [], '還很濕')
  let plots = await a.all(ab, 'farm', 'plot'), p0 = plots.find((x) => x.slot === '0'); assert.equal(p0.data.help, a.id, '阿落種的，藍瀨澆的')
  await back(p0.id, `data = data || jsonb_build_object('at', (data->>'at')::bigint - 3600000, 'wet', (data->>'at')::bigint - 1800000)`)
  p0 = (await a.all(ab, 'farm', 'plot')).find((x) => x.slot === '0'); const later = Date.parse((await a.rpc('mini', { p_room: ab, p_app: 'farm', p_since: 0 })).now)
  assert.equal(+(await run('select public.warmth_link__farm_grown($1, $2) g', JSON.stringify(p0.data), later))[0].g, grown(p0.data, later), '前端算的生長跟伺服器一樣'); assert.ok(look(p0.data, later).part < 1)
  ok('一塊田、一格一筆；季節、種子、翻土都在伺服器檢查；澆水長得快')

  // ---------- 同一格不能收兩次 ----------
  await back(p0.id, `data = data || jsonb_build_object('at', 0)`)
  const both = await Promise.all([a.work(ab, 'pick', [0]), b.work(ab, 'pick', [0])])
  assert.equal(both.filter((x) => x.did.length).length, 1, '兩個人同時收，只有一個收得到'); const won = both.find((x) => x.did.length); assert.equal(won.got[can], CROPS[can].n + 1); assert.equal(won.extra, 1)
  farm = (await a.all(ab, 'farm', 'farm'))[0]; assert.equal(farm.data.barn[can], CROPS[can].n + 1); assert.equal(farm.data.got, CROPS[can].n + 1); assert.equal((await b.work(ab, 'pick', [0])).did.length, 0)
  const p1 = (await a.all(ab, 'farm', 'plot')).find((x) => x.slot === '1')
  await fails(a.put(ab, 'farm', 'plot', { data: { at: 0 } }, { id: p1.id, ver: p1.ver }), 'LINK_PROTECTED'); await fails(a.put(ab, 'farm', 'plot', { state: 'grow', slot: '5', data: { crop: can, at: 0, base: 0, wet: 0 } }), 'LINK_PROTECTED')
  await fails(a.put(ab, 'farm', 'farm', { data: { barn: { pumpkin: 999 } } }, { id: farm.id, ver: farm.ver }), 'LINK_PROTECTED'); await fails(a.rpc('mini_drop', { p_id: p1.id }), 'LINK_PROTECTED'); await fails(a.rpc('mini_drop', { p_id: farm.id }), 'LINK_PROTECTED')
  await a.put(ab, 'farm', 'farm', { title: '霧邊農場' }, { id: farm.id, ver: farm.ver })
  ok('兩個人同時收同一格只收到一次；田、倉庫不能直接改也不能刪掉重來')

  // ---------- 會連著長的、田變大 ----------
  const setPlot = async (slot, crop, extra = {}) => { const x = (await a.all(ab, 'farm', 'plot')).find((y) => y.slot === String(slot)); await back(x.id, `state = 'grow', data = $2`, JSON.stringify({ crop, at: 0, base: 0, wet: 0, by: a.id, left: 3, ...extra })); return x.id }
  await setPlot(1, 'strawberry'); r = await a.work(ab, 'pick', [1]); assert.equal(r.got.strawberry, 2); let again = r.items.find((x) => x.kind === 'plot'); assert.equal(again.state, 'grow'); assert.equal(again.data.left, 2); assert.equal(again.data.base, 4 * HOUR); assert.equal(r.wider, undefined)
  await setPlot(1, 'strawberry', { left: 0 }); r = await a.work(ab, 'pick', [1]); assert.equal(r.items.find((x) => x.kind === 'plot').state, 'till')
  await back(farm.id, `data = data || '{"got":9}'`); await setPlot(1, 'strawberry'); r = await a.work(ab, 'pick', [1]); assert.equal(r.wider, 18); assert.deepEqual((await a.work(ab, 'till', [17, 18])).did, [17]); assert.deepEqual(SIZES, [[0, 12], [10, 18], [30, 24], [60, 30], [100, 36]])
  await setPlot(2, can, { by: a.id }); assert.deepEqual((await b.work(ab, 'clear', [2])).did, [2], '兩個人的聊天，兩個人都是管理者')
  ok('草莓會連著長三次；收得多田會變大')

  // ---------- 交換 ----------
  await fails(a.rpc('farm_trade', { p_room: ab, p_key: 'deco-mill' }), 'LINK_LIMIT'); await fails(a.rpc('farm_trade', { p_room: ab, p_key: 'gold-coin' }), 'LINK_BAD'); await fails(a.rpc('farm_trade', { p_room: ab, p_key: 'food-biscuit', p_n: -3 }), 'LINK_BAD'); await fails(a.rpc('farm_trade', { p_room: ab, p_key: 'food-biscuit', p_n: 9999 }), 'LINK_BAD')
  await back(farm.id, `data = data || '{"barn":{"carrot":30,"daikon":5,"spinach":8}}'`)
  await a.rpc('farm_trade', { p_room: ab, p_key: 'food-biscuit', p_n: 3 }); await b.rpc('farm_trade', { p_room: ab, p_key: 'seed-strawberry' }); await fails(a.rpc('farm_trade', { p_room: ab, p_key: 'seed-strawberry' }), 'LINK_LIMIT')
  await a.rpc('farm_trade', { p_room: ab, p_key: 'home-haystool' }); await a.rpc('farm_trade', { p_room: ab, p_key: 'deco-scarecrow' }); await a.rpc('farm_trade', { p_room: ab, p_key: 'wear-straw' }); await a.rpc('farm_trade', { p_room: ab, p_key: 'food-fish' })
  farm = (await b.all(ab, 'farm', 'farm'))[0]; assert.deepEqual(farm.data.barn, { biscuit: 6, fish: 2, daikon: 3 }); assert.deepEqual(farm.data.own, { haystool: 1, scarecrow: 1, straw: 1 }); assert.ok(farm.data.know.strawberry)
  await fails(a.rpc('farm_place', { p_room: ab, p_spot: 1, p_key: 'mill' }), 'LINK_FORBIDDEN'); await fails(a.rpc('farm_place', { p_room: ab, p_spot: 1, p_key: 'haystool' }), 'LINK_FORBIDDEN'); await fails(a.rpc('farm_place', { p_room: ab, p_spot: 99, p_key: 'scarecrow' }), 'LINK_BAD')
  await a.rpc('farm_place', { p_room: ab, p_spot: 1, p_key: 'scarecrow' }); await b.rpc('farm_place', { p_room: ab, p_spot: 4, p_key: 'scarecrow' }); assert.deepEqual((await a.all(ab, 'farm', 'farm'))[0].data.place, { 4: 'scarecrow' })
  await a.rpc('farm_place', { p_room: ab, p_spot: 4 }); assert.deepEqual((await a.all(ab, 'farm', 'farm'))[0].data.place, {})
  ok('換種子、點心、裝飾、家具、草帽：不夠不能換、不能重複換、數量不能亂填')

  // ---------- 農場 → 寵物、房間 ----------
  await back(pid, `data = data || '{"full":20}'`)
  r = await b.care(pid, 'feed', 'fish'); assert.equal(r.liked, true); assert.ok(r.gain >= 5); assert.equal((await a.all(ab, 'farm', 'farm'))[0].data.barn.fish, 1)
  await back(pid, `data = data || '{"full":20}'`); await fails(b.care(pid, 'feed', 'pumpkin'), 'LINK_LIMIT'); await fails(b.care(pid, 'feed', 'tulip'), 'LINK_BAD')
  await a.rpc('pet_wear', { p_pet: pid, p_slot: 'head', p_key: 'straw' })
  const nest = await a.put(ab, 'nest', 'room', { title: '客廳', data: { wall: 'plain', f_a: { k: 'sofawood', x: 20, y: 30, r: 1 }, f_b: { k: 'haystool', x: 10, y: 10 } } })
  await fails(b.put(ab, 'nest', 'room', { data: { f_c: { k: 'haystool', x: 5, y: 5 } } }, { id: nest.item.id, ver: 1 }), 'LINK_FORBIDDEN'); await fails(b.put(ab, 'nest', 'room', { data: { f_c: { k: 'sofawood', x: '去外面', y: 5 } } }, { id: nest.item.id, ver: 1 }), 'LINK_BAD'); await fails(b.put(ab, 'nest', 'room', { data: { f_c: { k: 'sofawood', x: 5, y: 5, r: 9 } } }, { id: nest.item.id, ver: 1 }), 'LINK_BAD')
  await fails(b.put(ab, 'nest', 'room', { data: Object.fromEntries(Array.from({ length: 91 }, (_, i) => ['f_' + i, { k: 'lamp', x: 1, y: 1 }])) }, { id: nest.item.id, ver: 1 }), 'LINK_LIMIT')
  await b.put(ab, 'nest', 'room', { data: { f_b: null, f_c: { k: 'lampwood', x: 5, y: 5, r: 3 } } }, { id: nest.item.id, ver: 1 })
  assert.deepEqual(Object.keys((await a.all(ab, 'nest', 'room'))[0].data).sort(), ['f_a', 'f_c', 'wall'])
  ok('收成可以餵寵物、換到的草帽穿得上、換到幾件家具才能擺幾件')

  // ---------- 群組、封鎖、解除好友 ----------
  const gp = id(); await c.rpc('pet_adopt', { p_room: group, p_id: gp, p_name: '社團貓', p_sp: 'mist' })
  for (let i = 0; i < 5; i++) await b.rpc('pet_adopt', { p_room: group, p_id: id(), p_name: '第' + i, p_sp: 'fox' })
  await fails(a.rpc('pet_adopt', { p_room: group, p_id: id(), p_name: '太多了', p_sp: 'fox' }), 'LINK_LIMIT')
  await fails(c.rpc('mini_drop', { p_id: gp }), 'LINK_FORBIDDEN'); await a.rpc('mini_drop', { p_id: gp }); await fails(b.care(gp, 'pat'), 'LINK_GONE')
  await a.rpc('pet_adopt', { p_room: group, p_id: id(), p_name: '補一隻', p_sp: 'dragon' }); await fails(a.rpc('mini_drop', { p_id: gp, p_back: true }), 'LINK_LIMIT')
  await c.rpc('farm_start', { p_room: group }); await c.work(group, 'till', [0]); await c.work(group, 'plant', [0], can); assert.deepEqual((await b.work(group, 'clear', [0])).did, [], '別人種的不能鏟'); assert.deepEqual((await a.work(group, 'clear', [0])).did, [0], '群主可以')
  await b.rpc('unfriend', { p_friend: a.id })
  await fails(b.care(pid, 'pat'), 'LINK_FORBIDDEN'); await fails(b.work(ab, 'till', [5]), 'LINK_FORBIDDEN')
  await fails(a.care(pid, 'pat'), 'LINK_NOT_FRIEND'); await fails(a.work(ab, 'till', [5]), 'LINK_NOT_FRIEND'); await fails(a.rpc('farm_trade', { p_room: ab, p_key: 'food-biscuit' }), 'LINK_NOT_FRIEND'); await fails(a.rpc('farm_place', { p_room: ab, p_spot: 1 }), 'LINK_NOT_FRIEND')
  await fails(a.rpc('pet_wear', { p_pet: pid, p_slot: 'head' }), 'LINK_NOT_FRIEND'); await fails(a.rpc('pet_adopt', { p_room: ab, p_id: id(), p_name: '新的', p_sp: 'cat' }), 'LINK_NOT_FRIEND'); await fails(a.put(ab, 'nest', 'room', { data: { wall: 'x' } }, { id: nest.item.id, ver: 2 }), 'LINK_NOT_FRIEND')
  assert.equal((await a.all(ab, 'pet', 'pet')).length, 1, '解除好友之後還看得到，只是不能改')
  ok('群組 6 隻上限、只有群主能送走、別人種的不能鏟；解除好友之後只能看')

  // ---------- 限次、匯出、註銷 ----------
  const cat = (await b.all(group, 'pet', 'pet'))[0].id
  await fails((async () => { for (let i = 0; i < 100; i++) await c.care(cat, 'pat') })(), 'LINK_RATE')
  const out = (await run('select public.warmth_link__export_pets($1) j', b.id))[0].j; assert.ok(out.pets.length); assert.ok(!JSON.stringify(out).includes(a.id), '匯出不含別人')
  await run('delete from public.warmth_link_profiles where id = $1', c.id)
  assert.equal((await a.all(group, 'farm', 'farm')).length, 1, '開墾的人註銷了，田還在'); assert.ok((await a.all(group, 'pet', 'pet')).length >= 5); assert.equal((await run('select count(*)::int n from public.warmth_mini_items where author = $1', c.id))[0].n, 0)
  ok('限次、匯出只有自己做的事、有人註銷不會帶走大家的寵物和田')
})
await withRoomDatabase('20270423_warmth_link_mini_pets.sql', async ({ load }) => { await load(); await load(); ok('重複執行兩次沒有問題') })

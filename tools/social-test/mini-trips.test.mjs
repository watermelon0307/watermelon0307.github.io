// 旅行分帳、間隔複習、計時器、匯入單字、讀書節奏、行事曆檔：純計算的單元測試。node tools/social-test/mini-trips.test.mjs
process.env.TZ = 'Asia/Taipei'
import { strict as assert } from 'node:assert'
import { shares, divide, settle, fewest, money, toMinor } from '../../os/mini/travel-split.mjs'
import { step, finish } from '../../os/mini/pace.mjs'
import { ics, fold, daysOf } from '../../os/mini/travel-ics.mjs'
import * as M from '../../os/mini/study-model.mjs'
import * as W from '../../os/mini/watch-core.mjs'
import * as B from '../../os/mini/books-core.mjs'

const ok = (t) => console.log('✓ ' + t), sum = (m) => [...m.values()].reduce((a, b) => a + b, 0)
const cost = (id, amt, by, who, more = {}) => ({ id, data: { amt, by, for: who, ...more } })
const pay = (net, moves) => { const n = new Map(net); for (const m of moves) { assert.ok(m.amt > 0 && m.from !== m.to); n.set(m.from, n.get(m.from) + m.amt); n.set(m.to, n.get(m.to) - m.amt) } assert.ok([...n.values()].every((v) => v === 0), '照著給完，大家都要歸零') }

// ---------- 分帳 ----------
assert.deepEqual([...shares(cost('x', 100, 'a', ['a', 'b', 'c'])).values()].sort(), [33, 33, 34])
assert.deepEqual([...shares(cost('x', 100, 'a', ['c', 'a', 'b']))], [...shares(cost('x', 100, 'a', ['a', 'b', 'c']))], '勾選的先後不影響結果')
const lucky = new Set(['k1', 'k2', 'k3', 'k4', 'k5', 'k6'].map((id) => [...shares(cost(id, 100, 'a', ['a', 'b', 'c']))].find(([, v]) => v === 34)[0])); assert.ok(lucky.size > 1, '零頭不會永遠都是同一個人出')
assert.deepEqual([...shares(cost('x', 1000, 'a', ['a', 'b'], { split: { a: 300, b: 700 } }))], [['a', 300], ['b', 700]])
assert.deepEqual([...shares(cost('x', 2000, 'a', ['a', 'b'], { split: { a: 300, b: 700 } }))], [['a', 600], ['b', 1400]], '改了總額，照原本的比例')
assert.equal(sum(divide(999999999999, [['a', 333333333], ['b', 1], ['c', 999999999]], 's')), 999999999999)
let r = settle([cost('1', 1200, 'a', ['a', 'b']), cost('2', 300, 'b', ['a', 'b'])], { main: 'TWD' })[0]
assert.deepEqual([r.total, r.moves], [1500, [{ from: 'b', to: 'a', amt: 450 }]])
r = settle([cost('1', 1200, 'a', ['a', 'b']), cost('p', 600, 'b', ['a'], { pay: true })], {})[0]; assert.deepEqual([r.total, r.moves], [1200, []], '還過錢就不欠了，而且不算花費')
r = settle([cost('1', 10000, 'a', ['a', 'b'], { cur: 'JPY', cat: 'food' }), cost('2', 500, 'b', ['a', 'b'], { cat: 'food' })], { main: 'TWD', rates: { JPY: .213 } }); assert.equal(r.length, 1); assert.deepEqual([r[0].total, r[0].cats, r[0].moves], [2630, { food: 2630 }, [{ from: 'b', to: 'a', amt: 815 }]])
r = settle([cost('1', 10000, 'a', ['a', 'b'], { cur: 'JPY' }), cost('2', 500, 'b', ['a', 'b'])], { main: 'TWD' }); assert.deepEqual(r.map((x) => [x.cur, x.total, x.moves[0].amt]), [['TWD', 500, 250], ['JPY', 10000, 5000]], '沒填匯率的幣別自己算一組，不會漏掉')
r = settle([cost('1', 1250, 'a', ['a', 'b', 'c'], { cur: 'USD' })], { main: 'TWD', rates: { USD: 32.6 } })[0]; assert.equal(r.total, 408); assert.equal(sum(r.net), 0); pay(r.net, r.moves)
assert.deepEqual(settle([{ id: 'z', data: {} }, cost('y', 0, 'a', ['a']), cost('w', 5, 'a', [])], {})[0].moves, [], '不完整的不算')
// 能拆成小組就拆：a↔b、c↔d 各一筆，不是三筆
assert.equal(fewest(new Map([['a', 50], ['b', -50], ['c', 30], ['d', -30]])).length, 2)
assert.equal(fewest(new Map([['a', 7], ['b', 5], ['c', -3], ['d', -4], ['e', -5]])).length, 3)
let seed = 11; const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const brute = (v) => { const go = (l) => { l = l.filter(Boolean); if (!l.length) return 0; let best = 99; for (let j = 1; j < l.length; j++) if (l[0] * l[j] < 0) { const m = [...l]; m[j] += m[0]; m.shift(); best = Math.min(best, 1 + go(m)) } return best }; return go(v) }
for (let t = 0; t < 300; t++) {
  const n = 2 + Math.floor(rand() * 5), who = 'abcdefg'.slice(0, n).split(''), list = Array.from({ length: 1 + Math.floor(rand() * 9) }, (_, i) => cost('c' + t + i, 1 + Math.floor(rand() * 40) * 5, who[Math.floor(rand() * n)], who.filter(() => rand() < .7).concat(who[0])))
  const [b] = settle(list, {}); assert.equal(sum(b.net), 0); assert.equal(sum(b.owed), b.total); assert.equal(sum(b.paid), b.total); pay(b.net, b.moves); assert.equal(b.moves.length, brute([...b.net.values()]), '跟窮舉一樣少')
}
const crowd = new Map(Array.from({ length: 30 }, (_, i) => ['p' + i, i < 29 ? (i % 2 ? 7 + i : -6 - i) : 0])); crowd.set('p29', -sum(crowd)); pay(crowd, fewest(crowd)); assert.ok(fewest(crowd).length <= 29)
assert.deepEqual([money(1240, 'TWD'), money(123450, 'USD'), money(5000, 'USD'), money(-80, 'JPY'), money(12, 'XYZ')], ['NT$1,240', 'US$1,234.50', 'US$50', '−¥80', 'XYZ 0.12'])
assert.deepEqual([toMinor('１,２００', 'JPY'), toMinor('12.345', 'USD'), toMinor('.5', 'USD'), toMinor('', 'TWD'), toMinor('12元', 'TWD'), toMinor('-3', 'TWD')], [1200, 1235, 50, null, null, null])
ok('分帳：零頭分完、匯率換算後加總對得起來、還錢不算花費、最少筆數跟窮舉一樣（300 組）')

// ---------- 間隔複習 ----------
const T = Date.parse('2026-12-23T21:40:00+08:00'), DAY = 864e5
let k = M.review(null, 2, T); assert.deepEqual([k.i, k.n, k.d * 1000], [1, 1, Date.parse('2026-12-24T00:00:00+08:00')], '明天零點就到期，不會等到晚上九點四十')
const path = [k.i]; let now = T; for (let i = 0; i < 6; i++) { now = k.d * 1000 + 36e5; assert.ok(M.due(k, now)); k = M.review(k, 2, now); path.push(k.i) } assert.deepEqual(path, [1, 3, 8, 20, 50, 125, 313], '一直記得，間隔越來越長')
const before = k; k = M.review(k, 0, now); assert.deepEqual([k.i, k.n, k.l, k.e], [0, 0, 1, before.e - 20]); assert.equal(k.d, Math.round((now + 600000) / 1000), '忘了的十分鐘後再出現')
assert.equal(M.review(k, 2, now).i, 1, '忘了之後從頭來'); for (let i = 0; i < 30; i++) k = M.review(k, 0, now); assert.equal(k.e, 130, '容易度有下限')
for (const g of [0, 1, 2, 3]) { let x = null, t = T; for (let i = 0; i < 40; i++) { x = M.review(x, g, t); assert.ok(x.i <= 365 && x.e >= 130 && x.e <= 320 && JSON.stringify(x).length < 120); t += Math.max(1, x.i) * DAY } }
for (const base of [null, { e: 250, i: 1, n: 1, l: 0, d: 0 }, { e: 250, i: 10, n: 4, l: 1, d: 0 }, { e: 130, i: 1, n: 3, l: 5, d: 0 }]) { const g = [0, 1, 2, 3].map((x) => M.review(base, x, T).i); assert.ok(g[0] < g[1] && g[1] <= g[2] && g[2] < g[3], '越熟隔越久：' + g) }
const words = 'abcdef'.split('').map((id) => ({ id })), know = { a: { d: T / 1000 - 500, i: 3 }, b: { d: T / 1000 - 9000, i: 8, b: Math.floor(Date.parse('2026-12-23T00:00:00+08:00') / DAY) }, c: { d: T / 1000 + 9000, i: 30 } }, of = (w) => know[w.id]
const q = M.queue(words, of, T, 2); assert.deepEqual([q.due.map((x) => x.id), q.fresh.map((x) => x.id), q.rest], [['b', 'a'], ['d', 'e'], 1]); assert.deepEqual(M.spread(words, of), [3, 1, 1, 1]); assert.equal(M.bornToday(words, of, T), 1)
assert.deepEqual([0, 1, 2, 3].map((g) => M.gapOf(null, g, T)), ['10 分鐘', '1 天', '1 天', '4 天']); assert.equal(M.gapOf({ e: 250, i: 50, n: 5, l: 0 }, 2, T), '4 個月')
ok('間隔複習：越熟隔越久、忘了重來、到期的先背、一天新字有上限')

// ---------- 計時器 ----------
const m = 60000, d = { f: 25, r: 5, l: 15, k: 2, t0: T }, at = (x) => { const s = M.turn(d, T + x * m); return [s.phase, s.round, s.left / m] }
assert.deepEqual([at(0), at(24), at(25), at(30), at(55), at(69), at(70), at(95)], [['focus', 1, 25], ['focus', 1, 1], ['rest', 1, 5], ['focus', 2, 25], ['long', 2, 15], ['long', 2, 1], ['focus', 1, 25], ['rest', 1, 5]])
assert.equal(M.turn({}, T).on, false); let p = { ...d, ...M.pause(d, T + 10 * m) }; assert.equal(p.hold, 10 * m); assert.equal(M.turn(p, T + 999 * m).left, 15 * m, '暫停就停在那裡'); p = { ...p, ...M.resume(p, T + 60 * m) }; assert.equal(M.turn(p, T + 61 * m).left, 14 * m)
assert.equal(M.turn({ ...d, ...M.skip(d, T + 10 * m) }, T + 10 * m).phase, 'rest'); assert.equal(M.turn({ ...d, t0: null, ...M.skip({ ...d, t0: null, hold: 26 * m }, 0) }, 0).round, 2)
assert.deepEqual([M.credit(d, T, T + 25 * m), M.credit(d, T + 10 * m, T + 28 * m), M.credit(d, T, T + 200 * m), M.credit(d, T + 26 * m, T + 29 * m), M.credit(p, T, T)], [{ ms: 25 * m, n: 1 }, { ms: 15 * m, n: 1 }, { ms: 150 * m, n: 6 }, { ms: 0, n: 0 }, { ms: 0, n: 0 }], '200 分鐘＝兩大輪（140 分鐘、專注 100）再加 60 分鐘（專注 50）')
let acc = 0; for (let i = 0; i < 200; i += 7) acc += M.credit(d, T + i * m, T + Math.min(200, i + 7) * m).ms; assert.equal(acc, M.credit(d, T, T + 200 * m).ms, '分很多段算，加起來一樣'); assert.equal(M.credit(d, T, T + 210 * m).ms, 150 * m)
assert.equal(M.ends(d, T + 10 * m), T + 25 * m); assert.equal(M.ends(d, T + 10 * m, 2), T + 30 * m); assert.equal(M.ends({ ...d, t0: null, hold: 5 }, T), null)
assert.deepEqual(M.beat({ f: 0, r: '7', l: null, k: 99 }), { f: 1, r: 7, l: 15, k: 12 })
const logs = [{ author: 'a', slot: '2026-12', data: { 21: [25, 1], 23: [50, 2], last: 9 } }, { author: 'a', slot: '2026-11', data: { 30: [99, 1] } }, { author: 'b', slot: '2026-12', data: { 23: [10, 0] } }], w = M.week(T)
assert.deepEqual([w[0], w[6]], ['2026-12-21', '2026-12-27']); assert.equal(M.sum(M.minutes(logs, 'a', w[0], w[6])), 75); assert.equal(M.minutes(logs, 'a', '2026-11-30', '2026-12-21').size, 2)
ok('計時器：換階段、暫停、跳過、分段計分鐘都對得起來')

// ---------- 匯入單字、從單字出題 ----------
const get = (t, have) => { const x = M.toCards(M.parse(t), have); return x.cards.map((c) => [c.front, c.read, c.back, c.eg]) }
assert.deepEqual(get('犬\tいぬ\t狗\n猫\tねこ\t貓'), [['犬', 'いぬ', '狗', ''], ['猫', 'ねこ', '貓', '']]); assert.deepEqual(get('apple - 蘋果\nice cream - 冰淇淋'), [['apple', '', '蘋果', ''], ['ice cream', '', '冰淇淋', '']]); assert.deepEqual(get('勉強：讀書\n鍵：鑰匙'), [['勉強', '', '讀書', ''], ['鍵', '', '鑰匙', '']])
assert.deepEqual(get('意思,單字,例句\n"跑, 跑步",run,"He said ""run"""'), [['run', '', '跑, 跑步', 'He said "run"']]); assert.deepEqual(get('a,甲\na,乙\nb,\nc,丙', new Set(['c'])), [['a', '', '甲', '']]); assert.deepEqual(M.toCards(M.parse('只有一行字')).cards, [])
const back = M.toCards(M.parse(M.toCSV([{ front: '犬', read: 'いぬ', back: '狗, "汪"', eg: '一\n二' }]))).cards; assert.deepEqual(back, [{ front: '犬', read: 'いぬ', back: '狗, "汪"', eg: '一\n二' }], '匯出再匯入要一樣')
const deck = '甲乙丙丁戊己'.split('').map((x, i) => ({ front: 'w' + i, back: x, read: 'r' + i })); for (const mode of ['back', 'front', 'fill']) { const qs = M.ask(deck, 5, mode, rand); assert.equal(qs.length, 5); assert.equal(new Set(qs.map((x) => x.id)).size, 5); for (const x of qs) { assert.match(x.id, /^[a-z0-9]{1,16}$/); if (mode === 'fill') assert.equal(x.a.length, 2); else { assert.equal(x.o.length, 4); assert.equal(new Set(x.o).size, 4); const c = deck.find((y) => (mode === 'back' ? y.front : y.back) === x.q); assert.equal(x.o[x.a[0]], mode === 'back' ? c.back : c.front) } } }
assert.equal(M.ask([{ front: 'a', back: '同' }, { front: 'b', back: '同' }], 2, 'back', rand).length, 0, '沒有別的選項就不出')
ok('匯入：定位符號、逗號、引號、冒號、標題列、重複的都看得懂；出的題答案都對')

// ---------- 節奏 ----------
const P = { from: '2026-12-20', at: 40, per: 60, day: 0 }, on = (x) => { const s = step(P, 300, Date.parse(x + '+08:00')); return s && [s.to, new Date(s.due + 288e5).toISOString().slice(0, 10), s.last] }
assert.deepEqual([on('2026-12-20T10:00'), on('2026-12-27T23:00'), on('2026-12-28T00:00'), on('2027-01-20T00:00'), on('2027-01-25T00:00')], [[100, '2026-12-27', false], [100, '2026-12-27', false], [160, '2027-01-03', false], [300, '2027-01-24', true], null])
const eps = { from: '2026-12-23', at: 4, per: 2, day: 5, t: '21:00' }; assert.deepEqual([step(eps, 12, T).to, step(eps, 12, Date.parse('2026-12-25T21:30:00+08:00')).to, new Date(step(eps, 0, T).due).toISOString()], [6, 8, '2026-12-25T13:00:00.000Z']); assert.equal(step({ per: 0, from: '2026-12-01' }, 9), null); assert.equal(finish(P, 300), Date.parse('2027-01-24T00:00:00+08:00'))
ok('節奏：到了對進度的那天才換下一段，不會超過最後一頁')

// ---------- 行事曆檔 ----------
const trip = { id: 't1', title: '京都, 奈良', body: '記得帶護照', data: { from: '2027-03-12', to: '2027-03-14', days: { '2027-03-13': '嵐山' } } }
const file = ics({ trip, now: T, stops: [{ id: 's1', title: '清水寺', body: '早一點', data: { day: '2027-03-12', t: '23:30', how: '公車 206', url: 'https://example.com' } }, { id: 's2', title: '渡月橋', data: { day: '2027-03-13' } }, { id: 's3', title: '還沒排', data: {} }] })
assert.ok(file.includes('DTSTART:20270312T233000\r\nDTEND:20270313T003000'), '跨過半夜也對'); assert.ok(file.includes('DTEND;VALUE=DATE:20270315')); assert.ok(file.includes('SUMMARY:京都\\, 奈良 嵐山')); assert.ok(!file.includes('還沒排')); assert.ok(!/\d{6}Z\r\nDTEND/.test(file))
for (const l of file.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, l); assert.equal(fold('字'.repeat(60)).replace(/\r\n /g, ''), '字'.repeat(60)); assert.deepEqual(daysOf('2027-02-27', '2027-03-01'), ['2027-02-27', '2027-02-28', '2027-03-01']); assert.deepEqual([daysOf(null), daysOf('2027-01-01', '2026-01-01'), daysOf('2027-01-01', '2028-01-01').length], [[], [], 60])
ok('行事曆檔：當地時間、整天、跨夜、折行都對')

// ---------- 座位的分鐘 ----------
{
  const run = { f: 25, r: 5, l: 15, k: 2, t0: T }, day = (s) => Date.parse(s + 'T00:00:00+08:00')
  const born = { ...M.turnTo({}, M.start, T) }; assert.deepEqual([born.t0, born.on, born.was], [T, T, undefined])
  const paused = { ...run, ...M.turnTo(run, M.pause, T + 20 * m) }; assert.deepEqual(M.earn(paused, T + 5 * m, T + 90 * m), [['2026-12-23', 15 * m, 0]], '暫停之後才回來的人，暫停前那一段照樣算')
  const again = { ...paused, ...M.turnTo(paused, M.resume, T + 60 * m) }; assert.deepEqual(M.earn(again, T, T + 70 * m), [['2026-12-23', 25 * m, 1]], '暫停的四十分鐘不算')
  const stopped = { ...run, ...M.turnTo(run, M.stop, T + 12 * m) }; assert.deepEqual(M.earn(stopped, T, T + 999 * m), [['2026-12-23', 12 * m, 0]])
  const late = { f: 60, r: 5, l: 15, k: 4, t0: day('2026-12-24') - 20 * m }; assert.deepEqual(M.earn(late, late.t0, late.t0 + 60 * m), [['2026-12-23', 20 * m, 0], ['2026-12-24', 40 * m, 1]], '跨過半夜分成兩天')
  let total = 0; for (let i = 0; i < 100; i += 3) total += M.earn(again, T + i * m, T + Math.min(100, i + 3) * m).reduce((a, x) => a + x[1], 0); assert.equal(total, M.earn(again, T, T + 100 * m).reduce((a, x) => a + x[1], 0), '分幾次存加起來一樣')
  assert.deepEqual([M.streak(new Set(['2026-12-23', '2026-12-22', '2026-12-20']), T), M.streak(new Set(['2026-12-22', '2026-12-21']), T), M.streak(new Set(['2026-12-20']), T)], [2, 2, 0], '今天還沒學不算斷')
}
ok('座位：暫停、結束、跨夜都不會多算也不會漏')

// ---------- 觀影、閱讀：分堆與防雷 ----------
{
  const mk = (p, k, v = true) => ({ p, k, v }), film = (data = {}, marks = [], state = '') => ({ id: 'f', state, data, marks }), show = film({ type: 'show', eps: 12 }, [mk('a', 'at', { e: 3 }), mk('b', 'at', { e: 7 })])
  assert.deepEqual([W.ep(show, 'a'), W.ep(show, 'b'), W.ep(show, 'c')], [3, 7, 0]); assert.equal(W.ep(film({ type: 'show', eps: 12 }, [mk('a', 'seen', { d: '2026-12-01' }), mk('a', 'at', { e: 5 })]), 'a'), 12)
  assert.deepEqual([W.pile(show, 'c', false), W.pile(show, 'c', true), W.pile(show, 'a', false), W.pile(film(), 'a', true), W.pile(film({}, [mk('a', 'score', { n: 8 })]), 'a', true), W.pile(film({}, [mk('a', 'score', { n: 8 })]), 'b', true), W.pile(film({}, [], 'done'), 'a', true), W.pile(film({}, [], 'done'), 'a', false)], ['want', 'now', 'now', 'want', 'done', 'want', 'done', 'want'])
  const note = (author, e) => ({ author, data: { e } }); assert.deepEqual([W.spoils(show, note('b', 3), 'a'), W.spoils(show, note('b', 4), 'a'), W.spoils(show, note('b', null), 'a'), W.spoils(show, note('a', 9), 'a')], [false, true, true, false])
  assert.equal(W.average(film({}, [mk('a', 'score', { n: 8 }), mk('b', 'score', { n: 9 }), mk('c', 'score', { t: '沒打分' })])), 8.5)
  const pool = ['x', 'y', 'z'].map((id) => ({ id, marks: id === 'x' ? [mk('a', 'want'), mk('b', 'want')] : [] })), hit = { x: 0, y: 0, z: 0 }; for (let i = 0; i < 5000; i++) hit[W.draw(pool, new Set(), rand).id]++; assert.ok(hit.x > hit.y * 2.4 && hit.y > 700 && hit.z > 700, JSON.stringify(hit)); assert.equal(W.draw(pool, new Set(['x', 'y'])).id, 'z'); assert.ok(W.draw(pool, new Set(['x', 'y', 'z']))); assert.equal(W.draw([]), null)
  const book = { id: 'b', state: '', data: { pages: 300 }, marks: [mk('a', 'page', { n: 120 }), mk('b', 'page', { n: 300, d: '2026-12-01' })] }, bn = (author, p, made = 1) => ({ id: author + p, author, made, data: { p } })
  assert.deepEqual([B.page(book, 'a'), B.page(book, 'b'), B.finished(book, 'b'), B.pile(book, 'a', true), B.pile(book, 'b', true), B.pile(book, 'c', false)], [120, 300, true, 'now', 'done', 'want'])
  assert.deepEqual([B.spoils(book, bn('b', 120), 'a'), B.spoils(book, bn('b', 121), 'a'), B.spoils(book, bn('a', 299), 'a'), B.spoils(book, bn('a', 299), 'b')], [false, true, false, false])
  assert.deepEqual(B.axis(book, [bn('b', 200), bn('a', 120), bn('b', 10)], [{ id: 'a' }, { id: 'b' }]).map((x) => (x.who ? '|' + x.who.id : x.n.id)), ['b10', 'a120', '|a', 'b200'], '讀完的人不夾書籤')
  assert.deepEqual([B.spot(book, 9), B.spot({ data: {} }, 9), B.total({ data: {} })], ['p.9', '9%', 100])
}
ok('觀影、閱讀：分堆、抽一部、還沒看到的先蓋住')

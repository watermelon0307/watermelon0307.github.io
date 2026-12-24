// 共同日程、投票、問答區的算法：日期、重複、農曆節氣、一句話變成活動、行事曆檔、開票、手冊的目錄與搜尋、表單存檔。
// 日期的東西在哪個時區都要對，所以同一份檢查在三個時區各跑一次。
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
if (!process.env.M1_ZONE) {
  for (const z of ['Asia/Taipei', 'America/New_York', 'UTC']) if (spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, TZ: z, M1_ZONE: z }, stdio: 'inherit' }).status) process.exit(1);
  process.exit(0);
}
const D = await import('../../os/mini/calendar/days.mjs'), I = await import('../../os/mini/calendar/ics.mjs'), P = await import('../../os/mini/poll/count.mjs'), F = await import('../../os/mini/faq/book.mjs'), M = await import('../../os/mini/merge.mjs');
let seed = 20270329; const rnd = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; }, zone = process.env.M1_ZONE, iso = (...a) => new Date(...a).toISOString();
const ev = (data, id = 'x', due = null) => ({ id, due, title: '', body: '', data }), days = (d, a, b) => D.times(ev(d), a, b).map((o) => o.on + (o.to !== o.from ? '~' + o.to : '')).join(' ');

// ---------- 日期 ----------
assert.equal(D.plus('2026-12-31', 1), '2027-01-01'); assert.equal(D.plus('2028-03-01', -1), '2028-02-29'); assert.equal(D.gap('2026-12-23', '2027-02-06'), 45);
for (const k of ['', null, '2026-1-1', '2027-02-30x', 'abcd-ef-gh']) assert.ok(!D.isKey(k), String(k)); assert.ok(D.isKey('2027-02-28'));
for (const tz of ['Asia/Taipei', 'America/New_York', 'Europe/London', 'Asia/Kolkata', 'Moon/Base', null]) for (let i = 0; i < 200; i++) { const t = Date.UTC(2026, 0, 1) + rnd(3 * 525600) * 6e4, w = D.wall(t, tz); assert.equal(D.wall(D.moment(w, tz), tz), w, tz + ' ' + new Date(t).toISOString()); }

// ---------- 重複 ----------
assert.equal(days({ start: iso(2026, 11, 5, 14), end: iso(2026, 11, 5, 16), repeat: 'week', 'x2026-12-19': 1 }, '2026-12-01', '2027-01-03'), '2026-12-05 2026-12-12 2026-12-26 2027-01-02', '每週一次，拿掉一次');
assert.equal(days({ start: '2026-10-31', allDay: true, repeat: 'month' }, '2026-10-01', '2027-06-30'), '2026-10-31 2026-12-31 2027-01-31 2027-03-31 2027-05-31', '沒有 31 日的月份跳過');
assert.equal(days({ start: '2024-02-29', allDay: true, repeat: 'year' }, '2024-01-01', '2033-01-01'), '2024-02-29 2028-02-29 2032-02-29');
assert.equal(days({ start: '2027-01-09', end: '2027-01-11', allDay: true, repeat: 'week2', stop: '2027-02-10' }, '2027-01-10', '2027-06-01'), '2027-01-09~2027-01-11 2027-01-23~2027-01-25 2027-02-06~2027-02-08', '跨日的重複，開頭在範圍外也要算');
assert.equal(days({ start: iso(2026, 11, 5, 22), end: iso(2026, 11, 6, 2), repeat: 'day', stop: '2026-12-08' }, '2026-12-06', '2027-01-31'), '2026-12-06 2026-12-07 2026-12-08', '半夜才散的算前一天');
{ const ny = ev({ start: '2027-01-02T12:00:00Z', end: '2027-01-02T13:00:00Z', repeat: 'week', tz: 'America/New_York' }); assert.deepEqual(D.times(ny, '2027-03-05', '2027-03-21').map((o) => iso(o.start)), ['2027-03-06T12:00:00.000Z', '2027-03-13T12:00:00.000Z', '2027-03-20T11:00:00.000Z'], '換日光節約時間之後，牆上還是早上七點'); assert.equal(D.next(ny, Date.parse('2027-03-21T00:00:00Z')).on, '2027-03-27'); }
for (let i = 0; i < 300; i++) {
  const all = rnd(3) === 0, first = D.plus('2026-06-01', rnd(300)), t = Date.parse(first + 'T00:00:00') + rnd(1440) * 6e4, len = rnd(4), d = { repeat: ['day', 'week', 'week2', 'month', 'year'][rnd(5)], ...(all ? { allDay: true, start: first, end: D.plus(first, len) } : { start: iso(t), end: iso(t + rnd(3000) * 6e4), tz: ['Asia/Taipei', 'America/New_York', null][rnd(3)] }), ...(rnd(2) && { stop: D.plus(first, rnd(300)) }) }, x = ev(d);
  const a = D.plus(first, rnd(60) - 30), cut = D.plus(a, 40), b = D.plus(a, 120), whole = D.times(x, a, b), parts = [...new Map([...D.times(x, a, cut), ...D.times(x, D.plus(cut, 1), b)].map((o) => [o.on, o])).values()];
  assert.deepEqual(parts.map((o) => o.on), whole.map((o) => o.on), '分兩段拿和一次拿要一樣'); assert.deepEqual(whole.map((o) => o.on), [...new Set(whole.map((o) => o.on))].sort());
  for (const o of whole) { assert.ok(o.to >= a && o.from <= b && o.end >= o.start); assert.equal(D.onDay(x, o.on).on, o.on); if (d.stop) assert.ok(o.on <= d.stop); }
  const o = D.next(x, whole[0]?.start - 1 || 0); if (whole[0] && !D.times(x, D.plus(whole[0].from, -9), D.plus(whole[0].from, -1)).length) assert.equal(o.on, whole[0].on);
}

// ---------- 月曆上的長條：不重疊，也沒有漏掉的 ----------
for (let i = 0; i < 300; i++) {
  const week = Array.from({ length: 7 }, (_, n) => D.plus('2027-01-03', n)), list = Array.from({ length: rnd(12) }, (_, n) => { const from = D.plus('2027-01-01', rnd(11)); return D.times(ev({ allDay: true, start: from, end: D.plus(from, rnd(5)) }, 'e' + n), '2026-12-01', '2027-02-28')[0]; }), most = 1 + rnd(3), { bars, more } = D.lanes(list, week, most), used = new Set();
  for (const b of bars) for (let k = b.at; k < b.at + b.span; k++) { const cell = b.lane + ':' + k; assert.ok(!used.has(cell) && b.lane < most, '疊在一起'); used.add(cell); }
  week.forEach((k, n) => assert.equal(bars.filter((b) => b.at <= n && n < b.at + b.span).length + more[n], list.filter((o) => o.from <= k && o.to >= k).length, '有活動不見了'));
}

// ---------- 農曆、節氣、節日 ----------
assert.deepEqual(['2026-12-23', '2027-02-06', '2025-08-01', '2027-02-05'].map((k) => D.lunar(k).full), ['十一月十五', '正月初一', '閏六月初八', '十二月廿九']); assert.deepEqual([2026, 2027, 2024].map(D.ganzhi), ['丙午年', '丁未年', '甲辰年']);
assert.deepEqual(Object.fromEntries(['2026-12-22', '2027-01-05', '2027-02-04', '2027-04-05', '2027-06-21', '2027-09-23', '2026-12-07'].map((k) => [k, D.term(k)])), { '2026-12-22': '冬至', '2027-01-05': '小寒', '2027-02-04': '立春', '2027-04-05': '清明', '2027-06-21': '夏至', '2027-09-23': '秋分', '2026-12-07': '大雪' });
{ const NEW = ['2020-01-25', '2021-02-12', '2022-02-01', '2023-01-22', '2024-02-10', '2025-01-29', '2026-02-17', '2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11', '2033-01-31', '2034-02-19', '2035-02-08', '2036-01-28', '2037-02-15', '2038-02-04', '2039-01-24', '2040-02-12'], leaps = {}, starts = [];
  for (let k = '2020-01-01'; k < '2041-01-01'; k = D.plus(k, 1)) { const l = D.lunar(k); if (l.month === 1 && l.day === 1 && !l.leap) starts.push(k); if (l.leap) leaps[l.year] = l.month; if (l.day === 1) assert.ok(D.lunar(D.plus(k, -1)).day >= 29); else assert.equal(l.day, D.lunar(D.plus(k, -1)).day + 1, k); }
  assert.deepEqual(starts, NEW, '每年的春節'); assert.deepEqual(leaps, { 2020: 4, 2023: 2, 2025: 6, 2028: 5, 2031: 3, 2033: 11, 2036: 6, 2039: 5 }, '閏月'); }
for (const y of [2026, 2027, 2028]) { const l = Array.from({ length: 366 }, (_, i) => D.plus(y + '-01-01', i)).filter((k) => k.startsWith(y) && D.term(k)); assert.equal(l.length, 24, y + ' 年有 24 個節氣'); }
for (const [k, n, red] of [['2027-02-05', '除夕', true], ['2027-02-06', '春節', true], ['2027-02-08', '初三', true], ['2027-02-20', '元宵', false], ['2026-06-19', '端午', true], ['2026-09-25', '中秋', true], ['2027-05-09', '母親節', false], ['2026-12-25', '聖誕節', false], ['2026-12-23', '十五', false]]) assert.deepEqual([D.almanac(k).day, D.almanac(k).red], [n, red], k);

// ---------- 一句話變成活動 ----------
{ const now = new Date(2026, 11, 23, 10, 0).getTime(), p = (n) => String(n).padStart(2, '0'), show = (t) => { const d = new Date(t); return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }, f = (r) => r.title + '｜' + (r.allDay ? r.day + (r.last !== r.day ? '~' + r.last : '') : show(r.start) + '~' + show(r.end));
  for (const [s, want] of [
    ['星期六下午兩點到四點 看展', '看展｜12-26 14:00~12-26 16:00'], ['1/9-1/11 去日月潭', '去日月潭｜2027-01-09~2027-01-11'], ['1月9日到11日 露營', '露營｜2027-01-09~2027-01-11'], ['下午2-4點 桌遊', '桌遊｜12-30 14:00~12-30 16:00'],
    ['買 3 號電池', '買 3 號電池｜2026-12-30'], ['27號看牙醫', '看牙醫｜2026-12-27'], ['看 12 點的電影', '看 12 點的電影｜12-30 12:00~12-30 13:00'], ['晚上十一點到一點 跨年', '跨年｜12-30 23:00~12-31 01:00'], ['週末去露營', '去露營｜2026-12-26~2026-12-27'],
    ['明早七點 跑步', '跑步｜12-24 07:00~12-24 08:00'], ['2027年1月5日 晚上8點半 直播', '直播｜01-05 20:30~01-05 21:30'], ['九點到十二點 考試', '考試｜12-30 09:00~12-30 12:00'], ['三點 喝咖啡', '喝咖啡｜12-30 15:00~12-30 16:00'], ['下週三晚上七點半 讀書會', '讀書會｜12-30 19:30~12-30 20:30'], ['明天 吃火鍋', '吃火鍋｜2026-12-24'], ['隨便寫寫', '隨便寫寫｜2026-12-30'], ['', '｜2026-12-30'], ['2/30 不存在', '2/30 不存在｜2026-12-30']
  ]) assert.equal(f(D.speak(s, '2026-12-30', now)), want, s);
  for (let i = 0; i < 500; i++) { const s = Array.from({ length: rnd(14) }, () => '12一二十點半日號月/：:-到下午週末六明天的 看'[rnd(29)]).join(''), r = D.speak(s, '2026-12-30', now); assert.ok(D.isKey(r.day) && (r.allDay ? r.last >= r.day : r.end > r.start && r.end - r.start <= 864e5), '亂打的字也不能壞掉：' + s); } }

// ---------- 行事曆檔 ----------
{ const items = [
    { id: '11111111-1111-4111-8111-111111111111', title: '線下聚會；帶 桌遊, 零食，還有很多很多想到就要寫下來不然會忘記的東西', body: '第一行\n第二行\\n不是換行', data: { start: '2027-01-09T06:00:00.000Z', end: '2027-01-09T10:00:00.000Z', place: '台北車站 東三門', remind: [60, 1440, 0] } },
    { id: '22222222-2222-4222-8222-222222222222', title: '日月潭', body: '', data: { allDay: true, start: '2027-01-15', end: '2027-01-17', remind: [-540, 240] } },
    { id: '33333333-3333-4333-8333-333333333333', title: '每週視訊', body: '', data: { start: '2027-01-02T12:00:00.000Z', end: '2027-01-02T13:00:00.000Z', repeat: 'week', stop: '2027-02-28', 'x2027-01-16': 1, tz: 'America/New_York' } },
    { id: '44444444-4444-4444-8444-444444444444', title: '紀念日', body: '', data: { allDay: true, start: '2024-03-07', repeat: 'year', 'x2026-03-07': 1, tz: 'Asia/Taipei' } }], file = I.write(items, '日系同好', Date.parse('2026-12-23T00:00:00Z'));
  for (const line of file.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, '一行太長：' + line); assert.ok(!/[^\r]\n/.test(file) && file.endsWith('END:VCALENDAR\r\n'));
  const back = I.read(file, 'Asia/Taipei').sort((a, b) => items.findIndex((x) => x.title === a.title) - items.findIndex((x) => x.title === b.title)); assert.equal(back.length, 4);
  back.forEach((r, n) => { const x = items[n], d = x.data; assert.deepEqual([r.title, r.body, r.place, r.allDay, r.repeat || null, r.stop || null, r.skip], [x.title, x.body, d.place || '', !!d.allDay, d.repeat || null, d.stop || null, Object.keys(d).filter((k) => /^x\d/.test(k)).map((k) => k.slice(1))]); if (d.allDay) assert.deepEqual([r.start, r.end], [d.start, d.end || d.start]); else assert.deepEqual([r.start, r.end], [Date.parse(d.start), Date.parse(d.end)]); });
  const g = `BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VTIMEZONE\nTZID:Asia/Taipei\nBEGIN:STANDARD\nDTSTART:19700101T000000\nTZOFFSETFROM:+0800\nTZOFFSETTO:+0800\nEND:STANDARD\nEND:VTIMEZONE\nBEGIN:VEVENT\nDTSTART;TZID=Asia/Taipei:20270104T190000\nDTEND;TZID=Asia/Taipei:20270104T203000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6\nEXDATE;TZID=Asia/Taipei:20270106T190000\nUID:abc\nSUMMARY:瑜珈\nLOCATION:健身房\\, 3F\nBEGIN:VALARM\nTRIGGER:-PT30M\nDESCRIPTION:不要拿到我\nEND:VALARM\nEND:VEVENT
BEGIN:VEVENT\nUID:abc\nRECURRENCE-ID;TZID=Asia/Taipei:20270111T190000\nDTSTART;TZID=Asia/Taipei:20270111T200000\nDURATION:PT1H30M\nSUMMARY:瑜珈（延後）\nEND:VEVENT\nBEGIN:VEVENT\nUID:m\nDTSTART;VALUE=DATE:20270105\nDTEND;VALUE=DATE:20270106\nRRULE:FREQ=MONTHLY;BYDAY=1TU\nSUMMARY:每月第一個星期二\nEND:VEVENT\nBEGIN:VEVENT\nUID:c\nSTATUS:CANCELLED\nDTSTART:20270105T000000Z\nSUMMARY:取消的\nEND:VEVENT\nEND:VCALENDAR`;
  const got = I.read(g, 'Asia/Taipei'), on = got.filter((x) => x.title === '瑜珈').flatMap((x) => D.times(ev({ start: iso(x.start), end: iso(x.end), repeat: x.repeat, stop: x.stop, tz: 'Asia/Taipei', ...Object.fromEntries(x.skip.map((k) => ['x' + k, 1])) }), '2027-01-01', '2027-03-01').map((o) => o.on)).sort();
  assert.deepEqual(on, ['2027-01-04', '2027-01-13', '2027-01-18', '2027-01-20'], '一三各一堂、共六堂：拿掉請假的和改時間的'); assert.deepEqual(got.map((x) => x.title).sort(), ['每月第一個星期二', '瑜珈', '瑜珈', '瑜珈（延後）'].sort()); assert.equal(got[0].place, '健身房, 3F'); assert.equal(got.find((x) => x.title.endsWith('）')).end - got.find((x) => x.title.endsWith('）')).start, 54e5); assert.ok(got.find((x) => x.title.startsWith('每月')).why);
  for (const [bad, why] of [['hello', /不是行事曆檔/], ['BEGIN:VCALENDAR\nEND:VCALENDAR', /沒有讀得懂/], ['BEGIN:VCALENDAR' + 'x'.repeat(4e6), /太大/]]) assert.throws(() => I.read(bad), why); }

// ---------- 開票 ----------
{ const poll = (data, more = {}) => ({ state: '', marks: [], data, ...more }), opts = P.choices(poll({ options: ['火鍋', '', '拉麵'], pics: [null, null, 'p'] }), [{ id: 'k', author: 'b', title: '壽司', data: { i: 1, day: '2027-01-09' } }, { id: 'z', author: 'c', title: '重複編號', data: { i: 0 } }, { id: 'y', author: 'c', title: '沒編號', data: {} }]);
  assert.deepEqual(opts.map((o) => [o.i, o.text, o.pic, o.day, o.by]), [[0, '火鍋', null, null, null], [2, '拉麵', 'p', null, null], [1, '壽司', null, '2027-01-09', 'b']]);
  assert.equal(P.pad(['a', 'b']).length, 2); assert.equal(P.pad(['a', 'b'], { open: true }).length, 12); assert.equal(P.pad(['a', 'b'], { rank: true }).length, 144); assert.deepEqual(P.ballot([3, 0, 7], false), { o: [0, 3, 7] }); assert.deepEqual(P.ballot([3, 0, 7], true), { o: [3, 12, 31] }); assert.deepEqual(P.unpack({ o: [3, 12, 31] }, true), [3, 0, 7]); assert.deepEqual(P.unpack(null), []);
  assert.deepEqual([P.box(poll({ show: 'closed' })), P.box(poll({ show: 'closed', secret: true })), P.box(poll({}))], ['late', 'vote', 'vote']); assert.deepEqual([P.over(poll({}), 5), P.over(poll({}, { state: 'done' }), 5), P.over(poll({ until: iso(1000) }), 1000), P.over(poll({ until: iso(1001) }), 1000)], [false, true, true, false]);
  assert.deepEqual([0, 4, 5, 11].map(P.strokes), [[], [4], [5], [5, 5, 1]]); assert.ok(P.upright([{ text: '火鍋' }, { text: 'すき焼き' }]) && !P.upright([{ text: 'BBQ' }]) && !P.upright([{ text: 'ラーメン' }]) && !P.upright([{ text: '一二三四五六七' }]));
  for (let i = 0; i < 400; i++) {   // 不記名的時候伺服器只給每個數字出現幾次，算出來要跟記名的一樣
    const n = 2 + rnd(11), rank = rnd(2) === 0, list = Array.from({ length: n }, (_, k) => ({ i: k, text: 'o' + k })), marks = Array.from({ length: rnd(9) }, (_, p) => { const pool = list.map((o) => o.i), picks = []; for (let k = 1 + rnd(n); k; k--) picks.push(pool.splice(rnd(pool.length), 1)[0]); return { p: 'p' + p, k: 'vote', v: P.ballot(picks, rank) }; }), tally = {}; for (const m of marks) for (const c of m.v.o) tally[c] = (tally[c] || 0) + 1;
    const open = P.count(poll({ rank }, { marks }), list), hush = P.count(poll({ rank, secret: true }, { hush: { vote: { n: marks.length, mine: null, tally } } }), list), slim = (c) => [c.n, c.best, c.rows.map((r) => [r.i, r.votes, r.first, r.score]), c.top.map((r) => r.i)];
    assert.deepEqual(slim(open), slim(hush)); assert.equal(open.rows.reduce((s, r) => s + r.score, 0), marks.reduce((s, m) => s + m.v.o.reduce((a, _, r) => a + (rank ? n - r : 1), 0), 0)); assert.equal(open.rows.reduce((s, r) => s + r.who.length, 0), marks.reduce((s, m) => s + m.v.o.length, 0)); assert.equal(hush.voted, null);
  }
  const c = (votes) => P.count(poll({}, { marks: votes.map((o, p) => ({ p: 'p' + p, k: 'vote', v: { o: [o] } })) }), opts), out = (x, votes) => { const r = P.outcome(poll(x), c(votes)); return [r.is, r.row?.text]; };
  assert.deepEqual([out({}, []), out({ quorum: 3 }, [0, 0]), out({ quorum: 2 }, [0, 0]), out({}, [0, 2]), out({ win: 2 }, [0, 2]), out({ win: 1 }, [0, 2]), out({ win: 2 }, [0, 0, 2])], [['none', undefined], ['few', undefined], ['win', '火鍋'], ['tie', undefined], ['drawn', '拉麵'], ['tie', undefined], ['win', '火鍋']], '抽籤的結果只在真的平手時算數'); assert.equal(P.count(poll({ show: 'closed' }, { hush: { late: { n: 4, mine: null, tally: null } } }), opts).sealed, true); }

// ---------- 問答手冊 ----------
{ const up = (n) => Array.from({ length: n }, (_, p) => ({ p: 'p' + p, k: 'up', v: true, at: 0 })), ask = (id, made, title, data = {}, body = '') => ({ id, made, title, body, data, marks: [], author: 'a' }), rep = (id, parent, made, body, marks = []) => ({ id, parent, made, body, data: {}, marks, author: 'b' });
  const asks = [ask('q3', 3, '分帳都怎麼算', { cat: '錢' }), ask('q1', 1, '平常約在哪裡', { cat: '約吃飯', best: 'r2' }, '每次都有人跑錯'), ask('q2', 2, '新來的先看什麼', { pin: true, cat: '規矩' }), ask('q4', 4, '有人會修相機嗎', { cat: '器材' }), ask('q5', 5, '遲到要講嗎', { cat: '約吃飯' }), ask('q6', 6, '群組照片放哪')], reps = [rep('r1', 'q1', 10, '捷運站', up(3)), rep('r2', 'q1', 11, '公館站 4 號出口，\n上來右手邊的騎樓。\n下雨改在 7-11\nTaipei Main'), rep('r3', 'q1', 12, '老地方', up(3)), rep('r4', 'q3', 5, '一個人先付'), rep('r5', 'q2', 5, '看公告'), rep('r6', 'q5', 6, '要'), rep('r7', 'q6', 7, '相簿'), rep('r8', 'gone', 8, '題目不在了')], by = F.answers(asks, reps);
  assert.deepEqual([...F.numbers(asks)].map(([k, n]) => k + n), ['q11', 'q22', 'q33', 'q44', 'q55', 'q66']); assert.deepEqual(by.get('q1').map((r) => r.id), ['r2', 'r1', 'r3'], '正解、有用、先寫的'); assert.ok(!by.has('gone'));
  assert.deepEqual(F.cats(asks), [['約吃飯', 2], ['規矩', 1], ['錢', 1], ['器材', 1]]); assert.equal(new Set(F.tones(asks).values()).size, 4, '每一類顏色不一樣');
  assert.deepEqual(F.contents(asks, by).map((g) => [g.key, g.rows.map((x) => x.id)]), [['pin', ['q2']], ['open', ['q4']], ['c:約吃飯', ['q1', 'q5']], ['c:錢', ['q3']], ['rest', ['q6']]]); assert.deepEqual(F.contents(asks.slice(5), by).map((g) => g.title), ['目錄']);
  assert.deepEqual(F.search(asks, by, '公館 騎樓').map((r) => r.x.id), ['q1']); assert.deepEqual(F.search(asks, by, '約').map((r) => r.x.id), ['q1', 'q5'], '題目有的排前面，分類也找得到'); assert.deepEqual(F.search(asks, by, 'ＴＡＩＰＥＩ').map((r) => r.x.id), ['q1']); assert.deepEqual([F.search(asks, by, '  '), F.search(asks, by, '公館 火星')], [[], []]); assert.ok(F.search(asks, by, '下雨')[0].text.startsWith('…') && F.search(asks, by, '下雨')[0].text.includes('下雨'));
  assert.equal(F.flow('一、先講。\n二、出處\r\n\n three\nfour  five '), '一、先講。二、出處three four five'); for (const [t, w] of [['公館站 公館', ['公館']], ['AbcABC', ['abc', 'bc']], ['沒有', ['有沒']], ['', ['x']]]) assert.equal(F.marked(t, w).map((p) => p.t).join(''), t); assert.deepEqual(F.marked('公館站', ['公館']), [{ t: '公館', on: true }, { t: '站' }]);
  const book = F.print('日系同好', asks, by, () => '阿落'); assert.ok(book.startsWith('日系同好 問答手冊\n\n【先看這些】\n2. 新來的先看什麼') && book.includes('正解：公館站 4 號出口') && book.includes('（還沒有人答）') && !book.includes('題目不在了')); }

// ---------- 表單存檔：只送自己改過的，撞到同一欄才問 ----------
{ const was = { id: 'x', title: '看展', body: '', due: 5, state: '', data: { place: '北美館', start: 'a', who: ['p1'] } }, form = (o, d) => ({ title: '看展', body: '', due: 5, state: '', ...o, data: { place: '北美館', start: 'a', who: ['p1'], end: null, ...d } }), now = (o, d) => ({ ...was, ...o, data: { ...was.data, ...d } });
  assert.deepEqual(M.edits(was, form()), {}, '沒改就不送'); assert.deepEqual(M.edits(was, form({ title: '看雷諾瓦' }, { place: null, end: 'b' })), { title: '看雷諾瓦', data: { place: null, end: 'b' } });
  const p = M.edits(was, form({ title: '看雷諾瓦' }, { place: '故宮' })); assert.equal(M.clash(was, now({ body: '帶水' }, { start: 'b' }), p), false, '別人改別的'); assert.equal(M.clash(was, now({ title: '看雷諾瓦' }), p), false, '改成一樣的'); assert.equal(M.clash(was, now({ title: '看畢卡索' }), p), true); assert.equal(M.clash(was, now({}, { place: '華山' }), p), true); assert.equal(M.clash(was, now({}, { place: undefined }), p), true, '別人拿掉的也算改');
  // 存的那一下：asks 是問了幾次，sent 是送出去的
  const run = async (at, patch, w, bump) => { let asks = 0; const sent = [], app = { store: { get: () => at, save: async (id, q, o) => { if (bump && !sent.length) { sent.push('撞到'); throw Object.assign(new Error(), { code: 'CONFLICT', item: bump }); } sent.push(o?.force ? { ...q, force: true } : q); } }, stage: { choose: async () => { asks++; return w; } } }; return [await M.keep(app, was, patch, (n) => n.title), asks, sent]; };
  assert.deepEqual(await run(was, form()), [true, 0, []]); assert.deepEqual(await run(now({ body: '帶水' }), form({ title: '改' })), [true, 0, [{ title: '改' }]]);
  assert.deepEqual(await run(now({ title: '別的' }), form({ title: '改' }), 'mine'), [true, 1, [{ title: '改', force: true }]]); assert.deepEqual(await run(now({ title: '別的' }), form({ title: '改' }), 'theirs'), [true, 1, []]); assert.deepEqual(await run(now({ title: '別的' }), form({ title: '改' }), null), [false, 1, []], '按掉就留在表單');
  assert.deepEqual(await run(was, form({ title: '改' }), 'mine', now({ title: '別的' })), [true, 1, ['撞到', { title: '改', force: true }]], '送出去才撞到也一樣'); }
assert.ok(M.same({ y: 1, x: [{ b: 2, a: 1 }], n: undefined }, { x: [{ a: 1, b: 2 }], y: 1 }), '資料庫把欄位重排過還是同一份'); assert.ok(!M.same({ a: 1, b: 2 }, { a: 2, b: 1 }) && !M.same([1, 2], [2, 1]) && M.same(undefined, null), '內容不同、順序不同的清單不算一樣');
console.log('✓ 日期、重複、農曆節氣、一句話變活動、行事曆檔、開票、手冊的目錄與搜尋、表單存檔（' + zone + '）');

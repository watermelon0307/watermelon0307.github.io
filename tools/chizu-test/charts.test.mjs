// 圖表測試。上半是純計算（跟 d3、Python、手算的對照值比），下半開瀏覽器看畫面、操作、匯出。
// 對照值的來源都寫在旁邊；換算法或調色時，要改的是程式，不是對照值。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser, overflow } from './browser.mjs';
import { shortNumber, fullNumber, percent, duration, toNumber, shares, makeFormat, withUnit } from '../../chizu/charts/format.mjs';
import { toWall, readDates, isoDate, addUnit, floorUnit, dateTicks, longDate, DAY } from '../../chizu/charts/time.mjs';
import { valueAxis, linePath, areaPath, stack, trend, decimate, segments, ringSlice, extent } from '../../chizu/charts/scale.mjs';
import { cartesian, groupRows, items, foldSeries } from '../../chizu/charts/data.mjs';
import { squarify } from '../../chizu/charts/treemap.mjs';
import { foldItems } from '../../chizu/charts/donut.mjs';
import { calendarRows, calendarData, levels } from '../../chizu/charts/heatmap.mjs';
import { funnelSteps } from '../../chizu/charts/funnel.mjs';
import { gaugeBands } from '../../chizu/charts/gauge.mjs';
import { compare } from '../../chizu/charts/stat.mjs';
import { sankeyGraph, sankeyLayout } from '../../chizu/charts/sankey-layout.mjs';
import { dayPlan, minuteOf, joined, stateOf } from '../../chizu/charts/wheel-day.mjs';
import { PALETTE, SLOTS, MUTE, rotate, startSlot, parseColor, orderedRamp, heatRamp, inkOn, readable, contrast } from '../../chizu/charts/color.mjs';
import { wrapText, fitText, textWidth } from '../../chizu/charts/measure.mjs';
import { autoChart, CHART_TYPES, histogram, readFields } from '../../chizu/charts/suggest.mjs';

const near = (a, b, slack = 0.02) => Math.abs(a - b) <= slack;
// 每次都一樣的亂數：出錯時重跑會看到同一組資料
const random = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const dayOf = (i, from = '2026-03-01') => new Date(Date.parse(from + 'T00:00Z') + i * DAY).toISOString().slice(0, 10);

/* ==================== 數字與日期 ==================== */

test('數字寫法：萬、億、負數、進位、百分比、時間長度', () => {
  const table = [
    [shortNumber(0), '0'], [shortNumber(7), '7'], [shortNumber(9999), '9,999'], [shortNumber(12000), '1.2 萬'], [shortNumber(12345), '1.2 萬'], [shortNumber(100000), '10 萬'], [shortNumber(9999.6), '1 萬'],
    [shortNumber(99999999), '1 億'], [shortNumber(123456789), '1.2 億'], [shortNumber(-23000), '−2.3 萬'], [shortNumber(3.14159), '3.14'], [shortNumber(0.0042), '0.0042'], [shortNumber(null), '—'], [shortNumber(NaN), '—'],
    [fullNumber(1234567), '1,234,567'], [fullNumber(-0.5), '−0.5'], [fullNumber(1234.567, 2), '1,234.57'], [fullNumber(-0.0000001, 2), '0'],
    [percent(0.256), '26%'], [percent(0.034), '3.4%'], [percent(1), '100%'], [percent(0.0004), '<0.1%'], [percent(-0.12), '−12%'], [percent(0.1234, 1), '12.3%'],
    [duration(45), '45 分'], [duration(60), '1 小時'], [duration(125), '2 小時 5 分'], [duration(90, true), '1.5 小時'], [duration(-30), '−30 分'], [duration(6015), '100 小時 15 分'],
    [withUnit('1.2 萬', '元'), '1.2 萬元'], [withUnit('320', '元'), '320 元'], [withUnit('38', '%'), '38%'], [withUnit('1,000', 'NT$'), 'NT$1,000'], [withUnit('−1,000', 'NT$'), '−NT$1,000']
  ];
  for (const [got, want] of table) assert.equal(got, want);
  const money = makeFormat('money'), pct = makeFormat('percent');
  assert.equal(money.value(-1234), '−NT$1,234'); assert.equal(money.short(52000), 'NT$5.2 萬'); assert.equal(pct.value(0.5), '50%'); assert.equal(makeFormat({ type: 'money', currency: 'USD' }).value(9.5), 'US$9.5');
  // 一條軸只用一種量級與單位，不會有的寫「8,000」有的寫「1.2 萬」；單位交給畫軸的人寫一次
  const axis = (ticks, format, unit) => { const text = makeFormat(format, unit).axis(ticks); return [...ticks.map(text), text.unit]; };
  assert.deepEqual(axis([0, 4000, 8000, 12000], undefined, '元'), ['0', '0.4 萬', '0.8 萬', '1.2 萬', '元']);
  assert.deepEqual(axis([0, 60, 120, 180], 'duration'), ['0', '1', '2', '3', '小時']); assert.deepEqual(axis([0, 30, 60, 90], 'duration'), ['0', '0.5', '1', '1.5', '小時']);
  assert.deepEqual(axis([0, 20, 40, 60], 'duration'), ['0', '20', '40', '60', '分']); assert.deepEqual(axis([0, 10, 20], 'duration'), ['0', '10', '20', '分']);
  assert.deepEqual(axis([-20000, 0, 20000], 'money'), ['−2 萬', '0', '2 萬', 'NT$']); assert.deepEqual(axis([0, 0.5, 1], 'percent'), ['0%', '50%', '100%', '']);
});

test('看得懂試算表貼過來的數字', () => {
  const table = [['1,200', 1200], ['NT$ 300', 300], ['１，２３４', 1234], ['1.2萬', 12000], ['3 億', 3e8], ['(450)', -450], ['−12', -12], ['35%', 35], ['1.5k', 1500], ['$1,234.50', 1234.5], ['12 小時', 12], ['', null], ['abc', null], ['1,2', null], ['2026-12-24', null], [null, null], [true, 1], [Infinity, null]];
  for (const [input, want] of table) assert.equal(toNumber(input), want, String(input));
});

test('占比四捨五入後剛好 100', () => {
  const r = random(7);
  for (let k = 0; k < 500; k++) {
    const v = Array.from({ length: 1 + Math.floor(r() * 12) }, () => r() ** 3 * 1000), total = v.reduce((a, b) => a + b, 0), s = shares(v);
    assert.equal(s.reduce((a, b) => a + b, 0), 100);
    s.forEach((x, i) => assert.ok(Math.abs(x - (v[i] / total) * 100) < 1));
  }
  assert.deepEqual(shares([1, 1, 1]), [34, 33, 33]); assert.deepEqual(shares([0, 0]), [0, 0]);
});

test('日期：ISO 週對 Python fromisocalendar，不存在的日子不接受', () => {
  const weeks = { '2015-W53': '2015-12-28', '2020-W53': '2020-12-28', '2021-W01': '2021-01-04', '2024-W01': '2024-01-01', '2025-W1': '2024-12-30', '2026-W01': '2025-12-29', '2026W52': '2026-12-21', '2027-W01': '2027-01-04' };
  for (const [w, d] of Object.entries(weeks)) assert.equal(isoDate(toWall(w).t), d, w);
  for (const [s, d, grain] of [['2026/12/24', '2026-12-24', 'day'], ['2026年12月24日', '2026-12-24', 'day'], ['2026-12', '2026-12-01', 'month'], ['2026-Q4', '2026-10-01', 'quarter'], ['2026 第三季', '2026-07-01', 'quarter'], ['2026', '2026-01-01', 'year'], ['2026-12-24T09:30', '2026-12-24', 'minute']]) { const w = toWall(s); assert.equal(isoDate(w.t), d, s); assert.equal(w.grain, grain, s); }
  for (const bad of ['2026-02-30', '2026-13-01', '2026-13', '12/24', '你好', '', null, '25:00', '2026-12-24T09:75']) assert.equal(toWall(bad), null, String(bad));
  assert.equal(readDates(['2026-12-24', '不知道']), null); assert.equal(readDates(['2026-12', '2026-12-24']).grain, 'day');
  assert.equal(isoDate(addUnit(Date.UTC(2024, 0, 31), 'month', 1)), '2024-02-29'); assert.equal(isoDate(addUnit(Date.UTC(2024, 1, 29), 'year', 1)), '2025-02-28');
  assert.equal(isoDate(floorUnit(Date.UTC(2026, 11, 24), 'week')), '2026-12-21'); assert.equal(isoDate(floorUnit(Date.UTC(2026, 11, 24), 'week', 1, 7)), '2026-12-20');
  assert.equal(longDate(Date.UTC(2026, 11, 24), 'day'), '2026年12月24日 週四');
});

test('日期刻度：任何範圍都不相撞、照順序、落在範圍內', () => {
  const r = random(21), width = (t) => textWidth(t, 13);
  for (let k = 0; k < 400; k++) {
    const grain = ['minute', 'day', 'month', 'year'][Math.floor(r() * 4)], span = r() ** 3 * { minute: 20, day: 3000, month: 9000, year: 40000 }[grain] * DAY, min = Date.UTC(2000 + Math.floor(r() * 30), Math.floor(r() * 12), 1 + Math.floor(r() * 28)), W = 240 + r() * 900;
    const place = (t) => (span ? ((t - min) / span) * W : W / 2), { ticks } = dateTicks({ min, max: min + span, grain, place, width, count: 8, left: 0, right: W });
    let edge = -Infinity;
    for (const q of ticks) { const w = width(q.text), x = Math.max(w / 2, Math.min(W - w / 2, place(q.t))); assert.ok(x - w / 2 > edge, `${q.text} 撞到前一個`); assert.ok(q.t >= min && q.t <= min + span); edge = x + w / 2; }
    assert.ok(ticks.length <= 8);
  }
  const year = dateTicks({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2026, 11, 31), grain: 'day', place: (t) => ((t - Date.UTC(2026, 0, 1)) / (365 * DAY)) * 900, width, count: 12, left: 0, right: 900 });
  assert.equal(year.unit, 'month'); assert.equal(year.ticks[0].text, '1月');
});

/* ==================== 座標數學 ==================== */

test('數值軸：包住資料、等距、整齊、不多不少', () => {
  const r = random(3);
  for (let k = 0; k < 2000; k++) {
    const mag = 10 ** Math.floor(r() * 12 - 3), v = Array.from({ length: 1 + Math.floor(r() * 9) }, () => (r() - (k % 3 ? 0 : 0.5)) * mag), count = 3 + (k % 3), a = valueAxis(v, { count, zero: k % 2 === 0 }), [lo, hi] = extent(v);
    assert.ok(a.min <= lo + 1e-9 * mag && a.max >= hi - 1e-9 * mag, '要包住資料');
    assert.ok(a.ticks.length >= 2 && a.ticks.length <= count + 3, `${a.ticks.length} 格`);
    a.ticks.slice(1).forEach((t, i) => assert.ok(Math.abs(t - a.ticks[i] - a.step) < a.step * 1e-6, '要等距'));
    const lead = a.step / 10 ** Math.floor(Math.log10(a.step) + 1e-9);
    assert.ok([1, 2, 2.5, 5, 10].some((x) => Math.abs(lead - x) < 1e-6), `間距 ${a.step} 不整齊`);
    if (k % 2 === 0) assert.ok(a.min <= 0 && a.max >= 0, '長條一定要有 0');
    a.ticks.forEach((t) => assert.ok(String(t).length < 16, `${t} 有浮點尾巴`));
  }
  assert.deepEqual(valueAxis([0, 78000], { count: 4, zero: true }).ticks, [0, 20000, 40000, 60000, 80000]);
  assert.deepEqual(valueAxis([0, 210], { count: 4, zero: true, minutes: true }).ticks, [0, 60, 120, 180, 240]);
  assert.ok(valueAxis([64.8, 66.4]).min > 60, '體重這種小變化不從 0 開始'); assert.equal(valueAxis([200, 900]).min, 0);
  assert.ok(valueAxis([5, 5, 5]).min < 5 && valueAxis([5, 5, 5]).max > 5); assert.deepEqual(valueAxis([], { zero: true }).min, 0);
  assert.deepEqual(valueAxis([0, 2], { count: 4, zero: true, integer: true }).ticks, [0, 1, 2]);
});

const nums = (d) => d.match(/-?\d+(?:\.\d+)?/g).map(Number);
test('平滑曲線：和 d3 curveMonotoneX 一樣，而且不會衝過資料', () => {
  const pts = [[0, 80], [12, 20], [31, 22], [40, 95], [64, 95], [70, 10], [100, 50]];
  // d3-shape 3.2：line().curve(curveMonotoneX)(pts)
  const ref = nums('M0,80C4,50,8,20,12,20C18.333,20,24.667,20.667,31,22C34,22.632,37,95,40,95C48,95,56,95,64,95C66,95,68,10,70,10C80,10,90,30,100,50'), mine = nums(linePath(pts));
  assert.equal(mine.length, ref.length); mine.forEach((v, i) => assert.ok(near(v, ref[i]), `第 ${i} 個數 ${v}，d3 是 ${ref[i]}`));
  const r = random(5);
  for (let k = 0; k < 200; k++) {
    const p = Array.from({ length: 12 }, (_, i) => [i * 10 + r() * 6, r() * 100]), n = nums(linePath(p));
    for (let i = 0, at = 2; i < p.length - 1; i++, at += 6) for (let t = 0.1; t < 1; t += 0.2) { const y = (1 - t) ** 3 * p[i][1] + 3 * (1 - t) ** 2 * t * n[at + 1] + 3 * (1 - t) * t * t * n[at + 3] + t ** 3 * p[i + 1][1]; assert.ok(y > Math.min(p[i][1], p[i + 1][1]) - 0.05 && y < Math.max(p[i][1], p[i + 1][1]) + 0.05, '畫出了沒發生過的高低點'); }
  }
});

test('缺值會斷開，connect 才連過去；單獨一點不會不見', () => {
  const p = [[0, 1], [1, 2], [2, null], [3, 4], [4, 5], [5, null], [6, 7]];
  assert.deepEqual(segments(p).map((s) => s.length), [2, 2, 1]); assert.equal(segments(p, true)[0].length, 5);
  assert.equal(linePath(p).match(/M/g).length, 2); assert.equal(linePath(p, { connect: true }).match(/M/g).length, 1); assert.equal(areaPath(p, 10).match(/Z/g).length, 2);
});

test('堆疊：正負分開累加，和 d3 stackOffsetDiverging 一樣', () => {
  // d3-shape 3.2：stack().keys(['a','b','c']).offset(stackOffsetDiverging)；d3 把負的寫成 [下, 上]，這裡是 [起點, 終點]
  const ref = [[[0, 3], [-4, 0], [0, 0]], [[-2, 0], [0, 1], [0, 6]], [[3, 8], [-5, -4], [6, 8.5]]];
  const mine = stack([[3, -4, 0], [-2, 1, 6], [5, -1, 2.5]], 3).map((s) => s.map((q) => [Math.min(...q), Math.max(...q)]));
  assert.deepEqual(mine, ref);
  const pct = stack([[1, 0], [3, 0]], 2, true); assert.deepEqual(pct.map((s) => s[0]), [[0, 0.25], [0.25, 1]]); assert.deepEqual(pct.map((s) => s[1]), [[0, 0], [0, 0]]);
});

test('趨勢線：Anscombe 四重奏（公開的教科書數字）', () => {
  const x = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], sets = [[8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68], [9.14, 8.14, 8.74, 8.77, 9.26, 8.1, 6.13, 3.1, 9.13, 7.26, 4.74], [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]];
  for (const y of sets) { const t = trend(x.map((v, i) => [v, y[i]])); assert.ok(near(t.slope, 0.5, 0.001) && near(t.intercept, 3, 0.01) && near(t.r2, 0.666, 0.002), JSON.stringify(t)); }
  assert.equal(trend([[1, 1], [1, 2], [1, 3]]), null); assert.equal(trend([[1, 1], [2, 2]]), null);
});

test('資料點比像素多時：尖峰不會被抽掉', () => {
  const p = Array.from({ length: 20000 }, (_, i) => [(i / 20000) * 600, 50 + Math.sin(i / 90) * 10]); p[7777][1] = -400; p[15001][1] = 900;
  const d = decimate(p, 600); assert.ok(d.length <= 2400); assert.deepEqual(extent(d.map((q) => q[1])), [-400, 900]); d.slice(1).forEach((q, i) => assert.ok(q[0] >= d[i][0]));
});

test('矩形樹圖：和 d3-hierarchy 的 squarify 一樣，面積正確、不重疊', () => {
  // d3-hierarchy 3.1：treemap().tile(treemapSquarify).size([400, 250])，每格 [x, y, 寬, 高]
  const v = [14500, 8420, 1890, 1240, 960, 450, 380, 120], ref = [[0, 0, 207.439, 250], [207.439, 0, 192.561, 156.389], [207.439, 156.389, 119.586, 56.525], [207.439, 212.915, 119.586, 37.085], [327.026, 156.389, 49.685, 69.105], [376.71, 156.389, 23.29, 69.105], [327.026, 225.495, 55.461, 24.505], [382.486, 225.495, 17.514, 24.505]];
  squarify(v, 0, 0, 400, 250).forEach((q, i) => q.forEach((n, j) => assert.ok(near(n, ref[i][j], 0.01), `第 ${i} 格`)));
  const r = random(11);
  for (let k = 0; k < 120; k++) {
    const a = Array.from({ length: 1 + Math.floor(r() * 25) }, () => r() ** 3 * 1000).sort((p, q) => q - p), total = a.reduce((p, q) => p + q, 0), W = 100 + r() * 900, H = 100 + r() * 500, boxes = squarify(a, 0, 0, W, H);
    boxes.forEach(([x, y, w, h], i) => { assert.ok(near(w * h, (a[i] / total) * W * H, 0.5)); assert.ok(x >= -1e-3 && y >= -1e-3 && x + w <= W + 1e-3 && y + h <= H + 1e-3, '超出圖面'); });
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const p = boxes[i], q = boxes[j]; assert.ok(Math.min(p[0] + p[2], q[0] + q[2]) - Math.max(p[0], q[0]) < 1e-3 || Math.min(p[1] + p[3], q[1] + q[3]) - Math.max(p[1], q[1]) < 1e-3, '疊在一起'); }
  }
  assert.deepEqual(squarify([5, 0], 0, 0, 10, 10)[1].slice(2), [0, 0]);
});

test('流向圖排版：不重疊、不超出、進出守恆、繞圈會拆開', () => {
  const r = random(17);
  for (let k = 0; k < 80; k++) {
    const layers = 2 + Math.floor(r() * 3), cols = Array.from({ length: layers }, (_, i) => Array.from({ length: 1 + Math.floor(r() * 6) }, (_, j) => `${i}-${j}`)), links = [];
    cols.slice(1).forEach((c, i) => c.forEach((to) => cols[i].forEach((from) => { if (r() < 0.6) links.push({ from, to, value: 1 + r() * 50 }); })));
    if (!links.length) continue;
    const out = sankeyLayout(sankeyGraph(links), { W: 600, H: 320, pad: 12 });
    for (const n of out.nodes) assert.ok(n.y >= -0.01 && n.y + n.h <= 320.01 && n.x >= 0 && n.x + n.w <= 600.01, '超出圖面');
    for (const col of out.cols) { const c = [...col].sort((a, b) => a.y - b.y); c.slice(1).forEach((n, i) => assert.ok(n.y >= c[i].y + c[i].h - 0.01, '同一欄疊在一起')); }
    for (const l of out.links) assert.ok(l.from.x + l.from.w <= l.to.x + 0.01, '要往右流');
    // 流進來和流出去的線都要剛好落在節點的高度裡，粗細跟著數值走
    for (const l of out.links) { assert.ok(near(l.h, l.value * out.scale, 1e-6)); assert.ok(l.y0 >= l.from.y - 0.01 && l.y0 + l.h <= l.from.y + l.from.h + 0.01 && l.y1 >= l.to.y - 0.01 && l.y1 + l.h <= l.to.y + l.to.h + 0.01, '線跑到節點外面'); }
  }
  const g = sankeyGraph([{ from: '甲', to: '乙', value: 5 }, { from: '乙', to: '甲', value: 2 }, { from: '乙', to: '丙', value: 4 }, { from: '丙', to: '丙', value: 1 }]);
  assert.equal(g.links.length, 2, '繞回去的和自己流向自己的都不畫');
});

test('圓環的一片：角度換算、整圈、很薄的片不會翻過來', () => {
  assert.match(ringSlice(50, 50, 20, 40, 0, Math.PI / 2), /^M50,10|^M50/); assert.equal(ringSlice(50, 50, 20, 40, 1, 1), '');
  assert.ok(ringSlice(50, 50, 20, 40, 0, Math.PI * 2).match(/A/g).length === 4); assert.doesNotMatch(ringSlice(50, 50, 20, 40, 1, 1.002, { gap: 3, corner: 4 }), /NaN/);
});

/* ==================== 資料整理 ==================== */

test('各種寫法的資料都整理成同一種樣子', () => {
  const same = (p) => { const c = cartesian(p); return [c.kind, c.series.map((s) => [s.name, s.values])]; };
  const want = ['time', [['收入', [100, 120]], ['支出', [80, null]]]];
  assert.deepEqual(same({ data: [{ date: '2026-01', 收入: 100, 支出: 80 }, { date: '2026-02', 收入: '120', 支出: '' }] }), want);
  assert.deepEqual(same({ data: [['月份', '收入', '支出'], ['2026-01', 100, 80], ['2026-02', 120, null]] }), want);
  assert.deepEqual(same({ data: { labels: ['2026-01', '2026-02'], series: [{ name: '收入', values: [100, 120] }, { name: '支出', values: [80] }] } }), want);
  assert.deepEqual(same({ data: [{ m: '2026-01', a: 100, b: 80 }, { m: '2026-02', a: 120, b: null }], x: (r) => r.m, series: [{ key: 'a', name: '收入' }, { key: (r) => r.b, name: '支出' }] }), want);
  assert.deepEqual(same({ data: { 房租: 14500, 吃飯: 8420 } }), ['category', [['數值', [14500, 8420]]]]);
  assert.deepEqual(same({ data: [3, 5, 8] }), ['category', [['數值', [3, 5, 8]]]]);
  assert.deepEqual(same({ data: [] }), ['category', []]);
});

test('同一天好幾筆會合併並寫明；沒日期的不會被偷偷塞進去；順序錯的會排好', () => {
  const c = cartesian({ data: [{ date: '2026-12-03', v: 5 }, { date: '2026-12-01', v: 1 }, { date: '2026-12-01', v: 2 }, { date: '', v: 99 }] });
  assert.deepEqual(c.series[0].values, [3, 5]); assert.match(c.note, /1 筆沒有/); assert.match(c.note, /同一天有好幾筆，顯示合計/); assert.equal(c.rows[0].length, 2);
  assert.deepEqual(cartesian({ data: [{ date: '2026-12-01', v: 1 }, { date: '2026-12-01', v: 2 }], agg: 'avg' }).series[0].values, [1.5]);
  const gaps = cartesian({ data: [{ date: '2026-12-01', v: 1 }, { date: '2026-12-04', v: 2 }], every: 'day' }); assert.deepEqual(gaps.series[0].values, [1, null, null, 2]);
  assert.equal(cartesian({ data: [{ date: '2026-12-01', v: 1 }, { date: '2026-12-02', v: 2 }], xType: 'category' }).kind, 'category');
});

test('圖塊、分組、併成其他：總和不變', () => {
  const l = items({ data: [{ name: '書', value: 3 }, { name: '書', value: '4' }, { name: '壞的', value: 'x' }, { name: '負的', value: -2 }, { name: '', value: 1 }] });
  assert.deepEqual(l.list.map((d) => [d.name, d.value]), [['書', 7], ['沒有名稱', 1]]); assert.match(l.note, /2 筆/);
  const many = Array.from({ length: 9 }, (_, i) => ({ id: String(i), name: 'n' + i, value: 10 - i })), f = foldItems(many, 6);
  assert.equal(f.length, 6); assert.equal(f.reduce((a, b) => a + b.value, 0), many.reduce((a, b) => a + b.value, 0)); assert.deepEqual([f[5].name, f[5].folded.length], ['其他', 4]); assert.equal(foldItems(many.slice(0, 6), 6).length, 6);
  const rows = [{ d: '2026-12-01', 類: '吃', 錢: 100 }, { d: '2026-12-30', 類: '吃', 錢: 50 }, { d: '2027-01-02', 類: '行', 錢: 30 }, { d: null, 類: '行', 錢: 9 }];
  const g = groupRows(rows, { x: 'd', y: '錢', split: '類', bucket: 'month' }); assert.deepEqual(g.data, [{ x: '2026-12', 吃: 150, 行: 0 }, { x: '2027-01', 吃: 0, 行: 30 }]); assert.match(g.note, /1 筆沒有日期/);
  assert.deepEqual(groupRows([{ t: ['a', 'b'] }, { t: ['a'] }, { t: [] }], { x: 't' }).data, [{ x: 'a', 數值: 2 }, { x: 'b', 數值: 1 }, { x: '沒有填', 數值: 1 }]);
  const lim = groupRows(Array.from({ length: 10 }, (_, i) => ({ k: 'k' + i, v: i + 1 })), { x: 'k', y: 'v', limit: 4 }); assert.equal(lim.data.length, 4); assert.equal(lim.data.reduce((a, r) => a + r['數值'], 0), 55);
  const s = foldSeries(Array.from({ length: 12 }, (_, i) => ({ id: String(i), name: 's' + i, slot: i < 8 ? i : -1, values: [i, 1] }))); assert.equal(s.length, 8); assert.equal(s.reduce((a, q) => a + q.values[0], 0), 66); assert.deepEqual(s.slice(0, 7).map((q) => q.slot), [0, 1, 2, 3, 4, 5, 6]);
});

test('日曆熱圖：填 0 的日子不算有紀錄；有正有負的資料每天都算', () => {
  const make = (list) => { const d = calendarData({ data: list.map((value, i) => ({ date: `2026-12-0${i + 1}`, value })), today: '2026-12-23' }); return [d.count, d.streak]; };
  assert.deepEqual(make([5, 0, 3, 4, 0]), [3, 2]); assert.deepEqual(make([1, -1, 0, 2]), [4, 4]);
});
test('日曆熱力圖：每一天剛好出現一次，位置和星期對得上', () => {
  for (const [from, to, W, start] of [['2026-01-01', '2026-12-31', 300, 1], ['2024-01-01', '2024-12-31', 800, 7], ['2025-11-20', '2026-02-10', 1200, 1], ['2026-12-23', '2026-12-23', 320, 1]]) {
    const a = Date.parse(from), b = Date.parse(to), { rows, pitch } = calendarRows(a, b, W, { weekStart: start, min: 9 });
    let days = 0;
    rows.forEach((r, i) => { days += (r.to - r.from) / DAY + 1; assert.ok(r.weeks * pitch <= W + 1, '一列放不下'); if (i) assert.ok(r.from > rows[i - 1].to); assert.equal(new Date(r.start).getUTCDay(), start % 7, '每一欄從一週的第一天開始'); });
    assert.equal(days, (b - a) / DAY + 1, `${from}–${to}`);
  }
  // 階數從 0 算；數字越大，階數不會變小，最大的在最後一階
  const v = levels([0, 1, 5, 9, 40, 100]); assert.equal(v.of(100), v.n - 1); for (let i = 1; i < 100; i++) assert.ok(v.of(i) <= v.of(i + 1));
  assert.deepEqual([10, 30, 45, 61].map(levels([1, 50], { thresholds: [0, 30, 60] }).of), [0, 0, 1, 2]); assert.deepEqual([1, 2, 3].map(levels([1, 2, 3]).of), [0, 1, 2]);
});

test('漏斗、儀表分段、數字磚的比較', () => {
  const f = funnelSteps([{ name: 'a', value: 200 }, { name: 'b', value: 50 }, { name: 'c', value: 40 }]); assert.deepEqual(f.steps.map((s) => s.keep), [null, 0.25, 0.8]); assert.deepEqual(f.steps.map((s) => s.whole), [1, 0.25, 0.2]); assert.equal(f.worst.name, 'b');
  const b = gaugeBands([{ to: 4, label: 'a' }, { to: 20, label: 'b' }], 0, 12); assert.equal(b[0].from, 0); assert.equal(b[b.length - 1].to, 12, '超出範圍的收在邊界');
  const num = makeFormat(), up = compare({ value: 120, previous: 100 }, num); assert.equal(up.dir, 'up'); assert.equal(up.tone, 'ok'); assert.match(up.text, /20%/);
  assert.equal(compare({ value: 120, previous: 100, good: 'down' }, num).tone, 'bad'); assert.equal(compare({ value: 120, previous: 100, good: '' }, num).tone, ''); assert.equal(compare({ value: 5 }, num), null);
  assert.doesNotMatch(compare({ value: 5, previous: 0 }, num).text, /Infinity|NaN/); assert.equal(compare({ value: 5, previous: 5 }, num).dir, 'same');
});

test('字太長：換行與截短不會超寬、也不會掉字', () => {
  const w = (t) => textWidth(t, 13);
  for (const t of ['Google Workspace Business Plus', '線上訂閱與雲端空間（含備份）', '「不知道分到哪」的雜支', 'Supercalifragilisticexpialidocious', '🍜 宵夜', 'A']) for (const max of [28, 40, 66, 120]) {
    const lines = wrapText(t, max, w, 2); assert.ok(lines.length <= 2); lines.forEach((l) => assert.ok(w(l) <= max + 0.5 || [...l].length <= 2, `「${l}」超過 ${max}`));
    if (!lines.some((l) => l.includes('…'))) assert.equal(lines.join('').replace(/\s/g, ''), t.replace(/\s/g, ''));
    assert.ok(!/[\uD800-\uDBFF]$/.test(fitText(t, max, w).replace('…', '')), '表情符號被切成兩半');
  }
});

/* ==================== 一天 24 小時 ==================== */

test('一天的行程：空檔與疊層用逐分鐘的笨方法對照', () => {
  for (const [v, want] of [['09:05', 545], ['9:05', 545], ['24:00', 1440], ['00:00', 0], [600, 600], ['2026-12-23T14:30', 870], ['2026-12-23', null], ['25:00', null], ['', null], ['下午', null]]) assert.equal(minuteOf(v), want, String(v));
  const r = random(99), hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  for (let k = 0; k < 150; k++) {
    const list = Array.from({ length: Math.floor(r() * 12) }, (_, id) => { const s = Math.floor(r() * 1440), l = Math.floor(r() * 300); return { id, start: hhmm(s), end: l ? hhmm((s + l) % 1440) : undefined, title: 't' }; }), sleep = k % 2 ? { start: '23:30', end: '07:00' } : undefined, p = dayPlan(list, sleep);
    const min = (t) => +t.slice(0, 2) * 60 + +t.slice(3), busy = Array(1440).fill(''), who = Array.from({ length: 1440 }, () => []);
    if (sleep) for (let m = 1410; m < 1440 + 420; m++) busy[m % 1440] = 'rest';
    list.forEach((e) => { if (!e.end) return; for (let m = min(e.start), n = (min(e.end) - m + 1440) % 1440; n > 0; n--, m++) { busy[m % 1440] = 'use'; who[m % 1440].push(String(e.id)); } });
    const mine = Array(1440).fill('use'); p.free.forEach((f) => { for (let m = f.start; m < f.start + f.len; m++) mine[m] = ''; }); p.rest.forEach((f) => { for (let m = f.start; m < f.start + f.len; m++) mine[m] = 'rest'; });
    assert.deepEqual(mine, busy);
    const lane = new Map(p.slices.map((s) => [s.id, s]));
    who.forEach((ids) => { const l = ids.map((i) => lane.get(i)); assert.equal(new Set(l.map((s) => s.lane)).size, l.length, '同一時刻的兩件在同一層'); assert.ok(new Set(l.map((s) => s.lanes)).size <= 1); });
  }
  assert.deepEqual(joined([{ start: 0, len: 60 }, { start: 600, len: 30 }, { start: 1400, len: 40 }]), [{ start: 600, len: 30 }, { start: 1400, len: 100 }]);
  const one = (now, done) => stateOf({ item: { done }, start: 540, len: 60 }, now); assert.deepEqual([one(500), one(560), one(700), one(700, true), one(null)], ['next', 'now', 'past', 'done', 'next']);
  assert.equal(stateOf({ item: {}, start: 1380, len: 120 }, 30), 'now', '跨午夜的行程，半夜還在進行');
});

/* ==================== 建議圖表 ==================== */

test('依欄位建議圖表：常見的情況都選對', () => {
  const best = (rows, fields) => autoChart(rows, fields)[0]?.chart, list = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  assert.equal(best(list(30, (i) => ({ 日期: dayOf(i), 體重: 66 - i * 0.02 }))), 'line');
  assert.equal(best({ 房租: 14500, 吃飯: 8420, 交通: 1890 }), 'bar');
  assert.equal(best([{ from: 'A', to: 'B', value: 3 }, { from: 'B', to: 'C', value: 2 }]), 'sankey');
  assert.equal(best([{ title: '會', start: '09:00', end: '10:00' }]), 'wheel');
  assert.equal(best([{ 總額: 300 }]), 'stat');
  assert.equal(best(list(40, (i) => ({ 名稱: 'p' + i, 坪數: 10 + i, 總價: 300 + i * 30 }))), 'scatter');
  assert.equal(best([['階段', '人數'], ['看到', 100], ['點進去', 40], ['報名', 12]]), 'funnel');
  assert.deepEqual(autoChart([]), []); assert.deepEqual(autoChart(null), []);
  const spend = autoChart(list(80, (i) => ({ 日期: dayOf(i % 70), 金額: 50 + i, 分類: ['吃飯', '交通', '娛樂'][i % 3], 項目: '東西 ' + i })));
  for (const t of ['bar', 'stacked', 'donut']) assert.ok(spend.some((s) => s.chart === t), `記帳要有 ${t}`);
  const week = autoChart(list(40, (i) => ({ 星期: '週' + '一二三四五六日'[(i * 3) % 7], 時段: ['晚上', '下午', '早上'][(i * 5) % 3], 分鐘: i })));
  assert.equal(week[0].props.data.map((r) => r.x).join(''), '週一週二週三週四週五週六週日', '星期照順序，不照大小');
  for (const s of [...spend, ...week]) { assert.ok(s.title && s.why && s.name && !/undefined|NaN/.test(JSON.stringify(s.props) + s.title), s.chart); }
  assert.deepEqual(readFields([{ a: 1, b: '2026-12-01', c: true }], [{ key: 'a', type: 'money', name: '錢' }, 'b', 'c']).map((f) => [f.name, f.kind, f.format]), [['錢', 'number', 'money'], ['b', 'date', undefined], ['c', 'category', undefined]]);
  assert.equal(histogram([1, 2, 2, 3, 9, 10, 10, 4, 5, 6]).reduce((a, b) => a + b.count, 0), 10);
});

test('圖表種類的圖示都在雪碧圖裡', () => {
  const sprite = readFileSync(new URL('../../chizu/icons/sprite.svg', import.meta.url), 'utf8'), ids = new Set([...sprite.matchAll(/<symbol[^>]*\bid="([^"]+)"/g)].map((m) => m[1])), src = ['frame', 'stat', 'auto', 'wheel', 'spark', 'heatmap', 'treemap'].map((f) => readFileSync(new URL(`../../chizu/charts/${f}.mjs`, import.meta.url), 'utf8')).join('\n');
  for (const t of CHART_TYPES) assert.ok(ids.has(t.icon), `${t.type} 的 ${t.icon}`);
  for (const [, n] of src.matchAll(/<\$\{Icon\} name="([\w-]+)"/g)) assert.ok(ids.has(n), n);
});

/* ==================== 色盤 ==================== */

// 自己寫一份檢查，不用 color.mjs 的換算，才驗得出它有沒有算錯。
// 色覺模擬：Machado, Oliveira & Fernandes 2009，嚴重度 1.0；距離：OKLab ×100（Ottosson 2020）；對比：WCAG 2.2
const SIM = { 紅色弱: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]], 綠色弱: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]] };
const linear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const oklab = ([r, g, b]) => { const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const seen = (hex, sim) => { const c = linear(hex); return oklab(sim ? sim.map((row) => Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2]))) : c); };
const apart = (a, b, sim) => { const p = seen(a, sim), q = seen(b, sim); return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const ratio = (a, b) => { const l = (h) => { const [r, g, c] = linear(h); return 0.2126 * r + 0.7152 * g + 0.0722 * c; }, x = l(a), y = l(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// APCA 0.0.98G（SAPC）
const apca = (text, ground) => {
  const y = (h) => { const [r, g, b] = [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.4), v = 0.2126729 * r + 0.7151522 * g + 0.072175 * b; return v > 0.022 ? v : v + (0.022 - v) ** 1.414; }, t = y(text), g = y(ground);
  return 100 * (g > t ? (g ** 0.56 - t ** 0.57) * 1.14 - 0.027 : (t ** 0.62 - g ** 0.65) * 1.14 - 0.027);
};
const worst = (a, b) => Math.min(...Object.values(SIM).map((s) => apart(a, b, s)));

test('色盤：相鄰與任意連續三色都分得開（含色覺差異），底色上看得見', () => {
  for (const [mode, ground] of [['light', '#ffffff'], ['dark', '#1b1a18']]) {
    const p = PALETTE[mode], n = p.length; assert.equal(n, 8);
    for (let i = 0; i < n; i++) for (const step of [1, 2]) { const a = p[i], b = p[(i + step) % n]; assert.ok(worst(a, b) >= 8, `${mode} ${SLOTS[i]}–${SLOTS[(i + step) % n]} 色覺差異 ${worst(a, b).toFixed(1)}`); assert.ok(apart(a, b) >= 15, `${mode} ${SLOTS[i]}–${SLOTS[(i + step) % n]} 一般視力 ${apart(a, b).toFixed(1)}`); }
    p.forEach((c, i) => { const floor = mode === 'light' && SLOTS[i] === 'cheese' ? 2.1 : 3; assert.ok(ratio(c, ground) >= floor, `${mode} ${SLOTS[i]} 對比 ${ratio(c, ground).toFixed(2)}`); assert.ok(Math.abs(ratio(c, ground) - contrast(parseColor(c), parseColor(ground))) < 0.01, '兩份對比算法要一致'); });
    assert.ok(ratio(MUTE[mode], ground) >= 2.2);
    // 有順序的色階：一階比一階深（深色底相反），最淺的一階也看得見
    for (const base of p) for (const k of [3, 5, 8]) { const ramp = orderedRamp(base, mode, k).map((c) => seen(c)[0]), dir = Math.sign(ramp[k - 1] - ramp[0]); ramp.slice(1).forEach((l, i) => assert.ok((l - ramp[i]) * dir > 0.03, `${mode} ${base} ${k} 階`)); }
    for (const base of p) { const h = heatRamp(base, mode, 5); assert.equal(h.length, 5); h.slice(1).forEach((c, i) => assert.ok(apart(c, h[i]) > 5)); }
    // 寫在色塊上的字：WCAG 有 4.5，或 APCA 有 58（小字的舒適門檻）
    for (const c of [...p, ...p.flatMap((b) => heatRamp(b, mode, 5))]) { const ink = inkOn(parseColor(c)); assert.ok(ratio(ink, c) >= 4.5 || apca(ink, c) >= 58, `${mode} ${c} 上面的字 ${ratio(ink, c).toFixed(2)}／${apca(ink, c).toFixed(0)}`); }
  }
  // 八個起點只是把同一個環轉個方向，日夜要從同一格開始
  for (let s = 0; s < 8; s++) assert.deepEqual(new Set(rotate('light', s)), new Set(PALETTE.light));
  assert.equal(startSlot(parseColor('#ffd66b')), 0); assert.ok(ratio(readable(parseColor('#ffe9a8'), parseColor('#ffffff')), '#ffffff') >= 2.1, '太淡的顏色會壓深');
});

/* ==================== 真的開瀏覽器 ==================== */

// 測試頁只在記憶體裡產生，不會留在 chizu/。要真的換頁過去：用 setContent 的話，瀏覽器之後不會送「滑鼠離開」
const PAGE = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>圖表測試</title>
<link rel="stylesheet" href="/chizu/fonts/ui.css"><link rel="stylesheet" href="/chizu/css/tokens.css"><link rel="stylesheet" href="/chizu/css/themes.css">
<style>*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink)}#app{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr));gap:12px;padding:12px;align-items:start}.card{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:16px;min-width:0}</style></head><body><div id="app"></div></body></html>`;

/** 在頁面裡把樣本畫出來。only 是要畫的樣本名稱；沒給就全部。window.picked 記錄每次點選 */
async function stage(only) {
  const { html, render } = await import('/chizu/core/lib.mjs'), C = await import('/chizu/charts/index.mjs');
  const day = (i, from = '2026-03-01') => new Date(Date.parse(from + 'T00:00Z') + i * 864e5).toISOString().slice(0, 10), range = (n, f) => Array.from({ length: n }, (_, i) => f(i)), wave = (i, a, b) => Math.round(a + b * Math.sin(i * 0.7) + b * 0.5 * Math.sin(i * 1.9 + 1));
  window.picked = []; window.C = C; window.H = html; window.R = render; const pick = (d) => window.picked.push(d);
  const months = range(6, (i) => `2026-${String(i + 7).padStart(2, '0')}`), today = [['08:00', '08:40', '早餐', 'life', 1], ['09:30', '10:30', '團隊週會', 'work', 1], ['10:45', '12:15', '寫企劃', 'work'], ['14:00', '15:30', '日文複習', 'study'], ['17:00', '18:00', '跑步', 'life'], ['18:10', undefined, '買牛奶和雞蛋', 'other'], ['19:00', '21:00', '和小美吃飯', 'fun']].map(([start, end, title, c, done], id) => ({ id: 'e' + id, start, end, title, color: `var(--cat-${c})`, done: !!done }));
  const set = {
    line: () => html`<${C.LineChart} title="體重" unit="公斤" data=${range(28, (i) => ({ date: day(i, '2026-11-20'), 體重: [6, 7, 8].includes(i) ? null : +(66.4 - i * 0.05 + Math.sin(i) * 0.4).toFixed(1) }))} target=${64.5} band=${{ from: 64.5, to: 66, label: '理想範圍' }} onPick=${pick} />`,
    lines: () => html`<${C.LineChart} title="收入與支出" unit="元" data=${range(12, (i) => ({ month: `2026-${String(i + 1).padStart(2, '0')}`, 收入: 52000 + i * 900, 支出: wave(i, 36000, 7000), 存款: wave(i, 12000, 4000) }))} />`,
    bar: () => html`<${C.BarChart} title="專注時間" format="duration" data=${[80, 125, 0, 95, 210, 45, 150].map((v, i) => ({ date: day(i, '2026-12-14'), 專注: v }))} target=${120} onPick=${pick} />`,
    barh: () => html`<${C.BarChart} title="花在哪裡" unit="元" sort="desc" data=${[['分類', '金額'], ['吃飯與飲料', 8420], ['房租', 14500], ['交通', 1890], ['線上訂閱與雲端空間', 1240], ['看醫生', 450]]} />`,
    group: () => html`<${C.BarChart} title="收入與支出" unit="元" data=${months.map((month, i) => ({ month, 收入: 52000 + i * 900, 支出: wave(i, 36000, 9000) }))} />`,
    stack: () => html`<${C.BarChart} title="時間花在哪" format="duration" stacked data=${range(8, (i) => ({ date: day(i * 7, '2026-11-02'), 工作: 1500 + wave(i, 300, 200), 學習: 420, 休息: 300 }))} />`,
    neg: () => html`<${C.BarChart} title="每月結餘" unit="元" data=${[12000, 8400, -5200, 3100, -12800, 9600].map((v, i) => ({ month: months[i], 結餘: v }))} />`,
    area: () => html`<${C.StackedArea} title="AI 用量" data=${range(16, (i) => ({ date: day(i * 7, '2026-08-31'), 聊天: 42000 + i * 900, 摘要: 18000, 翻譯: 9000 + i * 400 }))} />`,
    donut: () => html`<${C.DonutChart} title="花在哪裡" unit="元" data=${{ 房租: 14500, 吃飯與飲料: 8420, 交通: 1890, 訂閱: 1240, 書: 960, 看醫生: 450, 禮物: 380, 停車: 120 }} onPick=${pick} />`,
    cal: () => html`<${C.Heatmap} title="運動" unit="次" today="2026-12-23" year=${2026} data=${range(300, (i) => ({ date: day(i, '2026-01-05'), value: i % 7 === 3 ? 0 : 1 + ((i * 31) % 4) }))} />`,
    matrix: () => html`<${C.Heatmap} title="什麼時候最專心" format="duration" data=${{ rows: ['週一', '週二', '週三', '週四', '週五', '週六', '週日'], cols: ['6 時', '9 時', '12 時', '15 時', '18 時', '21 時'], values: range(7, (i) => range(6, (j) => (i > 4 && !j ? null : Math.round(45 + 40 * Math.sin(i + j * 1.3))))) }} onPick=${pick} />`,
    div: () => html`<${C.Heatmap} title="和去年比" format="percent" diverging data=${[['', '1 季', '2 季', '3 季', '4 季'], ['收入', 0.12, 0.08, -0.05, 0.2], ['支出', -0.1, 0, 0.31, -0.22], ['存款', 0.4, -0.31, 0, null]]} />`,
    radar: () => html`<${C.RadarChart} title="這個月的狀態" max=${10} data=${[['睡眠', 7, 5], ['運動', 5, 6], ['飲食', 8, 6], ['專注', 6, 7], ['人際關係', 9, 6]].map(([name, a, b]) => ({ name, 這個月: a, 上個月: b }))} />`,
    scatter: () => html`<${C.ScatterChart} title="睡眠和專注" trend xName="前一晚睡眠" yName="隔天專注" xFormat="duration" format="duration" data=${range(40, (i) => ({ x: 300 + ((i * 37) % 220), y: 90 + ((i * 53) % 90) + ((i * 37) % 220) * 0.4, label: day(i) }))} onPick=${pick} />`,
    gauge: () => html`<${C.Gauge} title="今天的份量" unit="小時" value=${6.4} max=${12} bands=${[{ to: 4, tone: 'info', label: '還很空' }, { to: 8, tone: 'ok', label: '剛剛好' }, { to: 12, tone: 'bad', label: '太多了' }]} />`,
    tree: () => html`<${C.Treemap} title="時間都給了誰" format="duration" group="cat" x="name" y="min" data=${[['工作', '開會', 1240], ['工作', '寫企劃', 980], ['工作', '回信', 420], ['學習', '日文', 640], ['學習', '統計', 380], ['生活', '煮飯', 420], ['生活', '採買', 150], ['休閒', '遊戲', 360]].map(([cat, name, min]) => ({ cat, name, min }))} />`,
    funnel: () => html`<${C.Funnel} title="投履歷的進度" unit="間" data=${[['投出', 48], ['有回覆', 21], ['第一次面試', 12], ['錄取', 2]]} />`,
    sankey: () => html`<${C.Sankey} title="錢怎麼流" unit="元" links=${[['薪水', '收入', 52000], ['接案', '收入', 14000], ['收入', '房租', 14500], ['收入', '吃飯', 9420], ['收入', '存款', 42080]].map(([from, to, value]) => ({ from, to, value }))} />`,
    stats: () => html`<${C.StatRow}><${C.StatTile} label="這週專注" format="duration" value=${835} previous=${720} versus="上週" trend=${[80, 125, 0, 95, 210, 45, 150]} /><${C.StatTile} label="讀完的書" unit="本" value=${17} target=${24} /><${C.StatTile} label="還沒開始量" value=${null} /><//>`,
    small: () => html`<div><${C.Sparkline} values=${[3, 5, 4, null, 6, 9]} label="步數" /><${C.Sparkline} type="bar" values=${[3, -5, 4]} /><${C.ProgressRing} value=${0.72} /><${C.ProgressRing} value=${1.24} color="matcha" /><${C.MiniDay} items=${today} /><${C.MiniDay} items=${[]} /></div>`,
    wheel: () => html`<${C.WheelChart} title="今天" now="14:20" items=${today} sleep=${{ start: '00:00', end: '07:00' }} onPick=${pick} />`
  };
  window.names = Object.keys(set);
  const list = only || window.names;
  render(html`${list.map((k) => html`<div class="card" id=${k} key=${k}>${set[k]()}</div>`)}`, document.getElementById('app'));
}

// 寫在色塊上的字：找出它正後方那塊，把顏色疊出來再比對比。回傳看不清楚的（門檻 3:1，真正的可讀性由色盤檢查把關）
const faint = () => {
  const rgba = (s) => { const v = s.match(/[\d.]+/g).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; }, over = (a, b, k) => [0, 1, 2].map((i) => a[i] * k + b[i] * (1 - k));
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, out = [];
  for (const svg of document.querySelectorAll('.cht-svg')) for (const text of svg.querySelectorAll('text.cht-t.in')) {
    const r = text.getBoundingClientRect(); if (!r.width) continue;
    let under = rgba(getComputedStyle(svg.closest('.card')).backgroundColor);
    for (const e of svg.querySelectorAll('rect, path, circle')) {
      if (!(e.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
      const cs = getComputedStyle(e); if (!cs.fill.startsWith('rgb')) continue;
      if (e.isPointInFill(new DOMPoint(r.x + r.width / 2, r.y + r.height / 2).matrixTransform(e.getScreenCTM().inverse()))) { const f = rgba(cs.fill); under = over(f, under, f[3] * cs.fillOpacity * cs.opacity); }
    }
    const a = lum(rgba(getComputedStyle(text).fill)), b = lum(under), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 3) out.push(`${svg.closest('.card').id}「${text.textContent}」${ratio.toFixed(2)}`);
  }
  return out;
};

// 字有沒有疊在一起、有沒有跑出圖面。字框比字本身高，上下各縮一點才是真的墨跡
const crowded = () => {
  const out = [], ink = (r) => ({ l: r.left + 1, r: r.right - 1, t: r.top + r.height * 0.2, b: r.bottom - r.height * 0.18 });
  for (const card of document.querySelectorAll('.card')) for (const svg of card.querySelectorAll('.cht-plot > svg')) {
    const box = svg.getBoundingClientRect(), list = [...svg.querySelectorAll('text')].map((n) => ({ s: n.textContent, r: n.getBoundingClientRect() })).filter((q) => q.r.width && q.s.trim()).map((q) => ({ s: q.s, ...ink(q.r) }));
    if (!list.length) out.push(`${card.id} 沒有字`);
    list.forEach((q, a) => { if (q.l < box.left - 1.5 || q.r > box.right + 1.5 || q.t < box.top - 1.5 || q.b > box.bottom + 1.5) out.push(`${card.id}「${q.s}」跑出圖面`); list.slice(a + 1).forEach((p) => { if (Math.min(p.r, q.r) - Math.max(p.l, q.l) > 0.5 && Math.min(p.b, q.b) - Math.max(p.t, q.t) > 0.5) out.push(`${card.id}「${q.s}」和「${p.s}」疊在一起`); }); });
  }
  return out;
};

test('瀏覽器：畫面、操作、報讀、主題、匯出', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open, url }) => {
    const show = async (only, { init, wait = true, ...size } = {}) => {
      const page = await open({ path: '/chizu/charts/charts.css', ...size });
      await page.route('**/__charts', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE.replace('lang=', `data-mode="${size.dark ? 'dark' : 'light'}" lang=`) }));
      await page.goto(url + '/__charts', { waitUntil: 'load' });
      if (init) await page.evaluate(init);
      await page.evaluate(stage, only);
      if (wait) await page.waitForFunction((n) => document.querySelectorAll('.card').length >= n && [...document.querySelectorAll('.cht-chart')].every((c) => c.querySelector('.cht-plot, .cht-blank, .cht-skel')), only?.length || 1);
      if (wait) await page.waitForTimeout(340);   // 進場動畫播完
      return page;
    };
    const mini = { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }, tip = (page, id) => page.locator(`#${id} .cht-tip`), box = (page, sel) => page.locator(sel).first().boundingBox();
    const check = (name, fn) => t.test(name, fn);

    await Promise.all([
      ...[['320', mini], ['手機', 'phone'], ['桌面', 'desktop']].flatMap(([name, size]) => [false, true].map((dark) => check(`每種圖：${name}${dark ? '深色' : '淺色'}，沒有錯誤、不捲動、字不疊`, async () => {
        const page = await show(undefined, { size, dark });
        assert.deepEqual(page.errors, []); assert.deepEqual(await overflow(page), []); assert.deepEqual(await page.evaluate(crowded), []);
        const seen = await page.evaluate(() => ({ tones: [...new Set([...document.querySelectorAll('.cht-chart')].map((c) => c.dataset.tone))], charts: document.querySelectorAll('.cht-chart').length, plots: document.querySelectorAll('.cht-plot > svg').length, names: window.names.length }));
        assert.deepEqual(seen.tones, [dark ? 'dark' : 'light']); assert.equal(seen.plots, seen.charts); assert.equal(seen.charts, seen.names - 2);
        // 字的顏色要看得清楚：一般的字對底色至少 4.5:1
        const thin = await page.evaluate(() => { const rgb = (s) => s.match(/[\d.]+/g).map(Number), lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; const ground = lum(rgb(getComputedStyle(document.querySelector('.card')).backgroundColor)); return [...document.querySelectorAll('.cht-svg text.cht-t:not(.in), .cht-title, .cht-sub, .cht-key, .cht-note, .cht-item .nm, .lb')].map((e) => { const cs = getComputedStyle(e), l = lum(rgb(e instanceof SVGElement ? cs.fill : cs.color)); return [e.textContent, (Math.max(l, ground) + 0.05) / (Math.min(l, ground) + 0.05)]; }).filter(([, c]) => c < 4.5).map(([s, c]) => `${s} ${c.toFixed(2)}`).slice(0, 5); });
        assert.deepEqual(thin, []); assert.deepEqual(await page.evaluate(faint), []);
        await page.context().close();
      }))),

      check('畫的長短真的等於數字：直接量畫面上的長條、點、環', async () => {
        const page = await show(['bar', 'scatter', 'donut'], { size: 'desktop' });
        await page.evaluate(() => window.R(window.H`<div class="card" id="q"><${window.C.BarChart} data=${{ labels: ['a', 'b', 'c', 'd'], series: [{ name: 'v', values: [10, 20, 40, -20] }] }} /></div><div class="card" id="s"><${window.C.ScatterChart} data=${[[0, 0], [10, 10], [5, 5]]} /></div><div class="card" id="p"><${window.C.ProgressRing} value=${0.25} size=${100} /></div>`, document.getElementById('app')));
        await page.waitForTimeout(400);
        const got = await page.evaluate(() => { const r = (e) => e.getBBox(); return { bars: [...document.querySelectorAll('#q .cht-up, #q .cht-down')].map((e) => r(e).height), dots: [...document.querySelectorAll('#s .cht-pts > *')].map((e) => { const b = r(e); return [b.x + b.width / 2, b.y + b.height / 2]; }) }; });
        assert.equal(got.bars.length, 4); for (const [i, k] of [[1, 2], [2, 4], [3, 2]]) assert.ok(near(got.bars[i] / got.bars[0], k, 0.06), `第 ${i + 1} 條是第 1 條的 ${(got.bars[i] / got.bars[0]).toFixed(2)} 倍`);
        assert.equal(got.dots.length, 3); const [a, b] = [0, 1].map((k) => got.dots.map((d) => d[k]).sort((x, y) => x - y)); assert.ok(near(a[1] - a[0], a[2] - a[1], 0.6) && near(b[1] - b[0], b[2] - b[1], 0.6), '中間那點要在正中央');
        await page.context().close();
      }),

      check('滑鼠：滑過看數字，離開就收；點下去回報資料', async () => {
        const page = await show(['line', 'bar', 'matrix', 'donut'], { size: 'desktop' }), b = await box(page, '#bar .cht-plot');
        // 第五根是 12/18，210 分
        const mid = await page.evaluate(() => { const r = document.querySelectorAll('#bar .cht-up')[3].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
        await page.mouse.move(...mid); await tip(page, 'bar').waitFor();
        const said = await tip(page, 'bar').innerText(); assert.match(said, /12月18日/); assert.match(said, /3 小時 30 分/);
        await page.mouse.click(...mid); const p = await page.evaluate(() => window.picked.pop()); assert.equal(p.values['專注'], 210); assert.equal(p.rows[0].date, '2026-12-18');
        await page.mouse.move(b.x + 20, b.y - 20); await tip(page, 'bar').waitFor({ state: 'detached' });
        // 提示不會跑出圖的左右邊
        const l = await box(page, '#line .cht-plot');
        for (const k of [0.02, 0.5, 0.99]) { await page.mouse.move(l.x + l.width * k, l.y + l.height / 2); await tip(page, 'line').waitFor(); const q = await tip(page, 'line').boundingBox(); assert.ok(q.x >= l.x - 1 && q.x + q.width <= l.x + l.width + 1); }
        const cell = await box(page, '#matrix .cht-plot'); await page.mouse.click(cell.x + cell.width * 0.6, cell.y + cell.height * 0.5); const m = await page.evaluate(() => window.picked.pop()); assert.ok(m.row && m.col && typeof m.value === 'number');
        assert.deepEqual(page.errors, []); await page.context().close();
      }),

      check('鍵盤：移進來先報最近一筆，方向鍵、Home、Enter、Esc', async () => {
        const page = await show(['bar'], { size: 'desktop' }), live = () => page.locator('#bar .cht-sr[aria-live]').innerText();
        await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement.className.includes('cht-plot')), true, '表格按鈕之後就是圖');
        assert.match(await live(), /12月20日/); await page.keyboard.press('ArrowLeft'); assert.match(await live(), /12月19日.*45 分/); await page.keyboard.press('Home'); assert.match(await live(), /12月14日/); await page.keyboard.press('ArrowLeft'); assert.match(await live(), /12月14日/, '到頭就停住');
        await page.keyboard.press('Enter'); assert.equal(await page.evaluate(() => window.picked.pop().values['專注']), 80); await page.keyboard.press('Escape'); assert.equal(await live(), ''); assert.equal(await tip(page, 'bar').count(), 0);
        const a11y = await page.evaluate(() => { const p = document.querySelector('#bar .cht-plot'); return [p.getAttribute('role'), p.getAttribute('aria-label'), document.getElementById(p.getAttribute('aria-describedby')).textContent]; });
        assert.equal(a11y[0], 'application'); assert.match(a11y[1], /專注時間/); assert.match(a11y[2], /方向鍵/); await page.context().close();
      }),

      check('觸控：按住拖曳看數字且頁面不捲；快速滑過照樣捲頁；輕點也看得到', async () => {
        const page = await show(['lines', 'group', 'barh', 'funnel', 'donut', 'area'], { size: 'phone' }), cdp = await page.context().newCDPSession(page), b = await box(page, '#lines .cht-plot');
        const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] }), y = b.y + b.height / 2;
        await send('touchStart', b.x + 60, y); await page.waitForTimeout(260); await tip(page, 'lines').waitFor(); const first = await tip(page, 'lines').innerText();
        for (let i = 1; i <= 6; i++) await send('touchMove', b.x + 60 + i * 30, y + i * 3);
        await page.waitForFunction((s) => document.querySelector('#lines .cht-tip')?.innerText !== s, first); assert.equal(await page.evaluate(() => scrollY), 0, '看數字時頁面不能動'); await send('touchEnd');
        await page.waitForTimeout(500); assert.equal(await tip(page, 'lines').count(), 1, '放開後數字多留一下');
        await send('touchStart', b.x + 100, y); for (let i = 1; i <= 8; i++) { await send('touchMove', b.x + 100, y - i * 22); await page.waitForTimeout(16); } await send('touchEnd');
        await page.waitForFunction(() => scrollY > 60); await page.waitForTimeout(300);
        const g = await box(page, '#group .cht-plot'); await page.evaluate(() => document.querySelector('#group').scrollIntoView({ block: 'center' })); await page.waitForTimeout(150); const g2 = await box(page, '#group .cht-plot'); await page.touchscreen.tap(g2.x + g2.width / 2, g2.y + g2.height / 2); await tip(page, 'group').waitFor(); assert.ok(g);
        await page.touchscreen.tap(8, g2.y - 40 > 0 ? g2.y - 40 : 8); await tip(page, 'group').waitFor({ state: 'detached' });
        const small = await page.evaluate(() => [...document.querySelectorAll('.cht-chart button')].filter((b) => { const r = b.getBoundingClientRect(), after = getComputedStyle(b, '::after'), pad = after.content !== 'none' ? 12 : 0; return r.height + pad < 36 || r.width + pad < 36; }).map((b) => b.outerHTML.slice(0, 60))); assert.deepEqual(small, [], '按鈕太小，手指按不到');
        assert.deepEqual(page.errors, []); await page.context().close();
      }),

      check('圖例：隱藏、只看一個、全部藏起來也回得去；顏色不會換人', async () => {
        const page = await show(['lines'], { size: 'desktop' }), key = (n) => page.locator('#lines .cht-key', { hasText: n }), paths = () => page.locator('#lines .cht-svg .cht-line').count(), tint = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#lines .cht-key[aria-pressed="true"]')].map((k) => [k.innerText.trim(), k.querySelector('path').getAttribute('stroke')])));
        assert.equal(await paths(), 3); const before = await tint(); await key('收入').click(); await page.waitForTimeout(60); assert.equal(await paths(), 2); assert.equal(await key('收入').getAttribute('aria-pressed'), 'false'); const after = await tint(); assert.equal(after['支出'], before['支出']);
        await key('收入').click(); await key('支出').dblclick(); await page.waitForTimeout(60); assert.equal(await paths(), 1); await key('支出').dblclick(); await page.waitForTimeout(60); assert.equal(await paths(), 3);
        for (const n of ['收入', '支出', '存款']) await key(n).click(); await page.getByText('全部都隱藏了').waitFor(); await page.getByRole('button', { name: '全部顯示' }).click(); await page.waitForTimeout(60); assert.equal(await paths(), 3); assert.deepEqual(page.errors, []); await page.context().close();
      }),

      check('表格檢視：數字完整、可以複製、切回來還在', async () => {
        const page = await show(['neg', 'donut'], { size: 'desktop', permissions: ['clipboard-read', 'clipboard-write'] });
        await page.locator('#neg').getByRole('button', { name: '看表格' }).click(); const cells = await page.locator('#neg .cht-table td').allInnerTexts(); assert.ok(cells.some((c) => c.includes('−12,800')), cells.join()); assert.equal(await page.locator('#neg .cht-table tbody tr').count(), 6);
        await page.locator('#neg').getByRole('button', { name: '複製表格' }).click(); await page.locator('#neg .cht-said').getByText('已複製').waitFor(); const tsv = await page.evaluate(() => navigator.clipboard.readText()); assert.equal(tsv.split('\n').length, 7); assert.match(tsv, /\t-12800$/m, '複製出去要是能算的數字');
        await page.locator('#neg').getByRole('button', { name: '看圖' }).click(); assert.equal(await page.locator('#neg .cht-table').count(), 0); assert.ok(await page.locator('#neg .cht-plot').isVisible());
        await page.locator('#donut').getByRole('button', { name: '看表格' }).click(); assert.equal(await page.locator('#donut .cht-table tbody tr').count(), 8, '表格列出全部項目，不併成其他'); assert.deepEqual(page.errors, []); await page.context().close();
      }),

      check('空的、載入中、出錯、只有一筆、全部是 0：都說得清楚', async () => {
        const page = await show(['bar'], { size: 'phone' });
        await page.evaluate(() => { const { C, H: html, R } = window; window.again = 0; const card = (id, v) => html`<div class="card" id=${id}>${v}</div>`; R(html`${card('a', html`<${C.LineChart} title="體重" data=${[]} />`)}${card('b', html`<${C.BarChart} data=${null} loading />`)}${card('c', html`<${C.DonutChart} error=${{ text: '連不上雲端。', onRetry: () => { window.again++; } }} />`)}${card('d', html`<${C.LineChart} data=${[{ date: '2026-12-01', v: 5 }]} />`)}${card('e', html`<${C.DonutChart} data=${{ a: 0, b: 0 }} />`)}${card('f', html`<${C.BarChart} data=${[{ name: '一', v: 0 }, { name: '二', v: null }]} />`)}${card('g', html`<${C.Heatmap} data=${[]} />`)}${card('h', html`<${C.WheelChart} items=${[]} now=${false} />`)}${card('i', html`<${C.ScatterChart} data=${[[1, 1]]} trend />`)}${card('j', html`<${C.Sankey} links=${[]} />`)}${card('k', html`<${C.Treemap} data=${[{ name: '只有一個', value: 3 }]} />`)}${card('l', html`<${C.RadarChart} data=${{ a: 1, b: 2 }} />`)}${card('m', html`<${C.Gauge} value=${null} />`)}${card('n', html`<${C.Chart} type="沒有這種" data=${[]} />`)}${card('o', html`<${C.BarChart} data=${undefined} empty=${{ title: '還沒記帳', action: { label: '記一筆', onClick: () => { window.again += 10; } } }} />`)}`, document.getElementById('app')); });
        await page.waitForTimeout(400); const text = (id) => page.locator('#' + id).innerText(); assert.match(await text('a'), /這裡還沒有資料/); assert.equal(await page.locator('#b .cht-skel').count(), 1); assert.match(await text('c'), /連不上雲端/); await page.getByRole('button', { name: '再試一次' }).click(); await page.getByRole('button', { name: '記一筆' }).click(); assert.equal(await page.evaluate(() => window.again), 11);
        assert.match(await text('e'), /目前都是 0/); assert.match(await text('h'), /還沒有行程/); for (const id of 'abcdefghijklmno') assert.doesNotMatch(await text(id), /NaN|undefined|Infinity|null/, id); assert.deepEqual(page.errors, []); assert.deepEqual(await overflow(page), []); await page.context().close();
      }),

      check('換主題、換日夜：不用重新整理就變色；每個主題的底色上都看得見', async () => {
        const page = await show(['group', 'wheel'], { size: 'desktop' }), names = [...new Set([...readFileSync(new URL('../../chizu/css/themes.css', import.meta.url), 'utf8').matchAll(/data-theme="?([\w-]+)"?/g)].map((m) => m[1]))], bad = [];
        assert.ok(names.length >= 8);
        for (const mode of ['light', 'dark']) for (const theme of ['', ...names]) {
          const s = await page.evaluate(async ([m, th]) => { const r = document.documentElement; r.dataset.mode = m; if (th) r.dataset.theme = th; else delete r.dataset.theme; await new Promise((ok) => setTimeout(ok, 60)); const c = document.querySelector('#group .cht'), cs = getComputedStyle(c), pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
            // 半透明的卡片（液態玻璃）要疊在頁面底色上才是真正看到的顏色
            const hex = (...list) => { pen.fillStyle = '#fff'; pen.fillRect(0, 0, 1, 1); for (const v of list) { pen.fillStyle = v; pen.fillRect(0, 0, 1, 1); } return '#' + [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => x.toString(16).padStart(2, '0')).join(''); }, real = (n) => { const i = c.appendChild(document.createElement('i')); i.style.color = `var(${n})`; const v = getComputedStyle(i).color; i.remove(); return v; };
            return { tone: c.dataset.tone, surface: hex(real('--bg'), real('--surface')), track: hex(real('--bg'), real('--surface'), getComputedStyle(document.querySelector('#wheel .cht-track')).fill), colors: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => hex(cs.getPropertyValue('--cht-' + i).trim())), bar: document.querySelector('#group .cht-up').getAttribute('fill') }; }, [mode, theme]);
          assert.equal(s.tone, mode, `${theme} ${mode}`); assert.equal(s.bar, s.colors[0]); assert.deepEqual(new Set(s.colors), new Set(PALETTE[mode]));
          s.colors.forEach((c) => { const need = c === PALETTE.light[0] ? 2.1 : 3; if (ratio(c, s.surface) < need) bad.push(`${theme} ${mode} ${c} 在 ${s.surface} 上只有 ${ratio(c, s.surface).toFixed(2)}`); });
          if (ratio(s.track, s.surface) < 1.045) bad.push(`${theme} ${mode} 空著的時段看不出來：${s.track} 在 ${s.surface} 上`);
        }
        assert.deepEqual(bad, []); assert.deepEqual(page.errors, []); await page.context().close();
      }),

      check('動畫 280 毫秒內；減少動態時完全不動', async () => {
        const page = await show(['line', 'bar', 'donut', 'wheel'], { size: 'desktop', wait: false }), long = await page.evaluate(async () => { const seen = []; for (let i = 0; i < 8; i++) { await new Promise((r) => requestAnimationFrame(r)); document.getAnimations().forEach((a) => { const c = a.effect.getComputedTiming(); seen.push(c.endTime); }); } return [seen.length, Math.max(...seen)]; });
        assert.ok(long[0] > 0, '要有進場動畫'); assert.ok(long[1] <= 280, `最長 ${long[1]} 毫秒`);
        const calm = await show(['line', 'bar', 'donut', 'wheel'], { size: 'desktop', reduced: true, wait: false }), n = await calm.evaluate(async () => { let k = 0; for (let i = 0; i < 6; i++) { await new Promise((r) => requestAnimationFrame(r)); k += document.getAnimations().length; } return k; }); assert.equal(n, 0); await page.context().close(); await calm.context().close();
      }),

      check('一天 24 小時：位置照時刻、點得到行程和空檔、現在的指針', async () => {
        const page = await show(['wheel'], { size: 'desktop' }), b = await box(page, '#wheel .cht-plot'), g = await page.evaluate(() => { const d = [...document.querySelectorAll('#wheel .cht-svg > text, #wheel .cht-svg g > text')].filter((n) => /^(0|6|12|18)$/.test(n.textContent)).map((n) => { const r = n.getBoundingClientRect(); return [n.textContent, r.left + r.width / 2, r.top + r.height / 2]; }), h = document.querySelector('#wheel .cht-hand circle').getBoundingClientRect(), p = document.querySelector('#wheel .cht-hand path:not(.halo)').getBoundingClientRect(); return { dial: Object.fromEntries(d.map(([k, x, y]) => [k, [x, y]])), hub: [h.left + h.width / 2, h.top + h.height / 2], hand: [p.left, p.top, p.right, p.bottom] }; });
        // 用刻度字的位置反推圓心，再自己算角度，不用程式裡的幾何
        const cx = (g.dial[6][0] + g.dial[18][0]) / 2, cy = (g.dial[0][1] + g.dial[12][1]) / 2, out = (g.dial[6][0] - cx + (cy - g.dial[0][1])) / 2, at = (hhmm, k) => { const [h, m] = hhmm.split(':').map(Number), a = ((h * 60 + m) / 1440) * Math.PI * 2; return [cx + Math.sin(a) * out * k, cy - Math.cos(a) * out * k]; };
        assert.ok(g.dial[0][1] < cy && g.dial[12][1] > cy && g.dial[6][0] > cx && g.dial[18][0] < cx, '0 點在上、順時針'); const want = at('14:20', 1), turn = Math.atan2(g.hub[0] - cx, -(g.hub[1] - cy)), goal = Math.atan2(want[0] - cx, -(want[1] - cy)); assert.ok(near(turn, goal, 0.03), '指針的角度');
        const click = async (time, k = 0.68) => { await page.mouse.click(...at(time, k)); return page.evaluate(() => window.picked.pop()); };
        assert.equal((await click('11:30')).title, '寫企劃'); assert.equal((await click('09:35')).title, '團隊週會'); assert.equal((await click('20:50')).title, '和小美吃飯');
        assert.deepEqual(await click('13:00'), { kind: 'free', start: '12:15', end: '14:00', minutes: 105 }); assert.equal((await click('03:00')) ?? null, null, '睡覺的時段不算空檔'); assert.equal((await click('18:10', 0.85))?.title, '買牛奶和雞蛋');
        await page.mouse.move(b.x, b.y - 30); const list = await page.locator('#wheel .cht-item').allInnerTexts(); assert.equal(list.length, 7); assert.match(list[0], /08:00/); assert.equal(await page.locator('#wheel [data-state="now"]').count(), 1); assert.equal(await page.locator('#wheel [data-state="done"]').count(), 2); assert.match(await page.locator('#wheel .cht-note').innerText(), /7 件，完成 2 件/);
        assert.deepEqual(page.errors, []); await page.context().close();
      }),

      check('存成圖片：SVG 拿到別處也能看，PNG 跟畫面一樣', async () => {
        const page = await show(undefined, { size: 'desktop', dsf: 2 }), out = await page.evaluate(async () => {
          const res = {};
          for (const id of window.names) {
            const el = document.getElementById(id), svg = await window.C.chartToSVG(el), doc = new DOMParser().parseFromString(svg, 'image/svg+xml'), blob = await window.C.chartToPNG(el), img = await createImageBitmap(blob);
            res[id] = { broken: !!doc.querySelector('parsererror'), loose: (svg.replace(/<style>[\s\S]*?<\/style>/, '').match(/var\(--|(?:href|src)="(?!data:|#)[^"]*"|undefined|NaN/g) || []).slice(0, 3), title: doc.documentElement.textContent.includes(el.querySelector('.cht-title')?.textContent || ''), size: [img.width, img.height], want: [doc.documentElement.getAttribute('width') * 2, doc.documentElement.getAttribute('height') * 2], type: blob.type };
          }
          return res;
        });
        for (const [id, r] of Object.entries(out)) { assert.equal(r.broken, false, id); assert.deepEqual(r.loose, [], id); assert.ok(r.title, id); assert.deepEqual(r.size, r.want, id); assert.equal(r.type, 'image/png'); }
        for (const id of ['stack', 'donut', 'wheel', 'matrix', 'tree', 'stats']) {
          // 卡片落在整數像素上再比：落在半個像素時，螢幕上的字會跟著進位，那不是匯出的問題
          await page.evaluate(async (k) => { const c = document.getElementById(k), w = Math.round(c.getBoundingClientRect().width); c.style.cssText = `position:absolute;left:0;top:0;z-index:9;width:${w}px`; scrollTo(0, 0); await new Promise((r) => setTimeout(r, 60)); }, id);
          const shot = await page.locator(`#${id} > .cht, #${id} > .cht-stats`).first().screenshot(), off = await page.evaluate(async ([k, b64]) => {
            const el = document.querySelector(`#${k} > .cht, #${k} > .cht-stats`), a = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()), b = await createImageBitmap(await window.C.chartToPNG(el, { padding: 0 })), n = 4, w = Math.floor(Math.min(a.width, b.width) / n), h = Math.floor(Math.min(a.height, b.height) / n);
            // 先縮成四分之一再比，並允許整張差一兩個像素（截圖的範圍會取整數）：字差半個像素是正常的，少畫一塊、顏色不對才是問題。右上角的按鈕本來就不存，跳過
            const read = (im, dx = 0, dy = 0) => { const c = new OffscreenCanvas(w, h).getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, dx, dy, w * n, h * n, 0, 0, w, h); return c.getImageData(0, 0, w, h).data; }, p = read(a);
            const miss = (q) => { let bad = 0, all = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (y < 20 && x > w - 40) continue; all++; const i = (y * w + x) * 4; if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 100) bad++; } return bad / all; };
            return Math.min(...[-1, 0, 1].flatMap((dx) => [-2, -1, 0, 1, 2].map((dy) => miss(read(b, dx, dy)))));
          }, [id, shot.toString('base64')]);
          assert.ok(off < 0.005, `${id} 有 ${(off * 100).toFixed(1)}% 的點和畫面不一樣`); await page.evaluate((k) => { document.getElementById(k).style.cssText = ''; }, id);
        }
        const fail = await page.evaluate(() => window.C.chartToPNG(document.createElement('div')).catch((e) => e.message)); assert.match(fail, /找不到/); assert.deepEqual(page.errors, []); await page.context().close();
      }),

      check('自動挑圖：每個建議都真的畫得出來；換圖、用名字畫圖', async () => {
        const page = await show(['bar'], { size: 'desktop' });
        const n = await page.evaluate(() => {
          const { C, H: html, R } = window, day = (i) => new Date(Date.parse('2026-03-01T00:00Z') + i * 864e5).toISOString().slice(0, 10), range = (k, f) => Array.from({ length: k }, (_, i) => f(i));
          const sets = [range(80, (i) => ({ 日期: day(i % 70), 金額: 50 + ((i * 37) % 900), 分類: ['吃飯', '交通', '娛樂', '書'][i % 4], 項目: '東西 ' + i })), range(30, (i) => ({ 日期: day(i), 體重: 66 - i * 0.02 })), { 房租: 14500, 吃飯: 8420, 交通: 1890 }, range(20, (i) => ({ 名稱: '任務' + i, 狀態: ['待辦', '進行中', '完成'][i % 3] })), [{ from: 'A', to: 'B', value: 3 }, { from: 'B', to: 'C', value: 2 }], [{ title: '會', start: '09:00', end: '10:00' }], [{ 總額: 300 }], [3, 5, 8, 2, 9, 4, 6, 7, 1], [{ 名稱: '小美', 國文: 80, 英文: 90, 數學: 70 }, { 名稱: '小明', 國文: 60, 英文: 95, 數學: 85 }], range(40, (i) => ({ 星期: '週' + '一二三四五六日'[(i * 3) % 7], 時段: ['晚上', '下午', '早上'][(i * 5) % 3], 分鐘: i })), [['階段', '人數'], ['看到', 100], ['點進去', 40]], range(120, (i) => ({ 日期: day(i * 2), 書名: '書' + i })), range(20, (i) => ({ 名稱: 'p' + i, 坪數: 10 + i, 總價: 300 + i * 30 }))];
          const all = sets.flatMap((s, i) => C.autoChart(s).map((g) => ({ ...g, id: `s${i}-${g.chart}` }))), byName = C.CHART_TYPES.map((c) => ({ id: 'n-' + c.type, chart: c.type, props: { title: c.name, data: c.type === 'sankey' ? { links: [{ from: 'A', to: 'B', value: 3 }] } : c.type === 'wheel' ? { items: [{ id: 1, start: '09:00', end: '10:00', title: '會' }] } : ['gauge', 'ring', 'stat'].includes(c.type) ? { value: 0.4, label: '進度' } : ['calendar'].includes(c.type) ? { rows: range(30, (i) => ({ date: day(i), value: i })) } : c.type === 'scatter' ? { rows: range(12, (i) => ({ x: i, y: i * 2 })) } : { rows: [{ name: '甲', 一: 1, 二: 4 }, { name: '乙', 一: 3, 二: 2 }, { name: '丙', 一: 2, 二: 6 }] } } }));
          R(html`${[...all, ...byName].map((g) => html`<div class="card" id=${g.id} key=${g.id}><${C.Chart} type=${g.chart} ...${g.props} /></div>`)}<div class="card" id="auto"><${C.AutoChart} title="記帳" rows=${sets[0]} onChart=${(c) => window.picked.push(c)} /></div>`, document.getElementById('app')); return all.length + byName.length;
        });
        await page.waitForTimeout(700); assert.ok(n > 40); const bad = await page.evaluate(() => [...document.querySelectorAll('.card')].filter((c) => !c.querySelector('svg:not(.cht-ic) path, svg:not(.cht-ic) rect, svg:not(.cht-ic) circle, .cht-stat .vl b') || /NaN|undefined|Infinity/.test(c.innerHTML) || c.querySelector('.cht-blank')).map((c) => c.id + ' ' + c.innerText.slice(0, 40))); assert.deepEqual(bad, []);
        assert.deepEqual(await page.evaluate(crowded).then((l) => l.filter((s) => !/沒有字/.test(s))), []); assert.deepEqual(await overflow(page), []);
        await page.locator('#auto .cht-switch button').nth(1).click(); assert.equal(await page.evaluate(() => typeof window.picked.pop()), 'string'); assert.deepEqual(page.errors, []); await page.context().close();
      }),

      check('資料很多也不卡，拆掉後不留東西', async () => {
        const page = await show(['bar'], { size: 'desktop' }), ms = await page.evaluate(async () => {
          const { C, H: html, R } = window, app = document.getElementById('app'), next = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), time = async (v) => { const t = performance.now(); R(v, app); await next(); return Math.round(performance.now() - t); }, range = (k, f) => Array.from({ length: k }, (_, i) => f(i));
          const pts = range(5000, (i) => [((i * 7919) % 1000) / 10, ((i * 104729) % 1000) / 10]), beat = range(20000, (i) => ({ time: new Date(Date.UTC(2026, 11, 1) + i * 60000).toISOString().slice(0, 16), 心率: 62 + Math.round(18 * Math.sin(i / 400)) })), res = { scatter: await time(html`<${C.ScatterChart} data=${pts} />`), canvas: !!app.querySelector('canvas'), line: await time(html`<${C.LineChart} data=${beat} />`), path: app.querySelector('.cht-line').getAttribute('d').length, sixty: await time(html`<div>${range(60, (i) => html`<${C.LineChart} key=${i} title=${'圖' + i} data=${range(30, (j) => j * i)} />`)}</div>`) };
          // 同樣的資料再畫一次要直接跳過
          const again = performance.now(); R(app.firstChild ? html`<div>${range(60, (i) => html`<${C.Sparkline} key=${i} values=${[1, 2, 3]} />`)}</div>` : null, app); await next(); res.spark = Math.round(performance.now() - again); R(null, app); await next(); res.left = app.innerHTML; return res;
        });
        assert.ok(ms.scatter < 600 && ms.line < 1500 && ms.sixty < 2500, JSON.stringify(ms)); assert.equal(ms.canvas, true, '超過 1,500 點改用畫布'); assert.ok(ms.path < 60000, '點比像素多時要抽掉'); assert.equal(ms.left, '');
        await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await page.waitForTimeout(100); assert.deepEqual(page.errors, []); await page.context().close();
      })
    ]);
  });
});

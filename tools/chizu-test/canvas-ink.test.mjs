// 手繪的計算：筆畫外框、去抖動、化簡、橡皮擦、套索、手繪形狀修正。
// 外框的對照答案來自 perfect-freehand 1.2.2（同樣的點、同樣的設定，算「實際塗到的面積」和外框範圍）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../../chizu/canvas/ink.mjs';
import { recognize } from '../../chizu/canvas/recognize.mjs';
import { dist, polylineDist, polylineLength, pointsBox, rotatePoint } from '../../chizu/canvas/geom.mjs';

let seed = 1;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const near = (a, b, tol, why = '') => assert.ok(Math.abs(a - b) <= tol, `${why} ${a} 和 ${b} 差太多`);
/** 逐行掃過去算塗到的面積；自己疊到的地方只算一次 */
function painted(poly, s = 0.25) {
  const b = pointsBox(poly);
  let area = 0;
  for (let y = b.y + s / 2; y < b.y + b.h; y += s) {
    const xs = [];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const p = poly[j], q = poly[i]; if ((p.y <= y) !== (q.y <= y)) xs.push([p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x), q.y > p.y ? 1 : -1]); }
    xs.sort((p, q) => p[0] - q[0]);
    let w = 0;
    for (let k = 0; k < xs.length - 1; k++) { w += xs[k][1]; if (w) area += (xs[k + 1][0] - xs[k][0]) * s; }
  }
  return area;
}
/** 有沒有塗到（筆跡疊到自己的地方也算） */
function covered(p, poly) { let w = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[j], b = poly[i]; if ((a.y <= p.y) !== (b.y <= p.y) && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) w += b.y > a.y ? 1 : -1; } return w !== 0; }
const line = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const STROKES = {
  wave: line(120, (i) => ({ x: i * 3, y: 100 + Math.sin(i / 9) * 40 })), slowline: line(80, (i) => ({ x: 20 + i * 1.2, y: 30 + i * 0.6 })), fastline: line(24, (i) => ({ x: i * 14, y: i * 5 })),
  loop: line(90, (i) => { const a = (i / 89) * Math.PI * 2; return { x: 100 + Math.cos(a) * 60, y: 100 + Math.sin(a) * 45 }; }),
  corner: [...line(30, (i) => ({ x: i * 4, y: 0 })), ...line(30, (i) => ({ x: 116, y: 4 + i * 4 }))], zigzag: line(100, (i) => ({ x: i * 2, y: Math.abs((i % 20) - 10) * 6 }))
};
// [面積, x, y, 寬, 高]：先是沒有筆壓的裝置（用速度模擬），再來是有筆壓的筆
const REF = {
  wave: [[3798.68, -3.16, 56.36, 363.06, 87.2], [4781.7, -2.54, 54.86, 362.1, 90.48]], slowline: [[1112.27, 16.63, 26.62, 103.63, 56.25], [1017.68, 17.45, 27.44, 99.9, 52.51]],
  fastline: [[1128.45, -1.92, -1.91, 325.52, 118.51], [3224.31, -2.56, -2.55, 327.12, 120.11]], loop: [[2669.31, 35.96, 51.16, 128.06, 97.63], [3120.95, 34.36, 50.26, 128.18, 99.59]],
  corner: [[1836.8, -3.22, -3.97, 123.28, 127.54], [2204.98, -2.54, -5.91, 124.32, 128.47]], zigzag: [[3064.82, -2.61, 1.72, 203.07, 60.9], [5009.61, -2.55, -1.48, 203.11, 64.04]]
};

test('筆畫粗細：和 perfect-freehand 塗到的面積、範圍幾乎一樣', () => {
  for (const [name, pts] of Object.entries(STROKES)) [false, true].forEach((pen, k) => {
    const raw = pts.map((p, i) => ({ ...p, p: 0.2 + 0.7 * Math.sin((Math.PI * i) / (pts.length - 1)) })), poly = I.strokeOutline(I.smoothInput(raw, { size: 8, streamline: 0.5, simulate: !pen }), { size: 8, thinning: 0.6 }), [area, x, y, w, h] = REF[name][k], b = pointsBox(poly);
    near(painted(poly) / area, 1, pen ? 0.02 : 0.1, `${name}${pen ? '（筆壓）' : ''} 面積`);
    for (const [mine, ref] of [[b.x, x], [b.y, y], [b.w, w], [b.h, h]]) near(mine, ref, 1.5, name + ' 範圍');
  });
});

test('筆壓越重越粗；螢光筆不受筆壓影響；只點一下是一個圓點；頭尾收尖', () => {
  const width = (p, size, thinning, taper = 0) => pointsBox(I.strokeOutline([{ x: 0, y: 0, p }, { x: 200, y: 0, p }], { size, thinning, taper })).h;
  near(width(0.5, 10, 0.6), 10, 0.01); near(width(1, 10, 0.6), 16, 0.01); near(width(0, 10, 0.6), 4, 0.01); near(width(1, 10, 0), 10, 0.01); near(width(0.5, 10, 0.6, 30), 10, 0.1, '中段還是全寬');
  const dot = I.strokeOutline([{ x: 5, y: 5, p: 0.5 }], { size: 10, thinning: 0.6 }), b = pointsBox(dot); near(b.w, 10, 0.3); near(b.x + b.w / 2, 5, 0.2);
  const tip = I.strokeOutline([{ x: 0, y: 0, p: 0.5 }, { x: 200, y: 0, p: 0.5 }], { size: 10, thinning: 0.6, taper: 30 }).filter((p) => p.x < 1); assert.ok(pointsBox(tip).h < 3, '起點收尖');
  // 1,200 種亂七八糟的輸入：不能有 NaN，外框也不能跑到離筆跡很遠的地方
  seed = 4;
  for (let k = 0; k < 1200; k++) {
    const pts = line(1 + Math.floor(rnd() * 30), () => ({ x: rnd() * 100, y: rnd() * (k % 3 ? 100 : 0), p: rnd() })); if (k % 4 === 0) pts.push({ ...pts[pts.length - 1] }, { ...pts[0] });
    const size = 1 + rnd() * 20, poly = I.strokeOutline(I.smoothInput(pts, { size, simulate: k % 2 === 0 }), { size, thinning: 0.6, taper: k % 5 ? 0 : 12 }); assert.ok(poly.length >= 3);
    for (const q of poly) { assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y)); assert.ok(polylineDist(q, pts) <= size * 0.8 + 0.5 + 100 * (pts.length < 3 ? 0 : 0.6)); }
    assert.doesNotMatch(I.outlinePath(poly), /NaN|undefined|Infinity/);
  }
});

test('去抖動：手抖的線變平順，但頭尾還在原位', () => {
  seed = 8;
  const raw = line(100, (i) => ({ x: i * 3, y: 50 + (rnd() - 0.5) * 6, p: 0.5 })), out = I.smoothInput(raw, { size: 4, streamline: 0.7 }), rough = (l) => l.slice(1).reduce((s, p, i) => s + Math.abs(p.y - l[i].y), 0);
  assert.ok(rough(out) < rough(raw) * 0.4, '起伏剩 ' + (rough(out) / rough(raw)).toFixed(2)); assert.deepEqual([out[0].x, out[0].y, out.at(-1).x, out.at(-1).y], [raw[0].x, raw[0].y, raw.at(-1).x, raw.at(-1).y]);
  assert.deepEqual(I.smoothInput([]), []); assert.equal(I.smoothInput([{ x: 1, y: 1 }]).length, 1);
});

test('化簡：點變少，畫出來幾乎一樣；存檔再讀回來也一樣', () => {
  for (const [name, pts] of Object.entries(STROKES)) {
    const full = I.smoothInput(pts, { size: 8 }), less = I.simplify(full), back = I.toPoints(I.toFlat(less)); assert.ok(less.length < full.length * 0.75, name + ' 剩 ' + less.length + '/' + full.length);
    for (const p of full) assert.ok(polylineDist(p, less) <= 0.31); const a = painted(I.strokeOutline(full, { size: 8 })), b = painted(I.strokeOutline(back, { size: 8 })); near(b / a, 1, 0.05, name);
  }
});

test('筆畫節點：框剛好包住最粗的地方；拉大後粗細與形狀等比變大', () => {
  const pts = I.smoothInput(STROKES.wave.map((p) => ({ ...p, p: 0.9 })), { size: 6, simulate: false }), n = I.inkFrom(pts, { brush: 'pen', size: 6 }), draw = (k) => I.strokeOutline(I.inkPoints(k), I.inkLook(k)), b = pointsBox(draw(n));
  assert.ok(b.x >= -0.1 && b.y >= -0.1 && b.x + b.w <= n.w + 0.1 && b.y + b.h <= n.h + 0.1, JSON.stringify([b, n.w, n.h])); assert.ok(b.h > n.h - 4);
  const big = pointsBox(draw({ ...n, w: n.w * 2, h: n.h * 2 })); near(big.w / b.w, 2, 0.02); near(big.h / b.h, 2, 0.02);
});

test('橡皮擦：切口剛好貼著橡皮擦的邊；碰不到就是 null；全部蓋住就什麼都不剩', () => {
  const pts = [{ x: 0, y: 0, p: 0.2 }, { x: 100, y: 0, p: 0.8 }], cut = I.cutStroke(pts, { x: 50, y: 0 }, { x: 50, y: 0 }, 10); assert.equal(cut.length, 2);
  near(cut[0].at(-1).x, 40, 0.05); near(cut[1][0].x, 60, 0.05); near(cut[0].at(-1).p, 0.44, 0.01, '筆壓接得上');
  assert.equal(I.cutStroke(pts, { x: 50, y: 30 }, { x: 50, y: 20 }, 10), null); assert.deepEqual(I.cutStroke(pts, { x: -5, y: 0 }, { x: 105, y: 0 }, 10), []);
  assert.ok(I.strokeTouched(pts, { x: 50, y: -300 }, { x: 50, y: 300 }, 1), '滑得很快、兩個取樣點都沒碰到，中間掃過也算');
  // 隨機擦：剩下的每一點都在橡皮擦外面、都在原本的筆跡上，擦掉的長度加剩下的等於原本
  seed = 17;
  for (let k = 0; k < 300; k++) {
    const s = I.smoothInput(STROKES[['wave', 'loop', 'zigzag', 'corner'][k % 4]], { size: 4 }), b = pointsBox(s), a = { x: b.x + rnd() * b.w, y: b.y + rnd() * b.h }, c = { x: a.x + (rnd() - 0.5) * 60, y: a.y + (rnd() - 0.5) * 60 }, r = 3 + rnd() * 15, left = I.cutStroke(s, a, c, r);
    if (!left) { assert.ok(s.every((p) => polylineDist(p, [a, c]) > r)); continue; }
    for (const run of left) for (const p of run) { assert.ok(polylineDist(p, [a, c]) > r - 0.05); assert.ok(polylineDist(p, s) < 0.01); }
    assert.ok(left.reduce((n, run) => n + polylineLength(run), 0) < polylineLength(s) + 0.01);
  }
});

test('套索：圈到大半才算；轉過的框照實際位置', () => {
  const loop = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }], at = (x, y) => (p) => ({ x: x + p.x, y: y + p.y });
  assert.deepEqual([I.lassoBox(loop, at(20, 20), 50, 50), I.lassoBox(loop, at(60, 20), 100, 50), I.lassoBox(loop, at(80, 80), 200, 200)], [true, false, false]);
  assert.equal(I.lassoStroke(loop, [{ x: 10, y: 10 }, { x: 90, y: 90 }, { x: 120, y: 90 }]), true); assert.equal(I.lassoStroke(loop, [{ x: 10, y: 10 }, { x: 190, y: 90 }, { x: 120, y: 90 }]), false);
});

// ——— 手繪形狀修正：用「會抖、會沒封口、起點隨便」的假手繪 ———
function byHand(corners, { closed = true, wobble = 0.02, rot = 0 } = {}) {
  const b = pointsBox(corners), size = Math.hypot(b.w, b.h), n = corners.length, first = closed ? Math.floor(rnd() * n) : 0, path = closed ? [...corners.slice(first), ...corners.slice(0, first), corners[first]] : corners, out = [], f1 = 2 + rnd() * 3, f2 = rnd() * 6;
  for (let i = 1; i < path.length; i++) { const a = path[i - 1], c = path[i], k = Math.max(3, Math.round(dist(a, c) / 6)); for (let j = out.length ? 1 : 0; j <= k; j++) out.push({ x: a.x + ((c.x - a.x) * j) / k, y: a.y + ((c.y - a.y) * j) / k }); }
  const cut = closed ? Math.floor(rnd() * out.length * 0.03) : 0, kept = out.slice(0, out.length - cut);
  return kept.map((p, i) => rotatePoint({ x: p.x + Math.sin((i / kept.length) * Math.PI * f1 + f2) * size * wobble, y: p.y + Math.cos((i / kept.length) * Math.PI * f1 * 1.3 + f2) * size * wobble }, { x: b.x + b.w / 2, y: b.y + b.h / 2 }, rot));
}
const oval = (rx, ry, n = 40) => line(n, (i) => ({ x: 200 + Math.cos((i / n) * Math.PI * 2) * rx, y: 200 + Math.sin((i / n) * Math.PI * 2) * ry })), quad = (w, h) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
const SHOULD = {
  ellipse: () => byHand(oval(40 + rnd() * 120, 40 + rnd() * 120)), rect: () => byHand(quad(60 + rnd() * 200, 60 + rnd() * 200), { rot: (rnd() - 0.5) * 10 }),
  diamond: () => { const w = 80 + rnd() * 140, h = 80 + rnd() * 140; return byHand([{ x: w / 2, y: 0 }, { x: w, y: h / 2 }, { x: w / 2, y: h }, { x: 0, y: h / 2 }]); }, triangle: () => { const w = 90 + rnd() * 160, h = 80 + rnd() * 140; return byHand([{ x: w / 2, y: 0 }, { x: w, y: h }, { x: 0, y: h }]); },
  line: () => byHand([{ x: 0, y: 0 }, { x: 100 + rnd() * 300, y: (rnd() - 0.5) * 300 }], { closed: false, wobble: 0.008 }),
  arrow: () => { const a = rnd() * 360, L = 140 + rnd() * 200, tip = { x: L, y: 0 }, w = 24 + rnd() * 20; return byHand([{ x: 0, y: 0 }, tip, { x: L - w, y: -w * 0.8 }, tip, { x: L - w, y: w * 0.8 }].map((p) => rotatePoint(p, { x: 0, y: 0 }, a)), { closed: false, wobble: 0.004 }); }
};
const SHOULD_NOT = {
  '波浪': () => byHand(line(40, (i) => ({ x: i * 8, y: Math.sin(i / 3) * 30 })), { closed: false }), '螺旋': () => byHand(line(70, (i) => ({ x: Math.cos(i / 6) * i * 2, y: Math.sin(i / 6) * i * 2 })), { closed: false }),
  'ㄇ字': () => byHand([{ x: 0, y: 160 }, { x: 0, y: 0 }, { x: 170, y: 0 }, { x: 170, y: 160 }], { closed: false }), 'S': () => byHand(line(40, (i) => ({ x: 60 - Math.sin((i / 39) * Math.PI * 2) * 60, y: i * 5 })), { closed: false }),
  'L': () => byHand([{ x: 0, y: 0 }, { x: 0, y: 180 }, { x: 110, y: 180 }], { closed: false }), 'M': () => byHand([{ x: 0, y: 150 }, { x: 30, y: 0 }, { x: 80, y: 120 }, { x: 130, y: 0 }, { x: 160, y: 150 }], { closed: false }),
  'J、亅的勾': () => byHand([{ x: 0, y: 0 }, { x: 0, y: 160 }, { x: -26, y: 138 }], { closed: false, wobble: 0.006 }), '打勾': () => byHand([{ x: 0, y: 0 }, { x: 36, y: 46 }, { x: 120, y: -70 }], { closed: false, wobble: 0.006 }), 'V': () => byHand([{ x: 0, y: 0 }, { x: 50, y: 110 }, { x: 100, y: 0 }], { closed: false, wobble: 0.006 }), '7': () => byHand([{ x: 0, y: 0 }, { x: 90, y: 0 }, { x: 35, y: 150 }], { closed: false, wobble: 0.006 }),
  '星星': () => byHand(line(5, (i) => { const a = (i * 2 * Math.PI * 2) / 5 - Math.PI / 2; return { x: Math.cos(a) * 100, y: Math.sin(a) * 100 }; }), {}), '寫得很小的字': () => byHand(quad(14, 14))
};
test('手繪形狀修正：該認得的認得，位置大小也對；不像的不亂改', () => {
  seed = 23;
  for (const [want, make] of Object.entries(SHOULD)) {
    let good = 0; const others = {};
    for (let i = 0; i < 200; i++) {
      const pts = make(), r = recognize(pts), got = r ? r.shape || r.kind : '沒認出'; if (got === want) good++; else others[got] = (others[got] || 0) + 1;
      if (got !== want || r.kind !== 'shape') continue; const b = pointsBox(pts), c = { x: r.box.x + r.box.w / 2, y: r.box.y + r.box.h / 2 }; assert.ok(dist(c, { x: b.x + b.w / 2, y: b.y + b.h / 2 }) < Math.hypot(b.w, b.h) * 0.06, want + ' 的中心'); assert.ok(r.score > 0 && r.score <= 1);
    }
    assert.ok(good >= 184, `${want}：200 次認對 ${good} 次，其他是 ${JSON.stringify(others)}`);
  }
  for (const [name, make] of Object.entries(SHOULD_NOT)) { let wrong = 0; for (let i = 0; i < 200; i++) if (recognize(make())) wrong++; assert.ok(wrong <= 6, `${name}：200 次裡有 ${wrong} 次被改掉`); }
  assert.equal(recognize([]), null); assert.equal(recognize([{ x: 1, y: 1 }]), null); assert.equal(recognize([{ x: 1, y: 1 }, { x: 1, y: 1 }]), null);
  // 論文「$1 辨識器」公開的一筆箭頭範本：尖端經過兩次，第二次還衝過頭
  const template = [[68, 222], [89, 208], [118, 191], [146, 178], [168, 167], [183, 156], [171, 153], [150, 154], [135, 158], [151, 154], [179, 147], [200, 144], [199, 149], [186, 167], [171, 187], [164, 196]].map(([x, y]) => ({ x, y })), drawn = recognize(template);
  assert.equal(drawn?.kind, 'arrow'); assert.deepEqual(drawn.from, { x: 68, y: 222 }); assert.ok(dist(drawn.to, { x: 195, y: 148 }) < 16, JSON.stringify(drawn.to));
  // 差一點點就水平的線會拉平
  const flat = recognize(byHand([{ x: 0, y: 0 }, { x: 300, y: 8 }], { closed: false, wobble: 0.002 })); assert.equal(flat.from.y, flat.to.y);
});

test('外框路徑：封閉、包得住筆跡的中心線', () => {
  for (const pts of Object.values(STROKES)) { const s = I.smoothInput(pts, { size: 8 }), poly = I.strokeOutline(s, { size: 8, thinning: 0.6 }); assert.match(I.outlinePath(poly), /^M[^M]+Z$/); const inside = s.slice(3, -3).filter((p) => covered(p, poly)).length; assert.ok(inside >= (s.length - 6) * 0.98, inside + '/' + (s.length - 6)); }
});

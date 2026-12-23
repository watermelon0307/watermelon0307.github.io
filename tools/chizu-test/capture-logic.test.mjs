// 標註與長截圖的計算。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../chizu/modules/capture/marks.mjs';
import { linesOf, join, plan } from '../../chizu/modules/capture/stitch.mjs';
import { unwrap } from '../../chizu/modules/capture/unwrap.mjs';

test('標註：畫、點到、搬、拉大、數字照順序', () => {
  const look = { color: '#e5484d', size: 'm' },
    box = { id: 'a', ...M.drawn('rect', [100, 100], [40, 60], look) };
  assert.deepEqual([box.x, box.y, box.w, box.h], [40, 60, 60, 40]);
  const line = { id: 'b', ...M.drawn('arrow', [0, 0], [100, 4], look, { shift: true }) };
  assert.equal(line.y2, 0, '按著 Shift 要變水平');
  assert.ok(M.hit(line, 50, 1, 2, 4));
  assert.ok(!M.hit(line, 50, 40, 2, 4));
  assert.equal(M.shift(box, 5, 5).x, 45);
  assert.ok(M.tooSmall(M.drawn('rect', [5, 5], [6, 6], look), 2));
  const steps = [1, 2, 3].map((n) => ({ id: 's' + n, t: 'step', n, x: 0, y: 0 }));
  assert.equal(M.nextNumber(steps), 4);
  assert.deepEqual(
    M.renumber([steps[0], steps[2]]).map((m) => m.n),
    [1, 2],
  );
});
test('復原與重做：中間改了新的，後面的就不留', () => {
  let h = M.history({ marks: [], crop: null });
  h = M.push(h, { marks: [1], crop: null });
  h = M.push(h, { marks: [1, 2], crop: null });
  h = M.step(h, -1);
  assert.deepEqual(M.now(h).marks, [1]);
  h = M.step(h, 1);
  assert.deepEqual(M.now(h).marks, [1, 2]);
  h = M.push(M.step(h, -2), { marks: [9], crop: null });
  assert.deepEqual(M.now(h).marks, [9]);
  assert.equal(M.step(h, 1).at, h.at);
});

// 一條很長的頁面，切成有重疊的幾張
const H = 2600,
  W = 240,
  page = (() => {
    const d = new Uint8Array(W * H).fill(250);
    let s = 5;
    const r = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let y = 20; y < H - 20; y += 22) {
      const len = 60 + r() * 160;
      for (let x = 10; x < len; x++) for (let k = 0; k < 9; k++) if (r() > 0.45) d[(y + k) * W + x] = 40 + r() * 60;
    }
    return d;
  })();
const cut = (top, h, head = 0, foot = 0) => {
  const data = new Uint8Array(W * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < W; x++)
      data[y * W + x] =
        y < head ? (x % 30 < 12 ? 90 : 60) : y >= h - foot ? (x % 24 < 10 ? 200 : 120) : page[(top + y - head) * W + x];
  return linesOf({ w: W, h, data });
};
test('長截圖：找得到重疊，接起來跟原本一樣高', () => {
  const a = cut(0, 600),
    b = cut(410, 600),
    j = join(a, b);
  assert.ok(j);
  assert.equal(j.at - j.head, 410);
  assert.equal(plan([600, 600], [j]).height, 1010);
  const parts = [0, 380, 700].map((t) => cut(t, 600, 40, 50)),
    js = parts.slice(1).map((p, i) => join(parts[i], p));
  assert.ok(js.every(Boolean));
  assert.deepEqual(
    js.map((x) => x.at - x.head),
    [380, 320],
  );
  assert.ok(
    js.every((x) => x.head >= 40 && x.head < 70 && x.foot >= 50 && x.foot < 80),
    JSON.stringify(js),
  );
  assert.ok(Math.abs(plan([600, 600, 600], js).height - (700 + 510 + 90)) <= 2);
});
test('折行接回來：段落接起來，清單和收據照原本一行一行', () => {
  const rows = (list, w) =>
      list.map((text, i) => ({ text, box: { x: 20, y: 20 + i * 44, w: w?.[i] || 24 * [...text].length, h: 24 } })),
    run = (list, w) => {
      const l = rows(list, w);
      return unwrap(l.map((r) => r.text).join('\n'), l).split('\n');
    };
  assert.deepEqual(run(['光反應在類囊體膜上進行，產生能量和還原力；碳反應', '在基質中進行。']), [
    '光反應在類囊體膜上進行，產生能量和還原力；碳反應在基質中進行。',
  ]);
  assert.deepEqual(run(['Please bring the updated budget sheet and three', 'examples of feedback.'], [560, 250]), [
    'Please bring the updated budget sheet and three examples of feedback.',
  ]);
  const list = [
    '12/25 交國文作業第三課的學習單和心得',
    '12/26 英文小考第三課到第五課的單字量',
    '拿鐵咖啡大杯\u3000135',
    '抹茶拿鐵中杯\u3000290',
  ];
  assert.deepEqual(run(list), list);
  assert.equal(unwrap('專題請於 12 月 28 日（一）\n晚上 23:59 前上傳'), '專題請於 12 月 28 日（一）晚上 23:59 前上傳');
});
test('長截圖：完全不相干的兩張不硬接', () => {
  assert.equal(join(cut(0, 500), cut(1700, 500)), null);
  assert.equal(plan([500, 500], [null]).height, 1000);
});

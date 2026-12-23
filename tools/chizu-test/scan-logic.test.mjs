// 掃描的計算：找四角、拉正、去陰影、PDF。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../chizu/modules/scan/geometry.mjs';
import { findPaper } from '../../chizu/modules/scan/detect.mjs';
import { enhance, guessLook, LOOKS } from '../../chizu/modules/scan/enhance.mjs';
import { scanPDF, paperOf } from '../../chizu/modules/scan/pdf.mjs';
import { desk } from './scan-kit.mjs';
const off = (a, b) => Math.max(...a.map((p, i) => G.dist(p, b[i])));

test('四角排成左上、右上、右下、左下；投影來回對得上', () => {
  const q = [
    [10, 12],
    [210, 30],
    [190, 300],
    [22, 280],
  ];
  assert.deepEqual(G.order([q[2], q[0], q[3], q[1]]), q);
  assert.ok(G.convex(q));
  assert.ok(!G.convex([q[0], q[2], q[1], q[3]]));
  const m = G.homography(G.fullQuad(100, 140), q);
  G.fullQuad(100, 140).forEach((p, i) => assert.ok(G.dist(G.project(m, ...p), q[i]) < 1e-6));
  assert.equal(G.areaOf(G.fullQuad(10, 20)), 200);
});
test('桌上的紙：深色桌、白桌、歪的、斜的都找得到，誤差在幾點以內', () => {
  for (const [name, o] of Object.entries({
    正的: {
      quad: [
        [260, 60],
        [690, 64],
        [700, 660],
        [254, 652],
      ],
    },
    歪的: {
      quad: [
        [330, 40],
        [760, 150],
        [610, 690],
        [180, 570],
      ],
    },
    斜拍: {
      quad: [
        [330, 110],
        [650, 116],
        [800, 650],
        [170, 640],
      ],
    },
    白桌: {
      quad: [
        [250, 70],
        [700, 90],
        [680, 650],
        [240, 630],
      ],
      desk: [205, 200, 194],
      paper: [246, 244, 240],
    },
    陰影很重: {
      quad: [
        [240, 80],
        [720, 60],
        [740, 640],
        [220, 650],
      ],
      shade: 0.55,
    },
  })) {
    const img = desk(o),
      r = findPaper(img);
    assert.ok(r, name + '：沒找到');
    assert.ok(off(r.quad, img.quad) < 7, `${name}：差 ${off(r.quad, img.quad).toFixed(1)} 點`);
  }
});
test('沒有紙的照片不亂猜', () => {
  const img = desk({
      quad: [
        [1200, 1200],
        [1300, 1200],
        [1300, 1300],
        [1200, 1300],
      ],
    }),
    r = findPaper(img);
  assert.ok(!r || r.score < 0.72, JSON.stringify(r));
});
test('拉正之後長寬比接近真的紙，轉方向正確', () => {
  const s = G.sizeOf(
    [
      [100, 100],
      [310, 100],
      [310, 397],
      [100, 397],
    ],
    500,
    500,
  );
  assert.ok(Math.abs(s.h / s.w - Math.SQRT2) < 0.01, JSON.stringify(s));
  const img = {
      w: 3,
      h: 2,
      data: new Uint8ClampedArray([1, 0, 0, 255, 2, 0, 0, 255, 3, 0, 0, 255, 4, 0, 0, 255, 5, 0, 0, 255, 6, 0, 0, 255]),
    },
    red = (i) => [...i.data].filter((_, k) => k % 4 === 0);
  assert.deepEqual(
    [G.turn(img, 90).w, red(G.turn(img, 90)), red(G.turn(img, 180)), red(G.turn(img, 270))],
    [2, [4, 1, 5, 2, 6, 3], [6, 5, 4, 3, 2, 1], [3, 6, 2, 5, 1, 4]],
  );
});
test('去陰影：紙變白、字還是黑的；五種樣子都做得出來', () => {
  const img = desk({
      quad: [
        [200, 60],
        [760, 60],
        [760, 660],
        [200, 660],
      ],
      shade: 0.5,
    }),
    s = G.sizeOf(img.quad, img.w, img.h, 600),
    flat = G.warp(img, img.quad, s.w, s.h),
    copy = () => ({ ...flat, data: flat.data.slice() }),
    at = (i, u, v) => {
      const p = (Math.round(v * i.h) * i.w + Math.round(u * i.w)) * 4;
      return i.data[p + 1];
    };
  const doc = enhance(copy(), 'doc');
  for (const u of [0.05, 0.5, 0.95]) assert.ok(at(doc, u, 0.05) > 236, `紙在 ${u} 的地方是 ${at(doc, u, 0.05)}`);
  let dark = 255;
  for (let x = 0; x < doc.w; x++)
    for (let y = 0; y < doc.h; y += 3) dark = Math.min(dark, doc.data[(y * doc.w + x) * 4]);
  assert.ok(dark < 70, '字變淡了 ' + dark);
  assert.equal(guessLook(flat), 'doc');
  for (const l of LOOKS) assert.equal(enhance(copy(), l.v).data.length, flat.data.length);
  assert.deepEqual(enhance(copy(), 'raw').data, flat.data);
});
test('PDF：一頁一張圖、看不見的字、目錄位置都對', () => {
  const jpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 141, 0, 100, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9,
    ]),
    pdf = scanPDF(
      [
        { jpeg, w: 1000, h: 1414, look: 'doc', lines: [['芝芝 PDF', 100, 100, 400, 40]] },
        { jpeg, w: 400, h: 1600, look: 'receipt' },
      ],
      { title: '會議紀錄' },
    ),
    s = Buffer.from(pdf).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.5') && s.trimEnd().endsWith('%%EOF'));
  assert.match(s, /\/Count 2/);
  assert.match(s, /\/Width 100 \/Height 141/);
  const start = +/startxref\n(\d+)/.exec(s)[1];
  assert.equal(s.slice(start, start + 4), 'xref');
  s.slice(start)
    .split('\n')
    .slice(3)
    .filter((l) => / n ?$/.test(l))
    .forEach((l, i) =>
      assert.ok(s.slice(+l.slice(0, 10)).startsWith(`${i + 1} 0 obj`), '第 ' + (i + 1) + ' 個物件的位置不對'),
    );
  assert.deepEqual(paperOf({ w: 1000, h: 1414 }).map(Math.round), [595, 842]);
  assert.equal(Math.round(paperOf({ w: 400, h: 1600, look: 'receipt' })[0]), 227);
});

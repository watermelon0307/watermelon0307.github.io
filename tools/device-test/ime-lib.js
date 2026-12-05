/* 內建輸入法測試共用：在 Node 裡讀 os/ime/data/*.bin、載入引擎（不用瀏覽器）。檔名不是 *.test.js，所以不會被當成測試檔跑。 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '../..');
const core = require(path.join(ROOT, 'os/ime/ime.js'));
const cache = {};

function file(name) { return path.join(ROOT, 'os/ime/data', name + '.bin'); }
function raw(name) { return fs.readFileSync(file(name)); }
function data(name) {
  if (!cache[name]) {
    const b = raw(name), u = zlib.gunzipSync(b.subarray(8));
    cache[name] = core.unpack(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength));
  }
  return cache[name];
}
const mod = (name) => require(path.join(ROOT, 'os/ime', name + '.js'));
/* 把一串按鍵餵給引擎；空白＝SPACE、\n＝ENTER、\b＝BS。回傳 { out: 送出的字, last: 最後的狀態 } */
function type(engine, keys) {
  let out = '', last = null;
  for (const ch of keys) { last = engine.feed(ch === ' ' ? 'SPACE' : ch === '\n' ? 'ENTER' : ch === '\b' ? 'BS' : ch); out += last.commit || ''; }
  return { out, last };
}

/* ---------- 手寫：用範本自己「寫」出測試筆跡 ----------
   沒有真人的筆跡資料可以放進倉庫，所以測試集是把每個字的筆畫中線加上變形做出來的（固定亂數種子，每次結果一樣）：
   整體縮放／傾斜／旋轉、每一筆各自位移與縮放、平滑的抖動＋逐點雜訊、重新取樣；
   sloppy 再加：變形加大、連筆（相鄰兩筆接成一筆）、兩筆順序對調、某一筆方向寫反、筆尾沒寫完。
   這比真人的字規矩，數字會偏樂觀（docs/ime.md 有說明）。 */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hwStrokes(d, i) {   // 第 i 個字的筆畫（0…255 座標）
  const s = d.s; if (!d._s0) { d._s0 = new Uint32Array(s.code.length + 1); for (let k = 0; k < s.code.length; k++) d._s0[k + 1] = d._s0[k] + s.sc[k]; d._p0 = new Uint32Array(s.np.length + 1); for (let k = 0; k < s.np.length; k++) d._p0[k + 1] = d._p0[k] + s.np[k]; }
  const out = [];
  for (let k = d._s0[i]; k < d._s0[i + 1]; k++) { const st = []; for (let j = 0; j < s.np[k]; j++) st.push([s.pts[(d._p0[k] + j) * 2], s.pts[(d._p0[k] + j) * 2 + 1]]); out.push(st); }
  return out;
}
function hwWrite(strokes, seed, sloppy) {
  const R = rng(seed), u = (a) => (R() * 2 - 1) * a, k = sloppy ? 1.7 : 1, SIZE = 200 / 255;
  const sx = 1 + u(0.13 * k), sy = 1 + u(0.13 * k), sh = u(0.11 * k), rot = u(0.07 * k), cs = Math.cos(rot), sn = Math.sin(rot);
  let out = strokes.map((st) => {
    const ox = u(5 * k), oy = u(5 * k), sc = 1 + u(0.06 * k), cx = st.reduce((a, p) => a + p[0], 0) / st.length, cy = st.reduce((a, p) => a + p[1], 0) / st.length;
    const f1 = 0.5 + R() * 1.5, p1 = R() * 6.28, a1 = u(3.2 * k), f2 = 0.5 + R() * 1.5, p2 = R() * 6.28, a2 = u(3.2 * k);
    const dense = [];   // 先加密成一串點
    for (let j = 1; j < st.length; j++) { const [ax, ay] = st[j - 1], [bx, by] = st[j], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (2.5 + R() * 4))); for (let q = j === 1 ? 0 : 1; q <= n; q++) dense.push([ax + (bx - ax) * q / n, ay + (by - ay) * q / n]); }
    if (!dense.length) dense.push(st[0].slice());
    if (sloppy && dense.length > 6 && R() < 0.25) dense.length = Math.max(4, Math.round(dense.length * (0.86 + R() * 0.1)));   // 筆尾沒寫完
    return dense.map(([x, y], j) => {
      const t = j / Math.max(1, dense.length - 1);
      let X = cx + (x - cx) * sc + ox + a1 * Math.sin(f1 * 6.28 * t + p1) + u(0.7 * k), Y = cy + (y - cy) * sc + oy + a2 * Math.sin(f2 * 6.28 * t + p2) + u(0.7 * k);
      X -= 127; Y -= 127; X = X * sx + Y * sh; Y = Y * sy;
      return [(X * cs - Y * sn) * SIZE + 110, (X * sn + Y * cs) * SIZE + 110];
    });
  });
  if (sloppy) {
    if (out.length > 2 && R() < 0.35) { const i = Math.floor(R() * (out.length - 1)); const t = out[i]; out[i] = out[i + 1]; out[i + 1] = t; }   // 筆順對調
    if (R() < 0.12) { const i = Math.floor(R() * out.length); out[i] = out[i].slice().reverse(); }                                               // 寫反
    const m = [];   // 連筆
    for (let i = 0; i < out.length; i++) {
      const prev = m[m.length - 1], cur = out[i];
      if (prev && R() < 0.25 && Math.hypot(prev[prev.length - 1][0] - cur[0][0], prev[prev.length - 1][1] - cur[0][1]) < 90) m[m.length - 1] = prev.concat(cur); else m.push(cur);
    }
    out = m;
  }
  return out;
}
/* 測試用的字：依字頻排序後每隔 step 個取一個（繁體輸出時跳過簡體專用字） */
function hwSample(d, opt) {
  opt = opt || {}; const s = d.s, ids = [];
  for (let i = 0; i < s.code.length; i++) if (s.freq[i] < 255 && s.info[i] !== (opt.script === 'hans' ? 1 : 2)) ids.push(i);
  ids.sort((a, b) => s.freq[a] - s.freq[b] || a - b);
  const out = []; for (let i = opt.from || 0; i < Math.min(ids.length, opt.to || 3000); i += opt.step || 3) out.push(ids[i]);
  return out;
}
module.exports = { ROOT, core, file, raw, data, mod, type, rng, hwStrokes, hwWrite, hwSample };

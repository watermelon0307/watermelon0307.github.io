// 拼貼的版型：照片與幾句話 → 一頁排好的東西。純計算，不碰畫面；同樣的材料永遠排出同樣的一頁。
//
//   compose('film', { photos, title, lines, size, at }) → { bg, els: { e_p0: {…}, e_t: {…} } }
//   photos：[{ id, w, h, at, text }]　lines：最多四句　size：'a' 1080×1350、'b' 1080×1920
//
// 一個元件（x、y 是中心；單位是輸出圖的點；r 是角度；z 大的在上面）：
//   照片 { t:'p', b 檔案編號, w0, h0 原圖大小, x, y, w, h, r, z, f 邊框, cx, cy 看照片的哪裡(0–1), ck 放大, cap 下面的字, no 角落的數字, n 第幾張 }
//   字   { t:'t', s, x, y, w 寬（直排是高）, r, z, f 字體, fs 大小, c 顏色, a 對齊, v 直排, b 粗, ls 字距, lh 行高, top 是 1 時 y＝最上面, role }
//   圖樣 { t:'d', g 哪一種, x, y, w, h, r, z, c, v 內容, lock 版型的底（不會被拖走） }
//   手寫 { t:'i', d 線條, vw, vh, x, y, w, h, r, z, c, sw }
// role 是 title／sub／n0–n3 的字、有 n 的照片，換版型時會帶過去；其他使用者自己加的留在原位。
export const SIZES = { a: [1080, 1350], b: [1080, 1920] };
export const LAYOUTS = [
  ['blank', '留白'], ['film', '底片'], ['post', '明信片'], ['month', '月曆'], ['stack', '拍立得'],
  ['paper', '報紙'], ['ticket', '票根'], ['techo', '手帳'], ['stamps', '郵票'], ['full', '滿版']
];
export const INKS = ['#27313D', '#5D6B7B', '#FFFFFF', '#8E4A4F', '#B7793B', '#4C6F5B', '#3F628A', '#6B5A83'];
export const PAPERS = ['#FBFAF7', '#F3ECDF', '#E4EAF0', '#F3E3E2', '#E1EAE1', '#D9C3A5', '#4B5A6A', '#1C2330'];
export const dark = (c) => { const n = parseInt(String(c).slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) < 130; };

const two = (n) => String(n).padStart(2, '0');
export const dot = (t) => { const d = new Date(t); return d.getFullYear() + '.' + two(d.getMonth() + 1) + '.' + two(d.getDate()); };
const md = (t) => { const d = new Date(t); return two(d.getMonth() + 1) + '.' + two(d.getDate()); };
const clock = (t) => { const d = new Date(t); return two(d.getHours()) + ':' + two(d.getMinutes()); };
const same = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
/** 這些照片的日期：一天就寫一天，不然寫起訖 */
export function range(photos) { const at = photos.map((p) => p.at).filter(Boolean).sort((a, b) => a - b); if (!at.length) return dot(Date.now()); const a = at[0], z = at[at.length - 1]; return same(a, z) ? dot(a) : dot(a) + ' – ' + (new Date(a).getFullYear() === new Date(z).getFullYear() ? md(z) : dot(z)); }
const ratio = (p) => Math.max(.55, Math.min(1.9, (p.w || 1) / (p.h || 1)));
/** 固定的「亂數」：每一張的歪斜都一樣，重新整理不會變 */
const jit = (i, k = 1) => { const v = Math.sin((i + 1) * 127.1 * k + 31.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

/** 把照片排進一個框：一列一列、每列一樣高、剛好填滿。回傳 [{ p, x, y, w, h }]（左上角座標） */
export function pack(photos, X, Y, W, H, gap = 10) {
  let best = null; const n = photos.length;
  const rowsOf = (k) => { const total = photos.reduce((s, p) => s + ratio(p), 0), aim = total / k, rows = [[]]; let sum = 0; photos.forEach((p, i) => { const r = ratio(p), left = n - i, need = k - rows.length; if (rows[rows.length - 1].length && need > 0 && (sum + r / 2 > aim || left <= need)) { rows.push([]); sum = 0; } rows[rows.length - 1].push(p); sum += r; }); return rows; };
  for (let k = 1; k <= Math.min(n, 6); k++) {
    const rows = rowsOf(k), hs = rows.map((r) => (W - gap * (r.length - 1)) / r.reduce((s, p) => s + ratio(p), 0)), sum = hs.reduce((a, b) => a + b, 0) + gap * (rows.length - 1), off = Math.abs(Math.log(sum / H));
    if (!best || off < best.off) best = { rows, hs, sum, off };
  }
  const fit = (H - gap * (best.rows.length - 1)) / best.hs.reduce((a, b) => a + b, 0), out = []; let y = Y;
  best.rows.forEach((r, i) => { const hh = best.hs[i] * fit, whole = r.reduce((s, p) => s + ratio(p), 0), w1 = W - gap * (r.length - 1); let x = X; for (const p of r) { const w = w1 * ratio(p) / whole; out.push({ p, x, y, w, h: hh }); x += w + gap; } y += hh + gap; });
  return out;
}

class Sheet {
  constructor(o) { Object.assign(this, o); [this.W, this.H] = SIZES[o.size] || SIZES.a; this.els = {}; this.z = 1; this.nd = 0; this.when = range(o.photos); this.title = (o.title || '').trim(); this.lines = (o.lines || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 4); }
  paper(c, k = 'plain') { this.bg = { c, k }; this.ink = dark(c) ? '#F6F3EC' : '#27313D'; this.soft = dark(c) ? '#B9C1CC' : '#5D6B7B'; }
  photo(p, x, y, w, h, o = {}) { const n = this.photos.indexOf(p); this.els['e_p' + n] = { t: 'p', b: p.id, w0: p.w, h0: p.h, x: x + w / 2, y: y + h / 2, w, h, r: 0, z: this.z++, n, ...(p.at ? { at: p.at } : {}), ...(p.text ? { text: p.text } : {}), ...o }; }
  text(role, s, x, y, w, o = {}) { if (!s) return; this.els['e_' + role] = { t: 't', role, s, x: x + w / 2, y, w, top: 1, r: 0, z: 200 + this.z++, f: 'serif', fs: 34, c: this.ink, a: 'left', lh: 1.6, ...o }; }
  /** 直排：x 是左緣、h 是可以寫多長 */
  tall(role, s, x, y, h, o = {}) { if (!s) return; const fs = o.fs || 34; this.els['e_' + role] = { t: 't', role, s, x: x + fs * .8, y, w: h, v: 1, top: 1, r: 0, z: 200 + this.z++, f: 'serif', fs, c: this.ink, a: 'left', lh: 1.6, ...o }; }
  art(k, x, y, w, h, o = {}) { this.els['e_d' + this.nd++] = { t: 'd', g: k, x: x + w / 2, y: y + h / 2, w, h, r: 0, z: this.z++ / 100, lock: 1, ...o }; }   // 版型的底一律在照片下面
}

const L = {
  // 一張很大，其他的退到旁邊；標題直排
  blank(s) {
    const { W, H, photos } = s; s.paper('#FBFAF7'); const wide = photos.reduce((a, b, i) => (i < 4 && ratio(b) > ratio(a) ? b : a), photos[0]), tall = ratio(wide) < 1, rest = photos.filter((p) => p !== wide), m = 84;
    const x = tall ? 300 : 236, w = W - x, h = Math.min(H * (rest.length > 5 ? .5 : .58), w / Math.max(tall ? .8 : 1.02, Math.min(1.3, ratio(wide)))); s.photo(wide, x, 96, w, h);
    s.tall('title', s.title || s.when, m, 96, h, { fs: [...(s.title || s.when)].length > 9 ? 54 : 68, ls: 6, b: 1, lh: 1.25 });
    const y = 96 + h + 40, cols = rest.length > 5 ? Math.ceil(rest.length / 2) : Math.max(3, rest.length), g = 14, nl = s.lines.length ? 40 + s.lines.length * 58 : 0, rr = rest.length ? Math.ceil(rest.length / cols) : 1, cw = Math.min((W - x - m - g * (cols - 1)) / cols, 300, (H - y - 90 - nl) / rr - g); rest.forEach((p, i) => s.photo(p, x + (i % cols) * (cw + g), y + Math.floor(i / cols) * (cw + g), cw, cw));
    const rows = rest.length ? rr : 0; let ty = y + rows * (cw + g) + 26;
    s.lines.forEach((t, i) => { s.text('n' + i, t, x, ty, W - x - m, { fs: 30, c: s.soft }); ty += 48 * Math.ceil([...t].length * 30 / (W - x - m)) + 8; });
    if (s.title) s.tall('sub', s.when, m + 14, H - 390, 300, { fs: 25, f: 'latin', a: 'right', c: s.soft, ls: 1, lh: 1.3 });
  },
  // 一條一條的底片，孔和格子號碼都在
  film(s) {
    const { W, H, photos } = s, n = photos.length, k = n <= 4 ? 1 : n <= 8 ? 2 : 3, room = k === 1 ? 600 : 800, sw = (room - 34 * (k - 1)) / k, fw = sw * .74, per = Math.ceil(n / k); s.paper('#E9E6DF');
    const x0 = 64, gap = 20, tilt = k === 1 ? -2.2 : 0;
    for (let c = 0; c < k; c++) {
      const mine = photos.slice(c * per, c * per + per), x = x0 + c * (sw + 34), lean = (c % 2 ? 46 : -30) * (k > 1), fh = Math.min(fw * 1.5, (H + 40 - gap * per) / per), full = mine.length * (fh + gap), y0 = (H - full) / 2 + lean, first = c * per + 1;
      s.art('film', x, -80, sw, H + 160, { r: tilt, v: { from: first, y: y0 + 80, step: fh + gap, n: mine.length } });
      mine.forEach((p, i) => { const py = y0 + gap / 2 + i * (fh + gap), a = tilt * Math.PI / 180, dx = -((py + fh / 2) - H / 2) * Math.sin(a); s.photo(p, x + (sw - fw) / 2 + dx, py, fw, fh, { r: tilt }); });
    }
    const tx = x0 + room + 40, tw = W - tx - 50; const len = [...(s.title || s.when)].reduce((q, c) => q + (c > '\u2e80' ? 1.12 : .62), 0); s.tall('title', s.title || s.when, tx + tw - 100, 110, H * .6, { fs: Math.min(76, H * .58 / len), b: 1, ls: 6, lh: 1.2 });
    s.lines.slice(0, k === 1 ? 4 : 1).forEach((t, i) => s.tall('n' + i, t, k === 1 ? tx + tw - 180 - i * 58 : tx + tw - 160 - i * 52, 118, H * (k === 1 ? .6 : .56), { fs: k === 1 ? 30 : 26, c: s.soft }));
    if (s.title) s.tall('sub', s.when, tx + tw - 74, H - 410, 320, { fs: 25, f: 'latin', a: 'right', c: s.soft, ls: 1, lh: 1.3 });
  },
  // 上面是正面、下面是寫了字的背面，貼著郵票蓋了章
  post(s) {
    const { W, H, photos } = s, stamp = photos.length > 1 ? photos[photos.length - 1] : null, front = stamp ? photos.slice(0, -1) : photos, big = s.size === 'b'; s.paper('#CFD9E1'); const fh = big ? 900 : 700, by = big ? 1040 : 742, bh = big ? 720 : 530;
    s.art('card', 60, 64, W - 120, fh, { r: -.8, c: '#FFFFFF' }); for (const q of pack(front, 88, 92, W - 176, fh - 56, 8)) s.photo(q.p, q.x, q.y, q.w, q.h, { r: -.8 });
    if (front.length > 1) for (const q of pack(front, 88, 92, W - 176, fh - 56, 8)) { const e = s.els['e_p' + photos.indexOf(q.p)], a = -.8 * Math.PI / 180, dx = e.x - W / 2, dy = e.y - (64 + fh / 2); e.x = W / 2 + dx * Math.cos(a) - dy * Math.sin(a); e.y = 64 + fh / 2 + dx * Math.sin(a) + dy * Math.cos(a); }
    s.art('postback', 84, by, W - 168, bh, { r: 1.2, c: '#FBF7EE' });
    if (stamp) { const h = big ? 190 : 164, w = 140; s.photo(stamp, W - 84 - 46 - w, by + 40, w, h, { f: 'stamp', r: 1.2 }); }
    s.art('mark', W - 84 - 330, by + 62, 230, 150, { r: -9, c: '#4A5E78', v: s.when.slice(0, 10), z: 150, lock: 0 });
    s.text('title', s.title || '寄給你', 598, by + bh * .64 - 72, 340, { fs: 46, b: 1, r: 1.2, lh: 1.3 }); s.text('sub', s.when, 598, by + bh * .86 - 44, 340, { fs: 26, f: 'latin', c: s.soft, r: 1.2, ls: 1 });
    let y = by + 62; const lines = s.lines.length ? s.lines : photos.map((p) => p.text).filter(Boolean).slice(0, 3); lines.forEach((t, i) => { s.text('n' + i, t, 132, y, 400, { fs: 34, f: 'hand', r: 1.2, lh: 1.55 }); y += 53 * Math.ceil([...t].length * 35 / 400) + 14; });
  },
  // 照片貼在自己那一天
  month(s) {
    const { W, H, photos } = s, by = new Map(); s.paper('#F6F1E8'); for (const p of photos) { const d = new Date(p.at || Date.now()), k = d.getFullYear() * 12 + d.getMonth(); by.set(k, [...(by.get(k) || []), p]); }
    const [ym] = [...by].sort((a, b) => b[1].length - a[1].length || b[0] - a[0])[0], y = Math.floor(ym / 12), m = ym % 12, lead = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), weeks = Math.ceil((lead + days) / 7), used = new Map(), top = [];
    const star = photos.reduce((a, b) => (ratio(b) > ratio(a) ? b : a), photos[0]);
    for (const p of photos) { const d = new Date(p.at || Date.now()); if (p !== star && d.getFullYear() * 12 + d.getMonth() === ym && !used.has(d.getDate())) used.set(d.getDate(), p); else top.push(p); }
    const x0 = 70, cw = (W - 140) / 7, gh = Math.min(cw * 1.12, (H * .47) / weeks), gy = H - 84 - gh * weeks, ph = gy - 330;
    for (const q of pack(top, 0, 0, W, ph, 8)) s.photo(q.p, q.x, q.y, q.w, q.h);
    s.text('month', String(m + 1), 62, ph + 16, 260, { fs: 210, f: 'latin', b: 1, lh: 1, ls: -6 }); s.text('title', s.title || y + ' 年', 330, ph + 58, W - 400, { fs: 54, b: 1, a: 'right', lh: 1.3 });
    s.text(s.lines.length ? 'n0' : 'sub', s.lines[0] || (s.title ? String(y) : ''), 330, ph + 136, W - 400, { fs: 28, a: 'right', c: s.soft, lh: 1.5 });
    s.art('month', x0, gy - 58, W - 140, gh * weeks + 58, { v: { y, m, h: gh, head: 58 } });
    for (const [d, p] of used) { const i = lead + d - 1; s.photo(p, x0 + (i % 7) * cw + 5, gy + Math.floor(i / 7) * gh + 5, cw - 10, gh - 10, { no: String(d) }); }
  },
  // 一疊歪歪的拍立得，下面寫字
  stack(s) {
    const { W, H, photos } = s, n = photos.length, cols = n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), top = 196; s.paper('#D8E0E4'); const cw = (W - 60) / cols, ch = (H - top - (s.lines.length ? 150 : 50)) / rows, w = Math.min(cw * (cols === 2 ? .96 : .98), ch / 1.27), hh = w * 1.2;
    photos.forEach((p, i) => { const row = Math.floor(i / cols), left = Math.min(cols, n - row * cols), c = i % cols, x = 30 + cw * (c + .5) + (cols - left) * cw / 2 + jit(i) * 14, y = top + ch * (row + .5) + jit(i, 2) * 16; s.photo(p, x - w / 2, y - hh / 2, w, hh, { f: 'polaroid', r: jit(i, 3) * 5.5, cap: p.text ? [...p.text].slice(0, 12).join('') : p.at ? md(p.at) : '' }); });
    s.text('title', s.title || s.when, 70, 66, W - 140, { fs: 72, f: 'hand', a: 'center', b: 1, lh: 1.25 }); if (s.title && !s.lines.length) s.text('sub', s.when, 70, 160, W - 140, { fs: 26, f: 'latin', a: 'center', c: s.soft, ls: 2, lh: 1.3 });
    s.lines.slice(0, 2).forEach((t, i) => s.text('n' + i, t, 90, H - 132 + i * 52, W - 180, { fs: 32, f: 'hand', a: 'center', c: s.ink, lh: 1.4 }));
  },
  // 報頭、頭條、分欄
  paper(s) {
    const { W, H, photos } = s, m = 62, w = W - m * 2, d = new Date(Math.max(...photos.map((p) => p.at || 0)) || Date.now()); s.paper('#F3F0E8'); const [head, ...rest] = photos, th = 168;
    s.text('title', s.title || '我們的日子', m, 52, w, { fs: Math.min(118, w / Math.max(4, [...(s.title || '我們的日子')].length) * .92), b: 1, a: 'center', ls: 8, lh: 1.2 });
    s.art('rule2', m, 52 + th, w, 12, { c: '#27313D' }); s.text('sub', s.when, m, 52 + th + 22, w, { fs: 26, f: 'latin', ls: 1, lh: 1.2 }); s.text('day', '星期' + '日一二三四五六'[d.getDay()], m, 52 + th + 20, w, { fs: 25, a: 'right', lh: 1.3 }); s.art('rule', m, 52 + th + 68, w, 3, { c: '#27313D' });
    const y = 52 + th + 96, col = 300, g = 32, mw = s.lines.length > 1 ? w - col - g : w, lone = !rest.length, hh = lone ? H - y - 160 : Math.min(H * (rest.length > 5 ? .3 : .38), mw / Math.max(.95, ratio(head) * .92)); s.photo(head, m, y, mw, hh, { f: 'news' });
    if (s.lines.length > 1) { s.art('rule', m + mw + g / 2 - 1, y, 2, hh, { c: '#A9A59A' }); let ty = y - 8; s.text('n0', s.lines[0], m + mw + g, ty, col, { fs: 42, b: 1, lh: 1.4 }); ty += 59 * Math.ceil([...s.lines[0]].length * 43 / col) + 16; const more = s.lines.slice(1).join('\n'); s.text('n1', more, m + mw + g, ty, col, { fs: 27, lh: 1.75, a: 'justify' }); }
    let y2 = y + hh + 24; if (s.lines.length === 1) { s.text('n0', s.lines[0], m, y2 - 8, w, { fs: 44, b: 1, lh: 1.4 }); y2 += 62 * Math.ceil([...s.lines[0]].length * 45 / w) + 14; } else if (head.text) { s.text('c0', head.text, m, y2 - 12, mw, { fs: 24, c: s.soft, lh: 1.5 }); y2 += 42; }
    if (!lone) { s.art('rule', m, y2, w, 2, { c: '#A9A59A' }); y2 += 26; const cols = rest.length === 1 ? 1 : rest.length === 2 || rest.length === 4 ? 2 : rest.length > 9 ? 4 : 3, rows = Math.ceil(rest.length / cols), cw = (w - g * (cols - 1)) / cols, said = rest.some((p) => p.text), ch = (H - y2 - 58) / rows, ph = ch - (said ? 66 : 26);
      rest.forEach((p, i) => { const c = i % cols, r = Math.floor(i / cols), left = rest.length - r * cols, span = left < cols && left === 1 ? w : cw, x = m + c * (cw + g), py = y2 + r * ch; s.photo(p, x, py, span, ph, { f: 'news' }); if (p.text) s.text('c' + (i + 1), [...p.text].slice(0, Math.floor(span / 24)).join(''), x, py + ph + 8, span, { fs: 23, c: s.soft, lh: 1.5 }); if (c && !r) s.art('rule', x - g / 2 - 1, y2, 2, ch * rows - 26, { c: '#A9A59A' }); }); }
  },
  // 一張一張撕下來的票
  ticket(s) {
    const { W, H, photos } = s, n = photos.length, k = Math.min(n, s.size === 'b' ? 5 : 4), top = 190, gap = 26, th = (H - top - 70 - gap * (k - 1)) / k, tint = ['#F6EAD8', '#DDE8EC', '#F0DEDB', '#DFE8DA', '#E6E0EC']; s.paper('#3D4B5C');
    s.text('title', s.title || s.when, 72, 62, W - 144, { fs: 64, b: 1, ls: 3, lh: 1.3 }); const groups = Array.from({ length: k }, () => []); photos.forEach((p, i) => groups[Math.floor(i * k / n)].push(p)); let no = 0;
    groups.forEach((g, i) => {
      const y = top + i * (th + gap), x = 56, w = W - 112, stub = 172, line = s.lines[i] || g.find((p) => p.text)?.text || ''; s.art('ticket', x, y, w, th, { c: tint[i % tint.length], v: { cut: w - stub, no: two(i + 1) } });
      const pw = (w - stub) * (line ? .6 : .72) - 30; for (const q of pack(g, x + 40, y + 26, pw, th - 52, 8)) s.photo(q.p, q.x, q.y, q.w, q.h); no++;
      const tx = x + 40 + pw + 26, tw = w - stub - pw - 90, at = g[0].at || Date.now(); s.text('w' + i, md(at), tx, y + 34, tw, { fs: Math.min(60, tw / 2.7), f: 'latin', b: 1, lh: 1.1, c: '#27313D' }); s.text('y' + i, clock(at), tx, y + 34 + Math.min(60, tw / 2.7) * 1.1 + 6, tw, { fs: 26, f: 'latin', c: '#5D6B7B', lh: 1.3 });
      if (line) s.text('n' + i, line, tx, y + 34 + Math.min(60, tw / 2.7) * 1.1 + 52, tw, { fs: 28, lh: 1.5, c: '#27313D' });
    });
  },
  // 直的時間線：紙膠帶、時間、手寫
  techo(s) {
    const { W, H } = s, photos = [...s.photos].sort((a, b) => (a.at || 0) - (b.at || 0)), n = photos.length, oneDay = photos.every((p) => same(p.at || 0, photos[0].at || 0)), dense = n > 5, rows = dense ? Math.ceil(n / 2) : n, top = 70, bh = (H - top - 60) / rows; s.paper('#F7F1E4', 'grid');
    const ax = 208, right = W - 168; s.art('rule', ax, top + 20, 3, H - top - 90, { c: '#B9A88C' });
    s.tall('title', s.title || (oneDay ? dot(photos[0].at || Date.now()) : s.when), W - 140, 80, H - 300, { fs: 66, f: 'hand', b: 1, ls: 6, lh: 1.2 }); const tape = ['#A9C3CC', '#E2B9AE', '#C5CDA6', '#C9BBD6'];
    let last = 0; for (let r = 0; r < rows; r++) {
      const g = dense ? photos.slice(r * 2, r * 2 + 2) : [photos[r]], y = top + r * bh, at = g[0].at || Date.now(); s.art('dot', ax - 8, y + 34, 19, 19, { c: '#B9765A' }); s.text('w' + r, oneDay ? clock(at) : same(at, last) ? clock(at) : md(at), 48, y + 22, 140, { fs: 34, f: 'latin', b: 1, a: 'right', lh: 1.2 }); last = at;
      const X = ax + 44, whole = right - X; if (dense) g.forEach((p, i) => { const w = (whole - 20) / 2, hh = Math.min(bh - 34, w / Math.max(.8, ratio(p))); s.photo(p, X + i * (w + 20), y + 8 + (i % 2) * 14, w, hh, { r: jit(r * 2 + i, 3) * 1.8, f: 'white' }); });
      else { const p = g[0], note = s.lines[r] || p.text || '', w = Math.min(whole * (note ? .66 : .86), (bh - 44) * Math.min(1.45, ratio(p))), hh = Math.min(bh - 44, w / Math.max(.72, ratio(p))), flip = r % 2 && !note, x = flip ? X + whole - w : X; s.photo(p, x, y + 10, w, hh, { r: jit(r, 3) * 2, f: 'white' }); s.art('washi', x + w / 2 - 74 + jit(r) * 50, y - 6, 148, 38, { r: jit(r, 5) * 8, c: tape[r % 4], z: s.z++, lock: 0 }); if (note) s.text('n' + r, note, x + w + 22, y + 34, Math.max(150, right - x - w - 18), { fs: 30, f: 'hand', lh: 1.5 }); }
    }
    if (dense) s.lines.slice(0, 2).forEach((t, i) => s.tall('n' + i, t, W - 84 - i * 48, 560, 520, { fs: 28, f: 'hand', c: s.soft }));
    if (s.title) s.tall('sub', s.when, W - 118, H - 260, 220, { fs: 24, f: 'latin', c: s.soft, ls: 1 });
  },
  // 一整版郵票
  stamps(s) {
    const { W, H, photos } = s, n = photos.length, cols = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols), foot = 214, x0 = 78, y0 = 78, cw = (W - 156) / cols, ch = (H - foot - y0) / rows; s.paper('#EFEAE0'); s.art('card', 44, 44, W - 88, H - 88, { c: '#FBF9F3' });
    photos.forEach((p, i) => { const r = Math.floor(i / cols), left = n - r * cols, wide = Math.max(1, cols / Math.min(cols, left)); s.photo(p, x0 + (i % cols) * cw * wide + 3, y0 + r * ch + 3, cw * wide - 6, ch - 6, { f: 'stamp', no: String(p.at ? new Date(p.at).getDate() : i + 1) }); });
    s.text('title', s.title || '紀念郵票', x0 + 6, H - foot + 30, W * .6, { fs: 50, b: 1, lh: 1.3, ls: 3 }); s.text(s.lines[0] ? 'n0' : 'sub', s.lines[0] || s.when, x0 + 6, H - foot + 100, W * .58, { fs: 27, c: s.soft, lh: 1.4, f: s.lines[0] ? 'serif' : 'latin' });
    s.art('mark', W - 78 - 250, H - foot + 14, 240, 150, { c: '#8E4A4F', v: s.when.slice(0, 10), r: -7, z: 150, lock: 0 });
  },
  // 照片填滿整頁，字壓在最下面一條
  full(s) {
    const { W, H, photos } = s; s.paper('#1C2330'); const long = [...(s.title || s.when)].length, foot = 190 + Math.min(2, s.lines.length) * 46; for (const q of pack(photos, 0, 0, W, H - foot, 8)) s.photo(q.p, q.x, q.y, q.w, q.h);
    s.text('title', s.title || s.when, 60, H - foot + 38, s.title ? W - 380 : W - 120, { fs: long > 9 ? 52 : 70, b: 1, ls: 2, lh: 1.25 }); if (s.title) s.text('sub', s.when, W - 330, H - foot + 66, 270, { fs: 25, f: 'latin', a: 'right', c: s.soft, lh: 1.35 });
    s.lines.slice(0, 2).forEach((t, i) => s.text('n' + i, t, 62, H - 100 + (i - Math.min(2, s.lines.length) + 1) * 46, W - 124, { fs: 28, c: s.soft, lh: 1.5 }));
  }
};
const round = (e) => { for (const k of ['x', 'y', 'w', 'h', 'r', 'fs']) if (typeof e[k] === 'number') e[k] = Math.round(e[k] * 10) / 10; return e; };
export function compose(key, o) { const s = new Sheet(o); (L[key] || L.blank)(s); for (const k in s.els) round(s.els[k]); return { bg: s.bg, els: s.els }; }

/** 一份拼貼裡的元件，照上下順序 */
export const elsOf = (data) => Object.keys(data || {}).filter((k) => k.startsWith('e_') && data[k]?.t).map((k) => ({ ...data[k], k })).sort((a, b) => (a.z || 0) - (b.z || 0) || (a.k < b.k ? -1 : 1));
/** 換版型要用的材料：照片照原本的順序、標題、幾句話 */
export function stuff(data) {
  const all = elsOf(data), pics = all.filter((e) => e.t === 'p').sort((a, b) => (a.n ?? 99) - (b.n ?? 99)), say = (r) => all.find((e) => e.role === r)?.s || '', title = say('title');
  return { photos: pics.map((e) => ({ id: e.b, w: e.w0, h: e.h0, at: e.at, text: e.text || '' })), title: data.say?.title ?? title, lines: data.say?.lines ?? [say('n0'), say('n1'), say('n2'), say('n3')].filter(Boolean), size: data.size || 'a' };
}
/** 換成另一個版型：要存的 data（舊的元件給 null 拿掉，自己加的留著） */
export function relay(data, key, o) {
  const { bg, els } = compose(key, o), out = { layout: key, bg, size: o.size, say: { title: o.title || '', lines: o.lines || [] }, ...els };
  for (const e of elsOf(data)) if (!(e.k in els) && (e.t === 'p' || e.role || e.k.startsWith('e_d'))) out[e.k] = null;
  return out;
}

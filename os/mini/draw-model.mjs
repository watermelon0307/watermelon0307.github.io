// 共同畫板的資料：一張紙上發生過的事，照伺服器排好的順序放。這裡不碰畫面，Node 也能直接測。
//
// 一批（rows）＝ [第幾批, 誰, 時間（毫秒）, 動作們]。動作：
//   s 一筆 { i 編號, l 圖層 0–2, b 筆, c 顏色, w 粗細（紙上的像素）, o 濃度, p 點 }   f 填色 { i, l, c, o, p 範圍 }
//   t 字與對話框 { i, l, c, b 樣子, t 內容, x, y, w 字級, q 尾巴, v 直排 }   c 清空一層 { i, l }   u 復原 { x:[編號] }   r 重做 { x:[編號] }
// 復原只動得了自己畫的：別人送來的 u 裡混進不是他畫的編號，這裡不理它。
// 自己剛畫、伺服器還沒收下的放在 wait；別人透過即時頻道先到、伺服器還沒給的放在 early。兩種都排在最後面。

export const LAYERS = ['背景', '上色', '線稿'];
export const BRUSH = {
  pencil: { name: '鉛筆', icon: 'pencil', w: 8, o: 1, min: 1, max: 40 },
  ink: { name: '墨水', icon: 'pen-tool', w: 9, o: 1, min: 1, max: 80 },
  marker: { name: '螢光', icon: 'highlighter', w: 44, o: .45, min: 8, max: 140 },
  soft: { name: '噴槍', icon: 'spray-can', w: 90, o: .6, min: 10, max: 320 },
  eraser: { name: '橡皮', icon: 'eraser', w: 48, o: 1, min: 4, max: 320 }
};
/** 紙。大小固定：開始畫之後不能改 */
export const PAPERS = [['square', '方形', 1536, 1536], ['tall', '直式', 1440, 1920], ['wide', '橫式', 1920, 1440], ['phone', '桌布', 1080, 2340]];
export const COMIC = [1500, 2130];
export const COLORS = [['#ffffff', '白'], ['#f6f0e3', '米'], ['#e9eff5', '霧'], ['#f7e8ea', '櫻'], ['#232a36', '夜']];
export const dark = (hex) => { const n = parseInt(String(hex).slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 110; };
/** 分格（漫畫用）：每一格是 [x, y, 寬, 高]，0–1 */
const M = .045, G = .016, X = 1 - M * 2;
const rowsOf = (...rows) => { const total = rows.reduce((n, r) => n + r[0], 0), H = 1 - M * 1.4 - G * (rows.length - 1); let y = M * .7; return rows.flatMap(([k, ...cols]) => { const hh = H * k / total, sum = cols.reduce((a, b) => a + b, 0) || 1, list = cols.length ? cols : [1], W = X - G * 1.4 * (list.length - 1); let x = M; const out = list.map((c) => { const w = W * c / sum, r = [x, y, w, hh]; x += w + G * 1.4; return r; }); y += hh + G; return out; }); };
export const FRAMES = {
  four: { name: '四格', at: [0, 1, 2, 3].map((i) => [.24, .035 + i * .2355, .52, .2235]) },
  three: { name: '三段', at: rowsOf([1], [1], [1]) },
  big: { name: '大格開場', at: rowsOf([1.7], [1, 1, 1]) },
  talk: { name: '對話', at: rowsOf([1, 1.3, 1], [1.15], [1, 1, 1.3]) },
  six: { name: '六格', at: rowsOf([1, 1, 1], [1, 1, 1], [1, 1, 1]) },
  end: { name: '大格收尾', at: rowsOf([1, 1, 1.2], [1.9]) },
  full: { name: '一整格', at: rowsOf([1]) }
};

export const newId = () => { let s = ''; for (const n of crypto.getRandomValues(new Uint8Array(10))) s += (n % 36).toString(36); return s; };

// ---------- 點 ----------
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
const un64 = (t) => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
class Out { constructor() { this.a = []; } u(n) { n = Math.max(0, Math.round(n)); while (n > 127) { this.a.push((n & 127) | 128); n = Math.floor(n / 128); } this.a.push(n); } z(n) { this.u(n < 0 ? -n * 2 - 1 : n * 2); } byte(n) { this.a.push(n & 255); } text() { return b64(Uint8Array.from(this.a)); } }
class In { constructor(t) { this.d = un64(t); this.i = 0; } get end() { return this.i >= this.d.length; } u() { let n = 0, k = 1; for (;;) { if (this.end) return n; const b = this.d[this.i++]; n += (b & 127) * k; if (b < 128 || k > 1e9) return n; k *= 128; } } z() { const n = this.u(); return n & 1 ? -(n + 1) / 2 : n / 2; } byte() { return this.end ? 0 : this.d[this.i++]; } }
/** 點壓成字：四分之一像素，位置用差值；[x, y, 筆壓 0–1] */
export function packPoints(pts) {
  const o = new Out(); let x = 0, y = 0;
  for (const p of pts) { const nx = Math.round(p[0] * 4), ny = Math.round(p[1] * 4); o.z(nx - x); o.z(ny - y); o.byte(Math.round(Math.max(0, Math.min(1, p[2] ?? .5)) * 255)); x = nx; y = ny; }
  while (o.a.length < 3) o.a.push(0);
  return o.text();
}
export function unpackPoints(t) { const d = new In(t), out = []; let x = 0, y = 0; while (!d.end && out.length < 9000) { x += d.z(); y += d.z(); out.push([x / 4, y / 4, d.byte() / 255]); } return out; }

// ---------- 填色的範圍 ----------
/** 一塊範圍壓成字：每一列有幾段、各多長。cell＝一格幾像素；over＝蓋在上面（不然就墊在線的底下） */
export function packArea({ cell, over, x, y, w, h, bits }) {
  const o = new Out(); o.byte(cell); o.byte(over ? 1 : 0); for (const n of [x, y, w, h]) o.u(n);
  for (let r = 0; r < h; r++) { const spans = []; let from = -1; for (let c = 0; c <= w; c++) { const on = c < w && bits[r * w + c]; if (on && from < 0) from = c; else if (!on && from >= 0) { spans.push([from, c - from]); from = -1; } } o.u(spans.length); let at = 0; for (const [a, n] of spans) { o.u(a - at); o.u(n); at = a + n; } }
  return o.text();
}
export function unpackArea(t) {
  const d = new In(t), cell = Math.max(1, d.byte()), over = !!d.byte(), x = d.u(), y = d.u(), w = d.u(), h = d.u(), spans = [];
  if (w > 4096 || h > 4096) return { cell, over, x, y, w: 0, h: 0, spans };
  for (let r = 0; r < h && !d.end; r++) { let n = d.u(), at = 0; while (n-- > 0 && !d.end) { at += d.u(); const len = d.u(); spans.push([at, r, len]); at += len; } }
  return { cell, over, x, y, w, h, spans };
}
/** 從一個點往外找同色的一塊。px：RGBA；回傳 { cell, over, x, y, w, h, bits }，點在外面或太小就回 null */
export function flood(px, W, H, sx, sy, cell, wall = 46) {
  const cw = Math.ceil(W / cell), ch = Math.ceil(H / cell), at = (cx, cy) => (Math.min(H - 1, cy * cell + (cell >> 1)) * W + Math.min(W - 1, cx * cell + (cell >> 1))) * 4;
  const cx0 = Math.floor(sx / cell), cy0 = Math.floor(sy / cell); if (cx0 < 0 || cy0 < 0 || cx0 >= cw || cy0 >= ch) return null;
  const s = at(cx0, cy0), a0 = px[s + 3], r0 = px[s], g0 = px[s + 1], b0 = px[s + 2], clear = a0 < 40;
  const same = (i) => (clear ? px[i + 3] < 110 : px[i + 3] >= 40 && Math.abs(px[i] - r0) + Math.abs(px[i + 1] - g0) + Math.abs(px[i + 2] - b0) + Math.abs(px[i + 3] - a0) < wall * 2);
  // 一格裡只要碰到線就當作牆：粗略的格子才不會從細線中間漏出去
  const free = (cx, cy) => { for (let y = cy * cell; y < Math.min(H, (cy + 1) * cell); y++) for (let x = cx * cell; x < Math.min(W, (cx + 1) * cell); x++) if (!same((y * W + x) * 4)) return false; return true; };
  const seen = new Uint8Array(cw * ch), stack = [cy0 * cw + cx0]; seen[stack[0]] = 1; let x1 = cx0, x2 = cx0, y1 = cy0, y2 = cy0;
  while (stack.length) { const n = stack.pop(), x = n % cw, y = (n - x) / cw; if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
    for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (a >= 0 && b >= 0 && a < cw && b < ch && !seen[b * cw + a] && free(a, b)) { seen[b * cw + a] = 1; stack.push(b * cw + a); } }
  // 往外長一點，塞進線的邊緣底下
  const grow = Math.max(1, Math.round((clear ? 4 : 1.5) / cell)); x1 = Math.max(0, x1 - grow); y1 = Math.max(0, y1 - grow); x2 = Math.min(cw - 1, x2 + grow); y2 = Math.min(ch - 1, y2 + grow);
  const w = x2 - x1 + 1, h = y2 - y1 + 1, bits = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let on = 0; for (let b = -grow; b <= grow && !on; b++) for (let a = -grow; a <= grow && !on; a++) { const X2 = x + x1 + a, Y2 = y + y1 + b; if (X2 >= 0 && Y2 >= 0 && X2 < cw && Y2 < ch && seen[Y2 * cw + X2]) on = 1; } bits[y * w + x] = on; }
  return { cell, over: !clear, x: x1, y: y1, w, h, bits };
}

/** 即時頻道送來的動作先照伺服器的規矩看一遍：格式不對就不畫（存檔的那份伺服器自己會擋） */
const HEX = /^#[0-9a-f]{6}$/, ID = /^[a-z0-9]{6,20}$/, B64 = /^[A-Za-z0-9+/]{4,}={0,2}$/, num = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
export function okOp(o) {
  if (!o || typeof o !== 'object') return false;
  if (o.k === 'u' || o.k === 'r') return Array.isArray(o.x) && o.x.length > 0 && o.x.length <= 400 && o.x.every((x) => ID.test(x));
  if (!ID.test(o.i) || ![0, 1, 2].includes(+(o.l ?? 0))) return false; if (o.k === 'c') return true;
  if (!HEX.test(o.c)) return false;
  if (o.k === 't') return ['plain', 'say', 'think', 'shout', 'box'].includes(o.b) && typeof o.t === 'string' && o.t.length <= 160 && num(o.x, 0, 9999) && num(o.y, 0, 9999) && num(o.w, 10, 999);
  if (typeof o.p !== 'string' || o.p.length > 24000 || !B64.test(o.p) || !num(o.o ?? 1, 0, 1)) return false;
  return o.k === 'f' || (o.k === 's' && Object.hasOwn(BRUSH, o.b) && num(o.w, .5, 400));
}

// ---------- 一張紙 ----------
const PAINTS = new Set(['s', 'f', 't', 'c']);
/** 一個動作佔到紙上的哪裡 [x1, y1, x2, y2]。清空一層＝整張 */
export function boxOf(op) {
  if (op.box) return op.box;
  let b = [0, 0, 1e5, 1e5];
  if (op.k === 's') { const pts = (op.pts ||= unpackPoints(op.p)), r = op.w * .75 + 3; b = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of pts) { b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r); } }
  else if (op.k === 'f') { const a = (op.area ||= unpackArea(op.p)); b = [(a.x - 1) * a.cell, (a.y - 1) * a.cell, (a.x + a.w + 1) * a.cell, (a.y + a.h + 1) * a.cell]; }
  else if (op.k === 't') { const n = [...op.t].length, r = op.w * (4 + Math.min(12, n)); b = [op.x - r, op.y - r, op.x + r, op.y + r]; }
  return (op.box = b);
}
export const touch = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

export class Sheet {
  constructor() { this.n = 0; this.ops = []; this.byId = new Map(); this.off = new Set(); this.wait = []; this.early = []; }
  /** 收下伺服器給的幾批。回傳 { add:[新的動作], redo:[要整層重畫的圖層] } */
  take(rows, me) {
    const add = [], dirty = new Set();
    for (const [n, author, at, ops] of rows) {
      if (n <= this.n) continue; this.n = n;
      for (const raw of ops) {
        if (raw.k === 'u' || raw.k === 'r') {
          this.wait = this.wait.filter((w) => !(w.k === raw.k && author === me && w.x.join() === raw.x.join()));
          for (const id of raw.x) { const o = this.byId.get(id); if (!o || o.author !== author || this.off.has(id) === (raw.k === 'u')) continue; if (raw.k === 'u') this.off.add(id); else this.off.delete(id); dirty.add(o.l); }
          continue;
        }
        if (!PAINTS.has(raw.k) || this.byId.get(raw.i)?.n) continue;
        const had = this.byId.get(raw.i), op = had && had.author === author ? had : { ...raw, l: +(raw.l ?? 0), author };
        op.n = n; op.at = at; this.byId.set(op.i, op);
        // 自己的、或先從即時頻道收到的：已經畫在紙上了。前面有別的先到的插進來、又疊在一起，才需要重畫那一層
        const wasWait = this.wait.indexOf(op), wasEarly = this.early.indexOf(op);
        if (wasWait >= 0) { this.wait.splice(wasWait, 1); if (this.wait.some((x) => x.l === op.l && x.k !== 'u' && x.k !== 'r' && this.wait.indexOf(x) < wasWait && touch(boxOf(x), boxOf(op)))) dirty.add(op.l); }
        else if (wasEarly >= 0) this.early.splice(wasEarly, 1); else add.push(op);
        const later = [...this.wait, ...this.early].some((x) => x.i && x.l === op.l && x.drawn && (!op.drawn || x.drawn < op.drawn) && touch(boxOf(x), boxOf(op)));
        this.ops.push(op); if (op.k === 'c' || later) dirty.add(op.l);
      }
    }
    return { add: add.filter((o) => !dirty.has(o.l) && !this.off.has(o.i)), dirty: [...dirty] };
  }
  /** 我剛畫的，先排在最後 */
  mine(op, me) { op.author = me; op.l = +(op.l ?? 0); this.wait.push(op); if (op.i) this.byId.set(op.i, op); }
  /** 別人透過即時頻道先到的一筆；已經有了就回 null */
  soon(raw, author) { if (!PAINTS.has(raw?.k) || !raw.i || this.byId.has(raw.i)) return null; const op = { ...raw, l: +(raw.l ?? 0), author }; this.early.push(op); this.byId.set(op.i, op); return op; }
  /** 現在看得到的動作，照順序。l：只要這一層 */
  shown(l = null) {
    let out = [...this.ops, ...this.early, ...this.wait].filter((o) => o.i && o.k !== 'u' && o.k !== 'r' && (l == null || o.l === l) && !this.off.has(o.i));
    const last = [-1, -1, -1]; out.forEach((o, i) => { if (o.k === 'c') last[o.l] = i; });
    return out.filter((o, i) => o.k !== 'c' && i > last[o.l]);
  }
  /** 我可以復原的上一個 */
  undoable(me) { const live = new Set(this.shown().map((o) => o.i)), all = [...this.ops, ...this.wait]; for (let i = all.length - 1; i >= 0; i--) { const o = all[i]; if (o.i && o.author === me && !this.off.has(o.i) && (live.has(o.i) || o.k === 'c')) return o; } return null; }
  /** 每個人留在紙上的筆數：Map(誰 → 幾筆) */
  who() { const m = new Map(); for (const o of this.shown()) m.set(o.author, (m.get(o.author) || 0) + 1); return m; }
}

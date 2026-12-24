// 把一格圖譜畫出來。輸入是 scene（畫什麼）、座標、鏡頭、每個節點與連線現在多亮；筆可以是 canvas 也可以是 SvgPen。
// 變淡一律用「往底色混」算出實色，不用透明度：線交叉的地方不會變深，成千上萬個點也能合成少少幾筆畫完。
import { mix, shift, css, toHex, toLab, contrast, legible } from './color.mjs';
import { CUSTOM, OTHER } from './scene.mjs';
import { Labeler, TAG } from './labels.mjs';
import { drawIcon } from './pen.mjs';

const TAU = Math.PI * 2;
const FADE = 8, WIRE_FADE = 6, WIRE_LIT = 4;              // 明暗分成幾階：同一階的一起畫
const CREAM = [1, 0.99, 0.95];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------- 主題 × 資料 → 要用到的實色（主題或資料換了才重算） ----------
export function makePaints(theme, scene) {
  const colors = [...theme.nodes, theme.other], own = new Map(), index = new Int16Array(scene.nodes.length), { bg, ink, dark } = theme;
  const custom = (value) => { const c = theme.of(value); if (!c) return -1; const key = toHex(c); if (!own.has(key)) { own.set(key, colors.length); colors.push(c); } return own.get(key); };
  scene.nodes.forEach((n, i) => {
    let s = scene.slot[i];
    if (s === CUSTOM) { const c = custom(n.color); if (c >= 0) { index[i] = c; return; } s = scene.cat.slot.get(scene.cat.key[i]) ?? OTHER; }
    index[i] = s >= 0 ? s : theme.nodes.length;
  });
  const busy = clamp((scene.edges.length - 400) / 2600, 0, 1), wires = [mix(bg, ink, (dark ? 0.31 : 0.29) - 0.12 * busy)], wireOf = new Map();
  const wire = Int16Array.from(scene.edges, (e) => { if (!e.color) return 0; if (!wireOf.has(e.color)) { const c = theme.of(e.color); wireOf.set(e.color, c ? wires.push(c) - 1 : 0); } return wireOf.get(e.color); });
  const lit = dark ? mix(theme.accent2, ink, 0.15) : shift(theme.accent2, 1.15, -0.1);
  return { index, wire, list: colors.map((c) => tints(c, theme)), tone: (value) => { const c = theme.of(value); return c && tints(c, theme); }, wires: wires.map((c, i) => wireSteps(c, i ? shift(c, 1.1, dark ? 0.04 : -0.06) : lit, bg)), lit: css(lit) };
}
function tints(c, { bg, dark, ink3 }) {
  const rim = shift(c, 1.12, dark ? -0.2 : -0.17), face = mix(c, CREAM, 0.36), dim = dark ? 0.2 : 0.15, at = (to, k) => css(mix(bg, to, dim + (1 - dim) * k)), steps = Array.from({ length: FADE }, (_, i) => i / (FADE - 1));
  const night = shift(c, 0.9, -0.52), glyph = contrast(night, face) > contrast(CREAM, face) ? night : CREAM;
  return {
    base: c, fill: steps.map((k) => at(c, k)), rim: steps.map((k) => at(rim, k)), face: steps.map((k) => at(face, k)), glyph: steps.map((k) => at(glyph, k)),
    ghost: steps.map((k) => at(ink3, k)), pale: steps.map((k) => at(mix(c, bg, 0.5), k)), paleRim: steps.map((k) => at(mix(rim, bg, 0.45), k)), dot: css(legible(c, bg, shift(c, 1, dark ? 0.2 : -0.3), 1.6)), name: css(dark ? mix(c, CREAM, 0.35) : shift(c, 1, 0.42 - Math.max(0.42, toLab(c)[0])))
  };
}
const wireSteps = (base, lit, bg) => [...Array.from({ length: WIRE_FADE + 1 }, (_, i) => css(mix(bg, base, 0.2 + (0.8 * i) / WIRE_FADE))), ...Array.from({ length: WIRE_LIT }, (_, i) => css(mix(base, lit, (i + 1) / WIRE_LIT)))];

// 同一種樣式的收在同一籃，一次畫完；籃子重複使用，不會每格都產生垃圾
class Baskets {
  constructor() { this.map = new Map(); }
  clear() { for (const list of this.map.values()) list.length = 0; }
  put(key, v) { const list = this.map.get(key); if (list) list.push(v); else this.map.set(key, [v]); }
  each(fn, from = 0, to = Infinity) { for (const key of [...this.map.keys()].sort((a, b) => a - b)) { const list = this.map.get(key), step = Math.floor(key / 100000); if (list.length && step >= from && step < to) fn(key, list, step); } }
}

const stepOf = (mood) => (mood >= 0 ? FADE - 1 : Math.round((1 + mood) * (FADE - 1)));

// 線上的一點，t 從 0（起點）到 1（終點）
export function pointOn(g, t) {
  const u = 1 - t, at = (a, b, c, d) => (g.kind === 0 ? u * a + t * b : g.kind === 1 ? u * u * a + 2 * u * t * c + t * t * b : u ** 3 * a + 3 * u * u * t * c + 3 * u * t * t * d + t ** 3 * b);
  return { x: at(g.ax, g.bx, g.cx, g.dx), y: at(g.ay, g.by, g.cy, g.dy) };
}

// 拉近看時字也跟著大一點，但不會像節點那樣一直放大
export const textScaleAt = (theme, z) => (theme.scale || 1) * (z > 1 ? Math.min(1.5, Math.round(Math.sqrt(z) * 8) / 8) : 1);

export class Painter {
  constructor() {
    this.labeler = new Labeler(); this.nodeBaskets = new Baskets(); this.wireBaskets = new Baskets(); this.arrows = new Baskets(); this.size(0);
    this.g = { kind: 0, ax: 0, ay: 0, bx: 0, by: 0, cx: 0, cy: 0, dx: 0, dy: 0, bow: 0 };
  }
  size(n) { this.px = new Float32Array(n); this.py = new Float32Array(n); this.pr = new Float32Array(n); this.shown = new Uint8Array(n); this.seen = []; }

  // f：{ scene, paints, theme, x, y, born, mood, tone, cam, dt, special, big, near, hover, select, hits, pinned, options, flow, still }
  // 回傳 true 表示標籤還在淡入淡出，下一格要再畫
  paint(pen, f) {
    const { scene, cam } = f;
    if (this.px.length !== scene.nodes.length) this.size(scene.nodes.length);
    Object.assign(f, { px: this.px, py: this.py, pr: this.pr, shown: this.shown, seen: this.seen, z: cam.z, w: cam.w, h: cam.h, fading: false });
    f.textScale = textScaleAt(f.theme, cam.z);
    f.z2 = `${f.textScale}|${f.theme.font.ui}|${f.theme.weight.title}`; f.labelScale = f.options.labelScale || 1; f.labels = f.options.labels;
    f.labelLimit = f.still ? 4000 : clamp(Math.round((cam.w * cam.h) / 5600), 22, 170); f.labelTop = clamp(Math.round((cam.w * cam.h) / 24000), 6, 60);
    this.project(f);
    if (f.options.hulls) this.mist(pen, f);
    // 兩層：變淡的（和平常的線）在下面，亮起來的疊上去，亮線才不會被淡掉的節點切成一段一段
    this.sortEdges(f); this.sortNodes(f);
    this.edges(pen, f, 0, WIRE_FADE + 1); this.nodes(pen, f, 0, FADE - 1);
    this.edges(pen, f, WIRE_FADE + 1); this.nodes(pen, f, FADE - 1);
    this.marks(pen, f); this.words(pen, f);
    return f.fading;
  }

  project({ scene, x, y, born, cam, seen }) {
    const { px, py, pr, shown } = this, { r } = scene, { z, w, h } = cam, ox = w / 2 - cam.x * z, oy = h / 2 - cam.y * z, k = z < 1 ? z ** 0.84 : z ** 0.94;      // 縮小時節點縮得慢一點，整張圖才不會剩下一片灰塵
    seen.length = 0;
    for (let i = 0; i < px.length; i++) {
      const s = born ? born[i] : 1, size = r[i] * k * (s < 1 ? s * (2 - s) : 1);
      px[i] = x[i] * z + ox; py[i] = y[i] * z + oy; pr[i] = size;
      const on = s > 0.01 && px[i] > -size - 60 && px[i] < w + size + 60 && py[i] > -size - 30 && py[i] < h + size + 30;
      shown[i] = on ? 1 : 0; if (on) seen.push(i);
    }
  }

  // ---------- 連線 ----------
  // 線的形狀：直線、往一邊彎的弧（節點少、或同一對節點有好幾條線）、樹狀排法的 S 形
  shape(f, k) {
    const { scene, flow, z } = f, e = scene.edges[k], g = this.g, { px, py } = this;
    g.ax = px[e.a]; g.ay = py[e.a]; g.bx = px[e.b]; g.by = py[e.b];
    const dx = g.bx - g.ax, dy = g.by - g.ay, len = Math.hypot(dx, dy) || 1;
    g.kind = 0; g.len = len;
    if (flow && !e.bend) {
      g.kind = 2;
      if (flow === 'h') { g.cx = g.ax + dx / 2; g.cy = g.ay; g.dx = g.bx - dx / 2; g.dy = g.by; } else { g.cx = g.ax; g.cy = g.ay + dy / 2; g.dx = g.bx; g.dy = g.by - dy / 2; }
      return g;
    }
    // 從連結多的那一端看，弧線都往同一邊彎，像花瓣一樣
    const side = scene.deg[e.a] > scene.deg[e.b] || (scene.deg[e.a] === scene.deg[e.b] && e.a < e.b) ? 1 : -1;
    const bow = e.bend ? e.bend * 36 * Math.min(1.6, Math.pow(z, 0.8)) : this.straight ? 0 : side * len * 0.07;
    if (bow) { g.kind = 1; g.cx = (g.ax + g.bx) / 2 - (dy / len) * bow * 2; g.cy = (g.ay + g.by) / 2 + (dx / len) * bow * 2; }
    return g;
  }
  static trace(pen, g) {
    pen.moveTo(g.ax, g.ay);
    if (g.kind === 0) pen.lineTo(g.bx, g.by); else if (g.kind === 1) pen.quadraticCurveTo(g.cx, g.cy, g.bx, g.by); else pen.bezierCurveTo(g.cx, g.cy, g.dx, g.dy, g.bx, g.by);
  }

  sortEdges(f) {
    const { scene, born, tone, w, h, z, options, paints } = f, { px, py, pr, wireBaskets: b } = this, many = scene.edges.length, arrows = options.arrows !== false;
    this.straight = many > 700; b.clear(); this.arrows.clear(); f.rels = [];
    for (let k = 0; k < many; k++) {
      const e = scene.edges[k], { a, b: c } = e;
      if (born && (born[a] < 0.02 || born[c] < 0.02)) continue;
      const x0 = px[a], y0 = py[a], x1 = px[c], y1 = py[c];
      if (x0 !== x0 || x1 !== x1) continue;                                                // 還沒排好位置
      if ((x0 < 0 && x1 < 0) || (x0 > w && x1 > w) || (y0 < 0 && y1 < 0) || (y0 > h && y1 > h)) continue;
      const m = tone[k], step = m <= 0 ? Math.round((1 + m) * WIRE_FADE) : WIRE_FADE + Math.round(m * WIRE_LIT), dash = scene.ghost[a] || scene.ghost[c] ? 1 : 0, fat = e.weight > 6 ? 3 : e.weight > 2.5 ? 2 : e.weight > 1.2 ? 1 : 0;
      b.put(step * 100000 + paints.wire[k] * 10 + fat * 2 + dash, k);
      if (e.directed && arrows && m > -0.6 && (m > 0.3 || (pr[c] > 2.6 && f.seen.length < 2500))) this.arrows.put(step * 100000 + paints.wire[k], k);
      if (e.rel && ((m > 0.3) || (options.showRel && z > 0.55 && m > -0.3)) && f.rels.length < 400) f.rels.push(k);
    }
  }
  // 只畫濃淡在 from 到 to 之間的
  edges(pen, f, from, to) {
    const { paints, z } = f, thin = f.scene.edges.length > 1800 ? clamp(z * 1.5, 0.55, 1) : clamp(z * 1.3, 0.7, 1), batch = pen.group ? 400 : 1;          // canvas 一條一條畫最快（實測比合成大路徑快三成）；SVG 合起來檔案才小
    pen.lineCap = 'butt'; pen.lineJoin = 'round';
    this.wireBaskets.each((key, list, step) => {
      const rest = key % 100000, fat = (rest % 10) >> 1, dash = rest & 1;
      pen.strokeStyle = paints.wires[Math.floor(rest / 10)][step];
      pen.lineWidth = (1.25 + fat * 0.85) * thin + (step > WIRE_FADE ? ((step - WIRE_FADE) / WIRE_LIT) * 0.9 : 0);
      pen.setLineDash(dash ? [4, 4.5] : []);
      for (let i = 0; i < list.length; i += batch) { pen.beginPath(); for (let j = i, end = Math.min(list.length, i + batch); j < end; j++) Painter.trace(pen, this.shape(f, list[j])); pen.stroke(); }
    }, from, to);
    pen.setLineDash([]);
    this.arrows.each((key, list, step) => { pen.fillStyle = paints.wires[key % 100000][step]; pen.beginPath(); for (const k of list) this.arrow(pen, f, k); pen.fill(); }, from, to);
  }
  arrow(pen, f, k) {
    const e = f.scene.edges[k], g = this.shape(f, k), r = this.pr[e.b], size = clamp(4.6 * Math.sqrt(f.z) + (f.tone[k] > 0 ? 1.4 : 0) + Math.min(2, e.weight * 0.2), 3.6, 9);
    if (g.len < r + this.pr[e.a] + size) return;
    // 弧線的箭頭要對著弧線進來的方向
    const fx = g.kind === 0 ? g.ax : g.kind === 1 ? (g.ax * 0.12 + g.cx * 0.88) : g.dx, fy = g.kind === 0 ? g.ay : g.kind === 1 ? (g.ay * 0.12 + g.cy * 0.88) : g.dy;
    const dx = g.bx - fx, dy = g.by - fy, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, gap = r + 1.5, tx = g.bx - ux * gap, ty = g.by - uy * gap;
    pen.moveTo(tx, ty); pen.lineTo(tx - ux * size * 1.7 - uy * size * 0.72, ty - uy * size * 1.7 + ux * size * 0.72); pen.lineTo(tx - ux * size * 1.3, ty - uy * size * 1.3); pen.lineTo(tx - ux * size * 1.7 + uy * size * 0.72, ty - uy * size * 1.7 - ux * size * 0.72); pen.closePath();
  }

  // ---------- 節點 ----------
  sortNodes({ scene, paints, mood, seen }) {
    const { pr, nodeBaskets: b } = this; b.clear(); this.big = [];
    for (const i of seen) { if (pr[i] >= 8 && !scene.ghost[i]) this.big.push(i); else b.put(stepOf(mood[i]) * 100000 + paints.index[i] * 10 + (scene.ghost[i] ? 2 : scene.lone[i] ? 1 : 0), i); }
    this.big.sort((p, q) => mood[p] - mood[q]);
  }
  nodes(pen, f, from, to = Infinity) {
    const { paints } = f, { px, py, pr } = this, batch = pen.group ? 400 : 1;
    const dot = (i, grow) => { const r = pr[i] + grow; if (r < 1.5) { const s = Math.max(1.1, r * 1.8); pen.rect(px[i] - s / 2, py[i] - s / 2, s, s); } else { pen.moveTo(px[i] + r, py[i]); pen.arc(px[i], py[i], r, 0, TAU); } };
    const dots = (list, grow, stroke) => { for (let i = 0; i < list.length; i += batch) { pen.beginPath(); for (let j = i, end = Math.min(list.length, i + batch); j < end; j++) dot(list[j], grow); if (stroke) pen.stroke(); else pen.fill(); } };
    const back = css(f.theme.bg);
    this.nodeBaskets.each((key, list, step) => {
      const rest = key % 100000, t = paints.list[Math.floor(rest / 10)], kind = rest % 10, seeRim = pr[list[0]] > 2.4 || f.z > 0.35;
      pen.fillStyle = kind === 2 ? back : kind === 1 ? t.pale[step] : t.fill[step];
      dots(list, 0, false);
      if (!seeRim) return;
      pen.strokeStyle = kind === 2 ? t.ghost[step] : kind === 1 ? t.paleRim[step] : t.rim[step]; pen.lineWidth = kind === 2 ? 1.5 : 1.15;
      if (kind === 2) pen.setLineDash([3.2, 3]);
      dots(list, -0.4, true);
      if (kind === 2) pen.setLineDash([]);
    }, from, to);
    for (const i of this.big) { const step = stepOf(f.mood[i]); if (step >= from && step < to) this.large(pen, f, i, step); }
  }
  // 大節點看得到細節：一圈深一點的邊；有圖示的，中間淡一點讓圖示清楚
  large(pen, f, i, k) {
    const { scene, paints, theme } = f, x = this.px[i], y = this.py[i], r = this.pr[i], t = paints.list[paints.index[i]], lone = scene.lone[i], edge = clamp(r * 0.09, 1.3, 2.6), icon = scene.nodes[i].icon;
    const disc = (cx, cy, q, color) => { pen.fillStyle = color; pen.beginPath(); pen.arc(cx, cy, q, 0, TAU); pen.fill(); };
    disc(x, y, r, lone ? t.paleRim[k] : t.rim[k]); disc(x, y, r - edge, lone ? t.pale[k] : icon && r >= 10.5 ? t.face[k] : t.fill[k]);
    const pic = scene.nodes[i].picture;
    if (pic && r >= 8 && pen.clip && pen.drawImage) {          // 有照片就放照片（角色、人物）；圖偏高時取上面一點，臉才在中間
      const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height, q = Math.min(w, h), d = r - edge; if (!q) return;
      pen.save(); pen.beginPath(); pen.arc(x, y, d, 0, TAU); pen.clip(); pen.drawImage(pic, (w - q) / 2, (h - q) * 0.12, q, q, x - d, y - d, d * 2, d * 2); pen.restore(); return;
    }
    if (icon && r >= 10.5) drawIcon(pen, icon, x, y, r * 1.12, t.glyph[k], theme);
  }
  // 選到、指到、搜尋到、固定住、剛長出來
  marks(pen, f) {
    const { theme, born, options } = f, { px, py, pr } = this, ring = (i, gap, width, color) => { pen.strokeStyle = color; pen.lineWidth = width; pen.beginPath(); pen.arc(px[i], py[i], pr[i] + gap, 0, TAU); pen.stroke(); };
    pen.setLineDash([]);
    // 剛長出來的外面有一圈漣漪，指出「新的在這裡」；一次冒出一大堆（剛打開、那天匯入很多）就不用
    const fresh = born ? f.seen.filter((i) => born[i] > 0 && born[i] < 1) : [];
    if (fresh.length <= 12) for (const i of fresh) { pen.globalAlpha = Math.min(1, born[i] * (1 - born[i]) * 3.2); ring(i, 3 + (1 - born[i]) * 12, 1.6, css(theme.accent2)); }
    pen.globalAlpha = 1;
    for (const i of f.hits) if (this.shown[i]) ring(i, 3.2, 2, css(theme.accent2));
    if (f.hover >= 0 && f.hover !== f.select && this.shown[f.hover]) ring(f.hover, 3, 1.8, css(theme.dark ? mix(theme.accent2, theme.bg, 0.25) : mix(theme.accent2, theme.bg, 0.15)));
    // 選到的：先用底色蓋掉貼著節點的線頭，再畫一圈主色
    if (f.select >= 0 && this.shown[f.select]) { ring(f.select, 1.6, 3.4, css(theme.bg)); ring(f.select, 4.7, 3, css(theme.accent)); if (!theme.dark) ring(f.select, 6.4, 0.9, css(theme.accentLine)); }
    if (options.pins === false) return;
    for (const i of f.pinned) if (this.shown[i] && pr[i] > 3) { const q = clamp(pr[i] * 0.24, 2.2, 4), x = px[i] + pr[i] * 0.72, y = py[i] - pr[i] * 0.72; pen.fillStyle = css(theme.bg); pen.beginPath(); pen.arc(x, y, q + 1.4, 0, TAU); pen.fill(); pen.fillStyle = css(theme.ink2); pen.beginPath(); pen.arc(x, y, q, 0, TAU); pen.fill(); }
  }

  // ---------- 文字 ----------
  words(pen, f) {
    const { theme } = f;
    this.labeler.begin(f);
    this.groupNames(pen, f);
    this.labeler.book(f, this.named(f));
    const list = this.labeler.nodes(f);
    this.relations(pen, f);
    pen.textBaseline = 'middle'; pen.textAlign = 'center'; pen.lineJoin = 'round';
    const paper = css(theme.bg), ink = css(theme.ink), soft = css(theme.ink2);
    for (const l of list) {
      if (l.full) continue;
      pen.globalAlpha = l.a; pen.font = `${l.weight} ${l.size}px ${theme.font.ui}`;
      pen.strokeStyle = paper; pen.lineWidth = 3.4; pen.strokeText(l.lines[0], l.x + l.w / 2, l.y + l.h / 2);
      pen.fillStyle = f.scene.ghost[l.i] || f.scene.lone[l.i] ? soft : ink; pen.fillText(l.lines[0], l.x + l.w / 2, l.y + l.h / 2);
    }
    pen.globalAlpha = 1;
    for (const l of list) if (l.full) this.tag(pen, f, l);
  }
  // 正在看的節點：名稱寫在一張小籤上，完整顯示不截斷
  tag(pen, f, l) {
    const { theme } = f, on = l.i === f.select, { w, h } = l, x = clamp(l.x, 6, Math.max(6, f.w - w - 6)), y = clamp(l.y, 4, Math.max(4, f.h - h - 4));
    pen.globalAlpha = l.a;
    pen.beginPath(); pen.roundRect(x, y, w, h, 8);
    pen.fillStyle = css(on ? theme.accentSoft : theme.raised); pen.fill();
    pen.strokeStyle = css(on ? theme.accentLine : mix(theme.raised, theme.ink, 0.18)); pen.lineWidth = 1; pen.stroke();
    pen.font = `${l.weight} ${l.size}px ${theme.font.ui}`; pen.fillStyle = css(theme.ink); pen.textAlign = 'left';
    l.lines.forEach((s, k) => pen.fillText(s, x + TAG.x, y + TAG.y + l.size * 1.3 * (k + 0.5)));
    pen.textAlign = 'center'; pen.globalAlpha = 1;
  }
  // 要寫名稱的線：亮著的優先，再來是長的
  named(f) {
    const { scene, tone } = f;
    return f.rels.map((k) => { const g = this.shape(f, k), e = scene.edges[k], lit = tone[k] > 0.3; return { k, rel: e.rel, lit, span: g.len - this.pr[e.a] - this.pr[e.b], spot: (t) => pointOn(this.shape(f, k), t), alpha: lit ? Math.min(1, tone[k]) : clamp((f.z - 0.55) / 0.25, 0, 1) * (1 + Math.min(0, tone[k])) }; }).sort((a, b) => b.lit - a.lit || b.span - a.span);
  }
  relations(pen, { theme }) {
    pen.textAlign = 'center'; pen.textBaseline = 'middle';
    for (const l of this.labeler.relations()) {
      pen.globalAlpha = l.alpha; pen.fillStyle = css(theme.bg); pen.beginPath(); pen.roundRect(l.x, l.y, l.w, l.h, l.h / 2.4); pen.fill();
      pen.font = `${theme.weight.medium} ${l.size}px ${theme.font.ui}`; pen.fillStyle = css(l.lit ? (theme.dark ? theme.ink : theme.tone.caramel.ink) : theme.ink3); pen.fillText(l.text, l.x + l.w / 2, l.y + l.h / 2 + 0.5);
    }
    pen.globalAlpha = 1;
  }

  // ---------- 分群 ----------
  // 群的底色像暈開的水彩：先畫在很小的畫布上、抹勻、再放大，邊緣自然變柔，重疊的地方也不會變深
  mist(pen, f) {
    const { scene, theme } = f, pad = clamp(26 * f.z, 9, 40), all = (p) => scene.cluster.list.forEach((g, c) => { if (g.size > 1 && c < 400) this.cloud(p, f, g, c, pad); });
    const alpha = (theme.dark ? 0.2 : 0.24) * (1 - 0.6 * (f.hush || 0));
    if (pen.group) { pen.group(alpha, all); return; }
    const K = 1 / 5, w = Math.ceil(f.w * K) + 2, h = Math.ceil(f.h * K) + 2, sheet = (name) => { const c = this[name] ||= document.createElement('canvas'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const p = c.getContext('2d'); p.setTransform(1, 0, 0, 1, 0, 0); p.globalAlpha = 1; p.clearRect(0, 0, w, h); return p; };
    const sharp = sheet('fog'), soft = sheet('haze');
    sharp.setTransform(K, 0, 0, K, 0, 0); all(sharp);
    // 往八個方向各挪一點疊起來取平均，等於模糊（Safari 的 canvas 沒有 filter）
    [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6], [1.1, 1.1], [-1.1, 1.1], [1.1, -1.1], [-1.1, -1.1]].forEach(([dx, dy], i) => { soft.globalAlpha = 1 / (i + 1); soft.globalCompositeOperation = i ? 'source-over' : 'copy'; soft.drawImage(this.fog, dx, dy); });
    soft.globalCompositeOperation = 'source-over';
    pen.globalAlpha = alpha; pen.imageSmoothingEnabled = true; pen.imageSmoothingQuality = 'high'; pen.drawImage(this.haze, 0, 0, w / K, h / K); pen.globalAlpha = 1;
  }
  cloud(pen, f, g, c, pad) {
    const { scene, paints } = f, { px, py, pr, shown } = this, color = paints.list[g.slot >= 0 ? g.slot : f.theme.nodes.length].fill[FADE - 1], far = 230 * f.z;
    let any = false; pen.beginPath();
    for (const i of g.members) if (shown[i] && !scene.lone[i]) { any = true; pen.moveTo(px[i] + pr[i] + pad, py[i]); pen.arc(px[i], py[i], pr[i] + pad, 0, TAU); }
    if (!any) return;
    pen.fillStyle = color; pen.fill();
    // 同群相連的填起來；離太遠的就不要硬拉出一條路
    pen.strokeStyle = color; pen.lineCap = 'round'; pen.lineWidth = pad * 1.7; pen.beginPath();
    for (const i of g.members) if (shown[i]) for (const { to } of scene.links[i]) if (to > i && scene.cluster.of[to] === c && shown[to] && Math.hypot(px[to] - px[i], py[to] - py[i]) < far) { pen.moveTo(px[i], py[i]); pen.lineTo(px[to], py[to]); }
    pen.stroke();
  }
  // 群名：資料自己有分群才寫；自動分的群沒有好名字，最大的節點本身就是招牌。看得到節點名稱時就退場，除非有開底色
  groupNames(pen, f) {
    const { scene, theme, options } = f, auto = scene.cluster.auto, least = Math.max(2, scene.nodes.length * 0.008), list = [];
    if (options.groupNames === false) return;
    scene.cluster.list.forEach((g) => {
      if (g.size < least || (auto && !options.groupNames?.[g.key])) return;
      const own = g.members.filter((i) => this.shown[i] && !scene.lone[i]); if (own.length < 2) return;
      const { px, py, pr } = this, middle = (values) => values.sort((a, b) => a - b)[(values.length - 1) >> 1], x = middle(own.map((i) => px[i])), r = own.reduce((a, i) => a + pr[i], 0) / own.length;
      const size = clamp(12 + Math.log2(g.size) * 1.5, 13, 22) * (theme.scale || 1), far = 1 - clamp((r - 3.8) / 1.6, 0, 1), alpha = (options.hulls ? 1 : far) * (1 - 0.7 * (f.hush || 0));
      if (alpha <= 0.05) return;
      // 寫在自己那一直排的最上面。拿整群的最高點來放，名字會飄到隔壁群的地盤
      const reach = Math.min(9, g.name.length) * size * 0.5 + 8, top = own.reduce((y, i) => (Math.abs(px[i] - x) < reach ? Math.min(y, py[i] - pr[i]) : y), Infinity);
      list.push({ name: g.name, size, alpha, x, y: far > 0.5 ? middle(own.map((i) => py[i])) : Math.max(size, top - size * 0.95), slot: g.slot, n: own.length });
    });
    const paper = css(theme.bg);
    pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.lineJoin = 'round';
    for (const g of this.labeler.groups(f, list.sort((a, b) => b.n - a.n).slice(0, 40))) {
      pen.globalAlpha = g.alpha; pen.font = `${theme.weight.title} ${g.size}px ${theme.font.title}`; pen.strokeStyle = paper; pen.lineWidth = 4.5; pen.strokeText(g.text, g.x + g.w / 2, g.y + g.h / 2);
      pen.fillStyle = f.paints.list[g.slot >= 0 ? g.slot : theme.nodes.length].name; pen.fillText(g.text, g.x + g.w / 2, g.y + g.h / 2);
    }
    pen.globalAlpha = 1;
  }
}

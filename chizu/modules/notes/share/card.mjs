// 筆記 → 一張好看的圖。自己在 canvas 上排版：量字、斷行、算高度，再畫，所以存下來的圖和預覽一模一樣。
// 圖是要傳到別處的成品，顏色寫死在這裡，不跟著介面的主題變。
import { inlineTokens } from '../../../fmt/inline.mjs';
import { fmtDate } from '../../../core/time.mjs';

export const LAYOUTS = [{ v: 'long', label: '整篇', icon: 'scroll-text' }, { v: 'points', label: '重點', icon: 'list' }, { v: 'quote', label: '一句話', icon: 'quote' }];
export const LOOKS = [
  { v: 'milk', label: '牛奶', bg: '#F6EFE3', card: '#FFFDF8', ink: '#33291F', sub: '#8B7C6A', line: '#EADFCB', mark: '#FFE7A3', tone: '#C98A2B' }, { v: 'cheese', label: '起司', bg: '#FFDE82', card: '#FFFBEF', ink: '#3A2C12', sub: '#8F7743', line: '#F2E2B4', mark: '#FFE49B', tone: '#B57A00' },
  { v: 'matcha', label: '抹茶', bg: '#CFDDB9', card: '#FBFDF6', ink: '#2B3522', sub: '#73805F', line: '#DFE8D0', mark: '#DCEBC2', tone: '#5F7F3A' }, { v: 'sea', label: '海', bg: '#C3DBE8', card: '#F9FCFE', ink: '#1F303B', sub: '#677F8D', line: '#D8E6EE', mark: '#CFE6F4', tone: '#2F6F92' },
  { v: 'paper', label: '書頁', bg: '#F4F1EA', card: '#F4F1EA', ink: '#26221C', sub: '#827A6C', line: '#DDD5C5', mark: '#EBDFC2', tone: '#7A5B3A', serif: true }, { v: 'night', label: '夜', bg: '#1C1A22', card: '#26232D', ink: '#F1EBE0', sub: '#A49BA8', line: '#3C3745', mark: '#5B4A22', tone: '#F0C35A' }
];
const W = 1080, PAD = 56, IN = 72, MAX = 13000;                                     // 手機瀏覽器的 canvas 太高會是空白，超過就分成好幾張
const NO_START = /^[，。、；：！？」』）】》〉…—,.;:!?)\]}%]/, NO_END = /[「『（【《〈([{]$/;
const px = (n, w, f) => `${w} ${n}px ${f}`;

/** 行內 Markdown → [{ text, bold, mark, code, strike, tone }] */
function runsOf(content) { const out = [], go = (list, st) => { for (const t of list) { if (t.children?.length) go(t.children, { ...st, ...(t.t === 'bold' && { bold: true }), ...(t.t === 'mark' && { mark: true }), ...(t.t === 'strike' && { strike: true }), ...(t.t === 'link' && { tone: true }) }); else if (t.t === 'br') out.push({ text: '\n' }); else if (t.t !== 'comment' && t.text) out.push({ ...st, text: t.text, ...(t.t === 'code' && { code: true }), ...(['tag', 'wiki'].includes(t.t) && { tone: true }) }); } }; go(inlineTokens(String(content || '')), {}); return out; }
// 斷行的單位：英文一個詞、中文一個字；不能放在行首的標點黏著前一個字
const piecesOf = (text) => { const out = []; for (const m of text.match(/[A-Za-z0-9\u00C0-\u024F'’_@#./:-]+|\s|[\s\S]/gu) || []) { const last = out.at(-1); if (last && last !== '\n' && m !== '\n' && (NO_START.test(m) || NO_END.test(last))) out[out.length - 1] += m; else out.push(m); } return out; };

class Paper {
  constructor(look, fonts) { this.look = look; this.fonts = fonts; this.g = document.createElement('canvas').getContext('2d'); this.ops = []; this.y = 0; this.breaks = []; }
  font(size, weight, code) { return px(size, weight, code ? this.fonts.mono : this.look.serif ? this.fonts.serif : this.fonts.ui); }
  /** 把一段字排進 width，回傳 [{ 一行的片段, 寬 }] */
  wrap(runs, width, size, weight) {
    const lines = [[]]; let x = 0;
    for (const r of runs) { const f = this.font(r.code ? size * .9 : size, r.bold ? 700 : weight, r.code); this.g.font = f;
      for (let p of piecesOf(r.text)) { if (p === '\n') { lines.push([]); x = 0; continue; } if (p === ' ' && !x) continue; let w = this.g.measureText(p).width; while (w > width) { let n = p.length - 1; while (n > 1 && this.g.measureText(p.slice(0, n)).width > width - x) n--; lines.at(-1).push({ ...r, f, x, w: this.g.measureText(p.slice(0, n)).width, text: p.slice(0, n) }); lines.push([]); x = 0; p = p.slice(n); w = this.g.measureText(p).width; } if (x + w > width) { lines.push([]); x = 0; if (p === ' ') continue; } const last = lines.at(-1).at(-1); if (last && last.f === f && last.mark === r.mark && last.tone === r.tone && last.strike === r.strike) { last.text += p; last.w += w; } else lines.at(-1).push({ ...r, f, x, w, text: p }); x += w; } }
    return lines;
  }
  text(content, { x = 0, width = this.width, size = 34, weight = 400, lead = 1.75, color = this.look.ink, align = 'left' } = {}) {
    const lines = this.wrap(Array.isArray(content) ? content : runsOf(content), width, size, weight), h = Math.round(size * lead), y0 = this.y;
    for (const line of lines) { const total = line.reduce((n, r) => Math.max(n, r.x + r.w), 0), dx = x + (align === 'center' ? (width - total) / 2 : 0), y = this.y; for (const r of line) this.ops.push((g, k) => { if (r.mark) { g.fillStyle = k.mark; g.fillRect(dx + r.x - 2, y + h * .16, r.w + 4, h * .72); } if (r.code && !r.plain) { g.fillStyle = k.line; g.fillRect(dx + r.x - 4, y + h * .16, r.w + 8, h * .7); } g.font = r.f; g.fillStyle = r.tone ? k.tone : color; g.textBaseline = 'middle'; g.fillText(r.text, dx + r.x, y + h / 2); if (r.strike) g.fillRect(dx + r.x, y + h / 2, r.w, 2); }); this.y += h; }
    return this.y - y0;
  }
  rect(x, y, w, h, color, r = 0) { this.ops.push((g, k) => { g.fillStyle = k[color] || color; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); }); }
  gap(n) { this.y += n; this.breaks.push(this.y); }
}
const SIZE = { 1: [50, 1.45], 2: [42, 1.5], 3: [37, 1.55] };
function drawBlock(p, b, i, all, images, nums) {
  const inset = (b.indent || 0) * 40, w = p.width - inset, k = p.look, prev = all[i - 1], tight = prev && ['bullet', 'numbered', 'checkbox'].includes(b.type) && prev.type === b.type; if (i && !tight) p.gap(b.type === 'heading' ? 34 : 18);
  const item = (mark) => { const y = p.y; mark(inset, y); p.text(b.content, { x: inset + 44, width: w - 44, ...(b.checked && { color: k.sub }) }); p.gap(4); };
  if (b.type === 'heading') { const [size, lead] = SIZE[b.level] || SIZE[3]; p.text(b.content, { x: inset, width: w, size, lead, weight: 700 }); p.y += 6; }
  else if (b.type === 'bullet' || b.type === 'toggle') item((x, y) => p.rect(x + 12, y + 25, 9, 9, 'tone', 5)); else if (b.type === 'numbered') item((x, y) => { const n = nums[i] || 1; p.ops.push((g, c) => { g.font = p.font(32, 600); g.fillStyle = c.tone; g.textBaseline = 'middle'; g.fillText(`${n}.`, x + 2, y + 30); }); });
  else if (b.type === 'checkbox') item((x, y) => p.ops.push((g, c) => { g.lineWidth = 3; g.strokeStyle = b.checked ? c.tone : c.sub; g.beginPath(); if (g.roundRect) g.roundRect(x + 3, y + 16, 27, 27, 6); else g.rect(x + 3, y + 16, 27, 27); if (b.checked) { g.fillStyle = c.tone; g.fill(); g.stroke(); g.strokeStyle = c.card; g.beginPath(); g.moveTo(x + 9, y + 30); g.lineTo(x + 15, y + 36); g.lineTo(x + 25, y + 23); } g.stroke(); }));
  else if (b.type === 'quote') { const y = p.y; p.text(b.content, { x: inset + 32, width: w - 32, color: k.sub }); p.rect(inset, y + 8, 6, p.y - y - 16, 'tone', 3); }
  else if (b.type === 'callout' || b.type === 'code') { const at = p.ops.length, y = p.y; p.y += 26; if (b.type === 'code') { for (const l of String(b.content || '').split('\n')) p.text([{ text: l || ' ', code: true, plain: true }], { x: inset + 30, width: w - 60, size: 28, lead: 1.6 }); } else p.text(b.content, { x: inset + 30, width: w - 60 }); p.y += 26; const h = p.y - y; p.ops.splice(at, 0, (g, c) => { g.fillStyle = c.line; g.globalAlpha = .55; g.beginPath(); if (g.roundRect) g.roundRect(inset, y, w, h, 18); else g.rect(inset, y, w, h); g.fill(); g.globalAlpha = 1; }); }
  else if (b.type === 'divider') { p.y += 16; p.rect(inset, p.y, w, 2, 'line'); p.y += 18; }
  else if (b.type === 'image' && images.get(b.id)) { const im = images.get(b.id), iw = Math.min(w, im.naturalWidth), h = Math.round(iw * im.naturalHeight / im.naturalWidth), y = p.y, x = inset + (w - iw) / 2; p.ops.push((g) => { g.save(); g.beginPath(); if (g.roundRect) g.roundRect(x, y, iw, h, 18); else g.rect(x, y, iw, h); g.clip(); g.drawImage(im, x, y, iw, h); g.restore(); }); p.y += h; if (b.caption) { p.y += 6; p.text(b.caption, { x: inset, width: w, size: 27, color: k.sub, align: 'center' }); } }
  else if (b.type === 'table' && b.rows?.length) { const cols = Math.max(...b.rows.map((r) => r.length)), cw = w / cols; for (const [r, row] of b.rows.entries()) { const y = p.y; let h = 0; for (let c = 0; c < cols; c++) { p.y = y + 12; p.text(row[c] || '', { x: inset + c * cw + 10, width: cw - 20, size: 28, lead: 1.5, weight: r === 0 && b.header ? 700 : 400 }); h = Math.max(h, p.y - y + 12); } p.y = y + h; p.rect(inset, p.y, w, 2, 'line'); } }
  else if ((b.content || b.title || b.caption || '').trim()) p.text(b.content || b.title || b.caption, { x: inset, width: w });
}
const flat = (blocks) => blocks.flatMap((b) => (b.cols ? b.cols.flatMap((c) => flat(c.blocks || [])) : [b]));
/** 畫成一張或幾張 canvas。part：{ quote } 一句話、{ points:[…] } 重點 */
export function drawCard({ title, blocks = [], date, sign }, { layout = 'long', look = 'milk', images = new Map(), part = {} } = {}) {
  const css = getComputedStyle(document.documentElement), get = (v, d) => css.getPropertyValue(v).trim() || d, k = LOOKS.find((l) => l.v === look) || LOOKS[0], p = new Paper(k, { ui: get('--f-ui', 'sans-serif'), serif: get('--f-serif', 'serif'), mono: get('--f-mono', 'monospace') }); p.width = W - 2 * (PAD + IN); const foot = [sign, date].filter(Boolean).join('　');
  if (layout === 'quote') { p.y = 60; const q = part.quote || '', size = q.length < 30 ? 62 : q.length < 70 ? 52 : 42; p.ops.push((g, c) => { g.font = px(150, 700, p.fonts.serif); g.fillStyle = c.tone; g.globalAlpha = .35; g.textBaseline = 'alphabetic'; g.fillText('“', -8, 130); g.globalAlpha = 1; }); p.y = 130; p.text(q, { size, lead: 1.7, weight: 500 }); p.y += 50; if (title) p.text(`— ${title}`, { size: 30, color: k.sub }); if (foot) p.text(foot, { size: 26, color: k.sub }); const h = p.y + 40, room = Math.max(0, 760 - h); if (room) p.ops.unshift((g) => g.translate(0, room / 2)); p.y = h + room; }
  else {
    if (title) { p.text(title, { size: 58, lead: 1.4, weight: 700 }); p.y += 10; } if (date && layout === 'long') { p.text(date, { size: 27, color: k.sub }); } p.y += 22; p.rect(0, p.y, p.width, 2, 'line'); p.gap(34);
    if (layout === 'points') (part.points || []).forEach((t, i) => { const y = p.y; p.ops.push((g, c) => { g.fillStyle = c.mark; g.beginPath(); g.arc(27, y + 32, 27, 0, 7); g.fill(); g.font = p.font(28, 700); g.fillStyle = c.ink; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(String(i + 1), 27, y + 33); g.textAlign = 'left'; }); p.text(t, { x: 78, width: p.width - 78, size: 36 }); p.gap(26); });
    else { const all = flat(blocks), nums = {}; let n = 0; all.forEach((b, i) => { n = b.type === 'numbered' ? n + 1 : 0; nums[i] = n; drawBlock(p, b, i, all, images, nums); }); p.gap(8); }
    const last = layout === 'points' ? foot : sign; if (last) { p.y += 24; p.text(last, { size: 27, color: k.sub }); }
  }
  return slice(p, k);
}
function slice(p, k) {
  const cuts = [0]; let from = 0; for (let i = 0; i < p.breaks.length; i++) if (p.breaks[i] - from > MAX) { const at = p.breaks[i - 1] > from ? p.breaks[i - 1] : p.breaks[i]; cuts.push(at); from = at; } cuts.push(p.y);
  return cuts.slice(1).map((to, i) => { const top = cuts[i], h = Math.min(16000, Math.ceil(to - top) + 2 * (PAD + IN)), c = document.createElement('canvas'); c.width = W; c.height = h; const g = c.getContext('2d'); g.fillStyle = k.bg; g.fillRect(0, 0, W, h); if (k.card !== k.bg) { g.fillStyle = k.card; g.shadowColor = 'rgba(60,40,10,.14)'; g.shadowBlur = 40; g.shadowOffsetY = 12; g.beginPath(); if (g.roundRect) g.roundRect(PAD, PAD, W - 2 * PAD, h - 2 * PAD, 36); else g.rect(PAD, PAD, W - 2 * PAD, h - 2 * PAD); g.fill(); g.shadowColor = 'transparent'; } g.save(); g.beginPath(); g.rect(0, PAD, W, h - 2 * PAD); g.clip(); g.translate(PAD + IN, PAD + IN - top); for (const op of p.ops) { op(g, k); g.globalAlpha = 1; } g.restore(); return c; });
}
export const dateLine = (note, day) => fmtDate(day, { year: true });

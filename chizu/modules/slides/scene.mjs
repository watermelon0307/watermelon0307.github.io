// 一張投影片 → 一張「圖面」：每樣東西的位置、大小、顏色都算好。畫面、縮圖、播放、列印、.pptx、圖片都讀這一份，才不會各長各的。
//   sceneOf(deck, i) → { W, H, bg, C, F, T, els, grid, steps（要按幾下才全部出現）, issues:[{ path, kind }] }
import { ratioOf, norm, sectionsOf, layoutOf, elId, slim, groups } from './model.mjs';
import { lookOf } from './looks.mjs';
import { paletteOf, colorOf, tokenOf, text, fitted } from './kit.mjs';
import { bullets, two, compare, gallery, photo, big, timeline, steps, tableLay, chartLay, image, tableEl, parasOf } from './layouts.mjs';
import { plain, paraHeight, cuts } from './measure.mjs';

const BODY = { bullets, two, compare, gallery, big, timeline, steps, table: tableLay, chart: chartLay };
const SCALE = { s: 0.9, m: 1, l: 1.13 };
/** 主題自己的裝飾（不是跟著內容走的）。匯出 .pptx 時放進版面配置 */
const asBase = (e) => (e.deco && e.k !== 'text' ? { ...e, base: true } : e);
const secCache = new WeakMap();
const sectionsCached = (slides) => { if (!secCache.has(slides)) secCache.set(slides, sectionsOf(slides).filter((x) => x.name)); return secCache.get(slides); };

/** 排版時需要知道的事：尺寸、顏色、字體、第幾張、在哪一節 */
export function contextOf(deck, i) {
  const slides = deck.slides, s = norm(slides[i]), look = deck.look || {}, T = lookOf(look.theme), R = ratioOf(deck.ratio), z = (px) => px * R.k, C = paletteOf(T, s.bg ? { ...look, bg: colorOf(paletteOf(T, look), s.bg) } : look), secs = sectionsCached(slides), F = { title: look.title || T.fonts.title, body: look.body || T.fonts.body, num: T.fonts.num === 'mono' ? 'mono' : look.title || T.fonts.num, serif: 'serif', mono: 'mono' };
  const c = { deck, title: deck.title || '', s, deckW: R.w, W: R.w, H: R.h, P: R.h > R.w, z, C, F, T, n: i + 1, N: slides.length, secs, sec: secs.reduce((n, x, k) => (x.from <= i ? k : n), -1), foot: deck.foot || '', showNo: deck.no !== false, size: z(T.size) * (SCALE[look.size] || 1) };
  c.has = () => !!s.pics[0]?.src;
  c.nums = () => (C.faint ? C.ink : C.text);
  c.image = (p, k, box, o = {}) => ({ id: p?.id ? 'pic:' + p.id : 'pic' + k, k: 'img', path: 'pic:' + k, ...box, ...(p?.src ? { src: p.src, alt: p.alt || p.cap || '', fit: p.fit || 'cover', fx: p.fx ?? 50, fy: p.fy ?? 50, fig: p } : { ghost: true, ph: '放一張圖' }), ...o });
  c.shot = (box, o) => (c.has() ? [c.image(s.pics[0], 0, box, o)] : []);
  // 封面最下面一行：作者與日期；感謝頁是聯絡方式
  c.tail = (box, { ph, ...o }) => { if (s.lay !== 'thanks') return fitted(c, 'by', s.by, { ...box, lh: 1.5, ph: ph || '名字、日期', min: 0.7, ...o }).el; const list = s.items.filter((x) => plain(x.t).trim()); return list.length ? text('items', list.map((x) => ({ id: x.id, t: x.t })), box, { lh: 1.5, list: true, ...o }) : text('items', '', box, { lh: 1.5, ghost: true, ph: '聯絡方式', list: true, ...o }); };
  c.said = (box, o, by) => { const x = s.items[0] || { id: 'i_first' }, short = plain(x.t).length < 22 ? 1.24 : 1, q = fitted(c, `item:${x.id}:t`, x.t, { ...box, font: 'title', ph: '一句值得記住的話', ...o, size: o.size * short }); return [q.el, fitted(c, `item:${x.id}:d`, x.d, { x: box.x, y: 0, w: box.w, h: c.z(60), lh: 1.5, ph: '誰說的', min: 0.7, ...by }).el]; };
  return c;
}

function build(deck, i) {
  const c = contextOf(deck, i), { s, T, z } = c; let f;
  if (s.lay === 'free') { const g = T.frame({ ...c, s: { ...s, title: '' } }); f = { ...g, els: g.els.filter((e) => e.role && !e.ghost) }; }
  else if (s.lay === 'cover' || s.lay === 'thanks') { f = T.cover(c); f.els = f.els.map(asBase); if (s.lay === 'thanks') f.els = f.els.map((e) => (e.ghost && e.path === 'title' ? { ...e, ph: '謝謝大家' } : e.ghost && e.path === 'sub' ? { ...e, ph: '最後想說的一句話' } : e)); }
  else if (s.lay === 'section') { f = T.section(c); f.els = f.els.map(asBase); }
  else if (s.lay === 'quote') { f = T.quote(c); if (plain(s.title).trim()) f.els.push(fitted(c, 'title', s.title, { x: z(c.P ? 56 : 80), y: z(T.id === 'paper' ? 60 : 44), w: c.W * 0.7, h: z(40), size: z(22), color: f.bg ? f.els.find((e) => e.path)?.color : c.C.sub }).el); }
  else if (s.lay === 'photo') f = photo(c);
  else if (s.lay === 'image') f = image(c);
  else { const g = T.frame(c); f = { ...g, els: [...g.els.map(asBase), ...BODY[s.lay](c, g)] }; }
  const els = f.els.filter(Boolean); els.forEach((e, k) => { if (!e.id) e.id = 'd' + k; });
  if (s.els.length) els.push(...s.els.map((e) => freeEl(c, e)));
  for (const e of els) if (e.k === 'text' && e.font === 'title' && !e.list && !e.ghost && e.paras.length === 1) { const cut = cuts(e.paras[0].t, e.w - (e.pad || 0) * 2, e.size, { font: c.F.title, weight: e.weight, track: e.track }); if (cut) e.paras = [{ ...e.paras[0], cut }]; }
  const scene = { W: c.W, H: c.H, bg: f.bg || c.C.bg, C: c.C, F: c.F, T, els, grid: f.grid || null, lay: s.lay, slide: s, n: i + 1 };
  scene.steps = s.build === 'each' ? stepsIn(els) : 0;
  scene.issues = els.filter((e) => e.over && !e.ghost).map((e) => ({ path: e.path, kind: 'over' }));
  if (!scene.issues.length) { const small = els.find((e) => (e.list || e.k === 'table') && e.shrink && e.shrink < 0.8); if (small) scene.issues.push({ path: small.path, kind: 'small' }); }
  return scene;
}
/** 逐項出現：一個重點、一格、一張圖算一步。自由排列照每個東西自己設定的順序 */
function stepsIn(els) {
  let n = 0; const seen = new Map();
  for (const e of els) {
    if (e.ghost) continue;
    if (e.free) { if (e.b) { n = Math.max(n, e.b); e.step = e.b; } continue; }
    if (e.g !== undefined) { if (!seen.has(e.g)) seen.set(e.g, ++n); e.step = seen.get(e.g); }
    else if (e.list && e.paras.length > 1) e.paras.forEach((p) => { if (!p.lv) n++; p.step = Math.max(1, n); });
  }
  return n;
}
// 同一份內容只算一次。投影片的物件改過就是新的，所以用它當鑰匙
const cache = new WeakMap();
export function sceneOf(deck, i) {
  const s = deck.slides[i]; if (!s) return null;
  const secs = sectionsCached(deck.slides), key = JSON.stringify([i, deck.slides.length, deck.look, deck.ratio, deck.foot, deck.no, deck.foot ? '' : deck.title, secs.map((x) => x.name + x.from)]), hit = cache.get(s);
  if (hit?.key === key) return hit.scene;
  const scene = build(deck, i); cache.set(s, { key, scene }); return scene;
}

// ── 自由排列 ──
/** 使用者自己放的東西：顏色名字換成現在主題的顏色，字高算好 */
export function freeEl(c, e) {
  const base = { ...e, free: true, path: 'el:' + e.id }, col = (v, d) => colorOf(c.C, v, d);
  if (e.k === 'text') { const paras = e.items ? parasOf(c, e.items) : [{ t: e.t || '' }], empty = !paras.some((p) => plain(p.t).trim()); return { ...base, lh: e.lh || 1.45, weight: e.weight || 400, font: e.font || 'body', align: e.align || 'left', valign: e.valign || 'top', size: e.size || c.size, paras, list: !!e.items, color: col(e.color, c.C.ink), fill: col(e.fill, null), ...(empty ? { ghost: true, ph: '打字', soft: true } : {}) }; }
  if (e.k === 'shape') return { ...base, fill: col(e.fill, c.C.accent), line: col(e.line, null), color: col(e.color, null) };
  if (e.k === 'line') return { ...base, color: col(e.color, c.C.ink), lw: e.lw || 3 };
  if (e.k === 'table') return { ...tableEl(c, base.path, e.table, e, { size: e.size }), ...base, look: undefined, ...pickLook(tableEl(c, base.path, e.table, e, { size: e.size })) };
  if (e.k === 'chart') return { ...base, rows: e.table?.rows || [], chart: e.chart || { type: 'bar' }, textSize: e.size || c.size * 0.72 };
  return { ...base, alt: e.alt || '', fit: e.fit || 'cover', fx: e.fx ?? 50, fy: e.fy ?? 50, ...(e.src ? {} : { ghost: true, ph: '放一張圖', soft: true }) };
}
const pickLook = ({ rows, head, widths, heights, align, size, px, py, look, headFill, headColor, color, lineColor, soft, bold, font, h }) => ({ rows, head, widths, heights, align, size, px, py, look, headFill, headColor, color, lineColor, soft, bold, font, h });
/** 一塊字需要多高 */
export function textHeight(c, e, w = e.w) { const paras = e.items ? parasOf(c, e.items) : [{ t: e.t || ' ' }], pad = (e.pad || 0) * 2; return Math.ceil(paraHeight(paras, w - pad, e.size || c.size, { font: c.F[e.font || 'body'], weight: e.weight || 400, line: e.lh || 1.45 }) + pad); }

/** 有版型的一張 → 自由排列：每樣東西照現在的位置變成可以搬動的物件 */
export function toFree(deck, i) {
  const scene = sceneOf(deck, i), C = scene.C, s = norm(deck.slides[i]), tok = (v) => tokenOf(C, v), box = (e) => ({ x: r1(e.x), y: r1(e.y), w: r1(e.w), h: r1(e.h) }), els = [];
  if (s.lay === 'free') return deck.slides[i];
  for (const e of scene.els) {
    if (e.free) { els.push(s.els.find((x) => 'el:' + x.id === e.path)); continue; }
    if (e.ghost || ['no', 'foot', 'nav'].includes(e.role)) continue;
    const id = elId(), lock = e.deco ? { lock: true } : {}, rot = e.rot ? { rot: e.rot } : {};
    if (e.k === 'text') {
      const list = e.list && e.paras.length > 0, one = { id, k: 'text', ...box(e), size: r1(e.size), weight: e.weight, font: e.font, color: tok(e.color), align: e.align, valign: e.valign, lh: e.lh, ...lock };
      els.push(list ? { ...one, items: e.paras.map((p) => ({ id: p.id || elId(), t: p.t, ...(p.lv ? { lv: p.lv } : {}), ...(p.mark === 'num' ? { n: 1 } : {}) })) } : { ...one, t: e.paras[0].t, ...(e.track ? { track: e.track } : {}) });
    } else if (e.k === 'shape') els.push({ id, k: 'shape', s: e.s, ...box(e), fill: e.fill ? tok(e.fill) : 'none', ...(e.line ? { line: tok(e.line), lw: r1(e.lw) } : {}), ...(e.r ? { r: r1(e.r) } : {}), ...(e.op ? { op: e.op } : {}), ...(e.grad ? { grad: e.grad } : {}), ...lock, ...rot });
    else if (e.k === 'line') els.push({ id, k: 'line', x1: r1(e.x1), y1: r1(e.y1), x2: r1(e.x2), y2: r1(e.y2), color: tok(e.color), lw: r1(e.lw), ...(e.a2 ? { a2: e.a2 } : {}), ...lock });
    else if (e.k === 'img') els.push({ id, k: 'img', ...box(e), src: e.src, alt: e.alt, fit: e.fit, fx: e.fx, fy: e.fy, ...(e.r ? { r: r1(e.r) } : {}), ...(e.border ? { border: true } : {}), ...rot });
    else if (e.k === 'table') els.push({ id, k: 'table', ...box(e), table: { rows: e.rows, head: e.head }, size: r1(e.size) });
    else if (e.k === 'chart') els.push({ id, k: 'chart', ...box(e), table: { rows: e.rows, head: true }, chart: e.chart, size: r1(e.textSize) });
  }
  return slim({ id: s.id, lay: 'free', title: s.title, notes: s.notes, sec: s.sec, trans: s.trans, skip: s.skip, bg: scene.bg === paletteOf(scene.T, deck.look).bg ? undefined : tok(scene.bg), was: s.lay, els });
}
const r1 = (n) => Math.round((n || 0) * 10) / 10;
/** 自由排列 → 內容：最大的字當標題，其他字由上往下收成重點 */
export function toPlain(s) {
  const texts = s.els.filter((e) => e.k === 'text' && !e.lock && (e.items?.length || plain(e.t).trim())), top = [...texts].filter((e) => !e.items).sort((a, b) => b.size - a.size || a.y - b.y)[0], rest = texts.filter((e) => e !== top).sort((a, b) => a.y - b.y || a.x - b.x), tb = s.els.find((e) => e.k === 'table' || e.k === 'chart');
  return { ...s, lay: 'bullets', title: s.els.some((e) => e.k === 'text' && plain(e.t || '') === plain(s.title)) || !top ? s.title : top.t.replace(/\n/g, ' '), items: rest.filter((e) => plain(e.t || '') !== plain(s.title)).flatMap((e) => e.items || [{ id: e.id, t: e.t.replace(/\n/g, ' ') }]), pics: s.els.filter((e) => e.k === 'img' && e.src).map((e) => ({ id: e.id, src: e.src, alt: e.alt, fit: e.fit, fx: e.fx, fy: e.fy })), table: tb?.table || null, chart: tb?.chart || null, els: [] };
}

// ── 太擠了 ──
/** 這張需要提醒嗎？null：剛好 */
export function crowded(deck, i) {
  const sc = sceneOf(deck, i), s = sc?.slide; if (!s || s.lay === 'free') return null;
  if (sc.issues.some((x) => x.kind === 'over')) return { level: 'over', text: '字放不下，會超出版面', split: canSplit(s) };
  if (sc.issues.length) return { level: 'small', text: '字有點多，坐後面的人會看不清楚', split: canSplit(s) };
  return null;
}
const units = (s) => (s.lay === 'table' ? (s.table?.rows.length || 1) - 1 : ['two', 'compare'].includes(s.lay) ? Math.min(...[0, 1].map((c) => groups(s.items.filter((x) => (x.c || 0) === c)).length)) : s.items.length ? groups(s.items).length : 0);
export const canSplit = (s) => units(norm(s)) > 1;
/** 拆成兩張（或更多）：不把一個重點和它的子項分開，拆完每一張都放得下 */
export function splitSlide(deck, i, newIds) {
  const s = norm(deck.slides[i]), total = units(s); if (total < 2) return [deck.slides[i]];
  const cut = (parts) => {
    const per = Math.ceil(total / parts);
    return Array.from({ length: Math.ceil(total / per) }, (_, k) => {
      const a = k * per, b = a + per, take = (list) => groups(list).slice(a, b).flatMap((g) => [g.head, ...g.kids]);
      const part = s.lay === 'table' ? { table: { ...s.table, rows: [...(s.table.head === false ? [] : [s.table.rows[0]]), ...s.table.rows.slice(s.table.head === false ? a : a + 1, s.table.head === false ? b : b + 1)] } } : { items: ['two', 'compare'].includes(s.lay) ? [0, 1].flatMap((c) => take(s.items.filter((x) => (x.c || 0) === c))) : take(s.items) };
      return slim({ ...s, ...part, ...(k ? { id: newIds(), notes: '', sec: undefined, els: [], pics: s.lay === 'image' ? s.pics : [], title: s.title ? `${s.title}（續）` : '' } : {}) });
    });
  };
  for (let n = 2; n <= Math.min(total, 6); n++) { const parts = cut(n), trial = { ...deck, slides: [...deck.slides.slice(0, i), ...parts, ...deck.slides.slice(i + 1)] }; if (n === Math.min(total, 6) || parts.every((_, k) => !crowded(trial, i + k))) return parts; }
  return [deck.slides[i]];
}
export { layoutOf };

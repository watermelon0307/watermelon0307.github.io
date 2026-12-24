// 下面那一盤工具。上半是攤開來的材料（版型、紙膠帶、紙…直接畫出實物給你挑），下半是一排分類；選到東西時換成那一樣能做的事。
// 平板上這一盤放在右邊，材料改成往下排。
import { h, icon, paint, chips, range, btn } from '../../social/kit.mjs';
import { ART, GROUPS, artOf, artSize, drawArt } from './art.mjs';
import { FORMATS, PAPERS, WEAVES, INKS, FRAMES, LOOKS, GROUNDS, frameOf, paintBack, paintEl, paintSheet, sizeOf, toned, bleed, canon } from './paint.mjs';
import { FACES, layout, draw as write, fontsReady } from './type.mjs';
import { fits, photosOn, compose } from './layouts.mjs';
import { photoImg } from './photos.mjs';

const dpr = () => Math.min(3, window.devicePixelRatio || 1) * 1.1;
// ---------- 小樣 ----------
const jobs = []; let running = false;
const later = (el, fn) => { jobs.push([el, fn]); if (!running) { running = true; setTimeout(run, 0); } };
async function run() { while (jobs.length) { const [el, fn] = jobs.shift(); if (!el.isConnected) { if (!el.__late) { el.__late = true; setTimeout(() => el.isConnected && later(el, fn), 260); } continue; } try { await fn(); } catch (e) { console.warn('[collage]', e); } await new Promise((r) => setTimeout(r, 0)); } running = false; }   // 重畫時做出來又沒用上的節點不在畫面裡，不用畫
/** 一塊小畫布：key 一樣就不重畫。fn(畫布, 2D) 可以是 async */
export const swatch = (key, w, hh, fn, cls) => h('canvas.cl-sw', { key, keep: true, class: cls, 'aria-hidden': 'true', style: { width: w + 'px', height: hh + 'px' }, ref: (c) => { if (c.__on) return; c.__on = true; c.width = Math.round(w * dpr()); c.height = Math.round(hh * dpr()); later(c, () => fn(c, c.getContext('2d'))); } });
/** 素材的小樣：長的只畫一段 */
export const artSwatch = (a, tint, box = 68) => swatch('a' + a.id + (tint || '') + box, box, box, async (c, g) => { await fontsReady(['dido', 'lite']); const n = artSize(a), w = a.long ? Math.min(n.w, a.h * 2.6) : n.w, m = 6, f = Math.min((box - m * 2) / w, (box - m * 2) / n.h), k = c.width / box; g.translate((c.width - w * f * k) / 2, (c.height - n.h * f * k) / 2); g.scale(f * k, f * k); drawArt(g, a, { c: tint, w, k: f * k, q: 5 }); });
/** 用現在的照片排出來的樣子 */
export const layoutSwatch = (tpl, photos, ctx, { h: hh = 82, turn = 0, w } = {}) => { const W = w || Math.round(hh / FORMATS[tpl.f].r), H = w ? Math.round(w * FORMATS[tpl.f].r) : hh; return swatch(['t', tpl.id, turn, W, ctx.title, photos.map((p) => p.b + (p.k || '')).join()].join('|'), W, H, async (c, g) => { const see = new Map(); await Promise.all(photos.map(async (p) => see.set(p.b, await photoImg(p.b).catch(() => null)))); let i = 0; const data = compose(null, tpl, photos.map((p) => ({ ...p, id: null })), ctx, { turn, see: (b) => see.get(b), id: () => 's' + i++ }); for (const k in data) if (data[k] == null) delete data[k]; const o = await paintSheet(data, c.width, async (b) => see.get(b)); g.drawImage(o, 0, 0, c.width, c.height); o.width = 1; }, 'sheet'); };

/** 照片裡的顏色：挑幾個差得夠開的，給底紙和字用 */
export function colorsOf(imgs, n = 5) {
  const c = document.createElement('canvas'); c.width = c.height = 20; const g = c.getContext('2d', { willReadFrequently: true }), bin = new Map();
  for (const im of imgs) { g.drawImage(im, 0, 0, 20, 20); const d = g.getImageData(0, 0, 20, 20).data; for (let i = 0; i < d.length; i += 4) { const key = (d[i] >> 5) * 64 + (d[i + 1] >> 5) * 8 + (d[i + 2] >> 5), b = bin.get(key) || [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; bin.set(key, b); } }
  const all = [...bin.values()].map((b) => { const [r, gg, bb] = [b[0] / b[3], b[1] / b[3], b[2] / b[3]], hi = Math.max(r, gg, bb), lo = Math.min(r, gg, bb); return { rgb: [r, gg, bb], v: Math.sqrt(b[3]) * (1 + (hi - lo) / 90) }; }).sort((a, b) => b.v - a.v), out = [];
  for (const x of all) { if (out.every((y) => Math.hypot(...x.rgb.map((v, i) => v - y[i])) > 62)) out.push(x.rgb); if (out.length >= n) break; } return out.map((c3) => '#' + c3.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase());
}

// ---------- 整盤 ----------
const KIND = { p: '照片', t: '文字', a: '素材' };
export class Tray {
  /** o：{ desk, board, act(動作, 元素), ctx() → 標題日期名字, layouts(tpl) } */
  constructor(o) { Object.assign(this, o); this.tab = 'tpl'; this.fmt = null; this.group = 'tape'; this.opt = {}; this.sel = null; this.own = []; this.el = h('section.cl-tray', { 'aria-label': '工具' }); this.panel = h('div.cl-panel'); this.bar = h('div.cl-tabs'); this.el.append(this.panel, this.bar); }
  pick(id) { this.sel = id; this.draw(true); }
  mode(id) { this.crop = id; this.draw(true); }
  go(tab) { this.tab = tab; this.draw(true); }
  draw(top) {
    const e = this.sel && this.desk.el(this.sel); this.kind = e?.t || ''; const [head, body] = this.crop ? this.#crop() : e ? this.#one(e) : this.#all();
    paint(this.panel, head && h('div.cl-p-top', { key: 'top' + (e ? e.t : 'all') }, head), body); paint(this.bar, this.crop ? [btn('裁好了', () => this.board.crop(null), { kind: 'main', block: true, key: 'ok' })] : e ? this.#acts(e) : this.#tabs()); this.bar.classList.toggle('acts', !!e || !!this.crop);
    if (top) { this.bar.scrollLeft = 0; const s = this.panel.querySelector('.cl-strip'); if (s && !e) s.scrollLeft = 0; }
  }

  // ---------- 沒選東西：版型、照片、文字、素材、底紙 ----------
  #tabs() { const b = (id, glyph, label, run) => h('button.cl-tb', { key: id, 'aria-pressed': run ? undefined : this.tab === id, onclick: run || (() => this.go(id)) }, icon(glyph), h('span', label)); return [b('tpl', 'grid', '版型'), b('photo', 'image-plus', '照片', () => this.act('photo')), b('text', 'type', '文字', () => this.act('text')), b('art', 'sticker', '素材'), b('bg', 'layers', '底紙')]; }
  #all() { return this.tab === 'art' ? this.#art() : this.tab === 'bg' ? this.#bg() : this.#tpl(); }
  #tpl() {
    const d = this.desk.data, ps = photosOn(d), f = this.fmt || d.f || 'tall', list = fits(f, ps.length), ctx = this.ctx(), on = d.tpl?.id;
    const head = [chips(Object.entries(FORMATS).map(([k, v]) => [k, v.name]), f, (k) => { this.fmt = k; this.draw(true); }, { line: true, label: '紙的形狀' })];
    const tile = (key, label, art, run, pressed) => h('button.cl-tile', { key, onclick: run, 'aria-pressed': pressed, 'aria-label': label }, art, h('span', label));
    if (!ps.length) return [head, h('div.cl-strip', { key: 'none' }, h('p.cl-say', '放了照片，這裡會有排好的樣子可以挑。'), f !== d.f && btn('換成這個形狀', () => this.act('shape', f), { kind: 'soft', small: true }))];
    return [head, h('div.cl-strip', { key: 's' + f }, f !== d.f && tile('keep', '照現在的排', h('span.cl-keep', { style: { width: Math.round(82 / FORMATS[f].r) + 'px' } }, icon('move')), () => this.act('shape', f)), list.map((t) => tile(t.id, t.name, h('span.im', layoutSwatch(t, ps, ctx, { turn: t.id === on ? d.tpl.turn || 0 : 0 }), t.id === on && ps.length > 1 && h('i', icon('shuffle'))), () => this.layouts(t, t.id === on ? (d.tpl.turn || 0) + 1 : 0), t.id === on)), !list.length && h('p.cl-say', '這個形狀放不下 ' + ps.length + ' 張，換一個形狀，或拿掉幾張。'))];
  }
  #art() { const list = ART.filter((a) => a.group === this.group); return [[chips(GROUPS, this.group, (g) => { this.group = g; this.draw(true); }, { line: true, label: '素材的種類' })], h('div.cl-strip.arts', { key: 's' + this.group }, list.map((a) => h('button.cl-art', { key: a.id, onclick: () => this.act('art', a), 'aria-label': '放上' + a.name }, artSwatch(a))))]; }
  #bg() {
    const bg = this.desk.data.bg || {}, set = (p) => this.desk.commit({ bg: { ...bg, ...p } }, { join: 'bg' }), dot = (c, label) => h('button.cl-ink.paper', { key: c, 'aria-pressed': (bg.c || '').toUpperCase() === c.toUpperCase(), 'aria-label': label, style: { '--c': c }, onclick: () => set({ c }) });
    return [[h('div.cl-inks', PAPERS.map(([c, n]) => dot(c, n)), this.own.length ? h('i.gap') : null, this.own.map((c, i) => dot(c, '照片裡的顏色 ' + (i + 1))))], h('div.cl-strip', { key: 'bg' }, WEAVES.map(([p, n]) => h('button.cl-tile', { key: p || 'plain', 'aria-pressed': (bg.p || '') === p, 'aria-label': '紙的紋路：' + n, onclick: () => set({ p }) }, h('span.im', swatch('w' + p + bg.c, 72, 72, (c, g) => { const k = c.width / 420; g.scale(k, k); paintBack(g, 1000, { c: bg.c, p }); }, 'sheet')), h('span', n))))];
  }

  // ---------- 選到東西 ----------
  #acts(e) {
    const a = e.t === 'a' ? artOf(e.i) : null, frame = e.t === 'p' ? frameOf(e) : null, o = this.#opt(e), run = (id) => () => this.act(id, e);
    const one = (id, glyph, label, fn) => h('button.cl-tb', { key: id, 'aria-pressed': fn ? undefined : o === id, class: id === 'drop' && 'bad', onclick: fn || (() => { this.opt[e.t] = id; this.draw(); }) }, icon(glyph), h('span', label));
    return [one('ok', 'check', '放開', () => this.board.select(null)),
      e.t === 'p' ? [one('crop', 'crop', '裁切', run('crop')), one('frame', 'frame', '邊框'), one('look', 'film', '色調'), frame.write && one('note', 'pen', '寫字', run('note')), one('swap', 'images', '換一張', run('swap'))]
        : e.t === 't' ? [one('words', 'pencil', '改字', run('words')), one('face', 'type', '字體'), one('ink', 'palette', '顏色'), one('set', 'text-quote', '排法'), one('ground', 'highlighter', '襯底')]
          : [a?.say && one('words', 'pencil', a.date ? '改日期' : '改字', run('words')), a?.tints.length > 1 && one('tint', 'palette', '顏色'), one('flip', 'flip-horizontal', '左右翻', run('flip'))],
      one('fine', 'move', '微調'), one('up', 'arrow-up', '往上疊', run('up')), one('down', 'arrow-down', '往下疊', run('down')), one('copy', 'copy', '複製', run('copy')), one('drop', 'trash', '拿掉', run('drop'))];
  }
  #opt(e) { const all = { p: ['frame', 'look', 'fine'], t: ['face', 'ink', 'set', 'ground', 'fine'], a: ['tint', 'fine'] }[e.t], a = this.opt[e.t]; const o = all.includes(a) ? a : all[0]; return o === 'tint' && !(artOf(e.i)?.tints.length > 1) ? 'fine' : o; }
  #put(e, p, join) { const n = { ...e, ...p }; for (const k in p) if (p[k] == null || p[k] === '') delete n[k]; this.desk.commit({ ['e:' + e.id]: n }, { join }); }
  #one(e) {
    const o = this.#opt(e), tile = (key, label, art, run, on) => h('button.cl-tile', { key, onclick: run, 'aria-pressed': on, 'aria-label': label }, h('span.im', art), h('span', label));
    if (o === 'fine') return [null, this.#fine(e)];
    if (o === 'frame') return [null, h('div.cl-strip', { key: 'frame' }, FRAMES.map((f) => tile(f.id || 'none', f.name, this.#photo(e, { m: f.id }, 'f' + f.id), () => this.#put(e, { m: f.id }), (e.m || '') === f.id)))];
    if (o === 'look') return [null, h('div.cl-strip', { key: 'look' }, LOOKS.map(([k, n]) => tile(k || 'none', n, this.#photo(e, { m: '', k }, 'l' + k), () => this.#put(e, { k, kt: null }), (e.k || '') === k)))];
    if (o === 'face') { const s = [...(e.s || '').replace(/\s/g, '')].slice(0, 3).join('') || '拾光'; return [null, h('div.cl-strip', { key: 'face' }, FACES.map((f) => tile(f.id, f.name, swatch('F' + f.id + s, 108, 76, async (c, g) => { await fontsReady([f.id]); const k = c.width / 108; g.scale(k, k); let z = 34, l = layout({ s, f: f.id, size: z, b: e.b }); if (l.w > 96) { z *= 96 / l.w; l = layout({ s, f: f.id, size: z, b: e.b }); } g.translate((108 - l.w) / 2, (76 - l.h) / 2); write(g, l, getComputedStyle(c).color); }), () => this.#put(e, { f: f.id }), e.f === f.id)))]; }
    if (o === 'ink') { const c0 = (e.c || INKS[0]).toUpperCase(), dot = (c, label) => h('button.cl-ink', { key: c, 'aria-pressed': c0 === c.toUpperCase(), 'aria-label': label, style: { '--c': c }, onclick: () => this.#put(e, { c }) }); return [null, h('div.cl-strip.inks', { key: 'ink' }, INKS.map((c, i) => dot(c, '墨色 ' + (i + 1))), this.own.length ? h('i.gap') : null, this.own.map((c, i) => dot(c, '照片裡的顏色 ' + (i + 1))))]; }
    if (o === 'set') { const b = (key, glyph, label, on, p) => h('button.cl-tb', { key, 'aria-pressed': on, onclick: () => this.#put(e, p) }, icon(glyph), h('span', label)), sl = (label, v, lo, hi, step, run) => h('label.cl-slide', h('span', label), range(v, (x, done) => done && run(x), { min: lo, max: hi, step, label })); return [null, h('div.cl-set', { key: 'set' }, h('div.r', b('l', 'align-left', e.v ? '靠上' : '靠左', (e.a || 'l') === 'l', { a: null }), b('c', 'align-center', '置中', e.a === 'c', { a: 'c' }), b('r', 'align-right', e.v ? '靠下' : '靠右', e.a === 'r', { a: 'r' }), b('v', 'columns', e.v ? '改橫排' : '改直排', !!e.v, { v: e.v ? null : 1, w: null }), b('b', 'bold', '粗一點', !!e.b, { b: e.b ? null : 1 })), h('div.r2', sl('行距', Math.round((e.lh || 1.5) * 100), 110, 260, 5, (x) => this.#put(e, { lh: x / 100 }, 'lh' + e.id)), sl('字距', Math.round((e.ls || 0) * 100), 0, 80, 2, (x) => this.#put(e, { ls: x / 100 }, 'ls' + e.id))))]; }
    if (o === 'ground') return [null, h('div.cl-strip', { key: 'ground' }, GROUNDS.map(([p, n]) => tile(p || 'none', n, swatch('G' + p + e.c + e.f, 96, 76, async (c, g) => { await fontsReady([e.f]); const k = c.width / 96, el = { t: 't', s: '字', f: e.f, size: 40, c: e.c, p, b: e.b, ls: .1 }, z = sizeOf(el); if (!p) { g.fillStyle = '#EFE9DD'; g.fillRect(0, 0, c.width, c.height); } const q = paintEl(el, k, null); g.drawImage(q.c, (48 - z.w / 2 - q.pad) * k, (38 - z.h / 2 - q.pad) * k); }), () => this.#put(e, { p }), (e.p || '') === p)))];
    const a = artOf(e.i); return [null, h('div.cl-strip.arts', { key: 'tint' + e.i }, (a?.tints || []).map((c) => h('button.cl-art', { key: c, 'aria-pressed': (e.c || a.tints[0]) === c, 'aria-label': '換顏色', onclick: () => this.#put(e, { c }) }, artSwatch(a, c)))) ];
  }
  /** 邊框、色調的小樣：用這張照片自己畫 */
  #photo(e, p, key) { const r = e.w / e.h, w = r > 1 ? 210 : 210 * r, hh = r > 1 ? 210 / r : 210; return swatch(['P', key, e.b, canon(e.c), Math.round(r * 50), key[0] === 'f' ? e.k || '' : ''].join('|'), 96, 96, async (c, g) => { const im = await photoImg(e.b), el = { ...e, ...p, w, h: hh, r: 0, n: '' }, look = p.k ?? e.k, src = look ? toned(im, look, 420) : im, z = sizeOf(el), k = c.width / 96, f = 84 / Math.max(z.w, z.h), q = paintEl(el, f * k, src), pad = bleed(el) * f; g.drawImage(q.c, ((96 - z.w * f) / 2 - pad) * k, ((96 - z.h * f) / 2 - pad) * k); }); }
  #fine() {
    const b = (key, glyph, label, run) => h('button.cl-fb', { key, class: key === 'ccw' && 'back', 'aria-label': label, title: label, onclick: run }, icon(glyph)), n = (...a) => () => this.board.nudge(...a);
    return h('div.cl-fine', { key: 'fine' }, h('div', b('l', 'arrow-left', '往左', n(-2, 0)), b('u', 'arrow-up', '往上', n(0, -2)), b('d', 'arrow-down', '往下', n(0, 2)), b('r', 'arrow-right', '往右', n(2, 0))), h('div', b('m', 'minus', '小一點', n(0, 0, 0, .96)), b('p', 'plus', '大一點', n(0, 0, 0, 1 / .96)), b('ccw', 'rotate', '往左轉', n(0, 0, -1)), b('cw', 'rotate', '往右轉', n(0, 0, 1))));
  }
  #crop() { const e = this.board.now(this.crop), z = e?.c?.[2] || 1; return [null, h('div.cl-crop', { key: 'crop' }, h('p.cl-say', '拖照片換位置，兩指或拉桿放大。'), h('label.cl-slide', h('span', '放大'), range(Math.round(z * 100), (x, done) => this.board.cropZoom(x / 100, done), { min: 100, max: 600, step: 5, label: '放大' })))]; }
}
export { KIND };

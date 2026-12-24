// 郵票冊：照片印成郵票，打齒孔、寫面值，拿郵戳蓋下去。黑頁插進透明條裡，白頁後面墊一片護票卡。
import { h, btn, icon, field, input, range, segmented } from '../../social/kit.mjs';
import { pickPhotos, putMedia } from '../../social/media.mjs';
import * as time from '../../social/time.mjs';
import { STAMPS, stampSize, INKS, drawStamp, mount, MARKS, PAGES, STRIPS, HEIGHT, stripAt, drawAlbum, drawStrips } from './stamp-art.mjs';
import { photo } from './ink.mjs';
import { art, dots, looks, label, tray, ratios, num, str, col, ref, one, thin } from './parts.mjs';

const W = 1000, H = HEIGHT, UNITS = ['元', '分', '円', '¢', '無'], KINDS = Object.entries(STAMPS).map(([k, t]) => [k, t[0]]), st = { who: '', q: '' }, today = () => time.dayKey();
const slotY = (i, hh) => stripAt(i) + 14 - hh / 2, dims = (it) => { const s = stampSize(it.f); return { w: s.w * (it.s || 1), h: s.h * (it.s || 1) }; };
/** 下一個空位：一條一條、由左到右 */
function spot(d, w, hh) { for (let i = 0; i < STRIPS; i++) { const y = slotY(i, hh); if (y - hh / 2 < (i ? stripAt(i - 1) - 4 : 118)) continue; for (let x = 92 + w / 2; x + w / 2 < W - 48; x += 9) if (!d.items.some((o) => { const s = dims(o); return Math.abs(o.x - x) < (s.w + w) / 2 + 13 && Math.abs(o.y - y) < (s.h + hh) / 2 - 24; })) return { x: Math.round(x), y: Math.round(y) }; } return { x: W / 2, y: slotY(1, hh) }; }

/** 做一張郵票：上面是大的樣子，點一下就把郵戳蓋在那裡 */
export function form(stage, it, { ok = '放進冊子' } = {}) {
  let x = { f: 'full', v: '15', u: '元', land: '紀念郵票', year: String(new Date().getFullYear()), ...JSON.parse(JSON.stringify(it)) }, s, live = null; const MAXK = 1.24, zone = () => { const t = stampSize(x.f), k = Math.min(300 / t.w, 268 / t.h, MAXK); return { ...t, k, W: (t.w + 36) * k, H: (t.h + 32) * k }; };
  const shot = async (el) => { live = el; const im = await photo(x.m); if (!el.isConnected) return; const z = zone(), d = Math.min(3, window.devicePixelRatio || 1); el.style.width = z.W + 'px'; el.style.height = z.H + 'px'; el.width = z.W * d; el.height = z.H * d; const g = el.getContext('2d'); g.setTransform(z.k * d, 0, 0, z.k * d, el.width / 2, el.height / 2); drawStamp(g, { ...x, id: x.id || 'form' }, im); }, again = () => { if (live) shot(live); }, redo = () => { s.redraw(); again(); };
  const base = () => { const t = stampSize(x.f); return x.f === 'sheet' ? [t.w * .3, t.h * .2] : [t.w * .17, t.h * .2]; };
  const press = (e) => { const z = zone(), r = live.getBoundingClientRect(), k = z.W / r.width, px = ((e.clientX - r.left) * k - z.W / 2) / z.k, py = ((e.clientY - r.top) * k - z.H / 2) / z.k, [bx, by] = base(); x.mark = { d: today(), p: '', c: MARKS[0][0], a: -.2, ...x.mark, x: Math.round(px - bx), y: Math.round(py - by) }; redo(); };
  const poke = (e) => { const d = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key]; if (!d || !x.mark) return; e.preventDefault(); x.mark = { ...x.mark, x: (x.mark.x || 0) + d[0], y: (x.mark.y || 0) + d[1] }; again(); };
  return new Promise((yes) => {
    s = stage.sheet({ title: it.id ? '改這張郵票' : '新的郵票', full: true, body: () => [
      h('div.dg-proof.stamp', { key: 'proof' }, h('canvas', { keep: true, tabindex: '0', ref: (el) => { if (live !== el) requestAnimationFrame(() => shot(el)); }, role: 'img', 'aria-label': '郵票的樣子。點一下蓋郵戳，方向鍵移動郵戳', onclick: press, onkeydown: poke })),
      looks(KINDS, x.f, (k) => { x.f = k; redo(); }, (k) => art(66, 72, 'st' + k + x.m + (x.c || ''), async (g, w, hh) => { const t = stampSize(k), im = await photo(x.m), q = Math.min((w - 8) / t.w, (hh - 8) / t.h); g.translate(w / 2, hh / 2); g.scale(q, q); drawStamp(g, { ...x, f: k, mark: undefined, id: 'k' }, im); }), { label: '樣式' }),
      dots(INKS, x.c || STAMPS[x.f][3], (c) => { x.c = c; redo(); }, { label: '油墨' }),
      h('div.dg-fields', { key: 'f' }, h('div', { key: 'v' }, field('面值', input({ value: x.v ?? '', max: 4, mode: 'numeric', placeholder: '15', oninput: (v) => { x.v = v.replace(/\D/g, ''); again(); } }))), h('div', { key: 'y' }, field('年份', input({ value: x.year || '', max: 6, mode: 'numeric', oninput: (v) => { x.year = v; again(); } }))), h('div.wide', { key: 'u' }, segmented(UNITS.map((u) => [u, u]), x.u === ' ' ? '無' : x.u || '元', (u) => { x.u = u === '無' ? ' ' : u; redo(); }, { name: 'unit', label: '單位' })), h('div', { key: 'l' }, field('銘記', input({ value: x.land || '', max: 10, placeholder: '紀念郵票', oninput: (v) => { x.land = v; again(); } }))), h('div', { key: 'n' }, field('圖名', input({ value: x.name || '', max: 12, placeholder: '夏日祭', oninput: (v) => { x.name = v; again(); } })))),
      label('郵戳', x.mark && h('button.so-tb', { onclick: () => { delete x.mark; redo(); } }, '擦掉')),
      x.mark ? [h('div.dg-fields', { key: 'm' }, h('div', { key: 'd' }, field('日期', input({ type: 'date', value: x.mark.d || '', oninput: (v) => { x.mark.d = v; again(); } }))), h('div', { key: 'p' }, field('地名', input({ value: x.mark.p || '', max: 8, placeholder: '臺北', oninput: (v) => { x.mark.p = v; again(); } })))), dots(MARKS.map(([c, n]) => [n, c]), x.mark.c || MARKS[0][0], (c) => { x.mark.c = c; redo(); }, { label: '印泥', any: false }), h('div.dg-slide', { key: 'a' }, h('span', '角度'), range(Math.round((x.mark.a ?? -.2) * 57.3), (v) => { x.mark.a = +(v / 57.3).toFixed(3); again(); }, { min: -40, max: 40, label: '郵戳角度' }))]
        : h('div.dg-rowbtns', { key: 'mk' }, btn('蓋郵戳', () => { x.mark = { d: today(), p: '', c: MARKS[0][0], a: -.2 }; redo(); }, { small: true, icon: 'stamp' }))
    ], foot: () => btn(ok, () => s.close(x), { kind: 'main', block: true }) }); s.done.then((r) => yes(r && r.f ? thin(r) : null));
  });
}
const guess = (a) => (a > 1.12 ? 'wide' : 'full');
const fill = (ed, m, a, more = {}) => { const f = guess(a), t = stampSize(f); ed.add({ f, m, v: ['5', '8', '12', '15', '28'][ed.body.items.length % 5], u: '元', year: String(new Date().getFullYear()), ...more, ...spot(ed.body, t.w, t.h), s: 1, r: 0 }, { select: false }); };

export const K = {
  key: 'stamp', name: '郵票冊', W, max: 60, min: .6, big: 1.6, edge: 0, size: () => H,
  blank: () => ({ v: 1, page: 'stock', title: '', items: [] }), clean: (d) => Object.assign(d, { page: one(d.page, PAGES.map((x) => x[0]), 'stock'), title: str(d.title, 24) }),
  fix: (it) => { if (!ref(it.m)) return null; const k = it.mark && typeof it.mark === 'object' ? thin({ d: /^\d{4}-\d\d-\d\d$/.test(it.mark.d) ? it.mark.d : undefined, p: str(it.mark.p, 8), c: col(it.mark.c), a: num(it.mark.a, -1.6, 1.6, -.2), x: num(it.mark.x, -200, 200, 0), y: num(it.mark.y, -200, 200, 0) }) : undefined; return thin({ id: str(it.id, 12), f: one(it.f, STAMPS, 'full'), m: it.m, v: str(String(it.v ?? ''), 4), u: it.u === ' ' ? ' ' : one(it.u, UNITS), land: str(it.land, 10), name: str(it.name, 12), year: str(String(it.year ?? ''), 6), c: col(it.c), mark: k, x: num(it.x, 0, W, 500), y: num(it.y, 0, H, 500), s: num(it.s, .5, 2, 1), r: num(it.r, -7, 7, 0) }); },
  back: (g, d) => drawAlbum(g, d.page, W, H, d.title), front: (g, d) => drawStrips(g, d.page, W, H), limit: () => ({ x0: 90, y0: 130, x1: W - 60, y1: H - 60 }), sig: (d) => d.page === 'album',
  sprite: (it, d) => ({ ...stampSize(it.f), photo: true, draw: (g, im) => { if (d.page === 'album') mount(g, it); drawStamp(g, it, im); } }), label: (it) => it.name || STAMPS[it.f][0] + '郵票',
  lines: (d, it, hh) => (d.page === 'album' ? [] : Array.from({ length: STRIPS }, (_, i) => [stripAt(i) + 14 - hh, stripAt(i)])),
  /** 黑頁：放手就插進最近的那一條 */
  drop(ed, it) { if (ed.body.page === 'album' || Math.abs(it.r || 0) > .3) return; const hh = dims(it).h; let best = 0; for (let i = 1; i < STRIPS; i++) if (Math.abs(slotY(i, hh) - it.y) < Math.abs(slotY(best, hh) - it.y)) best = i; it.y = Math.round(slotY(best, hh)); },
  nudge(ed, it, dx, dy) { if (ed.body.page === 'album' || !dy) return false; const hh = dims(it).h; let i = 0; for (let j = 1; j < STRIPS; j++) if (Math.abs(slotY(j, hh) - it.y) < Math.abs(slotY(i, hh) - it.y)) i = j; const to = Math.min(STRIPS - 1, Math.max(0, i + Math.sign(dy))); ed.patch(it.id, { y: Math.round(slotY(to, hh)) }); return true; },
  twin: (d, it) => { const s = dims(it); return { ...JSON.parse(JSON.stringify(it)), id: undefined, ...spot(d, s.w, s.h) }; },
  tabs: [
    { id: 'new', label: '郵票', icon: 'stamp', draw: (ed) => {
      const run = ed.stage.run(async () => { const pics = await pickPhotos({ multi: true, max: 16, side: 900 }); if (pics.length !== 1) { for (const p of pics) fill(ed, await putMedia(p.data, { name: p.name, w: p.w, h: p.h }), p.w / p.h); return; } const [p] = pics, x = await form(ed.stage, { m: await putMedia(p.data, { name: p.name, w: p.w, h: p.h }), f: guess(p.w / p.h) }); if (x) { const t = stampSize(x.f); ed.add({ ...x, ...spot(ed.body, t.w, t.h), s: 1, r: 0 }); } }), b = ed.book;
      if (!b.goodsList.some((x) => x.photos?.length && !x.waiting)) return h('div.dg-rowbtns.tall', { key: 'b' }, btn('選照片來印', run, { key: 'new', kind: 'main', icon: 'image-plus' }));
      return tray({ ...ed, body: ed.body, book: { goodsList: b.goodsList.filter((x) => x.photos?.length && !x.waiting), charaOf: (x) => b.charaOf(x), hueOf: (x) => b.hueOf(x) }, add: (it) => fill(ed, it.m, it.a || .8, { name: it.name }) }, st, { first: h('button.dg-one.add', { key: 'add', onclick: run }, icon('image-plus', 20), h('span', '選照片')), make: (x) => ({ f: guess(ratios.get(x.photos[0]) || .8), m: x.photos[0], a: ratios.get(x.photos[0]), name: str(x.name, 12), v: '15', u: '元', year: String(new Date().getFullYear()), s: 1, r: 0 }) });
    } },
    { id: 'page', label: '冊頁', icon: 'notebook', draw: (ed) => [looks(PAGES.map((x) => [x[0], x[1]]), ed.body.page, (k) => ed.set((d) => { d.page = k; }, { bg: true }), (k) => art(58, 74, 'page' + k, (g, w, hh) => { g.scale(w / W, w / W); drawAlbum(g, k, W, hh / w * W); drawStrips(g, k, W, H); }), { label: '冊頁' }),
      h('div.dg-rowbtns', { key: 't' }, btn(ed.body.title ? '改頁上的標題' : '頁上寫標題', async () => { const t = await ed.stage.ask({ title: '頁上的標題', value: ed.body.title || '', max: 24, allowEmpty: true, placeholder: '二〇二六年夏' }); if (t != null) ed.set((d) => { d.title = t; }, { bg: true }); }, { small: true, icon: 'type' }))] }
  ],
  acts: (ed, it) => [ed.tool('pencil', '改郵票', async () => { const x = await form(ed.stage, it, { ok: '完成' }); if (x) ed.patch(it.id, { c: undefined, mark: undefined, ...x, x: it.x, y: it.y, s: it.s, r: it.r }); }),
    ed.tool('stamp', it.mark ? '重蓋郵戳' : '蓋郵戳', () => ed.patch(it.id, { mark: { d: today(), p: '', c: MARKS[0][0], ...it.mark, a: +((Math.random() - .5) * .7).toFixed(2), x: Math.round((Math.random() - .5) * 40), y: Math.round((Math.random() - .5) * 40) } })), it.mark && ed.tool('eraser', '擦掉郵戳', () => ed.patch(it.id, { mark: undefined }))],
  index: (d) => d.items.filter((x) => x.name).map((x) => ({ key: x.id, t: x.name, sub: x.v ? x.v + ' ' + (x.u === ' ' ? '' : x.u || '元') : '' })), says: '這一頁', form, spot
};

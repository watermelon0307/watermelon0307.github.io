// 痛包：挑一款包，把周邊別進透明窗裡。別幾排、交錯、還是圍著最大的那個，排完都還能自己拖。
import { h, btn, segmented, icon } from '../../social/kit.mjs';
import { crop } from '../../social/crop.mjs';
import { mediaURL, putMedia } from '../../social/media.mjs';
import { back, front, W, H, BAGS, COLORS, GROUNDS, LININGS, bagOf } from './bag-art.mjs';
import { drawThing, sizeOf, typeName, TYPES } from './things.mjs';
import { art, dots, looks, label, tray, fromPhotos, ratios, num, str, col, ref, one, thin } from './parts.mjs';

const fake = (a) => (a ? { naturalWidth: a, naturalHeight: 1 } : null), size = (it) => sizeOf(it.t, fake(it.a)), small = (it) => { const s = size(it), q = it.s || 1; return Math.max(s.w, s.h) <= 112 && q > .84 && q < 1.16; };
const from = (x) => thin({ t: x.type, m: x.photos?.[0], n: str(x.name, 24), hue: x.hue, g: x.id, a: ratios.get(x.photos?.[0]) }), st = { who: '', q: '' };
const LINING = ['#F1EEE7', '#D8DEE6', '#E7D3D3', '#D9D4E6', '#C9D5C6', '#EADFC6', '#5B6B85', '#2C3039'];

/** 周邊 → 包上的一件，放在還空著的位置 */
export const fromGoods = (ed, x) => { const it = from(x); return { ...it, ...spot(ed.body, it) }; };

/** 透明窗裡的格子：吧唧大小一格一格 */
function slots(body) { const w = bagOf(body.bag).win, d = 107, cols = Math.floor((w.w - 20) / d), rows = Math.floor((w.h - 20) / d), x0 = w.x + (w.w - (cols - 1) * d) / 2, y0 = w.y + (w.h - (rows - 1) * d) / 2, out = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = x0 + c * d, y = y0 + r * d; if (!w.round || Math.hypot(x - w.x - w.w / 2, y - w.y - w.h / 2) < w.w / 2 - 50) out.push({ x, y, r, c }); } return out; }
const at = (body, p, not) => body.items.find((o) => o.id !== not && small(o) && Math.hypot(o.x - p.x, o.y - p.y) < 46), nearest = (list, x, y) => list.reduce((m, s) => (!m || Math.hypot(s.x - x, s.y - y) < Math.hypot(m.x - x, m.y - y) ? s : m), null);

/** 自動排：rows 整齊、brick 交錯、ring 圍著最大的 */
function arrange(body, how) {
  const { x, y, w, h: hh, round } = bagOf(body.bag).win, cx = x + w / 2, cy = y + hh / 2, m = 13, items = body.items; if (!items.length) return; for (const it of items) it.r = 0;
  const dim = (it, q) => { const s = size(it); return [s.w * q, s.h * q]; };
  if (how === 'ring' && items.length > 2) {
    const big = items.reduce((p, it) => { const s = size(it), v = s.w * s.h; return v > p.v ? { v, it } : p; }, { v: 0 }).it, rest = items.filter((i) => i !== big);
    for (let q = 1.12; q >= .5; q -= .04) {
      const [bw, bh] = dim(big, q * 1.62), d = Math.max(...rest.map((i) => Math.max(...dim(i, q)))) + 7, put = []; let r = Math.max(bw, bh) / 2 + d / 2 + 4, left = rest.length;
      for (; left > 0 && r < Math.hypot(w, hh) / 2; r += d * .92) { const n = Math.floor(Math.PI * 2 * r / d), at0 = -Math.PI / 2; for (let i = 0; i < n && left > 0; i++) { const a = at0 + i / n * Math.PI * 2, px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r, e = d / 2 + 5, ok = round ? Math.hypot(px - cx, py - cy) < w / 2 - e : px > x + e && px < x + w - e && py > y + e && py < y + hh - e; if (ok) { put.push([px, py]); left--; } } }
      if (left && q > .52) continue; Object.assign(big, { x: +cx.toFixed(1), y: +cy.toFixed(1), s: +(q * 1.62).toFixed(3) }); rest.forEach((it, i) => { const p = put[i] || [cx, cy]; Object.assign(it, { x: +p[0].toFixed(1), y: +p[1].toFixed(1), s: +q.toFixed(3) }); }); body.items = [...rest, big]; return;
    }
  }
  const order = [...items].sort((a, b) => size(b).h - size(a).h || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  for (let q = items.length < 5 ? 1.5 : 1.24; q > .36; q -= .03) {
    const room = (top, high) => { if (!round) return w - m * 2; const far = Math.max(Math.abs(top - cy), Math.abs(top + high - cy)), R = w / 2 - m; return far < R ? 2 * Math.sqrt(R * R - far * far) : 0; };
    let top = round ? cy - Math.min(hh / 2 - m, Math.sqrt(items.length) * 52 * q) : y + m, rows = [], end = 0;
    for (let pass = 0; pass < (round ? 5 : 1); pass++) {
      rows = []; let t = top, i = 0, full = 0; while (i < order.length) {
        const high = dim(order[i], q)[1], wide = room(t, high), row = []; let sum = 0; if (wide < dim(order[i], q)[0]) { if (t > cy) break; t += 6; continue; }
        const odd = how === 'brick' && rows.length % 2 && full > 1; while (i < order.length && (!odd || row.length < full - 1)) { const [a, b] = dim(order[i], q); if (sum + a > wide || (row.length && b < high * .8 && size(order[i]).h !== size(row[0]).h)) break; row.push(order[i]); sum += a + 7; i++; } if (!row.length) break; if (!odd) full = row.length;
        rows.push({ t, high, row, sum: sum - 7 }); t += how === 'brick' && row.every((r) => size(r).h === 100) && size(order[Math.min(i, order.length - 1)]).h === 100 ? high * .885 + 5 : high + 7;
      }
      const last = rows.at(-1); end = last ? last.t + last.high : 0; if (rows.reduce((n, r) => n + r.row.length, 0) < order.length) { end = Infinity; if (round && top > y + m + 6) { top -= 14; continue; } break; } if (!round) break; const next = cy - (end - rows[0].t) / 2; if (Math.abs(next - top) < 3) break; top = Math.max(y + m, next);
    }
    if (end > y + hh - m) continue; const off = round ? 0 : (y + hh - m - end) / 2; for (const r of rows) { let px = cx - r.sum / 2; for (const it of r.row) { const [a, b] = dim(it, q); Object.assign(it, { x: +(px + a / 2).toFixed(1), y: +(r.t + off + r.high - b / 2).toFixed(1), s: +q.toFixed(3) }); px += a + 7; } } return;
  }
}
/** 換一款包：照原來在窗子裡的相對位置搬過去 */
function swap(body, kind) { const a = bagOf(body.bag).win, b = bagOf(kind).win, k = Math.min(b.w / a.w, b.h / a.h); for (const it of body.items) { it.x = +(b.x + (it.x - a.x) / a.w * b.w).toFixed(1); it.y = +(b.y + (it.y - a.y) / a.h * b.h).toFixed(1); if (k < .94) it.s = +((it.s || 1) * k).toFixed(3); } body.bag = kind; }
/** 自己決定放哪：先找空的格子 */
function spot(body, it) { const free = small(it) && slots(body).find((p) => !at(body, p, it.id)); if (free) return { x: free.x, y: free.y }; const w = bagOf(body.bag).win, n = body.items.length; return { x: w.x + w.w / 2 + (n % 5 - 2) * 38, y: w.y + w.h / 2 + (n % 3 - 1) * 40 }; }

export const K = {
  key: 'bag', name: '痛包', W, max: 120, min: .5, big: 2.4, size: () => H, edge: 0,
  blank: () => ({ v: 1, bag: 'tote', color: COLORS[0][1], wall: 'mist', lp: 'plain', lc: LINING[0], mode: 'rows', items: [] }),
  fix: (it) => (TYPES[it.t] ? thin({ id: str(it.id, 12), t: it.t, m: ref(it.m), n: str(it.n, 24), hue: col(it.hue), g: ref(it.g), a: it.a ? num(it.a, .2, 5) : undefined, x: num(it.x, 0, W, 500), y: num(it.y, 0, H, 700), s: num(it.s, .3, 3, 1), r: num(it.r, -7, 7, 0) }) : null),
  clean: (d) => Object.assign(d, { bag: one(d.bag, BAGS, 'tote'), color: col(d.color, COLORS[0][1]), wall: one(d.wall, GROUNDS.map((x) => x[0]), 'mist'), lp: one(d.lp, LININGS.map((x) => x[0]), 'plain'), lc: col(d.lc, LINING[0]), mode: d.mode === 'free' ? 'free' : 'rows' }),
  back, front, room: back, clip: (d) => bagOf(d.bag).win.d,
  sprite: (it) => { const s = size(it); return { ...s, photo: !!it.m, round: it.t === 'badge', draw: (g, im) => drawThing(g, it.t, im, { label: it.n, hue: it.hue, seed: it.id }) }; },
  label: (it) => it.n || typeName(it.t),
  limit: (d) => { const w = bagOf(d.bag).win; return { x0: w.x + 14, y0: w.y + 14, x1: w.x + w.w - 14, y1: w.y + w.h - 14 }; }, center: (d) => { const w = bagOf(d.bag).win; return { x: w.x + w.w / 2, y: w.y + w.h / 2 }; },
  /** 一排一排：靠近哪一格就落在哪一格，那格有人就換位子 */
  drop(ed, it, old) { if (ed.body.mode !== 'rows' || !small(it) || Math.abs(it.r || 0) > .04) return; const all = slots(ed.body), p = nearest(all, it.x, it.y); if (!p) return; const o = at(ed.body, p, it.id); if (o) { if (old && old.x != null && small(old)) { o.x = old.x; o.y = old.y; } else { const free = nearest(all.filter((s) => !at(ed.body, s, it.id)), it.x, it.y); if (free) Object.assign(it, { x: free.x, y: free.y }); return; } } it.x = p.x; it.y = p.y; },
  nudge(ed, it, dx, dy) { if (ed.body.mode !== 'rows' || !small(it)) return false; const all = slots(ed.body), now = nearest(all, it.x, it.y), to = now && all.find((s) => s.r === now.r + Math.sign(dy) && s.c === now.c + Math.sign(dx)); if (!to) return !!now; ed.set((d) => { const me = d.items.find((x) => x.id === it.id), o = at(d, to, it.id); if (o) { o.x = me.x; o.y = me.y; } me.x = to.x; me.y = to.y; }); return true; },
  tabs: [
    { id: 'goods', label: '周邊', icon: 'badge', draw: (ed) => {
      const add = async () => { for (const x of await fromPhotos(ed.stage)) { const it = thin(x); ed.add({ ...it, ...spot(ed.body, it) }, { select: false }); } };
      return [tray(ed, st, { make: (x) => fromGoods(ed, x), first: h('button.dg-one.add', { key: 'add', onclick: ed.stage.run(add) }, icon('image-plus', 20), h('span', '照片')) }),
        !ed.book.goodsList.length && h('p.dg-hint', { key: 'hint' }, '先用照片做，或到周邊收藏加幾件。')];
    } },
    { id: 'bag', label: '包', icon: 'shopping-bag', draw: (ed) => [
      looks(Object.entries(BAGS).map(([k, b]) => [k, b.name]), ed.body.bag, (k) => ed.set((d) => swap(d, k), { bg: true }), (k) => art(72, 90, 'bag' + k + ed.body.color, (g, w) => { const b = { ...ed.body, bag: k, lp: 'plain' }; g.scale(w / W, w / W); back(g, b); front(g, b); }), { label: '款式' }),
      label('顏色'), dots(COLORS, ed.body.color, (c) => ed.set((d) => { d.color = c; }, { bg: true }), { label: '包的顏色' })] },
    { id: 'in', label: '內襯', icon: 'palette', draw: (ed) => [
      h('div.dg-seg', { key: 'lp' }, segmented(LININGS.map(([k, n]) => [k, n]), ed.body.lp, (k) => ed.set((d) => { d.lp = k; }, { bg: true }), { name: 'lp', label: '內襯花紋' })),
      dots(LINING, ed.body.lc, (c) => ed.set((d) => { d.lc = c; }, { bg: true }), { label: '內襯顏色' }), label('桌面'), dots(GROUNDS.map(([, n, c]) => [n, c]), GROUNDS.find(([k]) => k === ed.body.wall)?.[2], (c) => ed.set((d) => { d.wall = GROUNDS.find((x) => x[2] === c)[0]; }, { bg: true }), { label: '桌面', any: false })] },
    { id: 'rows', label: '排法', icon: 'grid', draw: (ed) => [
      h('div.dg-seg', { key: 'mode' }, segmented([['rows', '一格一格'], ['free', '自由擺']], ed.body.mode, (k) => ed.set((d) => { d.mode = k; }), { name: 'mode', label: '拖的時候' })),
      h('div.dg-rowbtns', { key: 'auto' }, [['rows', '排整齊'], ['brick', '交錯排'], ['ring', '圍著中間']].map(([k, n]) => btn(n, () => ed.set((d) => arrange(d, k)), { key: k, small: true, disabled: ed.body.items.length < 2 })), btn('清空', () => { ed.set((d) => { d.items = []; }); ed.stage.toast('清空了', { action: { label: '復原', run: ed.undo } }); }, { key: 'none', small: true, kind: 'text', disabled: !ed.body.items.length }))] }
  ],
  acts: (ed, it) => [
    ed.tool('refresh', '換一種', async () => { const t = await ed.stage.choose({ title: '改成', value: it.t, items: Object.entries(TYPES).map(([k, x]) => ({ id: k, title: x[0], icon: x[1] })) }); if (t) ed.patch(it.id, { t }); }),
    it.m && ed.tool('crop', '裁照片', ed.stage.run(async () => { const s = size(it), url = await mediaURL(it.m), data = await crop(ed.stage, url, { title: '調整照片', ratio: s.w / s.h, round: it.t === 'badge', side: 900 }); if (!data) return; const m = await putMedia(data, { name: 'crop.jpg' }); ed.patch(it.id, { m, a: +(s.w / s.h).toFixed(3) }); }))],
  /** 清單：這個包上有什麼 */
  index: (d) => [...new Map(d.items.filter((x) => x.n || x.g).map((x) => [x.g || x.n, { key: x.id, t: x.n || typeName(x.t), g: x.g }])).values()], says: '別在上面的',
  arrange
};

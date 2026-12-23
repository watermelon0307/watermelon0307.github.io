// 編輯一頁拼貼：手指拖、兩指縮放旋轉、右下角的把手、裁切、換框、加字、手寫、圖樣、換底、復原。
// 放開手指才存（只送動到的那一個），所以兩個人可以一起改；對方正拿著的東西會有虛線框和名字。
// 一定要成立的事：拖的時候只動那一個節點，不重畫整頁；版型的底（lock）選不到，也不會被拖走。
import { h, svg, paint, icon, btn, iconBtn, chips, segmented, range, empty, name } from '../social/kit.mjs';
import { uuid, pid } from '../social/net.mjs';
import { save } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { here } from './here.mjs';
import { locked, oops } from './parts.mjs';
import { pickPhotos, photo } from './album-photos.mjs';
import { INKS, PAPERS, SIZES, dark, elsOf } from './collage-layouts.mjs';
import { FONTS, STICKERS, page, render, sticker } from './collage-page.mjs';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = (n) => Math.round(n * 10) / 10, D = 180 / Math.PI;
const FRAMES = [['none', '無框'], ['white', '白邊'], ['polaroid', '拍立得'], ['stamp', '郵票'], ['round', '圓角'], ['circle', '圓形'], ['news', '黑白']];
const fileOf = (x) => (x.title || '拼貼').replace(/[\\/:*?"<>|]/g, ' ').slice(0, 40) + '.png';
export async function savePage(app, x) { app.toast('製作圖片中…', { ms: 20000 }); const b = await render(x.data); if (await save(b, fileOf(x), 'image/png')) app.toast('圖片已儲存'); else app.toast('已取消'); }
export async function remove(app, x) { if (!await app.stage.confirm({ title: '刪除「' + (x.title || '拼貼') + '」？', text: '照片仍留在相冊。', ok: '刪除', danger: true })) return false; await app.store.drop(x.id); app.toast('已刪除', { action: { label: '復原', run: () => app.store.restore(x.id).catch((e) => app.stage.fail(e)) } }); return true; }
/** 把一個元件放大縮小 f 倍 */
const sized = (e, f) => (e.t === 't' ? { ...e, fs: r1(clamp(e.fs * f, 12, 420)), w: r1(e.w * f), ls: r1((e.ls || 0) * f) } : { ...e, w: r1(e.w * f), h: r1(e.h * f), ...(e.sw ? { sw: r1(e.sw * f) } : {}) });

export function edit(app, id, arrange) {
  const s = app.store, fail = oops(app, () => app.stage.top?.redraw?.()), row = () => s.get(id), data = () => row()?.data || {};
  return app.push((v) => {
    v.el.classList.add('co-edit'); const off = locked(app); let sel = null, k = .3, hand = null, ink = null, look = null; const past = [], peer = off ? null : here(app, id); if (peer) v.on(peer.stop);
    const at = (key) => { const e = data()[key]; return e?.t ? { ...e, k: key } : null; }, chosen = () => (hand?.e.k === sel ? hand.now : at(sel)), node = (key) => v.body.querySelector('.co-page [data-k="' + CSS.escape(key) + '"]'), pageBox = () => v.body.querySelector('.co-hold').getBoundingClientRect();
    const strip = ({ k: _, ...e }) => (void _, e);

    // ---------- 存與復原 ----------
    const put = (patch, quiet) => { const d = data(), back = {}; for (const key in patch) back[key] = d[key] ?? null; if (!quiet) { past.push(back); if (past.length > 60) past.shift(); } return s.save(id, { data: patch }, { force: true }).catch(fail); };
    const set = (e) => put({ [e.k]: strip(e) }), change = (p) => { const e = at(sel); if (e) set({ ...e, ...p }); };
    const undo = () => { const b = past.pop(); if (!b) return; if (sel && b[sel] === null) pickOne(null); put(b, true); v.redraw(); };
    const top = () => Math.max(1, ...elsOf(data()).map((e) => e.z || 0)) + 1;
    const add = (e) => { const key = 'e_u' + uuid().slice(0, 8), [W, H] = SIZES[data().size] || SIZES.a; put({ [key]: { x: W / 2, y: H * .45, r: 0, z: top(), ...e } }); pickOne(key); };
    const pickOne = (key) => { sel = key; peer?.say(key ? { k: key } : null); bar(); v.redraw(); };

    // ---------- 上下 ----------
    const more = () => { const x = row(); return x ? [!off && { icon: 'pencil', label: '重新命名', run: async () => { const t = await app.stage.ask({ title: '拼貼名稱', value: x.title, max: 60 }); if (t) s.save(id, { title: t }).then(() => v.title(t), fail); } }, { icon: 'aperture', label: '發朋友圈', run: app.run(async () => { app.toast('製作圖片中…', { ms: 20000 }); const b = await render(data(), { type: 'image/jpeg', quality: .92 }); app.toast('圖片已備妥'); go(app.stage, 'compose', { photos: [new File([b], '拼貼.jpg', { type: 'image/jpeg' })], text: x.title }); }) },
      !off && (x.author === pid() || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: async () => { try { if (await remove(app, x)) v.close(); } catch (e) { fail(e); } } }] : []; };
    v.title(row()?.title || '拼貼'); v.right(iconBtn('download', '儲存圖片', app.run(() => savePage(app, row()))), app.more(more, { share: off ? null : () => row() }));
    const tool = (glyph, label, run, o = {}) => h('button', { key: label, class: [o.bad && 'bad', o.on && 'on'], onclick: run, disabled: !!o.no }, icon(glyph), h('span', label));
    const bar = () => {
      if (off) { v.foot(); return; }
      if (ink) { v.foot(h('div.co-inks', [INKS[0], INKS[2], INKS[3], INKS[4], INKS[6]].map((c) => h('button.co-dot', { key: c, style: { '--c': c }, 'aria-pressed': ink.c === c, 'aria-label': '顏色', onclick: () => { ink.c = c; bar(); } })), iconBtn('undo', '退回一筆', () => { ink.runs.pop(); ink.paint(); }), btn('完成', () => endInk(), { kind: 'soft', small: true }))); return; }
      const e = at(sel); if (!e) { v.foot(h('div.co-tools', { role: 'toolbar', key: 'base' }, tool('layout-template', '版型', app.run(reset)), tool('image-plus', '照片', app.run(morePhotos)), tool('type', '文字', app.run(newText)), tool('brush', '手寫', startInk), tool('sticker', '貼圖', stickers), tool('palette', '底色', papers))); return; }
      const kill = tool('trash', '刪除', () => { const key = sel; pickOne(null); put({ [key]: null }); }, { bad: true }), up = tool('chevrons-up', '最上層', () => change({ z: top(), low: null })), down = tool('chevrons-down', '最下層', () => change({ z: Math.min(...elsOf(data()).filter((x) => !x.lock).map((x) => x.z)) - .01, low: 1 })), twin = tool('copy', '複製', () => add({ ...strip(at(sel)), x: e.x + 40, y: e.y + 40, role: undefined, n: undefined }));
      v.foot(h('div.co-tools', { role: 'toolbar', key: e.t }, e.t === 'p' ? [tool('crop', '裁切', app.run(crop)), tool('image', '更換', app.run(swap)), tool('frame', '外框', frames), up, down, kill] : e.t === 't' ? [tool('pencil', '編輯', app.run(reword)), tool('type', '樣式', style), tool('palette', '顏色', colour), up, twin, kill] : [tool('palette', '顏色', colour), up, down, twin, kill]));
    };

    // ---------- 工具 ----------
    const reset = async () => { const x = row(), r = await arrange(app, null, { data: x.data }); if (r) { pickOne(null); await put(r.data); if (r.title && r.title !== x.title) await s.save(id, { title: r.title }); v.title(row()?.title || '拼貼'); } };
    const morePhotos = async () => { const list = await pickPhotos(app, { title: '加照片', max: 6, ok: '加入' }); if (!list?.length) return; const [W, H] = SIZES[data().size] || SIZES.a, z = top(), n = Math.max(0, ...elsOf(data()).map((e) => e.n || 0)), patch = {}; let key; list.forEach((p, i) => { const r = clamp(p.w / p.h || 1, .6, 1.7), w = 400 * Math.sqrt(r); key = 'e_u' + uuid().slice(0, 8); patch[key] = { t: 'p', b: p.id, w0: p.w, h0: p.h, at: p.at, text: p.text || '', x: r1(W / 2 + (i - (list.length - 1) / 2) * 46), y: r1(H * .45 + i * 34), w: r1(w), h: r1(w / r), r: (i % 3 - 1) * 2, z: z + i, n: n + 1 + i, f: 'white' }; }); put(patch); pickOne(key); };
    const newText = async () => { const t = await app.stage.ask({ title: '加文字', placeholder: '輸入文字', max: 200, multi: true, ok: '加入' }); if (t) add({ t: 't', s: t, w: Math.min(860, Math.max(...t.split('\n').map((l) => [...l].length)) * 56 + 30), f: 'serif', fs: 52, c: dark(data().bg?.c || '#FFFFFF') ? '#FFFFFF' : '#27313D', a: 'center', lh: 1.5 }); };
    const reword = async () => { const e = at(sel), t = await app.stage.ask({ title: '編輯文字', value: e.s, max: 400, multi: true, ok: '完成' }); if (t) change({ s: t }); };
    const swap = async () => { const [p] = await pickPhotos(app, { title: '更換照片', max: 1, ok: '更換' }) || []; if (p) change({ b: p.id, w0: p.w, h0: p.h, at: p.at, text: p.text || '', cx: .5, cy: .5, ck: 1 }); };
    const panel = (title, body) => { const l = app.stage.sheet({ title, body, onClose: () => stop() }), stop = s.on(() => l.redraw()); return l; };
    const frames = () => panel('外框', () => chips(FRAMES, at(sel)?.f || 'none', (f) => change({ f: f === 'none' ? undefined : f, cap: f === 'polaroid' ? at(sel).cap || (at(sel).text || '').slice(0, 12) : at(sel).cap }), { label: '外框' }));
    const swatch = (list, now, run) => h('div.co-dots', list.map((c) => h('button.co-dot', { key: c, style: { '--c': c }, 'aria-pressed': now === c, 'aria-label': '顏色 ' + c, onclick: () => run(c) })));
    const colour = () => panel('顏色', () => swatch(at(sel)?.t === 'd' ? [...INKS.slice(0, 7), '#A9C3CC', '#E2B9AE', '#C5CDA6', '#C9BBD6', '#F6E7B8', '#B9765A', '#1C2330'] : INKS, at(sel)?.c, (c) => change({ c })));
    const style = () => panel('文字樣式', () => { const e = at(sel); if (!e) return []; return [chips(FONTS, e.f, (f) => change({ f }), { label: '字體' }), h('div.co-lb', '大小'), range(e.fs, (n, end) => { if (end) set(sized(at(sel), n / at(sel).fs)); }, { min: 18, max: 200, label: '文字大小' }), h('div.co-lb', '對齊'), segmented([['left', '靠前'], ['center', '置中'], ['right', '靠後']], e.a === 'justify' ? 'left' : e.a || 'left', (a) => change({ a }), { name: 'co-al' }), h('div.co-lb', '方向'), segmented([[0, '橫排'], [1, '直排']], e.v ? 1 : 0, (d) => { const c = centre(at(sel)); change({ v: d, top: 0, x: c.x, y: c.y }); }, { name: 'co-v' }), h('div.co-lb', '粗細'), segmented([[0, '一般'], [1, '粗體']], e.b ? 1 : 0, (b) => change({ b }), { name: 'co-b' })]; });
    const stickers = () => { const l = app.stage.sheet({ title: '貼圖', body: h('div.co-stick', STICKERS.map(([g, label, w, hh, c]) => h('button', { 'aria-label': label, onclick: () => { l.close(); add({ t: 'd', g, w, h: hh, c, ...(g === 'mark' ? { v: new Date().toLocaleDateString('sv').replace(/-/g, '.') } : {}) }); } }, sticker(g, c, w, hh)))) }); };
    const papers = () => panel('底色', () => { const bg = data().bg || { c: '#FBFAF7', k: 'plain' }; return [swatch(PAPERS, bg.c, (c) => put({ bg: { ...bg, c } })), h('div.co-lb', '紙張'), h('div.co-pats', { style: { '--c': bg.c } }, [['plain', '素面'], ['grid', '方格'], ['dots', '點點'], ['lines', '橫線']].map(([p, t]) => h('button', { key: p, 'aria-pressed': (bg.k || 'plain') === p, onclick: () => put({ bg: { ...bg, k: p } }) }, h('i', { class: p }), t)))]; });
    const crop = async () => {
      const e = at(sel), pad = e.f === 'polaroid' ? [e.w * .89, e.h * .83 - e.w * .055] : [e.w, e.h], f = Math.min(330 / pad[0], 316 / pad[1]), w = pad[0] * f, hh = pad[1] * f, r0 = e.w0 / e.h0; let ck = e.ck || 1, cx = e.cx ?? .5, cy = e.cy ?? .5, from = null; const img = h('img'); photo(e.b).then((u) => { img.src = u; }, fail);
      const lay = () => { const bw = Math.max(w, hh * r0) * ck, bh = bw / r0; Object.assign(img.style, { width: bw + 'px', height: bh + 'px', left: -(bw - w) * cx + 'px', top: -(bh - hh) * cy + 'px' }); return [bw, bh]; }; lay();
      const win = h('div', { style: { width: w + 'px', height: hh + 'px', borderRadius: e.f === 'circle' ? '50%' : null }, onpointerdown: (x) => { from = [x.clientX, x.clientY, cx, cy]; x.currentTarget.setPointerCapture(x.pointerId); }, onpointermove: (x) => { if (!from) return; const [bw, bh] = lay(); if (bw > w + 1) cx = clamp(from[2] - (x.clientX - from[0]) / (bw - w), 0, 1); if (bh > hh + 1) cy = clamp(from[3] - (x.clientY - from[1]) / (bh - hh), 0, 1); lay(); }, onpointerup: () => { from = null; }, onpointercancel: () => { from = null; } }, img);
      const l = app.stage.sheet({ title: '裁切', body: [h('div.co-crop', win), range(ck * 100, (n) => { ck = n / 100; lay(); }, { min: 100, max: 400, label: '放大' })], foot: [btn('完成', () => l.close(true), { kind: 'main', block: true })] });
      if (await l.done) change({ ck: r1(ck * 10) / 10, cx: Math.round(cx * 1000) / 1000, cy: Math.round(cy * 1000) / 1000 });
    };

    // ---------- 手寫 ----------
    const startInk = () => {
      sel = null; const [W, H] = SIZES[data().size] || SIZES.a, g = svg('g'), el = svg('svg.co-ink', { viewBox: `0 0 ${W} ${H}`, 'data-so': '' }, g); let cur = null, len = 0;
      const xy = (e) => { const b = el.getBoundingClientRect(); return [Math.round((e.clientX - b.left) / b.width * W), Math.round((e.clientY - b.top) / b.height * H)]; }, d = (p) => p.length < 3 ? 'M' + p[0].join(' ') + 'L' + (p[1] || [p[0][0] + 1, p[0][1]]).join(' ') : 'M' + p[0].join(' ') + p.slice(1, -1).map((q, i) => 'Q' + q.join(' ') + ' ' + Math.round((q[0] + p[i + 2][0]) / 2) + ' ' + Math.round((q[1] + p[i + 2][1]) / 2)).join('') + 'L' + p[p.length - 1].join(' ');
      ink = { c: INKS[3], runs: [], el, d, paint() { g.replaceChildren(...this.runs.map((r) => svg('path', { d: d(r.p), fill: 'none', stroke: r.c, 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))); } };
      el.addEventListener('pointerdown', (e) => { if (len > 2400) { app.toast('先按完成，再繼續寫'); return; } el.setPointerCapture(e.pointerId); cur = { c: ink.c, p: [xy(e)], id: e.pointerId }; ink.runs.push(cur); ink.paint(); });
      el.addEventListener('pointermove', (e) => { if (cur?.id !== e.pointerId) return; const q = xy(e), z = cur.p[cur.p.length - 1]; if (Math.hypot(q[0] - z[0], q[1] - z[1]) < 7) return; cur.p.push(q); len++; ink.paint(); }); for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { cur = null; });
      v.ask = () => { endInk(); return false; }; bar(); v.redraw();
    };
    const endInk = () => {
      const { runs, d } = ink; ink = null; v.ask = null; const by = new Map(); for (const r of runs) by.set(r.c, [...(by.get(r.c) || []), r.p]); const patch = {}; let z = top(), key = null;
      for (const [c, ps] of by) { const all = ps.flat(), x0 = Math.min(...all.map((p) => p[0])) - 8, y0 = Math.min(...all.map((p) => p[1])) - 8, w = Math.max(...all.map((p) => p[0])) + 8 - x0, hh = Math.max(...all.map((p) => p[1])) + 8 - y0; key = 'e_u' + uuid().slice(0, 8); patch[key] = { t: 'i', d: ps.map((p) => d(p.map(([x, y]) => [x - x0, y - y0]))).join(''), vw: w, vh: hh, x: x0 + w / 2, y: y0 + hh / 2, w, h: hh, r: 0, z: z++, c, sw: 8 }; }
      if (key) put(patch); pickOne(by.size === 1 ? key : null);
    };

    // ---------- 手勢 ----------
    const desk = h('div.co-desk', { key: 'desk', keep: true }), inner = h('div'); desk.append(inner);
    const boxOf = (e) => { const n = node(e.k); return { w: n?.offsetWidth || e.w, h: n?.offsetHeight || e.h || 0 }; }, centre = (e) => ({ x: e.x, y: e.top ? e.y + boxOf(e).h / 2 : e.y });
    const spot = (e) => { const b = pageBox(); return { x: (e.clientX - b.left) / k, y: (e.clientY - b.top) / k }; }, pts = new Map();
    const pair = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) * D, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    const start = (key, mode, p) => { const e = at(key); if (!e || e.lock) return; const c = centre(e); hand = { e: { ...e, top: 0, ...c }, now: { ...e, top: 0, ...c }, f: 1, mode, p, was: e, size: boxOf(e) }; };
    const show = () => { const { now, f, e } = hand, n = node(e.k); if (!n) return; n.style.left = now.x + 'px'; n.style.top = now.y + 'px'; n.style.transform = `translate(-50%, -50%) rotate(${now.r}deg) scale(${f})`; frame(); };
    const snapTo = (n) => { const [W, H] = SIZES[data().size] || SIZES.a, near = 9 / k; const x = Math.abs(n.x - W / 2) < near, y = Math.abs(n.y - H / 2) < near; if (x) n.x = W / 2; if (y) n.y = H / 2; guides(x, y); };
    const turn = (deg) => { let r = ((deg + 180) % 360 + 360) % 360 - 180; for (const q of [0, 90, -90, 180, -180]) if (Math.abs(r - q) < 2.6) r = q; return r1(r); };
    const guides = (x, y) => { desk.querySelectorAll('.co-guide').forEach((n) => n.remove()); const b = desk.querySelector('.co-hold'); if (x) b.append(h('i.co-guide')); if (y) b.append(h('i.co-guide.y')); };
    desk.addEventListener('pointerdown', (e) => {
      if (off || ink || e.button) return; const grip = e.target.closest?.('.co-frame button'), hit = e.target.closest?.('.co-el')?.dataset.k || null, p = spot(e); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { desk.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
      if (pts.size === 2 && !grip) { const key = hand?.e.k || sel || hit; if (!key) return; if (hand && hand.mode !== 'pinch') Object.assign(hand.e, { x: hand.now.x, y: hand.now.y }); else start(key, 'pinch', null); if (!hand) return; if (sel !== key) pickOne(key); hand.mode = 'pinch'; hand.from = pair(); hand.moved = true; return; }
      if (pts.size > 1) return; if (grip) { start(sel, 'grip', p); if (hand) hand.r0 = Math.atan2(p.y - hand.e.y, p.x - hand.e.x) * D, hand.d0 = Math.hypot(p.x - hand.e.x, p.y - hand.e.y) || 1; return; }
      const under = document.elementsFromPoint(e.clientX, e.clientY).map((n) => n.closest?.('.co-el')?.dataset.k), key = sel && under.includes(sel) ? sel : hit; look = { key: hit, x: e.clientX, y: e.clientY }; if (key) start(key, 'move', p);
    });
    desk.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!hand) return; const p = spot(e), { e: o } = hand;
      if (hand.mode === 'move') { if (!hand.moved) { if (Math.hypot(e.clientX - look.x, e.clientY - look.y) < 6) return; hand.moved = true; if (sel !== o.k) { sel = o.k; peer?.say({ k: sel }); bar(); v.redraw.now(); } } hand.now = { ...o, x: o.x + p.x - hand.p.x, y: o.y + p.y - hand.p.y }; snapTo(hand.now); show(); } else if (hand.mode === 'pinch' && pts.size === 2) { const q = pair(), a = hand.from; hand.f = clamp(q.d / a.d, .15, 8); hand.now = { ...o, x: o.x + (q.x - a.x) / k, y: o.y + (q.y - a.y) / k, r: turn(o.r + q.a - a.a) }; show(); } else if (hand.mode === 'grip') { hand.moved = true; hand.f = clamp(Math.hypot(p.x - o.x, p.y - o.y) / hand.d0, .15, 8); hand.now = { ...o, r: turn(o.r + Math.atan2(p.y - o.y, p.x - o.x) * D - hand.r0) }; show(); }
    });
    const end = (e) => {
      if (!pts.delete(e.pointerId)) return; guides(); if (hand && pts.size && hand.mode === 'pinch') { finish(); return; }
      if (hand) { if (hand.moved) { finish(); return; } hand = null; } if (e.type === 'pointerup' && look) { const key = look.key && !at(look.key)?.lock ? look.key : null; look = null; if (key && key === sel && at(key)?.t === 't') { reword().catch(fail); return; } if (key !== sel) pickOne(key); }
    };
    const finish = () => { const { now, f } = hand; hand = null; look = null; const lo = 30 / Math.max(1, Math.min(now.w, now.h || now.w)), e = sized(now, Math.max(f, lo)); const [W, H] = SIZES[data().size] || SIZES.a; e.x = r1(clamp(e.x, 0, W)); e.y = r1(clamp(e.y, 0, H)); if (e.t === 'p' && !e.low && e.z < top() - 1) e.z = top(); set(e); v.redraw(); };
    desk.addEventListener('pointerup', end); desk.addEventListener('pointercancel', end);
    v.el.addEventListener('keydown', (e) => { if (off || ink || e.target.closest('input,textarea,.so-foot,.so-bar')) return; if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo(); } else if (sel && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); const key = sel; pickOne(null); put({ [key]: null }); } else if (sel && /^Arrow/.test(e.key)) { e.preventDefault(); const x = at(sel), n = e.shiftKey ? 20 : 4; set({ ...x, x: x.x + (e.key === 'ArrowRight') * n - (e.key === 'ArrowLeft') * n, y: x.y + (e.key === 'ArrowDown') * n - (e.key === 'ArrowUp') * n }); } });

    // ---------- 選取框 ----------
    const place = (el, e, f = 1) => { const n = node(e.k); if (!n) { el.hidden = true; return; } el.hidden = false; const w = n.offsetWidth * k * f, hh = n.offsetHeight * k * f, c = centre(e); Object.assign(el.style, { left: c.x * k - w / 2 + 'px', top: c.y * k - hh / 2 + 'px', width: w + 'px', height: hh + 'px', transform: `rotate(${e.r || 0}deg)` }); };
    const frame = () => { const el = desk.querySelector('.co-frame'), e = chosen(); if (el && e) place(el, e, hand?.f || 1); for (const p of desk.querySelectorAll('.co-peer')) { const x = at(p.dataset.on); if (x) place(p, x); } };
    const fit = () => { const [W, H] = SIZES[data().size] || SIZES.a, w = desk.clientWidth - 40, hh = desk.clientHeight - 24; const n = Math.min(w / W, hh / H); if (n > .05 && Math.abs(n - k) > .0005) { k = n; v.redraw(); } };
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(fit); ro.observe(desk); v.on(() => ro.disconnect()); }
    v.on(s.on(() => { if (hand) return; if (sel && !at(sel)) pickOne(null); v.redraw(); }));
    v.draw(() => {
      if (!row()) return empty({ title: '這張拼貼已刪除' }); desk.classList.toggle('draw', !!ink);
      const others = peer ? peer.people().filter((p) => p.v?.k && p.v.k !== sel && at(p.v.k)) : [];
      requestAnimationFrame(() => { fit(); frame(); });
      paintDesk([h('div.co-hold', { key: 'hold' }, page(data(), { k, big: true }), others.map((p) => h('div.co-peer', { key: p.id, data: { on: p.v.k } }, h('span', name(app.room.nameOf(p.id))))), !ink && sel && !off && h('div.co-frame', { key: 'frame' }, h('button', { 'aria-label': '縮放與旋轉' }, icon('scaling'))), ink?.el), !off && past.length && !ink ? h('button.co-undo', { key: 'undo', 'aria-label': '復原', onclick: undo }, icon('undo', 20)) : null]);
      return desk;
    });
    const paintDesk = (kids) => paint(inner, kids);
    bar();
  });
}

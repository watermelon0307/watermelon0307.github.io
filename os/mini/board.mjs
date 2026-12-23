// 參考板與共同便利貼：同一份資料，兩種看法。
//   牆：自由擺，照片、連結、便利貼、色票、標題、箭頭、群組框（board-wall 手勢，board-model 計算，board-pins 每一種的樣子與編輯）
//   便利貼：兩欄整齊排好，底下直接寫，適合隨手記
import { h, icon, iconBtn, btn, empty, pic, css, time } from '../social/kit.mjs';
import { cache, uuid } from '../social/net.mjs';
import { blobURL, save as saveFile } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { here } from './here.mjs';
import { Wall } from './board-wall.mjs';
import { face, name, write, saveNote, photos, linkSheet, colorSheet, dots, url } from './board-pins.mjs';
import * as M from './board-model.mjs';

const pinsOf = (s, id) => s.list('pin', { parent: id });
const LOOKS = { wall: ['參考板', '照片、靈感自由擺'], notes: ['便利貼', '隨手寫，一起看'] };

// ---------- 首頁 ----------
/** 牆的縮圖：照真的位置畫小小一張 */
function mini(pins) {
  const list = pins.filter((p) => p.data.t !== 'arrow').slice(-60), b = M.bounds(list.map((p) => M.rect(p))); if (!b) return h('span.bd-mini'); const R = 1.9, w = Math.max(b.w, b.h * R) * 1.08, hh = w / R, x0 = b.x - (w - b.w) / 2, y0 = b.y - (hh - b.h) / 2, pct = (n, d) => ((n / d) * 100).toFixed(2) + '%'; let shown = 0;
  return h('span.bd-mini', { 'aria-hidden': 'true' }, list.map((p) => { const r = M.rect(p), t = M.type(p); return h('i', { key: p.id, class: ['p-' + t, p.data.c], style: { left: pct(r.x - x0, w), top: pct(r.y - y0, hh), width: pct(r.w, w), height: pct(r.h, hh), background: t === 'color' ? M.hex(p.data.hex) : null } }, t === 'pic' && p.data.b && shown++ < 12 && pic(() => blobURL(p.data.b), { key: p.data.b })); }));
}
const stack = (pins) => h('span.bd-stack', { 'aria-hidden': 'true' }, M.freshFirst(pins.filter((p) => p.state !== 'shut')).slice(0, 3).map((p) => h('i', { key: p.id, class: p.data.c || 't1' }, M.type(p) === 'pic' && p.data.b ? pic(() => blobURL(p.data.b), { key: p.data.b }) : M.type(p) === 'color' ? h('u', { style: { background: M.hex(p.data.hex) } }) : h('span', { 'data-no-hans': '' }, p.body || p.title))));
const art = { wall: () => h('span.bd-art', { 'aria-hidden': 'true' }, h('i.a'), h('i.b.t1'), h('i.c'), h('i.d'), h('i.e.t3')), notes: () => h('span.bd-art.notes', { 'aria-hidden': 'true' }, h('i.t1', h('u'), h('u')), h('i.t0', h('u')), h('i.t3', h('u')), h('i.t6', h('u'), h('u'))) };
const kinds = (go) => h('div.bd-kinds', { key: 'kinds' }, Object.entries(LOOKS).map(([k, [n, sub]]) => h('button.bd-kind', { key: k, onclick: () => go(k) }, art[k](), h('b', n), h('small', sub))));
const begin = (app, look, title, fail) => { const s = app.store, q = s.add('board', { title, pos: s.after(s.list('board')), data: { look } }); q.catch(fail); boardPage(app, q.id); };
/** 抽屜的「便利貼」：直接到最近用的那一面，沒有就開一面 */
function sticky(app) {
  const s = app.store, used = (b) => pinsOf(s, b.id).reduce((n, p) => Math.max(n, p.changed), b.changed), one = s.list('board', { where: (b) => b.data.look === 'notes' }).sort((a, b) => used(b) - used(a))[0];
  if (one) boardPage(app, one.id); else if (!locked(app)) begin(app, 'notes', '便利貼', oops(app));
}
function home(app) {
  const s = app.store;
  app.page((v) => {
    v.title('參考板', { sub: app.room.title }); v.right(app.more()); const fail = oops(app, () => v.redraw());
    const make = async (look) => { const t = look === 'notes' && !s.list('board').some((b) => b.data.look === 'notes') ? '便利貼' : await app.stage.ask({ title: '新增' + LOOKS[look][0], placeholder: look === 'notes' ? '例如 家裡的事' : '例如 新房間、角色設定', max: 60, allowEmpty: false, ok: '建立' }); if (!t) return; begin(app, look, t, fail); };
    const start = () => { const l = app.stage.sheet({ title: '新增', body: kinds((k) => { l.close(); make(k); }) }); };
    v.draw(() => {
      const lock = locked(app), all = s.list('board').map((b) => { const pins = pinsOf(s, b.id); return { b, pins, at: pins.reduce((n, p) => Math.max(n, p.changed), b.changed) }; }).sort((a, c) => c.at - a.at);
      v.foot(all.length && !lock ? btn('新增', start, { kind: 'main' }) : null);
      if (!all.length) return [lockBar(app), lock ? empty({ icon: 'pin', title: '還沒有參考板' }) : [h('h2.bd-hello', { key: 'hello' }, '想放哪一種？'), h('div', { key: 'k', style: { padding: '0 var(--pad)' } }, kinds(make))]];
      return [lockBar(app), h('div.bd-homes', { key: 'homes' }, all.map(({ b, pins, at }) => h('button.bd-tile', { key: b.id, onclick: () => boardPage(app, b.id) }, b.data.look === 'notes' ? stack(pins) : mini(pins), h('span.ft', h('b.so-clip', { 'data-no-hans': '' }, b.title), h('small', pins.length ? pins.filter((p) => p.data.t !== 'arrow').length + ' 張・' + time.ago(at) : '還是空的')))))];
    });
  });
}

// ---------- 一面 ----------
function boardPage(app, id, focus) {
  const s = app.store, mem = cache('mini.board.' + id);
  app.page((v) => {
    v.el.classList.add('bd-view'); const fail = oops(app, () => v.redraw()), board = () => s.get(id), lock = () => locked(app), all = () => pinsOf(s, id), live = here(app, id); v.on(live.stop);
    let look = mem.get()?.look || board()?.data.look || 'wall', sel = new Set(), multi = false, linking = null, undo = [], flash = null, gone = false; if (focus && s.get(focus)?.kind !== 'pin') focus = null;
    const clean = () => { sel = new Set(); multi = false; linking = null; };
    const undone = (text, run) => { undo.push(run); if (undo.length > 20) undo.shift(); if (text) app.toast(text, { action: { label: '復原', run: back } }); };
    const back = app.run(async () => { const f = undo.pop(); if (!f) return; v.redraw(); await Promise.resolve(f()).catch(fail); v.redraw(); });

    /** 連線斷了：東西留著，讓人按「再試」，不要默默不見 */
    const again = (e, text, run) => { if (e?.code === 'NET') app.toast(text + '，連線後再試', { action: { label: '再試', run }, ms: 20000 }); else fail(e); };

    // ---- 新增 ----
    const top = () => s.after([...all()].sort((a, b) => a.pos - b.pos));
    /** list：[{ t, …data, body, title }]。at：貼在哪附近（沒給就畫面中間找空位） */
    const place = (list, at) => {
      if (!list.length) return []; const near = at || (wall.w ? wall.center() : { x: 0, y: 0 }), R = wall.rects(all().filter((p) => p.data.t !== 'frame')), pos = top(), made = list.map(({ body = '', title = '', ...d }, i) => ({ id: uuid(), title, body, data: { ...d, x: i * 10, y: 0 } }));
      // 一次貼很多張：先自己排整齊，再整塊找空位
      const col = made[0].data.t === 'color' ? 110 : 200, t = made.length > 1 && M.tidy(made, null, { x: 0, y: 0, col, gap: 12, cols: Math.min(3, made.length) }), [w, hh] = t ? [t.w, t.h] : M.sizeOf(made[0]), q = M.spot(R, w, hh, near);
      const ops = made.map((p, i) => { const o = t ? t.put.find((z) => z.id === p.id) : { x: 0, y: 0 }; return { id: p.id, kind: 'pin', patch: { title: p.title, body: p.body, parent: id, pos: pos + i * 1024, data: { ...p.data, ...(o.w ? { w: o.w } : {}), x: q.x + o.x, y: q.y + o.y } } }; });
      const send = () => (ops.length === 1 ? s.add('pin', ops[0].patch, ops[0].id) : s.many(ops)).catch((e) => again(e, '沒有貼上', send)); send(); const ids = ops.map((o) => o.id); undo.push(() => s.many(ids.filter((i) => s.get(i)).map((i) => ({ id: i, drop: true }))));
      if (look === 'wall') { sel = new Set(ids.length === 1 ? ids : []); v.redraw.now(); wall.show(ids); } else { flash = ids[0]; v.body.querySelector('.so-in')?.scrollIntoView(); v.redraw(); } return ids;
    };
    const tone = () => mem.get()?.tone || 't1', setTone = (c) => mem.set({ ...mem.get(), tone: c });
    const newNote = (at) => write(app, null, { tone: tone(), save: ({ body, c }) => { setTone(c); place([{ t: 'note', c, body }], at); } });
    const newPics = app.run(async (e, files) => { place(await photos(app, files)); });
    const newLink = () => linkSheet(app, null, { save: ({ u, t }) => place([{ t: 'link', u, title: t }]) });
    const shots = () => all().filter((p) => p.data.t === 'pic' && p.data.b);
    const newColor = (from) => colorSheet(app, null, { from, pics: from ? shots().filter((p) => p.data.b === from) : shots(), save: (l) => place(l.map((o) => ({ t: 'color', hex: o.hex, title: o.t }))) });
    const newText = app.run(async () => { const t = await app.stage.ask({ title: '標題', max: 80, allowEmpty: false, ok: '貼上' }); if (t) place([{ t: 'text', body: t }]); });
    const newFrame = app.run(async () => {
      const ids = [...sel], R = wall.rects(all().filter((p) => sel.has(p.id))), b = M.bounds(R), t = await app.stage.ask({ title: '群組框', placeholder: '例如 配色、客廳', max: 60, ok: ids.length ? '框起來' : '新增' }); if (t === null) return; const c = b || (() => { const m = wall.center(); return { x: m.x - 190, y: m.y - 140, w: 380, h: 280 }; })(), pad = b ? 26 : 0, f = uuid();
      s.add('pin', { title: t, parent: id, pos: s.before([...all()].sort((x, y) => x.pos - y.pos)), data: { t: 'frame', x: Math.round(c.x - pad), y: Math.round(c.y - pad - (b ? 24 : 0)), w: Math.round(c.w + pad * 2), h: Math.round(c.h + pad * 2 + (b ? 24 : 0)) } }, f).catch(fail); undo.push(() => s.drop(f)); clean(); sel = new Set([f]); v.redraw.now(); wall.show([f], { zoom: false });
    });

    // ---- 改 ----
    const drop = (ids) => {
      const set = new Set(ids); for (const p of all()) if (p.data.t === 'arrow' && (set.has(p.data.a) || set.has(p.data.b))) set.add(p.id); const list = [...set].filter((i) => s.get(i)), n = list.filter((i) => s.get(i).data.t !== 'arrow').length || list.length; clean();
      (list.length === 1 ? s.drop(list[0]) : s.many(list.map((i) => ({ id: i, drop: true })))).then(() => undone(n > 1 ? '已刪除 ' + n + ' 張' : '已刪除', () => Promise.all(list.map((i) => s.restore(i)))), fail); v.redraw();
    };
    const setAll = (ids, make, text, then) => { const was = ids.map((i) => s.get(i)).filter(Boolean), ops = was.map((p) => ({ id: p.id, patch: make(p) })); if (!ops.length) return; s.many(ops).catch(fail); undone(text, () => { then?.(); return s.many(was.filter((p) => s.get(p.id)).map((p) => ({ id: p.id, patch: restoreOf(p, ops.find((o) => o.id === p.id).patch) }))); }); v.redraw(); };
    const restoreOf = (p, patch) => ({ ...('pos' in patch ? { pos: p.pos } : {}), ...('state' in patch ? { state: p.state } : {}), ...(patch.data ? { data: Object.fromEntries(Object.keys(patch.data).map((k) => [k, p.data[k] ?? null])) } : {}) });
    const moveTo = (map, text) => setAll([...map.keys()], (p) => ({ data: { x: map.get(p.id)[0], y: map.get(p.id)[1] } }), text);
    const raise = (ids) => { let n = top(); setAll(ids, () => ({ pos: (n += 1024) })); };
    const paintTone = (ids) => { const l = app.stage.sheet({ title: '紙的顏色', body: () => dots(ids.length === 1 ? s.get(ids[0])?.data.c || 't1' : null, (c) => { l.close(); setTone(c); setAll(ids.filter((i) => M.type(s.get(i)) === 'note'), () => ({ data: { c } })); }) }); };
    const twin = (ids) => { const list = all().filter((p) => ids.includes(p.id) && p.data.t !== 'arrow'), pos = top(), ops = list.map((p, i) => ({ id: uuid(), kind: 'pin', patch: { title: p.title, body: p.body, parent: id, pos: pos + i * 1024, data: { ...p.data, x: p.data.x + 24, y: p.data.y + 24, top: undefined } } })); for (const o of ops) delete o.patch.data.top; s.many(ops).catch(fail); undo.push(() => s.many(ops.map((o) => ({ id: o.id, drop: true })))); sel = new Set(ops.map((o) => o.id)); v.redraw(); };
    const connect = (a, b) => { linking = null; if (all().some((p) => p.data.t === 'arrow' && p.data.a === a && p.data.b === b)) { v.redraw(); return; } const k = uuid(); s.add('pin', { parent: id, pos: top(), data: { t: 'arrow', a, b } }, k).catch(fail); undo.push(() => s.drop(k)); sel = new Set([k]); v.redraw(); };
    const label = app.run(async (p) => { const t = await app.stage.ask({ title: M.type(p) === 'frame' ? '群組框' : M.type(p) === 'pic' ? '照片說明' : '箭頭上的字', value: M.type(p) === 'arrow' ? p.body : p.title, max: M.type(p) === 'arrow' ? 40 : 60 }); if (t !== null) s.save(p.id, M.type(p) === 'arrow' ? { body: t } : { title: t }).catch(fail); });
    const look1 = (p) => { const l = shots(); app.stage.viewer(l.map((q) => ({ src: () => blobURL(q.data.b), text: q.title, b: q.data.b, id: q.id })), Math.max(0, l.findIndex((q) => q.id === p.id)), { actions: [!lock() && { icon: 'palette', label: '取色', run: (m, i, w) => { w.close(); newColor(m.b); } }, { icon: 'download', label: '存圖片', run: app.run(async (m) => { const u = await blobURL(m.b); await saveFile(await (await fetch(u)).blob(), (m.text || board()?.title || '照片') + '.jpg'); }) }].filter(Boolean) }); };
    const open = (pid) => {
      const p = s.get(pid); if (!p) return; const t = M.type(p), lk = lock(); if (t === 'pic') return look1(p); if (t === 'frame' || t === 'arrow') { if (!lk) label(p); return; }
      if (t === 'link') return linkSheet(app, p, { locked: lk, save: ({ u, t: n }) => s.save(pid, { title: n, data: { u } }).catch(fail) }); if (t === 'color') return colorSheet(app, p, { locked: lk, save: ([o]) => s.save(pid, { title: o.t, data: { hex: o.hex } }).catch(fail) });
      return write(app, p, { locked: lk, save: ({ body, c }) => { if (!body.trim()) { drop([pid]); return; } saveNote(app, pid, { ...(body !== p.body ? { body } : {}), ...(c !== p.data.c && t === 'note' ? { data: { c } } : {}) }, fail, again); } });
    };

    // ---- 整理、下載 ----
    const tidyUp = () => {
      const some = sel.size > 1, ids = some ? sel : null, frames = all().filter((p) => p.data.t === 'frame'), R = wall.rects(), inF = new Set(frames.flatMap((f) => M.within(wall.rect(f), R)));   // 框好的是有意擺的，不動
      const list = all().filter((p) => !['arrow', 'frame'].includes(p.data.t) && (ids ? ids.has(p.id) : !inF.has(p.id))); if (list.length < 2) { app.toast('沒有要整理的'); return; }
      const at = {}; if (!some && frames.length) { const b = M.bounds(frames.map((f) => wall.rect(f))); at.x = Math.round(b.x); at.y = Math.round(b.y + b.h + 40); } const t = M.tidy(list, wall.size, at), by = new Map(t.put.map((o) => [o.id, o])); if (some) multi = false; sel = new Set();
      setAll(list.map((p) => p.id), (p) => { const o = by.get(p.id); return { data: { x: o.x, y: o.y, w: o.w } }; }, '整理好了', () => requestAnimationFrame(() => wall.fit())); v.redraw.now(); wall.el.classList.add('tidy'); setTimeout(() => wall.el.classList.remove('tidy'), 500); wall.fit();
    };
    const shot = app.run(async () => {
      const list = all().filter((p) => p.data.t !== 'arrow' && (!sel.size || sel.has(p.id) || M.type(p) === 'frame' && sel.has(p.id))); if (!list.length) { app.toast('先貼一張'); return; } if (list.length > 400) { app.toast('一次最多 400 張，先選一部分再下載'); return; } app.toast('正在做圖…', { ms: 20000 });
      const b = M.bounds(wall.rects(list)), pad = 32, W = Math.round(b.w + pad * 2), H = Math.round(b.h + pad * 2), box = h('div.bd-print', { style: { width: W + 'px', height: H + 'px' } }), pw = new Wall(box, { node: (p) => face(p, true), name, locked: () => true, onpick() {}, onopen() {} }); wall.el.parentNode.append(box); box.append(pw.el);
      try {
        pw.size = new Map(wall.size); pw.w = W; pw.h = H; const ids = new Set(list.map((p) => p.id)); pw.cam = { x: pad - b.x, y: pad - b.y, k: 1 }; pw.world.style.transform = `translate(${pad - b.x}px,${pad - b.y}px)`; pw.set({ pins: all().filter((p) => ids.has(p.id) || p.data.t === 'arrow' && ids.has(p.data.a) && ids.has(p.data.b)) });
        const im = [...box.querySelectorAll('.so-pic img')], t0 = Date.now(); while (im.some((i) => !i.naturalWidth) && !box.querySelector('.so-pic > span') && Date.now() - t0 < 15000) await new Promise((r) => setTimeout(r, 80)); for (const i of im) i.style.cssText = 'opacity:1;transition:none';
        const blob = await snap(pw.el, { scale: W * H > 4e6 ? 1.5 : 2, bg: getComputedStyle(box).backgroundColor }); app.toast('做好了'); await saveFile(blob, (board()?.title || '參考板') + '.png');
      } finally { pw.stop(); box.remove(); }
    });

    // ---- 牆 ----
    const wall = new Wall(v.body, {
      node: (p) => face(p), name, locked: () => lock(), onopen: (i) => { if (!multi) open(i); }, onblank: (at) => { if (!lock()) newNote(at); },
      onpick: (ids, how, e) => { if (linking) { linking = null; v.redraw(); return; } if (how === 'lift' && multi) ids = [...sel, ...ids]; sel = new Set(ids); if (how === 'hold') { v.redraw.now(); more(wall.nodes.get(ids[0])?.el); return; } if (how === 'menu') { v.redraw.now(); more(e.target); return; } if (how === 'lift' || how === 'set') paintWall(); v.redraw(); },
      onmove: (list) => { undo.push(() => s.many(list.filter(([i]) => s.get(i)).map(([i, , d]) => ({ id: i, patch: { data: d } })))); s.many(list.map(([i, d]) => ({ id: i, patch: { data: d } }))).catch(fail).finally(() => { if (!hand) live.say(null); }); v.redraw(); },
      onsize: (i, d, r) => { undo.push(() => s.save(i, { data: { w: Math.round(r.w), ...(d.h ? { h: Math.round(r.h) } : {}) } }, { force: true })); s.save(i, { data: d }, { force: true }).catch(fail); }, onlink: connect,
      onhand: (list) => { hand = list; if (list) live.say({ p: list.slice(0, 24).map(([i, x, y]) => [i.slice(0, 8), x, y]) }); else setTimeout(() => { if (!hand) live.say(null); }, 1200); }, onview: (k) => { const t = Math.round(k * 100) + '%'; if (zoomed.textContent !== t) zoomed.textContent = t; }
    });
    let hand = null; const zoomed = h('span', '100%'), zoomBtn = h('button.bd-zoom', { 'aria-label': '縮放', onclick: (e) => app.stage.menu(e.currentTarget, [{ icon: 'scan', label: '看全部', run: () => wall.fit() }, { icon: 'maximize', label: '原本大小', run: () => wall.zoom(1) }, sel.size > 0 && { icon: 'target', label: '看選起來的', run: () => wall.show([...sel]) }]) }, icon('scan', 18), zoomed);
    v.on(() => wall.stop()); const layer = h('div.bd-layer', wall.el, zoomBtn); v.body.prepend(layer);
    const heldBy = () => { const out = new Map(), by = new Map(all().map((p) => [p.id.slice(0, 8), p.id])); for (const o of live.people()) for (const q of Array.isArray(o.v.p) ? o.v.p.slice(0, 24) : []) { const i = Array.isArray(q) && by.get(q[0]), [, x, y] = q || []; if (i && Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) < 1e6 && Math.abs(y) < 1e6) out.set(i, { x, y, who: app.room.nameOf(o.id) }); } return out; };
    const paintWall = () => wall.set({ pins: all(), sel, multi, linking, held: heldBy() });
    // 貼上與拖檔案進來（電腦）
    const paste = (e) => { if (!v.el.isConnected || app.stage.top !== v || app.stage.layers.length || lock() || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return; const f = [...(e.clipboardData?.files || [])], t = e.clipboardData?.getData('text') || ''; if (f.length) { e.preventDefault(); newPics(null, f); } else if (t.trim()) { e.preventDefault(); const u = url(t); place([/^https:\/\//i.test(t.trim()) && u ? { t: 'link', u } : { t: 'note', c: tone(), body: t.trim().slice(0, 4000) }]); } };
    document.addEventListener('paste', paste); v.on(() => document.removeEventListener('paste', paste)); layer.addEventListener('dragover', (e) => e.preventDefault()); layer.addEventListener('drop', (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files || [])]; if (f.length && !lock()) newPics(null, f); });
    const keys = (e) => { if (app.stage.top !== v || app.stage.layers.length || look !== 'wall' || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return; if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size && !lock()) { e.preventDefault(); drop([...sel]); } else if ((e.ctrlKey || e.metaKey) && e.key === 'z' && undo.length) { e.preventDefault(); back(); } else if (e.key.startsWith('Arrow') && sel.size && !lock()) { e.preventDefault(); const n = e.shiftKey ? 20 : 2, dx = { ArrowLeft: -n, ArrowRight: n }[e.key] || 0, dy = { ArrowUp: -n, ArrowDown: n }[e.key] || 0; moveTo(new Map([...sel].map((i) => s.get(i)).filter((p) => p && p.data.t !== 'arrow').map((p) => [p.id, [p.data.x + dx, p.data.y + dy]]))); } };
    document.addEventListener('keydown', keys); v.on(() => document.removeEventListener('keydown', keys));

    // ---- 工具列 ----
    const tool = (glyph, text, run, o = {}) => h('button.bd-tool', { key: text, onclick: run, class: o.bad && 'bad', disabled: !!o.off }, icon(glyph, 22), h('span', text));
    const aligns = (e) => { const ids = [...sel], go = (how, text) => ({ icon: { left: 'align-start-vertical', center: 'align-center-vertical', right: 'align-end-vertical', top: 'align-start-horizontal', middle: 'align-center-horizontal', bottom: 'align-end-horizontal', across: 'columns', down: 'list' }[how], label: text, disabled: (how === 'across' || how === 'down') && ids.length < 3, run: () => moveTo(M.align(wall.rects(all().filter((p) => sel.has(p.id))), how), '對齊好了') }); app.stage.menu(e.currentTarget, [go('left', '靠左'), go('center', '左右置中'), go('right', '靠右'), '-', go('top', '靠上'), go('middle', '上下置中'), go('bottom', '靠下'), '-', go('across', '左右等距'), go('down', '上下等距')]); };
    function more(anchor) {
      const ids = [...sel], p = ids.length === 1 && s.get(ids[0]); if (!ids.length || lock()) { if (p) open(p.id); return; } const t = p && M.type(p);
      app.stage.menu(anchor, [p && { icon: t === 'pic' ? 'eye' : t === 'link' ? 'arrow-up-right' : 'pencil', label: t === 'pic' ? '看大圖' : t === 'link' ? '打開' : '編輯', run: () => open(p.id) }, t === 'pic' && { icon: 'type', label: '照片說明', run: () => label(p) }, t === 'pic' && { icon: 'palette', label: '取色', run: () => newColor(p.data.b) }, t === 'note' && { icon: 'palette', label: '紙的顏色', run: () => paintTone(ids) }, p && t !== 'arrow' && { icon: 'arrow-up-right', label: '拉箭頭', run: () => { linking = p.id; v.redraw(); } }, t !== 'arrow' && { icon: 'bring-to-front', label: '移到最上面', run: () => raise(ids) }, t !== 'arrow' && { icon: 'copy', label: '複製一張', run: () => twin(ids) }, p && t !== 'arrow' && { icon: 'square-dashed', label: '多選', run: () => { multi = true; v.redraw(); } }, '-', { icon: 'trash', label: '刪除', bad: true, run: () => drop(ids) }]);
    }
    const bar = () => {
      if (linking) return h('div.bd-bar.say', { key: 'link' }, h('b', '點要指向的那一張'), btn('取消', () => { linking = null; v.redraw(); }, { small: true })); const n = sel.size, p = n === 1 && s.get([...sel][0]), t = p && M.type(p);
      if (multi) return h('div.bd-bar', { key: 'multi' }, tool('group', '框起來', newFrame, { off: !n }), tool('align-start-vertical', '對齊', aligns, { off: n < 2 }), tool('layout-grid', '整理', tidyUp, { off: n < 2 }), tool('trash', '刪除', () => drop([...sel]), { off: !n, bad: true }), tool('check', '完成', () => { clean(); v.redraw(); }));
      if (n > 1) return h('div.bd-bar', { key: 'many' }, tool('group', '框起來', newFrame), tool('align-start-vertical', '對齊', aligns), tool('layout-grid', '整理', tidyUp), tool('trash', '刪除', () => drop([...sel]), { bad: true }), tool('more', '更多', (e) => more(e.currentTarget)));
      if (p) return h('div.bd-bar', { key: 'one' }, tool(t === 'pic' ? 'eye' : t === 'link' ? 'link' : 'pencil', t === 'pic' ? '看大圖' : t === 'link' ? '打開' : '編輯', () => open(p.id)), t === 'note' ? tool('palette', '顏色', () => paintTone([p.id])) : t === 'pic' ? tool('palette', '取色', () => newColor(p.data.b)) : t === 'arrow' ? null : tool('copy', '複製', () => twin([p.id])), t !== 'arrow' && tool('arrow-up-right', '箭頭', () => { linking = p.id; v.redraw(); }), tool('trash', '刪除', () => drop([p.id]), { bad: true }), t !== 'arrow' && tool('more', '更多', (e) => more(e.currentTarget)));
      return h('div.bd-bar', { key: 'new' }, tool('sticky-note', '便利貼', () => newNote()), tool('image-plus', '照片', newPics), tool('link', '連結', newLink), tool('palette', '色票', () => newColor()), tool('more', '更多', (e) => app.stage.menu(e.currentTarget, [{ icon: 'type', label: '標題', run: newText }, { icon: 'group', label: '群組框', run: newFrame }, { icon: 'square-dashed', label: '多選', run: () => { multi = true; v.redraw(); } }, { icon: 'layout-grid', label: '整理', sub: '排成整齊的幾欄', disabled: all().length < 2, run: tidyUp }])));
    };

    // ---- 便利貼模式 ----
    const quick = h('textarea', { 'aria-label': '寫一張便利貼', placeholder: '寫一張便利貼', rows: 1, maxlength: 4000, oninput: () => grow(), onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); stick(); } } });
    const grow = () => { quick.style.height = 'auto'; quick.style.height = Math.min(132, quick.scrollHeight) + 'px'; }, stick = () => { const t = quick.value.trim(); if (!t) { quick.focus(); return; } quick.value = ''; grow(); place([{ t: 'note', c: tone(), body: t }]); };
    const pinTop = (p) => s.save(p.id, { data: { top: p.data.top ? null : true } }).catch(fail), fold = (p) => { const shut = p.state !== 'shut'; s.save(p.id, { state: shut ? 'shut' : '' }).then(() => shut && undone('已收起', () => s.save(p.id, { state: '' })), fail); };
    const holdMenu = (p, a) => app.stage.menu(a, [{ icon: 'pin', label: p.data.top ? '取消置頂' : '置頂', run: () => pinTop(p) }, M.type(p) === 'note' && { icon: 'palette', label: '紙的顏色', run: () => paintTone([p.id]) }, { icon: 'check', label: p.state === 'shut' ? '拿回來' : '收起', run: () => fold(p) }, '-', { icon: 'trash', label: '刪除', bad: true, run: () => drop([p.id]) }]);
    const sheetNote = (p, i) => { const t = M.type(p); return h('div.bd-note', { key: p.id, class: ['p-' + t, t === 'note' ? p.data.c || 't1' : null, p.id === flash && 'new', p.state === 'shut' && 'shut'], style: t === 'pic' ? { '--r': String(p.data.r || 1) } : null }, h('button.bd-open', { onclick: () => open(p.id), 'aria-label': name(p) }, face(p)), h('span.by', { key: 'by' }, p.data.top && icon('pin', 13), h('small.so-clip', { 'data-no-hans': '' }, (p.author === app.me ? '我' : app.room.nameOf(p.author)) + '・' + time.ago(p.made)), !lock() && h('button.bd-menu', { 'aria-label': '更多', onclick: (e) => holdMenu(p, e.currentTarget) }, icon('more', 18)))); };
    let shutOpen = false; const notesView = () => {
      const l = all().filter((p) => !['arrow', 'frame'].includes(p.data.t)), on = M.freshFirst(l.filter((p) => p.state !== 'shut')), off = M.freshFirst(l.filter((p) => p.state === 'shut')), n = v.body.clientWidth > 700 ? 3 : 2, cols = (x) => h('div.bd-cols', { style: { '--n': n } }, M.columns(x, n, (Math.min(720, v.body.clientWidth) - 52) / n).map((c, i) => h('div', { key: i }, c.map(sheetNote))));
      return [lockBar(app), !l.length && empty({ icon: 'sticky-note', title: '還沒有便利貼', action: lock() ? null : { label: '寫一張', run: () => newNote() } }), on.length > 0 && h('div', { key: 'on' }, cols(on)), !on.length && off.length > 0 && empty({ small: true, title: '都收起來了' }), off.length > 0 && h('div', { key: 'off' }, h('button.bd-shut', { 'aria-expanded': shutOpen, onclick: () => { shutOpen = !shutOpen; v.redraw(); } }, h('span', '收起的 ' + off.length + ' 張'), icon('chevron-down', 18)), shutOpen && cols(off))];
    };

    // ---- 畫 ----
    const turn = (to) => { look = to; mem.set({ ...mem.get(), look }); clean(); v.redraw.now(); if (to === 'wall') { wall.w ? wall.fit({ animate: false }) : (wall.want = true); } else v.body.scrollTop = 0; };
    const remove = app.run(async () => { const n = all().length; if (!(await app.stage.confirm({ title: '刪除「' + board().title + '」？', text: n ? '裡面的 ' + n + ' 張會一起刪除，大家都看不到了。' : '大家都看不到了。', ok: '刪除', danger: true }))) return; await s.drop(id); gone = true; v.close(); app.toast('已刪除', { action: { label: '復原', run: app.run(() => s.restore(id)) } }); });
    const menu = app.more(() => { const lk = lock(), wallOn = look === 'wall'; return [{ icon: wallOn ? 'sticky-note' : 'frame', label: wallOn ? '用便利貼看' : '用牆面看', run: () => turn(wallOn ? 'notes' : 'wall') }, wallOn && { icon: 'download', label: sel.size ? '下載選起來的' : '下載成圖片', run: shot }, !lk && { icon: 'pencil', label: '重新命名', run: app.run(async () => { const t = await app.stage.ask({ title: '重新命名', value: board().title, max: 60, allowEmpty: false }); if (t) await s.save(id, { title: t }).catch(fail); }) }, !lk && (board()?.author === app.me || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: remove }].filter(Boolean); }, { share: () => board() });
    let first = true, wasLook = null; v.draw(() => {
      const b = board(); if (!b) { v.title('參考板'); v.right(); v.foot(); layer.hidden = true; if (gone) return null; return empty({ icon: 'sticky-note', title: '這面已經刪除', action: { label: '返回', run: () => v.close() } }); }
      for (const i of [...sel]) if (!s.get(i)) sel.delete(i); if (linking && !s.get(linking)) linking = null; const who = live.people().map((o) => app.room.nameOf(o.id)), wallOn = look === 'wall', lk = lock(), n = all().filter((p) => p.data.t !== 'arrow').length;
      v.title(b.title, { sub: wallOn && (multi || sel.size > 1) ? '已選 ' + sel.size + ' 張' : who.length ? (who.length > 2 ? who.length + ' 人' : who.join('、')).replace(/([\w.])$/, '$1 ') + '也在看' : n ? n + ' 張' : '' }); v.right(wallOn && !lk && undo.length > 0 && iconBtn('undo', '復原', back), menu);
      v.el.classList.toggle('wall', wallOn); v.el.classList.toggle('lk', locked(app)); layer.hidden = !wallOn; if (wallOn) { paintWall(); if (first && s.loaded) { first = false; if (focus) { sel = new Set([focus]); wall.want = false; const f = () => (wall.w ? wall.show([focus], { animate: false }) : requestAnimationFrame(f)); wall.fit({ animate: false }); requestAnimationFrame(f); } else wall.fit({ animate: false }); } } else if (first && focus) { first = false; flash = focus; requestAnimationFrame(() => v.body.querySelector('.bd-note.new')?.scrollIntoView({ block: 'center' })); }
      v.foot(lk ? null : wallOn ? bar() : h('div.bd-quick', { key: 'quick' }, h('button.so-ib', { 'aria-label': '放照片', onclick: newPics }, icon('image-plus')), h('div.bd-in', { class: tone() }, quick), h('button.so-ib.go', { 'aria-label': '貼上', onclick: stick }, icon('arrow-up')))); if (wasLook !== look) { wasLook = look; }
      if (!wallOn) return notesView(); return [lockBar(app), !n && h('div.bd-none', { key: 'none' }, empty({ icon: 'images', title: '這面牆還是空的', action: lk ? null : { label: '放照片', run: newPics } }))];
    });
    v.onShow(() => v.redraw());
  });
}

export default {
  async open(app, item) {
    await css(import.meta.url, './board.css'); home(app); if (item === 'notes') return sticky(app); const x = item && app.store.get(item); if (!item) return;
    if (x?.kind === 'board') boardPage(app, x.id); else if (x?.kind === 'pin') boardPage(app, x.parent, x.id); else app.toast('這個已經刪掉了。');
  },
  brief(app) { const n = app.store.list('pin').length; return n ? n + ' 張' : ''; }
};

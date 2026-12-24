// 共同畫板的桌面：一張紙、幾支筆、一起畫的人。
//   手指：一根手指畫、兩根手指縮放移動、兩指輕點復原；用過觸控筆之後，手指只負責移動（手掌放上去不會畫到）。
//   自己的筆先畫在「濕的」那一層，放開才疊到圖層；別人正在動的筆各有一張小的預覽，旁邊掛名字。
import { h, icon, btn, iconBtn, avatar, live, name, range, segmented, row, switchRow, list, field, area, empty, waiting, broken, paint, okImg } from '../social/kit.mjs';
import { pid, cache } from '../social/net.mjs';
import { save as keep, pickPhotos, putBlob, blobURL, dropBlob } from '../social/media.mjs';
import { locked, lockBar } from './parts.mjs';
import { Sheet, LAYERS, BRUSH, FRAMES, dark, newId, packPoints, unpackPoints, packArea, flood, okOp } from './draw-model.mjs';
import { Easel, strokeOn, apply, layered, frameOn, textOn, sample } from './draw-paint.mjs';
import { Line } from './draw-line.mjs';

const TOOLS = [...Object.entries(BRUSH).map(([k, b]) => [k, b.name, b.icon]), ['fill', '填色', 'paint-bucket'], ['text', '字', 'type']];
export const INKS = ['#1d2430', '#5d6b7b', '#a7b3c0', '#ffffff', '#c8473f', '#e58a6b', '#efb85a', '#f4dc8a', '#7da36b', '#3f7d6e', '#5b9bc0', '#3d5f94', '#8a78b8', '#c995bd', '#f0b9c4', '#f7ddcb', '#b98563', '#6f4a38'];
const NAMES = ['墨黑', '灰藍', '淡灰', '白', '朱紅', '珊瑚', '橙黃', '奶黃', '草綠', '松綠', '天藍', '靛藍', '藤紫', '丁香', '櫻粉', '膚色', '棕', '咖啡'];
const mark = ['#4f7fae', '#c4685f', '#5d9275', '#b98a35', '#8a78b8', '#c0709b', '#5aa0a6', '#8a7358'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BUBBLE = [['say', '說話'], ['think', '心想'], ['shout', '大喊'], ['box', '旁白'], ['plain', '只有字']];

export function openDesk(app, id) {
  const item = app.store.get(id); if (!item?.data.w) { app.toast('這張畫已經不在了'); return null; }
  const W = +item.data.w, H = +item.data.h, me = pid(), mem = cache('draw.tools'), old = mem.get() || {};
  const T = { tool: 'ink', c: INKS[0], size: {}, op: {}, pen: false, recent: [], ...old, layer: 2 }; if (!TOOLS.some(([k]) => k === T.tool)) T.tool = 'ink';
  const sizeOf = (k) => T.size[k] ?? BRUSH[k]?.w ?? 60, opOf = (k) => T.op[k] ?? BRUSH[k]?.o ?? 1, remember = () => mem.set({ tool: T.tool, c: T.c, size: T.size, op: T.op, pen: T.pen, recent: T.recent });
  const sheet = new Sheet(), easel = new Easel(W, H), peers = new Map(), hide = new Set(); let line = null, here = [], ready = false, part = 0, wrong = null, seq = 0, redo = [], mode = 'draw', ask = null, dirtyThumb = false, closed = false;
  const now = () => app.store.get(id) || item, paper = () => now().data.paper || '#ffffff', frame = () => (FRAMES[now().data.frame] ? now().data.frame : null);

  // ---------- 紙 ----------
  const wet = h('canvas.dr-wet', { width: W, height: H }), top = h('canvas', { width: frame() ? W : 1, height: frame() ? H : 1 }), under = h('img.dr-under', { alt: '' }), tint = h('canvas.dr-tint', { width: 1, height: 1, hidden: true });
  const stack = h('div.dr-stack', easel.layers[0].cv, easel.layers[1].cv, easel.layers[2].cv, wet), cover = h('img.dr-cover', { alt: '' }), sheetEl = h('div.dr-paper', { style: { width: W + 'px', height: H + 'px' } }, under, stack, tint, top, cover);
  const tips = h('div.dr-tips'), note = h('div.dr-note'), floats = h('div.dr-floats'), room = h('div.dr-room', { role: 'img', 'aria-label': '畫紙' }, sheetEl, tips, note), dock = h('div.dr-dock'), wg = wet.getContext('2d');
  easel.layers.forEach((L) => L.cv.classList.add('dr-layer'));
  const V = { x: 0, y: 0, k: 1, fit: 1 };
  const place = () => { sheetEl.style.transform = `translate3d(${V.x}px,${V.y}px,0) scale(${V.k})`; sheetEl.style.setProperty('--k', 1 / V.k); for (const p of peers.values()) tipAt(p); const off = Math.abs(V.k / V.fit - 1) > .03; if (off !== V.off || off) { V.off = off; paintNote(); } };
  const fit = (keepView) => { const w = room.clientWidth, hh = room.clientHeight; if (!w || !hh) return; const k = Math.min((w - 28) / W, (hh - 24) / H), was = V.fit; V.fit = k; if (keepView && V.off) { V.k *= k / was; } else { V.k = k; V.x = (w - W * k) / 2; V.y = (hh - H * k) / 2; V.off = false; } place(); paintNote(); };
  const toPaper = (e) => { const r = sheetEl.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  const toRoom = (e) => { const r = room.getBoundingClientRect(), k = r.width / room.offsetWidth || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  const paintNote = () => paint(note, !ready && !wrong ? h('span', '打開中 ' + Math.round(part * 100) + '%') : V.off && mode === 'draw' ? h('button', { onclick: () => fit() }, Math.round(V.k / V.fit * 100) + '%', icon('minimize')) : null);
  const drawPaper = () => { sheetEl.style.background = paper(); if (frame()) { if (top.width !== W) { top.width = W; top.height = H; } const g = top.getContext('2d'); g.clearRect(0, 0, W, H); frameOn(g, W, H, frame(), paper()); } };
  const putWet = () => stack.insertBefore(wet, easel.layers[T.layer].cv.nextSibling);

  // ---------- 動作 ----------
  const rebuild = (l) => easel.rebuild(l, () => sheet.shown(l)).then(() => { for (const o of sheet.shown(l)) if (!o.drawn) o.drawn = ++seq; });
  const land = (op) => { easel.draw(op); op.drawn = ++seq; dirtyThumb = true; };
  /** 我畫好了一個動作：馬上落到紙上，再送出去 */
  const commit = (wire, drawnAlready) => { const op = { ...wire }; sheet.mine(op, me); if (op.k === 'c') rebuild(op.l); else if (drawnAlready) { op.drawn = ++seq; easel.layers[op.l].count++; dirtyThumb = true; } else land(op); line.send([wire]); redo = []; paintDock(); };
  const undo = () => { if (stroke) return; const o = sheet.undoable(me); if (!o) return; sheet.off.add(o.i); redo.push(o.i); rebuild(o.l); line.send([{ k: 'u', x: [o.i] }]); dirtyThumb = true; paintDock(); };
  const again = () => { const i = redo.pop(), o = sheet.byId.get(i); if (!o) return; sheet.off.delete(i); rebuild(o.l); line.send([{ k: 'r', x: [i] }]); dirtyThumb = true; paintDock(); };
  const lost = (ops, e) => { const back = new Set(); for (const w of ops) { const o = w.i && sheet.byId.get(w.i); if (o && !o.n) { sheet.wait = sheet.wait.filter((x) => x !== o); sheet.byId.delete(w.i); back.add(o.l); } else if (w.x) for (const i of w.x) { const t = sheet.byId.get(i); if (t) { if (w.k === 'u') sheet.off.delete(i); else sheet.off.add(i); back.add(t.l); } } } back.forEach(rebuild); if (e?.code === 'LINK_NOT_FRIEND' && app.room.info?.peer) app.room.info.peer.friend = false; app.stage.fail(e); paintDock(); };

  // ---------- 別人的筆 ----------
  const tipAt = (p) => { if (!p.at) return; p.tip.classList.toggle('flip', V.x + p.at[0] * V.k > room.clientWidth - 110); p.tip.style.transform = `translate3d(${V.x + p.at[0] * V.k}px,${V.y + p.at[1] * V.k}px,0)`; };
  const peer = (who) => { let p = peers.get(who); if (!p) { p = { who, tip: h('span.dr-tip', { style: { '--c': colorOf(who) } }, h('i'), h('b', { 'data-no-hans': '' }, app.room.nameOf(who))) }; peers.set(who, p); tips.append(p.tip); } return p; };
  const people = () => [...app.room.people].map((x) => x.id).sort(), colorOf = (who) => mark[Math.max(0, people().indexOf(who)) % mark.length];
  const wipe = (p) => { if (p.cv) { p.cv.getContext('2d').clearRect(0, 0, W, H); } p.op = null; };
  const quiet = (p) => { clearTimeout(p.t); p.t = setTimeout(() => { p.tip.classList.remove('on'); wipe(p); }, 2600); };
  function hear(who, m) {
    if (closed || !ready || mode === 'play') return; if (m.t === 'bye') { const p = peers.get(who); if (p) { clearTimeout(p.t); p.tip.remove(); p.cv?.remove(); if (p.cv) p.cv.width = 1; peers.delete(who); } return; }
    if (m.t === 'ink') {
      if (!okOp({ k: 's', ...m }) || sheet.byId.has(m.i)) return; const p = peer(who), pts = unpackPoints(m.p); if (!pts.length) return;
      if (!p.op || p.op.i !== m.i || m.whole) { wipe(p); if (m.s) return; p.op = { k: 's', i: m.i, l: +m.l, b: m.b, c: m.c, w: m.w, o: m.o, pts: [] }; p.from = 0; p.st = {}; } else if (m.s !== p.op.pts.length) return;   // 漏了一段：等整筆存好再畫
      p.op.pts.push(...pts); p.at = pts[pts.length - 1]; p.tip.classList.add('on'); tipAt(p); quiet(p);
      if (m.b === 'eraser' || hide.has(p.op.l)) return;
      if (!p.cv) { p.cv = h('canvas.dr-wet', { width: Math.round(W / 2), height: Math.round(H / 2) }); p.cv.getContext('2d').scale(.5, .5); stack.append(p.cv); }
      p.cv.style.opacity = layered(p.op) ? p.op.o : 1; p.from = strokeOn(p.cv.getContext('2d'), p.op, p.from, p.st); return;
    }
    if (m.t === 'done' && Array.isArray(m.ops)) {
      const p = peer(who); wipe(p); const again_ = new Set();
      for (const raw of m.ops.slice(0, 80)) { if (!okOp(raw)) continue;
        if (raw.k === 'u' || raw.k === 'r') { for (const i of raw.x) { const o = sheet.byId.get(i); if (o && o.author === who && sheet.off.has(i) !== (raw.k === 'u')) { if (raw.k === 'u') sheet.off.add(i); else sheet.off.delete(i); again_.add(o.l); } } continue; }
        if (raw.k === 'c') continue;   // 清空要有權限，等伺服器說
        const o = sheet.soon(raw, who); if (o) { if (again_.has(o.l)) continue; land(o); if (o.k !== 's') { const b = o.k === 't' ? [o.x, o.y] : null; if (b) { p.at = b; p.tip.classList.add('on'); tipAt(p); } } } }
      again_.forEach(rebuild); quiet(p); paintDock();
    }
  }
  const rows = (list_) => { const { add, dirty } = sheet.take(list_, me); if (!ready) return; if (mode === 'play') return; for (const l of dirty) rebuild(l); for (const o of add) land(o); for (const o of add) { const p = peers.get(o.author); if (p?.op?.i === o.i) wipe(p); } if (dirty.length || add.length) { dirtyThumb = true; paintDock(); } };

  // ---------- 手 ----------
  const touches = new Map(); let stroke = null, pinch = null, tap = null, pan = null;
  const can = () => ready && line.may && !locked(app) && mode === 'draw';
  const press = (e, s) => (e.pointerType === 'pen' && e.pressure ? Math.pow(e.pressure, .75) : s);
  function begin(e) {
    if (T.tool === 'fill') return void (stroke = { fill: toPaper(e), at: [e.clientX, e.clientY] }); if (T.tool === 'text') return void (stroke = { text: toPaper(e), at: [e.clientX, e.clientY] });
    if (hide.has(T.layer)) { app.toast('「' + LAYERS[T.layer] + '」現在是隱藏的'); return; }
    const p = toPaper(e), b = T.tool, op = { k: 's', i: newId(), l: T.layer, b, c: b === 'eraser' ? '#000000' : T.c, w: Math.round(sizeOf(b) * 100) / 100, o: b === 'eraser' ? 1 : Math.round(opOf(b) * 100) / 100, pts: [[p[0], p[1], press(e, .42)]] };
    stroke = { op, x: p[0], y: p[1], p: .42, t: e.timeStamp, born: performance.now(), from: 0, st: {}, sent: 0, id: e.pointerId, at: [e.clientX, e.clientY], far: 0 }; putWet(); wet.style.opacity = layered(op) ? op.o : 1;
    step();
  }
  function step() {   // 畫新的那一段
    const s = stroke, o = s.op; if (o.b === 'eraser') { const g = easel.layers[o.l].g; g.save(); g.globalCompositeOperation = 'destination-out'; s.from = strokeOn(g, o, s.from, s.st); g.restore(); } else s.from = strokeOn(wg, o, s.from, s.st);
    line.moving(() => { const a = s.sent, pts = o.pts.slice(a); if (!pts.length) return null; s.sent = o.pts.length; return { i: o.i, l: o.l, b: o.b, c: o.c, w: o.w, o: o.o, s: a, p: packPoints(pts) }; }, () => ({ i: o.i, l: o.l, b: o.b, c: o.c, w: o.w, o: o.o, s: 0, p: packPoints(o.pts) }));
  }
  function extend(e) {
    const s = stroke, all = e.getCoalescedEvents?.() || []; let grew = false;
    for (const c of all.length ? all : [e]) {
      const [x, y] = toPaper(c), dt = Math.max(1, c.timeStamp - s.t), k = c.pointerType === 'pen' ? .72 : .58, nx = s.x + (x - s.x) * k, ny = s.y + (y - s.y) * k, d = Math.hypot(nx - s.x, ny - s.y); if (d < 1.4) continue;
      const v = d * V.k / dt; s.p += (clamp(.78 - v * .34, .2, .82) - s.p) * .22; s.x = nx; s.y = ny; s.t = c.timeStamp; s.far += d * V.k; s.op.pts.push([nx, ny, press(c, s.p)]); grew = true;
    }
    if (grew) step(); if (s.op.pts.length > 3000) { const last = s.op.pts.at(-1); finish(); const n = { ...s, op: { ...s.op, i: newId(), pts: [last] }, from: 0, st: {}, sent: 0 }; stroke = n; }
  }
  function cancel() { const s = stroke; stroke = null; if (!s?.op) return; wg.clearRect(0, 0, W, H); if (s.op.b === 'eraser') rebuild(s.op.l); }
  function finish() {
    const s = stroke; stroke = null; if (!s) return; if (s.fill) return pour(s.fill); if (s.text) return write(s.text);
    const o = s.op, p = packPoints(o.pts), wire = { k: 's', i: o.i, l: o.l, b: o.b, c: o.c, w: o.w, o: o.o, p }; wg.clearRect(0, 0, W, H); commit(wire, o.b === 'eraser'); if (!T.recent.includes(o.c) && o.b !== 'eraser') { T.recent = [o.c, ...T.recent].slice(0, 6); remember(); }
  }
  room.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,.dr-ref,.dr-place') || e.button > 0) return; e.preventDefault(); if (e.pointerType === 'pen' && !T.pen) { T.pen = true; remember(); }
    try { room.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } touches.set(e.pointerId, toRoom(e)); closePops();
    if (touches.size === 2) { if (stroke?.op && (stroke.far > 26 || e.pointerType === 'pen' || stroke.pen)) { touches.delete(e.pointerId); return; } cancel(); pan = null; const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, V: { ...V } }; tap = { t: performance.now(), moved: 0 }; return; }
    if (touches.size > 2) return;
    if (!can() || (T.pen && e.pointerType === 'touch') || e.width > 90) { pan = { at: toRoom(e), V: { ...V } }; return; }
    begin(e); if (stroke) stroke.pen = e.pointerType === 'pen';
  });
  room.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return; const at = toRoom(e); touches.set(e.pointerId, at);
    if (pinch && touches.size >= 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, k = clamp(pinch.V.k * d / pinch.d, V.fit * .5, V.fit * 14); tap && (tap.moved = Math.max(tap.moved, Math.abs(d - pinch.d) + Math.hypot(cx - pinch.cx, cy - pinch.cy))); V.x = cx - (pinch.cx - pinch.V.x) * k / pinch.V.k; V.y = cy - (pinch.cy - pinch.V.y) * k / pinch.V.k; V.k = k; place(); return; }
    if (pan) { V.x = pan.V.x + at[0] - pan.at[0]; V.y = pan.V.y + at[1] - pan.at[1]; V.off = true; place(); return; }
    if (stroke?.op) extend(e);
  });
  const up = (e, bad) => {
    if (!touches.delete(e.pointerId)) return;
    if (pinch) { if (!touches.size) { if (tap && tap.moved < 14 && performance.now() - tap.t < 320 && can()) undo(); else if (V.k < V.fit * .97) fit(); pinch = tap = null; } return; }
    if (pan) { pan = null; return; } if (!stroke) return; if (bad) { cancel(); return; }
    if ((stroke.fill || stroke.text) && Math.hypot(e.clientX - stroke.at[0], e.clientY - stroke.at[1]) > 24) { stroke = null; return; } finish();
  };
  room.addEventListener('pointerup', (e) => up(e)); room.addEventListener('pointercancel', (e) => up(e, true));
  room.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = toRoom(e); if (e.ctrlKey || e.metaKey) { const k = clamp(V.k * Math.exp(-e.deltaY * .01), V.fit * .5, V.fit * 14); V.x = x - (x - V.x) * k / V.k; V.y = y - (y - V.y) * k / V.k; V.k = k; } else { V.x -= e.deltaX; V.y -= e.deltaY; V.off = true; } place(); }, { passive: false });
  room.addEventListener('contextmenu', (e) => e.preventDefault()); for (const t of ['touchstart', 'touchmove']) room.addEventListener(t, (e) => { if (!e.target.closest('button')) e.preventDefault(); }, { passive: false });
  const key = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA/.test(e.target.tagName) && can()) { e.preventDefault(); if (e.shiftKey) again(); else undo(); } };

  // ---------- 填色、字 ----------
  function pour([x, y]) {
    if (x < 0 || y < 0 || x >= W || y >= H) return; const c = easel.flat({ paper: null, frame: frame(), hide: [...hide] }), px = c.getContext('2d').getImageData(0, 0, W, H).data; c.width = 1; let p = '', a;
    for (const cell of [3, 4, 6, 9]) { a = flood(px, W, H, x, y, cell); if (!a) return; p = packArea(a); if (p.length < 19000) break; }
    if (p.length >= 19000) { app.toast('這一塊太複雜，先把邊緣補起來再填'); return; } commit({ k: 'f', i: newId(), l: T.layer, c: T.c, o: 1, p });
  }
  /** 先放一個可以拖的樣子，按好了才寫到紙上 */
  let bubble = T.bubble || 'say';
  function write([x, y]) {
    const f = { t: '', b: bubble, v: 0, w: Math.round(clamp(W / 24, 30, 90)), q: 1 };
    const l = app.stage.sheet({ title: '放一段字', focus: true, body: () => [field(null, area({ value: f.t, rows: 2, max: 60, placeholder: '輸入內容', label: '內容', oninput: (t) => { f.t = t; foot(); } })),
      h('div.dr-bubbles', { role: 'radiogroup', 'aria-label': '樣子' }, BUBBLE.map(([k, n]) => h('button', { key: k, role: 'radio', 'aria-checked': f.b === k, onclick: () => { f.b = k; l.redraw(); } }, h('i', { class: k }), n))),
      segmented([[0, '橫排'], [1, '直排']], f.v, (v) => { f.v = v; l.redraw(); }, { name: 'dr-v', label: '方向' })] });
    const foot = () => l.foot(btn('放到紙上', () => { bubble = f.b; l.close(); setText({ k: 't', i: newId(), l: T.layer, c: f.b === 'plain' ? T.c : '#1d2430', b: f.b, t: f.t.trim(), x: Math.round(clamp(x, 0, W)), y: Math.round(clamp(y, 0, H)), w: f.w, q: f.b === 'box' || f.b === 'plain' ? 0 : f.q, v: f.v }); }, { kind: 'main', block: true, disabled: !f.t.trim() })); foot();
  }
  function setText(op) { mode = 'place'; ask = op; const show = () => { wg.clearRect(0, 0, W, H); textOn(wg, ask); }; putWet(); wet.style.opacity = 1; show(); let from = null;
    const box = h('div.dr-place', { 'aria-label': '拖到想要的位置' }); room.append(box); box.onpointerdown = (e) => { e.preventDefault(); box.setPointerCapture(e.pointerId); from = [...toPaper(e), ask.x, ask.y]; }; box.onpointermove = (e) => { if (!from) return; const [x, y] = toPaper(e); ask.x = Math.round(clamp(from[2] + x - from[0], 0, W)); ask.y = Math.round(clamp(from[3] + y - from[1], 0, H)); show(); }; box.onpointerup = box.onpointercancel = () => { from = null; };
    setText.show = show; setText.end = (ok) => { box.remove(); wg.clearRect(0, 0, W, H); mode = 'draw'; const o = ask; ask = null; if (ok) commit(o); paintDock(); }; paintDock(); }

  // ---------- 底下的工具 ----------
  let pop = ''; const closePops = () => { if (pop) { pop = ''; paintDock(); } };
  const pickTool = (k) => { if (T.tool === k && BRUSH[k]) pop = pop === 'size' ? '' : 'size'; else { T.tool = k; pop = ''; } remember(); paintDock(); };
  const pickColor = (c) => { T.c = c; if (T.tool === 'eraser') T.tool = 'ink'; remember(); paintDock(); };
  const shades = () => [...new Set([...(now().data.pal || []).filter((c) => /^#[0-9a-f]{6}$/.test(c)), ...T.recent.filter((c) => !INKS.includes(c)), ...INKS])];
  const dot = (c, o = {}) => h('button.dr-dot', { key: c, 'aria-label': NAMES[INKS.indexOf(c)] || c, 'aria-pressed': T.c === c, style: { '--c': c }, onclick: () => pickColor(c), ...o }, h('i'));
  function dockView() {
    if (mode === 'play') return playBar(); if (mode === 'who') return whoBar();
    if (mode === 'place') return h('div.dr-bar', { key: 'place' }, h('div.dr-row.wide', h('span.lab', '大小'), range(ask.w, (n) => { ask.w = Math.round(n); setText.show(); }, { min: 24, max: Math.round(W / 7), label: '字的大小' }), ask.q ? iconBtn('arrow-down', '換尾巴方向', () => { ask.q = ask.q % 4 + 1; setText.show(); }, { key: 'q' }) : null), h('div.so-btns', btn('取消', () => setText.end(false)), btn('放好了', () => setText.end(true), { kind: 'main' })));
    if (!ready || !can()) return null;
    const b = BRUSH[T.tool], canUndo = !!sheet.undoable(me), s = b ? clamp(6 + sizeOf(T.tool) / b.max * 20, 6, 26) : 0;
    return h('div.dr-bar', { key: 'bar' },
      pop === 'size' && b ? h('div.dr-pop', { key: 'pop' }, h('canvas.dr-sample', { key: 'smp', ref: (el) => requestAnimationFrame(() => el.isConnected && sample(el, { b: T.tool === 'eraser' ? 'ink' : T.tool, c: T.tool === 'eraser' ? '#a7b3c0' : T.c, w: Math.max(1.5, sizeOf(T.tool) * V.k), o: opOf(T.tool) })) }),
        h('div.dr-row.wide', { key: 'w' }, h('span.lab', '粗細'), range(Math.sqrt(sizeOf(T.tool) / b.max) * 100, (n) => { T.size[T.tool] = Math.max(b.min, Math.round((n / 100) ** 2 * b.max * 10) / 10); remember(); paintDock(); }, { min: Math.ceil(Math.sqrt(b.min / b.max) * 100), max: 100, label: '粗細' }), h('output', String(Math.round(sizeOf(T.tool))))),
        T.tool !== 'eraser' && h('div.dr-row.wide', { key: 'o' }, h('span.lab', '濃度'), range(opOf(T.tool) * 100, (n) => { T.op[T.tool] = n / 100; remember(); paintDock(); }, { min: 10, max: 100, step: 5, label: '濃度' }), h('output', Math.round(opOf(T.tool) * 100) + '%'))) : null,
      pop === 'color' ? h('div.dr-pop', { key: 'pop2' }, h('div.dr-inks', INKS.map((c) => dot(c))), (now().data.pal || []).length ? [h('small', '這張紙的色票'), h('div.dr-inks', now().data.pal.map((c) => dot(c)))] : null,
        h('div.dr-acts', h('label.so-btn.sm', { key: 'own' }, icon('palette'), h('span', '自訂'), h('input', { type: 'color', value: T.c, 'aria-label': '自訂顏色', oninput: (e) => { T.c = e.currentTarget.value.toLowerCase(); remember(); paintDock(); } })), btn('吸色', () => { pop = ''; mode = 'sip'; paintDock(); }, { small: true, icon: 'pipette', key: 'sip' }), btn('存色票', () => { const pal = [T.c, ...(now().data.pal || []).filter((c) => c !== T.c)].slice(0, 12); app.store.save(id, { data: { pal } }, { force: true }).catch((e) => app.stage.fail(e)); }, { small: true, icon: 'plus', key: 'pal' }))) : null,
      h('div.dr-row', { key: 'r1' }, h('button.dr-now', { 'aria-label': '顏色', 'aria-expanded': pop === 'color', style: { '--c': T.c }, onclick: () => { pop = pop === 'color' ? '' : 'color'; paintDock(); } }, h('i')),
        h('button.dr-size', { 'aria-label': '粗細', disabled: !b, 'aria-expanded': pop === 'size', onclick: () => { pop = pop === 'size' ? '' : 'size'; paintDock(); } }, h('i', { style: { width: s + 'px', height: s + 'px' } })), h('div.dr-line', shades().map((c) => dot(c))),
        h('div.dr-back', iconBtn('undo', '復原', undo, { disabled: !canUndo }), iconBtn('redo', '重做', again, { disabled: !redo.length }))),
      h('div.dr-tools', { key: 'r2', role: 'radiogroup', 'aria-label': '工具' }, TOOLS.map(([k, n, g]) => h('button', { key: k, role: 'radio', 'aria-checked': T.tool === k, onclick: () => pickTool(k) }, icon(g), h('span', n)))));
  }
  let paintDock = () => {};

  // ---------- 吸色 ----------
  room.addEventListener('click', (e) => { if (mode !== 'sip') return; const [x, y] = toPaper(e); mode = 'draw'; if (x >= 0 && y >= 0 && x < W && y < H) { const c = easel.flat({ paper: paper(), frame: frame(), hide: [...hide] }), d = c.getContext('2d').getImageData(x | 0, y | 0, 1, 1).data; c.width = 1; pickColor('#' + [d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, '0')).join('')); } paintDock(); });

  // ---------- 看誰畫的 ----------
  let whom = 'all', whoTurn = 0;
  async function showWho(sel) {
    whom = sel; mode = 'who'; const turn = ++whoTurn; if (tint.width !== W) { tint.width = W; tint.height = H; } const g = tint.getContext('2d'), tmp = document.createElement('canvas'), sc = document.createElement('canvas'); tmp.width = sc.width = W; tmp.height = sc.height = H; const k = tmp.getContext('2d'); let t = performance.now(); g.clearRect(0, 0, W, H); tint.hidden = false; stack.classList.add('faint'); paintDock();
    for (const l of [0, 1, 2]) { k.clearRect(0, 0, W, H); for (const o of sheet.shown(l)) { const rub = o.k === 's' && o.b === 'eraser'; if (rub || sel === 'all' || o.author === sel) apply(k, o, sc, !rub && sel === 'all' && o.k !== 't' ? colorOf(o.author) : null); if (performance.now() - t > 14) { await new Promise((r) => setTimeout(r)); t = performance.now(); if (turn !== whoTurn) return; } } if (turn !== whoTurn) return; g.drawImage(tmp, 0, 0); }
    tmp.width = sc.width = 1;
  }
  const endWho = () => { whoTurn++; tint.hidden = true; tint.width = tint.height = 1; stack.classList.remove('faint'); mode = 'draw'; paintDock(); };
  function whoBar() { const who = [...sheet.who()].sort((a, b) => b[1] - a[1]); return h('div.dr-bar', { key: 'who' }, h('div.dr-who', { role: 'radiogroup', 'aria-label': '看誰畫的' }, [['all', null], ...who].map(([p, n]) => h('button', { key: p, role: 'radio', 'aria-checked': whom === p, style: p === 'all' ? null : { '--c': colorOf(p) }, onclick: () => showWho(p) }, p === 'all' ? h('span.all', icon('users')) : avatar(app.room.person(p), 36, { plain: true }), h('b', p === 'all' ? '全部' : p === me ? '我' : name(app.room.nameOf(p))), h('small', p === 'all' ? '分色' : n + ' 筆')))), btn('看完了', endWho, { kind: 'main', block: true })); }

  // ---------- 縮時 ----------
  let play = null;
  function playBar() { return h('div.dr-bar', { key: 'play' }, h('div.dr-playing', iconBtn(play.run ? 'pause' : 'play', play.run ? '暫停' : '播放', () => { if (play.at >= 1) startPlay(); else { play.run = !play.run; if (play.run) loop(); paintDock(); } }), h('div', h('span.so-prog', h('i', { style: { width: play.at * 100 + '%' } })), h('small', play.who ? (play.who === me ? '我' : name(app.room.nameOf(play.who))) : '')), btn('結束', endPlay, { small: true, kind: 'soft' }))); }
  function startPlay() {
    const ops = sheet.shown().sort((a, b) => (a.n || 1e15) - (b.n || 1e15)); if (!ops.length) { app.toast('還沒有筆畫可以播放'); return; }
    const cost = ops.map((o) => (o.k === 's' ? Math.max(12, (o.pts ||= unpackPoints(o.p)).length) : 40)), sum = cost.reduce((a, b) => a + b, 0); cancelAnimationFrame(play?.raf);
    mode = 'play'; for (const L of easel.layers) { L.turn++; L.busy = false; L.g.clearRect(0, 0, W, H); if (L.chk) L.chk.n = 0; } wg.clearRect(0, 0, W, H); play = { ops, cost, sum, i: 0, j: 0, done: 0, run: true, at: 0, rate: sum / clamp(sum / 260, 5, 22) }; paintDock(); loop();
  }
  function loop() {
    let was = performance.now();
    const f = (t) => { if (mode !== 'play' || !play.run || closed) return; let left = Math.min(120, t - was) / 1000 * play.rate; was = t; const end = performance.now() + 24;
      while (left > 0 && play.i < play.ops.length && performance.now() < end) { const o = play.ops[play.i], n = play.cost[play.i], go = Math.min(left, n - play.j); left -= go; play.j += go; play.done += go;
        if (play.who !== o.author) { play.who = o.author; paintDock(); }
        if (play.j >= n) { wg.clearRect(0, 0, W, H); apply(easel.layers[o.l].g, o, easel.scratch); play.i++; play.j = 0; play.from = 0; play.st = {}; }
        else if (o.k === 's' && o.b !== 'eraser' && o.pts.length > 1) { stack.insertBefore(wet, easel.layers[o.l].cv.nextSibling); wet.style.opacity = layered(o) ? o.o : 1; play.from = strokeOn(wg, { ...o, pts: o.pts.slice(0, Math.max(1, Math.round(play.j / n * o.pts.length))) }, play.from || 0, (play.st ||= {})); } }
      play.at = play.done / play.sum; const bar = dock.querySelector('.so-prog > i'); if (bar) bar.style.width = play.at * 100 + '%';
      if (play.i >= play.ops.length) { play.at = 1; play.run = false; paintDock(); return; } play.raf = requestAnimationFrame(f); };
    play.raf = requestAnimationFrame(f);
  }
  const endPlay = () => { cancelAnimationFrame(play?.raf); play = null; mode = 'draw'; wg.clearRect(0, 0, W, H); [0, 1, 2].forEach(rebuild); paintDock(); };

  // ---------- 圖層、參考圖、存檔 ----------
  const see = () => easel.layers.forEach((L, i) => { L.cv.style.visibility = hide.has(i) ? 'hidden' : ''; });
  function layers() {
    const l = app.stage.sheet({ title: '圖層', body: () => list([2, 1, 0].map((i) => { const n = sheet.shown(i).length; return h('div.dr-lay', { key: i, class: T.layer === i && 'on' }, h('button.go', { 'aria-pressed': T.layer === i, onclick: () => { T.layer = i; putWet(); l.redraw(); } }, h('span.th', { style: { background: paper() } }, thumbOf(i)), h('span', h('b', LAYERS[i]), h('small', n ? n + ' 筆' : '空的'))), T.layer === i && icon('check', 'ck'),
      iconBtn(hide.has(i) ? 'eye-off' : 'eye', hide.has(i) ? '顯示' : '隱藏', () => { if (hide.has(i)) hide.delete(i); else hide.add(i); see(); l.redraw(); }, { key: 'eye' }), line.lead && can() && (n > 0 ? iconBtn('trash', '清空這一層', () => clear(i, l), { key: 'del' }) : sheet.shown().length > 0 && h('i.slot', { key: 'slot' }))); })) });
  }
  const thumbOf = (i) => { const c = h('canvas', { width: 88, height: Math.round(88 * Math.min(1.2, H / W)) }), g = c.getContext('2d'), k = Math.min(c.width / W, c.height / H); g.drawImage(easel.layers[i].cv, (c.width - W * k) / 2, (c.height - H * k) / 2, W * k, H * k); return c; };
  async function clear(i, l) { l.close(); if (await app.stage.confirm({ title: '清空「' + LAYERS[i] + '」？', text: '這一層裡每個人畫的都會清掉。清完可以按復原。', ok: '清空', danger: true })) commit({ k: 'c', i: newId(), l: i }); }
  // 參考圖：浮著看，或墊在紙下面描。大家都看得到圖；怎麼擺只影響自己
  let refMode = '', refURL = ''; const refBox = h('div.dr-ref', { hidden: true }, h('img', { alt: '參考圖' }), h('div.b', iconBtn('layers', '墊在下面描', () => setRef('under')), iconBtn('x', '收起來', () => setRef('')))); room.append(refBox);
  const drag = (el) => { let s = null; el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; e.preventDefault(); el.setPointerCapture(e.pointerId); const [x, y] = toRoom(e); s = [x - el.offsetLeft, y - el.offsetTop]; }); el.addEventListener('pointermove', (e) => { if (!s) return; const [x, y] = toRoom(e); el.style.left = clamp(x - s[0], 0, room.clientWidth - el.offsetWidth) + 'px'; el.style.top = clamp(y - s[1], 0, room.clientHeight - el.offsetHeight) + 'px'; }); el.addEventListener('pointerup', () => { s = null; }); el.addEventListener('pointercancel', () => { s = null; }); }; drag(refBox);
  async function setRef(how) { const b = now().data.ref; if (how && b) { try { refURL = await blobURL(b); } catch (e) { app.stage.fail(e); return; } if (closed) return; refBox.querySelector('img').src = refURL; under.src = refURL; } refMode = b ? how : ''; refBox.hidden = refMode !== 'float'; under.classList.toggle('on', refMode === 'under'); }
  async function newRef() { const [p] = await pickPhotos({ multi: false, side: 1200, bytes: 500000 }); if (!p) return; const was = now().data.ref, b = await putBlob(app.room.id, p.data, '參考圖'); await app.store.save(id, { data: { ref: b } }, { force: true }); if (was) dropBlob(was).catch(() => {}); setRef('float'); }
  const refs = (el) => (now().data.ref ? app.stage.menu(el, [{ icon: 'image', label: '浮著看', on: refMode === 'float', run: () => setRef('float') }, { icon: 'layers', label: '墊在下面描', on: refMode === 'under', run: () => setRef('under') }, refMode && { icon: 'x', label: '收起來', run: () => setRef('') }, '-', can() && { icon: 'refresh', label: '換一張', run: app.run(newRef) }, can() && { icon: 'trash', label: '拿掉參考圖', bad: true, run: app.run(async () => { const was = now().data.ref; await app.store.save(id, { data: { ref: null } }, { force: true }); setRef(''); dropBlob(was).catch(() => {}); }) }]) : app.run(newRef)());
  async function out() { const how = await app.stage.choose({ title: '存成圖片', items: [{ id: 'paper', title: '有底色' }, { id: 'clear', title: '透明背景' }] }); if (!how) return; const c = easel.flat({ paper: how === 'paper' ? paper() : null, frame: frame() }), blob = await new Promise((r) => c.toBlob(r, 'image/png')); c.width = 1; if (await keep(blob, (now().title || '畫') + '.png', 'image/png')) app.toast('存好了'); }
  /** 首頁牆上的縮圖：畫的人順手存一張 */
  let thumbBusy = false;
  async function thumb() { if (!dirtyThumb || !ready || !line?.may || mode === 'play' || thumbBusy || locked(app)) return; thumbBusy = true; dirtyThumb = false; try { let s = 360, d = ''; for (; s > 120; s = Math.round(s * .75)) { const c = easel.flat({ paper: paper(), side: s, frame: frame() }); for (const q of [.82, .66, .5]) { d = c.toDataURL('image/jpeg', q); if (d.length < 17000) break; } c.width = 1; if (d.length < 17000) break; } const who = sheet.who(); await app.store.save(id, { data: { thumb: d, by: [...who.keys()].filter(Boolean).slice(0, 12), n: [...who.values()].reduce((a, b) => a + b, 0) } }, { force: true }); } catch { dirtyThumb = true; } finally { thumbBusy = false; } }

  const view = app.push((v) => {
    const sub = () => { const w = here.filter((p) => app.room.map?.has(p)), e = line?.error; return wrong ? '' : e?.code === 'NET' ? '離線・先存在這台' : line?.left > 6 ? '儲存中' : w.length === 1 ? app.room.nameOf(w[0]) + '也在' : w.length ? w.length + ' 人也在' : '只有你'; };
    const head = () => { v.title(now().title || '沒有名字的畫', { sub: ready ? sub() : app.room.title }); };
    v.el.classList.add('dr-view'); v.body.replaceChildren(room, dock); head();
    v.right(iconBtn('layers', '圖層', layers), iconBtn('more', '更多', (e) => { const el = e.currentTarget; app.stage.menu(el, [{ icon: 'eye', label: '看誰畫的', run: () => (sheet.shown().length ? showWho('all') : app.toast('還沒有人畫')) }, { icon: 'play', label: '縮時播放', run: startPlay }, { icon: 'image', label: '參考圖', run: () => refs(el) }, { icon: 'download', label: '存成圖片', run: app.run(out) }, T.pen && { icon: 'pencil', label: '手指也能畫', run: () => { T.pen = false; remember(); } }, '-', { icon: 'send', label: '發到聊天', run: async () => { try { await thumb(); await app.share(now()); } catch (x) { app.stage.fail(x); } } },
      can() && { icon: 'pencil', label: '改名字', run: async () => { const t = await app.stage.ask({ title: '改名字', value: now().title, max: 30 }); if (t) app.store.save(id, { title: t }).then(head, (x) => app.stage.fail(x)); } }, (now().author === me || app.lead) && !locked(app) && { icon: 'trash', label: '刪除這張畫', bad: true, run: async () => { if (await app.stage.confirm({ title: '刪除這張畫？', text: '每個人畫的都會一起刪掉。', ok: '刪除', danger: true })) { try { dirtyThumb = false; await app.store.drop(id); v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => app.store.restore(id).catch((x) => app.stage.fail(x)) } }); } catch (x) { app.stage.fail(x); } } } }]); }));
    const redrawDock = live(dock, () => (wrong ? null : ready && locked(app) ? lockBar(app) : mode === 'sip' ? h('div.dr-bar', { key: 'sip' }, h('p.dr-say', '點一下畫面取色'), btn('取消', () => { mode = 'draw'; paintDock(); }, { block: true })) : dockView())); paintDock = redrawDock; v.on(() => redrawDock.stop());
    const ro = new ResizeObserver(() => fit(true)); ro.observe(room); v.on(() => ro.disconnect()); addEventListener('keydown', key); v.on(() => removeEventListener('keydown', key));
    // 第一張縮圖早一點存：不然別人在牆上看到的是一張白紙，不知道已經有人在畫
    const on = () => line?.retry(); addEventListener('online', on); v.on(() => removeEventListener('online', on)); const tt = setInterval(thumb, 45000), t1 = setInterval(() => { if (okImg(app.store.get(id)?.data.thumb)) clearInterval(t1); else thumb(); }, 4000); v.on(() => { clearInterval(tt); clearInterval(t1); }); v.on(app.store.on(() => { if (!app.store.get(id) && app.store.loaded === true) return; drawPaper(); head(); }));
    const gone = (e) => { if (closed) return; wrong = e; paint(note, null); paintDock(); room.classList.add('off'); room.append(h('div.dr-gone', e?.code === 'LINK_GONE' ? empty({ icon: 'brush', title: '這張畫已經刪掉了' }) : broken(e, e?.code === 'NET' ? () => { v.close(); openDesk(app, id); } : null))); };
    line = new Line(id, sheet, { rows, hear, here: (l) => { here = l; for (const p of [...peers.keys()]) if (!l.includes(p)) { const x = peers.get(p); clearTimeout(x.t); x.tip.remove(); x.cv?.remove(); peers.delete(p); } head(); }, state: head, lost, gone }, { people: () => new Set(app.room.people.map((p) => p.id)) });
    if (okImg(item.data.thumb)) cover.src = item.data.thumb; drawPaper(); (async () => {
      try { await line.open((n) => { part = n * .5; paintNote(); }); if (closed) return; const all = [0, 1, 2].map((l) => sheet.shown(l).length), sum = all[0] + all[1] + all[2] || 1; let base = 0; for (const l of [0, 1, 2]) { await easel.rebuild(l, () => sheet.shown(l), (k) => { part = .5 + (base + k * all[l]) / sum * .5; paintNote(); }); base += all[l]; if (closed) return; } for (const o of sheet.shown()) o.drawn = ++seq; ready = true; cover.remove(); paintNote(); head(); paintDock(); for (const l of [0, 1, 2]) if (sheet.shown(l).some((o) => !o.drawn)) rebuild(l); } catch (e) { gone(e); }
    })();
    // 離開：最後一張縮圖、還沒送出去的筆畫都處理完，再把畫布佔的記憶體還回去
    v.on(async () => { closed = true; cancelAnimationFrame(play?.raf); if (mode !== 'play') await thumb(); await line.leave(); easel.free(); wet.width = top.width = tint.width = 1; for (const p of peers.values()) { clearTimeout(p.t); if (p.cv) p.cv.width = 1; } });
    requestAnimationFrame(() => fit());
  });
  return view;
}

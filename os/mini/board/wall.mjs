// 牆：平移、縮放、點、拖、框選、轉、拉大小。只畫看得到的；別人正在拖的，這邊也看得到它在動。
// 手機：在空的地方或沒選到的東西上滑＝移動牆面；點一下選起來；選起來之後拖它；按住一下也能直接拿起來；兩指縮放。
// 滑鼠：直接拖東西；拖空的地方移動牆面；Shift 加拖＝框選；滾輪捲動，Ctrl 加滾輪縮放。
import { h, svg, paint, icon } from '../../social/kit.mjs';
import { cache } from '../../social/net.mjs';
import { face, size, paper, route, strand, hue, hull, around, say, LEAST } from './pins.mjs';
import { shot, step } from './shots.mjs';
import { composing } from '../table/typing.mjs';

const MIN = .05, MAX = 3.5, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), round = (v) => Math.round(v * 10) / 10, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite'), wide = () => document.documentElement.classList.contains('wos-wide');
const turn = (x, y, r) => { const a = r * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c }; };

/** o：{ app, id, locked(), picked(), tapped(pin), aimed(pin|null), moved(before), insets(), dropped(files|text, at), acts:{…鍵盤用} } */
export function wall(o) {
  const { app, id } = o, s = app.store, mem = cache('board.' + id), sel = new Set(), nodes = new Map(), own = new Map(), down = new Map(), far = new Map();
  let items = [], by = new Map(), order = new Map(), cam = { x: 0, y: 0, z: 1 }, act = null, aim = null, box = false, W = 0, H = 0, raf = 0, tap = { t: 0, x: 0, y: 0 }, no = 0, sent = 0, sending = null, farT = 0, calm = 0, keepT = 0, ready = false, ghosts = [];
  const lay = svg('svg.brd-lines', { width: '1', height: '1', 'aria-hidden': 'true' }), plane = h('div.brd-plane', { 'data-audit': 'off' }, lay), tex = h('i.brd-tex'), over = h('div.brd-over', { 'aria-hidden': 'true' }), map = h('canvas.brd-map', { width: 344, height: 232, 'aria-hidden': 'true' }), pct = h('output');
  const zoomBar = h('div.brd-zoom', h('button.so-ib', { 'aria-label': '縮小', onclick: () => zoomAt(null, cam.z / 1.35, true) }, icon('minus', 18)), pct, h('button.so-ib', { 'aria-label': '放大', onclick: () => zoomAt(null, cam.z * 1.35, true) }, icon('plus', 18)), h('button.so-ib', { 'aria-label': '看整面牆', onclick: () => fit() }, icon('maximize', 18)));
  const el = h('div.brd-wall', { tabindex: '0', role: 'group', onwheel: wheel, onkeydown: keys, onpaste: paste, ondragover: (e) => { if (!o.locked()) e.preventDefault(); }, ondrop: drop, oncontextmenu: (e) => { const q = by.get(e.target.closest('.brd-pin')?.dataset.id); if (act?.touch) e.preventDefault(); else if (q && !q.ghost) { e.preventDefault(); if (!sel.has(q.id)) pick([q.id]); o.menu(q, e); } } }, tex, plane, over, h('div.brd-side', map, zoomBar));
  for (const [t, f] of [['pointerdown', press], ['pointermove', move], ['pointerup', up], ['pointercancel', cancel]]) el.addEventListener(t, f);

  // ---------- 座標 ----------
  const at = (e) => { const r = el.getBoundingClientRect(), k = r.width / el.offsetWidth || 1; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  const inside = (p) => ({ x: (p.x - cam.x) / cam.z, y: (p.y - cam.y) / cam.z });
  /** 一張現在在哪、多大：我正在改的 → 別人正在拖的 → 存著的 */
  function geo(p) { const d = p.data, m = own.get(p.id), f = far.get(p.id), g = { id: p.id, p, t: d.t, x: m?.x ?? (+d.x || 0) + (f?.dx || 0), y: m?.y ?? (+d.y || 0) + (f?.dy || 0), r: m?.r ?? (+d.r || 0), w: m?.w ?? d.w, h: m?.h ?? d.h, s: m?.s ?? d.s }; return Object.assign(g, size(p, g)); }
  const solid = () => items.filter((p) => p.data.t !== 'line'), room = () => ({ t: 0, b: 0, l: 0, r: 0, ...o.insets?.() });

  // ---------- 鏡頭 ----------
  function look() { plane.style.transform = `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.z})`; tex.style.transform = `translate3d(${((cam.x % 240) + 240) % 240 - 240}px, ${((cam.y % 240) + 240) % 240 - 240}px, 0)`; frames(); if (!raf) raf = requestAnimationFrame(() => { raf = 0; cull(); mini(); }); clearTimeout(calm); calm = setTimeout(() => { sharpen(); mem.set({ ...cam, w: W, h: H }); }, 180); paint(pct, Math.round(cam.z * 100) + '%'); }
  function zoomAt(p, z, soft) { p ||= { x: W / 2, y: (H + room().t - room().b) / 2 }; const w = inside(p), k = clamp(z, MIN, MAX), to = { x: p.x - w.x * k, y: p.y - w.y * k, z: k }; if (soft) fly(to); else { cam = to; look(); } }
  let flying = 0; const land = () => { cancelAnimationFrame(flying); flying = 0; };
  function fly(to, ms = 300) { land(); if (still() || !ready) { cam = to; look(); return; } const a = { ...cam }, t0 = performance.now(), go = (t) => { const k = clamp((t - t0) / ms, 0, 1), e = 1 - (1 - k) ** 3, z = a.z * (to.z / a.z) ** e; cam = { x: a.x + (to.x - a.x) * e, y: a.y + (to.y - a.y) * e, z }; if (Math.abs(to.z - a.z) > .001) { const q = (z - a.z) / (to.z - a.z); cam.x = a.x + (to.x - a.x) * q; cam.y = a.y + (to.y - a.y) * q; } look(); if (k < 1) flying = requestAnimationFrame(go); }; flying = requestAnimationFrame(go); }
  /** 放開之後順著滑一小段 */
  function slide(vx, vy) { if (still() || Math.hypot(vx, vy) < .12) return; let last = performance.now(); const go = (t) => { const dt = Math.min(40, t - last); last = t; cam.x += vx * dt; cam.y += vy * dt; const k = .994 ** dt; vx *= k; vy *= k; look(); if (Math.hypot(vx, vy) > .02) flying = requestAnimationFrame(go); }; land(); flying = requestAnimationFrame(go); }
  /** 剛好看到全部（或這幾張） */
  function fit(ids, { soft = true, most = 1.15 } = {}) { const list = (ids ? items.filter((p) => ids.includes(p.id)) : items).filter((p) => p.data.t !== 'line').map(geo), q = around(list), g = room(); if (!q) { fly({ x: W / 2, y: (H + g.t - g.b) / 2, z: 1 }); return; } const w = W - g.l - g.r - 36, hh = H - g.t - g.b - 36, z = clamp(Math.min(w / Math.max(1, q.r - q.l), hh / Math.max(1, q.b - q.t)), MIN, most), to = { x: g.l + 18 + w / 2 - (q.l + q.r) / 2 * z, y: g.t + 18 + hh / 2 - (q.t + q.b) / 2 * z, z }; if (soft) fly(to); else { land(); cam = to; look(); } }

  // ---------- 畫 ----------
  const dots = (p) => (p.marks || []).filter((m) => m.k === 'like').map((m) => Math.max(0, app.room.people.findIndex((x) => x.id === m.p)) % 8);
  function pin(p) {
    const g = geo(p), old = nodes.get(p.id), key = [g.w, g.h, g.s].join(), n = old || { el: h('div.brd-pin', { data: { id: p.id }, 'data-no-press': '', tabindex: '-1' }) };
    if (n.p !== p || n.key !== key) {
      const before = n.p, going = n.el.classList.contains('glide'); paint(n.el, face(p, g, dots(p))); n.el.className = 'brd-pin ' + p.data.t + (p.data.k ? ' lock' : '') + (going ? ' glide' : ''); n.el.setAttribute('role', 'button'); n.el.setAttribute('aria-label', say(p)); for (const [k, v] of Object.entries(paper(p))) n.el.style.setProperty(k, v);
      if (before && !own.has(p.id) && p.editor !== app.me && (before.data.x !== p.data.x || before.data.y !== p.data.y || before.data.w !== p.data.w)) glide(n.el); n.p = p; n.key = key; if (p.data.t === 'photo') photo(n, p, g);
    }
    const f = far.get(p.id); if (f && !n.far) glide(n.el); n.far = !!f; const up = !!f || (own.has(p.id) && act?.k === 'move'); n.el.classList.toggle('held', up);
    place(n.el, g); n.el.style.zIndex = (up ? 6000 : 0) + order.get(p.id); nodes.set(p.id, n); if (n.el.parentNode !== plane) plane.append(n.el); return n;
  }
  function place(n, g) { n.style.width = g.w + 'px'; n.style.height = g.h + 'px'; n.style.transform = `translate3d(${round(g.x - g.w / 2)}px, ${round(g.y - g.h / 2)}px, 0) rotate(${round(g.r || 0)}deg)`; }
  const glide = (n) => { clearTimeout(n.__g); n.classList.add('glide'); n.__g = setTimeout(() => n.classList.remove('glide'), 900); };
  function photo(n, p, g) { const img = n.el.querySelector('img'), k = step(g.w * cam.z * Math.min(2, devicePixelRatio || 1)); if (!img || (n.b === p.data.b && n.k >= k)) return; const b = p.data.b; if (n.b !== b) img.classList.remove('ok'); n.b = b; n.k = k; shot(b, k).then((u) => { if (n.b !== b || n.k !== k) return; img.onload = () => img.classList.add('ok'); img.src = u; }, () => { n.k = -1; n.el.classList.add('lost'); }); }
  const sharpen = () => { for (const n of nodes.values()) if (n.p.data.t === 'photo') photo(n, n.p, geo(n.p)); };
  function seen(g) { const u = hull(g), m = 160 / cam.z, a = inside({ x: 0, y: 0 }), z = inside({ x: W, y: H }); return u.r > a.x - m && u.l < z.x + m && u.b > a.y - m && u.t < z.y + m; }
  function cull() { const live = new Set(); for (const p of items) { if (p.data.t === 'line') continue; if (own.has(p.id) || seen(geo(p))) { live.add(p.id); const n = nodes.get(p.id); if (!n || n.p !== p || n.el.parentNode !== plane) pin(p); } } for (const [k, n] of nodes) if (!live.has(k)) { n.el.remove(); nodes.delete(k); } }
  function threads() {
    const out = []; for (const p of items) { if (p.data.t !== 'line') continue; const a = by.get(p.data.a), b = by.get(p.data.b); if (!a || !b) continue; const g = route(p.data.s, geo(a), geo(b), p.title); if (!g) continue;
      out.push(svg('g', { key: p.id, class: [p.data.s === 'arrow' ? 'arrow' : 'thread', sel.has(p.id) && 'on'], style: { color: hue(p) }, 'data-line': p.id }, strand(p, g, svg('path.hit', { d: g.d, 'stroke-width': Math.max(18, 26 / cam.z) })))); }
    paint(lay, out);
  }
  /** 選起來的框和把手：畫在螢幕座標上，縮放時粗細不變 */
  function frames() {
    const out = []; for (const k of sel) { const p = by.get(k); if (!p || p.data.t === 'line') continue; const g = geo(p), w = g.w * cam.z, hh = g.h * cam.z, one = sel.size === 1 && !o.locked() && !p.data.k && act?.k !== 'move';
      out.push(h('div.brd-sel', { key: k, class: p.data.k && 'lock', style: { width: w + 8 + 'px', height: hh + 8 + 'px', transform: `translate3d(${cam.x + g.x * cam.z - w / 2 - 4}px, ${cam.y + g.y * cam.z - hh / 2 - 4}px, 0) rotate(${g.r || 0}deg)` } }, one && h('i.turn', { data: { h: 'turn' } }), one && h('i.size', { data: { h: 'size' } }), p.data.k ? h('i.k', icon('lock', { style: { '--i': '13px' } })) : null)); }
    const told = new Set(); for (const [k, f] of far) { if (told.has(f.who) || !by.has(k)) continue; told.add(f.who); const g = geo(by.get(k)); out.push(h('span.brd-who', { key: 'w' + f.who, 'data-no-hans': '', style: { transform: `translate3d(${cam.x + (g.x - g.w / 2) * cam.z}px, ${cam.y + (g.y + g.h / 2) * cam.z + 6}px, 0)` } }, app.room.nameOf(f.who))); }
    if (act?.k === 'box' && act.p) { const a = act.p0, b = act.p; out.push(h('div.brd-lasso', { key: 'box', style: { left: Math.min(a.x, b.x) + 'px', top: Math.min(a.y, b.y) + 'px', width: Math.abs(a.x - b.x) + 'px', height: Math.abs(a.y - b.y) + 'px' } })); }
    paint(over, out);
  }
  /** 小地圖：整面牆縮成一張，現在看的是哪一塊 */
  function mini() {
    const list = solid().map(geo), a = inside({ x: 0, y: 0 }), z = inside({ x: W, y: H }), q = around(list); map.hidden = !wide() || !q || (q.l > a.x && q.r < z.x && q.t > a.y && q.b < z.y); if (map.hidden) return;   // 全部都看得到的時候不用地圖
    const g = map.getContext('2d'), L = Math.min(q.l, a.x), R = Math.max(q.r, z.x), T = Math.min(q.t, a.y), B = Math.max(q.b, z.y), k = Math.min(332 / (R - L), 220 / (B - T)), ox = (344 - (R - L) * k) / 2 - L * k, oy = (232 - (B - T) * k) / 2 - T * k; map.__k = { k, ox, oy }; g.clearRect(0, 0, 344, 232);
    const cs = getComputedStyle(el); for (const b of list) { g.save(); g.translate(b.x * k + ox, b.y * k + oy); g.rotate((b.r || 0) * Math.PI / 180); g.fillStyle = b.t === 'photo' ? b.p.data.a || '#98A2AE' : b.t === 'color' ? b.p.data.c : b.t === 'note' ? paper(b.p)['--pc'] : b.t === 'link' ? '#EEF1F4' : cs.color; g.globalAlpha = b.t === 'text' ? .5 : 1; g.fillRect(-b.w * k / 2, -(b.t === 'text' ? b.h * .3 : b.h) * k / 2, b.w * k, (b.t === 'text' ? b.h * .3 : b.h) * k); g.restore(); }   // lint-ok 內容美術：照片還沒讀到時的灰
    g.strokeStyle = cs.color; g.lineWidth = 2.5; g.strokeRect(a.x * k + ox, a.y * k + oy, (z.x - a.x) * k, (z.y - a.y) * k);
  }
  map.addEventListener('pointerdown', (e) => { e.stopPropagation(); const go = (ev) => { const r = map.getBoundingClientRect(), m = map.__k; if (!m) return; const x = ((ev.clientX - r.left) / r.width * 344 - m.ox) / m.k, y = ((ev.clientY - r.top) / r.height * 232 - m.oy) / m.k; land(); cam = { ...cam, x: W / 2 - x * cam.z, y: H / 2 - y * cam.z }; look(); }; try { map.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } go(e); map.onpointermove = go; map.onpointerup = map.onpointercancel = () => { map.onpointermove = null; }; });
  zoomBar.addEventListener('pointerdown', (e) => e.stopPropagation());

  /** 別人正在拖：他每 0.4 秒說一次「這幾張移了多少」。放開之後存進來的位置一到，就不用再加 */
  const drags = new Map();
  function others() {
    far.clear(); clearTimeout(farT); const now = s.now(); let soon = 0;
    for (const [k, l] of Object.entries(s.get(id)?.data || {})) { if (!k.startsWith('live:') || !l) continue; const who = k.slice(5); if (who === app.me || now - l.at > 4000) continue; soon = Math.max(soon, l.at + 4100 - now); let d = drags.get(who); if (d?.n !== l.n) { d = { n: l.n, from: new Map(l.ids.map((i) => [i, by.get(i)?.data])) }; drags.set(who, d); } for (const i of l.ids) { const a = d.from.get(i), b = by.get(i)?.data; if (a && b && a.x === b.x && a.y === b.y && !own.has(i)) far.set(i, { dx: l.dx, dy: l.dy, who }); } }
    if (soon) farT = setTimeout(draw, soon);
  }
  function tell(dx, dy, ids) {
    if (ids.length > 40 || (app.room.others || []).length === 0) return; const now = performance.now(); if (sending || now - sent < 400) return; sent = now; sending = s.save(id, { data: { ['live:' + app.me]: { n: no, ids, dx: round(dx), dy: round(dy), at: s.now() } } }, { force: true }).catch(() => {}).finally(() => { sending = null; });
  }
  const hush = async () => { await sending; if (s.get(id)?.data['live:' + app.me]) s.save(id, { data: { ['live:' + app.me]: null } }, { force: true }).catch(() => {}); };

  function draw() {
    const all = s.list('pin', { parent: id }); items = ghosts.length ? [...all, ...ghosts] : all; by = new Map(items.map((p) => [p.id, p])); order = new Map(items.map((p, i) => [p.id, i + 1])); for (const k of [...sel]) if (!by.has(k)) { sel.delete(k); o.picked(); }
    for (const [k, m] of own) { const d = by.get(k)?.data; if (!d || (!act && !by.get(k).busy && Object.keys(m).every((x) => m[x] === (d[x] ?? (x === 'r' ? 0 : undefined))))) own.delete(k); } others();
    for (const p of items) if (nodes.has(p.id)) pin(p); cull(); threads(); frames(); mini(); el.setAttribute('aria-label', '參考牆，' + solid().length + ' 張。用讀屏或鍵盤整理的話，選單裡有清單可以看。');
  }
  const measure = () => { const w = el.offsetWidth, hh = el.offsetHeight; if (!w || (w === W && hh === H)) return; const first = !W, cx = first ? 0 : (W / 2 - cam.x) / cam.z, cy = first ? 0 : (H / 2 - cam.y) / cam.z; W = w; H = hh; if (first) { const old = mem.get(); if (old?.z) cam = { x: old.x + (W - (old.w || W)) / 2, y: old.y + (H - (old.h || H)) / 2, z: old.z }; if (!old?.z || !solid().some((p) => seen(geo(p)))) fit(null, { soft: false }); else look(); ready = true; } else { cam.x = W / 2 - cx * cam.z; cam.y = H / 2 - cy * cam.z; look(); } };
  const eye = new ResizeObserver(measure); eye.observe(el); const hues = new MutationObserver(() => requestAnimationFrame(mini)); hues.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-wos-tone'] });   // 換色調：小地圖是畫的，要重畫

  // ---------- 手指和滑鼠 ----------
  function press(e) {
    if (e.button > 1 || e.target.closest('button')) return; land(); const p = at(e); down.set(e.pointerId, p); try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
    if (down.size === 2) { clearTimeout(act?.hold); if (act?.k === 'move' || act?.k === 'size' || act?.k === 'turn') finish(false); const [a, b] = [...down.values()]; act = { k: 'pinch', d: dist(a, b), m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; frames(); return; } if (down.size > 2) return;
    const hit = e.target.closest('.brd-pin'), grip = e.target.closest('[data-h]')?.dataset.h, line = e.target.closest('[data-line]')?.dataset.line, q = by.get(hit?.dataset.id || line) || null;
    act = { k: 'tap', id: e.pointerId, p0: p, p, pin: q, touch: e.pointerType !== 'mouse', add: e.shiftKey || e.metaKey || e.ctrlKey, t: performance.now(), v: [], cam: { ...cam } }; if (e.button === 1) { act.k = 'pan'; return; }
    if (grip) { const one = by.get([...sel][0]), g = geo(one); act.k = grip; act.pin = one; act.g = g; own.set(one.id, bare(g)); return; }
    if (act.touch && q && movable(q) && !sel.has(q.id) && !aim) act.hold = setTimeout(() => { if (act?.k === 'tap') { navigator.vibrate?.(8); lift(); } }, 260);
  }
  const movable = (p) => p && p.data.t !== 'line' && !p.data.k && !o.locked() && !p.ghost, bare = (g) => ({ x: g.x, y: g.y, r: g.r || 0, w: g.w, ...(g.t === 'note' && { h: g.h }), ...(g.t === 'text' && { s: g.s || 32 }) });
  function lift() { if (!sel.has(act.pin.id)) pick(act.add ? [...sel, act.pin.id] : [act.pin.id]); act.k = 'move'; no = Date.now() % 1e6; act.from = new Map([...sel].map((k) => by.get(k)).filter(movable).map((p) => [p.id, bare(geo(p))])); for (const [k, g] of act.from) own.set(k, { ...g }); act.edge = requestAnimationFrame(push); moveTo(act.p); frames(); }
  function moveTo(p) { const a = act, dx = (p.x - a.p0.x - (cam.x - a.cam.x)) / cam.z, dy = (p.y - a.p0.y - (cam.y - a.cam.y)) / cam.z; for (const [k, g] of a.from) { const m = own.get(k); m.x = round(g.x + dx); m.y = round(g.y + dy); pin(by.get(k)); } threads(); frames(); tell(dx, dy, [...a.from.keys()]); }
  /** 拿著東西靠近邊緣：牆自己往那邊走 */
  function push() { if (act?.k !== 'move') return; const p = act.p, g = room(), d = (v, a, b) => (v < a + 34 ? 1 : v > b - 34 ? -1 : 0), x = d(p.x, g.l, W - g.r), y = d(p.y, g.t, H - g.b); if (x || y) { cam.x += x * 7; cam.y += y * 7; look(); moveTo(p); } act.edge = requestAnimationFrame(push); }
  function move(e) {
    if (!down.has(e.pointerId)) return; const p = at(e); down.set(e.pointerId, p); if (!act) return;
    if (act.k === 'pinch') { const [a, b] = [...down.values()]; if (!b) return; const d = dist(a, b), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; cam.x += m.x - act.m.x; cam.y += m.y - act.m.y; if (act.d > 12) zoomAt(m, cam.z * d / act.d); else look(); act.d = d; act.m = m; return; }
    if (act.id !== e.pointerId) return; const last = act.p; act.p = p; act.v.push([performance.now(), p.x - last.x, p.y - last.y]); if (act.v.length > 6) act.v.shift();
    if (act.k === 'tap' && dist(p, act.p0) > (act.touch ? 8 : 4)) { clearTimeout(act.hold); if (!act.pin && (box || (act.add && !act.touch))) act.k = 'box'; else if (movable(act.pin) && !aim && (!act.touch || sel.has(act.pin.id))) lift(); else act.k = 'pan'; }
    if (act.k === 'pan') { cam.x = act.cam.x + p.x - act.p0.x; cam.y = act.cam.y + p.y - act.p0.y; el.classList.add('pan'); look(); } else if (act.k === 'move') moveTo(p); else if (act.k === 'box') frames(); else if (act.k === 'size') stretch(inside(p)); else if (act.k === 'turn') spin(inside(p), e.shiftKey);
  }
  function stretch(q) {   // 左上角不動，右下角跟著手
    const g = act.g, c = turn(-g.w / 2, -g.h / 2, g.r), o0 = { x: g.x + c.x, y: g.y + c.y }, v = turn(q.x - o0.x, q.y - o0.y, -g.r), low = LEAST[g.t] || 40, m = own.get(g.id); if (g.t === 'note') { m.w = Math.round(clamp(v.x, low, 1200)); m.h = Math.round(clamp(v.y, 64, 1200)); } else { const k = clamp(Math.max(v.x / g.w, v.y / g.h), low / g.w, 2400 / g.w); m.w = Math.round(g.w * k); if (g.t === 'text') m.s = round(clamp((g.s || 32) * k, 12, 260)); }
    const z = size(act.pin, m), d = turn(z.w / 2, z.h / 2, g.r); m.x = round(o0.x + d.x); m.y = round(o0.y + d.y); pin(act.pin); threads(); frames();
  }
  function spin(q, exact) { const g = act.g; let r = Math.atan2(q.y - g.y, q.x - g.x) * 180 / Math.PI + 90; r = ((r + 180) % 360 + 360) % 360 - 180; r = exact ? Math.round(r / 15) * 15 : [0, 90, -90, 180, -180].find((k) => Math.abs(r - k) < 3) ?? r; own.get(g.id).r = round(r); pin(act.pin); threads(); frames(); }
  function up(e) {
    if (!down.delete(e.pointerId)) return; if (act?.k === 'pinch') { act = null; if (down.size === 1) { const [[pid, p]] = down; act = { k: 'pan', id: pid, p0: p, p, v: [], cam: { ...cam }, touch: true }; } return; } if (!act || act.id !== e.pointerId) return; clearTimeout(act.hold); const a = act;
    if (a.k === 'tap') { act = null; poke(a); return; } if (a.k === 'pan') { act = null; el.classList.remove('pan'); const now = performance.now(), v = a.v.filter(([t]) => now - t < 90), t = v.length > 1 ? now - v[0][0] : 0; if (a.touch && t > 8) slide(v.reduce((n, x) => n + x[1], 0) / t, v.reduce((n, x) => n + x[2], 0) / t); return; }
    if (a.k === 'box') { act = null; const p = inside({ x: Math.min(a.p0.x, a.p.x), y: Math.min(a.p0.y, a.p.y) }), q = inside({ x: Math.max(a.p0.x, a.p.x), y: Math.max(a.p0.y, a.p.y) }); pick([...new Set([...(a.add || box ? sel : []), ...solid().filter((x) => { const u = hull(geo(x)); return u.r > p.x && u.l < q.x && u.b > p.y && u.t < q.y; }).map((x) => x.id)])]); return; } finish(true);
  }
  function cancel(e) { down.delete(e.pointerId); clearTimeout(act?.hold); if (act && act.k !== 'pinch' && act.id === e.pointerId) { if (act.from || act.g) finish(false); act = null; el.classList.remove('pan'); frames(); } else if (!down.size) act = null; }
  /** 放開：算出改了什麼，交給外面存（這樣復原也在同一個地方） */
  function finish(keep) {
    const a = act; act = null; cancelAnimationFrame(a.edge); const was = a.from || new Map([[a.g.id, bare(a.g)]]), list = []; for (const [k, g] of was) { const m = own.get(k); if (!keep || !m || JSON.stringify(m) === JSON.stringify(g)) own.delete(k); else list.push([k, g, { ...m }]); }
    if (list.length) o.moved(list, false, !!a.from && list.some(([k]) => buried(k, was))); draw(); if (a.from) hush();
  }
  /** 放下來的時候，是不是有別張蓋在它上面 */
  const buried = (k, mine) => { const u = hull(geo(by.get(k))); return solid().some((p) => { if (mine.has(p.id) || order.get(p.id) < order.get(k)) return false; const v = hull(geo(p)); return Math.min(u.r, v.r) - Math.max(u.l, v.l) > 6 && Math.min(u.b, v.b) - Math.max(u.t, v.t) > 6; }); };
  function poke(a) {
    const p = a.pin; if (aim) { const f = aim; if (p && p.id !== f && p.data.t !== 'line') { aim = null; el.classList.remove('aim'); o.aimed(f, p); } else if (!p) { aim = null; el.classList.remove('aim'); o.aimed(f, null); } return; }
    if (p) { if (p.ghost) return; if (box || a.add) pick(sel.has(p.id) ? [...sel].filter((k) => k !== p.id) : [...sel, p.id]); else if (sel.size === 1 && sel.has(p.id)) o.tapped(p); else pick([p.id]); tap.t = 0; return; }
    const now = performance.now(), twice = now - tap.t < 320 && dist(tap, a.p) < 28; tap = { t: twice ? 0 : now, ...a.p }; if (twice) { if (cam.z < .92) zoomAt(a.p, 1, true); else fit(); return; } if (sel.size) pick([]); el.focus({ preventScroll: true });
  }
  function wheel(e) { if (e.target.closest('.brd-side')) return; e.preventDefault(); land(); const u = e.deltaMode ? 18 : 1; if (e.ctrlKey || e.metaKey) zoomAt(at(e), cam.z * Math.exp(-clamp(e.deltaY * u, -60, 60) * .011)); else { cam.x -= (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * u; cam.y -= (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * u; look(); } }
  function keys(e) {
    if (composing(e) || e.target.closest('button,input,textarea')) return; const K = e.key, cmd = e.ctrlKey || e.metaKey, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[K], ids = [...sel].map((k) => by.get(k)).filter(movable);
    if (d && ids.length) { const n = e.shiftKey ? 24 : 4, list = ids.map((p) => { const g = bare(geo(p)); return [p.id, g, { ...g, x: g.x + d[0] * n, y: g.y + d[1] * n }]; }); for (const [k, , m] of list) own.set(k, m); draw(); o.moved(list, true); } else if (d) { land(); cam.x -= d[0] * 60; cam.y -= d[1] * 60; look(); } else if (K === '+' || K === '=') zoomAt(null, cam.z * 1.25, true); else if (K === '-') zoomAt(null, cam.z / 1.25, true); else if (K === '0') fit();
    else if (K === 'Tab' && solid().length) { const list = solid(), i = list.findIndex((p) => sel.has(p.id)), n = i + (e.shiftKey ? -1 : 1); if (n < 0 || n >= list.length) return; pick([list[n].id]); if (!seen(geo(list[n])) || cam.z < .3) fit([list[n].id], { most: 1 }); } else if (K === 'Escape') { if (!sel.size && !aim) return; if (aim) { const f = aim; aim = null; el.classList.remove('aim'); o.aimed(f, null); } else pick([]); } else if ((K === 'Enter' || K === ' ') && sel.size === 1) o.tapped(by.get([...sel][0])); else if (cmd && K.toLowerCase() === 'a') pick(solid().map((p) => p.id)); else if (!o.key(e)) return; e.preventDefault(); e.stopPropagation();
  }
  function paste(e) { if (o.locked() || e.target.closest('input,textarea')) return; const fs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/')), t = e.clipboardData?.getData('text/plain')?.trim(); if (!fs.length && !t) return; e.preventDefault(); o.dropped(fs.length ? fs : t, middle()); }
  function drop(e) { if (o.locked()) return; e.preventDefault(); const fs = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/')), t = (e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '').trim(); if (fs.length || t) o.dropped(fs.length ? fs : t, inside(at(e))); }

  function pick(ids) { const a = [...sel].join(), b = ids.join(); if (a === b) return; sel.clear(); for (const k of ids) if (by.has(k)) sel.add(k); threads(); frames(); o.picked(); }
  const middle = () => { const g = room(); return inside({ x: (W + g.l - g.r) / 2, y: (H + g.t - g.b) / 2 }); };
  return {
    el, draw, fit, pick, geo, sel, middle, inside, at, own, zoomAt, get cam() { return cam; }, get items() { return items; }, get(k) { return by.get(k); },
    /** 還在上傳的照片先顯示這台手機上的那一份 */
    ghost(list) { ghosts = list; draw(); for (const p of list) { const m = nodes.get(p.id)?.el.querySelector('img'); if (m) { m.src = p.url; m.classList.add('ok'); } } },
    aim(k) { aim = k; el.classList.toggle('aim', !!k); }, get box() { return box; }, set box(v) { box = v; el.classList.toggle('boxing', v); },
    /** 找一塊空的地方：從畫面中間往外一圈一圈找 */
    spot(w, hh, near) { const c = near || middle(), list = solid().filter((p) => p.data.t !== 'text').map(geo).map(hull), free = (x, y) => !list.some((u) => x + w / 2 > u.l + 8 && x - w / 2 < u.r - 8 && y + hh / 2 > u.t + 8 && y - hh / 2 < u.b - 8); for (let r = 0; r < 14; r++) for (let i = 0; i < (r ? r * 6 : 1); i++) { const t = i / Math.max(1, r * 6) * Math.PI * 2 + r, x = c.x + Math.cos(t) * r * 62, y = c.y + Math.sin(t) * r * 62; if (free(x, y)) return { x: Math.round(x), y: Math.round(y) }; } return { x: Math.round(c.x + (no++ % 5) * 14), y: Math.round(c.y + (no % 7) * 12) }; },
    /** 剛貼上去的：看不到的話鏡頭過去，然後選起來 */
    show(ids) { draw(); const list = ids.map((k) => by.get(k)).filter(Boolean), a = inside({ x: 0, y: room().t }), z = inside({ x: W, y: H - room().b }); if (list.some((p) => { if (p.data.t === 'line') return false; const u = hull(geo(p)); return u.l < a.x || u.r > z.x || u.t < a.y || u.b > z.y; })) fit(ids, { most: cam.z }); pick(ids); },
    /** 整理的時候：先滑到新的位置，再慢慢存 */
    slideTo(m) { for (const [k, g] of m) { own.set(k, { ...bare(geo(by.get(k))), ...g }); const n = nodes.get(k); if (n) glide(n.el); } draw(); },
    stop() { land(); eye.disconnect(); hues.disconnect(); clearTimeout(farT); clearTimeout(calm); clearTimeout(keepT); cancelAnimationFrame(raf); cancelAnimationFrame(act?.edge); if (W) mem.set({ ...cam, w: W, h: H }); }
  };
}

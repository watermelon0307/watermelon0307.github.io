// PDF 的紙面：只畫看得到的那幾頁；縮放時先把舊的圖拉大，停下來再畫清楚的。
// 不管介面，只回報「看到哪裡」「點到哪裡」。
import { drawMarks } from './marks.mjs';
const NS = 'http://www.w3.org/2000/svg', MIN = .2, MAX = 8, GAP = 12, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), div = (c) => Object.assign(document.createElement('div'), { className: c }), svg = (c) => { const e = document.createElementNS(NS, 'svg'); e.setAttribute('class', c); return e; };

/** first：第一頁的 viewport（scale 1）；start：{ page, v }；zoom：'auto' | 'width' | 'page' | 數字 */
export function createStage(root, { lib, doc, first, start = {}, zoom = 'auto', two = false, onMove, onTap, onPage, onZoom }) {
  const count = doc.numPages, inner = div('pf-in'), sizes = new Array(count).fill(null), boxes = [], live = new Map(), coarse = matchMedia('(pointer: coarse)').matches, CAP = coarse ? 7e6 : 14e6;
  let scale = 1, mode = typeof zoom === 'number' ? 'free' : zoom, spread = two, rows = [], rowOf = [], cur = 0, dead = false, busy = null, zooming = false, idle = 0, raf = 0, marks = new Map(), finds = new Map(), flash = null, on = null, drafts = new Map(), grab = null; if (mode === 'free') scale = zoom;
  root.replaceChildren(inner); sizes[0] = { w: first.width, h: first.height }; const size = (i) => sizes[i] || sizes[0];

  // ── 排版 ──
  function layout() {
    const W = root.clientWidth, H = root.clientHeight, pad = W < 600 ? 10 : 24; rows = []; if (spread && count > 1) { rows.push([0]); for (let i = 1; i < count; i += 2) rows.push(i + 1 < count ? [i, i + 1] : [i]); } else for (let i = 0; i < count; i++) rows.push([i]);
    rows.forEach((r, k) => r.forEach((i) => { rowOf[i] = k; }));
    if (mode !== 'free') { const s = size(cur), w = spread ? s.w * 2 : s.w, fw = (W - pad * 2 - (spread ? GAP : 0)) / w, fh = (H - 24) / s.h; scale = clamp(mode === 'page' ? Math.min(fw, fh) : mode === 'width' ? fw : Math.min(fw, 1.5), MIN, MAX); }
    let y = Number(root.dataset.top || 0) + 12, wide = W; for (const r of rows) { const h = Math.max(...r.map((i) => size(i).h)) * scale, w = r.reduce((s, i) => s + size(i).w * scale, 0) + (r.length - 1) * GAP; let x = Math.max(pad, (W - w) / 2); wide = Math.max(wide, w + pad * 2); for (const i of r) { const s = size(i); boxes[i] = { x, y: y + (h - s.h * scale) / 2, w: s.w * scale, h: s.h * scale }; x += s.w * scale + GAP; } y += h + GAP; }
    inner.style.width = (wide > W ? wide : W) + 'px'; inner.style.height = y + Number(root.dataset.bottom || 0) + 'px'; for (const n of live.values()) place(n);
  }
  const place = (n) => { const b = boxes[n.i]; Object.assign(n.el.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }); n.el.style.setProperty('--total-scale-factor', scale); };
  function pageAt(Y, X) { let a = 0, z = rows.length - 1; while (a < z) { const m = (a + z) >> 1, b = boxes[rows[m][0]]; if (b.y + b.h + GAP < Y) a = m + 1; else z = m; } const r = rows[a]; return r.length > 1 && X > boxes[r[1]].x - GAP / 2 ? r[1] : r[0]; }
  // 縮放、換尺寸時，手指底下（或畫面最上面）的那一點要留在原地
  const anchorAt = (cx, cy) => { const X = root.scrollLeft + cx, Y = root.scrollTop + cy, i = pageAt(Y, X), b = boxes[i]; return { i, u: (X - b.x) / b.w, v: (Y - b.y) / b.h }; }, settle = (a, cx, cy) => { const b = boxes[a.i]; root.scrollLeft = b.x + a.u * b.w - cx; root.scrollTop = b.y + a.v * b.h - cy; };
  function relayout() { const a = boxes.length ? anchorAt(root.clientWidth / 2, 40) : null; layout(); if (a) settle(a, root.clientWidth / 2, 40); look(); }
  let resize = 0; function setSize(i, v) { const s = sizes[i]; if (s && s.w === v.width && s.h === v.height) return; const same = size(i).w === v.width && size(i).h === v.height; sizes[i] = { w: v.width, h: v.height }; if (!same && !resize) resize = setTimeout(() => { resize = 0; if (!dead) relayout(); }, 60); }
  // 大多數檔案每頁一樣大，先照第一頁排好就能看；其他頁的大小在後面慢慢對
  async function measure() { for (let i = 1; i < count && !dead; i++) { if (!sizes[i]) try { setSize(i, (await doc.getPage(i + 1)).getViewport({ scale: 1 })); } catch { /* 壞掉的頁照第一頁的大小 */ } if (i % 40 === 0) await new Promise((ok) => setTimeout(ok, 30)); } }

  // ── 看得到哪幾頁 ──
  function look() {
    const T = root.scrollTop, H = root.clientHeight, B = T + H, a = rowOf[pageAt(T, 0)], z = rowOf[pageAt(B, 0)], keep = new Set(), over = zooming ? 0 : 1;
    for (let k = Math.max(0, a - over); k <= Math.min(rows.length - 1, z + over); k++) for (const i of rows[k]) { keep.add(i); if (!live.has(i)) make(i); live.get(i).seen = k >= a && k <= z; }
    for (const [i, n] of live) if (!keep.has(i)) drop(n); report(); pump();
  }
  function report(user = true) {
    const T = root.scrollTop, H = root.clientHeight, i = pageAt(T + H * .4, root.scrollLeft + root.clientWidth / 2), t = pageAt(T + 2, root.scrollLeft + root.clientWidth / 2), b = boxes[t], end = T + H >= inner.offsetHeight - 24; cur = i;
    onMove?.({ page: end ? count : i + 1, place: { page: t + 1, v: Math.round(clamp((T - b.y) / b.h, 0, 1) * 1000) / 1000 }, pct: end ? 1 : clamp((T + H * .4) / inner.offsetHeight, 0, .999), end, scale, mode, user });
  }
  function make(i) {
    const n = { i, n: i + 1, el: div('pf-p'), paper: div('pf-paper'), under: svg('pf-u'), over: svg('pf-m'), text: div('pf-t'), links: div('pf-l') }; n.el.dataset.p = n.n; n.el.setAttribute('role', 'group'); n.el.setAttribute('aria-label', `第 ${n.n} 頁`); n.paper.append(n.under, n.over); n.el.append(n.paper, n.text, n.links); live.set(i, n); place(n); inner.append(n.el);
    doc.getPage(n.n).then((page) => { if (live.get(i) !== n) return; n.page = page; n.v = page.getViewport({ scale: 1 }); for (const s of [n.under, n.over]) { s.setAttribute('viewBox', `0 0 ${n.v.width} ${n.v.height}`); s.setAttribute('preserveAspectRatio', 'none'); } setSize(i, n.v); draw(n); onPage?.(n); pump(); }).catch(() => fail(n));
    return n;
  }
  const fail = (n) => { n.bad = true; if (!n.canvas) n.el.dataset.bad = '這一頁讀不出來'; };
  function drop(n) { live.delete(n.i); n.job?.cancel(); n.tl?.cancel?.(); for (const c of [n.canvas, n.sharp]) if (c) c.width = 0; n.el.remove(); }

  // ── 畫 ──
  const ratio = () => Math.min(3, devicePixelRatio || 1), limit = (n) => Math.min(scale * ratio(), Math.sqrt(CAP / (n.v.width * n.v.height))), stale = (n) => !n.canvas || Math.abs(n.k / limit(n) - 1) > .03;
  async function render(n, canvas, k, shift) { const v = n.page.getViewport({ scale: k }); n.job = n.page.render({ canvas, canvasContext: canvas.getContext('2d', { alpha: false }), viewport: v, annotationMode: 2, ...(shift && { transform: [1, 0, 0, 1, -shift[0], -shift[1]] }) }); try { await n.job.promise; return live.get(n.i) === n; } catch (e) { if (e?.name !== 'RenderingCancelledException') fail(n); return false; } finally { n.job = null; } }
  async function paint(n) {
    const k = limit(n), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(n.v.width * k)); c.height = Math.max(1, Math.round(n.v.height * k)); if (!(await render(n, c, k))) { c.width = 0; return; }
    const old = n.canvas; n.canvas = c; n.k = k; if (old) { old.replaceWith(c); old.width = 0; } else n.paper.prepend(c); n.el.classList.add('is-in');
  }
  // 放很大時整頁的圖會超過記憶體上限，只把看得到的那一塊另外畫清楚
  function region(n) { const b = boxes[n.i], x0 = clamp((root.scrollLeft - b.x) / b.w - .05, 0, 1), y0 = clamp((root.scrollTop - b.y) / b.h - .05, 0, 1), x1 = clamp((root.scrollLeft + root.clientWidth - b.x) / b.w + .05, 0, 1), y1 = clamp((root.scrollTop + root.clientHeight - b.y) / b.h + .05, 0, 1); return [x0, y0, x1, y1]; }
  const blurry = (n) => { if (!n.canvas || n.k > scale * ratio() * .8) { if (n.sharp) { n.sharp.width = 0; n.sharp.remove(); n.sharp = null; } return false; } const a = region(n), s = n.sharpAt; return !n.sharp || n.sharpK !== scale || a[0] < s[0] - .001 || a[1] < s[1] - .001 || a[2] > s[2] + .001 || a[3] > s[3] + .001; };
  async function sharpen(n) {
    const a = region(n), grow = [clamp(a[0] - .05, 0, 1), clamp(a[1] - .08, 0, 1), clamp(a[2] + .05, 0, 1), clamp(a[3] + .08, 0, 1)], k0 = scale * ratio(), area = (grow[2] - grow[0]) * (grow[3] - grow[1]) * n.v.width * n.v.height, k = Math.min(k0, Math.sqrt(CAP / area)), W = n.v.width * k, H = n.v.height * k, x = Math.floor(grow[0] * W), y = Math.floor(grow[1] * H), c = document.createElement('canvas'), at = scale;
    c.width = Math.max(1, Math.ceil(grow[2] * W) - x); c.height = Math.max(1, Math.ceil(grow[3] * H) - y); if (!(await render(n, c, k, [x, y]))) { c.width = 0; return; } c.className = 'is-sharp'; Object.assign(c.style, { left: (x / W) * 100 + '%', top: (y / H) * 100 + '%', width: (c.width / W) * 100 + '%', height: (c.height / H) * 100 + '%' }); const old = n.sharp; n.sharp = c; n.sharpAt = grow; n.sharpK = at; if (old) { old.replaceWith(c); old.width = 0; } else n.canvas.after(c);
  }
  async function write(n) {
    n.tl = 'busy'; try { const content = await n.page.getTextContent(); if (live.get(n.i) !== n) return; const { pageWidth: w, pageHeight: h } = n.v.rawDims, tl = new lib.TextLayer({ textContentSource: content, container: n.text, viewport: n.v }); n.tl = tl; Object.assign(n.text.style, { width: `calc(var(--total-scale-factor) * ${w}px)`, height: `calc(var(--total-scale-factor) * ${h}px)` }); await tl.render(); n.text.append(div('pf-end')); n.hasText = content.items.some((x) => x.str?.trim()); } catch (e) { if (e?.name !== 'AbortException') n.tl = 'none'; }
  }
  function next() {
    const mid = root.scrollTop + root.clientHeight / 2, list = [...live.values()].filter((n) => n.page && !n.bad).sort((a, b) => b.seen - a.seen || Math.abs(boxes[a.i].y + boxes[a.i].h / 2 - mid) - Math.abs(boxes[b.i].y + boxes[b.i].h / 2 - mid)), seen = list.filter((n) => n.seen), f = (l, ok, run) => { const n = l.find(ok); return n && (() => run(n)); };
    return f(seen, (n) => !n.canvas, paint) || f(seen, stale, paint) || f(seen, (n) => !n.tl, write) || f(seen, blurry, sharpen) || f(list, stale, paint) || f(list, (n) => !n.tl, write);
  }
  async function pump() { if (busy || dead || zooming) return; busy = true; try { for (let t; !dead && !zooming && (t = next()); ) await t(); } finally { busy = false; } }
  function draw(n) { if (!n.v) return; const o = drawMarks(marks.get(n.n) || [], n.v, { finds: finds.get(n.n), flash: flash?.page === n.n ? flash.quads : null, on: on?.page === n.n ? on : null, draft: drafts.get(n.n) || '' }); if (n.u !== o.under) n.under.innerHTML = n.u = o.under; if (n.o !== o.over) n.over.innerHTML = n.o = o.over; }
  const redraw = () => { for (const n of live.values()) draw(n); };

  // ── 縮放 ──
  function zoomTo(s, cx = root.clientWidth / 2, cy = root.clientHeight / 2, a = anchorAt(cx, cy)) { mode = 'free'; scale = clamp(s, MIN, MAX); if (!zooming) { zooming = true; root.classList.add('is-zooming'); for (const n of live.values()) n.job?.cancel(); } layout(); settle(a, cx, cy); look(); clearTimeout(idle); if (!pinch) idle = setTimeout(rest, 160); }
  function rest() { zooming = false; root.classList.remove('is-zooming'); look(); onZoom?.(mode === 'free' ? scale : mode); }
  let pinch = null; const mid = (t) => { const b = root.getBoundingClientRect(); return [(t[0].clientX + t[1].clientX) / 2 - b.left, (t[0].clientY + t[1].clientY) / 2 - b.top, Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)]; };
  const ev = [], listen = (el, t, f, o) => { el.addEventListener(t, f, o); ev.push(() => el.removeEventListener(t, f, o)); };
  listen(root, 'touchstart', (e) => { if (e.touches.length === 2) { if (e.cancelable) e.preventDefault(); const [x, y, d] = mid(e.touches); pinch = { d, s: scale, a: anchorAt(x, y) }; down = null; grab?.stop?.(); } else if (e.touches.length === 1 && grab?.takes(e) && e.cancelable) e.preventDefault(); }, { passive: false });
  listen(root, 'touchmove', (e) => { if (!pinch || e.touches.length < 2) return; if (e.cancelable) e.preventDefault(); const [x, y, d] = mid(e.touches); zoomTo((pinch.s * d) / pinch.d, x, y, pinch.a); }, { passive: false });
  for (const t of ['touchend', 'touchcancel']) listen(root, t, (e) => { if (pinch && e.touches.length < 2) { pinch = null; clearTimeout(idle); idle = setTimeout(rest, 60); } });
  listen(root, 'wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const b = root.getBoundingClientRect(); zoomTo(scale * Math.exp(-clamp(e.deltaY, -60, 60) / 160), e.clientX - b.left, e.clientY - b.top); }, { passive: false });
  let gs = 1; listen(root, 'gesturestart', (e) => { e.preventDefault(); gs = scale; }); listen(root, 'gesturechange', (e) => { e.preventDefault(); if (pinch || coarse) return; const b = root.getBoundingClientRect(); zoomTo(gs * e.scale, e.clientX - b.left, e.clientY - b.top); });

  // ── 點 ──
  let down = null, wait = 0, lastTap = 0; const pointAt = (cx, cy) => { for (const n of live.values()) { const b = n.el.getBoundingClientRect(); if (n.v && cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom) { const [x, y] = n.v.convertToPdfPoint((cx - b.left) / scale, (cy - b.top) / scale); return { page: n.n, x, y, node: n }; } } return null; };
  listen(root, 'pointerdown', (e) => { if (e.button) return; down = { x: e.clientX, y: e.clientY, t: Date.now(), had: !(getSelection()?.isCollapsed ?? true) }; const t = e.target.closest?.('.pf-t'); t?.classList.add('is-sel'); });
  listen(document, 'pointerup', () => { for (const n of live.values()) n.text.classList.remove('is-sel'); });
  listen(root, 'pointercancel', () => { down = null; });
  listen(root, 'pointerup', (e) => {
    const d = down; down = null; if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || Date.now() - d.t > 600 || e.target.closest?.('.pf-l a, .pf-l input, .pf-l select, .pf-l textarea, .pf-l button')) return; if (d.had || getSelection()?.isCollapsed === false) return;
    const touch = e.pointerType !== 'mouse', tap = { ...(pointAt(e.clientX, e.clientY) || {}), cx: e.clientX, cy: e.clientY, touch, scale }; if (onTap?.({ ...tap, early: true })) return; const twice = Date.now() - lastTap < 320; lastTap = Date.now(); clearTimeout(wait);
    if (touch && twice) { lastTap = 0; const b = root.getBoundingClientRect(), out = mode === 'free' && scale > 1.05 * fitScale(); return out ? api.zoom('auto') : zoomTo(Math.max(scale * 2, 1.6), e.clientX - b.left, e.clientY - b.top); } wait = setTimeout(() => { if (getSelection()?.isCollapsed !== false) onTap?.(tap); }, touch ? 300 : 230);
  });
  const fitScale = () => { const s = size(cur), W = root.clientWidth; return Math.min((W - (W < 600 ? 20 : 48)) / (spread ? s.w * 2 : s.w), 1.5); };
  listen(root, 'scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!dead) look(); }); }, { passive: true });
  let width = 0; const ro = new ResizeObserver(() => { if (dead || !root.clientWidth || root.clientWidth === width) { if (!dead) look(); return; } width = root.clientWidth; relayout(); }); ro.observe(root);

  const api = {
    root, count, live, pointAt, get scale() { return scale; }, get mode() { return mode; },
    /** 跳到第 n 頁；at 是頁面上的一點 [x, y]，v 是這一頁由上往下的比例 */
    async go(n, { at, v = 0, center = false } = {}) { const i = clamp(Math.round(n) - 1, 0, count - 1); let u = null; if (at) { try { const p = (await doc.getPage(i + 1)).getViewport({ scale: 1 }), [x, y] = p.convertToViewportPoint(at[0] ?? 0, at[1] ?? p.viewBox[3]); if (dead) return; setSize(i, p); if (resize) { clearTimeout(resize); resize = 0; layout(); } u = x / p.width; v = clamp(y / p.height, 0, 1); } catch { /* 位置不對就停在頁首 */ } } const b = boxes[i], W = root.clientWidth; root.scrollTop = b.y + v * b.h - (center ? root.clientHeight * .32 : v ? 8 : 10); root.scrollLeft = b.w > W && u !== null ? b.x + u * b.w - W * .25 : b.w > W ? Math.min(root.scrollLeft, b.x + b.w - W) : 0; look(); },
    zoom(z) { if (typeof z === 'number') return zoomTo(z); const a = anchorAt(root.clientWidth / 2, 40); mode = z; layout(); settle(a, root.clientWidth / 2, 40); if (scale * size(cur).w <= root.clientWidth) root.scrollLeft = 0; look(); onZoom?.(z); },
    step(d) { const s = [.25, .33, .5, .67, .8, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6, 8]; zoomTo(d > 0 ? s.find((x) => x > scale * 1.04) || MAX : s.findLast?.((x) => x < scale * .96) || [...s].reverse().find((x) => x < scale * .96) || MIN); },
    setTwo(v) { if (spread === v) return; const p = cur; spread = v; if (mode === 'free') mode = 'auto'; layout(); api.go(p + 1); },
    setMarks(list) { marks = new Map(); for (const m of list) if (m.page) { if (!marks.has(m.page)) marks.set(m.page, []); marks.get(m.page).push(m); } if (on) on = list.find((m) => m.id === on.id) || null; redraw(); },
    setFinds(hits, at = -1) { finds = new Map(); hits.forEach((h, i) => { if (!finds.has(h.page)) finds.set(h.page, []); finds.get(h.page).push({ quads: h.quads, on: i === at }); }); redraw(); },
    flash(page, quads) { flash = { page, quads }; redraw(); setTimeout(() => { flash = null; if (!dead) redraw(); }, 1700); },
    select(m) { on = m; redraw(); }, get selected() { return on; }, draft(page, s) { if (s) drafts.set(page, s); else drafts.delete(page); const n = live.get(page - 1); if (n) draw(n); },
    setGrab(g) { grab = g; }, node: (n) => live.get(n - 1), refresh: relayout, again(n) { const x = live.get(n - 1); if (x) { drop(x); look(); } },
    /** 頁面上的一塊 → 畫面上的位置 */
    rectOf(n, q) { const x = live.get(n - 1); if (!x?.v) return null; const b = x.el.getBoundingClientRect(), [ax, ay] = x.v.convertToViewportPoint(q[0], q[1]), [bx, by] = x.v.convertToViewportPoint(q[2], q[3]); return { left: b.left + Math.min(ax, bx) * scale, top: b.top + Math.min(ay, by) * scale, right: b.left + Math.max(ax, bx) * scale, bottom: b.top + Math.max(ay, by) * scale }; },
    destroy() { dead = true; ro.disconnect(); ev.forEach((f) => f()); clearTimeout(idle); clearTimeout(wait); clearTimeout(resize); cancelAnimationFrame(raf); for (const n of [...live.values()]) drop(n); root.replaceChildren(); }
  };
  cur = clamp((start.page || 1) - 1, 0, count - 1); width = root.clientWidth; layout(); { const b = boxes[cur]; root.scrollTop = b.y + (start.v || 0) * b.h - (start.v ? 0 : 10); if (b.w > root.clientWidth) root.scrollLeft = b.x + (b.w - root.clientWidth) / 2; } look(); measure(); return api;
}

/** 選到的字 → 每一頁一份 { page, text, quads }，可以跨頁 */
export function selectedOn(stage, sel, { joinLines, joinQuads }) {
  const out = []; if (!sel?.rangeCount) return out; const range = sel.getRangeAt(0);
  for (const n of [...stage.live.values()].sort((a, b) => a.i - b.i)) {
    if (!n.v || !n.text.firstChild || !range.intersectsNode(n.text)) continue; const box = n.el.getBoundingClientRect(), quads = []; let text = '';
    const w = document.createTreeWalker(n.text, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); while (w.nextNode()) { const x = w.currentNode; if (x.nodeName === 'BR') { if (text && range.intersectsNode(x)) text += '\n'; continue; } if (x.nodeType !== 3 || !range.intersectsNode(x)) continue; const a = x === range.startContainer ? range.startOffset : 0, b = x === range.endContainer ? range.endOffset : x.length; if (b <= a) continue; text += x.data.slice(a, b); const r = document.createRange(); r.setStart(x, a); r.setEnd(x, b); for (const c of r.getClientRects()) { if (c.width < .5 || !x.data.slice(a, b).trim()) continue; const p = n.v.convertToPdfPoint((c.left - box.left) / stage.scale, (c.top - box.top) / stage.scale), q = n.v.convertToPdfPoint((c.right - box.left) / stage.scale, (c.bottom - box.top) / stage.scale); quads.push([Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]); } }
    const t = joinLines(text.trim()); if (t && quads.length) out.push({ page: n.n, text: t, quads: joinQuads(quads) });
  }
  return out;
}

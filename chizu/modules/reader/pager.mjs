// 排版與翻頁。只排現在讀的這一章（捲動時接著排下一章），書再大打開也一樣快。
// 畫線、搜尋、朗讀的顏色畫在文字底下另一層，不動到文字本身：選字不會斷，改字級也只要重算位置。
import { mapText, charRect, rectsOf } from './textmap.mjs';
const MARGIN = { s: .035, m: .07, l: .12 }, GAP = 10, AHEAD = 1.6;
const div = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };

export function createPager(stage, { pack, image, at, onMove = () => {}, onTap = () => {}, onDrag = () => {} }) {
  const move = div('rd-move'), under = div('rd-paint'), flow = div('rd-flow'), layers = new Map(), before = [0]; under.setAttribute('aria-hidden', 'true'); flow.dataset.noHans = ''; move.append(under, flow); stage.append(move);
  for (const c of pack.chapters) before.push(before.at(-1) + (c.len || 1));
  const total = before.at(-1), last = pack.chapters.length - 1;
  let look = {}, paged = true, vertical = false, rtl = false, W = 0, H = 0, colW = 0, colH = 0, step = 0, parts = [], page = 0, pages = 1, place = { c: 0, o: 0, ...at }, dead = false, wait = 0;

  // ── 一章 ──
  const seen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { seen.unobserve(e.target); fill(e.target); } }), { root: stage, rootMargin: '150% 150%' });
  async function fill(img) { try { const url = await image(img.dataset.img); if (dead || !url) return; if (!img.dataset.sized) img.onload = () => { fit(img); relay(); }; img.src = url; } catch { img.replaceWith(Object.assign(document.createElement('span'), { className: 'rd-noimg', textContent: '（圖片讀不出來）' })); } }
  function fit(img) {
    const i = pack.images?.[img.dataset.img], w = i?.w || img.naturalWidth, h = i?.h || img.naturalHeight; if (!w || !h) return; img.dataset.sized = '1';
    const k = Math.min(1, colW / w, (paged ? colH : H * .86) / h) || 1; img.style.width = Math.floor(w * k) + 'px'; img.style.height = Math.floor(h * k) + 'px';
  }
  function build(c) {
    const el = document.createElement('section'); el.className = 'rd-ch'; el.dataset.c = c;
    el.innerHTML = pack.chapters[c].html.replace(/\ssrc="chizu:blob\/([^"]*)"/g, ' data-img="$1"').replace(/\shref="chizu:chapter\/([^"]*)"/g, ' href="#" data-go="$1"');
    for (const a of el.querySelectorAll('a[href^="http"]')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    for (const img of el.querySelectorAll('img[data-img]')) { fit(img); if (seen) seen.observe(img); else fill(img); }
    return { c, el, map: mapText(el) };
  }
  const part = (c) => parts.find((p) => p.c === c);

  // ── 版面 ──
  function frame() {
    W = stage.clientWidth & ~1; H = stage.clientHeight; const em = look.size || 19, side = Math.round(Math.max(18, W * (MARGIN[look.margin] ?? MARGIN.m))), st = flow.style;
    const two = paged && !vertical && look.spread !== 'one' && W >= 900 && W > H * .95; flow.removeAttribute('style');
    if (!paged) { const pad = vertical ? 12 : Math.max(side, Math.round((W - em * 42) / 2)); colW = vertical ? W * .8 : W - pad * 2; colH = vertical ? H - pad * 2 : H; st.padding = vertical ? `${pad}px ${side}px` : `20px ${pad}px 40vh`; if (vertical) st.height = H + 'px'; step = 0; return; }
    if (vertical) { colW = W - side * 2; colH = H - GAP * 2; Object.assign(st, { width: colW + 'px', height: colH + 'px', left: side + 'px', top: GAP + 'px', columnWidth: colH + 'px', columnGap: GAP * 2 + 'px' }); step = H; return; }
    const mx = two ? Math.round(Math.max(24, W * (MARGIN[look.margin] ?? MARGIN.m) * .62)) : Math.max(side, Math.round((W - em * 42) / 2)); colW = two ? W / 2 - mx * 2 : W - mx * 2; colH = H;
    Object.assign(st, { width: W - mx * 2 + 'px', height: H + 'px', left: mx + 'px', top: '0px', columnWidth: colW + 'px', columnGap: mx * 2 + 'px' }); step = W;
  }
  function style() {
    paged = look.mode !== 'scroll'; const own = look.writing && look.writing !== 'auto' ? look.writing : pack.meta?.writing; vertical = own === 'vertical'; rtl = !vertical && pack.meta?.direction === 'rtl' && /^(?:ar|he|fa|ur)/.test(pack.meta?.language || '');
    stage.classList.toggle('is-paged', paged); stage.classList.toggle('is-vertical', vertical); flow.lang = pack.meta?.language || ''; flow.dir = rtl ? 'rtl' : 'auto';
    const s = stage.style; s.setProperty('--rd-size', (look.size || 19) + 'px'); s.setProperty('--rd-line', look.line || 1.85); s.setProperty('--rd-gap', (look.gap ?? .5) + 'em'); s.setProperty('--rd-font', look.family || 'inherit'); s.setProperty('--rd-indent', look.indent ? '2em' : '0'); s.setProperty('--rd-align', look.justify === false ? 'start' : 'justify');
  }

  // ── 位置 ──
  const spot = (rect) => { const f = flow.getBoundingClientRect(); return paged ? Math.floor((vertical ? rect.top - f.top + 2 : rtl ? f.right - rect.right + 2 : rect.left - f.left + 2) / step) : 0; };
  const pageOf = (p, o) => { const r = charRect(p.map, o); return r ? Math.max(0, spot(r)) : 0; };
  const span = (p) => { let n = p.map.length ? pageOf(p, p.map.text.trimEnd().length - 1) : 0; for (const x of p.el.querySelectorAll('img, hr, table')) { const r = [...x.getClientRects()].at(-1); if (r?.width) n = Math.max(n, spot(r)); } return n + 1; };
  function firstOn(p, n) { if (n <= 0) return 0; let a = 0, b = Math.max(0, p.map.length - 1); while (a < b) { const m = (a + b) >> 1; if (pageOf(p, m) >= n) b = m; else a = m + 1; } return a; }
  // 捲動：畫面最上面（直排是最右邊）第一個字
  function topOf(p) { const s = stage.getBoundingClientRect(), line = vertical ? s.right - 24 : s.top + 24, past = (o) => { const r = charRect(p.map, o); return r ? (vertical ? r.left < line : r.bottom > line) : true; }; let a = 0, b = Math.max(0, p.map.length - 1); while (a < b) { const m = (a + b) >> 1; if (past(m)) b = m; else a = m + 1; } return a; }
  const showing = () => { const s = stage.getBoundingClientRect(); return [...parts].reverse().find((p) => { const r = p.el.getBoundingClientRect(); return vertical ? r.right >= s.right - 40 : r.top <= s.top + 40; }) || parts[0]; };

  function tell(user = true) {
    if (dead || !parts.length) return; let c = place.c, share;
    if (paged) { const p = parts[0]; c = p.c; if (user) place = { c, o: firstOn(p, page) }; share = (page + 1) / pages; }
    else { const p = showing(), r = p.el.getBoundingClientRect(), s = stage.getBoundingClientRect(); c = p.c; if (user) place = { c, o: topOf(p) }; share = Math.min(1, Math.max(0, vertical ? (r.right - s.left) / r.width : (s.bottom - r.top) / r.height)); }
    const done = before[c] + share * (pack.chapters[c].len || 1);
    onMove({ ...place, page, pages, share, pct: Math.min(1, done / total), left: Math.round((1 - share) * (pack.chapters[c].len || 0)), rest: Math.max(0, Math.round(total - done)), end: c === last && share > .995, paged, vertical, user });
  }
  const slide = (how) => { move.style.transition = how && !vertical ? `transform ${how}ms cubic-bezier(.22,.7,.3,1)` : 'none'; move.style.transform = vertical ? `translate3d(0,${-page * step}px,0)` : `translate3d(${(rtl ? 1 : -1) * page * step}px,0,0)`; if (vertical && how) { move.classList.remove('is-turn'); void move.offsetWidth; move.classList.add('is-turn'); } };

  function set(c, o = 0, { end = false, from = 0, user = true } = {}) {
    c = Math.min(last, Math.max(0, c)); const old = part(c); clearTimeout(wait);
    if (paged || !old) { flow.replaceChildren(); parts = [build(c)]; flow.append(parts[0].el); }
    place = { c, o };
    if (paged) { pages = span(parts[0]); page = end ? pages - 1 : Math.min(pages - 1, pageOf(parts[0], o)); if (from && !vertical) { page -= from; slide(0); void move.offsetWidth; page += from; slide(220); } else slide(from ? 1 : 0); }
    else { move.style.transform = 'none'; const p = part(c), r = o > 0 && charRect(p.map, o), s = stage.getBoundingClientRect(); if (vertical) stage.scrollLeft += (r ? r.right : p.el.getBoundingClientRect().right) - s.right + 20; else stage.scrollTop += (r ? r.top : p.el.getBoundingClientRect().top) - s.top - 20; more(); }
    repaint(); tell(user && (end || o === 0));
  }
  // 快捲到底就把下一章接在後面（不往前接：前面突然長高，畫面會跳）
  function more() { const at = parts.at(-1), room = vertical ? stage.scrollWidth - stage.clientWidth - Math.abs(stage.scrollLeft) : stage.scrollHeight - stage.clientHeight - stage.scrollTop; if (paged || !at || at.c >= last || room > (vertical ? W : H) * AHEAD) return; const p = build(at.c + 1); parts.push(p); flow.append(p.el); repaint(); if (p.map.length < 200) more(); }
  function relay() { clearTimeout(wait); wait = setTimeout(() => { if (dead || !parts.length) return; if (paged) { pages = span(parts[0]); page = Math.min(pages - 1, pageOf(parts[0], place.o)); slide(0); } repaint(); tell(false); }, 60); }

  function turn(d) {
    if (!paged) { stage.scrollBy({ [vertical ? 'left' : 'top']: d * (vertical ? -W : H) * .88, behavior: 'smooth' }); return true; }
    const n = page + d, c = parts[0]?.c ?? 0;
    if (n >= 0 && n < pages) { page = n; slide(240); tell(); return true; }
    if (n < 0 ? c === 0 : c === last) { slide(200); return false; }
    set(c + d, 0, { end: d < 0, from: d }); return true;
  }

  // ── 顏色 ──
  function draw(name) {
    const L = layers.get(name); if (!L) return; const m = move.getBoundingClientRect(), out = document.createDocumentFragment(); L.boxes = [];
    for (const it of L.items) { const p = part(it.c); if (!p) continue; for (const r of rectsOf(p.map, it.from, it.to)) { const b = { x: r.left - m.left, y: r.top - m.top, w: r.right - r.left, h: r.bottom - r.top, id: it.id }, i = document.createElement('i'); i.className = 'rd-r ' + (it.cls || ''); i.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`; out.append(i); L.boxes.push(b); } if (it.note && L.boxes.length) L.boxes.at(-1).note = true; }
    L.el.replaceChildren(out);
  }
  const repaint = () => { for (const k of layers.keys()) draw(k); };
  function paint(name, items = []) { let L = layers.get(name); if (!L) { L = { el: div('rd-l is-' + name), items: [], boxes: [] }; under.append(L.el); layers.set(name, L); } L.items = items; draw(name); }
  const markAt = (x, y) => { const m = move.getBoundingClientRect(), b = [...(layers.get('marks')?.boxes || [])].reverse().find((b) => x >= m.left + b.x - 2 && x <= m.left + b.x + b.w + 2 && y >= m.top + b.y - 2 && y <= m.top + b.y + b.h + 2); return b ? { id: b.id, rect: { left: m.left + b.x, top: m.top + b.y, right: m.left + b.x + b.w, bottom: m.top + b.y + b.h } } : null; };

  // ── 手指與滑鼠 ──
  let down = null, wheel = 0, wheelAt = 0;
  const selecting = () => { const s = getSelection(); return !!s && !s.isCollapsed && stage.contains(s.anchorNode); };
  const onDown = (e) => { if (e.isPrimary === false) return; down = { x: e.clientX, y: e.clientY, at: e.timeStamp, touch: e.pointerType !== 'mouse', had: selecting(), drag: false, id: e.pointerId, edge: e.clientX - stage.getBoundingClientRect().left < 26 }; };
  const onMoveP = (e) => {
    if (!down || down.id !== e.pointerId || !down.touch || down.off) return; const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!down.drag) { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; if (selecting() || (e.timeStamp - down.at > 420)) { down.off = true; return; } down.drag = down.edge && Math.abs(dy) > Math.abs(dx) ? 'edge' : Math.abs(dx) > Math.abs(dy) ? 'turn' : 'no'; }
    if (down.drag === 'edge') { onDrag((down.py ?? down.y) - e.clientY); down.py = e.clientY; } else if (down.drag === 'turn' && paged && !vertical) { const edge = (dx > 0) !== rtl ? page === 0 && parts[0].c === 0 : page === pages - 1 && parts[0].c === last; move.style.transition = 'none'; move.style.transform = `translate3d(${(rtl ? 1 : -1) * page * step + dx * (edge ? .25 : 1)}px,0,0)`; }
  };
  const onUp = (e) => { const d = down; if (!d || d.id !== e.pointerId) return; d.moved = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10; if (d.drag !== 'turn' || !paged) return; const dx = e.clientX - d.x, fast = Math.abs(dx) / Math.max(1, e.timeStamp - d.at) > .35, back = (dx > 0) !== (rtl || vertical); if (e.type === 'pointerup' && (fast || Math.abs(dx) > W * .22) && Math.abs(dx) > 24) turn(back ? -1 : 1); else slide(200); };
  const onClick = (e) => { const d = down; down = null; const go = e.target.closest?.('[data-go]'); if (go) e.preventDefault(); if (d?.moved || d?.had || d?.off || selecting()) return; if (go) return onTap({ link: go.dataset.go }); if (e.target.closest?.('a[href]')) return; const s = stage.getBoundingClientRect(); onTap({ x: (e.clientX - s.left) / s.width, y: (e.clientY - s.top) / s.height, touch: d ? d.touch : true, mark: markAt(e.clientX, e.clientY), cx: e.clientX, cy: e.clientY }); };
  const onWheel = (e) => { if (e.ctrlKey) return; if (!paged) { if (vertical && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { stage.scrollLeft -= e.deltaY; e.preventDefault(); } return; } e.preventDefault(); if (e.timeStamp - wheelAt < 320) return; wheel += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX; if (Math.abs(wheel) < 40) return; turn(wheel > 0 ? 1 : -1); wheel = 0; wheelAt = e.timeStamp; };
  let late = 0; const onScroll = () => { if (paged) { stage.scrollLeft = 0; stage.scrollTop = 0; return; } more(); clearTimeout(late); late = setTimeout(() => tell(), 140); };
  stage.addEventListener('pointerdown', onDown); stage.addEventListener('pointermove', onMoveP); stage.addEventListener('pointerup', onUp); stage.addEventListener('pointercancel', onUp); stage.addEventListener('click', onClick); stage.addEventListener('wheel', onWheel, { passive: false }); stage.addEventListener('scroll', onScroll, { passive: true });
  const size = new ResizeObserver(() => { if (dead || !parts.length || (stage.clientWidth & ~1) === W && stage.clientHeight === H || !stage.clientWidth) return; api.setLook(look); }); size.observe(stage);

  const api = {
    /** 換外觀、換大小：留在同一個字 */
    setLook(next) { look = next; const keep = { ...place }; style(); frame(); parts = []; set(keep.c, keep.o, { user: false }); },
    go: (c, o = 0, opt) => set(c, o, opt), turn, paint, repaint, markAt,
    /** 看得到就不動，看不到才翻過去 */
    show(c, o) { const p = part(c); if (!p) return set(c, o); if (paged) { const n = pageOf(p, o); if (n === page) return; page = n; slide(240); tell(); return; } const r = charRect(p.map, o), s = stage.getBoundingClientRect(); if (r && (vertical ? r.left < s.left + 40 || r.right > s.right : r.bottom > s.bottom - 60 || r.top < s.top)) stage.scrollBy({ ...(vertical ? { left: r.right - s.right + 40 } : { top: r.top - s.top - H * .25 }), behavior: 'smooth' }); },
    here: () => ({ ...place }), info: () => ({ page, pages, paged, vertical, c: paged ? parts[0]?.c ?? 0 : showing()?.c ?? 0 }),
    /** 這一頁（這個畫面）看得到的最後一個字，書籤和自動翻頁用 */
    until() { const p = paged ? parts[0] : showing(); return paged ? (page + 1 < pages ? firstOn(p, page + 1) : p.map.length) : p.map.length; },
    part, map: (c) => part(c)?.map || null, parts: () => parts, creep(d) { if (vertical) stage.scrollLeft -= d; else stage.scrollTop += d; }, atEnd: () => (vertical ? Math.abs(stage.scrollLeft) + W >= stage.scrollWidth - 4 : stage.scrollTop + H >= stage.scrollHeight - 4), total, before,
    destroy() { dead = true; clearTimeout(wait); clearTimeout(late); seen?.disconnect(); size.disconnect(); move.remove(); stage.removeEventListener('pointerdown', onDown); stage.removeEventListener('pointermove', onMoveP); stage.removeEventListener('pointerup', onUp); stage.removeEventListener('pointercancel', onUp); stage.removeEventListener('click', onClick); stage.removeEventListener('wheel', onWheel); stage.removeEventListener('scroll', onScroll); }
  };
  return api;
}

// 小地圖與縮放列。兩個都可以放進使用端的工具列（給 parent），也可以貼在畫布角落。
import { unionBoxes, containsBox, inflate, aabb } from './geom.mjs';
import { icon } from './overlay.mjs';

const make = (tag, cls, attrs = {}) => { const e = document.createElement(tag); e.className = cls; for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

/** corner：'bottom-right'（預設）'bottom-left' 'top-right' 'top-left' → { el, redraw(), destroy() } */
export function createMinimap(s, { parent = null, width, height, corner = 'bottom-right' } = {}) {
  const small = !parent && s.root.clientWidth < 520;               // 手機上要和縮放列並排，小一號才不會黏在一起
  width ??= small ? 132 : 176; height ??= small ? 92 : 118;
  const el = make('div', `cv-ui cv-map${parent ? '' : ' is-float is-' + corner}`, { 'aria-hidden': 'true' }), canvas = make('canvas', 'cv-map-c'), pane = make('div', 'cv-map-view'), ctx = canvas.getContext('2d');
  el.style.width = width + 'px'; el.style.height = height + 'px';
  el.append(canvas, pane); (parent || s.root).append(el);
  let area = null, k = 1, ox = 0, oy = 0, drag = null, raf = 0, stale = true;

  const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); };
  // 地圖要裝得下全部內容，也要裝得下現在看的地方
  function frame() {
    const view = s.cam.visible(), content = s.contentBox(), all = unionBoxes([content, view].filter(Boolean));
    if (drag || (!stale && area && containsBox(area, all) && area.w < all.w * 1.6 && area.h < all.h * 1.6)) return false;
    area = inflate(all, all.w * 0.05, all.h * 0.05);
    k = Math.min(width / area.w, height / area.h); ox = (width - area.w * k) / 2; oy = (height - area.h * k) / 2;
    return true;
  }
  const at = (x, y) => [(x - area.x) * k + ox, (y - area.y) * k + oy];

  function update() {
    if (s.dead) return;
    if (frame() || stale) draw();
    const v = s.cam.visible(), [x, y] = at(v.x, v.y), w = v.w * k, h = v.h * k;
    pane.style.transform = `translate(${x}px,${y}px)`; pane.style.width = Math.max(4, w) + 'px'; pane.style.height = Math.max(4, h) + 'px';
  }
  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    stale = false;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height);
    const faint = s.theme.color('var(--ink-3)'), soft = s.theme.color('var(--line)');
    for (const n of s.model.ordered()) {
      if (s.model.isHidden(n.id)) continue;
      const b = aabb(n), [x, y] = at(b.x, b.y), w = Math.max(1.5, b.w * k), h = Math.max(1.5, b.h * k), type = s.typeOf(n), look = type.ink || n.type === 'path' ? null : s.stage.look(n), fill = look?.fill;
      ctx.globalAlpha = look ? 1 : 0.4; ctx.fillStyle = fill || faint;
      // 筆畫、路徑、純文字沒有底色：畫成淡淡的一小條
      if (!fill) { ctx.globalAlpha = 0.3; ctx.fillRect(x, y + h * 0.3, w, Math.max(1, h * 0.4)); continue; }
      ctx.fillRect(x, y, w, h);
      if (w > 5 && h > 5) { ctx.globalAlpha = 1; ctx.strokeStyle = soft; ctx.lineWidth = 0.75; ctx.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8); }
    }
    ctx.globalAlpha = 1;
  }

  // ——— 拖曳 ———
  const point = (e) => { const r = el.getBoundingClientRect(), f = r.width / width || 1; return { x: ((e.clientX - r.left) / f - ox) / k + area.x, y: ((e.clientY - r.top) / f - oy) / k + area.y }; };
  function down(e) {
    if (e.button) return;
    e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId);
    s.cam.stop();
    const p = point(e), v = s.cam.visible(), inside = p.x >= v.x && p.y >= v.y && p.x <= v.x + v.w && p.y <= v.y + v.h;
    // 抓著框拖就相對移動；點在外面就直接過去
    drag = inside ? { dx: s.cam.x - p.x, dy: s.cam.y - p.y } : { dx: 0, dy: 0 };
    if (!inside) s.fly({ x: p.x, y: p.y, zoom: s.cam.zoom }, 180);
    el.classList.add('is-drag');
  }
  function move(e) { if (!drag) return; const p = point(e); s.cam.stop(); s.cam.set({ x: p.x + drag.dx, y: p.y + drag.dy }); s.invalidate(); }
  function up() { if (!drag) return; drag = null; el.classList.remove('is-drag'); later(); }
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { e.preventDefault(); s.cam.stop(); s.cam.zoomAt(s.cam.w / 2, s.cam.h / 2, s.cam.zoom * Math.exp(-Math.max(-18, Math.min(18, e.deltaY)) * 0.01)); s.invalidate(); }, { passive: false });

  const redraw = () => { stale = true; later(); }, off = [s.on('view', later), s.on('resize', later), s.on('doc', redraw), s.on('theme', redraw), s.on('mode', redraw)];
  later();
  return { el, redraw, destroy() { cancelAnimationFrame(raf); off.forEach((f) => f()); el.remove(); } };
}

/** 縮小、比例、放大、看全部，內容跑到畫面外時多一顆「回到內容」→ { el, destroy() } */
export function createZoomBar(s, { parent = null, corner = 'bottom-left' } = {}) {
  const el = make('div', `cv-ui cv-zoom${parent ? '' : ' is-float is-' + corner}`, { role: 'group', 'aria-label': '縮放' });
  const button = (name, label, run) => { const b = make('button', 'cv-btn', { type: 'button', 'aria-label': label, title: label }); b.append(icon(name)); b.addEventListener('click', run); return b; };
  const out = button('minus', '縮小', () => s.zoomStep(-1)), into = button('plus', '放大', () => s.zoomStep(1)), all = button('corners-out', '看全部', () => s.fit());
  const pct = make('button', 'cv-btn is-pct', { type: 'button' }), back = make('button', 'cv-back', { type: 'button', hidden: '' });
  pct.addEventListener('click', () => s.zoomTo(1));
  back.append(icon('crosshair'), document.createTextNode('回到內容')); back.addEventListener('click', () => s.fit());
  el.append(out, pct, into, all, back); (parent || s.root).append(el);
  let text = '', checkAt = 0;
  function update() {
    const now = Math.round(s.cam.zoom * 100) < 1 ? '<1%' : Math.round(s.cam.zoom * 100) + '%';
    if (now !== text) { text = now; pct.textContent = now; pct.setAttribute('aria-label', `目前 ${now}，按一下回到 100%`); pct.title = '回到 100%'; }
    out.disabled = s.cam.zoom <= s.cam.minZoom * 1.001; into.disabled = s.cam.zoom >= s.cam.maxZoom * 0.999;
    // 找內容有沒有在畫面裡要查索引，不必每一幀都查
    clearTimeout(checkAt); checkAt = setTimeout(() => { if (!s.dead) back.hidden = s.seesContent(); }, 160);
  }
  const off = [s.on('view', update), s.on('rest', update), s.on('doc', update)];
  update();
  return { el, destroy() { clearTimeout(checkAt); off.forEach((f) => f()); el.remove(); } };
}

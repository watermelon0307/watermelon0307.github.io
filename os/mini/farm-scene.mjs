// 農場活的那一塊畫布：底、每一格土與作物、擺設、寵物散步、水滴與收成的小動畫。點哪一格、拖過哪幾格也在這裡算。
//
//   const s = farmScene({ get: () => ({ size, plots:Map(格→一筆), place, tone…, pet }), now, kind: (i) => 'water'|…|null, onwork: (做什麼, 格[]) => …, ontell: (格) => …, onspot, onpet });
// 拖曳：左右滑會一次選很多格（跟第一格做同一件事），上下滑照樣捲動頁面。
import { Pix, hex, show } from './pix.mjs';
import { TH, TW, cropPix, decoPix, farmBack, glow, layout, soil, tint } from './farm-draw.mjs';
import { look } from './farm-data.mjs';
import { CX, GY, petFrame } from './pet-draw.mjs';
import { thing } from './things.mjs';
import { toneAt } from './pet-scene.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
export function farmScene({ get, now, kind, onwork, ontell, onspot, onpet, label = '農場' }) {
  const cv = document.createElement('canvas'), el = document.createElement('div'); el.className = 'mfm-scene'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', label); el.append(cv);
  let css = 3, w = 0, rows = 0, back = null, base = null, key = '', key2 = '', frame = null, dead = false, seen = true, timer = 0, L = null, bits = [], brush = null, petAt = null, x = 20, from = 0, to = 0, go = 0, rest = performance.now() + 4000, face = false;
  const size = () => { const W = el.clientWidth; if (!W) return false; const dpr = devicePixelRatio || 1; rows = Math.max(2, Math.ceil((get().size || 12) / 6)); css = Math.max(1, Math.floor(Math.min(5, W / 126, innerHeight * (innerHeight > 1000 ? .55 : .72) / layout(126, rows).h) * dpr)) / dpr; const n = Math.ceil(W / css); if (n !== w) { w = n; key = ''; } return true; };
  function still_() {   // 不會一直動的：地、土、擺設。只有狀態變了才重畫
    const s = get(), t = now(), tone = toneAt(t), n = Math.max(2, Math.ceil((s.size || 12) / 6)); if (n !== rows) size(); const k = [w, n, tone, s.season].join('|');
    if (k !== key) { key = k; back = farmBack(w, n, { tone, season: s.season }); L = back.L; rows = n; key2 = ''; if (!frame || frame.w !== w || frame.h !== L.h) frame = new Pix(w, L.h); cv.style.aspectRatio = ''; el.dataset.tone = tone; el.style.height = L.h * css + 'px'; }
    const cells = []; for (let i = 0; i < rows * 6; i++) { const p = s.plots.get(i), g = p?.state === 'grow' ? look(p.data, t) : null; cells.push(p?.state ? (g ? p.data.crop + g.stage + (g.wet ? 'w' : '') : 't') : '-'); }
    const k2 = cells.join() + JSON.stringify(s.place || {}); if (k2 !== key2) { key2 = k2; base = back.pix.copy(); const T = tint(tone), o = { map: T };
      for (let i = 0; i < cells.length; i++) { const p = s.plots.get(i), [X, Y] = L.at(i), g = p?.state === 'grow' ? look(p.data, t) : null; if (i < s.size) base.blit(soil(p?.state || '', g?.wet, s.season === 3, i), X, Y, o); }
      base.plants = cells.map((_, i) => { const p = s.plots.get(i); if (p?.state !== 'grow') return null; const g = look(p.data, t), q = cropPix(p.data.crop, g.stage), [X, Y] = L.at(i); return { q: T ? tinted(q, tone, T) : q, x: X + 10 + q.ox, y: Y + 15 + q.oy, ripe: g.ripe, i }; }).filter(Boolean);
      base.decos = Object.entries(s.place || {}).map(([i, k]) => { const q = decoPix(k), [X, Y] = L.spots[i] || []; return q && { q: T ? tinted(q, tone, T) : q, x: X + q.ox, y: Y + q.oy, bottom: Y, glow: tone === 'night' && q.glow ? [X + q.glow[0], Y + q.glow[1]] : null }; }).filter(Boolean).sort((a, b) => a.bottom - b.bottom);
      for (const d of base.decos) if (d.bottom < L.y0) base.blit(d.q, d.x, d.y);
    }
    return s;
  }
  function draw() {
    if (!w && !size()) return; const s = still_(), t = performance.now(), tone = el.dataset.tone; frame.d.set(base.d);
    for (const p of base.plants) frame.blit(p.q, p.x, p.y - (p.ripe && !still() && Math.floor(t / 520 + p.i * .37) % 4 === 0 ? 1 : 0));
    for (const d of base.decos) if (d.bottom > L.y0) frame.blit(d.q, d.x, d.y);
    if (brush) for (const i of brush.cells) ring(i, 0xFFFFFFFF);
    if (s.placing) L.spots.forEach(([X, Y], i) => { const on = Math.floor(t / 500) % 2, c = s.place?.[i] ? hex('#F0C27A') : 0xFFFFFFFF; for (let a = -9; a < 9; a++) if ((a + on) % 3) { frame.set(X + a, Y - 1, c); frame.set(X + a, Y - 14, c); } for (let a = -13; a < 0; a++) if ((a + on) % 3) { frame.set(X - 9, Y + a, c); frame.set(X + 8, Y + a, c); } });
    // 寵物在小路上走
    if (s.pet) {
      const gy = L.h - 15; let a = s.pet.asleep ? 'sleep' : 'idle'; if (a === 'idle' && !still()) { if (!go && t > rest) { from = x; to = 16 + Math.floor((t / 89) % 1 * (w - 32)); go = t; face = to < from; } if (go) { const f = (t - go) / (Math.max(1, Math.abs(to - from)) * 85); if (f >= 1) { x = to; go = 0; rest = t + 5000 + t % 6000; } else { x = Math.round(from + (to - from) * f); a = 'walk'; } } }
      const q = petFrame(s.pet.spec, a, t, { mood: s.pet.mood }), T = tint(tone); frame.blit(q, x - CX, gy - GY, { flip: face && a === 'walk', map: T && ((c) => (c >>> 24 === 255 ? T(c) : c)) }); petAt = [x, gy];
    } else petAt = null;
    if (tone === 'night') for (const d of base.decos) if (d.glow) glow(frame, d.glow[0], d.glow[1], 11);
    if (s.season === 3 || s.season === 0) for (let i = 0; i < 16; i++) { const f = (t / (9000 + i * 700) + i * .31) % 1, X = Math.round((i * 23.7 + f * 18 + Math.sin(t / 1100 + i) * 3) % w), Y = Math.round(f * L.h); if (s.season === 3 || i < 6) frame.set(X, Y, s.season === 3 ? 0xFFFFFFFF : hex('#F8CBD5')); }
    bits = bits.filter((b) => t - b.t0 < b.ms); for (const b of bits) { const f = (t - b.t0) / b.ms; if (f < 0) continue; if (b.pix) frame.blit(b.pix, b.x - (b.pix.w >> 1), b.y - b.pix.h - Math.round(Math.sin(Math.min(1, f * 1.4) * Math.PI / 2) * 12)); else frame.rect(Math.round(b.x + b.vx * f), Math.round(b.y + b.vy * f + b.g * f * f), b.r, b.r, b.c); }
    show(cv, frame, { css });
  }
  const ring = (i, c) => { const [X, Y] = L.at(i); for (let a = 1; a < TW - 1; a++) { frame.set(X + a, Y, c); frame.set(X + a, Y + TH - 1, c); } for (let a = 1; a < TH - 1; a++) { frame.set(X, Y + a, c); frame.set(X + TW - 1, Y + a, c); } };
  const tick = () => { timer = 0; if (dead) return; if (seen && !document.hidden && el.isConnected) draw(); if (!still()) timer = setTimeout(() => requestAnimationFrame(tick), 80); };
  const io = new IntersectionObserver((l) => { seen = l[l.length - 1].isIntersecting; }); io.observe(el); const ro = new ResizeObserver(() => { if (size()) draw(); if (!timer && !dead) tick(); }); ro.observe(el);

  // ---------- 手指 ----------
  const spot = (e) => { const r = cv.getBoundingClientRect(), k = r.width / w; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  cv.addEventListener('pointerdown', (e) => { if (e.button || !L || get().placing) return; const [X, Y] = spot(e), i = L.cell(X, Y); if (i < 0 || i >= get().size) return; const k = kind(i); if (k) { brush = { k, cells: [i], id: e.pointerId, last: i }; try { cv.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } if (still()) draw(); } });
  cv.addEventListener('pointermove', (e) => { if (!brush || e.pointerId !== brush.id) return; const [X, Y] = spot(e), i = L.cell(X, Y); if (i < 0 || i >= get().size || brush.cells.includes(i) || kind(i) !== brush.k) return; brush.cells.push(i); brush.moved = true; if (still()) draw(); });
  cv.addEventListener('pointercancel', () => { brush = null; });
  cv.addEventListener('pointerup', (e) => { if (!brush || e.pointerId !== brush.id) return; const b = brush; brush = null; onwork(b.k, b.cells); cv.__did = performance.now(); });
  cv.addEventListener('click', (e) => {
    if (!L || performance.now() - (cv.__did || -999) < 60) return; const [X, Y] = spot(e), s = get(), near = L.spots.findIndex(([a, b]) => Math.abs(X - a) < 10 && Y < b + 2 && Y > b - 22);
    if (s.placing) { if (near >= 0) onspot(near); return; }
    const i = L.cell(X, Y); if (i >= 0 && i < s.size) { ontell(i); return; }
    if (petAt && Math.abs(X - petAt[0]) < 18 && Y > petAt[1] - 38) { onpet?.(); return; }
    if (near >= 0 && s.place?.[near]) onspot(near, { getBoundingClientRect: () => ({ left: e.clientX, right: e.clientX, top: e.clientY - 10, bottom: e.clientY + 10 }) });
  });
  return {
    el, draw: () => { if (still() || !timer) draw(); }, spots: () => L?.spots, stop() { dead = true; clearTimeout(timer); io.disconnect(); ro.disconnect(); },
    /** 做完之後的小動畫：澆水的水滴、翻土的土、收成跳起來 */
    play(k, cells, crops = {}) {
      if (still() || !L) return; const t0 = performance.now();
      cells.forEach((i, n) => { const [X, Y] = L.at(i), at = t0 + n * 45, cx = X + 10, cy = Y + 12;
        if (k === 'pick') { const p = thing(crops[i]); if (p) bits.push({ pix: p, x: cx, y: cy, t0: at, ms: 900 }); return; }
        const c = k === 'water' ? ['#8FC3E6', '#C9E5F5'] : k === 'till' || k === 'clear' ? ['#94694B', '#C19A74'] : ['#F1DFB6', '#D2B27F'];
        for (let j = 0; j < 7; j++) bits.push({ x: cx - 7 + j * 2.3, y: k === 'water' ? cy - 14 : cy, vx: (j - 3) * 1.6, vy: k === 'water' ? 4 : -13, g: k === 'water' ? 13 : 16, r: j % 3 ? 1 : 2, c: hex(c[j % 2]), t0: at + j * 18, ms: 520 }); });
    }
  };
}
const dyed = new Map();
function tinted(q, tone, T) { let m = dyed.get(tone); if (!m) dyed.set(tone, (m = new Map())); let p = m.get(q); if (!p) { p = q.tint(T); p.ox = q.ox; p.oy = q.oy; m.set(q, p); } return p; }

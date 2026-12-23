// 離線地圖：海岸線用餘溫旅行的資料，自己畫。人生地圖會跟著時間線飛過去，書裡的小地圖把走過的地方連起來。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { reduced, useSize } from '../../core/ui.mjs';
import { clampCam, fitCam, hasSpot, project, toLng, toLat, toX, toY } from '../../views/more-geo.mjs';

let world = null; const load = async () => world || (world = await import('../../../os/travel/geo.mjs').then(async (g) => ({ g, coast: await g.coast(110), fine: null })));
const inks = (el) => { const s = getComputedStyle(el), v = (k) => s.getPropertyValue(k).trim(); return { sea: v('--mm-sea'), land: v('--mm-land'), edge: v('--mm-edge'), ink: v('--ink'), soft: v('--ink-3'), line: v('--strawberry'), dot: v('--accent'), paper: v('--surface'), font: v('--f-ui') }; };
function paintLand(g, cam, w, h, coast, c) {
  g.fillStyle = c.sea; g.fillRect(0, 0, w, h); const l = toLng(cam.x - w / 2 / cam.s), t = toLat(cam.y - h / 2 / cam.s), b = toLat(cam.y + h / 2 / cam.s), whole = w / cam.s > 5.6, half = (w / 2 / cam.s) / (Math.PI / 180), mid = cam.x / (Math.PI / 180); g.beginPath();
  for (const { pts, box } of coast.land) { if (box[1] > t + 1 || box[3] < b - 1) continue; let off = 0; const cx = (box[0] + box[2]) / 2; if (cx - mid > 180) off = -360; else if (cx - mid < -180) off = 360; if (!whole && (box[0] + off > mid + half + 2 || box[2] + off < mid - half - 2)) continue; for (let i = 0; i < pts.length; i += 2) { const x = w / 2 + (toX(pts[i] + off) - cam.x) * cam.s, y = h / 2 + (toY(pts[i + 1]) - cam.y) * cam.s; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); }
  g.fillStyle = c.land; g.fill('evenodd'); g.strokeStyle = c.edge; g.lineWidth = 0.8; g.stroke(); return l;
}
function route(g, a, b, c, dash) { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 3) return; g.strokeStyle = c.line; g.lineWidth = 1.8; g.setLineDash(dash ? [1, 5] : []); g.lineCap = 'round'; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(mx + (a[1] - b[1]) * 0.16, my - Math.abs(b[0] - a[0]) * 0.16 - d * 0.05, ...b); g.stroke(); g.setLineDash([]); }
// taken：已經寫了字的地方。擠在一起時只寫先到的那個，點還是都在
function pin(g, [x, y], c, on, label, w, taken = []) {
  g.fillStyle = on ? c.line : c.paper; g.strokeStyle = c.line; g.lineWidth = on ? 3 : 2; g.beginPath(); g.arc(x, y, on ? 7 : 4.2, 0, 7); g.fill(); if (on) { g.strokeStyle = c.paper; } g.stroke(); if (!label) return; g.font = `${on ? 600 : 500} ${on ? 14 : 12}px ${c.font}`; const tw = g.measureText(label).width, left = x + tw + 20 > w, tx = left ? x - tw - 13 : x + 13; if (taken.some((b) => tx < b[1] && b[0] < tx + tw && Math.abs(y - b[2]) < 17)) return; taken.push([tx, tx + tw, y]); g.lineWidth = 4; g.strokeStyle = c.sea; g.lineJoin = 'round'; g.strokeText(label, tx, y + 5); g.fillStyle = c.ink; g.fillText(label, tx, y + 5);
}
const near = (s) => ({ x: toX(s.lng), y: toY(s.lat), s: 0 });

/** 會飛的地圖。list = [{ id, lat, lng, name }] 照時間排；at 是現在看到第幾個 */
export function FlyMap({ list, at = 0, onPick, class: k }) {
  const box = useRef(), cv = useRef(), cam = useRef(null), raf = useRef(0), { w, h } = useSize(box), [ready, set] = useState(!!world), [bad, setBad] = useState(false), live = useRef({}), spots = list.filter(hasSpot), now = list[at]; live.current = { list, at, w, h, onPick };
  useEffect(() => { let on = true; load().then(() => on && set(true), () => on && setBad(true)); return () => { on = false; cancelAnimationFrame(raf.current); }; }, []);
  const draw = () => { const el = cv.current, { list: L, at: i, w: W, h: H } = live.current; if (!el || !W || !cam.current || !world) return; const dpr = Math.min(2, devicePixelRatio || 1); if (el.width !== Math.round(W * dpr)) el.width = Math.round(W * dpr); if (el.height !== Math.round(H * dpr)) el.height = Math.round(H * dpr); const g = el.getContext('2d'), c = inks(el); g.setTransform(dpr, 0, 0, dpr, 0, 0); if (cam.current.s > 700 && !world.fine && !world.asked) { world.asked = true; world.g.coast(50).then((f) => { world.fine = f; draw(); }, () => {}); } paintLand(g, cam.current, W, H, cam.current.s > 700 && world.fine ? world.fine : world.coast, c); const P = L.map((s) => hasSpot(s) && project(cam.current, W, H, s.lng, s.lat)); let last = null; P.forEach((p, k2) => { if (!p || k2 > i) return; if (last) route(g, last, p, c, k2 !== i); last = p; }); P.forEach((p, k2) => p && k2 !== i && pin(g, p, c, false, '', W)); if (P[i]) pin(g, P[i], c, true, L[i].name, W); };
  // 先拉遠再靠近，看得出來是從哪裡到哪裡
  useEffect(() => {
    if (!w || !h || !ready) return; const one = hasSpot(now) ? now : null, all = spots.length ? fitCam(spots, w, h, 48) : { x: toX(121), y: toY(24), s: 220 }, to = clampCam(one ? { ...near(one), s: Math.min(1500, Math.max(520, Math.min(w, h) * 3.4)) } : all, w, h), from = cam.current; cancelAnimationFrame(raf.current); if (!from || reduced.peek()) { cam.current = to; draw(); return; }
    let dx = to.x - from.x; const far = Math.hypot(dx, to.y - from.y), dip = Math.min(1, (far * Math.min(from.s, to.s)) / Math.max(w, h)), ms = 500 + Math.min(1300, 700 * dip), t0 = performance.now(), low = Math.max(70, Math.min(from.s, to.s, (Math.min(w, h) * 0.6) / Math.max(far, 0.001))); const tick = (t) => { const p = Math.min(1, (t - t0) / ms), e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2, base = Math.exp(Math.log(from.s) * (1 - e) + Math.log(to.s) * e), lift = Math.sin(Math.PI * p); cam.current = { x: from.x + dx * e, y: from.y + (to.y - from.y) * e, s: Math.exp(Math.log(base) * (1 - lift * 0.92) + Math.log(Math.min(base, low)) * lift * 0.92) }; draw(); if (p < 1) raf.current = requestAnimationFrame(tick); }; raf.current = requestAnimationFrame(tick);
  }, [w, h, ready, at, spots.length, now?.id]);
  const hit = (e) => { const r = cv.current.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let bestI = -1, d = 26; list.forEach((s, i) => { if (!hasSpot(s)) return; const [a, b] = project(cam.current, w, h, s.lng, s.lat), k2 = Math.hypot(a - x, b - y); if (k2 < d) { d = k2; bestI = i; } }); if (bestI >= 0) onPick?.(bestI); };
  return html`<div class=${'mem-map ' + (k || '')} ref=${box}><canvas ref=${cv} onClick=${hit} role="img" aria-label=${now ? `地圖：${now.name || ''}` : '地圖'} />${bad && html`<p>地圖沒有載到，連上網路後再打開一次。</p>`}</div>`;
}
/** 書裡的小地圖：把走過的地方連起來，不會動 */
export function MiniMap({ spots }) {
  const box = useRef(), cv = useRef(), { w, h } = useSize(box); useEffect(() => { if (!w || !h) return; let on = true; load().then(async (x) => { const fit = fitCam(spots, w, h, Math.min(w, h) * 0.2), cam = clampCam({ ...fit, s: Math.min(fit.s, 2600) }, w, h), coast = cam.s > 700 ? await x.g.coast(50).catch(() => x.coast) : x.coast; if (!on || !cv.current) return; const el = cv.current, k = Math.min(2, devicePixelRatio || 1), g = el.getContext('2d'), c = inks(el); el.width = w * k; el.height = h * k; g.setTransform(k, 0, 0, k, 0, 0); paintLand(g, cam, w, h, coast, c); const P = spots.map((s) => project(cam, w, h, s.lng, s.lat)); P.forEach((p, i) => i && route(g, P[i - 1], p, c)); const taken = []; for (let i = P.length - 1; i >= 0; i--) pin(g, P[i], c, i === P.length - 1, spots[i].name, w, taken); }, () => {}); return () => { on = false; }; }, [w, h, spots]);
  return html`<div class="mem-map" ref=${box}><canvas ref=${cv} role="img" aria-label=${`走過：${spots.map((s) => s.name).filter(Boolean).join('、')}`} /></div>`;
}

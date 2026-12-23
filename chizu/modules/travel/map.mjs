// 離線地圖：海岸線和城市名用《餘溫》隨附的公有領域資料，不連任何地圖服務，也不會把你要去的地方送出去。
// 用 SVG 畫，顏色跟著主題走。底圖只準到幾公里，所以放大到市區時改成素的底和每公里的格線，只看相對位置。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { Img, IconBtn, cx, useSize, loadCSS } from '../../core/ui.mjs';
import { hasSpot, toLat, toLng, toX, toY } from '../../views/more-geo.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { toneOf } from './data.mjs';
import { km } from './facts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const TURN = 2 * Math.PI, CLOSE = 20000, FAR = 90, NEAR = 420000, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const geo = () => import('../../../os/travel/geo.mjs');
let world = { coast: null, fine: null, cities: null, fail: false };
export const cities = async () => (world.cities ||= await (await geo()).places());
/** 開新的一本時先把底圖抓好，之後沒有網路也看得到 */
export const warm = () => geo().then((g) => Promise.allSettled([g.coast(110), g.coast(50), g.places()])).catch(() => {});
function useWorld(fine) {
  const [w, set] = useState(world);
  useEffect(() => { let live = true; geo().then(async (g) => { const [coast, list, more] = await Promise.all([g.coast(110), g.places(), fine ? g.coast(50) : null]); world = { ...world, coast, cities: list, fine: more || world.fine, fail: false }; if (live) set(world); }).catch(() => live && set((o) => ({ ...o, fail: !o.coast }))); return () => { live = false; }; }, [fine]);
  return w;
}
export function fit(spots, w, h, pad = 40, alone = 5200) {
  const list = spots.filter(hasSpot); if (!list.length) return { x: toX(121), y: toY(23.8), s: 700 }; const wide = Math.max(...list.map((p) => p.lng)) - Math.min(...list.map((p) => p.lng)) > 180, xs = list.map((p) => toX(p.lng < 0 && wide ? p.lng + 360 : p.lng)), ys = list.map((p) => toY(p.lat)), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), dx = x1 - x0, dy = y1 - y0;
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, s: dx + dy < 1e-6 ? alone : clamp(Math.min((w - pad * 2) / (dx || 1e-9), (h - pad * 2) / (dy || 1e-9)), FAR, NEAR) };
}
const spotAt = (cam, w, h, p) => { let d = toX(p.lng) - cam.x; if (d > Math.PI) d -= TURN; else if (d < -Math.PI) d += TURN; return [w / 2 + d * cam.s, h / 2 + (toY(p.lat) - cam.y) * cam.s]; };
/** 海岸線 → SVG 路徑。畫面外的點收到邊上，歐亞大陸那種幾萬個點的也只剩看得到的部分 */
function outline(rings, cam, w, h) {
  const M = 40, least = cam.s > 700 ? 0.5 : 0.9; let d = '';
  for (const { pts, box } of rings || []) for (const turn of [0, -TURN, TURN]) {
    const px = (lng) => w / 2 + (toX(lng) + turn - cam.x) * cam.s, py = (lat) => h / 2 + (toY(lat) - cam.y) * cam.s; if (px(box[2]) < 0 || px(box[0]) > w || py(box[1]) < 0 || py(box[3]) > h) continue; let a = NaN, b = NaN, n = 0, part = '';
    for (let i = 0; i < pts.length; i += 2) { const x = clamp(px(pts[i]), -M, w + M), y = clamp(py(pts[i + 1]), -M, h + M); if (Math.abs(x - a) < least && Math.abs(y - b) < least) continue; part += `${n ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; a = x; b = y; n++; }
    if (n > 2) d += part + 'Z';
  }
  return d;
}
const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000], perKm = (cam) => cam.s / (6371 * Math.cos((toLat(cam.y) * Math.PI) / 180));
function grid(cam, w, h) { const g = perKm(cam) * (STEPS.find((n) => n * perKm(cam) > 44) || 1), ox = (w / 2 - cam.x * cam.s) % g, oy = (h / 2 - cam.y * cam.s) % g; let d = ''; for (let x = ox < 0 ? ox + g : ox; x < w; x += g) d += `M${x.toFixed(1)} 0V${h}`; for (let y = oy < 0 ? oy + g : oy; y < h; y += g) d += `M0 ${y.toFixed(1)}H${w}`; return d; }
/** 大城市先放，撞到別的字或圖釘就不放 */
function namesIn(list, cam, w, h, pins, most) {
  const least = cam.s < 260 ? 9 : cam.s < 900 ? 8 : cam.s < 1800 ? 7 : cam.s < 3200 ? 5 : cam.s < 6000 ? 3 : 0, taken = pins.map(([x, y]) => [x - 20, y - 16, x + 20, y + 16]), out = [];
  for (const c of [...(list || [])].filter((x) => x.size >= least).sort((a, b) => b.size - a.size)) { if (out.length >= most) break; const [x, y] = spotAt(cam, w, h, c), name = c.zh || c.en, half = name.length * 6.5 + 3; if (x < half || x > w - half || y < 14 || y > h - 10) continue; const box = [x - half, y - 12, x + half, y + 7]; if (taken.some((t) => t[0] < box[2] && t[2] > box[0] && t[1] < box[3] && t[3] > box[1])) continue; taken.push(box); out.push({ id: c.id, name, x, y }); }
  return out;
}
/** 圖釘旁邊寫上地名：先放下面，再試上面，都會撞到就不寫 */
function tagsIn(list, dots, w, h) {
  const taken = dots.map(([x, y]) => [x - 12, y - 12, x + 12, y + 12]), out = [];
  list.forEach((s, i) => { if (!s.title) return; const [x, y] = dots[i], half = Math.min(s.title.length, 9) * 6.5 + 3; for (const dy of [27, -18]) { const cx = clamp(x, half + 4, w - half - 4), box = [cx - half, y + dy - 12, cx + half, y + dy + 4]; if (y + dy < 14 || y + dy > h - 6 || taken.some((t) => t[0] < box[2] && t[2] > box[0] && t[1] < box[3] && t[3] > box[1])) continue; taken.push(box); out.push({ id: s.id, name: s.title.slice(0, 9), x: cx, y: y + dy }); return; } });
  return out;
}
/** 走過的線：很遠的一段（飛機）畫成弧 */
const line = (list, dots) => dots.reduce((d, [x, y], i) => { if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`; const [a, b] = dots[i - 1], far = km(list[i - 1], list[i]) > 400, r = Math.hypot(x - a, y - b) * 0.18; return d + (far ? `Q${((a + x) / 2).toFixed(1)} ${((b + y) / 2 - r).toFixed(1)} ` : 'L') + `${x.toFixed(1)} ${y.toFixed(1)}`; }, '');

/** spots：[{ id, lat, lng, n（圖釘上的字）, title, on, dim }]；named 在旁邊寫地名；live 可以拖拉縮放；onPick(座標) 點地圖選位置 */
export function MapView({ spots = [], route = false, live = false, onPick, onSpot, label = '地圖', names = 7, plain = false, named = false, alone, center, class: cls }) {
  const ref = useRef(null), { w, h } = useSize(ref), list = spots.filter(hasSpot), key = list.map((s) => `${s.lat},${s.lng}`).join('|') + (center ? `@${center.lat},${center.lng}` : ''), [own, setOwn] = useState(null), base = useMemo(() => { const f = fit(list.length ? list : center ? [center] : [], w || 300, h || 200, plain ? 26 : 40, alone); return plain && alone ? { ...f, s: Math.min(f.s, alone) } : f; }, [key, w, h, alone]), cam = own || base, fine = cam.s > 700, g = useWorld(fine), close = cam.s > CLOSE;
  useEffect(() => { if (!onPick) setOwn(null); }, [key, w, h]);
  const land = useMemo(() => (w && !close ? outline((fine && g.fine ? g.fine : g.coast)?.land, cam, w, h) : ''), [w, h, cam, g]), lakes = useMemo(() => (w && !close && cam.s > 300 ? outline((fine && g.fine ? g.fine : g.coast)?.lakes, cam, w, h) : ''), [w, h, cam, g]);
  const dots = list.map((s) => spotAt(cam, w, h, s)), tags = w && named ? tagsIn(list, dots, w, h) : [], labels = w && !plain ? namesIn(g.cities, cam, w, h, dots, names) : [], bar = STEPS.find((n) => n * perKm(cam) >= 46) || 5000, hand = useHand(ref, live, cam, setOwn, w, h, onPick);
  const zoom = (k) => setOwn({ ...cam, s: clamp(cam.s * k, FAR, NEAR) });
  return html`<div ref=${ref} class=${cx('tv-map', live && 'is-live', close && 'is-close', cls)} role=${live ? 'application' : 'img'} aria-label=${label} ...${hand}>${w > 0 && html`<svg width=${w} height=${h} aria-hidden="true">${close ? html`<path class="tv-grid" d=${grid(cam, w, h)} />` : html`<path class="tv-land" d=${land} fill-rule="evenodd" /><path class="tv-lake" d=${lakes} fill-rule="evenodd" />`}${route && dots.length > 1 && html`<path class="tv-route" d=${line(list, dots)} />`}${labels.map((c) => html`<text key=${c.id} x=${c.x} y=${c.y}>${c.name}</text>`)}${tags.map((c) => html`<text key=${'t' + c.id} class="is-tag" x=${c.x} y=${c.y}>${c.name}</text>`)}</svg>
    ${list.map((s, i) => { const [x, y] = dots[i]; if (x < -20 || y < -20 || x > w + 20 || y > h + 20) return null; const at = { left: x + 'px', top: y + 'px' }, c = cx('tv-pin', s.on && 'is-on', s.dim && 'is-dim', !s.n && 'is-dot'); return onSpot && s.id ? html`<button type="button" key=${s.id} class=${c} style=${at} aria-label=${s.title} onClick=${() => onSpot(s.id)}>${s.n}</button>` : html`<i key=${s.id || i} class=${c} style=${at}>${s.n}</i>`; })}
    ${!plain && html`<span class="tv-scale" style=${{ width: bar * perKm(cam) + 'px' }}>${bar < 1 ? `${bar * 1000} 公尺` : `${bar} 公里`}</span>`}${live && html`<span class="tv-zoom" data-nodrag><${IconBtn} n="plus" label="放大" onClick=${() => zoom(1.8)} /><${IconBtn} n="minus" label="縮小" onClick=${() => zoom(1 / 1.8)} /></span>`}${g.fail && !plain && html`<p class="tv-off">底圖連上網路一次之後就會存在這台裝置</p>`}`}</div>`;
}
/** 拖一下移動、兩指或滾輪縮放、點一下選位置 */
function useHand(ref, live, cam, setCam, w, h, onPick) {
  const now = useRef(null), touches = useRef(new Map()); now.current = { cam, w, h };
  const at = (e) => { const r = ref.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, around = (px, py, k) => { const { cam: c, w: a, h: b } = now.current, s = clamp(c.s * k, FAR, NEAR), x = c.x + (px - a / 2) / c.s, y = c.y + (py - b / 2) / c.s; return { s, x: x - (px - a / 2) / s, y: y - (py - b / 2) / s }; };
  useEffect(() => { const el = ref.current; if (!live || !el) return; const wheel = (e) => { e.preventDefault(); setCam(around(...at(e), Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)))); }; el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel); }, [live]);
  if (!live) return {}; const span = (m) => { const [a, b] = [...m.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  return {
    onPointerDown: (e) => { if (e.target.closest('button')) return; const [x, y] = at(e); touches.current.set(e.pointerId, { x, y }); if (touches.current.size === 1) touches.current.from = { x, y, moved: false }; try { ref.current.setPointerCapture(e.pointerId); } catch { /* 指標已經放開 */ } },
    onPointerMove: (e) => { const m = touches.current, p = m.get(e.pointerId); if (!p) return; const [x, y] = at(e), c = now.current.cam; if (m.size === 1) { if (Math.hypot(x - m.from.x, y - m.from.y) > 5) m.from.moved = true; if (m.from.moved) setCam({ ...c, x: c.x - (x - p.x) / c.s, y: clamp(c.y - (y - p.y) / c.s, -2.6, 2.6) }); m.set(e.pointerId, { x, y }); } else { m.from.moved = true; const was = span(m); m.set(e.pointerId, { x, y }); const [a, b] = [...m.values()]; if (was > 4) setCam(around((a.x + b.x) / 2, (a.y + b.y) / 2, span(m) / was)); } },
    onPointerUp: (e) => { const m = touches.current, one = m.size === 1 && m.has(e.pointerId) && !m.from.moved; m.delete(e.pointerId); if (one && onPick) { const [x, y] = at(e), { cam: c, w: a, h: b } = now.current; onPick({ lng: +toLng(c.x + (x - a / 2) / c.s).toFixed(5), lat: +toLat(c.y + (y - b / 2) / c.s).toFixed(5) }); } }, onPointerCancel: (e) => touches.current.delete(e.pointerId)
  };
}
/** 一本的封面：自己放的照片，沒有就印上那個地方的海岸線 */
export function Cover({ t, class: c }) { const id = photoOf(t); return html`<span class=${cx('tv-cover t-' + toneOf(t), c)}>${id ? html`<${Img} id=${id} />` : html`<${MapView} plain spots=${t.spots || []} route alone=${2600} label=${`${t.place || t.title}的地圖`} />`}</span>`; }

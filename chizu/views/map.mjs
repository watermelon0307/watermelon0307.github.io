// 地圖：每一筆在哪裡。底圖只有海岸線和城市名，資料就在網站裡，不連外部圖資、沒網路也能看。
// 只有地名沒有座標的，認得出城市就先放在那個城市，標成「大概」；認不出來的列在下面讓人自己放。
import { html, useState, useRef, useMemo, useEffect, useLayoutEffect } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Btn, Search, popover, menu, useSize, reduced } from '../core/ui.mjs';
import { shownFields } from './source.mjs';
import { tickOf } from './list.mjs';
import { NONE, nameOf, colorField, toneOf, ColorPick, setPanel, write, ItemRow, itemMenu, pointAt } from './more-parts.mjs';
import { toX, toY, project, unproject, clampCam, zoomAt, fitCam, cluster, hasSpot, guessCity, nearestCity, findCities } from './more-geo.mjs';

setPanel('map', ColorPick);
const geo = () => import('../../os/travel/geo.mjs'), cams = new Map();
let cityList = null;
/** 城市表與海岸線：用到地圖才載入，載不到可以再試 */
function useGeo() {
  const [g, set] = useState({ cities: cityList, coast: null, fail: false }), load = () => geo().then(async (m) => { const [c, coast] = await Promise.all([m.places(), m.coast(110)]); cityList = c; set({ cities: c, coast, fine: null, fail: false, m }); }).catch(() => set((o) => ({ ...o, fail: true })));
  useEffect(() => { load(); }, []); return [g, load, () => g.m && !g.fine && !g.asked && (g.asked = true, g.m.coast(50).then((fine) => set((o) => ({ ...o, fine }))).catch(() => {}))];
}

export default function MapView(p) {
  const { source, view, items, patch, create, open, readonly, narrow, auto } = p, field = source.field(view.place), box = useRef(), canvas = useRef(), dim = useSize(box), [g, retry, needFine] = useGeo(), [cam, setCam] = useState(cams.get(view.id) || null), [placing, setPlacing] = useState(null), look = useRef(); look.current = cam;
  const paint = colorField(source, view), { spots, lost } = useMemo(() => locate(source, field, items, g.cities), [items, source, field, g.cities]), w = dim.w, h = dim.h;
  useLayoutEffect(() => { if (w && h && !look.current && g.cities) move(fitCam(spots, w, h)); }, [w, h, g.cities]);
  const move = (next) => { cams.set(view.id, next); setCam(next); };
  const glide = (to) => { if (reduced.value) { move(to); return; } const from = look.current, t0 = performance.now(), step = (t) => { const k = Math.min(1, (t - t0) / 260), e = 1 - (1 - k) ** 3; move({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, s: from.s * (to.s / from.s) ** e }); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
  useEffect(() => { if (cam?.s > 700) needFine(); }, [cam?.s > 700, g.coast]);
  useBase(canvas, cam, w, h, g);
  usePan(box, { look, move, w, h, auto, tap: (x, y) => placing && put(x, y), hold: (x, y, cx0, cy0) => !readonly && !placing && source.create && menu(pointAt(cx0, cy0), [{ label: '在這裡新增', icon: 'plus', run: () => { const made = create({ [field.id]: placeAt(x, y) }); if (made) open(made); } }]) });

  const placeAt = (x, y, name) => { const q = unproject(look.current, w, h, x, y), near = g.cities && nearestCity(g.cities, q.lat, q.lng); return { name: name || near?.zh || '地圖上的一點', lat: +q.lat.toFixed(5), lng: +q.lng.toFixed(5) }; };
  const put = (x, y) => { const o = placing; setPlacing(null); write(source, [{ id: o.id, field: field.id, value: placeAt(x, y, source.get(o, field.id)?.name) }], `放好「${nameOf(source, o)}」`); };
  const setCity = (o, c) => write(source.again?.() || source, [{ id: o.id, field: field.id, value: { name: source.get(o, field.id)?.name || c.zh, lat: c.lat, lng: c.lng } }], `放到${c.zh}`);
  const zoom = (k) => glide(zoomAt(look.current, w, h, w / 2, h / 2, k)), all = () => glide(fitCam(spots, w, h));

  const dots = cam && w ? spots.map((q) => { const [x, y] = project(cam, w, h, q.lng, q.lat); return { ...q, x, y }; }).filter((q) => q.x > -30 && q.x < w + 30 && q.y > -30 && q.y < h + 40) : NONE, pins = cluster(dots, 38);
  const pick = (e, c) => { const far = Math.max(...c.list.map((q) => Math.abs(q.lng - c.list[0].lng) + Math.abs(q.lat - c.list[0].lat))); if (c.list.length > 1 && far > 0.02 && look.current.s < 40000) { const to = fitCam(c.list, w, h, 90); if (to.s > look.current.s * 1.3) { glide(to); return; } } popover(e, ({ close }) => html`<${Here} p=${p} ids=${c.list.map((q) => q.item.id)} field=${field} close=${close} onKeep=${(o, c2) => setCity(o, c2)} />`, { width: 300, cls: 'vw-pop is-panel' }); };
  return html`<div class=${cx('mv-mp', auto && 'is-auto', placing && 'is-put')}><div class="mv-mp-b" ref=${box} tabindex="0" role="application" aria-label=${`地圖，${spots.length} 筆。方向鍵移動，加號減號縮放`} onKeyDown=${(e) => { const d = { ArrowLeft: [-80, 0], ArrowRight: [80, 0], ArrowUp: [0, -80], ArrowDown: [0, 80] }[e.key], c = look.current; if (e.target !== box.current || !c) return; if (d) { e.preventDefault(); move(clampCam({ ...c, x: c.x + d[0] / c.s, y: c.y + d[1] / c.s }, w, h)); } else if (e.key === '+' || e.key === '=') zoom(1.6); else if (e.key === '-') zoom(1 / 1.6); else if (e.key === 'Escape') setPlacing(null); }}>
      <canvas ref=${canvas} aria-hidden="true" />${pins.map((c) => { const one = c.list[0], tone = toneOf(source, paint, one.item), many = c.list.length > 1; return html`<button type="button" key=${one.item.id} class=${cx('mv-pin', tone.class, many && 'is-many', one.rough && !many && 'is-rough')} data-nodrag style=${{ ...tone.style, transform: `translate(${Math.round(c.x)}px,${Math.round(c.y)}px)` }} aria-label=${many ? `這裡有 ${c.list.length} 筆` : nameOf(source, one.item)} onClick=${(e) => pick(e, c)} onContextMenu=${(e) => !many && itemMenu(e, p, one.item)}>${many ? html`<b>${c.list.length}</b>` : html`<i /><span>${nameOf(source, one.item)}</span>`}</button>`; })}</div>
    ${placing && html`<div class="mv-tipbar"><span>點一下地圖，放「${nameOf(source, placing)}」</span><${Btn} size="s" onClick=${() => setPlacing(null)}>取消</${Btn}></div>`}${g.fail && html`<div class="mv-tipbar"><span>底圖沒有載入成功，點的位置還是對的。</span><${Btn} size="s" onClick=${retry}>再試一次</${Btn}></div>`}
    <div class="mv-mp-z" role="group" aria-label="縮放"><${IconBtn} n="plus" size="s" label="放大" onClick=${() => zoom(1.8)} /><${IconBtn} n="minus" size="s" label="縮小" onClick=${() => zoom(1 / 1.8)} /><${IconBtn} n="corners-out" size="s" label="看全部" onClick=${all} /></div>
    ${!items.length && html`<div class="mv-float">${p.empty}</div>`}${lost.length > 0 && html`<button type="button" class="mv-un-bar" onClick=${(e) => popover(e, ({ close }) => html`<${Lost} p=${p} field=${field} ids=${lost.map((o) => o.id)} cities=${g.cities || NONE} onCity=${setCity} onPut=${(o) => { close(); setPlacing(o); }} />`, { width: 340, cls: 'vw-pop is-panel' })}><${Icon} n="map-pin-off" /><span>還沒放上地圖</span><b>${lost.length}</b><${Icon} n="caret-up" class="mv-un-c" /></button>`}</div>`;
}

/** 有座標的、認得出城市的、放不上去的 */
function locate(source, field, items, cities) {
  const spots = [], lost = []; for (const item of items) { const v = source.get(item, field.id); if (hasSpot(v)) spots.push({ item, lat: v.lat, lng: v.lng }); else { const c = v?.name && cities && guessCity(v.name, cities); if (c) spots.push({ item, lat: c.lat, lng: c.lng, rough: c }); else lost.push(item); } } return { spots, lost };
}

// ---------- 底圖 ----------
function useBase(canvas, cam, w, h, g) {
  const [turn, setTurn] = useState(0);
  useEffect(() => { let t = 0; const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => setTurn((n) => n + 1), 60); }); mo.observe(document.documentElement, { attributes: true }); return () => { mo.disconnect(); clearTimeout(t); }; }, []);
  useLayoutEffect(() => {
    const el = canvas.current; if (!el || !cam || !w || !h) return; const k = Math.min(2, devicePixelRatio || 1); if (el.width !== Math.round(w * k) || el.height !== Math.round(h * k)) { el.width = Math.round(w * k); el.height = Math.round(h * k); el.style.width = w + 'px'; el.style.height = h + 'px'; }
    const css = getComputedStyle(el), color = (n) => css.getPropertyValue(n).trim(), c = el.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h); const coast = cam.s > 700 && g.fine ? g.fine : g.coast; if (!coast) return;
    const draw = (list) => { c.beginPath(); for (const p of list) for (const turnX of [-2 * Math.PI, 0, 2 * Math.PI]) shape(c, p, cam, w, h, turnX, cam.s > 700 ? 0.6 : 1.2); };
    draw(coast.land); c.fillStyle = color('--mv-land'); c.fill('evenodd'); c.lineWidth = 1; c.strokeStyle = color('--mv-coast'); c.lineJoin = 'round'; c.stroke(); if (cam.s > 300) { draw(coast.lakes); c.fillStyle = color('--mv-sea'); c.fill(); }
    if (g.cities) names(c, g.cities, cam, w, h, color('--ink-3'), css.fontFamily);
  }, [cam, w, h, g.coast, g.fine, g.cities, turn]);
}
/** 一塊陸地。不在畫面裡就跳過，太近的點不畫 */
function shape(c, { pts, box }, cam, w, h, turnX, least) {
  const px = (lng) => w / 2 + (toX(lng) + turnX - cam.x) * cam.s, x0 = px(box[0]), x1 = px(box[2]); if (x1 < 0 || x0 > w) return; const y0 = h / 2 + (toY(box[3]) - cam.y) * cam.s, y1 = h / 2 + (toY(box[1]) - cam.y) * cam.s; if (y1 < 0 || y0 > h || (x1 - x0 < 1 && y1 - y0 < 1)) return;
  let a = 0, b = 0; for (let i = 0; i < pts.length; i += 2) { const x = px(pts[i]), y = h / 2 + (toY(pts[i + 1]) - cam.y) * cam.s; if (i && i < pts.length - 2 && Math.abs(x - a) < least && Math.abs(y - b) < least) continue; if (i) c.lineTo(x, y); else c.moveTo(x, y); a = x; b = y; } c.closePath();
}
/** 城市名：越放大出現越多，會撞到別人的就不寫 */
function names(c, cities, cam, w, h, ink, font) {
  const least = cam.s < 260 ? 9 : cam.s < 900 ? 8 : cam.s < 1800 ? 7 : cam.s < 3200 ? 5 : cam.s < 6000 ? 3 : 0, most = Math.max(12, Math.round((w * h) / 26000)), put = []; c.font = `12px ${font}`; c.fillStyle = ink; c.textBaseline = 'middle';
  for (const q of [...cities].filter((x) => x.size >= least).sort((a, b) => b.size - a.size)) { const [x, y] = project(cam, w, h, q.lng, q.lat); if (x < 4 || y < 10 || x > w - 20 || y > h - 10 || put.length > most) continue; const t = q.zh, r = [x - 4, y - 9, x + 10 + c.measureText(t).width, y + 9]; if (put.some((o) => o[0] < r[2] && o[2] > r[0] && o[1] < r[3] && o[3] > r[1])) continue; put.push(r); c.beginPath(); c.arc(x, y, 1.6, 0, 7); c.fill(); c.fillText(t, x + 6, y); }
}

/** 拖曳、捏合、滾輪；點一下和按住不放交給外面 */
function usePan(ref, o) {
  const now = useRef(); now.current = o;
  useEffect(() => {
    const el = ref.current, on = new Map(); let start = null, moved = false, timer = 0; const at = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, mid = () => { const l = [...on.values()]; return { x: l.reduce((s, q) => s + q[0], 0) / l.length, y: l.reduce((s, q) => s + q[1], 0) / l.length, d: l.length > 1 ? Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) : 0 }; };
    const down = (e) => { if (e.button || e.target.closest('button')) return; on.set(e.pointerId, at(e)); el.setPointerCapture(e.pointerId); start = { ...mid(), cam: now.current.look.current }; if (on.size === 1) { moved = false; const [x, y] = at(e); timer = e.pointerType === 'mouse' ? 0 : setTimeout(() => { if (!moved && on.size === 1) { moved = true; now.current.hold?.(x, y, e.clientX, e.clientY); } }, 480); } else { moved = true; clearTimeout(timer); } };
    const go = (e) => { if (!on.has(e.pointerId) || !start?.cam) return; on.set(e.pointerId, at(e)); const m = mid(), { w, h } = now.current; if (!moved && Math.hypot(m.x - start.x, m.y - start.y) < 5) return; moved = true; clearTimeout(timer); let c = start.cam; if (on.size > 1 && start.d) c = zoomAt(c, w, h, start.x, start.y, m.d / start.d); now.current.move(clampCam({ ...c, x: c.x - (m.x - start.x) / c.s, y: c.y - (m.y - start.y) / c.s }, w, h)); };
    const up = (e) => { if (!on.delete(e.pointerId)) return; clearTimeout(timer); if (on.size) { start = { ...mid(), cam: now.current.look.current }; return; } if (!moved && e.type === 'pointerup') now.current.tap?.(...at(e)); start = null; };
    const wheel = (e) => { const { w, h, auto, look, move } = now.current; if ((auto && !e.ctrlKey && !e.metaKey) || !look.current) return; e.preventDefault(); move(zoomAt(look.current, w, h, ...at(e), Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 16 : 1))) * (e.ctrlKey ? 0.01 : 0.0035)))); };
    const twice = (e) => { const { w, h, look, move } = now.current; if (!e.target.closest('button') && look.current) move(zoomAt(look.current, w, h, ...at(e), 1.8)); }, right = (e) => { if (e.target.closest('button')) return; e.preventDefault(); if (e.pointerType !== 'touch') now.current.hold?.(...at(e), e.clientX, e.clientY); };
    for (const [k, f, opt] of [['pointerdown', down], ['pointermove', go], ['pointerup', up], ['pointercancel', up], ['wheel', wheel, { passive: false }], ['dblclick', twice], ['contextmenu', right]]) el.addEventListener(k, f, opt); return () => { clearTimeout(timer); for (const [k, f] of [['pointerdown', down], ['pointermove', go], ['pointerup', up], ['pointercancel', up], ['wheel', wheel], ['dblclick', twice], ['contextmenu', right]]) el.removeEventListener(k, f); };
  }, []);
}

/** 點圖釘：這裡有哪些。位置是猜的時候說一聲，可以直接記下來 */
function Here({ p, ids, field, close, onKeep }) {
  const source = p.source.again?.() || p.source, list = ids.map((id) => source.item(id)).filter(Boolean), one = list.length === 1 && list[0], v = one && source.get(one, field.id), guess = one && !hasSpot(v) && cityList && guessCity(v?.name, cityList), live = { ...p, source, open: (o) => { close(); p.open(o); } }, tick = tickOf(source);
  return html`<div class="vw-panel"><header><h3>${one ? v?.name || '地點' : `這裡有 ${list.length} 筆`}</h3></header><div class="mv-irs">${list.map((o) => html`<${ItemRow} key=${o.id} p=${live} item=${o} tick=${tick} tone=${toneOf(source, colorField(source, p.view), o)} fields=${shownFields(source, p.view).filter((f) => f.id !== field.id).slice(0, 2)} />`)}</div>${guess && html`<p class="vw-hint">只寫了地名，先放在${guess.zh}。</p>${!p.readonly && html`<${Btn} size="s" onClick=${() => { onKeep(one, guess); close(); }}>就是這裡</${Btn}>`}`}</div>`;
}
/** 還沒放上地圖的：選城市，或自己在地圖上點 */
function Lost({ p, field, ids, cities, onCity, onPut }) {
  const source = p.source.again?.() || p.source, [at, setAt] = useState(null), [q, setQ] = useState(''), list = ids.map((id) => source.item(id)).filter((o) => o && !hasSpot(source.get(o, field.id)));
  if (at) return html`<div class="vw-panel mv-un-p"><header><h3>「${nameOf(source, at)}」在哪裡</h3><${IconBtn} n="x" size="s" label="取消" onClick=${() => setAt(null)} /></header><${Search} value=${q} onInput=${setQ} placeholder="找城市" auto /><div class="mv-irs">${findCities(cities, q, 30).map((c) => html`<button type="button" class="mv-cty" key=${c.id} onClick=${() => { onCity(at, c); setAt(null); setQ(''); }}><b>${c.zh}</b><small>${c.en}</small></button>`)}${q && !findCities(cities, q, 1).length && html`<p class="vw-hint">找不到這個城市，換個寫法，或直接點地圖放。</p>`}</div><${Btn} size="s" icon="map-pin" block onClick=${() => onPut(at)}>在地圖上點</${Btn}></div>`;
  return html`<div class="vw-panel mv-un-p"><header><h3>還沒放上地圖</h3></header>${list.length ? list.map((o) => html`<div class="mv-ir" key=${o.id}><button type="button" class="mv-ir-b" onClick=${() => p.open(o)}><b>${nameOf(source, o)}</b>${source.get(o, field.id)?.name && html`<span class="mv-ir-m">${source.get(o, field.id).name}</span>`}</button>${!p.readonly && html`<${Btn} size="s" icon="map-pin" onClick=${() => setAt(o)}>放上去</${Btn}>`}</div>`) : html`<p class="vw-hint">都放好了。</p>`}</div>`;
}

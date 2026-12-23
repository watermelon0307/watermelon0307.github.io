// 島：習慣有幾個，島就長多大。每個習慣是站在草地上的一樣東西，點它就是打卡。
import { html, useMemo, useRef, useState, useLayoutEffect } from '../../core/lib.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { Icon, cx, usePress, loadCSS } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import { drawArt, artFor } from './art.mjs';
import { hit, habitMenu } from './acts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// 固定的亂數：同一個習慣每次都站在同一個地方
const seed = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ (h >>> 13)) >>> 0) / 4294967296; };
// 每一排幾個：一排多一排少交錯著站，才像隨意長的；湊不齊就平均分，不會剩一個孤零零在最後
export function rowsFor(n, max) {
  const cols = Math.min(max, n <= 2 ? n : n <= 6 ? 3 : n <= 11 ? 4 : max); if (n <= cols) return [n];
  for (const wide of [true, false]) { const out = []; let left = n, w = wide; while (left > 0) { const c = w ? cols : cols - 1; out.push(c); left -= c; w = !w; } if (!left && cols > 2) return out; }
  const rows = Math.ceil(n / cols), base = Math.floor(n / rows), more = n - base * rows; return Array.from({ length: rows }, (_, i) => base + (i < more ? 1 : 0));
}
export function plan(ids, width) {
  const small = width < 520, max = small ? 3 : width < 760 ? 4 : 5, rows = rowsFor(ids.length, max), most = Math.max(...rows), side = small ? 30 : 60, cw = Math.min(small ? 122 : 172, (width - side * 2) / most), art = Math.min(small ? 100 : 132, cw - (small ? 4 : 22)), rh = art + (small ? 48 : 46), top = small ? 34 : 44, H = Math.max(small ? 300 : 380, top + rows.length * rh + (small ? 56 : 72)), y0 = (H - rows.length * rh) / 2 - 6, at = []; let i = 0;
  rows.forEach((c, r) => { for (let k = 0; k < c; k++, i++) { const rnd = seed(ids[i]), j = small ? 5 : 12; at.push({ id: ids[i], x: width / 2 + (k - (c - 1) / 2) * cw + (c === 1 && rows.length > 1 ? (r % 2 ? -1 : 1) * cw * 0.3 : 0) + (rnd() - 0.5) * j * 2, y: y0 + r * rh + (rnd() - 0.5) * j }); } });
  return { rows, cw, art, rh, W: width, H, y0, at, shore: shore(rows, { cw, rh, y0, W: width, pad: small ? 8 : 26, art }) };
}
// 海岸線：沿著每一排的寬度走一圈，加一點起伏，再順成一條圓滑的線
function shore(rows, { cw, rh, y0, W, pad, art }) {
  const rnd = seed('shore' + rows.join()), wob = (n) => (rnd() - 0.5) * n, own = rows.map((c) => Math.max(c * cw, cw * 1.6) / 2 + pad), widest = Math.min(Math.max(...own), W / 2 - 24), half = own.map((h) => Math.min(widest, h * 0.4 + widest * 0.6)), right = [], left = [], end = y0 + rows.length * rh;
  half.forEach((h, r) => { for (const f of [0.28, 0.82]) { const y = y0 + (r + f) * rh; right.push([W / 2 + h + wob(12), y + wob(8)]); left.unshift([W / 2 - h + wob(12), y + wob(8)]); } });
  const cap = (y, h) => [[W / 2 - h * 0.52, y + wob(6)], [W / 2 + h * 0.5, y + wob(8)]], t = cap(y0 + art * 0.04, half[0]), b = cap(end + pad * 0.6 + 8, half.at(-1)).reverse(), p = [...t, ...right, ...b, ...left], q = (a, c, d, e, k = 0.19) => `C${(c[0] + (d[0] - a[0]) * k).toFixed(1)} ${(c[1] + (d[1] - a[1]) * k).toFixed(1)} ${(d[0] - (e[0] - c[0]) * k).toFixed(1)} ${(d[1] - (e[1] - c[1]) * k).toFixed(1)} ${d[0].toFixed(1)} ${d[1].toFixed(1)}`;
  return `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}` + p.map((c, i) => q(p[(i + p.length - 1) % p.length], c, p[(i + 1) % p.length], p[(i + 2) % p.length])).join('') + 'Z';
}
function Ground({ p }) {
  const rnd = seed('sea' + p.at.length), wave = (x, y) => `M${x} ${y}q5-5 10 0t10 0`, waves = [[0.05, 0.1], [0.9, 0.07], [0.03, 0.62], [0.93, 0.5], [0.08, 0.94], [0.86, 0.92], [0.5, 0.975]].map(([x, y]) => wave(p.W * x - 6 + rnd() * 8, p.H * y)), grass = Array.from({ length: Math.min(14, 3 + p.at.length) }, (_, i) => { const a = p.at[i % p.at.length]; return [a.x + (rnd() - 0.5) * p.cw * 0.9, a.y + p.rh * (0.06 + rnd() * 0.16)]; });
  return html`<svg class="hab-land" viewBox=${`0 0 ${p.W} ${p.H}`} aria-hidden="true"><path class="hab-waves" d=${waves.join('')} /><path class="hab-foam" d=${p.shore} /><path class="hab-side" d=${p.shore} transform="translate(0 9)" /><path class="hab-sand" d=${p.shore} /><path class="hab-grass" d=${p.shore} /><path class="hab-tuft" d=${grass.map(([x, y]) => `M${x.toFixed(1)} ${y.toFixed(1)}q0-4-2-5.500m5 5.500q0-5 .6-7m3.600 7q0-4 2-5`).join('')} />${p.at.map((a) => html`<ellipse key=${a.id} class="hab-shade" cx=${a.x.toFixed(1)} cy=${(a.y + p.art * 0.905).toFixed(1)} rx=${(p.art * 0.36).toFixed(1)} ry=${(p.art * 0.055).toFixed(1)} />`)}</svg>`;
}
export const ArtView = ({ h, id, lv, size, off, class: c }) => html`<svg class=${cx('hab-art', off && 'is-off', c)} viewBox="0 0 96 96" width=${size} height=${size} style=${{ '--hk-main': h?.color || 'var(--matcha)' }} aria-hidden="true" dangerouslySetInnerHTML=${{ __html: drawArt(id || h?.art || artFor(h ? titleOf(h) : ''), lv ?? L.levelOf(L.grown(h))) }} />`;
function Thing({ h, a, p, list, edit }) {
  const T = today(), s = L.stateOf(h, T), part = s === 'todo' && L.valueOn(h, T) > 0, [pop, setPop] = useState(0), text = L.progressText(h, T), press = usePress((at) => habitMenu(h, at, { edit, list }), (e) => { if (hit(h, e.currentTarget)) { setPop(Date.now()); navigator.vibrate?.(8); } });
  return html`<button type="button" class=${cx('hab-t', 'is-' + s, part && 'is-part')} style=${{ left: a.x - p.cw / 2 + 'px', top: a.y + 'px', width: p.cw + 'px', '--hk-main': h.color || 'var(--matcha)' }} aria-pressed=${s === 'done'} aria-label=${`${titleOf(h)}，${s === 'done' ? '做到了' : ''}${text}`} ...${press}>
    <span class="hab-a" key=${pop} data-pop=${pop ? '' : undefined}><${ArtView} h=${h} size=${p.art} off=${s === 'todo' || s === 'over' || s === 'skip'} />${pop > 0 && html`<i class="hab-spark">${[0, 1, 2, 3, 4, 5].map((i) => html`<b key=${i} style=${{ '--a': i * 60 + 'deg' }} />`)}</i>`}</span><span class="hab-n"><b>${s === 'done' && !h.avoid && html`<${Icon} n="check" />`}${titleOf(h)}</b>${(text !== '做了' && text !== '還沒做') && html`<small>${text}</small>`}</span></button>`;
}
export function Island({ list, edit }) {
  const box = useRef(null), [w, setW] = useState(0); useLayoutEffect(() => { const el = box.current, f = () => setW(Math.floor(el.clientWidth)); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []);
  const key = list.map((h) => h.id).join(), p = useMemo(() => (w && list.length ? plan(list.map((h) => h.id), w) : null), [key, w]);
  return html`<div class="hab-sea" ref=${box} style=${{ height: p ? p.H + 'px' : '300px' }}>${p && html`<${Ground} p=${p} />${p.at.map((a, i) => html`<${Thing} key=${a.id} h=${list[i]} a=${a} p=${p} list=${list} edit=${edit} />`)}`}</div>`;
}

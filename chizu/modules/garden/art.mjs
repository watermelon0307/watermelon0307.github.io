// 把 draw.mjs 的圖形畫到畫面上：一盆植物，剛澆水的時候有水滴下來、葉子晃一下。
import { html, useMemo } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { cx, loadCSS } from '../../core/ui.mjs';
import { inkOf } from '../home/life/kit.mjs';
import { growth } from './care.mjs';
import { wet } from './data.mjs';
import { drawPlant } from './draw.mjs';
import { careOf } from './species.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const put = ([t, a], i) => html`<${t} key=${i} ...${a} />`;
export function Plant({ p, size = 120, label }) {
  const s = careOf(p), shape = p.shape || s.shape, grow = growth(p, today()), art = useMemo(() => { const d = drawPlant({ shape, seed: p.id || p.species || 'new', grow, bloom: s.bloom, pot: p.pot }); return { ...d, plant: d.plant.map(put), pot: d.pot.map(put) }; }, [shape, p.id, p.pot, grow, s.bloom]), on = p.id && wet.value.has(p.id);
  return html`<svg class=${cx('gd-art', on && 'is-wet')} viewBox="0 0 120 154" width=${size} height=${Math.round(size * 154 / 120)} style=${p.color ? { '--pot': inkOf(p.color) } : undefined} role="img" aria-label=${label || p.title || s.name}><g transform=${art.transform}><g class="gd-leaves">${art.plant}</g></g>${art.pot}${on && html`<g class="gd-rain">${[34, 48, 60, 73, 86].map((x, i) => html`<path key=${x} style=${{ animationDelay: i * 0.13 + 's' }} d=${`M${x} 6c-3 5 -4.4 7 -4.4 9.4a4.4 4.4 0 0 0 8.8 0c0 -2.4 -1.4 -4.4 -4.4 -9.4z`} />`)}</g>`}</svg>`;
}
export const PotIcon = ({ pot, color }) => html`<svg class="gd-art" viewBox="22 102 76 52" width="52" height="36" style=${color ? { '--pot': inkOf(color) } : undefined} aria-hidden="true">${drawPlant({ shape: 'grass', pot }).pot.map(put)}</svg>`;

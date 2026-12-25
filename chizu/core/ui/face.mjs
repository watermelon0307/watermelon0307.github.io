// 芝芝的臉和情境圖。畫法在 mascot/，用到才載入；還沒載入、或關掉「顯示芝芝吉祥物」時放圖示，版面不會跳。
import { html, useState, useEffect } from '../lib.mjs';
import { settings } from '../settings.mjs';
import { Icon } from './base.mjs';
export const mascotOn = () => settings.get('mascot.show', true);
let M = null, S = null;
const useLate = (get, load) => { const [v, set] = useState(get); useEffect(() => { if (v) return; let live = true; load().then((m) => { if (live) set(m); }, () => {}); return () => { live = false; }; }, []); return v; };
export function Face({ mood = 'idle', size = 40, persona, class: c }) {
  const v = useLate(() => M, () => import('../../mascot/index.mjs').then((m) => (M = m))), other = persona && persona.id !== 'chizu';
  return html`<span class=${`cz-face ${c || ''}`} style=${{ '--av': size + 'px', '--tc': persona?.color }} aria-hidden="true">${other ? html`<${Icon} n=${persona.icon} />` : v?.ChizuFace && mascotOn() ? html`<${v.ChizuFace} mood=${mood} size=${size} />` : html`<${Icon} n="cat" />`}</span>`;
}
// 情境：給 scene 就畫那一種（done、focus、blank、boxed、night、stored、busy、oops）；只給 icon 就讓芝芝拿著畫了圖示的牌子
const AUTO = { 'cloud-slash': 'oops', 'cloud-off': 'oops', 'warning-circle': 'oops', note: 'blank' }, HOLD = ['hold', 'peek', 'stand'];
const poseOf = (icon) => HOLD[[...String(icon)].reduce((n, c) => n + c.charCodeAt(0), 0) % 3];
export function Art({ scene, icon, size = 116 }) {
  const v = useLate(() => S, () => import('../../mascot/scenes.mjs').then((m) => (S = m))), id = scene || AUTO[icon] || (icon ? poseOf(icon) : 'hold');
  if (!mascotOn()) return html`<span class="cz-empty-ic"><${Icon} n=${icon || { done: 'circle-check', focus: 'timer', blank: 'note', boxed: 'inbox', night: 'moon', stored: 'hard-drive', busy: 'loader', oops: 'warning-circle' }[id]} size=${Math.max(20, size * 0.28)} /></span>`;
  return html`<span class="cz-art" data-s=${id} style=${{ '--az': size + 'px' }} aria-hidden="true">${v && html`<${v.Scene} id=${id} size=${size} />`}${v && HOLD.includes(id) && icon && html`<i><${Icon} n=${icon} /></i>`}</span>`;
}

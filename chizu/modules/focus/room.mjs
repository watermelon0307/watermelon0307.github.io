// 自習室：窗、桌燈、書、芝芝。窗外跟著現在的時間變；正在放雨聲，窗外就下雨。桌緣那條線就是進度。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { cx, loadCSS } from '../../core/ui.mjs';
import { noise } from '../noise/player.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const skyOf = (h) => (h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 16.5 ? 'day' : h >= 16.5 && h < 18.5 ? 'dusk' : 'night');
const hourNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
function useSky() { const [h, set] = useState(hourNow); useEffect(() => { const t = setInterval(() => set(hourNow()), 300000); return () => clearInterval(t); }, []); return skyOf(h); }
const STARS = [[148, 58], [176, 82], [204, 52], [262, 92], [290, 60], [160, 116], [236, 64], [300, 112]], DROPS = Array.from({ length: 22 }, (_, i) => [118 + ((i * 53) % 208), (i * 37) % 150, 9 + ((i * 7) % 9), ((i * 29) % 90) / 100]);

// state：芝芝的姿勢；value 0–1 是進度（null 不畫）；lit 桌燈開著
export function Room({ state = 'read', value = null, lit = true, wet, class: c }) {
  const sky = useSky(), n = noise.value, rain = wet ?? (n.on && ['rain', 'downpour', 'window'].some((k) => n.mix[k])), night = sky === 'night';
  return html`<div class=${cx('fom', 'is-' + sky, rain && 'is-rain', lit && 'is-lit', c)} aria-hidden="true"><div class="fom-in"><svg viewBox="0 0 640 300" preserveAspectRatio="xMidYMax slice">
    <defs><clipPath id="fom-pane"><rect x="116" y="30" width="212" height="156" rx="12" /></clipPath><linearGradient id="fom-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky-a)" /><stop offset="1" stop-color="var(--sky-b)" /></linearGradient><linearGradient id="fom-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--glow)" stop-opacity=".5" /><stop offset="1" stop-color="var(--glow)" stop-opacity="0" /></linearGradient></defs>
    <g clip-path="url(#fom-pane)"><rect x="116" y="30" width="212" height="156" fill="url(#fom-sky)" />
      ${night ? html`<g class="fom-stars">${STARS.map(([x, y], i) => html`<circle key=${i} cx=${x} cy=${y} r=${i % 3 ? 1.5 : 2.2} style=${{ animationDelay: `${(i * 0.7) % 4}s` }} />`)}</g><path class="fom-moon" d="M276 52a19 19 0 1 0 17 28a15 15 0 0 1-17-28Z" />` : html`<circle class="fom-sun" cx=${sky === 'day' ? 280 : 262} cy=${sky === 'day' ? 66 : 128} r="17" /><g class="fom-cloud"><path d="M148 84c0-9 12-14 19-7c5-9 22-7 23 4c9-1 13 11 3 14h-38c-8-1-11-8-7-11Z" /><path d="M222 112c0-7 10-11 15-6c4-7 18-5 19 3c8 0 10 9 2 11h-31c-6-1-8-6-5-8Z" /></g>`}
      <path class="fom-hill b" d="M104 186V150c30-22 58-24 88-4c26-22 60-26 92-4c18-8 34-8 54 4v40Z" /><path class="fom-hill" d="M104 192v-26c34-12 62-10 96 2c40-14 82-12 138 2v22Z" />
      ${rain && html`<g class="fom-rain">${DROPS.map(([x, y, l, d], i) => html`<path key=${i} d=${`M${x} ${y - 20}l-3 ${l}`} style=${{ animationDelay: `-${d}s` }} />`)}</g>`}</g>
    <g class="fom-line"><rect x="116" y="30" width="212" height="156" rx="12" fill="none" /><path d="M222 30v156M116 108h212" /><path class="fom-sill" d="M104 186h236v10a3 3 0 0 1-3 3H107a3 3 0 0 1-3-3Z" /></g>
    <g class="fom-line fom-far fom-shelf"><path class="w" d="M548 92h84v7h-84Z" /><path class="a" d="M556 54h12v38h-12Z" /><path class="b" d="M568 48h14v44h-14Z" /><path class="c" d="M583 58l11-2l5 36h-12Z" /><path class="b" d="M604 74h22v18h-22Z" /></g>
    <path class="fom-beam" d="M462 126l-96 174h208l-74-176Z" fill="url(#fom-beam)" />
    <g class="fom-line"><path class="a" d="M128 278h92v22h-92a5 5 0 0 1-5-5v-12a5 5 0 0 1 5-5Z" /><path class="p" d="M130 283h90v12h-90Z" /><path class="b" d="M136 258h78a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4h-78Z" /><path class="p" d="M136 263h78v10h-78Z" /><path class="c" d="M126 242h74v16h-74a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4Z" /></g>
    <g class="fom-steam"><path d="M250 246c-5-7 5-10 0-18" /><path d="M262 246c-5-7 5-10 0-18" /></g>
    <g class="fom-line"><path class="cup" d="M238 258h36v22a14 14 0 0 1-14 14h-8a14 14 0 0 1-14-14Z" /><path d="M274 264h5a8 8 0 0 1 0 16h-6" fill="none" /><path class="w" d="M232 295h48v5h-48Z" /></g>
    <g class="fom-line fom-lamp"><path d="M530 296V212L486 140" fill="none" /><circle cx="530" cy="212" r="4.500" class="w" /><path class="w" d="M504 300a4 4 0 0 1 4-6h44a4 4 0 0 1 4 6Z" /><path class="hood" d="M452 128c2-20 20-32 38-26l14 5c-2 12-10 20-20 26l-22 9c-7 2-11-6-10-14Z" /></g>
  </svg><div class="fom-cat"><${Chizu} state=${state} size=${212} label="" /></div></div><div class="fom-desk"><i style=${{ transform: `scaleX(${value == null ? 0 : Math.max(0, Math.min(1, value))})` }} /></div></div>`;
}

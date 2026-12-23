import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { IconBtn, loadCSS } from '../../core/ui.mjs';
import { draw, ideas, toSlip } from './draw.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
// 一天一張，同一天看到的是同一張
function daily() { const d = settings.peek('bottle.today', null), o = d?.day === today() && store.peek(d.id); if (o && !o.deletedAt) return toSlip(o); const s = draw(); if (s) settings.set('bottle.today', { day: today(), id: s.id }); return s; }
export function One() {
  const n = ideas().length, [s, setS] = useState(daily); if (!s) return html`<div class="bt-wd"><p class="cz-dim">瓶子是空的</p><a class="cz-link" href="#/bottle">丟一個點子進去</a></div>`;
  return html`<div class=${'bt-wd t-' + s.color}><a href=${'#/bottle/' + s.id}>${s.text}</a>${n > 1 && html`<${IconBtn} n="shuffle" size="s" label="換一張" onClick=${() => { const x = draw([s.id]); if (x) { settings.set('bottle.today', { day: today(), id: x.id }); setS(x); } }} />`}</div>`;
}

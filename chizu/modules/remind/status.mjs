// 正在安靜的時候，頂端留一顆小的，才不會忘記提醒是停著的。
import { html } from '../../core/lib.mjs';
import { go, onScreen } from '../../core/router.mjs';
import { Icon, loadCSS, useNow } from '../../core/ui.mjs';
import { pauseOf } from '../../core/remind.mjs';
import { tillText } from './logic.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
export default function Status() {
  useNow(60000); const p = pauseOf(); if (!p || p.from > Date.now() || onScreen((x) => x.id === 'remind')) return null;
  return html`<button type="button" class="rm-chip" onClick=${() => go('#/remind')} aria-label=${`提醒安靜${tillText(p.until)}，點一下去恢復`}><${Icon} n="bell-off" /><span>安靜${tillText(p.until)}</span></button>`;
}

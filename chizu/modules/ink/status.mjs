// 離開手寫本或會議時，狀態列留一顆「正在錄」，按了回去，旁邊的方塊直接停。
import { html } from '../../core/lib.mjs';
import { route, go, split } from '../../core/router.mjs';
import { fmtClock } from '../../core/time.mjs';
import { useNow } from '../../core/ui.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { rec, stopRec, secondsNow } from './rec.mjs';
loadCSS(new URL('./ink.css', import.meta.url).href);
export default function Status() {
  const r = rec.value; useNow(r ? 1000 : 60000); if (!r) return null; const here = (to) => to && (`#/${[route.value.id, ...(route.value.path || [])].join('/')}` === to || split.value?.startsWith(to)); if (here(r.back)) return null;
  return html`<span class="ik-st cz-glass"><button type="button" onClick=${() => go(r.back)} aria-label=${`正在錄「${r.title}」，回去看`}><i></i><b class="num">${fmtClock(Math.floor(secondsNow()))}</b><span>${r.paused ? '暫停中' : '正在錄'}</span></button><button type="button" class="ik-st-x" aria-label="停止錄音" onClick=${() => stopRec()}><i></i></button></span>`;
}

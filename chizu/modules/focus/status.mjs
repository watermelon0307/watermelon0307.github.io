// 離開專注頁、或正在手動計時的時候，頂端留一顆小的。點了回去。
import { html } from '../../core/lib.mjs';
import { route, go, split } from '../../core/router.mjs';
import { fmtClock } from '../../core/time.mjs';
import { Icon, cx, useNow } from '../../core/ui.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { run, elapsed, leftOf, nameOf, resting } from './engine.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
export default function Status() {
  const r = run.value, home = r?.mode === 'track' ? 'time' : 'focus'; useNow(r && !r.pausedAt ? 1000 : 60000); if (!r || (route.value.id === home && !(home === 'time' && route.value.path?.length)) || split.value?.startsWith('#/' + home)) return null;
  const l = leftOf(r), wait = r.phase === 'ask' || r.phase === 'ready', text = wait ? (r.phase === 'ask' ? '時間到了' : '休息完了') : fmtClock(l == null ? elapsed(r) : Math.max(0, Math.ceil(l - 0.05)));
  return html`<button type="button" class=${cx('fost-st cz-glass', wait && 'is-wait', resting(r) && 'is-rest')} onClick=${() => go('#/' + home)} aria-label=${`${nameOf(r)}，${text}，回去看`}><${Icon} n=${r.pausedAt ? 'pause' : resting(r) ? 'coffee' : 'timer'} /><b class="num">${text}</b><span>${resting(r) ? '休息' : nameOf(r)}</span></button>`;
}

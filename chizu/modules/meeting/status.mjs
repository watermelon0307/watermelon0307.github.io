// 開會時走到別頁：頂端留一顆「正在談什麼、還剩多久」，按了回去。鈴也掛在這裡，所以在哪一頁都會響。
import { html, useEffect } from '../../core/lib.mjs';
import { useNow, loadCSS, toast, cx } from '../../core/ui.mjs';
import { route, go, split } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtClock } from '../../core/time.mjs';
import { liveOne } from './data.mjs';
import { currentOf, forgotten, leftOf } from './logic.mjs';
import { quietBell, waitBell } from './bell.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export default function Status() {
  const m = liveOne(), c = m?.clock, cur = m && currentOf(m), to = m && '#/meeting/' + m.id, here = () => !!m && ((route.value.id === 'meeting' && route.value.path?.[0] === m.id) || !!split.value?.startsWith(to)), at = here();
  useNow(m && !at ? 1000 : 60000);
  useEffect(() => { waitBell(m, (x) => { if (!here()) toast(`「${x.title}」的時間到了`, { icon: 'timer', action: { label: '回去', run: () => go(to) } }); }); return quietBell; }, [m?.id, c?.item, c?.since, cur?.minutes, cur?.extra]);
  if (!m || at || forgotten(m, Date.now())) return null; const left = cur ? leftOf(m, cur, Date.now()) : null;
  return html`<button type="button" class=${cx('mt-st cz-glass', left < 0 && 'is-past')} onClick=${() => go(to)} aria-label=${`正在開「${titleOf(m)}」，回去看`}><i class="mt-dot is-go" /><span>${cur ? cur.title : titleOf(m)}</span>${left !== null && html`<b class="num">${left < 0 ? '+' : ''}${fmtClock(Math.abs(left) / 1000)}</b>`}</button>`;
}

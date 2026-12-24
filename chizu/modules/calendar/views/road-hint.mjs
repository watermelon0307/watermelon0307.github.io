// 拖著日程、還沒放開時的一句話：放在這裡的話，前後那件來不來得及過去。只是先說一聲，照樣可以放。
import { html, useMemo } from '../../../core/lib.mjs';
import { Icon } from '../../../core/ui.mjs';
import { roadsAt } from '../plan/check.mjs';
import { daysLater } from './parts.mjs';

/** to 是放下去的時間；一格一天的檢視只知道往後幾天（days），時刻不變 */
export function RoadHint({ item, to, days }) {
  const o = item?.occ, at = o ? to || (days ? daysLater(o, days) : null) : null;
  const say = useMemo(() => (at ? roadsAt(o.event, at, o.key) : []), [o?.key, at?.startAt, at?.endAt]);
  return html`<div class="cv-hint" role="status">${say.length > 0 && html`<p><${Icon} n="route" /><span>${say.map((s) => html`<b key=${s}>${s}</b>`)}</span></p>`}</div>`;
}

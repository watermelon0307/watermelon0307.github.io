// 首頁小工具：下一場會議，還有什麼沒準備。在這裡打勾就算準備好了。
import { html } from '../../core/lib.mjs';
import { Check, Empty, loadCSS, useNow } from '../../core/ui.mjs';
import { titleOf } from '../../core/registry.mjs';
import { change, meetings, whenOf } from './data.mjs';
import { agendaOf, prepOf, sayWhen, stateOf } from './logic.mjs';
void loadCSS(new URL('./style.css', import.meta.url).href);

export default function NextMeeting({ size, edit }) {
  useNow(60000); const list = meetings().filter((m) => stateOf(m) !== 'done').map((m) => ({ m, w: whenOf(m) })).filter((x) => stateOf(x.m) === 'live' || Date.parse(x.w.endAt || x.w.startAt || 0) > Date.now()).sort((a, b) => (stateOf(b.m) === 'live') - (stateOf(a.m) === 'live') || Date.parse(a.w.startAt) - Date.parse(b.w.startAt)), top = list[0];
  if (!top) return html`<${Empty} small icon="users-three" title="接下來沒有會議" />`; const { m, w } = top, wait = prepOf(m).filter((p) => !p.done);
  return html`<div class="mt-w"><a href=${'#/meeting/' + m.id}><small>${stateOf(m) === 'live' ? '正在開' : sayWhen(w)}</small><b>${titleOf(m)}</b></a>${size !== 's' && (wait.length ? wait.slice(0, 3).map((p) => html`<label key=${p.id}><${Check} on=${false} label=${p.text} onChange=${() => !edit && change(m.id, 'prep', p.id, { done: true }, '準備好了')} /><span>${p.text}</span></label>`) : html`<p>${agendaOf(m).length ? `${agendaOf(m).length} 項議程，都準備好了` : '還沒有議程'}</p>`)}</div>`;
}

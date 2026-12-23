// 日程堆疊：把同一段時間的幾件小事收成一疊，月曆上只佔一格，點開才看每一件。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { occurrences } from '../../../core/agenda.mjs';
import { shortId } from '../../../core/id.mjs';
import { sheet, Btn, Check, Field, Input, toast } from '../../../core/ui.mjs';
import { saySpan, sayDay } from '../create/words.mjs';

export const stackOf = (ev) => (ev.stack ? store.where('event', (e) => e.stack?.id === ev.stack.id) : []);
export const stack = ({ event }) => sheet(({ close }) => html`<${Stack} o=${event} close=${close} />`, { title: '疊在一起', sub: `${sayDay(event.date)}的事收成一疊，日曆上只佔一格`, size: 's' }).done;
function Stack({ o, close }) {
  const old = o.event.stack, near = occurrences(o.date).filter((x) => x.event.id !== o.event.id), [on, set] = useState(() => (old ? near.filter((x) => x.event.stack?.id === old.id).map((x) => x.event.id) : [])), [name, setName] = useState(old?.title || '');
  const save = () => { const s = { id: old?.id || 's' + shortId(), title: name.trim() || `${titleOf(o.event)}等 ${on.length + 1} 件` }; store.tx('把日程疊在一起', () => { stackOf(o.event).filter((e) => e.id !== o.event.id && !on.includes(e.id)).forEach((e) => store.update(e.id, { stack: null })); [o.event.id, ...on].forEach((id) => store.update(id, { stack: s })); }); toast(`已疊成「${s.title}」`, { undo: true, icon: 'layers' }); close(true); };
  const apart = () => { store.tx('拆開這一疊', () => stackOf(o.event).forEach((e) => store.update(e.id, { stack: null }))); toast('已經拆開', { undo: true }); close(true); };
  if (!near.length) return html`<p class="cm-none">這天只有這一個日程，沒有可以疊的。</p>`;
  return html`<div class="cm-panel"><div class="cm-many">${near.map((x) => html`<label key=${x.key} class="cm-one is-2"><${Check} on=${on.includes(x.event.id)} label=${titleOf(x.event)} onChange=${(v) => set(v ? [...on, x.event.id] : on.filter((i) => i !== x.event.id))} /><span><b>${titleOf(x.event)}</b><small>${saySpan(x.startAt, x.endAt)}</small></span></label>`)}</div><${Field} label="這一疊叫什麼"><${Input} value=${name} placeholder="例如：早上的雜事" onInput=${setName} /></${Field}>
    <footer class="cm-foot">${old && html`<${Btn} onClick=${apart}>拆開</${Btn}>`}<${Btn} kind="primary" size="l" block disabled=${!on.length} onClick=${save}>${on.length ? `疊 ${on.length + 1} 件` : '勾選要一起疊的'}</${Btn}></footer></div>`;
}

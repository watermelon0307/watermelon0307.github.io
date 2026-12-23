// 排程畫面共用的小零件：會動到哪些（勾選後套用）、一列日程、工作時間內的選項。
import { html } from '../../../core/lib.mjs';
import { Icon, Btn, Check, cx, loadCSS } from '../../../core/ui.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { sayDay, saySpan, localDay } from '../create/words.mjs';

loadCSS(new URL('../make.css', import.meta.url).href);
export const spanText = (x) => `${sayDay(localDay(x.startAt))} ${saySpan(x.startAt, x.endAt)}`;
// 原本 → 之後。同一天只換時刻時不重複寫日期
export function Shift({ from, to }) { const same = localDay(from.startAt) === localDay(to.startAt); return html`<span class="cm-shift"><s>${spanText(from)}</s><${Icon} n="arrow-right" /><b>${same ? saySpan(to.startAt, to.endAt) : spanText(to)}</b></span>`; }
export const nameOf = (m) => m.title || titleOf(store.peek(m.id)) || '未命名';

export function Moves({ moves, failed = [], off, setOff, ok, onOk, onCancel, cancel = '取消', empty = '沒有需要挪的。' }) {
  const id = (m) => m.key || m.id, on = moves.filter((m) => !off.includes(id(m)));
  return html`<div class="cm-moves">${moves.length ? moves.map((m) => html`<label key=${id(m)} class=${cx('cm-mv', off.includes(id(m)) && 'is-off')}><${Check} on=${!off.includes(id(m))} label=${`挪「${nameOf(m)}」`} onChange=${(v) => setOff(v ? off.filter((x) => x !== id(m)) : [...off, id(m)])} /><span><b>${nameOf(m)}</b><${Shift} from=${m.from} to=${m.to} />${m.why && html`<small>${m.why}</small>`}</span></label>`) : html`<p class="cm-none">${empty}</p>`}
    ${failed.length > 0 && html`<div class="cm-fail"><h4>這些沒有動，要自己決定</h4>${failed.map((f, i) => html`<p key=${i}><b>${nameOf(f)}</b><small>${f.why || f.reason || '找不到適合的時間'}</small></p>`)}</div>`}
    <footer class="cm-foot"><${Btn} onClick=${onCancel}>${cancel}</${Btn}><${Btn} kind="primary" size="l" block disabled=${!on.length} onClick=${() => onOk(on)}>${on.length ? ok(on.length) : '沒有要改的'}</${Btn}></footer></div>`;
}

// 議程：開會前排，開會中看著走。同一份清單，排的時候可以拖，開的時候點一下換到那一項。
import { html, useRef, useState } from '../../core/lib.mjs';
import { Icon, IconBtn, EditText, Input, Btn, menu, prompt, sheet, useSort, moveIn, cx } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { fmtDuration, fmtClock, diffMinutes } from '../../core/time.mjs';
import { change, edit, newAgenda, quiet, whenOf } from './data.mjs';
import { SHAPES, agendaOf, goTo, lengthOf, readAgenda, spentOf, stateOf, totalOf } from './logic.mjs';
import { whoMenu } from './people.mjs';
import { takeOut } from './kit.mjs';

const LENGTHS = [3, 5, 10, 15, 20, 30, 45, 60];
function pickLength(e, m, a) {
  const now = lengthOf(a), set = (n) => change(m.id, 'agenda', a.id, { minutes: n, extra: 0 }, '改時間');
  return menu(e.currentTarget, [...[...new Set([...LENGTHS, now])].sort((x, y) => x - y).map((n) => ({ label: `${n} 分`, checked: n === now, run: () => set(n) })), { label: '自己填', icon: 'pencil', run: async () => { const v = await prompt({ title: '談幾分鐘', value: String(now), type: 'number', validate: (x) => (+x >= 1 && +x <= 600 ? '' : '填 1 到 600') }); if (v) set(Math.round(+v)); } }], { title: '談多久' });
}
const itemMenu = (e, m, a) => menu(e.currentTarget, [{ label: a.who ? '換人報告' : '誰來報告', icon: 'user', run: () => whoMenu(e.currentTarget, m, a.who, (who) => change(m.id, 'agenda', a.id, { who }, '改議程')) }, '-', { label: '拿掉這一項', icon: 'trash', danger: true, run: () => takeOut(m.id, 'agenda', a.id, '拿掉一項議程') }]);

export function AgendaEdit({ m }) {
  const box = useRef(), [t, set] = useState(''), list = agendaOf(m), total = totalOf(m), w = whenOf(m), room = w.startAt && w.endAt ? diffMinutes(w.startAt, w.endAt) : 0;
  useSort(box, { handle: '.mt-grip', onSort: ({ id, index }) => edit(m.id, (x) => ({ agenda: moveIn(agendaOf(x), id, index) }), '調整議程順序') });
  const add = () => { const items = readAgenda(t); if (items.length) edit(m.id, (x) => ({ agenda: [...agendaOf(x), ...newAgenda(items)] }), '加議程'); set(''); };
  const paste = (e) => { const s = e.clipboardData?.getData('text') || ''; if (!s.includes('\n')) return; e.preventDefault(); const items = readAgenda(s); if (items.length) edit(m.id, (x) => ({ agenda: [...agendaOf(x), ...newAgenda(items)] }), '貼上議程'); };
  return html`<div class="mt-ag">${list.length > 0 && html`<div ref=${box} data-list class="mt-ag-l">${list.map((a) => html`<div key=${a.id} data-id=${a.id} class="mt-ag-i"><span class="mt-grip" aria-hidden="true"><${Icon} n="grip-vertical" /></span>
      <div class="mt-ag-t"><${EditText} value=${a.title} onSave=${(title) => title && change(m.id, 'agenda', a.id, { title }, '改議程')} />${a.who && html`<small>${a.who}</small>`}</div>
      <button type="button" class="mt-min" aria-label=${`談 ${lengthOf(a)} 分，改時間`} onClick=${(e) => pickLength(e, m, a)}>${lengthOf(a)}<small>分</small></button><${IconBtn} n="dots-three" size="s" label=${`「${a.title}」更多`} onClick=${(e) => itemMenu(e, m, a)} /></div>`)}</div>`}
    <${Input} value=${t} onInput=${set} onEnter=${add} onPaste=${paste} icon="plus" placeholder=${list.length ? '再加一項' : '預算 15分 @小美'} aria-label="加一項議程" enterkeyhint="done" end=${t.trim() && html`<${Btn} size="s" kind="plain" onClick=${add}>加入</${Btn}>`} />
    ${list.length ? html`<p class=${cx('mt-sum', room > 0 && total > room && 'is-past')}>共 ${fmtDuration(total)}${room > 0 && total > room ? `，比排的時間多 ${total - room} 分` : room > total ? `，還有 ${room - total} 分` : ''}</p>` : html`<div class="cz-chips mt-shapes" role="group" aria-label="從常開的會開始">${SHAPES.map((s) => html`<button type="button" class="cz-chip" key=${s.id} onClick=${() => edit(m.id, (x) => ({ agenda: newAgenda(s.items.map(([title, minutes]) => ({ title, minutes }))), ...(!x.goal && { goal: s.goal }) }), `套用「${s.name}」`)}><${Icon} n=${s.icon} /><span>${s.name}</span></button>`)}</div>`}</div>`;
}

/** 開會中：看得到談到哪、各花多久。點一下就換到那一項 */
export function AgendaRun({ m, now, onPick }) {
  const live = stateOf(m) === 'live';
  return html`<ol class="mt-run">${agendaOf(m).map((a, i) => { const on = m.clock?.item === a.id, sec = Math.round(spentOf(m, a, now) / 1000), over = sec > lengthOf(a) * 60; return html`<li key=${a.id}><button type="button" class=${cx(on && 'is-on', a.done && 'is-done')} aria-current=${on ? 'step' : undefined} disabled=${!live || on} onClick=${() => { quiet(m.id, (x) => goTo(x, a.id, Date.now()), '換一項'); onPick?.(); }}><i>${a.done ? html`<${Icon} n="check" />` : i + 1}</i><span><b>${a.title}</b>${a.who && html`<small>${a.who}</small>`}</span><em class=${over ? 'is-past' : ''}>${sec > 0 ? fmtClock(sec) : `${lengthOf(a)} 分`}</em></button></li>`; })}</ol>`;
}
/** 手機上看整份議程、臨時加一項 */
export const agendaSheet = (id) => sheet(({ close }) => html`<${Both} id=${id} close=${close} />`, { title: '議程', size: 'm' });
function Both({ id, close }) {
  const m = store.get(id), [ed, set] = useState(!agendaOf(m).length); if (!m) return null;
  return html`<div class="mt-both">${ed ? html`<${AgendaEdit} m=${m} />` : html`<${AgendaRun} m=${m} now=${Date.now()} onPick=${close} />`}${agendaOf(m).length > 0 && html`<${Btn} block icon=${ed ? 'check' : 'pencil'} onClick=${() => set(!ed)}>${ed ? '好了' : '改議程'}</${Btn}>`}</div>`;
}

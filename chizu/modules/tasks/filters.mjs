// 自訂篩選：把常看的條件存成一個清單。只存條件，不複製待辦。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { Btn, Input, Field, sheet, cx } from '../../core/ui.mjs';
import * as L from './logic.mjs';

export const editFilter = (f) => sheet(({ close }) => html`<${Form} f=${f} close=${close} />`, { title: f ? '改篩選' : '新的篩選', center: true, size: 'm' }).done;
const DATES = [[null, '都可以'], ['late', '過期的'], ['today', '今天以前'], ['week', '7 天內'], ['some', '有日期'], ['none', '沒有日期']], MAX = [[null, '都可以'], [15, '15 分內'], [30, '30 分內'], [60, '1 小時內']];
function Form({ f, close }) {
  const [name, setName] = useState(f?.name || ''), [q, setQ] = useState(f?.q || {}), up = (p) => setQ((x) => ({ ...x, ...p })), tags = [...new Set(L.live().flatMap((t) => t.tags || []))].slice(0, 16), projects = L.projects(), n = L.live().filter((t) => L.isOpen(t) && !t.someday && L.matchFilter(t, q)).length;
  const many = (k, list) => html`<div class="cz-chips">${list.map(([v, l]) => { const on = (q[k] || []).includes(v); return html`<button type="button" key=${v} class=${cx('cz-chip', on && 'is-on')} aria-pressed=${on} onClick=${() => up({ [k]: on ? q[k].filter((x) => x !== v) : [...(q[k] || []), v] })}>${l}</button>`; })}</div>`;
  const one = (k, list) => html`<div class="cz-chips">${list.map(([v, l]) => html`<button type="button" key=${l} class=${cx('cz-chip', (q[k] ?? null) === v && 'is-on')} aria-pressed=${(q[k] ?? null) === v} onClick=${() => up({ [k]: v })}>${l}</button>`)}</div>`;
  const auto = [q.priority?.map((p) => L.PRI[p]).join('、'), DATES.find(([v]) => v && v === q.date)?.[1], MAX.find(([v]) => v && v === q.max)?.[1], q.projects?.map((p) => titleOf(L.projects().find((x) => x.id === p))).join('、'), q.tags?.map((t) => '#' + t).join(' '), q.text].filter(Boolean).join('・');
  const save = () => { const id = f?.id || shortId(6), next = { id, name: name.trim() || auto || '我的篩選', q }; settings.set('tasks.filters', f ? L.filters().map((x) => (x.id === id ? next : x)) : [...L.filters(), next]); close(id); };
  return html`<div class="cz-pad cz-form tk-ff"><${Field} label="名稱"><${Input} value=${name} onInput=${setName} placeholder=${auto || '例如：快速做完的'} onEnter=${save} /></${Field}><${Field} label="日期">${one('date', DATES)}</${Field}><${Field} label="重要性">${many('priority', Object.entries(L.PRI))}</${Field}><${Field} label="預估時間">${one('max', MAX)}</${Field}>
    ${projects.length > 0 && html`<${Field} label="專案">${many('projects', projects.map((p) => [p.id, titleOf(p)]))}</${Field}>`}${tags.length > 0 && html`<${Field} label="標籤">${many('tags', tags.map((t) => [t, '#' + t]))}</${Field}>`}<${Field} label="標題或備註裡有"><${Input} value=${q.text || ''} onInput=${(text) => up({ text })} placeholder="不限" /></${Field}>
    <${Btn} kind="primary" size="l" block onClick=${save}>存起來（現在有 ${n} 件）</${Btn}></div>`;
}

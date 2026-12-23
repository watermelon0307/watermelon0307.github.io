// 換一天做：今天很累時只留必要的、過期的重新排。先看過再決定，每一件都能改；按了還是可以復原。
import { html, useState } from '../../core/lib.mjs';
import { fmtRelDay, today } from '../../core/time.mjs';
import { Btn, Empty, Icon, Toggle, sheet, toast, pickDate, loadCSS, cx } from '../../core/ui.mjs';
import * as P from './plan.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const openLight = () => sheet(({ close }) => html`<${Light} close=${close} />`, { title: '今天先做這些就好', center: true, size: 'm' });
export const openOverdue = () => sheet(({ close }) => html`<${Overdue} close=${close} />`, { title: '重新排過期的', center: true, size: 'm' });

const Day = ({ r, set }) => html`<button type="button" class="tk-lt-d" aria-label=${`改到${fmtRelDay(r.to)}，點一下換一天`} onClick=${async (e) => { const v = await pickDate(e.currentTarget, r.to, { clear: false, min: today() }); if (v) set({ to: v, repeat: false }); }}>${fmtRelDay(r.to)}<${Icon} n="caret-down" /></button>`;
function Light({ close }) {
  const [rows, set] = useState(() => P.lightPlan()), n = rows.filter((r) => !r.keep).length, up = (id, p) => set((l) => l.map((r) => (r.t.id === id ? { ...r, ...p } : r)));
  if (!rows.length) return html`<${Empty} icon="moon" title="今天沒有排事情" text="好好休息。" action=${html`<${Btn} onClick=${() => close()}>好</${Btn}>`} />`;
  const row = (r) => html`<div class=${cx('tk-lt', r.keep && 'is-keep')} key=${r.t.id}><${Toggle} on=${r.keep} label=${`今天做「${r.t.title}」`} onChange=${(keep) => up(r.t.id, { keep })} /><span><b>${r.t.title}</b>${r.keep && r.why && html`<small>${r.why}</small>`}</span>${!r.keep && html`<${Day} r=${r} set=${(p) => up(r.t.id, p)} />`}</div>`;
  return html`<div class="tk-ltw"><p>打開的留在今天，其他換一天。</p><div class="tk-lts">${rows.map(row)}</div><footer><${Btn} kind="primary" size="l" block disabled=${!n} onClick=${() => { P.applyLight(rows); close(true); toast(`今天剩 ${rows.length - n} 件，其他換一天`, { undo: true, icon: 'moon' }); }}>${n ? `就這樣，${n} 件換一天` : '今天都要做'}</${Btn}></footer></div>`;
}
function Overdue({ close }) {
  const [rows, set] = useState(() => P.overduePlan('spread')), up = (id, p) => set((l) => l.map((r) => (r.t.id === id ? { ...r, ...p } : r)));
  if (!rows.length) return html`<${Empty} icon="check-circle" title="沒有過期的" action=${html`<${Btn} onClick=${() => close()}>好</${Btn}>`} />`;
  return html`<div class="tk-ltw"><p>看過這幾天的空檔排的，點日期可以換。</p><div class="tk-lts">${rows.map((r) => html`<div class="tk-lt" key=${r.t.id}><span><b>${r.t.title}</b><small>原本${fmtRelDay(r.t.due)}</small></span><${Day} r=${r} set=${(p) => up(r.t.id, p)} /></div>`)}</div>
    <footer><${Btn} size="l" onClick=${() => set((l) => l.map((r) => ({ ...r, to: today() })))}>都改今天</${Btn}><${Btn} kind="primary" size="l" onClick=${() => { P.applyMoves(rows, '重新排過期的待辦'); close(true); toast(`${rows.length} 件重新排好了`, { undo: true, icon: 'calendar-check' }); }}>就這樣排</${Btn}></footer></div>`;
}

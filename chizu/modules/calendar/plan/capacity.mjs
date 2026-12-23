// 每天多滿：未來兩週各排了多少。超過自己設的上限時，幫忙把可以挪的挪走。
import { html } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { loadOn } from '../../../core/agenda.mjs';
import { today, addDays, fmtDuration, weekday } from '../../../core/time.mjs';
import { sheet, Btn, Field, Stepper, cx } from '../../../core/ui.mjs';
import { openPlan } from '../open.mjs';
import { weekName, md } from '../create/words.mjs';

export const limitOf = () => settings.get('cal.dayLimit', { count: 0, minutes: 0 });
export const isOver = (d, l = limitOf()) => (l.minutes && d.busyMinutes > l.minutes) || (l.count && d.count > l.count) || d.level === '過載';
export function LoadRows({ days, limit = limitOf(), onDay, small }) {
  const max = Math.max(480, limit.minutes || 0, ...days.map((d) => d.busyMinutes));
  return html`<div class=${cx('cm-load', small && 'is-small')}>${days.map((d) => { const over = isOver(d, limit); return html`<button type="button" key=${d.date} class=${cx(over && 'is-over')} onClick=${() => onDay?.(d)} title=${d.text}><b class=${cx(weekday(d.date) > 5 && 'is-end')}>${d.date === today() ? '今天' : weekName(d.date)}<small>${md(d.date)}</small></b><span><i style=${{ width: (d.busyMinutes / max) * 100 + '%' }} />${limit.minutes > 0 && html`<em style=${{ left: (limit.minutes / max) * 100 + '%' }} />`}</span><small>${d.busyMinutes ? fmtDuration(d.busyMinutes) : '空的'}</small></button>`; })}</div>`;
}
export const capacity = (args = {}) => sheet(({ close }) => html`<${Capacity} date=${args.date} close=${close} />`, { title: '每天多滿', size: 'm' }).done;
function Capacity({ date, close }) {
  const from = date && date > today() ? date : today(), days = loadOn(from, addDays(from, 13)), limit = limitOf(), set = (p) => settings.set('cal.dayLimit', { ...limit, ...p }), over = days.filter((d) => isOver(d, limit)), free = days.filter((d) => d.freeMinutes > 180 && d.busyMinutes < 180).slice(0, 3);
  const ease = (d) => { close(); openPlan('rearrange', { date: d.date, from: '00:00', until: '23:45' }); };
  return html`<div class="cm-panel"><p class="cm-lead">${over.length ? `${over.map((d) => `${weekName(d.date)} ${md(d.date)}`).slice(0, 3).join('、')}排得太滿${free.length ? `，${free.map((d) => weekName(d.date) + ' ' + md(d.date)).join('、')}比較空` : ''}。` : '接下來兩週都排得下。'}</p><${LoadRows} days=${days} limit=${limit} onDay=${ease} />
    ${over.length > 0 && html`<${Btn} icon="calendar-sync" onClick=${() => ease(over[0])}>把 ${weekName(over[0].date)} ${md(over[0].date)} 能挪的挪走</${Btn}>`}
    <${Field} label="一天最多"><div class="cm-line"><${Stepper} label="一天最多幾個日程" value=${limit.count} min=${0} max=${20} unit="個" onChange=${(count) => set({ count })} /><${Stepper} label="一天最多幾小時" value=${limit.minutes / 60} min=${0} max=${16} step=${0.5} unit="小時" onChange=${(h) => set({ minutes: h * 60 })} /></div><p class="cm-tip cm-gap">0 是不限。超過時，新增的時候會提醒你。</p></${Field}></div>`;
}

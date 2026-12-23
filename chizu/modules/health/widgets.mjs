// 今日頁的小工具：今天的水、昨晚睡眠、下次回診。外框由今日頁負責。
import { html } from '../../core/lib.mjs';
import { fmtDuration, fmtRelDay, timeOf, today } from '../../core/time.mjs';
import { Btn, Progress, loadCSS } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { Box } from '../today/widgets.mjs';
import { addWater, drank, nextVisit, nightOn, prefs } from './data.mjs';
import { asleep } from './night.mjs';
import { attempt } from './parts.mjs';
import { Glasses } from './water.mjs';
import { Rhythm, openNight } from './sleep.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const num = (n) => n.toLocaleString('en-US');
export function Water({ size }) {
  const p = prefs(), total = drank(), log = () => attempt(() => addWater(), `記下 ${num(p.cup)} ml`, { icon: 'glass-water' });
  return html`<${Box} title="今天的水" to="#/health"><div class="hl hl-wg"><p class="hl-big"><b>${num(total)}</b>${p.goal ? ` / ${num(p.goal)}` : ''} ml</p>${size === 's' ? p.goal > 0 && html`<${Progress} value=${total} max=${p.goal} label="今天的水" class="hl-pg" />` : html`<${Glasses} date=${today()} onLog=${log} />`}<${Btn} icon="plus" size="s" onClick=${log}>${num(p.cup)} ml</${Btn}></div></${Box}>`;
}
export function Sleep({ size }) {
  const r = nightOn(today());
  return html`<${Box} title="昨晚睡眠" to="#/health/sleep"><div class="hl hl-wg">${r ? html`<p class="hl-big"><b>${fmtDuration(asleep(r))}</b></p><small>${timeOf(r.start)} 睡、${timeOf(r.end)} 醒</small>` : html`<small>還沒記</small><${Btn} icon="moon" size="s" onClick=${() => openNight()}>記昨晚</${Btn}>`}${size !== 's' && html`<${Rhythm} small />`}</div></${Box}>`;
}
export function Visit() {
  const v = nextVisit(), pane = usePane(), n = v?.asks.filter((x) => !x.done).length;
  return html`<${Box} title="下次回診" to=${v ? '#/health/visits/' + v.id : '#/health/visits'}><div class="hl hl-wg">${v ? html`<p class="hl-big"><b>${fmtRelDay(v.date)}</b>${v.time ? ' ' + v.time : ''}</p><small>${[v.name, n && `想問 ${n} 件`].filter(Boolean).join('・') || '還沒寫想問的'}</small>` : html`<small>沒有排好的看診</small><${Btn} size="s" onClick=${() => pane.go('#/health/visits')}>準備看診</${Btn}>`}</div></${Box}>`;
}

// 小工具：今天的課、考試倒數
import { html } from '../../core/lib.mjs';
import { addDays, dateOf, fmtDate, timeOf, today } from '../../core/time.mjs';
import { loadCSS, useNow } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { ClassLine, leftText } from './bits.mjs';
import { ExamLine } from './home.mjs';
import { classEvents, classesBetween, classesOn, daysTo, exams, examDate, isOff } from './data.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export function ClassesWidget({ size }) {
  const now = useNow(60000), list = classesOn(today()); if (!classEvents().length) return html`<${Box} title="今天的課" to="#/academy/timetable"><p class="td-quiet">還沒有課表。</p></${Box}>`;
  const left = list.filter((o) => new Date(o.endAt) > now), next = !left.length && classesBetween(addDays(today(), 1), addDays(today(), 7)).find((o) => !isOff(o)), show = (left.length ? left : list).slice(0, size === 's' ? 2 : size === 'm' ? 4 : 8);
  return html`<${Box} title="今天的課" to="#/academy/timetable">${left.length ? html`<div class="ac-lines">${show.map((o) => html`<${ClassLine} key=${o.key} o=${o} now=${now} />`)}</div>` : html`<p class="td-quiet">${list.length ? '今天的課上完了。' : '今天沒有課。'}${next ? html`<br />下一堂是${leftText(dateOf(next.startAt))} ${timeOf(next.startAt)} ${next.event.title}` : ''}</p>`}</${Box}>`;
}
export function CountdownWidget({ size }) {
  useNow(600000); const list = exams(), e = list[0]; if (!e) return html`<${Box} title="考試倒數" to="#/academy/exams"><p class="td-quiet">最近沒有考試。</p></${Box}>`; const n = daysTo(e);
  return html`<${Box} title="考試倒數" to="#/academy/exams">${size === 's' ? html`<a class="ac-one-ex" href=${'#/academy/exam/' + e.id}><p>${n === 0 ? html`<b>今天</b>` : html`<b class="num">${n}</b><span>天</span>`}</p><span>${e.title}</span><small>${fmtDate(examDate(e))}</small></a>` : html`<div class="ac-lines">${list.slice(0, 3).map((x) => html`<${ExamLine} key=${x.id} e=${x} />`)}</div>`}</${Box}>`;
}

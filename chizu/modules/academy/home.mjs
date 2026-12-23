// 今天要讀什麼：先回答「接著讀哪一個」，下面才是今天的課、要交的作業、考試與複習。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { runTool, tools } from '../../core/registry.mjs';
import { setTaskDone, isTaskOpen } from '../../core/agenda.mjs';
import { fmtDate, startOfWeek, today } from '../../core/time.mjs';
import { Btn, Check, Icon, IconBtn, Section, cx, menu, toast, useNow } from './kit.mjs';
import { ClassLine, Frame, Name, leftText } from './bits.mjs';
import { assignments, cardsDue, classesOn, courses, exams, examDate, goals, minutesBy, mistakes, nextUp, planOf, progressOf, textbooks } from './data.mjs';
import { weekLabel } from './terms.mjs';
import { courseForm, examForm, workForm } from './forms.mjs';

/** 開始：有排好的讀書時段就開專注計時，其他直接打開那份東西 */
export async function begin(x, pane) {
  if (!x.focus) return pane.go(x.go); const { minutes, taskId, title } = x.focus;
  if (tools.has('start_focus')) { try { await runTool('start_focus', { minutes, taskId, title }, { source: 'user' }); return pane.go('#/focus'); } catch (e) { toast(e.message, { tone: 'bad' }); return; } }
  pane.go(`#/focus?start=${minutes}&task=${taskId}`);
}
function Next() {
  const pane = usePane(), list = nextUp(), [at, setAt] = useState(null), x = list.find((n) => n.id === at) || list[0]; if (!x) return null;
  const pick = (e) => menu(e.currentTarget, list.map((n) => ({ label: n.title, icon: n.icon, hint: n.sub, checked: n.id === x.id, run: () => setAt(n.id) })), { title: '換一個來讀' });
  return html`<section class="ac-next"><span class="ac-next-l">接著讀</span><h2>${x.title}</h2><p>${x.sub}</p><footer><${Btn} kind="primary" size="l" onClick=${() => begin(x, pane)}>開始讀</${Btn}>${list.length > 1 && html`<${Btn} kind="plain" size="l" onClick=${pick}>換一個</${Btn}>`}</footer></section>`;
}
function Start() {
  const pane = usePane(), ways = [['table-2', '我有課要上', '把課表放進來', () => pane.go('#/academy/timetable')], ['file-check', '我要準備考試', '記下日期，排讀書時間', () => examForm().then((e) => e && pane.go('#/academy/exam/' + e.id))], ['languages', '我在學語言', '日文、韓文、英文', () => pane.go('#/academy/lang')], ['book-open', '我有東西要讀', '匯入課文或講義', () => pane.go('#/academy/read?add=1')]];
  return html`<div class="ac-start"><h2>你現在在讀什麼？</h2><div>${ways.map(([icon, title, sub, run]) => html`<button type="button" key=${title} onClick=${run}><${Icon} n=${icon} /><b>${title}</b><small>${sub}</small></button>`)}</div></div>`;
}
export function WorkLine({ t }) {
  const p = progressOf(t), late = t.due && t.due < today() && isTaskOpen(t), done = !isTaskOpen(t);
  return html`<div class=${cx('ac-wk', done && 'is-done')}><${Check} on=${done} label=${done ? '改回沒完成' : '完成'} onChange=${(on) => { setTaskDone(t.id, on); if (on) toast(`「${t.title}」完成了`, { undo: true }); }} /><a href=${'#/academy/work/' + t.id}><b>${t.title}</b><small><${Name} course=${t.courseId} />${p && html`<span>${p.done}/${p.total} 步</span>`}</small></a><time class=${cx(late && 'is-late', t.due === today() && 'is-today')}>${done ? '' : late ? `過期 ${leftText(t.due).replace(/^過了 /, '')}`.replace('過期 昨天', '昨天到期') : t.due ? leftText(t.due) : ''}</time></div>`;
}
export function ExamLine({ e }) {
  const n = Math.round((new Date(examDate(e) + 'T12:00') - new Date(today() + 'T12:00')) / 86400000), plan = planOf(e.id), done = plan.filter((t) => !isTaskOpen(t)).length;
  return html`<a class="ac-ex" href=${'#/academy/exam/' + e.id}><span class=${cx('ac-days num', n <= 3 && 'is-soon')}>${n === 0 ? html`<b>今天</b>` : html`<b>${n}</b><small>天</small>`}</span><span><b>${e.title}</b><small>${fmtDate(examDate(e))}${plan.length ? `・計畫 ${done}/${plan.length}` : '・還沒排讀書時間'}</small></span></a>`;
}
export default function Home() {
  const pane = usePane(), now = useNow(60000), T = today(), cls = classesOn(T), work = assignments(), ex = exams().slice(0, 3), due = mistakes({ due: true }).length, cards = cardsDue(), week = minutesBy(startOfWeek(T, 1), T).total, none = !courses().length && !work.length && !ex.length && !textbooks().length && !goals().length && !due;
  const more = [{ label: '新增科目', icon: 'graduation-cap', run: () => courseForm() }, { label: '新增作業', icon: 'file-text', run: () => workForm() }, { label: '新增考試', icon: 'file-check', run: () => examForm() }];
  const head = [fmtDate(T), weekLabel(T)].filter(Boolean).join('・');
  if (none) return html`<${Frame} title="學院" more=${more}><${Start} /></${Frame}>`;
  return html`<${Frame} title="今天要讀什麼" sub=${head} wide more=${more}><div class="ac-home">
    <div><${Next} />
      <${Section} title="今天的課" action=${html`<${Btn} size="s" kind="plain" iconEnd="caret-right" onClick=${() => pane.go('#/academy/timetable')}>課表</${Btn}>`}>${cls.length ? html`<div class="ac-lines">${cls.map((o) => html`<${ClassLine} key=${o.key} o=${o} now=${now} />`)}</div>` : html`<p class="ac-none">今天沒有課。</p>`}</${Section}>
      <${Section} title="要交的作業" action=${html`<${IconBtn} n="plus" label="新增作業" onClick=${() => workForm()} />`}>${work.length ? html`<div class="ac-lines">${work.slice(0, 5).map((t) => html`<${WorkLine} key=${t.id} t=${t} />`)}</div>${work.length > 5 && html`<${Btn} size="s" kind="plain" class="ac-all" onClick=${() => pane.go('#/academy/work')}>全部 ${work.length} 份</${Btn}>`}` : html`<p class="ac-none">作業都交完了。</p>`}</${Section}></div>
    <div><${Section} title="快到的考試" action=${html`<${IconBtn} n="plus" label="新增考試" onClick=${() => examForm()} />`}>${ex.length ? html`<div class="ac-lines">${ex.map((e) => html`<${ExamLine} key=${e.id} e=${e} />`)}</div>` : html`<p class="ac-none">最近沒有考試。</p>`}</${Section}>
      <${Section} title="今天的複習"><div class="ac-duo"><a href="#/academy/mistakes"><b class="num">${due}</b><span>錯題</span></a>${cards != null && html`<a href="#/cards"><b class="num">${cards}</b><span>張卡片</span></a>`}<a href="#/academy/report"><b class="num">${week >= 60 ? (week / 60).toFixed(1).replace(/\.0$/, '') : week}</b><span>${week >= 60 ? '小時' : '分鐘'}，這週讀了</span></a></div></${Section}></div>
  </div></${Frame}>`;
}

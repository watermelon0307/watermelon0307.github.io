// 每週回顧：清空收件箱 → 清單看一遍 → 這週的事實 → 三個問題，存成一則筆記。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, weekNumber } from '../../core/time.mjs';
import { Page, Btn, Icon, IconBtn, Field, Area, Progress, toast, cx } from '../../core/ui.mjs';
import { periodOf, rangeOf, shift, spanText, nameOf } from './periods.mjs';
import { openEnds, factsOf, sayFacts, saveReview, reviewNote, weekToReview, QUESTIONS } from './review.mjs';
import { Go } from './parts.mjs';

const KEEP = 'plan.review';                                                          // 寫到一半離開，下次打開還在
export default function Review({ id }) {
  const pane = usePane(), week = id ? periodOf('week', rangeOf('week', id).from) : weekToReview(), f = useMemo(() => factsOf(week), [week, today()]), ends = openEnds(), old = reviewNote(week), kept = settings.get(KEEP, null), [a, setA] = useState(() => (kept?.week === week ? kept.a : old?.reviewAnswers) || {}), [busy, setBusy] = useState(false), move = (n) => pane.go('#/planner/review/' + shift('week', week, n), { replace: true });
  const write = (k, v) => { const n = { ...a, [k]: v }; setA(n); settings.set(KEEP, { week, a: n }); };
  const save = async () => { setBusy(true); try { const n = await saveReview(week, a); settings.set(KEEP, undefined); toast(old ? '回顧更新了' : '回顧存成筆記了', { icon: 'notebook-pen', undo: !old }); pane.go('#/notes/' + n.id); } catch (e) { toast(e.message, { tone: 'bad' }); setBusy(false); } };
  const spots = [
    { n: ends.inbox, icon: 'inbox', name: '收件箱', done: '清空了', todo: `還有 ${ends.inbox} 個沒整理`, go: () => pane.go('#/inbox') },
    { n: ends.late, icon: 'calendar-clock', name: '過期的', done: '沒有過期的', todo: `${ends.late} 件要重新排`, go: () => import('../tasks/light.mjs').then((m) => m.openOverdue()) },
    { n: ends.waiting.length, icon: 'hourglass', name: '在等別人的', done: '沒有在等的', todo: `${ends.waiting.length} 件，要不要問一下`, go: () => pane.go('#/tasks?list=waiting') },
    { n: ends.stuck.length, icon: 'square-kanban', name: '沒有下一步的專案', done: '每個都有下一步', todo: ends.stuck.slice(0, 2).map((p) => `「${titleOf(p)}」`).join('') + (ends.stuck.length > 2 ? `等 ${ends.stuck.length} 個` : ''), go: () => pane.go('#/projects/' + ends.stuck[0].id) },
    ends.someday > 0 && { n: ends.someday, icon: 'cloud', name: '將來也許', todo: `${ends.someday} 件，有沒有想開始的`, go: () => pane.go('#/tasks?list=someday') }
  ].filter(Boolean);
  return html`<${Page} class="pl is-review" back=${pane.back} title="每週回顧" sub=${`第 ${weekNumber(f.from)} 週・${spanText(f)}`} actions=${html`<${IconBtn} n="chevron-left" label="前一週" onClick=${() => move(-1)} /><${IconBtn} n="chevron-right" label="後一週" disabled=${f.to >= today()} onClick=${() => move(1)} />`} foot=${html`<${Btn} kind="primary" size="l" block busy=${busy} onClick=${save}>${old ? '更新這週的回顧' : '存成筆記'}</${Btn}>`}>
    <div class="pl-flow"><section><h2>先看一圈</h2><div class="pl-spots">${spots.map((s) => html`<button type="button" key=${s.name} class=${cx(!s.n && 'is-ok')} disabled=${!s.n} onClick=${s.go}><${Icon} n=${s.n ? s.icon : 'circle-check'} /><span><b>${s.name}</b><small>${s.n ? s.todo : s.done}</small></span>${s.n > 0 && html`<${Icon} n="chevron-right" />`}</button>`)}</div></section>
      <section><h2>${nameOf('week', week)}</h2><p class="pl-lead">${sayFacts(f)}</p>${f.goals.length > 0 && html`<div class="pl-gs">${f.goals.map((g) => html`<${Go} key=${g.id} to=${'#/planner/goal/' + g.id}><span><b>${g.title}</b><small class="num">${g.text}</small></span><${Progress} value=${g.ratio} label=${g.title} /></${Go}>`)}</div>`}
        ${f.done.length > 0 && html`<${Done} list=${f.done} />`}</section>
      <section class="pl-form"><h2>寫幾句</h2>${QUESTIONS.map(([k, q]) => html`<${Field} key=${k} label=${q}><${Area} rows=${2} value=${a[k] || ''} aria-label=${q} onInput=${(v) => write(k, v)} /></${Field}>`)}</section>
      ${old && html`<${Go} to=${'#/notes/' + old.id} class="pl-hint"><${Icon} n="notebook-pen" />看之前存的那一則</${Go}>`}</div></${Page}>`;
}
function Done({ list }) { const [all, set] = useState(false), l = [...new Set(list.map(titleOf))]; return html`<ul class="pl-done">${(all ? l : l.slice(0, 5)).map((t) => html`<li key=${t}><${Icon} n="check" />${t}</li>`)}</ul>${l.length > 5 && html`<button type="button" class="pl-fold" onClick=${() => set(!all)}>${all ? '收起來' : `還有 ${l.length - 5} 件`}</button>`}`; }


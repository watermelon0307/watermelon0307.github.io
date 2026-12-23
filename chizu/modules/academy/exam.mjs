// 一場考試：還有幾天、範圍讀到哪裡、讀書時間排在哪幾天。考完就記分數。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { isTaskOpen, setTaskDone } from '../../core/agenda.mjs';
import { dateOf, fmtDate, fmtDuration, timeOf, today } from '../../core/time.mjs';
import { Btn, Check, EditText, Empty, Field, IconBtn, Input, Note, Options, Section, Seg, confirm, cx, prompt, sheet, toast } from './kit.mjs';
import { Name, Sub, leftText } from './bits.mjs';
import { addGrade, daysTo, examDate, isExam, planOf, previewPlan, savePlan, saveExam, scopeOf, uid } from './data.mjs';
import { PARTS } from './plan.mjs';
import { examForm } from './forms.mjs';
import { paperForm } from './paper-new.mjs';

const DAYS = [1, 2, 3, 4, 5, 6, 7].map((v) => ({ v, label: '一二三四五六日'[v - 1] })), STAGE = { read: '讀', drill: '題目', review: '複習' };
export function planForm(e) {
  return sheet(({ close }) => {
    const [s, setS] = useState({ perDay: 45, days: [1, 2, 3, 4, 5, 6, 7], part: 'any' }), set = (p) => setS({ ...s, ...p }), [all, setAll] = useState(false), old = planOf(e.id).filter(isTaskOpen).length;
    const { plan, err } = useMemo(() => { if (!s.days.length) return { err: '至少勾一天' }; try { return { plan: previewPlan(e, s) }; } catch (x) { return { err: x.message }; } }, [s]), show = plan ? (all ? plan.blocks : plan.blocks.slice(0, 5)) : [];
    return html`<div class="cz-form"><${Field} label="一天讀多久"><${Seg} block label="一天讀多久" value=${s.perDay} options=${[30, 45, 60, 90, 120].map((v) => ({ v, label: v < 60 ? v + ' 分' : v / 60 + ' 小時' }))} onChange=${(perDay) => set({ perDay })} /></${Field}>
      <${Field} label="哪幾天"><${Options} multi label="哪幾天" cols=${7} value=${s.days} options=${DAYS} onChange=${(days) => set({ days })} /></${Field}>
      <${Field} label="什麼時候"><${Seg} block label="時段" value=${s.part} options=${PARTS.map(({ v, label }) => ({ v, label }))} onChange=${(part) => set({ part })} /></${Field}>
      ${err ? html`<${Note} tone="warn">${err}</${Note}>` : html`<div class="ac-plan is-pre"><p>一共 ${plan.blocks.length} 段，${fmtDuration(plan.minutes)}${plan.missed ? `。有 ${plan.missed} 段太滿，沒有排進去` : ''}</p>${show.map((b, i) => html`<div key=${i}><time class="num">${fmtDate(b.startAt, { week: false })}<small>${timeOf(b.startAt)}</small></time><span><b>${b.title}</b></span><em>${STAGE[b.stage]}</em></div>`)}${plan.blocks.length > 5 && !all && html`<${Btn} size="s" kind="plain" onClick=${() => setAll(true)}>看全部 ${plan.blocks.length} 段</${Btn}>`}</div>`}
      <${Btn} kind="primary" size="l" block disabled=${!plan} onClick=${() => { savePlan(e, plan.blocks); close(true); toast(`排好 ${plan.blocks.length} 段，日曆也看得到`, { undo: true }); }}>${old ? '換成這份計畫' : '排進日曆'}</${Btn}>${old > 0 && html`<p class="cz-dim">原本還沒讀的 ${old} 段會被換掉，讀完的留著。</p>`}</div>`;
  }, { title: '排讀書時間', sub: `${e.title}・${leftText(examDate(e))}` }).done;
}
export default function Exam({ id }) {
  const pane = usePane(), e = store.get(id), [more, setMore] = useState(''); if (!isExam(e)) return html`<${Sub} title="考試"><${Empty} icon="file-check" title="找不到這場考試" text="可能已經刪掉了，垃圾桶裡 30 天內還找得到。" action=${html`<${Btn} onClick=${() => pane.go('#/academy/exams')}>看全部考試</${Btn}>`} /></${Sub}>`;
  const n = daysTo(e), scope = scopeOf(e), plan = planOf(id), done = plan.filter((t) => !isTaskOpen(t)).length, past = n < 0, setScope = (list, label) => saveExam(id, { scope: list }, label), add = () => { const t = more.trim(); if (t) { setScope([...scope, { id: uid(), title: t, done: false }], '加一項範圍'); setMore(''); } };
  const score = async () => { const v = await prompt({ title: '考了幾分', value: e.exam?.score != null ? String(e.exam.score) : '', placeholder: '例如 86', ok: '記下來', validate: (x) => (x.trim() && Number.isFinite(+x) && +x >= 0 ? '' : '填一個數字') }); if (v == null) return; saveExam(id, { score: +v }, '記下考試成績'); if (e.courseId && e.exam?.score == null) addGrade(e.courseId, { title: e.title, score: +v, max: Math.max(100, +v), date: examDate(e) }); };
  const menu = [{ label: '修改', icon: 'pencil', run: () => examForm({ exam: store.peek(id) }) }, { label: '在日曆裡看', icon: 'calendar', run: () => pane.go('#/calendar/' + examDate(e)) }, { label: '出題練習', icon: 'list-checks', run: () => paperForm({ source: e.exam?.lang ? 'bank' : 'mine' }) }, '-', { label: '刪除', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: `刪除「${e.title}」？`, text: plan.length ? `還沒讀的 ${plan.length - done} 段讀書時間也會一起拿掉。` : '日曆上的這場考試也會一起拿掉。', ok: '刪除', danger: true })) { store.remove([id, ...plan.filter(isTaskOpen).map((t) => t.id)], { label: '刪除考試' }); toast('已刪除', { undo: true }); pane.go('#/academy/exams'); } } }];
  return html`<${Sub} title=${html`<${EditText} tag="h1" value=${e.title} onSave=${(title) => title && store.update(id, { title })} />`} sub=${[fmtDate(examDate(e)), !e.allDay && timeOf(e.startAt), e.location].filter(Boolean).join('・')} more=${menu} foot=${!past && !plan.length ? html`<${Btn} kind="primary" size="l" block onClick=${() => planForm(store.peek(id))}>排讀書時間</${Btn}>` : past && e.exam?.score == null ? html`<${Btn} kind="primary" size="l" block onClick=${score}>記下分數</${Btn}>` : null}>
    <div class="ac-big">${past ? (e.exam?.score != null ? html`<button type="button" onClick=${score}><b class="num">${e.exam.score}</b><span>分</span></button>` : html`<span>考完了</span>`) : n === 0 ? html`<b>今天</b>` : html`<span>還有</span><b class="num">${n}</b><span>天</span>`}<${Name} course=${e.courseId} /></div>
    <${Section} title="範圍" note=${scope.length ? `${scope.filter((s) => s.done).length}/${scope.length}` : ''}><div class="ac-steps">${scope.map((s) => html`<div key=${s.id} class=${cx(s.done && 'is-done')}><${Check} on=${s.done} label=${s.title} onChange=${(on) => setScope(scope.map((x) => (x.id === s.id ? { ...x, done: on } : x)), on ? '範圍讀完一項' : '改回還沒讀')} /><${EditText} value=${s.title} onSave=${(title) => title && setScope(scope.map((x) => (x.id === s.id ? { ...x, title } : x)))} /><span /><${IconBtn} n="x" size="s" label="拿掉這一項" onClick=${() => setScope(scope.filter((x) => x.id !== s.id), '拿掉一項範圍')} /></div>`)}<form onSubmit=${(ev) => { ev.preventDefault(); add(); }}><${Input} icon="plus" value=${more} onInput=${setMore} placeholder=${scope.length ? '加一項' : '第一章、講義 3–5、單字 200 個…'} aria-label="加一項範圍" /></form></div></${Section}>
    ${(plan.length > 0 || past) && plan.length > 0 && html`<${Section} title="讀書計畫" note=${`${done}/${plan.length} 段`} action=${!past && html`<${Btn} size="s" onClick=${() => planForm(store.peek(id))}>重新排</${Btn}>`}><div class="ac-plan">${plan.map((t) => { const open = isTaskOpen(t), late = open && t.plannedAt && dateOf(t.plannedAt) < today(); return html`<div key=${t.id} class=${cx(!open && 'is-done')}><${Check} on=${!open} label=${t.title} onChange=${(on) => setTaskDone(t.id, on)} /><a href=${'#/tasks/' + t.id}><b>${t.title}</b></a><time class=${cx('num', late && 'is-late')}>${t.plannedAt ? html`${dateOf(t.plannedAt) === today() ? '今天' : fmtDate(t.plannedAt, { week: false })}<small>${timeOf(t.plannedAt)}</small>` : '還沒排'}</time></div>`; })}</div></${Section}>`}
  </${Sub}>`;
}

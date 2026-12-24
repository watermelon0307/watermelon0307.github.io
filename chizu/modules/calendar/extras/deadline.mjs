// 動態期限：照專案剩下的待辦和最近的速度，算出大概哪天做得完。只給建議，改不改由使用者決定。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { loadOn } from '../../../core/agenda.mjs';
import { today, addDays, diffDays, dateOf, fmtDuration } from '../../../core/time.mjs';
import { sheet, Btn, Field, Stepper, Icon, pickObject, toast } from '../../../core/ui.mjs';
import { openPlan } from '../open.mjs';
import { sayDay } from '../create/words.mjs';

const est = (t) => Math.max(0, (t.estimate || 45) - (t.status === 'done' ? 0 : t.spentMinutes || 0));
export function paceOf(projectId, days = 14) {
  const tasks = store.where('task', (t) => t.projectId === projectId && t.status !== 'cancelled'), open = tasks.filter((t) => t.status !== 'done'), since = addDays(today(), -days), done = tasks.filter((t) => t.status === 'done' && t.doneAt && dateOf(t.doneAt) >= since), left = open.reduce((n, t) => n + est(t), 0), did = done.reduce((n, t) => n + (t.spentMinutes || t.estimate || 45), 0);
  return { total: tasks.length, open, left, done: tasks.length - open.length, recent: done.length, perDay: Math.round(did / days), guessed: open.filter((t) => !t.estimate).length };
}
// 一天最多做 perDay 分鐘，那天已經排滿就做不了那麼多
export function finishDate(left, perDay) { if (left <= 0) return today(); if (perDay <= 0) return null; let rest = left; for (let k = 0; k < 12; k++) { for (const d of loadOn(addDays(today(), k * 30), addDays(today(), k * 30 + 29))) { rest -= Math.min(perDay, Math.max(0, d.freeMinutes)); if (rest <= 0) return d.date; } } return null; }
/** 一句話的估算，給芝芝用 → { message, data }。畫面上算的是同一份 */
export function estimate(p, perDay) {
  const r = paceOf(p.id), rate = Math.max(1, perDay || rateOf(r)), due = p.due ? dateOf(p.due) : null, name = `「${titleOf(p)}」`; if (!r.total) return { message: `${name}還沒有待辦，先加幾個才算得出來。`, data: { left: 0 } }; if (!r.open.length) return { message: `${name}的待辦都做完了。`, data: { left: 0 } };
  const end = finishDate(r.left, rate), late = due && end ? diffDays(due, end) : null, than = late === null ? '' : late > 0 ? `，比期限（${sayDay(due)}）晚 ${late} 天` : late ? `，比期限（${sayDay(due)}）早 ${-late} 天` : '，剛好在期限那天';
  return { message: `${name}還有 ${r.open.length} 件，大約 ${fmtDuration(r.left)}。${perDay ? '' : r.recent ? '照最近兩週的速度，' : '最近沒有完成的紀錄，先'}${perDay || r.recent ? '' : '用'}一天做 ${fmtDuration(rate)}，${end ? `大概 ${sayDay(end)} 做完${than}` : '一年內做不完'}。`, data: { finish: end, due, lateDays: late, leftMinutes: r.left, perDayMinutes: rate, tasks: r.open.length } };
}
const rateOf = (r) => Math.max(15, Math.round((r?.perDay || 60) / 15) * 15);
// 只有一個進行中的專案時就是它，不用再選一次
const onlyOne = () => { const live = store.all('project').filter((p) => p.status !== 'done' && !p.archived); return live.length === 1 ? live[0].id : null; };
export const deadline = (args = {}) => { const id = args.project || args.event?.event.linkedProjects?.[0] || args.event?.event.links?.map((l) => l.to).find((x) => store.peek(x)?.kind === 'project') || onlyOne(); return sheet(({ close }) => html`<${Deadline} first=${id} close=${close} />`, { title: '算算哪天做得完', sub: '照專案剩下的事和最近的速度', size: 's' }).done; };
function Deadline({ first, close }) {
  const [id, setId] = useState(first), p = id && store.get(id), choose = async (e) => { const x = await pickObject(e.currentTarget, { kinds: ['project'], title: '哪個專案' }); if (x) { setId(x.id); setPer(null); } }, r = p && paceOf(id), [per, setPer] = useState(null), rate = per ?? rateOf(r), end = r && finishDate(r.left, rate), due = p?.due && dateOf(p.due), late = due && end ? diffDays(due, end) : null;
  if (!p) return html`<div class="cm-panel"><p class="cm-tip">選一個專案，會看它還剩多少事、最近兩週做了多少。</p><footer class="cm-foot"><${Btn} kind="primary" size="l" block onClick=${choose}>選專案</${Btn}></footer></div>`;
  const need = late > 0 ? (() => { for (let m = Math.ceil((rate + 1) / 15) * 15; m <= 960; m += 15) { const e = finishDate(r.left, m); if (e && e <= due) return m; } return null; })() : null, set = () => { store.update(id, { due: end }, { label: `改「${titleOf(p)}」的期限` }); toast(`期限改到 ${sayDay(end)}`, { undo: true, icon: 'calendar-check' }); close(end); };
  return html`<div class="cm-panel"><${Btn} block onClick=${choose} icon="kanban">${titleOf(p)}</${Btn}>${!r.total ? html`<p class="cm-none">這個專案還沒有待辦，先加幾個才算得出來。</p>` : !r.open.length ? html`<p class="cm-none">待辦都做完了。</p>` : html`<p class="cm-big"><b>${end ? sayDay(end) : '一年內做不完'}</b><span>${late > 0 ? `比期限（${sayDay(due)}）晚 ${late} 天` : late !== null ? (late === 0 ? '剛好在期限那天' : `比期限（${sayDay(due)}）早 ${-late} 天`) : '還沒有設期限'}</span></p>
    <p class="cm-tip">還有 ${r.open.length} 件，大約 ${fmtDuration(r.left)}${r.guessed ? `（${r.guessed} 件沒寫要多久，先當 45 分鐘）` : ''}。${r.recent ? `最近兩週完成 ${r.recent} 件，平均一天 ${fmtDuration(r.perDay) || '不到 1 分'}。` : '最近兩週沒有完成的紀錄，先用一天 1 小時算。'}</p><${Field} row label="一天能做多久"><${Stepper} label="一天能做多久" value=${rate} min=${15} max=${720} step=${15} unit="分" onChange=${setPer} /></${Field}>
    ${need && html`<p class="cm-ok"><${Icon} n="lightbulb" />一天做 ${fmtDuration(need)}，就趕得上原本的期限</p>`}<footer class="cm-foot"><${Btn} onClick=${() => { close(); openPlan('split', { items: r.open.slice(0, 12).map((t) => ({ title: titleOf(t), minutes: Math.max(15, est(t)), due, taskId: t.id, priority: t.priority })) }); }}>排進行程</${Btn}><${Btn} kind="primary" size="l" block disabled=${!end || end === due} onClick=${set}>${end === due ? '期限剛好' : end ? `期限改到 ${sayDay(end)}` : '算不出來'}</${Btn}></footer>`}</div>`;
}

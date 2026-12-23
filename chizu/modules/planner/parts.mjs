// 計畫各頁共用的小零件。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtDuration, timeOf } from '../../core/time.mjs';
import { Icon, Ring, menu, toast, cx, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { setTaskDone, isTaskOpen } from '../../core/agenda.mjs';
import { today } from '../../core/time.mjs';
import { blockersOf } from '../tasks/logic.mjs';
import { progressOf, paceOf } from './goals.mjs';
import { KINDS, kindOf, setKind } from './days.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 走這一格的連結；按住 Ctrl／⌘ 開新分頁 */
export const Go = ({ to, class: c, children, ...p }) => { const pane = usePane(); return html`<a href=${to} class=${c} ...${p} onClick=${(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); pane.go(to); }}>${children}</a>`; };
export const goalLink = (g) => '#/planner/goal/' + g.id;
export const percent = (r) => Math.round(r * 100);

export function GoalRing({ g, size = 40 }) {
  const p = progressOf(g), done = p.ratio >= 1;
  return html`<span class=${cx('pl-ring', done && 'is-done')}><${Ring} value=${p.ratio} size=${size} width=${size > 60 ? 7 : 4} tone=${done ? 'ok' : undefined}>${done ? html`<${Icon} n="check" size=${size > 60 ? 28 : 16} />` : html`<b class="num">${percent(p.ratio)}</b>`}</${Ring}></span>`;
}
/** 一個目標一行：進度、名字、現在的速度 */
export function GoalLine({ g, sub }) {
  const p = progressOf(g), pace = paceOf(g), short = p.ratio >= 1 ? '' : pace.short ?? pace.text;
  return html`<${Go} to=${goalLink(g)} class=${cx('pl-g', p.ratio >= 1 && 'is-done')}><${GoalRing} g=${g} /><span class="pl-g-t"><b>${titleOf(g)}</b><small>${[sub, p.empty ? '' : p.text].filter(Boolean).join('・')}${(sub || !p.empty) && short ? '・' : ''}${short && html`<em class=${pace.state === 'late' ? 'is-late' : ''}>${short}</em>`}</small></span><${Icon} n="chevron-right" /></${Go}>`;
}
/** 往下一層時的短行：點＋名字＋百分比 */
export const GoalDot = ({ g }) => { const p = progressOf(g); return html`<${Go} to=${goalLink(g)} class=${cx('pl-dot', p.ratio >= 1 && 'is-done')}><i /><span>${titleOf(g)}</span><small class="num">${p.empty ? '' : percent(p.ratio) + '%'}</small></${Go}>`; };
export const MarkLine = ({ m }) => html`<${Go} to=${m.to} class=${cx('pl-mark', m.done && 'is-done')}><time class="num">${+m.date.slice(5, 7)}/${+m.date.slice(8)}</time><span>${m.title}</span></${Go}>`;

/** 做完一件。後面有在等它的，順便說輪到誰，按一下就能接著做 */
export function finishTask(t, on = true) {
  setTaskDone(t.id, on); if (!on) return;
  const next = store.all('task', { archived: false }).find((x) => isTaskOpen(x) && x.blockedBy?.includes(t.id) && !blockersOf(x).length);
  toast(next ? `完成了，輪到「${titleOf(next)}」` : `完成「${titleOf(t)}」`, { undo: true, tone: 'ok', ...(next && { action: { label: '接著做', run: () => { store.update(next.id, { status: 'doing', start: today() }, { label: `開始「${titleOf(next)}」` }); toast(`開始「${titleOf(next)}」`, { undo: true }); } } }) });
}
/** 這一天是平常、少做一點還是休息；點一下就換 */
export function KindChip({ date, plain }) {
  const kind = kindOf(date), k = KINDS[kind];
  const pick = (e) => menu(e.currentTarget, Object.entries(KINDS).map(([v, x]) => ({ label: x.name, icon: x.icon, checked: v === kind, run: () => { const back = setKind(date, v); toast(`${+date.slice(5, 7)}/${+date.slice(8)} 改成「${x.name}」`, { undo: store.addUndo('改這一天', back) }); } })), { title: '這一天' });
  return html`<button type="button" class=${cx('pl-kind', 'is-' + kind, plain && 'is-plain')} onClick=${pick} title=${k.name} aria-label=${`這一天：${k.name}，點一下可以改`}><${Icon} n=${k.icon} />${!plain && k.name}</button>`;
}
/** 已經排的（深）和還能排的（淺） */
export function RoomBar({ d, max }) { const pct = (n) => Math.min(100, (n / max) * 100) + '%'; return html`<span class="pl-bar" aria-hidden="true"><i style=${{ width: pct(d.busy + d.planned) }} /><em style=${{ width: pct(d.room) }} /></span>`; }
/** 空檔說個大概就好：一小時以上用半小時一格 */
export const roughly = (m) => fmtDuration(m >= 60 ? Math.floor(m / 30) * 30 : Math.floor(m / 5) * 5);
export const roomWord = (d) => (d.kind === 'rest' ? '休息' : d.room >= 15 ? `還能排 ${roughly(d.room)}` : d.busy + d.planned ? '排滿了' : '沒有空檔');
/** 一個時間塊：時間、名字、類別色 */
export function BlockLine({ o }) {
  const e = o.event, done = e.status === 'done', to = o.task ? '#/tasks/' + e.id : `#/calendar/${o.date}/${e.id}`;
  return html`<${Go} to=${to} class=${cx('pl-bl c-' + (e.category || 'other'), o.task && 'is-task', done && 'is-done')} title=${`${timeOf(o.startAt)} ${titleOf(e)}`}><time class="num">${o.allDay ? '整天' : timeOf(o.startAt)}</time><span>${titleOf(e)}</span></${Go}>`;
}
export const Who = ({ by, rule = '照常見的作法先寫了一版，都可以改。' }) => html`<p class="pl-who"><${Icon} n=${by === 'ai' ? 'sparkles' : 'pencil-line'} />${by === 'ai' ? '芝芝先寫了一版，都可以改。' : rule}</p>`;

// 紀錄：哪一天做了什麼。直接從任務、工時、筆記的時間整理出來。
import { html, useMemo } from '../../core/lib.mjs';
import { Icon, Empty, useMore } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { toDate, fmtDate, fmtRelDay, ymd, today, diffDays } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';
import { logOf } from './data.mjs';
import { openTask } from './detail.mjs';

const localDay = (at) => ymd(toDate(at)), localTime = (at) => { const d = toDate(at); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export function Log({ p, list }) {
  const all = useMemo(() => logOf(p, list), [p, list.map((t) => t.version || t.updatedAt).join()]), [n, mark] = useMore(all.length, 60), days = []; for (const x of all.slice(0, n)) { const d = localDay(x.at); if (days.at(-1)?.d !== d) days.push({ d, list: [] }); days.at(-1).list.push(x); }
  const open = (id) => (store.peek(id)?.kind === 'note' ? go('#/notes/' + id) : openTask(p.id, id)); if (!all.length) return html`<${Empty} small icon="clock" title="還沒有紀錄" />`;
  return html`<div class="pj-log">${days.map(({ d, list: l }) => html`<section key=${d}><h3>${diffDays(d, today()) < 7 ? fmtRelDay(d) : fmtDate(d)}</h3><ul>${l.map((x, i) => { const body = html`<${Icon} n=${x.icon} /><span>${x.text}</span><time>${localTime(x.at)}</time>`; return html`<li key=${i}>${x.id && store.peek(x.id) && !store.peek(x.id).deletedAt ? html`<button type="button" onClick=${() => open(x.id)}>${body}</button>` : html`<div>${body}</div>`}</li>`; })}</ul></section>`)}${n < all.length && mark}</div>`;
}

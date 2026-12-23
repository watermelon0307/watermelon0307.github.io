// 日程的歷史：每次修改前都會留一份。看得到那時候寫了什麼、和現在差在哪裡，可以回到那一份。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { versionsOf, restoreVersion } from '../../../core/versions.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { sheet, Btn, Icon, Spinner, toast, useAsync } from '../../../core/ui.mjs';
import { sayStart, sayWhen, sayRepeat, sayRemind, STATUS } from '../create/words.mjs';

const text = (l) => (l || []).map((x) => x.title || x.name || x).join('、');
const LOOK = [['名稱', (e) => e.title], ['時間', (e) => sayWhen(e)], ['重複', (e) => sayRepeat(e.recurrence)], ['地點', (e) => e.location], ['參加的人', (e) => text(e.participants)], ['準備', (e) => text(e.checklist)], ['提醒', (e) => (e.reminders || []).map((r) => sayRemind(r.offsetMinutes)).join('、')], ['備註', (e) => e.description], ['狀態', (e) => STATUS[e.status || 'scheduled']], ['改過的某一次', (e) => `${Object.keys(e.overrides || {}).length + (e.exceptionDates || []).length} 次`]];
export const changesBetween = (a, b) => LOOK.map(([name, get]) => ({ name, a: get(a) || '沒有', b: get(b) || '沒有' })).filter((x) => x.a !== x.b);
export const history = ({ event }) => sheet(({ close }) => html`<${History} id=${event.event.id} close=${close} />`, { title: '歷史', sub: titleOf(event.event), size: 'm' }).done;
function History({ id, close }) {
  const now = store.get(id), [data, error] = useAsync(() => versionsOf(id), [id]), [open, setOpen] = useState(0); if (!data && !error) return html`<div class="cm-wait"><${Spinner} /></div>`;
  const list = (data || []).map((v) => ({ ...v, diff: changesBetween(v.data, now) })).filter((v) => v.diff.length); if (error) return html`<p class="cm-none">歷史讀不出來。關掉再打開一次，還是不行的話，重新整理頁面。</p>`; if (!list.length) return html`<p class="cm-none">還沒有改過。之後每次修改前，都會留一份在這裡。</p>`;
  const back = async (v) => { await restoreVersion(id, v.key); toast(`已回到 ${sayStart(v.at)} 的樣子`, { undo: true, icon: 'history' }); close(true); };
  return html`<div class="cm-hist">${list.map((v, i) => html`<section key=${v.key} class=${open === i ? 'is-open' : ''}><button type="button" aria-expanded=${open === i} onClick=${() => setOpen(open === i ? -1 : i)}><span><b>${sayStart(v.at)}</b><small>${v.reason}・和現在差 ${v.diff.length} 處</small></span><${Icon} n="chevron-down" /></button>
    ${open === i && html`<div><dl class="cm-dl">${v.diff.map((d) => html`<div key=${d.name}><dt>${d.name}</dt><dd>${d.a}<small>現在：${d.b}</small></dd></div>`)}</dl><${Btn} onClick=${() => back(v)}>回到這個樣子</${Btn}></div>`}</section>`)}</div>`;
}

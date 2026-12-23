// 日程快照：把一週或一個月存成一份。之後可以和現在比，看多了、少了、改了什麼，再選要不要還原。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { occurrences } from '../../../core/agenda.mjs';
import { today, addDays, startOfWeek, startOfMonth, endOfMonth } from '../../../core/time.mjs';
import { sheet, Btn, IconBtn, Check, Seg, Field, Input, Icon, menu, toast } from '../../../core/ui.mjs';
import { sayWhen, md } from '../create/words.mjs';
import { changesBetween } from './history.mjs';

const bare = (e) => { const { id, kind, createdAt, updatedAt, version, deletedAt, ...d } = e; return d; }, inside = (from, to) => [...new Map(occurrences(from, to, { all: true }).map((o) => [o.event.id, o.event])).values()];
export function takeSnapshot({ from, to, title }) { const items = inside(from, to); return store.create('calsnap', { title, from, to, items: items.map((e) => structuredClone(e)) }, { label: `存快照「${title}」` }); }
export function compareSnapshot(s) {
  const now = inside(s.from, s.to), was = new Map(s.items.map((e) => [e.id, e])), rows = [];
  for (const e of s.items) { const cur = store.peek(e.id); if (!cur || cur.deletedAt) rows.push({ id: e.id, type: 'gone', title: e.title, text: `那時候是 ${sayWhen(e)}`, item: e }); else { const d = changesBetween(e, cur); if (d.length) rows.push({ id: e.id, type: 'changed', title: e.title, text: d.map((x) => `${x.name}：${x.a} → ${x.b}`).slice(0, 3).join('；'), item: e }); } }
  for (const e of now) if (!was.has(e.id)) rows.push({ id: e.id, type: 'added', title: e.title, text: sayWhen(e), item: e }); return rows;
}
// 還原選到的：不見的補回來、改過的改回去、後來多的移到垃圾桶
export const restoreRows = (rows) => store.tx(`還原 ${rows.length} 個日程`, () => rows.forEach((r) => { if (r.type === 'added') store.remove(r.id); else if (r.type === 'changed') store.update(r.id, bare(r.item)); else { const cur = store.peek(r.id); if (cur?.deletedAt) { store.restore(r.id); store.update(r.id, bare(r.item)); } else store.create('event', bare(r.item)); } }));

export const snapshot = (args = {}) => sheet(({ close }) => html`<${Snaps} date=${args.date} close=${close} />`, { title: '日程快照', sub: '大改之前先存一份，之後可以比對、還原', size: 'm' }).done;
const NAME = { gone: '不見了', changed: '改過', added: '後來加的' }, ICON = { gone: 'calendar-x', changed: 'pencil', added: 'calendar-plus' };
function Snaps({ date, close }) {
  const [kind, setKind] = useState('week'), d = date || today(), [open, setOpen] = useState(null), list = store.all('calsnap').sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [from, to] = kind === 'week' ? [startOfWeek(d), addDays(startOfWeek(d), 6)] : [startOfMonth(d), endOfMonth(d)], [name, setName] = useState('');
  const title = name.trim() || (kind === 'week' ? `${md(from)}–${md(to)} 這週` : `${+from.slice(5, 7)} 月`), s = open && store.get(open), n = inside(from, to).length; if (s) return html`<${Look} snap=${s} back=${() => setOpen(null)} close=${close} />`;
  const more = (e, x) => menu(e.currentTarget, [{ label: '刪除這份快照', icon: 'trash-2', danger: true, run: () => { store.remove(x.id, { label: '刪除快照' }); toast('已刪除快照', { undo: true }); } }]);
  return html`<div class="cm-panel"><${Seg} block label="存多少" value=${kind} onChange=${setKind} options=${[{ v: 'week', label: '一整週' }, { v: 'month', label: '一整個月' }]} /><${Field} label="名稱"><${Input} value=${name} placeholder=${title} onInput=${setName} /></${Field}><${Btn} kind="primary" size="l" icon="camera" disabled=${!n} onClick=${() => { takeSnapshot({ from, to, title }); setName(''); toast(`已存下 ${n} 個日程`, { undo: true, icon: 'camera' }); }}>${n ? `存下這 ${n} 個日程` : '這段時間沒有日程'}</${Btn}>
    ${list.length > 0 && html`<section class="cm-sec"><h4>存過的</h4><div class="cm-pick">${list.map((x) => html`<div key=${x.id} class="cm-snap"><button type="button" onClick=${() => setOpen(x.id)}><span><b>${x.title}</b><small>${md(x.createdAt.slice(0, 10))} 存的・${x.items.length} 個</small></span></button><${IconBtn} n="ellipsis" label=${`「${x.title}」的更多動作`} onClick=${(e) => more(e, x)} /></div>`)}</div></section>`}</div>`;
}
function Look({ snap, back, close }) {
  const rows = useMemo(() => compareSnapshot(snap), [snap]), [on, set] = useState(() => rows.filter((r) => r.type !== 'added').map((r) => r.id));
  const save = () => { const l = rows.filter((r) => on.includes(r.id)); restoreRows(l); toast(`已還原 ${l.length} 個`, { undo: true, icon: 'history' }); close(true); };
  return html`<div class="cm-panel"><button type="button" class="cm-back" onClick=${back}><${Icon} n="chevron-left" />返回</button><p class="cm-lead">${rows.length ? `和「${snap.title}」比，有 ${rows.length} 個不一樣。` : `和「${snap.title}」一模一樣。`}</p>
    ${rows.length > 0 && html`<div class="cm-many">${rows.map((r) => html`<label key=${r.id} class="cm-one is-2"><${Check} on=${on.includes(r.id)} label=${r.title} onChange=${(v) => set(v ? [...on, r.id] : on.filter((x) => x !== r.id))} /><span><b>${r.title || '未命名'}</b><small class="cm-line"><${Icon} n=${ICON[r.type]} />${NAME[r.type]}・${r.text}</small></span></label>`)}</div><footer class="cm-foot"><${Btn} kind="primary" size="l" block disabled=${!on.length} onClick=${save}>${on.length ? `還原這 ${on.length} 個` : '勾選要還原的'}</${Btn}></footer>`}</div>`;
}

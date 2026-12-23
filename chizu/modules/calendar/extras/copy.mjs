// 複製日程：一個複製到好幾天，或把一整天、一整週搬到別的日子。先看會複製哪些，撞到的標出來。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { occurrences } from '../../../core/agenda.mjs';
import { today, addDays, diffDays, startOfWeek } from '../../../core/time.mjs';
import { sheet, Btn, Check, Field, Seg, Toggle, DateField, MonthCal, Chip, Icon, toast } from '../../../core/ui.mjs';
import { shifted } from '../plan/batch.mjs';
import { clashOf } from '../plan/check.mjs';
import { sayDay, saySpan, weekName, md } from '../create/words.mjs';

// 複製出來的是新的一筆：內容照舊，狀態、完成的勾、和別家同步用的 uid 都重新開始
function fresh(o, to, { keepPrep = true, keepPeople = true } = {}) {
  const { id, kind, createdAt, updatedAt, version, uid, status, startedAt, doneAt, stack, deletedAt, source, ...e } = o.event, t = shifted(o, { days: diffDays(o.date, to) });
  return { ...e, ...t, allDay: o.allDay, recurrence: null, exceptionDates: [], overrides: {}, extraDates: [], checklist: keepPrep ? (e.checklist || []).map((c) => ({ ...c, completed: false })) : [], participants: keepPeople ? (e.participants || []).map(({ reply, ...p }) => p) : [], props: { ...e.props, copyOf: id } };
}
const has = (x) => occurrences(x.startAt.slice(0, 10)).some((o) => o.event.title === x.title && o.startAt === x.startAt);
const make = (list, label, opts) => (list.length ? store.tx(label, () => list.map((x) => store.create('event', x).id), opts) : []);
export const copyOne = (o, dates, opts = {}) => make(dates.map((d) => fresh(o, d, opts)), `複製「${titleOf(o.event)}」`, { source: opts.source });
export const rangeCopies = ({ from, days, to }, opts) => occurrences(from, addDays(from, days - 1)).filter((o) => o.event.status !== 'cancelled').map((o) => ({ from: o, next: fresh(o, addDays(to, diffDays(from, o.date)), opts) }));
export const copyRange = (r, opts = {}) => make(rangeCopies(r, opts).map((x) => x.next).filter((x) => !has(x)), '複製日程', { source: opts.source });

export const copy = (args = {}) => sheet(({ close }) => html`<${args.event ? One : Many} args=${args} close=${close} />`, { title: args.event ? '複製到別天' : '複製一天或一週', sub: args.event ? titleOf(args.event.event) : '', size: args.event ? 's' : 'm' }).done;
function One({ args: { event: o }, close }) {
  const [days, set] = useState([]), [prep, setPrep] = useState(true), [people, setPeople] = useState(true), flip = (d) => set(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort());
  const save = () => { const ids = copyOne(o, days, { keepPrep: prep, keepPeople: people }); toast(`已複製到 ${days.length > 1 ? `${days.length} 天` : sayDay(days[0])}`, { undo: true, icon: 'copy' }); close(ids); };
  return html`<div class="cm-panel"><${MonthCal} value=${days} onPick=${flip} /><div class="cz-chips">${days.length ? days.map((d) => html`<${Chip} key=${d} onRemove=${() => flip(d)}>${md(d)} ${weekName(d)}</${Chip}>`) : html`<span class="cm-tip">點要複製到的日子，可以點好幾天</span>`}</div>
    ${o.event.checklist?.length > 0 && html`<${Field} row label="準備事項也帶著"><${Toggle} on=${prep} label="準備事項也帶著" onChange=${setPrep} /></${Field}>`}${o.event.participants?.length > 0 && html`<${Field} row label="參加的人也帶著"><${Toggle} on=${people} label="參加的人也帶著" onChange=${setPeople} /></${Field}>`}
    <footer class="cm-foot"><${Btn} kind="primary" size="l" block disabled=${!days.length} onClick=${save}>${days.length ? `複製到 ${days.length} 天` : '選日子'}</${Btn}></footer></div>`;
}
function Many({ args, close }) {
  const d0 = args.date || today(), [week, setWeek] = useState(args.days === 7), from = week ? startOfWeek(d0) : d0, [src, setSrc] = useState(from), [to, setTo] = useState(addDays(from, 7)), [off, setOff] = useState([]);
  const a = week ? startOfWeek(src) : src, b = week ? startOfWeek(to) : to, list = useMemo(() => rangeCopies({ from: a, days: week ? 7 : 1, to: b }).map((x) => ({ ...x, key: x.from.key, same: has(x.next), hits: clashOf(x.next).hits })), [a, b, week]), rows = list.filter((x) => !x.same), on = rows.filter((x) => !off.includes(x.key));
  const save = () => { const ids = make(on.map((x) => x.next), `複製 ${on.length} 個日程`); toast(`已複製 ${ids.length} 個到${week ? ` ${md(b)} 那週` : sayDay(b)}`, { undo: true, icon: 'copy' }); close(ids); }, name = (d) => (week ? `${md(startOfWeek(d))} 那週` : undefined);
  return html`<div class="cm-panel"><${Seg} block label="複製多少" value=${week ? 'w' : 'd'} onChange=${(v) => setWeek(v === 'w')} options=${[{ v: 'd', label: '一天' }, { v: 'w', label: '一整週' }]} /><div class="cm-three is-2"><${Field} label="從" hint=${name(src)}><${DateField} value=${src} clear=${false} label="從哪天" onChange=${setSrc} /></${Field}><${Field} label="貼到" hint=${name(to)}><${DateField} value=${to} clear=${false} label="貼到哪天" onChange=${setTo} /></${Field}></div>
    ${rows.length ? html`<div class="cm-many">${rows.map((x) => html`<label key=${x.key} class="cm-one is-2"><${Check} on=${!off.includes(x.key)} label=${x.next.title} onChange=${(v) => setOff(v ? off.filter((k) => k !== x.key) : [...off, x.key])} /><span><b>${titleOf(x.from.event)}</b><small>${week ? weekName(x.next.startAt.slice(0, 10)) + ' ' : ''}${saySpan(x.next.startAt, x.next.endAt)}</small>${x.hits.length > 0 && html`<small class="cm-warn"><${Icon} n="triangle-alert" />和「${x.hits[0].title}」撞到</small>`}</span></label>`)}</div>` : html`<p class="cm-none">${list.length ? '貼到的那邊已經都有一樣的了。' : `${week ? '那一週' : '那一天'}沒有日程。`}</p>`}
    <footer class="cm-foot"><${Btn} kind="primary" size="l" block disabled=${!on.length || a === b} onClick=${save}>${a === b ? '選不一樣的日子' : on.length ? `複製 ${on.length} 個` : '沒有要複製的'}</${Btn}></footer></div>`;
}

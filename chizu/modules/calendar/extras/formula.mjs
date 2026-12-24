// 自訂日程公式：日期照別的日期算，例如「端午節前 7 天」「專案截止前 3 個工作天」。基準的日期變了，這裡會跟著變。
// props.formula = { base:{ type:'event'|'project'|'festival'|'date', id, name, date }, n, unit:'day'|'workday'|'week'|'month', weekend:'keep'|'before'|'after' }
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { nextOf } from '../../../core/agenda.mjs';
import { today, addDays, addMonths, weekday, dateOf } from '../../../core/time.mjs';
import { nextFestival } from '../../../cal/index.mjs';
import { has } from '../../../core/find.mjs';
import { sheet, Btn, Field, Input, Select, Seg, Stepper, DateField, Toggle, TimeField, Icon, pickObject, toast, loadCSS } from '../../../core/ui.mjs';
import { blankForm, isHoliday, createForms } from '../create/draft.mjs';
import { shifted } from '../plan/batch.mjs';
import { sayDay, localDay } from '../create/words.mjs';

loadCSS(new URL('../make.css', import.meta.url).href);
const FEST = ['元旦', '除夕', '春節', '元宵節', '清明節', '勞動節', '母親節', '端午節', '父親節', '七夕', '中元節', '中秋節', '國慶日', '冬至', '聖誕節', '跨年'], UNIT = { day: '天', workday: '個工作天', week: '週', month: '個月' };
export function baseDate(b, from = today()) {
  if (b?.type === 'date') return b.date; if (b?.type === 'festival') return nextFestival(b.name, from); const o = b?.id && store.peek(b.id); if (!o || o.deletedAt) return null;
  if (o.kind === 'project') return o.due ? dateOf(o.due) : null; const n = nextOf(o, from); return localDay(n ? n.startAt : o.startAt);
}
const off = (d) => weekday(d) > 5 || isHoliday(d);
export function compute(f, from) {
  let d = baseDate(f.base, from); if (!d) return null; const n = f.n || 0;
  if (f.unit === 'workday') { for (let left = Math.abs(n), guard = 0; left > 0 && guard < 800; guard++) { d = addDays(d, Math.sign(n)); if (!off(d)) left--; } } else d = f.unit === 'month' ? addMonths(d, n) : addDays(d, n * (f.unit === 'week' ? 7 : 1));
  if (f.weekend !== 'keep' && f.weekend) while (off(d)) d = addDays(d, f.weekend === 'before' ? -1 : 1); return d;
}
export const sayFormula = (f) => `${f.base.type === 'date' ? sayDay(f.base.date, { plain: true }) : f.base.name || titleOf(store.peek(f.base.id)) || '（不見了）'}${f.n ? `${f.n < 0 ? '前' : '後'} ${Math.abs(f.n)} ${UNIT[f.unit || 'day']}` : '當天'}`;
// 基準改了就重算；自己手動改過時間的（fixed）不動
export function refreshFormulas() {
  const list = store.where('event', (e) => e.props?.formula && e.status !== 'done' && localDay(e.startAt) >= today()), rows = list.map((e) => ({ e, to: compute(e.props.formula, today()) })).filter((x) => x.to && x.to >= today() && x.to !== localDay(x.e.startAt)); if (!rows.length) return 0;
  store.tx('依公式更新日期', () => rows.forEach(({ e, to }) => { const n = Math.round((Date.parse(to) - Date.parse(localDay(e.startAt))) / 864e5), t = shifted({ allDay: e.allDay, startAt: e.startAt, endAt: e.endAt }, { days: n }); store.update(e.id, t); })); toast(rows.length === 1 ? `「${titleOf(rows[0].e)}」跟著改到 ${sayDay(rows[0].to)}` : `有 ${rows.length} 個日程跟著改了日期`, { undo: true, icon: 'function-square' }); return rows.length;
}
/** 用說的：名稱 → 基準。沒說是哪一種就先看節日，再看專案和日程；找不到回 null */
export function findBase(name, type) {
  const q = String(name || '').trim(); if (type === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(q)) return /^\d{4}-\d{2}-\d{2}$/.test(q) ? { type: 'date', date: q } : null;
  if ((!type || type === 'festival') && nextFestival(q)) return { type: 'festival', name: q }; if (type === 'festival' || q.length < 2) return null;
  const fits = (kind, ok) => { const l = store.all(kind).filter((o) => ok(o) && has(titleOf(o), q)); return l.find((o) => titleOf(o) === q) || l[0]; };
  const o = (type !== 'event' && fits('project', (p) => p.due && p.status !== 'done')) || (type !== 'project' && fits('event', (e) => e.status !== 'cancelled' && nextOf(e, today()))); return o ? { type: o.kind, id: o.id, name: titleOf(o) } : null;
}
/** 照公式算出是哪一天 → { f, date, say }；算不出來或已經過了就丟出原因 */
export function planFormula({ base, baseType, n = 0, unit = 'day', weekend = 'keep' }) {
  const b = findBase(base, baseType); if (!b) throw new Error(`找不到「${base}」。可以照節日、有期限的專案、還沒過的日程，或寫一個日期。`);
  const f = { base: b, n: Math.round(+n) || 0, unit: UNIT[unit] ? unit : 'day', weekend }, d = compute(f); if (!d) throw new Error(`算不出「${base}」是哪一天。`); if (d < today()) throw new Error(`${sayFormula(f)}是 ${sayDay(d)}，已經過了。`); return { f, date: d, say: sayFormula(f) };
}
export async function addByFormula(args, opts) { const p = planFormula(args), [id] = await createForms([formOf(p.f, p.date, args.title, args.time)], { quiet: true, ...opts }); return { ...p, id }; }
const formOf = (f, date, title, time) => ({ ...blankForm({ title: title.trim(), date, start: time || undefined, allDay: !time }), props: { formula: f }, conflict: 'keep' });
export const formula = (args = {}) => sheet(({ close }) => html`<${Formula} event=${args.event} close=${close} />`, { title: '用公式算日期', sub: '基準的日期改了，這個日程會跟著改', size: 'm' }).done;
function Formula({ event: o, close }) {
  const [f, set] = useState({ base: o ? { type: 'event', id: o.event.id, name: titleOf(o.event) } : { type: 'festival', name: '中秋節' }, n: -7, unit: 'day', weekend: 'keep' }), [title, setTitle] = useState(''), [timed, setTimed] = useState(false), [time, setTime] = useState('09:00'), up = (p) => set({ ...f, ...p }), d = compute(f), base = baseDate(f.base), before = f.n <= 0;
  const type = (t) => up({ base: t === 'festival' ? { type: t, name: '中秋節' } : t === 'date' ? { type: t, date: today() } : { type: t } }), choose = async (e) => { const x = await pickObject(e.currentTarget, { kinds: [f.base.type], title: f.base.type === 'project' ? '哪個專案' : '哪個日程' }); if (x) up({ base: { type: f.base.type, id: x.id, name: titleOf(x) } }); };
  const save = async () => { const ids = await createForms([formOf(f, d, title, timed && time)], { label: `新增「${title.trim()}」` }); if (ids.length) close(ids); };
  return html`<div class="cm-panel"><${Field} label="要記什麼"><${Input} auto value=${title} placeholder="例如：訂月餅" onInput=${setTitle} /></${Field}><${Field} label="照什麼算"><${Seg} block label="照什麼算" value=${f.base.type} onChange=${type} options=${[{ v: 'festival', label: '節日' }, { v: 'event', label: '日程' }, { v: 'project', label: '專案期限' }, { v: 'date', label: '某一天' }]} /><div class="cm-gap">${f.base.type === 'festival' ? html`<${Select} label="哪個節日" value=${f.base.name} options=${FEST.map((n) => ({ v: n, label: n }))} onChange=${(name) => up({ base: { type: 'festival', name } })} />` : f.base.type === 'date' ? html`<${DateField} value=${f.base.date} clear=${false} onChange=${(date) => up({ base: { type: 'date', date } })} />` : html`<${Btn} block onClick=${choose}>${f.base.name || (f.base.type === 'project' ? '選一個專案' : '選一個日程')}</${Btn}>`}</div></${Field}>
    <${Field} label="前後多久"><div class="cm-line"><${Seg} label="之前還是之後" value=${before ? 'b' : 'a'} onChange=${(v) => up({ n: Math.abs(f.n) * (v === 'b' ? -1 : 1) })} options=${[{ v: 'b', label: '之前' }, { v: 'a', label: '之後' }]} /><${Stepper} label="多久" value=${Math.abs(f.n)} min=${0} max=${365} onChange=${(n) => up({ n: before ? -n : n })} /><${Select} label="單位" value=${f.unit} options=${Object.entries(UNIT).map(([v, l]) => ({ v, label: l.replace('個', '') }))} onChange=${(unit) => up({ unit })} /></div></${Field}>
    ${f.unit !== 'workday' && html`<${Field} label="遇到假日"><${Seg} block label="遇到假日" value=${f.weekend} onChange=${(weekend) => up({ weekend })} options=${[{ v: 'keep', label: '照算' }, { v: 'before', label: '提前到上班日' }, { v: 'after', label: '延到上班日' }]} /></${Field}>`}<${Field} row label="有固定的時刻">${timed && html`<${TimeField} value=${time} clear=${false} onChange=${setTime} />`}<${Toggle} on=${timed} label="有固定的時刻" onChange=${setTimed} /></${Field}>
    <p class="cm-when-is">${d ? html`<small>${sayFormula(f)}${base ? `（${sayDay(base, { plain: true })}）` : ''}</small><b>${sayDay(d)}</b>` : html`<small>${f.base.type === 'project' && f.base.id ? '這個專案還沒有設期限' : '先選要照什麼算'}</small>`}</p>${d && d < today() && html`<p class="cm-ok is-full"><${Icon} n="triangle-alert" />算出來的日子已經過了</p>`}
    <footer class="cm-foot"><${Btn} kind="primary" size="l" block disabled=${!d || !title.trim()} onClick=${save}>${!title.trim() ? '先寫要記什麼' : '加入日程'}</${Btn}></footer></div>`;
}

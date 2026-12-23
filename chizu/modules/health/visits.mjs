// 就診：一次看診一張單子。看診前寫症狀、想問的、要帶的；看診後寫醫生說的、處方，排下一次。
import { html, useState } from '../../core/lib.mjs';
import { diffDays, fmtDate, fmtRelDay, fmtShort, toDate, today, WEEK, weekday } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Area, Btn, Card, Check, DateField, Empty, Field, Icon, IconBtn, Input, List, Row, Section, Seg, TimeField, Toggle, confirm, cx, pickDate, sheet, toast } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { activeMeds, daysLeft, drop, get, isPast, line, listOf, newVisit, planNext, putOnCalendar, saveVisit, visits } from './data.mjs';
import { attempt, Files, Frame, Lines, say } from './parts.mjs';

export default function Visits({ path }) { return path[1] ? html`<${Visit} key=${path[1]} id=${path[1]} />` : html`<${VisitList} />`; }
const DayBlock = ({ date }) => { const d = date && toDate(date); return html`<span class="hl-db">${d ? html`<small>${d.getMonth() + 1} 月</small><b>${d.getDate()}</b><small>週${WEEK[weekday(date) % 7]}</small>` : html`<small>日期</small><b>–</b><small>未定</small>`}</span>`; };
function VisitList() {
  const pane = usePane(), all = visits(), plan = all.filter((v) => !isPast(v)), done = all.filter((v) => isPast(v)).reverse(), go = (v) => () => pane.go('#/health/visits/' + v.id), chev = html`<${Icon} n="chevron-right" />`, meds = activeMeds().length, low = activeMeds().map(daysLeft).filter((n) => n != null && n <= 5).length, papers = ['allergy', 'illness', 'vaccine', 'report'].reduce((s, t) => s + listOf(t).length, 0), [n, set] = useState(12);
  const todo = (v) => [v.asks.filter((x) => !x.done).length && `想問 ${v.asks.filter((x) => !x.done).length} 件`, v.bring.filter((x) => !x.done).length && `要帶 ${v.bring.filter((x) => !x.done).length} 樣`].filter(Boolean).join('、');
  return html`<${Frame} title="就診" class="hl-n2" actions=${plan.length > 0 && html`<${Btn} kind="primary" size="s" icon="plus" onClick=${openNew}>加一次看診</${Btn}>`}>
    ${plan.length ? html`<div class="hl-vs">${plan.map((v) => html`<button type="button" class="cz-card is-tap" key=${v.id} onClick=${go(v)}><${DayBlock} date=${v.date} /><span class="x"><b>${v.name || '看診'}</b><span>${[v.date && fmtRelDay(v.date), v.time, v.doctor, v.place].filter(Boolean).join('　') || '還沒選日期'}</span>${todo(v) && html`<small>${todo(v)}</small>`}</span>${chev}</button>`)}</div>` : html`<${Card}><${Empty} art=${html`<${Chizu} state="sit" size=${84} label="" />`} title="要去看醫生嗎" text="先寫好症狀和想問的問題，看診時就不會忘。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${openNew}>加一次看診</${Btn}>`} /></${Card}>`}
    ${done.length > 0 && html`<${Section} title="看過的"><${Card} class="hl-books"><${List}>${done.slice(0, n).map((v) => html`<${Row} key=${v.id} title=${v.name || '看診'} sub=${v.said || (v.rx.length ? `處方 ${v.rx.length} 種` : v.status === 'done' ? '' : '還沒寫醫生說的話')} meta=${fmtDate(v.date, { week: false })} onClick=${go(v)} />`)}${done.length > n && html`<${Btn} kind="plain" block onClick=${() => set(n + 30)}>再看 ${done.length - n} 次</${Btn}>`}</${List}></${Card}></${Section}>`}
    <${Section} title="平常的資料"><${Card} class="hl-books"><${List}><${Row} icon="pill" title="用藥" sub=${meds ? `正在吃 ${meds} 種${low ? `，${low} 種快吃完了` : ''}` : '時間、劑量、剩幾天份'} meta=${chev} onClick=${() => pane.go('#/health/meds')} /><${Row} icon="folder-heart" title="過敏、病史、疫苗、報告" sub=${papers ? `${papers} 筆` : '看診時常被問到的'} meta=${chev} onClick=${() => pane.go('#/health/papers')} /></${List}></${Card}></${Section}></${Frame}>`;
  function openNew() { sheet(({ close }) => html`<${NewForm} close=${close} go=${(v) => pane.go('#/health/visits/' + v.id)} />`, { title: '加一次看診', size: 's' }); }
}
function NewForm({ close, go }) {
  const [f, set] = useState({ name: '', date: null, time: null, cal: true }), put = (p) => set((o) => ({ ...o, ...p })), save = () => { const v = attempt(() => store.tx('加一次看診', () => { const n = newVisit({ name: f.name.trim(), date: f.date, time: f.time }); if (f.cal && f.date) putOnCalendar(n); return n; })); if (v) { close(true); setTimeout(() => go(v), 60); } };
  return html`<div class="cz-form"><${Field} label="診所或科別"><${Input} value=${f.name} placeholder="例如：皮膚科" auto=${true} onInput=${(v) => put({ name: v })} onEnter=${save} /></${Field}><div class="cz-form-2"><${Field} label="哪一天"><${DateField} value=${f.date} placeholder="還沒決定" onChange=${(v) => put({ date: v })} /></${Field}><${Field} label="幾點"><${TimeField} value=${f.time} placeholder="不一定" onChange=${(v) => put({ time: v })} /></${Field}></div>${f.date && html`<${Field} label="排進日程" hint="日程上只寫「回診」和時間，不寫科別" row><${Toggle} on=${f.cal} label="排進日程" onChange=${(cal) => put({ cal })} /></${Field}>`}<${Btn} kind="primary" block onClick=${save}>開始準備</${Btn}></div>`;
}

function Visit({ id }) {
  const v = get(id), pane = usePane(), [tab, setTab] = useState(() => (v && isPast(v) ? 'after' : 'before'));
  if (!v) return html`<${Frame} title="就診"><${Empty} icon="stethoscope" title="找不到這張看診單" text="可能已經刪掉了，垃圾桶裡還找得到。" action=${html`<${Btn} onClick=${() => pane.go('#/health/visits')}>看全部</${Btn}>`} /></${Frame}>`;
  const set = (p) => saveVisit(id, p), ev = v.eventId && store.get(v.eventId), live = ev && !ev.deletedAt, del = async () => { if (await confirm({ title: '刪掉這張看診單？', text: live ? '會移到垃圾桶。日程上的那一筆不會動。' : '會移到垃圾桶。', ok: '刪掉', danger: true })) { drop(id, '刪掉看診單'); toast('刪掉了', { undo: true }); pane.go('#/health/visits', { replace: true }); } };
  const report = async () => (await import('./report.mjs')).openReport(v), more = [{ label: '給醫生看的一頁', icon: 'printer', run: report }, v.status === 'done' ? { label: '改回還沒看', icon: 'undo-2', run: () => set({ status: 'plan' }) } : { label: '標成看完了', icon: 'circle-check', run: () => { set({ status: 'done' }); setTab('after'); } }, { label: '刪掉', icon: 'trash-2', danger: true, run: del }];
  return html`<${Frame} title=${html`<h1 class="hl-vt"><input value=${v.name} placeholder="診所或科別" aria-label="診所或科別" onInput=${(e) => set({ name: e.target.value })} /></h1>`} more=${more} class="hl-n2">
    <div class="hl-vh"><div><${DateField} value=${v.date} placeholder="哪一天" onChange=${(date) => set({ date })} /><${TimeField} value=${v.time} placeholder="幾點" onChange=${(time) => set({ time })} /></div>${v.date && html`<${Btn} kind="plain" size="s" icon=${live ? 'calendar-check' : 'calendar-plus'} onClick=${() => (live && ev.startAt.slice(0, 10) === v.date ? pane.go('#/calendar/' + v.date) : attempt(() => putOnCalendar(v, live ? titleOf(ev) : '回診'), live ? '日程也改好了' : '排進日程了', { icon: 'calendar-check' }))}>${live ? (ev.startAt.slice(0, 10) === v.date ? '已在日程上' : '日程也改到這天') : '排進日程'}</${Btn}>`}</div>
    <${Seg} block label="看診前後" value=${tab} options=${[{ v: 'before', label: '看診前' }, { v: 'after', label: '看診後' }]} onChange=${setTab} />
    <${Card} class="hl-sheet">${tab === 'before' ? html`<${Before} v=${v} set=${set} report=${report} />` : html`<${After} v=${v} set=${set} />`}</${Card}></${Frame}>`;
}
const since = (s) => (s ? `${fmtShort(s)} 開始${diffDays(s, today()) > 0 ? `，${diffDays(s, today())} 天了` : ''}` : '什麼時候開始的？');
function Before({ v, set, report }) {
  const pane = usePane(), meds = activeMeds(), bad = listOf('allergy');
  return html`<${Field} label="哪裡不舒服"><${Lines} items=${v.signs} placeholder="例如：右手手肘內側會癢" make=${(t) => line(t, { since: null })} onChange=${(signs) => set({ signs })} extra=${(x, put) => html`<button type="button" class=${cx('hl-since', !x.since && 'is-empty')} onClick=${async (e) => { const d = await pickDate(e.currentTarget, x.since, { max: today() }); if (d !== undefined) put({ since: d }); }}>${since(x.since)}</button>`} /></${Field}>
    <${Field} label="想問醫生的"><${Lines} items=${v.asks} placeholder="例如：這個藥會想睡嗎？" make=${(t) => line(t, { done: false, answer: '' })} onChange=${(asks) => set({ asks })} lead=${(x, put) => html`<${Check} on=${x.done} label="問過了" onChange=${(done) => put({ done })} />`} /></${Field}>
    <${Field} label="要帶的東西"><${Lines} items=${v.bring} placeholder="例如：上次的抽血報告" make=${(t) => line(t, { done: false })} onChange=${(bring) => set({ bring })} lead=${(x, put) => html`<${Check} on=${x.done} label="帶了" onChange=${(done) => put({ done })} />`} /></${Field}>
    <${Field} label=${html`正在吃的藥<button type="button" class="hl-more" onClick=${() => pane.go('#/health/meds')}>改<${Icon} n="chevron-right" /></button>`}>${meds.length ? html`<p class="hl-say">${meds.map((m) => m.name + (m.dose ? `（${m.dose}）` : '')).join('、')}</p>` : html`<p class="hl-tip">沒有記正在吃的藥</p>`}${bad.length > 0 && html`<p class="hl-say">過敏：${bad.map((a) => a.name).join('、')}</p>`}</${Field}>
    <div class="cz-form-2"><${Field} label="醫師"><${Input} value=${v.doctor || ''} placeholder="可以不填" onInput=${(doctor) => set({ doctor })} /></${Field}><${Field} label="在哪裡"><${Input} value=${v.place || ''} placeholder="可以不填" onInput=${(place) => set({ place })} /></${Field}></div>
    <${Btn} icon="printer" block onClick=${report}>給醫生看的一頁</${Btn}>`;
}
function After({ v, set }) {
  const pane = usePane(), next = v.nextId && get(v.nextId), addMed = async (x) => (await import('./meds.mjs')).openMed(null, { name: x.name, dose: x.dose, days: x.days });
  return html`${v.asks.length > 0 && html`<${Field} label="想問的，醫生怎麼說"><div class="hl-lines">${v.asks.map((x) => html`<label class="hl-qa" key=${x.id}><b>${x.text}</b><${Area} rows=${1} value=${x.answer} placeholder="還沒寫" onInput=${(answer) => set({ asks: v.asks.map((y) => (y.id === x.id ? { ...y, answer, done: y.done || !!answer } : y)) })} /></label>`)}</div></${Field}>`}
    <${Field} label="醫生說什麼"><${Area} rows=${4} value=${v.said} placeholder="診斷、要注意的事、檢查結果" onInput=${(said) => set({ said })} /></${Field}>
    <${Field} label="處方"><${Rx} list=${v.rx} onChange=${(rx) => set({ rx })} onMed=${addMed} /></${Field}><${Field} label="藥袋、報告、收據"><${Files} files=${v.files || []} onChange=${(files) => set({ files })} /></${Field}>
    <${Field} label="下次回診">${next ? html`<${List}><${Row} icon="calendar-check" title=${`${fmtDate(next.date)}${next.time ? ' ' + next.time : ''}`} sub=${next.eventId ? '已經排進日程，也開好看診單了' : '已經開好看診單'} onClick=${() => pane.go('#/health/visits/' + next.id)} meta=${html`<${Icon} n="chevron-right" />`} /></${List}>` : html`<${Next} v=${v} />`}</${Field}>
    ${v.status !== 'done' && html`<${Btn} icon="circle-check" block onClick=${() => { set({ status: 'done' }); toast('這次看完了', { undo: true, icon: 'circle-check' }); }}>這次看完了</${Btn}>`}`;
}
function Next({ v }) {
  const [f, set] = useState({ date: null, time: null, title: '回診' }), put = (p) => set((o) => ({ ...o, ...p }));
  return html`<div class="hl-next"><div class="cz-form-2"><${DateField} value=${f.date} placeholder="哪一天" min=${today()} onChange=${(date) => put({ date })} /><${TimeField} value=${f.time} placeholder="幾點" onChange=${(time) => put({ time })} /></div>${f.date && html`<${Field} label="日程上寫成"><${Input} value=${f.title} onInput=${(title) => put({ title })} /></${Field}><${Btn} kind="primary" icon="calendar-plus" block onClick=${() => attempt(() => planNext(v, f), '排進日程，下次的看診單也開好了', { icon: 'calendar-check' })}>排進日程</${Btn}>`}</div>`;
}
function Rx({ list, onChange, onMed }) {
  const [f, set] = useState({ name: '', dose: '', days: '' }), put = (p) => set((o) => ({ ...o, ...p })), add = () => { if (!f.name.trim()) return say(new Error('先寫藥的名字')); onChange([...list, { ...line(f.name), name: f.name.trim(), dose: f.dose.trim(), days: +f.days || null }]); set({ name: '', dose: '', days: '' }); };
  return html`<div class="hl-rx">${list.length > 0 && html`<${List}>${list.map((x) => html`<${Row} key=${x.id} icon="pill" title=${x.name} sub=${[x.dose, x.days && `${x.days} 天份`].filter(Boolean).join('　') || undefined} end=${html`<${Btn} size="s" onClick=${() => onMed(x)}>加到用藥</${Btn}><${IconBtn} n="x" size="s" label=${`拿掉「${x.name}」`} onClick=${() => onChange(list.filter((y) => y.id !== x.id))} />`} />`)}</${List}>`}<div class="hl-rx-n"><${Input} value=${f.name} placeholder="藥名" onInput=${(name) => put({ name })} onEnter=${add} /><${Input} value=${f.dose} placeholder="怎麼吃" onInput=${(dose) => put({ dose })} onEnter=${add} /><${Input} type="number" inputmode="numeric" value=${f.days} placeholder="幾天" onInput=${(days) => put({ days })} onEnter=${add} /><${IconBtn} n="plus" kind="soft" label="加這個藥" onClick=${add} /></div></div>`;
}

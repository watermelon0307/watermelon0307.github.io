// 健康的面板：追蹤哪些、記一筆、用藥、看診、匯出。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, fmtRelDay, mins, minsToTime } from '../../core/time.mjs';
import { runTool, tools } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Input, Area, Toggle, Field, Seg, Stepper, DateField, TimeField, List, Row, sheet, confirm, download, toast, cx, isPhone } from '../../core/ui.mjs';
import * as H from './data.mjs';
import { BLOCK, Metric } from './parts.mjs';

// ── 追蹤哪些 ──
export const openItems = () => sheet(() => html`<${Items} />`, { title: '追蹤哪些', sub: '關掉只是不顯示，紀錄都留著', icon: 'list-checks', size: 'm' }).done;
function Items() {
  const on = H.tracked(), goal = (id, p) => html`<${Stepper} value=${H.goalOf(id)} label=${`${H.ITEM[id].name}的目標`} onChange=${(v) => H.setGoal(id, v)} ...${p} />`;
  return html`<div class="he-items"><${List}>${H.ITEMS.map((x) => html`<${Row} key=${x.id} icon=${x.icon} title=${x.name} end=${html`<${Toggle} on=${on.includes(x.id)} label=${x.name} onChange=${(v) => H.track(x.id, v)} />`} />`)}</${List}>
    <h4>目標</h4>${on.includes('water') && html`<${Field} row label="一天喝多少">${goal('water', { min: 500, max: 6000, step: 250, unit: 'ml' })}</${Field}><${Field} row label="一杯是多少"><${Stepper} value=${H.cup()} min=${50} max=${1000} step=${50} unit="ml" label="一杯是多少" onChange=${(v) => settings.set('health.cup', v)} /></${Field}>`}
    ${on.includes('sleep') && html`<${Field} row label="想睡多久"><${Stepper} value=${H.goalOf('sleep') / 60} min=${4} max=${12} step=${0.5} unit="小時" label="想睡多久" onChange=${(v) => H.setGoal('sleep', v * 60)} /></${Field}>`}${on.includes('move') && html`<${Field} row label="一天運動">${goal('move', { min: 5, max: 240, step: 5, unit: '分鐘' })}</${Field}>`}${on.includes('steps') && html`<${Field} row label="一天走">${goal('steps', { min: 1000, max: 40000, step: 500, unit: '步' })}</${Field}>`}</div>`;
}

// ── 記一筆：先挑哪一種，就地記完 ──
export const openLog = ({ type = '', date = today() } = {}) => sheet(({ close }) => html`<${Log} type0=${type} d=${date > today() ? today() : date} close=${close} />`, { title: '記健康', icon: 'heart-pulse', size: 'm' }).done;
function Log({ type0, d, close }) {
  const on = H.tracked(), list = H.ITEMS.filter((x) => on.includes(x.id) || x.id === type0), [type, set] = useState(H.ITEM[type0] ? type0 : list[0]?.id), [n, setN] = useState(0), B = BLOCK[type];
  return html`<div class="he-logs"><nav role="tablist" aria-label="記哪一種">${list.map((x) => html`<button type="button" role="tab" key=${x.id} aria-selected=${type === x.id} class=${cx('t-' + x.tint, type === x.id && 'is-on')} onClick=${() => set(x.id)}><${Icon} n=${x.icon} /><span>${x.name}</span></button>`)}</nav>
    <div class="he-l-b" key=${type + n}>${!type ? html`<p class="he-quiet">先到「追蹤哪些」打開想記的項目。</p>` : B ? html`<${B} d=${d} />` : html`<${Metric} type=${type} d=${d} again=${() => close()} />`}</div>
    <footer><span class="cz-side">${d === today() ? '' : `記在${fmtRelDay(d)}`}</span><span class="sp" />${B && html`<${Btn} onClick=${() => close()}>好了</${Btn}>`}</footer></div>`;
}

// ── 用藥 ──
export const openMed = (id) => sheet(({ close }) => html`<${MedForm} id=${id} close=${close} />`, { title: id ? '改用藥' : '加用藥', icon: 'pill', size: 'm' }).done;
const TIMES = [['08:00', '早上'], ['12:30', '中午'], ['18:30', '晚上'], ['22:00', '睡前']];
function MedForm({ id, close }) {
  const m = id && store.peek(id), r = useRef(), [v, setV] = useState(() => (m ? { title: m.title, dose: m.dose || '', times: m.times, days: m.days || null, end: m.end || null, note: m.note || '', paused: !!m.paused } : { title: '', dose: '', times: ['08:00'], days: null, end: null, note: '', paused: false })), up = (p) => setV((x) => ({ ...x, ...p })), sort = (l) => [...new Set(l)].sort();
  useEffect(() => { if (id) return; const t = setTimeout(() => r.current?.focus(), isPhone.peek() ? 260 : 60); return () => clearTimeout(t); }, []);
  const save = () => { if (!v.title.trim() || !v.times.length) return; H.saveMed(id, { ...v, title: v.title.trim(), dose: v.dose.trim(), days: v.days?.length && v.days.length < 7 ? v.days : null }); toast(id ? '改好了' : `到時間會提醒你「${v.title.trim()}」`, { undo: true, icon: 'check-circle' }); close(); };
  const drop = async () => { if (await confirm({ title: `刪除「${m.title}」？`, text: '吃過的紀錄會一起移到垃圾桶。只是暫時不吃的話，停用就好。', ok: '刪除', danger: true })) { store.remove([id], { label: `刪除「${m.title}」` }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); close(); } };
  return html`<form class="he-form" onSubmit=${(e) => { e.preventDefault(); save(); }}><${Field} label="名稱"><${Input} inputRef=${r} value=${v.title} onInput=${(title) => up({ title })} placeholder="例如：維他命 D" maxlength="40" /></${Field}><${Field} label="份量"><${Input} value=${v.dose} onInput=${(dose) => up({ dose })} placeholder="例如：1 顆、飯後" maxlength="40" /></${Field}
    ><${Field} label="什麼時候吃"><div class="he-times">${v.times.map((t, i) => html`<span key=${t}><${TimeField} size="s" clear=${false} value=${t} onChange=${(x) => up({ times: sort(v.times.map((y, k) => (k === i ? x : y))) })} />${v.times.length > 1 && html`<${IconBtn} n="x" size="s" label=${`拿掉 ${t}`} onClick=${() => up({ times: v.times.filter((y) => y !== t) })} />`}</span>`)}</div><div class="cz-chips">${TIMES.filter(([t]) => !v.times.includes(t)).map(([t, n]) => html`<button type="button" class="cz-chip" key=${t} onClick=${() => up({ times: sort([...v.times, t]) })}><${Icon} n="plus" />${n} ${t}</button>`)}</div></${Field}>
    <${Field} label="哪幾天"><${Seg} block value=${v.days ? 'some' : 'all'} options=${[{ v: 'all', label: '每天' }, { v: 'some', label: '挑幾天' }]} label="哪幾天" onChange=${(x) => up({ days: x === 'all' ? null : [1, 3, 5] })} />${v.days && html`<div class="cz-wd">${[1, 2, 3, 4, 5, 6, 7].map((d) => html`<button type="button" key=${d} class=${v.days.includes(d) ? 'is-on' : ''} aria-pressed=${v.days.includes(d)} aria-label=${'星期' + '一二三四五六日'[d - 1]} onClick=${() => up({ days: v.days.includes(d) ? v.days.filter((x) => x !== d) : [...v.days, d].sort() })}>${'一二三四五六日'[d - 1]}</button>`)}</div>`}</${Field}>
    <${Field} row label="吃到哪一天"><${DateField} size="s" value=${v.end} placeholder="一直吃" onChange=${(end) => up({ end })} /></${Field}><${Field} label="備註"><${Area} value=${v.note} onInput=${(note) => up({ note })} placeholder="哪裡開的、要注意什麼" rows=${2} /></${Field}>
    ${id && html`<${Field} row label="停用"><${Toggle} on=${v.paused} label="停用" onChange=${(paused) => up({ paused })} /></${Field}>`}
    <footer>${id && html`<${Btn} kind="plain" icon="trash" onClick=${drop}>刪除</${Btn}>`}<span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!v.title.trim()}>${id ? '儲存' : '加進來'}</${Btn}></footer></form>`;
}

// ── 看診 ──
export const openVisit = (id, first = {}) => sheet(({ close }) => html`<${VisitForm} id=${id} first=${first} close=${close} />`, { title: id ? '看診紀錄' : '加看診', icon: 'stethoscope', size: 'm' }).done;
function VisitForm({ id, first, close }) {
  const o = id && store.peek(id), r = useRef(), [v, setV] = useState(() => ({ title: '', date: today(), time: null, place: '', doctor: '', note: '', asks: [], ...(o ? { title: o.title, date: o.date, time: o.time, place: o.place || '', doctor: o.doctor || '', note: o.note || '', asks: o.asks || [] } : first) })), [plan, setPlan] = useState(false), up = (p) => setV((x) => ({ ...x, ...p })), past = v.date < today();
  useEffect(() => { if (id) return; const t = setTimeout(() => r.current?.focus(), isPhone.peek() ? 260 : 60); return () => clearTimeout(t); }, []);
  const save = async () => {
    const data = { ...v, title: v.title.trim(), asks: v.asks.filter((a) => a.text.trim()).map((a) => ({ text: a.text.trim(), done: !!a.done })) }; if (!data.title) return;
    if (id) store.update(id, data, { label: '改看診紀錄' }); else store.create('health', { type: 'visit', ...data }, { label: '加看診' });
    if (plan && tools.has('create_event')) await runTool('create_event', { title: data.title, date: v.date, ...(v.time ? { start: v.time, end: minsToTime((mins(v.time) + 60) % 1440) } : { allDay: true }), ...(v.place && { location: v.place }), conflict: 'keep' }, { source: 'user' });
    toast(id ? '改好了' : past ? '記下來了' : '前一天會提醒你', { icon: 'check-circle' }); close();
  };
  return html`<form class="he-form" onSubmit=${(e) => { e.preventDefault(); save(); }}><${Field} label="看什麼"><${Input} inputRef=${r} value=${v.title} onInput=${(title) => up({ title })} placeholder="例如：洗牙、回診、健康檢查" maxlength="60" /></${Field}><${Field} row label="什麼時候"><span class="he-two"><${DateField} size="s" clear=${false} value=${v.date} onChange=${(date) => up({ date })} /><${TimeField} size="s" value=${v.time} onChange=${(time) => up({ time })} /></span></${Field}
    ><${Field} label="在哪裡"><${Input} value=${v.place} onInput=${(place) => up({ place })} placeholder="醫院或診所" maxlength="80" /></${Field}><${Field} label="醫生"><${Input} value=${v.doctor} onInput=${(doctor) => up({ doctor })} placeholder="可以不寫" maxlength="40" /></${Field}
    ><${Field} label="要問醫生的事"><div class="he-asks">${v.asks.map((a, i) => html`<span key=${i}><${Input} value=${a.text} onInput=${(text) => up({ asks: v.asks.map((x, k) => (k === i ? { ...x, text } : x)) })} aria-label=${`第 ${i + 1} 件`} /><${IconBtn} n="x" size="s" label="拿掉" onClick=${() => up({ asks: v.asks.filter((_, k) => k !== i) })} /></span>`)}<${Btn} size="s" kind="plain" icon="plus" onClick=${() => up({ asks: [...v.asks, { text: '', done: false }] })}>加一件</${Btn}></div></${Field}>
    <${Field} label=${past ? '醫生說了什麼' : '備註'}><${Area} value=${v.note} onInput=${(note) => up({ note })} rows=${2} /></${Field}>${!id && !past && html`<${Field} row label="也放進日程" hint="日程裡會看到這個名稱"><${Toggle} on=${plan} label="也放進日程" onChange=${setPlan} /></${Field}>`}
    <footer><span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!v.title.trim()}>${id ? '儲存' : '加進來'}</${Btn}></footer></form>`;
}

// ── 匯出：一列一筆，試算表打得開 ──
export async function exportCSV() {
  const q = (s) => { s = String(s ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : /^[=+\-@]/.test(s) ? "'" + s : s; }, rows = [];
  for (const o of store.all('health').filter((x) => x.date)) rows.push([o.date, o.type === 'sleep' ? [o.start, o.end].filter(Boolean).join('–') : o.time || '', o.type === 'visit' ? '看診' : H.ITEM[o.type]?.name || o.type, o.type === 'visit' ? o.title : o.type === 'ache' ? o.what : o.type === 'mood' ? H.moodOf(o.value)?.say : H.show(o.type, o), ['ache', 'mood', 'visit'].includes(o.type) ? '' : H.unitOf(o.type), o.type === 'sleep' ? H.QUALITY.find((x) => x.v === o.q)?.name || '' : o.type === 'ache' ? H.LEVEL[o.value] : [o.what, o.beat && `心跳 ${o.beat}`, o.place, o.doctor, o.note].filter(Boolean).join('、')]);
  for (const m of store.all('med')) for (const [d, log] of Object.entries(m.logs || {})) for (const [t, v] of Object.entries(log)) rows.push([d, v === 'skip' ? t : v, '用藥', m.title, m.dose || '', v === 'skip' ? '沒吃' : '吃了']);
  for (const c of store.all('cycle')) { rows.push([c.start, '', '經期', '開始', '', '']); if (c.end) rows.push([c.end, '', '經期', '結束', '', '']); }
  if (!rows.length) return 0; rows.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1])); download(new Blob(['\ufeff' + [['日期', '時間', '項目', '紀錄', '單位', '備註'], ...rows].map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }), `健康紀錄 ${today()}.csv`); return rows.length;
}

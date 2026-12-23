// 經期：今天第幾天、開始與結束、月曆、以前的紀錄。推估都標明只是推估。
import { html, useState } from '../../core/lib.mjs';
import { fmtDate, fmtShort, today } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Area, Btn, Card, Chip, Empty, Field, Input, List, Options, Row, Section, Seg, Slider, Toggle, IconBtn, confirm, menu, pickDate, prompt, sheet, toast } from '../../core/ui.mjs';
import { askDoctor, cycleDay, dayNote, drop, endPeriod, guessNext, openPeriod, periodAt, periods, prefs, saveDay, savePrefs, startPeriod } from './data.mjs';
import { FLOW, MODES, MOODS, SYMPTOMS, gaps, nameOf, oddCycle, spans, usualLength } from './cycle.mjs';
import { store } from '../../core/store.mjs';
import { estText } from './summary.mjs';
import { CycleCal } from './cycle-cal.mjs';
import { attempt, Frame, say } from './parts.mjs';

export default function CyclePage() {
  const pane = usePane(), now = today(), c = prefs().cycle, open = openPeriod(), list = spans(periods(), now), rest = c.mode === 'pregnant' || c.mode === 'stopped', odd = !rest && oddCycle(periods()), seen = prefs().seenCycle;
  const act = (d) => attempt(() => (open ? endPeriod(d) : startPeriod(d)), open ? `記下 ${fmtShort(d)} 結束` : `記下 ${fmtShort(d)} 開始`, { icon: 'calendar-heart' }), other = async (e) => { const d = await pickDate(e.currentTarget, null, { clear: false, max: now }); if (d) act(d); };
  const keep = () => { const v = askDoctor(`上次隔了 ${odd.days} 天，以前是 ${odd.lo}–${odd.hi} 天`); savePrefs({ seenCycle: periods().at(-1).id }); toast(v ? '寫進下次看診要問的了' : '先記著，下次看診會放進去', { icon: 'stethoscope' }); };
  return html`<${Frame} title="經期" actions=${html`<${IconBtn} n="sliders-horizontal" label="週期設定" onClick=${openSetup} />`}><div class="hl-two"><div>
    <${Card} class="hl-card hl-cy"><${Status} />${rest ? html`<${Btn} icon="notebook-pen" block onClick=${() => openDay(now)}>記今天的狀況</${Btn}>` : html`<div class="hl-act"><${Btn} kind="primary" class="hl-drink" onClick=${() => act(now)}>${open ? '今天結束了' : '今天開始了'}</${Btn}><${Btn} onClick=${other}>別天</${Btn}></div><${Btn} kind="plain" icon="notebook-pen" block onClick=${() => openDay(now)}>記今天的狀況</${Btn}>`}</${Card}>
    ${odd && seen !== periods().at(-1)?.id && html`<${Card} class="hl-books"><div class="hl-odd"><span /><div style=${{ display: 'block', margin: 0 }}><b>上次隔了 ${odd.days} 天，和你平常不一樣</b><p>以前是 ${odd.lo}–${odd.hi} 天。要不要記下來問醫生？</p></div><div><${Btn} size="s" kind="plain" onClick=${keep}>記下來</${Btn}><${Btn} size="s" kind="plain" onClick=${() => savePrefs({ seenCycle: periods().at(-1).id })}>不用</${Btn}></div></div></${Card}>`}</div>
    <${Card}><${CycleCal} onPick=${openDay} /></${Card}></div>
    <${Section} title="以前的紀錄" note=${list.length ? `平常 ${usualLength(periods())} 天` : ''}>${list.length ? html`<${Card} class="hl-books"><${History} list=${list} /></${Card}>` : html`<${Card}><${Empty} small icon="calendar-heart" title="從這次開始記就好" text="以前記在《餘溫》的月汐，可以帶進來。" action=${html`<${Btn} onClick=${() => pane.go('#/health/import')}>帶進來</${Btn}>`} /></${Card}>`}</${Section}></${Frame}>`;
}
function Status() {
  const now = today(), n = cycleDay(now), g = guessNext(now), c = prefs().cycle, open = openPeriod(), mode = MODES.find((m) => m.v === c.mode);
  if (c.mode === 'pregnant' || c.mode === 'stopped') return html`<div class="hl-st"><p class="hl-big"><b>${mode.label}</b></p><p>不推估下一次。想記的時候，還是可以記當天的狀況。</p></div>`;
  if (!n) return html`<div class="hl-st"><p class="hl-big"><b>還沒有紀錄</b></p><p>開始的那天按一下就好，結束的時候再按一次。</p></div>`;
  const why = { few: `再記 ${g.need} 次開始的日子，就能推估下一次`, off: '沒有顯示推估' }[g.why];
  return html`<div class="hl-st"><p class="hl-big"><b>${open ? `經期第 ${n} 天` : `第 ${n} 天`}</b></p>${g.ok ? html`<p>${g.late ? html`比推估的範圍晚了 ${g.late} 天` : html`推估下次 <b>${estText(g.next)}</b> 開始`}</p><small>只是推估：看你最近 ${g.n} 次的間隔（${g.lo === g.hi ? g.lo : `${g.lo}–${g.hi}`} 天）算的，不能用來避孕或判斷身體狀況。</small>` : html`<p>${why}</p>`}</div>`;
}
function History({ list }) {
  const all = [...list].reverse(), [n, set] = useState(8), gap = new Map(gaps(periods()).map((x) => [x.start, x.days]));
  const act = (e, s) => menu(e.currentTarget, [{ label: '改開始的日子', icon: 'pencil', run: () => move(s, 'date') }, { label: s.open || s.guess ? '補上結束的日子' : '改結束的日子', icon: 'pencil', run: () => move(s, 'end') }, { label: '刪掉這一次', icon: 'trash-2', danger: true, run: () => attempt(() => drop(s.id, '刪掉一次經期'), '刪掉了') }], { title: fmtShort(s.start) + ' 開始' });
  const move = (s, k) => sheet(({ close }) => html`<${MoveForm} s=${s} k=${k} close=${close} />`, { title: k === 'date' ? '哪一天開始' : '哪一天結束', size: 's' });
  return html`<${List}>${all.slice(0, n).map((s) => html`<${Row} key=${s.id} title=${`${fmtDate(s.start, { week: false })} – ${s.open ? '現在' : fmtShort(s.end)}${s.guess ? '（沒記結束）' : ''}`} sub=${[`${s.days} 天`, gap.has(s.start) && `隔 ${gap.get(s.start)} 天後下一次`].filter(Boolean).join('・')} end=${html`<${IconBtn} n="pencil" label="改這一次" onClick=${(e) => act(e, s)} />`} />`)}${all.length > n && html`<${Btn} kind="plain" block onClick=${() => set(n + 24)}>再看 ${all.length - n} 次</${Btn}>`}</${List}>`;
}
function MoveForm({ s, k, close }) {
  const [d, set] = useState(k === 'date' ? s.start : s.end), save = () => { try { const o = store.peek(s.id), start = k === 'date' ? d : o.date, end = k === 'end' ? d : o.end; if (d > today()) throw new Error('這一天還沒到'); if (end && end < start) throw new Error('結束不會早於開始，換一天看看'); const hit = periods().find((p) => p.id !== s.id && p.date <= (end || start) && (p.end || p.date) >= start); if (hit) throw new Error(`和 ${fmtShort(hit.date)} 開始的那次重疊了`); store.update(s.id, { date: start, end: end || null }, { label: '改經期的日子' }); close(true); toast('改好了', { undo: true }); } catch (e) { say(e); } };
  return html`<div class="cz-form"><${Field}><button type="button" class="cz-sel" onClick=${async (e) => { const v = await pickDate(e.currentTarget, d, { clear: false, max: today() }); if (v) set(v); }}><span>${fmtDate(d)}</span></button></${Field}><${Btn} kind="primary" block onClick=${save}>儲存</${Btn}></div>`;
}
// 一天的狀況
export function openDay(date, k) { if (date > today()) { toast(k?.est ? '這天是推估可能開始的日子，到了再記' : '這一天還沒到'); return null; } return sheet(({ close }) => html`<${DayForm} date=${date} close=${close} />`, { title: fmtDate(date), size: 'm' }); }
function DayForm({ date, close }) {
  const o = dayNote(date), on = periodAt(date), [f, set] = useState({ flow: o?.flow || null, symptoms: o?.symptoms || [], mood: o?.mood || [], pain: o?.pain ?? null, meds: o?.meds || '', note: o?.note || '' }), [all, setAll] = useState(false), put = (p) => set((x) => ({ ...x, ...p })), flip = (k, v) => put({ [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] }), rest = ['pregnant', 'stopped'].includes(prefs().cycle.mode);
  const own = [...new Set([...prefs().signs, ...f.symptoms.filter((s) => !SYMPTOMS.some(([id]) => id === s))])], syms = [...(all ? SYMPTOMS : SYMPTOMS.slice(0, 8)).map(([id]) => id), ...f.symptoms.filter((s) => SYMPTOMS.slice(8).some(([id]) => id === s) && !all), ...own], add = async () => { const v = (await prompt({ title: '加一種症狀', placeholder: '例如：偏頭痛', ok: '加進去' }))?.trim(); if (v) { savePrefs((p) => ({ signs: [...new Set([...p.signs, v])] })); put({ symptoms: [...new Set([...f.symptoms, v])] }); } };
  const save = () => { try { saveDay(date, f); close(true); toast('記好了', { undo: true, icon: 'calendar-heart' }); } catch (e) { say(e); } }, mark = (fn, text) => { if (attempt(fn, text)) close(true); }, gone = async () => { if (await confirm({ title: '刪掉這一次？', text: `${fmtShort(on.date)} 開始的這次會移到垃圾桶。`, ok: '刪掉', danger: true })) mark(() => drop(on.id, '刪掉一次經期'), '刪掉了'); };
  return html`<div class="cz-form hl-form">${!rest && html`<div class="hl-pd">${on ? html`<span>${on.date === date ? '這天開始' : on.end === date ? '這天結束' : `${fmtShort(on.date)} 開始的第 ${Math.round((Date.parse(date) - Date.parse(on.date)) / 864e5) + 1} 天`}</span>${on.end !== date && html`<${Btn} size="s" onClick=${() => mark(() => endPeriod(date), `記下 ${fmtShort(date)} 結束`)}>到這天結束</${Btn}>`}<${IconBtn} n="trash-2" size="s" label="刪掉這一次" onClick=${gone} />` : html`<span>這天不在經期裡</span><${Btn} size="s" onClick=${() => mark(() => startPeriod(date), `記下 ${fmtShort(date)} 開始`)}>從這天開始</${Btn}>`}</div>`}
    <${Field} label="流量"><${Seg} block label="流量" value=${f.flow} options=${FLOW} onChange=${(v) => put({ flow: v === f.flow ? null : v })} /></${Field}>
    <${Field} label="症狀"><div class="hl-chips">${syms.map((s) => html`<${Chip} key=${s} on=${f.symptoms.includes(s)} onClick=${() => flip('symptoms', s)}>${nameOf(s)}</${Chip}>`)}${!all && html`<${Chip} onClick=${() => setAll(true)}>更多</${Chip}>`}<${Chip} icon="plus" onClick=${add}>自己加</${Chip}></div></${Field}>
    <${Field} label=${html`疼痛<span class="hl-v">${f.pain == null ? '沒記' : `${f.pain} / 10`}</span>`}><${Slider} label="疼痛" min=${0} max=${10} value=${f.pain ?? 0} onChange=${(v) => put({ pain: v })} /></${Field}>
    <${Field} label="心情"><div class="hl-chips">${MOODS.map(([id, n]) => html`<${Chip} key=${id} on=${f.mood.includes(id)} onClick=${() => flip('mood', id)}>${n}</${Chip}>`)}</div></${Field}>
    <${Field} label="用藥"><${Input} value=${f.meds} placeholder="例如：止痛藥 1 顆" onInput=${(v) => put({ meds: v })} /></${Field}><${Field} label="備註"><${Area} rows=${2} value=${f.note} onInput=${(v) => put({ note: v })} /></${Field}>
    <div class="hl-foot">${o && html`<${Btn} kind="danger" onClick=${() => mark(() => drop(o.id, '清掉這天的狀況'), '清掉了')}>清掉</${Btn}>`}<${Btn} kind="primary" block onClick=${save}>儲存</${Btn}></div></div>`;
}
function openSetup() { return sheet(({ close }) => html`<${SetupForm} close=${close} />`, { title: '週期設定', size: 's' }); }
function SetupForm({ close }) {
  const c = prefs().cycle, pane = usePane(), rest = c.mode === 'pregnant' || c.mode === 'stopped', go = (to) => () => { close(); pane.go(to); };
  return html`<div class="cz-form"><${Field} label="現在的狀況"><${Options} label="現在的狀況" cols=${2} value=${c.mode} options=${MODES} onChange=${(mode) => savePrefs({ cycle: { mode } })} /></${Field}><${Field} label="顯示推估" hint=${rest ? '懷孕與停經時本來就不推估' : c.mode === 'irregular' ? '不太規律時，範圍會抓寬一點' : '至少要有兩次完整的間隔才會推估'} row><${Toggle} on=${c.show && !rest} disabled=${rest} label="顯示推估" onChange=${(show) => savePrefs({ cycle: { show } })} /></${Field}><${List}><${Row} icon="bell" title="提醒" meta=${prefs().remind.cycle.on ? '開' : '關'} onClick=${go('#/health/setup/remind')} /><${Row} icon="download" title="從餘溫帶進來" onClick=${go('#/health/import')} /></${List}></div>`;
}

// 排時間的幾個小幫手：找空檔、把有空的時間貼給別人、今天來不及了、把待辦排進空檔、倒推計畫。
// 都先給看會變成什麼樣子，按了才改，而且一次就能復原。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { today, addDays, nowISO, dateOf, timeOf, fmtRelDay, fmtRange, fmtDuration, fmtDate, startOfWeek, diffDays, WEEK, weekday, hm, mins, minsToTime } from '../../core/time.mjs';
import { occurrences, busyBetween, scheduleOpts, isTaskOpen, byUrgency, editEvent } from '../../core/agenda.mjs';
import { availability } from '../../cal/share.mjs';
import { suggest } from '../../cal/schedule.mjs';
import { tzLabel } from '../../cal/tz.mjs';
import { Btn, IconBtn, Icon, Seg, Select, Check, DateField, TimeField, Input, Area, Empty, Spinner, Stepper, Toggle, sheet, toast, copyText, useAsync } from '../../core/ui.mjs';
import { openings, rearranged, backplan } from './tools.mjs';
import { openEditor, pickZone } from './editor.mjs';
import { shifted } from './item.mjs';

const LENS = [15, 30, 45, 60, 90, 120, 180, 240].map((v) => ({ v, label: fmtDuration(v) })), wk = (d) => `週${WEEK[weekday(d) % 7]}`;
const RANGES = () => { const T = today(), mon = startOfWeek(T, settings.get('week.first', 1)); return [['three', '三天內', T, addDays(T, 2)], ['week', '這週', T, addDays(mon, 6)], ['next', '下週', addDays(mon, 7), addDays(mon, 13)], ['two', '兩週內', T, addDays(T, 13)], ['pick', '自己選…', T, addDays(T, 6)]]; };
const Range = ({ v, set, from, to, setSpan }) => html`<${Select} value=${v} label="哪段日期" options=${RANGES().map(([k, l]) => ({ v: k, label: l }))} onChange=${(k) => { const r = RANGES().find((x) => x[0] === k); set(k); setSpan([r[2], r[3]]); }} />${v === 'pick' && html`<div class="ca-two"><${DateField} value=${from} clear=${false} min=${today()} onChange=${(d) => setSpan([d, d > to ? d : to])} /><span>到</span><${DateField} value=${to} clear=${false} min=${from} onChange=${(d) => setSpan([from, d])} /></div>`}`;

// ── 找空檔 ──
export function openFree(tab = 'me') { return sheet(({ close }) => html`<${Free} tab=${tab} close=${close} />`, { title: '找空檔', center: true, size: 'm', cls: 'ca-sh' }); }
function Free({ tab: t0, close }) {
  const [tab, setTab] = useState(t0), [min, setMin] = useState(60), [k, setK] = useState('week'), [[from, to], setSpan] = useState(() => { const r = RANGES()[1]; return [r[2], r[3]]; });
  return html`<div class="ca-free"><${Seg} block label="給誰看" value=${tab} onChange=${setTab} options=${[{ v: 'me', label: '自己要排' }, { v: 'share', label: '貼給別人挑' }]} />
    <div class="ca-free-o"><${Select} value=${min} label="要多久" options=${LENS} onChange=${setMin} /><${Range} v=${k} set=${setK} from=${from} to=${to} setSpan=${setSpan} /></div>
    ${tab === 'me' ? html`<${Slots} min=${min} from=${from} to=${to} pick=${(s) => { close(); openEditor(null, { draft: { title: '', startAt: s.startAt, endAt: s.endAt, allDay: false, reminders: settings.get('cal.remind', []).map((n) => ({ offsetMinutes: n, channel: 'notification' })) } }); }} />` : html`<${Share} min=${min} from=${from} to=${to} />`}</div>`;
}
function Slots({ min, from, to, pick }) {
  const [list, err] = useAsync(() => openings(min, { from, to, limit: 40, step: 30 }), [min, from, to]), by = useMemo(() => { const m = new Map(); for (const s of [...(list || [])].sort((a, b) => a.startAt.localeCompare(b.startAt))) { const d = dateOf(s.startAt); m.set(d, [...(m.get(d) || []), s]); } return [...m]; }, [list]);
  if (err) return html`<p class="ca-err">${err.message}</p>`; if (!list) return html`<div class="ca-wait"><${Spinner} /></div>`;
  if (!by.length) return html`<${Empty} small icon="calendar-dots" title=${`這段時間沒有 ${fmtDuration(min)} 的空檔`} text="縮短時間或換一段日期再看看。" />`;
  return html`<div class="ca-slots">${by.map(([d, l]) => html`<section key=${d}><h4><b>${fmtRelDay(d)}</b><small>${+d.slice(5, 7)}/${+d.slice(8)} ${wk(d)}</small></h4><div>${l.map((s) => html`<button type="button" key=${s.startAt} class=${s.score > 0.75 ? 'is-good' : ''} title=${s.reasons?.join('、')} onClick=${() => pick(s)}>${timeOf(s.startAt)}<small>– ${timeOf(s.endAt)}</small></button>`)}</div></section>`)}</div>`;
}
function Share({ min, from, to }) {
  const [tz, setTz] = useState(null), [edit, setEdit] = useState(null), auto = useMemo(() => availability(occurrences(addDays(from, -1), addDays(to, 1)), { ...scheduleOpts({ from, to, now: nowISO() }), minMinutes: min, ...(tz && { alsoTz: tz }) }), [min, from, to, tz]), text = edit ?? auto;
  return html`<div class="ca-share"><${Area} value=${text} rows=${5} max=${280} label="要貼的文字" onInput=${setEdit} /><p class="cz-dim">只寫出空的時間，不會提到你在忙什麼。</p><footer class="ca-f"><${Btn} kind="plain" icon="globe" onClick=${async (e) => { if (tz) { setTz(null); setEdit(null); return; } const z = await pickZone(e.currentTarget, null); if (z) { setTz(z); setEdit(null); } }}>${tz ? `不寫${tzLabel(tz)}` : '加對方的時間'}</${Btn}><span class="sp" />${edit !== null && html`<${Btn} kind="plain" onClick=${() => setEdit(null)}>重寫</${Btn}>`}<${Btn} kind="primary" icon="copy" onClick=${async () => { if (await copyText(text)) toast('複製好了，貼給對方就好'); }}>複製</${Btn}></footer></div>`;
}

// ── 今天來不及了 ──
export function openRearrange() { return sheet(({ close }) => html`<${Late} close=${close} />`, { title: '重排今天剩下的', center: true, size: 'm', cls: 'ca-sh' }); }
function Late({ close }) {
  const [from, setFrom] = useState(hm()), [len, setLen] = useState(60), [missed, setMissed] = useState(true), [off, setOff] = useState(new Set()), until = len && mins(from) + len < 1440 ? minsToTime(mins(from) + len) : null, [plan, err] = useAsync(() => rearranged({ from, until, missed }), [from, until, missed]), moves = plan?.moves || [], on = moves.filter((m) => !off.has(m.o.key)), fail = plan?.failed || [], [push, setPush] = useState(new Set());
  const flip = (s, set, k) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); set(n); }, T = today(), list = occurrences(T, T);
  const run = () => { store.tx('重排今天', () => { for (const m of on) editEvent(m.o, { startAt: m.startAt, endAt: m.endAt }); for (const k of push) { const o = list.find((x) => x.key === k); if (o) editEvent(o, shifted(o, { days: 1 })); } }); close(); toast(`重排了 ${on.length + push.size} 個`, { undo: true, icon: 'check-circle' }); };
  return html`<div class="ca-late"><div class="ca-late-f"><span>從</span><${TimeField} value=${from} clear=${false} label="從幾點開始" onChange=${(v) => { setFrom(v); setOff(new Set()); }} /><span>起</span><${Select} value=${len} label="多久空不出來" options=${[[30, '30 分鐘'], [60, '1 小時'], [90, '1 個半小時'], [120, '2 小時'], [180, '3 小時'], [0, '今天都不行']].map(([v, label]) => ({ v, label }))} onChange=${(v) => { setLen(v); setOff(new Set()); }} />${len > 0 && html`<span>空不出來</span>`}</div>
    ${err ? html`<p class="ca-err">${err.message}</p>` : !plan ? html`<div class="ca-wait"><${Spinner} /></div>` : !moves.length && !fail.length ? html`<${Empty} small icon="check-circle" title="不用重排" text=${plan.kept?.some((k) => k.blocked) ? `「${plan.kept.find((k) => k.blocked).title}」是固定的，要自己決定去不去。` : '這段時間沒有可以移動的日程，其他的都還趕得上。'} />` : html`${moves.length > 0 && html`<ul class="ca-moves">${moves.map((m) => { const x = !off.has(m.o.key); return html`<li key=${m.o.key} class=${x ? '' : 'is-off'}><${Check} on=${x} label=${titleOf(m.o.event)} onChange=${() => flip(off, setOff, m.o.key)} /><div><b>${titleOf(m.o.event)}</b><p><s>${timeOf(m.o.startAt)}</s><${Icon} n="arrow-right" /><strong>${dateOf(m.startAt) !== T ? fmtRelDay(dateOf(m.startAt)) + ' ' : ''}${fmtRange(m.startAt, m.endAt)}</strong></p>${m.why && html`<small>${m.why}</small>`}</div></li>`; })}</ul>`}
      ${fail.length > 0 && html`<h4>今天放不下</h4><ul class="ca-moves">${fail.map((m) => html`<li key=${m.key}><${Check} on=${push.has(m.key)} label=${'改到明天：' + m.title} onChange=${() => flip(push, setPush, m.key)} /><div><b>${m.title}</b><p>勾起來就改到明天同一時間</p>${m.why && html`<small>${m.why}</small>`}</div></li>`)}</ul>`}`}
    <label class="ca-ask"><${Toggle} on=${missed} label="稍早沒做的也一起補排" onChange=${setMissed} />今天稍早沒做的，也一起找時間</label><p class="cz-dim">只動標成「可以移動」或「還沒確定」的日程。</p><footer class="ca-f"><span class="sp" /><${Btn} kind="plain" onClick=${() => close()}>先不要</${Btn}><${Btn} kind="primary" disabled=${!on.length && !push.size} onClick=${run}>${on.length + push.size ? `改這 ${on.length + push.size} 個` : '沒有要改的'}</${Btn}></footer></div>`;
}

// ── 把待辦排進空檔 ──
export const loose = () => store.all('task', { archived: false }).filter((t) => isTaskOpen(t) && !t.plannedAt && t.status !== 'waiting' && !(t.parentId && store.has(t.parentId))).sort(byUrgency);
export function openArrange() { return sheet(({ close }) => html`<${Arrange} close=${close} />`, { title: '把待辦排進空檔', center: true, size: 'm', cls: 'ca-sh' }); }
function Arrange({ close }) {
  const all = useMemo(loose, []), T = today(), soon = all.filter((t) => t.due && t.due <= addDays(T, 7)), [sel, setSel] = useState(() => new Set((soon.length ? soon : all).slice(0, 5).map((t) => t.id))), [len, setLen] = useState({}), [days, setDays] = useState(5), [step, setStep] = useState(0), [way, setWay] = useState(null), from = hm() > '20:00' ? addDays(T, 1) : T, to = addDays(from, days - 1);
  const plans = useMemo(() => (step ? suggest(all.filter((t) => sel.has(t.id)).map((t) => ({ id: t.id, title: titleOf(t), estimate: len[t.id] || t.estimate || 30, due: t.due, priority: t.priority })), busyBetween(addDays(from, -1), addDays(to, 1)), scheduleOpts({ from, to, now: nowISO() })).filter((p) => !p.sameAs) : []), [step]), plan = plans.find((p) => p.id === way) || plans[0];
  // 太長的會拆成幾次：第一次排在待辦本身，其他的各做成一個日程，連回那件待辦
  const run = () => { store.tx('排進空檔', () => { for (const it of plan.items) { if (it.part === 1) store.update(it.draft.id, { plannedAt: it.startAt, estimate: it.parts > 1 ? it.minutes : it.draft.estimate }); else store.create('event', { title: `${it.draft.title}（${it.part}/${it.parts}）`, startAt: it.startAt, endAt: it.endAt, category: store.peek(it.draft.id)?.category || 'other', flexibility: 'flexible', links: [{ to: it.draft.id, rel: 'related' }] }); } }); close(); toast(`排好 ${new Set(plan.items.map((x) => x.draft.id)).size} 件`, { undo: true, icon: 'check-circle' }); go('#/calendar/' + plan.items[0].date); };
  if (!all.length) return html`<${Empty} icon="checks" title="沒有還沒排時間的待辦" action=${html`<${Btn} icon="arrow-right" onClick=${() => { close(); go('#/tasks'); }}>看待辦</${Btn}>`} />`;
  if (!step) return html`<div class="ca-arr"><ul>${all.slice(0, 30).map((t) => html`<li key=${t.id} class=${sel.has(t.id) ? '' : 'is-off'}><${Check} on=${sel.has(t.id)} label=${titleOf(t)} onChange=${() => { const n = new Set(sel); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); setSel(n); }} /><div><b>${titleOf(t)}</b>${t.due && html`<small class=${t.due < T ? 'is-late' : ''}>${fmtRelDay(t.due)}${t.due < T ? '過期' : '截止'}</small>`}</div><${Select} size="s" value=${len[t.id] || t.estimate || 30} label=${`「${titleOf(t)}」要多久`} options=${[...new Set([10, 15, 30, 45, 60, 90, 120, 180, 240, t.estimate || 30])].sort((a, b) => a - b).map((v) => ({ v, label: fmtDuration(v) }))} onChange=${(v) => setLen({ ...len, [t.id]: v })} /></li>`)}</ul>
    <footer class="ca-f"><span class="ca-arr-d">排在<${Select} size="s" value=${days} label="幾天內" options=${[[1, from === T ? '今天' : '明天'], [2, '兩天內'], [3, '三天內'], [5, '五天內'], [7, '一週內'], [14, '兩週內']].map(([v, label]) => ({ v, label }))} onChange=${setDays} /></span><span class="sp" /><${Btn} kind="primary" disabled=${!sel.size} onClick=${() => { setWay(null); setStep(1); }}>看看怎麼排</${Btn}></footer></div>`;
  if (!plan?.items.length) return html`<div class="ca-arr"><${Empty} small icon="calendar-dots" title="這幾天放不下" text="減少幾件，或多給幾天。" /><footer class="ca-f"><${Btn} icon="caret-left" onClick=${() => setStep(0)}>回去改</${Btn}></footer></div>`;
  const by = new Map(); for (const it of plan.items.slice().sort((a, b) => a.startAt.localeCompare(b.startAt))) by.set(it.date, [...(by.get(it.date) || []), it]);
  return html`<div class="ca-arr">${plans.length > 1 && html`<${Seg} block label="排法" value=${plan.id} onChange=${setWay} options=${plans.map((p) => ({ v: p.id, label: p.name }))} />`}<p class="cz-dim">${plan.desc}</p>
    <div class="ca-plan">${[...by].map(([d, l]) => html`<section key=${d}><h4><b>${fmtRelDay(d)}</b><small>${fmtDuration(l.reduce((s, x) => s + x.minutes, 0))}</small></h4>${l.map((x) => html`<p key=${x.startAt}><span>${fmtRange(x.startAt, x.endAt)}</span>${x.draft.title}${x.parts > 1 && html`<small>第 ${x.part} 次，共 ${x.parts} 次</small>`}</p>`)}</section>`)}</div>
    ${plan.failed.length > 0 && html`<p class="ca-hit"><${Icon} n="warning" />放不下：${plan.failed.map((x) => x.draft.title).join('、')}</p>`}
    <footer class="ca-f"><${Btn} kind="plain" icon="caret-left" onClick=${() => setStep(0)}>回去改</${Btn}><span class="sp" /><${Btn} kind="primary" onClick=${run}>就這樣排</${Btn}></footer></div>`;
}

// ── 倒推計畫 ──
const SHAPES = [['report', '報告', [['找資料', 3], ['寫初稿', 4], ['修改', 2]]], ['exam', '考試', [['讀完一輪', 5], ['做題目', 3], ['複習錯的', 2]]], ['trip', '旅行', [['訂交通和住宿', 2], ['排行程', 2], ['打包', 1]]], ['work', '作品', [['草圖', 2], ['製作', 5], ['修整和拍照', 2]]], ['event', '活動', [['決定內容和人選', 3], ['準備東西', 4], ['最後確認', 1]]]];
export function openBackplan(first = {}) { return sheet(({ close }) => html`<${Back} first=${first} close=${close} />`, { title: '從截止日往回排', center: true, size: 'm', cls: 'ca-sh' }); }
function Back({ first, close }) {
  const [title, setTitle] = useState(first.title || ''), [due, setDue] = useState(first.due || addDays(today(), 14)), [st, setSt] = useState((first.stages || SHAPES[0][2]).map(([t, d]) => ({ t, d }))), [as, setAs] = useState('task'), ok = st.filter((s) => s.t.trim()), key = JSON.stringify([due, ok]);
  const [plan, err] = useAsync(() => (ok.length ? backplan({ title: title || '計畫', deadline: due, stages: ok.map((s) => ({ title: s.t.trim(), days: s.d })) }) : Promise.resolve([])), [key]), need = ok.reduce((s, x) => s + x.d, 0), have = diffDays(today(), due), up = (i, p) => setSt(st.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const run = () => { const name = title.trim(), l = plan.filter((p) => p.startAt); store.tx(`倒推「${name}」`, () => { for (const p of l) { const t = `${name}：${p.title}`; if (as === 'task') store.create('task', { title: t, start: dateOf(p.startAt), due: dateOf(p.endAt) }); else store.create('event', { title: t, allDay: true, startAt: dateOf(p.startAt), endAt: dateOf(p.endAt), flexibility: 'flexible', busy: 'free' }); } if (as === 'event') store.create('event', { title: `${name}截止`, allDay: true, startAt: due, endAt: due, priority: 'high' }); }); close(); toast(`排好 ${l.length} 個階段`, { undo: true, icon: 'check-circle' }); go(as === 'task' ? '#/tasks?view=next' : '#/calendar/' + dateOf(l[0].startAt)); };
  return html`<div class="ca-back"><div class="ca-back-h"><${Input} auto value=${title} onInput=${setTitle} placeholder="要完成什麼，例如：期末報告" aria-label="要完成什麼" /><${DateField} value=${due} clear=${false} min=${addDays(today(), 1)} label="截止日" onChange=${setDue} /></div>
    <div class="cz-chips">${SHAPES.map(([k, n, l]) => html`<button type="button" key=${k} class="cz-chip" onClick=${() => setSt(l.map(([t, d]) => ({ t, d })))}><span>${n}</span></button>`)}</div>
    <ol class="ca-st">${st.map((s, i) => { const p = plan?.find((x) => x.stage === ok.indexOf(s)); return html`<li key=${i}><${Input} value=${s.t} aria-label=${`第 ${i + 1} 階段`} placeholder="這個階段做什麼" onInput=${(t) => up(i, { t })} /><${Stepper} value=${s.d} min=${1} max=${90} unit="天" label=${`${s.t || '這個階段'}要幾天`} onChange=${(d) => up(i, { d })} /><${IconBtn} n="x" size="s" label="拿掉" disabled=${st.length < 2} onClick=${() => setSt(st.filter((_, k) => k !== i))} />${p?.startAt && html`<small>${p.startAt.slice(0, 10) === p.endAt.slice(0, 10) ? fmtDate(dateOf(p.startAt)) : `${fmtDate(dateOf(p.startAt))} 到 ${fmtDate(dateOf(p.endAt))}`}${p.warning ? `　${p.warning}` : ''}</small>`}</li>`; })}</ol>
    <${Btn} size="s" kind="plain" icon="plus" onClick=${() => setSt([...st, { t: '', d: 1 }])}>加一個階段</${Btn}>
    ${err ? html`<p class="ca-hit"><${Icon} n="warning" />${err.message}</p>` : need > have ? html`<p class="ca-hit"><${Icon} n="warning" />需要 ${need} 天，只剩 ${have} 天，每個階段會縮短</p>` : null}
    <footer class="ca-f"><${Seg} size="s" label="排成什麼" value=${as} onChange=${setAs} options=${[{ v: 'task', label: '待辦' }, { v: 'event', label: '日程' }]} /><span class="sp" /><${Btn} kind="primary" disabled=${!title.trim() || !plan?.some((p) => p.startAt)} onClick=${run}>排進去</${Btn}></footer></div>`;
}

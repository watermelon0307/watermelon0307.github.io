// 專注。上面是這一段：做什麼、多久、開始；下面是今天做了哪些、這禮拜的樣子。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { sessionsOn, minutesOn, isTaskOpen } from '../../core/agenda.mjs';
import { today, addDays, timeOf, toDate, fmtDuration, fmtRelDay, atISO, hm, addMinutes, mins, WEEK } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Chip, Input, DateField, TimeField, Stepper, Skeleton, cx, menu, sheet, popover, toast, prompt } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { now, tick, clock, isRunning, passed, start, prefs, setPrefs, nameOf, logSession, dropSession, editSession } from './clock.mjs';
import { pickTask, Controls, Over, Aside, Prefs, Sounds } from './parts.mjs';
import { playing } from './sound.mjs';
import Room from './room.mjs';

const nameS = (s) => s.title || (s.taskId && store.get(s.taskId) ? titleOf(store.get(s.taskId)) : '') || '專注';

export default function Focus({ query }) {
  const pane = usePane(), narrow = pane.size === 'narrow', r = now(), [room, setRoom] = useState(false), [pick, setPick] = useState({ taskId: null, title: '' });
  useEffect(() => {
    if (query.start == null && !query.task) return; const id = query.task && store.peek(query.task)?.kind === 'task' ? query.task : null, m = Math.min(600, Math.max(0, +query.start || 0)); pane.go('#/focus', { replace: true });
    if (isRunning(now())) { toast('已經有一段在計時了'); return; } if (id) setPick({ taskId: id, title: '' }); if (query.start != null) start({ minutes: m || prefs().minutes, taskId: id });
  }, [query.start, query.task]);
  usePlace({ title: '專注', ids: r?.taskId ? [r.taskId] : [], text: () => `今天專注了 ${fmtDuration(minutesOn())}` }); if (room) return html`<${Room} close=${() => setRoom(false)} />`;
  const more = (e) => menu(e.currentTarget, [{ label: '補記一段', icon: 'clock-counter-clockwise', run: () => openLog() }, { label: '調整長度和休息', icon: 'sliders-horizontal', run: () => sheet(() => html`<${Prefs} />`, { title: '專注的習慣', center: true, size: 's' }) }]);
  return html`<${Page} class="fo" title="專注" actions=${html`<${IconBtn} n=${playing.value ? 'volume-2' : 'volume-x'} label="環境音" on=${playing.value} onClick=${(e) => popover(e.currentTarget, () => html`<${Sounds} />`, { width: 300 })} />${!narrow && html`<${Btn} icon="lamp-desk" onClick=${() => setRoom(true)}>進自習室</${Btn}>`}<${IconBtn} n="dots-three" label="更多" onClick=${more} />`}>
    <section class=${cx('fo-now', r && 'k-' + r.kind)}>${r ? isRunning(r) ? html`<${Running} r=${r} />` : html`<${Over} r=${r} />` : html`<${Ready} pick=${pick} setPick=${setPick} />`}${narrow && html`<${Btn} kind="plain" icon="lamp-desk" onClick=${() => setRoom(true)}>進自習室</${Btn}>`}</section>
    <${Records} narrow=${narrow} />
  </${Page}>`;
}

function Ready({ pick, setPick }) {
  const p = prefs(), [m, setM] = useState(p.minutes), t = pick.taskId && store.get(pick.taskId), ok = t && !t.deletedAt && isTaskOpen(t), go = () => { if (m) setPrefs({ minutes: m }); start({ minutes: m, taskId: ok ? pick.taskId : null, title: ok ? '' : pick.title.trim() }); };
  const dial = [5, 15, 25, 45, 60]; return html`<div class="fo-what">${ok ? html`<${Chip} icon="check-circle" onRemove=${() => setPick({ taskId: null, title: '' })}>${titleOf(t)}</${Chip}>` : html`<${Input} value=${pick.title} onInput=${(title) => setPick({ taskId: null, title })} onEnter=${go} placeholder="這一段要做什麼" aria-label="這一段要做什麼" end=${html`<${IconBtn} n="list-checks" size="s" label="從待辦挑" onClick=${(e) => pickTask(e.currentTarget, null, (taskId) => setPick({ taskId, title: '' }))} />`} />`}</div>
    <div class="fo-dial"><${IconBtn} n="minus" label="少 5 分鐘" disabled=${m <= 5} onClick=${() => setM(m % 5 ? m - (m % 5) : m - 5)} /><b class="fo-time">${m ? String(m).padStart(2, '0') + ':00' : '00:00'}</b><${IconBtn} n="plus" label="多 5 分鐘" disabled=${m >= 180} onClick=${() => setM(m + 5 - (m % 5))} /></div>
    <div class="cz-chips fo-pre" role="radiogroup" aria-label="多久">${dial.map((x) => html`<button type="button" key=${x} role="radio" aria-checked=${m === x} class=${cx('cz-chip', m === x && 'is-on')} onClick=${() => setM(x)}>${x} 分</button>`)}<button type="button" role="radio" aria-checked=${!m} class=${cx('cz-chip', !m && 'is-on')} onClick=${() => setM(0)}>不限</button></div>
    ${ok && t.firstStep && html`<p class="fo-first">先做：${t.firstStep}</p>`}<${Btn} kind="primary" size="l" icon="play" onClick=${go}>開始</${Btn}>`;
}
function Running({ r }) {
  tick.value; const t = r.taskId && store.get(r.taskId), brk = r.kind === 'break';
  return html`<p class="fo-label">${brk ? '休息一下' : t ? titleOf(t) : nameOf(r) || '專注中'}</p><b class="fo-time" role="timer">${clock(r)}</b>${r.minutes > 0 && html`<i class="fo-bar"><i style=${{ width: Math.min(100, (passed(r) / (r.minutes * 60000)) * 100) + '%' }} /></i>`}${!r.from && html`<p class="fo-first">暫停中</p>`}${!brk && r.from && t?.firstStep && passed(r) < 300000 && html`<p class="fo-first">先做：${t.firstStep}</p>`}<${Controls} r=${r} />${!brk && html`<${Aside} />`}`;
}

// ── 紀錄 ──
let charts = null; function useCharts() { const [C, set] = useState(charts); useEffect(() => { let on = true; if (!C) import('../../charts/bar.mjs').then((m) => { charts = m; if (on) set(() => m); }); return () => { on = false; }; }, []); return C; }
function Records({ narrow }) {
  const T = today(), [d, setD] = useState(T), C = useCharts(), p = prefs(), l = sessionsOn(d).filter((s) => s.type !== 'break').sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt)), week = Array.from({ length: 7 }, (_, i) => addDays(T, i - 6)), data = week.map((x) => ({ 日期: x === T ? '今天' : '週' + WEEK[toDate(x).getDay()], 分鐘: minutesOn(x), d: x })), sum = data.reduce((n, x) => n + x.分鐘, 0), total = minutesOn(d);
  if (!l.length && !sum) return html`<p class="fo-none">做完一段，這裡就會記下來。</p>`;
  return html`<div class="fo-rec"><section class="fo-day"><header><h3>${fmtRelDay(d)}</h3><b>${fmtDuration(total)}</b>${d === T && p.goal > 0 && html`<small>${total >= p.goal ? '到了今天想要的量' : `離 ${fmtDuration(p.goal)} 還有 ${fmtDuration(p.goal - total)}`}</small>`}</header>
      ${l.length > 0 && html`<${Strip} l=${l} />`}<ul>${l.map((s) => html`<li key=${s.id}><button type="button" onClick=${(e) => sessionMenu(e.currentTarget, s)}><i class=${s.category ? 'c-' + s.category : ''} /><span>${nameS(s)}</span><small>${timeOf(s.startAt)}</small><b>${fmtDuration(s.minutes)}</b></button></li>`)}</ul>${!l.length && html`<p class="cz-dim">這天沒有紀錄。</p>`}<${Btn} size="s" kind="plain" icon="plus" onClick=${() => openLog(d)}>補記一段</${Btn}></section>
    <section class="fo-week"><header><h3>最近七天</h3><b>${fmtDuration(sum)}</b></header>${C ? html`<${C.BarChart} bare data=${data} x="日期" y="分鐘" format="duration" height=${narrow ? 170 : 200} legend=${false} table=${false} highlight=${d === T ? '今天' : '週' + WEEK[toDate(d).getDay()]} colorOf=${() => 'strawberry'} target=${p.goal || undefined} onPick=${(x) => setD(week[x.index] || T)} />` : html`<${Skeleton} lines=${4} />`}</section></div>`;
}
// 一天的時間軸：從早上六點（或更早的那一段）到半夜
function Strip({ l }) {
  const a = Math.min(6 * 60, ...l.map((s) => Math.floor(mins(timeOf(s.startAt)) / 60) * 60)), w = 1440 - a, x = (m) => ((m - a) / w) * 100; const marks = [6, 9, 12, 15, 18, 21].filter((h) => h * 60 >= a);
  return html`<div class="fo-strip" aria-hidden="true"><div>${l.map((s) => { const m = mins(timeOf(s.startAt)); return html`<i key=${s.id} class=${s.category ? 'c-' + s.category : ''} style=${{ left: x(m) + '%', width: Math.max(0.7, (Math.min(s.minutes, 1440 - m) / w) * 100) + '%' }} />`; })}</div><p>${marks.map((h) => html`<span key=${h} style=${{ left: x(h * 60) + '%' }}>${h}</span>`)}</p></div>`;
}
const sessionMenu = (a, s) => menu(a, [s.taskId && store.peek(s.taskId) && { label: '打開這件待辦', icon: 'check-circle', run: () => { location.hash = '#/tasks/' + s.taskId; } }, { label: '改時間長度', icon: 'clock', run: async () => { const v = await prompt({ title: '做了幾分鐘', value: String(s.minutes), type: 'number', ok: '改好了', validate: (x) => (+x >= 1 && +x <= 1440 ? '' : '填 1 到 1440') }); if (v) { editSession(s.id, { minutes: Math.round(+v) }); toast('改好了', { undo: true }); } } }, !s.taskId && { label: '改名稱', icon: 'pencil-simple', run: async () => { const v = await prompt({ title: '這一段在做什麼', value: s.title || '', ok: '改好了' }); if (v != null) editSession(s.id, { title: v.trim() }); } }, '-', { label: '刪掉這筆', icon: 'trash', danger: true, run: () => { dropSession(s.id); toast('刪掉一筆專注', { undo: true, icon: 'trash' }); } }], { title: nameS(s) });

export const openLog = (d = today()) => sheet(({ close }) => html`<${Log} d=${d} close=${close} />`, { title: '補記一段', center: true, size: 's' });
function Log({ d: d0, close }) {
  const [d, setD] = useState(d0), [min, setMin] = useState(30), [t, setT] = useState(() => (d0 === today() ? hm(new Date(Math.max(Date.now() - 1800000, new Date().setHours(0, 0, 0, 0)))) : '10:00')), [pick, setPick] = useState({ taskId: null, title: '' }), [err, setErr] = useState(''), task = pick.taskId && store.peek(pick.taskId);
  const save = () => { const at = atISO(d, t); if (Date.parse(at) + min * 60000 > Date.now() + 60000) { setErr('結束的時間還沒到，改早一點或短一點。'); return; } logSession({ startAt: at, endAt: addMinutes(at, min), minutes: min, taskId: pick.taskId, title: pick.title.trim(), type: 'manual' }); toast(`補記了 ${fmtDuration(min)}`, { undo: true }); close(); };
  return html`<div class="fo-log"><div class="fo-what">${task ? html`<${Chip} icon="check-circle" onRemove=${() => setPick({ taskId: null, title: '' })}>${titleOf(task)}</${Chip}>` : html`<${Input} value=${pick.title} onInput=${(title) => setPick({ taskId: null, title })} placeholder="在做什麼" aria-label="在做什麼" end=${html`<${IconBtn} n="list-checks" size="s" label="從待辦挑" onClick=${(e) => pickTask(e.currentTarget, null, (taskId) => setPick({ taskId, title: '' }))} />`} />`}</div><div class="fo-log-r"><${DateField} value=${d} label="哪一天" onChange=${(x) => { if (x) setD(x); }} /><${TimeField} value=${t} clear=${false} label="幾點開始" onChange=${setT} /></div><div class="fo-log-r"><span>做了多久</span><${Stepper} value=${min} min=${5} max=${720} step=${5} unit="分" label="做了多久" onChange=${setMin} /></div>${err && html`<small class="cz-err">${err}</small>`}<footer><${Btn} kind="primary" onClick=${save}>記下來</${Btn}></footer></div>`;
}

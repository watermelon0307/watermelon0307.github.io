// 紀錄：統計、時間分布、時段、一年的樣子、每一筆都能改、補記、匯出。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, timeOf, fmtDuration, fmtRelDay, fmtShort, atISO, hm, addMinutes, mins, dateOf } from '../../core/time.mjs';
import { copyText, download } from '../../core/ui/hooks.mjs';
import { toDelimited } from '../../calc/csv.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, IconBtn, Chip, Input, DateField, TimeField, Stepper, Seg, Select, Skeleton, Empty, cx, menu, sheet, toast } from '../../core/ui.mjs';
import { prefs, logSession, dropSession, editSession } from './clock.mjs';
import { ACT, ACT_IDS, actOf, guess } from './acts.mjs';
import { pickTask } from './parts.mjs';
import * as S from './stats.mjs';
import { allSessions } from './yard.mjs';
import { Frame, Box } from './ui.mjs';

export const nameS = S.nameS;
let charts = null; function useCharts() { const [C, set] = useState(charts); useEffect(() => { let on = true; if (!C) import('../../charts/index.mjs').then((m) => { charts = m; if (on) set(() => m); }); return () => { on = false; }; }, []); return C; }

export function Log() {
  const pane = usePane(), wide = pane.width >= 860, [type, setType] = useState(settings.get('focus.range', 'week')), [at, setAt] = useState(today()), r = S.report(type, at), was = S.report(type, S.shift(type, r.a, -1)), T = today(), [day, setDay] = useState(null), dif = was.n ? r.sum - was.sum : null, any = allSessions().length;
  const flip = (t) => { settings.set('focus.range', t); setType(t); setAt(today()); setDay(null); }, name = type === 'year' ? `${r.a.slice(0, 4)}` : type === 'month' ? `${+r.a.slice(5, 7)} 月` : `${fmtShort(r.a)}–${fmtShort(r.b)}`;
  const more = () => [{ label: '補記一段', icon: 'plus', run: () => openLog() }, { label: '複製這份報告', icon: 'copy', run: async () => { if (await copyText(S.markdown(r, was))) toast('複製好了', { icon: 'copy' }); } }, { label: '匯出這段時間', icon: 'download', hint: 'CSV', run: () => save(r.list, `專注-${r.a}`) }, { label: '匯出全部紀錄', icon: 'download', hint: 'CSV', run: () => save(allSessions().sort((a, b) => a.startAt.localeCompare(b.startAt)), '專注-全部') }];
  if (!any) return html`<${Frame} top title="紀錄"><${Empty} icon="chart-column" title="還沒有紀錄" text="做完一段，這裡就會記下來。" action=${html`<div class="fo-acts"><${Btn} kind="primary" onClick=${() => pane.go('#/focus')}>去專注</${Btn}><${Btn} onClick=${() => openLog()}>補記一段</${Btn}></div>`} /></${Frame}>`;
  const list = day ? r.list.filter((s) => dateOf(s.startAt) === day) : r.list, half = Math.max(...r.hours, 1);
  const left = html`<${Box} class="fo-rep" title=${html`<${Seg} size="s" label="範圍" value=${type} onChange=${flip} options=${S.RANGES} />`} action=${html`<span class="fo-nav"><${IconBtn} n="caret-left" size="s" label="往前" onClick=${() => { setAt(S.shift(type, r.a, -1)); setDay(null); }} /><b>${name}</b><${IconBtn} n="caret-right" size="s" label="往後" disabled=${r.b >= T} onClick=${() => { setAt(S.shift(type, r.a, 1)); setDay(null); }} /></span>`}>
      <dl class="fo-nums"><div><dt>專注時長</dt><dd><b>${fmtDuration(r.sum)}</b>${dif ? html`<i>${dif > 0 ? '+' : '−'}${fmtDuration(Math.abs(dif))}</i>` : ''}</dd></div><div><dt>專注次數</dt><dd><b>${r.n}</b></dd></div><div><dt>日均時長</dt><dd><b>${fmtDuration(r.avg)}</b></dd></div></dl>
      <${Chart} r=${r} narrow=${pane.size === 'narrow'} day=${day} onDay=${(d) => { if (type === 'year') { setType('month'); setAt(d); } else setDay(d === day ? null : d); }} /><p class="fo-said">${S.said(r, was)}</p></${Box}>
    <${Box} title="時間分布">${r.acts.length ? html`<div class="fo-share" aria-hidden="true">${r.acts.map((x) => html`<i key=${x.id} style=${{ background: ACT[x.id].color, flex: x.p }} />`)}</div><ul class="fo-acts-l">${r.acts.map((x) => html`<li key=${x.id}><i style=${{ background: ACT[x.id].color }} /><span>${ACT[x.id].name}</span><small>${fmtDuration(x.m)}</small><b>${Math.round(x.p * 100)}%</b></li>`)}</ul>` : html`<p class="fo-quiet">這段時間沒有紀錄。</p>`}</${Box}>
    ${r.sum > 0 && html`<${Box} title="專注時段" side=${r.peak && r.n >= 3 ? `常在 ${r.peak.from}:00–${r.peak.to}:00` : null}><div class="fo-hours" role="img" aria-label=${r.peak ? `最常在 ${r.peak.from} 點到 ${r.peak.to} 點` : '時段'}>${r.hours.map((v, h) => html`<span key=${h} title=${`${h}:00　${fmtDuration(v)}`}><i class=${cx(!v && 'is-0')} style=${{ height: v ? Math.max(6, (v / half) * 100) + '%' : '3px' }} />${h % 6 === 0 ? html`<small>${h}</small>` : null}</span>`)}</div></${Box}>`}`;
  const right = html`${r.tasks.length > 0 && html`<${Box} title="做了什麼"><ul class="fo-top">${r.tasks.slice(0, 7).map(([k, m]) => html`<li key=${k}><span>${k}</span><b>${fmtDuration(Math.round(m))}</b><i><i style=${{ width: (m / r.tasks[0][1]) * 100 + '%' }} /></i></li>`)}</ul></${Box}>`}
    <${Box} class="fo-day" title=${day ? fmtRelDay(day) : '每一筆'} side=${`${list.length} 筆`} action=${html`${day && html`<${Btn} size="s" kind="plain" onClick=${() => setDay(null)}>看全部</${Btn}>`}<${Btn} size="s" kind="plain" icon="plus" onClick=${() => openLog(day || undefined)}>補記一段</${Btn}>`}><${History} l=${list} key=${type + r.a + day} /></${Box}>`;
  return html`<${Frame} top wide title="紀錄" place="專注紀錄" text=${() => S.markdown(r, was)} more=${more}><div class=${cx('fo-duo', wide && 'is-wide is-even')}><div class="fo-col">${left}</div><div class="fo-col">${right}</div></div><${Year} onPick=${(d) => { setType('week'); setAt(d); setDay(d); }} /></${Frame}>`;
}
const save = (l, name) => { download('﻿' + toDelimited(S.rowsOf(l), ',', { guard: true }), `${name}.csv`, 'text/csv;charset=utf-8'); toast(`匯出 ${l.length} 筆`, { icon: 'download' }); };
function Chart({ r, narrow, day, onDay }) {
  const C = useCharts(), p = prefs(), data = S.bars(r), i = data.findIndex((x) => x.d === (day || today())); if (!C) return html`<${Skeleton} lines=${4} />`;
  return html`<${C.BarChart} bare data=${data} x="日期" y="分鐘" format="duration" height=${narrow ? 160 : 190} legend=${false} table=${false} highlight=${i >= 0 && r.type !== 'year' ? data[i].日期 : undefined} colorOf=${() => '#7E9CBA'} target=${(r.type !== 'year' && p.goal) || undefined} onPick=${(x) => data[x.index] && onDay(data[x.index].d)} />`;
}
function Year({ onPick }) { const C = useCharts(), wide = usePane().width >= 860, data = S.yearMap(); return html`<${Box} title="這一年" class="fo-year">${C ? html`<${C.Heatmap} bare data=${data} from=${addDays(today(), wide ? -364 : -139)} to=${today()} color="#7E9CBA" thresholds=${[1, 30, 60, 120]} valueName="專注" format="duration" stats=${false} table=${false} onPick=${(x) => x?.value && onPick(x.date)} />` : html`<${Skeleton} lines=${4} />`}</${Box}>`; }
function History({ l }) {
  const [n, setN] = useState(12), days = []; for (const s of l.slice().reverse().slice(0, n)) { const d = dateOf(s.startAt); if (days.at(-1)?.d !== d) days.push({ d, l: [] }); days.at(-1).l.push(s); }
  if (!l.length) return html`<p class="fo-quiet">沒有紀錄。</p>`; return html`${days.map((x) => html`<div key=${x.d}><h4>${fmtRelDay(x.d)}</h4><ul>${x.l.map((s) => html`<li key=${s.id}><button type="button" onClick=${(e) => sessionMenu(e.currentTarget, s)}><i style=${{ background: ACT[actOf(s)].color }} /><span>${nameS(s)}</span><small>${timeOf(s.startAt)}</small><b>${fmtDuration(s.minutes)}</b></button></li>`)}</ul></div>`)}${l.length > n && html`<${Btn} size="s" kind="plain" block onClick=${() => setN(n + 30)}>再看 ${Math.min(30, l.length - n)} 筆</${Btn}>`}`;
}
// 一天的時間軸：從早上六點（或更早的那一段）到半夜
export function Strip({ l }) {
  const a = Math.min(6 * 60, ...l.map((s) => Math.floor(mins(timeOf(s.startAt)) / 60) * 60)), w = 1440 - a, x = (m) => ((m - a) / w) * 100; const marks = [6, 9, 12, 15, 18, 21].filter((h) => h * 60 >= a);
  return html`<div class="fo-strip" aria-hidden="true"><div>${l.map((s) => { const m = mins(timeOf(s.startAt)); return html`<i key=${s.id} style=${{ background: ACT[actOf(s)].color, left: x(m) + '%', width: Math.max(0.7, (Math.min(s.minutes, 1440 - m) / w) * 100) + '%' }} />`; })}</div><p>${marks.map((h) => html`<span key=${h} style=${{ left: x(h * 60) + '%' }}>${h}</span>`)}</p></div>`;
}
export const sessionMenu = (a, s) => menu(a, [s.taskId && store.peek(s.taskId) && { label: '打開這件待辦', icon: 'check-circle', run: () => { location.hash = '#/tasks/' + s.taskId; } }, { label: '修改', icon: 'pencil-simple', run: () => openLog(null, s) }, { label: '改類型', icon: 'shapes', sub: ACT_IDS.map((k) => ({ label: ACT[k].name, icon: ACT[k].icon, checked: actOf(s) === k, run: () => editSession(s.id, { act: k }) })) }, '-', { label: '刪掉這筆', icon: 'trash', danger: true, run: () => { dropSession(s.id); toast('刪掉一筆專注', { undo: true, icon: 'trash' }); } }].filter(Boolean), { title: nameS(s) });

export const openLog = (d = today(), s = null) => sheet(({ close }) => html`<${Form} d=${d || dateOf(s.startAt)} s=${s} close=${close} />`, { title: s ? '修改紀錄' : '補記一段', center: true, size: 's' });
function Form({ d: d0, s, close }) {
  const [d, setD] = useState(d0), [min, setMin] = useState(s ? s.minutes : 30), [t, setT] = useState(() => (s ? timeOf(s.startAt) : d0 === today() ? hm(new Date(Math.max(Date.now() - 1800000, new Date().setHours(0, 0, 0, 0)))) : '10:00')), [pick, setPick] = useState({ taskId: s?.taskId || null, title: s?.title || '' }), [act, setAct] = useState(s ? actOf(s) : null), [note, setNote] = useState(s?.note || ''), [err, setErr] = useState(''), task = pick.taskId && store.peek(pick.taskId), kind = act || guess(task ? titleOf(task) : pick.title, task?.category);
  const save1 = () => {
    // 只改長度、開始時間沒動：往後放不下就把開始往前推（剛做完的那一段常這樣改）
    const same = s && d === dateOf(s.startAt) && t === timeOf(s.startAt); let at = same ? s.startAt : atISO(d, t); const late = Date.parse(at) + min * 60000 - Date.now(); if (late > 60000) { if (!same) { setErr('結束的時間還沒到，改早一點或短一點。'); return; } at = addMinutes(at, -Math.ceil(late / 60000)); }
    const o = { startAt: at, minutes: min, title: pick.title.trim(), act: kind };
    if (s) { editSession(s.id, { ...o, note: note.trim() }); toast('改好了', { undo: true }); } else { logSession({ ...o, endAt: addMinutes(at, min), taskId: pick.taskId, type: 'manual', note: note.trim() }); toast(`補記了 ${fmtDuration(min)}`, { undo: true }); } close();
  };
  return html`<div class="fo-log"><div class="fo-what">${task ? html`<${Chip} icon="check-circle" onRemove=${s ? undefined : () => setPick({ taskId: null, title: '' })}>${titleOf(task)}</${Chip}>` : html`<${Input} value=${pick.title} onInput=${(title) => setPick({ taskId: null, title })} placeholder="在做什麼" aria-label="在做什麼" end=${!s && html`<${IconBtn} n="list-checks" size="s" label="從待辦挑" onClick=${(e) => pickTask(e.currentTarget, null, (taskId) => setPick({ taskId, title: '' }))} />`} />`}</div>
    <div class="fo-log-r"><span>類型</span><${Select} label="類型" value=${kind} options=${ACT_IDS.map((k) => ({ v: k, label: ACT[k].name, icon: ACT[k].icon }))} onChange=${setAct} /></div>
    <div class="fo-log-r"><${DateField} value=${d} label="哪一天" onChange=${(x) => { if (x) setD(x); }} /><${TimeField} value=${t} clear=${false} label="幾點開始" onChange=${setT} /></div><div class="fo-log-r"><span>做了多久</span><${Stepper} value=${min} min=${1} max=${1440} step=${5} unit="分" label="做了多久" onChange=${setMin} /></div>
    <${Input} value=${note} onInput=${setNote} placeholder="想記一句的話" aria-label="備註" />${err && html`<small class="cz-err" role="alert">${err}</small>`}<footer><${Btn} kind="primary" onClick=${save1}>${s ? '改好了' : '記下來'}</${Btn}></footer></div>`;
}


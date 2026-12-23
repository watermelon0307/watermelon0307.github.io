// 計畫的面板：幫我排今天、今天做不完、今天很累、把目標拆小、少做幾件。都先給人看，按了才改，一步就能復原。
import { html, useState, useMemo, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, isOn } from '../../core/registry.mjs';
import { today, addDays, atISO, timeOf, fmtDuration } from '../../core/time.mjs';
import { sheet, Btn, Icon, Area, Check, Seg, Stepper, Spinner, Empty, toast, cx, loadCSS } from '../../core/ui.mjs';
import { draftDay, applyDay, overflow, easyPlan, applyRows, estimateText, SIZES } from './day.mjs';
import { roomOn } from './days.mjs';
import { tasksOf } from './goals.mjs';
import { propose, applyRows as applySplit, canSplit, childLevelName } from './breakdown.mjs';
import { Who, roughly } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const open = (View, props, title, more) => sheet(({ close }) => html`<${View} ...${props} close=${close} />`, { title, size: 'm', cls: 'pl-sheet', ...more }).done;

// ---------- 幫我排今天 ----------
export const openFill = (date = today()) => open(Fill, { date }, date === today() ? '今天這樣排' : '這天這樣排');
function Fill({ date, close }) {
  const d = useMemo(() => draftDay(date), [date]), [off, setOff] = useState([]), at = new Map(d.blocks.map((b) => [b.id, b])), bad = new Map(d.failed.map((f) => [f.t?.id, f.why]));
  const on = d.picks.filter((p) => !off.includes(p.t.id)), total = on.reduce((n, p) => n + d.times.get(p.t.id).minutes, 0), room = roomOn(date, date)[0], known = on.some((p) => d.times.get(p.t.id).from === 'history');
  if (d.full) return html`<${Empty} small icon="coffee" title=${room.kind === 'rest' ? '這天留給休息' : room.room >= 15 ? `剩下 ${roughly(room.room)}，手上的事都放不下` : date === today() ? '今天沒有空檔了' : '這天沒有空檔'} text="要看看隔天怎麼排嗎？" action=${html`<${Btn} icon="calendar-arrow-down" onClick=${() => { close(); openFill(addDays(date, 1)); }}>排隔天</${Btn}>`} />`;
  if (!d.picks.length) return html`<${Empty} small icon="check-circle" title="現在沒有等著做的事" text="寫下幾件待辦，就能幫你排進今天。" action=${html`<${Btn} onClick=${() => close()}>好</${Btn}>`} />`;
  const save = () => { applyDay({ ...d, picks: on, blocks: d.blocks.filter((b) => !off.includes(b.id)) }, date); toast('排好了', { undo: true, icon: 'calendar-check' }); close(true); };
  return html`<div class="pl-panel"><p class="pl-lead">一共 ${fmtDuration(total)}${room.room ? `，${date === today() ? '今天' : '那天'}還有 ${roughly(room.room)} 可以用` : ''}。</p>
    ${SIZES.map((s) => { const l = d.picks.filter((p) => p.size === s.id).sort((a, b) => (at.get(a.t.id)?.startAt || '9').localeCompare(at.get(b.t.id)?.startAt || '9')); return l.length > 0 && html`<section key=${s.id} class="pl-fill"><h4>${s.name}</h4>${l.map(({ t }) => { const b = at.get(t.id), e = d.times.get(t.id); return html`<label key=${t.id} class=${cx(off.includes(t.id) && 'is-off')}><${Check} on=${!off.includes(t.id)} label=${`放「${titleOf(t)}」`} onChange=${(v) => setOff(v ? off.filter((x) => x !== t.id) : [...off, t.id])} /><span><b>${titleOf(t)}</b><small>${[fmtDuration(e.minutes), estimateText(e)].filter(Boolean).join('・')}</small></span><time class="num">${b ? timeOf(b.startAt) : bad.has(t.id) ? '沒有空檔' : t.plannedAt ? timeOf(t.plannedAt) : ''}</time></label>`; })}</section>`; })}
    ${!known && d.picks.some((p) => d.times.get(p.t.id).from === 'type') && html`<p class="pl-tip">還沒有做過類似事情的紀錄，時間先抓大概。做的時候開計時，之後會越估越準。</p>`}
    <footer class="pl-foot"><${Btn} kind="primary" size="l" block disabled=${!on.length} onClick=${save}>就這樣排</${Btn}></footer></div>`;
}

// ---------- 往後移 ----------
export const openOverflow = (date = today()) => open(Shift, { date }, '今天做不完');
export const openEasy = (date = today()) => open(Shift, { date, easy: true }, '今天少做一點');
function Shift({ date, easy, close }) {
  const p = useMemo(() => (easy ? easyPlan(date) : overflow(date)), [date]), [off, setOff] = useState([]), [hush, setHush] = useState(false), on = p.rows.filter((r) => !off.includes(r.id)), keep = p.keep.map((k) => (k.t ? k : { t: k }));
  const save = () => { const undo = applyRows(on, { easy, date, label: easy ? '今天少做一點' : '把做不完的往後移' }); if (hush) import('../spaces/context.mjs').then((m) => m.start('off', { until: atISO(addDays(today(), 1), '00:00') })).catch(() => {}); toast(easy ? (on.length ? `挪走 ${on.length} 件，今天這樣就好。` : '今天這樣就好。') : `${on.length} 件往後移了`, { undo, icon: easy ? 'feather' : 'calendar-check' }); close(true); };
  return html`<div class="pl-panel">
    ${keep.length > 0 && html`<section class="pl-keep"><h4>${easy ? '只留這些' : '今天還排得下'}</h4>${keep.map(({ t, why }) => html`<p key=${t.id}><${Icon} n="circle" /><span>${titleOf(t)}</span>${why && html`<small>${why}</small>`}</p>`)}</section>`}
    ${p.rows.length > 0 ? html`<section class="pl-move"><h4>${easy ? '這些挪到之後' : '這些往後移'}</h4>${p.rows.map((r) => html`<label key=${r.id} class=${cx(off.includes(r.id) && 'is-off')}><${Check} on=${!off.includes(r.id)} label=${`移走「${r.title}」`} onChange=${(v) => setOff(v ? off.filter((x) => x !== r.id) : [...off, r.id])} /><span><b>${r.title}</b><small>${r.from}<${Icon} n="arrow-right" />${r.to}</small></span></label>`)}</section>` : html`<p class="pl-lead">${easy ? '今天本來就沒有排什麼，好好休息。' : '剩下的今天都排得下，不用移。'}</p>`}
    ${p.stay.map((s, i) => html`<p key=${i} class="pl-tip">「${s.title}」沒有動：${s.why}</p>`)}
    ${easy && date === today() && isOn('spaces') && html`<label class="pl-chain"><${Check} on=${hush} label="今天只留重要的通知" onChange=${setHush} /><span>今天只留重要的通知</span></label>`}
    <footer class="pl-foot">${!easy && !p.rows.length ? html`<${Btn} size="l" block onClick=${() => close()}>好</${Btn}>` : html`<${Btn} kind="primary" size="l" block disabled=${!easy && !on.length} onClick=${save}>${easy ? '今天就這樣' : on.length ? `往後移 ${on.length} 件` : '沒有要移的'}</${Btn}>`}</footer></div>`;
}

// ---------- 把目標拆小 ----------
export const openSplit = (g) => open(Split, { g }, '拆成幾步', { sub: titleOf(g) });
function Split({ g, close }) {
  const both = canSplit(g), [into, setInto] = useState(both && !tasksOf(g.id).length && g.level !== 'month' ? 'goals' : 'tasks'), [got, setGot] = useState(null), [busy, setBusy] = useState(true), [chain, setChain] = useState(true), ctl = useRef();
  useEffect(() => { ctl.current?.abort(); const c = ctl.current = new AbortController(); setBusy(true); propose(g, into, { signal: c.signal }).then((r) => { if (!c.signal.aborted) { setGot(r); setBusy(false); } }, () => {}); return () => c.abort(); }, [into]);
  const rows = got?.rows || [], set = (id, p) => setGot({ ...got, rows: rows.map((r) => (r.id === id ? { ...r, ...p } : r)) }), n = rows.filter((r) => r.on && r.title.trim()).length;
  const save = () => { applySplit(g, rows, { chain }); toast(into === 'goals' ? `分成 ${n} 段了` : `加了 ${n} 件待辦`, { undo: true, icon: 'list-tree' }); close(true); };
  return html`<div class="pl-panel">${both && html`<${Seg} block label="拆成" value=${into} onChange=${setInto} options=${[{ v: 'goals', label: `分到${childLevelName(g)}` }, { v: 'tasks', label: '變成待辦' }]} />`}
    ${busy ? html`<p class="pl-lead"><${Spinner} /> 正在想怎麼拆</p>` : html`<${Who} by=${got.by} /><div class="pl-split">${rows.map((r) => html`<div key=${r.id} class=${cx(!r.on && 'is-off')}><${Check} on=${r.on} label=${`要「${r.title}」`} onChange=${(v) => set(r.id, { on: v })} /><span><${Area} rows=${1} value=${r.title} aria-label="名稱" onInput=${(title) => set(r.id, { title: title.replace(/\n/g, '') })} /><small>${r.when}</small></span>${r.minutes && html`<${Stepper} label="預估幾分鐘" value=${r.minutes} min=${5} max=${480} step=${r.minutes < 60 ? 5 : 15} unit="分" onChange=${(minutes) => set(r.id, { minutes })} />`}</div>`)}</div>
      ${into === 'tasks' && html`<label class="pl-chain"><${Check} on=${chain} label="照順序做" onChange=${setChain} /><span>照順序，做完一件才輪到下一件</span></label>`}`}
    <footer class="pl-foot"><${Btn} kind="primary" size="l" block disabled=${busy || !n} onClick=${save}>${n ? `加進去 ${n} ${into === 'goals' ? '段' : '件'}` : '先勾要的'}</${Btn}></footer></div>`;
}
// ---------- 少做幾件 ----------
export const openDrop = (g) => open(Drop, { g }, '哪幾件先不做', { sub: '會移到「以後再說」，不會刪掉' });
function Drop({ g, close }) {
  const list = tasksOf(g.id).filter((t) => t.status !== 'done' && !t.someday), [pick, set] = useState([]);
  const save = () => { store.tx('先不做這幾件', () => pick.forEach((id) => store.update(id, { someday: true, goalId: null, plannedAt: null }))); toast(`${pick.length} 件先放著`, { undo: true }); close(true); };
  return html`<div class="pl-panel"><section class="pl-move">${list.map((t) => html`<label key=${t.id}><${Check} on=${pick.includes(t.id)} label=${`先不做「${titleOf(t)}」`} onChange=${(v) => set(v ? [...pick, t.id] : pick.filter((x) => x !== t.id))} /><span><b>${titleOf(t)}</b>${t.estimate && html`<small>${fmtDuration(t.estimate)}</small>`}</span></label>`)}</section><footer class="pl-foot"><${Btn} kind="primary" size="l" block disabled=${!pick.length} onClick=${save}>${pick.length ? `先不做這 ${pick.length} 件` : '勾幾件先放著'}</${Btn}></footer></div>`;
}

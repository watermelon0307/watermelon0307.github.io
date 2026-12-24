// 計畫的共用零件：一個目標、數字、選期間、選單。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, IconBtn, Input, Check, cx, menu, popover, toast, usePress } from '../../core/ui.mjs';
import { colorOf, progressOf, paceOf, nowOf, krPart, setKr, setStatus, moveGoal, createGoal, readGoal, pct, num, kidsOf } from './data.mjs';
import { LEVELS, periodOf, levelOf, shift, sayOf, nameOf, shortOf } from './period.mjs';

export const tint = (g) => ({ '--c': colorOf(g) });
export function reach(g, on = true) { setStatus(g, on ? 'done' : 'active'); if (on) toast(`達成「${titleOf(g)}」`, { undo: true, icon: 'flag' }); }

/** 進度條。直的那條線是照時間該到的地方 */
export function Bar({ g, v = progressOf(g).v, pace = paceOf(g) }) {
  return html`<div class="pl-bar" role="progressbar" aria-valuenow=${Math.round(v * 100)} aria-valuemin="0" aria-valuemax="100" aria-label=${`做到 ${pct(v)}${pace != null ? `，照時間該到 ${pct(pace)}` : ''}`}><i style=${{ width: v * 100 + '%' }} />${pace != null && pace < 1 && html`<u style=${{ left: pace * 100 + '%' }} title="照時間該到這裡" />`}</div>`;
}
/** 一項數字：直接加一，或點數字改 */
export function Kr({ g, k, title = k.title }) {
  const n = nowOf(k, g), b = +k.target, a = +k.start || 0, down = b < a, step = Math.abs(b - a) >= 1000 ? 100 : Math.abs(b - a) >= 200 ? 10 : 1, from = k.from && (k.from === 'focus' ? '從專注算' : '從習慣算');
  const edit = (e) => { if (from) return; popover(e.currentTarget, ({ close }) => html`<${NumPick} value=${n} unit=${k.unit} title=${title || titleOf(g)} onDone=${(v) => { setKr(store.peek(g.id), k.id, v); close(); }} />`, { width: 250 }); };
  return html`<div class="pl-kr">${title && html`<span>${title}</span>`}<button type="button" class="pl-num" disabled=${!!from} aria-label=${`${title || titleOf(g)}現在 ${num(n)}，目標 ${num(b)}${k.unit}${from ? '，' + from : '，改數字'}`} onClick=${edit}><b>${num(n)}</b>/${num(b)} ${k.unit}</button>${from ? html`<${Icon} n=${k.from === 'focus' ? 'timer' : 'island'} title=${from} />` : g.status === 'active' && krPart(k, g) < 1 && html`<${IconBtn} n=${down ? 'minus' : 'plus'} size="s" label=${`${title || titleOf(g)}${down ? '減' : '加'} ${step}`} onClick=${() => setKr(store.peek(g.id), k.id, n + (down ? -step : step))} />`}</div>`;
}
function NumPick({ value, unit, title, onDone }) {
  const [v, set] = useState(String(value)), r = useRef(), save = () => { const n = +v; if (v.trim() && Number.isFinite(n)) onDone(n); }; useEffect(() => { r.current?.select(); }, []);
  return html`<div class="cz-pick pl-np"><header><b>${title}</b></header><div><${Input} inputRef=${r} auto value=${v} inputmode="decimal" aria-label="現在的數字" onInput=${set} onEnter=${save} end=${unit} /><${Btn} kind="primary" onClick=${save}>更新</${Btn}></div></div>`;
}

/** 選期間：同一層的前後幾個，或換一層 */
export function pickPeriod(anchor, value, set) {
  const l = value ? levelOf(value) : 'quarter', cur = periodOf(l), near = [0, 1, 2, 3].map((n) => shift(cur, n)); if (value && !near.includes(value)) near.unshift(value);
  return menu(anchor, [...near.map((p) => ({ label: sayOf(p), hint: sayOf(p) === nameOf(p) ? undefined : l === 'week' ? shortOf(p) : nameOf(p), checked: p === value, run: () => set(p) })), '-', ...LEVELS.filter((x) => x.v !== l).map((x) => ({ label: `改成${sayOf(periodOf(x.v))}`, run: () => set(periodOf(x.v)) }))], { title: '什麼時候做到' });
}
export function goalMenu(g, { go, here } = {}) {
  const l = levelOf(g.period), nx = shift(g.period, 1), cur = periodOf(l), to = nx < cur ? cur : nx;
  return [!here && { label: '打開', icon: 'target', run: () => go('#/planner/goal/' + g.id) }, g.status !== 'done' ? { label: '達成了', icon: 'check-circle', run: () => reach(g) } : { label: '還沒達成', icon: 'arrow-counter-clockwise', run: () => reach(g, false) }, g.status !== 'done' && { label: `移到${sayOf(to)}`, icon: 'arrow-right', run: () => { moveGoal(g, to); toast(`移到${sayOf(to)}`, { undo: true }); } }, { label: '改設定', icon: 'sliders-horizontal', run: () => import('./edit.mjs').then((m) => m.openEdit(g.id)) }, g.status !== 'done' && { label: '拆小一點', icon: 'split', run: () => import('./edit.mjs').then((m) => m.openSplit(g.id)) }, g.status !== 'done' && { label: g.status === 'paused' ? '繼續做' : '先放著', icon: g.status === 'paused' ? 'play' : 'pause', run: () => setStatus(g, g.status === 'paused' ? 'active' : 'paused') }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => { if (here) go('#/planner', { replace: true }); dropGoal(g); } }].filter(Boolean);
}
export function dropGoal(g) { const kids = kidsOf(g.id); store.tx(`刪掉「${titleOf(g)}」`, () => { kids.forEach((k) => store.update(k.id, { parentId: g.parentId || null, ...(!g.parentId && { color: colorOf(g) }) })); store.remove([g.id]); }); toast(`「${titleOf(g)}」移到垃圾桶${kids.length ? '，拆出來的還在' : ''}`, { undo: true, icon: 'trash' }); }

/** 這一段的目標：大的那一種 */
export function Goal({ g, when }) {
  const pane = usePane(), r = progressOf(g), at = (a) => menu(a, goalMenu(g, { go: pane.go }), { title: titleOf(g) }), press = usePress(at, (e) => { if (!e.target.closest('button')) pane.go('#/planner/goal/' + g.id); }), done = g.status === 'done', off = g.status === 'paused';
  return html`<article class=${cx('pl-g', done && 'is-done', off && 'is-off')} data-id=${g.id} tabindex="0" aria-label=${titleOf(g)} style=${tint(g)} ...${press} onKeyDown=${(e) => { if (e.target === e.currentTarget && e.key === 'Enter') pane.go('#/planner/goal/' + g.id); }}>
    <${Check} on=${done} label=${`達成「${titleOf(g)}」`} onChange=${(v) => reach(g, v)} /><div><h3>${titleOf(g)}${when && html`<em>${when}</em>`}</h3>${!done && !off && html`${r.by !== 'none' && html`<${Bar} g=${g} v=${r.v} />`}${g.keyResults?.length > 0 ? html`<div class="pl-krs">${g.keyResults.map((k) => html`<${Kr} key=${k.id} g=${g} k=${k} title=${g.keyResults.length > 1 ? k.title : ''} />`)}</div>` : r.by === 'parts' && html`<small>${r.done}/${r.total} 做完了</small>`}`}${off && html`<small>先放著</small>`}</div>${!done && !off && r.by !== 'none' && html`<b class="pl-pct">${pct(r.v)}</b>`}<${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => at(e.currentTarget)} /></article>`;
}
/** 欄裡的小目標 */
export function Mini({ g }) {
  const pane = usePane(), r = progressOf(g), at = (a) => menu(a, goalMenu(g, { go: pane.go }), { title: titleOf(g) }), press = usePress(at, (e) => { if (!e.target.closest('button')) pane.go('#/planner/goal/' + g.id); }), done = g.status === 'done';
  return html`<div class=${cx('pl-m', done && 'is-done', g.status === 'paused' && 'is-off')} data-id=${g.id} tabindex="0" role="listitem" style=${tint(g)} ...${press} onKeyDown=${(e) => { if (e.target === e.currentTarget && e.key === 'Enter') pane.go('#/planner/goal/' + g.id); }}><${Check} size="s" on=${done} label=${`達成「${titleOf(g)}」`} onChange=${(v) => reach(g, v)} /><span>${titleOf(g)}</span>${!done && r.v > 0 && html`<small>${pct(r.v)}</small>`}</div>`;
}
/** 打一行就加。句子裡寫了別的時間，就放到那個時間 */
export function AddGoal({ period, parentId = null, placeholder = '加一個目標', auto, onDone, onAdd }) {
  const [v, set] = useState(''), read = v.trim() ? readGoal(v) : null, to = read?.period || period;
  const add = () => { if (!read?.title) return; const g = onAdd ? onAdd(read, to) : createGoal({ title: read.title, period: to, parentId, keyResults: read.measure ? [read.measure] : [] }); set(''); if (g && to !== period) toast(`放在${sayOf(to)}`, { undo: true }); };
  return html`<div class="pl-add"><label><${Icon} n="plus" /><input value=${v} autofocus=${auto} ref=${auto ? focusOnce : undefined} placeholder=${placeholder} aria-label=${placeholder} enterkeyhint="done" onInput=${(e) => set(e.target.value)} onBlur=${() => { if (!v.trim()) onDone?.(); }} onKeyDown=${(e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); add(); } else if (e.key === 'Escape') { e.stopPropagation(); set(''); e.target.blur(); onDone?.(); } }} /></label>${read && (to !== period || read.measure) && html`<small>${[to !== period && sayOf(to), read.measure && `${read.measure.start ? `從 ${num(read.measure.start)} ` : ''}到 ${num(read.measure.target)} ${read.measure.unit}`].filter(Boolean).join('・')}</small>`}</div>`;
}
const focusOnce = (el) => { if (el && !el.dataset.f) { el.dataset.f = '1'; el.focus(); } };

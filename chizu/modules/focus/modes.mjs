// 十二種專注方式。挑一種就把首頁的長度、休息、待辦先填好；要先想清楚的會多問一步。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { sheet, Icon, Btn, Field, Stepper, List, cx } from '../../core/ui.mjs';
import { fmtDuration } from '../../core/time.mjs';
import { alive, goalOf, valOn, howOf } from '../habits/data.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { todo, prefs, setPrefs } from './clock.mjs';
import { MODES, modeOf } from './acts.mjs';

/** 現在選的方式，和它帶著的設定 */
export const modeNow = () => { const m = settings.get('focus.mode', null) || {}, p = prefs(); if (m.id && m.id !== 'classic' && m.id !== 'custom' && MODES.some((x) => x.id === m.id)) return m; return { id: p.minutes === 25 && p.rest === 5 ? 'classic' : 'custom' }; };
export const setMode = (m) => settings.set('focus.mode', m?.id && !['classic', 'custom'].includes(m.id) ? m : undefined);
/** 按開始時要帶進計時的 */
export function argsOf(m = modeNow()) { const { minutes, ...set } = modeOf(m.id).set || {}; return { ...set, mode: m.id, ...(m.id === 'classic' && { restMin: undefined }), ...(m.id === 'loop' && { auto: true, of: m.of || 4, restMin: m.rest || prefs().rest }) }; }

export const openModes = (go, onPick) => sheet(({ close }) => {
  const cur = modeNow().id, pick = (m) => {
    close(); if (m.go) return go(m.go); if (m.ask === 'loop') return openLoop(); if (m.ask === 'custom') { setMode(null); return import('./parts.mjs').then((x) => sheet(() => html`<${x.Prefs} />`, { title: '自訂番茄鐘', center: true, size: 's' })); } if (m.ask === 'task') return openBind(onPick);
    if (m.id === 'classic') setPrefs({ minutes: 25, rest: 5 }); else if (m.id === 'once') setPrefs({ minutes: prefs().minutes || 25 }); setMode(m); };
  return html`<div class="fo-modes">${MODES.map((m) => html`<button type="button" key=${m.id} class=${cx(m.id === cur && 'is-on')} aria-pressed=${m.id === cur} onClick=${() => pick(m)}><span class="fo-ic"><${Icon} n=${m.icon} /></span><span><b>${m.name}</b><small>${m.desc}</small></span></button>`)}</div>`;
}, { title: '專注方式', size: 'm', center: true });

const openLoop = () => sheet(({ close }) => {
  const p = prefs(), old = settings.peek('focus.mode', null) || {}, [min, setMin] = useState(p.minutes || 25), [rest, setRest] = useState(old.rest || p.rest), [of, setOf] = useState(old.of || 4);
  return html`<div class="fo-form"><${List}><${Field} row label="專注"><${Stepper} value=${min} min=${5} max=${180} step=${5} unit="分" label="專注" onChange=${setMin} /></${Field}><${Field} row label="休息"><${Stepper} value=${rest} min=${1} max=${60} unit="分" label="休息" onChange=${setRest} /></${Field}><${Field} row label="幾輪"><${Stepper} value=${of} min=${2} max=${12} unit="輪" label="幾輪" onChange=${setOf} /></${Field}></${List}><p class="fo-quiet">全部約 ${fmtDuration(of * min + (of - 1) * rest)}，中間自動切換。</p><footer><${Btn} kind="primary" onClick=${() => { setPrefs({ minutes: min }); setMode({ id: 'loop', of, rest }); close(); }}>就這樣</${Btn}></footer></div>`;
}, { title: '循環專注', size: 's', center: true });

/** 綁一件待辦，或一個用分鐘計的習慣 */
const openBind = (onPick) => sheet(({ close }) => {
  const T = today(), ts = todo().slice(0, 12), hs = alive().filter((h) => !h.paused && !h.link && howOf(h) === 'timer'), row = (o, icon, note, p) => html`<li key=${o.id}><button type="button" onClick=${() => { close(); setMode({ id: 'task' }); onPick(p); }}><${Icon} n=${icon} /><span>${titleOf(o)}</span><small>${note}</small></button></li>`;
  return html`<div class="fo-bind"><h4>待辦</h4>${ts.length ? html`<ul>${ts.map((t) => row(t, 'circle', t.estimate ? fmtDuration(t.estimate) : '', { taskId: t.id, title: '' }))}</ul>` : html`<p class="fo-quiet">沒有還沒做的待辦。</p>`}<h4>習慣</h4>${hs.length ? html`<ul>${hs.map((h) => row(h, iconOf(h), `今天 ${valOn(h, T)}/${goalOf(h)} ${h.unit}`, { habitId: h.id, title: titleOf(h), minutes: Math.max(5, goalOf(h) - valOn(h, T)) }))}</ul>` : html`<p class="fo-quiet">用分鐘記的習慣會出現在這裡。</p>`}</div>`;
}, { title: '綁哪一件', size: 's', center: true });


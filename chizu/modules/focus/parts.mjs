// 專注頁、自習室、外殼上的小計時共用的零件
import { html, useState, effect } from '../../core/lib.mjs';
import { titleOf, runTool } from '../../core/registry.mjs';
import { go, route } from '../../core/router.mjs';
import { fmtDuration } from '../../core/time.mjs';
import { IconBtn, Icon, Input, Toggle, Stepper, Field, List, Section, cx, isPhone, menu, pickObject, toast, loadCSS } from '../../core/ui.mjs';
import { now, tick, clock, isRunning, finish, clear, nameOf, prefs, setPrefs, discard, todo, nextOf } from './clock.mjs';
import { playing, stopSound, auto } from './sound.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
effect(() => { const r = now(); if ((!r || (r.kind === 'over' && !nextOf(r))) && auto.on && playing.peek()) stopSound(); });
export function pickTask(anchor, id, set) {
  const l = todo().filter((t) => t.id !== id).slice(0, 6), other = async () => { const o = await pickObject(anchor, { kinds: ['task'], title: '要做哪一件', create: true }); if (o) set(o.id); };
  return menu(anchor, [...l.map((t) => ({ label: titleOf(t), icon: 'circle', hint: t.estimate ? fmtDuration(t.estimate) : undefined, run: () => set(t.id) })), l.length && '-', { label: '找別的待辦', icon: 'magnifying-glass', run: other }, id && { label: '不選待辦', icon: 'x', run: () => set(null) }], { title: '要做哪一件' });
}
/** 提早結束：做不到一分鐘的不會留紀錄，要說一聲 */
export function stop() { const r = now(), s = finish(); if (r?.kind === 'break') { clear(); return; } if (!s) toast('不到一分鐘，沒有記下來'); }
export const undoRun = () => { const r = now(); discard(); toast('這一段不算', { action: { label: '還是繼續', run: () => { if (!now()) import('../../core/settings.mjs').then((m) => m.settings.set('focus.now', r)); } } }); };

/** 做到一半想到別的事：丟進收件箱就回來 */
export function Aside({ dark }) {
  const [v, set] = useState(''), save = async () => { const t = v.trim(); if (!t) return; set(''); await runTool('add_inbox', { text: t, from: 'focus' }, { source: 'user' }); toast('放進收件箱了，等一下再想', { undo: true }); };
  return html`<div class=${cx('fo-aside', dark && 'is-dark')}><${Input} icon="note-pencil" value=${v} onInput=${set} onEnter=${save} placeholder="想到別的事？先丟這裡" aria-label="先記下別的事" end=${v.trim() && html`<${IconBtn} n="arrow-up" size="s" label="放進收件箱" onClick=${save} />`} /></div>`;
}
export function Prefs() {
  const p = prefs(), row = (label, k, unit, min, max, step, hint) => html`<${Field} row label=${label} hint=${hint}><${Stepper} value=${p[k]} min=${min} max=${max} step=${step} unit=${unit} label=${label} onChange=${(v) => setPrefs({ [k]: v })} /></${Field}>`;
  const flip = (label, k, hint) => html`<${Field} row label=${label} hint=${hint}><${Toggle} on=${!!p[k]} label=${label} onChange=${(v) => setPrefs({ [k]: v })} /></${Field}>`;
  return html`<${List}>${row('一段多久', 'minutes', '分', 5, 180, 5)}${row('休息多久', 'rest', '分', 1, 60, 1)}${row('長休息', 'long', '分', 5, 60, 5, `每 ${p.every} 段休息久一點。`)}${row('幾段後長休息', 'every', '段', 2, 8, 1)}${row('一天想專注多久', 'goal', '分', 0, 600, 30, p.goal ? undefined : '0 就是不設。')}</${List}>
    <${List}>${flip('自動接下去', 'auto', '專注和休息自動切換。')}${flip('開始時放音景', 'sound')}${flip('先收起提醒', 'quiet', '專注時其他提醒只放著，做完再告訴你。')}${flip('做滿就完成待辦', 'tick', '時間做滿，綁著的待辦自動打勾。')}</${List}>`;
}
export const PrefsPanel = () => html`<${Section} title="專注"><${Prefs} /></${Section}>`;

/** 外殼上的小計時：不在專注頁時看得到還剩多久 */
export function Pill({ phone }) {
  const r = now(); if (!r || !isRunning(r) || route.value.id === 'focus' || isPhone.value !== !!phone) return null; tick.value;
  return html`<button type="button" class=${cx('fo-pill', r.kind === 'break' && 'is-break', phone && 'is-phone cz-glass', !r.from && 'is-off')} aria-label=${`${r.kind === 'break' ? '休息' : '專注'} ${r.deep ? '' : clock(r)}，回到專注頁`} onClick=${() => go('#/focus')}><${Icon} n=${!r.from ? 'pause' : r.kind === 'break' ? 'coffee' : 'timer'} />${!r.deep && html`<b>${clock(r)}</b>`}<span>${r.kind === 'break' ? '休息' : nameOf(r) || (r.deep ? '專注中' : '')}</span></button>`;
}
export const PhonePill = () => html`<${Pill} phone />`;

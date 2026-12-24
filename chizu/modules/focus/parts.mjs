// 專注頁、自習室、外殼上的小計時共用的零件
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, runTool } from '../../core/registry.mjs';
import { go, route } from '../../core/router.mjs';
import { setTaskDone, isTaskOpen } from '../../core/agenda.mjs';
import { fmtDuration } from '../../core/time.mjs';
import { alerts, dismiss } from '../../core/remind.mjs';
import { Btn, IconBtn, Icon, Input, Toggle, Slider, Stepper, Field, List, Section, cx, isPhone, menu, pickObject, toast, loadCSS } from '../../core/ui.mjs';
import { now, tick, clock, isRunning, pause, resume, finish, rest, start, clear, nameOf, prefs, setPrefs, more, discard, todo } from './clock.mjs';
import { SOUNDS, mix, setSound, playing, playSound, stopSound } from './sound.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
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
/** 這一段做完之後 */
export function Over({ r }) {
  useEffect(() => { if (alerts.value.some((a) => a.key === 'focus:' + r.id)) dismiss('focus:' + r.id); }, [alerts.value]);   // 這裡已經有一樣的按鈕
  const t = r.taskId && store.get(r.taskId), open = t && !t.deletedAt && isTaskOpen(t), p = prefs(), n = r.round && r.round % p.every === 0 ? p.long : p.rest;
  return html`<div class="fo-over"><h2>${r.was === 'break' ? '休息夠了嗎' : `做了 ${fmtDuration(r.took || r.minutes)}`}</h2>${r.was === 'focus' && html`<p>${r.round > 1 ? `今天第 ${r.round} 段。` : ''}${t ? titleOf(t) : r.title || '起來走一走，看看遠的地方。'}</p>`}
    <div class="fo-acts">${r.was === 'focus' ? html`<${Btn} kind="primary" size="l" icon="coffee" onClick=${() => rest()}>休息 ${n} 分鐘</${Btn}><${Btn} size="l" onClick=${() => start({ taskId: open ? r.taskId : null, title: r.title })}>再一段</${Btn}>` : html`<${Btn} kind="primary" size="l" icon="play" onClick=${() => start({ taskId: open ? r.taskId : null, title: r.title })}>開始下一段</${Btn}>`}</div>
    <div class="fo-acts is-s">${open && html`<${Btn} size="s" kind="plain" icon="check" onClick=${() => { setTaskDone(r.taskId, true); toast(`「${titleOf(t)}」完成了`, { undo: true }); }}>這件做完了</${Btn}>`}<${Btn} size="s" kind="plain" onClick=${clear}>先到這裡</${Btn}></div></div>`;
}
export function Controls({ r }) {
  return html`<div class="fo-acts">${r.from ? html`<${Btn} size="l" icon="pause" onClick=${pause}>暫停</${Btn}>` : html`<${Btn} size="l" kind="primary" icon="play" onClick=${resume}>繼續</${Btn}>`}<${Btn} size="l" kind="plain" icon=${r.kind === 'break' ? 'play' : 'stop'} onClick=${() => { if (r.kind === 'break') start({ taskId: r.taskId, title: r.title }); else stop(); }}>${r.kind === 'break' ? '不休息了' : '做到這裡'}</${Btn}><${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, [r.minutes > 0 && { label: '多 5 分鐘', icon: 'plus', run: () => more(5) }, r.minutes > 0 && { label: '多 15 分鐘', icon: 'plus', run: () => more(15) }, { label: r.kind === 'break' ? '收工' : '這一段不算', icon: 'x', run: () => (r.kind === 'break' ? clear() : undoRun()) }])} /></div>`;
}
export function Sounds() {
  const m = mix(), on = playing.value; return html`<div class="cz-pick fo-snd"><header><b>環境音</b><span class="sp" /><${Toggle} on=${on} label="播放環境音" onChange=${(v) => (v ? playSound() : stopSound())} /></header>${SOUNDS.map((s) => html`<div key=${s.id} class=${m[s.id] > 0 ? 'is-on' : ''}><${Icon} n=${s.icon} /><span>${s.name}</span><${Slider} value=${Math.round((m[s.id] || 0) * 100)} min=${0} max=${100} step=${5} label=${s.name} onChange=${(v) => { setSound(s.id, v / 100); if (v && !playing.peek()) playSound(); }} /></div>`)}</div>`;
}
export function Prefs() {
  const p = prefs(), row = (label, k, unit, min, max, step, hint) => html`<${Field} row label=${label} hint=${hint}><${Stepper} value=${p[k]} min=${min} max=${max} step=${step} unit=${unit} label=${label} onChange=${(v) => setPrefs({ [k]: v })} /></${Field}>`;
  return html`<${List}>${row('一段多久', 'minutes', '分', 5, 180, 5)}${row('休息多久', 'rest', '分', 1, 60, 1)}${row('長休息', 'long', '分', 5, 60, 5, `每 ${p.every} 段休息久一點。`)}${row('幾段後長休息', 'every', '段', 2, 8, 1)}<${Field} row label="自動接下去" hint="時間到了直接休息，休息完直接開始下一段。"><${Toggle} on=${p.auto} label="自動接下去" onChange=${(auto) => setPrefs({ auto })} /></${Field}>${row('一天想專注多久', 'goal', '分', 0, 600, 30, p.goal ? '圖上會畫一條線。' : '0 就是不設。')}</${List}>`;
}
export const PrefsPanel = () => html`<${Section} title="專注"><${Prefs} /></${Section}>`;

/** 外殼上的小計時：不在專注頁時看得到還剩多久 */
export function Pill({ phone }) {
  const r = now(); if (!r || !isRunning(r) || route.value.id === 'focus' || isPhone.value !== !!phone) return null; tick.value;
  return html`<button type="button" class=${cx('fo-pill', r.kind === 'break' && 'is-break', phone && 'is-phone cz-glass', !r.from && 'is-off')} aria-label=${`${r.kind === 'break' ? '休息' : '專注'} ${clock(r)}，回到專注頁`} onClick=${() => go('#/focus')}><${Icon} n=${!r.from ? 'pause' : r.kind === 'break' ? 'coffee' : 'timer'} /><b>${clock(r)}</b><span>${r.kind === 'break' ? '休息' : nameOf(r)}</span></button>`;
}
export const PhonePill = () => html`<${Pill} phone />`;

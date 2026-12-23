// 專注中：一個大的倒數、正在做的那件事、暫停與結束。其他都收起來。
import { html, useState, useEffect, useRef, useLayoutEffect, signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { route, split, goBack, go } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtClock, fmtDuration } from '../../core/time.mjs';
import { Btn, IconBtn, Input, Check, menu, prompt, toast, cx, useNow, useHotkey, loadCSS } from '../../core/ui.mjs';
import { run, elapsed, leftOf, nameOf, toggle, finish, complete, discard, takeBreak, nextRound, extend, goOn, breakLength, resting, prefs } from './engine.mjs';
import { chooseTask } from './pick.mjs';
import { Room } from './room.mjs';
import { openNoise } from '../noise/quick.mjs';
import { noise } from '../noise/player.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const overlaid = signal(false);
const leave = () => { if (route.peek().id === 'focus') goBack(); };
// 只有數字每 0.25 秒更新，其他部分不用跟著重畫
function Clock({ r }) { useNow(r.pausedAt ? 60000 : 250); const l = leftOf(r), s = l == null ? Math.floor(elapsed(r)) : Math.max(0, Math.ceil(l - 0.05)); return html`<time class=${cx('foc-clock', s >= 3600 && 'is-long', r.pausedAt && 'is-paused')} role="timer" aria-label=${l == null ? `已經 ${fmtDuration(s / 60)}` : `還有 ${fmtDuration(Math.ceil(s / 60))}`}>${fmtClock(s)}</time>`; }
function Study({ r }) {
  useNow(1000); const cat = r.phase === 'ask' ? 'happy' : r.phase === 'ready' ? 'wave' : resting(r) ? (r.phase === 'long' ? 'rest' : 'cheese') : r.pausedAt ? 'idle' : ['work', 'create'].includes(r.category) ? 'work' : 'read', l = leftOf(r), v = r.phase === 'ask' || r.phase === 'ready' ? 1 : l == null ? (elapsed(r) % 3600) / 3600 : 1 - l / (r.minutes * 60);
  return html`<${Room} state=${cat} value=${v} lit=${!resting(r) && !r.pausedAt} />`;
}
const Dots = ({ r }) => (r.rounds > 1 ? html`<p class="foc-dots" aria-label=${`第 ${r.round} 輪，共 ${r.rounds} 輪`}>${Array.from({ length: r.rounds }, (_, i) => html`<i key=${i} class=${i + 1 < r.round || (i + 1 === r.round && r.phase !== 'focus') ? 'is-on' : i + 1 === r.round ? 'is-now' : ''} />`)}</p>` : null);
const REST = ['站起來走一走', '喝口水', '看看遠一點的地方', '肩膀放鬆一下', '閉上眼睛一會兒'];

// 時間到，或自己按了結束：寫一句、勾掉、決定接下來
function Ask({ r }) {
  const s = store.get(r.last), t = r.taskId && store.get(r.taskId), [note, setNote] = useState(s?.note || ''), [done, setDone] = useState(false), five = r.mode === 'five' && r.endedBy === 'time', end = (next) => { complete({ note, done, next }); if (!next) { toast(`記下 ${fmtDuration(r.got || 1)}`, { action: { label: '看紀錄', run: () => go('#/time') } }); } };
  const more = five ? goOn : () => extend(5), first = five ? ['繼續做', goOn] : r.endedBy === 'time' ? [`休息 ${breakLength(r)} 分鐘`, () => end('break')] : ['好了', () => end()];
  return html`<div class="foc-ask"><p class="foc-sub">${five ? '五分鐘到了' : `做了 ${fmtDuration(r.got || 1)}`}</p><h1>${five ? '開始了就好。要繼續嗎？' : '剛剛做了什麼？'}</h1>
    ${!five && html`<${Input} value=${note} onInput=${setNote} onEnter=${first[1]} maxlength=${200} placeholder="寫一句，之後回頭看得懂" aria-label="剛剛做了什麼" />`}${t && t.status !== 'done' && !five && html`<button type="button" class="foc-tick" onClick=${() => setDone(!done)}><${Check} on=${done} onChange=${setDone} label=${`把「${titleOf(t)}」勾掉`} /><span>「${titleOf(t)}」做完了</span></button>`}
    <${Btn} kind="primary" size="l" block onClick=${first[1]}>${first[0]}</${Btn}><div class="foc-alt">${five ? html`<${Btn} kind="plain" onClick=${() => end()}>到這裡就好</${Btn}>` : r.endedBy === 'time' ? html`<${Btn} kind="plain" onClick=${more}>再做 5 分鐘</${Btn}><${Btn} kind="plain" onClick=${() => end()}>到這裡就好</${Btn}>` : html`<${Btn} kind="plain" onClick=${() => end('break')}>休息 ${breakLength(r)} 分鐘</${Btn}><${Btn} kind="plain" onClick=${() => { discard(); toast('這一段沒有記'); }}>不要記</${Btn}>`}</div></div>`;
}
const Ready = ({ r }) => html`<div class="foc-ask"><p class="foc-sub">休息完了</p><h1>${r.round >= r.rounds ? '這一組做完了' : '準備好了就開始'}</h1><${Btn} kind="primary" size="l" block icon="play" onClick=${nextRound}>${r.mode !== 'pomo' ? '再來一段' : r.round >= r.rounds ? '再來一組' : `開始第 ${r.round + 1} 輪`}</${Btn}><div class="foc-alt"><${Btn} kind="plain" onClick=${() => complete()}>今天到這裡</${Btn}></div></div>`;
function Timing({ r }) {
  const rest = resting(r), name = nameOf(r), stop = () => { const f = finish(); if (!f.minutes) toast('不到一分鐘，沒有記下來'); };
  return html`<div class="foc-main"><p class="foc-name">${rest ? REST[new Date(r.startAt).getMinutes() % REST.length] : html`<button type="button" title="換一件事" onClick=${(e) => chooseTask(e.currentTarget, r)}><span>${name === '專注' ? '在做什麼？' : name}</span></button>`}</p><${Clock} r=${r} /><${Dots} r=${r} />
    <div class="foc-act"><button type="button" class="foc-big" onClick=${toggle}><span>${r.pausedAt ? '繼續' : '暫停'}</span></button>${rest ? html`<${Btn} size="l" kind="plain" onClick=${nextRound}>跳過休息</${Btn}>` : html`<${Btn} size="l" kind="plain" onClick=${stop}>結束</${Btn}>`}</div></div>`;
}
export function Screen({ full }) {
  const r = run.value, box = useRef(null), room = settings.get('focus.room', true); useWake(!!r && r.phase === 'focus' && !r.pausedAt && prefs().awake);
  useLayoutEffect(() => { box.current?.focus({ preventScroll: true }); }, []); useHotkey('space', () => { if (run.peek()?.phase === 'focus' || resting()) toggle(); }); useHotkey('escape', leave); if (!r) return null;
  const more = (e) => menu(e.currentTarget, [r.minutes && r.phase === 'focus' && { label: '多 5 分鐘', icon: 'plus', run: () => extend(5) }, r.minutes && r.phase === 'focus' && { label: '不倒數，做到我停', icon: 'infinity', run: goOn }, r.phase === 'focus' && { label: '換一件事', icon: 'arrows-left-right', run: () => chooseTask(null, r) }, { label: '自習室', icon: 'lamp-desk', checked: room, run: () => settings.set('focus.room', !room) }, r.phase === 'break' && { label: '到這裡就好', icon: 'check', run: () => complete() }, r.phase === 'focus' && '-', r.phase === 'focus' && { label: '不要記這一段', icon: 'x', danger: true, run: () => { discard(); toast('這一段沒有記'); } }].filter(Boolean));
  return html`<section class=${cx('foc', full && 'is-full', !room && 'is-plain', resting(r) && 'is-rest')} ref=${box} tabindex="-1" aria-label="專注中"><header><${IconBtn} n="chevron-down" label="收起來，計時會繼續" onClick=${leave} /><span class="sp" /><${IconBtn} n="waves" label="白噪音" on=${noise.value.on} onClick=${(e) => openNoise(e.currentTarget)} /><${IconBtn} n="more-horizontal" label="更多" onClick=${more} /></header>
    <div class="foc-mid">${r.phase === 'ask' ? html`<${Ask} key=${r.id + r.round} r=${r} />` : r.phase === 'ready' ? html`<${Ready} r=${r} />` : html`<${Timing} r=${r} />`}</div>${room && html`<${Study} r=${r} />`}</section>`;
}
// 專注時螢幕不要自己暗掉；切到別的程式會被系統收回，回來再要一次
function useWake(on) { useEffect(() => { if (!on || !navigator.wakeLock) return; let lock = null, live = true; const ask = () => { if (!document.hidden) navigator.wakeLock.request('screen').then((l) => { if (live) lock = l; else l.release(); }, () => {}); }; ask(); document.addEventListener('visibilitychange', ask); return () => { live = false; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => {}); }; }, [on]); }
// 蓋住整個畫面（連側邊欄）的那一層。並排看東西時不蓋，畫在自己那一格裡
export default function Overlay() {
  const r = run.value, on = !!r && r.mode !== 'track' && route.value.id === 'focus' && !split.value; useLayoutEffect(() => { overlaid.value = on; return () => { overlaid.value = false; }; }, [on]);
  return on ? html`<div class="foc-over"><${Screen} full /></div>` : null;
}

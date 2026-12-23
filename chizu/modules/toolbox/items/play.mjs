// 抽籤、骰子、硬幣、分組；倒數與碼錶。
import { html, useState, useEffect, useRef } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { Btn, IconBtn, Icon, Seg, Area, Stepper, Field, Ring, reduced, toast, cx } from '../../../core/ui.mjs';
import { play } from '../../../core/sound.mjs';
import { permission, askPermission } from '../../../core/notify.mjs';
import { useKept, copy, Tick } from '../parts.mjs';
import { below, drawFrom, groupsOf, roll } from '../logic/chance.mjs';
import { startTimer, stopTimer } from '../alarm.mjs';

// ---------- 抽籤 ----------
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const Die = ({ n, sides }) => (sides === 6 ? html`<span class="tb-die" role="img" aria-label=${n + ' 點'}>${Array.from({ length: 9 }, (_, i) => html`<i key=${i} class=${PIPS[n].includes(i) ? 'is-on' : ''} />`)}</span>` : html`<span class="tb-die is-num">${n}</span>`);
/** 結果先快速換幾下再停，像真的在抽；不要動畫的人直接看結果 */
function useDraw() {
  const [out, setOut] = useState(null), [moving, setMoving] = useState(false), t = useRef(0); useEffect(() => () => clearTimeout(t.current), []);
  const go = (make, done) => { clearTimeout(t.current); if (reduced.peek()) { const r = make(); setOut(r); return done?.(r); } setMoving(true); let k = 0; const tick = () => { const r = make(); setOut(r); if (++k < 9) t.current = setTimeout(tick, 40 + k * k * 3); else { setMoving(false); done?.(r); } }; tick(); };
  return [out, go, moving, setOut];
}
export function Draw() {
  const [mode, setMode] = settings.use('toolbox.draw.mode', 'draw'), [text, setText] = settings.use('toolbox.draw.names', ''), [n, setN] = useKept('draw.n', 1), [once, setOnce] = useKept('draw.once', false), [gone, setGone] = useKept('draw.gone', []), [dice, setDice] = useKept('draw.dice', { count: 2, sides: 6 }), [teams, setTeams] = useKept('draw.teams', 2), [out, go, moving, setOut] = useDraw();
  const names = text.split(/[\n,，、]+/).map((s) => s.trim()).filter(Boolean), left = once ? names.filter((x) => !gone.includes(x)) : names, change = (m) => { setMode(m); setOut(null); };
  const draw = () => go(() => ({ kind: 'draw', list: drawFrom(left, Math.min(n, left.length)) }), (r) => once && setGone([...gone, ...r.list])), rolling = () => go(() => ({ kind: 'dice', list: roll(dice.count, dice.sides), sides: dice.sides })), coin = () => go(() => ({ kind: 'coin', list: [below(2)] })), split = () => go(() => ({ kind: 'group', list: groupsOf(names, teams) }));
  const show = out?.kind === mode ? out : null, list = html`<${Area} rows=${6} max=${260} value=${text} onInput=${setText} placeholder=${'一行一個\n小安\n阿哲\n芝芝'} aria-label="名單" />`;
  return html`<div class="tb-cron"><div class="tb-form"><${Seg} block label="玩什麼" value=${mode} onChange=${change} options=${[{ v: 'draw', label: '抽籤' }, { v: 'dice', label: '骰子' }, { v: 'coin', label: '硬幣' }, { v: 'group', label: '分組' }]} />
      ${mode === 'draw' && html`<${Field} label="名單" end=${names.length > 0 && html`<span class="cz-side">${names.length} 個</span>`}>${list}</${Field}><${Field} label="抽幾個" row><${Stepper} label="抽幾個" value=${n} min=${1} max=${Math.max(1, names.length)} onChange=${setN} /></${Field}><${Tick} on=${once} onChange=${(v) => { setOnce(v); setGone([]); }} label="抽過的不再抽" />${once && gone.length > 0 && html`<p class="tb-hint">還剩 ${left.length} 個。<button type="button" onClick=${() => setGone([])}>重新開始</button></p>`}<${Btn} kind="primary" block disabled=${!left.length || moving} onClick=${draw}>${names.length ? (left.length ? '抽！' : '抽完了') : '先寫名單'}</${Btn}>`}
      ${mode === 'dice' && html`<${Field} label="幾顆" row><${Stepper} label="幾顆" value=${dice.count} min=${1} max=${12} onChange=${(count) => setDice({ ...dice, count })} /></${Field}><${Field} label="幾面"><${Seg} block label="幾面" value=${dice.sides} onChange=${(sides) => setDice({ ...dice, sides })} options=${[4, 6, 8, 10, 12, 20].map((v) => ({ v, label: String(v) }))} /></${Field}><${Btn} kind="primary" block disabled=${moving} onClick=${rolling}>擲！</${Btn}>`}
      ${mode === 'coin' && html`<${Btn} kind="primary" block disabled=${moving} onClick=${coin}>丟！</${Btn}>`}
      ${mode === 'group' && html`<${Field} label="名單" end=${names.length > 0 && html`<span class="cz-side">${names.length} 個</span>`}>${list}</${Field}><${Field} label="分幾組" row><${Stepper} label="分幾組" value=${teams} min=${2} max=${Math.max(2, names.length)} onChange=${setTeams} /></${Field}><${Btn} kind="primary" block disabled=${names.length < 2 || moving} onClick=${split}>${names.length < 2 ? '至少要兩個人' : '分組！'}</${Btn}>`}</div>
    <section class=${cx('tb-stage', moving && 'is-moving')} aria-live="polite" aria-busy=${moving}>${!show ? html`<${Icon} n=${{ draw: 'ticket', dice: 'dices', coin: 'coins', group: 'users' }[mode]} size=${44} />` : show.kind === 'draw' ? html`<div class="tb-won">${show.list.map((x) => html`<b key=${x}>${x}</b>`)}</div>` : show.kind === 'dice' ? html`<div class="tb-dice">${show.list.map((x, i) => html`<${Die} key=${i} n=${x} sides=${show.sides} />`)}</div>${show.list.length > 1 && html`<p>加起來 <b>${show.list.reduce((a, b) => a + b, 0)}</b></p>`}` : show.kind === 'coin' ? html`<div class=${'tb-coin' + (show.list[0] ? ' is-back' : '')}>${show.list[0] ? '反' : '正'}</div>` : html`<div class="tb-teams">${show.list.map((g, i) => html`<section key=${i}><h3>第 ${i + 1} 組</h3><p>${g.join('、')}</p></section>`)}</div>${!moving && html`<${Btn} size="s" kind="plain" icon="copy" onClick=${() => copy(show.list.map((g, i) => `第 ${i + 1} 組：${g.join('、')}`).join('\n'))}>複製分組</${Btn}>`}`}</section></div>`;
}

// ---------- 倒數與碼錶 ----------
const pad = (n) => String(n).padStart(2, '0'), clock = (ms, fine) => { const s = Math.max(0, fine ? Math.floor(ms / 1000) : Math.ceil(ms / 1000)), h = Math.floor(s / 3600); return `${h ? h + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)}:${pad(s % 60)}`; };
/** 每一格畫面都更新時間；沒在跑就不動 */
function useTick(on) { const [, tick] = useState(0); useEffect(() => { if (!on) return; let f = 0; const step = () => { tick((n) => n + 1); f = requestAnimationFrame(step); }; f = requestAnimationFrame(step); return () => cancelAnimationFrame(f); }, [on]); return Date.now(); }
const PRESETS = [1, 3, 5, 10, 15, 25, 45];
function Countdown() {
  const t = settings.get('toolbox.timer', { ms: 180000 }), running = !!t.endAt, now = useTick(running), left = running ? t.endAt - now : t.left ?? t.ms, total = t.ms, put = (x) => settings.set('toolbox.timer', x), done = running && left <= 0;
  const set = (ms) => { stopTimer(); put({ ms }); }, start = () => { startTimer(left > 0 ? left : total, total); if (permission.peek() === 'default') askPermission(); }, pause = () => { stopTimer(); put({ ms: total, left }); };
  const nudge = (d) => set(Math.max(5000, Math.min(359999000, (t.left ?? t.ms) + d)));
  return html`<div class="tb-timer"><${Ring} size=${264} width=${8} value=${Math.max(0, left)} max=${total}><div class="tb-clock" role="timer" aria-label=${`剩下 ${clock(left)}`}>${clock(left)}</div></${Ring}>
    ${!running && html`<div class="tb-nudge"><button type="button" onClick=${() => nudge(-60000)}>−1 分</button><button type="button" onClick=${() => nudge(-10000)}>−10 秒</button><button type="button" onClick=${() => nudge(10000)}>+10 秒</button><button type="button" onClick=${() => nudge(60000)}>+1 分</button></div>`}
    <div class="tb-go"><${IconBtn} n="rotate-ccw" label="重設" disabled=${!running && t.left === undefined} onClick=${() => set(total)} /><${Btn} kind="primary" size="l" icon=${running && !done ? 'pause' : 'play'} onClick=${() => (done ? set(total) : running ? pause() : start())}>${done ? '時間到，關掉' : running ? '暫停' : t.left !== undefined ? '繼續' : '開始'}</${Btn}></div>
    <div class="tb-pre">${PRESETS.map((m) => html`<button type="button" key=${m} class=${!running && t.left === undefined && total === m * 60000 ? 'is-on' : ''} onClick=${() => set(m * 60000)}>${m} 分</button>`)}</div></div>`;
}
function Watch() {
  const w = settings.get('toolbox.watch', { spent: 0, laps: [] }), running = !!w.from, now = useTick(running), spent = w.spent + (running ? now - w.from : 0), put = (x) => settings.set('toolbox.watch', x), show = (ms) => html`${clock(ms, true)}<small>.${pad(Math.floor(ms / 10) % 100)}</small>`, laps = w.laps || [];
  return html`<div class="tb-timer"><div class="tb-clock is-watch" role="timer">${show(spent)}</div><div class="tb-go"><${IconBtn} n="rotate-ccw" label="歸零" disabled=${!spent} onClick=${() => put({ spent: 0, laps: [] })} /><${Btn} kind="primary" size="l" icon=${running ? 'pause' : 'play'} onClick=${() => (running ? put({ ...w, spent, from: undefined }) : put({ ...w, from: Date.now() }))}>${running ? '停' : spent ? '繼續' : '開始'}</${Btn}><${IconBtn} n="flag" label="記一圈" disabled=${!running} onClick=${() => put({ ...w, laps: [...laps, spent] })} /></div>
    ${laps.length > 0 && html`<ol class="tb-laps">${laps.map((x, i) => html`<li key=${i}><span>第 ${i + 1} 圈</span><b>${show(x - (laps[i - 1] || 0))}</b><em>${show(x)}</em></li>`).reverse()}</ol>`}</div>`;
}
export function Timer() { const [mode, setMode] = settings.use('toolbox.timer.mode', 'down'); return html`<div class="tb-center"><${Seg} label="哪一種" value=${mode} onChange=${setMode} options=${[{ v: 'down', label: '倒數' }, { v: 'up', label: '碼錶' }]} />${mode === 'down' ? html`<${Countdown} />` : html`<${Watch} />`}</div>`; }

// 正在計時的那一段：按鈕、做完之後、休息時可以做的事。首頁、沉浸畫面、自習室共用。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, runTool, tools } from '../../core/registry.mjs';
import { setTaskDone, isTaskOpen } from '../../core/agenda.mjs';
import { fmtDuration } from '../../core/time.mjs';
import { alerts, dismiss } from '../../core/remind.mjs';
import { Btn, IconBtn, Icon, cx, menu, sheet, toast, reduced } from '../../core/ui.mjs';
import { FolkPic } from '../habits/scene.mjs';
import { clock, pause, resume, clear, nameOf, more, passed, nextOf, restOf, span, joinRoom, real } from './clock.mjs';
import { again, breathe } from './begin.mjs';
import { stop, undoRun, Aside } from './parts.mjs';
import { leafFor } from './pay.mjs';
import { settle, site } from './yard.mjs';
import { me, doing } from './stage.mjs';
import { useTicking } from './ui.mjs';

/** 已經在這個畫面上看著了，提醒卡就不用再蓋上來（自動接下去的那幾段也是） */
function useSeen() { useEffect(() => { for (const a of alerts.value) if (a.key.startsWith('focus:')) dismiss(a.key); }, [alerts.value]); }
export function Controls({ r, quiet }) {
  const brk = r.kind === 'break', on = nextOf(r), room = r.room;
  const l = [!room && r.minutes > 0 && { label: '多 5 分鐘', icon: 'plus', run: () => more(5) }, !room && r.minutes > 0 && { label: '多 15 分鐘', icon: 'plus', run: () => more(15) }, brk && r.minutes > 5 && !room && { label: '少 5 分鐘', icon: 'minus', run: () => more(-5) }, { label: brk ? '收工' : '這一段不算', icon: 'x', run: () => (brk ? clear() : undoRun()) }];
  return html`<div class="fo-acts">${r.from ? html`<${Btn} size="l" icon=${r.free ? 'coffee' : 'pause'} onClick=${pause}>${r.free ? '休息一下' : '暫停'}</${Btn}>` : html`<${Btn} size="l" kind="primary" icon="play" onClick=${resume}>繼續</${Btn}>`}<${Btn} size="l" kind="plain" icon=${brk && on ? 'play' : 'stop'} onClick=${() => { if (room) { stop(); clear(); } else if (brk && on) again(); else if (brk) clear(); else stop(); }}>${room ? '離開' : brk ? (on ? '不休息了' : '收工') : '做到這裡'}</${Btn}>${!quiet && html`<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, l)} />`}</div>`;
}
/** 第幾段：多階段、循環、番茄鐘的圓點 */
export function Dots({ r }) {
  const n = r.steps ? r.steps.length : r.of, i = r.steps ? r.at : (r.n || 1) - 1; if (!n || n < 2) return null; const past = r.kind === 'over' && r.was === 'focus' || r.kind === 'break' ? i + 1 : i;
  return html`<p class="fo-dots" role="img" aria-label=${`第 ${i + 1} 段，共 ${n} 段`}>${n <= 12 ? Array.from({ length: n }, (_, k) => html`<i key=${k} class=${cx(k < past && 'is-done', k === i && past === i && 'is-on')} />`) : html`<span>${i + 1} / ${n}</span>`}</p>`;
}
/** 正在跑的那一段 */
export function Running({ r, deep }) {
  useTicking(!r.from); useSeen(); const t = r.taskId && store.get(r.taskId), brk = r.kind === 'break', did = r.lead ? real(r) : passed(r), rested = !r.from && r.off ? Math.floor((Date.now() - r.off) / 1000) : 0;
  return html`<p class="fo-label">${brk ? '休息一下' : t ? titleOf(t) : nameOf(r) || '專注中'}</p>${!deep && html`<b class="fo-time" role="timer">${clock(r)}</b>${r.minutes > 0 && html`<i class="fo-bar"><i style=${{ width: Math.min(100, (passed(r) / (r.minutes * 60000)) * 100) + '%' }} /></i>`}`}<${Dots} r=${r} />
    ${!r.from ? html`<p class="fo-first">${r.free ? '休息' : '暫停'} ${span(rested)}</p>` : !brk && t?.firstStep && did < 300000 && html`<p class="fo-first">先做：${t.firstStep}</p>`}`;
}
/** 這一段做完之後 */
export function Over({ r, go }) {
  useSeen();
  const [got, setGot] = useState([]); useEffect(() => { if (r.was === 'focus') setGot(settle()); }, [r.id]);
  const t = r.taskId && store.get(r.taskId), open = t && !t.deletedAt && isTaskOpen(t), was = r.was === 'focus', on = nextOf(r), end = was && !on, m = r.took || r.minutes, lf = leafFor(m), s = site(), end2 = (r.steps || r.of) && end;
  return html`<div class="fo-over"><h2>${was ? (end2 ? '全部做完了' : `做了 ${fmtDuration(m)}`) : '休息夠了嗎'}</h2>${was && html`<p>${r.round > 1 && !r.steps ? `今天第 ${r.round} 段。` : ''}${t ? titleOf(t) : r.title || '起來走一走，看看遠的地方。'}</p>`}<${Dots} r=${r} />
    ${was && html`<p class="fo-got">${lf > 0 && html`<span><${Icon} n="leaf" />${lf} 片葉幣</span>`}<span><${Icon} n="hammer" />${m} 份建材</span></p>`}${got.length > 0 && html`<p class="fo-gift"><${Icon} n="gift" />收到${got.map((g) => `「${g.name}」`).join('')}，放在習慣島了</p>`}${was && s.done && html`<p class="fo-gift"><${Icon} n="house" />「${s.name}」可以完工了<${Btn} size="s" onClick=${() => go?.('#/focus/site')}>去看看</${Btn}></p>`}
    <div class="fo-acts">${r.room ? html`<${Btn} kind="primary" size="l" icon="users" onClick=${() => joinRoom(r.room, { taskId: r.taskId, title: r.title, act: r.act })}>回到自習室</${Btn}>` : was ? html`${!end && html`<${Btn} kind="primary" size="l" icon="coffee" onClick=${() => breathe()}>休息 ${restOf(r)} 分鐘</${Btn}><${Btn} size="l" onClick=${again}>${r.steps ? '直接下一段' : '再一段'}</${Btn}>`}${end && html`<${Btn} kind="primary" size="l" icon="check" onClick=${clear}>收工</${Btn}><${Btn} size="l" icon="coffee" onClick=${() => breathe()}>休息一下</${Btn}>`}` : on ? html`<${Btn} kind="primary" size="l" icon="play" onClick=${again}>開始下一段</${Btn}>` : html`<${Btn} kind="primary" size="l" icon="check" onClick=${clear}>收工</${Btn}>`}</div>
    <div class="fo-acts is-s">${open && html`<${Btn} size="s" kind="plain" icon="check" onClick=${() => { setTaskDone(r.taskId, true); toast(`「${titleOf(t)}」完成了`, { undo: true }); }}>這件做完了</${Btn}>`}${!end && html`<${Btn} size="s" kind="plain" onClick=${clear}>先到這裡</${Btn}>`}</div></div>`;
}

// ── 休息助手 ──
const CARE = [
  { id: 'eyes', name: '看遠方', icon: 'eye', pose: 'idle', steps: [['看向窗外，或最遠的那面牆', 20], ['閉上眼睛', 15], ['慢慢眨眼十下', 15]] },
  { id: 'body', name: '伸展', icon: 'person-standing', pose: 'happy', steps: [['站起來，雙手往上伸', 15], ['肩膀往後轉五圈', 15], ['右手拉左手臂', 15], ['換左手拉右手臂', 15], ['頭慢慢往左、往右', 20]] },
  { id: 'calm', name: '深呼吸', icon: 'wind', pose: 'sleep', steps: Array.from({ length: 4 }, () => [['慢慢吸氣', 4], ['停一下', 2], ['慢慢吐氣', 6]]).flat() }
];
export function Care() {
  const H = tools.has?.('log_health') ?? !!tools.get('log_health'), drink = async () => { await runTool('log_health', { type: 'water', value: 250 }, { source: 'user' }); toast('記了一杯水 250 ml', { undo: true, icon: 'droplets' }); };
  return html`<div class="fo-care" role="group" aria-label="休息時可以做">${H && html`<button type="button" onClick=${drink}><${Icon} n="glass-water" /><span>喝水</span></button>`}${CARE.map((c) => html`<button type="button" key=${c.id} onClick=${() => openCare(c)}><${Icon} n=${c.icon} /><span>${c.name}</span></button>`)}</div>`;
}
const openCare = (c) => sheet(({ close }) => html`<${Guide} c=${c} close=${close} />`, { title: c.name, size: 's', center: true });
function Guide({ c, close }) {
  const [at, setAt] = useState(0), [left, setLeft] = useState(c.steps[0][1]), m = me(), done = at >= c.steps.length;
  useEffect(() => { if (done) return; setLeft(c.steps[at][1]); const end = Date.now() + c.steps[at][1] * 1000, t = setInterval(() => { const n = Math.ceil((end - Date.now()) / 1000); setLeft(Math.max(0, n)); if (n <= 0) setAt((x) => x + 1); }, 200); return () => clearInterval(t); }, [at]);
  return html`<div class="fo-guide"><${FolkPic} who=${m.who} hat=${m.hat} pose=${done ? 'happy' : c.pose} scale=${4} still=${reduced.value} /><p role="status">${done ? '這樣就好了' : c.steps[at][0]}</p>${done ? html`<${Btn} kind="primary" size="l" onClick=${close}>好了</${Btn}>` : html`<b class="fo-time is-s">${left}</b><i class="fo-bar"><i style=${{ width: (at / c.steps.length) * 100 + '%' }} /></i><${Btn} kind="plain" onClick=${() => setAt(at + 1)}>${at + 1 < c.steps.length ? '下一個' : '好了'}</${Btn}>`}</div>`;
}
export { Aside, doing };

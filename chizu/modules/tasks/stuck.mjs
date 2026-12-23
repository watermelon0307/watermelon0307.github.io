// 卡住了：只問一題，再給一個對得上的幫法。記下卡在哪裡，下次同一件事會先猜是不是又一樣。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { runTool, titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, nowISO } from '../../core/time.mjs';
import { Btn, Icon, Input, Spinner, toast } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import * as S from './steps.mjs';
import { startGo, endGo, touch, startFive, patchGo } from './state.mjs';
import { candidates, minutesFor } from './plan.mjs';
import { short } from './list.mjs';

const KINDS = [{ id: 'start', icon: 'compass', label: '不知道怎麼開始' }, { id: 'big', icon: 'arrows-out', label: '這一步太大了' }, { id: 'miss', icon: 'puzzle-piece', label: '缺東西，或在等人' }, { id: 'mood', icon: 'cloud', label: '現在不想做' }, { id: 'drift', icon: 'wind', label: '一直分心' }];
// 從資料猜最可能的原因：前面有事沒做完 > 以前老是卡同一種 > 這一步真的很大
export function guess(t, s) {
  const b = L.blockersOf(t)[0]; if (b) return { kind: 'miss', text: `「${short(b.title, 14)}」還沒做完` };
  const n = {}; for (const x of t.stuckLog || []) n[x.kind] = (n[x.kind] || 0) + 1; const top = Object.entries(n).sort((a, c) => c[1] - a[1])[0]; if (top?.[1] >= 2) return { kind: top[0], text: `這件事已經有 ${top[1]} 次是這樣` };
  if (s.minutes > 10) return { kind: 'big', text: `這一步要 ${s.minutes} 分鐘` }; return null;
}
const OPENERS = {
  write: ['打開檔案，隨便打一句話，等等會刪掉也沒關係', '先寫「我想說的是……」，把這句接完', '用講的，錄一段一分鐘的話'], slides: ['打開簡報，只打一個標題', '在紙上畫三個方框，各寫兩個字'], read: ['把書或檔案打開，只看第一行', '翻到要看的那一頁，放在面前'],
  contact: ['先找到對方的名字，停在那個畫面', '只打「你好，想請問」就好'], tidy: ['站起來，拿一個袋子', '只收手邊的三樣東西'], code: ['把專案打開，跑起來看一眼', '在紙上寫下要改的那一行大概在哪'], move: ['先換鞋子，不用出門', '站起來伸展三十秒'],
  any: ['把會用到的東西拿到面前，先不用做', '坐到要做事的位子上，喝一口水', '寫下最後做完會看到什麼，一句就好', '設兩分鐘，只看不做']
};
export function Stuck({ t, s, close, leave }) {
  const [kind, setKind] = useState(null), g = guess(t, s), list = g ? [...KINDS].sort((a, b) => (b.id === g.kind) - (a.id === g.kind)) : KINDS;
  const pick = (k) => { store.update(t.id, { stuckLog: [...(t.stuckLog || []), { at: nowISO(), kind: k, step: s.title }].slice(-20) }, { undo: false }); touch(); setKind(k); }, P = { start: Start, big: Big, miss: Miss, mood: Mood, drift: Drift }[kind];
  if (P) return html`<${P} t=${t} s=${s} close=${close} leave=${leave} back=${() => setKind(null)} />`;
  return html`<div class="tk-go-m"><div class="tk-go-c"><p class="tk-go-k">${s.title}</p><h1>是哪一種卡住？</h1><div class="tk-why">${list.map((k) => html`<button type="button" key=${k.id} onClick=${() => pick(k.id)}><${Icon} n=${k.icon} /><span><b>${k.label}</b>${g?.kind === k.id && html`<small>${g.text}</small>`}</span><${Icon} n="caret-right" /></button>`)}</div></div></div>`;
}
const Frame = ({ title, text, children, foot }) => html`<div class="tk-go-m"><div class="tk-go-c"><h1>${title}</h1>${text && html`<p class="tk-go-x">${text}</p>`}${children}</div></div><div class="tk-go-f">${foot}</div>`;
function Start({ t, close }) {
  const own = OPENERS[S.typeOf(t.title).id] || [], list = [...own, ...OPENERS.any], [i, set] = useState(() => (t.stuckLog || []).filter((x) => x.kind === 'start').length - 1), x = list[Math.max(0, i) % list.length];
  return html`<${Frame} title=${x} text="只做這個小動作就好。" foot=${html`<${Btn} kind="primary" size="l" block onClick=${() => { S.insertStep(t.id, [{ title: x, minutes: 2 }]); touch(); close(); }}>好，先做這個</${Btn}><${Btn} kind="plain" onClick=${() => set(Math.max(0, i) + 1)}>換一個</${Btn}>`} />`;
}
function Big({ t, s, close }) {
  const [r, set] = useState(null), ctl = useRef(); useEffect(() => { const c = (ctl.current = new AbortController()); (async () => { let out = { list: S.smaller(s), by: 'rules' }; try { const m = await S.makeSteps({ title: s.title, note: `這是「${t.title}」的其中一步`, kind: 'task' }, { signal: c.signal, hint: '只要 2 到 3 步，每步 1 到 3 分鐘' }); if (m.by === 'model') out = { list: m.steps.slice(0, 4), by: 'model' }; } catch {} if (!c.signal.aborted) set(out); })(); return () => c.abort(); }, []);
  if (!r) return html`<div class="tk-go-m"><div class="tk-go-c tk-go-wait"><${Spinner} /><h1>正在拆小一點</h1></div></div><div class="tk-go-f"><${Btn} kind="plain" onClick=${() => { ctl.current.abort(); set({ list: S.smaller(s), by: 'rules' }); }}>不等了，先用簡單的拆法</${Btn}></div>`;
  return html`<${Frame} title="換成這幾小步" foot=${html`<${Btn} kind="primary" size="l" block onClick=${() => { S.replaceStep(t.id, s.id, r.list); touch(); close(); }}>就這樣</${Btn}>`}><ol class="tk-less">${r.list.map((x, i) => html`<li key=${i}><input value=${x.title} aria-label=${`第 ${i + 1} 步`} onInput=${(e) => { r.list[i] = { ...x, title: e.target.value }; }} /><small>${x.minutes} 分</small></li>`)}</ol></${Frame}>`;
}
function Miss({ t, close }) {
  const pane = usePane(), b = L.blockersOf(t)[0], [v, setV] = useState(b ? b.title : ''), [who, setWho] = useState(null), x = v.trim() || '需要的東西';
  if (b && who == null) return html`<${Frame} title=${`先做「${b.title}」？`} text="這件事要等它做完才能繼續。" foot=${html`<${Btn} kind="primary" size="l" block onClick=${() => { startGo(b.id); pane.go('#/tasks/go/' + b.id, { replace: true }); }}>先做這件</${Btn}><${Btn} kind="plain" onClick=${() => { setV(''); setWho(''); }}>不是這個，缺別的</${Btn}>`} />`;
  const wait = () => { const names = v.trim(); store.update(t.id, { status: 'waiting', waitingSince: nowISO(), ...(who?.trim() && { assignee: who.trim() }), note: [t.note, `在等：${names || '對方回覆'}`].filter(Boolean).join('\n') }, { label: '等別人' }); endGo(); toast('放到「等別人」了', { undo: true, icon: 'hourglass' }); pane.go('#/tasks/go', { replace: true }); };
  return html`<${Frame} title="缺了什麼？" foot=${html`<${Btn} kind="primary" size="l" block onClick=${() => { S.insertStep(t.id, [{ title: `先拿到${x}`, minutes: 5 }]); touch(); close(); }}>我自己去準備</${Btn}><${Btn} size="l" block onClick=${wait}>在等別人給</${Btn}>`}><div class="tk-wz-in"><${Input} auto value=${v} onInput=${setV} placeholder="例如：去年的報表" aria-label="缺了什麼" /><${Input} value=${who || ''} onInput=${setWho} icon="user" placeholder="在等誰（不一定要填）" aria-label="在等誰" /></div></${Frame}>`;
}
function Mood({ t, close, leave }) {
  const pane = usePane(), easy = candidates().filter((x) => x.id !== t.id).map((x) => ({ x, m: minutesFor(x) })).sort((a, b) => a.m - b.m)[0];
  const rows = [{ icon: 'timer', label: '只做五分鐘就好', sub: '五分鐘後想停就停', run: () => { patchGo({ mode: 'five' }); startFive(); close(); } }, easy && { icon: 'arrows-left-right', label: '先換一件輕鬆的', sub: `${short(easy.x.title, 16)}，約 ${easy.m} 分鐘`, run: () => { startGo(easy.x.id); pane.go('#/tasks/go/' + easy.x.id, { replace: true }); } }, { icon: 'moon', label: '明天再做', sub: '做到哪裡會記著', run: () => { L.moveTo([t.id], addDays(today(), 1)); endGo(); toast('排到明天了', { undo: true, icon: 'moon' }); leave(); } }].filter(Boolean);
  return html`<div class="tk-go-m"><div class="tk-go-c"><h1>不想做的時候，可以這樣</h1><div class="tk-why">${rows.map((r) => html`<button type="button" key=${r.label} onClick=${r.run}><${Icon} n=${r.icon} /><span><b>${r.label}</b><small>${r.sub}</small></span><${Icon} n="caret-right" /></button>`)}</div></div></div>`;
}
function Drift({ close }) {
  const [v, setV] = useState(''), go = async () => { if (v.trim()) { try { await runTool('add_inbox', { text: v.trim() }, { source: 'user' }); toast('放進收件箱了', { icon: 'tray' }); } catch (e) { toast(e.message || '沒有存成功，再試一次'); return; } } patchGo({ mode: 'five' }); startFive(); close(); };
  return html`<${Frame} title="剛剛想到什麼？" text="先寫下來放著，晚點再處理。" foot=${html`<${Btn} kind="primary" size="l" block onClick=${go}>${v.trim() ? '放好了，回來做五分鐘' : '回來做五分鐘'}</${Btn}>`}><${Input} auto value=${v} onInput=${setV} onEnter=${go} placeholder="例如：要回小安訊息" aria-label="剛剛想到什麼" /></${Frame}>`;
}

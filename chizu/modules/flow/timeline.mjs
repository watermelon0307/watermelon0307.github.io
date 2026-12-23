// 執行時間線：一步一步往下長，正在做的那一步說得出在做什麼、做了多久；迴圈可以挑第幾筆來看。
import { html, useState, useEffect, useLayoutEffect, useRef } from '../../core/lib.mjs';
import { toDate, timeOf } from '../../core/time.mjs';
import { Icon, Tile, Btn, reduced, cx } from '../../core/ui.mjs';
import { nodeType, triggerType, groupOf, order, stateInfo, resumeRun } from '../../flow/index.mjs';
import { ended } from './live.mjs';
import { fmtMs, clock, triggerText, SOURCES } from './parts.mjs';
import { resultLine, Output } from './output.mjs';
import { Approve } from './asks.mjs';

const BUSY = ['running', 'retrying'], OPEN = ['approval', 'failed', 'unknown'];
/** 每隔 ms 重畫一次；on 是 false 就停 */
export function useTick(on, ms = 200) { const [, set] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => { if (!document.hidden) set((n) => n + 1); }, ms); return () => clearInterval(t); }, [on, ms]); }
const since = (iso) => Math.max(0, Date.now() - Date.parse(iso || Date.now()));
const left = (iso) => { const s = Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)} 小時 ${Math.round((s % 3600) / 60)} 分` : s >= 60 ? `${Math.ceil(s / 60)} 分鐘` : `${s} 秒`; };
const WHY_SKIP = { branch: '條件沒有走到這裡', upstream: '前一步沒有執行', failed: '前一步沒有成功', off: '這一步停用了' };

/** 正在做的事：一句現在進行式 */
export function doing(node, s) {
  const name = nodeType(node?.type)?.name || node?.name || '處理';
  if (s.status === 'approval') return '停在這裡，等你看過';
  if (s.status === 'waiting') return s.until ? `等到 ${timeOf(s.until)}，還有 ${left(s.until)}` : '等事情發生';
  if (s.status === 'retrying') return `${s.error?.message ? s.error.message.replace(/。$/, '') + '，' : ''}${s.until ? `${left(s.until)}後` : ''}再試一次${s.attempt ? `（第 ${s.attempt} 次）` : ''}`;
  if (s.status === 'running') return `正在${/^[A-Za-z0-9]/.test(name) ? '用 ' : ''}${name}${s.progress > 0 && s.progress < 1 ? `，${Math.round(s.progress * 100)}%` : ''}`;
  return '';
}
/** 整條流程現在在做什麼：給清單、浮窗、快捷面板的一行字 */
export function doingNow(run) {
  if (run.status === 'approval') return '停下來等你確認';
  if (run.status === 'paused') return '先暫停在這裡';
  if (run.status === 'queued') return '排隊中，馬上輪到';
  const key = Object.keys(run.nodes).filter((k) => ['running', 'retrying', 'waiting'].includes(run.nodes[k].status)).pop(), node = key && run.flow.nodes.find((n) => n.id === key.slice(key.lastIndexOf('.') + 1));
  return key ? doing(node, run.nodes[key]) : '正在安排下一步';
}
function subText(node, s, run) {
  if (BUSY.includes(s.status) || s.status === 'waiting' || s.status === 'approval') return doing(node, s);
  if (s.status === 'failed') return s.error?.message || '這一步沒有成功';
  if (s.status === 'unknown') return '中斷的時候，這一步可能已經送出了';
  if (s.status === 'skipped') return WHY_SKIP[s.why] || '這次不用做';
  if (s.status === 'done') return resultLine(node, s);
  return ended(run) ? '沒有做到這一步' : '';
}

// 送出去之後斷線：不能自己重做，先問清楚
const Unsure = ({ run, node }) => html`<div class="fs-ok"><b>「${node?.name}」有沒有送出去？</b><div class="fs-okt">上次在這一步中斷了，沒辦法確定對方有沒有收到。先去看一下再回答，才不會重複送出。</div><footer><${Btn} onClick=${() => resumeRun(run.id, { confirmUnknown: true })}>已經送出了，接著做</${Btn}><${Btn} onClick=${() => resumeRun(run.id, { confirmUnknown: false })}>沒有，重送一次</${Btn}></footer></div>`;

// ---------- 迴圈 ----------
function Loop({ run, node, at, ...p }) {
  const keys = Object.keys(run.nodes), n = 1 + keys.reduce((m, k) => (k.startsWith(at + '[') ? Math.max(m, +k.slice(at.length + 1, k.indexOf(']', at.length))) : m), -1), kids = order(run.flow, node.id).map((id) => run.flow.nodes.find((x) => x.id === id)).filter(Boolean);
  const stateAt = (i) => { const l = kids.map((k) => run.nodes[`${at}[${i}].${k.id}`]?.status).filter(Boolean); return ['failed', 'unknown', 'approval', 'retrying', 'running', 'waiting'].find((s) => l.includes(s)) || (l.length && l.every((s) => s === 'done' || s === 'skipped') ? 'done' : 'idle'); };
  const live = Array.from({ length: n }, (_, i) => i).filter((i) => stateAt(i) !== 'done').pop(), [pick, setPick] = useState(null), cur = Math.min(n - 1, pick ?? live ?? n - 1);
  if (n <= 0) return null;
  return html`<div class="fs-loop"><div class="fs-rounds" role="tablist" aria-label="第幾筆">${Array.from({ length: Math.min(n, 60) }, (_, i) => { const s = stateAt(i); return html`<button type="button" role="tab" key=${i} class=${cx('t-' + (s === 'idle' ? 'gray' : stateInfo(s === 'done' ? 'completed' : s).tone), i === cur && 'is-on')} aria-selected=${i === cur} title=${`第 ${i + 1} 筆`} onClick=${() => setPick(i)}>${i + 1}</button>`; })}${n > 60 && html`<small>共 ${n} 筆</small>`}</div>
    <ol class="fs-tl is-in">${kids.map((k) => html`<${Step} key=${cur + k.id} run=${run} node=${k} at=${`${at}[${cur}].${k.id}`} ...${p} />`)}</ol></div>`;
}

// ---------- 一步 ----------
function Step({ run, node, at, sel, onSel }) {
  const s = run.nodes[at] || { status: 'idle' }, def = nodeType(node.type), g = groupOf(node.type), busy = BUSY.includes(s.status), force = OPEN.includes(s.status) && !ended(run), [open, setOpen] = useState(false), show = force || open, el = useRef();
  useTick(busy || (s.status === 'waiting' && !!s.until), busy ? 100 : 1000);
  useEffect(() => { if (sel === node.id) { setOpen(true); el.current?.scrollIntoView({ block: 'nearest', behavior: reduced.peek() ? 'auto' : 'smooth' }); } }, [sel]);
  const text = subText(node, s, run), can = !!s.output || !!s.error || !!def?.container, box = !!def?.container || run.flow.nodes.some((n) => n.parent === node.id), took = busy ? fmtMs(since(s.startedAt)) : s.ms != null && s.status !== 'skipped' ? fmtMs(s.ms) : '';
  return html`<li ref=${el} class=${cx('fs-st1 s-' + s.status, node.off && 'is-off')}><span class="fs-st1-ic"><${Tile} n=${def?.icon || 'puzzle'} tone=${g?.tone} size=${36} /></span>
    <div class="fs-st1-b"><button type="button" class="fs-st1-h" disabled=${!can && !box} aria-expanded=${can || box ? show : undefined} onClick=${() => { setOpen(!open); onSel?.(node.id); }}><span><b>${node.name}</b>${text && html`<small key=${s.status}>${text}</small>`}</span>${took && html`<time>${took}</time>`}${s.status === 'done' ? html`<${Icon} n="check" class="fs-ck" />` : s.status === 'failed' ? html`<${Icon} n="circle-alert" />` : can || box ? html`<${Icon} n="caret-down" />` : null}</button>
      ${s.status === 'approval' && html`<${Approve} run=${run} item=${{ key: at, ask: s.ask || {}, node }} />`}
      ${s.status === 'unknown' && html`<${Unsure} run=${run} node=${node} />`}
      ${box && html`<${Loop} run=${run} node=${node} at=${at} sel=${sel} onSel=${onSel} />`}
      ${show && s.output && s.status !== 'approval' && html`<div class="fs-st1-d"><${Output} node=${node} s=${s} /></div>`}
      ${show && s.error?.detail && html`<pre class="fs-json">${s.error.detail}</pre>`}</div></li>`;
}

export function Timeline({ run, sel, onSel }) {
  const list = order(run.flow, null).map((id) => run.flow.nodes.find((n) => n.id === id)).filter(Boolean), t = triggerType(run.flow.trigger.type), by = SOURCES[run.source] || SOURCES.manual, box = useRef(), hands = useRef(false);
  // 跟著正在做的那一步走；自己捲動過就不再搶
  const now = Object.keys(run.nodes).filter((k) => ['running', 'retrying', 'approval', 'waiting'].includes(run.nodes[k].status)).join();
  useLayoutEffect(() => { if (!now || hands.current || ended(run)) return; box.current?.querySelector('.s-approval, .s-running, .s-waiting')?.scrollIntoView({ block: 'nearest', behavior: reduced.peek() ? 'auto' : 'smooth' }); }, [now]);
  const stop = () => { hands.current = true; };
  return html`<ol class="fs-tl" ref=${box} onWheel=${stop} onTouchMove=${stop}><li class=${cx('fs-st1 is-start', toDate(run.startedAt) && 's-done')}><span class="fs-st1-ic"><${Tile} n=${t?.icon || 'zap'} tone="cheese" size=${36} /></span><div class="fs-st1-b"><div class="fs-st1-h"><span><b>${run.source === 'manual' ? '你按了執行' : run.source === 'ai' ? '芝芝照你說的執行' : run.source === 'retry' ? '接著上次的繼續' : triggerText(run.flow)}</b><small>${by[0]}・${clock(run.startedAt)}</small></span></div></div></li>
    ${list.map((n) => html`<${Step} key=${n.id} run=${run} node=${n} at=${n.id} sel=${sel} onSel=${onSel} />`)}</ol>`;
}

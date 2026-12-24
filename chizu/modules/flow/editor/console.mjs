// 執行控制台：逐步的耗時長條、逐行的紀錄、選到那一步的輸入與輸出，可以切換歷次執行。
import { html, useState, useEffect, useMemo, useRef } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { usePane } from '../../../core/router.mjs';
import { Btn, IconBtn, Icon, Seg, Search, menu, toast, cx } from '../../../core/ui.mjs';
import { TRIGGER, stateInfo, cancelRun, pauseRun, resumeRun, nodeType, groupOf } from '../../../flow/index.mjs';
import { NODE_STATES } from '../node-card.mjs';
import { fmtMs, clock, dayAt, coinText, useOnScreen } from '../parts.mjs';
import { asksOf, Approve } from '../asks.mjs';
import { useTick, doing } from '../timeline.mjs';
import { ended } from '../live.mjs';
import { Json } from './json.mjs';
import { has } from '../../../core/find.mjs';

const START = { manual: '手動', schedule: '排程', test: '測試', retry: '重跑', event: '事件' };
const Tag = ({ s }) => { const i = stateInfo(s); return html`<span class=${`fe-tag t-${i.tone}`}><${Icon} n=${i.icon} />${i.name}</span>`; };
const nodeId = (key) => key.slice(key.lastIndexOf('.') + 1);
/** 執行鍵（loop1[2].ai）→「AI 整理（第 3 筆）」 */
const roundOf = (key) => { const m = [...key.matchAll(/\[(\d+)\]/g)].map((x) => +x[1] + 1); return m.length ? `第 ${m.join('-')} 筆` : ''; };

function useRows(run) {
  return useMemo(() => {
    if (!run) return []; const flow = run.flow || { nodes: [] }, t0 = Date.parse(run.startedAt), rank = new Map(flow.nodes.map((n, i) => [n.id, i]));
    return Object.entries(run.nodes || {}).filter(([, s]) => s.status && s.status !== 'idle').map(([key, s]) => ({ key, id: nodeId(key), s, node: flow.nodes.find((n) => n.id === nodeId(key)), from: s.startedAt ? Date.parse(s.startedAt) - t0 : null, round: roundOf(key) })).sort((a, b) => (a.from ?? 1e15) - (b.from ?? 1e15) || (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  }, [run]);
}
function Bars({ s, run, rows, at, pick }) {
  const live = !ended(run); useTick(live, 200); const total = Math.max(1, live ? Date.now() - Date.parse(run.startedAt) : run.ms || 1, ...rows.map((r) => (r.from || 0) + (r.s.ms || 0)));
  const row = (r) => { const st = NODE_STATES[r.s.status], busy = ['running', 'retrying'].includes(r.s.status), ms = busy ? Math.max(0, total - (r.from || 0)) : r.s.ms || 0, g = groupOf(r.node?.type); return html`<button type="button" key=${r.key} role="option" aria-selected=${at === r.key} class=${cx('fe-bar', at === r.key && 'is-at')} onClick=${() => pick(r)}><span class=${`fe-bar-i t-${st?.tone || 'gray'}`} title=${st?.text}><${Icon} n=${st?.icon || 'circle'} class=${busy ? 'is-spin' : ''} /></span><span class="fe-bar-n">${r.node?.name || r.id}${r.round && html`<small>${r.round}</small>`}</span><span class="fe-bar-t"><i class=${cx('t-' + g.tone, r.s.status === 'failed' && 'is-bad', r.s.status === 'skipped' && 'is-skip')} style=${{ left: `${((r.from || 0) / total) * 100}%`, width: `max(4px, ${(ms / total) * 100}%)` }} /></span><span class="fe-bar-m">${r.s.status === 'skipped' ? '略過' : busy ? fmtMs(ms) || '…' : fmtMs(r.s.ms) || '< 0.1 秒'}</span></button>`; };
  return html`<div class="fe-bars" role="listbox" aria-label="每一步">${rows.map(row)}${!rows.length && html`<p class="fe-none">${live ? '準備開始…' : '這次沒有跑到任何步驟。'}</p>`}</div>`;
}
const LEVELS = [{ v: '', label: '全部' }, { v: 'warn', label: '提醒' }, { v: 'error', label: '錯誤' }];
function Lines({ s, run, pick }) {
  const [level, setLevel] = useState(''), [q, setQ] = useState(''), box = useRef(), stick = useRef(true), w = q.trim().toLowerCase(), name = (key) => (key ? run.flow?.nodes.find((n) => n.id === nodeId(key))?.name || nodeId(key) : '流程');
  const list = (run.log || []).filter((l) => (!level || (level === 'warn' ? l.level === 'warn' || l.level === 'error' : l.level === 'error')) && (!w || has([l.text, name(l.node)], w)));
  // 停在最底時跟著新的一行往下；使用者往上翻就不要搶
  useEffect(() => { const el = box.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [list.length]);
  return html`<div class="fe-log"><header><${Seg} size="s" value=${level} options=${LEVELS} onChange=${setLevel} label="篩選" /><${Search} placeholder="找紀錄" value=${q} onInput=${setQ} /></header><div class="fe-log-l" ref=${box} role="log" aria-live="off" onScroll=${(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24; }}>${list.map((l, i) => html`<button type="button" key=${i} class=${cx('fe-ln', l.level && 'is-' + l.level)} onClick=${() => l.node && pick({ key: l.node, id: nodeId(l.node) })}><time>${clock(l.at)}</time><b>${name(l.node)}</b><span>${l.text}</span></button>`)}${!list.length && html`<p class="fe-none">${(run.log || []).length ? '沒有符合的紀錄。' : '還沒有紀錄。'}</p>`}</div></div>`;
}
function Detail({ run, at, onClose }) {
  const s = run.nodes?.[at], node = run.flow?.nodes.find((n) => n.id === nodeId(at)), def = nodeType(node?.type), [side, set] = useState('out'); if (!s) return null;
  const outs = typeof def?.outputs === 'function' ? def.outputs(node.params) : def?.outputs || [], names = Object.fromEntries(outs.map((o) => [o.id, o.name])), draft = s.output?.$draft;
  return html`<div class="fe-det"><header><b>${node?.name || at}</b><${Seg} size="s" value=${side} options=${[{ v: 'out', label: '輸出' }, { v: 'in', label: '輸入' }]} onChange=${set} label="看哪一邊" /><${IconBtn} n="x" size="s" label="關閉這一步的內容" onClick=${onClose} /></header><div>
    ${s.error && html`<p class="fe-is t-bad"><${Icon} n="circle-alert" /><span>${s.error.message}</span></p>`}${s.status !== 'done' && doing(node, s) && html`<p class="fe-hint">${doing(node, s)}</p>`}
    ${side === 'in' ? html`<${Json} value=${s.input} title="輸入" />` : draft ? html`<p class="fe-hint">這是試跑，沒有真的做。正式執行時會：</p><p class="fe-pre">${s.output.preview || '照設定執行'}</p>` : html`<${Json} value=${s.output} path=${node?.id} names=${names} title="輸出" />`}</div></div>`;
}

export function Console({ s, play, lift = 0 }) {
  const pane = usePane(), run = s.run.value, open = s.dock.value, rows = useRows(run), [tab, setTab] = useState('steps'), [at, setAt] = useState(null), [h, setH] = useState(() => settings.peek('flow.edit.dockH', 200)), grab = useRef(null), live = run && !ended(run), asks = run ? asksOf(run) : [], tall = Math.max(h, asks.length ? (pane.size === 'narrow' ? 340 : 280) : 0);
  const cap = () => Math.round((pane.height || innerHeight) * 0.62);
  useEffect(() => { setAt(null); }, [run?.id]); useOnScreen([open && live && run.id]);
  // 提示浮在控制台與畫布工具列上面，不會蓋到「同意」這些按鈕
  useEffect(() => { const el = document.querySelector('.sh') || document.documentElement; el.style.setProperty('--dock-h', `${lift + (open ? Math.min(tall, cap()) : 40)}px`); return () => el.style.removeProperty('--dock-h'); }, [open, tall, lift, pane.height]);
  const pick = (r) => { setAt(r.key); if (r.id !== TRIGGER && s.node(r.id)) s.show(r.id, { open: false }); };
  const size = (v) => { const x = Math.max(120, Math.min(cap(), v)); setH(x); return x; };
  const list = (e) => menu(e, s.runs.value.length ? s.runs.value.slice(0, 20).map((r) => ({ label: dayAt(r.startedAt), hint: `${stateInfo(r.status).name}${r.ms ? `・${fmtMs(r.ms)}` : ''}${r.mode === 'draft' ? '・試跑' : ''}`, icon: stateInfo(r.status).icon, checked: r.id === run?.id, run: () => { s.watch(r.id); s.dock.value = true; } })) : [{ label: '還沒有執行過', icon: 'history', run: () => {} }], { title: '看哪一次' });
  const ask = asks.length > 0 && html`<div class=${cx('fe-ask', asks.length === 1 && 'is-one')}>${asks.map((a) => html`<${Approve} key=${a.key} run=${run} item=${a} compact />`)}</div>`;
  const stop = () => { cancelRun(run.id); toast('已停止'); };
  return html`<section class=${cx('fe-dock', open && 'is-open')} style=${open ? { height: `min(${tall}px, calc(var(--pane-h, 100vh) * .62))` } : undefined} aria-label="執行控制台">
    ${open && html`<div class="fe-dock-s" role="separator" aria-orientation="horizontal" aria-label="調整控制台高度" tabindex="0" onKeyDown=${(e) => { const d = { ArrowUp: 24, ArrowDown: -24 }[e.key]; if (d) { e.preventDefault(); settings.set('flow.edit.dockH', size(h + d)); } }} onPointerDown=${(e) => { grab.current = { y: e.clientY, h }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove=${(e) => { if (grab.current) size(grab.current.h + grab.current.y - e.clientY); }} onPointerUp=${() => { grab.current = null; settings.set('flow.edit.dockH', h); }} onDblClick=${() => settings.set('flow.edit.dockH', size(200))} />`}
    <header class="fe-dock-h"><button type="button" class="fe-dock-t" aria-expanded=${open} onClick=${() => { s.dock.value = !open; if (!open && !run && s.runs.value[0]) s.watch(s.runs.value[0].id); }}><${Icon} n=${open ? 'chevron-down' : 'chevron-up'} /><b>執行紀錄</b></button>
      ${run ? html`<${Tag} s=${run.status} />${pane.size !== 'narrow' && html`<span class="fe-dock-i">${[run.mode === 'draft' ? '試跑' : START[run.source] || '', run.ms ? fmtMs(run.ms) : '', run.cost ? coinText(run.cost) : ''].filter(Boolean).join('・')}</span>`}` : html`<span class="fe-dock-i">${s.runs.value.length ? `上次 ${dayAt(s.runs.value[0].startedAt)}` : '還沒有執行過'}</span>`}<i class="fe-gap" />
      ${open && run && pane.size !== 'narrow' && html`<${Seg} size="s" value=${tab} options=${[{ v: 'steps', label: '步驟' }, { v: 'log', label: '紀錄', count: run.log?.length || undefined }]} onChange=${setTab} label="看什麼" />`}
      ${live && html`${run.status === 'paused' ? html`<${IconBtn} n="play" size="s" label="繼續" onClick=${() => resumeRun(run.id)} />` : html`<${IconBtn} n="pause" size="s" label="暫停" onClick=${() => { if (pauseRun(run.id) === false) toast('做完現在這一步就會停下來'); }} />`}<${IconBtn} n="square" size="s" label="停止" onClick=${stop} />`}
      ${run?.status === 'failed' && html`<${Btn} size="s" icon="stethoscope" onClick=${() => pane.go('#/flow/doctor/' + run.id)}>找原因</${Btn}>`}${run && !live && open && pane.size !== 'narrow' && html`<${IconBtn} n="external-link" size="s" label="打開完整的執行面板" onClick=${() => pane.go('#/flow/run/' + run.id)} />`}
      <${IconBtn} n="history" size="s" label="看別次執行" onClick=${list} /></header>
    ${open && html`<div class="fe-dock-b">${!run ? html`<div class="fe-dock-0"><p>執行一次，這裡會逐步顯示每一步做了什麼、花了多久。</p><div><${Btn} icon="eye" onClick=${() => play('draft')}>試跑一次</${Btn}><small>試跑不會動到任何資料</small></div></div>` : pane.size === 'narrow' ? html`<div class="fe-dock-m">${ask || html`<${Seg} block size="s" value=${tab} options=${[{ v: 'steps', label: '步驟' }, { v: 'log', label: '紀錄' }]} onChange=${setTab} label="看什麼" />${at ? html`<${Detail} run=${run} at=${at} onClose=${() => setAt(null)} />` : tab === 'steps' ? html`<${Bars} s=${s} run=${run} rows=${rows} at=${at} pick=${pick} />` : html`<${Lines} s=${s} run=${run} pick=${pick} />`}`}</div>`
        : html`<div class=${cx('fe-dock-2', (at || ask) && 'has-det')}>${tab === 'steps' ? html`<${Bars} s=${s} run=${run} rows=${rows} at=${at} pick=${pick} />` : html`<${Lines} s=${s} run=${run} pick=${pick} />`}${at && !asks.some((a) => a.key === at) ? html`<${Detail} key=${at} run=${run} at=${at} onClose=${() => setAt(null)} />` : ask}</div>`}</div>`}</section>`;
}

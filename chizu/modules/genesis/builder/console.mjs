// 設計和預覽下面那一條：現在有哪些問題，剛剛按了什麼、跑了哪幾步、改了什麼資料、花多久。兩邊看的是同一份。
import { html, useEffect, useMemo, useState } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { Icon, IconBtn, Seg, cx } from '../../../core/ui.mjs';
import { checkSpec, findNode, describeStep, compOf } from '../../../genesis/index.mjs';
import { Problems } from './code.mjs';
import { labelOf } from './state.mjs';

const ICON = { event: 'zap', step: 'circle-check', data: 'database', error: 'circle-alert', info: 'info' }, TOGETHER = 80, SAME_PRESS = 1000;
/** 一次觸發一組。資料的改動記在那一步之前（同一刻），排到那一步後面；不是步驟改的自己一組 */
export function runsOf(log) {
  const runs = [], by = new Map(); let loose = [];
  const alone = () => { for (const d of loose) runs.push({ id: d.id, title: d.text, node: d.node, at: d.at, end: d.at, list: [], data: true }); loose = []; };
  for (const x of log) {
    if (x.kind === 'data' && x.bind) { alone(); loose.push(x); alone(); continue; } if (x.kind === 'data') { loose.push(x); continue; } if (loose.length && x.at - loose[0].at > TOGETHER) alone(); let r = by.get(x.run);
    if (x.kind === 'event' && !r) { r = { id: x.id, title: x.text, fired: x.fired, node: x.node, action: x.action, heard: x.heard, at: x.at, end: x.at, list: [] }; runs.push(r); if (x.run) by.set(x.run, r); continue; }
    if (!r) r = runs.at(-1) || (runs.push({ id: 'r' + x.id, title: '應用自己做的', at: x.at, end: x.at, list: [] }), runs[0]); r.list.push(x); r.end = x.at; if (x.kind === 'error') r.bad = true; if (x.kind === 'step') { r.list.push(...loose); loose = []; }
  }
  alone(); return runs;
}
/** 事件的叫法和邏輯頁一樣：「新增作品・按下去時」，不是元件種類加英文 */
const titleOf = (x, spec) => { const n = x.fired && x.node && findNode(spec, x.node)?.node, e = n && compOf(n.type)?.events?.find((y) => y.id === x.fired); return e ? `${labelOf(n)}・${e.name}時` : x.title || x.text || ''; };
/** 條件只說成不成立；寫成一長串算式的不照抄出來 */
const stepText = (x, spec) => { if (x.step.do !== 'if') return describeStep({ ...(x.shown || x.step), if: undefined }, spec); const s = describeStep(x.step, spec); return `${/\w\(/.test(s) ? '看條件' : s}：${x.hit ? '成立' : '不成立'}`; };
const sayOf = (x, spec) => (x.step && x.kind === 'step' ? stepText(x, spec) : x.kind === 'event' ? titleOf(x, spec) : x.text || ''), long = (ms) => (ms < 1000 ? `${Math.round(ms)} 毫秒` : `${(ms / 1000).toFixed(1)} 秒`);

/** 剛剛發生的事，新的在上面；最後按的那一下引起的都先攤開。點一步就跳到寫它的那個元件；是流程就打開流程 */
export function Events({ ed, rt, onPick }) {
  const pane = usePane(), spec = ed.spec, log = rt?.log.value || [], runs = useMemo(() => runsOf(log).reverse().slice(0, 40), [log]), [flip, setFlip] = useState({});
  if (!runs.length) return html`<p class="gb-dim">按「試一下」，再按畫面上的東西：觸發了什麼、跑了哪幾步、改了什麼資料、花多久，都會寫在這裡。</p>`;
  // 共用動作和「資料改了的時候」寫在邏輯頁，其他的寫在元件上
  const jump = (x) => { const flow = x.step?.do === 'flow' && ed.app.flows?.[x.step.flow], action = x.step?.do === 'run' ? x.step.action : x.action; if (flow) pane.go('#/flow/edit/' + flow); else if (!action && x.node && (ed.tryOut(false), ed.reveal(x.node))) onPick?.('act'); else { ed.lookAt = { action, ...x.heard }; pane.go(`#/genesis/build/${ed.id}/logic`, { replace: true }); } };
  return html`<ol class="gb-runs">${runs.map((r) => { const open = r.list.length > 0 && (flip[r.id] ?? runs[0].at - r.at < SAME_PRESS), steps = r.list.filter((x) => x.kind === 'step').length; return html`<li key=${r.id} class=${cx(r.bad && 'is-bad')}>
    <button type="button" class="gb-run" aria-expanded=${r.list.length ? open : undefined} onClick=${() => (r.list.length ? setFlip({ ...flip, [r.id]: !open }) : jump(r))}><${Icon} n=${r.bad ? 'circle-alert' : r.data ? 'database' : 'zap'} /><b>${titleOf(r, spec)}</b><small>${[steps && `${steps} 步`, r.list.length > 0 && long(r.end - r.at)].filter(Boolean).join('・')}</small>${r.list.length > 0 && html`<${Icon} n=${open ? 'chevron-up' : 'chevron-down'} />`}</button>
    ${open && html`<ol>${r.list.map((x) => html`<li key=${x.id} class=${'k-' + x.kind}><button type="button" onClick=${() => jump({ ...x, node: x.node || r.node })}><${Icon} n=${ICON[x.kind] || 'info'} /><span>${sayOf(x, spec)}</span>${x.kind === 'step' && html`<small>${long(x.ms || 0)}</small>`}</button></li>`)}</ol>`}</li>`; })}</ol>`;
}

/** rt 是正在跑的那一份（試一下、預覽）；first 是一開始看哪一頁 */
export function Console({ ed, rt, first = 'bad', onPick }) {
  const spec = ed.spec, trying = ed.trying.value, [open, setOpen] = useState(false), [tab, setTab] = useState(first), rules = useMemo(() => checkSpec(spec), [spec]);
  const errors = [ed.rt.current, rt].flatMap((x) => x?.log.value || []).filter((x) => x.kind === 'error').slice(-20), seen = new Set(rules.map((r) => r.node + r.text)), l = [...rules, ...errors.filter((x) => !seen.has(x.node + x.text) && (!x.node || findNode(spec, x.node)) && seen.add(x.node + x.text)).map((x) => ({ level: 'error', text: x.text, node: x.node }))], bad = l.filter((x) => x.level === 'error').length, log = rt?.log.value || [], done = log.filter((x) => x.kind === 'event').length, last = log.findLast?.((x) => x.kind === 'event') || log.at(-1), edit = ed.past.value.at(-1);
  useEffect(() => { if (trying) { setTab('log'); setOpen(true); } }, [trying]);
  const now = trying || first === 'log' ? (last ? `剛剛：${sayOf(last, spec)}` : '按按看，這裡會寫出每一步') : edit ? `剛剛：${edit.label}` : '改了就會自動存';
  return html`<section class=${cx('gb-con', open && 'is-open')}><button type="button" class="gb-con-h" aria-expanded=${open} onClick=${() => setOpen(!open)}><${Icon} n=${bad ? 'circle-alert' : l.length ? 'triangle-alert' : 'circle-check'} class=${bad ? 'is-bad' : ''} /><span>${bad ? `${bad} 個錯誤` : l.length ? `${l.length} 個提醒` : '沒有問題'}</span><small>${now}</small><${Icon} n=${open ? 'chevron-down' : 'chevron-up'} /></button>
    ${open && html`<div class="gb-con-t"><${Seg} size="s" value=${tab} label="看哪一種" options=${[{ v: 'bad', label: l.length ? `問題 ${l.length}` : '問題' }, { v: 'log', label: done ? `事件 ${done}` : '事件' }]} onChange=${setTab} /><span class="sp" />${tab === 'log' && log.length > 0 && html`<${IconBtn} n="eraser" size="s" label="清掉紀錄" onClick=${() => { rt.log.value = []; }} />`}</div>
      <div class="gb-con-v">${tab === 'log' ? html`<${Events} ed=${ed} rt=${rt} onPick=${onPick} />` : l.length ? html`<${Problems} ed=${ed} list=${l} onPick=${() => onPick?.('content')} />` : html`<p class="gb-dim">寫錯的算式、找不到的頁面、少填的欄位會列在這裡。</p>`}</div>`}</section>`;
}

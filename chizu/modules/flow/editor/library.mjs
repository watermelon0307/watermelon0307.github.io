// UI-005 步驟庫：分類、搜尋、最近用過。點一下就加，桌面也可以拖到畫布上。
import { html, useState, useRef, useMemo } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { modules, isOn } from '../../../core/registry.mjs';
import { Icon, Search, cx, popover, sheet } from '../../../core/ui.mjs';
import { phone } from '../../../shell/state.mjs';
import { nodeList, nodeType, GROUPS, triggerList } from '../../../flow/index.mjs';

const RECENT = 'flow.recent', TOOLS = { id: 'tools', name: '芝芝的工具', tone: 'cocoa', icon: 'wrench', desc: '其他功能做得到的事' }, OUT = { id: 'out', name: '已連接的服務', tone: 'sea', icon: 'plug', desc: '外部的資料夾與服務' };
export const noteUsed = (type) => settings.set(RECENT, (l = []) => [type, ...(l || []).filter((x) => x !== type)].slice(0, 8));
const kind = (d) => (d.service ? 'out' : d.tool ? 'tools' : d.group), toneOf = (d) => GROUPS.find((g) => g.id === d.group)?.tone || 'gray', ORDER = ['data', 'ai', 'action', 'logic', 'approval', 'error', 'code', 'out', 'tools'];
const score = (d, s) => { const n = d.name.toLowerCase(); return n === s ? 5 : n.startsWith(s) ? 4 : n.includes(s) ? 3 : d.desc?.toLowerCase().includes(s) ? 2 : `${d.keywords || ''} ${d.type}`.toLowerCase().includes(s) ? 1 : 0; };
const from = (d) => (d.service ? d.desc.split('：')[0] : d.tool ? modules.get(d.module)?.name || '' : '');

export function Library({ onPick, onDrag, auto, inLoop }) {
  const [q, set] = useState(''), [open, setOpen] = useState(() => new Set(['data'])), list = useMemo(() => nodeList({ withTools: true }).filter((d) => !d.hidden && !(d.tool && d.module && !isOn(d.module)) && !(inLoop && d.container)), [inLoop]), s = q.trim().toLowerCase(), recent = (settings.get(RECENT, []) || []).map(nodeType).filter((d) => d && list.includes(d)).slice(0, 5);
  const hits = s ? list.map((d) => [score(d, s) - (d.tool ? .5 : 0), d]).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 40).map((x) => x[1]) : null, pick = (d) => { noteUsed(d.type); onPick(d.type); };
  const row = (d, small) => html`<button type="button" key=${d.type} class=${'fe-li t-' + toneOf(d)} title=${d.desc} onClick=${() => pick(d)} onPointerDown=${onDrag ? (e) => onDrag(e, d) : undefined}><span class="nc-ic"><${Icon} n=${d.icon} /></span><span><b>${d.name}</b>${!small && html`<small>${from(d) || d.desc}</small>`}</span></button>`;
  return html`<div class="fe-lib"><${Search} value=${q} onInput=${set} auto=${auto} placeholder="找步驟" onEnter=${() => hits?.[0] && pick(hits[0])} /><div class="fe-lib-l cz-scroll">
    ${hits ? (hits.length ? hits.map((d) => row(d)) : html`<p class="cz-none">沒有叫這個的步驟。換個說法，例如「通知」「寄信」。</p>`) : html`${recent.length > 0 && html`<section class="is-recent"><h3>最近用過</h3>${recent.map((d) => row(d, true))}</section>`}
      ${ORDER.map((id) => { const g = id === 'out' ? OUT : id === 'tools' ? TOOLS : GROUPS.find((x) => x.id === id), l = list.filter((d) => kind(d) === id), on = open.has(id); if (!l.length) return null; const flip = () => { const n = new Set(open); if (on) n.delete(id); else n.add(id); setOpen(n); }; return html`<section key=${id}><button type="button" class=${cx('fe-lg', 't-' + g.tone, on && 'is-on')} aria-expanded=${on} onClick=${flip}><${Icon} n=${g.icon} /><b>${g.name}</b><small>${l.length}</small><${Icon} n="caret-right" /></button>${on && l.map((d) => row(d))}</section>`; })}`}</div></div>`;
}
/** 在某個地方挑一個步驟：桌面是小面板，手機從下面拉上來 */
export function pickNode(at, { inLoop } = {}) {
  const view = ({ close }) => html`<${Library} auto=${!phone.peek()} inLoop=${inLoop} onPick=${(t) => close(t)} />`;
  return phone.peek() ? sheet(view, { title: '加步驟', size: 'l', cls: 'fe-libs' }).done : popover(at?.x !== undefined && !at.tagName ? { getBoundingClientRect: () => ({ left: at.x, right: at.x, top: at.y, bottom: at.y, width: 0, height: 0, x: at.x, y: at.y }) } : at, view, { width: 324, cls: 'fe-libs' }).done;
}
// 觸發方式：分成時間、手動、芝芝裡的事、外面的事
const BY = [['時間', /^(once|repeat|schedule|calendar)/], ['自己按', /^(manual|voice|hotkey|button|share)/], ['芝芝裡發生的事', /^(note|task|event|habit|focus|project|collection|data|inbox|file|goal|journal|app|flow|tag)/], ['外面來的', /.*/]];
export function TriggerList({ value, onPick }) {
  const [q, set] = useState(''), s = q.trim().toLowerCase(), left = triggerList().filter((d) => !d.hidden && (!s || score(d, s) > 0)), used = new Set();
  return html`<div class="fe-lib"><${Search} value=${q} onInput=${set} placeholder="什麼時候開始" /><div class="fe-lib-l cz-scroll">${BY.map(([name, re]) => { const l = left.filter((d) => !used.has(d.type) && re.test(d.type)); l.forEach((d) => used.add(d.type)); return l.length ? html`<section key=${name}><h3>${name}</h3>${l.map((d) => html`<button type="button" key=${d.type} class=${cx('fe-li t-cheese', d.type === value && 'is-on')} onClick=${() => onPick(d.type)}><span class="nc-ic"><${Icon} n=${d.icon} /></span><span><b>${d.name}</b>${d.desc && html`<small>${d.desc}</small>`}</span>${d.type === value && html`<${Icon} n="check" />`}</button>`)}</section>` : null; })}${!left.length && html`<p class="cz-none">沒有這種觸發方式。</p>`}</div></div>`;
}
export const pickTrigger = (at, value) => { const view = ({ close }) => html`<${TriggerList} value=${value} onPick=${(t) => close(t)} />`; return phone.peek() ? sheet(view, { title: '什麼時候開始', size: 'l', cls: 'fe-libs' }).done : popover(at, view, { width: 324, cls: 'fe-libs' }).done; };
/** 從步驟庫拖到畫布：滑鼠才有，手指按住是捲動 */
export function useLibDrag(onDrop) {
  const [ghost, set] = useState(null), g = useRef(null), last = useRef(onDrop); last.current = onDrop;
  const begin = (e, d) => { if (e.pointerType !== 'mouse' || e.button) return; const s = (g.current = { x: e.clientX, y: e.clientY, on: false });
    const move = (ev) => { if (!s.on && Math.hypot(ev.clientX - s.x, ev.clientY - s.y) < 6) return; s.on = true; set({ d, x: ev.clientX, y: ev.clientY }); }, end = (ev) => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('keydown', esc, true); set(null); if (s.on) { addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true), 50); if (ev && !s.off) last.current(d, ev.clientX, ev.clientY); } }, stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); }, esc = (ev) => { if (ev.key === 'Escape') { s.off = true; ev.stopPropagation(); end(); } };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('keydown', esc, true); };
  return [begin, ghost && html`<div class=${'fe-ghost t-' + toneOf(ghost.d)} style=${{ transform: `translate(${ghost.x}px, ${ghost.y}px)` }}><span class="nc-ic"><${Icon} n=${ghost.d.icon} /></span><b>${ghost.d.name}</b></div>`];
}

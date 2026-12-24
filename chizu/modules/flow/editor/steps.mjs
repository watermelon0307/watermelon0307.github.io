// 步驟清單：由上到下一張一張，手機預設看這個。分支縮進去寫明走哪一條，迴圈包住裡面的步驟；不用拖也能加、搬、接。
import { html } from '../../../core/lib.mjs';
import { Icon, usePress, cx } from '../../../core/ui.mjs';
import { order, edgesOf, portsOf, isContainer, TRIGGER } from '../../../flow/index.mjs';
import { NodeCard } from '../node-card.mjs';
import { nodeInfo } from './words.mjs';

function Row({ doc, id, states, onOpen, onMenu, tag }) {
  const f = doc.flow.value, n = id === TRIGGER ? TRIGGER : f.nodes.find((x) => x.id === id), press = usePress((e) => onMenu(e, id), () => onOpen(id)), issue = doc.issues.value.filter((x) => x.node === id).sort((a) => (a.level === 'error' ? -1 : 1))[0], s = states?.[id];
  return html`${tag && html`<p class="fe-from">${tag}</p>`}<${NodeCard} as="button" flow=${f} node=${n} state=${s} selected=${doc.sel.value.includes(id)} issue=${s && s.status !== 'idle' ? null : issue} class=${doc.fresh.value.has(id) && 'is-new'} ...${press} />`;
}
export function Steps({ doc, states, onOpen, onMenu, onAdd }) {
  const f = doc.flow.value, edges = edgesOf(f), names = (id) => (id === TRIGGER ? '' : f.nodes.find((x) => x.id === id)?.name);
  // 從哪裡接過來：直接接在上一張後面就不用寫
  const tagOf = (id, prev) => { const ins = edges.filter((e) => e.to === id && e.port !== 'body'); if (ins.length === 1 && ins[0].from === prev && ins[0].port === 'out') return ''; if (!ins.length) return ''; if (ins[0].from === TRIGGER) return prev === TRIGGER ? '' : '一開始就同時做'; const plainIns = ins.filter((e) => e.port === 'out'); if (plainIns.length === ins.length) return `接在${ins.map((e) => `「${names(e.from)}」`).join('')}後面`; return ins.map((e) => { const n = f.nodes.find((x) => x.id === e.from), p = e.port === 'error' ? '出錯' : portsOf(n).find((x) => x.id === e.port)?.label; return p ? `「${names(e.from)}」${p}時` : `接在「${names(e.from)}」後面`; }).join('、'); };
  const list = (parent) => { const ids = order(f, parent); return html`${ids.map((id, i) => { const n = f.nodes.find((x) => x.id === id), prev = i ? ids[i - 1] : parent || TRIGGER, last = i === ids.length - 1, outs = portsOf(n), open = outs.filter((p) => p.label && !edges.some((e) => e.from === id && e.port === p.id));
    return html`<li key=${id} class=${cx(isContainer(n) && 'is-loop t-' + nodeInfo(f, n).tone)}><${Row} doc=${doc} id=${id} states=${states} onOpen=${onOpen} onMenu=${onMenu} tag=${tagOf(id, prev)} />
      ${isContainer(n) && html`<ol>${list(id)}</ol>`}
      ${open.length > 0 ? html`<div class="fe-outs">${open.map((p) => html`<button type="button" key=${p.id} onClick=${(e) => onAdd(e.currentTarget, { after: id, port: p.id })}><${Icon} n="plus" />${p.label}時</button>`)}</div>` : !last && html`<${Add} onClick=${(e) => { const next = edges.find((x) => x.from === id && x.to === ids[i + 1]); onAdd(e.currentTarget, next ? { after: id, port: next.port, before: ids[i + 1] } : { after: id, port: outs[0].id, insert: false }); }} label=${`在「${n.name}」後面加步驟`} />`}</li>`; })}
    ${(parent || ids.length > 0) && !(ids.length && portsOf(f.nodes.find((x) => x.id === ids.at(-1))).some((p) => p.label)) && html`<li class="fe-end"><button type="button" onClick=${(e) => onAdd(e.currentTarget, ids.length ? { after: ids.at(-1), port: portsOf(f.nodes.find((x) => x.id === ids.at(-1)))[0].id } : { parent })}><${Icon} n="plus" />${parent ? '放進迴圈' : '加步驟'}</button></li>`}`; };
  return html`<div class="fe-steps cz-scroll"><ol><li><${Row} doc=${doc} id=${TRIGGER} states=${states} onOpen=${onOpen} onMenu=${onMenu} />${f.nodes.length ? html`<${Add} label="在最前面加步驟" onClick=${(e) => onAdd(e.currentTarget, { after: TRIGGER })} />` : html`<li class="fe-end"><button type="button" onClick=${(e) => onAdd(e.currentTarget, { after: TRIGGER })}><${Icon} n="plus" />加第一個步驟</button></li>`}</li>${list(null)}</ol></div>`;
}
const Add = ({ onClick, label }) => html`<button type="button" class="fe-gap" aria-label=${label} onClick=${onClick}><i><${Icon} n="plus" /></i></button>`;

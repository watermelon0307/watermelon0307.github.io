// 步驟檢視：由上到下的清單，分支用縮排和小標籤。手機預設用它，鍵盤與螢幕閱讀器也用它，所有編輯都做得到。
import { html, useRef, useEffect, useMemo } from '../../../core/lib.mjs';
import { Icon, IconBtn, cx } from '../../../core/ui.mjs';
import { TRIGGER, edgesOf, downstream, portsOf, isContainer, order, parseDep, depStr } from '../../../flow/index.mjs';
import { NodeCard, nodeInfo } from '../node-card.mjs';
import { hasError, mainPort } from './doc.mjs';
import { pickStep } from './library.mjs';
import { stepMenu } from './canvas.mjs';

/** 把流程圖攤成一棵樹：[{ node } | { fork, lanes:[{ label, port, items }], together }]。分開的路在會合的那一步之前收起來 */
export function outline(flow, home = null) {
  const here = flow.nodes.filter((n) => (n.parent || null) === home), byId = new Map(here.map((n) => [n.id, n])), done = new Set(), seq = [...order(flow, home)];
  const next = (id, port) => here.filter((n) => (id === null ? !n.dependsOn.length : n.dependsOn.some((d) => { const p = parseDep(d); return p.id === id && (port === undefined || p.port === port || (p.port === 'out' && port === mainPort(byId.get(id)))); }))).map((n) => n.id), reach = (l) => { const s = new Set(l); for (const x of l) for (const y of downstream(flow, x)) if (byId.has(y)) s.add(y); return s; };
  function walk(starts, allow, from) {
    const items = []; let heads = starts.filter((x) => allow.has(x) && !done.has(x)), prev = from;
    for (let guard = 0; heads.length && guard < 400; guard++) {
      if (heads.length > 1) {                                                        // 同時往下走的好幾條路
        const { lanes, rest } = split(heads.map((h) => ({ starts: [h] })), allow, prev); items.push({ together: true, from: prev, lanes }); heads = rest; prev = null; continue;
      }
      const n = byId.get(heads[0]); done.add(n.id); items.push({ node: n, prev }); const outs = portsOf(n).filter((p) => p.id !== 'error'); prev = { id: n.id, port: outs[0].id };
      if (hasError(n)) { const main = reach(outs.flatMap((p) => next(n.id, p.id))), own = next(n.id, 'error').filter((x) => !main.has(x)), side = new Set([...reach(own)].filter((x) => !main.has(x) && allow.has(x))); items.push({ fork: n.id, side: true, lanes: [{ port: 'error', label: '出錯時', joins: join(n.id, 'error', side), items: walk(own, side, { id: n.id, port: 'error' }) }] }); }
      if (outs.length > 1) { const { lanes, rest } = split(outs.map((p) => ({ port: p.id, label: p.label || '接著', starts: next(n.id, p.id) })), allow, prev); items.push({ fork: n.id, lanes }); heads = rest; prev = null; } else heads = next(n.id, outs[0].id).filter((x) => allow.has(x) && !done.has(x));
    }
    return items;
  }
  // 這條路接到後面才會合的那一步：畫面上寫「接到「…」」，不要讓人以為沒接
  const join = (id, port, mine) => { const to = next(id, port).find((x) => !mine.has(x)); return to ? { id: to, name: byId.get(to).name } : null; };
  function split(lanes, allow, from) {
    const seen = new Map(); lanes.forEach((l, i) => { for (const x of reach(l.starts)) if (allow.has(x)) seen.set(x, [...(seen.get(x) || []), i]); });
    const shared = new Set([...seen].filter(([, l]) => l.length > 1).map(([x]) => x)), out = lanes.map((l, i) => ({ port: l.port, label: l.label, head: l.starts[0], joins: l.port && l.starts.length ? join(from.id, l.port, new Set(l.starts.filter((x) => !shared.has(x)))) : null, items: walk(l.starts.filter((x) => !shared.has(x)), new Set([...seen].filter(([x, w]) => w.length === 1 && w[0] === i).map(([x]) => x)), l.port ? { id: from.id, port: l.port } : from) }));
    return { lanes: out, rest: seq.filter((x) => shared.has(x) && !done.has(x) && !byId.get(x).dependsOn.some((d) => shared.has(parseDep(d).id))) };
  }
  const items = walk(next(null), new Set(byId.keys()), home ? { id: home, port: 'body' } : { id: TRIGGER, port: 'out' });
  for (const id of seq) if (!done.has(id)) { done.add(id); items.push({ node: byId.get(id), prev: null }); }                     // 繞成一圈的也要看得到，才修得了
  return items;
}
/** 和前一步對調：兩步之間只有一條線時才行 */
export function canSwap(flow, id) { const n = flow.nodes.find((x) => x.id === id); if (!n || n.dependsOn.length !== 1) return null; const p = parseDep(n.dependsOn[0]).id, prev = flow.nodes.find((x) => x.id === p); return prev && portsOf(prev).length === 1 && portsOf(n).length === 1 && flow.nodes.filter((x) => x.dependsOn.some((d) => parseDep(d).id === p)).length === 1 ? p : null; }
export function swapUp(flow, id) {
  const p = canSwap(flow, id); if (!p) return flow; const n = flow.nodes.find((x) => x.id === id), prev = flow.nodes.find((x) => x.id === p), was = depStr(id, mainPort(n)), now = depStr(p, mainPort(prev));
  return { ...flow, nodes: flow.nodes.map((x) => (x.id === id ? { ...x, dependsOn: prev.dependsOn } : x.id === p ? { ...x, dependsOn: [was] } : x.dependsOn.some((d) => parseDep(d).id === id) ? { ...x, dependsOn: x.dependsOn.map((d) => (parseDep(d).id === id ? (parseDep(d).port === 'error' ? depStr(p, 'error') : now) : d)) } : x)) };
}

const Plus = ({ s, where, label = '在這裡加一步', text }) => html`<div class=${cx('fe-sp-p', text && 'is-text')}><button type="button" aria-label=${label} title=${label} onClick=${(e) => pickStep(e.currentTarget, s, where)}><${Icon} n="plus" />${text && html`<span>${text}</span>`}</button></div>`;
export function Steps({ s }) {
  const flow = s.flow.value, items = useMemo(() => outline(flow), [flow.nodes]), states = s.states.value, issues = s.issueOf.value, sel = s.sel.value, box = useRef(), edges = useMemo(() => edgesOf(flow), [flow.nodes]);
  useEffect(() => { const look = (id) => setTimeout(() => box.current?.querySelector(`[data-step="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60); s.looks.add(look); return () => s.looks.delete(look); }, [s]);
  // 方向鍵上下走，Enter 打開，Delete 刪除
  const key = (e) => { const at = e.target.closest?.('[data-step]'); if (!at || e.target !== at.querySelector('.nc,.fe-sp-lh')) return; const all = [...box.current.querySelectorAll('.fe-sp-n')], i = all.indexOf(e.target), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); all[i + d]?.focus(); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); s.remove([at.dataset.step]); all[i - 1]?.focus(); } };
  const card = (n) => { const id = n === TRIGGER ? TRIGGER : n.id; return html`<div class="fe-sp-c" data-step=${id}><${NodeCard} as="button" class="fe-sp-n" flow=${flow} node=${n} state=${states[id]} issue=${issues.get(id)} selected=${sel.includes(id)} onClick=${() => s.show(id)} /><${IconBtn} n="ellipsis" label=${`「${nodeInfo(flow, n).name}」的更多動作`} onClick=${(e) => stepMenu(e, s, id)} /></div>`; };
  const edgeTo = (prev, id) => prev && edges.find((e) => e.to === id && e.from === prev.id && e.port === prev.port);
  const list = (l, end) => html`<ol class="fe-sp-l">${l.map((x, i) => {
    if (x.node) { const e = edgeTo(x.prev, x.node.id), where = e ? { edge: e } : { before: x.node.id }, inside = isContainer(x.node) ? outline(flow, x.node.id) : null; return html`<li key=${x.node.id}><${Plus} s=${s} where=${where} label=${`在「${x.node.name}」前面加一步`} />${card(x.node)}${inside && html`<div class="fe-sp-loop">${inside.length ? list(inside, { parent: x.node.id }) : html`<${Plus} s=${s} where=${{ parent: x.node.id }} text="加每一筆要做的事" />`}</div>`}</li>`; }
    return html`<li key=${'f' + (x.fork || i)} class="fe-sp-f">${x.together && html`<span class="fe-sp-h"><${Icon} n="split" />同時進行</span>`}<div class="fe-sp-ls">${x.lanes.map((lane, j) => html`<section key=${lane.port || j} class=${cx('fe-sp-lane', lane.port === 'error' && 'is-err')}>${lane.label && html`<span class="fe-sp-h">${lane.label}</span>`}${lane.items.length ? list(lane.items, { after: lastOf(lane.items) || lane.head, insert: false }) : html`${lane.joins && html`<p class="fe-sp-j"><${Icon} n="corner-down-right" />接到「${lane.joins.name}」</p>`}<${Plus} s=${s} where=${lane.joins ? { edge: edges.find((e) => e.from === x.fork && e.port === lane.port && e.to === lane.joins.id) || {} } : { after: x.fork, port: lane.port, insert: false }} text="加一步" label=${`在「${lane.label}」加一步`} />`}</section>`)}</div></li>`;
  })}${end && l.length > 0 && html`<li class="fe-sp-e"><${Plus} s=${s} where=${end} label="在這條路的最後加一步" /></li>`}</ol>`;
  const last = lastOf(items);
  return html`<div class="fe-steps" ref=${box} onKeyDown=${key} role="region" aria-label="步驟">${card(TRIGGER)}${items.length ? list(items) : null}<${Plus} s=${s} where=${items.length ? (last ? { after: last, insert: false } : {}) : { after: TRIGGER }} text=${items.length ? '加一步' : '加第一步'} /></div>`;
}
const lastOf = (items) => { const x = items.at(-1); return x?.node ? x.node.id : null; };

// 節點的樣子（FLOW.md 第 5 節）：編輯器、執行面板、模板預覽、AI 生成頁都用這一份。
//   <NodeCard flow node state compact/>   node 是節點或 'trigger'；state 是狀態字串，或執行紀錄裡那一步的 { status, error, ms }
//   <MiniFlow flow states width height/>  唯讀的小流程圖。給 height 就是縮圖（只畫圖示）；不給就是看得到字的預覽，橫的放不下會自動改成直的
//     reveal：新出現的節點依順序淡入（AI 一邊想一邊長出來）；onPick(id)：節點可以按；selected：選到哪一個；dir：'x' | 'y' 指定方向
//   statesOf(run)                         一次執行 → { 節點代號: { status, ms, error, rounds } }，迴圈裡跑很多次的會合成一個
import { html, useRef, useLayoutEffect, useMemo } from '../../core/lib.mjs';
import { Icon, cx, useSize, loadCSS } from '../../core/ui.mjs';
import { order, edgesOf, nodeType } from '../../flow/index.mjs';
import { nodeInfo } from './editor/words.mjs';

loadCSS(new URL('./node-card.css', import.meta.url).href);

export const NODE_STATES = {
  running: { icon: 'loader', text: '執行中', tone: 'info' }, retrying: { icon: 'rotate-cw', text: '重試中', tone: 'warn' }, waiting: { icon: 'hourglass', text: '等待中', tone: 'warn' }, approval: { icon: 'shield-check', text: '等你確認', tone: 'cocoa' },
  done: { icon: 'circle-check', text: '完成', tone: 'ok' }, skipped: { icon: 'circle-slash', text: '略過', tone: 'gray' }, failed: { icon: 'circle-alert', text: '失敗', tone: 'bad' }, unknown: { icon: 'circle-question-mark', text: '不確定有沒有完成', tone: 'warn' }
};
const WEIGHT = ['idle', 'skipped', 'done', 'waiting', 'retrying', 'running', 'approval', 'unknown', 'failed'];

// 迴圈裡的步驟在紀錄裡是 loop1[0].summary、loop1[1].summary…，畫面上只有一個節點：狀態看最要緊的那一次，時間加總
export function statesOf(run) {
  const out = {};
  for (const [key, s] of Object.entries(run?.nodes || {})) {
    const id = key.slice(key.lastIndexOf('.') + 1), old = out[id];
    if (!old) { out[id] = { ...s, key, rounds: 1 }; continue; }
    const live = WEIGHT.indexOf(s.status) >= WEIGHT.indexOf(old.status); out[id] = { ...(live ? { ...s, key } : old), rounds: old.rounds + 1, ms: (old.ms || 0) + (s.ms || 0) || undefined };
  }
  return out;
}

export function NodeCard({ flow, node, state, compact, selected, issue, class: c, children, as: T = 'div', ...p }) {
  const i = nodeInfo(flow, node), s = typeof state === 'string' ? { status: state } : state, st = NODE_STATES[s?.status], off = node?.off;
  const bad = s?.status === 'failed' && s.error?.message, sub = bad || issue?.text || (off ? '已停用' : i.sum);
  return html`<${T} class=${cx('nc t-' + i.tone, compact && 'is-compact', selected && 'is-sel', off && 'is-off', st && 's-' + s.status, (issue?.level === 'error' || !i.def) && !st && 'is-bad', c)} type=${T === 'button' ? 'button' : undefined} ...${p}>
    <span class="nc-ic"><${Icon} n=${i.icon} /></span>
    <span class="nc-b"><b>${i.name}</b>${!compact && sub && html`<small>${sub}</small>`}</span>
    ${st ? html`<span class=${'nc-st t-' + st.tone} key=${s.status} title=${st.text}><${Icon} n=${st.icon} /><span class="sr">${st.text}</span></span>` : issue ? html`<span class=${'nc-st t-' + (issue.level === 'error' ? 'bad' : 'warn')} title=${issue.text}><${Icon} n="circle-alert" /><span class="sr">${issue.level === 'error' ? '要處理' : '提醒'}：${issue.text}</span></span>` : null}
    ${children}</${T}>`;
}

// ---------- 小流程圖的排法：一層一層往前，迴圈包住裡面的步驟 ----------
const SIZES = {
  icon: { w: 36, h: 36, main: 26, cross: 10, pad: 8, top: 8 },
  x: { w: 196, h: 56, main: 40, cross: 14, pad: 14, top: 40 },
  y: { w: 224, h: 56, main: 30, cross: 12, pad: 12, top: 38 }
};
function arrange(flow, size, vertical) {
  const { w, h, main, cross, pad, top } = size, at = new Map(), loops = new Set(flow.nodes.filter((n) => nodeType(n.type)?.container || flow.nodes.some((k) => k.parent === n.id)).map((n) => n.id));
  const long = (b) => (vertical ? b.h : b.w), wide = (b) => (vertical ? b.w : b.h);
  // 排好一層裡面的東西，回傳大小；座標先相對這一層的左上角
  const place = (parent) => {
    const list = flow.nodes.filter((n) => (n.parent || null) === parent), rank = new Map(), depth = new Map(), cols = [], start = parent ? 0 : 1;
    for (const id of order(flow, parent)) { const n = list.find((x) => x.id === id), ds = n.dependsOn.map((d) => depth.get(d.split(':')[0])).filter((v) => v !== undefined), k = ds.length ? Math.max(...ds) + 1 : start; depth.set(id, k); (cols[k] ||= []).push(id); }
    if (!parent) { cols[0] = ['trigger']; rank.set('trigger', 0); }
    const boxes = new Map([...cols.flat()].filter(Boolean).map((id) => [id, loops.has(id) ? place(id) : { w, h, kids: null }]));
    cols.forEach((col, k) => { if (!k) { col.forEach((id, i) => rank.set(id, i - (col.length - 1) / 2)); return; } const key = (id) => { const ds = list.find((n) => n.id === id).dependsOn.map((d) => rank.get(d.split(':')[0])).filter((v) => v !== undefined); return ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : 0; }; col.sort((a, b) => key(a) - key(b)); col.forEach((id, i) => rank.set(id, i - (col.length - 1) / 2)); });
    const spans = cols.map((col) => col.reduce((s, id) => s + wide(boxes.get(id)) + cross, -cross)), W = Math.max(...spans, vertical ? w : h), rel = []; let m = 0;
    cols.forEach((col, k) => { let c = (W - spans[k]) / 2; const L = Math.max(...col.map((id) => long(boxes.get(id)))); for (const id of col) { const b = boxes.get(id), o = m + (vertical ? 0 : (L - long(b)) / 2); rel.push({ id, b, x: vertical ? c : o, y: vertical ? o : c }); c += wide(b) + cross; } m += L + main; });
    m -= main; const inner = vertical ? { w: W, h: m } : { w: m, h: W };
    return parent ? { w: Math.max(w, inner.w) + pad * 2, h: Math.max(h, inner.h) + top + pad, kids: rel, dx: pad + Math.max(0, w - inner.w) / 2, dy: top } : { ...inner, kids: rel, dx: 0, dy: 0 };
  };
  const all = place(null), spread = (b, x, y) => { for (const r of b.kids) { const px = x + b.dx + r.x, py = y + b.dy + r.y; at.set(r.id, { x: px, y: py, w: r.b.w, h: r.b.h, loop: !!r.b.kids }); if (r.b.kids) spread(r.b, px, py); } };
  spread(all, 0, 0); return { at, w: all.w, h: all.h };
}
const wire = (a, b, vertical) => { if (vertical) { const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y, d = Math.max(10, (y2 - y1) / 2); return `M${x1} ${y1}C${x1} ${y1 + d} ${x2} ${y2 - d} ${x2} ${y2}`; } const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, d = Math.max(10, (x2 - x1) / 2); return `M${x1} ${y1}C${x1 + d} ${y1} ${x2 - d} ${y2} ${x2} ${y2}`; };
const widest = (flow) => { let best = 1; for (const p of [null, ...new Set(flow.nodes.map((n) => n.parent).filter(Boolean))]) { const depth = new Map(), n = {}; for (const id of order(flow, p)) { const ds = flow.nodes.find((x) => x.id === id).dependsOn.map((d) => depth.get(d.split(':')[0])).filter((v) => v !== undefined), k = ds.length ? Math.max(...ds) + 1 : 0; depth.set(id, k); n[k] = (n[k] || 0) + 1; } best = Math.max(best, ...Object.values(n)); } return best; };

export function MiniFlow({ flow, states, width, height, reveal, selected, onPick, dir, class: c }) {
  const box = useRef(), size = useSize(box), W = width || size.w, seen = useRef(new Set());
  const plan = useMemo(() => {
    if (!flow?.nodes || !W) return null;
    if (height) { const p = arrange(flow, SIZES.icon, false), k = Math.min(1, (W - 24) / p.w, (height - 24) / p.h); return { ...p, k: Math.max(k, .5), icon: true }; }
    const x = dir === 'y' ? null : arrange(flow, SIZES.x, false); if (x && (dir === 'x' || x.w * .78 <= W)) return { ...x, k: Math.min(1, W / x.w) };
    const n = widest(flow), inLoop = flow.nodes.some((v) => v.parent) ? SIZES.y.pad * 2 : 0, w = Math.max(116, Math.min(SIZES.y.w, Math.floor((W - inLoop - (n - 1) * SIZES.y.cross) / n))), y = arrange(flow, { ...SIZES.y, w }, true);
    return { ...y, k: Math.min(1, W / y.w), vertical: true };
  }, [flow, W, height, dir]);
  const fresh = plan ? [...plan.at.keys()].filter((id) => !seen.current.has(id)) : [];
  useLayoutEffect(() => { for (const id of fresh) seen.current.add(id); });
  const st = useMemo(() => (states ? statesOf({ nodes: states }) : null), [states]);
  const delay = (id) => (reveal && fresh.includes(id) ? { animationDelay: fresh.indexOf(id) * 90 + 'ms' } : null), isNew = (id) => reveal && fresh.includes(id);
  const names = plan && [...plan.at.keys()].filter((id) => id !== 'trigger').map((id) => flow.nodes.find((n) => n.id === id)?.name).filter(Boolean);
  const wide = plan ? plan.w * plan.k : 0, tall = plan ? plan.h * plan.k : 0, cut = plan?.icon && wide > W - 12;
  return html`<div ref=${box} class=${cx('mf', plan?.icon && 'is-icon', cut && 'is-cut', plan?.vertical && 'is-y', c)} style=${{ height: height ? height + 'px' : plan ? tall + 'px' : undefined }} role=${onPick ? 'group' : 'img'} aria-label=${plan ? `流程圖：${nodeInfo(flow, 'trigger').sum}開始，共 ${names.length} 步${names.length ? '：' + names.slice(0, 12).join('、') : ''}` : '流程圖'}>
    ${plan && html`<div class="mf-in" style=${{ width: plan.w + 'px', height: plan.h + 'px', left: (cut ? 12 : Math.max(0, (W - wide) / 2)) + 'px', top: (height ? (height - tall) / 2 : 0) + 'px', transform: plan.k < 1 ? `scale(${plan.k})` : undefined }}>
      ${[...plan.at].filter(([, b]) => b.loop).map(([id, b]) => { const n = flow.nodes.find((x) => x.id === id), i = nodeInfo(flow, n), s = st?.[id]?.status; return html`<div key=${id} class=${cx('mf-loop t-' + i.tone, s && 's-' + s, isNew(id) && 'is-new', selected === id && 'is-sel')} style=${{ left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', ...delay(id) }} onClick=${onPick ? () => onPick(id) : undefined}>${!plan.icon && html`<span><${Icon} n=${i.icon} /><b>${i.name}</b><small>${i.sum}</small></span>`}</div>`; })}
      <svg class="mf-wires" width=${plan.w} height=${plan.h} viewBox=${`0 0 ${plan.w} ${plan.h}`} aria-hidden="true">${edgesOf(flow).filter((e) => e.port !== 'body' && plan.at.has(e.from) && plan.at.has(e.to)).map((e) => html`<path key=${e.id} class=${cx(st?.[e.to] && st[e.to].status !== 'idle' && st[e.to].status !== 'skipped' && 'is-hot', isNew(e.to) && 'is-new')} style=${delay(e.to)} d=${wire(plan.at.get(e.from), plan.at.get(e.to), plan.vertical)} />`)}</svg>
      ${[...plan.at].filter(([, b]) => !b.loop).map(([id, b]) => { const node = id === 'trigger' ? 'trigger' : flow.nodes.find((x) => x.id === id), pos = { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', ...delay(id) }; if (!node) return null;
        if (!plan.icon) return html`<${NodeCard} key=${id} as=${onPick ? 'button' : 'div'} flow=${flow} node=${node} state=${st?.[id]} selected=${selected === id} class=${isNew(id) && 'is-new'} style=${pos} onClick=${onPick ? () => onPick(id) : undefined} />`;
        const i = nodeInfo(flow, node); return html`<span key=${id} class=${cx('mf-dot t-' + i.tone, st?.[id] && 's-' + st[id].status, node.off && 'is-off', isNew(id) && 'is-new')} style=${pos} title=${i.name}><${Icon} n=${i.icon} /></span>`; })}
    </div>`}</div>`;
}

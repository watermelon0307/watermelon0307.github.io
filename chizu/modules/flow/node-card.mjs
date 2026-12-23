// 節點的樣子（FLOW.md 第 5 節）：編輯器、執行面板、模板預覽、AI 生成頁都用這一份。
//   <NodeCard flow node state compact/>   node 是節點或 'trigger'；state 是狀態字串，或執行紀錄裡那一步的 { status, error, ms }
//   <MiniFlow flow states width height/>  唯讀的小流程圖。給 height 就是縮圖（只畫圖示）；不給就是看得到字的預覽，橫的放不下會自動改成直的
//     reveal：新出現的節點依順序淡入（AI 一邊想一邊長出來）；onPick(id)：節點可以按；selected：選到哪一個；dir：'x' | 'y' 指定方向
//   statesOf(run)                         一次執行 → { 節點代號: { status, ms, error, rounds } }，迴圈裡跑很多次的會合成一個
import { html, useRef, useLayoutEffect, useMemo } from '../../core/lib.mjs';
import { Icon, cx, useSize, loadCSS } from '../../core/ui.mjs';
import { arrange, edgesOf, stateInfo } from '../../flow/index.mjs';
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
    if (!old || (old.status === 'idle' && old.key === id && key !== id)) { out[id] = { ...s, key, rounds: 1 }; continue; }
    const live = WEIGHT.indexOf(s.status) >= WEIGHT.indexOf(old.status); out[id] = { ...(live ? { ...s, key } : old), rounds: old.rounds + 1, ms: (old.ms || 0) + (s.ms || 0) || undefined };
  }
  return out;
}

// info 是算好的 nodeInfo（畫布上一次畫兩百個時省下重算），不給就自己算
export function NodeCard({ flow, node, state, compact, selected, issue, info, class: c, children, as: T = 'div', ...p }) {
  const i = info || nodeInfo(flow, node), s = typeof state === 'string' ? { status: state } : state, st = NODE_STATES[s?.status], off = node?.off;
  const bad = s?.status === 'failed' && s.error?.message, sub = bad || issue?.text || (off ? '已停用' : i.sum), wrong = !st && (issue?.level === 'error' || !i.def);
  return html`<${T} class=${cx('nc t-' + i.tone, compact && 'is-compact', selected && 'is-sel', off && 'is-off', st && 's-' + s.status, wrong && 'is-bad', c)} type=${T === 'button' ? 'button' : undefined} ...${p}>
    <span class="nc-ic"><${Icon} n=${i.icon} /></span>
    <span class="nc-b"><b>${i.name}</b>${!compact && sub && html`<small>${sub}</small>`}</span>
    ${st ? html`<span class=${'nc-st t-' + st.tone} key=${s.status} title=${st.text}><${Icon} n=${st.icon} /><span class="sr">${st.text}</span></span>` : issue ? html`<span class=${'nc-st t-' + (issue.level === 'error' ? 'bad' : 'warn')} title=${issue.text}><${Icon} n="circle-alert" /><span class="sr">${issue.level === 'error' ? '要處理' : '提醒'}</span></span>` : null}
    ${children}</${T}>`;
}

// ---------- 小流程圖 ----------
const ICONS = { w: 36, h: 36, gapX: 26, gapY: 10, pad: { x: 8, top: 8, bottom: 8 } }, ACROSS = { w: 196, h: 56, gapX: 40, gapY: 14, pad: { x: 14, top: 38, bottom: 14 } }, DOWN = { w: 224, h: 56, gapX: 28, gapY: 12, pad: { x: 12, top: 38, bottom: 12 }, vertical: true };
const wire = (a, b, down) => { if (down) { const x1 = a.x + a.axis, y1 = a.y + a.h, x2 = b.x + b.axis, y2 = b.y, d = Math.max(10, (y2 - y1) / 2); return `M${x1} ${y1}C${x1} ${y1 + d} ${x2} ${y2 - d} ${x2} ${y2}`; } const x1 = a.x + a.w, y1 = a.y + a.axis, x2 = b.x, y2 = b.y + b.axis, d = Math.max(10, (x2 - x1) / 2); return `M${x1} ${y1}C${x1 + d} ${y1} ${x2 - d} ${y2} ${x2} ${y2}`; };
function planFor(flow, W, height, dir) {
  if (height) { const p = arrange(flow, ICONS), k = Math.min(1, (W - 24) / p.w, (height - 24) / p.h); return { ...p, k: Math.max(k, 0.5), icon: true }; }
  if (dir !== 'y') { const p = arrange(flow, ACROSS); if (dir === 'x' || p.w * 0.78 <= W) return { ...p, k: Math.min(1, W / p.w) }; }
  let p = arrange(flow, DOWN); if (p.w > W) p = arrange(flow, { ...DOWN, w: Math.max(112, Math.floor((DOWN.w * W) / p.w) - 6) });
  return { ...p, k: Math.min(1, W / p.w), vertical: true };
}
export function MiniFlow({ flow, states, width, height, reveal, selected, onPick, dir, class: c }) {
  const box = useRef(), size = useSize(box), W = width || size.w, seen = useRef(new Set());
  const plan = useMemo(() => (flow?.nodes && W ? planFor(flow, W, height, dir) : null), [flow, W, height, dir]);
  const fresh = plan ? [...plan.at.keys()].filter((id) => !seen.current.has(id)) : [];
  useLayoutEffect(() => { for (const id of fresh) seen.current.add(id); });
  const st = useMemo(() => (states ? statesOf({ nodes: states }) : null), [states]), of = (id) => (id === 'trigger' ? 'trigger' : flow.nodes.find((n) => n.id === id));
  const isNew = (id) => !!reveal && fresh.includes(id), late = (id) => (isNew(id) ? { animationDelay: fresh.indexOf(id) * 90 + 'ms' } : null), at = (b, id) => ({ left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', ...late(id) });
  const wide = plan ? plan.w * plan.k : 0, tall = plan ? plan.h * plan.k : 0, cut = plan?.icon && wide > W - 12, went = (id) => st?.[id] && !['idle', 'skipped'].includes(st[id].status);
  const say = () => { const names = [...plan.at.keys()].slice(1).map((id) => of(id)?.name).filter(Boolean); return `流程圖：${nodeInfo(flow, 'trigger').sum}開始，共 ${names.length} 步${names.length ? '：' + names.slice(0, 12).join('、') : ''}`; };
  const loop = ([id, b]) => { const n = of(id), i = nodeInfo(flow, n); return html`<div key=${id} class=${cx('mf-loop t-' + i.tone, st?.[id] && 's-' + st[id].status, isNew(id) && 'is-new', selected === id && 'is-sel')} style=${at(b, id)}>${!plan.icon && html`<${onPick ? 'button' : 'span'} type=${onPick ? 'button' : undefined} onClick=${onPick ? () => onPick(id) : undefined}><${Icon} n=${i.icon} /><b>${i.name}</b><small>${i.sum}</small></${onPick ? 'button' : 'span'}>`}</div>`; };
  const step = ([id, b]) => {
    const n = of(id); if (!n) return null;
    if (!plan.icon) return html`<${NodeCard} key=${id} as=${onPick ? 'button' : 'div'} flow=${flow} node=${n} state=${st?.[id]} selected=${selected === id} class=${cx(isNew(id) && 'is-new', b.w < 176 && 'is-tight')} style=${at(b, id)} onClick=${onPick ? () => onPick(id) : undefined} />`;
    const i = nodeInfo(flow, n); return html`<span key=${id} class=${cx('mf-dot t-' + i.tone, st?.[id] && 's-' + st[id].status, n.off && 'is-off', isNew(id) && 'is-new')} style=${at(b, id)} title=${i.name}><${Icon} n=${i.icon} /></span>`;
  };
  return html`<div ref=${box} class=${cx('mf', plan?.icon && 'is-icon', cut && 'is-cut', c)} style=${{ height: height ? height + 'px' : plan ? tall + 'px' : undefined }} role=${onPick ? 'group' : 'img'} aria-label=${plan ? say() : '流程圖'}>
    ${plan && html`<div class="mf-in" style=${{ width: plan.w + 'px', height: plan.h + 'px', left: (cut ? 12 : Math.max(0, (W - wide) / 2)) + 'px', top: (height ? (height - tall) / 2 : 0) + 'px', transform: plan.k < 1 ? `scale(${plan.k})` : undefined }}>
      ${[...plan.at].filter(([, b]) => b.loop).map(loop)}
      <svg class="mf-wires" width=${plan.w} height=${plan.h} viewBox=${`0 0 ${plan.w} ${plan.h}`} aria-hidden="true">${edgesOf(flow).filter((e) => e.port !== 'body' && plan.at.has(e.from) && plan.at.has(e.to)).map((e) => html`<path key=${e.id} class=${cx(went(e.to) && 'is-hot', isNew(e.to) && 'is-new')} style=${late(e.to)} d=${wire(plan.at.get(e.from), plan.at.get(e.to), plan.vertical)} />`)}</svg>
      ${[...plan.at].filter(([, b]) => !b.loop).map(step)}
    </div>`}</div>`;
}
export { nodeInfo, stateInfo };

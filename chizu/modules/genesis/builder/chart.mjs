// 步驟的另一種看法：流程圖。和清單是同一份資料，條件往兩邊分，迴圈有一條線繞回去，點一個節點就打開那一步的設定。
//   flowOf(steps, spec, 開頭的名字) → { nodes:[{ id, path, kind, text, icon, group }], edges:[{ from, to, port, label, back? }] }（純資料，排版交給 graph 的 layered）
//   <${StepChart} ed steps at name onChange />
import { html, useMemo, useRef, useEffect } from '../../../core/lib.mjs';
import { Icon, cx, sheet, useSize } from '../../../core/ui.mjs';
import { stepOf, describeStep, list } from '../../../genesis/index.mjs';
import { layered } from '../../../graph/layout.mjs';
import { roundPath } from '../../../graph/layered-route.mjs';
import { AddStep, StepAt } from './steps.mjs';

const FORK = new Set(['if', 'switch', 'confirm', 'try']), LOOP = new Set(['each', 'repeat']), END = new Set(['stop', 'fail']);
export function flowOf(steps, spec, start = '開始') {
  const nodes = [{ id: 'start', kind: 'start', text: start, icon: 'play' }], edges = [];
  const link = (ends, to, back) => ends.forEach((e) => edges.push({ ...e, to, ...(back ? { back: true, label: e.label || '下一輪' } : null) }));
  const run = (l, path, ends) => list(l).reduce((e, s, i) => step(s, [...path, i], e), ends);
  // ends 是「還沒接到下一步」的線頭；分岔會留下好幾條，遇到下一步才合起來
  function step(s, path, ends) {
    const id = path.join('.'), d = stepOf(s.do), out = (port = 0, label = '') => [{ from: id, port, label }], way = (key, port, label) => run(s[key], [...path, key], out(port, label));
    nodes.push({ id, path, kind: FORK.has(s.do) ? 'fork' : LOOP.has(s.do) ? 'loop' : 'step', text: d ? describeStep(s, spec) : `不認得的步驟「${s.do}」`, icon: d?.icon || 'circle-alert', group: d?.group, off: !!s.off, only: s.if !== undefined && s.do !== 'if' }); link(ends, id);
    if (s.off) return out(); if (END.has(s.do)) return [];
    if (LOOP.has(s.do)) { if (list(s.steps).length) link(run(s.steps, [...path, 'steps'], out(0, s.do === 'each' ? '每一筆' : '每一次')), id, true); return out(1, '做完了'); }
    if (s.do === 'if') return [...way('then', 0, '是'), ...way('else', 1, '否')];
    if (s.do === 'try') return [...way('steps', 0, '試試看'), ...way('catch', 1, '出錯')];
    if (s.do === 'switch') return [...list(s.cases).flatMap((c, k) => run(c.do, [...path, 'cases', k, 'do'], out(k, String(c.is ?? '') || '空的'))), ...way('else', list(s.cases).length, '都不是')];
    if (s.do === 'confirm') { link(list(s.else).length ? way('else', 1, '取消') : [], 'end'); return out(0, list(s.else).length ? '確定' : ''); }
    return out();
  }
  link(run(steps, [], [{ from: 'start', port: 0, label: '' }]), 'end'); nodes.push({ id: 'end', kind: 'end', text: '結束' }); return { nodes, edges };
}

const SIZE = [[196, 52], [152, 56]], PILL = { start: 34, end: 30 };
/** 排好位置。寬的節點擺不下就換窄的。線頭從同一個出口離開會疊在一起，所以分岔的節點要告訴排版引擎是第幾個出口 */
export const fitChart = (flow, room) => { const r = layChart(flow, room < 480); return room < 480 || r.w <= room ? r : layChart(flow, true); };
export function layChart(flow, narrow) {
  const [w, h] = SIZE[+!!narrow], wide = (n) => (n.kind === 'end' ? 64 : Math.min(w, 44 + n.text.length * 14)), box = flow.nodes.map((n) => ({ id: n.id, start: n.kind === 'start', w: PILL[n.kind] ? wide(n) : w, h: PILL[n.kind] || h }));
  const r = layered(box, flow.edges.map((e) => ({ from: e.from, to: e.to, fromPort: e.port, label: e.label })), { dir: 'TB', route: 'ortho', gapLayer: 44, gapNode: narrow ? 20 : 28 }), pad = 12, at = new Map(r.nodes.map((n) => [n.id, n]));
  return { w: r.bounds.w + pad * 2, h: r.bounds.h + pad * 2, pad, nodes: flow.nodes.map((n) => ({ ...n, box: at.get(n.id) })), edges: r.edges.map((e) => ({ ...e, ...flow.edges[e.index], points: e.points, mark: tagAt(e.points) })) };
}
// 「是／否」貼著分岔那一頭，比放在線的正中間好認
const tagAt = (p) => { const [a, b, c] = p; if (!b) return a; const y = Math.min(b.y, a.y + 20), side = c && Math.abs(c.x - b.x) > 24 ? Math.sign(c.x - b.x) : 0; return side ? { x: b.x + side * Math.min(30, Math.abs(c.x - b.x)), y: b.y } : { x: a.x, y: Math.max(y, a.y + 14) }; };

export function StepChart({ ed, steps, at, name, onChange }) {
  const wrap = useRef(), size = useSize(wrap), room = Math.round(size.w / 40) * 40 || 360, l = list(steps), flow = useMemo(() => fitChart(flowOf(l, ed.spec, name), room), [steps, ed.spec, name, room]), roomy = size.w >= flow.w;
  // 圖比畫面寬時，一開始讓「開始」在中間
  useEffect(() => { const el = wrap.current, s = flow.nodes[0].box; if (el && !roomy && s) el.scrollLeft = s.cx + flow.pad - el.clientWidth / 2; }, [flow.w, roomy]);
  const open = (n) => sheet(({ close }) => html`<${StepAt} ed=${ed} steps=${l} path=${n.path} at=${at} onChange=${onChange} close=${close} />`, { title: '這一步', size: 'm' });
  if (!l.length) return html`<div class="gb-chart is-none" ref=${wrap}><${AddStep} text="加第一步" onAdd=${(s) => onChange([s])} /></div>`;
  return html`<div class="gb-chart" ref=${wrap}><div class="gb-chart-in" style=${{ width: flow.w + 'px', height: flow.h + 'px' }}>
    <svg width=${flow.w} height=${flow.h} aria-hidden="true"><g transform=${`translate(${flow.pad} ${flow.pad})`}>${flow.edges.map((e, i) => { const z = e.points.at(-1); return html`<g key=${i} class=${cx(e.back && 'is-back')}><path d=${roundPath(e.points, 8)} /><path class="tip" d=${`M${z.x - 4} ${z.y - 7}L${z.x} ${z.y - 1}L${z.x + 4} ${z.y - 7}`} /></g>`; })}</g></svg>
    ${flow.edges.filter((e) => e.label).map((e, i) => html`<span key=${'t' + i} class="gb-chart-t" style=${{ left: e.mark.x + flow.pad + 'px', top: e.mark.y + flow.pad + 'px' }}>${e.label}</span>`)}
    ${flow.nodes.map((n) => { const style = { left: n.box.x + flow.pad + 'px', top: n.box.y + flow.pad + 'px', width: n.box.w + 'px', height: n.box.h + 'px' }; return n.path ? html`<button type="button" key=${n.id} class=${cx('gb-fn', 'is-' + n.kind, 'k-' + (n.group || 'x'), n.off && 'is-off')} style=${style} title=${n.text} onClick=${() => open(n)}><${Icon} n=${n.icon} /><span><b>${n.text}</b>${n.only && html`<small>符合條件才做</small>`}</span></button>` : html`<span key=${n.id} class=${cx('gb-fn is-end', 'is-' + n.kind)} style=${style}>${n.icon && html`<${Icon} n=${n.icon} />`}${n.text}</span>`; })}
  </div></div>`;
}

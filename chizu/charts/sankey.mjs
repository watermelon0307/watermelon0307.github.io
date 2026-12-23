// 桑基圖：一筆量從哪裡來、分到哪裡去（收入花到哪、時間分給誰）。帶子越粗，量越大。
import { html, useMemo } from '../core/lib.mjs';
import { Frame, memo, useSlots, fontSize } from './frame.mjs';
import { sankeyGraph, sankeyLayout } from './sankey-layout.mjs';
import { makeFormat, percent } from './format.mjs';
import { f2, clamp } from './scale.mjs';
import { T } from './axis.mjs';
import { fitText } from './measure.mjs';

const NODE = 10, FEW = 8;

const ribbon = (l) => { const x0 = l.from.x + l.from.w, x1 = l.to.x, m = (x0 + x1) / 2, q = (x, y) => f2(x) + ',' + f2(y); return `M${q(x0, l.y0)}C${q(m, l.y0)} ${q(m, l.y1)} ${q(x1, l.y1)}V${f2(l.y1 + l.h)}C${q(m, l.y1 + l.h)} ${q(m, l.y0 + l.h)} ${q(x0, l.y0 + l.h)}Z`; };

/** 帶子在 x 這個位置的上緣高度（和 ribbon 畫的是同一條曲線） */
export function ribbonTop(l, x) {
  const x0 = l.from.x + l.from.w, w = l.to.x - x0, u = clamp((x - x0) / (w || 1), 0, 1);
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const t = (lo + hi) / 2; if (1.5 * t - 1.5 * t * t + t ** 3 < u) lo = t; else hi = t; }
  return l.y0 + (l.y1 - l.y0) * (3 * lo * lo - 2 * lo ** 3);
}

// 只有一欄上色：分得最細的那一欄帶顏色，其他欄是灰的，帶子跟著有顏色的那一端，畫面才不會變成彩虹
function mainColumn(cols) { return cols.reduce((a, c) => (c.length <= FEW && c.length > a.length ? c : a), cols.find((c) => c.length <= FEW) || []); }

const linkId = (l) => 'l:' + l.from.id + '\u0001' + l.to.id;

function draw(ctx, g, p, fmt) {
  const { W, H, fs, phone, theme } = ctx, last = g.cols.length - 1, wide = (c) => Math.max(0, ...c.map((n) => Math.max(ctx.width(n.name), ctx.width(fmt.short(n.value), fs, 500)))), cap = W * (phone ? 0.24 : 0.22);
  const left = Math.ceil(Math.min(cap, wide(g.cols[0]))) + 8, right = Math.ceil(Math.min(cap, wide(g.cols[last]))) + 8, inner = W - left - right, lh = fs + 3;
  const lay = sankeyLayout(g, { W: inner, H: H - 4, nodeW: NODE, pad: Math.max(14, lh) });
  lay.nodes.forEach((n) => { n.x += left; n.y += 2; });
  lay.links.forEach((l) => { l.y0 += 2; l.y1 += 2; });
  const tint = (n) => (n.color || n.slot >= 0 ? ctx.color(n) : theme.mute), colored = (n) => !!n.color || n.slot >= 0, hue = (l) => (l.color ? ctx.color(l) : tint(colored(l.from) ? l.from : colored(l.to) ? l.to : l.from));
  const at = new Map([...lay.nodes.map((n) => [n.id, n]), ...lay.links.map((l) => [linkId(l), l])]), step = last ? (inner - NODE) / last : inner;
  // 名稱：頭尾兩欄寫在外側，中間的寫在右邊；同一欄太擠時留大的
  const names = lay.cols.flatMap((c, ci) => { const taken = []; return [...c].sort((a, b) => b.value - a.value).map((n) => {
    const room = ci === 0 ? left - 8 : ci === last ? right - 8 : step * 0.62, name = fitText(n.name, room, ctx.width), value = fmt.short(n.value), both = n.h >= lh * 1.5 && ctx.width(value, fs, 500) <= room, h = both ? lh * 2 : lh, mid = n.y + n.h / 2, y0 = clamp(mid - h / 2, 0, H - h);
    if (!name || taken.some((t) => y0 < t[1] - 3 && y0 + h > t[0] + 3)) return null;
    taken.push([y0, y0 + h]);
    return { n, name, value: both ? value : '', x: ci === 0 ? n.x - 8 : n.x + NODE + 8, a: ci === 0 ? 'end' : 'start', y: y0 + fs - 0.5 };
  }).filter(Boolean); });
  const list = (links, side) => [...links].sort((a, b) => b.value - a.value).slice(0, 5).map((l) => ({ color: hue(l), name: `${side === 'to' ? '到' : '來自'} ${l[side].name}`, value: fmt.value(l.value) }));
  return {
    keys: lay.nodes.map((n) => n.id), first: lay.nodes[0]?.id,
    move(id, dir) {
      const n = at.get(id);
      if (!n?.out) return lay.nodes[0].id;
      if (dir === 'up' || dir === 'down') { const c = [...lay.cols[n.col]].sort((a, b) => a.y - b.y), i = c.indexOf(n) + (dir === 'down' ? 1 : -1); return (c[i] || n).id; }
      const next = [...(dir === 'right' ? n.out : n.in)].sort((a, b) => b.value - a.value)[0];
      return next ? (dir === 'right' ? next.to : next.from).id : id;
    },
    hit(x, y) {
      const n = lay.nodes.find((d) => x >= d.x - 8 && x <= d.x + NODE + 8 && y >= d.y - 3 && y <= d.y + d.h + 3) || names.find((d) => (d.a === 'end' ? x <= d.x : x >= d.x && x <= d.x + ctx.width(d.name)) && y >= d.y - fs - 2 && y <= d.y + (d.value ? lh : 0) + 5)?.n;
      if (n) return n.id;
      let best = null, near = 7;
      for (const l of lay.links) { if (x < l.from.x + NODE || x > l.to.x) continue; const top = ribbonTop(l, x), far = y < top ? top - y : y > top + l.h ? y - top - l.h : 0; if (far < near) { near = far; best = l; } }
      return best && linkId(best);
    },
    svg: html`<g class="cht-fade">${lay.links.map((l) => html`<path key=${linkId(l)} d=${ribbon(l)} fill=${hue(l)} fill-opacity=${theme.tone === 'dark' ? 0.36 : 0.3} />`)}</g>
      <g>${lay.nodes.map((n, i) => html`<rect key=${n.id} class="cht-fade" x=${f2(n.x)} y=${f2(n.y)} width=${NODE} height=${f2(n.h)} rx=${Math.min(3, n.h / 2)} fill=${ctx.fill(tint(n), i)} />`)}</g>
      <g>${names.map((d) => html`<g key=${d.n.id}><${T} x=${d.x} y=${d.y} a=${d.a} c="name">${d.name}<//>${d.value && html`<${T} x=${d.x} y=${d.y + lh} a=${d.a} c="n">${d.value}<//>`}</g>`)}</g>`,
    focus(id) {
      const d = at.get(id);
      if (!d) return null;
      if (d.out) {
        const rows = [...(d.in.length ? list(d.in, 'from') : []), ...(d.out.length ? list(d.out, 'to') : [])], more = d.in.length + d.out.length - rows.length, lost = d.in.length && d.out.length ? d.in.reduce((s, l) => s + l.value, 0) - d.out.reduce((s, l) => s + l.value, 0) : 0, note = [more > 0 ? `還有 ${more} 條在表格裡` : '', Math.abs(lost) > d.value * 0.001 ? `進出差 ${fmt.value(Math.abs(lost))}` : ''].filter(Boolean).join('；');
        return { x: d.x + NODE / 2, y: Math.max(d.y, 0), below: d.h + 10, title: `${d.name}　${fmt.value(d.value)}`, rows, note, text: `${d.name} ${fmt.value(d.value)}：${rows.map((r) => `${r.name} ${r.value}`).join('、')}`, datum: { kind: 'node', id: d.id, name: d.name, value: d.value, in: d.in.map((l) => ({ from: l.from.id, value: l.value })), out: d.out.map((l) => ({ to: l.to.id, value: l.value })) },
          under: html`${[...d.in, ...d.out].map((l) => html`<path key=${linkId(l)} d=${ribbon(l)} fill=${hue(l)} fill-opacity=".5" />`)}`,
          over: html`<rect x=${f2(d.x)} y=${f2(d.y)} width=${NODE} height=${f2(d.h)} rx=${Math.min(3, d.h / 2)} fill=${tint(d)} /><rect class="cht-pick" x=${f2(d.x - 1)} y=${f2(d.y - 1)} width=${NODE + 2} height=${f2(d.h + 2)} rx="4" />` };
      }
      const x = (d.from.x + NODE + d.to.x) / 2, part = percent(d.value / d.from.value, 0);
      return { x, y: ribbonTop(d, x), below: d.h + 10, title: `${d.from.name} → ${d.to.name}`, rows: [{ color: hue(d), name: `占「${d.from.name}」的 ${part}`, value: fmt.value(d.value) }], text: `${d.from.name} 到 ${d.to.name}：${fmt.value(d.value)}，占 ${part}`, datum: { kind: 'link', from: d.from.id, to: d.to.id, value: d.value, rows: d.raws }, under: html`<path d=${ribbon(d)} fill=${hue(d)} fill-opacity=".6" />` };
    }
  };
}

/** 桑基圖。用法見 index.mjs。 */
export const Sankey = memo((p) => {
  const slotOf = useSlots(), fmt = useMemo(() => makeFormat(p.format, p.unit), [p.format, p.unit]), links = p.links || p.data;
  const g = useMemo(() => {
    const graph = sankeyGraph(links, p.nodes), main = mainColumn(graph.cols), own = new Map(slotOf(main).map((n) => [n.id, n.slot]));
    graph.nodes.forEach((n) => { n.slot = own.has(n.id) ? own.get(n.id) : -1; });
    return graph;
  }, [links, p.nodes]);
  const most = Math.max(1, ...g.cols.map((c) => c.length)), fs = fontSize(p.textSize), loop = g.loops.length ? `「${g.loops[0].from.name} → ${g.loops[0].to.name}」${g.loops.length > 1 ? `等 ${g.loops.length} 條` : ''}又繞回前面，沒有畫，列在表格裡` : '', bad = g.bad ? `有 ${g.bad} 筆少了起點、終點或數字，沒有畫進來` : '', all = [...g.links, ...g.loops];
  return html`<${Frame} p=${p} kind="sankey" name="流向圖" empty=${!g.links.length} height=${(W) => clamp(most * fs * 3.3, W < 480 ? 240 : 220, 640)} note=${[loop, bad].filter(Boolean).join('；')}
    draw=${(ctx) => draw(ctx, g, p, fmt)} table=${() => ({ head: ['從', '到', '數字', '占來源'], rows: all.map((l) => [l.from.name, l.to.name, fmt.value(l.value), l.from.value ? percent(l.value / l.from.value, 0) : '—']), raw: all.map((l) => [l.from.name, l.to.name, l.value, l.from.value ? l.value / l.from.value : '']) })}
    summary=${g.links.length ? `${g.nodes.length} 個項目、${g.links.length} 條流向，從${g.cols[0].slice(0, 3).map((n) => n.name).join('、')}到${g.cols[g.cols.length - 1].slice(0, 3).map((n) => n.name).join('、')}` : '沒有資料'} />`;
});

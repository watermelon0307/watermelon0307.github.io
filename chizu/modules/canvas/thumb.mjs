// 縮圖：把文件畫成一小張 SVG，顏色用主題變數，換外觀、日夜都跟著變。畫布本體不用打開。
import { html, useMemo } from '../../core/lib.mjs';
import { Img, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { shapeCommands, toPath, textBox, LANE_HEAD } from '../../canvas/shapes.mjs';
import { pathCommands } from '../../canvas/bezier.mjs';
import { inkPath, brushOf } from '../../canvas/ink.mjs';
import { routeEdge, labelPoint } from '../../canvas/edges.mjs';
import { PathText, traceLine, tracePoly, edgeParts, edgeWidth, dashOf } from '../../canvas/paint.mjs';
import { laneOpts } from '../../canvas/types.mjs';
import { cssColor } from '../../canvas/theme.mjs';
import { wrapText, fitFontSize } from '../../canvas/text.mjs';
import { emWidth } from './diagram/place.mjs';
import { boundsOf, DEVICES } from './make.mjs';
import { spriteUse } from './glyph.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const MAX = 420, em = (s) => emWidth(s);
const inkFor = (fill) => { const m = /^([a-z]+)-soft$/.exec(fill || ''); return m ? `var(--${m[1]}-ink)` : fill === 'accent' ? 'var(--accent-ink)' : 'var(--ink)'; };

// 小到看不清楚的字畫成一條一條的灰線，比一團糊掉的字好看
function words(text, box, size, { color, align = 'center', valign = 'middle', k, bold, wrap = true, max = 6 }) {
  if (!text || size * k < 1.6) return null;
  const lines = (wrap ? wrapText(text, Math.max(1, box.w / size), em) : text.split('\n')).slice(0, max), lead = size * 1.4, y0 = valign === 'middle' ? box.y + (box.h - lines.length * lead) / 2 : box.y, x = align === 'center' ? box.x + box.w / 2 : align === 'right' ? box.x + box.w : box.x;
  const small = size * k < 4.6;
  return lines.map((line, i) => { if (!line.trim()) return null; const y = y0 + lead * (i + 0.5); if (!small) return html`<text key=${i} x=${x} y=${y} font-size=${size} fill=${color} text-anchor=${align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start'} dominant-baseline="central" font-weight=${bold ? 600 : undefined}>${line}</text>`; const w = Math.min(box.w, em(line) * size), h = size * 0.42; return html`<rect key=${i} x=${align === 'center' ? x - w / 2 : align === 'right' ? x - w : x} y=${y - h / 2} width=${w} height=${h} rx=${h / 2} fill=${color} opacity=".42" />`; });
}

// 圖片剪成的形狀、裁切和黑白，縮圖也要看得出來
const CUT = { round: 'border-radius:10%', ellipse: 'border-radius:50%', pill: 'border-radius:999px', diamond: 'clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)', hexagon: 'clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)', star: 'clip-path:polygon(50% 0,62% 36%,100% 36%,69% 58%,81% 95%,50% 73%,19% 95%,31% 58%,0 36%,38% 36%)' };
const cut = (n) => `width:100%;height:100%;overflow:hidden;position:relative;background:var(--surface-2);${CUT[n.data.mask] || 'border-radius:6px'}`;
const part = (n) => { const c = n.data.crop, on = c && c.w > 0 && c.h > 0; return `object-fit:fill;${on ? `position:absolute;width:${100 / c.w}%;height:${100 / c.h}%;left:${(-c.x / c.w) * 100}%;top:${(-c.y / c.h) * 100}%;max-width:none;` : ''}${n.data.gray ? 'filter:grayscale(1)' : ''}`; };
const DRAW = {
  text: (n, k) => words(n.data.text, { x: 0, y: 0, w: n.w, h: n.h }, n.style.fontSize || 16, { color: cssColor(n.style.color, 'var(--ink)'), align: n.style.align || 'left', valign: 'top', k, bold: n.style.bold, wrap: !n.data.autoW, max: 12 }),
  sticky: (n, k) => { const fill = n.style.fill || 'cheese-soft', size = n.style.fontSize || fitFontSize(n.data.text || '', n.w - 28, n.h - 28, em); return html`<rect width=${n.w} height=${n.h} rx="4" fill=${cssColor(fill)} stroke="var(--line-2)" />${words(n.data.text, { x: 14, y: 14, w: n.w - 28, h: n.h - 28 }, size, { color: cssColor(n.style.color, inkFor(fill)), align: 'left', valign: 'top', k })}`; },
  shape: (n, k) => {
    const name = n.data.shape || 'rect', opts = laneOpts(n), cmds = shapeCommands(name, n.w, n.h, opts), fill = n.style.fill || 'surface', sw = n.style.strokeWidth ?? 1.5, stroke = cssColor(n.style.stroke, 'var(--ink-3)'), color = cssColor(n.style.color, inkFor(fill)), size = n.style.fontSize || 14;
    const body = html`<path d=${toPath(cmds.outline)} fill=${cssColor(fill, 'var(--surface)')} stroke=${sw ? stroke : 'none'} stroke-width=${Math.max(sw, sw ? 0.7 / k : 0)} stroke-dasharray=${n.style.dash ? '7 5' : undefined} stroke-linejoin="round" />${cmds.detail && html`<path d=${toPath(cmds.detail)} fill="none" stroke=${stroke} stroke-width=${Math.max(sw, 0.7 / k)} />`}`;
    if (name === 'lane') { const names = String(n.data.text || '').split('\n').filter(Boolean), row = n.data.dir === 'row', step = (row ? n.h : n.w) / Math.max(1, names.length); return html`${body}${names.map((t, i) => html`<g key=${i} transform=${row ? `translate(${LANE_HEAD / 2} ${step * (i + 0.5)}) rotate(-90)` : `translate(${step * (i + 0.5)} ${LANE_HEAD / 2})`}>${words(t, { x: -60, y: -12, w: 120, h: 24 }, 13, { color, k, max: 1 })}</g>`)}`; }
    if (name === 'class') { const rows = String(n.data.text || '').split('\n').filter((l) => !/^\s*-{2,}\s*$/.test(l)); return html`${body}${words(rows.join('\n'), { x: 12, y: 8, w: n.w - 24, h: n.h }, Math.min(13, (n.h - 14) / Math.max(1, rows.length) / 1.4), { color, align: 'left', valign: 'top', k, wrap: false, max: 14 })}`; }
    const box = textBox(name, n.w, n.h); return html`${body}${words(n.data.text, box, size, { color, align: n.style.align || 'center', valign: n.style.valign || 'middle', k, bold: n.style.bold })}`;
  },
  frame: (n, k) => html`<rect width=${n.w} height=${n.h} rx="10" fill=${cssColor(n.style.fill, 'var(--surface)')} stroke=${cssColor(n.style.stroke, 'var(--line)')} stroke-width=${Math.max(1, 0.7 / k)} />${words(n.data.title, { x: 14, y: 8, w: n.w - 28, h: 22 }, 14, { color: 'var(--ink-2)', align: 'left', valign: 'top', k: Math.max(k, 0.12), max: 1, bold: true })}`,
  image: (n, k) => (n.data.blobId ? html`<foreignObject width=${n.w} height=${n.h}><div xmlns="http://www.w3.org/1999/xhtml" style=${cut(n)}><${Img} id=${n.data.blobId} class="cnv-th-img" style=${part(n)} /></div></foreignObject>` : html`<rect width=${n.w} height=${n.h} rx="6" fill="var(--surface-2)" stroke="var(--line)" stroke-width=${Math.max(1, 0.7 / k)} />${mark('image', n.w / 2, n.h / 2, Math.min(n.w, n.h) * 0.26)}`),
  ink: (n) => html`<path d=${inkPath(n)} fill=${cssColor(n.style.color, 'var(--ink)')} opacity=${n.style.opacity ?? brushOf(n.data.brush).opacity} />`,
  path: (n, k) => html`<path d=${toPath(pathCommands(n.data, n.w, n.h))} fill=${cssColor(n.style.fill, 'none')} stroke=${cssColor(n.style.stroke, 'var(--ink)')} stroke-width=${Math.max(n.style.strokeWidth || 2, 0.8 / k)} />`,
  icon: (n, k) => { const t = n.style.color || 'sea'; return html`<rect x=${n.w / 2 - 28} width="56" height="56" rx="14" fill=${`var(--${t}-soft)`} stroke=${`var(--${t})`} stroke-width="1.5" />${mark(n.data.icon || 'box', n.w / 2, 28, 28, `var(--${t}-ink)`)}${words(n.data.text, { x: 0, y: 62, w: n.w, h: 34 }, 14, { color: 'var(--ink)', valign: 'top', k, max: 2 })}`; },
  shot: (n, k) => { const ph = Math.round(n.w * 9 / 16); return html`<rect width=${n.w} height=${n.h} rx="10" fill="var(--surface)" stroke="var(--line)" stroke-width=${Math.max(1, 0.7 / k)} />${n.data.blobId ? html`<foreignObject width=${n.w} height=${ph}><${Img} id=${n.data.blobId} class="cnv-th-img" /></foreignObject>` : html`<rect x="1" y="1" width=${n.w - 2} height=${ph} rx="9" fill="var(--surface-2)" />${mark('image', n.w / 2, ph / 2, 40)}`}${words(n.data.text, { x: 14, y: ph + 12, w: n.w - 28, h: 40 }, 14, { color: 'var(--ink-2)', align: 'left', valign: 'top', k, max: 2 })}`; },
  device: (n) => { const d = DEVICES[n.data.device] || DEVICES.phone, [t, r, b, l] = d.pad; return html`<rect width=${n.w} height=${n.h} rx=${d.r} fill="var(--surface-2)" stroke="var(--ink-3)" stroke-width="2" /><rect x=${l} y=${t} width=${n.w - l - r} height=${n.h - t - b} rx=${d.r2} fill="var(--surface)" />`; },
  table: (n, k) => { const rows = n.data.rows || [[]], cols = rows[0]?.length || 1, rh = n.h / rows.length, cw = n.w / cols, w = Math.max(1, 0.6 / k); return html`<rect width=${n.w} height=${n.h} rx="8" fill="var(--surface)" stroke="var(--line)" stroke-width=${w} />${n.data.header && html`<rect width=${n.w} height=${rh} rx="8" fill="var(--surface-2)" />`}<path d=${rows.slice(1).map((_, i) => `M0 ${rh * (i + 1)}H${n.w}`).join('') + Array.from({ length: cols - 1 }, (_, i) => `M${cw * (i + 1)} 0V${n.h}`).join('')} stroke="var(--line)" stroke-width=${w} fill="none" />${rows.slice(0, 12).map((row, y) => row.slice(0, 10).map((t, x) => html`<g key=${y + '-' + x}>${words(t, { x: cw * x + 10, y: rh * y, w: cw - 20, h: rh }, 14, { color: 'var(--ink)', align: 'left', k, max: 1 })}</g>`))}`; },
  code: (n, k) => html`<rect width=${n.w} height=${n.h} rx="10" fill="var(--surface)" stroke="var(--line)" />${words(n.data.code, { x: 16, y: 40, w: n.w - 32, h: n.h }, 13, { color: 'var(--ink-2)', align: 'left', valign: 'top', k, wrap: false, max: Math.floor((n.h - 50) / 18) })}`,
  ref: (n, k) => { const o = store.peek(n.ref); return html`<rect width=${n.w} height=${n.h} rx="12" fill="var(--surface)" stroke="var(--line)" stroke-width=${Math.max(1, 0.7 / k)} />${mark(o ? iconOf(o) : 'link', 28, 28, 20)}${words(o ? titleOf(o) : '已經刪除的內容', { x: 48, y: 14, w: n.w - 62, h: 28 }, 15, { color: 'var(--ink)', align: 'left', k, max: 2 })}`; }
};
DRAW.video = (n) => html`<rect width=${n.w} height=${n.h} rx="10" fill="var(--pop)" />${mark('play', n.w / 2, n.h / 2, 44, 'var(--pop-ink)')}`;
DRAW.audio = (n, k) => html`<rect width=${n.w} height=${n.h} rx="12" fill="var(--surface)" stroke="var(--line)" />${mark('music', 32, n.h / 2, 24)}${words(n.data.title, { x: 60, y: 0, w: n.w - 72, h: n.h }, 15, { color: 'var(--ink)', align: 'left', k, max: 1 })}`;
DRAW.web = (n, k) => html`<rect width=${n.w} height=${n.h} rx="12" fill="var(--surface)" stroke="var(--line)" />${mark('globe', 28, 28, 20)}${words(n.data.title || n.data.url, { x: 48, y: 14, w: n.w - 62, h: 28 }, 15, { color: 'var(--ink)', align: 'left', k, max: 1 })}`;
const other = (n) => html`<rect width=${n.w} height=${n.h} rx="8" fill="var(--surface)" stroke="var(--line)" />`;
const mark = (name, x, y, s, color = 'var(--ink-3)') => html`<use href=${spriteUse(name)} x=${x - s / 2} y=${y - s / 2} width=${s} height=${s} style=${{ color, fill: 'none', stroke: color, strokeWidth: 1.75 }} />`;

// 附近的節點：線要繞過去，和畫布上看到的一樣走法
const solid = (n) => !['frame', 'group', 'ink', 'path', 'device'].includes(n.type) && n.data?.shape !== 'lane' && !n.hidden;
function wire(e, node, k, near) {
  const info = (id) => { const n = node.get(id); return n && { box: n, shape: n.type === 'shape' ? n.data.shape || 'rect' : n.type === 'icon' ? 'rect' : 'rect', shapeOpts: laneOpts(n) || undefined }; };
  let r; try { r = routeEdge(e, { info, others: near && ((area) => near.filter((n) => n.id !== e.from.node && n.id !== e.to.node && n.x < area.x + area.w && n.x + n.w > area.x && n.y < area.y + area.h && n.y + n.h > area.y)) }); } catch { return null; }
  if (!r) return null;
  const parts = edgeParts(e, r), line = new PathText(), w = Math.max(edgeWidth(e), 1 / k), color = cssColor(e.color, 'var(--ink-3)'), dash = dashOf(e, w); traceLine(line, r, parts.cutA, parts.cutB);
  const heads = k > 0.09 ? parts.heads.map((h, i) => { const p = new PathText(), q = new PathText(); for (const poly of h.polys || []) tracePoly(p, poly, true); for (const l of h.lines || []) tracePoly(q, l, false); return html`<g key=${i}>${p.d && html`<path d=${p.d} fill=${h.fill === 'paper' ? 'var(--surface)' : color} stroke=${color} stroke-width=${w} />`}${q.d && html`<path d=${q.d} fill="none" stroke=${color} stroke-width=${w} />`}</g>`; }) : null, at = e.label && labelPoint(r, e);
  return html`<g key=${e.id}><path d=${line.d} fill="none" stroke=${color} stroke-width=${w} stroke-dasharray=${dash ? dash.join(' ') : undefined} stroke-linecap="round" stroke-linejoin="round" />${heads}${at && 12.5 * k > 3 && html`<rect x=${at.x - em(e.label.split('\n')[0]) * 6.25 - 4} y=${at.y - 9} width=${em(e.label.split('\n')[0]) * 12.5 + 8} height="18" rx="4" fill="var(--cn-paper, var(--surface))" />${words(e.label.split('\n')[0], { x: at.x - 100, y: at.y - 9, w: 200, h: 18 }, 12.5, { color: 'var(--ink-2)', k, max: 1 })}`}</g>`;
}

/** doc 文件｜px 大約會顯示多寬（決定字要不要畫出來）｜ratio 寬高比｜whole 一定要看到全部（不然很長的圖只畫最上面，才看得清楚是什麼） */
export function Thumb({ doc, px = 300, ratio = 1.6, pad = 0.07, whole = false, label, class: c }) {
  const body = useMemo(() => {
    const b = boundsOf(doc); if (!b.w && !b.h) return null;
    const m = Math.max(b.w, b.h * ratio) * pad + 8, full = Math.max(b.w + m * 2, (b.h + m * 2) * ratio, 260), w = whole ? full : Math.min(full, Math.max((b.w + m * 2) * 3, 640)), h = w / ratio, k = px / w, x = b.x + b.w / 2 - w / 2, y = w < full ? b.y - 24 : b.y + b.h / 2 - h / 2, node = new Map(doc.nodes.map((n) => [n.id, n]));
    const gone = (n) => { for (let at = n, i = 0; at && i < 20; i++) { if (at.hidden) return true; at = node.get(at.parentId) || node.get(at.groupId); } return false; };
    // 上層的框先畫；再多就只畫比較大的，兩千個物件的縮圖也不會卡
    const depth = (n) => { let d = 0; for (let at = node.get(n.parentId); at && d < 12; at = node.get(at.parentId)) d++; return d; };
    let list = doc.nodes.filter((n) => n.type !== 'group' && !gone(n) && Math.max(n.w, n.h) * k > 1.2);
    const speck = (n) => Math.max(n.w, n.h) * k < 9 && !['ink', 'path', 'frame', 'device'].includes(n.type) && !n.rot, dust = new Map();
    if (list.length > MAX) { for (const n of list) if (speck(n)) { const c = cssColor(n.type === 'text' ? n.style?.color || 'ink-3' : n.style?.fill, 'var(--surface)'), y0 = n.type === 'text' ? n.y + n.h * 0.3 : n.y, h0 = n.type === 'text' ? n.h * 0.4 : n.h; if (c && c !== 'none') dust.set(c, (dust.get(c) || '') + `M${n.x} ${y0}h${n.w}v${h0}h${-n.w}z`); } list = list.filter((n) => !speck(n)); }
    if (list.length > MAX) list = list.sort((a, b2) => b2.w * b2.h - a.w * a.h).slice(0, MAX);
    const level = new Map(list.map((n) => [n.id, depth(n)])); list.sort((a, b2) => level.get(a.id) - level.get(b2.id) || (a.z || 0) - (b2.z || 0));
    const near = doc.nodes.length < 160 ? doc.nodes.filter(solid) : null, back = list.filter((n) => n.type === 'frame' || n.data?.shape === 'lane' || n.type === 'device'), front = list.filter((n) => !back.includes(n));
    const one = (n) => { let v; try { v = (DRAW[n.type] || other)(n, k); } catch { v = other(n); } return html`<g key=${n.id} transform=${`translate(${n.x} ${n.y})${n.rot ? ` rotate(${n.rot} ${n.w / 2} ${n.h / 2})` : ''}`} opacity=${n.type !== 'ink' && n.style?.opacity < 1 ? n.style.opacity : undefined}>${v}</g>`; };
    return html`<svg viewBox=${`${x} ${y} ${w} ${h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">${back.map(one)}${[...dust].map(([c, d]) => html`<path key=${c} d=${d} fill=${c} />`)}${doc.edges.length <= MAX && doc.edges.filter((e) => !e.hidden).map((e) => wire(e, node, k, near))}${front.map(one)}</svg>`;
  }, [doc, px, ratio, whole]);
  return html`<span class=${'cnv-th' + (c ? ' ' + c : '')} role=${label ? 'img' : undefined} aria-label=${label} style=${ratio === 1.6 ? undefined : { aspectRatio: String(ratio) }}>${body}</span>`;
}

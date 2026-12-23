// 把外掛回傳的樹畫成芝芝的元件。樹先經過 ui-check.mjs，這裡只認得那些零件；字都當成文字放進去，不會變成 HTML。
//   <Tree node send={(事件名稱, 值) => …} />
import { html, useEffect, useRef, useState } from '../core/lib.mjs';
import { Icon, Btn, Chip, Input, Area, Select, Seg, Toggle, Check, Slider, Progress, Ring, Empty, Md, IconBtn, copyText, toast, cx, loadCSS } from '../core/ui.mjs';
import { go } from '../core/router.mjs';
import { paint } from './ui-check.mjs';
loadCSS(new URL('./ui.css', import.meta.url).href);

const tone = (t) => t && 't-' + t;
// 打字時以畫面上的為準：外掛回得比較慢，舊的值不能蓋掉正在打的字
function useOwn(value, busy) { const [v, set] = useState(value), sent = useRef(value); useEffect(() => { if (value !== sent.current && !busy.current) { sent.current = value; set(value); } }, [value]); return [v, (x) => { sent.current = x; set(x); }]; }
function useField(n, send) {
  const typing = useRef(0), [v, set] = useOwn(n.value ?? '', typing), later = useRef(0);
  return [v, (x) => { typing.current = 1; set(x); clearTimeout(later.current); later.current = setTimeout(() => { typing.current = 0; if (n.on) send(n.on, x); }, 160); }, () => { clearTimeout(later.current); typing.current = 0; }];
}
const Labelled = ({ n, children }) => (n.label ? html`<label class="xv-f"><span>${n.label}</span>${children}</label>` : children);
function Text({ n, send }) {
  const [v, set, flush] = useField(n, send), ref = useRef(); useEffect(() => { if (n.focus) ref.current?.focus({ preventScroll: true }); }, [n.focus]);
  return html`<${Labelled} n=${n}><${Input} inputRef=${ref} type=${n.type || 'text'} class=${n.mono ? 'xv-mono' : undefined} value=${v} disabled=${n.disabled} placeholder=${n.placeholder} aria-label=${n.label || n.placeholder || '輸入'} autocomplete="off" autocapitalize="off" spellcheck="false" onInput=${set} onEnter=${n.enter && (() => { flush(); send(n.enter, v); })} /></${Labelled}>`;
}
function Long({ n, send }) { const [v, set] = useField(n, send); return html`<${Labelled} n=${n}><${Area} class=${n.mono ? 'xv-mono' : undefined} rows=${Math.min(20, Math.max(2, n.rows || 4))} max=${420} value=${v} disabled=${n.disabled} placeholder=${n.placeholder} aria-label=${n.label || n.placeholder || '輸入'} onInput=${set} /></${Labelled}>`; }
function Slide({ n, send }) { const [v, set] = useField(n, send); return html`<${Labelled} n=${n}><${Slider} value=${+v || 0} min=${n.min ?? 0} max=${n.max ?? 100} step=${n.step || 1} label=${n.label} format=${(x) => `${x}${n.unit ? ' ' + n.unit : ''}`} onChange=${set} /></${Labelled}>`; }

function Draw({ n, send }) {
  const w = Math.max(1, n.w || 100), h = Math.max(1, n.h || 100), tap = (q) => q.on && { class: 'is-tap', role: 'button', tabindex: 0, 'aria-label': q.label || undefined, onClick: () => send(q.on, q.value), onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); send(q.on, q.value); } } };
  const look = (q) => ({ fill: paint(q.fill) || (q.s === 'line' || (q.s === 'path' && q.stroke) ? 'none' : 'var(--ink-3)'), stroke: paint(q.stroke), strokeWidth: q.width, opacity: q.op, strokeLinecap: q.round ? 'round' : undefined, strokeLinejoin: q.round ? 'round' : undefined });
  const one = (q, i) => { const p = { key: i, style: look(q), ...tap(q), ...(q.turn ? { transform: `rotate(${q.turn} ${q.x || 0} ${q.y || 0})` } : {}) };
    if (q.s === 'circle') return html`<circle cx=${q.x} cy=${q.y} r=${Math.max(0, q.r || 0)} ...${p} />`; if (q.s === 'rect') return html`<rect x=${q.x} y=${q.y} width=${Math.max(0, q.w || 0)} height=${Math.max(0, q.h || 0)} rx=${q.r || 0} ...${p} />`;
    if (q.s === 'line') return html`<line x1=${q.x1} y1=${q.y1} x2=${q.x2} y2=${q.y2} ...${p} style=${{ ...p.style, stroke: p.style.stroke || 'var(--line)' }} />`; if (q.s === 'path') return html`<path d=${q.d} ...${p} />`;
    return html`<text x=${q.x} y=${q.y} text-anchor=${q.anchor || 'start'} font-size=${q.size || 12} font-weight=${q.bold ? 600 : 400} ...${p} style=${{ ...p.style, fill: paint(q.fill) || 'var(--ink-2)' }}>${q.text}</text>`; };
  return html`<svg class="xv-draw" viewBox=${`0 0 ${w} ${h}`} style=${{ maxWidth: (n.max || w) + 'px' }} role=${n.label ? 'img' : 'group'} aria-label=${n.label}>${(n.shapes || []).map(one)}</svg>`;
}
let charts = null;
function Chart({ n }) {
  const [C, set] = useState(charts); useEffect(() => { let live = true; if (!C) import('../charts/index.mjs').then((m) => { charts = m; if (live) set(m); }, () => {}); return () => { live = false; }; }, []);
  if (!C) return html`<div class="xv-chart" style=${{ height: (n.height || 150) + 'px' }} />`; const One = n.type === 'line' ? C.LineChart : C.BarChart;
  return html`<div class="xv-chart"><${One} data=${n.data.map((d) => ({ name: d.label, value: d.value }))} x="name" y="value" xType="category" unit=${n.unit} height=${n.height || 150} target=${n.target} legend=${false} table=${false} bare label=${n.label} /></div>`;
}
const Rich = ({ n }) => html`<p class=${cx('xv-t', 'sz-' + (n.size || 'm'), n.mono && 'xv-mono', n.align && 'al-' + n.align)}>${n.parts.map((p, i) => html`<span key=${i} class=${cx(tone(p.tone), p.tone && 'xv-tone', p.bold && 'is-b', p.dim && 'is-dim', p.under && 'is-u', p.mark && 'is-mk')}>${p.text}</span>`)}</p>`;
function Item({ n, send }) {
  const check = n.checked !== undefined, act = n.to ? () => go(n.to) : n.on && !check ? () => send(n.on, n.value) : null, outside = n.to && n.to[0] !== '#';
  const main = html`${n.lead ? html`<span class="xv-lead num">${n.lead}</span>` : n.icon && html`<${Icon} n=${n.icon} class=${cx(tone(n.tone), n.tone && 'xv-tone')} />`}<span class="xv-it"><b>${n.title}</b>${n.sub && html`<small>${n.sub}</small>`}</span>${n.meta && html`<span class="xv-meta">${n.meta}</span>`}`;
  return html`<div class=${cx('xv-item', act && 'is-tap', n.checked && 'is-done')}>${check && html`<${Check} on=${n.checked} disabled=${n.disabled} label=${n.title} onChange=${(v) => n.on && send(n.on, { checked: v, value: n.value })} />`}${outside ? html`<a class="xv-ib" href=${n.to} target="_blank" rel="noopener noreferrer">${main}</a>` : act ? html`<button type="button" class="xv-ib" onClick=${act}>${main}</button>` : html`<div class="xv-ib">${main}</div>`}</div>`;
}
const Table = ({ n }) => html`<div class="xv-tb" tabindex="0"><table>${n.columns?.length > 0 && html`<thead><tr>${n.columns.map((c, i) => html`<th key=${i} class=${n.numbers?.includes(i) ? 'is-n' : ''}>${c}</th>`)}</tr></thead>`}<tbody>${n.rows.map((r, i) => html`<tr key=${i}>${r.map((c, j) => html`<td key=${j} class=${n.numbers?.includes(j) ? 'is-n num' : ''}>${c}</td>`)}</tr>`)}</tbody></table></div>`;

const DRAW = {
  title: ({ n }) => html`<h4 class="xv-h">${n.text}</h4>`,
  text: ({ n }) => html`<p class=${cx('xv-t', 'sz-' + (n.size || 'm'), tone(n.tone), n.tone && 'xv-tone', n.bold && 'is-b', n.dim && 'is-dim', n.mono && 'xv-mono', n.serif && 'is-serif', n.align && 'al-' + n.align, n.lines && 'is-cut')} style=${n.lines ? { '--n': n.lines } : undefined}>${n.text}</p>`,
  rich: Rich, num: ({ n }) => html`<div class=${cx('xv-num', 'sz-' + (n.size || 'l'), tone(n.tone), n.tone && 'xv-tone')}><b class="num">${n.value}</b>${n.unit && html`<i>${n.unit}</i>`}${n.label && html`<small>${n.label}</small>`}</div>`,
  icon: ({ n }) => html`<${Icon} n=${n.name} size=${n.size || 20} class=${cx(tone(n.tone), n.tone && 'xv-tone')} />`, chip: ({ n, send }) => html`<${Chip} tone=${n.tone} icon=${n.icon} on=${n.picked} onClick=${n.on && (() => send(n.on, n.value))}>${n.text}</${Chip}>`,
  button: ({ n, send }) => html`<${Btn} kind=${n.kind || 'soft'} size=${n.small ? 's' : 'm'} icon=${n.icon} block=${n.block} disabled=${n.disabled} onClick=${() => n.on && send(n.on, n.value)}>${n.label}</${Btn}>`,
  link: ({ n }) => (!n.to ? html`<span>${n.label}</span>` : n.to[0] === '#' ? html`<a class="xv-a" href=${n.to} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(n.to); }}>${n.label}</a>` : html`<a class="xv-a" href=${n.to} target="_blank" rel="noopener noreferrer">${n.label}</a>`),
  input: Text, area: Long, slider: Slide, select: ({ n, send }) => html`<${Labelled} n=${n}><${Select} label=${n.label || '選擇'} value=${n.value} options=${n.options || []} disabled=${n.disabled} onChange=${(v) => n.on && send(n.on, v)} /></${Labelled}>`,
  seg: ({ n, send }) => html`<${Seg} label=${n.label || '選擇'} value=${n.value} options=${n.options || []} onChange=${(v) => n.on && send(n.on, v)} />`, toggle: ({ n, send }) => html`<div class="xv-tg"><span>${n.label}</span><${Toggle} on=${n.checked} label=${n.label} disabled=${n.disabled} onChange=${(v) => n.on && send(n.on, v)} /></div>`,
  check: ({ n, send }) => html`<label class="xv-ck"><${Check} on=${n.checked} label=${n.label} disabled=${n.disabled} onChange=${(v) => n.on && send(n.on, n.value === undefined ? v : { checked: v, value: n.value })} /><span>${n.label}</span></label>`,
  progress: ({ n }) => html`<${Progress} value=${n.value || 0} max=${n.max || 1} label=${n.label} tone=${n.tone} />`, ring: ({ n }) => html`<span role="img" aria-label=${n.label || n.text}><${Ring} value=${n.value || 0} max=${n.max || 1} size=${Math.min(200, Math.max(28, n.size || 72))} width=${Math.max(4, Math.round((n.size || 72) / 11))} tone=${n.tone}><b class="num">${n.text}</b></${Ring}></span>`,
  item: Item, table: Table, chart: Chart, draw: Draw, image: ({ n }) => n.src && html`<img class="xv-img" src=${n.src} alt=${n.alt || ''} style=${n.w ? { width: n.w + 'px' } : undefined} />`,
  code: ({ n }) => html`<div class="xv-code"><pre tabindex="0">${n.text}</pre>${n.copy !== false && html`<${IconBtn} n="copy" label="複製" onClick=${async () => { if (await copyText(n.text)) toast('已複製'); }} />`}</div>`, md: ({ n }) => html`<div class="xv-md"><${Md} text=${n.text} /></div>`,
  empty: ({ n }) => html`<${Empty} small icon=${n.icon || 'inbox'} title=${n.title} text=${n.text} />`, divider: () => html`<hr class="xv-hr" />`, space: () => html`<span class="xv-sp" />`
};
export function Tree({ node, send }) {
  if (!node) return null; const D = DRAW[node.t]; if (D) return html`<${D} n=${node} send=${send} />`;
  const kids = (node.kids || []).map((k, i) => html`<${Tree} key=${k.key || i + k.t} node=${k} send=${send} />`);
  return html`<div class=${cx('xv-' + node.t, node.gap && 'gp-' + node.gap, node.align && 'ai-' + node.align, node.wrap && 'is-wrap', node.spread && 'is-spread', node.pad && 'is-pad', node.fill && 'is-fill')} style=${node.t === 'grid' ? { '--min': (node.min || 120) + 'px' } : undefined}>${kids}</div>`;
}

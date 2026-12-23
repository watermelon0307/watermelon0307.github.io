// 圖表、心智圖、流程圖。
import { html, useState, useMemo, useRef, useEffect } from '../../core/lib.mjs';
import { cx, download } from '../../core/ui/hooks.mjs';
import { Icon, IconBtn, Btn } from '../../core/ui/base.mjs';
import { menu, prompt } from '../../core/ui/overlay.mjs';
import { Chart } from '../../charts/auto.mjs';
import { CHART_TYPES } from '../../charts/suggest.mjs';
import { MindMap, LOOKS, STRUCTURE_NAME } from '../../graph/mind.mjs';
import { walk } from '../../fmt/blocks.mjs';
import { plainOf } from '../inline.mjs';
import { drawDiagram, roughWidth } from '../diagram.mjs';
import { justAdded } from '../ctx.mjs';
import { CodeArea } from './code.mjs';
import { Table } from './table.mjs';

// ── 圖表 ── 資料存成表格（第一列是標題），所以匯出後別的軟體也讀得懂
const SHOW = ['bar', 'line', 'hbar', 'stacked', 'area', 'donut', 'radar', 'treemap', 'funnel'];
const SAMPLE = [['名稱', '數量'], ['第一項', ''], ['第二項', ''], ['第三項', '']];
const s = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
export function chartRows(data) {
  const d = data && !Array.isArray(data) && typeof data === 'object' ? data.rows || data.data || data : data;
  if (Array.isArray(d)) { if (!d.length) return SAMPLE; if (Array.isArray(d[0])) return d.map((r) => r.map(s)); if (typeof d[0] === 'object' && d[0]) { const k = [...new Set(d.flatMap((r) => Object.keys(r)))]; return [k.map((x) => ({ name: '名稱', value: '數量', date: '日期' }[x] || x)), ...d.map((r) => k.map((x) => s(r[x])))]; } return [['名稱', '數量'], ...d.map((v, i) => ['第 ' + (i + 1) + ' 項', s(v)])]; }
  if (d?.labels && d.series) return [['名稱', ...d.series.map((x) => x.name || '數量')], ...d.labels.map((l, i) => [s(l), ...d.series.map((x) => s((x.values || x.data || [])[i]))])];
  return d && typeof d === 'object' && Object.keys(d).length ? [['名稱', '數量'], ...Object.entries(d).filter(([, v]) => typeof v !== 'object').map(([k, v]) => [k, s(v)])] : SAMPLE;
}
const hasNumber = (rows) => rows.slice(1).some((r) => r.slice(1).some((v) => plainOf(v).trim() !== '' && !Number.isNaN(+plainOf(v).replace(/[,，\s$＄%元]/g, ''))));
function ChartBlock({ b, ed, up }) {
  const pack = b.data && !Array.isArray(b.data) && typeof b.data === 'object' && (b.data.rows || b.data.title || b.data.unit) ? b.data : {}, rows = useMemo(() => chartRows(b.data), [b.data]), ready = hasNumber(rows), [edit, set] = useState(() => !!ed && !ready), r = useRef();
  const t = CHART_TYPES.find((x) => x.type === b.chartType) || CHART_TYPES[1], save = (p, o) => up({ data: { title: pack.title, unit: pack.unit, rows, ...p } }, o);
  const tables = () => { const out = []; walk(ed.top.blocks, (x) => { if (x.type === 'table' && x.rows.length > 1) out.push(x); }); return out; };
  const view = ready ? html`<${Chart} type=${b.chartType} title=${pack.title} unit=${pack.unit} data=${rows.map((x) => x.map((v) => plainOf(v)))} height=${b.h} />` : html`<div class="ed-pick"><${Icon} n=${t.icon} /><p>${ed ? '在下面填上名稱和數字，圖就會出來' : '這張圖還沒有資料'}</p></div>`;
  if (!ed) return html`<div class="ed-ch">${view}</div>`;
  return html`<div class="ed-ch" ref=${r}>${view}<div class="ed-under"><${Btn} size="s" kind="plain" icon=${t.icon} onClick=${(e) => menu(e, CHART_TYPES.filter((x) => SHOW.includes(x.type)).map((x) => ({ label: x.name, icon: x.icon, hint: x.hint, checked: x.type === b.chartType, run: () => up({ chartType: x.type }) })), { title: '哪一種圖' })}>${t.name}</${Btn}><${Btn} size="s" kind="plain" icon=${edit ? 'check' : 'table'} onClick=${() => set(!edit)}>${edit ? '好了' : '改資料'}</${Btn}><${IconBtn} n="ellipsis" size="s" label="圖表的更多動作" onClick=${(e) => { const l = tables(); menu(e, [{ label: '標題', icon: 'type', run: async () => { const v = await prompt({ title: '圖表標題', value: pack.title || '' }); if (v != null) save({ title: v.trim() || undefined }); } }, { label: '單位', icon: 'ruler', run: async () => { const v = await prompt({ title: '數字的單位', value: pack.unit || '', placeholder: '元、公斤、次…' }); if (v != null) save({ unit: v.trim() || undefined }); } }, l.length && { label: '用這一篇裡的表格', icon: 'table', sub: l.map((x, i) => ({ label: plainOf(x.rows[0][0]) || '第 ' + (i + 1) + ' 張表格', hint: x.rows.length - 1 + ' 列', run: () => save({ rows: x.rows.map((y) => y.map((v) => plainOf(v))) }) })) }]); }} /></div>
    ${edit && html`<${Table} b=${{ id: b.id, rows, header: true, align: [], widths: [] }} ed=${ed} up=${(p, o) => p.rows && save({ rows: p.rows }, o)} />`}</div>`;
}

// 高度可以拖的外框：圖表、心智圖共用
export function Tall({ b, up, min = 200, def = 340, children, class: c }) {
  const r = useRef(), h = b.h || def;
  const drag = (e) => { e.preventDefault(); const y = e.clientY, t = e.currentTarget; let n = h; t.setPointerCapture(e.pointerId); const mv = (m) => { n = Math.round(Math.max(min, Math.min(1400, h + m.clientY - y))); r.current.style.height = n + 'px'; }, end = () => { t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', end); t.removeEventListener('pointercancel', end); if (n !== h) up({ h: n }, { label: '改高度' }); }; t.addEventListener('pointermove', mv); t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end); };
  const key = (e) => { const d = { ArrowUp: -20, ArrowDown: 20 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); up({ h: Math.max(min, h + d) }, { merge: 'h' }); } };
  return html`<div class=${cx('ed-tall', c)}><div ref=${r} style=${{ height: h + 'px' }}>${children}</div>${up && html`<i class="ed-tall-g" role="separator" tabindex="0" aria-orientation="horizontal" aria-label="調整高度" onPointerDown=${drag} onKeyDown=${key} />`}</div>`;
}
function MindBlock({ b, ed, up }) {
  const h = useRef(), hold = (e) => e.stopPropagation();
  useEffect(() => () => h.current?.commit?.(), []);
  return html`<div class="ed-mind" onKeyDown=${hold} onPaste=${hold} onCopy=${hold} onCut=${hold}><${Tall} b=${b} up=${ed && up} def=${360} min=${240}><${MindMap} value=${b.content} readOnly=${!ed} handle=${h} label="心智圖" options=${{ embed: true, structure: b.structure || 'both', look: b.look || 'soft' }} onOptions=${ed && ((p) => up({ ...(p.structure ? { structure: p.structure } : {}), ...(p.look ? { look: p.look } : {}) }))} onChange=${(v) => ed && v !== b.content && up({ content: v }, { label: '改心智圖' })} /></${Tall}></div>`;
}

// ── 流程圖 ──
let pen = null;
const measure = (t) => { if (typeof document === 'undefined') return roughWidth(t); pen ||= document.createElement('canvas').getContext('2d'); pen.font = '14px ' + getComputedStyle(document.body).fontFamily; return pen.measureText(t).width; };
function Diagram({ b, ed, up }) {
  const d = useMemo(() => drawDiagram(b.content, { measure }), [b.content]), [edit, set] = useState(() => !!ed && (justAdded(b.id) || !b.content.trim())), svg = useMemo(() => ({ __html: d.svg }), [d.svg]);
  const turn = () => { const t = b.content, m = /^(\s*(?:graph|flowchart)\s*)(TB|TD|BT|LR|RL)?/i.exec(t); const next = (m?.[2] || 'TB').toUpperCase() === 'LR' ? 'TD' : 'LR'; up({ content: m ? t.replace(m[0], m[1].trimEnd() + ' ' + next) : `flowchart ${next}\n${t}` }, { label: '換方向' }); };
  return html`<div class="ed-di">${d.svg ? html`<div class="ed-di-v" dangerouslySetInnerHTML=${svg} />` : html`<div class="ed-pick"><${Icon} n="workflow" /><p>${ed ? '寫成「開始 --> 準備」，一行一條線' : '這張流程圖是空的'}</p></div>`}
    ${ed && html`<div class="ed-under"><${Btn} size="s" kind="plain" icon=${edit ? 'check' : 'pencil'} onClick=${() => set(!edit)}>${edit ? '好了' : '改內容'}</${Btn}><${Btn} size="s" kind="plain" icon="arrow-left-right" onClick=${turn}>換方向</${Btn}><${IconBtn} n="download" size="s" label="下載成圖片" disabled=${!d.svg} onClick=${() => download(drawDiagram(b.content, { measure, font: 'sans-serif', colors: { line: '#7a6e62', box: '#ffffff', edge: '#cfc4b4', ink: '#443b32', soft: '#6a5f54', mark: '#fff1c9', paper: '#ffffff' } }).svg, '流程圖.svg', 'image/svg+xml')} /></div>
    ${edit && html`<div class="ed-code"><${CodeArea} b=${b} ed=${ed} up=${up} lang="text" label="流程圖的文字" pair=${false} placeholder=${'開始 --> 準備\n準備 -->|好了| 出發\n準備 -->|還沒| 準備'} /></div>${d.bad.length > 0 && html`<small class="is-bad">這幾行看不懂：${d.bad.slice(0, 3).join('、')}</small>`}`}`}</div>`;
}
export { LOOKS, STRUCTURE_NAME };
export default { chart: ChartBlock, mindmap: MindBlock, diagram: Diagram };

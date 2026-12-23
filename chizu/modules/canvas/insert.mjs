// 「形狀」和「插入」兩個選單：挑了就放到畫面中間，或交給形狀工具自己拉大小。
import { html, useState } from '../../core/lib.mjs';
import { Icon, Btn, Area, Note, Seg, popover, dialog, prompt, pickObject, pickIcon, pickFiles, useDebounced, loadCSS } from '../../core/ui.mjs';
import { kinds } from '../../core/registry.mjs';
import { webUrl } from '../../editor/blocks/kit.mjs';
import { ShapeIcon } from './parts.mjs';
import { Thumb } from './thumb.mjs';
import { DEVICES } from './make.mjs';
import { lookFor, sizeFor, readText, toDoc, isEmptyDiagram } from './diagram/index.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const BASIC = [['rect', '矩形'], ['round', '圓角'], ['pill', '膠囊'], ['ellipse', '圓'], ['triangle', '三角'], ['diamond', '菱形'], ['hexagon', '六角'], ['parallelogram', '平行四邊形'], ['star', '星形'], ['cloud', '雲朵']];
const FLOW = [['pill', '開始、結束'], ['round', '步驟'], ['diamond', '判斷'], ['parallelogram', '輸入、輸出'], ['document', '文件'], ['cylinder', '資料'], ['lane', '泳道', { dir: 'row' }], ['lane', '直的泳道', { dir: 'col' }]];
const ICONS = [['server', '伺服器'], ['database', '資料庫'], ['cloud', '雲端'], ['router', '入口'], ['monitor', '電腦'], ['smartphone', '手機'], ['user', '使用者'], ['users', '一群人'], ['globe', '網際網路'], ['shield', '安全'], ['key', '金鑰'], ['mail', '信件'], ['hard-drive', '儲存'], ['cpu', '運算'], ['zap', '快取'], ['box', '服務']];
const TONE = { database: 'caramel', 'hard-drive': 'caramel', zap: 'caramel', user: 'cheese', users: 'cheese', smartphone: 'cheese', monitor: 'cheese', shield: 'taro', key: 'taro', mail: 'strawberry' };
const CLASS = '類別名稱\n---\n屬性\n---\n方法()';
const UML = {
  class: () => ({ type: 'shape', ...sizeFor('class', CLASS), data: { shape: 'class', text: CLASS }, style: { fontSize: 13, fill: 'surface', stroke: 'ink-3' } }), actor: () => ({ type: 'shape', w: 72, h: 120, data: { shape: 'actor', text: '使用者' }, style: { fill: 'surface', stroke: 'ink-2' } }),
  folder: () => ({ type: 'shape', w: 200, h: 130, data: { shape: 'folder', text: '套件' }, style: { fill: 'surface', stroke: 'ink-3' } }), start: () => ({ type: 'shape', w: 22, h: 22, data: { shape: 'ellipse', text: '', role: 'start' }, style: { fill: 'ink', stroke: 'ink', strokeWidth: 0 } }),
  end: () => ({ type: 'shape', w: 26, h: 26, data: { shape: 'ellipse', text: '', role: 'end' }, style: { fill: 'ink', stroke: 'surface', strokeWidth: 5 } }), state: () => ({ type: 'shape', w: 130, h: 50, data: { shape: 'round', text: '狀態' }, style: { fill: 'surface', stroke: 'sea' } })
};
const cell = (key, label, body, onClick) => html`<button type="button" class="cnv-cell" key=${key} title=${label} aria-label=${label} onClick=${onClick}>${body}<span>${label}</span></button>`;

function Shapes({ s, close }) {
  const [tab, set] = useState(s.shapeTab || 'basic'), go = (t) => { s.shapeTab = t; set(t); };
  // 滑鼠可以拉出想要的大小；手指直接放到中間比較順手
  const shape = (name, data = {}) => { close(); const style = lookFor(tab === 'flow' ? name : 'round'), size = name === 'lane' ? (data.dir === 'row' ? { w: 760, h: 420 } : { w: 720, h: 460 }) : sizeFor(name, ''), text = name === 'lane' ? '第一組\n第二組\n第三組' : ''; if (s.touch || name === 'lane') s.put({ type: 'shape', ...size, data: { shape: name, text, ...data }, style: name === 'lane' ? { fill: 'surface', stroke: 'line' } : style }, { label: '新增形狀' }); else s.surface.setTool('shape', { shape: name, style }); };
  const life = () => { close(); s.putDoc(toDoc({ type: 'sequence', actors: [{ id: 'P' + Date.now() % 1e5, text: '參與者' }], steps: [], notes: [] }), { label: '新增參與者' }); };
  const icon = (name, label) => { close(); s.put({ type: 'icon', w: 104, h: 96, data: { icon: name, text: label }, style: { color: TONE[name] || 'sea' } }, { label: '新增圖示' }); };
  const dot = (end) => html`<svg class="cnv-si" viewBox="0 0 40 30"><circle cx="20" cy="15" r="7" style=${{ fill: 'currentColor' }} />${end && html`<circle cx="20" cy="15" r="10.5" />`}</svg>`;
  return html`<div class="cnv-shapes"><${Seg} block label="種類" value=${tab} onChange=${go} options=${[{ v: 'basic', label: '基本' }, { v: 'flow', label: '流程' }, { v: 'uml', label: 'UML' }, { v: 'icon', label: '架構' }, { v: 'device', label: '裝置' }]} /><div class="cnv-grid">${tab === 'basic' && BASIC.map(([n, l]) => cell(n, l, html`<${ShapeIcon} shape=${n} />`, () => shape(n)))}${tab === 'flow' && FLOW.map(([n, l, d], i) => cell(n + i, l, html`<${ShapeIcon} shape=${n} opts=${n === 'lane' ? { dir: d.dir, heads: 2 } : undefined} key=${l} />`, () => shape(n, d)))}
    ${tab === 'uml' && [['class', '類別', html`<${ShapeIcon} shape="class" />`], ['actor', '使用者', html`<${ShapeIcon} shape="actor" />`], ['life', '參與者', html`<svg class="cnv-si" viewBox="0 0 40 30"><rect x="9" y="2" width="22" height="9" rx="3" /><path d="M20 11v17" stroke-dasharray="3 2.5" /></svg>`], ['state', '狀態', html`<${ShapeIcon} shape="round" />`], ['start', '起點', dot()], ['end', '終點', dot(true)], ['folder', '套件', html`<${ShapeIcon} shape="folder" />`]].map(([k, l, v]) => cell(k, l, v, () => { if (k === 'life') return life(); close(); s.put(UML[k](), { label: '新增' + l }); }))}
    ${tab === 'icon' && [...ICONS.map(([n, l]) => cell(n, l, html`<${Icon} n=${n} size=${24} />`, () => icon(n, l))), cell('more', '更多圖示', html`<${Icon} n="ellipsis" size=${24} />`, async (e) => { const n = await pickIcon(e.currentTarget, null); if (n) icon(n, ''); })]}
    ${tab === 'device' && Object.entries(DEVICES).map(([k, d]) => cell(k, d.label, html`<${Icon} n=${d.icon} size=${24} />`, () => { close(); s.put({ type: 'device', w: d.w, h: d.h, data: { device: k }, style: {} }, { label: '新增裝置框' }); }))}</div></div>`;
}
export const openShapes = (anchor, s) => popover(anchor, ({ close }) => html`<${Shapes} s=${s} close=${close} />`, { width: 372, cls: 'cnv-pop' });

export const LINKABLE = () => [...kinds.values()].filter((k) => k.linkable !== false && k.kind !== 'canvas').map((k) => k.kind);
export async function addRef(s, anchor) { const o = await pickObject(anchor, { kinds: LINKABLE(), title: '找筆記、待辦、日程、專案…' }); if (o) s.putRef(o); }
export async function addWeb(s, at) { const url = await prompt({ title: '放一個網頁', placeholder: '貼上網址', ok: '放進畫布', type: 'url', validate: (v) => { try { webUrl(v); return ''; } catch (e) { return e.message; } } }); if (url) s.put({ type: 'web', w: 320, h: 132, data: { url: webUrl(url) } }, { at, label: '放一個網頁' }); }
export async function addFiles(s, files, at) { return (await import('./import.mjs')).addFiles(s, files, at); }
export function openInsert(anchor, s, { hand } = {}) {
  const pick = async (accept) => { const f = await pickFiles({ accept, multiple: true }); if (f.length) await addFiles(s, f); };
  const items = [
    ['image', '圖片', () => pick('image/*')], ['film', '影片、聲音', () => pick('video/*,audio/*')], ['link', '網頁', () => addWeb(s)], ['square-check-big', '資料卡', () => addRef(s)],
    ['frame', '外框', () => s.put({ type: 'frame', w: 640, h: 400, data: { title: '第一頁' }, style: { fill: 'surface', stroke: 'line' } }, { label: '新增外框' })], ['clapperboard', '分鏡格', () => s.put({ type: 'shot', w: 280, h: 234, data: { text: '', seconds: 3 } }, { label: '新增分鏡' })],
    ['table', '表格', () => s.put({ type: 'table', w: 480, h: 132, data: { header: true, rows: [['', '', ''], ['', '', ''], ['', '', '']] } }, { label: '新增表格', edit: true })], ['code', '程式碼', () => s.put({ type: 'code', w: 420, h: 220, data: { code: '' } }, { label: '新增程式碼', edit: true })],
    ['workflow', '文字變成圖', () => openTextDiagram(s)], ['shapes', '一個起點', () => import('./list.mjs').then((m) => m.pickStart({ title: '放進這張畫布' })).then((st) => st && s.putDoc(st.make(), { label: '放入' + st.name }))], ['folder-input', '匯入檔案', () => pick('.json,.excalidraw,.tldr,.canvas,.mmd,.mermaid,.md,.txt,image/*')],
    hand && ['hand', '移動畫面', () => s.surface.setTool('hand')]
  ].filter(Boolean);
  popover(anchor, ({ close }) => html`<div class="cnv-insert"><div class="cnv-grid is-3">${items.map(([n, label, run]) => cell(label, label, html`<${Icon} n=${n} size=${24} />`, async () => { close(); try { await run(); } catch (e) { s.fail(e); } }))}</div></div>`, { width: 348, cls: 'cnv-pop' });
}

// ── 打字或貼 Mermaid，直接變成圖 ──
const EXAMPLE = '登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試';
function TextDiagram({ s, close }) {
  const [text, set] = useState(''), [view, setView] = useState({ doc: null, notes: [], error: '' });
  const read = useDebounced((v) => { if (!v.trim()) return setView({ doc: null, notes: [], error: '' }); try { const d = readText(v); setView(isEmptyDiagram(d) ? { doc: null, notes: [], error: '還看不出有哪些步驟' } : { doc: toDoc(d), notes: d.notes || [], error: '' }); } catch (e) { setView({ doc: null, notes: [], error: e.message }); } }, 160);
  return html`<div class="cnv-td"><h3>文字變成圖</h3><${Area} auto rows=${5} max=${260} value=${text} placeholder=${EXAMPLE + '\n\n也可以貼上 Mermaid，或一行寫一個步驟'} aria-label="流程文字" onInput=${(v) => { set(v); read(v); }} /><div class="cnv-td-v">${view.doc ? html`<${Thumb} doc=${view.doc} px=${440} ratio=${1.75} whole />` : html`<p>${view.error || '這裡會馬上畫出來'}</p>`}</div>${view.notes.length > 0 && html`<${Note} tone="warn">${view.notes.slice(0, 2).join('；')}</${Note}>`}<footer>${!text && html`<${Btn} kind="plain" onClick=${() => { set(EXAMPLE); read(EXAMPLE); }}>看範例</${Btn}>`}<span class="sp" /><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!view.doc} onClick=${() => { close(); s.putDoc(view.doc, { label: '文字變成圖' }); }}>放進畫布</${Btn}></footer></div>`;
}
export const openTextDiagram = (s) => dialog(({ close }) => html`<${TextDiagram} s=${s} close=${close} />`, { bare: true, size: 'm', title: '文字變成圖' });

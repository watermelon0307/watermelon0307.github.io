// 一個區塊的畫面。文字類在這裡；其他種類在 blocks/，用到才載入。
// ed 是編輯器（唯讀時沒有），view 是唯讀時的設定 { onCheck, compact }。
import { html, useRef, useLayoutEffect, useEffect, signal, useMemo } from '../core/lib.mjs';
import { cx, isTouch } from '../core/ui/hooks.mjs';
import { Icon, Skeleton, Guard } from '../core/ui/base.mjs';
import { menu, prompt } from '../core/ui/overlay.mjs';
import { store } from '../core/store.mjs';
import { fmtRelDay } from '../core/time.mjs';
import { RICH_TYPES } from '../fmt/blocks.mjs';
import { draw, mark } from './dom.mjs';
import { Inline } from './inline-view.mjs';
import { TONES, unpackCustom } from './types.mjs';
import { plainOf, fromText } from './inline.mjs';

const PH = { heading: (b) => '標題 ' + b.level, checkbox: () => '要做什麼', bullet: () => '項目', numbered: () => '項目', toggle: () => '摺疊的標題', quote: () => '引用的話', callout: () => '寫下重點' };
export function Text({ b, ed, ph, ...p }) {
  const r = useRef();
  useLayoutEffect(() => { const n = r.current; if (!ed) return; if (n.__c !== b.content) draw(n, b.content, ed.look); else mark(n, b.content); });
  if (!ed) return html`<div class="ed-t" ...${p}><${Inline} content=${b.content} /></div>`;
  return html`<div class="ed-t" data-tid=${b.id} data-ph=${ph || PH[b.type]?.(b) || (isTouch.value ? '輸入文字，或按下面的 ＋' : '輸入文字，或按 / 選一種區塊')} ref=${r} ...${p} />`;
}

const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
const numberText = (n, d) => (d % 3 === 1 ? (n <= 26 ? String.fromCharCode(96 + n) : n) : d % 3 === 2 ? ROMAN[n] || n : n) + '.';
function Mark({ b, n }) { return html`<span class=${cx('ed-m', b.type === 'numbered' && 'is-n')} contenteditable="false">${b.type === 'numbered' ? numberText(n || 1, b.indent || 0) : html`<i class=${'is-' + ((b.indent || 0) % 3)} />`}</span>`; }

function Todo({ b, ed, view, ph }) {
  const task = b.taskId ? store.get(b.taskId) : null, on = task && !task.deletedAt ? task.status === 'done' : !!b.checked, can = ed || view?.onCheck;
  // 待辦那邊勾了，筆記這邊也要跟著存起來（匯出、搜尋時才一致）
  useEffect(() => { if (ed && task && !task.deletedAt && on !== !!b.checked) ed.update(b.id, { checked: on }, { merge: 'check' }); }, [on]);
  useEffect(() => { if (!ed || !task || task.deletedAt || task.title === ed.named) return; const c = ed.get(b.id)?.content; if (c != null && task.title && plainOf(c).trim() !== task.title.trim()) { ed.update(b.id, { content: fromText(task.title) }, { merge: 'title' }); } }, [task?.title]);
  const due = task?.due || b.due;
  return html`<button type="button" class=${cx('ed-ck', on && 'is-on')} contenteditable="false" role="checkbox" aria-checked=${on} aria-label=${on ? '取消完成' : '完成'} disabled=${!can} onMouseDown=${(e) => e.preventDefault()} onClick=${(e) => { e.stopPropagation(); if (ed) ed.check(b.id, !on); else view.onCheck(b.id, !on); }}><${Icon} n="check" /></button>
    <${Text} b=${b} ed=${ed} ph=${ph} />${(task && !task.deletedAt) || due ? html`<span class="ed-due" contenteditable="false">${task && !task.deletedAt && html`<button type="button" tabindex="-1" aria-label="打開這個待辦" onMouseDown=${(e) => e.preventDefault()} onClick=${() => import('../core/ui/object.mjs').then((m) => m.openObject(task))}><${Icon} n="list-checks" />${due ? fmtRelDay(due) : '待辦'}</button>`}${!task && due && fmtRelDay(due)}</span>` : null}`;
}
function Callout({ b, ed, ph }) {
  const t = TONES.find((x) => x[0] === b.tone) || TONES[0];
  const pick = (e) => menu(e, [...TONES.map(([v, label, icon]) => ({ label, icon, checked: b.tone === v, run: () => ed.update(b.id, { tone: v, icon: undefined }) })), '-', { label: '換成表情符號…', icon: 'smile', run: async () => { const v = await prompt({ title: '用哪個表情符號', value: b.icon || '', placeholder: '貼上一個表情符號' }); if (v != null) ed.update(b.id, { icon: v.trim().slice(0, 8) || undefined }); } }], { title: '提示的種類' });
  return html`<button type="button" class="ed-co-i" contenteditable="false" aria-label=${'提示的種類：' + t[1]} disabled=${!ed} onMouseDown=${(e) => e.preventDefault()} onClick=${pick}><${Icon} n=${b.icon || t[2]} /></button><${Text} b=${b} ed=${ed} ph=${ph} />`;
}
const Fold = ({ open, onClick, label, disabled }) => html`<button type="button" class=${cx('ed-fold', open && 'is-open')} contenteditable="false" aria-expanded=${open} aria-label=${label} disabled=${disabled} onMouseDown=${(e) => e.preventDefault()} onClick=${onClick}><${Icon} n="chevron-right" /></button>`;

// 分欄：每一欄是一個小編輯器（或唯讀畫面）
function Columns({ b, ed, view }) {
  const r = useRef(), n = b.cols.length;
  const set = (i, blocks, o) => ed.update(b.id, (x) => ({ cols: x.cols.map((c, k) => (k === i ? { ...c, blocks } : c)) }), { merge: o.merge ? 'col' : undefined, label: o.label });
  // 拖中間的線調整寬度；鍵盤用左右鍵
  const drag = (i) => (e) => {
    e.preventDefault(); const w = r.current.getBoundingClientRect().width, x0 = e.clientX, a = b.cols[i].w, z = b.cols[i + 1].w, t = e.currentTarget; t.setPointerCapture(e.pointerId);
    const mv = (m) => { const d = Math.max(12 - a, Math.min(z - 12, ((m.clientX - x0) / w) * 100)); ed.update(b.id, (q) => ({ cols: q.cols.map((c, k) => (k === i ? { ...c, w: Math.round((a + d) * 10) / 10 } : k === i + 1 ? { ...c, w: Math.round((z - d) * 10) / 10 } : c)) }), { merge: 'colw' }); };
    const up = () => { t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', up); }; t.addEventListener('pointermove', mv); t.addEventListener('pointerup', up);
  };
  const nudge = (i) => (e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (!d) return; e.preventDefault(); const a = b.cols[i].w + d, z = b.cols[i + 1].w - d; if (a < 12 || z < 12) return; ed.update(b.id, { cols: b.cols.map((c, k) => (k === i ? { ...c, w: a } : k === i + 1 ? { ...c, w: z } : c)) }, { merge: 'colw' }); };
  return html`<div class="ed-cols" ref=${r}>${b.cols.map((c, i) => html`<div class="ed-col" key=${i} style=${{ flexGrow: c.w || 1 }}>${ed ? html`<${ed.Nested} blocks=${c.blocks} onChange=${(x, o) => set(i, x, o)} placeholder=${'第 ' + (i + 1) + ' 欄'} label=${'第 ' + (i + 1) + ' 欄'} />` : html`<${Rows} blocks=${c.blocks} view=${view} />`}</div>${ed && i < n - 1 && html`<div class="ed-col-g" key=${'g' + i} role="separator" tabindex="0" aria-orientation="vertical" aria-label="調整欄寬" onPointerDown=${drag(i)} onKeyDown=${nudge(i)} />`}`)}</div>`;
}

// ── 其他種類：用到才載入 ──
const LOAD = {
  media: () => import('./blocks/media.mjs'), code: () => import('./blocks/code.mjs'), table: () => import('./blocks/table.mjs'), graph: () => import('./blocks/graph.mjs'), live: () => import('./blocks/live.mjs'), ink: () => import('./blocks/ink.mjs'), model: () => import('./blocks/model3d.mjs')
};
const FILE = { image: 'media', gallery: 'media', audio: 'media', video: 'media', file: 'media', embed: 'media', code: 'code', terminal: 'code', json: 'code', math: 'code', calc: 'code', raw: 'code', table: 'table', chart: 'graph', mindmap: 'graph', diagram: 'graph', ref: 'live', synced: 'live', dataview: 'live', button: 'live', poll: 'live', form: 'live', timer: 'live', ai: 'live', ink: 'ink', model3d: 'model' };
const loaded = {};
// 開始打字之後、有空的時候先備好，第一次插入程式碼或表格就不用等
export const warm = () => (window.requestIdleCallback || ((f) => setTimeout(f, 800)))(() => { for (const f of ['code', 'table', 'media']) { const s = (loaded[f] ||= signal(null)); if (!s.peek()) LOAD[f]().then((m) => { s.value = m.default; }, () => {}); } import('../nl/index.mjs').catch(() => {}); });
function Lazy({ b, ed, view }) {
  const f = FILE[b.type], s = (loaded[f] ||= signal(null));
  useEffect(() => { if (!s.peek()) LOAD[f]().then((m) => { s.value = m.default; }, (e) => { console.error(e); s.value = { error: e }; }); }, []);
  const m = s.value, V = m?.[b.type];
  if (m?.error) return html`<p class="ed-fail"><${Icon} n="triangle-alert" />這一塊沒有載入成功，內容還在。重新整理再試一次。</p>`;
  return V ? html`<${Guard}><${V} b=${b} ed=${ed} view=${view} up=${ed ? (p, o) => ed.update(b.id, p, o) : undefined} /></${Guard}>` : html`<${Skeleton} h=${b.type === 'image' || b.type === 'embed' ? 180 : 64} />`;
}
function Custom({ x, b, ed }) { const V = x.def.View; return html`<${Guard}><${V} block=${x.block} readOnly=${!ed} api=${ed} update=${(p) => { const { id, indent, type, ...rest } = { ...x.block, ...p }; ed?.update(b.id, { content: JSON.stringify(rest) }); }} /></${Guard}>`; }

export function RowView({ b, n, on, solo, ph, ed, view }) {
  const text = RICH_TYPES.has(b.type), x = !text && unpackCustom(b), st = { '--in': b.indent || 0 };
  const cls = cx('ed-b', text ? 'is-' + b.type : 'is-box is-' + (x ? 'custom' : b.type), b.type === 'heading' && 'lv-' + b.level, on && 'is-on', b.color && 'c-' + b.color, b.bg && 'has-bg g-' + b.bg, b.align && 'al-' + b.align, b.locked && 'is-locked', solo && 'is-solo', b.type === 'callout' && 'tone-' + b.tone, b.type === 'checkbox' && b.checked && 'is-done');
  if (!text) return html`<div class=${cls} data-id=${b.id} style=${st} contenteditable=${ed ? 'false' : undefined}>${b.type === 'divider' ? html`<div class="ed-hr" role="separator" onClick=${ed && (() => ed.pick([b.id]))}><hr class=${b.style ? 'is-' + b.style : ''} /></div>` : b.type === 'columns' ? html`<${Columns} b=${b} ed=${ed} view=${view} />` : x ? html`<${Custom} x=${x} b=${b} ed=${ed} />` : html`<${Lazy} b=${b} ed=${ed} view=${view} />`}${b.locked && ed && html`<span class="ed-lock"><${Icon} n="lock" /></span>`}</div>`;
  const body = b.type === 'checkbox' ? html`<${Todo} b=${b} ed=${ed} view=${view} ph=${ph} />`
    : b.type === 'callout' ? html`<${Callout} b=${b} ed=${ed} ph=${ph} />`
    : b.type === 'bullet' || b.type === 'numbered' ? html`<${Mark} b=${b} n=${n} /><${Text} b=${b} ed=${ed} ph=${ph} />`
    : b.type === 'toggle' ? html`<${Fold} open=${b.open !== false} label=${b.open !== false ? '收起來' : '展開'} disabled=${!ed && !view?.fold} onClick=${() => (ed ? ed.update(b.id, { open: b.open === false }) : view.fold(b.id))} /><${Text} b=${b} ed=${ed} ph=${ph} />`
    : b.type === 'heading' ? html`${(ed || view?.fold) && html`<${Fold} open=${!b.folded} label=${b.folded ? '展開這一節' : '收起這一節'} onClick=${() => (ed ? ed.update(b.id, { folded: b.folded ? undefined : true }) : view.fold(b.id))} />`}<${Text} b=${b} ed=${ed} ph=${ph} role="heading" aria-level=${b.level} />`
    : html`<${Text} b=${b} ed=${ed} ph=${ph} />`;
  return html`<div class=${cls} data-id=${b.id} style=${st}>${body}${b.locked && ed && html`<span class="ed-lock" contenteditable="false" title="鎖起來了"><${Icon} n="lock" /></span>`}</div>`;
}
let Rows = () => null;
export const setRows = (f) => { Rows = f; };
export const useFolds = () => useMemo(() => signal(new Map()), []);

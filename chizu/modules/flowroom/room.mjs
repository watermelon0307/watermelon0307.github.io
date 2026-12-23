// 編輯一張圖：左邊文字、右邊畫布（手機上下排）。改哪一邊，另一邊都跟著變。
import { html, useState, useEffect, useRef, useMemo } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Seg, menu, copyText, toast, useLatest, cx } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { Board } from '../canvas/board.mjs';
import { nameOf } from '../canvas/side.mjs';
import { readText, readDoc, isMermaid } from '../canvas/diagram/index.mjs';
import { textToPatches, docToText, sameDiagram } from '../canvas/diagram/sync.mjs';
import { ArrowKeys, tabArrow, askChart } from './words.mjs';
import { HINT } from './samples.mjs';

const WAIT = 260, NAMES = { flow: '流程圖', sequence: '循序圖', class: '類別圖', state: '狀態圖', mind: '心智圖' };
const textOf = (s) => docToText(s.surface.getDoc(), { style: s.obj.textStyle || 'arrows', dir: s.dir, titleOf: nameOf });

function TextPane({ s, small, onClose }) {
  const o = store.get(s.id), style = o?.textStyle || 'arrows', area = useRef(), timer = useRef(0), writing = useRef(false);
  // 上次打的字如果和現在的圖是同一張，就用原本打的（留著自己的換行和註解）
  const [text, set] = useState(() => (o.source && sameDiagram(readText(o.source), readDoc(s.surface.getDoc(), { dir: s.dir, titleOf: nameOf })) ? o.source : textOf(s))), [notes, setNotes] = useState([]), [busy, setBusy] = useState(false), latest = useLatest(text);
  const save = (patch) => store.update(s.id, patch, { undo: false, label: '改文字' });
  const apply = (v) => {
    timer.current = 0; if (!s.surface) return;
    const now = store.peek(s.id), r = textToPatches(v, s.surface.getDoc(), { auto: now.autoLayout !== false, titleOf: nameOf }), dir = r.d?.dir || 'TB'; setNotes(r.notes); if (!r.patches) { if (v.trim()) setNotes(['還看不出步驟，用箭頭把它們連起來']); return; }
    writing.current = true; if (r.patches.length) s.surface.commit(r.patches, '改文字'); queueMicrotask(() => { writing.current = false; });
    save({ source: v, dir, ...(isMermaid(v) !== (now.textStyle === 'mermaid') ? { textStyle: isMermaid(v) ? 'mermaid' : 'arrows' } : {}) });
    if (r.patches.some((p) => p.op !== 'set')) s.surface.fit(undefined, { ms: 180, maxZoom: 1.1 });
  };
  const write = (v) => { set(v); clearTimeout(timer.current); timer.current = setTimeout(() => apply(v), WAIT); };
  useEffect(() => () => { if (timer.current) { clearTimeout(timer.current); apply(latest.current); } }, []);
  // 圖在畫布上被改了，文字跟著改。只是搬位置、換顏色的話，打的字原樣留著
  useEffect(() => s.surface.on('doc', () => { if (writing.current || timer.current) return; const d = readDoc(s.surface.getDoc(), { dir: s.dir, titleOf: nameOf }); if (sameDiagram(readText(latest.current), d)) return; const v = textOf(s); set(v); setNotes([]); save({ source: v }); }), [s]);
  const kind = useMemo(() => { try { return readText(text)?.type || 'flow'; } catch { return 'flow'; } }, [text]);
  const change = (v) => { save({ textStyle: v }); const t = docToText(s.surface.getDoc(), { style: v, dir: s.dir, titleOf: nameOf }); set(t); save({ source: t }); };
  const tidy = async () => { setBusy(true); const v = await askChart(text); setBusy(false); if (v) write(v); };
  return html`<section class="fr-text" aria-label="文字"><header>${kind === 'flow' ? html`<${Seg} size="s" label="寫法" value=${style} onChange=${change} options=${[{ v: 'arrows', label: '箭頭' }, { v: 'mermaid', label: 'Mermaid' }]} />` : html`<b>${NAMES[kind]}</b>`}<span class="sp" />
      <${IconBtn} n="copy" label="複製文字" disabled=${!text.trim()} onClick=${async () => { await copyText(text); toast('複製好了', { icon: 'check' }); }} /><${IconBtn} n=${small ? 'chevron-down' : 'panel-left-close'} label="收起文字" onClick=${onClose} /></header>
    <textarea ref=${area} class="fr-ta" value=${text} readonly=${s.readOnly} spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="用文字寫流程" placeholder=${HINT} onInput=${(e) => write(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === 'Escape') e.currentTarget.blur(); else tabArrow(e, style === 'arrows' && kind === 'flow' && !s.readOnly); }} />
    ${notes.length > 0 && html`<p class="fr-note" role="status"><${Icon} n="info" size=${16} />${notes[0]}${notes.length > 1 ? `（還有 ${notes.length - 1} 個）` : ''}</p>`}
    ${!s.readOnly && style === 'arrows' && kind === 'flow' && html`<${ArrowKeys} area=${area} />`}${!s.readOnly && aiReady() && text.trim().length > 12 && html`<${Btn} size="s" icon="sparkle" busy=${busy} onClick=${tidy}>請芝芝整理成流程</${Btn}>`}</section>`;
}

const DIRS = [['TB', '由上往下', 'arrow-down'], ['LR', '由左往右', 'arrow-right'], ['BT', '由下往上', 'arrow-up'], ['RL', '由右往左', 'arrow-left']];
const tidy = (s, dir = s.dir) => { store.update(s.id, { autoLayout: true, dir }, { undo: false, label: '排版' }); s.relayout({ dir }); s.surface.fit(undefined, { ms: 240, maxZoom: 1.1 }); };
const layoutItems = (s) => { const auto = s.obj.autoLayout !== false; return [...DIRS.map(([v, label, icon]) => ({ label, icon, checked: s.dir === v, run: () => tidy(s, v) })), '-', { label: '自動排版', checked: auto, run: () => (auto ? store.update(s.id, { autoLayout: false }, { undo: false }) : tidy(s)) }]; };
/** 方向和自動排版。自己搬過位置就不再自動排，按「排整齊」恢復 */
function Layout({ s, tight, text, onText }) {
  const o = store.get(s.id), auto = o.autoLayout !== false, dir = o.dir || 'TB', save = (p) => store.update(s.id, p, { undo: false, label: '排版' });
  useEffect(() => s.surface.on('change', ({ label }) => { if (label === '移動' && store.peek(s.id).autoLayout !== false) save({ autoLayout: false }); }), [s]);
  return html`${!s.readOnly && !auto && (tight ? html`<${IconBtn} n="wand-2" label="排整齊" onClick=${() => tidy(s)} />` : html`<${Btn} size="s" kind="plain" icon="wand-2" onClick=${() => tidy(s)}>排整齊</${Btn}>`)}${!tight && !s.readOnly && html`<${IconBtn} n=${DIRS.find((d) => d[0] === dir)?.[2] || 'arrow-down'} label="方向" onClick=${(e) => menu(e.currentTarget, layoutItems(s))} />`}${!text && html`<${IconBtn} n="text-cursor-input" label="打開文字" onClick=${onText} />`}`;
}
const Hold = ({ s, set }) => { useEffect(() => { set(s); return () => set(null); }, [s]); return null; };

export function Room({ id, back }) {
  const pane = usePane(), small = pane.size === 'narrow', tight = pane.size !== 'wide', [open, setOpen] = useState(() => (small ? !store.peek(id).count : settings.peek('flowroom.text', true))), [s, set] = useState(null), show = (v) => { setOpen(v); if (!small) settings.set('flowroom.text', v); };
  useEffect(() => { if (s?.surface) requestAnimationFrame(() => s.surface?.fit(undefined, { ms: 160, maxZoom: 1.1 })); }, [open, small, !!s]);
  return html`<div class=${cx('fr-room', small && 'is-small', open && 'has-text')}><div class="fr-board"><${Board} id=${id} back=${back} tools=${small && open ? false : ['select', 'shape', 'text', 'sticky', 'connect', 'more']} tight=${tight} extraItems=${tight && s && !s.readOnly ? () => [{ label: '方向', icon: 'arrow-down', sub: layoutItems(s) }] : undefined} extra=${s && html`<${Layout} s=${s} tight=${tight} text=${open} onText=${() => show(true)} />`}>${(now) => html`<${Hold} s=${now} set=${set} />`}</${Board}></div>
    ${open && s?.surface && html`<${TextPane} s=${s} small=${small} onClose=${() => show(false)} />`}</div>`;
}

// 手寫：平滑、有粗細的筆跡。觸控筆隨時可以寫；手指與滑鼠先按「開始畫」，平常滑過去還是捲動頁面。
// 存法 strokes:[{ b 筆種, c 顏色, s 粗細, p:[x, y, 筆壓, …] }]，座標以「紙寬 1000」為準，換到別的寬度照比例縮放。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { cx, useOutside } from '../../core/ui/hooks.mjs';
import { Btn, Icon } from '../../core/ui/base.mjs';
import { menu } from '../../core/ui/overlay.mjs';
import { smoothInput, simplify, strokeOutline, outlinePath, toPoints, toFlat, cutStroke, brushOf } from '../../canvas/ink.mjs';
import { defineBlock } from '../registry.mjs';
import { Box, Tool, HeightGrip, unpick } from './kit.mjs';

const W = 1000, COLORS = [['ink', '黑'], ['strawberry', '紅'], ['caramel', '橘'], ['matcha', '綠'], ['sea', '藍'], ['taro', '紫'], ['cocoa', '棕']], SIZES = [[3, '細'], [6, '中'], [11, '粗']], PAPER = [['', '空白'], ['line', '橫線'], ['grid', '方格'], ['dot', '點']];
const fillOf = (s) => (s.b === 'highlighter' ? `var(--${s.c === 'ink' ? 'cheese' : s.c})` : s.c === 'ink' || !s.c ? 'var(--ink)' : `var(--${s.c}-ink)`);
const outlineOf = (pts, s) => { const b = brushOf(s.b); return outlinePath(strokeOutline(pts, { size: s.b === 'highlighter' ? s.s * 4 : s.s, thinning: b.thinning, taper: s.b !== 'highlighter' })); };
const drawn = new WeakMap();                                                   // 畫過的筆畫不重算外框
const pathOf = (s) => { let d = drawn.get(s); if (!d) { d = outlineOf(toPoints(s.p), s); drawn.set(s, d); } return d; };
export const Strokes = ({ list }) => list.map((s, i) => html`<path key=${i} d=${pathOf(s)} fill=${fillOf(s)} opacity=${brushOf(s.b).opacity} />`);
/** 不放畫面，直接給一張 SVG（卡片預覽、匯出） */
export const inkSvg = (b) => ({ w: W, h: Math.round((b.h || 240) * (W / 720)), body: (b.strokes || []).map((s) => `<path d="${pathOf(s)}" fill="${fillOf(s)}" opacity="${brushOf(s.b).opacity}"/>`).join('') });

function InkBlock({ block, update, api, readOnly, selected }) {
  const box = useRef(), svg = useRef(), wet = useRef(), ring = useRef(), [on, setOn] = useState(false), [tool, setTool] = useState('pen'), [color, setColor] = useState('ink'), [size, setSize] = useState(6), [live, setLive] = useState(null), [penHere, setPen] = useState(false);
  const strokes = block.strokes || [], full = live ?? (block.h || 240), state = useRef({}), now = () => api.block?.(block.id)?.strokes || strokes;
  Object.assign(state.current, { on, tool, color, size, readOnly });
  useOutside({ get current() { return box.current?.closest('.eb'); } }, () => { setOn(false); setPen(false); }, on || penHere);
  const put = (next, label) => update({ strokes: next }, { label }), begin = () => { setOn(true); unpick(box.current); };
  useEffect(() => {
    const el = svg.current; if (!el || readOnly) return undefined;
    let raw = null, id = null, rub = null, k = 1, style = null, left = 0, top = 0;
    const at = (e) => ({ x: (e.clientX - left) * k, y: (e.clientY - top) * k, p: e.pointerType === 'pen' ? e.pressure : undefined });
    const down = (e) => {
      const s = state.current, pen = e.pointerType === 'pen';
      if (e.button > 0 && e.button !== 5 || (!s.on && !pen) || id !== null) return;
      e.preventDefault(); e.stopPropagation();
      if (pen && !s.on) { setPen(true); unpick(el); }
      const r = el.getBoundingClientRect(); left = r.left; top = r.top; k = W / r.width; id = e.pointerId; el.setPointerCapture(id); box.current.focus({ preventScroll: true });                             // 焦點留在紙上，⌘Z 才接得到
      if (s.tool === 'eraser' || e.button === 5) { rub = { list: now(), last: at(e), hit: false }; erase(at(e)); } else { style = { b: s.tool, c: s.color, s: s.size }; raw = [at(e)]; paint(false); }
    };
    const erase = (p) => {                                                      // 只擦掉碰到的那一小段，其餘留著
      const R = 16; let changed = false;
      const next = rub.list.flatMap((s) => { const parts = cutStroke(toPoints(s.p), rub.last, p, R + s.s / 2); if (!parts) return [s]; changed = true; return parts.filter((x) => x.length > 1).map((x) => ({ ...s, p: toFlat(x) })); });
      rub.last = p;
      if (changed) { rub.list = next; rub.hit = true; el.querySelector('.eb-ink-s').innerHTML = next.map((s) => `<path d="${pathOf(s)}" fill="${fillOf(s)}" opacity="${brushOf(s.b).opacity}"/>`).join(''); }
      const c = ring.current; c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); c.style.display = '';
    };
    const paint = (last) => { const pts = smoothInput(raw, { size: style.s, simulate: raw[0].p === undefined, last }), w = wet.current; w.setAttribute('d', outlineOf(pts, style)); w.setAttribute('fill', fillOf(style)); w.setAttribute('opacity', brushOf(style.b).opacity); return pts; };
    const move = (e) => { if (e.pointerId !== id) return; const all = e.getCoalescedEvents?.() || []; for (const x of all.length ? all : [e]) { if (rub) erase(at(x)); else raw.push(at(x)); } if (!rub) paint(false); };
    const up = (e) => {
      if (e.pointerId !== id) return; id = null; ring.current.style.display = 'none';
      if (rub) { if (rub.hit) put(rub.list, '擦掉筆跡'); rub = null; return; }
      const pts = paint(true), flat = toFlat(simplify(pts, 0.35)), s = { ...style, p: flat.length >= 6 ? flat : toFlat([pts[0], { ...pts[0], x: pts[0].x + 0.1 }]) };
      put([...now(), s], '手寫'); raw = null; wet.current.setAttribute('d', '');
    };
    // iPad 的觸控筆也會觸發捲動，要在 touchstart 就擋下來
    const touch = (e) => { if (state.current.on || [...e.changedTouches].some((t) => t.touchType === 'stylus')) e.preventDefault(); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('touchstart', touch, { passive: false }); el.addEventListener('touchmove', touch, { passive: false });
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('touchstart', touch); el.removeEventListener('touchmove', touch); };
  }, [readOnly]);
  const width = box.current?.clientWidth || 720, bar = !readOnly && (on || penHere), blank = !strokes.length && !bar, h = blank ? 60 : full, rows = Math.round((h / width) * W) || 333;      // 還沒畫之前先收成一條，不佔一大塊空白
  const brush = (v, n, label) => html`<${Tool} n=${n} label=${label} on=${tool === v} onClick=${() => setTool(v)} />`;
  return html`<${Box} kind="ink" class=${cx(bar && 'is-on', block.paper && 'p-' + block.paper)} ...${{ selected, readOnly }} tools=${!bar && !blank && html`<${Tool} n="pencil" label="開始畫" text="開始畫" onClick=${begin} /><${Tool} n="grid-3x3" label="紙張" onClick=${(e) => menu(e.currentTarget, PAPER.map(([v, label]) => ({ label, checked: (block.paper || '') === v, run: () => update({ paper: v || undefined }, { label: '換紙張' }) })))} />`}>
    <div ref=${box} class="eb-pad" tabindex="-1" onKeyDown=${(e) => { if (e.key === 'Escape' && bar) { e.preventDefault(); setOn(false); setPen(false); } }} data-live=${bar ? '' : undefined} style=${{ height: h + 'px' }}><svg ref=${svg} viewBox=${`0 0 ${W} ${rows}`} preserveAspectRatio="xMinYMin meet" role="img" aria-label="手寫內容" style=${{ touchAction: on ? 'none' : 'pan-y', cursor: on ? 'crosshair' : undefined }} onDblClick=${() => !readOnly && begin()}>
        <g class="eb-ink-s"><${Strokes} list=${strokes} /></g><path ref=${wet} /><circle ref=${ring} r="16" class="eb-ink-r" style="display:none" /></svg>
      ${!readOnly && blank && html`<div class="eb-pad-0"><${Icon} n="pen-tool" /><span>手寫</span><${Btn} size="s" data-enter="" onClick=${begin}>開始畫</${Btn}></div>`}</div>
    ${bar && html`<div class="eb-pad-b" role="toolbar" aria-label="畫筆"><div>${brush('pen', 'pen-tool', '筆')}${brush('highlighter', 'highlighter', '螢光筆')}${brush('eraser', 'eraser', '橡皮擦')}</div>
      <div class="is-ink">${COLORS.map(([v, label]) => html`<button type="button" key=${v} class=${cx('eb-dot', color === v && 'is-on')} aria-label=${label} aria-pressed=${color === v} title=${label} style=${{ '--d': v === 'ink' ? 'var(--ink)' : `var(--${v}-ink)` }} onClick=${() => { setColor(v); if (tool === 'eraser') setTool('pen'); }} />`)}<i />
        ${SIZES.map(([v, label]) => html`<button type="button" key=${v} class=${cx('eb-wt', size === v && 'is-on')} aria-label=${label} aria-pressed=${size === v} title=${label} onClick=${() => setSize(v)}><i style=${{ '--w': Math.min(14, v + 2) + 'px' }} /></button>`)}</div>
      <div class="is-end"><${Tool} n="undo-2" label="拿掉最後一筆" disabled=${!strokes.length} onClick=${() => put(now().slice(0, -1), '拿掉一筆')} /><${Tool} n="trash-2" label="清空" disabled=${!strokes.length} onClick=${() => put([], '清空手寫')} /><${Btn} size="s" onClick=${() => { setOn(false); setPen(false); }}>完成</${Btn}></div></div>`}
    ${!readOnly && !blank && html`<${HeightGrip} h=${h} min=${120} max=${1600} onLive=${setLive} onDone=${(v) => update({ h: v }, { label: '調整高度', merge: 'h' + block.id })} />`}</${Box}>`;
}
defineBlock({ type: 'ink', name: '手寫', group: 'visual', icon: 'pen-tool', keywords: 'ink draw handwriting pencil 畫圖 塗鴉 手繪 簽名 觸控筆', View: InkBlock, toText: (b) => b.title || '' });

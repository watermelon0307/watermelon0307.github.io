// 手寫筆記：一進來就能寫的紙。筆跡存成 ink 區塊（和編輯器的手寫同一種），換成普通筆記、匯出、讀字都通用。
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { Btn, IconBtn, menu, toast, download, cx } from '../../../core/ui.mjs';
import { settings } from '../../../core/settings.mjs';
import { readTheme, themeNow, themeOf } from '../../../core/theme.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { smoothInput, simplify, strokeOutline, outlinePath, toPoints, toFlat, cutStroke, brushOf } from '../../../canvas/ink.mjs';
import { Strokes, inkSvg } from '../../../editor/blocks/ink.mjs';
import { useGroups, useWide, Text, blank, orEmpty } from './kit.mjs';

const W = 1000, PAGE = 1018, COLORS = [['ink', '黑'], ['sea', '藍'], ['strawberry', '紅'], ['matcha', '綠'], ['taro', '紫'], ['caramel', '橘']], SIZES = [[3, '細'], [6, '中'], [11, '粗']], PAPER = [['', '空白'], ['line', '橫線'], ['grid', '方格'], ['dot', '點']];
const fillOf = (s) => (s.b === 'highlighter' ? `var(--${s.c === 'ink' ? 'cheese' : s.c})` : s.c === 'ink' ? 'var(--ink)' : `var(--${s.c}-ink)`);
const shape = (pts, s) => { const b = brushOf(s.b); return outlinePath(strokeOutline(pts, { size: s.b === 'highlighter' ? s.s * 4 : s.s, thinning: b.thinning, taper: s.b !== 'highlighter' })); };
export const newPage = (paper = settings.peek('notes.type.paper', 'line')) => newBlock('ink', { strokes: [], h: PAGE, paper });

export default function Ink({ note, save, apiRef, readOnly }) {
  const box = useRef(), [of, put] = useGroups(note, save, ['text', 'ink'], (b) => (b.type === 'ink' ? 'ink' : 'text')), kept = useRef(null), pages = of('ink').length ? of('ink') : [(kept.current ||= newPage())], text = of('text');
  const [pen, set] = useState(() => ({ tool: 'pen', color: 'ink', size: 6, finger: settings.peek('notes.type.finger', true) })), hist = useRef({ past: [], next: [] }).current, [, tick] = useState(0), notes = useRef(null); useWide(box, 900);
  const write = (id, strokes, label = '手寫') => { let l = pages.map((b) => (b.id === id ? { ...b, strokes } : b)); if (!readOnly && nearEnd(l.at(-1))) l = [...l, newPage(l.at(-1).paper)]; put('ink', l, { label }); };
  const draw = (id, strokes, label) => { hist.past.push([id, pages.find((b) => b.id === id)?.strokes || []]); hist.next = []; if (hist.past.length > 200) hist.past.shift(); write(id, strokes, label); };
  const step = (from, to) => { const x = hist[from].pop(); if (!x) return; const cur = pages.find((b) => b.id === x[0]); if (cur) { hist[to].push([x[0], cur.strokes]); write(x[0], x[1], from === 'past' ? '復原筆跡' : '重做筆跡'); } tick((n) => n + 1); };
  // 用過觸控筆之後，手指就改成捲動，手掌碰到才不會畫到
  const seen = () => { if (pen.finger && !settings.peek('notes.type.penSeen', false)) { settings.set('notes.type.penSeen', true); set((p) => ({ ...p, finger: false })); settings.set('notes.type.finger', false); toast('用筆寫字，手指用來捲動。想用手指寫，按工具列最右邊那顆。', { ms: 5000 }); } };
  useEffect(() => { apiRef.current = { focus: () => box.current?.querySelector('svg')?.focus(), scrollTo: (id) => box.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView() }; return () => { apiRef.current = null; }; }, []);
  const papers = (e) => menu(e.currentTarget, PAPER.map(([v, label]) => ({ label, checked: (pages[0].paper || '') === v, run: () => { settings.set('notes.type.paper', v); put('ink', pages.map((b) => ({ ...b, paper: v || undefined })), { label: '換紙張' }); } })), { title: '紙張' });
  const pageMenu = (b, i) => (e) => menu(e.currentTarget, [{ label: '存成圖片', icon: 'download', disabled: !b.strokes?.length, run: () => savePage(b, `${note.title || '手寫'} ${i + 1}`) }, { label: '在後面加一頁', icon: 'file-plus', run: () => put('ink', [...pages.slice(0, i + 1), newPage(b.paper), ...pages.slice(i + 1)], { label: '加一頁' }) }, '-', { label: '擦掉這一頁', icon: 'eraser', disabled: !b.strokes?.length, run: () => { draw(b.id, [], '擦掉一頁'); toast('擦掉了', { undo: true }); } }, pages.length > 1 && { label: '拿掉這一頁', icon: 'trash-2', danger: true, run: () => { put('ink', pages.filter((x) => x.id !== b.id), { label: '拿掉一頁' }); toast('拿掉了', { undo: true }); } }].filter(Boolean));
  const typed = text.some((b) => !blank(b)), [words, setWords] = useState(false), tool = (v, n, label) => html`<${IconBtn} n=${n} label=${label} on=${pen.tool === v} onClick=${() => set((p) => ({ ...p, tool: v }))} />`;
  return html`<div class="ntty-ink" ref=${box}>
    ${!readOnly && html`<div class="ntty-pens" role="toolbar" aria-label="畫筆">${tool('pen', 'pen-tool', '鋼筆')}${tool('pencil', 'pencil', '鉛筆')}${tool('highlighter', 'highlighter', '螢光筆')}${tool('eraser', 'eraser', '橡皮擦')}<hr />
      ${COLORS.map(([v, label]) => html`<button type="button" key=${v} class=${cx('ntty-dot', pen.color === v && 'is-on')} aria-label=${label} aria-pressed=${pen.color === v} style=${{ '--d': v === 'ink' ? 'var(--ink)' : `var(--${v}-ink)` }} onClick=${() => set((p) => ({ ...p, color: v, tool: p.tool === 'eraser' ? 'pen' : p.tool }))} />`)}<hr />
      ${SIZES.map(([v, label]) => html`<button type="button" key=${v} class=${cx('ntty-wt', pen.size === v && 'is-on')} aria-label=${label} aria-pressed=${pen.size === v} onClick=${() => set((p) => ({ ...p, size: v }))}><i style=${{ '--w': v + 1 + 'px' }} /></button>`)}<hr />
      <${IconBtn} n="undo-2" label="復原" disabled=${!hist.past.length} onClick=${() => step('past', 'next')} /><${IconBtn} n="redo-2" label="重做" disabled=${!hist.next.length} onClick=${() => step('next', 'past')} /><${IconBtn} n="grid-3x3" label="紙張" onClick=${papers} />
      <${IconBtn} n="hand" label=${pen.finger ? '手指在寫字，按一下改成捲動' : '手指在捲動，按一下改成寫字'} on=${!pen.finger} onClick=${() => { set((p) => ({ ...p, finger: !p.finger })); settings.set('notes.type.finger', !pen.finger); }} /></div>`}
    ${typed || words ? html`<div class="ntty-typed"><${Text} note=${note} blocks=${orEmpty(text)} readOnly=${readOnly} apiRef=${notes} placeholder="打字" onChange=${(l, i) => put('text', l, i)} /></div>` : null}
    ${pages.map((b, i) => html`<${Paper} key=${b.id} ...${{ b, pen, readOnly }} onPen=${seen} onDraw=${(s, label) => draw(b.id, s, label)}>${!readOnly && html`<footer><span>${pages.length > 1 ? `${i + 1} / ${pages.length}` : ''}</span><${IconBtn} n="ellipsis" label=${`第 ${i + 1} 頁的選單`} size="s" onClick=${pageMenu(b, i)} /></footer>`}</${Paper}>`)}
    ${!readOnly && html`<div class="ntty-acts is-mid"><${Btn} size="s" kind="plain" icon="file-plus" onClick=${() => put('ink', [...pages, newPage(pages.at(-1).paper)], { label: '加一頁' })}>加一頁</${Btn}>${!typed && !words && html`<${Btn} size="s" kind="plain" icon="type" onClick=${() => { setWords(true); setTimeout(() => notes.current?.focus(), 80); }}>打字</${Btn}>`}</div>`}</div>`;
}
/** 最後一頁寫到底下了：先把下一頁準備好 */
const nearEnd = (b) => { const s = b?.strokes?.at(-1); if (!s) return false; const limit = (b.h * W / 720) * .88; for (let i = 1; i < s.p.length; i += 3) if (s.p[i] > limit) return true; return false; };

function Paper({ b, pen, readOnly, onDraw, onPen, children }) {
  const svg = useRef(), wet = useRef(), ring = useRef(), st = useRef({}), rows = Math.round((b.h || PAGE) * W / 720); Object.assign(st.current, { b, pen, onDraw, onPen });
  useEffect(() => {
    const el = svg.current; if (readOnly) return undefined;
    let raw = null, id = null, rub = null, style = null, k = 1, left = 0, top = 0; const touches = new Map(), scroller = el.closest('.cz-pb');
    const at = (e) => ({ x: (e.clientX - left) * k, y: (e.clientY - top) * k, p: e.pointerType === 'pen' ? e.pressure : undefined }), clear = () => { raw = null; rub = null; id = null; wet.current.setAttribute('d', ''); ring.current.style.display = 'none'; };
    const paint = (last) => { const pts = smoothInput(raw, { size: style.s, simulate: raw[0].p === undefined, last }), w = wet.current; w.setAttribute('d', shape(pts, style)); w.setAttribute('fill', fillOf(style)); w.setAttribute('opacity', brushOf(style.b).opacity); return pts; };
    const erase = (p) => { let hit = false; const next = rub.list.flatMap((s) => { const parts = cutStroke(toPoints(s.p), rub.last, p, 16 + s.s / 2); if (!parts) return [s]; hit = true; return parts.filter((x) => x.length > 1).map((x) => ({ ...s, p: toFlat(x) })); }); rub.last = p; if (hit) { rub.list = next; rub.hit = true; el.querySelector('g').innerHTML = inkSvg({ ...st.current.b, strokes: next }).body; } ring.current.setAttribute('cx', p.x); ring.current.setAttribute('cy', p.y); ring.current.style.display = ''; };
    const down = (e) => {
      const { pen: p, b: now } = st.current, touch = e.pointerType === 'touch'; if (e.pointerType === 'pen') st.current.onPen();
      if (touch) { touches.set(e.pointerId, e.clientY); if (touches.size > 1) { clear(); return; } if (!p.finger) return; }                  // 兩指是捲動，不是寫字
      if ((e.button > 0 && e.button !== 5) || id !== null) return; e.preventDefault(); const r = el.getBoundingClientRect(); left = r.left; top = r.top; k = W / r.width; id = e.pointerId; try { el.setPointerCapture(id); } catch { /* 指標已經放開 */ }
      if (p.tool === 'eraser' || e.button === 5) { rub = { list: now.strokes || [], last: at(e), hit: false }; erase(at(e)); } else { style = { b: p.tool, c: p.color, s: p.size }; raw = [at(e)]; paint(false); }
    };
    const move = (e) => {
      if (touches.has(e.pointerId)) { const was = touches.get(e.pointerId); touches.set(e.pointerId, e.clientY); if (touches.size > 1) { scroller?.scrollBy(0, (was - e.clientY) / touches.size); return; } }
      if (e.pointerId !== id) return; const all = e.getCoalescedEvents?.() || []; for (const x of all.length ? all : [e]) { if (rub) erase(at(x)); else raw?.push(at(x)); } if (raw) paint(false);
    };
    const up = (e) => {
      touches.delete(e.pointerId); if (e.pointerId !== id) return; const { b: now, onDraw: done } = st.current;
      if (rub) { if (rub.hit) done(rub.list, '擦掉筆跡'); clear(); return; } if (!raw) { clear(); return; }
      const pts = paint(true), flat = toFlat(simplify(pts, .35)); done([...(now.strokes || []), { ...style, p: flat.length >= 6 ? flat : toFlat([pts[0], { ...pts[0], x: pts[0].x + .1 }]) }]); clear();
    };
    const cancel = (e) => { touches.delete(e.pointerId); if (e.pointerId === id) clear(); }, stylus = (e) => { if (st.current.pen.finger || [...e.changedTouches].some((t) => t.touchType === 'stylus')) e.preventDefault(); };
    const on = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel }; for (const [n, f] of Object.entries(on)) el.addEventListener(n, f); el.addEventListener('touchstart', stylus, { passive: false }); el.addEventListener('touchmove', stylus, { passive: false });
    return () => { for (const [n, f] of Object.entries(on)) el.removeEventListener(n, f); el.removeEventListener('touchstart', stylus); el.removeEventListener('touchmove', stylus); };
  }, [readOnly]);
  return html`<article class=${cx('ntty-page', b.paper && 'p-' + b.paper)} data-id=${b.id}><svg ref=${svg} tabindex="0" viewBox=${`0 0 ${W} ${rows}`} role="img" aria-label=${b.strokes?.length ? `手寫，${b.strokes.length} 筆` : '空白的紙，直接寫'} style=${{ touchAction: readOnly || !pen.finger ? 'pan-y pinch-zoom' : 'none' }}><g><${Strokes} list=${b.strokes || []} /></g><path ref=${wet} /><circle ref=${ring} r="16" class="ntty-ring" style="display:none" /></svg>${children}</article>`;
}
async function savePage(b, name) {
  // 圖片的底是白紙：夜晚的墨水是淺色的，照抄會看不見，一律用白天那一套
  const { w, h, body } = inkSvg(b), css = readTheme(themeOf(themeNow.peek()), 'light'), src = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 1.6}" height="${h * 1.6}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#fff"/>${body.replace(/var\((--[\w-]+)\)/g, (_, v) => css(v) || '#222')}</svg>`;
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
  try { await img.decode(); const c = document.createElement('canvas'); c.width = w * 1.6; c.height = h * 1.6; c.getContext('2d').drawImage(img, 0, 0); download(await new Promise((ok) => c.toBlob(ok, 'image/png')), name + '.png'); } catch { toast('圖片沒有存成功，再試一次', { tone: 'bad' }); }
}

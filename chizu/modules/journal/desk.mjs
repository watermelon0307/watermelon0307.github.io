// 正在寫的那一頁：點空白就寫字、拖著移動、角落轉大轉小、兩指縮放旋轉、手寫和橡皮擦、鍵盤微調。
import { html, useState, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Icon, cx, useLatest } from '../../core/ui.mjs';
import { smoothInput, inkFrom, inkPath, strokeTouched, inkPoints } from '../../canvas/ink.mjs';
import { W, H, TOP, pageOf, elsOf, setEls, addEl, editEl, dropEl, copyEl, textEl, snap, make, isBlank, lastPaper, addPhotos } from './data.mjs';
import { Paper, css, textCSS, lead } from './page.mjs';

const clamp = (n, a, b) => Math.max(a, Math.min(b, n)), NAMES = { text: '文字', photo: '照片', sticker: '貼紙', tape: '紙膠帶', ink: '手寫', live: '那天的事' };
export const nameOf = (e) => (e.type === 'text' ? `文字「${(e.text || e.hint || '').slice(0, 12)}」` : NAMES[e.type]);
/** 變大變小、轉：各種元件的規則不一樣（文字改字級和寬、膠帶只改長度） */
export function scaled(e, f, dr = 0) {
  const r = Math.round((e.r || 0) + dr), cx0 = e.x + e.w / 2, cy0 = e.y + (e.h || 0) / 2; let w = e.w * f, h = (e.h || 0) * f; if (e.type === 'tape') h = e.h; const min = e.type === 'text' ? 60 : e.type === 'tape' ? 30 : 20; if (w < min) { h *= min / w; w = min; } if (w > W * 1.4) { h *= (W * 1.4) / w; w = W * 1.4; } if (e.type === 'tape') h = e.h;
  const p = { w: Math.round(w), h: Math.round(h), r: ((r + 540) % 360) - 180, x: Math.round(cx0 - w / 2), y: Math.round(cy0 - h / 2) }; if (e.type === 'text' || e.type === 'live') p.size = Math.round(clamp(e.size * (w / e.w), 12, 96)); if (Math.abs(p.r) < 3) p.r = 0; return p;
}

export function Desk({ date, k, ui, setUi, onFlip, mood, ghost, active }) {
  const j = pageOf(date), root = useRef(), refs = useRef(new Map()), ink = useRef(), [tmp, setTmp] = useState(null), [over, setOver] = useState(false), sel = ui.sel?.date === date ? ui.sel.id : null, edit = sel && ui.edit ? sel : null, els = (j?.elements || []).map((e) => (tmp && tmp.id === e.id ? { ...e, ...tmp.p } : e)), one = els.find((e) => e.id === sel);
  const L = useLatest({ date, k, ui, setUi, sel, onFlip, active });
  // 文字的高度跟著內容，存起來給下一段接著排、匯出圖片時用
  useLayoutEffect(() => { if (!j || edit) return; const fix = []; for (const e of j.elements || []) if (e.type === 'text') { const h = refs.current.get(e.id)?.offsetHeight; if (h && h !== e.h && e.text) fix.push([e.id, h]); } if (fix.length) store.update(j.id, (o) => { for (const [id, h] of fix) { const e = o.elements.find((x) => x.id === id); if (e) e.h = h; } }, { undo: false, keepTime: true }); });
  useEffect(() => {
    const el = root.current, pts = new Map(); let g = null;
    const at = (e) => { const r = el.getBoundingClientRect(), z = L.current.k; return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z, p: e.pressure || 0.5 }; }, mine = (id) => elsOf(L.current.date).find((e) => e.id === id), show = (id, p) => { g.last = { id, p }; setTmp(g.last); };
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), a: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI }; };
    const down = (e) => {
      if (e.button || e.target.closest('[data-skip]')) return; const { ui: u, setUi: set, sel: cur, date: d } = L.current, p = at(e); pts.set(e.pointerId, p);
      if (g && pts.size === 2 && !g.pen) { const id = cur || g.id, o = id && mine(id); if (o) { g = { kind: 'pinch', id, o, s: two() }; } return; } if (g) return;
      if (u.pen) { e.preventDefault(); el.setPointerCapture(e.pointerId); g = { kind: 'pen', pen: u.pen, id: e.pointerId, raw: [p], real: e.pointerType === 'pen' }; if (u.pen.erase) wipe(p, p); else drawLive(); return; }
      const hd = e.target.closest('[data-hd]'), hit = e.target.closest('[data-el]')?.dataset.el;
      if (hd && cur) { e.preventDefault(); e.stopPropagation(); const o = mine(cur), c = { x: o.x + o.w / 2, y: o.y + (o.h || 0) / 2 }; g = hd.dataset.hd === 'w' ? { kind: 'wide', id: cur, o, p } : { kind: 'turn', id: cur, o, c, d: Math.hypot(p.x - c.x, p.y - c.y) || 1, a: Math.atan2(p.y - c.y, p.x - c.x) }; return; }
      g = { kind: hit ? 'move' : 'blank', id: hit, o: hit && mine(hit), p, sx: e.clientX, sy: e.clientY, touch: e.pointerType !== 'mouse', was: cur }; if (hit && hit !== cur) set({ sel: { date: d, id: hit }, edit: false, pen: null });
    };
    const move = (e) => {
      if (!pts.has(e.pointerId) || !g) return; const p = at(e); pts.set(e.pointerId, p);
      if (g.kind === 'pinch') { if (pts.size < 2) return; const s = two(); let a = s.a - g.s.a; if (a > 180) a -= 360; if (a < -180) a += 360; show(g.id, scaled(g.o, s.d / (g.s.d || 1), a)); return; }
      if (g.kind === 'pen') { if (e.pointerId !== g.id) return; const more = e.getCoalescedEvents?.() || []; for (const q of more.length ? more : [e]) { const n = at(q); if (g.pen.erase) wipe(g.raw[g.raw.length - 1], n); g.raw.push(n); } if (!g.pen.erase) drawLive(); return; }
      if (g.kind === 'turn') { const f = Math.hypot(p.x - g.c.x, p.y - g.c.y) / g.d; let a = ((Math.atan2(p.y - g.c.y, p.x - g.c.x) - g.a) * 180) / Math.PI; show(g.id, scaled(g.o, f, a)); return; }
      if (g.kind === 'wide') { const t = (-(g.o.r || 0) * Math.PI) / 180, dx = (p.x - g.p.x) * Math.cos(t) - (p.y - g.p.y) * Math.sin(t); show(g.id, { w: Math.round(clamp(g.o.w + dx, 40, W * 1.3)) }); return; }
      if (!g.on && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 6) return; g.on = true;
      if (g.kind === 'move' && g.o) { e.preventDefault(); let x = g.o.x + p.x - g.p.x, y = g.o.y + p.y - g.p.y; const c = x + g.o.w / 2 - W / 2; g.mid = Math.abs(c) < 6; if (g.mid) x -= c; if ((g.o.type === 'text' || g.o.type === 'live') && !g.o.r && !e.altKey) y = Math.round((y - TOP) / 15) * 15 + TOP; show(g.id, { x: Math.round(clamp(x, 24 - g.o.w, W - 24)), y: Math.round(clamp(y, 24 - (g.o.h || 0), H - 24)) }); }
    };
    const up = (e) => {
      if (!pts.delete(e.pointerId) || !g) return; const q = g, { date: d, setUi: set, sel: cur, onFlip: flip } = L.current; if (q.kind === 'pinch') { if (pts.size) return; } g = null;
      if (q.kind === 'pen') { drawEnd(q); return; } if (e.type === 'pointercancel') { setTmp(null); return; }
      if (q.last) { editEl(d, q.last.id, q.last.p, q.kind === 'move' ? '移動' : '調整大小'); setTmp(null); return; }
      if (q.kind === 'move' && !q.on) { if (q.o?.type === 'text') set({ sel: { date: d, id: q.id }, edit: true, pen: null }); else if (q.o?.type === 'photo' && !q.o.blobId) set({ sel: { date: d, id: q.id }, edit: false, pen: null, fill: Date.now() }); return; }
      if (q.kind === 'blank') { const dx = e.clientX - q.sx, dy = e.clientY - q.sy; if (q.on) { if (q.touch && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) flip(dx < 0 ? 1 : -1); return; } if (cur || L.current.ui.sel) { set({ sel: null, edit: false, pen: null }); return; } if (q.p.y < TOP - 8) return; const y = clamp(snap(q.p.y - 24), TOP, H - 50), x = q.p.x > W * 0.62 ? Math.round(q.p.x) : 30, el2 = addEl(d, textEl({ x, w: W - 30 - x, y }), '寫字'); set({ sel: { date: d, id: el2.id }, edit: true, pen: null }); }
    };
    // ── 筆 ──
    const drawLive = () => { const s = inkFrom(smoothInput(g.raw, { size: g.pen.size, simulate: !g.real, last: false }), g.pen); if (!ink.current) return; ink.current.setAttribute('d', inkPath(s)); ink.current.setAttribute('transform', `translate(${s.x} ${s.y})`); ink.current.style.fill = g.pen.color; ink.current.style.opacity = g.pen.brush === 'highlighter' ? 0.4 : 1; };
    const drawEnd = (q) => {
      const d = L.current.date; if (q.pen.erase) { if (q.cut) { setEls(d, q.cut, '擦掉'); setTmp(null); } return; } const pt = q.raw.length === 1 ? [q.raw[0], { ...q.raw[0], x: q.raw[0].x + 0.6 }] : q.raw, s = inkFrom(smoothInput(pt, { size: q.pen.size, simulate: !q.real }), q.pen); ink.current?.setAttribute('d', ''); const l = elsOf(d), t = l[l.length - 1], near = t?.type === 'ink' && !t.r && t.w === t.bw && Date.now() - (t.at || 0) < 8000 && s.x < t.x + t.w + 60 && s.x + s.w > t.x - 60 && s.y < t.y + t.h + 40 && s.y + s.h > t.y - 40;
      // 連著寫的幾筆算同一塊，之後才能整段一起移動
      const all = [...(near ? t.strokes.map((o) => ({ ...o, x: o.x + t.x, y: o.y + t.y })) : []), s], x = Math.min(...all.map((o) => o.x)), y = Math.min(...all.map((o) => o.y)), w = Math.max(...all.map((o) => o.x + o.w)) - x, h = Math.max(...all.map((o) => o.y + o.h)) - y, el2 = { ...(near ? t : make('ink', {})), x, y, w, h, bw: w, bh: h, at: Date.now(), strokes: all.map((o) => ({ ...o, x: o.x - x, y: o.y - y })) }; setEls(d, near ? [...l.slice(0, -1), el2] : [...l, el2], '手寫');
    };
    const wipe = (a, b) => { const l = g.cut || elsOf(L.current.date), r = g.pen.size || 12; let hit = false; const out = l.flatMap((e) => { if (e.type !== 'ink') return [e]; const fx = e.bw / e.w, fy = e.bh / e.h, t = (p, s) => ({ x: (p.x - e.x) * fx - s.x, y: (p.y - e.y) * fy - s.y }), keep = e.strokes.filter((s) => !strokeTouched(inkPoints(s), t(a, s), t(b, s), r * fx)); if (keep.length === e.strokes.length) return [e]; hit = true; return keep.length ? [{ ...e, strokes: keep }] : []; }); if (hit) { g.cut = out; setTmp({ id: '*', els: out }); } };
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    return () => { el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  }, []);
  useEffect(() => {
    if (!sel || edit) return; const h = (e) => { if (e.target.closest?.('input,textarea,select,[role=dialog]') || e.metaKey || e.ctrlKey) return; const o = elsOf(date).find((x) => x.id === sel); if (!o) return; const n = e.shiftKey ? 15 : 3, mv = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key], go = (p) => { e.preventDefault(); editEl(date, sel, p, '移動', { merge: 'journal-key' }); };
      if (mv) go({ x: o.x + mv[0], y: o.y + mv[1] }); else if (e.key === '+' || e.key === '=') go(scaled(o, 1.08)); else if (e.key === '-') go(scaled(o, 0.926)); else if (e.key === '[') go({ r: (o.r || 0) - 5 }); else if (e.key === ']') go({ r: (o.r || 0) + 5 }); else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); dropEl(date, sel); setUi({ sel: null, edit: false, pen: null }); } else if (e.key === 'Escape') setUi({ sel: null, edit: false, pen: null }); else if (e.key === 'Enter' && o.type === 'text') { e.preventDefault(); setUi({ ...ui, edit: true }); } else if (e.key.toLowerCase() === 'd' && e.shiftKey) copyEl(date, sel); };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  }, [sel, edit, date]);
  const list = tmp?.id === '*' ? tmp.els : els, wide = one && (one.type === 'text' || one.type === 'live');
  return html`<div ref=${root} class=${cx('jr-desk', ui.pen && 'is-pen', over && 'is-drop')} role="group" aria-label=${`${date} 的手帳`} onDragOver=${(e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave=${() => setOver(false)} onDrop=${(e) => { setOver(false); const f = [...e.dataTransfer.files].filter((x) => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); addPhotos(date, f); } }}>
    <${Paper} date=${date} j=${j} k=${k} live els=${list} sel=${sel} editId=${edit} refs=${refs} mood=${mood} paper=${j?.paper || lastPaper()}>
      ${ghost && isBlank(j) && !sel && !ui.pen && html`<p class="jr-ghost">${ghost}<small>點一下紙就開始寫</small></p>`}
      ${ui.pen && html`<svg class="jr-live" viewBox=${`0 0 ${W} ${H}`} aria-hidden="true"><path ref=${ink} /></svg>`}
      ${edit && one?.type === 'text' && html`<${Write} key=${one.id} e=${one} date=${date} done=${() => setUi((u) => (u.sel?.id === one.id ? { ...u, edit: false } : u))} />`}
      ${one && !edit && html`<div class="jr-frame" style=${{ ...css(one), height: (one.type === 'text' ? refs.current.get(one.id)?.offsetHeight || one.h || lead(one) : one.h) + 'px', '--iz': 1 / k }} role="img" aria-label=${nameOf(one)}><i data-hd="t" title="拉大小、轉方向"><${Icon} n="arrow-clockwise" /></i>${wide && html`<i data-hd="w" class="is-w" title="改寬度" />`}</div>`}
    </${Paper}></div>`;
}
/** 直接在紙上打字。空著離開就當作沒寫 */
function Write({ e, date, done }) {
  const r = useRef(), [v, set] = useState(e.text), now = useLatest(v), gone = useRef(false);
  const size = () => { const t = r.current; if (t) { t.style.height = '0'; t.style.height = t.scrollHeight + 'px'; } }; useLayoutEffect(size, [v, e.w, e.size, e.font]);
  const save = () => { if (gone.current) return; gone.current = true; const o = elsOf(date).find((x) => x.id === e.id); if (!o) return; const text = now.current.replace(/\s+$/, ''); if (!text && !o.hint) dropEl(date, e.id, '沒寫字'); else if (text !== o.text) editEl(date, e.id, { text, tpl: false, h: r.current?.offsetHeight || o.h }, '寫手帳'); };
  useEffect(() => { const t = r.current; t.focus({ preventScroll: true }); t.setSelectionRange(v.length, v.length); const keep = setTimeout(() => t.scrollIntoView({ block: 'nearest' }), 320); return () => { clearTimeout(keep); save(); }; }, []);
  return html`<textarea ref=${r} data-skip class=${cx('jr-write', 'f-' + (e.font || 'hand'), e.bg && 'b-' + e.bg.kind)} style=${{ ...css(e), ...textCSS(e) }} value=${v} placeholder=${e.hint || ''} aria-label="寫字" rows="1" onInput=${(x) => set(x.target.value)} onKeyDown=${(x) => { if (x.key === 'Escape') { x.stopPropagation(); done(); } }} onBlur=${(x) => { if (!x.relatedTarget?.closest?.('.jr-bar,.cz-over')) done(); }} />`;
}

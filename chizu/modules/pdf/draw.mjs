// 在頁面上動手：螢光筆沿著字走、手寫、方框、箭頭、橡皮擦、搬動和改大小。
// 有觸控筆的時候，手指只負責捲動；兩指永遠是縮放。
import { smoothInput, strokeTouched, toPoints } from '../../canvas/ink.mjs';
import { strokePath, hitMark, canMove, canSize, moved, sized, boundsOf } from './marks.mjs';
import { pageText, nearest, quadsOf } from './find.mjs';
import { LINE, FILL, arrowHead } from './ink.mjs';
export const DRAG = ['highlight', 'underline', 'strike', 'pen', 'erase', 'box', 'arrow'];
const TEXT = ['highlight', 'underline', 'strike'], r = (v) => Math.round(v * 100) / 100;

/** tool()：現在拿的工具 { kind, color, width } 或 null；marks()：目前的批註 */
export function createDraw(stage, { doc, tool, marks, onLine, onStroke, onShape, onErase, onEdit, penSeen }) {
  const root = stage.root; let now = null, type = 'mouse', pen = !!penSeen?.peek(), frame = 0;
  const toPage = (node, e) => { const b = node.el.getBoundingClientRect(), [x, y] = node.v.convertToPdfPoint((e.clientX - b.left) / stage.scale, (e.clientY - b.top) / stage.scale); return { x, y }; };
  /** 點在選到的批註上嗎：把手 → 'size'，身上 → 'move' */
  const onSelected = (cx, cy) => { const m = stage.selected; if (!m || !canMove(m)) return null; const b = stage.rectOf(m.page, boundsOf(m)); if (!b) return null; if (canSize(m)) { const k = m.type === 'arrow' ? stage.rectOf(m.page, [m.box[2], m.box[3], m.box[2], m.box[3]]) : { right: b.right + 4 * stage.scale, bottom: b.bottom + 4 * stage.scale }; if (Math.hypot(cx - k.right, cy - k.bottom) < (type === 'mouse' ? 12 : 26)) return 'size'; } return cx > b.left - 8 && cx < b.right + 8 && cy > b.top - 8 && cy < b.bottom + 8 ? 'move' : null; };
  const wants = (t, kind) => t && DRAG.includes(t.kind) && !(kind === 'touch' && pen);
  const paint = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (now) step[now.kind]?.(); }); };

  const step = {
    pen() { stage.draft(now.page, `<path d="${strokePath(smoothInput(now.pts, { size: now.t.width, simulate: type !== 'pen', last: false }), now.t.width)}" fill="${LINE[now.t.color] || LINE.ink}"/>`); },
    box() { const { x0, y0, x, y } = now; stage.draft(now.page, `<rect x="${r(Math.min(x0, x))}" y="${r(Math.min(y0, y))}" width="${r(Math.abs(x - x0))}" height="${r(Math.abs(y - y0))}" fill="none" stroke="${LINE[now.t.color] || LINE.ink}" stroke-width="${now.t.width}"/>`); },
    arrow() { const a = [now.x0, now.y0, now.x, now.y].map(r); stage.draft(now.page, `<path d="M${a[0]} ${a[1]}L${a[2]} ${a[3]}M${arrowHead(a, now.t.width).map((p) => p.map(r).join(' ')).join('L')}" fill="none" stroke="${LINE[now.t.color] || LINE.ink}" stroke-width="${now.t.width}" stroke-linecap="round" stroke-linejoin="round"/>`); },
    line() {
      const { text: t, x0, y0, x, y } = now; if (!t) return; let quads = null; now.span = null; if (t.parts.length) { const a = nearest(t, x0, y0), b = nearest(t, x, y); if (a >= 0 && b >= 0) { const from = Math.min(a, b), to = Math.max(a, b); if (to > from) { now.span = { from, to }; quads = quadsOf(t, from, to); } } } else if (Math.abs(x - x0) > 4) quads = [[Math.min(x0, x), Math.min(y0, y) - (Math.abs(y - y0) < 6 ? 6 : 0), Math.max(x0, x), Math.max(y0, y) + (Math.abs(y - y0) < 6 ? 6 : 0)].map(r)];
      now.quads = quads; const c = now.t.kind === 'highlight' ? FILL[now.t.color] || FILL.cheese : LINE[now.t.color] || LINE.cheese; stage.draft(now.page, (quads || []).map((q) => (now.t.kind === 'highlight' ? `<rect x="${q[0]}" y="${q[1]}" width="${r(q[2] - q[0])}" height="${r(q[3] - q[1])}" fill="${c}" opacity=".5"/>` : `<path d="M${q[0]} ${r(now.t.kind === 'strike' ? q[1] + (q[3] - q[1]) * .45 : q[1])}H${q[2]}" stroke="${c}" stroke-width="1.4"/>`)).join('') || ' ');
    },
    erase() { stage.setMarks(marks().flatMap((m) => { const g = now.gone.get(m.id); if (!g) return [m]; if (g === true) return []; const left = m.strokes.filter((_, i) => !g.has(i)); return left.length ? [{ ...m, strokes: left }] : []; })); },
    edit() { const p = now.how === 'size' ? sized(now.m, now.x, now.y, now.node.v) : moved(now.m, now.x - now.x0, now.y - now.y0); now.patch = p; const all = marks().map((m) => (m.id === now.m.id ? { ...m, ...p } : m)); stage.setMarks(all); }
  };
  function rub(a, b) { for (const m of marks()) { if (m.page !== now.page || m.type === 'bookmark' || now.gone.get(m.id) === true) continue; if (m.type === 'ink') { m.strokes.forEach((s, i) => { const g = now.gone.get(m.id); if (!g?.has(i) && strokeTouched(toPoints(s.pts), a, b, 4 + (s.size || 2) / 2)) now.gone.set(m.id, (g || new Set()).add(i)); }); } else if (hitMark([m], now.page, b.x, b.y, 3)) now.gone.set(m.id, true); } }

  function start(e) {
    if (e.button || now || e.target.closest?.('a, input, select, textarea, button')) return; type = e.pointerType; if (type === 'pen' && !pen) { pen = true; penSeen?.set(true); } const at = stage.pointAt(e.clientX, e.clientY), how = onSelected(e.clientX, e.clientY), t = tool(); if (!at) return;
    const base = { page: at.page, node: at.node, id: e.pointerId, x0: at.x, y0: at.y, x: at.x, y: at.y, cx: e.clientX, cy: e.clientY, t }; if (how) now = { ...base, kind: 'edit', how, m: stage.selected, node: stage.node(stage.selected.page), page: stage.selected.page }; else if (!wants(t, type)) return; else if (TEXT.includes(t.kind)) { now = { ...base, kind: 'line' }; const mine = now; pageText(doc, at.page).then((x) => { mine.text = x; if (now === mine) paint(); }).catch(() => { mine.text = { parts: [] }; }); } else if (t.kind === 'pen') now = { ...base, kind: 'pen', pts: [{ x: at.x, y: at.y, p: e.pressure || .5 }] }; else if (t.kind === 'erase') { now = { ...base, kind: 'erase', gone: new Map() }; rub(at, at); } else now = { ...base, kind: t.kind };
    if (type === 'mouse') e.preventDefault(); try { root.setPointerCapture(e.pointerId); } catch { /* 已經放開了 */ } paint();
  }
  function move(e) {
    if (!now || e.pointerId !== now.id) return; const list = now.kind === 'pen' && e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const c of list.length ? list : [e]) { const p = toPage(now.node, c); if (now.kind === 'pen') now.pts.push({ ...p, p: e.pointerType === 'pen' ? c.pressure || .5 : .5 }); else if (now.kind === 'erase') rub({ x: now.x, y: now.y }, p); now.x = p.x; now.y = p.y; } now.far ||= Math.hypot(e.clientX - now.cx, e.clientY - now.cy) > 4; paint();
  }
  function end(e) {
    if (!now || e.pointerId !== now.id) return; const n = now; if (frame) { cancelAnimationFrame(frame); frame = 0; } if (n.kind !== 'pen' && (n.far || n.kind === 'erase')) step[n.kind]?.(); now = null; stage.draft(n.page, ''); if (e.type === 'pointercancel') { stage.setMarks(marks()); return; }
    if (n.kind === 'pen') onStroke(n.page, smoothInput(n.pts, { size: n.t.width, simulate: type !== 'pen', last: true }), n.t); else if (n.kind === 'line') { if (n.far && n.quads?.length) onLine(n.page, n.t.kind, n.quads, n.span && n.text.text.slice(n.span.from, n.span.to), n.t.color); } else if (n.kind === 'erase') { if (n.gone.size) onErase(n.gone); } else if (n.kind === 'edit') { if (n.far && n.patch) onEdit(n.m, n.patch); else stage.setMarks(marks()); } else if (n.far && Math.hypot(n.x - n.x0, n.y - n.y0) > 4) onShape(n.page, n.kind, n.kind === 'box' ? [Math.min(n.x0, n.x), Math.min(n.y0, n.y), Math.max(n.x0, n.x), Math.max(n.y0, n.y)].map(r) : [n.x0, n.y0, n.x, n.y].map(r), n.t);
  }
  root.addEventListener('pointerdown', start); root.addEventListener('pointermove', move); root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
  stage.setGrab({ takes(e) { const t = e.touches[0]; if (t.touchType === 'stylus') type = 'pen'; else if (type === 'mouse') type = 'touch'; return !!onSelected(t.clientX, t.clientY) || !!wants(tool(), t.touchType === 'stylus' ? 'pen' : type); }, stop() { if (!now) return; const p = now.page; now = null; stage.draft(p, ''); stage.setMarks(marks()); } });
  return { busy: () => !!now, destroy() { stage.setGrab(null); for (const [t, f] of [['pointerdown', start], ['pointermove', move], ['pointerup', end], ['pointercancel', end]]) root.removeEventListener(t, f); } };
}

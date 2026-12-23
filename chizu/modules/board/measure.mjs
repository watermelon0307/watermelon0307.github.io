// 量比例：第一條線當基準，後面的線都說是它的幾倍，並照基準的長度打上刻度（量頭身、門和人差多少）。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { Glass } from './glass.mjs';

const NEAR = { mouse: 12, touch: 26 }, len = (l) => Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
export const angleOf = (l) => { const t = Math.abs((Math.atan2(l.b.y - l.a.y, l.b.x - l.a.x) * 180) / Math.PI); return Math.round(t > 90 ? 180 - t : t); };
export const timesOf = (l, base) => { const k = len(l) / (len(base) || 1); return String(+k.toFixed(k >= 10 ? 1 : 2)); };
/** 快要水平或垂直時幫忙拉正；按著 Shift 一定是正的 */
function straight(a, b, force) {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI), off = Math.min(t, Math.abs(180 - t)), up = Math.abs(90 - t);
  if (off < 3 || (force && off < up)) return { x: b.x, y: a.y };
  return up < 3 || force ? { x: a.x, y: b.y } : b;
}
/** 照基準的長度，線上每一段的位置（0–1） */
export function ticksOf(l, base) { const n = len(l) / (len(base) || 1), out = []; for (let i = 1; i < n - 0.02 && i < 60; i++) out.push(i / n); return out; }

function Rule({ l, base, first, screen }) {
  const a = screen(l.a), b = screen(l.b), d = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d, on = (t, k) => `${a.x + (b.x - a.x) * t + nx * k} ${a.y + (b.y - a.y) * t + ny * k}`;
  const cap = (t, k) => `M${on(t, -k)}L${on(t, k)}`, path = `M${a.x} ${a.y}L${b.x} ${b.y}${cap(0, 7)}${cap(1, 7)}${first ? '' : ticksOf(l, base).map((t) => cap(t, 5)).join('')}`;
  const deg = angleOf(l), tilt = deg > 3 && deg < 87 ? `・${deg}°` : '', text = (first ? '1' : `${timesOf(l, base)} 倍`) + tilt, wide = [...text].reduce((w, c) => w + (/[\u2e80-\u9fff]/.test(c) ? 14 : 8), 20);
  return html`<g class=${first ? 'is-base' : ''}><path class="is-under" d=${path} /><path d=${path} />
    <g transform=${`translate(${(a.x + b.x) / 2 + nx * 24} ${(a.y + b.y) / 2 + ny * 24})`}><rect x=${-wide / 2} y="-13" width=${wide} height="26" rx="6" /><text text-anchor="middle" dy=".35em">${text}</text></g></g>`;
}

export function Measure({ s }) {
  const f = s.surface, [, redraw] = useState(0), [draft, setDraft] = useState(null), hold = useRef(null);
  useEffect(() => f.on('view', () => redraw((n) => n + 1)), []);
  useEffect(() => { const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); s.panel.value = null; } }; addEventListener('keydown', esc, true); return () => removeEventListener('keydown', esc, true); }, []);
  const screen = (p) => f.toScreen(p.x, p.y), world = (e) => f.clientToWorld(e.clientX, e.clientY);
  // 抓到線的一端就是修那條線，不然畫新的
  const down = (e) => {
    const p = world(e), reach = (NEAR[e.pointerType] || NEAR.touch) / f.view.zoom, list = s.lines.peek();
    for (const [i, l] of list.entries()) for (const end of ['a', 'b']) if (Math.hypot(l[end].x - p.x, l[end].y - p.y) < reach) { hold.current = { i, end }; return; }
    hold.current = { a: p };
  };
  const move = (e) => {
    const h = hold.current, p = world(e); if (!h) return;
    if (h.a) { setDraft({ a: h.a, b: straight(h.a, p, e.shiftKey) }); return; }
    s.lines.value = s.lines.peek().map((l, i) => (i === h.i ? { ...l, [h.end]: straight(l[h.end === 'a' ? 'b' : 'a'], p, e.shiftKey) } : l));
  };
  const up = () => { if (draft && len(draft) * f.view.zoom > 8) s.lines.value = [...s.lines.peek(), draft]; hold.current = null; setDraft(null); };
  const lines = draft ? [...s.lines.value, draft] : s.lines.value;
  return html`<${Glass} s=${s} class="is-measure" label="量比例：拖出一條線" onDown=${down} onMove=${move} onUp=${up} onCancel=${() => { hold.current = null; setDraft(null); }}>
    <svg class="rb-rules" aria-hidden="true">${lines.map((l, i) => html`<${Rule} key=${i} l=${l} base=${lines[0]} first=${!i} screen=${screen} />`)}</svg>
    <p class="rb-sr" aria-live="polite">${lines.length > 1 && !draft ? `第 ${lines.length} 條是基準的 ${timesOf(lines.at(-1), lines[0])} 倍` : ''}</p>
  </${Glass}>`;
}

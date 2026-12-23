// 一晚的時間軸：兩個把手拖出幾點睡、幾點醒；拖中間是整段一起移。鍵盤 ← → 一次 5 分鐘。
import { html, useMemo, useRef } from '../../core/lib.mjs';
import { fmtDuration } from '../../core/time.mjs';
import { cx } from '../../core/ui.mjs';
import { clock, hours } from './night.mjs';

const LEAST = 15, MOST = 1200, snap = (m) => Math.round(m / 5) * 5;
export function NightAxis({ start, end, latest = Infinity, saved, onChange, onDone }) {
  const box = useRef(), g = useRef(null), now = useRef({}), [lo, hi] = useMemo(() => [Math.floor(Math.min(-300, start - 60) / 60) * 60, Math.ceil(Math.max(660, end + 60) / 60) * 60], []); now.current = { start, end };
  const pc = (m) => `${((Math.min(hi, Math.max(lo, m)) - lo) / (hi - lo)) * 100}%`, fit = (which, m) => { const c = now.current; if (which === 'start') { const s = Math.max(lo, c.end - MOST, Math.min(c.end - LEAST, snap(m))); return { start: s, end: c.end }; } return { start: c.start, end: Math.min(hi, latest, c.start + MOST, Math.max(c.start + LEAST, snap(m))) }; };
  const both = (d) => { const o = g.current, k = Math.max(lo - o.s, Math.min(Math.min(hi, latest) - o.e, snap(d))); return { start: o.s + k, end: o.e + k }; };
  const down = (which) => (e) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); g.current = { which, x: e.clientX, s: start, e: end, w: box.current.getBoundingClientRect().width, moved: false }; e.currentTarget.focus?.({ preventScroll: true }); };
  const move = (e) => { const o = g.current; if (!o) return; const d = ((e.clientX - o.x) / o.w) * (hi - lo); if (Math.abs(e.clientX - o.x) > 2) o.moved = true; onChange(o.which === 'both' ? both(d) : fit(o.which, (o.which === 'start' ? o.s : o.e) + d)); };
  const up = () => { if (g.current?.moved) onDone?.(now.current); g.current = null; };
  const key = (which) => (e) => { const d = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[e.key]; if (!d) return; e.preventDefault(); const v = fit(which, now.current[which] + d); onChange(v); onDone?.(v); };
  const knob = (which, m, label) => html`<button type="button" class="hl-kn" style=${{ left: pc(m) }} role="slider" aria-label=${label} aria-valuemin=${lo} aria-valuemax=${hi} aria-valuenow=${m} aria-valuetext=${clock(m)} onPointerDown=${down(which)} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onKeyDown=${key(which)}><i /></button>`;
  return html`<div class=${cx('hl-ax', !saved && 'is-draft')}><div class="hl-ax-t" ref=${box}><span class="hl-ax-b" style=${{ left: pc(start), right: `calc(100% - ${pc(end)})` }} title=${fmtDuration(end - start)} onPointerDown=${down('both')} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} />${knob('start', start, '睡著的時間')}${knob('end', end, '醒來的時間')}</div><div class="hl-ax-x" aria-hidden="true">${hours([lo, hi], 180).map((h) => html`<span key=${h.t} style=${{ left: pc(h.t) }}>${h.label}</span>`)}</div></div>`;
}

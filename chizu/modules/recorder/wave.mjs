// 波形：錄音時從右邊長出來、錄完是整段可以點的、剪的時候兩邊有把手。
import { html, useEffect, useRef } from '../../core/lib.mjs';
import { cx, reduced, useSize, loadCSS } from '../../core/ui.mjs';
import { clock } from '../media/logic.mjs';
import { PER, live, secs, wave } from './engine.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 畫布對齊螢幕像素。顏色寫在 CSS：color 唸過的、border-color 其他的、outline-color 標記 */
function pen(c) { const r = Math.min(3, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight, W = Math.round(w * r), H = Math.round(h * r); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext('2d'), s = getComputedStyle(c); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h, on: s.color, off: s.borderTopColor, flag: s.outlineColor }; }
const bar = (g, x, y, w, h) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y - h / 2, w, h, w / 2); else g.rect(x, y - h / 2, w, h); g.fill(); };
const STEP = 4, WIDE = 2.4, tall = (v, h) => Math.max(WIDE, Math.min(1, v / 235) * (h - 12));

/** 正在錄的波形，最新的在右邊 */
export function LiveWave() {
  const ref = useRef();
  useEffect(() => {
    let raf = 0, last = 0; const draw = (at) => {
      raf = requestAnimationFrame(draw); if (!ref.current || (reduced.value && at - last < 400)) return; last = at;
      const { g, w, h, on, off, flag } = pen(ref.current), { data, n } = wave(), t = secs(), per = PER / 2, now = w - 10, mid = h / 2, xAt = (s) => now - (t - s) * per * STEP, state = live.peek()?.state;
      g.fillStyle = off; g.fillRect(0, mid - 0.5, Math.max(0, xAt(0) - 3), 1); g.fillStyle = state === 'on' ? on : off;
      for (let i = Math.floor(n / 2) - 1; i >= 0; i--) { const x = xAt(i / per); if (x < -STEP) break; bar(g, x, mid, WIDE, tall(Math.max(data[i * 2], data[i * 2 + 1] || 0), h)); }
      g.fillStyle = flag; for (const m of live.peek()?.marks || []) { const x = xAt(m.t); if (x < -4) continue; g.fillRect(x, 6, 1.5, h - 12); g.beginPath(); g.arc(x + 0.75, 5, 4, 0, 7); g.fill(); }
      if (state === 'on') { g.fillStyle = on; g.fillRect(now + 3, 4, 1.5, h - 8); }
    }; raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, []);
  return html`<canvas class="rec-wave rec-wave-live" ref=${ref} aria-hidden="true" />`;
}

/** 整段的波形。deck 播放器；sel=[從,到] 有兩個把手（剪頭尾）；cut 顯示一條切線的位置 */
export function PeakWave({ peaks, deck, dur, marks = [], sel, onSel, onDrop, cut, label = '播放位置' }) {
  const box = useRef(), ref = useRef(), size = useSize(box), drag = useRef(null), now = useRef(), paint = useRef();
  paint.current = () => {
    const c = ref.current; if (!c || !dur) return; const { g, w, h, on, off, flag } = pen(c), t = deck.t.peek(), n = Math.max(1, Math.floor(w / STEP)), mid = h / 2, tAt = (i) => ((i + 0.5) / n) * dur;
    for (let i = 0; i < n; i++) { let v = 0; if (peaks?.length) { const a = Math.floor((i / n) * peaks.length), b = Math.max(a + 1, Math.floor(((i + 1) / n) * peaks.length)); for (let k = a; k < b; k++) if (peaks[k] > v) v = peaks[k]; } const s = tAt(i), inside = !sel || (s >= sel[0] && s <= sel[1]); g.fillStyle = sel ? (inside ? on : off) : s <= t ? on : off; bar(g, i * STEP + (STEP - WIDE) / 2, mid, WIDE, tall(v, h)); }
    g.fillStyle = flag; for (const m of marks) { const x = (m.t / dur) * w; g.beginPath(); g.arc(Math.min(w - 4, Math.max(4, x)), 4, 3.5, 0, 7); g.fill(); }
    if (now.current) now.current.style.left = `${Math.min(100, (t / dur) * 100)}%`;
  };
  useEffect(() => { paint.current(); }, [peaks, size?.w ?? size?.width, dur, marks, sel?.[0], sel?.[1]]);
  useEffect(() => { let raf = 0; const again = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint.current(); }); }, off = deck.t.subscribe(again), mo = new MutationObserver(again); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-theme', 'style'] }); return () => { off(); mo.disconnect(); cancelAnimationFrame(raf); }; }, [deck]);
  const tOf = (e) => { const r = box.current.getBoundingClientRect(); return Math.min(dur, Math.max(0, ((e.clientX - r.left) / r.width) * dur)); };
  const move = (e) => { if (!drag.current) return; const t = tOf(e); if (drag.current === 'now') deck.seek(t); else onSel(drag.current === 'a' ? [Math.min(t, sel[1] - 0.5), sel[1]] : [sel[0], Math.max(t, sel[0] + 0.5)]); };
  const down = (e, what) => { if (e.button) return; e.stopPropagation(); drag.current = what; box.current.setPointerCapture(e.pointerId); if (what === 'now') deck.seek(tOf(e)); };
  const up = () => { const w = drag.current; drag.current = null; if (w === 'a' || w === 'b') onDrop?.(w); };
  const key = (e) => { const d = { ArrowLeft: -5, ArrowRight: 5, PageDown: -30, PageUp: 30 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); deck.nudge(d); } };
  const knob = (k, i) => html`<button type="button" class="rec-knob" style=${{ left: `${(sel[i] / dur) * 100}%` }} role="slider" aria-label=${i ? '結束的地方' : '開始的地方'} aria-valuemin="0" aria-valuemax=${Math.round(dur)} aria-valuenow=${Math.round(sel[i])} aria-valuetext=${clock(sel[i])} onPointerDown=${(e) => down(e, k)} onKeyDown=${(e) => { const d = { ArrowLeft: -0.1, ArrowRight: 0.1 }[e.key]; if (!d) return; e.preventDefault(); onSel(i ? [sel[0], Math.min(dur, Math.max(sel[0] + 0.5, sel[1] + d))] : [Math.max(0, Math.min(sel[1] - 0.5, sel[0] + d)), sel[1]]); }}><i /></button>`;
  return html`<div class=${cx('rec-peaks', sel && 'has-sel', cut && 'has-cut')} ref=${box} onPointerDown=${(e) => down(e, 'now')} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}><canvas class="rec-wave" ref=${ref} aria-hidden="true" /><i class="rec-now" ref=${now} role="slider" tabindex="0" aria-label=${label} aria-valuemin="0" aria-valuemax=${Math.round(dur || 0)} aria-valuenow=${Math.round(deck.t.value)} aria-valuetext=${clock(deck.t.value)} onKeyDown=${key} />${sel && [knob('a', 0), knob('b', 1)]}</div>`;
}

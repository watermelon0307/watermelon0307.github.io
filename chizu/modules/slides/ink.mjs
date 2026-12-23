// 播放時在投影片上畫的線。記的是投影片上的位置，視窗大小變了也不會跑掉；只在這次播放留著，不會改到簡報。
import { html, useRef, useState } from '../../core/lib.mjs';
export const PENS = [['#e5484d', '紅'], ['#ffc42e', '黃'], ['#3b82f6', '藍'], ['#ffffff', '白']];
const path = (p) => { if (p.length < 4) return `M${p[0]} ${p[1]}h.1`; let d = `M${p[0]} ${p[1]}`; for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`; return d + `L${p[p.length - 2]} ${p[p.length - 1]}`; };
export function Ink({ W, H, list = [], pen, onChange }) {
  const ref = useRef(), [live, set] = useState(null), now = useRef(null), at = (e) => { const b = ref.current.getBoundingClientRect(); return [Math.round(((e.clientX - b.left) / b.width) * W), Math.round(((e.clientY - b.top) / b.height) * H)]; };
  const down = (e) => { if (!pen || e.button) return; e.preventDefault(); ref.current.setPointerCapture(e.pointerId); now.current = { c: pen, p: at(e) }; set({ ...now.current }); }, move = (e) => { if (!now.current) return; const evs = e.getCoalescedEvents?.() || []; for (const x of evs.length ? evs : [e]) now.current.p.push(...at(x)); set({ ...now.current }); }, up = () => { if (!now.current) return; onChange([...list, now.current]); now.current = null; set(null); };
  return html`<svg class=${'sl-ink' + (pen ? ' is-on' : '')} ref=${ref} viewBox=${`0 0 ${W} ${H}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onClick=${(e) => pen && e.stopPropagation()}>${[...list, ...(live ? [live] : [])].map((s, i) => html`<path key=${i} d=${path(s.p)} stroke=${s.c} stroke-width=${Math.min(W, H) / 130} fill="none" stroke-linecap="round" stroke-linejoin="round" />`)}</svg>`;
}

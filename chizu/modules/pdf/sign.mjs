// 圖章與手寫簽名。簽名只是手寫的圖樣，不是電子憑證簽章，畫面上要說清楚。
import { html, useState, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { smoothInput, simplify } from '../../canvas/ink.mjs';
import { packPoints } from '../../canvas/inkpack.mjs';
import { Btn, IconBtn, Check, sheet, menu, prompt, loadCSS } from '../../core/ui.mjs';
import { strokePath } from './marks.mjs';
import { LINE } from './ink.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const W = 480, H = 200;
export const SignPic = ({ s, color = 'ink' }) => html`<svg class="pf-sig" viewBox=${`0 0 ${s.w} ${s.h}`} aria-hidden="true"><path d=${s.strokes.map((x) => strokePath(x.pts, x.size)).join('')} fill=${LINE[color] || LINE.ink} /></svg>`;
function Pad({ close }) {
  const [list, set] = useState([]), [now, setNow] = useState(null), [keep, setKeep] = useState(true), ref = useRef(), raw = useRef(null);
  const at = (e) => { const b = ref.current.getBoundingClientRect(); return { x: ((e.clientX - b.left) / b.width) * W, y: ((e.clientY - b.top) / b.height) * H, p: e.pointerType === 'pen' ? e.pressure || .5 : .5 }; }, shape = (pts, last) => smoothInput(pts, { size: 5, simulate: true, last });
  const down = (e) => { if (e.button) return; e.preventDefault(); ref.current.setPointerCapture(e.pointerId); raw.current = [at(e)]; setNow(shape(raw.current)); }, move = (e) => { if (!raw.current) return; for (const c of e.getCoalescedEvents?.() || [e]) raw.current.push(at(c)); setNow(shape(raw.current)); }, up = () => { if (!raw.current) return; const s = shape(raw.current, true); raw.current = null; setNow(null); set((l) => [...l, simplify(s, .3)]); };
  const done = () => { let a = 1e9, b = 1e9, c = 0, d = 0; for (const s of list) for (const p of s) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); d = Math.max(d, p.y); } a -= 6; b -= 6; const sign = { w: Math.round(c - a + 6), h: Math.round(d - b + 6), strokes: list.map((s) => ({ size: 5, pts: packPoints(s.map((p) => ({ ...p, x: p.x - a, y: p.y - b }))) })) }; if (keep) settings.set('pdf.signs', (v = []) => [sign, ...v].slice(0, 4)); close(sign); };
  return html`<div class="pf-pad"><svg ref=${ref} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="簽名的地方" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}><path class="is-base" d="M30 158H450" />${[...list, ...(now ? [now] : [])].map((s, i) => html`<path key=${i} d=${strokePath(s, 5)} fill=${LINE.ink} />`)}</svg>
    <div class="pf-row"><label class="pf-keep"><${Check} on=${keep} onChange=${setKeep} label="記起來，下次直接用" /><span>記起來，下次直接用</span></label><${IconBtn} n="undo-2" label="退一筆" disabled=${!list.length} onClick=${() => set((l) => l.slice(0, -1))} /><${IconBtn} n="eraser" label="清掉" disabled=${!list.length} onClick=${() => set([])} /></div>
    <${Btn} kind="primary" block disabled=${!list.length} onClick=${done}>用這個簽名</${Btn}><p class="pf-hint">這是手寫的圖樣，不是電子憑證簽章。</p></div>`;
}
const pad = () => sheet(({ close }) => html`<${Pad} close=${close} />`, { title: '簽名', size: 'm' }).done;
function Signs({ close }) {
  const list = settings.get('pdf.signs', []); return html`<div class="pf-signs">${list.map((s, i) => html`<div class="pf-sign" key=${i}><button type="button" aria-label=${`第 ${i + 1} 個簽名`} onClick=${() => close(s)}><${SignPic} s=${s} /></button><${IconBtn} n="trash-2" label="刪掉這個簽名" onClick=${() => settings.set('pdf.signs', (v = []) => v.filter((_, k) => k !== i))} /></div>`)}<${Btn} icon="plus" block onClick=${() => close('new')}>重新簽一個</${Btn}></div>`;
}
/** 選一個簽名 → { w, h, strokes }，取消是 null */
export async function askSign() { if (!settings.peek('pdf.signs', []).length) return (await pad()) || null; const r = await sheet(({ close }) => html`<${Signs} close=${close} />`, { title: '選簽名', size: 's' }).done; return r === 'new' ? (await pad()) || null : r || null; }
/** 圖章的字，或 { sign } */
export function pickStamp(anchor, use) {
  const mine = settings.peek('pdf.stamps', []), item = (t) => ({ label: t, run: () => use({ text: t }) });
  menu(anchor, [{ label: `日期 ${fmtDate(today(), { year: true, week: false })}`, icon: 'calendar', run: () => use({ text: today().replace(/-/g, '/') }) }, ...['已讀', '已核對', '草稿', '急件'].map(item), ...mine.map(item), { label: '自己寫…', icon: 'pencil', run: async () => { const t = (await prompt({ title: '圖章上的字', placeholder: '例如：財務已收', ok: '用這個', validate: (v) => (!v.trim() ? '寫幾個字' : v.trim().length > 14 ? '最多 14 個字' : '') }))?.trim(); if (t) { settings.set('pdf.stamps', (v = []) => [t, ...v.filter((x) => x !== t)].slice(0, 6)); use({ text: t }); } } }, '-', { label: '手寫簽名…', icon: 'signature', run: async () => { const sign = await askSign(); if (sign) use({ sign }); } }], { title: '圖章' });
}
/** 圖章畫成 PNG（中文字用這台裝置看到的字型），匯出 PDF 時印上去 */
export async function stampPng(m) {
  const [a, b, c, d] = m.box, side = (m.turn || 0) % 180 !== 0, w = side ? d - b : c - a, h = side ? c - a : d - b, k = 4, cv = document.createElement('canvas'), g = cv.getContext('2d'), text = m.stamp?.text || '', color = LINE[m.color] || LINE.strawberry; cv.width = Math.round(w * k); cv.height = Math.round(h * k); const font = `700 ${h * .54 * k}px ${getComputedStyle(document.body).fontFamily}`; try { await document.fonts.load(font, text); } catch { /* 用系統的字也可以 */ }
  g.strokeStyle = g.fillStyle = color; const bw = Math.max(1.2, h * .05) * k; g.lineWidth = bw; g.beginPath(); if (g.roundRect) g.roundRect(bw / 2, bw / 2, cv.width - bw, cv.height - bw, h * .16 * k); else g.rect(bw / 2, bw / 2, cv.width - bw, cv.height - bw); g.stroke(); g.font = font; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const room = (w - h * .7) * k, tw = g.measureText(text).width || 1; g.translate(cv.width / 2, cv.height / 2 + h * .19 * k); g.scale(room / tw, 1); g.fillText(text, 0, 0); const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png')); return new Uint8Array(await blob.arrayBuffer());
}

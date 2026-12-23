// 手寫板：用整塊螢幕寫，寫好再縮小貼到頁面上；也可以請裝置把它讀成打字的字。
import { settle } from './data.mjs';
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { sheet, Btn, toast, isPhone } from '../../core/ui.mjs';
import { InkPad } from '../ink/pad.mjs';
import { inkParts, lookFor } from '../ink/export.mjs';
import { boxOfAll } from '../ink/engine/strokes.mjs';
import { readText, readWay, WHY } from '../ink/read.mjs';
import { elId } from './layouts/kit.mjs';
import { freeSpot } from './photos.mjs';
import { newText } from './trays.mjs';
import { tall } from './write.mjs';

/** 手寫板的筆畫 → 紙上的一個元素：寬度照原本的比例，最多佔紙的八成 */
export function padEl(strokes, page) {
  const b = boxOfAll(strokes); if (!b) return null; const m = 12, vb = [Math.floor(b.x - m), Math.floor(b.y - m), Math.ceil(b.w + 2 * m), Math.ceil(b.h + 2 * m)], k = Math.min(0.36, 300 / vb[2], 380 / vb[3]), w = Math.round(vb[2] * k), h = Math.round(vb[3] * k), look = lookFor('white');
  const parts = strokes.flatMap((s) => inkParts(s, look)).map((p) => ({ d: p.d, c: p.color, a: p.alpha ?? 1, ...(p.width && { w: p.width }) })); return { id: elId(), t: 'pad', w, h, vb, parts, ...freeSpot(page, w, h) };
}
function Pad({ api, close, done }) {
  const [v, set] = useState(null), [busy, setBusy] = useState(false), ref = useRef({}), root = useRef(), strokes = () => { ref.current?.flush?.(); return ref.current?.sheet?.pages[0]?.strokes || v?.strokes || []; };
  // 手機的面板是從畫面底下滑上來的，手寫板一開始量到自己在畫面外就不畫；滑到定位後請它再畫一次
  useEffect(() => { const again = () => ref.current?.sheet?.need(), box = root.current?.closest('.cz-sheet'), late = [120, 420, 800].map((ms) => setTimeout(again, ms)); box?.addEventListener('animationend', again); return () => { late.forEach(clearTimeout); box?.removeEventListener('animationend', again); }; }, []);
  const put = () => { const el = padEl(strokes(), api.peek()); if (!el) return toast('先寫幾個字'); api.save((p) => ({ elements: [...p.elements, el] }), { label: '貼手寫字' }); done([el.id]); close(); };
  const read = async () => { const list = strokes(); if (!list.length) return toast('先寫幾個字'); const way = await readWay(); if (!way || way === 'local') return toast(WHY[way || 'none'], { ms: 6000 }); setBusy(true); try { const r = await readText(list), text = (typeof r === 'string' ? r : r?.text || '').trim(); if (!text) return toast('看不出來寫了什麼，寫大一點再試一次。'); const page = api.peek(), e0 = newText(page, { text, w: 260 }), el = { id: elId(), ...settle(e0, tall(e0)) }; Object.assign(el, freeSpot(page, el.w, el.h)); api.save((p) => ({ elements: [...p.elements, el] }), { label: '手寫變成文字' }); done([el.id]); close(); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  return html`<div class="jn-hand" ref=${root}><${InkPad} value=${v} onChange=${set} tools="mini" tone="white" paper="line" height=${isPhone.value ? 300 : 380} finger="draw" label="手寫板" hint="用手指或觸控筆寫" apiRef=${ref} /><footer><${Btn} kind="plain" busy=${busy} onClick=${read}>讀成文字</${Btn}><span class="sp"></span><${Btn} kind="primary" onClick=${put}>貼到頁面上</${Btn}></footer></div>`;
}
export const askInk = (api, select, shut) => sheet(({ close }) => html`<${Pad} api=${api} close=${close} done=${(ids) => { shut(); select(ids); }} />`, { title: '手寫板', size: 'l' }).done;

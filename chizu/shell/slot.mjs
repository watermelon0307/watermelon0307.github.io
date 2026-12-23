// 外殼上的位置：模組放進來的小東西，要用到才載入。
import { html, useState, useEffect } from '../core/lib.mjs';
import { slotList } from '../core/registry.mjs';
import { Guard } from '../core/ui.mjs';
const got = new Map();
function One({ s, ...p }) { const [V, set] = useState(() => got.get(s.id) || (s.view ? s.view : null)); useEffect(() => { if (V || !s.load) return; let live = true; s.load().then((m) => { const v = m.default || m; got.set(s.id, v); if (live) set(() => v); }, (e) => console.warn('小東西載入失敗', s.id, e)); return () => { live = false; }; }, []); return V ? html`<${Guard}><${V} ...${p} /></${Guard}>` : null; }
export const Slot = ({ at, class: c, ...p }) => { const l = slotList(at); return l.length ? html`<div class=${c || 'sh-slot-' + at}>${l.map((s) => html`<${One} key=${s.id} s=${s} ...${p} />`)}</div>` : null; };

// 寫程式用的輸入框：沿用筆記程式碼區塊的上色和縮排，加上自己的復原（那一份的復原是筆記編輯器記的）。
import { html, useRef } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { CodeArea } from '../../editor/blocks/code.mjs';
loadCSS(new URL('../../editor/editor.css', import.meta.url).href);
export function Code({ value, onChange, lang = 'javascript', label, min = 180, placeholder }) {
  const h = useRef({ back: [], next: [], at: 0 }), v = useRef(value); v.current = value;
  const put = (s) => { const x = h.current, now = Date.now(); if (now - x.at > 600) { x.back.push(v.current); if (x.back.length > 200) x.back.shift(); } x.at = now; x.next = []; onChange(s); }, step = (from, to) => { const x = h.current; if (!x[from].length) return; x[to].push(v.current); x.at = 0; onChange(x[from].pop()); }, no = () => {};
  return html`<div class="dv-ca" style=${{ '--min': min + 'px' }}><${CodeArea} b=${{ id: 'dev', content: value }} up=${({ content }) => put(content)} ed=${{ undo: () => step('back', 'next'), redo: () => step('next', 'back'), pick: no, turn: no, focus: no, leave: no }} lang=${lang} label=${label} placeholder=${placeholder} /></div>`;
}

// 芝芝的臉。畫法在 mascot/，用到才載入；還沒載入時先放圖示，不會跳動。
import { html, useState, useEffect } from '../lib.mjs';
import { Icon } from './base.mjs';
let M = null;
export function Face({ mood = 'idle', size = 40, persona, class: c }) {
  const [v, set] = useState(M); useEffect(() => { if (v) return; let live = true; import('../../mascot/index.mjs').then((m) => { M = m; if (live) set(m); }, () => {}); return () => { live = false; }; }, []);
  const other = persona && persona.id !== 'chizu';
  return html`<span class=${`cz-face ${c || ''}`} style=${{ '--av': size + 'px', '--tc': persona?.color }} aria-hidden="true">${other ? html`<${Icon} n=${persona.icon} />` : v?.ChizuFace ? html`<${v.ChizuFace} mood=${mood} size=${size} />` : html`<${Icon} n="cat" />`}</span>`;
}

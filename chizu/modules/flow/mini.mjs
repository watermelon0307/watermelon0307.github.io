// 流程圖：畫法是編輯器的 node-card.mjs（全站同一種節點），這裡只負責用到才載入，並在載入前先留好位置。
//   給 height 是縮圖（只有圖示）；不給就是看得到字的預覽
import { html, useState, useEffect } from '../../core/lib.mjs';
import { cx, loadCSS } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
let Draw = null, wait = null;
const get = () => (wait ||= import('./node-card.mjs').then((m) => { Draw = m.MiniFlow; return Draw; }, (e) => { wait = null; throw e; }));
export function Mini({ flow, height, class: c, ...p }) {
  const [M, set] = useState(() => Draw), [bad, setBad] = useState(false), style = height ? { height: height + 'px' } : undefined;
  useEffect(() => { if (M) return; let on = true; get().then((v) => on && set(() => v), (e) => { console.warn('流程圖沒有載入', e); if (on) setBad(true); }); return () => { on = false; }; }, []);
  if (!flow || bad) return html`<div class=${cx('fs-mini is-none', c)} style=${style}>${bad ? '流程圖暫時畫不出來' : ''}</div>`;
  return html`<div class=${cx('fs-mini', !height && 'is-read', c)} style=${style}>${M && html`<${M} flow=${flow} height=${height} ...${p} />`}</div>`;
}

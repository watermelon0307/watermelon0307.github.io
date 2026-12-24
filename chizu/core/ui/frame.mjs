// 跑使用者寫的 HTML（可以有程式），關在隔離的框裡。內容變了就整個重開，不會留下上一次的東西。
import { html, useRef, useEffect } from '../lib.mjs';
const PAGE = new URL('../frame.html', import.meta.url).href;
export function HtmlFrame({ code, title = '執行結果', class: c, style }) {
  const r = useRef(); useEffect(() => { const f = r.current, hear = (e) => { if (e.source === f.contentWindow && e.data === 'cz-frame') f.contentWindow.postMessage({ html: code }, '*'); }; addEventListener('message', hear); f.src = PAGE; return () => removeEventListener('message', hear); }, [code]);
  return html`<iframe ref=${r} class=${c} style=${style} title=${title} sandbox="allow-scripts" />`;
}

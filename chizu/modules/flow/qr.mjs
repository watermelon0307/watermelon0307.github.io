// 連結變成 QR 圖。不管日夜都是白底深色：手機相機要這樣才掃得到。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { loadScript, cx, loadCSS } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const QR_MAX = 1200;                                                         // 再長格子就太密，隔著螢幕掃不起來
async function pathOf(text) {
  await loadScript(new URL('../../../vendor/qrcode-generator/qrcode.js', import.meta.url).href);
  const q = globalThis.qrcode(0, text.length > 600 ? 'L' : 'M'); q.addData(text, 'Byte'); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let w = 1; while (x + w < n && q.isDark(y, x + w)) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`; x += w; }
  return { d, size: n + 8 };
}
export function Qr({ text, label = 'QR 圖', class: c }) {
  const [q, set] = useState(null), [bad, setBad] = useState(false);
  useEffect(() => { let on = true; setBad(false); pathOf(text).then((v) => on && set(v), (e) => { console.warn('QR 沒有做出來', e); if (on) setBad(true); }); return () => { on = false; }; }, [text]);
  if (bad) return html`<p class="fs-hint">QR 沒有做出來，可以改用連結或檔案。</p>`;
  return html`<div class=${cx('fs-qr', c)}>${q && html`<svg viewBox=${`0 0 ${q.size} ${q.size}`} role="img" aria-label=${label} shape-rendering="crispEdges"><path d=${q.d} fill="#1d1a16" /></svg>`}</div>`;
}

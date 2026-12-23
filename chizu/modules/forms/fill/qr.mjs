// 把文字畫成 QR。畫法用 vendor/qrcode-generator，需要時才載入；傳出去的檔案會把它一起帶上。
import { html } from '../../../core/lib.mjs';
const SRC = new URL('../../../../vendor/qrcode-generator/qrcode.js', import.meta.url).href;
export const QR_MAX = 1200;                                                         // 再長格子太密，手機掃不起來
let loading;
export const loadQR = () => (globalThis.qrcode ? Promise.resolve() : (loading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = SRC; s.onload = ok; s.onerror = () => { loading = null; no(new Error('QR 工具沒有載入，檢查一下網路')); }; document.head.append(s); })));
export function qrPath(text) { const q = globalThis.qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(text)), 'Byte'); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let w = 1; while (x + w < n && q.isDark(y, x + w)) w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w; } return { n, d }; }
// 一律白底黑格：深色畫面反過來的 QR 很多手機掃不到
export const QR = ({ text, size = 200, label = 'QR 碼' }) => { const { n, d } = qrPath(text), m = n + 6; return html`<svg class="ff-qr" viewBox=${`-3 -3 ${m} ${m}`} width=${size} height=${size} role="img" aria-label=${label} shape-rendering="crispEdges"><rect x="-3" y="-3" width=${m} height=${m} fill="#fff" /><path d=${d} fill="#1f1a15" /></svg>`; };

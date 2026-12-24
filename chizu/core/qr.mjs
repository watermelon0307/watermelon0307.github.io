// QR Code：文字 → 一條 SVG 路徑。編碼器（MIT）放在 vendor，用到才載入。
import { loadScript } from './ui/hooks.mjs';
let wait = null;
const engine = () => (wait ||= (globalThis.qrcode ? Promise.resolve() : loadScript(new URL('../../vendor/qrcode-generator/qrcode.js', import.meta.url).href)).then(() => { const q = globalThis.qrcode; q.stringToBytes = (s) => [...new TextEncoder().encode(s)]; return q; }, (e) => { wait = null; throw e; }));
/** qrPath(文字, { level:'M' }) → Promise<{ n 每邊幾格, d 路徑 }>。放不下會丟錯 */
export async function qrPath(text, { level = 'L' } = {}) {
  const q = (await engine())(0, level); q.addData(String(text), 'Byte'); q.make(); const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let w = 1; while (x + w < n && q.isDark(y, x + w)) w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w - 1; }
  return { n, d };
}

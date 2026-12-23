// QR 圖：文字 → 格子 → SVG 或 PNG。中文要先轉 UTF-8，套件預設會把高位元丟掉。
import { loadScript } from '../../../core/ui/hooks.mjs';
const SRC = new URL('../../../../vendor/qrcode-generator/qrcode.js', import.meta.url).href;
export async function qrCells(text, level = 'M') {
  await loadScript(SRC); const make = globalThis.qrcode; make.stringToBytes = (s) => [...new TextEncoder().encode(s)];
  const q = make(0, level); q.addData(text, 'Byte'); try { q.make(); } catch { throw new Error('內容太長，QR 放不下。改放網址，或把字縮短。'); }
  const n = q.getModuleCount(); return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => q.isDark(y, x)));
}
export function qrPath(cells, margin = 4) { let d = ''; cells.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x]) { let w = 1; while (row[x + w]) w++; d += `M${x + margin} ${y + margin}h${w}v1h-${w}z`; x += w; } }); return { d, size: cells.length + margin * 2 }; }
export const qrSVG = ({ d, size }, { ink = '#1d1a16', paper = '#ffffff' } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="${paper}"/><path d="${d}" fill="${ink}"/></svg>`;
export function qrPNG(cells, { ink = '#1d1a16', paper = '#ffffff', margin = 4, size = 1024 } = {}) {
  const n = cells.length + margin * 2, k = Math.max(1, Math.round(size / n)), c = document.createElement('canvas'); c.width = c.height = n * k; const g = c.getContext('2d'); g.fillStyle = paper; g.fillRect(0, 0, c.width, c.height); g.fillStyle = ink;
  cells.forEach((row, y) => row.forEach((on, x) => { if (on) g.fillRect((x + margin) * k, (y + margin) * k, k, k); })); return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

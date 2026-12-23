// 兩個可以單獨加到主畫面的小 App（起司日曆、起司健康）的圖示：和芝芝同一套畫法，一張日曆頁、一顆心，都戴著起司帽。
// 餘溫桌面上的三個圖示（os/chizu/*.webp，滿版，圓角由桌面自己裁）也在這裡產生。
// 用法：node tools/chizu-icons/solo-icons.mjs　→ chizu/app/calendar-*.png、health-*.png、os/chizu/*.webp
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { withBrowser } from '../chizu-test/browser.mjs';
import { drawFace } from '../../chizu/mascot/small.mjs';
import { shape, path, oval, face, g, on, ink, weight } from '../../chizu/mascot/parts.mjs';
import { hat } from '../../chizu/mascot/hats.mjs';
import { coatOf } from '../../chizu/mascot/coats.mjs';

const out = fileURLToPath(new URL('../../chizu/app/', import.meta.url)), p = coatOf('cream'); mkdirSync(out, { recursive: true });
const box = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}C${x + w - r * 0.45} ${y} ${x + w} ${y + r * 0.45} ${x + w} ${y + r}V${y + h - r}C${x + w} ${y + h - r * 0.45} ${x + w - r * 0.45} ${y + h} ${x + w - r} ${y + h}H${x + r}C${x + r * 0.45} ${y + h} ${x} ${y + h - r * 0.45} ${x} ${y + h - r}V${y + r}C${x} ${y + r * 0.45} ${x + r * 0.45} ${y} ${x + r} ${y}Z`;
// 身體比頭窄，腮紅另外畫近一點，才不會超出邊線
const smile = (y, cheek, k = 1.12) => { weight(1); const f = g(`translate(0 ${y}) scale(${k})`, face(p, { eyes: 'open', mouth: 'w', blush: 0 }) + oval(-cheek, 22, 7.6, 4.6, p.blush, 'opacity=".8"') + oval(cheek, 22, 7.6, 4.6, p.blush, 'opacity=".8"')); weight(1.4); return f; };
const WORKS = {
  calendar: { bg: '#cfe3ee', draw: () => shape(box(-58, -48, 116, 104, 18), '#fffbf3') + on(path('M-58 -30C-58 -40 -50 -48 -40 -48H40C50 -48 58 -40 58 -30V-20H-58Z', '#f6b8a8')) + ink('M-57 -19.500C-20 -20.500 20 -20.500 57 -19.500', [1.6, 1.6, 1.6, 1.6]) + smile(8, 38) + hat('plain', 'translate(1 -48) rotate(-8) scale(.86)') },
  health: { bg: '#fbdcd8', draw: () => shape('M5 55.500C2 58 -2 58 -5 55.500C-22 42 -62 20 -62 -13C-62 -34 -47 -47 -29 -47C-16 -47 -6 -41 0 -31C6 -41 16 -47 29 -47C47 -47 62 -34 62 -13C62 20 22 42 5 55.500Z', '#fffbf3') + smile(-7, 34) + hat('plain', 'translate(-29 -46) rotate(-10) scale(.7)') }
};
const tile = (w, size, { radius = 116, scale = 3.05, y = 268 } = {}) => { weight(1.4); const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="${w.bg}"/><g transform="translate(256 ${y}) scale(${scale})">${w.draw()}</g></svg>`; weight(1); return s; };
await withBrowser(async ({ browser }) => {
  for (const [name, w] of Object.entries(WORKS)) for (const [file, size, o] of [['192', 192, {}], ['512', 512, {}], ['maskable-512', 512, { radius: 0, scale: 2.45, y: 264 }], ['apple-180', 180, { radius: 0, scale: 2.9 }]]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${tile(w, size, o)}`); await page.screenshot({ path: `${out}${name}-${file}.png`, omitBackground: true }); await page.close();
  }
  // 桌面圖示：小、要跟著第一個畫面出現，所以存成 webp
  const home = fileURLToPath(new URL('../../os/chizu/', import.meta.url)); mkdirSync(home, { recursive: true });
  const cat = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" fill="#ffe08f"/><g transform="translate(256 284) scale(3.05)">${drawFace({ size: 48, id: 'a' })}</g></svg>`;
  const page = await browser.newPage();
  for (const [name, art] of [['icon', cat], ['calendar', tile(WORKS.calendar, 512, { radius: 0, scale: 2.95 })], ['health', tile(WORKS.health, 512, { radius: 0, scale: 2.95 })]]) {
    const b64 = await page.evaluate(async (src) => { const im = new Image(); im.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(src))); await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 192; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, 192, 192); return c.toDataURL('image/webp', 0.9).split(',')[1]; }, art);
    writeFileSync(home + name + '.webp', Buffer.from(b64, 'base64'));
  }
});

// App 圖示：從 chizu/mascot/ 的畫法產生 chizu/icons/ 裡的 app.svg 與各尺寸 PNG。造型改了就重跑一次。
// 用法：node tools/chizu-icons/app-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../chizu-test/browser.mjs';
import { drawFace, FACE_BOX } from '../../chizu/mascot/small.mjs';
import { HEAD, EAR } from '../../chizu/mascot/parts.mjs';
import { WEDGE_PATH } from '../../chizu/mascot/hats.mjs';

const out = fileURLToPath(new URL('../../chizu/icons/', import.meta.url)), BG = '#ffe08f';
mkdirSync(out, { recursive: true });
const svg = (size, box, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box}">${body}</svg>`;
const cat = (lod, scale, y) => `<g transform="translate(256 ${y}) scale(${scale})">${drawFace({ size: lod, id: 'a' })}</g>`;
// 一般圖示：圓角底；radius 0＝滿版（iPhone 與可裁切的圖示會自己裁）
const tile = (size, { radius = 116, lod = 48, scale = 3.12, y = 282 } = {}) => svg(size, '0 0 512 512', `<rect width="512" height="512" rx="${radius}" fill="${BG}"/>${cat(lod, scale, y)}`);
// 單色：系統只看透明度，所以把五官和帽子的邊緣挖空
const mono = (size) => {
  const place = 'translate(256 286) scale(2.75)', hatAt = 'translate(1 -37) rotate(-8)', eye = (x) => `<ellipse cx="${x}" cy="12" rx="5.600" ry="7.200"/>`;
  return svg(size, '0 0 512 512', `<mask id="m"><g transform="${place}"><g fill="#fff"><path d="${HEAD}"/><path d="${EAR}"/><path d="${EAR}" transform="scale(-1 1)"/></g><g fill="#000">${eye(-28)}${eye(28)}<path d="M0 22C-1 28 -9 29 -11 24M0 22C1 28 9 29 11 24" fill="none" stroke="#000" stroke-width="3.400" stroke-linecap="round"/><path d="${WEDGE_PATH}" transform="${hatAt}" stroke="#000" stroke-width="11" stroke-linejoin="round"/></g><path d="${WEDGE_PATH}" transform="${hatAt}" fill="#fff"/></g></mask><rect width="512" height="512" fill="#fff" mask="url(#m)"/>`);
};
const face = (size) => svg(size, FACE_BOX, drawFace({ size, id: 'f' }));
const FILES = { 'icon-192.png': [192, tile(192)], 'icon-512.png': [512, tile(512)], 'maskable-512.png': [512, tile(512, { radius: 0, scale: 2.5, y: 276 })], 'apple-touch-180.png': [180, tile(180, { radius: 0, scale: 3, y: 282 })], 'favicon-32.png': [32, face(32)], 'favicon-16.png': [16, face(16)], 'monochrome-512.png': [512, mono(512)] };
writeFileSync(out + 'app.svg', tile(512, { lod: 32, scale: 3.3, y: 286 }).replace(' width="512" height="512" viewBox', ' viewBox') + '\n');
await withBrowser(async ({ browser }) => {
  for (const [name, [size, body]] of Object.entries(FILES)) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${body}`);
    const png = await page.screenshot({ path: out + name, omitBackground: true }); console.log(name, png.length); await page.close();
  }
});


// 產生 app 圖示（chizu/icons/app.svg 與各尺寸 PNG）。畫的就是 mascot/ 的芝芝，改了芝芝的樣子後重跑一次：
//   node tools/chizu-icons/app.mjs
import { writeFileSync } from 'node:fs';
import { withBrowser } from '../chizu-test/browser.mjs';
const out = new URL('../../chizu/icons/', import.meta.url).pathname;
await withBrowser(async ({ open }) => {
  const page = await open({ size: { viewport: { width: 700, height: 700 } }, path: '/chizu/oauth.html' });
  const svgs = await page.evaluate(async () => {
    const { ChizuFace } = await import('/chizu/mascot/index.mjs'), { html, render } = await import('/chizu/core/lib.mjs');
    const box = document.createElement('div'); document.body.append(box); render(html`<${ChizuFace} size=${440} wear=${{ hat: 'cheese' }} coat="cream" still />`, box);
    await new Promise((r) => setTimeout(r, 300));
    const vars = getComputedStyle(box.querySelector('svg')), inner = box.querySelector('svg').innerHTML.replace(/var\((--[\w-]+)\)/g, (_, v) => vars.getPropertyValue(v).trim() || '#000').replace(/ class="[^"]*"/g, '').replace(/<!--.*?-->/g, '');
    // scale：頭佔整張的比例；shape：底的圓角（0＝滿版，給系統自己裁）
    const icon = ({ scale, r, bg = '#ffdb82', mono }) => { const k = 512 * scale / 44, x = (512 - 44 * k) / 2 - 2 * k, y = (512 - 43.5 * k) / 2 - 1 * k + 6; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${bg ? `<rect width="512" height="512" rx="${r}" fill="${bg}"/>` : ''}<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(3)})">${mono || inner}</g></svg>`; };
    // 單色版：只留外形，臉用鏤空
    const mono = '<path fill="#fff" fill-rule="evenodd" d="M22.1 4.2C23 2.8 25 2.8 25.9 4.2L31.6 12.8L35.7 10.4C37 9.4 38.6 9.8 39 11.4C39.8 14.6 39.6 19.4 38.4 21.6C40.7 24 42 26.8 42 29.6C42 38.2 34.4 42.6 24 42.6C13.6 42.6 6 38.2 6 29.6C6 26.8 7.3 24 9.6 21.6C8.4 19.4 8.2 14.6 9 11.4C9.4 9.8 11 9.4 12.3 10.4L16.4 12.8ZM17.3 25.6a2.2 2.8 0 1 0 .01 0ZM30.7 25.6a2.2 2.8 0 1 0 .01 0ZM20 33.2c.6 3.6 3.4 3.2 4 1.6.6 1.6 3.4 2 4-1.6l-1.4-.2c-.3 1.6-1.7 1.6-1.9-.2h-1.4c-.2 1.8-1.6 1.8-1.9.2Z"/>';
    return { app: icon({ scale: 0.74, r: 116 }), full: icon({ scale: 0.7, r: 0 }), mask: icon({ scale: 0.56, r: 0 }), mono: icon({ scale: 0.6, r: 0, bg: '', mono }) };
  });
  writeFileSync(out + 'app.svg', svgs.app);
  const png = async (svg, size, file, clear) => { await page.setViewportSize({ width: size, height: size }); await page.setContent(`<style>html,body{margin:0;background:${clear ? 'transparent' : 'none'}}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`); await page.screenshot({ path: out + file, omitBackground: true }); console.log(file); };
  await png(svgs.app, 32, 'favicon-32.png'); await png(svgs.full, 180, 'apple-touch-180.png'); await png(svgs.app, 192, 'icon-192.png'); await png(svgs.app, 512, 'icon-512.png'); await png(svgs.mask, 512, 'maskable-512.png'); await png(svgs.mono, 512, 'monochrome-512.png');
});

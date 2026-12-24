// 名片的背面：滿版的墨色，中間一塊紙印著二維碼，下面是分享代碼。跟正面同一張紙、同一種墨，一樣大。
import { h, qr } from '../../social/kit.mjs';
import { inkOf, template } from './art.mjs';
import { spaced } from './words.mjs';

let lib = null;
/** 二維碼的程式只有要看背面、分享時才載 */
export const qrReady = () => (window.qrcode ? Promise.resolve() : (lib ||= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = new URL('../../../vendor/qrcode-generator/qrcode.js', import.meta.url).href;
  s.onload = ok; s.onerror = () => { lib = null; s.remove(); no(new Error('二維碼沒有載入，檢查網路後再試一次。')); }; document.head.append(s);
})));
/** 分享連結：外殼認得 yw_open，沒登入的人會先看到登入，之後打開這一張。App 裡自己的網址別人打不開，換成網站的 */
export const cardLink = (code) => { const T = window.top, own = T.Capacitor?.isNativePlatform?.() && T.YOWEN_AUTH_CONFIG?.siteUrl; return new URL('index.html?yw_open=/link/social/card=' + code, own ? new URL(own) : new URL('../../../', import.meta.url)).href; };

const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); };
const lum = (c) => { const [r, g, b] = rgb(c); return r * .2126 + g * .7152 + b * .0722; };
export const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/** 兩個顏色調在一起：t 是第二個的份量 */
export const mix = (a, b, t) => { const p = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16); return '#' + [0, 1, 2].map((i) => Math.round(p(a, i) * (1 - t) + p(b, i) * t).toString(16).padStart(2, '0')).join(''); };
/** 掃得到的一組顏色：深色印在淺色上。差得不夠多，深的再加黑、淺的再加白，還是同一個色系 */
export function scanInk(p, i) { const [d, l] = lum(p) < lum(i) ? [p, i] : [i, p]; let c; for (let t = 0; t <= 1; t += .1) if (ratio(...Object.values(c = { dark: mix(d, '#000000', t), light: mix(l, '#FFFFFF', t) })) >= 7) break; return c; }   // lint-ok 二維碼要黑白分明
export const square = (code, c) => h('span.pc-qr', { style: { background: c.light } }, qr(cardLink(code), { level: 'M', color: c.dark, label: '名片的二維碼' }));

/** 背面。H 跟正面一樣高；版型與二維碼要先載好 */
export async function back(card, H) {
  const T = await template(card.template), v = inkOf(T, card.ink)[1]; await qrReady();
  const paper = v.p, flood = [v.a, v.i, v.p].find((c) => c && c !== paper && ratio(c, paper) >= 4.5) || v.i;
  return h('div.pc-art.pc-back', { style: { '--p': flood, '--i': paper, '--h': H + 'px' } }, h('div.pc-bk-n', { 'data-no-hans': '' }, card.title), square(card.code, scanInk(paper, flood)), h('div.pc-bk-c', { 'data-no-hans': '' }, spaced(card.code)), h('div.pc-bk-f', '餘溫'));
}

// 會員卡的條碼：Code 128 畫成 SVG，結帳時直接給店員掃。純函式＋一個元件。
import { html } from '../../core/lib.mjs';
// 107 個符號的黑白寬度（Code 128 規格），一個數字一條
const W = '212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232'.match(/.{6}/g), STOP = '2331112';
const plain = (t) => String(t || '').normalize('NFKC').replace(/\s/g, '');
export const canBar = (t) => { const s = plain(t); return s.length >= 4 && s.length <= 32 && /^[\x21-\x7e]+$/.test(s); };
// 全是數字而且有偶數個就用 C（兩位一組，比較短），否則用 B
export function code128(text) {
  const s = plain(text), c = /^(\d\d)+$/.test(s), data = c ? s.match(/../g).map(Number) : [...s].map((x) => x.charCodeAt(0) - 32), start = c ? 105 : 104;
  return [start, ...data, data.reduce((a, v, i) => a + v * (i + 1), start) % 103].map((v) => W[v]).join('') + STOP;
}
export function Barcode({ text }) {
  const bars = code128(text), size = [...bars].reduce((a, n) => a + +n, 0) + 20; let x = 10, d = '';
  [...bars].forEach((n, i) => { if (i % 2 === 0) d += `M${x} 0h${n}v40h-${n}z`; x += +n; });
  return html`<span class="vt-bar"><svg viewBox=${`0 0 ${size} 40`} preserveAspectRatio="none" role="img" aria-label=${`條碼 ${plain(text)}`} shape-rendering="crispEdges"><path d=${d} fill="#1d1a16" /></svg><i class="num">${plain(text)}</i></span>`;
}

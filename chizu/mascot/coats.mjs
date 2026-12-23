// 毛色。fur 毛、shade 右下的淡影、ear 耳內、brow 焦糖小眉毛、tip 尾巴尖端、mark 臉上的花色（畫在頭裡面，用頭的輪廓裁切）
import { HEAD, path, oval } from './parts.mjs';
const base = { ear: '#f9cfc0', brow: '#e8b068', tip: '#ffd062', blush: '#f7b9a6', nose: '#d98a76' };
const inHead = (id, body) => `<clipPath id="${id}-hd"><path d="${HEAD}"/></clipPath><g clip-path="url(#${id}-hd)">${body}</g>`;
export const COATS = { __proto__: null,                                              // 沒有原型：名稱可能來自匯入的檔案或工具，查不到就是查不到
  cream: { ...base, name: '奶油', fur: '#fffaf1', shade: '#f8ecd9', belly: null, dot: '#fff4de' },
  caramel: { ...base, name: '焦糖', fur: '#f8dcb4', shade: '#eec795', ear: '#f5bfa6', brow: '#c98a45', blush: '#f0a084', nose: '#c4705c', belly: '#fff6e6', dot: '#f3c78b',
    mark: (id) => inHead(id, path('M0 5C9 5 15 9 20 14C29 18 34 26 32 36C30 46 15 50 0 50C-15 50 -30 46 -32 36C-34 26 -29 18 -20 14C-15 9 -9 5 0 5Z', '#fff6e6') + path('M-66 8C-58 8 -52 9.500 -48 12C-53 13.500 -60 14 -67 13ZM-66 21C-60 20.500 -55.500 21.500 -52 23.500C-56 25.500 -61 26.500 -66 26ZM66 8C58 8 52 9.500 48 12C53 13.500 60 14 67 13ZM66 21C60 20.500 55.500 21.500 52 23.500C56 25.500 61 26.500 66 26Z', '#edbd80')) },
  sesame: { ...base, name: '芝麻', fur: '#dfdad3', shade: '#cdc6bd', ear: '#f0c4b6', blush: '#f0ada0', nose: '#c98374', belly: '#fbf8f2', dot: '#c9c2b9',
    mark: (id) => inHead(id, path('M0 -8C5 -8 7 0 9 8C16 11 31 17 32 30C33 43 16 50 0 50C-16 50 -33 43 -32 30C-31 17 -16 11 -9 8C-7 0 -5 -8 0 -8Z', '#fbf8f2')) },
  calico: { ...base, name: '三花', fur: '#fffaf1', shade: '#f8ecd9', belly: null, dot: '#f0bd80', earFur: ['#f3c388', '#a08877'], ear: '#f9cfc0',
    mark: (id) => inHead(id, path('M-70 -50H-12C-10 -36 -14 -26 -21 -18C-29 -9 -38 -6 -46 2C-53 8 -60 9 -70 6Z', '#f3c388') + path('M70 -50H22C20 -40 24 -31 31 -26C39 -20 45 -20 51 -12C56 -5 62 -4 70 -6Z', '#a08877')) },
  cocoa: { ...base, name: '可可', fur: '#c4a792', shade: '#b19280', ear: '#efbfae', brow: '#f4d29a', blush: '#e59683', nose: '#8e5546', belly: '#f8ecdd', dot: '#ad8d79',
    mark: (id) => inHead(id, path('M0 4C10 4 16 9 21 14C30 18 35 26 33 36C31 46 15 50 0 50C-15 50 -31 46 -33 36C-35 26 -30 18 -21 14C-16 9 -10 4 0 4Z', '#f8ecdd')) }
};
export const coatOf = (id) => COATS[id] || COATS.cream;
// 身體上的花色：肚子一塊淺色（側身時在下緣），或三花的兩塊斑
export function bodyMark(coat, id, d, { cx, top, bottom, w, side }) {
  const p = coatOf(coat), h = bottom - top, clip = (s) => `<clipPath id="${id}-bd"><path d="${d}"/></clipPath><g clip-path="url(#${id}-bd)">${s}</g>`;
  if (p.belly) return clip(side ? oval(cx + 6, bottom + 3, w * 0.7, h * 0.3, p.belly) : oval(cx, bottom - h * 0.32, w * 0.3, h * 0.46, p.belly));
  if (coat === 'calico') return clip(oval(cx + w * 0.86, top + h * 0.3, w * 0.42, h * 0.34, '#f3c388') + oval(cx - w * 0.8, bottom - h * 0.2, w * 0.4, h * 0.36, '#a08877'));
  return '';
}

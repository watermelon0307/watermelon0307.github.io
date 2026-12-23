// 字體：預設英文 Inter、中文 Noto Sans TC（依字元分片，只下載畫面上用到的）。其他的選了才去拿。使用者自己放進來的字體也從這裡登記。
import { signal } from './lib.mjs';

const TC = "'Noto Sans TC', 'PingFang TC', 'Noto Sans CJK TC', 'Microsoft JhengHei', system-ui, sans-serif";
// one：只有一種粗細的字體，標題不要硬加粗
export const FONTS = [
  { id: 'noto', name: '思源黑體', desc: '清楚、好讀', css: ['noto.css'] },
  { id: 'system', name: '系統字', desc: '跟著裝置，不用下載', stack: "-apple-system, BlinkMacSystemFont, 'PingFang TC', 'Noto Sans CJK TC', 'Microsoft JhengHei UI', 'Microsoft JhengHei', system-ui, sans-serif" },
  { id: 'round', name: '粉圓', desc: '圓圓的', css: ['latin.css', 'huninn.css'], stack: `'Nunito', 'Huninn', ${TC}`, one: true },
  { id: 'hand', name: '芫荽手寫', desc: '像用鋼筆寫的', css: ['iansui.css'], stack: `'Iansui', ${TC}`, one: true },
  { id: 'serif', name: '明體', desc: '像書一樣', stack: "'Songti TC', 'Noto Serif TC', 'Noto Serif CJK TC', Georgia, serif" },
];
export const userFonts = signal([]);                                                // 字體庫登記的：{ id, name, stack, one }
export const fontOf = (id) => FONTS.find((f) => f.id === id) || userFonts.value.find((f) => f.id === id) || FONTS[0];

const done = new Map();
export function ensureFont(id) {
  const f = fontOf(id); if (!f.css) return Promise.resolve(f);
  return Promise.all(f.css.map((c) => { if (!done.has(c)) done.set(c, new Promise((ok) => { const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('../fonts/' + c, import.meta.url).href }); l.onload = l.onerror = () => ok(); document.head.append(l); })); return done.get(c); })).then(() => f);
}

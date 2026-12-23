import wall from './wall.mjs';
import cases from './cases.mjs';
import magazine from './magazine.mjs';
import book from './book.mjs';
import garden from './garden.mjs';
import museum from './museum.mjs';
import resume from './resume.mjs';
import card from './card.mjs';

export const DESIGNS = [wall, cases, magazine, book, garden, museum, resume, card];
export const designOf = (id) => DESIGNS.find((d) => d.id === id) || DESIGNS[0];
export const paletteOf = (d, id) => d.palettes.find((p) => p.id === id) || d.palettes[0];
// 字體只用裝置上有的，網站不向別的地方要檔案
const SANS = '-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif', SERIF = 'Georgia,"Songti TC","Noto Serif TC","Noto Serif CJK TC","Source Han Serif TC",PMingLiU,serif';
export const FONTS = [{ v: 'sans', label: '黑體', h: SANS, b: SANS }, { v: 'serif', label: '明體', h: SERIF, b: SERIF }, { v: 'mix', label: '明體標題', h: SERIF, b: SANS }];

// 選起來的字可以換的大小與字體。內容裡只記名字：[文字]{size=l font=kai}，真正的倍數與字型在這裡對照。
// 匯出成 HTML、Word 會寫成別的軟體看得懂的樣子；讀回來只認自己寫出去的那一種寫法——
// 別人的文件常常整篇都是標楷體、12 級字，照單全收的話每一段都會被標上字體和大小。

/** 跟著內文的倍數；一般大小不用記 */
export const SIZES = { s: 0.85, l: 1.25, xl: 1.6 };
/** css：網頁與列印　word：Word 裡的 [西文, 中文] 字型 */
export const FACES = {
  ming: { css: "'Songti TC','Noto Serif TC','Noto Serif CJK TC',PMingLiU,serif", word: ['Times New Roman', 'PMingLiU'] },
  kai: { css: "'Kaiti TC',BiauKaiTC,BiauKai,DFKai-SB,Iansui,cursive", word: ['Times New Roman', 'DFKai-SB'] },
  mono: { css: "'JetBrains Mono',ui-monospace,Menlo,Consolas,'Noto Sans TC',monospace", word: ['Consolas', 'MingLiU'] }
};
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const isSize = (v) => has(SIZES, v), isFace = (v) => has(FACES, v);
export const letterCss = ({ size, font }) => [isSize(size) && `font-size:${SIZES[size]}em`, isFace(font) && `font-family:${FACES[font].css}`].filter(Boolean).join(';');

const bare = (s) => String(s || '').toLowerCase().replace(/["'\s]/g, ''), BY_SIZE = new Map(Object.entries(SIZES).map(([k, n]) => [n + 'em', k])), BY_CSS = new Map(Object.entries(FACES).map(([k, f]) => [bare(f.css), k]));
/** CSS 的 font-size、font-family → { size?, font? } */
export function lettersOf(fontSize, family) {
  const size = BY_SIZE.get(bare(fontSize).replace(/^\./, '0.')), font = BY_CSS.get(bare(family));
  return { ...(size && { size }), ...(font && { font }) };
}

// Word：中文字型同時寫在「複雜文字」那一欄，一般文件不會這樣寫，拿它當記號
export const faceXml = (font, hint = '') => { const [latin, cjk] = FACES[font].word; return `<w:rFonts${hint} w:ascii="${latin}" w:eastAsia="${cjk}" w:hAnsi="${latin}" w:cs="${cjk}"/>`; };
export const faceOfWord = (a = {}) => Object.keys(FACES).find((k) => { const [latin, cjk] = FACES[k].word; return a['w:ascii'] === latin && a['w:eastAsia'] === cjk && a['w:cs'] === cjk; });
/** 大小的記號是一個看不見的字元樣式，真正的級數另外寫 */
export const sizeStyle = (size) => 'ChizuSize' + size.toUpperCase(), sizeOfStyle = (id) => { const k = /^ChizuSize([A-Z]+)$/.exec(id || '')?.[1].toLowerCase(); return isSize(k) ? k : undefined; };

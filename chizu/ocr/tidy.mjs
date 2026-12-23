// 辨識出來的字整理成人看的樣子：中文字之間不要空格、標點用全形、把看錯的符號換回來。純函式。
const HAN = '\\u2e80-\\u2fdf\\u3005\\u3007\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff',
  WIDE = '，。、；：？！（）「」『』《》〈〉【】…・～';
const han = new RegExp(`[${HAN}]`),
  count = (s, re) => (s.match(re) || []).length;
export const isHan = (c) => han.test(c);

/** 一行字 */
export function tidyLine(raw) {
  let s = String(raw || '')
    .replace(/[\n\r]+/g, ' ')
    .replace(/[|｜¦]+(?=\s|$)|^[|｜¦]+/g, ' ')
    .trim();
  if (!s) return '';
  s = s.replace(new RegExp(`([${HAN}${WIDE}])[ \\u3000]+(?=[${HAN}${WIDE}])`, 'g'), '$1'); // 中文字中間的空格
  if (count(s, new RegExp(`[${HAN}]`, 'g')) >= 2) {
    s = s
      .replace(new RegExp(`([${HAN}]) *, *`, 'g'), '$1，')
      .replace(new RegExp(`([${HAN}]) *; *`, 'g'), '$1；')
      .replace(new RegExp(`([${HAN}]) *: *(?!//|\\d\\d(?!\\d))`, 'g'), '$1：')
      .replace(new RegExp(`([${HAN}]) *\\? *`, 'g'), '$1？')
      .replace(new RegExp(`([${HAN}]) *! *`, 'g'), '$1！')
      .replace(new RegExp(`([${HAN}])[.．](?=[${HAN}]|$)`, 'g'), '$1。')
      .replace(new RegExp(`\\( *([^()（）]*[${HAN}][^()（）]*?) *\\)`, 'g'), '（$1）')
      .replace(/（([^()（）]*)\)/g, '（$1）')
      .replace(/\(([^()（）]*)）/g, '（$1）')
      .replace(new RegExp(`([${HAN}])[-–—一]{2,}(?=[${HAN}])`, 'g'), '$1——');
    s = s
      .replace(/[。，、]+ *[,，]/g, '，')
      .replace(/[•‧・·]/g, '・')
      .replace(new RegExp(` *([${WIDE}]) *`, 'g'), '$1');
  }
  s = s
    .replace(/(\d) *([:：]) *(\d\d)(?!\d)/g, '$1:$3')
    .replace(/(\d) +([.,]) *(?=\d)/g, '$1$2')
    .replace(/(\d)[，](?=\d{3}(?!\d))/g, '$1,')
    .replace(/([A-Za-z0-9_.+-]+) ?@ ?([A-Za-z0-9-]+(?: ?\. ?[A-Za-z0-9-]+)+)/g, (m) => m.replace(/ /g, ''))
    .replace(/(https?) ?: ?\/ ?\/ ?/gi, '$1://');
  return s.replace(/[ \t]{2,}/g, ' ').trim();
}

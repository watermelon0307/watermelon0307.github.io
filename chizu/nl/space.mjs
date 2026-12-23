// 「每個月 1 號」和「每個月1號」是同一句話。比對前先拿掉數字與中文之間的空格，規則就不必處處留空格；輸出時再照原文補回來。
const DIGIT = '[0-9０-９]', HAN = '[\\u4e00-\\u9fff〇]', BLANK = '[ \\u3000\\u00a0]+';
// 「開會 2.買菜」的 2 是編號，不能黏到前面的字
const GAPS = new RegExp(`${DIGIT}${BLANK}(?=${HAN})|${HAN}${BLANK}(?=${DIGIT})(?!${DIGIT}{1,2}[.)、）](?!${DIGIT}))`, 'g');
const NUMBERED = /^[ \t]*([0-9]{1,2})[ \t]+(?=[^0-9\s:/.\-])/gm;

// 「1 開會（換行）2 買菜」：行首的數字是編號，後面的空格要留著
function numberedLines(src) {
  const hits = [...src.matchAll(NUMBERED)];
  return hits.length > 1 && hits.every((m, k) => +m[1] === k + 1) ? new Set(hits.map((m) => m.index + m[0].length)) : new Set();
}

/**
 * 回 { text, at, raw, restore, spaced }：text 是拿掉空格的文字；at(i) 是第 i 個字在原文的位置；raw(from, to) 取回原文那一段；
 * restore(s) 把從 text 切出來的字換回原文；spaced(raw, pos) 把好幾段拼成的標題補回空格。
 * skip：開頭要略過幾個字（「請幫我」）。
 */
export function tighten(src, skip = 0) {
  const keep = numberedLines(src), where = [];
  let text = '', last = skip;
  const copy = (to) => { for (let i = last; i < to; i++) where.push(i); text += src.slice(last, to); };
  for (const m of src.matchAll(GAPS)) {
    const end = m.index + m[0].length;
    if (keep.has(end) || m.index < skip) continue;
    copy(m.index + 1); last = end;
  }
  copy(src.length);
  const raw = (from, to) => (to > from ? src.slice(where[from], where[to - 1] + 1) : '');
  return {
    text, raw, at: (i) => where[i] ?? src.length,
    restore: (s) => { const i = typeof s === 'string' && s ? text.indexOf(s) : -1; return i < 0 ? s : raw(i, i + s.length); },
    spaced: (s, pos) => (pos.length === s.length ? [...s.split('')].map((c, k) => (k && pos[k] === pos[k - 1] + 1 && where[pos[k]] > where[pos[k - 1]] + 1 ? ' ' + c : c)).join('') : s)
  };
}

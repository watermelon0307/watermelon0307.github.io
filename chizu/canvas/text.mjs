// 純文字排版（純函式）：匯出圖片、便利貼自動字級、遠看時的文字線條都用同一套，畫面和匯出才會一致。
// measure(字串) → 寬度，字級固定；瀏覽器用 canvas 量，測試可以給假的。

// 避頭尾：這些標點不能排在行首／行尾
const NO_HEAD = new Set('，。、；：！？）」』】》〉〕｝…‥ー～·,.;:!?)]}%’”々');
const NO_TAIL = new Set('（「『【《〈〔｛([{‘“$＄#＃');
const CJK = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]|[\ud840-\ud87f][\udc00-\udfff]/;

// 切成可以斷行的小段：中日韓一字一段，英數連成一個字，空白自成一段
export function pieces(line) {
  const out = [];
  let word = '';
  const flush = () => { if (word) out.push(word); word = ''; };
  for (const ch of line) {
    if (/\s/.test(ch)) { flush(); out.push(' '); } else if (CJK.test(ch)) { flush(); out.push(ch); } else { word += ch; if (ch === '-' || ch === '/') flush(); }
  }
  flush();
  return bindMarks(out);
}
// 標點黏著前一個字、開括號黏著後一個字，斷行時一起走
function bindMarks(list) {
  const out = [];
  let open = '';
  for (const p of list) {
    if (NO_TAIL.has(p)) { open += p; continue; }
    const cur = open + p;
    open = '';
    if (NO_HEAD.has(p[0]) && out.length && out[out.length - 1] !== ' ') out[out.length - 1] += cur; else out.push(cur);
  }
  if (open) out.push(open);
  return out;
}

export function wrapText(text, maxW, measure) {
  const lines = [];
  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    let line = '', w = 0;
    for (const p of pieces(raw.replace(/\t/g, '    '))) {
      const pw = measure(p);
      if (w + pw <= maxW + 0.01 || (!line && pw <= maxW)) { line += p; w += pw; continue; }
      if (p === ' ') continue;
      if (line) { lines.push(line.replace(/ +$/, '')); line = ''; w = 0; }
      if (pw <= maxW) { line = p; w = pw; continue; }
      // 一個字就比整行寬（長網址）：硬切
      for (const ch of p) { const cw = measure(ch); if (line && w + cw > maxW) { lines.push(line); line = ''; w = 0; } line += ch; w += cw; }
    }
    lines.push(line.replace(/ +$/, ''));
  }
  return lines;
}

// 便利貼：找得下整段字的最大字級。measure 要是「字級 1 的寬度」，之後等比放大就好
export function fitFontSize(text, w, h, measure, { min = 9, max = 28, lineHeight = 1.4 } = {}) {
  if (!text) return max;
  let lo = min, hi = max;
  const fits = (size) => {
    const lines = wrapText(text, w / size, measure);
    return lines.length * size * lineHeight <= h + 0.5 && pieces(text.replace(/\n/g, ' ')).every((p) => measure(p) * size <= w + 0.5);
  };
  if (fits(hi)) return hi;
  for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
  return Math.floor(lo * 2) / 2;
}

// 放不下時最後一行補上刪節號
export function clampLines(lines, max, maxW, measure) {
  if (lines.length <= max) return lines;
  const out = lines.slice(0, Math.max(1, max));
  let last = out[out.length - 1];
  while (last && measure(last + '…') > maxW) last = [...last].slice(0, -1).join('');
  out[out.length - 1] = last + '…';
  return out;
}

const cache = new Map();
// 量「字級 1」的寬度；同一種字體的中文字幾乎等寬，記起來之後 2,000 張便利貼也不會卡
export function makeMeasure(ctx, font = 'sans-serif', weight = 400) {
  const key = weight + '|' + font;
  let widths = cache.get(key);
  if (!widths) cache.set(key, (widths = new Map()));
  return (s) => {
    let w = widths.get(s);
    if (w === undefined) { ctx.font = `${weight} 100px ${font}`; w = ctx.measureText(s).width / 100; if (widths.size > 20000) widths.clear(); widths.set(s, w); }
    return w;
  };
}
// 字型檔下載完，之前用替代字型量的寬度就不準了
export const forgetWidths = () => cache.clear();

// 量文字、截斷、斷行。畫面、PNG、SVG 都用同一份結果，換行位置才會一致。
// 字寬一律量 100px 的字再等比縮放：縮放鏡頭時不用重量。
const cache = new Map();
let ink = null;
let fallback = null;                                                            // 沒有 canvas 的環境（單元測試）用估的

function widthAt100(text, family, weight) {
  if (ink === null) ink = typeof document === 'undefined' ? false : document.createElement('canvas').getContext('2d');
  if (!ink) return [...text].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 ? 100 : ch === ' ' ? 30 : 56), 0);
  const font = `${weight} 100px ${family}`;
  if (fallback !== font) { ink.font = font; fallback = font; }
  return ink.measureText(text).width;
}
export function textWidth(text, size, family, weight = 500) {
  const key = `${weight}|${family}`;
  let map = cache.get(key);
  if (!map) cache.set(key, map = new Map());
  let w = map.get(text);
  if (w === undefined) { if (map.size > 20000) map.clear(); map.set(text, w = widthAt100(text, family, weight)); }
  return (w * size) / 100;
}
// 字型剛載入完：之前用備用字型量的寬度都不算數
export function forgetWidths() { cache.clear(); fallback = null; }

// 放不下就截斷加刪節號。二分找長度，長標題也不會一個字一個字試
export function clip(text, max, measure) {
  if (measure(text) <= max) return text;
  const chars = [...text];
  let lo = 0, hi = chars.length;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (measure(chars.slice(0, m).join('').trimEnd() + '…') <= max) lo = m; else hi = m - 1; }
  return chars.slice(0, Math.max(1, lo)).join('').trimEnd() + '…';
}

// ---------- 斷行 ----------
// 避頭尾：這些標點不能排在行首／行尾
const NO_HEAD = new Set('，。、；：！？）」』】》〉〕｝…‥ー～·,.;:!?)]}%’”々'), NO_TAIL = new Set('（「『【《〈〔｛([{‘“$＄#＃');
const WIDE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]|[\ud83c-\ud87f][\udc00-\udfff]/;

// 切成可以斷行的小段：中日韓一字一段，英數連成一個字；標點黏著旁邊的字一起走
function pieces(line) {
  const out = []; let word = '', open = '';
  const push = (s) => { if (NO_TAIL.has(s)) { open += s; return; } const cur = open + s; open = ''; if (NO_HEAD.has(s[0]) && out.length && out[out.length - 1] !== ' ') out[out.length - 1] += cur; else out.push(cur); };
  const flush = () => { if (word) push(word); word = ''; };
  for (const ch of line) { if (/\s/.test(ch)) { flush(); push(' '); } else if (WIDE.test(ch) || NO_HEAD.has(ch) || NO_TAIL.has(ch)) { flush(); push(ch); } else { word += ch; if (ch === '-' || ch === '/') flush(); } }
  flush(); if (open) out.push(open);
  return out;
}
export function wrap(text, max, measure) {
  const lines = [];
  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    let line = '', w = 0;
    const end = () => { lines.push(line.trimEnd()); line = ''; w = 0; };
    for (const p of pieces(raw)) {
      const pw = measure(p);
      if (w + pw <= max + 0.01) { line += p; w += pw; continue; }
      if (p === ' ') continue;
      if (line) end();
      if (pw <= max) { line = p; w = pw; continue; }
      for (const ch of p) { const cw = measure(ch); if (line && w + cw > max) end(); line += ch; w += cw; }       // 一個字就比整行寬（長網址）：硬切
    }
    end();
  }
  return lines;
}
export function clampLines(lines, most, max, measure) {
  if (lines.length <= most) return lines;
  const out = lines.slice(0, most), last = [...out[most - 1]];
  while (last.length && measure(last.join('') + '…') > max) last.pop();
  out[most - 1] = last.join('').trimEnd() + '…';
  return out;
}

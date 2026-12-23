// 量字寬、截字、換行。瀏覽器用畫布量真正的字體；Node（測試）用估算。
const CJK = /[ᄀ-ᇿ⺀-鿿ꀀ-꓏가-힯豈-﫿︰-﹏＀-｠￠-￦]|[\ud83c-\ud83e][\udc00-\udfff]/;
const cache = new Map();
let pen;

const estimate = (s, px) => { let w = 0; for (const c of s) w += CJK.test(c) ? 1 : /[ilI1.,:'|! ]/.test(c) ? 0.32 : /[mwMW%]/.test(c) ? 0.86 : 0.58; return w * px; };

// 等寬數字（tabular-nums）每個數字一樣寬，但畫布量字不會套用，「1」會量得太窄：用真的元素量一次再代換
const digits = new Map();
function digitWidth(family, weight) {
  const key = weight + '|' + family;
  if (!digits.has(key)) {
    const el = document.createElement('span');
    el.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${weight} 100px ${family}`;
    el.style.fontVariantNumeric = 'tabular-nums';
    el.textContent = '0123456789';
    document.body.appendChild(el);
    digits.set(key, el.getBoundingClientRect().width / 1000);
    el.remove();
  }
  return digits.get(key);
}

/** 字寬（像素）。tabular：這段字會用等寬數字顯示 */
export function textWidth(text, px = 13, family = '', weight = 400, tabular = false) {
  const s = String(text);
  if (typeof document === 'undefined') return estimate(s, px);
  const key = weight + '|' + px + '|' + family + '|' + (tabular ? 't|' : '|') + s;
  let w = cache.get(key);
  if (w === undefined) {
    pen ||= document.createElement('canvas').getContext('2d');
    if (!pen) return estimate(s, px);
    const font = family || 'system-ui, sans-serif', rest = tabular ? s.replace(/\d/g, '') : s;
    pen.font = `${weight} ${px}px ${font}`;
    w = pen.measureText(rest).width + (s.length - rest.length) * (tabular ? digitWidth(font, weight) * px : 0);
    if (cache.size > 4000) cache.clear();
    cache.set(key, w);
  }
  return w;
}
// 網頁字體晚到時，先前量的寬度是備用字體的，要整批丟掉
export const forgetWidths = () => { cache.clear(); digits.clear(); };

export const chars = (s) => Array.from(String(s));

// 放不下就截短加「…」；連一個字都放不下回傳空字串（不顯示比顯示半個字好）
export function fitText(text, max, width) {
  const s = String(text);
  if (width(s) <= max) return s;
  const c = chars(s);
  let lo = 0, hi = c.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (width(c.slice(0, mid).join('').trimEnd() + '…') <= max) lo = mid; else hi = mid - 1; }
  return lo ? c.slice(0, lo).join('').trimEnd() + '…' : '';
}

const NO_START = /^[，。、；：！？）」』》〉】…%,.;:!?)\]}]/;

// 中文逐字可斷、英文單字不拆；最後一行放不下就截斷
export function wrapText(text, max, width, lines = 2) {
  const words = String(text).match(/[A-Za-z0-9À-ɏ'’.\-_/:]+|\s+|[\ud800-\udbff][\udc00-\udfff]|[^]/g) || [];
  const out = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const next = line + words[i];
    if (width(next.trimEnd()) <= max || (line && NO_START.test(words[i]) && width(next) <= max + 6)) { line = next; continue; }
    if (out.length === lines - 1) { line = fitText((line + words.slice(i).join('')).trim(), max, width); break; }
    if (line.trim()) { out.push(line.trim()); line = ''; i--; continue; }
    // 一個英文單字就比整行寬：只能從中間截
    out.push(fitText(words[i], max, width));
  }
  if (line.trim()) out.push(line.trim());
  return out.filter(Boolean).slice(0, lines);
}

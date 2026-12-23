// 跟讀比對：把語音辨識聽到的字跟原句一個一個對，標出哪些有聽到。比的是文字，不是發音評分。
import { plain } from './quiz.mjs';

const units = (text, lang) => (lang === 'en' ? text.match(/[\p{L}\p{N}’']+|[^\p{L}\p{N}’']+/gu) || [] : [...text]);
/** 最長共同子序列：字有聽到、順序也對才算 */
function hits(want, got) {
  const n = want.length, m = got.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)), ok = new Set();
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = want[i] === got[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  for (let i = 0, j = 0; i < n && j < m;) if (want[i] === got[j]) { ok.add(i); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  return ok;
}
function against(target, heard, lang) {
  const parts = units(target, lang).map((t) => ({ t, k: plain(t) })), want = parts.filter((p) => p.k), ok = hits(want.map((p) => p.k), units(heard, lang).map(plain).filter(Boolean)); want.forEach((p, i) => { p.hit = ok.has(i); });
  return { parts: parts.map(({ t, k, hit }) => ({ t, hit: k ? !!hit : null })), percent: want.length ? Math.round((ok.size / want.length) * 100) : 0 };
}
/** 日文的辨識結果有時寫漢字、有時寫假名，兩種寫法都比，取比較像的 → { parts: [{ t, hit: true|false|null 標點 }], percent } */
export function compareSaid(target, heard, lang, kana = '') { const a = against(target, heard, lang), b = kana ? against(kana, heard, lang) : null; return b && b.percent > a.percent ? b : a; }

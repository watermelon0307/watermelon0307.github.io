// 標題斷在哪裡：不把一個詞、一個年份拆成兩行。封面、書裡的標題、報紙的頭條都用這一支。
const HEAD = '，。、；：？\uFF01）」』】》〉…～的了們嗎呢吧啊之', TAIL = '（「『【《〈', NUM = /[〇零一二兩三四五六七八九十百千\d]/, UNIT = /[年月日號歲天夜週次個點時分件張]/;
let seg = null; try { seg = new Intl.Segmenter('zh-Hant', { granularity: 'word' }); } catch { /* 舊一點的瀏覽器沒有，就只看標點和數字 */ }
const CUT = /[A-Za-z0-9\u00C0-\u024F'’.&+\-/:%@#]+|\s+|./gu;
/** 一格一格的字 → 每一格前面那道縫，拆開有多可惜（負的＝很適合拆） */
export function joints(t) {
  const at = [0]; for (const x of t) at.push(at.at(-1) + x.length); const ok = seg ? new Set([...seg.segment(t.join(''))].map((x) => x.index)) : null;
  return t.map((x, i) => { if (!i) return 0; const a = t[i - 1], c = [...a].at(-1), d = [...x][0]; return (/^[，。、；：\s]+$/.test(a) ? -2.4 : 0) + (HEAD.includes(d) ? 5 : 0) + (TAIL.includes(c) ? 5 : 0) + (TAIL.includes(d) ? -.9 : 0) + (ok && !ok.has(at[i]) ? 4 : 0) + (NUM.test(c) && (NUM.test(d) || UNIT.test(d)) ? 4 : 0) + (c === '的' ? -.6 : 0); });
}
/** 拆成 k 行：最長的一行越短越好，也不拆開詞。字太少就回傳比較少行 */
export function split(s, k) {
  const t = String(s || '').trim().match(CUT) || [], n = t.length; k = Math.min(k, n); if (k < 2) return [t.join('')]; const U = t.map((x) => (/^\s+$/.test(x) ? .3 : /^[\u0000-\u024F]+$/.test(x) ? x.length * .56 : 1)), J = joints(t), sum = (a, b) => U.slice(a, b).reduce((x, y) => x + y, 0); let best = null;
  const go = (from, left, at, c) => { if (left === 1) { const all = [0, ...at].map((a, i) => sum(a, at[i] ?? n)), v = Math.max(...all) + c * .5 + (Math.max(...all) - Math.min(...all)) * .12; if (!best || v < best.v) best = { v, at }; return; } for (let i = from + 1; i <= n - left + 1; i++) go(i, left - 1, [...at, i], c + J[i]); };
  if (n > 60) return [t.join('')]; go(0, k, [], 0); const at = [0, ...best.at]; return at.map((a, i) => t.slice(a, at[i + 1] ?? n).join('').trim()).filter(Boolean);
}

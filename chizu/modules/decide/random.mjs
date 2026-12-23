// 公平的亂數：用系統的密碼學亂數，並丟掉會讓某些數字多一點機會的零頭（直接取餘數會偏）。
export function randInt(n) { if (!(n >= 1)) return 0; const limit = Math.floor(4294967296 / n) * n, b = new Uint32Array(1); do crypto.getRandomValues(b); while (b[0] >= limit); return b[0] % n; }
export function shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const sample = (list, k) => shuffle(list).slice(0, Math.max(0, Math.min(k, list.length)));
/** 照份數抽一個，回傳第幾個。份數是整數，所以機會剛好是「份數 ÷ 總份數」 */
export function pickWeighted(weights) { const w = weights.map((x) => Math.max(0, Math.round(x || 0))), total = w.reduce((a, b) => a + b, 0); if (!total) return -1; let r = randInt(total); for (let i = 0; i < w.length; i++) { if (r < w[i]) return i; r -= w[i]; } return -1; }
export const roll = (count, sides) => Array.from({ length: count }, () => 1 + randInt(sides));
/** 從文字讀出選項：一行一個、用頓號逗號分開、「A 還是 B」都可以 */
export const readOptions = (text) => { const s = String(text || '').trim(), by = /\n/.test(s) ? /\n/ : /[、，,；;|｜\/]|還是|或是|或者|\s+vs\.?\s+/i; return [...new Set(s.split(by).map((x) => x.replace(/^\s*(?:[-*•·]|\d{1,3}[.)、．])\s*/, '').replace(/[？?。！!]+$/, '').trim()).filter(Boolean))].slice(0, 200); };

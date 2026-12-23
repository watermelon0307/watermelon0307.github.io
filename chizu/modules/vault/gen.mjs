// 產生密碼，以及估計一組密碼有多難猜。亂數一律來自 crypto.getRandomValues。
//   makePassword({ length, lower, upper, digit, sign, clear })　makePhrase({ words, sep, capital, number })　makePin({ length })
//   generate(設定) → 依 mode 呼叫上面三個；entropy(設定) → 這種設定有幾位元的亂數
//   strength(密碼) → { level: 0–4, bits, label, tip }
import { WORDS } from './words.mjs';

const SETS = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digit: '0123456789', sign: '!@#$%^&*-_=+?' };
const ALIKE = /[Il1O0o]/g;                                                          // 抄寫時容易看錯的字
export const GEN = { mode: 'chars', length: 20, lower: true, upper: true, digit: true, sign: true, clear: true, words: 5, sep: '-', capital: false, number: true, pin: 6 };

// 直接取餘數會讓前面幾個字比較常出現，所以超出整數倍的亂數要重抽
function below(n) { const max = Math.floor(2 ** 32 / n) * n, box = new Uint32Array(1); do crypto.getRandomValues(box); while (box[0] >= max); return box[0] % n; }
const pick = (list) => list[below(list.length)];
const setsOf = (o) => { const on = Object.keys(SETS).filter((k) => o[k]); return (on.length ? on : ['lower']).map((k) => (o.clear ? SETS[k].replace(ALIKE, '') : SETS[k])); };

export function makePassword(options = {}) {
  const o = { ...GEN, ...options }, sets = setsOf(o), all = sets.join(''), n = Math.max(sets.length, o.length);
  // 每一種字元至少要有一個（很多網站會檢查）。整串重抽，不用「先塞再洗牌」，每一種結果的機會才一樣
  for (;;) { const s = Array.from({ length: n }, () => pick(all)).join(''); if (sets.every((set) => [...s].some((c) => set.includes(c)))) return s; }
}
export function makePhrase(options = {}) {
  const o = { ...GEN, ...options }, list = Array.from({ length: o.words }, () => { const w = pick(WORDS); return o.capital ? w[0].toUpperCase() + w.slice(1) : w; });
  if (o.number) list[below(list.length)] += String(below(90) + 10);
  return list.join(o.sep);
}
export const makePin = ({ length = 6 } = {}) => Array.from({ length }, () => below(10)).join('');
export const generate = (o) => (o.mode === 'words' ? makePhrase(o) : o.mode === 'pin' ? makePin({ length: o.pin }) : makePassword(o));
export function entropy(o) {
  if (o.mode === 'words') return o.words * Math.log2(WORDS.length) + (o.number ? Math.log2(90 * o.words) : 0);
  return o.mode === 'pin' ? o.pin * Math.log2(10) : o.length * Math.log2(setsOf(o).join('').length);
}

// ---------- 難猜的程度 ----------
// 照破解的順序估：常見密碼 → 單字 → 鍵盤順序、重複、日期、電話 → 剩下的才一個字一個字試。取最省力的拆法，不是只看長度。
const COMMON = `password passw0rd 123456 12345678 123456789 1234567890 qwerty qwerty123 abc123 iloveyou admin administrator welcome letmein login master monkey dragon sunshine princess football baseball superman batman shadow michael jessica ashley
 daniel andrew jordan charlie trustno1 starwars pokemon hello hello123 freedom whatever secret test guest root user default changeme access mustang hunter killer ginger flower summer winter spring lovely love angel jesus google facebook apple samsung
 iphone android taiwan taipei chinese a123456 aa123456 a12345678 qwe123 zxc123 asd123 1q2w3e4r 1q2w3e 1qaz2wsx qazwsx zaq12wsx 520520 5201314 1314520 woaini woaini1314 wang chen huang zhang chang ji32k7au4a83 au4a83 ji394su3 su3cl3 vup vu04 g4 cl3`.split(/\s+/);
const DICT = new Map([...WORDS.map((w) => [w, 11]), ...COMMON.map((w, i) => [w, 1 + Math.log2(i + 2)])]);
const LEET = { 0: 'o', 1: 'l', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const ROWS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik9ol0p'];
const RUNS = [...ROWS, ...ROWS.map((r) => [...r].reverse().join(''))];
const plainBits = (c, before) => (/[0-9]/.test(c) ? 3.33 : /[a-z]/.test(c) ? 4.7 : /[A-Z]/.test(c) ? 5 : before.includes(c) ? 1 : c.charCodeAt(0) < 128 ? 5.5 : 6);   // 同一個分隔符號第二次就不稀奇了；中文多半是句子，所以一個字只算 6
function pieceBits(raw) {
  const s = raw.toLowerCase(), plain = [...s].map((c) => LEET[c] || c).join(''), twist = (s !== raw ? 1.5 : 0); let best = Infinity;
  if (DICT.has(s)) best = DICT.get(s) + twist; else if (DICT.has(plain)) best = DICT.get(plain) + twist + 2;
  if (s.length >= 3 && RUNS.some((r) => r.includes(s))) best = Math.min(best, 5 + Math.log2(s.length) + twist);
  if (s.length >= 4 && /^[b-df-hj-np-tv-xz]{0,2}([aeiouy]{1,2}[b-df-hj-np-tv-xz]{1,3})+[aeiouy]{0,2}$/.test(s)) best = Math.min(best, 6 + 2.6 * s.length + twist);   // 唸得出來的多半是字典裡的字
  if (/^(19|20)\d\d$/.test(s)) best = Math.min(best, 7);
  if (/^((19|20)\d\d|0?\d\d|1[01]\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(s) || /^(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])((19|20)\d\d)?$/.test(s)) best = Math.min(best, s.length > 4 ? 15 : 9);   // 生日最常被拿來當密碼，民國年也算
  if (/^09\d{8}$/.test(s)) best = Math.min(best, 24);                              // 手機號碼
  return best;
}
function repeatBits(s) { for (let n = 1; n <= s.length / 2; n++) if (s.length % n === 0 && s.slice(0, n).repeat(s.length / n) === s) return guessBits(s.slice(0, n)) + Math.log2(s.length / n); return Infinity; }
function guessBits(text) {
  const n = text.length, best = [0];
  for (let j = 1; j <= n; j++) { best[j] = best[j - 1] + plainBits(text[j - 1], text.slice(0, j - 1)); for (let i = Math.max(0, j - 14); i <= j - 2; i++) best[j] = Math.min(best[j], best[i] + pieceBits(text.slice(i, j))); }
  return Math.min(best[n], n > 1 ? repeatBits(text) : Infinity);
}
const LEVELS = [[28, '太好猜', '一下子就會被猜中。換長一點、沒有規律的。'], [42, '不夠強', '再加長一點，或換成幾個不相關的字。'], [58, '還可以', '重要的帳號建議再長一點。'], [76, '很強', ''], [Infinity, '非常強', '']];
const known = new Map();                                                            // 清單會反覆問同一組；上鎖時由 forget() 清掉
export const forget = () => known.clear();
export function strength(password) {
  const s = String(password || ''); if (!s) return { level: -1, bits: 0, label: '', tip: '' };
  if (known.has(s)) return known.get(s);
  const bits = guessBits(s.slice(0, 100)), level = LEVELS.findIndex(([max]) => bits < max), out = { level, bits: Math.round(bits), label: LEVELS[level][1], tip: LEVELS[level][2] };
  known.set(s, out); return out;
}

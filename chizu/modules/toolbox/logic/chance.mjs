// 亂數：UUID、密碼、抽籤、擲骰、分組。都用瀏覽器的 crypto，不用 Math.random。
export const below = (n) => { const max = Math.floor(2 ** 32 / n) * n, box = new Uint32Array(1); do crypto.getRandomValues(box); while (box[0] >= max); return box[0] % n; };     // 丟掉尾巴，每個數機會才一樣
const byte = (n) => crypto.getRandomValues(new Uint8Array(n)), hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const dashed = (h) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
export function uuid4() { const b = byte(16); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; return dashed(hex(b)); }
/** 開頭是時間，照字母排就是照時間排 */
export function uuid7(now) { const b = byte(16); let t = Math.floor(now); for (let i = 5; i >= 0; i--) { b[i] = t % 256; t = Math.floor(t / 256); } b[6] = (b[6] & 15) | 112; b[8] = (b[8] & 63) | 128; return dashed(hex(b)); }
export const shortId = (n = 12) => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[below(57)]).join('');
export function shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = below(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const drawFrom = (list, n = 1) => shuffle(list).slice(0, n);
export const groupsOf = (list, n) => { const out = Array.from({ length: Math.max(1, Math.min(n, list.length)) }, () => []); shuffle(list).forEach((x, i) => out[i % out.length].push(x)); return out; };
export const roll = (count, sides) => Array.from({ length: count }, () => below(sides) + 1);
export function numbers(from, to, count, unique) { const lo = Math.ceil(Math.min(from, to)), hi = Math.floor(Math.max(from, to)), size = hi - lo + 1; if (unique && count > size) throw new Error(`${lo} 到 ${hi} 只有 ${size} 個數，不能抽出 ${count} 個不重複的。`); if (!unique) return Array.from({ length: count }, () => lo + below(size)); const seen = new Set(); while (seen.size < count) seen.add(lo + below(size)); return [...seen]; }
const SETS = { lower: 'abcdefghijkmnopqrstuvwxyz', upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ', digit: '23456789', sign: '!@#$%&*+-=?_' };
/** 密碼：每一種至少有一個；拿掉 l1O0 這些看不清楚的字 */
export function password(length = 16, kinds = ['lower', 'upper', 'digit', 'sign']) { const sets = kinds.map((k) => SETS[k]).filter(Boolean), all = sets.join(''); if (!all) return ''; return shuffle([...sets.map((s) => s[below(s.length)]), ...Array.from({ length: Math.max(0, length - sets.length) }, () => all[below(all.length)])]).slice(0, length).join(''); }
export const strength = (length, kinds) => Math.round(length * Math.log2(kinds.reduce((s, k) => s + (SETS[k]?.length || 0), 0) || 1));

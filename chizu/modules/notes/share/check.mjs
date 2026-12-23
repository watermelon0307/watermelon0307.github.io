// 分享之前看一遍：上鎖的、私人的、寫著密碼或證件號碼的。純函式。
import { mapWords } from './words.mjs';
const luhn = (s) => { const d = s.replace(/\D/g, ''); let n = 0; for (let i = 0; i < d.length; i++) { let x = +d[d.length - 1 - i]; if (i % 2) { x *= 2; if (x > 9) x -= 9; } n += x; } return n % 10 === 0 && !/^(\d)\1+$/.test(d); };
const twId = (s) => { const at = 'ABCDEFGHJKLMNPQRSTUVXYWZIO'.indexOf(s[0]) + 10, w = [1, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1], d = [Math.floor(at / 10), at % 10, ...[...s.slice(1)].map(Number)]; return d.reduce((n, x, i) => n + x * w[i], 0) % 10 === 0; };
// 每一種：名稱、樣子、第幾個括號是要遮的那一段、再確認一次的方法
const KINDS = [
  ['金鑰', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)|\b(?:sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|xox[abprs]-[\w-]{10,})/g, 0],
  ['密碼', /(?:密碼|password|passwd|pwd|pin\s*碼?)\s*(?:是|為|[:：=])\s*([^\s，。,、；;]{3,})/gi, 1], ['身分證字號', /(?:^|[^A-Za-z0-9])([A-Z][1289]\d{8})(?!\d)/g, 1, twId],
  ['信用卡號', /(?:^|[^\d-])(\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{1,7})(?!\d)/g, 1, luhn], ['銀行帳號', /(?:帳號|帳戶)\s*(?:是|為|[:：])?\s*(\d[\d-]{8,18}\d)/g, 1],
  ['手機號碼', /(?:^|\D)(09\d{2}[ -]?\d{3}[ -]?\d{3})(?!\d)/g, 1], ['電子信箱', /([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g, 1]
];
/** 一段字裡看起來不該外流的東西：[{ kind, text, from, to }]，照位置排，不重疊 */
export function findSecrets(text) {
  const s = String(text || ''), out = [];
  for (const [kind, re, g, ok] of KINDS) for (const m of s.matchAll(re)) { const hit = m[g] ?? m[0], from = m.index + m[0].lastIndexOf(hit); if (ok && !ok(hit)) continue; if (!out.some((x) => from < x.to && from + hit.length > x.from)) out.push({ kind, text: hit, from, to: from + hit.length }); }
  return out.sort((a, b) => a.from - b.from);
}
export const maskText = (text) => { const s = String(text || ''); let out = '', at = 0; for (const x of findSecrets(s)) { out += s.slice(at, x.from) + '●●●●'; at = x.to; } return out + s.slice(at); };
/** 給人看的樣子：頭尾各留一點，中間遮掉 */
export const hint = (t) => (t.length <= 4 ? '●●●' : `${t.slice(0, 2)}●●●${t.slice(-1)}`);
export const maskNote = (note) => ({ ...note, title: maskText(note.title || ''), blocks: mapWords(note.blocks || [], maskText) });
const PRIVATE = /^(?:私人|私密|隱私|機密|不公開|private|secret)$/i;
export const isPrivate = (n) => !!(n.secret || n.private || (n.tags || []).some((t) => PRIVATE.test(t)));
/** 看一批筆記：上鎖的一律不能分享；私人的、有敏感內容的列出來讓人決定 */
export function checkShare(notes, textOf) { const locked = [], secret = [], found = []; for (const n of notes) { if (n.sealed) { locked.push(n); continue; } if (isPrivate(n)) secret.push(n); for (const x of findSecrets(textOf(n))) found.push({ note: n, kind: x.kind, text: hint(x.text) }); } return { locked, secret, found }; }

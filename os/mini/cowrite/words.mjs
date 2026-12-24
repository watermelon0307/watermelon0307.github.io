// 文字的事：算字數、分段、最後一句、[[連結]]、兩個版本差在哪裡。都不碰畫面。
const HAN = '〇一二三四五六七八九';
/** 字數：中日韓一個字算一個，英文和數字一串算一個，標點不算 */
export const count = (t) => (String(t || '').match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{3134f}]|[\p{L}\p{N}]+?(?=[\u3040-\u30ff\u3400-\u9fff]|[^\p{L}\p{N}'’-]|$)/gu) || []).length;
export const num = (n) => Math.round(n || 0).toLocaleString('zh-TW');
/** 1 → 一、12 → 十二、107 → 一〇七 */
export const han = (n) => (n < 10 ? HAN[n] : n < 20 ? '十' + (n % 10 ? HAN[n % 10] : '') : n < 100 ? HAN[Math.floor(n / 10)] + '十' + (n % 10 ? HAN[n % 10] : '') : [...String(n)].map((c) => HAN[c]).join(''));
export const BREAK = Symbol('換場');
/** 內文 → 一段一段；空行只是分段，一整行的 *** 或 ＊＊＊ 是換場 */
export const paras = (t) => String(t || '').replace(/\r/g, '').split('\n').map((x) => x.replace(/^[\s\u3000]+|\s+$/g, '')).filter(Boolean).map((x) => (/^([*＊]\s*){3,}$|^[-—]{3,}$/.test(x) ? BREAK : x));
/** 最後一句，最多 max 個字：蓋著寫的時候只露出這一句，桌上那一本也用這一句 */
export function tail(t, max = 60) {
  const p = paras(t).filter((x) => x !== BREAK).at(-1) || '', s = p.match(/[^。！？!?…]+[。！？!?…]*[」』”’）)]*/g) || [p]; let out = s.at(-1).trim(); if (count(out) < 3 && s.length > 1) out = (s.at(-2) + s.at(-1)).trim();
  const c = [...out]; return c.length > max ? '…' + c.slice(-max).join('') : out;
}
export const head = (t, max = 60) => { const c = [...(paras(t).find((x) => x !== BREAK) || '')]; return c.length > max ? c.slice(0, max).join('') + '…' : c.join(''); };
/** 「**重點**」和「[[連結]]」拆成一塊一塊：字串，或 { em }、{ to, text } */
export function bits(t) {
  const out = []; let i = 0; for (const m of String(t).matchAll(/\*\*([^*\n]{1,120})\*\*|\[\[([^[\]\n|]{1,40})(?:\|([^[\]\n]{1,60}))?\]\]/g)) { if (m.index > i) out.push(t.slice(i, m.index)); out.push(m[1] ? { em: m[1] } : { to: m[2].trim(), text: (m[3] || m[2]).trim() }); i = m.index + m[0].length; }
  if (i < t.length) out.push(t.slice(i)); return out;
}
export const linksIn = (t) => [...new Set(bits(String(t || '')).filter((x) => x.to).map((x) => x.to))];
export const plain = (t) => bits(String(t || '')).map((x) => (typeof x === 'string' ? x : x.em || x.text)).join('');
/** 兩個版本：去掉前後一樣的，中間是 [前面一樣, 拿掉的, 加上的, 後面一樣] */
export function diff(a, b) { const x = [...String(a || '')], y = [...String(b || '')]; let i = 0, j = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++; while (j < x.length - i && j < y.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++; return [x.slice(0, i).join(''), x.slice(i, x.length - j).join(''), y.slice(i, y.length - j).join(''), x.slice(x.length - j).join('')]; }
/** 直排的時候：兩位以內的數字橫著擠在一格，長一點的英文數字躺著 */
export const upright = (t) => String(t).split(/(?<![\w.])(\d{1,2}|[!！?？]{2})(?![\w.])/);

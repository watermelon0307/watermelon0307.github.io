// 要填的空格：${名稱}、${名稱=預設值}。填進去的時候照語言處理引號，值裡有空白或引號也不會壞掉。
// JavaScript、Bash、PHP… 自己也用 ${…}：英文名稱先當成程式本身的寫法，使用者指定過（on）才算空格；中文名稱一定是空格。
import { langOf } from '../../editor/blocks/tokens.mjs';

const HOLE = /\$\{([^${}\n]{1,60})\}/g, CJK = /[\u3040-\u30ff\u3400-\u9fff]/, NAME = /^[A-Za-z_\u3040-\u30ff\u3400-\u9fff][\w \-\u3040-\u30ff\u3400-\u9fff]*$/, OWN = new Set(['js', 'ts', 'bash', 'php', 'kt', 'yaml']);
const read = (raw) => { const i = raw.indexOf('='), name = (i < 0 ? raw : raw.slice(0, i)).trim(); return NAME.test(name) ? { name, def: i < 0 ? '' : raw.slice(i + 1).trim() } : null; };
const mine = (name, lang, on) => CJK.test(name) || !OWN.has(lang) || on.includes(name);
export const isSecret = (name) => /金鑰|密碼|權杖|密鑰|token|secret|passw|pwd|api[ _-]?key/i.test(name);

function scan(text, lang, on, want) {
  const l = langOf(lang), out = new Map(); for (const m of String(text || '').matchAll(HOLE)) { const h = read(m[1]); if (!h || mine(h.name, l, on || []) !== want) continue; const old = out.get(h.name); if (!old) out.set(h.name, h); else if (!old.def) old.def = h.def; } return [...out.values()];
}
/** 要填的：[{ name, def }] */
export const blanksOf = (text, lang, on) => scan(text, lang, on, true);
/** 看起來是程式本身的 ${name}，可以改成要填的 */
export const ownOf = (text, lang, on) => scan(text, lang, on, false).map((h) => h.name);

// 這個位置在哪一種引號裡面
function inQuote(text, i) {
  let q = ''; for (let k = text.lastIndexOf('\n', i - 1) + 1; k < i; k++) { const c = text[k]; if (c === '\\' && q !== "'") k++; else if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'" || c === '`') q = c; } return q;
}
const NEED = /[\s;&|<>()$`"'\\!#]/, OPTIONS = /^-{1,2}\w[\w=./:-]*(?:\s+[\w=./:-]+)*$/;
function shell(v, q) {
  if (q === "'") return v.replace(/'/g, "'\\''"); if (q === '"') return v.replace(/[\\"`]/g, '\\$&').replace(/\$(?!\w)/g, '\\$'); if (OPTIONS.test(v) || !NEED.test(v.replace(/\$\w+/g, ''))) return v;
  const home = v.startsWith('~/') ? '~/' : ''; return `${home}'${v.slice(home.length).replace(/'/g, "'\\''")}'`;                        // 「我的 資料夾」沒有引號會被當成兩個
}
function put(v, q, lang) {
  if (lang === 'bash') return shell(v, q); if (lang === 'sql') return q === "'" ? v.replace(/'/g, "''") : v; if (!q || lang === 'html' || lang === 'md' || !lang) return v;
  return v.replace(/\\/g, '\\\\').split(q).join('\\' + q).replace(/\n/g, '\\n');
}
/** 把值填進去 → { text, missing:[還沒填的名稱] }；沒填又沒有預設值的留著原樣 */
export function fill(text, lang, vals = {}, on = []) {
  const l = langOf(lang), missing = new Set(), src = String(text || '');
  return { text: src.replace(HOLE, (m, raw, i) => { const h = read(raw); if (!h || !mine(h.name, l, on || [])) return m; const v = String(vals?.[h.name] ?? '') || h.def; if (!v) { missing.add(h.name); return `\${${h.name}}`; } return put(v, inQuote(src, i), l); }), missing: [...missing] };
}

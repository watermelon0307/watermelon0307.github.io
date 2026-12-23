// 讀樣式與程式裡的 class 名稱（css-names、css-loaded 兩支測試共用）
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export const ROOT = new URL('../../chizu/', import.meta.url).pathname;
const SKIP = new Set(['vendor', 'fonts', 'icons']);
export const walk = (d, out = []) => { for (const f of readdirSync(d)) { if (SKIP.has(f)) continue; const p = join(d, f); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); } return out; };
export const unit = (p) => { const r = relative(ROOT, p).split('/'); return r[0] === 'modules' ? 'modules/' + r[1] : r.length > 1 ? r[0] : 'top'; };
const grab = (t, i, o, c) => { let d = 0; for (let k = i; k < t.length; k++) { if (t[k] === o) d++; else if (t[k] === c && !--d) return t.slice(i + 1, k); } return ''; };
const QUOTED = /'([^']*)'|"([^"]*)"|`([^`$]*)/g;
/** 程式裡寫到的 class：class="…"、class=${…}、cx(…)、className、classList、class: '…' */
export function classesIn(t) {
  const out = new Set(), add = (s = '') => { for (const x of s.split(/\s+/)) if (/^[a-zA-Z][\w-]*$/.test(x)) out.add(x); }, all = (s) => { for (const q of s.matchAll(QUOTED)) add(q[1] ?? q[2] ?? q[3]); };
  for (const m of t.matchAll(/class="([^"]*)"/g)) add(m[1].replace(/\$\{[^}]*\}/g, ' ')); for (const m of t.matchAll(/class=\$\{/g)) all(grab(t, m.index + m[0].length - 1, '{', '}')); for (const m of t.matchAll(/\bcx\(/g)) all(grab(t, m.index + 2, '(', ')'));
  for (const m of t.matchAll(/className\s*=\s*['"`]([^'"`$]*)/g)) add(m[1]); for (const m of t.matchAll(/classList\.(?:add|toggle|remove)\(([^)]*)\)/g)) all(m[1]); for (const m of t.matchAll(/class: ['"]([^'"]*)/g)) add(m[1]); return out;
}
/** 全站共用的字首與狀態：不算誰的名字 */
export const shared = (c) => /^(?:is|has|cz|t|sh)-|^(?:sp|ic|num|on|end|sr)$/.test(c);

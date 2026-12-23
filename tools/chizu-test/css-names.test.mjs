// 樣式名稱不會撞在一起：模組的樣式載入後會一直留著，兩個模組取一樣的 class，去過甲再到乙，乙的版面就會跑掉。
// 這裡把每一條選擇器和別的模組畫面上真的用到的 class 對一遍；故意沿用別人樣式的寫在 KNOWN。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../../chizu/', import.meta.url).pathname, SKIP = new Set(['vendor', 'fonts', 'icons']);
const KNOWN = [
  ['modules/board', 'canvas', '.cv-image'], ['modules/canvas', 'canvas', '.cv-'],            // 參考板、畫布替共用的畫布加樣子
  ['modules/today', 'modules/noise', '.td-b'], ['modules/today', 'modules/time', '.td-b'],   // 今日頁上的小卡
  ['modules/dev', 'ext', '.xv-'], ['modules/writer', 'editor', '.is-'],                      // 寫作工作室套在編輯器外面
  ['modules/prompts', 'modules/post', '.pp'],                                                // 郵局送出去的是獨立的網頁
];
const walk = (d, out = []) => { for (const f of readdirSync(d)) { if (SKIP.has(f)) continue; const p = join(d, f); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); } return out; };
const unit = (p) => { const r = relative(ROOT, p).split('/'); return r[0] === 'modules' ? 'modules/' + r[1] : r.length > 1 ? r[0] : 'top'; };
const grab = (t, i, o, c) => { let d = 0; for (let k = i; k < t.length; k++) { if (t[k] === o) d++; else if (t[k] === c && !--d) return t.slice(i + 1, k); } return ''; };
const QUOTED = /'([^']*)'|"([^"]*)"|`([^`$]*)/g;
/** 程式裡寫到的 class：class="…"、class=${…}、cx(…)、className、classList、class: '…' */
function classesIn(t) {
  const out = new Set(), add = (s = '') => { for (const x of s.split(/\s+/)) if (/^[a-zA-Z][\w-]*$/.test(x)) out.add(x); }, all = (s) => { for (const q of s.matchAll(QUOTED)) add(q[1] ?? q[2] ?? q[3]); };
  for (const m of t.matchAll(/class="([^"]*)"/g)) add(m[1].replace(/\$\{[^}]*\}/g, ' ')); for (const m of t.matchAll(/class=\$\{/g)) all(grab(t, m.index + m[0].length - 1, '{', '}')); for (const m of t.matchAll(/\bcx\(/g)) all(grab(t, m.index + 2, '(', ')'));
  for (const m of t.matchAll(/className\s*=\s*['"`]([^'"`$]*)/g)) add(m[1]); for (const m of t.matchAll(/classList\.(?:add|toggle|remove)\(([^)]*)\)/g)) all(m[1]); for (const m of t.matchAll(/class: ['"]([^'"]*)/g)) add(m[1]); return out;
}
const split = (h) => { const r = []; let d = 0, b = ''; for (const c of h) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) { r.push(b.trim()); b = ''; } else b += c; } if (b.trim()) r.push(b.trim()); return r; };
function selectors(css) { const out = []; let buf = ''; for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) { if (ch === '{') { const h = buf.trim(); buf = ''; if (h && h[0] !== '@') out.push(...split(h)); } else if (ch === '}' || ch === ';') buf = ''; else buf += ch; } return out; }
const shared = (c) => /^(?:is|has|cz|t|sh)-|^(?:sp|ic|num|on|end|sr)$/.test(c);

const files = walk(ROOT), uses = new Map(), imports = new Map();
for (const f of files.filter((x) => /\.m?js$/.test(x) && !x.endsWith('/files.js'))) {
  const u = unit(f), t = readFileSync(f, 'utf8'); if (!uses.has(u)) { uses.set(u, new Set()); imports.set(u, new Set()); } for (const c of classesIn(t)) uses.get(u).add(c);
  for (const m of t.matchAll(/['"](\.\.?\/[^'"]+?)['"]/g)) imports.get(u).add(unit(join(f, '..', m[1])));
}

test('不同模組的樣式名稱不會撞在一起', () => {
  const bad = new Map();
  for (const f of files.filter((x) => x.endsWith('.css'))) {
    const u = unit(f); if (u === 'css' || u === 'shell') continue;
    for (const s of selectors(readFileSync(f, 'utf8'))) {
      const own = [...s.replace(/:not\([^)]*\)/g, '').matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]).filter((c) => !shared(c)); if (!own.length) continue;
      for (const [v, words] of uses) { if (v === u || v === 'modules/site' || imports.get(v).has(u) || !own.every((c) => words.has(c)) || KNOWN.some(([a, b, p]) => a === u && b === v && s.includes(p))) continue; const k = `${u} 的樣式會套到 ${v}`; (bad.get(k) || bad.set(k, new Set()).get(k)).add(s); }
    }
  }
  assert.deepEqual([...bad].map(([k, l]) => `${k}：${[...l].slice(0, 5).join('　')}${l.size > 5 ? `（共 ${l.size} 條）` : ''}`), [], '替其中一個模組換一個前綴');
});
test('動畫名稱不重複（@keyframes 是全站共用的）', () => {
  const who = new Map(); for (const f of files.filter((x) => x.endsWith('.css'))) for (const m of readFileSync(f, 'utf8').matchAll(/@keyframes\s+([\w-]+)/g)) (who.get(m[1]) || who.set(m[1], new Set()).get(m[1])).add(unit(f));
  assert.deepEqual([...who].filter(([, l]) => l.size > 1).map(([k, l]) => `${k}：${[...l].join('、')}`), []);
});

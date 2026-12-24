// 樣式名稱不會撞在一起：模組的樣式載入後會一直留著，兩個模組取一樣的 class，去過甲再到乙，乙的版面就會跑掉。
// 這裡把每一條選擇器和別的模組畫面上真的用到的 class 對一遍；故意沿用別人樣式的寫在 KNOWN。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, walk, unit, classesIn, shared } from './css-kit.mjs';

const KNOWN = [
  ['modules/board', 'canvas', '.cv-image'], ['modules/canvas', 'canvas', '.cv-'],            // 參考板、畫布替共用的畫布加樣子
  ['modules/today', 'modules/noise', '.td-b'], ['modules/today', 'modules/time', '.td-b'],   // 今日頁上的小卡
  ['modules/dev', 'ext', '.xv-'], ['modules/writer', 'editor', '.is-'],                      // 寫作工作室套在編輯器外面
  ['modules/prompts', 'modules/post', '.pp'],                                                // 郵局送出去的是獨立的網頁
];
const split = (h) => { const r = []; let d = 0, b = ''; for (const c of h) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) { r.push(b.trim()); b = ''; } else b += c; } if (b.trim()) r.push(b.trim()); return r; };
function selectors(css) { const out = []; let buf = ''; for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) { if (ch === '{') { const h = buf.trim(); buf = ''; if (h && h[0] !== '@') out.push(...split(h)); } else if (ch === '}' || ch === ';') buf = ''; else buf += ch; } return out; }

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
test('只寫狀態字的樣式（.is-big b 這種）不會漏到別的模組去：前面要有自己的 class', () => {
  const bad = []; for (const f of files.filter((x) => x.endsWith('.css'))) {
    const u = unit(f); if (!u.startsWith('modules/')) continue;
    for (const s of selectors(readFileSync(f, 'utf8'))) { const all = [...s.replace(/:not\([^)]*\)/g, '').matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]); if (!all.length || !all.every((c) => /^(?:is|has)-/.test(c)) || /[#[]/.test(s)) continue; const who = [...uses].filter(([v, words]) => v !== u && all.every((c) => words.has(c)) && !KNOWN.some(([a, b, p]) => a === u && b === v && s.includes(p))).map(([v]) => v); if (who.length) bad.push(`${u}：${s} → ${who.slice(0, 6).join('、')}`); }
  }
  assert.deepEqual(bad, []);
});
test('動畫名稱不重複（@keyframes 是全站共用的）', () => {
  const who = new Map(); for (const f of files.filter((x) => x.endsWith('.css'))) for (const m of readFileSync(f, 'utf8').matchAll(/@keyframes\s+([\w-]+)/g)) (who.get(m[1]) || who.set(m[1], new Set()).get(m[1])).add(unit(f));
  assert.deepEqual([...who].filter(([, l]) => l.size > 1).map(([k, l]) => `${k}：${[...l].join('、')}`), []);
});

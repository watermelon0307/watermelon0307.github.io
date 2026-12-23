// 有沒有接起來：伺服器給前端的每一支函式都有人呼叫、每一個登記的畫面都從某個地方走得到。
//   node tools/social-test/wired.mjs
// 「✗」完全沒有人提到；「?」有出現這個字，但不是直接的 rpc('…')／go(…, '…')，要自己看一眼（例如用變數決定名字）。
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const REPO = join(new URL('./', import.meta.url).pathname, '../..'), MIG = join(REPO, 'supabase/migrations');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = [...walk(join(REPO, 'os')), ...readdirSync(REPO).map((f) => join(REPO, f))].filter((f) => /\.(m?js|html)$/.test(f) && !/index\.app\.js$|\.dc\.html$/.test(f)).map((f) => [relative(REPO, f), readFileSync(f, 'utf8')]);
const fns = readdirSync(join(REPO, 'supabase/functions')).flatMap((d) => (statSync(join(REPO, 'supabase/functions', d)).isDirectory() ? walk(join(REPO, 'supabase/functions', d)) : [])).filter((f) => /\.(ts|m?js)$/.test(f)).map((f) => [relative(REPO, f), readFileSync(f, 'utf8')]);
const said = (word, list = files) => list.filter(([, s]) => s.includes("'" + word + "'") || s.includes('"' + word + '"')).map(([f]) => f);

let bad = 0; const all = new Map();
for (const f of readdirSync(MIG).filter((f) => /^202703(1[1-9]|[23]\d)_/.test(f)).sort()) for (const m of readFileSync(join(MIG, f), 'utf8').matchAll(/create or replace function\s+public\.warmth_link_([a-z0-9]\w*)\s*\(/gi)) all.set(m[1], f);
console.log('伺服器函式 ' + all.size + ' 支');
for (const [name, from] of all) {
  const call = new RegExp("\\b(?:rpc|post|read|act)\\(\\s*['\"]" + name + "['\"]"); if (files.some(([, s]) => call.test(s)) || fns.some(([, s]) => s.includes('warmth_link_' + name))) continue;
  const near = said(name); if (!near.length) { bad++; console.log('✗ ' + name + '（' + from + '）沒有人呼叫'); } else console.log('? ' + name + '（' + from + '）：' + near.slice(0, 4).join('、'));
}
const reg = readFileSync(join(REPO, 'os/social/go.mjs'), 'utf8'), keys = [...reg.matchAll(/^\s{2}(\w+): \(\) => import\('([^']+)'\)/gm)].map((m) => [m[1], m[2]]);
console.log('登記的畫面 ' + keys.length + ' 個');
for (const [key, file] of keys) {
  const direct = new RegExp("\\b(?:go|page|open|to)\\([^()]{0,60}['\"]" + key + "['\"]"), own = 'os/social/' + file; const others = files.filter(([f]) => f !== 'os/social/go.mjs' && !/\/app\.mjs$/.test(f));
  if (others.some(([, s]) => direct.test(s))) continue; const near = said(key, others);
  if (!near.length) { bad++; console.log('✗ 畫面 ' + key + '（' + file + '）沒有地方打開'); } else console.log('? 畫面 ' + key + '（' + file + '）：' + near.slice(0, 4).join('、'));
}
process.exit(bad ? 1 : 0);

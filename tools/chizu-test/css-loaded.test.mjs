// 畫面檔要自己帶樣式：從別的頁面打開某個模組的視窗時，沒有人會幫忙載入那個模組的 style.css。
// 少了它，第一次打開是沒排版的樣子，去過那一頁之後又正常，很難發現，所以在這裡整批對。
// 自己那一頁（view.mjs 走得到的）由外殼載入，不用寫。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { ROOT, walk, unit, classesIn, shared } from './css-kit.mjs';

const KNOWN = [/^modules\/forms\/(fill\/|bundle)/, /^modules\/(today\/board|board\/soft|garden\/draw)\.mjs /];   // 表單的填寫頁會整包匯出，樣式由打開它的人帶；後面三個從外面只拿資料，不畫畫面
const BUSY = process.env.CHIZU_BUSY && new RegExp(process.env.CHIZU_BUSY);
const files = walk(ROOT).filter((f) => !/\/chizu\/app\//.test(f)), css = files.filter((f) => f.endsWith('.css')), body = new Map(css.map((f) => [f, readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')]));
const defs = new Map(); for (const [f, t] of body) for (const m of t.matchAll(/\.([a-zA-Z][\w-]*)/g)) (defs.get(m[1]) || defs.set(m[1], new Set()).get(m[1])).add(f);
const common = (f) => /\/chizu\/(css|shell|core)\//.test(f), times = (f, c) => body.get(f).split('.' + c).length;

const info = new Map();
for (const f of files.filter((x) => x.endsWith('.mjs'))) {
  const t = readFileSync(f, 'utf8'), at = (s) => { const p = resolve(dirname(f), s); return existsSync(p) ? p : null; }, page = /\/module\.mjs$/.test(f) && t.match(/\n {2}load: \(\) => import\('([^']+)'\)/)?.[1];
  const hard = [...t.matchAll(/(?:^|\n)\s*(?:import|export)\b[^;'"]*?from\s*['"](\.[^'"]+)['"]/g), ...t.matchAll(/(?:^|\n)\s*import\s*['"](\.[^'"]+)['"]/g)].map((m) => at(m[1])).filter(Boolean);
  const soft = [...t.matchAll(/\bimport\(\s*['"](\.[^'"]+)['"]\s*\)/g)].filter((m) => m[1] !== page).map((m) => at(m[1])).filter(Boolean), loads = new Set();
  if (/loadCSS/.test(t)) for (const m of t.matchAll(/(?:new URL|\bcss)\(['"]([^'"]+\.css)['"]/g)) loads.add(resolve(dirname(f), m[1]));
  const need = [...classesIn(t)].filter((c) => !shared(c) && defs.has(c)).map((c) => [c, [...defs.get(c)]]).filter(([, l]) => !l.some(common)).map(([c, l]) => [c, l.filter((x) => unit(x) === unit(f)).sort((a, b) => times(b, c) - times(a, c))]).filter(([, l]) => l.length);
  info.set(f, { hard, soft, loads, need, u: unit(f) });
}
/** 載入 f 的那一刻就會一起載入的樣式（包含它直接 import 的檔案） */
function carried(f, have) { const now = new Set(have), stack = [f], did = new Set(); while (stack.length) { const g = stack.pop(); if (did.has(g)) continue; did.add(g); const i = info.get(g); if (!i) continue; for (const l of i.loads) now.add(l); stack.push(...i.hard); } return now; }

test('從別的頁面打開的畫面，樣式會跟著來', () => {
  const bad = new Map();
  const follow = (root, from, have) => {
    const seen = new Set(), visit = (f, had) => {
      const i = info.get(f); if (!i) return; const now = carried(f, had), key = f + [...now].filter((x) => unit(x) === i.u).sort().join(); if (seen.has(key)) return; seen.add(key);
      for (const [c, l] of i.need) if (!l.some((x) => now.has(x))) { const k = `${relative(ROOT, f)} 少了 ${relative(ROOT, l[0])}`; (bad.get(k) || bad.set(k, { c, from }).get(k)); }
      for (const g of [...i.hard, ...i.soft]) if (info.get(g)?.u === info.get(root).u) visit(g, now);
    }; visit(root, have);
  };
  for (const [f, i] of info) { if (/\/module\.mjs$/.test(f)) follow(f, '指令或工具', new Set()); if (!/modules\/index\.mjs$/.test(f)) for (const g of [...i.hard, ...i.soft]) { const j = info.get(g); if (j && j.u !== i.u && j.u.startsWith('modules/')) follow(g, relative(ROOT, f), i.loads); } }
  const list = [...bad].filter(([k]) => !KNOWN.some((r) => r.test(k)) && !(BUSY && BUSY.test(k))).map(([k, v]) => `${k}（.${v.c}；從 ${v.from} 打開）`);
  assert.deepEqual(list, [], "在那個檔案的 import 後面加：loadCSS(new URL('./style.css', import.meta.url).href)");
});

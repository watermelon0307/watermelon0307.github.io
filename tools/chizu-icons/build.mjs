// 產生 chizu/icons/sprite.svg、names.json、words.json（中文名稱，來源是 words.txt）與 brands.svg。只改了 words.txt 時用 --words，不需要圖示套件。
// 用法：在暫存資料夾 npm i lucide-static simple-icons，再跑 node tools/chizu-icons/build.mjs <node_modules 路徑>
// 除了 names.mjs 列給使用者挑的，程式裡寫到的圖示名稱（Lucide 的，或 alias.mjs 對得到的舊名稱）也會自動收進來。
import { readFileSync, existsSync, writeFileSync, renameSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { GROUPS } from './names.mjs';
import { ALIAS } from './alias.mjs';
import { BRANDS } from './brands.mjs';

const icons = new URL('../../chizu/icons/', import.meta.url).pathname;
const words = (list) => {
  const all = Object.fromEntries(readFileSync(new URL('words.txt', import.meta.url), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
  writeFileSync(icons + 'words.json', JSON.stringify(Object.fromEntries(list.filter((n) => all[n]).map((n) => [n, all[n]]))) + '\n');
  const no = list.filter((n) => !all[n]); console.log(`中文名稱 ${list.length - no.length} 個${no.length ? '；words.txt 還沒有：' + no.join(' ') : ''}`);
};
if (process.argv[2] === '--words') { words(Object.values(JSON.parse(readFileSync(icons + 'names.json', 'utf8'))).flat()); process.exit(0); }
const nm = process.argv[2] || process.env.CHIZU_NPM || 'node_modules', root = join(nm, 'lucide-static/icons');
if (!existsSync(root)) { console.error('找不到圖示套件：' + root); process.exit(1); }
const has = new Set(readdirSync(root).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4)));
// 圓、方、線都換成 <path>：畫布與匯出 SVG 只要認得路徑就能畫同一套圖示
const N = (v) => +(+v).toFixed(3), at = (s, k, d = 0) => +(s.match(new RegExp(`\\s${k}="([^"]+)"`))?.[1] ?? d);
const ell = (x, y, a, b) => `M${N(x - a)} ${N(y)}a${N(a)} ${N(b)} 0 1 0 ${N(a * 2)} 0a${N(a)} ${N(b)} 0 1 0 ${N(-a * 2)} 0Z`;
const toD = (tag, s) => {
  if (tag === 'path') return s.match(/\sd="([^"]+)"/)[1];
  if (tag === 'circle') return ell(at(s, 'cx'), at(s, 'cy'), at(s, 'r'), at(s, 'r'));
  if (tag === 'ellipse') return ell(at(s, 'cx'), at(s, 'cy'), at(s, 'rx'), at(s, 'ry'));
  if (tag === 'line') return `M${at(s, 'x1')} ${at(s, 'y1')}L${at(s, 'x2')} ${at(s, 'y2')}`;
  if (tag === 'polyline' || tag === 'polygon') return 'M' + s.match(/points="([^"]+)"/)[1].trim().split(/[\s,]+/).map(Number).reduce((o, v, i, a) => (i % 2 ? o : [...o, `${v} ${a[i + 1]}`]), []).join('L') + (tag === 'polygon' ? 'Z' : '');
  const x = at(s, 'x'), y = at(s, 'y'), w = at(s, 'width'), h = at(s, 'height'), r = Math.min(at(s, 'rx', at(s, 'ry')), w / 2, h / 2);
  return r ? `M${N(x + r)} ${y}h${N(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${N(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${N(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${N(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`;
};
// 封閉的形狀另外吃 --ict：外觀選「淡彩」圖示時，只有這些形狀鋪一層很淡的底色，開口的線不會被填出奇怪的三角形
const CLOSED = ' style="fill:var(--ict,var(--icf,none))"';
const inner = (n) => [...readFileSync(join(root, n + '.svg'), 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').matchAll(/<(path|circle|ellipse|line|polyline|polygon|rect)\b([^>]*)>/g)].map((m) => toD(m[1], m[2])).map((d) => `<path d="${d}"${/z\s*$/i.test(d) ? CLOSED : ''}/>`).join('');
// 線條粗細用 --sw、要填滿（星號、愛心亮起來）用 --icf；畫法寫在 symbol 上，任何 <use> 都直接可用
const LINE = 'stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" style="fill:var(--icf,none);stroke-width:var(--sw,1.75)"';
const out = [], seen = new Set(), missing = [];
const add = (id, n = id) => { if (seen.has(id)) return; seen.add(id); out.push(`<symbol id="${id}" viewBox="0 0 24 24" ${LINE}>${inner(n)}</symbol>`); };
const groups = Object.fromEntries(Object.entries(GROUPS).map(([k, v]) => [k, v.split(' ').filter((n) => { if (has.has(n)) { add(n); return true; } missing.push(n); return false; })]));
const pick = out.length;
// 程式裡寫到的名稱
const app = new URL('../../chizu/', import.meta.url).pathname, used = new Set();
const scan = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) { if (!['vendor', 'icons', 'fonts'].includes(e.name)) scan(join(d, e.name)); } else if (/\.(mjs|html)$/.test(e.name)) for (const m of readFileSync(join(d, e.name), 'utf8').matchAll(/['"`]([a-z][a-z0-9]*(?:-[a-z0-9]+)*)['"`]/g)) used.add(m[1]); } };
scan(app);
for (const n of [...used].sort()) { const to = has.has(n) ? n : Object.hasOwn(ALIAS, n) && ALIAS[n]; if (to) add(n, to); }
const dir = app + 'icons/', put = (f, t) => { writeFileSync(f + '.tmp' + process.pid, t); renameSync(f + '.tmp' + process.pid, f); };   // 整個寫好才換上去，同時有人在讀也不會讀到一半
put(dir + 'sprite.svg', `<svg xmlns="http://www.w3.org/2000/svg">${out.join('')}</svg>\n`);
put(dir + 'names.json', JSON.stringify(groups) + '\n'); words(Object.values(groups).flat());
// 外部服務的標誌（Simple Icons，CC0；商標屬於各公司，只用來標示連線的對象）
const si = join(nm, 'simple-icons/icons'); let b = 0;
if (existsSync(si)) { put(dir + 'brands.svg', `<svg xmlns="http://www.w3.org/2000/svg">${Object.entries(BRANDS).map(([id, f]) => { const p = join(si, f + '.svg'); if (!existsSync(p)) { missing.push('品牌:' + f); return ''; } b++; return `<symbol id="${id}" viewBox="0 0 24 24">${readFileSync(p, 'utf8').match(/<path[^>]*>(?:<\/path>)?/)[0]}</symbol>`; }).join('')}</svg>\n`); put(dir + 'brands.mjs', `// 由 tools/chizu-icons/build.mjs 產生：brands.svg 裡有哪些標誌\nexport const BRANDS = new Set(${JSON.stringify(Object.keys(BRANDS).join(' '))}.split(' '));\n`); }
console.log(`圖示 ${out.length} 個（可以挑的 ${pick} 個、程式用到再補的 ${out.length - pick} 個）、品牌 ${b} 個；找不到：${missing.join(' ') || '無'}`);

// 離線地圖的底圖：各國輪廓（Natural Earth，公有領域）＋台灣縣市界（內政部開放資料，經 taiwan-atlas 整理，MIT）。
// 用法：node tools/chizu-build/atlas.mjs <world-atlas 解開的資料夾> <taiwan-atlas 解開的資料夾>
// 輸出 chizu/vendor/atlas.json：{ q 一度切成幾格, arcs:[[x0,y0,dx,dy,…]], land:[{ id, n 名稱, r:[[第幾條弧（負數＝倒著走，-1 是第 0 條）]] }] }，w 是世界、t 是台灣。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [, , world, taiwan] = process.argv, read = (p) => JSON.parse(readFileSync(p, 'utf8'));

function points(topo) { const { scale: s, translate: t } = topo.transform; return topo.arcs.map((a) => { let x = 0, y = 0; return a.map(([dx, dy]) => [(x += dx) * s[0] + t[0], (y += dy) * s[1] + t[1]]); }); }
// Douglas–Peucker：離直線不到 tol 的點拿掉，頭尾一定留著，相鄰兩塊才接得起來
function thin(p, tol) { if (p.length < 3) return p; const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]]; while (st.length) { const [a, b] = st.pop(); let m = 0, k = -1; const [ax, ay] = p[a], [bx, by] = p[b], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; for (let i = a + 1; i < b; i++) { const [x, y] = p[i]; let d; if (!L) d = (x - ax) ** 2 + (y - ay) ** 2; else { const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)); d = (x - ax - u * dx) ** 2 + (y - ay - u * dy) ** 2; } if (d > m) { m = d; k = i; } } if (k > 0 && m > tol * tol) { keep[k] = 1; st.push([a, k], [k, b]); } } return p.filter((_, i) => keep[i]); }
const area = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(s / 2); };
const near = ([x, y]) => x > 116 && x < 147 && y > 20 && y < 46;                    // 台灣、日本、韓國一帶留細一點

function pack(topo, part, { q, tol, name, skip, small }) {
  const raw = points(topo), arcs = [], map = new Map(), land = [];
  const use = (i) => { const k = i < 0 ? ~i : i; if (!map.has(k)) { const p = thin(raw[k], tol(raw[k][0])), out = []; let px = 0, py = 0; p.forEach(([x, y], n) => { const X = Math.round(x * q), Y = Math.round(y * q); if (!n) out.push(X, Y); else if (X !== px || Y !== py) out.push(X - px, Y - py); px = X; py = Y; }); map.set(k, arcs.push(out) - 1); } const n = map.get(k); return i < 0 ? -n - 1 : n; };
  for (const g of topo.objects[part].geometries) { if (skip?.(g)) continue; const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [], rings = []; for (const p of polys) for (const r of p) { const pts = r.flatMap((i) => (i < 0 ? raw[~i].slice().reverse() : raw[i])); if (area(pts) < small(pts[0])) continue; rings.push(r.map(use)); } if (rings.length) land.push({ ...name(g), r: rings }); }
  return { q, arcs, land };
}
// 國名換成中文：先用英文名稱找到兩碼代號，再交給瀏覽器同一套的地區名稱
const zh = new Intl.DisplayNames(['zh-Hant-TW'], { type: 'region' }), en = new Intl.DisplayNames(['en'], { type: 'region' }), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', key = (x) => x.toLowerCase().normalize('NFD').replace(/[^a-z]/g, ''), codes = new Map();
for (const a of A) for (const b of A) { try { const n = en.of(a + b); if (n && n !== a + b && !codes.has(key(n))) codes.set(key(n), a + b); } catch { /* 沒有這個代號 */ } }
const ALIAS = { 'Trinidad and Tobago': 'TT', 'Cabo Verde': 'CV', 'N. Cyprus': 'CY', Somaliland: 'SO', 'W. Sahara': 'EH', 'United States of America': 'US', 'Dem. Rep. Congo': 'CD', 'Dominican Rep.': 'DO', 'Falkland Is.': 'FK', 'Fr. S. Antarctic Lands': 'TF', 'Côte d\'Ivoire': 'CI', 'Central African Rep.': 'CF', Congo: 'CG', 'Eq. Guinea': 'GQ', eSwatini: 'SZ', Palestine: 'PS', Myanmar: 'MM', Czechia: 'CZ', 'Bosnia and Herz.': 'BA', Macedonia: 'MK', 'S. Sudan': 'SS', 'Solomon Is.': 'SB', Turkey: 'TR', 'Cook Is.': 'CK', 'Marshall Is.': 'MH', 'N. Mariana Is.': 'MP', 'U.S. Virgin Is.': 'VI', 'British Virgin Is.': 'VG', 'Cayman Is.': 'KY', 'Turks and Caicos Is.': 'TC', 'Faeroe Is.': 'FO', 'Fr. Polynesia': 'PF', 'Pitcairn Is.': 'PN', 'St. Vin. and Gren.': 'VC', 'St. Kitts and Nevis': 'KN', 'Antigua and Barb.': 'AG', 'St. Pierre and Miquelon': 'PM', 'Wallis and Futuna Is.': 'WF', 'S. Geo. and the Is.': 'GS', 'Heard I. and McDonald Is.': 'HM', 'Br. Indian Ocean Ter.': 'IO', 'Hong Kong': 'HK', Macao: 'MO', 'São Tomé and Principe': 'ST', Åland: 'AX', 'St-Martin': 'MF', 'St-Barthélemy': 'BL', Vatican: 'VA', 'Dem. Rep. Korea': 'KP', Korea: 'KR', Kosovo: 'XK' };
const miss = [], nameOf = (n) => { const c = ALIAS[n] || codes.get(key(n)); if (!c) { miss.push(n); return ['', '']; } return [c, zh.of(c) || n]; };
const w = read(join(world, 'countries-50m.json')), t = read(join(taiwan, 'counties-10t.json'));
const out = { from: 'Natural Earth（公有領域）、內政部國土測繪中心縣市界（taiwan-atlas，MIT）', w: pack(w, 'countries', { q: 200, tol: (p) => (near(p) ? 0.012 : 0.07), small: (p) => (near(p) ? 0.002 : 0.06), skip: (g) => g.properties.name === 'Taiwan', name: (g) => { const [id, n] = nameOf(g.properties.name); return { id, n }; } }), t: pack(t, 'counties', { q: 4000, tol: () => 0.0011, small: () => 0.00002, name: (g) => ({ id: g.properties.COUNTYNAME, n: g.properties.COUNTYNAME }) }) };
writeFileSync(new URL('../../chizu/vendor/atlas.json', import.meta.url), JSON.stringify(out));
console.log('世界', out.w.land.length, '塊', out.w.arcs.reduce((n, a) => n + a.length / 2, 0), '點；台灣', out.t.land.length, '塊', out.t.arcs.reduce((n, a) => n + a.length / 2, 0), '點；', Math.round(JSON.stringify(out).length / 1024), 'KB');
if (miss.length) console.log('沒有中文名稱：' + miss.join('、'));

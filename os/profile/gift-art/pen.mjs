// 畫禮物用的小工具。每一張都是 120×120 的紙：光從左上來，東西站在 y=104 的地面上，影子往右下。
// 這裡只組出 SVG 字串，最後放進 <img>（見 index.mjs）；字串全部是寫死的，沒有任何別人給的內容。
const n = (v) => +(+v).toFixed(2);
const stop = (x, i, all) => { const [at, c, o] = Array.isArray(x) ? x : [i / (all.length - 1 || 1), x]; return `<stop offset="${n(at)}" stop-color="${c}"${o == null ? '' : ` stop-opacity="${o}"`}/>`; };
const unit = (v) => (v.some((x) => Math.abs(x) > 1.6) ? ' gradientUnits="userSpaceOnUse"' : '');
/** 線性漸層：lin('a', ['#fff', [.4, '#eee'], '#ccc'], [x1, y1, x2, y2])。座標超過 1 就是紙上的位置 */
export const lin = (id, stops, v = [0, 0, 1, 1]) => `<linearGradient id="${id}" x1="${v[0]}" y1="${v[1]}" x2="${v[2]}" y2="${v[3]}"${unit(v)}>${stops.map(stop).join('')}</linearGradient>`;
/** 放射漸層：[圓心 x, y, 半徑, 亮點 x, y] */
export const rad = (id, stops, v = [.36, .3, .8]) => `<radialGradient id="${id}" cx="${v[0]}" cy="${v[1]}" r="${v[2]}"${v[3] == null ? '' : ` fx="${v[3]}" fy="${v[4]}"`}${unit(v)}>${stops.map(stop).join('')}</radialGradient>`;
export const clip = (id, ...kids) => `<clipPath id="${id}">${kids.join('')}</clipPath>`;
/** 面、線、橢圓、方塊、群組。more 是其他屬性 */
export const d = (path, fill, more = '') => `<path d="${path}" fill="${fill}" ${more}/>`;
export const s = (path, stroke, w = 1, more = '') => `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
export const e = (cx, cy, rx, ry, fill, more = '') => `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" ${more}/>`;
export const r = (x, y, w, h, rx, fill, more = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${rx}" fill="${fill}" ${more}/>`;
export const g = (t, ...kids) => `<g ${/^[a-z]+\(/.test(t) ? `transform="${t}"` : t}>${kids.flat(9).filter(Boolean).join('')}</g>`;
/** 不透明度的簡寫 */
export const o = (v) => `opacity="${v}"`;
/** 一排、一圈：每一個算一次 */
export const many = (count, fn) => Array.from({ length: count }, (_, i) => fn(i, i / (count - 1 || 1))).join('');
/** 固定的亂數：同一顆種子永遠畫出同一張 */
export const dice = (seed) => { let x = seed * 7919 + 17; return () => { x = (x * 48271) % 2147483647; return x / 2147483647; }; };
/** 橢圓裡面撒點：回傳路徑，用圓頭的線畫出來就是點 */
export const specks = (count, seed, cx, cy, rx, ry, keep = () => true) => { const z = dice(seed); let out = ''; for (let i = 0, k = 0; i < count && k < count * 9; k++) { const a = z() * 6.2832, q = Math.sqrt(z()), x = cx + Math.cos(a) * rx * q, y = cy + Math.sin(a) * ry * q; if (keep(x, y)) { out += `M${n(x)} ${n(y)}h.01`; i++; } } return out; };
/** 暗面的網點：越靠右下越密，像印出來的。用在哪個形狀上就用那個形狀的遮罩裁掉 */
export const grain = (count, seed, x, y, w, h, bend = 2.6) => { const z = dice(seed); let out = ''; for (let i = 0, k = 0; i < count && k < count * 14; k++) { const a = z(), b = z(); if (z() < ((a * 1.1 + b * .9) / 2) ** bend) { out += `M${n(x + a * w)} ${n(y + b * h)}h.01`; i++; } } return out; };
/** 沿著一條參數曲線擺東西（鍊子、珠子、葉子） */
export const along = (count, at, fn) => many(count, (i, t) => { const [x, y] = at(t), [u, v] = at(Math.min(1, t + .001)), [p, q] = at(Math.max(0, t - .001)); return fn(n(x), n(y), n(Math.atan2(v - q, u - p) * 57.2958), i, t); });
/** 平針織出來的紋路：一格一格的 V。cw、ch 是一針的寬和高 */
export const knit = (id, dark, lite, cw = 4.2, ch = 3.6, k = 1) => `<pattern id="${id}" width="${cw}" height="${ch}" patternUnits="userSpaceOnUse"><path d="M0 0l${cw / 2} ${n(ch * .7)}l${cw / 2}-${n(ch * .7)}M0 ${ch}l${cw / 2} ${n(ch * .7)}l${cw / 2}-${n(ch * .7)}" fill="none" stroke="${dark}" stroke-width="${n(.95 * k)}" opacity=".42"/><path d="M0-1l${cw / 2} ${n(ch * .7)}l${cw / 2}-${n(ch * .7)}M0 ${n(ch - 1)}l${cw / 2} ${n(ch * .7)}l${cw / 2}-${n(ch * .7)}" fill="none" stroke="${lite}" stroke-width="${n(.75 * k)}" opacity=".48"/></pattern>`;
/** 布紋 */
export const cloth = (id, c, w = 3, more = '') => `<pattern id="${id}" width="${w}" height="${w}" patternUnits="userSpaceOnUse"><path d="M0 0H${w}M0 0V${w}" fill="none" stroke="${c}" stroke-width=".4" ${more}/></pattern>`;
/** 一片葉子：從 (x, y) 往角度 a 長出去，上半亮、下半暗 */
export const leaf = (x, y, len, w, a, up, low, rib = '#fff', bend = 0) => g(`translate(${n(x)} ${n(y)}) rotate(${n(a)})`,
  d(`M0 0C${n(len * .2)} ${n(-w)} ${n(len * .62)} ${n(-w * 1.1)} ${len} ${bend}C${n(len * .6)} ${n(bend * .5 + w * .1)} ${n(len * .3)} ${n(w * .1)} 0 0Z`, up), d(`M0 0C${n(len * .24)} ${n(w)} ${n(len * .68)} ${n(w * 1.02)} ${len} ${bend}C${n(len * .6)} ${n(bend * .5 + w * .1)} ${n(len * .3)} ${n(w * .1)} 0 0Z`, low),
  s(`M0 0C${n(len * .3)} ${n(w * .1)} ${n(len * .6)} ${n(bend * .5 + w * .1)} ${n(len * .94)} ${n(bend * .94)}`, rib, .7, o(.42)));
/** 地上的影子 */
export const ground = (cx = 63, rx = 36, ry = 4.6, y = 104, dark = .3) => rad('gnd', [[0, '#0B1322', dark], [.55, '#0B1322', dark * .55], [1, '#0B1322', 0]], [.5, .5, .5]) + e(cx, y, rx, ry, 'url(#gnd)');
/** 一整張：漸層和遮罩在前，畫在後 */
export const sheet = (defs, ...kids) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs>${defs}</defs>${kids.flat(9).filter(Boolean).join('')}</svg>`;

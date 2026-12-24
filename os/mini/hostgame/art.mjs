// 紙劇場的畫：每一種玩法一塊布、一個景。全部是剪紙：平塗的色塊，下面墊一道偏移的影子。內容美術，顏色寫死。
// 景的畫布是 390×230，底邊是舞台地面，左右都多畫了一截，戲台寬的時候露出來；手、骰子、帽子在牌桌上也會單獨用到。
const f = (n) => +n.toFixed(1), all = (k) => k.flatMap((x) => (!x ? [] : typeof x[0] === 'string' ? [x] : all(x))), P = (d, fill, o) => ['path', { d, fill, ...o }], L = (d, stroke, w, o) => ['path', { d, fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...o }], O = (cx, cy, rx, fill, ry = rx, o) => ['ellipse', { cx: f(cx), cy: f(cy), rx: f(rx), ry: f(ry), fill, ...o }], G = (t, ...k) => ['g', { transform: t }, all(k)];
const SH = '#1C1220', shadow = (k, dx = 2.5, dy = 3.5) => ['g', { transform: `translate(${dx} ${dy})`, opacity: .2 }, all(k)];
/** 一片紙：影子加本體 */
const cut = (d, fill, o) => [shadow([P(d, SH)]), P(d, fill, o)];
const line = (d, c, w) => [shadow([L(d, SH, w)]), L(d, c, w)];
const box = (x, y, w, h, r = 0) => (r ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z` : `M${x} ${y}h${w}v${h}h${-w}z`), ell = (cx, cy, rx, ry = rx) => `M${f(cx - rx)} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`;

/** 每一種玩法：c 布幕（底、暗、亮）、sky 天幕、floor 地板（底、縫）、trim 金邊、ink 天幕上的字 */
export const LOOK = {
  soup: { c: ['#2B7072', '#1D5356', '#41898A'], sky: '#EFE0BC', floor: ['#B98A5C', '#94683F'], trim: '#E3B04B', ink: '#22393B' },
  have: { c: ['#B14A32', '#8B3524', '#C9654A'], sky: '#F2DDBF', floor: ['#A97B52', '#835A37'], trim: '#EBC061', ink: '#43241B' },
  truth: { c: ['#2C3A6B', '#1E294F', '#435287'], sky: '#5B6C9E', floor: ['#6B5A6E', '#4F4157'], trim: '#E6B655', ink: '#F5EBCF' },
  chain: { c: ['#C98B25', '#A36C15', '#DDA547'], sky: '#F4EACD', floor: ['#B4845A', '#8D6039'], trim: '#B5442C', ink: '#43301A' },
  taboo: { c: ['#74395A', '#562643', '#8E5273'], sky: '#F0D9CE', floor: ['#A37361', '#7E5445'], trim: '#E5B14F', ink: '#3E1D30' },
  spy: { c: ['#3E3F4A', '#2A2B34', '#565864'], sky: '#DCD5C3', floor: ['#8A7A68', '#67594A'], trim: '#C94A34', ink: '#25262D' },
  table: { c: ['#255A45', '#184232', '#397259'], sky: '#EDE4C8', floor: ['#A9764A', '#815430'], trim: '#E2B24E', ink: '#1E3A2D' }
};

// ---------- 可以單獨用的東西 ----------
/** 一隻手，伸出 n 根手指（100×130）。跟平常比數字一樣：五根全開，四根收拇指，三根再收小指 */
export function hand(n, tone = '#2F5F73', dark = '#234A5A', light = '#4B7F94') {
  const up = [[], [1], [1, 2], [1, 2, 3], [1, 2, 3, 4], [0, 1, 2, 3, 4]][Math.max(0, Math.min(5, n))], F = [null, [32.6, 27, 12.4], [46, 15, 12.8], [59.4, 20, 12.4], [71.8, 35, 11]], out = [], fold = [];
  for (let i = 1; i < 5; i++) { const [x, y, w] = F[i]; out.push(['M' + x + ' 78V' + (up.includes(i) ? y : 62), w]); if (!up.includes(i)) fold.push([x, w]); }
  const thumb = up.includes(0) ? ['M36 98C24 90 17 80 10 66', 12.6] : ['M34 96C36 90 44 87 58 88', 12.6], palm = 'M26 74h52v20c0 13-7 20-14 24v14H38v-14c-7-5-12-13-12-22z';
  const whole = (c) => [...out.map(([d, w]) => L(d, c, w)), ...(up.includes(0) ? [L(thumb[0], c, thumb[1])] : []), P(palm, c)];
  return [shadow(whole(SH)), ...whole(tone), ...fold.map(([x, w]) => [P(box(x - w / 2, 62, w, 25, w / 2 - .4), dark), P(box(x - w / 2 + 1.2, 62, w - 2.4, 22.4, w / 2 - 1.4), light)]).flat(), ...(up.includes(0) ? [L('M40 104c-3-9-1-15 6-20', dark, 1.8)] : [L(thumb[0], dark, thumb[1] + 2.4), L(thumb[0], light, thumb[1])]), P(box(34, 128, 34, 9, 3), dark)];
}
/** 一頂紳士帽（80×54）；band 是帽帶的顏色，out＝倒過來放在地上 */
export function hat(band = '#E9DFC9', c = '#4A4B57', dark = '#2F3039', light = '#666875') {
  const crown = 'M19 36C17 14 22 7 31 8c4 .4 5 4 9 4s5-3.600 9-4c9-1 14 6 12 28z', brim = 'M2 38c8-5 22-6 38-6s30 1 38 6c-3 8-20 11-38 11S5 46 2 38z';
  return [shadow([P(crown, SH), P(brim, SH)], 2, 3), P(brim, c), P('M2 38c8-5 22-6 38-6s30 1 38 6c-10-2-24-3-38-3s-28 1-38 3z', light), P(crown, c), P('M24 34C22 16 25 11 31 12c-2 6-2 13-1.400 22z', light), P('M18.700 28.500c12 4 30.600 4 42.600 0 .2 3 .1 6-.3 8.500-12 4.300-30 4.300-42 0-.4-2.500-.5-5.500-.3-8.500z', band), P('M57 29.900c1.500-.4 3-.9 4.300-1.400.2 3 .1 6-.3 8.500-1.300.5-2.700.9-4 1.200z', dark, { opacity: .35 })];
}
/** 每個人一種紙：底、暗、亮 */
export const PAPER = [['#2F5F73', '#234A5A', '#4B7F94'], ['#E3A437', '#B87B1B', '#F0BE62'], ['#74395A', '#562643', '#93597B'], ['#3F7A55', '#2B5A3D', '#5F9A74'], ['#B14A32', '#8B3524', '#CD6C52'], ['#46558C', '#313D6B', '#6473AA'], ['#8A6A3F', '#694E2B', '#A98A5D'], ['#4A4B57', '#2F3039', '#6B6D7B']];
const PIPS = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.27, .23], [.73, .23], [.27, .5], [.73, .5], [.27, .77], [.73, .77]] };
/** 一顆骰子的正面（60×60）。六面用點，其他面數用形狀加數字 */
export function die(v, sides = 6, paper = '#FBF5E6', ink = '#2A2B31', red = '#B8402B') {
  if (sides === 6) return [shadow([P(box(5, 5, 50, 50, 11), SH)], 2, 3), P(box(5, 5, 50, 50, 11), '#D9CDB2'), P(box(5, 5, 50, 47, 11), paper), ...PIPS[v].map(([x, y]) => O(5 + x * 50, 4 + y * 48, v === 1 ? 7.6 : 5, v === 1 ? red : ink))];
  const n = { 2: 0, 4: 3, 8: 4, 10: 4, 12: 5, 20: 6 }[sides] ?? 0, R = 27, pts = Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + i / n * 2 * Math.PI; return [30 + R * Math.cos(a) * (n === 4 && sides === 10 ? .82 : 1), 30 + (n === 3 ? 5 : 0) + R * Math.sin(a)]; }), d = n ? 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'z' : ell(30, 30, 25), round = { 'stroke-width': 5, 'stroke-linejoin': 'round' };
  return [shadow([P(d, SH, { stroke: SH, ...round })], 2, 3), P(d, paper, { stroke: paper, ...round }), n > 3 && L(`M${pts.map((p) => f(30 + (p[0] - 30) * .66) + ' ' + f(30 + (p[1] - 30) * .66)).join('L')}z`, '#DCCFB3', 1.4), n === 0 && P(ell(30, 30, 20.500), 'none', { stroke: '#DCCFB3', 'stroke-width': 1.4 }), ['text', { x: 30, y: n === 3 ? 41 : 38.500, 'text-anchor': 'middle', 'font-size': String(v).length > 2 ? 17 : 23, 'font-weight': 600, fill: ink, class: 'host-dn' }, String(v)]].filter(Boolean);
}
/** 斜放的骰子：三個面，用在景裡 */
function cube(x, y, s, [top, left, right], paper = ['#FFFAEC', '#E9DEC4', '#CFC09D'], ink = '#2A2B31') {
  const a = s * .866, b = s * .5, face = (m, v, c) => ['g', { transform: `matrix(${m.map(f).join(' ')})` }, [P('M0 0h1v1H0z', c), ...PIPS[v].map(([u, w]) => O(u, w, v === 1 ? .15 : .095, v === 1 ? '#B8402B' : ink).map((q, i) => (i === 1 ? { ...q, cx: u, cy: w, rx: v === 1 ? .15 : .095, ry: v === 1 ? .15 : .095 } : q)))]];
  return [shadow([P(`M${f(x)} ${f(y - 2 * b)}l${f(a)} ${f(b)}v${s}l${f(-a)} ${f(b)}l${f(-a)} ${f(-b)}v${-s}z`, SH)], 4, 4), face([a, b, -a, b, x, y - 2 * b], top, paper[0]), face([a, b, 0, s, x - a, y - b], left, paper[1]), face([a, -b, 0, s, x, y], right, paper[2])];
}
/** 問號形狀的熱氣 */
const steam = (x, y, c) => [L(`M${x - 17} ${y - 38}c0-24 38-26 38-1 0 20-20 18-20 36`, c, 8.500), O(x + 1, y + 13, 5.200, c)];
/** 一排海浪：剪成鱗片狀 */
const waves = (y, w, fill, off, lace) => { let a = `M${off - 208} ${y}`, b = ''; for (let x = off - 208; x < 600; x += w) { a += `a${w / 2} ${f(w * .42)} 0 0 1 ${w} 0`; b += `M${x + 6} ${y + 2}a${w / 2 - 6} ${f(w * .42 - 6)} 0 0 1 ${w - 12} 0`; } return [shadow([P(a + 'V250H-208z', SH)], 0, -3), P(a + 'V250H-208z', fill), L(b, lace, 1.500)]; };
const seat = (x, y, c, l) => [...line(`M${x - 25} ${y}V${y - 62}q0-20 25-20t25 20V${y}`, c, 6), L(`M${x - 13} ${y - 2}V${y - 56}q0-11 13-11t13 11V${y - 2}`, c, 3.500), ...line(`M${x - 27} ${y + 6}L${x - 33} ${y + 50}M${x + 27} ${y + 6}L${x + 33} ${y + 50}M${x - 17} ${y + 8}L${x - 19} ${y + 36}M${x + 17} ${y + 8}L${x + 19} ${y + 36}`, c, 5.500), O(x, y + 6, 34, c, 10), O(x, y + 3, 34, l, 9.500)];

/** 帽子、豎起的領子，臉是空的 */
const figure = (band) => [cut('M-56 240c-2-42 10-62 34-68h44c24 6 36 26 34 68v110h-112z', '#3E3F4A'), O(0, 146, 21, '#1F2027', 25), cut('M-3 206L-34 180c0-14 6-24 14-28 2 14 8 25 18 34z', '#565864'), cut('M3 206L34 180c0-14-6-24-14-28-2 14-8 25-18 34z', '#565864'), P('M-3 206h6v140h-6z', '#2A2B34'), O(0, 222, 2.600, '#C5BCA6'), G('translate(-48 88) scale(1.2)', hat(band))];

/** 佈景。回傳一串圖形，畫在 390×230 上；手、鏈子、帽子可以給現在的樣子 */
export const SCENE = {
  soup: () => [
    O(195, 104, 78, '#F2B667'), O(195, 104, 66, '#F6C784'), waves(156, 52, '#93C0B8', 6, '#C4DDD3'), waves(180, 52, '#5FA3A0', 32, '#93C5BF'),
    G('translate(0 6)', line('M262 78L226 146', '#8C5A34', 7), line('M276 86L236 148', '#A66E42', 7)),
    G('translate(0 6)', cut('M123 140C123 184 156 206 195 206S267 184 267 140z', '#FBF3DF'), P('M126.500 160c4 11 9 19 16 26 32 8 73 8 105 0 7-7 12-15 16-26-40 9-97 9-137 0z', '#2B7072'), P('M133 172l9-7 10 9 10-9 11 10 11-10 11 10 11-10 11 10 11-10 10 9 10-9 9 7', 'none', { stroke: '#FBF3DF', 'stroke-width': 2.200 }), O(195, 140, 72, '#FFFBF0', 17), O(195, 141, 63, '#C97A28', 13.200), O(195, 143, 58, '#DE9239', 10.500), O(186, 141, 24, '#5D7340', 8.500), P('M166 139c6-9 34-9 40 0-6 5-34 5-40 0z', '#7C9150'), L('M178 134l-4 9M190 133l1 11M200 135l3 7M168 139h38', '#465A2F', 1.500), O(213, 140, 5, '#7C9150', 3.600)),
    G('translate(195 124) scale(.8) translate(-195 -104)', shadow(steam(195, 92, SH), 2, 2.500), steam(195, 92, '#FFFBF0')), waves(214, 52, '#2B7072', 4, '#5FA3A0')],
  have: (l = [5, 3]) => {
    let r = ''; for (let i = 0; i < 26; i += 2) { const a = Math.PI * (i / 26) - Math.PI, b = Math.PI * ((i + 1) / 26) - Math.PI; r += `M195 232L${f(195 + 470 * Math.cos(a))} ${f(232 + 470 * Math.sin(a))}L${f(195 + 470 * Math.cos(b))} ${f(232 + 470 * Math.sin(b))}z`; }
    const n = l.length, rows = n > 4 ? 2 : 1, per = Math.ceil(n / rows), k = rows === 2 ? .7 : [1.32, 1.32, 1.32, .98, .78][n], gap = rows === 2 ? 62 : n === 2 ? 142 : 300 / (n + .5);
    return [P(r, '#EBC79B'), O(195, 234, 96, '#E7A15A', 84), O(195, 234, 80, '#EDB473', 69), ...l.map((up, i) => { const row = (i / per) | 0, m = row ? n - per : per, c = i % per - (m - 1) / 2, flip = c > 0; return G(`translate(${f(195 + c * gap)} ${rows === 2 ? (row ? 232 : 162) : 232}) rotate(${f(c * (n === 2 ? 15 : 5))}) scale(${flip ? -k : k} ${k}) translate(-52 -128)`, hand(up, ...PAPER[i % PAPER.length])); })];
  },
  truth: () => [P('M195 78L74 232h242z', '#F6E2A4'), P('M195 78L108 232h174z', '#FBEDC0'), O(195, 214, 78, '#E4C67E', 12), line('M195 -30V62', '#1E294F', 3), G('translate(0 30)', cut('M164 56c0-18 12-27 31-27s31 9 31 27z', '#E0A13A'), P('M170 53c1-12 7-18 16-20-5 5-7 12-7 20z', '#F1C06B'), P(box(160, 54, 70, 6, 3), '#B97A1E'), O(195, 62, 9, '#FFF8DF', 5)), G('translate(195 212) scale(.86) translate(-195 -210)', seat(195, 158, '#26305A', '#435287'))],
  chain: (word = '天空氣球場') => {
    const at = (t) => [195 + t * 190, 158 - 66 * t * t], C = ['#B5442C', '#2B7072', '#2C3A6B', '#D9962C', '#B5442C'], R = [-.58, -.29, 0, .29, .58].map(at), link = (a, b, c) => { const t = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, w = Math.hypot(b[0] - a[0], b[1] - a[1]) - 29; return G(`translate(${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}) rotate(${f(t)})`, cut(box(-w / 2, -8, w, 16, 8), c), L(`M${f(8 - w / 2)} -3.500h${f(w - 16)}`, 'rgba(255,255,255,.35)', 1.600)); };
    return [O(195, 236, 190, '#EBD9A6', 92), O(195, 238, 150, '#E3CB8C', 66), ...R.map(([x, y], i) => [...cut(ell(x, y, 25), C[i]), O(x, y, 17.500, '#FFFAEC'), ['text', { x: f(x), y: f(y + 7.500), 'text-anchor': 'middle', 'font-size': 21, 'font-weight': 700, fill: '#33261A', class: 'host-ch' }, [...word][i] || '']]).flat(), L(`M-170 -60Q0 60 ${f(R[0][0] - 24)} ${f(R[0][1] - 9)}M${f(R[4][0] + 24)} ${f(R[4][1] - 9)}Q390 60 560 -60`, '#8D6039', 2.500), ...['#E8B24A', '#C8644A', '#4F8E8E', '#56669B'].map((c, i) => link(R[i], R[i + 1], c))];
  },
  taboo: () => [O(96, 236, 150, '#E8C3B3', 120), O(96, 236, 112, '#DDAE9C', 88), G('translate(200 150) scale(.82) translate(-190 -134)', [[-15, 84, 96], [-5, 112, 132], [5, 144, 104], [15, 172, 108]].map(([a, y, w], i) => G(`rotate(${a} 176 ${y + 9})`, cut(box(198, y, w, 19, 3), '#25262C'), i === 1 && P(box(198 + w - 30, y + 5, 20, 9, 2), '#F0D9CE'))),
    ...cut('M94 146l12 60c2 7 20 6 19-2l-9-50z', '#9C5E16'), ...cut('M74 118L172 66c14 34 14 96 0 128L74 152z', '#E3A437'), P('M74 118L172 66c4 9 7 20 8.600 32L74 129z', '#F0C069'), ...cut(ell(174, 130, 17, 65), '#B87B1B'), O(176, 130, 11.500, '#74395A', 55), O(178, 130, 5, '#562643', 26), ...cut(box(54, 112, 27, 46, 8), '#74395A'), P(box(54, 112, 10, 46, 8), '#8E5273'))],
  spy: (l = [{ band: 0, dy: 12 }, { band: 1, dy: -4 }, { band: 0, dy: 8 }]) => {
    const n = l.length, rows = n > 5 ? 2 : 1, per = Math.ceil(n / rows), k = rows === 2 ? .56 : [1, 1, 1, 1, .8, .66][n], gap = rows === 2 ? 290 / per : n < 4 ? 107 : 320 / n;
    return [...[58, 86, 114, 142, 170].map((y, i) => [L(`M-200 ${y}h790`, '#C5BCA6', i % 2 ? 1 : 2), ['text', { x: 24, y: y - 5, 'font-size': 11, fill: '#9A8F77', class: 'host-dn' }, String(190 - i * 10)]]).flat(),
      ...l.map((p, i) => { const row = (i / per) | 0, m = row ? n - per : per, x = 195 + (i % per - (m - 1) / 2) * gap, y = 232 - (rows === 2 && !row ? 62 : 0); return G(`translate(${f(x)} ${f(y + (p.dy ?? [6, -4, 9, 0][i % 4]))}) scale(${k}) translate(0 -232)`, p.out ? [O(0, 226, 46, 'rgba(30,24,20,.22)', 7), G('translate(-46 176) rotate(6 40 40) scale(1.15)', hat('#B9AF99', '#7D7C82', '#5F5E66', '#94939A'))] : figure(p.band ? '#C94A34' : '#EADFC8')); })];
  },
  table: () => [O(195, 246, 250, '#1D4B39', 92), O(195, 246, 238, '#2E6B51', 84), L('M10 214C80 176 310 176 380 214', '#5B9478', 1.500),
    G('translate(195 212) scale(1.14) translate(-195 -212)', [[-26, '#FFFAEC'], [-12, '#FFFAEC'], [3, '#FFFAEC']].map(([a, c], i) => G(`translate(112 208) rotate(${a})`, cut(box(-25, -78, 50, 72, 6), c), P(box(-20, -73, 40, 62, 3), ['#C94A34', '#2C3A6B', '#FFFAEC'][i]), i === 2 && [P('M0 -58c9 12 17 17 17 26 0 10-12 12-15 5 0 6 2 9 5 11H-7c3-2 5-5 5-11-3 7-15 5-15-5 0-9 8-14 17-26z', '#2A2B31')])),
    ...cube(188, 164, 46, [5, 1, 3]), ...cube(248, 184, 34, [2, 6, 4], ['#D9604A', '#B8402B', '#8F2F20'], '#FFFAEC'), G('translate(-38 4)', cut('M318 210c-2-14 4-22 8-34h20c4 12 10 20 8 34 0 7-36 7-36 0z', '#E3A437'), O(336, 210, 18, '#B87B1B', 5), O(336, 206, 17, '#E3A437', 5), cut(ell(336, 164, 15), '#E3A437'), O(331, 158, 5, '#F6D48D', 4), P('M326 177h20c1 3 0 5-1 6h-18c-1-1-2-3-1-6z', '#B87B1B')))]
};

// ---------- 戲台：布幕、幔子、地板、腳燈。每一塊自己一張圖，放在不同大小的框裡也不會變形 ----------
const LINEN = [0, 1, 0, 2, 0, 1, 0, 2, 1];
/** 綁起來的側幕（104×262），左邊那一片；右邊的翻過來用 */
export function drape({ c, trim }) {
  const U = [0, .1, .21, .32, .43, .56, .67, .78, .9, 1], top = (u) => u * 98, tie = (u) => 4 + u * 25, low = (u) => 2 + u * 45, dn = (u) => `C${f(top(u))} 74 ${f(tie(u) + (top(u) - tie(u)) * .36)} 122 ${f(tie(u))} 170C${f(tie(u))} 196 ${f(low(u))} 224 ${f(low(u) + 1)} 264`, up = (u) => `L${f(low(u) + 1)} 264C${f(low(u))} 224 ${f(tie(u))} 196 ${f(tie(u))} 170C${f(tie(u) + (top(u) - tie(u)) * .36)} 122 ${f(top(u))} 74 ${f(top(u))} 0z`;
  return [shadow([P(`M-4 0H98${dn(1)}H-4z`, SH)], 5, 2), P(`M-4 0H98${dn(1)}H-4z`, c[0]), ...LINEN.map((k, i) => k && P(`M${f(top(U[i]))} 0${dn(U[i])}${up(U[i + 1])}`, c[k], k === 2 ? { opacity: .75 } : undefined)).filter(Boolean), ...cut('M-2 163c10 5 23 5 33 0 2 4 2 9 0 13-10 5-23 5-33 0z', trim), L('M1 169.500c9 3.500 19 3.500 28 0', 'rgba(60,30,10,.35)', 1.300), ...cut('M27 172c5 2 8 6 8 12l3 24H22l3-24c0-5 0-9 2-12z', trim), L('M26 190l-1 17M30 189v18M33.500 190l1.500 17', 'rgba(60,30,10,.35)', 1.200), P(box(24, 184, 12, 5, 2.500), c[1])];
}
/** 上面的幔子（高 66），中間對齊，左右一直接過去 */
export function valance({ c, trim }, n = 7) {
  const out = [P(`M${-n * 74} -4h${n * 148}v18H${-n * 74}z`, c[1])], swag = (x) => G(`translate(${x} 0)`, shadow([P('M0 0H74C73 24 62 45 37 45S1 24 0 0z', SH)], 0, 4), P('M0 0H74C73 24 62 45 37 45S1 24 0 0z', c[0]), P('M4 0C6 20 18 34 37 34S68 20 70 0h-7C61 15 51 25 37 25S13 15 11 0z', c[2], { opacity: .7 }), P('M18 0c2 10 9 16 19 16s17-6 19-16z', c[1]), L('M1 9C4 30 16 45 37 45S70 30 73 9', trim, 3), L('M2 14C6 33 17 47.500 37 47.500S68 33 72 14', trim, 1, { 'stroke-dasharray': '.1 3.600' }));
  for (let i = -n; i < n; i++) out.push(swag(i * 74)); for (let i = -n; i <= n; i++) out.push(G(`translate(${i * 74} 0)`, shadow([P('M-9 0H9L6 50-1 56-8 47z', SH)], 1, 3), P('M-9 0H9L6 50-1 56-8 47z', c[0]), P('M-9 0h6l1 53-6-6z', c[1]), P('M4 0h5L6 50l-4 3z', c[2]), L('M-8 47L-1 56 6 50', trim, 2.200)));
  return [...out, P(`M${-n * 74} -4h${n * 148}v9H${-n * 74}z`, trim), P(`M${-n * 74} 5h${n * 148}v2H${-n * 74}z`, 'rgba(30,14,20,.28)')];
}
/** 合起來的大幕的一半（100×100，會被拉長拉寬）。滑開就是把它往旁邊擠 */
export function half({ c }) {
  const X = [0, 9, 21, 31, 42, 55, 64, 76, 88, 100], w = (x, i) => x + [0, 1.500, -1, 1, -1.500, 1, -1, 1.500, -1, 0][i]; const band = (i) => `M${X[i]} 0H${X[i + 1]}C${w(X[i + 1], i + 1)} 34 ${w(X[i + 1], i + 1)} 66 ${X[i + 1]} 98Q${(X[i] + X[i + 1]) / 2} ${i % 2 ? 101.500 : 99} ${X[i]} 98C${w(X[i], i)} 66 ${w(X[i], i)} 34 ${X[i]} 0z`;
  return LINEN.map((k, i) => P(band(i), c[k]));
}
/** 地板（390×60，會被拉寬）：木板往裡面收 */
export function boards({ floor: [a, b] }) { let d = ''; for (let i = -9; i <= 9; i++) d += `M${f(195 + i * 21)} 0L${f(195 + i * 40)} 60`; return [P('M0 0h390v60H0z', a), P('M0 0h390v7H0z', 'rgba(30,14,20,.2)'), L(d, b, 1.400), P('M0 46h390v14H0z', b), P('M0 46h390v2.500H0z', 'rgba(255,244,214,.4)')]; }
/** 腳燈（高 18），中間對齊 */
export const lamps = ({ trim }, n = 9) => Array.from({ length: n * 2 + 1 }, (_, i) => G(`translate(${(i - n) * 46} 0)`, P('M-11 14a11 11 0 0 1 22 0z', trim), P('M-7.500 14a7.500 7.500 0 0 1 15 0z', '#FFF4CF'), L('M-8 8.500l3 5.500M0 3v11M8 8.500L5 14', 'rgba(90,50,10,.4)', 1.100), P('M-12.500 13.500h25v3h-25z', '#33261F')));

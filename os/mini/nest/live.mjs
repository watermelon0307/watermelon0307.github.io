// 會動的東西：唱片機放著一起聽的歌、書架上是閱讀清單的書、牆上的月曆圈著下一個約。
// 這裡只管畫；state.live 是 link.mjs 從別的小程式讀來的內容，沒有就畫成還沒用過的樣子。
import { good, line, pane, dot, grain } from './goods.mjs';
import { shelfful } from './wood.mjs';
import { lighter, darker, mix, newId, poly, round, dice, seedOf, lit } from './iso.mjs';
const PI = Math.PI, f = (n) => n.toFixed(2), PY = [0, 1, 0], SERIF = "'Noto Serif TC','Songti TC','PMingLiU',serif", SANS = "'PingFang TC','Noto Sans TC',sans-serif", INKY = '#3A3A44';
const words = (x, y, size, t, fill, o = {}) => ['text', { x: f(x), y: f(y), 'font-size': f(size), fill, 'font-family': o.sans ? SANS : SERIF, 'font-weight': o.w || 500, 'text-anchor': o.mid ? 'middle' : null, 'letter-spacing': o.gap, opacity: o.o }, t];
const cut = (s, n) => { const a = [...String(s || '')]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };
export const LABELS = ['#C8805F', '#5C7694', '#8C9468', '#D2A24C', '#8C4A52', '#5E6F55', '#A295AD', '#34465F'];
export const hueOf = (s) => LABELS[seedOf(s) % LABELS.length];

good('player', '唱片機', 'live', [5.6, 4.4, 2.6], [['木箱', 'wood', 2]], (g, [a], s) => {
  const x = s.live, on = !!x?.t; for (const [u, v] of [[.7, .7], [4.9, .7], [.7, 3.7], [4.9, 3.7]]) g.cyl(u, v, .3, 0, .4, '#33363B'); g.box(0, 0, .3, 5.6, 4.4, 1.7, a, { r: .25, on: { py: grain(a, 2), px: grain(a, 2) } }); g.box(.24, .24, 1.68, 5.36, 4.16, 1.76, '#2F3338', { edge: 0 });
  const disc = (r, z, c, o) => g.ext(round(2.3, 2.2, r), z, z + .03, c, { edge: 0, ...o }); disc(1.85, 1.76, '#BFC5CB'); if (on) { disc(1.78, 1.84, '#26262B'); const [u, v] = g.p(2.3, 2.2, 1.88), e = (r, c, w, o) => ['ellipse', { cx: f(u), cy: f(v), rx: r, ry: f(r * .577), fill: 'none', stroke: c, 'stroke-width': w, opacity: o }]; g.also(e(1.55, '#55565B', .05, .9), e(1.25, '#55565B', .05, .9), e(.95, '#55565B', .05, .9), ['path', { d: `M${f(u)} ${f(v)}L${f(u - 1.7)} ${f(v - .2)}A1.75 1.01 0 0 1 ${f(u - 1.35)} ${f(v - .62)}Z`, fill: '#FFFFFF', opacity: .14 }], ['ellipse', { cx: f(u), cy: f(v), rx: .62, ry: .36, fill: g.c(x.c || LABELS[0]) }], dot(u, v, .08, '#F1ECE2')); }
  g.cyl(4.7, .9, .34, 1.76, 2.2, '#BFC5CB'); g.tube(on ? [[4.7, .9, 2.3], [4.5, 2.4, 2.24], [3.5, 3, 2.02]] : [[4.7, .9, 2.3], [4.8, 3.2, 2.2]], .14, '#D9DDE0', { curve: 1, quiet: 1 }); g.cyl(4.7, 3.7, .24, 1.76, 1.98, '#C99F58');
}, { small: true, live: 'music', see: 0 });

const spines = ['#C8805F', '#ECE5D8', '#34465F', '#8C9468', '#D2A24C', '#8C4A52', '#9DB2C4', '#5E6F55', '#D6C8B1', '#54565E'];
good('ourbooks', '我們的書架', 'live', [12, 3.2, 15], [['木頭', 'wood', 1]], (g, [a], s) => {
  const books = (s.live?.list || []).map((t, i) => ({ t, c: spines[(seedOf(t) + i) % spines.length] })), per = 15;
  g.box(0, 0, 0, 12, 3.2, 15, a, { on: { px: grain(a, 4, 1), nx: grain(a, 4, 1), ny: grain(a, 5), top: grain(a, 2), py: (w, h, k, rnd) => { const out = [], ch = (h - .7 - .35 * 3) / 4; for (let j = 0; j < 4; j++) { const y = .35 + j * (ch + .35), row = books.slice(j * per, j * per + per); out.push(pane(.35, y, w - .7, ch, k(darker(a, .56))), ['path', { d: `M.35 ${f(y)}h${f(w - .7)}v.5h-${f(w - .7)}z`, fill: k(darker(a, .74)), opacity: .6 }]); if (row.length || !books.length) out.push(['g', { transform: `translate(.35 ${f(y)})` }, books.length ? shelfful(w - .7, ch, k, rnd, { fill: 1, list: row, text: (b, x, yy, bw, bh, kk) => { const dark = ['#ECE5D8', '#D6C8B1', '#D2A24C', '#9DB2C4'].includes(b.c), n = [...cut(b.t, 6)]; return n.map((ch2, i) => words(x + bw / 2, yy + .56 + i * .4, .36, ch2, kk(dark ? '#4A4038' : '#F4EDDF'), { mid: 1, w: 600 })); } }).slice(0, row.length * 7 + 8) : j === 3 ? shelfful(w - .7, ch, k, dice(5), { fill: .3 }) : []]); out.push(line(.35, y + ch + .02, w - .35, y + ch + .02, k(lighter(a, .3)), .1, .7)); } return out; } } });
}, { tops: [[.3, .3, 11.7, 2.9, 15]], live: 'books' });

good('wallcal', '掛曆', 'live', [5.4, .4, 7.6], [['插畫', 'cloth', 10]], (g, [a], s) => {
  const x = s.live || {}, m = x.m || 1, first = new Date(x.y || 2026, m - 1, 1).getDay(), days = new Date(x.y || 2026, m, 0).getDate();
  g.tube([[1.6, .1, 7.3], [2.7, .1, 8], [3.8, .1, 7.3]], .07, '#8A6A4A', { quiet: 1 }); g.box(0, 0, 0, 5.4, .16, 7.4, '#F7F3EA', { edge: 0, on: { py: (w, h, k) => { const o = [pane(0, 0, w, .3, k('#33363B')), pane(.3, .55, w - .6, 2.6, k(lighter(a, .45))), ['path', { d: `M.3 2.5Q1.6 1.5 2.9 2.2T${f(w - .3)} 1.8V3.15H.3z`, fill: k(lighter(a, .1)) }], ['path', { d: `M.3 2.9Q2 2.2 3.4 2.7T${f(w - .3)} 2.5V3.15H.3z`, fill: k(darker(a, .2)) }], dot(w - 1.4, 1.3, .34, k('#F7F2E6')), words(.36, 4.12, .82, String(m), k(INKY), { w: 700 }), words(.36 + (m > 9 ? .98 : .56), 4.1, .4, '月', k(INKY))], cw = (w - .7) / 7;
    for (let d = 1; d <= days; d++) { const n = first + d - 1, cx = .35 + cw * (n % 7 + .5), cy = 4.8 + Math.floor(n / 7) * .5, hit = d === x.d, red = n % 7 === 0; if (hit) o.push(dot(cx, cy - .13, .3, k('#B9503E'))); o.push(words(cx, cy, .3, String(d), k(hit ? '#FFFFFF' : red ? '#B9503E' : INKY), { mid: 1, sans: 1, w: hit ? 700 : 400 })); } return o; } } });
}, { wall: true, live: 'calendar' });

good('wallclock', '掛鐘', 'live', [4.6, .5, 4.6], [['框', 'wood', 9]], (g, [a], s) => {
  const t = s.clock ?? 610, h = t / 720 * 2 * PI, m = (t % 60) / 60 * 2 * PI, c = g.plane([0, .4, 4.6], [1, 0, 0], [0, 0, -1], [dot(2.3, 2.3, 2.2, g.c(a, PY)), dot(2.3, 2.3, 1.94, g.c('#F7F3EA', PY)), ...[...Array(12)].map((_, i) => { const q = i / 6 * PI, r = i % 3 ? 1.62 : 1.5; return line(2.3 + r * Math.sin(q), 2.3 - r * Math.cos(q), 2.3 + 1.76 * Math.sin(q), 2.3 - 1.76 * Math.cos(q), g.c(INKY, PY), i % 3 ? .07 : .15); }), line(2.3, 2.3, 2.3 + .96 * Math.sin(h), 2.3 - .96 * Math.cos(h), g.c(INKY, PY), .2), line(2.3, 2.3, 2.3 + 1.42 * Math.sin(m), 2.3 - 1.42 * Math.cos(m), g.c(INKY, PY), .13), dot(2.3, 2.3, .15, g.c('#B9503E', PY))]);
  g.add([0, 0, 0, 4.6, .5, 4.6], g.plane([.12, .02, 4.46], [1, 0, 0], [0, 0, -1], [dot(2.3, 2.3, 2.2, g.c(darker(a, .3), PY))]), c); g.sh.push(round(2.3, 2.3, 2.2, 2.2, 12)(0).map(([x, z]) => [...g.T(x, .4), z]));
}, { wall: true, clock: true, live: 'clock' });

const notes = ['#EFD9B4', '#E3C9C0', '#CBD8D6', '#F3E3A6', '#D9CBE0'];
good('memo', '備忘軟木板', 'live', [9, .4, 6.6], [['框', 'wood', 1]], (g, [a], s) => {
  const l = s.live?.list || []; g.box(0, 0, 0, 9, .35, 6.6, a, { edge: 0, on: { py: (w, h, k) => { const q = dice(9), o = [line(.06, .06, w - .06, .06, k(lighter(a, .45)), .1, .8), pane(.36, .36, w - .72, h - .72, k('#C79E6B'))]; for (let i = 0; i < 90; i++) o.push(dot(.5 + q() * (w - 1), .5 + q() * (h - 1), .05 + q() * .05, k(q() > .5 ? '#A97F4E' : '#DDB986'))); const n = Math.min(6, Math.max(l.length, 0));
    for (let i = 0; i < n; i++) { const x = .75 + (i % 3) * 2.62, y = .8 + ((i / 3) | 0) * 2.66, r = (q() - .5) * 7, t = [...l[i]]; o.push(['g', { transform: `translate(${f(x + 1.1)} ${f(y)}) rotate(${f(r)})` }, [pane(-1.02, .1, 2.2, 2.2, '#1B1726', { o: .16 }), pane(-1.1, 0, 2.2, 2.2, k(notes[i % 5])), ...[t.slice(0, 5), t.slice(5, 10), t.slice(10, 15)].map((c, j) => c.length && words(-.92, .72 + j * .5, .36, c.join(''), k(INKY), { sans: 1, w: 500 })), dot(0, .14, .15, k(['#B9503E', '#34465F', '#5E6F55'][i % 3]))]]); }
    if (!n) o.push(['g', { transform: 'translate(2 1.4) rotate(-3)' }, [pane(0, 0, 2.4, 1.8, k('#F7F3EA')), dot(1.2, .16, .15, k('#B9503E'))]], ['g', { transform: 'translate(5.2 2.8) rotate(4)' }, [pane(0, 0, 2.2, 2.2, k('#EFD9B4')), dot(1.1, .16, .15, k('#34465F'))]]); return o; } } });
}, { wall: true, live: 'todo' });

good('tv', '電視', 'live', [12, 2.4, 7.8], [['邊框', 'wood', 9]], (g, [a], s) => {
  const x = s.live; g.box(4, .5, 0, 8, 2, .3, a, { r: .3, edge: 0 }); g.box(5.6, 1, .3, 6.4, 1.4, 1.2, a, { edge: 0 }); g.box(0, .8, 1, 12, 1.5, 7.8, a, { edge: .08, on: { py: (w, h, k) => { const c = x?.t ? x.c : '#262B33', id = newId(), v = lit(g.L, g.N(PY), g.pos), dim = (v[0] + v[1] + v[2]) / 3 < .5; if (!x?.t) return [pane(.26, .26, w - .52, h - .52, k('#2B3038')), ['path', { d: `M${f(w * .5)} .26h${f(w * .2)}L${f(w * .34)} ${f(h - .26)}h-${f(w * .2)}z`, fill: '#FFFFFF', opacity: .07 }]]; return [['linearGradient', { id, x1: 0, x2: 0, y1: 0, y2: 1 }, [['stop', { offset: 0, 'stop-color': mix(c, '#FFFFFF', dim ? .18 : .3) }], ['stop', { offset: 1, 'stop-color': darker(c, .45) }]]], pane(.26, .26, w - .52, h - .52, `url(#${id})`), ['path', { d: `M.26 ${f(h * .72)}Q${f(w * .3)} ${f(h * .52)} ${f(w * .56)} ${f(h * .7)}T${f(w - .26)} ${f(h * .62)}V${f(h - .26)}H.26z`, fill: darker(c, .62) }], dot(w * .74, h * .3, .6, '#F7E8C4', .9), words(w / 2, h * .5, Math.min(1, 9.4 / Math.max(4, [...cut(x.t, 10)].length)), cut(x.t, 10), '#FFF8EA', { mid: 1, w: 700 }), x.on && dot(w - .7, .8, .16, '#E0644C')]; } } });
}, { small: true, live: 'cinema', see: 0 });

good('suitcase', '行李箱', 'live', [5.2, 2.8, 8], [['箱子', 'cloth', 9]], (g, [a], s) => {
  const x = s.live; for (const [u, v] of [[.8, .6], [4.4, .6], [.8, 2.2], [4.4, 2.2]]) g.cyl(u, v, .3, 0, .5, '#33363B'); g.box(0, 0, .4, 5.2, 2.8, 6.8, a, { r: .7, b: .45, on: { py: (w, h, k) => [...[.18, .34, .5, .66, .82].flatMap((t) => [line(w * t, .5, w * t, h - .4, k(darker(a, .26)), .12, .8), line(w * t + .12, .5, w * t + .12, h - .4, k(lighter(a, .4)), .08, .7)]), x?.t && ['g', { transform: `translate(${f(w * .24)} ${f(h * .52)}) rotate(-6)` }, [pane(0, 0, 2.6, 1.7, k('#F7F3EA'), { r: .12 }), pane(0, 0, 2.6, .42, k('#B9503E'), { r: .1 }), words(1.3, 1.24, Math.min(.62, 2.3 / Math.max(2, [...cut(x.t, 5)].length)), cut(x.t, 5), k(INKY), { mid: 1, w: 700 })]], ['g', { transform: `translate(${f(w * .62)} ${f(h * .2)}) rotate(8)` }, [dot(0, 0, .7, k('#EFD9B4')), dot(0, 0, .5, 'none'), ['path', { d: 'M-.4.16q.4-.7.8 0z', fill: k('#5C7694') }]]]] } });
  g.tube([[1.4, 1.2, 6.8], [1.4, 1.2, 8], [3.8, 1.2, 8], [3.8, 1.2, 6.8]], .22, '#BFC5CB'); g.box(1.7, 1.1, 6.7, 3.5, 1.7, 7.1, '#33363B', { r: .2 });
}, { live: 'travel', see: 0 });

// 睡著的動物：照著真的趴姿畫，沒有表情
const FUR = { cat: '#C98F55', dog: '#B88A5E', rabbit: '#D9CBB6', hamster: '#D2A878', bird: '#7E9A5B', tortoise: '#7D8A63', fish: '#C8805F', plant: '#5F7F4F' };
const PETS = {
  cat: (g, c) => { g.curve(3.5, 3.1, .5, 2, -.4, PI * 1.7, 1.1, (t) => 2.6 + .3 * Math.sin(t), c, { n: 20, ky: .82 }); g.ext(round(3.5, 3.1, 1.75, 1.4), 1.1, 2.7, c, { b: 1.1 }); g.ball(4.7, 4, 2, .95, lighter(c, .06)); const e = (x, y) => { const p = (a, b, z) => g.p(a, b, z).map((n) => n.toFixed(2)).join(' '); return ['path', { d: `M${p(x - .32, y, 2.6)}L${p(x, y - .1, 3.5)}L${p(x + .32, y + .1, 2.6)}Z`, fill: g.c(darker(c, .12), PY) }]; }; g.also(e(4.35, 3.7), e(5.15, 3.9)); g.tube([[2, 4, 1.6], [3, 4.8, 1.5], [4.2, 4.9, 1.45]], .56, darker(c, .1), { curve: 1, quiet: 1 }); },
  dog: (g, c) => { g.ext(round(3.4, 3, 2.1, 1.5), 1.1, 3, c, { b: 1.2 }); g.ball(5, 3.9, 2, 1.05, lighter(c, .05)); g.ext(round(5.7, 4.5, .55, .5), 1.2, 2, lighter(c, .25), { b: .4 }); g.ext(round(4.5, 3.2, .4, .7), 1.6, 2.7, darker(c, .3), { b: .4 }); g.ext(round(5.7, 3.6, .7, .4), 1.6, 2.6, darker(c, .3), { b: .4 }); g.tube([[1.5, 3, 1.8], [1, 3.8, 1.6], [1.6, 4.5, 1.5]], .5, darker(c, .1), { curve: 1, quiet: 1 }); },
  rabbit: (g, c) => { g.ext(round(3.3, 3.1, 1.7, 1.35), 1.1, 3, c, { b: 1.4 }); g.ball(4.6, 3.7, 2.2, .85, lighter(c, .08)); g.tube([[4.4, 3.4, 2.7], [3.2, 3, 3.3]], .5, c); g.tube([[4.7, 3.3, 2.7], [3.6, 2.5, 3.2]], .5, darker(c, .1)); g.ball(1.9, 2.7, 1.8, .5, lighter(c, .4)); },
  small: (g, c) => { g.ext(round(3.5, 3.2, 1.15, .95), 1.1, 2.3, c, { b: 1 }); g.ball(4.3, 3.8, 1.75, .6, lighter(c, .1)); },
  tortoise: (g, c) => { g.ext(round(3.5, 3.2, 1.8, 1.5), 1.1, 2.7, c, { b: 1.4, on: null }); g.ball(5.2, 4.2, 1.6, .5, lighter(c, .3)); for (const [x, y] of [[4.6, 2.2], [2.4, 4.3]]) g.ball(x, y, 1.3, .4, lighter(c, .25)); const o = []; for (const [x, y] of [[3.5, 3.2], [2.7, 2.6], [4.3, 2.8], [2.9, 3.9], [4.2, 3.8]]) o.push(['path', { d: poly(round(x, y, .42, .36, 6)(0).map(([a, b]) => g.p(a, b, 2.55 - .35 * ((a - 3.5) ** 2 + (b - 3.2) ** 2)))), fill: 'none', stroke: g.c(darker(c, .4)), 'stroke-width': .1, opacity: .7 }]); g.also(...o); }
};
PETS.hamster = PETS.small; PETS.bird = PETS.small;
good('petbed', '寵物的窩', 'live', [7, 6.4, 3], [['窩', 'cloth', 1], ['墊子', 'cloth', 0]], (g, [a, b], s) => {
  g.ext(round(3.5, 3.2, 3.4, 3.1), 0, 1.1, a, { b: .4 }); g.curve(3.5, 3.2, 2.6, 3.4, 0, 2 * PI, .6, (t) => 2 - .9 * Math.max(0, Math.sin(t) * .7 + Math.cos(t) * .5), a, { n: 30, ky: .92, inner: lighter(a, .12), top: lighter(a, .2) }); g.ext(round(3.5, 3.2, 2.5, 2.25), .9, 1.25, b, { b: .2 }); if (s.live?.n) { const k = PETS[s.live.sp] ? s.live.sp : 'cat', from = g.parts.length; PETS[k](g, s.live.c || FUR[k]); for (let i = from; i < g.parts.length; i++) g.parts[i].b = [1.4 + i * .001, 1.4 + i * .001, 1.3 + i * .001, 5.6, 5, 3.5]; }
}, { live: 'pet', see: 0 });

good('album', '相簿', 'live', [5.6, 4, .8], [['封面', 'cloth', 13]], (g, [a], s) => {
  g.box(0, 0, 0, 5.6, 4, .2, a, { r: .15, edge: 0 }); for (const x of [.15, 2.85]) g.box(x, .15, .2, x + 2.6, 3.85, .6, '#33302E', { edge: 0, on: { top: (w, h, k) => { const i = x < 1 ? 0 : 2, ph = (n, X, Y, W, H, r) => ['g', { transform: `translate(${X} ${Y}) rotate(${r})` }, [pane(-.08, -.08, W + .16, H + .16, k('#F7F3EA')), s.photos?.[n] ? ['image', { href: s.photos[n], width: W, height: H, preserveAspectRatio: 'xMidYMid slice' }] : pane(0, 0, W, H, k(['#C9D3CF', '#DCCBB4', '#C3CBD9', '#D8C4BE'][n]))]]; return [ph(i, .4, .35, 1.7, 1.2, -2), ph(i + 1, .55, 2, 1.6, 1.2, 3)]; } } });
}, { small: true, live: 'album' });

good('harvest', '收成籃', 'live', [4.6, 3.8, 3], [['籃子', 'wood', 1]], (g, [a], s) => {
  g.lathe(2.3, 1.9, [[1.4, 0], [1.75, 1.1], [1.8, 1.7]], a, { open: darker(a, .3) }); const l = s.live?.list || [], q = dice(4); g.tube([...Array(11)].map((_, i) => { const t = i / 10 * PI; return [2.3 + 1.75 * Math.cos(t), 1.9, 1.7 + 1.9 * Math.sin(t)]; }), .22, a, { quiet: 1 }); l.slice(0, 5).forEach(([, c, long], i) => { const t = i / 5 * 2 * PI + .5, x = 2.3 + .85 * Math.cos(t), y = 1.9 + .8 * Math.sin(t); if (long) g.tube([[x, y, 1.5], [x + (q() - .5), y + (q() - .5) * .8, 2.9]], .5, c); else g.ball(x, y, 1.75 + q() * .3, .58, c); }); if (l.length > 3) g.ball(2.3, 2, 2.3, .6, l[1][1]);
}, { small: true, live: 'farm' });

good('jar', '願望罐', 'live', [2.6, 2.6, 4], [['瓶蓋', 'wood', 1]], (g, [a], s) => {
  const n = Math.min(34, s.live?.n || 0), q = dice(12); g.lathe(1.3, 1.3, [[1, 0], [1.15, .4], [1.15, 2.6], [.82, 3.2]], '#DCE6E4', { smooth: 1 }); const at = g.parts.at(-1); at.t = [['g', { opacity: .5 }, at.t]]; const [u, v] = g.p(1.3, 1.3, 0), star = []; for (let i = 0; i < n; i++) { const x = u + (q() - .5) * 1.8, y = v - .3 - (i / 34) * 2 - q() * .25; star.push(['path', { transform: `translate(${f(x)} ${f(y)}) rotate(${(q() * 90) | 0})`, d: 'M0-.3L.09-.09.3-.07.14.07.18.28 0 .16-.18.28-.14.07-.3-.07-.09-.09z', fill: g.c(['#E2B352', '#E8A79B', '#9DB2C4', '#F0E6D2', '#A9BBA0'][i % 5], [.3, .5, .6]) }]); }
  g.also(...star, ['path', { d: `M${f(u - .72)} ${f(v - .6)}v-1.7`, stroke: '#FFFFFF', 'stroke-width': .16, opacity: .55, 'stroke-linecap': 'round' }]); g.cyl(1.3, 1.3, .84, 3.1, 3.7, a);
}, { small: true, live: 'wish' });

good('diary', '交換日記', 'live', [3.2, 2.4, 1], [['封面', 'cloth', 11], ['繫繩', 'cloth', 4]], (g, [a, b], s) => {
  g.box(0, 0, 0, 3.2, 2.4, .2, darker(a, .1), { r: .1, edge: 0 }); g.box(.1, .06, .2, 3.12, 2.32, .6, '#F4EDDF', { edge: 0, on: { py: (w, h, k) => [.3, .55, .8].map((t) => line(0, h * t, w, h * t, k('#C9BFAE'), .04)), px: (w, h, k) => [.3, .55, .8].map((t) => line(0, h * t, w, h * t, k('#C9BFAE'), .04)) } }); g.box(0, 0, .6, 3.2, 2.4, .8, a, { r: .1, on: { top: (w, h, k) => [pane(.7, .5, 1.8, .8, k('#F4EDDF')), line(1, .8, 2.2, .8, k(INKY), .07), line(1, 1.02, 1.9, 1.02, k(INKY), .07), pane(2.66, 0, .16, h, k(b))] } }); if (s.live?.turn) g.sheet([[.5, 2.36, .62], [.9, 2.36, .62], [.86, 3.1, .05], [.54, 3.1, .05]], '#B9503E');
}, { small: true, live: 'diary' });

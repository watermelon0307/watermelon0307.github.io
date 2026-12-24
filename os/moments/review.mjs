// 年度回顧：一本今年的你。封面、好友、說過的話、一起做過的事、動態、坑單、禮物、日子、最熱鬧的月份、版權頁，左右翻；
// 沒有東西的那一頁不會出現。每一頁都能單獨存成 1080 × 1920 的圖，或直接寫成動態。
//
//   go(stage, 'review', { year })     不給年份：一月看去年，其他時候看今年（和「我」那一頁寫的年份一樣）
//
// 數字都從 year_mine 來，只有自己的：好友只算人數，不寫名字，也不放別人寫的字。
// 版面只有一份：一頁當成 100 格寬，尺寸都用 --u（一格）寫，手機、平板、存出去的圖照同一份放大縮小。
import { h, svg, paint, btn, iconBtn, waiting, broken, css, name, time } from '../social/kit.mjs';
import { rpc, me } from '../social/net.mjs';
import { mediaURL, save } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { go } from '../social/go.mjs';

const W = 84;   // 內文寬 84 格，左右各留 8 格
const f2 = (x) => Math.round(x * 100) / 100, num = (x) => Math.round(+x || 0).toLocaleString('en-US'), sum = (a) => a.reduce((x, y) => x + y, 0), u = (x) => `calc(var(--u) * ${f2(x)})`, long = (t, n = 8) => [...String(t)].length > n;
/** 固定的亂數：同一顆種子每次都排成一樣 */
const dice = (seed) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const art = (sel, w, hh, props, ...kids) => svg(sel, { viewBox: `0 0 ${f2(w)} ${f2(hh)}`, 'data-so': '', 'aria-hidden': 'true', ...props, style: { width: u(w), height: u(hh), ...props?.style } }, ...kids);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');

// ---------- 數字寫成中文 ----------
const CN = '零一二三四五六七八九';
const thousand = (n) => { let out = '', gap = false; for (const [w, k] of [[1000, '千'], [100, '百'], [10, '十'], [1, '']]) { const d = Math.floor(n / w) % 10; if (!d) { gap = !!out; continue; } out += (gap ? '零' : '') + CN[d] + k; gap = false; } return out; };
/** 42318 → 四萬二千三百一十八 */
const han = (n) => { const a = Math.floor(n / 1e4), b = n % 1e4; return ((a ? thousand(a) + '萬' + (b && b < 1000 ? '零' : '') : '') + thousand(b)).replace(/^一十/, '十') || '零'; };
const MONTH = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'].map((x) => x + '月');
const hourOf = (x) => (x === 0 ? ['半夜', 12] : x < 6 ? ['凌晨', x] : x < 12 ? ['早上', x] : x === 12 ? ['中午', 12] : x < 18 ? ['下午', x - 12] : ['晚上', x - 12]);
const day = (key) => { const [, m, d] = key.split('-'); return +m + ' 月 ' + +d + ' 日'; };

// ---------- 每一頁的畫 ----------
const small = (...list) => list.flat().filter(Boolean).map((t) => h('small', t));
/** 大數字、底下一句，再底下小字 */
const say = (n, unit, ...more) => h('div.yr-say', h('p', h('b', { class: String(n).length > 5 && 'long' }, n), h('span', unit)), small(...more));

/** 年輪：一圈是一個月，寬的那幾圈是比較熱鬧的月份 */
function rings(months) {
  const top = Math.max(1, ...months), wide = months.map((n) => 1 + 4.4 * Math.sqrt(n / top)), all = sum(wide), N = 100;
  const wob = (t, k) => 1 + .05 * Math.sin(t + .9) + .032 * Math.sin(2 * t + 2.2 + k) + .014 * Math.sin(3 * t + k * 2.4) + .006 * Math.sin(8 * t + k * 5);
  const ring = (k) => { let d = ''; for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2, r = k * 1000 * wob(t, k * 1.3); d += (i ? 'L' : 'M') + Math.round(r * Math.cos(t) + (1 - k) * 110) + ' ' + Math.round(r * Math.sin(t) - (1 - k) * 70); } return d + 'Z'; };
  let at = .035; return svg('svg.yr-rings', { viewBox: '-1090 -1090 2180 2180', preserveAspectRatio: 'xMinYMin meet', 'data-so': '', 'aria-hidden': 'true' }, wide.map((w, m) => { const to = at + (w / all) * .965, n = Math.max(1, Math.round(w * 1.35)); let thin = ''; for (let i = 1; i < n; i++) thin += ring(at + (to - at) * (i / n) ** .82); at = to; return svg('g', { style: { '--i': m } }, svg('path', { d: thin }), svg('path.h', { d: ring(to) })); }));
}
const cover = (d, o) => [rings(d.busy.slice(0, d.upto)),
  h('div.yr-year', h('p', { class: long(me().nickname) && 'long' }, name(me().nickname), '的'), h('b', String(d.year)), small(d.from + '到 ' + d.to + '。', '一圈是一個月，寬的幾圈比較熱鬧。')),
  !o.still && h('div.yr-key', btn('翻開', o.next, { kind: 'main' }), d.years.length > 1 && btn('換一年', o.pick, { kind: 'text' }))];

/** 正字：一筆一個人，今年新加的是有顏色的那幾筆。每一筆頭尾重、中間輕，像毛筆寫的 */
const ZHENG = [[5, 13, 95, 10], [51, 12, 50, 89, 1], [52, 50, 89, 47], [21, 46, 21, 89, 1], [1, 91, 99, 89]];
const brush = (x1, y1, x2, y2, w, bend, down) => {
  const len = Math.hypot(x2 - x1, y2 - y1), nx = (y1 - y2) / len, ny = (x2 - x1) / len, a = w * (down ? .6 : .5), b = w * (down ? .42 : .62), m = w * .3, mx = (x1 + x2) / 2 + nx * bend, my = (y1 + y2) / 2 + ny * bend, p = (x, y, k) => f2(x + nx * k) + ' ' + f2(y + ny * k);
  return `M${p(x1, y1, a)}Q${p(mx, my, m)} ${p(x2, y2, b)}A${f2(b)} ${f2(b)} 0 0 0 ${p(x2, y2, -b)}Q${p(mx, my, -m)} ${p(x1, y1, -a)}A${f2(a)} ${f2(a)} 0 0 0 ${p(x1, y1, a)}z`;
};
function tally(total, fresh) {
  const all = Math.min(total, 200), sets = Math.ceil(all / 5), size = (k) => (k === 1 ? 62 : W / (k + .36 * (k - 1))), per = [1, 2, 3, 4, 5, 6].find((k) => (Math.ceil(sets / k) * 1.36 - .36) * size(k) <= 82) || 7, c = size(per), step = c * 1.36, z = dice(311), j = () => (z() - .5) * 5, old = [], add = [], wait = [];
  for (let i = 0; i < sets * 5; i++) {   // 還沒寫完的那個字先淡淡描著，不然三個人看起來會像「下」
    const k = Math.floor(i / 5), ox = (k % per) * step, oy = Math.floor(k / per) * step, [x1, y1, x2, y2, down] = ZHENG[i % 5], at = (v, o) => o + ((v + j()) * c) / 100;
    (i >= all ? wait : i < all - fresh ? old : add).push(brush(at(x1, ox), at(y1, oy), at(x2, ox), at(y2, oy), c * (per === 1 ? .088 : .105), (z() - .4) * c * .05, down));
  }
  const n = Math.ceil(add.length / 40) || 1; return art('svg.yr-tally', W, Math.ceil(sets / per) * step - c * .3, null, svg('path.wait', { d: wait.join('') }), svg('path.old', { d: old.join('') }), Array.from({ length: Math.ceil(add.length / n) }, (_, i) => svg('path.new', { d: add.slice(i * n, i * n + n).join(''), style: { '--i': i } })));
}
const pals = (d) => { const f = d.friends, n = Math.min(f.new, f.now), days = f.days > 0 && '加最久的一位，到今天 ' + num(f.days) + ' 天。'; return [tally(f.now, n), n ? say(num(n), '位新朋友', '通訊錄裡一共 ' + num(f.now) + ' 位。', days) : say(num(f.now), '位好友', '今年沒有加新的人。', days)]; };

/** 稿紙：題目空四格，名字在下一行的底下，每段空兩格；標點不放在一行的開頭。段落是一串字，{ red } 是要圈起來的 */
const ROWS = 12;
function essay(title, by, paras) {
  const cols = [], next = () => cols.push([]), blank = (n) => { for (let i = 0; i < n; i++) put(''); }, put = (t, red) => { if (cols.at(-1).length === ROWS) { if ('，。、'.includes(t)) { cols.at(-1)[ROWS - 1][0] += t; return; } next(); } cols.at(-1).push([t, red]); };
  next(); blank(4); for (const c of title) put(c); const who = [...by]; if (who.length <= 7) { next(); blank(ROWS - 1 - who.length); for (const c of who) put(c); }
  for (const p of paras) { next(); blank(2); for (const x of p) for (const c of x.red || x) put(c, !!x.red); }
  const n = Math.max(9, cols.length), gap = 1.9, c = (W - gap * (n - 1)) / n, hh = c * ROWS; let grid = '';
  const lines = Array.from({ length: n }, (_, i) => {
    const x = W - c - i * (c + gap), cx = x + c / 2, kids = []; let red = ''; grid += `M${f2(x)} 0h${f2(c)}v${f2(hh)}h${f2(-c)}z`; for (let r = 1; r < ROWS; r++) grid += `M${f2(x)} ${f2(r * c)}h${f2(c)}`;
    const mark = (m, px, py, k) => kids.push(m === '。' ? svg('circle', { cx: f2(px), cy: f2(py), r: f2(k * .55) }) : svg('path', { d: `M${f2(px - k * .2)} ${f2(py - k * .55)}q${f2(k * .75)} ${f2(k * .2)} ${f2(-k * .1)} ${f2(k * 1.25)}` }));
    (cols[i] || []).forEach(([t, on], r) => {
      const [a, tail] = [...t], cy = (r + .5) * c; if (a && '，。、'.includes(a)) mark(a, cx, cy, c * .2); else if (a) kids.push(svg('text', { x: f2(cx), y: f2(cy + c * .25), 'font-size': f2(c * .7) }, a));
      if (tail) mark(tail, x + c * .87, (r + .9) * c, c * .15); if (on) red += `M${f2(x + c + gap / 2 + .62)} ${f2(cy)}a.62 .62 0 1 1 0-.01z`;
    });
    return svg('g', { style: { '--i': i } }, kids, red && svg('path.o', { d: red }));
  });
  return [h('p.so-sr', paras.map((p) => p.map((x) => x.red || x).join('')).join('')), art('svg.yr-essay', W, hh, null, svg('path.g', { d: grid }), lines)];
}
/** 一天二十四個小時，什麼時候開口 */
function hours(list) {
  const top = Math.max(1, ...list), at = list.indexOf(Math.max(...list)), H = 22, w = W / 24;
  return h('div.yr-hours', { 'aria-hidden': 'true' }, art('svg', W, H, null, list.map((n, i) => { const v = n ? Math.max(1.1, (n / top) * H) : .5; return svg('rect', { x: f2(i * w + .5), y: f2(H - v), width: f2(w - 1), height: f2(v), rx: n ? .7 : 0, class: i === at && 'on', style: { '--i': i } }); })), h('p', [0, 6, 12, 18].map((x) => h('span', x + ' 點'))));
}
const words = (d) => {
  const t = d.talk, sheets = Math.floor(t.chars / 600), peak = hourOf(t.hours.indexOf(Math.max(...t.hours))), odds = [t.voice && ['語音', { red: han(t.voice) }, '則'], t.sticker && ['貼圖', { red: han(t.sticker) }, '張'], t.image && ['照片', { red: han(t.image) }, '張']].filter(Boolean);
  if (!t.n) return [essay('這一年', me().nickname, [['才剛開始，先空著。']])];
  return [essay('說過的話', me().nickname, [t.chars ? ['這一年寫了', { red: han(t.chars) }, '個字，', ...(sheets ? ['夠寫滿', { red: han(sheets) }, '張稿紙。'] : ['還寫不滿一張稿紙。'])] : ['這一年說了', { red: han(t.n) }, '次話。'], odds.length && [...odds.flatMap((x, i) => (i ? ['，', ...x] : x)), '。'], ['最常在', { red: peak[0] + han(peak[1]) + '點' }, '開口。']].filter(Boolean)), hours(t.hours),
    h('p.yr-note', '在 ' + num(t.rooms) + ' 個聊天室，' + num(t.days) + ' 天有說話。稿紙一張 600 字。')];
};

/** 做得越多字越大，左右對齊：像演出海報上的名單。第一名的次數放大擺在右邊，其他的寫在右上角 */
function bill(list) {
  const rows = [], tag = (z) => Math.max(.44, 3.4 / z), wide = (set, z) => sum(set.map((x) => [...x.t].length * 1.02 + num(x.n).length * tag(z) * .47 + .12)) + (set.length - 1) * .55; let i = 0, last = 27;
  for (const k of [1, 2, 2, 3, 4]) { if (i >= list.length) break; rows.push(list.slice(i, i + k)); i += k; }
  return h('div.yr-bill', rows.map((set, r) => { let z = W / wide(set, 10); z = Math.min(W / wide(set, z), r ? last * .92 : 27); last = Math.min(z, 12.5); return h('p', { class: !r && 'on', style: { 'font-size': u(z), '--i': r, '--t': f2(tag(z)) + 'em' } }, set.map((x) => h('span', x.t, r > 0 && h('sup', num(x.n)))), !r && h('b', num(set[0].n))); }));
}
const acts = (d) => [bill(d.did), say(num(d.mini.n), '件一起做的事', '在聊天室裡用過 ' + num(d.did.length) + ' 種小程式。', d.mini.marks > 0 && '也回應了別人 ' + num(d.mini.marks) + ' 次。')];

/** 底片：一格一張照片，月份寫在齒孔下面；沒有放過照片就一格一個月，寫那個月發了幾則 */
function film(d) {
  const pics = d.posts.pics || [], cells = pics.length ? pics.map((x) => ({ x, t: MONTH[x.m - 1] })) : (d.posts_months || []).map((n, i) => ({ n, t: MONTH[i] })), n = cells.length, per = n === 1 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4, z = dice(53), rows = []; for (let i = 0; i < n; i += per) rows.push(Array.from({ length: per }, (_, k) => cells[i + k]));
  return h('div.yr-film', { class: 'c' + per }, rows.map((set, r) => h('div', { style: { '--r': f2((z() - .5) * 3.2) + 'deg', '--x': u((z() - .5) * 6), '--i': r } }, h('i'), h('div', set.map((c) => h('span', c?.x ? shot(per < 3 ? c.x.id : c.x.t || c.x.id) : c?.n >= 0 && h('b', num(c.n))))), h('i'), h('p', set.map((c) => h('span', c?.t))))));
}
const posts = (d) => { const p = d.posts, list = [p.photos > 0 && num(p.photos) + ' 張照片', p.reacts > 0 && num(p.reacts) + ' 個回應', p.said > 0 && num(p.said) + ' 則留言'].filter(Boolean); return [say(num(p.n), '則動態', list.length > 0 && list.join('，') + '。'), film(d)]; };

/** 架上：評分最高的幾部封面朝外，其他的只看得到書背；排滿兩層就不再放 */
const SPINE = ['#BF4A32', '#26385A', '#E4DAC4', '#2F4A40', '#93A0A6', '#D2A23C', '#2A2A2D', '#D9A79B', '#5D7183', '#EFE8DA', '#7C8F6C', '#7D4B3C']; // lint-ok 內容美術：書背
function shelf(d) {
  const w = d.works, z = dice(97), best = (d.cover && w.best || []).slice(0, w.done > 14 ? 4 : 5), n = best.length, rest = Math.min(60, w.done - n), size = w.done === 1 ? 46 : w.done < 4 ? 36 : w.done < 7 ? 25 : 23, all = [], rows = [[]]; let was = -1;
  const spine = () => { let c; do c = Math.floor(z() * SPINE.length); while (c === was); was = c; const wide = 2.7 + z() * 2.4, tall = 25 + z() * 9; return { w: wide + .25, tall, node: h('i', { class: 's' + Math.floor(z() * 4), style: { '--c': SPINE[c], width: u(wide), height: u(tall) } }) }; };
  best.forEach((x, i) => { all.push({ w: size + 1.6, node: h('span', { style: { width: u(size), height: u(size / d.cover.ratio(x.kind)) } }, d.cover.drawn(x), x.cover && shot(x.cover)) }); for (let k = Math.round((rest * (i + 1)) / n) - Math.round((rest * i) / n); k > 0; k--) all.push(spine()); }); if (!n) for (let k = 0; k < rest; k++) all.push(spine());
  const total = sum(all.map((x) => x.w)), room = Math.min(W, total > W ? total / 2 + 8 : W); let used = 0; for (const x of all) { if (used + x.w > room) { if (rows.length === 2) break; rows.push([]); used = 0; } rows.at(-1).push(x); used += x.w; }
  const end = rows.at(-1).at(-1); if (end?.tall && rows.at(-1).length > 1 && W - used > 9) { end.node.classList.add('lean'); end.node.style.marginLeft = u(end.tall * .16); }   // 後面沒有書擋著，最後一本就靠著前面的
  return h('div.yr-shelf', { 'aria-hidden': 'true' }, rows.map((r, i) => h('div', { style: { '--i': i } }, r.map((x) => x.node))));
}
const lists = (d) => { const w = d.works, g = d.goods, n = num(g?.qty || g?.n); return w?.done ? [shelf(d), say(num(w.done), '部看完了', w.kinds.length > 1 && w.kinds.slice(0, 5).map((x) => (d.kinds[x.k] || '其他') + ' ' + num(x.n)).join('，') + '。', g?.n > 0 && '架上還多了 ' + n + ' 件周邊。')] : [h('div.yr-shelf.bare', { 'aria-hidden': 'true' }, h('div')), say(n, '件新的周邊')]; };

/** 靜物：收到的禮物一種擺一個，送出去的包好放後面。[左右, 桌面高度, 大小] */
const PLACE = { 1: [[50, 76, 68]], 2: [[30, 66, 50], [70, 76, 52]], 3: [[25, 58, 42], [73, 57, 44], [48, 82, 50]], 4: [[21, 56, 38], [55, 53, 40], [84, 60, 34], [42, 83, 46]], 5: [[17, 54, 34], [47, 51, 36], [79, 54, 38], [30, 82, 42], [70, 83, 42]], 6: [[16, 54, 33], [46, 50, 34], [78, 53, 37], [19, 81, 36], [51, 85, 38], [83, 81, 35]], 7: [[14.5, 51, 26], [38, 49, 27], [62, 50, 27], [85, 52, 26], [20, 80, 35], [51, 85, 38], [81, 81, 34]] };
function table(d) {
  const got = d.gifts.kinds.map((x) => ({ k: x.kind })).slice(0, 5), out = [['grid', 'brick'], ['night', 'cream'], ['kraft', 'moss'], ['stripe', 'navy'], ['bloom', 'twine']].slice(0, Math.min(got.length ? 2 : 5, d.gifts.sent)), all = [...out.map((x) => ({ p: x })), ...got], spot = PLACE[all.length] || [];
  return h('div.yr-table', { 'aria-hidden': 'true' }, spot.map(([cx, by, z], i) => { const x = all[i]; return h('span', { style: { left: u(cx - z / 2), top: u(by - z * .87), width: u(z), height: u(z), '--i': i } }, (x.p ? [d.gift.parcelURL(x.p[0]), d.gift.ribbonURL(x.p[1])] : [d.gift.artURL(x.k)]).map((src) => h('img', { src, alt: '' }))); }));
}
const gifts = (d) => { const g = d.gifts; return [g.got > 0 ? say(num(g.got), '份收到的禮物', g.from > 1 && '來自 ' + num(g.from) + ' 個人。', g.sent > 0 && '也送出了 ' + num(g.sent) + ' 份。') : say(num(g.sent), '份送出去的禮物', g.to > 1 && '給了 ' + num(g.to) + ' 個人。'), d.gift && table(d)]; };

/** 日曆紙：下一個會遇到的日子撕下來 */
function leaf(d) {
  const own = d.days.list, now = time.dayKey(), x = own.find((x) => d.year < +now.slice(0, 4) || x.day.slice(5) >= now.slice(5)) || own.at(-1), text = h('div.yr-line2', h('p', x ? '一共記著 ' + num(d.days.n) + ' 個日子' : '朋友分享給我的日子'), small(d.days.new > 0 && (d.days.new < d.days.n ? '其中 ' + num(d.days.new) + ' 個是今年記的。' : '都是今年記的。')));
  if (!x) return [h('div.yr-leaf.bare', h('b', num(d.days.n)), h('p', '個日子')), text];
  const [, m, dd] = x.day.split('-').map(Number), on = new Date(d.year, m - 1, dd), years = d.year - +x.day.slice(0, 4), w = on.getDay();
  return [h('div.yr-leaf', { class: w === 0 ? 'sun' : w === 6 && 'sat' }, h('header', h('span', d.year + ' 年'), h('span', MONTH[m - 1])), h('b', String(dd)), h('p', '星期' + time.weekShort(on)), h('h3', { 'data-no-hans': '' }, x.title), years > 0 && x.yearly && h('small', '第 ' + years + ' 年')), text];
}

/** 一個月一條，一天一橫，說得多就長 */
function waves(d) {
  const w = W / 12, H = 64, step = H / 31, top = Math.max(1, ...d.talk.daily), lines = ['', '']; let i = 0;
  for (let m = 0; m < 12; m++) { const n = new Date(d.year, m + 1, 0).getDate(); for (let k = 0; k < n; k++, i++) { const v = d.talk.daily[i] || 0, len = v ? 1.1 + (w - 2) * Math.sqrt(v / top) : .5; lines[+(m === d.peak)] += `M${f2(m * w + (w - len) / 2)} ${f2((k + .5) * step)}h${f2(len)}`; } }
  return h('div.yr-waves', { 'aria-hidden': 'true' }, art('svg', W, H, { style: { '--w': f2(step * .56) } }, svg('path', { d: lines[0] }), svg('path.on', { d: lines[1] })), h('p', MONTH.map((x, m) => h('span', { class: m === d.peak && 'on' }, String(m + 1)))));
}
const busiest = (d) => { const b = d.talk.best; return [h('div.yr-month', { class: MONTH[d.peak].length > 2 && 'three' }, h('b', MONTH[d.peak]), h('span', '最熱鬧')), waves(d), h('div.yr-note', h('p', '一直排是一個月，一橫是一天，說得多就長。'), b && h('p', day(b.day) + '說得最多，有 ' + num(b.n) + ' 則。'))]; };

/** 版權頁。條碼是每一天說了多少話 */
function colophon(d) {
  const all = d.talk.daily, top = Math.max(1, ...all), w = W / all.length, b = d.box, pics = (d.posts?.photos || 0) + d.talk.image, line = (k, v) => v && h('div', h('dt', k), h('dd', v)); const bars = d.talk.days >= 20 && all.map((n, i) => (n ? `M${f2((i + .5) * w)} 0v${f2(7 + 7 * Math.sqrt(n / top))}` : '')).join('');   // 幾天而已就不像條碼了
  return [rings(d.busy.slice(0, d.upto)), h('div.yr-of', h('h2', { class: long(me().nickname) && 'long' }, name(me().nickname), '的 ' + d.year), h('dl', line('作者', name(me().nickname)), line('印製', time.fullDate(Date.now())), line('字數', d.talk.chars > 0 && num(d.talk.chars) + ' 字'), line('照片', pics > 0 && num(pics) + ' 張'), line('匿名箱', (b.in || b.out) > 0 && [b.in > 0 && '收到 ' + num(b.in) + ' 封', b.answered > 0 && '回了 ' + num(b.answered) + ' 封', b.out > 0 && '投了 ' + num(b.out) + ' 封'].filter(Boolean).join('，')), line('印量', '只有這一本'))),
    bars && h('div.yr-code', art('svg', W, 14, { style: { '--w': f2(w * .62) } }, svg('path', { d: bars })), h('p', { 'aria-hidden': 'true' }, h('span', d.year + '.01.01'), h('span', d.year + '.12.31')), h('small', '條碼是每一天說了多少話。'))];
}

/** 要等圖片的地方：先空著，拿到再放 */
const shot = (id) => { const im = h('img', { alt: '', onload: (e) => e.currentTarget.classList.add('ok') }); im.wait = mediaURL(id).then((s) => { im.src = s; return im.decode(); }).catch(() => {}); return im; };

/** 順序就是翻的順序：[名字, 底色 paper 紙｜wash 淡｜deep 深, 標題, 要不要出現, 畫] */
const PAGES = [
  ['cover', 'deep', '年度回顧', () => true, cover], ['pals', 'paper', '好友', (d) => d.friends.now > 0, pals], ['words', 'wash', '說過的話', (d) => d.talk.n > 0 || d.empty, words], ['acts', 'paper', '一起做過的事', (d) => d.did.length > 0, acts],
  ['posts', 'wash', '動態', (d) => d.posts?.n > 0, posts], ['lists', 'paper', '坑單', (d) => d.works?.done > 0 || d.goods?.n > 0, lists], ['gifts', 'wash', '禮物', (d) => d.gifts?.got > 0 || d.gifts?.sent > 0, gifts],
  ['days', 'paper', '日子', (d) => d.days.n > 0, leaf], ['busy', 'deep', '最熱鬧的月份', (d) => d.talk.n > 0, busiest], ['last', 'paper', '版權頁', () => true, colophon]
];
const titleOf = (d, i) => (d.empty && d.pages[i][0] === 'words' ? '這一年' : d.pages[i][2]);
const page = (d, i, o = {}) => { const [key, tone, , , draw] = d.pages[i], title = titleOf(d, i); return h('section.yr-s', { class: o.still && 'still' }, h('article.yr-p', { class: ['yr-' + key, tone], 'aria-label': title }, h('header', i > 0 && title), h('div.yr-b', draw(d, o)), h('footer', { 'aria-hidden': 'true' }, i ? [h('span', name(me().nickname), '的 ' + d.year), h('b', String(i + 1))] : [h('span', title), h('span', '餘溫')]))); };

/** 整理成好畫的樣子，順便把這一年會用到的圖和名字載進來。少了哪一個，那一頁就少一點東西，不影響其他頁 */
async function ready(y) {
  const d = await rpc('year_mine', { p_year: y }), now = new Date(), today = now.getFullYear(), born = +d.born.slice(0, 4), jobs = [], add = (p, fn) => jobs.push(p.then(fn).catch(() => { /* 沒載到：那一頁就沒有圖 */ })), by = Array(12).fill(0); d.talk.daily.forEach((n, i) => { by[new Date(y, 0, 1 + i).getMonth()] += n; });
  Object.assign(d, { busy: d.months.map((n, i) => n + (d.posts_months?.[i] || 0) * 3), peak: by.indexOf(Math.max(...by)), upto: y === today ? now.getMonth() + 1 : 12, from: day(born === y ? d.born : y + '-01-01'), to: day(y === today ? time.dayKey(now) : y + '-12-31'), years: Array.from({ length: today - born + 1 }, (_, i) => today - i), did: [], kinds: { anime: '動畫', manga: '漫畫', novel: '小說', series: '影集', film: '電影', game: '遊戲', drama: '廣播劇', music: '音樂' } });
  if (d.mini.n) add(import('../mini/apps.mjs'), (m) => { const n = new Map(); for (const x of d.mini.list) if (m.APPS[x.app]) n.set(x.app, (n.get(x.app) || 0) + x.n); d.did = [...n].map(([k, n]) => ({ t: m.APPS[k].name.replace(/^共[同享]/, ''), n })).sort((a, b) => b.n - a.n); });
  if (d.gifts?.got || d.gifts?.sent) add(import('../profile/gift-art/index.mjs'), (m) => { d.gift = m; }); if (d.works?.done) add(import('../den/lib/cover.mjs'), (m) => { d.cover = m; });
  await Promise.all(jobs); const pick = () => { d.pages = PAGES.filter((p) => p[3](d)); }; pick(); if (d.pages.length < 4 && !d.talk.n) { d.empty = true; pick(); } return d;
}

export async function openReview(stage, o = {}) {
  await css(import.meta.url, './review.css'); const now = new Date();
  return stage.push((v) => {
    let y = +o?.year || now.getFullYear() - (now.getMonth() ? 0 : 1), d = null, miss = null, book = null, cur = 0;
    v.el.classList.add('yr-view'); v.title('年度回顧'); const line = h('div.yr-line', { 'aria-hidden': 'true' }, h('i'));
    const wide = () => book.firstChild.offsetWidth || 1, turn = (i) => { if (i >= 0 && i < d.pages.length) { aim = i; clearTimeout(aimT); aimT = setTimeout(() => { aim = -1; }, 700); book.scrollTo({ left: i * wide(), behavior: calm() ? 'auto' : 'smooth' }); } }, step = (k) => turn((aim < 0 ? cur : aim) + k);   // 還在翻的時候再按一下，從要去的那一頁算，不會少翻
    let aim = -1, aimT = 0;
    /** 翻到哪裡：標題列的顏色、底下的線、讀屏要念的那句；露出一點的那頁也先開始動 */
    const look = () => {
      const w = wide(), x = book.scrollLeft / w, two = Math.round(book.clientWidth / w), n = d.pages.length, i = Math.max(0, Math.min(n - 1, Math.round(x))); [...book.children].forEach((s, k) => { if (k > x - .7 && k < x + two - .3) s.classList.add('on'); });
      line.firstChild.style.transform = `scaleX(${Math.min(n, i + two) / n})`; cur = i; v.el.dataset.on = d.pages[i][1]; v.el.dataset.end = d.pages[Math.min(n, i + two) - 1][1]; book.setAttribute('aria-label', titleOf(d, i) + '，第 ' + (i + 1) + ' 頁，一共 ' + n + ' 頁');
    };
    const pick = stage.run(async () => { const c = await stage.choose({ title: '看哪一年', value: y, items: d.years.map((x) => ({ id: x, title: x + ' 年' })) }); if (!c || c === y || !v.alive) return; y = c; d = book = null; v.right(); delete v.el.dataset.on; delete v.el.dataset.end; v.redraw.now(); await load(); });
    const bind = () => {
      const o = { next: () => step(1), pick }; cur = 0;
      book = h('div.yr-book', { key: 'book' + y, tabindex: '0', role: 'group', onscroll: () => requestAnimationFrame(() => v.alive && book && look()),
        onkeydown: (e) => { const k = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1 }[e.key]; if (k) { e.preventDefault(); step(k); } },
        onclick: (e) => { if (e.target.closest('button')) return; const r = book.getBoundingClientRect(), x = (e.clientX - r.left) / r.width; if (x > .64) step(1); else if (x < .3) step(-1); } }, d.pages.map((_, i) => page(d, i, o)));
    };
    const load = async () => { const want = y; try { const got = await ready(want); if (!v.alive || want !== y) return; d = got; miss = null; bind(); } catch (e) { if (!v.alive || want !== y) return; miss = e; } v.redraw.now(); if (d) { v.right(iconBtn('share', '分享這一頁', () => share(stage, d, cur))); look(); } };
    const size = new ResizeObserver(() => { if (book?.isConnected) { book.scrollTo({ left: cur * wide(), behavior: 'instant' }); look(); } }); size.observe(v.el); v.on(() => size.disconnect());   // 轉向的時候留在同一頁
    v.draw(() => (book ? [book, line] : h('div.yr-wait', { key: miss ? 'miss' : 'wait' }, miss ? broken(miss, () => { miss = null; v.redraw(); load(); }) : waiting('整理這一年…')))); load();
  });
}

/** 單獨一頁：先看存出去的樣子，再存成圖片或發成動態。左右可以換一頁 */
function share(stage, d, at) {
  const box = h('div.yr-frame', { 'aria-hidden': 'true' }), prev = iconBtn('chevron-left', '上一頁', () => show(at - 1)), next = iconBtn('chevron-right', '下一頁', () => show(at + 1)); let made;
  const file = stage.run(async () => { await save(await made, d.year + ' ' + titleOf(d, at) + '.png', 'image/png'); }), post = stage.run(async () => { const data = await made; s.close(); await go(stage, 'compose', { media: [{ data, w: 1080, h: 1920 }] }); });
  const s = stage.sheet({ title: '這一頁', body: h('div.yr-pick', prev, box, next), foot: [btn('存成圖片', file, { icon: 'download' }), btn('發成動態', post, { kind: 'main', icon: 'camera' })] });
  const show = (i) => {
    at = i; const node = page(d, i, { still: true }); paint(box, node); s.title(i ? titleOf(d, i) : '封面'); prev.disabled = !i; next.disabled = i === d.pages.length - 1;
    made = Promise.all([...node.querySelectorAll('img')].map((x) => x.wait || x.decode().catch(() => {}))).then(() => snap(node, { scale: 2, width: 540, height: 960 })); made.catch(() => {});   // 先做好：按下去才能馬上叫出手機的分享
  };
  show(at);
}

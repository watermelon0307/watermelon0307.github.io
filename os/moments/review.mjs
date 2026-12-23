// 年度回顧：一本今年的你。封面、好友、說過的話、一起做過的事、動態、坑單、禮物、日子、最熱鬧的月份、版權頁，左右翻；
// 沒有東西的那一頁不會出現。每一頁都能單獨存成 1080 × 1920 的圖，或直接寫成動態。
//
//   go(stage, 'review', { year })     不給年份：一、二月看去年，其他時候看今年
//
// 數字都從 year_mine 來，只有自己的：好友只算人數，不寫名字，也不放別人寫的字。
// 版面只有一份：一頁當成 100 格寬，尺寸都用 --u（一格）寫，手機、平板、存出去的圖照同一份放大縮小。
import { h, svg, icon, btn, iconBtn, waiting, broken, css, name, time } from '../social/kit.mjs';
import { rpc, me } from '../social/net.mjs';
import { mediaURL, save } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { go } from '../social/go.mjs';

const W = 84;   // 內文寬 84 格，左右各留 8 格
const f2 = (x) => Math.round(x * 100) / 100, num = (x) => Math.round(+x || 0).toLocaleString('en-US'), sum = (a) => a.reduce((x, y) => x + y, 0), u = (x) => `calc(var(--u) * ${f2(x)})`;
/** 固定的亂數：同一顆種子每次都排成一樣 */
const dice = (seed) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const art = (sel, w, hh, props, ...kids) => svg(sel, { viewBox: `0 0 ${f2(w)} ${f2(hh)}`, 'data-so': '', 'aria-hidden': 'true', ...props, style: { width: u(w), height: u(hh), ...props?.style } }, ...kids);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');

// ---------- 數字寫成中文 ----------
const CN = '零一二三四五六七八九';
const thousand = (n) => { let out = '', gap = false; for (const [w, k] of [[1000, '千'], [100, '百'], [10, '十'], [1, '']]) { const d = Math.floor(n / w) % 10; if (!d) { gap = !!out; continue; } out += (gap ? '零' : '') + CN[d] + k; gap = false; } return out; };
/** 42318 → 四萬二千三百一十八 */
const han = (n) => { const a = Math.floor(n / 1e4), b = n % 1e4; return ((a ? thousand(a) + '萬' + (b && b < 1000 ? '零' : '') : '') + thousand(b)).replace(/^一十/, '十') || '零'; };
const MONTH = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'].map((x) => x + '月');
const hourOf = (x) => (x === 0 ? ['半夜', 12] : x < 6 ? ['凌晨', x] : x < 12 ? ['早上', x] : x === 12 ? ['中午', 12] : x < 18 ? ['下午', x - 12] : ['晚上', x - 12]);
const day = (key) => { const [, m, d] = key.split('-'); return +m + ' 月 ' + +d + ' 日'; };

// ---------- 每一頁的畫 ----------
/** 大數字、底下一句，再底下小字 */
const say = (n, unit, ...more) => h('div.yr-say', h('p', h('b', { class: String(n).length > 5 && 'long' }, n), h('span', unit)), more.flat().filter(Boolean).map((t) => h('small', t)));

/** 年輪：一圈是一個月，寬的那幾圈是比較熱鬧的月份 */
function rings(months) {
  const top = Math.max(1, ...months), wide = months.map((n) => 1 + 4.4 * Math.sqrt(n / top)), all = sum(wide), N = 100;
  const wob = (t, k) => 1 + .05 * Math.sin(t + .9) + .032 * Math.sin(2 * t + 2.2 + k) + .014 * Math.sin(3 * t + k * 2.4) + .006 * Math.sin(8 * t + k * 5);
  const ring = (k) => { let d = ''; for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2, r = k * 1000 * wob(t, k * 1.3); d += (i ? 'L' : 'M') + Math.round(r * Math.cos(t) + (1 - k) * 110) + ' ' + Math.round(r * Math.sin(t) - (1 - k) * 70); } return d + 'Z'; };
  let at = .035; return svg('svg.yr-rings', { viewBox: '-1090 -1090 2180 2180', 'data-so': '', 'aria-hidden': 'true' }, wide.map((w, m) => { const to = at + (w / all) * .965, n = Math.max(1, Math.round(w * 1.35)); let thin = ''; for (let i = 1; i < n; i++) thin += ring(at + (to - at) * (i / n) ** .82); at = to; return svg('g', { style: { '--m': m } }, svg('path', { d: thin }), svg('path.h', { d: ring(to) })); }));
}
const cover = (d, o) => [rings(d.busy.slice(0, d.upto)),
  h('div.yr-year', h('p', { class: [...me().nickname].length > 8 && 'long' }, name(me().nickname), '的'), h('b', String(d.year)), h('small', d.from + '到' + d.to)),
  o.still ? h('div.yr-key', '一圈是一個月，寬的幾圈比較熱鬧') : h('div.yr-key', btn('翻開', o.next, { kind: 'main' }), d.years.length > 1 && btn('換一年', o.pick, { kind: 'text' }))];

/** 正字：一筆一個人，今年新加的是有顏色的那幾筆 */
const ZHENG = [[5, 13, 95, 10], [51, 12, 50, 90], [51, 50, 88, 48], [21, 45, 21, 90], [2, 91, 98, 89]];
function tally(total, fresh) {
  const all = Math.min(total, 200), sets = Math.ceil(all / 5), per = sets === 1 ? 1 : sets <= 4 ? 2 : sets <= 9 ? 3 : sets <= 20 ? 4 : sets <= 30 ? 5 : 6, c = per === 1 ? 58 : W / (per + .36 * (per - 1)), step = c * 1.36, z = dice(311), d = ['', ''], j = () => (z() - .5) * 5;
  for (let i = 0; i < all; i++) {
    const k = Math.floor(i / 5), ox = (k % per) * step, oy = Math.floor(k / per) * step, [x1, y1, x2, y2] = ZHENG[i % 5].map((v, q) => (v + (q % 2 ? j() : j() * .7)) * c / 100), bend = (z() - .5) * c * .05, flat = Math.abs(x2 - x1) > Math.abs(y2 - y1);
    d[+(i >= all - fresh)] += `M${f2(ox + x1)} ${f2(oy + y1)}Q${f2(ox + (x1 + x2) / 2 + (flat ? 0 : bend))} ${f2(oy + (y1 + y2) / 2 + (flat ? bend : 0))} ${f2(ox + x2)} ${f2(oy + y2)}`;
  }
  return art('svg.yr-tally', W, Math.ceil(sets / per) * step - c * .3, { style: { '--w': f2(c * .085) } }, svg('path.old', { d: d[0], pathLength: 1 }), svg('path.new', { d: d[1], pathLength: 1 }));
}
const pals = (d) => { const f = d.friends, n = Math.min(f.new, f.now); return [tally(f.now, n), n ? say(num(n), '位新朋友', '通訊錄裡一共 ' + num(f.now) + ' 位。', f.days > 0 && '加最久的一位，到今天 ' + num(f.days) + ' 天。') : say(num(f.now), '位好友', '今年沒有加新的人。', f.days > 0 && '加最久的一位，到今天 ' + num(f.days) + ' 天。')]; };

/** 稿紙：題目空四格，名字在下一行的底下，每段空兩格；標點不放在一行的開頭。[字, 要不要圈] */
const ROWS = 12;
function essay(title, by, paras) {
  const cols = [], next = () => cols.push([]), put = (t, red) => { if (cols.at(-1).length === ROWS) { if ('，。、'.includes(t)) { cols.at(-1)[ROWS - 1][0] += t; return; } next(); } cols.at(-1).push([t, red]); }, blank = (n) => { for (let i = 0; i < n; i++) put(''); };
  next(); blank(4); for (const c of title) put(c); const who = [...by]; if (who.length <= 7) { next(); blank(ROWS - 1 - who.length); for (const c of who) put(c); }
  for (const p of paras) { next(); blank(2); for (const x of p) for (const c of x.red || x) put(c, !!x.red); }
  const n = Math.max(9, cols.length), gap = 1.9, c = (W - gap * (n - 1)) / n, hh = c * ROWS; let grid = '', dots = ''; const words = [];
  for (let i = 0; i < n; i++) {
    const x = W - c - i * (c + gap); grid += `M${f2(x)} 0h${f2(c)}v${f2(hh)}h${f2(-c)}z`; for (let r = 1; r < ROWS; r++) grid += `M${f2(x)} ${f2(r * c)}h${f2(c)}`;
    (cols[i] || []).forEach(([t, red], r) => {
      const [a, tail] = [...t], cx = x + c / 2, cy = (r + .5) * c, dot = (m, px, py, k) => words.push(m === '。' ? svg('circle.p', { cx: f2(px), cy: f2(py), r: f2(k * .55) }) : svg('path.c', { d: `M${f2(px - k * .2)} ${f2(py - k * .55)}q${f2(k * .75)} ${f2(k * .2)} ${f2(-k * .1)} ${f2(k * 1.25)}` }));
      if ('，。、'.includes(a) && a) dot(a, cx, cy, c * .2); else if (a) words.push(svg('text', { x: f2(cx), y: f2(cy + c * .25), 'font-size': f2(c * .7), class: i < 2 && 'q' }, a)); if (tail) dot(tail, x + c * .87, (r + .9) * c, c * .15);
      if (red) dots += `M${f2(x + c + gap / 2 + .62)} ${f2(cy)}a.62 .62 0 1 1 0-.01z`;
    });
  }
  return art('svg.yr-essay', W, hh, null, svg('path.g', { d: grid }), words, svg('path.o', { d: dots }));
}
/** 一天二十四個小時，什麼時候開口 */
function hours(list) {
  const top = Math.max(1, ...list), at = list.indexOf(Math.max(...list)), H = 22, w = W / 24;
  return h('div.yr-hours', art('svg', W, H, null, list.map((n, i) => { const v = n ? Math.max(1.1, (n / top) * H) : .5; return svg('rect', { x: f2(i * w + .5), y: f2(H - v), width: f2(w - 1), height: f2(v), rx: n ? .7 : 0, class: i === at && 'on', style: { '--i': i } }); })), h('p', { 'aria-hidden': 'true' }, [0, 6, 12, 18].map((x) => h('span', x + ' 點'))));
}
const words = (d) => {
  const t = d.talk, sheets = Math.floor(t.chars / 600), peak = hourOf(t.hours.indexOf(Math.max(...t.hours))), odds = [t.voice && ['語音', { red: han(t.voice) }, '則'], t.sticker && ['貼圖', { red: han(t.sticker) }, '張'], t.image && ['照片', { red: han(t.image) }, '張']].filter(Boolean);
  if (!t.n) return [essay('這一年', me().nickname, [['才剛開始，先空著。']])];
  return [essay('說過的話', me().nickname, [t.chars ? ['這一年寫了', { red: han(t.chars) }, '個字，', ...(sheets ? ['夠寫滿', { red: han(sheets) }, '張稿紙。'] : ['還寫不滿一張稿紙。'])] : ['這一年說了', { red: han(t.n) }, '次話。'], odds.length && [...odds.flatMap((x, i) => (i ? ['，', ...x] : x)), '。'], ['最常在', { red: peak[0] + han(peak[1]) + '點' }, '開口。']].filter(Boolean)), hours(t.hours),
    h('p.yr-note', '在 ' + num(t.rooms) + ' 個聊天室，' + num(t.days) + ' 天有說話。稿紙一張 600 字。')];
};

/** 做得越多字越大，每一行撐滿：像演出海報上的名單 */
function bill(list) {
  const rows = []; let i = 0, last = 20; for (const k of [1, 1, 2, 2, 3, 3]) { if (i >= list.length) break; rows.push(list.slice(i, i + k)); i += k; }
  return h('div.yr-bill', rows.map((set, r) => { const em = sum(set.map((x) => [...x.t].length * 1.03 + String(x.n).length * .21 + .12)) + (set.length - 1) * .7, z = Math.min(W / em, last); last = z * .93; return h('p', { class: [!r && 'on', em * z > W * .88 && 'full'], style: { 'font-size': u(z) } }, set.map((x) => h('span', x.t, h('sup', num(x.n))))); }));
}
const acts = (d) => [bill(d.did), say(num(d.mini.n), '件一起做的事', '在聊天室裡，用過 ' + num(d.did.length) + ' 種小程式' + (d.mini.marks ? '，回應了別人 ' + num(d.mini.marks) + ' 次' : '') + '。')];

/** 底片：一格一張照片；沒有放過照片就一格一個月，寫那個月發了幾則 */
function film(d) {
  const p = d.posts, pics = p.pics || [], cells = pics.length ? pics.map((x) => ({ id: x.id, t: MONTH[x.m - 1] })) : (d.posts_months || []).map((n, i) => ({ n, t: MONTH[i] })), n = cells.length, per = n < 3 ? 1 : n < 5 ? 2 : n < 10 ? 3 : 4, z = dice(53), rows = []; for (let i = 0; i < n; i += per) rows.push(cells.slice(i, i + per));
  return h('div.yr-film', { class: 'c' + per }, rows.map((set, r) => h('div.strip', { style: { '--r': f2((z() - .5) * 3.4) + 'deg', '--x': u((z() - .5) * 8), '--i': r } }, h('i', h('span', '餘溫 400'), h('span', String(r * per + 1)), h('span', '餘溫 400')), h('div', Array.from({ length: per }, (_, k) => { const x = set[k]; return h('span.f', { class: x && !x.id && 'n' }, x?.id ? shot(x.id) : x && h('b', num(x.n)), x && h('em', x.t)); })), h('i'))));
}
const posts = (d) => { const p = d.posts; return [say(num(p.n), '則動態', [p.photos && num(p.photos) + ' 張照片', p.reacts && num(p.reacts) + ' 個回應', p.said && num(p.said) + ' 則留言'].filter(Boolean).join('，') + '。'), film(d)]; };

/** 架上：評分最高的幾部封面朝外，其他的插在旁邊 */
const SPINE = ['#BF4A32', '#26385A', '#E4DAC4', '#2F4A40', '#93A0A6', '#D2A23C', '#2A2A2D', '#D9A79B', '#5D7183', '#EFE8DA', '#7C8F6C', '#7D4B3C']; // lint-ok 內容美術：書背
function shelf(d) {
  const w = d.works, z = dice(97), best = (d.cover && w?.best || []).slice(0, 6), n = best.length, rest = Math.min(44, Math.max(0, (w?.done || 0) - n)), size = n === 1 ? 50 : n === 2 ? 39 : 26;
  const face = (x) => h('span.face', { style: { width: u(size), height: u(size / d.cover.ratio(x.kind)) } }, d.cover.drawn(x), x.cover && shot(x.cover)), spine = () => { const c = SPINE[Math.floor(z() * SPINE.length)], hh = 25 + z() * 10; return h('i', { class: 's' + Math.floor(z() * 4), style: { '--c': c, width: u(2.5 + z() * 2.3), height: u(hh) } }); };
  const rows = [best.slice(0, 3).map(face)], left = W - Math.max(0, n - 3) * (size + 2), second = [...best.slice(3).map(face)]; let used = 0, k = rest; if (!n) rows.length = 0;
  while (k > 0 && used < left - 4) { const s = spine(); used += parseFloat(s.style.width.match(/\* ([\d.]+)/)[1]) + .3; second.push(s); k--; } if (second.length) rows.push(second);
  if (!n && k > 0) { const more = []; used = 0; while (k > 0 && used < W - 4) { const s = spine(); used += parseFloat(s.style.width.match(/\* ([\d.]+)/)[1]) + .3; more.push(s); k--; } rows.push(more); }
  return h('div.yr-shelf', { 'aria-hidden': 'true' }, rows.map((r, i) => h('div', { style: { '--i': i } }, r)));
}
const lists = (d) => { const w = d.works, g = d.goods; if (!w?.done) return [h('div.yr-shelf.bare', { 'aria-hidden': 'true' }, h('div')), say(num(g.qty || g.n), '件新周邊')]; return [shelf(d), say(num(w.done), '部看完了', w.kinds.length > 1 && w.kinds.slice(0, 5).map((x) => d.kinds[x.k] + ' ' + num(x.n)).join('，') + '。', g?.n > 0 && '架上還多了 ' + num(g.qty || g.n) + ' 件周邊。')]; };

/** 靜物：收到的禮物擺在桌上，送出去的包好放後面 */
const PLACE = { 1: [[50, 78, 66]], 2: [[31, 72, 50], [69, 79, 50]], 3: [[27, 60, 44], [70, 58, 46], [49, 82, 48]], 4: [[24, 57, 41], [63, 55, 43], [40, 80, 42], [79, 82, 40]], 5: [[21, 56, 38], [52, 53, 40], [82, 57, 37], [35, 81, 41], [70, 83, 41]], 6: [[20, 54, 36], [50, 51, 38], [81, 54, 36], [19, 81, 36], [51, 83, 37], [82, 81, 36]], 7: [[15, 53, 31], [39, 50, 33], [63, 51, 33], [87, 54, 31], [23, 81, 35], [52, 84, 36], [80, 81, 35]], 8: [[15, 53, 30], [39, 50, 32], [63, 51, 32], [87, 54, 30], [14, 81, 31], [39, 84, 32], [63, 83, 32], [87, 81, 31]] };
function table(d) {
  const g = d.gifts, got = g.kinds.flatMap((x) => Array.from({ length: Math.min(3, x.n) }, () => x.kind)), out = ['grid', 'night', 'kraft', 'stripe', 'bloom'].slice(0, Math.min(got.length ? 2 : 5, g.sent)).map((p) => [p, { grid: 'brick', night: 'cream', kraft: 'moss', stripe: 'navy', bloom: 'twine' }[p]]);
  const things = [...out.map((x) => ({ p: x })), ...got.slice(0, 8 - out.length).map((k) => ({ k }))], spot = PLACE[things.length] || [];
  return h('div.yr-table', { 'aria-hidden': 'true' }, things.map((x, i) => { const [cx, by, z] = spot[i]; return h('span', { style: { left: u(cx - z / 2), top: u(by - z * .87), width: u(z), height: u(z), '--i': i } }, x.p ? [h('img', { src: d.gift.parcelURL(x.p[0]) }), h('img', { src: d.gift.ribbonURL(x.p[1]) })] : h('img', { src: d.gift.artURL(x.k) })); }));
}
const gifts = (d) => { const g = d.gifts, a = g.got > 0; return [a ? say(num(g.got), '份收到的禮物', g.from > 1 && '來自 ' + num(g.from) + ' 個人。', g.sent > 0 && '也送出了 ' + num(g.sent) + ' 份。') : say(num(g.sent), '份送出去的禮物', g.to > 1 && '給了 ' + num(g.to) + ' 個人。'), d.gift && table(d)]; };

/** 日曆紙：撕下來的那一天 */
function leaf(d) {
  const own = d.days.list, now = time.dayKey(), md = (x) => x.day.slice(5), x = own.find((x) => d.year < +now.slice(0, 4) || md(x) >= now.slice(5)) || own.at(-1), say1 = say(num(d.days.n), '個記著的日子', d.days.new > 0 && d.days.new < d.days.n && '其中 ' + num(d.days.new) + ' 個是今年記的。'); if (!x) return [h('div.yr-leaf.bare', { 'aria-hidden': 'true' }, h('b', num(d.days.n))), say1];
  const [, m, dd] = x.day.split('-').map(Number), on = new Date(d.year, m - 1, dd), years = d.year - +x.day.slice(0, 4), w = on.getDay();
  return [h('div.yr-leaf', { class: w === 0 ? 'sun' : w === 6 && 'sat' }, h('header', h('span', d.year + ' 年'), h('span', MONTH[m - 1])), h('b', { class: String(dd).length === 1 && 'one' }, String(dd)), h('p', '星期' + time.weekShort(on)), h('h3', { 'data-no-hans': '' }, x.title), years > 0 && x.yearly && h('small', '第 ' + years + ' 年')), say1];
}

/** 一個月一條，一天一橫，說得多就長 */
function waves(d) {
  const w = W / 12, H = 66, step = H / 31, top = Math.max(1, ...d.talk.daily), lines = ['', '']; let i = 0;
  for (let m = 0; m < 12; m++) { const n = new Date(d.year, m + 1, 0).getDate(); for (let k = 0; k < n; k++, i++) { const v = d.talk.daily[i] || 0, len = v ? 1.1 + (w - 2) * Math.sqrt(v / top) : .5; lines[+(m === d.peak)] += `M${f2(m * w + (w - len) / 2)} ${f2((k + .5) * step)}h${f2(len)}`; } }
  return h('div.yr-waves', art('svg', W, H, { style: { '--w': f2(step * .56) } }, svg('path', { d: lines[0] }), svg('path.on', { d: lines[1] })), h('p', { 'aria-hidden': 'true' }, MONTH.map((x, m) => h('span', { class: m === d.peak && 'on' }, String(m + 1)))));
}
const busiest = (d) => { const b = d.talk.best; return [h('div.yr-month', { class: MONTH[d.peak].length > 2 && 'three' }, h('b', MONTH[d.peak]), h('span', '最熱鬧')), waves(d), h('p.yr-note', '一直排是一個月，一橫是一天。', b && day(b.day) + '說得最多，' + num(b.n) + ' 則。')]; };

/** 版權頁。條碼是每一天說了多少話 */
function colophon(d) {
  const day0 = d.talk.daily, top = Math.max(1, ...day0), w = W / day0.length; let bars = ''; day0.forEach((n, i) => { if (n) bars += `M${f2((i + .5) * w)} 0v${f2(7 + 7 * Math.sqrt(n / top))}`; });
  const line = (k, v) => v && h('div', h('dt', k), h('dd', v)), b = d.box, p = d.posts;
  return [h('div.yr-last', h('h2', { class: [...me().nickname].length > 8 && 'long' }, name(me().nickname), '的 ' + d.year), h('dl', line('作者', name(me().nickname)), line('印製', time.fullDate(Date.now())), line('字數', d.talk.chars > 0 && num(d.talk.chars) + ' 字'), line('照片', (p?.photos || 0) + d.talk.image > 0 && num((p?.photos || 0) + d.talk.image) + ' 張'), line('匿名箱', (b.in || b.out) > 0 && [b.in > 0 && '收到 ' + num(b.in) + ' 封', b.answered > 0 && '回了 ' + num(b.answered) + ' 封', b.out > 0 && '投了 ' + num(b.out) + ' 封'].filter(Boolean).join('，')), line('印量', '只有這一本')),
    bars && h('div.yr-code', art('svg', W, 14, { style: { '--w': f2(w * .62) } }, svg('path', { d: bars })), h('p', { 'aria-hidden': 'true' }, h('span', d.year + '.01.01'), h('span', d.year + '.12.31'))), !d.empty && h('small', '條碼是每一天說了多少話。')) ];
}

/** 要等圖片的地方：先空著，拿到再放 */
const shot = (id) => { const im = h('img', { alt: '', onload: (e) => e.currentTarget.classList.add('ok') }); im.wait = mediaURL(id).then((s) => { im.src = s; return im.decode(); }).catch(() => {}); return im; };

/** 順序就是翻的順序。tone：paper 紙、wash 淡、deep 深 */
const PAGES = [
  ['cover', 'deep', '年度回顧', () => true, cover], ['pals', 'paper', '好友', (d) => d.friends.now > 0, pals], ['words', 'wash', '說過的話', (d) => d.talk.n > 0 || d.empty, words], ['acts', 'paper', '一起做過的事', (d) => d.did.length > 0, acts],
  ['posts', 'wash', '動態', (d) => d.posts?.n > 0, posts], ['lists', 'paper', '坑單', (d) => d.works?.done > 0 || d.goods?.n > 0, lists], ['gifts', 'wash', '禮物', (d) => d.gifts?.got > 0 || d.gifts?.sent > 0, gifts],
  ['days', 'paper', '日子', (d) => d.days.n > 0, leaf], ['busy', 'deep', '最熱鬧的月份', (d) => d.talk.n > 0, busiest], ['last', 'paper', '版權頁', () => true, colophon]
];
const page = (d, i, o = {}) => { const [key, tone, title, , draw] = d.pages[i]; return h('section.yr-s', { class: o.still && 'still', 'data-i': i }, h('article.yr-p', { class: ['yr-' + key, tone], 'aria-label': title }, h('header', key === 'cover' ? '年度回顧' : title), h('div.yr-b', draw(d, o)), h('footer', { 'aria-hidden': 'true' }, h('span', name(me().nickname), '的 ' + d.year), h('span', String(i + 1))))); };

/** 整理成好畫的樣子，順便把這一年會用到的圖和名字載進來。少了哪一個，那一頁就少一點東西，不影響其他頁 */
async function ready(y) {
  const d = await rpc('year_mine', { p_year: y }), now = new Date(), this_ = now.getFullYear(), born = d.born, jobs = [], add = (p, fn) => jobs.push(p.then(fn).catch(() => {}));
  const from = +born.slice(0, 4) === y ? born : y + '-01-01', to = y === this_ ? time.dayKey(now) : y + '-12-31';
  Object.assign(d, { busy: d.months.map((n, i) => n + (d.posts_months?.[i] || 0) * 3), upto: y === this_ ? now.getMonth() + 1 : 12, from: (y === this_ || from !== y + '-01-01' ? day(from) : '1 月 1 日'), to: day(to), years: Array.from({ length: this_ - +born.slice(0, 4) + 1 }, (_, i) => this_ - i), did: [] });
  d.peak = d.busy.indexOf(Math.max(...d.busy));
  if (d.mini.n) add(import('../mini/apps.mjs'), (m) => { const by = new Map(); for (const x of d.mini.list) if (m.APPS[x.app]) by.set(x.app, (by.get(x.app) || 0) + x.n); d.did = [...by].map(([k, n]) => ({ t: m.APPS[k].name.replace(/^共[同享]/, ''), n })).sort((a, b) => b.n - a.n); });
  if (d.gifts?.got || d.gifts?.sent) add(import('../profile/gift-art/index.mjs'), (m) => { d.gift = m; });
  if (d.works?.done) add(import('../den/lib/cover.mjs'), (m) => { d.cover = m; });
  d.kinds = { anime: '動畫', manga: '漫畫', novel: '小說', series: '影集', film: '電影', game: '遊戲', drama: '廣播劇', music: '音樂', other: '其他' };
  await Promise.all(jobs); d.pages = PAGES.filter((p) => p[3](d)); if (d.pages.length < 4 && !d.talk.n) { d.empty = true; d.pages = PAGES.filter((p) => p[3](d)); }
  return d;
}

export async function openReview(stage, o = {}) {
  await css(import.meta.url, './review.css'); const now = new Date();
  return stage.push((v) => {
    let y = +o?.year || (now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear()), d = null, miss = null, book = null, cur = 0;
    v.el.classList.add('yr-view'); v.title('年度回顧');
    const line = h('div.yr-line', { 'aria-hidden': 'true' }, h('i'));
    const turn = (i) => { const w = book.clientWidth; if (i >= 0 && i < d.pages.length) book.scrollTo({ left: i * w, behavior: still() ? 'auto' : 'smooth' }); };
    const look = () => { const i = Math.max(0, Math.min(d.pages.length - 1, Math.round(book.scrollLeft / (book.clientWidth || 1)))); line.firstChild.style.transform = `scaleX(${(i + 1) / d.pages.length})`; book.children[i]?.classList.add('on'); if (i === cur && v.el.dataset.on) return; cur = i; v.el.dataset.on = d.pages[i][1]; book.setAttribute('aria-label', '第 ' + (i + 1) + ' 頁，' + d.pages[i][2] + '，一共 ' + d.pages.length + ' 頁'); };
    const pick = stage.run(async () => { const c = await stage.choose({ title: '看哪一年', value: y, items: d.years.map((x) => ({ id: x, title: x + ' 年' })) }); if (c && c !== y) { y = c; d = null; book = null; v.right(); v.redraw.now(); await load(); } });
    const bind = () => {
      const o = { next: () => turn(cur + 1), pick }; cur = 0; delete v.el.dataset.on;
      book = h('div.yr-book', { key: 'book' + y, tabindex: '0', role: 'group', onscroll: () => requestAnimationFrame(() => v.alive && look()),
        onkeydown: (e) => { const k = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1 }[e.key]; if (k) { e.preventDefault(); turn(cur + k); } },
        onclick: (e) => { if (e.target.closest('button')) return; const r = book.getBoundingClientRect(), x = (e.clientX - r.left) / r.width; if (x > .64) turn(cur + 1); else if (x < .3) turn(cur - 1); } }, d.pages.map((_, i) => page(d, i, o)));
    };
    const load = async () => { try { d = await ready(y); miss = null; if (!v.alive) return; bind(); } catch (e) { miss = e; } if (!v.alive) return; v.redraw.now(); if (d) { v.right(iconBtn('share', '這一頁', () => share(stage, d, cur))); look(); } };
    const size = new ResizeObserver(() => { if (book?.isConnected) book.scrollTo({ left: cur * book.clientWidth, behavior: 'instant' }); }); size.observe(v.el); v.on(() => size.disconnect());   // 轉向的時候留在同一頁
    v.draw(() => (book ? [book, line] : miss ? h('div.yr-wait', { key: 'miss' }, broken(miss, () => { miss = null; v.redraw(); load(); })) : h('div.yr-wait', { key: 'wait' }, waiting('整理這一年…')))); load();
  });
}

/** 單獨一頁：先看存出去的樣子，再存成圖片或發成動態 */
async function share(stage, d, i) {
  const node = page(d, i, { still: true }), title = d.pages[i][2]; let made = null;
  const s = stage.sheet({ title: i ? title : '封面', body: h('div.yr-frame', { 'aria-hidden': 'true' }, node), foot: () => [btn('存成圖片', stage.run(async () => { await save(await made, d.year + ' ' + title + '.png', 'image/png'); }), { icon: 'download' }), btn('發成動態', stage.run(async () => { const data = await made; s.close(); await go(stage, 'compose', { media: [{ data, w: 1080, h: 1920 }] }); }), { kind: 'main', icon: 'camera' })] });
  made = Promise.all([...node.querySelectorAll('img')].map((x) => x.wait || x.decode().catch(() => {}))).then(() => snap(node, { scale: 2, width: 540, height: 960 })); made.catch(() => {});
}

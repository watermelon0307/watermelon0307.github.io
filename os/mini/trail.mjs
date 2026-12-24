// 好友足跡：一條手繪的步道。最上面是今天，一路走下去是認識的第一天；一起做過的事留在路上，每個人踩自己的腳印。
//   資料在 travel/steps.mjs，畫在 travel/way.mjs（路）、soles.mjs（鞋底）、plants.mjs（四季的植物），一件事的那一頁在 travel/prints.mjs
import { h, svg, icon, btn, iconBtn, empty, css, time } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { dice } from './travel/art.mjs';
import { netNote } from './travel/common.mjs';
import { sole } from './travel/soles.mjs';
import { seasonOf, token } from './travel/plants.mjs';
import { stretch, lay, bend, milestone, signpost, HALF } from './travel/way.mjs';
import { stepsOf, dateOf, msOf, short, printsOf, mineMissing, soleOf, startOf, dayNo, comma, milestones, ahead, placesOf, monthly, numbers, toneOf, offers, waitingOffers } from './travel/steps.mjs';
import { openStep, editStep, stamp, offerSheet, startSheet, photoOf, nameFor } from './travel/prints.mjs';

const VIEWS = [['way', '步道'], ['year', '年份'], ['num', '數字']], MORE = 20, wide = () => document.documentElement.classList.contains('wos-wide');
/** 畫好的圖留著，重畫時原封不動放回去；三輪都沒用到的才丟掉 */
const kept = new Map(); let round = 0; const once = (k, make) => { let o = kept.get(k); if (!o) kept.set(k, o = { x: make() }); o.at = round; return o.x; }, sweep = () => { round++; for (const [k, o] of kept) if (o.at < round - 3) kept.delete(k); };
/** 一段字排出來有幾行：全形算一格、半形算半格多一點 */
const linesOf = (text, size, width) => { let w = 0, n = 1; for (const c of String(text)) { const k = /[\u0000-\u00ff]/.test(c) ? .56 : 1; if (w + k * size > width) { n++; w = 0; } w += k * size; } return n; };

function open(app) {
  const s = app.store; let found = null;
  app.page((v) => {
    const ui = { view: prefs.peek('trail:view') || 'way', shown: MORE, pick: null, W: 0 }, width = () => v.body.clientWidth || 390, sized = new ResizeObserver(() => { if (width() !== ui.W) v.redraw(); }); sized.observe(v.body); v.on(() => sized.disconnect());
    v.title('好友足跡', { sub: app.room.title }); v.el.classList.add('trail-page');
    v.right(iconBtn('plus', '記一步', () => editStep(app)), app.more(() => [app.lead && { icon: 'calendar', label: '從哪一天開始算', run: () => startSheet(app) }].filter(Boolean)));
    const look = () => offers(app).then((l) => { found = l; if (v.alive) v.redraw(); }).catch(() => {}); look(); v.onShow(() => { if (found) look(); });
    v.draw(() => {
      sweep(); ui.W = width(); const list = stepsOf(s), today = time.dayKey(s.now()), start = startOf(app, list), ctx = { app, s, v, ui, list, today, start }, more = waitingOffers(app, found), miss = mineMissing(app, list), go = (k) => { ui.view = k; ui.pick = null; ui.shown = MORE; prefs.set('trail:view', k); v.redraw(); };
      return [netNote(s), head(ctx, go),
        more.length && ui.view === 'way' ? h('button.trail-offer', { key: 'offer', onclick: () => offerSheet(app, found) }, h('span', h('b', String(more.length)), '件一起做過的事，還沒走上這條路'), icon('chevron-right', 17)) : null,
        ui.view === 'way' ? way(ctx, miss) : ui.view === 'year' ? years(ctx) : board(ctx)];
    });
  });
}

// ---------- 岔路口 ----------
function head({ app, ui, list, today, start }, go) {
  const n = dayNo(start, today), soon = ahead(start, today), places = placesOf(list).length, at = VIEWS.findIndex(([k]) => k === ui.view);
  return h('header.trail-head', { key: 'head' },
    h('div.n', h('p.days', { 'aria-label': '第 ' + n + ' 天' }, h('span', '第'), h('b', { class: String(n).length > 4 && 'long' }, comma(n)), h('span', '天')), h('p.sum', list.length ? (places ? '一起去過 ' + places + ' 個地方' : '一起走了 ' + list.length + ' 步') : '從 ' + time.fullDate(msOf(start)) + '開始'), soon && h('p.soon', soon)),
    h('div.post', { role: 'tablist', 'aria-label': '怎麼看' }, once('post' + at, () => signpost(at, VIEWS.length)), VIEWS.map(([k, t], i) => h('button', { key: k, role: 'tab', 'aria-selected': k === ui.view, style: { top: 9 + i * 50 + 'px' }, class: i % 2 && 'back', onclick: () => go(k) }, h('span', t)))));
}

// ---------- 步道 ----------
/** 把事情、年份、里程碑排成一段一段；最上面是今天，最下面是登山口 */
function plan({ list, today, start }) {
  const out = [], marks = milestones(start, today), dates = list.map(dateOf); let year = today.slice(0, 4), m = 0;
  if (dates[0] !== today) out.push({ t: 'now', id: 'now', date: today });
  const turn = (date) => { const y = date.slice(0, 4); if (y !== year) { year = y; const n = dates.filter((d) => d.startsWith(y)).length; if (n) out.push({ t: 'year', id: 'y' + y, y, n, date }); } };
  /** 兩件事中間有好幾個里程碑，只留最重要的一個 */
  const pass = (until) => { let best = null; while (m < marks.length && marks[m].date > until) { if (!best || marks[m].rank > best.rank) best = marks[m]; m++; } if (best) { turn(best.date); out.push({ t: 'mile', id: 'm' + best.text, ...best }); } };
  for (const x of list) { pass(dateOf(x)); turn(dateOf(x)); out.push({ t: 'step', id: x.id, x, date: dateOf(x) }); } pass(start); turn(start); out.push({ t: 'gate', id: 'gate', date: start }); return out;
}
function way(ctx, miss) {
  const { app, s, v, ui, list, today } = ctx, TW = Math.min(ui.W || 390, 450), air = Math.round(142 * bend(TW)), all = plan(ctx), shown = all.slice(0, ui.shown), legs = []; let prev = '', side = 1, turn = dice(app.room.id)() * 3 | 0;
  for (const [i, b] of shown.entries()) {
    const key = b.t === 'year' ? (all[i + 1] ? seasonOf(+all[i + 1].date.slice(5, 7)) : 'winter') : seasonOf(+b.date.slice(5, 7)), at = lay(TW, side), fw = at.free[1];
    const o = { W: TW, side, seed: b.id, season: key, top: i ? 'join' : 'open', end: b.t === 'gate' ? 'gate' : 'join', log: !!prev && prev !== key, kind: turn++ }; let H, body;
    if (b.t === 'step') {
      const x = b.x, ps = printsOf(app, x), many = ps.length > 2, cells = ps.length > 6 ? [...ps].sort((p, q) => !!q.print - !!p.print || (q.id === app.me) - (p.id === app.me)).slice(0, 6) : ps, rows = Math.ceil(cells.length / 2), ph = many ? 50 : 66, shot = x.data.photo || ps.find((p) => p.print?.data.photo)?.print.data.photo, said = shot ? null : [...ps].filter((p) => p.print?.body).sort((p, q) => (p.id === app.me) - (q.id === app.me) || q.print.made - p.print.made)[0];
      const iw = Math.min(fw, wide() ? 236 : 176), tl = Math.min(3, linesOf(x.title, 19.5, fw)), ql = said ? Math.min(2, linesOf(said.print.body, 14, fw - 4)) : 0, lh = 26 + tl * 28 + (x.data.place ? 23 : 0) + (shot ? 12 + iw * .68 : 0) + (said ? 9 + ql * 23 : 0);
      H = Math.round(Math.max(lh + air, rows * (ph + 12) + air, 62 + air)); o.tall = H > 150 + air;
      const label = (dateOf(x).length === 10 ? time.date(msOf(dateOf(x))) : time.fullDate(msOf(dateOf(x))).replace(/ 1 日$/, '')) + '，' + x.title + (x.data.place ? '，在' + x.data.place : '');
      body = [
        h('button.trail-say', { key: 's', style: { left: at.free[0] + 'px', width: fw + 'px' }, onclick: () => openStep(app, x.id), 'aria-label': label }, h('span.d', h('b', short(x)), dateOf(x).length === 10 && !x.data.to && h('i', '週' + time.weekShort(msOf(dateOf(x))))), h('strong.so-clip3', { 'data-no-hans': '' }, x.title), x.data.place && h('span.p.so-clip', { 'data-no-hans': '' }, x.data.place), shot && h('span.im', { style: { width: iw + 'px' } }, photoOf(shot, { ratio: 1 / .68, alt: '' })), said && h('q.so-clip2', { 'data-no-hans': '' }, said.print.body.replace(/\s*\n\s*/g, ' '))),
        h('div.trail-feet', { key: 'f', class: many && 'many', style: { left: at.x - HALF + 'px' }, onclick: () => openStep(app, x.id) }, cells.map((p, j) => {
          const right = j % 2 === 1, mine = p.id === app.me && !p.print, tilt = { '--a': (right ? 5 : -5) + (dice(x.id + p.id)() - .5) * 5 + 'deg', '--dy': (right ? -5 : 5) + 'px' };
          return mine ? h('button.f.me', { key: p.id, class: [toneOf(app, p.id), right && 'r'], style: tilt, 'aria-label': '在「' + x.title + '」留下我的腳印', onclick: (e) => { e.stopPropagation(); stamp(app, x.id, (q) => { ui.fresh = q.id; v.redraw(); setTimeout(() => { ui.fresh = null; }, 900); }); } }, sole('none', { h: ph, right }), icon('plus', 17)) : h('span.f', { key: p.id, class: [toneOf(app, p.id), p.print?.id === ui.fresh && p.print && 'fresh', !p.print && 'no'], style: tilt }, sole(p.print ? soleOf(p.print, p.id) : 'none', { h: ph, right }));
        }))];
    } else if (b.t === 'now') {
      const old = list.find((x) => dateOf(x).slice(4) === today.slice(4) && dateOf(x) < today), two = app.room.direct; H = (old ? 166 : 106) + air;
      body = [h('div.trail-say.now', { key: 's', style: { left: at.free[0] + 'px', width: fw + 'px' } }, h('span.d', h('b', time.dayKey(msOf(today)).slice(5).replace(/^0/, '').replace(/-0?/, '.')), h('i', '今天')), h('p', list.length ? '今天一起做了什麼' : '第一步從哪裡開始'), h('button.go', { onclick: () => editStep(app) }, '記一步'), old && h('button.old', { onclick: () => openStep(app, old.id) }, h('small', today.slice(0, 4) - dateOf(old).slice(0, 4) === 1 ? '去年今天' : today.slice(0, 4) - dateOf(old).slice(0, 4) + ' 年前今天'), h('span.so-clip', { 'data-no-hans': '' }, old.title))),
        h('div.trail-feet.empty', { key: 'f', style: { left: at.x - HALF + 'px' }, onclick: () => editStep(app) }, (two ? [0, 1] : [0, 1, 2, 3]).map((j) => h('span.f.no', { key: j, style: { '--a': (j % 2 ? 5 : -5) + 'deg', '--dy': (j % 2 ? -5 : 5) + 'px' } }, sole('none', { h: two ? 66 : 50, right: j % 2 === 1 }))))];
    } else if (b.t === 'year') { H = 90 + air; body = h('div.trail-say.yr', { key: 's', style: { left: at.free[0] + 'px', width: fw + 'px' } }, h('h2', b.y), h('p', '這一年走了 ' + b.n + ' 步')); }
    else if (b.t === 'mile') { H = 64 + air; body = h('div.trail-say.mile', { key: 's', style: { left: at.free[0] + 'px', width: fw + 'px' } }, once('stone' + b.big, () => milestone(b.big)), h('span', h('b', b.text), h('small', time.date(msOf(b.date))))); }
    else { H = 94 + air; body = [h('span.trail-board', { key: 'b', style: { left: at.x - 27 + 'px' }, 'aria-hidden': 'true' }, '起點'), h('div.trail-say.gate', { key: 's', style: { left: at.free[0] + 'px', width: fw + 'px' } }, h('span.d', h('b', '第 1 天')), h('p', time.fullDate(msOf(b.date))), app.lead && h('button', { onclick: () => startSheet(app) }, '換一天'))]; }
    legs.push(h('li.trail-leg', { key: b.id, class: [side < 0 ? 'l' : 'r', key, b.t], style: { height: H + 'px' } }, once([b.id, TW, H, side, key, o.log, o.top, o.kind % 3].join('|'), () => stretch({ ...o, H })), body)); prev = key; side = -side;
  }
  const rest = all.length - shown.length;
  return [
    miss.length > 1 ? h('p.trail-miss', { key: 'miss' }, '有 ' + miss.length + ' 步還沒有你的腳印，點虛線就能踩上去') : null,
    h('ol.trail-path', { key: 'path', style: { width: TW + 'px' } }, legs),
    rest > 0 ? h('div.trail-rest', { key: 'rest', ref: (el) => requestAnimationFrame(() => {   // 快捲到底就接著畫。等它真的在畫面上才看：重畫時臨時做的節點不算
      if (el.io || !el.isConnected) return; const io = el.io = new IntersectionObserver((e) => { if (!el.isConnected || !v.alive) io.disconnect(); else if (e.some((x) => x.isIntersecting)) { ui.shown += MORE; v.redraw(); } }, { root: v.body, rootMargin: '600px' }); io.observe(el); v.on(() => io.disconnect());
    }) }, btn('再往回走', () => { ui.shown += MORE; v.redraw(); }, { small: true })) : null
  ];
}

// ---------- 年份：像書後面的目錄 ----------
function years({ app, list }) {
  if (!list.length) return nothing(app); const groups = []; for (const x of list) { const y = dateOf(x).slice(0, 4); if (groups.at(-1)?.y !== y) groups.push({ y, list: [] }); groups.at(-1).list.push(x); }
  return h('div.trail-index', { key: 'index' }, groups.map((g) => h('section', { key: g.y }, h('header', h('h2', g.y), h('span', g.list.length + ' 步')), h('ol', g.list.map((x) => entry(app, x))))));
}
/** 目錄的一行：日期、做了什麼、地方，右邊是誰留了腳印 */
const entry = (app, x, before) => { const ps = printsOf(app, x); return h('li', { key: x.id }, h('button.trail-line', { onclick: () => { before?.(); openStep(app, x.id); } }, h('time', short(x)), h('span.t', { 'data-no-hans': '' }, h('b', x.title), x.data.place && h('small.so-clip', x.data.place)), h('span.w', { 'aria-label': ps.filter((p) => p.print).length + ' 個腳印' }, ps.length > 4 ? [h('i', { class: 't7' }, sole('x', { mini: true, h: 20 })), h('em', ps.filter((p) => p.print).length + '/' + ps.length)] : ps.map((p, i) => h('i', { key: p.id, class: [toneOf(app, p.id), !p.print && 'no'] }, sole(p.print ? 'x' : 'none', { mini: !!p.print, h: 20, right: i % 2 === 1 })))))); };
const nothing = (app) => empty({ key: 'none', icon: 'footprints', title: '還沒有腳印', text: '記下第一件一起做過的事，路就從那裡開始。', action: { label: '記一步', onclick: () => editStep(app) } });

// ---------- 數字：登山口的看板 ----------
function board(ctx) {
  const { app, list, today, start } = ctx; if (!list.length) return nothing(app);
  const n = numbers(app, list, today), places = placesOf(list), md = (k) => time.date(msOf(k)), row = (label, value, note) => h('div', { key: label }, h('dt', label), h('dd', value, note && h('small', note)));
  return h('div.trail-board-page', { key: 'board' }, once('roof' + Math.min(ctx.ui.W, 620), () => roof(Math.min(ctx.ui.W, 620) - 24)), h('div.in',
    ridge(ctx),
    h('dl', { key: 'dl' }, row('一起做過', h('b', String(n.total)), ' 件'), n.year !== n.total && row('今年', h('b', String(n.year)), ' 件'), row(app.room.direct ? '兩個人都留了腳印' : '每個人都留了腳印', h('b', String(n.all)), ' 件'),
      n.season && row('最常一起出門', [token(n.season.key, 20), n.season.name], n.season.n + ' 件'), n.gap && row('隔最久的一次', h('b', String(n.gap.n)), ' 天')),
    n.gap && h('p.trail-gap', { key: 'gap' }, md(n.gap.a) + '到 ' + (n.gap.a.slice(0, 4) === n.gap.b.slice(0, 4) ? time.date(msOf(n.gap.b)).replace(/^\d+ 年 /, '') : md(n.gap.b))),
    places.length ? h('section', { key: 'places' }, h('h3', '去過的地方', h('span', String(places.length))), h('ul', places.slice(0, ctx.ui.places ? 400 : 8).map((p) => h('li', { key: p.name }, h('button.trail-place', { onclick: () => placeSheet(app, p) }, h('span', { 'data-no-hans': '' }, p.name), h('i'), h('b', String(p.list.length)), h('small', '次'))))), places.length > 8 && !ctx.ui.places && h('button.trail-more', { onclick: () => { ctx.ui.places = true; ctx.v.redraw(); } }, '其他 ' + (places.length - 8) + ' 個地方')) : null,
    app.room.people.length <= 8 && h('section', { key: 'who' }, h('h3', '誰的腳印'), h('ul.who', n.prints.sort((a, b) => (b.id === app.me) - (a.id === app.me) || (a.id < b.id ? -1 : 1)).map((p, i) => h('li', { key: p.id }, h('i', { class: toneOf(app, p.id) }, sole('x', { mini: true, h: 24, right: i % 2 === 1 })), h('span', { 'data-no-hans': '' }, p.id === app.me ? '我' : nameFor(app, p.id)), h('b', String(p.n)), h('small', '步')))))
  ), once('ground' + Math.min(ctx.ui.W, 620), () => foot(Math.min(ctx.ui.W, 620) - 24)), h('p.trail-from', { key: 'from' }, '從 ' + time.fullDate(msOf(start)) + '算起'));
}
function placeSheet(app, p) { const ids = new Set(p.list.map((x) => x.id)); return app.stage.sheet({ title: p.name, body: (l) => h('ol.trail-index.in', { key: 'l' }, stepsOf(app.store).filter((x) => ids.has(x.id)).map((x) => entry(app, x, () => l.close()))) }); }
const pl = (d, w = 1.3) => svg('path', { d, class: 'pl', 'stroke-width': w });
/** 看板的屋頂：兩片斜斜的木瓦 */
function roof(W) {
  const m = W / 2, y = 46; let tiles = ''; for (let i = 0; i < 2; i++) for (let x = 24 + i * 11; x < m - 8; x += 22) { const top = (k) => y - (k / m) * 38 + 8; const a = top(x) - (1 - i) * 7.5 - 1; tiles += `M${x} ${(a - 6).toFixed(1)}v7M${W - x} ${(a - 6).toFixed(1)}v7`; }
  return svg('svg.trail-roof', { viewBox: `0 0 ${W} 62`, width: W, height: 62, 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: `M2 47L${m} 5L${W - 2} 47L${W - 2} 57L${m} 19L2 57Z`, class: 'wood' }), pl(`M8 50.500L${m} 12L${W - 8} 50.500`, .9), pl(tiles, .8), pl(`M20 62V52M27 62V49.500M${W - 20} 62V52M${W - 27} 62V49.500`));
}
/** 看板腳下的地面 */
function foot(W) { const d = dice('board' + W), g = (x, s) => pl(`M${x} 14q${-3 * s} ${-7 * s} ${-8 * s} ${-8 * s}M${x + 1} 14q${.5 * s} ${-8 * s} 0 ${-12 * s}M${x + 2} 14q${3 * s} ${-6 * s} ${8 * s} ${-7 * s}`, 1.1); return svg('svg.trail-roof', { viewBox: `0 0 ${W} 20`, width: W, height: 20, 'data-so': '', 'aria-hidden': 'true' }, pl(`M20 0V14M27 0V14M${W - 20} 0V14M${W - 27} 0V14`), pl(`M0 14.500C${W * .2} 13 ${W * .3} 15.500 ${W * .5} 14.500S${W * .8} 13.500 ${W} 14.500`), g(38, 1), g(W - 44, .85 + d() * .2), g(10, .7)); }
/** 稜線：每個月走了幾步。山有多高就是有多少件，旗子插在看的那個月 */
function ridge({ ui, v, list, today, start }) {
  const W = Math.min(ui.W, 620) - 24 - 2 * (wide() ? 52 : 46), H = 132, base = H - 24, all = monthly(list, start, today, wide() ? 36 : 24); while (all.length < 6) { const f = all[0], m = f.m === 1 ? 12 : f.m - 1, y = f.m === 1 ? f.y - 1 : f.y; all.unshift({ key: y + '-' + String(m).padStart(2, '0'), y, m, n: 0, before: true }); }
  const top = Math.max(...all.map((x) => x.n), 1), gap = W / (all.length + 1), X = (i) => gap * (i + 1), Y = (n) => base - (n ? 8 + n / top * (base - 46) : 0), peak = all.reduce((a, x, i) => (x.n >= all[a].n ? i : a), 0), at = ui.pick != null && all[ui.pick] ? ui.pick : peak, on = all[at];
  let line = `M0 ${base}`; for (const [i, x] of all.entries()) line += `L${X(i).toFixed(1)} ${Y(x.n).toFixed(1)}`; line += `L${W} ${base}`;
  // 背光那一面畫斜線：只畫往右下走的坡
  let shade = ''; for (let i = 0; i < all.length; i++) { const x0 = X(i), y0 = Y(all[i].n), x1 = i + 1 < all.length ? X(i + 1) : W, y1 = i + 1 < all.length ? Y(all[i + 1].n) : base; if (y1 <= y0 + 2) continue; const k = Math.max(3, Math.round((y1 - y0) / 6)); for (let j = 0; j < k; j++) { const t = j / k, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t, l = Math.min(base - py, (y1 - y0) * (.5 - t * .28) + 5); shade += `M${px.toFixed(1)} ${py.toFixed(1)}l${(-l * .42).toFixed(1)} ${l.toFixed(1)}`; } }
  const pick = (e) => { const r = e.currentTarget.getBoundingClientRect(), i = Math.max(0, Math.min(all.length - 1, Math.round((e.clientX - r.left) / r.width * W / gap - 1))); if (i !== ui.pick) { ui.pick = i; v.redraw(); } }, fx = X(at), fy = Y(on.n), left = fx > W * .72;
  return h('figure.trail-ridge', { key: 'ridge' }, h('figcaption', h('b', on.y + ' 年 ' + on.m + ' 月'), h('span', on.n ? '走了 ' + on.n + ' 步' : '沒有留下腳印')),
    svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'data-so': '', role: 'slider', tabindex: 0, 'aria-label': '每個月走了幾步', 'aria-valuemin': 0, 'aria-valuemax': all.length - 1, 'aria-valuenow': at, 'aria-valuetext': on.y + ' 年 ' + on.m + ' 月，' + on.n + ' 步', onpointerdown: (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); pick(e); }, onpointermove: (e) => { if (e.buttons || e.pointerType === 'mouse') pick(e); }, onkeydown: (e) => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!k) return; e.preventDefault(); ui.pick = Math.max(0, Math.min(all.length - 1, at + k)); v.redraw(); } },
      svg('clipPath', { id: 'trail-ridge-in' }, svg('path', { d: line + 'Z' })), svg('path', { d: line + 'Z', class: 'wash', transform: 'translate(3 2)' }), svg('g', { 'clip-path': 'url(#trail-ridge-in)' }, pl(shade, .7)), pl(line, 1.5), svg('path', { d: `M0 ${base + .5}H${W}`, class: 'base' }),
      svg('g', { class: 'flag' }, pl(`M${fx.toFixed(1)} ${fy.toFixed(1)}V${(fy - 26).toFixed(1)}`, 1.4), svg('path', { d: `M${fx.toFixed(1)} ${(fy - 26).toFixed(1)}l${left ? -17 : 17} 5.500l${left ? 17 : -17} 5.500Z`, class: 'cloth' })),
      all.map((x, i) => (x.m === 1 || i === 0 || (x.m === 7 && all.length < 30)) && svg('g', { key: x.key, class: 'tick' }, svg('path', { d: `M${X(i).toFixed(1)} ${base + 1}v4` }), svg('text', { x: X(i).toFixed(1), y: H - 6, 'text-anchor': i === 0 ? 'start' : 'middle' }, x.m === 1 || i === 0 ? x.y + (x.m === 1 ? '' : '.' + x.m) : x.m + ' 月')))));
}

/** 聊天室抽屜上的一句話 */
function brief(app) { const list = stepsOf(app.store), n = mineMissing(app, list).length; return n ? '有 ' + n + ' 步還沒有你的腳印' : list.length ? '最近一次是' + time.date(msOf(dateOf(list[0]))) : ''; }
export default {
  async open(app, item) { await css(import.meta.url, './trail.css'); open(app); const x = item && app.store.get(item); if (x) openStep(app, x.kind === 'print' ? x.parent : x.id); },
  brief
};

// 行程：一天一天排下來，像一張鐵路的路線圖。左邊是幾點，中間的線是怎麼過去的，寬的淡色帶子是待在那裡的時間。
import { h, svg, icon, btn, iconBtn, field, input, area, chips, avatars, avatar, pic, copy, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { blobURL } from '../../social/media.mjs';
import { marks, myMark } from '../store.mjs';
import { KINDS, WAYS, kindOf, wayOf, MOST_DAYS, dated, dayCount, dayMs, todayOf, datesText, mins, clockOf, lasts, stopsOf, onDay, dayOf, putDay, photosOf, commit, toss, form, openMap, openRoute, placeQuery, webURL, visit, everyMinute, callName, call } from './common.mjs';
import { colors } from './art.mjs';
import { route } from './route.mjs';
import { addPhotos, viewPhoto } from './photos.mjs';

// ---------- 時間怎麼算 ----------
/** 一天裡每一站：{ x, at 幾點（分）, guess 推出來的, late 會晚到幾分, stale 交通是照舊的上一站寫的 } */
export function timeline(list) {
  let t = null; return list.map((x, i) => {
    const prev = list[i - 1], go = x.data.go || null, own = mins(x.data.at), stale = !!(go && prev && go.prev && go.prev !== prev.id), leave = prev && t != null && prev.data.dur ? t + prev.data.dur : null, reach = leave != null && go?.min && !stale ? leave + go.min : null;
    const at = own ?? reach; const o = { x, prev, go, stale, at, guess: own == null && at != null, late: own != null && reach != null && reach > own ? reach - own : 0, idle: own != null && reach != null ? own - reach : 0 }; t = at; return o;
  });
}
const wall = (now) => { const d = new Date(now); return d.getHours() * 60 + d.getMinutes(); };
/** 旅途中的下一站。有人按過「到了」就從那之後算；沒人按就看時間 */
export function nextUp(app, t, now) {
  const d = todayOf(t, now); if (!d) return null; const list = timeline(onDay(app.store, t, d)), m = wall(now); let i = 0;
  list.forEach((o, k) => { if (marks(o.x, 'been').length) i = k + 1; });
  while (i < list.length - 1 && list[i + 1].at != null && list[i + 1].at <= m) i++;   // 下一個都該到了，前面那個就算過去了
  if (!list[i] || (i === list.length - 1 && list[i].at != null && m > list[i].at + (list[i].x.data.dur || 60) + 90)) return null;
  return { d, i, n: list.length, stop: list[i].x, at: list[i].at, guess: list[i].guess, wait: list[i].at == null ? null : list[i].at - m, go: list[i].stale ? null : list[i].go, prev: list[i].prev };
}

// ---------- 分頁 ----------
export function planTab(ctx, t) {
  const { app, s, v, ui } = ctx, now = s.now(), n = dayCount(t), today = todayOf(t, now), all = stopsOf(s, t), extra = all.filter((x) => x.data.d > n), days = Array.from({ length: n }, (_, i) => i + 1);
  if (!ui.drag) { v.on(ui.drag = dragOn(ctx)); everyMinute(v, () => ui.tab === 'plan' && v.redraw()); }
  ui.spy = () => spy(ctx);
  return [
    n > 1 ? h('nav.trip-days', { key: 'days', 'aria-label': '跳到哪一天' }, h('div.rail', days.map((d) => { const at = dayMs(t, d), has = all.some((x) => x.data.d === d); return h('button', { key: d, data: { chip: d }, class: [d === today && 'today', !has && 'bare'], onclick: () => jump(ctx, d), 'aria-label': at ? time.date(at) + ' ' + time.weekday(at) : '第 ' + d + ' 天' }, h('b', at ? new Date(at).getDate() : d), h('small', at ? time.weekShort(at) : '天')); }))) : null,
    today ? ticket(ctx, t, now, today) : null,
    days.map((d) => (d < today && !ui.open?.has(d) && all.some((x) => x.data.d === d) ? pastDay(ctx, t, d) : dayBlock(ctx, t, d, d === today ? now : null))),
    extra.length ? h('section.trip-day.extra', { key: 'extra' }, h('p.trip-hint', '日期改短了，這幾站還沒有位置。按住拖到上面的日子，或打開它選一天。'), extra.map((x) => stopRow(ctx, t, { x, at: mins(x.data.at) }))) : null,
    n < MOST_DAYS ? h('button.trip-more-day', { key: 'more', onclick: app.run(() => longer(ctx, t)) }, icon('plus', 17), '多排一天') : null
  ];
}
const longer = async (ctx, t) => { const n = dayCount(t); if (dated(t)) await ctx.s.save(t.id, { data: { to: time.dayKey(dayMs(t, n + 1)) } }); else await ctx.s.save(t.id, { data: { n: n + 1 } }); };
/** 捲到哪一天，上面的格子就亮哪一格 */
function spy({ v }) {
  const strip = v.inner.querySelector('.trip-days'); if (!strip) return; const r = strip.getBoundingClientRect(), line = r.bottom + r.height * .8; let on = null;
  for (const n of v.inner.querySelectorAll('.trip-day[data-day]')) if (n.getBoundingClientRect().top <= line) on = n.dataset.day; on = (on && v.body.scrollTop > 40 ? on : (v.inner.querySelector('.trip-day.today') || v.inner.querySelector('.trip-day[data-day]'))?.dataset.day) || on;
  for (const c of strip.querySelectorAll('[data-chip]')) { const hit = c.dataset.chip === on; if (hit !== c.classList.contains('here')) { c.classList.toggle('here', hit); if (hit) { const box = strip.firstChild; const to = c.offsetLeft - (box.clientWidth - c.offsetWidth) / 2; if (Math.abs(box.scrollLeft - to) > c.offsetWidth) box.scrollLeft = to; } } }
}
export function jump({ v }, d) {
  const n = v.inner.querySelector('.trip-day[data-day="' + d + '"]'); if (!n) return; const k = v.body.getBoundingClientRect(), z = k.height / v.body.offsetHeight || 1, bar = (v.inner.querySelector('.trip-days')?.offsetHeight || 0) + (v.inner.querySelector('.trip-tabs')?.offsetHeight || 0);
  v.body.scrollTo({ top: v.body.scrollTop + (n.getBoundingClientRect().top - k.top) / z - bar - 4, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/** 旅途中，走過的日子折成一行 */
function pastDay(ctx, t, d) {
  const { s, ui } = ctx, at = dayMs(t, d), page = dayOf(s, t, d), n = onDay(s, t, d).length, open = () => { (ui.open ||= new Set()).add(d); ctx.v.redraw(); };
  return h('section.trip-day.past', { key: 'd' + d, data: { day: d, fold: '' } }, h('button', { data: { top: '' }, 'aria-expanded': 'false', onclick: open }, h('span.no', String(at ? new Date(at).getDate() : d)), h('b.so-clip', { 'data-no-hans': page?.title ? '' : undefined }, page?.title || (at ? time.weekday(at) : '第 ' + d + ' 天')), h('small', n + ' 站'), icon('chevron-down', 18)));
}
function dayBlock(ctx, t, d, now) {
  const { app, s } = ctx, list = timeline(onDay(s, t, d)), at = dayMs(t, d), page = dayOf(s, t, d), date = at && new Date(at), timed = list.filter((o) => mins(o.x.data.at) != null), mess = timed.some((o, i) => i && mins(o.x.data.at) < mins(timed[i - 1].x.data.at));
  const small = at ? [page?.title && time.weekday(at), '第 ' + d + ' 天'].filter(Boolean).join('，') : page?.title ? '第 ' + d + ' 天' : null, head = page?.title || (at ? time.weekday(at) : '第 ' + d + ' 天'), next = now != null && nextUp(app, t, now)?.stop.id;
  return h('section.trip-day', { key: 'd' + d, data: { day: d }, class: now != null && 'today' },
    h('header.trip-dh', { data: { top: '' } }, h('span.no', { 'aria-hidden': 'true' }, at ? date.getDate() : d), h('button.nm', { onclick: () => nameDay(ctx, t, d), 'aria-label': (at ? time.date(at) + '，' : '') + head + '，改這天的名字' }, h('b.so-clip', { 'data-no-hans': page?.title ? '' : undefined }, head), small && h('small', small)), at && (d === 1 || date.getDate() === 1) ? h('span.mo', { 'aria-hidden': 'true' }, date.getMonth() + 1 + ' 月') : null,
      list.length > 1 ? iconBtn('route', '看這天的路線', () => dayMap(ctx, d)) : null),
    mess ? h('p.trip-mess', { key: 'mess' }, '時間和順序對不上', h('button', { onclick: app.run(() => byTime(ctx, t, d)) }, '照時間排好')) : null,
    list.map((o, i) => [i ? leg(ctx, t, o) : null, stopRow(ctx, t, o, o.x.id === next)]),
    adder(ctx, t, d, list), hint(ctx, d, list));
}
/** 一站 */
function stopRow(ctx, t, o, next) {
  const { app, s } = ctx, x = o.x, been = marks(x, 'been'), mine = !!myMark(x, 'been'), k = kindOf(x.data.kind), photos = photosOf(s, t).filter((p) => p.data.stop === x.id), sub = [x.data.dur && '待 ' + lasts(x.data.dur), x.body ? x.body.split('\n')[0] : x.data.addr].filter(Boolean);
  return h('button.trip-stop', { key: x.id, data: { stop: x.id }, class: [been.length && 'been', x.data.kind === 'stay' && 'stay', next && 'next', x.busy && x.fresh && 'fresh'], onclick: () => openStop(ctx, x.id), onkeydown: (e) => { if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); step(ctx, x.id, e.key === 'ArrowUp' ? -1 : 1); } } },
    h('time', { class: o.guess && 'guess' }, o.at != null ? [o.guess && h('i', '約'), clockOf(o.at)] : null), h('span.mk', { class: mine && 'on' }, icon(k[2], 15)),
    h('span.x', h('b', { 'data-no-hans': '' }, x.title || '沒有名字'), sub.length ? h('small', sub.map((q) => h('span.so-clip', q))) : null),
    photos.length ? h('span.th', photos.slice(0, ctx.wide() ? 4 : been.length ? 1 : 2).map((p) => pic(() => blobURL(p.data.blob), { key: p.data.blob }))) : null,
    been.length ? h('span.av', avatars(been.map((m) => app.room.person(m.p)), 28, 3)) : null);
}
/** 兩站中間：怎麼過去、多久 */
function leg(ctx, t, o) {
  const go = o.go, w = go && wayOf(go.by);
  if (!go) return h('button.trip-leg.none', { key: 'g' + o.x.id, 'aria-label': '加交通或插一站', onclick: (e) => ctx.app.stage.menu(e.currentTarget.querySelector('.plus'), [{ icon: 'route', label: '怎麼過去', run: () => editLeg(ctx, o.x, o.prev) }, { icon: 'map-pin', label: '在這裡插一站', run: () => editStop(ctx, null, { d: o.x.data.d, after: o.prev.id }) }]) }, h('span.ln'), h('span.plus', icon('plus', 13)));
  const txt = o.stale ? ['上一站換了，交通再查一次'] : [go.no || w[1], go.at && go.at + ' 開', go.min && lasts(go.min)].filter(Boolean);
  return h('button.trip-leg', { key: 'g' + o.x.id, class: ['by-' + w[0], o.stale && 'stale'], onclick: () => editLeg(ctx, o.x, o.prev), 'aria-label': w[1] + '，' + txt.join('，') }, h('span.ln', o.stale ? null : track(w[0])), h('span.lb', icon(w[2], 16), txt.map((q, i) => h('span', { class: !i && 'so-clip' }, q)), o.late ? h('em', '會晚到 ' + lasts(o.late)) : null));
}
/** 直的線：走路是點、火車是黑白格、地鐵是實線、巴士是長虛線、開車是雙線、飛機是細虛線、船是波浪 */
function track(by) {
  const P = (d, o) => svg('path', { d, fill: 'none', stroke: 'currentColor', ...o }), V = 'M10 0V96';
  const k = { walk: () => P(V, { 'stroke-width': 3.4, 'stroke-dasharray': '.1 8', 'stroke-linecap': 'round' }), train: () => [P('M7 0V96M13 0V96', { 'stroke-width': 1.4 }), P(V, { 'stroke-width': 6, 'stroke-dasharray': '7 7' })], metro: () => P(V, { 'stroke-width': 5, class: 'pop' }), bus: () => P(V, { 'stroke-width': 3, 'stroke-dasharray': '11 5' }), car: () => P('M7.500 0V96M12.500 0V96', { 'stroke-width': 1.8 }), bike: () => P(V, { 'stroke-width': 2.4, 'stroke-dasharray': '8 4 1.500 4' }), plane: () => P(V, { 'stroke-width': 1.6, 'stroke-dasharray': '4 5' }), boat: () => P('M10 0q5 4 0 8t0 8 0 8 0 8 0 8 0 8 0 8 0 8 0 8 0 8 0 8 0 8', { 'stroke-width': 2 }) }[by] || (() => P(V, { 'stroke-width': 2 }));
  return svg('svg', { viewBox: '0 0 20 96', width: 20, height: 96, 'data-so': '', 'aria-hidden': 'true' }, k());
}
/** 「9:30 清水寺」「0930 清水寺」→ 時間和名字；貼地圖連結也收 */
export function parseStop(text) {
  let s = String(text || '').replace(/\s+/g, ' ').trim(), url = '', at = ''; const u = /https?:\/\/\S+/.exec(s);
  if (u) { url = webURL(u[0]); s = s.replace(u[0], '').trim(); if (!s && url) { const p = /\/place\/([^/@?]+)/.exec(url); try { s = p ? decodeURIComponent(p[1].replace(/\+/g, ' ')) : new URL(url).hostname.replace(/^www\./, ''); } catch { s = '地圖上的地方'; } } }
  const m = /^([01]?\d|2[0-3])[:：]([0-5]\d)\s*(.+)$/.exec(s) || /^([01]\d|2[0-3])([0-5]\d)\s+(.+)$/.exec(s); if (m) { at = m[1].padStart(2, '0') + ':' + m[2]; s = m[3]; }
  return { title: s.slice(0, 120), at, url };
}
/** 每一天最後那一行：直接打字加一站，按 Enter 可以接著打下一站 */
function adder(ctx, t, d, list) {
  const first = Array.from({ length: dayCount(t) }, (_, i) => i + 1).find((k) => !onDay(ctx.s, t, k).length);   // 例子只寫在第一個空的日子
  const { app, s } = ctx, add = async (el) => {
    const p = parseStop(el.value); if (!p.title) { el.focus(); return; } const typed = el.value; el.value = ''; el.dispatchEvent(new Event('input'));
    const day = onDay(s, t, d), m = mins(p.at); let i = day.length; if (m != null) { const k = day.findIndex((x) => mins(x.data.at) != null && mins(x.data.at) > m); if (k >= 0) i = k; }   // 有寫時間就插在對的位置
    try { await s.add('stop', { parent: t.id, title: p.title, pos: s.between(day[i - 1], day[i]), data: { d, at: p.at || null, url: p.url || null, kind: guessKind(p.title) } }); } catch (e) { if (el.isConnected && !el.value) { el.value = typed; el.dispatchEvent(new Event('input')); } app.stage.fail(e); }
  };
  return h('div.trip-add', { key: 'add', class: list.length && 'on' }, h('span.ln'), h('input', { key: 'in' + d, placeholder: list.length ? '再加一站' : d === first ? '加一站，例如 9:30 清水寺' : '加一站', 'aria-label': '第 ' + d + ' 天，加一站', maxlength: 300, enterkeyhint: 'done', autocomplete: 'off', oninput: (e) => e.currentTarget.parentNode.classList.toggle('typing', !!e.currentTarget.value.trim()), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(e.currentTarget); } } }), iconBtn('plus', '加進第 ' + d + ' 天', (e) => add(e.currentTarget.parentNode.querySelector('input'))));
}
export const guessKind = (s) => { for (const [k, re] of [['stay', /飯店|旅館|民宿|酒店|旅店|Hotel|Inn|入住|退房|check/i], ['move', /車站|機場|港口|碼頭|轉運|集合|Station|Airport/i], ['cafe', /咖啡|喫茶|茶館|茶屋|Cafe|Coffee|酒吧|甜點/i], ['eat', /拉麵|餐廳|食堂|早餐|午餐|晚餐|宵夜|夜市|小吃|燒肉|壽司|火鍋|料理|麵|飯店|鍋|便當|豆腐|丼|咖哩|粥|餅|海鮮|牛排|烤肉|湯包|小籠包|居酒屋/], ['shop', /市場|商店|百貨|商場|書店|老街|買|Outlet/i], ['show', /演唱會|展|劇場|電影|美術館|博物館|表演/], ['nature', /山|海|湖|瀑布|步道|公園|溪|森林|溫泉|沙灘|島/]]) if (re.test(s)) return k; return 'see'; };
function hint(ctx, d, list) {
  if (list.length < 2 || prefs.peek('travel:held') || ctx.ui.hinted && ctx.ui.hinted !== d) return null; ctx.ui.hinted = d;
  return h('p.trip-hint', { key: 'hint' }, '按住一站可以拖去別的時間或別天。', h('button', { onclick: () => { prefs.set('travel:held', 1); ctx.v.redraw(); } }, '知道了'));
}

// ---------- 今天 ----------
function ticket(ctx, t, now, d) {
  const { app, s } = ctx, n = nextUp(app, t, now), day = onDay(s, t, d);
  if (!n) {
    const next = d < dayCount(t) ? timeline(onDay(s, t, d + 1))[0] : null;
    if (!day.length) return h('div.trip-ticket.plain', { key: 'ticket' }, h('div.a', h('small', '今天'), h('b', '沒有排行程')), next && h('div.b', h('small', '明天'), next.at != null && h('time', clockOf(next.at)), h('span.so-clip', next.x.title)));
    return h('div.trip-ticket.plain', { key: 'ticket' }, h('div.a', h('small', '今天'), h('b', '走完了'), h('div.do', h('button', { onclick: () => { ctx.ui.page = d; ctx.go('book'); } }, icon('pen', 17), '寫今天的一句話'))), next && h('div.b', h('small', '明天'), next.at != null && h('time', clockOf(next.at)), h('span.so-clip2', next.x.title)));
  }
  const x = n.stop, long = Math.abs(n.wait) > 60, wait = n.wait == null ? null : n.wait > 0 ? ['還有', long ? h('br') : ' ', lasts(n.wait)] : n.wait > -20 ? '就是現在' : ['晚了', long ? h('br') : ' ', lasts(-n.wait)];   // 超過一小時的字比較長，自己斷在對的地方
  return h('div.trip-ticket', { key: 'ticket' }, h('div.a', { key: x.id }, h('small', n.i ? '下一站' : '第一站'), h('button.to', { onclick: () => openStop(ctx, x.id) }, h('b.so-clip2', { 'data-no-hans': '' }, x.title)), n.go || x.data.addr ? h('p.so-clip', n.go ? [wayOf(n.go.by)[1] + (n.go.no ? ' ' + n.go.no : ''), n.go.at && n.go.at + ' 開', n.go.min && '要 ' + lasts(n.go.min), n.go.seat && '座位 ' + n.go.seat].filter(Boolean).join('，') : x.data.addr) : null,
    h('div.do', h('button.main', { onclick: app.run(() => arrive(ctx, x)) }, icon('check', 17), '到了'), h('button', { onclick: () => openMap(app, placeQuery(t, x)) }, icon('map', 17), '地圖'))),
  h('div.b', h('small', n.i + 1 + ' / ' + n.n), n.at != null ? h('time', clockOf(n.at)) : h('span', '不趕時間'), wait && h('span', { class: n.wait < -20 && 'late' }, wait)));
}
async function arrive(ctx, x) { const on = !!myMark(x, 'been'); await ctx.s.mark(x.id, 'been', on ? null : true); if (!on) ctx.app.toast('到了「' + x.title + '」', { action: { label: '復原', run: () => ctx.s.mark(x.id, 'been', null).catch((e) => ctx.app.stage.fail(e)) } }); }

// ---------- 換位置 ----------
const dragOn = (ctx) => { let stop = () => {}, dead = false; import('./drag.mjs').then((m) => { if (!dead) stop = m.dragging(ctx.v, ctx.v.inner, (id, d, after) => { prefs.set('travel:held', 1); const folded = !after && ctx.v.inner.querySelector('.trip-day[data-day="' + d + '"][data-fold]'); moveStop(ctx, id, d, folded ? onDay(ctx.s, ctx.trip, d).at(-1)?.id || null : after); }); }); return () => { dead = true; stop(); }; };
/** 放到第 d 天、after 那一站後面（null＝最前面） */
export async function moveStop(ctx, id, d, after, quiet) {
  const { s, app } = ctx, t = ctx.trip, x = s.get(id); if (!x || !t || after === id) return; const day = onDay(s, t, d).filter((y) => y.id !== id), i = after ? day.findIndex((y) => y.id === after) : -1, a = day[i] || null, b = day[i + 1] || null, was = { d: x.data.d ?? null, pos: x.pos };
  if (was.d === d && (!a || a.pos < x.pos) && (!b || b.pos > x.pos)) return;
  try {
    let pos = s.between(a, b);
    if (a && b && !(pos > a.pos && pos < b.pos)) { await Promise.all(day.slice(0, i + 1).map((y, k) => s.save(y.id, { pos: day[0].pos - (i + 1 - k) * 1024 }, { force: true }))); pos = s.between(s.get(a.id), s.get(b.id)); }   // 中間擠不下了，前面的整排往前挪
    await s.save(id, { pos, data: { d } }, { force: true });
    if (was.d !== d && !quiet) app.toast(was.d ? '移到' + dayName(t, d) : '排進' + dayName(t, d), { action: { label: '復原', run: () => s.save(id, { pos: was.pos, data: { d: was.d } }, { force: true }).catch((e) => app.stage.fail(e)) } });
  } catch (e) { app.stage.fail(e); }
}
export const dayName = (t, d) => { const m = dayMs(t, d); return m ? ' ' + time.date(m) : '第 ' + d + ' 天'; };
function step(ctx, id, by) {
  const { s } = ctx, t = ctx.trip, x = s.get(id), d = x.data.d, day = onDay(s, t, d), i = day.findIndex((y) => y.id === id), j = i + by; let to;
  if (j < 0) { if (d <= 1) return; to = moveStop(ctx, id, d - 1, onDay(s, t, d - 1).at(-1)?.id || null); } else if (j >= day.length) { if (d >= dayCount(t)) return; to = moveStop(ctx, id, d + 1, null); } else to = moveStop(ctx, id, d, by < 0 ? day[j - 1]?.id || null : day[j].id);
  to.then(() => { ctx.v.redraw.now(); ctx.v.inner.querySelector('[data-stop="' + id + '"]')?.focus(); });
}
/** 有寫時間的照時間排；沒寫的跟著前一站走 */
async function byTime(ctx, t, d) {
  const { s } = ctx, day = onDay(s, t, d), groups = []; for (const x of day) if (mins(x.data.at) != null || !groups.length) groups.push([x]); else groups.at(-1).push(x);
  const sorted = groups.map((g, i) => ({ g, i, m: mins(g[0].data.at) ?? -1 })).sort((a, b) => a.m - b.m || a.i - b.i).flatMap((o) => o.g), pos = day.map((x) => x.pos);
  await Promise.all(sorted.map((x, i) => (x.pos === pos[i] ? null : s.save(x.id, { pos: pos[i] }, { force: true }))));
}
async function nameDay(ctx, t, d) {
  const page = dayOf(ctx.s, t, d), r = await ctx.app.stage.ask({ title: (dayMs(t, d) ? time.date(dayMs(t, d)) : '第 ' + d + ' 天') + '的名字', value: page?.title || '', placeholder: '東山一帶', max: 24 }); if (r == null || r === (page?.title || '')) return;
  try { await putDay(ctx.s, t, d, { title: r }); } catch (e) { ctx.app.stage.fail(e); }
}

// ---------- 一站：看 ----------
export function openStop(ctx, id) {
  const { app, s } = ctx, get = () => s.get(id), t = () => ctx.trip; if (!get()) return null;
  const l = app.stage.sheet({
    title: get().title || '這一站',
    right: [iconBtn('pencil', '修改', () => { l.close(); editStop(ctx, get()); }), iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, stopMenu(ctx, get(), l)))],
    body: (l) => {
      const x = get(), T = t(); if (!x || !T) return h('p.so-lead', '這一站剛剛被刪掉了。'); l.title(x.title || '沒有名字'); const d = x.data.d, day = d ? onDay(s, T, d) : [], i = day.findIndex((y) => y.id === id), o = d ? timeline(day)[i] : null, been = marks(x, 'been'), like = marks(x, 'like'), photos = photosOf(s, T).filter((p) => p.data.stop === id), url = webURL(x.data.url || ''), k = kindOf(x.data.kind), who = app.room.person(x.author);
      return h('div.trip-look', 
        h('div.top', h('span.mk', icon(k[2], 22)), h('div', d ? [o?.at != null && h('time', clockOf(o.at)), h('p', [dayMs(T, d) ? time.date(dayMs(T, d)) + ' ' + time.weekday(dayMs(T, d)) : '第 ' + d + ' 天', x.data.dur && '待 ' + lasts(x.data.dur)].filter(Boolean).join('，'))] : h('p', callName(app, x.author), ' 想去'))),
        o?.go && o.prev && h('button.go', { onclick: () => { l.close(); editLeg(ctx, x, o.prev); } }, icon(wayOf(o.go.by)[2], 18), h('span', h('b', '從「' + o.prev.title + '」' + (o.stale ? '過來，交通要重查' : wayOf(o.go.by)[1] + (o.go.min ? ' ' + lasts(o.go.min) : ''))), !o.stale && (o.go.no || o.go.at || o.go.seat) && h('small', [o.go.no, o.go.at && o.go.at + ' 開', o.go.seat && '座位 ' + o.go.seat].filter(Boolean).join('，')))),
        x.data.addr && h('button.line', { onclick: async () => { if (await copy(x.data.addr)) app.toast('地址複製好了'); } }, icon('map-pin', 18), h('span', { 'data-no-hans': '' }, x.data.addr), icon('copy', 16)),
        url && h('button.line', { onclick: () => visit(url) }, icon('link', 18), h('span.so-clip', new URL(url).hostname.replace(/^www\./, '')), icon('external-link', 16)),
        x.body && h('p.note', { 'data-no-hans': '' }, x.body),
        h('div.pics', { role: 'list' }, photos.map((p) => pic(() => blobURL(p.data.blob), { key: p.id, onclick: () => viewPhoto(ctx, p.id, photos.map((q) => q.id)), alt: p.title || x.title })), h('button.plus', { onclick: app.run(() => addPhotos(ctx, { stop: id, d })) }, icon('image-plus', 20), h('span', photos.length ? '再放' : '放照片'))),
        d ? been.length ? h('p.who', avatars(been.map((m) => app.room.person(m.p)), 28), h('span', been.map((m) => call(app, m.p)).join('、') + ' 到過')) : null : h('p.who', like.length ? avatars(like.map((m) => app.room.person(m.p)), 28) : avatar(who, 28), h('span', like.length ? like.map((m) => call(app, m.p)).join('、') + ' 也想去' : callName(app, x.author))));
    },
    foot: () => []
  });
  const feet = () => { const x = get(), T = t(); if (!x || !T) { l.foot(); return; } l.foot(x.data.d ? btn(myMark(x, 'been') ? '還沒到' : '到了', app.run(() => s.mark(id, 'been', myMark(x, 'been') ? null : true)), { icon: myMark(x, 'been') ? 'undo' : 'check' }) : btn(myMark(x, 'like') ? '不想去了' : '我也想去', app.run(() => s.mark(id, 'like', myMark(x, 'like') ? null : true)), { icon: 'hand' }), x.data.d ? btn('用地圖打開', () => openMap(app, placeQuery(T, x)), { kind: 'main', icon: 'map' }) : btn('排進行程', app.run(async () => { if (await toDay(ctx, x)) l.close(); }), { kind: 'main', icon: 'calendar-plus' })); };
  feet(); const off = s.on(() => { l.redraw(); feet(); }); l.done.then(off); return l;
}
const stopMenu = (ctx, x, l) => { const { app, s } = ctx, t = ctx.trip; if (!x || !t) return []; const day = x.data.d ? onDay(s, t, x.data.d) : [], i = day.findIndex((y) => y.id === x.id); return [
  x.data.d && { icon: 'calendar', label: '移到別天', run: () => toDay(ctx, x) }, x.data.d && i > 0 && { icon: 'chevron-up', label: '往前一站', run: () => step(ctx, x.id, -1) }, x.data.d && i < day.length - 1 && { icon: 'chevron-down', label: '往後一站', run: () => step(ctx, x.id, 1) },
  !x.data.d && { icon: 'map', label: '用地圖打開', run: () => openMap(app, placeQuery(t, x)) }, x.data.d && { icon: 'undo', label: '先不排，放回想去', run: () => s.save(x.id, { data: { d: null, at: null, go: null } }, { force: true }).then(() => { l.close(); app.toast('放回「想去」了'); }).catch((e) => app.stage.fail(e)) },
  { icon: 'send', label: '發到聊天', run: () => app.share(x).catch((e) => app.stage.fail(e)) }, { icon: 'trash', label: '刪掉這一站', bad: true, run: () => { l.close(); toss(app, x); } }].filter(Boolean); };
/** 選一天放進去 */
export async function toDay(ctx, x) {
  const { app, s } = ctx, t = ctx.trip, n = dayCount(t), r = await app.stage.choose({ title: '放在哪一天', value: x.data.d ? String(x.data.d) : undefined, items: Array.from({ length: n }, (_, i) => { const d = i + 1, at = dayMs(t, d), page = dayOf(s, t, d), k = onDay(s, t, d).length; return { id: String(d), title: (at ? time.date(at) + ' ' + time.weekday(at) : '第 ' + d + ' 天') + (page?.title ? '，' + page.title : ''), sub: k ? k + ' 站' : '還空著' }; }) });
  if (!r || +r === x.data.d) return false; await moveStop(ctx, x.id, +r, onDay(s, t, +r).at(-1)?.id || null); return true;
}

// ---------- 一站：改 ----------
const DUR = [[null, '不一定'], [30, '30 分'], [60, '1 小時'], [90, '1.5 小時'], [120, '2 小時'], [180, '3 小時'], [240, '半天']];
export function editStop(ctx, x, { d, after } = {}) {
  const { app, s } = ctx, t = ctx.trip, D = x?.data || { d }, base = { title: x?.title || '', at: D.at || '', dur: D.dur || null, kind: D.kind || null, addr: D.addr || '', url: D.url || '', body: x?.body || '', d: D.d ?? null };
  return form(app, {
    key: 'stop:' + (x?.id || 'new:' + t.id), title: x ? '改這一站' : '新的一站', base, focus: !x,
    fields: (f, l, set) => [
      field('去哪裡', input({ value: f.title, max: 120, placeholder: '清水寺', oninput: (v) => set({ title: v }) })),
      h('div.so-fld', { key: 'when' }, h('div.trip-two', h('label', h('span', '幾點到'), input({ type: 'time', value: f.at, label: '幾點到', onchange: (v) => set({ at: v }) })), h('label', h('span', '哪一天'), h('select.so-sel', { value: String(f.d ?? ''), 'aria-label': '哪一天', onchange: (e) => set({ d: +e.currentTarget.value || null }) }, h('option', { value: '' }, '還沒排'), Array.from({ length: Math.max(dayCount(t), f.d || 0) }, (_, i) => h('option', { value: String(i + 1) }, dayMs(t, i + 1) ? time.date(dayMs(t, i + 1)) + '（' + time.weekShort(dayMs(t, i + 1)) + '）' : '第 ' + (i + 1) + ' 天')))))),
      h('div.so-fld', { key: 'dur' }, h('div.lb', h('span', '待多久')), chips(DUR.some(([n]) => n === f.dur) ? DUR : [...DUR, [f.dur, lasts(f.dur)]], f.dur, (v) => set({ dur: v }, true), { label: '待多久' })),
      h('div.so-fld', { key: 'kind' }, h('div.lb', h('span', '去做什麼')), chips(KINDS.map(([k, label, g]) => [k, label, g]), f.kind, (v) => set({ kind: v }, true), { off: true, label: '去做什麼' })),
      field('地址', input({ value: f.addr, max: 200, placeholder: '不填就用名字找', raw: true, oninput: (v) => set({ addr: v }) })),
      field('連結', input({ value: f.url, max: 500, type: 'url', mode: 'url', placeholder: '官網、訂位、地圖', raw: true, oninput: (v) => set({ url: v }) })),
      field('備註', area({ value: f.body, max: 2000, placeholder: '要預約、帶什麼、點哪一道', oninput: (v) => set({ body: v }) }))
    ],
    save: async (f) => {
      const title = f.title.replace(/\s+/g, ' ').trim(); if (!title) throw new Error('寫一下要去哪裡。'); if (f.url.trim() && !webURL(f.url.trim())) throw new Error('這個連結打不開，看看是不是少貼了一段。');
      const next = { ...f, title, addr: f.addr.trim(), url: f.url.trim() ? webURL(f.url.trim()) : '', body: f.body.trim(), kind: f.kind || (x ? null : guessKind(title)) };
      if (!x) { const day = f.d ? onDay(s, t, f.d) : [], i = after ? day.findIndex((y) => y.id === after) : day.length - 1; const { title: a, body, ...data } = next; await s.add('stop', { parent: t.id, title: a, body, pos: f.d ? s.between(day[i], day[i + 1]) : s.after(s.list('stop')), data }); return true; }
      const move = next.d !== base.d; delete next.d; const { d: _, ...old } = base; if (!await commit(app, x.id, old, next, { title: '名字', at: '幾點到', dur: '待多久', addr: '地址', url: '連結', body: '備註', kind: '去做什麼' })) return false;
      if (move) { if (f.d) await moveStop(ctx, x.id, f.d, onDay(s, t, f.d).at(-1)?.id || null); else await s.save(x.id, { data: { d: null, go: null } }, { force: true }); } return true;
    }
  });
}
/** 從上一站怎麼過來 */
function editLeg(ctx, x, prev) {
  const { app, s } = ctx, t = ctx.trip, g = x.data.go || {}, base = { by: g.by || 'walk', min: g.min || null, no: g.no || '', at: g.at || '', seat: g.seat || '' }, long = (by) => ['train', 'plane', 'boat', 'bus'].includes(by);
  const l = form(app, {
    key: 'go:' + x.id, title: '怎麼去「' + x.title + '」', base, ok: '儲存',
    fields: (f, _, set) => [
      h('p.trip-from', { key: 'from' }, '從「' + prev.title + '」出發'),
      h('div.trip-ways', { key: 'by', role: 'radiogroup', 'aria-label': '交通工具' }, WAYS.map(([k, label, gl]) => h('button', { key: k, role: 'radio', 'aria-checked': f.by === k, onclick: () => set({ by: k }, true) }, icon(gl, 22), h('span', label)))),
      h('div.so-fld', { key: 'min' }, h('div.lb', h('span', '要多久')), h('div.trip-min', input({ value: f.min || '', mode: 'numeric', max: 4, label: '幾分鐘', placeholder: '15', oninput: (v) => { set({ min: Math.min(2880, +v.replace(/\D/g, '')) || null }); } }), h('span', '分鐘')), chips([5, 10, 15, 20, 30, 45, 60, 90].map((n) => [n, n < 60 ? n + ' 分' : lasts(n)]), f.min, (v) => set({ min: v }, true), { label: '常用的時間' })),
      long(f.by) ? h('div.so-fld', { key: 'more' }, h('div.trip-two', h('label', h('span', '班次'), input({ value: f.no, max: 40, placeholder: { plane: 'BR 178', train: '自強 408' }[f.by] || '', label: '班次', raw: true, oninput: (v) => set({ no: v }) })), h('label', h('span', '幾點開'), input({ type: 'time', value: f.at, label: '幾點開', onchange: (v) => set({ at: v }) })))) : null,
      long(f.by) ? field('座位', input({ value: f.seat, max: 40, placeholder: '3 車 12A', raw: true, oninput: (v) => set({ seat: v }) }), { key: 'seat' }) : null,
      btn('在地圖上看怎麼走', () => openRoute(t, [prev, { ...x, data: { ...x.data, go: { by: f.by } } }]), { key: 'map', kind: 'text', icon: 'map' })
    ],
    extra: () => (x.data.go ? [btn(null, app.run(async () => { await s.save(x.id, { data: { go: null } }, { force: true }); l.forget(); l.close(); }), { icon: 'trash', kind: 'bad', label: '拿掉交通', class: 'fit' })] : []),
    save: async (f) => { const go = { by: f.by, min: f.min || null, prev: prev.id, ...(long(f.by) ? { no: f.no.trim(), at: f.at, seat: f.seat.trim() } : {}) }; for (const k in go) if (!go[k]) delete go[k]; await commit(app, x.id, { go: x.data.go ?? null }, { go }, { go: '怎麼過去' }); return true; }
  });
  return l;
}

// ---------- 一天的路線 ----------
export function dayMap(ctx, first) {
  const { app, s } = ctx; let d = first;
  return app.page((v) => {
    v.el.classList.add('trip-mapview');
    v.draw(() => {
      const t = ctx.trip; if (!t) return null; const days = Array.from({ length: dayCount(t) }, (_, i) => i + 1).filter((k) => onDay(s, t, k).length > 1), list = onDay(s, t, d), c = colors(t.data.hue), at = dayMs(t, d), page = dayOf(s, t, d);
      v.title(page?.title || (at ? time.date(at) : '第 ' + d + ' 天'), { sub: '路線' });
      v.foot(btn('在地圖上看整天', () => openRoute(t, list), { kind: 'main', icon: 'map', disabled: list.length < 2 }));
      return [
        days.length > 1 ? h('nav.trip-days.plain', { key: 'days' }, h('div.rail', days.map((k) => { const m = dayMs(t, k); return h('button', { key: k, class: k === d && 'here', 'aria-current': k === d ? 'true' : undefined, onclick: () => { d = k; v.redraw(); }, 'aria-label': m ? time.date(m) : '第 ' + k + ' 天' }, h('b', m ? new Date(m).getDate() : k), h('small', m ? time.weekShort(m) : '天')); }))) : null,
        h('figure.trip-map', { key: 'map', style: { '--trip-near': c.near, '--trip-cut': c.cut } }, route(list, t.data.hue, { w: 340, h: Math.max(380, Math.min(620, list.length * 84)), seed: t.id + d, most: 10 }), h('i.fold'), h('i.fold.b')),
        h('p.so-note.trip-mapnote', '照順序畫的示意圖，不是真的距離。' + (list.length > 10 ? '地圖一次最多帶十站，後面的分開看。' : ''))
      ];
    });
  });
}
/** 整份行程變成文字，貼到哪裡都能看 */
export async function copyPlan(app, t) {
  const s = app.store, out = [t.title + '，' + datesText(t)];
  for (let d = 1; d <= dayCount(t); d++) {
    const list = timeline(onDay(s, t, d)), at = dayMs(t, d), page = dayOf(s, t, d); if (!list.length) continue;
    out.push('', (at ? time.date(at) + ' ' + time.weekday(at) : '第 ' + d + ' 天') + (page?.title ? '，' + page.title : ''));
    for (const o of list) { if (o.go && !o.stale) out.push('　' + [wayOf(o.go.by)[1], o.go.no, o.go.min && lasts(o.go.min)].filter(Boolean).join(' ')); out.push([o.at != null && clockOf(o.at), o.x.title].filter(Boolean).join(' ') + (o.x.data.dur ? '（' + lasts(o.x.data.dur) + '）' : '')); if (o.x.data.addr) out.push('　' + o.x.data.addr); }
  }
  app.toast(await copy(out.join('\n')) ? '整份行程複製好了' : '沒有複製成功，再點一次。');
}

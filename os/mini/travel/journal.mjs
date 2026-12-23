// 手帳：一天一頁，用那天的站、照片和每個人的一句話排出來。版面先自己挑，不喜歡可以換。
// 頁面固定畫在 320×454，再整張縮放：螢幕上、平板攤開兩頁、存成 1080 的圖，看起來都一樣。
import { h, icon, btn, field, area, chips, name, time } from '../../social/kit.mjs';
import { blobURL, save } from '../../social/media.mjs';
import { snap } from '../../social/snap.mjs';
import { marks, myMark } from '../store.mjs';
import { colors, dice, scene } from './art.mjs';
import { route } from './route.mjs';
import { stamp, postmark, mark, seal, tape } from './paper.mjs';
import { timeline } from './plan.mjs';
import { byShot, viewPhoto, addPhotos } from './photos.mjs';
import { sums, money } from './money.mjs';
import { homeOf, ratesOf } from './cost.mjs';
import { dated, dayCount, dayMs, todayOf, phase, datesText, stopsOf, onDay, dayOf, putDay, photosOf, costsOf, goers, clockOf, lasts, wayOf, form, cn, tall } from './common.mjs';

const W = 320, H = 454;
export const TPLS = [['big', '一張大的'], ['pair', '兩張貼著'], ['grid', '拼貼'], ['route', '路線圖'], ['ticket', '票根'], ['word', '一句話']];
const PAPERS = [['plain', '米白'], ['dots', '點格'], ['rule', '橫線'], ['kraft', '牛皮'], ['dark', '深色']];

/** 一天的材料 */
function facts(ctx, t, d) {
  const { s } = ctx, page = dayOf(s, t, d), stops = onDay(s, t, d), all = photosOf(s, t).filter((p) => p.data.d === d), pics = (page?.data.pics || []).map((id) => all.find((p) => p.id === id)).filter(Boolean), photos = pics.length ? pics : [...all].sort((a, b) => marks(b, 'like').length - marks(a, 'like').length || byShot(a, b)).slice(0, 6);
  const lines = marks(page, 'line').filter((m) => typeof m.v === 'string' && m.v).sort((a, b) => a.at - b.at), tickets = timeline(stops).filter((o) => (o.go && !o.stale && ['train', 'plane', 'boat', 'bus'].includes(o.go.by) && (o.go.no || o.go.at || o.go.min >= 20)) || o.x.data.kind === 'show').slice(0, 3);
  const auto = photos.length > 2 ? 'grid' : photos.length === 2 ? 'pair' : photos.length ? 'big' : tickets.length > 1 ? 'ticket' : stops.length > 1 ? 'route' : 'word', want = page?.data.tpl, fits = { big: photos.length > 0, pair: photos.length > 1, grid: photos.length > 2, route: stops.length > 1, ticket: tickets.length > 0, word: true };
  const at = dayMs(t, d), tpl = want && fits[want] ? want : auto; return { d, at, date: at ? new Date(at) : null, page, title: page?.title || '', stops, all, photos, lines, tickets, tpl, fits, auto, paper: page?.data.paper || { word: 'rule', pair: 'dots', ticket: 'plain' }[tpl] || 'plain' };
}
const no = (f) => (f.date ? f.date.getDate() : f.d);
const when = (f) => (f.date ? cn(f.date.getMonth() + 1) + '月　' + time.weekday(f.at) : '第 ' + f.d + ' 天');
const place = (t) => t.data.dest || t.title;

// ---------- 六種版面 ----------
/** 每個人的一句話 */
const say = (ctx, f, o = {}) => (f.lines.length ? h('div.say', { class: o.class }, f.lines.slice(0, o.most || 4).map((m) => h('p', { key: m.p }, h('q', { 'data-no-hans': '' }, m.v), h('cite', name(ctx.app.room.nameOf(m.p)))))) : null);
const shot = (ctx, p, cls) => h('span.sh', { class: cls, key: p.id, data: { pic: p.id } }, h('img', { alt: p.title || '', ref: (el) => { if (el.dataset.got !== p.data.blob) { el.dataset.got = p.data.blob; el.ready = blobURL(p.data.blob).then((u) => { el.src = u; return el.decode?.().catch(() => {}); }, () => {}); } } }));
const names = (f, n = 5) => f.stops.slice(0, n).map((x) => x.title).join('、');
const DRAW = {
  big: (ctx, t, f, c) => [shot(ctx, f.photos[0], 'full'), h('div.pm', postmark(place(t), f.date ? `${f.date.getMonth() + 1}. ${f.date.getDate()}` : 'no. ' + f.d, '第' + cn(f.d) + '日', c.cut)), h('div.lo', h('span.no', String(no(f))), h('div.hd', h('small', when(f)), h('h4', { 'data-no-hans': '' }, f.title || f.photos[0].title || f.stops[0]?.title || place(t)), f.stops.length > 0 && h('p.at', { 'data-no-hans': '' }, names(f)))), say(ctx, f, { most: 3 })],
  pair: (ctx, t, f, c) => [h('div.vt', h('h4', { 'aria-label': f.title || f.stops[0]?.title || place(t) }, tall([...(f.title || f.stops[0]?.title || place(t))].slice(0, 8).join(''))), h('small', { 'aria-label': when(f) }, tall(when(f)))), h('span.no', String(no(f))), f.photos.slice(0, 2).map((p, i) => h('div.pr', { key: p.id, class: [i ? 'b' : 'a', p.data.h > p.data.w && 'tall'] }, shot(ctx, p), tape(i ? 62 : 74, i ? c.far : c.pop, p.id), p.title && h('small', { 'data-no-hans': '' }, p.title))), h('div.st', stamp(t, f.d, 50)), say(ctx, f, { most: 2 })],
  grid: (ctx, t, f) => [h('div.tp', h('span.no', String(no(f))), h('div.hd', h('small', when(f)), h('h4', { 'data-no-hans': '' }, f.title || f.stops[0]?.title || place(t)))), h('div.ms', { class: 'n' + Math.min(6, f.photos.length) }, f.photos.slice(0, 6).map((p) => shot(ctx, p))), f.stops.length ? h('p.at', { 'data-no-hans': '' }, names(f, 6)) : null, say(ctx, f, { most: 2 })],
  route: (ctx, t, f) => [route(f.stops, t.data.hue, { w: W, h: H - 88 - (f.lines.length ? 28 + Math.min(2, f.lines.length) * 24 : 0), seed: t.id + f.d, size: 13, most: 8 }), h('div.lb', h('span.no', String(no(f))), h('div', h('small', when(f)), h('h4', { 'data-no-hans': '' }, f.title || place(t)))), h('i.fold'), h('i.fold.b'), say(ctx, f, { most: 2 })],
  ticket: (ctx, t, f, c) => [h('div.tp', h('span.no', String(no(f))), h('div.hd', h('small', when(f)), h('h4', { 'data-no-hans': '' }, f.title || place(t)))), h('div.tk', f.tickets.map((o, i) => stub(o, f, i, c))), say(ctx, f, { most: 2 })],
  word: (ctx, t, f, c) => { const [a, ...rest] = f.lines, n = a ? [...a.v].length : 0; return [h('div.tp', h('span.no', String(no(f))), h('small', when(f))), h('div.st', stamp(t, f.d, 54)), a ? h('blockquote', { class: n > 44 ? 's' : n > 22 ? 'm' : 'l' }, h('q', { 'data-no-hans': '' }, a.v), h('cite', name(ctx.app.room.nameOf(a.p)))) : h('blockquote.l', h('q', { 'data-no-hans': '' }, f.title || f.stops[0]?.title || place(t))), rest.length ? say(ctx, { lines: rest }, { most: 2 }) : null, f.stops.length ? h('div.mks', f.stops.slice(0, 4).map((x) => mark(x, c.pop))) : h('div.pm', postmark(place(t), f.date ? `${f.date.getMonth() + 1}. ${f.date.getDate()}` : 'no. ' + f.d, '第' + cn(f.d) + '日', c.near))]; }
};
/** 一張票根：車票、船票或門票 */
function stub(o, f, i, c) {
  const { x, go, prev } = o, ride = go && x.data.kind !== 'show', fill = [c.far, c.sun, c.sky][i % 3], tilt = (dice(x.id)() * 5 - 2.5).toFixed(1);
  return h('div.tkt', { key: x.id, style: { background: fill, transform: 'rotate(' + tilt + 'deg)' } }, h('div.m', ride ? [h('small', wayOf(go.by)[1] + (go.no ? '　' + go.no : '')), h('p', h('b', { 'data-no-hans': '' }, prev.title), icon('arrow-right', 14), h('b', { 'data-no-hans': '' }, x.title))] : [h('small', '入場'), h('p', h('b', { 'data-no-hans': '' }, x.title))]), h('div.s', h('b', ride && go.at ? go.at : o.at != null ? clockOf(o.at) : String(no(f))), h('small', ride ? go.seat || (go.min ? lasts(go.min) : '') : f.date ? `${f.date.getMonth() + 1}.${f.date.getDate()}` : '')));
}
function dayPage(ctx, t, d) { const f = facts(ctx, t, d), c = colors(t.data.hue); return h('article.trip-page', { class: ['t-' + f.tpl, 'p-' + (f.tpl === 'route' ? 'plain' : f.paper)], style: vars(c), 'aria-label': (f.at ? time.date(f.at) : '第 ' + d + ' 天') + '的手帳' }, DRAW[f.tpl](ctx, t, f, c)); }
const vars = (c) => ({ '--sky': c.sky, '--far': c.far, '--mid': c.mid, '--near': c.near, '--pop': c.pop, '--cut': c.cut, '--sun': c.sun });
function coverPage(ctx, t) { const c = colors(t.data.hue), who = goers(ctx.app, t); return h('article.trip-page.t-cover', { style: vars(c), 'aria-label': '封面' }, t.data.photo ? h('span.sh.full', h('img', { alt: '', ref: (el) => { if (el.dataset.got !== t.data.photo) { el.dataset.got = t.data.photo; el.ready = blobURL(t.data.photo).then((u) => { el.src = u; return el.decode?.().catch(() => {}); }, () => {}); } } })) : scene(t.data.art, t.data.hue, { view: [59, 0, 282, 400] }), ctx.slip(t, 'page'), h('p.by', who.slice(0, 4).map((p) => name(ctx.app.room.nameOf(p), { key: p })), who.length > 4 ? h('span', '等 ' + who.length + ' 人') : null)); }
/** 最後一頁照書的版權頁排 */
function lastPage(ctx, t) {
  const { app, s } = ctx, c = colors(t.data.hue), stops = stopsOf(s, t), been = stops.filter((x) => marks(x, 'been').length), home = homeOf(t), z = sums(costsOf(s, t), home, ratesOf(t)), n = dayCount(t), who = goers(app, t), rows = [['書名', t.title], ['作者', who.map((p) => app.room.nameOf(p)).join('、')], ['日期', dated(t) ? datesText(t) : ''], ['走了', n + ' 天'], ['去了', (been.length || stops.length) + ' 個地方'], photosOf(s, t).length ? ['拍了', photosOf(s, t).length + ' 張照片'] : null, z.total ? ['花了', money(z.total, home)] : null, ['印量', who.length + ' 本，不對外發行']].filter((r) => r && r[1]);
  return h('article.trip-page.t-last.p-plain', { style: vars(c), 'aria-label': '最後一頁' }, h('div.box', h('h4', { 'data-no-hans': '' }, t.title), h('dl', rows.map(([k, x]) => [h('dt', { key: k }, k), h('dd', { key: k + 'v', 'data-no-hans': '' }, x)])), seal(place(t), c.pop, c.cut)));
}
const NODE = (ctx, t, k) => (k === 'cover' ? coverPage(ctx, t) : k === 'last' ? lastPage(ctx, t) : dayPage(ctx, t, k));

// ---------- 分頁 ----------
export function bookTab(ctx, t) {
  const { app, s, v, ui } = ctx, n = dayCount(t), today = todayOf(t, s.now()), keys = ['cover', ...Array.from({ length: n }, (_, i) => i + 1), 'last'], wide = ctx.wide(), room = v.body.clientWidth || 390, k = wide ? Math.min(1.25, (room - 56) / (W * 2)) : Math.min(1.3, (room - 48) / W);
  ui.page ??= today || 'cover'; if (!keys.includes(ui.page)) ui.page = 'cover';
  const f = typeof ui.page === 'number' ? facts(ctx, t, ui.page) : null, mine = f && myMark(f.page, 'line'), groups = wide ? pairs(keys) : keys.map((q) => [q]);
  v.foot();
  return [
    h('nav.trip-days.pages', { key: 'nav', 'aria-label': '翻到哪一頁' }, h('div.rail', keys.map((q) => { const at = typeof q === 'number' ? dayMs(t, q) : null; return h('button', { key: q, class: q === ui.page && 'here', 'aria-current': q === ui.page ? 'page' : undefined, 'aria-label': q === 'cover' ? '封面' : q === 'last' ? '最後一頁' : at ? time.date(at) : '第 ' + q + ' 天', onclick: () => turn(ctx, q) }, q === 'cover' ? h('small.w', '封面') : q === 'last' ? h('small.w', '版權頁') : [h('b', at ? new Date(at).getDate() : q), h('small', at ? time.weekShort(at) : '天')]); }))),
    h('div.trip-pager', { key: 'pager' + (wide ? 'w' : ''), class: wide && 'open', ref: (el) => { if (ui.pager === el) return; ui.pager = el; el.addEventListener('scroll', () => settled(ctx, el), { passive: true }); requestAnimationFrame(() => turn(ctx, ui.page, true)); } },
      groups.map((g) => h('div.trip-leaf', { key: g.join('-'), data: { leaf: g.join(' ') }, style: { '--k': k.toFixed(4), '--w': W * k + 'px', '--h': H * k + 'px' }, class: g.length > 1 && 'two' }, g.map((q) => h('div.pg', { key: q, onclick: (e) => tapped(ctx, t, q, e), class: [q === 'cover' && 'hard'] }, near(ui, keys, q) ? NODE(ctx, t, q) : null))))),
    f ? h('div.trip-write', { key: 'w' + ui.page }, h('button.me', { onclick: () => writeLine(ctx, t, ui.page), class: !mine && 'none' }, icon('pen', 18), h('span', mine || '寫一句 ' + (f.at ? time.date(f.at) : '第 ' + f.d + ' 天') + ' 的事')), h('div.tools', tool('dashboard', '版面', () => layout(ctx, t, ui.page)), tool('images', '照片', () => choosePics(ctx, t, ui.page)), tool('download', '存成圖片', app.run(() => saveOne(ctx, t, ui.page)))))
      : h('div.trip-write', { key: 'w' }, h('div.tools', tool('download', '存這一頁', app.run(() => saveOne(ctx, t, ui.page))), tool('images', '整本存下來', app.run(() => saveAll(ctx, t, keys))), ui.page === 'last' && t.state !== 'done' && phase(t, s.now()) === 'over' ? tool('library', '收進書架', () => s.save(t.id, { state: 'done' }).then(() => app.toast('收進書架了')).catch((e) => app.stage.fail(e))) : tool('send', '發到聊天', () => app.share(t).catch((e) => app.stage.fail(e)))))
  ];
}
const tool = (g, label, fn) => h('button', { key: g, onclick: fn }, icon(g, 20), h('span', label));
const pairs = (keys) => { const out = [[keys[0]]]; for (let i = 1; i < keys.length; i += 2) out.push(keys.slice(i, i + 2)); return out; };   // 封面自己一頁，之後左右攤開
const near = (ui, keys, q) => Math.abs(keys.indexOf(q) - keys.indexOf(ui.page)) < 4;   // 前後幾頁先畫好，其他翻到再畫
function turn({ ui, v }, q, now) {
  const el = ui.pager, leaf = el && [...el.children].find((x) => x.dataset.leaf.split(' ').includes(String(q))); if (!leaf) return; const same = ui.page === q; ui.page = q; ui.going = q; clearTimeout(ui.goT); ui.goT = setTimeout(() => { ui.going = null; }, 700);
  el.scrollTo({ left: leaf.offsetLeft - (el.clientWidth - leaf.offsetWidth) / 2, behavior: now || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); if (!same) v.redraw();
}
function settled({ ui, v }, el) {
  clearTimeout(ui.pageT); ui.pageT = setTimeout(() => { if (ui.pager !== el || ui.going != null || !el.isConnected) return; const mid = el.scrollLeft + el.clientWidth / 2, leaf = [...el.children].reduce((a, b) => (Math.abs(b.offsetLeft + b.offsetWidth / 2 - mid) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - mid) ? b : a)), list = leaf.dataset.leaf.split(' '); if (list.includes(String(ui.page))) return; const q = list[0]; ui.page = /^\d+$/.test(q) ? +q : q; v.redraw(); }, 90);
}
function tapped(ctx, t, q, e) {
  const p = e.target.closest?.('[data-pic]'); if (ctx.wide() && ctx.ui.page !== q) { ctx.ui.page = q; ctx.v.redraw(); } if (p) viewPhoto(ctx, p.dataset.pic, facts(ctx, t, q).photos.map((x) => x.id));
}
/** 每個人各自一句，寫在同一頁上 */
export function writeLine(ctx, t, d) {
  const { app, s } = ctx, old = myMark(dayOf(s, t, d), 'line') || ''; let count = [...old].length;
  form(app, { key: 'line:' + t.id + ':' + d, title: (dayMs(t, d) ? time.date(dayMs(t, d)) : '第 ' + d + ' 天') + '的一句話', focus: true, base: { v: old },
    fields: (f, l, set) => field(null, area({ value: f.v, max: 80, rows: 3, label: '一句話', placeholder: '下雨的時候去水路閣，人比較少', oninput: (x) => { set({ v: x }); count = [...x].length; const c = l.body.querySelector('[data-count]'); if (c) c.textContent = count + ' / 80'; } }), { hint: others(ctx, t, d), count: count + ' / 80' }),
    save: async (f) => { const x = await putDay(s, t, d), v = f.v.replace(/\s+/g, ' ').trim().slice(0, 80); await s.mark(x.id, 'line', v || null); } });
}
const others = (ctx, t, d) => { const n = marks(dayOf(ctx.s, t, d), 'line').filter((m) => m.p !== ctx.app.me); return n.length ? n.map((m) => ctx.app.room.nameOf(m.p) + '寫：' + m.v).join('\n') : null; };
function layout(ctx, t, d) {
  const { app, s } = ctx, put = app.run(async (data) => { await putDay(s, t, d, { data }); });
  const l = app.stage.sheet({ title: '這一頁的版面', body: (l) => { const f = facts(ctx, t, d); return [
    h('div.trip-tpls', { role: 'radiogroup', 'aria-label': '版面' }, TPLS.map(([k, label]) => h('button', { key: k, role: 'radio', 'aria-checked': f.tpl === k, disabled: !f.fits[k], onclick: () => put({ tpl: k === f.auto ? null : k }) }, thumb(k), h('span', label)))),
    f.photos.length < 3 && h('p.so-note', { key: 'note' }, f.photos.length ? '再放一兩張照片，就有拼貼可以選。' : '有照片的版面，要先放照片。'),
    h('div.so-fld', { key: 'paper', style: { marginTop: '20px' } }, h('div.lb', h('span', '紙')), chips(PAPERS, f.paper, (k) => put({ paper: k }), { label: '紙' }))]; } });
  const off = s.on(() => l.redraw()); l.done.then(off);
}
/** 版面的小圖：灰塊是照片、線是字 */
const thumb = (k) => h('i.th.' + k, { 'aria-hidden': 'true' }, ({ big: ['a', 'l', 'm'], pair: ['a', 'b', 'l'], grid: ['a', 'b', 'c', 'd', 'l'], route: ['r', 'l'], ticket: ['a', 'b', 'l'], word: ['q', 'l'] }[k]).map((x) => h('u.' + x, { key: x })));
function choosePics(ctx, t, d) {
  const { app, s } = ctx, f0 = facts(ctx, t, d); if (!f0.all.length) { addPhotos(ctx, { d }).catch((e) => app.stage.fail(e)); return; }
  const l = app.stage.sheet({ title: '放哪幾張', body: (l) => { const f = facts(ctx, t, d), on = f.photos.map((p) => p.id); return [h('p.so-lead', { style: { marginBottom: '14px' } }, '照點的順序排，最多六張。'), h('div.trip-choose', [...f.all].sort(byShot).map((p) => { const i = on.indexOf(p.id); return h('button', { key: p.id, 'aria-pressed': i >= 0, 'aria-label': p.title || '照片', onclick: app.run(async () => { const next = i >= 0 ? on.filter((x) => x !== p.id) : [...on, p.id].slice(-6); await putDay(s, t, d, { data: { pics: next.length ? next : null } }); }) }, h('img', { alt: '', ref: (el) => { if (!el.src) blobURL(p.data.blob).then((u) => { el.src = u; }, () => {}); } }), i >= 0 && h('b', String(i + 1))); }))]; }, foot: [btn('再放照片', () => addPhotos(ctx, { d }).catch((e) => app.stage.fail(e)), { icon: 'image-plus' })] });
  const off = s.on(() => l.redraw()); l.done.then(off);
}

// ---------- 存成圖片 ----------
async function draw(ctx, t, k) {
  const box = h('div.trip-offpage', { 'aria-hidden': 'true' }, NODE(ctx, t, k)); ctx.v.el.append(box);
  try { await Promise.all([...box.querySelectorAll('img')].map((i) => i.ready)); await new Promise((r) => setTimeout(r, 60)); return await snap(box.firstChild, { scale: 3.375, width: W, height: H }); } finally { box.remove(); }
}
const file = (t, k) => t.title.replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 40) + (k === 'cover' ? ' 封面' : k === 'last' ? ' 版權頁' : ' 第 ' + k + ' 天') + '.png';
async function saveOne(ctx, t, k) { await save(await draw(ctx, t, k), file(t, k), 'image/png'); }
/** 整本：能一次分享很多張就一次給，不行就一張一張下載 */
async function saveAll(ctx, t, keys) {
  const { app } = ctx, list = keys.filter((k) => typeof k !== 'number' || onDay(ctx.s, t, k).length || dayOf(ctx.s, t, k) || photosOf(ctx.s, t).some((p) => p.data.d === k)), files = [];
  for (const [i, k] of list.entries()) { app.toast('正在畫第 ' + (i + 1) + ' 頁，共 ' + list.length + ' 頁', { ms: 20000 }); files.push(new File([await draw(ctx, t, k)], file(t, k), { type: 'image/png' })); if (!ctx.v.alive) return; }
  app.toast('畫好 ' + files.length + ' 頁了');
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files })) { try { await navigator.share({ files }); return; } catch (e) { if (e?.name === 'AbortError') return; const l = app.stage.sheet({ title: files.length + ' 頁都畫好了', body: h('p.so-lead', '系統要再按一次才讓網頁分享。'), foot: [btn('存下來', async () => { l.close(); try { await navigator.share({ files }); } catch { for (const f of files) await save(f, f.name, f.type); } }, { kind: 'main' })] }); return; } }
  for (const f of files) { await save(f, f.name, f.type); await new Promise((r) => setTimeout(r, 300)); }
}


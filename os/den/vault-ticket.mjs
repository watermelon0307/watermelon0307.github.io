// 電子票根：六種票面，結構真的不一樣。電影票、演唱會長票、展覽票、車票、手撕票、像素票。可以從觀影清單、共同日程、展會坑單帶入。
//   d＝{ f 票面, t 片名, s 副標, d 日期, h 時間, p 地點, e 座位, m 票價, no 編號, c 顏色, i 圖, w 一句話, u 撕過了 }
import { h, svg, icon, iconBtn, btn, segmented, waiting, empty, time } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { den, pieces, piece, keep, photo, mix, inkOn, seed, shown, nothing, ghost, ship, shoot } from './made.mjs';
import { maker, fit, dots, week, bars } from './vault-maker.mjs';

export const FORMS = [['film', '電影票'], ['live', '演唱會'], ['expo', '展覽'], ['rail', '車票'], ['torn', '手撕票'], ['pixel', '像素票']];
const SIZE = { film: [350, 148], live: [350, 122], expo: [212, 400], rail: [350, 206], torn: [350, 156], pixel: [236, 372] };
const no = (d) => d.no || String(100000 + seed((d.t || '') + (d.d || '')) % 899999), T = (x, cls) => (x ? h(cls || 'span', { 'data-no-hans': '' }, x) : null), date = (d, s) => dots(d.d, s) || '—';
const bg = (d, cls = 'art') => h('span.' + cls, d.i ? photo(d.i) : h('i.plain'));
const FACE = {
  film: (d) => [bg(d), h('div.in', h('small', '入場券'), T(d.t || '片名', 'b'), T(d.s, 'em'), T(d.p, 'em'), h('dl', [['日期', date(d)], ['時間', d.h]].filter((x) => x[1]).map(([k, x]) => h('div', h('dt', k), h('dd', { 'data-no-hans': '' }, x))))), h('div.stub', h('span', '座位'), T(d.e || '—', 'b'), bars(no(d), 22), h('small', 'No.' + no(d)))],
  live: (d) => [h('div.lead', bg(d), h('span', dots(d.d, '.').slice(5) || 'LIVE')), h('div.in', T(d.t || '演出名稱', 'b'), T(d.s, 'em'), h('p', [d.p, d.h && d.h + ' 開演'].filter(Boolean).map((x) => h('span', { 'data-no-hans': '' }, x))), h('div.bar', bars(no(d), 52))), h('div.stub', h('span', date(d).slice(0, 4)), T(d.e || '自由席', 'b'), h('small', no(d)))],
  expo: (d) => [bg(d), h('i.hole'), h('div.in', T(d.t || '展覽名稱', 'b'), T(d.s, 'em'), h('p', date(d) + (week(d.d) ? '（' + week(d.d) + '）' : '')), T(d.p, 'p'), h('div.end', h('small', no(d)), h('small', d.m ? d.m : '一般')))],
  rail: (d) => [svg('svg.weave', { viewBox: '0 0 350 206', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: Array.from({ length: 21 }, (_, i) => `M0 ${i * 10 + 4}q22-7 44 0t44 0 44 0 44 0 44 0 44 0 44 0 44 0`).join('') })), h('div.top', h('span', date(d, ' - ')), h('span', d.h || ''), h('small', no(d))), h('div.way', h('div', T(d.p || '出發', 'b'), h('small', '入場')), svg('svg', { viewBox: '0 0 60 20', 'data-so': '' }, svg('path', { d: 'M2 10h52M46 3l8 7-8 7' })), h('div', T(d.t || '片名', 'b'), h('small', d.s || '散場'))), h('div.low', T(d.e || '自由座', 'b'), T(d.w, 'span'), T(d.m, 'span')), h('i.punch')],
  torn: (d) => [h('div.side', h('span', '第 ' + no(d) + ' 號')), h('div.in', h('p.head', T(d.p || '戲院名稱', 'span')), T(d.t || '片名', 'b'), T(d.s, 'em'), h('div.row', h('span', date(d, '／')), d.h && h('span', d.h), T(d.e, 'span'), T(d.m, 'span')), h('i.date', dots(d.d, '.').slice(2) || '入場')), h('div.stub', h('b', '副券'), h('small', '撕下無效'))],
  pixel: (d) => [h('div.scr', d.i ? photo(d.i) : svg('svg', { viewBox: '0 0 16 12', 'data-so': '', 'shape-rendering': 'crispEdges' }, svg('path', { d: 'M3 2h2v1h1v1h4V3h1V2h2v1h-1v1h1v1h1v2h1v3h-1V8h-1v2h-2V9H6v1H4V8H3v2H2V7h1V5h1V4h1V3H3z', fill: 'currentColor' }), svg('path', { d: 'M5 6h1v1H5zM10 6h1v1h-1z', fill: '#fff' }))), h('div.in', T(d.t || '關卡名稱', 'b'), T(d.s, 'em'), h('dl', [['日期', date(d)], ['時間', d.h], ['地點', d.p], ['座位', d.e], ['票價', d.m]].filter((x) => x[1]).map(([k, x]) => h('div', h('dt', k), h('i'), h('dd', { 'data-no-hans': '' }, x)))), h('div.hp', Array.from({ length: 10 }, (_, i) => h('i', { class: i < 3 + seed(no(d)) % 8 && 'on' }))), T(d.w, 'p'), bars(no(d), 30), h('small', no(d)))]
};
export function face(d, w) { const f = FACE[d.f] ? d.f : 'film', [bw, bh] = SIZE[f], c = d.c || '#5F7FB0'; return fit(h('div.tk', { class: [f, d.u && 'used'], style: { '--c': c, '--k': inkOn(c), '--p': mix(c, '#FFFFFF', .86), '--dk': mix(c, '#141C28', .55) } }, FACE[f](d)), bw, bh, w); }
export const look = (p, w = 340) => face(p.d, Math.min(w, SIZE[p.d.f]?.[0] < 300 ? w * .66 : w));
export const mini = (w) => face({ f: 'live', c: '#8E8CC4', t: '', d: '2027-01-01' }, w);
const FIELDS = (d) => [{ k: 't', label: '名稱', max: 40, ph: '片名、場次' }, { k: 's', label: '副標', max: 40 }, { k: 'd', label: '日期', kind: 'date', half: 1 }, { k: 'h', label: '時間', kind: 'time', half: 1 }, { k: 'p', label: d.f === 'rail' ? '入場地點' : '地點', max: 24, half: 1 }, { k: 'e', label: '座位', max: 14, half: 1, ph: 'H 排 12' }, { k: 'm', label: '票價', max: 12, half: 1 }, { k: 'no', label: '編號', max: 12, half: 1 }, d.f !== 'rail' && d.f !== 'torn' && { k: 'i', label: '圖片', kind: 'pic' }, { k: 'c', label: '顏色', kind: 'color' }, (d.f === 'rail' || d.f === 'pixel') && { k: 'w', label: '一句話', max: 24 }];
const wide = (d) => (SIZE[d.f]?.[0] < 300 ? 220 : 350);
export const edit = (stage, { id, d } = {}) => maker(stage, { id, t: 'ticket', name: '票根', d: { f: 'film', c: '#5F7FB0', d: time.dayKey(), ...d }, forms: FORMS, look: face, wide, thumb: (k) => (SIZE[k][0] < 300 ? 44 : 104), fields: FIELDS, title: (x) => x.t, shoot: (x) => face(x, SIZE[x.f][0]), scale: 5 });

export function openTickets(stage) {
  return stage.push((v) => {
    let ok = false, year = ''; v.title('電子票根').right(iconBtn('download', '帶入', () => bring(stage)), iconBtn('plus', '新票根', () => edit(stage))); den.ready().then(() => { ok = true; v.redraw(); });
    v.draw(() => {
      if (!ok) return waiting(); const l = pieces('ticket').sort((a, b) => ((a.d.d || '') < (b.d.d || '') ? 1 : -1)); if (!l.length) return nothing({ art: ghost(['M10 40l84-14 5 28a9 9 0 0 0 3 17l5 26-84 14-5-27a9 9 0 0 0-3-17z', 'M70 32l12 66', 'M24 56l32-6M27 70l24-4M29 82l30-5']), title: '還沒有票根', action: { label: '做一張', onclick: () => edit(stage) } });
      const years = new Map(); for (const p of l) { const y = (p.d.d || '').slice(0, 4) || '沒有日期'; if (!years.has(y)) years.set(y, []); years.get(y).push(p); } const w = Math.min(400, (v.body.clientWidth || innerWidth) - 40);
      return [...years].map(([y, list]) => h('section.tk-year', { key: y }, h('h2', y, h('small', list.length + ' 張')), h('div.tk-pile', { style: { width: w + 'px' } }, rows(list).map((r) => (r.length > 1 ? h('div.two', { key: r[0].id }, r.map((p, n) => tile(stage, p, n))) : tile(stage, r[0], seed(r[0].id) % 5)))))) ;
    });
    v.on(den.on(() => v.redraw()));
  });
}
/** 直的票兩張放一排 */
const rows = (l) => { const out = []; let hold = null; for (const p of l) { if (SIZE[p.d.f]?.[0] < 300) { if (hold) { hold.push(p); hold = null; } else { hold = [p]; out.push(hold); } } else out.push([p]); } return out; };
const tile = (stage, p, n) => h('button.tk-one', { key: p.id, style: { '--r': [-.7, .5, -.3, .8, 0][n % 5] + 'deg' }, onclick: () => see(stage, p.id), 'aria-label': p.title }, face(p.d, SIZE[p.d.f]?.[0] < 300 ? 164 : 350));

/** 一張：撕票、分享 */
export function see(stage, id) {
  return stage.push((v) => {
    v.title(''); v.right(iconBtn('pencil', '編輯', () => edit(stage, { id })), iconBtn('share', '分享', () => { const p = piece(id); ship(stage, { id, name: p.title, make: () => shoot(face(p.d, SIZE[p.d.f][0]), { scale: 5 }) }); })); let now = false;
    v.draw(() => { const p = piece(id); if (!p) return empty({ title: '這張票已經刪掉了' }); const d = p.d, small = SIZE[d.f]?.[0] < 300, can = ['film', 'live', 'torn'].includes(d.f); return h('div.tk-see', { key: 's' }, h('div', { class: ['big', now && 'tear'] }, face(d, small ? 252 : Math.min(400, (v.body.clientWidth || innerWidth) - 32))), can && btn(d.u ? '黏回去' : '撕票', async () => { if (d.u) return keep({ id, d: { ...d, u: 0 } }); now = true; v.redraw(); setTimeout(async () => { await keep({ id, d: { ...d, u: 1 } }); now = false; if (v.alive) v.redraw(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 640); }, { icon: 'ticket' })); });
    v.on(den.on(() => v.redraw()));
  });
}
/** 帶入：看過的電影動畫、展會坑單、共同日程 */
async function bring(stage) {
  await den.ready(); let from = 'list', plans = null; const had = new Set(pieces('ticket').map((p) => p.d.from).filter(Boolean)), on = new Map();
  const pool = () => (from === 'list' ? den.items(null).filter((i) => ['movie', 'anime', 'series', 'stage'].includes(den.list(i.list)?.kind) && ['done', 'again'].includes(i.state)).sort((a, b) => ((a.last || a.since || '') < (b.last || b.since || '') ? 1 : -1)).slice(0, 80).map((i) => ({ k: 'i:' + i.id, t: i.title, s: i.sub || '', d: (i.f.seen || i.last || i.since || '').slice(0, 10), p: i.f.hall || '', e: i.f.seat || '', i: i.cover || '', f: den.list(i.list)?.kind === 'stage' ? 'live' : 'film' })) : from === 'event' ? den.items(null).filter((i) => ['event', 'cafe', 'place'].includes(den.list(i.list)?.kind)).slice(0, 80).map((i) => ({ k: 'i:' + i.id, t: i.title, s: '', d: (i.f.when || i.since || '').slice(0, 10), p: i.f.place || '', i: i.cover || i.f.pic || '', f: 'expo' })) : plans || []).filter((x) => !had.has(x.k));
  const s = stage.sheet({ title: '帶入票根', full: true, body: () => { const l = pool(); return [segmented([['list', '看過的'], ['event', '展會'], ['plan', '共同日程']], from, async (x) => { from = x; s.redraw(); if (x === 'plan' && !plans) { try { const r = await rpc('cal_mine'); plans = (r.events || []).map((e) => ({ k: 'e:' + e.id, t: e.title, s: '', d: String(e.data?.start || e.due || '').slice(0, 10), h: e.data?.allDay ? '' : String(e.data?.start || '').slice(11, 16), p: e.data?.place || '', f: 'rail' })); } catch (e) { plans = []; stage.fail(e); } if (s.alive !== false) s.redraw(); } }, { label: '從哪裡', key: 'seg' }), from === 'plan' && !plans ? waiting() : l.length ? h('div.so-list.flat', { key: from }, l.map((x) => h('button.so-row', { key: x.k, role: 'checkbox', 'aria-checked': on.has(x.k), onclick: () => { on.has(x.k) ? on.delete(x.k) : on.set(x.k, x); s.redraw(); foot(); } }, h('span.so-row-x', h('b', { 'data-no-hans': '' }, x.t), h('small', { 'data-no-hans': '' }, [dots(x.d), x.p].filter(Boolean).join('・') || '沒有日期')), h('span.so-check', icon('check'))))) : empty({ small: true, key: 'none', title: '沒有可以帶入的' })]; }, foot: null });
  const foot = () => s.foot(btn(on.size ? '做 ' + on.size + ' 張票' : '做票根', () => s.close('ok'), { kind: 'main', block: true, disabled: !on.size })); foot(); if ((await s.done) !== 'ok') return;
  try { const C = ['#5F7FB0', '#8E8CC4', '#C98FAE', '#6FAEA6', '#D3A06F']; for (const x of on.values()) { const { k, ...d } = x; await keep({ t: 'ticket', title: x.t, d: { ...d, from: k, c: C[seed(x.t) % 5] } }); } stage.toast('做好 ' + on.size + ' 張'); } catch (e) { stage.fail(e); }
}
export { shown };

// 共同坑單：一起在追、想追、追完的作品。主畫面是坑的剖面圖，看到第幾集就吊在多深的地方；下面是這週要一起補的、別人推來的傳單、整份目錄。
// 進度各記各的（標記 mine），也可以打開「和我的坑單同步」，讓自己的坑單和這裡對進度。
import { h, icon, btn, iconBtn, textBtn, empty, chips, finder, select, css, time } from '../social/kit.mjs';
import { score } from '../den/lib/bits.mjs';
import { KINDS, kindName } from '../den/lib/base.mjs';
import { looks } from '../den/lib/works.mjs';
import { pages } from './shelf/base.mjs';
import { cut, flat } from './shelf/library-cut.mjs';
import { drawWork, editWork, syncSheet } from './shelf/library-sheets.mjs';
import { makeFlyer, openFlyers, post, waitingFor } from './shelf/library-flyer.mjs';
import { openWork, step } from './shelf/library-work.mjs';
import { bringIn, keepSync, syncing } from './shelf/sync.mjs';
import { counts, cover, digging, lastMove, rec, shelves, span, turn, unitOf } from './shelf/work.mjs';

const today = (app) => time.dayKey(app.store.now());
const add = async (app, start) => { const id = await editWork(app, null, start); if (id) openWork(app, id); };
/** 有排時間、輪到我的：今天和以前還沒看的在前，再來是七天內的 */
const dues = (app) => { const day = today(app), soon = time.dayKey(app.store.now() + 7 * 864e5); return app.store.list('work', { where: (x) => x.data.plan && rec(x, app.me).s !== 'done' }).map((x) => ({ x, t: turn(x, app.me, day) })).filter((o) => o.t && o.t.day <= soon).sort((a, b) => (a.t.day < b.t.day ? -1 : 1)); };

export default {
  async open(app, item) {
    await Promise.all([css(import.meta.url, './shelf/shelf.css'), css(import.meta.url, './library.css'), looks()]);
    const x = item && app.store.get(item); main(app);
    if (x?.kind === 'pitch') openFlyers(app, { focus: x.id, open: (w) => openWork(app, w.id) }); else if (x) openWork(app, x.id); else if (item) app.toast('那部已經不在坑單裡了');
  },
  brief(app) {
    const d = dues(app)[0], day = today(app); if (d && d.t.day <= day) return (d.t.day < day ? '還沒補《' : '今天補《') + d.x.title + '》' + span(d.x, d.t.a, d.t.b);
    const p = app.store.list('pitch', { where: (q) => waitingFor(app, q) }).sort((a, b) => b.made - a.made)[0]; if (p) return app.room.nameOf(p.author) + '推你《' + p.title + '》';
    const n = app.store.list('work').filter((x) => digging(x, app)).length; return n ? '在補 ' + n + ' 部' : '';
  }
};

function main(app) {
  const s = app.store, more = pages(30); let shelf = 'all', stop = null;
  const fail = (e) => app.stage.fail(e), open = (x) => openWork(app, x.id), pull = (on) => { stop?.(); stop = on ? keepSync(app, fail) : null; };
  app.page((v) => {
    v.title('坑單', { sub: app.room.title }); v.on(() => stop?.()); if (syncing(app.room.id)) pull(true);
    v.right(iconBtn('search', '找作品', () => openAll(app)), app.more(() => [{ icon: 'shuffle', label: '抽一部', run: () => pick() }, { icon: 'megaphone', label: '傳單', run: () => openFlyers(app, { open }) }, { icon: 'library', label: '從我的坑單帶進來', run: async () => { try { const r = await bringIn(app); if (r) app.toast('帶進來 ' + r.n + ' 部'); } catch (e) { fail(e); } } }, { icon: 'repeat', label: '和我的坑單同步', on: syncing(app.room.id), run: () => syncSheet(app, pull) }]));
    const pick = async () => { const id = await drawWork(app); if (id) openWork(app, id); };
    v.draw(() => {
      const all = s.list('work').sort((a, b) => lastMove(b) - lastMove(a)), solo = app.room.people.length < 2; v.foot(all.length ? [solo ? btn('抽一部', pick, { icon: 'shuffle' }) : btn('推坑', () => makeFlyer(app).catch(fail), { icon: 'megaphone' }), btn('加作品', () => add(app), { kind: 'main', icon: 'plus' })] : null);
      if (!all.length) return h('div.library-main', flat(), h('div.library-blank', h('h2', '這裡還沒有坑'), h('p', '把想追的、在追的放進來，看誰挖得比較深。'), btn('加第一部', () => add(app), { kind: 'main', icon: 'plus' }), textBtn('從我的坑單帶進來', app.run(async () => { const r = await bringIn(app); if (r) app.toast('帶進來 ' + r.n + ' 部'); }))));
      const dig = all.filter((x) => digging(x, app)), sets = shelves(app), done = all.filter(sets.find((q) => q[0] === 'done')[2]), day = today(app), due = dues(app).slice(0, 4), ask = s.list('pitch', { where: (p) => waitingFor(app, p) }).sort((a, b) => b.made - a.made), list = all.filter(sets.find((q) => q[0] === shelf)[2]);
      return h('div.library-main',
        dig.length ? cut(app, dig, done, { open, finished: () => { shelf = 'done'; more.reset(); v.redraw(); requestAnimationFrame(() => v.el.querySelector('.library-index')?.scrollIntoView({ block: 'start', behavior: 'smooth' })); } }) : flat(),
        due.length ? h('section.library-sec.due', { key: 'due' }, h('header', h('h2', '一起補')), due.map(({ x, t }) => h('div.library-due', { key: x.id }, h('button.x', { onclick: () => open(x) }, cover(x, 36), h('span', h('b.so-clip', { 'data-no-hans': '' }, x.title), h('small', { class: t.day < day && 'late' }, (t.day === day ? '今天' : t.day < day ? time.weekday(time.fromKey(t.day)) + '的還沒看，' : time.weekday(time.fromKey(t.day))) + (t.day < day ? '' : '　') + span(x, t.a, t.b)))), t.day <= day ? btn('看完了', app.run(() => step(app, x, t.b)), { small: true, kind: 'soft' }) : null))) : null,
        ask.length ? h('section.library-sec', { key: 'ask' }, h('header', h('h2', '有人推坑'), ask.length > 1 ? textBtn('全部 ' + ask.length + ' 張', () => openFlyers(app, { open })) : null), h('div.its', ask.slice(0, 2).map((p) => h('div.it', { key: p.id }, post(app, p, { open: () => { const x = s.get(p.data.work); if (x) open(x); } }))))) : null,
        h('section.library-index', { key: 'index' }, chips(sets.map(([k, t, has]) => [k, t, all.filter(has).length]).filter(([k, , n]) => n || k === shelf || k === 'all').map(([k, t, n]) => [k, t + ' ' + n]), shelf, (k) => { shelf = k; more.reset(); v.redraw(); }, { line: true, label: '看哪些' }), table(app, more.cut(list), open), list.length ? more.tail(list, v.redraw) : h('p.so-note.none', '這一格現在是空的。')));
    });
  });
}

// ---------- 目錄：像計分板，左邊那欄是我，右邊那欄是對方（群組是「其他人」） ----------
/** 一格：上面是數字，下面是狀態 */
function cell(x, r) {
  if (!r.s) return null; const kind = x.data.kind, n = r.p && counts(x);
  if (r.s === 'done') return [icon('check'), r.r ? h('small', score(r.r)) : h('small', '看完'.replace('看', { game: '玩', music: '聽', drama: '聽' }[kind] || '看'))]; if (r.s === 'want') return [icon('bookmark'), h('small', '想' + ({ game: '玩', music: '聽', drama: '聽' }[kind] || '看'))];
  return [n ? h('b', String(r.p)) : icon(r.s === 'doing' ? 'play' : r.s === 'hold' ? 'pause' : 'x'), h('small', r.s === 'doing' ? (n ? unitOf(x) : '開始了') : r.s === 'hold' ? '擱置' : '棄坑')];
}
function others(app, x) {
  const l = app.room.others.map((p) => rec(x, p.id)), n = (k) => l.filter((r) => k.includes(r.s)).length, a = n(['doing', 'hold']), b = n(['done']), c = n(['want']), m = a || b || c; return m ? [h('b', String(m)), h('small', a ? '人在補' : b ? '人看過' : '人想看')] : null;
}
const table = (app, l, open) => h('div.library-table', { key: 'table', role: 'list' }, l.length && app.room.others.length ? h('div.hd', { key: 'hd', 'aria-hidden': 'true' }, h('span'), h('b', '我'), h('b.so-clip', app.room.direct ? { 'data-no-hans': '' } : {}, app.room.direct ? app.room.nameOf(app.room.others[0].id) : '其他人')) : null, l.map((x) => { const me = rec(x, app.me), it = app.room.direct ? cell(x, rec(x, app.room.others[0].id)) : others(app, x); return h('button.library-row', { key: x.id, role: 'listitem', onclick: () => open(x) }, cover(x, 42), h('span.x', h('b.so-clip2', { 'data-no-hans': '' }, x.title), h('small.so-clip', { 'data-no-hans': '' }, [kindName(x.data.kind || 'other'), +x.data.total ? x.data.total + ' ' + unitOf(x) : '', x.data.by].filter(Boolean).join('　'))), h('span.c', { class: me.s }, cell(x, me)), app.room.others.length ? h('span.c', { class: app.room.direct ? rec(x, app.room.others[0].id).s : '' }, it) : null); }));

const SORTS = [['move', '最近動過'], ['new', '最近加的'], ['deep', '我的進度'], ['star', '我的評分'], ['name', '名稱'], ['year', '年份']];
/** 全部的作品：找、分類、排序 */
export function openAll(app) {
  const s = app.store, more = pages(40); let q = '', kind = '', sort = 'move';
  return app.page((v) => {
    v.title('全部作品'); v.right(iconBtn('plus', '加作品', () => add(app)));
    const r = (x) => rec(x, app.me), by = { move: (a, b) => lastMove(b) - lastMove(a), new: (a, b) => b.made - a.made, deep: (a, b) => (r(b).p / (+b.data.total || r(b).p + 1) || 0) - (r(a).p / (+a.data.total || r(a).p + 1) || 0), star: (a, b) => r(b).r - r(a).r, name: (a, b) => a.title.localeCompare(b.title, 'zh-Hant'), year: (a, b) => (parseInt(b.data.y, 10) || 0) - (parseInt(a.data.y, 10) || 0) };
    v.draw(() => {
      const all = s.list('work'), w = q.trim().toLowerCase(), kinds = KINDS.map(([k, t]) => [k, t, all.filter((x) => (x.data.kind || 'other') === k).length]).filter((o) => o[2]), l = all.filter((x) => (!kind || (x.data.kind || 'other') === kind) && (!w || [x.title, x.data.alt, x.data.by, x.data.y, x.body].join(' ').toLowerCase().includes(w))).sort(by[sort]);
      return h('div.library-all', h('div.top', finder({ value: q, placeholder: '名稱、作者、別名', oninput: (t) => { q = t; more.reset(); v.redraw(); } }), kinds.length > 1 && chips([['', '全部 ' + all.length], ...kinds.map(([k, t, n]) => [k, t + ' ' + n])], kind, (k) => { kind = k; more.reset(); v.redraw(); }, { line: true, label: '哪一類' }), h('label.sort', h('span', l.length + ' 部'), select(SORTS, sort, (k) => { sort = k; v.redraw(); }, { label: '怎麼排' }))),
        l.length ? [table(app, more.cut(l), (x) => openWork(app, x.id)), more.tail(l, v.redraw)] : empty({ icon: 'search', small: true, title: q ? '沒有找到「' + q + '」' : '這裡還沒有作品', action: q ? { label: '加「' + q.slice(0, 20) + '」', kind: 'ghost', onclick: () => add(app, { title: q }) } : null }));
    });
    requestAnimationFrame(() => v.el.querySelector('.so-find input')?.focus({ preventScroll: true }));
  });
}

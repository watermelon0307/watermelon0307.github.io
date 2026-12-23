// 觀影清單：想看的是一疊票，在看的有進度，看完的撕成票根。規則在 watch-core.mjs，一部片的頁面在 watch-film.mjs，票面在 watch-art.mjs。
import { h, css, icon, btn, field, input, area, segmented, time } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { pickCover } from './pick-cover.mjs';
import { marks, myMark } from './store.mjs';
import { step } from './pace.mjs';
import { when } from './pace-ui.mjs';
import { poster, see, toneOf } from './watch-art.mjs';
import { draw, ep, isShow, pile, seen, val } from './watch-core.mjs';
await css(import.meta.url, './watch.css');

const PAGE = 60, PILES = [['want', '想看'], ['now', '在看'], ['done', '看完']];
const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
export const nameFor = (app) => (id) => (id === app.me ? '我' : app.room.nameOf(id));

export default {
  async open(app, item) {
    const { openFilm } = await import('./watch-film.mjs'), s = app.store, id = item?.id || item; home(app, openFilm);
    if (id) { const x = s.get(id), film = x?.kind === 'note' ? s.get(x.parent) : x; if (film) openFilm(app, film.id); else app.toast('這部片已經不在清單裡'); }
  },
  brief(app) { const x = app.store.list('film').find((f) => pile(f, app.me, app.room.direct) === 'now'); return x ? '在看 ' + x.title : ''; }
};

function home(app, openFilm) {
  const s = app.store, direct = app.room.direct; let tab = null, shown = PAGE;
  return app.page((v) => {
    const eye = see(v.body), fail = oops(app, () => v.redraw()); v.on(eye.stop); v.title('觀影清單', { sub: app.room.title }); v.right(app.more());
    const add = () => editFilm(app).then((id) => { if (id) { tab = 'want'; v.redraw(); } }), go = (x) => openFilm(app, x.id);
    v.draw(() => {
      const all = s.list('film'), by = { want: [], now: [], done: [] }; for (const x of all) by[pile(x, app.me, direct)].push(x);
      const wants = (x) => marks(x, 'want').length; by.want.sort((a, b) => wants(b) - wants(a) || b.made - a.made); const doneAt = (x) => Math.max(...marks(x, 'seen').map((m) => m.at), ...marks(x, 'score').map((m) => m.at), x.state === 'done' ? x.changed : 0); by.done.sort((a, b) => doneAt(b) - doneAt(a));
      tab ??= by.now.length ? 'now' : by.want.length || !by.done.length ? 'want' : 'done'; const list = by[tab], lock = locked(app);
      v.foot(lock || !all.length ? null : btn('加片子', add, { kind: 'main', block: true, icon: 'plus' }));
      if (!all.length) return [lockBar(app), blank(lock ? null : add)];
      return [lockBar(app), h('div.wt-tabs', { key: 'tabs' }, segmented(PILES.map(([k, t]) => [k, by[k].length ? t + ' ' + by[k].length : t]), tab, (k) => { tab = k; shown = PAGE; v.redraw(); v.body.scrollTop = 0; }, { name: 'wt-pile', label: '分類' })),
        !list.length ? h('p.wt-none', { key: 'none' + tab }, { want: '想看的都看完了', now: '沒有在看的', done: '還沒有看完的' }[tab])
          : tab === 'want' ? [list.length > 1 && !lock && stack(list, () => pick(app, list, go)), h('div.wt-wall', { key: 'wall' }, list.slice(0, shown).map((x) => wantCard(x)))]
          : tab === 'now' ? h('div.wt-now', { key: 'now' }, list.map(nowCard)) : h('div.wt-stubs', { key: 'stubs' }, list.slice(0, shown).map(stub)),
        tab !== 'now' && list.length > shown ? h('div.wt-more', { key: 'more' }, btn('看更多', () => { shown += PAGE; v.redraw(); })) : null];
    });
    const heart = (x) => { const mine = myMark(x, 'want') != null, n = marks(x, 'want').length; return h('button.wt-heart', { 'aria-pressed': mine, 'aria-label': '想看 ' + x.title, disabled: locked(app), onclick: () => s.mark(x.id, 'want', mine ? null : true).catch(fail) }, icon('heart', { class: mine && 'fill', style: { '--i': '16px' } }), n ? h('span', String(n)) : null); };
    const wantCard = (x) => h('div.wt-card', { key: x.id }, h('button', { onclick: () => go(x), 'aria-label': x.title }, poster(x, { eye }), h('span.t.so-clip', { 'data-no-hans': '' }, x.title)), heart(x));
    // 在看：兩個人補到哪一集，這週要到哪
    const nowCard = (x) => {
      const eps = x.data.eps || 0, people = app.room.people.filter((p) => ep(x, p.id) > 0 || p.id === app.me || direct), top = [...people].sort((a, b) => (b.id === app.me) - (a.id === app.me) || ep(x, b.id) - ep(x, a.id)).slice(0, 3), g = step(x.data.pace, eps, s.now()), far = Math.max(1, eps || Math.max(...people.map((p) => ep(x, p.id)), g?.to || 0));
      return h('button.wt-run', { key: x.id, class: toneOf(x), onclick: () => go(x) }, poster(x, { eye }), h('span.r', h('b.so-clip2', { 'data-no-hans': '' }, x.title), h('span.lanes', top.map((p) => h('span.lane', { key: p.id, class: p.id === app.me && 'me' }, h('small.so-clip', { 'data-no-hans': '' }, nameFor(app)(p.id)), h('i', h('i', { style: { width: Math.min(100, (ep(x, p.id) / far) * 100) + '%' } })), h('em', !isShow(x) ? (seen(x, p.id) ? '看完' : '') : ep(x, p.id) ? ep(x, p.id) + (eps ? '/' + eps : '') : '—')))),
        g && h('span.goal', icon('calendar', 15), h('span', when(g) + ' 到第 ' + g.to + ' 集'))));
    };
    // 看完：撕下來的票根，右邊是大家的分數
    const stub = (x) => { const mine = seen(x, app.me), rate = marks(x, 'score').filter((m) => m.v?.n), show = direct ? [...app.room.people].sort((p, q) => (q.id === app.me) - (p.id === app.me)) : rate.length ? rate.slice(0, 3).map((m) => app.room.person(m.p)) : [];
      const d = x.data.done || val(x, 'seen', app.me)?.d; return h('button.wt-stub', { key: x.id, class: toneOf(x), onclick: () => go(x) }, h('span.l', h('b.so-clip', { 'data-no-hans': '' }, x.title), h('small', [d ? time.date(time.fromKey(d)) : '', isShow(x) && x.data.eps ? x.data.eps + ' 集' : ''].filter(Boolean).join('・') || '看完')),
        h('span.s', show.map((p) => { const n = val(x, 'score', p.id)?.n, hide = p.id !== app.me && !mine && n; return h('span', { key: p.id }, h('b', { class: !n && 'no' }, hide ? '?' : n ? String(n) : '–'), h('small.so-clip', { 'data-no-hans': '' }, nameFor(app)(p.id))); }))); };
  });
}
/** 一疊票：最上面三張露出來，按一下抽一張 */
const stack = (list, go) => h('button.wt-stack', { key: 'stack', onclick: go, 'aria-label': '抽一部' }, h('span.pile', { 'aria-hidden': 'true' }, list.slice(0, 4).reverse().map((x) => h('i', { key: x.id, class: toneOf(x) }))), h('span.x', h('b', '抽一部')), icon('shuffle', 20));
const blank = (add) => h('div.wt-blank', { key: 'blank' }, h('div.pair', { 'aria-hidden': 'true' }, h('span.t5', h('i')), h('span.t0', h('i'))), h('h2', '第一部想看什麼'), add && btn('加片子', add, { kind: 'main', icon: 'plus' }));

/** 抽一部：票快速翻過，停在一張 */
export async function pick(app, list, go) {
  const tried = new Set(), still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite'); let cur = null, busy = false, dead = false; const eye = see(document.body);
  const l = app.stage.sheet({ title: '抽一部', onClose: () => { dead = true; eye.stop(); }, body: () => (cur ? h('div.wt-pick', { class: busy && 'spin' }, h('div.wt-big', { key: cur.id }, poster(cur, { eye, full: !busy })), h('b', { key: 'n', 'data-no-hans': '' }, busy ? '　' : cur.title), h('small', { key: 'w' }, busy ? '　' : wantLine(app, cur) || '　')) : null) });
  const foot = () => l.foot(btn('再抽', roll, { disabled: busy || list.length < 2, icon: 'shuffle' }), btn('就看這部', () => { const id = cur.id; l.close(); go(app.store.get(id) || cur); }, { kind: 'main', disabled: busy }));
  async function roll() {
    const to = draw(list, tried); tried.add(to.id); if (tried.size >= list.length) { tried.clear(); tried.add(to.id); } busy = true;
    if (!still && list.length > 2) for (let i = 0; i < 9; i++) { let n = list[Math.floor(Math.random() * list.length)]; if (n === cur) n = list[(list.indexOf(n) + 1) % list.length]; cur = n; l.redraw.now(); foot(); await new Promise((r) => setTimeout(r, 55 + i * i * 3)); if (dead) return; }
    cur = to; busy = false; l.redraw.now(); foot();
  }
  await roll();
}
const wantLine = (app, x) => { const w = marks(x, 'want').map((m) => nameFor(app)(m.p)); return w.length > 2 ? w.length + ' 人想看' : w.length ? w.join('、') + '想看' : ''; };

/** 新增或編輯一部片。回傳編號 */
export async function editFilm(app, x) {
  const s = app.store, d = x?.data || {}, form = { title: x?.title || '', type: d.type || 'movie', eps: d.eps || 12, know: x ? !!d.eps : true, year: d.year || '', cover: d.cover || null, body: x?.body || '' }, eye = see(document.body); let err = '', works = null, hints = [], more = !!x, n = 0;
  import('../den/works.mjs').then(async (m) => { await m.loadWorks(); works = m; }).catch(() => {});   // 作品對照表：只在這台裝置上比對片名
  const guess = () => { hints = works && form.title.trim() ? works.suggest(form.title, { cats: ['film', 'anime', 'live'], limit: 6 }).filter((w) => ['film', 'anime', 'live'].includes(w.cat)).slice(0, 3) : []; if (hints.some((w) => w.title === form.title)) hints = []; };
  const save = async (again) => {
    const title = clean(form.title), year = parseInt(String(form.year).normalize('NFKC'), 10); if (!title) { err = '還沒寫片名'; l.redraw(); return; }
    if (!x && s.list('film').some((f) => f.title === title && f.data.type === form.type)) { err = '清單裡已經有了'; l.redraw(); return; }
    const p = { title, body: form.body.trim(), data: { type: form.type, eps: form.type === 'show' && form.know && form.eps > 0 ? form.eps : null, year: year > 1880 && year < 2200 ? year : null, cover: form.cover } };
    if (x) { await s.save(x.id, p); l.close(x.id); return; }
    const a = s.add('film', { ...p, pos: s.before(s.list('film')) }); a.then(() => s.mark(a.id, 'want', true)).catch(oops(app)); n++;
    if (!again) { l.close(a.id); return; } Object.assign(form, { title: '', year: '', cover: null, body: '' }); hints = []; l.redraw.now(); l.body.querySelector('input')?.focus(); app.toast('加好了');
  };
  const l = app.stage.sheet({ title: x ? '編輯片子' : '加片子', focus: !x, onClose: () => eye.stop(), body: () => [
    field('片名', input({ value: form.title, max: 100, placeholder: '輸入片名', oninput: (t) => { form.title = t; err = ''; guess(); l.redraw(); }, onenter: () => app.run(() => save())() }), { error: err }),
    hints.length > 0 && h('div.wt-hints', { key: 'hints' }, hints.map((w) => h('button', { key: w.id, onclick: () => { form.title = w.title; form.year = w.year || ''; form.type = w.cat === 'film' || w.sub === '電影' ? 'movie' : 'show'; hints = []; err = ''; l.redraw(); } }, h('b.so-clip', { 'data-no-hans': '' }, w.title), h('small', [w.year, w.sub || ''].filter(Boolean).join('・'))))),
    h('div.so-fld', { key: 'type' }, segmented([['movie', '電影'], ['show', '影集・動畫']], form.type, (k) => { form.type = k; l.redraw(); }, { name: 'wt-type', label: '類型' })),
    form.type === 'show' && h('div.wt-line', { key: 'eps' }, h('span', '共幾集'), form.know && input({ value: form.eps, max: 4, mode: 'numeric', raw: true, label: '集數', oninput: (t) => { form.eps = Math.min(2000, parseInt(t.normalize('NFKC'), 10) || 0); } }), h('button.so-chip', { 'aria-pressed': !form.know, onclick: () => { form.know = !form.know; l.redraw(); } }, '不確定')),
    more ? [h('div.wt-extra', { key: 'extra' }, h('button.wt-cover', { onclick: async () => { const r = await pickCover(app, l); if (r) { form.cover = r; l.redraw(); } }, 'aria-label': '封面照片' }, form.cover ? poster({ id: x?.id || 'new', title: '', data: { cover: form.cover } }, { eye }) : [icon('image-plus', 20), h('small', '封面')]), h('div', field('年份', input({ value: form.year, max: 4, mode: 'numeric', placeholder: '選填', raw: true, oninput: (t) => { form.year = t; } })), form.cover && h('button.wt-off', { onclick: () => { form.cover = null; l.redraw(); } }, '拿掉照片'))),
      field('推薦的話', area({ value: form.body, max: 300, rows: 2, placeholder: '為什麼想看', oninput: (t) => { form.body = t; } }), { key: 'why' })] : h('button.wt-off', { key: 'more', onclick: () => { more = true; l.redraw(); } }, '封面・年份・推薦')
  ], foot: x ? [btn('儲存', app.run(() => save()), { kind: 'main', block: true })] : [btn('再加一部', app.run(() => save(true))), btn('加入', app.run(() => save()), { kind: 'main' })] });
  const r = await l.done; return typeof r === 'string' ? r : n ? '' : null;
}

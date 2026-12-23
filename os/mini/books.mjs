// 閱讀清單：正在讀的攤開在上面，想讀和讀完的直立在書架上。規則在 books-core.mjs，一本書的頁面在 books-book.mjs。
import { h, css, icon, btn, field, input, segmented, section, time, tone } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { see } from './album-photos.mjs';
import { pickCover } from './pick-cover.mjs';
import { marks } from './store.mjs';
import { step } from './pace.mjs';
import { when } from './pace-ui.mjs';
import { page, part, pile, spine, spot, total, unit } from './books-core.mjs';
await css(import.meta.url, './books.css');

const SHELF = 80, clean = (t) => String(t || '').replace(/\s+/g, ' ').trim(), int = (t) => parseInt(String(t).normalize('NFKC'), 10) || 0;
export const nameFor = (app) => (id) => (id === app.me ? '我' : app.room.nameOf(id));
export default {
  async open(app, item) {
    const { openBook } = await import('./books-book.mjs'), s = app.store, id = item?.id || item; home(app, openBook);
    if (id) { const x = s.get(id), book = x?.kind === 'note' ? s.get(x.parent) : x; if (book) openBook(app, book.id, x.kind === 'note' ? x.id : null); else app.toast('這本書已經不在清單裡'); }
  },
  brief(app) { const x = app.store.list('book').find((b) => pile(b, app.me, app.room.direct) === 'now'); return x ? '在讀 ' + x.title : ''; }
};
/** 封面：有照片用照片，沒有就是一張布面書封 */
export const cover = (x, eye, full) => { const c = x.data.cover, img = c && h('img', { key: c, alt: '' }); if (img) eye.put(img, c, full); return h('span.bk-cover', { key: 'c' + (c || ''), class: [tone(x.id), c && 'photo'] }, img || [h('b', { 'data-no-hans': '' }, x.title), x.data.author && h('small', { 'data-no-hans': '' }, x.data.author)]); };

function home(app, openBook) {
  const s = app.store, direct = app.room.direct; let all_ = false;
  return app.page((v) => {
    const eye = see(v.body); v.on(eye.stop); v.title('閱讀清單', { sub: app.room.title }); v.right(app.more()); const add = () => editBook(app).then((id) => id && openBook(app, id)), go = (x) => openBook(app, x.id), name = nameFor(app);
    v.draw(() => {
      const list = s.list('book'), by = { want: [], now: [], done: [] }, lock = locked(app); for (const x of list) by[pile(x, app.me, direct)].push(x); const doneAt = (x) => marks(x, 'page').find((m) => m.p === app.me)?.at || x.changed; by.done.sort((a, b) => doneAt(b) - doneAt(a));
      v.foot(lock || !list.length ? null : btn('加一本', add, { kind: 'main', block: true, icon: 'plus' }));
      if (!list.length) return [lockBar(app), h('div.bk-blank', { key: 'blank' }, h('div.shelf', { 'aria-hidden': 'true' }, [[30, 120, 't0'], [40, 136, 't5'], [26, 112, 't2'], [36, 128, 't3']].map(([w, hh, t], i) => h('i', { key: i, class: t, style: { width: w + 'px', height: hh + 'px' } }))), h('h2', '一起讀哪一本'), !lock && btn('加一本', add, { kind: 'main', icon: 'plus' }))];
      return [lockBar(app), by.now.length > 0 && h('div.bk-desk', { key: 'desk' }, by.now.map(reading)), shelf('想讀', by.want), shelf('讀完', by.done)];
    });
    // 攤開的書：左頁是書名，右頁是兩個人讀到哪
    const reading = (x) => {
      const people = app.room.people.filter((p) => page(x, p.id) > 0 || p.id === app.me || direct).sort((a, b) => (b.id === app.me) - (a.id === app.me) || page(x, b.id) - page(x, a.id)).slice(0, 3), g = step(x.data.pace, total(x), s.now());
      return h('button.bk-open', { key: x.id, class: tone(x.id), onclick: () => go(x) }, h('span.pg', x.data.cover ? cover(x, eye) : [h('b', { 'data-no-hans': '' }, x.title), x.data.author && h('small', { 'data-no-hans': '' }, x.data.author)]),
        h('span.pg.r', x.data.cover && h('b.t.so-clip2', { 'data-no-hans': '' }, x.title), people.map((p) => h('span.ln', { key: p.id, class: p.id === app.me && 'me' }, h('span', h('small.so-clip', { 'data-no-hans': '' }, name(p.id)), h('em', page(x, p.id) ? spot(x, page(x, p.id)) : '—')), h('i', h('i', { style: { width: part(x, p.id) * 100 + '%' } })))), g && h('span.goal', when(g), h('b', '到 ' + spot(x, g.to)))));
    };
    const shelf = (title, list) => list.length > 0 && section(title + ' ' + list.length, { key: title, flush: true, more: list.length > SHELF && !all_ ? { label: '全部', onclick: () => { all_ = true; v.redraw(); } } : null }, h('div.bk-shelf', list.slice(0, all_ ? undefined : SHELF).map((x) => { const z = spine(x), n = [...x.title].length, latin = !/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(x.title);
      return h('button', { key: x.id, onclick: () => go(x), 'aria-label': x.title + (x.data.author ? '，' + x.data.author : '') }, h('span', { class: [tone(x.id), n > (latin ? 12 : 9) && 'long'], style: { width: z.w + 'px', height: z.h + 'px' } }, h('b', { 'data-no-hans': '' }, x.title))); })));
  });
}
/** 新增或編輯一本書 */
export async function editBook(app, x) {
  const s = app.store, d = x?.data || {}, f = { title: x?.title || '', author: d.author || '', pages: d.pages || '', by: x && !d.pages ? 'pct' : 'page', cover: d.cover || null }, eye = see(document.body); let err = '', perr = '', works = null, hints = [];
  import('../den/works.mjs').then(async (m) => { await m.loadWorks(); works = m; }).catch(() => {});   // 作品對照表：只在這台裝置上比對書名
  const guess = () => { hints = works && f.title.trim() ? works.suggest(f.title, { cats: ['novel', 'manga'], limit: 6 }).filter((w) => ['novel', 'manga'].includes(w.cat) && w.title !== f.title).slice(0, 3) : []; };
  const l = app.stage.sheet({ title: x ? '編輯這本書' : '加一本', focus: !x, onClose: () => eye.stop(), body: () => [
    field('書名', input({ value: f.title, max: 100, placeholder: '輸入書名', oninput: (t) => { f.title = t; err = ''; guess(); l.redraw(); } }), { error: err, key: 't' }),
    hints.length > 0 && h('div.bk-hints', { key: 'hints' }, hints.map((w) => h('button', { key: w.id, onclick: () => { f.title = w.title; hints = []; err = ''; l.redraw(); } }, h('b.so-clip', { 'data-no-hans': '' }, w.title), h('small', w.sub || '')))),
    h('div.bk-form', { key: 'form' }, h('button.cv', { 'aria-label': '封面照片', onclick: async () => { const r = await pickCover(app, l); if (r) { f.cover = r; l.redraw(); } } }, f.cover ? cover({ id: x?.id || 'new', title: '', data: { cover: f.cover } }, eye) : [icon('image-plus', 20), h('small', '封面')]), h('div', field('作者', input({ value: f.author, max: 60, placeholder: '選填', oninput: (t) => { f.author = t; } })), f.cover && h('button.off', { onclick: () => { f.cover = null; l.redraw(); } }, '拿掉照片'))),
    h('div.so-fld', { key: 'by' }, h('div.lb', '記進度'), segmented([['page', '頁數'], ['pct', '百分比']], f.by, (k) => { f.by = k; perr = ''; l.redraw(); }, { name: 'bk-by', label: '記進度' })),
    f.by === 'page' && field('總頁數', input({ value: f.pages, max: 5, mode: 'numeric', raw: true, placeholder: '輸入頁數', oninput: (t) => { f.pages = t; perr = ''; } }), { key: 'n', error: perr })],
  foot: btn(x ? '儲存' : '放上書架', app.run(async () => {
    const title = clean(f.title), pages = f.by === 'page' ? Math.min(20000, int(f.pages)) : null; if (!title) { err = '還沒寫書名'; l.redraw(); return; } if (f.by === 'page' && !(pages > 0)) { perr = '寫頁數，或改用百分比'; l.redraw(); return; }
    if (!x && s.list('book').some((b) => b.title === title && (b.data.author || '') === clean(f.author))) { err = '書架上已經有了'; l.redraw(); return; }
    const p = { title, data: { author: clean(f.author) || null, pages, cover: f.cover } }; if (x) { if ((d.pages || null) !== pages && marks(x, 'page').length && !await app.stage.confirm({ title: '換掉記進度的方式？', text: '大家讀到的位置會照新的' + (pages ? '頁數' : '百分比') + '算，可能要重新填。', ok: '換掉' })) return; await s.save(x.id, p); l.close(x.id); return; }
    const a = s.add('book', { ...p, pos: s.before(s.list('book')) }); a.then(() => s.mark(a.id, 'want', true)).catch(oops(app)); l.close(a.id);
  }), { kind: 'main', block: true }) });
  const r = await l.done; return typeof r === 'string' ? r : null;
}

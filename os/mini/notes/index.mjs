// 目次：整本筆記的第一頁。每一頁的順序、上下層、頁碼都在這裡；長按拖著換位置。
import { h, icon, iconBtn, btn, avatar, finder, list, row, time } from '../../social/kit.mjs';
import { pid, cache } from '../../social/net.mjs';
import { book, drag, place, reach, starred, LEVELS } from './tree.mjs';
import { read, plain, words } from './md.mjs';
import { draw } from './look.mjs';
import { FORMS } from './forms.mjs';
import { writers } from './session.mjs';
import { openPage, pageMenu } from './page.mjs';
import { exportAll } from './out.mjs';
import { bin } from './bin.mjs';

const STEP = 20;   // 進一層縮多少
/** 這台裝置看過每一頁的第幾版：有新的就在標題前面點一個小點 */
export const seen = (room) => { const c = cache('notes.seen.' + room); return { get: () => c.get() || {}, set(x) { if (!x) return; const o = c.get() || {}; if (o[x.id] === x.changed) return; o[x.id] = x.changed; c.set(o); } }; };
const isNew = (x, map) => x.editor !== pid() && (map[x.id] || 0) < x.changed;
export const titleOf = (x) => x?.title || '沒有標題的一頁';
const whoWrote = (app, x) => (x.editor === pid() ? '我' : app.room.nameOf(x.editor));

export function contents(app) {
  const s = app.store, look = seen(app.room.id); let sorting = false;
  app.page((v) => {
    const name = () => app.config.name || '共享筆記';
    const head = () => { v.title(name(), { sub: app.room.title }); v.right(sorting ? null : [iconBtn('search', '在全部的頁裡找', () => search(app)), app.more(() => menu())]); };
    const foot = () => v.foot(sorting ? btn('排好了', () => { sorting = false; head(); foot(); v.redraw(); }, { kind: 'main' }) : btn('新增一頁', () => fresh(app, null), { kind: 'main', icon: 'plus' }));
    const menu = () => [s.list('page').length > 1 && { icon: 'sort', label: '調整順序', sub: '也可以直接按住一頁拖著走', run: () => { sorting = true; head(); foot(); v.redraw(); } },
      app.room.lead && { icon: 'pencil', label: '改這本的名字', run: async () => { const t = await app.stage.ask({ title: '這本筆記叫什麼', value: name(), max: 20, allowEmpty: false }); if (t != null) try { await app.setConfig({ name: t === '共享筆記' ? null : t }); head(); } catch (e) { app.stage.fail(e); } } },
      s.list('page').length && { icon: 'download', label: '匯出整本', run: () => exportAll(app, name()) }, bin(app).list().length && { icon: 'trash', label: '剛刪掉的', sub: '三十天內可以放回來', run: () => thrown(app) }];
    head(); foot(); let off = null;
    v.on(() => off?.());
    v.draw(() => {
      const b = book(s), map = look.get(), now = s.now(); mend(app, b);
      if (!b.rows.length) return blank(app);
      const recent = [...b.rows].sort((x, y) => y.x.changed - x.x.changed).slice(0, 3), stars = b.rows.filter((r) => starred(r.x));
      return h('div.notes-toc', { class: sorting && 'sort' },
        h('div.notes-side', { key: 'side' }, h('h2.notes-mu', '目次'), h('p.notes-n', b.rows.length + ' 頁'),
          stars.length ? h('div.notes-quick', { key: 'star' }, h('h3', '夾了書籤'), stars.map((r) => h('button', { key: r.x.id, onclick: () => openPage(app, r.x.id) }, h('span.so-clip', titleOf(r.x)), h('i', String(r.no))))) : null,
          h('div.notes-quick.last', { key: 'recent' }, h('h3', '最近寫的'), recent.map((r) => h('button', { key: r.x.id, onclick: () => openPage(app, r.x.id) }, h('span.so-clip', titleOf(r.x)), h('small', whoWrote(app, r.x) + '，' + time.ago(r.x.changed)))))),
        h('div.notes-list', { key: 'list', ref: (el) => { off = drag(el, { step: STEP, rows: () => book(s).rows, may: () => true, drop: (id, up, before) => move(app, id, up, before) }); } },
          b.rows.map((r) => entry(app, r, { fresh: isNew(r.x, map), busy: writers(r.x, now), sorting }))));
    });
  });
}
function entry(app, r, o) {
  const x = r.x, star = starred(x);
  return h('button.notes-row', { key: x.id, class: ['d' + Math.min(r.d, LEVELS - 1), tint(r.root.x, r.root.i), star && 'star'], data: { id: x.id }, onclick: () => (o.sorting ? pageMenu(app, x.id, null, true) : openPage(app, x.id)), oncontextmenu: (e) => { e.preventDefault(); if (matchMedia('(hover: hover)').matches) pageMenu(app, x.id, e.currentTarget); } },
    o.sorting ? h('span.notes-grip', { 'aria-label': '拖著換位置' }, icon('grip', 18)) : null, x.data.icon ? icon(x.data.icon, r.d ? 16 : 18) : null, h('b.so-clip', titleOf(x)), o.fresh ? h('i.notes-new', { role: 'img', 'aria-label': '有新的' }) : null, h('i.notes-lead'), o.busy.slice(0, 2).map((m) => h('span.notes-pen', { key: m.p, role: 'img', 'aria-label': app.room.nameOf(m.p) + '正在寫' }, avatar(app.room.person(m.p), 28))), h('span.no', { class: !r.d && 'tab' }, String(r.no)));
}
/** 我刪掉的：伺服器留三十天 */
function thrown(app) {
  const b = bin(app), l = app.stage.sheet({ title: '剛刪掉的', body: () => { const all = b.list(); return all.length ? h('div', h('p.so-lead', '只有你刪的會列在這裡，三十天後就真的不見了。'), list(all.map((x) => row({ key: x.i, title: h('span.so-clip', x.t), sub: time.ago(x.at) + (x.n > 1 ? '，連底下的一共 ' + x.n + ' 頁' : ''), chevron: false, end: btn('放回來', app.run(async () => { await b.back(x.i); l.redraw(); app.toast('放回來了'); }), { small: true }) })))) : h('p.so-lead', '都放回去了。'); } });
}
/** 一章一個顏色：自己挑的，或照順序輪 */
export const tint = (x, i = 0) => 't' + (Number.isInteger(x?.data.tone) ? x.data.tone % 8 : i % 8);
let mending = '';
/** 兩個人同時把對方搬進自己底下：大家的畫面都看得到，順手把資料也修好 */
function mend(app, b) { const id = [...b.cut].join(); if (!id || id === mending) return; mending = id; for (const one of b.cut) app.store.save(one, { parent: null }, { force: true }).catch(() => {}); }
async function move(app, id, up, before) {
  const s = app.store, b = book(s), was = b.at(id), list = b.kids(was.up), next = list[list.indexOf(was) + 1]?.x.id || null; if (up && b.below(id).some((r) => r.x.id === up)) return;
  try { await place(s, id, up, before); if (up !== was.up) app.toast(up ? '搬到「' + titleOf(s.get(up)) + '」底下了' : '搬到最外層了', { action: { label: '復原', run: () => place(s, id, was.up, next).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); }
}
export const moveTo = move;
/** 可以搬去哪裡（不能是自己底下，也不能超過四層） */
export const canHold = (b, id, up) => up !== id && !b.below(id).some((r) => r.x.id === up) && (b.at(up)?.d ?? -1) + 1 + reach(b, id) < LEVELS;

/** 還沒有任何一頁：空的目次，先擺幾個可以直接開始的 */
const blank = (app) => h('div.notes-toc.blank', h('div.notes-side', h('h2.notes-mu', '目次'), h('p.notes-n', '還沒有第一頁')), h('div.notes-list', FORMS.map((f, i) => h('button.notes-row.d0', { key: f.id, class: 't' + i, onclick: () => make(app, f, null) }, icon(f.icon, 18), h('b.so-clip', f.name), h('i.notes-lead'), h('span.no.tab', icon('plus', 14))))));

async function make(app, f, parent) {
  const s = app.store, b = book(s), sibs = b.kids(parent).map((r) => r.x), data = { ...(f?.icon ? { icon: f.icon } : {}), ...(parent ? {} : { tone: sibs.length % 8 }) };
  try { const x = await s.add('page', { title: f ? f.title(time.date(s.now())) : '', body: f?.body || '', parent, pos: s.after(sibs), data }); openPage(app, x.id, { edit: true, first: true }); return x; } catch (e) { app.stage.fail(e); return null; }
}
/** 新增一頁：空白，或挑一個範本。縮圖就是那一頁真的樣子 */
export function fresh(app, parent, title) {
  const under = parent && app.store.get(parent), l = app.stage.sheet({ title: under ? '在「' + titleOf(under) + '」底下加一頁' : '新增一頁', body: h('div.notes-forms', [null, ...FORMS].map((f) => h('button', { key: f?.id || 'blank', onclick: app.run(async () => { l.close(); await make(app, f && title ? { ...f, title: () => title } : f || (title ? { title: () => title } : null), parent); }) },
    h('span.notes-thumb', { 'aria-hidden': 'true', 'data-audit': 'off' }, f ? h('span.notes-mini', h('strong', f.name), draw(read(f.body).slice(0, 14), { still: true })) : icon('plus', 22)), h('b', f ? f.name : '空白')))) });
}

/** 在全部的頁裡找：標題先，內文把找到的那一句摘出來 */
export function search(app) {
  let q = '';
  app.page((v) => {
    v.title('找筆記'); const hit = (s, k) => { const low = s.toLowerCase(), i = low.indexOf(k); if (i < 0) return null; const a = Math.max(0, i - 14); return [a ? '…' : '', s.slice(a, i), h('mark', s.slice(i, i + k.length)), s.slice(i + k.length, i + k.length + 40)]; };
    v.draw(() => {
      const k = q.trim().toLowerCase(), b = book(app.store), out = [];
      if (k) for (const r of b.rows) { const inTitle = titleOf(r.x).toLowerCase().includes(k), found = []; let last = ''; for (const [i, x] of read(r.x.body).entries()) { if (x.t === 'h') last = plain(x.s); const t = words(x, true); if (t.toLowerCase().includes(k)) found.push({ i, t: t.replace(/\s+/g, ' '), last: x.t === 'h' ? '' : last }); } if (inTitle || found.length) out.push({ r, inTitle, found }); }
      out.sort((x, y) => y.inTitle - x.inTitle || y.found.length - x.found.length);
      return [h('div', { key: 'find', 'data-audit': 'off' }, finder({ value: q, placeholder: '標題或內文', label: '在全部的頁裡找', oninput: (t) => { q = t; v.redraw(); } })),   // 清除鈕本來就在輸入框裡面
       
        !k ? h('p.notes-hint', '找得到標題、內文、表格和清單裡的字。') : !out.length ? h('p.notes-hint', '沒有一頁寫到「' + q.trim() + '」。') : h('div.notes-hits', out.slice(0, 60).map(({ r, found }) => h('section', { key: r.x.id, class: tint(r.root.x, r.root.i) }, h('button.notes-ref', { onclick: () => openPage(app, r.x.id) }, h('b.so-clip', hit(titleOf(r.x), k) || titleOf(r.x)), h('i.notes-lead'), h('span.no', String(r.no))),
          found.slice(0, 3).map((f) => h('button.s', { key: f.i, onclick: () => openPage(app, r.x.id, { at: f.i }) }, f.last && h('small', f.last), h('span', hit(f.t, k)))), found.length > 3 ? h('p.more', '這一頁還有 ' + (found.length - 3) + ' 處') : null)))];
    });
    setTimeout(() => v.alive && v.body.querySelector('input')?.focus({ preventScroll: true }), 340);
  });
}

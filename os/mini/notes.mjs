// 共享筆記：首頁（書架＋最近的筆記）、四種書架、閱讀頁。編輯在 notes-edit.mjs，版本在 notes-past.mjs，
// 匯入匯出與同步在 notes-sync.mjs，影音整理在 notes-media.mjs。資料的欄位寫在 notes-kit.mjs 檔頭。
import { h, icon, btn, iconBtn, section, list, row, empty, finder, chips, avatar, name, time, css, copy } from '../social/kit.mjs';
import { blobURL } from '../social/media.mjs';
import { md, line, plain, outline, mdReady } from '../social/markdown.mjs';
import { marks, myMark } from './store.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { here } from './here.mjs';
import * as M from './notes-model.mjs';
import { Book, typeOf, byline, who, chooseShelf, editDetails, editShelf } from './notes-kit.mjs';
import { openEditor } from './notes-edit.mjs';

await Promise.all([css(import.meta.url, './notes.css'), mdReady]);
const latest = (a, b) => (b.data.pin ? 1 : 0) - (a.data.pin ? 1 : 0) || b.changed - a.changed;
const PAGE = 40;

/** 右下角那一顆：寫一頁、編輯 */
const fab = (glyph, label, run) => h('button.nt-fab', { onclick: run, 'aria-label': label }, icon(glyph), h('span', label));
const setFab = (v, node) => { v.fab?.remove(); v.fab = node; if (node) v.el.append(node); };

/** 找字：回傳命中的那一小段，關鍵字用淡底標出來 */
function snippet(p, q) {
  const t = M.about(p).text, i = M.fold(t).length === t.length ? M.fold(t).indexOf(q) : t.toLowerCase().indexOf(q); if (i < 0) return t.slice(0, 60);
  const from = Math.max(0, i - 12); return [(from ? '…' : '') + t.slice(from, i), h('mark', t.slice(i, i + q.length)), t.slice(i + q.length, i + q.length + 50)];
}
const thumb = (p) => { const x = p.data.cover || M.about(p).pics.map((s) => s.src || s).find((s) => s.startsWith?.('pic:'))?.slice(4); return x ? h('span.nt-thumb', { key: x, keep: true }, h('img', { alt: '', loading: 'lazy', ref: (el) => blobURL(x).then((u) => { el.src = u; }, () => el.parentNode?.remove()) })) : null; };

export function pageRow(app, book, p, o = {}) {
  const shelf = o.shelf ? book.s.get(p.parent) : null, text = M.about(p).text;
  return h('button.nt-row', { key: p.id, onclick: () => openPage(app, book, p.id), oncontextmenu: (e) => { e.preventDefault(); pageMenu(app, book, p, e.currentTarget); } },
    h('span.nt-row-x', h('b', p.data.pin && icon('pin', 14), name(p.title || '沒有標題', { class: 'so-clip' })), h('small', o.q ? snippet(p, o.q) : [h('time', time.ago(p.changed)), h('span', text || (shelf ? shelf.title : '還沒有內容'))])),
    thumb(p), !app.room.direct && avatar(app.room.person(p.editor || p.author), 24));
}
function pageMenu(app, book, p, anchor, extra = []) {
  const fail = oops(app), run = (f) => () => Promise.resolve(f()).catch(fail);
  app.stage.menu(anchor, [...extra, !locked(app) && { icon: p.data.pin ? 'pin-off' : 'pin', label: p.data.pin ? '取消釘選' : '釘選', run: run(() => app.store.save(p.id, { data: { pin: p.data.pin ? null : true } })) },
    !locked(app) && { icon: 'folder', label: '移到書架', run: run(async () => { const id = await chooseShelf(app, book, p.parent); if (id != null && id !== (p.parent || '')) { await app.store.save(p.id, { parent: id || null, pos: app.store.after(book.in(id)) }); app.toast('移好了'); } }) },
    { icon: 'send', label: '發到聊天', run: run(() => app.share(p)) },
    !locked(app) && (p.author === app.me || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: run(() => dropPage(app, p)) }]);
}
async function dropPage(app, p) {
  if (!await app.stage.confirm({ title: '刪除「' + (p.title || '沒有標題') + '」？', text: '大家都會看不到這一頁。', ok: '刪除', danger: true })) return false;
  await app.store.drop(p.id); app.toast('已刪除', { action: { label: '復原', run: () => app.store.restore(p.id).catch(oops(app)) } }); return true;
}
/** 寫新的一頁；寫完停在那一頁上（FAQ 就回到問題清單，在原地打開） */
function write(app, book, o = {}) {
  let made = null; const e = openEditor(app, book, { ...o, onnew: (id) => { made = id; } });
  e.done.then(() => { if (!made || !app.store.get(made)) return; if (app.store.get(o.parent)?.data.type === 'faq') o.shown?.(made); else openPage(app, book, made); }); return e;
}

// ---------- 首頁 ----------
function home(app, book) {
  let q = '', tag = null, most = PAGE;
  app.page((v) => {
    v.title('共享筆記', { sub: app.room.title });
    v.right(app.more(() => (locked(app) ? [{ icon: 'download', label: '匯出', run: () => sync(app, book) }] : [{ icon: 'folder-plus', label: '新增書架', run: () => addShelf() }, { icon: 'captions', label: '影音轉筆記', run: () => media(app, book) }, { icon: 'refresh', label: '匯入與同步', run: () => sync(app, book) }])));
    const addShelf = async (type) => { const id = await editShelf(app, book, null, type).catch(app.stage.fail.bind(app.stage)); if (id) openShelf(app, book, id); };
    v.draw(() => {
      const pages = book.pages.sort(latest), shelves = book.shelves, tags = book.tags(), ro = locked(app); if (tag && !tags.includes(tag)) tag = null;
      setFab(v, ro || (!pages.length && !shelves.length) ? null : fab('pencil', '寫一頁', () => write(app, book)));
      if (!pages.length && !shelves.length) return [lockBar(app), empty({ icon: 'notebook', title: '一起寫的第一頁', action: ro ? null : { label: '寫一頁', icon: 'pencil', onclick: () => write(app, book) } }),
        ro ? null : section('從這裡開始', list(row({ icon: 'library', tone: 't1', title: '建立書架', sub: 'Wiki・FAQ・設定集', onclick: () => addShelf('wiki') }), row({ icon: 'captions', tone: 't4', title: '影音轉筆記', sub: '字幕變成一頁', onclick: () => media(app, book) }), row({ icon: 'upload', tone: 't6', title: '匯入筆記', sub: 'Obsidian・Markdown', onclick: () => sync(app, book) })))];
      const k = M.fold(q), hits = pages.filter((p) => (!tag || M.about(p).tags.includes(tag)) && (!k || M.fold(p.title).includes(k) || M.about(p).text.toLowerCase().includes(k) || M.about(p).tags.some((t) => M.fold(t).includes(k))));
      const rows = (l) => h('div.so-list.nt-list', l.map((p) => pageRow(app, book, p, { q: k, shelf: true }))), pins = k ? [] : hits.filter((p) => p.data.pin), rest = k ? hits : hits.filter((p) => !p.data.pin);
      return [lockBar(app), finder({ value: q, placeholder: '搜尋筆記', oninput: (t) => { q = t; most = PAGE; v.redraw(); } }),
        tags.length > 1 ? h('div.nt-pad', { key: 'tags' }, chips([[null, '全部'], ...tags.slice(0, 20).map((t) => [t, '#' + t])], tag, (t) => { tag = t; v.redraw(); }, { line: true, label: '標籤' })) : null,
        !k && !tag && shelves.length ? h('section.nt-shelves', { key: 'shelves', 'aria-label': '書架' }, shelves.map((x) => h('button', { key: x.id, onclick: () => openShelf(app, book, x.id) }, h('small', icon(typeOf(x).icon, 15), typeOf(x).name), name(x.title, { class: 'so-clip2' }), h('i', book.in(x.id).length + ' 頁'))), ro ? null : h('button.add', { key: 'add', onclick: () => addShelf(), 'aria-label': '新增書架' }, icon('plus'), h('span', '書架')))
          : !k && !tag && !ro && !app.room.direct ? section(null, { key: 'first' }, list(row({ icon: 'library', tone: 't1', title: '建立書架', sub: 'Wiki・FAQ・設定集', onclick: () => addShelf('wiki') }))) : null,   // 群組的「知識庫」就是這一頁：有筆記了還是看得到從哪裡開始
        pins.length ? section('釘選', { key: 'pins' }, rows(pins)) : null,
        rest.length ? section(k ? rest.length + ' 筆' : pins.length || (shelves.length && !tag) ? '最近' : null, { key: 'rest' }, rows(rest.slice(0, most))) : !pins.length ? empty({ small: true, key: 'none', title: k ? '找不到「' + q.trim() + '」' : '還沒有筆記', action: k && !ro ? { label: '寫這一頁', kind: 'ghost', onclick: () => write(app, book, { title: q.trim() }) } : null }) : null,
        rest.length > most ? h('div.nt-next', btn('更多', () => { most += PAGE; v.redraw(); }, { small: true })) : null];
    });
  });
}

// ---------- 書架 ----------
function openShelf(app, book, id) {
  let q = '', cat = null, most = PAGE; const open = new Set();
  app.page((v) => {
    const s = app.store, get = () => s.get(id);
    const menu = () => { const x = get(); if (!x) return []; const ro = locked(app); return [!ro && { icon: 'pencil', label: '書架名稱', run: () => editShelf(app, book, x).catch(oops(app)) }, !ro && x.data.type === 'wiki' && { icon: 'home', label: '編輯首頁', run: () => editHome() }, !ro && book.in(id).length > 1 && { icon: 'sort', label: '調整順序', run: () => arrange(app, book, id) }, { icon: 'download', label: '匯出', run: () => sync(app, book, id) },
      !ro && app.lead && { icon: 'trash', label: '刪除書架', bad: true, run: async () => { const n = book.in(id).length; if (!await app.stage.confirm({ title: '刪除「' + x.title + '」？', text: n ? '裡面的 ' + n + ' 頁會一起刪掉。想留著，先移到別的書架。' : '這個書架是空的。', ok: '刪除', danger: true })) return; try { await s.drop(id); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(id).catch(oops(app)) } }); } catch (e) { app.stage.fail(e); } } }].map((m) => (m && m.icon === 'home' ? { ...m, icon: 'house' } : m)); };
    v.right(app.more(menu, { share: () => get() }));
    const editHome = async () => { const x = get(), t = await app.stage.ask({ title: '首頁', value: x.body, multi: true, max: 5000, placeholder: '介紹這個 Wiki' }); if (t != null) s.save(id, { body: t }).catch(oops(app)); };
    v.draw(() => {
      const x = get(); if (!x) { setFab(v, null); return empty({ icon: 'folder', title: '這個書架已經刪掉了' }); }
      const type = x.data.type || '', T = typeOf(x), ro = locked(app), all = book.in(id), add = (o = {}) => write(app, book, { parent: id, shown: (n) => { open.add(n); v.redraw(); }, ...o });
      v.title(name(x.title), { big: true, sub: T.name + '・' + all.length + ' 頁' }); setFab(v, ro || !all.length ? null : fab('pencil', T.add, () => add()));
      if (!all.length) return [lockBar(app), type === 'wiki' && x.body && intro(x), empty({ icon: T.icon, title: { '': '這裡還沒有筆記', wiki: '還沒有條目', faq: '大家常問什麼？', lore: '從一個角色開始' }[type], action: ro ? null : { label: T.add, icon: 'pencil', onclick: () => add() } }), type === 'wiki' && !x.body && !ro ? h('div.nt-next', btn('寫首頁介紹', editHome, { small: true })) : null];
      const k = M.fold(q), hits = all.filter((p) => !k || M.fold(p.title).includes(k) || M.about(p).text.toLowerCase().includes(k)), find = all.length > 6 ? finder({ value: q, placeholder: '搜尋' + T.page, oninput: (t) => { q = t; v.redraw(); } }) : null;
      const none = !hits.length ? empty({ small: true, title: '找不到「' + q.trim() + '」' }) : null;
      if (type === 'wiki') { const lost = k ? [] : book.wanted(x);
        return [lockBar(app), find, x.body && !k ? intro(x) : null, none || section(x.body && !k ? '目錄' : null, h('ol.nt-toc', hits.map((p, i) => h('li', { key: p.id }, h('button', { onclick: () => openPage(app, book, p.id), oncontextmenu: (e) => { e.preventDefault(); pageMenu(app, book, p, e.currentTarget); } }, h('i', String(all.indexOf(p) + 1).padStart(2, '0')), h('span', h('b', p.title || '沒有標題'), h('small.so-clip', k ? snippet(p, k) : M.about(p).text || '還沒有內容'))))))),
          lost.length ? section('還沒寫的', { note: null }, h('div.nt-lost', lost.map((t) => h('button', { key: t, disabled: ro, onclick: () => add({ title: t }) }, name(t), icon('plus', 15))))) : null]; }
      if (type === 'faq') return [lockBar(app), find, none || h('div.nt-faq', hits.map((p) => { const on = open.has(p.id) || (k && hits.length < 4); return h('article', { key: p.id, class: on && 'on' },
        h('button.q', { 'aria-expanded': !!on, onclick: () => { open.has(p.id) ? open.delete(p.id) : open.add(p.id); v.redraw(); } }, h('b', p.title || '沒有寫問題'), icon('chevron-down', 18)),
        on && h('div.a', p.body.trim() ? h('div.md', md(p.body, reading(app, book, p))) : h('p.nt-ph', '還沒有人回答'), h('footer', h('small', byline(app, p)), ro ? null : btn(p.body.trim() ? '編輯' : '回答', () => write(app, book, { id: p.id, focus: true }), { small: true }), iconBtn('more', '更多', (e) => pageMenu(app, book, p, e.currentTarget))))); }))];
      if (type === 'lore') { const cats = [...new Set(all.map((p) => p.data.cat).filter(Boolean))]; if (cat && !cats.includes(cat)) cat = null; const shown = hits.filter((p) => !cat || p.data.cat === cat);
        return [lockBar(app), find, cats.length > 1 ? h('div.nt-pad', chips([[null, '全部'], ...cats.map((c) => [c, c])], cat, (c) => { cat = c; v.redraw(); }, { line: true, label: '分類' })) : null, none || h('div.nt-lore', shown.map((p) => h('button', { key: p.id, onclick: () => openPage(app, book, p.id), oncontextmenu: (e) => { e.preventDefault(); pageMenu(app, book, p, e.currentTarget); } },
          h('span.face', { key: 'f' + (p.data.cover || ''), keep: true }, p.data.cover ? h('img', { alt: '', ref: (el) => blobURL(p.data.cover).then((u) => { el.src = u; }, () => {}) }) : h('i', [...(p.title || '？')][0])), h('b.so-clip', name(p.title || '沒有名稱')), h('small.so-clip', [p.data.cat, (p.data.facts || [])[0]?.v || M.about(p).text.slice(0, 24)].filter(Boolean).slice(0, 2).join('・')))))]; }
      const sorted = hits.sort(latest); return [lockBar(app), find, none || h('div.so-list.nt-list', sorted.slice(0, most).map((p) => pageRow(app, book, p, { q: k }))), sorted.length > most ? h('div.nt-next', btn('更多', () => { most += PAGE; v.redraw(); }, { small: true })) : null];
    });
    const intro = (x) => h('div.nt-intro.md', { key: 'intro' }, md(x.body, reading(app, book, { ...x, parent: id, shelf: true })));
  });
}
/** 調整順序：上下移 */
function arrange(app, book, id) {
  const l = app.stage.sheet({ title: '調整順序', body: () => { const all = book.in(id); const go = (i, d) => { const b = all[i + d], c = all[i + d * 2]; app.store.save(all[i].id, { pos: d < 0 ? app.store.between(c, b) : app.store.between(b, c) }, { force: true }).catch(oops(app)); };
    return h('div.so-list.flat', all.map((p, i) => row({ key: p.id, title: p.title || '沒有標題', tag2: true, end: h('span.nt-ud', iconBtn('arrow-up', '往上', () => go(i, -1), { disabled: !i }), iconBtn('arrow-down', '往下', () => go(i, 1), { disabled: i === all.length - 1 })) }))); } });
  const off = app.store.on(() => l.redraw()); l.done.then(off);
}

// ---------- 閱讀 ----------
/** 內文裡的連結、圖片、勾選怎麼動 */
function reading(app, book, p, jump) {
  return {
    img: (x) => book.img(x),
    link: (href) => (href.startsWith('#t=') && jump ? () => jump(+href.slice(3) || 0) : href.startsWith('file:') ? () => app.open('files', href.slice(5)) : null),
    page: (n) => { const to = book.find(n, p.parent); return { missing: !to, run: () => (to ? openPage(app, book, to.id) : locked(app) ? app.toast('還沒有這一頁') : write(app, book, { title: n, parent: p.parent })) }; },
    task: locked(app) || p.shelf ? null : (n, on, at) => check(app, p.id, at, on),
    tag: (t) => search(app, book, t)
  };
}
/** 閱讀時直接打勾：只改那一行；別人同時改了別處就在新的內容上再做一次 */
async function check(app, id, at, on) {
  const s = app.store, was = s.get(id).body.split('\n')[at], flip = (body) => { const L = body.split('\n'); let i = L[at] === was ? at : L.indexOf(was); if (i < 0) return null; L[i] = L[i].replace(/\[[ xX]\]/, on ? '[x]' : '[ ]'); return L.join('\n'); };
  for (let i = 0; i < 4; i++) { const body = flip((i ? s.items.get(id) : s.get(id))?.body || ''); if (body == null) return app.toast('這一項剛剛被改掉了'); try { await s.save(id, { body }); return; } catch (e) { if (e.code !== 'CONFLICT') return app.stage.fail(e); } }
}
const search = (app, book, tag) => app.page((v) => { v.title('#' + tag); v.draw(() => { const l = book.pages.filter((p) => M.about(p).tags.includes(tag)).sort(latest); return l.length ? h('div.so-list.nt-list', l.map((p) => pageRow(app, book, p, { shelf: true }))) : empty({ title: '沒有這個標籤的筆記' }); }); });

export function openPage(app, book, id) {
  const s = app.store; let live = null;
  app.page((v) => {
    const get = () => s.get(id), player = h('div.nt-player');
    let tune = null; const jump = (t) => tune?.(t);
    const edit = (o = {}) => { const was = get(); const e = openEditor(app, book, { id, ...o }); e.done.then(() => renamed(app, book, was, s.get(id))); };
    v.right(iconBtn('list', '目錄', (e) => toc(e.currentTarget), { class: 'nt-toc-b' }), iconBtn('more', '更多', (e) => { const p = get(); if (p) pageMenu(app, book, p, e.currentTarget, [!locked(app) && { icon: 'tag', label: '頁面資料', run: () => editDetails(app, book, p).catch(oops(app)) }, { icon: 'history', label: '版本記錄', run: async () => (await import('./notes-past.mjs')).openPast(app, book, id) }, { icon: 'copy', label: '複製全文', run: async () => app.toast(await copy('# ' + p.title + '\n\n' + p.body) ? '已複製' : '沒有複製成功') }, '-']); }));
    const toc = (at) => app.stage.menu(at, outline(get().body).slice(0, 40).map((x) => ({ label: '\u3000'.repeat(Math.max(0, x.level - Math.min(...outline(get().body).map((y) => y.level)))) + x.text, run: () => v.inner.querySelector(`.nt-body [data-h="${x.n}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) })));
    v.draw(() => {
      const p = get(); if (!p) { setFab(v, null); v.right(); return empty({ icon: 'file-text', title: '這一頁不在了', action: { label: '回上一頁', kind: 'ghost', onclick: () => v.stage.back() } }); }
      if (!live && s.items.has(id) && !locked(app)) live = here(app, id);
      const shelf = s.get(p.parent), writing = (live?.people() || []).filter((x) => x.v?.b), likes = marks(p, 'like'), mine = !!myMark(p, 'like'), from = M.backlinks(p, book.pages, (n, near) => book.find(n, near)), tags = p.data.tags || [], heads = outline(p.body);
      v.title(name(p.title || '沒有標題'), { big: true, sub: [writing.length ? h('span.nt-live', writing.map((x) => who(app, x.id)).join('、') + '正在寫') : byline(app, p), M.count(p.body) > 100 ? '・' + M.count(p.body) + ' 字' : null] });
      v.el.classList.toggle('no-toc', heads.length < 3); v.el.classList.add('nt-read');
      setFab(v, locked(app) ? null : fab('pencil', '編輯', () => edit({ focus: !p.body })));
      return [lockBar(app),
        p.data.cover ? h('button.nt-hero', { key: 'hero' + p.data.cover, 'aria-label': '看封面', keep: true, onclick: () => app.stage.viewer([{ src: () => blobURL(p.data.cover), text: p.title }]) }, h('img', { alt: '', ref: (el) => blobURL(p.data.cover).then((u) => { el.src = u; }, () => {}) })) : null,
        p.data.media ? player : null,
        p.data.facts?.length ? h('dl.nt-facts', { key: 'facts' }, p.data.facts.map((x) => h('div', h('dt', x.k), h('dd', line(x.v, reading(app, book, p)))))) : null,
        p.body.trim() ? h('div.md.nt-body', { key: 'body', onclick: zoom }, md(p.body, reading(app, book, p, jump))) : empty({ small: true, title: '還沒有內容', action: locked(app) ? null : { label: '開始寫', kind: 'ghost', onclick: () => edit({ focus: true }) } }),
        tags.length ? h('div.nt-taglist', { key: 'tags' }, tags.map((t) => h('button', { key: t, onclick: () => search(app, book, t) }, '#' + t))) : null,
        p.body.trim() ? h('div.nt-end', { key: 'end' }, h('button.nt-like', { 'aria-pressed': mine, disabled: locked(app), 'aria-label': '喜歡', onclick: () => s.mark(id, 'like', !mine).catch(oops(app, v.redraw)) }, icon('heart', mine ? 'fill' : undefined), likes.length ? h('span', app.room.direct ? likes.map((m) => who(app, m.p)).join('、') : likes.length + ' 人喜歡') : h('span', '喜歡')), shelf && h('button.nt-in-shelf', { onclick: () => openShelf(app, book, shelf.id) }, icon(typeOf(shelf).icon, 16), name(shelf.title, { class: 'so-clip' }))) : null,
        from.length ? section('提到這一頁', { key: 'from' }, h('div.so-list.nt-list', from.slice(0, 30).map((x) => h('button.nt-row', { key: x.page.id, onclick: () => openPage(app, book, x.page.id) }, h('span.nt-row-x', h('b', name(x.page.title || '沒有標題', { class: 'so-clip' })), h('small', h('span', x.text || M.about(x.page).text))))))) : null];
    });
    /** 點內文的圖看大圖 */
    const zoom = (e) => { const im = e.target.closest?.('img.md-img'); if (!im || e.target.closest('a')) return; const all = [...e.currentTarget.querySelectorAll('img.md-img')].filter((x) => x.src); app.stage.viewer(all.map((x) => ({ src: x.src, text: x.alt })), Math.max(0, all.indexOf(im))); };
    v.on(() => { live?.stop(); tune = null; });
    if (get()?.data.media) import('./notes-media.mjs').then((m) => { if (v.alive) tune = m.player(app, v, player, get()); }, () => {});
  });
}
/** 改了頁名：別頁連到舊名字的，問一次要不要一起改 */
async function renamed(app, book, was, now) {
  if (!was?.title || !now?.title || M.fold(was.title) === M.fold(now.title)) return;
  if (book.pages.some((p) => p.id !== now.id && M.fold(p.title) === M.fold(was.title))) return;   // 還有另一頁叫舊名字，連結本來就該指到那裡
  const hits = book.pages.filter((p) => M.about(p).pages.some((x) => M.fold(x.name) === M.fold(was.title))); if (!hits.length) return;
  if (!await app.stage.confirm({ title: '更新連結？', text: '有 ' + hits.length + ' 頁連到舊名字「' + was.title + '」。', ok: '一起改', cancel: '不用' })) return;
  let bad = 0; for (const p of hits) { try { await app.store.save(p.id, { body: M.relink(p.body, was.title, now.title) }); } catch { bad++; } }
  app.toast(bad ? '有 ' + bad + ' 頁正在被別人改，沒有更新到。' : '連結更新好了');
}
const sync = async (app, book, shelf) => { try { (await import('./notes-sync.mjs')).openSync(app, book, shelf); } catch (e) { app.stage.fail(e); } };
const media = async (app, book) => { try { (await import('./notes-media.mjs')).openMedia(app, book, (id) => openPage(app, book, id)); } catch (e) { app.stage.fail(e); } };

export default {
  open(app, item) {
    const book = new Book(app); home(app, book);
    const x = item && app.store.get(item); if (x) queueMicrotask(() => (x.kind === 'shelf' ? openShelf(app, book, x.id) : openPage(app, book, x.id))); else if (item) app.toast('這一頁已經不在了');
  },
  brief(app) { const p = app.store.list('page').sort((a, b) => b.changed - a.changed)[0]; return p ? '最近：' + (p.title || '沒有標題') : ''; }
};

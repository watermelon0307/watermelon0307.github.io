// 回憶冊：把一段時間編成一本布面精裝的書。先照真的留下來的照片、旅行、記憶和日記排好，每一頁都能改；大家都看過，才裝訂起來。
// 資料見 yearbook/book.mjs；怎麼排 yearbook/compile.mjs；頁面怎麼畫 yearbook/spread.mjs、cover.mjs；翻頁 yearbook/reader.mjs；改一頁 yearbook/edit.mjs。
import { h, paint, icon, btn, iconBtn, row, list, chips, switchRow, empty, css, time } from '../social/kit.mjs';
import { save as saveFile } from '../social/media.mjs';
import { askConsent, runAction } from '../social/actions.mjs';
import { newId } from './collage/desk.mjs';
import { LOOKS } from './collage/paint.mjs';
import { photoImg } from './collage/photos.mjs';
import { outSheet, jpegOf, pack, toMoment } from './collage/out.mjs';
import { pdf } from './diary/pdf.mjs';
import { Bound, pagesOf, frozen, agreed, waitingFor, isBound, boundAt, names, who, stateLine, lookOf, weight, FULL } from './yearbook/book.mjs';
import { paintCover, paintBackCover } from './yearbook/cover.mjs';
import { paintSpread, templateOf, blankPage } from './yearbook/spread.mjs';
import { MOST, letters } from './yearbook/compile.mjs';
import { Reader } from './yearbook/reader.mjs';
import { shot } from './yearbook/shots.mjs';
import { coat, start } from './yearbook/coat.mjs';
import { organise } from './yearbook/pages.mjs';
import { words, letter, photoAt, photos, events, numbers, templates, newPage, fieldsOf, canFlip } from './yearbook/edit.mjs';
import { same as alike } from './merge.mjs';

css(import.meta.url, './yearbook.css');
const people = (app) => app.room.people.map((p) => p.id), titleOf = (x) => x.title || '回憶冊';

// ---------- 書架 ----------
/** 立著的一本：封面、書背那一側的厚度 */
const standing = (app, x, w) => { const b = lookOf(app, x); return h('span.yb-stand', { style: { width: w + 'px', height: Math.round(w * 4 / 3) + 'px', '--cloth': b.cloth, '--thick': Math.min(9, 3 + pagesOf(x).length / 5) + 'px' } }, shot('c' + x.id, JSON.stringify([b.title, b.cover, b.span, b.names]), w, Math.round(w * 4 / 3), (px) => paintCover(b, { px }), 'cover')); };
function shelf(app) {
  const s = app.store, ro = frozen(app); let most = 24; const make = () => start(app, (id) => { openBook(app, id, { fresh: true }); });
  return app.page((v) => {
    v.el.classList.add('yb', 'yb-shelf'); v.title('回憶冊', { sub: app.room.title });
    v.draw(() => {
      const all = s.list('book').sort((a, b) => b.made - a.made), W = v.body.clientWidth || app.stage.root.offsetWidth, wide = W >= 560; v.right(all.length && !ro ? iconBtn('plus', '再編一本', make) : null, app.more());
      if (!all.length) { if (ro) return empty({ icon: 'book', title: '還沒有編過回憶冊', text: '你們現在不是好友，不能編新的一本。' }); const y = time.dayKey(s.now()).slice(0, 4), x = { id: 'none', title: '我們的' + [...y].map((c) => '〇一二三四五六七八九'[+c]).join(''), data: { from: y + '-01-01', to: y + '-12-31', cover: { c: 0, l: 'label' } } }; return h('div.yb-none', { key: 'none' }, standing(app, x, wide ? 236 : 190), h('h2', '一起過的日子，裝訂成一本書'), h('p', '挑一段時間，照片、旅行和寫過的話會先排好。每一頁都能改，大家都看過才裝訂。'), btn('編第一本', make, { kind: 'main' })); }
      const one = all.length === 1, n = one ? 1 : W >= 900 ? 4 : wide ? 3 : 2, side = wide ? 32 : 24, gap = wide ? 36 : 24, w = one ? (wide ? 260 : 216) : Math.floor((W - side * 2 - gap * (n - 1)) / n);
      return [ro && h('p.yb-only', { key: 'ro' }, '你們現在不是好友，只能翻，不能改。'), h('div.yb-books', { key: 'books', class: one && 'one', style: { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, '--side': side + 'px', '--gap': gap + 'px' } }, all.slice(0, most).map((x) => h('button.yb-item', { key: x.id, onclick: () => openBook(app, x.id) }, standing(app, x, w), h('b', { 'data-no-hans': '' }, titleOf(x)), h('small', { 'data-no-hans': '', class: x.data.ask && waitingFor(app, x).includes(app.me) && 'due' }, stateLine(app, x))))), all.length > most && h('div', { key: 'more', style: { textAlign: 'center', marginTop: '24px' } }, btn('再看一些', () => { most += 24; v.redraw(); }, { kind: 'text' }))];
    });
  });
}

// ---------- 一本 ----------
function openBook(app, id, { instant = false, fresh = false } = {}) {
  const s = app.store, stage = app.stage, get = () => s.get(id), ro = frozen(app); if (!get()) { app.toast('那一本已經拿掉了'); return null; }
  const asked = () => { const x = get(); return !!x?.data.ask && waitingFor(app, x).includes(app.me); }, locked = () => ro || !get() || isBound(app, get());
  const book = new Bound(app, get, { edit: !locked() && !asked() });

  // ---------- 改 ----------
  const change = async (patch, o) => {
    const x = get(); if (!x) { app.toast('這一本已經拿掉了'); return false; } if (isBound(app, x)) { app.toast('已經裝訂好了，要改的話先拆開'); return false; }
    if (patch.data) { const next = { ...x.data, ...patch.data }; if (weight(next) > FULL && weight(next) > weight(x.data)) { app.toast('這一本放滿了，先拿掉一些頁面或字。'); return false; } } await s.save(id, patch, o); return true;
  };
  const page = (pid) => { const p = get()?.data['p:' + pid]; return p ? { ...p, id: pid } : null; }, strip = (p) => { const o = { ...p }; delete o.id; for (const k in o) if (o[k] == null || o[k] === '' || (Array.isArray(o[k]) && !o[k].length)) delete o[k]; return o; }, same = (a, b) => alike(strip(a || {}), strip(b || {}));
  /** 改一頁：對方同時改了同一頁，就拿最新的那一頁再套一次我改的欄位 */
  const put = async (pid, fn, say) => {
    for (let i = 0; i < 4; i++) {
      const old = page(pid); if (!old) { app.toast('這一頁剛剛被拿掉了'); return false; } const next = fn(structuredClone(old)); if (!next) { app.toast('這張照片剛剛被換掉了'); return false; } if (same(old, next)) return true;
      try { if (!(await change({ data: { ['p:' + pid]: strip(next) } }))) return false; } catch (e) { if (e.code === 'CONFLICT' && i < 3) continue; throw e; }
      if (say) app.toast(say, { action: { label: '復原', run: () => change({ data: { ['p:' + pid]: strip(old) } }, { force: true }).catch(stage.fail) } }); return true;
    }
    return false;
  };
  const zAt = (ps, i) => { const a = ps[i - 1], b = ps[i]; return a && b ? (a.z + b.z) / 2 : a ? a.z + 1024 : b ? b.z - 1024 : 1024; };
  const insert = async (p, after) => { const ps = pagesOf(get()); if (ps.length >= MOST) { app.toast('一本最多 ' + MOST + ' 個跨頁'); return null; } const i = ps.findIndex((q) => q.id === after), at = i < 0 ? Math.max(0, ps.findIndex((q) => q.t === 'end') < 0 ? ps.length : ps.findIndex((q) => q.t === 'end')) : i + 1, pid = newId(); if (!(await change({ data: { ['p:' + pid]: strip({ ...p, z: zAt(ps, at) }) } }))) return null; jump(pid); return pid; };
  const c = { app, id, get, book, change, page, put, insert, locked,
    copy: async (pid) => { const p = page(pid); return p ? insert(p, pid) : null; },
    remove: async (pid) => { const p = page(pid); if (p && await change({ data: { ['p:' + pid]: null } })) app.toast('拿掉一頁', { action: { label: '復原', run: () => change({ data: { ['p:' + pid]: strip(p) } }).then(() => jump(pid)).catch(stage.fail) } }); },
    moveTo: async (pid, to) => { const ps = pagesOf(get()), p = ps.find((q) => q.id === pid); if (!p) return; const rest = ps.filter((q) => q !== p), z = zAt(rest, to), near = rest[to - 1] && rest[to] && Math.abs(rest[to].z - rest[to - 1].z) < .01; if (near) { rest.splice(to, 0, p); await change({ data: Object.fromEntries(rest.map((q, i) => ['p:' + q.id, strip({ ...q, z: (i + 1) * 1024 })])) }, { force: true }); } else await put(pid, (q) => ({ ...q, z })); }
  };

  // ---------- 畫面 ----------
  let r = null, v = null, bar = () => {}; const jump = (pid) => { setTimeout(() => { const i = book.at(pid); if (i >= 0 && r) r.go(i, 0); }, 30); };
  const slot = (i) => { const p = book.page(r.i), q = p && r.cache.get(r.i)?.c?.hits?.find((x) => x.k === 'ph' && x.i === i); return q || null; };
  const EDIT = { ph: (p, q) => photoAt(c, p.id, q.i, q), cap: (p, q) => photoAt(c, p.id, q.i, slot(q.i)), ev: (p) => events(c, p.id), nu: (p) => numbers(c, p.id), say: (p, q) => letter(c, q.i, p.id) };
  const tap = (i, q) => { const p = book.page(i); if (!p) return null; if (!book.edit) { if (q.k === 'say' && q.i === app.me && !locked()) return { label: '寫我的這一頁', run: () => letter(c, app.me, p.id) }; if (q.k !== 'ph' || !(p.ph || [])[q.i]) return null; return { label: '放大看' + ((p.ph[q.i].s && '：' + p.ph[q.i].s) || '照片'), run: () => look(p, q.i) }; } return { label: q.label, run: () => (EDIT[q.k] ? EDIT[q.k](p, q) : words(c, p.id, q.k)) }; };
  const look = async (p, i) => { try { const all = (p.ph || []).filter((x) => x?.b); stage.viewer(await Promise.all(all.map(async (x) => ({ src: (await photoImg(x.b)).src, text: x.s || '' }))), i); } catch (e) { stage.fail(e); } };
  const setMode = (on) => { const pid = book.page(r.i)?.id, i = r.i, last = i >= book.count() - 1; book.edit = on; r.go(pid ? Math.max(1, book.at(pid)) : last ? book.count() - 1 : Math.min(i, book.count() - 1), r.side, { now: true }); v.redraw(); bar(); };

  return app.push((view) => {
    v = view; let was = isBound(app, get()), told = false; v.el.classList.add('yb', 'yb-open'); r = new Reader({ count: () => book.count(), face: (i) => book.face(i), sig: (i) => book.sig(i), paint: (i, px) => book.paint(i, px), hit: tap, cloth: () => book.st.cloth, text: (i) => book.text(i), label: (i, side) => book.label(i, side, r?.both), editing: () => book.edit, bare: (i, side) => book.bare(i, side), onturn: () => { bar(); if (fresh && !told && book.page(r.i)) { told = true; v.redraw(); } } });
    const note = h('div.yb-note'), turn = h('div.yb-turn'), tools = h('div.yb-tools'), root = h('div.yb-read', note, r.el, turn, tools); const ob = new ResizeObserver(() => { const w = v.el.offsetWidth, hh = v.el.offsetHeight; v.el.classList.toggle('flat', w >= 700 && hh < 640); }); ob.observe(v.el); v.on(() => ob.disconnect()); v.on(() => r.close());
    v.on(s.on(() => { const x = get(); if (!x) { v.redraw(); return; } const out = isBound(app, x); if (out && !was) { book.edit = false; r.go(0, 1); app.toast('裝訂好了'); } else if (!out && was && !ro) app.toast('拆開了，可以改'); was = out; if (out) book.edit = false; r.refresh(); v.redraw(); bar(); }));
    const sign = stage.run(async () => { const blank = !get(); if (blank) return; await s.mark(id, 'agree'); if (!isBound(app, get())) app.toast('你看過了'); });

    bar = () => {
      if (!v.alive || !get()) return; const i = r.i, p = book.page(i), ch = p && book.chapter(i);
      paint(turn, iconBtn('chevron-left', '上一頁', () => r.prev(), { disabled: !r.can(-1), key: 'prev' }), h('button.yb-where', { key: 'where', 'aria-label': book.label(i, r.side, r.both) + '，看全部頁面', onclick: () => overview() }, h('b', book.label(i, r.side, r.both)), ch && p.t !== 'chapter' ? h('span.so-clip', { 'data-no-hans': '' }, ch) : null), iconBtn('chevron-right', '下一頁', () => r.next(), { disabled: !r.can(1), key: 'next' }));
      const t = p && templateOf(p.t), off = !p; paint(tools, book.edit ? [tool('版型', 'columns', () => templates(c, p.id), off || ['index', 'end', 'faces'].includes(p.t)), tool('照片', 'image', () => (p.t === 'faces' ? own(p) : photos(c, p.id, slot)), off || !t.max), tool('寫字', 'type', () => (p.t === 'faces' ? own(p) : words(c, p.id)), off || (p.t !== 'faces' && !fieldsOf(p.t).length)), tool('這一頁', 'file', (e) => pageMenu(e.currentTarget, p), off), tool('封面', 'book', () => coat(c), false, i <= 1 || i >= book.count() - 2)] : []);
      tools.hidden = !book.edit;
    };
    /** 寫給對方的那幾頁：找到有我名字的那一頁 */
    const own = (p) => { if ((p.who || []).includes(app.me)) return letter(c, app.me, p.id); const q = book.pages.find((y) => y.t === 'faces' && (y.who || []).includes(app.me)); if (!q) return app.toast('這一頁是他們寫的'); jump(q.id); return letter(c, app.me, q.id); };
    const pageMenu = (el, p) => { const ps = book.pages, k = ps.findIndex((q) => q.id === p.id); stage.menu(el, [canFlip(p.t) && { icon: 'flip-horizontal', label: '左右對調', run: stage.run(() => put(p.id, (q) => ({ ...q, m: q.m ? undefined : 1 }))) }, { icon: 'plus', label: '在後面加一頁', run: () => newPage(c, p.id) }, { icon: 'copy', label: '複製這一頁', run: stage.run(() => c.copy(p.id)) }, k > 0 && { icon: 'arrow-left', label: '往前搬', run: stage.run(async () => { await c.moveTo(p.id, k - 1); jump(p.id); }) }, k < ps.length - 1 && { icon: 'arrow-right', label: '往後搬', run: stage.run(async () => { await c.moveTo(p.id, k + 1); jump(p.id); }) }, { icon: 'trash', label: '拿掉這一頁', bad: true, run: stage.run(() => c.remove(p.id)) }].filter(Boolean)); };
    const overview = () => { if (locked() || !book.edit) return glance(app, book, r); return organise(c, book.page(r.i)?.id || null, (pid) => jump(pid)); };
    const menu = () => { const x = get(), out = isBound(app, x), mine = app.lead || x.author === app.me; return [!locked() && { icon: 'grid', label: '全部頁面', sub: '換順序、加一頁', run: () => { if (!book.edit) setMode(true); overview(); } }, !locked() && { icon: 'palette', label: '照片色調', run: () => tones(c, r) }, !locked() && { icon: 'sparkles', label: '請 AI 寫章節', run: stage.run(() => byAI(c)) }, !ro && { icon: 'history', label: '以前的版本', run: stage.run(() => past(c)) }, out && !ro && { icon: 'lock-open', label: '拆開重新編', sub: '改好之後，要再一起看過', run: stage.run(async () => { if (!(await stage.confirm({ title: '拆開這一本？', text: '拆開之後可以改，改好要每個人再看過一次。', ok: '拆開' }))) return; await s.save(id, { data: { ask: null, need: null } }, { force: true }); setMode(true); }) }, !ro && mine && { icon: 'trash', label: '刪掉這一本', bad: true, run: stage.run(async () => { if (!(await stage.confirm({ title: '刪掉《' + titleOf(x) + '》？', text: '大家那邊也會一起不見。', ok: '刪掉', danger: true }))) return; await s.drop(id); v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(stage.fail) } }); }) }].filter(Boolean); };

    v.draw(() => {
      const x = get(); if (!x) { v.title('回憶冊'); v.right(null); v.foot(null); return empty({ icon: 'book', title: '這一本已經拿掉了', text: '可能是剛剛被刪掉的。', action: { label: '回到書架', onclick: () => v.close(), kind: 'soft' } }); }
      const out = isBound(app, x), mine = agreed(app, x).includes(app.me), left = waitingFor(app, x), open = !ro && !out; v.title(titleOf(x), { sub: stateLine(app, x) });
      v.right(open ? iconBtn(book.edit ? 'eye' : 'pencil', book.edit ? '從頭讀一遍' : '回去改', () => { if (book.edit) { setMode(false); r.go(0, 1); } else setMode(true); }) : null, iconBtn('send', '傳出去', () => share(c, r)), app.more(menu));
      v.foot(!open ? null : !x.data.ask ? btn('送去裝訂', stage.run(() => toBind(c)), { kind: 'main', block: true, key: 'ask' }) : mine ? btn('發一張卡片去提醒', stage.run(() => app.share(x, '《' + titleOf(x) + '》等你看過')), { kind: 'soft', block: true, key: 'nag', disabled: !left.length && people(app).length < 2 }) : btn('看過了，可以裝訂', sign, { kind: 'main', block: true, key: 'sign' }));
      paint(note, ro && !out ? h('p', { key: 'n' }, '你們現在不是好友，這一本停在這裡。') : open && x.data.ask && !mine ? h('p', { key: 'n' }, names(app, agreed(app, x)) + '看過了。翻一遍再決定，要改也可以。') : open && book.edit && fresh && told ? h('p', { key: 'n' }, '點照片或字就能改。') : null); return root;
    });
    bar();
  }, null, { instant });
}
const tool = (label, glyph, fn, disabled, on) => h('button.yb-tool', { key: label, onclick: fn, disabled: !!disabled, class: on && 'on' }, icon(glyph), h('span', label));
/** 只是要看：全部頁面攤開，點了就翻過去 */
function glance(app, book, r) { const l = app.stage.sheet({ title: '全部頁面', full: true, body: () => { const w = Math.floor((Math.min(app.stage.root.offsetWidth, 560) - 40 - 12) / 2); return h('div.yb-grid', { style: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } }, book.pages.map((p, i) => h('button.yb-tile', { key: p.id, 'aria-current': r.i === i + 2 ? 'true' : null, 'aria-label': '第 ' + book.no(i + 2) + ' 頁，' + (p.h || templateOf(p.t).name), onclick: () => { l.close(); r.go(i + 2, 0); } }, shot('s', book.sig(i + 2), w, Math.round(w * 2 / 3), (px) => book.paint(i + 2, px)), h('span', h('b', String(book.no(i + 2))), h('i.so-clip', p.h || templateOf(p.t).name))))); } }); return l; }

// ---------- 裝訂 ----------
/** 誰要看過：兩個人就是兩個人；十二人以內的群組是現在在的每個人；更大的群組是動過這一本的人 */
function readers(app, x) { const all = people(app); if (app.room.direct || all.length <= 12) return all; const on = new Set([app.me, x.author, x.editor, ...Object.keys(x.data).filter((k) => k.startsWith('say:')).map((k) => k.slice(4)), ...pagesOf(x).flatMap((p) => (p.ph || []).map((q) => q.by))]); return all.filter((p) => on.has(p)); }
async function toBind({ app, get, change }) {
  const x = get(); if (!x) return; const ps = pagesOf(x), ctx = { say: (q) => x.data['say:' + q] }; if (!ps.some((p) => !blankPage(p, ctx) && !['index', 'end'].includes(p.t))) return app.toast('裡面還是空的，先放幾頁'); const need = readers(app, x), rest = need.filter((p) => p !== app.me), quiet = ps.filter((p) => p.t === 'faces').flatMap((p) => p.who || []).filter((p) => people(app).includes(p) && !x.data['say:' + p]), hollow = ps.filter((p) => blankPage(p, ctx) && p.t !== 'faces').length; let card = true;
  const l = app.stage.sheet({ title: '送去裝訂', body: () => [h('p.so-lead', rest.length ? names(app, rest) + '看過、按了同意，這一本就裝訂起來。' : '再一個人看過，這一本就裝訂起來。'), h('p.so-note', { style: { margin: '8px 0 0' } }, '在那之前誰改了什麼，大家都要再看一次。'),
    quiet.length || hollow ? h('div.yb-todo', { key: 'todo' }, quiet.length ? h('p', icon('pen'), (quiet.includes(app.me) ? (quiet.length > 1 ? '你和' + names(app, quiet.filter((p) => p !== app.me)) : '你') : names(app, quiet)) + '還沒寫自己的那一頁') : null, hollow ? h('p', icon('file'), hollow + ' 個跨頁是空的，裝訂時會跳過') : null) : null, h('div', { style: { marginTop: '16px' } }, list(switchRow({ title: '發一張卡片到聊天', sub: '點了就能打開這一本', on: card, onchange: (on) => { card = on; } })))],
  foot: btn('送去裝訂', app.stage.run(async () => { if (!(await change({ data: { ask: { by: app.me, at: Date.now() }, need } }, { force: true }))) return; l.close(); if (card) await app.share(get(), '《' + titleOf(get()) + '》編好了，等你看過'); else app.toast('送出去了'); }), { kind: 'main', block: true }) }); return l;
}

// ---------- 傳出去 ----------
const bytesOf = (data) => Uint8Array.from(atob(data.split(',')[1]), (ch) => ch.charCodeAt(0));
/** 出去的那一份：空著的頁跳過，沒有編輯用的提示 */
const clean = (c) => new Bound(c.app, c.get, { edit: false });
/** 攤開的書皮：封底、書背、封面 */
async function jacket(b, px) { const o = document.createElement('canvas'); o.width = px; o.height = Math.round(px * 2 / 3); const g = o.getContext('2d'), l = await paintBackCover(b, { px: px / 2 }), r = await paintCover(b, { px: px / 2 }); g.drawImage(l, 0, 0, px / 2, o.height); g.drawImage(r, px / 2, 0, px / 2, o.height); l.width = r.width = 1; return o; }
function share(c, r) {
  const { app, get } = c, x = get(), b = clean(c), pid = c.book.page(r.i)?.id, i = pid ? b.at(pid) : r.i, face = r.i <= 0 ? 0 : i < 0 ? 0 : Math.min(i, b.count() - 1), name = titleOf(x) + (face ? ' ' + b.label(face, 0, true) : '');
  return outSheet(app, { title: '傳出去', name, item: x, wide: face > 0, card: isBound(app, x) ? '點了可以翻這一本' : '點了可以一起編', make: () => (face === 0 ? paintCover(b.st, { px: 1500 }) : b.face(face) === 'back' ? paintBackCover(b.st, { px: 1500 }) : b.paint(face, 2600)), more: [{ key: 'pdf', icon: 'printer', title: '整本存成 PDF', sub: '封面到封底，可以印出來', run: () => toPDF(c) }, { key: 'many', icon: 'images', title: '挑幾頁發到朋友圈', sub: '最多九張', run: () => { setTimeout(() => several(c), 260); } }] });
}
async function toPDF(c) {
  const { app } = c, b = clean(c), out = [], n = b.count() - 1; let stop = false, done = 0; const l = app.stage.sheet({ title: '正在做成 PDF', onClose: () => { stop = stop || done < n; }, body: () => [h('div.yb-prog', { key: 'p' }, h('i', { style: { transform: `scaleX(${done / n})` } })), h('p.so-note', { key: 't', 'aria-live': 'polite' }, '第 ' + Math.min(n, done + 1) + ' 個跨頁，一共 ' + n + ' 個')] });
  const add = async (cv) => { const p = jpegOf(cv, { side: 2000, bytes: 1100000 }); cv.width = 1; out.push({ jpeg: bytesOf(p.data), w: p.w, h: p.h }); done++; if (l.open) l.redraw(); await new Promise((ok) => setTimeout(ok, 0)); };
  try { await add(await jacket(b.st, 2000)); for (let i = 1; i < b.count() - 1 && !stop; i++) { const p = b.page(i); await add(p ? await paintSpread(p.t === 'end' ? { ...p, d: b.st.bound } : p, b.st, { px: 2000, print: true, ...b.opts(p, i), edit: false }) : await b.paint(i, 2000)); } } catch (e) { stop = true; l.close(); throw e; }
  if (stop) { app.toast('先不做了'); return false; } const name = titleOf(c.get() || {}), file = pdf(out, { title: name, size: [850.39, 566.93] }); const m = app.stage.sheet({ title: 'PDF 好了', body: () => [h('p.so-lead', name + '，' + n + ' 個跨頁，' + (file.size / 1e6).toFixed(1) + ' MB。'), h('p.so-note', { style: { margin: '8px 0 0' } }, '每一頁是橫的攤開頁，印的時候選「實際大小」或「縮放到紙張」。')], foot: btn('存起來', app.stage.run(async () => { await saveFile(file, name + '.pdf', 'application/pdf'); m.close(); }), { kind: 'main', block: true }) }); l.close(); return false;
}
/** 挑幾個跨頁去發動態 */
function several(c) {
  const { app } = c, b = clean(c), at = []; const l = app.stage.sheet({ title: '挑幾頁', full: true, body: () => { const w = Math.floor((Math.min(app.stage.root.offsetWidth, 560) - 40 - 12) / 2), all = [0, ...b.pages.map((_, i) => i + 2)]; return h('div.yb-grid', { style: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } }, all.map((i) => { const k = at.indexOf(i); return h('button.yb-tile.pick', { key: 'k' + i, 'aria-pressed': k >= 0, 'aria-label': i ? b.name(i) : '封面', onclick: () => { if (k >= 0) at.splice(k, 1); else if (at.length >= 9) return app.toast('最多九張'); else at.push(i); l.redraw(); foot(); return null; } }, i ? shot('s', b.sig(i), w, Math.round(w * 2 / 3), (px) => b.paint(i, px)) : h('span.yb-c', { style: { height: Math.round(w * 2 / 3) + 'px' } }, shot('s', b.sig(0), Math.round(w / 2), Math.round(w * 2 / 3), (px) => paintCover(b.st, { px }))), k >= 0 ? h('em', String(k + 1)) : null, h('span', h('i.so-clip', i ? b.name(i) : '封面'))); })); } }), foot = () => l.foot(btn(at.length ? '拿這 ' + at.length + ' 張去發' : '先挑幾張', app.stage.run(async () => { const cs = []; for (const i of at) cs.push(i ? await b.paint(i, 2000) : await paintCover(b.st, { px: 1200 })); const media = pack(cs); cs.forEach((o) => { o.width = 1; }); l.close(); await toMoment(app, media); }), { kind: 'main', block: true, disabled: !at.length })); foot(); return l;
}

// ---------- 照片色調、以前的版本、AI ----------
function tones(c, r) {
  const { app, book } = c, p = book.page(r.i)?.ph?.length ? book.page(r.i) : book.pages.find((q) => q.ph?.length); if (!p) return app.toast('還沒有照片'); const w = Math.floor((Math.min(app.stage.root.offsetWidth, 560) - 40 - 16) / 2);
  const l = app.stage.sheet({ title: '照片色調', full: true, body: () => [h('p.so-note', { style: { margin: '0 0 12px' } }, '整本一起換，看起來會是同一卷底片拍的。'), h('div.yb-tpls', LOOKS.map(([k, n]) => h('button', { key: k || 'raw', 'aria-pressed': (c.get()?.data.look || '') === k, onclick: app.stage.run(async () => { if (await c.change({ data: { look: k || null } }, { force: true })) l.close(); }) }, shot('l' + k, k + JSON.stringify(p.ph) + book.st.cloth, w, Math.round(w * 2 / 3), (px) => paintSpread(p, { ...book.st, look: k }, { px })), h('span', n))))] }); return l;
}
async function past(c) {
  const { app, id, get, change } = c, all = await app.store.past(id); if (!all.length) return app.toast('還沒有以前的版本'); const l = app.stage.sheet({ title: '以前的版本', body: () => list(all.map((o) => row({ key: o.ver, icon: 'history', title: time.at(o.at), sub: who(app, o.editor) + '改的，' + pagesOf(o).length + ' 個跨頁', onclick: app.stage.run(async () => { if (!(await app.stage.confirm({ title: '換回這個版本？', text: '現在的樣子也會留在這裡，隨時可以再換回來。', ok: '換回去' }))) return; const now = get(); if (!now) return; const data = { ...o.data, ask: null, need: null }; for (const k in now.data) if (!(k in data)) data[k] = null; if (await change({ title: o.title, data }, { force: true })) { l.close(); app.toast('換回去了'); } }) }))) }); return l;
}
async function byAI(c) {
  const { app, get, change } = c, x = get(), room = app.host.at; if (!(await askConsent(app.stage, { room, feature: 'memoir' }))) return; let tone = 'plain'; const pick = app.stage.sheet({ title: '請 AI 寫章節', body: () => [h('p.so-lead', '只讀這段時間、大家都同意的內容，一章寫一段開頭。寫好先給你看，再決定要不要放進去。'), h('div', { style: { marginTop: '16px' } }, chips([['plain', '平實'], ['warm', '溫柔'], ['light', '輕鬆一點']], tone, (k) => { tone = k; pick.redraw(); }, { label: '口氣' }))], foot: btn('開始寫', () => pick.close('ok'), { kind: 'main', block: true }) }); if ((await pick.done) !== 'ok') return;
  const r = await runAction(app.stage, 'memoir', { scope: room, title: '寫回憶冊的章節', about: '《' + titleOf(x) + '》，' + lookOf(app, x).span, payload: { room, from: new Date(time.fromKey(x.data.from)).toISOString(), to: new Date(time.fromKey(x.data.to) + 864e5).toISOString(), tone } }); const got = (r?.data?.chapters || []).filter((q) => q?.text); if (!r || (!got.length && !r.text)) return; const chs = got.length ? got : [{ title: '', text: r.text }], slots = pagesOf(get()).filter((p) => p.t === 'chapter'), find = (q, i) => slots.find((p) => p.h && q.title && (q.title.includes(p.h) || p.h.includes(q.title))) || (slots.length === chs.length ? slots[i] : null), on = new Set(chs.map((_, i) => i));
  const l = app.stage.sheet({ title: '寫好了', full: true, body: () => list(chs.map((q, i) => row({ key: i, wrap: true, title: q.title || '一段話', sub: q.text, checked: on.has(i), onclick: () => { if (on.has(i)) on.delete(i); else on.add(i); l.redraw(); } }))), foot: btn('放進書裡', app.stage.run(async () => { const data = {}, ps = pagesOf(get()); let tail = ps.filter((p) => p.t !== 'end').at(-1)?.z || 1024, room = MOST - ps.length; const end = ps.find((p) => p.t === 'end')?.z ?? tail + 4096;
    // 短的寫在章名旁邊；長的接在章名後面，自己一頁
    chs.forEach((q, i) => { if (!on.has(i)) return; const p = find(q, i), text = String(q.text).trim(); if (p && [...text].length <= 170) { const { id: k, ...rest } = p; data['p:' + k] = { ...rest, s: text }; return; } const k = p ? ps.indexOf(p) : -1, a = p ? p.z : tail, b = p ? ps[k + 1]?.z ?? a + 1024 : Math.max(end, tail + 1), all = letters(text, p ? '' : [...(q.title || '')].slice(0, 40).join('')).slice(0, Math.max(0, room)); room -= all.length; all.forEach((y, j) => { data['p:' + newId()] = { ...y, z: a + (b - a) * (j + 1) / (all.length + 1) }; if (!p) tail = a + (b - a) * (j + 1) / (all.length + 1); }); }); if (!Object.keys(data).length) return l.close(); const old = Object.fromEntries(Object.keys(data).map((k) => [k, get().data[k] ?? null])); if (await change({ data })) { l.close(); app.toast('放進去了', { action: { label: '復原', run: () => change({ data: old }, { force: true }).catch(app.stage.fail) } }); } }), { kind: 'main', block: true }) });
}

export default {
  async open(app, item) { shelf(app); if (!item) return; if (app.store.get(item)) openBook(app, item, { instant: true }); else app.toast('那一本已經拿掉了'); },
  brief(app) { const x = app.store.list('book').sort((a, b) => b.changed - a.changed)[0]; return !x ? '還沒有編過' : '《' + titleOf(x) + '》' + (isBound(app, x) ? '，' + time.date(boundAt(x)) + '裝訂' : stateLine(app, x)); }
};

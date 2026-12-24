// 一頁：閱讀和編輯是同一張紙。閱讀時像印好的書頁，誰都可以打勾、挑版本；按「編輯」就在原地開始寫。
import { h, icon, iconBtn, btn, textBtn, avatar, list, row, segmented, stepper, empty, pic, paint, time, copy } from '../../social/kit.mjs';
import { pid, prefs } from '../../social/net.mjs';
import { blobURL, putBlob, pickPhotos, save } from '../../social/media.mjs';
import { crop } from '../../social/crop.mjs';
import { book, place, starred, LEVELS } from './tree.mjs';
import { read, write, heads, plain, words, links, key, count } from './md.mjs';
import { draw, settled } from './look.mjs';
import { Session, patch, writers } from './session.mjs';
import { Editor } from './edit.mjs';
import { history, keep } from './past.mjs';
import { exportPage } from './out.mjs';
import { bin } from './bin.mjs';
import { titleOf, tint, seen, fresh, moveTo, canHold } from './index.mjs';

/** 字的樣子：每個人自己的，跟著帳號走 */
export const type = () => ({ face: 'serif', size: 17, ...prefs.peek('notes.type', {}) });
const ICONS = { 'book-open': '書', bookmark: '書籤', feather: '羽毛筆', lightbulb: '點子', 'list-checks': '清單', clipboard: '記錄板', calendar: '日曆', map: '地圖', 'map-pin': '地點', plane: '飛機', luggage: '行李', compass: '指南針', house: '家', sofa: '沙發', key: '鑰匙', utensils: '餐具', coffee: '咖啡', cake: '蛋糕', cookie: '餅乾', 'shopping-bag': '購物袋', wallet: '錢包', receipt: '收據', gift: '禮物', heart: '愛心', users: '大家', drama: '戲', music: '音樂', film: '電影', camera: '相機', palette: '調色盤', gamepad: '遊戲', graduation: '學位帽', pen: '筆', leaf: '葉子', flower: '花', cat: '貓', dog: '狗', sun: '太陽', moon: '月亮', star: '星星', door: '門' };

export async function openPage(app, id, o = {}) {
  const s = app.store; if (!s.get(id)) { app.toast('這一頁已經不在了'); return; }
  const ses = await Session.of(app, id), look = seen(app.room.id); let mode = 'read', ed = null, memo = { b: [] }, stuck = false, lit = null;
  const blocks = () => (memo.t === ses.text ? memo.b : (memo = { t: ses.text, b: read(ses.text) }).b);
  const mine = (x) => x.author === pid() || app.lead;
  app.push((v) => {
    const page = () => s.get(id), title = () => ses.title || titleOf(page());
    const bar = () => {
      const r = book(s).at(id), x = page();
      if (mode === 'edit') { v.title(title(), { sub: says() }); v.right(textBtn('完成', () => finish())); return; }
      v.title(stuck ? title() : r?.d ? titleOf(r.root.x) : app.config.name || '共享筆記', { sub: stuck ? '' : r ? '第 ' + r.no + ' 頁' : '' });
      v.right(x ? [iconBtn('bookmark', starred(x) ? '拿掉書籤' : '夾一個書籤', app.run(() => s.mark(id, 'star', !starred(x))), { on: starred(x), fill: starred(x) }), iconBtn('more', '更多', (e) => pageMenu(app, id, e.currentTarget, false, { edit: () => start(), leave: () => v.close() }))] : null);
    };
    const says = () => { const who = writers(s.items.get(id), s.now()).map((m) => app.room.nameOf(m.p)); return ses.state === 'off' ? '沒有網路，先存在這台' : ses.state === 'stop' ? ses.why : ses.state === 'gone' ? '這一頁被刪掉了' : who.length ? who.join('、') + '也在寫' : ses.state === 'ok' ? '存好了' : '正在存'; };
    const foot = () => {
      if (mode === 'edit') { v.foot(ed.feet()); v.f?.classList.add('notes-tools'); return; } v.f?.classList.remove('notes-tools');
      const b = book(s), r = b.at(id); if (!r) { v.foot(); return; }
      const step = (n) => { const t = b.rows[b.rows.indexOf(r) + n]; return iconBtn(n < 0 ? 'chevron-left' : 'chevron-right', n < 0 ? '上一頁' : '下一頁', () => turn(t.x.id, n), { disabled: !t, class: 'fit' }); };
      v.foot(step(-1), iconBtn('list', '這一頁的大綱', () => outline(), { class: 'fit' }), btn('編輯', () => start(), { icon: 'pen', kind: 'main' }), iconBtn('type', '字的大小', () => letters(app), { class: 'fit' }), step(1)); v.f.classList.add('notes-feet');
    };
    const turn = (to, n) => openPage(app, to, { turn: n });
    const start = (at) => { mode = 'edit'; const top = at ?? near(); ed = new Editor({ app, v, ses, id, foot, bar }); ed.open(top, !!o.first); v.el.classList.add('notes-editing'); v.guard(async () => { finish(); return false; }); bar(); foot(); v.redraw.now(); ed.placed(top); };
    const finish = () => { if (mode !== 'edit') return; const at = ed.leave(); mode = 'read'; ed = null; o.first = false; v.guard(null); v.el.classList.remove('notes-editing', 'notes-typing', 'notes-kb'); bar(); foot(); v.redraw.now(); go(at, false); ses.send(); };
    /** 現在看到的是第幾塊：開始編輯的時候停在同一個地方 */
    const near = () => { const top = v.body.getBoundingClientRect().top + 90; for (const el of v.body.querySelectorAll('[data-at]')) if (el.getBoundingClientRect().bottom > top) return +el.dataset.at; return 0; };
    const go = (i, smooth = true) => { const el = i == null ? null : v.body.querySelector('[data-at="' + i + '"]'); if (!el) return; const k = v.body.getBoundingClientRect().width / v.body.offsetWidth || 1; v.body.scrollTo({ top: v.body.scrollTop + (el.getBoundingClientRect().top - v.body.getBoundingClientRect().top) / k - 24, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); };
    const flash = (i) => { lit = i; v.redraw.now(); go(i, false); setTimeout(() => { lit = null; v.redraw(); }, 1600); };
    const wiki = (to, head) => { const r = book(s).find(to); if (r) openPage(app, r.x.id, { head }); else noPage(app, to, page()?.parent || null); };
    const outline = () => { const hs = heads(blocks()), n = count(ses.text), l = app.stage.sheet({ title: '這一頁的大綱', body: [hs.length ? h('div.notes-outline', hs.map((x) => h('button', { class: 'n' + x.n, key: x.i, onclick: () => { l.close(); go(x.i); } }, h('span', x.s)))) : h('p.so-lead', '這一頁還沒有小標。寫長一點的頁面時，加上小標就能從這裡跳過去。'), h('p.so-note', n.toLocaleString() + ' 字，大約讀 ' + Math.max(1, Math.round(n / 420)) + ' 分鐘')] }); };
    const section = (i, el) => { const b = blocks()[i], t = plain(b.s); app.stage.menu(el, [{ icon: 'send', label: '把這一段發到聊天', run: () => shareSpot(app, id, blocks(), i) }, { icon: 'copy', label: '複製這一段', run: async () => { const list = blocks(); let j = i + 1; while (j < list.length && !(list[j].t === 'h' && list[j].n <= b.n)) j++; if (await copy(write(list.slice(i, j)))) app.toast('複製了「' + t + '」這一段'); } }, { icon: 'pen', label: '從這裡開始改', run: () => start(i) }]); };
    const c = { find: (t) => { const r = book(s).find(t); return r && { id: r.x.id, no: r.no }; }, go: wiki, head: section,
      tick: (i, on) => { const list = blocks(), b = list[i]; if (!b) return; ses.change(write(list.map((x, k) => (k === i ? { ...x, on } : x)))); v.redraw.now(); ses.send(); },
      settle: (i, k) => { const list = blocks(), b = list[i]; if (b?.t !== 'fork') return; const one = settled(b, k); ses.change(write(read(list.map((x, n) => (n === i ? one : write([x]))).filter(Boolean).join('\n\n')))); v.redraw.now(); ses.send(); },
      look: (pic_) => { const all = blocks().filter((b) => b.t === 'img'); app.stage.viewer(all.map((b) => ({ src: () => blobURL(b.id), text: plain(b.s) })), Math.max(0, all.findIndex((b) => b.id === pic_)), { actions: [{ icon: 'download', label: '存到手機', run: async (m, i) => { try { const u = await blobURL(all[i].id); await save(await (await fetch(u)).blob(), (plain(all[i].s) || titleOf(page())) + '.jpg', 'image/jpeg'); } catch (e) { app.stage.fail(e); } } }] }); } };

    const leaf = () => {
      const x = page(), b = book(s), r = b.at(id); if (!x || !r) return lost();
      const t = type(), bs = blocks(), kids = b.kids(id), me = key(x.title), back = me ? b.rows.filter((k) => k.x.id !== id && links(k.x.body).has(me)) : [], hs = heads(bs);
      return h('div.notes-spread', { key: 'read', class: [tint(r.root.x, r.root.i), hs.length > 2 && 'long'], style: { '--fs': t.size + 'px' } },
        h('article.notes-leaf', { class: t.face, key: 'leaf' }, h('i.notes-ear', { 'aria-hidden': 'true' }), starred(x) ? h('i.notes-ribbon', { key: 'rib', 'aria-hidden': 'true' }) : null, x.data.cover ? h('figure.notes-cover', { key: 'cover' }, pic(() => blobURL(x.data.cover), { key: x.data.cover, ratio: 16 / 9, alt: '封面' })) : null,
          h('header.notes-top', x.data.icon ? icon(x.data.icon, 22) : null, h('h1', title()), h('p.by', byline(app, x)), ses.dirty && ['off', 'stop'].includes(ses.state) ? h('p.by.wait', { role: 'status' }, ses.state === 'off' ? '你改的還沒送出去，連上網路就會存。' : ses.why) : null),
          h('div.notes-text', { key: 'text', class: lit != null && 'lit' }, bs.length ? draw(bs, c) : h('p.notes-void', '這一頁還是空的。')), h('div.notes-pens', { key: 'pens' }),
          h('footer.notes-end', kids.length ? h('section', { key: 'kids' }, h('h3', '這一頁底下'), kids.map((k) => ref(k))) : null, back.length ? h('section', { key: 'back' }, h('h3', '哪幾頁提到這裡'), back.slice(0, 12).map((k) => ref(k))) : null, h('p.folio', { 'aria-label': '第 ' + r.no + ' 頁' }, String(r.no)))),
        hs.length > 2 ? h('nav.notes-rail', { key: 'rail', 'aria-label': '這一頁的大綱' }, hs.map((x) => h('button', { key: x.i, class: 'n' + x.n, onclick: () => go(x.i) }, x.s))) : null);
    };
    const ref = (k) => h('button.notes-ref', { key: k.x.id, onclick: () => openPage(app, k.x.id) }, h('b.so-clip', titleOf(k.x)), h('i.notes-lead'), h('span.no', String(k.no)));
    const lost = () => empty({ icon: 'file-text', title: '這一頁被刪掉了', text: ses.dirty ? '你剛剛寫的還在這台裝置上。' : '刪掉的人三十天內可以從目次的「剛刪掉的」放回來。', action: ses.dirty ? { label: '存成新的一頁', onclick: app.run(async () => { const n = await s.add('page', { title: ses.title || '救回來的一頁', body: ses.text, pos: s.after(s.list('page', { parent: null })) }); ses.change(ses.base.text, ses.base.title); v.close(); openPage(app, n.id); }) } : { label: '回目次', onclick: () => v.close(), kind: 'ghost' } });

    v.draw(() => { if (mode === 'edit') return ed.el; const out = leaf(); queueMicrotask(() => v.alive && mode === 'read' && pens()); return out; });
    /** 別人正在寫哪裡：頭像停在那一段旁邊 */
    const pens = () => { const box = v.body.querySelector('.notes-pens'), x = s.items.get(id); if (box && x) paint(box, marksAt(app, x, blocks(), v.body.querySelector('.notes-text'))); };
    v.on(() => ses.close()).on(s.on(() => { v.redraw(); bar(); if (mode === 'read') { foot(); look.set(s.items.get(id)); } }));
    v.on(ses.on((what, more) => { if (what === 'text') { if (mode === 'edit') ed.remote(more); else v.redraw(); } else if (what === 'first') keep(app, more).catch(() => {}); else { bar(); if (mode === 'edit' && ses.state === 'gone') { finish(); } } }));
    const beat = () => { clearTimeout(beat.t); if (v.alive) beat.t = setTimeout(() => { if (!document.hidden) { v.redraw(); if (mode === 'edit') bar(); } beat(); }, 20000); }; beat(); v.on(() => clearTimeout(beat.t));   // 別人離開之後，頭像要自己消失
    v.body.addEventListener('scroll', () => { const now = v.body.scrollTop > (v.body.querySelector('.notes-top')?.offsetTop || 0) + 48; if (now !== stuck) { stuck = now; if (mode === 'read') bar(); } }, { passive: true });
    if (o.turn) v.el.classList.add('notes-turn', o.turn < 0 ? 'back' : 'next'); look.set(s.items.get(id)); bar();
    queueMicrotask(() => { if (o.edit) { start(0); return; } foot(); const at = o.head != null ? spotAt(blocks(), o.head, o.nth || 0) : o.at; if (at != null && at >= 0) requestAnimationFrame(() => flash(at)); });
  }, null, { replace: !!o.turn });
}
const byline = (app, x) => { const a = x.author === pid() ? '我' : app.room.nameOf(x.author), e = x.editor === pid() ? '我' : app.room.nameOf(x.editor); return a === e ? a + '寫的，' + time.ago(x.changed) : a + '寫的，' + e + ' ' + time.ago(x.changed) + '改過'; };

// ---------- 別人的筆在哪裡 ----------
/** 標記裡只有「第幾塊」和開頭幾個字：前面多了幾段也找得回來 */
export function locate(list, v) { if (!v) return -1; const hit = (b) => b && v.s && words(b).startsWith(v.s); for (let d = 0; d < Math.max(list.length, 1); d++) for (const i of d ? [v.i - d, v.i + d] : [v.i]) if (hit(list[i])) return i; return Math.min(Math.max(0, v.i | 0), list.length - 1); }
export function marksAt(app, x, list, box) {
  if (!box) return null; const at = new Map();
  return writers(x, app.store.now()).map((m) => { const i = locate(list, m.v), el = i < 0 ? null : box.querySelector('[data-at="' + i + '"]'), n = at.get(i) || 0; at.set(i, n + 1); return el ? h('span.notes-here', { key: m.p, style: { transform: 'translate3d(0,' + (box.offsetTop + el.offsetTop + n * 32) + 'px,0)' }, title: app.room.nameOf(m.p) + '在這裡寫' }, avatar(app.room.person(m.p), 28)) : null; });
}
/** 第 nth 個叫這個名字的小標在第幾塊；改過名字就找最像的 */
export function spotAt(list, name, nth = 0) { const k = key(name), all = heads(list), same = all.filter((x) => key(x.s) === k); return (same[nth] || same[0] || all.find((x) => key(x.s).includes(k) || k.includes(key(x.s))))?.i ?? null; }
async function shareSpot(app, id, list, i) {
  const s = app.store, name = plain(list[i].s).slice(0, 120), nth = heads(list.slice(0, i)).filter((x) => key(x.s) === key(name)).length;
  try { const had = s.list('spot', { parent: id, where: (x) => x.title === name && (x.data.n || 0) === nth })[0], x = had || await s.add('spot', { title: name, parent: id, data: nth ? { n: nth } : {} }); await app.share(x, (titleOf(s.get(id)).slice(0, 26) + '：' + name).slice(0, 60)); } catch (e) { app.stage.fail(e); }
}
function noPage(app, name, parent) { app.stage.confirm({ title: '還沒有「' + name + '」這一頁', text: '現在新增的話，寫著這個名字的地方都會連過來。', ok: '新增' }).then((ok) => ok && fresh(app, parent, name)); }

// ---------- 這一頁可以做的事 ----------
export function pageMenu(app, id, anchor, moving = false, o = {}) {
  const s = app.store, b = book(s), r = b.at(id); if (!r) return; const x = r.x, sibs = b.kids(r.up), i = sibs.indexOf(r), mine = x.author === pid() || app.lead;
  const step = (n) => ({ icon: n < 0 ? 'arrow-up' : 'arrow-down', label: n < 0 ? '往上一格' : '往下一格', disabled: !sibs[i + n], run: () => place(s, id, r.up, n < 0 ? sibs[i - 1].x.id : sibs[i + 2]?.x.id || null).catch((e) => app.stage.fail(e)) });
  const to = { icon: 'folder', label: '搬到別的地方', run: () => pickParent(app, id) };
  if (moving) { app.stage.menu(anchor, [step(-1), step(1), to]); return; }
  app.stage.menu(anchor, [{ icon: 'palette', label: '圖示、顏色、封面', run: () => dress(app, id) }, r.d < LEVELS - 1 && { icon: 'plus', label: '在底下加一頁', run: () => fresh(app, id) }, to, '-',
    { icon: 'send', label: '發到聊天', run: () => app.share(x, titleOf(x)).catch((e) => app.stage.fail(e)) }, { icon: 'download', label: '匯出、列印', run: () => exportPage(app, id) }, { icon: 'history', label: '版次', run: () => history(app, id) },
    mine && '-', mine && { icon: 'trash', label: '刪掉這一頁', bad: true, run: () => tear(app, id, o.leave) }]);
}
/** 撕掉一頁。底下還有頁的先問：伺服器會連底下的一起收走，別人寫的不能這樣不見 */
async function tear(app, id, leave) {
  const s = app.store, b = book(s), r = b.at(id); if (!r) return; const down = b.below(id), kids = b.kids(id), others = down.filter((k) => k.x.author !== pid()), title = titleOf(r.x); let how = 'all';
  if (down.length) how = await app.stage.choose({ title: '「' + title + '」底下還有 ' + down.length + ' 頁', items: [{ id: 'keep', icon: 'outdent', title: '只刪這一頁，底下的往外搬一層' }, others.length && !app.lead ? { id: 'no', icon: 'trash', title: '連底下的一起刪掉', sub: '裡面有別人寫的，要他自己或管理者才能刪', disabled: true } : { id: 'all', icon: 'trash', title: '連底下 ' + down.length + ' 頁一起刪掉', sub: others.length ? '有 ' + others.length + ' 頁是別人寫的' : '', bad: true }] });
  if (how !== 'keep' && how !== 'all') return; leave?.();
  try {
    if (how === 'keep') for (const k of kids) await s.save(k.x.id, { parent: r.up }, { force: true });
    await s.drop(id); bin(app).add({ i: id, t: title, n: how === 'all' ? down.length + 1 : 1 });
    app.toast(how === 'all' && down.length ? '刪掉了 ' + (down.length + 1) + ' 頁' : '刪掉了', { action: { label: '復原', run: async () => { try { await bin(app).back(id); if (how === 'keep') for (const k of kids) await s.save(k.x.id, { parent: id }, { force: true }); } catch (e) { app.stage.fail(e); } } } });
  } catch (e) { app.stage.fail(e); }
}
async function pickParent(app, id) {
  const b = book(app.store), r = b.at(id), rows = b.rows.filter((k) => canHold(b, id, k.x.id));
  const l = app.stage.sheet({ title: '搬到哪裡', full: rows.length > 7, body: list([row({ key: 'top', title: '最外層', end: !r.up ? icon('check', 'mark') : null, onclick: () => l.close(null) }), ...rows.map((k) => row({ key: k.x.id, title: h('span.so-clip', { style: { paddingLeft: k.d * 18 + 'px' } }, titleOf(k.x)), value: String(k.no), chevron: false, end: k.x.id === r.up ? icon('check', 'mark') : null, onclick: () => l.close(k.x.id) }))]) });
  const to = await l.done; if (to === undefined || to === r.up) return; moveTo(app, id, to, null);
}
/** 每個人自己的字體與大小 */
export function letters(app) {
  const set = (o) => { prefs.set('notes.type', { ...type(), ...o }, 400); l.redraw(); app.stage.top?.redraw?.(); };
  const l = app.stage.sheet({ title: '字的大小', body: () => { const t = type(); return [h('p.notes-try', { class: t.face, style: { '--fs': t.size + 'px' } }, '那天的風很大，我們把帽子抓在手裡，沿著河走了很久。'), h('div.notes-set', h('span', '字體'), segmented([['serif', '明體'], ['sans', '黑體']], t.face, (f) => set({ face: f }), { name: 'notes-face', label: '字體' })), h('div.notes-set', h('span', '大小'), stepper(t.size, (n) => set({ size: n }), { min: 15, max: 23, label: '字的大小' })), h('p.so-note', '只改你自己看到的樣子。')]; } });
}
/** 圖示、顏色、封面 */
export function dress(app, id) {
  const s = app.store, put = (data) => s.save(id, { data }, { force: true }).then(() => l.redraw(), (e) => app.stage.fail(e));
  const cover = app.run(async () => { const [p] = await pickPhotos({ multi: false, side: 2000, bytes: 3e6 }); if (!p) return; const data = await crop(app.stage, p.data, { title: '封面', ratio: 16 / 9, side: 1400 }); if (!data) return; const old = s.get(id)?.data.cover; await put({ cover: await putBlob(app.room.id, data, '封面.jpg') }); if (old) app.toast('換好了'); });
  const l = app.stage.sheet({ title: '圖示、顏色、封面', body: () => { const x = s.get(id), r = x && book(s).at(id); if (!r) return empty({ title: '這一頁已經不在了', small: true }); const on = Number.isInteger(x.data.tone) ? x.data.tone : r.root.i % 8;
    return [h('h3.notes-lb', '封面'), x.data.cover ? h('div.notes-dress', pic(() => blobURL(x.data.cover), { key: x.data.cover, ratio: 16 / 9, alt: '封面' }), h('div.so-btns', btn('換一張', cover, { small: true }), btn('拿掉', () => put({ cover: null }), { small: true, kind: 'text' }))) : btn('加一張照片', cover, { icon: 'image-plus', kind: 'soft' }),
      r.d ? null : [h('h3.notes-lb', '這一章的顏色'), h('div.notes-tones', { role: 'radiogroup', 'aria-label': '這一章的顏色' }, [...'01234567'].map((n) => h('button', { key: n, class: 't' + n, role: 'radio', 'aria-checked': +n === on, 'aria-label': '顏色 ' + (+n + 1), onclick: () => put({ tone: +n }) }, icon('check', 16))))],
      h('h3.notes-lb', '圖示'), h('div.notes-icons', { role: 'radiogroup', 'aria-label': '圖示' }, h('button', { role: 'radio', 'aria-checked': !x.data.icon, onclick: () => put({ icon: null }) }, '無'), Object.entries(ICONS).map(([k, name]) => h('button', { key: k, role: 'radio', 'aria-checked': x.data.icon === k, 'aria-label': name, onclick: () => put({ icon: k }) }, icon(k, 20))))]; } });
}
/** 換了標題：別頁裡寫著 [[舊標題]] 的地方跟著換 */
export async function rename(app, id, from, to) {
  const k = key(from), t = to.replace(/[\[\]|#\n]/g, '').trim(); if (!k || !t || k === key(t) || app.store.list('page').some((x) => x.id !== id && key(x.title) === k)) return;   // 還有另一頁叫這個名字，就不動
  for (const x of app.store.list('page')) if (links(x.body).has(k)) await patch(app, x.id, (body) => body.replace(/\[\[([^\]\n|#]+)((?:#[^\]\n|]*)?(?:\|[^\]\n]*)?)\]\]/g, (all, name, rest) => (key(name) === k ? '[[' + t + rest + ']]' : all))).catch(() => {});
}

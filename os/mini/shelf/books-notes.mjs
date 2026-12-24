// 書裡的筆記怎麼看、怎麼寫。左邊掛頁碼，右邊是內文；畫的線用寫的人的書籤帶色畫底線，也想畫這句的人，在下面再加一條。
import { h, icon, btn, iconBtn, avatar, area, field, chips, pic, empty, waiting, time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { commit, draft, forget, itemMenu, keeper, people, photo, seg, toss } from './base.mjs';
import { edge, ribbon } from './edge.mjs';
import { WHOLE, chapter, common, cover, mine, pageText, pct, rec, total } from './book.mjs';
import { notesOf } from './notes.mjs';

/** 頁碼：畫在左邊的大數字 */
export const folio = (x, n) => (n >= WHOLE ? h('i.pg.w', '整本') : n > 0 ? h('i.pg', h('b', String(n)), pct(x) ? '%' : null) : h('i.pg.w', '不分頁'));
const where = (x, n, after = '') => (n >= WHOLE ? '整本' + after : n > 0 ? pageText(x, n, after).trim() : '不分頁' + after);
/** 底線一人一條，最多三條 */
function lined(app, text, who) { let t = text; who.slice(0, 3).reverse().forEach((p, i, l) => { const k = l.length - 1 - i; t = h('u', { style: { textDecorationColor: ribbon(app, p), textUnderlineOffset: 5 + k * 3.5 + 'px' } }, t); }); return h('q', { 'data-no-hans': '' }, t); }
const shot = (p, o = {}) => h('span.books-shot', { style: { aspectRatio: String(Math.max(.6, Math.min(2.4, (p.w || 3) / (p.h || 4)))) } }, pic(() => blobURL(p.id), { alt: o.alt || '' }));

/** 一則筆記。o：{ open 點進去看, big 單獨一頁時的大字, more 選單 } */
export function noteRow(app, x, n, o = {}) {
  const f = notesOf(app), t = f.text(n), w = f.who(n), me = n.author === app.me, on = w.includes(app.me), re = f.of(x).kids.get(n.id)?.length || 0, quote = t ? t.data.t !== 'talk' : true; if (t === false) return null;
  const body = !t ? h('span.wait', '打開中…') : [t.body ? (quote ? lined(app, t.body, [n.author, ...w.filter((p) => p !== n.author)]) : h('p', { 'data-no-hans': '' }, t.body)) : null, t.data.pic?.id ? (o.big ? h('button.pc', { 'aria-label': '看那一頁的照片', onclick: () => app.stage.viewer([{ src: () => blobURL(t.data.pic.id), text: '《' + x.title + '》' + where(x, n.pos) }]) }, shot(t.data.pic, { alt: '那一頁的照片' })) : shot(t.data.pic)) : null];
  return h('article.books-note', { key: n.id, class: [o.big && 'big', quote ? 'line' : 'talk', o.fresh && 'fresh'] }, folio(x, n.pos), h('div', o.open ? h('button.tx', { onclick: () => o.open(n), 'aria-label': (me ? '我' : app.room.nameOf(n.author)) + '在' + where(x, n.pos) + (quote ? '畫的' : '寫的') + (t ? '：' + (t.body || '照片') : '') }, body) : h('div.tx', body),
    h('footer', avatar(app.room.person(n.author), 28), h('span.so-clip', { 'data-no-hans': '' }, me ? '我' : app.room.nameOf(n.author)), h('time', time.ago(n.made)),
      me ? (w.length ? h('span.n', icon('pencil'), String(w.length)) : null) : t ? h('button.lk', { 'aria-pressed': on, 'aria-label': (on ? '擦掉我的線' : quote ? '我也想畫這句' : '我也這樣想') + (w.length ? '，' + w.length + ' 個人' : ''), onclick: app.run(() => f.like(n)) }, icon('pencil'), w.length ? h('i', String(w.length)) : null) : null,
      o.open && re ? h('button.re', { onclick: () => o.open(n), 'aria-label': re + ' 則回覆' }, icon('message'), h('i', String(re))) : null)));
}

/** 寫一則，或改一則。寫好回傳編號 */
export async function writeNote(app, x, note, start) {
  const s = app.store, r = rec(x, app.me), here = r.of ? r.me : r.n, saved = !note && !start ? draft('books.note.' + x.id) : null, of = r.of || total(x), f = note ? { t: note.data.t || 'quote', at: note.pos >= WHOLE ? 'whole' : note.pos > 0 ? 'page' : 'any', n: note.data.n || mine(x, r, note.pos), body: note.body, pic: note.data.pic || null } : { t: 'quote', at: here ? 'page' : 'any', n: here || '', body: '', pic: null, ...(saved?.get() || {}), ...(start || {}) }, kept = f.pic?.id;
  let dirty = false, done = false; const set = (k, v) => { f[k] = v; dirty = true; saved?.set({ ...f }); }, num = () => Math.max(0, Math.min(of || 19999, parseInt(String(f.n).replace(/\D/g, ''), 10) || 0));
  const l = app.stage.sheet({ title: note ? '改筆記' : '寫筆記', full: true, focus: note ? false : '#books-body', onClose: () => { if (!done && note && dirty) app.toast('改的還沒存', { action: { label: '接著改', run: () => writeNote(app, x, note, f) } }); }, body: () => { const c = f.at === 'page' && num() ? chapter(x, common(x, r.of, num())) : null; return [
    seg([['quote', '畫線'], ['talk', '想說的']], f.t, (k) => { set('t', k); l.redraw(); }, { name: 'books-t', label: '哪一種' }),
    h('div.books-sheet', { key: 'sheet', class: f.t }, h('span.pg', f.at === 'page' ? [h('input', { type: 'text', inputmode: 'numeric', maxlength: 5, value: String(f.n || ''), placeholder: '頁', 'aria-label': '第幾頁', onfocus: (e) => e.currentTarget.select(), oninput: (e) => { set('n', e.currentTarget.value.replace(/\D/g, '')); }, onblur: () => l.redraw() })] : f.at === 'whole' ? '整本' : '不分頁'), area({ id: 'books-body', value: f.body, max: 3000, rows: 5, tall: 420, label: f.t === 'quote' ? '那一句' : '想說的', placeholder: f.t === 'quote' ? '把那一句抄下來，或拍那一頁' : '讀到這裡在想什麼', oninput: (t) => set('body', t) }),
      f.pic ? h('div.pc', { key: f.pic.id }, shot(f.pic), iconBtn('x', '拿掉照片', () => { set('pic', null); l.redraw(); })) : null),
    h('div.books-put', { key: 'put' }, btn(f.pic ? '換照片' : '拍那一頁', app.run(async () => { const p = await photo(app, { side: 1400 }); if (p) { set('pic', { id: p.id, w: p.w, h: p.h }); l.redraw(); } }), { small: true, icon: 'camera' }), c ? h('span', { 'data-no-hans': '' }, c.t) : null),
    field('寫在哪裡', chips([['page', '這一頁'], ['whole', '整本'], ['any', '不分頁']], f.at, (k) => { set('at', k || 'page'); l.redraw(); }, { label: '寫在哪裡' }), { hint: f.at === 'page' ? (num() ? '讀到' + (pct(x) ? ' ' + num() + '% ' : '第 ' + num() + ' 頁') + '的人才打得開。' : '寫上頁碼，還沒讀到的人就不會被爆雷。') : f.at === 'whole' ? '讀完的人才打得開。' : '還沒讀的人也看得到，不要寫到劇情。' })
  ]; }, foot: () => [btn(note ? '儲存' : '寫好了', app.run(async () => {
    const body = f.body.trim(), n = num(); if (!body && !f.pic) { l.body.querySelector('#books-body')?.focus(); throw new Error(f.t === 'quote' ? '抄一句，或拍那一頁。' : '寫一點再存。'); } if (f.at === 'page' && !n) throw new Error('這是第幾頁？不確定就選「不分頁」。');
    const pos = f.at === 'whole' ? WHOLE : f.at === 'any' ? 0 : Math.max(1, common(x, r.of, n)), data = { t: f.t, n: f.at === 'page' && r.of ? n : null, pic: f.pic || null };
    if (note) { await commit(app, note, { body, pos, data }); if (kept && kept !== f.pic?.id) forget(kept); done = true; l.close(note.id); return; }
    const id = crypto.randomUUID(); await s.add('note', { parent: x.id, pos, slot: id, body, data }, id); done = true; saved?.clear(); l.close(id);
  }), { kind: 'main' })] });
  return (await l.done) || null;
}

/** 一則筆記自己一頁：大字、誰也畫了、大家的回覆 */
export function openNote(app, id, { openBook } = {}) {
  const s = app.store, f = notesOf(app); let quick;
  return app.page((v) => {
    v.title('筆記'); v.on(f.on(() => v.redraw()));
    v.right(itemMenu(app, () => { const n = s.get(id), x = n && f.book(n); if (!x) return []; const own = n.author === app.me; return [own && { icon: 'pencil', label: '改筆記', run: () => writeNote(app, x, n).catch((e) => app.stage.fail(e)) }, { icon: 'send', label: '發到聊天', run: () => app.share(n, '《' + x.title + '》' + where(x, n.pos, '的筆記')).catch((e) => app.stage.fail(e)) }, (own || keeper(app)) && { icon: 'trash', label: '刪掉', bad: true, run: () => toss(app, id).then(() => v.close(), (e) => app.stage.fail(e)) }].filter(Boolean); }));
    quick = h('textarea', { rows: 1, placeholder: '回一句', 'aria-label': '回一句', maxlength: 2000, oninput: (e) => { e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = Math.min(140, e.currentTarget.scrollHeight) + 'px'; } });
    const post = async () => { const t = quick.value.trim(), n = s.get(id); if (!t || !n) { quick.focus(); return; } quick.value = ''; quick.style.height = 'auto'; const k = crypto.randomUUID(); try { await s.add('note', { parent: id, pos: n.pos, slot: k, body: t, data: { t: 'talk' } }, k); } catch (e) { quick.value ||= t; app.stage.fail(e); } };
    v.draw(() => {
      const n = s.get(id), x = n && f.book(n); if (!x) { v.foot(null); return empty({ icon: 'book', title: '這則筆記已經不在了', action: { label: '回去', onclick: () => v.close() } }); }
      const to = () => (openBook ? openBook(x) : v.close()); f.look(x.id);
      const head = h('button.books-from', { key: 'from', onclick: to }, cover(x, 34), h('span', h('b.so-clip', { 'data-no-hans': '' }, x.title), h('small', [where(x, n.pos), n.pos > 0 && n.pos < WHOLE && chapter(x, n.pos)?.t].filter(Boolean).join('　'))));
      if (!f.can(n, x)) { v.foot(null); const r = rec(x, app.me), whole = n.pos >= WHOLE, T = total(x), gap = n.pos - r.n, who = app.room.nameOf(n.author); return h('div.books-one', head, h('div.books-shut', edge(app, x, { h: 62, most: T || Math.max(100, r.n, whole ? 0 : n.pos) * 1.15, band: whole ? T || r.n + 1 : n.pos, ribbons: r.s ? [{ p: app.room.me, n: r.n, me: true, label: pct(x) ? r.n + '%' : String(r.n) }] : [] }),
        h('b', whole ? '讀完才打得開' : '讀到' + pageText(x, n.pos, '就會打開')), h('p', who + '寫的' + (!r.s ? '，你還沒開始讀。' : whole ? '。' : pct(x) ? '，還差 ' + gap + '%。' : '，再 ' + gap + ' 頁。')), btn('去這本書', to, { kind: 'main' }))); }
      const t = f.text(n); if (t === false) { v.foot(null); return h('div.books-one', head, empty({ small: true, icon: 'eye-off', title: '這一則現在看不到' })); } if (!t) return h('div.books-one', head, f.error ? empty({ small: true, icon: 'cloud-off', title: '拿不到內容', text: '連上網路再試一次。', action: { label: '再試一次', onclick: () => f.pull() } }) : waiting());
      const w = f.who(n).filter((p) => p !== n.author), re = f.of(x).kids.get(id) || []; v.foot(h('div.mi-quick.books-reply', { key: 'q' }, quick, iconBtn('arrow-up', '送出', post)));
      return h('div.books-one', head, noteRow(app, x, n, { big: true }), w.length ? h('p.books-also-line', people(app, w.slice(0, 6), '我') + (w.length > 6 ? '等 ' + w.length + ' 個人' : '') + (t.data.t === 'talk' ? '也這樣想' : '也畫了這句')) : null,
        re.length ? h('div.books-re', re.map((k) => { const q = f.text(k); return q === false ? null : h('div', { key: k.id }, avatar(app.room.person(k.author), 32), h('p', { 'data-no-hans': '' }, q ? q.body : '打開中…', h('small', k.author === app.me ? '我' : app.room.nameOf(k.author), '　', time.ago(k.made), k.author === app.me || keeper(app) ? h('button', { onclick: () => toss(app, k.id).catch((e) => app.stage.fail(e)) }, '刪除') : null))); })) : null);
    });
  });
}
export { where };

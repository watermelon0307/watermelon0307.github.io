// 頁邊：點一段，看是誰寫的、按喜歡、寫註記、看以前的版本。別人改了什麼都查得到。
import { h, icon, iconBtn, avatar, btn, input, copy, waiting, broken, time } from '../../social/kit.mjs';
import { pid } from '../../social/net.mjs';
import { myMark, markCount } from '../store.mjs';
import { sizeOf, textOf } from './book.mjs';
import { diff, num, paras, plain, BREAK } from './words.mjs';

export const notesOf = (app, id) => app.store.list('note', { parent: id }).sort((a, b) => a.made - b.made);
/** 一段的面板。o：{ i 點到第幾行, edit() 改, label 這是什麼, extra 多幾個按鈕 } */
export function partSheet(app, p0, o = {}) {
  const { store: s, stage } = app, id = p0.id, get = () => s.get(id) || p0; let said = '', quote = o.i != null ? paras(textOf(app, p0) || '')[o.i] : null; if (quote === BREAK) quote = null;
  const typed = input({ value: '', max: 300, placeholder: '寫在旁邊', label: '寫在旁邊', oninput: (t) => { said = t; }, onenter: () => send() });
  const send = async () => { const t = said.trim(); if (!t) return; typed.value = ''; said = ''; try { await s.add('note', { parent: id, body: t, data: quote ? { q: plain(quote).slice(0, 60), i: o.i } : {} }); } catch (e) { typed.value = said = t; stage.fail(e); } };
  const l = stage.sheet({ title: o.label || '這一段', onClose: () => off(), body: () => {
    const p = get(), mine = p.author === pid(), like = !!myMark(p, 'like'), n = markCount(p, 'like'), notes = notesOf(app, id), act = (ic, label, fn, x = {}) => h('button', { key: label, 'aria-pressed': x.on, onclick: fn, class: x.bad && 'bad' }, icon(ic, x.on ? 'fill' : undefined), h('span', label));
    return [h('div.cowrite-by', { key: 'by' }, avatar(app.room.person(p.author), 34), h('b', { 'data-no-hans': '' }, app.room.nameOf(p.author)), h('small', time.ago(p.made) + (sizeOf(app, p) ? '，' + num(sizeOf(app, p)) + ' 字' : '') + (p.ver > 1 && p.changed - p.made > 6e4 ? '，改過' : ''))), quote ? h('blockquote.cowrite-quote', { key: 'q', 'data-no-hans': '' }, plain(quote)) : null,
      h('div.cowrite-acts', { key: 'acts' }, act('heart', n ? '喜歡 ' + n : '喜歡', () => s.mark(id, 'like', like ? null : true).catch((e) => stage.fail(e)), { on: like }), mine && o.edit && act('pencil', '改', () => { l.close(); o.edit(); }), act('copy', '複製', async () => { const t = textOf(app, p); app.toast(t && await copy(plain(t)) ? '複製了' : '沒有複製到'); }), p.ver > 1 && act('history', '以前的', () => { l.close(); past(app, id, { can: mine }); }), ...(o.extra?.(p, l, act) || []), (mine || app.lead) && o.drop !== false && act('trash', '刪掉', () => { l.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch((e) => stage.fail(e)) } }), (e) => stage.fail(e)); }, { bad: true })),
      notes.length ? h('div.cowrite-notes', { key: 'notes' }, notes.map((x) => h('div', { key: x.id }, avatar(app.room.person(x.author), 28), h('div', x.data.q ? h('q', { 'data-no-hans': '' }, x.data.q) : null, h('p', { 'data-no-hans': '' }, x.body), h('small', { 'data-no-hans': '' }, app.room.nameOf(x.author) + '　' + time.ago(x.made))), h('button.lk', { 'aria-pressed': !!myMark(x, 'like'), 'aria-label': '喜歡這則註記', onclick: () => s.mark(x.id, 'like', myMark(x, 'like') ? null : true).catch((e) => stage.fail(e)) }, icon('heart', myMark(x, 'like') ? 'fill' : undefined), markCount(x, 'like') || null), x.author === pid() || app.lead ? iconBtn('x', '刪掉這則註記', () => s.drop(x.id).catch((e) => stage.fail(e))) : null))) : null];
  }, foot: h('div.mi-quick', typed, iconBtn('arrow-up', '送出註記', () => send())) });
  const off = s.on(() => { if (!l.open) return; if (!s.get(id)) l.close(); else l.redraw(); }); return l;
}
/** 一頁最下面的旁註：{ list(), field }。field 放在畫面外面建一次，別人的更新不會洗掉打到一半的字 */
export function noteBox(app, id) {
  const { store: s, stage } = app; let say = ''; const typed = input({ value: '', max: 300, placeholder: '在旁邊寫一句', label: '在旁邊寫一句', oninput: (t) => { say = t; }, onenter: () => send() });
  const send = async () => { const t = say.trim(); if (!t) return; typed.value = ''; say = ''; try { await s.add('note', { parent: id, body: t }); } catch (x) { typed.value = say = t; stage.fail(x); } };
  const field = h('div.mi-quick.cowrite-say2', { keep: true }, typed, iconBtn('arrow-up', '送出註記', () => send()));
  return { field, list: () => notesOf(app, id).map((x) => h('div', { key: x.id }, avatar(app.room.person(x.author), 28), h('div', h('p', { 'data-no-hans': '' }, x.body), h('small', { 'data-no-hans': '' }, app.room.nameOf(x.author) + '　' + time.ago(x.made))), x.author === pid() || app.lead ? iconBtn('x', '刪掉這則註記', () => s.drop(x.id).catch((y) => stage.fail(y))) : null)) };
}
/** 以前的版本：哪裡拿掉、哪裡加上，可以換回去 */
export function past(app, id, { can = false, body = (x) => x.body, back } = {}) {
  const { store: s, stage } = app; let list = null, err = null, at = 0; const load = () => { err = null; s.past(id).then((r) => { list = r; if (l.open) l.redraw(); }, (e) => { err = e; if (l.open) l.redraw(); }); };
  const l = stage.sheet({ title: '以前的版本', full: true, body: () => {
    if (err) return broken(err, load); if (!list) return waiting('在翻以前的…'); const now = s.get(id); if (!now) return null; if (!list.length) return h('p.cowrite-fine', '還沒有舊的版本。兩分鐘內的小修改會算在一起。');
    const x = list[at], next = at ? list[at - 1] : now, [a, cut, add, z] = diff(body(x), body(next)), who = (y) => app.room.nameOf(y.editor || now.author);
    return [h('div.cowrite-vers', { key: 'v', role: 'tablist' }, list.map((y, i) => h('button', { key: y.ver, role: 'tab', 'aria-selected': i === at, onclick: () => { at = i; l.redraw(); } }, h('b', time.stamp(y.at)), h('small', { 'data-no-hans': '' }, who(y))))), h('p.cowrite-fine', { key: 's' }, '畫掉的是後來拿掉的，畫線的是後來加上的。'),
      h('div.cowrite-diff', { key: 'd' + x.ver, 'data-no-hans': '' }, a, cut ? h('del', cut) : null, add ? h('ins', add) : null, z), can ? h('div.cowrite-set', { key: 'b' }, btn('換回這一版', app.run(async () => { await (back ? back(x) : s.save(id, { title: x.title, body: x.body }, { force: true })); app.toast('換回去了'); l.close(); }), { block: true })) : null];
  } }); load(); return l;
}

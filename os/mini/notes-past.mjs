// 筆記的版本記錄：誰在什麼時候改了什麼；看得到差在哪裡，也可以換回那一版（換回去也是一個新版本，不會弄丟現在的）。
import { h, icon, btn, section, avatar, empty, waiting, broken, time, segmented } from '../social/kit.mjs';
import { md } from '../social/markdown.mjs';
import * as M from './notes-model.mjs';
import { who } from './notes-kit.mjs';
import { locked } from './parts.mjs';

export function openPast(app, book, id) {
  const s = app.store; let past = null, error = null;
  app.push((v) => {
    v.title('版本記錄', { sub: s.get(id)?.title || '' });
    const read = async () => { try { past = (await s.past(id)).sort((a, b) => b.at - a.at); error = null; } catch (e) { error = e; } if (v.alive) v.redraw(); };
    v.draw(() => {
      if (!past) return error ? broken(error, read) : waiting();
      const p = s.get(id); if (!p) return empty({ title: '這一頁不在了' });
      if (!past.length) return empty({ icon: 'history', title: '還沒有舊版本' });
      // 每一筆舊版本存的是「那時候的樣子」；它跟後一版的差別，就是後一版那個人改的
      const all = [{ now: true, body: p.body, title: p.title, editor: p.editor || p.author, at: p.changed }, ...past], days = new Map();
      all.forEach((x, i) => { const k = time.day(x.at); days.set(k, [...(days.get(k) || []), { ...x, before: all[i + 1] }]); });
      return [...days].map(([d, xs]) => section(d, h('div.so-list', xs.map((x) => { const t = x.before ? M.tally(x.before.body, x.body) : null;
        return h('button.nt-row', { key: 'v' + (x.now ? 'now' : x.ver), onclick: () => show(x) }, avatar(app.room.person(x.editor), 32), h('span.nt-row-x', h('b', { 'data-no-hans': '' }, who(app, x.editor)), h('small', h('time', time.clock(x.at)), x.now && h('span', '目前的版本'))),
          h('span.nt-tally', t ? [t.add ? h('span.add', '+' + t.add) : null, t.cut ? h('span.cut', '−' + t.cut) : null, !t.add && !t.cut ? h('span', '小修改') : null] : h('span', '最早')), icon('chevron-right', 16)); }))));
    });
    const show = (x) => {
      let mode = x.before ? 'diff' : 'full'; const opts = { img: (u) => book.img(u) };
      v.stage.push((w) => {
        w.title(time.at(x.at), { sub: who(app, x.editor) });
        w.draw(() => [x.before ? h('div.nt-pad', segmented([['diff', '這次的修改'], ['full', '整頁']], mode, (m) => { mode = m; w.redraw(); }, { name: 'nt-past' })) : null,
          mode === 'full' ? h('div.md.nt-body', { key: 'full' }, x.body.trim() ? md(x.body, opts) : h('p.nt-ph', '這一版是空的')) : h('div.nt-diff', { key: 'diff' }, diff(x, opts))]);
        if (!x.now && !locked(app)) w.foot(btn('換回這一版', app.run(async () => {
          if (!await app.stage.confirm({ title: '換回這一版？', text: '現在的內容會留在版本記錄裡。', ok: '換回' })) return;
          await s.save(id, { body: x.body, title: x.title }, { force: true }); app.toast('換回來了'); w.close(); past = null; v.redraw(); read();
        }), { kind: 'main' }));
      });
    };
    read();
  });
}
/** 沒改的段收起來，只留改過的前後各一段 */
function diff(x, opts) {
  const all = M.compare(M.split(x.before.body), M.split(x.body)), keep = new Set(); all.forEach((d, i) => { if (d.s !== 'same') for (let k = i - 1; k <= i + 1; k++) keep.add(k); });
  const out = []; let hid = 0; const fold = () => { if (hid) out.push(h('p.nt-fold', hid + ' 段沒有改')); hid = 0; };
  if (x.title !== x.before.title) out.push(h('div.nt-d.edit', h('small', '標題'), h('p', M.words(x.before.title, x.title).map(word))));
  all.forEach((d, i) => { if (!keep.has(i)) { hid++; return; } fold();
    out.push(h('div.nt-d', { class: d.s }, d.s === 'edit' ? h('p.src', M.words(M.source(d.old), M.source(d.u)).map(word)) : h('div.md', md(M.source(d.u), opts)))); }); fold();
  return out.length ? out : h('p.nt-ph', '內容沒有改');
}
const word = (w) => (w.s === 'add' ? h('ins', w.text) : w.s === 'cut' ? h('del', w.text) : w.text);

// 挑要分享的：從自己的坑單勾，按下去才算數。拿掉勾就是收回，別人那邊馬上沒有。
import { h, icon, btn, empty, finder, chips, switchRow, list, waiting } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { den } from '../den/store.mjs';
import { norm } from '../den/works.mjs';
import { stateName, stateTone, catName } from '../den/kinds.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { val, packItem } from './library-core.mjs';
import { denLists, denItems, mini } from './club-kit.mjs';

export function openShare(app) {
  const s = app.store, theirs = () => s.list('work').filter((w) => val(w, app.me));
  let on = null, rated = false, tab = null, q = '', shown = 60, ready = false, was = new Map(), had = false;   // on＝勾起來的鍵
  return app.push((v) => {
    const fail = oops(app, () => v.redraw()); v.title('我分享的'); v.on(den.on(() => v.redraw()));
    den.ready().then(() => den.sync().catch(() => {})).catch(() => {}).then(() => { if (!v.alive) return; was = new Map(theirs().map((w) => [w.data.key, w])); on = new Set(was.keys()); had = rated = theirs().some((w) => val(w, app.me).r != null); ready = true; v.redraw(); });
    const changed = () => ready && ([...on].some((k) => !was.has(k)) || [...was.keys()].some((k) => !on.has(k)) || (rated !== had && on.size > 0));
    v.guard(async () => !changed() || app.stage.confirm({ title: '不存就離開？', text: '剛剛勾的還沒分享出去。', ok: '離開' }));
    const send = async () => {
      const by = new Map(); for (const i of denItems()) if (!by.has(i.key)) by.set(i.key, i);
      const put = [...on].filter((k) => by.has(k) && (!was.has(k) || rated !== had)).map((k) => packItem(by.get(k), rated)), off = [...was.keys()].filter((k) => !on.has(k)); let skip = 0;
      for (let i = 0; i === 0 || i < put.length; i += 300) skip += (await rpc('club_share', { p_room: app.room.id, p_put: put.slice(i, i + 300), p_off: i ? [] : off })).skip || 0;
      await s.sync(); was = new Map(theirs().map((w) => [w.data.key, w])); had = rated; v.ask = null; v.close(); app.toast(skip ? skip + ' 部沒有放進去' : on.size ? '分享了 ' + on.size + ' 部' : '都收回了');
    };
    const none = async () => { if (!await app.stage.confirm({ title: '收回全部？', text: '大家馬上看不到你分享的作品，你的坑單不會變。', ok: '收回', danger: true })) return; try { await rpc('club_share', { p_room: app.room.id, p_put: [], p_off: 'all' }); await s.sync(); v.ask = null; v.close(); app.toast('都收回了'); } catch (e) { fail(e); } };
    v.draw(() => {
      if (!ready) return waiting(); const lock = locked(app), lists = denLists().filter((l) => denItems(l).length);
      v.right(was.size ? h('button.so-tb', { onclick: none }, '全部收回') : null);
      if (lock) { v.foot(null); return [lockBar(app), empty({ small: true, title: was.size ? '你分享了 ' + was.size + ' 部' : '你沒有分享作品' })]; }
      if (!lists.length) { v.foot(null); return empty({ icon: 'library', title: '坑單還是空的', action: { label: '去加作品', icon: 'plus', onclick: () => import('../den/library.mjs').then((m) => m.openLibrary(app.stage)).catch(fail) } }); }
      if (!lists.some((l) => l.id === tab)) tab = lists[0].id; const cur = lists.find((l) => l.id === tab), items = [...new Map(denItems(cur).map((i) => [i.key, i])).values()], k = norm(q), rows = items.filter((i) => !k || norm(i.title).includes(k)), full = rows.length > 0 && rows.every((i) => on.has(i.key));
      v.foot(btn(changed() ? (on.size ? '分享 ' + on.size + ' 部' : '全部收回') : was.size ? '已分享 ' + was.size + ' 部' : '勾選作品', app.run(() => send().catch(fail)), { kind: 'main', block: true, disabled: !changed() }));
      return [lists.length > 1 && h('div.cb-line', { key: 'lists' }, chips(lists.map((l) => [l.id, l.title]), tab, (x) => { tab = x; q = ''; shown = 60; v.redraw(); v.body.scrollTop = 0; }, { line: true, label: '坑單' })),
        items.length > 8 && finder({ value: q, placeholder: '搜尋作品', oninput: (t) => { q = t; shown = 60; v.redraw(); } }),
        h('div.lb-allbar', { key: 'bar' }, h('span', items.filter((i) => on.has(i.key)).length + '／' + items.length + ' 部'), h('button', { onclick: () => { for (const i of rows) full ? on.delete(i.key) : on.add(i.key); v.redraw(); } }, full ? '全部取消' : '全選')),
        h('div.lb-rows', { key: tab }, rows.slice(0, shown).map((i) => h('button.lb-tick', { key: i.key, role: 'checkbox', 'aria-checked': on.has(i.key), onclick: () => { on.has(i.key) ? on.delete(i.key) : on.add(i.key); v.redraw(); } }, mini(i), h('span.x', h('b.so-clip', { 'data-no-hans': '' }, i.title), h('small', h('span.dn-st', { class: stateTone(i.state) }, stateName(i.state, { kind: cur.kind, cat: i.cat })), !i.cat ? '' : h('em', catName(i.cat)))), h('span.so-check', icon('check'))))),
        rows.length > shown && btn('看更多', () => { shown += 120; v.redraw(); }, { kind: 'text', block: true, key: 'more' }),
        list(switchRow({ key: 'rate', title: '附上我的評分', on: rated, onchange: (x) => { rated = x; v.redraw(); } })), h('p.so-note.lb-note', { key: 'note' }, '只有這個聊天室看得到，短評不會分享。')];
    });
  });
}

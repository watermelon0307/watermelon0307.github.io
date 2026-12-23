// 和一位好友對照：兩個人都有的、對方有我沒有的。只算對方讓我看的坑單；不給「契合度」分數。
import { h, btn, segmented, empty, waiting, broken, nameOf, name, css } from '../social/kit.mjs';
import { den } from './store.mjs';
import { stateName, catName } from './kinds.mjs';
import { face } from './covers.mjs';
import { find } from './works.mjs';
await css(import.meta.url, './den.css');

export function openSame(stage, { user }) {
  return stage.push((v) => {
    let r = null, err = null, tab = 'same', n = 60; const added = new Set();
    v.title(h('span', '和 ', name(nameOf(user)), ' 對照'));
    const load = () => den.ready().then(() => den.sync()).then(() => den.same(user.id)).then((x) => { r = x; if (!x.same.length && x.only.length) tab = 'only'; }, (e) => { err = e; }).then(() => v.alive && v.redraw());
    v.draw(() => {
      if (!r) return err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting();
      if (!r.theirs) return empty({ icon: 'lock', title: '對方還沒有給你看的坑單' });
      const rows = r[tab];
      return [h('div.dn-three.top', { key: 'three' }, h('div.a', h('b', String(r.same.length)), h('small', '共同作品')), h('div', h('b', String(r.mine)), h('small', '我的')), h('div', h('b', String(r.theirs)), h('small', name(nameOf(user))))),
        segmented([['same', '都有'], ['only', '我沒有的 ' + r.only.length]], tab, (x) => { tab = x; n = 60; v.redraw(); }, { name: 'dn-same', label: '對照' }),
        rows.length ? h('div.dn-items', { key: tab, style: { marginTop: '10px' } }, rows.slice(0, n).map((x) => h('div.dn-add', { key: x.key }, h('span.dn-mini', face({ title: x.title, cat: x.cat }, { mini: true })), h('span.x', h('b', { 'data-no-hans': '' }, x.title), h('small', [catName(x.cat), x.topic, x.other && '不同改編'].filter(Boolean).join('・') || ' ')),
          tab === 'same' ? h('span.dn-vs', h('i', '我 ', stateName(x.mine, { cat: x.cat })), h('i', '對方 ', stateName(x.state, { cat: x.cat }))) : added.has(x.key) ? h('span.dn-st.d', '想看') : btn('想看', stage.run(async () => { const w = find(x.title, x.cat)?.exact ? find(x.title, x.cat).work : null; const m = await den.needMain(); await den.put({ list: m.id, title: x.title, cat: x.cat && x.cat !== 'other' ? x.cat : null, topic: x.topic || w?.topic, year: w?.year || null, series: w?.series || null, state: 'want' }); added.add(x.key); v.redraw(); }), { small: true, kind: 'soft' }))))
          : empty({ small: true, key: 'none', title: tab === 'same' ? '還沒有共同作品' : '對方有的你都有了' }), rows.length > n ? btn('顯示更多', () => { n += 120; v.redraw(); }, { kind: 'text', block: true }) : null,
        h('p.so-note.dn-wait', { key: 'note' }, '只比對作品，不代表兩人是否合得來。')];
    });
    load();
  });
}

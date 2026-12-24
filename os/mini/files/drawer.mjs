// 拉開一個抽屜：從上面看下去，一張一張疊著，月份是插在中間的導卡；裡面分的格子是有顏色的夾子。底下那條就是抽屜的面板。
import { h, icon, iconBtn, empty, time } from '../../social/kit.mjs';
import { arrange, size, SORTS } from './model.mjs';
import { box, catches, folderMenu, manner, toneOf, visits } from './acts.mjs';
import { incoming, pile } from './pile.mjs';
import { footButtons, order } from './room.mjs';
import { Line } from './send.mjs';

export function drawer(app, id) {
  const q = Line.of(app), seen = visits(app), last = seen.at(id), way = manner(app, id);
  app.page((v) => {
    v.el.classList.add('files-view', 'files-inside'); const node = () => box(app).at(id), files = () => arrange(node()?.files || [], way.get().sort, app.store.now());
    /** 大部分是照片的抽屜，一開始就用縮圖；自己改過就照自己的 */
    const grid = () => way.get().grid ?? ((n) => n.length > 2 && n.filter((f) => f.k.group === 'image' && f.v.data.t).length >= n.length * .7)(node()?.files || []);
    const p = pile(app, v, { bar: () => bar(), foot: () => foot(), fresh: (f) => seen.isNew(f, last), name: () => node()?.name, nav: () => files().flatMap((g) => g.list) });
    const bar = () => { const n = node(); v.title(n?.name || '抽屜', { sub: n ? (n.up ? n.up.name + '，' : '') + (n.total ? n.total + ' 個檔案，' + size(n.bytes) : '空的') : '' }); if (!n) { v.right(null); return; }
      v.right(n.files.length ? iconBtn(grid() ? 'list' : 'grid', grid() ? '換成清單' : '換成縮圖', () => { way.set({ grid: !grid() }); bar(); v.redraw(); }) : null, iconBtn('more', '更多', (e) => folderMenu(app, n, e.currentTarget, { leave: () => v.close(), more: [n.files.length > 1 && { icon: 'sort', label: '怎麼排', sub: SORTS.find(([k]) => k === way.get().sort)[1], run: () => order(app, way, v) }, n.files.length && { icon: 'circle-check', label: '選幾個一起處理', run: () => p.begin() }, { icon: 'send', label: '發到聊天', run: () => app.share(n.x, n.name).catch((x) => app.stage.fail(x)) }, '-'] }))); };
    const foot = () => { if (!node()) { v.foot(); return; } v.foot(footButtons(app, id)); v.f.classList.add('files-front'); };
    bar(); foot(); catches(app, v, id); v.on(q.on(() => v.redraw())); v.on(() => seen.set(id)); v.on(app.store.on(() => { if (!p.on) bar(); }));
    v.draw(() => {
      const n = node(); if (!n) return empty({ icon: 'archive', title: '這個抽屜拿掉了', text: '裡面的檔案可能搬到別的地方了。', action: { label: '回檔案櫃', onclick: () => v.close(), kind: 'ghost' } }); p.settle(); const g = files(), inn = incoming(app, id);
      return h('div.files-well', { key: 'well', class: toneOf(n), ref: p.hold }, p.on ? null : n.kids.map((k, i) => h('button.files-fold', { key: k.id, class: ['p' + (i % 3), toneOf(k)], onclick: () => drawer(app, k.id), oncontextmenu: (e) => { e.preventDefault(); folderMenu(app, k, e.currentTarget); } }, h('b', { 'data-no-hans': '' }, k.name), h('span', k.total ? k.total + ' 個檔案，' + time.ago(k.last) : '空的'), icon('chevron-right', 16))),
        inn, n.files.length ? (grid() ? h('div.files-proof', { key: 'grid' }, p.cells(g)) : h('div.files-deck', { key: 'deck' }, p.cards(g, { tabs: true }))) : !inn && !n.kids.length ? h('div.files-none', { key: 'none' }, h('b', '這個抽屜是空的'), h('p', '放進來，或到桌上按住檔案，選好再搬過來。')) : null);
    });
  });
}

// 空間：用了多少、誰放得最多、哪幾個最大、我剛刪掉的（可以放回來，或清空把空間還出來）。
import { h, avatar, btn, empty, list, row, section, time } from '../../social/kit.mjs';
import { dropBlob } from '../../social/media.mjs';
import { real, ROOM, size, TONE } from './model.mjs';
import { box, each, who } from './acts.mjs';
import { bin } from '../notes/bin.mjs';
import { usage } from './room.mjs';
import { mini } from './pile.mjs';
import { openFile } from './paper.mjs';

export function space(app) {
  app.page((v) => {
    v.el.classList.add('files-view'); v.title('空間'); const b = bin(app); usage(app).then(() => v.redraw());
    const clear = async () => {
      const l = b.list(); if (!await app.stage.confirm({ title: '清空剛刪掉的？', text: '這 ' + l.length + ' 個就放不回來了，空間馬上還出來。', ok: '清空', danger: true })) return;
      const used = new Set(app.store.list('version').flatMap((x) => [...(x.data.p || []), x.data.t])), ids = [...new Set(l.flatMap((x) => x.p || []))].filter((id) => !used.has(id)); if (ids.length) await each(ids, dropBlob); b.forget(...l.map((x) => x.i)); await usage(app); v.redraw(); app.toast('清空了');
    };
    v.draw(() => {
      const x = box(app), mine = x.files.reduce((n, f) => n + f.all, 0), l = b.list(), gone = l.reduce((n, y) => n + (y.p?.length ? y.s || 0 : 0), 0), all = app.usage == null ? null : real(app.usage), rest = all == null ? 0 : Math.max(0, all - mine - gone), most = real(ROOM), by = new Map(); for (const f of x.files) for (const y of f.vs) by.set(y.author, (by.get(y.author) || 0) + (y.data.s || 0));
      const people = [...by].sort((a, z) => z[1] - a[1]), big = [...x.files].sort((a, z) => z.all - a.all).slice(0, 8), part = (key, label, n, cls) => (n > 0 ? { key, label, n, cls } : null), parts = [part('files', '檔案庫', mine, 'a'), part('rest', '其他小程式的照片和檔案', rest, 'b'), part('gone', '剛刪掉、還沒清空的', gone, 'c')].filter(Boolean);
      return [h('div.files-total', { key: 'total' }, h('p', h('b', size(all ?? mine)), h('span', '用掉了，一共 ' + size(most))), h('div.bar', { role: 'img', 'aria-label': parts.map((p) => p.label + ' ' + size(p.n)).join('，') }, parts.map((p) => h('i', { key: p.key, class: p.cls, style: { width: Math.max(.6, p.n / most * 100) + '%' } }))), h('ul', parts.map((p) => h('li', { key: p.key }, h('i', { class: p.cls }), h('span', p.label), h('b', size(p.n)))), h('li', { key: 'left' }, h('i.d'), h('span', '還能放'), h('b', size(Math.max(1, most - (all ?? mine))))))),
        people.length > 1 ? section('誰放的', { key: 'who' }, list(people.map(([p, n]) => row({ key: p, lead: avatar(app.room.person(p), 40), person: app.room.person(p), title: who(app, p), value: size(n), chevron: false })))) : null,
        big.length ? section('最大的', { key: 'big' }, h('div.files-tray.flat', h('div.files-sheets', big.map((f) => h('button.files-card', { key: f.id, onclick: () => openFile(app, f.id) }, mini(f), h('span.t', h('b.files-name', { 'data-no-hans': '' }, h('span', f.name)), h('small', (f.up ? '在' + f.up.name : '在桌上') + (f.vs.length > 1 ? '，' + f.vs.length + ' 版' : ''))), h('span.r', h('small', size(f.all)))))))) : null,
        section('剛刪掉的', { key: 'bin', note: '只列出你刪的。三十天之後會自己清掉，在那之前還會占空間。', more: l.length ? { label: '清空', onclick: app.run(clear) } : null }, l.length ? list(l.map((y) => row({ key: y.i, icon: y.d ? 'archive' : 'file', tone: TONE.other, title: h('span.so-clip', { 'data-no-hans': '' }, y.t), sub: time.ago(y.at) + '，' + (y.d ? y.n + ' 個檔案，' : '') + size(y.s || 1), chevron: false, end: btn('放回來', app.run(async () => { await b.back(y.i); v.redraw(); app.toast('放回來了'); }), { small: true }) }))) : empty({ title: '沒有剛刪掉的東西', small: true }))];
    });
  });
}

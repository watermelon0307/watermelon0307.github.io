// 第一頁：一座檔案櫃。每個抽屜前面一張標籤；裡面放得越多，上面露出來的紙就越厚，冒出來的小籤是有哪幾種檔案。
import { h, icon, iconBtn, btn, finder, chips, empty, progress } from '../../social/kit.mjs';
import { rpc } from '../../social/net.mjs';
import { arrange, find, size, sorted, real, ROOM, GROUPS, TONE, SORTS } from './model.mjs';
import { box, catches, choose, each, folderMenu, manner, newFolder, starred, toneOf, visits } from './acts.mjs';
import { incoming, label, mini, pile } from './pile.mjs';
import { openFile } from './paper.mjs';
import { drawer } from './drawer.mjs';
import { Line } from './send.mjs';
import { fromChat } from './chat.mjs';
import { space } from './space.mjs';

/** 這個聊天室的共享空間用了多少（全部小程式加起來） */
export async function usage(app) { try { app.usage = (await rpc('mini_apps', { p_room: app.room.id })).bytes || 0; } catch { app.usage ??= null; } return app.usage; }
export const footButtons = (app, into) => [btn('從聊天加入', () => fromChat(app, into), { icon: 'message' }), btn('放檔案', () => choose(app, { into }).catch((e) => app.stage.fail(e)), { kind: 'main', icon: 'plus' })];

let mending = '';
export function room(app) {
  const s = app.store, q = Line.of(app), seen = visits(app), way = manner(app, null); if (seen.first()) seen.set(null);
  app.page((v) => {
    v.el.classList.add('files-view'); let shown = seen.at(null); const p = pile(app, v, { bar: () => bar(), foot: () => foot(), fresh: (f) => seen.isNew(f, shown), name: () => '檔案庫', nav: () => desk().flatMap((g) => g.list) });
    const desk = () => arrange(box(app).desk, way.get().sort, s.now());
    const bar = () => { v.title('檔案庫', { sub: app.room.title }); v.right(iconBtn('search', '找檔案', () => search(app)), app.more(() => [{ icon: 'archive', label: '新的抽屜', run: () => newFolder(app) }, box(app).desk.length > 1 && { icon: 'sort', label: '桌上的排法', sub: SORTS.find(([k]) => k === way.get().sort)[1], run: () => order(app, way, v) }, box(app).desk.length && { icon: 'circle-check', label: '選幾個一起處理', run: () => p.begin() }, { icon: 'database', label: '空間、剛刪掉的', run: () => space(app) }])); };
    const foot = () => v.foot(footButtons(app, null)); bar(); foot(); catches(app, v, null);
    v.on(q.on(() => { v.redraw(); if (!q.jobs.length && q.last) { q.last = null; usage(app).then(() => v.redraw()); } })); usage(app).then(() => v.alive && v.redraw()); v.onShow(() => { shown = seen.at(null); usage(app).then(() => v.redraw()); }); v.onHide(() => seen.set(null)); v.on(() => seen.set(null));
    v.draw(() => {
      const b = box(app); mend(app, b); p.settle(); const inn = incoming(app), loose = b.desk.length || inn;
      return [
        p.on ? null : h('div.files-case', { key: 'case' }, pins(app, b), b.roots.map((n) => front(app, n, seen)), h('button.files-drawer.blank', { key: 'add', 'aria-label': '新的抽屜', onclick: () => newFolder(app) }, h('span.face', h('span.slip', icon('plus', 18)), h('i.pull'))), !b.roots.length ? ['旅行', '合約', '作業'].map((t) => h('button.files-drawer.blank', { key: t, 'aria-label': '新的抽屜：' + t, onclick: () => newFolder(app, null, t) }, h('span.face', h('span.slip', h('b', t)), h('i.pull')))) : null),
        loose ? h('section.files-tray', { key: 'tray' }, h('h3', b.roots.length ? '桌上還沒收的' : '桌上', b.desk.length ? h('span', String(b.desk.length)) : null), inn, h('div.files-sheets', { key: 'sheets', ref: p.hold }, p.cards(desk()))) : h('p.files-say', { key: 'say' }, b.roots.length ? '桌上是空的，都收好了。' : '點一個抽屜寫上名字，或先把檔案放在桌上，之後再收。一個檔案最大 20 MB。'),
        p.on ? null : h('button.files-used', { key: 'used', onclick: () => space(app) }, h('span', h('span', app.usage == null ? '共享空間' : app.usage ? '共享空間用了 ' + size(real(app.usage)) + '，一共 ' + size(real(ROOM)) : '共享空間一共 ' + size(real(ROOM)) + '，還沒有人用'), icon('chevron-right', 15)), progress(app.usage || 0, ROOM, { label: '共享空間' }))];
    });
  });
}
/** 兩個人同時把對方的抽屜收進自己裡面：大家都看得到，順手把資料也修好 */
function mend(app, b) { const id = [...b.cut].join(); if (!id || id === mending) return; mending = id; each([...b.cut], (one) => app.store.save(one, { parent: null }, { force: true })).catch(() => {}); }

/** 有星號的：用磁鐵吸在櫃子上 */
function pins(app, b) { const l = b.files.filter(starred).sort((x, y) => y.at - x.at).slice(0, 20); return l.length ? h('div.files-pins', { key: 'pins', role: 'group', 'aria-label': '有星號的' }, l.map((f) => h('button', { key: f.id, 'aria-label': f.name, onclick: () => openFile(app, f.id, { nav: l }) }, h('span.pin', { class: f.k.tone }, mini(f)), h('small.so-clip', { 'data-no-hans': '' }, f.base)))) : null; }
function front(app, n, seen) {
  const thick = n.total ? Math.min(9, 2 + Math.ceil(Math.log2(n.total + 1) * 1.35)) : 0, fresh = box(app).files.some((f) => { let up = f.up; while (up && up !== n) up = up.up; return up && seen.isNew(f); });
  return h('button.files-drawer', { key: n.id, class: [toneOf(n), n.total ? 'has' : ''], style: { '--n': thick }, 'aria-label': n.name + '，' + (n.total ? n.total + ' 個檔案' : '空的') + (fresh ? '，有新的' : ''), onclick: (e) => pull(e.currentTarget, () => drawer(app, n.id)), oncontextmenu: (e) => { e.preventDefault(); folderMenu(app, n, e.currentTarget); } },
    n.total ? [h('span.tabs', { 'aria-hidden': 'true' }, GROUPS.filter(([g]) => n.groups.has(g)).map(([g]) => h('i', { key: g, class: TONE[g] }))), h('span.in', { 'aria-hidden': 'true' })] : null,
    h('span.face', h('span.slip', h('b', { 'data-no-hans': '' }, n.name), h('small', n.total ? String(n.total) : '空')), h('i.pull'), fresh ? h('i.files-new') : null));
}
/** 拉開抽屜：往自己這邊動一下再換頁 */
const pull = (el, go) => { const face = el.querySelector('.face'); if (matchMedia('(prefers-reduced-motion: reduce)').matches || !face?.animate) { go(); return; } face.animate([{ transform: 'none' }, { transform: 'translate3d(0,9px,0) scale(1.015)' }], { duration: 150, easing: 'cubic-bezier(.3,.7,.3,1)' }).finished.then(go, go); };
export async function order(app, way, v) { const r = await app.stage.choose({ title: '怎麼排', value: way.get().sort, items: SORTS.map(([id, title]) => ({ id, title })) }); if (r) { way.set({ sort: r }); v.redraw(); } }

/** 找檔案：不分抽屜。沒打字的時候就是全部，新的在前 */
export function search(app) {
  let q = '', kind = '', sort = 'new';
  app.page((v) => {
    v.el.classList.add('files-view'); const by = (p) => app.room.nameOf(p), hits = () => find(box(app), q, by).filter((f) => !kind || (kind === 'star' ? starred(f) : f.k.group === kind)), groups = () => sorted(hits(), q, by).map((g) => ({ ...g, in: arrange(g.list, sort, app.store.now()) }));
    const bar = () => { v.title('找檔案'); v.right(iconBtn('sort', '怎麼排', () => order(app, { get: () => ({ sort }), set: (o) => { sort = o.sort; } }, v))); }, p = pile(app, v, { bar, foot: () => v.foot(), nav: () => groups().flatMap((g) => g.in.flatMap((x) => x.list)), name: () => q.trim() || '檔案' }); bar();
    v.draw(() => {
      p.settle(); const b = box(app), l = hits(), count = (g) => b.files.filter((f) => (g === 'star' ? starred(f) : f.k.group === g)).length;
      return [p.on ? null : h('div', { key: 'q', 'data-audit': 'off' }, finder({ value: q, placeholder: '檔名、備註、內容開頭、誰放的', label: '找檔案', oninput: (t) => { q = t; v.redraw(); } })),
        p.on ? null : h('div.files-kinds', { key: 'k' }, chips([['', '全部'], ...GROUPS.filter(([g]) => count(g)), ...(count('star') ? [['star', '有星號的']] : [])], kind, (k) => { kind = k; v.redraw(); }, { line: true, label: '種類' })),
        l.length ? h('div', { key: 'l', ref: p.hold }, groups().map((g) => h('div.files-tray.flat', { key: g.key }, g.label ? h('h3', { 'data-no-hans': '' }, g.label) : null, h('div.files-sheets', p.cards(g.in, { q, extra: (f) => (f.up ? '在' + f.up.name : '在桌上') }))))) : b.files.length ? h('p.files-say', { key: 'no' }, q.trim() ? '沒有跟「' + q.trim() + '」有關的檔案。' : '沒有這一種檔案。') : empty({ icon: 'search', title: '還沒有檔案可以找', small: true })];
    });
  });
}

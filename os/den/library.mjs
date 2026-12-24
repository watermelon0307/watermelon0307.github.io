// 坑單首頁：一座書架。最上面是動漫作品坑單（書背就是自己放進去的作品），下面每份坑單是架上一件不同的物件。
import { h, icon, iconBtn, btn, row, list, section, finder, empty, waiting, broken, name, nameOf, css } from '../social/kit.mjs';
import { go } from '../social/go.mjs';
import { den } from './store.mjs';
import { KINDS, kindOf, threeOf } from './kinds.mjs';
import { thing, spine, toneOf } from './covers.mjs';
import { itemRow } from './bits.mjs';
await css(import.meta.url, './den.css');

/** 三個數字：點了就看那一組。big＝第一個放大 */
export const three = (kind, nums) => h('span.dn-three', nums.map((n, i) => h('span', { class: i ? '' : 'a' }, h('b', String(n)), h('small', threeOf(kind)[i]))));

export function openLibrary(stage, { user } = {}) {
  if (user) return theirs(stage, typeof user === 'string' ? { id: user } : user);
  return stage.push((v) => {
    let ready = false, err = null;
    v.title('坑單', { big: true });
    v.right(iconBtn('search', '搜尋作品', () => openSearch(stage)), iconBtn('plus', '新增', (e) => stage.menu(e.currentTarget, [
      { icon: 'plus', label: '新增坑單', run: () => openKinds(stage) }, { icon: 'ticket', label: '輸入分享碼', run: () => byCode(stage) }, { icon: 'clipboard-list', label: '辨識坑單', run: () => import('./io.mjs').then((m) => m.openImport(stage)) }])));
    v.draw(() => {
      if (!ready || den.fresh) return err ? empty({ icon: 'circle-alert', title: '坑單打不開', text: err, action: { label: '再試一次', onclick: load } }) : waiting();
      const main = den.main(), rest = den.lists().filter((l) => l !== main && l.id !== main?.id), W = Math.min(v.root?.clientWidth || v.el.clientWidth, 720) - 64;
      const items = main ? den.items(main.id) : [], s = den.stats(main?.id || '-');
      return [
        h('button.dn-hero', { key: 'hero', onclick: async () => open(stage, main || await den.needMain()), 'aria-label': (main?.title || '我的二次元坑單') + '，' + threeOf('anime').map((t, i) => t + ' ' + s.three[i]).join('，') },
          h('h2', h('span.so-clip', main?.title || '我的二次元坑單'), icon('chevron-right')),
          h('span.dn-shelf', items.length ? books(items, W) : h('span.hint', '從第一部開始放')), h('span.dn-plank'), items.length ? three('anime', s.three) : null),
        items.length ? null : btn('新增作品', async () => (await import('./addworks.mjs')).openAddWorks(stage, { list: (await den.needMain()).id }), { key: 'first', kind: 'main', class: 'dn-first' }),
        s.wait ? section('', { key: 'wait' }, list(row({ icon: 'circle-help', title: '待確認', value: s.wait + ' 部', onclick: () => open(stage, main, { state: 'wait' }) }))) : null,
        h('div.dn-rack', { key: 'rack' }, rest.map((l) => cell(stage, l, (e) => { e.preventDefault(); listMenu(stage, e.currentTarget, l); })),
        h('button.dn-cell.new', { key: 'new', onclick: () => openKinds(stage) }, h('span.up', h('i', icon('plus', 20))), h('span.dn-plank'), h('b', '新增坑單')))
      ];
    });
    const load = () => { err = null; den.ready().then(() => { ready = true; if (v.alive) v.redraw(); }, (e) => { err = e.message; v.redraw(); }); };
    v.on(den.on(() => v.redraw())); load();
  });
}
/** 別人的書架：只有他讓我看的那幾份 */
function theirs(stage, user) {
  return stage.push((v) => {
    let ls = null, err = null; v.title(user.id && (user.remark || user.nickname) ? h('span', name(nameOf(user)), ' 的坑單') : '坑單');
    const load = () => den.of(user.id).then((x) => { ls = x.filter((l) => l.raw !== 'nest'); }, (e) => { err = e; }).then(() => v.alive && v.redraw());
    v.draw(() => (!ls ? (err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting()) : !ls.length ? empty({ icon: 'library', title: '沒有給你看的坑單' }) : h('div.dn-rack', { style: { marginTop: '8px' } }, ls.map((l) => cell(stage, l)))));
    load();
  });
}
const cell = (stage, l, menu) => h('button.dn-cell', { key: l.id, onclick: () => open(stage, l), oncontextmenu: menu }, h('span.up', thing(l.kind, { tone: toneOf(l), n: l.n, img: l.cover?.img })), h('span.dn-plank'), h('b', l.title), h('small', l.n + ' ' + kindOf(l.kind).unit));
/** 推角、周邊、虛擬收藏各有自己的畫面；其他都是一般坑單。別人的那幾種先向伺服器拿看得到的部分 */
const OWN = { oc: () => import('./oc.mjs'), oshi: () => import('./oshi.mjs'), goods: () => import('./goods.mjs'), vault: () => import('./vault.mjs') };
export const ownRoom = (l) => OWN[l?.raw || l?.kind] || null;
const open = async (stage, l, o) => {
  const room = ownRoom(l); if (!room) return go(stage, 'list', { id: l.id, ...o }); if (l.mine !== false) return go(stage, l.kind);
  try { const [m, d] = await Promise.all([room(), den.open({ id: l.id })]); if (d) m.openShared(stage, d); else stage.toast('這一份已經收回了'); } catch (e) { stage.fail(e); }
};
/** 書背放到剛好排滿；放不下的不擠，沒放滿就留白（最後一本斜靠著） */
function books(items, width) {
  const out = []; let used = 0;
  for (const it of items) { const s = spine(it), w = parseInt(s.style.width, 10) + 2; if (used + w > width) break; used += w; out.push(s); }
  if (out.length > 2 && out.length < items.length + 1 && width - used > 46) out[out.length - 1].classList.add('lean');
  return out;
}
function listMenu(stage, at, l) {
  stage.menu(at, [{ icon: 'settings', label: '坑單設定', run: () => import('./listset.mjs').then((m) => m.openListSet(stage, { id: l.id })) }, { icon: 'trash', label: '刪除坑單', bad: true, run: () => import('./listset.mjs').then((m) => m.removeList(stage, l)) }]);
}

/** 新增：二十一種 */
export function openKinds(stage) {
  return stage.push((v) => {
    v.title('新增坑單');
    v.draw(() => h('div.dn-pick', KINDS.map((k) => h('button', { key: k.id, onclick: stage.run(async () => {
      let title = k.name;
      if (k.id === 'custom') { title = await stage.ask({ title: '坑單名稱', max: 40, allowEmpty: false, ok: '新增', placeholder: '輸入名稱' }); if (!title) return; }
      const same = den.lists({ kind: k.id }).length, l = await den.putList({ kind: k.id, title: same && k.id !== 'custom' ? title + ' ' + (same + 1) : title, fields: k.fields, ...(k.id === 'anime' && !den.main() ? { main: true, title: '我的二次元坑單' } : {}) });
      await go(stage, 'list', { id: l.id }); if (stage.views.includes(v)) stage.pop(v);
    }) }, thing(k.id, { size: 84 }), h('b', k.name)))));
  });
}
/** 分享碼 */
export async function byCode(stage) {
  const code = await stage.ask({ title: '輸入分享碼', max: 14, allowEmpty: false, ok: '打開', placeholder: '十個字的分享碼', raw: true, check: (t) => (t.replace(/[\s-]/g, '').length === 10 ? '' : '分享碼是十個英文字母和數字。') });
  if (code) go(stage, 'list', { code: code.replace(/[\s-]/g, '').toUpperCase() });
}
/** 跨坑單找作品 */
export function openSearch(stage) {
  return stage.push((v) => {
    let q = '', n = 60; v.title('搜尋作品');
    v.draw(() => { const hits = q.trim() ? den.items(null, { q }) : []; return [finder({ value: q, placeholder: '搜尋作品', oninput: (t) => { q = t; n = 60; v.redraw(); } }),
      !q.trim() ? null : hits.length ? h('div.dn-items', hits.slice(0, n).map((i) => itemRow(i, den.list(i.list), { where: true, onclick: () => import('./work.mjs').then((m) => m.openWork(stage, { id: i.id })) })), hits.length > n && btn('顯示更多', () => { n += 120; v.redraw(); }, { kind: 'text', block: true })) : empty({ small: true, title: '坑單裡沒有這部', action: { label: '新增作品', onclick: async () => (await import('./addworks.mjs')).openAddWorks(stage, { list: (await den.needMain()).id, q }) } })]; });
    v.on(den.on(() => v.redraw())); requestAnimationFrame(() => v.el.querySelector('input')?.focus({ preventScroll: true }));
  });
}

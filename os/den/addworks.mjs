// 新增作品：一個輸入框，打字就從作品對照表提示；按一下就放進去，可以一直加。對照表沒有的照打的存。
//   openAddWorks(stage, { list, q, browse })。狀態先選好（記得上次的），加的每一筆都用它。
import { h, icon, iconBtn, btn, chips, row, list as rowsBox, section, finder, css } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { den } from './store.mjs';
import { withOne, CATS, kindOf, statesOf, stateName, lineOf } from './kinds.mjs';
import { suggest, find, works, keyOf, norm } from './works.mjs';
import { face } from './covers.mjs';
await css(import.meta.url, './den.css');

/** 對照表的一部 → 坑單的一筆 */
export const fromWork = (w) => ({ title: w.title, cat: w.cat, sub: w.sub, topic: w.topic, year: w.year || null, series: w.series || null, alt: w.ja ? [w.ja] : [] });

export function openAddWorks(stage, { list: id, q = '', browse = false } = {}) {
  return stage.push((v) => {
    const l = den.list(id), K = kindOf(l.kind), S = statesOf(l.kind), known = K.cats.length > 0;
    let state = prefs.peek('den:state:' + l.kind) || (l.kind === 'anime' ? 'done' : S[0][0]), added = [], cat = '', n = 40, all = browse;
    if (!S.some(([s]) => s === state)) state = S[0][0];
    v.title(withOne('新增', K), { sub: l.title });
    v.right(iconBtn('clipboard-list', '貼上清單', () => import('./io.mjs').then((m) => m.openPaste(stage, { list: id }))));
    const box = () => v.el.querySelector('.so-find input'), have = () => new Map(den.items(id).map((i) => [i.key + '|' + norm(i.title), i]));
    const add = async (p) => {
      const it = await den.put({ ...p, list: id, state, ...(state === 'done' && K.prog ? { times: 1 } : {}) }); added.unshift(it.id);
      q = ''; const el = box(); if (el) { el.value = ''; if (!all) el.focus({ preventScroll: true }); } v.redraw();
    };
    const undo = async (x) => { await den.drop(x); added = added.filter((i) => i !== x); v.redraw(); };
    const typed = () => { const t = q.trim(), hit = known ? find(t) : null; if (hit?.exact && !hit.season) return add(fromWork(hit.work)); return add({ title: t, cat: hit?.work.cat || (K.cats.length === 1 ? K.cats[0] : ''), ...(hit ? { topic: hit.work.topic, sub: hit.work.sub, series: hit.work.series || null } : {}) }); };
    v.draw(() => {
      const t = q.trim(), got = have(), dup = (p) => got.get(keyOf(p) + '|' + norm(p.title));
      const hits = known && t ? suggest(t, { cats: K.cats, limit: 7 }).filter((w) => l.kind === 'anime' || K.cats.includes(w.cat)) : [], exact = hits.some((w) => norm(w.title) === norm(t));
      const one = (w) => { const had = dup({ title: w.title, cat: w.cat }), names = [w.ja, w.en, ...w.alt].filter((x) => x && t && norm(x).includes(norm(t)) && !norm(w.title).includes(norm(t))); return h('div.dn-add', { key: w.id }, h('span.dn-mini', face({ title: w.title, cat: w.cat }, { mini: true })), h('span.x', h('b', { 'data-no-hans': '' }, w.title), h('small', names[0] || [lineOf(w), w.year || ''].filter(Boolean).join('・'))),
        had ? h('span.dn-st.a', stateName(had.state, { kind: l.kind, cat: had.cat })) : iconBtn('plus', '加入' + w.title, stage.run(() => add(fromWork(w))), { class: 'dn-plus' })); };
      return [
        finder({ value: q, placeholder: '輸入' + K.one + '名稱', oninput: (x) => { q = x; v.redraw(); }, onenter: () => { if (q.trim()) typed().catch((e) => stage.fail(e)); } }),
        h('div.dn-as', { key: 'as' }, chips(S, state, (s) => { state = s; prefs.set('den:state:' + l.kind, s); v.redraw(); }, { line: true, label: '加進去的狀態' })),
        t ? h('div.dn-items', { key: 'hits' }, hits.map(one), !exact ? h('div.dn-add', { key: 'typed' }, h('span.dn-mini.pen', icon('pencil', 17)), h('span.x', h('b', { 'data-no-hans': '' }, t), h('small', '照這樣加入')), dup({ title: t, cat: '' }) ? h('span.dn-st.a', '已加入') : iconBtn('plus', '加入' + t, stage.run(typed), { class: 'dn-plus' })) : null)
          : all ? [chips([['', '全部'], ...CATS.filter((c) => K.cats.includes(c[0])).map((c) => [c[0], c[1]])], cat, (c) => { cat = c; n = 40; v.redraw(); }, { line: true, key: 'cat', label: '分類' }), h('div.dn-items', { key: 'all' }, common(K.cats, cat).slice(0, n).map(one)), common(K.cats, cat).length > n ? btn('顯示更多', () => { n += 60; v.redraw(); }, { kind: 'text', block: true, key: 'm' }) : null]
          : added.length ? section('剛加入 ' + added.length + ' ' + K.unit, { key: 'new' }, h('div.dn-items', { style: { margin: 0 } }, added.map((x) => den.item(x)).filter(Boolean).map((i) => h('div.dn-add', { key: i.id }, h('span.dn-mini', face(i, { mini: true })), h('span.x', h('b', { 'data-no-hans': '' }, i.title), h('small', [lineOf(i), stateName(i.state, { kind: l.kind, cat: i.cat })].filter(Boolean).join('・'))), iconBtn('x', '拿掉' + i.title, stage.run(() => undo(i.id)))))))
          : known ? section('', { key: 'ways' }, rowsBox(row({ icon: 'layers', title: '從常見作品挑', onclick: () => { all = true; v.redraw(); } }), row({ icon: 'clipboard-list', title: '貼上清單', sub: '每行一' + K.unit, onclick: () => import('./io.mjs').then((m) => m.openPaste(stage, { list: id })) }))) : null
      ];
    });
    v.foot(btn('完成', () => v.close(), { kind: 'main' }));
    if (!browse) requestAnimationFrame(() => setTimeout(() => box()?.focus({ preventScroll: true }), 320));
  });
}
const common = (cats, cat) => works().filter((w) => (cat ? w.cat === cat : cats.includes(w.cat)));

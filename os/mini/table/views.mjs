// 同一批列的另外三種看法：卡片、看板（照一個單選欄）、日曆（照一個日期欄）。
import { h, icon, btn, empty, time } from '../../social/kit.mjs';
import { split, total } from './model.mjs';
import { face, thumb } from './face.mjs';
import { drag, slot } from './drag.mjs';

/** 卡片上放哪幾欄：有填的、短的，最多 n 欄 */
const facts = (ctx, row, cols, skip, n) => cols.filter((c) => c.id !== 't' && !skip.includes(c) && c.t !== 'pic' && ctx.sh.raw(row, c) != null).slice(0, n).map((c) => h('div', { key: c.id }, h('dt', c.n), h('dd', face(ctx.sh, row, c, true))));
const heading = (g) => h('header', g.opt ? h('i', { class: 't' + (g.opt.c ?? 7) }) : null, h('b', { 'data-no-hans': '' }, g.label), h('small', String(g.rows.length)));

export function cards(ctx, o) {
  const { sh } = ctx, cols = o.cols(), pic = cols.find((c) => c.t === 'pic'), look = o.look(), MAX = o.more.n;
  const one = (r) => { const shot = pic && sh.raw(r, pic)?.[0]; return h('button.tbl-item', { key: r.id, class: [pic && 'shot'], onclick: () => o.open(r) }, pic && (shot ? h('span.pic', { style: { aspectRatio: String(Math.max(.68, Math.min(1.5, shot.w / shot.h || 1))) } }, thumb(shot)) : h('span.pic.none', { 'data-no-hans': '' }, [...(r.title || '？')][0])), h('b', { 'data-no-hans': '' }, r.title || '沒有名稱'), h('dl', facts(ctx, r, cols, [], pic ? 3 : 5))); };
  const block = (rows) => h('div.tbl-cards', { class: pic && 'shots' }, rows.map(one)); let left = MAX;
  const cut = (rows) => { const a = rows.slice(0, Math.max(0, left)); left -= a.length; return a; }, n = look.rows.length;
  return [look.groups ? look.groups.map((g) => { const rows = cut(g.rows); return rows.length ? h('section.tbl-group', { key: g.key }, heading(g), block(rows)) : null; }) : block(cut(look.rows)), n > MAX && h('div.tbl-morebtn', { key: 'more' }, btn('再看 ' + Math.min(60, n - MAX) + ' 列', () => { o.more.n += 60; o.redraw(); }, { kind: 'ghost' }))];
}

/** 看板：一個選項一欄。拖過去就改那一格；用鍵盤的人打開卡片改也一樣 */
export function lanes(ctx, o) {
  const { sh } = ctx, by = o.by; let over = null;
  const el = h('div.tbl-lanes', { 'data-scroll': 'x', role: 'list' }), cards = () => o.cols().filter((c) => c !== by);
  const off = drag(el, {
    pick: (t) => { const n = t.closest('.tbl-tag'); return n ? { el: n, data: n.dataset.id } : null; },
    over: (x, y) => { const lane = document.elementFromPoint(x, y)?.closest('.tbl-lane'); const next = lane && el.contains(lane) ? { key: lane.dataset.key, i: slot(lane, y, '.tbl-tag') } : null; if (next?.key !== over?.key || next?.i !== over?.i) { over = next; draw(); } },
    drop: (id) => { const r = sh.row(id), to = over; if (!r || !to) return; const g = groups().find((x) => x.key === to.key), list = g.rows.filter((x) => x.id !== id), a = list[to.i - 1], z = list[to.i]; const moved = !ctx.st.sort.length && list.length; if ((sh.raw(r, sh.col(by.id)) || '') !== to.key) ctx.put(r, sh.col(by.id), to.key || null, true); if (moved && r.n == null) ctx.app.store.save(r.id, { pos: a && z ? (a.pos + z.pos) / 2 : a ? a.pos + 512 : z.pos - 512 }).catch((e) => ctx.app.stage.fail(e)); },
    leave: () => { over = null; draw(); }
  });
  const groups = () => split(sh, o.look().rows, sh.col(by.id), true);
  const draw = () => { const cs = cards(), pic = cs.find((c) => c.t === 'pic'); o.paint(el, groups().map((g) => h('section.tbl-lane', { key: g.key || '-', role: 'listitem', data: { key: g.key }, class: over?.key === g.key && 'over' }, h('header', g.opt ? h('i', { class: 't' + (g.opt.c ?? 7) }) : null, h('b', { 'data-no-hans': '' }, g.label), h('small', String(g.rows.length)), cs.filter((c) => c.a === 'sum').slice(0, 1).map((c) => h('small.sum', total(sh, g.rows, c)))),
    h('div.in', { 'data-scroll': 'y' }, g.rows.slice(0, 200).map((r, i) => [over?.key === g.key && over.i === i && h('i.tbl-gap', { key: 'gap' }), h('button.tbl-tag', { key: r.id, class: pic && sh.raw(r, pic) && 'pic', data: { id: r.id }, onclick: () => o.open(r) }, pic && sh.raw(r, pic) && thumb(sh.raw(r, pic)[0]), h('b', { 'data-no-hans': '' }, r.title || '沒有名稱'), facts(ctx, r, cs, [by], 2).length ? h('dl', facts(ctx, r, cs, [by], 2)) : null)]), over?.key === g.key && over.i >= g.rows.length && h('i.tbl-gap', { key: 'gap' }),
      h('button.tbl-plus', { key: 'plus', onclick: () => o.add({ [by.id]: g.key || null }) }, icon('plus', { style: { '--i': '16px' } }), '加一列'))))); };
  return { el, build: draw, stop: off };
}

/** 日曆：平板看得到名稱，手機看得到有幾件，點那天看清單 */
export function month(ctx, o) {
  const { sh } = ctx, on = o.on, rows = o.look().rows, map = new Map(); for (const r of rows) { const d = sh.raw(r, on)?.slice(0, 10); if (d) (map.get(d) || map.set(d, []).get(d)).push(r); }
  const st = o.at, days = time.monthGrid(st.y, st.m - 1), today = time.dayKey(), wide = document.documentElement.classList.contains('wos-wide'), none = rows.length - [...map.values()].reduce((a, b) => a + b.length, 0);
  for (const l of map.values()) l.sort((a, b) => (sh.raw(a, on) < sh.raw(b, on) ? -1 : 1));
  const turn = (d) => { const x = new Date(st.y, st.m - 1 + d, 1); st.y = x.getFullYear(); st.m = x.getMonth() + 1; st.day = null; o.redraw(); }, pick = st.day || (today.startsWith(st.y + '-' + String(st.m).padStart(2, '0')) ? today : [...map.keys()].filter((k) => k.startsWith(st.y + '-' + String(st.m).padStart(2, '0'))).sort()[0]);
  const clock = (r) => sh.raw(r, on)?.slice(11, 16);
  return h('div.tbl-cal', h('header', h('button.so-ib', { 'aria-label': '上個月', onclick: () => turn(-1) }, icon('chevron-left')), h('h2', h('b', String(st.m)), ' 月', h('small', String(st.y))), h('button.so-ib', { 'aria-label': '下個月', onclick: () => turn(1) }, icon('chevron-right'))),
    h('div.wk', '日一二三四五六'.split('').map((d) => h('span', { key: d }, d))),
    h('div.days', days.map((d) => { const list = map.get(d.key) || []; return h('button.day', { key: d.key, class: [!d.in && 'out', d.key === today && 'now', d.key === pick && 'on'], 'aria-label': d.key + '，' + list.length + ' 列', 'aria-pressed': d.key === pick, onclick: () => { st.day = d.key; o.redraw(); } }, h('b', String(d.day)), wide ? h('span.ls', list.slice(0, 3).map((r) => h('span.so-clip', { key: r.id, 'data-no-hans': '' }, r.title || '沒有名稱')), list.length > 3 && h('small', '還有 ' + (list.length - 3))) : list.length ? h('i', list.length > 1 ? String(list.length) : '') : null); })),
    pick && h('section.tbl-dayrows', { key: pick }, h('header', h('b', +pick.slice(5, 7) + ' 月 ' + +pick.slice(8) + ' 日'), h('small', '星期' + '日一二三四五六'[new Date(pick + 'T00:00').getDay()])), (map.get(pick) || []).map((r) => h('button.tbl-line', { key: r.id, onclick: () => o.open(r) }, h('time', clock(r) || ''), h('b', { 'data-no-hans': '' }, r.title || '沒有名稱'), facts(ctx, r, o.cols(), [on], 2).length ? h('dl', facts(ctx, r, o.cols(), [on], 2)) : null)), !(map.get(pick) || []).length && h('p.tbl-hint', '這天沒有'), h('button.tbl-plus', { onclick: () => o.add({ [on.id]: pick + (on.tm ? 'T12:00' : '') }) }, icon('plus', { style: { '--i': '16px' } }), '加一列')),
    none > 0 && h('p.tbl-hint', { key: 'none' }, none + ' 列沒有「' + on.n + '」，不會出現在日曆上。'));
}
/** 還沒有適合的欄位時：一個按鈕就補好 */
export const needCol = (text, label, run) => empty({ icon: 'columns', title: text, action: { label, onclick: run } });

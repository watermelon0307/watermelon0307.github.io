// 篩選、排序、分組：只影響我看到的樣子；要給大家一起用，存成檢視。
import { h, btn, iconBtn, input, select, segmented, chips, section } from '../../social/kit.mjs';
import { testsFor, NUMERIC, newId, fresh } from './model.mjs';

/** 這一欄可以拿來填的值 */
function value(ctx, c, w, change) {
  const label = c.n + '的條件';
  if (c.t === 'one' || c.t === 'many') return select([['', '選一個'], ...c.opts.map((o) => [o.id, o.n])], w.v || '', (v) => change(v || null), { label });
  if (c.t === 'who') return select([['', '選人'], ...ctx.app.room.people.map((p) => [p.id, p.me ? '我' : ctx.app.room.nameOf(p.id)])], w.v || '', (v) => change(v || null), { label });
  if (c.t === 'date') return input({ type: 'date', value: w.v || '', label, onchange: (v) => change(v || null) });
  return input({ value: w.v ?? '', raw: true, max: 60, mode: NUMERIC.has(c.t) ? 'decimal' : undefined, placeholder: NUMERIC.has(c.t) ? '數字' : '字', label, oninput: (v) => change(v) });
}
export function openFilter(ctx, o = {}) {
  const { app, sh } = ctx, st = () => ctx.st, cols = () => sh.cols, set = (p) => { ctx.set(p); l.redraw(); l.foot(...feet()); };
  const add = (c) => { const t = testsFor(c.t)[0]; set({ where: [...st().where, { c: c.id, op: t[0], v: null }] }); }, edit = (i, p) => set({ where: st().where.map((w, k) => (k === i ? { ...w, ...p } : w)) });
  const groupable = () => cols().filter((c) => ['one', 'many', 'who', 'date', 'check', 'star', 'text'].includes(c.t));
  const feet = () => [st().where.length || st().sort.length || st().group ? btn('全部清掉', () => set({ where: [], sort: [], group: null, any: false }), { class: 'fit' }) : null, btn('看 ' + ctx.look().rows.length + ' 列', () => l.close(), { kind: 'main' })];
  const l = app.stage.sheet({ title: '篩選與排序', body: () => {
    const s = st(); return [
      section('只看', { key: 'where', tight: true }, s.where.map((w, i) => { const c = sh.col(w.c); if (!c) return null; const ts = testsFor(c.t), t = ts.find(([v]) => v === w.op) || ts[0];
        return h('div.tbl-cond', { key: i + w.c }, select(cols().map((x) => [x.id, x.n]), w.c, (v) => { const n = sh.col(v), tt = testsFor(n.t); edit(i, { c: v, op: tt.some(([k]) => k === w.op) ? w.op : tt[0][0], v: null }); }, { label: '欄位' }), select(ts.map(([v, n]) => [v, n]), t[0], (v) => edit(i, { op: v }), { label: '條件' }), t[2] ? value(ctx, c, w, (v) => edit(i, { v })) : null, iconBtn('x', '拿掉這個條件', () => set({ where: s.where.filter((_, k) => k !== i) }))); }),
        s.where.length > 1 && segmented([[false, '全部符合'], [true, '符合一個就好']], s.any, (v) => set({ any: v }), { name: 'tblany', label: '條件之間' }), btn('加一個條件', () => add(cols()[0]), { kind: 'text', icon: 'plus' })),
      section('排序', { key: 'sort' }, s.sort.map((x, i) => { const c = sh.col(x.c); return c && h('div.tbl-cond.two', { key: i + x.c }, select(cols().map((y) => [y.id, y.n]), x.c, (v) => set({ sort: s.sort.map((y, k) => (k === i ? { ...y, c: v } : y)) }), { label: '照哪一欄' }), select(c.t === 'date' ? [[1, '早到晚'], [-1, '晚到早']] : NUMERIC.has(c.t) ? [[1, '小到大'], [-1, '大到小']] : [[1, '順著排'], [-1, '反過來']], x.d, (v) => set({ sort: s.sort.map((y, k) => (k === i ? { ...y, d: +v } : y)) }), { label: '方向' }), iconBtn('x', '拿掉這個排序', () => set({ sort: s.sort.filter((_, k) => k !== i) }))); }), btn('加一個排序', () => { const c = cols().find((y) => !s.sort.some((x) => x.c === y.id)) || cols()[0]; set({ sort: [...s.sort, { c: c.id, d: 1 }] }); }, { kind: 'text', icon: 'plus' })),
      groupable().length ? section('分組', { key: 'group' }, chips([[null, '不分'], ...groupable().map((c) => [c.id, c.n])], s.group, (v) => set({ group: v }), { label: '分組' })) : null,
      btn('存成大家的檢視', () => { l.close(); saveView(ctx); }, { kind: 'text', icon: 'bookmark' })];
  } });
  l.foot(...feet()); if (o.col) add(o.col);
}
/** 存給大家用：名字相同就更新那一個 */
export async function saveView(ctx, v = null) {
  const { app, sh } = ctx, name = await app.stage.ask({ title: v ? '檢視的名字' : '存成檢視', value: v?.n, placeholder: '例如：還沒買的', max: 12, allowEmpty: false }); if (!name) return;
  const { as, where, any, sort, group, hide, by, on } = v || ctx.st, id = v?.id || sh.views.find((x) => x.n === name)?.id || newId();
  try { await sh.put({ ['v:' + id]: { n: name, o: v?.o ?? (sh.views.at(-1)?.o || 0) + 1024, as, where, any, sort, group, hide, by, on } }, { force: true }); ctx.set({ from: id }); app.toast('存好了，大家都看得到'); } catch (e) { app.stage.fail(e); }
}
export const viewState = (v) => { const f = fresh(); for (const k in f) if (v[k] != null) f[k] = v[k]; return { ...f, from: v.id }; };

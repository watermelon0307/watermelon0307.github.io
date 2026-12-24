// 看板：一座 T 卡架。每一欄是一條槽，卡片的肩膀卡在兩邊的軌道上，身體插在槽裡。手機一次看一欄、左右滑；平板全部排開。
import { h, icon, iconBtn, avatar, paint } from '../../social/kit.mjs';
import { cache } from '../../social/net.mjs';
import { drag, slot } from '../table/drag.mjs';
import { bag, md, hours } from './model.mjs';

export const wide = () => document.documentElement.classList.contains('wos-wide');
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const fact = (glyph, text, o = {}) => h('span.f', { key: glyph, ...o }, icon(glyph, { style: { '--i': '13px' } }), text);
/** 一張 T 卡：肩膀上是要做的事，插在槽裡的那截是還差什麼 */
export function tcard(ctx, x, o = {}) {
  const { plan, app } = ctx, tag = plan.tags(x)[0], st = plan.steps(x), wait = plan.blocks(x), end = plan.end(x), done = plan.done(x), say = plan.talk(x).length, files = bag(x.data, 'f:').length;
  return h('button.prj-t', { key: x.id, data: { id: x.id }, 'data-no-press': '', class: [tag ? 't' + (tag.t ?? 0) : 'plain', done && 'done', x.busy && 'busy', !wait.length && !st.all && !(x.data.est && !done) && !files && !say && !tag && !x.duty && 'bare'], onclick: o.onclick || (() => ctx.open(x.id)) },
    h('span.hd', h('b', { 'data-no-hans': '' }, x.title), end && !done && h('time', { class: plan.late(x) && 'late' }, md(end))),
    h('span.bd', h('span.fs', wait.length ? h('span.f.stop', { key: 'stop' }, icon('hand', { style: { '--i': '13px' } }), h('span.so-clip', { 'data-no-hans': '' }, '等「' + wait[0].title + '」')) : null, st.all ? fact('list-checks', st.done + '/' + st.all) : null, x.data.est && !done ? fact('hourglass', hours(+x.data.est)) : null, files ? fact('paperclip', String(files)) : null, say ? fact('message', String(say)) : null, tag && h('span.f', { key: 'tag', 'data-no-hans': '' }, tag.n)), x.duty ? avatar(app.room.person(x.duty), 28) : null));
}

export function rack(ctx, v) {
  const { app, plan } = ctx, mem = cache('project.col.' + plan.id), more = new Map(); let at = Math.max(0, plan.cols.findIndex((c) => c.id === mem.get())), over = null, raf = 0, placed = false;
  const el = h('div.prj-rack', { onscroll: () => { if (!raf) raf = requestAnimationFrame(watch); } }), bay = (i) => el.children[i];
  const watch = () => { raf = 0; if (wide() || !el.children.length) return; const x = el.scrollLeft + el.clientWidth / 2; let k = 0; [...el.children].forEach((n, i) => { if (n.offsetLeft <= x) k = i; }); if (k !== at) { at = k; mem.set(plan.cols[k]?.id); v.redraw(); } };
  const go = (i, soft = true) => { const n = bay(i); if (n) el.scrollTo({ left: n.offsetLeft - (el.clientWidth - n.offsetWidth) / 2, behavior: soft && !still() ? 'smooth' : 'auto' }); };
  const stop = drag(el, {
    pick: (t) => { const n = t.closest('.prj-t'); return n && !ctx.shut() ? { el: n, data: n.dataset.id } : null; }, lift: () => navigator.vibrate?.(8),
    over: (x, y) => { const n = document.elementFromPoint(x, y)?.closest('.prj-bay'), to = n && el.contains(n) ? { col: n.dataset.col, i: slot(n, y, '.prj-t') } : null; if (to?.col !== over?.col || to?.i !== over?.i) { over = to; build(); } },
    drop: (id) => { const x = app.store.get(id), to = over; if (!x || !to) return; const col = plan.col(to.col), rest = plan.in(col).filter((y) => y.id !== id), next = rest[to.i]; if (plan.col(x.state).id === col.id && (col.k === 'done' || plan.in(col).findIndex((y) => y.id === id) === to.i)) return; ctx.move(x, col, next?.id); },
    leave: () => { over = null; build(); }
  });
  function build() {
    const gone = ctx.shut(); paint(el, plan.cols.map((c, i) => {
      const all = plan.in(c), max = more.get(c.id) || (c.k === 'done' ? 20 : 200), list = all.slice(0, max), here = over?.col === c.id, h_ = all.reduce((n, x) => n + (+x.data.est || 0), 0);
      return h('section.prj-bay', { key: c.id, data: { col: c.id }, class: [c.k, here && 'over'], 'aria-label': c.n + '，' + all.length + ' 張' },
        h('header', h('b', { 'data-no-hans': '' }, c.n), h('small', all.length + ' 張' + (h_ && c.k !== 'done' ? '，' + hours(h_) : '')), !gone && wide() && iconBtn('plus', '加一張到「' + c.n + '」', () => ctx.quick(c), { key: 'plus' })),
        h('div.in', { 'data-scroll': 'y' }, list.map((x, n) => [here && over.i === n && h('i.prj-gap', { key: 'gap' }), tcard(ctx, x)]), here && over.i >= list.length && h('i.prj-gap', { key: 'gap' }),
          all.length > max && h('button.prj-more', { key: 'more', onclick: () => { more.set(c.id, max + 60); build(); } }, '再看 ' + Math.min(60, all.length - max) + ' 張'), !all.length && h('p.prj-void', { key: 'void' }, { todo: '還沒有要做的事', doing: '沒有人在做', wait: '沒有在等的', done: '做完的會插在這裡' }[c.k]),
          h('i.prj-slots', { key: 'slots', 'aria-hidden': 'true' })));
    })); el.dataset.scroll = wide() ? 'x' : 'page'; if (!placed && el.clientWidth) { placed = true; if (!wide()) go(at, false); }
  }
  return {
    el, build, stop, get col() { return plan.cols[wide() ? 0 : Math.min(at, plan.cols.length - 1)]; }, show(id) { const i = plan.cols.findIndex((c) => c.id === id); if (i >= 0) go(i); },
    /** 手機最上面那條：每一欄有幾張、現在看的是哪一欄 */
    rail: () => (wide() ? null : h('div.prj-rail', { key: 'rail', role: 'tablist', 'aria-label': '欄' }, plan.cols.map((c, i) => h('button', { key: c.id, role: 'tab', 'aria-selected': i === at, 'data-no-press': '', onclick: () => go(i) }, h('span.so-clip', { 'data-no-hans': '' }, c.n), h('b', String(plan.in(c).length))))))
  };
}

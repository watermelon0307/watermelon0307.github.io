// 猜測：釘在目次上的紙條，看到後面就能對答案。猜中幾次畫「正」字。
import { h, svg, btn, area, field, section, stepper, avatar } from '../../social/kit.mjs';
import { VERDICT, at, total, whole } from './words.mjs';
import { clip, stamp } from './book.mjs';
import { gist } from './topic.mjs';
import { openLeaf } from './leaf.mjs';

/** 大家對的答案：看得到的裡面最多人說的那個；一樣多就看最後一個 */
export function judged(app, x) {
  const f = app.feed, n = {}; let best = null;
  for (const k of f.s.list('post', { parent: x.id })) { const v = f.can(k) && f.text(k)?.data.v; if (v) { n[v] = (n[v] || 0) + 1; if (!best || n[v] >= n[best]) best = v; } }
  return best;
}
export function judge(app, t, x) {
  const f = app.feed, lo = f.unit(x), pass = f.pass(t); let v = null, u = Math.max(lo, pass), body = '';
  const sh = app.stage.sheet({ title: '對答案', body: () => [h('p.talk-guess', { 'data-no-hans': '' }, gist(f.text(x) || { body: '', data: {} })),
    h('div.talk-vs', { key: 'v', role: 'radiogroup', 'aria-label': '猜得怎麼樣', class: v && 'got' }, Object.entries(VERDICT).map(([k, text]) => h('button', { key: k, role: 'radio', 'aria-checked': v === k, 'aria-label': text, onclick: () => { v = k; sh.redraw.now(); feet(); } }, stamp(k, text)))),
    !whole(t) && h('div.talk-seal', { key: 'u' }, h('span', '哪一話揭曉的'), h('b', at(t, u)), stepper(u, (n) => { u = n; sh.redraw.now(); }, { min: lo, max: total(t) || 9999, label: '第幾話' })),
    field('補一句（可以不寫）', area({ key: 'b', value: body, max: 500, rows: 2, label: '補一句', oninput: (s) => { body = s; } }), { hint: whole(t) ? null : `看到${at(t, u)}的人才會知道有人對過答案。` })] });
  const feet = () => sh.foot(btn('蓋章', app.run(async () => { await app.store.add('post', { parent: x.id, pos: u, body: body.trim(), data: { v } }); sh.close(); }), { kind: 'main', disabled: !v })); feet();
}
/** 正字：五劃一個 */
const PARTS = ['M4 5h24', 'M16 5v23', 'M16 16h10', 'M8 14v14', 'M3 28h26'];
const tally = (n) => h('span.talk-tally', { 'aria-hidden': 'true' }, Array.from({ length: Math.ceil(n / 5) }, (_, i) => svg('svg', { viewBox: '0 0 32 32', 'data-so': '', 'aria-hidden': 'true' }, PARTS.slice(0, Math.min(5, n - i * 5)).map((d) => svg('path', { d })))));

export function openTheories(app, id) {
  return app.page((v) => {
    const f = app.feed; v.on(f.on(() => v.redraw())); v.title('猜測', { sub: app.store.get(id)?.title });
    v.draw(() => {
      const t = app.store.get(id); if (!t) return h('div.so-empty', h('h2', '這一本已經收掉了'));
      const all = f.view(t).posts.filter((x) => x.parent === id && f.can(x, t)).map((x) => ({ x, c: f.text(x) })).filter(({ c }) => c?.data.th).map((o) => ({ ...o, j: judged(app, o.x) })).sort((a, b) => b.x.made - a.x.made);
      if (!all.length) return h('div.talk-none', h('h2', '還沒有人猜'), h('p', '寫發言的時候按「＋」，選「寫成猜測」。它會夾在目次上，等看到後面再回來對答案。'));
      const wins = new Map(); for (const { x, j } of all) if (j === 'yes') wins.set(x.author, (wins.get(x.author) || 0) + 1);
      const slip = ({ x, c, j }) => h('button.talk-slip.big', { key: x.id, onclick: () => { const u = f.unit(x), side = app.beside?.get(id); if (side) { v.close(); side(u, { to: x.id }); } else openLeaf(app, id, u, { to: x.id }); } }, clip(), h('p', { 'data-no-hans': '' }, gist(c)), h('small', (x.author === app.me ? '我' : app.room.nameOf(x.author)) + '，' + at(t, f.unit(x))), j && stamp(j, VERDICT[j]));
      const open = all.filter((o) => !o.j), shut = all.filter((o) => o.j);
      return [wins.size ? h('div.talk-score', { key: 'score' }, [...wins].sort((a, b) => b[1] - a[1]).map(([p, n]) => h('div', { key: p }, avatar(app.room.person(p), 28), h('span', { 'data-no-hans': '' }, p === app.me ? '我' : app.room.nameOf(p)), h('small', `猜中 ${n} 次`), tally(n)))) : null,
        open.length ? section('還沒揭曉', { key: 'open' }, h('div.talk-slips2', open.map(slip))) : null, shut.length ? section('對過答案了', { key: 'shut' }, h('div.talk-slips2', shut.map(slip))) : null];
    });
  });
}

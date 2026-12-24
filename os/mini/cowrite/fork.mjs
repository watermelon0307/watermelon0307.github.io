// 下一段怎麼走：各寫一個版本，寫在畫了直線的稿紙上，大家讀完再選。沒選上的不會不見，叫「沒走的那條路」。
import { h, btn, iconBtn, avatar, empty } from '../../social/kit.mjs';
import { pid } from '../../social/net.mjs';
import { marks, myMark, markCount } from '../store.mjs';
import { Pager, typeset } from './flow.mjs';
import { partsOf, orderOf, spot, forkOf, paths } from './book.mjs';
import { han, count, num, paras, plain, BREAK } from './words.mjs';

export const open2 = (app, id) => { const w = app.store.get(id), ps = partsOf(app, w); if (forkOf(app, w)) return Promise.resolve(); return app.store.add('fork', { parent: id, title: '第' + han(ps.length + 1) + '段', data: { after: spot(ps) } }); };
/** 票數：{ all 都選了, top 最多票的那幾個 } */
export function tallyOf(app, w, f) {
  const l = paths(app, f), voters = orderOf(app, w), done = voters.filter((p) => l.some((x) => marks(x, 'pick').some((m) => m.p === p))), most = Math.max(0, ...l.map((x) => markCount(x, 'pick')));
  return { l, voters, wait: voters.filter((p) => !done.includes(p)), top: most ? l.filter((x) => markCount(x, 'pick') === most) : [] };
}
const settle = async (app, f, win) => { const now = app.store.get(f); if (!now || now.state) return; await app.store.save(f, { state: 'done', data: { win } }).catch((e) => { if (!app.store.get(f)?.state) throw e; }); };

export function votes(app, id, fid, { path, before }) {
  const { store: s, stage } = app;
  return app.push((v) => {
    const look = { dir: 'v', size: 18 }; let at = null, sig = ''; v.el.classList.add('cowrite-read', 'cowrite-votes');
    const P = new Pager({ move: () => { const k = P.state.ch?.key; if (k !== at) { at = k; v.redraw(); } } }); P.look(look);
    const load = (where) => { const l = paths(app, s.get(fid)), now = l.map((p) => p.id + p.ver).join(); if (now === sig && !where) return; sig = now; P.load(l.map((p) => ({ key: p.id, parts: [p.id], build: () => typeset(p.body, { id: p.id, v: true }) })), where); };
    const vote = app.run(async (x, on) => {
      const f = s.get(fid); for (const p of paths(app, f)) if (p.id !== x.id && myMark(p, 'pick')) await s.mark(p.id, 'pick', null); await s.mark(x.id, 'pick', on ? true : null); if (!on) return;
      const t = tallyOf(app, s.get(id), s.get(fid)); if (!t.wait.length && t.top.length === 1 && t.l.length > 1) await settle(app, fid, t.top[0].id);
    });
    const use = (x) => app.run(() => settle(app, fid, x.id))();
    v.draw(() => {
      const w = s.get(id), f = s.get(fid); if (!w || !f) return null; const t = tallyOf(app, w, f), x = t.l.find((p) => p.id === at) || t.l[0], mine = t.l.find((p) => p.author === pid()), tie = !t.wait.length && t.top.length > 1, my = x && !!myMark(x, 'pick');
      v.title(f.title || '下一段', { sub: tie ? '一樣多票' : t.wait.length && t.l.length > 1 ? '等' + t.wait.map((p) => (p === pid() ? '你' : app.room.nameOf(p))).slice(0, 3).join('、') + '選' : null });
      v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [x && (f.author === pid() || app.lead) && { icon: 'check', label: '就用這個版本', sub: '不等大家選完', run: () => use(x) }, mine && { icon: 'trash', label: '拿掉我的版本', bad: true, run: () => s.drop(mine.id).then(() => app.toast('拿掉了', { action: { label: '復原', run: () => s.restore(mine.id).catch((y) => stage.fail(y)) } }), (y) => stage.fail(y)) }, (f.author === pid() || app.lead) && { icon: 'undo', label: '不投票了，照順序寫', sub: '寫好的版本會收起來', run: () => s.save(fid, { state: 'off' }).then(() => v.close(), (y) => stage.fail(y)) }].filter(Boolean))));
      if (!t.l.length) { v.foot(btn('寫我的版本', path, { kind: 'main', block: true })); return [h('div.cowrite-before', { key: 'b' }, before()), empty({ icon: 'git-branch', title: '還沒有人寫', text: '兩個版本以上就可以選。' })]; }
      v.foot(h('div.cowrite-foot2', { key: 'f' }, btn(mine ? '改我的' : '我也寫一個', path, { kind: 'ghost' }), tie ? btn('抽籤決定', () => { const y = t.top[Math.floor(Math.random() * t.top.length)]; app.run(async () => { await settle(app, fid, y.id); })(); }, { kind: 'main' }) : btn(my ? '選了這個' : '選這個', () => vote(x, !my), { kind: my ? 'soft' : 'main', icon: my ? 'check' : null, disabled: t.l.length < 2 && !my })));
      return [h('div.cowrite-tabs', { key: 't', role: 'tablist' }, t.l.map((p) => h('button', { key: p.id, role: 'tab', 'aria-selected': p === x, onclick: () => { at = p.id; P.jump({ part: p.id }); v.redraw(); } }, h('b', { 'data-no-hans': '' }, app.room.nameOf(p.author)), h('span.sl', marks(p, 'pick').map((m) => seal(app, m.p)))))), P.el];
    });
    v.on(s.on(() => {
      const f = s.get(fid), w = s.get(id); if (!w || (!f && s.loaded === true)) { v.close(); return; } if (f?.state === 'done') { const p = s.get(f.data.win); app.toast(p ? '用' + app.room.nameOf(p.author) + '的版本' : '選好了'); v.close(); return; } if (f?.state) { v.close(); return; }
      load(); v.redraw();
    }));
    v.on(() => P.close()); queueMicrotask(() => load({ c: 0, p: 0 }));
  });
}
/** 誰選了：一顆小印章，刻名字的最後一個字 */
export const seal = (app, p) => { const n = [...app.room.nameOf(p)]; return h('i.cowrite-seal', { key: p, 'data-no-hans': '', 'aria-label': app.room.nameOf(p) }, n.at(-1)); };

/** 沒走的那條路：選過的那一段，另外幾個版本長怎樣 */
export function untaken(app, p) {
  const f = app.store.get(p.data.fork), l = f ? paths(app, f).filter((x) => x.id !== p.id) : []; if (!l.length) { app.toast('只有這一個版本'); return; }
  app.stage.sheet({ title: '沒走的那條路', full: true, body: () => l.map((x) => h('article.cowrite-lost', { key: x.id }, h('div.cowrite-by', avatar(app.room.person(x.author), 30), h('b', { 'data-no-hans': '' }, app.room.nameOf(x.author)), h('small', num(count(x.body)) + ' 字'), h('span.sl', marks(x, 'pick').map((m) => seal(app, m.p)))), paras(x.body).map((t, i) => h('p', { key: i, 'data-no-hans': '' }, t === BREAK ? '＊' : plain(t))))) });
}

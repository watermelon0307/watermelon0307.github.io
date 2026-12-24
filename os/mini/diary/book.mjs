// 開一本新的、換封面和內頁、寫完了收起來。
import { h, svg, btn, avatar, switchRow, list } from '../../social/kit.mjs';
import { called, say, changed } from '../keep.mjs';
import { swap } from './data.mjs';
import { COVERS, PAPERS, cover, coverOf, paperOf } from './look.mjs';

const MODES = [['turn', '輪流寫', '寫好一頁，交給下一個人'], ['swap', '同一天各寫', '都寫好了才一起打開']];
// 兩種寫法各畫一張小圖：一本來回傳／兩張紙用紙條封在一起
const line = (d, c) => svg('path', { d, class: c }), sketch = (k) => svg('svg.dia-how', { viewBox: '0 0 120 64', 'data-so': '', 'aria-hidden': 'true' }, k === 'turn'
  ? [line('M44 14h30a2 2 0 0 1 2 2v32a2 2 0 0 1-2 2H44Z', 'pg'), line('M44 14v36M52 24h17M52 32h17M52 40h10'), line('M84 20c14 4 18 16 9 27M93 47l-1.500-8M93 47l7.500-2.500', 'way'), line('M36 45C22 41 18 29 27 18M27 18l1.500 8M27 18l-7.500 2.500', 'way')]
  : [line('M24 10h33v44H24Z', 'pg'), line('M63 10h33v44H63Z', 'pg'), line('M31 19h19M31 46h12M70 19h19M70 46h12'), line('M18 26h84v13H18Z', 'tie'), svg('circle', { cx: 60, cy: 32.5, r: 9, class: 'wax' })]);

/** b＝要改的那一本；沒有就是新開一本 */
export function openBookForm(app, d, b = null, done) {
  return app.push((v) => {
    const used = new Set(d.books().map((x) => coverOf(x.data.cover))), free = COVERS.find(([k]) => !used.has(k))?.[0] || 'indigo', all = app.room.people.map((p) => p.id);
    let f = b ? { title: b.title, cover: coverOf(b.data.cover), paper: paperOf(b.data.paper), order: d.crew(b), nudge: b.data.nudge !== false } : { title: '', mode: 'turn', cover: free, paper: 'line', order: [app.me, ...all.filter((x) => x !== app.me)], nudge: true };
    const both = () => (b ? swap(b) : f.mode === 'swap'), set = (p) => { Object.assign(f, p); v.redraw(); };
    v.el.classList.add('dia', 'dia-make'); v.title(b ? '封面和內頁' : '開一本日記');
    const ship = app.run(async () => {
      if (f.order.length < 1) throw new Error('至少要有一個人寫。'); const title = f.title.replace(/\s+/g, ' ').trim(), data = { cover: f.cover, paper: f.paper, order: f.order, nudge: f.nudge ? null : false };
      if (b) { const patch = changed(b, { title, data }); if (Object.keys(patch).length) await app.store.save(b.id, patch); v.close(); return; }
      const x = await app.store.add('book', { title, data: { ...data, mode: f.mode } }); if (v.alive) v.close(); done?.(x);
    });
    v.draw(() => {
      v.foot(btn(b ? '存起來' : '開始寫', ship, { kind: 'main', block: true }));
      const pick = (list_, key, name, draw) => h('div.dia-swatch', { key, role: 'radiogroup', 'aria-label': name }, list_.map(([k, label]) => h('button', { key: k, role: 'radio', 'aria-checked': f[key] === k, 'aria-label': label, onclick: () => set({ [key]: k }) }, draw(k))));
      return h('div.dia-form2', h('div.dia-show', { key: 'show' }, h('div.dia-book', cover(f.cover, f.title)), h('input.dia-name', { key: 'name', value: f.title, maxlength: 16, placeholder: '交換日記', 'aria-label': '這一本叫什麼', autocomplete: 'off', 'data-no-hans': '', oninput: (e) => set({ title: e.currentTarget.value }) })),
        h('div.dia-opts', { key: 'opts' }, h('h2', '封面', h('small', COVERS.find((x) => x[0] === f.cover)[1])), pick(COVERS, 'cover', '封面', (k) => cover(k, '', { bare: true })), h('h2', '內頁', h('small', PAPERS.find((x) => x[0] === f.paper)[1])), pick(PAPERS, 'paper', '內頁', (k) => h('span.dia-sheet.mini', { class: 'p-' + k })),
          !b && [h('h2', '寫法'), h('div.dia-modes', { key: 'mode', role: 'radiogroup', 'aria-label': '寫法' }, MODES.map(([k, t, sub]) => h('button', { key: k, role: 'radio', 'aria-checked': f.mode === k, onclick: () => set({ mode: k }) }, sketch(k), h('b', t), h('small', sub))))],
          all.length > 2 && [h('h2', both() ? '一起寫的人' : '照這個順序寫'), h('div.dia-order', { key: 'order', role: 'group' }, [...f.order, ...all.filter((x) => !f.order.includes(x))].map((id) => { const i = f.order.indexOf(id), p = app.room.person(id); return h('button', { key: id, 'aria-pressed': i >= 0, 'aria-label': say`${called(app, id)}${i < 0 ? '，不寫' : both() ? '，一起寫' : '，第 ' + (i + 1) + ' 個'}`, onclick: () => set({ order: i >= 0 ? f.order.filter((x) => x !== id) : [...f.order, id] }) }, h('span', avatar(p, 44), i >= 0 && !both() && h('i.so-num', String(i + 1))), h('small.so-clip', { 'data-no-hans': '' }, called(app, id))); })), h('p.so-note', both() ? '沒有選到的人只看得到封面。' : '點一下拿掉，再點一次排到最後。')],
          !both() && h('div.dia-nudge', { key: 'nudge' }, list(switchRow({ title: '擱了兩天提醒一聲', on: f.nudge, onchange: (t) => set({ nudge: t }) })))));
    });
  });
}
/** 寫完了 ↔ 再接著寫 */
export async function finish(app, b) {
  const full = b.state === 'full'; if (!full && !await app.stage.confirm({ title: '這本寫完了？', text: '會收到書架最下面，還是可以翻。想再寫也能打開來接著寫。', ok: '寫完了' })) return;
  try { await app.store.save(b.id, { state: full ? '' : 'full' }); app.toast(full ? '可以接著寫了' : '收到書架上了'); } catch (e) { app.stage.fail(e); }
}

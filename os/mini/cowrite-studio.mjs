// 同人創作室：以一部作品為主題的入口。上面是規則與避雷標籤，下面是這裡的小說、角色、漫畫、畫、參考板。
//   作品自己記得屬於哪個創作室（data.studio），所以刪掉創作室，作品還在書架上。
import { h, icon, btn, tag, name, field, input, area, chips, time } from '../social/kit.mjs';
import { book, moved, side, mayLead, TYPES } from './cowrite-kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { dropItem } from './cowrite-story.mjs';
import { start, paperView } from './draw.mjs';
import { openDesk } from './draw-desk.mjs';
import { PAPERS } from './draw-model.mjs';

const WARN = ['劇透', 'BL', 'GL', 'BG', '角色死亡', '血腥', '性格改寫', '平行世界', '原創角色'], RULE = '二次創作，與原作及官方無關。\n不營利、不轉載，使用素材前先問作者。';
const inside = (app, id) => app.store.list('work', { where: (w) => w.data.studio === id && TYPES[w.data.t] });
const knows = (app, s) => s.author === app.me || s.marks.some((m) => m.k === 'read' && m.p === app.me);
export const studioCard = (app, s) => { const n = inside(app, s.id).length; return h('button.cw-room', { key: s.id, onclick: () => openStudio(app, s.id) }, h('b.so-clip', name(s.title)), h('small.so-clip', n ? n + ' 件作品' : '剛開張', (s.data.warn || []).length > 0 && ['・避雷：', s.data.warn.slice(0, 3).join('、')])); };

/** 新增或修改。回傳 id 或 null */
export async function editStudio(app, id) {
  const s = id && app.store.get(id), f = { title: s?.title || '', body: s ? s.body : RULE, warn: [...(s?.data.warn || [])] }; let made = null;
  const l = app.stage.sheet({ title: s ? '創作室設定' : '同人創作室', focus: !s, body: () => [field('作品', input({ value: f.title, max: 40, raw: true, placeholder: '以哪部作品為主題', oninput: (t) => { f.title = t; } }), { key: 't' }), field('規則', area({ value: f.body, max: 3000, rows: 3, oninput: (t) => { f.body = t; } }), { key: 'b' }),
    h('div.so-fld', { key: 'w' }, h('div.lb', h('span', '避雷標籤')), chips([...new Set([...WARN, ...f.warn])].map((x) => [x, x]), f.warn, (x) => { f.warn = x; l.redraw(); }, { multi: true, label: '避雷標籤' })), btn('自己寫標籤', async () => { const t = await app.stage.ask({ title: '避雷標籤', max: 12, allowEmpty: false }); if (t && !f.warn.includes(t) && f.warn.length < 20) { f.warn.push(t); l.redraw(); } }, { small: true, icon: 'plus', key: 'own', class: 'cw-own' })],
  foot: () => btn(s ? '儲存' : '開張', app.run(async () => { const title = f.title.trim(), body = f.body.trim(); if (!title) { app.toast('輸入作品名稱'); return; } const p = s ? app.store.save(id, { title, body, data: { warn: f.warn } }) : app.store.add('studio', { title, body, data: { warn: f.warn } }); try { await p; } catch (e) { oops(app)(e); return; } made = s ? id : p.id; l.close(); }), { kind: 'main', block: true }) });
  await l.done; return made;
}

export function openStudio(app, id) {
  const S = () => app.store.get(id);
  app.page((v) => {
    let draw = null, board = null, open = false; const fail = oops(app, () => v.redraw()); v.el.classList.add('cw-studio');
    side(app, 'draw').then((a) => { draw = a; if (v.alive) { v.on(a.store.on(() => v.redraw())); v.redraw(); } }, () => {}); side(app, 'board').then((a) => { board = a; if (v.alive) { v.on(a.store.on(() => v.redraw())); v.redraw(); } }, () => {});
    v.right(app.more(() => { const s = S(), lead = mayLead(app, s); return [lead && { icon: 'settings', label: '創作室設定', run: () => editStudio(app, id) }, lead && dropItem(app, s, '小說、角色、漫畫會回到書架上。')]; }, { share: S }));
    const art = { get app() { return draw; }, item: (x) => draw?.store.get(x) || null };
    const add = async () => {
      const k = await app.stage.choose({ title: '新作品', items: [...Object.entries(TYPES).map(([k, x]) => ({ id: k, icon: x[1], tone: x[2], title: x[0] })), { id: 'draw', icon: 'brush', tone: 't2', title: '單張畫' }, { id: 'board', icon: 'sticky-note', tone: 't1', title: '參考板' }] }); if (!k) return;
      try {
        if (k === 'draw') { const d = await side(app, 'draw'), c = await start(d, { size: PAPERS[1] }); if (c) await d.store.save(c, { data: { studio: id } }); }
        else if (k === 'board') { const t = await app.stage.ask({ title: '參考板名稱', value: S().title, max: 60, allowEmpty: false, ok: '建立' }); if (!t) return; const b = await side(app, 'board'), p = b.store.add('board', { title: t, data: { look: 'wall', studio: id } }); await p; app.open('board', p.id); }
        else (await import('./cowrite.mjs')).make(app, k, { studio: id });
      } catch (e) { fail(e); }
    };
    v.draw(() => {
      const s = S(); if (!s) { v.foot(null); return h('p.so-wait', '這個創作室已經關了'); } v.title('同人創作室'); const ok = !locked(app), warn = s.data.warn || [], pass = knows(app, s) || !ok;
      v.foot(!pass ? btn('了解，進去看', app.run(() => app.store.mark(id, 'read', true).catch(fail)), { kind: 'main' }) : ok ? btn('新作品', add, { kind: 'main' }) : null);
      const head = h('header.cw-sign', { key: 'head' }, h('h2', { 'data-no-hans': '' }, s.title), warn.length > 0 && h('p.warn', { 'aria-label': '避雷標籤' }, warn.map((x) => tag(x, { key: x }))), s.body && h('p.rule', { class: pass && !open && 'cut', 'data-no-hans': '', onclick: () => { open = !open; v.redraw(); } }, s.body)); if (!pass) return [lockBar(app), head];
      const all = [...inside(app, id).map((w) => ({ at: moved(app, w), el: () => book(app, art, w, () => import('./cowrite.mjs').then((m) => m.openWork(app, w))) })),
        ...(draw ? draw.store.list('canvas', { where: (x) => x.data.studio === id }).map((x) => ({ at: x.changed, el: () => h('button.cw-book', { key: x.id, onclick: () => openDesk(draw, x.id) }, h('span.cw-cover.pic', paperView(x)), h('span.cap', h('b.so-clip', name(x.title || '沒有名字')), h('small', '畫・' + time.ago(x.changed)))) })) : []),
        ...(board ? board.store.list('board', { where: (x) => x.data.studio === id }).map((x) => ({ at: x.changed, el: () => h('button.cw-book', { key: x.id, onclick: () => app.open('board', x.id) }, h('span.cw-cover.wall', icon('sticky-note')), h('span.cap', h('b.so-clip', name(x.title)), h('small', '參考板・' + time.ago(x.changed)))) })) : [])].sort((a, b) => b.at - a.at);
      return [lockBar(app), head, all.length ? h('div.cw-shelf', { key: 'shelf' }, all.slice(0, 120).map((x) => x.el())) : h('p.cw-hush', { key: 'hush' }, '第一件作品，誰先開始都可以')];
    });
  });
}

/** 連到同一個聊天室的專案：專案的「文件」會多一份，這裡的選單變成「打開專案」 */
export async function toProject(app, w) {
  if (w.data.project) { const p = await side(app, 'project').catch(() => null); if (!p || p.store.get(w.data.project)) { app.open('project', w.data.project); return; } }
  let p; try { p = await side(app, 'project'); } catch (e) { app.stage.fail(e); return; } const all = p.store.list('project', { sort: (a, b) => b.changed - a.changed });
  if (!all.length) { if (await app.stage.confirm({ title: '還沒有專案', text: '先建立一個，再回來連。', ok: '建立專案' })) app.open('project'); return; }
  const to = await app.stage.choose({ title: '連到哪個專案', items: all.slice(0, 40).map((x) => ({ id: x.id, icon: 'kanban', title: x.title || '未命名' })) }); if (!to) return;
  try {
    if (!p.store.list('doc', { parent: to }).some((d) => d.data.item === w.id)) await p.store.add('doc', { title: w.title || TYPES[w.data.t][0], parent: to, pos: p.store.after(p.store.list('doc', { parent: to })), data: { app: 'cowrite', item: w.id } });
    if (w.data.t !== 'story' || mayLead(app, w)) await app.store.save(w.id, { data: { project: to } }); app.toast('已連到專案', { action: { label: '打開', run: () => app.open('project', to) } });
  } catch (e) { oops(app)(e); }
}

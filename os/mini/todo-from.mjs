// 長按一則聊天「轉成待辦」：先看過內容、選負責人和期限，存下去時帶著出處。期限只在這台裝置上從文字猜，不問 AI。
import { btn, area, input, field, time } from '../social/kit.mjs';
import { pickPeople } from './parts.mjs';
import { zone } from './todo-core.mjs';
import { when } from '../shared/when.mjs';

export async function toTodo(X, C, m, text) {
  const app = await X.miniLive('todo'); if (X.S.chat !== C) return; app.fresh();
  const s = app.store, stage = app.stage, old = s.list('task', { where: (x) => String(x.data.msg || '') === String(m.id) })[0];
  if (old) { stage.toast('已經在待辦裡', { action: { label: '查看', run: () => X.mini('todo', old.id) } }); return; }
  const said = Date.parse(m.at || '') || Date.now(); let r = null; try { r = when(m.body, said); } catch { /* 猜不出來就不填 */ }
  const f = { title: text.slice(0, 120), duty: null, due: r?.at > Date.now() ? r.at + (r.allDay ? 9 * 36e5 : 0) : null };
  const l = stage.sheet({ title: '轉成待辦', body: () => [
    field('內容', area({ value: f.title, max: 120, rows: 1, oninput: (t) => { f.title = t; } }), { key: 'title' }),
    field('負責人', pickPeople(app.room, f.duty ? [f.duty] : [], (ids) => { f.duty = ids[0] || null; l.redraw(); }, { one: true }), { key: 'duty' }),
    field('期限', input({ type: 'datetime-local', value: time.toInput(f.due), onchange: (t) => { f.due = time.fromInput(t); } }), { key: 'due' })
  ], foot: () => [btn('加入待辦', stage.run(async () => {
    const title = f.title.replace(/\s+/g, ' ').trim(); if (!title) throw new Error('先寫要做什麼');
    const p = s.add('task', { title, body: text.length > 120 ? text.slice(0, 2000) : '', duty: f.duty, due: f.due, pos: s.after(s.list('task')), data: { msg: String(m.id), ...(f.due ? { remind: 60, tz: zone() } : {}) } });
    await p; l.close(); stage.toast('已加入待辦', { action: { label: '查看', run: () => X.mini('todo', p.id) } });
  }), { kind: 'main', block: true })] });
}

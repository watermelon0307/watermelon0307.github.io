// 待辦在聊天裡的卡片：直接打勾，大家的卡片都會變。
import { h, icon, avatar, css } from '../social/kit.mjs';
import { isDone, subs, tick, dueText } from './todo-core.mjs';
import { locked } from './parts.mjs';
await css(import.meta.url, './todo.css');
export const box = 'mtodo-card';
export const kind = 'task';
export function card(app, x, open) {
  const d = isDone(x), kids = subs(app.store, x.id), who = x.data.by;
  const line = d ? (who ? (who === app.me ? '我' : app.room.nameOf(who)) + '完成了' : '已完成') : [x.due && dueText(x, app.store.now()), kids.length && '子項 ' + kids.filter(isDone).length + '/' + kids.length].filter(Boolean).join('・') || '共同待辦';
  return [h('button.k', { key: 'k', role: 'checkbox', 'aria-checked': d, 'aria-label': (d ? '改回未完成：' : '完成：') + x.title, disabled: locked(app), onclick: () => tick(app.store, x).catch((e) => app.stage.fail(e)) }, h('span.so-check', icon('check'))),
    h('button.o', { key: 'o', onclick: open, class: d && 'done' }, h('span', h('b', { 'data-no-hans': '' }, x.title), h('small', { class: !d && x.due && x.due < app.store.now() && 'late' }, line)), x.duty && avatar(app.room.person(x.duty), 26))];
}

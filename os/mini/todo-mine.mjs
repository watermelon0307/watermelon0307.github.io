// 「待辦與行事曆」裡的一區：聊天室的共同待辦中分給我的。每次都跟伺服器讀，這裡不另外存一份；打勾就是勾原本那一件。
//   mount(el)：el 是頁面留好的空格子。沒有東西、沒登入、伺服器還沒更新的時候整區不出現，不擋原本的待辦。
import { h, icon, paint, css, time } from '../social/kit.mjs';
import { rpc, watch } from '../social/net.mjs';
import { REPEAT, dueText } from './todo-core.mjs';
await css(import.meta.url, './todo-mine.css');

export function mount(el) {
  if (!window.WarmthLink) try { window.WarmthLink = parent.WarmthLink; } catch { /* 單獨打開的頁面 */ }   // 設定頁在外殼裡，用外殼那一份連線
  if (!window.WarmthLink?.session()) return () => {};
  let items = [], busy = new Set(), note = '';
  const go = (x) => window.WOS?.go('Mini.html#room=' + x.room + '&app=todo&item=' + x.id);
  const done = async (x) => {
    if (busy.has(x.id)) return; busy.add(x.id); draw();
    try { const r = await rpc('mini_put', { p_room: x.room, p_app: 'todo', p_kind: 'task', p_id: x.id, p_item: { state: 'done' }, p_ver: x.ver }); if (r.conflict && r.item.state !== 'done') { note = '內容剛剛改過，再按一次'; } else { items = items.filter((i) => i.id !== x.id); note = ''; } } catch (e) { note = e.code === 'NET' ? '連不上，等一下再試' : e.message; }
    busy.delete(x.id); draw(); read();
  };
  const draw = () => paint(el, !items.length ? null : h('section.tm', { 'aria-label': '聊天室的待辦' }, h('h2', '聊天室的待辦'), h('div', items.map((x) => h('div.r', { key: x.id },
    h('button.k', { role: 'checkbox', 'aria-checked': 'false', 'aria-label': '完成：' + x.title, disabled: busy.has(x.id), onclick: () => done(x) }, h('i')),
    h('button.o', { onclick: () => go(x) }, h('b', { 'data-no-hans': '' }, x.title), h('small', x.due && h('span', { class: Date.parse(x.due) < Date.now() && 'late' }, dueText({ due: Date.parse(x.due) }, Date.now())), x.repeat && h('span', REPEAT.find(([k]) => k === x.repeat)?.[1]), h('span', { 'data-no-hans': '' }, x.name))), icon('chevron-right', 17)))), note && h('p', { role: 'status' }, note)));
  const read = async () => { try { items = (await rpc('todo_mine')).items; draw(); } catch (e) { if (e.code === 'NET') throw e; w?.stop(); } };
  let w = null; w = watch('mini', read, { first: true, live: 120000, poll: 45000 });
  const stop = () => { w.stop(); paint(el, null); }; addEventListener('pagehide', stop, { once: true });
  return () => { removeEventListener('pagehide', stop); stop(); };
}

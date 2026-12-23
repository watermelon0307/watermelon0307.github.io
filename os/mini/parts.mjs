// 好幾個小程式都會用到的零件。
import { h, avatar, icon } from '../social/kit.mjs';
/** 選人：頭像加名字的一排。one＝只能選一個（再點一次取消）。value、onchange 都是 id 陣列 */
export function pickPeople(room, value, onchange, { one = false, people = room.people } = {}) {
  return h('div.mi-people', { role: 'group' }, people.map((p) => { const on = value.includes(p.id); return h('button.mi-who', { key: p.id, 'aria-pressed': on, onclick: () => onchange(on ? value.filter((x) => x !== p.id) : one ? [p.id] : [...value, p.id]) }, avatar(p, 30), h('span.so-clip', { 'data-no-hans': '' }, p.me ? '我' : room.nameOf(p.id))); }));
}
/** 兩個人已經不是好友：裡面的東西只能看。伺服器會擋，這裡只是先把按鈕收起來、把原因寫清楚 */
export const locked = (app) => !!(app.room.direct && app.room.info?.peer && !app.room.info.peer.friend);
/** 頁面最上面的一條說明；沒有鎖住就是 null */
export const lockBar = (app) => (locked(app) ? h('p.mi-lock', { key: 'lock', role: 'note' }, icon('lock'), h('span', '你們現在不是好友，這裡只能看，不能再改。')) : null);
/** 動作失敗時用這個取代 stage.fail：中途被解除好友，馬上把這個聊天室當成唯讀，再叫 redraw */
export const oops = (app, redraw) => (e) => { if (e?.code === 'LINK_NOT_FRIEND' && app.room.info?.peer) { app.room.info.peer.friend = false; redraw?.(); } app.stage.fail(e); };

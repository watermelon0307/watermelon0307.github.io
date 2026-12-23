// 好幾個小程式都會用到的零件。
import { h, avatar } from '../social/kit.mjs';
/** 選人：頭像加名字的一排。one＝只能選一個（再點一次取消）。value、onchange 都是 id 陣列 */
export function pickPeople(room, value, onchange, { one = false, people = room.people } = {}) {
  return h('div.mi-people', { role: 'group' }, people.map((p) => { const on = value.includes(p.id); return h('button.mi-who', { key: p.id, 'aria-pressed': on, onclick: () => onchange(on ? value.filter((x) => x !== p.id) : one ? [p.id] : [...value, p.id]) }, avatar(p, 30), h('span.so-clip', { 'data-no-hans': '' }, p.me ? '我' : room.nameOf(p.id))); }));
}

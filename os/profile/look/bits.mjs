// 試衣間裡重複用到的小東西：一格、一片、一排色票。
import { h, icon } from '../../social/kit.mjs';
import { ink, isHex } from './paint.mjs';

/** 一格：圖和名字。on＝選著的 */
export const cell = (o, ...art) => h('button.lo-cell', { key: o.key, role: 'radio', 'aria-checked': !!o.on, 'aria-label': o.label || o.name, class: o.class, onclick: o.onclick, 'aria-busy': o.busy ? 'true' : null }, h('span.a', art), o.name && h('b', o.name));
export const grid = (label, cls, ...kids) => h('div.lo-grid', { role: 'radiogroup', 'aria-label': label, class: cls, key: cls }, kids);
/** 方向鍵在一組選項裡移動：左右一格、上下一列（Tab 照樣一個一個走） */
export function arrows(e) {
  const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[e.key], one = d && e.target.closest?.('[role="radio"], [role="tab"]'), box = one?.closest('[role="radiogroup"], [role="tablist"]'); if (!box) return;
  const all = [...box.querySelectorAll('[role="radio"], [role="tab"]')], step = Math.abs(d) > 1 ? all.filter((x) => x.offsetTop === all[0].offsetTop).length : 1, next = all[all.indexOf(one) + Math.sign(d) * step]; if (!next) return; e.preventDefault(); next.focus(); next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
/** 一排色票。word＝寫在顏色上的字（看得出讀不讀得清楚）；value 是 null＝自動，base 是自動時的顏色 */
export function swatches(list, value, onpick, { auto, base, word = '字', label = '顏色', show = (c) => c } = {}) {
  const own = isHex(value) && !list.some(([c]) => c === value), one = (c, text) => h('button.lo-sw', { key: c || 'auto', role: 'radio', 'aria-checked': (value ?? null) === c, 'aria-label': text, title: text, onclick: () => onpick(c) }, h('span', { style: c || base ? { background: show(c || base), color: ink(show(c || base)) } : null, class: !c && 'auto' }, c ? word : base ? '原色' : '自動'));
  return h('div.lo-sws', { role: 'radiogroup', 'aria-label': label, key: 'sw' + label }, auto && one(null, auto), own && one(value, '自己調的'), list.map(([c, text]) => one(c, text)),
    h('label.lo-sw.own', { title: '自己調', key: 'own' }, h('span', icon('palette', 18)), h('input', { type: 'color', 'aria-label': '自己調' + label, value: isHex(value) ? value : '#8fb2d6', oninput: (e) => onpick(e.currentTarget.value.toLowerCase()) })));
}

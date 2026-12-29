import { paths } from './icons.mjs';
export function el(tag, cls, ...nodes) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...nodes.flat(Infinity).filter((n) => n !== undefined && n !== null && n !== false));
  return e;
}
export const div = (cls, ...nodes) => el('div', cls, ...nodes);
export const span = (cls, ...nodes) => el('span', cls, ...nodes);
export const small = (text) => el('small', '', text);
export function icon(name, size = 20) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.65,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': true,
  }))
    svg.setAttribute(k, v);
  svg.innerHTML = paths[name]; // Fixed local Lucide paths only. All user data is appended as text.
  return svg;
}
export const tile = (name) => span('tile', icon(name, 22));
export function img(src, alt = '') {
  const a = el('img');
  a.decoding = 'async';
  a.loading = 'lazy';
  a.src = src;
  a.alt = alt;
  return a;
}
export function input(placeholder, value = '', max = 60, type = 'text') {
  const i = el('input', 'field');
  i.placeholder = placeholder;
  i.value = value;
  i.maxLength = max;
  i.type = type;
  i.setAttribute('aria-label', placeholder);
  return i;
}
export function button(cls, label, fn, ...nodes) {
  const b = el('button', cls, ...(nodes.length ? nodes : [label]));
  b.type = 'button';
  if (label) b.setAttribute('aria-label', label);
  b.onclick = async (e) => {
    if (b.disabled) return;
    try {
      const pending = fn(e);
      if (pending?.then) {
        b.disabled = true;
        await pending;
      }
    } catch (err) {
      toast(err.message || '操作未完成，請重試');
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
export const action = (i, label, fn) => button('action', label, fn, icon(i));
export const primary = (label, fn, i) => button('primary', label, fn, i && icon(i, 18), label);
export const row = (i, title, sub, fn, end = icon('chevron-right', 17)) =>
  button('row', title, fn, i && tile(i), span('copy', el('b', '', title), sub && small(sub)), end);
export function form(field, label, fn) {
  const b = primary(label, () => {});
  b.onclick = null;
  b.type = 'submit';
  const f = el('form', 'line', field, b);
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (b.disabled) return;
    try {
      b.disabled = true;
      await fn();
    } catch (e) {
      toast(e.message);
    } finally {
      b.disabled = false;
    }
  };
  return f;
}
const toastBox = document.querySelector('#toast');
let timer;
export function toast(message) {
  const dlg = document.querySelector('dialog');
  (dlg.open ? dlg : document.querySelector('#social')).append(toastBox);
  toastBox.textContent = message;
  toastBox.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => toastBox.classList.remove('show'), 3000);
}

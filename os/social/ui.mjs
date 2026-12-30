import { paths } from './icons.mjs';
export function el(tag, cls, ...nodes) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...nodes.flat(Infinity).filter((n) => n !== undefined && n !== null && n !== false));
  return e;
}
export function loadingStatus(label = '正在載入…') {
  const status = el('p', 'social-loading', label);
  status.setAttribute('role', 'status');
  return status;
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
export function tile(name) {
  const badge = span('tile', icon(name, 22));
  badge.dataset.glyph = name;
  return badge;
}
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
// Modules can load before the DOM. Keep the same notification even after
// closing a sheet detaches all of its children, including the live region.
let timer, toastBox;
export function toast(message) {
  toastBox ??= document.querySelector('#toast');
  const dlg = document.querySelector('dialog');
  (dlg.open ? dlg : document.querySelector('#social')).append(toastBox);
  toastBox.textContent = message;
  toastBox.classList.add('show');
  clearTimeout(timer);
  const current = setTimeout(() => toastBox.classList.remove('show'), 3000);
  timer = current;
  // A transient warning can be dismissed as soon as it no longer applies.
  // Never take down a newer notification from a different view.
  return () => {
    if (timer !== current) return;
    clearTimeout(timer);
    toastBox.classList.remove('show');
    timer = undefined;
  };
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const animating = new WeakMap();
export function enterPage(element, direction = 1) {
  animating.get(element)?.cancel();
  if (!direction || reduced() || !element.animate) return;
  animating.set(
    element,
    element.animate(
      [
        { opacity: 0.65, translate: direction * 13 + 'px 0' },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 205, easing: 'cubic-bezier(.18,.7,.22,1)' },
    ),
  );
}
export function markTab(nav) {
  const keys = [...nav.querySelectorAll('button')];
  const active = keys.findIndex((b) => b.hasAttribute('aria-current'));
  if (active < 0) return;
  const previous = nav.parentElement?.dataset.tabMark;
  const index = previous === undefined ? active : Number(previous);
  nav.parentElement.dataset.tabMark = active;
  const mark = span('st-nav-light');
  mark.setAttribute('aria-hidden', 'true');
  mark.style.left = ((active + 0.5) * 100) / keys.length + '%';
  nav.append(mark);
  if (!reduced() && index !== active && matchMedia('(max-width:700px)').matches && mark.animate) {
    mark.animate(
      [
        { left: ((index + 0.5) * 100) / keys.length + '%', scale: '.65 1' },
        { scale: '1.22 1', offset: 0.75 },
        { left: mark.style.left, scale: '1 1' },
      ],
      { duration: 275, easing: 'cubic-bezier(.22,.82,.32,1.12)' },
    );
  }
}

// Drag only from the title bar. Never bind to a slider, text area, an
// in-call panel or a confirmation button. An upward drag enlarges a sheet.
export function moveSheet(dialog) {
  const head = dialog.querySelector('.sheethead');
  dialog.classList.remove('tall', 'dragging');
  dialog.style.removeProperty('translate');
  if (!head || dialog.querySelector('.echo,.primary.danger')) return;
  head.classList.add('grip');
  let start = null;
  const done = (e, finished) => {
    if (!start || start.id !== e.pointerId) return;
    const delta = e.clientY - start.y;
    const threshold = Math.max(56, Math.min(95, dialog.clientHeight * 0.22));
    start = null;
    dialog.classList.remove('dragging');
    dialog.style.removeProperty('translate');
    if (!finished || !head.isConnected || !dialog.open) return;
    if (delta < -42) dialog.classList.add('tall');
    if (delta > threshold) {
      if (dialog.classList.contains('tall')) dialog.classList.remove('tall');
      else dialog.close();
    }
  };
  head.onpointerdown = (e) => {
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      !matchMedia('(max-width:700px)').matches ||
      e.target.closest('button')
    )
      return;
    start = { id: e.pointerId, y: e.clientY };
    head.setPointerCapture(e.pointerId);
  };
  head.onpointermove = (e) => {
    if (!start || start.id !== e.pointerId || reduced()) return;
    const delta = e.clientY - start.y;
    if (Math.abs(delta) < 4) return;
    dialog.classList.add('dragging');
    dialog.style.translate = '0 ' + Math.max(-10, delta < 0 ? delta * 0.12 : delta * 0.8) + 'px';
  };
  head.onpointerup = (e) => done(e, true);
  head.onpointercancel = head.onlostpointercapture = (e) => done(e, false);
}

export function pullRefresh(container, canRefresh, refresh) {
  let from = 0,
    x = 0,
    pulling = false,
    dist = 0,
    busy = false;
  const marker = div('twinkle', icon('sparkles', 22));
  marker.setAttribute('role', 'status');
  container.after(marker);
  const end = () => {
    pulling = false;
    dist = 0;
    marker.classList.remove('primed', 'in-flight', 'shown');
    marker.style.removeProperty('translate');
    marker.setAttribute('aria-label', '');
  };
  container.addEventListener(
    'touchstart',
    (e) => {
      if (busy) return;
      end();
      if (
        e.touches.length !== 1 ||
        container.scrollTop > 0 ||
        !canRefresh() ||
        e.target.closest('input,textarea,select,button,[contenteditable],.st-chooser,.picker,.chat,.inside')
      )
        return;
      from = e.touches[0].clientY;
      x = e.touches[0].clientX;
      pulling = true;
    },
    { passive: true },
  );
  container.addEventListener(
    'touchmove',
    (e) => {
      if (!pulling) return;
      const d = e.touches[0].clientY - from;
      if (
        e.touches.length !== 1 ||
        container.scrollTop > 1 ||
        d < 0 ||
        Math.abs(e.touches[0].clientX - x) > d ||
        !canRefresh()
      )
        return end();
      if (d < 6) return;
      if (e.cancelable) e.preventDefault();
      dist = Math.min(d, 150);
      marker.classList.add('shown');
      marker.classList.toggle('primed', dist > 78);
      marker.setAttribute('aria-label', dist > 78 ? '放開重新整理' : '下拉重新整理');
      if (!reduced()) marker.style.translate = '-50% ' + (dist * 0.6 - 45) + 'px';
    },
    { passive: false },
  );
  container.addEventListener(
    'touchcancel',
    () => {
      if (!busy) end();
    },
    { passive: true },
  );
  container.addEventListener(
    'touchend',
    async () => {
      if (!pulling || busy) return;
      if (dist <= 78 || !canRefresh()) return end();
      busy = true;
      pulling = false;
      marker.classList.add('in-flight');
      marker.setAttribute('aria-label', '正在重新整理');
      marker.style.removeProperty('translate');
      try {
        await refresh();
      } catch (e) {
        toast(e.message || '暫時無法更新');
      } finally {
        busy = false;
        end();
      }
    },
    { passive: true },
  );
}

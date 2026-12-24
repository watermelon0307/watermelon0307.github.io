// 選一個時間：先給幾個最常用的，按一下就好；要別的時間再打開轉盤。定時傳送、提醒、改時間都用這個。
import { h, icon, btn, row, time } from './kit.mjs';

const HOUR = 36e5, STEP = 5, CELL = 48;
const on = (days, hour, from = Date.now()) => { const d = new Date(from); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.getTime(); };
const ceil = (t) => Math.ceil(t / (STEP * 6e4)) * STEP * 6e4;
const pad = (n) => String(n).padStart(2, '0');
/** 現在用得到的快速選項 [[名字, 毫秒], …]。過了的換成下一天；半夜說的「早上」是等一下天亮 */
export function soon(now = Date.now()) {
  const late = on(0, 20, now) - now < HOUR / 2, dawn = new Date(now).getHours() < 5;
  return [['1 小時後', ceil(now + HOUR)], late ? ['明晚 8 點', on(1, 20, now)] : ['今晚 8 點', on(0, 20, now)], dawn ? ['早上 9 點', on(0, 9, now)] : ['明天早上 9 點', on(1, 9, now)]];
}

/** 直的轉盤：滑動、滾輪、上下鍵、點上一格或下一格都可以。turn(第幾格) 在使用者轉動時才叫 */
function wheel(label, items, at, turn) {
  let i = at, quiet = 0;
  const show = () => { [...rows.children].forEach((x, k) => x.classList.toggle('on', k === i)); el.setAttribute('aria-valuenow', String(items[i])); el.setAttribute('aria-valuetext', items[i] + ' ' + label); };
  const go = (k, soft) => el.scrollTo({ top: Math.max(0, Math.min(items.length - 1, k)) * CELL, behavior: soft && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  const rows = h('div.r', { 'aria-hidden': 'true' }, items.map((x, k) => h('i', { onclick: () => go(k, true) }, pad(x))));
  const el = h('div.ch-wheel', { tabindex: '0', role: 'spinbutton', 'aria-label': label, 'aria-valuemin': items[0], 'aria-valuemax': items.at(-1), onscroll: () => {
    const k = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / CELL))); if (k === i || performance.now() < quiet) return; i = k; show(); turn(i);
  }, onkeydown: (e) => { const d = { ArrowUp: -1, ArrowDown: 1, PageUp: -4, PageDown: 4 }[e.key]; if (!d) return; e.preventDefault(); go(i + d, true); } }, rows);
  show(); requestAnimationFrame(() => { if (!el.isConnected) return; quiet = performance.now() + 60; go(i, false); });   // 第一次放到現在的時間，不算使用者轉的
  return el;
}

/** 選時間。回傳毫秒，取消是 null。
    o：{ title, say:(毫秒)=>主要按鈕上的字, value 現在的時間（有給就直接打開轉盤） } */
export async function askWhen(stage, o = {}) {
  let t = o.value && o.value > Date.now() ? o.value : ceil(Date.now() + HOUR), own = !!o.value;
  const HH = Array.from({ length: 24 }, (_, i) => i), MM = Array.from({ length: 60 / STEP }, (_, i) => i * STEP), last = on(365, 0);
  const set = (next) => { t = next; foot(); s.redraw(); }, clock = (hh, mm) => { const d = new Date(t); d.setHours(hh, mm, 0, 0); set(d.getTime()); };
  const day = (key) => { const d = new Date(time.fromKey(key)), x = new Date(t); d.setHours(x.getHours(), x.getMinutes(), 0, 0); set(d.getTime()); };
  const foot = () => { const past = t < Date.now(); s.foot(own && btn(past ? '這個時間已經過了' : o.say?.(t) || '選好了', () => s.close(t), { kind: 'main', block: true, disabled: past || t > last })); };
  const s = stage.sheet({ title: o.title || '選時間', body: () => {
    if (!own) return h('div.so-list.flat', { key: 'soon' }, soon().map(([label, ms]) => row({ key: label, title: label, end: h('time.ch-soon', time.at(ms)), onclick: () => s.close(ms) })), row({ key: 'own', title: '自己選', onclick: () => { own = true; foot(); s.redraw.now(); s.body.querySelector('.days [aria-checked="true"]')?.focus({ preventScroll: true }); } }));
    const d = new Date(t), key = time.dayKey(t), strip = Array.from({ length: 14 }, (_, i) => on(i, 0)), far = !strip.some((x) => time.dayKey(x) === key);
    return h('div.ch-when', { key: 'own' },
      h('p.sum', h('b', time.day(t)), h('span', t < Date.now() ? '已經過了' : time.left(t))),
      h('div.days', { role: 'radiogroup', 'aria-label': '日期' }, strip.map((x) => { const k = time.dayKey(x); return h('button', { key: k, role: 'radio', 'aria-checked': k === key, 'aria-label': time.date(x), onclick: () => day(k) }, h('small', time.dayGap(x) === 0 ? '今天' : time.weekShort(x)), h('b', new Date(x).getDate())); }),
        h('label.far', { key: 'far', class: far && 'on' }, h('small', '別天'), far ? h('b', d.getMonth() + 1 + '/' + d.getDate()) : icon('calendar', 20), h('input', { type: 'date', 'aria-label': '選別的日期', value: key, min: time.dayKey(), max: time.dayKey(last), onchange: (e) => e.currentTarget.value && day(e.currentTarget.value) }))),
      h('div.clock', { key: 'clock', keep: true, role: 'group', 'aria-label': '時間' }, wheel('點', HH, d.getHours(), (i) => clock(HH[i], new Date(t).getMinutes())), h('span', ':'), wheel('分', MM, Math.min(MM.length - 1, Math.round(d.getMinutes() / STEP)), (i) => clock(new Date(t).getHours(), MM[i]))),
      h('p.so-sr', { 'aria-live': 'polite' }, time.clock(t)));
  } });
  foot(); const r = await s.done; return typeof r === 'number' ? r : null;
}

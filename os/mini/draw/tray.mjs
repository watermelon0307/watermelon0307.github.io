// 筆袋：一格一格插著筆，前面那片布上是顏色、粗細、濃度。
// 節點只做一次，換筆換色只改樣子：畫到一半跳出來重畫整排筆會卡手。
import { h, icon, btn, range, setRange, input, paint } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { TOOLS } from './brush.mjs';
import { tool, PALETTES, nameOfColor, isDark, hsv, hex } from './art.mjs';

const ORDER = ['pencil', 'pen', 'brush', 'marker', 'wash', 'eraser', 'fill', 'crayon', 'coal', 'mist', 'drop'], KEY = 'draw';
/** 我慣用的筆、顏色、粗細：換裝置也記得 */
export const mine = () => ({ tool: 'pencil', c: '#2B2F36', pal: 'base', w: {}, o: {}, own: [], late: [], ...prefs.peek(KEY, {}) });
export const keep = (p) => prefs.set(KEY, { ...prefs.peek(KEY, {}), ...p }, 2500);
/** 拉桿的 0–100 ⇄ 粗細：細的那一頭要調得準，所以用倍數不用加法 */
export const toW = (t, v) => { const { lo, hi } = TOOLS[t]; return lo * (hi / lo) ** (v / 100); }, fromW = (t, w) => { const { lo, hi } = TOOLS[t]; return hi > lo ? (Math.log(w / lo) / Math.log(hi / lo)) * 100 : 50; };
export const sizeOf = (m, t = m.tool) => m.w[t] || TOOLS[t]?.w || 6, dense = (m, t = m.tool) => m.o[t] || TOOLS[t]?.o || 100;

/** 筆袋。on＝{ change(), size(粗細), again() 再點一次同一支 }；skip＝這個玩法不能用的筆 */
export function tray(stage, m, { on, skip = [], used = () => [] }) {
  const tools = h('div.draw-tools', { role: 'radiogroup', 'aria-label': '筆' }, ORDER.filter((t) => !skip.includes(t)).map((t) => h('button.draw-tool', { role: 'radio', 'aria-checked': 'false', 'aria-label': t === 'drop' ? '吸顏色' : TOOLS[t].name, data: { t }, onclick: (e) => pick(t, e.currentTarget) }, tool(t))));
  const now = h('button.draw-now', { 'aria-label': '選顏色', onclick: () => colors(stage, m, { used: used(), pick: set, drop: skip.includes('drop') ? null : () => pick('drop') }) }), wells = h('div.draw-wells', { role: 'radiogroup', 'aria-label': '顏色' });
  const w = range(50, (v, end) => { m.w[m.tool] = Math.round(toW(m.tool, v) * 10) / 10; on.size?.(m.w[m.tool]); if (end) keep({ w: m.w }); }, { label: '粗細' }), o = range(100, (v, end) => { m.o[m.tool] = v; if (end) keep({ o: m.o }); }, { label: '濃度', min: 5 });
  const sw = h('label.draw-slide.w', h('i'), w, h('i')), so = h('label.draw-slide.o', h('i'), o, h('i')), pad = h('div.draw-pad', h('div.draw-colors', now, wells), h('div.draw-slides', sw, so)), el = h('div.draw-kit', { keep: true }, tools, pad);
  let before = m.tool === 'drop' ? 'pencil' : m.tool; if (m.tool === 'drop' || skip.includes(m.tool)) m.tool = 'pencil';
  function pick(t, node) { if (t === m.tool) { on.again?.(t); return; } if (t === 'drop') before = m.tool; else keep({ tool: t }); m.tool = t; look(); node?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); on.change?.(); }
  function set(c) { m.c = c; m.late = [c, ...m.late.filter((x) => x !== c)].slice(0, 12); if (m.tool === 'eraser' || m.tool === 'drop') { m.tool = before === 'eraser' ? 'pencil' : before; } keep({ c, late: m.late, tool: m.tool }); look(); on.change?.(); }
  function look() {
    el.style.setProperty('--c', m.c); for (const b of tools.children) { const on = b.dataset.t === m.tool; b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on); } const P = PALETTES.find((p) => p.id === m.pal) || PALETTES[0], own = m.pal === 'own' ? m.own.map((c) => ({ c, name: nameOfColor(c) })) : P.colors, list = own.length ? own : P.colors;
    paint(wells, list.map((x) => h('button.draw-well', { key: x.c, role: 'radio', 'aria-checked': x.c === m.c, 'aria-label': x.name, class: isDark(x.c) && 'deep', style: { '--w': x.c }, onclick: () => set(x.c) }, h('i'))));
    const t = TOOLS[m.tool], fix = !t || t.hi <= t.lo; w.disabled = fix; o.disabled = !t; sw.classList.toggle('off', fix); if (!fix) setRange(w, Math.round(fromW(m.tool, sizeOf(m)))); if (t) setRange(o, dense(m)); now.setAttribute('aria-label', '選顏色，現在是' + nameOfColor(m.c));
  }
  look(); return { el, look, set, pick, back() { m.tool = before; look(); on.change?.(); } };
}

/** 選顏色：現成的調色盤、這張用過的、自己調 */
export function colors(stage, m, { used = [], pick, drop }) {
  let c = m.c, [hh, s, v] = hsv(c), typing = null; const was = c;
  const use = (x, keepHue) => { c = x; const n = hsv(x); if (!keepHue) [hh, s, v] = [n[1] ? n[0] : hh, n[1], n[2]]; typing = null; pick(c); l.redraw(); };
  const strip = (key, name, list, on) => h('div.draw-strip', { key, class: on && 'on' }, h('button.nm', { onclick: () => { m.pal = key; keep({ pal: key }); pick(c); l.redraw(); }, 'aria-pressed': !!on, 'aria-label': '把「' + name + '」放在筆袋上' }, h('b', name), on && icon('check', 15)), h('div.draw-box', list.map((x) => h('button.draw-pan', { key: x.c, 'aria-label': x.name, 'aria-pressed': x.c === c, class: isDark(x.c) && 'deep', style: { '--w': x.c }, onclick: () => use(x.c) }, h('i')))));
  const l = stage.sheet({ title: '顏色', full: true, right: drop && h('button.so-tb', { onclick: () => { l.close(); drop(); } }, '從畫上吸'), body: () => [
    h('div.draw-mix', { key: 'mix' }, h('div.draw-sv', { key: 'sv', style: { '--h': hex(hh, 1, 1) }, tabindex: '0', role: 'slider', 'aria-label': '鮮豔和明暗', 'aria-valuetext': nameOfColor(c), 'aria-valuenow': Math.round(s * 100), onpointerdown: grab, onpointermove: drag, onpointerup: let_, onpointercancel: let_, onkeydown: (e) => { const d = { ArrowLeft: [-.04, 0], ArrowRight: [.04, 0], ArrowUp: [0, .04], ArrowDown: [0, -.04] }[e.key]; if (d) { e.preventDefault(); s = Math.max(0, Math.min(1, s + d[0])); v = Math.max(0, Math.min(1, v + d[1])); use(hex(hh, s, v), true); } } }, h('i', { style: { left: s * 100 + '%', top: (1 - v) * 100 + '%', background: c } })),
      h('div.draw-hue', range(Math.round(hh), (x) => { hh = x; if (s < .05) s = .6; if (v < .1) v = .8; use(hex(hh, s, v), true); }, { min: 0, max: 359, label: '色相', key: 'hue' })),
      h('div.draw-code', h('span.pair', { 'aria-hidden': 'true' }, h('i', { style: { background: was } }), h('i', { style: { background: c } })), input({ key: 'hex', value: typing ?? c, max: 7, label: '色碼', raw: true, caps: 'characters', oninput: (t) => { typing = t; const k = '#' + t.replace(/[^0-9a-f]/gi, '').toUpperCase(); if (k.length === 7) use(k); } }), btn(m.own.includes(c) ? '收好了' : '收起來', () => { m.own = m.own.includes(c) ? m.own.filter((x) => x !== c) : [c, ...m.own].slice(0, 24); keep({ own: m.own }); l.redraw(); }, { icon: m.own.includes(c) ? 'check' : 'plus', small: true }))),
    m.own.length ? strip('own', '我收的', m.own.map((x) => ({ c: x, name: nameOfColor(x) })), m.pal === 'own') : null,
    used.length ? h('div.draw-strip', { key: 'used' }, h('span.nm', h('b', '這張畫上的')), h('div.draw-box', used.map((x) => h('button.draw-pan', { key: x, 'aria-label': nameOfColor(x), 'aria-pressed': x === c, class: isDark(x) && 'deep', style: { '--w': x }, onclick: () => use(x) }, h('i'))))) : null,
    PALETTES.map((p) => strip(p.id, p.name, p.colors, m.pal === p.id))
  ] });
  let on = false; function at(e) { const r = e.currentTarget.getBoundingClientRect(); s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); v = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)); use(hex(hh, s, v), true); }
  function grab(e) { on = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } at(e); } function drag(e) { if (on) at(e); } function let_() { on = false; }
  return l;
}


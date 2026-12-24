// 排方塊：整頁縮成一張小地圖，一塊一條，拖到想放的位置。半寬的兩塊會並排，跟主頁上看到的一樣。
//   dragBlock(v, 方塊們, id, 事件, 換好(新的順序), 點一下)    按住主頁上的把手拖就直接進來，放開就排好；沒拖就是「點一下」
//   sortSheet(stage, 方塊們, 換好)                    慢慢排：每一條都有把手，也可以用上下鍵
import { h, icon, btn } from '../../social/kit.mjs';
import { KINDS, titleOf } from '../blocks.mjs';

const ROW = 52, GAP = 8;
const label = (b) => (b.type === 'text' && !b.title ? (b.data?.text || '').replace(/\s+/g, ' ').slice(0, 16) : b.type === 'photos' && !b.title ? '照片 ' + (b.data?.items?.length || 0) + ' 張' : titleOf(b)) || KINDS[b.type].name;
function board(blocks, { changed, held } = {}) {
  let order = blocks.filter((b) => KINDS[b.type]), drag = null, x = 0, y = 0, raf = 0; const inner = h('div.in'), el = h('div.pf-board', inner);
  const nudge = (id, k) => { const i = order.findIndex((b) => b.id === id), j = i + k; if (j < 0 || j >= order.length) return; const [b] = order.splice(i, 1); order.splice(j, 0, b); lay(); changed?.(order); bars.get(id).querySelector('button').setAttribute('aria-label', name(b)); };
  const name = (b) => '移動「' + label(b) + '」，第 ' + (order.indexOf(b) + 1) + ' 個，共 ' + order.length + ' 個';
  const bars = new Map(order.map((b) => [b.id, h('div.pf-bar', { class: b.off && 'off' }, icon(KINDS[b.type].icon, 18), h('span.so-clip', { 'data-no-hans': '' }, label(b)), b.off && icon('eye-off', 16),
    h('button.pf-hand', { 'aria-label': name(b), onpointerdown: (e) => { e.preventDefault(); start(b.id, e, e.currentTarget); }, onkeydown: (e) => { const k = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); nudge(b.id, k); } } }, icon('grip')))]));
  inner.append(...bars.values());
  /** 每一條放在哪裡：兩個半寬連著就並排 */
  function slots(list) {
    const w = inner.clientWidth, out = new Map(), half = (b) => b && b.size === 'half' && KINDS[b.type]?.half; let top = 0;
    for (let i = 0; i < list.length; i++, top += ROW + GAP) { const a = list[i], b = list[i + 1]; if (half(a) && half(b)) { out.set(a.id, [0, top, (w - GAP) / 2]); out.set(b.id, [(w + GAP) / 2, top, (w - GAP) / 2]); i++; } else out.set(a.id, [0, top, w]); }
    out.h = top - GAP; return out;
  }
  function lay() { const at = slots(order); for (const [id, bar] of bars) { const [bx, by, w] = at.get(id); bar.style.width = w + 'px'; if (id !== drag?.id) bar.style.transform = `translate3d(${bx}px,${by}px,0)`; } inner.style.height = Math.max(0, at.h) + 'px'; }
  const point = (e) => { const r = el.getBoundingClientRect(), k = r.width / el.offsetWidth || 1; x = (e.clientX - r.left) / k; y = (e.clientY - r.top) / k; };
  function tick() {
    if (!drag) return; const H = el.clientHeight, edge = 56, v = y < edge ? (y - edge) / 6 : y > H - edge ? (y - H + edge) / 6 : 0; if (v) el.scrollTop += v;
    const cx = x - inner.offsetLeft, cy = y + el.scrollTop - inner.offsetTop, w = drag.bar.offsetWidth;
    drag.bar.style.transform = `translate3d(${Math.max(-8, Math.min(inner.clientWidth - w + 8, cx - w + 22))}px,${cy - ROW / 2}px,0) scale(1.03)`;
    // 試每一個位置，看哪個位置離手指最近
    const rest = order.filter((b) => b.id !== drag.id), me = order.find((b) => b.id === drag.id); let best = null, far = 1e9;
    for (let i = 0; i <= rest.length; i++) { const l = [...rest.slice(0, i), me, ...rest.slice(i)], [bx, by, bw] = slots(l).get(drag.id), dd = Math.abs(cy - by - ROW / 2) * 3 + Math.abs(cx - 22 - bx - bw / 2) * (bw < inner.clientWidth - 4 ? 1 : 0); if (dd < far - .5) { far = dd; best = l; } }
    if (best && best.some((b, i) => b !== order[i])) { order = best; lay(); }
    raf = requestAnimationFrame(tick);
  }
  function start(id, e, hand) {
    if (drag || e.button > 0) return; drag = { id, bar: bars.get(id) }; drag.bar.classList.add('held'); el.classList.add('live'); point(e);
    try { hand.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
    if (held) { const at = slots(order).get(id); el.scrollTop = at[1] + ROW / 2 + inner.offsetTop - y; }
    const move = (q) => { if (q.pointerId === e.pointerId) point(q); }, end = (q) => {
      if (q.pointerId !== e.pointerId) return; for (const [t, fn] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) hand.removeEventListener(t, fn);
      cancelAnimationFrame(raf); const b = drag.bar; drag = null; b.classList.remove('held'); el.classList.remove('live'); lay(); for (const [k, bar] of bars) bar.querySelector('button').setAttribute('aria-label', name(order.find((z) => z.id === k))); changed?.(order); held?.();
    };
    hand.addEventListener('pointermove', move); hand.addEventListener('pointerup', end); hand.addEventListener('pointercancel', end); tick();
  }
  return { el, lay, start };
}
export function dragBlock(v, blocks, id, e, done, tap) {
  const hand = e.currentTarget, off = new AbortController(), on = (t, fn) => hand.addEventListener(t, fn, { signal: off.signal }), same = (fn) => (q) => { if (q.pointerId === e.pointerId) fn(q); };
  try { hand.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
  // 手指真的移動了才縮成地圖；只是點一下就開選單，不能拖的人一樣排得了
  on('pointermove', same((q) => {
    if (Math.hypot(q.clientX - e.clientX, q.clientY - e.clientY) < 5) return; off.abort(); let next = blocks;
    const b = board(blocks, { changed: (l) => { next = l; }, held: () => { setTimeout(() => { box.classList.add('out'); setTimeout(() => box.remove(), 180); done(next); }, 200); } }), box = h('div.pf-map', { 'aria-hidden': 'true' }, b.el);
    v.el.append(box); b.lay(); b.start(id, q, hand);
  })); on('pointercancel', same(() => off.abort())); on('pointerup', same(() => { off.abort(); tap?.(hand); }));
}
export function sortSheet(stage, blocks, done) {
  const b = board(blocks, { changed: done }), s = stage.sheet({ title: '排順序', body: b.el, foot: btn('完成', () => s.close(), { kind: 'main', block: true }) });
  b.lay(); const eye = new ResizeObserver(() => b.lay()); eye.observe(b.el); s.done.then(() => eye.disconnect()); return s.done;
}

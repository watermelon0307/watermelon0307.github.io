// 一手牌：中間那一張正著，兩邊的往外斜、露出一截。左右滑、方向鍵、點旁邊那張都能換；點中間那張打開。
// 只畫看得到的幾張；最後多一張空白的，用來做新的。
import { h, icon } from '../../social/kit.mjs';
import { mount } from './art.mjs';
import { purposeOf } from './words.mjs';

const RAD = Math.PI / 180;
/** makeFan({ onturn(第幾張), onopen(第幾張) }) → { el, show(名片們, 第幾張), go(i) }。第 cards.length 張是空白的那一張 */
export function makeFan({ onturn, onopen }) {
  const el = h('div.pc-fan', { tabindex: '0', role: 'group', 'aria-label': '我的名片，用左右鍵切換' }), leaves = new Map(); let cards = [], at = 0, pos = 0, box = null, hold = null, moved = false;
  const keyAt = (i) => cards[i]?.id || (i === cards.length ? '+' : null), size = () => {
    const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return null; const wide = W > 520, w = Math.min(W * .72, wide ? 336 : 292);
    return { w, h: H - 34, turn: wide ? 8 : 8.5, r: w * (wide ? 6.6 : 5.1), n: wide ? 3 : 2 };
  };
  const leaf = (key) => {
    if (leaves.has(key)) return leaves.get(key);
    const x = h('button.pc-leaf', { onclick: () => { const i = key === '+' ? cards.length : cards.findIndex((c) => c.id === key); if (moved) return; if (i === at) onopen(i); else api.go(i); } }, key === '+' ? h('span.pc-new', icon('plus', 26), h('b', '新名片')) : h('span.pc-box.pc-lift')); leaves.set(key, x); return x;
  };
  /** 每一張照離中間幾張的距離擺 */
  function put(paint) {
    if (!(box = size())) return; const live = new Set(), step = box.r * Math.sin(box.turn * RAD);
    for (let i = Math.max(0, Math.floor(pos) - box.n); i <= Math.min(cards.length, Math.ceil(pos) + box.n); i++) {
      const key = keyAt(i), x = leaf(key), d = i - pos, a = d * box.turn, s = 1 - Math.min(1, Math.abs(d)) * .07; live.add(key); if (!x.isConnected) el.append(x);
      if (paint || !x.__done) { x.__done = true; if (key === '+') { x.firstChild.style.width = box.w * .92 + 'px'; x.firstChild.style.height = Math.min(box.h * .86, box.w * 1.26) + 'px'; x.setAttribute('aria-label', '新名片'); } else { const c = cards[i]; mount(x.firstChild, c, { w: box.w, h: box.h }); x.setAttribute('aria-label', '第 ' + (i + 1) + ' 張，' + purposeOf(c.purpose).name + '，' + c.title); } }
      x.style.transform = 'translate(-50%,-50%) translate(' + (box.r * Math.sin(a * RAD)).toFixed(1) + 'px,' + (box.r * (1 - Math.cos(a * RAD))).toFixed(1) + 'px) rotate(' + a.toFixed(2) + 'deg) scale(' + s.toFixed(3) + ')';
      x.style.zIndex = 60 - Math.round(Math.abs(d) * 4); x.tabIndex = i === at ? 0 : -1; x.toggleAttribute('data-on', i === at); if (i === at) delete x.dataset.audit; else x.dataset.audit = 'off';   // 旁邊的本來就疊著、露一截
    }
    for (const [k, x] of leaves) if (!live.has(k)) { x.remove(); if (k !== '+') leaves.delete(k); else x.__done = false; }
    return step;
  }
  const turn = (i) => { const to = Math.max(0, Math.min(cards.length, i)); pos = to; const was = at; at = to; put(); if (was !== to) onturn(to); };
  el.addEventListener('pointerdown', (e) => { if (e.button || hold) return; hold = { id: e.pointerId, x: e.clientX, y: e.clientY, p: pos, t: performance.now(), k: el.getBoundingClientRect().width / el.offsetWidth || 1 }; moved = false; });
  el.addEventListener('pointermove', (e) => {
    if (hold?.id !== e.pointerId) return; const dx = (e.clientX - hold.x) / hold.k, dy = (e.clientY - hold.y) / hold.k;
    if (!moved) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { hold = null; return; } if (Math.abs(dx) < 7) return; moved = true; el.classList.add('drag'); try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } }
    const want = hold.p - dx / (box.r * Math.sin(box.turn * RAD)), over = want < 0 ? want : want > cards.length ? want - cards.length : 0; pos = want - over * .72; put();   // 到底了會越拉越重
  });
  const up = (e) => {
    if (hold?.id !== e.pointerId) return; const dx = (e.clientX - hold.x) / hold.k, v = dx / Math.max(1, performance.now() - hold.t), was = hold; hold = null; el.classList.remove('drag'); if (!moved) return;
    turn(e.type === 'pointercancel' ? was.p : Math.abs(v) > .35 && Math.round(pos) === was.p ? was.p - Math.sign(v) : Math.round(pos)); setTimeout(() => { moved = false; }, 60);   // 滑完放開不要當成點
  };
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, up);
  el.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); turn(at + d); el.focus({ preventScroll: true }); });
  const see = new ResizeObserver(() => put(true)); see.observe(el);
  const api = {
    el, go: turn, stop: () => see.disconnect(), get at() { return at; },
    show(list, i = at) { cards = list; at = pos = Math.max(0, Math.min(list.length, i)); put(true); }
  };
  return api;
}

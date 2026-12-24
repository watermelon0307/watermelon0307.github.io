// 說在某一秒的話：飄過畫面下面三分之一的彈幕、時間軸上的起伏、旁邊那一欄。
//   note：body 一句話、pos 第幾秒、data.r 反應（笑 哭 驚 愛，data.n 連按幾下）、data.w 開演前說的
import { h, svg, icon, avatar, paint, time } from '../../social/kit.mjs';
import { marks, myMark } from '../store.mjs';

export const REACT = [['笑', '笑了'], ['哭', '哭了'], ['驚', '嚇到'], ['愛', '喜歡這裡']];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const notesOf = (s, id) => s.list('note', { parent: id, sort: (a, b) => a.pos - b.pos || a.made - b.made });

/** 彈幕：最多三道，不疊在一起；排不進去的只留在旁邊那一欄 */
export class Bullets {
  constructor(app) { Object.assign(this, { app, lanes: [0, 0, 0], shown: new Set(), last: null, level: 2 }); this.el = h('div.cinema-h-fly', { keep: true, 'aria-hidden': 'true' }); }
  /** level：2 全部、1 少一點（一道）、0 不要 */
  set(level) { this.level = level; if (!level) this.clear(); }
  clear() { for (const n of [...this.el.children]) n.remove(); this.lanes = [0, 0, 0]; }
  feed(list, pos, run) {
    const last = this.last; this.last = pos; if (last == null || Math.abs(pos - last) > 3) { this.shown = new Set(list.filter((x) => x.pos <= pos - .3).map((x) => x.id)); if (last != null) this.clear(); }
    if (pos < (last ?? 0) - .5) for (const x of list) if (x.pos > pos) this.shown.delete(x.id);
    for (const x of list) { if (x.data.w || x.pos > pos + .1 || this.shown.has(x.id)) continue; this.shown.add(x.id); if (pos - x.pos < 9 && (run || Date.now() - x.made < 6000)) this.fly(x); }
  }
  fly(x) {
    if (!this.level || document.hidden) return; const W = this.el.offsetWidth, H = this.el.offsetHeight; if (!W) return;
    const mine = x.author === this.app.me, r = x.data.r;
    if (r) { const n = Math.min(3, x.data.n || 1); for (let i = 0; i < n; i++) { const el = h('b.r', { style: { right: 10 + Math.random() * 13 + '%' } }, r); this.el.append(el); if (still()) { setTimeout(() => el.remove(), 1600); el.style.opacity = '.95'; } else el.animate([{ opacity: 0, transform: 'translateY(20px) scale(.6)' }, { opacity: 1, transform: `translateY(-10px) rotate(${(Math.random() * 16 - 8).toFixed(0)}deg) scale(1)`, offset: .2 }, { opacity: 0, transform: `translateY(${-Math.min(150, H * .55)}px) rotate(${(Math.random() * 20 - 10).toFixed(0)}deg) scale(.94)` }], { duration: 1900, delay: i * 170, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' }).onfinish = () => el.remove(); } return; }
    const el = h('span', { class: mine && 'me', 'data-no-hans': '' }, x.body); this.el.append(el); const w = el.offsetWidth, t = performance.now(), lanes = this.level === 1 ? 1 : 3;
    if (still()) { const i = this.lanes.findIndex((v, k) => k < lanes && v < t); if (i < 0) { el.remove(); return; } this.lanes[i] = t + 4600; el.style.cssText = `left:4%;bottom:${8 + i * 9}%`; el.classList.add('fix'); setTimeout(() => el.remove(), 4500); return; }
    const speed = (W + 160) / 8.2, i = [0, 1, 2].slice(0, lanes).findIndex((k) => this.lanes[k] < t); if (i < 0) { el.remove(); return; }
    this.lanes[i] = t + (w + 34) / speed * 1000; el.style.bottom = `calc(${i} * 1.9em + 7%)`;
    el.animate([{ transform: `translateX(${W}px)` }, { transform: `translateX(${-w - 12}px)` }], { duration: (W + w + 12) / speed * 1000, fill: 'both' }).onfinish = () => el.remove();
  }
}

/** 時間軸上的起伏：哪裡話多、哪裡有人笑。W 固定 600 */
export function curve(list, len) {
  if (!len) return null; const N = 100, bin = new Float64Array(N), top = new Map(); let most = 0;
  for (const x of list) { if (x.data.w) continue; const i = Math.min(N - 1, Math.max(0, Math.floor(x.pos / len * N))), w = x.data.r ? .7 * Math.min(4, x.data.n || 1) : 1; for (let k = -2; k <= 2; k++) if (i + k >= 0 && i + k < N) bin[i + k] += w * [1, .62, .22][Math.abs(k)]; if (x.data.r) { const m = top.get(i) || {}; m[x.data.r] = (m[x.data.r] || 0) + (x.data.n || 1); top.set(i, m); } }
  for (const v of bin) most = Math.max(most, v); if (!most) return null; const y = (v) => (22 - Math.sqrt(v / Math.max(2.4, most)) * 19).toFixed(1), X = (i) => ((i + .5) * 6).toFixed(0); let d = `M0 22L0 ${y(bin[0])}`; for (let i = 0; i < N; i++) d += `L${X(i)} ${y(bin[i])}`;
  return h('div.cinema-h-curve', { key: 'curve', 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 600 22', preserveAspectRatio: 'none' }, svg('path', { d: d + 'L600 22Z' })), peaks(top, N).map((p) => h('b', { key: p.i, style: { left: (p.i + .5) / N * 100 + '%' } }, p.r)));
}
/** 最多人按的幾個地方，彼此至少隔十分之一部片 */
function peaks(top, N) { const all = [...top].map(([i, m]) => { const [r, n] = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; return { i, r, n }; }).sort((a, b) => b.n - a.n), out = []; for (const p of all) { if (p.n < 2 && out.length) break; if (out.every((q) => Math.abs(q.i - p.i) >= N / 10)) out.push(p); if (out.length >= 5) break; } return out; }

/** 旁邊那一欄。o：{ app, all 後面的也看得到, tap(note, el) } */
export function lineOf(o, x) {
  const { app } = o, n = marks(x, 'like').length, r = x.data.r;
  return h('button.cinema-h-line', { key: x.id, class: [x.author === app.me && 'me', r && 'r'], onclick: (e) => o.tap(x, e.currentTarget) }, h('time', x.data.w ? '開演前' : time.track(x.pos)), avatar(app.room.person(x.author), 24), r ? h('span', h('b', r), x.data.n > 1 && h('small', '連按 ' + x.data.n + ' 下')) : h('span', { 'data-no-hans': '' }, x.body), n > 0 && h('i.lv', { class: myMark(x, 'like') && 'on' }, icon('heart', 'fill'), n > 1 ? String(n) : null));
}
export class Column {
  constructor(o) { this.o = o; this.in = h('div.in'); this.el = h('div.cinema-h-col', { keep: true, tabindex: '-1' }, this.in); this.away = 0; for (const e of ['touchstart', 'wheel']) this.el.addEventListener(e, () => { this.away = Date.now(); }, { passive: true }); }
  draw(list, pos, begun) {
    const now = list.filter((x) => (begun ? x.data.w || x.pos <= pos + .3 : x.data.w)), show = now.slice(-140), key = show.map((x) => x.id + x.ver + (x.marks?.length || 0)).join() + begun; if (key === this.key) return; const at = this.el, low = at.scrollHeight - at.scrollTop - at.clientHeight < 60; this.key = key;
    paint(this.in, now.length > show.length && h('p.old', { key: 'old' }, '前面還有 ' + (now.length - show.length) + ' 句'), show.length ? show.map((x) => lineOf(this.o, x)) : h('p.none', { key: 'none' }, begun ? '這裡還沒有人說話。' : '開演前可以先聊，不會飄過畫面。'));
    if (low || Date.now() - this.away > 8000) at.scrollTop = at.scrollHeight;
  }
}

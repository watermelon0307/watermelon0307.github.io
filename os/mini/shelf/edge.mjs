// 書口：整本書從翻開的那一側看過去，左邊是封面、右邊是封底，中間一片一片的紙。讀過的那一段比較舊；
// 每個人一條書籤帶，垂在自己讀到的地方；有筆記的頁貼一張小標籤；今天該讀到哪裡是一條虛線。
//   edge(app, x, { h, ribbons:[{p 人, n 頁, label}], flags:[{n, kind, shut}], goal, heads:[頁…], band 從這一頁起用紙腰封住, small })
import { h, svg, avatar } from '../../social/kit.mjs';
import { dye } from './binding.mjs';
import { dice, seedOf } from './poster.mjs';

const f = (n) => n.toFixed(2), sheets = new Map();
/** 紙邊：一條一條的線，濃淡不一；每隔一段有一道比較深的，是一摺 */
function leaves(seed) {
  if (sheets.has(seed)) return sheets.get(seed); const R = dice(seed), d = ['', '', '']; for (let x = .5; x < 100; x += .42 + R() * .42) d[R() < .62 ? 0 : R() < .7 ? 1 : 2] += `M${f(x)} ${f(R() * 2.4)}V${f(100 - R() * 1.6)}`;
  let folds = ''; for (let x = 3.4 + R(); x < 99; x += 3.5 + R() * .5) folds += `M${f(x)} 0V100`; const l = [...d, folds]; if (sheets.size > 60) sheets.clear(); sheets.set(seed, l); return l;
}
/** 靠得太近的書籤帶往旁邊讓開。at、回傳都是百分比 */
export function spread(list, gap, lo0 = 0, hi0 = 100) {
  const l = list.map((o) => ({ ...o, at: o.x })).sort((a, b) => a.x - b.x || (a.me ? 1 : -1)); for (const q of l) q.at = Math.max(lo0, Math.min(hi0, q.at)); if (l.length > 1) gap = Math.min(gap, (hi0 - lo0) / (l.length - 1));
  for (let k = 0; k < 24; k++) { let hit = false; for (let i = 1; i < l.length; i++) { const o = gap - (l[i].at - l[i - 1].at); if (o > .05) { l[i].at += o / 2; l[i - 1].at -= o / 2; hit = true; } } if (l.length) { const lo = Math.min(0, l[0].at - lo0), hi = Math.max(0, l[l.length - 1].at - hi0); if (lo < 0) for (const q of l) q.at -= lo; if (hi > 0) for (const q of l) q.at -= hi; } if (!hit) break; }
  return l.map((o) => ({ ...o, at: Math.max(lo0, Math.min(hi0, o.at)) }));
}
export const RIBBON = ['#9C3B46', '#3F6D84', '#6E7D45', '#B47A2B', '#6A5283', '#47665B', '#A65F4A', '#5B6470'];   /* lint-ok 內容美術 */
const KIN = [0, 1, 2, 3, 4, 2, 0, 1], dealt = new WeakMap();   // 哪幾個顏色遠遠看很像
/** 一個人一種書籤帶。照編號算，每台裝置都一樣；同一個聊天室裡不會撞色，前五個人連相近的都避開 */
export function ribbon(app, id) {
  const room = app.room, ids = room.people.map((p) => p.id).sort(), key = ids.join(); let m = dealt.get(room);
  if (m?.key !== key) { const used = new Set(), near = new Set(), of = new Map(), N = RIBBON.length; for (const p of ids) { let i = seedOf(p) % N; for (let k = 0; k < N && (used.has(i) || (near.size < 5 && near.has(KIN[i]))); k++) i = (i + 3) % N; if (used.size >= N) { used.clear(); near.clear(); } used.add(i); near.add(KIN[i]); of.set(p, RIBBON[i]); } dealt.set(room, m = { key, of }); }
  return m.of.get(id) || RIBBON[seedOf(id || '') % RIBBON.length];
}

export function edge(app, x, o = {}) {
  const c = dye(x), most = Math.max(1, o.most || +x.data.pages || 1), X = (n) => Math.max(0, Math.min(100, n / most * 100)), H = o.h || 58, seed = seedOf(x.title) % 97, [a, b, k, folds] = leaves(seed), all = spread((o.ribbons || []).map((r) => ({ ...r, x: X(r.n) })), o.small ? 0 : o.gap || 13, o.small ? 0 : 6, o.small ? 100 : 94), read = Math.max(0, ...(o.ribbons || []).map((r) => X(r.n)));
  const flags = []; for (const q of [...(o.flags || [])].sort((m, n) => m.n - n.n)) { const at = X(q.n), last = flags[flags.length - 1]; if (last && at - last.at < 1.5 && last.kind === q.kind && last.shut === q.shut) continue; flags.push({ ...q, at }); }
  return h('div.books-edge', { key: o.key || 'edge', class: [o.small && 'small', o.open && 'open'], style: { '--h': H + 'px', '--cloth': c.cloth, '--deep': c.deep } },
    h('div.blk', flags.length > 0 && h('div.fl', { 'aria-hidden': 'true' }, flags.slice(0, 60).map((q, i) => h('i', { key: i, class: [q.kind, q.shut && 'shut'], style: { left: f(q.at) + '%', height: 7 + (i * 5 + seed) % 6 + 'px' } }))),
      svg('svg.pp', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true', 'data-so': '' }, svg('rect', { class: 'pg', width: 100, height: 100 }), svg('path', { class: 'a', d: a }), svg('path', { class: 'b', d: b }), svg('path', { class: 'c', d: k }), svg('path', { class: 'd', d: folds }), svg('rect', { class: 'old', width: f(read), height: 100 })),
      (o.heads || []).map((n) => h('i.hd', { key: 'h' + n, style: { left: f(X(n)) + '%' } })), o.goal ? h('i.goal', { style: { left: f(X(o.goal)) + '%' } }) : null, o.band ? h('i.band', { style: { left: f(Math.min(97, X(o.band))) + '%' } }) : null),
    h('div.rb', { style: { '--n': all.length } }, svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true', 'data-so': '' }, all.map((r) => svg('path', { key: r.p.id, class: r.me && 'me', stroke: ribbon(app, r.p.id), d: `M${f(r.x)} 0C${f(r.x)} 45 ${f(r.at)} 42 ${f(r.at)} 100` }))), o.small ? null : all.map((r) => (r.node ? r.node(r.at) : h('span.who', { key: r.p.id, class: r.me && 'me', style: { left: f(r.at) + '%' } }, avatar(r.p, r.me ? 34 : 30), h('b', r.label))))));
}

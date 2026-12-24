// 一本東西現在是什麼樣子：有哪些段、輪到誰、幾個字、要不要我做什麼。五種書共用，都只讀不寫。
//   work 一本　part 一段（小說的一段、小誌的一篇、劇本的一句）　leaf 蓋著寫的正文　entry 詞條、角色、劇中人
//   fork 下一段怎麼走的投票　amend 角色卡的修改　note 註記
import { pid, cache } from '../../social/net.mjs';
import { marks, myMark } from '../store.mjs';
import { count, tail, head } from './words.mjs';

export const TYPES = {
  novel: { name: '接力小說', say: '一人一段，輪流往下寫', one: '段' },
  free: { name: '自由合寫', say: '想到什麼就加一篇，不用排隊', one: '篇' },
  world: { name: '設定集', say: '人物、地點、規矩，一條一條寫', one: '條' },
  oc: { name: '共同 OC', say: '一起養的角色，都同意了才改', one: '個' },
  script: { name: '劇本', say: '分好角色，一句一句對', one: '句' }
};
export const typeOf = (w) => (TYPES[w?.data.type] ? w.data.type : 'novel');
const sid = (id) => id.slice(0, 8);
/** 算進正文的段落：投票沒選上的不算。小誌和劇本可以插在中間（data.after 接在誰後面）、也可以重排（work.data.ord） */
export function partsOf(app, w) {
  const s = app.store, l = s.list('part', { parent: w.id }).filter((p) => !p.data.fork || s.get(p.data.fork)?.data.win === p.id); if (!['free', 'script'].includes(typeOf(w))) return l;
  const by = new Map(l.map((p) => [sid(p.id), p])), kids = new Map(), out = [], seen = new Set(), put = (p) => { const todo = [p]; while (todo.length) { const x = todo.pop(); if (seen.has(x)) continue; seen.add(x); out.push(x); todo.push(...(kids.get(sid(x.id)) || [])); } };
  const ord = (w.data.ord || []).map((k) => by.get(k)).filter(Boolean), fixed = new Set(ord), roots = []; for (const p of l) if (!fixed.has(p)) { if (p.data.after && by.has(p.data.after)) kids.set(p.data.after, [...(kids.get(p.data.after) || []), p]); else roots.push(p); }
  for (const p of [...ord, ...roots, ...l]) put(p); return out;
}
/** 蓋著寫的還沒打開 */
export const shut = (w) => !!w.data.blind && w.state !== 'done';
/** 蓋著寫的正文放在另外一列：段 id → 那一列。一次要好幾段的時候先做好這張表 */
export const leaves = (app, w) => (w.data.blind ? new Map(app.store.list('leaf', { parent: w.id }).map((x) => [x.slot, x])) : null);
/** 一段的正文。蓋著的時候，別人的是 null */
export function textOf(app, p, map) { if (!p.data.blind) return p.body; const l = map ? map.get(p.id) : app.store.list('leaf', { parent: p.parent, where: (x) => x.slot === p.id })[0]; return l && !l.sealed ? l.body : null; }
export const sizeOf = (app, p) => (p.data.blind ? p.data.n || 0 : count(p.body));
/** 誰寫了幾個字：[[誰, 字數]]，多的在前 */
export function tally(app, w) {
  const m = new Map(), add = (p, n) => m.set(p, (m.get(p) || 0) + n); for (const p of partsOf(app, w)) add(p.author, sizeOf(app, p));
  if (['world', 'oc'].includes(typeOf(w))) for (const e of app.store.list('entry', { parent: w.id })) add(e.author, count(e.body) + count(e.title)); return [...m].filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
}
export const words = (app, w) => tally(app, w).reduce((n, x) => n + x[1], 0);
/** 一起寫的人：說好的順序，加上真的寫過的 */
export function crew(app, w) { const has = (p) => app.room.map?.has(p), l = [...(w.data.order || []), ...tally(app, w).map((x) => x[0]), w.author]; return [...new Set(l)].filter(Boolean).filter((p) => has(p) || tally(app, w).some((x) => x[0] === p)); }

// ---------- 接力：輪到誰 ----------
export const orderOf = (app, w) => { const l = (w.data.order || []).filter((p) => app.room.map?.has(p)); return l.length ? l : app.room.people.map((p) => p.id); };
/** 這一輪的代號：上一段是哪一段 */
export const spot = (parts) => parts.at(-1)?.id || 'start';
export function turnOf(app, w, parts) {
  const l = orderOf(app, w), k = spot(parts), last = parts.at(-1), i = last ? l.indexOf(last.author) + 1 : 0, off = new Set(marks(w, 'pass').filter((m) => m.v === k).map((m) => m.p)); if (w.data.skip?.k === k) for (const p of w.data.skip.p || []) off.add(p);
  for (let n = 0; n < l.length; n++) { const p = l[(i + n) % l.length]; if (!off.has(p)) return p; } return l[i % l.length];
}
/** 現在開著的投票 */
export const forkOf = (app, w) => app.store.list('fork', { parent: w.id }).filter((f) => !f.state).at(-1) || null;
export const paths = (app, f) => app.store.list('part', { parent: f.parent }).filter((p) => p.data.fork === f.id);
/** 誰現在開著筆在寫（三分鐘內有動靜） */
export const pens = (app, w) => marks(w, 'pen').filter((m) => m.p !== pid() && app.store.now() - m.at < 18e4).map((m) => m.p);

// ---------- 角色卡：誰要同意 ----------
export const owners = (app, w) => { const l = (w.data.own || []).filter((p) => app.room.map?.has(p)); return l.length ? l : [w.author]; };
export const asks = (app, w) => { const mine = new Set(app.store.list('entry', { parent: w.id }).map((e) => e.id)); return app.store.list('amend').filter((a) => mine.has(a.parent) && !a.state); };
export const waits = (a, own) => own.filter((p) => !marks(a, 'agree').some((m) => m.p === p));

// ---------- 看到哪裡 ----------
const seen = () => cache('cowrite.seen');
export const lastSeen = (id) => seen().get()?.[id.slice(0, 8)] || 0;
export const saw = (id, at) => { const o = seen().get() || {}; if ((o[id.slice(0, 8)] || 0) >= at) return; const l = Object.entries({ ...o, [id.slice(0, 8)]: at }).sort((a, b) => b[1] - a[1]).slice(0, 200); seen().set(Object.fromEntries(l)); };
/** 每一本最後動過的時間、是誰：桌面一次算完 */
export function touched(app) {
  const s = app.store, m = new Map(s.list('work').map((w) => [w.id, { at: w.made, by: w.author }])); for (const k of ['part', 'entry', 'amend', 'fork']) for (const x of s.list(k)) { const t = m.get(k === 'amend' ? s.get(x.parent)?.parent : x.parent); if (t && x.changed > t.at) { t.at = x.changed; t.by = x.editor || x.author; } } return m;
}

/** 桌上那一本旁邊的字：{ say 狀態, me 要不要我做什麼, line 摘出來的一句 } */
export function status(app, w) {
  const t = typeOf(w), me = pid(), nm = (p) => app.room.nameOf(p), ps = partsOf(app, w), last = ps.at(-1), busy = pens(app, w)[0]; let line = '', from = null, say = '', mine = false;
  if (t === 'novel') { const f = forkOf(app, w), turn = turnOf(app, w, ps); line = last ? last.data.last || tail(last.body) : ''; if (w.state === 'done') { say = '寫完了'; line = ps[0] ? head(textOf(app, ps[0]) || '') : ''; } else if (f) { const l = paths(app, f), voted = l.some((p) => myMark(p, 'pick')); mine = !voted; say = voted ? '等大家選' : '選下一段怎麼走'; } else if (turn === me) { say = '輪到你'; mine = true; } else say = (busy === turn ? nm(turn) + '正在寫' : '等' + nm(turn)); }
  else if (t === 'free') { const by = [...ps].sort((a, b) => b.made - a.made)[0]; line = by ? by.title || head(by.body, 40) : ''; say = w.state === 'done' ? '印好了' : busy ? nm(busy) + '正在寫' : ps.length ? ps.length + ' 篇' : '還沒開始'; }
  else if (t === 'world') { const l = app.store.list('entry', { parent: w.id }), n = [...l].sort((a, b) => b.changed - a.changed)[0]; line = n ? n.title + '　' + head(n.body, 40) : ''; say = busy ? nm(busy) + '正在寫' : l.length ? l.length + ' 條' : '還沒開始'; from = n; }
  else if (t === 'oc') { const own = owners(app, w), a = asks(app, w), need = a.filter((x) => own.includes(me) && !myMark(x, 'agree')), l = app.store.list('entry', { parent: w.id }); from = l[0]; line = l.map((x) => x.title).join('、'); mine = need.length > 0; say = mine ? '等你同意' : a.length ? '等' + nm(waits(a[0], own)[0]) + '同意' : l.length ? l.length + ' 個角色' : '還沒開始'; }
  else { const role = last?.data.r && app.store.get(last.data.r); line = last ? (role ? role.title + '：' : '') + head(last.body, 40) : ''; const n = ps.filter((p) => p.data.t === 'say').length; say = busy ? nm(busy) + '正在寫' : n ? n + ' 句' : '還沒開始'; }
  return { say, me: mine, line, from };
}

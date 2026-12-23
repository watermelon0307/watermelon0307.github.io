// 連線接在哪一邊（純函式）：往前的從底下出、從上面進，往回的從旁邊繞。只管自動接的線，使用者自己拖過的不動。
const FLAT = { LR: 1, RL: 1 }, FORE = { TB: ['bottom', 'top'], BT: ['top', 'bottom'], LR: ['right', 'left'], RL: ['left', 'right'] };

/** crowd：兩個節點旁邊的其他節點，和從旁邊經過的長線（line: true）。往回繞的時候挑沒有人擋的那一邊 */
export function sidesFor(a, b, dir = 'TB', crowd = []) {
  const [x, y, w, h] = FLAT[dir] ? ['y', 'x', 'h', 'w'] : ['x', 'y', 'w', 'h'], sign = dir === 'BT' || dir === 'RL' ? -1 : 1, ahead = sign > 0 ? b[y] - (a[y] + a[h]) : a[y] - (b[y] + b[h]), side = FLAT[dir] ? ['top', 'bottom'] : ['left', 'right'], after = b[x] + b[w] / 2 >= a[x] + a[w] / 2;
  if (ahead >= -4) return FORE[dir] || FORE.TB;
  // 同一排：面對面接；要往回走的：兩端都從同一邊繞出去
  if (Math.abs(b[y] + b[h] / 2 - a[y] - a[h] / 2) < (a[h] + b[h]) / 2 && (b[x] >= a[x] + a[w] || a[x] >= b[x] + b[w])) return after ? [side[1], side[0]] : [side[0], side[1]];
  const busy = (right) => crowd.filter((n) => [a, b].some((m) => n[y] < m[y] + m[h] && n[y] + n[h] > m[y] && (n.line ? (n[x] >= m[x] + m[w] / 2) === right : right ? n[x] >= m[x] + m[w] : n[x] + n[w] <= m[x]))).length, l = busy(false), r = busy(true), right = l === r ? after : r < l;
  return right ? [side[1], side[1]] : [side[0], side[0]];
}
/** at：還沒套用的新位置　only：只看接在這些節點上的線　fresh：沒有標記的線要不要也接管 → patches */
export function aim(doc, { dir = 'TB', at = null, only = null, fresh = true } = {}) {
  const node = new Map(doc.nodes.map((n) => [n.id, n])), box = (id) => (at?.has(id) ? { ...node.get(id), ...at.get(id) } : node.get(id)), out = [];
  let all = null; const solid = () => (all ||= doc.nodes.length > 400 ? [] : doc.nodes.filter((n) => n.type === 'shape' && n.data?.shape !== 'lane' && !n.hidden).map((n) => box(n.id)));
  // 跨過好幾層的線會從中間的節點旁邊經過，往回的線再走同一邊就疊在一起，連字都看不到
  const flat = !!FLAT[dir]; let long = null; const passing = () => (long ||= doc.edges.length > 400 ? [] : doc.edges.flatMap((e) => {
    const a = node.has(e.from?.node) && box(e.from.node), b = node.has(e.to?.node) && box(e.to.node); if (!a || !b || a === b) return [];
    const cx = (a.x + a.w / 2 + b.x + b.w / 2) / 2, cy = (a.y + a.h / 2 + b.y + b.h / 2) / 2, back = flat ? (dir === 'LR') === (b.x < a.x) : (dir !== 'BT') === (b.y < a.y); if (back) return [];
    const lo = flat ? Math.min(a.x + a.w, b.x + b.w) : Math.min(a.y + a.h, b.y + b.h), hi = flat ? Math.max(a.x, b.x) : Math.max(a.y, b.y); return hi > lo ? [{ line: true, x: flat ? lo : cx, y: flat ? cy : lo, w: flat ? hi - lo : 0, h: flat ? 0 : hi - lo }] : [];
  }));
  for (const e of doc.edges) {
    const { from: a, to: b } = e; if (!a.node || !b.node || a.node === b.node || e.mind || e.role || e.kind === 'straight' || !node.has(a.node) || !node.has(b.node) || (only && !only.has(a.node) && !only.has(b.node))) continue;
    const now = `${a.side || ''}>${b.side || ''}`; if (e.auto ? now !== e.auto : now !== '>' || !fresh) continue;
    const [p, q] = sidesFor(box(a.node), box(b.node), dir, solid().filter((n) => n.id !== a.node && n.id !== b.node).concat(passing())), tag = p + '>' + q; if (tag !== now) out.push({ op: 'set', kind: 'edge', id: e.id, value: { from: { node: a.node, side: p }, to: { node: b.node, side: q }, auto: tag } });
  }
  return out;
}

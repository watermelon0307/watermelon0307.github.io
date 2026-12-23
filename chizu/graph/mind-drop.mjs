// 拖曳換位置：算出「放在這裡會變成誰的第幾個」。純計算，座標都是世界座標。
//   dropSlots(map, 拖的節點 id) → [{ parent, index, side?, a, b }]　a、b 是提示線的兩端
//   pickSlot(slots, map, 拖的節點 id, p, reach) → 最合適的那個位置，太遠就回 null
const GAP = 7;

export function dropSlots(map, id) {
  const banned = family(map, id), out = [];
  for (const item of map.items) {
    if (banned.has(item.id)) continue;
    const kids = item.node.collapsed ? [] : (item.node.children || []).map((n, index) => ({ item: map.at.get(n.id), index })).filter((k) => k.item && k.item.id !== id);
    if (!kids.length) { out.push(...firstChild(map, item)); continue; }
    for (const group of groups(map, item, kids)) out.push(...gaps(map, item, group));
  }
  return out;
}
// 拖的節點自己和它底下的，都不能當目的地
export function family(map, id) { const set = new Set([id]); for (const i of map.items) if (set.has(i.parent)) set.add(i.id); return set; }

// 同一排的兄弟才能互相插隊：左右對稱分左右，魚骨分上下
function groups(map, item, kids) {
  if (item.depth) return [{ kids }];
  const by = (sides) => sides.map((side) => ({ side, kids: kids.filter((k) => k.item.side === side) }));
  if (map.structure === 'both') return by(['right', 'left']);
  return map.structure === 'fishbone' ? by(['up', 'down']).map((g) => ({ kids: g.kids })) : [{ kids }];
}
// 兄弟往哪個方向排
function axisOf(map, depth) {
  switch (map.structure) {
    case 'fishbone': return depth ? 'y' : 'x';
    case 'timeline': return depth || map.dir === 'v' ? 'y' : 'x';
    case 'radial': return 'r';
    default: return 'y';
  }
}

function gaps(map, parent, { kids, side }) {
  if (!kids.length) return side ? [emptySide(parent, side)] : [];
  if (map.structure === 'org' || map.structure === 'up') return rowGaps(parent, kids);
  const axis = axisOf(map, parent.depth), out = [], put = (index, a, b) => out.push({ parent: parent.id, index, a, b, ...(side ? { side } : null) });
  // 沿著排列方向看過去：前一個的尾巴和後一個的頭，中間就是可以放的地方
  const sorted = axis === 'r' ? kids : [...kids].sort((p, q) => (axis === 'y' ? p.item.cy - q.item.cy : p.item.cx - q.item.cx)), flipped = axis !== 'r' && sorted.length > 1 && sorted[0].index > sorted[sorted.length - 1].index;
  for (let i = 0; i <= sorted.length; i++) {
    const p = sorted[i - 1], q = sorted[i], index = flipped ? (p ? p.index : q.index + 1) : q ? q.index : p.index + 1;
    put(index, ...(axis === 'r' ? spoke(parent, p?.item, q?.item) : between(axis, p?.item, q?.item)));
  }
  return out;
}
// 組織圖的一排裡可能混著往下掛的一串：同一串的靠左對齊、上下排，其他的左右排。所以兩兩分開看
const sameColumn = (p, q) => !!p && !!q && Math.abs(p.cx - p.w / 2 - q.cx + q.w / 2) < 2 && Math.abs(p.cy - q.cy) > 8;
function rowGaps(parent, kids) {
  const items = kids.map((k) => k.item), hung = items.map((k, i) => sameColumn(items[i - 1], k) || sameColumn(k, items[i + 1]));
  return Array.from({ length: kids.length + 1 }, (_, i) => {
    const p = items[i - 1], q = items[i], down = sameColumn(p, q) || (!q && hung[i - 1]) || (!p && hung[0]);
    // 一串的最後一個在很下面，下一個在上面那一排：線只畫在下一個的旁邊
    const [a, b] = between(down ? 'y' : 'x', !down && q && hung[i - 1] ? null : p, q);
    return { parent: parent.id, index: q ? kids[i].index : kids[i - 1].index + 1, a, b };
  });
}
function between(axis, p, q) {
  const one = p || q;
  if (axis === 'y') {
    const y = p && q ? (p.cy + p.h / 2 + q.cy - q.h / 2) / 2 : p ? p.cy + p.h / 2 + GAP : q.cy - q.h / 2 - GAP, from = Math.min(one.cx - one.w / 2, (q || one).cx - (q || one).w / 2), to = Math.max(one.cx + one.w / 2, (q || one).cx + (q || one).w / 2);
    return [{ x: from, y }, { x: to, y }];
  }
  const x = p && q ? (p.cx + p.w / 2 + q.cx - q.w / 2) / 2 : p ? p.cx + p.w / 2 + GAP : q.cx - q.w / 2 - GAP;
  return [{ x, y: Math.min(one.cy - one.h / 2, (q || one).cy - (q || one).h / 2) }, { x, y: Math.max(one.cy + one.h / 2, (q || one).cy + (q || one).h / 2) }];
}
// 放射狀：兩個兄弟中間，順著半徑的方向
function spoke(parent, p, q) {
  const angle = (i) => Math.atan2(i.cy - parent.cy, i.cx - parent.cx), far = (i) => Math.hypot(i.cx - parent.cx, i.cy - parent.cy); let t, r;
  if (p && q) { let d = angle(q) - angle(p); while (d <= 0) d += 2 * Math.PI; t = angle(p) + d / 2; r = (far(p) + far(q)) / 2; } else { const one = p || q; r = far(one); t = angle(one) + (p ? 1 : -1) * Math.min(0.5, (one.h * 0.8 + 16) / r); }
  const at = (k) => ({ x: parent.cx + Math.cos(t) * k, y: parent.cy + Math.sin(t) * k });
  return [at(r - 24), at(r + 24)];
}
// 還沒有子節點的：放在它往外的那一側
const OUT = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] };
function outward(map, item) {
  if (OUT[item.side] && !(['timeline', 'fishbone'].includes(map.structure))) return OUT[item.side];
  if (item.side === 'radial') { const d = Math.hypot(item.cx, item.cy) || 1; return [item.cx / d, item.cy / d]; }
  return map.structure === 'left' ? OUT.left : map.structure === 'org' ? OUT.down : map.structure === 'up' ? OUT.up : OUT.right;
}
function firstChild(map, item) {
  if (!item.depth && map.structure === 'both') return ['right', 'left'].map((side) => ({ ...emptySide(item, side), index: 0 }));
  const [ux, uy] = outward(map, item), x = item.cx + ux * (item.w / 2 + 18), y = item.cy + uy * (item.h / 2 + 18), half = 9;
  return [{ parent: item.id, index: item.node.children?.length || 0, a: { x: x - Math.abs(uy) * half, y: y - Math.abs(ux) * half }, b: { x: x + Math.abs(uy) * half, y: y + Math.abs(ux) * half } }];
}
const emptySide = (item, side) => { const x = item.cx + OUT[side][0] * (item.w / 2 + 34); return { parent: item.id, index: item.node.children.length, side, a: { x, y: item.cy - 10 }, b: { x, y: item.cy + 10 } }; };

export function pickSlot(slots, map, id, p, reach = 130) {
  const over = map.items.find((i) => i.id !== id && Math.abs(p.x - i.cx) < i.w / 2 && Math.abs(p.y - i.cy) < i.h / 2), banned = family(map, id);
  if (over && !banned.has(over.id)) {
    // 壓在節點上：靠邊是排在它前後，中間是變成它的子節點
    const kids = over.parent === null ? null : slots.filter((s) => s.parent === over.parent), index = kids && map.at.get(over.parent).node.children.findIndex((n) => n.id === over.id);
    if (kids) {
      const axis = axisOf(map, over.depth - 1, [{ item: over }]), t = axis === 'x' ? (p.x - over.cx) / over.w + 0.5 : (p.y - over.cy) / over.h + 0.5, home = map.at.get(over.parent).node.children.findIndex((n) => n.id === id);
      const near = (at) => kids.filter((s) => s.index === at || (s.index === home + 1 && at === home) || (s.index === home && at === home + 1)).sort((a, b) => far(p, a) - far(p, b))[0];
      const side = t < 0.26 ? near(index) : t > 0.74 ? near(index + 1) : null; if (side) return side;
    }
    const inside = slots.filter((s) => s.parent === over.id).sort((a, b) => (over.depth ? b.index - a.index : far(p, a) - far(p, b)))[0]; if (inside) return over.depth ? { ...inside, into: true } : inside;
  }
  let best = null, score = reach;
  for (const s of slots) { const d = far(p, s); if (d < score) { score = d; best = s; } }
  return best;
}
function far(p, { a, b }) { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y); }

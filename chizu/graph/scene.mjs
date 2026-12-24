// 圖譜資料 → 畫面要畫的東西：篩選（局部、孤立、未建立）、大小、顏色分格、分群、時間、平行的線要怎麼錯開。純函式。
//   buildScene(nodes, edges, options, 上一份) → Scene（給 paint.mjs、view.mjs 用；欄位見最下面的 return）
//   options 只用到：colorBy sizeBy focus depth orphans ghosts filter kindNames groupNames hulls cluster
import { neighborhood, communities } from './network.mjs';
import { TONES } from './color.mjs';

export const OTHER = -1, CUSTOM = -2;
// 顏色和名稱跟 core/kinds.mjs 一致，同一種東西在哪裡看都是同一個顏色；呼叫端可以用 kindNames 改名稱
const KIND_TONE = { note: 'taro', task: 'cheese', event: 'sea', project: 'caramel', goal: 'strawberry', habit: 'matcha', person: 'strawberry', character: 'strawberry', place: 'matcha', media: 'sea', collection: 'sea', deck: 'taro', card: 'taro', journal: 'strawberry', expense: 'matcha', inbox: 'caramel', sticky: 'cheese', reading: 'matcha', paper: 'matcha', book: 'matcha', file: 'cocoa', folder: 'cocoa', board: 'mint', canvas: 'mint' };
const KIND_NAME = { note: '筆記', task: '待辦', event: '日程', project: '專案', goal: '目標', habit: '習慣', person: '人物', character: '角色', place: '地點', media: '影音', collection: '資料庫', record: '資料', deck: '卡組', card: '記憶卡', journal: '手帳', expense: '收支', inbox: '收件箱', sticky: '便利貼', wall: '便利貼牆', reading: '閱讀', paper: '文獻', book: '書', file: '檔案', folder: '資料夾', space: '空間', board: '白板', canvas: '畫布', tag: '標籤', ghost: '還沒建立' };
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- 留下哪些節點與連線 ----------
function pick(nodes, edges, o) {
  const at = new Map(), list = [];
  const add = (n) => { at.set(n.id, list.length); list.push(n); };
  for (const n of nodes) if (n && n.id != null && !at.has(n.id) && !(n.ghost && o.ghosts === false) && (!o.filter || o.filter(n))) add(n);
  const real = edges.filter((e) => e && e.from !== e.to && at.has(e.from) && at.has(e.to));
  if (o.focus != null && at.has(o.focus)) return near(list, real, o);
  if (o.orphans === false) { const used = new Set(real.flatMap((e) => [e.from, e.to])); return { list: list.filter((n) => used.has(n.id)), real, far: null }; }
  return { list, real, far: null };
}
function near(list, edges, { focus, depth = 1 }) {
  const far = neighborhood(list, edges, focus, Math.max(1, Math.min(3, Math.round(depth) || 1)));
  return { list: list.filter((n) => far.has(n.id)), real: edges.filter((e) => far.has(e.from) && far.has(e.to)), far };
}

// ---------- 連線 ----------
// 同一對節點、同方向、同名稱的合成一條；剩下的平行線往兩邊彎，名稱才不會疊在一起
function joinEdges(edges, at) {
  const same = new Map(), pairs = new Map(), out = [];
  for (const e of edges) {
    const a = at.get(e.from), b = at.get(e.to), rel = String(e.rel ?? '').trim(), directed = !!e.directed, flip = !directed && a > b;
    const key = `${flip ? b : a}>${flip ? a : b}|${directed}|${rel}`, old = same.get(key);
    if (old) { old.weight += e.weight > 0 ? +e.weight : 1; old.count++; continue; }
    const item = { a, b, rel, directed, weight: e.weight > 0 ? +e.weight : 1, count: 1, color: e.color ?? null, time: e.time, raw: e, bend: 0 };
    same.set(key, item); out.push(item);
    const pair = `${Math.min(a, b)}-${Math.max(a, b)}`;
    if (!pairs.has(pair)) pairs.set(pair, []);
    pairs.get(pair).push(item);
  }
  for (const list of pairs.values()) if (list.length > 1) list.forEach((e, i) => { e.bend = (i - (list.length - 1) / 2) * (e.a < e.b ? 1 : -1); });
  return out;
}

// ---------- 大小 ----------
// 節點少時畫大一點看得清楚；多的時候小一點，才留得出空間
function sizes(list, deg, o) {
  const n = list.length, crowd = Math.max(0, Math.min(1, (Math.log10(Math.max(n, 1)) - 1.3) / 1.9)), base = 10 - 4.4 * crowd, grow = 3.5 - 1.2 * crowd, most = 31 - 7 * crowd;
  const top = o.sizeBy === 'weight' ? Math.max(1e-9, ...list.map((v) => +v.weight || 0)) : 1;
  return Float32Array.from(list, (v, i) => {
    if (v.picture) return base * 2.5;                 // 有照片的要看得出是誰
    if (o.sizeBy === 'same') return base * 1.25;
    const amount = o.sizeBy === 'weight' ? ((+v.weight || 0) / top) * 40 : deg[i], r = Math.min(most, base + grow * Math.sqrt(Math.max(0, amount)));
    return v.id === o.focus ? Math.max(r, base + grow * 2.2) : v.ghost ? r * 0.86 : r;
  });
}

// ---------- 顏色分格 ----------
const tagOf = (n) => String((Array.isArray(n.tags) ? n.tags[0] : n.tag) ?? '').replace(/^#/, '').trim();
function categories(list, cluster, o, old) {
  const by = o.colorBy || 'auto', names = new Map(), own = new Map();
  if (by === 'none') return { key: list.map(() => ''), slot: new Map([['', 0]]), legend: [] };
  const key = list.map((n, i) => {
    if (by === 'tag') { const t = tagOf(n); names.set(t, t ? '#' + t : '沒有標籤'); return t; }
    if (by === 'group') { const c = cluster.of[i], g = c < 0 ? null : cluster.list[c]; names.set(g ? g.key : '', g ? g.name : '沒有分群'); return g ? g.key : ''; }
    if (n.cat) { own.set(n.cat.key, { color: n.cat.color, at: n.cat.at ?? 0 }); names.set(n.cat.key, n.cat.name); return n.cat.key; }
    const k = String(n.kind ?? ''); names.set(k, o.kindNames?.[k] ?? KIND_NAME[k] ?? (k || '其他')); return k;
  });
  const count = new Map();
  key.forEach((k, i) => { if (!list[i].ghost) count.set(k, (count.get(k) || 0) + 1); });
  // 資料自己分好類的（n.cat）用自己的顏色、照自己的順序排在前面，不佔八個配色的位子
  const order = [...count.keys()].filter((k) => !own.has(k)).sort((a, b) => count.get(b) - count.get(a) || byText(a, b)), slot = assign(order, by, old?.by === by ? old.slot : null), mine = [...own.keys()].filter((k) => count.has(k)).sort((a, b) => own.get(a).at - own.get(b).at);
  return { by, key, slot, legend: [...mine.map((k) => ({ key: k, name: names.get(k), count: count.get(k), slot: CUSTOM, color: own.get(k).color })), ...order.map((k) => ({ key: k, name: names.get(k), count: count.get(k), slot: slot.get(k) }))] };
}
// 顏色跟著項目走，不跟著名次走：上次用哪一格就沿用，換了篩選條件也不會變色。超過八種的歸到「其他」
function assign(order, by, was) {
  const slot = new Map(), used = new Set(), take = (k, s) => { if (s >= 0 && !used.has(s)) { slot.set(k, s); used.add(s); return true; } return false; };
  for (const k of order) if (k === '' && by !== 'auto' && by !== 'kind') slot.set(k, OTHER); else if (was?.get(k) >= 0) take(k, was.get(k));
  for (const k of order) if (!slot.has(k) && by !== 'group' && by !== 'tag') take(k, TONES.indexOf(KIND_TONE[k]));
  for (const k of order) if (!slot.has(k)) { let s = 0; while (s < TONES.length && used.has(s)) s++; if (!take(k, s < TONES.length ? s : OTHER)) slot.set(k, OTHER); }
  return slot;
}

// ---------- 分群 ----------
// 資料自己有 group 就用；沒有就看連線的疏密自動分
function clusters(list, edges, o, old) {
  const given = list.some((n) => n.group != null && n.group !== ''), none = { of: new Int32Array(list.length).fill(-1), list: [], raw: null };
  if (!list.length || (!given && !(o.colorBy === 'group' || o.hulls || o.cluster > 0))) return none;       // 沒有要用到就不花時間算
  if (given) return named(list, list.map((n) => (n.group == null || n.group === '' ? null : String(n.group))), (key) => o.groupNames?.[key] ?? key);
  const c = communities(list.filter((n) => !n.ghost), edges.filter((e) => !e.ghost), { prev: old?.raw || null }), title = new Map(list.map((n) => [n.id, n.title]));
  const hub = new Map(c.groups.map((g) => [String(g.index), title.get(g.hub) || '未命名']));
  return { ...named(list, list.map((n) => { const g = c.of.get(n.id); return g >= 0 ? String(g) : null; }), (key) => o.groupNames?.[key] ?? hub.get(key)), raw: c.of, auto: true };
}
function named(list, keys, nameOf) {
  const at = new Map(), groups = [], of = Int32Array.from(keys, (k, i) => {
    if (k === null) return -1;
    if (!at.has(k)) { at.set(k, groups.length); groups.push({ key: k, name: nameOf(k), size: 0, members: [] }); }
    const g = groups[at.get(k)]; g.size++; g.members.push(i);
    return at.get(k);
  });
  return { of, list: groups, raw: null };
}

// ---------- 時間 ----------
export function toTime(v) {
  if (v == null || v === '') return NaN;
  if (typeof v === 'number') return v;
  if (v instanceof Date) return v.getTime();
  const day = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);              // 只有日期：算當地那一天的零點，不要被當成 UTC
  return day ? new Date(+day[1], +day[2] - 1, +day[3]).getTime() : Date.parse(v);
}
// 播放時新節點從誰旁邊長出來：連著它的節點裡最早出現的那個
function parents(time, links, list) {
  return Int32Array.from(links, (near, i) => {
    let best = -1;
    for (const { to } of near) if ((time[to] < time[i] || (time[to] === time[i] && (to < i || (list[i].ghost && !list[to].ghost)))) && (best < 0 || time[to] < time[best])) best = to;
    return best;
  });
}

export function buildScene(nodes, edges, options = {}, old = null) {
  const o = options, { list, real, far } = pick(nodes || [], edges || [], o), at = new Map(list.map((n, i) => [n.id, i])), lines = joinEdges(real, at);
  const links = list.map(() => []);
  lines.forEach((e, k) => { links[e.a].push({ to: e.b, edge: k }); links[e.b].push({ to: e.a, edge: k }); });
  const deg = Int32Array.from(links, (l) => new Set(l.map((x) => x.to)).size), cluster = clusters(list, real, o, old?.cluster);
  const cat = categories(list, cluster, o, old?.cat), own = (o.colorBy || 'auto') === 'auto';
  // 自己指定顏色的節點不佔八格，畫的時候再依主題換算
  const slot = Int8Array.from(list, (n, i) => (own && n.color ? CUSTOM : cat.slot.get(cat.key[i]) ?? OTHER));
  cluster.list.forEach((g) => { g.slot = o.colorBy === 'group' ? cat.slot.get(g.key) ?? OTHER : commonSlot(g.members, slot); });
  const time = Float64Array.from(list, (n) => { const t = toTime(n.time); return Number.isFinite(t) ? t : -Infinity; }), r = sizes(list, deg, o);
  const order = Int32Array.from(list.keys()).sort((a, b) => r[b] - r[a] || deg[b] - deg[a] || a - b), known = [...time].filter(Number.isFinite).sort((a, b) => a - b);
  // 還沒建立的沒有日期：第一個提到它的節點出現時才跟著出現
  list.forEach((n, i) => { if (n.ghost && time[i] === -Infinity && links[i].length) time[i] = Math.min(...links[i].map((l) => (list[l.to].ghost ? Infinity : time[l.to]))); if (time[i] === Infinity) time[i] = -Infinity; });
  return {
    nodes: list, at, edges: lines, links, deg, r, slot, cat, cluster, time, order,
    titles: list.map((n) => String(n.title ?? '').trim() || (n.ghost ? '還沒建立' : '未命名')),
    ghost: Uint8Array.from(list, (n) => (n.ghost ? 1 : 0)), lone: Uint8Array.from(list, (n, i) => (deg[i] || n.solid ? 0 : 1)),
    times: known, parent: known.length ? parents(time, links, list) : null, far, focus: far ? o.focus : null
  };
}
function commonSlot(members, slot) {
  const count = new Map(); let best = OTHER;
  for (const i of members) { const s = slot[i]; if (s < 0) continue; count.set(s, (count.get(s) || 0) + 1); if (best === OTHER || count.get(s) > count.get(best)) best = s; }
  return best;
}

// 排版只在乎「有誰、多大、誰連誰、哪一群」。算成一個數字，內容沒變就不用重排
export function fingerprint(scene, withGroups) {
  let h = 2166136261;
  const eat = (s) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 31; h = Math.imul(h, 16777619); };
  scene.nodes.forEach((n, i) => { eat(String(n.id)); eat(String(Math.round(scene.r[i] * 10))); if (withGroups) eat(String(scene.cluster.of[i])); });
  for (const e of scene.edges) { h = Math.imul(h ^ e.a, 16777619); h = Math.imul(h ^ e.b, 16777619); h = Math.imul(h ^ Math.round(e.weight * 16), 16777619); }
  return `${scene.nodes.length}/${scene.edges.length}/${h >>> 0}`;
}

// 標題搜尋：完全相同 → 開頭 → 包含；多個關鍵字要全部出現。回傳節點索引，最好的在前面
export function findNodes(scene, query, limit = 50) {
  const words = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits = [];
  scene.nodes.forEach((n, i) => {
    const title = scene.titles[i].toLowerCase(), extra = [n.kind, scene.cat.legend.find((c) => c.key === scene.cat.key[i])?.name, ...(Array.isArray(n.tags) ? n.tags : []), ...(Array.isArray(n.aliases) ? n.aliases : [])].filter(Boolean).join(' ').toLowerCase();
    let score = 0;
    for (const w of words) {
      const p = title.indexOf(w);
      if (p < 0 && !extra.includes(w)) return;
      score += p < 0 ? 0.5 : title === w ? 6 : p === 0 ? 3 : 2;
    }
    hits.push([score + Math.min(1, scene.deg[i] / 40), i]);
  });
  return hits.sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, limit).map(([, i]) => i);
}

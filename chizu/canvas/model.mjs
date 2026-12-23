// 畫布文件：節點與連線的唯一資料來源。所有改動都走 patches，才有反向可以復原。
//
// patch 有三種（value 裡的 null＝清掉這個欄位；整包可以直接 JSON 存檔）：
//   { op:'add', kind:'node'|'edge', id, value:整個物件, at? }
//   { op:'set', kind, id, value:{ x:10, 'data.text':'新' }, prev:{ x:0, 'data.text':'舊' } }   // 欄位可用「點」指到裡層
//   { op:'del', kind, id, prev:整個物件, at }                                                  // at＝原本的先後，還原時疊放順序才不會變
import { aabb, unionBoxes, clamp, normDeg } from './geom.mjs';
import { SpatialIndex } from './spatial.mjs';

const FAR = 1e7;                 // 再遠瀏覽器的 transform 就會失準
const DEEP = 64;                 // 巢狀層數上限，防資料壞掉時繞圈
const ABC = '0123456789abcdefghijklmnopqrstuvwxyz';

export function newId(prefix = 'n') {
  return prefix + '_' + Array.from(crypto.getRandomValues(new Uint8Array(10)), (v) => ABC[v % 36]).join('');
}

const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export function cleanNode(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null;
  return {
    ...raw, type: raw.type || 'text',
    x: clamp(num(raw.x, 0), -FAR, FAR), y: clamp(num(raw.y, 0), -FAR, FAR),
    w: clamp(num(raw.w, 160), 1, 1e6), h: clamp(num(raw.h, 100), 1, 1e6),
    rot: normDeg(num(raw.rot, 0)), z: num(raw.z, 0),
    parentId: raw.parentId || null, groupId: raw.groupId || null, locked: !!raw.locked, hidden: !!raw.hidden,
    style: obj(raw.style), data: obj(raw.data)
  };
}

function cleanEnd(end) {
  if (end && typeof end.node === 'string' && end.node) {
    const out = { node: end.node };
    if (end.port) out.port = end.port;
    else if (end.side) { out.side = end.side; if (Number.isFinite(end.t)) out.t = clamp(end.t, 0, 1); }
    return out;
  }
  return end && Number.isFinite(end.x) && Number.isFinite(end.y) ? { x: end.x, y: end.y } : null;
}

export function cleanEdge(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null;
  const from = cleanEnd(raw.from), to = cleanEnd(raw.to);
  if (!from || !to) return null;
  const kind = ['curve', 'straight', 'elbow'].includes(raw.kind) ? raw.kind : 'curve';
  return { ...raw, from, to, kind, arrow: ['none', 'end', 'both'].includes(raw.arrow) ? raw.arrow : 'end', label: raw.label == null ? '' : String(raw.label) };
}

const CLEAN = { node: cleanNode, edge: cleanEdge };

function readPath(target, path) {
  let v = target;
  for (const key of path) { if (v == null) return null; v = v[key]; }
  return v === undefined ? null : v;
}
// 'data.a.b' 而原本連 a 都沒有：改記成 'data.a'，復原時才不會留下一個空的 a
function firstMissing(target, path) {
  for (let i = 1; i < path.length; i++) if (readPath(target, path.slice(0, i)) === null) return path.slice(0, i);
  return path;
}
// 沿路只複製碰到的那幾層，其他部分共用同一份：比對「有沒有變」只要看參考就好
function writePath(target, path, value) {
  const [key, ...rest] = path, copy = Array.isArray(target) ? target.slice() : { ...obj(target) };
  if (rest.length) copy[key] = writePath(copy[key], rest, value);
  else if (value === null || value === undefined) { if (Array.isArray(copy)) copy[key] = null; else delete copy[key]; }
  else copy[key] = value;
  return copy;
}

export function invert(patches) {
  const out = [];
  for (let i = patches.length - 1; i >= 0; i--) {
    const p = patches[i];
    if (p.op === 'add') out.push({ op: 'del', kind: p.kind, id: p.id, prev: p.value, at: p.at });
    else if (p.op === 'del') out.push({ op: 'add', kind: p.kind, id: p.id, value: p.prev, at: p.at });
    else out.push({ op: 'set', kind: p.kind, id: p.id, value: p.prev, prev: p.value });
  }
  return out;
}

const link = (map, key, id) => { const s = map.get(key); if (s) s.add(id); else map.set(key, new Set([id])); };
const unlink = (map, key, id) => { const s = map.get(key); if (s) { s.delete(id); if (!s.size) map.delete(key); } };
const NONE = new Set();

export class Model {
  // isContainer(node)：外框、泳道這種「底下可以放東西」的節點，永遠畫在最底層
  constructor(doc, { isContainer = () => false } = {}) {
    this.isContainer = isContainer;
    this.preview = null;           // 拖曳中的暫時位置：Map<id, 框>。放手前不動到真正的資料
    this.version = 0;
    this.raws = new WeakMap();     // 使用端給的原始物件 → 整理過的節點：同一個物件再給一次就沿用，不必重畫
    this.load(doc);
  }

  // 換一份文件；內容沒變的節點沿用原本的物件，回傳真的有變的節點 id
  reload(doc) {
    const old = this.nodes, view = this.view;
    this.load(doc, { node: this.nodes, edge: this.edges });
    this.view = this.view || view;
    const changed = [];
    for (const [id, n] of this.nodes) if (old.get(id) !== n) changed.push(id);
    return changed;
  }

  load(doc, before = null) {
    this.nodes = new Map(); this.edges = new Map(); this.seq = new Map(); this.nextSeq = 0;
    this.kids = new Map(); this.members = new Map(); this.links = new Map(); this.index = new SpatialIndex();
    this.view = doc?.view && Number.isFinite(doc.view.x) && Number.isFinite(doc.view.y) ? { x: doc.view.x, y: doc.view.y, zoom: num(doc.view.zoom, 1) } : null;
    this.problems = [];
    for (const raw of doc?.nodes || []) this.take('node', raw, before);
    for (const raw of doc?.edges || []) this.take('edge', raw, before);
    this.breakLoops();
    // 節點可能晚一點才同步進來：線先留著不畫，但要說得出來
    for (const e of this.edges.values()) if ([e.from, e.to].some((end) => end.node && !this.nodes.has(end.node))) this.problems.push({ kind: 'edge', id: e.id, why: '接的節點不存在，先不顯示' });
    this.touch();
  }

  take(kind, raw, before) {
    const old = raw?.id && before?.[kind].get(raw.id), known = raw && typeof raw === 'object' ? this.raws.get(raw) : null;
    let item = known && known === old ? old : CLEAN[kind](raw);
    if (item && old && item !== old && same(item, old)) item = old;
    if (item) this.raws.set(raw, item);
    if (!item) { this.problems.push({ kind, id: raw?.id ?? null, why: '缺少 id 或必要欄位' }); return; }
    if (this.map(kind).has(item.id)) { this.problems.push({ kind, id: item.id, why: 'id 重複，只保留第一個' }); return; }
    this.put(kind, item);
  }

  // 上層繞回自己（A 在 B 裡、B 又在 A 裡）會讓每個往上找的迴圈跑不完，載入時就切斷
  breakLoops() {
    for (const n of this.nodes.values()) {
      for (const key of ['parentId', 'groupId']) {
        const up = n[key];
        if (up && (!this.nodes.has(up) || this.climbs(up, n.id))) {
          this.problems.push({ kind: 'node', id: n.id, why: key === 'parentId' ? '上層容器不存在或繞回自己' : '群組不存在或繞回自己' });
          this.put('node', { ...this.nodes.get(n.id), [key]: null });
        }
      }
    }
  }
  climbs(from, target) {
    let queue = [from];
    for (let i = 0; queue.length && i < DEEP; i++) {
      if (queue.includes(target)) return true;
      queue = queue.flatMap((id) => { const n = this.nodes.get(id); return n ? [n.parentId, n.groupId].filter(Boolean) : []; });
    }
    return queue.length > 0;
  }

  map(kind) { return kind === 'edge' ? this.edges : this.nodes; }
  touch() { this.version++; this.cache = new Map(); }
  memo(key, make) { let v = this.cache.get(key); if (v === undefined) this.cache.set(key, (v = make())); return v; }

  put(kind, item, at) {
    const map = this.map(kind), old = map.get(item.id);
    if (kind === 'edge') { if (old) this.unhookEdge(old); for (const end of [item.from, item.to]) if (end.node) link(this.links, end.node, item.id); }
    else {
      if (old) this.unhookNode(old);
      if (item.parentId) link(this.kids, item.parentId, item.id);
      if (item.groupId) link(this.members, item.groupId, item.id);
      if (item.type !== 'group') this.index.set(item.id, aabb(item)); else this.index.delete(item.id);
    }
    if (!old) { this.seq.set(item.id, Number.isFinite(at) ? at : this.nextSeq); this.nextSeq = Math.max(this.nextSeq, (Number.isFinite(at) ? at : this.nextSeq) + 1); }
    map.set(item.id, item);
  }
  unhookEdge(e) { for (const end of [e.from, e.to]) if (end.node) unlink(this.links, end.node, e.id); }
  unhookNode(n) { if (n.parentId) unlink(this.kids, n.parentId, n.id); if (n.groupId) unlink(this.members, n.groupId, n.id); }

  drop(kind, id) {
    const item = this.map(kind).get(id);
    if (kind === 'edge') this.unhookEdge(item); else { this.unhookNode(item); this.index.delete(id); }
    this.map(kind).delete(id); this.seq.delete(id);
  }

  // 套用一批改動，回傳「真的發生的部分」（補好 prev）；對不到對象的會略過，不會丟例外
  apply(patches) {
    const done = [];
    for (const p of patches || []) {
      const kind = p.kind === 'edge' ? 'edge' : 'node', map = this.map(kind), old = map.get(p.id);
      if (p.op === 'add') {
        const item = CLEAN[kind]({ ...p.value, id: p.id });
        if (!item) continue;
        if (old) { const d = this.applySet(kind, p.id, old, item); if (d) done.push(d); continue; }
        this.put(kind, item, p.at);
        done.push({ op: 'add', kind, id: p.id, value: item, at: this.seq.get(p.id) });
      } else if (!old) continue;
      else if (p.op === 'del') { done.push({ op: 'del', kind, id: p.id, prev: old, at: this.seq.get(p.id) }); this.drop(kind, p.id); }
      else { const d = this.applySet(kind, p.id, old, p.value); if (d) done.push(d); }
    }
    if (done.length) this.touch();
    return done;
  }

  applySet(kind, id, old, value) {
    let next = old;
    for (const [key, v] of Object.entries(value || {})) if (key !== 'id') next = writePath(next, key.split('.'), v);
    next = CLEAN[kind](next);
    if (!next) return null;
    const val = {}, prev = {};
    for (const raw of Object.keys(value)) {
      if (raw === 'id') continue;
      const path = firstMissing(old, raw.split('.')), key = path.join('.'), a = readPath(old, path), b = readPath(next, path);
      if (!same(a, b)) { val[key] = b; prev[key] = a; }
    }
    if (!Object.keys(val).length) return null;
    this.put(kind, next);
    return { op: 'set', kind, id, value: val, prev };
  }

  // ——— 查詢 ———
  get(id) { return this.nodes.get(id) || null; }
  edge(id) { return this.edges.get(id) || null; }
  setPreview(map) { this.preview = map && map.size ? map : null; this.groupBoxes = null; }

  // 目前該畫在哪：拖曳中看暫時位置，群組由成員算出來
  box(id) {
    const live = this.preview?.get(id);
    if (live) return live;
    const n = this.nodes.get(id);
    if (!n) return null;
    if (n.type !== 'group' || !this.preview) return this.restBox(id);
    const cache = this.groupBoxes || (this.groupBoxes = new Map());
    if (!cache.has(id)) cache.set(id, this.groupBox(id) || n);
    return cache.get(id);
  }
  // 真正存著的位置，不管現在有沒有正在拖
  restBox(id) { const n = this.nodes.get(id); return n?.type === 'group' ? this.memo('gb:' + id, () => this.groupBox(id, (m) => this.nodes.get(m)) || n) : n || null; }
  groupBox(id, boxOf = (m) => this.box(m)) {
    const box = unionBoxes(this.expand([id]).map(boxOf).filter(Boolean));
    return box && { ...box, rot: 0 };
  }

  // 自己或任何一層上層有打開這個旗標（locked／hidden）
  flag(id, key) {
    return this.memo(key + ':' + id, () => {
      let n = this.nodes.get(id);
      for (let i = 0; n && i < DEEP; i++) { if (n[key]) return true; n = this.nodes.get(n.groupId || n.parentId); }
      return false;
    });
  }
  isHidden(id) { return this.flag(id, 'hidden'); }
  isLocked(id) { return this.flag(id, 'locked'); }

  childrenOf(id) { return this.kids.get(id) || NONE; }
  membersOf(id) { return this.members.get(id) || NONE; }
  edgesOf(id) { return this.links.get(id) || NONE; }

  // 真正的上層容器：群組裡的節點要沿著群組往外找
  parentOf(id) {
    let n = this.nodes.get(id);
    for (let i = 0; n && i < DEEP; i++) { if (n.parentId) return n.parentId; n = this.nodes.get(n.groupId); }
    return null;
  }

  // 點到成員時該選誰：一路往外到「目前進入的群組」為止
  unitOf(id, scope = null) {
    let n = this.nodes.get(id), unit = id;
    for (let i = 0; n?.groupId && n.groupId !== scope && i < DEEP; i++) { unit = n.groupId; n = this.nodes.get(unit); }
    return unit;
  }
  inGroup(id, groupId) {
    let n = this.nodes.get(id);
    for (let i = 0; n && i < DEEP; i++) { if (n.groupId === groupId) return true; n = this.nodes.get(n.groupId); }
    return false;
  }

  // 上層已經在名單裡的就不重複算（同時選了外框和裡面的便利貼，搬動時不能搬兩次）
  units(ids) {
    const set = new Set(ids);
    return [...set].filter((id) => {
      let n = this.nodes.get(id);
      if (!n) return false;
      for (let i = 0; n && i < DEEP; i++) { const up = n.groupId || n.parentId; if (!up) return true; if (set.has(up)) return false; n = this.nodes.get(up); }
      return true;
    });
  }

  // 展開成會一起動的節點（群組的成員、容器裡的東西，一路往裡）；groups:true 連群組節點本身也列出
  expand(ids, { groups = false } = {}) {
    const out = new Set(), seen = new Set(), walk = (id, depth) => {
      const n = this.nodes.get(id);
      if (!n || seen.has(id) || depth > DEEP) return;
      seen.add(id);
      if (n.type !== 'group' || groups) out.add(id);
      for (const m of this.membersOf(id)) walk(m, depth + 1);
      for (const k of this.childrenOf(id)) walk(k, depth + 1);
    };
    for (const id of ids) walk(id, 0);
    return [...out];
  }

  depth(id) { let d = 0, up = this.parentOf(id); while (up && d < DEEP) { d++; up = this.parentOf(up); } return d; }

  // 容器一律墊底，內層容器在外層上面；其他節點都在同一層
  layer(n) { return this.isContainer(n) ? this.depth(n.id) - DEEP * 2 : 0; }
  // 由下往上的疊放順序（不含群組）
  ordered() {
    return this.memo('ordered', () => {
      const list = [];
      for (const n of this.nodes.values()) if (n.type !== 'group') list.push([this.layer(n), n.z, this.seq.get(n.id), n]);
      return list.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map((r) => r[3]);
    });
  }
  ranks() { return this.memo('ranks', () => new Map(this.ordered().map((n, i) => [n.id, i + 1]))); }
  topZ() { return this.memo('topZ', () => { let z = 0; for (const n of this.nodes.values()) if (n.z > z) z = n.z; return z; }); }

  // 群組的外框跟著成員走；剩不到兩個成員就解散。回傳要補進同一次操作的 patches
  settleGroups(changed) {
    const extra = [], dirty = new Set();
    for (const p of changed) {
      if (p.kind !== 'node') continue;
      for (const g of [p.prev?.groupId, p.value?.groupId, this.nodes.get(p.id)?.groupId, this.nodes.get(p.id)?.type === 'group' ? p.id : null]) if (g) dirty.add(g);
    }
    const queue = [...dirty];
    for (let i = 0; i < queue.length && i < 5000; i++) {
      const g = this.nodes.get(queue[i]);
      if (!g || g.type !== 'group') continue;
      if (g.groupId) queue.push(g.groupId);
      const members = [...this.membersOf(g.id)];
      const patches = members.length < 2
        ? [...members.map((id) => ({ op: 'set', kind: 'node', id, value: { groupId: g.groupId, parentId: g.parentId } })), { op: 'del', kind: 'node', id: g.id }]
        : [{ op: 'set', kind: 'node', id: g.id, value: this.groupBox(g.id, (m) => this.nodes.get(m)) || {} }];
      extra.push(...this.apply(patches));
    }
    return extra;
  }

  toDoc() {
    const bySeq = (a, b) => this.seq.get(a.id) - this.seq.get(b.id);
    return {
      nodes: [...this.nodes.values()].sort((a, b) => a.z - b.z || bySeq(a, b)),
      edges: [...this.edges.values()].sort(bySeq),
      view: this.view ? { ...this.view } : { x: 0, y: 0, zoom: 1 }
    };
  }
}

function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return Number.isNaN(a) && Number.isNaN(b);
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
}

// 給使用端：把 patches 套到自己存的那份文件上，回傳新文件，原本那份不動
export function applyPatches(doc, patches) {
  const model = new Model(doc);
  model.apply(patches);
  return model.toDoc();
}

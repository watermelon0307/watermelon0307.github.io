// 一筆改動長什麼樣子、怎麼疊上去。純函式：同樣的底稿加上同樣的一串改動，每台裝置算出來都一樣，所以不必互相覆蓋。
//   change = { id, kind, u（改的時間）, v（第幾次改）, set:{ 欄位:新的 }, was:{ 欄位:原本的 }, gone:[拿掉的欄位], new?, kill?（永久刪除） }
//            d（哪台裝置）n（第幾個變更檔）at（先後）i（檔案裡第幾筆）k（寫的時候看過別台到第幾個） 由 engine 補上
//   row    = { id, b（底稿的樣子）, c:[底稿之後的改動], s（現在的樣子，null＝已永久刪除）, dk（底稿裡是誰刪的）, ek（底稿裡最後一次是誰改的） }
import { canonical } from '../text/diff.mjs';
import { merge3 } from '../text/merge.mjs';

// 記錄用的欄位：不算改動，取比較新的
const NOISE = new Set(['updatedAt', 'version', 'rev', 'syncStatus', 'lastRun', 'nextRun', 'lastOpenedAt']);
const isNoise = (k, v) => NOISE.has(k) && !(k === 'version' && typeof v === 'string');           // 流程的 version 是給人看的 '1.0.0'
// 位置、順序、收合：兩邊都動過就用後來的，不值得打斷人
const MINOR = new Set(['x', 'y', 'w', 'h', 'r', 'z', 'rot', 'order', 'view', 'zoom', 'folded', 'open', 'collapsed', 'widths', 'excerpt']);
const COUNTER = /^(?:logs\.|spentMinutes$)/;                                       // 次數與分鐘：取多的那一邊
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const same = (a, b) => a === b || (a == null && b == null) || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && canonical(a) === canonical(b));
const later = (a, b) => (a == null ? b : b == null ? a : a >= b ? a : b);

/** 前後哪些欄位不一樣 → { set, was, gone } 或 null */
export function diff(before, after) {
  const set = {}, was = {}, gone = [];
  for (const k of Object.keys(after)) if (!isNoise(k, after[k]) && !same(before[k], after[k])) { set[k] = after[k]; if (before[k] !== undefined) was[k] = before[k]; }
  for (const k of Object.keys(before)) if (!(k in after) && !isNoise(k, before[k]) && before[k] != null) { gone.push(k); was[k] = before[k]; }
  return Object.keys(set).length || gone.length ? { set, was, ...(gone.length ? { gone } : {}) } : null;
}
/** 內容的指紋（不含記錄用的欄位），比對兩份底稿一不一樣用 */
export const contentOf = (o) => canonical(Object.fromEntries(Object.entries(o).filter(([k, v]) => !isNoise(k, v) && v != null)));

// ── 三方合併：was 是共同的上一版，a 是先寫的，b 是後寫的 ──
const isBlocks = (v) => v.every((x) => plain(x) && typeof x.type === 'string' && ('content' in x || /^b_/.test(x.id || '')));
const hasIds = (v) => v.every((x) => plain(x) && typeof x.id === 'string');
const isProse = (list) => list.some((s) => typeof s === 'string' && /[\s\u3040-\u9fff\uff00-\uffef]/.test(s));   // 日期、代號、網址不能逐字拼
export function mergeValue(was, a, b, path, clash) {
  if (same(a, b) || same(was, b)) return a;
  if (same(was, a)) return b;
  const key = path.split('.').pop();
  if (MINOR.has(key) && !path.startsWith('props.')) return b;
  if (COUNTER.test(path) && typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (typeof a === 'string' && typeof b === 'string' && isProse([was, a, b])) return byText(typeof was === 'string' ? was : '', a, b, path, clash);
  if (Array.isArray(a) && Array.isArray(b)) {
    const base = Array.isArray(was) ? was : [], all = [...base, ...a, ...b];
    if (all.length && isBlocks(all)) return byText(base, a, b, path, clash);
    if (all.length && hasIds(all)) return byId(base, a, b, path, clash);
    return merge3(base, a, b).result;                                              // 標籤這類：兩邊加的都加，任一邊刪的就刪
  }
  if (plain(a) && plain(b)) return byKey(plain(was) ? was : {}, a, b, path, clash);
  clash.push({ path, was, a, b });
  return b;
}
// 文字與筆記區塊：合得起來就合；同一處兩邊都改，兩份都會留在內容裡，另外記一筆讓人決定
function byText(was, a, b, path, clash) { const m = merge3(was, b, a, { prefer: 'both' }); if (m.conflicts.length) clash.push({ path, was, a, b, both: true }); return m.result; }
function byKey(was, a, b, path, clash) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!(k in a) && k in was && same(was[k], b[k])) continue;
    if (!(k in b) && k in was && same(was[k], a[k])) continue;
    out[k] = !(k in a) ? b[k] : !(k in b) ? a[k] : mergeValue(was[k], a[k], b[k], path ? `${path}.${k}` : k, clash);
  }
  return out;
}
// 有編號的清單（畫布的節點、看板的欄）：一個一個比，一邊改、一邊刪的留著
function byId(was, a, b, path, clash) {
  const map = (l) => new Map(l.map((x) => [x.id, x])), W = map(was), A = map(a), B = map(b), out = [];
  const keep = (x, other) => !W.has(x.id) || !same(W.get(x.id), x) || other.has(x.id);
  for (const x of a) if (B.has(x.id)) out.push(byKey(W.get(x.id) || {}, x, B.get(x.id), `${path}.#${x.id}`, clash)); else if (keep(x, B)) out.push(x);
  b.forEach((x, i) => { if (A.has(x.id) || !keep(x, A)) return; let k = 0; for (let j = i - 1; j >= 0 && !k; j--) k = out.findIndex((o) => o.id === b[j].id) + 1; out.splice(k, 0, x); });
  return out;
}
/** 整個物件三方合併。沒有共同的上一版時 was 給 null：不一樣的欄位都算兩邊各改了 */
export function mergeObject(was, a, b, clash = []) {
  const out = byKey(was || {}, strip(a), strip(b), '', clash);
  if (a.createdAt && b.createdAt) { out.createdAt = a.createdAt < b.createdAt ? a.createdAt : b.createdAt; drop(clash, 'createdAt'); }
  drop(clash, 'source');
  if (!a.deletedAt !== !b.deletedAt && !was?.deletedAt) {                              // 一邊刪、一邊還在改：留著，記下來讓人再決定一次
    const live = a.deletedAt ? b : a, d = was && diff(was, live);
    if (!was || (d && (d.gone || Object.keys(d.set).some((k) => k !== 'deletedAt')))) { out.deletedAt = null; if (was) clash.push({ path: 'deletedAt', was: null, a: a.deletedAt || null, b: b.deletedAt || null }); }
  }
  return { ...pickNoise(a, b), ...out };
}
const drop = (list, path) => { const i = list.findIndex((c) => c.path === path); if (i >= 0) list.splice(i, 1); };
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => !isNoise(k, v)));
const pickNoise = (a, b) => { const out = {}; for (const k of NOISE) if (isNoise(k, a[k] ?? b[k]) && (a[k] ?? b[k]) !== undefined) out[k] = later(a[k], b[k]); return out; };

// ── 照順序疊出現在的樣子 ──
export const order = (a, b) => a.at - b.at || (a.d < b.d ? -1 : a.d > b.d ? 1 : 0) || a.n - b.n || a.i - b.i;
// 寫 c 的時候，有沒有看過 m 這筆改動
const knew = (c, m) => (c.d === m.d ? c.n > m.n || (c.n === m.n && c.i > m.i) : (c.k?.[m.d] || 0) >= m.n);
const matters = (c) => c.new || Object.keys(c.set || {}).some((k) => k !== 'deletedAt') || c.gone?.length > 0;
/** row → { s, clashes:[{ path, was, a, b, from, to }], lost }。lost＝有人改了已經永久刪除的東西，但原本的內容已經不在底稿裡 */
export function fold(row) {
  const clashes = [], by = {}, edits = row.ek ? [row.ek] : [];
  const inBase = (c) => (row.ek && row.ek.d !== c.d ? { ...row.ek, u: row.b?.updatedAt } : null);   // 已經合進底稿的，只記得最後是誰改的
  let s = row.b ? { ...row.b } : null, dead = row.dk || null, last = null, lost = false;
  for (const c of row.c) {
    const found = [];
    if (c.kill) {
      const unseen = edits.find((m) => !knew(c, m));
      if (unseen && s && s.kind !== 'conflict') { clashes.push({ path: 'deletedAt', was: null, a: null, b: c.u || null, from: unseen, to: c }); continue; }
      last = s || last; s = null; dead = c; lost = false; continue;
    }
    if (!s && !c.new) {                                                              // 改到已經永久刪除的：知道已經刪了就不管，不知道就救回來
      if (row.kind === 'conflict' || (dead && knew(c, dead))) continue;
      if (!last) { lost = true; continue; }
      s = { ...last }; clashes.push({ path: 'deletedAt', was: null, a: dead?.u || null, b: null, from: dead, to: c }); dead = null;
    }
    if (!s) { if (row.kind === 'conflict' && dead) continue; s = { ...c.set }; dead = c.set.deletedAt ? c : null; lost = false; for (const k of Object.keys(s)) by[k] = c; }
    else {
      for (const [k, v] of Object.entries(c.set || {})) { if (k === 'deletedAt') continue; const before = s[k]; if (c.new && (k === 'createdAt' || k === 'source')) continue; s[k] = mergeValue(c.was?.[k], before, v, k, found); if (!same(s[k], before)) { if (!found.length || found.at(-1).path.split('.')[0] !== k) by[k] = c; } }
      for (const k of c.gone || []) if (same(s[k], c.was?.[k])) delete s[k];
      for (const f of found) clashes.push({ ...f, from: by[f.path.split('.')[0]] || inBase(c), to: c });
      for (const f of found) by[f.path.split('.')[0]] = c;
      dead = trash(s, c, { edits, dead, clashes });
    }
    s.updatedAt = later(s.updatedAt, c.u); if (typeof s.version !== 'string') s.version = Math.max(s.version || 1, c.v || 1);
    if (matters(c)) edits.push(c);
  }
  const mark = (c) => c && { d: c.d, n: c.n, i: c.i, at: c.at };
  return { s, clashes, lost, dk: s && !s.deletedAt ? null : mark(dead), ek: mark(edits.at(-1)) };
}
// 丟進垃圾桶碰到另一台的修改：留著修改，並記下來讓人再決定一次
function trash(s, c, { edits, dead, clashes }) {
  if (c.set && 'deletedAt' in c.set && !(c.new && !c.set.deletedAt)) {
    const at = c.set.deletedAt || null, unseen = at && edits.find((m) => !knew(c, m));
    if (unseen) { clashes.push({ path: 'deletedAt', was: null, a: null, b: at, from: unseen, to: c }); return dead; }
    s.deletedAt = at; return at ? c : null;
  }
  if (s.deletedAt && dead && matters(c) && !knew(c, dead)) { clashes.push({ path: 'deletedAt', was: null, a: s.deletedAt, b: null, from: dead, to: c }); s.deletedAt = null; return null; }
  return dead;
}

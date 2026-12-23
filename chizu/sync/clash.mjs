// 兩邊改到同一處時，照使用者選的收尾。每一處衝突是一筆 kind:'conflict' 的物件，同一個東西的放在一起處理。
//   groups() → [{ id, o（現在的樣子，可能已經沒有）, title, kind, items:[衝突], names:[先改的裝置, 後改的裝置], at }]
//   settle(id, { 衝突id: 'a'|'b'|'both'|值 }) → 復原用的編號　　keepBoth(id) → 另外多一份放「先改的」
import { store } from '../core/store.mjs';
import { titleOf } from '../core/registry.mjs';
import { blockId } from '../core/id.mjs';
import { nowISO } from '../core/time.mjs';
import { merge3 } from '../text/merge.mjs';
import { same } from './delta.mjs';

export function groups() {
  const by = new Map(); for (const c of store.all('conflict')) (by.get(c.objectId) || by.set(c.objectId, []).get(c.objectId)).push(c);
  return [...by].map(([id, items]) => { const o = store.get(id); return { id, o: o || null, title: (o && titleOf(o)) || items[0].title || '未命名', kind: items[0].objectKind, items: items.sort((x, y) => (x.path < y.path ? -1 : 1)), names: ['a', 'b'].map((s) => items.map((c) => c[s]?.device).find(Boolean) || (s === 'a' ? '其中一台' : '另一台')), at: items.map((c) => c.updatedAt).sort().at(-1) }; }).sort((x, y) => (x.at < y.at ? 1 : -1));
}
export const groupOf = (id) => groups().find((g) => g.id === id) || null;

// ── 找到那一欄 ──  欄位名稱裡可能有「.」，所以每一層都先找現成最長的名字；有編號的清單寫成 #編號
function trail(o, path) {
  const out = []; let at = o, rest = path;
  while (rest) {
    if (Array.isArray(at) && rest[0] === '#') { const hit = at.filter((x) => x?.id && (rest === '#' + x.id || rest.startsWith(`#${x.id}.`))).sort((x, y) => y.id.length - x.id.length)[0]; if (!hit) return null; out.push(at.indexOf(hit)); at = hit; rest = rest.slice(hit.id.length + 2); continue; }
    const key = Object.keys(at || {}).filter((k) => rest === k || rest.startsWith(k + '.')).sort((x, y) => y.length - x.length)[0] ?? (rest.includes('.') ? rest.slice(0, rest.indexOf('.')) : rest); out.push(key); at = at?.[key]; rest = rest.slice(key.length + 1);
  }
  return out;
}
export function readAt(o, path) { const t = trail(o, path); return t ? t.reduce((x, k) => x?.[k], o) : undefined; }
function writeAt(o, path, value) { const t = trail(o, path); if (!t) return o; const put = (x, i) => { if (i === t.length) return value; const next = Array.isArray(x) ? [...x] : { ...(x || {}) }; next[t[i]] = put(x?.[t[i]], i + 1); return next; }; return put(o, 0); }

// ── 每一種選法是什麼內容 ──
const none = (v) => (Array.isArray(v) ? [] : typeof v === 'string' ? '' : null), melt = (c, prefer) => merge3(c.was ?? none(c.b.value ?? c.a.value), c.b.value, c.a.value, { prefer });
/** 那一欄變成 a、b 或兩段都留。文字只有撞在一起的那幾段照選的，兩邊各自改的別處都留著 */
export const valueOf = (c, side) => (!c.both ? c[side === 'a' ? 'a' : 'b'].value : melt(c, side === 'a' ? 'b' : side === 'b' ? 'a' : 'both').result);
/** 撞在一起的那幾段 → [{ a, b }]，給畫面並排用 */
export const hunksOf = (c) => (c.both ? melt(c, 'both').conflicts.map((x) => ({ a: x.b, b: x.a })) : [{ a: c.a.value, b: c.b.value }]);
/** 現在內容是哪一邊的：進來時先選好這一個 */
export function sideNow(c, o) { if (c.path === 'deletedAt') return 'b'; if (c.both) return 'both'; const now = o && readAt(o, c.path); return same(now ?? null, c.a.value ?? null) ? 'a' : 'b'; }

function choose(o, c, side) {
  const now = readAt(o, c.path), want = valueOf(c, side); if (!c.both) return writeAt(o, c.path, want);
  const was = valueOf(c, 'both'); return writeAt(o, c.path, same(now, was) ? want : merge3(was, now, want, { prefer: 'both' }).result);       // 之後又改過：只換撞在一起的那幾段
}
const top = (before, after) => Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !same(before[k], after[k])).map((k) => [k, after[k] ?? null]));
/** 處理完：內容照選的改，衝突收掉。整件事一步，可以復原 */
export function settle(id, picks = {}) {
  const g = groupOf(id); if (!g) return null;
  store.tx('決定衝突', () => {
    const o = store.peek(id); if (o) { let next = o; for (const c of g.items) { const side = picks[c.id] || sideNow(c, o); if (c.path === 'deletedAt') { if (side === 'a') next = { ...next, deletedAt: nowISO() }; } else next = choose(next, c, side); } const patch = top(o, next); if (Object.keys(patch).length) store.update(id, patch); }
    store.remove(g.items.map((c) => c.id));
  });
  return store.lastTx;
}
/** 兩份都留：原本的那份用後改的，另外多一份放先改的 */
export function keepBoth(id) {
  const g = groupOf(id), o = store.peek(id); if (!g || !o) return null; let copy = null; const items = g.items.filter((c) => c.path !== 'deletedAt');
  store.tx('兩份都留', () => {
    let a = o, b = o; for (const c of items) { a = choose(a, c, 'a'); b = choose(b, c, 'b'); } const { id: _, createdAt, updatedAt, version, rev, order, ...rest } = a, twin = typeof version === 'string' ? { ...rest, version } : rest;
    if (Array.isArray(twin.blocks)) twin.blocks = twin.blocks.map((x) => ({ ...x, id: blockId() })); if (twin.vault) twin.vault = undefined; if (twin.uid) twin.uid = undefined;
    copy = store.create(o.kind, { ...twin, title: `${titleOf(a) || '未命名'}（${g.names[0]}）` }); const patch = top(o, b); if (Object.keys(patch).length) store.update(id, patch); store.remove(g.items.map((c) => c.id));
  });
  return { copy, undo: store.lastTx };
}

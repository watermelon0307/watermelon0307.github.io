// 應用中心怎麼排：分類、順序、資料夾。存在設定 apps.tree，沒動過就用 START。
//   [{ id, name, items:[ 入口編號 | { id:'f:…', name, items:[入口編號…] } ] }]
// 只記「擺在哪」；功能本身、名稱與圖示都從 core/entries.mjs 來，關掉或還沒做好的留著位置，打開就回到原處。
import { modules, regSig } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { entry, entries, hubOf } from '../../core/entries.mjs';

const START = [
  { id: 'daily', name: '常用工具', items: ['tasks', 'calendar', 'notes', 'projects', 'inbox', 'sticky', 'board', 'database'] },
  { id: 'life', name: '生活與健康', items: ['health', 'journal', 'habits', 'focus', 'ledger', 'memo', 'goals', 'eat', 'pets', 'mascot'] },
  { id: 'smart', name: '智能工具', items: ['h:ai', 'flow', 'genesis', 'h:shop'] },
  { id: 'system', name: '系統工具', items: ['h:look', 'h:data', 'dev', 'settings', 'spaces'] }
];
const SKIP = new Set(['today', 'me', 'apps']), HOME = { life: 'life', ai: 'smart', system: 'system' };
export const VIEWS = [{ v: 'icon', label: '圖示', icon: 'grip' }, { v: 'list', label: '清單', icon: 'list' }, { v: 'card', label: '卡片', icon: 'layout-grid' }];
export const viewNow = () => settings.get('apps.view', 'icon');
export const setView = (v) => settings.set('apps.view', v === 'icon' ? undefined : v);

export const isFolder = (x) => typeof x === 'object' && x !== null;
const flat = (t) => t.flatMap((s) => s.items.flatMap((x) => (isFolder(x) ? x.items : [x])));
// 新做好的功能還沒有位置：放到它那一類的最後面。同一組已經有代表的（例如時光機在「資料管理」裡）不重複放
function whole() {
  regSig.value; const t = structuredClone(settings.get('apps.tree') || START), has = new Set(flat(t)), mates = (id) => { const h = hubOf(id); return h ? [h.id, ...h.parts.map(([p]) => p)] : []; };
  for (const e of entries()) { if (e.hub || SKIP.has(e.id) || has.has(e.id) || mates(e.id).some((x) => has.has(x))) continue; const g = modules.get(e.module)?.group, s = t.find((x) => x.id === (HOME[g] || 'daily')) || t[0]; s.items.push(e.id); has.add(e.id); }
  return t;
}
/** 畫面用：把編號換成入口；空的資料夾和還沒做好的不出現 */
export function appTree(pending) {
  const place = x => {
    if (isFolder(x)) {
      const apps = x.items.map(entry).filter(Boolean);
      if (apps.length) return { id: x.id, name: x.name, folder: true, apps };
      if (pending && x.items.some(pending)) return { id: x.id, pending: true };
    } else return entry(x) || (pending?.(x) && { id: x, pending: true });
  };
  return whole().map(s => ({ ...s, items: s.items.map(place).filter(Boolean) }));
}

const edit = (fn) => { const was = settings.peek('apps.tree'), t = whole(); fn(t); for (const s of t) s.items = s.items.filter((x) => !isFolder(x) || x.items.length); settings.set('apps.tree', t); return () => settings.set('apps.tree', was); };   // 回傳復原
const idOf = (x) => (isFolder(x) ? x.id : x);
function find(t, id) { for (const s of t) for (let i = 0; i < s.items.length; i++) { const x = s.items[i]; if (idOf(x) === id) return { list: s.items, i, x }; if (isFolder(x)) { const k = x.items.indexOf(id); if (k >= 0) return { list: x.items, i: k, x: id, folder: x }; } } return null; }
const take = (t, id) => { const at = find(t, id); if (at) at.list.splice(at.i, 1); return at?.x ?? id; };
/** 移到某一類；before：放在誰前面，不給就放最後 */
export const moveApp = (id, sec, before) => edit((t) => { const x = take(t, id), s = t.find((y) => y.id === sec) || t[0], i = before ? s.items.findIndex((y) => idOf(y) === before) : -1; if (i < 0) s.items.push(x); else s.items.splice(i, 0, x); });
/** 前後挪一格（鍵盤與選單用） */
export const nudgeApp = (id, by) => edit((t) => { const s = t.find((y) => y.items.some((x) => idOf(x) === id)); if (!s) return; const seen = s.items.filter((x) => isFolder(x) || entry(x)), k = seen.findIndex((x) => idOf(x) === id), to = seen[k + by]; if (!to) return; const x = take(t, id), j = s.items.indexOf(to); s.items.splice(by > 0 ? j + 1 : j, 0, x); });
/** 疊到另一個上面：對方是資料夾就放進去，不是就合成一個新的。回傳 { id, undo } */
export function stackApp(id, on) {
  let out = null; const undo = edit((t) => { const a = find(t, on); if (!a || isFolder(find(t, id)?.x)) return; if (isFolder(a.x)) { take(t, id); a.x.items.push(id); out = a.x.id; return; } const x = take(t, id), b = find(t, on), f = { id: 'f:' + shortId(6), name: guess(on, x), items: [on, x] }; b.list.splice(b.i, 1, f); out = f.id; });
  return { id: out, undo };
}
const guess = (a, b) => { const s = whole().find((x) => x.items.some((y) => idOf(y) === a)), h = hubOf(a); return h && h === hubOf(b) ? h.name : s?.name || '資料夾'; };
export function newFolder(name, ids, sec) { const id = 'f:' + shortId(6); const undo = edit((t) => { const s = t.find((y) => y.id === sec) || t.find((y) => y.items.some((x) => idOf(x) === ids[0])) || t[0], i = Math.max(0, s.items.findIndex((x) => idOf(x) === ids[0])); ids.forEach((x) => take(t, x)); s.items.splice(i, 0, { id, name: name.trim().slice(0, 12) || '資料夾', items: ids }); }); return { id, undo }; }
export const folders = () => appTree().flatMap((s) => s.items.filter((x) => x.folder));
export const nameFolder = (id, name) => edit((t) => { const f = find(t, id); if (f && name.trim()) f.x.name = name.trim().slice(0, 12); });
export const openUp = (id) => edit((t) => { const f = find(t, id); if (f) f.list.splice(f.i, 1, ...f.x.items); });      // 拆開資料夾
export const takeOut = (id) => edit((t) => { const at = find(t, id); if (!at?.folder) return; at.list.splice(at.i, 1); const f = find(t, at.folder.id); f.list.splice(f.i + 1, 0, id); });
export const inFolder = (id) => !!find(whole(), id)?.folder;
export const secOf = (id) => whole().find((s) => s.items.some((x) => idOf(x) === id || (isFolder(x) && x.items.includes(id))))?.id;
export const addSec = (name) => edit((t) => { t.push({ id: 's' + shortId(6), name: name.trim().slice(0, 12), items: [] }); });
export const nameSec = (id, name) => edit((t) => { const s = t.find((x) => x.id === id); if (s && name.trim()) s.name = name.trim().slice(0, 12); });
export const moveSec = (id, by) => edit((t) => { const i = t.findIndex((x) => x.id === id), [s] = t.splice(i, 1); t.splice(Math.max(0, i + by), 0, s); });
export const dropSec = (id) => edit((t) => { if (t.length < 2) return; const i = t.findIndex((x) => x.id === id), [s] = t.splice(i, 1); t[Math.max(0, i - 1)].items.push(...s.items); });
export const resetApps = () => { const was = ['apps.tree', 'apps.icon', 'apps.view'].map((k) => [k, settings.peek(k)]); for (const [k] of was) settings.set(k, undefined); return () => { for (const [k, v] of was) settings.set(k, v); }; };
export const isMoved = () => settings.get('apps.tree') !== undefined || settings.get('apps.icon') !== undefined;

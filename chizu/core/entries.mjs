// 入口：側欄、底欄、應用中心、搜尋擺的都是「入口」。合併的是入口，功能一個都沒有少，每一個仍然可以單獨釘。
//   模組 id　　　tasks、notes…
//   PARTS　　　　模組裡的某一頁：goals（目標）、look（外觀設定）、stitch（長圖拼接）
//   h:…　　　　 合併起來的一組（HUBS），打開時回到上次待的那一個
//   o:物件編號　 使用者釘的一篇筆記、一個專案
import { modules, isOn, regSig, iconOf, titleOf, routeOf } from './registry.mjs';
import { settings } from './settings.mjs';
import { store } from './store.mjs';
import { link } from './router.mjs';
import { shortId } from './id.mjs';

export const PARTS = {
  stitch: { module: 'scan', name: '長圖拼接', icon: 'rows-2', tint: 'cheese', href: '#/scan?tool=stitch', desc: '拼接截圖、照片與滾動錄影', words: 'Long Stitch 拼圖 拼接 長截圖 聊天截圖 影像工具 滾動錄影 长图拼接 长截图 聊天截图' },
  goals: { module: 'planner', name: '目標', icon: 'goal', tint: 'matcha', href: '#/planner/goals', desc: '全部目標與進度', words: 'OKR 進度' },
  look: { module: 'settings', name: '外觀設定', icon: 'swatch-book', tint: 'cheese', href: '#/settings/look', desc: '主題、字體、背景、動畫', words: '個人化 深色 字型' }
};
// parts：[入口, 在同一頁切換時的短名]
export const HUBS = [
  { id: 'h:do', name: '任務與目標', icon: 'list-checks', tint: 'matcha', desc: '待辦、計畫、目標', parts: [['tasks', '待辦'], ['planner', '計畫'], ['goals', '目標']] },
  { id: 'h:know', name: '知識庫', icon: 'library', tint: 'taro', desc: '筆記、資料庫、參考板', parts: [['notes', '筆記'], ['database', '資料庫'], ['board', '參考板'], ['brain', '知識問答']] },
  { id: 'h:self', name: '自律空間', icon: 'sprout', tint: 'matcha', desc: '習慣島、專注', parts: [['habits', '習慣島'], ['focus', '專注']] },
  { id: 'h:ai', name: '芝芝助手', icon: 'cat', tint: 'cheese', desc: '對話、AI 中心', parts: [['chat', '對話'], ['agents', 'AI 中心']] },
  { id: 'h:auto', name: '自動化工作室', icon: 'workflow', tint: 'sea', desc: '自動化、開發者中心', parts: [['flow', '自動化'], ['dev', '開發者中心']] },
  { id: 'h:look', name: '個人化', icon: 'palette', tint: 'strawberry', desc: '主題工坊、外觀設定', parts: [['themes', '主題工坊'], ['look', '外觀設定']] },
  { id: 'h:shop', name: '應用商店', icon: 'store', tint: 'caramel', desc: '擴充商店、模板工廠', parts: [['store', '擴充商店'], ['templates', '模板工廠']] },
  { id: 'h:data', name: '資料管理', icon: 'hard-drive', tint: 'cocoa', desc: '同步與備份、時光機、垃圾桶', parts: [['sync', '同步與備份'], ['history', '時光機'], ['trash', '垃圾桶']] }
];
const HUB = new Map(HUBS.map((h) => [h.id, h])), OF = new Map(HUBS.flatMap((h) => h.parts.map(([p]) => [p, h])));
export const hubOf = (part) => OF.get(part) || null;

// { id, name, short, icon, tint, href, desc, words, module?, hub?, object? }；沒有、關掉、還沒做好的回傳 null
export function entry(id) {
  if (!id) return null; let e = null;
  if (id.startsWith('o:')) { const o = store.get(id.slice(2)), href = o && !o.deletedAt && routeOf(o); if (href) e = { name: titleOf(o), icon: iconOf(o), href, object: o, ...(o.kind === 'capp' && { tint: o.color, desc: o.note }) }; }
  else if (HUB.has(id)) { const h = HUB.get(id), l = h.parts.map(([p]) => entry(p)).filter(Boolean), last = settings.get('hub.last', {})[id]; if (l.length) e = { name: h.name, icon: h.icon, tint: h.tint, desc: h.desc, href: (l.find((p) => p.id === last) || l[0]).href, hub: h, parts: l }; }
  else if (PARTS[id]) { if (isOn(PARTS[id].module)) e = PARTS[id]; }
  else { const m = modules.get(id); if (m && isOn(id)) e = { name: m.name, short: m.short, icon: m.icon, tint: m.tint, href: link(id), desc: m.desc, words: [m.en, m.keywords].filter(Boolean).join(' '), module: id }; }
  if (!e) return null; const own = settings.get('apps.icon', {})[id];
  return { ...e, id, short: e.short || e.name, icon: own?.icon || e.icon, tint: own?.tint || e.tint };
}
// 所有可以放的入口：合併的在前，接著是每一個功能，最後是自己做的應用
export const entries = () => { regSig.value; return [...HUBS.map((h) => h.id), ...modules.keys(), ...Object.keys(PARTS), ...store.all('capp').map((o) => 'o:' + o.id)].map(entry).filter(Boolean); };
export const hitEntry = (e, q) => !q || [e.name, e.short, e.desc, e.words].some((t) => t && t.toLowerCase().includes(q));

// 現在這一頁屬於哪一組：{ hub, part }。筆記翻到資料夾、模板之類的子頁時不算在最上面
export function hubAt(r) {
  const part = r.id === 'planner' && r.path[0] === 'goals' ? 'goals' : r.id === 'settings' ? (['look', 'style'].includes(r.path[0]) ? 'look' : '') : r.id, hub = hubOf(part);
  return !hub || (part === 'notes' && r.path.length) ? null : { hub, part };
}
export function noteHub(r) { const at = hubAt(r); if (at && settings.peek('hub.last', {})[at.hub.id] !== at.part) settings.set('hub.last', (v = {}) => ({ ...v, [at.hub.id]: at.part })); }
export const isAt = (e, r) => {
  if (r.id === 'scan' && e.module === 'scan') return e.id === (r.query?.tool === 'stitch' ? 'stitch' : 'scan');
  const at = hubAt(r);
  return e.hub ? at?.hub === e.hub : e.object ? r.path.includes(e.object.id) : at ? at.part === e.id : r.id === e.id;
};

// ---------- 側欄 ----------
// 一段一段的：[{ id, name, items:[入口…] }]。第一段沒有名字。還沒做好或關掉的入口留在清單裡，打開時就回到原本的位置
const START = [
  { id: 'main', name: '', items: ['today', 'inbox', 'tasks', 'calendar', 'notes', 'projects'] },
  { id: 'life', name: '生活空間', items: ['health', 'journal', 'habits', 'focus', 'planner', 'ledger'] },
  { id: 'studio', name: '芝芝工作室', items: ['chat', 'flow', 'apps'] }
];
const seed = () => { const old = settings.get('nav.pins'); if (!old) return START; const rest = (s) => ({ ...s, items: s.items.filter((i) => !old.includes(i)) }); return [{ ...START[0], items: old }, rest(START[1]), rest(START[2])]; };   // 之前自己釘的照舊放在最上面
export const navTree = () => settings.get('nav.tree') || seed();
const edit = (fn) => settings.set('nav.tree', () => { const t = structuredClone(navTree()); return fn(t) || t; });
export const navItems = (s) => { regSig.value; return s.items.map(entry).filter(Boolean); };
export const inNav = (id) => navTree().some((s) => s.items.includes(id));
const pull = (t, id) => { for (const s of t) s.items = s.items.filter((x) => x !== id); };
export const pinNav = (id, to) => edit((t) => { pull(t, id); const home = START.find((s) => s.items.includes(id))?.id, s = t.find((x) => x.id === to) || t.find((x) => x.id === home) || t[0]; s.items.push(id); });
export const dropNav = (id) => edit((t) => pull(t, id));
export const toggleNav = (id) => (inNav(id) ? dropNav(id) : pinNav(id));
// index：放到看得到的第幾個（不算自己）
export const moveNav = (id, to, index) => edit((t) => { const s = t.find((x) => x.id === to); if (!s) return; const seen = navItems(s).map((e) => e.id).filter((x) => x !== id), before = seen[index]; pull(t, id); const at = before ? s.items.indexOf(before) : -1; if (at < 0) s.items.push(id); else s.items.splice(at, 0, id); });
export function addSection(name) { const id = 's' + shortId(6); edit((t) => { t.push({ id, name: name.trim().slice(0, 12), items: [] }); }); return id; }
export const nameSection = (id, name) => edit((t) => { const s = t.find((x) => x.id === id); if (s) s.name = name.trim().slice(0, 12); });
export const moveSection = (id, index) => edit((t) => { const i = t.findIndex((x) => x.id === id); if (i < 0) return; const [s] = t.splice(i, 1); t.splice(Math.max(0, Math.min(t.length, index)), 0, s); });
// 分類拿掉，裡面的功能併到上一段
export const dropSection = (id) => edit((t) => { const i = t.findIndex((x) => x.id === id); if (t.length < 2 || i < 0) return; const [s] = t.splice(i, 1); t[Math.max(0, i - 1)].items.push(...s.items); });
export const resetNav = () => { const old = [settings.peek('nav.tree'), settings.peek('nav.pins')]; settings.set('nav.tree', undefined); settings.set('nav.pins', undefined); return () => { settings.set('nav.tree', old[0]); settings.set('nav.pins', old[1]); }; };

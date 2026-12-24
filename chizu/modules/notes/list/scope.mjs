// 左邊選了什麼 → 有哪些筆記、怎麼排、怎麼分段。純資料，畫面在 side、rows、center。
import { signal, untracked, useEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { today, addDays, dateOf, fmtDate, timeOf, fmtRelDay } from '../../../core/time.mjs';
import { INBOX, insideOf, homeOf, folderName, nameOf, openTodos, openedAt, typeOf, thumbOf, eachBlock } from '../data.mjs';
import { linkedIds, linksIn } from '../links.mjs';

export const SMART = [
  { id: 'all', name: '全部筆記', icon: 'files' },
  { id: 'recent', name: '最近', icon: 'clock', none: '打開過的筆記會排在這裡' },
  { id: 'pinned', name: '釘選', icon: 'pin', none: '常用的筆記釘起來，就會在這裡' },
  { id: 'unsorted', name: '未整理', icon: 'inbox', full: INBOX, none: '沒有要整理的，很清爽' },
  { id: 'todo', name: '有待辦', icon: 'list-checks', none: '沒有還沒勾完的項目' },
  { id: 'orphan', name: '沒連結的', icon: 'unlink', none: '每一則都有連起來' },
  { id: 'daily', name: '每日筆記', icon: 'calendar-days', none: '還沒有寫過每日筆記' }
];
export const ARCHIVE = { id: 'archive', name: '封存', icon: 'archive', none: '封存的筆記會收在這裡，平常不會出現' };
const smart = new Map([...SMART, ARCHIVE].map((s) => [s.id, s]));

/** 網址 → 範圍；不是在指定範圍（例如直接打開一則）回 null */
export function scopeOf([a, b] = []) {
  if (a === 'folder' && b) return 'folder:' + b;
  if (a === 'tag' && b) return 'tag:' + b;
  if (a === 'smart' && smart.has(b)) return b;
  return a === 'daily' ? 'daily' : null;
}
export const hrefOf = (scope) => (scope.startsWith('folder:') ? '#/notes/folder/' + scope.slice(7) : scope.startsWith('tag:') ? '#/notes/tag/' + encodeURIComponent(scope.slice(4)) : '#/notes/smart/' + scope);
export function infoOf(scope) {
  if (scope.startsWith('folder:')) return { name: store.get(scope.slice(7))?.title || folderName(scope.slice(7)), icon: 'folder', none: '這個資料夾還是空的' };
  if (scope.startsWith('tag:')) return { name: '#' + scope.slice(4), icon: 'tag', none: '沒有用這個標籤的筆記' };
  return smart.get(scope) || smart.get('all');
}
/** 在這個範圍按「新筆記」時，順便帶著的資料夾或標籤 */
export const seedOf = (scope) => (scope.startsWith('folder:') ? { folderId: scope.slice(7) } : scope.startsWith('tag:') ? { tags: [scope.slice(4)] } : {});
export const scopeAlive = (scope) => !scope?.startsWith('folder:') || !!(store.peek(scope.slice(7)) && !store.peek(scope.slice(7)).deletedAt);

export function notesIn(scope) {
  if (scope === 'archive') return store.all('note', { archived: true }).filter((n) => n.archived);
  const all = store.all('note', { archived: false });
  if (scope.startsWith('folder:')) { const inside = insideOf(scope.slice(7)); return all.filter((n) => inside.has(n.folderId)); }
  if (scope.startsWith('tag:')) { const t = scope.slice(4); return all.filter((n) => (n.tags || []).some((x) => x === t || x.startsWith(t + '/'))); }
  if (scope === 'pinned') return all.filter((n) => n.pinned);
  if (scope === 'unsorted') return all.filter((n) => !homeOf(n) && !n.tags?.length && !n.daily);
  if (scope === 'todo') return all.filter((n) => openTodos(n).left);
  if (scope === 'daily') return all.filter((n) => n.daily);
  if (scope === 'orphan') { const on = linkedIds(); return all.filter((n) => !on.has(n.id) && !n.daily); }
  if (scope === 'recent') { const at = openedAt(); return all.filter((n) => at.has(n.id)); }
  return all;
}

// ---------- 篩選、排序 ----------
export const SORTS = [{ v: 'updated', label: '最近修改' }, { v: 'created', label: '建立時間' }, { v: 'title', label: '名稱' }];
export const HAS = [{ v: 'todo', label: '待辦' }, { v: 'image', label: '圖片' }, { v: 'file', label: '附件' }, { v: 'link', label: '連結' }];
export const DAYS = [{ v: 1, label: '今天' }, { v: 7, label: '7 天內' }, { v: 30, label: '30 天內' }];
export const NO_FILTER = { types: [], has: [], days: null, color: null };
export const countFilter = (f) => f.types.length + f.has.length + (f.days ? 1 : 0) + (f.color ? 1 : 0);
const FILES = new Set(['file', 'audio', 'video']);
const holds = {
  todo: (n) => openTodos(n).all > 0, image: (n) => !!thumbOf(n), link: (n) => linksIn(n).length > 0,
  file: (n) => { let hit = !!n.attachments?.length; eachBlock(n.blocks, (b) => { hit ||= FILES.has(b.type); }); return hit; }
};
export function filterNotes(list, f) {
  if (!countFilter(f)) return list;
  const since = f.days ? addDays(today(), 1 - f.days) : null;
  return list.filter((n) => (!f.types.length || f.types.includes(typeOf(n.type).id)) && f.has.every((h) => holds[h](n)) && (!since || dateOf(n.updatedAt) >= since) && (!f.color || n.color === f.color));
}
export function sortNotes(list, scope, sort) {
  const at = scope === 'recent' ? openedAt() : null, names = sort === 'title' ? new Map(list.map((n) => [n.id, nameOf(n)])) : null;
  const by = at ? (a, b) => at.get(b.id) - at.get(a.id) : scope === 'daily' ? (a, b) => (a.daily < b.daily ? 1 : -1) : names ? (a, b) => names.get(a.id).localeCompare(names.get(b.id), 'zh-Hant') : sort === 'created' ? (a, b) => (a.createdAt < b.createdAt ? 1 : -1) : (a, b) => (a.updatedAt < b.updatedAt ? 1 : -1);
  const pins = !at && !['pinned', 'daily'].includes(scope);
  return list.slice().sort((a, b) => (pins ? !!b.pinned - !!a.pinned : 0) || by(a, b));
}
/** 照日期分段：釘選、今天、昨天、最近 7 天、這個月、之前每個月。loose：只分釘選和其他（卡片一格一格的，分太細會空一大片） */
export function groupNotes(list, scope, sort, loose) {
  if (loose) return withPins(list, () => (list.some((n) => n.pinned) ? '其他' : ''), scope);
  if (sort === 'title' && scope !== 'daily') return withPins(list, () => '');
  const now = today(), d1 = addDays(now, -1), d7 = addDays(now, -7), at = scope === 'recent' ? openedAt() : null;
  return withPins(list, (n) => {
    const d = at ? dateOf(new Date(at.get(n.id)).toISOString()) : n.daily && scope === 'daily' ? n.daily : dateOf(sort === 'created' ? n.createdAt : n.updatedAt);
    return d >= now ? (d > now ? '之後' : '今天') : d === d1 ? '昨天' : d > d7 ? '最近 7 天' : d.slice(0, 7) === now.slice(0, 7) ? '這個月' : `${d.slice(0, 4)} 年 ${+d.slice(5, 7)} 月`;
  }, scope);
}
function withPins(list, labelOf, scope) {
  const out = []; let last = null;
  for (const n of list) { const label = n.pinned && scope !== 'recent' && scope !== 'pinned' && scope !== 'daily' ? '釘選' : labelOf(n); if (label !== last && label) out.push({ head: label, id: 'h:' + label }); last = label; out.push({ note: n, id: n.id }); }
  return out;
}
export const stampOf = (n, sort) => { const v = sort === 'created' ? n.createdAt : n.updatedAt, d = dateOf(v); return d === today() ? timeOf(v) : d >= addDays(today(), -1) ? fmtRelDay(d) : fmtDate(d, { week: false }); };

// ---------- 畫面狀態：走進一則再回來，搜尋與選取都還在 ----------
export const ui = { q: signal(''), filter: signal(NO_FILTER), picked: signal(null) };
export const lastScope = () => { const s = settings.get('notes.scope', 'all'); return scopeAlive(s) ? s : 'all'; };
/** 值停下來一小段時間才換新：打字時不用每個字都重找一次 */
export function useSettled(value, ms) {
  const [v, set] = useState(value);
  useEffect(() => { if (v === value) return; const t = setTimeout(() => set(value), ms); return () => clearTimeout(t); }, [value]);
  return v;
}
/** 資料變了才重算，而且隔一小段時間才算一次：在右邊打字時，左邊不用每個字都重排一千則 */
// 兩個分頁並排時一邊只有六百多：清單加筆記兩邊都會擠，改成一層一層
// 右欄（大綱、連結、芝芝）開著沒有：每一格畫面各自記，新開的照上次的
const asides = signal({}), paneKey = (pane) => pane.k ?? pane.id ?? 'main';
export const asideIn = (pane) => asides.value[paneKey(pane)] ?? settings.peek('notes.aside', false);
export const setAside = (pane, on) => { asides.value = { ...asides.peek(), [paneKey(pane)]: on }; settings.set('notes.aside', on); };
/** 筆記頁這麼寬，右欄才放得到旁邊，不用蓋在內文上 */
export const ASIDE_ROOM = 840;
export const oneColumn = (pane) => pane.size === 'narrow' || pane.width < 640;

let edits = 0; store.on(() => { edits++; });
export function usePaced(make, deps, ms = 80) {
  const [tick, bump] = useState(0), seen = useRef(0), out = useMemo(() => { seen.current = edits; return untracked(make); }, [tick, ...deps]);
  useEffect(() => {
    let t = 0; const later = () => { t ||= setTimeout(() => { t = 0; bump((n) => n + 1); }, ms); }, off = store.on(later);
    if (seen.current !== edits) later();              // 剛畫好、還沒開始聽的那一下就有人改了資料（一打開就打字）
    return () => { off(); clearTimeout(t); };
  }, []);
  return out;
}

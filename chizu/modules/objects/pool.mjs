// 能連起來的東西有哪些：照每個模組登記的種類推出來，新模組的東西自己就找得到，不用回來補名單。
// 畫面上的「連一個」和芝芝的 link_objects 用同一份。
import { store } from '../../core/store.mjs';
import { kinds, kindInfo, titleOf, isOn, canShareWithAI } from '../../core/registry.mjs';
import { foldText, has } from '../../core/find.mjs';

// 沒有標 linkable:false、但是工具或設定，不是使用者的內容
const TOOLS = new Set(['chat', 'persona', 'skill', 'team', 'flowtpl', 'flownode', 'notetpl', 'folder']);
// 一樣符合時，先給最常拿來連的
const FIRST = ['person', 'place', 'record', 'project', 'course', 'idea', 'note', 'event', 'gathering', 'media', 'task'];
const turn = (kind) => { const i = FIRST.indexOf(kind); return i < 0 ? FIRST.length : i; };

export const linkKinds = () => [...kinds.values()].filter((k) => k.linkable !== false && !k.private && !TOOLS.has(k.kind) && (!k.module || isOn(k.module))).map((k) => k.kind);
// 系統自己開的資料庫（書架、收納盒…）連的是裡面的東西，不是整個資料庫；鎖住的空間連名字都不能露出來
const seen = (o) => !store.veiled(o) && (o.kind !== 'collection' || !o.system);
const all = (list) => list.flatMap((k) => store.all(k)).filter(seen);

/** 和要找的字有多像：名字一樣 100、暱稱 95、開頭 70、包含 50、標籤 30、內文提到 10，沒關係是 0 */
function closeness(o, s, { loose = false } = {}) {
  const t = foldText(titleOf(o)), also = [o.nick, ...(o.aliases || [])].filter(Boolean).map(foldText);
  if (t === s) return 100; if (also.includes(s)) return 95; if (!loose && s.length < 2) return 0;       // 一句話裡切出來的單字，碰巧同字的太多
  if (t.startsWith(s)) return 70; if (t.includes(s)) return 50; if (!loose) return 0;
  return has([titleOf(o), ...also, ...(o.tags || [])], s) ? 30 : s.length > 1 && !o.secret && has(kindInfo(o.kind).text(o) || '', s) ? 10 : 0;
}
const newer = (a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));

/** 畫面上的清單。沒打字：最近動過的；打了字：最像的在前面 */
export function linkables(q = '', { not = [], limit = 40 } = {}) {
  const s = foldText(String(q).trim()), list = all(linkKinds()).filter((o) => !not.includes(o.id));
  if (!s) return list.filter((o) => kindInfo(o.kind).recent !== false).sort(newer).slice(0, limit);
  return list.map((o) => ({ o, n: closeness(o, s, { loose: true }) })).filter((x) => x.n)
    .sort((a, b) => b.n - a.n || turn(a.o.kind) - turn(b.o.kind) || titleOf(a.o).length - titleOf(b.o).length || newer(a.o, b.o)).slice(0, limit).map((x) => x.o);
}
/** 名稱或編號找一個東西：完全一樣的優先，再來是暱稱、開頭一樣、包含。ctx：芝芝要找的，不能碰使用者不給看的種類 */
export function findThing(q, only, ctx) {
  const ok = (o) => seen(o) && (ctx?.source !== 'ai' || canShareWithAI(o)), direct = q && store.peek(q); if (direct && !direct.deletedAt && ok(direct)) return direct;
  const s = foldText(String(q || '').trim().replace(/^[《「『"]|[》」』"]$/g, '')); if (!s) return null; let best = null;
  for (const o of all(only || linkKinds())) { const n = closeness(o, s); if (n && ok(o) && (!best || n - turn(o.kind) > best.n)) best = { o, n: n - turn(o.kind) }; }
  return best?.o || null;
}

// 要放哪些內容：分組、預設不放的、選好之後怎麼判斷。分組和自動化的「備份」一樣，兩邊存出來的檔案才互通。
import { kindInfo } from '../core/registry.mjs';
import { store } from '../core/store.mjs';

export const PARTS = [
  { v: 'notes', label: '筆記', icon: 'note', kinds: ['note', 'folder'] }, { v: 'tasks', label: '待辦、專案與習慣', icon: 'check-circle', kinds: ['task', 'project', 'goal', 'habit', 'session'] }, { v: 'events', label: '日程', icon: 'calendar-blank', kinds: ['event', 'calendar'] },
  { v: 'data', label: '資料庫與記帳', icon: 'database', kinds: ['collection', 'record', 'expense'] }, { v: 'flows', label: '自動化', icon: 'workflow', kinds: ['flow', 'flowtpl', 'flownode'] }, { v: 'other', label: '其他內容', icon: 'squares-four', kinds: [] }, { v: 'files', label: '附件', icon: 'paperclip', kinds: [] }
];
export const ALL = PARTS.map((p) => p.v);
export const partOf = (kind) => PARTS.find((p) => p.kinds.includes(kind))?.v || 'other';
export const isPrivate = (o) => !!o.secret || !!kindInfo(o.kind === 'conflict' ? o.objectKind : o.kind)?.private;
export const MB = 1e6, SIZES = [{ v: 0, label: '不放附件' }, { v: 5 * MB, label: '5 MB 以下' }, { v: 50 * MB, label: '50 MB 以下' }, { v: 500 * MB, label: '全部' }];

// 只留在這台裝置：物件上寫 onlyHere: true。跟著它的也一起留下：應用的資料庫、流程、助手（appId），資料庫的紀錄（collectionId），和它的衝突卡
const owners = (o) => (o.kind === 'conflict' ? [o.objectId] : [o.collectionId, o.appId]).filter(Boolean);
/** get(編號) → 這台現在的那一筆。別台傳來的沒有這個記號，所以一律看這台的 */
export function staysHere(o, get = (id) => store.peek(id), depth = 4) {
  const mine = (o.id && get(o.id)) || o; if (mine.onlyHere) return true;
  return depth > 0 && owners({ ...o, ...mine }).some((id) => { const up = get(id); return !!up && staysHere({ ...up, id }, get, depth - 1); });
}

/** 地點的選擇 → 引擎的規則。私密的內容要「有打開」而且「有加密」才會離開這台裝置；標了只留在這台的，哪個地點都不去 */
export function rulesOf(p) {
  const parts = new Set(p.parts || ALL), spaces = p.spaces ? new Set(p.spaces) : null, secret = !!(p.secret && p.sealed);
  return {
    maxFile: parts.has('files') ? p.maxFile ?? 50 * MB : 0,
    stays: staysHere,
    wants: (o, get) => { const kind = o.kind === 'conflict' ? o.objectKind : o.kind; return (secret || !isPrivate(o)) && parts.has(partOf(kind)) && (!spaces || spaces.has(o.kind === 'space' ? o.id : o.spaceId || 'none')) && !staysHere(o, get); }
  };
}

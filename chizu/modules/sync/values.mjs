// 欄位叫什麼、內容怎麼寫給人看。衝突和「回到以前」的比對都用這裡。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { TASK_STATUS, PRIORITIES, catName } from '../../core/kinds.mjs';
import { fmtRelDay, dateOf, hm, toDate } from '../../core/time.mjs';
import { blockText } from '../../text/diff.mjs';

const NAMES = { title: '標題', name: '名稱', blocks: '內容', content: '內容', markdown: '內容', text: '文字', note: '備註', description: '說明', desc: '說明', due: '期限', dueTime: '期限時刻', start: '打算哪天做', plannedAt: '排在', status: '狀態', priority: '重要度', tags: '標籤', startAt: '開始', endAt: '結束', allDay: '整天', location: '地點', url: '連結', projectId: '專案', folderId: '資料夾', parentId: '放在', spaceId: '空間', goalId: '目標', columnId: '看板欄位', color: '顏色', icon: '圖示', cover: '封面', category: '分類', amount: '金額', currency: '幣別', date: '日期', shop: '店家', checklist: '清單', completed: '完成', repeat: '重複', recurrence: '重複', reminders: '提醒', estimate: '預估', spentMinutes: '花了', assignee: '負責人', participants: '參加的人', attachments: '附件', links: '連結', pinned: '釘選', archived: '封存', locked: '鎖定', secret: '上鎖', deletedAt: '刪除', type: '類型', columns: '欄位', fields: '欄位', views: '檢視', keyResults: '關鍵結果', target: '目標值', current: '目前', unit: '單位', schedule: '哪幾天', logs: '紀錄', nodes: '畫布上的東西', edges: '連線', front: '正面', back: '背面', why: '為什麼', energy: '精力', mood: '心情', doneAt: '完成時間', flexibility: '彈性', busy: '忙碌', overrides: '個別修改', exceptionDates: '跳過的日子' };
const REF = /(?:Id|Ids|^assignee|^linked\w+)$/, EMPTY = '空的';
const fieldOf = (o, path) => { const m = /^props\.([^.]+)/.exec(path); return m && store.peek(o?.collectionId)?.fields?.find((f) => f.id === m[1]); };

/** 'props.fld_x' → 「作者」；'nodes.#n1.text' → 「畫布上的東西・小安・文字」 */
export function labelOf(o, path) {
  const f = fieldOf(o, path); if (f) return f.name; if (path.startsWith('customProperties.')) return path.slice(17); let at = o; const out = [];
  for (const seg of path.split('.')) { if (seg[0] === '#') { at = Array.isArray(at) ? at.find((x) => x?.id === seg.slice(1)) : null; const n = at && (at.title || at.name || at.text || at.label); if (typeof n === 'string' && n) out.push(n.slice(0, 20)); } else { at = at?.[seg]; if (NAMES[seg]) out.push(NAMES[seg]); } }
  return out.join('・') || '其他設定';
}
const named = (id) => { const o = store.peek(id); return o ? titleOf(o) || '未命名' : null; };
const day = (v) => fmtRelDay(dateOf(v)), moment = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? day(v) : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) ? `${day(v)} ${hm(toDate(v))}` : null);
export function textOf(o, path, v) {
  const key = path.split('.').filter((s) => s[0] !== '#').pop(), f = fieldOf(o, path), opt = (x) => f?.options?.find((q) => q.id === x)?.name;
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return EMPTY; if (typeof v === 'boolean') return v ? '是' : '否'; if (typeof v === 'number') return key === 'estimate' || key === 'spentMinutes' ? `${v} 分鐘` : String(v);
  if (key === 'status' && !f) return TASK_STATUS.find((s) => s.id === v)?.name || { active: '進行中', paused: '暫停', done: '完成', archived: '封存', draft: '草稿', published: '發布', scheduled: '排定', started: '開始了', cancelled: '取消' }[v] || String(v); if (key === 'priority' && !f) return PRIORITIES.find((s) => s.id === v)?.name || String(v); if (key === 'category' && o?.kind !== 'expense') return catName(v);
  if (typeof v === 'string') return opt(v) || (REF.test(key) && named(v)) || moment(v) || v;
  if (Array.isArray(v)) { const l = v.map((x) => (typeof x === 'string' ? opt(x) || named(x) || x : x?.title || x?.name || x?.label || (x?.to && named(x.to)) || (x?.type && blockText(x)) || '')).filter(Boolean); return l.length ? l.slice(0, 12).join('、') + (l.length > 12 ? `，一共 ${l.length} 個` : '') : `${v.length} 個`; }
  if (v.type && 'content' in v) return blockText(v) || EMPTY; const n = Object.keys(v).length; return v.name || v.title || (n ? `${n} 項設定` : EMPTY);
}
/** 撞在一起的一段：字串、區塊，或被刪掉（null） */
export const pieceOf = (x) => (x == null ? '（刪掉了）' : typeof x === 'string' ? x || EMPTY : blockText(x) || (x.type === 'image' ? '圖片' : x.type === 'divider' ? '分隔線' : '一個區塊'));

// 把兩個版本的差別說成人話：欄位叫什麼、值怎麼寫、改了幾段。
import { diffBlocks, diffWords, summarizeDiff, blockText } from '../../text/diff.mjs';
import { TASK_STATUS, PRIORITIES, catName } from '../../core/kinds.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtDate, timeOf, ymd, fmtDuration } from '../../core/time.mjs';
import { stageName } from '../story/stage.mjs';
import { partRows, spread } from './parts.mjs';

const LABEL = {
  title: '標題', desc: '說明', description: '說明', content: '內容', text: '內容', body: '內容', markdown: '內容', note: '備註', tags: '標籤', icon: '圖示', color: '顏色', cover: '封面', pinned: '釘選', archived: '封存', locked: '鎖定', deletedAt: '刪除',
  status: '狀態', priority: '重要度', due: '期限', dueTime: '幾點前', start: '哪天做', plannedAt: '排在', estimate: '預估時間', spentMinutes: '已經花的時間', doneAt: '完成時間', checklist: '小步驟', assignee: '負責的人', repeat: '重複', recurrence: '重複', reminders: '提醒', category: '分類',
  startAt: '開始', endAt: '結束', allDay: '整天', location: '地點', url: '網址', participants: '參加的人', timezone: '時區', flexibility: '能不能移動', projectId: '專案', folderId: '資料夾', spaceId: '空間', calendarId: '行事曆', collectionId: '資料庫', deckId: '卡組', wallId: '牆面', parentId: '上一層', columnId: '欄位',
  links: '關聯', relatedNotes: '相關筆記', relatedTasks: '相關待辦', amount: '金額', date: '日期', front: '正面', back: '背面', hint: '提示', logs: '打卡紀錄', target: '目標', unit: '單位', why: '為什麼', nodes: '步驟', edges: '連線', trigger: '什麼時候跑', enabled: '啟用', variables: '變數', elements: '畫面上的東西', fields: '欄位', views: '視圖', phone: '電話', email: '信箱', birthday: '生日', address: '地址', shop: '店家', columns: '欄', nick: '暱稱', role: '角色', company: '公司',
  workId: '作品', final: '狀態', stage: '做到哪了', ratio: '畫面比例', length: '長度', step: '做到哪一步', outline: '大綱', script: '腳本', hook: '觀眾得到什麼', rundown: '流程'
};
const NOISE = new Set(['id', 'kind', 'version', 'rev', 'createdAt', 'updatedAt', 'syncStatus', 'source', 'order', 'excerpt', 'sample', 'lastRun', 'nextRun', 'visibility', 'words', 'openedAt', 'viewedAt', 'series', 'uid', 'hash', 'comments', 'seen', 'thumb']);
const TEXTS = new Set(['desc', 'description', 'content', 'text', 'body', 'markdown', 'note', 'title', 'front', 'back', 'why', 'script', 'hook']), ISO = /^\d{4}-\d\d-\d\d(T\d\d:\d\d.*)?$/, isBlocks = (v) => Array.isArray(v) && v.length > 0 && v.every((b) => b && typeof b === 'object' && b.type && b.id);
export const labelOf = (k) => LABEL[k] || '';
const day = (v) => (v.length === 10 ? fmtDate(v) : `${fmtDate(ymd(new Date(v)))} ${timeOf(v)}`);
export function valueText(k, v) {
  if (k === 'deletedAt') return v ? '在垃圾桶' : '沒有刪'; if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return '沒有'; if (typeof v === 'boolean') return v ? '有' : '沒有';
  if (k === 'final') return v ? '定稿' : '草稿'; if (k === 'stage') return stageName(v);
  if (k === 'status') return TASK_STATUS.find((x) => x.id === v)?.name || { planned: '已安排', started: '進行中' }[v] || v; if (k === 'priority') return PRIORITIES.find((x) => x.id === v)?.name || v; if (k === 'category') return catName(v) || v; if (/^(estimate|spentMinutes)$/.test(k)) return fmtDuration(v);
  if (/Id$|^assignee$/.test(k) && typeof v === 'string') return k === 'columnId' ? { todo: '待辦', doing: '進行中', done: '完成' }[v] || '別的欄' : titleOf(store.peek(v)) || '已經刪掉的'; if (typeof v === 'string' && ISO.test(v)) return day(v);
  if (k === 'tags') return v.map((t) => '#' + t).join(' '); if (Array.isArray(v)) { const names = v.map((x) => (typeof x === 'string' ? x : x?.title || x?.name || x?.label)).filter(Boolean); return names.length === v.length && names.join('').length < 60 ? names.join('、') : `${v.length} 項`; }
  if (typeof v === 'object') return `${Object.keys(v).length} 項`; return String(v);
}
const canon = (v) => JSON.stringify(v ?? null, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => [k, x[k]])) : x));
const empty = (v) => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length) || (typeof v === 'object' && v && !Array.isArray(v) && !Object.keys(v).length);
// a 是舊的、b 是新的 → { rows:[{ k, label, before, after, words? }], blocks:[diffBlocks 的結果]|null, rest 沒有名字的欄位數, same }
export function compare(one, two) {
  const { flat: a, names } = spread(one), { flat: b, names: later } = spread(two), rows = []; let blocks = null, rest = 0;
  for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    const x = a?.[k], y = b?.[k]; if (NOISE.has(k) || k.startsWith('_') || canon(x) === canon(y) || (empty(x) && empty(y))) continue;
    if (k === 'blocks' || isBlocks(x) || isBlocks(y)) { blocks = diffBlocks(x || [], y || []); if (!blocks.some((r) => r.op !== 'same')) blocks = null; continue; }
    if (k === 'markdown' && (a?.blocks || b?.blocks)) continue; const parts = partRows(b?.kind || a?.kind, k, x, y); if (parts) { rows.push(...parts); continue; }
    const label = names[k] || later[k] || labelOf(k); if (!label) { rest++; continue; }
    const row = { k, label, before: valueText(k, x), after: valueText(k, y) }; if ((TEXTS.has(k) || (k.includes(':') && `${x}${y}`.length > 40)) && typeof x === 'string' && typeof y === 'string' && x && y) row.words = diffWords(x, y); else if (row.before === row.after) { row.before = ''; row.after = '內容改了'; } rows.push(row);
  }
  rows.sort((p, q) => (q.k === 'title') - (p.k === 'title')); return { rows, blocks, rest, same: !rows.length && !blocks && !rest };
}
// 一句話：改了標題、期限，內容改了 2 段
export function sayDiff(d) { if (d.same) return '一樣'; const all = d.rows.filter((r) => !r.part), names = all.slice(0, 3).map((r) => (r.say ? `${r.label}（${r.say}）` : r.label)), more = all.length + d.rest - names.length; return [names.length && `${names.join('、')}${more > 0 ? `等 ${names.length + more} 處` : ''}`, d.blocks && summarizeDiff(d.blocks).text, !names.length && d.rest && !d.blocks && '設定'].filter(Boolean).join('，') || '設定'; }
export { blockText };

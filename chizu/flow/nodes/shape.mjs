// 芝芝的物件 → 流程裡傳來傳去的樣子：欄位好懂、不帶內部資料，變數選單與範本都照這個寫。
// 引擎觸發時給的 note、task、event、record、file 也用這裡的函式，才會和節點的輸出一樣。
import { store } from '../../core/store.mjs';
import { routeOf, titleOf } from '../../core/registry.mjs';
import { catName, PRIORITIES, TASK_STATUS } from '../../core/kinds.mjs';
import { dateOf, timeOf, fmtRelDay, fmtRange, fmtDuration, today } from '../../core/time.mjs';
import { isLate } from '../../core/agenda.mjs';

const nameOf = (list, id) => list.find((x) => x.id === id)?.name || '';
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

// 要帶的東西：這個行程的準備事項裡還沒打勾的；是旅行出發那天的話，加上還沒裝進行李的
function bringOf(e, date) {
  const trip = e.tripId && store.peek(e.tripId), pack = trip?.props?.start === date ? trip.more?.pack || [] : [];
  return [...new Set([...(e.checklist || []).filter((c) => !c.completed).map((c) => c.title), ...pack.filter((x) => !x.done).map((x) => (x.qty > 1 ? `${x.title} ${x.qty} 份` : x.title))].filter(Boolean))];
}
// 日程的某一次（agenda 的 occurrence）或日程物件
export function eventRow(o) {
  const e = o.event || o, startAt = o.startAt || e.startAt, endAt = o.endAt || e.endAt, allDay = !!(o.allDay ?? e.allDay);
  return clean({ id: e.id, key: o.key, title: titleOf(e), date: o.date || dateOf(startAt), startAt, endAt, start: allDay ? '' : timeOf(startAt) || '', end: allDay || !endAt ? '' : timeOf(endAt) || '', allDay, location: typeof e.location === 'string' ? e.location : e.location?.name || e.location?.title || '', category: e.category || 'other', categoryName: catName(e.category), people: (e.participants || []).map((p) => p.name || store.peek(p.personId || p)?.title || (typeof p === 'string' ? p : '')).filter(Boolean), note: e.description || '', link: e.url || '', bring: bringOf(e, o.date || dateOf(startAt)), status: e.status, url: routeOf(e) });
}
export const eventLine = (r) => `${r.allDay ? '整天' : fmtRange(r.startAt, r.endAt)}　${r.title}${r.location ? `（${r.location}）` : ''}`;

export function taskRow(t) {
  const late = isLate(t), p = t.projectId && store.peek(t.projectId);
  return clean({ id: t.id, title: titleOf(t), due: t.due || null, dueTime: t.dueTime || null, late, when: whenTask(t), priority: t.priority || 'normal', priorityName: nameOf(PRIORITIES, t.priority) || '普通', status: t.status, statusName: nameOf(TASK_STATUS, t.status), projectId: t.projectId || null, project: p ? titleOf(p) : '', estimate: t.estimate || null, note: t.note || '', tags: t.tags || [], checklist: (t.checklist || []).map((c) => ({ title: c.title, done: !!c.completed })), doneAt: t.doneAt || null, url: routeOf(t) });
}
function whenTask(t) { if (t.due) { const d = fmtRelDay(t.due); return isLate(t) ? `${d}到期` : t.dueTime ? `${d} ${t.dueTime}` : `${d}到期`; } if (t.status === 'doing') return '進行中'; return t.start ? (t.start <= today() ? '打算今天做' : `打算${fmtRelDay(t.start)}做`) : ''; }
export const taskLine = (r) => { const more = [r.when, ['critical', 'high'].includes(r.priority) ? (r.priority === 'critical' ? '重要' : '優先') : '', r.estimate ? fmtDuration(r.estimate) : ''].filter(Boolean).join('・'); return `${r.title}${more ? `（${more}）` : ''}`; };

export const folderName = (id) => (id && store.peek(id)?.title) || '';
// md 由呼叫的人先算好（格式引擎用到才載入）
export function noteRow(n, md = null) { return clean({ id: n.id, title: titleOf(n), text: md ?? undefined, excerpt: n.excerpt || '', tags: n.tags || [], folderId: n.folderId || null, folder: folderName(n.folderId), type: n.type, createdAt: n.createdAt, updatedAt: n.updatedAt, url: routeOf(n) }); }
/** 筆記內容 → Markdown（不含標題） */
export async function noteMarkdown(n) { if (!n) return ''; if (!n.blocks?.length) return String(n.markdown || n.excerpt || ''); const { blocksToMd } = await import('../../fmt/md.mjs'); return blocksToMd({ blocks: n.blocks }, { nameOf: (id) => store.peek(id)?.title || '' }).trim(); }

// 資料庫的一筆：用欄位名稱當鍵，選項寫名稱、關聯寫標題，直接看得懂也能直接匯出
export function recordRow(r, fields = store.peek(r.collectionId)?.fields || []) {
  const out = { id: r.id, title: titleOf(r) };
  for (const f of fields) { if (['id', 'title'].includes(f.name)) continue; out[f.name] = cellValue(f, r.props?.[f.id]); }
  out.url = routeOf(r); return out;
}
function cellValue(f, v) {
  if (v === undefined || v === null) return ['multi', 'tags', 'relation', 'file', 'image'].includes(f.type) ? [] : f.type === 'check' ? false : null;
  const opt = (id) => f.options?.find((o) => o.id === id)?.name ?? id;
  if (f.type === 'select' || f.type === 'status') return opt(v); if (f.type === 'multi') return [].concat(v).map(opt);
  if (f.type === 'relation' || f.type === 'person') return [].concat(v).map((id) => { const o = store.peek(id); return o ? titleOf(o) : id; });
  return v;
}
/** 欄位名稱、代號都接受 → 欄位定義 */
export const fieldBy = (fields, key) => fields.find((f) => f.id === key) || fields.find((f) => f.name === key) || null;
// 看得懂的值 → 存進資料庫的值（選項名稱換回代號、數字與勾選轉型、關聯用標題找）
export function toCell(f, v) {
  if (v === null || v === undefined || v === '') return f.type === 'check' ? false : null;
  const opt = (x) => f.options?.find((o) => o.id === x || o.name === String(x).trim())?.id;
  switch (f.type) {
    case 'select': case 'status': return opt(v) ?? String(v);
    case 'multi': return [].concat(typeof v === 'string' ? v.split(/[、,，\n]/) : v).map((x) => opt(x) ?? String(x).trim()).filter(Boolean);
    case 'tags': return [].concat(typeof v === 'string' ? v.split(/[、,，\n]/) : v).map((x) => String(x).trim().replace(/^#/, '')).filter(Boolean);
    case 'check': return typeof v === 'string' ? /^(true|是|1|yes|on|有|v|✓)$/i.test(v.trim()) : !!v;
    case 'number': case 'currency': case 'percent': case 'rating': case 'progress': case 'vote': { const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d.eE+-]/g, '')); return Number.isFinite(n) ? n : null; }
    case 'relation': return [].concat(v).map((x) => (typeof x === 'object' ? x.id : store.has(x) ? x : store.all('record').find((r) => r.title === String(x).trim() && (!f.relation?.collectionId || r.collectionId === f.relation.collectionId))?.id)).filter(Boolean);
    default: return typeof v === 'object' && !Array.isArray(v) ? v.title || v.name || JSON.stringify(v) : v;
  }
}

export const kindOfFile = (mime = '', name = '') => { const e = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() || ''; if (/^image\//.test(mime)) return 'image'; if (/^audio\//.test(mime)) return 'audio'; if (/^video\//.test(mime)) return 'video'; if (mime === 'application/pdf' || e === 'pdf') return 'pdf'; if (/^text\/|json|xml|word|excel|spreadsheet|presentation|epub|rtf|opendocument/.test(mime) || /^(txt|md|csv|json|docx?|xlsx?|pptx?|epub|html?|rtf|odt|ods)$/.test(e)) return 'doc'; return 'other'; };
export const FILE_KIND = { image: '圖片', audio: '聲音', video: '影片', pdf: 'PDF', doc: '文件', other: '其他' };
export const fileRow = (b) => ({ id: b.id, name: b.name || '未命名', mime: b.mime || 'application/octet-stream', kind: kindOfFile(b.mime, b.name), size: b.size ?? b.blob?.size ?? 0, at: b.at || null });

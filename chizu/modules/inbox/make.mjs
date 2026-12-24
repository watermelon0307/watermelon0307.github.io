// 收件箱的東西真的變成待辦、日程、筆記……：單則、整批、腦袋清空都走這裡，預覽寫會去哪裡，收好就真的在哪裡。
import { store } from '../../core/store.mjs';
import { runTool, titleOf, kindInfo } from '../../core/registry.mjs';
import { nowISO, today, fmtRelDay, hasTime, dateOf, timeOf, fmtRange } from '../../core/time.mjs';
import { blockId } from '../../core/id.mjs';
import { textOf, headOf, hostOf } from './sort.mjs';

// 收件的內容變成筆記：文字照 Markdown 讀，圖片、錄音、檔案各自成為區塊，網址留在最前面
export async function noteData(item, { title, tags, folderId } = {}) {
  const body = [item.content, item.ocr && item.ocr !== item.content ? item.ocr : ''].filter(Boolean).join('\n\n'), name = title ?? headOf(item);
  const { mdToBlocks } = await import('../../fmt/md.mjs'), rest = body.startsWith(name) && !item.title ? body.slice(name.length).replace(/^\s*\n/, '') : body, blocks = [];
  if (item.url && !rest.includes(item.url)) blocks.push({ id: blockId(), type: 'paragraph', content: `[${(item.title || hostOf(item.url)).replace(/[[\]]/g, '')}](${item.url})` });
  if (rest.trim()) blocks.push(...mdToBlocks(rest).blocks);
  for (const f of item.files || []) blocks.push(fileBlock(f));
  return { title: name, tags: [...new Set([...(item.tags || []), ...(tags || [])])], folderId: folderId || null, blocks: blocks.length ? blocks : [{ id: blockId(), type: 'paragraph', content: '' }], excerpt: (rest || item.url || '').replace(/\s+/g, ' ').slice(0, 120), type: 'block_document' };
}
export const fileBlock = (f) => { const base = { id: blockId(), blobId: f.id }; return f.mime?.startsWith('image/') ? { ...base, type: 'image', caption: '' } : f.mime?.startsWith('audio/') ? { ...base, type: 'audio', title: f.name || '' } : f.mime?.startsWith('video/') ? { ...base, type: 'video', title: f.name || '' } : { ...base, type: 'file', name: f.name || '檔案', size: f.size || 0, mime: f.mime || '' }; };
const attach = (item) => (item.files || []).map((f) => ({ blobId: f.id, name: f.name, mime: f.mime, size: f.size }));

const uniq = (...lists) => [...new Set(lists.flat().filter(Boolean))];
const tagsOf = (item, plan) => uniq(item.tags, plan.tags), nameOf = (item, plan) => plan.title?.trim() || headOf(item);
// 沒有拆出任何一件時，用這一則的名稱做一件
const blank = (to, title) => (to === 'event' ? { kind: 'event', data: { title, allDay: true, busy: 'free', startAt: today(), endAt: today() } } : { kind: 'task', data: { title } });
/** 這個計畫會做出哪幾件待辦、日程 */
const piecesOf = (item, { to, drafts = [], ...plan }) => { const some = drafts.filter((d) => !d.off && d.kind && (to === 'split' || d.kind === to)); return to === 'split' ? some : [some[0] || blank(to, nameOf(item, plan))]; };
// 只有一件的時候，圖片和網址跟著過去；拆成好幾件就留在收件箱的原稿裡
const extrasOf = (item, d) => ({ ...(item.files?.length && { attachments: attach(item) }), ...(item.url && (d.kind === 'event' ? { url: d.data.url || item.url } : { note: [d.data.note, item.url].filter(Boolean).join('\n') })) });

/** 要先等的（讀 Markdown）在 tx 外面做好 */
export async function prepare(item, plan) { return plan.to === 'note' ? noteData(item, { ...plan, title: nameOf(item, plan), tags: tagsOf(item, plan) }) : plan.to === 'append' ? (await noteData(item, { title: '' })).blocks : null; }
/** 在 store.tx 裡做出東西 → { ids, message }。不動收件箱那一則 */
export function build(item, plan, ready) {
  const { to } = plan, tags = tagsOf(item, plan), made = (kind, data, say) => { const o = store.create(kind, data); return { ids: [o.id], message: say || `已變成${kindInfo(kind).name}「${titleOf(o)}」` }; };
  if (to === 'note') return made('note', ready, `已存成筆記「${nameOf(item, plan)}」`);
  if (to === 'sticky') return made('sticky', { title: '', content: textOf(item) || item.url || '', color: plan.color || '#FFD66B', tags }, '已貼成便利貼');
  if (to === 'append') { const n = store.peek(plan.noteId); if (!n) throw new Error('找不到要併入的筆記'); store.update(n.id, { blocks: [...(n.blocks || []), ...ready], tags: uniq(n.tags, tags) }); return { ids: [n.id], message: `已接在「${titleOf(n)}」後面` }; }
  const list = piecesOf(item, plan), out = list.map((d) => made(d.kind, { ...d.data, title: d.data.title || nameOf(item, plan), tags, ...(list.length === 1 && extrasOf(item, d)) }));
  return { ids: out.flatMap((x) => x.ids), message: out.length === 1 ? out[0].message : `拆成 ${out.length} 件了` };
}
const finish = (item, ids) => store.has(item.id) && store.update(item.id, { state: 'done', doneTo: ids, doneAt: nowISO(), remindAt: null });
/** 好幾步併成一次復原，倒著退回去 */
export const undoAll = (label, steps) => { const l = steps.filter(Boolean); return l.length > 1 ? store.addUndo(label, () => l.slice().reverse().forEach((s) => store.undoStep(s))) : l[0] || null; };

// plan：{ to, title, tags, drafts, folderId, noteId, color, until }；回傳 { ids, message, undo }。整件事是一步，復原會連收件箱一起還原
export async function convert(item, plan) {
  const { to } = plan;
  if (to === 'later') { store.update(item.id, { remindAt: plan.until }, { label: '晚點再看' }); return { ids: [], message: `${fmtRelDay(dateOf(plan.until))}再拿出來`, undo: store.lastTx }; }
  if (to.startsWith('tool:')) { const r = await runTool(to.slice(5), plan.args || plan.extra?.args || {}, { source: 'user' }), ids = r.ids || []; store.tx('整理收件箱', () => finish(item, ids)); return { ids, message: r.message, undo: undoAll('整理收件箱', [r.undoId, store.lastTx]) }; }
  const ready = await prepare(item, plan); let r;
  store.tx('整理收件箱', () => { r = build(item, plan, ready); finish(item, r.ids); });
  return { ...r, undo: store.lastTx };
}

// 一行話說明會變成什麼
export function briefOf(plan) {
  if (plan.to === 'split') return `拆成 ${plan.drafts.length} 件`;
  if (plan.to === 'task' || plan.to === 'event') { const d = plan.drafts?.[0]?.data; if (!d) return '待辦'; const w = plan.to === 'event' ? (d.allDay ? fmtRelDay(d.startAt) : `${fmtRelDay(dateOf(d.startAt))} ${fmtRange(d.startAt, d.endAt)}`) : d.due ? fmtRelDay(d.due) + (d.dueTime ? ` ${d.dueTime} 前` : '到期') : d.start ? fmtRelDay(d.start) : d.plannedAt && hasTime(d.plannedAt) ? timeOf(d.plannedAt) : ''; return [plan.to === 'event' ? '日程' : '待辦', w].filter(Boolean).join('・'); }
  if (plan.to?.startsWith('tool:')) return plan.extra?.tool.inbox.label || '';
  if (plan.to === 'note') return ['筆記', plan.folderId && store.peek(plan.folderId)?.title].filter(Boolean).join('・');
  return { sticky: '便利貼', append: '併入筆記', later: '晚點再看', drop: '丟掉', keep: '先放著' }[plan.to] || '';
}

// ---------- 做了多少，一句話說完 ----------
const UNITS = { task: '件待辦', event: '個日程', note: '篇筆記', sticky: '張便利貼', append: '則併入筆記', inbox: '則放進收件箱', later: '則晚點再看', drop: '則丟掉' };
/** 記下每一則去了哪裡：待辦、日程看做出幾件；交給別的功能的用那個功能的說法（加到購物清單、記帳） */
export function tally() {
  const by = new Map(), add = (k, n = 1) => by.set(k, (by.get(k) || 0) + n);
  return {
    add, count: () => Object.fromEntries(by), size: () => by.size,
    note(plan, ids) { if (plan.to?.startsWith('tool:')) add(briefOf(plan) || '收好了'); else if (['task', 'event', 'split'].includes(plan.to)) for (const id of ids) add(store.peek(id)?.kind || 'task'); else add(plan.to); },
    words: () => [...by].sort((a, b) => rank(a[0]) - rank(b[0])).map(([k, n]) => (UNITS[k] ? `${n} ${UNITS[k]}` : `${n} 則${k}`)).join('、')
  };
}
const ORDER = ['task', 'event', 'note', 'sticky', 'append'], rank = (k) => { const i = ORDER.indexOf(k); return i >= 0 ? i : k === 'inbox' ? 90 : k === 'later' ? 91 : k === 'drop' ? 92 : 50; };

// 收件箱的整理：看這一則像什麼、變成待辦／日程／筆記、加標籤、找重複、整批整理、腦袋清空。
// 畫面、芝芝的工具、自動化都用這一份，結果才會一樣。
import { store } from '../../core/store.mjs';
import { toolList, canShareWithAI } from '../../core/registry.mjs';
import { nowISO, today, toDate, dateOf, isDate, isTime } from '../../core/time.mjs';
import { fromDraft } from '../../core/agenda.mjs';
import { allTags } from '../../core/ui/pickers.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { aimOf } from '../../ai/aim.mjs';
import { complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { convert, undoAll, tally } from './make.mjs';

// ---------- 讀 ----------
const all = () => store.where('inbox', (o) => o.state === 'new', { archived: false });
const newest = (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt.localeCompare(a.createdAt);
export const waiting = (now = nowISO()) => all().reverse().filter((o) => !(o.remindAt && toDate(o.remindAt) > toDate(now))).sort(newest);
export const later = (now = nowISO()) => all().filter((o) => o.remindAt && toDate(o.remindAt) > toDate(now)).sort((a, b) => a.remindAt.localeCompare(b.remindAt));
export const sorted = () => store.where('inbox', (o) => o.state === 'done', { archived: false }).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
export const textOf = (o) => [o.title, o.content, o.ocr].filter(Boolean).join('\n').trim();
export const headOf = (o) => (o.title || o.content || '').trim().split('\n')[0] || (o.url ? hostOf(o.url) : '') || o.files?.[0]?.name || '沒有文字';
export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const URL_ONLY = /^https?:\/\/\S+$/i, FIRST_URL = /https?:\/\/[^\s<>"'）」』，。]+/i;

// ---------- 放進來 ----------
export const FROM = { manual: '自己記的', share: '從分享進來', open: '用芝芝打開的檔案', capture: '快速記錄', voice: '用說的', clip: '從剪貼簿', web: '從網頁', mail: '從郵件', chat: '從聊天', scan: '掃描', qr: 'QR 碼', screenshot: '截圖', flow: '自動化放進來的', ai: '芝芝放進來的', dump: '腦袋清空' };
export function makeItem({ text = '', title = '', files = [], from = 'manual', url = '', tags = [], ocr = '' } = {}) {
  let content = String(text || '').trim(), link = String(url || '').trim();
  if (!link && URL_ONLY.test(content)) { link = content; content = ''; } else if (!link) link = FIRST_URL.exec(content)?.[0] || '';
  const mime = files[0]?.mime || '', type = files.length ? (mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'voice' : 'file') : link && !content ? 'link' : ['mail', 'chat', 'qr'].includes(from) ? from : 'text';
  return { title: String(title || '').trim(), content, url: link || null, files, from, tags, ocr, type };
}

// ---------- 看這一則像什麼 ----------
// → { to, why, title, tags, folderId, drafts:[{ kind, data, ask }] }　to：task event note split sticky tool:<名稱>
const memo = new Map();
export async function suggest(item) {
  const key = `${item.id}@${item.version}`; if (memo.has(key)) return memo.get(key);
  const p = think(item); memo.set(key, p); if (memo.size > 300) memo.delete(memo.keys().next().value); return p;
}
const SURE = 0.55;
// 自然語言引擎是拿來聽「幫我安排」的，看到日期就想排；收件箱多半是隨手的想法，所以再挑一次：
// 問句、設定、比喻、回憶留成想法，只有真的像一件事才變成待辦或日程，抓錯比漏抓更惹人厭。
const MUSING = /[？?]\s*$|^[「『“"]|^(?:如果|假如|要是|為什麼|为什么|怎麼|怎么|感覺|感觉|覺得|觉得|原來|原来|其實|其实|突然想到|(?:昨天|前天|上週|上周|上個月|上个月)(?!的)|剛剛|刚刚|剛才|刚才|以前)|(?:可以|能|想)(?:用在|用來|用来|當作?|当作?|叫|做成|放在|放進|放进)|適合|适合|好像|像是|夢到|梦到|夢見|梦见|[，,]像/;
const WHEN = new Set(['date', 'start', 'end', 'recurrence', 'due', 'dueTime', 'reminders']);
export function asWork(text, r, tasks, day = today(), acts = () => true) {
  const musing = MUSING.test(text.trim()), dated = (d) => d.spans.some((s) => s.field === 'date' || s.field === 'recurrence' || s.field === 'due') || !!d.due;
  // 「主城晚上的傳送點」「主城的配色，晚上版本」：只有時段、後面不是在做事，是在形容東西，不是時間
  const timed = (d) => d.spans.some((s) => WHEN.has(s.field) && !(!dated(d) && d.fuzzy.some((f) => f.phrase.endsWith(s.text)) && (/^\s*的/.test(text.slice(s.to)) || !acts(d.title))));
  const out = [];
  for (const d of r.items) {
    if (!d.title) continue; const prev = out[out.length - 1], from = Math.min(...d.spans.map((s) => s.from)), end = prev && Math.max(...prev.d.spans.map((s) => s.to));
    // 「禮拜一要小考，範圍第三課」：後半句沒有自己的時間，是補充，記在備註
    if (prev && timed(prev.d) && !timed(d) && (d.kind === 'event' || d.confidence < 0.5) && !text.slice(end, from).includes('\n')) { prev.note.push(d.title); prev.sure = Math.max(prev.sure, 0.6); continue; }
    out.push({ d, sure: d.confidence, note: [] });
  }
  const list = out.filter(({ d, sure }) => {
    const on = d.due || d.date; if (on && on < day && !d.recurrence) return false; // 過去的事是紀錄
    if (d.kind === 'event' && !timed(d)) return false;
    if (musing && !(on && dated(d) && !/^(?:如果|假如|要是)/.test(text.trim()))) return false;
    return sure >= SURE || (sure >= 0.5 && dated(d));
  }).map(({ d, note }) => ({ ...d, note: [d.note, ...note].filter(Boolean).join('，') }));
  if (list.length || musing) { const plain = text.replace(/[\s，。、,.!！]/g, ''); if (list.length === 1 && !timed(list[0]) && plain.length > 14 && list[0].title.length < plain.length * 0.45) return []; return list; }
  return tasks.filter((t) => t.confidence >= 0.5 && !(t.due && t.due < day)).map((t) => ({ kind: 'task', title: t.title, due: t.due || null, dueTime: t.dueTime || null, date: null, start: null }));
}
const dayOfDraft = ({ kind, data: d }) => (kind === 'event' ? d.startAt && dateOf(d.startAt) : d.due || d.start) || null;
const rowsIn = (text) => text.split('\n').filter((l) => l.trim()).length;
/** 公告、通知、講義：一行一行看，有幾件事就是幾件。過去的是紀錄，不用再做 */
async function readNotice(text) { const { findTodos } = await import('../capture/todos.mjs'), l = await findTodos(text); return { drafts: l.filter((d) => !dayOfDraft(d) || dayOfDraft(d) >= today()).map(({ kind, data }) => ({ kind, data, ask: [] })), late: l.length > 0 && l.every((d) => dayOfDraft(d) && dayOfDraft(d) < today()) }; }
/** 有幾件事 → 建議變成什麼 */
const asPlan = (drafts, where) => (drafts.length > 1 ? { to: 'split', why: `${where}有 ${drafts.length} 件事` } : { to: drafts[0].kind, why: drafts[0].kind === 'event' ? '有時間、像一個約' : dayOfDraft(drafts[0]) ? '像要做的事，有日期' : '像要做的事' });

async function think(item) {
  const text = textOf(item), said = [item.title, item.content].filter(Boolean).join('\n').trim(), picture = item.type === 'image' && !item.content?.trim(), T = await import('../../text/index.mjs');
  const tags = text.length > 5 ? T.suggestTags(text, { existing: allTags().map((t) => t[0]), top: 4 }).filter((t) => t.score > 0.35).map((t) => t.tag).filter((t) => !item.tags.includes(t)) : [];
  const out = { to: 'note', why: '', title: await titleFor(item, T), tags, folderId: null, drafts: [] };
  // 別的功能說「這種我會收」：收據、名片、網址、食譜……
  for (const t of toolList().filter((x) => x.inbox?.match)) { let m = null; try { m = await t.inbox.match(item, text); } catch { /* 猜不出來就算了 */ } if (m && m.score > (out.extra?.score || 0.6)) out.extra = { ...m, tool: t }; }
  // 讀圖的功能已經看出裡面有哪幾件事：直接拆好，不用再繞一次
  if (out.extra?.drafts) { out.drafts = out.extra.drafts; delete out.extra; } else if (picture && item.ocr) { const r = await readNotice(item.ocr); out.drafts = r.drafts; if (r.late) out.why = '上面的日期都過了'; }
  if (picture) { if (out.drafts.length) Object.assign(out, asPlan(out.drafts, '圖裡')); }
  else if (said && !item.url && !(item.files.length && !item.content)) await fromWords(said, T, out);
  // 圖裡已經看出要做的事：別的功能要很有把握（收據、名片）才蓋過去，不然公告上寫「費用 500 元」會被當成記帳
  if (out.extra && !(picture && out.drafts.length && out.extra.score < 0.9)) { out.to = 'tool:' + out.extra.tool.name; out.why = out.extra.why || ''; }
  if (out.to === 'note') { out.why ||= item.url ? '是一個網址' : item.type === 'image' ? (item.ocr ? '沒有看到要做的事' : '是圖片') : item.type === 'voice' ? '是錄音' : text.length > 40 ? '像一段想法' : '像一個想法'; out.folderId = await folderFor(text, T); }
  return out;
}
/** 打字、說話、貼上的內容 */
async function fromWords(text, T, out) {
  const ctx = nlContext();
  if (text.length < 600) {
    const [{ parseSchedule }, L, { fold }] = await Promise.all([import('../../nl/index.mjs'), import('../../nl/lexicon.mjs'), import('../../nl/fold.mjs')]);
    const r = parseSchedule(text, ctx), list = asWork(text, r, T.extractTasks(text, ctx), today(), (t) => { const k = fold(t); return L.startsAction(k) || L.EVENT_WORD.test(k); }), ask = (d) => r.questions.filter((q) => { const x = r.items[q.item ?? 0]; return x && x.title === d.title && x.date === d.date; });
    // 「主城的鐘每天只準兩次」是在講一件事實，不是每天要做的事
    const fact = aimOf(text), sure = fact?.kind === 'care' ? [] : fact?.kind === 'note' && fact.what === text && list.every((d) => d.recurrence) ? [] : list;
    out.drafts = sure.map((d) => ({ ...fromDraft(d), ask: ask(d) }));
    if (sure.length === 1 || (sure.length > 1 && sure.length >= rowsIn(text) * 0.6)) Object.assign(out, asPlan(out.drafts, '裡面'));
  }
  // 貼上整份公告：標題、問候、聯絡方式比要做的事還多，再用讀公告的方法看一次
  if (out.to === 'note' && rowsIn(text) >= 3) { const l = (await readNotice(text)).drafts.filter(dayOfDraft); if (l.length > 1) Object.assign(out, { drafts: l }, asPlan(l, '裡面')); }
}
async function titleFor(item, T) { if (item.title) return item.title; const c = item.content || item.ocr; if (!c) return item.url ? hostOf(item.url) : (item.files[0]?.name || '').replace(/\.\w+$/, ''); const line = c.split('\n')[0].trim(); return line.length <= 30 ? line : T.suggestTitle(c) || line.slice(0, 30); }
// 像哪個資料夾裡的筆記，就建議放哪裡
async function folderFor(text, T) {
  if (text.length < 8) return null; const by = new Map(); for (const n of store.all('note', { archived: false })) if (n.folderId && by.size < 40) { const l = by.get(n.folderId) || []; if (l.length < 8) l.push([n.title, n.excerpt].filter(Boolean).join(' ')); by.set(n.folderId, l); }
  const c = [...by].map(([id, samples]) => ({ id, name: store.peek(id)?.title || '', samples })).filter((x) => x.name); if (!c.length) return null; const [best] = T.classify(text, c); return best?.score > 0.4 ? best.id : null;
}

export const putBack = (id) => store.update(id, { state: 'new', doneTo: null, doneAt: null, remindAt: null }, { label: '放回收件箱' });
export const drop = (ids) => { store.remove(ids, { label: '丟掉收件箱的內容' }); return store.lastTx; };
// 變成別的東西的都在 make.mjs
export { convert, briefOf, noteData, fileBlock } from './make.mjs';

// ---------- 重複 ----------
let dupFor = null, dupMap = new Map();
// → Map：id → 其他很像的收件 id（同一批只算一次）
export async function duplicatesOf(list) {
  if (dupFor === list) return dupMap; const { duplicates } = await import('../../text/dedupe.mjs'), g = duplicates(list.map((o) => ({ id: o.id, text: textOf(o) || o.url || '', time: o.createdAt })).filter((x) => x.text.length > 3)), m = new Map();
  for (const { ids } of g) for (const id of ids) m.set(id, ids.filter((x) => x !== id));
  dupFor = list; dupMap = m; return m;
}
// 留最早的一則，把其他的標籤、附件、多出來的字併過去
export function mergeItems(ids) {
  const list = store.all('inbox').filter((o) => ids.includes(o.id)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [keep, ...rest] = list; if (!rest.length) return null;
  store.tx(`合併 ${list.length} 則重複的內容`, () => { const lines = new Set((keep.content || '').split('\n').map((l) => l.trim())), more = rest.flatMap((o) => (o.content || '').split('\n')).filter((l) => l.trim() && !lines.has(l.trim()) && lines.add(l.trim())); store.update(keep.id, { content: [keep.content, ...more].filter(Boolean).join('\n'), tags: [...new Set(list.flatMap((o) => o.tags || []))], files: list.flatMap((o) => o.files || []), url: keep.url || rest.find((o) => o.url)?.url || null }); store.remove(rest.map((o) => o.id)); });
  return keep.id;
}

/** 重複的一組一組列出來（每組最早的在前） */
export async function sameGroups(list = all()) { const m = await duplicatesOf(list), seen = new Set(), out = []; for (const [id, others] of m) { if (seen.has(id)) continue; const ids = [id, ...others]; ids.forEach((x) => seen.add(x)); out.push(ids.map((x) => store.peek(x)).filter(Boolean).sort((a, b) => a.createdAt.localeCompare(b.createdAt))); } return out.filter((g) => g.length > 1); }
/** 每一組各合成一則 → 合了幾組。一步可以全部復原 */
export function mergeGroups(groups) { store.tx('合併重複的內容', () => groups.forEach((g) => mergeItems(g.map((o) => o.id)))); return groups.length; }

// ---------- 整批整理 ----------
// → { by:'ai'|'rules', rows:[{ item, plan }] }。只提案，不動資料；使用者看過才套用
export async function propose(items, { ai = false, signal } = {}) {
  const base = await Promise.all(items.map(async (item) => { const s = await suggest(item); return { item, plan: { ...s, tags: s.tags.slice(0, 2) } }; })); if (!ai) return { by: 'rules', rows: base };
  const can = base.filter((r) => canShareWithAI(r.item) && textOf(r.item)).slice(0, 60), folders = store.all('folder').map((f) => f.title).slice(0, 60);
  const list = await complete({ use: 'extract', json: true, signal, system: `你在幫使用者整理收件箱。今天是 ${today()}（${nowISO().slice(11, 16)}）。每一則判斷要變成什麼：task 待辦、event 日程（一定要有日期）、note 筆記、drop（明顯沒用的才選）、keep（看不出來）。一則裡有好幾件事就在 items 裡分開列。\n日期只在內容有寫的時候填，不要自己猜。標題精簡、保留原意，用使用者的語言。標籤 0–2 個，優先用既有的：${allTags().slice(0, 60).map((t) => t[0]).join('、') || '（還沒有）'}。資料夾只能從這些挑：${folders.join('、') || '（沒有）'}。\n輸出 {"rows":[{"n":編號,"to":"task|event|note|drop|keep","title":"","tags":[],"folder":"","items":[{"kind":"task|event","title":"","date":"YYYY-MM-DD","start":"HH:mm","end":"HH:mm","deadline":true}]}]}`, prompt: can.map((r, i) => `編號 ${i + 1}\n${wrapData('收件箱', textOf(r.item).slice(0, 1200))}`).join('\n\n') });
  for (const x of list?.rows || []) { const r = can[x.n - 1]; if (!r) continue; r.plan = clean(x, r.plan); }
  return { by: 'ai', rows: base };
}
// 模型的回答不直接相信：日期、時間、種類都檢查過，不對的退回離線的判斷
function clean(x, old) {
  const tags = (Array.isArray(x.tags) ? x.tags : []).filter((t) => typeof t === 'string' && t.trim() && t.length <= 12).slice(0, 2), title = typeof x.title === 'string' && x.title.trim() ? x.title.trim().slice(0, 80) : old.title, next = { ...old, title, tags, why: '芝芝看過的' };
  if (x.to === 'drop' || x.to === 'keep') return { ...next, to: x.to, drafts: [] };
  if (x.to === 'note') { const f = store.all('folder').find((v) => v.title === x.folder); return { ...next, to: 'note', drafts: [], folderId: f?.id || null }; }
  const items = (Array.isArray(x.items) && x.items.length ? x.items : [{ kind: x.to, title }]).filter((i) => typeof i.title === 'string' && i.title.trim()).slice(0, 12);
  const drafts = items.map((i) => { const date = isDate(i.date) ? i.date : null, start = date && isTime(i.start) ? i.start : null, event = i.kind === 'event' && date; return fromDraft(event ? { kind: 'event', title: i.title.trim(), date, start, end: start && isTime(i.end) && i.end > i.start ? i.end : null, allDay: !start } : { kind: 'task', title: i.title.trim(), date, due: i.deadline ? date : null, dueTime: i.deadline ? start : null, start }); });
  if (!drafts.length) return next; return { ...next, to: drafts.length > 1 ? 'split' : drafts[0].kind, drafts };
}
// 套用整批：一步復原全部
export async function applyAll(rows) {
  const steps = [], n = tally();
  for (const { item, plan } of rows) {
    if (plan.to === 'keep') continue;
    if (plan.to === 'drop') { steps.push(drop([item.id])); n.add('drop'); continue; }
    const r = await convert(item, plan); steps.push(r.undo); n.note(plan, r.ids);
  }
  return { count: n.count(), message: n.size() ? `整理好了：${n.words()}` : '沒有需要整理的', undo: undoAll('整理收件箱', steps) };
}

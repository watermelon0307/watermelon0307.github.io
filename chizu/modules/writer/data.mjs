// 寫作室的資料。作品（manuscript）一筆；卷、章、場景各一筆（chapter），打字只會重寫正在寫的那一筆。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { signal } from '../../core/lib.mjs';
import { shortId } from '../../core/id.mjs';
import { today, addDays, nowISO } from '../../core/time.mjs';
import { snapshot } from '../../core/versions.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { countBlocks, countText, plainOf } from './count.mjs';
import { flat, under, childrenOf } from './tree.mjs';
import { starter, styleOf, newShot, shotTime } from './script/format.mjs';

const NONE = [];
export const BOOK = 'manuscript', PART = 'chapter';
export const FORMS = [{ id: 'novel', name: '小說', icon: 'book-open-text', sub: '卷、章、場景' }, { id: 'script', name: '劇本', icon: 'clapperboard', sub: '影視、舞台、漫畫' }, { id: 'article', name: '文章', icon: 'file-text', sub: '報告、引用、註腳' }];
export const formOf = (b) => FORMS.find((f) => f.id === b?.form) || FORMS[0];
export const STATUS = [{ id: 'idea', name: '構思', tone: 'gray' }, { id: 'draft', name: '草稿', tone: 'cheese' }, { id: 'edit', name: '修改', tone: 'sea' }, { id: 'done', name: '完成', tone: 'matcha' }];
export const statusOf = (p) => STATUS.find((s) => s.id === p?.status) || STATUS[1];
/** 卷、章、場景在這本裡叫什麼 */
export const unitOf = (book, type = 'chapter') => (type === 'scene' ? '場景' : type === 'volume' ? '卷' : book?.form === 'script' ? styleOf(book.style).part : book?.form === 'article' ? '篇' : '章');
export const bookName = (b) => (b?.title || '').trim() || '未命名的作品';

export const books = () => store.all(BOOK, { archived: false }).sort((a, b) => (b.last?.at || b.updatedAt || '').localeCompare(a.last?.at || a.updatedAt || ''));
export const partsOf = (bookId) => store.all(PART).filter((p) => p.bookId === bookId);
export const chaptersOf = (bookId) => flat(partsOf(bookId)).filter((r) => r.part.type === 'chapter');
export const urlOf = (bookId, partId, query) => `#/writer/${bookId}${partId ? '/' + partId : ''}${query ? '?' + new URLSearchParams(query) : ''}`;
/** 沒寫章名的叫「第三章」 */
/** 只有一集的劇本（電影、單元劇、單支短影片）不叫「第 1 集」，直接用作品的名字 */
export const isSolo = (book, parts) => book?.form === 'article' || (book?.form === 'script' && parts.filter((p) => p.type === 'chapter').length < 2);
export function partName(book, part, parts = partsOf(book?.id)) {
  const t = (part?.title || '').trim(); if (t || !part) return t; if (part.type === 'chapter' && isSolo(book, parts)) return bookName(book);
  const row = flat(parts).find((r) => r.part.id === part.id); return part.type === 'scene' ? `場景 ${row?.no || 1}` : `第 ${row?.no || 1} ${unitOf(book, part.type)}`;
}
export const wordsOf = (parts) => parts.reduce((n, p) => n + (p.words || 0), 0);
export const lastPart = (book, parts) => { const rows = flat(parts).map((r) => r.part).filter((p) => p.type === 'chapter'); return parts.find((p) => p.id === book.last?.part) || rows[rows.length - 1] || null; };
/** 停在哪裡：最後寫的那一段，太長就只留最後幾句 */
export function lastLine(part, max = 90) {
  const list = part?.shots?.length ? part.shots.map((s) => s.say || s.view) : (part?.blocks || NONE).map(plainOf), t = (list.filter((x) => x.trim()).pop() || '').trim(), c = [...t]; if (c.length <= max) return t;
  const tail = c.slice(-max).join(''), cut = /[。！？!?]/.exec(tail.slice(0, -10)); return cut ? tail.slice(cut.index + 1).replace(/^[」』）]+/, '') : '…' + tail;
}
export const blank = () => [newBlock('paragraph')];
export const firstBlocks = (book) => (book.form === 'script' && book.style !== 'short' ? starter(book.style) : blank());

// ── 新增 ──
const partData = (book, d) => { const blocks = d.blocks?.length ? d.blocks : firstBlocks(book); return { bookId: book.id, type: 'chapter', parentId: null, title: '', status: 'draft', ...d, blocks, words: countBlocks(blocks).all + (d.shots || NONE).reduce((n, s) => n + countText(s.say).all, 0), ...(book.style === 'short' && !d.shots && { shots: [newShot()] }) }; };
export function createBook({ title = '', form = 'novel', style = null, parts = null, sample, ...rest }, opts = {}) {
  let first = null;
  const book = store.tx(opts.label || `新作品「${title || '未命名'}」`, () => {
    const b = store.create(BOOK, { title, form, style: form === 'script' ? style || 'film' : null, people: [], places: [], clues: [], refs: [], ...rest, ...(sample && { sample }) });
    const add = (list, parentId) => (list || NONE).forEach(({ kids, id: _id, ...p }, order) => { const x = store.create(PART, { ...partData(b, { ...p, parentId, order }), ...(sample && { sample }) }); if (!first && x.type === 'chapter') first = x.id; add(kids, x.id); });
    add(parts?.length ? parts : [{ type: 'chapter' }], null); return b;
  }, opts);
  return { id: book.id, first };
}
/** 加一章（卷、場景）。after 給某一個 id 就接在它後面 */
export function addPart(book, type = 'chapter', { after, parentId, ...data } = {}) {
  const parts = partsOf(book.id), prev = after && parts.find((p) => p.id === after), up = (p, t) => { for (let x = p; x; x = parts.find((q) => q.id === x.parentId)) if (x.type === t) return x; return null; };
  const home = parentId !== undefined ? parentId : type === 'scene' ? up(prev, 'chapter')?.id : type === 'chapter' ? up(prev, 'volume')?.id || null : null; if (type === 'scene' && !home) return null;
  const list = childrenOf(parts, home), mate = prev && up(prev, type), at = mate ? list.findIndex((p) => p.id === mate.id) + 1 : list.length;
  return store.tx(`新增一${unitOf(book, type)}`, () => { const x = store.create(PART, partData(book, { ...data, type, parentId: home || null, order: at })); list.slice(Math.max(0, at)).forEach((p, i) => store.update(p.id, { order: at + 1 + i }, { keepTime: true })); return x; });
}
export const applyMoves = (moves, label = '調整順序') => (moves.length ? store.tx(label, () => moves.forEach(({ id, ...m }) => store.update(id, m, { keepTime: true }))) : null);
export function removePart(part) { const ids = under(partsOf(part.bookId), part.id); store.remove(ids, { label: '刪除' }); return ids.length; }
/** 從某一塊開始切成下一章（或下一個場景） */
export function splitPart(book, part, blockId, type = part.type) {
  const i = part.blocks.findIndex((b) => b.id === blockId); if (i <= 0) return null; const rest = part.blocks.slice(i), head = rest[0].type === 'heading' ? rest.shift().content : '';
  return store.tx('切成兩段', () => { store.update(part.id, { blocks: part.blocks.slice(0, i), words: countBlocks(part.blocks.slice(0, i)).all }); return addPart(book, type, { after: part.id, title: head, status: part.status, blocks: rest.length ? rest : blank() }); });
}
export function mergeUp(part, prev) {
  return store.tx('和前一個合併', () => { const blocks = [...prev.blocks.filter((b, i, a) => i < a.length - 1 || (b.content || '').trim() || b.type !== 'paragraph'), ...part.blocks]; store.update(prev.id, { blocks, words: countBlocks(blocks).all }); store.remove(part.id); return prev.id; });
}

// ── 寫了多少：只算真的打出來的，貼進來一大段、匯入的不算 ──
const waiting = new Map(); let timer = 0; export const typed = signal(0);
export function flushTyped() {
  clearTimeout(timer); const list = [...waiting]; waiting.clear();
  for (const [id, n] of list) { const b = store.peek(id), k = today(); if (b && n) store.update(id, { log: { ...b.log, [k]: Math.max(0, (b.log?.[k] || 0) + n) } }, { undo: false, label: '寫作紀錄' }); }
  if (list.length) typed.value++;
}
function tally(bookId, n) { if (!n || Math.abs(n) > 800) return; waiting.set(bookId, (waiting.get(bookId) || 0) + n); clearTimeout(timer); timer = setTimeout(flushTyped, 900); }
if (typeof addEventListener === 'function') addEventListener('pagehide', flushTyped);
export function savePart(id, blocks, info) {
  const p = store.peek(id); if (!p) return; const words = countBlocks(blocks).all; tally(p.bookId, words - (p.words || 0)); store.update(id, { blocks, words }, info);
}
export function saveShots(id, shots, label = '修改鏡頭') { const p = store.peek(id), words = shots.reduce((n, s) => n + countText(s.say).all, 0); tally(p.bookId, words - (p.words || 0)); store.update(id, { shots, words }, { label, merge: 'shots:' + id }); }
export const touch = (book, partId) => { if (book.last?.part !== partId || Date.now() - Date.parse(book.last?.at || 0) > 600000) store.update(book.id, { last: { part: partId, at: nowISO() } }, { undo: false, label: '上次寫到這裡', keepTime: true }); };
export const wroteOn = (list, day = today()) => list.reduce((n, b) => n + (b.log?.[day] || 0), 0);
export const lastDays = (book, n = 30) => Array.from({ length: n }, (_, i) => { const day = addDays(today(), i - n + 1); return { day, n: book.log?.[day] || 0 }; });

// ── 人物與地點：連著創作工坊的作品就用那邊的，沒有就用自己的簡單清單 ──
const bookOf = (part) => store.all('collection').find((c) => c.system === 'creator' && c.part === part);
const rowsOf = (part, workId) => { const c = workId && bookOf(part); return c ? store.all('record', { archived: false }).filter((r) => r.collectionId === c.id && [].concat(r.props?.work || NONE)[0] === workId) : NONE; };
const ROLE = { lead: '主角', ally: '夥伴', rival: '對手', family: '家人', side: '配角', extra: '路人' };
export const linkedWork = (book) => { const w = book?.workId && store.get(book.workId); return w && !w.deletedAt && w.work ? w : null; };
export function peopleOf(book) {
  if (!book) return NONE; const w = linkedWork(book), theirs = w ? rowsOf('character', w.id).map((r) => { const p = r.props || {}; return { id: r.id, from: 'creator', name: r.title || '', aliases: p.aliases || NONE, role: ROLE[p.role] || p.role || '', age: p.age ?? '', birth: p.birth ?? '', line: p.line || '', note: p.persona || '', job: p.job || '', color: r.color, photo: p.photo || null }; }) : NONE;
  return [...theirs, ...(book.people || NONE)].filter((p) => p.name?.trim());
}
export function placesOf(book) { const w = linkedWork(book), theirs = w ? rowsOf('lore', w.id).filter((r) => r.props?.type === 'place').map((r) => ({ id: r.id, from: 'creator', name: r.title, note: r.props?.brief || '' })) : NONE; return [...theirs, ...(book?.places || NONE)].filter((p) => p.name?.trim()); }
const put = (list = NONE, x) => (x.id && list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? { ...y, ...x } : y)) : [...list, { ...x, id: x.id || shortId(8) }]);
/** field：people｜places｜clues｜refs */
export const saveIn = (book, field, item, label) => store.update(book.id, { [field]: put(store.peek(book.id)[field], item) }, { label: label || '修改', merge: item.id ? `${field}:${item.id}` : undefined });
export const dropIn = (book, field, id, label = '刪除') => store.update(book.id, { [field]: (store.peek(book.id)[field] || NONE).filter((x) => x.id !== id) }, { label });

// ── 伏筆 ──
export const CLUE = { open: { name: '還沒收', tone: 'cheese' }, paid: { name: '收了', tone: 'matcha' }, dropped: { name: '不用了', tone: 'gray' } };
export const clueState = (c) => (c.dropped ? 'dropped' : c.pay ? 'paid' : 'open');

/** 重要修改前先留一份版本（十分鐘內只留一次，重要動作給 force） */
export const keep = (parts, why) => Promise.all([].concat(parts).map((p) => snapshot(p.id || p, why, { force: true }).catch(() => null)));

// ── 版面：跟著人走，不跟著書走；只有直排是書的事 ──
export const LOOK = { font: 'serif', size: 19, width: 36, lead: 2, indent: true };
export const FACES = [{ v: 'serif', label: '明體', css: 'var(--f-serif)' }, { v: 'sans', label: '黑體', css: 'var(--f-ui)' }, { v: 'hand', label: '手寫', css: "'Iansui', var(--f-serif)" }];
export const lookNow = () => ({ ...LOOK, ...settings.get('writer.look', {}) });
export const setLook = (patch) => settings.set('writer.look', { ...LOOK, ...settings.peek('writer.look', {}), ...patch });
export const bookTime = (book, parts) => (book.style === 'short' ? parts.reduce((n, p) => n + shotTime(p.shots), 0) : 0);

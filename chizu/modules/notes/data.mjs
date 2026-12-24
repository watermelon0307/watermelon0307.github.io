// 筆記的資料層：類型、名稱與摘要、資料夾、建立與草稿。不碰畫面，頁面、工具、自動化都用這一份。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { newId, blockId } from '../../core/id.mjs';
import { today, fmtDate, dateOf } from '../../core/time.mjs';

export const INBOX = '靈感收件箱';                       // folderId 是 null 的筆記都在這裡

// ---------- 十八種類型 ----------
// common：建立表單第一眼看到的六種。hint 是內容框的提示字
const T = (id, name, full, icon, hint, common) => ({ id, name, full, icon, hint, common: !!common });
export const TYPES = [
  T('block_document', '空白', '普通筆記', 'file-text', '今天有什麼想記下來的？', true),
  T('markdown', 'Markdown', 'Markdown', 'hash', '用 Markdown 寫，存好就排好版', true),
  T('ink', '手寫', '手寫筆記', 'pen-line', '可以先寫一句說明，建立後直接用筆寫', true),
  T('sticky', '便利貼', '便利貼', 'sticky-note', '寫一句就好', true),
  T('list', '清單', '清單筆記', 'list-checks', '一行一個項目', true),
  T('smart', 'AI', 'AI 智能筆記', 'sparkles', '說說想寫什麼，芝芝先幫你起個頭', true),
  T('voice', '語音', '語音筆記', 'mic', '可以先寫這段錄音是關於什麼'),
  T('image', '圖片', '圖片筆記', 'image', '幫這些圖片寫一句說明'),
  T('video', '影片', '影片筆記', 'clapperboard', '貼上影片網址，或寫一句說明'),
  T('code', '程式碼', '程式碼筆記', 'code', '把程式碼貼進來'),
  T('mindmap', '心智圖', '心智導圖', 'network', '第一行是中心，往下用空白縮排分層'),
  T('sheet', '資料表', '資料表筆記', 'table', '可以直接貼上試算表的內容'),
  T('reading', '閱讀', '閱讀筆記', 'book-open', '在讀什麼？寫下想記住的一句'),
  T('journal', '日記', '日記手帳', 'notebook-pen', '今天過得怎麼樣？'),
  T('lesson', '課堂', '課堂筆記', 'graduation-cap', '這堂課在講什麼？'),
  T('meeting', '會議', '會議筆記', 'users', '這場會議要決定什麼？'),
  T('creative', '創作', '創作筆記', 'feather', '先寫下腦袋裡的第一個畫面'),
  T('canvas', '畫布', '無限畫布', 'frame', '可以先寫一句說明，建立後打開畫布')
];
const byType = new Map(TYPES.map((t) => [t.id, t]));
export const typeOf = (id) => byType.get(id) || TYPES[0];
export const iconOfNote = (n) => n.icon || typeOf(n.type).icon;

// ---------- 文字：名稱、摘要 ----------
// 行內 Markdown → 給人看的字。只用在清單的摘要，求快不求完整（完整的在 fmt/inline.mjs）
export const plain = (s) => String(s || '')
  .replace(/!?\[\[([^\]|#]*)(?:#([^\]|]*))?(?:\|([^\]]*))?\]\]/g, (_, to, head, alias) => alias || to || head || '')
  .replace(/\(\(b_[\w-]+\)\)/g, '')
  .replace(/!?\[([^\]]*)\](?:\([^)]*\)|\{[^}]*\})/g, '$1')
  .replace(/\*\*|~~|==|`/g, '')
  .replace(/(^|[^\\\w*])\*(\S[^*\n]*)\*/g, '$1$2')
  .replace(/\\([\\`*_{}[\]()#+\-.!~=$|<>])/g, '$1')
  .trim();

// 壞掉的資料（少一塊、不是清單）跳過就好，清單才不會因為一則壞掉就整頁打不開。要走過 blocks 的都先經過這裡
const whole = (list) => (Array.isArray(list) ? list.filter((b) => b && typeof b === 'object') : []);
export function eachBlock(blocks, fn) {
  for (const b of whole(blocks)) {
    fn(b);
    for (const c of whole(b.cols)) eachBlock(c.blocks, fn);
    if (b.children) eachBlock(b.children, fn);
  }
}
const isText = (v) => typeof v === 'string' && v.trim() !== '';
// 一塊裡面所有的字，附件的說明與辨識出來的文字也算
export function wordsIn(b) {
  return [b.content, b.caption, b.title, b.name, b.question, b.label, b.prompt, b.result, b.ocr, b.text,
    ...(b.rows || []).map((r) => (r || []).join(' ')), ...(b.items || []).map((x) => x?.caption || x?.text || x?.title),
    ...(b.options || []).map((o) => o?.text), ...(b.marks || []).map((m) => m?.text)].filter(isText);
}
const NOT_PROSE = new Set(['code', 'terminal', 'json', 'math', 'mindmap', 'diagram', 'raw', 'divider', 'button', 'timer', 'embed', 'synced', 'ref', 'dataview']);
const MEDIA = { image: '圖片', gallery: '圖片', audio: '錄音', video: '影片', ink: '手寫', chart: '圖表', model3d: '3D 模型', file: '檔案', table: '表格' };
// 摘要用的一行一行：文字照抄；圖片、錄音這類說是什麼
function* linesOf(blocks) {
  for (const b of whole(blocks)) {
    if (b.cols) { for (const c of whole(b.cols)) yield* linesOf(c.blocks); continue; }
    if (NOT_PROSE.has(b.type)) continue;
    const text = plain(MEDIA[b.type] ? b.caption || b.title || b.name || '' : b.content);
    if (text) yield* text.split('\n').map((x) => x.trim()).filter(Boolean);
    else if (MEDIA[b.type]) yield MEDIA[b.type];
  }
}
const cut = (s, n) => ([...s].length > n ? [...s].slice(0, n).join('') + '…' : s);
export function excerptOf(blocks, max = 160) {
  let out = '';
  for (const line of linesOf(blocks)) { out += (out ? ' ' : '') + line; if (out.length >= max) break; }
  return cut(out, max);
}
export const firstLine = (blocks) => { for (const line of linesOf(blocks)) return cut(line, 60); return ''; };
export const isBlankNote = (n) => !n?.title?.trim() && !n?.excerpt && !n?.sealed && !n?.packed && !n?.cover && !hasContent(n?.blocks);
const hasContent = (blocks) => whole(blocks).some((b) => (b.cols ? whole(b.cols).some((c) => hasContent(c.blocks)) : b.type !== 'paragraph' || isText(b.content)));
export const hasBody = (n) => hasContent(n?.blocks) || !!n?.sealed || !!n?.packed || isText(n?.markdown);
// 有名字、還沒有內容：從 [[ ]] 先開好的那種
export const isUnwritten = (n) => !!n?.title?.trim() && !hasBody(n) && !n.cover;

/** 筆記叫什麼：標題 → 每日筆記的日期 → 內文第一行 */
export function nameOf(n) {
  if (!n) return '';
  if (n.daily && (!n.title || n.title === n.daily)) return fmtDate(n.daily);
  return (n.title || '').trim() || (n.sealed ? '上鎖的筆記' : firstLine(n.blocks) || cut(plain(n.excerpt), 40)) || '還沒寫的筆記';
}
export const titleOfNote = nameOf;
// 清單第二行：沒有標題時第一行已經拿去當名字，從後面開始
export function previewOf(n) {
  if (n.sealed) return '內容上了鎖';
  if (n.title?.trim() || n.daily) return n.excerpt || (isUnwritten(n) ? '還沒寫' : '');
  const first = firstLine(n.blocks), whole = n.excerpt || '';
  return first && whole.startsWith(first.replace(/…$/, '')) ? whole.slice(first.replace(/…$/, '').length).trim() : whole;
}
// 全部的字（找重複、找提及用）。上鎖的給空的
export function wordsOf(n) {
  if (!n || n.sealed) return '';
  const out = [n.title || ''];
  eachBlock(n.blocks, (b) => out.push(...wordsIn(b).map(plain)));
  if (!n.blocks?.length && n.markdown) out.push(plain(n.markdown));
  return out.filter(Boolean).join('\n');
}
export const dayOf = (n) => n.day || n.daily || (n.createdAt ? dateOf(n.createdAt) : null);
export function firstImage(blocks) {
  for (const b of whole(blocks)) {
    if (b.type === 'image' && (b.blobId || b.url)) return b.blobId || b.url;
    if (b.type === 'gallery' && b.items?.[0]) return b.items[0].blobId || b.items[0].url;
    for (const c of whole(b.cols)) { const hit = firstImage(c.blocks); if (hit) return hit; }
  }
  return null;
}
const thumbs = new WeakMap();
export const thumbOf = (n) => { if (!thumbs.has(n)) thumbs.set(n, n.cover || (n.sealed ? null : firstImage(n.blocks))); return thumbs.get(n); };
const todos = new WeakMap();
/** 還沒做完的核取方塊有幾個 */
export function openTodos(n) {
  if (!todos.has(n)) { let left = 0, all = 0; eachBlock(n.blocks, (b) => { if (b.type === 'checkbox') { all++; if (!b.checked) left++; } }); todos.set(n, { left, all }); }
  return todos.get(n);
}

// ---------- 上鎖、深度封存 ----------
export const isSealed = (n) => !!n?.sealed;
export const isPacked = (n) => !!n?.packed;
export function findNote(ref) {
  const id = typeof ref === 'object' ? ref?.id : ref, hit = store.peek(id);
  if (hit?.kind === 'note' && !hit.deletedAt) return hit;
  const want = String(id || '').replace(/^\[\[|\]\]$/g, '').trim().toLowerCase();
  if (!want) throw new Error('沒有說是哪一則筆記。');
  const list = store.all('note').slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), name = (n) => nameOf(n).toLowerCase();
  if (!list.length) throw new Error('還沒有筆記。先寫一則，再說一次。');
  const found = list.find((n) => name(n) === want) || list.find((n) => name(n).includes(want));
  if (!found) throw new Error(`找不到「${String(id).slice(0, 40)}」這則筆記，換個名稱或先搜尋看看。`);
  return found;
}
/** 拿一則筆記的內容。上鎖的讀不到；深度封存的解開（不改資料）；只有 Markdown 的先轉成區塊 */
export async function readNote(ref) {
  const note = findNote(ref);
  if (isSealed(note)) throw new Error(`「${nameOf(note)}」上了鎖，要先由你輸入密碼打開。`);
  return { note, title: nameOf(note), blocks: await blocksOf(note) };
}
export async function blocksOf(note) {
  if (note.packed) return (await import('./pack.mjs')).unpack(note.packed);
  if (!note.blocks?.length && isText(note.markdown)) return (await import('../../fmt/md.mjs')).mdToBlocks(note.markdown).blocks;
  return note.blocks || [];
}

// ---------- 資料夾 ----------
const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || (a.title || '').localeCompare(b.title || '', 'zh-Hant');
export const folders = () => store.all('folder').slice().sort(byOrder);
export const childFolders = (parentId = null) => folders().filter((f) => (alive(f.parentId) ? f.parentId : null) === parentId);
const alive = (id) => { const f = id && store.peek(id); return f && !f.deletedAt ? f : null; };
function chainOf(id) { const out = []; for (let f = alive(id); f && !out.includes(f) && out.length < 30; f = alive(f.parentId)) out.unshift(f); return out; }
export const folderPath = (id, sep = ' / ') => chainOf(id).map((f) => f.title || '未命名').join(sep) || INBOX;
export const folderName = (id) => alive(id)?.title || INBOX;
/** 這個資料夾和裡面每一層的 id */
export function insideOf(id) {
  const out = new Set([id]); let grew = true; const all = store.all('folder');
  while (grew) { grew = false; for (const f of all) if (f.parentId && out.has(f.parentId) && !out.has(f.id)) { out.add(f.id); grew = true; } }
  return out;
}
export function makeFolder(title, parentId = null) {
  const last = childFolders(parentId).reduce((n, f) => Math.max(n, f.order || 0), 0);
  return store.create('folder', { title: title.trim() || '新資料夾', parentId, order: last + 1024 }, { label: '新增資料夾' });
}
/** '創作/遊戲' → 沒有的一層一層建好，回傳最裡面那層的 id。收件箱回 null */
/** 網址帶來的資料夾：真的在才用，不然就放收件箱 */
export const folderOr = (id) => { const f = store.peek(id); return f?.kind === 'folder' && !f.deletedAt ? id : null; };
export function ensureFolder(path) {
  if (!path) return null;
  if (alive(path)) return path;
  const names = String(path).split(/\s*[/／>›]\s*/).map((x) => x.trim()).filter(Boolean);
  if (!names.length || (names.length === 1 && [INBOX, '收件箱'].includes(names[0]))) return null;
  // 只說一個名字時，放在哪一層都算找到
  if (names.length === 1) { const hit = folders().find((f) => f.title === names[0]); if (hit) return hit.id; }
  let at = null;
  for (const name of names) at = (childFolders(at).find((f) => f.title === name) || makeFolder(name, at)).id;
  return at;
}
// 資料夾刪掉後，裡面的筆記還記著舊的 id，要當成在收件箱
export const homeOf = (n) => (alive(n.folderId) ? n.folderId : null);

// ---------- 建立 ----------
const KIND_OF_FILE = [[/^image\//, 'image'], [/^audio\//, 'audio'], [/^video\//, 'video']];
export function fileBlock(f) {
  const type = KIND_OF_FILE.find(([re]) => re.test(f.mime || f.type || ''))?.[1], blobId = f.id || f.blobId;
  if (type === 'image') return { id: blockId(), type, blobId, caption: '', indent: 0 };
  if (type) return { id: blockId(), type, blobId, title: (f.name || '').replace(/\.\w+$/, ''), indent: 0 };
  return { id: blockId(), type: 'file', blobId, name: f.name || '檔案', size: f.size || 0, mime: f.mime || f.type || '', indent: 0 };
}
export const paragraph = (content = '') => ({ id: blockId(), type: 'paragraph', content, indent: 0 });
/** 各種來源 → 區塊。回傳 { title, blocks }，title 是 Markdown 開頭寫的標題 */
export async function toContent({ blocks, markdown, text, html, files, title: own }) {
  let out = [], title = '';
  if (blocks?.length) out = (await import('../../fmt/blocks.mjs')).toBlocks(blocks);
  else if (isText(markdown)) { const r = (await import('../../fmt/md.mjs')).mdToBlocks(markdown, { title: own }); out = r.blocks; title = r.title || ''; }
  else if (isText(html)) out = (await import('../../fmt/html.mjs')).htmlToBlocks(html);
  else if (isText(text)) out = text.replace(/\r/g, '').split('\n').map(paragraph);
  return { title, blocks: [...out, ...(files || []).map(fileBlock)] };
}
export const noteFields = ({ title, blocks }) => ({ ...(title !== undefined && { title }), blocks, excerpt: excerptOf(blocks) });
/** 各種來源 → 可以直接存的欄位（還沒存） */
export async function noteFrom(input = {}) {
  const { title, blocks, markdown, text, html, files, folder, folderId, tags, type, ...rest } = input;
  const got = await toContent({ blocks, markdown, text, html, files, title }), first = got.blocks[0];
  if (isText(html) && title && got.blocks.length > 1 && first.type === 'heading' && plain(first.content) === String(title).trim()) got.blocks.shift();   // 網頁常把標題又寫成第一個大標，留一個就好
  return { ...rest, type: byType.has(type) ? type : 'block_document', title: String(title || got.title || '').trim(), folderId: folderId || null, folder, tags: cleanTags(tags), ...noteFields({ blocks: got.blocks }) };
}
/** 把 noteFrom 準備好的存起來；資料夾用名稱指定時沒有就順便建 */
export const putNote = ({ folder, ...f }, opts) => store.create('note', { ...f, folderId: f.folderId || ensureFolder(folder) }, opts);
/** 建立一則筆記。沒標題就讓第一行當名字，沒說放哪就進靈感收件箱 */
export async function createNote(input = {}, { label = '新增筆記', ...opts } = {}) {
  const f = await noteFrom(input);
  return store.tx(label, () => putNote(f), opts);
}
export const cleanTags = (tags) => [...new Set([].concat(tags || []).map((t) => String(t).replace(/^#/, '').trim()).filter(Boolean))];

// ---------- 草稿：寫下第一個字才真的建立，所以不會留下一堆空白筆記 ----------
const drafts = new Map(), born = new Set(), draftSig = signal(0);
const EMPTY = () => ({ kind: 'note', type: 'block_document', title: '', folderId: null, tags: [], blocks: [paragraph()] });
export function startDraft(fields = {}) {
  const id = newId('note');
  drafts.set(id, { ...EMPTY(), ...fields });
  return id;
}
export const hasDraft = (id) => drafts.has(id);
/** 還沒存進去的草稿，樣子和筆記一樣。畫面用它就會跟著更新 */
export const draftOf = (id) => { draftSig.value; const d = drafts.get(id); return d ? { ...d, id, draft: true } : null; };
/** 改一則筆記；還是草稿的話，寫了字、取了名字或放了圖才真的建立 */
export function writeNote(id, patch, info = {}) {
  const next = patch.blocks ? { ...patch, excerpt: excerptOf(patch.blocks) } : patch;
  if (store.has(id)) return store.update(id, next, info);
  const draft = { ...(drafts.get(id) || EMPTY()), ...next };
  if (!hasContent(draft.blocks) && (!isText(draft.title) || draft.daily) && !draft.cover) { drafts.set(id, draft); draftSig.value++; return null; }
  drafts.delete(id); born.add(id);
  return store.create('note', { ...draft, id }, { ...info, label: '新增筆記' });
}
/** 離開時：這次才建立、最後又清空的筆記直接收掉，不占位置 */
export function tidyUp(id) {
  const n = store.peek(id);
  if (!born.has(id) || !n || n.deletedAt) return;
  if (isBlankNote(n) && !n.daily) { born.delete(id); store.destroy([id]); }
}

// ---------- 每日筆記 ----------
export const dailyNote = (date) => store.all('note').find((n) => n.daily === date) || null;
export const dailyFields = (date = today()) => ({ type: 'journal', daily: date, title: date });

// ---------- 最近打開過 ----------
const RECENT = 80;
export function markOpened(id) { settings.set('notes.opened', (v = []) => [[id, Date.now()], ...v.filter((x) => x[0] !== id)].slice(0, RECENT)); }
export const openedAt = () => new Map(settings.get('notes.opened', []));

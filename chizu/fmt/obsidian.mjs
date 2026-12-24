// Obsidian 筆記庫（一個資料夾的 Markdown）⇄ 筆記、資料夾、附件、日程（一件一檔，寫法在 vault-events.mjs）。
//
//   vaultToObjects(files, { newId, times, tz, plain }) → { notes, folders, attachments, events, warnings:[{ path, message }] }
//     files   { '資料夾/筆記.md': Uint8Array 或字串 }（unzip 的結果可以直接給；結尾是 / 的是空資料夾）
//     times   { 路徑: 毫秒 }　檔案修改時間（listZip 的 mtime、File.lastModified）
//     notes       { id, kind:'note', title, blocks, tags, aliases, folderId, links, customProperties, excerpt, date?, type?, createdAt?, updatedAt?, vault }
//     folders     { id, kind:'folder', title, parentId, order }
//     attachments { id:'blob_…', name, path, mime, size, bytes }　區塊裡的 blobId 就是這個 id
//     events      日程的欄位，加上 vault:{ path, own 檔案裡有寫編號, extra 看不懂的屬性 }；plain 裡的路徑一律當筆記讀
//   objectsToVault({ notes, folders, attachments, events }, { attachmentFolder, onWarn, tz, ids }) → files；ids 是 Map，會填上每個檔案是哪一筆
//     沒改過的筆記一字不差寫回去；改過的只重寫有變的那幾段（靠 note.vault 裡記的原文）
//   linkResolver({ notes, folders, attachments }) → (名稱, 從哪則筆記) → 物件或 null　點 [[連結]] 要去哪
import { mdToBlocks, blocksToMd } from './md.mjs';
import { parseYaml, patchYaml, toYaml, sameValue } from './yaml.mjs';
import { newBlock, walk, inlineTokens, tokensToInline, tokensText, blocksToText, RICH_TYPES } from './blocks.mjs';
import { changedFields } from './md-typed.mjs';
import { toText, toBytes, safePath } from './zip.mjs';
import { mimeOf, mediaKind, sniffImage } from './media.mjs';
import { randomUlid } from './chars.mjs';
import { eventFiles, isEventHead, readEvent } from './vault-events.mjs';
import { LinkIndex, dirOf, baseOf, stemOf, joinDir, isNotePath, decodeLink, fileTitle, uniquePath, diaryDate } from './vault-paths.mjs';

const SKIP = /(?:^|\/)(?:\.[^/]*|__MACOSX|node_modules|Thumbs\.db|desktop\.ini|Icon\r?)(?:\/|$)/i;      // 設定、垃圾桶、系統檔。外掛設定裡可能有金鑰，一律不讀
const REL = '提到';
const TAG_KEY = /^tags?$/i, ALIAS_KEY = /^alias(?:es)?$/i, COVER_KEY = /^(?:cover|banner|image|封面)$/i;
const CREATED = /^(?:created|created[ _-]?at|date[ _-]?created|creation[ _-]?date|建立(?:時間|日期)|創建(?:時間|日期)|创建(?:时间|日期))$/i, UPDATED = /^(?:updated|modified|updated[ _-]?at|date[ _-]?modified|last[ _-]?modified|修改(?:時間|日期)|更新(?:時間|日期)|修改时间|更新时间)$/i;
const isMap = (v) => v && typeof v === 'object' && !Array.isArray(v);
const two = (n) => String(n).padStart(2, '0');

// ── 讀進來 ──

export function vaultToObjects(files, { newId = (kind) => `${kind}_${randomUlid()}`, times = {}, tz, plain } = {}) {
  const warnings = [], { list, root, config } = collect(files, times, warnings), daily = json(config['daily-notes.json']);
  const { events, rest } = takeEvents(list, { newId, tz, plain }), folders = makeFolders(rest, newId), folderAt = new Map(folders.map((f) => [f.vault.path, f.id]));
  const attachments = [], drafts = [];
  for (const f of rest) {
    if (f.dir) continue;
    if (!isNotePath(f.path)) { const bytes = toBytes(f.data); attachments.push({ id: newId('blob'), name: baseOf(f.path), path: f.path, mime: sniffImage(bytes) || mimeOf(f.path), size: bytes.length, bytes }); continue; }
    const mark = typeof f.data !== 'string' && f.data[0] === 0xEF && f.data[1] === 0xBB && f.data[2] === 0xBF ? '\uFEFF' : '', text = mark + toText(f.data), title = stemOf(f.path);
    if (typeof f.data !== 'string' && !validUtf8(f.data)) warnings.push({ path: f.path, message: '不是 UTF-8 編碼，已轉成 UTF-8' });
    drafts.push({ id: newId('note'), path: f.path, title, text, time: f.time, folderId: folderAt.get(dirOf(f.path)) ?? null, head: headOf(text) });
  }
  const index = new LinkIndex([...drafts.map((d) => ({ path: d.path, id: d.id, kind: 'note', aliases: d.head.aliases })), ...events.map((e) => ({ path: e.vault.path, id: e.id, kind: 'note' })), ...attachments.map((a) => ({ path: a.path, id: a.id, kind: 'file' }))]);
  const notes = drafts.map((d) => makeNote(d, index, daily, warnings));
  linkBlocks(notes);
  // 重新寫一次和原檔一樣的就不必留原文；不一樣的（多空一行、用 Tab 縮排…）留著，匯出時照抄
  const ex = new Exporter({ notes, folders, attachments });
  for (const [i, n] of notes.entries()) if (ex.fresh(n) !== drafts[i].text) n.vault.text = drafts[i].text;
  if (root) for (const w of warnings) w.path = w.path || root;
  return { notes, folders, attachments, events, warnings };
}
// 日程的檔案先挑出來。同一個編號出現兩次是複製出來的，第二份當成新的；只放日程的資料夾不用變成筆記的資料夾
function takeEvents(list, { newId, tz, plain }) {
  const events = [], paths = new Set(), ids = new Set();
  for (const f of list) {
    if (f.dir || !isNotePath(f.path) || plain?.has(f.path)) continue; const text = toText(f.data), { data, rest: body } = headOf(text), ev = isEventHead(data) && readEvent({ title: stemOf(f.path), data, body }, { tz }); if (!ev) continue;
    const own = !!ev.id && !ids.has(ev.id), id = own ? ev.id : newId('event'); ids.add(id); paths.add(f.path); events.push({ ...ev, id, vault: { ...ev.vault, path: f.path, own } });
  }
  const left = list.filter((f) => !paths.has(f.path)), homes = new Set([...paths].map(dirOf)); return { events, rest: left.filter((f) => !f.dir || !homes.has(f.path) || left.some((x) => x !== f && x.path.startsWith(f.path + '/'))) };
}
// 壓縮整個筆記庫資料夾時，外面會多一層；用 .obsidian 在哪裡判斷真正的最上層
function collect(files, times, warnings) {
  const names = Object.keys(files), home = names.map((n) => /^(.*?)\.obsidian(?:\/|$)/.exec(safePath(n))?.[1]).filter((x) => x !== undefined).sort((a, b) => a.length - b.length)[0] || '', config = {}, list = [], seen = new Set();
  for (const raw of names) {
    const dir = /[\\/]$/.test(raw), full = safePath(raw).replace(/\/$/, '');
    if (home && !(full + '/').startsWith(home)) { if (!SKIP.test(full)) warnings.push({ path: full, message: '不在筆記庫資料夾裡，已略過' }); continue; }
    const path = full.slice(home.length);
    if (/^\.obsidian\/[^/]+\.json$/.test(path)) config[path.slice(10)] = files[raw];
    if (!path || SKIP.test(path) || seen.has(path)) continue;
    seen.add(path);
    list.push({ path, dir, data: files[raw], time: times[raw] ?? times[full] });
  }
  list.sort((a, b) => a.path.localeCompare(b.path, 'zh-Hant', { numeric: true }));
  if (Object.keys(config).length) warnings.push({ path: '.obsidian', message: 'Obsidian 的設定與外掛沒有匯入（裡面可能有金鑰），只讀了日記資料夾的位置' });
  return { list, root: home.replace(/\/$/, ''), config };
}
const json = (data) => { try { return data ? JSON.parse(toText(data)) : null; } catch { return null; } };
const validUtf8 = (b) => { try { new TextDecoder('utf-8', { fatal: true }).decode(b); return true; } catch { return false; } };

function makeFolders(list, newId) {
  const paths = new Set();
  const add = (p) => { if (p && !paths.has(p)) { add(dirOf(p)); paths.add(p); } };
  for (const f of list) add(f.dir ? f.path : dirOf(f.path));
  const ids = new Map([...paths].map((p) => [p, newId('folder')])), count = new Map();
  return [...paths].map((path) => { const up = dirOf(path), order = count.get(up) || 0; count.set(up, order + 1); return { id: ids.get(path), kind: 'folder', title: baseOf(path), parentId: ids.get(up) ?? null, order, vault: { path } }; });
}

const words = (v) => (Array.isArray(v) ? v.flatMap(words) : v == null || typeof v === 'object' ? [] : [String(v)]);
const tagList = (v) => [...new Set(words(v).flatMap((s) => s.split(/[,，\s]+/)).map((s) => s.replace(/^#/, '').replace(/\/+$/, '')).filter(Boolean))];
const aliasList = (v) => [...new Set((typeof v === 'string' ? v.split(/\s*[,，]\s*/) : words(v)).map((s) => s.trim()).filter(Boolean))];
// 只看開頭的屬性：連結要用到別名，所以在讀內文之前先知道
function headOf(text) {
  const m = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m?.[1]) return { data: {}, aliases: [], rest: text };
  try { const data = parseYaml(m[1]); if (isMap(data)) return { data, rest: text.slice(m[0].length), aliases: Object.keys(data).filter((k) => ALIAS_KEY.test(k)).flatMap((k) => aliasList(data[k])) }; } catch { /* 內文那邊會警告 */ }
  return { data: {}, aliases: [], rest: text };
}

function makeNote(d, index, daily, warnings) {
  const doc = readDoc(d.text, index, d.path), links = new Map(), inline = new Set(), warn = (message) => warnings.push({ path: d.path, message });
  const linkTo = (e) => { if (e?.kind === 'note' && e.id !== d.id) links.set(e.id, true); };
  let blocks = doc.blocks;
  const own = {}, tags = [];
  for (const [k, v] of Object.entries(doc.frontmatter)) { if (TAG_KEY.test(k)) tags.push(...tagList(v)); else if (!ALIAS_KEY.test(k)) own[k] = v; }
  const h1 = isTitle(blocks[0], d.title);
  if (h1) blocks = blocks.slice(1);
  let kept = 0;
  const lost = new Set();
  eachInline(blocks, (k) => { if (k.t === 'tag') inline.add(k.target); else if (k.t === 'wiki' || k.t === 'embed') { const e = index.resolve(k.target, d.path); linkTo(e); if (!e && k.t === 'embed' && mediaKind(k.target)) lost.add(k.target); } });
  walk(blocks, (b) => { if (b.to) linkTo({ kind: 'note', id: b.to }); if (b.type === 'raw' && b.format !== 'comment' && !/^\s*(?:%%|<!--|\[)/.test(b.content)) kept++; if (/^(?:image|audio|video|file)$/.test(b.type) && b.url && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(b.url)) lost.add(b.url); });
  for (const v of words(Object.values(own))) for (const m of v.matchAll(/\[\[([^\]|#]+)/g)) linkTo(index.resolve(m[1], d.path));
  doc.warnings.forEach(warn);
  if (kept) warn(`有 ${kept} 段看不懂的內容，已原樣保留`);
  if (lost.size) warn(`找不到這些附件：${[...lost].slice(0, 5).join('、')}${lost.size > 5 ? ` 等 ${lost.size} 個` : ''}`);
  const date = diaryDate(d.path, daily), when = (re) => { const k = Object.keys(own).find((x) => re.test(x)); return k && isoOf(own[k]); }, cover = Object.keys(own).filter((k) => COVER_KEY.test(k)).map((k) => index.resolve(words(own[k])[0]?.replace(/^!?\[\[|\]\]$/g, '').replace(/\|.*$/, ''), d.path)).find((e) => e?.kind === 'file' && mediaKind(e.path) === 'image');
  const created = when(CREATED) || (d.time && isoOf(d.time)), updated = when(UPDATED) || (d.time && isoOf(d.time));
  return {
    id: d.id, kind: 'note', title: d.title, blocks, tags: [...new Set([...tags, ...inline])], aliases: d.head.aliases, folderId: d.folderId, links: [...links.keys()].map((to) => ({ to, rel: REL })),
    customProperties: own, excerpt: blocksToText(blocks.slice(0, 12)).replace(/\s*\n\s*/g, ' ').trim().slice(0, 120), source: 'obsidian', ...(cover ? { cover: cover.id } : {}), ...(date ? { type: 'journal', date } : {}), ...(created ? { createdAt: created } : {}), ...(updated ? { updatedAt: updated } : {}),
    vault: { path: d.path, ...(h1 ? { h1: true } : {}), ...(d.text[0] === '\uFEFF' ? { bom: true } : {}), ...(/\r\n/.test(d.text) ? { crlf: true } : {}), ...(typeof doc.frontmatterText === 'string' ? { yaml: doc.frontmatterText } : {}) }
  };
}
// ![[筆記#^代號]] 的代號 → 真正的區塊 id，App 才找得到是哪一塊
function linkBlocks(notes) {
  const homes = new Map(notes.map((n) => { const m = new Map(); walk(n.blocks, (b) => { if (b.anchor) m.set(b.anchor, b.id); }); return [n.id, m]; }));
  for (const n of notes) walk(n.blocks, (b) => { const real = b.type === 'synced' && homes.get(b.to)?.get(b.blockId); if (real) { b.code = b.blockId; b.blockId = real; } });
}
// 檔案時間、屬性裡的日期 → 帶時差的 ISO；只有日期的當成那天零點
function isoOf(v) {
  const m = typeof v === 'string' ? /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?(?:\.\d+)?\s*(Z|[+-]\d\d:?\d\d)?$/.exec(v.trim()) : null;
  const d = typeof v === 'number' && v > 1e11 ? new Date(v) : !m ? null : m[7] ? new Date(`${m[1]}-${two(m[2])}-${two(m[3])}T${two(m[4])}:${m[5]}:${m[6] || '00'}${m[7]}`) : new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  if (!d || isNaN(d)) return null;
  const off = -d.getTimezoneOffset(), a = Math.abs(off);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}${off < 0 ? '-' : '+'}${two(Math.floor(a / 60))}:${two(a % 60)}`;
}

// ── 檔案 → 區塊（匯入、匯出比對共用，兩邊結果才會一樣） ──

function readDoc(text, index, path) {
  const vault = { resolve: (name, { embed } = {}) => { const e = index.resolve(name, path); return !e ? null : e.kind === 'note' ? (embed ? { kind: 'note', id: e.id } : null) : { kind: 'file', blobId: e.id }; } };
  const doc = mdToBlocks(text, { keepTitle: true, segments: true, vault });
  const all = [doc.blocks, ...doc.segments.list.map((s) => s.blocks)], seen = new Set();
  for (const list of all) for (const b of list) if (!seen.has(b)) { seen.add(b); localLinks(b, index, path); }
  return doc;
}
// [文字](../筆記/另一篇.md) → [[另一篇|文字]]、[報告](附件/報告.pdf) → chizu:blob/…、相簿裡的路徑 → blobId：在 App 裡才點得開
function localLinks(b, index, path) {
  const file = (url) => { if (!url || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url)) return null; const e = index.resolve(decodeLink(url), path); return e?.kind === 'file' ? e : null; };
  if (b.type === 'columns') { for (const c of b.cols) for (const x of c.blocks) localLinks(x, index, path); return; }
  if (b.type === 'gallery') b.items = b.items.map((x) => { const e = file(x.url); if (!e) return x; const { url, ...rest } = x; return { ...rest, blobId: e.id }; });
  else if (b.url && b.type !== 'embed' && !b.blobId) { const e = file(b.url); if (e) { delete b.url; b.blobId = e.id; } }
  mapInline(b, /\]\(|\[\[/, (k) => {
    if (k.t === 'wiki' && !k.alias && /^b-[a-z0-9]{8}$/.test(k.block || '')) return { t: 'blockref', target: 'b_' + k.block.slice(2), text: '' };
    if (k.t !== 'link' || k.auto || !k.href || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(k.href)) return k;
    const [to, hash] = k.href.split(/#(.*)/s), e = index.resolve(decodeLink(to), path);
    if (!e) return k;
    if (e.kind === 'file') return { ...k, href: 'chizu:blob/' + e.id };
    const text = tokensText(k.children), plain = k.children.every((x) => x.t === 'text') && !/[|[\]\n]/.test(text), name = index.shortName(e), part = hash ? decodeLink(hash) : '';
    return plain && !/[|[\]#^]/.test(name) ? { t: 'wiki', target: name, ...(part.startsWith('^') ? { block: part.slice(1) } : part ? { heading: part } : {}), ...(text && text !== name ? { alias: text } : {}), text } : k;
  });
}
// 行內 token 逐個換掉；沒有變的字串不動（不重寫就不會改到使用者的寫法）
function mapInline(b, quick, fn) {
  const one = (s) => {
    if (typeof s !== 'string' || !quick.test(s)) return s;
    let changed = false;
    const run = (list) => list.map((k) => { const n = fn(k); if (n !== k) { changed = true; return n; } return k.children ? { ...k, children: run(k.children) } : k; }), out = run(inlineTokens(s));
    return changed ? tokensToInline(out) : s;
  };
  if (RICH_TYPES.has(b.type)) b.content = one(b.content); else if (b.type === 'table') b.rows = b.rows.map((r) => r.map(one)); else if (b.type === 'image') b.caption = one(b.caption);
}
function eachInline(blocks, fn) {
  const one = (s) => { if (typeof s !== 'string' || !/#|\[\[/.test(s)) return; const run = (list) => { for (const k of list) { fn(k); if (k.children) run(k.children); } }; run(inlineTokens(s)); };
  walk(blocks, (b) => { if (RICH_TYPES.has(b.type)) one(b.content); else if (b.type === 'table') b.rows.forEach((r) => r.forEach(one)); else if (b.type === 'image') one(b.caption); });
}
// 第一行大標題和檔名一樣：App 上面已經有標題，內文不重複顯示，匯出時再加回去
const isTitle = (b, title) => b?.type === 'heading' && b.level === 1 && !b.anchor && !b.folded && !b.color && !b.bg && !b.align && tokensText(inlineTokens(b.content)).trim() === title;

// ── 寫出去 ──

export function objectsToVault(objects, opts = {}) {
  const ex = new Exporter(objects, opts), files = {}, used = new Set();
  const put = (path, data, id) => { files[path] = data; opts.ids?.set(path, id); for (let d = dirOf(path); d; d = dirOf(d)) used.add(d); };
  for (const n of ex.notes) put(ex.paths.get(n.id), ex.note(n), n.id);
  for (const f of eventFiles(objects.events || [], { tz: opts.tz, taken: ex.taken, nameOf: (id) => ex.linkName(id) })) put(f.path, f.text, f.id);
  for (const a of ex.attachments) if (a.bytes) put(ex.paths.get(a.id), a.bytes, a.id); else ex.warn(ex.paths.get(a.id), '這個附件沒有內容，沒有寫出來');
  for (const p of ex.folderPaths.values()) if (!used.has(p)) files[p + '/'] = new Uint8Array(0);
  return files;
}
export function linkResolver(objects) {
  const ex = new Exporter(objects);
  return (name, from) => { const e = ex.find(name, from); return e ? ex.byId.get(e.id) : null; };
}

class Exporter {
  constructor({ notes = [], folders = [], attachments = [] }, { attachmentFolder = '附件', onWarn } = {}) {
    this.notes = notes; this.attachments = attachments; this.warn = (path, message) => onWarn?.({ path, message });
    this.byId = new Map([...notes, ...attachments].map((o) => [o.id, o])); this.paths = new Map(); this.folderPaths = folderPaths(folders);
    const taken = this.taken = new Set();
    // 附件跟著所在的資料夾改名
    const homes = new Map(folders.filter((f) => f.vault?.path).map((f) => [f.vault.path, this.folderPaths.get(f.id)])), follow = (path) => { for (let d = dirOf(path); d; d = dirOf(d)) if (homes.has(d)) return joinDir(homes.get(d), path.slice(d.length + 1)); return path; };
    for (const a of attachments) this.paths.set(a.id, uniquePath(a.path ? follow(safePath(a.path)) : joinDir(attachmentFolder, fileTitle(a.name, '附件')), taken));
    const spot = (n) => { const old = n.vault?.path || '', ext = baseOf(old).slice(stemOf(old).length) || '.md'; return joinDir(this.folderPaths.get(n.folderId) || '', (old && stemOf(old) === n.title ? n.title : fileTitle(n.title)) + ext); };
    // 沒改名、沒搬家的先放回原位，新的筆記遇到同名才加編號
    for (const n of notes) if (n.vault?.path === spot(n)) this.paths.set(n.id, uniquePath(n.vault.path, taken));
    for (const n of notes) if (!this.paths.has(n.id)) this.paths.set(n.id, uniquePath(spot(n), taken));
    const entry = (o, path) => ({ path, id: o.id, kind: o.kind === 'note' ? 'note' : 'file', aliases: o.aliases });
    this.index = new LinkIndex([...notes, ...attachments].map((o) => entry(o, this.paths.get(o.id))));
    this.moved = notes.some((n) => n.vault?.path && n.vault.path !== this.paths.get(n.id)) || attachments.some((a) => a.path && a.path !== this.paths.get(a.id));
    this.old = this.moved ? new LinkIndex([...notes.filter((n) => n.vault?.path).map((n) => entry(n, n.vault.path)), ...attachments.filter((a) => a.path).map((a) => entry(a, a.path))]) : this.index;
    this.titles = new Map(); for (const n of notes) if (!this.titles.has(n.title)) this.titles.set(n.title, n.id);
    this.refs = new Set(); this.homes = new Map(); this.anchors = new Map();
    for (const n of notes) walk(n.blocks, (b) => { this.homes.set(b.id, n.id); if (b.anchor) this.anchors.set(b.id, b.anchor); if (b.type === 'synced' && b.blockId) this.refs.add(b.blockId); for (const s of b.type === 'table' ? b.rows.flat() : [b.content]) if (typeof s === 'string' && s.includes('((b_')) for (const m of s.matchAll(/\(\((b_[A-Za-z0-9_-]{1,64})\)\)/g)) this.refs.add(m[1]); });
  }
  entryOf(id) { return this.byId.has(id) && this.paths.has(id) ? { path: this.paths.get(id), id, kind: this.byId.get(id).kind === 'note' ? 'note' : 'file' } : null; }
  linkName(id) { const e = this.entryOf(id); return e ? this.index.shortName(e) : null; }
  // 這個名字原本指誰：改過名的要用舊的位置查，才知道使用者指的是哪一則
  find(name, from) {
    const now = this.index.resolve(name, from ? this.paths.get(from.id) : ''), before = this.moved && from?.vault?.path ? this.old.resolve(name, from.vault.path) : null, title = this.titles.get(name);
    return before || now || (title ? this.entryOf(title) : null);
  }

  // ── 一則筆記 ──
  note(n) {
    const src = n.vault?.text;
    if (typeof src !== 'string') return this.fresh(n);
    try { return this.patched(n, src); } catch { return this.fresh(n); }
  }
  // 整則重寫
  fresh(n) {
    const v = n.vault || {}, blocks = this.withTitle(n), body = this.md(n, blocks), head = this.head(n, v.yaml);
    return this.finish(v, head + (head && body ? '\n' : '') + body);
  }
  finish(v, text) { return (v.bom ? '\uFEFF' : '') + (v.crlf ? text.replace(/\n/g, '\r\n') : text); }
  withTitle(n, was) {
    const blocks = (n.blocks || []).map((b) => this.asWritten(b));
    if (!n.vault?.h1) return blocks;
    const same = was && isTitle(was, n.title);
    return [newBlock('heading', { level: 1, content: same ? was.content : tokensToInline([{ t: 'text', text: n.title }]) }), ...blocks];
  }
  // 區塊引用寫回原本的代號；被引用的那一塊刪掉了，也照原本寫的代號留著
  asWritten(b) {
    if (b.type === 'columns') return { ...b, cols: (b.cols || []).map((c) => ({ ...c, blocks: (c.blocks || []).map((x) => this.asWritten(x)) })) };
    if (b.type !== 'synced') return b;
    const { code, ...rest } = b;
    return { ...rest, blockId: this.anchors.get(b.blockId) || (this.homes.has(b.blockId) ? b.blockId : code || b.blockId) };
  }
  md(n, blocks, style = {}) {
    const at = (blobId) => { const e = this.entryOf(blobId); if (!e) { this.warn(this.paths.get(n.id), '有一個附件找不到，連結沒有寫成檔案'); return null; } return this.index.shortName(e); };
    return blocksToMd({ blocks: blocks.map((b) => this.outward(b, n)) }, { flavor: 'obsidian', frontmatter: false, title: false, asset: at, nameOf: (id) => this.linkName(id), blockHome: (id) => { const home = this.homes.get(id); return home && home !== n.id ? this.linkName(home) : ''; }, anchors: this.refs, ...style });
  }
  // App 裡的寫法 → 別的軟體看得懂的寫法：附件代號變路徑、連結名稱跟著改名
  outward(b, n) {
    const out = { ...b };
    if (b.type === 'columns') { out.cols = (b.cols || []).map((c) => ({ ...c, blocks: (c.blocks || []).map((x) => this.outward(x, n)) })); return out; }
    const path = (id) => { const e = this.entryOf(id); return e ? e.path : null; };
    if (b.type === 'gallery') out.items = (b.items || []).map((x) => { const p = x.blobId && path(x.blobId); if (!p) return x; const { blobId, ...rest } = x; return { ...rest, url: p }; });
    if (b.type === 'model3d' && b.blobId && path(b.blobId)) { out.url = path(b.blobId); out.blobId = null; }
    if ((b.type === 'ref' || b.type === 'synced') && this.linkName(b.to) && !(b.target && this.index.resolve(b.target, this.paths.get(n.id))?.id === b.to)) out.target = this.linkName(b.to);
    mapInline(out, /\[\[|chizu:blob\//, (k) => {
      if (k.t === 'link' && /^chizu:blob\//.test(k.href || '')) { const p = path(k.href.slice(11)); return p ? { ...k, href: p } : k; }
      const e = (k.t === 'wiki' || k.t === 'embed') && k.target && this.renamed(k.target, n);
      if (!e) return k;
      const name = this.index.shortName(e), plain = k.t === 'wiki' && !k.alias && !k.heading && !k.block && k.target === this.byId.get(e.id).title;
      return { ...k, target: name, ...(plain && k.target !== name ? { alias: k.target } : {}) };      // 標題裡有不能當檔名的字：畫面上還是顯示原本的標題
    });
    return out;
  }
  // 這個連結照原樣寫出去會指錯：回它現在的位置；不用改就回 null
  renamed(name, n) {
    const e = this.find(name, n);
    return !e || this.index.resolve(name, this.paths.get(n.id))?.id === e.id ? null : this.entryOf(e.id);
  }

  // ── 開頭的屬性 ──
  head(n, yaml) {
    let old = {};
    if (typeof yaml === 'string') { try { old = parseYaml(yaml) || {}; } catch { old = null; } }
    if (old === null || !isMap(old)) return `---\n${yaml}${yaml.endsWith('\n') || !yaml ? '' : '\n'}---\n`;      // 看不懂的屬性原樣寫回，不去動它
    const fix = (v) => (typeof v === 'string' ? v.replace(/(\[\[)([^\]|#]+)/g, (all, open, name) => { const e = this.renamed(name, n); return open + (e ? this.index.shortName(e) : name); }) : Array.isArray(v) ? v.map(fix) : v);
    const own = Object.fromEntries(Object.entries(isMap(n.customProperties) ? n.customProperties : {}).map(([k, v]) => [k, this.moved ? fix(v) : v])), inline = new Set(), out = {}, keys = Object.keys(old), had = keys.filter((k) => TAG_KEY.test(k)).flatMap((k) => tagList(old[k]));
    eachInline(n.blocks || [], (k) => { if (k.t === 'tag') inline.add(k.target); });
    const tags = (n.tags || []).filter((t) => had.includes(t) || !inline.has(t)), aliases = [...(n.aliases || [])], file = stemOf(this.paths.get(n.id));
    if (file !== n.title && n.title && !aliases.includes(n.title)) aliases.push(n.title);       // 標題放不進檔名：當別名，別的軟體才搜得到
    let tagged = false, named = false;
    for (const k of keys) {
      if (TAG_KEY.test(k)) { if (!tagged && (tags.length || !had.length)) out[k] = sameSet(had, tags) ? old[k] : tags; tagged = true; }
      else if (ALIAS_KEY.test(k)) { const was = aliasList(old[k]); if (!named && (aliases.length || !was.length)) out[k] = sameSet(was, aliases) ? old[k] : aliases; named = true; }
      else if (Object.hasOwn(own, k)) out[k] = own[k];
    }
    if (!tagged && tags.length) out.tags = tags;
    if (!named && aliases.length) out.aliases = aliases;
    for (const [k, v] of Object.entries(own)) if (!(k in out) && v !== undefined) out[k] = v;
    if (n.cover && this.entryOf(n.cover) && !Object.keys(out).some((k) => COVER_KEY.test(k))) out.cover = `[[${this.linkName(n.cover)}]]`;
    if (typeof yaml === 'string' && sameValue(old, out)) return `---\n${yaml}${yaml && !yaml.endsWith('\n') ? '\n' : ''}---\n`;
    if (!Object.keys(out).length) return '';
    const text = typeof yaml === 'string' ? patchYaml(yaml, out) : toYaml(out);
    return `---\n${text}${text.endsWith('\n') ? '' : '\n'}---\n`;
  }

  // ── 只改有變的段落 ──
  patched(n, src) {
    const v = n.vault, plain = src.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), doc = readDoc(src, this.old, v.path || ''), segs = doc.segments, now = this.withTitle(n, doc.blocks[0]);
    const top = plain.slice(0, segs.head), oldHead = this.head(n, doc.frontmatterText ?? undefined), sameHead = typeof doc.frontmatterText === 'string' ? oldHead === `---\n${doc.frontmatterText}${doc.frontmatterText && !doc.frontmatterText.endsWith('\n') ? '\n' : ''}---\n` : !oldHead;
    const parts = joinSegments(segs), a = parts.flatMap((p) => p.blocks.map(signature)), b = now.map(signature), hit = align(a, b);
    // 整段都沒變、裡面的連結也還指到同一個地方，才照抄原文
    let k = 0;
    for (const p of parts) { const from = k; k += p.blocks.length; p.at = p.blocks.length ? hit[from] : -1; p.keep = p.blocks.length ? p.at >= 0 && p.blocks.every((x, i) => hit[from + i] === p.at + i) && !this.stale(p, now, n) : true; }
    parts.forEach((p, i) => { const next = now[p.at + p.blocks.length]; if (p.keep && p.blocks.length && (next?.indent || 0) > 0 && !parts.some((q, j) => j > i && q.keep && q.at === p.at + p.blocks.length)) p.keep = false; });
    if (sameHead && parts.every((p) => p.keep) && a.length === b.length) return src;
    // 保險：接好的檔案讀回來要和筆記一樣。對不上就把那附近也改用重寫的，一步步放寬；真的不行才整則重寫
    const read = (text) => readDoc(text, this.index, this.paths.get(n.id)).blocks, want = read(this.md(n, now)).map(signature), style = listStyle(segs.lines);
    for (const how of [{ snug: true, ...style }, { snug: false, ...style }, { snug: false }]) for (let again = 6; again; again--) {
      const body = this.stitch(parts, now, segs.lines, n, how), text = (sameHead ? top : oldHead + (body.startsWith('\n') || !body ? '' : '\n')) + body, got = read(text), sigs = got.map(signature);
      if (sigs.length === want.length && sigs.every((s, i) => s === want[i] || s === b[i])) return this.finish(v, text);
      // 用到它的那一段被刪掉了：連結定義也一起拿掉，不然會變成一段沒頭沒尾的字
      const idle = parts.filter((p) => p.keep && !p.blocks.length && got.some((x) => x.type === 'raw' && x.content === p.text.trim()));
      const off = sigs.findIndex((s, i) => s !== want[i] && s !== b[i]), at = off < 0 ? Math.min(sigs.length, want.length) : off;
      const loose = idle.length ? idle : parts.filter((p) => p.keep && p.blocks.length && p.at <= at + 1 && p.at + p.blocks.length >= at);
      if (!loose.length) break;
      for (const p of loose) p.keep = false;
    }
    return this.fresh(n);
  }
  stale(p, now, n) {
    let need = false;                                    // 別的筆記引用了這個區塊，但原文還沒有代號
    walk(now.slice(p.at, p.at + p.blocks.length), (b) => { if (this.refs.has(b.id) && !b.anchor && !p.text.includes('^' + b.id.replace(/^b_/, 'b-'))) need = true; });
    if (need || !this.moved) return need;
    const from = this.paths.get(n.id);                   // 改名、搬家之後，原本的連結會不會指錯
    return this.links(p.text).some((t) => { const was = this.old.resolve(t, n.vault.path)?.id; return was && this.index.resolve(t, from)?.id !== was; });
  }
  links(text) { return [...text.matchAll(/\[\[([^\]|#]+)|\]\(\s*<?([^)\s>#]+)/g)].map((m) => (m[1] ? m[1].trim() : decodeLink(m[2]))).filter((t) => !/^[a-z][a-z0-9+.-]*:/i.test(t)); }
  stitch(parts, now, lines, n, { snug, ...style }) {
    const chunks = [];                                   // from、to：照抄的原文是第幾行到第幾行；重寫的沒有
    let at = 0, gone = [];                               // gone：前面剛被換掉的那幾段
    const number = () => lastNumber(chunks[chunks.length - 1]?.text);
    const fresh = (to) => { if (to > at) { chunks.push({ text: this.md(n, now.slice(at, to), { ...style, ...(gone.length ? markOf(gone[0].text) : {}), after: number() }), ...(gone.length && snug ? { from: gone[0].from, to: gone[gone.length - 1].to } : {}) }); at = to; } };
    parts.forEach((p, i) => {
      if (!p.keep) { gone.push(p); return; }
      if (p.blocks.length) fresh(p.at);
      const text = lines.slice(p.from, p.to).join('\n') + '\n';
      chunks.push({ text: p.blocks.length ? renumber(text, now[p.at], number(), lastNumber(parts[i - 1]?.text)) : text, from: p.from, to: p.to });
      if (p.blocks.length) { at = p.at + p.blocks.length; gone = []; }
    });
    fresh(now.length);
    let out = lines.slice(0, parts[0]?.from ?? 0).map((l) => l + '\n').join('');
    chunks.forEach((c, i) => {
      const prev = chunks[i - 1], gap = prev?.to !== undefined && c.from !== undefined ? lines.slice(prev.to, c.from) : prev && ITEM.test(c.text) && lastItem(prev.text) ? [] : [''];
      if (prev) out += gap.every((l) => !l.trim()) ? gap.map((l) => l + '\n').join('') : '\n';
      out += c.text;
    });
    const last = chunks[chunks.length - 1];
    if (last?.to === undefined || last.to !== parts[parts.length - 1].to) return out;
    return last.to < lines.length ? out + lines.slice(last.to).join('\n') : out.replace(/\n$/, '');
  }
}
// ── 接在原本的清單中間：符號、縮排、編號都照原檔的習慣 ──
const ITEM = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/;
const lastItem = (text) => { const l = String(text || '').split('\n').filter((x) => /^\S/.test(x)).pop(); return l && ITEM.test(l) ? l : ''; };
const lastNumber = (text) => { const m = /^(\d{1,9})([.)])/.exec(lastItem(text)); return m ? { ordered: true, n: +m[1], delim: m[2] } : null; };
function renumber(text, block, prev, was) {
  const m = /^(\d{1,9})([.)])/.exec(text);
  if (!m || block.type === 'bullet') return text;
  const n = block.start ?? block.ordered ?? (prev ? (was && was.n === +m[1] ? prev.n : prev.n + 1) : 1);      // 全部寫 1. 的人照樣全部寫 1.
  return n === +m[1] ? text : n + text.slice(m[1].length);
}
function listStyle(lines) {
  const bullet = lines.map((l) => /^[ \t]*([-*+])[ \t]+\S/.exec(l)?.[1]).find(Boolean), deep = lines.map((l) => /^(\t| {4})(?:[-*+]|\d{1,9}[.)])[ \t]/.exec(l)?.[1]).find(Boolean), two = lines.some((l) => /^ {2,3}(?:[-*+]|\d{1,9}[.)])[ \t]/.test(l));
  return { bullet, indent: two ? '' : deep, ...markOf(lines.find((l) => /^[ \t]*\d{1,9}[.)][ \t]/.test(l))) };
}
// 被換掉的那一項原本用什麼符號，就繼續用
const markOf = (text) => { const m = /^[ \t]*(?:([-*+])|\d{1,9}([.)]))[ \t]/.exec(text || ''); return !m ? {} : m[1] ? { bullet: m[1] } : { delim: m[2] }; };
function folderPaths(folders) {
  const byId = new Map(folders.map((f) => [f.id, f])), out = new Map(), taken = new Set();
  const run = (f, depth) => { if (out.has(f.id)) return out.get(f.id); const up = f.parentId && byId.get(f.parentId) && depth < 60 ? run(byId.get(f.parentId), depth + 1) : ''; if (out.has(f.id)) return out.get(f.id); const p = uniquePath(joinDir(up, f.vault && baseOf(f.vault.path) === f.title ? f.title : fileTitle(f.title, '未命名資料夾')), taken); out.set(f.id, p); return p; };
  for (const f of folders) run(f, 0);
  return out;
}
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

// 屬性註解只是下一個區塊的附註，要跟著它一起保留或重寫；連結定義這種別段還會用到的，自己一段永遠保留
function joinSegments({ lines, list }) {
  const out = [];
  let from = null;
  for (const s of list) {
    const text = lines.slice(s.from, s.to).join('\n');
    if (!s.blocks.length && /^\s*<!-- chizu \{/.test(text)) { from ??= s.from; continue; }
    const start = s.blocks.length && from !== null ? from : s.from;
    if (s.blocks.length) from = null;
    out.push({ from: start, to: s.to, blocks: s.blocks, text: lines.slice(start, s.to).join('\n') });
  }
  return out;
}
// 兩個區塊「內容一樣」：不看代號，也不看等於預設值的欄位（編輯器可能會補上）
function signature(b) {
  const f = changedFields(b);
  if (b.type === 'columns') f.cols = (b.cols || []).map((c) => ({ w: c.w, blocks: (c.blocks || []).map(signature) }));
  for (const k of Object.keys(f)) if (f[k] === null || f[k] === '' || f[k] === false || (Array.isArray(f[k]) && !f[k].length)) delete f[k];
  return JSON.stringify([b.type, b.indent || 0, ...Object.keys(f).sort().map((k) => [k, f[k]])]);
}
// 最長共同子序列：a 的第 i 個對到 b 的第幾個（沒有就是 -1）
function align(a, b) {
  const hit = new Array(a.length).fill(-1);
  let s = 0, ea = a.length, eb = b.length;
  while (s < ea && s < eb && a[s] === b[s]) { hit[s] = s; s++; }
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) hit[--ea] = --eb;
  const n = ea - s, m = eb - s;
  if (!n || !m || n * m > 4e6) return hit;
  const w = m + 1, t = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = a[s + i] === b[s + j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  for (let i = 0, j = 0; i < n && j < m;) { if (a[s + i] === b[s + j]) { hit[s + i] = s + j; i++; j++; } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++; else j++; }
  return hit;
}

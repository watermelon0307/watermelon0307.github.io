// 筆記的資料：摘要、縮圖、資料夾樹、每日筆記、雙向連結、改名時一起改連結。畫面、工具、其他模組都從這裡拿。
import { computed } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, canSearchLocally } from '../../core/registry.mjs';
import { snapshot } from '../../core/versions.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { newBlock, walk, blocksToText, cloneBlocks, RICH_TYPES } from '../../fmt/blocks.mjs';
import { inlineTokens, inlineText } from '../../fmt/inline.mjs';
import { NOTE_TYPES, startOf, typeInfo } from './types.mjs';

// 物件不會被就地修改，用物件本身當鑰匙記住算過的結果
const memo = (fn) => { const m = new WeakMap(); return (o) => { if (!o) return fn({}); let v = m.get(o); if (v === undefined) m.set(o, v = fn(o)); return v; }; };
export const textOf = memo((o) => blocksToText(o.blocks || []));

// ── 清單上看得到的 ──
const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim(), low = (s) => String(s || '').trim().toLowerCase();
// 照格子填的那幾種，格子的小標不是自己寫的字，不拿來當摘要和名字
let seeds; const seed = (t) => (seeds ||= new Set(['今天的三件好事', '今天想做的', '今天發生的事', '明天記得', ...NOTE_TYPES.flatMap((x) => blocksToText(x.blocks?.() || []).split('\n').map(squash))].filter(Boolean))).has(t);
export function excerptOf(blocks, title, max = 140) {
  const say = [], heads = []; let n = 0, first = true;
  walk(blocks || [], (b) => { if (b.type === 'columns') return; const t = squash(blocksToText([b.cols ? { ...b, cols: [] } : b])); if (!t || seed(t)) return; if (first && t === squash(title)) { first = false; return; } first = false; if (b.type === 'heading') { heads.push(t); return; } say.push(t); n += t.length + 1; if (n > max) return 'stop'; });
  return (say.length ? say : heads).join(' ').slice(0, max);
}
// 沒寫標題的，用第一句話當名字
export const nameOf = (o) => (o?.title || '').trim() || (o?.secret ? '上鎖的筆記' : squash(o?.excerpt || excerptOf(o?.blocks)).split(/[。！？!?\n]/)[0].slice(0, 28)) || (isBlank(o || {}) ? '還沒寫的筆記' : `還沒寫的${typeInfo(o).id === 'normal' ? '筆記' : typeInfo(o).name}`);
export const isBlank = (o) => !(o.title || '').trim() && !o.cover && !o.secret && !(o.blocks || []).some((b) => (b.type === 'paragraph' ? (b.content || '').trim() : true) && !(b.type === 'checkbox' && !(b.content || '').trim()));
export const imageOf = memo((o) => { if (o.cover) return { id: o.cover }; let hit = null; walk(o.blocks || [], (b) => { const x = b.type === 'image' ? b : b.type === 'gallery' ? b.items?.[0] : null; if (x && (x.blobId || /^(https:|data:image)/.test(x.url || ''))) { hit = x.blobId ? { id: x.blobId } : { url: x.url }; return 'stop'; } }); return hit; });
export const progressOf = memo((o) => { let done = 0, total = 0; walk(o.blocks || [], (b) => { if (b.type === 'checkbox' && (b.content || '').trim()) { total++; if (b.checked) done++; } }); return total ? { done, total } : null; });

// ── 資料夾 ──
const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || titleOf(a).localeCompare(titleOf(b), 'zh-Hant');
export const folders = computed(() => {
  const all = store.all('folder', { archived: false }), ids = new Set(all.map((f) => f.id)), kids = new Map(), count = new Map(), out = []; for (const f of all) { const p = ids.has(f.parentId) ? f.parentId : null; kids.set(p, [...(kids.get(p) || []), f]); }
  for (const n of store.all('note', { archived: false })) if (n.folderId) count.set(n.folderId, (count.get(n.folderId) || 0) + 1);
  const seen = new Set(), run = (p, depth) => { for (const f of (kids.get(p) || []).sort(byOrder)) { if (seen.has(f.id)) continue; seen.add(f.id); out.push({ f, depth, kids: kids.get(f.id)?.length || 0, count: count.get(f.id) || 0 }); run(f.id, depth + 1); } }; run(null, 0);
  return { list: out, kids: (id) => (kids.get(id || null) || []).slice().sort(byOrder), count: (id) => count.get(id) || 0 };
});
export function folderPath(id) { const out = [], seen = new Set(); for (let f = store.peek(id); f && !f.deletedAt && !seen.has(f.id); f = store.peek(f.parentId)) { seen.add(f.id); out.unshift(f); } return out; }
export const isUnder = (id, root) => folderPath(id).some((f) => f.id === root);
// 先核對現有路徑與缺少的層級。直到真正寫入時，才在筆記的同一次交易補建資料夾。
export function folderTarget(name, allow) {
  const parts = String(name || '').split(/[/／]/).map(x => x.trim()).filter(Boolean);
  const direct = store.peek(name);
  const finish = (f, rest) => {
    const path = folderPath(f?.id);
    if (allow && f && (f.deletedAt || f.archived || !path.every(o => o.kind === 'folder' && !o.archived && allow(o))))
      throw Error('資料夾不開放使用');
    return { path, rest, label:[...path.map(titleOf), ...rest].join('/') };
  };
  if (direct?.kind === 'folder') return finish(direct, []);
  if (!parts.length) {
    if (name && allow) throw Error('請填寫資料夾名稱');
    return finish(null, []);
  }
  const all = store.all('folder', {archived:false});
  let parent = null;
  for (let i=0; i<parts.length; i++) {
    const key = low(parts[i]);
    const found = all.filter(f => low(f.title) === key && (parts.length === 1 || (f.parentId || null) === (parent?.id || null)));
    if (!found.length) return finish(parent, parts.slice(i));
    if (allow && found.length > 1) throw Error('有同名的資料夾，請指定完整路徑或編號');
    parent = found[0];
  }
  return finish(parent, []);
}

export function findFolder(name, { create, allow } = {}) {
  if (!name) return null;
  const { path, rest } = folderTarget(name, allow);
  if (!create && rest.length) return null;
  let parent = path.at(-1);
  for (const title of rest) parent = store.create('folder',{title, parentId:parent?.id || null});
  return parent || null;
}
// 刪資料夾：裡面的筆記和小資料夾移到上一層，不會跟著不見
export function dropFolder(id) { const f = store.peek(id); if (!f) return; store.tx(`刪除資料夾「${titleOf(f)}」`, () => { for (const n of store.where('note', (x) => x.folderId === id)) store.update(n.id, { folderId: f.parentId || null }, { keepTime: true }); for (const k of store.where('folder', (x) => x.parentId === id)) store.update(k.id, { parentId: f.parentId || null }); store.remove(id); }); }
export const tagsOf = computed(() => { const m = new Map(); for (const n of store.all('note', { archived: false })) for (const t of n.tags || []) m.set(t, (m.get(t) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant')); });

// ── 新的一篇 ──
export function makeNote({ title = '', blocks, type = 'normal', folderId = null, tags = [], ...rest } = {}, opts = {}) {
  const s = startOf(type), list = blocks?.length ? blocks : s.blocks(); const t = title || s.title?.() || '';
  return store.create('note', { title: t, type: type === 'normal' ? 'block_document' : type, blocks: list, folderId, tags, excerpt: excerptOf(list, t), ...(s.more?.() || {}), ...rest }, { label: `新增筆記${t ? `「${t}」` : ''}`, ...opts });
}
// 每日筆記：一天一篇。從 Obsidian 搬來的日記也是這樣存，會直接接上
export const dailyTitle = (d) => fmtDate(d) + (d.slice(0, 4) === today().slice(0, 4) ? '' : `・${d.slice(0, 4)}`);
export const dailies = computed(() => { const m = new Map(); for (const n of store.all('note', { archived: false })) if (n.type === 'journal' && n.date) m.set(n.date, n); return m; });
// 一打開先放什麼：設定裡可以選空白、三件好事、計畫和回顧，或照自己的一篇複製
function dailyStart() {
  const h = (content) => newBlock('heading', { level: 3, content }), b = (type = 'bullet') => newBlock(type, { content: '' }), way = settings.peek('notes.daily', 'blank'), src = way === 'note' && store.peek(settings.peek('notes.dailyFrom'));
  return way === 'three' ? [h('今天的三件好事'), b(), b(), b()] : way === 'plan' ? [h('今天想做的'), b('checkbox'), h('今天發生的事'), newBlock('paragraph'), h('明天記得'), b()] : src && !src.secret && !src.deletedAt ? cloneBlocks(src.blocks) : null;
}
export const daily = (date = today(), { create } = {}) => dailies.value.get(date) || (create ? keepFresh(makeNote({ type: 'journal', title: dailyTitle(date), date, blocks: dailyStart() })) : null);

// ── 雙向連結 ──
// 一篇連出去的：[[標題#段落|別名]]、連到物件的區塊、同步區塊、網址是 #/notes/… 的連結
const links = memo((o) => {
  const out = [], one = (s, b) => { if (typeof s !== 'string' || !s.includes('[')) return; const run = (l) => { for (const k of l) { if (k.t === 'wiki' && k.target) out.push({ name: low(k.target), block: b.id, content: s }); else if (k.t === 'link') { const m = /^#\/notes\/([\w-]+)/.exec(k.href || k.url || ''); if (m) out.push({ id: m[1], block: b.id, content: s }); } if (k.children) run(k.children); } }; run(inlineTokens(s)); };
  walk(o.blocks || [], (b) => { if (RICH_TYPES.has(b.type)) one(b.content, b); else if (b.type === 'table') b.rows?.forEach((r) => r.forEach((c) => one(c, b))); else if ((b.type === 'ref' || b.type === 'synced') && b.to) out.push({ id: b.to, block: b.id, ref: true }); });
  for (const f of ['note', 'description', 'desc', 'content']) if (typeof o[f] === 'string') one(o[f], { id: null });
  return out;
});
const index = computed(() => { const byName = new Map(), byId = new Map(), put = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); }; for (const o of store.everything()) { if (!canSearchLocally(o)) continue; for (const l of links(o)) put(l.id ? byId : byName, l.id || l.name, { from: o.id, ...l }); } return { byName, byId }; });
const namesOf = (o) => [o.title, ...(o.aliases || [])].map(low).filter(Boolean);
// 只解析傳入的筆記。範圍比對不建立全站索引。
export const noteReferences = note => ({ titles: namesOf(note), references: links(note) });
/** 連到這裡的 → [{ o, hits:[{ block, content }] }]，新的在前 */
export function backlinks(id) {
  const o = store.get(id); if (!o) return []; const { byName, byId } = index.value, by = new Map();
  for (const l of [...(byId.get(id) || []), ...namesOf(o).flatMap((n) => byName.get(n) || [])]) { if (l.from === id) continue; const x = by.get(l.from) || []; if (!x.some((h) => h.block === l.block)) x.push({ block: l.block, content: l.content }); by.set(l.from, x); }
  return [...by].map(([from, hits]) => ({ o: store.peek(from), hits })).filter((x) => x.o && !x.o.deletedAt).sort((a, b) => b.o.updatedAt.localeCompare(a.o.updatedAt));
}
/** 提到這個名字、但還沒連起來的段落。名字太短（一個字）就不找，會到處都是 */
export function mentions(id, max = 30) {
  const o = store.peek(id), names = canSearchLocally(o) ? namesOf(o).filter((n) => [...n].length >= 2) : []; if (!names.length) return []; const linked = new Set(backlinks(id).map((x) => x.o.id)), out = [];
  for (const n of store.all('note', { archived: false })) {
    if (n.id === id || n.secret || n.locked || linked.has(n.id)) continue; const t = textOf(n).toLowerCase(); if (!names.some((x) => t.includes(x))) continue;
    walk(n.blocks, (b) => { if (!RICH_TYPES.has(b.type)) return; const p = inlineText(b.content), l = p.toLowerCase(), name = names.find((x) => l.includes(x)); if (!name || (/^[\w ]+$/.test(name) && !new RegExp(`(^|[^\\w])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w])`).test(l))) return; const i = l.indexOf(name); out.push({ o: n, target: o, block: b.id, text: p, from: i, to: i + name.length }); return 'stop'; }); if (out.length >= max) break;
  }
  return out;
}
/** 把那一段裡的名字換成連結；原本在程式碼、連結裡的不動 */
export function linkMention(m, id) {
  const o = store.peek(id), n = store.peek(m.o.id); if (!canSearchLocally(o) || !canSearchLocally(n) || o.kind !== 'note' || n.kind !== 'note' || n.locked || n.archived || m.o !== n || m.target !== o) return false; const name = m.text.slice(m.from, m.to), to = titleOf(o); let done = false;
  const swap = (s) => { const parts = s.split(/(\[\[[^\]]*\]\]|\[[^\]]*\]\([^)]*\)|`[^`]*`|https?:\/\/\S+)/); return parts.map((p, i) => { if (done || i % 2) return p; const k = p.toLowerCase().indexOf(name.toLowerCase()); if (k < 0) return p; done = true; const was = p.slice(k, k + name.length); return `${p.slice(0, k)}[[${to}${was === to ? '' : '|' + was}]]${p.slice(k + name.length)}`; }).join(''); };
  const run = (l) => l.map((b) => (b.id === m.block && RICH_TYPES.has(b.type) ? { ...b, content: swap(b.content) } : b.cols ? { ...b, cols: b.cols.map((c) => ({ ...c, blocks: run(c.blocks) })) } : b)), blocks = run(n.blocks); if (!done) return false;
  store.update(n.id, { blocks, excerpt: excerptOf(blocks, n.title) }, { label: `連到「${to}」` }); return true;
}
/** 改了標題，別篇裡的 [[舊標題]] 一起改。回傳改了幾篇 */
export function renameLinks(id, from, to, allow = canSearchLocally) {
  const a = low(from); if (!a || !to?.trim() || a === low(to) || store.all('note').some((n) => n.id !== id && low(n.title) === a)) return 0; const { byName } = index.peek(), ids = [...new Set((byName.get(a) || []).map((l) => l.from))].filter(i => {
    const item = store.peek(i);
    return i !== id && item && !item.deletedAt && !item.secret && !item.locked && allow(item);
  }); if (!ids.length) return 0;
  const esc = from.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), re = new RegExp(`\\[\\[\\s*${esc}\\s*(?=[\\]|#^])`, 'gi'), safe = to.trim().replace(/[[\]|#^]/g, ' '), deep = (v) => (typeof v === 'string' ? (v.includes('[[') ? v.replace(re, () => '[[' + safe) : v) : Array.isArray(v) ? v.map(deep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)])) : v);
  store.update(id, { title: from.trim() }, { undo: false, keepTime: true });   // 名字和連結算同一步，復原時才不會只有連結回去、變成連不到
  store.tx(`改名，連同 ${ids.length} 篇裡的連結`, () => { store.update(id, { title: to.trim() }); for (const i of ids) { const o = store.peek(i), p = {}; for (const f of ['blocks', 'note', 'description', 'desc', 'content']) if (o[f]) { const v = deep(o[f]); if (JSON.stringify(v) !== JSON.stringify(o[f])) p[f] = v; } if (o.kind === 'note' && p.blocks) p.excerpt = excerptOf(p.blocks, o.title); if (Object.keys(p).length) store.update(i, p, { keepTime: true }); } });
  return ids.length;
}

// ── 內容的修改（工具和畫面共用）──
export function setBlocks(id, blocks, { label = '編輯筆記', merge } = {}) { const o = store.peek(id); if (!o) return null; snapshot(id, '編輯前'); return store.update(id, { blocks, excerpt: excerptOf(blocks, o.title) }, { label, merge: merge && merge + id }); }
// 整篇重寫時（原始碼、芝芝修改），沒動到的段落留著原本的代號：連過來的連結、連著的待辦才不會斷
export function keepIds(old, next) { const left = new Map(), key = (b) => b.type + '|' + (b.content || ''); for (const b of old) left.set(key(b), [...(left.get(key(b)) || []), b]); return next.map((b) => { const same = left.get(key(b))?.shift(); return same ? { ...b, id: same.id, ...(same.taskId ? { taskId: same.taskId } : {}) } : b; }); }
// 接在最後：原本最後一段是空的就用掉它
export function appendBlocks(id, add, { under, label = '寫進筆記' } = {}) {
  const o = store.peek(id); if (!o || !add.length) return null; const list = (o.blocks || []).slice(); let at = list.length;
  if (under) { const i = list.findIndex((b) => b.type === 'heading' && low(inlineText(b.content)).includes(low(under))); if (i >= 0) { at = i + 1; while (at < list.length && !(list[at].type === 'heading' && list[at].level <= list[i].level)) at++; } else list.push(newBlock('heading', { level: 2, content: under })), at = list.length; }
  while (at > 0 && list[at - 1].type === 'paragraph' && !(list[at - 1].content || '').trim()) { list.splice(at - 1, 1); at--; }
  list.splice(at, 0, ...add); return setBlocks(id, list, { label });
}
// 合併：照順序接成一篇，每篇的標題變成小標；原本的移到垃圾桶
export function mergeNotes(ids, title, allow = canSearchLocally) {
  const source = new Set(ids);
  const list = ids.map(id => store.peek(id));
  if (source.size < 2 || source.size !== ids.length || list.some(n =>
    n?.kind !== 'note' || n.deletedAt || n.secret || n.locked || !allow(n) || !Array.isArray(n.blocks))) return null;
  const name = title || nameOf(list[0]);
  const names = list.flatMap(n => [n.title, ...(n.aliases || [])]).filter(t => t && low(t) !== low(name));
  const blocks = list.flatMap((n, i) => [
    ...(n.title && (i || n.title !== name) ? [newBlock('heading', { level:2, content:n.title })] : []),
    ...cloneBlocks(n.blocks)
  ]);
  // 也保留由第三篇筆記指向原稿的關聯。外部物件不用跟著改，原稿放回時可照原樣使用。
  const links = list.flatMap(n => store.linksOf(n.id)).filter(l => !source.has(l.id) && allow(store.peek(l.id)));
  return store.tx(`合併 ${list.length} 篇筆記`, () => {
    const n = makeNote({ title:name, aliases:[...new Set(names)], tags:[...new Set(list.flatMap(x => x.tags || []))],
      folderId:list[0].folderId, blocks });
    for (const l of links) store.link(n.id, l.id, l.rel);
    store.remove(ids);
    return store.peek(n.id);
  });
}
export const filesBlocks = (files) => files.map((f) => { const title = (f.name || '').replace(/\.[^.]+$/, ''), m = f.mime || f.type || ''; return /^image\//.test(m) ? newBlock('image', { blobId: f.id, caption: '' }) : /^audio\//.test(m) ? newBlock('audio', { blobId: f.id, title }) : /^video\//.test(m) ? newBlock('video', { blobId: f.id, title }) : newBlock('file', { blobId: f.id, name: f.name || '檔案', size: f.size || 0, mime: m }); });
// 一段文字裡的待辦區塊，還沒放進待辦清單的
export const looseTodos = (o) => { const out = []; walk(o.blocks || [], (b) => { if (b.type === 'checkbox' && !b.checked && !b.taskId && inlineText(b.content).trim()) out.push(b); }); return out; };
export function todosToTasks(id, extra = {}) {
  const o = store.peek(id), list = o ? looseTodos(o) : []; if (!list.length) return 0; const map = new Map();
  store.tx(`把 ${list.length} 件放進待辦`, () => { for (const b of list) { const t = store.create('task', { title: inlineText(b.content).trim(), due: b.due || null, links: [{ to: id, rel: '來源' }], ...extra }); map.set(b.id, t.id); } const run = (l) => l.map((b) => (map.has(b.id) ? { ...b, taskId: map.get(b.id) } : b.cols ? { ...b, cols: b.cols.map((c) => ({ ...c, blocks: run(c.blocks) })) } : b)); store.update(id, { blocks: run(o.blocks) }, { keepTime: true }); }); return list.length;
}
export const wordsText = (t) => { const cjk = (t.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length, en = (t.replace(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, ' ').match(/[A-Za-z0-9À-ɏ]+(?:['’-][A-Za-z0-9]+)*/g) || []).length, n = cjk + en; return { n, minutes: Math.max(1, Math.round(cjk / 400 + en / 220)) }; };
const dayOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export function groupByDay(list, key) {
  const now = new Date(), T = dayOf(now), out = [];
  for (const n of list) { const at = new Date(n[key] || now), k = Math.round((T - dayOf(at)) / 864e5), name = k <= 0 ? '今天' : k === 1 ? '昨天' : k < 7 ? '這一週' : k < 30 ? '這個月' : at.getFullYear() === now.getFullYear() ? `${at.getMonth() + 1} 月` : `${at.getFullYear()} 年`, g = out[out.length - 1]; if (g?.name === name) g.items.push(n); else out.push({ name, items: [n] }); }
  return out;
}
// 剛開的新筆記一個字都沒寫就離開：不留下空的一篇。只看「這次開的」，以前就在的空白筆記不會被動到
const fresh = new Map(), sig = (o) => (o.title || '') + JSON.stringify(o.blocks, (k, v) => (k === 'id' ? undefined : v));
export const keepFresh = (o) => { if (o) fresh.set(o.id, sig(o)); return o; };
export function dropBlank(id) { const o = store.peek(id), was = fresh.get(id); if (!was) return; fresh.delete(id); if (o && !o.deletedAt && !o.cover && (sig(o) === was || isBlank(o)) && !store.linksOf(id).length) store.destroy([id]); }

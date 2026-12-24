// 對一則或好幾則筆記做的事：移動、標籤、合併、拆分、找重複、改名。都是一步可以復原。
import { store } from '../../core/store.mjs';
import { snapshot } from '../../core/versions.mjs';
import { fmtDate, dateOf } from '../../core/time.mjs';
import { blockId } from '../../core/id.mjs';
import { cloneBlocks, inlineText } from '../../fmt/blocks.mjs';
import { blockText } from '../../text/diff.mjs';
import { nameOf, wordsOf, excerptOf, cleanTags, paragraph, blocksOf, isSealed, homeOf, eachBlock } from './data.mjs';
import { renameLinks } from './links.mjs';
import { followName } from './todo.mjs';

const many = (ids) => [].concat(ids).map((id) => store.peek(id)).filter((n) => n && !n.deletedAt);
const how = (list, one, more) => (list.length === 1 ? one : more(list.length));
const quote = (n, max = 20) => { const t = nameOf(n); return `「${[...t].length > max ? [...t].slice(0, max).join('') + '…' : t}」`; };

export function moveTo(ids, folderId) { const l = many(ids); store.tx(how(l, '移動筆記', (n) => `移動 ${n} 則筆記`), () => l.forEach((n) => store.update(n.id, { folderId: folderId || null }, { keepTime: true }))); return l.length; }
export function addTags(ids, tags) { const l = many(ids), add = cleanTags(tags); store.tx('加標籤', () => l.forEach((n) => store.update(n.id, { tags: cleanTags([...(n.tags || []), ...add]) }, { keepTime: true }))); return l.length; }
export function dropTag(ids, tag) { const l = many(ids); store.tx('拿掉標籤', () => l.forEach((n) => store.update(n.id, { tags: (n.tags || []).filter((t) => t !== tag) }, { keepTime: true }))); }
export function pin(ids, on) { const l = many(ids); store.tx(on ? '釘選' : '取消釘選', () => l.forEach((n) => store.update(n.id, { pinned: on }, { keepTime: true }))); }
export function archive(ids, on = true) { const l = many(ids); store.tx(on ? '封存' : '取消封存', () => l.forEach((n) => store.update(n.id, { archived: on, ...(on && { pinned: false }) }, { keepTime: true }))); return l.length; }
export const trash = (ids) => { const l = many(ids); return store.remove(l.map((n) => n.id), { label: how(l, l[0] ? `刪除${quote(l[0])}` : '刪除', (n) => `刪除 ${n} 則筆記`) }); };
/** 換名字，並把別則裡寫著舊名字的 [[連結]] 一起改。回傳改了幾則的連結 */
export function rename(id, title, from = store.peek(id)?.title) {
  let n = 0; const next = String(title).trim();
  store.tx('改名', () => { if (store.peek(id).title !== next) store.update(id, { title: next }); followName(id, from); n = renameLinks(from, next); });
  return n;
}

// ---------- 名稱不要重複，[[ ]] 才指得到對的那一則 ----------
export function freeTitle(title, hint = '') {
  const used = new Set(store.all('note').map((n) => (n.title || '').trim().toLowerCase())), clean = title.replace(/[[\]|#^\n]/g, ' ').replace(/\s+/g, ' ').trim() || '沒有標題';
  if (!used.has(clean.toLowerCase())) return clean;
  if (hint && !used.has(`${clean}（${hint}）`.toLowerCase())) return `${clean}（${hint}）`;
  for (let i = 2; ; i++) if (!used.has(`${clean} ${i}`.toLowerCase())) return `${clean} ${i}`;
}

// ---------- 批註跟著段落走 ----------
const idsIn = (blocks) => { const l = []; eachBlock(blocks, (b) => l.push(b.id)); return l; };
/** 區塊換了新編號（再做一份、合併時留著原本的）：順序一樣，照順序對回去 */
const follow = (said, from, to) => { if (!said?.length) return []; const now = idsIn(to), at = new Map(idsIn(from).map((id, i) => [id, now[i]])); return said.map((c) => ({ ...c, b: at.get(c.b) || c.b })); };

// ---------- 合併 ----------
const heading = (content, level = 2) => ({ id: blockId(), type: 'heading', level, content, indent: 0 });
/** 合成一則：每一段前面標出是哪一則來的。keep：原本的留著（連回去）；不留就進垃圾桶，別則的連結改指到新的這一則 */
export async function mergeNotes(ids, { title, keep = false } = {}) {
  const list = many(ids).filter((n) => !isSealed(n)).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  if (list.length < 2) throw new Error('要選兩則以上沒有上鎖的筆記，才能合併。');
  const parts = [];
  const said = [];
  for (const n of list) { const blocks = await blocksOf(n), mine = keep ? cloneBlocks(blocks) : blocks; parts.push([n, mine]); said.push(...follow(n.comments, blocks, mine)); }
  const name = (title || '').trim() || nameOf(list[0]);
  const blocks = parts.flatMap(([n, body]) => [heading(keep ? `[[${nameOf(n)}]]` : nameOf(n)), paragraph(`*${fmtDate(dateOf(n.createdAt), { year: true })}*`), ...body]);
  return store.tx(`合併 ${list.length} 則筆記`, () => {
    if (!keep) store.remove(list.map((n) => n.id));
    const made = store.create('note', { type: 'block_document', title: name, folderId: homeOf(list[0]), tags: cleanTags(list.flatMap((n) => n.tags || [])), icon: list[0].icon || null, color: list[0].color || null, blocks, excerpt: excerptOf(blocks), ...(said.length && { comments: said }), sources: list.map((n) => ({ id: n.id, title: nameOf(n), createdAt: n.createdAt })), links: list.flatMap((n) => n.links || []).filter((l, i, a) => !list.some((n) => n.id === l.to) && a.findIndex((x) => x.to === l.to && x.rel === l.rel) === i) });
    if (!keep) for (const n of list) if (n.title && n.title !== name) renameLinks(n.title, name, { keepWords: true });
    return made;
  });
}

// ---------- 拆分 ----------
const textOf = (b) => inlineText(b.content || '').trim();
/** 這則可以照哪一層標題拆、會拆成哪幾則：[{ level, titles }] */
export function splitChoices(blocks) {
  const heads = (blocks || []).filter((b) => b.type === 'heading' && textOf(b));
  return [...new Set(heads.map((b) => b.level))].sort().map((level) => ({ level, titles: heads.filter((b) => b.level === level).map(textOf) }));
}
function sections(blocks, level) {
  const rest = [], parts = [];
  for (const b of blocks) {
    const starts = b.type === 'heading' && b.level === level && textOf(b), ends = b.type === 'heading' && b.level < level;
    if (starts) parts.push({ title: textOf(b), blocks: [] });
    else if (!parts.length || ends || parts.at(-1).closed) { if (parts.length) parts.at(-1).closed = true; (parts.length ? parts.at(-1).after ||= [] : rest).push(b); } else parts.at(-1).blocks.push(b);
  }
  return { rest, parts };
}
/** 拆開：level 照標題層級拆成好幾則，ids 把選到的那幾塊拆出去。原本的地方留下 [[新筆記]] */
export async function splitNote(id, { level, ids, title } = {}) {
  const note = store.peek(id), blocks = await blocksOf(note);
  await snapshot(id, '拆分之前', { force: true });
  const from = { folderId: homeOf(note), tags: note.tags || [], color: note.color || null }, said = note.comments || [], gone = new Set();
  const along = (body) => { const here = new Set(idsIn(body)), l = said.filter((c) => here.has(c.b)); l.forEach((c) => gone.add(c.id)); return l.length ? { comments: l } : {}; }, stay = () => (gone.size ? { comments: said.filter((c) => !gone.has(c.id)) } : {});
  const make = (name, body) => { const used = freeTitle(name, nameOf(note)); return store.create('note', { ...from, type: 'block_document', title: used, blocks: body.length ? body : [paragraph()], excerpt: excerptOf(body), ...along(body), links: [{ to: id, rel: '拆自' }] }); };
  if (ids?.length) {
    const pick = new Set(ids), body = blocks.filter((b) => pick.has(b.id)), at = blocks.findIndex((b) => pick.has(b.id));
    if (!body.length) throw new Error('先選好要拆出去的內容。');
    const first = body[0].type === 'heading' ? body[0] : null, name = title?.trim() || textOf(body.find(textOf) || {}).slice(0, 40) || nameOf(note), shift = Math.min(...body.map((b) => b.indent || 0));
    const moved = (first && textOf(first) === name ? body.slice(1) : body).map((b) => ({ ...b, indent: Math.max(0, (b.indent || 0) - shift) }));
    return store.tx('拆出一則筆記', () => { const made = make(name, moved), left = blocks.filter((b) => !pick.has(b.id)); left.splice(at, 0, { ...paragraph(`[[${made.title}]]`), indent: shift }); store.update(id, { blocks: left, excerpt: excerptOf(left), ...stay() }); return [made]; });
  }
  const { rest, parts } = sections(blocks, level);
  if (parts.length < 1) throw new Error('這則筆記沒有標題可以照著拆。先加上標題，或選一段內容拆出去。');
  return store.tx(`拆成 ${parts.length} 則筆記`, () => {
    const made = parts.map((p) => make(p.title, p.blocks)), left = [...rest, ...parts.flatMap((p, i) => [{ id: blockId(), type: 'bullet', content: `[[${made[i].title}]]`, indent: 0 }, ...(p.after || [])])];
    store.update(id, { blocks: left, excerpt: excerptOf(left), ...stay() });
    return made;
  });
}

// ---------- 找重複 ----------
export async function findDupes() {
  const { duplicates } = await import('../../text/dedupe.mjs');
  const list = store.all('note').filter((n) => !isSealed(n) && !n.daily && !n.archived && wordsOf(n).length > 8);
  return duplicates(list.map((n) => ({ id: n.id, title: nameOf(n), text: wordsOf({ ...n, title: '' }), time: n.updatedAt })))
    .filter((g) => !settledPairs(g.ids));
}
/** 從那一則拆出來的小卡片，字當然一樣，不算重複 */
const cutFrom = (n, root) => (n?.links || []).some((l) => l.to === root?.id && l.rel === '出自');
const settledPairs = (ids) => { const l = ids.map((id) => store.peek(id)), [a, ...more] = l; return more.every((n) => (a?.notDupe || []).includes(n?.id)) || l.some((root) => l.every((n) => n === root || cutFrom(n, root))); };
export const notDupes = (ids) => store.tx('標成不是重複', () => ids.forEach((id) => store.update(id, { notDupe: [...new Set([...(store.peek(id).notDupe || []), ...ids.filter((x) => x !== id)])] }, { keepTime: true })));
/** 留一則，其他的丟掉：別則的連結改指到留下的，標籤也帶過去 */
export function keepOne(id, others) {
  const keep = store.peek(id), drop = many(others).filter((n) => n.id !== id);
  store.tx('留下一則重複的筆記', () => {
    store.update(id, { tags: cleanTags([...(keep.tags || []), ...drop.flatMap((n) => n.tags || [])]) }, { keepTime: true });
    store.remove(drop.map((n) => n.id));
    for (const n of drop) if (n.title && keep.title && n.title !== keep.title) renameLinks(n.title, keep.title);
  });
}

// ---------- 其他 ----------
/** 整篇換掉時，內容一樣的區塊沿用原本的編號，別則引用它的地方才不會斷掉 */
export function keepIds(before, next) {
  const pool = new Map(); for (const b of before) { const k = b.type + '|' + blockText(b); if (!pool.has(k)) pool.set(k, []); pool.get(k).push(b.id); }
  return next.map((b) => { const id = pool.get(b.type + '|' + blockText(b))?.shift(); return id ? { ...b, id } : b; });
}
export function duplicateNote(id) {
  const n = store.peek(id), { id: _i, kind: _k, createdAt: _c, updatedAt: _u, version: _v, sealed: _s, ...rest } = n;
  if (n.sealed) throw new Error('上鎖的筆記要先打開、拿掉鎖，才能再做一份。');
  const blocks = cloneBlocks(n.blocks || []);
  return store.create('note', { ...rest, title: freeTitle(nameOf(n), '副本'), blocks, ...(n.comments?.length && { comments: follow(n.comments, n.blocks, blocks) }), daily: null, pinned: false }, { label: '再做一份' });
}
// 內容應該是一串字，卻被存成物件或陣列（別的軟體的格式）：把裡面的字撈出來，撈不到就留白
const lettersIn = (v, deep = 0) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : !v || typeof v !== 'object' || deep > 6 ? '' : Array.isArray(v) ? v.map((x) => lettersIn(x, deep + 1)).join('') : lettersIn(v.text ?? v.content ?? v.insert ?? v.ops ?? v.children ?? v.value ?? '', deep + 1));
const rescue = (blocks) => (Array.isArray(blocks) ? blocks.map((b) => (b && typeof b === 'object' && !Array.isArray(b) ? { ...b, ...(b.content && typeof b.content === 'object' && { content: lettersIn(b.content) }), ...(Array.isArray(b.cols) && { cols: b.cols.map((c) => (c && typeof c === 'object' ? { ...c, blocks: rescue(c.blocks) } : c)) }) } : b)) : blocks);
/** 壞掉的內容先救回看得懂的部分；一塊都救不回來就找最近的版本 */
export async function repair(id) {
  const { toBlocks } = await import('../../fmt/blocks.mjs'), { versionsOf } = await import('../../core/versions.mjs'), note = store.peek(id);
  let blocks = []; try { blocks = toBlocks(rescue(note.blocks)); } catch { /* 全壞了就看版本 */ }
  const broken = Array.isArray(note.blocks) ? note.blocks.length : note.blocks ? 1 : 0;
  if (!blocks.length && broken) for (const v of await versionsOf(id)) { try { const old = toBlocks(v.data.blocks); if (old.length) { blocks = old; break; } } catch { /* 這一版也壞了，往前找 */ } }
  await snapshot(id, '修復之前', { force: true });
  return store.update(id, { blocks: blocks.length ? blocks : [paragraph()], excerpt: excerptOf(blocks) }, { label: '修復內容' });
}
/** 內容的格式有沒有壞掉（別的軟體改過、同步到一半） */
export function isBroken(note) {
  if (note.blocks == null) return false;
  if (!Array.isArray(note.blocks)) return true;
  const ids = new Set(), fine = (list) => list === undefined || (Array.isArray(list) && list.every((b) => b && typeof b === 'object' && b.id && b.type && !(b.content && typeof b.content === 'object') && !ids.has(b.id) && ids.add(b.id) && (b.cols === undefined || (Array.isArray(b.cols) && b.cols.every((c) => c && fine(c.blocks)))) && fine(b.children)));
  return !fine(note.blocks);
}

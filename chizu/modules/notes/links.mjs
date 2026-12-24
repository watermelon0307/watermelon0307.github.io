// 筆記之間的連結：誰連到誰、提到但沒連起來的、改名時一起改、圖譜要的節點與連線。
// 每則筆記解析一次就記著（物件不可變，內容一改就是新的物件），一千則也不會重算。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { eachBlock, wordsIn, plain, nameOf, excerptOf, isUnwritten, iconOfNote } from './data.mjs';

const norm = (s) => String(s || '').trim().toLowerCase();
const WIKI = /\[\[([^\]|#]*)(?:#([^\]|]*))?(?:\|([^\]]*))?\]\]/g, REF = /\(\((b_[\w-]+)\)\)/g, HREF = /\]\(#\/notes\/(note_[\w-]+)/g;

const cache = new WeakMap();
/** 一則筆記寫到的連結：[{ to:'名稱', name, id, block, at:區塊id, text }] */
export function linksIn(note) {
  if (cache.has(note)) return cache.get(note);
  const out = [];
  if (!note.sealed) eachBlock(note.blocks, (b) => {
    const add = (x) => out.push({ at: b.id, ...x });
    if ((b.type === 'ref' || b.type === 'synced') && b.to) add({ id: b.to, block: b.blockId || null, text: '' });
    for (const s of wordsIn(b)) {
      if (!/\[\[|\(\(b_|\]\(#\//.test(s)) continue;
      const text = plain(s), raw = REF.test(s) ? s : ''; REF.lastIndex = 0;
      for (const m of s.matchAll(WIKI)) if (m[1].trim()) add({ to: norm(m[1]), name: m[1].trim(), text, raw });
      for (const m of s.matchAll(REF)) add({ block: m[1], text, raw });
      for (const m of s.matchAll(HREF)) add({ id: m[1], text, raw });
    }
  });
  cache.set(note, out);
  return out;
}
const owns = new WeakMap();
const blockIds = (note) => { if (!owns.has(note)) { const s = new Set(); eachBlock(note.blocks, (b) => s.add(b.id)); owns.set(note, s); } return owns.get(note); };

/** 摘句裡夾著區塊引用的地方，換成被引用的那幾個字，不然句子中間會空一段 */
const withQuotes = (s) => plain(s.replace(REF, (_, id) => { let t = ''; const n = homeOfBlock(id); if (n && !n.sealed) eachBlock(n.blocks, (b) => { if (b.id === id) t = plain(b.content || ''); }); return t ? `「${t.slice(0, 60)}」` : ''; }));
/** 連到這則的筆記：[{ note, hits:[{ at, text }] }]。用 [[名稱]]、區塊引用、一般連結都算 */
export function backlinksOf(id) {
  const me = store.get(id);
  if (!me) return [];
  const name = norm(me.title), mine = blockIds(me), out = [];
  for (const n of store.all('note')) {
    if (n.id === id) continue;
    const hits = linksIn(n).filter((l) => (name && l.to === name) || l.id === id || (l.block && mine.has(l.block)));
    if (hits.length) out.push({ note: n, hits: hits.map((h) => (h.raw ? { ...h, text: withQuotes(h.raw) } : h)) });
  }
  return out.sort((a, b) => (a.note.updatedAt < b.note.updatedAt ? 1 : -1));
}
/** 這則連出去的：[{ note 或 null（還沒有這一篇）, name }] */
export function outlinksOf(id) {
  const me = store.get(id);
  if (!me) return [];
  const names = titleMap(), out = new Map();
  for (const l of linksIn(me)) {
    const note = l.id ? store.peek(l.id) : l.block ? homeOfBlock(l.block) : names.get(l.to), key = note?.id || l.to;
    if (key && key !== id && !note?.deletedAt && !out.has(key)) out.set(key, { note: note || null, name: note ? nameOf(note) : l.name });
  }
  return [...out.values()];
}
export const homeOfBlock = (blockId) => store.all('note').find((n) => blockIds(n).has(blockId)) || null;

function titleMap() {
  const map = new Map();
  for (const n of store.all('note')) { const k = norm(n.title), had = map.get(k); if (k && (!had || had.updatedAt < n.updatedAt)) map.set(k, n); }
  return map;
}

/** 寫到這則的名字，但還沒有連起來的地方：[{ note, at, text }] */
export function mentionsOf(id, limit = 30) {
  const me = store.get(id), name = norm(me?.title), out = [];
  if ([...name].length < 2) return out;
  for (const n of store.all('note')) {
    if (n.id === id || n.sealed || out.length >= limit) continue;
    eachBlock(n.blocks, (b) => {
      if (typeof b.content !== 'string' || out.some((x) => x.note === n)) return;
      if (norm(unlinked(b.content)).includes(name)) out.push({ note: n, at: b.id, text: plain(b.content) });
    });
  }
  return out;
}
// 把已經是連結的部分蓋掉，剩下的才算「沒連起來」
const unlinked = (s) => s.replace(/!?\[\[[^\]]*\]\]|\[[^\]]*\]\([^)]*\)/g, (m) => ' '.repeat(m.length));
/** 把某一塊裡提到的名字變成 [[連結]] */
export function linkMention(noteId, blockId, title) {
  editContent(noteId, (s, b) => {
    if (b.id !== blockId) return s;
    const i = unlinked(s).toLowerCase().indexOf(title.toLowerCase()), hit = s.slice(i, i + title.length);
    return i < 0 ? s : `${s.slice(0, i)}[[${title}${hit === title ? '' : '|' + hit}]]${s.slice(i + title.length)}`;
  }, `連到「${title}」`);
}
/** 逐塊改內文。fn(文字, 區塊) 回傳新的文字；沒有變就不存 */
export function editContent(noteId, fn, label) {
  const note = store.peek(noteId);
  if (!note || note.sealed) return false;
  let changed = false;
  const walk = (blocks) => blocks.map((b) => {
    let next = b;
    if (typeof b.content === 'string') { const s = fn(b.content, b); if (s !== b.content) next = { ...next, content: s }; }
    if (b.rows) { const rows = b.rows.map((r) => r.map((c) => (typeof c === 'string' ? fn(c, b) : c))); if (rows.some((r, i) => r.some((c, j) => c !== b.rows[i][j]))) next = { ...next, rows }; }
    if (b.cols) { const cols = b.cols.map((c) => ({ ...c, blocks: walk(c.blocks || []) })); if (cols.some((c, i) => c.blocks.some((x, j) => x !== b.cols[i].blocks[j]))) next = { ...next, cols }; }
    if (next !== b) changed = true;
    return next;
  });
  const blocks = walk(note.blocks || []);
  if (changed) store.update(noteId, { blocks, excerpt: excerptOf(blocks) }, { label, keepTime: true });
  return changed;
}

/** 筆記改名後，別則裡寫著舊名字的 [[連結]] 一起改。回傳改了幾則 */
export function renameLinks(from, to, { keepWords = false, ...opts } = {}) {
  const old = norm(from), next = String(to || '').trim();
  if (!old || !next || old === norm(next) || /[[\]|#^\n]/.test(next)) return 0;
  // 還有別則叫同一個名字時不動，那些連結可能是指它
  if (store.all('note', { veiled: true }).some((n) => norm(n.title) === old)) return 0;
  const swap = (s) => (s.includes('[[') ? s.replace(WIKI, (all, name, head, alias) => (norm(name) === old ? `[[${next}${head ? '#' + head : ''}${alias ? '|' + alias : keepWords ? '|' + name.trim() : ''}]]` : all)) : s);
  let n = 0;
  store.tx('更新連結', () => { for (const x of store.all('note', { veiled: true })) if (linksIn(x).some((l) => l.to === old) && editContent(x.id, swap, '更新連結')) n++; }, opts);
  return n;
}

// ---------- 哪些筆記有連結 ----------
/** 完全沒有和別人連起來的：沒連出去、沒被連到、沒有關聯 */
export function linkedIds() {
  const names = titleMap(), on = new Set();
  for (const n of store.all('note')) {
    for (const l of linksIn(n)) { const to = l.id || (l.block ? homeOfBlock(l.block)?.id : names.get(l.to)?.id); if (to && to !== n.id) { on.add(n.id); on.add(to); } else if (l.to && !names.has(l.to)) on.add(n.id); }
    for (const l of n.links || []) if (store.peek(l.to) && !store.peek(l.to).deletedAt) { on.add(n.id); on.add(l.to); }
  }
  return on;
}

// ---------- 圖譜 ----------
/** 給 graph/view.mjs 的節點與連線。tags：標籤也當成節點；還沒有的筆記是空心的 */
export function graphOf(notes, { tags = false, others = true } = {}) {
  const nodes = new Map(), edges = [], names = titleMap(), ids = new Set(notes.map((n) => n.id));
  for (const n of notes) nodes.set(n.id, { id: n.id, title: nameOf(n), kind: 'note', tags: n.tags || [], time: n.createdAt, icon: iconOfNote(n), ...(n.color && { color: n.color }), ghost: isUnwritten(n) });
  const point = (from, to, rel) => { if (from !== to && nodes.has(to)) edges.push({ from, to, rel, directed: true }); };
  for (const n of notes) {
    for (const l of linksIn(n)) {
      const hit = l.id ? store.peek(l.id) : l.block ? homeOfBlock(l.block) : names.get(l.to);
      if (hit && ids.has(hit.id)) point(n.id, hit.id);
      else if (!hit && l.to) { const key = 'want:' + l.to; if (!nodes.has(key)) nodes.set(key, { id: key, title: l.name, kind: 'want', ghost: true, tags: [] }); point(n.id, key); }
    }
    for (const l of n.links || []) {
      const o = store.peek(l.to);
      if (!o || o.deletedAt || (o.kind !== 'note' && !others)) continue;
      if (!nodes.has(o.id) && o.kind !== 'note') nodes.set(o.id, { id: o.id, title: titleOf(o), kind: o.kind, tags: o.tags || [], time: o.createdAt });
      point(n.id, o.id, l.rel);
    }
    if (tags) for (const t of n.tags || []) { const key = 'tag:' + t; if (!nodes.has(key)) nodes.set(key, { id: key, title: '#' + t, kind: 'tag', tags: [t] }); point(n.id, key); }
  }
  return { nodes: [...nodes.values()], edges };
}

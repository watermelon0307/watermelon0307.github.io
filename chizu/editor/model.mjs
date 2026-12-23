// 區塊的增刪搬移：Enter、Backspace、跨區塊刪除、縮排、移動、轉換。純函式，Node 也能跑。
// 每個動作吃「區塊陣列＋位置」，回 { blocks, sel }；做不到就回 null（呼叫端什麼都不用做）。
// 位置 p = { id, o }：哪一個區塊、第幾個字。sel = { a: p, f: p }（從哪到哪）或 { ids: [] }（整塊選取）。
import { newBlock, newBlockId, RICH_TYPES, LIST_TYPES, MAX_INDENT, hiddenIds, childEnd, cloneBlocks, blocksToText, inlineText } from '../fmt/blocks.mjs';
import { slice, concat, sizeOfContent, replace, fromText, plainOf, cut, runsOf } from './inline.mjs';

export const isText = (b) => !!b && RICH_TYPES.has(b.type);
export const isEmptyText = (b) => isText(b) && b.content === '';
export const at = (blocks, id) => blocks.findIndex((b) => b.id === id);
const caret = (id, o) => ({ a: { id, o }, f: { id, o } });
const put = (blocks, i, n, ...list) => { const out = blocks.slice(); out.splice(i, n, ...list); return out; };
const patch = (blocks, i, p) => put(blocks, i, 1, { ...blocks[i], ...p });
const endOf = (b) => (isText(b) ? sizeOfContent(b.content) : 0);
export const paragraph = (fields) => newBlock('paragraph', fields);

// 上一層被刪掉後，底下的縮排不能懸空：最多只比上一塊深一格
function settle(blocks, i) {
  if (i < 0 || i >= blocks.length) return blocks;
  const max = Math.min(MAX_INDENT, (i > 0 ? blocks[i - 1].indent || 0 : -1) + 1), d = (blocks[i].indent || 0) - max;
  if (d <= 0) return blocks;
  const from = blocks[i].indent, out = blocks.slice();
  for (let j = i; j < out.length && (out[j].indent || 0) >= from; j++) out[j] = { ...out[j], indent: out[j].indent - d };
  return out;
}
// 這一塊收起來時藏住的那些，要跟著它一起走（標題收起來的是整節）
export function tailOf(blocks, i) {
  const hidden = hiddenIds(blocks); let j = i + 1;
  while (j < blocks.length && hidden.has(blocks[j].id)) j++;
  return Math.max(j, 0);
}
// 選了幾塊 → 連同收起來的內容。kids：連看得到的子項目也一起（拖曳、縮排、複製時用）
export function whole(blocks, ids, { kids = false } = {}) {
  const want = new Set(ids), out = [];
  for (let i = 0; i < blocks.length;) {
    if (!want.has(blocks[i].id)) { i++; continue; }
    const end = Math.max(tailOf(blocks, i), kids ? childEnd(blocks, i) : i + 1);
    for (let j = i; j < end; j++) if (!out.includes(blocks[j].id)) out.push(blocks[j].id);
    i = end;
  }
  return out;
}
export const visible = (blocks) => { const h = hiddenIds(blocks); return h.size ? blocks.filter((b) => !h.has(b.id)) : blocks; };

// ── Enter ──
export function enter(blocks, { id, o }) {
  const i = at(blocks, id), b = blocks[i]; if (!isText(b)) return null;
  const size = endOf(b), list = LIST_TYPES.has(b.type);
  // 空的清單項目：再按一次 Enter 就離開清單
  if (!size && (list || (b.type !== 'paragraph' && b.type !== 'heading'))) return b.indent && list ? shift(blocks, [id], -1, caret(id, 0)) : { blocks: patch(blocks, i, plainFields(b)), sel: caret(id, 0) };
  // 引用、提示框裡面換行；最後一行是空的才跳出去
  if (b.type === 'quote' || b.type === 'callout') {
    if (o === size && size && plainOf(b.content).endsWith('\n')) { const n = paragraph({ indent: b.indent }); return { blocks: put(blocks, i, 1, { ...b, content: slice(b.content, 0, size - 1) }, n), sel: caret(n.id, 0) }; }
    const r = replace(b.content, o, o, [{ t: 'br', text: '\n', marks: new Map() }]); return { blocks: patch(blocks, i, { content: r.content }), sel: caret(id, r.end) };
  }
  // 游標在最前面：在上面加一行，原本那一塊（代號、完成狀態）留給內容
  if (!o && size) { const n = newBlock(list ? b.type : 'paragraph', { indent: b.indent, ...(b.type === 'numbered' && b.start != null ? { start: b.start } : {}) }); return { blocks: put(blocks, i, 1, n, b.start != null ? { ...b, start: undefined } : b), sel: caret(id, 0) }; }
  const head = o === size ? b.content : slice(b.content, 0, o), tail = o === size ? '' : slice(b.content, o);
  if (b.type === 'toggle' && b.open !== false) { const n = paragraph({ content: tail, indent: Math.min(MAX_INDENT, b.indent + 1) }); return { blocks: put(blocks, i, 1, { ...b, content: head }, n), sel: caret(n.id, 0) }; }
  if (b.type === 'heading') { const n = paragraph({ content: tail, indent: b.indent }); return { blocks: put(blocks, i, 1, { ...b, content: head, ...(b.folded ? { folded: false } : {}) }, n), sel: caret(n.id, 0) }; }
  const n = newBlock(list ? b.type : 'paragraph', { content: tail, indent: b.indent, ...(b.color ? { color: b.color } : {}) });
  const j = b.type === 'toggle' ? tailOf(blocks, i) : i + 1;
  return { blocks: put(patch(blocks, i, { content: head }), j, 0, n), sel: caret(n.id, 0) };
}
// 變回一般段落時，把原本種類專用的欄位清掉
const OWN = ['level', 'folded', 'tone', 'icon', 'checked', 'due', 'taskId', 'open', 'start', 'lang', 'callout'];
const plainFields = (b) => ({ type: 'paragraph', ...Object.fromEntries(OWN.filter((k) => k in b).map((k) => [k, undefined])) });
const tidy = (b) => { const out = {}; for (const [k, v] of Object.entries(b)) if (v !== undefined) out[k] = v; return out; };

// ── 在區塊最前面按 Backspace ──
export function backAtStart(blocks, id) {
  const i = at(blocks, id), b = blocks[i]; if (i < 0) return null;
  if (isText(b) && b.type !== 'paragraph') return { blocks: put(blocks, i, 1, tidy({ ...b, ...plainFields(b) })), sel: caret(id, 0) };
  if (b.indent > 0) return shift(blocks, [id], -1, caret(id, 0));
  const see = visible(blocks), k = see.findIndex((x) => x.id === id), prev = see[k - 1];
  if (!prev) return null;
  if (!isText(prev)) return isEmptyText(b) ? { blocks: settle(put(blocks, i, 1), i), sel: { ids: [prev.id] } } : { blocks, sel: { ids: [prev.id] } };
  if (prev.locked) return null;
  const o = endOf(prev), p = at(blocks, prev.id);
  // 前一塊是空的段落：拿掉它，這一塊的樣子不變
  if (!o && prev.type === 'paragraph' && p === i - 1) return { blocks: settle(put(blocks, p, 1), p), sel: caret(id, 0) };
  const out = put(patch(blocks, p, { content: concat(prev.content, b.content) }), i, 1);
  return { blocks: settle(out, i), sel: caret(prev.id, o) };
}
// ── 在區塊最後面按 Delete ──
export function deleteAtEnd(blocks, id) {
  const see = visible(blocks), k = see.findIndex((x) => x.id === id), b = see[k], next = see[k + 1];
  if (!next) return null;
  if (next.locked) return null;
  const i = at(blocks, id), j = at(blocks, next.id);
  if (!isText(next)) return isEmptyText(b) ? { blocks: settle(put(blocks, i, 1), i), sel: { ids: [next.id] } } : next.type === 'divider' ? { blocks: put(blocks, j, 1), sel: caret(id, endOf(b)) } : { blocks, sel: { ids: [next.id] } };
  if (isEmptyText(b) && b.type === 'paragraph') return { blocks: settle(put(blocks, i, 1), i), sel: caret(next.id, 0) };
  const o = endOf(b);
  return { blocks: settle(put(patch(blocks, i, { content: concat(b.content, next.content) }), j, 1), j), sel: caret(id, o) };
}

// ── 跨區塊的範圍 ──
// 照文件順序排好 [前, 後]
export function order(blocks, sel) {
  if (!sel?.a) return null;
  const i = at(blocks, sel.a.id), j = at(blocks, sel.f.id); if (i < 0 || j < 0) return null;
  return i < j || (i === j && sel.a.o <= sel.f.o) ? [sel.a, sel.f] : [sel.f, sel.a];
}
// 範圍碰到哪些區塊，每塊從哪到哪（非文字的整塊算）
export function spans(blocks, sel) {
  const r = order(blocks, sel); if (!r) return [];
  const [p, q] = r, i = at(blocks, p.id), j = at(blocks, q.id), hidden = hiddenIds(blocks);
  return blocks.slice(i, j + 1).filter((b) => !hidden.has(b.id)).map((b) => ({ b, from: b.id === p.id ? p.o : 0, to: b.id === q.id ? q.o : endOf(b) }));
}
export function removeRange(blocks, sel) {
  const r = order(blocks, sel); if (!r) return null;
  const [p, q] = r, i = at(blocks, p.id), j = at(blocks, q.id), a = blocks[i], z = blocks[j];
  if (i === j) return { blocks: patch(blocks, i, { content: replace(a.content, p.o, q.o).content }), sel: caret(p.id, p.o) };
  const locked = blocks.slice(i + 1, j + 1).filter((b) => b.locked);
  const content = concat(cut(runsOf(a.content), 0, p.o), isText(z) && !z.locked ? cut(runsOf(z.content), q.o) : []);
  // 從最前面選到別塊的中間：留下來的內容用後面那塊的樣子（整段標題被選掉，剩下的是內文）
  const keep = !p.o && isText(z) && !z.locked && q.o < endOf(z) ? { ...z, id: a.id, indent: a.indent, content } : { ...a, content };
  return { blocks: settle(put(blocks, i, j - i + 1, keep, ...locked), i + 1 + locked.length), sel: caret(a.id, p.o) };
}
// 選到的內容 → 一組新的區塊（複製、剪下、請芝芝改寫用）。頭尾只拿選到的字
export function fragment(blocks, sel) {
  const list = spans(blocks, sel); if (!list.length) return [];
  const ids = new Set(list.map((x) => x.b.id)), part = new Map(list.map((x) => [x.b.id, x])), full = whole(blocks, list.slice(0, -1).map((x) => x.b.id)); full.forEach((id) => ids.add(id));
  const out = blocks.filter((b) => ids.has(b.id)).map((b) => { const s = part.get(b.id); return s && isText(b) && (s.from > 0 || s.to < endOf(b)) ? { ...b, content: slice(b.content, s.from, s.to) } : b; });
  const low = Math.min(...out.map((b) => b.indent || 0));
  return low ? out.map((b) => ({ ...b, indent: b.indent - low })) : out;
}

// ── 放進新的內容 ──
// 在游標（或選取範圍）放進一組區塊。頭尾兩塊會和目前這一行接起來，像一般編輯器貼上那樣
export function insertAt(blocks, sel, list) {
  if (!list.length) return null;
  if (sel.ids) { const last = sel.ids.map((id) => at(blocks, id)).sort((a, b) => b - a)[0]; return insertAfter(blocks, blocks[last]?.id, list); }
  let base = blocks, p = sel.f;
  if (sel.a.id !== sel.f.id || sel.a.o !== sel.f.o) { const r = removeRange(blocks, sel); if (!r) return null; base = r.blocks; p = r.sel.f; }
  const i = at(base, p.id), b = base[i]; if (!isText(b)) return insertAfter(base, p.id, list);
  const first = list[0], last = list[list.length - 1], size = endOf(b), one = list.length === 1;
  // 一段純文字：直接接在這一行裡面
  if (one && first.type === 'paragraph') { const r = replace(b.content, p.o, p.o, first.content); return { blocks: patch(base, i, { content: r.content }), sel: caret(b.id, r.end) }; }
  const add = (n) => Math.min(MAX_INDENT, (n || 0) + (b.indent || 0)), body = list.map((x) => ({ ...x, indent: add(x.indent) }));
  if (!size) { const out = put(base, i, 1, ...body, ...(isText(last) ? [] : [paragraph({ id: b.id, indent: b.indent })])); return { blocks: out, sel: isText(last) ? caret(last.id, endOf(last)) : caret(b.id, 0) }; }
  const headRuns = cut(runsOf(b.content), 0, p.o), tailRuns = cut(runsOf(b.content), p.o), out = []; let end;
  if (isText(first) && (p.o || first.type === 'paragraph')) { out.push({ ...b, content: concat(headRuns, first.content) }); body.shift(); } else if (p.o) out.push({ ...b, content: concat(headRuns) });
  if (!body.length) { const o = endOf(out[0]); out[0] = { ...out[0], content: concat(out[0].content, tailRuns) }; return { blocks: put(base, i, 1, ...out), sel: caret(b.id, o) }; }
  const z = body[body.length - 1];
  if (isText(z)) { end = caret(z.id, endOf(z)); if (tailRuns.length) body[body.length - 1] = { ...z, content: concat(z.content, tailRuns) }; out.push(...body); }
  else { const rest = paragraph({ content: concat(tailRuns), indent: b.indent, ...(p.o ? {} : { id: b.id }) }); out.push(...body, rest); end = caret(rest.id, 0); }
  return { blocks: put(base, i, 1, ...out), sel: end };
}
export function insertAfter(blocks, id, list, { before = false } = {}) {
  const i = id == null ? (before ? 0 : blocks.length) : at(blocks, id); if (i < 0) return null;
  const j = id == null || before ? i : tailOf(blocks, i), base = id == null ? 0 : blocks[i].indent || 0, body = list.map((b) => (base ? { ...b, indent: Math.min(MAX_INDENT, (b.indent || 0) + base) } : b)), last = body[body.length - 1];
  return { blocks: put(blocks, j, 0, ...body), sel: isText(last) ? caret(last.id, endOf(last)) : { ids: [last.id] } };
}

// ── 整塊的操作 ──
export function removeBlocks(blocks, ids) {
  const gone = new Set(whole(blocks, ids).filter((id) => !blocks[at(blocks, id)].locked)); if (!gone.size) return null;
  const i = blocks.findIndex((b) => gone.has(b.id)); let out = [];
  for (const b of blocks) if (!gone.has(b.id)) out.push(b);
  for (let k = Math.max(0, i); k < out.length; k++) if ((out[k].indent || 0) > (k ? (out[k - 1].indent || 0) + 1 : 0)) out = settle(out, k);
  if (!out.length) { const n = paragraph(); return { blocks: [n], sel: caret(n.id, 0) }; }
  const see = visible(out), prev = [...blocks.slice(0, i)].reverse().find((b) => see.some((x) => x.id === b.id)), next = out[i] || out[out.length - 1], to = prev || next;
  return { blocks: out, sel: isText(to) ? caret(to.id, prev ? endOf(to) : 0) : { ids: [to.id] } };
}
export function duplicate(blocks, ids) {
  const list = whole(blocks, ids, { kids: true }), set = new Set(list), src = blocks.filter((b) => set.has(b.id)); if (!src.length) return null;
  const copy = cloneBlocks(src).map((b) => (b.taskId || b.locked ? { ...b, taskId: undefined, locked: undefined } : b)).map(tidy), j = at(blocks, list[list.length - 1]) + 1;
  return { blocks: put(blocks, j, 0, ...copy), sel: src.length === 1 && isText(copy[0]) ? caret(copy[0].id, endOf(copy[0])) : { ids: copy.map((b) => b.id) } };
}
// 縮排：子項目跟著走；最多只比上一塊深一格
export function shift(blocks, ids, d, sel) {
  const set = new Set(whole(blocks, ids, { kids: true })); let out = blocks, moved = false;
  for (let i = 0; i < blocks.length; i++) {
    if (!set.has(blocks[i].id)) continue;
    const now = out[i].indent || 0, root = !set.has(blocks[i - 1]?.id) || (blocks[i].indent || 0) <= Math.min(...ids.map((x) => blocks[at(blocks, x)]?.indent || 0));
    const max = i ? (out[i - 1].indent || 0) + 1 : 0, next = Math.max(0, Math.min(MAX_INDENT, max, now + d));
    if (root && d > 0 && now + d > max && ids.includes(blocks[i].id)) continue;
    if (next !== now) { out = patch(out, i, { indent: next }); moved = true; }
  }
  if (!moved) return null;
  for (let k = 1; k < out.length; k++) if ((out[k].indent || 0) > (out[k - 1].indent || 0) + 1) out = settle(out, k);
  return { blocks: out, sel };
}
// 往上／往下一格（看得到的那一塊為準）
export function nudge(blocks, ids, d) {
  const list = whole(blocks, ids, { kids: true }), set = new Set(list), see = visible(blocks), i = at(blocks, list[0]), j = at(blocks, list[list.length - 1]);
  const k = see.findIndex((b) => b.id === list[0]), last = see.reduce((n, b, x) => (set.has(b.id) ? x : n), k), to = d < 0 ? see[k - 1] : see[last + 1]; if (!to) return null;
  return d < 0 ? moveTo(blocks, list, to.id, 'before') : moveTo(blocks, list, to.id, blocks[j + 1] && childEnd(blocks, at(blocks, to.id)) > at(blocks, to.id) + 1 && to.open !== false && i >= 0 && (to.indent || 0) >= (blocks[i].indent || 0) ? 'inside' : 'after');
}
// 搬到某一塊的 before／after／inside（變成它的子項目）。indent 可以指定要放在第幾層
export function moveTo(blocks, ids, target, where = 'after', indent) {
  const list = whole(blocks, ids, { kids: true }), set = new Set(list); if (set.has(target)) return null;
  const moving = blocks.filter((b) => set.has(b.id)), rest = blocks.filter((b) => !set.has(b.id)), t = at(rest, target); if (t < 0 || !moving.length) return null;
  const j = where === 'before' ? t : where === 'inside' ? t + 1 : tailOf(rest, t), up = rest[j - 1], room = up ? (up.indent || 0) + 1 : 0;
  const want = Math.max(0, Math.min(room, MAX_INDENT, indent ?? (where === 'inside' ? (rest[t].indent || 0) + 1 : rest[t].indent || 0))), d = want - (moving[0].indent || 0);
  let out = put(rest, j, 0, ...moving.map((b) => (d ? { ...b, indent: Math.max(0, Math.min(MAX_INDENT, (b.indent || 0) + d)) } : b)));
  for (let k = 0; k < out.length; k++) if ((out[k].indent || 0) > (k ? (out[k - 1].indent || 0) + 1 : 0)) out = settle(out, k);
  return out.every((b, k) => b.id === blocks[k].id && b.indent === blocks[k].indent) ? null : { blocks: out, sel: null };
}
// 拖到旁邊：兩塊並排成欄
export function beside(blocks, ids, target, side) {
  const set = new Set(whole(blocks, ids, { kids: true })); if (set.has(target)) return null;
  const low = (list) => { const m = Math.min(...list.map((b) => b.indent || 0)); return m ? list.map((b) => ({ ...b, indent: b.indent - m })) : list; };
  const moving = low(blocks.filter((b) => set.has(b.id))), rest = blocks.filter((b) => !set.has(b.id)), t = at(rest, target), host = rest[t]; if (t < 0 || moving.some((b) => b.type === 'columns')) return null;
  if (host.type === 'columns') { if (host.cols.length >= 5) return null; const cols = side === 'left' ? [{ w: 0, blocks: moving }, ...host.cols] : [...host.cols, { w: 0, blocks: moving }], w = Math.round(1000 / cols.length) / 10; return { blocks: patch(rest, t, { cols: cols.map((c) => ({ ...c, w })) }), sel: null }; }
  const kids = tailOf(rest, t), own = low(rest.slice(t, kids)), pair = side === 'left' ? [moving, own] : [own, moving];
  return { blocks: settle(put(rest, t, kids - t, newBlock('columns', { indent: host.indent, cols: pair.map((x) => ({ w: 50, blocks: x })) })), t + 1), sel: null };
}

// ── 換成別種區塊 ──
const RAW = new Set(['code', 'terminal', 'json', 'math', 'calc', 'mindmap', 'diagram']);
const textOf = (b) => (isText(b) ? inlineText(b.content) : RAW.has(b.type) ? b.content : blocksToText([b]));
export function convert(blocks, ids, type, fields = {}) {
  const list = ids.map((id) => at(blocks, id)).filter((i) => i >= 0 && !blocks[i].locked).sort((a, b) => a - b); if (!list.length) return null;
  // 好幾段變成程式碼：合成一塊
  if (RAW.has(type)) {
    const first = blocks[list[0]], set = new Set(list.map((i) => blocks[i].id)), n = newBlock(type, { id: first.id, indent: first.indent, content: list.map((i) => (type === 'mindmap' ? '  '.repeat(blocks[i].indent || 0) + '- ' : '') + textOf(blocks[i])).join('\n'), ...fields });
    return { blocks: blocks.flatMap((b) => (b.id === first.id ? [n] : set.has(b.id) ? [] : [b])), sel: { ids: [n.id], edit: true } };
  }
  let out = blocks, last = null;
  const swap = new Map();
  for (const i of list) {
    const b = blocks[i], base = { id: b.id, indent: b.indent, color: b.color, bg: b.bg };
    if (RICH_TYPES.has(type)) {
      if (isText(b)) { const same = b.type === type; swap.set(b.id, [tidy({ ...newBlock(type, { ...base, content: b.content, ...(same ? b : {}), ...fields }) })]); }
      else if (RAW.has(b.type)) { const lines = b.content.split('\n'); swap.set(b.id, lines.map((x, k) => tidy(newBlock(type, { ...base, id: k ? newBlockId() : b.id, content: fromText(x), ...fields })))); }
      else if (b.type === 'table') swap.set(b.id, b.rows.map((r, k) => tidy(newBlock(type, { ...base, id: k ? newBlockId() : b.id, content: r.filter(Boolean).join('　'), ...fields }))));
      else continue;
    } else if (type === 'divider' || !isEmptyText(b)) { const n = newBlock(type, { indent: b.indent, ...fields }); swap.set(b.id, isEmptyText(b) ? [{ ...n, id: b.id }] : [b, n]); }
    else swap.set(b.id, [newBlock(type, { ...base, ...fields })]);
    last = swap.get(b.id)[0];
  }
  if (!swap.size) return null;
  out = blocks.flatMap((b) => swap.get(b.id) || [b]);
  return { blocks: out, sel: list.length === 1 && isText(last) ? caret(last.id, endOf(last)) : { ids: list.map((i) => blocks[i].id).filter((id) => out.some((b) => b.id === id)) } };
}

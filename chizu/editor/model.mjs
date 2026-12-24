// 區塊陣列的編輯動作。全部是純函式：吃（陣列、選取範圍），回 { blocks, sel }，不碰畫面。
//
//   位置 = { id, off }：off 是第幾個字；沒有文字的區塊（圖片…）0＝在它前面、1＝在它後面
//   選取 = { anchor, focus }：兩個位置，focus 是會動的那一端
import { hiddenIds, childEnd, cloneBlocks, outline, MAX_INDENT } from '../fmt/blocks.mjs';
import { parseInline, writeInline, lenOf, sliceRuns, joinRuns, spliceRuns, readableOf, textRun, NONE } from './inline.mjs';
import { createBlock, blockType, isTextType, blockText } from './registry.mjs';
import { CONTINUES, MULTILINE } from './blocks-text.mjs';

// ── 一塊的內容 ──
const cache = new WeakMap();
export function runsOf(block) {
  let r = cache.get(block);
  if (!r) cache.set(block, (r = parseInline(block.content || '')));
  return r;
}
export function withRuns(block, runs) {
  const next = { ...block, content: writeInline(runs) };
  cache.set(next, runs);
  return next;
}
export const sizeOf = (block) => (isTextType(block.type) ? lenOf(runsOf(block)) : 1);
export const isBlank = (block) => isTextType(block.type) && !lenOf(runsOf(block));
export const at = (id, off = 0) => ({ anchor: { id, off }, focus: { id, off } });
export const paragraph = (fields) => createBlock('paragraph', fields);
export const startOf = (b) => ({ id: b.id, off: 0 }), endOf = (b) => ({ id: b.id, off: sizeOf(b) });
export const indexOf = (blocks, id) => blocks.findIndex((b) => b.id === id);
const swap = (blocks, i, ...next) => [...blocks.slice(0, i), ...next, ...blocks.slice(i + 1)];
const clampIn = (n) => Math.max(0, Math.min(MAX_INDENT, n));
const setIndent = (b, n) => (b.indent === clampIn(n) ? b : cached({ ...b, indent: clampIn(n) }, b));
// 內容沒變的複本沿用解析過的結果，拿到的字和樣式才不會重新算
function cached(next, from) { if (next.content === from.content && cache.has(from)) cache.set(next, cache.get(from)); return next; }
export const patchBlock = (b, patch) => { const next = { ...b, ...patch }; for (const k of Object.keys(patch)) if (patch[k] === undefined) delete next[k]; return cached(next, b); };

// 前後順序整理好的範圍：{ from, to, i, j, back }；已經不在的區塊回 null
export function ordered(blocks, sel) {
  if (!sel) return null;
  const a = indexOf(blocks, sel.anchor.id), b = indexOf(blocks, sel.focus.id);
  if (a < 0 || b < 0) return null;
  const back = a > b || (a === b && sel.anchor.off > sel.focus.off);
  return back ? { from: sel.focus, to: sel.anchor, i: b, j: a, back } : { from: sel.anchor, to: sel.focus, i: a, j: b, back };
}
export const isCaret = (sel) => !!sel && sel.anchor.id === sel.focus.id && sel.anchor.off === sel.focus.off;

// 看得到的前一塊、後一塊（跳過收起來的）
export function neighbor(blocks, id, step, hidden = hiddenIds(blocks)) {
  for (let i = indexOf(blocks, id) + step; i >= 0 && i < blocks.length; i += step) if (!hidden.has(blocks[i].id)) return blocks[i];
  return null;
}

// ── 刪除與插入 ──
export function deleteRange(blocks, sel) {
  const r = ordered(blocks, sel);
  if (!r || isCaret(sel)) return { blocks, sel };
  const a = blocks[r.i], b = blocks[r.j];
  if (r.i === r.j) {
    if (!isTextType(a.type)) return replaceRange(blocks, r.i, r.i + 1, []);
    return { blocks: swap(blocks, r.i, withRuns(a, spliceRuns(runsOf(a), r.from.off, r.to.off))), sel: at(a.id, r.from.off) };
  }
  if (r.i === 0 && r.j === blocks.length - 1 && r.from.off === 0 && r.to.off >= sizeOf(b)) { const p = paragraph(); return { blocks: [p], sel: at(p.id) }; }   // 全部刪掉：回到一張白紙
  const headText = isTextType(a.type), tailText = isTextType(b.type);
  const keepA = headText || r.from.off > 0, tail = tailText ? sliceRuns(runsOf(b), r.to.off) : null;
  if (headText) return { blocks: [...blocks.slice(0, r.i), withRuns(a, joinRuns(sliceRuns(runsOf(a), 0, r.from.off), tail || [])), ...(tailText || r.to.off > 0 ? [] : [b]), ...blocks.slice(r.j + 1)], sel: at(a.id, r.from.off) };
  const rest = tailText ? withRuns(b, tail) : r.to.off > 0 ? null : b, next = rest || (keepA ? null : paragraph({ indent: a.indent }));
  const list = [...blocks.slice(0, r.i), ...(keepA ? [a] : []), ...(next ? [next] : []), ...blocks.slice(r.j + 1)];
  return { blocks: list, sel: next ? at(next.id) : { anchor: endOf(a), focus: endOf(a) } };
}
// 換掉第 i 到 j 塊（不含 j）；換完一定至少留一段
export function replaceRange(blocks, i, j, insert) {
  let list = [...blocks.slice(0, i), ...insert, ...blocks.slice(j)];
  if (!list.length) list = [paragraph()];
  const near = insert.at(-1) || list[Math.min(i, list.length - 1)];
  return { blocks: list, sel: insert.length ? { anchor: endOf(near), focus: endOf(near) } : at(near.id) };
}
export { MAX_INDENT };
export function removeBlocks(blocks, ids) {
  const gone = new Set(ids), first = blocks.findIndex((b) => gone.has(b.id));
  if (first < 0) return { blocks, sel: null };
  let list = blocks.filter((b) => !gone.has(b.id));
  if (!list.length) list = [paragraph()];
  // 母項刪掉後，底下的往外靠，不要懸空
  list = list.map((b, i) => (b.indent > (i ? list[i - 1].indent + 1 : 0) && gone.size && i >= first ? setIndent(b, i ? list[i - 1].indent + 1 : 0) : b));
  const near = list[Math.max(0, first - 1)] || list[0];
  return { blocks: list, sel: { anchor: endOf(near), focus: endOf(near) } };
}
export function insertText(blocks, sel, text, marks) {
  const cut = deleteRange(blocks, sel), i = indexOf(cut.blocks, cut.sel.focus.id), b = cut.blocks[i], off = cut.sel.focus.off;
  if (!isTextType(b.type)) { const p = paragraph({ indent: b.indent, content: '' }), q = withRuns(p, textRun(text, NONE)); return { blocks: [...cut.blocks.slice(0, off ? i + 1 : i), q, ...cut.blocks.slice(off ? i + 1 : i)], sel: { anchor: endOf(q), focus: endOf(q) } }; }
  const ins = typeof text === 'string' ? textRun(text, marks) : text;
  return { blocks: swap(cut.blocks, i, withRuns(b, spliceRuns(runsOf(b), off, off, ins))), sel: at(b.id, off + lenOf(ins)) };
}

// ── Enter、Backspace ──
const PLAIN = { paragraph: true };
// 接著往下的新一塊帶哪些欄位：清單接同一種；勾選狀態、期限、連到的待辦不帶過去
const nextBlock = (b, runs, over = {}) => { const type = CONTINUES.has(b.type) ? b.type : 'paragraph'; return withRuns(createBlock(type, { indent: b.indent, ...(b.color ? { color: b.color } : {}), ...(b.type === 'paragraph' && b.align ? { align: b.align } : {}), ...over }), runs); };

export function splitBlock(blocks, sel) {
  const cut = deleteRange(blocks, sel);
  blocks = cut.blocks;
  const { id, off } = cut.sel.focus, i = indexOf(blocks, id), b = blocks[i];
  if (!isTextType(b.type)) { const p = paragraph({ indent: b.indent }); return { blocks: [...blocks.slice(0, off ? i + 1 : i), p, ...blocks.slice(off ? i + 1 : i)], sel: at(p.id) }; }
  const runs = runsOf(b), n = lenOf(runs);
  if (!n && !PLAIN[b.type]) return outOfList(blocks, i);
  if (MULTILINE.has(b.type)) return splitMultiline(blocks, i, runs, off, n);
  if (off === 0 && n) { const p = nextBlock(b, []); return { blocks: [...blocks.slice(0, i), p, ...blocks.slice(i)], sel: at(b.id) }; }    // 在最前面按 Enter：上面多一塊空的
  const rest = sliceRuns(runs, off), head = off === n ? b : withRuns(b, sliceRuns(runs, 0, off));
  // 展開的摺疊清單接在裡面；收起來的（含標題）接在整組後面
  if (b.type === 'toggle' && b.open !== false) { const p = withRuns(paragraph({ indent: clampIn(b.indent + 1) }), rest); return { blocks: swap(blocks, i, head, p), sel: at(p.id) }; }
  const folded = (b.type === 'toggle' && b.open === false) || (b.type === 'heading' && b.folded), end = folded && off === n ? foldEnd(blocks, i) : i + 1;
  const p = nextBlock(b, rest);
  return { blocks: [...blocks.slice(0, i), head, ...blocks.slice(i + 1, end), p, ...blocks.slice(end)], sel: at(p.id) };
}
// 引用、提示框裡 Enter 是換行；最後一行是空的再按一次就離開
function splitMultiline(blocks, i, runs, off, n) {
  const b = blocks[i], before = readableOf(sliceRuns(runs, 0, off));
  if (off === n && before.endsWith('\n')) { const p = paragraph({ indent: b.indent }); return { blocks: swap(blocks, i, withRuns(b, sliceRuns(runs, 0, off - 1)), p), sel: at(p.id) }; }
  return insertText(blocks, at(b.id, off), '\n', NONE);
}
// 空的清單項目再按 Enter（或 Backspace）：先往外退一層，到底了就變回一般文字
export function outOfList(blocks, i) {
  const b = blocks[i];
  if (b.indent > 0 && CONTINUES.has(b.type)) return { blocks: swap(blocks, i, setIndent(b, b.indent - 1)), sel: at(b.id) };
  return { blocks: swap(blocks, i, turnBlock(b, 'paragraph')), sel: at(b.id) };
}
export function foldEnd(blocks, i) {
  const b = blocks[i];
  if (b.type === 'toggle') return childEnd(blocks, i);
  let end = i + 1;
  while (end < blocks.length && !((blocks[end].type === 'heading' && blocks[end].level <= b.level) || blocks[end].indent < b.indent)) end++;
  return end;
}

// 在最前面按 Backspace。回 { pick:id } 表示前面是圖片這類東西，改成選取它
export function joinBackward(blocks, id) {
  const i = indexOf(blocks, id), b = blocks[i];
  if (!PLAIN[b.type]) return { blocks: swap(blocks, i, turnBlock(b, 'paragraph')), sel: at(b.id) };
  if (b.indent > 0) return { blocks: indentBlocks(blocks, [b.id], -1), sel: at(b.id) };
  const prev = neighbor(blocks, id, -1);
  if (!prev) return null;
  if (!isTextType(prev.type)) return isBlank(b) ? { blocks: swap(blocks, i), pick: prev.id } : { blocks, pick: prev.id };
  return merge(blocks, indexOf(blocks, prev.id), i);
}
// 在最後面按 Delete：把下一塊接上來
export function joinForward(blocks, id) {
  const i = indexOf(blocks, id), next = neighbor(blocks, id, 1);
  if (!next) return null;
  if (!isTextType(next.type)) return isBlank(blocks[i]) && PLAIN[blocks[i].type] ? { blocks: swap(blocks, i), pick: next.id } : { blocks, pick: next.id };
  return merge(blocks, i, indexOf(blocks, next.id));
}
function merge(blocks, i, j) {
  const a = blocks[i], b = blocks[j], off = sizeOf(a);
  // 上一塊是空白的一般文字：留下後面那塊的種類，不要把標題變成內文
  if (!off && PLAIN[a.type] && j === i + 1) return { blocks: swap(blocks, i), sel: at(b.id) };
  const list = swap(blocks, j);
  return { blocks: swap(list, i, withRuns(a, joinRuns(runsOf(a), runsOf(b)))), sel: at(a.id, off) };
}

// ── 種類、縮排、搬移 ──
const KEEP = ['id', 'indent', 'color', 'bg', 'align', 'locked'];
export function turnBlock(b, type, fields = {}) {
  const keep = Object.fromEntries(KEEP.filter((k) => b[k] !== undefined).map((k) => [k, b[k]])), def = blockType(type);
  if (isTextType(b.type) && isTextType(type)) return cached({ ...createBlock(type, { ...keep, ...fields }), content: b.content }, b);
  const taken = def?.from?.(b) || (isTextType(type) ? { content: writeInline(textRun(blockText(b))) } : { content: blockText(b) });
  return createBlock(type, { ...keep, ...taken, ...fields });
}
export function turnBlocks(blocks, ids, type, fields) {
  const set = new Set(ids);
  return blocks.map((b) => (set.has(b.id) ? turnBlock(b, type, fields) : b));
}
// 縮排：底下的一起動；不能比上一塊深超過一層
export function indentBlocks(blocks, ids, step) {
  const set = withChildren(blocks, ids), out = blocks.slice();
  const first = blocks.findIndex((b) => set.has(b.id));
  if (first < 0) return blocks;
  if (step > 0 && (first === 0 || blocks[first].indent > blocks[first - 1].indent)) return blocks;
  if (step < 0 && !blocks.some((b) => set.has(b.id) && b.indent > 0)) return blocks;
  if (step > 0 && [...set].some((id) => blocks[indexOf(blocks, id)].indent >= MAX_INDENT)) return blocks;
  out.forEach((b, i) => { if (set.has(b.id)) out[i] = setIndent(b, b.indent + step); });
  return out;
}
export function withChildren(blocks, ids) {
  const set = new Set(ids);
  for (const id of ids) { const i = indexOf(blocks, id); if (i >= 0) for (let j = i + 1, end = foldedOrDeeper(blocks, i); j < end; j++) set.add(blocks[j].id); }
  return set;
}
const foldedOrDeeper = (blocks, i) => (blocks[i].type === 'heading' && blocks[i].folded ? foldEnd(blocks, i) : childEnd(blocks, i));

// 搬到第 to 塊前面（to 是原本陣列的位置），整組平移到 indent 這一層
export function moveBlocks(blocks, ids, to, indent) {
  const set = withChildren(blocks, ids), moving = blocks.filter((b) => set.has(b.id));
  if (!moving.length) return blocks;
  const rest = blocks.filter((b) => !set.has(b.id)), at = to - blocks.slice(0, to).filter((b) => set.has(b.id)).length;
  const shift = indent === undefined ? 0 : indent - moving[0].indent;
  const list = [...rest.slice(0, at), ...moving.map((b) => (shift ? setIndent(b, b.indent + shift) : b)), ...rest.slice(at)];
  return list.every((b, i) => b === blocks[i]) ? blocks : list;
}
// 往上、往下搬一格
export function moveStep(blocks, ids, dir) {
  const set = withChildren(blocks, ids), first = blocks.findIndex((b) => set.has(b.id)), last = blocks.findLastIndex ? blocks.findLastIndex((b) => set.has(b.id)) : blocks.map((b) => set.has(b.id)).lastIndexOf(true);
  const level = blocks[first]?.indent ?? 0;
  if (dir < 0) {
    if (first <= 0) return blocks;
    let j = first - 1;
    while (j > 0 && blocks[j].indent > level) j--;
    return moveBlocks(blocks, ids, j, Math.min(level, blocks[j].indent));
  }
  const next = blocks[last + 1];
  if (!next) return blocks;
  const end = next.indent >= level ? foldedOrDeeper(blocks, last + 1) : last + 2;
  return moveBlocks(blocks, ids, end, Math.min(level, next.indent));
}
export function duplicateBlocks(blocks, ids) {
  const set = withChildren(blocks, ids), list = blocks.filter((b) => set.has(b.id));
  const copy = cloneBlocks(list).map((b) => { const { taskId, ...rest } = b; return rest; });        // 複製出來的不該和原本那一條共用同一個待辦
  const end = blocks.map((b) => set.has(b.id)).lastIndexOf(true) + 1;
  return { blocks: [...blocks.slice(0, end), ...copy, ...blocks.slice(end)], ids: copy.map((b) => b.id) };
}

// ── 整段貼進來 ──
// slice：{ blocks, inline }；inline＝原本只選了一塊裡的一部分，貼上時接進文字裡，不另起一塊
export function insertSlice(blocks, sel, slice) {
  const cut = deleteRange(blocks, sel), list = slice.blocks;
  if (!list.length) return cut;
  const { id, off } = cut.sel.focus, i = indexOf(cut.blocks, id), b = cut.blocks[i];
  if (!isTextType(b.type)) return dropIn(cut.blocks, off ? i + 1 : i, i + (off ? 1 : 0), list, b.indent);
  const runs = runsOf(b), one = list.length === 1 && isTextType(list[0].type);
  if (one && (slice.inline || (list[0].type === 'paragraph' && lenOf(runs)))) return insertText(cut.blocks, cut.sel, runsOf(list[0]));
  if (!lenOf(runs) && (PLAIN[b.type] || list[0].type !== 'paragraph')) return dropIn(cut.blocks, i, i + 1, list, b.indent);
  return spliceIn(cut.blocks, i, runs, off, list, slice.inline);
}
const shifted = (list, base) => { const low = Math.min(...list.map((b) => b.indent || 0)); return list.map((b) => setIndent(b, (b.indent || 0) - low + base)); };
function dropIn(blocks, i, j, list, indent) {
  const put = shifted(list, indent), last = put.at(-1);
  if (!isTextType(last.type) && !blocks[j]) put.push(paragraph({ indent }));      // 後面沒有東西時多給一行，游標才有地方去
  return replaceRange(blocks, i, j, put);
}
// 貼在一段文字中間：頭尾是一般文字就接起來，其餘自成一塊
function spliceIn(blocks, i, runs, off, list, open) {
  const b = blocks[i], put = shifted(list, b.indent), head = sliceRuns(runs, 0, off), rest = sliceRuns(runs, off);
  const joinHead = isTextType(put[0].type) && (open || put[0].type === 'paragraph') && put.length > 1;
  const first = joinHead ? withRuns(b, joinRuns(head, runsOf(put.shift()))) : lenOf(head) ? withRuns(b, head) : null;
  const last = put.at(-1);
  let sel = { anchor: endOf(last), focus: endOf(last) };
  if (lenOf(rest)) {
    if (isTextType(last.type)) put[put.length - 1] = withRuns(last, joinRuns(runsOf(last), rest));
    else { const p = withRuns(paragraph({ indent: b.indent }), rest); put.push(p); sel = at(p.id); }
  }
  return { blocks: swap(blocks, i, ...(first ? [first] : []), ...put), sel };
}
// 選取的內容取出來。回 { blocks, inline }
export function sliceOf(blocks, sel) {
  const r = ordered(blocks, sel);
  if (!r) return { blocks: [], inline: false };
  const list = blocks.slice(r.i, r.j + 1), whole = (b) => (b.id !== r.from.id || r.from.off === 0) && (b.id !== r.to.id || r.to.off >= sizeOf(b));
  const out = list.filter((b) => isTextType(b.type) || whole(b)).map((b) => (!isTextType(b.type) || whole(b) ? b : withRuns(b, sliceRuns(runsOf(b), b.id === r.from.id ? r.from.off : 0, b.id === r.to.id ? r.to.off : Infinity))));
  return { blocks: out, inline: r.i === r.j && isTextType(list[0].type) && !(whole(list[0]) && list[0].type !== 'paragraph') };
}

// ── 給外面用 ──
export const outlineOf = (blocks) => outline(blocks);
const CJK = /[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF\u{20000}-\u{3FFFF}]/gu, WORDS = /[A-Za-z0-9\u00C0-\u024F]+(?:['’.-][A-Za-z0-9\u00C0-\u024F]+)*/g;
// 字數：中日韓一個字算一個，英文數字一個詞算一個；閱讀時間抓一分鐘 400 字
export function statsOf(blocks) {
  let words = 0, chars = 0, tasks = 0, done = 0;
  const count = (list) => { for (const b of list || []) {
    if (b.type === 'columns') { for (const c of b.cols || []) count(c.blocks); continue; }
    const t = blockText(b);
    chars += t.replace(/\s/g, '').length;
    words += (t.match(CJK) || []).length + (t.match(WORDS) || []).length;
    if (b.type === 'checkbox') { tasks++; if (b.checked) done++; }
  } };
  count(blocks);
  return { words, chars, blocks: blocks?.length || 0, tasks, done, minutes: words ? Math.max(1, Math.round(words / 400)) : 0 };
}

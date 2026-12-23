// 打字。原則：一般的字與輸入法讓瀏覽器自己打（拼字檢查、自動更正、選字窗才正常），打完再從畫面讀回來；
// 會動到結構的（換行、刪除、跨區塊取代、貼上、格式）一律攔下來改內容，再把畫面畫成新的樣子。
import { listen } from './surface.mjs';
import * as M from './model.mjs';
import { isTextType } from './registry.mjs';
import { marksOf, spliceRuns, lenOf, plainOf, textRun, parseInline, marksAt, sliceRuns, NONE } from './inline.mjs';
import { readRuns, marksOfNode, offsetIn } from './dom.mjs';
import { inlineTokens, inlineRuns } from '../fmt/blocks.mjs';
import { toggleMark } from './format.mjs';

// 事件是不是從特殊區塊裡面（或裡面的另一個編輯器）來的；是就不要碰
export const foreign = (s, e) => { const t = e.target.nodeType === 1 ? e.target : e.target.parentElement; return !t || !s.root.contains(t) || !!t.closest('.ed-isl,.ed-own') && s.root.contains(t.closest('.ed-isl,.ed-own')); };
const COMPOSE = new Set(['insertCompositionText', 'deleteCompositionText', 'insertFromComposition', 'deleteByComposition']);

export function bindInput(s) {
  const on = (type, fn) => listen(s.root, type, (e) => { if (!foreign(s, e)) fn(s, e); });
  const stops = [
    on('beforeinput', onBeforeInput), on('input', onInput),
    on('compositionstart', onComposeStart), on('compositionend', onComposeEnd),
    listen(window, 'pagehide', () => s.composing && syncFromDom(s, s.composing.id)),              // 組字到一半關掉頁面：先把畫面上的留下來
    listen(s.root, 'focus', () => { s.focused.value = true; if (s.current) s.rows.get(s.current)?.classList.add('is-cur'); s.root.classList.add('is-on'); }),
    listen(s.root, 'blur', (e) => { if (s.composing) onComposeEnd(s, { data: '', timeStamp: e.timeStamp }); s.focused.value = false; s.root.classList.remove('is-on'); s.leaveHost(); s.history.close(); s.opts.onBlur?.(); })
  ];
  return () => stops.forEach((f) => f());
}

// ── 瀏覽器準備要改內容 ──
function onBeforeInput(s, e) {
  const type = e.inputType;
  if (s.readOnly) return e.preventDefault();
  if (s.picked.peek() && !COMPOSE.has(type)) {
    e.preventDefault();
    if (type.startsWith('delete')) removePicked(s); else if (type === 'insertText' && e.data) { writeAfter(s); typeText(s, e.data); }
    return;
  }
  if (s.composing || e.isComposing || COMPOSE.has(type)) return;
  s.refresh();
  if (!s.sel) return e.preventDefault();
  if (type === 'insertReplacementText' || type === 'insertText') {
    const text = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
    if (typesNatively(s, type, text)) return;
    e.preventDefault();
    return typeText(s, text, rangeOf(s, e, type));
  }
  e.preventDefault();
  if (type === 'insertParagraph' && s.popup.peek()?.i >= 0 && s.opts.popupKey?.({ key: 'Enter' })) return undefined;          // 手機鍵盤的 Enter 只送這個，不送按鍵
  if (type === 'insertParagraph') return s.opts.single ? s.opts.onEnter?.() ?? (s.opts.singleLine ? null : typeText(s, '\n')) : enter(s);
  if (type === 'insertLineBreak') return s.opts.singleLine ? null : lineBreak(s);
  if (type.startsWith('delete')) return erase(s, e, type);
  if (type === 'historyUndo') return s.undo();
  if (type === 'historyRedo') return s.redo();
  if (FORMAT[type]) return toggleMark(s, FORMAT[type]);
  const text = type.startsWith('insert') && (e.data ?? e.dataTransfer?.getData('text/plain'));          // 聽寫、鍵盤的剪貼簿建議
  return text ? typeText(s, text) : undefined;
}
const FORMAT = { formatBold: 'bold', formatItalic: 'italic', formatUnderline: 'underline', formatStrikeThrough: 'strike', formatSuperscript: 'sup', formatSubscript: 'sub' };

// 游標在一段文字中間、樣式也對：交給瀏覽器打
function typesNatively(s, type, text) {
  if (text.includes('\n')) return false;
  const { anchor, focus } = s.sel, sel = getSelection(), node = sel.focusNode, row = s.rows.get(focus.id);
  if (anchor.id !== focus.id || !row?._txt || row._b.locked || node?.nodeType !== 3 || sel.anchorNode !== node || !row._txt.contains(node)) return false;
  if (type === 'insertReplacementText') return true;
  if (!M.isCaret(s.sel)) return false;
  return marksOfNode(row._txt, node) === s.typingMarks();
}
function rangeOf(s, e, type) {
  const r = type === 'insertReplacementText' && e.getTargetRanges?.()[0], a = r && s.pointOf(r.startContainer, r.startOffset), b = r && s.pointOf(r.endContainer, r.endOffset);
  return a && b ? { anchor: a, focus: b } : s.sel;
}
export function typeText(s, text, sel = s.sel) {
  if (s.refuseLocked()) return;
  const caret = M.isCaret(sel), marks = caret ? s.typingMarks() : marksAt(s.runs(M.ordered(s.doc, sel).from.id), M.ordered(s.doc, sel).from.off + 1);
  const r = M.insertText(s.doc, sel, text, isTextType(s.block(sel.focus.id)?.type) ? marks : NONE), one = caret && !text.includes('\n');
  s.apply(r.blocks, { sel: r.sel, label: '打字', merge: one ? 'type:' + r.sel.focus.id : null });
  afterTyping(s, text);
}

// ── 瀏覽器改完了：讀回來 ──
function onInput(s, e) {
  if (s.composing || e.isComposing) return s.tick.value++;
  const id = s.rowOf(getSelection().focusNode)?._b.id || s.current;
  if (id && syncFromDom(s, id)) afterTyping(s, e.data || '');
}
export function syncFromDom(s, id) {
  const row = s.rows.get(id);
  if (!row?._txt) return false;
  const runs = readRuns(row._txt), sel = s.readSelection() || s.sel;
  s.pending = null;
  if (plainOf(runs) === plainOf(M.runsOf(row._b)) && JSON.stringify(runs) === JSON.stringify(M.runsOf(row._b))) { s.sel = sel; s.settle(id); return false; }
  s.setRuns(id, runs, { sel, drawn: true });
  if (!s.opts.native) s.reveal();
  return true;
}

// ── 輸入法 ──
// 組字期間完全不碰這一塊的畫面，也不改內容；開始前把選到的字先刪掉、把游標放進樣式正確的位置。
function onComposeStart(s) {
  if (s.readOnly) return;
  if (s.picked.peek()) writeAfter(s);
  s.refresh();
  if (!s.sel) return;
  if (!M.isCaret(s.sel) && !s.refuseLocked()) { const r = M.deleteRange(s.doc, s.sel); s.apply(r.blocks, { sel: r.sel, label: '打字', merge: 'type:' + r.sel.focus.id }); }
  const { id } = s.sel.focus, row = s.rows.get(id), node = getSelection().focusNode;
  if (!row?._txt) return;
  if (!(node.nodeType === 3 && row._txt.contains(node) && marksOfNode(row._txt, node) === s.typingMarks()) && lenOf(s.runs(id))) s.setPending(s.typingMarks());
  s.composing = { id };
  s.root.classList.add('is-composing');
  row._txt.classList.remove('is-empty');                       // 提示文字先收起來，不要跟正在組的字疊在一起
}
function onComposeEnd(s, e) {
  const was = s.composing;
  if (!was) return;
  s.composedAt = e.timeStamp;
  s.root.classList.remove('is-composing');
  s.composing = null;
  const row = s.rows.get(was.id);
  if (!row) return;
  // 先記內容；要不要重畫等這一輪事件跑完再說，有些輸入法會馬上接著組下一個字
  const runs = readRuns(row._txt), sel = s.readSelection() || s.sel, changed = JSON.stringify(runs) !== JSON.stringify(M.runsOf(row._b));
  s.pending = null;
  if (changed) { const hold = s.settle; s.settle = () => {}; try { s.setRuns(was.id, runs, { sel, drawn: true }); } finally { s.settle = hold; } } else s.sel = sel;
  setTimeout(() => {
    if (s.composing || !s.rows.has(was.id)) return;
    s.settle(was.id);
    if (s.late) { s.late = false; s.draw(); if (s.hasFocus() && s.sel) s.place(s.sel); }
    if (changed) { s.reveal(); afterTyping(s, e.data || ''); }
  }, 0);
}
// 整塊選取時直接打字：接在那一塊後面寫。不蓋掉它，也不會吃掉打的字（輸入法擋不住，一定要給它一個落點）
function writeAfter(s) {
  const id = s.head || s.picked.peek().at(-1), b = s.block(id);
  if (isTextType(b.type) && !b.locked) return s.select(M.at(id, M.sizeOf(b)));
  const p = M.paragraph({ indent: b.indent || 0 }), list = s.doc.slice();
  list.splice(M.indexOf(s.doc, id) + 1, 0, p);
  return s.apply(list, { sel: M.at(p.id), label: '新增一段' });
}
// 這個按鍵是不是輸入法的。Safari 會在組字結束後才送出那個 Enter，要多擋一次
export function imeKey(s, e) {
  if (e.isComposing || e.keyCode === 229 || s.composing) return true;
  if (e.key === 'Enter' && s.composedAt && Math.abs(e.timeStamp - s.composedAt) < 60) { s.composedAt = 0; return /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium/.test(navigator.userAgent); }
  return false;
}

// ── 換行與刪除 ──
export function enter(s) {
  if (s.refuseLocked()) return;
  const r = M.splitBlock(s.doc, s.sel);
  s.apply(r.blocks, { sel: r.sel, label: '換行' });
}
export function lineBreak(s) {
  if (s.refuseLocked()) return;
  const r = M.insertText(s.doc, s.sel, '\n', s.typingMarks());
  s.apply(r.blocks, { sel: r.sel, label: '換行' });
}
function erase(s, e, type) {
  if (!M.isCaret(s.sel)) return eraseSelection(s);
  if (s.refuseLocked()) return;
  const back = !/Forward/.test(type), { id, off } = s.sel.focus, n = M.sizeOf(s.block(id));
  if (back && off === 0) return join(s, M.joinBackward(s.doc, id)) ?? s.opts.onLeave?.('up');          // 最前面再往前刪：交給外面（通常是回到標題）
  if (!back && off >= n) return join(s, M.joinForward(s.doc, id));
  const to = target(s, e, id, off, back), range = { anchor: { id, off: Math.min(off, to) }, focus: { id, off: Math.max(off, to) } }, r = M.deleteRange(s.doc, range);
  s.apply(r.blocks, { sel: r.sel, label: '刪除', merge: 'erase:' + id });
}
// 要刪到哪裡：一個字、一個詞、一行，瀏覽器都算好了（表情符號、組合字也對）
function target(s, e, id, off, back) {
  const r = e.getTargetRanges?.()[0], p = r && (back ? s.pointOf(r.startContainer, r.startOffset) : s.pointOf(r.endContainer, r.endOffset));
  if (p && p.id === id && p.off !== off) return p.off;
  if (p && p.id !== id) return back ? 0 : M.sizeOf(s.block(id));
  const text = plainOf(s.runs(id)), one = back ? [...text.slice(0, off)].pop() : [...text.slice(off)][0];
  return back ? off - (one?.length || 1) : off + (one?.length || 1);
}
export function eraseSelection(s, label = '刪除') {
  if (s.refuseLocked()) return;
  const r = M.deleteRange(s.doc, s.sel);
  s.apply(r.blocks, { sel: r.sel, label });
}
// 回 null 表示前面（或後面）沒有東西可以接
function join(s, r) {
  if (!r) return null;
  const left = new Set(r.blocks), hurt = s.doc.filter((b) => b.locked && !left.has(b)).map((b) => b.id);
  if (hurt.length) return s.refuseLocked(hurt);
  return r.pick ? s.apply(r.blocks, { pick: r.pick, label: '刪除' }) : s.apply(r.blocks, { sel: r.sel, label: '接成一段' });
}
export function removePicked(s, label = '刪除') {
  const picked = s.picked.peek(), ids = picked && s.withHidden(picked).map((b) => b.id);
  if (!ids || s.refuseLocked(ids)) return;
  const r = M.removeBlocks(s.doc, ids);
  if (s.opts.touch && !s.hasFocus()) {          // 用手指操作、鍵盤沒開著：刪掉之後也不要把鍵盤叫出來
    s.showPicks(null);
    s.apply(r.blocks, { label });
    s.sel = r.sel;
    return;
  }
  s.apply(r.blocks, isTextType(r.blocks.find((b) => b.id === r.sel.focus.id)?.type) ? { sel: r.sel, label } : { pick: r.sel.focus.id, label });
}

// ── 打出來的快捷 ──
const HEAD = [
  [/^(#{1,6}|＃{1,6}) $/, (m) => ['heading', { level: m[1].length }]],
  [/^[-*+・] $/, () => ['bullet']],
  [/^(\d{1,4})[.)、．] ?$/, (m, typed) => (typed === ' ' || m[0].endsWith('、') || m[0].endsWith('．') ? ['numbered', +m[1] > 1 ? { start: +m[1] } : {}] : null)],
  [/^(?:\[( |x|X)?\]|【】|［］) $/, (m) => ['checkbox', { checked: /x/i.test(m[1] || '') }]],
  [/^[>＞] $/, () => ['quote']],
  [/^(?:!!|！！) ?$/, (m, typed) => (typed === ' ' || typed.endsWith('！') ? ['callout'] : null)],
  [/^```$/, () => ['code']], [/^(?:---|———|——)$/, (m) => (m[0] === '——' ? null : ['divider'])]
];
const CLOSERS = /[*~=`$)\]}」]$/;
// 每打一個（或一組）字之後看一次：行首符號變成區塊、成對的符號變成樣式、特別的字叫出小選單
export function afterTyping(s, typed) {
  if (!M.isCaret(s.sel) || !typed) return;
  const { id, off } = s.sel.focus, b = s.block(id);
  if (!isTextType(b?.type)) return;
  const before = plainOf(sliceRuns(s.runs(id), 0, off));
  if (/[。！？\n]$/.test(typed)) s.history.close();                              // 一句話算一步復原
  if (!s.opts.single && lineStart(s, b, before, typed)) return;
  if (CLOSERS.test(typed) && closePair(s, id, off)) return;
  s.opts.onTyped?.(before, typed);
}
function lineStart(s, b, before, typed) {
  if (before.length > 7 || !/^(?:paragraph|bullet|numbered|checkbox|toggle|quote)$/.test(b.type)) return false;
  for (const [re, make] of HEAD) {
    const m = re.exec(before), hit = m && make(m, typed);
    if (!hit || (b.type !== 'paragraph' && b.type === hit[0])) continue;
    convertAtStart(s, b, before.length, ...hit);
    return true;
  }
  return false;
}
// 先把符號拿掉再換種類，兩步分開記：按一次復原就回到打出來的符號
function convertAtStart(s, b, cut, type, fields) {
  s.history.close();
  const i = M.indexOf(s.doc, b.id), rest = M.withRuns(b, spliceRuns(M.runsOf(b), 0, cut)), next = M.turnBlock(rest, type, fields), list = s.doc.slice();
  list[i] = next;
  if (isTextType(type)) s.apply(list, { sel: M.at(b.id, 0), label: '換成' + type });
  else if (type === 'code') { s.apply(list, { pick: b.id, label: '插入程式碼' }); s.opts.enterView?.(b.id); }
  else { list[i] = M.turnBlock(M.withRuns(b, []), type, fields); const p = M.withRuns(M.paragraph({ indent: b.indent }), M.runsOf(rest)); list.splice(i + 1, 0, p); s.apply(list, { sel: M.at(p.id), label: '插入分隔線' }); }
  s.history.close();
}
// 剛剛打的這個字讓 **粗體**、[文字](網址) 這類寫法成對了：換成樣式，符號拿掉。用 fmt/ 的解析器認，規則才會跟存檔一致
function closePair(s, id, off) {
  const runs = s.runs(id), hit = pairBefore(runs, off);
  if (!hit) return false;
  s.history.close();
  const next = spliceRuns(runs, hit.from, off, hit.runs), end = hit.from + lenOf(hit.runs), base = hit.base;
  s.setRuns(id, next, { sel: M.at(id, end), label: '套用格式', merge: null });
  if (marksAt(next, end) !== base) s.setPending(base);                          // 接著打的字回到原本的樣式
  s.history.close();
  return true;
}
export function pairBefore(runs, off) {
  let at = 0, run = null;
  for (const r of runs) { const n = r.atom ? 1 : r.text.length; if (off <= at + n) { run = r; break; } at += n; }
  if (!run || run.atom || run.marks.code) return null;
  const text = run.text.slice(0, off - at), tokens = inlineTokens(text, { pos: true }), last = tokens[tokens.length - 1];
  if (!last || last.to !== text.length || last.t === 'text' || last.t === 'br' || last.t === 'tag' || last.auto || last.t === 'html' || last.t === 'comment') return null;
  if (last.t === 'italic' && text[last.from - 1] === '*') return null;              // **粗體* 還差一個星號
  if (last.t === 'math' && !last.display && text[last.from - 1] === '$') return null;
  const inner = parseInline(text.slice(last.from)).map((r) => ({ ...r, marks: marksOf({ ...run.marks, ...r.marks }) }));
  return lenOf(inner) ? { from: at + last.from, runs: inner, base: run.marks } : null;
}
export { offsetIn, inlineRuns, textRun };

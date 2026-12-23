// 鍵盤。照大家用慣的試算表：方向、Tab、Enter、F2、Ctrl＋方向、Ctrl＋B……。回傳 true 表示這個鍵已經處理了。
import { cycleAbs, helpAt, isFormula } from '../fx.mjs';
import * as ops from '../ops.mjs';
import { MAX_ROWS, MAX_COLS } from '../../../calc/refs.mjs';
import { today, hm } from '../../../core/time.mjs';

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
export const KEYS = [['Enter', '往下一格'], ['Tab', '往右一格'], ['F2', '改這一格'], ['mod+↓', '跳到資料盡頭'], ['shift+↓', '選更多'], ['mod+a', '選整塊、整張'], ['mod+space', '選整欄'], ['shift+space', '選整列'], ['mod+d', '往下填滿'], ['mod+r', '往右填滿'], ['mod+Enter', '選到的都填一樣的'], ['alt+Enter', '格子裡換行'], ['F4', '切換 $A$1'], ['alt+=', '自動加總'], ['mod+;', '今天的日期'], ['mod+shift+l', '篩選'], ['mod+f', '尋找'], ['mod+h', '取代'], ['mod+k', '連結'], ['shift+F2', '註解'], ['mod+shift+1', '千分位'], ['mod+shift+5', '百分比'], ['mod+shift+PageDown', '下一張工作表']];

/** 沒有在打字時的鍵。a：{ find, options, menu } 畫面上的動作 */
export function readyKey(s, e, a = {}) {
  const mod = e.ctrlKey || e.metaKey, k = e.key, low = k.toLowerCase(), v = s.sel.peek(), done = (fn) => { e.preventDefault(); e.stopPropagation(); fn?.(); return true; }, arrow = ARROWS[k];
  if (arrow) { if (e.altKey) return k === 'ArrowDown' ? done(() => a.options?.()) : false; return done(() => (mod ? s.jump(...arrow, { extend: e.shiftKey }) : s.move(...arrow, { extend: e.shiftKey }))); }
  if (k === 'Enter') return done(() => { if (mod || e.altKey) return; s.walk(e.shiftKey ? -1 : 1, 0); }); if (k === 'Tab') return done(() => s.walk(0, e.shiftKey ? -1 : 1)); if (k === 'Escape') { if (s.copied.peek()) return done(() => { s.copied.value = null; }); if (s.finding.peek()) return done(() => { s.finding.value = null; }); if (s.panel.peek()) return done(() => s.closePanel()); return false; }
  if (k === 'F2') return done(() => (e.shiftKey ? ops.editNote(s) : s.startEdit())); if (k === 'Backspace' || k === 'Delete') return done(() => { if (!s.locked) ops.clear(s); }); if (k === 'PageDown' || k === 'PageUp') return done(() => { const d = k === 'PageDown' ? 1 : -1; if (mod && e.shiftKey) { const list = s.book.sheets.filter((x) => !x.hidden); s.show(list[(list.indexOf(s.sheet) + d + list.length) % list.length]); return; } const n = s.grid?.pageRows() || 20, to = Math.max(0, Math.min(s.sheet.rows - 1, (e.shiftKey ? v.fr : v.row) + d * n)); s.pick(s.seen('row', to, -d) ?? to, e.shiftKey ? v.fc : v.col, { extend: e.shiftKey }); });
  if (k === 'Home') return done(() => s.pick(mod ? 0 : e.shiftKey ? v.fr : v.row, 0, { extend: e.shiftKey })); if (k === 'End') return done(() => { const b = s.sheet.bounds(); if (!b) return; if (mod) s.pick(b.r2, b.c2, { extend: e.shiftKey }); else { const line = s.sheet.lines[v.row] || []; let c = line.length - 1; while (c > 0 && line[c]?.value == null) c--; s.pick(v.row, Math.max(0, c), { extend: e.shiftKey }); } });
  if (k === ' ' && (mod || e.shiftKey)) return done(() => { const b = s.box; if (mod && e.shiftKey) s.pickAll(); else if (mod) s.sel.value = { ...v, boxes: [{ r1: 0, c1: b.c1, r2: MAX_ROWS - 1, c2: b.c2 }] }; else s.sel.value = { ...v, boxes: [{ r1: b.r1, c1: 0, r2: b.r2, c2: MAX_COLS - 1 }] }; });
  if (e.altKey && (k === '=' || e.code === 'Equal')) return done(() => ops.autosum(s)); if (k === ' ' && !mod && !e.altKey && s.grid?.look(v.row, v.col)?.checked !== undefined) return done(() => !s.locked && s.tick()); if (!mod) return false;
  if (low === 'z') return done(() => (e.shiftKey ? s.redo() : s.undo())); if (low === 'y') return done(() => s.redo()); if (low === 'a') return done(() => s.pickAll()); if (low === 'f' && !e.shiftKey) return done(() => a.find?.()); if (low === 'h' && !e.shiftKey) return done(() => a.find?.(true)); if (k === 'Enter') return true;
  if (s.locked) return false; if (e.shiftKey) { const n = { Digit1: 'thousands', Digit3: 'date', Digit4: 'twd', Digit5: 'percent', Backquote: 'general' }[e.code]; if (n) return done(() => ops.setNum(s, ops.numCode(n))); if (low === 'l') return done(() => ops.toggleFilter(s)); if (low === 'x') return done(() => ops.toggle(s, 's')); if (e.code === 'Semicolon') return done(() => s.do('輸入時間', (x) => x.set({ row: v.row, col: v.col }, hm()))); if (low === 'v') { s.pasteOnly = 'values'; return false; } return false; }
  const act = { b: () => ops.toggle(s, 'b'), i: () => ops.toggle(s, 'i'), u: () => ops.toggle(s, 'u'), d: () => ops.fillDown(s, 'row'), r: () => ops.fillDown(s, 'col'), k: () => ops.editLink(s), ';': () => s.do('輸入日期', (x) => x.set({ row: v.row, col: v.col }, today())), '\\': () => ops.clear(s, 'formats'), 1: () => s.openPanel('format') }[low]; return act ? done(act) : false;
}

/** 正在打字時的鍵。el 是正在打的那個輸入框。hint：提示清單 { i, list, accept(i), close() } 或 null */
export function typingKey(s, e, el, hint) {
  if (e.isComposing || e.keyCode === 229) return false; const ed = s.edit.peek(), mod = e.ctrlKey || e.metaKey, k = e.key, done = (fn) => { e.preventDefault(); e.stopPropagation(); fn?.(); return true; }; if (!ed) return false;
  if (hint?.list?.length) { if (k === 'ArrowDown' || k === 'ArrowUp') return done(() => hint.go(k === 'ArrowDown' ? 1 : -1)); if (k === 'Tab' || (k === 'Enter' && !mod && hint.touched)) return done(() => hint.accept()); if (k === 'Escape') return done(() => hint.close()); }
  if (k === 'Escape') return done(() => s.cancel()); if (k === 'Enter') { if (e.altKey) return done(() => insertAt(s, el, '\n')); return done(() => { if (s.commit({ fill: mod }) && !mod) s.walk(e.shiftKey ? -1 : 1, 0); }); } if (k === 'Tab') return done(() => { if (s.commit()) s.walk(0, e.shiftKey ? -1 : 1); });
  if (k === 'F4') { const n = cycleAbs(ed.text, el.selectionStart); return done(() => n && s.type(n.text, n.caret, { force: Date.now() })); } if (k === 'F2') return done(() => { s.edit.value = { ...ed, typing: !ed.typing }; }); if (mod && k.toLowerCase() === 'z') { e.stopPropagation(); return true; }
  const arrow = ARROWS[k]; if (arrow && ed.typing && !e.altKey) { if (isFormula(ed.text)) { if (s.canPoint()) return done(() => s.pointMove(...arrow, e.shiftKey)); return false; } if (ed.where === 'cell' && !e.shiftKey && !mod) return done(() => { if (s.commit()) s.move(...arrow); }); } e.stopPropagation(); return false;
}
export function insertAt(s, el, text) { const a = el.selectionStart, b = el.selectionEnd, t = s.edit.peek().text; s.type(t.slice(0, a) + text + t.slice(b), a + text.length, { force: Date.now() }); }
export { helpAt };

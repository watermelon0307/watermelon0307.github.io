// 行內內容的剪與接：切開、插入、換掉、加樣式、打到一半的 Markdown 變成樣式。純函式，Node 也能跑。
// 位置一律用「看得到的字」算：一個換行、一個筆記連結、一條算式、一個註腳都算 1；#標籤 照字數（含 #）。
import { inlineTokens, tokensToInline, inlineRuns } from '../fmt/blocks.mjs';

export const ATOM = '\uFFFC';                                     // 不能逐字編輯的東西在純文字裡的代表
const ORDER = ['link', 'bg', 'color', 'underline', 'html', 'mark', 'strike', 'bold', 'italic', 'sub', 'sup', 'kbd'];
export const NONE = new Map();

// ── content ↔ 一段一段（runs） ──
const cache = new Map();
export function runsOf(content) {
  const s = String(content ?? '');
  let r = cache.get(s);
  if (!r) { r = inlineRuns(inlineTokens(s)).flatMap(keepRaw); if (cache.size > 500) cache.clear(); cache.set(s, r); }
  return r;
}
// 寫成 \#這樣 的字是使用者不要它變標籤：記下來，之後邊打邊認的時候跳過
const keepRaw = (r) => { if (r.t !== 'text' || r.marks.has('link') || !MAYBE.test(r.text)) return [r]; const x = live([r]); return x.changed ? x.runs.map((y) => (y.t === 'text' && !y.marks.has('link') ? y : { t: 'text', text: showRun(y), marks: r.marks, keep: true })) : [r]; };
export function runsToTokens(runs) {
  return runs.map(({ marks, ...leaf }) => {
    let k = leaf;
    for (let i = ORDER.length - 1; i >= 0; i--) {
      const m = ORDER[i]; if (!marks?.has(m)) continue;
      const v = marks.get(m);
      if (m === 'link') k = { t: 'link', ...v, children: [k] };
      else if (m === 'color' || m === 'bg') k = { t: m, color: v, children: [k] };
      else if (m === 'html') k = v.reduceRight((c, h) => ({ t: 'html', ...h, children: [c] }), k);
      else k = { t: m, children: [k] };
    }
    return k;
  });
}
export const toContent = (runs) => tokensToInline(runsToTokens(live(runs).runs));

export const sizeOf = (r) => (r.t === 'text' || r.t === 'code' ? r.text.length : r.t === 'tag' ? r.target.length + 1 : 1);
export const runsSize = (runs) => runs.reduce((n, r) => n + sizeOf(r), 0);
export const sizeOfContent = (content) => runsSize(runsOf(content));
const showRun = (r) => (r.t === 'text' || r.t === 'code' ? r.text : r.t === 'tag' ? '#' + r.target : r.t === 'br' ? '\n' : ATOM);
export const plainRuns = (runs) => runs.map(showRun).join('');
// 給規則與選單看的純文字，長度剛好等於位置數
export const plainOf = (content) => plainRuns(runsOf(content));

// ── 邊打邊認：#標籤、直接貼的網址 ──
const MAYBE = /#|https?:\/\/|www\.|@/i;
const same = (a, b) => a === b || (a.size === b.size && [...a].every(([k, v]) => b.has(k) && (v === b.get(k) || JSON.stringify(v) === JSON.stringify(b.get(k)))));
export function join(runs) {
  const out = [];
  for (const r of runs) { const p = out[out.length - 1]; if (!sizeOf(r)) continue; if (p && (r.t === 'text' || r.t === 'code') && p.t === r.t && !p.keep && !r.keep && same(p.marks, r.marks)) out[out.length - 1] = { ...p, text: p.text + r.text }; else out.push(r); }
  return out;
}
// 回傳 { runs, changed }：changed 代表有字變成標籤／連結，或原本是、現在不是了
export function live(list) {
  let changed = false;
  const flat = join(list.map((r) => (r.t === 'tag' ? { t: 'text', text: '#' + r.target, marks: r.marks } : r.marks.get('link')?.auto ? { ...r, marks: without(r.marks, 'link') } : r)));
  const out = [];
  for (const r of flat) {
    if (r.t !== 'text' || r.keep || r.marks.has('link') || !MAYBE.test(r.text)) { out.push(r); continue; }
    const before = out.length ? showRun(out[out.length - 1]).slice(-1) : '', glued = before && /[\p{L}\p{N}]/u.test(before);
    let at = 0; const tokens = inlineTokens(r.text, { pos: true });
    for (const k of tokens) {
      const url = k.t === 'link' && k.auto, tag = k.t === 'tag';
      if ((!url && !tag) || (k.from === 0 && glued)) continue;
      if (k.from > at) out.push({ ...r, text: r.text.slice(at, k.from) });
      const src = r.text.slice(k.from, k.to);
      out.push(tag ? { t: 'tag', target: src.slice(1), text: src, marks: r.marks } : { t: 'text', text: src, marks: new Map(r.marks).set('link', { href: k.href, auto: true }) });
      at = k.to; changed = true;
    }
    if (at < r.text.length) out.push(at ? { ...r, text: r.text.slice(at) } : r);
  }
  return { runs: out, changed };
}
const without = (marks, k) => { const m = new Map(marks); m.delete(k); return m; };

// ── 剪、接、換 ──
function part(r, s, e) { return r.t === 'text' || r.t === 'code' ? { ...r, text: r.text.slice(s, e) } : r.t === 'tag' ? { t: 'text', text: ('#' + r.target).slice(s, e), marks: r.marks } : r; }
export function cut(runs, a, b = Infinity) {
  const out = []; let pos = 0;
  for (const r of runs) { const n = sizeOf(r), s = Math.max(a - pos, 0), e = Math.min(b - pos, n); if (e > s) out.push(s === 0 && e === n ? r : part(r, s, e)); pos += n; if (pos >= b) break; }
  return out;
}
export const slice = (content, a, b) => toContent(cut(runsOf(content), a, b));
export const concat = (...contents) => toContent(contents.flatMap((c) => (typeof c === 'string' ? runsOf(c) : c)));
export const textRuns = (text, marks = NONE) => String(text ?? '').split('\n').flatMap((p, i) => [...(i ? [{ t: 'br', text: '\n', marks }] : []), ...(p ? [{ t: 'text', text: p, marks }] : [])]);
export const fromText = (text) => toContent(textRuns(text));
// 把 a–b 換成新的內容（字串＝content，陣列＝runs）。回傳 { content, end }：end 是新內容後面的位置
export function replace(content, a, b, put = []) {
  const runs = runsOf(content), mid = typeof put === 'string' ? runsOf(put) : put;
  return { content: toContent([...cut(runs, 0, a), ...mid, ...cut(runs, b)]), end: a + runsSize(mid) };
}

// ── 樣式 ──
// 這個位置打字會是什麼樣式：看左邊那個字（最前面就看右邊）
export function marksAt(content, o) {
  const runs = runsOf(content); let pos = 0;
  for (const r of runs) { const n = sizeOf(r); if (o <= pos + n && (o > pos || !pos)) return { marks: r.marks, code: r.t === 'code', link: r.marks.get('link') || null }; pos += n; }
  return { marks: NONE, code: false, link: null };
}
const inked = (r) => r.t !== 'br' && (r.t !== 'text' || /\S/.test(r.text));
export function hasMark(content, a, b, name, value) {
  const list = cut(runsOf(content), a, b).filter(inked);
  return list.length > 0 && list.every((r) => (name === 'code' ? r.t === 'code' : r.marks.has(name) && (value === undefined || r.marks.get(name) === value)));
}
// value：true 加上、null 拿掉、其他值＝顏色名稱或 { href }
export function setMark(content, a, b, name, value) {
  const runs = runsOf(content), mid = cut(runs, a, b).map((r) => {
    if (name === 'code') return value ? (r.t === 'text' || r.t === 'tag' ? { t: 'code', text: showRun(r), marks: r.marks } : r) : r.t === 'code' ? { ...r, t: 'text' } : r;
    const marks = new Map(r.marks); if (value === null || value === false) marks.delete(name); else marks.set(name, value);
    return { ...r, marks };
  });
  return toContent([...cut(runs, 0, a), ...mid, ...cut(runs, b)]);
}
export const clearMarks = (content, a, b) => { const runs = runsOf(content); return toContent([...cut(runs, 0, a), ...cut(runs, a, b).map((r) => ({ ...r, t: r.t === 'code' ? 'text' : r.t, marks: r.marks.has('link') ? new Map([['link', r.marks.get('link')]]) : NONE })), ...cut(runs, b)]); };
// 這個位置所在的連結從哪到哪
export function linkAround(content, o) {
  let pos = 0, hit = null;
  for (const r of runsOf(content)) { const n = sizeOf(r), l = r.marks.get('link'); if (l && o >= pos && o <= pos + n) { if (hit && hit.href === l.href && hit.to === pos) hit.to = pos + n; else if (!hit || o > pos) hit = { href: l.href, auto: !!l.auto, from: pos, to: pos + n }; } else if (l && hit && hit.to === pos && hit.href === l.href) hit.to = pos + n; pos += n; }
  return hit;
}

// ── 游標一格一格走：表情符號、組合字不能切一半 ──
let seg;
const segs = (s) => { if (seg === undefined) seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null; return seg ? [...seg.segment(s)].map((x) => x.segment) : s.match(/(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\p{M}|\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*|[\s\S])\p{M}*/gu) || []; };
export const stepBack = (plain, o) => o - (segs(plain.slice(Math.max(0, o - 24), o)).pop() || '').length;
export const stepForward = (plain, o) => o + (segs(plain.slice(o, o + 24))[0] || '').length;

// ── 打完最後一個符號就變成樣式 ──
const CLOSERS = '*~=`$)]>';
const TURN = new Set(['bold', 'italic', 'strike', 'mark', 'underline', 'sub', 'sup', 'kbd', 'color', 'bg', 'code', 'math', 'link', 'wiki', 'embed', 'blockref', 'footnote', 'image']);
// content 在位置 o 之前的字剛好收成一個完整的語法 → { from, to: o, put: runs }；不是就回 null
export function markRule(content, o, typed) {
  if (!typed || !CLOSERS.includes(typed.slice(-1))) return null;
  const runs = runsOf(content), text = plainRuns(runs).slice(0, o), line = text.lastIndexOf('\n') + 1, s = text.slice(line);
  const last = inlineTokens(s, { pos: true }).pop();
  if (!last || last.to !== s.length || !TURN.has(last.t) || last.auto) return null;
  if (last.t === 'italic' && s[last.from - 1] === s[last.from]) return null;   // 「**粗體*」還沒打完，不要先變成斜體
  const from = line + last.from, src = s.slice(last.from), inner = last.children ? tokensInner(last) : '';
  // 裡面本來就有樣式的（粗體裡已經有連結）：只拿掉頭尾的符號，中間保留原樣
  if (last.children && inner !== null) {
    const head = src.indexOf(inner), tail = src.length - head - inner.length;
    if (head > 0 && inner) {
      const mid = cut(runs, from + head, o - tail), value = last.t === 'link' ? { href: last.href, ...(last.title ? { title: last.title } : {}) } : last.t === 'color' || last.t === 'bg' ? last.color : true;
      return { from, to: o, put: mid.map((r) => ({ ...r, marks: new Map(r.marks).set(last.t, value) })) };
    }
  }
  return { from, to: o, put: inlineRuns([last]).map(({ from: _f, to: _t, ...r }) => r) };
}
// 容器裡面的原文（只有一段純文字時）；裡面還有別的語法就交給解析器的結果
const tokensInner = (k) => (k.children.length === 1 && k.children[0].t === 'text' ? k.children[0].text : null);

// ── 行首的縮寫：'# '、'- '、'1. '、'[] '、'> '、'```'、'---' ──
const half = (s) => s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ').replace(/【/g, '[').replace(/】/g, ']').replace(/。/g, '.').replace(/、/g, '.').replace(/—/g, '-').replace(/〉|》/g, '>');
// before＝游標前的字（從區塊開頭算起）。回 { type, 欄位…, drop: 要拿掉幾個字 }
export function blockRule(before, { whole = false } = {}) {
  if (before.length > 12 || before.includes(ATOM)) return null;
  const s = half(before), out = (type, more = {}) => ({ type, ...more, drop: before.length });
  let m;
  if (whole && /^```$/.test(s)) return out('code');
  if (whole && /^---$/.test(s)) return out('divider');
  if (whole && /^\$\$$/.test(s)) return out('math');
  if (!/ $/.test(s)) return null;
  if ((m = /^(#{1,6}) $/.exec(s))) return out('heading', { level: m[1].length });
  if (/^[-*+•] $/.test(s)) return out('bullet');
  if ((m = /^(\d{1,4})[.)] $/.exec(s))) return out('numbered', m[1] === '1' ? {} : { start: +m[1] });
  if ((m = /^(?:- ?)?\[([ xX]?)\] $/.exec(s))) return out('checkbox', { checked: /x/i.test(m[1]) });
  if (/^>> $/.test(s)) return out('toggle');
  if (/^> $/.test(s)) return out('quote');
  if (/^!! $/.test(s)) return out('callout');
  return null;
}

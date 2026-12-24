// 一段行內文字在編輯時的樣子：runs。存檔用的行內 Markdown 由 fmt/ 讀寫，這裡只管怎麼切、怎麼接、怎麼上樣式。
//
//   run = { text, marks } 一段樣式相同的字，或 { atom, marks } 不能拆開的東西（筆記連結、公式、圖片…），佔一個字的位置。
//   marks 內容一樣就一定是同一個物件（marksOf 會收在池子裡），可以直接用 === 比。
//   #標籤、直接貼的網址不是樣式：打字時就是普通文字，顯示與存檔時才認出來（piecesOf），這樣才能在中間改字。
//   使用者刻意寫成普通文字的 \#這樣 用 lit 樣式記住，才不會存一次就變成標籤。
import { inlineTokens, inlineRuns, tokensToInline } from '../fmt/blocks.mjs';
import { tagCanStart, isTagName, TAG_CHAR, urlEnd } from '../fmt/inline.mjs';
import { isSafeHref } from '../fmt/chars.mjs';

export const ZW = '\u200B';                              // 只用來讓游標有地方站，永遠不存
const ZWS = /\u200B/g;
export const stripZW = (s) => (s.includes(ZW) ? s.replace(ZWS, '') : s);

// ── 樣式 ──
const pool = new Map();
export function marksOf(obj) {
  const keys = Object.keys(obj).filter((k) => obj[k]).sort();
  const id = keys.map((k) => k + (obj[k] === true ? '' : JSON.stringify(obj[k]))).join('|');
  let m = pool.get(id);
  if (!m) pool.set(id, (m = Object.freeze(Object.fromEntries(keys.map((k) => [k, obj[k]])))));
  return m;
}
export const NONE = marksOf({});
export const withMark = (marks, key, value) => marksOf({ ...marks, [key]: value });
const ENDS_ITSELF = ['link', 'code', 'lit'];             // 打到這些樣式的尾巴後面，接著打的字不再套用

// ── 認出標籤與網址 ──
const FIND = /#+|https?:\/\/|www\.|@/gi;
const MAIL_HEAD = /[A-Za-z0-9._%+-]+$/, MAIL_TAIL = /^@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}(?![A-Za-z0-9-])/;
const NOTHING = [];
export function derive(text, { links = true } = {}) {
  if (!/[#@]|:\/\/|www\./i.test(text)) return NOTHING;
  const out = [];
  let from = 0;
  for (FIND.lastIndex = 0; ;) {
    const m = FIND.exec(text);
    if (!m) return out;
    const hit = m[0][0] === '#' ? tagAt(text, m) : !links ? null : m[0] === '@' ? mailAt(text, m.index, from) : urlAt(text, m.index);
    if (!hit) continue;
    out.push(hit);
    FIND.lastIndex = from = hit.to;
  }
}
function tagAt(text, m) {
  const i = m.index;
  if (m[0].length > 1 || (!tagCanStart(text, i) && text.slice(i - 2, i) !== '==')) return null;
  let j = i + 1;
  while (j < text.length) { const c = String.fromCodePoint(text.codePointAt(j)); if (!TAG_CHAR.test(c)) break; j += c.length; }
  const name = text.slice(i + 1, j).replace(/[/-]+$/, '');
  return name && isTagName(name) ? { from: i, to: i + 1 + name.length, kind: 'tag', tag: name } : null;
}
function urlAt(text, i) {
  if (/[A-Za-z0-9/]/.test(text[i - 1] || '')) return null;
  const to = urlEnd(text, i), url = text.slice(i, to), www = /^w/i.test(url);
  if (!(www ? /^www\.[^\s./]+\.[^\s.]/i : /^https?:\/\/[^\s/?#.]/i).test(url)) return null;
  return { from: i, to, kind: 'link', href: www ? 'https://' + url : url };
}
function mailAt(text, i, from) {
  const head = MAIL_HEAD.exec(text.slice(Math.max(from, i - 64), i)), tail = MAIL_TAIL.exec(text.slice(i, i + 200));
  if (!head || !tail || /[/\w]/.test(text[i - head[0].length - 1] || '')) return null;
  return { from: i - head[0].length, to: i + tail[0].length, kind: 'link', href: 'mailto:' + head[0] + tail[0] };
}

// ── 讀與寫 ──
export function parseInline(content) {
  const runs = [];
  for (const r of inlineRuns(inlineTokens(content))) {
    const marks = Object.fromEntries(r.marks);
    if (r.t === 'text' && marks.link) readLink(runs, r.text, marks);
    else if (r.t === 'text') pushText(runs, r.text, marks);
    else if (r.t === 'br') push(runs, { text: '\n', marks: marksOf(marks) });
    else if (r.t === 'code') push(runs, { text: stripZW(r.text), marks: marksOf({ ...marks, code: true }) });
    else if (r.t === 'tag') push(runs, { text: '#' + r.target, marks: marksOf(marks) });
    else { const { marks: _, ...atom } = r; push(runs, { atom, marks: marksOf(marks) }); }
  }
  return runs;
}
function readLink(runs, text, marks) {
  const { link, ...rest } = marks, own = derive(text);
  if (link.auto && own.length === 1 && own[0].href === link.href && own[0].to - own[0].from === text.length) return push(runs, { text, marks: marksOf(rest) });
  // 人物與日期存成 [@小明](#/contacts/…)，顯示成一顆
  if (text[0] === '@' && link.href.startsWith('#/')) return push(runs, { atom: { t: 'mention', text, href: link.href }, marks: marksOf(rest) });
  return pushText(runs, text, { ...rest, link: { href: link.href, ...(link.title ? { title: link.title } : {}) } });
}
// 看起來像標籤、網址，但原文是跳脫過的：記成 lit
function pushText(runs, raw, marks) {
  const text = stripZW(raw), base = marksOf(marks), found = derive(text, { links: !marks.link });
  let at = 0;
  for (const p of found) {
    push(runs, { text: text.slice(at, p.from), marks: base });
    push(runs, { text: text.slice(p.from, p.to), marks: withMark(base, 'lit', true) });
    at = p.to;
  }
  push(runs, { text: text.slice(at), marks: base });
}
function push(runs, run) {
  if (!run.atom && !run.text) return;
  const last = runs[runs.length - 1];
  if (last && !last.atom && !run.atom && last.marks === run.marks) runs[runs.length - 1] = { text: last.text + run.text, marks: run.marks };
  else runs.push(run);
}

export function writeInline(runs) {
  const tokens = [];
  for (const p of piecesOf(runs)) {
    if (p.atom) tokens.push(wrap(p.atom.t === 'mention' ? { t: 'link', href: p.atom.href, children: [{ t: 'text', text: p.atom.text }] } : p.atom, p.marks));
    else if (p.kind === 'tag') tokens.push(wrap({ t: 'tag', target: p.tag, text: p.text }, p.marks));
    else if (p.kind === 'link') tokens.push(wrap({ t: 'link', auto: true, href: p.href, children: [{ t: 'text', text: p.text }] }, p.marks));
    else p.text.split('\n').forEach((line, i) => {
      if (i) tokens.push(wrap({ t: 'br', text: '\n' }, p.marks));
      if (line) tokens.push(wrap({ t: p.marks.code ? 'code' : 'text', text: line }, p.marks));
    });
  }
  return tokensToInline(tokens);
}
function wrap(token, marks) {
  let out = token;
  for (const [k, v] of Object.entries(marks)) {
    if (k === 'code' || k === 'lit') continue;
    if (k === 'color' || k === 'bg') out = { t: k, color: v, children: [out] };
    else if (k === 'size' || k === 'font') out = { t: k, [k]: v, children: [out] };
    else if (k === 'link') out = { t: 'link', ...v, children: [out] };
    else if (k === 'html') for (const h of [...v].reverse()) out = { t: 'html', ...h, children: [out] };
    else out = { t: k, children: [out] };
  }
  return out;
}

// 顯示與存檔用：把文字段落裡的標籤、網址切出來
export function piecesOf(runs) {
  const out = [];
  for (const r of runs) {
    const found = r.atom || r.marks.code || r.marks.lit ? NOTHING : derive(r.text, { links: !r.marks.link });
    if (!found.length) { out.push(r); continue; }
    let at = 0;
    const cut = (to, extra) => { if (to > at) out.push({ text: r.text.slice(at, to), marks: r.marks, ...extra }); at = to; };
    for (const { from, to, ...extra } of found) { cut(from); cut(to, extra); }
    cut(r.text.length);
  }
  return out;
}

// ── 切、接、改 ──
const size = (r) => (r.atom ? 1 : r.text.length);
export const lenOf = (runs) => { let n = 0; for (const r of runs) n += size(r); return n; };
export function sliceRuns(runs, a, b = Infinity) {
  const out = [];
  let at = 0;
  for (const r of runs) {
    const n = size(r), from = Math.max(a - at, 0), to = Math.min(b - at, n);
    if (from < to) out.push(r.atom || (from === 0 && to === n) ? r : { text: r.text.slice(from, to), marks: r.marks });
    at += n;
    if (at >= b) break;
  }
  return out;
}
export function joinRuns(...lists) {
  const out = [];
  for (const list of lists) for (const r of list) push(out, r);
  return out;
}
export const spliceRuns = (runs, a, b, insert = []) => joinRuns(sliceRuns(runs, 0, a), insert, sliceRuns(runs, b));
export const textRun = (text, marks = NONE) => (text ? [{ text, marks }] : []);
export function markRange(runs, a, b, key, value) {
  const mid = sliceRuns(runs, a, b).map((r) => ({ ...r, marks: withMark(r.marks, key, value) }));
  return joinRuns(sliceRuns(runs, 0, a), mid, sliceRuns(runs, b));
}
export const clearMarks = (runs, a, b) => joinRuns(sliceRuns(runs, 0, a), sliceRuns(runs, a, b).map((r) => ({ ...r, marks: NONE })), sliceRuns(runs, b));
// 這一段是不是全部都有某個樣式；有就回它的值（空白、換行不算，粗體中間隔一個空格仍然是粗體）
export function rangeMark(runs, a, b, key) {
  let found;
  for (const r of sliceRuns(runs, a, b)) {
    if (!r.atom && !/\S/.test(r.text)) continue;
    const v = r.marks[key];
    if (!v || (found !== undefined && JSON.stringify(found) !== JSON.stringify(v))) return null;
    found = v;
  }
  return found ?? null;
}
const runAt = (runs, off) => { let at = 0; for (const r of runs) { at += size(r); if (off < at) return r; } return null; };
// 在這個位置接著打字會帶什麼樣式
export function marksAt(runs, off) {
  const prev = off > 0 ? runAt(runs, off - 1) : null, next = runAt(runs, off), base = prev || next;
  if (!base) return NONE;
  const drop = ENDS_ITSELF.filter((k) => base.marks[k] && !(prev && next && prev.marks[k] === next.marks[k]));
  return drop.length ? marksOf({ ...base.marks, ...Object.fromEntries(drop.map((k) => [k, false])) }) : base.marks;
}
// 連同左右同一個連結（或同一種樣式）的範圍
export function spanOf(runs, off, key) {
  let at = 0, hit = null;
  for (const r of runs) {
    const n = size(r), v = r.marks[key];
    if (v && hit && hit.to === at && JSON.stringify(hit.value) === JSON.stringify(v)) hit.to = at + n;
    else if (v) { if (hit && off <= hit.to && off >= hit.from) return hit; hit = { from: at, to: at + n, value: v }; }
    at += n;
  }
  return hit && off >= hit.from && off <= hit.to ? hit : null;
}
export const ATOM = '\uFFFC';
export const plainOf = (runs) => runs.map((r) => (r.atom ? ATOM : r.text)).join('');          // 位置對得上的純文字
export const readableOf = (runs) => runs.map((r) => (r.atom ? (r.atom.t === 'blockref' || r.atom.t === 'comment' ? '' : r.atom.text || r.atom.target || '') : r.text)).join('');
export const sameRuns = (a, b) => a === b || (a.length === b.length && a.every((r, i) => r.marks === b[i].marks && (r.atom ? sameAtom(r.atom, b[i].atom) : r.text === b[i].text)));
const sameAtom = (a, b) => a === b || (!!b && JSON.stringify(a) === JSON.stringify(b));
export const okHref = (url) => { const u = String(url || '').trim(); return u && isSafeHref(u) ? u : ''; };

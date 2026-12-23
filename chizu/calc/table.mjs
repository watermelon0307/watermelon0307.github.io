// 從貼上的文字認出表格：網頁表格、Markdown、用框線畫的、Excel 複製出來的 Tab、CSV、用空格對齊的、JSON。
import { findAll, parseHtml, textOf } from '../fmt/html-parse.mjs';
import { parseDelimited } from './csv.mjs';
import { columnNames, isCode, jsonToRows, plainNumber } from './records.mjs';
import { readNumber } from './values.mjs';
import { parseDate } from './dates.mjs';

const MAX_TEXT = 5e6, MAX_SPAN = 1000;
const isBlankRow = (r) => r.every((c) => !c.trim());
const splitLines = (text) => text.split('\n');
/** 數字、金額、百分比、日期、時刻：判斷「有沒有標題列」和「要不要靠右」用。 */
const isAmount = (s) => !isCode(s) && (plainNumber(s) !== null || !!readNumber(s));
const kindOf = (s) => (!s ? '' : !/\d/.test(s) ? 'text' : /^(?:19|20)\d{2}\s*年?$/.test(s) ? 'year' : isCode(s) ? 'code' : isAmount(s) ? 'number' : parseDate(s) ? 'date' : 'text');
const isData = (s) => /\d/.test(s) && kindOf(s) !== 'text';

// ── 各種來源：每一個回傳 { kind, rows, header?, align?, confidence, before, after } 或 null ──
function fromHtml(text) {
  if (!/<table[\s>]/i.test(text)) return null;
  const root = parseHtml(text), tables = findAll(root, 'table').map((t) => ({ t, rows: htmlRows(t) })).filter(({ rows }) => rows.length && rows[0].length > 1);
  if (!tables.length) return null;
  const { t, rows } = tables.reduce((a, b) => (b.rows.length > a.rows.length ? b : a)), first = findAll(t, 'tr')[0];
  const cells = first.children.filter((c) => c.tag === 'td' || c.tag === 'th'), header = first.parent.tag === 'thead' || (cells.length > 0 && cells.every((c) => c.tag === 'th'));
  // 表格外面還有很多字，就是一篇文章裡剛好有表格，不能整段當成表格
  const total = textOf(root).replace(/\s+/g, '').length, inside = textOf(t).replace(/\s+/g, '').length;
  return { kind: 'html', rows, header: header || undefined, confidence: 1 - 0.6 * (1 - inside / Math.max(1, total)), before: '', after: '' };
}
const BREAK = '\ue000';
const cellText = (node) => textOf(node, BREAK).replace(/\s+/g, ' ').split(BREAK).map((s) => s.trim()).filter(Boolean).join('\n');
/** 合併的格子：內容放左上角，其他位置留空，後面的欄才不會錯位。 */
function htmlRows(table) {
  const rows = [], trs = findAll(table, 'tr').filter((tr) => ownerOf(tr) === table);
  trs.forEach((tr, r) => {
    const row = (rows[r] ??= []);
    let c = 0;
    for (const cell of tr.children) {
      if (cell.tag !== 'td' && cell.tag !== 'th') continue;
      while (row[c] !== undefined) c++;
      const wide = spanOf(cell, 'colspan', MAX_SPAN), tall = Math.min(spanOf(cell, 'rowspan', MAX_SPAN), trs.length - r);
      for (let i = 0; i < tall; i++) for (let j = 0; j < wide; j++) (rows[r + i] ??= [])[c + j] = i || j ? '' : cellText(cell);
      c += wide;
    }
  });
  return trimColumns(rows.map((r) => Array.from(r, (v) => v ?? '')).filter((r) => r.length));
}
const ownerOf = (node) => { let p = node.parent; while (p && p.tag !== 'table') p = p.parent; return p; };
const spanOf = (node, name, max) => Math.max(1, Math.min(max, parseInt(node.attrs[name], 10) || 1));
function trimColumns(rows) {
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0), used = Array.from({ length: width }, (_, c) => rows.some((r) => r[c]));
  let end = width;
  while (end > 0 && !used[end - 1]) end--;
  return rows.map((r) => Array.from({ length: end }, (_, c) => r[c] ?? ''));
}

function fromJson(text) {
  const s = text.trim();
  if (!/^[[{]/.test(s)) return null;
  let data;
  try { data = JSON.parse(s); } catch { data = jsonLines(s); }
  if (!Array.isArray(data) || !data.length || !data.every((x) => x !== null && typeof x === 'object')) return null;
  const { columns, rows } = jsonToRows(data), cell = (v) => (v === null ? '' : String(v)), out = rows.map((r) => r.map(cell));
  return (columns ? columns.length : Math.max(...out.map((r) => r.length))) ? { kind: 'json', rows: columns ? [columns, ...out] : out, header: columns ? true : undefined, confidence: 1, before: '', after: '' } : null;
}
/** 一行一個物件（記錄檔常見的寫法）。 */
function jsonLines(s) {
  const out = [];
  for (const line of splitLines(s)) { if (!line.trim()) continue; try { out.push(JSON.parse(line)); } catch { return null; } }
  return out.length > 1 ? out : null;
}

// Markdown 與框線：先把 ┌─┬│ 換成 +-| ，兩種就能一起處理
const toAscii = (s) => s.replace(/[│┃║┆┇┊┋╎╏]/g, '|').replace(/[─━═┄┅┈┉╌╍]/g, '-').replace(/[\u250c-\u254b\u2550-\u2570]/g, '+');
const isRule = (s) => /^[\s|+:=-]+$/.test(s) && /[|+]/.test(s) && /[-=]/.test(s);
/** 照 | 切開；\| 是內容裡的直線，`程式碼` 裡的不另外處理（Markdown 的規則也是這樣）。 */
function pipeCells(line) {
  const s = line.trim().replace(/^\|/, ''), out = [];
  let cell = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cell += '|'; i++; } else if (s[i] === '|') { out.push(cell); cell = ''; } else cell += s[i];
  }
  if (cell.trim() || !/\|$/.test(s)) out.push(cell);
  return out.map((c) => c.trim().replace(/<br\s*\/?>/gi, '\n'));
}
const ruleAlign = (line) => pipeCells(line.replace(/\+/g, '|')).map((c) => (/^:.*:$/.test(c) ? 'center' : /:$/.test(c) ? 'right' : /^:/.test(c) ? 'left' : null));
function fromPipes(text) {
  const lines = splitLines(toAscii(text)), source = splitLines(text), usable = (s) => s.includes('|') || isRule(s);
  let best = null;
  for (let i = 0; i < lines.length; i++) {
    if (!usable(lines[i])) continue;
    let end = i;
    while (end < lines.length && usable(lines[end])) end++;
    const hit = pipeBlock(lines.slice(i, end));
    if (hit && (!best || hit.rows.length > best.rows.length)) best = { ...hit, before: source.slice(0, i).join('\n'), after: source.slice(end).join('\n') };
    i = end;
  }
  return best;
}
function pipeBlock(lines) {
  // 只有一個減號的（| - | - |）可能是「沒有」的意思，只有緊接在標題下面才當分隔線
  const first = lines.findIndex((s) => !isRule(s)), rules = lines.map((s, i) => isRule(s) && (i <= first + 1 || /[-=]{2}|:-|-:/.test(s))), rows = lines.filter((_, i) => !rules[i]).map(pipeCells), framed = lines.every((s, i) => rules[i] || /^\s*\|.*\|\s*$/.test(s));
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0), ruled = rules[first + 1] === true;
  if (width < 2 || !(ruled || (framed && rows.length > 1))) return null;
  if (Math.abs(rows[0].length - width) > 1 && !framed) return null;
  const boxed = lines.some((s, i) => rules[i] && s.includes('+')) || rules[0], align = ruled && !boxed ? ruleAlign(lines[first + 1]) : [];
  const grid = boxed && rows.length > 2 && rules.filter(Boolean).length > rows.length; // 每一列中間都有線，第一條線就看不出是不是標題
  return { kind: boxed ? 'box' : 'markdown', rows, header: ruled && !grid ? true : undefined, align, confidence: ruled ? 1 : 0.9 };
}

/** 同一種分隔切出來，找出欄數一致、最長的一段；前後對不上的留在 before／after。 */
function steadyRun(rows) {
  const counts = new Map();
  for (const r of rows) if (r.length > 1) counts.set(r.length, (counts.get(r.length) || 0) + 1);
  const width = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0];
  if (!width) return null;
  let best = { from: 0, to: 0 };
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].length !== width) continue;
    let to = i;
    while (to < rows.length && rows[to].length === width) to++;
    if (to - i > best.to - best.from) best = { from: i, to };
    i = to;
  }
  return { ...best, width };
}
const outside = (rows, delimiter) => rows.map((r) => r.join(delimiter)).join('\n').trim();

function fromTabs(text) {
  if (!text.includes('\t')) return null;
  const { rows } = parseDelimited(text, { delimiter: '\t' });
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0), body = rows.findIndex((r) => r.length > 1), last = rows.length - [...rows].reverse().findIndex((r) => r.length > 1);
  // 縮排用的 Tab（程式碼、大綱）：多半只有一格有字
  if (body < 0 || rows.slice(body, last).filter((r) => r.filter((c) => c.trim()).length > 1).length < (last - body) / 2) return null;
  // 最後幾格空白時，有些軟體會省略後面的 Tab，所以欄數不一樣也收
  const table = trimColumns(rows.slice(body, last).map((r) => r.map((c) => c.trim())));
  if (table[0].length < 2) return null;
  const steady = table.filter((_, i) => rows[body + i].length === width).length / table.length;
  return { kind: 'tsv', rows: table, confidence: table.length > 1 ? 0.7 + 0.25 * steady : 0.6, before: outside(rows.slice(0, body), '\t'), after: outside(rows.slice(last), '\t') };
}

function fromCommas(text) {
  let best = null;
  for (const delimiter of [',', ';', '，', '|']) {
    if (!text.includes(delimiter)) continue;
    const { rows } = parseDelimited(text, { delimiter }), run = steadyRun(rows);
    if (!run || run.to - run.from < 2) continue;
    const picked = rows.slice(run.from, run.to), confidence = commaScore(picked, rows.length, delimiter);
    if (confidence >= 0.5 && (!best || confidence > best.confidence)) best = { kind: 'csv', rows: picked.map((r) => r.map((c) => c.trim())), confidence, before: outside(rows.slice(0, run.from), delimiter), after: outside(rows.slice(run.to), delimiter) };
  }
  return best;
}
/** 逗號也會出現在一般文章裡，所以要看：有沒有整欄的數字、格子短不短、逗號後面是不是都空一格。 */
function commaScore(rows, total, delimiter) {
  const body = rows.slice(1), cells = body.flat(), width = rows[0].length, numeric = body.length && rows[0].some((_, c) => body.every((r) => !r[c].trim() || isData(r[c].trim())) && body.some((r) => r[c].trim()));
  const long = cells.filter((c) => c.length > 40 || /[。！？!?]\s*$|\.\s+\S|\S\s{2,}\S/.test(c)).length / Math.max(1, cells.length), spaced = rows.flatMap((r) => r.slice(1)).filter((c) => /^\s/.test(c)).length / Math.max(1, rows.length * (width - 1));
  let score = 0.5 + (numeric ? 0.25 : 0) + (width > 2 ? 0.1 : 0) + (rows.length > 3 ? 0.1 : 0) - long * 0.6 - (numeric ? 0 : spaced * 0.3) - (1 - rows.length / total) * 0.3;
  if (delimiter === '，') score -= numeric ? 0.1 : 0.4;
  return Math.max(0, Math.min(0.95, score));
}

/** 逗號和空格都可能：對帳單是用空格對齊、金額裡又有逗號，所以兩種都試，挑比較像的。 */
function fromPlain(text) {
  const commas = fromCommas(text);
  if (commas?.confidence >= 0.8) return commas;
  const spaces = fromSpaces(text);
  return commas && !(spaces?.confidence > commas.confidence) ? commas : spaces;
}

// ── 用空格對齊的 ──
const GAP = /\t|\u3000+|[ \u00a0]{2,}/, isWide = (ch) => /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/.test(ch) || ch.length > 1;
const isDashes = (s) => /^[\s=-]+$/.test(s) && /[-=]{2}/.test(s);
function fromSpaces(text) {
  const lines = splitLines(text).map((s) => s.trimEnd()), dashes = lines.findIndex(isDashes), body = lines.filter((s) => !isDashes(s));
  const loose = body.map((s) => s.trim().split(GAP)), run = steadyRun(loose);
  let best = null;
  if (run && run.to - run.from >= 2) best = { rows: loose.slice(run.from, run.to), from: run.from, to: run.to };
  // 有空白的格子時，照每一欄的位置切
  const block = longestBlock(body), aligned = block && gutterRows(body.slice(block.from, block.to));
  if (aligned && (!best || aligned.length > best.rows.length)) best = { rows: aligned, from: block.from, to: block.to };
  const kind = 'spaces', header = dashes > 0 && best && dashes === best.from + 1 ? true : undefined;
  if (best) {
    const score = 0.5 + (best.rows.length > 2 ? 0.15 : 0) + (best.rows[0].length > 2 ? 0.1 : 0) + (hasNumbers(best.rows) ? 0.15 : 0) + (header ? 0.1 : 0) - (1 - (best.to - best.from) / body.filter((s) => s.trim()).length) * 0.4 - (best.rows.flat().filter((c) => c.length > 60).length ? 0.3 : 0);
    if (score >= 0.5) return { kind, rows: best.rows.map((r) => r.map((c) => c.trim())), header, confidence: Math.min(0.9, score), before: body.slice(0, best.from).join('\n').trim(), after: body.slice(best.to).join('\n').trim() };
  }
  return singleSpaces(body.map((s) => s.trim()).filter(Boolean));
}
/** 只隔一個空格的，要每一行格數一樣、都是短短的詞、而且有一欄全是數字才算，例如「小明 500」。 */
function singleSpaces(lines) {
  const rows = lines.map((s) => s.split(/\s+/)), body = rows.slice(1);
  if (rows.length < 3 || rows[0].length < 2 || rows[0].length > 12 || rows.some((r) => r.length !== rows[0].length || r.some((c) => c.length > 20 || /[，。！？、；]/.test(c)))) return null;
  return rows[0].some((_, c) => c > 0 && body.every((r) => isData(r[c]))) ? { kind: 'spaces', rows, confidence: 0.6, before: '', after: '' } : null;
}
const hasNumbers = (rows) => rows.length > 1 && rows[0].some((_, c) => rows.slice(1).every((r) => !r[c]?.trim() || isData(r[c].trim())) && rows.slice(1).some((r) => r[c]?.trim()));
/** 連續有內容的行裡面最長的一段。 */
function longestBlock(lines) {
  let best = null, from = 0;
  for (let i = 0; i <= lines.length; i++) if (i === lines.length || !lines[i].trim()) { if (i - from > (best ? best.to - best.from : 1)) best = { from, to: i }; from = i + 1; }
  return best;
}
/** 每一行都是空白、至少兩格寬的地方就是欄和欄的分界。中文字佔兩格。 */
function gutterRows(lines) {
  const cols = lines.map((s) => { const out = []; for (const ch of s) { out.push(ch); if (isWide(ch)) out.push(''); } return out; }), width = Math.max(...cols.map((c) => c.length));
  if (width > 2000 || lines.length > 5000) return null;
  const cuts = [];
  let blank = 0;
  for (let x = 0; x < width; x++) {
    const empty = cols.every((c) => c[x] === undefined || c[x] === ' ' || c[x] === '\u00a0' || c[x] === '\u3000' || (c[x] === '' && c[x - 1] === '\u3000'));
    if (empty) { blank++; continue; }
    if (blank >= 2 && x > blank) cuts.push(x);
    blank = 0;
  }
  if (!cuts.length || lines.length < 3) return null;
  const rows = cols.map((c) => [0, ...cuts].map((x, i, all) => c.slice(x, all[i + 1]).join('').trim())), full = rows.filter((r) => r.filter(Boolean).length > 1).length;
  return full >= rows.length * 0.8 ? rows : null;
}

// ── 收尾 ──
const RE_TITLE = /^(?:#|id|no\.?|name|title|date|time|type|status|price|qty|quantity|amount|total|e-?mail|phone|address|notes?|description|category|tags?|url|link|owner|state|city|country|first name|last name)$|(?:編號|名稱|姓名|名字|日期|時間|地點|地址|電話|手機|信箱|類別|分類|類型|狀態|數量|單價|價格|金額|費用|小計|合計|備註|說明|項目|品項|內容|部門|職稱|負責人|單位|科目|成績|分數|版本|標題|作者|連結|網址|星期[一二三四五六日天]|週[一二三四五六日])$/i;
/**
 * 第一列是不是標題：每一格都有字而且不重複，並且跟下面同一欄不是同一種東西（字對數字、年份對金額、日期對出缺席）。
 * 全部都是字的表格看不出差別，要有「姓名」「日期」這種常見的欄名才算。
 */
export function looksLikeHeader(rows) {
  const [top, ...body] = rows, named = top.filter(Boolean);
  if (!body.length || named.length < Math.max(1, top.length - 1) || new Set(named).size !== named.length || top.some((c) => c.length > 40)) return false;
  let differs = false;
  for (let c = 0; c < top.length; c++) {
    const kind = kindOf(top[c]), below = new Set(body.map((r) => kindOf(r[c])).filter(Boolean));
    if (kind && kind !== 'text' && (c === 0 || below.has(kind))) return false;
    if (below.size && !below.has(kind || 'text')) differs = true;
  }
  return differs || top.some((c) => RE_TITLE.test(c));
}
/**
 * 貼上的文字 → 表格；不像表格就回 null。
 * { kind, rows（包含標題列）, header, align, columns 欄名, body 去掉標題的列, confidence 0–1, before, after 表格前後的文字 }
 * rows／header／align 可以直接放進筆記的 table 區塊。
 */
export function detectTable(input) {
  const text = String(input ?? '').slice(0, MAX_TEXT).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  if (!text.trim()) return null;
  const hit = fromHtml(text) || fromJson(text) || fromPipes(text) || fromTabs(text) || fromPlain(text);
  if (!hit) return null;
  const filled = hit.rows.filter((r) => !isBlankRow(r)), width = filled.reduce((n, r) => Math.max(n, r.length), 0);
  if (!filled.length || width < 2) return null;
  const rows = filled.map((r) => Array.from({ length: width }, (_, c) => r[c] ?? '')), header = hit.header ?? looksLikeHeader(rows), body = header ? rows.slice(1) : rows;
  const numeric = Array.from({ length: width }, (_, c) => body.some((r) => r[c]) && body.every((r) => !r[c] || isAmount(r[c])));
  const align = hit.align?.some(Boolean) ? Array.from({ length: width }, (_, c) => hit.align[c] ?? null) : numeric.some(Boolean) ? numeric.map((n) => (n ? 'right' : null)) : [];
  return { kind: hit.kind, rows, header, align, columns: columnNames(header ? rows[0] : [], width), body, confidence: Math.round(hit.confidence * 100) / 100, before: hit.before.trim(), after: hit.after.trim() };
}

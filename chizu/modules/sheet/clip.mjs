// 複製貼上：和 Excel、Google 試算表互通的寫法。純函式，不碰剪貼簿本身。
// 帶出去的有三份：文字（TSV）、HTML 表格（格式、合併、算式），以及夾在 HTML 裡給芝芝自己認的完整內容。
import { parseHtml, findAll, textOf } from '../../fmt/html-parse.mjs';
import { compile } from '../../calc/formula.mjs';
import { colName, MAX_ROWS, MAX_COLS, quoteSheet } from '../../calc/refs.mjs';
import { parseDelimited } from '../../calc/csv.mjs';
import { colW } from './text.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// ── A1 ↔ R1C1：Google 試算表在 HTML 裡放的是相對位置的寫法 ──
export function toR1C1(raw, row, col) {
  let code; try { code = compile(raw); } catch { return null; } let out = '', at = 0; const part = (letter, n, abs, base) => letter + (abs ? n + 1 : n === base ? '[0]' : `[${n - base}]`);
  for (const r of [...code.refs].sort((a, b) => a.from - b.from)) { const pre = r.sheet === null ? '' : `${quoteSheet(r.sheet)}!`, [ar1, ac1, ar2, ac2] = r.abs, whole = r.r2 === MAX_ROWS - 1 && r.r1 === 0, wide = r.c2 === MAX_COLS - 1 && r.c1 === 0, a = (wide || !whole ? part('R', r.r1, ar1, row) : '') + (wide ? '' : part('C', r.c1, ac1, col)), b = (wide || !whole ? part('R', r.r2, ar2, row) : '') + (wide ? '' : part('C', r.c2, ac2, col)); out += code.src.slice(at, r.from) + pre + a + (r.kind === 'cell' ? '' : ':' + b); at = r.to; }
  return out + code.src.slice(at);
}
const AT = '(\\[-?\\d+\\]|\\d+)', EDGE = '(?![A-Za-z0-9_(])', RE_ROWS = new RegExp(`(^|[^A-Za-z0-9_.])R${AT}:R${AT}${EDGE}`, 'g'), RE_COLS = new RegExp(`(^|[^A-Za-z0-9_.])C${AT}:C${AT}${EDGE}`, 'g'), RE_CELL = new RegExp(`(^|[^A-Za-z0-9_.])R${AT}?C${AT}?${EDGE}`, 'g');
export function fromR1C1(src, row, col) {
  let bad = false; const where = (t, base, max) => { const n = !t ? base : t[0] === '[' ? base + +t.slice(1, -1) : +t - 1; if (n < 0 || n >= max) bad = true; return Math.max(0, n); }, lock = (t) => (t && t[0] !== '[' ? '$' : ''), R = (t) => lock(t) + (where(t, row, MAX_ROWS) + 1), K = (t) => lock(t) + colName(where(t, col, MAX_COLS));
  const out = src.split(/("(?:[^"]|"")*"|'(?:[^']|'')*'!)/).map((s, i) => (i % 2 ? s : s.replace(RE_ROWS, (_, p, a, b) => `${p}${R(a)}:${R(b)}`).replace(RE_COLS, (_, p, a, b) => `${p}${K(a)}:${K(b)}`).replace(RE_CELL, (_, p, r, c) => p + K(c) + R(r)))).join(''); return bad ? null : out;
}

// ── 帶出去 ──
const cssOf = (look) => [look.b && 'font-weight:700', look.i && 'font-style:italic', (look.u || look.s) && `text-decoration:${[look.u && 'underline', look.s && 'line-through'].filter(Boolean).join(' ')}`, look.color && `color:${look.color}`, look.bg && `background-color:${look.bg}`, look.size && `font-size:${look.size}pt`, look.align && `text-align:${look.align}`, look.valign && `vertical-align:${look.valign}`, look.wrap && 'white-space:pre-wrap', ...Object.entries(look.border || {}).filter(([, v]) => v).map(([k, v]) => { const [w, c] = String(v).split(' '); return `border-${{ t: 'top', r: 'right', b: 'bottom', l: 'left' }[k]}:${{ thin: '1px solid', medium: '2px solid', thick: '3px solid', dashed: '1px dashed', dotted: '1px dotted', double: '3px double' }[w] || '1px solid'} ${c || '#000000'}`; })].filter(Boolean).join(';');
/** 範圍 → { text, html }。id 是這次複製的代號，在同一個 App 裡貼上時用它找回完整的內容。 */
export function clipOut(sheet, box, clip, id) {
  const seen = new Set(), rows = [];
  for (let r = box.r1; r <= box.r2; r++) {
    if (sheet.isHidden(r)) continue; let tr = '';
    for (let c = box.c1; c <= box.c2; c++) {
      if (sheet.hiddenCols.has(c) || seen.has(r + ',' + c)) continue; const m = sheet.merges.find((x) => r >= x.r1 && r <= x.r2 && c >= x.c1 && c <= x.c2); let span = '';
      if (m) { for (let y = m.r1; y <= m.r2; y++) for (let x = m.c1; x <= m.c2; x++) seen.add(y + ',' + x); const h = Math.min(m.r2, box.r2) - r + 1, w = Math.min(m.c2, box.c2) - c + 1; span = `${h > 1 ? ` rowspan="${h}"` : ''}${w > 1 ? ` colspan="${w}"` : ''}`; }
      const look = sheet.lookAt(r, c), cell = sheet.peek(r, c), raw = cell?.raw, value = cell ? sheet.value({ row: r, col: c }) : null, fx = typeof raw === 'string' && raw[0] === '=' && !cell.from, rc = fx && toR1C1(raw, r, c);
      const val = typeof value === 'number' ? `{"1":3,"3":${value}}` : typeof value === 'boolean' ? `{"1":4,"4":${value ? 1 : 0}}` : typeof value === 'string' && value ? JSON.stringify({ 1: 2, 2: value }) : '';
      tr += `<td${span} style="${esc(cssOf(look))}"${typeof value === 'number' ? ` x:num="${value}"` : ''}${val ? ` data-sheets-value="${esc(val)}"` : ''}${look.num ? ` data-sheets-numberformat="${esc(JSON.stringify({ 1: 4, 2: look.num }))}"` : ''}${fx ? ` x:fmla="${esc(raw)}"${rc ? ` data-sheets-formula="${esc(rc)}"` : ''}` : ''}>${esc(look.checked === undefined ? look.text : look.checked ? 'TRUE' : 'FALSE').replace(/\n/g, '<br>')}</td>`;
    }
    rows.push(`<tr>${tr}</tr>`);
  }
  const own = clip && clip.rows * clip.cols <= 5000 ? ` data-chizu="${esc(JSON.stringify(clip))}"` : '', cols = []; for (let c = box.c1; c <= box.c2 && cols.length < 200; c++) if (!sheet.hiddenCols.has(c)) cols.push(`<col width="${colW(sheet, c)}">`);
  return { text: clip?.text ?? sheet.texts(box).map((l) => l.join('\t')).join('\n'), html: `<meta charset="utf-8"><google-sheets-html-origin><table xmlns="http://www.w3.org/1999/xhtml" xmlns:x="urn:schemas-microsoft-com:office:excel" cellspacing="0" cellpadding="0" border="1" style="border-collapse:collapse" data-chizu-clip="${esc(id)}"${own}><colgroup>${cols.join('')}</colgroup><tbody>${rows.join('')}</tbody></table>` };
}

// ── 讀進來 ──
const COLORS = { black: '#000000', white: '#FFFFFF', red: '#FF0000', blue: '#0000FF', green: '#008000', yellow: '#FFFF00', gray: '#808080', grey: '#808080', orange: '#FFA500', purple: '#800080' };
export function readColor(v) { const t = String(v || '').trim().toLowerCase(); if (!t || /transparent|none|windowtext|auto|inherit|initial|currentcolor/.test(t)) return null; let m = /#([0-9a-f]{6})\b/.exec(t); if (m) return '#' + m[1].toUpperCase(); m = /#([0-9a-f]{3})\b/.exec(t); if (m) return '#' + [...m[1]].map((x) => x + x).join('').toUpperCase(); m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/.exec(t); if (m) return m[4] !== undefined && +m[4] < 0.1 ? null : '#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase(); return COLORS[t.split(/\s+/)[0]] || null; }
const rulesOf = (text) => Object.fromEntries(String(text || '').split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((p) => { const i = p.indexOf(':'); return i < 0 ? null : [p.slice(0, i).trim().toLowerCase(), p.slice(i + 1).trim()]; }).filter(Boolean));
function classRules(tree) { const out = new Map(); for (const st of findAll(tree, 'style')) { const css = textOf(st).replace(/<!--|-->/g, '').replace(/\/\*.*?\*\//gs, ''); for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) for (const sel of m[1].split(',')) { const k = /^\s*(td|\.[\w-]+)\s*$/i.exec(sel)?.[1]; if (k) out.set(k.toLowerCase(), { ...out.get(k.toLowerCase()), ...rulesOf(m[2]) }); } } return out; }
const borderOf = (v) => { if (!v || /\bnone\b|^0/.test(v.trim())) return null; const c = readColor(v.replace(/[\d.]+(?:px|pt)/, '')) || '#000000', w = parseFloat(/([\d.]+)(px|pt)/.exec(v)?.[1] || 1) * (/pt/.test(v) ? 1.33 : 1); return `${/dash/.test(v) ? 'dashed' : /dot/.test(v) ? 'dotted' : /double/.test(v) ? 'double' : w >= 2.6 ? 'thick' : w >= 1.6 ? 'medium' : 'thin'} ${c}`; };
/** 一格的 CSS → 我們的樣式。黑字、白底是預設值，不用記。 */
export function styleOf(css, { inner = {} } = {}) {
  const out = {}, bg = readColor(css['background-color'] || css.background), color = readColor(inner.color || css.color), weight = inner['font-weight'] || css['font-weight'] || '', deco = `${css['text-decoration'] || ''} ${css['text-decoration-line'] || ''} ${inner['text-decoration'] || ''}`;
  if (bg && bg !== '#FFFFFF') out.bg = bg; if (color && !['#000000', '#1F1F1F', '#222222', '#202124'].includes(color)) out.color = color; if (/bold|[6-9]00/.test(weight)) out.b = true; if (/italic/.test(css['font-style'] || inner['font-style'] || '')) out.i = true; if (/underline/.test(deco)) out.u = true; if (/line-through/.test(deco)) out.s = true;
  const size = /([\d.]+)\s*(pt|px)/.exec(css['font-size'] || ''); if (size) { const pt = +size[1] * (size[2] === 'px' ? 0.75 : 1); if (pt && Math.abs(pt - 10) > 0.6 && Math.abs(pt - 11) > 0.6 && Math.abs(pt - 12) > 0.6) out.size = Math.round(pt); }
  const align = /^(left|center|right)/.exec(css['text-align'] || '')?.[1]; if (align) out.align = align; const va = /^(top|middle|bottom)/.exec(css['vertical-align'] || '')?.[1]; if (va === 'top' || va === 'bottom') out.valign = va === 'bottom' ? undefined : va; if (/^(normal|pre-wrap)/.test(css['white-space'] || '')) out.wrap = true;
  const all = css.border, e = {}; for (const [k, side] of [['t', 'top'], ['r', 'right'], ['b', 'bottom'], ['l', 'left']]) { const v = borderOf(css['border-' + side] ?? all); if (v) e[k] = v; } if (Object.keys(e).length) out.border = e;
  const nf = css['mso-number-format']; if (nf) { const code = nf.replace(/^"|"$/g, '').replace(/\\0022/g, '"').replace(/\\([^0-9a-f])/gi, '$1').replace(/\\(?=[#,0])/g, ''); if (code && !/^general$/i.test(code)) out.num = /^short date$/i.test(code) ? 'yyyy/m/d' : /^percent$/i.test(code) ? '0.00%' : /^fixed$/i.test(code) ? '0.00' : /^standard$/i.test(code) ? '#,##0.00' : code; }
  for (const k in out) if (out[k] === undefined) delete out[k]; return out;
}
const TABLE = 60000;
/** 剪貼簿的 HTML → { rows:[[{ text, raw, formula, style, value }]], merges, own, id, from } 或 null。from：google excel chizu other */
export function readClipHtml(html) {
  if (!/<table/i.test(html || '')) return null; const tree = parseHtml(html), tables = findAll(tree, 'table'), table = tables.find((t) => !tables.some((x) => x !== t && findAll(x, 'table').includes(t))) || tables[0]; if (!table) return null;
  const a = table.attrs || {}, classes = classRules(tree), google = /google-sheets-html-origin|data-sheets-/i.test(html), excel = /urn:schemas-microsoft-com:office:excel|ProgId.*Excel/i.test(html) && !a['data-chizu-clip'], out = [], merges = [], taken = new Set(); let own = null, n = 0;
  if (a['data-chizu']) { try { const c = JSON.parse(a['data-chizu']); if (c?.type === 'chizu-cells' && Array.isArray(c.cells)) own = c; } catch { /* 被截斷就當一般表格 */ } }
  findAll(table, 'tr').filter((tr) => { let p = tr.parent; while (p && p.tag !== 'table') p = p.parent; return p === table || !p; }).forEach((tr, r) => {
    const line = (out[r] ||= []); let c = 0;
    for (const td of (tr.children || []).filter((x) => x.tag === 'td' || x.tag === 'th')) {
      while (taken.has(r + ',' + c)) c++; if (++n > TABLE) return; const at = td.attrs || {}, h = Math.max(1, Math.min(5000, +at.rowspan || 1)), w = Math.max(1, Math.min(500, +at.colspan || 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (y || x) taken.add(r + y + ',' + (c + x)); if (h > 1 || w > 1) merges.push({ r1: r, c1: c, r2: r + h - 1, c2: c + w - 1 });
      const css = { ...classes.get('td'), ...String(at.class || '').split(/\s+/).reduce((o, k) => ({ ...o, ...classes.get('.' + k.toLowerCase()) }), {}), ...rulesOf(at.style) }, only = (td.children || []).filter((x) => x.tag && x.tag !== 'br'), inner = only.length === 1 ? rulesOf(only[0].attrs?.style) : {}, bold = td.tag === 'th' || findAll(td, 'b').length || findAll(td, 'strong').length, style = google || excel ? styleOf(css, { inner }) : styleOf(css, { inner });
      if (bold) style.b = true; if (at.bgcolor && !style.bg) { const b = readColor(at.bgcolor); if (b && b !== '#FFFFFF') style.bg = b; } if (at.align && !style.align && !/right/i.test(at.align)) style.align = at.align.toLowerCase();
      const cell = { text: textOf(td).replace(/\u00a0/g, ' ').replace(/[ \t]*\n[ \t]*/g, '\n').trim(), style }; if (at['data-sheets-value']) { try { const v = JSON.parse(at['data-sheets-value']), k = v['1']; cell.value = k === 3 ? v['3'] : k === 4 ? !!v['4'] : k === 2 ? v['2'] : undefined; } catch { /* 用看得到的字 */ } }
      if (at['data-sheets-numberformat']) { try { const f = JSON.parse(at['data-sheets-numberformat']); if (f['2']) style.num = f['2']; } catch { /* 沒有格式就算了 */ } } if (at['data-sheets-formula']) cell.rc = at['data-sheets-formula']; else if (at['x:fmla']) cell.formula = at['x:fmla']; line[c] = cell; c += w;
    }
  });
  const width = Math.max(0, ...out.map((l) => l.length)); return out.length && width ? { rows: out.map((l) => Array.from({ length: width }, (_, i) => l[i] || null)), merges, own, id: a['data-chizu-clip'] || null, from: a['data-chizu-clip'] ? 'chizu' : google ? 'google' : excel ? 'excel' : 'other' } : null;
}
/** 純文字 → [[字]]。有 Tab 就照 Tab 切；引號裡可以有換行（Excel 會這樣給）。 */
export function readClipText(text) { const t = String(text || '').replace(/\r\n?/g, '\n').replace(/\n$/, ''); if (!t) return []; if (t.includes('\t') || t.includes('\n')) return parseDelimited(t, { delimiter: '\t' }).rows.map((r) => r.map((x) => x ?? '')); return [[t]]; }
/** 貼上的每一列都只有一欄、裡面又都有逗號：很可能是 CSV。 */
export const looksCsv = (rows) => rows.length > 1 && rows.every((r) => r.length === 1) && rows.slice(0, 20).every((r) => (r[0].match(/,/g) || []).length >= 1 && (r[0].match(/,/g) || []).length === (rows[0][0].match(/,/g) || []).length);

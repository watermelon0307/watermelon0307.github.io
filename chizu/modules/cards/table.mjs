// 表格形式的進出：CSV、TSV、從 Quizlet 或試算表貼上的文字 → 卡片；卡片 → CSV、Anki 能匯入的文字檔。純函式。
import { detectTable, jsonToCsv } from '../../calc/data.mjs';
import { inlineToHtml } from '../../fmt/html.mjs';
import { hasCloze, checkSpec, plainText, typeOf, TYPES } from './model.mjs';

// ---------- 讀 ----------
// 分隔符號：names 給畫面選；auto 自己猜
export const SEPS = [{ v: 'auto', label: '自動判斷' }, { v: '\t', label: 'Tab（試算表、Quizlet 預設）' }, { v: ',', label: '逗號' }, { v: ';', label: '分號' }, { v: ' - ', label: '「 - 」' }, { v: ':', label: '冒號' }, { v: '=', label: '等號' }];
const LINE = { ':': /\s*[：:]\s*/, '=': /\s*[=＝]\s*/, ' - ': /\s+[-–—]+\s+|\s*[–—]{1,2}\s*/ };
const cut = (line, re) => { const m = re.exec(line); return m && m.index > 0 ? [line.slice(0, m.index).trim(), line.slice(m.index + m[0].length).trim()] : null; };
// 每一行用同一種符號切開；七成以上的行切得開才算
function byLine(text, sep) { const lines = text.split('\n').map((l) => l.replace(/^\s*(?:\d{1,3}[.)、]|[-*•])\s+/, '').trim()).filter(Boolean), rows = lines.map((l) => cut(l, LINE[sep])); return lines.length && rows.filter(Boolean).length / lines.length >= 0.7 ? rows.filter(Boolean) : null; }
export function readTable(text, sep = 'auto') {
  const s = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim(); if (!s) return null;
  // Anki 匯出的文字檔開頭會寫 #separator:tab、#html:true 這類說明
  const head = {}, body = s.split('\n'); while (/^#\w[\w ]*:/.test(body[0] || '')) { const [k, ...v] = body.shift().slice(1).split(':'); head[k.trim().toLowerCase()] = v.join(':').trim(); }
  const main = body.join('\n'), named = { tab: '\t', comma: ',', semicolon: ';', colon: ':', pipe: '|', space: ' ' }[String(head.separator || '').toLowerCase()] || head.separator, want = sep === 'auto' ? named || 'auto' : sep;
  let rows = null, header = false;
  if (LINE[want]) rows = byLine(main, want); else if (want !== 'auto') { rows = splitRows(main, want); }
  else { const t = detectTable(main), tab = main.includes('\t'); if (tab) rows = splitRows(main, '\t'); else if (t && Math.max(...t.rows.map((r) => r.length)) > 1) rows = t.rows; for (const k of [' - ', '=', ':']) rows = rows || byLine(main, k); }
  if (!rows?.length) return null; const cols = Math.max(...rows.map((r) => r.length)); rows = rows.map((r) => Array.from({ length: cols }, (_, i) => String(r[i] ?? '').trim())).filter((r) => r.some(Boolean)); if (cols < 2 && !rows.some((r) => hasCloze(r[0]))) return null;
  header = !Object.keys(head).length && rows.length > 1 && rows[0].filter((c) => roleOf(c)).length >= Math.min(2, cols);
  return { rows: header ? rows.slice(1) : rows, columns: header ? rows[0] : Array.from({ length: cols }, (_, i) => `第 ${i + 1} 欄`), header, cols, html: head.html === 'true', meta: { tags: +head['tags column'] - 1, deck: +head['deck column'] - 1 } };
}
// 引號裡可以有分隔符號與換行
function splitRows(s, sep) { const rows = [[]]; let buf = '', q = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { buf += '"'; i++; } else q = false; } else buf += c; } else if (c === '"' && !buf.trim()) { q = true; buf = ''; } else if (s.startsWith(sep, i)) { rows.at(-1).push(buf); buf = ''; i += sep.length - 1; } else if (c === '\n') { rows.at(-1).push(buf); buf = ''; rows.push([]); } else buf += c; } rows.at(-1).push(buf); return rows; }

// ---------- 哪一欄是什麼 ----------
export const ROLES = [{ v: 'front', label: '正面' }, { v: 'back', label: '背面' }, { v: 'extra', label: '補充' }, { v: 'hint', label: '提示' }, { v: 'tags', label: '標籤' }, { v: 'deck', label: '牌組' }, { v: '', label: '不要這一欄' }];
const NAMES = { front: /^(?:正面|前面|問題|題目|單字|詞彙|單詞|字|詞|名詞|front|question|term|word|vocab(?:ulary)?|expression|q)$/i, back: /^(?:背面|後面|答案|意思|中文|解釋|定義|翻譯|back|answer|definition|meaning|translation|a)$/i, extra: /^(?:補充|備註|說明|例句|讀音|發音|讀法|例文|extra|note|notes|example|sentence|reading|pronunciation|ipa)$/i, hint: /^(?:提示|hint)$/i, tags: /^(?:標籤|分類|單元|tags?|category|unit|chapter)$/i, deck: /^(?:牌組|卡組|deck)$/i };
const roleOf = (name) => Object.keys(NAMES).find((k) => NAMES[k].test(String(name).trim())) || null;
export function guessRoles(t) {
  const out = Array(t.cols).fill(''), take = (i, r) => { if (i >= 0 && i < t.cols && !out[i] && (r === 'extra' || !out.includes(r))) out[i] = r; };
  if (t.header) t.columns.forEach((c, i) => take(i, roleOf(c) || '')); take(t.meta.tags, 'tags'); take(t.meta.deck, 'deck');
  for (const r of ['front', 'back']) if (!out.includes(r)) take(out.indexOf(''), r); if (!t.header) out.forEach((r, i) => { if (!r) out[i] = 'extra'; });
  return out;
}
export function toSpecs(t, roles) {
  const out = []; let bad = 0; const get = (row, r) => roles.map((x, i) => (x === r ? row[i] : '')).filter(Boolean).join('\n'), text = (v) => (t.html ? unhtml(v) : v);
  for (const row of t.rows) { const front = text(get(row, 'front')), spec = { type: hasCloze(front) ? 'cloze' : 'basic', front, back: text(get(row, 'back')), text: front, extra: text(get(row, 'extra')), hint: text(get(row, 'hint')), tags: get(row, 'tags').split(t.html ? /\s+/ : /[,，、;；\n]+/).map((x) => x.trim()).filter(Boolean), deck: get(row, 'deck') || null }; if (spec.type === 'cloze' && spec.back) spec.extra = [spec.back, spec.extra].filter(Boolean).join('\n'); if (checkSpec(spec)) bad++; else out.push(spec); }
  return { specs: out, bad };
}
const unhtml = (s) => String(s).replace(/<br\s*\/?>|<\/(?:div|p)>/gi, '\n').replace(/<(b|strong)>([\s\S]*?)<\/\1>/gi, '**$2**').replace(/<(i|em)>([\s\S]*?)<\/\1>/gi, '*$2*').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();

// ---------- 寫 ----------
// 同一份內容拆出來的幾張只寫一次
export const oncePerNote = (cards) => { const seen = new Set(); return cards.filter((c) => !c.group || (!seen.has(c.group) && seen.add(c.group))); };
const face = (c, side) => (c.type === 'cloze' ? (side === 'front' ? c.text : c.extra || '') : c.type === 'both' && c.ord === 1 ? c[side === 'front' ? 'back' : 'front'] : c[side] || '');
export function toCsv(cards, { deckName = () => '' } = {}) {
  return jsonToCsv(oncePerNote(cards).map((c) => ({ 牌組: deckName(c), 種類: typeOf(c).label, 正面: face(c, 'front'), 背面: c.type === 'cloze' ? '' : face(c, 'back'), 補充: c.extra || '', 提示: c.hint || '', 選項: (c.options || []).join('\n'), 標籤: (c.tags || []).join('、'), 下次複習: c.srs && c.due ? String(c.due).slice(0, 10) : '', 複習次數: c.srs?.reps || 0, 忘記次數: c.srs?.lapses || 0 })), { bom: true });
}
// Anki 的「匯入文字檔」：開頭幾行說明欄位，之後一行一張、用 Tab 隔開。填空要用另一種筆記類型，所以分成兩份
export function toAnkiText(cards, { deckName = () => '' } = {}) {
  const html = (s) => String(s || '').split('\n').map((l) => inlineToHtml(l.replace(/\$\$([^$]+)\$\$/g, '\\\\[$1\\\\]')).replace(/<span class="(?:math|cz-math)[^>]*>.*?<\/span>/g, (x) => x)).join('<br>').replace(/\t/g, ' '), q = (s) => (/["\n\t]|^#/.test(s) ? `"${s.replace(/"/g, '""')}"` : s), tag = (t) => t.replace(/\s+/g, '_').replace(/\//g, '::'), list = oncePerNote(cards);
  const math = (s) => { const keep = []; const held = String(s || '').replace(/\$\$([^$]+)\$\$|\$([^$\n]+)\$/g, (_, a, b) => `\u0002${keep.push(a ? `\\[${a}\\]` : `\\(${b}\\)`) - 1}\u0003`); return html(held).replace(/\u0002(\d+)\u0003/g, (_, n) => keep[+n]); };
  const make = (name, note, rows) => rows.length && { name, count: rows.length, text: ['#separator:tab', '#html:true', `#notetype:${note}`, '#deck column:1', '#tags column:4', ...rows.map((r) => r.map((x, i) => q(i === 0 || i === 3 ? x : math(x))).join('\t'))].join('\n') + '\n' };
  const row = (c, a, b) => [deckName(c).replace(/ › /g, '::'), a, b, (c.tags || []).map(tag).join(' ')], back = (c) => [face(c, 'back'), c.extra].filter(Boolean).join('\n\n'), rest = list.filter((c) => c.type !== 'cloze' && c.type !== 'both'), usable = rest.filter((c) => c.type !== 'mask');
  const files = [make('基本', 'Basic', usable.map((c) => row(c, c.type === 'choice' ? `${c.front}\n${(c.options || []).map((o, i) => `${i + 1}. ${o}`).join('\n')}` : face(c, 'front'), back(c)))), make('雙向', 'Basic (and reversed card)', list.filter((c) => c.type === 'both').map((c) => row(c, face(c, 'front'), back(c)))), make('填空', 'Cloze', list.filter((c) => c.type === 'cloze').map((c) => row(c, c.text, c.extra || '')))].filter(Boolean);
  return { files, skipped: rest.length - usable.length };
}
export { plainText, TYPES };

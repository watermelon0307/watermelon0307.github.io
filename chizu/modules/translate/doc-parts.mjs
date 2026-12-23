// 文件 → 一段一段要翻的字；翻完照原本的格式接回去。支援 Markdown、純文字、SRT、VTT、CSV 一欄、Word。
// splitDoc(format, source, opts) → { segs:[原文], build(out, { both }) }；out 是照順序的譯文，缺的那段用原文補。
import { detectDelimiter, parseDelimited, toDelimited } from '../../calc/csv.mjs';
import { unzip, zip } from '../../fmt/zip.mjs';

export const FORMATS = { md: { name: 'Markdown', mime: 'text/markdown' }, txt: { name: '文字檔', mime: 'text/plain' }, srt: { name: 'SRT 字幕', mime: 'application/x-subrip' }, vtt: { name: 'VTT 字幕', mime: 'text/vtt' }, csv: { name: '表格', mime: 'text/csv' }, docx: { name: 'Word', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } };
export function formatOf(name) { const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() || ''; return { md: 'md', markdown: 'md', txt: 'txt', text: 'txt', srt: 'srt', vtt: 'vtt', csv: 'csv', tsv: 'csv', docx: 'docx' }[ext] || null; }
const worth = (s) => /\p{L}/u.test(s), CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;                              // 只有數字和符號的不用翻
const glue = (a, b) => (!a ? b : a + (CJK.test(a.at(-1)) || CJK.test(b[0] || '') ? '' : ' ') + b);

/** 一邊讀一邊記：不翻的原樣留著，要翻的給編號 */
function plan() {
  const segs = [], parts = [], lit = (s) => { if (s) parts.push(s); };
  return { lit, seg(s, both) { if (!worth(s)) return lit(s); segs.push(s); parts.push({ i: segs.length - 1, both }); }, done: () => ({ segs, build: (out, { both = false } = {}) => parts.map((p) => { if (typeof p === 'string') return p; const src = segs[p.i], t = out[p.i]; return !t ? src : both ? p.both(src, t) : t; }).join('') }) };
}

// ── Markdown ──
const FENCE = /^\s*(?:>\s?)*\s*(`{3,}|~{3,})/, RULE = /^\s*(?:[-*_=]\s*){2,}$/, LEAVE = /^\s*(?:\[[^\]]+\]:\s*\S+|<\/?[a-z!][^>]*>|!\[[^\]]*\]\([^)]*\)|\$\$.*)\s*$/i, ROW = /^\s*\|.*\|\s*$/, HEAD = /^(\s*(?:>\s?)*\s*)(#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)?(.*)$/;
const startsBlock = (l) => !l.trim() || FENCE.test(l) || RULE.test(l) || LEAVE.test(l) || ROW.test(l) || /^\s*(?:>|#{1,6}\s|[-*+]\s|\d+[.)]\s)/.test(l);
function splitMd(text) {
  const p = plan(), lines = text.split('\n'); let i = 0, fence = ''; const nl = () => (i < lines.length - 1 ? '\n' : '');
  if (lines[0].trim() === '---') { const end = lines.findIndex((l, k) => k > 0 && l.trim() === '---'); if (end > 0) { p.lit(lines.slice(0, end + 1).join('\n') + '\n'); i = end + 1; } }
  for (; i < lines.length; i++) {
    const line = lines[i], f = FENCE.exec(line); if (fence) { p.lit(line + nl()); if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = ''; continue; } if (f) { fence = f[1]; p.lit(line + nl()); continue; }
    if (!line.trim() || RULE.test(line) || LEAVE.test(line)) { p.lit(line + nl()); continue; }
    if (ROW.test(line)) { if (/^[\s|:-]+$/.test(line)) p.lit(line); else for (const c of line.match(/(?:\\\||[^|])+|\|/g)) { if (c === '|') { p.lit(c); continue; } const [, a, mid, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(c); p.lit(a); p.seg(mid, (s, t) => `${s}<br>${t}`); p.lit(b); } p.lit(nl()); continue; }
    const [, quote, mark = '', first] = HEAD.exec(line); let body = first; p.lit(quote + mark);
    // 段落被硬換行切成好幾行時併成一句再翻，句子才完整；行尾兩個空白是真的要換行，不併
    if (!/^#/.test(mark)) while (i + 1 < lines.length && !/( {2}|\\)$/.test(lines[i]) && !startsBlock(lines[i + 1])) body = glue(body, lines[++i].trim());
    const tail = /( {2,}|\\)$/.exec(body)?.[0] || ''; if (tail) body = body.slice(0, -tail.length);
    p.seg(body, /^#/.test(mark) ? (s, t) => `${s} ${t}` : mark ? (s, t) => `${s}  \n${quote}${' '.repeat(mark.length)}${t}` : quote.includes('>') ? (s, t) => `${s}\n${quote.trimEnd()}\n${quote}${t}` : (s, t) => `${s}\n\n${t}`); p.lit(tail + nl());
  }
  return p.done();
}

// ── 純文字、字幕 ──
function splitTxt(text) { const p = plan(); text.split('\n').forEach((l, i, all) => { const [, a, mid, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(l); p.lit(a); p.seg(mid, (s, t) => `${s}\n${a}${t}`); p.lit(b + (i < all.length - 1 ? '\n' : '')); }); return p.done(); }
/** 字幕一行太長會蓋住畫面：從中間附近的標點或空白折成兩行 */
export function foldSub(t) { const max = CJK.test(t) ? 20 : 42; if (t.includes('\n') || t.length <= max) return t; const mid = t.length / 2; let best = -1; for (const m of t.matchAll(/[，。、！？；：,.!?;: ]/g)) { const at = m.index + 1; if (at < t.length - 1 && (best < 0 || Math.abs(at - mid) < Math.abs(best - mid))) best = at; } if (best < 0 || Math.abs(best - mid) > t.length * .32) { if (!CJK.test(t)) return t; best = Math.ceil(mid); } return `${t.slice(0, best).trim()}\n${t.slice(best).trim()}`; }
function splitSubs(text) {
  const p = plan(), made = p.done; for (const block of text.split(/(\n{2,})/)) { const lines = block.split('\n'), at = lines.findIndex((l) => l.includes('-->')); if (at < 0) { p.lit(block); continue; } p.lit(lines.slice(0, at + 1).join('\n') + (lines.length > at + 1 ? '\n' : '')); const said = lines.slice(at + 1).filter((l) => l.trim()), talk = said.length > 1 && said.every((l) => /^\s*[-–—]/.test(l)); p.seg(talk ? said.join('\n') : said.reduce((a, l) => glue(a, l.trim()), ''), (s, t) => `${t}\n${s}`); if (block.endsWith('\n')) p.lit('\n'); }
  const d = made(); return { ...d, build: (out, o) => d.build(out.map((t) => (t ? foldSub(t) : t)), o) };
}

// ── CSV 的一欄 ──
export function columnsOf(text) { const { rows } = parseDelimited(text, { delimiter: detectDelimiter(text) || ',' }), n = rows[0]?.length || 0; return Array.from({ length: n }, (_, i) => { const cells = rows.slice(1).map((r) => r[i] || '').filter(Boolean); return { v: i, label: rows[0][i] || `第 ${i + 1} 欄`, words: cells.filter((c) => /\p{L}{2,}/u.test(c)).reduce((a, c) => a + c.length, 0), sample: cells[0] || '' }; }); }
function splitCsv(text, { column = 0, name = '譯文' } = {}) {
  const delimiter = detectDelimiter(text) || ',', { rows } = parseDelimited(text, { delimiter }), segs = [], at = new Map(); for (const r of rows.slice(1)) { const c = String(r[column] ?? '').trim(); if (worth(c) && !at.has(c)) { at.set(c, segs.length); segs.push(c); } }   // 重複的格子只翻一次，譯文才會一致
  return { segs, build: (out, { both = false } = {}) => toDelimited(rows.map((r, k) => { const c = String(r[column] ?? '').trim(), t = k ? out[at.get(c)] || r[column] : both ? `${r[column] ?? ''}（${name}）` : r[column]; return both ? [...r.slice(0, column + 1), t, ...r.slice(column + 1)] : r.map((x, i) => (i === column ? t : x)); }), delimiter) };
}

// ── Word：直接改檔案裡的字，版面、圖片、頁首頁尾都不動 ──
const BODY = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/, un = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&'), esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const styleKey = (s) => s.replace(/<w:(lang|rFonts|noProof|kern|szCs|bCs|iCs)\b[^>]*\/>/g, '');
/** 找出每個段落裡的字：[{ end, props, chunks:[[{ start, end, text, style, key }]] }]；定位點、換行把一段切成幾塊 */
function wordParas(xml) {
  const re = /<(\/?)w:(p|r|t|rPr|pPr|tab|br)(?=[\s/>])([^>]*?)(\/?)>/g, open = [], out = []; let m, run = null, prop = -1, pPr = -1, text = null;
  while ((m = re.exec(xml))) {
    const [, close, tag, , self] = m, p = open.at(-1);
    if (tag === 'p') { if (self) continue; if (!close) open.push({ start: m.index, chunks: [[]], props: '' }); else if (p) { open.pop(); p.end = re.lastIndex; out.push(p); } }
    else if (!p) continue; else if (tag === 'pPr') { if (!close && !self) pPr = m.index; else if (close && pPr >= 0) { p.props = xml.slice(pPr, re.lastIndex); pPr = -1; } } else if (pPr >= 0) continue;
    else if (tag === 'r') run = close || self ? null : { style: '' }; else if (tag === 'rPr') { if (!run) continue; if (!close && !self) prop = m.index; else if (close && prop >= 0) { run.style = xml.slice(prop, re.lastIndex); prop = -1; } }
    else if (tag === 't') { if (self) continue; if (!close) text = { start: m.index, from: re.lastIndex, style: run?.style || '' }; else if (text) { p.chunks.at(-1).push({ start: text.start, end: re.lastIndex, text: un(xml.slice(text.from, m.index)), style: text.style, key: styleKey(text.style) }); text = null; } } else if (run && p.chunks.at(-1).length) p.chunks.push([]);
  }
  return out;
}
/** 一塊字裡有粗體、連結色時，用 <g1>…</g1> 標出來一起翻，回來再放回原本的樣式 */
function tagged(nodes) {
  const len = new Map(); for (const n of nodes) len.set(n.key, (len.get(n.key) || 0) + n.text.length); const main = [...len].sort((a, b) => b[1] - a[1])[0]?.[0]; let n = 0; const groups = []; for (const x of nodes) { const g = groups.at(-1); if (g?.key === x.key) { g.nodes.push(x); g.text += x.text; } else groups.push({ key: x.key, main: x.key === main, nodes: [x], text: x.text }); }
  for (const g of groups) if (!g.main && g.text.trim()) g.tag = ++n; return { groups, text: groups.map((g) => (g.tag ? `<g${g.tag}>${g.text}</g${g.tag}>` : g.text)).join('') };
}
export const plainSeg = (s) => String(s ?? '').replace(/<\/?g\d+>/g, '');
/** 譯文放回每一格。樣式的順序對不上就整句用主要的樣式 */
function place(groups, out) {
  const text = new Map(groups.map((g) => [g, ''])), pieces = []; let at = 0; for (const m of out.matchAll(/<g(\d+)>([\s\S]*?)<\/g\1>/g)) { if (m.index > at) pieces.push([0, out.slice(at, m.index)]); pieces.push([+m[1], m[2]]); at = m.index + m[0].length; } if (at < out.length) pieces.push([0, out.slice(at)]);
  let k = 0; for (const [tag, t] of pieces) { while (k < groups.length && (tag ? groups[k].tag !== tag : !groups[k].main)) k++; if (k >= groups.length) { const all = new Map(groups.map((g) => [g, ''])); all.set(groups.find((g) => g.main), plainSeg(out)); return all; } text.set(groups[k], text.get(groups[k]) + plainSeg(t)); } return text;
}
const tNode = (s) => `<w:t xml:space="preserve">${esc(s)}</w:t>`;
function splitDocx(bytes) {
  const files = unzip(bytes), dec = new TextDecoder(), segs = [], docs = []; if (!files['word/document.xml']) throw new Error('這不是 Word 的 .docx 檔。舊版的 .doc 請先用 Word 另存成 .docx。');
  for (const name of Object.keys(files).filter((n) => BODY.test(n)).sort((a, b) => (b.includes('document') ? 1 : 0) - (a.includes('document') ? 1 : 0))) { const xml = dec.decode(files[name]), marks = []; for (const p of wordParas(xml)) { const list = p.chunks.map(tagged).filter((c) => worth(c.text)).map((c) => { segs.push(c.text); return { ...c, i: segs.length - 1 }; }); if (list.length) marks.push({ ...p, list }); } docs.push({ name, xml, marks }); }
  return { segs, build(out, { both = false } = {}) {
    const made = { ...files }; for (const { name, xml, marks } of docs) { const cuts = [];
      for (const p of marks) { if (both) { const got = p.list.filter((c) => out[c.i]); if (got.length) cuts.push([p.end, p.end, `<w:p>${p.props.replace(/<w:numPr>[\s\S]*?<\/w:numPr>|<w:sectPr[\s\S]*?<\/w:sectPr>/g, '')}${got.map((c) => `<w:r>${c.groups.find((g) => g.main).nodes[0].style}${tNode(plainSeg(out[c.i]))}</w:r>`).join('<w:r><w:tab/></w:r>')}</w:p>`]); continue; } for (const c of p.list) { if (!out[c.i]) continue; for (const [g, t] of place(c.groups, out[c.i])) g.nodes.forEach((n, k) => cuts.push([n.start, n.end, tNode(k ? '' : t)])); } }
      let s = '', at = 0; for (const [a, b, t] of cuts.sort((x, y) => x[0] - y[0] || x[1] - y[1])) { s += xml.slice(at, a) + t; at = b; } made[name] = new TextEncoder().encode(s + xml.slice(at)); } return zip(made);
  } };
}
export function splitDoc(format, source, opts = {}) { if (format === 'docx') return splitDocx(source); const text = String(source).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'); return format === 'md' ? splitMd(text) : format === 'srt' || format === 'vtt' ? splitSubs(text) : format === 'csv' ? splitCsv(text, opts) : splitTxt(text); }

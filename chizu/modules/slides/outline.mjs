// 文字、Markdown、筆記 → 大綱 → 投影片。全部用規則做，不需要模型也不用網路。
//   大綱就是一篇簡單的文件：大標＝章節、小標＝一張投影片、條列＝重點。改大綱用的是筆記的編輯器。
import { mdToBlocks } from '../../fmt/md.mjs';
import { newBlock, toBlocks } from '../../fmt/blocks.mjs';
import { newSlide, item, norm, slim, adapt, groups, splitWhen, splitNumber, splitPair, hasNumbers, setPath } from './model.mjs';
import { plain } from './measure.mjs';
import { crowded, splitSlide } from './scene.mjs';

const CHAPTER = /^(第\s*[一二三四五六七八九十百\d]+\s*[章節部分篇講課](?:分)?)[\s：:、.．]*(.*)$/, TOP = /^([一二三四五六七八九十]+)[、.．]\s*(.+)$/, SUB = /^[（(]([一二三四五六七八九十]+)[)）]\s*(.+)$/, DOT = /^[\s　]*[•・●○▪■◆◇➤►→‧·﹒]\s*/;
/** 沒有 Markdown 記號的一般文字：看得出是標題的行補上記號 */
export function textToMd(src) {
  const text = String(src || '').replace(/\r\n?/g, '\n').replace(/\t/g, '  ');
  if (/^#{1,6}\s/m.test(text)) return text.replace(/^([\s　]*)[•・●○▪■◆◇➤►‧]\s*/gm, '$1- ');
  const lines = text.split('\n'), out = [], first = lines.findIndex((l) => l.trim());
  lines.forEach((raw, i) => {
    const l = raw.trim(), prev = !lines[i - 1]?.trim(), next = lines[i + 1]?.trim() || '', m = CHAPTER.exec(l) || TOP.exec(l) || SUB.exec(l);
    if (!l) { out.push(''); return; }
    if (m && l.length <= 32 && !/[。；]$/.test(l)) out.push('', (CHAPTER.test(l) ? '# ' : TOP.test(l) ? '## ' : '### ') + (m[2] || m[1]).trim(), '');
    else if (DOT.test(raw)) out.push(raw.replace(DOT, (x) => ' '.repeat(Math.floor(x.search(/\S/) / 2) * 2) + '- '));
    else if (/^\s*(?:[-*+]|\d+[.)、])\s*\S/.test(raw)) out.push(raw.replace(/^(\s*\d+)、\s*/, '$1. '));
    // 前後都空一行、又短又沒有句號的，是標題
    else if (prev && next && l.length <= 24 && !/[。，；,.!?！？]$/.test(l)) out.push(`${i === first && !lines[i + 1]?.trim() ? '#' : '##'} ${l}`, '');
    else if (i === first && !next && l.length <= 30 && !/[。；]$/.test(l)) out.push(`# ${l}`, '');
    else out.push(l, '');
  });
  return out.join('\n');
}
/** 一長段話 → 一句一個重點 */
export const sentences = (t) => { const s = plain(t).replace(/\s+/g, ' ').trim(); return s.length < 46 ? [String(t).trim()] : (s.match(/[^。！？!?；;]+[。！？!?；;」』）)]*/g) || [s]).map((x) => x.trim().replace(/[。；;]$/, '')).filter(Boolean); };
const NOTE = /^(?:備註|講稿|旁白|Notes?)\s*[：:]\s*/i;

/** 區塊 → 還沒排版的幾張：[{ section } | { title, items, notes, table, pics, quote }] */
export function blocksToDraft(blocks, { title = '' } = {}) {
  const heads = blocks.filter((b) => b.type === 'heading'), levels = [...new Set(heads.map((b) => b.level || 1))].sort(), dividers = blocks.filter((b) => b.type === 'divider').length, out = []; let deckTitle = title, sub = '', cur = null, sec = null;
  // 只有一個最大的標題、而且在最前面：那是整份的標題
  if (!deckTitle && levels.length > 1 && heads.filter((b) => (b.level || 1) === levels[0]).length === 1 && heads[0].level === levels[0]) { deckTitle = plain(heads[0].content); blocks = blocks.filter((b) => b !== heads[0]); levels.shift(); }
  // 標題有兩層以上：第一層是章節，第二層是一張。再往下的標題變成重點
  const count = (lv) => heads.filter((b) => (b.level || 1) === lv).length, nested = levels.length > 1 && count(levels[1]) >= count(levels[0]), slideLv = nested ? levels[1] : levels[0] ?? 1;
  const open = (t) => { cur = { title: t || '', items: [], notes: '', pics: [], table: null, quote: null, id: undefined }; out.push(cur); return cur; }, on = () => cur || open('');
  blocks.forEach((b, i) => {
    const text = b.content || '', lv = b.level || 1, notes = b.type === 'paragraph' && NOTE.exec(text);
    if (b.type === 'heading' && lv < slideLv) { const next = blocks[i + 1], sectionOnly = !next || next.type === 'heading' || next.type === 'divider' || (next.type === 'paragraph' && (blocks[i + 2]?.type === 'heading' || !blocks[i + 2])); if (sectionOnly && next) { sec = { section: plain(text), sub: next.type === 'paragraph' ? next.content : '', id: b.id }; out.push(sec); cur = null; } else { open(text).id = b.id; } return; }
    if (b.type === 'heading' && lv === slideLv) { open(text).id = b.id; return; }
    if (b.type === 'paragraph' && !text.trim()) return;
    if (sec && !cur && b.type === 'paragraph' && sec.sub === text) return;
    if (b.type === 'divider') { if (dividers > 1 && cur && (cur.items.length || cur.title)) cur = null; return; }
    if (notes) { const c = on(); c.notes = [c.notes, text.slice(notes[0].length)].filter(Boolean).join('\n'); return; }
    if (!cur && !out.length && b.type === 'paragraph' && !sub && plain(text).length <= 60 && deckTitle) { sub = text; return; }
    if (b.type === 'raw' || b.type === 'comment') { const m = /^<!--([\s\S]*?)-->/.exec(text); if (m && cur) cur.notes = [cur.notes, m[1].trim()].filter(Boolean).join('\n'); return; }
    const c = on();
    if (b.type === 'heading') { c.items.push(item(`**${plain(text)}**`)); c.deep = true; return; }
    if (['bullet', 'numbered', 'checkbox', 'toggle'].includes(b.type)) { if (text.trim()) c.items.push(item(text, { ...(b.indent || c.deep ? { lv: Math.min(2, (b.indent || 0) + (c.deep ? 1 : 0)) } : {}), ...(b.type === 'numbered' ? { n: 1 } : {}) })); return; }
    if (b.type === 'quote') { if (c.items.length) { const back = cur; open('').quote = text; cur.items.push(item(text)); cur = back; } else { c.quote = text; c.items.push(item(text)); } return; }
    if (b.type === 'table' && b.rows?.length) { c.table ||= { rows: b.rows.map((r) => r.map((v) => String(v ?? ''))), head: b.header !== false }; return; }
    if (b.type === 'chart' && Array.isArray(b.data?.rows || b.data)) { const rows = (b.data.rows || b.data).map((r) => (Array.isArray(r) ? r.map(String) : Object.values(r).map(String))); c.table ||= { rows, head: true }; c.chart = { type: b.chartType || 'bar' }; return; }
    if (b.type === 'image' && (b.url || b.src)) { c.pics.push({ src: b.url || b.src, cap: b.caption || '' }); return; }
    if (b.type === 'columns') { (b.cols || []).forEach((col) => (col.blocks || col || []).forEach?.((k) => k.content && c.items.push(item(k.content)))); return; }
    if (text.trim()) { const parts = sentences(text); parts.forEach((t) => c.items.push(item(t, c.deep ? { lv: 1 } : {}))); if (parts.length > 2) c.notes = [c.notes, plain(text)].filter(Boolean).join('\n\n'); }
  });
  return { title: deckTitle, sub, draft: out.filter((s) => s.section || s.title || s.items.length || s.table || s.pics.length) };
}

// ── 挑版型 ──
const STEP = /步驟|流程|怎麼做|如何|做法|方法|程序|SOP|手順|作法/, VERSUS = /比較|對比|差別|差異|優缺點|優點與缺點|vs\.?|之前.{0,6}之後|正反/i;
export function pickLayout({ title = '', items = [], table, chart, pics = [], quote }) {
  const g = groups(items), flat = g.every((x) => !x.kids.length), heads = g.map((x) => x.head.t);
  if (chart) return 'chart'; if (table && !items.length) return 'table';
  if (pics.length) return items.length ? 'image' : pics.length > 1 ? 'gallery' : 'photo';
  if (quote && items.length === 1) return 'quote';
  if (items.length === 1 && /^[「『“"].+[」』”"]/.test(plain(heads[0]))) return 'quote';
  if (g.length >= 3 && g.length <= 8 && heads.filter((t) => splitWhen(t)).length >= Math.ceil(g.length * 0.8)) return 'timeline';
  if (g.length <= 3 && flat && heads.length && heads.every((t) => { const n = splitNumber(t), p = splitPair(t); return n && n.d && n.d.length <= 22 && plain(t).length <= 30 && (plain(t).trim().startsWith(n.t) || (p && plain(p[1]).startsWith(n.t))); })) return 'big';
  if (g.length === 2 && g.every((x) => x.kids.length)) return VERSUS.test(title) ? 'compare' : 'two';
  if (g.length >= 3 && g.length <= 6 && (items.filter((x) => !x.lv).every((x) => x.n) || STEP.test(title)) && heads.every((t) => plain(t).length <= 40) && g.every((x) => x.kids.length <= 3)) return 'steps';
  return 'bullets';
}
/** 大綱裡的一張 → 投影片。寫得太長的標題留在標題，不硬切 */
export function draftToSlide(d) {
  if (d.section) return newSlide('section', { title: d.section, sub: d.sub || '' });
  const lay = d.lay || pickLayout(d), base = newSlide('bullets', { title: d.title, items: d.items, notes: d.notes || '' }); base.pics = d.pics?.length ? newSlide('image', { pics: d.pics }).pics : [];
  // 標題空著、只有一個重點帶著很多子項：把那個重點升成標題
  if (!base.title && base.items.length > 1 && !base.items[0].lv && base.items.slice(1).every((x) => x.lv)) { base.title = base.items[0].t; base.items = base.items.slice(1).map((x) => ({ ...x, lv: x.lv - 1 })); }
  if (d.table) base.table = d.table; if (d.chart) base.chart = d.chart;
  const s = adapt(slim(base), lay); return d.table && lay !== 'table' && lay !== 'chart' ? [slim({ ...s, table: null }), newSlide(hasNumbers(d.table.rows) && d.chart ? 'chart' : 'table', { title: d.title, table: d.table, chart: d.chart })] : s;
}
/** 大綱 → 一整份。太擠的自動拆成幾張 */
export function draftToSlides({ title, sub, draft }, { ratio = '16:9', look = {}, by = '', cover = true, split = true } = {}) {
  let slides = [...(cover ? [newSlide('cover', { title: title || '', sub: sub || '', by })] : []), ...draft.flatMap(draftToSlide)];
  if (split) for (let i = 0; i < slides.length && slides.length < 400; i++) { if (!crowded({ slides, ratio, look }, i)?.split) continue; const parts = splitSlide({ slides, ratio, look }, i, () => newSlide().id); slides = [...slides.slice(0, i), ...parts, ...slides.slice(i + 1)]; i += parts.length - 1; }
  return slides;
}
/** 一段文字（或 Markdown）→ 大綱 */
export function textToDraft(text, title = '') { const r = mdToBlocks(textToMd(text)); return blocksToDraft(r.blocks, { title: title || r.title || '' }); }
export const noteToDraft = (note) => blocksToDraft(toBlocks(note.blocks || note.body || note.content || []), { title: note.title || '' });

// ── 大綱 ⇄ 編輯器的區塊 ──
export function draftToBlocks({ draft }) {
  return draft.flatMap((d) => (d.section ? [newBlock('heading', { level: 1, content: d.section }), ...(d.sub ? [newBlock('paragraph', { content: d.sub })] : [])] : [newBlock('heading', { level: 2, content: d.title || '' }), ...itemsOut(d.items).map((b, i) => (d.quote && d.items[i].t === d.quote ? { ...newBlock('quote', { content: d.quote }), id: b.id } : b)), ...(d.table ? [newBlock('table', { rows: d.table.rows, header: d.table.head !== false })] : []), ...(d.pics || []).map((p) => newBlock('image', { url: p.src, caption: p.cap || '' }))]));
}
const itemsOut = (items) => items.map((x) => ({ ...newBlock(x.n ? 'numbered' : 'bullet', { content: x.t }), id: x.id, indent: x.lv || 0 }));
/** 整份 → 大綱。每一張的標題區塊沿用投影片的 id，改完才對得回去 */
export function deckToBlocks(slides) {
  return slides.flatMap((s0) => { const s = norm(s0), flat = norm(adapt(s0, 'bullets')), head = { ...newBlock('heading', { level: s.lay === 'section' || s.lay === 'cover' ? 1 : 2, content: s.lay === 'free' ? flat.title : s.title }), id: s.id }; return [head, ...(s.sub && ['cover', 'section'].includes(s.lay) ? [newBlock('paragraph', { content: s.sub })] : []), ...(['table', 'chart', 'free', 'gallery', 'photo', 'cover', 'section'].includes(s.lay) ? [] : itemsOut(flat.items))]; });
}
const sig = (items) => JSON.stringify(items.map((x) => [x.t, x.lv || 0, !!x.n]));
/** 改過的大綱放回投影片：沒動到的那幾張原封不動，動到的只換文字，版型、圖、備註都留著 */
export function blocksToDeck(blocks, slides) {
  const parts = []; for (const b of blocks) { if (b.type === 'heading') parts.push({ id: b.id, level: b.level || 2, title: b.content || '', body: [] }); else if ((b.content || '').trim()) { if (!parts.length) parts.push({ id: '', level: 2, title: '', body: [] }); parts[parts.length - 1].body.push(b); } }
  const old = new Map(slides.map((s) => [s.id, s])), used = new Set();
  return parts.map((p) => {
    const was = !used.has(p.id) && old.get(p.id), items = p.body.map((b) => ({ id: b.id, t: b.content || '', ...(b.indent ? { lv: Math.min(2, b.indent) } : {}), ...(b.type === 'numbered' ? { n: 1 } : {}) }));
    if (!was) return p.level === 1 ? newSlide('section', { title: p.title, sub: items.map((x) => x.t).join(' ') }) : draftToSlide({ title: p.title, items, pics: [] });
    used.add(p.id); const s = norm(was); let next = was; if (p.title !== s.title && s.lay !== 'free') next = setPath(next, 'title', p.title);
    if (['cover', 'section'].includes(s.lay)) { const t = items.map((x) => x.t).join('\n'); return t !== s.sub ? setPath(next, 'sub', t) : next; }
    if (['table', 'chart', 'free', 'gallery', 'photo'].includes(s.lay)) return items.length ? slim({ ...norm(next), items }) : next;
    const flat = norm(adapt(was, 'bullets')).items; if (sig(flat) === sig(items)) return next;
    return { ...adapt(slim({ ...norm(next), lay: 'bullets', heads: ['', ''], items }), s.lay), id: s.id };
  });
}

// ── 存成 Markdown ──
export function deckToMd(deck) {
  const out = [];
  deck.slides.forEach((s0, i) => {
    const s = norm(s0), f = norm(['bullets', 'table', 'chart'].includes(s.lay) ? s0 : adapt(s0, 'bullets')), top = s.lay === 'cover' || s.lay === 'section'; if (i) out.push('---', '');
    if (f.title || deck.title) out.push(`${top ? '#' : '##'} ${f.title || (i ? '' : deck.title)}`.trimEnd(), ''); if (s.sub) out.push(s.sub, ''); if (s.by) out.push(s.by, '');
    if (!top) f.items.forEach((x) => out.push(`${'  '.repeat(x.lv || 0)}${x.n ? '1.' : '-'} ${String(x.t).replace(/\n/g, ' ')}`)); if (f.items.length && !top) out.push('');
    if (s.table) { const w = Math.max(...s.table.rows.map((r) => r.length)), row = (r) => `| ${Array.from({ length: w }, (_, j) => String(r[j] ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |`; out.push(row(s.table.rows[0]), `|${' --- |'.repeat(w)}`, ...s.table.rows.slice(1).map(row), ''); }
    s.pics.forEach((p) => p.src && !p.src.startsWith('blob') && !p.src.startsWith('data:') && out.push(`![${p.cap || p.alt || ''}](${p.src})`, '')); if (s.notes) out.push(...s.notes.split('\n').filter(Boolean).map((l) => `備註：${l}`).join('\n\n').split('\n'), '');
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// Markdown 與 Notion 區塊互轉。寫進 Notion 之前先變成它的格式，讀回來再變成芝芝看得懂的 Markdown。
import { mdToBlocks } from '../fmt/md.mjs';
import { inlineTokens, inlineRuns } from '../fmt/blocks.mjs';

const LONG = 1900;                                                                 // Notion 一段文字最多 2000 字，留一點餘裕
const pieces = (s) => { const out = [], all = [...String(s)]; for (let i = 0; i < all.length; i += LONG) out.push(all.slice(i, i + LONG).join('')); return out.length ? out : ['']; };
const isWeb = (u) => /^https?:\/\//i.test(u || '');
const MARKS = { bold: 'bold', italic: 'italic', strike: 'strikethrough', del: 'strikethrough', code: 'code', underline: 'underline' };
export function richText(content) {
  return inlineRuns(inlineTokens(String(content || ''))).flatMap((r) => {
    if (r.t === 'math') return [{ type: 'equation', equation: { expression: String(r.text || '') } }];
    const link = r.marks?.get('link')?.href, annotations = {};
    for (const [k, v] of Object.entries(MARKS)) if (r.marks?.has(k) || r.t === k) annotations[v] = true;
    return pieces(r.t === 'br' ? '\n' : r.text ?? '').filter(Boolean).map((text) => ({ type: 'text', text: { content: text, ...(isWeb(link) ? { link: { url: link } } : {}) }, ...(Object.keys(annotations).length ? { annotations } : {}) }));
  });
}
const plainRich = (s) => pieces(s).filter(Boolean).map((content) => ({ type: 'text', text: { content } }));
const make = (type, body) => ({ object: 'block', type, [type]: body });
const LANGS = { js: 'javascript', mjs: 'javascript', ts: 'typescript', py: 'python', sh: 'shell', bash: 'bash', yml: 'yaml', html: 'html', css: 'css', json: 'json', md: 'markdown', sql: 'sql', go: 'go', rust: 'rust', java: 'java', c: 'c', cpp: 'c++' };
function blockOf(b) {
  const text = () => ({ rich_text: richText(b.content) });
  switch (b.type) {
    case 'heading': return make('heading_' + Math.min(3, Math.max(1, b.level || 1)), text());
    case 'bullet': return make('bulleted_list_item', text());
    case 'numbered': return make('numbered_list_item', text());
    case 'checkbox': return make('to_do', { ...text(), checked: !!b.checked });
    case 'toggle': return make('toggle', text());
    case 'quote': return make('quote', text());
    case 'callout': return make('callout', text());
    case 'divider': return make('divider', {});
    case 'math': return make('equation', { expression: String(b.content || '') });
    case 'code': case 'json': case 'terminal': return make('code', { rich_text: plainRich(b.content), language: LANGS[String(b.lang || '').toLowerCase()] || 'plain text' });
    case 'image': return isWeb(b.url) ? make('image', { type: 'external', external: { url: b.url }, caption: richText(b.caption) }) : null;
    case 'table': { const width = Math.max(1, ...(b.rows || []).map((r) => r.length)); return make('table', { table_width: width, has_column_header: !!b.header, has_row_header: false, children: (b.rows || []).slice(0, 99).map((r) => make('table_row', { cells: Array.from({ length: width }, (_, i) => richText(r[i] || '')) })) }); }
    default: return b.content ? make('paragraph', text()) : null;
  }
}
const NESTS = new Set(['bulleted_list_item', 'numbered_list_item', 'to_do', 'toggle', 'paragraph', 'quote', 'callout']);
// 一次送出最多只能包兩層，更深的接在第二層後面
export function toNotion(markdown, { title: used = false } = {}) {
  const out = [], stack = [], { title, blocks } = mdToBlocks(String(markdown || ''));
  if (title && !used) out.push(blockOf({ type: 'heading', level: 1, content: title }));                   // 開頭的大標題：已經拿去當頁面標題才不用再寫一次
  for (const b of blocks) {
    const n = blockOf(b); if (!n) continue;
    const depth = Math.min(b.indent || 0, 2, stack.length); stack.length = depth;
    const parent = depth && stack[depth - 1];
    if (parent && NESTS.has(parent.type)) (parent[parent.type].children ||= []).push(n); else { out.push(n); stack.length = 0; }
    stack.push(n);
  }
  return out;
}
export const titleIn = (markdown) => mdToBlocks(String(markdown || '')).title || '';

// ── Notion → Markdown ──
const wrap = (s, m) => { const [, a, t, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s); return t ? a + m + t + m + b : s; };       // 記號要緊貼文字，空白移到外面
export const richToMd = (list = []) => list.map((r) => {
  let s = r.plain_text ?? r.text?.content ?? ''; const a = r.annotations || {}, href = r.href || r.text?.link?.url;
  if (r.type === 'equation') return `$${r.equation?.expression ?? s}$`;
  if (a.code) s = wrap(s, '`'); if (a.bold) s = wrap(s, '**'); if (a.italic) s = wrap(s, '*'); if (a.strikethrough) s = wrap(s, '~~');
  return isWeb(href) ? `[${s}](${href})` : s;
}).join('');
export const richPlain = (list = []) => list.map((r) => r.plain_text ?? r.text?.content ?? '').join('');
const fileUrl = (b) => b.external?.url || b.file?.url || b.url || '';
export function lineOf(b, n = 1) {
  const v = b[b.type] || {}, t = richToMd(v.rich_text);
  switch (b.type) {
    case 'heading_1': return '# ' + t; case 'heading_2': return '## ' + t; case 'heading_3': return '### ' + t;
    case 'bulleted_list_item': case 'toggle': return '- ' + t;
    case 'numbered_list_item': return `${n}. ${t}`;
    case 'to_do': return `- [${v.checked ? 'x' : ' '}] ${t}`;
    case 'quote': return '> ' + t.replace(/\n/g, '\n> ');
    case 'callout': return `> ${v.icon?.emoji ? v.icon.emoji + ' ' : ''}${t}`.replace(/\n/g, '\n> ');
    case 'divider': return '---';
    case 'code': return '```' + (v.language === 'plain text' ? '' : v.language || '') + '\n' + richPlain(v.rich_text) + '\n```';
    case 'equation': return `$$${v.expression || ''}$$`;
    case 'image': return `![${richPlain(v.caption)}](${fileUrl(v)})`;
    case 'bookmark': case 'embed': case 'link_preview': case 'video': case 'file': case 'pdf': case 'audio': { const u = fileUrl(v); return u ? `[${richPlain(v.caption) || v.name || u}](${u})` : ''; }
    case 'child_page': return `- 子頁面：${v.title || ''}`; case 'child_database': return `- 資料庫：${v.title || ''}`;
    case 'table_row': return `| ${(v.cells || []).map((c) => richToMd(c).replace(/\|/g, '\\|')).join(' | ')} |`;
    case 'table': case 'column_list': case 'column': case 'synced_block': return '';     // 內容在裡面
    default: return t;
  }
}
const ITEM = /list_item|to_do|toggle|child_/;
/** 區塊樹（每個區塊可能有 kids）→ Markdown */
export function fromNotion(blocks, depth = 0) {
  const out = []; let n = 0;
  for (const [i, b] of blocks.entries()) {
    n = b.type === 'numbered_list_item' ? n + 1 : 0;
    const flat = ['column_list', 'column', 'synced_block'].includes(b.type), line = lineOf(b, n), pad = '  '.repeat(depth);
    if (b.type === 'table') { const rows = (b.kids || []).map((r) => lineOf(r)); if (rows.length) out.push([rows[0], rows[0].replace(/[^|]+/g, (c, at, all) => (at && at < all.length - 1 ? ' --- ' : c)), ...rows.slice(1)].join('\n')); continue; }
    if (line) out.push(line.split('\n').map((l) => pad + l).join('\n'));
    if (b.kids?.length) { if (line && ITEM.test(b.type)) out.push(null); out.push(fromNotion(b.kids, flat ? depth : depth + 1)); }
    // 同一種清單的各項緊接著，其他段落中間空一行
    if (ITEM.test(b.type) && blocks[i + 1]?.type === b.type) out.push(null);
  }
  return out.reduce((s, x) => (x === null ? { ...s, tight: true } : { text: s.text + (s.text ? (s.tight || depth ? '\n' : '\n\n') : '') + x, tight: false }), { text: '', tight: false }).text;
}

// ── 屬性 ──
const NAME = (x) => x?.name ?? '';
export function valueOf(p) {
  if (!p) return null;
  switch (p.type) {
    case 'title': case 'rich_text': return richPlain(p[p.type]);
    case 'number': case 'checkbox': case 'url': case 'email': case 'phone_number': case 'created_time': case 'last_edited_time': return p[p.type] ?? null;
    case 'select': case 'status': return NAME(p[p.type]) || null;
    case 'multi_select': return p.multi_select.map(NAME);
    case 'date': return p.date ? (p.date.end ? `${p.date.start}～${p.date.end}` : p.date.start) : null;
    case 'people': return p.people.map((x) => x.name || '').filter(Boolean);
    case 'files': return p.files.map((x) => fileUrl(x)).filter(Boolean);
    case 'relation': return p.relation.map((x) => x.id);
    case 'formula': return p.formula?.[p.formula.type] ?? null;
    case 'rollup': return p.rollup?.type === 'array' ? p.rollup.array.map(valueOf) : p.rollup?.[p.rollup.type] ?? null;
    case 'unique_id': return p.unique_id ? [p.unique_id.prefix, p.unique_id.number].filter((x) => x != null).join('-') : null;
    case 'created_by': case 'last_edited_by': return NAME(p[p.type]);
    default: return null;
  }
}
// 使用者填的「名稱＝值」→ 照欄位的型別寫回 Notion；自動產生的欄位不能寫
export function propOf(type, value) {
  const s = Array.isArray(value) ? value.join('、') : String(value ?? ''), list = (Array.isArray(value) ? value : s.split(/[,，、]/)).map((x) => String(x).trim()).filter(Boolean);
  switch (type) {
    case 'title': case 'rich_text': return { [type]: plainRich(s) };
    case 'number': return { number: s.trim() === '' || Number.isNaN(+s) ? null : +s };
    case 'checkbox': return { checkbox: value === true || /^(true|yes|1|是|有|完成)$/i.test(s.trim()) };
    case 'select': case 'status': return { [type]: s ? { name: s } : null };
    case 'multi_select': return { multi_select: list.map((name) => ({ name })) };
    case 'date': return { date: s ? { start: s } : null };
    case 'url': case 'email': case 'phone_number': return { [type]: s || null };
    default: return null;
  }
}

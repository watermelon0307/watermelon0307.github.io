// 匯出與批次操作要用的純函式：把看得到的欄位變成 CSV、JSON、Markdown 表格，和從剪貼簿的表格讀回來。
import { jsonToCsv } from '../calc/data.mjs';
import { parseDelimited, toDelimited } from '../calc/csv.mjs';
import { textOf, kindOf, isEmpty } from './fields.mjs';

const cols = (source, view) => [source.field('title'), ...(view.show || []).map((id) => source.field(id))].filter(Boolean), cell = (source, f, o) => (f.id === 'title' ? source.title(o) : kindOf(f) === 'date' ? raw(source, f, o) : textOf(f, source.get(o, f.id), source.label));
// 試算表要能直接加總：數字就留數字，日期寫完整
const raw = (source, f, o) => { const v = source.get(o, f.id); if (f.id === 'title') return source.title(o); if (isEmpty(v) && v !== 0) return ''; if (kindOf(f) === 'number' && typeof v === 'number') return v; if (f.type === 'date' || f.type === 'created' || f.type === 'updated') return String(v).slice(0, 16).replace('T', ' '); if (f.type === 'daterange') return [v.start, v.end].filter(Boolean).map((x) => String(x).slice(0, 16).replace('T', ' ')).join(' ~ '); return textOf(f, v, source.label); };
export const toCsv = (source, view, items) => { const c = cols(source, view); return jsonToCsv(items.map((o) => Object.fromEntries(c.map((f) => [f.id, raw(source, f, o)]))), { columns: c.map((f) => ({ key: f.id, title: f.name })), bom: true, guard: true }); };
export const toTsv = (source, fields, items, head) => toDelimited([...(head ? [fields.map((f) => f.name)] : []), ...items.map((o) => fields.map((f) => raw(source, f, o)))], '\t', { newline: '\n' });
export const toJson = (source, view, items) => JSON.stringify(items.map((o) => Object.fromEntries(cols(source, view).map((f) => { const v = source.get(o, f.id); return [f.name, f.id === 'title' ? source.title(o) : v == null ? null : kindOf(f) === 'number' || f.type === 'check' || f.type === 'json' || f.type === 'location' || kindOf(f) === 'date' ? v : Array.isArray(v) ? v.map((x) => textOf(f, [x], source.label)) : textOf(f, v, source.label)]; }))), null, 2);
const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\n+/g, '<br>');
export const toMarkdown = (source, view, items) => { const c = cols(source, view); return [`| ${c.map((f) => esc(f.name)).join(' | ')} |`, `| ${c.map((f) => (kindOf(f) === 'number' ? '---:' : '---')).join(' | ')} |`, ...items.map((o) => `| ${c.map((f) => esc(cell(source, f, o))).join(' | ')} |`)].join('\n'); };
export const readTable = (text) => { const t = String(text).replace(/\r\n?/g, '\n').replace(/\n$/, ''); return t.includes('\t') || !/[",]/.test(t) ? parseDelimited(t, { delimiter: '\t' }).rows : [[t]]; };

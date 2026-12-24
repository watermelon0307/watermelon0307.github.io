// 把小應用放進筆記時用的：哪些頁、哪些零件可以單獨拿出來（partsOf），離開芝芝時變成什麼（stillApp）。
import { store } from '../../core/store.mjs';
import { compOf } from '../../genesis/catalog.mjs';
import { specOf } from '../../genesis/install.mjs';
import { chartRows, rowsOf, valueOf } from '../../genesis/node.mjs';
import { Runtime, createForm } from '../../genesis/index.mjs';
import { fieldOf, textOf } from '../../genesis/scope.mjs';
import { findNode, walk } from '../../genesis/spec.mjs';

const set = (s) => new Set(s.split(' ')), LISTS = set('list cards repeat table board calendar timeline todo habit ranking gallery wall tree gantt cart timetable quadrant pivot comments versus'), NUMS = set('stat stats facts progress ring gauge spark'), PLAY = set('quiz flip timer countdown clock wheel dice lots counter poll game scoreboard random teams bingo scratch');
export const GROUPS = { list: ['清單', 'layout-list'], stat: ['統計', 'chart-no-axes-column'], form: ['輸入表單', 'clipboard-list'], play: ['互動', 'puzzle'] };
const groupOf = (n) => (n.type === 'form' ? (n.props?.record ? '' : 'form') : LISTS.has(n.type) ? 'list' : NUMS.has(n.type) || compOf(n.type)?.group === 'chart' ? 'stat' : PLAY.has(n.type) ? 'play' : '');
const fixed = (s) => (typeof s === 'string' && !s.includes('{{') ? s.trim() : ''), labelOf = (n) => (['stats', 'facts'].includes(n.type) && Array.isArray(n.props?.items) ? n.props.items.map((x) => fixed(x.label)).filter(Boolean).slice(0, 3).join('、') : '') || fixed(n.name) || fixed(n.aria) || fixed(n.props?.title) || fixed(n.props?.label);
const kindName = (spec, n) => [spec.tables.find((t) => t.id === (n.data?.table || n.props?.table))?.name, n.type === 'repeat' ? '清單' : compOf(n.type)?.name].filter(Boolean).join('・');

/** 可以單獨放的零件 → [{ id, page, group, name }]。要先打開某一筆才有內容的頁不算；清單裡面的零件離開那一筆就沒有意義，也不算 */
export function partsOf(spec) {
  const out = [], add = (n, group, name, page) => { let s = name, k = 2; while (out.some((x) => x.group === group && x.name === s)) s = `${name} ${k++}`; out.push({ id: n.id, group, name: s, page }); };
  const visit = (nodes, page, title) => { let near = title; for (const n of nodes || []) {
    if (n.type === 'heading') near = fixed(n.props?.text) || near; const kids = n.children || [], g = groupOf(n);
    if (kids.length > 1 && kids.every((k) => groupOf(k) === 'stat')) add(n, 'stat', kids.map(labelOf).filter(Boolean).slice(0, 3).join('、') || near || '數字', page);
    else if (g) { if (page || g === 'form') add(n, g, labelOf(n) || (page ? near : title) || kindName(spec, n), page || spec.pages[0]?.id); } else visit(kids, page, fixed(n.props?.title) || near);
  } };
  for (const p of spec.pages) if (!p.of) visit(p.children, p.id, ''); for (const d of spec.dialogs || []) visit(d.children, '', fixed(d.title)); return out;
}
/** 可以單獨放的頁 */
export const pagesOf = (spec) => spec.pages.filter((p) => !p.of && fixed(p.title)).map((p) => ({ id: p.id, name: fixed(p.title), icon: p.icon || 'file-text' }));

// ---------- 離開芝芝時的樣子 ----------
const SKIP = new Set(['image', 'file', 'relation', 'created', 'updated', 'button']), MOST = 100;
const card = (text) => ({ type: 'callout', tone: 'note', content: text }), grid = (rows) => ({ type: 'table', header: true, rows, align: [], widths: [] });
function rowsBlock(rt, n, ctx) {
  const r = rowsOf(rt, n, ctx, compOf(n.type), false), src = r.source; if (!src || !r.entries.length) return []; const list = r.entries.slice(0, MOST), rest = Math.max(r.total, r.entries.length) - list.length, more = rest > 0 ? [{ type: 'paragraph', content: `還有 ${rest} 筆，在小應用裡看。` }] : [];
  const text = (e, f) => String(textOf(src, e.item, f.main ? 'title' : f.id) || ''), main = src.fields.find((f) => f.main), done = n.type === 'todo' && fieldOf(src, n.props?.done); if (done) { const on = (e) => { const v = src.get(e.item, done.id); return done.options ? !!done.options.find((o) => o.id === v)?.done : !!v; }; return [...list.map((e) => ({ type: 'checkbox', checked: on(e), content: text(e, main) })), ...more]; }
  const want = [].concat(n.props?.show || n.props?.fields || []).map((id) => fieldOf(src, id)).filter(Boolean), fields = [main, ...(want.length ? want : src.fields)].filter((f, i, l) => f && !SKIP.has(f.type) && l.indexOf(f) === i), body = list.map((e) => fields.map((f) => text(e, f))), keep = fields.map((f, i) => f.main || body.some((x) => x[i])).map((ok, i) => (ok ? i : -1)).filter((i) => i >= 0).slice(0, 8);
  return [grid([keep.map((i) => fields[i].name), ...body.map((x) => keep.map((i) => x[i]))]), ...more];
}
/** 統計與圖表 → { line:'全部 12' } 或 { block } */
function numbers(rt, n, ctx) {
  const say = (v) => rt.soft(v, ctx, ''), p = n.props || {}; if (n.type === 'stats' || n.type === 'facts') return (rt.soft(p.items, ctx, []) || []).map((x) => ({ line: `${x.label} ${x.value}${x.unit || ''}` }));
  if (compOf(n.type)?.group === 'chart' && !NUMS.has(n.type)) { const l = chartRows(rt, n, ctx); return l.length ? [{ block: grid([[say(p.title) || '項目', say(p.unit) || '數字'], ...l.map((x) => [String(x.name), String(x.value)])]) }] : []; }
  if (n.type === 'spark') return []; const given = say(p.value), v = given !== '' && given !== undefined ? given : valueOf(rt, n, ctx), max = say(p.max); return v === null || v === undefined || v === '' ? [] : [{ line: `${say(p.label) || say(p.title) || '數字'} ${v}${max !== '' && max !== undefined && n.type !== 'stat' ? ` / ${max}` : ''}${say(p.unit) || ''}` }];
}
/** 一個小應用區塊 → 一般區塊：一張卡片，接著是當下的數字與資料 */
export function stillApp(b) {
  if (!b.to) return []; const app = store.peek(b.to); if (!app || app.deletedAt) return [card(`小應用「${b.name || '未命名'}」已經刪掉了。`)]; if (store.veiled(app)) return [card('（看不到的內容）')];
  const spec = specOf(app); if (!spec) return [card(`小應用「${app.title}」`)]; const page = spec.pages.find((p) => p.id === b.page) || spec.pages[0], node = b.part && findNode(spec, b.part)?.node, rt = new Runtime({ spec, app }), ctx = { rt, screen: page?.id, params: {}, form: createForm({}) }, lines = [], out = [];
  walk(node ? [node] : page?.children || [], (n) => { const g = groupOf(n); if (!g) return true; if (g === 'stat') for (const x of numbers(rt, n, ctx)) { if (x.line) lines.push(x.line); else out.push(x.block); } else if (g === 'list' && out.length < 4) out.push(...rowsBlock(rt, n, ctx)); return false; });
  if (!out.length && !lines.length) { const t = spec.tables.find((x) => x.id === node?.props?.table) || spec.tables[0]; if (t) out.push(...rowsBlock(rt, { type: 'table', props: {}, data: { table: t.id } }, ctx)); }
  return [card([`小應用「${app.title}」${b.label ? `・${b.label}` : ''}`, !out.length && !lines.length && app.desc].filter(Boolean).join('\n')), ...(lines.length ? [{ type: 'paragraph', content: lines.join('　') }] : []), ...out];
}

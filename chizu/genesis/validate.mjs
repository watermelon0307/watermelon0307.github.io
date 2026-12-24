// 檢查規格：找出會壞掉的地方（error）和看起來忘了做的地方（warn），每一條都說在哪裡、怎麼改。
// 先經過 normalize，所以別名、放錯層這種小錯不會擋住人。
import { TYPES } from '../views/fields.mjs';
import { compileFormula } from '../views/compute.mjs';
import { split, refsIn } from '../flow/expr.mjs';
import { compile } from '../calc/formula.mjs';
import { RESERVED, isId, list, walkApp, walkSteps, eachStep } from './spec.mjs';
import { compOf } from './catalog.mjs';
import { stepOf } from './steps.mjs';
import { normalizeApp } from './normalize.mjs';

const MAX = { nodes: 3000, depth: 24, pages: 80, tables: 40, steps: 4000 };
const ROOTS = new Set([...RESERVED].filter((x) => !['true', 'false', 'null', 'and', 'or', 'not'].includes(x)));
// 沒選資料也能用的：自己寫項目就好，或資料只是用來擋掉已經有人的
const SELF = ['audio', 'gallery', 'wheel', 'lots', 'custom', 'habit', 'announce', 'accordion', 'pricing', 'scoreboard', 'teams', 'bingo', 'slots', 'seats', 'avatars', 'orgchart', 'matching', 'daily', 'duel', 'bracket'];
export function validateApp(json) {
  let spec, warnings; try { ({ spec, warnings } = normalizeApp(json)); } catch (e) { return [{ level: 'error', path: '', node: null, text: e.message }]; }
  return [...checkSpec(spec), ...warnings.map((text) => ({ level: 'warn', path: '', node: null, text }))].sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
}
export const errorsOf = (json) => validateApp(json).filter((x) => x.level === 'error');

/** 已經整理好的規格 → 問題清單 */
export function checkSpec(spec) {
  const nodeTable = itemTables(spec), out = [], add = (level, path, text, more = {}) => out.push({ level, path, node: null, text, ...more }), err = (...a) => add('error', ...a), warn = (...a) => add('warn', ...a);
  if (!spec.pages.length) err('pages', '至少要有一頁。', { fix: '新增一頁當首頁。' }); if (spec.pages.length > MAX.pages) err('pages', `頁數太多了（${spec.pages.length}），最多 ${MAX.pages} 頁。`); if (spec.tables.length > MAX.tables) err('tables', `資料表太多了，最多 ${MAX.tables} 張。`);
  const pages = new Set(spec.pages.map((p) => p.id)), dialogs = new Set(spec.dialogs.map((p) => p.id)), tables = new Map(spec.tables.map((t) => [t.id, t])), actions = new Set(spec.actions.map((a) => a.id)), vars = new Set(spec.vars.map((v) => v.id));
  const twice = (l, path, what) => { const seen = new Set(); l.forEach((o, i) => { if (seen.has(o.id)) err(`${path}.${i}`, `有兩個${what}都叫「${o.id}」。`); seen.add(o.id); if (!isId(o.id)) err(`${path}.${i}`, `${what}的代號「${o.id}」不能用，要用英文小寫開頭，例如 my_${what === '資料表' ? 'table' : 'item'}。`); }); };
  twice(spec.vars, 'vars', '變數'); twice(spec.tables, 'tables', '資料表'); twice([...spec.pages, ...spec.dialogs], 'pages', '頁'); twice(spec.actions, 'actions', '動作'); for (const t of spec.tables) if (vars.has(t.id)) warn('vars', `變數和資料表都叫「${t.id}」，容易看錯。`);
  // 資料表
  const fieldsOf = (id) => { const t = tables.get(id); return !t || t.kind ? null : new Map([['title', { id: 'title', name: t.titleName, type: 'text' }], ...t.fields.flatMap((f) => [[f.id, f], [f.name, f]])]); };
  spec.tables.forEach((t, i) => { if (t.kind) return; t.fields.forEach((f, j) => { const at = `tables.${i}.fields.${j}`, where = `「${t.name}」的「${f.name}」`; if (!TYPES[f.type]) err(at, `${where}型別「${f.type}」不認得。`, { fix: '改成 text、number、select、date、rating、image…' }); if (['select', 'status', 'multi'].includes(f.type) && !f.options?.length) warn(at, `${where}還沒有選項。`); if (f.type === 'relation' && !f.relation?.kind && !f.relation?.collectionId && !tables.has(f.relation?.table)) err(at, `${where}要連到的資料表「${f.relation?.table || '沒有寫'}」不存在。`); if (f.type === 'formula') { const c = f.formula ? compileFormula(f.formula) : null; if (c?.error) err(at, `${where}公式看不懂：${c.error}`); } });
    for (const [j, r] of list(t.rows).entries()) for (const f of t.fields) { const v = r[f.id] ?? r[f.name]; if (v && f.options && list(v).some((x) => !f.options.some((o) => o.id === x || o.name === x))) warn(`tables.${i}.rows.${j}`, `「${r.title || '第 ' + (j + 1) + ' 筆'}」的「${f.name}」是「${list(v).join('、')}」，選項裡沒有，會變成空白。`); } });

  // {{…}}：第一段要認得，資料表的欄位要存在
  const refs = (value, path, { locals = new Set(), table = null, node = null } = {}) => {
    each(value, (s) => { if (typeof s !== 'string' || !s.includes('{{')) return; let parts; try { parts = split(s); } catch (e) { return err(path, `「${s.slice(0, 40)}」寫得不對：${e.message}`, { node }); }
      for (const p of parts) if (p.expr !== undefined) { try { const body = p.expr.split('|')[0].trim(); if (!/^[\w.\u4e00-\u9fff[\]"'-]+$/.test(body)) compile(body, { mode: 'expr' }); } catch (e) { err(path, `「{{${p.expr}}}」算不出來：${e.message}`, { node }); } } let found = []; try { found = refsIn(s); } catch { return; }
      for (const r of found) { const [root, a, b] = String(r).split(/[.[]/), known = tables.has(root);
        if (!ROOTS.has(root) && !known && !locals.has(root)) { err(path, `「{{${r}}}」不認得「${root}」。`, { node, fix: tables.size ? `資料表有 ${[...tables.keys()].join('、')}；變數要寫 vars.名字。` : '變數要寫 vars.名字。' }); continue; }
        if (root === 'vars' && a && !vars.has(a)) err(path, `「{{${r}}}」沒有「${a}」這個變數。`, { node, fix: vars.size ? `現在有 ${[...vars].join('、')}` : '先在變數裡新增一個。' });
        const f = known ? fieldsOf(root) : root === 'item' && table && !locals.has('item') ? fieldsOf(table) : null; if (!f) continue; if (known && !a) continue; if (known && !['count', 'rows', 'first', 'last', 'by', 'sum', 'avg', 'min', 'max', 'median', 'name', 'done'].includes(a)) { err(path, `「{{${r}}}」：資料表後面要接 count、rows、first、by、sum、avg…`, { node }); continue; }
        const want = known ? (['by', 'sum', 'avg', 'min', 'max', 'median', 'first', 'last', 'rows'].includes(a) ? b : null) : a; if (want && !/^\d+\]?$/.test(want) && !['id', 'createdAt', 'updatedAt', 'title', 'first', 'last', 'count', 'length'].includes(want) && !f.has(want)) err(path, `「{{${r}}}」：「${tables.get(known ? root : table).name}」沒有「${want}」這個欄位。`, { node }); } });
  };
  const checkCond = (c, path, o) => { if (c && typeof c === 'object') { const go = (r) => (r.rules ? r.rules.forEach(go) : (refs(r.left, path, o), refs(r.right, path, o))); (Array.isArray(c) ? c : c.rules || []).forEach(go); } else refs(c, path, o); };
  const checkFields = (table, l, path, node) => { const f = fieldsOf(table); if (f) for (const x of list(l)) if (typeof x === 'string' && x && !x.includes('{{') && !/^-?(created|updated)(At)?$/.test(x) && !f.has(x)) err(path, `「${tables.get(table).name}」沒有「${x}」這個欄位。`, { node }); };

  // 步驟
  let count = 0; const checkSteps = (steps, base, { node = null, table = null, extra = [] } = {}) => {
    const locals = new Set(extra); eachStep(steps, (s) => { if (s.as) locals.add(s.as); if (s.do === 'each') locals.add(s.as || 'row'); if (s.do === 'try') locals.add('error'); });
    eachStep(steps, (s, p) => { count++; const at = `${base}.${p.join('.')}`, d = stepOf(s.do), o = { locals, table, node }; if (!d) return err(at, `沒有「${s.do || '空白'}」這種步驟。`, { node }); for (const f of d.fields) if (f.required && (s[f.id] === undefined || s[f.id] === '' || s[f.id] === null)) err(at, `「${d.name}」還沒填「${f.label}」。`, { node });
      if (s.table && !String(s.table).includes('{{') && !tables.has(s.table)) err(at, `「${d.name}」：沒有「${s.table}」這張資料表。`, { node }); else if (s.table) { checkFields(s.table, Object.keys(s.values || {}), at, node); if (s.filter && !s.filter.rules) checkFields(s.table, Object.keys(s.filter), at, node); checkFields(s.table, list(s.sort).map((x) => x.field ?? x), at, node); }
      if (s.do === 'go' && s.page && !String(s.page).includes('{{') && !pages.has(s.page)) err(at, `「換頁」：沒有「${s.page}」這一頁。`, { node }); if (s.do === 'open' && s.dialog && !dialogs.has(s.dialog)) err(at, `「打開對話框」：沒有「${s.dialog}」。`, { node }); if (s.do === 'run' && s.action && !actions.has(s.action)) err(at, `「執行動作」：沒有「${s.action}」這個動作。`, { node }); if (['set', 'add', 'toggle'].includes(s.do) && s.var && !vars.has(s.var)) err(at, `「${d.name}」：沒有「${s.var}」這個變數。`, { node });
      if (s.do === 'http' && /^http:\/\//i.test(s.url || '') && !/localhost|127\.0\.0\.1/.test(s.url)) warn(at, '這個網址沒有加密（http），多半連不上，改成 https。', { node }); if (s.if !== undefined) checkCond(s.if, at, o); if (s.while) checkCond(s.while, at, o); if (s.rules) for (const r of s.rules) checkCond({ rules: [r] }, at, o);
      const { then: _1, else: _2, steps: _3, catch: _4, cases: _5, if: _6, while: _7, rules: _8, code: _9, ...rest } = s; refs(rest, at, o); }); if (count === MAX.steps + 1) err(base, '步驟太多了。'); };
  walkSteps(spec, (steps, w) => { const table = w.where === 'table' ? w.table.id : w.where === 'node' ? nodeTable.get(w.node.id) : null; checkSteps(steps, w.where === 'node' ? `node.${w.node.id}.on.${w.event}` : w.where === 'action' ? `actions.${w.action.id}` : `${w.where}.${w.screen?.id || w.table?.id || ''}.${w.event}`, { node: w.node?.id || null, table, extra: [] }); });

  // 節點
  let n = 0; const ids = new Set(); walkApp(spec, (node, { screen, depth, parent }) => {
    n++; const d = compOf(node.type), path = `${screen.id}.${node.id}`, o = { node: node.id, table: nodeTable.get(node.id) }, name = node.name || d?.name; if (n === MAX.nodes + 1) err(path, `元件太多了，最多 ${MAX.nodes} 個。`); if (depth > MAX.depth) { err(path, '一層包一層太深了。', { node: node.id }); return false; } if (ids.has(node.id)) err(path, `有兩個元件的代號都是「${node.id}」。`, { node: node.id }); ids.add(node.id);
    if (!d) return err(path, `沒有「${node.type || '空白'}」這種元件。`, { node: node.id, fix: '從元件庫選一個現有的。' });
    const p = node.props || {}, table = p.table || node.data?.table; for (const t of [p.table, node.data?.table]) if (t && !String(t).includes('{{') && !tables.has(t)) err(path, `「${name}」用的資料表「${t}」不存在。`, { node: node.id });
    if (tables.has(table)) { for (const x of d.props) if ((x.type === 'field' || x.type === 'fields') && p[x.id]) checkFields(table, p[x.id], path, node.id); if (node.data?.filter && !node.data.filter.rules) checkFields(table, Object.keys(node.data.filter), path, node.id); checkFields(table, [node.data?.field, node.data?.group, ...list(node.data?.sort).map((x) => x.field ?? x)].filter(Boolean), path, node.id); }
    for (const x of d.props) { if (x.type === 'page' && p[x.id] && !pages.has(p[x.id])) err(path, `「${name}」要換到的頁「${p[x.id]}」不存在。`, { node: node.id }); if (x.type === 'items') for (const it of list(p[x.id])) if (it?.page && !pages.has(it.page)) err(path, `「${name}」要換到的頁「${it.page}」不存在。`, { node: node.id }); }
    const { code: _c, ...props } = p; refs(props, path, o); refs(node.data, path, o); if (node.show !== undefined) checkCond(node.show, path, o);
    if (node.bind) { const [root, a] = node.bind.split('.'); if (!['vars', 'form', 'item', 'record'].includes(root) || !a) err(path, `「${name}」的值要放在 vars.名字、form.名字、item.欄位或 record.欄位，現在是「${node.bind}」。`, { node: node.id }); else if (root === 'vars' && !vars.has(a)) err(path, `「${name}」要放到變數「${a}」，但沒有這個變數。`, { node: node.id }); else if (root === 'item' && o.table) checkFields(o.table, [a], path, node.id); }
    // 看起來忘了做的
    if (['button', 'iconbutton', 'float'].includes(node.type) && !node.on?.click?.length && !p.submit) warn(path, `「${p.text || p.label || name}」按了還不會做任何事。`, { node: node.id, fix: '在事件裡加一個步驟。' }); if (d.bind && d.group === 'input' && !node.bind) warn(path, `「${p.label || name}」填的值還沒有地方放。`, { node: node.id, fix: '在「值放在」選一個變數或表單欄位。' });
    if (node.type === 'image' && !p.src && !d.data) warn(path, `「${name}」還沒選圖片。`, { node: node.id }); if (node.type === 'form' && !p.table && !node.children?.length) warn(path, '表單還沒選要存到哪張表。', { node: node.id }); if (d.data === 'list' && !node.data?.table && !node.data?.list && !node.children?.length && !SELF.includes(node.type)) warn(path, `「${name}」還沒選資料從哪來。`, { node: node.id });
  });
  for (const p of spec.pages) if (typeof p.title === 'string') refs(p.title, `pages.${p.id}.title`, {}); for (const p of spec.pages) if (p.of && !tables.has(p.of)) err(`pages.${p.id}`, `這一頁要顯示「${p.of}」的一筆，但沒有這張表。`);
  if (spec.assistant && !spec.assistant.can?.read) warn('assistant', '助手沒有「讀」的權限，什麼都看不到。'); return dedupe(out);

  function dedupe(l) { const seen = new Set(); return l.filter((x) => { const k = x.path + x.text; if (seen.has(k)) return false; seen.add(k); return true; }); }
}
const each = (v, fn) => { if (typeof v === 'string') fn(v); else if (Array.isArray(v)) v.forEach((x) => each(x, fn)); else if (v && typeof v === 'object') Object.values(v).forEach((x) => each(x, fn)); };
/** 每個節點的 {{item}} 是哪張表的一筆：Map(節點 id → 資料表代號或 null) */
export function itemTables(spec) {
  const out = new Map(); walkApp(spec, (node, { parent }) => { const d = compOf(node.type), lists = d?.item || (d?.data === 'list' && d?.kids), own = lists && typeof node.data?.table === 'string' ? node.data.table : null; out.set(node.id, own ?? (parent ? out.get(parent.id) : null) ?? null); });
  return out;
}

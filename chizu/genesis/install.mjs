// 把規格變成真的應用：建立資料庫、改規格時同步欄位、匯出、匯入、移除。
import { store } from '../core/store.mjs';
import { newId } from '../core/id.mjs';
import { blobs } from '../core/blobs.mjs';
import { snapshot } from '../core/versions.mjs';
import { collectionSource, kindSource } from '../views/source.mjs';
import { normalize as normalizeFlow, toJSON } from '../flow/model.mjs';
import { list, walkSteps, eachStep, walkApp } from './spec.mjs';
import { normalizeApp } from './normalize.mjs';
import { checkSpec } from './validate.mjs';
import { compOf } from './catalog.mjs';
import { needName } from './runtime.mjs';
import { toValues } from './scope.mjs';
import { dupesOf } from '../views/rules.mjs';
import { modeFor } from './flow-mode.mjs';

const HOME = (id) => '#/genesis/app/' + id, FLOW_TABLE = 'table:';
const alive = (id) => { const o = id && store.peek(id); return o && !o.deletedAt ? o : null; };
const appOf = (x) => (typeof x === 'string' ? store.peek(x) : x?.kind === 'app' ? store.peek(x.id) || x : null);
const mapText = (v, fn) => (typeof v === 'string' ? fn(v) : Array.isArray(v) ? v.map((x) => mapText(x, fn)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapText(x, fn)])) : v);
function good(json) { const { spec, warnings } = normalizeApp(json), problems = checkSpec(spec).filter((x) => x.level === 'error'); if (problems.length) throw Object.assign(new Error(`這個應用還有 ${problems.length} 個地方要修：${problems[0].text}`), { problems }); return { spec, warnings }; }

// ---------- 欄位：規格 ↔ 資料庫 ----------
const toLive = (f, tables) => { if (f.type !== 'relation' || !f.relation?.table) return f; const { table, ...r } = f.relation; return { ...f, relation: { ...r, collectionId: tables[table] } }; };
const toSpec = (f, back) => (f.type === 'relation' && back.has(f.relation?.collectionId) ? { ...f, relation: { ...f.relation, collectionId: undefined, back: undefined, table: back.get(f.relation.collectionId) } } : f);
const known = new WeakMap(), fieldCache = new WeakMap();
/** 目前的規格：名稱、圖示與欄位以現在的物件為準。在元件裡呼叫會跟著更新 */
export function specOf(x) {
  const app = typeof x === 'string' ? store.get(x) : x?.kind === 'app' ? store.get(x.id) || x : null; if (!app) return x && typeof x === 'object' && x.pages ? x : null; const base = app.spec; if (!base) return null;
  const cols = base.tables.map((t) => (t.kind ? null : store.get(app.tables?.[t.id]) || null)), hit = known.get(app); if (hit && hit.cols.every((c, i) => c === cols[i])) return hit.spec;
  const back = new Map(Object.entries(app.tables || {}).map(([t, c]) => [c, t])), tables = base.tables.map((t, i) => { const c = cols[i]; if (!c || c.deletedAt) return t; let fields = fieldCache.get(c.fields); if (!fields) fieldCache.set(c.fields, fields = c.fields.map((f) => toSpec(f, back))); return { ...t, name: c.title || t.name, icon: c.icon || t.icon, titleName: c.titleName || t.titleName, titleUnique: c.titleUnique || undefined, fields }; });
  const spec = { ...base, name: app.title || base.name, desc: app.desc || '', icon: app.icon || base.icon, color: app.color || base.color, tables }; known.set(app, { cols, spec }); return spec;
}
const collectionOf = (t, id, app, tables) => ({ id, title: t.name, icon: t.icon || 'database', titleName: t.titleName || null, ...(t.titleUnique ? { titleUnique: true } : null), fields: t.fields.map((f) => toLive(f, tables)), appId: app, home: HOME(app) });
function putRows(tables, spec) {
  const later = []; for (const t of spec.tables) { if (t.kind || !tables[t.id] || !t.rows?.length) continue; const src = collectionSource(tables[t.id]), rel = t.fields.filter((f) => f.type === 'relation'); const values = t.rows.map((r) => { const v = {}; for (const f of src.fields) { const raw = f.main ? r.title ?? r.name ?? r[f.name] : r[f.id] ?? r[f.name]; if (raw === undefined || rel.some((x) => x.id === f.id)) continue; try { Object.assign(v, toValues(src, { [f.main ? 'title' : f.id]: raw })); } catch { /* 範例資料裡看不懂的一格留空，不擋住整個應用 */ } } return v; }); const made = src.createMany(values); if (rel.length) later.push([t, rel, made]); }
  for (const [t, rel, made] of later) made.forEach((o, i) => { for (const f of rel) { const raw = t.rows[i][f.id] ?? t.rows[i][f.name]; if (raw === undefined) continue; const src = collectionSource(tables[t.id]), ids = list(raw).map((x) => src.idOf(typeof x === 'object' ? x.title || x.id : x, src.field(f.id))).filter(Boolean); if (ids.length) src.set(o.id, f.id, ids); } });
}
function flowFor(a, app, tables) {
  const { id: _, ...f } = normalizeFlow(mapText(a.flow, (s) => (s.startsWith(FLOW_TABLE) && tables[s.slice(6)] ? tables[s.slice(6)] : s))), executionMode = modeFor(f, Object.values(tables), a.flow.executionMode && f.executionMode);
  // 檔案裡寫「已經允許過」不算數：會用到什麼，打開開關的時候才問這台的人
  return { ...f, title: a.name, desc: a.desc || f.desc || '', enabled: false, granted: [], appId: app, executionMode, modeSet: executionMode === 'auto' || undefined };
}
// 步驟換了，人自己挑過的「先問我」留著；挑的是完全自動，新的步驟也要夠單純才算數
const keepMode = (old, next) => (old.modeSet && old.executionMode !== 'auto' ? { ...next, executionMode: old.executionMode, modeSet: true } : next);

/** 安裝：建立應用與它的資料庫。格式有錯會丟 Error（.problems 是清單），不會裝一半 */
export function installApp(json, { rows = true, by = 'user', from = null } = {}) {
  const { spec } = good(json), id = newId('app'), tables = {}, flows = {}; for (const t of spec.tables) if (!t.kind) tables[t.id] = newId('collection');
  const app = store.tx(`建立「${spec.name}」`, () => {
    for (const t of spec.tables) if (!t.kind) store.create('collection', collectionOf(t, tables[t.id], id, tables)); if (rows) putRows(tables, spec);
    for (const a of spec.automations) if (a.flow) flows[a.id] = store.create('flow', flowFor(a, id, tables)).id;
    return store.create('app', { id, title: spec.name, desc: spec.desc, icon: spec.icon, color: spec.color, spec, tables, flows, granted: [], by, from });
  });
  adoptFiles(id).catch(() => {}); return app;
}
// 匯入的圖片寫成 data 網址；搬進檔案庫，物件才不會變得很大
async function adoptFiles(id) {
  const keep = new Map(), save = async (url) => { if (!keep.has(url)) keep.set(url, blobs.put(await (await fetch(url)).blob())); return keep.get(url); }, app = store.peek(id), urls = new Set(), find = (s) => { if (s.startsWith('data:') && s.length > 2000) urls.add(s); return s; };
  const recs = store.all('record').filter((r) => Object.values(app.tables).includes(r.collectionId)); mapText([app.spec, recs.map((r) => r.props)], find); if (!urls.size) return; const done = new Map(); for (const u of urls) done.set(u, await save(u)); const swap = (s) => done.get(s) || s;
  store.tx('存下圖片', () => { const now = store.peek(id); store.update(id, { spec: mapText(now.spec, swap) }, { keepTime: true }); for (const r of recs) { const cur = store.peek(r.id), props = Object.fromEntries(Object.entries(cur.props || {}).map(([k, v]) => [k, Array.isArray(v) ? v.map((f) => (f?.url && done.has(f.url) ? { ...f, url: undefined, blobId: done.get(f.url) } : f)) : v])); store.update(r.id, { props }, { keepTime: true }); } }, { undo: false });
}

const FIELD_KEYS = ['name', 'options', 'def', 'formula', 'required', 'unique', 'min', 'max', 'unit', 'currency', 'format', 'desc', 'rollup', 'time'], same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** 已經有重複的就先不設成不能重複，不然之後連改別的欄位都會被擋 */
function noDupes(source, f) { const all = dupesOf(source, f); if (all.length) throw new Error(`「${source.name}」的「${f.name}」現在有 ${all.length} 組重複（${all[0].items.slice(0, 2).map((o) => o.title || '沒有名稱').join('和')}都是 ${all[0].text}）。先到「資料」把重複的改掉，再設成不能重複。`); }
/** 規格裡的資料表 → 真的資料庫。只動不一樣的地方；拿掉的欄位只是不再顯示，值還在 */
export function syncTables(app, spec, { dropTables = [] } = {}) {
  const tables = { ...app.tables }, fresh = []; for (const t of spec.tables) if (!t.kind && !alive(tables[t.id])) { tables[t.id] = newId('collection'); fresh.push(t); } for (const t of fresh) store.create('collection', collectionOf(t, tables[t.id], app.id, tables)); if (fresh.length) putRows(Object.fromEntries(fresh.map((t) => [t.id, tables[t.id]])), { tables: fresh });
  for (const t of spec.tables) {
    if (t.kind || fresh.includes(t)) continue; const id = tables[t.id], src = () => collectionSource(id), col = store.peek(id), head = {}; if (t.name && t.name !== col.title) head.title = t.name; if (t.icon && t.icon !== col.icon) head.icon = t.icon; if (t.titleName && t.titleName !== col.titleName) head.titleName = t.titleName; if (t.titleUnique !== undefined && !!t.titleUnique !== !!col.titleUnique) { if (t.titleUnique) noDupes(src(), { ...src().fields[0], unique: true }); head.titleUnique = t.titleUnique || undefined; } if (Object.keys(head).length) store.update(id, head);
    const want = t.fields.map((f) => toLive(f, tables)); for (const f of want) { const cur = store.peek(id).fields.find((x) => x.id === f.id); if (!cur) src().addField(f); else if (cur.type !== f.type) src().changeType(f.id, f); else { const patch = {}; for (const k of FIELD_KEYS) if (f[k] !== undefined && !same(cur[k], f[k])) patch[k] = f[k]; if (f.relation && !same({ ...cur.relation, back: undefined }, { ...f.relation, back: undefined })) patch.relation = { ...cur.relation, ...f.relation }; if (patch.unique) noDupes(src(), { ...cur, ...patch }); if (Object.keys(patch).length) src().updateField(f.id, patch); } }
    const ids = want.map((f) => f.id); for (const f of store.peek(id).fields) if (!ids.includes(f.id)) src().dropField(f.id); const now = store.peek(id).fields, sorted = [...now].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); if (sorted.some((f, i) => f !== now[i])) store.update(id, { fields: sorted });
  }
  for (const t of dropTables) { const c = alive(tables[t]); if (c) store.remove([c.id, ...store.all('record').filter((r) => r.collectionId === c.id).map((r) => r.id)]); delete tables[t]; } return tables;
}
function syncFlows(app, spec, tables) { const flows = { ...app.flows }; for (const a of spec.automations) { if (!a.flow) continue; const old = app.spec?.automations?.find((x) => x.id === a.id); if (!alive(flows[a.id])) flows[a.id] = store.create('flow', flowFor(a, app.id, tables)).id; else if (old && !same(old.flow, a.flow)) store.update(flows[a.id], keepMode(store.peek(flows[a.id]), flowFor(a, app.id, tables))); } return flows; }

/** 換成新的規格：先留一份版本，再一次改完，可以一步復原 */
export async function saveSpec(id, json, { label = '修改應用', note = '', dropTables = [], before, after } = {}) {
  const { spec } = good(json); if (!alive(id)) throw new Error('這個應用已經不在了，可能被刪到垃圾桶。'); await snapshot(id, note || label, { label: note, force: true });
  // before、after：跟著這次修改一起換資料（幾分制的換算），同一次復原就全部回去
  return store.tx(label, () => { before?.(); const app = store.peek(id), tables = syncTables(app, spec, { dropTables }), flows = syncFlows(app, spec, tables), out = store.update(id, { title: spec.name, desc: spec.desc, icon: spec.icon, color: spec.color, spec, tables, flows }); after?.(); return out; });
}
export function dropApp(id, { data = true } = {}) { const app = appOf(id); if (!app) return; const cols = data ? Object.values(app.tables || {}).filter(alive) : [], recs = store.all('record').filter((r) => cols.includes(r.collectionId)).map((r) => r.id); store.remove([app.id, ...cols, ...recs, ...Object.values(app.flows || {}).filter(alive)], { label: `刪除「${app.title}」` }); }

/** 這個應用的資料表：[{ id, name, icon, collectionId, fields, count, source }]。在元件裡呼叫會跟著更新 */
export function appTables(x) { const app = typeof x === 'string' ? store.get(x) : x; const spec = specOf(app); if (!spec) return []; return spec.tables.map((t) => { const source = t.kind ? kindSource(t.kind) : collectionSource(app.tables?.[t.id]); return { id: t.id, name: t.name, icon: t.icon || 'database', kind: t.kind || null, collectionId: app.tables?.[t.id] || null, fields: source?.fields || t.fields || [], count: source?.items.length || 0, source, missing: !source }; }); }

// ---------- 匯出、匯入 ----------
const asDataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
/** 應用 → 可以帶走的 JSON。data:true 連資料一起；圖片會放進同一份檔案。金鑰、連接與允許過的權限不會帶出去 */
export async function exportApp(x, { data = false, as = 'json' } = {}) {
  const app = appOf(x), base = structuredClone(app ? specOf(app) : x), files = new Map(), missing = []; const spec = { ...base, format: 'chizu-app/1' };
  if (app) { const back = new Map(Object.entries(app.tables || {}).map(([t, c]) => [c, FLOW_TABLE + t])); spec.automations = spec.automations.map((a) => { const f = alive(app.flows?.[a.id]); return f ? { ...a, name: f.title, flow: mapText(toJSON(f), (s) => back.get(s) || s) } : a; }); }
  if (app && data) spec.tables = spec.tables.map((t) => { if (t.kind) return t; const src = collectionSource(app.tables[t.id]); return src ? { ...t, rows: src.items.map((it) => ({ title: it.title || '', createdAt: it.createdAt, ...Object.fromEntries(src.fields.filter((f) => !f.main && !['formula', 'rollup', 'created', 'updated'].includes(f.type)).map((f) => [f.id, valueOut(src, it, f)]).filter(([, v]) => v !== null && v !== '')) })) } : t; });
  walkSteps(spec, (steps) => eachStep(steps, (s) => { delete s.connection; })); const find = (s) => { if (/^blob_[0-9A-Z]{26}$/.test(s)) files.set(s, null); return s; }; mapText(spec, find);
  for (const id of files.keys()) { const f = await blobs.get(id); if (f) files.set(id, await asDataUrl(f.blob)); else missing.push(id); } const out = mapText(spec, (s) => files.get(s) ?? s); for (const t of out.tables) for (const r of t.rows || []) for (const [k, v] of Object.entries(r)) if (Array.isArray(v)) r[k] = v.map((f) => (f?.blobId?.startsWith?.('data:') ? { ...f, blobId: undefined, url: f.blobId } : f));
  if (as === 'object') return JSON.parse(JSON.stringify(out)); return JSON.stringify(out, null, 2);
}
function valueOut(src, it, f) { const v = src.get(it, f.id); if (v === null || v === undefined || (Array.isArray(v) && !v.length)) return null; if (['select', 'status'].includes(f.type)) return f.options?.find((o) => o.id === v)?.name ?? null; if (f.type === 'multi') return v.map((x) => f.options?.find((o) => o.id === x)?.name).filter(Boolean); if (['relation', 'person'].includes(f.type)) return v.map((x) => src.nameOf(x)).filter(Boolean); if (f.type === 'check') return v || null; return v; }
/** 別人給的應用 → { spec, warnings, errors, needs }。先給人看過 needs 再 installApp */
export function importApp(input) { const { spec, warnings } = normalizeApp(input), errors = checkSpec(spec).filter((x) => x.level === 'error'); return { spec, warnings, errors, needs: needsOf(spec) }; }

/** 會用到哪些要先說清楚的權限 */
export function needsOf(spec) {
  const out = new Map(), add = (id, why) => { if (!out.has(id)) out.set(id, { id, name: needName(id), why }); };
  walkSteps(spec, (steps, w) => eachStep(steps, (s) => { const where = w.node?.name || w.action?.name || w.screen?.title || spec.name; if (s.do === 'http') { let host = '你填的網址'; try { host = new URL(String(s.url).replace(/\{\{[^}]*\}\}/g, 'x')).host; } catch { /* 網址整個是變數 */ } add('net:' + host, `「${where}」會讀取或送出資料`); } if (s.do === 'ai') add('ai', '會用你的 AI 額度'); if (s.do === 'notify' && s.push) add('notify', '會送系統通知'); if (s.do === 'flow') add('flow', '會執行自動化流程'); }));
  walkApp(spec, (n) => { const name = compOf(n.type)?.name; if (n.type === 'camera') add('camera', `「${name}」要用相機`); if (n.type === 'recorder') add('mic', `「${name}」要用麥克風`); if (n.type === 'locate') add('location', `「${name}」要知道你在哪裡`); if (['aichat', 'aitext'].includes(n.type)) add('ai', '會用你的 AI 額度'); if (n.type === 'embed' && n.props?.url) { try { add('net:' + new URL(n.props.url).host, '會顯示這個網站的內容'); } catch { /* 網址是變數 */ } } });
  if (spec.assistant) add('ai', `「${spec.assistant.name || '小幫手'}」回答時會用你的 AI 額度`); return [...out.values()];
}

// 工具真正做的事。每一個都先過 appFor()：專屬助手的對話只碰得到自己的應用，做不到的權限在這裡擋下來。
import { store } from '../../../core/store.mjs';
import { go } from '../../../core/router.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { appTables, installApp, specOf } from '../../../genesis/install.mjs';
import { queryRows, calcOf, groupRows, toValues, textOf, fieldOf } from '../../../genesis/scope.mjs';
import { problemsOf } from '../../../views/rules.mjs';
import { toText, isEmpty } from '../../../views/fields.mjs';
import { warmFind } from '../../../core/find.mjs';
import { understood } from '../../../ai/hant.mjs';
import { personaOf, scoped, inScope } from '../../../ai/personas.mjs';
import { composeDraft, buildDraft } from '../generate/compose.mjs';
import { pageSays } from '../generate/stages.mjs';
import { findApp, peekApps } from './list.mjs';
import { planChange, tryChanges, applySpec, bump, touchLine } from './change.mjs';
import { finishPatch } from '../../../genesis/stamp.mjs';
import { today } from '../../../core/time.mjs';
import { readAsk, readRange, readRecord, pickTable } from './ask.mjs';
import { removeApp } from './data.mjs';

const CAN = { read: '看資料', create: '新增', update: '修改', delete: '刪除' };
/** 這次對話能不能碰這個應用、能不能做這件事 */
function appFor(x, ctx, need = 'read') {
  const own = ctx?.session?.appId; if (own) { const app = store.peek(own); if (!app || app.deletedAt) throw new Error('這個應用已經不在了。'); if (x && x !== own && !same(app, x)) throw new Error(`這位助手只看得到「${app.title}」。`); const can = specOf(app)?.assistant?.can || {}; if (!can[need]) throw new Error(`這位助手沒有「${CAN[need]}」的權限，可以在助手設定打開。`); return app; }
  const app = (store.peek(x)?.kind === 'collection' && store.peek(store.peek(x).appId)) || findApp(x), who = ctx?.source && ctx.source !== 'user' && ctx.session?.persona ? personaOf(ctx.session.persona.peek?.() ?? ctx.session.persona) : null; if (who && scoped(who) && !Object.values(app.tables || {}).some((id) => inScope(who, store.peek(id)))) throw new Error(`「${app.title}」不在「${who.title}」能看的範圍裡。`); return app;
}
const same = (app, x) => String(x).trim().toLowerCase() === String(app.title).trim().toLowerCase();
const noApps = (ctx, what) => { if (ctx?.session?.appId) throw new Error(`這位助手只管自己的應用，不能${what}。`); };
function tableFor(app, name) {
  const list = appTables(app).filter((t) => !t.missing), t = String(name || '').trim(), hit = t && (list.find((x) => x.id === t || x.name === t || x.collectionId === t) || list.find((x) => x.name.includes(t) || t.includes(x.name))); if (hit) return hit; if (t) throw new Error(`「${app.title}」沒有「${t}」。有：${list.map((x) => x.name).join('、')}`); const own = list.find((x) => !x.kind) || list[0]; if (!own) throw new Error(`「${app.title}」沒有存資料。`); return own;
}
const headOf = (src) => src.fields.find((f) => f.main)?.name || '名稱';
const rowOut = (src, it) => { const o = { id: it.id, [headOf(src)]: it.title || '沒有名稱' }; for (const f of src.fields) if (!f.main) { const v = textOf(src, it, f.id); if (v) o[f.name] = String(v).slice(0, 400); } return o; };
const linkTo = (app, page, id) => `#/genesis/app/${app.id}${page ? '/' + page : ''}${id ? '?id=' + id : ''}`;
const pageFor = (app, table) => specOf(app).pages.find((p) => p.of === table)?.id;

// ---------- 做、改 ----------
const draftOf = (a) => { const d = composeDraft(a.idea, { look: a.look }); return { d, spec: buildDraft({ ...d, name: a.name }).spec }; };
export function previewCreate(a) { const { d, spec } = draftOf(a); return { text: `「${spec.name}」${d.template ? '，用現成骨架拼的' : '，照說的欄位拼的'}`, items: [...spec.pages.filter((p) => !p.of).map((p) => ({ title: p.title, sub: pageSays(p), icon: p.icon })), ...spec.tables.filter((t) => !t.kind).map((t) => ({ title: t.name, sub: [t.titleName, ...t.fields.map((f) => f.name)].filter(Boolean).join('、'), icon: t.icon || 'database' }))] }; }
export async function createApp(a, ctx) {
  noApps(ctx, '做新的'); const { d, spec } = draftOf(a), app = installApp({ ...spec, version: '1.0.0', author: '' }, { rows: true, by: 'template', from: d.template }); store.update(app.id, { made: { said: a.idea, by: 'skeleton', template: d.template, at: new Date().toISOString() } }, { undo: false, keepTime: true });
  return { message: `做好「${app.title}」了：${spec.pages.filter((p) => !p.of).map((p) => p.title).join('、')}。這是用現成骨架拼的，想改哪裡說一聲。`, open: linkTo(app), ids: [app.id], data: { app: app.id, tables: spec.tables.map((t) => ({ name: t.name, fields: t.fields?.map((f) => f.name) })) } };
}
const plans = new Map(), keyOf = (app, a) => app.id + '|' + app.updatedAt + '|' + a.change;
async function planFor(a, ctx) { noApps(ctx, '改畫面'); const app = appFor(a.app, ctx), k = keyOf(app, a); if (!plans.has(k)) { plans.clear(); plans.set(k, await planChange(app, a.change, { signal: ctx?.signal })); } return { app, plan: plans.get(k) }; }
const countsOf = (app) => Object.fromEntries(appTables(app).map((t) => [t.id, t.count]));
/** 看不懂的那一段，加上最接近、真的做得到的說法 */
const unread = (plan, said) => { const near = plan.near.flatMap((n) => n.changes.map((c) => c.title)).slice(0, 3); return `看不懂「${plan.left.join('」「') || said}」要改哪裡。${near.length ? `最接近的是：${near.join('、')}。想要哪一個？` : ''}`; };
export async function previewModify(a, ctx) {
  const { app, plan } = await planFor(a, ctx); if (!plan.changes.length) return { text: plan.have.length ? plan.have.join('、') : unread(plan, a.change) }; const { diff, impact } = tryChanges(plan.spec, plan.changes, countsOf(app), app), n = Object.values(countsOf(app)).reduce((x, y) => x + y, 0), touch = touchLine(diff);
  return { text: [`會改「${app.title}」的 ${plan.changes.length} 個地方${touch ? `：${touch}` : ''}。`, diff.lost.length ? `注意：${diff.lost.map((l) => `${l.fields?.join('、')}不再顯示`).join('；')}。` : '', impact.length ? `${impact.map((x) => `「${x.field}」${x.text}`).join('；')}。` : n && !diff.lost.length ? `已經記的 ${n} 筆資料不會動。` : '', plan.left.length ? unread(plan, '').replace('要改哪裡', '，沒有列進來') : ''].filter(Boolean).join('\n'), items: plan.changes.map((c) => ({ title: c.title, sub: c.sub, icon: c.icon })) };
}
export async function modifyApp(a, ctx) {
  const { app, plan } = await planFor(a, ctx); if (!plan.changes.length) throw new Error(plan.have.length ? plan.have.join('、') : plan.near.length ? unread(plan, a.change) : `${unread(plan, a.change)}可以說：加一頁月曆、換成抹茶、多一欄作者。`);
  const { spec, diff } = tryChanges(plan.spec, plan.changes, countsOf(app), app), version = bump(plan.spec.version, diff); await applySpec(app.id, { ...spec, version }, { note: `改之前：${a.change}`.slice(0, 60) }); return { message: `改好了，現在是 V${version}：${plan.changes.map((c) => c.title).join('、')}。資料都還在，想回上一版也可以。`, open: linkTo(app), ids: [app.id], data: { left: plan.left } };
}

// ---------- 看、打開 ----------
export function listApps({ search } = {}, ctx) {
  const own = ctx?.session?.appId, list = (own ? [store.peek(own)] : peekApps()).filter((a) => a && (!search || (a.title + a.desc).includes(search))); if (!list.length) return { message: search ? `沒有「${search}」相關的應用。` : '還沒有做過應用。說想做什麼，芝芝就幫你做一個。', data: { apps: [] } };
  return { message: `有 ${list.length} 個應用：${list.slice(0, 12).map((a) => a.title).join('、')}`, ids: list.slice(0, 12).map((a) => a.id), data: { apps: list.slice(0, 30).map((a) => { const s = specOf(a); return { id: a.id, name: a.title, desc: a.desc, version: s?.version, pages: s?.pages.filter((p) => !p.of).map((p) => p.title), tables: appTables(a).map((t) => ({ name: t.name, count: t.count, fields: (t.fields || []).map((f) => `${f.name}${f.options ? `（${f.options.map((o) => o.name).join('/')}）` : ''}`) })) }; }) } };
}
export function openApp({ app: x, page }, ctx) { const app = appFor(x, ctx), p = page && specOf(app).pages.find((o) => o.id === page || o.title.includes(page)); go(linkTo(app, p?.id)); return { message: `打開「${app.title}」${p ? `的${p.title}` : ''}`, open: linkTo(app, p?.id) }; }

// ---------- 資料 ----------
/** 工具和流程的入口：對照表先到、話先換成繁體，打簡體也問得到 */
export async function query(a, ctx) { await warmFind(); const hant = async (s) => (s ? (await understood(s)).text : undefined); return queryApp({ ...a, ask: await hant(a.ask), when: await hant(a.when) }, ctx); }
const CALC = { sum: '加起來', avg: '平均', min: '最低', max: '最高' }, UNIT = { month: (d) => `${+d.slice(0, 4)} 年 ${+d.slice(5, 7)} 月`, year: (d) => `${d.slice(0, 4)} 年`, week: (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)} 那週` };
const shown = (f, v) => (typeof v === 'number' ? toText(f, Math.round(v * 100) / 100) || '0' : '沒有資料');
/** 條件一定講出來；有看不懂的，說清楚是沒算進去，還是照全部算 */
const about = (t, said) => (said.length ? `「${t.name}」裡，${said.join('、').replace(/(\d)$/, '$1 ')}的` : `「${t.name}」`), unsure = (q) => (q?.lost.length ? `看不懂「${q.lost.slice(0, 3).join('」「')}」這個條件，${q.said.length ? '沒有算進去' : '我照全部算'}。` : '');
const names = (rows, n = 8) => `${rows.slice(0, n).map((it) => it.title || '沒有名稱').join('、')}${rows.length > n ? `…還有 ${rows.length - n} 筆` : ''}`;
export function queryApp({ app: x, table, ask, when, by, search, where, sort, desc, limit, calc, field, group }, ctx) {
  const app = appFor(x, ctx), tables = appTables(app).filter((o) => !o.missing), t = table || !ask ? tableFor(app, table) : pickTable(tables, ask) || tableFor(app), src = t.source; for (const k of Object.keys(where || {})) if (!fieldOf(src, k)) throw new Error(`「${t.name}」沒有「${k}」。有：${src.fields.map((f) => f.name).join('、')}`);
  const q = ask ? readAsk(t, ask) : null, range = when ? readRange(src, when, by) : null; if (when && !range) throw new Error(`看不懂「${when}」是哪段時間。可以說：這個月、上週、最近 7 天。`);
  const filter = { ...q?.where, ...where }, said = [...(q?.said || []), ...(range?.said || [])], tests = [...(q?.tests || []), ...(range?.tests || [])], pre = unsure(q), picked = q?.title; calc ||= q?.calc; group ||= q?.group; sort ||= q?.sort; const wants = desc ?? q?.desc, most = limit || q?.limit || 20;
  const found = queryRows(src, { search: search || q?.search, filter: Object.keys(filter).length ? filter : undefined, sort: sort ? [{ field: fieldOf(src, sort)?.id || sort, dir: wants ? 'desc' : 'asc' }] : [] }).items, by_ = sort && fieldOf(src, sort), all = found.filter((it) => tests.every((ok) => ok(it)) && (!picked || it.title === picked) && !(q?.top && by_ && isEmpty(src.get(it, by_.id)))), f = fieldOf(src, field || q?.field) || null, ids = all.slice(0, 10).map((i) => i.id), given = search ? `提到「${search}」` : where ? '符合' : '';
  if (group) { const g = fieldOf(src, group); if (!g) throw new Error(`「${t.name}」沒有「${group}」這一欄。`); const bucket = q?.bucket, rows = groupRows(src, all, { group: g.id, bucket, calc: calc || 'count', field: f?.id }).filter((r) => r.items?.length || r.value).map((r) => ({ name: UNIT[bucket]?.(r.name) || r.name, value: r.value })); return { message: `${pre}${about(t, said)}${said.length ? '，' : ''}照${UNIT[bucket] ? { month: '月份', year: '年份', week: '週' }[bucket] : g.name}分：${rows.slice(0, 12).map((r) => `${r.name} ${f ? shown(f, r.value) : `${r.value} 筆`}`).join('、') || '沒有資料'}`, data: { groups: rows.slice(0, 60) } }; }
  if (calc && calc !== 'count') { const v = calcOf(src, all, { calc, field: f?.id }), who = ['min', 'max'].includes(calc) && f ? all.filter((it) => src.get(it, f.id) === v) : []; return { message: `${pre}${about(t, said)}${said.length ? (all.length ? '，' : '一筆都沒有，') : '的'}${f?.name || ''}${CALC[calc]}是 ${shown(f || {}, v)}${who.length ? `：${names(who, 3)}` : ''}。`, ids: who.map((i) => i.id).slice(0, 10), data: { value: v } }; }
  if (calc) return { message: `${pre}${about(t, said)}${said.length ? (all.length ? `有 ${all.length} 筆：${names(all, 5)}` : '一筆都沒有') : given ? `有 ${all.length} 筆${given}` : `一共有 ${all.length} 筆`}。`, ids, data: { value: all.length } };
  const n = Math.max(1, Math.min(60, +most || 20)), rows = all.slice(0, n).map((it) => rowOut(src, it)), data = { table: t.name, total: all.length, rows };
  if (picked && all.length) { const one = all[0], a = q.ask && fieldOf(src, q.ask), text = a && textOf(src, one, a.id); return { message: a ? `「${picked}」的${a.name}${text ? `是 ${text}` : '還沒填'}。` : `「${picked}」：${src.fields.filter((o) => !o.main && !['image', 'file', 'longtext'].includes(o.type)).map((o) => [o.name, textOf(src, one, o.id)]).filter(([, v]) => v).slice(0, 6).map(([k, v]) => `${k} ${v}`).join('、') || '只記了名字'}。`, ids, data }; }
  if (q?.top) {
    const l = all.slice(0, n), few = q.limit > 1 && l.length < q.limit && by_ && found.length > l.length ? `只有 ${l.length} 筆填了${by_.name}。` : '', each = l.map((it) => `${it.title || '沒有名稱'}${by_ ? `（${textOf(src, it, by_.id)}）` : ''}`).join('、');
    return { message: `${pre}${about(t, said)}${l.length ? `${said.length ? '，' : '裡，'}${q.top}${q.limit > 1 && !few ? ` ${l.length} 筆：` : '是 '}${each}。${few}` : found.length ? `有 ${found.length} 筆，但都還沒填「${by_?.name}」，排不出來：${names(found, 5)}。` : '一筆都沒有。'}`, ids, data: { ...data, total: l.length } };
  }
  if (ask || when) return { message: `${pre}${about(t, said)}${all.length ? `${said.length ? '' : '一共'}有 ${all.length} 筆：${names(all)}` : said.length ? '一筆都沒有' : '還沒有資料'}。`, ids, data };
  return { message: all.length ? `找到 ${all.length} 筆${all.length > n ? `，先列 ${n} 筆` : ''}：${rows.slice(0, 5).map((r) => r[headOf(src)]).join('、')}` : '沒有符合的資料。', ids, data };
}
const valuesOf = (src, r) => { const { 名稱: name, title, ...rest } = r, v = toValues(src, rest); if (v.title === undefined && (name ?? title) !== undefined) v.title = String(name ?? title); return v; };
// 先看就知道會不會被擋：重複、必填沒填、超出範圍
const stuckOn = (src, records) => { for (const r of records) try { const bad = problemsOf(src, valuesOf(src, r), { whole: true })[0]; if (bad) return `加不進去：${bad.text}`; } catch (e) { return `加不進去：${e.message}`; } return ''; };
/** 一句話變成一筆：內容照原本打的字（簡體不會被換掉），選項和欄位照應用裡的寫法 */
async function fromText(t, text) { await warmFind(); const u = await understood(text), r = readRecord(t, u.text); return r && Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'string' && ['title', 'text', 'longtext', 'tags'].includes(fieldOf(t.source, k)?.main ? 'title' : fieldOf(t.source, k)?.type) ? u.back(v) : v])); }
async function rowsOf(a, ctx) { if (a.records?.length || !a.text) return a; const app = appFor(a.app, ctx, 'create'), tables = appTables(app).filter((o) => !o.missing && !o.kind), t = a.table ? tableFor(app, a.table) : tables[0] || tableFor(app), one = await fromText(t, a.text); if (!one) throw new Error('看不出要加什麼，說一下名稱。'); return { ...a, table: t.id, records: [one] }; }
export async function addRecords(a, ctx) { return addRecord(await rowsOf(a, ctx), ctx); }
/** 給的是一句話才要等（先拆成欄位）；已經是一筆一筆的當場就有 */
export const previewAdd = (a, ctx) => (a.text && !a.records?.length ? rowsOf(a, ctx).then((x) => showAdd(x, ctx)) : showAdd(a, ctx));
function showAdd({ app: x, table, records = [] }, ctx) { const app = appFor(x, ctx, 'create'), t = tableFor(app, table); return { text: [`在「${app.title}」的${t.name}加 ${records.length} 筆`, stuckOn(t.source, records)].filter(Boolean).join('\n'), items: records.slice(0, 12).map((r) => { const [a, ...rest] = Object.entries(r); return { title: String(a?.[1] ?? ''), sub: rest.map(([k, v]) => `${k}：${v}`).join('，'), icon: t.icon }; }) }; }
export function addRecord({ app: x, table, records = [] }, ctx) {
  const app = appFor(x, ctx, 'create'), t = tableFor(app, table), src = t.source, rows = records.filter((r) => r && Object.keys(r).length); if (!rows.length) throw new Error('沒有給要新增的內容。');
  const values = rows.map((r) => valuesOf(src, r)).map((v) => ({ ...v, ...finishPatch(src.fields, v, today()) })), made = store.tx(`在「${app.title}」新增 ${rows.length} 筆`, () => values.map((v) => src.create(v, { strict: true }))), ids = made.map((m) => (typeof m === 'string' ? m : m?.id)).filter(Boolean), page = pageFor(app, t.id);
  return { message: `加進「${app.title}」了：${values.map((v) => v.title).filter(Boolean).slice(0, 5).join('、')}`, ids, open: linkTo(app, page, page && ids.length === 1 ? ids[0] : '') };
}
const mine = (app, ids) => { const cols = new Set(Object.values(app.tables || {})), list = [].concat(ids || []).map((id) => store.peek(id)); const bad = list.findIndex((r) => !r || r.deletedAt || !cols.has(r.collectionId)); if (bad >= 0 || !list.length) throw new Error(`「${app.title}」裡沒有這一筆。先查一次拿到正確的編號。`); return list; };
const srcOf = (app, r) => appTables(app).find((t) => t.collectionId === r.collectionId).source;
export function previewUpdate({ app: x, ids, set }, ctx) { const app = appFor(x, ctx, 'update'), rows = mine(app, ids); return rows.flatMap((r) => { const src = srcOf(app, r); return Object.entries(set || {}).map(([k, v]) => ({ title: titleOf(r), field: fieldOf(src, k)?.name || k, before: fieldOf(src, k) ? textOf(src, r, fieldOf(src, k).main ? 'title' : k) : '', after: String(v) })); }); }
export function updateRecord({ app: x, ids, set }, ctx) { const app = appFor(x, ctx, 'update'), rows = mine(app, ids); store.tx(`修改 ${rows.length} 筆`, () => { for (const r of rows) { const src = srcOf(app, r), main = src.fields.find((f) => f.main), next = toValues(src, set); for (const [k, v] of Object.entries({ ...next, ...finishPatch(src.fields, { ...r.props, ...next }, today(), r.props || {}) })) src.set(r.id, k === 'title' ? main.id : k, v); } }); return { message: `改好 ${rows.length} 筆：${rows.slice(0, 3).map(titleOf).join('、')}`, ids: rows.map((r) => r.id) }; }
/** 「把星空故事改成已看完」→ { 狀態: '已看完' }：說了哪一欄照那一欄，沒說就看是誰的選項；對不到就不猜 */
export function setFor({ app, rows, field, to }) { const src = srcOf(app, rows[0]), f = field && src.fields.find((x) => !x.main && field.includes(x.name)); if (f) return { [f.name]: to }; if (field) return null; const o = src.fields.find((x) => x.options?.some((y) => y.name === to)); return o ? { [o.name]: to } : null; }
export function previewDrop({ app: x }, ctx) { noApps(ctx, '刪除應用'); const app = appFor(x, ctx), n = Object.values(countsOf(app)).reduce((a, b) => a + b, 0), flows = Object.values(app.flows || {}).filter((id) => store.peek(id) && !store.peek(id).deletedAt).length; return { text: `「${app.title}」${n ? `和裡面的 ${n} 筆資料` : ''}${flows ? `、${flows} 條流程` : ''}會一起移到垃圾桶，30 天內救得回來。`, items: [app.id] }; }
export function dropOne({ app: x }, ctx) { noApps(ctx, '刪除應用'); const app = appFor(x, ctx); removeApp(app.id); return { message: `已刪除「${app.title}」，30 天內可以從垃圾桶救回來。` }; }
export function previewDelete({ app: x, ids }, ctx) { const app = appFor(x, ctx, 'delete'); return { text: '會移到垃圾桶，30 天內救得回來。', items: mine(app, ids).map((r) => r.id) }; }
export function deleteRecord({ app: x, ids }, ctx) { const app = appFor(x, ctx, 'delete'), rows = mine(app, ids); store.remove(rows.map((r) => r.id), { label: `從「${app.title}」刪除 ${rows.length} 筆` }); return { message: `刪掉 ${rows.length} 筆，30 天內可以從垃圾桶救回來。` }; }
export async function exportOne({ app: x, as = 'file', data = false }, ctx) { noApps(ctx, '匯出'); const app = appFor(x, ctx); if (['csv', 'xlsx'].includes(as)) return exportTables(app, as);
  const { save } = await import('../publish/pack.mjs'), name = await save(app.id, as, { data }); return { message: `存好「${name}」了${data ? '，資料也在裡面' : as === 'file' ? '，不含資料；要連資料一起就說「備份」' : ''}。` };
}
/** 只要資料：每張表一個檔 */
async function exportTables(app, as) { const [{ exportView }, { defaultView }] = await Promise.all([import('../../../views/io.mjs'), import('../../../views/source.mjs')]), list = appTables(app).filter((t) => !t.missing && !t.kind && t.count); if (!list.length) throw new Error(`「${app.title}」還沒有資料可以匯出。`); for (const t of list) await exportView(t.source, defaultView(t.source, 'table'), as, { all: true }); return { message: `「${app.title}」的資料存成 ${as === 'csv' ? 'CSV' : 'Excel'} 了：${list.map((t) => `${t.name} ${t.count} 筆`).join('、')}。` }; }

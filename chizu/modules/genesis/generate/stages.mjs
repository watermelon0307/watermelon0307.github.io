// 有模型時的分工：規劃 → 資料 → 畫面（一頁一次）→ 邏輯 → 檢查。每一步都把結果放回整份規格驗一次，
// 有錯請模型修一次，還是不行就收掉跑不動的地方，把能用的留下並寫清楚少了什麼。
import { forDevice } from './device.mjs';
import { stampAll } from '../../../genesis/stamp.mjs';
import { normalizeApp } from '../../../genesis/normalize.mjs';
import { runTests } from '../../../genesis/check.mjs';
import { list, uniqueId } from '../../../genesis/spec.mjs';
import { compOf } from '../../../genesis/catalog.mjs';
import { el, bind, css, click, open } from '../templates/kit.mjs';
import { errorsIn, mend } from './mend.mjs';
import { applyOps } from './ops.mjs';
import { cleanPart, iconNames, fixIcons } from './clean.mjs';
import { rankTemplates } from './compose.mjs';
import { pageOps, itemsOf } from './pages.mjs';
import { pageKind } from './words.mjs';
import { planAsk, dataAsk, pageAsk, logicAsk, fixAsk } from './prompts.mjs';

export const KINDS = { plan: { name: '規劃', icon: 'clipboard-list' }, data: { name: '資料', icon: 'database' }, page: { name: '畫面', icon: 'layout-dashboard' }, logic: { name: '邏輯', icon: 'workflow' }, check: { name: '檢查', icon: 'shield-check' } };
const step = (id, kind, title, more) => ({ id, kind, title, state: 'todo', note: '', dropped: [], ms: 0, ...more });
export const planStep = () => step('plan', 'plan', '想好要做哪些頁、存哪些資料');
export const stepsFor = (plan) => [step('data', 'data', `${plan.tables.map((t) => t.name).join('、') || '資料'}要記什麼`), ...plan.pages.map((p) => step('page:' + p.id, 'page', p.title.includes('{{') ? '一筆的內容' : p.title, { page: p.id })), step('logic', 'logic', '提醒、助手和自動的事'), step('check', 'check', '從頭試用一遍')];
/** 這些步驟要叫幾次模型（檢查不用；邏輯只有要自動做事時才用） */
export const costOf = (steps, plan) => steps.filter((s) => s.state !== 'ok' && s.state !== 'part' && s.kind !== 'check' && (s.kind !== 'logic' || plan?.rules?.length)).map((s) => s.kind);

// ---------- 把現有的成果拼成一份規格 ----------
const stub = (p) => ({ id: p.id, title: p.title, icon: p.icon, of: p.of, nav: p.of ? false : undefined, children: [{ type: 'empty', id: 'wait_' + p.id, props: { icon: 'hammer', title: '還沒做到這一頁', text: p.what || '' } }] });
const onlyOn = (plan) => { const tables = plan.tables.filter((t) => !t.off).map(({ off, ...t }) => ({ ...t, fields: t.fields.filter((f) => !f.off).map(({ off: _, ...f }) => f) })), ids = tables.map((t) => t.id); return { ...plan, tables, pages: plan.pages.filter((p) => !p.off && (!p.of || ids.includes(p.of))) }; };
export const planNow = onlyOn;
/** 做到一半也跑得起來：還沒做到的頁先放一句話 */
export function assemble(job) {
  const plan = onlyOn(job.plan || { tables: [], pages: [] }), parts = job.parts || {}, logic = parts.logic || {}, dialogs = [], vars = [];
  const tables = (parts.data?.tables || plan.tables).map((t) => (logic.on?.[t.id] ? { ...t, on: logic.on[t.id] } : t));
  const pages = plan.pages.map((p) => { const x = parts.pages?.[p.id]; if (!x) return stub(p); for (const d of x.dialogs) if (!dialogs.some((y) => y.id === d.id)) dialogs.push(d); for (const v of x.vars) if (!vars.some((y) => y.id === v.id)) vars.push(v); return { ...x.page, id: p.id, title: p.title, icon: p.icon, of: p.of || undefined, nav: p.of ? false : undefined }; });
  const main = pages.filter((p) => !p.of).length, raw = { name: job.name || plan.name || '我的小應用', desc: plan.desc || '', icon: job.icon || plan.icon || 'shapes', color: job.color || plan.color || 'cheese', theme: { id: job.look || plan.look || 'auto' }, nav: { type: main < 2 ? 'none' : main > 5 ? 'side' : 'bottom' }, tables, vars, pages: pages.length ? pages : undefined, dialogs, automations: logic.automations || [], assistant: logic.assistant || null };
  const spec = forDevice(stampAll(normalizeApp(raw).spec), job.device); return job.extra?.length ? applyOps(spec, job.extra.filter((c) => !c.off).flatMap((c) => c.ops)).spec : spec;
}

// ---------- 規劃 ----------
/** 模型的計畫 → 只留認得的：表、欄位、頁、提醒、助手 */
export function readPlan(raw, known) {
  const { value } = cleanPart(raw), src = fixIcons(value, known, 'file-text'), look = typeof src.look === 'string' ? src.look : src.look?.id;
  const { spec } = normalizeApp({ name: String(src.name || '').slice(0, 20) || '我的小應用', desc: String(src.desc || '').slice(0, 80), icon: src.icon || 'shapes', color: src.color || 'cheese', theme: look ? { id: look } : undefined, tables: list(src.tables).slice(0, 8), pages: list(src.pages).slice(0, 10).map((p) => ({ id: p.id, title: p.title || p.name, icon: p.icon || (p.of ? 'file-text' : 'layout-list'), what: String(p.what || p.desc || '').slice(0, 60), of: p.of || undefined, children: [] })) }), ok = mend(spec).spec, ids = ok.tables.map((t) => t.id);
  const tables = ok.tables.map(({ rows, on, ...t }) => t), pages = ok.pages.filter((p) => !p.of || ids.includes(p.of)).map((p) => ({ id: p.id, title: p.title, icon: p.icon, what: p.what || '', of: p.of || null })); pages.sort((a, b) => !!a.of - !!b.of);
  if (!pages.some((p) => !p.of)) pages.unshift({ id: uniqueId('home', pages.map((p) => p.id)), title: '首頁', icon: 'house', what: '看全部、加新的', of: null });
  if (tables[0] && !pages.some((p) => p.of === tables[0].id)) pages.push({ id: uniqueId('one', pages.map((p) => p.id)), title: '{{record.title}}', icon: 'file-text', what: `看和修改一筆${tables[0].name}`, of: tables[0].id });
  const autos = list(src.autos).filter((a) => a && typeof a === 'object').slice(0, 4).map((a) => ({ name: String(a.name || '提醒').slice(0, 20), every: a.every === 'week' ? 'week' : 'day', time: /^\d\d:\d\d$/.test(a.time) ? a.time : '21:00', days: list(a.days).map(Number).filter((d) => d > 0 && d < 8), text: String(a.text || a.name || '').slice(0, 80) }));
  const helper = src.helper && typeof src.helper === 'object' && src.helper.name ? { name: String(src.helper.name).slice(0, 12), prompt: String(src.helper.prompt || '').slice(0, 400) } : null, themes = ['auto', 'origin', 'berry', 'matcha', 'taro', 'sea', 'sugar', 'caramel', 'mint', 'star', 'glass', 'plain', 'cyber'];
  return { name: ok.name, desc: ok.desc, icon: ok.icon, color: ok.color, look: themes.includes(look) ? look : 'auto', tables, pages, autos, rules: list(src.rules).map((r) => String(r).slice(0, 80)).filter(Boolean).slice(0, 6), helper };
}
const nearOf = (said) => { const best = rankTemplates(said)[0]; if (!best || best.score < 2) return null; const s = normalizeApp(best.t.make()).spec; return { t: best.t, spec: s, text: `${s.name}：${s.tables.filter((t) => !t.kind).map((t) => `${t.name}（${t.fields.map((f) => f.name).join('、')}）`).join('；')}。頁：${s.pages.map((p) => (p.of ? '單筆內容' : p.title)).join('、')}` }; };
async function planStage(c) {
  const j = c.job(), known = await iconNames(), raw = await c.ask(planAsk({ said: j.said, mode: j.mode, images: j.images, near: nearOf(j.said)?.text, before: j.note && j.plan ? { name: j.plan.name, tables: j.plan.tables, pages: j.plan.pages } : null, note: j.note })), plan = readPlan(raw, known);
  if (!plan.tables.length && !plan.pages.some((p) => p.what)) throw Object.assign(new Error('模型沒有想出計畫，換個說法再試一次。'), { code: 'format' });
  return { patch: { plan, note: '', parts: { data: null, pages: {}, logic: null } }, note: `${plan.pages.length} 頁、${plan.tables.length} 種資料` };
}

// ---------- 資料 ----------
async function dataStage(c) {
  const j = c.job(), plan = onlyOn(j.plan); if (!plan.tables.length) return { patch: { parts: { ...j.parts, data: { tables: [] } } }, note: '這個應用不用存資料' };
  const slim = plan.tables.map((t) => ({ id: t.id, name: t.name, titleName: t.titleName, icon: t.icon, fields: t.fields.map((f) => ({ id: f.id, name: f.name, type: f.type, ...(f.options ? { options: f.options.map((o) => o.name) } : null), ...(f.relation ? { relation: f.relation } : null) })) })), known = await iconNames();
  const read = (raw) => { const { value, dropped } = cleanPart(raw), got = normalizeApp({ name: 'x', tables: list(fixIcons(value, known, 'database').tables), pages: [{ id: 'home', title: 'x', children: [] }] }).spec.tables;
    // 計畫裡點過頭的一欄都不能少：漏掉的補回來，多出來的表不收
    return { dropped, tables: plan.tables.map((t) => { const g = got.find((x) => x.id === t.id) || got.find((x) => x.name === t.name); if (!g) return t; return { ...g, id: t.id, name: t.name, on: undefined, titleName: g.titleName || t.titleName, fields: [...g.fields, ...t.fields.filter((f) => !g.fields.some((x) => x.id === f.id || x.name === f.name))] }; }) }; };
  const r = await settle(c, { ask: dataAsk({ said: j.said, tables: slim }), read, put: (x) => ({ ...j, parts: { ...j.parts, data: { tables: x.tables } } }), take: (spec) => ({ tables: spec.tables }) });
  const n = r.value.tables.reduce((m, t) => m + t.fields.length, 0); return { patch: { parts: { ...c.job().parts, data: { tables: r.value.tables } } }, note: `${r.value.tables.length} 種資料、${n} 個欄位`, dropped: r.dropped };
}

/** 問一次 → 讀 → 放回整份驗一次 → 有錯修一次 → 還有錯就收掉 */
async function settle(c, { ask, read, put, take }) {
  const j = c.job(), base = errorsIn(assemble(j)).map((e) => e.path + e.text), fresh = (spec) => errorsIn(spec).filter((e) => !base.includes(e.path + e.text));
  let got = read(await c.ask(ask)), spec = assemble(put(got)), bad = fresh(spec);
  if (bad.length) {
    c.say(`有 ${bad.length} 個地方不對，請它修一次`);
    try { const again = read(await c.ask(fixAsk({ part: got.raw || got, errors: bad, tables: spec.tables.filter((t) => !t.kind), pages: spec.pages.map((p) => p.id) }), 'fix')), next = assemble(put(again)), left = fresh(next); if (left.length < bad.length) { got = { ...again, dropped: [...got.dropped, ...again.dropped] }; spec = next; bad = left; } } catch (e) { if (e.name === 'AbortError') throw e; c.say('修的時候沒有回應，先把能用的留下'); }
  }
  const dropped = [...new Set(got.dropped)]; if (bad.length) { const m = mend(spec); spec = m.spec; dropped.push(...m.dropped); } return { value: { ...got, ...take(spec, got) }, dropped };
}

// ---------- 畫面 ----------
const slimNode = ({ id, name, children, ...n }) => ({ ...n, ...(children?.length ? { children: children.map(slimNode) } : null) });
/** 找一頁類似的當參考：單筆頁對單筆頁、統計對統計 */
function sampleFor(said, page) {
  const near = nearOf(said) || { spec: normalizeApp(rankTemplates('動漫收藏館')[0].t.make()).spec }, all = near.spec.pages, charts = (p) => typesIn(p).some((t) => compOf(t)?.group === 'chart'), pick = page.of ? all.find((p) => p.of) : /統計|回顧|報告|分析|數據/.test(page.title + page.what) ? all.find(charts) : all[0]; if (!pick) return '';
  const kids = pick.children.map(slimNode); while (kids.length > 1 && JSON.stringify(kids).length > 2600) kids.pop(); const out = JSON.stringify({ header: pick.header, children: kids }); return out.length > 3600 ? '' : out;
}
const swapDialog = (o, from, to) => JSON.parse(JSON.stringify(o).replaceAll(`"dialog":"${from}"`, `"dialog":"${to}"`));
/** 模型畫的一頁 → { page, dialogs, vars }。撞名的對話框改名、漏寫的變數補上 */
export function readPage(raw, p, { known, dialogs = [], vars = [] } = {}) {
  const { value, dropped } = cleanPart(raw), src = fixIcons(value, known), body = src.page && typeof src.page === 'object' ? src.page : src;
  let page = { ...body, children: list(body.children ?? body.components), dialogs: undefined, vars: undefined }, ds = list(src.dialogs ?? body.dialogs).filter((d) => d && typeof d === 'object').map((d) => ({ ...d, id: String(d.id || 'add') }));
  for (const d of ds.slice()) if (dialogs.some((x) => x.id === d.id)) { const to = uniqueId(`${d.id}_${p.id}`, [...dialogs, ...ds].map((x) => x.id)); page = swapDialog(page, d.id, to); ds = swapDialog(ds.map((x) => (x === d ? { ...x, id: to } : x)), d.id, to); }
  const vs = list(src.vars ?? body.vars).filter((v) => v && typeof v === 'object' && v.id && !vars.some((x) => x.id === v.id)), have = new Set([...vars, ...vs].map((v) => v.id)); for (const [, id] of JSON.stringify([page, ds]).matchAll(/\bvars\.([a-z][a-z0-9_]*)/g)) if (!have.has(id)) { have.add(id); vs.push({ id, name: id, type: 'text', value: '' }); }
  return { page, dialogs: ds, vars: vs, dropped, raw: value };
}
const typesIn = (page) => { const s = new Set(); JSON.stringify(page.children || [], (k, v) => { if (k === 'type' && typeof v === 'string') s.add(v); return v; }); return [...s].filter(compOf); };
const COMP = [['cards|gallery|masonry', '卡片'], ['list', '清單'], ['table', '表格'], ['calendar', '月曆'], ['kanban|board', '看板'], ['stats|stat', '數字'], ['search', '搜尋'], ['filter', '篩選'], ['map', '地圖'], ['timeline', '時間軸'], ['form', '填寫'], ['detail', '內容'], ['image|hero', '圖片'], ['progress|ring', '進度'], ['aichat|aitext', '芝芝']];
/** 這一頁有什麼，一句話 */
export function pageSays(page) { const types = typesIn(page), words = COMP.filter(([re]) => types.some((t) => new RegExp(`^(?:${re})$`).test(t))).map(([, w]) => w); if (types.some((t) => compOf(t).group === 'chart')) words.unshift('圖表'); return words.slice(0, 4).join('、') || types.map((t) => compOf(t).name).slice(0, 3).join('、'); }
/** 模型畫不出來時的簡單版：看單筆的放全部欄位；看全部的放搜尋、清單、新增；統計用現成的 */
export function plainPage(p, spec) {
  const t = spec.tables.find((x) => x.id === p.of) || spec.tables.find((x) => !x.kind); if (!t) return { page: { children: [el('heading', { level: 1, text: p.title }), el('text', { text: p.what || '' })] }, dialogs: [], vars: [] };
  if (p.of) return { page: { children: [el('detail', { table: t.id, record: '{{params.id}}', edit: true }), el('button', { text: '刪掉這一筆', icon: 'trash-2', kind: 'plain' }, css({ align: 'start', mt: 24 }), click({ do: 'delete', table: t.id, id: '{{params.id}}', confirm: true }, { do: 'back' }))] }, dialogs: [], vars: [] };
  const kind = pageKind(p.title) || pageKind(p.what || ''); if (kind) { const rest = { ...spec, pages: spec.pages.filter((x) => x.id !== p.id) }, had = new Set(rest.vars.map((v) => v.id)), made = applyOps(rest, pageOps(kind, rest, { title: p.title }).ops).spec, page = made.pages.find((x) => !rest.pages.some((y) => y.id === x.id)); if (page) return { page: { ...page, id: p.id }, dialogs: made.dialogs.filter((d) => !rest.dialogs.some((y) => y.id === d.id)), vars: made.vars.filter((v) => !had.has(v.id)) }; }
  const q = 'q_' + p.id, add = 'add_' + p.id; return { page: { header: 'none', children: [el('heading', { level: 1, text: p.title, sub: `{{${t.id}.count}} 筆` }), el('search', { placeholder: '找名稱或內容' }, bind('vars.' + q)), itemsOf(spec, t, { search: `{{vars.${q}}}` }), el('float', { icon: 'plus', text: '新增' }, click(open(add)))] }, vars: [{ id: q, name: '搜尋', type: 'text', value: '' }],
    dialogs: [{ id: add, title: '新增' + t.name, children: [el('form', { table: t.id, fields: ['title', ...t.fields.filter((f) => !['formula', 'rollup', 'created', 'updated'].includes(f.type)).slice(0, 7).map((f) => f.id)], submit: '存起來' }, { on: { done: [{ do: 'close' }, { do: 'notify', text: '記好了' }] } })] }] };
}
/** 用簡單版補上還沒做的頁 */
export function fillPages(job) { let j = job; for (const p of onlyOn(j.plan).pages) if (!j.parts.pages[p.id]) { const spec = assemble(j), x = plainPage(p, spec), put = { ...j, parts: { ...j.parts, pages: { ...j.parts.pages, [p.id]: x } } }, m = mend(assemble(put)); j = { ...put, parts: { ...put.parts, pages: { ...put.parts.pages, [p.id]: takePage(m.spec, p.id, x) } } }; } return j.parts; }
const takePage = (spec, id, got) => ({ page: spec.pages.find((x) => x.id === id) || { children: [] }, dialogs: spec.dialogs.filter((d) => got.dialogs.some((x) => x.id === d.id)), vars: spec.vars.filter((v) => got.vars.some((x) => x.id === v.id)) });
async function pageStage(c, s) {
  const j = c.job(), plan = onlyOn(j.plan), p = plan.pages.find((x) => x.id === s.page), known = await iconNames(), others = { ...j, parts: { ...j.parts, pages: { ...j.parts.pages, [s.page]: undefined } } }, now = assemble(others), tables = now.tables.filter((t) => !t.kind), old = s.redo ? j.parts.pages[s.page] : null;
  if (!p) return { patch: {}, note: '計畫裡已經沒有這一頁' };
  const ctx = { known, dialogs: now.dialogs, vars: now.vars }, put = (x) => ({ ...others, parts: { ...others.parts, pages: { ...others.parts.pages, [p.id]: x } } });
  const r = await settle({ ...c, job: () => others }, { ask: pageAsk({ said: j.said, plan, tables, page: p, dialogs: now.dialogs, vars: now.vars, sample: sampleFor(j.said, p), images: j.images, note: s.ask, before: old ? JSON.stringify({ page: { children: old.page.children.map(slimNode) }, dialogs: old.dialogs.map((d) => ({ ...d, children: list(d.children).map(slimNode) })) }) : '' }), read: (raw) => readPage(raw, p, ctx), put, take: (spec, got) => takePage(spec, p.id, got) });
  let { page, dialogs, vars } = r.value; const dropped = r.dropped; if (!page.children?.length) { ({ page, dialogs, vars } = takeSimple(put, p, now)); dropped.push('這一頁沒有畫成功，先放一個簡單的版面'); }
  return { patch: (cur) => ({ parts: { ...cur.parts, pages: { ...cur.parts.pages, [p.id]: { page, dialogs, vars } } } }), note: pageSays(page), dropped };
}
const takeSimple = (put, p, now) => { const x = plainPage(p, now); return takePage(mend(assemble(put(x))).spec, p.id, x); };

// ---------- 邏輯 ----------
// 提醒只收「什麼時候、說什麼」，流程由這裡排，不收模型寫的節點
const remind = (a, i, app) => ({ id: 'remind' + (i + 1), name: a.name, flow: { trigger: { type: 'repeat', every: a.every, ...(a.every === 'week' ? { days: a.days.length ? a.days : [7] } : null), time: a.time }, nodes: [{ id: 'tell', type: 'notification.send', name: '提醒我', params: { title: app, body: a.text || a.name, channel: 'app' }, dependsOn: [] }] } });
async function logicStage(c) {
  const j = c.job(), plan = onlyOn(j.plan), now = assemble(j), automations = plan.autos.map((a, i) => remind(a, i, now.name)), assistant = plan.helper ? { name: plan.helper.name, greeting: '想找什麼、記什麼，直接說。', prompt: plan.helper.prompt, can: { read: true, create: true, update: true, delete: false, external: false } } : null;
  let on = {}, dropped = j.noRules ? ['會自動做的事這次先沒做，之後用說的就能加'] : []; if (plan.rules?.length) {
    const put = (x) => ({ ...j, parts: { ...j.parts, logic: { automations, assistant, on: x.on } } }), read = (raw) => { const { value, dropped: d } = cleanPart(raw), out = {}; for (const t of list(value.tables)) if (t?.id && t.on) out[t.id] = Object.fromEntries(Object.entries(t.on).filter(([k]) => ['created', 'updated', 'deleted'].includes(k))); return { on: safeLoops(out, d), dropped: d, raw: value }; };
    const r = await settle(c, { ask: logicAsk({ tables: now.tables.filter((t) => !t.kind), rules: plan.rules }), read, put, take: (spec) => ({ on: Object.fromEntries(spec.tables.filter((t) => t.on && Object.keys(t.on).length).map((t) => [t.id, t.on])) }) }); on = r.value.on; dropped = r.dropped;
  }
  const n = Object.values(on).flatMap((o) => Object.values(o)).length, words = [automations.length && `${automations.length} 個提醒`, assistant && `助手「${assistant.name}」`, n && `${n} 件自動的事`].filter(Boolean); return { patch: { parts: { ...j.parts, logic: { automations, assistant, on } } }, note: words.join('、') || '這個應用不需要', dropped };
}
// 「改了就改自己」又沒有條件，會一直重複，不收
function safeLoops(on, dropped) { for (const [t, events] of Object.entries(on)) for (const [k, steps] of Object.entries(events)) { const ok = list(steps).filter((s) => !(k === 'updated' && s?.do === 'update' && s.table === t && !s.if)); if (ok.length < list(steps).length) dropped.push('有一件自動的事沒有寫條件，會一直重複，先拿掉'); events[k] = ok; } return on; }

// ---------- 檢查 ----------
async function checkStage(c) {
  const j = c.job(); let spec = assemble(j); const m = mend(spec), dropped = [...m.dropped]; if (m.dropped.length) { spec = m.spec; dropped.push('有幾個地方跑不起來，已經收掉'); }
  const r = await runTests(spec), all = Array.isArray(r) ? r : r.results || [], bad = all.filter((x) => !x.ok); for (const x of bad.slice(0, 6)) dropped.push(`「${x.title}」沒有過：${list(x.errors).map((e) => e?.text || e?.message || e).join('；').slice(0, 80) || '結果不對'}`);
  return { patch: m.dropped.length ? { fixed: spec } : { fixed: null }, note: bad.length ? `試了 ${all.length} 項，${bad.length} 項沒過` : `試了 ${all.length} 項，都沒問題`, dropped };
}
export const STAGES = { plan: planStage, data: dataStage, page: pageStage, logic: logicStage, check: checkStage };

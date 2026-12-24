// 全部的模板收在一起：自己做的、外掛帶來的、各個功能內建的。每一份都有同樣的樣子：
//   { key, type, title, desc, icon, tags, from:'own'|'ext'|'chizu', where, vars, get() → { type, body }（畫縮圖用）, use(values, title) → { open, … } }
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { templateList, isOn, modules, routeOf, titleOf } from '../../core/registry.mjs';
import { addDays, today } from '../../core/time.mjs';
import { TYPES, fill, holesIn } from './format.mjs';
import { KINDS } from './kinds.mjs';

const MORE = [{ id: 'project', name: '專案', icon: 'square-kanban', tone: 'sea' }, { id: 'slides', name: '簡報', icon: 'presentation', tone: 'caramel' }, { id: 'canvas', name: '畫布', icon: 'pen-tool', tone: 'taro' }, { id: 'book', name: '書稿', icon: 'book-open-text', tone: 'cocoa' }, { id: 'board', name: '儀表板', icon: 'gauge', tone: 'matcha' }, { id: 'event', name: '行程', icon: 'calendar-days', tone: 'strawberry' }];
export const SORTS = [...TYPES, ...MORE], sortOf = (id) => SORTS.find((t) => t.id === id) || SORTS[0];
/** 照「想做什麼」分，不照技術種類分 */
export const SHELVES = [
  { id: 'write', name: '寫下來', types: ['page', 'journal', 'book'] }, { id: 'plan', name: '安排和整理', types: ['project', 'database', 'board', 'event'] }, { id: 'show', name: '給別人看、請別人填', types: ['form', 'slides', 'canvas'] },
  { id: 'app', name: '做成小應用', types: ['app'] }, { id: 'auto', name: '讓它自己做', types: ['flow', 'agent'] }, { id: 'place', name: '換個環境', types: ['space', 'home', 'widget'] }
];
const asVars = (l) => (l || []).map((v) => ({ id: v.id || v.key, label: v.label || v.id || v.key, type: v.type || 'text', default: typeof v.default === 'string' ? v.default : '', options: v.options })), done = (o) => ({ id: o.id, open: routeOf(o) });
/** 自己存的和外掛帶來的（kind:'template'） */
export function mineItem(o) {
  const used = holesIn(o.body), vars = (o.vars || []).filter((v) => used.has(v.id)); return { key: o.id, id: o.id, type: o.type, title: o.title, desc: o.desc, icon: o.icon, tags: o.tags || [], from: String(o.from || '').startsWith('ext:') ? 'ext' : 'own', ext: String(o.from || '').startsWith('ext:') ? o.from.slice(4) : null, where: '', vars, at: o.updatedAt, get: () => ({ type: o.type, body: o.body }), use: (v = {}, title) => { const b = fill(o.body, vars, v); return KINDS[o.type].make(b, title || (typeof b.title === 'string' && b.title) || fill(o.title, vars, v)); } };
}
const kindType = { note: 'page', manuscript: 'book', event: 'event', slides: 'slides', journal: 'journal', task: 'page' };
/** 各功能登記的 → 用它自己的 make；有的回欄位，有的直接建立好 */
const fromModule = (t) => ({
  key: `${t.module}:${t.id}`, type: kindType[t.kind] || 'page', title: t.title, desc: t.desc, icon: t.icon, tags: [t.group].filter(Boolean), also: t.also || [], from: 'chizu', where: t.group || modules.get(t.module)?.name, get vars() { return asVars(t.vars); }, raw: t,
  get: async () => (t.load ? { type: 'page', body: { source: await t.load() } } : t.kind === 'manuscript' ? { type: 'book', body: { title: t.title, desc: t.desc } } : t.kind === 'journal' ? { type: 'journal', body: await (await import('../journal/data.mjs')).LAYOUTS.filter((l) => 'journal-' + l.id.replace('.', '-') === t.id).map(async (l) => (await import('../journal/layouts.mjs')).blankPage(l.id))[0] } : { type: kindType[t.kind] || 'page', body: await t.make({}) }),
  use: async (v = {}, title, more) => { const r = await t.make(v); if (r?.id && store.peek(r.id)) return done(store.peek(r.id)); if (t.kind === 'note') { const { createNote } = await import('../notes/data.mjs'); return done(await createNote({ ...r, title: title || r.title || t.title, ...more })); } const { kind, ...f } = r; return done(store.create(t.kind, title ? { ...f, title } : f, { label: `新增「${t.title}」` })); }
});
const lazy = async (id, f) => { if (!isOn(id)) return []; try { return await f(); } catch (e) { console.error(`「${modules.get(id)?.name || id}」的模板讀不到`, e); return []; } };
let wait = null;
/** 內建的那些。一個功能壞了或關掉，別的照樣看得到 */
export function builtins() {
  return (wait ||= Promise.all([
    templateList().then((l) => l.filter((t) => t.module !== 'flow').map(fromModule)),
    lazy('database', async () => { const { TEMPLATES, designOf } = await import('../database/templates.mjs'); return TEMPLATES.map((t) => ({ key: 'database:' + t.id, type: 'database', title: t.name, desc: t.desc || t.about || t.fields.slice(0, 4).map((f) => f.name).join('、'), icon: t.icon, tags: [], from: 'chizu', where: '資料庫', vars: [], get: () => ({ type: 'database', body: { design: designOf(t), rows: t.rows ? t.rows((k) => addDays(today(), k)) : [] } }), use: (v, title) => KINDS.database.make({ design: designOf(t), rows: [] }, title || t.name) })); }),
    lazy('projects', async () => { const { TEMPLATES, createProject } = await import('../projects/templates.mjs'); return TEMPLATES.map((t) => ({ key: 'projects:' + t.id, type: 'project', title: t.name, desc: `${t.tasks.length} 件事、約 ${t.days} 天`, icon: t.icon, tags: [], from: 'chizu', where: '專案', vars: [{ id: 'start', label: '哪天開始', type: 'date', default: today() }], get: () => ({ type: 'project', body: t }), use: (v = {}, title) => done(createProject({ title: title || t.name, template: t.id, icon: t.icon, color: t.color, start: v.start || today() }).project) })); }),
    lazy('forms', async () => { const { TEMPLATES, makeForm, build } = await import('../forms/make.mjs'); return TEMPLATES.map((t) => ({ key: 'forms:' + t.id, type: 'form', title: t.name, desc: t.about, icon: 'clipboard-list', tags: [], from: 'chizu', where: '表單', vars: [], get: () => ({ type: 'form', body: build(t) }), use: (v, title) => done(makeForm({ ...t, title: title && title !== t.name ? title : t.title })) })); }),
    lazy('genesis', async () => { const { TEMPLATES, withoutSamples } = await import('../genesis/templates/index.mjs'); return TEMPLATES.map((t) => ({ key: 'genesis:' + t.id, type: 'app', title: t.name, desc: t.desc, icon: t.icon, color: t.color, tags: [], from: 'chizu', where: '造物', vars: [], get: () => ({ type: 'app', body: { spec: t.make() } }), use: (v, title) => KINDS.app.make({ spec: withoutSamples(t.make()) }, title || t.name) })); }),
    lazy('flow', async () => { const { TEMPLATES } = await import('../../flow/templates/index.mjs'); return TEMPLATES.map((t) => ({ key: 'flow:' + t.id, type: 'flow', title: t.title, desc: t.desc, icon: t.icon, tags: [], from: 'chizu', where: '自動化', vars: [], href: '#/flow/market/' + t.id, get: () => ({ type: 'flow', body: { made: t.make(Object.fromEntries((t.vars || []).map((v) => [v.id, v.default]))) } }) })); }),
    lazy('canvas', async () => { const { STARTS } = await import('../canvas/starts.mjs'), { createCanvas } = await import('../canvas/list.mjs'); return STARTS.filter((s) => s.id !== 'blank').map((s) => ({ key: 'canvas:' + s.id, type: 'canvas', title: s.name, desc: s.desc || s.sub || '', icon: s.icon, tags: [], from: 'chizu', where: '畫布', vars: [], get: () => ({ type: 'canvas', body: { doc: s.make() } }), use: (v, title) => done(createCanvas({ title: title || s.name, doc: s.make(), ...(s.mode && { mode: s.mode }) })) })); }),
    lazy('dashboards', async () => { const { TEMPLATES } = await import('../dashboards/metrics.mjs'), { createBoard } = await import('../dashboards/data.mjs'); return TEMPLATES.map((t) => ({ key: 'dashboards:' + t.id, type: 'board', title: t.name, desc: t.desc, icon: t.icon, tags: [], from: 'chizu', where: '儀表板', vars: [], get: () => ({ type: 'board', body: t }), use: () => done(createBoard(t.id)) })); }),
    lazy('spaces', async () => { const { SPACES } = await import('../spaces/presets.mjs'), { switchTo } = await import('../spaces/space.mjs'); return SPACES.map((s) => ({ key: 'spaces:' + s.id, type: 'space', title: s.title, desc: s.desc, icon: s.icon, tags: [], from: 'chizu', where: '空間', vars: [], get: () => ({ type: 'space', body: { title: s.title, color: s.color, saved: { nav: { 'nav.pins': s.pins }, look: { 'theme.id': s.theme } } } }), use: async () => { await switchTo(s.id); return { stay: true, say: `換到「${s.title}」了` }; } })); }),
    lazy('today', async () => { const { PRESETS, newLayout, saveLayout } = await import('../today/board.mjs'); return PRESETS.map((l) => ({ key: 'today:' + l.id, type: 'home', title: `${l.name}首頁`, desc: `${l.items.length} 個小工具`, icon: l.icon || 'layout-dashboard', tags: [], from: 'chizu', where: '今日', vars: [], get: () => ({ type: 'home', body: l }), use: () => KINDS.home.make({ name: l.name, items: l.items }, l.name) })); }),
    lazy('agents', async () => { const { PERSONAS, copyData } = await import('../../ai/personas.mjs'); return PERSONAS.map((p) => ({ key: 'agents:' + p.id, type: 'agent', title: p.title, desc: p.desc, icon: p.icon || 'bot', tags: [], from: 'chizu', where: '助手', vars: [], href: '#/agents/persona/' + p.id, get: () => ({ type: 'agent', body: { file: { persona: { ...copyData(p), id: p.id } } } }) })); })
  ]).then((l) => { const seen = new Set(); return l.flat().filter((t) => !seen.has(t.key) && seen.add(t.key)); }));
}
export const forgetBuiltins = () => { wait = null; };
export const mine = () => store.all('template', { archived: false }).slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).map(mineItem);
/** 別的功能存的「我的模板」也算自己的：筆記、自動化、手帳 */
export const elsewhere = () => [
  ...store.all('notetpl').map((o) => ({ key: o.id, type: 'page', title: titleOf(o), desc: o.desc || '', icon: o.icon || 'stamp', tags: o.tags || [], from: 'own', where: '筆記模板', vars: [], at: o.updatedAt, get: async () => ({ type: 'page', body: { source: (await import('../notes/templates/own.mjs')).asTemplate(o) } }), use: async (v, title, more) => { const [{ makeFrom }, { createNote }] = await Promise.all([import('../notes/templates/index.mjs'), import('../notes/data.mjs')]); return done(await createNote({ ...(await makeFrom(o.id, v || {})), ...more })); } })),
  ...store.all('flowtpl').map((o) => ({ key: o.id, type: 'flow', title: titleOf(o), desc: o.desc || '', icon: o.icon || 'workflow', tags: o.tags || [], from: String(o.from || '').startsWith('ext:') ? 'ext' : 'own', ext: String(o.from || '').startsWith('ext:') ? o.from.slice(4) : null, where: '自動化', vars: [], href: '#/flow/market/' + o.id, at: o.updatedAt, get: () => ({ type: 'flow', body: { flow: o.flow } }) })),
  ...store.all('jtemplate').map((o) => ({ key: o.id, type: 'journal', title: titleOf(o), desc: '自己存的版型', icon: 'notebook', tags: [], from: 'own', where: '手帳', vars: [], at: o.updatedAt, get: () => ({ type: 'journal', body: o }), use: () => KINDS.journal.make({ ...o, title: '' }, titleOf(o)) }))
];
const KEY = 'templates.star'; export const stars = () => settings.get(KEY, []); export const setStar = (key, on) => settings.set(KEY, (l = []) => (on ? [key, ...l.filter((k) => k !== key)] : l.filter((k) => k !== key)));
export async function findItem(key) { return mine().find((t) => t.key === key) || elsewhere().find((t) => t.key === key) || (await builtins()).find((t) => t.key === key) || null; }

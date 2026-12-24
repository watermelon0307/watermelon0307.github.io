// 芝芝能用的：找模板、用模板、把東西存成模板。存的時候會先把個人的字換掉。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { has, same } from '../../core/find.mjs';
import { TYPES, holesIn } from './format.mjs';
import { KINDS, ownFiles, openOf } from './kinds.mjs';
import { mine, elsewhere, builtins, findItem, sortOf, SORTS } from './all.mjs';
import { findPersonal, applyPersonal, cleanName, SORTS as SAID, ACTS } from './personal.mjs';

export const names = () => [settings.peek('me.name'), ...store.all('person').flatMap((p) => [p.title, p.nick])].filter(Boolean);
const everything = async () => [...mine(), ...elsewhere(), ...(await builtins())];
async function pick(q) { const t = String(q || '').trim(); if (!t) throw new Error('沒有說要用哪一份模板'); const hit = (await findItem(t)) || (await everything()).find((x) => x.title === t) || (await everything()).find((x) => x.also?.some((a) => same(a, t))) || (await everything()).find((x) => has(x.title, t)); if (!hit) throw new Error(`找不到「${t}」這份模板。可以先用 search_templates 找。`); return hit; }
/** 名稱或編號 → 那一個東西 */
async function source(type, q) { const list = await KINDS[type].list(), t = String(q || '').trim(), hit = list.find((x) => x.id === t) || list.find((x) => x.title === t) || list.find((x) => has(x.title, t)); if (!hit) throw new Error(list.length ? `找不到叫「${t}」的${sortOf(type).name}` : `還沒有${sortOf(type).name}可以存成模板。`); return hit; }
/** 沒說種類就自己認：編號看它是什麼，名稱就每一種都找一遍 */
async function sortFor(q) { const t = String(q || '').trim(), o = store.peek(t), by = o && TYPES.find((x) => x.kind === o.kind); if (by) return by.id; for (const x of TYPES) { const l = await KINDS[x.id].list(); if (l.some((i) => i.id === t || i.title === t)) return x.id; } throw new Error(`找不到叫「${t}」的東西`); }
async function build({ type, id, title, desc = '', with_content = false }) {
  type ||= await sortFor(id);
  if (!KINDS[type]) throw new Error(`不能把「${type}」存成模板。可以的有：${TYPES.map((t) => t.name).join('、')}`); const src = await source(type, id), got = await KINDS[type].read(src.id), on = new Set(got.parts.filter((p) => p.on || (with_content && ['words', 'rows'].includes(p.id))).map((p) => p.id)); if (!with_content && type === 'page') on.delete('words');
  const raw = got.body(on), found = findPersonal(raw, names()), made = applyPersonal(raw, found), used = holesIn(made.body); return { src, found, data: { title: String(title || cleanName(got.title, found) || got.title).slice(0, 80), desc: desc || got.desc || '', icon: got.icon, type, tags: got.tags || [], vars: made.vars.filter((v) => used.has(v.id)), body: made.body, files: {}, from: null } };
}
/** 「把畢業製作專案存成模板」：說得出名稱的就是那一個，其餘當成在說筆記 */
async function saveIn(s, ctx) {
  const { readSave, sayNote } = await import('../notes/templates/say.mjs'), r = readSave(s); if (!r) return null;
  const bare = r.what.replace(/的?(?:這|那)?一?[個份張]?(?:專案|資料庫|表單|問卷|簡報|畫布|白板|空間|流程|自動化|手帳|小應用|應用|app|首頁|版面)$/i, '').replace(/^[「『]|[」』]$/g, '') || r.what;
  for (const x of TYPES) if (x.id !== 'page') { const hit = (await Promise.resolve().then(() => KINDS[x.id].list()).catch(() => [])).find((i) => i.title && (same(i.title, r.what) || same(i.title, bare))); if (hit) return { args: { type: x.id, id: hit.id, ...(r.name && { title: r.name }) }, score: 0.92 }; }
  const got = await sayNote(s, ctx, 'id', 'title'); return got && { ...got, args: { type: 'page', ...got.args, with_content: true } };
}
// 整句就是「用／套用＋名稱＋模板（開一則，叫什麼）」。後面還有別的話（「…的時候要注意什麼」「…的人很多」）、問句、「用過…了」都不是要開新的
const USE = /^(?:請|麻煩|幫我)*(?:用|套用)\s*「?(.+?)」?\s*(?:的)?(?:模板|範本|樣板)(?:來)?(?:開|建立|新增|寫|做)?(?:一?[則份個篇張頁])?(?:新的)?(?:筆記|東西)?(?:[，,\s]*(?:叫做?|名稱是?|標題是?)\s*「?([^「」，,。]{1,30}?)」?)?$/, NOT_NAME = /^(?:這|那|哪)(?:個|份|些|種|一)?$|什麼|怎麼|哪[個一些種]|[嗎呢]/;
async function useIn(s) {
  const m = USE.exec(String(s).trim().replace(/[。.!！]+$/, '')), name = m?.[1].trim(), title = m?.[2]?.trim(); if (!name || NOT_NAME.test(name) || (title && NOT_NAME.test(title))) return null;
  // 「用過會議記錄模板」是說以前用過；真的有一份叫「過年計畫」的模板才算
  if (/^過/.test(name) && !(await everything()).some((x) => same(x.title, name) || x.also?.some((a) => same(a, name)))) return null; return { args: { template: name, ...(title && { title }) }, score: .86 };
}
export const list = [
  { name: 'search_templates', title: '找模板', perm: 'read', icon: 'stamp', keywords: '模板 範本 樣板 有沒有 範例', desc: '找可以直接用的模板：頁面、資料庫、專案、表單、自動化、手帳、小應用、簡報、畫布、空間、首頁。', params: { type: 'object', properties: { q: { type: 'string', title: '關鍵字' }, type: { type: 'string', title: '種類', enum: SORTS.map((s) => s.id) } } },
    run: async ({ q = '', type }) => { const l = (await everything()).filter((t) => (!type || t.type === type) && (!q || has([t.title, ...(t.also || []), t.desc, t.tags.join(' '), t.where, sortOf(t.type).name].join(' '), q))).sort((a, b) => has(b.title, q) - has(a.title, q)), out = l.slice(0, 40).map((t) => ({ id: t.key, title: t.title, type: t.type, desc: t.desc, mine: t.from === 'own', fill: (t.vars || []).map((v) => v.label) })); return { message: l.length ? `找到 ${l.length} 份${l.length <= 5 ? '：' + l.map((t) => t.title).join('、') : ''}` : '沒有找到合適的模板', data: out, open: '#/templates' + (q ? '?q=' + encodeURIComponent(q) : '') }; } },
  { name: 'use_template', over: 'notes', title: '用模板', perm: 'create', icon: 'stamp', keywords: '套用 模板 用範本 開一份', desc: '用一份模板建立新的東西。template 是 search_templates 找到的編號或名稱，例如 康乃爾筆記、報名表、讀書專案；values 是要填的空，用名稱當鍵。', params: { type: 'object', required: ['template'], properties: { template: { type: 'string', title: '哪一份', description: '編號或名稱' }, folder: { type: 'string', title: '放進哪個筆記資料夾' }, title: { type: 'string', title: '新的名稱' }, values: { type: 'object', title: '要填的', additionalProperties: { type: 'string' } } } },
    match: useIn,
    preview: async (a) => { const t = await pick(a.template || a.id); return `用「${t.title}」（${sortOf(t.type).name}）建立${a.title ? `「${a.title}」` : '一份新的'}`; },
    run: async ({ template, id, title, folder, values = {} }) => { const t = await pick(template || id); if (!t.use) return { message: `「${t.title}」要先選幾個設定，我把它打開給你`, open: t.href }; const by = Object.fromEntries((t.vars || []).map((v) => [v.id, values[v.id] ?? values[v.label] ?? ''])), r = await t.use({ ...values, ...by }, title, folder && t.type === 'page' ? { folder } : undefined); return { message: r.say || `用「${t.title}」做好了`, data: r.id ? { id: r.id, title: titleOf(store.peek(r.id)) } : undefined, ids: r.id ? [r.id] : [], undo: !!r.id, open: r.stay ? undefined : openOf(r) }; } },
  { name: 'save_template', over: 'notes', title: '存成模板', perm: 'create', icon: 'stamp', keywords: '存成模板 做成範本 下次再用', desc: '把一個現有的東西存成模板。會自動把人名、電話、信箱、地址換成要填的空。with_content 為 true 才把寫好的內容一起留下。', params: { type: 'object', required: ['id'], properties: { type: { type: 'string', title: '種類', enum: TYPES.map((t) => t.id) }, id: { type: 'string', title: '哪一個', description: '編號或名稱' }, title: { type: 'string', title: '模板名稱' }, desc: { type: 'string', title: '說明' }, with_content: { type: 'boolean', title: '連內容一起', default: false } } },
    match: (s, ctx) => saveIn(s, ctx),
    preview: async (a) => { const b = await build(a); return { text: `把${sortOf(b.data.type).name}「${b.src.title}」存成模板「${b.data.title}」`, items: b.found.filter((f) => f.act !== 'keep').slice(0, 12).map((f) => ({ icon: SAID[f.sort].icon, title: f.text, sub: ACTS[f.act] })) }; },
    run: async (a) => { const b = await build(a), body = await ownFiles(b.data.body), o = store.create('template', { ...b.data, body }, { label: `存成模板「${b.data.title}」` }); return { message: `存好了「${titleOf(o)}」${b.data.vars.length ? `，用的時候要填${b.data.vars.map((v) => v.label).join('、')}` : ''}`, ids: [o.id], undo: true }; } }
];

import {apps,tablesOf} from './lookups.mjs';
export {apps,tablesOf};
// 自訂應用的設計圖（plan）：從一句話想出來、檢查、做成真的、再倒回來分享。還沒按「做出來」之前不會動到任何資料。
//   plan { title, icon, tint, desc, by:'rules'|'ai'|'file', tables:[資料庫的設計＋ id], home:[[種類, 哪一份, 設定]] }
//   做好之後：capp { title, icon, color, note, tables:[資料庫 id], cards:[{ id, of:資料庫 id, type, … }] }，資料庫的 appId 指回來
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { FIELD_TYPES } from '../../views/fields.mjs';
import { createMany, fieldOf, shape } from '../database/design.mjs';
import { complete, aiReady } from '../../ai/agent.mjs';
import { IDEAS, byWords } from './ideas.mjs';

const TYPES = new Set(FIELD_TYPES.map((t) => t.type)), TINTS = ['cheese', 'caramel', 'strawberry', 'taro', 'sea', 'matcha', 'cocoa'], CARDS = ['stat', 'chart', 'list', 'add'], S = (v, n = 24) => String(['string','number'].includes(typeof v)?v:'').replace(/\s+/g, ' ').trim().slice(0, n);

// ── 欄位的種類從名字猜 ──
const BY = [[/照片|圖片|相片|截圖|封面|立繪|單據|發票|收據/, 'image'], [/網址|連結|網站/, 'url'], [/電話|手機/, 'phone'], [/信箱|e-?mail/i, 'email'], [/價格|價錢|金額|花費|費用|成本|售價|租金|預算|薪水|多少錢|票價/, 'currency'], [/評分|星等|喜歡(的)?程度|好不好|推薦/, 'rating'], [/狀態|進度|階段/, 'status'], [/日期|日子|時間|哪天|哪一天|期限|到期|生日|截止|上次|下次/, 'date'], [/多久|時長|花多少時間/, 'duration'], [/地址|位置|地點|在哪/, 'location'], [/比例|百分|折扣/, 'percent'], [/數量|次數|幾|個數|人數|年齡|重量|體重|身高|頁數|字數|分數|庫存|里程|溫度|公斤|杯數/, 'number'], [/標籤|關鍵字|味道/, 'tags'], [/有沒有|是否|完成|好了沒|做了沒|付款了|買了沒/, 'check'], [/備註|心得|內容|說明|感想|描述|過程|筆記|簡介|原因/, 'longtext'], [/種類|分類|類型|類別|品牌|系列|平台|部位|心情/, 'select'], [/檔案|附件/, 'file']];
export const typeByName = (n) => BY.find(([re]) => re.test(n))?.[1] || 'text';
export const fieldByName = (text) => { const m = /^(.+?)\s*[（(]\s*(.+?)\s*[）)]$/.exec(text), n = S(m ? m[1] : text), opts = m && m[2].split(/[、,，/／|]/).map((x) => x.trim()).filter(Boolean); return opts?.length > 1 ? [n, /狀態|進度/.test(n) ? 'status' : 'select', opts] : [n, typeByName(n)]; };
/** 「品種、位置（陽台、窗邊）和照片」→ 欄位；括號裡的不切開 */
export const splitFields = (t) => { const out = []; let s = '', deep = 0; for (const c of t) { if (/[（(]/.test(c)) deep++; if (/[）)]/.test(c)) deep--; if (!deep && /[、,，;；\n]/.test(c)) { out.push(s); s = ''; } else s += c; } out.push(s); return out.flatMap((x) => (/[（(]/.test(x) ? [x] : x.split(/(?:以及|還有|和|跟|與|及)(?=\S{2})/))).map((x) => x.trim().replace(/^(?:要有|有|記|記錄|包含|包括)/, '').replace(/[。.!！?？]+$/, '').replace(/(?:等等|等|之類的?)$/, '').trim()).filter((x) => x && x.length <= 40); };

// ── 一句話 → 設計 ──
const HEAD = /^(?:請|麻煩)?(?:芝芝[，,]?)?(?:幫我|替我|我(?:想要|想|要|需要))?(?:做|建|弄|設計|建立|新增|產生|有)?(?:一個|個|一套)?(?:可以|能|能夠)?(?:用來|拿來)?/, VERB = /^(?:記錄|紀錄|管理|整理|追蹤|收集|安排|規劃|登記|統計|記下|記)/, LIST = /(?:要有|需要有|要記|欄位(?:有|是|要有)?|包含|包括|記下|裡面有|內容有|每(?:一)?(?:筆|個|次|隻|盆|本|件|間)?(?:都)?(?:要)?(?:有|記))\s*[：:]?\s*(.+)$/s;
export function parseIdea(text) {
  const t = String(text || '').trim(), m = LIST.exec(t), fields = m ? splitFields(m[1]) : [], head = (m ? t.slice(0, m.index) : t).split(/[，,。\n；;：:]/)[0].replace(HEAD, '').replace(VERB, '').replace(/^(?:我的|自己的|家裡的|平常的|每天的?|每週的?)/, '').replace(/(?:的)?(?:應用|app|APP|App|小工具|工具|軟體|系統|程式|表格|資料庫)$/, '').replace(/的$/, '').trim();
  return { subject: S(head, 12), fields: fields.slice(0, 16).map(fieldByName) };
}
const plain = (subject, fields) => {
  const use = fields.length ? fields.slice() : [['狀態', 'status'], ['日期', 'date', { default: 'now' }], ['備註', 'longtext']], name = (t) => use.find((f) => f[1] === t)?.[0], main = use.length > 1 && use[0][1] === 'text' && /名|標題|題目|項目|品名|東西/.test(use[0][0]) ? use.shift()[0] : '名稱', num = name('currency') || name('number'), day = name('date'), opt = name('status') || name('select');
  const home = [['add', 'main', { title: '記一筆', fields: use.filter((f) => !['longtext', 'formula', 'file'].includes(f[1])).slice(0, 3).map((f) => f[0]) }], ['stat', 'main', { title: '總共', fn: 'count' }]]; if (num) home.push(['stat', 'main', { title: num, fn: name('currency') ? 'sum' : 'avg', field: num }]); if (day) home.push(['list', 'main', { title: '最近的', field: day, n: 5 }]); if (opt) home.push(['chart', 'main', { title: `照${opt}`, group: opt, chart: 'donut' }]); else if (day) home.push(['chart', 'main', { title: '每月幾筆', group: day, unit: 'month', chart: 'bar' }]);
  return { title: subject || '我的應用', icon: 'wand-sparkles', tint: 'cheese', desc: '', tables: [{ id: 'main', title: subject || '資料', icon: 'database', main, fields: use }], home };
};
/** 沒有模型也能用：對得上現成的點子就用它打底，再加上說到的欄位 */
export function byRules(text) {
  const { subject, fields } = parseIdea(text), idea = byWords(text); if (!idea) return clean({ ...plain(subject, fields), by: 'rules' }); const p = structuredClone(idea), main = p.tables[0], had = new Set(p.tables[0].fields.map((f) => f[0]).concat(main.main));
  const told = new Map(fields.filter((f) => Array.isArray(f[2])).map((f) => [f[0], f[2]]));   // 自己寫了選項的，用自己的
  main.fields = [...fields.filter((f) => !had.has(f[0]) && !/^名(字|稱)$/.test(f[0])), ...main.fields.map((f) => (told.has(f[0]) ? [f[0], ['select', 'multi', 'status'].includes(f[1]) ? f[1] : 'select', told.get(f[0])] : f))]; return clean({ ...p, by: 'rules' });
}
const HOW = `你是產品設計師，把使用者的想法設計成一個好用的小應用。用台灣用語，名稱簡短（2～6 字），欄位只放真的會填的，不要編造使用者的資料。
JSON：{"title":"","icon":"Lucide 圖示名","tint":"${TINTS.join('|')}","desc":"12 個字以內","tables":[{"id":"英文代號","title":"","icon":"","main":"標題欄叫什麼","fields":[["欄位名","種類",設定]],"views":[["table|board|gallery|calendar|map|list|gantt","名稱",{"group":"欄位","date":"欄位","cover":"欄位","at":"欄位","show":["欄位"],"sort":[["欄位","asc|desc"]]}]]}],"home":[["stat|chart|list|add","資料的 id",{"title":""}]]}
種類：text longtext number currency percent rating progress check select multi status date daterange duration tags url email phone location image file relation。select、multi、status 的設定是選項陣列，status 裡算完成的選項後面加「!」；relation 的設定是 {"to":"另一份資料的 id"}；要預設今天就用 {"default":"now"}。
home 的設定：stat {fn:"count|sum|avg|done",field}、chart {group:"欄位",chart:"bar|hbar|donut|line",unit:"week|month",fn,field}、list {field:"照哪個欄位排",n:5,due:要做的事由早到晚就 true,open:只看沒完成的就 true}、add {fields:["快速記一筆要填的，最多 4 個"]}。
資料 1～3 份，每份 3～9 個欄位；home 3～6 張。`;
/** 有模型就請它設計；沒有、或回來的東西不能用，就用裝置上的 */
export async function design(text, { signal, ai = aiReady('write') } = {}) {
  if (ai) { try { const j = await complete({ use: 'write', json: true, system: HOW, prompt: `想法：${text}`, signal }), p = clean({ ...j, by: 'ai' }); if (p.tables.length) return p; } catch (e) { if (e.name === 'AbortError' || signal?.aborted) throw e; return { ...byRules(text), miss: e.message }; } }
  return byRules(text);
}

// ── 檢查：模型寫的、別人給的檔案，都先過這裡 ──
export function clean(p) {
  if (!p || typeof p !== 'object') throw new Error('看不懂這份設計'); const ids = new Set(), tables = (Array.isArray(p.tables) ? p.tables : []).slice(0, 6).map((t, i) => {
    if(!t||typeof t!=='object'||Array.isArray(t))return null;
    const id = S(t?.id, 30) || 't' + i, seen = new Set(), main = S(t?.main, 16) || '名稱'; seen.add(main); if (ids.has(id)) return null; ids.add(id);
    const fields = (Array.isArray(t.fields) ? t.fields : []).slice(0, 24).map((f) => { const [n, type, x] = Array.isArray(f) ? f : [f?.name, f?.type, f?.options || f?.x], name = S(n, 16); if (!name || seen.has(name)) return null; seen.add(name); const k = TYPES.has(type) ? type : typeByName(name); return [name, k, ...(Array.isArray(x) ? [x.slice(0, 30).map((o) => S(o, 20)).filter(Boolean)] : x && typeof x === 'object' ? [pickOpts(x)] : [])]; }).filter(Boolean);
    const names = new Set([...seen]), ok = (n) => names.has(n), views = (Array.isArray(t.views) ? t.views : []).slice(0, 8).filter((v) => Array.isArray(v) && typeof v[0]==='string' && /^(table|list|board|gallery|masonry|calendar|timeline|gantt|matrix|map|tree|dashboard)$/.test(v[0])).map(([type, name, o = {}]) => [type, S(name, 12), Object.fromEntries(Object.entries(o || {}).map(([k, v]) => (['group', 'date', 'cover', 'at', 'x', 'y'].includes(k) ? (ok(v) ? [k, v] : null) : k === 'show' ? [k, [...new Set([].concat(v).filter(ok))]] : k === 'sort' ? [k, [].concat(v).filter((s) => ok([].concat(s)[0])).slice(0,24).map((s) => [Array.isArray(s)?s[0]:s,Array.isArray(s)&&s[1]==='desc'?'desc':'asc'])] : null)).filter(Boolean))]);
    return { id, title: S(t.title, 16) || '資料', icon: icon(t.icon, 'database'), main, fields, ...(views.length && { views }) };
  }).filter(Boolean);
  for (const t of tables) t.fields = t.fields.map(([n, k, x]) => (k === 'relation' ? (ids.has(x?.to) ? [n, k, x] : [n, 'text']) : x === undefined ? [n, k] : [n, k, x]));
  const home = (Array.isArray(p.home) ? p.home : []).slice(0, 12).map((c) => { const [type, of, o = {}] = Array.isArray(c) ? c : [c?.type, c?.of, c], t = tables.find((x) => x.id === of); if (!t || !o || typeof o!=='object' || !CARDS.includes(type)) return null; const ok = (n) => t.fields.some((f) => f[0] === n), q = { title: S(o.title, 14) }; if (type === 'add') return [type, of, { ...q, fields: [].concat(o.fields || []).filter(ok).slice(0, 5) }]; if (ok(o.group)) q.group = o.group; if (ok(o.field)) q.field = o.field; if (type === 'chart' && !q.group) return null; if (type === 'list' && !q.field) q.field = undefined; q.fn = typeof o.fn==='string' && /^(count|sum|avg|min|max|done|filled|latest|earliest)$/.test(o.fn) ? o.fn : 'count'; if (!q.field && !['count', 'done'].includes(q.fn)) q.fn = 'count'; if (type === 'chart') { q.chart = typeof o.chart==='string' && /^(hbar|bar|line|area|donut|treemap|funnel|radar)$/.test(o.chart) ? o.chart : 'bar'; q.unit = typeof o.unit==='string' && /^(day|week|month|year)$/.test(o.unit) ? o.unit : 'month'; } if (type === 'list') { q.n = Math.min(12, Math.max(3, Math.floor(Number(S(o.n,3))) || 5)); if (o.due) q.due = true; } if (o.open) q.open = true; return [type, of, q]; }).filter(Boolean);
  return { title: S(p.title, 16) || '我的應用', icon: icon(p.icon, 'wand-sparkles'), tint: TINTS.includes(p.tint) ? p.tint : 'cheese', desc: S(p.desc, 40), by: ['rules','ai','file'].includes(p.by)?p.by:'file', tables, home: home.length ? home : tables.slice(0, 2).flatMap((t) => [['add', t.id, { title: `加${t.title}`, fields: t.fields.slice(0, 3).map((f) => f[0]) }], ['stat', t.id, { title: t.title, fn: 'count' }], ['list', t.id, { title: '最近的', n: 5 }]]) };
}
const icon=(n,or)=>typeof n==='string'&&/^[a-z][a-z0-9-]{1,40}$/.test(n)?n:or;
function pickOpts(x){
  const o={};
  for(const [key,size] of Object.entries({to:30,format:64,formula:2048,result:24,currency:12})){
    if(typeof x[key]==='string')o[key]=x[key].slice(0,size);
  }
  if(typeof x.many==='boolean')o.many=x.many;
  if(Number.isFinite(x.max)&&x.max>0)o.max=Math.min(10000,x.max);
  if(typeof x.default==='boolean'||Number.isFinite(x.default))o.default=x.default;
  if(typeof x.default==='string')o.default=x.default.slice(0,128);
  return o;
}

// ── 做出來 ──
export const homeOf = (app, cid) => `#/genesis/${app}/${cid}`;
const cardOf = ([type, of, o], cid) => { const f = store.peek(cid).fields, by = (n) => f.find((x) => x.name === n)?.id; return { id: 'c' + shortId(), of: cid, type, w: type === 'stat' ? 's' : 'm', ...o, ...(o.field && { field: by(o.field) }), ...(o.group && { group: by(o.group) }), ...(o.fields && { fields: o.fields.map(by).filter(Boolean) }) }; };
const settle = (app, cid) => store.update(cid, { appId: app, home: homeOf(app, cid) });
export function build(p) {
  return store.tx(`做「${p.title}」`, () => {
    const app = store.create('capp', { toolMode:'manual', title: p.title, icon: p.icon, color: p.tint, note: p.desc || '', tables: [], cards: [] }), ids = createMany(p.tables.map((t) => ({ tint: p.tint, ...t }))), list = p.tables.map((t) => ids[t.id]); list.forEach((id) => settle(app.id, id));
    store.update(app.id, { tables: list, cards: p.home.map((c) => cardOf(c, ids[c[1]])) }); return app.id;
  });
}

// ── 做好之後 ──
export const cardsOf = (app) => { const on = new Set(tablesOf(app).map((c) => c.id)); return (app.cards || []).filter((c) => on.has(c.of)); };
/** 加一頁：design 是資料庫的設計，不給就是空白的 */
export function addTable(appId, d = { title: '新的一頁', icon: 'database', main: '名稱', fields: [['狀態', 'status'], ['日期', 'date']] }) {
  return store.tx(`加一頁「${d.title}」`, () => { const app = store.peek(appId), cid = createMany([{ tint: app.color, id: 'x', ...d }]).x; settle(appId, cid); store.update(appId, { tables: [...app.tables, cid] }); return cid; });
}
export function addFields(cid, list) { const c = store.peek(cid), had = new Set(c.fields.map((f) => f.name)), add = list.filter((f) => !had.has(f[0])).map((f) => fieldOf(f)); if (add.length) store.update(cid, { fields: [...c.fields, ...add], views: c.views.map((v) => (v.type === 'table' ? { ...v, show: [...v.show, ...add.map((f) => f.id)] } : v)) }, { label: `加欄位：${add.map((f) => f.name).join('、')}` }); return add; }
/** 丟掉應用。keep：資料留下來，變成一般的資料庫 */
export function drop(id, { keep = false } = {}) {
  const app = store.peek(id), l = (app.tables || []).filter((c) => store.has(c)), rows = store.all('record').filter((r) => l.includes(r.collectionId));
  store.tx(`丟掉「${titleOf(app)}」`, () => { if (keep) { l.forEach((c) => store.update(c, { appId: null, home: null })); rows.forEach((r) => store.update(r.id, { home: undefined })); store.remove([id]); } else store.remove([id, ...l, ...rows.map((r) => r.id)]); });
}
// 倒回設計圖：分享只有欄位和版面，一筆資料都不會帶
export function planOf(id) {
  const app = store.peek(id), l = tablesOf(app), key = new Map(l.map((c, i) => [c.id, 't' + (i + 1)]));
  const x = (f) => { if (f.options) return f.options.map((o) => o.name + (o.done ? '!' : '')); if (f.type === 'relation') return key.has(f.relation?.collectionId) ? { to: key.get(f.relation.collectionId), many: f.relation.many !== false } : undefined; const o = pickOpts(f); return Object.keys(o).length ? o : undefined; };
  const tables = l.map((c) => { const n = (i) => c.fields.find((f) => f.id === i)?.name; return { id: key.get(c.id), title: titleOf(c), icon: c.icon || 'database', main: n('title') || '名稱', fields: c.fields.filter((f) => f.id !== 'title' && f.type !== 'rollup').map((f) => { const y = x(f); return y === undefined ? [f.name, f.type] : [f.name, f.type, y]; }), views: (c.views || []).map((v) => [v.type, v.name, { ...Object.fromEntries(['group', 'date', 'cover', 'at', 'x', 'y'].filter((k) => v[k] && n(v[k])).map((k) => [k, n(v[k])])), show: (v.show || []).map(n).filter(Boolean), sort: (v.sort || []).map((s) => [n(s.field), s.dir]).filter((s) => s[0]) }]) }; });
  const home = cardsOf(app).map(({ id: _, of, type, w: __, field, group, fields, ...o }) => { const n = (i) => store.peek(of).fields.find((f) => f.id === i)?.name; return [type, key.get(of), { ...o, ...(field && { field: n(field) }), ...(group && { group: n(group) }), ...(fields && { fields: fields.map(n).filter(Boolean) }) }]; });
  return { title: titleOf(app), icon: app.icon, tint: app.color, desc: app.note || '', tables, home };
}
export const toFile = (id) => JSON.stringify({ app: 'chizu', type: 'app', version: 1, design: planOf(id) }, null, 2);
export function fromFile(text) { if(typeof text!=='string'||text.length>2000000)throw Error('請選擇 2 MB 以內的設計檔。'); let j; try { j = JSON.parse(text); } catch { throw new Error('這不是應用設計檔'); } if (j?.type !== 'app' || !j.design?.tables) throw new Error('這不是應用設計檔'); const p = clean({ ...j.design, by: 'file' }); if (!p.tables.length) throw new Error('這份設計是空的'); return p; }

// ── 再說一句，改一改：只會多東西，不會刪 ──
/** @returns {{ rename?, fields:[欄位設計], table?:設計, cid }|null} */
export function readChange(app, text, at) {
  const t = String(text || '').trim(), l = tablesOf(app); let m; const cid = (l.find((c) => t.includes(titleOf(c))) || l.find((c) => c.id === at) || l[0])?.id;
  if ((m = /^(?:把)?(?:名稱|名字|應用)?(?:改名(?:叫做?|成|為)?|改成|叫做|改叫)\s*[「"]?(.+?)[」"]?$/.exec(t))) return { rename: S(m[1], 16), fields: [], cid };
  if ((m = /^(?:請|幫我)?(?:再)?(?:加|新增|多)(?:一|個|一個)?(?:頁|分頁|份資料|資料表)\s*[：:]?\s*(.+)$/s.exec(t))) { const { subject, fields } = parseIdea('記錄' + m[1]), idea = byWords(m[1]); return { cid, fields: [], table: clean({ tables: [{ id: 'x', ...(idea && !fields.length ? { ...idea.tables[0], fields: idea.tables[0].fields.filter((f) => f[1] !== 'relation') } : { icon: 'database', main: '名稱', fields: fields.length ? fields : [['狀態', 'status'], ['日期', 'date']] }), title: subject || S(m[1], 12) }] }).tables[0] }; }
  if ((m = /^(?:請|幫我)?(?:(?:在|給).+?)?(?:再)?(?:加上?|新增|多|還要(?:有)?|也要(?:有|記)?|要(?:有|記)|記)(?:一個|個|幾個)?(?:欄位)?\s*[：:]?\s*(.+)$/s.exec(t))) { const f = splitFields(m[1].replace(/(?:的)?欄位$/, '')).map(fieldByName).filter((x) => x[0]); return f.length ? { cid, fields: f } : null; }
  return null;
}
export const applyChange = (appId, c) => store.tx('改應用', () => { if (c.rename) store.update(appId, { title: c.rename }); if (c.table) addTable(appId, c.table); if (c.fields?.length) addFields(c.cid, c.fields); });
export { IDEAS, shape, cardOf };

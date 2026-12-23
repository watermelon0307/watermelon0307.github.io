// 模板的格式：封面（名稱、說明、圖示、標籤、要填的空）加上內容（body，每一種不一樣）。
// 檔案、外掛、商店都用同一種。外面來的一律先整理過，只留認得的欄位；純函式，不碰使用者的資料。
//   檔案：{ "chizu":"template", "v":1, "templates":[{ title, desc, icon, type, tags, vars, body }], "files":{ "blob_…":"data:…" } }
export const TYPES = [
  { id: 'page', name: '頁面', icon: 'file-text', kind: 'note', tone: 'taro', hint: '筆記、清單、計畫' }, { id: 'database', name: '資料庫', icon: 'database', kind: 'collection', tone: 'sea', hint: '欄位和看法' },
  { id: 'space', name: '工作區', icon: 'layout-grid', kind: 'space', tone: 'matcha', hint: '側欄、首頁、外觀' }, { id: 'agent', name: 'AI 助手', icon: 'bot', kind: 'persona', tone: 'taro', hint: '個性和提示詞' },
  { id: 'flow', name: '自動化', icon: 'workflow', kind: 'flow', tone: 'cheese', hint: '一條流程' }, { id: 'home', name: '首頁', icon: 'layout-dashboard', kind: null, tone: 'cheese', hint: '小工具的排法' },
  { id: 'widget', name: '小工具', icon: 'layers', kind: null, tone: 'sea', hint: '一個設定好的小工具' }, { id: 'journal', name: '手帳', icon: 'notebook', kind: 'journal', tone: 'strawberry', hint: '紙、貼紙、版面' },
  { id: 'form', name: '表單', icon: 'clipboard-list', kind: 'form', tone: 'matcha', hint: '題目和樣子' }, { id: 'app', name: '微應用', icon: 'app-window', kind: 'app', tone: 'caramel', hint: '自己做的小 App' }
];
export const typeOf = (id) => TYPES.find((t) => t.id === id) || TYPES[0];
export const FORMAT = 'template', MAX_FILE = 12 << 20, MAX_LIST = 100;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), text = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u202a-\u202e]/g, '').trim().slice(0, n), arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const iconName = (v, or) => (/^[a-z][a-z0-9-]{0,40}$/.test(v || '') ? v : or), bad = (m) => { throw new Error(m); };
// 原型上的特別名稱不收，免得別人的檔案動到程式本身
const plain = (v, deep = 0) => (deep > 40 ? null : Array.isArray(v) ? v.map((x) => plain(x, deep + 1)) : isObj(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => !['__proto__', 'constructor', 'prototype'].includes(k)).map(([k, x]) => [k, plain(x, deep + 1)])) : v);

/** 每一種內容至少要有什麼。少了就用白話說 */
const BODY = {
  page: (b) => (arr(b.blocks, 3000).length || typeof b.markdown === 'string' ? { title: text(b.title, 200), noteType: text(b.noteType, 40) || undefined, tags: arr(b.tags, 30).map((t) => text(t, 40)).filter(Boolean), ...(Array.isArray(b.blocks) ? { blocks: b.blocks.slice(0, 3000).filter(isObj) } : { markdown: b.markdown.slice(0, 400000) }), ...(b.cover && { cover: b.cover }) } : bad('這份頁面模板沒有內容')),
  database: (b) => (Array.isArray(b.dump?.fields) ? { dump: { ...b.dump, chizu: 'database', records: arr(b.dump.records, 2000), views: arr(b.dump.views, 60) } } : Array.isArray(b.design?.fields) ? { design: { views: [], ...b.design }, rows: arr(b.rows, 2000).filter((r) => Array.isArray(r) && r[0]) } : bad('這份資料庫模板沒有欄位')),
  space: (b) => ({ title: text(b.title, 40) || '新的空間', color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#FFD66B', saved: isObj(b.saved) ? { look: isObj(b.saved.look) ? b.saved.look : {}, nav: isObj(b.saved.nav) ? b.saved.nav : {}, today: isObj(b.saved.today) ? b.saved.today : {}, first: /^#\//.test(b.saved.first) ? b.saved.first : null } : null }),
  agent: (b) => (isObj(b.file?.persona) ? { file: b.file } : bad('這份助手模板沒有設定')), flow: (b) => (Array.isArray(b.flow?.nodes) ? { flow: b.flow } : bad('這份自動化模板沒有步驟')),
  home: (b) => { const items = arr(b.items, 60).filter((i) => i && typeof i.id === 'string'); return items.length ? { name: text(b.name, 20) || '新的首頁', items: items.map((i) => ({ id: i.id.slice(0, 80), size: ['s', 'm', 'l'].includes(i.size) ? i.size : 'm', ...(isObj(i.cfg) && { cfg: i.cfg }) })) } : bad('這份首頁模板沒有小工具'); },
  widget: (b) => (typeof b.id === 'string' && b.id ? { id: b.id.slice(0, 80), size: ['s', 'm', 'l'].includes(b.size) ? b.size : 'm', ...(isObj(b.cfg) && { cfg: b.cfg }) } : bad('這份小工具模板沒有寫是哪一個小工具')),
  journal: (b) => (Array.isArray(b.elements) ? { title: text(b.title, 80), style: text(b.style, 30) || 'cream', paper: text(b.paper, 40) || 'ivory', layout: text(b.layout, 60), elements: b.elements.slice(0, 400).filter(isObj), tags: arr(b.tags, 30).map((t) => text(t, 40)) } : bad('這份手帳模板沒有內容')),
  form: (b) => (arr(b.questions, 300).length ? { title: text(b.title, 200), desc: text(b.desc, 2000), mode: b.mode === 'one' ? 'one' : 'page', questions: b.questions.slice(0, 300).filter(isObj), rules: arr(b.rules, 200).filter(isObj), thanks: isObj(b.thanks) ? b.thanks : { title: '', text: '' }, ...(isObj(b.look) && { look: b.look }), ...(b.sendText && { sendText: text(b.sendText, 30) }), ...(b.numbered && { numbered: true }) } : bad('這份表單模板沒有題目')),
  app: (b) => (isObj(b.spec) && Array.isArray(b.spec.pages) ? { spec: b.spec } : bad('這份微應用模板沒有頁面'))
};
const VARS = new Set(['text', 'longtext', 'date', 'number']);
export const cleanVars = (list) => { const seen = new Set(); return arr(list, 60).flatMap((v) => { const id = text(v?.id || v?.label, 24).replace(/[{}|]/g, ''); if (!id || seen.has(id)) return []; seen.add(id); return [{ id, label: text(v.label, 24) || id, type: VARS.has(v.type) ? v.type : 'text', default: text(v.default, 2000) }]; }); };
/** 整理一份模板；看不懂就丟錯，訊息可以直接給人看 */
export function cleanTemplate(raw) {
  if (!isObj(raw)) bad('這不是芝芝的模板'); const type = TYPES.find((t) => t.id === raw.type); if (!type) bad(`沒有「${text(raw.type, 30) || '沒寫'}」這種模板`); if (!isObj(raw.body)) bad('模板裡面沒有內容');
  return { title: text(raw.title ?? raw.name, 80) || '沒有名稱的模板', desc: text(raw.desc, 500), icon: iconName(raw.icon, type.icon), type: type.id, tags: arr(raw.tags, 20).map((t) => text(t, 30)).filter(Boolean), vars: cleanVars(raw.vars), body: plain(BODY[type.id](raw.body)) };
}
/** 外掛和商店帶來的一份 → 可以存成 kind:'template' 的欄位 */
export const fromOutside = async (raw) => ({ ...cleanTemplate(raw), files: {} });

// ---------- 要填的空 ----------
const HOLE = /\{\{\s*([^{}|]{1,24}?)\s*\}\}/g, pad = (n) => String(n).padStart(2, '0'), day = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
// 這幾個不用填，使用的當下自己算
export const AUTO = { 今天: () => day(), 明天: () => day(1), 今年: () => String(new Date().getFullYear()), 這個月: () => `${new Date().getMonth() + 1} 月` };
export const mapText = (v, fn) => (typeof v === 'string' ? fn(v) : Array.isArray(v) ? v.map((x) => mapText(x, fn)) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapText(x, fn)])) : v);
/** 把 {{名字}} 換成填好的字；沒填就用範例，沒宣告的原樣留著 */
export function fill(body, vars, values = {}) {
  const by = new Map(vars.map((v) => [v.id, String(values[v.id] ?? '').trim() || v.default || ''])); return mapText(body, (s) => (s.includes('{{') ? s.replace(HOLE, (all, k) => (by.has(k) ? by.get(k) : Object.prototype.hasOwnProperty.call(AUTO, k) ? AUTO[k]() : all)) : s));
}
/** 內容裡真的用到的空（說明書多寫的不用問） */
export function holesIn(body) { const out = new Set(); mapText(body, (s) => { for (const m of s.matchAll(HOLE)) out.add(m[1]); return s; }); return out; }

// ---------- 檔案 ----------
export function writeFile(list, files = {}) { return JSON.stringify({ chizu: FORMAT, v: 1, templates: list.map(({ title, desc, icon, type, tags, vars, body }) => ({ title, desc, icon, type, tags, vars, body })), ...(Object.keys(files).length && { files }) }, null, 1); }
/** 讀模板檔 → { list, files, skipped:[{ title, why }] } */
export function readFile(input) {
  if (input.length > MAX_FILE) bad('這個檔案太大了，模板最多 12 MB'); let j; try { j = JSON.parse(input.replace(/^\uFEFF/, '')); } catch { bad('讀不出這個檔案，它不是 JSON'); }
  if (j?.chizu !== FORMAT) throw Object.assign(new Error('這不是芝芝的模板檔'), { other: j?.chizu || j?.format || null }); const raw = Array.isArray(j.templates) ? j.templates.slice(0, MAX_LIST) : [j], list = [], skipped = [];
  for (const t of raw) { try { list.push(cleanTemplate(t)); } catch (e) { skipped.push({ title: text(t?.title, 60) || '沒有名稱', why: e.message }); } } if (!list.length) bad(skipped[0]?.why || '這個檔案裡沒有模板');
  const files = Object.fromEntries(Object.entries(isObj(j.files) ? j.files : {}).filter(([k, v]) => /^blob_\w+$/.test(k) && typeof v === 'string' && /^data:(?:image|audio|video|application|font)\//.test(v)).slice(0, 200)); return { list, files, skipped };
}

// 「描述你想管理什麼」→ 一份設計：{ name, icon, title, fields, views, template? }。
// 有模型時由模型出欄位（askDesign），沒有或失敗就用規則（designFrom）。這裡沒有介面也不寫資料，Node 可測。
import { TYPES, guessType, uniqueName } from '../../views/fields.mjs';
import { classify } from '../../text/classify.mjs';
import { TEMPLATES, templateById, designOf } from './templates.mjs';

const TITLE = /(姓名|名稱|名字|標題|書名|片名|品名|菜名|題目|店名|歌名|服務|公司|客戶|單字)$/, clean = (s) => s.replace(/[「」『』"“”]/g, '').trim();
const LEAD = /^(?:每個|每一個|每筆|各個|該|它的|他們的|他的|她的)?(?:的)?/, TAIL = /(?:等等|等資料|等資訊|等欄位|等|之類的?|的資料|資料|的欄位|欄位)$/;
/** 「能記錄角色姓名、生日、性格、立繪、世界觀及人物關係」→ 欄位名稱清單 */
export function fieldNames(text) {
  const m = /(?:記錄|紀錄|記下|記|追蹤|包含|包括|欄位(?:有|是|為)?|裡面有|要有|會有|需要|分成)\s*[：:]?\s*([^。！？\n]+)/.exec(text); if (!m) return [];
  const parts = m[1].split(/[、，,；;／/]/).flatMap((p, i, l) => (i === l.length - 1 || l.length === 1 ? p.split(/以及|還有|及其|及|和|跟|與/) : [p])); return [...new Set(parts.map((p) => clean(p).replace(LEAD, '').replace(TAIL, '').trim()).filter((p) => p && p.length <= 14 && !/^(我|你|就好|這些|什麼)/.test(p)))];
}
/** 「我要做一個 OC 管理器，…」→ OC 管理器 */
export function nameOf(text) {
  const said = /(?:資料庫|資料表|表格)[，,\s]*(?:叫做?|名為|名稱(?:是|叫)?|取名)\s*[：:]?\s*[「『]?([^，,。」』\n]{1,24})/.exec(text); if (said) return clean(said[1]).slice(0, 24);
  const first = text.split(/[，,。！!？?；;\n]/)[0].replace(/^(?:請|幫我|幫忙|麻煩|我們|我|想要|想|要|可以|需要)+/, ''), m = /(?:做|建立|建|新增|開|弄|設計)?(?:一個|個|一份|一張)?\s*(.+?)(?:的)?(資料庫|資料表|表格|管理器|管理系統|系統|清單|紀錄表|記錄表|追蹤表|紀錄|記錄|表)(?:來|，|,|。|$)/.exec(first + '，'), keep = { 管理器: 1, 清單: 1, 紀錄: 1, 記錄: 1 };
  if (m) return clean(m[1] + (keep[m[2]] ? (/[a-z0-9]$/i.test(m[1]) ? ' ' : '') + m[2] : '')).slice(0, 24); const n = /(?:管理|整理|記錄|紀錄|追蹤|收集|記)(?:一下)?(?:我的|我們的|我|家裡的|所有的?|所有)?\s*(.+)$/.exec(first); return clean(n ? n[1] : first).replace(/^(?:一個|一些|所有)/, '').slice(0, 24) || '新的資料庫';
}
const COMMON = { 優先: ['高', '中', '低'], 優先度: ['高', '中', '低'], 重要性: ['高', '中', '低'], 難度: ['簡單', '普通', '困難'], 性別: ['女', '男', '其他'], 季節: ['春', '夏', '秋', '冬'], 餐別: ['早餐', '午餐', '晚餐', '點心'] };
function guessField(name, { databases = [], self }) {
  const g = guessType(name), f = { name, type: g.type }; if (f.type === 'select') f.options = COMMON[name] ? [...COMMON[name]] : []; if (/生日/.test(name)) f.format = 'abs'; if (/(到期|截止|期限|deadline)/i.test(name) && f.type === 'date') f.due = true;
  if (f.type === 'relation') { const hit = databases.find((d) => d.name === name || (name.length > 1 && d.name.includes(name))); f.to = hit && hit.name !== self ? hit.id : /(關係|相關|朋友|家人|前置|相似)/.test(name) ? 'self' : 'new:' + name; }
  return f;
}
/** 哪一個範本最接近：先看關鍵字，再用文字相似度。 */
export function findTemplate(text) {
  const low = text.toLowerCase(), scored = TEMPLATES.map((t) => ({ t, n: t.words.filter((w) => low.includes(w.toLowerCase())).reduce((n, w) => n + w.length, 0) })).sort((a, b) => b.n - a.n); if (scored[0].n >= 2 && scored[0].n > (scored[1]?.n || 0)) return scored[0].t;
  const c = classify(text, (scored[0].n >= 2 ? scored.filter((s) => s.n === scored[0].n).map((s) => s.t) : TEMPLATES).map((t) => ({ id: t.id, name: t.name, samples: [t.desc, ...t.words] })))[0]; return scored[0].n >= 2 || c?.score > 0.42 ? templateById(c?.id) || scored[0].t : null;
}
const near = (a, b) => a === b || (a.length > 1 && b.length > 1 && (a.includes(b) || b.includes(a)));
/** 不用模型的版本。suggest 是同一類的人常加、但這句話沒提到的欄位。 */
export function designFrom(text, ctx = {}) {
  const names = fieldNames(text), tpl = findTemplate(text), base = tpl && designOf(tpl); if (names.length < 2) { if (base) return { ...base, name: nameFrom(text, base.name), how: 'template' }; const name = nameOf(text); return { name, icon: 'database', title: '名稱', how: 'blank', fields: [{ name: '狀態', type: 'status' }, { name: '日期', type: 'date' }, { name: '標籤', type: 'tags' }, { name: '備註', type: 'longtext' }], views: [{ type: 'table', name: '全部' }, { type: 'board', name: '看板', group: '狀態' }] }; }
  const name = nameOf(text), titled = names.find((n) => TITLE.test(n)) || (guessType(names[0]).type === 'text' ? names[0] : null), rest = names.filter((n) => n !== titled), fields = rest.map((n) => { const same = base?.fields.find((f) => near(f.name, n) && f.type !== 'formula'); return same ? { ...same, name: n } : guessField(n, { ...ctx, self: name }); });
  return { name, icon: base?.icon || 'database', title: titled || '名稱', how: 'fields', fields, views: viewsFor(fields), suggest: (base?.fields || []).filter((f) => f.type !== 'formula' && !fields.some((x) => near(x.name, f.name))).slice(0, 6) };
}
const nameFrom = (text, fallback) => { const n = nameOf(text); return n.length >= 2 && n.length <= 12 && !/(我|想|什麼|怎麼|東西)/.test(n) ? n : fallback; };
/** 照有哪些欄位挑視圖：有圖先看圖，有狀態就有看板，有日期就有日曆 */
export function viewsFor(fields) {
  const by = (...t) => fields.find((f) => t.includes(f.type)), pic = by('image'), st = by('status') || by('select'), date = fields.find((f) => f.type === 'date' && !/生日/.test(f.name)) || by('daterange'), out = [{ type: 'table', name: '全部' }];
  if (st) out.push({ type: 'board', name: '看板', group: st.name }); if (pic) out.push({ type: 'gallery', name: '圖庫', cover: pic.name }); if (date) out.push({ type: 'calendar', name: '日曆', date: date.name }); return out;
}

// ---------- 交給模型 ----------
const ICONS = 'database book-open film cooking-pot credit-card briefcase handshake plane gift package graduation-cap megaphone languages dumbbell sprout bug map-pin game-controller drama heart star users calendar paw-print shirt music camera receipt pill house car'.split(' ');
const AI_TYPES = Object.keys(TYPES).filter((t) => !['json', 'updated'].includes(t));
export const designPrompt = (text, databases = []) => ({
  system: '你幫使用者設計個人資料庫的欄位。用繁體中文（台灣），名稱短而白話。只放他會真的填的欄位，5 到 12 個。使用者點名的欄位一定都要有，順序照他說的。',
  prompt: `想管理的東西：${text}\n\n輸出 JSON：{"name":"資料庫名稱","icon":"圖示","title":"標題欄叫什麼（例如 書名）","fields":[{"name":"","type":"","options":["選項"],"done":["算完成的選項"],"unit":"單位","formula":"公式","to":"關聯到哪裡"}],"views":[{"type":"table|board|gallery|list|calendar","name":"","group":"欄位名","cover":"圖片欄位名","date":"日期欄位名"}]}\nicon 只能用：${ICONS.join(' ')}\ntype 只能用：${AI_TYPES.map((t) => `${t}（${TYPES[t].name}）`).join(' ')}\nstatus、select、multi 要給 options。formula 用 {欄位名} 當變數，例如 {單價} * {數量}。relation 的 to 用 self（連到同一個資料庫）、person、task、note、project${databases.length ? '、現有資料庫的名稱（' + databases.map((d) => d.name).slice(0, 30).join('、') + '）' : ''}，或 new:名稱（一起建一個新的）。標題欄不要放進 fields。`
});
/** 模型回的東西不一定照規定：型別不對改猜的，名稱重複加編號，太多就截掉。 */
export function cleanDesign(raw, { databases = [], text = '' } = {}) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.fields)) throw new Error('設計的格式不對'); const taken = [], title = String(raw.title || '名稱').slice(0, 20), name = String(raw.name || nameOf(text)).slice(0, 40);
  const fields = raw.fields.filter((f) => f && f.name && String(f.name).trim() !== title).slice(0, 24).map((f) => {
    const n = uniqueName(String(f.name).trim().slice(0, 30), taken), type = TYPES[f.type] ? f.type : guessType(n).type, out = { name: n, type }; taken.push(n); if (['select', 'status', 'multi'].includes(type) && Array.isArray(f.options)) { const done = [].concat(f.done || []); out.options = [...new Set(f.options.map((o) => String(o?.name ?? o).trim()).filter(Boolean))].slice(0, 20).map((o) => o + (type === 'status' && done.includes(o) ? '*' : '')); }
    if (f.unit && type === 'number') out.unit = String(f.unit).slice(0, 12); if (type === 'formula') out.formula = String(f.formula || ''); if (type === 'relation') { const to = String(f.to || ''), hit = databases.find((d) => d.name === to); out.to = to === 'self' || to === name ? 'self' : ['person', 'task', 'note', 'project', 'event'].includes(to) ? 'kind:' + to : hit ? hit.id : 'new:' + (to.replace(/^new:/, '') || n); } if (type === 'date' && /(到期|截止|期限)/.test(n)) out.due = true; return out;
  });
  const has = (n) => fields.some((f) => f.name === n), views = (Array.isArray(raw.views) ? raw.views : []).filter((v) => ['table', 'board', 'gallery', 'list', 'calendar'].includes(v?.type) && (v.type !== 'board' || has(v.group)) && (v.type !== 'calendar' || has(v.date))).slice(0, 4).map((v) => ({ type: v.type, name: String(v.name || '').slice(0, 20) || undefined, group: has(v.group) ? v.group : undefined, cover: has(v.cover) ? v.cover : undefined, date: has(v.date) ? v.date : undefined }));
  return { name, icon: ICONS.includes(raw.icon) ? raw.icon : 'database', title, fields, views: views.length ? views : viewsFor(fields), how: 'ai' };
}

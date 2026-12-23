// 寫模板用的小工具：一行一個步驟、常用的觸發與變數。模板本身只寫「做什麼」，補齊欄位、排版都在這裡。
import { blankFlow, layout } from '../model.mjs';
import { nodeType, defaultsOf } from '../registry.mjs';
import { modelFor } from '../gen/explain.mjs';

export const DAY = '{{current_date | date:"M月D日"}}';
export const BASED = '只根據下面的資料寫，沒有的段落就不要寫，不要自己補內容。';
// 這一步失敗不影響其他步驟：例如查不到天氣，簡報還是要寫
export const soft = { onError: { mode: 'skip', retries: 1 } };

/** 一個步驟。after 是接在誰後面：'calendar'、['a','b']、'check:true' */
export function n(id, type, name, params = {}, after = [], more = {}) {
  const def = nodeType(type); return { id, type, name, params: { ...(def ? defaultsOf(def) : {}), ...params }, dependsOn: [].concat(after), parent: null, ...more, onError: { retries: def?.level === 'external' ? 1 : 0, ...more.onError } };
}
export const daily = (time) => ({ type: 'repeat', every: 'day', time });
export const weekly = (day, time) => ({ type: 'repeat', every: 'week', days: [].concat(day).map(Number), time });
export const monthly = (day, time) => ({ type: 'repeat', every: 'month', monthDay: Number(day), time });
export const iff = (left, op, right, more = []) => ({ conditions: { op: 'and', rules: [{ left, op, ...(right !== undefined && { right }) }, ...more] } });
/** 請 AI 寫；沒有模型時節點會用內建的規則排版，流程照樣跑完 */
export const write = (prompt, input) => ({ prompt: `${prompt}\n${BASED}`, input });
export const part = (label, text) => `【${label}】\n${text}`;
export const parts = (...list) => list.filter(Boolean).join('\n\n');
export const save = (title, content, v = {}, more = {}) => ({ title, content, ...(v.folder && { folderId: v.folder }), ...more });
export const openNote = (id = 'note') => `#/notes/{{${id}.noteId}}`;
export const tell = (title, body, open = '', channel = 'app') => ({ title, body, channel, open });

// ---------- 套用前要填的空 ----------
export const WEEK = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'].map((label, i) => ({ v: String(i + 1), label }));
export const V = {
  time: (def, label = '幾點執行') => ({ id: 'time', label, type: 'time', default: def, required: true }),
  day: (def) => ({ id: 'day', label: '星期幾', type: 'select', default: String(def), options: WEEK }),
  place: () => ({ id: 'place', label: '哪裡的天氣', type: 'place', required: true, placeholder: '例如 台北' }),
  folder: () => ({ id: 'folder', label: '存到哪個資料夾', type: 'folder', hint: '不選就放在最外層。' }),
  project: (label = '哪個專案', hint = '不選就看全部。', required = false) => ({ id: 'project', label, type: 'project', required, hint }),
  link: (service, label) => ({ id: 'link', label, type: 'connection', service, required: true }),
  repo: () => ({ id: 'repo', label: '哪個 GitHub 專案', type: 'text', required: true, placeholder: '擁有者/專案', hint: '例如 octocat/hello-world' }),
  tag: (def, label = '哪個標籤的筆記') => ({ id: 'tag', label, type: 'text', default: def, required: true }),
  number: (id, label, def, more = {}) => ({ id, label, type: 'number', default: def, min: 1, max: 500, ...more }),
  // 備份位置和節點用同一份選單：這台裝置、電腦資料夾、已經連好的雲端
  target: (label = '備份到哪裡') => ({ id: 'target', label, type: 'select', required: true, options: (p) => { const f = nodeType('backup.run')?.fields.find((x) => x.id === 'target')?.options; return typeof f === 'function' ? f(p || {}) : f || []; }, hint: '雲端和 NAS 要先在「應用連接」連好，這裡才選得到。' })
};

const blank = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
/** 沒填的用預設值 */
export const filled = (vars, given = {}) => Object.fromEntries((vars || []).map((f) => [f.id, blank(given[f.id]) ? f.default ?? '' : given[f.id]]));

const GROUP_TAG = { life: '生活管理', notes: '知識管理', study: '學習計畫', media: '影音創作', dev: '開發', sync: '資料同步' };
/**
 * 一個模板。title 是名字（早安芝芝）、sub 是一句做什麼、about 是要先知道的事（限制、替代作法）。
 * steps(v) 回傳 { trigger, nodes, mode?, limits? }；mode 不寫時：只在芝芝裡新增東西就完全自動，會改資料或送到外面就先確認。
 */
export function template({ id, no = null, title, sub, desc, about = '', group, icon, official = false, vars = [], steps }) {
  const make = (given = {}) => {
    const { trigger, nodes, mode = 'auto', limits } = steps(filled(vars, given));
    return layout(blankFlow({ title, desc: sub, icon, tags: [GROUP_TAG[group]], trigger, nodes, executionMode: mode, templateId: id, ...(limits && { limits }) }));
  };
  return { id, no, name: title, title, sub, desc, about, group, icon, official, vars, make, get needs() { return (this._needs ||= needsOf(make(), vars)); } };
}
const SERVICE = { github: 'GitHub', gcal: 'Google 日曆', caldav: 'CalDAV', memos: 'Memos', flomo: 'flomo', obsidian: 'Obsidian', webdav: 'WebDAV', gmail: 'Gmail', calendar: '線上日曆' };
/** 這條流程需要什麼：連線、AI、要先有的資料。權限另外由流程本身算，不在這裡重複 */
export function needsOf(flow, vars = []) {
  const out = [], add = (kind, id, label) => { if (!out.some((x) => x.kind === kind && x.id === id)) out.push({ kind, id, label }); };
  for (const f of vars) if (f.type === 'connection') add('conn', f.service, SERVICE[f.service] || f.label);
  for (const x of [flow.trigger, ...flow.nodes]) { const s = /^service\.([^.]+)/.exec(x.type)?.[1]; if (s) add('conn', s, SERVICE[s] || s); }
  if (flow.trigger.type === 'github') add('conn', 'github', 'GitHub'); if (flow.trigger.type === 'mail') add('conn', 'gmail', '信箱');
  const must = new Set(flow.nodes.map(modelFor)); for (const [k, label] of [['speech', '語音轉文字的模型'], ['vision', '看得懂圖片的模型'], ['write', '會讀寫文字的 AI 模型']]) if (must.has(k)) add('ai', k, label);
  if (!out.some((x) => x.kind === 'ai') && flow.nodes.some((x) => x.type.startsWith('ai.'))) add('ai', 'text', '有 AI 會寫得更好，沒有也能跑');
  for (const f of vars) if (f.required && ['collection', 'project', 'object', 'file'].includes(f.type)) add('data', f.type, f.need || f.label);
  return out;
}

// 把流程裡的值說成人話：節點卡的摘要、變數標籤、欄位內容都從這裡來，全站只有一種說法。
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { fmtRelDay, dateOf, timeOf, hasTime } from '../../../core/time.mjs';
import { nodeType, triggerType, groupOf, resolveFields, describeTrigger, describeConditions, isEmpty, split, nameOf } from '../../../flow/index.mjs';

const clip = (s, n) => { const t = [...String(s).replace(/\s+/g, ' ').trim()]; return t.length > n ? t.slice(0, n - 1).join('') + '…' : t.join(''); };

// ---------- 變數 ----------
const PIPES = {
  list: '列成清單', count: '數量', first: '第一個', last: '最後一個', join: '串成一行', date: '日期', time: '時間', json: 'JSON', limit: (a) => `前 ${a || 10} 個`, default: (a) => `沒有時用「${a.replace(/^["']|["']$/g, '')}」`,
  text: '文字', number: '數字', upper: '大寫', lower: '小寫', trim: '去掉空白', sum: '加總', sort: '排序', unique: '去掉重複', reverse: '倒過來'
};
// 「變數 | 處理」拆開；引號裡的直線和「||」不算
export function cutPipes(expr) {
  const out = []; let q = '', from = 0;
  for (let i = 0; i < expr.length; i++) { const c = expr[i]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '|') { if (expr[i + 1] === '|') { i++; continue; } out.push(expr.slice(from, i)); from = i + 1; } }
  out.push(expr.slice(from)); return { body: out[0].trim(), pipes: out.slice(1).map((s) => s.trim()).filter(Boolean) };
}
const pipeText = (p) => { const i = p.indexOf(':'), name = (i < 0 ? p : p.slice(0, i)).trim(), arg = i < 0 ? '' : p.slice(i + 1).trim(), t = PIPES[name]; return typeof t === 'function' ? t(arg) : t || name; };
const PATH = /^[A-Za-z_]\w*(?:\s*(?:\.\s*[\p{L}\p{N}_$-]+|\[[^\]]*\]))*$/u;
const SHARED = ['current_date', 'current_time', 'user_timezone', 'workspace_id', 'execution_id', 'user', 'env'];
const SHARED_NAMES = { current_date: '今天的日期', current_time: '現在的時間', user_timezone: '時區', workspace_id: '工作區', execution_id: '這次執行的編號', 'user.preferred_language': '慣用語言', 'user.notification_channel': '通知方式', 'user.quiet_hours': '安靜時段', 'user.max_execution_cost': '單次費用上限' };
/** 一個 {{…}} 裡面的東西 → { from:{ id, name, tone, icon }, label, pipes:[說明], path, missing } */
export function varInfo(flow, expr) {
  const src = String(expr).trim(), { body, pipes } = cutPipes(src), base = { expr: src, path: body, pipes: pipes.map(pipeText), missing: false };
  if (/^secret:/.test(body)) return { ...base, secret: true, from: { id: 'secret', name: '機密', tone: 'cocoa', icon: 'key-round' }, label: body.slice(7) || '還沒選' };
  if (!PATH.test(body)) return { ...base, formula: true, from: { id: 'calc', name: '算式', tone: 'gray', icon: 'square-function' }, label: clip(body, 28) };
  const root = /^\w+/.exec(body)[0], node = flow?.nodes?.find((n) => n.id === root);
  const from = root === 'trigger' ? { id: 'trigger', name: triggerType(flow?.trigger?.type)?.name || '觸發器', tone: 'cheese', icon: triggerType(flow?.trigger?.type)?.icon || 'zap' }
    : root === 'vars' ? { id: 'vars', name: '變數', tone: 'gray', icon: 'variable' } : root === 'item' || root === 'index' ? { id: 'item', name: '迴圈', tone: 'strawberry', icon: 'repeat' }
      : SHARED.includes(root) ? { id: 'global', name: '共用', tone: 'gray', icon: 'globe' } : node ? { id: node.id, name: node.name, tone: groupOf(node.type).tone, icon: nodeType(node.type)?.icon || 'puzzle' } : null;
  const key = body.replace(/\s+/g, '');
  if (!from || (root === 'vars' && !flow?.variables?.some((v) => 'vars.' + v.name === key))) return { ...base, missing: true, from: from || { id: root, name: '找不到', tone: 'red', icon: 'circle-alert' }, label: body };
  let label = SHARED_NAMES[key]; if (!label) { try { label = nameOf(body, flow); } catch { label = body; } }
  return { ...base, from, label };
}
/** 有來源的完整說法：「讀取今日行程 › 行程清單」 */
export const varText = (v) => (v.secret || v.formula || v.missing ? `${v.from.name} › ${v.label}` : v.from.id === 'item' || v.label === v.from.name ? v.label : `${v.from.name} › ${v.label}`) + (v.pipes.length ? `（${v.pipes.join('、')}）` : '');
/** 一段含有 {{…}} 的文字 → 沒有大括號的白話。short 只留變數自己的名稱 */
export function plain(flow, text, { short = true, max = 200 } = {}) {
  if (typeof text !== 'string') return text === null || text === undefined ? '' : String(text);
  if (!text.includes('{{')) return clip(text, max);
  return clip(split(text).map((p) => { if (p.expr === undefined) return p.text; const v = varInfo(flow, p.expr); return short ? v.label : varText(v); }).join(''), max);
}

// ---------- 欄位的值 ----------
const optionText = (f, v) => { const l = typeof f.options === 'function' ? f.options({}) : f.options || []; return l.find((o) => o.v === v)?.label ?? String(v); };
const dayText = (v) => { try { return hasTime(v) ? `${fmtRelDay(dateOf(v))} ${timeOf(v)}` : fmtRelDay(v); } catch { return String(v); } };
const minutesText = (n) => (n % 1440 === 0 && n ? `${n / 1440} 天` : n >= 60 ? `${Math.floor(n / 60)} 小時${n % 60 ? ` ${n % 60} 分` : ''}` : `${n} 分鐘`);
const THINGS = ['object', 'collection', 'folder', 'project', 'file', 'flow'];
/** 一個欄位現在的值 → 短句；沒有填就回空字串。field 要先經過 resolveFields */
export function valueText(flow, f, v, max = 40) {
  if (isEmpty(v) || v === false) return '';
  if (typeof v === 'string' && v.includes('{{')) return plain(flow, v, { max });
  switch (f.type) {
    case 'select': return clip(optionText(f, v), max);
    case 'multi': return clip([].concat(v).map((x) => optionText(f, x)).join('、'), max);
    case 'toggle': return f.label;
    case 'number': return `${f.label} ${v}`;
    case 'duration': return minutesText(+v || 0);
    case 'date': case 'datetime': return dayText(v);
    case 'conditions': return clip(describeConditions(v, flow), max);
    case 'tags': return clip([].concat(v).join('、'), max);
    case 'map': return clip(Object.keys(v).join('、'), max);
    case 'model': return v === 'auto' ? '智能路由' : clip(typeof v === 'object' ? v.name || v.id || '' : v, max);
    case 'json': return typeof v === 'string' ? clip(v, max) : 'JSON';
    case 'code': return '自訂程式';
    case 'secret': return `機密 ${v}`;
    case 'connection': case 'persona': case 'module': case 'tools': case 'place': return typeof v === 'object' && !Array.isArray(v) ? clip(v.name || v.label || '', max) : '';
    default: if (THINGS.includes(f.type)) { const o = typeof v === 'string' ? store.get(v) : null; return o ? clip(titleOf(o), max) : ''; } return typeof v === 'object' ? clip(JSON.stringify(v), max) : clip(v, max);
  }
}

// ---------- 節點的摘要 ----------
const LOOP = (flow, n) => { const l = plain(flow, n.params.list, { max: 16 }); return l ? `每一筆「${l}」` : ''; };
const SPECIAL = {
  'logic.if': (flow, n) => (n.params.conditions?.rules?.length ? describeConditions(n.params.conditions, flow) : ''),
  'logic.foreach': LOOP,
  'logic.loop': (flow, n) => (n.params.conditions?.rules?.length ? `直到${describeConditions(n.params.conditions, flow)}` : ''),
  'logic.merge': (flow, n) => (n.params.mode === 'any' ? '有一條到了就繼續' : '每一條都到齊才繼續')
};
const isAI = (d) => d.group === 'ai' && d.fields.some((f) => f.id === 'maxCost' || f.id === 'format');
const aiText = (flow, d, n) => { const by = (id) => resolveFields(d, n.params).find((f) => f.id === id), v = (id) => n.params[id] ?? by(id)?.default, cost = v('maxCost'); return [by('format') && valueText(flow, by('format'), v('format')), by('length') && valueText(flow, by('length'), v('length')), cost > 0 && `最多 ${cost} 虹幣`].filter(Boolean).join('・'); };
function autoText(flow, d, n) {
  const out = [];
  for (const f of resolveFields(d, n.params)) { if (f.advanced || out.length > 1) continue; const t = valueText(flow, f, n.params[f.id] ?? f.default, 28); if (t) out.push(t); }
  return out.join('・');
}
/** 節點卡第二行。node 是節點，或 'trigger' */
export function summaryOf(flow, node) {
  if (node === 'trigger') { try { return describeTrigger(flow.trigger); } catch { return '還沒設定完'; } }
  const d = nodeType(node.type); if (!d) return '這台沒有這個功能';
  try { return d.summary?.(node.params, { flow, node }) || SPECIAL[node.type]?.(flow, node) || (isAI(d) && aiText(flow, d, node)) || autoText(flow, d, node) || d.desc || groupOf(node.type).name; } catch { return d.desc || ''; }
}
/** 節點的基本資料：名稱、圖示、色調、摘要。觸發器與節點同一種格式 */
export function nodeInfo(flow, node) {
  if (node === 'trigger' || node === flow.trigger) { const d = triggerType(flow.trigger.type); return { id: 'trigger', def: d, name: flow.trigger.name || d?.name || '觸發器', icon: d?.icon || 'zap', tone: 'cheese', group: '觸發器', sum: summaryOf(flow, 'trigger') }; }
  const d = nodeType(node.type), g = groupOf(node.type); return { id: node.id, def: d, name: node.name || d?.name || node.type, icon: node.icon || d?.icon || 'puzzle', tone: d ? g.tone : 'gray', group: g.name, sum: summaryOf(flow, node) };
}

// 常見欄位的中文名稱：條件裡寫「標題 包含 會議」，不要寫 title
const FIELD = { title: '標題', name: '名稱', text: '文字', content: '內容', body: '內容', due: '期限', dueAt: '期限', startAt: '開始', endAt: '結束', start: '開始', end: '結束', date: '日期', status: '狀態', done: '做完了', priority: '優先程度', tags: '標籤', projectId: '專案', folderId: '資料夾', createdAt: '建立時間', updatedAt: '修改時間', count: '數量', amount: '金額', link: '連結', url: '網址', author: '作者', location: '地點', type: '種類', size: '大小', kind: '種類', summary: '摘要', from: '寄件人', to: '收件人', subject: '主旨' };
export const fieldName = (key) => FIELD[key] || key;
/** 說明與範例文字裡不要露出 {{…}}：說明整句拿掉，範例拿掉那一項 */
export const cleanHint = (t) => (typeof t === 'string' && t.includes('{{') ? (t.match(/[^。]+。?/g) || []).filter((x) => !x.includes('{{')).join('') : t);
export const cleanSample = (t) => (typeof t !== 'string' || !t.includes('{{') ? t : t.includes('、') ? t.split('、').filter((x) => !x.includes('{{')).join('、') : t.replace(/\{\{[^}]*\}\}/g, '…'));

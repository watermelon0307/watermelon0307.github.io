// 節點與觸發器的登錄處。引擎、編輯器、生成器、模板看到的是同一份。
// 純資料，不碰畫面；Node 也能跑（測試用）。芝芝的工具（core/registry.mjs）用 linkTools() 接進來，每個工具自動就是一個節點。
export const GROUPS = [
  { id: 'trigger', name: '觸發器', tone: 'cheese', icon: 'zap', desc: '什麼時候開始' },
  { id: 'data', name: '資料', tone: 'sea', icon: 'database', desc: '讀取、篩選、整理' },
  { id: 'ai', name: '芝芝 AI', tone: 'taro', icon: 'sparkles', desc: '摘要、分類、寫作' },
  { id: 'action', name: '動作', tone: 'matcha', icon: 'circle-play', desc: '建立、通知、備份' },
  { id: 'logic', name: '條件與流程', tone: 'strawberry', icon: 'split', desc: '分支、迴圈、等待' },
  { id: 'approval', name: '請你確認', tone: 'cocoa', icon: 'shield-check', desc: '先問過你再繼續' },
  { id: 'error', name: '錯誤處理', tone: 'red', icon: 'triangle-alert', desc: '出錯時怎麼辦' },
  { id: 'code', name: '自訂程式', tone: 'gray', icon: 'code-xml', desc: '自己寫的步驟' }
];
const nodes = new Map(), triggers = new Map();
let tools = null;                                                                  // { list(), get(name) }，由 linkTools 接上

// 欄位、輸出的格式見 FLOW.md 第 4 節
export function defineNode(d) {
  if (!GROUPS.some((g) => g.id === d.group) || d.group === 'trigger') throw new Error(`節點 ${d.type} 的分組不對：${d.group}`);
  nodes.set(d.type, { icon: groupInfo(d.group).icon, desc: '', keywords: '', fields: [], outputs: [], level: 'read', ...d }); return d;
}
export function defineTrigger(d) { triggers.set(d.type, { icon: 'zap', desc: '', keywords: '', group: 'trigger', fields: [], outputs: [], ...d }); return d; }
export function dropNode(type) { nodes.delete(type); }
export const linkTools = (t) => { tools = t; };

const groupInfo = (id) => GROUPS.find((g) => g.id === id) || GROUPS[1];
export const triggerType = (type) => triggers.get(type) || null;
export const triggerList = () => [...triggers.values()];
export function nodeType(type) {
  if (nodes.has(type)) return nodes.get(type);
  if (String(type).startsWith('tool.')) { const t = tools?.get(type.slice(5)); return t ? fromTool(t) : null; }
  return null;
}
export const nodeList = ({ withTools = true } = {}) => [...nodes.values(), ...(withTools && tools ? tools.list().filter((t) => !t.quiet && !t.mcp).map(fromTool) : [])];
/** 對外送出、不能自己重做一次的動作。節點沒寫 once 的，看它屬於哪一級 */
export function isOnce(def, params) {
  const once = typeof def?.once === 'function' ? def.once(params || {}) : def?.once;
  return once === undefined || once === null ? ['external', 'share'].includes(def?.level) : !!once;
}
export const groupOf = (type) => groupInfo(triggers.has(type) || type === 'trigger' ? 'trigger' : nodeType(type)?.group);

// 這個節點現在有哪些輸出口。沒寫就是一個 out；error 是每個節點都有的隱藏出口
export function portsOf(node) { const d = nodeType(node.type), p = typeof d?.ports === 'function' ? d.ports(node.params || {}) : d?.ports; return p?.length ? p : [{ id: 'out', label: '' }]; }
// 只寫節點代號（out）就是第一個輸出口：'approval' 等於 'approval:approved'
export const realPort = (node, port = 'out') => { const l = portsOf(node); return port === 'error' || l.some((p) => p.id === port) ? port : port === 'out' ? l[0].id : null; };
export const hasPort = (node, port) => realPort(node, port) !== null;
// 依目前的值決定要顯示哪些欄位，並把 options 算好
export function resolveFields(def, params = {}) { return (def?.fields || []).filter((f) => !f.when || f.when(params)).map((f) => ({ ...f, options: typeof f.options === 'function' ? f.options(params) : f.options })); }
export const defaultsOf = (def) => Object.fromEntries((def?.fields || []).filter((f) => f.default !== undefined).map((f) => [f.id, structuredClone(f.default)]));

// 芝芝的工具 → 節點
const cache = new WeakMap();
const PERM_GROUP = { read: 'data', external: 'action' };
function fromTool(t) {
  if (cache.has(t)) return cache.get(t);
  const props = t.params?.properties || {}, need = t.params?.required || [];
  const d = {
    type: 'tool.' + t.name, name: t.title, desc: t.desc, icon: t.icon || 'wrench', group: PERM_GROUP[t.perm] || 'action', keywords: `${t.name} ${t.keywords || ''}`, tool: t.name, module: t.module, perm: 'tool.' + t.name, level: t.perm, once: t.perm === 'external' || !!t.always,
    fields: Object.entries(props).map(([id, p]) => fieldFrom(id, p, need.includes(id))),
    outputs: [{ id: 'data', name: '結果', type: 'json' }, { id: 'message', name: '結果說明', type: 'text' }, { id: 'ids', name: '動到的東西', type: 'list' }],
    run: async (ctx) => { const r = await ctx.tool(t.name, ctx.params); return { data: r.data ?? null, message: r.message || '', ids: r.ids || [], $undo: r.undoId }; },
    ...(t.preview && { preview: (ctx) => t.preview(ctx.params, {}) })                // 試跑和核准時，看得到會改哪幾項
  };
  cache.set(t, d); return d;
}
// JSON Schema → 屬性面板的欄位（MCP 工具也用這個）
export function fieldFrom(id, p = {}, required = false) {
  const type = Array.isArray(p.type) ? p.type.find((x) => x !== 'null') : p.type, base = { id, label: p.title || p.description?.split(/[，。；,.;（(]/)[0].slice(0, 14) || id, hint: p.description, required, vars: true, default: p.default };
  if (p.enum) return { ...base, type: 'select', options: p.enum.map((v) => ({ v, label: String(v) })) };
  if (type === 'boolean') return { ...base, type: 'toggle' };
  if (type === 'number' || type === 'integer') return { ...base, type: 'number' };
  if (type === 'array') return { ...base, type: p.items?.type === 'string' && !p.items.enum ? 'tags' : 'json' };
  if (type === 'object') return { ...base, type: 'json' };
  if (p.format === 'date') return { ...base, type: 'date' };
  if (p.format === 'date-time') return { ...base, type: 'datetime' };
  return { ...base, type: /內容|內文|說明|prompt|content|body|text|markdown/i.test(id + (p.description || '')) ? 'longtext' : 'text' };
}

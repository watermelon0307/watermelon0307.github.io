// 流程的資料模型：全部是純函式，回傳新的流程，不改傳進來的那一份。
// 連線就是節點的 dependsOn：'calendar' 接主要輸出，'if1:true' 接指定的輸出口；沒有 dependsOn 的節點直接接在觸發器後面。
import { nodeType, triggerType, portsOf, hasPort, realPort, defaultsOf, groupOf } from './registry.mjs';

export const MODES = [
  { id: 'auto', name: '完全自動', icon: 'zap', desc: '在你允許過的範圍內直接執行' },
  { id: 'approval', name: '確認後執行', icon: 'shield-check', desc: '先給你看會做什麼，按了才動手' },
  { id: 'draft', name: '只產生草稿', icon: 'file-pen', desc: '不改正式資料，只把結果留給你看' },
  { id: 'manual', name: '手動觸發', icon: 'pointer', desc: '需要的時候才按' }
];
// 規格第 09 節的十四種狀態。end＝已經結束
export const STATES = [
  { id: 'draft', name: '草稿', en: 'Draft', tone: 'gray', icon: 'file-pen', desc: '還沒啟用' },
  { id: 'scheduled', name: '已排程', en: 'Scheduled', tone: 'cheese', icon: 'calendar-clock', desc: '等時間到或事情發生' },
  { id: 'queued', name: '排隊中', en: 'Queued', tone: 'gray', icon: 'list-ordered', desc: '前面還有別的在跑' },
  { id: 'running', name: '執行中', en: 'Running', tone: 'sea', icon: 'loader', desc: '正在執行' },
  { id: 'waiting', name: '等待中', en: 'Waiting', tone: 'cheese', icon: 'hourglass', desc: '等時間或外部事件' },
  { id: 'approval', name: '等你確認', en: 'Approval', tone: 'cocoa', icon: 'shield-check', desc: '看過之後才會繼續' },
  { id: 'paused', name: '已暫停', en: 'Paused', tone: 'gray', icon: 'pause', desc: '你按了暫停' },
  { id: 'retrying', name: '重試中', en: 'Retrying', tone: 'caramel', icon: 'rotate-cw', desc: '正在重做失敗的步驟' },
  { id: 'completed', name: '成功', en: 'Completed', tone: 'ok', icon: 'circle-check', desc: '全部完成', end: true },
  { id: 'partial', name: '部分完成', en: 'Partial', tone: 'warn', icon: 'circle-dot', desc: '有些步驟略過或失敗', end: true },
  { id: 'failed', name: '失敗', en: 'Failed', tone: 'bad', icon: 'circle-alert', desc: '停在某個步驟', end: true },
  { id: 'cancelled', name: '已取消', en: 'Cancelled', tone: 'gray', icon: 'circle-slash', desc: '你取消了', end: true },
  { id: 'timed_out', name: '超過時間', en: 'Timed Out', tone: 'bad', icon: 'timer-off', desc: '超過時間上限', end: true },
  { id: 'rolled_back', name: '已撤銷', en: 'Rolled Back', tone: 'gray', icon: 'undo-2', desc: '可以撤銷的都還原了', end: true }
];
export const stateInfo = (id) => STATES.find((s) => s.id === id) || STATES[0];
export const LIMITS = { timeoutSeconds: 300, maxRetries: 5, maxParallelNodes: 3, maxCostRainbowCoins: 300, maxCostPerDay: 1000, maxCostPerMonth: 10000 };
export const TRIGGER = 'trigger', NODE_W = 224, NODE_H = 68, GAP_X = 72, GAP_Y = 28;
const HARD = { timeoutSeconds: 3600 * 24, maxRetries: 5, maxParallelNodes: 8, maxCostRainbowCoins: 100000, maxCostPerDay: 1000000, maxCostPerMonth: 10000000 };
const ID = /^[a-z][a-z0-9_]*$/;

// ---------- 接線的寫法 ----------
export const parseDep = (s) => { const i = String(s).indexOf(':'); return i < 0 ? { id: String(s), port: 'out' } : { id: s.slice(0, i), port: s.slice(i + 1) || 'out' }; };
export const depStr = (id, port = 'out') => (port && port !== 'out' ? `${id}:${port}` : id);
const nodeOf = (flow, id) => flow.nodes.find((n) => n.id === id);
const sameDep = (flow, a, b) => { if (a === b) return true; const x = parseDep(a), y = parseDep(b), n = x.id === y.id && nodeOf(flow, x.id); return !!n && realPort(n, x.port) === realPort(n, y.port); };
const bodyOf = (flow, id) => flow.nodes.filter((n) => (n.parent || null) === (id || null));

// ---------- 建立與補齊 ----------
export function blankFlow(data = {}) {
  return normalize({ title: '未命名的自動化', desc: '', icon: 'workflow', version: '1.0.0', enabled: false, executionMode: 'approval', trigger: { type: 'manual' }, nodes: [], variables: [], permissions: [], granted: [], ...data });
}
// 重試的上限以前固定寫 2、畫面上又改不到，步驟設 5 次也只做 2 次；所以沒有 retriesSet（使用者自己改過）的 2 當作沒設
function limitsOf(own) {
  const l = { ...LIMITS, ...own }; if (own?.maxRetries === 2 && !own.retriesSet) l.maxRetries = LIMITS.maxRetries;
  for (const k of Object.keys(HARD)) l[k] = Math.max(0, Math.min(HARD[k], Number(l[k]) || 0)); l.maxParallelNodes = Math.max(1, l.maxParallelNodes); l.timeoutSeconds = Math.max(5, l.timeoutSeconds); return l;
}
// 沒有人挑過執行方式的流程（modeSet === false）跟著步驟走。怎麼看寫在 mode.mjs，它載入時接上來；這個檔照舊不讀設定、不碰物件庫
let follow = (f) => f;
export const linkMode = (fn) => { follow = fn; };
export function normalize(f) {
  const seen = new Set([TRIGGER]), nodes = (f.nodes || []).filter((n) => n && n.type).map((n) => {
    let id = ID.test(n.id || '') ? n.id : idBase(n.type); while (seen.has(id)) id = next(id); seen.add(id);
    return { name: nodeType(n.type)?.name || n.type, params: {}, dependsOn: [], x: null, y: null, parent: null, off: false, note: '', timeoutSeconds: null, ...n, id, onError: { mode: 'stop', retries: 0, waitSeconds: 5, fallback: null, ...n.onError } };
  });
  const has = new Set(nodes.map((n) => n.id));
  for (const n of nodes) { n.dependsOn = [...new Set((n.dependsOn || []).map((d) => { const { id, port } = parseDep(d); return depStr(id, port); }))].filter((d) => { const id = parseDep(d).id; return has.has(id) && id !== n.id; }); if (n.parent && !has.has(n.parent)) n.parent = null; }
  const limits = limitsOf(f.limits);
  return follow({
    ...f, title: f.title ?? f.name ?? '未命名的自動化', desc: f.desc || '', version: f.version || '1.0.0', enabled: !!f.enabled, executionMode: MODES.some((m) => m.id === f.executionMode) ? f.executionMode : 'approval',
    trigger: { type: 'manual', x: null, y: null, ...f.trigger, guard: { from: null, until: null, exceptDates: [], minGapMinutes: 0, perDay: 0, dedupe: true, ...f.trigger?.guard } },
    nodes, variables: f.variables || [], limits, permissions: f.permissions || [], granted: f.granted || [], errorPolicy: f.errorPolicy || 'stop_and_notify', errorFlowId: f.errorFlowId || null, logging: { enabled: true, redactSecrets: true, ...f.logging, }, notes: f.notes || [], view: f.view || null
  });
}
// 編號：calendar.get_events → calendar、ai.generate → ai、logic.if → if；重複就加數字
const SHORT = { 'ai.generate': 'ai', 'ai.summarize': 'summary', 'user.approval': 'approval', 'notification.send': 'notify', 'code.js': 'code', 'mcp.call': 'mcp', 'http.request': 'http' };
export function idBase(type) { if (SHORT[type]) return SHORT[type]; const [a, b] = String(type).split('.'); return ((['logic', 'data', 'tool', 'user', 'error', 'service', 'custom', 'calc'].includes(a) ? String(type).split('.').pop() : a) || b || 'step').toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^[^a-z]+/, '') || 'step'; }
const next = (id) => { const m = /^(.*?)(\d+)$/.exec(id); return m ? m[1] + (+m[2] + 1) : id + '2'; };
export function freeId(flow, type) { const used = new Set([TRIGGER, ...flow.nodes.map((n) => n.id)]); let id = idBase(type); while (used.has(id)) id = next(id); return id; }

// ---------- 連線與順序 ----------
// 每條線 { id, from, port, to, parent }。最外層沒有前一步的節點接在觸發器後面；迴圈裡第一個節點接在迴圈的「開始」（from＝迴圈 id、port:'body'）
export function edgesOf(flow) {
  const out = [];
  for (const n of flow.nodes) {
    if (!n.dependsOn.length) { const from = n.parent || TRIGGER; out.push({ id: `${from}>${n.id}`, from, port: n.parent ? 'body' : 'out', to: n.id, parent: n.parent || null }); }
    for (const d of n.dependsOn) { const { id, port } = parseDep(d), src = nodeOf(flow, id); out.push({ id: `${d}>${n.id}`, from: id, port: (src && realPort(src, port)) || port, to: n.id, parent: n.parent || null }); }
  }
  return out;
}
export function upstream(flow, id) { const seen = new Set(), go = (x) => { const n = nodeOf(flow, x); if (!n) return; for (const d of n.dependsOn) { const k = parseDep(d).id; if (!seen.has(k)) { seen.add(k); go(k); } } if (n.parent && !seen.has(n.parent)) { seen.add(n.parent); go(n.parent); } }; go(id); return [...seen]; }
export function downstream(flow, id) { const seen = new Set(), go = (x) => { for (const n of flow.nodes) if (!seen.has(n.id) && (n.parent === x || n.dependsOn.some((d) => parseDep(d).id === x))) { seen.add(n.id); go(n.id); } }; go(id); return [...seen]; }
// 執行順序；有繞成一圈的會放在最後，並在 order.loops 列出來
export function order(flow, parent = null) {
  const list = bodyOf(flow, parent), left = new Map(list.map((n) => [n.id, new Set(n.dependsOn.map((d) => parseDep(d).id).filter((d) => list.some((x) => x.id === d)))])), out = [];
  while (left.size) { const ready = [...left].filter(([, s]) => !s.size).map(([id]) => id); if (!ready.length) break; for (const id of ready) { out.push(id); left.delete(id); for (const s of left.values()) s.delete(id); } }
  const res = [...out, ...left.keys()]; res.loops = [...left.keys()]; return res;
}

// ---------- 修改 ----------
const withNodes = (flow, nodes) => ({ ...flow, nodes });
const patchNode = (flow, id, fn) => withNodes(flow, flow.nodes.map((n) => (n.id === id ? { ...n, ...fn(n) } : n)));
export const setNode = (flow, id, patch) => (id === TRIGGER ? { ...flow, trigger: { ...flow.trigger, ...patch } } : patchNode(flow, id, () => patch));
// after：接在哪個節點後面（原本接在後面的改接到新節點；port 指定輸出口）。before：插在哪個節點前面
export function addNode(flow, type, { after, port = 'out', before, parent, x = null, y = null, params, id, name, insert = true } = {}) {
  const def = nodeType(type); if (!def) throw new Error(`沒有「${type}」這種節點`);
  id = id && ID.test(id) && !nodeOf(flow, id) && id !== TRIGGER ? id : freeId(flow, type);
  const a = after && after !== TRIGGER ? nodeOf(flow, after) : null, b = before ? nodeOf(flow, before) : null;
  const home = parent !== undefined ? parent : a ? a.parent : b ? b.parent : null;
  const node = { id, type, name: name || def.name, params: { ...defaultsOf(def), ...params }, dependsOn: b ? b.dependsOn.slice() : a ? [depStr(a.id, port)] : [], x, y, parent: home || null, off: false, note: '', timeoutSeconds: null, onError: { mode: 'stop', retries: def.level === 'external' ? 1 : 0, waitSeconds: 5, fallback: null } };
  const main = portsOf(node)[0].id, me = depStr(id, main); let nodes = flow.nodes;
  if (b) nodes = nodes.map((n) => (n.id === b.id ? { ...n, dependsOn: [me] } : n));
  else if (after && insert) { const from = a ? depStr(a.id, port) : null; nodes = nodes.map((n) => { if ((n.parent || null) !== (home || null)) return n; if (from ? n.dependsOn.some((d) => sameDep(flow, d, from)) : !n.dependsOn.length) return { ...n, dependsOn: from ? n.dependsOn.map((d) => (sameDep(flow, d, from) ? me : d)) : [me] }; return n; }); }
  return { flow: withNodes(flow, [...nodes, node]), id };
}
// heal：拿掉中間的節點時，把前後接起來
export function removeNodes(flow, ids, { heal = true } = {}) {
  const gone = new Set(ids); for (let grew = true; grew;) { grew = false; for (const n of flow.nodes) if (!gone.has(n.id) && n.parent && gone.has(n.parent)) { gone.add(n.id); grew = true; } }
  const via = (d, seen = new Set()) => { const { id } = parseDep(d); if (!gone.has(id)) return [d]; if (!heal || seen.has(id)) return []; seen.add(id); return nodeOf(flow, id).dependsOn.flatMap((x) => via(x, seen)); };
  return withNodes(flow, flow.nodes.filter((n) => !gone.has(n.id)).map((n) => (n.dependsOn.some((d) => gone.has(parseDep(d).id)) ? { ...n, dependsOn: [...new Set(n.dependsOn.flatMap((d) => via(d)))] } : n)));
}
export function duplicateNodes(flow, ids, { dx = 32, dy = 32 } = {}) {
  const map = new Map(), src = flow.nodes.filter((n) => ids.includes(n.id) || ids.includes(n.parent)); let f = flow;
  for (const n of src) { const id = freeId({ nodes: [...f.nodes, ...[...map.values()].map((x) => ({ id: x }))] }, n.type); map.set(n.id, id); }
  const copies = src.map((n) => rewriteRefs({ ...structuredClone(n), id: map.get(n.id), x: n.x == null ? null : n.x + dx, y: n.y == null ? null : n.y + dy, parent: map.get(n.parent) || n.parent || null, dependsOn: n.dependsOn.filter((d) => map.has(parseDep(d).id)).map((d) => { const { id, port } = parseDep(d); return depStr(map.get(id), port); }) }, map));
  return { flow: withNodes(f, [...f.nodes, ...copies]), ids: [...map.values()], map };
}
// 能不能這樣接。回 '' 代表可以，否則是原因
export function whyNot(flow, from, port, to) {
  const b = nodeOf(flow, to), a = from === TRIGGER ? null : nodeOf(flow, from);
  if (!b) return to === TRIGGER ? '觸發器是起點，前面不能再接東西' : '找不到要接的節點';
  if (from !== TRIGGER && !a) return '找不到這個節點';
  if (from === to) return '不能接到自己';
  if (from === TRIGGER) return b.parent ? '迴圈裡的步驟由迴圈開始' : '';
  if (port === 'body') return b.parent === a.id ? '' : '只能接到這個迴圈裡面的步驟';
  if ((a.parent || null) !== (b.parent || null)) return '迴圈裡和外面的步驟不能直接相接，請接到迴圈本身';
  if (!hasPort(a, port)) return `「${a.name}」沒有這個輸出口`;
  if (b.dependsOn.some((d) => sameDep(flow, d, depStr(from, port)))) return '已經接好了';
  if (upstream(flow, from).includes(to)) return '這樣會繞成一圈；要重複執行請用「迴圈」';
  return '';
}
export function connect(flow, from, port, to) { const why = whyNot(flow, from, port, to); if (why) throw new Error(why); return patchNode(flow, to, (n) => ({ dependsOn: from === TRIGGER || port === 'body' ? [] : [...n.dependsOn, depStr(from, port)] })); }
export const disconnect = (flow, from, port, to) => patchNode(flow, to, (n) => ({ dependsOn: n.dependsOn.filter((d) => !sameDep(flow, d, depStr(from, port))) }));
// 改編號：連線和 {{變數}} 一起改
const REF = /\{\{([^}]*)\}\}/g;
export function rewriteRefs(value, map) {
  if (typeof value === 'string') return value.replace(REF, (all, inner) => '{{' + inner.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(^|[^\w.])([a-z][a-z0-9_]*)(?=\s*(?:[.|)\],+\-*/<>=!&]|\[|$|\s))/g, (m, str, pre, id) => (str ? m : map.has(id) ? pre + map.get(id) : m)) + '}}');
  if (Array.isArray(value)) return value.map((v) => rewriteRefs(v, map));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, ['id', 'type', 'dependsOn', 'parent'].includes(k) && 'dependsOn' in value ? v : rewriteRefs(v, map)]));
  return value;
}
export function renameNode(flow, from, to) {
  if (from === to) return flow; if (!ID.test(to)) throw new Error('代號要用英文小寫開頭，只能有英文、數字和底線'); if (to === TRIGGER || nodeOf(flow, to)) throw new Error(`「${to}」已經有人用了`);
  const map = new Map([[from, to]]);
  return withNodes(flow, flow.nodes.map((n) => { const r = rewriteRefs(n, map); return { ...r, id: n.id === from ? to : n.id, parent: n.parent === from ? to : n.parent, dependsOn: n.dependsOn.map((d) => { const p = parseDep(d); return p.id === from ? depStr(to, p.port) : d; }) }; }));
}

// ---------- 自動排列：由左到右分層，分支上下排開，迴圈包住裡面的步驟 ----------
export const LOOP_PAD = { x: 20, top: 52, bottom: 20 };
export const isContainer = (n) => !!nodeType(n.type)?.container;
// 輸出口超過兩個的節點（多路分支）要高一點，標籤才不會疊在一起
export const nodeH = (n) => (n === TRIGGER ? NODE_H : Math.max(NODE_H, 20 + portsOf(n).length * 24));
/**
 * 算出每個節點的位置：{ at: Map(id → { x, y, w, h, axis, loop }), w, h }。axis 是接線的那條水平線離節點上緣多遠。
 * 同一條路盡量排成直線；跨好幾層的線也留一個位置，才不會從別的節點上面穿過去。
 * vertical：改成由上到下（axis 變成離左緣多遠）。小流程圖用自己的尺寸：w、h、gapX（前後）、gapY（並排）、pad（迴圈的內距）
 */
export function arrange(flow, { w = NODE_W, h = nodeH, gapX = GAP_X, gapY = GAP_Y, pad = LOOP_PAD, vertical = false } = {}) {
  const at = new Map(), tall = typeof h === 'function' ? h : () => h, box = (long, wide, axis = wide / 2) => ({ long, wide, axis });
  const place = (parent) => {
    const list = bodyOf(flow, parent), seq = order(flow, parent), layer = new Map(), size = new Map(), prev = new Map(), inner = new Map(), cols = [];
    const put = (id, k, s, from) => { layer.set(id, k); size.set(id, s); prev.set(id, from); (cols[k] ||= []).push(id); };
    if (!parent) put(TRIGGER, 0, vertical ? box(tall(TRIGGER), w) : box(w, tall(TRIGGER)), []);
    for (const id of seq) {
      const n = nodeOf(flow, id), from = n.dependsOn.map(parseDep).filter((d) => layer.has(d.id)), k = from.length ? Math.max(...from.map((d) => layer.get(d.id))) + 1 : parent ? 0 : 1;
      if (isContainer(n)) { const b = place(id); inner.set(id, b); size.set(id, b); }
      const links = (from.length || parent ? from : [{ id: TRIGGER, port: 'out' }]).map((d) => ({ id: d.id, i: d.id === TRIGGER ? 0 : d.port === 'error' ? 99 : Math.max(0, portsOf(nodeOf(flow, d.id)).findIndex((p) => p.id === d.port)) }));
      const via = links.map((l, x) => { let last = l; for (let m = layer.get(l.id) + 1; m < k; m++) { const ghost = `~${l.id}~${id}~${x}~${m}`; put(ghost, m, box(0, 16), [last]); last = { id: ghost, i: 0 }; } return last; });
      put(id, k, size.get(id) || (vertical ? box(tall(n), w) : box(w, tall(n))), via);
    }
    // 上下順序：跟著前一層走，再回頭看後一層調一次，線才不會交叉
    const next = new Map(); for (const [id, from] of prev) for (const l of from) (next.get(l.id) || next.set(l.id, []).get(l.id)).push(id);
    const rank = new Map(), rerank = (col) => col.forEach((id, i) => rank.set(id, i - (col.length - 1) / 2)); cols.forEach(rerank);
    const mean = (l, f) => l.reduce((a, x) => a + f(x), 0) / l.length, sortBy = (col, key) => { const v = new Map(col.map((id, i) => [id, key(id) ?? rank.get(id) + i * 1e-6])); col.sort((a, b) => v.get(a) - v.get(b)); rerank(col); };
    const byPrev = (id) => (prev.get(id).length ? mean(prev.get(id), (l) => rank.get(l.id) + l.i * 0.01) : null), byNext = (id) => (next.get(id)?.length ? mean(next.get(id), (x) => rank.get(x)) : null);
    for (let t = 0; t < 3; t++) { cols.slice(1).forEach((c) => sortBy(c, byPrev)); if (t < 2) [...cols].reverse().slice(1).forEach((c) => sortBy(c, byNext)); }
    // 在不重疊、不換順序的前提下，讓每個節點離「前一步的水平線」最近
    const y = new Map();
    for (const col of cols) {
      let sum = 0; const need = col.map((id, i) => { if (i) { const a = size.get(col[i - 1]), b = size.get(id); sum += a.wide - a.axis + gapY + b.axis; } return sum; }), runs = [];
      col.forEach((id, i) => { const from = prev.get(id), light = id[0] === '~' ? 0.2 : 1; let r = { v: ((from.length ? mean(from, (l) => y.get(l.id)) : 0) - need[i]) * light, k: light, n: 1 }; while (runs.length && runs.at(-1).v / runs.at(-1).k > r.v / r.k) { const p = runs.pop(); r = { v: p.v + r.v, k: p.k + r.k, n: p.n + r.n }; } runs.push(r); });
      let i = 0; for (const r of runs) for (let j = 0; j < r.n; j++, i++) y.set(col[i], r.v / r.k + need[i]);
    }
    const real = [...y.keys()].filter((id) => id[0] !== '~'), top = Math.min(...real.map((id) => y.get(id) - size.get(id).axis)), low = Math.max(...real.map((id) => y.get(id) - size.get(id).axis + size.get(id).wide)), rel = []; let x = 0;
    for (const col of cols) { for (const id of col) if (id[0] !== '~') rel.push({ id, s: size.get(id), kids: inner.get(id)?.rel, long: x, wide: y.get(id) - size.get(id).axis - top }); x += Math.max(...col.map((id) => size.get(id).long)) + gapX; }
    const one = vertical ? box(tall(TRIGGER), w) : box(w, tall(TRIGGER)), L = list.length ? x - gapX : one.long, W = list.length ? low - top : one.wide, first = cols[0]?.length ? mean(cols[0], (id) => y.get(id)) - top : one.axis;
    if (!parent) return { rel, long: x - gapX, wide: low - top };
    return vertical ? { rel, long: L + pad.top + pad.bottom, wide: W + pad.x * 2, axis: pad.x + first } : { rel, long: L + pad.x * 2, wide: W + pad.top + pad.bottom, axis: pad.top + first };
  };
  const all = place(null), spread = (rel, x, y) => { for (const r of rel) { const px = x + (vertical ? r.wide : r.long), py = y + (vertical ? r.long : r.wide); at.set(r.id, { x: px, y: py, w: vertical ? r.s.wide : r.s.long, h: vertical ? r.s.long : r.s.wide, axis: r.s.axis, loop: !!r.kids }); if (r.kids) spread(r.kids, px + pad.x, py + pad.top); } };
  spread(all.rel, 0, 0); return { at, w: vertical ? all.wide : all.long, h: vertical ? all.long : all.wide };
}
export function layout(flow, { x = 0, y = 0 } = {}) {
  const { at } = arrange(flow), pos = (id) => { const b = at.get(id); return b ? { x: Math.round(x + b.x), y: Math.round(y + b.y) } : null; };
  return { ...flow, trigger: { ...flow.trigger, ...pos(TRIGGER) }, nodes: flow.nodes.map((n) => ({ ...n, ...pos(n.id) })) };
}
// 節點在畫布上的大小（迴圈依裡面的步驟撐開）
export function boxOf(flow, n) {
  if (n === TRIGGER) return { x: flow.trigger.x || 0, y: flow.trigger.y || 0, w: NODE_W, h: NODE_H }; if (!isContainer(n)) return { x: n.x || 0, y: n.y || 0, w: NODE_W, h: nodeH(n) };
  const kids = bodyOf(flow, n.id).map((k) => boxOf(flow, k)), r = Math.max(NODE_W + LOOP_PAD.x * 2, ...kids.map((k) => k.x + k.w - n.x + LOOP_PAD.x)), b = Math.max(LOOP_PAD.top + NODE_H + LOOP_PAD.bottom, ...kids.map((k) => k.y + k.h - n.y + LOOP_PAD.bottom)); return { x: n.x || 0, y: n.y || 0, w: r, h: b };
}
// 接線的那條水平線離節點上緣多遠：迴圈對齊裡面的第一步，線看起來才會直直穿進去
export function axisOf(flow, n) {
  const b = boxOf(flow, n); if (n === TRIGGER || !isContainer(n)) return b.h / 2;
  const first = bodyOf(flow, n.id).filter((k) => !k.dependsOn.length), mid = LOOP_PAD.top + (b.h - LOOP_PAD.top - LOOP_PAD.bottom) / 2; if (!first.length) return mid;
  const y = first.reduce((s, k) => s + (k.y || 0) + axisOf(flow, k), 0) / first.length - (n.y || 0); return Math.max(LOOP_PAD.top, Math.min(b.h - LOOP_PAD.bottom, y));
}
export const needsLayout = (flow) => flow.trigger.x == null || flow.nodes.some((n) => n.x == null || n.y == null);

// ---------- 權限與檢查 ----------
export const permOf = (n) => { const d = nodeType(n.type), p = typeof d?.perm === 'function' ? d.perm(n.params || {}) : d?.perm; return p ? [].concat(p) : []; };
// 出錯時的備援、觸發方式（收信、聽口令、看位置…）也要允許過才能用
const triggerPerms = (t) => { const p = triggerType(t?.type)?.perm; return [].concat((typeof p === 'function' ? p(t) : p) || []); };
export const neededPermissions = (flow) => [...new Set([...flow.nodes.filter((n) => !n.off).flatMap((n) => [...permOf(n), ...(n.onError?.fallback?.type ? permOf(n.onError.fallback) : [])]), ...triggerPerms(flow.trigger)])].sort();
export const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && (v.rules ? !v.rules.length : !Object.keys(v).length));
const refs = (v, out = new Set()) => { if (typeof v === 'string') for (const m of v.matchAll(REF)) { const s = m[1].replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, ''); for (const r of s.matchAll(/(^|[^\w.])([a-z][a-z0-9_]*)(\.[\w.[\]]+)?(?!\s*[\w(])/g)) out.add(r[2] + (r[3] || '')); } else if (v && typeof v === 'object') for (const x of Object.values(v)) refs(x, out); return out; };
export const refsOf = (value) => [...refs(value)];
const GLOBALS = ['trigger', 'vars', 'item', 'index', 'user', 'env', 'current_date', 'current_time', 'user_timezone', 'workspace_id', 'execution_id', 'secret', 'true', 'false', 'null', 'and', 'or', 'not', 'count', 'first', 'last', 'list', 'join', 'date', 'json', 'limit', 'default', 'text', 'time', 'number', 'upper', 'lower', 'trim', 'sum', 'sort', 'unique', 'reverse'];
export function validate(flow) {
  const out = [], add = (level, node, text, more) => out.push({ level, node, text, ...more }), t = triggerType(flow.trigger.type);
  if (!t) add('error', TRIGGER, `沒有「${flow.trigger.type}」這種觸發器`);
  else for (const f of t.fields || []) if (f.required && (!f.when || f.when(flow.trigger)) && isEmpty(flow.trigger[f.id])) add('error', TRIGGER, `還沒設定「${f.label}」`, { field: f.id });
  if (!flow.nodes.some((n) => !n.off)) add('error', null, '還沒有任何步驟');
  for (const p of [null, ...flow.nodes.filter(isContainer).map((n) => n.id)]) for (const id of order(flow, p).loops) add('error', id, '前後繞成一圈了，要重複執行請用「迴圈」');
  for (const n of flow.nodes) {
    const d = nodeType(n.type); if (n.off) continue;
    if (!d) { add('error', n.id, `這個步驟（${n.type}）需要的功能沒有安裝或被關掉了`, { fix: { label: '停用這一步', apply: (f) => setNode(f, n.id, { off: true }) } }); continue; }
    for (const f of d.fields) if (f.required && (!f.when || f.when(n.params)) && isEmpty(n.params[f.id])) add('error', n.id, `還沒設定「${f.label}」`, { field: f.id });
    for (const { level = 'error', text, ...more } of [d.check?.(n.params, { flow }) || []].flat()) add(level, n.id, text, more);   // 節點自己的檢查：連線還在不在、有沒有允許
    const up = new Set(upstream(flow, n.id));
    for (const r of refs(n.params)) { const id = r.split('.')[0]; if (GLOBALS.includes(id)) continue; const src = nodeOf(flow, id); if (!src) add('error', n.id, `用到了不存在的「${r}」`, { ref: r }); else if (!up.has(id)) add('error', n.id, `用到「${src.name}」的結果，但它不在這一步前面`, { ref: r, fix: whyNot(flow, id, portsOf(src)[0].id, n.id) ? undefined : { label: `接在「${src.name}」後面`, apply: (f) => connect(f, id, portsOf(src)[0].id, n.id) } }); }
    for (const dep of n.dependsOn) { const { id, port } = parseDep(dep), src = nodeOf(flow, id); if (src && !hasPort(src, port)) add('error', n.id, `接到「${src.name}」已經不存在的輸出口`, { fix: { label: '改接主要輸出', apply: (f) => patchNode(f, n.id, (x) => ({ dependsOn: x.dependsOn.map((y) => (y === dep ? depStr(id, portsOf(src)[0].id) : y)) })) } }); }
    if (d.container && !bodyOf(flow, n.id).some((k) => !k.off)) add('warn', n.id, '迴圈裡面還沒有步驟');
    if (n.onError.mode === 'branch' && !flow.nodes.some((k) => k.dependsOn.includes(depStr(n.id, 'error')))) add('warn', n.id, '出錯時要走另一條路，但還沒接上');
  }
  const need = neededPermissions(flow).filter((p) => !flow.granted.includes(p));
  if (need.length) add('warn', null, `有 ${need.length} 項權限要你允許後才能執行`, { perms: need });
  return out;
}
// 這個節點能用的變數：觸發器、前面的步驟、迴圈、流程變數、全局
export function variablesFor(flow, id) {
  const out = [], push = (node, label, tone, icon, list) => { for (const o of list) out.push({ node, label, tone, icon, path: o.path, name: o.name, type: o.type || 'text', sample: o.sample }); };
  const t = triggerType(flow.trigger.type); push(TRIGGER, t?.name || '觸發器', 'cheese', t?.icon, (t?.outputs || []).map((o) => ({ ...o, path: `trigger.${o.id}` })));
  const me = id === TRIGGER ? null : nodeOf(flow, id), up = me ? upstream(flow, id) : [];
  for (const k of flow.nodes.filter((n) => up.includes(n.id))) { const d = nodeType(k.type); if (me && k.id === me.parent) { push(k.id, k.name, 'strawberry', d?.icon, [{ path: 'item', name: '這一筆', type: 'json' }, { path: 'index', name: '第幾筆（從 0 開始）', type: 'number' }]); continue; } push(k.id, k.name, groupOf(k.type).tone, d?.icon, (typeof d?.outputs === 'function' ? d.outputs(k.params) : d?.outputs || []).map((o) => ({ ...o, path: `${k.id}.${o.id}` }))); }
  push('vars', '流程變數', 'gray', 'variable', flow.variables.map((v) => ({ path: 'vars.' + v.name, name: v.note || v.name, type: v.type, sample: v.value })));
  push('global', '共用', 'gray', 'globe', [['current_date', '今天日期', '2026-12-24'], ['current_time', '現在時刻', '07:00'], ['user_timezone', '時區', 'Asia/Taipei'], ['workspace_id', '工作區', 'main'], ['execution_id', '這次執行的編號', 'run_01J…'], ['user.preferred_language', '慣用語言', 'zh-TW'], ['user.notification_channel', '通知方式', 'system'], ['user.quiet_hours', '安靜時段', '23:00–07:30'], ['user.max_execution_cost', '單次費用上限', 300]].map(([path, name, sample]) => ({ path, name, sample })));
  return out;
}

// ---------- 匯出、匯入、版本 ----------
const strip = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k, v]) => !keys.includes(k) && v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
export function toJSON(flow) {
  const f = normalize(flow);
  return {
    id: f.id, name: f.title, ...(f.desc && { description: f.desc }), version: f.version, enabled: false, executionMode: f.executionMode, timezone: f.timezone, trigger: strip({ ...f.trigger, guard: Object.fromEntries(Object.entries(f.trigger.guard).filter(([k, v]) => (k === 'dedupe' ? v === false : Array.isArray(v) ? v.length : v))) }, Object.keys(f.trigger.guard).some((k) => (k === 'dedupe' ? f.trigger.guard[k] === false : Array.isArray(f.trigger.guard[k]) ? f.trigger.guard[k].length : f.trigger.guard[k])) ? [] : ['guard']),
    nodes: f.nodes.map((n) => { const o = strip({ ...n }, ['off', 'onError', 'name']); if (!Object.keys(n.params).length) delete o.params; if (n.off) o.off = true; if (n.name && n.name !== nodeType(n.type)?.name) o.name = n.name; if (n.onError.mode !== 'stop' || n.onError.retries || n.onError.fallback) o.onError = strip(n.onError, []); return o; }),
    ...(f.variables.length && { variables: f.variables }), limits: f.limits, permissions: neededPermissions(f), errorPolicy: f.errorPolicy, logging: f.logging, ...(f.notes.length && { notes: f.notes }), icon: f.icon
  };
}
// 別人給的流程：一律先停用、權限全部重新確認；看不懂的節點保留下來並標示
export function fromJSON(json) {
  const j = typeof json === 'string' ? JSON.parse(json) : json, warnings = []; if (!j || typeof j !== 'object' || !Array.isArray(j.nodes)) throw new Error('這不是芝芝 Flow 的流程檔');
  const { id, name, description, ...rest } = j, flow = normalize({ ...rest, title: name || j.title, desc: description || j.desc || '', enabled: false, granted: [], errorFlowId: null, lastRun: null });
  for (const n of flow.nodes) if (!nodeType(n.type)) warnings.push(`「${n.name}」（${n.type}）這台沒有對應的功能`);
  if (!triggerType(flow.trigger.type)) warnings.push(`觸發方式「${flow.trigger.type}」這台沒有`);
  if (flow.nodes.some((n) => n.type === 'code.js')) warnings.push('裡面有自訂程式，啟用前請先看過內容');
  flow.permissions = neededPermissions(flow); return { flow, warnings };
}
export function diffFlows(a, b) {
  const out = [], A = new Map(a.nodes.map((n) => [n.id, n])), B = new Map(b.nodes.map((n) => [n.id, n])), same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  if (a.title !== b.title) out.push({ what: 'title', text: `名稱：${a.title} → ${b.title}` });
  const bare = ({ x, y, guard, ...t }) => t; if (!same(bare(a.trigger), bare(b.trigger)) || !same(a.trigger.guard, b.trigger.guard)) out.push({ what: 'trigger', node: TRIGGER, text: '改了觸發方式' });
  if (a.executionMode !== b.executionMode) out.push({ what: 'mode', text: `執行方式：${MODES.find((m) => m.id === a.executionMode)?.name} → ${MODES.find((m) => m.id === b.executionMode)?.name}` });
  for (const [id, n] of B) if (!A.has(id)) out.push({ what: 'add', node: id, text: `新增「${n.name}」` });
  for (const [id, n] of A) if (!B.has(id)) out.push({ what: 'remove', node: id, text: `拿掉「${n.name}」` });
  for (const [id, n] of B) { const o = A.get(id); if (!o) continue; const parts = []; if (o.name !== n.name) parts.push('名稱'); for (const f of nodeType(n.type)?.fields || Object.keys({ ...o.params, ...n.params }).map((k) => ({ id: k, label: k }))) if (!same(o.params[f.id], n.params[f.id])) parts.push(f.label); if (!same(o.dependsOn, n.dependsOn)) parts.push('接線'); if (o.off !== n.off) parts.push(n.off ? '停用' : '啟用'); if (!same(o.onError, n.onError)) parts.push('出錯時的處理'); if (parts.length) out.push({ what: 'edit', node: id, text: `「${n.name}」改了${parts.join('、')}` }); }
  if (!same(limitsOf(a.limits), limitsOf(b.limits))) out.push({ what: 'limits', text: '改了上限' });
  if (!same(a.variables, b.variables)) out.push({ what: 'variables', text: '改了變數' });
  return out;
}
export function bumpVersion(v = '1.0.0', part = 'patch') { const [a, b, c] = String(v).split('.').map((x) => parseInt(x) || 0); return part === 'major' ? `${a + 1}.0.0` : part === 'minor' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`; }

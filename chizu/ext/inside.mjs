// 在隔離的 Worker 裡跑的那一半：外掛看到的 chizu 和 ui 就是這裡給的。整個函式會轉成文字送進去，所以只能用它自己裡面的東西。
// 說話的格式：
//   進來  { t:'start', config, app }　{ t:'do', id, act, … }　{ t:'reply', id, value | error }　{ t:'ping' }
//   出去  { t:'up', parts }　{ t:'done', id, value | error }　{ t:'paint', inst, tree }　{ t:'ask', id, op, args, inst }　{ t:'log', level, text }　{ t:'pong' }
/* global self */
export function inside() {
  const main = self.__ext, send = self.postMessage.bind(self), wait = new Map(), parts = {}, live = new Map(); let n = 0; delete self.__ext;
  const post = (m) => { try { send(m); } catch { send(JSON.parse(JSON.stringify(m))); } };
  const ask = (op, ...args) => new Promise((ok, no) => { wait.set(++n, [ok, no]); post({ t: 'ask', id: n, op, args }); });
  const text = (v) => { if (typeof v === 'string') return v; if (v instanceof Error) return `${v.name}: ${v.message}`; if (typeof v === 'function') return `[函式 ${v.name || '沒有名稱'}]`; try { return JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? `${x}n` : x), 1) ?? String(v); } catch { return String(v); } };
  const say = (level) => (...a) => send({ t: 'log', level, text: a.map(text).join(' ').slice(0, 4000) }), console = { log: say('log'), info: say('info'), warn: say('warn'), error: say('error'), debug: say('debug'), table: say('log') };
  const where = (e) => { const at = /blob:[^\s)]*?:(\d+):(\d+)/.exec(e?.stack || ''); return { line: at ? +at[1] : e?.line || null, column: at ? +at[2] : e?.column || null }; };
  const problem = (e) => ({ error: String(e?.message ?? e), name: e?.name, ...where(e) });

  // ---- chizu：登記零件 ----
  const chizu = { config: {}, app: {} }, MAIN = { widget: 'view', block: 'view', importer: 'read', source: 'load' };
  for (const kind of ['widget', 'block', 'importer', 'exporter', 'source', 'calendar', 'canvas', 'node', 'tool', 'command']) {
    parts[kind] = new Map(); const key = MAIN[kind] || 'run';
    chizu[kind] = (id, def) => {
      const d = typeof def === 'function' ? { [key]: def } : def; if (!d || typeof d[key] !== 'function') throw new Error(`chizu.${kind}('${id}') 要有 ${key} 這個函式`);
      parts[kind].set(String(id), d);
    };
  }
  // ---- chizu：能請芝芝做的事，每一次都會在外面檢查權限 ----
  Object.assign(chizu, {
    data: { list: (kind, q) => ask('data.list', kind, q), get: (id) => ask('data.get', id), create: (kind, data) => ask('data.create', kind, data), update: (id, patch) => ask('data.update', id, patch), remove: (id) => ask('data.remove', id) },
    store: { get: (key, other) => ask('store.get', key).then((v) => v ?? other), set: (key, value) => ask('store.set', key, value), remove: (key) => ask('store.remove', key), all: () => ask('store.all') },
    net: { fetch: (url, o) => ask('net', url, o), json: (url, o) => ask('net', url, { ...o, as: 'json' }).then((r) => r.data), text: (url, o) => ask('net', url, { ...o, as: 'text' }).then((r) => r.data) },
    run: (tool, args) => ask('tool', tool, args), ai: (prompt, o) => ask('ai', prompt, o), lunar: (date) => ask('lunar', date), terms: (year) => ask('terms', year), markdown: (note) => ask('markdown', note),
    toast: (t, o) => ask('toast', t, o), notify: (title, body) => ask('notify', title, body), copy: (t) => ask('copy', t), save: (name, data, type) => ask('save', name, data, type), open: (to) => ask('open', to),
    today: (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, sleep: (ms) => new Promise((r) => setTimeout(r, ms))
  });

  // ---- ui：回傳「要顯示什麼」的樹，不是 HTML ----
  const kids = (l) => [l ?? []].flat(9).filter((x) => x !== null && x !== undefined && x !== false && x !== true), ui = {};
  for (const t of ['col', 'row', 'grid', 'list']) ui[t] = (list, p) => ({ t, ...p, kids: kids(list) });
  const NAMES = {
    title: ['text'], text: ['text'], rich: ['parts'], num: ['value'], icon: ['name'], chip: ['text'], button: ['label', 'on'], link: ['label', 'to'], input: ['on'], area: ['on'], select: ['on', 'options'], seg: ['on', 'options'], slider: ['on'],
    toggle: ['label', 'on'], check: ['label', 'on'], progress: ['value'], ring: ['value'], item: ['title'], table: ['columns', 'rows'], chart: ['data'], draw: ['w', 'h', 'shapes'], image: ['src'], code: ['text'], md: ['text'], empty: ['title', 'text'], divider: [], space: []
  };
  const maker = (base, names) => (...a) => { const o = { ...base }; names.forEach((k, i) => { if (a[i] !== undefined) o[k] = a[i]; }); return Object.assign(o, a[names.length]); };
  for (const [t, names] of Object.entries(NAMES)) ui[t] = maker({ t }, names);
  for (const [s, names] of Object.entries({ circle: ['x', 'y', 'r'], rect: ['x', 'y', 'w', 'h'], line: ['x1', 'y1', 'x2', 'y2'], path: ['d'], label: ['x', 'y', 'text'] })) ui[s] = maker({ s: s === 'label' ? 'text' : s }, names);

  // 畫布的起點：把東西一個一個擺上去，最後 doc() 交出去
  chizu.board = () => {
    const nodes = [], edges = [], put = (type, x, y, w, h, data, style) => { nodes.push({ id: 'n' + (nodes.length + 1), type, x, y, w, h, z: nodes.length + 1, data, style }); return 'n' + nodes.length; }, look = (tone) => (tone ? { fill: tone + '-soft', stroke: tone } : { fill: 'surface', stroke: 'line' });
    return { box: (t, x, y, w, h, tone, style) => put('shape', x, y, w, h, { shape: 'round', text: t }, { ...look(tone), ...style }), sticky: (t, x, y, w = 150, h = 110, tone = 'cheese') => put('sticky', x, y, w, h, { text: t }, { fill: tone + '-soft' }), text: (t, x, y, w = 240, size = 16) => put('text', x, y, w, Math.ceil(String(t).split('\n').length * size * 1.5), { text: t }, { fontSize: size }), frame: (title, x, y, w, h) => put('frame', x, y, w, h, { title }, { fill: 'surface', stroke: 'line' }), line: (a, b, label = '') => { edges.push({ id: 'e' + (edges.length + 1), from: { node: a }, to: { node: b }, kind: 'curve', arrow: 'end', color: 'ink-3', label }); }, doc: () => ({ nodes, edges }) };
  };

  // ---- 畫面 ----
  const partOf = (kind, id) => { const d = parts[kind]?.get(id); if (!d) throw new Error(`程式裡沒有 chizu.${kind}('${id}', …)，可是說明書有寫`); return d; };
  const paint = async (x) => { const turn = ++x.turn, tree = await x.def.view(x.me); if (turn === x.turn && live.has(x.me.id)) post({ t: 'paint', inst: x.me.id, tree }); };
  const ACTS = {
    async open({ inst, kind, part, props }) {
      const def = partOf(kind, part), x = { def, turn: 0, me: null };
      x.me = { ...props, id: inst, state: typeof def.state === 'function' ? def.state() : JSON.parse(JSON.stringify(def.state || {})), refresh: () => paint(x), setCfg: (p) => { x.me.cfg = { ...x.me.cfg, ...p }; return ask('me.cfg', inst, p); }, update: (p, o) => { x.me.block = { ...x.me.block, ...p }; return ask('me.update', inst, p, o); } };
      live.set(inst, x); await def.start?.(x.me); await paint(x); return { every: +def.every || 0, watch: Array.isArray(def.watch) ? def.watch : [] };
    },
    async event({ inst, name, value }) { const x = live.get(inst); if (!x) return; const f = x.def.on?.[name]; if (typeof f !== 'function') throw new Error(`按了「${name}」，可是 on 裡沒有寫 ${name}`); await f.call(x.def.on, x.me, value); await paint(x); },
    async set({ inst, props }) { const x = live.get(inst); if (!x) return; Object.assign(x.me, props); await x.def.changed?.(x.me, Object.keys(props)); await paint(x); },
    async tick({ inst }) { const x = live.get(inst); if (!x) return; await x.def.tick?.(x.me); await paint(x); },
    async fresh({ inst }) { const x = live.get(inst); if (!x) return; await (x.def.fresh || x.def.start)?.call(x.def, x.me); await paint(x); },
    drop({ inst }) { const x = live.get(inst); live.delete(inst); x?.def.stop?.(x.me); },
    async config({ value }) { chizu.config = value; for (const x of live.values()) { await (x.def.fresh || x.def.start)?.call(x.def, x.me); await paint(x); } },
    call({ kind, part, args }) { const d = partOf(kind, part); return d[MAIN[kind] || 'run'](...args); },
    ask({ kind, part, name, args }) { const d = partOf(kind, part); return typeof d[name] === 'function' ? d[name](...args) : null; }
  };
  self.onmessage = async ({ data: m }) => {
    if (m.t === 'ping') return send({ t: 'pong' });
    if (m.t === 'reply') { const w = wait.get(m.id); wait.delete(m.id); if (w) { if (m.error !== undefined) w[1](new Error(m.error)); else w[0](m.value); } return; }
    if (m.t === 'start') { chizu.config = m.config; chizu.app = m.app; try { await main(chizu, ui, console); send({ t: 'up', parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, [...v.keys()]])) }); } catch (e) { send({ t: 'fail', ...problem(e) }); } return; }
    if (m.t === 'do') { try { post({ t: 'done', id: m.id, value: await ACTS[m.act](m) }); } catch (e) { send({ t: 'done', id: m.id, ...problem(e) }); } }
  };
  self.addEventListener('unhandledrejection', (e) => { e.preventDefault(); send({ t: 'log', level: 'error', text: `沒有接住的錯誤：${e.reason?.message ?? e.reason}`, ...where(e.reason) }); });
}

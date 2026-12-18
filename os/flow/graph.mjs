import { outputContract } from './structured.mjs'
import { eventFile } from './calendar-file.mjs'
import { transform, validateTransform } from './transforms.mjs'
// Shared by the editor, validation worker, browser host and Node scheduler.
// Only data flows through a wire. Neither configuration nor templates are executable code.
export const kinds = {
  trigger: '手動觸發',
  time: '日期與時間',
  delay: '等待',
  data: '資料映射',
  parse: '解析 JSON',
  switch: '多路分流',
  csv: '解析 CSV',
  filter: '資料篩選',
  sort: '排序',
  aggregate: '統計',
  formatTime: '時區轉換',
  unique: '陣列去重',
  loop: '逐項轉換',
  condition: '條件分支',
  merge: '平行合併',
  approval: '人工確認',
  output: '輸出卡片',
  fail: '終止並回報',
  dice: 'TRPG 擲骰',
  mcp: 'MCP 工具',
  resource: '讀取資源',
  prompt: '提示詞模板',
  memory: '搜尋記憶',
  remember: '保存記憶',
  world: '世界書檢索',
  planner: 'AI 規劃草稿',
  model: 'AI 生成',
  character: '角色回覆',
  game: '跑團存檔進度',
  table: '戰役助理',
  calendar: '日曆文件',
  plans: '生活助手行程',
  agendaFile: '建立日曆檔',
  academy: '語伴學院進度',
  vocabulary: '個人單字本',
  theme: '系統配色',
  device: '裝置狀態',
  sendDevice: '傳送到已配對裝置',
  draft: 'ANGEL.NET 草稿',
  file: '文字文件',
  media: '語音朗讀',
  network: '公開天氣',
  study: '單字練習',
  subflow: '子工作流',
}
export const external = new Set([
  'sendDevice',
  'mcp',
  'resource',
  'prompt',
  'memory',
  'remember',
  'world',
  'model',
  'character',
  'planner',
  'game',
  'table',
  'calendar',
  'plans',
  'academy',
  'vocabulary',
  'theme',
  'device',
  'media',
  'network',
  'subflow',
])
export const irreversible = new Set([
  'sendDevice',
  'mcp',
  'model',
  'character',
  'planner',
  'media',
  'remember',
  'subflow',
])
export const validId = (s) =>
  typeof s === 'string' &&
  /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(s) &&
  !['constructor', 'prototype', '__proto__'].includes(s)
export const newId = (prefix = 'w') => prefix + crypto.randomUUID().replaceAll('-', '')
export const copy = (x) => structuredClone(x)
export function check(ok, why) {
  if (!ok) throw new Error(why)
}
export const size = (x) => JSON.stringify(x)?.length || 0
export function safeData(x, depth = 0) {
  check(depth <= 32, '資料巢狀過深')
  if (typeof x === 'number') check(Number.isFinite(x), '數字超出可用範圍')
  if (typeof x === 'string') {
    check(
      !/\bBearer\s+[\w.+/-]{8,}|[?&](?:key|access_token|api_key|secret)=\S+|\{\{\s*secrets?\b/i.test(x),
      '請移除憑證，改在連接器設定',
    )
  }
  if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) {
      check(
        !/^(?:__proto__|constructor|prototype|authorization|password|secret|secretRef|client_secret|api[_-]?key|(?:access|refresh)?[_-]?token)$/i.test(
          k,
        ),
        '資料含受限欄位',
      )
      safeData(v, depth + 1)
    }
  return x
}
const expression = /\{\{\s*([^{}]*?)\s*\}\}/g
function pathOf(expr) {
  const parts = expr.split('??')[0].trim().split('.')
  check(
    parts.every((p) => validId(p) || /^\d+$/.test(p)) &&
      ['trigger', 'nodes', 'workflow', 'item', 'index', 'character', 'input'].includes(parts[0]),
    '無效變數 ' + expr,
  )
  return parts
}
export function resolve(x, env, budget = { left: 131072 }) {
  const reserve = (value) => {
    budget.left -= size(value)
    check(budget.left >= 0, '展開後資料過大')
    return value
  }
  if (Array.isArray(x)) return x.map((v) => resolve(v, env, budget))
  if (x && typeof x === 'object')
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, resolve(v, env, budget)]))
  if (typeof x !== 'string') return x
  function read(expr) {
    let value = env
    for (const k of pathOf(expr)) value = value != null && Object.hasOwn(value, k) ? value[k] : undefined
    if (value == null && expr.includes('??')) return JSON.parse(expr.slice(expr.indexOf('??') + 2))
    check(value !== undefined, '缺少變數 ' + expr)
    return value
  }
  const matches = [...x.matchAll(expression)]
  if (matches.length === 1 && matches[0][0] === x) return reserve(read(matches[0][1]))
  let length = 0
  return reserve(
    x.replace(expression, (_, expr) => {
      const v = read(expr),
        s = typeof v === 'string' ? v : JSON.stringify(v)
      check((length += s.length) <= 131072, '展開後資料過大')
      return s
    }),
  )
}
export const ceiling = Object.freeze({ steps: 3000, toolCalls: 1000, outputTokens: 131072, seconds: 86400 })
export function runLimits(graph) {
  const entry = graph.limits === undefined ? {} : graph.limits
  check(
    entry &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      Object.keys(entry).every((k) => Object.hasOwn(ceiling, k)),
    '執行上限格式錯誤',
  )
  const limits = { steps: 1000, toolCalls: 100, outputTokens: 8192, seconds: 86400, ...entry }
  for (const [key, value] of Object.entries(limits)) {
    const low = ['steps', 'seconds'].includes(key) ? 1 : 0
    check(
      Number.isSafeInteger(value) && value >= low && value <= ceiling[key],
      '執行上限超出範圍 · ' + key + ' (' + low + '–' + ceiling[key] + ')',
    )
  }
  return limits
}
export const isModelNode = (n) => ['model', 'character', 'planner'].includes(n.type)
export function demand(n, config = n.config) {
  const model = isModelNode(n)
  return {
    steps: 1,
    toolCalls: Number(external.has(n.type) && !model),
    outputTokens: model ? config.maxTokens : 0,
  }
}

export function validateDraft(graph) {
  check(
    graph &&
      size(graph) <= 1048576 &&
      Array.isArray(graph.nodes) &&
      Array.isArray(graph.edges) &&
      graph.nodes.length <= 1000 &&
      graph.edges.length <= 4000,
    '不支援的草稿',
  )
  safeData(graph)
  check(
    typeof graph.name === 'string' &&
      graph.name.length <= 96 &&
      typeof graph.character === 'string' &&
      graph.character.length <= 128,
    '草稿名稱或角色錯誤',
  )
  check(
    graph.variables &&
      typeof graph.variables === 'object' &&
      !Array.isArray(graph.variables) &&
      Object.keys(graph.variables).every(validId),
    '變數名稱請使用英文字母開頭的英數字、底線或短劃線',
  )
  check(Number.isSafeInteger(graph.budget) && graph.budget >= 0, '預算錯誤')
  runLimits(graph)
  const ids = new Set()
  for (const n of graph.nodes) {
    check(
      n &&
        validId(n.id) &&
        !ids.has(n.id) &&
        typeof n.type === 'string' &&
        Object.hasOwn(kinds, n.type) &&
        typeof n.label === 'string' &&
        n.label.length <= 160,
      '節點識別碼、名稱或類型無效',
    )
    check(
      n.config &&
        typeof n.config === 'object' &&
        !Array.isArray(n.config) &&
        Number.isFinite(n.x) &&
        Number.isFinite(n.y) &&
        Math.max(Math.abs(n.x), Math.abs(n.y)) < 10000000,
      '節點配置或座標無效',
    )
    check(!n.group || validId(n.group), '群組無效')
    ids.add(n.id)
  }
  for (const e of graph.edges)
    check(
      e && ids.has(e.from) && ids.has(e.to) && (!e.when || typeof e.when === 'string'),
      '連線指向不存在的節點',
    )
}
export function branches(n) {
  if (n.type === 'condition') return { true: '成立', false: '不成立' }
  if (n.type === 'switch')
    return {
      ...Object.fromEntries(
        (Array.isArray(n.config.cases) ? n.config.cases : [])
          .slice(0, 12)
          .map((v, i) => ['case' + (i + 1), String(v)]),
      ),
      default: '其他',
    }
  return { '': '完成' }
}
// A TABLE brief has one closed data path. It is local, manually started
// and can only emit a preview. Publishing does not grant access to a file.
export function validateArchives(config) {
  const exact = (obj, keys) =>
    obj &&
    typeof obj === 'object' &&
    !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length &&
    keys.every((k) => Object.hasOwn(obj, k))
  check(
    exact(config, ['sources', 'view', 'rules']) &&
      ['recap', 'compare', 'prepare'].includes(config.view) &&
      ['none', 'warmth', 'beacon'].includes(config.rules) &&
      Array.isArray(config.sources) &&
      config.sources.length >= 1 &&
      config.sources.length <= 4,
    '請從戰役助理挑選一至四份公開收藏',
  )
  const seen = new Set()
  for (const s of config.sources) {
    check(
      exact(s, ['id', 'rev', 'stamp', 'blocks']) &&
        typeof s.id === 'string' &&
        /^[a-z0-9_-]{12,64}$/i.test(s.id) &&
        !seen.has(s.id) &&
        Number.isSafeInteger(s.rev) &&
        s.rev > 0 &&
        typeof s.stamp === 'string' &&
        /^[0-9a-f]{64}$/.test(s.stamp) &&
        Array.isArray(s.blocks) &&
        s.blocks.length > 0 &&
        s.blocks.length <= 48 &&
        s.blocks.every(
          (v, i) => Number.isSafeInteger(v) && v >= 0 && v < 65536 && (!i || v > s.blocks[i - 1]),
        ),
      '收藏或段落無效，請重新選擇',
    )
    seen.add(s.id)
  }
  check(config.view !== 'compare' || seen.size > 1, '比較進度至少需要兩份收藏')
}
function checkTablePath(g) {
  const table = g.nodes.find((n) => n.type === 'table')
  if (!table) return
  const trigger = g.nodes.find((n) => n.type === 'trigger'),
    out = g.nodes.find((n) => n.type === 'output')
  check(
    !g.character &&
      g.budget === 0 &&
      g.nodes.length === 3 &&
      trigger &&
      out &&
      !Object.keys(trigger.config).length &&
      !Object.keys(out.config).length &&
      g.edges.length === 2 &&
      g.edges.some((e) => e.from === trigger.id && e.to === table.id && !e.when) &&
      g.edges.some((e) => e.from === table.id && e.to === out.id && !e.when) &&
      !table.retries,
    '公開收藏只可連接手動觸發、戰役助理與輸出卡片，請勿加入角色、外部工具或預算',
  )
  validateArchives(table.config)
}
export function compile(graph, policy = (_node, _graph) => {}) {
  validateDraft(graph)
  checkTablePath(graph)
  const { nodes, edges } = graph
  check(typeof graph.name === 'string' && graph.name.trim() && graph.name.length <= 96, '請填寫工作流名稱')
  check(
    Array.isArray(nodes) &&
      nodes.length > 0 &&
      nodes.length <= 1000 &&
      Array.isArray(edges) &&
      edges.length <= 4000 &&
      size(graph) <= 1048576,
    '工作流大小超出限制',
  )
  const byId = new Map(),
    incoming = new Map(),
    outgoing = new Map(),
    indegree = new Map(),
    order = [],
    levels = new Map()
  for (const n of nodes) {
    check(validId(n.id) && !byId.has(n.id), '節點識別碼無效或重複')
    check(
      Object.hasOwn(kinds, n.type) && n.config && typeof n.config === 'object' && !Array.isArray(n.config),
      '節點類型或設定錯誤',
    )
    check(Number.isFinite(n.x) && Number.isFinite(n.y), '無效的節點位置')
    if (n.timeout != null)
      check(Number.isInteger(n.timeout) && n.timeout >= 1 && n.timeout <= 300, '逾時範圍為 1–300 秒')
    if (n.retries != null)
      check(
        Number.isInteger(n.retries) &&
          n.retries >= 0 &&
          n.retries <= 2 &&
          (!irreversible.has(n.type) || !n.retries),
        '寫入與計費節點禁止重送',
      )
    if (n.type === 'loop') check(Object.hasOwn(n.config, 'template'), '逐項轉換需要轉換模板')
    if (n.type === 'delay' && !String(n.config.seconds).includes('{{'))
      check(
        Number.isInteger(n.config.seconds) && n.config.seconds >= 1 && n.config.seconds <= 82800,
        '等待時間需為 1–82800 秒',
      )
    if (n.type === 'dice' && !String(n.config.sides).includes('{{'))
      check(Number.isInteger(n.config.sides) && n.config.sides >= 2 && n.config.sides <= 100, '骰面為 2–100')
    validateTransform(n.type, n.config)
    if (n.type === 'mcp')
      check(n.config.tool && n.config.signature && typeof n.config.tool === 'string', '請重新綁定工具')
    if (Object.hasOwn(n.config, 'outputSchema') && isModelNode(n)) {
      check(n.type !== 'planner', '規劃節點使用內建格式')
      outputContract(n.config.outputSchema)
    }
    if (['model', 'character', 'planner'].includes(n.type))
      check(
        Number.isSafeInteger(n.config.cost) &&
          n.config.cost > 0 &&
          Number.isSafeInteger(graph.budget) &&
          graph.budget >= 0,
        '請設定模型與預算',
      )
    if (['model', 'character', 'planner'].includes(n.type)) {
      check(
        Number.isInteger(n.config.maxTokens) && n.config.maxTokens >= 1 && n.config.maxTokens <= 2048,
        '輸出 Token 上限為 2048',
      )
      check(
        Number.isFinite(n.config.temperature) && n.config.temperature >= 0 && n.config.temperature <= 2,
        '模型溫度需介於 0–2',
      )
    }
    policy(n, graph)
    byId.set(n.id, n)
    incoming.set(n.id, [])
    outgoing.set(n.id, [])
  }
  const seen = new Set()
  for (const e of edges) {
    const a = byId.get(e.from),
      b = byId.get(e.to),
      key = JSON.stringify([e.from, e.to, e.when || ''])
    check(a && b && a !== b && !seen.has(key), '無效或重複連線')
    check(e.when === 'error' || Object.hasOwn(branches(a), e.when || ''), '請選擇正確的分支')
    seen.add(key)
    incoming.get(e.to).push(e)
    outgoing.get(e.from).push(e)
  }
  const roots = nodes.filter((n) => n.type === 'trigger')
  check(roots.length === 1 && !incoming.get(roots[0].id).length, '需要唯一且沒有前置連線的觸發器')
  for (const [id, list] of incoming) {
    indegree.set(id, list.length)
    if (!list.length) {
      check(id === roots[0].id, id + ' 尚未連線')
      order.push(id)
    }
  }
  for (const id of order) {
    levels.set(id, Math.max(-1, ...incoming.get(id).map((e) => levels.get(e.from))) + 1)
    for (const { to } of outgoing.get(id)) if (!indegree.set(to, indegree.get(to) - 1).get(to)) order.push(to)
  }
  check(order.length === nodes.length, '存在循環，請改用逐項轉換')
  for (const n of nodes) {
    const refs = new Set()
    for (const [, expr] of JSON.stringify({ ...n.config, signature: null }).matchAll(expression)) {
      const path = pathOf(expr)
      if (path[0] === 'nodes') {
        check(path[2] === 'output', '節點引用需要 .output')
        refs.add(path[1])
      }
    }
    if (refs.size) {
      const visited = new Set([n.id])
      for (const id of visited)
        for (const { from } of incoming.get(id)) {
          visited.add(from)
          refs.delete(from)
        }
      check(!refs.size, n.id + ' 只能引用前置節點')
    }
  }
  return { byId, incoming, outgoing, order, levels }
}

export function executeLocal(type, c, env) {
  const value = Object.hasOwn(c, 'value') ? c.value : env.input
  const text = () =>
    typeof value === 'string'
      ? value
      : typeof value?.answer === 'string'
        ? value.answer
        : typeof value?.text === 'string'
          ? value.text
          : JSON.stringify(value, null, 2)
  switch (type) {
    case 'trigger':
      return env.trigger
    case 'approval':
      return env.input
    case 'merge':
      return env.input
    case 'time':
      return {
        iso: new Date().toISOString(),
        local: new Date().toLocaleString('zh-TW', { timeZone: c.zone || 'Asia/Taipei' }),
      }
    case 'parse':
      return safeData(JSON.parse(value))
    case 'data':
    case 'output':
      return value
    case 'draft':
      return { kind: 'angel.draft', text: text() }
    case 'agendaFile':
      return eventFile(c, env.trigger)
    case 'file':
      return {
        kind: 'text',
        name: String(c.name || 'note.txt').replace(/[^\p{L}\d._-]/gu, '_'),
        text: text(),
      }
    case 'unique':
      check(Array.isArray(value), '需要陣列')
      return [...new Set(value)]
    case 'study':
      check(Array.isArray(value) && value.length <= 100, '請提供最多 100 個單字')
      return value.map((word, i) => ({ number: i + 1, word, review: false }))
    case 'loop': {
      check(Array.isArray(value) && value.length <= 100, '逐項轉換僅接受最多 100 筆資料的陣列')
      let total = 0
      return value.map((item, index) => {
        const out = resolve(c.template, { ...env, item, index })
        check((total += size(out)) <= 131072, '轉換結果過大')
        return out
      })
    }
    case 'dice':
      check(Number.isInteger(c.sides) && c.sides >= 2 && c.sides <= 100, '骰面為 2–100')
      return 1 + Math.floor(Math.random() * c.sides)
    case 'switch':
    case 'condition':
    case 'csv':
    case 'filter':
    case 'sort':
    case 'aggregate':
    case 'formatTime':
      return transform(type, c, value)
    case 'fail':
      throw Error(String(c.message || '工作流已終止').slice(0, 160))
    default:
      throw Error('無法在此環境執行 ' + type)
  }
}

export const defaults = {
  switch: { value: '{{trigger.message}}', cases: ['學習', '生活'] },
  csv: { delimiter: ',' },
  filter: { field: '', op: 'exists', right: '' },
  sort: { field: '', direction: 'asc', numeric: false },
  aggregate: { field: '', operation: 'count' },
  formatTime: { value: '{{trigger.timestamp}}', zone: 'Asia/Taipei' },
  game: { save: '' },
  table: { sources: [], view: 'recap', rules: 'none' },
  plans: { days: 1 },
  academy: { language: 'ja' },
  vocabulary: { limit: 20 },
  agendaFile: { title: '單字複習', start: '{{trigger.timestamp}}', offset: 1440, minutes: 20 },
  trigger: {},
  time: { zone: 'Asia/Taipei' },
  delay: { seconds: 2 },
  data: { value: '{{trigger.message}}' },
  condition: { value: '{{input}}', op: 'exists', right: '' },
  loop: { value: ['閱讀', '複習'], template: '{{index}} · {{item}}' },
  approval: { message: '請檢查上一步的結果' },
  dice: { sides: 20 },
  fail: { message: '資料不完整' },
  network: { latitude: 25.04, longitude: 121.56 },
  study: { value: ['朝', '夜'] },
  memory: { query: '{{trigger.message}}' },
  remember: { content: '{{trigger.message}}' },
  world: { query: '{{trigger.message}}', book: '' },
  model: { prompt: '請整理以下資料', cost: 100, maxTokens: 512, temperature: 0.7, provider: '' },
  planner: {
    prompt: '整理閱讀計畫',
    cost: 100,
    maxTokens: 384,
    temperature: 0.2,
    provider: '',
    maxSteps: 6,
    allowed: [],
  },
  character: {
    actor: '',
    share: false,
    prompt: '請自然地回答',
    cost: 100,
    maxTokens: 512,
    temperature: 0.7,
    provider: '',
  },
  file: { name: 'note.txt' },
}
export function makeNode(type, i, config = defaults[type] || {}) {
  return { id: newId('n'), label: kinds[type], type, x: 64 + i * 244, y: 184, config: copy(config) }
}
export function chain(name, ...steps) {
  const nodes = ['trigger', ...steps].map((s, i) =>
    typeof s === 'string' ? makeNode(s, i) : makeNode(s[0], i, s[1]),
  )
  return {
    name,
    nodes,
    edges: nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id })),
    variables: {},
    budget: 0,
    character: '',
  }
}
export const templates = () => [
  chain('我的第一個工作流', ['data', { value: '收到「{{trigger.message}}」' }], 'output'),
  chain(
    '每日晨間簡報',
    'time',
    ['data', { value: '{{input.local}} · {{trigger.message}}' }],
    'approval',
    'output',
  ),
  chain('單字複習清單', 'study', 'file', 'output'),
  chain('七日學習報告', 'academy', ['file', { name: 'study.json' }], 'output'),
  chain('日語學習進度與複習安排', 'academy', 'approval', 'agendaFile', 'output'),
  chain(
    '個人單字複習',
    'vocabulary',
    ['loop', { value: '{{input}}', template: '{{item.word}} · {{item.meaning}}' }],
    ['file', { name: 'vocabulary.txt' }],
    'output',
  ),
  chain('明日複習日曆檔', 'agendaFile', 'output'),
  chain('角色七日行程', ['plans', { days: 7 }], 'output'),
  chain('主題配色匯出', 'theme', ['file', { name: 'theme.json' }], 'output'),
  chain('TRPG 行動檢定', 'dice', 'output'),
  chain('整理重複資料', 'data', 'parse', 'unique', 'output'),
  chain('ANGEL.NET 貼文草稿', 'data', 'draft', 'approval', 'output'),
  chain('行程備份', 'calendar', ['file', { name: 'warmth.ics' }], 'output'),
  chain('今日天氣', 'network', 'output'),
  chain('裝置狀態', 'device', 'output'),
  chain('跑團存檔進度', 'game', 'output'),
  chain('我的記憶海圖', 'memory', 'output'),
  chain('CSV 筆數統計', 'data', 'csv', 'aggregate', 'output'),
  chain('跨時區時間', ['formatTime', { value: '{{trigger.timestamp}}', zone: 'Europe/London' }], 'output'),
  chain('學習時數統計', 'data', 'csv', ['aggregate', { field: '時數', operation: 'sum' }], 'output'),
]

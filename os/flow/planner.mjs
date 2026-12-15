import { chain, check, compile, copy, defaults, makeNode, safeData, templates } from './graph.mjs'

// A model can only propose a draft made from names already present in the
// selected allow-list. It cannot set arguments, grants, schedules or budgets.
const sources = {
  time: /時間|日期|今天|今日|早晨|晨間/,
  memory: /記憶|回憶|記得/,
  world: /世界書|世界觀/,
  calendar: /日程|行程|日曆|課表/,
  network: /天氣|氣溫|溫度|下雨/,
  game: /跑團進度|跑團存檔/,
  device: /設備|裝置/,
}
const actions = {
  model: /摘要|總結|簡報|整理|報告|翻譯/,
  character: /角色|口吻|人格/,
  draft: /貼文|草稿|動態/,
  file: /文件|檔案|下載|筆記/,
  media: /朗讀|語音/,
}
export const choices = [...Object.keys(sources), ...Object.keys(actions)]
export function proposed(name, steps, catalog = [], limit = 8) {
  check(Array.isArray(steps) && steps.length > 0 && steps.length <= Math.min(12, limit), '規劃步數無效')
  check(
    steps.every(
      (step) => typeof step === 'string' && (choices.includes(step) || catalog.some((t) => t.id === step)),
    ),
    '規劃包含未授權工具',
  )
  check(steps.filter((step) => !choices.includes(step)).length <= 3, '每份規劃最多三個 MCP 工具')
  const graph = chain(String(name).slice(0, 80)),
    root = graph.nodes[0]
  const reads = steps.filter((step) => Object.hasOwn(sources, step) || !choices.includes(step)),
    tail = steps.filter((step) => Object.hasOwn(actions, step))
  let previous = root
  function add(node, from) {
    graph.nodes.push(node)
    graph.edges.push({ from: from.id, to: node.id })
    return node
  }
  const branches = reads.map((type, i) => {
    const tool = catalog.find((t) => t.id === type)
    const node = tool
      ? makeNode('mcp', 1, { tool: tool.id, signature: tool.signature, args: {} })
      : makeNode(type, 1)
    if (tool) node.label = tool.name
    node.y += 144 * (i - (reads.length - 1) / 2)
    return add(node, root)
  })
  if (branches.length === 1) previous = branches[0]
  if (branches.length > 1) {
    previous = makeNode('merge', 2)
    graph.nodes.push(previous)
    for (const b of branches) graph.edges.push({ from: b.id, to: previous.id })
  }
  let col = reads.length > 1 ? 3 : reads.length ? 2 : 1
  for (const type of [...tail, 'approval', 'output']) {
    const node = makeNode(type, col++)
    if (type === 'model') node.config.prompt = '請根據收到的資料完成以下任務，缺少資料請明確指出。' + name
    previous = add(node, previous)
  }
  compile(graph)
  return graph
}
export function naturalDraft(text) {
  check(typeof text === 'string' && text.length <= 300, '請使用 300 字內的描述')
  const template = templates().find((g) => text === g.name)
  if (template) return template
  const steps = choices.filter((k) => (sources[k] || actions[k]).test(text))
  check(steps.length, '請描述需要的資料或輸出，例如「整理今日行程和天氣簡報」')
  return proposed(text, steps)
}
export function planPrompt(c, available = choices) {
  check(
    Array.isArray(c.allowed) &&
      c.allowed.length <= 20 &&
      Number.isInteger(c.maxSteps) &&
      c.maxSteps >= 1 &&
      c.maxSteps <= 12,
    '請設定規劃範圍與步數',
  )
  return (
    '只輸出一個 JSON 字串陣列作為待審查計畫，列出完成任務需要的工具 ID。最多 ' +
    c.maxSteps +
    ' 步，最多三個外部 MCP 工具。不得提供參數或執行任何操作。允許的 ID 為 ' +
    JSON.stringify([...available, ...c.allowed]) +
    '。任務：' +
    c.prompt
  )
}
export function parsePlan(answer, c, catalog, available = choices) {
  const steps = safeData(JSON.parse(answer.replace(/^```(?:json)?\s*|\s*```$/g, '')))
  const allowed = catalog.filter((t) => c.allowed.includes(t.id))
  check(
    Array.isArray(steps) && steps.every((k) => available.includes(k) || allowed.some((t) => t.id === k)),
    '目前環境不支援此規劃',
  )
  return proposed(c.prompt, steps, allowed, c.maxSteps)
}
export function roundtable() {
  const graph = chain('AI 圓桌會議')
  const [start] = graph.nodes
  const branch = ['整理支持此提案的理由與證據', '找出風險與需要查證的部分'].map((prompt, i) => {
    const node = makeNode('character', 1, { ...defaults.character, prompt })
    node.label = i ? '審查角色' : '研究角色'
    node.y += i ? 76 : -76
    graph.nodes.push(node)
    graph.edges.push({ from: start.id, to: node.id })
    return node
  })
  const merge = makeNode('merge', 2),
    review = makeNode('character', 3, {
      ...defaults.character,
      prompt: '整合雙方意見，分開列出事實、推測與待確認項目。',
    })
  review.label = '主控角色'
  graph.nodes.push(merge, review)
  for (const b of branch) graph.edges.push({ from: b.id, to: merge.id })
  graph.edges.push({ from: merge.id, to: review.id })
  let prev = review
  for (const type of ['approval', 'output']) {
    const node = makeNode(type, graph.nodes.length - 1)
    graph.nodes.push(node)
    graph.edges.push({ from: prev.id, to: node.id })
    prev = node
  }
  return copy(graph)
}

// Two independently configured model nodes. The review receives only the
// original task and the validated proposal. It can direct a branch but can
// never approve an operation, grant permissions or call a tool on its own.
export function studyReview() {
  const g = chain('學習計畫與覆核', 'model', 'data', 'model', 'condition')
  const [, author, packet, review, decision] = g.nodes
  author.label = '安排複習'
  author.config.prompt =
    '根據提供的學習內容規劃明天的複習，列出 1 到 5 個具體任務及總分鐘數，不要自行增加缺少的學習項目。'
  author.config.outputSchema = {
    type: 'object',
    additionalProperties: false,
    required: ['tasks', 'minutes'],
    properties: {
      tasks: {
        type: 'array',
        minItems: 1,
        maxItems: 5,
        items: { type: 'string', minLength: 1, maxLength: 300 },
      },
      minutes: { type: 'integer', minimum: 1, maximum: 180 },
    },
  }
  packet.label = '核對原始需求'
  packet.config.value = { goal: '{{trigger.message}}', proposal: '{{input.data}}' }
  review.label = '覆核計畫'
  review.config.prompt =
    '檢查計畫是否只包含已提供的學習內容，是否符合可用時間。若缺少資料或不合適，將 valid 設為 false，並在 note 具體說明。'
  review.config.temperature = 0.1
  review.config.outputSchema = {
    type: 'object',
    additionalProperties: false,
    required: ['valid', 'note'],
    properties: { valid: { type: 'boolean' }, note: { type: 'string', minLength: 1, maxLength: 360 } },
  }
  decision.label = '資料足夠'
  decision.config = { value: '{{input.data.valid}}', op: 'eq', right: true }
  const result = makeNode('data', 5, {
    value: {
      plan: '{{nodes.' + author.id + '.output.data}}',
      note: '{{nodes.' + review.id + '.output.data.note}}',
    },
  })
  const approve = makeNode('approval', 6, { message: '請對照自己的學習內容、時間與覆核意見再確認計畫。' })
  const out = makeNode('output', 7)
  const revise = makeNode('output', 5, { value: '需要補充 · {{nodes.' + review.id + '.output.data.note}}' })
  result.label = '待確認計畫'
  revise.label = '需要補充'
  result.y = approve.y = out.y = 104
  revise.y = 264
  g.nodes.push(result, approve, out, revise)
  g.edges.push(
    { from: decision.id, to: result.id, when: 'true' },
    { from: result.id, to: approve.id },
    { from: approve.id, to: out.id },
    { from: decision.id, to: revise.id, when: 'false' },
  )
  return g
}

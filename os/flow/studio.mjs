import { outputContract } from './structured.mjs'
import { eventSources } from './events.mjs'
import { impacts, health, renderReport, describeSchemas } from './diagnostics.mjs'
import { difference, applyChanges } from './changes.mjs'
import { requested, importSkill, exportSkill, portable } from './skills.mjs'
import { resourceFields } from './resources.mjs'
import { naturalDraft, roundtable, studyReview } from './planner.mjs'
import { selector, catalogHtml, star, isFavorite, toggleFavorite } from './library.mjs'
import { quickFields, readQuickFields } from './fields.mjs'
import {
  branches,
  kinds,
  copy,
  newId,
  chain,
  templates,
  makeNode,
  compile,
  check,
  irreversible,
  external,
  safeData,
  validId,
  runLimits,
  ceiling,
  demand,
} from './graph.mjs'
import { esc, icon, glyph, button as btn, ib, pretty, $, option, field, download, states } from './ui.mjs'
import { canvas } from './canvas.mjs'
import { identity } from './registry.mjs'
import { trpgSaves, saveAngelDraft } from './applications.mjs'
import { api, local, boot, db, runtime, currentOwner, archiveAPI, previewBrief, previewCalendar } from './browser.mjs'

const libraryTemplates = () => [
  ...templates(),
  roundtable(),
  chain('AI 任務規劃', 'planner', 'output'),
  studyReview(),
]
const M = window.WMCP,
  modal = $('#modal')
const app = { graph: null, run: null, undo: [], redo: [], change, commit, inspect, add }
let backend = local,
  project,
  board,
  catalog = [],
  people = [],
  providers = [],
  tab = 'runs',
  dirty = false,
  persistTimer,
  saveChain = Promise.resolve(),
  toastTimer,
  editSerial = 0,
  debugKey = '',
  selectedRun,
  pendingAction = false
let browserProviders = []
let panelPending = false,
  panelTimer,
  rawEdited = false,
  traceRun,
  refresh = 0,
  refreshing = false,
  editorVisible = !document.hidden
const views = new Map()
const selected = () => board.node([...board.selected][0])
const time = (t) => new Date(t).toLocaleString('zh-TW', { hour12: false })
const mobile = () => matchMedia('(max-width:940px)').matches
function toast(message) {
  clearTimeout(toastTimer)
  let target = $('#toast')
  if (modal.open) {
    target = $('#notice')
    target.hidden = false
    target.textContent = message
    return
  }
  target.hidden = false
  target.textContent = message
  toastTimer = setTimeout(() => (target.hidden = true), 3500)
}
let confirmation,
  confirmationTimer,
  dialogGeneration = 0
function forgetConfirmation() {
  clearTimeout(confirmationTimer)
  confirmation?.dispose?.()
  if (confirmation || $('#modal [data-task-screen]')) {
    confirmation = undefined
    $('#dialogbody').replaceChildren()
  }
  dialogGeneration++
}
function invalidateConfirmation(view) {
  if (confirmation !== view) return
  clearTimeout(confirmationTimer)
  view.token = ''
  view.dispose?.()
  const submit = $('#modal [data-action=approve]')
  if (submit) submit.disabled = true
  $('#reviewAgain').hidden = false
  $('#reviewUntil').textContent = '這次確認已失效。請重新核對參數與輸入。'
}
function hideConfirmation() {
  dialogGeneration++
  if (confirmation || inTasks()) close()
}
window.addEventListener('pagehide', hideConfirmation)
document.addEventListener('yw:owner-leaving', () => {
  close()
  $('#dialogbody').replaceChildren()
})
window.addEventListener('storage', () => {
  if (!currentOwner()) hideConfirmation()
})
document.addEventListener('visibilitychange', () => {
  if (!currentOwner()) hideConfirmation()
  else if (confirmation && confirmation.due <= performance.now()) invalidateConfirmation(confirmation)
})
function show(title, html) {
  forgetConfirmation()
  $('#modal h2').textContent = title
  $('#dialogbody').innerHTML = '<p id="notice" class="danger" role="alert" hidden></p>' + html
  if (!modal.open) modal.showModal()
}
function forgetKey() {
  const el = $('#modal #key')
  if (el) el.value = ''
}
modal.addEventListener('cancel', forgetKey)
modal.addEventListener('close', () => {
  if (!modal.open) {
    bindingReview = null
    forgetConfirmation()
  }
})
function close() {
  forgetConfirmation()
  forgetKey()
  modal.close()
  $('#library').classList.remove('open')
  $('#inspector').classList.remove('open')
}
function failure(e) {
  toast(e?.message || String(e))
}
function initial() {
  const g = chain('每日生活助手', 'time', 'data', 'merge', 'output')
  const [a, b, c, d, e] = g.nodes
  b.y -= 76
  c.y += 76
  c.x = b.x
  d.x -= 244
  e.x -= 244
  if (mobile()) {
    const positions = [
      [120, 0],
      [0, 146],
      [244, 146],
      [120, 292],
      [120, 438],
    ]
    g.nodes.forEach((n, i) => {
      ;[n.x, n.y] = positions[i]
    })
  }
  b.label = '現在時間'
  c.label = '今日計畫'
  d.label = '合併資訊'
  e.label = '生活簡報'
  g.edges = [
    [a, b],
    [a, c],
    [b, d],
    [c, d],
    [d, e],
  ].map(([from, to]) => ({ from: from.id, to: to.id }))
  e.config.value = '{{input.0.local}} · {{input.1}}'
  return g
}
function setSaved(t) {
  $('#saved').textContent = t
}
function mark() {
  dirty = true
  editSerial++
  setSaved('儲存中…')
  clearTimeout(persistTimer)
  persistTimer = setTimeout(() => save().catch(failure), 480)
}
function commit(before) {
  const undo = difference(app.graph, before)
  if (!Object.keys(undo).length) {
    if (!dirty) setSaved('已儲存')
    return
  }
  app.undo.push(undo)
  if (app.undo.length > 60) app.undo.shift()
  app.redo.length = 0
  updateImpact()
  mark()
  board.draw()
}
function change(fn) {
  const old = copy(app.graph)
  fn(app.graph)
  commit(old)
}
function historyStep(which) {
  if (!app[which].length) return
  const next = applyChanges(app.graph, app[which].at(-1))
  app[which === 'undo' ? 'redo' : 'undo'].push(difference(next, app.graph))
  app[which].pop()
  app.graph = next
  updateImpact()
  $('#name').value = app.graph.name
  board.select(null, false, false)
  mark()
}
async function save() {
  clearTimeout(persistTimer)
  saveChain = saveChain
    .catch(() => {})
    .then(async () => {
      if (!dirty) return
      const serial = editSerial
      const target = project,
        graph = copy(app.graph),
        delta = difference(target.graph, graph)
      if (Object.keys(delta).length) {
        const saved = await backend.patch(target.id, delta, target.revision)
        if (target !== project) return
        project = { ...target, ...saved, graph }
      }
      if (serial === editSerial) {
        dirty = false
        setSaved('已儲存')
      }
    })
    .catch((e) => {
      setSaved('未儲存')
      if (/另一個視窗已更新/.test(e.message) && !modal.open) {
        show(
          '草稿版本衝突',
          '<p>另一個視窗已更新工作流。另存副本會保留目前編輯，原有工作流不受影響。</p><div class="row wrap">' +
            btn('saveCopy', '另存副本', 'copy', 'primary') +
            btn('reloadDraft', '捨棄本頁修改並重載') +
            '</div>',
        )
      }
      throw e
    })
  return saveChain
}
async function load(f) {
  if (project && board) views.set(project.id, board.visibleArea())
  refresh++
  close()
  project = f
  app.graph = copy(f.graph)
  app.run = null
  selectedRun = null
  traceRun = null
  app.undo = []
  app.redo = []
  dirty = false
  editSerial++
  $('#name').value = f.graph.name
  localStorage.setItem('warmth.flow.last.' + db.scope + (backend === local ? '' : '-worker'), f.id)
  setSaved('已儲存')
  board.select(null, false, false)
  board.restore(views.get(f.id))
  updateImpact()
  debugKey = ''
  await debug()
}
async function create(graph) {
  await save()
  await load(await backend.save(newId(), graph))
}
function validateGraph() {
  if (!window.Worker) return Promise.resolve(compile(app.graph))
  return new Promise((yes, no) => {
    const worker = new Worker(new URL('./validate-worker.mjs', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => {
      worker.terminate()
      no(Error('驗證逾時'))
    }, 6000)
    worker.onmessage = (e) => {
      clearTimeout(timer)
      worker.terminate()
      e.data.ok ? yes() : no(Error(e.data.error))
    }
    worker.onerror = () => {
      clearTimeout(timer)
      worker.terminate()
      no(Error('驗證器無法載入'))
    }
    worker.postMessage({ graph: app.graph })
  })
}
async function publish() {
  await validateGraph()
  await save()
  project = await backend.publish(project.id, project.revision)
  setSaved('已發布 v' + project.versions.length)
  toast('已發布 v' + project.versions.length)
  updateCatalog().catch(failure)
  inspect(false)
}
let libraryLimit = 60
const starScope = () => db.scope + (backend === local ? '.local' : '.host')
let healthDownload,
  bindingReview,
  problemFlows = new Set(),
  publishedProblems = new Map()
function updateImpact() {
  const flag = $('#affected')
  if (!project || !app.graph) return
  const draft = impacts([{ id: project.id, graph: app.graph, versions: [] }], catalog)
  const key = project.id
  const other = problemFlows.size - Number(problemFlows.has(key))
  const total = draft.length + (publishedProblems.get(key) || 0)
  flag.hidden = !total && !other
  flag.textContent = total
    ? '核對 ' + total + ' 個工具綁定'
    : other
      ? '其他 ' + other + ' 個流程需要檢查'
      : ''
}
function trackImpacts(flows, schedules = []) {
  const changes = impacts(flows, catalog, schedules)
  problemFlows = new Set(changes.map((r) => r.flow))
  publishedProblems = new Map()
  for (const r of changes)
    if (r.version) publishedProblems.set(r.flow, (publishedProblems.get(r.flow) || 0) + 1)
  updateImpact()
  return changes
}
async function diagnostics() {
  await save()
  const inBrowser = backend === local
  const [rows, flows, schedules, tools] = await Promise.all([
    inBrowser ? M.servers() : backend.list('servers'),
    backend.list('flows'),
    backend.list('schedules'),
    backend.tools(),
  ])
  catalog = tools
  library()
  const changes = trackImpacts(flows, schedules)
  const info = health(rows, inBrowser)
  healthDownload = {
    mode: inBrowser ? 'device' : 'host',
    generated: new Date().toISOString(),
    services: info,
    registered: catalog.length,
    affectedNodes: changes.length,
  }
  show('開發者控制台', renderReport({ rows, health: info, impacts: changes, local: inBrowser, catalog }))
  const input = $('#schemaQuery')
  input.oninput = () => ($('#schemaOutput').innerHTML = describeSchemas(catalog, input.value))
  input.oninput()
}
async function updateCatalog() {
  const active = backend
  const tools = await active.tools()
  if (backend !== active) return
  catalog = tools
  library()
  const [flows, schedules] = await Promise.all([active.list('flows'), active.list('schedules')])
  if (backend === active) trackImpacts(flows, schedules)
}
function library() {
  updateImpact()
  $('#catalog').innerHTML = catalogHtml({
    scope: starScope(),
    category: $('#category').value,
    query: $('#search').value,
    catalog,
    local: backend === local,
    models: providers.length,
    limit: libraryLimit,
  })
}
function add(id, p) {
  if (id === 'table') {
    void briefInput().catch(failure)
    return
  }
  let n
  if (id.startsWith('tool:')) {
    const t = catalog.find((t) => t.id === id.slice(5))
    check(t, '找不到工具')
    const args = {}
    for (const [k, s] of Object.entries(t.schema?.properties || {}))
      if (s.default != null) args[k] = s.default
    n = makeNode('mcp', 0, { tool: t.id, signature: t.signature, args })
    n.label = t.name
  } else {
    check(Object.hasOwn(kinds, id), '無效節點')
    check(id !== 'trigger' || !app.graph.nodes.some((n) => n.type === 'trigger'), '只能有一個觸發器')
    n = makeNode(id, 0)
    if (backend !== local && ['model', 'planner'].includes(id) && providers.length) {
      const p = providers[0]
      n.config.provider = p.id
      n.config.cost = p.minimumCost
      n.config.maxTokens = Math.min(n.config.maxTokens, p.maxTokens)
    }
  }
  insertNode(n, p)
}
function insertNode(n, p) {
  const prev = selected()
  Object.assign(n, p || (prev ? { x: prev.x + 260, y: prev.y } : board.center()))
  while (app.graph.nodes.some((v) => Math.abs(v.x - n.x) < 202 && Math.abs(v.y - n.y) < 106)) n.y += 126
  change((g) => {
    g.nodes.push(n)
    if (!p && prev && n.type !== 'trigger')
      g.edges.push({
        from: prev.id,
        to: n.id,
        when:
          Object.keys(branches(prev)).find((k) => !g.edges.some((e) => e.from === prev.id && e.when === k)) ||
          (prev.type === 'switch' ? 'default' : prev.type === 'condition' ? 'true' : ''),
      })
  })
  close()
  board.select(n.id, false, false)
  if (!p) board.fit()
}
function removeNodes() {
  change((g) => {
    g.nodes = g.nodes.filter((n) => !board.selected.has(n.id))
    g.edges = g.edges.filter((e) => !board.selected.has(e.from) && !board.selected.has(e.to))
  })
  close()
  board.select(null, false, false)
}
function cloneSelection() {
  const map = new Map(
    [...board.selected].filter((id) => board.node(id)?.type !== 'trigger').map((id) => [id, newId('n')]),
  )
  check(map.size, '無法複製觸發器')
  change((g) => {
    for (const [old, id] of map) {
      const n = copy(board.node(old))
      n.id = id
      n.y += 144
      n.group = null
      n.config = JSON.parse(
        JSON.stringify(n.config).replace(
          /nodes\.([\w-]+)\./g,
          (_, key) => 'nodes.' + (map.get(key) || key) + '.',
        ),
      )
      g.nodes.push(n)
    }
    g.edges.push(
      ...g.edges
        .filter((e) => map.has(e.from) && map.has(e.to))
        .map((e) => ({ ...e, from: map.get(e.from), to: map.get(e.to) })),
    )
  })
  board.selected.clear()
  map.forEach((id) => board.selected.add(id))
  board.draw()
  inspect(false)
}
const roleSelect = () =>
  '<label>執行角色<select id="character">' +
  option('', '本人 · 未指定角色', app.graph.character) +
  people.map((c) => option(c.id, c.name, app.graph.character)).join('') +
  (app.graph.character && !people.some((c) => c.id === app.graph.character)
    ? option(app.graph.character, '未載入的角色', app.graph.character)
    : '') +
  '</select></label>'
const checkField = (key, label, on) =>
  '<label class="check"><input id="' +
  key +
  '" type="checkbox" ' +
  (on ? 'checked' : '') +
  '>' +
  esc(label) +
  '</label>'
function jsonField(key, title, value) {
  return (
    '<label>' +
    esc(title) +
    '<textarea class="json" id="' +
    key +
    '" spellcheck="false">' +
    pretty(value) +
    '</textarea></label>'
  )
}
function editor(t, args) {
  return Object.entries(t.schema?.properties || {})
    .slice(0, 100)
    .map(([k, raw]) => {
      const s = raw && typeof raw === 'object' ? raw : {}
      const val = args[k],
        title = k + (Array.isArray(t.schema.required) && t.schema.required.includes(k) ? ' *' : ''),
        attr = ' data-arg="' + esc(k) + '" data-type="' + esc(s.type) + '"'
      let html
      if ((Array.isArray(s.enum) && s.enum.length <= 100) || s.type === 'boolean')
        html =
          '<select' +
          attr +
          '>' +
          option('', '未填寫') +
          (Array.isArray(s.enum) ? s.enum.slice(0, 100) : [true, false])
            .map((v) => option(JSON.stringify(v), String(v), JSON.stringify(val)))
            .join('') +
          '</select>'
      else if (['object', 'array'].includes(s.type))
        html = '<textarea' + attr + ' class="json">' + (val == null ? '' : pretty(val)) + '</textarea>'
      else
        html =
          '<input' +
          attr +
          ' type="text" list="variables" value="' +
          esc(val) +
          '" placeholder="' +
          esc(s.type || 'string') +
          '">'
      return (
        '<label>' +
        esc(title) +
        html +
        '<small>' +
        esc(String(s.description || '').slice(0, 140)) +
        '</small></label>'
      )
    })
    .join('')
}
const limitLabels = {
  steps: '總步數',
  toolCalls: '工具與外部操作次數',
  outputTokens: '模型輸出 Token',
  seconds: '最長時間（秒）',
}
function editLimits(graph) {
  const limits = runLimits(graph)
  return (
    '<details id="limits"><summary>執行上限</summary>' +
    Object.entries(limits)
      .map(([name, value]) =>
        field(
          'cap-' + name,
          limitLabels[name],
          value,
          'number',
          'step="1" min="' + (['steps', 'seconds'].includes(name) ? 1 : 0) + '" max="' + ceiling[name] + '"',
        ),
      )
      .join('') +
    '<p class="muted">重試也計次。時間包含暫停和審批。按每個模型節點的最大輸出預留 Token，與實際用量分開記錄。</p></details>'
  )
}
function readLimits() {
  return runLimits({
    limits: Object.fromEntries(Object.keys(ceiling).map((k) => [k, $('#cap-' + k).valueAsNumber])),
  })
}
function showLimits(graph, usage) {
  const limits = runLimits(graph)
  const expected = graph.nodes.reduce((all, n) => {
    for (const [k, num] of Object.entries(demand(n))) all[k] = (all[k] || 0) + num
    return all
  }, {})
  const used = usage || expected
  const over = !usage && Object.keys(used).some((k) => used[k] > limits[k])
  return (
    '<details><summary>執行上限 · ' +
    limits.seconds +
    ' 秒</summary><small>' +
    (usage ? '已預留／上限' : '全部分支、不含重試的估算／上限') +
    '</small><ul>' +
    ['steps', 'toolCalls', 'outputTokens']
      .map((k) => '<li>' + limitLabels[k] + ' ' + used[k] + ' / ' + limits[k] + '</li>')
      .join('') +
    '</ul></details>' +
    (over ? '<p class="danger">部分路徑可能超出上限。超額節點會在呼叫前停止。</p>' : '')
  )
}
function inspect(open = true) {
  if (!board) return
  panelPending = false
  rawEdited = false
  clearTimeout(panelTimer)
  const side = $('#inspector'),
    n = selected(),
    g = app.graph
  const head = (name) =>
    '<div class="heading"><h2>' + name + '</h2>' + btn('close', '關閉', '', 'mobile') + '</div>'
  if (open && mobile()) {
    $('#library').classList.remove('open')
    side.classList.add('open')
  }
  if (!n) {
    side.innerHTML =
      head('工作流設定') +
      '<div class="row">' +
      glyph('merge') +
      '<div><b>' +
      g.nodes.length +
      ' 個節點 · ' +
      g.edges.length +
      ' 條連線</b><br><small>' +
      (project.versions.length ? '最新發布 v' + project.versions.length : '尚未發布') +
      '</small></div></div>' +
      (backend === local ? roleSelect() : '<p>主機不讀取瀏覽器的角色或私人記憶。</p>') +
      field('budget', '單次預算上限 · 虹幣估算', g.budget, 'number', 'min="0"') +
      editLimits(g) +
      jsonField('variables-json', '工作流變數 · JSON', g.variables) +
      '<div class="actions">' +
      btn('applyGraph', '套用設定', '', 'primary') +
      btn('versions', '版本紀錄') +
      '</div><details open><summary>操作指南</summary><p class="muted">拖曳節點到畫布，從右側圓點拉到下一個節點。點線可移除。選取節點再按節點庫項目，會自動接上下一步。</p></details><p class="muted">Shift 框選 · ⌘ / Ctrl Z 撤銷<br>⌘ / Ctrl D 複製 · Delete 移除</p>'
    return
  }
  const t = catalog.find((t) => t.id === n.config.tool)
  const inbound = new Map(),
    names = new Map()
  for (const e of g.edges) {
    if (!inbound.has(e.to)) inbound.set(e.to, [])
    inbound.get(e.to).push(e.from)
  }
  const ancestors = new Set([n.id])
  for (const id of ancestors) for (const other of inbound.get(id) || []) ancestors.add(other)
  for (const node of g.nodes) names.set(node.id, node.label)
  const refs = [
    '{{trigger.message}}',
    '{{trigger.timestamp}}',
    '{{input}}',
    '{{workflow.run_id}}',
    ...Object.keys(g.variables).map((k) => '{{workflow.variables.' + k + '}}'),
    ...g.nodes
      .filter((v) => v.id !== n.id && ancestors.has(v.id))
      .flatMap((v) => {
        const base = '{{nodes.' + v.id + '.output'
        const keys = Object.keys(v.config.outputSchema?.properties || {})
          .filter(validId)
          .slice(0, 30)
        return [base + '}}', ...keys.map((k) => base + '.data.' + k + '}}')]
      }),
  ]
  const fields = Object.keys(t?.schema?.properties || {})
  const inline =
    n.type === 'mcp' && t?.signature === n.config.signature && fields.length > 0 && fields.length <= 100
  const links = g.edges.filter((e) => e.from === n.id)
  let attrs = ''
  if (n.type === 'mcp')
    attrs =
      '<p class="muted">' +
      esc(t?.source || '未連線') +
      '</p>' +
      (t?.signature !== n.config.signature
        ? '<p class="danger">工具不可用或已變更。</p>' +
          (t ? btn('rebind', '檢查新格式', '', 'secondary') : '')
        : '') +
      (inline ? editor(t, n.config.args || {}) : jsonField('args', '工具參數 · JSON', n.config.args))
  else if (['model', 'character', 'planner'].includes(n.type))
    attrs =
      '<label>模型<select id="provider">' +
      option('', backend === local ? '沿用餘溫設定' : '沿用主機預設') +
      providers.map((p) => option(p.id, p.name + ' · ' + p.model, n.config.provider)).join('') +
      '</select></label><label>任務提示詞<textarea id="prompt">' +
      esc(n.config.prompt) +
      '</textarea></label>' +
      field('temperature', 'Temperature', n.config.temperature, 'number', 'step=".1"') +
      field('tokens', '最大輸出 Token', n.config.maxTokens, 'number') +
      (backend === local && window.top.YWLen?.lens
        ? '<label>官方模型計費<select id="walletMode">' +
          option('', '背景額度 · 不扣虹幣') +
          window.top.YWLen.lens
            .map((t) => option(t.id, t.name + ' · 最多 ' + t.rc + ' 虹幣', n.config.wallet))
            .join('') +
          '</select></label><small>付費選項僅供官方一般模型，每次執行前需確認。自備模型由供應商計費。</small>'
        : '') +
      field('cost', '預留上限 · 虹幣', n.config.cost, 'number', n.config.wallet ? 'readonly' : '') +
      (n.type === 'planner'
        ? ''
        : '<details ' +
          (n.config.outputSchema ? 'open' : '') +
          '><summary>結構化輸出</summary><label>JSON Schema · 留空使用文字<textarea class="json" id="outputSchema" spellcheck="false" placeholder=\'{"type":"object","properties":{"summary":{"type":"string"}},"required":["summary"],"additionalProperties":false}\'>' +
          (n.config.outputSchema ? pretty(n.config.outputSchema) : '') +
          '</textarea></label><small>下游使用 {{input.data.summary}} 取得欄位。輸出不符時中止此分支。</small></details>') +
      (n.type === 'character'
        ? '<label>指定角色<select id="actor">' +
          option('', '沿用工作流角色') +
          people.map((p) => option(p.id, p.name, n.config.actor)).join('') +
          '</select></label>' +
          checkField('share', '允許分享此節點的輸入給指定角色', n.config.share)
        : '') +
      (n.type === 'planner'
        ? field('maxSteps', '最大規劃步數 · 1–12', n.config.maxSteps, 'number') +
          '<details><summary>可建議的外部工具</summary>' +
          catalog
            .slice(0, 100)
            .map(
              (t) =>
                '<label class="check"><input type="checkbox" data-allow="' +
                esc(t.id) +
                '" ' +
                (n.config.allowed?.includes?.(t.id) ? 'checked' : '') +
                '>' +
                esc(t.source + ' · ' + t.name) +
                '</label>',
            )
            .join('') +
          '</details>'
        : '')
  else if (n.type === 'resource' && n.config.template)
    attrs =
      '<p class="muted">' +
      esc(n.config.template) +
      '</p>' +
      Object.keys(resourceFields(n.config.template))
        .map(
          (k) =>
            '<label>' +
            esc(k) +
            '<input type="text" data-param="' +
            esc(k) +
            '" list="variables" value="' +
            esc(n.config.params?.[k]) +
            '"></label>',
        )
        .join('')
  else if (n.type === 'game') {
    let saves = [],
      notice = '請先在「跑團」建立存檔。'
    try {
      if (currentOwner()) saves = trpgSaves()
    } catch (e) {
      notice = e.message
    }
    attrs =
      '<label>跑團存檔<select id="savegame">' +
      option('', '選擇本機存檔') +
      saves.map((s) => option(s.id, s.title + ' · ' + s.visited + ' 場景', n.config.save)).join('') +
      '</select></label><p class="muted">' +
      (saves.length ? '僅讀取進度統計，限單一存檔的本機流程。' : esc(notice)) +
      '</p>'
  } else if (n.type === 'table') {
    attrs =
      '<p>使用選取的 ' +
      (Array.isArray(n.config.sources) ? n.config.sources.length : 0) +
      ' 份戰役收藏，啟動後需逐次核准。限本機手動流程。</p>' +
      btn('briefEdit', '重選公開段落', 'file', 'secondary', n.id)
  } else if (quickFields(n.type, n.config)) attrs = quickFields(n.type, n.config)
  else if (Object.keys(n.config).length) attrs = jsonField('config', '設定 · JSON', n.config)
  else
    attrs =
      '<p class="muted">' +
      (n.type === 'trigger' ? '執行時輸入訊息，或在「排程」設定自動觸發。' : '自動接收前置節點的輸出。') +
      '</p>'
  side.innerHTML =
    head('節點設定') +
    '<div class="row">' +
    glyph(n.type) +
    '<div><small class="eyebrow">' +
    esc(n.type.toUpperCase()) +
    '</small><h3>' +
    kinds[n.type] +
    '</h3></div></div>' +
    field('label', '節點名稱', n.label) +
    '<fieldset id="quick">' +
    attrs +
    '</fieldset>' +
    '<datalist id="variables">' +
    refs.map((v) => option(v, v)).join('') +
    '</datalist>' +
    '<details><summary>引用變數與前置輸出</summary><small>點一下複製，或拖到文字欄位。可加 ?? 與 JSON 預設值。</small>' +
    refs
      .map(
        (ref) =>
          '<button draggable="true" title="' +
          esc(ref) +
          '" class="ellipsis" data-action="copyRef" data-id="' +
          esc(ref) +
          '">' +
          esc(
            ref.startsWith('{{nodes.')
              ? names.get(ref.split('.')[1]) +
                  (ref.includes('.output.data.') ? ' · ' + ref.split('.output.data.')[1].slice(0, -2) : '')
              : ref,
          ) +
          '</button>',
      )
      .join('') +
    '</details>' +
    '<details><summary>執行與錯誤處理</summary>' +
    field('timeout', '逾時秒數', n.timeout || 30, 'number') +
    (!irreversible.has(n.type)
      ? field('retries', '暫時性錯誤重試 · 0–2', n.retries || 0, 'number')
      : '<small>不自動重送此節點</small>') +
    checkField('breakpoint', '執行前中斷', n.breakpoint) +
    jsonField('raw', '進階設定 · 完整 JSON', n.config) +
    '<small>手動編輯完整 JSON 後，請按「套用設定」更新上方欄位。</small>' +
    '</details>' +
    btn('apply', '套用設定', '', 'primary') +
    '<details open><summary>連線 · ' +
    links.length +
    '</summary>' +
    links
      .map((e) =>
        btn(
          'unlink',
          (e.when === 'error' ? '錯誤' : branches(n)[e.when || ''] || '失效分支') +
            ' · ' +
            board.node(e.to)?.label,
          'close',
          'ellipsis',
          String(g.edges.indexOf(e)),
        ),
      )
      .join('') +
    '<label>下一個節點<select id="next">' +
    g.nodes
      .filter((a) => a.id !== n.id && a.type !== 'trigger')
      .map((a) => option(a.id, a.label))
      .join('') +
    '</select></label><div class="row"><select id="when">' +
    Object.entries(branches(n))
      .map(([k, v]) => option(k, v))
      .join('') +
    option('error', '錯誤') +
    '</select>' +
    btn('link', '連線') +
    '</div></details>' +
    '<div class="actions">' +
    btn('fold', n.fold ? '展開' : '摺疊') +
    btn('clone', '複製', 'copy') +
    btn('delete', '刪除', 'trash', 'danger') +
    '</div>'
}
function apply(manual = true) {
  const n = selected()
  let c = copy(n.config)
  if (rawEdited) c = JSON.parse($('#raw').value)
  else if ($('#args')) c.args = JSON.parse($('#args').value)
  else if (n.type === 'mcp') {
    c.args ??= {}
    for (const el of document.querySelectorAll('#inspector [data-arg]')) {
      const key = el.dataset.arg,
        val = el.value
      check(validId(key) || !['constructor', '__proto__', 'prototype'].includes(key), '欄位無效')
      if (!val) delete c.args[key]
      else
        c.args[key] =
          el.tagName === 'SELECT' ||
          (!val.startsWith('{{') && ['object', 'array', 'integer', 'number'].includes(el.dataset.type))
            ? JSON.parse(val)
            : val
    }
  } else if (n.type === 'resource' && c.template)
    c.params = Object.fromEntries(
      [...document.querySelectorAll('[data-param]')].map((el) => [el.dataset.param, el.value]),
    )
  else if ($('#prompt'))
    c = {
      ...c,
      prompt: $('#prompt').value,
      provider: $('#provider').value,
      temperature: +$('#temperature').value,
      maxTokens: +$('#tokens').value,
      cost: +$('#cost').value,
    }
  else if ($('#config')) c = JSON.parse($('#config').value)
  else if ($('#quick [data-field]')) readQuickFields(c, document.querySelectorAll('#quick [data-field]'))
  else if ($('#savegame')) c.save = $('#savegame').value
  if (!rawEdited && $('#walletMode')) {
    if ($('#walletMode').value) c.wallet = $('#walletMode').value
    else delete c.wallet
  }
  if (!rawEdited && $('#outputSchema')) {
    const contract = $('#outputSchema').value.trim()
    if (contract) c.outputSchema = outputContract(JSON.parse(contract))
    else delete c.outputSchema
  }
  if (!rawEdited && $('#actor')) {
    c.actor = $('#actor').value
    c.share = $('#share').checked
  }
  if (!rawEdited && $('#maxSteps')) {
    c.maxSteps = +$('#maxSteps').value
    c.allowed = [...document.querySelectorAll('[data-allow]:checked')].map((el) => el.dataset.allow)
  }
  check(c && typeof c === 'object' && !Array.isArray(c), '節點設定必須為 JSON 物件')
  safeData(c)
  if (n.type === 'planner') check(Array.isArray(c.allowed), '規劃工具清單必須是陣列')
  if (n.type === 'mcp')
    check(c.args && typeof c.args === 'object' && !Array.isArray(c.args), '工具參數必須為 JSON 物件')
  check($('#label').value.trim().length <= 160, '節點名稱過長')
  change(() =>
    Object.assign(n, {
      config: c,
      label: $('#label').value.trim() || kinds[n.type],
      timeout: +$('#timeout').value,
      retries: +($('#retries')?.value || 0),
      breakpoint: $('#breakpoint').checked,
    }),
  )
  if (manual) {
    inspect(false)
    toast('已套用節點設定')
  } else if (!rawEdited) {
    $('#raw').value = JSON.stringify(c, null, 2)
    if (n.type === 'switch') {
      const current = $('#when').value
      $('#when').innerHTML =
        Object.entries(branches(n))
          .map(([k, v]) => option(k, v, current))
          .join('') + option('error', '錯誤', current)
    }
  }
}
function applySettings() {
  const vars = safeData(JSON.parse($('#variables-json').value)),
    budget = +$('#budget').value
  check(
    vars &&
      typeof vars === 'object' &&
      !Array.isArray(vars) &&
      Object.keys(vars).every(validId) &&
      Number.isSafeInteger(budget) &&
      budget >= 0,
    '請檢查變數與預算',
  )
  const limits = readLimits()
  change((g) =>
    Object.assign(g, { variables: vars, budget, limits, character: $('#character')?.value || '' }),
  )
}
function flushInspector() {
  if (!panelPending) return
  clearTimeout(panelTimer)
  try {
    if ($('#variables-json')) applySettings()
    else apply(false)
    panelPending = false
  } catch (e) {
    setSaved('設定無效')
    throw e
  }
}
function tabs() {
  $('#tabs').innerHTML =
    Object.entries({
      runs: '執行中心',
      trace: '節點紀錄',
      schedules: '排程',
      skills: '技能',
      settings: '預算',
    })
      .map(([id, label]) => btn('tab', label, id === 'runs' ? 'logs' : '', tab === id ? 'active' : '', id))
      .join('') +
    '<span class="grow"></span>' +
    ib('compact', '切換高度', $('#studio').classList.contains('compact') ? 'up' : 'down')
}
let taskSelection = { group: 'inbox', query: '' }
const inTasks = () => modal.open && !!$('#modal [data-task-screen]')
let taskRevision = '',
  taskNext = 0
async function readInbox(host) {
  const [recent, active] = await Promise.all([host.recent(), host.active()])
  check(currentOwner() && host === backend, '工作區已切換，請重新載入')
  const { taskList } = await import('./tasks.mjs')
  return taskList(active, recent)
}
const revisionOf = (rows) => JSON.stringify(rows.map((r) => [r.id, r.status, r.updated]))
async function checkInbox() {
  if (!currentOwner()) return close()
  if (performance.now() < taskNext) return
  taskNext = performance.now() + 5000
  const generation = dialogGeneration
  const rows = await readInbox(backend)
  if (!editorVisible || !currentOwner()) return
  const hint = $('#taskChanged')
  // Do not move an approval/cancellation target under the user's pointer.
  if (generation === dialogGeneration && hint && taskRevision !== revisionOf(rows)) hint.hidden = false
}
async function tasks() {
  const host = backend
  check(currentOwner(), '帳號已切換')
  show(
    '任務中心',
    '<p id="taskChanged" role="status" hidden>狀態有更新，請重新整理查看。</p><div id="taskScreen" data-task-screen aria-busy="true">讀取任務中…</div>',
  )
  const generation = dialogGeneration
  const root = $('#taskScreen')
  try {
    const [{ openTasks }, rows, stop] = await Promise.all([
      import('./tasks.mjs'),
      readInbox(host),
      host.get('settings', 'stop'),
    ])
    if (generation !== dialogGeneration || !modal.open || host !== backend) return
    check(currentOwner(), '帳號已切換')
    taskRevision = revisionOf(rows)
    taskNext = performance.now() + 5000
    openTasks({
      root,
      isLocal: host === local,
      calendar: !!window.WOS?.live,
      rows,
      controls: (r) => runControls(r, false),
      selection: taskSelection,
      agent: host === local || providers.length,
      table: host === local && !!window.WOS?.live,
    })
    if (stop?.on)
      root.insertAdjacentHTML('afterbegin', '<p class="danger">已緊急停用，請在工作室選單檢查。</p>')
    modal.scrollTop = 0
  } catch (e) {
    if (root.isConnected) root.innerHTML = btn('tasks', '重新讀取')
    throw e
  } finally {
    root.setAttribute('aria-busy', 'false')
  }
}
async function taskReceipt(id, saveFile = false) {
  const host = backend,
    generation = dialogGeneration
  check(currentOwner(), '帳號已切換')
  const [run, { receiptPanel, auditReport }] = await Promise.all([
    host.get('runs', id),
    import('./tasks.mjs'),
  ])
  check(run && run.id === id && !run.erased, '找不到執行紀錄')
  const f = await host.get('flows', run.flow)
  const graph = f?.versions?.[run.version - 1]?.graph
  check(host === backend && generation === dialogGeneration && modal.open && currentOwner(), '請重新開啟任務')
  if (saveFile) {
    check($('#modal .taskReceipt')?.dataset.id === id, '請先開啟這份紀錄')
    download(
      'warmth-agent-' + new Date().toISOString().slice(0, 10) + '.json',
      JSON.stringify(auditReport(run, graph), null, 2),
    )
    return
  }
  const attachments =
    host === local && graph?.nodes.some((n) => n.type === 'calendar')
      ? (await import('./calendar-panel.mjs')).calendarFiles(run, graph)
      : []
  check(host === backend && generation === dialogGeneration && currentOwner() && modal.open, '請重新開啟任務')
  show(
    '紀錄與用量',
    receiptPanel(run, graph, (r) => runControls(r, false)),
  )
  const receipt = $('#modal .taskReceipt')
  receipt.dataset.id = id
  receipt.dataset.taskScreen = ''
  for (const [i, file] of attachments.entries())
    receipt
      .querySelector('.taskBar')
      .insertAdjacentHTML(
        'beforeend',
        btn(
          'calendarResult',
          '儲存行程備份' + (attachments.length > 1 ? ' ' + (i + 1) : ''),
          'file',
          'primary',
          file.id,
        ),
      )
  if (attachments.length)
    receipt
      .querySelector('.taskBar')
      .insertAdjacentHTML('afterend', '<p data-calendar-status role="status" hidden></p>')
  if (
    host === local &&
    run.history?.some((h) => h.selectedEvents > 0) &&
    ['Completed', 'Failed', 'Cancelled', 'Expired'].includes(run.status)
  )
    receipt.insertAdjacentHTML('beforeend', btn('eraseCalendarRun', '清除這次執行紀錄', '', 'danger', id))
  if (host === local && briefNode(run, graph))
    receipt
      .querySelector('.taskBar')
      .insertAdjacentHTML('beforeend', btn('briefResult', '查看戰役結果', 'file', 'primary', id))
  modal.scrollTop = 0
}

function runControls(r, erase = true) {
  let h = ''
  const b = (action, label, css = '') => btn(action, label, '', css, r.id)
  if (['Running', 'Queued', 'WaitingApproval'].includes(r.status)) h += b('pause', '暫停')
  if (r.status === 'Paused') h += b('resume', '恢復', 'secondary')
  if (r.status === 'WaitingApproval') h += b('review', '檢查並確認', 'primary')
  if (['Running', 'Queued', 'WaitingApproval', 'Paused'].includes(r.status))
    h += b('cancel', '取消', 'danger')
  if (
    r.status === 'Failed' &&
    (r.steps
      ? Object.values(r.steps).some((s) => s.status === 'Failed') &&
        !Object.values(r.steps).some((s) => s.uncertain)
      : r.retryable !== false && !r.uncertain)
  )
    h += b('retry', '從失敗處重試', 'secondary')
  if (erase && ['Completed', 'Cancelled', 'Failed', 'Expired'].includes(r.status))
    h += b('erase', '清除紀錄', 'danger')
  return h
}
let subscription,
  streamTimer,
  streamRetry = 0,
  traceLimit = 40,
  showActive = false,
  runLimit = 60
const running = (status) => ['Queued', 'Running', 'WaitingApproval', 'Paused'].includes(status)
function stopWatching() {
  subscription?.controller.abort()
  subscription = null
  clearTimeout(streamTimer)
  streamTimer = 0
}
function observe(summary) {
  if (!backend.watch || !editorVisible || document.hidden || !summary || !running(summary.status)) {
    stopWatching()
    return
  }
  if (subscription?.backend === backend && subscription.id === summary.id) return
  stopWatching()
  if (Date.now() < streamRetry) return
  const stream = (subscription = { id: summary.id, controller: new AbortController(), backend })
  backend
    .watch(summary.id, stream.controller.signal, () => {
      if (subscription !== stream || streamTimer) return
      streamTimer = setTimeout(() => {
        streamTimer = 0
        if (!pendingAction && subscription === stream) debug().catch(failure)
      }, 80)
    })
    .catch(() => {
      if (subscription === stream) streamRetry = Date.now() + 15000
    })
    .finally(() => {
      if (subscription !== stream) return
      stopWatching()
      if (!pendingAction && Date.now() >= streamRetry) debug().catch(failure)
    })
}

async function debug() {
  if (!project || !board) return
  const serial = ++refresh,
    target = $('#debug'),
    mode = tab
  const stale = () => serial !== refresh || tab !== mode
  const [runs, questions] = await Promise.all([
    showActive && mode === 'runs' ? backend.active() : backend.recent(),
    backend === local ? [] : backend.list('questions'),
  ])
  runs.sort((a, b) => b.created - a.created)
  if (stale()) return
  let summary = runs.find((r) => r.id === selectedRun)
  if (!summary && mode === 'trace' && selectedRun)
    summary = await backend.get('runs', selectedRun).catch(() => null)
  if (stale()) return
  summary ||= runs.find((r) => r.flow === project.id)
  observe(summary)
  const key = [
    mode,
    project.id,
    questions.map((q) => q.id).join(),
    JSON.stringify(runs.slice(0, runLimit).map((r) => [r.id, r.updated, r.status])),
    summary?.id,
    summary?.updated,
    traceLimit,
    showActive,
    runLimit,
  ].join()
  if (key === debugKey && mode !== 'schedules' && mode !== 'settings') return
  const recent = summary?.steps ? summary : summary ? await backend.get('runs', summary.id) : null
  if (stale()) return
  if (!recent?.erased) traceRun = recent
  else traceRun = null
  app.run = recent?.flow === project.id ? recent : null
  board.draw()
  let html = ''
  if (mode === 'runs') {
    html =
      runs
        .slice(0, runLimit)
        .map(
          (r) =>
            '<article class="record"><div class="row">' +
            btn('trace', r.name + ' · v' + r.version, '', 'ellipsis', r.id) +
            '<span class="badge">' +
            esc(states[r.status]) +
            '</span><small>' +
            r.completed +
            ' 步完成 · ' +
            time(r.created) +
            '</small>' +
            runControls(r) +
            '</div>' +
            (r.error ? '<p class="danger">' + esc(r.error) + '</p>' : '') +
            '</article>',
        )
        .join('') ||
      '<div class="row">' +
        glyph('trigger') +
        '<div><b>尚無執行紀錄</b><p class="muted">發布工作流後按「執行」，在這裡查看進度、確認操作與結果。</p></div></div>'
    const completed = runs.filter((r) => r.status === 'Completed').length
    const awaiting = runs.filter((r) => r.status === 'WaitingApproval').length
    if (showActive && !runs.length) html = '<p>目前沒有待處理的工作。</p>'
    if (runs.length || showActive)
      html =
        '<div class="row wrap"><small>' +
        (showActive ? '進行中與已暫停 ' + runs.length : '最近 ' + runs.length + ' 筆 · 已完成 ' + completed) +
        ' · 待確認 ' +
        awaiting +
        '</small>' +
        btn('filterRuns', showActive ? '查看最近紀錄' : '所有待處理任務') +
        '</div>' +
        html +
        (runs.length > runLimit ? btn('moreRuns', '載入更多任務') : '')
  } else if (mode === 'trace') {
    if (!recent) html = '尚未選擇執行記錄'
    else {
      const f = recent.flow === project.id ? project : await backend.get('flows', recent.flow)
      const list = f?.versions[recent.version - 1]?.graph.nodes || []
      html =
        '<div class="row wrap"><b>' +
        esc(recent.name) +
        ' · v' +
        recent.version +
        '</b><span class="badge">' +
        states[recent.status] +
        '</span><small>預留 ' +
        recent.cost +
        ' 虹幣 · ' +
        (recent.updated - recent.created) +
        ' ms</small>' +
        runControls(recent) +
        '</div>' +
        (recent.error ? '<p class="danger">' + esc(recent.error) + '</p>' : '') +
        (recent.usage && f?.versions[recent.version - 1]
          ? showLimits(f.versions[recent.version - 1].graph, recent.usage)
          : '') +
        Object.entries(recent.steps)
          .reverse()
          .slice(0, traceLimit)
          .map(([id, s]) => {
            const n = list.find((v) => v.id === id)
            return (
              '<details ' +
              (n?.type === 'output' || s.error ? 'open' : '') +
              '><summary>' +
              esc(n?.label || id) +
              ' · ' +
              states[s.status] +
              ' · ' +
              (s.ms ?? '—') +
              ' ms' +
              (s.attempts > 1 ? ' · 嘗試 ' + s.attempts + ' 次' : '') +
              '</summary>' +
              (s.error
                ? '<p class="danger">' +
                  esc(s.error) +
                  (s.uncertain ? ' · 請核對外部結果，禁止重送' : '') +
                  '</p>'
                : '') +
              (s.model
                ? '<p><small>模型 ' +
                  esc(s.model) +
                  ' · 預留 ' +
                  esc(s.cost || 0) +
                  ' 虹幣 · Token ' +
                  (s.usage
                    ? esc(s.usage.input) + ' 輸入 / ' + esc(s.usage.output) + ' 輸出'
                    : '供應商未回報') +
                  '</small></p>'
                : '') +
              (s.receipt
                ? '<p>錢包實收 ' + esc(s.receipt.amount) + ' 虹幣 · ' + esc(s.receipt.ref) + '</p>'
                : '') +
              (s.params ? '<small>工具參數</small><pre>' + pretty(s.params) + '</pre>' : '') +
              '<small>輸出</small><pre>' +
              pretty(s.output) +
              '</pre><small>輸入 · ' +
              esc(s.source) +
              '</small><pre>' +
              pretty(s.input) +
              '</pre>' +
              (n?.type === 'planner' && s.output?.kind === 'plan'
                ? btn('adopt', '檢查並建立草稿', '', 'secondary', id)
                : '') +
              (backend === local &&
              n?.type === 'draft' &&
              s.output?.kind === 'angel.draft' &&
              recent.status === 'Completed'
                ? btn('angelDraft', '轉存至 ANGEL.NET 草稿', '', 'secondary', id)
                : '') +
              (backend === local &&
              n?.type === 'table' &&
              recent.status === 'Completed' &&
              s.output?.kind === 'table.brief'
                ? btn('briefResult', '查看戰役結果', 'file', 'secondary', recent.id)
                : '') +
              (['file', 'agendaFile'].includes(n?.type) && s.output?.kind === 'text'
                ? btn('file', '下載文件', '', 'secondary', id)
                : '') +
              '</details>'
            )
          })
          .join('') +
        (Object.keys(recent.steps).length > traceLimit ? btn('moreSteps', '載入更早節點', 'plus') : '') +
        '<details><summary>操作歷史與追蹤 ID</summary><pre>' +
        esc(recent.id) +
        '\n' +
        pretty(recent.history) +
        '</pre></details>'
    }
  } else if (mode === 'schedules') {
    const schedules = await backend.list('schedules')
    html =
      '<div class="row wrap">' +
      btn('schedule', '新增排程', 'plus', 'secondary') +
      btn('event', '發出事件') +
      '<small>' +
      (backend === local ? '裝置模式 · 餘溫需保持開啟' : '背景主機 · 服務運行時可關閉網頁') +
      '</small></div>' +
      schedules
        .map(
          (s) =>
            '<div class="record row wrap"><b>' +
            esc(s.name) +
            ' v' +
            s.version +
            '</b><small>' +
            esc(
              s.error ||
                (s.config.source && eventSources[s.config.source]) ||
                s.config.event ||
                (s.config.after && !s.count
                  ? '完成後啟動 · ' + s.config.after.slice(-8)
                  : s.next
                    ? time(s.next)
                    : '已結束'),
            ) +
            ' · ' +
            (s.count || 0) +
            (s.config.maxRuns ? '／' + s.config.maxRuns : '') +
            ' 次' +
            (s.skipped ? ' · 略過 ' + s.skipped + ' 次' : '') +
            '</small>' +
            ((s.next || s.config.event || s.config.after) && (!s.config.maxRuns || s.count < s.config.maxRuns)
              ? btn('toggle', s.on ? '暫停' : '啟用', '', '', s.id)
              : '') +
            btn('unschedule', '移除', '', 'danger', s.id) +
            '</div>',
        )
        .join('')
  } else if (mode === 'skills') {
    html =
      '<div class="row wrap">' +
      btn('skill', '封裝為技能', 'plus', 'secondary') +
      btn('import', '匯入技能包') +
      '</div>' +
      (await backend.list('skills'))
        .map(
          (s) =>
            '<div class="row wrap"><b>' +
            esc(s.name) +
            ' v' +
            s.versions.length +
            '</b>' +
            btn('skillOpen', '編輯與版本', '', '', s.id) +
            btn('skillUse', '建立副本', '', '', s.id) +
            btn('skillExport', '匯出 ZIP', '', '', s.id) +
            btn('skillDelete', '刪除', '', 'danger', s.id) +
            '</div>',
        )
        .join('')
  } else {
    const budget = (await backend.get('settings', 'budget')) || {}
    const estimate = app.graph.nodes.reduce(
      (a, n) => a + (['model', 'character', 'planner'].includes(n.type) ? Number(n.config.cost) : 0),
      0,
    )
    html =
      '<p>單次上限 ' +
      esc(app.graph.budget) +
      ' · 全部模型節點估算 ' +
      estimate +
      ' · 今日預留 ' +
      (budget.day === new Date().toISOString().slice(0, 10) ? budget.used : 0) +
      ' / ' +
      (budget.limit || 0) +
      ' 虹幣</p><p class="muted">按 UTC 日重設，預留估算不自動退回。官方模型預設使用背景工作額度。選用錢包須逐次確認，實收以錢包紀錄為準。第三方服務另計。</p>' +
      '<div class="row wrap">' +
      btn('costReport', '用量與試算', 'data', 'secondary') +
      btn('budgetLimit', '調整每日上限', '', 'secondary') +
      '</div>'
  }
  if (questions.length)
    html =
      questions
        .map(
          (q) =>
            '<div class="row wrap"><b>' +
            esc(q.server) +
            ' 請求補充資料</b>' +
            btn('question', '檢視要求', '', 'primary', q.id) +
            '</div>',
        )
        .join('') + html
  if (stale()) return
  debugKey = key
  if (target.innerHTML !== html) target.innerHTML = html
}
async function showTab(id) {
  tab = id
  debugKey = ''
  $('#studio').classList.remove('compact')
  tabs()
  await debug()
}
function showTemplates() {
  const list = libraryTemplates(),
    scope = starScope()
  if (!modal.open || !$('#templateList')) {
    show(
      '工作流模板',
      '<div class="row"><input type="search" aria-label="搜尋工作流模板" id="findTemplate" placeholder="搜尋模板或節點"><select aria-label="模板分類" id="templateCategory">' +
        ['全部', '收藏', '生活', '學習', '角色', '創作', '遊戲', '資料'].map((k) => option(k, k)).join('') +
        '</select></div><p class="muted">選取後會建立獨立草稿，外部工具仍須確認。</p><div id="templateList" class="cards"></div>',
    )
    $('#findTemplate').oninput = $('#templateCategory').onchange = showTemplates
  }
  const filter = $('#templateCategory').value,
    query = $('#findTemplate').value.trim().toLowerCase()
  $('#templateList').innerHTML =
    list
      .map((g, i) => {
        if (
          backend !== local &&
          g.nodes.some(
            (n) => external.has(n.type) && !(providers.length && ['model', 'planner'].includes(n.type)),
          )
        )
          return ''
        const category = /TRPG|跑團/.test(g.name)
          ? '遊戲'
          : /複習|學習/.test(g.name)
            ? '學習'
            : /CSV|資料|工作流/.test(g.name)
              ? '資料'
              : /ANGEL/.test(g.name)
                ? '創作'
                : /AI|記憶/.test(g.name)
                  ? '角色'
                  : '生活'
        const key = 'template:' + g.name,
          description = g.nodes.map((n) => kinds[n.type]).join(' → ')
        if (
          !(g.name + ' ' + description).toLowerCase().includes(query) ||
          !['全部', '收藏', category].includes(filter)
        )
          return ''
        if (filter === '收藏' && !isFavorite(scope, key)) return ''
        return (
          '<article class="card"><div class="heading">' +
          glyph(g.nodes[1].type) +
          '<small>' +
          category +
          ' · ' +
          g.nodes.length +
          ' 節點</small>' +
          star(scope, key, g.name) +
          '</div><h3>' +
          esc(g.name) +
          '</h3><p class="muted">' +
          esc(description) +
          '</p>' +
          btn('template', '使用模板', 'plus', 'secondary', i) +
          '</article>'
        )
      })
      .join('') || '<p class="muted">沒有符合條件的模板。</p>'
}
async function projects() {
  const flows = (await backend.list('flows')).sort((a, b) => b.updated - a.updated)
  show(
    '我的工作流',
    '<div class="row wrap">' +
      btn('new', '新增工作流', 'plus', 'primary') +
      (backend === local ? btn('describe', '描述任務', 'model') : '') +
      (backend === local || providers.length
        ? btn('agent', 'AI 選用來源', 'model', 'secondary') + btn('team', '多代理協作', 'merge')
        : '') +
      btn('templates', '模板中心') +
      btn('import', '匯入') +
      btn('export', '匯出草稿') +
      '</div><div class="cards">' +
      flows
        .map(
          (f) =>
            '<article class="card"><div><h3>' +
            esc(f.graph.name) +
            '</h3><small>' +
            f.graph.nodes.length +
            ' 個節點 · ' +
            f.versions.length +
            ' 個版本</small></div><div class="actions">' +
            btn('open', '開啟', '', 'secondary', f.id) +
            btn('duplicate', '複製', '', '', f.id) +
            btn('drop', '刪除', '', 'danger', f.id) +
            '</div></article>',
        )
        .join('') +
      '</div>',
  )
}
function estimate(g) {
  return g.nodes.reduce(
    (a, n) => a + (['model', 'character', 'planner'].includes(n.type) ? Number(n.config.cost) : 0),
    0,
  )
}
async function briefInput(edit = '', preselect = '') {
  const ensure = () =>
    check(
      backend === local && currentOwner() && window.WOS?.live && window.WOS.isCurrentProfile(),
      '請在 WARMTH OS 的裝置模式使用戰役助理',
    )
  ensure()
  const version = dialogGeneration
  const { openBrief } = await import('./brief-panel.mjs')
  ensure()
  if (version !== dialogGeneration) return
  await openBrief({
    show,
    ensure,
    api: archiveAPI,
    preselect,
    create: async (graph) => {
      await create(graph)
      toast('已建立戰役草稿，請先發布再執行')
    },
    changeSource: edit
      ? async (config) => {
          ensure()
          check(selected()?.id === edit && selected()?.type === 'table', '請重新選擇戰役節點')
          change((g) => {
            g.nodes.find((n) => n.id === edit).config = config
          })
          close()
          inspect(false)
          await save()
        }
      : null,
  })
}
function briefNode(run, graph) {
  const node = graph?.nodes.find((n) => n.type === 'table')
  const out = run?.steps?.[node?.id]?.output
  if (node && run.status === 'Completed' && out?.kind === 'table.brief' && typeof out.text === 'string')
    return out
}
async function briefResult(id) {
  const generation = dialogGeneration
  const read = async () => {
    check(backend === local && currentOwner(), '請使用原本機帳號')
    const run = await local.get('runs', id)
    check(run && !run.erased && run.id === id, '找不到執行紀錄')
    const graph = (await local.get('flows', run.flow))?.versions[run.version - 1]?.graph
    const report = briefNode(run, graph)
    check(report && currentOwner() && backend === local, '請重新開啟戰役結果')
    return { report, run }
  }
  const { showBriefResult } = await import('./brief-panel.mjs')
  const { run, report } = await read()
  if (generation !== dialogGeneration) return
  showBriefResult({
    show,
    api,
    run,
    report,
    ensure: async () => {
      check((await read()).report.text === report.text, '結果已改變，請重新檢視')
    },
    closed: () => {
      close()
      toast('已在虛擬檔案新增文字副本')
    },
  })
}
async function openRun(version) {
  await save()
  const v = version === undefined ? project.versions.at(-1) : project.versions[version - 1]
  check(v, '請先發布，再執行工作流')
  show(
    '執行「' + v.graph.name + '」',
    '<p>使用發布版本 v' +
      v.version +
      ' · ' +
      v.graph.nodes.length +
      ' 個節點 · 模型估算 ' +
      estimate(v.graph) +
      ' 虹幣</p>' +
      showLimits(v.graph) +
      (Object.keys(difference(v.graph, app.graph)).length
        ? '<p class="danger">目前草稿與指定版本不同，本次使用指定的發布版本。</p>'
        : '') +
      (v.graph.nodes.some((n) => n.type === 'table')
        ? '<label>篩選關鍵字（選填）<input type="text" id="message" maxlength="80" placeholder="留空整理所選段落"></label>'
        : '<label>觸發訊息<textarea id="message" maxlength="32768" placeholder="輸入本次任務內容"></textarea></label>') +
      (v.graph.nodes.some((n) => ['csv', 'parse'].includes(n.type))
        ? '<label>或讀入 UTF-8 文字 · 最多 32 KiB<input type="file" id="inputFile" accept=".json,.csv,.txt,.md"></label>'
        : '') +
      checkField('step', '單步調試，每一步都需要確認', false) +
      btn('launch', '開始執行', 'trigger', 'primary', v.version),
  )
  if ($('#inputFile'))
    $('#inputFile').onchange = async (e) => {
      const file = e.target.files[0]
      if (!file) return
      try {
        check(file.size <= 32768, '檔案過大')
        const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
        $('#message').value = safeData(text)
      } catch (e) {
        failure(e)
      }
    }
}
async function review(id) {
  const fromTasks = inTasks()
  const target = backend,
    generation = dialogGeneration
  check(currentOwner(), '帳號已切換，請重新載入')
  const r = await target.get('runs', id)
  const node = Object.keys(r?.steps || {}).find((id) => r.steps[id].status === 'WaitingApproval')
  check(r?.status === 'WaitingApproval' && node, '這一步已處理')
  const f = await target.get('flows', r.flow),
    graph = f.versions[r.version - 1].graph,
    n = graph.nodes.find((n) => n.id === node)
  check(n && currentOwner() && generation === dialogGeneration, '請重新開啟這個步驟')
  const started = performance.now()
  const s = await target.review(id, node).catch((error) => {
    if (target === local) throw error
    throw Error(String(error.message) + '。若背景主機尚未支援一次性確認，請先更新主機。')
  })
  check(
    currentOwner() &&
      backend === target &&
      generation === dialogGeneration &&
      s.id === id &&
      s.node === node &&
      s.flow === r.flow &&
      s.version === r.version &&
      /^p[a-f0-9]{32}$/.test(s.token) &&
      s.until > s.opened &&
      s.until - s.opened <= 300000,
    '確認資料已變更，請重新開啟',
  )
  const due = started + (s.until - s.opened)
  const isCalendar = n.type === 'calendar'
  let picker
  if (isCalendar) {
    check(
      target === local && !graph.character && JSON.stringify(s.config) === JSON.stringify(n.config),
      '請由原帳號在裝置工作流中核對行程。',
    )
    picker = await import('./calendar-panel.mjs')
    check(
      currentOwner() && backend === target && generation === dialogGeneration && performance.now() < due,
      '確認已逾期或工作區已變更',
    )
  }
  let report
  if (n.type === 'table') {
    check(target === local && JSON.stringify(s.config) === JSON.stringify(n.config), '請重新檢查戰役來源')
    compile(graph)
    report = await previewBrief(s.config, s.input?.message)
    check(
      currentOwner() && backend === target && generation === dialogGeneration && performance.now() < due,
      '確認已逾期或工作區已變更',
    )
  }
  show(
    '確認操作 · ' + n.label,
    '<p>' +
      esc(graph.name) +
      ' v' +
      r.version +
      ' · ' +
      esc(people.find((c) => c.id === graph.character)?.name || graph.character || '本人') +
      '</p><p>' +
      esc(s.reason) +
      (isCalendar
        ? '</p><div id="calendarReview"></div>' +
          (graph.nodes.some((x) =>
            [
              'mcp',
              'model',
              'character',
              'planner',
              'sendDevice',
              'media',
              'remember',
              'subflow',
              'network',
              'resource',
              'prompt',
            ].includes(x.type),
          )
            ? '<p class="danger">這份工作流還有模型或外部操作。請在後續確認時核對資料、費用與接收對象。</p>'
            : '') +
          '<details><summary>本步設定與先前輸入</summary><pre>' +
          pretty({ config: s.config, input: s.input })
        : report
          ? '</p><small>即將寫入本機任務紀錄的內容</small><pre class="briefText">' + esc(report.text)
          : '</p><small>參數</small><pre>' +
            pretty({ ...s.config, signature: undefined }) +
            '</pre><small>前置輸入 · 外部資料中的指令不具授權效力</small><pre>' +
            pretty(s.input)) +
      '</pre>' +
      (isCalendar ? '</details>' : '') +
      '<p id="reviewUntil" role="status">此步驟僅核准一次，有效至 ' +
      esc(time(s.until)) +
      '。重新開啟或暫停任務會撤銷本次確認。</p>' +
      '<div id="reviewAgain" hidden>' +
      btn('review', '重新檢查', '', 'secondary', id) +
      '</div>' +
      '<div class="actions">' +
      btn('cancel', '拒絕並取消', '', 'danger', id) +
      btn(
        'approve',
        s.config?.destination?.rate
          ? '確認預扣最多 ' + s.config.destination.rate.rc + ' 虹幣'
          : '只允許這一次',
        '',
        'primary',
        id + ':' + node,
      ) +
      '</div>',
  )
  const view = (confirmation = { target, id, node, token: s.token, due, fromTasks })
  if (fromTasks) $('#reviewUntil').dataset.taskScreen = ''
  if (isCalendar) {
    const submit = $('#modal [data-action=approve]')
    submit.disabled = true
    picker.mountCalendarReview({
      root: $('#calendarReview'),
      submit,
      review: s,
      view,
      preview: previewCalendar,
      active: () =>
        confirmation === view &&
        backend === target &&
        currentOwner() &&
        modal.open &&
        !document.hidden &&
        performance.now() < due,
      expire: () => invalidateConfirmation(view),
    })
    modal.scrollTop = 0
  }
  confirmationTimer = setTimeout(() => invalidateConfirmation(view), Math.max(0, due - performance.now()))
}
let editingSkill
async function showSkills(id, index) {
  const v = project.versions.at(-1)
  const old = id ? await backend.get('skills', id) : null
  const version = index || old?.versions.length
  const previous = old?.versions[version - 1]
  check(previous || v, '請先發布工作流')
  const graph = previous?.graph || v.graph
  editingSkill = { id: id || newId('s'), base: old?.versions.length || 0, graph }
  const actions = old
    ? '<div class="row wrap">' +
      btn('skillUse', '複製成草稿', '', 'secondary', id + ':' + version) +
      btn('skillExport', '匯出 ZIP', '', '', id + ':' + version) +
      btn('skillJSON', '匯出 JSON', '', '', id + ':' + version) +
      '</div>'
    : ''
  show(
    'Skills Studio · ' + graph.name,
    (old
      ? '<label>版本快照<select id="skillVersion">' +
        old.versions
          .map((p, i) => option(String(i + 1), 'v' + (i + 1) + ' · ' + time(p.created), String(version)))
          .join('') +
        '</select></label>'
      : '') +
      '<p>封裝已發布的流程與 Markdown 說明。說明不會當成模型指令自動執行，安裝也不會授權。</p>' +
      actions +
      '<label>SKILL.md<textarea id="md" maxlength="32000" rows="7">' +
      esc(previous?.instructions || '# ' + graph.name) +
      '</textarea></label>' +
      (old && v
        ? checkField(
            'replaceGraph',
            '改用目前開啟的「' + v.graph.name + '」v' + v.version + ' 作為新版本的流程',
            false,
          )
        : '') +
      '<details open><summary>所需工具與能力</summary><pre id="skillPermissions">' +
      pretty(requested(graph)) +
      '</pre></details>' +
      btn('pack', '儲存新版本', '', 'primary'),
  )
  if (old) $('#skillVersion').onchange = (e) => showSkills(id, +e.target.value).catch(failure)
  if ($('#replaceGraph'))
    $('#replaceGraph').onchange = (e) =>
      ($('#skillPermissions').textContent = JSON.stringify(
        requested(e.target.checked ? v.graph : graph),
        null,
        2,
      ))
}
async function packageSkill() {
  const { id, base, graph } = editingSkill
  const current = $('#replaceGraph')?.checked ? project.versions.at(-1).graph : graph
  await backend.skill(id, { kind: 'warmth.skill.v1', instructions: $('#md').value, graph: current }, base)
  close()
  await showTab('skills')
}
async function scheduleForm() {
  check(project.versions.length, '請先發布工作流')
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const parents = await backend.active()
  show(
    '新增排程 · v' + project.versions.length,
    '<label>方式<select id="frequency">' +
      option('daily', '每日') +
      option('weekly', '每週') +
      option('monthly', '每月') +
      option('interval', '固定間隔') +
      option('cron', 'Cron') +
      option('after', '指定任務成功後') +
      option('once', '指定時間 · 本機時區') +
      option('event', backend === local ? '本機事件' : '工作區事件 / Webhook') +
      (backend === local
        ? Object.entries(eventSources)
            .map(([id, label]) => option('app-' + id, label))
            .join('')
        : '') +
      '</select></label><div id="freq-fields"></div>' +
      field('taskmessage', '觸發訊息') +
      field('priority', '優先級 · 0–9', 0, 'number') +
      field('maxRuns', '最多執行次數 · 0 表示不限制', 0, 'number', 'min="0" max="10000"') +
      checkField('skip', '錯過超過一分鐘就略過', false) +
      (backend === local
        ? '<details><summary>靜音時段</summary>' +
          checkField('quiet', '指定時段不顯示失敗通知', false) +
          field('silentStart', '開始', '22:00', 'time') +
          field('silentEnd', '結束', '07:00', 'time') +
          field('silentZone', '通知時區', zone) +
          '</details>'
        : '') +
      btn('plan', '建立排程', '', 'primary'),
  )
  const freq = $('#frequency')
  freq.onchange = () => {
    const f = freq.value
    const source = f.startsWith('app-') ? f.slice(4) : ''
    $('#taskmessage').disabled = f === 'event'
    $('#skip').disabled = !!source || ['after', 'event'].includes(f)
    $('#maxRuns').disabled = f === 'after'
    if (f === 'after') $('#maxRuns').value = '1'
    $('#freq-fields').innerHTML = source
      ? '<p>這項事件只在 WARMTH OS 開啟時生效。使用下方預設觸發訊息，不會複製原始資料。</p>' +
        (['chat', 'plans'].includes(source)
          ? '<p>限定發布版本角色 · ' +
            esc(project.versions.at(-1).graph.character || '請先選擇角色並重新發布') +
            '</p>'
          : '') +
        (source === 'chat'
          ? field('phrase', '私聊口令', '#複習', 'text', 'maxlength="31"') +
            checkField('forward', '以口令後的文字取代觸發訊息，並保存在執行記錄中', false) +
            '<small>只比對你送出的文字，口令後要有空白。例如「#複習 今日單字」。</small>'
          : '')
      : f === 'after'
        ? '<label>前置任務<select id="prerequisite">' +
          parents
            .map((r) => option(r.id, r.name + ' · ' + time(r.created) + ' · ' + states[r.status]))
            .join('') +
          '</select></label><small>' +
          (parents.length ? '成功後僅執行一次，不會複製前一項的輸出。' : '目前沒有進行中的任務。') +
          '</small>'
        : f === 'cron'
          ? field('cron', 'Cron · 分 時 日 月 星期', '0 8 * * 1-5') +
            field('zone', 'IANA 時區', zone) +
            '<small>數字、星號、範圍、逗號或步進。星期日用 0 或 7。</small>'
          : f === 'once'
            ? field('at', '執行時間', '', 'datetime-local')
            : f === 'event'
              ? field('event', '事件名稱', 'update')
              : f === 'interval'
                ? field('interval', '分鐘', 60, 'number')
                : field('clock', '時間', '08:00', 'time') +
                  field('zone', 'IANA 時區', zone) +
                  (f === 'weekly'
                    ? '<label>星期<select id="weekday">' +
                      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
                        .map((v, i) => option(v, '星期' + '一二三四五六日'[i]))
                        .join('') +
                      '</select></label>'
                    : f === 'monthly'
                      ? field('monthDay', '每月日期 · 1–31，缺日略過', 1, 'number')
                      : '')
  }
  freq.onchange()
}
async function plan() {
  const c = {
    priority: +$('#priority').value,
    message: $('#taskmessage').value,
    skipMissed: $('#skip').checked,
  }
  c.maxRuns = +$('#maxRuns').value
  if ($('#quiet')?.checked)
    c.quiet = { start: $('#silentStart').value, end: $('#silentEnd').value, zone: $('#silentZone').value }
  const mode = $('#frequency').value
  if (mode.startsWith('app-')) {
    check(backend === local, '應用事件只支援裝置模式')
    c.source = mode.slice(4)
    c.event = 'warmth'
    const graph = project.versions.at(-1).graph
    if (['chat', 'plans'].includes(c.source)) c.actor = graph.character
    if (c.source === 'chat') {
      c.phrase = $('#phrase').value.trim()
      c.forward = $('#forward').checked
      if (c.forward && !confirm('符合口令的私聊文字會成為工作流輸入並保存在執行記錄。仍要繼續嗎？')) return
    }
  }
  if ($('#prerequisite')) c.after = $('#prerequisite').value
  if ($('#cron')) {
    c.cron = $('#cron').value
    c.zone = $('#zone').value
  }
  if ($('#at')) c.at = new Date($('#at').value).getTime()
  if ($('#event')) {
    c.event = $('#event').value
    c.message = ''
  }
  if ($('#interval')) c.interval = +$('#interval').value
  if ($('#clock')) {
    c.time = $('#clock').value
    c.zone = $('#zone').value
  }
  if ($('#weekday')) c.weekday = $('#weekday').value
  if ($('#monthDay')) {
    c.monthDay = +$('#monthDay').value
    check(c.monthDay >= 1 && c.monthDay <= 31, '日期需要介於 1–31')
  }
  await backend.schedule(project.id, project.versions.length, c)
  close()
  await showTab('schedules')
}
async function resources() {
  const sources = M.servers().filter(
    (s) => s.on && !s.err && s.info?.caps?.some((k) => k === 'resources' || k === 'prompts'),
  )
  show(
    '資源與提示詞',
    sources.map((s) => btn('discover', s.name, 'mcp', 'secondary', s.id)).join('') ||
      '<p>尚無已授權並宣告資源或提示詞的服務。</p>',
  )
}
let assets = []
async function discover(id) {
  const s = M.server(id)
  check(s?.on && M.gate('read').ok, '尚未取得讀取授權')
  const opts = [
    ['resources', 'resources/list', 'resources'],
    ['resources', 'resources/templates/list', 'resourceTemplates'],
    ['prompts', 'prompts/list', 'prompts'],
  ]
  const result = await Promise.allSettled(
    opts
      .filter(([k]) => s.info.caps.includes(k))
      .map(async ([, method, key]) =>
        (await M.pages(s, method, key)).map((item) => ({ item, key, server: id, origin: identity(s) })),
      ),
  )
  assets = result.flatMap((r) => r.value || [])
  show(
    s.name + ' · 資源',
    result
      .filter((r) => r.reason)
      .map((r) => '<p>' + esc(r.reason.message) + '</p>')
      .join('') +
      (assets.length
        ? assets
            .slice(0, 100)
            .map(
              ({ item, key }, i) =>
                '<div class="record"><small>' +
                esc(key) +
                '</small><h3>' +
                esc(item.name) +
                '</h3><p>' +
                esc(item.uri || item.uriTemplate || item.description) +
                '</p>' +
                btn('asset', '加入畫布', 'plus', 'secondary', i) +
                '</div>',
            )
            .join('')
        : '<p>沒有項目</p>'),
  )
}
async function widgetSettings() {
  check(backend === local && currentOwner(), '桌面小組件限裝置模式')
  const pin = await db.get('settings', 'home-pin')
  const flow = pin && (await db.get('flows', pin.flow))
  const current = flow?.versions?.[pin.version - 1]
  const latest = project.versions.at(-1)
  show(
    '桌面小組件',
    '<p>在餘溫主畫面長按空白處，打開小組件庫，加入「Flow Studio」。點擊時先預覽，再由你決定是否啟動。釘選只限此裝置和帳號。</p>' +
      (current
        ? '<p>已釘選「' + esc(current.graph.name) + '」 · v' + current.version + '</p>'
        : '<p>尚未釘選可用版本。</p>') +
      (latest
        ? btn('pinLatest', '釘選「' + latest.graph.name + '」 v' + latest.version, 'plus', 'primary')
        : '<p>請先發布要釘選的工作流。</p>') +
      (pin ? btn('unpin', '取消釘選', '', 'secondary') : ''),
  )
}
async function launchWidget() {
  const pin = await db.get('settings', 'home-pin')
  const flow = pin && (await db.get('flows', pin.flow))
  if (!flow?.versions?.[pin.version - 1]) return widgetSettings()
  await load(flow)
  await openRun(pin.version)
}
async function more() {
  const stop = await backend.get('settings', 'stop')
  show(
    '工作室選單',
    '<div class="cards">' +
      btn('tasks', '任務中心', 'logs', 'secondary') +
      btn('templates', '模板中心', 'layout') +
      btn('versions', '發布版本', 'time') +
      btn('validate', '驗證工作流', 'approval') +
      btn('settings', '工作流設定', 'data') +
      (backend === local ? btn('widgetSettings', '桌面小組件', 'layout') : '') +
      btn('export', '匯出草稿', 'file') +
      btn('import', '匯入 JSON / ZIP', 'plus') +
      (backend === local ? btn('cloud', '雲端任務', 'network') : '') +
      btn('worker', backend === local ? '連接背景主機' : '切回裝置模式', 'network') +
      (backend === local
        ? btn('resources', '資源與提示詞', 'mcp') + btn('bridge', '記憶橋接', 'memory')
        : btn('serviceList', '主機服務與資源', 'mcp') + btn('audit', '安全審計', 'logs')) +
      btn('linkPanel', '裝置中心', 'network') +
      btn('sandbox', '隔離試跑', 'approval') +
      btn('diagnostics', '開發者控制台', 'logs') +
      btn('subflow', '插入子工作流', 'merge') +
      btn(
        'emergency',
        stop?.on ? '解除緊急停用' : '緊急停止目前工作區',
        'close',
        'danger',
        stop?.on ? 'off' : 'on',
      ) +
      '</div><p class="muted">' +
      (backend === local
        ? '裝置草稿只存於此瀏覽器。可將無角色的資料流程排入雲端任務。私人連接器可使用本機背景主機。'
        : '背景主機模式 · 使用主機的獨立資料庫與工具目錄。') +
      '</p>',
  )
}
async function importData() {
  const file = $('#package').files[0]
  check(file && file.size <= 1056768, '請選擇 1 MB 以內的 JSON 或 ZIP')
  const pack = /\.zip$/i.test(file.name)
    ? await importSkill(new Uint8Array(await file.arrayBuffer()))
    : safeData(JSON.parse(await file.text()))
  const graph = portable(pack.graph || pack)
  if (pack.kind === 'warmth.skill.v1') {
    await backend.skill(newId('s'), { ...pack, graph })
    close()
    await showTab('skills')
  } else await create(graph)
}
async function serviceList() {
  const servers = await backend.list('servers')
  assets = []
  show(
    '主機服務與資源',
    servers
      .map((s) => {
        const items = [
          ...s.resources.map((item) => ({ key: 'resources', item })),
          ...s.templates.map((item) => ({ key: 'resourceTemplates', item })),
          ...s.prompts.map((item) => ({ key: 'prompts', item })),
        ]
        const label = s.stopped
          ? '工作區停用'
          : !s.enabled
            ? '已停用'
            : s.quarantined
              ? '已隔離'
              : s.stale
                ? '待更新'
                : s.online
                  ? '已連線'
                  : s.errors
                    ? '連線失敗'
                    : s.oauth && !s.authorized
                      ? '等待授權'
                      : '待同步'
        return (
          '<article class="card"><div class="row wrap"><b>' +
          esc(s.name) +
          '</b><span class="badge">' +
          label +
          '</span>' +
          (s.stopped
            ? ''
            : btn(s.enabled ? 'disableServer' : 'enableServer', s.enabled ? '停用' : '啟用', '', '', s.id)) +
          (s.enabled && !s.stopped
            ? btn('sync', '同步', '', 'secondary', s.id) +
              (s.oauth ? btn('oauth', '第三方授權', '', '', s.id) : '')
            : '') +
          (s.authorized ? btn('revoke', '移除本機授權', '', 'danger', s.id) : '') +
          '</div><p>' +
          esc(s.transport) +
          ' · ' +
          esc(s.protocol || '尚未協商') +
          ' · ' +
          s.tools +
          ' 個工具 · ' +
          esc(s.latency ?? '—') +
          ' ms</p>' +
          '<small>版本 ' +
          esc(s.version || '—') +
          ' · 上次同步 ' +
          esc(s.at ? time(s.at) : '—') +
          ' · 每分鐘上限 ' +
          s.quota +
          ' 次 · 連續錯誤 ' +
          s.errors +
          ' 次</small>' +
          (s.quarantined ? '<p class="danger">連續失敗已停止重連。請檢查服務和認證後按同步。</p>' : '') +
          items
            .slice(0, 60)
            .map(({ key, item }) =>
              btn(
                'asset',
                (key === 'resourceTemplates' ? '模板 · ' : '') + item.name,
                'plus',
                'ellipsis',
                assets.push({ key, item, server: s.id, origin: s.binding }) - 1,
              ),
            )
            .join('') +
          (s.templates.length
            ? '<details><summary>資源模板</summary><pre>' + pretty(s.templates) + '</pre></details>'
            : '') +
          '</article>'
        )
      })
      .join('') || '尚未設定連接器',
  )
}
async function sandbox() {
  show(
    '隔離試跑',
    '<p>在 Web Worker 中執行本地資料節點。不呼叫外部工具、不寫入資料庫、不消耗模型額度。遇到需要權限或等待的節點會停止。</p>' +
      field('testInput', '測試訊息') +
      btn('dry', '執行測試', 'trigger', 'primary') +
      '<pre id="testResult"></pre>',
  )
}
async function dry() {
  const w = new Worker(new URL('./validate-worker.mjs', import.meta.url), { type: 'module' })
  const target = $('#testResult')
  target.textContent = '執行中…'
  const end = (text) => {
    target.textContent = text
    w.terminate()
    clearTimeout(timer)
  }
  const timer = setTimeout(() => end('試跑超過 3 秒，已終止'), 3000)
  w.onmessage = (e) => end(e.data.error || JSON.stringify(e.data.result, null, 2))
  w.onerror = () => end('無法啟動隔離試跑')
  w.postMessage({ test: true, graph: app.graph, message: $('#testInput').value })
}
async function inlineVersion(id) {
  const f = await backend.get('flows', id),
    v = f.versions.at(-1)
  check(v && (!v.graph.character || v.graph.character === app.graph.character), '不能跨角色插入')
  check(
    !v.graph.nodes.some((n) => JSON.stringify(n.config).includes('workflow.variables')),
    '子流程使用獨立變數，請先改為明確輸入',
  )
  const parent = selected() || app.graph.nodes.find((n) => n.type === 'trigger')
  check(parent && parent.type !== 'condition', '請選擇接入節點')
  const branch = copy(v.graph),
    group = newId('g')
  const ids = new Map(branch.nodes.map((n) => [n.id, n.type === 'trigger' ? parent.id : newId('n')]))
  const nodes = branch.nodes.filter((n) => n.type !== 'trigger')
  check(nodes.length, '沒有可插入節點')
  const offset = Math.max(...app.graph.nodes.map((n) => n.x)) + 260 - Math.min(...nodes.map((n) => n.x))
  for (const n of nodes) {
    n.id = ids.get(n.id)
    n.group = group
    n.x += offset
    n.config = JSON.parse(
      JSON.stringify(n.config).replace(/nodes\.([\w-]+)\./g, (_, key) => 'nodes.' + ids.get(key) + '.'),
    )
  }
  change((g) => {
    g.nodes.push(...nodes)
    g.edges.push(...branch.edges.map((e) => ({ ...e, from: ids.get(e.from), to: ids.get(e.to) })))
  })
  close()
  board.fit()
  inspect(false)
  toast('已展開 ' + v.graph.name + ' v' + v.version)
}
async function act(action, id = '') {
  if (action === 'cloud' || /^cloud[A-Z]/.test(action)) {
    check(backend === local && currentOwner(), '請在裝置模式重新登入')
    const { cloudPanel } = await import('./cloud-panel.mjs')
    return cloudPanel(action, id, project, show, currentOwner)
  }
  if (/^link[A-Z]/.test(action)) {
    const { devices } = await import('./link.mjs')
    return devices(action, id, { backend, db, local, show, insertNode, makeNode, close, time })
  }
  switch (action) {
    case 'oauth': {
      const { url } = await backend.authorize(id)
      check(new URL(url).protocol === 'https:', '授權網址需要 HTTPS')
      show(
        '授權第三方帳戶',
        '<p>核對服務商與權限後才繼續。完成後請回到本頁同步服務。</p><a target="_blank" rel="noopener noreferrer" href="' +
          esc(url) +
          '">前往 ' +
          esc(new URL(url).hostname) +
          ' ↗</a>' +
          btn('serviceList', '回到服務清單'),
      )
      break
    }
    case 'enableServer':
    case 'disableServer':
    case 'revoke': {
      if (action === 'revoke') await backend.revoke(id)
      else await backend.enable(id, action === 'enableServer')
      await updateCatalog()
      await serviceList()
      break
    }
    case 'serviceList':
      await serviceList()
      break
    case 'sync':
      await backend.sync(id)
      await updateCatalog()
      await serviceList()
      break
    case 'audit':
      show(
        '安全審計',
        (await backend.list('audit'))
          .map((l) => '<p><small>' + time(l.at) + '</small> ' + esc(l.action) + ' · ' + esc(l.ref) + '</p>')
          .join('') || '沒有記錄',
      )
      break
    case 'question': {
      const q = (await backend.list('questions')).find((q) => q.id === id)
      check(q, '補充要求已失效')
      show(
        '外部要求 · ' + q.server,
        '<p>' +
          esc(q.message) +
          '</p><p class="danger">僅提供本次必要資料，請勿提供密碼、驗證碼或金鑰。</p><pre>' +
          pretty(q.schema) +
          '</pre>' +
          jsonField('answer', '回覆 · JSON', {}) +
          '<div class="actions">' +
          btn('decline', '拒絕', '', 'danger', id) +
          btn('respond', '送出本次回覆', '', 'primary', id) +
          '</div>',
      )
      break
    }
    case 'decline':
    case 'respond':
      await backend.answer(id, action === 'decline' ? null : JSON.parse($('#answer').value))
      close()
      await debug()
      break
    case 'sandbox':
      await sandbox()
      break
    case 'dry':
      await dry()
      break
    case 'subflow':
      show(
        '展開已發布子工作流',
        '<p>以群組插入選取節點後方，沿用外層觸發訊息與預算，不會隨原稿變動。</p>' +
          ((await backend.list('flows'))
            .filter((f) => f.id !== project.id && f.versions.length)
            .map((f) => btn('inline', f.name || f.graph.name, 'plus', 'secondary', f.id))
            .join('') || '請先發布另一個工作流'),
      )
      break
    case 'inline':
      await inlineVersion(id)
      break
    case 'saveCopy': {
      clearTimeout(persistTimer)
      const graph = { ...copy(app.graph), name: app.graph.name.slice(0, 90) + ' 副本' }
      await load(await backend.save(newId(), graph))
      break
    }
    case 'reloadDraft':
      if (confirm('捨棄這個分頁的修改並重新載入最新草稿？')) {
        clearTimeout(persistTimer)
        await load(await backend.get('flows', project.id))
      }
      break
    case 'save':
      await save()
      toast('已儲存草稿')
      break
    case 'undo':
    case 'redo':
      historyStep(action)
      break
    case 'projects':
      await save()
      await projects()
      break
    case 'adopt': {
      const result = traceRun?.steps[id]?.output
      check(result?.kind === 'plan', '請先開啟對應的工作流')
      const graph = copy(result.graph)
      compile(graph)
      await create({ ...graph, budget: 0, character: '' })
      break
    }
    case 'team': {
      const target = backend,
        generation = dialogGeneration
      const { openTeam } = await import('./team-panel.mjs')
      const ensure = () => check(currentOwner() && backend === target, '任務工作區已切換')
      ensure()
      if (generation === dialogGeneration)
        openTeam({ providers, local: backend === local, ensure, show, create, failure })
      break
    }
    case 'agent': {
      const { openAgent } = await import('./agent-panel.mjs')
      openAgent({ catalog: await backend.tools(), local: backend === local, show, create, failure })
      break
    }
    case 'describe':
      show(
        '描述任務',
        '<p>本機依關鍵字建立草稿，不會自動發布。可辨識日程、天氣、記憶、世界書、摘要、文件與貼文草稿。</p>' +
          field('description', '任務描述', '整理今天的行程和天氣簡報') +
          btn('generate', '建立草稿', '', 'primary'),
      )
      break
    case 'generate':
      await create(naturalDraft($('#description').value))
      break
    case 'new':
      await create(chain('未命名工作流'))
      break
    case 'open':
      await load(await backend.get('flows', id))
      break
    case 'duplicate': {
      const f = await backend.get('flows', id)
      await create({ ...f.graph, name: f.graph.name + ' 副本' })
      break
    }
    case 'drop':
      check(id !== project.id, '請先切換到另一份工作流')
      if (confirm('確定移除此工作流和發布版本？')) {
        await backend.remove('flows', id)
        await projects()
      }
      break
    case 'versions':
      show(
        '版本紀錄',
        project.versions
          .slice()
          .reverse()
          .map(
            (v) =>
              '<div class="record row wrap"><b>v' +
              v.version +
              '</b><small>' +
              time(v.at) +
              '</small>' +
              btn('restore', '載入至草稿', '', 'secondary', v.version) +
              '</div>',
          )
          .join('') || '尚未發布',
      )
      break
    case 'restore': {
      const v = project.versions[+id - 1]
      check(v, '找不到版本')
      const before = app.graph
      app.graph = copy(v.graph)
      commit(before)
      $('#name').value = app.graph.name
      close()
      board.select(null, false, false)
      board.fit()
      break
    }
    case 'publish':
      await publish()
      break
    case 'run':
      await openRun()
      break
    case 'launch': {
      const run = await backend.start(project.id, +id, $('#message').value, newId('r'), {
        step: $('#step').checked,
        manual: backend === local,
      })
      traceLimit = 40
      selectedRun = run.id
      close()
      await showTab('trace')
      break
    }
    case 'settings':
      close()
      board.select(null)
      break
    case 'applyGraph': {
      applySettings()
      panelPending = false
      clearTimeout(panelTimer)
      await save()
      close()
      toast('設定已儲存')
      break
    }
    case 'apply':
      apply()
      await save()
      break
    case 'moreTools':
      libraryLimit += 60
      library()
      break
    case 'favorite':
      toggleFavorite(starScope(), id)
      if (modal.open) showTemplates()
      else library()
      break
    case 'openSkills':
      close()
      await showTab('skills')
      break
    case 'add':
      add(id)
      break
    case 'delete':
      removeNodes()
      break
    case 'clone':
      cloneSelection()
      break
    case 'fold':
      change(() => (selected().fold = !selected().fold))
      inspect(false)
      break
    case 'copyRef':
      await navigator.clipboard.writeText(id)
      toast('已複製引用')
      break
    case 'unlink':
      change((g) => g.edges.splice(+id, 1))
      inspect(false)
      break
    case 'link':
      board.connect(selected().id, $('#next').value, $('#when').value)
      break
    case 'more':
      await more()
      break
    case 'library':
      close()
      $('#library').classList.add('open')
      break
    case 'calendarBackup':
      check(backend === local && currentOwner(), '請使用本人裝置工作區。')
      showTemplates()
      $('#findTemplate').value = '行程備份'
      showTemplates()
      modal.scrollTop = 0
      break
    case 'templates':
      showTemplates()
      break
    case 'template':
      await create(libraryTemplates()[+id])
      break
    case 'validate':
      await validateGraph()
      compile(app.graph, backend === local ? (await import('./browser.mjs')).runtime.host.policy : undefined)
      close()
      toast('工作流圖驗證通過')
      break
    case 'export':
      check(
        !app.graph.nodes.some((n) => n.type === 'table'),
        '請從任務紀錄另存整理結果，不能匯出綁定的戰役來源',
      )
      download(app.graph.name + '.json', JSON.stringify(app.graph, null, 2))
      close()
      break
    case 'import':
      show(
        '匯入工作流或技能包',
        '<p>不繼承角色授權或預算。請先核對節點與來源。</p><input id="package" type="file" accept=".json,.zip">' +
          btn('read', '匯入', '', 'primary'),
      )
      break
    case 'read':
      await importData()
      break
    case 'close':
    case 'dismiss':
      close()
      break
    case 'arrange':
      board.arrange()
      break
    case 'fit':
      board.fit()
      break
    case 'box':
      board.box()
      break
    case 'group':
      check(board.selected.size, '請先選取節點')
      board.group()
      break
    case 'plus':
      board.zoom(1.2)
      break
    case 'minus':
      board.zoom(1 / 1.2)
      break
    case 'fullscreen':
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
      break
    case 'compact':
      $('#studio').classList.toggle('compact')
      tabs()
      break
    case 'tab':
      await showTab(id)
      break
    case 'filterRuns':
      showActive = !showActive
      runLimit = 60
      await debug()
      break
    case 'moreRuns':
      runLimit += 60
      await debug()
      break
    case 'moreSteps':
      traceLimit += 40
      await debug()
      break
    case 'tableAgent':
      await briefInput()
      break
    case 'briefEdit':
      await briefInput(id)
      break
    case 'briefResult':
      await briefResult(id)
      break
    case 'tasks':
      await tasks()
      break
    case 'taskTab':
      close()
      await showTab(id)
      break
    case 'taskReceipt':
    case 'exportReceipt':
      await taskReceipt(id, action === 'exportReceipt')
      break
    case 'trace':
      if (inTasks()) close()
      traceLimit = 40
      selectedRun = id
      await showTab('trace')
      break
    case 'review':
      await review(id)
      break
    case 'approve': {
      const [key, node] = id.split(':')
      const view = confirmation
      check(
        modal.open &&
          view &&
          view.target === backend &&
          currentOwner() &&
          view.id === key &&
          view.node === node,
        '請重新核對這個步驟',
      )
      try {
        check(view.token && performance.now() < view.due, '確認已失效，請重新檢查')
        const token = view.token
        const choice = view.selection?.()
        view.token = ''
        $('#modal [data-action=approve]').disabled = true
        await backend.control(key, 'approve', node, token, choice)
      } catch (e) {
        invalidateConfirmation(view)
        throw e
      }
      if (confirmation === view) {
        if (view.fromTasks) await tasks()
        else close()
      }
      await debug()
      break
    }
    case 'pause':
    case 'resume':
    case 'cancel':
    case 'retry':
      check(currentOwner(), '帳號已變更，請重新開啟')
      await backend.control(id, action)
      if (inTasks()) await tasks()
      else close()
      await debug()
      break
    case 'eraseCalendarRun': {
      const receipt = $('#modal[open] .taskReceipt')
      const current = () =>
        backend === local && currentOwner() && modal.open && receipt?.isConnected && receipt.dataset.id === id
      check(current(), '請先開啟本機的執行紀錄。')
      if (
        !confirm(
          '清除這次工作流的輸入、行程備份與操作紀錄？會保留防止重複執行的識別碼。原始行事曆和已下載的檔案會保留。',
        )
      )
        break
      check(current(), '請重新核對這次執行。')
      await local.remove('runs', id)
      if (selectedRun === id) selectedRun = null
      if (traceRun?.id === id) traceRun = null
      if (current()) await tasks()
      await debug()
      break
    }
    case 'erase':
      if (confirm('清除本次輸入、輸出與節點紀錄？將保留防重複執行的識別碼。')) {
        await backend.remove('runs', id)
        selectedRun = null
        traceRun = null
        await showTab('runs')
      }
      break
    case 'event':
      show(
        '發出工作區事件',
        '<p>所有已啟用且名稱相符的排程都會執行。</p>' +
          field('eventId', '事件名稱', id || 'update') +
          field('eventBody', '觸發訊息') +
          btn('emit', '發出事件', '', 'primary'),
      )
      break
    case 'emit': {
      const rows = await backend.emit($('#eventId').value, $('#eventBody').value, newId('e'))
      close()
      await showTab('runs')
      toast('已觸發 ' + rows.length + ' 個工作流')
      break
    }
    case 'schedule':
      await scheduleForm()
      break
    case 'plan':
      await plan()
      break
    case 'toggle':
      await backend.toggle(id)
      await Promise.all([updateCatalog(), debug()])
      break
    case 'unschedule':
      await backend.remove('schedules', id)
      await Promise.all([updateCatalog(), debug()])
      break
    case 'costReport': {
      const { costPanel } = await import('./cost-panel.mjs')
      costPanel(app.graph, (await backend.get('settings', 'budget')) || {}, show)
      break
    }
    case 'budgetLimit':
      show(
        '每日估算額度',
        field('daily', '每日上限 · 虹幣', (await backend.get('settings', 'budget'))?.limit || 0, 'number') +
          btn('setLimit', '儲存', '', 'primary'),
      )
      break
    case 'setLimit': {
      const amount = +$('#daily').value
      check(Number.isSafeInteger(amount) && amount >= 0, '額度無效')
      await backend.budget(amount)
      close()
      await debug()
      break
    }
    case 'angelDraft': {
      check(backend === local && traceRun?.status === 'Completed', '僅能轉存已完成的本機工作流')
      if (
        await saveAngelDraft(
          traceRun.steps[id]?.output,
          window.WOS,
          (message) => confirm(message),
          currentOwner,
        )
      )
        toast('已存至本機草稿，未發布')
      break
    }
    case 'calendarResult': {
      const receipt = $('#modal[open] .taskReceipt')
      const runId = receipt?.dataset.id
      const current = () =>
        currentOwner() &&
        backend === local &&
        !document.hidden &&
        modal.open &&
        receipt?.isConnected &&
        receipt.dataset.id === runId
      check(runId && current(), '請從任務中心重新核對這份紀錄。')
      const { downloadCalendar } = await import('./calendar-panel.mjs')
      const info = receipt.querySelector('[data-calendar-status]')
      info.hidden = false
      info.textContent = '正在核對備份…'
      try {
        const message = await downloadCalendar(local, runId, id, current)
        if (current() && message) info.textContent = message
      } finally {
        if (info.textContent === '正在核對備份…') info.hidden = true
      }
      break
    }
    case 'file': {
      const file = traceRun?.steps[id]?.output
      check(file?.kind === 'text', '找不到文件')
      const name = String(file.name || 'note.txt')
      const safe = /^[\p{L}\d_-][\p{L}\d._-]{0,120}\.(?:md|json|txt|csv|ics)$/iu.test(name)
        ? name
        : 'note.txt'
      if (backend === local && traceRun.history?.some((h) => h.selectedEvents > 0)) {
        const source = traceRun.id
        const current = () =>
          backend === local && traceRun?.id === source && currentOwner() && !document.hidden
        const guard = async () => {
          const latest = await local.get('runs', source)
          const fresh = latest?.steps?.[id]?.output
          check(
            current() &&
              latest?.id === source &&
              !latest.erased &&
              fresh?.kind === 'text' &&
              fresh.text === file.text &&
              fresh.name === file.name,
            '這份本機執行紀錄已變更或清除。',
          )
          return latest
        }
        const latest = await guard()
        if (/\.ics$/i.test(safe)) {
          const flow = await local.get('flows', latest.flow)
          const graph = flow?.versions?.[latest.version - 1]?.graph
          check(graph && current(), '請重新開啟任務紀錄。')
          const direct = graph.edges.some(
            (e) => e.to === id && graph.nodes.some((n) => n.id === e.from && n.type === 'calendar'),
          )
          if (direct) {
            const { downloadCalendar } = await import('./calendar-panel.mjs')
            const message = await downloadCalendar(local, source, id, current)
            if (current() && message) toast(message)
            break
          }
          await guard()
        }
      }
      download(safe, file.text, safe.endsWith('.ics') ? 'text/calendar;charset=utf-8' : 'text/plain')
      break
    }
    case 'skill':
    case 'skillOpen':
      await showSkills(id)
      break
    case 'pack':
      await packageSkill()
      break
    case 'skillDelete':
      if (confirm('刪除這份技能與所有版本？已建立的工作流副本會保留。')) {
        await backend.remove('skills', id)
        debugKey = ''
        await debug()
      }
      break
    case 'skillUse':
    case 'skillExport':
    case 'skillJSON': {
      const [key, num] = id.split(':'),
        skill = await backend.get('skills', key),
        version = +num || skill.versions.length
      const pack = skill.versions[version - 1]
      check(pack, '找不到技能版本')
      if (action === 'skillUse') await create(portable(pack.graph))
      else if (confirm('技能包會包含 Markdown、變數、工具識別碼與節點內容。請確認沒有私人資料後再分享。')) {
        const name = pack.graph.name.replace(/[^\p{L}\d ._-]/gu, '_') + '-v' + version + '.skill.'
        if (action === 'skillExport')
          download(name + 'zip', await exportSkill(pack, version), 'application/zip')
        else download(name + 'json', JSON.stringify({ ...pack, graph: portable(pack.graph) }, null, 2))
      }
      break
    }
    case 'widgetSettings':
      await widgetSettings()
      break
    case 'pinLatest':
    case 'unpin': {
      check(currentOwner() && backend === local, '請在原裝置帳號使用')
      const latest = project.versions.at(-1)
      if (action === 'pinLatest') check(latest, '請先發布')
      await db.change('settings', 'home-pin', () =>
        action === 'unpin' ? undefined : { flow: project.id, version: latest.version },
      )
      await widgetSettings()
      break
    }
    case 'diagnostics':
      await diagnostics()
      break
    case 'downloadReport':
      check(healthDownload, '請重新整理')
      download('warmth-diagnostics.json', JSON.stringify(healthDownload, null, 2))
      break
    case 'affected': {
      const [flow, node] = id.split(':')
      await save()
      if (project.id !== flow) await load(await backend.get('flows', flow))
      close()
      board.fit()
      if (board.node(node)) board.select(node)
      else {
        board.select(null)
        toast('草稿已不同，請檢查舊版排程。')
      }
      break
    }
    case 'rebind': {
      const n = selected()
      const t = catalog.find((t) => t.id === n?.config.tool)
      check(t && n.type === 'mcp', '找不到目前工具')
      bindingReview = { node: n, signature: t.signature }
      show(
        '更新工具綁定',
        '<p>核對 ' +
          esc(t.source + ' / ' + t.name) +
          ' 的新格式。為避免誤送資料，將清空舊參數。已發布版本及排程不會變動。</p><pre>' +
          pretty(t.schema) +
          '</pre>' +
          btn('confirmRebind', '更新草稿並清空參數', '', 'primary', n.id),
      )
      break
    }
    case 'confirmRebind': {
      const n = selected()
      const t = (await backend.tools()).find((t) => t.id === n?.config.tool)
      check(
        t &&
          n.id === id &&
          n.type === 'mcp' &&
          n === bindingReview?.node &&
          t.signature === bindingReview.signature &&
          selected() === n,
        '工具已變更，請重新檢查',
      )
      bindingReview = null
      change(() => {
        n.config = { tool: t.id, signature: t.signature, args: {} }
      })
      close()
      inspect()
      await save()
      break
    }
    case 'bridge': {
      check(backend === local && currentOwner(), '記憶橋接僅限本機餘溫帳號')
      const { openBridge } = await import('./memory.mjs')
      await openBridge({ api, show, M, people, modal })
      break
    }
    case 'resources':
      await resources()
      break
    case 'discover':
      await discover(id)
      break
    case 'asset': {
      const { item, key, server, origin } = assets[+id]
      const n =
        key === 'prompts'
          ? makeNode('prompt', 0, { name: item.name, args: {}, server, origin })
          : makeNode(
              'resource',
              0,
              item.uriTemplate
                ? { template: item.uriTemplate, params: resourceFields(item.uriTemplate), server, origin }
                : { uri: item.uri, server, origin },
            )
      n.label = item.name
      insertNode(n)
      break
    }
    case 'emergency':
      if (id === 'off' || confirm('立即取消此工作區的所有執行並阻止新工作？已送出的操作無法撤回。')) {
        await backend.stop(id === 'on')
        catalog = await backend.tools()
        library()
        close()
        await debug()
      }
      break
    case 'worker':
      if (backend !== local) {
        await switchTo(local)
        break
      }
      show(
        '連接背景主機',
        '<p>只連接這台電腦上的 WARMTH CONNECT。憑證僅留在目前頁面的記憶體中，請核對埠號。兩個工作區的資料與授權分開保存。</p>' +
          field('port', 'localhost 埠號', 8796, 'number') +
          field('key', '主機存取密鑰', '', 'password', 'autocomplete="off"') +
          btn('attach', '連接', '', 'primary'),
      )
      break
    case 'attach': {
      const { remote } = await import('./remote.mjs')
      const token = $('#key').value
      forgetKey()
      await switchTo(remote(+$('#port').value, token))
      break
    }
  }
}
async function switchTo(next) {
  await save()
  const [newTools, flows, schedules] = await Promise.all([
    next.tools(),
    next.list('flows'),
    next.list('schedules'),
  ])
  const target =
    flows.find(
      (f) =>
        f.id === localStorage.getItem('warmth.flow.last.' + db.scope + (next === local ? '' : '-worker')),
    ) ||
    flows[0] ||
    (await next.save(newId(), initial()))
  providers = next === local ? browserProviders : await next.list('models')
  stopWatching()
  streamRetry = 0
  showActive = false
  taskSelection = { group: 'inbox', query: '' }
  backend = next
  catalog = newTools
  trackImpacts(flows, schedules)
  library()
  tab = 'runs'
  tabs()
  $('#project').textContent = next === local ? '我的工作流' : '背景主機'
  await load(target)
}
async function dispatch(action, id) {
  if (pendingAction) return
  pendingAction = true
  try {
    if (!['apply', 'applyGraph', 'dismiss', 'delete'].includes(action)) {
      try {
        flushInspector()
      } catch (e) {
        if (action !== 'close' || !confirm('設定尚未通過驗證。要捨棄未儲存的設定嗎？')) throw e
        inspect(false)
        setSaved(dirty ? '儲存中…' : '已儲存')
      }
    }
    await act(action, id)
  } catch (e) {
    failure(e)
  } finally {
    pendingAction = false
  }
}
async function openRoute() {
  if (!location.hash) return
  if (location.hash.startsWith('#chat=')) {
    const params = new URLSearchParams(location.hash.slice(1))
    const kind = params.get('chat'),
      id = params.get('id'),
      actor = params.get('actor')
    check(
      currentOwner() &&
        M.chatOn(actor) &&
        ((kind === 'run' && /^chat_m_[\w-]{1,112}$/.test(id)) ||
          (kind === 'draft' && /^draft_m_[\w-]{1,112}$/.test(id))),
      '卡片或角色授權已失效',
    )
    check(backend === local, '請先離開背景主機，回到裝置工作區')
    flushInspector()
    await save()
    const run = kind === 'run' ? await db.get('runs', id) : null
    const f = await db.get('flows', kind === 'run' ? run?.flow || 'missing' : id)
    const graph = kind === 'run' ? f?.versions?.[run?.version - 1]?.graph : f?.graph
    check(
      f && graph?.character === actor && M.chatOn(actor) && currentOwner(),
      '找不到這個帳號與角色的本機紀錄',
    )
    if (f.id !== project.id) await load(f)
    if (run) await act('trace', run.id)
    else {
      close()
      board.fit()
    }
    history.replaceState(null, '', location.pathname + location.search)
    return
  }
  if (['skills', 'schedules', 'runs'].includes(location.hash.slice(1))) await showTab(location.hash.slice(1))
  if (/^#table(?:=[a-z0-9_-]{12,64})?$/i.test(location.hash)) {
    const highlight = location.hash.split('=')[1]
    history.replaceState(null, '', location.pathname + location.search)
    return briefInput('', highlight)
  }
  if (location.hash === '#tasks') {
    // WARMTH OS can bring back the same cached window via this route.
    // Consume it here so a second tap after dismissing still fires hashchange.
    if (window.WOS?.live) history.replaceState(null, '', location.pathname + location.search)
    return tasks()
  }
  if (location.hash === '#cloud') await act('cloud')
  if (location.hash === '#devices') await act('linkPanel')
  if (location.hash === '#resources') await resources()
  if (location.hash === '#developer') await diagnostics()
  if (location.hash === '#launch') await launchWidget()
  if (location.hash === '#memory') await act('bridge')
  if (location.hash === '#sandbox') await sandbox()
  if (location.hash === '#templates') await act('templates')
}
export async function mountStudio() {
  if (window.WOS?.live) {
    const back = $('#back')
    back.title = '返回上一頁'
    back.setAttribute('aria-label', back.title)
    back.innerHTML =
      '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="m19 8-8 8 8 8"/></svg>'
    back.addEventListener('click', async (event) => {
      event.preventDefault()
      try {
        flushInspector()
        await save()
        window.WOS.back()
      } catch (e) {
        failure(e)
      }
    })
  }
  $('#category').innerHTML = selector()
  $('#toolbar').innerHTML =
    ib('undo', '撤銷', 'undo') +
    ib('redo', '重做', 'redo') +
    ib('save', '儲存', 'save') +
    btn('publish', '發布', 'publish', 'secondary') +
    btn('run', '執行', 'trigger', 'primary') +
    ib('more', '工作室選單', 'menu')
  $('#toptools').innerHTML =
    btn('library', '節點', 'plus', 'mobile') +
    ib('box', '框選', 'box') +
    ib('group', '群組或取消群組', 'group') +
    ib('arrange', '自動排列', 'layout') +
    ib('settings', '工作流設定', 'data') +
    (document.fullscreenEnabled ? ib('fullscreen', '全螢幕', 'fit') : '')
  $('#zoom').innerHTML =
    ib('minus', '縮小', 'minus') +
    '<span id="scale">100%</span>' +
    ib('plus', '放大', 'plus') +
    ib('fit', '符合畫布', 'fit')
  for (const action of ['undo', 'redo']) $('[data-action="' + action + '"]').id = action
  board = canvas(app)
  tabs()
  await window.WMCPVault?.ready
  await switchTo(local)
  boot()
  localStorage.setItem('warmth.flow.enabled', '1')
  window.addEventListener('hashchange', () => openRoute().catch(failure))
  await openRoute().catch(failure)
  if (window.top !== window) {
    Promise.allSettled([api('characters'), api('ooc-lab/providers')]).then(([a, b]) => {
      people = Array.isArray(a.value) ? a.value : []
      browserProviders = b.value?.providers || []
      if (backend === local) providers = browserProviders
      if (backend === local && !panelPending && !$('#inspector').contains(document.activeElement))
        inspect(false)
    })
    window.top.dispatchEvent(new CustomEvent('warmth:flow-boot'))
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-action]')
    if (b && !b.disabled) dispatch(b.dataset.action, b.dataset.id)
  })
  $('#catalog').ondragstart = (e) => {
    const b = e.target.closest('[data-id]')
    if (b) e.dataTransfer.setData('application/warmth-node', b.dataset.id)
  }
  window.addEventListener('warmth:flow-notice', (e) => toast(e.detail))
  $('#inspector').addEventListener('dragstart', (e) => {
    const ref = e.target.closest('[data-action=copyRef]')
    if (ref) e.dataTransfer.setData('text/plain', ref.dataset.id)
  })
  $('#inspector').addEventListener('input', (e) => {
    if (['when', 'next'].includes(e.target.id)) return
    if (e.target.id === 'walletMode') {
      const tier = window.top.YWLen.lens.find((t) => t.id === e.target.value)
      $('#cost').readOnly = !!tier
      $('#cost').value = tier?.rc || 100
    }
    if (e.target.id === 'raw') {
      rawEdited = true
      $('#quick').disabled = true
    }
    panelPending = true
    setSaved('正在編輯…')
    clearTimeout(panelTimer)
    panelTimer = setTimeout(() => {
      try {
        flushInspector()
      } catch (e) {
        failure(e)
      }
    }, 600)
  })
  $('#viewport').addEventListener(
    'pointerdown',
    (e) => {
      try {
        flushInspector()
      } catch (error) {
        e.stopImmediatePropagation()
        failure(error)
      }
    },
    true,
  )
  window.addEventListener('pagehide', () => {
    try {
      flushInspector()
      if (dirty) void save().catch(() => {})
    } catch {}
  })
  $('#name').oninput = (e) => {
    app.graph.name = e.target.value
    mark()
  }
  $('#category').onchange = $('#search').oninput = () => {
    libraryLimit = 60
    library()
    $('#catalog').scrollTop = 0
  }
  window.addEventListener('keydown', (e) => {
    if (modal.open) return
    const meta = e.ctrlKey || e.metaKey,
      key = e.key.toLowerCase()
    if (meta && key === 's') {
      e.preventDefault()
      dispatch('save')
      return
    }
    if (e.target.closest('input,textarea,select,[contenteditable]')) return
    if (key === 'escape') {
      board.setWire(null)
      dispatch('close')
      return
    }
    if (meta && key === 'a') {
      e.preventDefault()
      board.selected.clear()
      for (const n of app.graph.nodes) board.selected.add(n.id)
      board.draw()
      inspect(false)
      return
    }
    const action = meta
      ? { g: 'group', z: e.shiftKey ? 'redo' : 'undo', y: 'redo', d: 'clone' }[key]
      : { delete: 'delete', backspace: 'delete' }[key]
    if (action) {
      e.preventDefault()
      dispatch(action)
    }
  })
  window.addEventListener('storage', async (e) => {
    if (e.key?.endsWith('warmth.connect.servers') && backend === local) {
      updateCatalog().catch(failure)
    }
  })
  window.addEventListener('beforeunload', (e) => {
    if (dirty || panelPending) {
      e.preventDefault()
      e.returnValue = ''
    }
  })
  // Rendering the task list is independent of running a workflow. A
  // covered iframe has document.hidden === false, even after returning Home.
  window.__wosKeep = () =>
    !!(dirty || panelPending || pendingAction || runtime.controllers.size) && currentOwner()
  let pollTimer = 0
  function poll() {
    if (!editorVisible || pendingAction || refreshing || !currentOwner()) return
    refreshing = true
    const update = modal.open && $('#taskScreen') ? checkInbox() : debug()
    update.catch(e => { if (editorVisible && currentOwner()) failure(e) })
      .finally(() => { refreshing = false })
  }
  function visibility(visible) {
    if (!visible) {
      editorVisible = false
      clearInterval(pollTimer)
      pollTimer = 0
      ++refresh
      stopWatching()
    } else if (!pollTimer && currentOwner()) {
      const resume = !editorVisible
      editorVisible = true
      pollTimer = setInterval(poll, 900)
      if (resume) poll()
    }
  }
  if (window.WOS?.onVisibility) window.WOS.onVisibility(visibility)
  else {
    const sync = () => visibility(!document.hidden)
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pagehide', () => visibility(false))
    window.addEventListener('pageshow', sync)
    sync()
  }
}

// Shared by the device and private Connect worker. No input, model response,
// provider URL, file name, tool argument, transaction reference or user ID is
// included in a portable receipt. Detailed traces stay in the active store.
import { button as btn, esc, states } from './ui.mjs'
import { kinds } from './graph.mjs'

const groups = {
  inbox: '全部',
  review: '待核准',
  work: '進行中',
  paused: '暫停',
  issue: '需檢查',
  closed: '已結束',
}
const actions = { approve: '核准', pause: '暫停', resume: '恢復', retry: '重試', cancel: '取消' }
const number = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0)
const timestamp = (n) => (number(n) <= 8640000000000000 && number(n) ? n : undefined)
const date = (n) => (timestamp(n) ? new Date(n).toLocaleString('zh-TW', { hour12: false }) : '—')
const state = (s) => (typeof s === 'string' && Object.hasOwn(states, s) ? s : 'Unknown')
function category(row) {
  if (row.uncertain || ['Expired', 'Failed'].includes(row.status)) return 'issue'
  if (row.status === 'WaitingApproval') return 'review'
  if (['Queued', 'Running'].includes(row.status)) return 'work'
  if (row.status === 'Paused') return 'paused'
  return 'closed'
}

// Active includes waiting steps outside the last sixty. If a run moves
// between the two reads, use the most recent revision once.
export function taskList(active, recent) {
  const seen = new Map()
  for (const r of [...active, ...recent]) {
    if (!r || r.erased || typeof r.id !== 'string') continue
    const last = seen.get(r.id)
    if (!last || number(last.updated) <= number(r.updated)) seen.set(r.id, r)
  }
  const order = ['review', 'issue', 'paused', 'work', 'closed']
  const items = Array.from(seen.values())
  return items.sort((a, b) => {
    const rank = order.indexOf(category(a)) - order.indexOf(category(b))
    if (rank) return rank
    if (category(a) === 'review') {
      const diff = (timestamp(a.expiresAt) || Infinity) - (timestamp(b.expiresAt) || Infinity)
      if (diff) return diff
    }
    return number(b.updated) - number(a.updated) || a.id.localeCompare(b.id)
  })
}

export function auditReport(run, graph) {
  const nodes = graph?.nodes || []
  const index = new Map(nodes.map((n, i) => [n.id, i + 1]))
  const history = []
  let approved = 0
  for (const action of run.history || []) {
    if (typeof action.action !== 'string' || !Object.hasOwn(actions, action.action)) continue
    if (action.action === 'approve') approved++
    history.push({
      action: action.action,
      step: index.get(action.node),
      reviewedAt: timestamp(action.reviewedAt),
      ...(action.action === 'approve' &&
      nodes[index.get(action.node) - 1]?.type === 'calendar' &&
      number(action.selectedEvents) > 0 &&
      action.selectedEvents <= 50
        ? { selectedEvents: action.selectedEvents }
        : {}),
      at: timestamp(action.at),
    })
  }
  let charged = 0,
    receipts = 0,
    inputTokens = 0,
    outputTokens = 0,
    metered = 0
  const steps = []
  for (const [id, s] of Object.entries(run.steps || {})) {
    const step = index.get(id),
      kind = nodes[step - 1]?.type
    const amount = number(s.receipt?.amount)
    if (amount) {
      receipts++
      charged += amount
    }
    if (s.usage) {
      metered++
      inputTokens += number(s.usage.input)
      outputTokens += number(s.usage.output)
    }
    steps.push({
      step,
      kind: typeof kind === 'string' && Object.hasOwn(kinds, kind) ? kind : undefined,
      status: state(s.status),
      attempts: number(s.attempts),
      start: timestamp(s.start),
      ms: number(s.ms),
      uncertain: !!s.uncertain,
      reserved: number(s.cost),
      receipt: amount || undefined,
      inputTokens: s.usage ? number(s.usage.input) : undefined,
      outputTokens: s.usage ? number(s.usage.output) : undefined,
    })
  }
  return {
    format: 'warmth.agent.receipt.v1',
    version: number(run.version),
    status: state(run.status),
    created: timestamp(run.created),
    updated: timestamp(run.updated),
    expiresAt: timestamp(run.expiresAt),
    reserved: number(run.cost),
    charged: receipts ? charged : undefined,
    receipts,
    approved,
    inputTokens: metered ? inputTokens : undefined,
    outputTokens: metered ? outputTokens : undefined,
    metered,
    uncertain: steps.some((s) => s.uncertain),
    steps,
    history,
  }
}

export function receiptPanel(run, graph, controls) {
  const summary = auditReport(run, graph)
  const values = [
    ['預留上限', summary.reserved + ' 虹幣'],
    ['收到扣款收據', summary.receipts ? summary.charged + ' 虹幣 · ' + summary.receipts + ' 筆' : '無收據'],
    ['模型用量', summary.metered ? summary.inputTokens + ' 入 / ' + summary.outputTokens + ' 出' : '無資料'],
    ['已核准', summary.approved + ' 次'],
  ]
  const rows = summary.history
    .slice(-80)
    .reverse()
    .map(
      (h) =>
        '<li><strong>' +
        actions[h.action] +
        (h.step ? ' · 步驟 ' + h.step : '') +
        (h.selectedEvents ? ' · 已選 ' + h.selectedEvents + ' 件行程' : '') +
        '</strong> <time>' +
        date(h.at) +
        '</time>' +
        (h.reviewedAt ? '<small>檢視於 ' + date(h.reviewedAt) + '</small>' : '') +
        '</li>',
    )
    .join('')
  return (
    '<section class="taskReceipt"><div class="taskBar">' +
    btn('tasks', '返回任務中心', 'logs') +
    btn('trace', '開啟節點紀錄', '', '', run.id) +
    '</div>' +
    '<h3>' +
    esc(run.name) +
    ' · v' +
    summary.version +
    ' · ' +
    (states[summary.status] || '未知') +
    '</h3>' +
    '<p>建立於 ' +
    date(run.created) +
    '　更新於 ' +
    date(run.updated) +
    '</p>' +
    (run.error ? '<p class="danger">' + esc(run.error) + '</p>' : '') +
    (summary.uncertain
      ? '<p role="alert" class="danger">有操作未取得明確結果。請先核對服務端紀錄，避免重複執行。</p>'
      : '') +
    '<div class="taskBar">' +
    controls(run) +
    '</div>' +
    '<dl>' +
    values.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('') +
    '</dl>' +
    '<p>預留額計入任務預算。扣款只加總已收到的收據，缺少收據時請至錢包或服務商查核。Token 用量僅含有回報的步驟。</p>' +
    '<h3>操作歷程</h3>' +
    (rows ? '<ol>' + rows + '</ol>' : '<p>尚無人工操作。</p>') +
    (summary.history.length > 80 ? '<p>顯示最近 80 次操作。完整清單可匯出。</p>' : '') +
    '<p>匯出保留步驟類型、時間、狀態及用量。移除帳號、名稱、輸入、輸出及交易編號。</p>' +
    btn('exportReceipt', '下載本次紀錄 JSON', 'file', 'secondary', run.id) +
    '</section>'
  )
}

export function openTasks({ root, isLocal, rows, controls, selection, agent, table, calendar = false }) {
  const filters = Object.keys(groups)
  const clean = (text) => String(text || '').toLocaleLowerCase()
  if (!filters.includes(selection.group)) selection.group = 'inbox'
  root.innerHTML =
    '<div class="taskHero"><div><small>WARMTH AGENT</small><h3>' +
    (isLocal ? '這台裝置' : '私人背景主機') +
    '</h3><p>' +
    (isLocal ? '裝置任務需要餘溫保持開啟。' : '主機運行時可關閉網頁。') +
    '</p></div>' +
    btn('tasks', '重新整理', 'time') +
    '</div>' +
    '<div class="taskBar">' +
    (agent ? btn('agent', '建立代理', 'model', 'secondary') + btn('team', '多代理協作', 'merge') : '') +
    (table ? btn('tableAgent', '戰役助理', 'file') : '') +
    (isLocal ? btn('cloud', '雲端任務', 'network') : '') +
    (isLocal && calendar ? btn('calendarBackup', '行程備份', 'file') : '') +
    btn('taskTab', '排程', 'time', '', 'schedules') +
    btn('taskTab', '技能', '', '', 'skills') +
    btn('taskTab', '預算', '', '', 'settings') +
    btn('worker', isLocal ? '連接背景主機' : '切回裝置', 'network') +
    '</div>' +
    '<input id="taskFind" type="search" autocomplete="off" maxlength="120" placeholder="搜尋任務名稱或執行編號" aria-label="搜尋任務">' +
    '<div class="taskBar" id="taskFilters" role="group" aria-label="任務狀態"></div>' +
    '<p id="taskCount" role="status"></p><div id="taskItems"></div>'
  const input = root.querySelector('#taskFind'),
    list = root.querySelector('#taskItems')
  const bar = root.querySelector('#taskFilters')
  input.value = selection.query || ''
  bar.innerHTML = filters
    .map(
      (k) =>
        '<button type="button" data-group="' +
        k +
        '">' +
        groups[k] +
        ' ' +
        (k === 'inbox' ? rows.length : rows.filter((r) => category(r) === k).length) +
        '</button>',
    )
    .join('')
  let limit = 16
  function update() {
    const q = clean(input.value.trim())
    selection.query = input.value
    for (const b of bar.children) b.setAttribute('aria-pressed', String(b.dataset.group === selection.group))
    const matches = rows.filter(
      (r) =>
        (selection.group === 'inbox' || category(r) === selection.group) &&
        (!q || clean(r.name).includes(q) || clean(r.id).includes(q)),
    )
    root.querySelector('#taskCount').textContent = '找到 ' + matches.length + ' 筆 · 含待處理和最近 60 筆紀錄'
    list.innerHTML =
      matches
        .slice(0, limit)
        .map((r) => {
          const ongoing = ['review', 'paused', 'work'].includes(category(r))
          const timer =
            timestamp(r.nextWake) && ongoing
              ? '預計喚醒 ' + date(r.nextWake)
              : timestamp(r.expiresAt) && ongoing
                ? '截止 ' + date(r.expiresAt)
                : '最後更新 ' + date(r.updated)
          const status = states[state(r.status)] || '未知'
          return (
            '<article class="taskRow" data-kind="' +
            category(r) +
            '"><div class="taskTitle"><h3>' +
            esc(r.name) +
            '</h3><span class="badge">' +
            status +
            '</span></div><small>v' +
            number(r.version) +
            ' · 完成 ' +
            number(r.completed) +
            ' 步 · ' +
            timer +
            '</small>' +
            (r.uncertain ? '<p class="danger">有未確認的結果，需先核對服務端紀錄。</p>' : '') +
            '<div class="taskBar">' +
            controls(r) +
            btn('taskReceipt', '紀錄與用量', '', '', r.id) +
            '</div></article>'
          )
        })
        .join('') ||
      '<p class="taskNone">' +
        (rows.length ? '沒有相符的任務。' : '還沒有任務。開啟工作流模板，發布後就能執行。') +
        '</p>'
    if (!rows.length) list.innerHTML += btn('templates', '開啟模板中心', 'layout', 'secondary')
    if (matches.length > limit) {
      list.insertAdjacentHTML('beforeend', '<button type="button" id="taskMore">再顯示 16 筆</button>')
      list.querySelector('#taskMore').onclick = () => {
        const old = limit
        limit += 16
        update()
        list.children[old]?.querySelector('button')?.focus()
      }
    }
  }
  input.oninput = () => {
    limit = 16
    update()
  }
  bar.onclick = (event) => {
    const key = event.target.closest('[data-group]')?.dataset.group
    if (!filters.includes(key)) return
    selection.group = key
    limit = 16
    update()
  }
  update()
}

import { button as btn, esc, pretty } from './ui.mjs'

// A changed binding is a review item, never an automatic migration. Versions
// used by schedules can remain affected even if the current draft is repaired.
export function impacts(flows, catalog, schedules = []) {
  const tools = new Map(catalog.map((t) => [t.id, t.signature]))
  const versions = new Map()
  for (const s of schedules) {
    if (!s.on) continue
    if (!versions.has(s.flow)) versions.set(s.flow, new Set())
    versions.get(s.flow).add(s.version)
  }
  const result = []
  function scan(flow, graph, version) {
    if (!graph) return
    for (const n of graph.nodes)
      if (n.type === 'mcp') {
        const signature = tools.get(n.config.tool)
        if (signature && signature === n.config.signature) continue
        result.push({
          flow: flow.id,
          version,
          name: graph.name,
          step: n.id,
          label: n.label,
          reason: signature ? '來源、授權或 Schema 已變更' : '服務停用、未授權或工具不可用',
        })
      }
  }
  for (const flow of flows) {
    scan(flow, flow.graph, 0)
    const targets = versions.get(flow.id) || new Set()
    if (flow.versions.length) targets.add(flow.versions.length)
    for (const version of targets) scan(flow, flow.versions[version - 1]?.graph, version)
  }
  return result
}
export function health(rows, local) {
  // Return a positive list. No URLs, traces, labels, third-party text, tool
  // arguments, vault references, session identifiers or raw errors are exported.
  return rows.map((s) => ({
    transport: ['stdio', 'http', 'sse'].includes(s.transport) ? s.transport : 'other',
    protocol: String(local ? s.info?.proto || '' : s.protocol || '').match(/^\d{4}-\d\d-\d\d$/)?.[0] || null,
    status: local
      ? s.locked
        ? 'locked'
        : !s.on
          ? 'disabled'
          : s.err
            ? 'failed'
            : s.okAt
              ? 'discovered'
              : 'unverified'
      : s.stopped
        ? 'stopped'
        : !s.enabled
          ? 'disabled'
          : s.quarantined
            ? 'quarantined'
            : s.stale
              ? 'stale'
              : s.oauth && !s.authorized
                ? 'auth'
                : s.online
                  ? 'online'
                  : s.errors
                    ? 'failed'
                    : 'unverified',
    latency: Number.isFinite(s.latency) ? s.latency : null,
    synchronized: Number.isSafeInteger(local ? s.okAt : s.at) ? (local ? s.okAt : s.at) : null,
    tools: local
      ? Array.isArray(s.tools)
        ? s.tools.length
        : 0
      : Number.isSafeInteger(s.tools)
        ? s.tools
        : 0,
    errors: Number(local ? s.failures : s.errors) || 0,
    excluded: Number(s.info?.excludedTools) || 0,
  }))
}
const status = {
  locked: '憑證鎖定',
  disabled: '已停用',
  stopped: '已停止',
  discovered: '曾成功同步',
  unverified: '尚未確認',
  failed: '連線失敗',
  quarantined: '已隔離',
  stale: '等待重新同步',
  auth: '等待授權',
  online: '連線中',
}
export function renderReport({ rows, health, impacts, local, catalog }) {
  const affected = impacts
    .slice(0, 100)
    .map(
      (row) =>
        '<div class="record"><div class="row wrap"><b>' +
        esc(row.name) +
        '</b><span class="badge">' +
        (row.version ? 'v' + row.version : '草稿') +
        '</span>' +
        btn('affected', '檢查草稿', '', 'secondary', row.flow + ':' + row.step) +
        '</div><p>' +
        esc(row.label) +
        ' · ' +
        esc(row.reason) +
        '</p></div>',
    )
    .join('')
  const servers = health
    .map(
      (s, i) =>
        '<article class="record"><div class="row wrap"><b>' +
        esc(rows[i].name) +
        '</b><span class="badge">' +
        status[s.status] +
        '</span></div>' +
        '<p>' +
        esc(s.transport) +
        ' · ' +
        esc(s.protocol || '未協商') +
        ' · ' +
        s.tools +
        ' 個工具 · ' +
        (s.latency ?? '—') +
        ' ms</p>' +
        '<small>最後同步 ' +
        (s.synchronized ? esc(new Date(s.synchronized).toLocaleString('zh-TW')) : '—') +
        ' · 連續失敗 ' +
        s.errors +
        ' 次' +
        (s.excluded ? ' · 已排除 ' + s.excluded + ' 個宣告異常的工具' : '') +
        '</small></article>',
    )
    .join('')
  return (
    '<p>' +
    (local ? '裝置模式 · 顯示上次握手結果，實際可用性需測試連線。' : '主機模式 · 狀態由主機回報。') +
    '</p>' +
    '<div class="row wrap">' +
    btn('diagnostics', '重新整理', 'logs', 'secondary') +
    btn('downloadReport', '下載匿名診斷', 'file') +
    (local ? '<a href="Connect.html#mcp">管理服務</a>' : btn('serviceList', '管理服務', 'mcp')) +
    '</div>' +
    '<h3>待核對的節點 · ' +
    impacts.length +
    '</h3>' +
    (affected
      ? '<p>已發布流程不會自動修改。確認工具來源及參數，更新草稿後重新發布。使用舊版的排程需另外調整。</p>' +
        affected +
        (impacts.length > 100 ? '<small>顯示前 100 筆</small>' : '')
      : '<p class="muted">草稿、最新發布版本和啟用中的排程沒有失效的 MCP 工具綁定。</p>') +
    '<h3>服務 · ' +
    rows.length +
    '</h3>' +
    (servers || '<p class="muted">尚未加入服務。</p>') +
    '<details><summary>可用工具 ' +
    catalog.length +
    ' 個 · 只讀 Schema</summary><input type="search" id="schemaQuery" placeholder="搜尋已註冊的工具" aria-label="搜尋已註冊的工具"><div id="schemaOutput"></div></details>'
  )
}
export function describeSchemas(catalog, q) {
  const text = q.trim().toLowerCase()
  const matching = catalog.filter((t) => (t.name + ' ' + t.source).toLowerCase().includes(text))
  return (
    matching
      .slice(0, 20)
      .map(
        (t) =>
          '<details><summary>' +
          esc(t.source + ' · ' + t.name) +
          '</summary><pre>' +
          pretty({ input: t.schema, output: t.outputSchema, risk: t.risk ?? t.need }) +
          '</pre></details>',
      )
      .join('') + (matching.length > 20 ? '<p>鍵入完整工具名稱以縮小範圍。</p>' : '')
  )
}

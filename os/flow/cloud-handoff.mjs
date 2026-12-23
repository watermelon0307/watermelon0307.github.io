import { analyze } from './cloud-metrics.mjs'
import { check, kinds } from './graph.mjs'
import { validateCloud, executeCloud, deviceResult } from './cloud.mjs'
import { esc, pretty, button as btn } from './ui.mjs'

export const states = {
  queued: '已排程',
  running: '執行中',
  paused: '已暫停',
  cancelled: '已取消',
  done: '已完成',
  failed: '失敗',
}
const label = {
  submitted: '確認排程', taken: '裝置接手', completed: '已交回結果', expired: '接手逾時',
  recalled: '收回接手', paused: '已暫停', resumed: '恢復排程', cancelled: '已取消',
  dispatched: '送往雲端', claimed: '雲端接收', retry: '等候重試', failed: '執行失敗',
}
const source = { owner: '本人', device: '裝置', cloud: '雲端' }
export const display = (time) => new Date(time).toLocaleString('zh-TW', { hour12: false })
export const back = btn('cloud', '回到雲端任務')
const audit = id => btn('cloudJournal', '執行收據', '', 'secondary', id)
const stamp = v => esc(display(v))
const remaining = (r) => '已完成 ' + r.completed + ' 次 · 剩餘 ' + r.remaining + ' 次'

export function taskCard(r) {
  const active = ['queued', 'running', 'paused'].includes(r.state)
  const paused = r.state === 'paused'
  const canReview = Number.isSafeInteger(r.revision)
  const next = r.device ? '接手有效至 ' + stamp(r.deviceUntil)
    : paused || r.state === 'queued' ? '排定 ' + stamp(r.due) : '更新 ' + stamp(r.updated)
  const control = paused
    ? (canReview ? btn('cloudReview', '在這台接手', '', 'primary', r.id) : '') +
      btn('cloudResume', '恢復雲端排程', '', 'secondary', r.id)
    : btn('cloudPause', r.device ? '收回接手' : '暫停', '', 'secondary', r.id)
  return `<article class="card cloudTask">
    <div class="heading"><b>${esc(r.name)} · v${esc(r.version)}</b>
      <small>${r.device ? '裝置接手中' : esc(states[r.state])}</small></div>
    <p>${esc(remaining(r))}<br>${next}</p>
    <div class="actions">
      ${r.hasResult ? btn('cloudResult', '查看結果', '', 'secondary', r.id) : ''}
      ${canReview ? audit(r.id) : ''}
      ${active ? control + btn('cloudCancel', '取消', '', 'danger', r.id) : btn('cloudErase', '清除', '', 'danger', r.id)}
    </div></article>`
}

// Build an export from explicit scalar fields; never serialize the RPC
// response directly, even if a later server returns more information.
export function auditReceipt(trace) {
  const fail = '收據格式不正確'
  const count = (n) => {
    check(Number.isSafeInteger(n) && n >= 0, fail)
    return n
  }
  const name = (names, key) => {
    check(typeof key === 'string' && Object.hasOwn(names, key), fail)
    return key
  }
  const instant = value => {
    check(typeof value === 'string' && /^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(value) &&
      Number.isFinite(Date.parse(value)), fail)
    return new Date(value).toISOString()
  }
  const fields = r => ({
    revision: count(r.revision), state: name(states, r.state),
    completed: count(r.completed), remaining: count(r.remaining),
  })
  check(Array.isArray(trace.events) && trace.events.length <= 96, fail)
  return {
    format: 'warmth.flow.receipt.v1',
    version: count(trace.version),
    ...fields(trace),
    events: trace.events.map(e => {
      const item = { ...fields(e), event: name(label, e.event), source: name(source, e.source),
        at: instant(e.at), due: instant(e.due) }
      if (e.receipt != null) {
        check(typeof e.receipt === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(e.receipt), fail)
        item.receipt = e.receipt
      }
      return item
    }),
  }
}

const timingLabels = {
  scheduled: '到期至首次派送', delivery: '派送至雲端接收', processing: '接收至完成',
  overall: '本次派送至完成', handoff: '裝置接手至完成', retryWait: '登記重試至再次派送',
  dueToResult: '到期至結果寫回', recovery: '首次派送至重試成功',
}
export function elapsed(ms) {
  if (ms < 1000) return ms + ' 毫秒'
  const hours = Math.floor(ms / 3600000)
  const minutes = Math.floor(ms / 60000) % 60
  const seconds = ms % 60000 / 1000
  return [hours && hours + ' 小時', minutes && minutes + ' 分', seconds && seconds + ' 秒'].filter(Boolean).join(' ')
}
function timingNote(note) {
  const parts = Object.entries(timingLabels).filter(([key]) => note[key] != null)
    .map(([key, text]) => text + ' ' + elapsed(note[key]))
  if (note.gap) parts.push('缺少連續紀錄，僅顯示能核對的區間')
  if (note.resumed) parts.push('已手動恢復，不計入首次派送延遲')
  return parts.length ? '<small>' + esc(parts.join(' · ')) + '</small>' : ''
}
function breakdown(report, longest) {
  if (!longest) return ''
  const title = report.intervals.dueToResult.count === 1 ? '這次排程' : '耗時最久的排程'
  const retry = longest.retries
    ? '先前嘗試與等待重試（' + longest.retries + ' 次） · ' + elapsed(longest.beforeSuccess) + '<br>'
    : ''
  return `<p data-breakdown><b>${title} · 共 ${elapsed(longest.total)}</b><br>
    等待首次派送 · ${elapsed(longest.scheduled)}<br>
    ${retry}成功派送到接收 · ${elapsed(longest.delivery)}<br>
    接收到寫回結果 · ${elapsed(longest.processing)}</p>`
}
function timingSummary(id, report, longest) {
  if (!report.actions) return ''
  const c = report.counts
  const samples = Object.entries(report.intervals).filter(([, s]) => s.count)
    .map(([key, s]) => `<p><b>${esc(timingLabels[key])}</b> · ${s.count} 次<br>
      ${s.count === 1 ? elapsed(s.maxMs) : '中位 ' + elapsed(s.medianMs) + ' · 最長 ' + elapsed(s.maxMs)}
      ${s.p95Ms == null ? '' : ' · P95 ' + elapsed(s.p95Ms)}</p>`).join('')
  return `<article class="card cloudTask" data-timing>
    <b>最近 ${report.actions} 個動作</b>
    <p>雲端派送 ${c.dispatched} 次 · 接收 ${c.claimed} 次 · 完成 ${c.cloudDone} 次<br>
    等候重試 ${c.retry} 次 · 失敗 ${c.failed} 次<br>
    裝置接手 ${c.taken} 次 · 完成 ${c.deviceDone} 次 · 逾時 ${c.expired} 次 · 收回 ${c.recalled} 次</p>
    ${report.coverage === 'partial' ? '<p>只保留了部分過程，統計可能缺少先前動作。</p>' : ''}
    <details><summary>查看耗時與下載統計</summary>
      ${breakdown(report, longest)}
      ${samples || '<p>還沒有能核對的時間區間。</p>'}
      ${report.intervals.dueToResult?.count ? `<p class="muted">到期至結果寫回包含等待派送與自動重試。暫停、手動恢復、裝置接手或過程缺漏的回合不列入。${report.intervals.recovery.count ? '等待上一次派送逾時的時間計在先前嘗試內，登記重試後才開始計算再次派送的等待時間。' : ''}</p>` : ''}
      <p class="muted">依伺服器收據計算。首次派送延遲排除重試與手動恢復。滿 20 筆才顯示 P95，表示至少 95% 的紀錄在該時間內。統計檔只含次數、涵蓋範圍和耗時，不含接手編號與日期。</p>
      <div class="actions">${btn('cloudTiming', '下載耗時統計', '', 'secondary', id)}</div>
    </details></article>`
}

export function historyView(id, trace) {
  const { report, notes, finishes, longest } = analyze(trace)
  const rows = trace.events.map((r, index) => `<li>
    <b>${esc(label[r.event] || r.event)}</b> · ${esc(source[r.source] || r.source)}
    ${index === longest?.index && report.intervals.dueToResult.count > 1 ? '<small>耗時最久的排程</small>' : ''}
    <small>第 ${esc(r.revision)} 版紀錄 · ${stamp(r.at)}</small>
    ${esc(remaining(r))}${timingNote({ ...notes[index], ...finishes[index] })}
    ${r.receipt ? '<small>接手編號 ' + esc(r.receipt) + '</small>' : ''}</li>`).reverse()
  return `<p>流程 v${esc(trace.version)} · ${esc(states[trace.state])}<br>${esc(remaining(trace))}</p>
    <div class="actions">${back}${btn('cloudJournal', '重新整理', '', 'secondary', id)}
      ${btn('cloudExport', '匯出收據', '', 'secondary', id)}</div>
    <p class="muted">以此裝置時區顯示最近 96 個動作。收據使用 UTC，含接手編號，不含原始輸入與輸出。舊版工作從升級後的下一個動作開始記錄。</p>
    ${timingSummary(id, report, longest)}
    <ol class="cloudTrace">${rows.join('') || '<li>目前還沒有紀錄。</li>'}</ol>`
}

export function reviewTask(id, revision, data) {
  check(data.revision === revision && data.remaining > 0, '排程已變更，請重新整理')
  const job = validateCloud(data.job)
  const receipt = crypto.randomUUID()
  const next = data.remaining > 1 ? '這次完成後仍會暫停，請自行決定何時恢復雲端排程。' : '這是最後一次。'
  const when = Date.parse(data.due) > Date.parse(data.now)
    ? '尚未到期。確認後會提前執行並用掉這一次排程。'
    : '確認後立即執行這一次。'
  const nodes = job.graph.nodes.map(n => esc(kinds[n.type])).join('、')
  const html = `<article class="card cloudTask"><b>${esc(job.graph.name)} · v${job.version}</b>
    <p>原定 ${stamp(data.due)} · ${esc(remaining(data))}</p>
    <p><strong>${when}</strong>${next}</p>
    <p>在這台裝置處理 ${job.graph.nodes.length} 個步驟並回傳結果。只處理已上傳的資料，不讀本機檔案、不呼叫模型或外部工具，也不扣虹幣。</p>
    <p>${nodes}</p>
    <details><summary>完整輸入和流程</summary><pre>${pretty(job)}</pre></details></article>
    <p>原始輸入</p><pre>${esc(job.message) || '（空白）'}</pre>
    <p>確認後請保持此頁開啟。裝置接手有效 90 秒。若中斷或逾時，請先查收據，不會自動改由雲端補跑。</p>
    <div class="actions">${back}${btn('cloudTake', '確認接手並立即執行一次', '', 'primary', id)}</div>`
  return { id, revision, receipt, job, html, expires: Date.now() + 300000 }
}

// Associate only the metadata receipt with the confirmation screen. A
// lease stays in the running closure. A missing reply is never a reason
// to repeat a computation or to take a second occurrence.
export async function runOnce(task, request, show, active) {
  const { id, revision, receipt, job } = task
  const guard = () => check(active() && !window.WMCP.stopped(), '授權已失效或已緊急停用')
  guard()
  check(task.expires > Date.now(), '確認已逾時，請重新核對')
  const done = () => show('接手完成', `<p>雲端已確認一次結果。若還有下一次，工作會保持暫停。</p>
    <small>接手編號 ${esc(receipt)}</small><div class="actions">
    ${btn('cloudResult', '查看結果', '', 'primary', id)}${audit(id)}${back}</div>`)
  let claimed, sent = false
  try {
    show('裝置接手', '<p role="status">確認排程版本與接手權限…</p>')
    claimed = await request('take', { id, revision, receipt, confirm: true })
    guard()
    check(claimed.receipt === receipt && claimed.lease, '無法核對接手編號')
    show('裝置接手', '<p role="status">這台裝置正在處理已核對的資料…</p>')
    const result = await executeCloud(job)
    guard()
    deviceResult(job, result)
    sent = true
    await request('deviceFinish', { id, receipt, lease: claimed.lease, result })
    return done()
  } catch {
    if (!active()) return
    if (claimed && !sent) {
      try { await request('pause', { id, revision: claimed.revision }) } catch { /* lease will expire */ }
    }
    let known
    try {
      known = (await request('journal', { id })).events.findLast(r => r.receipt === receipt)
    } catch { /* keep the reference for manual reconciliation */ }
    if (!active()) return
    if (known?.event === 'completed') return done()
    const msg = !known ? '無法確認接手狀態。請連網並查閱執行收據，核對接手編號後再試。'
      : known.event === 'taken' ? '仍在等待結果。可先查收據，或返回清單收回這次接手。'
      : '這次接手未交回結果。請先檢查任務是否已暫停、逾時或取消。'
    return show('接手狀態', `<p role="alert">${msg}</p><small>接手編號 ${esc(receipt)}</small>
      <div class="actions">${audit(id)}${back}</div>`)
  }
}

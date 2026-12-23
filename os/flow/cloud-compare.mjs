// The user chooses existing receipts. This reader only has a journal
// callback. It cannot run, mutate, schedule or read the output of a job.
import { analyze, distribution } from './cloud-metrics.mjs'
import { auditReceipt, states, elapsed, display, back } from './cloud-handoff.mjs'
import { check } from './graph.mjs'

import { button as btn, esc } from './ui.mjs'

export const limit = 10
const validId = id => typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
const natural = n => Number.isSafeInteger(n) && n >= 0
const valid = item => item && validId(item.id) && natural(item.revision) && item.revision > 0 &&
  natural(item.version) && natural(item.completed) && natural(item.remaining) &&
  Object.hasOwn(states, item.state) && typeof item.name === 'string' && Number.isFinite(Date.parse(item.updated))

export function candidates(list) {
  const seen = new Set()
  return list.flatMap((item, index) => {
    if (!valid(item) || seen.has(item.id)) return []
    seen.add(item.id)
    const { id, name, version, revision, updated, state, completed, remaining } = item
    // Only the on-screen chooser needs names and list positions. Preserve
    // order even if two tasks have identical titles and finish together.
    return [{ id, name, version, revision, updated, state, completed, remaining, index }]
  })
}

function checked(row, raw) {
  const trace = auditReceipt(raw)
  // Do not combine an older list entry with a newer journal (including a
  // change that leaves the state unchanged, such as a new recurring run).
  check(['revision', 'version', 'completed', 'remaining', 'state'].every(k => row[k] === trace[k]),
    '任務已有新紀錄，請重新整理清單再比較。')
  const last = trace.events.at(-1)
  if (last) {
    check(['revision', 'completed', 'remaining', 'state'].every(k => last[k] === trace[k]),
      '收據與任務狀態不一致，請重新整理。')
  }
  const { report, finishes, longest } = analyze(trace)
  const measured = finishes.flatMap(f => f.dueToResult == null ? [] : [f.dueToResult])
  const recovered = finishes.filter(f => f.recovery != null).length
  const { cloudDone, deviceDone, retry } = report.counts
  check(cloudDone + deviceDone <= row.completed && measured.length <= cloudDone,
    '完成紀錄不一致，請重新整理。')
  return { row, coverage: report.coverage, cloudDone, deviceDone, retry, recovered, measured, longest }
}

export async function compare(items, read, active, progress = () => {}) {
  check(Array.isArray(items) && items.length >= 2 && items.length <= limit && items.every(valid) &&
    new Set(items.map(row => row.id)).size === items.length, '請選取 2 至 10 筆不同的任務。')
  const rows = Array(items.length)
  let cursor = 0, done = 0, stopped = false
  const ensure = () => check(!stopped && active(), '已停止比對。')
  async function worker() {
    try {
      while (cursor < items.length) {
        ensure()
        const index = cursor++
        const row = items[index]
        const input = await read(row.id)
        ensure()
        rows[index] = checked(row, input)
        progress(++done, items.length)
      }
    } catch (error) {
      stopped = true
      throw error
    }
  }
  await Promise.all([worker(), worker()])
  ensure()
  const sum = key => rows.reduce((n, r) => n + r[key], 0)
  const slowest = rows.reduce((best, r) => r.longest &&
    (!best || r.longest.total > best.longest.total) ? r : best, null)
  // Pool the individual completed runs, never medians or per-job maxima.
  // No individual row, identifier, name or timestamp belongs in a download.
  const count = state => rows.filter(r => r.row.state === state).length
  const report = {
    format: 'warmth.flow.comparison.v1',
    jobs: rows.length,
    states: Object.fromEntries(Object.keys(states).map(key => [key, count(key)])),
    coverage: Object.fromEntries(['complete', 'partial', 'empty'].map(key =>
      [key, rows.filter(r => r.coverage === key).length])),
    runs: { cloud: sum('cloudDone'), device: sum('deviceDone'), retries: sum('retry'), recovered: sum('recovered') },
    dueToResult: distribution(rows.flatMap(r => r.measured)),
  }
  return { rows, slowest, report }
}

// Keep the review and report in the existing Cloud dialog. No selections
// or measurements are stored in a project, journal, browser store or URL.
function title(r) {
  return `第 ${r.index + 1} 筆 · <bdi>${esc(r.name)}</bdi> · v${r.version}`
}

export function chooser(items, picked) {
  return `<p>挑選 2 至 ${limit} 筆任務。按「讀取所選收據」後，才會向伺服器讀取這幾筆的執行紀錄。只核對時間和狀態，不讀輸入或輸出，也不會重跑任務。</p>
    <div data-flow-chooser>
      <div class="actions">${btn('cloudCompareRead', '讀取所選收據', '', 'primary')}${back}</div>
      <p role="status" data-count></p>
      <div role="group" aria-label="選擇收據">
      ${items.map(r => `<label class="card batchChoice">
        <input type="checkbox" value="${r.index}" ${picked.has(r.id) ? 'checked' : ''}>
        <span><b>${title(r)}</b><br>${esc(states[r.state])} · 完成 ${r.completed} 次<br>
          <small>更新於 ${esc(display(r.updated))}</small></span></label>`).join('')}
      </div>
      ${items.length > 4 ? `<div class="actions">${btn('cloudCompareRead', '讀取所選收據', '', 'primary')}${back}</div>` : ''}
    </div>`
}

export function selectRows(root, items) {
  const boxes = Array.from(root.querySelectorAll('input[type="checkbox"]'))
  const selected = new Set(boxes.filter(b => b.checked).map(b => b.value))
  const rows = items.filter(r => selected.has(String(r.index)))
  check(selected.size === rows.length && boxes.length === items.length, '清單已變更，請重新整理。')
  return rows
}

export function selection(root, items) {
  const update = () => {
    const count = selectRows(root, items).length
    root.querySelector('[data-count]').textContent = '已選 ' + count + ' / ' + limit + ' 筆' +
      (count < 2 ? '，還需要 ' + (2 - count) + ' 筆。' : count >= limit ? '，請先取消一筆再換選。' : '。')
    for (const b of root.querySelectorAll('input')) b.disabled = !b.checked && count >= limit
    for (const b of root.querySelectorAll('button[data-action=cloudCompareRead]')) b.disabled = count < 2 || count > limit
  }
  root.addEventListener('change', update)
  update()
}

function item(r, slowest) {
  const values = [
    '可計時 ' + r.measured.length + ' 次',
    r.longest ? '最久 ' + elapsed(r.longest.total) : '沒有完整雲端耗時',
    r.retry ? '登記重試 ' + r.retry + ' 次' : '',
    r.recovered ? '補送後完成 ' + r.recovered + ' 次' : '',
    r.deviceDone ? '裝置完成 ' + r.deviceDone + ' 次' : '',
    r.coverage === 'empty' ? '沒有動作紀錄' : r.coverage === 'partial' ? '紀錄不完整' : '',
  ].filter(Boolean)
  return `<article class="card cloudTask" data-measurement>
    <b>${title(r.row)}</b>
    <p>${esc(states[r.row.state])} · 更新於 ${esc(display(r.row.updated))}<br>
    ${values.join(' · ')}</p>
    ${r === slowest ? '<p>這筆有最長的完整雲端耗時。</p>' : ''}
    <div class="actions">${btn('cloudJournal', '執行收據', '', 'secondary', r.row.id)}</div></article>`
}

export function compared({ report: m, slowest, rows }) {
  const d = m.dueToResult, r = m.runs
  const flags = Object.entries(m.states).filter(([, n]) => n)
    .map(([key, n]) => esc(states[key]) + ' ' + n + ' 筆').join(' · ')
  const coverage = m.coverage
  const worst = slowest?.longest
  return `<article class="card cloudTask" data-flow-summary>
    <b>所選 ${m.jobs} 筆任務</b><p>${flags}</p>
    <p>可見紀錄中，雲端完成 ${r.cloud} 次，裝置完成 ${r.device} 次。登記重試 ${r.retries} 次，其中有 ${r.recovered} 個完整回合補送成功。</p>
    <b>到期至結果寫回</b>
    <p>${d.count ? `共 ${d.count} 次 · 中位數 ${elapsed(d.medianMs)}<br>最長 ${elapsed(d.maxMs)}${d.p95Ms == null ? '' : ' · P95 ' + elapsed(d.p95Ms)}` : '目前沒有可以完整計時的雲端回合。'}</p>
    ${worst ? `<details data-slowest><summary>哪一筆等最久？</summary>
      <p>${title(slowest.row)}</p>
      <p>等首次派送 ${elapsed(worst.scheduled)}<br>
      ${worst.retries ? '先前嘗試與等候重試 ' + elapsed(worst.beforeSuccess) + '<br>' : ''}
      成功派送到接收 ${elapsed(worst.delivery)}<br>接收到寫回 ${elapsed(worst.processing)}</p></details>` : ''}
    <p>紀錄完整 ${coverage.complete} 筆 · 不完整 ${coverage.partial} 筆 · 無紀錄 ${coverage.empty} 筆</p>
    <small>每筆最多 96 個動作。只統計能連續核對的雲端回合，滿 20 次才列 P95。單筆任務可執行多次，這些紀錄無法代表整體送達率。</small>
    <div class="actions">${btn('cloudCompareFile', '下載合計統計')}${btn('cloudCompare', '重新選擇')}${back}</div>
    <small>下載只含合計次數與耗時，不含名稱、編號、時間戳記及任務內容。</small></article>
    ${rows.map(r => item(r, slowest)).join('')}`
}

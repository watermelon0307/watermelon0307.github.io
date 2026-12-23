import { candidates, compare, chooser, selectRows, selection, compared, limit } from './cloud-compare.mjs'
import { analyze } from './cloud-metrics.mjs'
import { chain, check } from './graph.mjs'
import { validateCloud } from './cloud.mjs'
import { esc, pretty, download, field, button as btn, $, option } from './ui.mjs'

import { display, back, auditReceipt, taskCard, reviewTask, runOnce, historyView } from './cloud-handoff.mjs'

const selectedAccount = () => {
  const session = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null')
  check(
    session?.user?.id && session.access_token && session.user.id === window.WMCP.owner(),
    '請先在餘溫登入，再開啟雲端任務',
  )
  check(!window.YWIdn?.scope, '雲端任務目前僅開放原始身分')
  return session
}
let pending, transfer, controller, report, comparison
const initialOwner = window.WMCP.owner()
const versions = new Map()
const modal = $('#modal')
function retire() {
  controller?.abort()
  pending = transfer = controller = report = comparison = undefined
  versions.clear()
  if ($('#dialogbody [data-flow-cloud]')) {
    $('#dialogbody').replaceChildren()
    if (modal.open) modal.close()
  }
}
modal.addEventListener('close', () => { if (!modal.open) retire() })
window.addEventListener('pagehide', retire)
document.addEventListener('yw:owner-leaving', retire)
window.top.document.addEventListener('yowen:logout', retire)
window.addEventListener('storage', e => {
  if (!e.key || e.key === 'yowen_supabase_auth_v1') {
    try { if (selectedAccount().user.id !== initialOwner) retire() } catch { retire() }
  }
})
document.addEventListener('visibilitychange', () => { if (document.hidden) retire() })
for (const evt of ['wos:covered', 'wos:hidden']) document.addEventListener(evt, retire)

async function invoke(action, body, signal) {
  const cfg = window.top.YOWEN_AUTH_CONFIG || window.YOWEN_AUTH_CONFIG
  check(
    cfg?.supabaseUrl === 'https://lsgxrixqabdtlabjqyuz.supabase.co' && cfg.supabasePublishableKey,
    '請從餘溫開啟工作室',
  )
  const account = selectedAccount()
  const response = await fetch(cfg.supabaseUrl + '/functions/v1/flow', {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
    signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + account.access_token,
      apikey: cfg.supabasePublishableKey,
    },
    body: JSON.stringify({ ...body, action }),
  })
  const value = await response.json()
  check(account.user.id === selectedAccount().user.id, '帳號已切換')
  check(
    response.ok && value.result,
    response.status === 401 ? '登入已失效，請重新登入' : value.error || '暫時無法確認，請重新整理任務',
  )
  return value.result
}
export async function cloudPanel(action, id, project, render, currentOwner) {
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller
  const active = () => !signal.aborted && currentOwner() && !document.hidden
  const show = (title, html) => {
    if (!active()) return
    render(title, '<div data-flow-cloud>' + html + '</div>')
    modal.scrollTop = 0
  }
  const request = async (op, args = {}) => {
    check(active(), '工作區已切換')
    const result = await invoke(op, args, signal)
    check(active(), '工作區已切換')
    return result
  }
  try {
    if (action.startsWith('cloudCompare')) {
      report = pending = transfer = undefined
      const batch = controller
      return openCompare(action, show, request, active, () => batch.abort())
    }
    comparison = undefined
    return await open(action, id, project, show, request, active)
  } catch (e) {
    if (!active()) return
    show('雲端任務', '<p role="alert">' + esc(e.name === 'TimeoutError' ? '逾時，請先查看執行收據' : e.message) +
      '</p>' + back + btn('dismiss', '關閉'))
  }
}
function openCompare(action, show, request, active, cancel) {
  const view = comparison
  check(active() && view && view.owner === selectedAccount().user.id, '請重新整理雲端任務。')
  if (action === 'cloudCompareFile') {
    check(view.summary && $('#dialogbody [data-flow-summary]'), '請重新讀取收據。')
    download('warmth-flow-comparison.json', JSON.stringify(view.summary, null, 2))
    return
  }
  view.summary = undefined
  if (action === 'cloudCompare') {
    show('比較執行收據', chooser(view.items, view.picked))
    selection($('#dialogbody [data-flow-chooser]'), view.items)
    return
  }
  const root = $('#dialogbody [data-flow-chooser]')
  check(action === 'cloudCompareRead' && root, '請重新選擇收據。')
  const rows = selectRows(root, view.items)
  check(rows.length >= 2 && rows.length <= limit, '請選取 2 至 10 筆不同的任務。')
  view.picked = new Set(rows.map(r => r.id))
  show('比較執行收據', '<p role="status" data-reading>正在核對所選收據…</p>' + btn('cloudCompare', '停止讀取'))
  const status = $('#dialogbody [data-reading]')
  const live = () => active() && comparison === view && status.isConnected && modal.open
  // Return control to the studio dispatcher so the stop button can abort
  // in-flight reads. Every new action supersedes the prior controller.
  void compare(rows, id => request('journal', { id }), live, (done, size) => {
    if (live()) status.textContent = '已核對 ' + done + ' / ' + size + ' 筆收據。'
  }).then(result => {
    if (!live() || view.owner !== selectedAccount().user.id) return
    view.summary = result.report
    show('收據比對結果', compared(result))
  }).catch(error => {
    if (!live()) return
    view.summary = undefined
    const reason = error.name === 'TimeoutError' ? '讀取逾時。' :
      error.message === '任務已有新紀錄，請重新整理清單再比較。' ? error.message : '有收據無法讀取或核對。'
    show('比較執行收據', '<p role="alert">' + reason + '這次沒有合計。請重新整理清單或改選其他任務。</p>' +
      btn('cloud', '重新整理清單') + btn('cloudCompare', '重新選擇') + btn('dismiss', '關閉'))
    cancel()
  })
}

async function open(action, id, project, show, request, active) {
  const last = project.versions.at(-1)
  const revision = versions.get(id)
  if (action === 'cloudExport' || action === 'cloudTiming') {
    check(active() && report && report.id === id && selectedAccount().user.id === report.owner, '請重新開啟收據')
    if (action === 'cloudTiming') download('warmth-flow-timing.json', JSON.stringify(analyze(report.receipt).report, null, 2))
    else download('warmth-flow-receipt.json', JSON.stringify(report.receipt, null, 2))
    return
  }
  report = undefined
  if (action === 'cloudJournal') {
    show('執行收據', '<p role="status">正在讀取執行紀錄…</p>')
    const receipt = auditReceipt(await request('journal', { id }))
    report = { id, owner: selectedAccount().user.id, receipt }
    return show('執行收據', historyView(id, receipt))
  }
  if (action === 'cloudReview') {
    check(!window.WMCP.stopped() && revision, '請重新整理工作清單，並確認未緊急停用')
    show('裝置接手', '<p role="status">正在核對已暫停的工作…</p>')
    const data = await request('review', { id, revision })
    transfer = { ...reviewTask(id, revision, data), owner: selectedAccount().user.id }
    return show('核對接手內容', transfer.html)
  }
  if (action === 'cloudTake') {
    const task = transfer
    transfer = undefined
    check(task && task.id === id && task.revision === revision && task.owner === selectedAccount().user.id,
      '請重新核對接手內容')
    return runOnce(task, request, show, active)
  }
  transfer = undefined
  if (action === 'cloudProbe') {
    check(!window.WMCP.stopped(), '已緊急停用')
    const code = crypto.randomUUID().slice(0, 8).toUpperCase()
    const graph = chain('跨裝置核對 · ' + code, 'time', [
      'output',
      { value: { code: '{{trigger.message}}', time: '{{input.iso}}' } },
    ])
    const job = validateCloud({
      graph,
      request: crypto.randomUUID(),
      version: 1,
      due: new Date(Date.now() + 60000).toISOString(),
      message: code,
      period: 0,
      times: 1,
    })
    pending = { job, owner: selectedAccount().user.id }
    show(
      '跨裝置核對',
      '<h3>' +
        esc(code) +
        '</h3><p>只會上傳隨機核對碼和時間節點。確認後可關閉這個頁面。約一至兩分鐘後，在另一台裝置以同一餘溫帳號開啟「雲端任務」，查看結果並比對這組核對碼。</p><p>這項測試不扣虹幣，不會授予裝置控制權。</p>' +
        btn('cloudSubmit', '確認並排程', '', 'primary') +
        back,
    )
    return
  }
  if (action === 'cloudNew') {
    check(last, '請先發布流程')
    check(!window.WMCP.stopped(), '已緊急停用')
    const at = new Date(Date.now() + 120000)
    const date = new Date(+at - at.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    show(
      '設定雲端任務',
      '<p>' +
        esc(last.graph.name) +
        ' · v' +
        last.version +
        '</p>' +
        '<label>輸入訊息<textarea id="cloudInput" maxlength="4000"></textarea></label>' +
        field('cloudDue', '首次執行 · 裝置當地時間', date, 'datetime-local') +
        '<label>重複<select id="cloudPeriod">' +
        option('0', '一次') +
        option('1', '每 24 小時') +
        option('7', '每 7 日') +
        '</select></label>' +
        field('cloudTimes', '總次數 · 最多 30 次', 1, 'number', 'min="1" max="30" disabled') +
        '<p class="muted">首次可排在 90 天內。錯過的週期只補一次。只傳本次發布版本及輸入，請勿填寫私人資料。</p>' +
        btn('cloudPreview', '檢查上傳內容', '', 'primary') +
        back,
    )
    $('#cloudPeriod').onchange = () => {
      const el = $('#cloudTimes')
      el.disabled = !+$('#cloudPeriod').value
      el.value = el.disabled ? 1 : 7
    }
    return
  }
  if (action === 'cloudPreview') {
    const at = +new Date($('#cloudDue').value)
    check(at >= Date.now() - 60000 && at <= Date.now() + 90 * 86400000, '請選擇現在起 90 天內的時間')
    const job = validateCloud({
      graph: last.graph,
      version: last.version,
      request: crypto.randomUUID(),
      period: +$('#cloudPeriod').value,
      times: +$('#cloudTimes').value,
      due: new Date(at).toISOString(),
      message: $('#cloudInput').value,
    })
    pending = { job, owner: selectedAccount().user.id }
    show(
      '確認上傳至餘溫雲端',
      '<p>' +
        esc(job.graph.name) +
        ' · v' +
        job.version +
        ' · ' +
        display(at) +
        ' · 共 ' +
        job.times +
        ' 次</p><p>以下是完整快照和輸入。任務結束後保存 7 天，同一餘溫帳號可跨裝置查看。此流程不扣虹幣。</p><pre>' +
        pretty(job) +
        '</pre>' +
        btn('cloudSubmit', '確認並排程', '', 'primary') +
        back,
    )
    return
  }
  if (action === 'cloudResult') {
    show('最近一次雲端執行', '<p role="status">正在讀取…</p>')
    const data = await request('result', { id })
    const info = data.source === 'device' ? '由登入裝置回傳，雲端只檢查格式與授權。' : '由雲端背景主機執行。'
    show('最近一次執行', '<p>' + info + '</p><pre>' + pretty(data) + '</pre>' + back)
    return
  }
  if (action === 'cloudSubmit') {
    check(!window.WMCP.stopped() && pending?.owner === selectedAccount().user.id, '請重新核對並確認')
    await request('submit', { job: pending.job })
  } else if (action !== 'cloud') {
    const op = action.slice(5).toLowerCase()
    if (
      ['cancel', 'stop', 'erase'].includes(op) &&
      !confirm(
        {
          cancel: '取消此雲端任務？',
          stop: '取消此帳號所有雲端任務？',
          erase: '清除本次雲端任務的輸入、快照和結果？',
        }[op],
      )
    )
      return
    check(['pause', 'resume', 'cancel', 'erase', 'stop'].includes(op), '無效操作')
    if (op === 'resume') check(!window.WMCP.stopped(), '已緊急停用')
    show('雲端任務', '<p role="status">確認任務狀態中…</p>')
    await request(op, { id, revision })
  }
  pending = null
  versions.clear()
  show('雲端任務', '<p role="status">讀取帳號任務中…</p>')
  let list
  try {
    list = await request('list')
  } catch (e) {
    show(
      '雲端任務',
      '<p role="alert">' +
        esc(e.name === 'TimeoutError' ? '請求逾時，請檢查連線' : e.message) +
        '</p><p>需要使用原始身分登入餘溫。未登入時，仍可在這台裝置編輯及執行工作流。</p>' +
        btn('cloud', '重新整理') +
        btn('tasks', '任務中心') +
        btn('dismiss', '回到工作室'),
    )
    return
  }
  for (const task of list) versions.set(task.id, task.revision)
  const items = candidates(list)
  if (items.length >= 2) comparison = { owner: selectedAccount().user.id, items, picked: new Set() }
  show(
    '雲端任務',
    '<p>關閉網頁後仍可執行。每分鐘派送，支援時間、分支、資料轉換和輸出。僅接受無角色、無斷點的已發布版本。</p><p>想改用另一台裝置執行一次？先暫停，再登入同一帳號選「在這台接手」。裝置執行時需保持頁面開啟。</p>' +
      '<div class="actions">' +
      (last ? btn('cloudNew', '排程 v' + last.version, 'plus', 'primary') : '請先發布工作流') +
      btn('cloudProbe', '跨裝置核對', 'network') +
      (comparison ? btn('cloudCompare', '比較執行收據') : '') +
      btn('tasks', '任務中心') +
      btn('cloud', '重新整理') +
      (list.some((r) => ['queued', 'running', 'paused'].includes(r.state))
        ? btn('cloudStop', '全部取消', '', 'danger')
        : '') +
      '</div>' +
      (list.map(taskCard).join('') || '<p class="muted">目前沒有雲端任務。</p>') +
      '<small>每個帳號最多 10 個有效任務、24 小時新增 20 筆、最多 60 筆記錄。保留最近一次輸出，暫停 30 天後清理。電腦本機、雲端各自管理，請在此處取消雲端任務。</small>',
  )
}

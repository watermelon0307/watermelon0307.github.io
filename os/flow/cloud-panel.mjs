import { chain, check } from './graph.mjs'
import { validateCloud } from './cloud.mjs'
import { esc, pretty, field, button as btn, $, option } from './ui.mjs'

const states = {
  queued: '已排程',
  running: '執行中',
  paused: '已暫停',
  cancelled: '已取消',
  done: '已完成',
  failed: '失敗',
}
const display = (time) => new Date(time).toLocaleString('zh-TW', { hour12: false })
const selectedAccount = () => {
  const session = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null')
  check(
    session?.user?.id && session.access_token && session.user.id === window.WMCP.owner(),
    '請先在餘溫登入，再開啟雲端任務',
  )
  check(!window.YWIdn?.scope, '雲端任務目前僅開放原始身分')
  return session
}
let pending
async function request(action, body = {}) {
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
    signal: AbortSignal.timeout(16000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + account.access_token,
      apikey: cfg.supabasePublishableKey,
    },
    body: JSON.stringify({ action, ...body }),
  })
  const value = await response.json()
  check(account.user.id === selectedAccount().user.id, '帳號已切換')
  check(
    response.ok && value.result,
    response.status === 401 ? '登入已失效，請重新登入' : value.error || '暫時無法確認，請重新整理任務',
  )
  return value.result
}
export async function cloudPanel(action, id, project, show) {
  const last = project.versions.at(-1)
  const back = btn('cloud', '回到雲端任務')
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
    const data = await request('result', { id })
    show('最近一次雲端執行', '<pre>' + pretty(data) + '</pre>' + back)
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
    await request(op, { id })
  }
  pending = null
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
        btn('dismiss', '回到工作室'),
    )
    return
  }
  show(
    '雲端任務',
    '<p>關閉網頁後仍可執行。每分鐘派送，支援時間、分支、資料轉換和輸出。僅接受無角色、無斷點的已發布版本。</p>' +
      '<div class="actions">' +
      (last ? btn('cloudNew', '排程 v' + last.version, 'plus', 'primary') : '請先發布工作流') +
      btn('cloudProbe', '跨裝置核對', 'network') +
      btn('cloud', '重新整理') +
      (list.some((r) => ['queued', 'running', 'paused'].includes(r.state))
        ? btn('cloudStop', '全部取消', '', 'danger')
        : '') +
      '</div>' +
      (list
        .map(
          (r) =>
            '<article class="card"><div class="heading"><b>' +
            esc(r.name) +
            ' · v' +
            esc(r.version) +
            '</b><small>' +
            esc(states[r.state]) +
            '</small></div><p>完成 ' +
            r.completed +
            ' 次 · ' +
            (['queued', 'paused'].includes(r.state)
              ? '排定 ' + display(r.due)
              : '更新 ' + display(r.updated)) +
            '</p><div class="actions">' +
            (r.hasResult ? btn('cloudResult', '查看結果', '', 'secondary', r.id) : '') +
            (['queued', 'running', 'paused'].includes(r.state)
              ? (r.state === 'paused'
                  ? btn('cloudResume', '恢復', '', 'secondary', r.id)
                  : btn('cloudPause', '暫停', '', 'secondary', r.id)) +
                btn('cloudCancel', '取消', '', 'danger', r.id)
              : btn('cloudErase', '清除', '', 'danger', r.id)) +
            '</div></article>',
        )
        .join('') || '<p class="muted">目前沒有雲端任務。</p>') +
      '<small>每個帳號最多 10 個有效任務、24 小時新增 20 筆、最多 60 筆記錄。保留最近一次輸出，暫停 30 天後清理。電腦本機、雲端各自管理，請在此處取消雲端任務。</small>',
  )
}

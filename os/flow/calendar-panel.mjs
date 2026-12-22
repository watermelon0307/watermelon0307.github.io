// The inbox and canvas both use the same modal. Keep the selection in that
// modal alone. Closing, covering, or expiring a review releases the titles.
import { calendarPicker, exportTargets, deliverFile } from '../agenda-sheet.mjs'
import { calendarRange, calendarDocument } from './calendar-access.mjs'
import { check } from './graph.mjs'

export function mountCalendarReview({ root, submit, review, view, preview, active, expire }) {
  const controller = new AbortController(),
    signal = controller.signal
  const chosen = new Set()
  let offer, off
  const current = () => !signal.aborted && active() && (offer?.active() ?? true)
  const box = document.createElement('section')
  box.className = 'yw-td-editor yw-ical flow-calendar'
  box.innerHTML =
    '<p class="ic-zone"></p><button type="button" data-read-week>讀取行程並挑選</button>' +
    '<div class="ic-area"></div><p class="ic-status" role="status"></p>'
  root.append(box)
  const zone = box.querySelector('.ic-zone'),
    read = box.querySelector('button'),
    area = box.querySelector('.ic-area'),
    status = box.querySelector('.ic-status')
  const scope = calendarRange(review.config)
  zone.textContent = scope.from + ' 至 ' + scope.to + ' · 本機行事曆'
  function tell(text, bad = false) {
    status.classList.toggle('is-bad', bad)
    status.textContent = text
  }
  function count() {
    if (!current()) return expire()
    submit.disabled = !chosen.size
    tell('已選 ' + chosen.size + ' / 50 件。核准後，標題與時間會保存在本機執行紀錄。')
  }
  function update() {
    if (!current()) expire()
  }
  view.dispose = () => {
    if (signal.aborted) return
    controller.abort()
    off?.()
    chosen.clear()
    offer = null
    root.replaceChildren()
  }
  view.selection = () => {
    check(current() && offer && chosen.size, '請先勾選這次要交給工作流的行程。')
    area.inert = true
    return offer.choose(chosen)
  }
  submit.disabled = true
  tell('讀取清單不會把內容交給工作流。請先選擇本次要使用的行程。')
  read.onclick = async () => {
    if (!current()) return expire()
    read.disabled = true
    box.setAttribute('aria-busy', 'true')
    tell('正在核對行事曆…')
    try {
      const result = await preview(review, signal)
      if (!current() || !result.active()) return expire()
      check(scope.from === result.scope.from, '日期已改變，請重新核對。')
      offer = result
      zone.textContent = scope.from + ' 至 ' + scope.to + ' · ' + (offer.tz || '裝置時區')
      if (!offer.items.length) {
        tell('沒有可選行程。可先替待辦加上到期時間，再重新讀取。')
        read.textContent = '重新讀取'
        return
      }
      read.hidden = true
      calendarPicker(area, offer.items, chosen, count, tell)
      count()
    } catch (e) {
      if (!current()) return expire()
      read.textContent = '重新讀取'
      tell(e.message || '暫時無法讀取行事曆。', true)
    } finally {
      read.disabled = false
      box.setAttribute('aria-busy', 'false')
    }
  }
  window.addEventListener('storage', update, { signal })
  document.addEventListener('visibilitychange', update, { signal })
  off = window.WOS?.onVisibility?.((visible) => {
    if (!visible) expire()
  })
  if (signal.aborted) off?.()
}

// Only an actual, completed calendar → file edge produces an inbox shortcut.
// The .ics contents must be those already consented to for this execution.
export function calendarFiles(run, graph) {
  if (
    !Array.isArray(graph?.nodes) ||
    !Array.isArray(graph.edges) ||
    run?.erased ||
    run?.status !== 'Completed' ||
    graph.character ||
    !run.steps ||
    !Array.isArray(run.history)
  )
    return []
  const files = []
  for (const node of graph.nodes.filter((n) => n.type === 'file')) {
    const step = run.steps[node.id],
      out = step?.output
    if (
      step?.status !== 'Completed' ||
      out?.kind !== 'text' ||
      typeof out.text !== 'string' ||
      !/\.ics$/i.test(out.name)
    )
      continue
    const inputs = graph.edges.filter((e) => e.to === node.id)
    if (inputs.length !== 1) continue
    const id = inputs[0].from
    if (!graph.nodes.some((n) => n.id === id && n.type === 'calendar')) continue
    const calendar = run.steps[id]
    const choice = run.history.findLast((h) => h.action === 'approve' && h.node === id)
    if (
      calendar?.status === 'Completed' &&
      calendar.output === out.text &&
      calendarDocument(out.text, choice?.selectedEvents)
    )
      files.push({ id: node.id, name: out.name, text: out.text })
  }
  return files
}

export async function downloadCalendar(store, runId, fileId, current) {
  check(current(), '請回到原工作區下載。')
  const first = await store.get('runs', runId)
  check(current() && first && !first.erased && first.id === runId, '找不到這次工作流紀錄。')
  const flow = await store.get('flows', first.flow)
  const run = await store.get('runs', runId)
  check(
    current() &&
      run &&
      run.id === runId &&
      run.flow === first.flow &&
      run.version === first.version &&
      !run.erased,
    '找不到這次工作流紀錄。',
  )
  const file = calendarFiles(run, flow?.versions?.[run.version - 1]?.graph).find((f) => f.id === fileId)
  check(current() && file, '這份行程備份已變更或不存在。')
  const [destination] = exportTargets(window)
  check(destination, '這個環境無法儲存行事曆，請使用支援檔案下載的瀏覽器。')
  const name = /^[\p{L}\d_-][\p{L}\d._-]{0,120}\.ics$/iu.test(file.name) ? file.name : 'warmth.ics'
  try {
    return await deliverFile(window, destination, file.text, name, current)
  } catch (e) {
    if (e.name === 'AbortError' || /cancel|abort/i.test(e.message || '')) return '已取消儲存。'
    throw Error('行事曆無法交給系統儲存，請重試。')
  }
}

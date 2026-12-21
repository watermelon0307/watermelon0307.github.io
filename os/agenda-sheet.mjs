// Do not infer that the OS saved or imported a calendar. The browser and
// native share sheet only tell us that the user was handed the file.
export function exportTargets(win) {
  const cap = win.top.Capacitor
  if (cap?.isNativePlatform?.()) {
    if (
      typeof cap.isPluginAvailable === 'function' &&
      (!cap.isPluginAvailable('Filesystem') || !cap.isPluginAvailable('Share'))
    )
      return []
    const fs = cap.Plugins?.Filesystem || cap.registerPlugin?.('Filesystem')
    const share = cap.Plugins?.Share || cap.registerPlugin?.('Share')
    if (fs?.writeFile && fs?.deleteFile && share?.share)
      return [{ kind: 'native', label: '開啟儲存選單', fs, share }]
    return []
  }
  const choices = []
  if (win.URL?.createObjectURL && 'download' in win.document.createElement('a'))
    choices.push({ kind: 'browser', label: '下載 .ics' })
  try {
    const sample = new win.File(['BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'], 'warmth.ics', {
      type: 'text/calendar',
    })
    if (win.navigator.share && win.navigator.canShare?.({ files: [sample] }))
      choices.push({ kind: 'share', label: '系統選單' })
  } catch {}
  return choices
}

export async function deliverFile(win, target, content, name, current) {
  if (!current()) return
  if (target.kind === 'native') {
    // One cache file. Never list or clear other files on the device.
    const path = 'warmth-' + Array.from(win.crypto.getRandomValues(new Uint32Array(3))).join('-') + '.ics'
    const address = { path, directory: 'CACHE' }
    const cleanup = async () => {
      try {
        await target.fs.deleteFile(address)
      } catch {}
    }
    let handedOff = false
    try {
      const { uri } = await target.fs.writeFile({ ...address, data: content, encoding: 'utf8' })
      if (!current()) return
      if (!uri) throw Error('calendar unavailable')
      await target.share.share({ files: [uri], title: name, dialogTitle: '選擇儲存行事曆的位置' })
      handedOff = true
      return '系統選單已關閉，請到選擇的 App 核對。'
    } finally {
      // Android can return while another app is still opening the file.
      if (handedOff) win.top.setTimeout(cleanup, 300000)
      else await cleanup()
    }
  }
  if (target.kind === 'share') {
    const file = new win.File([content], name, { type: 'text/calendar' })
    if (!win.navigator.canShare({ files: [file] })) throw Error('file not supported')
    await win.navigator.share({ files: [file], title: name })
    return '系統選單已關閉，請到選擇的 App 核對。'
  }
  if (target.kind !== 'browser') throw Error('unsupported')
  const a = win.document.createElement('a')
  const url = win.URL.createObjectURL(new win.Blob([content], { type: 'text/calendar;charset=utf-8' }))
  try {
    a.download = name
    a.href = url
    a.hidden = true
    win.document.body.append(a)
    a.click()
    return '已交給瀏覽器下載。開啟 .ics 後，可自行選擇匯入行事曆。'
  } finally {
    a.remove()
    win.setTimeout(() => win.URL.revokeObjectURL(url), 30000)
  }
}

function make(parent, tag, cls = '', value = '') {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (value) el.textContent = value
  parent.append(el)
  return el
}
function button(parent, label, fn, cls = '') {
  const el = make(parent, 'button', cls, label)
  el.type = 'button'
  el.onclick = fn
  return el
}
const p2 = (n) => String(n).padStart(2, '0')
function labelTime(row) {
  if (row.allDay) return row.start + '　整天'
  const start = new Date(row.start),
    end = new Date(row.end)
  const day = (d) => d.getFullYear() + '/' + p2(d.getMonth() + 1) + '/' + p2(d.getDate())
  const clock = (d) =>
    p2(d.getHours()) + ':' + p2(d.getMinutes()) + (d.getSeconds() ? ':' + p2(d.getSeconds()) : '')
  return (
    day(start) + ' ' + clock(start) + ' – ' + (day(start) === day(end) ? '' : day(end) + ' ') + clock(end)
  )
}

export function openCalendarSheet(W, scope, container) {
  if (!W?.live || !W.isCurrentProfile() || document.querySelector('dialog.yw-ical')) return
  const owner = W.draftOwner(),
    single = !!scope.task,
    controller = new AbortController()
  const dialog = W.ui.dialog('匯出行事曆', 'yw-td-editor yw-ical')
  let closed = false,
    off,
    active = true,
    offVisible,
    loading = false,
    sending = false
  const current = () => !closed && active && W.isCurrentProfile() && W.draftOwner() === owner
  const form = make(dialog, 'form')
  form.onsubmit = (e) => e.preventDefault()
  make(form, 'h2', '', '匯出行事曆')
  const when = make(form, 'p', 'ic-zone')
  const area = make(form, 'section', 'ic-area')
  const status = make(form, 'p', 'ic-status')
  status.setAttribute('role', 'status')
  const controls = make(form, 'div', 'td-actions')
  button(controls, '關閉', close)
  const reload = button(controls, '重新讀取', load)
  reload.hidden = true
  const destinations = []
  const chosen = new Set()
  let targets = [],
    rows = [],
    note,
    alarm
  function close() {
    if (closed) return
    closed = true
    controller.abort()
    off?.()
    offVisible?.()
    window.removeEventListener('pagehide', close)
    container?.removeEventListener('close', close)
    if (dialog.open) dialog.close()
    dialog.replaceChildren()
    dialog.remove()
    chosen.clear()
    rows = []
  }
  function message(text, bad = false) {
    status.textContent = text
    status.classList.toggle('is-bad', bad)
  }
  const request = (action, extra = {}) =>
    W.api('/api/life/calendar/export', {
      method: 'POST',
      body: { action, ...scope, ...extra },
      signal: controller.signal,
    })
  function setReady() {
    const ready = chosen.size > 0 && !sending && !loading && reload.hidden
    for (const b of destinations) b.disabled = !ready
    const blocked = loading || sending
    area.inert = blocked
    form.setAttribute('aria-busy', String(blocked))
  }
  function count() {
    setReady()
    if (!single) message('已選 ' + chosen.size + ' / 50 件。只匯出勾選項目的標題和時間。')
    else message('只建立一次性檔案，之後修改不會自動同步。')
  }
  function check(parent, name, value, change) {
    const line = make(parent, 'label', 'ic-check')
    const input = make(line, 'input')
    input.type = 'checkbox'
    input.checked = value
    input.onchange = () => change(input)
    const text = make(line, 'span', 'ic-copy')
    make(text, 'span', 'ic-name', name)
    return { input, text }
  }
  function describe(parent, row) {
    make(parent, 'span', 'ic-time', row.kind + ' · ' + labelTime(row))
  }
  function render(hasNote) {
    area.replaceChildren()
    if (single) {
      const row = rows[0]
      chosen.add(row.key)
      const card = make(area, 'div', 'ic-card')
      make(card, 'strong', 'ic-name', row.title)
      describe(card, row)
      const options = make(area, 'div', 'ic-options')
      note = hasNote ? check(options, '附上這筆待辦的備註', false, count).input : null
      alarm = check(options, '提前 30 分鐘提醒', false, count).input
      make(area, 'p', '', '預設只含標題與時間，從到期時間開始保留 30 分鐘。匯入後的提醒由行事曆 App 處理。')
      return
    }
    make(area, 'p', '', '請選要帶走的項目。跨日活動只列一次。未標示長度的定時項目以 30 分鐘計。')
    const size = 12
    let page = 0,
      savedPage = 0,
      review = false
    const search = make(area, 'input', 'ic-search')
    search.type = 'search'
    search.autocomplete = 'off'
    search.setAttribute('aria-label', '篩選要匯出的行程')
    search.placeholder = '搜尋標題或類別'
    search.maxLength = 120
    const choices = make(area, 'div', 'ic-select')
    choices.hidden = rows.length <= 1
    const add = button(choices, '選這頁', () => {
      const fresh = visible.filter((row) => !chosen.has(row.key))
      if (chosen.size + fresh.length > 50) {
        message('這頁會超過 50 件。請改成逐件選擇，或先下載已選的行程。', true)
        return
      }
      for (const row of fresh) chosen.add(row.key)
      paint()
      count()
    })
    const inspect = button(choices, '只看已選', () => {
      if (!review) savedPage = page
      review = !review
      page = review ? 0 : savedPage
      paint()
      count()
    })
    const clear = button(choices, '清除勾選', () => {
      chosen.clear()
      if (review) page = savedPage
      review = false
      paint()
      count()
    })
    const actions = make(area, 'div', 'ic-nav')
    const previous = button(actions, '上一頁', () => {
      page--
      paint()
    })
    const pageNo = make(actions, 'span')
    pageNo.setAttribute('aria-live', 'polite')
    const next = button(actions, '下一頁', () => {
      page++
      paint()
    })
    const list = make(area, 'div', 'ic-list')
    list.setAttribute('role', 'group')
    let visible = []
    function updateControls() {
      inspect.textContent = review ? '回到清單' : '只看已選'
      inspect.setAttribute('aria-pressed', String(review))
      inspect.disabled = !chosen.size
      clear.disabled = !chosen.size
      add.hidden = review || rows.length <= 3
      add.disabled = chosen.size >= 50 || visible.every((row) => chosen.has(row.key))
    }
    function paint() {
      const q = search.value.trim().toLowerCase()
      const shown = review
        ? rows.filter((r) => chosen.has(r.key))
        : q
          ? rows.filter((r) => (r.title + ' ' + r.kind).toLowerCase().includes(q))
          : rows
      const n = Math.ceil(shown.length / size)
      page = Math.max(0, Math.min(page, n - 1))
      visible = shown.slice(page * size, (page + 1) * size)
      search.hidden = review || rows.length <= size
      actions.hidden = n <= 1
      previous.disabled = !page
      next.disabled = page + 1 >= n
      pageNo.textContent = page + 1 + ' / ' + n
      list.setAttribute('aria-label', review ? '所有已選項目' : '可匯出項目')
      list.replaceChildren()
      for (const [i, row] of visible.entries()) {
        const { text } = check(list, row.title, chosen.has(row.key), (box) => {
          if (box.checked && chosen.size >= 50) {
            box.checked = false
            message('每個檔案最多 50 件。可先下載這批，再選其他項目。', true)
            return
          }
          if (box.checked) chosen.add(row.key)
          else chosen.delete(row.key)
          if (review) {
            if (!chosen.size) {
              review = false
              page = savedPage
            }
            paint()
            const inputs = list.querySelectorAll('input')
            ;(inputs[Math.min(i, inputs.length - 1)] || search).focus()
          } else updateControls()
          count()
        })
        describe(text, row)
      }
      if (!shown.length) make(list, 'p', 'ic-none', '沒有符合的項目。')
      list.scrollTop = 0
      updateControls()
    }
    search.oninput = () => {
      page = 0
      paint()
    }
    paint()
    make(area, 'p', '', '不含備註、鬧鐘或角色私人日程。匯出後不會自動同步。')
  }
  async function load() {
    if (!current() || loading || sending) return
    loading = true
    chosen.clear()
    area.replaceChildren()
    reload.hidden = true
    for (const b of destinations) b.hidden = true
    message('正在核對可匯出的項目…')
    setReady()
    try {
      const result = await request('preview')
      if (!current()) return close()
      targets = exportTargets(window)
      if (!Array.isArray(result?.items) || (single && result.items.length !== 1)) throw Error()
      rows = result.items
      when.textContent = [single ? '待辦' : scope.from + ' 至 ' + scope.to, result.tz || '裝置時區'].join(
        ' · ',
      )
      if (!rows.length) {
        message('這段時間沒有可匯出的項目。可先為待辦加上時間，或確認社團活動的出席狀態。')
        reload.hidden = false
        return
      }
      if (!targets.length) {
        message('這個環境不支援檔案儲存，請在支援下載的瀏覽器開啟。', true)
        return
      }
      render(result.hasNote)
      for (const b of destinations) b.remove()
      destinations.length = 0
      for (const target of targets) {
        const b = button(controls, target.label, () => send(target), destinations.length ? '' : 'td-primary')
        b.dataset.destination = target.kind
        destinations.push(b)
      }
      count()
    } catch (err) {
      if (!current()) return close()
      reload.hidden = single && [404, 409, 422].includes(err.status)
      if (!single && err.status === 422) message('這週行程超過載入上限。請從待辦的編輯視窗單獨匯出。', true)
      else
        message(
          reload.hidden ? '待辦已變更或移除，請關閉視窗並重新開啟原項目。' : '讀取失敗，請重新讀取。',
          true,
        )
    } finally {
      loading = false
      if (current()) setReady()
    }
  }
  async function send(target) {
    if (!current()) return close()
    if (!chosen.size || loading || sending || !reload.hidden) return
    sending = true
    setReady()
    message('正在核對最新資料…')
    const keys = [...chosen]
    const flags = single ? { note: !!note?.checked, alarm: alarm.checked } : {}
    try {
      const packet = await request('file', { keys, ...flags })
      if (!current()) return close()
      if (
        packet?.count !== keys.length ||
        typeof packet?.text !== 'string' ||
        !packet.text.startsWith('BEGIN:VCALENDAR\r\n') ||
        !packet.text.endsWith('END:VCALENDAR\r\n')
      )
        throw Error()
      const name = single ? 'warmth-task.ics' : 'warmth-' + scope.from + '.ics'
      const msg = await deliverFile(window, target, packet.text, name, current)
      if (!current()) return close()
      if (msg) message(msg)
    } catch (err) {
      if (!current()) return close()
      if ([404, 409, 422].includes(err.status)) {
        chosen.clear()
        area.replaceChildren()
        for (const b of destinations) b.hidden = true
        reload.hidden = single
        message(
          single ? '待辦已變更或移除，請回清單重新開啟。' : '行程已變更。請重新讀取，再選擇匯出項目。',
          true,
        )
      } else if (err.name === 'AbortError' || /cancel|abort/i.test(err.message || '')) {
        message('已取消，沒有重新送出。')
      } else message('無法交給系統儲存，請重試或改用其他下載方式。', true)
    } finally {
      sending = false
      if (current()) {
        setReady()
        status.scrollIntoView({ block: 'nearest' })
      }
    }
  }
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  dialog.addEventListener('close', close, { once: true })
  container?.addEventListener('close', close, { once: true })
  window.addEventListener('pagehide', close, { once: true })
  off = W.onOwnerChange(close)
  if (!current()) {
    off?.()
    return
  }
  document.body.append(dialog)
  dialog.showModal()
  offVisible = W.onVisibility((show) => {
    active = show
    if (!show) close()
  })
  if (closed) {
    offVisible?.()
    return
  }
  load()
}

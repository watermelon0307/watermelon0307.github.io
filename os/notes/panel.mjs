// Foreground-only selection. Never place an excerpt in a URL, a draft store,
// search history or HTML markup. The host rereads the approved source.
function node(parent, tag, cls, text) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text != null) el.textContent = text
  parent.append(el)
  return el
}
function button(parent, label, click, primary = false) {
  const el = node(parent, 'button', primary ? 'nr-primary' : '', label)
  el.type = 'button'
  el.onclick = click
  return el
}
const messages = {
  profile_changed: '身分或儲存權限已變更，請關閉後重新開啟。',
  source_changed: '原筆記或權限已變更。請先回到備忘錄核對。',
  role_changed: '角色或互動設定已改變。請重新選擇。',
  notes_unavailable: '無法安全讀取筆記，請先檢查本機存檔。',
  too_large: '資料超出處理範圍，請改用較短的筆記或整理儲存空間。',
  model_off: '尚未連接可用的模型。請先到設定連接模型，或改用本機整理。',
  model_changed: '模型設定已更改。請重新核對接收方。',
  model_limit: '10 分鐘內最多請教 12 次，請稍後再試。',
  model_busy: '仍有一次請教進行中，請稍後再試。',
  model_failed: '這次沒能取得回覆。請檢查連線、額度和模型設定。',
  model_empty: '模型沒有提供可顯示的文字。',
  model_timeout: '等待回覆超時。再次送出可能重複計費。',
  stopped: '已停止等待。已送出的請求可能仍會計費。',
  approval_ended: '本次確認已失效。請關閉後重開。',
  storage_full: '未能儲存。請先騰出本機空間再試。',
  unconfirmed: '無法確認是否已寫入。為了避免重複，請關閉後查看備忘錄。',
}
const pageSize = 6
function dropdown(parent, text, rows, value, update) {
  const label = node(parent, 'label', 'nr-field')
  node(label, 'span', '', text)
  const select = node(label, 'select')
  select.setAttribute('aria-label', text)
  for (const [id, name] of rows) node(select, 'option', '', name).value = id
  select.value = value
  select.onchange = () => update(select.value)
  return select
}
function choices(parent, data, state, update) {
  const fields = node(parent, 'div', 'nr-pair')
  dropdown(
    fields,
    '想怎麼整理',
    data.modes.map((m) => [m.id, m.label]),
    state.mode,
    (v) => {
      state.mode = v
    },
  )
  const counts = new Map()
  for (const r of data.readers) counts.set(r.name, (counts.get(r.name) || 0) + 1)
  dropdown(
    fields,
    '請誰來讀',
    [
      ['', 'AI 編輯'],
      ...data.readers.map((r) => [
        r.id,
        counts.get(r.name) > 1 || r.name === 'AI 編輯' ? r.name + ' · ' + r.key.slice(0, 6) : r.name,
      ]),
    ],
    state.reader,
    (v) => {
      state.reader = v
    },
  )
  const filter = node(parent, 'input', 'nr-search')
  filter.type = 'search'
  filter.autocomplete = 'off'
  filter.spellcheck = false
  filter.placeholder = '在這則筆記找文字'
  filter.setAttribute('aria-label', filter.placeholder)
  filter.value = state.q
  filter.maxLength = 80
  const head = node(parent, 'div', 'nr-pager')
  const list = node(parent, 'div', 'nr-list')
  list.setAttribute('role', 'group')
  list.setAttribute('aria-label', '可選片段')
  function render(focus) {
    const q = state.q.normalize('NFKC').toLowerCase().trim()
    const rows = q ? data.items.filter((b) => b.text.normalize('NFKC').toLowerCase().includes(q)) : data.items
    const pages = Math.ceil(rows.length / pageSize)
    state.page = Math.max(0, Math.min(pages - 1, state.page))
    const start = state.page * pageSize
    head.replaceChildren()
    list.replaceChildren()
    if (pages > 1) {
      const prev = button(head, '上一頁', () => {
        state.page--
        render('prev')
      })
      const label = node(head, 'span', '', `${state.page + 1} / ${pages} 頁`)
      label.setAttribute('aria-live', 'polite')
      const next = button(head, '下一頁', () => {
        state.page++
        render('next')
      })
      prev.disabled = !state.page
      next.disabled = state.page + 1 === pages
      if (focus) {
        if (focus === 'prev' ? !prev.disabled : next.disabled) prev.focus()
        else next.focus()
        head.scrollIntoView({ block: 'nearest' })
      }
    }
    if (!rows.length) node(list, 'p', 'nr-help', '沒有符合的文字。')
    const boxes = []
    const limit = () => {
      for (const b of boxes) b.disabled = !b.checked && state.chosen.size >= 4
      update()
    }
    for (const b of rows.slice(start, start + pageSize)) {
      const label = node(list, 'label', 'nr-piece')
      const input = node(label, 'input')
      input.type = 'checkbox'
      input.checked = state.chosen.has(b.index)
      input.value = String(b.index)
      const desc = node(label, 'span')
      node(desc, 'small', '', `片段 ${b.index + 1} · 第 ${b.paragraph} 段`)
      node(desc, 'span', 'nr-raw', b.text)
      boxes.push(input)
      input.onchange = () => {
        if (input.checked && state.chosen.size < 4) state.chosen.add(b.index)
        else {
          state.chosen.delete(b.index)
          input.checked = false
        }
        limit()
      }
    }
    limit()
  }
  filter.oninput = () => {
    state.page = 0
    state.q = filter.value
    render()
  }
  render()
  return render
}

export function open({ id, current: sourceCurrent, closed: onClose, saved }) {
  const W = window.WOS
  if (!W?.live || !sourceCurrent() || document.querySelector('dialog.nr-dialog')) throw Error('unavailable')
  const owner = W.draftOwner()
  const dialog = W.ui.dialog('選段請教', 'nr-dialog')
  dialog.dataset.noPress = 'true'
  const header = node(dialog, 'div', 'nr-top')
  const heading = node(header, 'h2', '', '選段請教')
  heading.tabIndex = -1
  const dismiss = button(header, '關閉', close)
  const body = node(dialog, 'section', 'nr-body')
  const footer = node(dialog, 'div', 'nr-foot')
  const status = node(footer, 'p', 'nr-status')
  status.setAttribute('role', 'status')
  const actions = node(footer, 'div', 'nr-actions')
  const ctl = new AbortController()
  const state = { chosen: new Set(), reader: '', mode: 'review', q: '', page: 0 }
  let closed = false,
    busy = false,
    data,
    preview,
    answer,
    expiry,
    offOwner,
    offVisibility
  const ownerCurrent = () => W.isCurrentProfile() && W.draftOwner() === owner
  function active() {
    if (closed) return false
    if (document.hidden || !ownerCurrent() || !sourceCurrent()) {
      close()
      return false
    }
    return true
  }
  const api = (body, signal = ctl.signal) => W.api('/api/core/note-assist', { method: 'POST', body, signal })
  function forget() {
    clearTimeout(expiry)
    if ((preview || answer) && ownerCurrent()) {
      api({ op: 'discard', ticket: preview?.ticket, receipt: answer?.receipt }, null).catch(() => {})
    }
    answer = preview = null
  }
  function close() {
    if (closed) return
    closed = true
    ctl.abort()
    offOwner?.()
    offVisibility?.()
    window.removeEventListener('pagehide', close)
    document.removeEventListener('visibilitychange', visibility)
    forget()
    state.chosen.clear()
    data = null
    if (dialog.open) dialog.close()
    dialog.replaceChildren()
    dialog.remove()
    onClose()
  }
  function visibility() {
    if (document.hidden) close()
  }
  function message(text, bad = false) {
    status.textContent = text
    status.classList.toggle('nr-error', !!bad)
  }
  function reset(step, title) {
    dialog.dataset.step = step
    heading.textContent = title
    body.replaceChildren()
    actions.replaceChildren()
    body.scrollTop = dialog.scrollTop = 0
    message('')
    heading.focus({ preventScroll: true })
  }
  function setBusy(value, phrase) {
    busy = value
    dialog.setAttribute('aria-busy', String(value))
    body.inert = actions.inert = value
    dismiss.textContent = value && preview ? '停止等待' : '關閉'
    if (phrase) message(phrase)
  }
  function expired() {
    forget()
    reset('expired', '確認已過期')
    node(body, 'p', 'nr-help', '這次選段已關閉，沒有新增筆記。')
    button(actions, '重新選段', load, true)
  }
  function deadline(until) {
    clearTimeout(expiry)
    expiry = setTimeout(
      () => {
        if (!busy && active()) expired()
      },
      Math.max(0, until - Date.now()),
    )
  }
  function fail(e) {
    if (!active()) return
    setBusy(false)
    const info = messages[e.message] || '現在無法處理。請檢查連線，稍後再試。'
    if (e.message === 'storage_full' && answer && answer.until > Date.now()) {
      deadline(answer.until)
      message(info, true)
      return
    }
    forget()
    reset('error', '無法完成')
    node(body, 'p', 'nr-help', info)
    message('沒有自動重試。', true)
    if (
      !['profile_changed', 'source_changed', 'unconfirmed', 'notes_unavailable', 'model_off'].includes(
        e.message,
      )
    )
      button(actions, '重新選段', load, true)
    else button(actions, '返回備忘錄', close, true)
  }
  async function load() {
    if (busy || !active()) return
    forget()
    data = null
    state.page = 0
    state.q = state.reader = ''
    state.chosen.clear()
    reset('read', '選段請教')
    setBusy(true, '正在讀取這則筆記⋯')
    try {
      const result = await api({ op: 'read', id })
      if (!active()) return
      data = result
      setBusy(false)
      select()
    } catch (e) {
      fail(e)
    }
  }
  function select() {
    if (!active() || busy) return
    forget()
    reset('choose', '選段請教')
    if (!data.items.length) {
      node(body, 'p', 'nr-help', '沒有可選的文字。請先在筆記內加入文字段落。')
      button(actions, '返回筆記', close, true)
      return
    }
    node(body, 'p', 'nr-help', '只讀勾選的文字。標題、照片、附件與其他筆記都不會自動送出。')
    const clear = button(actions, '清除選取', () => {
      state.chosen.clear()
      render()
    })
    const next = button(actions, '核對內容', review, true)
    const render = choices(body, data, state, () => {
      const n = state.chosen.size
      next.disabled = clear.disabled = n === 0
      message(`已選 ${n} / 4 段 · ${n === 4 ? '已達上限' : '尚未送出'}`)
    })
  }
  async function review() {
    if (!active() || busy || !state.chosen.size) return
    const chosen = [...state.chosen].sort((a, b) => a - b)
    const reader = state.reader,
      voice = data.readers.find((r) => r.id === reader)?.key || ''
    setBusy(true, '核對筆記、角色和模型⋯')
    try {
      const result = await api({
        op: 'review',
        id,
        version: data.version,
        reader,
        voice,
        mode: state.mode,
        chosen,
      })
      if (!active()) return
      setBusy(false)
      preview = result
      reset('review', '確認這次送出')
      const route = node(body, 'div', 'nr-card')
      node(
        route,
        'small',
        '',
        result.mode === 'own' ? '自訂模型 · 供應商可能計費' : '餘溫模型 · 可能使用額度或虹幣',
      )
      node(route, 'strong', 'nr-raw', [result.provider, result.model].filter(Boolean).join(' · '))
      node(body, 'h3', '', result.task)
      node(body, 'p', 'nr-help', result.instructions)
      if (result.identity) {
        node(body, 'h3', '', '會一併傳送的角色設定')
        const sheet = node(body, 'dl', 'nr-voice')
        for (const [label, value] of Object.entries(result.identity)) {
          node(sheet, 'dt', '', label)
          node(sheet, 'dd', 'nr-raw', value)
        }
      }
      node(body, 'h3', '', `會傳送的文字（${chosen.length} 段）`)
      for (const [i, quote] of result.quotes.entries()) {
        const piece = node(body, 'div', 'nr-card')
        node(piece, 'small', '', `片段 ${chosen[i] + 1}`)
        node(piece, 'p', 'nr-raw', quote)
      }
      node(body, 'p', 'nr-help', '由模型產生文字，不會傳訊給聯絡人或寫入角色記憶。請勿送出敏感資料。')
      button(actions, '返回調整', select)
      button(actions, '只送出這一次', ask, true)
      message('確認限 2 分鐘內使用一次。')
      deadline(result.until)
    } catch (e) {
      fail(e)
    }
  }
  async function ask() {
    if (!active() || busy || !preview) return
    if (preview.until <= Date.now()) return expired()
    const { ticket, proof } = preview
    clearTimeout(expiry)
    setBusy(true, '正在等候回覆，已送出的請求可能計費。')
    try {
      const result = await api({ op: 'ask', ticket, proof, confirm: true })
      if (!active()) return
      preview = null
      answer = result
      setBusy(false)
      reset('answer', '回覆預覽')
      node(body, 'h3', 'nr-raw', result.title)
      node(body, 'p', 'nr-raw nr-answer', result.answer)
      node(body, 'p', 'nr-help', 'AI 內容可能有誤。另存會新增一則一般筆記，沿用目前的雲端備份設定。')
      button(actions, '不要儲存', close)
      button(actions, '另存新筆記', save, true)
      message('原稿沒變。可在 5 分鐘內另存。')
      deadline(result.until)
    } catch (e) {
      fail(e)
    }
  }
  async function save() {
    if (!active() || busy || !answer) return
    if (answer.until <= Date.now()) return expired()
    clearTimeout(expiry)
    setBusy(true, '正在另存新筆記⋯')
    try {
      const result = await api({ op: 'save', receipt: answer.receipt, answer: answer.answer, confirm: true })
      if (!active()) return
      answer = null
      close()
      saved(result.id)
    } catch (e) {
      fail(e)
    }
  }
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  dialog.addEventListener('close', close, { once: true })
  window.addEventListener('pagehide', close, { once: true })
  document.addEventListener('visibilitychange', visibility)
  offOwner = W.onOwnerChange(close)
  if (!active()) {
    offOwner?.()
    return close
  }
  document.body.append(dialog)
  dialog.showModal()
  offVisibility = W.onVisibility((visible) => {
    if (!visible) close()
  })
  if (!active()) {
    offVisibility?.()
    return close
  }
  load()
  return close
}

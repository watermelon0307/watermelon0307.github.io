// Shared foreground lifetime for reviewed actions on the open note.
export function node(parent, tag, cls, text) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text != null) el.textContent = text
  parent.append(el)
  return el
}
export function button(parent, label, click, primary = false) {
  const el = node(parent, 'button', primary ? 'nr-primary' : '', label)
  el.type = 'button'
  el.onclick = click
  return el
}
export function dropdown(parent, text, rows, value, update) {
  const label = node(parent, 'label', 'nr-field')
  node(label, 'span', '', text)
  const select = node(label, 'select')
  select.setAttribute('aria-label', text)
  for (const [id, name] of rows) node(select, 'option', '', name).value = id
  select.value = value
  select.onchange = () => update(select.value)
  return select
}

export function frame({ title, path, current: sourceCurrent, closed: onClose, release, stopping }) {
  const W = window.WOS
  if (!W?.live || !sourceCurrent() || document.querySelector('dialog.nr-dialog')) throw Error('unavailable')
  const owner = W.draftOwner()
  const dialog = W.ui.dialog(title, 'nr-dialog')
  dialog.dataset.noPress = 'true'
  const header = node(dialog, 'div', 'nr-top')
  const heading = node(header, 'h2', '', title)
  heading.tabIndex = -1
  const dismiss = button(header, '關閉', close)
  const body = node(dialog, 'section', 'nr-body')
  const footer = node(dialog, 'div', 'nr-foot')
  const status = node(footer, 'p', 'nr-status')
  status.setAttribute('role', 'status')
  const actions = node(footer, 'div', 'nr-actions')
  const ctl = new AbortController()

  let closed = false,
    busy = false,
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
  const api = (body, signal = ctl.signal) => W.api(path, { method: 'POST', body, signal })

  function close() {
    if (closed) return
    closed = true
    ctl.abort()
    offOwner?.()
    offVisibility?.()
    window.removeEventListener('pagehide', close)
    document.removeEventListener('visibilitychange', visibility)
    release()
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
    dismiss.textContent = value && stopping?.() ? '停止等待' : '關閉'
    if (phrase) message(phrase)
  }

  function mount(load) {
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
  return {
    api,
    body,
    actions,
    active,
    message,
    reset,
    setBusy,
    ownerCurrent,
    mount,
    close,
    get busy() {
      return busy
    },
  }
}

// Keep the selection by source index, regardless of the current filter.
// Rebuild just one page at a time, keeping focus within the active dialog.
export function picker(
  parent,
  state,
  { rows, max, pageSize, name, describe, update, canPick = () => true, selectPage = false },
) {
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
  list.setAttribute('aria-label', name)
  const controls = selectPage ? document.createElement('div') : null
  if (controls) {
    controls.className = 'nr-pager'
    list.before(controls)
  }
  function render(focus) {
    const q = state.q.normalize('NFKC').toLowerCase().trim()
    const matches = rows(q)
    const pages = Math.ceil(matches.length / pageSize)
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
    if (!matches.length) node(list, 'p', 'nr-help', '沒有符合的文字。')
    const boxes = []
    let page
    if (controls) {
      controls.replaceChildren()
      if (matches.slice(start, start + pageSize).some(canPick)) {
        page = button(controls, '勾選本頁', () => {
          for (const box of boxes) {
            if (state.chosen.size >= max) break
            state.chosen.add(Number(box.value))
            box.checked = true
          }
          limit()
        })
        node(controls, 'span', 'nr-count', matches.length + ' 件')
      }
    }
    const limit = () => {
      for (const b of boxes) b.disabled = !b.checked && state.chosen.size >= max
      if (page) {
        const n = boxes.filter((b) => !b.checked).length
        const remaining = Math.min(n, max - state.chosen.size)
        page.disabled = remaining <= 0
        page.textContent = remaining > 0 && remaining < n ? '勾選前 ' + remaining + ' 件' : '勾選本頁'
      }
      update()
    }
    for (const b of matches.slice(start, start + pageSize)) {
      if (!canPick(b)) {
        const row = node(list, 'div', 'nr-piece nr-inactive')
        describe(row, b)
        continue
      }
      const label = node(list, 'label', 'nr-piece')
      const input = node(label, 'input')
      input.type = 'checkbox'
      input.checked = state.chosen.has(b.index)
      input.value = String(b.index)
      const desc = node(label, 'span')
      describe(desc, b)
      boxes.push(input)
      input.onchange = () => {
        if (input.checked && state.chosen.size < max) state.chosen.add(b.index)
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

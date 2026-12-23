// The only source is a file the user picked in this window. Keep its bytes
// and the current approval local. Closing drops them even on cached pages.
import { MAX_BYTES, MAX_SELECTED, MAX_SERIES_DAYS, windowOf } from './agenda-ics.mjs'

function node(parent, tag, cls, text) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text) el.textContent = text
  parent.append(el)
  return el
}
function button(parent, op, label, run) {
  const el = node(parent, 'button', '', label)
  el.type = 'button'
  el.dataset.ics = op
  el.onclick = run
  return el
}

export function openImport(W, {back, saved}) {
  const owner = W.draftOwner()
  const I = window.WarmthI18n
  const t = (key, n) => I.t('ics.' + key).replace('{n}', n == null ? '' : I.number(n))
  const dlg = W.ui.dialog(t('title'), 'yw-td-editor yw-agenda yw-import')
  const form = node(dlg, 'form')
  form.autocomplete = 'off'
  form.noValidate = true
  form.onsubmit = e => e.preventDefault()
  const heading = node(form, 'header', 'ag-row')
  const title = node(heading, 'h2', '', t('title'))
  button(heading, 'close', I.t('agenda.close'), close)
  const status = node(form, 'p', 'ag-status')
  status.setAttribute('role', 'status')
  status.tabIndex = -1
  const content = node(form, 'section', 'ci-body')
  const picker = node(form, 'input')
  picker.type = 'file'
  picker.accept = '.ics,text/calendar'
  picker.hidden = true
  const chosen = new Set()
  let text = '', time = '', page = null, range, tooMany = false
  let visible = true, picking = false, closed = false, returningFile = null
  let off, offVisible, job, timer, expiry
  const current = () => W.isCurrentProfile() && W.draftOwner() === owner
  const alive = () => !closed && dlg.open && current() && visible && !document.hidden
  const call = (body, signal) => W.api('/api/core/calendar-import', {body, signal})
  function discard(value) {
    if (value?.ticket && current()) call({op:'discard', ticket:value.ticket}).catch(()=>{})
  }
  function finish() {
    clearTimeout(timer)
    job = null
    content.inert = false
    form.setAttribute('aria-busy', 'false')
  }
  function reset() {
    job?.abort()
    finish()
    clearTimeout(expiry)
    discard(page)
    page = null
    text = time = picker.value = ''
    range = undefined
    tooMany = false
    chosen.clear()
    picking = false
    returningFile = null
    content.replaceChildren()
  }
  function close() {
    if (closed) return
    closed = true
    reset()
    off?.()
    offVisible?.()
    window.removeEventListener('pagehide', close)
    document.removeEventListener('warmth:lang', close)
    if (dlg.open) dlg.close()
    dlg.replaceChildren()
    dlg.remove()
  }
  function goBack(at) {
    if (!alive()) return
    close()
    if (at) saved(at)
    else back()
  }
  function announce(label, bad = false) {
    status.textContent = label
    status.classList.toggle('ag-bad', bad)
    dlg.scrollTop = 0
  }
  function landing(error = '') {
    reset()
    title.textContent = t('title')
    announce(error ? t(error) : t('hint'), !!error)
    if (error) node(content, 'p', '', t('hint'))
    const choose = button(content, 'choose', t('choose'), () => {
      if (!alive() || job) return
      picking = true
      picker.click()
    })
    choose.className = 'td-primary'
    node(content, 'p', '', t('limits'))
    node(content, 'p', '', t('private'))
    button(content, 'back', t('back'), () => goBack())
    if (error) status.focus({preventScroll:true})
  }
  function fail(e, op) {
    const code = e?.message
    // A dense file must not yield a partial list of apparently complete
    // results. Return to single events and allow a fresh, narrower range.
    if (op === 'read' && range && code === 'expansion') {
      finish()
      range = undefined
      tooMany = true
      return run('read')
    }
    if (['limit','encoding','format','method','empty','zone'].includes(code)) return landing(code)
    if (code === 'calendar_unavailable') return landing('noCalendar')
    if (e?.status === 409) return landing('stale')
    landing(op === 'add' ? 'check' : 'retry')
  }
  function receive() {
    if (!alive() || !returningFile || job) return
    const file = returningFile
    returningFile = null
    picking = false
    if (!file.size || !/\.ics$/i.test(file.name)) return landing('format')
    if (file.size > MAX_BYTES) return landing('limit')
    run('read', file)
  }
  picker.oncancel = () => { picking = false }
  picker.onchange = () => {
    if (closed || !current()) return close()
    returningFile = picker.files?.[0]
    picker.value = ''
    receive()
  }
  async function run(op, file, minutes, slot) {
    if (job || !alive()) return
    clearTimeout(expiry)
    const controller = job = new AbortController()
    const active = () => job === controller && !controller.signal.aborted && alive()
    timer = setTimeout(() => {
      if (job === controller) landing(op === 'add' ? 'check' : 'retry')
    }, 15000)
    form.setAttribute('aria-busy', 'true')
    content.inert = true
    announce(op === 'add' ? t('saving') : I.t('agenda.loading'))
    try {
      if (file) {
        const data = await file.arrayBuffer()
        if (!active()) return
        if (data.byteLength > MAX_BYTES) return landing('limit')
        try { text = new TextDecoder('utf-8', {fatal:true}).decode(data) }
        catch { return landing('encoding') }
      }
      const b = {op, text, time}
      if (range) b.range = range
      if (op === 'read') {
        chosen.clear()
        discard(page)
        page = null
      } else {
        b.ticket = page.ticket
        if (op === 'review') b.chosen = [...chosen]
        else if (op === 'compare') Object.assign(b, {proof:page.proof, minutes})
        else if (op === 'omit') Object.assign(b, {proof:page.proof, slot})
        else Object.assign(b, {proof:page.proof, confirm:true})
      }
      const value = await call(b, controller.signal)
      if (!active()) { discard(value); return }
      finish()
      // A newly occupied time produces a fresh, uncommitted review.
      // Only a second explicit approval can add those reminders.
      if (op === 'add' && value?.changed !== true) {
        if (value?.created !== chosen.size || value.scheduled !== chosen.size) return landing('check')
        const start = Math.min(...page.items.map(row => row.dueAt))
        page = null
        reset()
        title.textContent = t('complete')
        announce(t('saved', value.created))
        button(content, 'show', t('show'), () => goBack(start)).className = 'td-primary'
        button(content, 'more', t('more'), () => landing())
      } else {
        if (op === 'omit') {
          if (!chosen.delete(slot) || value?.items?.length !== chosen.size ||
              value.items.some(row => !chosen.has(row.slot))) return landing('stale')
        }
        page = value
        expiry = setTimeout(() => landedIfVisible(), Math.max(0, page.until - Date.now()))
        content.replaceChildren()
        if (op === 'read') browse()
        else review()
      }
      status.focus({preventScroll:true})
    } catch (e) {
      if (job !== controller && job) return
      if (!controller.signal.aborted && alive()) fail(e, op)
    }
  }
  function landedIfVisible() {
    if (alive()) landing('stale')
    else close()
  }
  function canPick(row) {
    return row.state === 'ready' || row.state === 'removed'
  }
  const shown = text => I.lang() === 'zh-Hans' && window.top.YWHans?.conv ? window.top.YWHans.conv(text) : text
  function card(parent, row, onChange) {
    const action = onChange && canPick(row)
    const wrap = node(parent, action ? 'label' : 'article', 'ci-card')
    wrap.dataset.slot = row.slot
    wrap.dataset.state = row.reason || row.state
    const box = node(wrap, 'span', 'ci-line')
    if (action) {
      const item = node(box, 'input')
      item.type = 'checkbox'
      item.checked = chosen.has(row.slot)
      item.value = row.slot
      item.onchange = () => {
        if (item.checked && chosen.size < MAX_SELECTED) chosen.add(row.slot)
        else { item.checked = false; chosen.delete(row.slot) }
        onChange()
      }
    }
    const info = node(box, 'span', 'ag-info')
    // Browsing follows the chosen script. Show the exact source, including
    // names, at confirmation. Never change what is written to the task.
    if (row.title) node(info, 'bdi', '', onChange ? shown(row.title) : row.title).setAttribute('data-no-hans','')
    if (row.occurrence) node(info, 'small', '', t('instance')+' '+row.occurrence)
    let startLabel
    if (row.dueAt) {
      const d = new Date(row.dueAt)
      const pad = n => String(n).padStart(2,'0')
      const date = [d.getFullYear(), pad(d.getMonth()+1), pad(d.getDate())].join('-')
      const clock = [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(':')
      const local = node(info, 'time', '', date + ' ' + clock)
      local.dateTime = d.toISOString()
      startLabel = local.textContent
      if (row.allDay) node(info, 'small', '', I.t('agenda.allDay'))
      else if (row.source !== page.zone) node(info, 'small', '', t('from') + ' ' + row.source)
    } else if (row.day) node(info, 'time', '', row.day)
    if (!onChange && row.busy) {
      const {overlap, day, peers} = row.busy
      const line = node(info, 'small', 'ci-note', overlap ? t('busy', overlap) : t('clear'))
      line.dataset.icsOverlap = overlap
      if (peers) node(info, 'small', 'ci-note', t('peers', peers))
      if (day) node(info, 'small', 'ci-note', t('dayNotes', day))
      if (page.items.length > 1) {
        const omit = button(box, 'omit', t('omit'), () => run('omit', undefined, undefined, row.slot))
        omit.setAttribute('aria-label', [t('omit'), row.title, startLabel].join(' · '))
      }
    }
    if (row.state !== 'ready') {
      const note = node(info, 'small', 'ci-note', (row.title ? '' : '#' + (row.slot+1) + ' · ') + t(row.expandable ? 'canExpand' : row.reason === 'title' ? 'badTitle' : row.reason || row.state))
      if (row.state === 'removed') note.classList.add('ag-bad')
    }
  }
  function editRange() {
    if (!alive() || job || !page) return
    content.replaceChildren()
    title.textContent = t('rangeTitle')
    announce(t('rangeHint',MAX_SERIES_DAYS))
    node(content, 'p', '', t('rangePolicy'))
    const now = new Date()
    const today = Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())
    const fields = node(content,'div','ci-body')
    const dateInput = (key,offset) => {
      const label = node(fields,'label','ag-field',t(key))
      const input = node(label,'input')
      input.type = 'date'
      input.name = key
      input.required = true
      input.min = '1970-01-01'
      input.max = '2999-12-31'
      input.value = range?.[key==='fromDay'?'from':'through'] || new Date(today+offset*86400000).toISOString().slice(0,10)
      return input
    }
    const start = dateInput('fromDay',0)
    const end = dateInput('throughDay',27)
    const actions = node(content,'div','ag-options')
    const apply = next => {
      if (!alive() || job) return
      range = next
      run('read')
    }
    const read = () => {
      const next = {from:start.value,through:end.value}
      windowOf(next)
      return next
    }
    const select = button(actions,'expand',t('expand'),()=>{
      try { apply(read()) }
      catch { announce(t('rangeInvalid',MAX_SERIES_DAYS),true) }
    })
    select.className = 'td-primary'
    if (range) button(actions,'single',t('single'),()=>apply(undefined))
    button(actions,'cancelRange',t('cancelRange'),()=>{
      if (!alive() || job) return
      content.replaceChildren()
      browse()
      status.focus({preventScroll:true})
    })
    const validate = () => {
      try { read(); select.disabled=false; announce(t('rangeHint',MAX_SERIES_DAYS)) }
      catch { select.disabled=true; announce(t('rangeInvalid',MAX_SERIES_DAYS),true) }
    }
    start.oninput=start.onchange=end.oninput=end.onchange=validate
    validate()
    status.focus({preventScroll:true})
  }
  function currentRange() {
    if (range) node(content, 'p', 'ci-range', t('rangeTitle')+' · '+range.from+' – '+range.through)
  }
  function browse() {
    title.textContent = t('pick')
    announce(t('zoneHint') + ' ' + page.zone)
    const all = page.items
    const eligible = all.filter(canPick)
    let editing = false
    if (tooMany) {
      announce(t('expansion'),true)
      tooMany = false
    }
    currentRange()
    const rangeBtn = (range || all.some(row=>row.expandable)) &&
      button(content,'range',range?t('changeRange'):t('rangeTitle'),editRange)
    if (all.some(row => row.allDay) || time) {
      const group = node(content, 'div', 'ci-day')
      const label = node(group, 'label', 'ag-field', t('dayTime'))
      const field = node(label, 'input')
      field.type = 'time'
      field.name = 'time'
      field.value = time
      const apply = button(group, 'time', t('apply'), () => {
        if (!field.validity.valid) return
        time = field.value
        run('read')
      })
      apply.disabled = true
      field.oninput = field.onchange = () => {
        editing = time !== field.value || !field.validity.valid
        apply.disabled = !editing || !field.validity.valid
        update()
      }
    }
    if (time) node(content, 'p', '', t('timeNote'))
    const size = 6
    const area = node(content, 'div', 'ci-filter')
    area.hidden = all.length <= size
    const find = node(area, 'input')
    find.type = 'search'
    find.spellcheck = false
    find.maxLength = 120
    find.placeholder = I.t('agenda.keyword')
    find.setAttribute('aria-label',find.placeholder)
    const filter = node(area, 'select')
    filter.setAttribute('aria-label', t('filter'))
    for (const key of ['all','readyOnly','chosen','skipped']) {
      node(filter, 'option', '', key === 'all' ? I.t('agenda.all') : t(key)).value = key
    }
    const count = node(content, 'p', 'ci-count')
    count.setAttribute('role', 'status')
    const list = node(content, 'div', 'ci-list')
    const pager = node(content, 'div', 'ag-row')
    const prev = button(pager, 'prev', I.t('agenda.prev'), () => turn(-size))
    const span = node(pager, 'span')
    const next = button(pager, 'next', I.t('agenda.next'), () => turn(size))
    const actions = node(content, 'div', 'ag-options ci-actions')
    button(actions, 'other', t('other'), () => landing())
    const reviewBtn = button(actions, 'review', '', () => run('review'))
    reviewBtn.className = 'td-primary'
    let offset = 0
    function update() {
      const full = chosen.size === MAX_SELECTED
      reviewBtn.textContent = t('review', chosen.size)
      reviewBtn.disabled = !chosen.size || editing
      if (rangeBtn) rangeBtn.disabled = editing
      count.textContent = editing ? t('reselect') : full ? t('full') :
        t('available',eligible.length) + ' · ' + t('unavailable',all.length - eligible.length)
      for (const input of list.querySelectorAll('input')) {
        input.disabled = !input.checked && full
      }
    }
    function turn(delta = 0) {
      offset += delta
      const normalize = s => s.normalize('NFKC').toLowerCase()
      const q = normalize(find.value.trim())
      const matches = all.filter(r => {
        if (filter.value === 'readyOnly' && !canPick(r)) return false
        if (filter.value === 'skipped' && canPick(r)) return false
        if (filter.value === 'chosen' && !chosen.has(r.slot)) return false
        return !q || (r.title && (normalize(r.title).includes(q) || normalize(shown(r.title)).includes(q)))
      })
      const total = matches.length
      offset = Math.max(0, Math.min(offset, Math.floor((total-1)/size)*size))
      list.replaceChildren()
      if (!total) node(list, 'p', '', t('none'))
      for (const row of matches.slice(offset,offset+size)) card(list, row, () => {
        if (filter.value === 'chosen') turn()
        else update()
      })
      pager.hidden = total <= size
      prev.disabled = !offset
      next.disabled = offset + size >= total
      span.textContent = (offset/size + 1) + ' / ' + Math.ceil(total/size)
      update()
      if (delta) count.scrollIntoView({block:'start'})
    }
    find.oninput = filter.onchange = () => { offset=0; turn() }
    turn()
  }
  function review() {
    title.textContent = t('confirm')
    const zone = t('zoneHint') + ' ' + page.zone
    announce(page.changed ? t('busyChanged') + ' ' + zone : zone, page.changed)
    if (page.items.some(row=>row.occurrence)) currentRange()
    node(content, 'p', '', t('copy'))
    if (!page.minutes) {
      button(content, 'compare', t('compare'), () => run('compare', undefined, 1))
    } else {
      const label = node(content, 'label', 'ag-field', t('span'))
      const field = node(label, 'select')
      field.name = 'minutes'
      for (const n of [1, 30, 60, 120]) {
        const option = node(field, 'option', '', n === 1 ? t('oneMinute') : t('minutes', n))
        option.value = String(n)
        option.selected = n === page.minutes
      }
      field.onchange = () => run('compare', undefined, Number(field.value))
      node(content, 'p', '', t('compareHint'))
    }
    const removed = page.items.filter(r => r.state === 'removed').length
    if (removed) node(content, 'p', 'ag-bad', t('restore', removed))
    const list = node(content, 'div', 'ci-list')
    for (const row of page.items) card(list, row)
    node(content, 'p', '', t('private'))
    const actions = node(content, 'div', 'ag-options')
    button(actions, 'reset', t('reset'), () => run('read'))
    button(actions, 'add', t('add', page.items.length), () => run('add')).className = 'td-primary'
  }
  dlg.oncancel = e => { e.preventDefault(); close() }
  dlg.onclose = close
  document.body.append(dlg)
  landing()
  dlg.showModal()
  window.addEventListener('pagehide', close, {once:true})
  document.addEventListener('warmth:lang', close)
  off = W.onOwnerChange(close)
  offVisible = W.onVisibility(show => {
    visible = show
    // Some phones hide the web view while the OS file picker is open.
    // Only this empty state may survive, with no source or preview on screen.
    if (!show && !(picking && !page && !text && !job && document.hidden && current())) close()
    else if (show) receive()
  })
  if (!alive()) { close(); off?.(); offVisible?.() }
}

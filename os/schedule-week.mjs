// The local backend previews the same time slots it uses for simulation.
// Only the selected days go back to it, and only after a versioned review.
const week = [1, 2, 3, 4, 5, 6, 0]
const dow = (day) => '週' + '日一二三四五六'[day]
const kinds = { study: '上課日', work: '工作日', rest: '休息日', follow: '沿用原作息' }
const names = { wake: '起床', work: '開始', lunch: '午餐', off: '結束', sleep: '睡覺' }
const fields = (kind) =>
  kind === 'follow' ? [] : kind === 'rest' ? ['wake', 'lunch', 'sleep'] : Object.keys(names)
const initial = { wake: '07:30', work: '09:00', lunch: '12:00', off: '18:00', sleep: '23:30' }
const compact = (rule) =>
  rule ? kinds[rule.kind] + ' · ' + rule.wake + ' 起床，' + rule.sleep + ' 睡覺' : '沿用原作息'
const full = (rule) =>
  rule
    ? kinds[rule.kind] +
      ' · ' +
      fields(rule.kind)
        .map((k) => rule[k])
        .join(' / ')
    : '沿用原作息'
function sharedDay(rule) {
  if (!rule) return '沿用固定作息或自動安排'
  const anchor =
    rule.kind === 'rest' ? rule.wake + ' 起床' : rule.work + (rule.kind === 'study' ? ' 上課' : ' 開始工作')
  return kinds[rule.kind] + '，' + anchor
}
const labelDays = (days) =>
  week
    .filter((n) => days.includes(n))
    .map(dow)
    .join('、')
const node = (tag, cls = '', text) => {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text != null) el.textContent = text
  return el
}
const note = (text) => node('p', 'sd-p', text)
const warn = (text) => {
  const el = node('p', 'sd-p sd-week-alert', text)
  el.setAttribute('role', 'status')
  return el
}
const row = (...kids) => {
  const el = node('div', 'sd-btns')
  el.append(...kids)
  return el
}
function group(title) {
  const set = node('fieldset', 'sd-week-field')
  set.append(node('legend', '', title))
  return set
}
const dayOf = (date) => new Date(date + 'T00:00:00Z').getUTCDay()
const dateLabel = (date) => date + '（' + dow(dayOf(date)) + '）'
function describeOne(view, date) {
  const single = view.once[date]
  return single ? '單日 · ' + full(single) : full(view.slots[dayOf(date)])
}
function matches(view, change) {
  if (change.date) return JSON.stringify(view.once[change.date] ?? null) === JSON.stringify(change.rule)
  const slots = view.slots
  return change.days.every((day) => JSON.stringify(slots[day]) === JSON.stringify(change.rule))
}
export function open({
  root,
  heading,
  id,
  name,
  routine,
  api,
  valid,
  done,
  changed,
  denied,
  context,
  focusDate,
  foreground = () => !document.hidden,
}) {
  let state = null,
    draft = null,
    task = null,
    alive = true,
    phase = '',
    dirty = false
  const path = '/api/characters/' + encodeURIComponent(id) + '/schedule/week'
  const live = () => alive && valid()
  function stop() {
    alive = false
    releaseCheck()
    task?.abort()
    state = draft = task = null
    delete root.dataset.weekStage
    root.replaceChildren()
  }
  function button(action, label, handler, cls = 'wk-btn-ghost') {
    const b = node('button', cls, label)
    b.type = 'button'
    b.dataset.weekAction = action
    b.addEventListener('click', () => {
      if (live() && root.contains(b) && !b.disabled) handler()
    })
    return b
  }
  function show(key, title, ...items) {
    if (!live()) return
    phase = key
    root.dataset.weekStage = key
    heading.textContent = title
    root.replaceChildren(...items.filter(Boolean))
    root.scrollTop = 0
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }
  function overview(info) {
    dirty = false
    draft = null
    const list = node('div', 'sd-week-list')
    for (const day of week) {
      const rule = state.slots[day]
      const item = button('day-' + day, '', () => start(day), 'sd-week-day')
      const when = state.saved.find((x) => new Date(x.date + 'T00:00:00Z').getUTCDay() === day)
      item.append(
        node('b', '', dow(day)),
        node('span', '', compact(rule)),
        node(
          'small',
          '',
          when ? (when.date === state.date ? '今天' : '明天') + (when.stored ? '已排' : '') : '修改',
        ),
      )
      list.append(item)
    }
    show(
      'week',
      '每週作息',
      info && warn(info),
      note(name + ' · ' + (state.timezone || '裝置時區') + ' · ' + state.date),
      button(
        'once',
        '只改這一天' + (Object.keys(state.once).length ? ' · ' + Object.keys(state.once).length + ' 天' : ''),
        () => dates(),
        'wk-btn-ghost',
      ),
      note('選一天設定，也能一次套用到其他星期。標示「今天已排」或「明天已排」的日子會保留原行程。'),
      list,
      note('指定的星期依你填的時間在本機安排。其他日子沿用固定作息或自動安排。'),
      button('close', '回到行程', done, 'sd-link'),
    )
  }
  function dates(info, highlight) {
    const preferred = highlight || draft?.date || focusDate
    const chosen = preferred >= state.date && preferred <= state.last ? preferred : state.date
    draft = null
    dirty = false
    const caption = node('label', 'sd-rt')
    const field = node('input', 'wk-input')
    field.type = 'date'
    field.name = 'date'
    field.required = true
    field.min = state.date
    field.max = state.last
    field.value = chosen
    caption.append(node('span', '', '日期'), field)
    const status = warn(info || '')
    const hint = note('')
    const validDate = () => {
      const date = field.value
      return (
        date >= state.date &&
        date <= state.last &&
        /^\d{4}-\d\d-\d\d$/.test(date) &&
        Number.isInteger(dayOf(date)) &&
        new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date
      )
    }
    const describe = (date) =>
      state.once[date] ? '單日 · ' + compact(state.once[date]) : compact(state.slots[dayOf(date)])
    const update = () => {
      hint.textContent = validDate()
        ? dateLabel(field.value) + '　' + describe(field.value)
        : '請選擇範圍內的日期。'
    }
    field.addEventListener('input', update)
    field.addEventListener('change', update)
    update()
    const begin = () => {
      if (!validDate()) {
        status.textContent = '請選擇 ' + state.date + ' 到 ' + state.last + ' 的日期。'
        return field.focus()
      }
      start(dayOf(field.value), field.value)
    }
    const nearby = node('div', 'sd-week-list')
    const entry = (date, label) => {
      const item = button('date-' + date, '', () => start(dayOf(date), date), 'sd-week-day')
      item.append(node('b', '', label + ' ' + dow(dayOf(date))), node('span', '', describe(date)))
      return item
    }
    const shown = new Set()
    for (let offset = 0; offset < 7; offset++) {
      const date = new Date(state.date + 'T00:00:00Z')
      date.setUTCDate(date.getUTCDate() + offset)
      const key = date.toISOString().slice(0, 10)
      shown.add(key)
      nearby.append(entry(key, offset === 0 ? '今天' : offset === 1 ? '明天' : key.slice(5)))
    }
    const later = Object.keys(state.once)
      .filter((day) => !shown.has(day))
      .sort()
    const list = node('div', 'sd-week-list')
    const more = button('later', '顯示更多日期', () => append(), 'sd-link')
    function append() {
      for (const date of later.splice(0, 10)) list.append(entry(date, date))
      more.hidden = !later.length
    }
    append()
    show(
      'dates',
      '只改這一天',
      note(name + ' · ' + (state.timezone || '裝置時區')),
      note('可選今天到 365 天後。只改指定日期，其他日子照舊。'),
      caption,
      hint,
      status,
      row(
        button('weekly', '回到一週', () => overview()),
        button('choose', '編輯這一天', begin, 'wk-btn'),
      ),
      node('h3', 'sd-week-summary', '未來七天'),
      nearby,
      list.childElementCount && node('h3', 'sd-week-summary', '之後的單日作息'),
      list,
      more,
      button('close', '回到行程', done, 'sd-link'),
    )
  }
  function start(day, date) {
    const old = (date && state.once[date]) || state.slots[day]
    draft = {
      day,
      date,
      days: new Set([day]),
      kind: old?.kind || (day === 0 || day === 6 ? 'rest' : 'work'),
      times: { ...initial, ...routine, ...old },
    }
    dirty = false
    edit()
  }
  function edit(error = '') {
    const { days, times } = draft
    const choice = group('這天怎麼過')
    const modes = node('div', 'sd-week-options')
    const form = node('div', 'sd-rts')
    function fill() {
      form.replaceChildren()
      for (const key of fields(draft.kind)) {
        const text =
          {
            work: draft.kind === 'study' ? '上課' : '開始工作',
            off: draft.kind === 'study' ? '放學' : '收工',
          }[key] || names[key]
        const line = node('label', 'sd-rt')
        const input = node('input', 'wk-input')
        input.type = 'time'
        input.name = key
        input.required = true
        input.value = times[key]
        input.addEventListener('input', () => {
          times[key] = input.value
          dirty = true
        })
        line.append(node('span', '', text), input)
        form.append(line)
      }
      form.hidden = !form.childElementCount
      help.textContent = form.hidden
        ? draft.date
          ? '取消這一天的單日作息，之後依原本的安排。'
          : '清除此星期的指定安排，之後會沿用固定作息或自動安排。'
        : '請依照角色當地時間，由早到晚填寫。睡覺填 00:00 代表當天結束。'
    }
    const help = note('')
    for (const [kind, label] of Object.entries(kinds)) {
      const opt = node('label')
      const radio = node('input')
      radio.type = 'radio'
      radio.name = 'week-kind'
      radio.value = kind
      radio.checked = draft.kind === kind
      radio.addEventListener('change', () => {
        if (!radio.checked) return
        draft.kind = kind
        dirty = true
        fill()
      })
      opt.append(radio, node('span', '', draft.date && kind === 'follow' ? '恢復原安排' : label))
      modes.append(opt)
    }
    choice.append(modes)
    fill()
    const pick = group('套用到')
    const targets = node('div', 'sd-week-options days')
    const status = warn(error)
    const check = button(
      'preview',
      '核對修改',
      () => {
        if (!days.size) {
          status.textContent = '請至少選一天。'
          return
        }
        const invalid = form.querySelector('input:invalid')
        if (invalid) {
          status.textContent = '請填寫完整的時間。'
          invalid.focus()
          return
        }
        const changes = changesFromDraft()
        if (matches(state, changes)) {
          status.textContent = draft.date ? '這天的單日設定沒有變動。' : '選取的星期已是這份作息，沒有修改。'
          return
        }
        request('preview', changes)
      },
      'wk-btn',
    )
    function count() {
      check.disabled = !days.size
      check.textContent = draft.date ? '核對這一天' : days.size ? '核對 ' + days.size + ' 天' : '請選星期'
    }
    for (const n of draft.date ? [] : week) {
      const opt = node('label')
      const input = node('input')
      input.type = 'checkbox'
      input.checked = days.has(n)
      input.addEventListener('change', () => {
        if (input.checked) days.add(n)
        else days.delete(n)
        dirty = true
        count()
      })
      opt.append(input, node('span', '', dow(n)))
      targets.append(opt)
    }
    count()
    pick.append(targets)
    show(
      'edit',
      draft.date ? dateLabel(draft.date) : dow(draft.day) + '的作息',
      draft.date && note('這天原本 · ' + describeOne(state, draft.date)),
      choice,
      form,
      help,
      !draft.date && pick,
      status,
      row(
        button('cancel', draft.date ? '返回日期' : '返回一週', () => discard(false)),
        check,
      ),
    )
  }
  function changesFromDraft() {
    const { kind, days, times } = draft
    const rule =
      kind === 'follow' ? null : { kind, ...Object.fromEntries(fields(kind).map((k) => [k, times[k]])) }
    return {
      ...(draft.date ? { date: draft.date } : { days: week.filter((n) => days.has(n)) }),
      rule,
      revision: state.revision,
    }
  }
  function discard(close) {
    const leave = () => (close ? done() : draft.date ? dates() : overview())
    if (!dirty) return leave()
    show(
      'discard',
      '捨棄這次修改？',
      note('還沒儲存的修改會清除。'),
      row(
        button('resume', '繼續編輯', () => edit()),
        button('discard', '捨棄修改', leave, 'wk-btn'),
      ),
    )
  }
  // The review itself has no ANGEL.NET data. Only an explicit tap on
  // this screen may load the time ranges and they never enter draft.
  let comparing = null,
    expiry = null
  function releaseCheck() {
    clearTimeout(expiry)
    expiry = null
    if (comparing?.ctrl && task === comparing.ctrl) {
      task.abort()
      task = null
    }
    comparing = null
  }
  function hideActivities(message = '活動或權限可能有變，已收起時段。可重新比對。') {
    if (!comparing) return
    const { view, change } = comparing
    releaseCheck()
    if (live()) review(view, change, message)
  }
  function activityError(message, canRetry = true) {
    if (!comparing) return
    const { view, change } = comparing
    show(
      'activityError',
      '暫時無法比對',
      warn(message),
      note('你的作息草稿還在。可以回到核對頁繼續修改。'),
      row(
        button('to-review', '回到核對', () => hideActivities('')),
        canRetry
          ? button('retry-activities', '重試', () => compareActivities(view, change), 'wk-btn')
          : button(
              'modify',
              '返回修改',
              () => {
                releaseCheck()
                edit()
              },
              'wk-btn',
            ),
      ),
    )
  }
  function renderActivities(result, view, change) {
    const list = node('ol', 'sd-week-events')
    const labels = {
      new: '新增衝突',
      busy: '仍有重疊',
      cleared: '已避開',
      free: '時段可用',
      kept: '原安排保留',
      unknown: '無法判定',
    }
    const order = ['new', 'busy', 'unknown', 'cleared', 'free', 'kept']
    const ranked = result.items.slice().sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))
    const total = ranked.filter((row) => row.status === 'new').length
    const busy = ranked.filter((row) => row.status === 'busy').length
    const unknown = ranked.some((row) => row.status === 'unknown')
    const sources = result.sources.map((s) => (s === 'world' ? '世界' : '社團')).join('與')
    const range = result.first === result.last ? dateLabel(result.first) : result.first + ' 至 ' + result.last
    const summary = ranked.length
      ? '共 ' + ranked.length + ' 場 · 新增衝突 ' + total + ' 場 · 仍有重疊 ' + busy + ' 場'
      : '這段期間的修改日期內，沒有可比對的活動。'
    for (const event of ranked) {
      const line = node('li', '')
      line.dataset.impact = event.status
      const stamp =
        event.day +
        '　' +
        event.time +
        ' – ' +
        (event.day !== event.until ? event.until + ' ' : '') +
        event.endTime
      const kept = event.kept.map((k) => (k === 'stored' ? '已有行程' : '另有單日作息'))
      let detail = event.source === 'world' ? '世界活動' : '社團活動'
      if (event.overlap)
        detail +=
          ' · ' + (event.overlapDay !== event.day ? event.overlapDay + ' ' : '') + event.overlap + ' 起重疊'
      if (kept.length) detail += ' · ' + kept.join('、')
      if (event.clockChange) detail += ' · 跨時鐘調整'
      line.append(node('b', '', labels[event.status]), node('time', '', stamp), node('small', '', detail))
      list.append(line)
    }
    show(
      'activities',
      '已答應的活動',
      node('b', 'sd-week-summary', name + ' · ' + (state.timezone || '本機時區')),
      note(range + ' · ' + sources + '活動'),
      warn(summary),
      ranked.length && list,
      unknown && note('部分行程無法讀取，請先核對原有行程。'),
      note('只推算這次修改的時段。已排行程會保留。儲存只改作息，不改出席回覆。'),
      row(
        button('modify', '返回修改', () => {
          releaseCheck()
          edit()
        }),
        button(
          'save-checked',
          '儲存作息',
          () => {
            const payload = { ...change, confirm: view.confirm, checked: result.checked }
            releaseCheck()
            request('save', payload)
          },
          'wk-btn',
        ),
      ),
      button('to-review', '回到核對', () => hideActivities(''), 'sd-link'),
    )
    expiry = setTimeout(() => hideActivities('這份比對已過期，請重新比對。'), 120000)
  }
  async function compareActivities(view, change) {
    if (!live() || task || !foreground()) return
    releaseCheck()
    const ctrl = (task = new AbortController())
    const target = (comparing = { view, change, ctrl })
    const timer = setTimeout(() => ctrl.abort(), 15000)
    const current = () => live() && comparing === target && task === ctrl
    show(
      'checking',
      '比對活動時間',
      warn('正在比對已答應的活動…'),
      button('cancel-check', '取消比對', () => hideActivities(''), 'sd-link'),
    )
    try {
      const result = await api(path + '/activities', {
        method: 'POST',
        signal: ctrl.signal,
        body: { ...change, confirm: view.confirm },
      })
      if (!current()) return
      if (!foreground() || ctrl.signal.aborted) return hideActivities('已停止比對，請重試。')
      if (!result?.checked || !Array.isArray(result.items) || !result.sources?.length)
        throw Error('Invalid activity review')
      renderActivities(result, view, change)
    } catch (e) {
      if (!current()) return
      if ([403, 404].includes(e.status)) return denied()
      if (e.status === 409) {
        releaseCheck()
        return request('compare', change)
      }
      if (e.status === 422)
        return activityError('需要開放 TA 的手機、角色生活與活動參與權限。臨時借閱不包含比對。', false)
      if (e.status === 413) return activityError('活動太多，這次無法完整比對。可改選單日再試。', false)
      return activityError('活動資料未能載入，這次沒有儲存。')
    } finally {
      clearTimeout(timer)
      if (task === ctrl) task = null
    }
  }
  function review(view, change, message = '') {
    if (view.revision !== state.revision || !view.confirm) throw Error('請重新讀取作息。')
    if (!view.changed.length) return edit('和原本相同，沒有修改。')
    const lines = node('ol', 'sd-week-rows')
    for (const r of view.rows) {
      const line = node('li')
      line.append(node('time', '', r.time), node('span', '', r.activity))
      if (r.busy) line.append(node('small', '', '忙碌'))
      lines.append(line)
    }
    const single = !!change.date
    const locked = single
      ? view.stored
        ? [{ date: change.date }]
        : []
      : state.saved.filter((x) => x.stored && change.days.includes(dayOf(x.date)))
    const info = locked.length
      ? locked.map((x) => x.date).join('、') + ' 已有行程，這次會保留。要替換可稍後回到行程，另按重新安排。'
      : '只影響之後排定的日子。已經排好的行程不會變動。'
    const skipped = single
      ? []
      : Object.keys(state.once)
          .filter((d) => view.changed.includes(dayOf(d)))
          .sort()
    const prior = single
      ? [
          note('原本 · ' + describeOne(state, change.date)),
          note('其餘' + dow(dayOf(change.date)) + ' · ' + sharedDay(state.slots[dayOf(change.date)])),
        ]
      : [
          note('將取代'),
          ...week
            .filter((d) => view.changed.includes(d))
            .map((d) => note(dow(d) + '　' + full(state.slots[d]))),
        ]
    show(
      'review',
      single ? '確認單日作息' : '確認每週作息',
      message && warn(message),
      node(
        'b',
        'sd-week-summary',
        (single ? dateLabel(change.date) : labelDays(view.changed)) +
          ' → ' +
          (single && !change.rule ? '恢復原安排' : kinds[change.rule?.kind || 'follow']),
      ),
      view.rows.length
        ? lines
        : note(
            single
              ? '取消單日作息，恢復原本的固定作息或自動安排。'
              : '移除這些日子的指定作息，不會更動原本的固定時間。',
          ),
      ...prior,
      skipped.length &&
        note(
          '以下日期優先使用單日作息，這次不會變動。' +
            skipped.slice(0, 3).join('、') +
            (skipped.length > 3 ? ' 等 ' + skipped.length + ' 天。' : ''),
        ),
      note(info),
      note('儲存不會呼叫模型、發送訊息或改動你的行事曆。'),
      button(
        'activities',
        '比對已答應的活動',
        () => compareActivities(view, change),
        'sd-link sd-week-check',
      ),
      note((single ? '只看這一天' : '只看未來四週') + ' · 需開放 TA 的手機。只讀時段，不改出席回覆。'),
      row(
        button('back', '返回修改', () => edit()),
        button('save', '確認儲存', () => request('save', { ...change, confirm: view.confirm }), 'wk-btn'),
      ),
    )
  }
  function conflict(current, change, verify) {
    if (change.date && (change.date < current.date || change.date > current.last)) {
      state = current
      return dates('角色當地日期已變更，無法再修改那一天。請重新選擇。')
    }
    if (verify && matches(current, change)) {
      state = current
      changed()
      const message = '目前已是這份作息，沒有再次送出。'
      return change.date ? dates(message, change.date) : overview(message)
    }
    const lines = change.date
      ? [note(dateLabel(change.date) + '　' + describeOne(current, change.date))]
      : change.days.map((day) => note(dow(day) + '　' + full(current.slots[day])))
    show(
      'conflict',
      '先看最新作息',
      warn(
        verify ? '目前內容與這次送出的不同，沒有重送。' : '日期、作息或其中一天的行程有變，這次沒有儲存。',
      ),
      note('目前的作息 · ' + current.date),
      ...lines,
      note('本頁修改'),
      node(
        'b',
        'sd-week-summary',
        (change.date ? dateLabel(change.date) : labelDays(change.days)) +
          ' → ' +
          (change.date && !change.rule ? '恢復原安排' : full(change.rule)),
      ),
      row(
        button('latest', '只看最新版', () => {
          state = current
          overview()
        }),
        button(
          'revise',
          '帶回再核對',
          () => {
            state = current
            edit('已保留本頁修改，請再核對一次。')
          },
          'wk-btn',
        ),
      ),
    )
  }
  function interrupted(change) {
    show(
      'unknown',
      '尚未確認結果',
      warn('連線中斷，作息可能已經存好。請先查詢，不會自動再送。'),
      row(
        button('leave', '回到行程', done),
        button('check', '查詢儲存結果', () => request('verify', change), 'wk-btn'),
      ),
    )
  }
  async function request(action, change) {
    if (task || !live()) return
    const saving = action === 'save',
      preview = action === 'preview'
    const ctrl = (task = new AbortController())
    const timer = setTimeout(() => ctrl.abort(), 15000)
    const pending = () => task === ctrl && live()
    show('loading', '每週作息', note(saving ? '正在儲存，關閉畫面無法撤回已送出的操作。' : '正在核對作息…'))
    try {
      const result = await api(path + (preview ? '/preview' : ''), {
        signal: ctrl.signal,
        ...(preview || saving ? { method: saving ? 'PUT' : 'POST', body: change } : {}),
      })
      if (!pending()) return
      if (result?.id !== id || !result.revision || result.slots?.length !== 7)
        throw Error('作息資料不符，請重新開啟。')
      if (!context || context !== result.context) return denied()
      if (!result.once || !result.last) throw Error('請先重新開啟行程。')
      if (preview) return review(result, change)
      if (action === 'compare' || action === 'verify') return conflict(result, change, action === 'verify')
      if (saving && !matches(result, change)) return interrupted(change)
      state = result
      if (saving) changed()
      if (saving && change.date)
        return dates(
          (change.rule ? '已儲存 ' : '已取消 ') + dateLabel(change.date) + ' 的單日作息。已排行程保留。',
          change.date,
        )
      overview(saving ? '已儲存 ' + labelDays(change.days) + ' 的設定。原行程保留。' : '')
    } catch (e) {
      if (!pending()) return
      if ([403, 404].includes(e.status)) return denied()
      if ((saving || preview) && e.status === 409) {
        clearTimeout(timer)
        task = null
        return request('compare', change)
      }
      if (saving && change.checked && [412, 413, 422].includes(e.status))
        return edit('活動或授權有變動，這次沒有儲存。請重新核對。')
      if (action === 'verify' || (saving && e.status !== 400)) return interrupted(change)
      if (e.status === 400 && draft) return edit('請依序填寫起床到入睡的時間，不能重複。')
      show(
        'error',
        '無法核對作息',
        warn(e.status === 409 ? '作息資料有變動或格式異常。原紀錄已保留。' : '讀取作息失敗，請重試。'),
        row(
          button('leave', draft ? '返回修改' : '回到行程', () => (draft ? edit() : done())),
          button('retry', '再試一次', () => request(action, change), 'wk-btn'),
        ),
      )
    } finally {
      clearTimeout(timer)
      if (task === ctrl) task = null
    }
  }
  function back() {
    if (!live()) return false
    if (comparing) hideActivities('')
    else if (phase === 'review' || phase === 'discard') edit()
    else if (phase === 'edit') discard(false)
    else if (phase === 'dates') overview()
    else done()
    return true
  }
  request('read')
  return { stop, back, hideActivities }
}

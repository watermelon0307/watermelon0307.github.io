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
function matches(slots, change) {
  return change.days.every((day) => JSON.stringify(slots[day]) === JSON.stringify(change.rule))
}
export function open({ root, heading, id, name, routine, api, valid, done, changed, denied, context }) {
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
      note('選一天設定，也能一次套用到其他星期。標示「今天已排」或「明天已排」的日子會保留原行程。'),
      list,
      note('指定的星期依你填的時間在本機安排。其他日子沿用固定作息或自動安排。'),
      button('close', '回到行程', done, 'sd-link'),
    )
  }
  function start(day) {
    const old = state.slots[day]
    draft = {
      day,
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
        ? '清除此星期的指定安排，之後會沿用固定作息或自動安排。'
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
      opt.append(radio, node('span', '', label))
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
        if (matches(state.slots, changes)) {
          status.textContent = '選取的星期已是這份作息，沒有修改。'
          return
        }
        request('preview', changes)
      },
      'wk-btn',
    )
    function count() {
      check.disabled = !days.size
      check.textContent = days.size ? '核對 ' + days.size + ' 天' : '請選星期'
    }
    for (const n of week) {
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
      dow(draft.day) + '的作息',
      choice,
      form,
      help,
      pick,
      status,
      row(
        button('cancel', '返回一週', () => discard(false)),
        check,
      ),
    )
  }
  function changesFromDraft() {
    const { kind, days, times } = draft
    const rule =
      kind === 'follow' ? null : { kind, ...Object.fromEntries(fields(kind).map((k) => [k, times[k]])) }
    return { days: week.filter((n) => days.has(n)), rule, revision: state.revision }
  }
  function discard(close) {
    if (!dirty) return close ? done() : overview()
    show(
      'discard',
      '捨棄這次修改？',
      note('還沒儲存的時間和星期會清除。'),
      row(
        button('resume', '繼續編輯', () => edit()),
        button('discard', '捨棄修改', () => (close ? done() : overview()), 'wk-btn'),
      ),
    )
  }
  function review(view, change) {
    if (view.revision !== state.revision || !view.confirm) throw Error('請重新讀取作息。')
    if (!view.changed.length) return edit('選取的星期和原本相同，沒有修改。')
    const lines = node('ol', 'sd-week-rows')
    for (const r of view.rows) {
      const line = node('li')
      line.append(node('time', '', r.time), node('span', '', r.activity))
      if (r.busy) line.append(node('small', '', '忙碌'))
      lines.append(line)
    }
    const locked = state.saved.filter(
      (x) => x.stored && change.days.includes(new Date(x.date + 'T00:00:00Z').getUTCDay()),
    )
    const info = locked.length
      ? locked.map((x) => x.date).join('、') + ' 已有行程，這次會保留。要替換可稍後回到行程，另按重新安排。'
      : '只影響之後排定的日子。已經排好的行程不會變動。'
    show(
      'review',
      '確認每週作息',
      node('b', 'sd-week-summary', labelDays(view.changed) + ' → ' + kinds[change.rule?.kind || 'follow']),
      change.rule ? lines : note('移除這些日子的指定作息，不會更動原本的固定時間。'),
      note('將取代'),
      ...week.filter((d) => view.changed.includes(d)).map((d) => note(dow(d) + '　' + full(state.slots[d]))),
      note(info),
      note('儲存不會呼叫模型、發送訊息或改動你的行事曆。'),
      row(
        button('back', '返回修改', () => edit()),
        button('save', '確認儲存', () => request('save', { ...change, confirm: view.confirm }), 'wk-btn'),
      ),
    )
  }
  function conflict(current, change, verify) {
    if (verify && matches(current.slots, change)) {
      state = current
      changed()
      return overview('目前已是這份作息，沒有再次送出。')
    }
    const lines = change.days.map((day) => note(dow(day) + '　' + full(current.slots[day])))
    show(
      'conflict',
      '先看最新作息',
      warn(
        verify ? '目前內容與這次送出的不同，沒有重送。' : '日期、作息或其中一天的行程有變，這次沒有儲存。',
      ),
      note('目前的作息 · ' + current.date),
      ...lines,
      note('本頁修改'),
      node('b', 'sd-week-summary', labelDays(change.days) + ' → ' + full(change.rule)),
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
      if (preview) return review(result, change)
      if (action === 'compare' || action === 'verify') return conflict(result, change, action === 'verify')
      if (saving && !matches(result.slots, change)) return interrupted(change)
      state = result
      if (saving) changed()
      overview(saving ? '已儲存 ' + labelDays(change.days) + ' 的設定。原行程保留。' : '')
    } catch (e) {
      if (!pending()) return
      if ([403, 404].includes(e.status)) return denied()
      if ((saving || preview) && e.status === 409) {
        clearTimeout(timer)
        task = null
        return request('compare', change)
      }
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
    if (phase === 'review' || phase === 'discard') edit()
    else if (phase === 'edit') discard(false)
    else done()
    return true
  }
  request('read')
  return { stop, back }
}

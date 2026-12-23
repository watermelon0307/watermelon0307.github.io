// An authenticated room sheet. Only an explicit action in the review view
// can mutate a poll. A reconnect or realtime signal only reads a fresh view.
import {
  board,
  best,
  defaults,
  describe,
  draft,
  durations,
  localMinute,
  minute,
  phase,
  stillValid,
} from './link-plans.mjs'
import { appointmentPanel, proposalPanel } from './link-agenda-panel.mjs'

const labels = { open: '投票中', closed: '待敲定', confirmed: '已敲定', past: '時段已過', ended: '已結束' }
const sendLabel = {
  create: '發起投票',
  vote: '送出回覆',
  withdraw: '撤回投票',
  confirm: '敲定時間',
  cancel: '取消揪團',
}
const success = {
  create: '投票已建立，你也可以勾選能參加的時段。',
  vote: '已儲存你的回覆。',
  withdraw: '已撤回你的回覆。',
  confirm: '已敲定時間。',
  cancel: '已取消揪團。',
}
const privacy = '只顯示統計和自己的選擇。人數少時，仍可能猜出誰投了哪一票。'
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const own = (p) =>
  p.choices === null
    ? '尚未回覆'
    : p.choices.length
      ? '可參加 ' + p.choices.length + ' 個時段'
      : '這些時間都不行'
const stats = (p) => '已回覆 ' + p.responses + ' / ' + p.audience + ' 人'
const format = (p, i) => describe(p.starts[i], p.minutes)
const organizer = (p) => (p.mine ? '我發起的' : p.organizer + ' 發起')
const short = (ms) =>
  new Date(ms).toLocaleString('zh-TW', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || '裝置時區'

export function open({ W, L, sheet, el, room, name, valid, close, guest = () => null }) {
  const content = sheet.querySelector('.lk-sh-b'),
    heading = sheet.querySelector('h2')
  const disposers = []
  let latest,
    received,
    focusId,
    form,
    held,
    selection,
    review,
    failure,
    checking,
    writing = false,
    stopped = false
  let request,
    wakeTimer,
    loop,
    pending = false,
    lastRead = -Infinity
  const now = () => latest.now + Math.max(0, performance.now() - received)
  const plan = () => latest?.items.find((p) => p.id === focusId)
  const live = () => {
    if (stopped) return false
    if (!valid()) {
      close()
      return false
    }
    return true
  }
  const text = (t, cls = 'lk-fine') => el('p.' + cls, { text: t })
  const button = (id, label, run, cls = 'wk-btn-ghost', disabled = false) => {
    const node = el('button.' + cls, { 'data-plan': id, text: label, disabled: writing || disabled })
    node.addEventListener('click', () => {
      if (node.isConnected && live() && !writing && !node.disabled) run()
    })
    return node
  }
  const acts = (...buttons) => el('div.lk-acts' + (buttons.length === 1 ? '.one' : ''), null, buttons)
  const lead = (title, subtitle) => el('div.lk-plan-lead', null, [el('h3', { text: title }), text(subtitle)])
  const agenda = appointmentPanel({
    W,
    room,
    el,
    button,
    acts,
    lead,
    text,
    plan,
    latest: () => latest,
    guest,
    now,
    live,
    draw,
    wake,
    choose(slots) {
      selection = slots
      draw('已在這台裝置勾選 ' + slots.length + ' 個時段，尚未送出。')
    },
  })
  const proposal = proposalPanel({
    W, room, el, button, acts, lead, text, guest, form:()=>form, latest:()=>latest, now, live, draw, warn, wake,
  })
  const goList = () => {
    proposal.stop()
    agenda.stop()
    focusId = form = selection = review = null
    draw()
  }
  function detail(p) {
    focusId = p.id
    form = review = null
    selection = p.choices?.slice() ?? null
    draw()
  }
  function back() {
    if (stopped || failure) return false
    if (writing || checking || proposal.back() || agenda.back()) return true
    if (review) {
      review = null
      draw()
      return true
    }
    if (focusId || form) {
      goList()
      return true
    }
    return false
  }
  function browse() {
    const list = [
      lead(name, '群組時段投票 · ' + zone()),
      acts(
        button(
          'new',
          '發起揪團',
          () => {
            form = defaults(now())
            draw()
          },
          'wk-btn',
          latest.audience < 2,
        ),
        button('reload', '重新整理', () => refresh(true)),
      ),
    ]
    if (latest.audience < 2) list.push(text('需要另一位可接收邀請的真人群友才能發起。'))
    if (!latest.items.length) list.push(text('目前沒有揪團。選幾個時間，讓群友一起決定。', 'lk-plan-empty'))
    for (const p of latest.items) {
      const b = button('view-' + p.id, '', () => detail(p), 'lk-plan-card')
      b.append(
        el('span.lk-plan-meta', { text: labels[phase(p, now())] + ' · ' + organizer(p) }),
        el('strong', { text: p.title }),
        el('span', {
          text: p.chosen ? format(p, p.chosen - 1) : p.starts.length + ' 個時段，每次 ' + p.minutes + ' 分鐘',
        }),
        el('span.lk-plan-meta', { text: stats(p) + ' · ' + own(p) }),
      )
      list.push(b)
    }
    list.push(text('從群聊的「＋」或「群聊資訊」查看。動態更新只在這裡顯示，不會傳聊天訊息或呼叫 AI。'))
    return list
  }
  function edit() {
    const title = el('input.wk-input', {
      id: 'lk-plan-title',
      type: 'text',
      maxlength: 80,
      placeholder: '例如，週末一起畫畫',
      autocomplete: 'off',
    })
    title.value = form.title
    title.oninput = () => {
      form.title = title.value
    }
    const length = el(
      'select.wk-input',
      { id: 'lk-plan-length' },
      durations.map((n) => el('option', { text: n + ' 分鐘', value: n })),
    )
    length.value = String(form.minutes)
    length.onchange = () => {
      form.minutes = Number(length.value)
    }
    const fields = [
      el('label.lk-lab', { text: '活動名稱，最多 40 字', for: title.id }),
      title,
      el('label.lk-lab', { text: '每次活動長度', for: length.id }),
      length,
      text('以 ' + zone() + ' 填 2 至 6 個時段。請選 5 分鐘後到 90 天內，分鐘選 5 的倍數。'),
    ]
    form.starts.forEach((value, i) => {
      const label = '時段 ' + (i + 1),
        id = 'lk-plan-time-' + i
      const start = el('input.wk-input', { id, type: 'datetime-local', step: 300, autocomplete: 'off' })
      start.value = value
      start.onchange = start.oninput = () => {
        form.starts[i] = start.value
      }
      fields.push(
        el('div.lk-plan-line', null, [
          el('label.lk-lab', { text: label, for: id }),
          form.starts.length > 2 &&
            button(
              'remove-' + i,
              '移除' + label,
              () => {
                form.starts.splice(i, 1)
                draw('', true)
              },
              'lk-link',
            ),
        ]),
        start,
      )
    })
    if (form.starts.length < 6)
      fields.push(
        button(
          'more',
          '＋ 加一個時段',
          () => {
            const next = new Date(minute(form.starts.at(-1)))
            form.starts.push(Number.isFinite(+next) ? localMinute(next.setDate(next.getDate() + 1)) : '')
            draw('', true)
            document.getElementById('lk-plan-time-' + (form.starts.length - 1))?.focus()
          },
          'lk-link',
        ),
      )
    const invited = guest()
    fields.push(
      acts(button('suggest', '比對我的行程', proposal.start)),
      text('只向伺服器核對群組資格。比對使用這部裝置的餘溫行事曆，草稿和結果只有你看得到。'),
      ...(invited ? [
        acts(button('suggest-guest', '也比對我帶來的角色', () => proposal.start(invited))),
        text('只比對「' + invited.name + '」已開放的作息。需能查看行程，且角色隱私已開放手機。暫時借閱無法比對。'),
      ] : []),
      acts(
        button('back', '返回清單', goList),
        button(
          'preview',
          '核對揪團',
          () => {
            try {
              if (latest.audience < 2) return warn('需要另一位可接收邀請的真人群友才能發起。')
              if (!globalThis.crypto?.randomUUID) return warn('請使用支援安全連線的新版瀏覽器。')
              preview('create', {
                ...draft(form, now()),
                id: crypto.randomUUID(),
                audienceVersion: latest.audienceVersion,
              })
            } catch (e) {
              warn(e.code === 'PLAN_FORMAT' ? e.message : '請檢查活動和時段。')
            }
          },
          'wk-btn',
        ),
      ),
    )
    return fields
  }
  function preview(action, input) {
    if (!stillValid(action, input, latest, now())) return warn('狀態已改變，請重新整理後再核對。')
    review = { action, input }
    draw()
  }

  function meeting(p) {
    const stage = phase(p, now()),
      voting = stage === 'open',
      leaders = best(p, now())
    const line =
      stage === 'open'
        ? '投票至 ' + short(p.starts[0]) + ' 或發起人敲定時。'
        : stage === 'confirmed'
          ? '時間已定，活動結束前仍可撤回自己的票。'
          : stage === 'closed'
            ? '已截止。發起人仍可敲定還沒開始的時段。'
            : '所有時段都過了。'
    const fields = [
      lead(p.title, organizer(p) + ' · ' + p.minutes + ' 分鐘 · ' + labels[stage]),
      p.chosen && el('strong.lk-plan-confirmed', { text: format(p, p.chosen - 1) }),
      text(
        stats(p) + ' · ' + (p.choices === null ? '你還沒投票' : '你的選擇為「' + own(p) + '」') + '。' + line,
      ),
    ]
    if (stage === 'open' || stage === 'confirmed' || stage === 'closed') fields.push(agenda.buttons(p))
    const inputs = []
    const reply = button(
      'preview',
      p.choices === null ? '核對回覆' : '核對改票',
      () => preview('vote', { id: p.id, vote: p.vote, choices: selection }),
      'wk-btn',
    )
    function reflect() {
      for (const [i, input] of inputs) input.checked = i ? !!selection?.includes(i) : selection?.length === 0
      reply.disabled = writing || selection === null || same(selection, p.choices)
    }
    function choice(i, summary, meta) {
      const input = el('input', { type: 'checkbox', 'data-choice': i, disabled: writing })
      inputs.push([i, input])
      input.addEventListener('change', () => {
        if (!live() || !input.isConnected || writing) return
        if (!i) selection = input.checked ? [] : null
        else {
          const next = (selection || []).filter((j) => j !== i)
          if (input.checked) next.push(i)
          selection = next.length ? next.sort((a, b) => a - b) : null
        }
        reflect()
      })
      return el('label.lk-plan-choice', null, [
        input,
        el('span', null, [el('b', { text: summary }), meta && el('small', { text: meta })]),
      ])
    }
    if (voting) fields.push(text('勾選你可以的時間，可複選。'))
    p.starts.forEach((ms, i) => {
      const slot = i + 1
      const tag = p.chosen === slot ? ' · 已敲定' : !p.chosen && leaders.includes(slot) ? ' · 最多人有空' : ''
      const meta = p.counts[i] + ' 人可以' + tag + (p.choices?.includes(slot) ? ' · 我已投' : '')
      const when = format(p, i)
      if (voting) fields.push(choice(slot, when, meta))
      else
        fields.push(
          el('div.lk-plan-card', null, [el('b', { text: when }), el('span.lk-plan-meta', { text: meta })]),
        )
    })
    if (voting) {
      fields.push(choice(0, '這些時間都不行'), text(privacy), acts(reply))
      reflect()
    }
    if (p.choices !== null)
      fields.push(
        button('withdraw', '撤回我的投票', () => preview('withdraw', { id: p.id, vote: p.vote }), 'lk-link'),
      )
    if (p.mine && !p.chosen && leaders.length) {
      fields.push(el('h3', { text: '敲定一個時間' }), text('依可參加人數排序。敲定後就會停止投票。'))
      const slots = p.starts.map((_, i) => i).filter((i) => p.starts[i] > now() && p.counts[i] > 0)
      for (const i of slots.sort((a, b) => p.counts[b] - p.counts[a])) {
        fields.push(
          acts(
            button('pick-' + (i + 1), p.counts[i] + ' 人 · ' + format(p, i), () =>
              preview('confirm', { id: p.id, version: p.version, slot: i + 1 }),
            ),
          ),
        )
      }
    }
    const exit = button('back', '返回清單', goList)
    fields.push(
      p.canCancel
        ? acts(
            exit,
            button(
              'cancel',
              '取消揪團',
              () => preview('cancel', { id: p.id, version: p.version }),
              'lk-link',
            ),
          )
        : acts(exit),
    )
    return fields.filter(Boolean)
  }
  function verify() {
    const { action, input } = review,
      p = action === 'create' ? input : plan()
    const fields = [lead(p.title, name + ' · ' + p.minutes + ' 分鐘')]
    if (action === 'create') {
      for (const i of p.starts.keys()) fields.push(text(format(p, i), 'lk-plan-card'))
      fields.push(
        text(
          '目前有 ' +
            latest.audience +
            ' 位真人可以看見，包含你。後加入的成員看不到這場活動。第一個時段開始或敲定後即停止投票。',
        ),
      )
    } else if (action === 'vote') {
      if (!input.choices.length) fields.push(text('這些時間都不行。這也會算一份回覆。', 'lk-plan-card'))
      for (const slot of input.choices) fields.push(text(format(p, slot - 1), 'lk-plan-card'))
      if (p.choices !== null) fields.push(text('這次選擇會取代你上次的回覆。'))
    } else if (action === 'confirm') {
      fields.push(
        text(format(p, input.slot - 1), 'lk-plan-card'),
        text(
          stats(p) +
            '，其中 ' +
            p.counts[input.slot - 1] +
            ' 人可參加這個時段。敲定後所有人會看到結果，無法改期。',
        ),
      )
    } else if (action === 'withdraw') {
      fields.push(text('撤回後，統計會扣掉你的回覆。投票截止後就無法重投。已敲定的時間會保留。', 'lk-p'))
    } else {
      fields.push(text('這場活動會從所有人的揪團清單消失，投票也會清除。這項操作無法復原。', 'lk-p'))
    }
    if (['vote', 'create'].includes(action))
      fields.push(text('會儲存到餘溫雲端。' + privacy + '不會讀取個人行事曆或傳送聊天訊息。'))
    fields.push(
      acts(
        button('back', '返回', back),
        button(
          'submit',
          writing ? '處理中⋯' : sendLabel[action],
          submit,
          action === 'cancel' ? 'lk-danger' : 'wk-btn',
        ),
      ),
    )
    return fields
  }

  function warn(message) {
    const target = content.querySelector('[data-notice]')
    target.textContent = message
    target.classList.add('problem')
    content.scrollTop = 0
    target.focus({ preventScroll: true })
  }
  function draw(note = '', keep = false) {
    if (!live()) return
    const previous = document.activeElement,
      scroll = content.scrollTop
    const key = previous?.dataset?.plan,
      index = previous?.dataset?.choice
    let view = 'list',
      title = '揪團約時間',
      children
    if (failure) {
      title = '無法更新揪團'
      view = 'error'
      children = [
        el('p.lk-p', { role: 'alert', text: failure }),
        acts(button('retry', '重新讀取清單', () => refresh(true))),
      ]
    } else if (!latest || checking) {
      view = 'loading'
      children = [el('p.lk-p', { role: 'status', text: '正在讀取群組時段⋯' })]
    } else if (review) {
      title = '確認' + sendLabel[review.action]
      view = 'review'
      children = verify()
    } else if (agenda.active() && plan()) {
      view = 'agenda'
      title = agenda.title()
      children = agenda.view()
    } else if (form && proposal.active()) {
      title = proposal.together() ? '比對我和角色的行程' : '比對我的行程'
      view = proposal.busy() ? 'comparing' : 'alternatives'
      children = proposal.view()
    } else if (form) {
      title = '發起揪團'
      view = 'compose'
      children = edit()
    } else if (plan()) {
      title = '揪團詳情'
      view = 'detail'
      children = meeting(plan())
    } else children = browse()
    const banner = el('p.lk-plan-note', { 'data-notice': true, tabindex: '-1', role: 'status', text: note })
    heading.textContent = title
    content.dataset.plans = view
    content.setAttribute('aria-busy', String(writing || proposal.busy() || agenda.busy()))
    content.replaceChildren(banner, ...children)
    let focus
    if (keep) {
      content.scrollTop = scroll
      if (key) focus = content.querySelector('[data-plan="' + key + '"]')
      if (index) focus = content.querySelector('[data-choice="' + index + '"]')
      if (previous?.id) focus = document.getElementById(previous.id)
    } else content.scrollTop = 0
    if (!keep || !previous?.isConnected) (focus || heading).focus({ preventScroll: true })
  }

  function receive(value, action, input, manual) {
    const previous = latest,
      before = plan(),
      stage = before && phase(before, previous.now)
    latest = value
    received = performance.now()
    failure = null
    if (action !== 'list') {
      form = review = null
      focusId = action === 'cancel' ? null : input.id
      selection = plan()?.choices?.slice() ?? null
      return draw(success[action])
    }
    // A temporary list failure hides a draft while we cannot verify
    // the room. Only this same live sheet may restore it, never an
    // approval, selected suggestion or a previous submit payload.
    if (held) {
      form = held
      held = null
      review = checking = null
      return draw('已重新連線。保留原草稿，請重新核對時段和成員。')
    }
    const current = plan()
    const sameAgenda = agenda.compatible(current)
    if (!proposal.compatible()) return
    if (checking) {
      const message = checking
      checking = null
      selection = current?.choices?.slice() ?? null
      if (!current) focusId = null
      return draw(message)
    }
    if (focusId && (!current || current.ends <= now())) {
      focusId = review = selection = null
      return draw('活動已結束、取消或無法參加。')
    }
    if (current && before.vote !== current.vote) {
      if (agenda.active() && current.chosen) {
        selection = current.choices?.slice() ?? null
        return
      }
      agenda.stop()
      review = null
      selection = current.choices?.slice() ?? null
      return draw('你在其他裝置改過回覆，請重新核對。')
    }
    if (!sameAgenda) return draw('揪團或角色有變動，請重新比對。尚未送票。')
    if (review && !stillValid(review.action, review.input, value, now())) {
      review = null
      return draw('時間、成員或統計有變動，請重新核對。')
    }
    // Background reads should never replace an input the member is typing in.
    if (form || review) return
    if (current) {
      if (!same(current, before) || stage !== phase(current, now())) draw('', true)
    } else if (
      !previous ||
      manual ||
      value.audience !== previous.audience ||
      !same(previous.items, value.items) ||
      value.items.some((p) => phase(p, previous.now) !== phase(p, now()))
    )
      draw(manual ? '已更新清單。' : '', !!previous && !manual)
  }
  function reject(error, action) {
    proposal.stop()
    agenda.stop()
    const code = String(error?.code || '')
    if ((code === 'LINK_STALE' || code === 'LINK_GONE') && action !== 'list') {
      // Someone changed a vote or the room between preview and commit.
      // Re-read the board once. Never resubmit a rejected action.
      review = null
      checking = error.message
      refresh()
      return
    }
    checking = null
    if (
      (code === 'LINK_BAD' || code === 'LINK_LIMIT' || code === 'LINK_RATE' || code === 'LINK_SAFETY') &&
      action !== 'list'
    ) {
      review = null
      draw()
      warn(error.message)
      return
    }
    const denied = code === 'MISSING' || code === 'AUTH' || code.startsWith('LINK_')
    if (denied || action !== 'list') held = null
    else if (form) held = form
    failure =
      code === 'MISSING'
        ? '揪團服務尚未開通，請稍後再試。'
        : denied
          ? error.message
          : action === 'list'
            ? held ? '無法讀取揪團。請留在這個視窗重試，草稿會保留到關閉為止。' : '無法讀取揪團，請檢查網路。'
            : '無法確認是否已儲存。請先重新讀取清單並核對，避免重複送出。'
    latest = focusId = form = review = selection = null
    pending = false
    clearTimeout(wakeTimer)
    wakeTimer = null
    draw()
  }
  function abort() {
    const old = request
    request = null
    if (old) {
      clearTimeout(old.timer)
      old.controller.abort()
    }
  }
  async function load(action, input, manual = false) {
    if (!live() || writing) return
    abort()
    const current = (request = { controller: new AbortController() })
    writing = action !== 'list'
    lastRead = performance.now()
    if (writing || !latest || checking) {
      failure = null
      draw()
    } else if (manual) {
      const button = content.querySelector('[data-plan=reload]')
      if (button) {
        button.disabled = true
        button.textContent = '更新中⋯'
      }
    }
    // Include token refresh in the deadline. Ignore late responses even
    // from a provider that cannot yet cancel its own token request.
    function finish(fn) {
      if (request !== current || !live()) return
      request = null
      clearTimeout(current.timer)
      writing = false
      fn()
      if (pending) wake()
    }
    current.timer = setTimeout(
      () =>
        finish(() => {
          current.controller.abort()
          reject(null, action)
        }),
      18000,
    )
    try {
      const result = await L.rpc(
        'plans',
        { p_room: room, p_action: action, p_input: input },
        current.controller.signal,
      )
      if (request !== current || !live()) return
      const next = board(result, room)
      finish(() => receive(next, action, input, manual))
    } catch (error) {
      finish(() => reject(error, action))
    }
  }
  function refresh(manual = false) {
    if (request || !live()) return
    pending = false
    clearTimeout(wakeTimer)
    wakeTimer = null
    load('list', {}, manual)
  }
  function wake() {
    if (failure || !live()) return
    pending = true
    if (request || wakeTimer) return
    wakeTimer = setTimeout(
      () => {
        wakeTimer = null
        refresh()
      },
      Math.max(220, 2000 - (performance.now() - lastRead)),
    )
  }
  function submit() {
    if (!review || writing || !live()) return
    const { action, input } = review
    if (!stillValid(action, input, latest, now())) {
      review = null
      draw('時間或統計有變動，請重新核對。')
      wake()
      return
    }
    pending = false
    clearTimeout(wakeTimer)
    wakeTimer = null
    load(action, input)
  }
  function stop() {
    if (stopped) return
    stopped = true
    proposal.stop()
    agenda.stop()
    clearTimeout(wakeTimer)
    clearInterval(loop)
    abort()
    for (const off of disposers) off?.()
    latest = selection = review = form = held = focusId = checking = null
    content.replaceChildren()
  }
  const revoke = () => { proposal.revoke(); agenda.revoke() }
  queueMicrotask(() => {
    if (!live()) return
    const hide = () => {
      if (document.hidden) close()
    }
    window.addEventListener('pagehide', close)
    document.addEventListener('visibilitychange', hide)
    disposers.push(
      () => window.removeEventListener('pagehide', close),
      () => document.removeEventListener('visibilitychange', hide),
    )
    for (const listen of [
      () => W.onOwnerChange(close),
      () => W.listenHost?.('yw:phone-permission', revoke),
      () => W.listenHost?.('storage', event => {
        if (!event?.key || event.key.startsWith('warmth.link.guest.')) revoke()
      }),
      () =>
        W.onVisibility((visible) => {
          if (!visible) close()
        }),
      () =>
        L.listen((topic) => {
          if (topic !== 'typing' && topic !== 'activity') wake()
        }),
    ]) {
      const off = listen()
      if (stopped) {
        off?.()
        return
      }
      disposers.push(off)
    }
    loop = setInterval(() => {
      if (!failure) refresh()
    }, 15000)
    refresh()
  })
  return { stop, back, checkGuest() {
    if (!proposal.compatible()) return
    if (!agenda.compatible(plan())) draw('角色或分享權限有變動，請重新比對。尚未送票。')
  } }
}

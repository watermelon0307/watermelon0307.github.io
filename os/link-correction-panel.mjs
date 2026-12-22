// Reuse the rehearsal's inert labels. The selected answer is displayed in
// this sheet only. Never copy it to a draft, profile, quote or model request.
import { el, note, speakingAs, value, actions } from './link-practice-panel.mjs'

const problems = {
  not_ready: '此伺服器尚未開放更正功能。可以到角色卡編輯「群內人設與關係」。',
  consent_changed: '請選擇全員同意後、尚未清除的新回覆。成員變更後須重新同意。',
  role_changed: '這台裝置的角色或設定已變更。請從負責角色回覆的分頁重新開啟。',
  profile_changed: '登入狀態或使用中的身分已改變，請重新開啟。',
  profile_invalid: '無法核對原有設定，請到角色卡檢查「群內人設與關係」。',
  room_changed: '成員或提問者已變更，請重新開啟。',
  read_only: '目前無法寫入，請從可編輯的分頁開啟。',
  approval_ended: '這次核對已失效，請重新開啟。',
  save_failed: '無法確認寫入，請檢查裝置空間和角色卡的設定。',
  unchanged: '目前的設定沒有改變。',
  bad_input: '請檢查對象與輸入內容，移除特殊控制字元。',
}
const who = (p) => speakingAs(p)
const field = (tag, label, max, example) => {
  const node = el(tag, 'wk-input' + (tag === 'textarea' ? ' lk-area' : ''))
  node.autocomplete = 'off'
  node.setAttribute('aria-label', label)
  node.maxLength = max
  node.placeholder = example
  node.spellcheck = false
  return node
}
export function open({ W, sheet, source, valid, close, stale, line, name, peers, practice }) {
  const content = sheet.querySelector('.lk-sh-b'),
    title = sheet.querySelector('#lksh-t')
  content.classList.add('lk-practice', 'lk-correction')
  let active = true,
    task,
    deadline,
    session,
    view,
    review,
    step,
    undo
  const off = []
  const call = (body, signal) => W.api('/api/link/correction', { method: 'POST', body, signal })
  const drop = (ticket) => {
    if (ticket) call({ op: 'drop', ticket }).catch(() => {})
  }
  const button = (op, label, fn, primary = false) => {
    const b = el('button', primary ? 'wk-btn' : 'wk-btn-ghost', label)
    b.dataset.correction = op
    b.type = 'button'
    b.addEventListener('click', () => {
      // A pending action must keep its cancel button operable.
      if ((!task || op === 'close') && b.isConnected && !b.disabled && check()) fn()
    })
    return b
  }
  function draw(label, stage, ...nodes) {
    if (!active) return
    step = stage
    content.dataset.fix = stage
    title.textContent = label
    content.replaceChildren(...nodes)
    content.scrollTop = 0
    title.focus({ preventScroll: true })
  }
  const select = el('select', 'wk-input')
  select.setAttribute('aria-label', '更正哪位對象')
  const tie = field('input', '關係與稱呼', 80, '例如，同社團的學姊，叫對方小禾')
  const style = field('textarea', '群內口吻', 180, '例如，短句接話，分享觀星心得時多說一點')
  const noteFor = note('')
  const proceed = button(
    'review',
    '核對更正',
    () =>
      request({
        op: 'review',
        ticket: session,
        target: selected()?.key || '',
        tie: selected() ? tie.value.trim() : '',
        style: style.value.trim(),
      }),
    true,
  )
  const selected = () => view?.peers[Number(select.value)]
  const cancel = () => button('close', '取消', close)
  const edit = () => button('edit', '繼續修改', draft)
  const exit = () => button('done', '完成', close, true)
  function forget() {
    clearTimeout(deadline)
    drop(session)
    session = undefined
    undo = view = review = undefined
    select.replaceChildren()
    tie.value = style.value = ''
  }
  function stop() {
    if (!active) return
    active = false
    task?.abort()
    task = null
    forget()
    for (const fn of off.splice(0)) fn()
    content.replaceChildren()
  }
  function check() {
    if (!active) return false
    if (valid()) return true
    stale()
    return false
  }
  function back() {
    if (!active || step !== 'review' || !check()) return false
    draft()
    return true
  }
  function problem(message) {
    forget()
    const alert = el('p', 'lk-problem', message)
    alert.setAttribute('role', 'alert')
    draw('更正稱呼與口吻', 'problem', alert, actions(button('close', '關閉', close)))
  }
  function expires(done = false) {
    clearTimeout(deadline)
    deadline = setTimeout(() => {
      if (!active || task) return
      if (done) {
        forget()
        draw(
          '已儲存在這台裝置',
          'expired',
          note('快速復原已到期。仍可到角色卡修改群內設定。'),
          actions(exit()),
        )
      } else problem(problems.approval_ended)
    }, 120000)
  }
  function validate() {
    const p = selected()
    const enabled = !!p || select.value === '-2'
    proceed.disabled = !enabled || ((!p || p.tie === tie.value.trim()) && style.value.trim() === view.style)
    noteFor.textContent = p ? who(p) + (p.key === view.suggested ? '，這次點名的提問者。' : '。') : ''
    tie.disabled = !p
  }
  function draft(message = '') {
    review = null
    const warn = el('p', 'lk-problem', message)
    warn.setAttribute('role', 'alert')
    const clip = Array.from(line)
    draw(
      '更正稱呼與口吻',
      'draft',
      ...(message ? [warn] : []),
      value(name + ' · 原回覆', clip.slice(0, 120).join('') + (clip.length > 120 ? '…' : ''), 'spoken'),
      note(
        view.suggested ? '已選取這次點名的提問者，請確認對象。' : '無法確認提問者，請選擇對象或只改口吻。',
      ),
      el('b', 'lk-lab', '更正哪位對象'),
      select,
      noteFor,
      el('b', 'lk-lab', '關係與稱呼 · 只改這一位'),
      tie,
      el('b', 'lk-lab', '說話口吻 · 本群所有回覆'),
      style,
      note('只填群裡可以提到的內容。留白會清除該欄。更換對象會重新載入其稱呼。'),
      actions(cancel(), proceed),
    )
    validate()
  }
  function start(r) {
    if (
      r.name !== name ||
      !Array.isArray(r.peers) ||
      r.peers.length !== peers.length ||
      r.peers.some((p, i) => p.key !== peers[i].key || who(p) !== who(peers[i]))
    )
      return problem(problems.room_changed)
    view = r
    select.add(new Option('請選擇對象', '-1'))
    for (const [i, p] of r.peers.entries()) select.add(new Option(who(p), String(i)))
    select.add(new Option('只改本群口吻', '-2'))
    select.value = String(r.peers.findIndex((p) => p.key === r.suggested))
    const load = () => {
      tie.value = selected()?.tie || ''
      validate()
    }
    select.addEventListener('change', load)
    tie.addEventListener('input', validate)
    style.addEventListener('input', validate)
    style.value = r.style
    load()
    expires()
    draft()
  }
  function preview(r) {
    const p = selected()
    if (
      r.target !== (p?.key || '') ||
      r.tie !== (p ? tie.value.trim() : '') ||
      r.style !== style.value.trim() ||
      r.previous !== (p?.tie || '') ||
      r.oldStyle !== view.style
    )
      return problem(problems.role_changed)
    review = r
    const changes = []
    if (r.previous !== r.tie)
      changes.push(
        value('原本的關係與稱呼', r.previous),
        value('改成', r.tie || '清除稱呼，依角色原設定回覆', 'spoken'),
      )
    if (r.oldStyle !== r.style)
      changes.push(value('原本的群內口吻', r.oldStyle), value('改成', r.style || '清除本群口吻', 'spoken'))
    draw(
      '核對更正',
      'review',
      el('b', 'lk-lab', name + ' → ' + (p ? who(p) : '只改本群口吻')),
      ...changes,
      note('只影響這台裝置之後的本群回覆。原訊息、其他關係、私聊和離線代答都不改動。'),
      note('儲存不會發話或使用模型。兩分鐘內完成核對。'),
      actions(
        edit(),
        button(
          'save',
          '確認儲存',
          () => request({ op: 'save', ticket: session, proof: review.proof, confirm: true }),
          true,
        ),
      ),
    )
  }
  function saved(r) {
    if (!r.saved || !r.proof || !r.ticket) return problem(problems.save_failed)
    undo = r.proof
    expires(true)
    const p = selected()
    const preferred = p?.key || view.peers.find((p) => p.me).key
    const msg = el('p', 'lk-p', '下次由這台裝置回話時生效。群裡沒有送出新訊息。')
    msg.setAttribute('role', 'status')
    draw(
      '已儲存在這台裝置',
      'saved',
      msg,
      ...(p ? [value(name + ' → ' + who(p), review.tie || '未設定稱呼', 'spoken')] : []),
      ...(review.style !== review.oldStyle
        ? [value('本群口吻', review.style || '未設定口吻', 'spoken')]
        : []),
      note('離線代答仍沿用原設定。需要更新時，請到角色卡的「群內人設與關係」手動同步。'),
      actions(button('practice', '先試一句', () => practice(preferred))),
      note('試句須另行確認才會使用模型。離開此頁或超過兩分鐘後，快速復原會失效。'),
      actions(
        button('undo', '復原這次', () =>
          request({ op: 'undo', ticket: session, proof: undo, confirm: true }),
        ),
        exit(),
      ),
    )
  }
  async function request(body) {
    if (task || !check()) return
    const controller = (task = new AbortController())
    const write = body.op === 'undo' || body.op === 'save'
    const fallback = write
      ? '無法確認結果。請回到角色卡檢查設定，不會自動重試。'
      : '目前無法完成核對，請確認連線後重新開啟。'
    const msg = el('p', 'lk-p', write ? '正在重新核對授權與設定⋯' : '正在核對角色與群組⋯')
    msg.setAttribute('role', 'status')
    draw('更正稱呼與口吻', 'waiting', msg, actions(cancel()))
    const timer = setTimeout(() => {
      if (task !== controller) return
      controller.abort()
      task = null
      problem(fallback)
    }, 18000)
    try {
      const r = await call(body, controller.signal)
      if (task !== controller || !check()) {
        drop(r?.ticket)
        return
      }
      if (r.ticket) session = r.ticket
      if (body.op === 'open') start(r)
      else if (body.op === 'review') preview(r)
      else if (body.op === 'save') saved(r)
      else if (r.restored) {
        forget()
        draw(
          '已復原這次更正',
          'restored',
          el('p', 'lk-p', '已在這台裝置還原先前的稱呼和口吻。'),
          actions(exit()),
        )
      } else problem(fallback)
    } catch (e) {
      if (task !== controller || !check()) return
      if (body.op === 'review' && ['unchanged', 'bad_input'].includes(e?.message)) draft(problems[e.message])
      else problem(problems[e?.message] || fallback)
    } finally {
      clearTimeout(timer)
      if (task === controller) task = null
    }
  }
  function listen(where, event, fn) {
    where.addEventListener(event, fn)
    off.push(() => where.removeEventListener(event, fn))
  }
  listen(window, 'pagehide', close)
  listen(document, 'visibilitychange', () => {
    if (document.hidden) close()
  })
  listen(window.top.document, 'yw:guest-changed', (e) => {
    if (e.detail === source.character) stale()
  })
  queueMicrotask(() => {
    if (!active) return
    for (const subscribe of [
      () => W.onOwnerChange(stale),
      () =>
        W.onVisibility((visible) => {
          if (!visible) close()
        }),
    ]) {
      if (!active) return
      const detach = subscribe()
      if (active) off.push(detach)
      else detach()
    }
    if (active) request({ op: 'open', source })
  })
  return { check, back, stop }
}

// Inspect only the invitation owner's shared supplement. UI labels and
// local storage keys are deliberately distinct from cloud identity tags.
import { el, note, value, actions, speakingAs } from './link-practice-panel.mjs'

function ensure(valid) {
  if (!valid) throw new Error('profile_mismatch')
}
const record = (v) => v && typeof v === 'object' && !Array.isArray(v)
const clean = (v, n) => typeof v === 'string' && Array.from(v).length <= n
const tag = (p) => (p.bot ? 'g:' + p.owner + ':' + p.id : 'm:' + p.id)
// A legacy client could store a multiline relationship. Don't let an
// HTML text input drop line breaks when the owner brings it back.
const editable = (item) =>
  item.there &&
  item.there.trim() === item.there &&
  (item.key === null ? !/\r/u.test(item.there) : !/[\r\n]/u.test(item.there))
const sortBySeat = (scope, peers) => {
  ensure(scope?.key && scope.owner && scope.epoch && scope.room && Array.isArray(peers))
  const owners = peers.filter((p) => p.me)
  ensure(owners.length === 1 && owners[0].id === scope.owner && !owners[0].bot)
  const index = new Map(),
    keys = new Set()
  for (const p of peers) {
    ensure(p.key && p.joined && p.id && !keys.has(p.key) && !index.has(tag(p)))
    if (p.bot)
      ensure(
        p.owner &&
          p.owner !== scope.owner &&
          peers.some((h) => !h.bot && h.id === p.owner && h.joined === p.joined),
      )
    keys.add(p.key)
    index.set(tag(p), p)
  }
  return index
}
export function compare(scope, peers, local, reply) {
  const roster = sortBySeat(scope, peers)
  ensure(reply && ['room', 'owner', 'key', 'epoch'].every((k) => scope[k] === reply[k]))
  ensure(typeof reply.version === 'string' && reply.version.length > 0 && typeof reply.shared === 'boolean')
  ensure(reply.shared ? record(reply.profile) : reply.profile === null)
  const cloud = reply.profile ?? { style: '', ties: {} }
  for (const role of [local, cloud]) ensure(record(role) && clean(role.style, 180) && record(role.ties))
  ensure(Object.keys(cloud).every((k) => k === 'style' || k === 'ties'))
  ensure(!reply.shared || cloud.style || Object.keys(cloud.ties).length)
  for (const name of Object.keys(cloud.ties)) ensure(roster.has(name) && cloud.ties[name])
  for (const name of Object.keys(local.ties)) ensure(peers.some((p) => p.key === name))
  const rows = []
  function add(key, label, here, there) {
    if (!here && !there) return
    rows.push({ key, label, here, there, changed: here !== there })
  }
  add(null, '群內說話習慣', local.style, cloud.style)
  const payload = { style: local.style, ties: [] }
  for (const [name, p] of roster) {
    const here = Object.hasOwn(local.ties, p.key) ? local.ties[p.key] : ''
    const there = Object.hasOwn(cloud.ties, name) ? cloud.ties[name] : ''
    ensure(clean(here, 80) && clean(there, 80))
    add(p.key, speakingAs(p), here, there)
    if (here)
      payload.ties.push({
        member: p.bot ? p.owner : p.id,
        joined: p.joined,
        ...(p.bot ? { guest: p.id } : {}),
        tie: here,
      })
  }
  const changes = rows.filter((r) => r.changed)
  return {
    rows,
    changes,
    version: reply.version,
    shared: reply.shared,
    payload: payload.style || payload.ties.length ? payload : null,
  }
}

// Card replacement can reuse a reviewed server revision. The view has
// no copy-back action and never includes a client profile in the write.
export function retention(scope, peers, version, reply) {
  const view = compare(scope, peers, { style: '', ties: {} }, reply)
  ensure(version === view.version && view.shared && view.rows.length)
  return view.rows.map(({ label, there }) => ({ label, text: there }))
}

export function displayRetention(panel, scope, peers, version, reply) {
  const rows = retention(scope, peers, version, reply)
  const title = el('b', '', '這次一併保留')
  title.tabIndex = -1
  panel.replaceChildren(
    title,
    ...rows.map(({ label, text }) => value(label, text)),
    note('只沿用上面的雲端補充。本機草稿不變。若成員、授權或代答卡有變更，請重新核對。'),
  )
  title.focus({ preventScroll: true })
  title.scrollIntoView({ block: 'start' })
}

// Selected fields return to a draft. This never deletes a local field,
// changes the WPM preference, writes storage, or sends anything.
export function take(local, chosen) {
  const draft = { style: local.style, ties: { ...local.ties }, wpm: local.wpm }
  for (const row of chosen) {
    ensure(row.changed && editable(row) && clean(row.there, row.key === null ? 180 : 80))
    if (row.key === null) draft.style = row.there
    else draft.ties[row.key] = row.there
  }
  return draft
}

export function open({
  sheet,
  field,
  peers,
  scope,
  local,
  valid,
  rpc,
  backToForm,
  adopt,
  reflect,
  complete,
  stale,
  clearOnly = false,
}) {
  const editor = sheet.querySelector('.lk-sh-b'),
    heading = sheet.querySelector('#lksh-t')
  const title = heading.textContent,
    scroll = editor.scrollTop
  const panel = el('section', 'lk-sh-b lk-practice lk-profile-review')
  editor.hidden = true
  sheet.append(panel)
  let active = true,
    job = null,
    view = null,
    phase = ''
  const off = []
  function stop() {
    if (!active) return
    active = false
    job?.abort()
    job = view = null
    for (const release of off.splice(0)) release()
    panel.replaceChildren()
    panel.remove()
    editor.hidden = false
    editor.scrollTop = scroll
    heading.textContent = title
  }
  function check() {
    if (!active) return false
    if (valid()) return true
    stop()
    stale()
    return false
  }
  function leave() {
    if (!active) return
    stop()
    backToForm()
    if (field.isConnected) field.focus({ preventScroll: true })
  }
  function back() {
    if (!active) return false
    if ((phase === 'take' || phase === 'review') && check()) showComparison()
    else leave()
    return true
  }
  const problem = (text) => el('p', 'lk-problem', text)
  function show(name, step, ...items) {
    if (!check()) return
    phase = step
    panel.dataset.stage = step
    heading.textContent = name
    panel.replaceChildren(...items.filter(Boolean))
    panel.scrollTop = 0
    heading.focus({ preventScroll: true })
  }
  function button(key, label, fn, primary = false) {
    const b = el('button', primary ? 'wk-btn' : 'wk-btn-ghost', label)
    b.type = 'button'
    b.dataset.profile = key
    b.addEventListener('click', () => {
      if (panel.contains(b) && !b.disabled && check()) fn()
    })
    return b
  }
  const quit = (label = '返回編輯') => button('back', label, back)
  function row(item) {
    const block = el('div', 'lk-profile-row')
    block.append(el('b', '', item.label), value('代答使用中', item.there || '未設定'))
    if (item.changed) block.append(value('本頁草稿', item.here || '未設定'))
    return block
  }
  function showComparison(reason = '') {
    const { shared, changes, rows, payload } = view
    const same = rows.filter((r) => !r.changed),
      incoming = changes.filter(editable)
    const kept = el('details', 'lk-profile-same')
    kept.append(el('summary', '', same.length + ' 處相同，查看內容'), ...same.map(row))
    show(
      '核對代答設定',
      'compare',
      reason && problem(reason),
      note('只核對你為這個群分享的說話習慣與稱呼。沒有讀取私聊或其他人的設定。回覆速度只留在本機。'),
      el(
        'p',
        'lk-p',
        shared
          ? changes.length
            ? '有 ' + changes.length + ' 處不同'
            : '本頁和代答設定相同'
          : '代答尚未使用群內補充。',
      ),
      changes.some((r) => r.there && !editable(r)) &&
        note('含特殊換行或頭尾空白的舊欄位僅供核對，無法直接帶入。'),
      ...changes.map(row),
      same.length ? kept : null,
      incoming.length ? actions(button('take', '選擇帶回本頁的內容', selectFields)) : null,
      payload && changes.length ? actions(button('review', '核對要同步的內容', review, true)) : null,
      shared ? actions(button('clear', '清除代答用的群內補充', withdraw)) : null,
      actions(quit()),
    )
  }
  function selectFields() {
    const selected = new Set()
    const apply = button('apply', '帶回編輯', () => fetchProfile('take', Array.from(selected)), true)
    apply.disabled = true
    const rows = view.changes.filter(editable).map((item) => {
      const block = el('label', 'lk-profile-pick')
      const choice = el('input')
      choice.type = 'checkbox'
      choice.setAttribute('aria-label', '帶入 ' + item.label)
      choice.addEventListener('change', () => {
        if (choice.checked) selected.add(item)
        else selected.delete(item)
        apply.disabled = !selected.size
        apply.textContent = selected.size ? '帶入 ' + selected.size + ' 項' : '帶回編輯'
      })
      block.append(choice, row(item))
      return block
    })
    show(
      '選擇代答內容',
      'take',
      note('只會替換你勾選的欄位。返回編輯後按「儲存」，才會寫入這台裝置。代答內容不會變更。'),
      ...rows,
      actions(quit('返回比較'), apply),
    )
  }
  function review() {
    const removals = view.changes.filter((r) => !r.here)
    show(
      '確認同步到代答',
      'review',
      note(
        '確認後，以下內容會存入這個群的代答卡，供官方模型使用，並儲存在這台裝置。個別欄位可能出現在公開回覆。',
      ),
      ...view.rows.filter((r) => r.here).map((r) => value(r.label, r.here)),
      removals.length && problem('以下 ' + removals.length + ' 項會從代答移除。'),
      ...removals.map((r) => value(r.label, r.there)),
      note('不會上傳私聊紀錄或改動角色人設。若內容有變，代答尚未送出的舊稿會失效。'),
      actions(
        quit('返回比較'),
        button('save', '確認同步', () => fetchProfile('share'), true),
      ),
    )
  }
  function withdraw() {
    if (!view.shared) return showComparison()
    show(
      '清除代答補充',
      'withdraw',
      note('會從這個群的代答卡清除下列內容。保留本機設定，離線代答仍然開啟。'),
      ...view.rows.filter((r) => r.there).map((r) => value(r.label, r.there)),
      actions(
        button('cancel', '取消', () => (clearOnly ? leave() : showComparison())),
        button('remove', '確認清除', () => fetchProfile('clear'), true),
      ),
    )
  }
  function uncertain(op) {
    show(
      '尚未確認結果',
      'interrupted',
      problem('連線中斷，這次操作可能已完成。請先查詢代答卡，不會自動再送一次。'),
      note('本機設定尚未改動。草稿只留在本頁。'),
      actions(
        quit(),
        button('verify', '查詢結果', () => fetchProfile('verify', op), true),
      ),
    )
  }
  async function fetchProfile(op = 'read', option) {
    if (job || !check()) return
    const writing = op === 'share' || op === 'clear'
    const controller = (job = new AbortController())
    const timer = setTimeout(() => controller.abort(), 25000)
    const current = () => job === controller && check()
    const again = (why) => {
      clearTimeout(timer)
      job = null
      return fetchProfile('read', why)
    }
    const operation = writing ? op : 'read'
    show(
      writing ? '正在送出' : '核對代答卡',
      writing ? 'sending' : 'reading',
      note(writing ? '請稍候。關閉畫面無法撤回已送出的操作。' : '只核對這張代答卡，不傳送本頁草稿。'),
      !writing && actions(quit('取消核對')),
    )
    try {
      const response = await rpc(
        {
          p_room: scope.room,
          p_key: scope.key,
          p_owner: scope.owner,
          p_epoch: scope.epoch,
          p_op: operation,
          ...(writing ? { p_expected: view.version } : {}),
          ...(op === 'share' ? { p_profile: view.payload } : {}),
        },
        controller.signal,
      )
      if (!current()) return
      const fresh = compare(scope, peers, local, response)
      reflect(fresh.shared)
      if (op === 'take') {
        if (view.version !== fresh.version) {
          view = fresh
          return showComparison('代答卡剛剛更新，沒有帶入。請核對後再選一次。')
        }
        const draft = take(local, option)
        leave()
        adopt(draft)
        return
      }
      view = fresh
      if (writing) {
        if (op === 'clear' ? fresh.shared : !fresh.shared || fresh.changes.length) return uncertain(op)
        stop()
        backToForm()
        complete(op)
        return
      }
      if (op === 'verify') {
        const matches = option === 'clear' ? !fresh.shared : fresh.shared && !fresh.changes.length
        return showComparison(
          matches
            ? '代答卡已是這份內容，沒有重送。本機如需更新，請返回編輯後儲存。'
            : '代答卡目前內容不同。請核對後再決定是否修改。',
        )
      }
      if (clearOnly && !option && fresh.shared) return withdraw()
      showComparison(option || '')
    } catch (e) {
      if (!current()) return
      if (writing && e.code === 'LINK_CARD_STALE')
        return again('另一頁已更新代答卡，本次未寫入。請核對最新版。')
      if (
        [
          'AUTH',
          'LINK_AUTH',
          'LINK_NO_PROFILE',
          'LINK_CARD_OWNER',
          'LINK_BLOCKED',
          'LINK_GONE',
          'LINK_FORBIDDEN',
        ].includes(e.code)
      ) {
        stop()
        return stale()
      }
      if (op === 'verify') return uncertain(option)
      if (
        writing &&
        !['MISSING', 'LINK_BAD', 'LINK_TOO_BIG', 'LINK_CARD_INPUT', 'LINK_SAFETY', 'LINK_LIMIT'].includes(
          e.code,
        )
      )
        return uncertain(op)
      show(
        '未能核對',
        'failed',
        problem(
          e.code === 'MISSING'
            ? '伺服器尚未提供版本核對，請先用本機設定。'
            : e.message === 'profile_mismatch'
              ? '本頁成員與代答卡不一致。請重新開啟群組。'
              : writing
                ? '這次變更沒有儲存。請確認內容、長度和使用頻率。'
                : '目前讀不到代答卡，請確認連線後重試。',
        ),
        writing
          ? actions(quit())
          : actions(
              quit(),
              button('retry', '重新核對', () => fetchProfile(), true),
            ),
      )
    } finally {
      clearTimeout(timer)
      if (job === controller) job = null
    }
  }
  for (const [object, name] of [
    [window, 'storage'],
    [window.top.document, 'yw:guest-changed'],
    [document, 'visibilitychange'],
  ]) {
    object.addEventListener(name, check)
    off.push(() => object.removeEventListener(name, check))
  }
  fetchProfile()
  return { stop, back, check }
}

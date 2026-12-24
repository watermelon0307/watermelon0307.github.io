// Group rehearsal lives in the current editor only. Nothing is sent to a room.
// All text, including model output, stays inert even in themes that support markup.
import { nameDraft } from './link-practice.mjs'
const el = (tag, cls = '', text) => {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text != null) node.textContent = text
  return node
}
const note = (text) => el('p', 'lk-fine', text)
const speakingAs = (p) =>
  p.label + (p.me ? ' · 我（邀請人）' : p.bot ? ' · ' + p.by + ' 帶來的 AI' : p.host ? ' · 群主' : ' · 成員')
function value(label, content, cls = '') {
  const block = el('div', 'lk-sample ' + cls)
  block.append(el('b', '', label), el('p', '', content || '未填寫'))
  return block
}
function actions(...buttons) {
  const row = el('div', 'lk-acts' + (buttons.length === 1 ? ' one' : ''))
  row.append(...buttons)
  return row
}
export { el, note, speakingAs, value, actions }
function button(action, title, run, cls = 'wk-btn-ghost') {
  const b = el('button', cls, title)
  b.type = 'button'
  b.dataset.trial = action
  b.addEventListener('click', () => {
    if (b.isConnected && !b.disabled) run()
  })
  return b
}
const problems = {
  comparison_ended: '比較已逾時，或設定和成員已變更。請重新試一句。',
  bad_input: '請檢查試句、稱呼和說話習慣，有些字元無法使用。',
  model_off: '目前沒有可用的群聊模型。請到模型設定檢查服務，再確認角色指定的模型。',
  model_changed: '模型設定已改變。請重新核對。',
  model_busy: '上一次試句還在處理，請稍後再試。',
  approval_ended: '核對內容已變更或已超過兩分鐘。請重新核對。',
  model_limit: '十分鐘內最多試十二次，請稍後再試。',
  model_timeout: '等候模型逾時，已停止試句。',
  model_empty: '模型沒有傳回可用的文字。',
  model_failed: '模型未能回覆，請檢查連線、額度與模型設定。',
  filtered: '這次回覆不符合群聊規則，已隱藏。可以換一句或調整稱呼。',
  stopped: '已停止試句。',
}
const lost = /^(consent_changed|profile_changed|role_changed|room_changed)$/
const afterSend = '已送出的請求可能計費，不會自動重試。'

// These selections stay in the editor. No query text, keyword list or
// extra instruction goes into an approval, model request or saved profile.
export function keptDetails(original, next, raw) {
  const parts = [...new Set(raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean))]
  if (parts.length > 4 || raw.length > 240) return { error: '最多四行，合計 240 個字元。' }
  if (parts.some(s => !/[\p{L}\p{N}\p{S}]/u.test(s) || /\p{Cs}/u.test(s)))
    return { error: '每行請填入要保留的字詞或符號。' }
  if (parts.some(s => !original.includes(s))) return { error: '請逐字填入第一版裡的原文。' }
  const missing = parts.filter(s => !next.includes(s))
  return missing.length ? { error: '第二版還缺少「' + missing.join('」、「') + '」。' } : { parts }
}

export function open({ W, sheet, field, valid, owner, peers, characterId, payload, close, stale, preferred, names, shortBio }) {
  const editor = sheet.querySelector('.lk-sh-b'),
    heading = sheet.querySelector('#lksh-t')
  const oldTitle = heading.textContent,
    scrollTop = editor.scrollTop
  const panel = el('section', 'lk-sh-b lk-practice')
  editor.hidden = true
  sheet.append(panel)
  let active = true,
    task = null,
    review = null,
    reference = null,
    pair = null,
    timer,
    expiry,
    snapshot
  const off = []
  const send = (body, signal) => W.api('/api/link/practice', { method: 'POST', body, signal })
  const revoke = (id) => {
    if (id) send({ op: 'discard', ticket: id }).catch(() => {})
  }
  function reset() {
    clearTimeout(timer)
    clearTimeout(expiry)
    task?.abort()
    task = null
    revoke(review?.ticket)
    if (reference?.id) send({ op: 'forget', id: reference.id }).catch(() => {})
    reference = pair = null
    review = null
    snapshot = null
  }
  function show(title, step, ...nodes) {
    if (!active) return
    panel.dataset.step = step
    heading.textContent = title
    panel.replaceChildren(...nodes)
    panel.scrollTop = 0
    heading.focus({ preventScroll: true })
  }
  function stop() {
    if (!active) return
    active = false
    reset()
    for (const detach of off.splice(0)) detach()
    line.value = ''
    panel.replaceChildren()
    panel.remove()
    editor.hidden = false
    editor.scrollTop = scrollTop
    heading.textContent = oldTitle
  }
  function back() {
    if (!active) return false
    stop()
    close()
    if (field.isConnected) field.focus({ preventScroll: true })
    return true
  }
  function check() {
    if (!active) return false
    if (valid()) return true
    stale()
    return false
  }
  const whom = el('select', 'wk-input')
  whom.setAttribute('aria-label', '誰說這句話')
  for (const [index, p] of peers.entries()) {
    const opt = el('option', '', speakingAs(p))
    opt.value = String(index)
    opt.selected = p.key === (preferred || owner.key)
    whom.append(opt)
  }
  const line = el('textarea', 'wk-input lk-area')
  line.setAttribute('aria-label', '試句')
  line.placeholder = '例如，阿澄，你平常怎麼叫我？'
  line.rows = 3
  line.maxLength = 240
  line.autocomplete = 'off'
  line.spellcheck = false
  const include = el('input')
  include.type = 'checkbox'
  const book = el('label', 'lk-book')
  book.append(include, el('span', '', '帶入本群世界書'))
  const count = el('p', 'lk-fine lk-length')
  const prev = () => button('back', '回到人設', back)
  const target = () => peers[Number(whom.value)]
  const draft = () => ({
    ...payload(target(), line.value, include.checked),
    ...(pair ? { against: pair.id } : {}),
    ...(pair?.version ? { variant: 'brief', brief: pair.version } : {}),
  })
  const unchanged = () => snapshot && JSON.stringify(snapshot) === JSON.stringify(draft())
  const again = button('review', '核對內容', () => start(false), 'wk-btn')
  // Examples fill an empty input only. They do not read any profile or
  // send a request. Keep a typed draft intact across speaker changes.
  const sample = (action, title, question) =>
    button(action, title, () => {
      if (line.value || target()?.bot) return
      line.value = question
      validate()
      line.focus({ preventScroll: true })
    })
  const examples = actions(
    sample('relation', '問關係', '我們是什麼關係？'),
    sample('nickname', '問稱呼', '你平常怎麼叫我？'),
  )
  const validate = () => {
    examples.hidden = !!line.value || !!target()?.bot
    examples.style.display = examples.hidden ? 'none' : ''
    for (const b of examples.children) b.disabled = examples.hidden
    count.textContent = line.value.length + ' / 240'
    again.disabled = !line.value.trim() || line.value.length > 240
  }
  line.addEventListener('input', validate)
  whom.addEventListener('change', validate)
  function form(message = '') {
    reset()
    validate()
    const warning = el('p', 'lk-problem', message)
    warning.setAttribute('role', 'alert')
    show(
      '先試一句',
      'draft',
      ...(message ? [warning] : []),
      el('p', 'lk-p', '用剛才填的設定，看看角色會怎麼回。只有你能看到結果，不會發到群裡或儲存設定。'),
      el('b', 'lk-lab', '誰說這句話'),
      whom,
      el('b', 'lk-lab', '試句'),
      line,
      count,
      examples,
      book,
      note('可用上面的問題或自寫一句，請避免填入私人資料。不讀群聊紀錄。核對時會確認成員與授權，確認送出後才會使用模型。'),
      actions(prev(), again),
    )
  }
  // Keep the roster inside this sheet. Moving to the rehearsal form
  // carries one seat and an editable question, never the rest of the list.
  function displayNames(rows, issuesOnly = false) {
    const hint = r => r.status === 'unclear' || r.self || r.same.length || r.longer.length || r.display.length
    const flagged = rows.filter(hint).length
    const pending = rows.filter(r => r.status === 'blank').length
    const matched = rows.filter(r => r.status === 'read').length
    function list(indices) {
      return indices.slice(0,2).map(i => peers[i].label).join('、') +
        (indices.length > 2 ? ' 等 ' + indices.length + ' 位' : '')
    }
    const cards = []
    for (const [index, r] of rows.entries()) {
      if (issuesOnly && !hint(r)) continue
      const person = peers[index]
      const label = r.status === 'read' ? '稱呼「' + r.nickname + '」' :
        r.status === 'unclear' ? '沒有辨認出單一稱呼' : '未填關係與稱呼'
      const card = value(speakingAs(person), label)
      card.dataset.nameRow = String(index)
      const reasons = [
        r.self && '和角色本名相同',
        r.same.length && '稱呼相同 · ' + list(r.same),
        r.longer.length && '一個稱呼包含另一個 · ' + list(r.longer),
        r.display.length && '和其他人的顯示名稱相同 · ' + list(r.display),
        r.status === 'unclear' && '要指定稱呼，可以加上「，叫『阿文』」。只記關係也可以。',
      ].filter(Boolean)
      for (const reason of reasons) card.append(note(reason))
      const edit = button('editName', '修改這一位', () => {
        if (check() && back()) names.edit(person)
      })
      const ask = button('askName', '帶入試句', () => {
        if (!check() || person.bot || !r.nickname) return
        whom.value = String(index)
        line.value = '你平常怎麼叫我？'
        form()
      })
      card.append(actions(edit, ...(!person.bot && r.nickname ? [ask] : [])))
      cards.push(card)
    }
    const select = button('filterNames', issuesOnly ? '顯示全部' : '只看提醒', () => {
      if (check()) displayNames(rows, !issuesOnly)
    })
    select.setAttribute('aria-pressed', String(issuesOnly))
    show('核對稱呼', 'names',
      el('p', 'lk-p', '共 ' + rows.length + ' 位 · 已辨認 ' + matched + ' 位 · 留白 ' + pending + ' 位 · 提醒 ' + flagged + ' 位'),
      note('按本頁草稿核對，沒有儲存或發言。名字相近也可以保留。「帶入試句」會先開啟可修改的問題。'),
      actions(prev(), ...(flagged ? [select] : [])),
      ...cards,
      ...(cards.length > 3 ? [actions(prev())] : []))
  }
  async function inspectNames() {
    if (!check() || task) return
    const ctrl = task = new AbortController()
    const progress = note('正在核對目前的成員與授權⋯')
    progress.setAttribute('role', 'status')
    show('核對稱呼', 'namesLoading', progress, actions(button('stopNames', '停止並返回', back)))
    const deadline = setTimeout(() => ctrl.abort(), 16000)
    try {
      const draft = nameDraft(names.scope, peers, names.ties)
      const result = await send({ op:'names', draft },ctrl.signal)
      if (task !== ctrl || !check()) return
      if (ctrl.signal.aborted || !Array.isArray(result?.rows) || result.rows.length !== peers.length)
        throw Error('unavailable')
      displayNames(result.rows)
    } catch (error) {
      if (task !== ctrl || !check()) return
      if (lost.test(error?.message)) return stale()
      const warning = el('p', 'lk-problem', error?.message === 'bad_input' ?
        '有欄位無法核對，請檢查稱呼的長度與字元。' : '無法核對。請檢查連線後重試，草稿仍在。')
      warning.setAttribute('role','alert')
      show('核對稱呼', 'namesError', warning, actions(prev(),button('retryNames','再試一次',inspectNames)))
    } finally {
      clearTimeout(deadline)
      if (task === ctrl) task = null
    }
  }

  function confirm(r) {
    const where = r.mode === 'own' ? '自訂服務' : '餘溫模型'
    const rows = [
      value(
        '模型',
        (r.provider && r.provider !== where ? where + ' · ' + r.provider : where) + ' / ' + r.model,
      ),
      value('試句 · ' + speakingAs(target()), r.line, 'spoken'),
      value('角色 · ' + r.self, r.persona),
      ...(r.tone ? [value('說話傾向', r.tone)] : []),
      ...(r.style ? [value('群內說話習慣', r.style)] : []),
      ...(r.focus ? [value('這次核對', r.focus === 'bond' ? '你們是' + r.relation + '。' :
        r.focus === 'name' ? '對方的稱呼' : '誰邀請角色進群', 'focus')] : []),
      ...(r.focus && r.who !== 'me'
        ? [note('邀請人為「' + r.owner + '」。這句不帶入邀請人另填的關係和稱呼。')]
        : [value('邀請人 · ' + r.owner + (r.ownerHost ? '（群主）' : ''), r.mine)]),
      ...(r.who !== 'me' && r.focus !== 'bond' ? [value('這位發言者 · ' + r.target, r.tie || '初識')] : []),
      ...(r.nickname ? [value('辨識到的稱呼', r.nickname)] : []),
      ...(r.bookTotal !== undefined
        ? [note('命中 ' + r.matchedTopics + ' 組話題，這句帶入 ' + Array.from(r.book).length + ' / ' + r.bookTotal + ' 字。')]
        : []),
      ...(r.book
        ? [value('本群世界書', r.book)]
        : [note(!include.checked ? '不帶入世界書。' : r.bookTotal ? '沒有共同背景或符合這句的話題。' : '本群沒有世界書內容。')]),
    ]
    const cost = r.mode === 'own' ? '依自訂服務的費率計費。' : '使用你的聊天額度，依帳號設定可能扣虹幣。'
    show(
      pair?.version ? '核對第二版短人設' : pair ? '核對第二次試句' : '核對試句',
      'review',
      el('p', 'lk-p', '以下內容會交給模型。只用這句話和列出的設定，不帶入私聊、其他群或群內歷史訊息。'),
      ...(pair ? [note(pair.version
        ? '同一人、同一句。只帶入第二版短人設，不帶入第一版和前一次回答。確認後會再使用一次模型。'
        : '第二次只使用這位的設定與核對資料，不帶入第一次回覆。確認會另外使用一次模型。')] : []),
      ...rows,
      note(cost + (pair ? '請在比較期限內確認。' : '請在兩分鐘內確認。') + '一次只試一句，送出後即使停止也可能計費。'),
      actions(
        button('edit', '返回修改', () => pair?.version ? editVersion() : form()),
        button('ask', '確認試一句', () => start(true), 'wk-btn'),
      ),
    )
    expiry = setTimeout(
      () => {
        if (review === r) form(problems.approval_ended)
      },
      Math.max(0, Math.min(120000, r.until - Date.now(), (reference?.until ?? Infinity) - Date.now())),
    )
  }
  const timing = (res) => {
    const ms = res.modelMs
    const size = Array.from(res.line.trim()).length
    if (!size || !Number.isSafeInteger(ms) || ms < 1) return '模型用時不足以換算速度'
    const time = ms < 1000 ? ms + ' 毫秒' : (ms / 1000).toFixed(2) + ' 秒'
    return '模型用時 ' + time + ' · ' + (size * 12000 / ms).toFixed(1) + ' WPM'
  }
  const relation = (r) => r.relation ? '關係「' + r.relation + '」' :
    r.nickname ? '稱呼「' + r.nickname + '」' : ''
  const finish = () => actions(prev(), button('another', '換人或改句', () => {
    include.checked = false
    form()
  }, 'wk-btn'))
  // Hold both versions only in this open editor. Drafting or adopting
  // text never calls a model, sends a message or saves either profile.
  function editVersion() {
    if (!check() || !pair || !reference || task) return
    if (Date.now() >= reference.until) return form(problems.comparison_ended)
    clearTimeout(expiry)
    revoke(review?.ticket)
    review = snapshot = null
    const field = el('textarea', 'wk-input lk-area')
    field.setAttribute('aria-label', '第二版短人設')
    field.maxLength = 240
    field.rows = 4
    field.autocomplete = 'off'
    field.spellcheck = false
    field.dir = 'auto'
    field.value = pair.version
    const details = el('details')
    const summary = el('summary')
    summary.style.cssText = 'cursor:pointer;min-height:44px;padding:12px 2px;font-size:14px'
    const keep = el('textarea', 'wk-input lk-area')
    keep.setAttribute('aria-label', '要保留的原文')
    keep.placeholder = '每行填入一段第一版的原文'
    keep.rows = 2
    keep.maxLength = 240
    keep.autocomplete = 'off'
    keep.spellcheck = false
    keep.dir = 'auto'
    keep.value = (pair.kept || []).join('\n')
    details.open = !!keep.value
    details.append(summary, note('每行一段，最多四行。兩版都要包含原文。只在本頁比字，不會要求模型照念。'), keep)
    const hint = note('')
    hint.setAttribute('role', 'status')
    const status = () => keptDetails(pair.original, field.value, keep.value)
    const next = button('versionReview', '核對第二版', () => {
      if (!check() || !pair || task || !shortBio.valid(field.value)) return
      const version = field.value.trim()
      const result = status()
      if (version === pair.original || result.error) return
      pair.kept = result.parts
      pair.version = version
      start(false)
    }, 'wk-btn')
    const update = () => {
      const same = field.value.trim() === pair.original
      const ok = shortBio.valid(field.value)
      const { parts, error } = status()
      next.disabled = !ok || same || !!error
      summary.textContent = !keep.value.trim() ? '核對要保留的原文（選填）'
        : error ? '核對要保留的原文 · 待修正' : '已保留 ' + parts.length + ' 段原文'
      hint.textContent = field.value.length + ' / 240 · ' + (!ok
        ? '請填入可用的短人設。' : error || (same ? '改動一處就能比較。' : '核對不會使用模型。'))
    }
    field.addEventListener('input', update)
    keep.addEventListener('input', update)
    update()
    show('試另一版短人設', 'version',
      value(pair.speaker, pair.question),
      value('第一版', pair.original),
      el('b', 'lk-lab', '第二版短人設'), field, details, hint,
      note('只改短人設。關係、語氣設定、模型和世界書選項都要維持相同。原本的草稿會保留。'),
      actions(prev(), next))
    expiry = setTimeout(() => form(problems.comparison_ended), Math.max(0, reference.until - Date.now()))
  }
  function versionResults(r, res, explain) {
    const { original, version, speaker, question, line: firstLine, timing: firstTime, source } = pair
    if (r.persona !== version || version === original || speaker !== speakingAs(target()))
      return form(problems.comparison_ended)
    const card = (title, bio, text, time) => {
      const node = value(title + ' · ' + bio.length + ' 字元', text, 'spoken')
      node.append(note(time), note(bio))
      for (const detail of pair.kept || [])
        node.append(note((text.includes(detail) ? '有提到' : '未逐字提到') + '「' + detail + '」'))
      return node
    }
    const apply = button('adoptVersion', '帶第二版回草稿', () => {
      if (!check() || task) return
      if (JSON.stringify(payload(target(), line.value, include.checked)) !== source)
        return form('原本的草稿已經變更，請回到人設重新核對。')
      if (back() && !shortBio.adopt(original, version)) stale()
    }, 'wk-btn')
    show('兩版短人設的回覆', 'versions',
      value(speaker, question),
      card('第一版', original, firstLine, firstTime),
      card('第二版', version, res.line, timing(res)),
      ...(pair.kept?.length ? [note('只檢查回答中有沒有這段原文。請再讀一次，確認意思和人設一致。')] : []),
      explain,
      note('兩次各試一句，等待時間也受當下服務負載影響。帶回草稿不會自動儲存或更新代答卡。'),
      actions(prev(), apply))
    pair = reference = null
  }
  // This is never a second model call by itself. The next review gets an
  // opaque handle and the other seat's own draft, not the previous result.
  function compareWith(r, res) {
    const selected = target()
    const choices = peers.filter((p) => !p.bot && !!p.me !== !!selected.me)
    if (selected.bot || !choices.length || !res.comparison) return []
    reference = res.comparison
    const choose = el('select', 'wk-input')
    choose.setAttribute('aria-label', '換誰說同一句話')
    for (const [i, p] of choices.entries()) {
      const opt = el('option', '', speakingAs(p))
      opt.value = String(i)
      choose.append(opt)
    }
    const original = draft()
    const source = JSON.stringify(original)
    const version = shortBio && original.brief && original.brief === r.persona
      ? button('version', '試另一版短人設', () => {
          if (!check() || task || pair) return
          if (!reference || source !== JSON.stringify(draft())) return form(problems.comparison_ended)
          pair = { id: reference.id, speaker: speakingAs(selected), original: original.brief, version: original.brief,
            source, line: res.line, question: r.line, timing: timing(res) }
          editVersion()
        }) : null
    const launch = button('compare', '同一句換人問', () => {
      if (!check() || task || pair) return
      if (!reference || Date.now() >= reference.until) return form(problems.comparison_ended)
      const next = choices[Number(choose.value)]
      if (!next || selected !== target() || next === selected) return form(problems.comparison_ended)
      pair = { id: reference.id, speaker: speakingAs(selected), label: relation(r),
        line: res.line, question: r.line, timing: timing(res) }
      whom.value = String(peers.indexOf(next))
      start(false)
    })
    return [
      note(version ? '三分鐘內可比較另一版短人設，或換一位群友問。每次都要確認，兩次分開計費。'
        : '三分鐘內可換邀請人或另一名成員比較。每次都要確認，兩次分開計費。'),
      ...(version ? [actions(version)] : []),
      ...(choices.length > 1 ? [choose] : [value('換誰說同一句話', speakingAs(choices[0]))]),
      actions(launch),
    ]
  }
  function result(r, res) {
    const who = speakingAs(target())
    const explain = note('每 5 個字元算一詞，含模型等待時間。試句沒有發到群裡，未計群聊排隊與送達。')
    if (pair) {
      if (res.compared !== true || pair.question !== r.line || !reference || pair.id !== reference.id)
        return form(problems.comparison_ended)
      if (pair.version) return versionResults(r, res, explain)
      const row = (speaker, label, line, time) => {
        const card = value(speaker + (label ? ' · ' + label : ''), line, 'spoken')
        card.append(note(time))
        return card
      }
      show('同一句，兩種回覆', 'compared',
        note('僅自己可見 · ' + r.self + ' 的兩次獨立試答'),
        value('相同的問題', r.line),
        row(pair.speaker, pair.label, pair.line, pair.timing),
        row(who, relation(r), res.line, timing(res)),
        explain, finish())
      pair = reference = null
      return
    }
    const ref = relation(r)
    show('試句結果', 'result',
      note('AI 試句 · 僅自己可見 · ' + timing(res)),
      value(who, r.line),
      value(r.self, res.line, 'spoken'),
      note((ref ? '這次核對的' + ref + '。' : '') + '若要套用剛才填的人設，請返回儲存。'),
      ...compareWith(r, res), explain, finish())
  }
  async function start(ask) {
    if (!check() || task) return
    if (pair && (!reference || Date.now() >= reference.until)) return form(problems.comparison_ended)
    if (ask && (!review || !unchanged() || Date.now() >= review.until)) return form(problems.approval_ended)
    clearTimeout(expiry)
    const r = review
    if (!ask) snapshot = draft()
    const body = ask
      ? { op: 'ask', draft: snapshot, confirm: true, ticket: r.ticket, proof: r.proof }
      : { op: 'review', draft: snapshot }
    const ctrl = (task = new AbortController())
    const status = el('p', 'lk-p', ask ? '正在等角色回覆⋯' : '正在確認群組成員和授權⋯')
    status.setAttribute('role', 'status')
    const cancel = () => form(ask ? '已停止試句。' + afterSend : '')
    show(
      '先試一句',
      ask ? 'asking' : 'checking',
      status,
      note(ask ? afterSend : '這一步不使用模型。'),
      actions(button('stop', ask ? '停止試句' : '取消核對', cancel)),
    )
    // A failed permission read must not leave the user stuck in a pending state.
    timer = setTimeout(
      () => {
        if (ctrl === task) form(ask ? problems.model_timeout + afterSend : '核對逾時，請檢查網路後再試。')
      },
      ask ? 93000 : 18000,
    )
    let output
    try {
      output = await send(body, ctrl.signal)
    } catch (error) {
      if (task !== ctrl || !check()) return
      if (lost.test(error?.message)) return stale()
      const warning = problems[error?.message] || '目前無法連線，請重新整理群組後再試。'
      form(warning + (ask ? ' ' + afterSend : ''))
      return
    }
    if (task !== ctrl || !check()) {
      if (!ask) revoke(output.ticket)
      else if (output.comparison?.id) send({ op: 'forget', id: output.comparison.id }).catch(() => {})
      return
    }
    clearTimeout(timer)
    task = null
    if (!ask) review = output
    if (!unchanged()) return form(problems.approval_ended + (ask ? ' ' + afterSend : ''))
    if (ask) {
      review = null
      snapshot = null
      result(r, output)
    } else if (pair && output.line !== pair.question) form(problems.comparison_ended)
    else confirm(output)
  }
  function listen(where, event, run) {
    where.addEventListener(event, run)
    off.push(() => where.removeEventListener(event, run))
  }
  const hide = () => {
    if (active) back()
  }
  if (names) void inspectNames()
  else form()
  listen(window, 'pagehide', hide)
  listen(window, 'storage', check)
  listen(window.top.document, 'yw:guest-changed', (event) => {
    if (active && event.detail === characterId) stale()
  })
  listen(document, 'visibilitychange', () => {
    if (document.hidden) hide()
  })
  // WOS delivers current visibility synchronously. Defer registration
  // until the caller has the handle, and pair every listener with cleanup.
  queueMicrotask(() => {
    if (!active) return
    for (const subscribe of [
      () => W.onOwnerChange(stale),
      () =>
        W.onVisibility((visible) => {
          if (!visible) hide()
        }),
    ]) {
      if (!active) break
      const detach = subscribe()
      if (active) off.push(detach)
      else detach()
    }
  })
  return { stop, back, check }
}

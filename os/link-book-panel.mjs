// Drafts and preview sentences live only inside this sheet. Saving sends
// the complete, reviewed group book, never the example or any transcript.
import { el, note, value, actions } from './link-practice-panel.mjs'
import { formatBook, readBook, selectBook } from './link-book.mjs'

// Only combine changes where there is an unambiguous baseline. Never
// decide whose revision wins when both edited a paragraph or reordered.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const field = (old, mine, newer) =>
  same(mine, old) ? newer : same(newer, old) || same(newer, mine) ? mine : undefined
export function reconcileBook(old, mine, newer) {
  const base = field(old.base, mine.base, newer.base)
  if (base === undefined) return null
  const cards = (list) => list.map(({ keys, body }) => ({ keys, body }))
  const before = cards(old.topics),
    local = cards(mine.topics),
    latest = cards(newer.topics)
  let topics = field(before, local, latest)
  if (!topics) {
    if (![local, latest].every((x) => same(x.slice(0, before.length), before))) return null
    const key = (s) => s.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim()
    const additions = latest.slice(before.length)
    const remoteKeys = new Set(additions.flatMap((x) => x.keys.map(key)))
    topics = latest.slice()
    for (const entry of local.slice(before.length)) {
      if (additions.some((x) => same(x, entry))) continue
      // Independent additions with a shared trigger may contradict one another.
      if (entry.keys.some((s) => remoteKeys.has(key(s)))) return null
      topics.push(entry)
    }
  }
  try {
    formatBook(base, topics)
  } catch {
    return null
  }
  return { base, topics }
}

const count = (s) => Array.from(s).length
const keys = (s) => {
  if (s.length > 512) throw new Error('請縮短關鍵詞。每組最多 6 個，每個最多 24 字。')
  return s
    .split(/[、，,]/u)
    .map((t) => t.trim())
    .filter(Boolean)
}
const display = ({ base, topics }) => formatBook(base, topics)
const split = ({ base, topics }) => ({
  base,
  topics: topics.map((t) => ({ keys: t.keys.join('、'), body: t.body })),
})
const compile = (draft) => ({
  base: draft.base,
  topics: draft.topics.map((t) => ({ keys: keys(t.keys), body: t.body })),
})
function validScope(data) {
  if (!data?.epoch || data.book_schema !== 1 || typeof data.book !== 'string') throw new Error('not_ready')
  return readBook(data)
}

export function open({ sheet, initial, editing, valid, close, read, save, accept }) {
  const content = sheet.querySelector('.lk-sh-b'),
    heading = sheet.querySelector('#lksh-t')
  const root = el('div', 'lk-practice lk-topics')
  content.replaceChildren(root)
  let live = true,
    phase = '',
    job = null,
    source = initial,
    prior = validScope(initial),
    draft = split(prior)
  let example = '',
    previous = ''
  const active = () => live && valid()
  const current = () => compile(draft)
  const dirty = () => !same(draft, split(prior)) || !!previous
  function button(id, label, run, primary = false) {
    const b = el('button', primary ? 'wk-btn' : 'wk-btn-ghost', label)
    b.type = 'button'
    b.dataset.book = id
    b.addEventListener('click', () => {
      if (!active()) return stopAndClose()
      if (!b.disabled && root.contains(b)) run()
    })
    return b
  }
  function screen(state, title, ...rows) {
    if (!active()) return stopAndClose()
    phase = state
    root.dataset.phase = state
    heading.textContent = title
    root.replaceChildren(...rows.filter(Boolean))
    content.scrollTop = 0
    heading.focus({ preventScroll: true })
  }
  const problem = (msg) => el('p', 'lk-problem', msg)
  function input(name, text, callback, multi = true, hint = '') {
    const row = el('label', 'lk-topic-field'),
      box = el(multi ? 'textarea' : 'input', 'wk-input' + (multi ? ' lk-area' : ''))
    box.setAttribute('aria-label', name)
    box.autocomplete = 'off'
    box.spellcheck = false
    if (multi) box.rows = 3
    box.value = text
    box.placeholder = hint
    box.addEventListener('input', () => {
      if (active()) callback(box.value)
    })
    row.append(el('b', '', name), box)
    return row
  }
  function backup() {
    if (!previous) return null
    const source = el('details', 'lk-before')
    source.append(el('summary', '', '查看本頁原稿（僅保留到關閉）'), value('可選取文字複製', previous))
    return source
  }
  function form(msg, focus) {
    const tally = note('')
    tally.setAttribute('role', 'status')
    const examine = button('try', '試讀一句', () => preview())
    const next = button('check', '核對儲存', () => verify(), true)
    const items = [
      note('全群可見。共同背景每次帶入，話題背景只在本句或直接引用提到關鍵詞時帶入。舊版可能仍會送出全文。'),
      backup(),
      msg && problem(msg),
      input(
        '共同背景',
        draft.base,
        (v) => {
          draft.base = v
          validate()
        },
        true,
        '例：每週六在美術室集合。',
      ),
    ]
    const fields = []
    draft.topics.forEach((item, i) => {
      const block = el('div', 'lk-topic')
      const change = (key, v) => {
        item[key] = v
        validate()
      }
      const entry = input(
        '話題 ' + (i + 1) + ' 關鍵詞',
        item.keys,
        (v) => change('keys', v),
        false,
        '例：畫展、海報',
      )
      fields.push(entry)
      block.append(
        entry,
        input(
          '話題 ' + (i + 1) + ' 背景',
          item.body,
          (v) => change('body', v),
          true,
          '例：今年的展名叫「潮汐」。',
        ),
        button('remove', '移除話題 ' + (i + 1), () => {
          const removed = draft.topics.splice(i, 1)[0]
          form()
          const undo = button('undo', '復原剛才移除的話題', () => {
            draft.topics.splice(i, 0, removed)
            form(undefined, i)
          })
          root.prepend(undo)
          undo.focus()
        }),
      )
      items.push(block)
    })
    const add = button('add', '新增話題', () => {
      if (draft.topics.length >= 8) return
      draft.topics.push({ keys: '', body: '' })
      form(undefined, draft.topics.length - 1)
    })
    add.disabled = draft.topics.length >= 8
    function validate() {
      try {
        const now = display(current())
        const sameBook = now === source.book && same(split(current()), split(prior))
        tally.textContent = count(now) + ' / 1500 字（含話題標題）' + (sameBook ? ' · 尚未修改' : '')
        tally.className = 'lk-fine lk-length'
        examine.disabled = next.disabled = false
        next.disabled = sameBook
      } catch (e) {
        tally.textContent = e.message
        tally.className = 'lk-problem'
        examine.disabled = next.disabled = true
      }
    }
    screen(
      'edit',
      '編輯群世界書',
      ...items,
      actions(add),
      note('最多 8 組，每組 1 至 6 個關鍵詞，用頓號隔開。修改後全員須重新同意 AI。'),
      tally,
      actions(examine, next),
      note('草稿只在這裡，關閉後不保留。'),
    )
    validate()
    if (focus !== undefined) fields[focus]?.querySelector('input')?.focus()
  }
  function preview() {
    const parts = current(),
      book = editing ? display(parts) : source.book
    const counts = note(''),
      matched = note(''),
      sample = el('div')
    counts.setAttribute('role', 'status')
    function show() {
      const shortened = example.length > 300 && Array.from(example.slice(0, 602)).length > 300
      const found = selectBook({ book_parts: parts, book }, example)
      counts.textContent =
        '帶入 ' + found.used + ' / ' + found.total + ' 字' + (shortened ? ' · 只用前 300 字' : '')
      matched.textContent = found.matches.length
        ? '符合 ' +
          found.matches.map((m) => '「' + m.key + '」' + (m.repeated ? '（已合併重複內容）' : '')).join('、')
        : '沒有符合的話題'
      sample.replaceChildren(found.text ? value('這句會帶入', found.text) : note('這句不帶入世界書。'))
    }
    const line = input(
      '試讀的句子',
      example,
      (v) => {
        example = v
        show()
      },
      true,
      '例：畫展什麼時候開始？',
    )
    screen(
      'preview',
      editing ? '試讀草稿' : '試讀群世界書',
      note('在這台裝置比對文字，不傳訊息、不讀聊天、不呼叫模型。正式回覆也會比對直接引用的前 60 字。'),
      line,
      counts,
      matched,
      sample,
      actions(button('back', editing ? '返回編輯' : '關閉', () => back())),
    )
    show()
  }
  function stopAndClose() {
    if (live) close()
  }
  function stop() {
    live = false
    job?.abort()
    job = null
    draft = prior = source = null
    example = previous = ''
    root.replaceChildren()
  }
  function conflict(data, saved) {
    const latest = validScope(data)
    const merged = reconcileBook(prior, current(), latest)
    const copy = display(current())
    function adopt() {
      // Keep the original text visible for manual comparison. Rebase only
      // after a deliberate choice, and always require a fresh confirmation.
      const original = copy || '（原本要清空群世界書）'
      if (!previous) previous = original
      else if (!merged && original !== previous) previous = original + '\n\n更早的草稿\n' + previous
      source = data
      prior = latest
      draft = split(merged || latest)
      form(
        merged
          ? '已合併到這裡，請核對後再儲存。'
          : '兩邊都改了同一部分。下方是新版，請參照本頁原稿手動整理。',
      )
    }
    screen(
      'conflict',
      '有另一個版本',
      problem(
        saved ? '未能確認上次寫入。現在伺服器上的版本不同。' : '群組或世界書已更新。這份草稿沒有寫入。',
      ),
      value('伺服器上的版本', data.book || '空白'),
      value('本頁草稿', copy || '空白'),
      merged
        ? value('可合併成', display(merged) || '空白')
        : note('不能自動合併。選擇從新版整理後，可展開本頁原稿複製文字。'),
      actions(
        button('back', '保留原稿', () => form()),
        button('merge', merged ? '合併後檢查' : '從新版整理', adopt, true),
      ),
    )
  }
  function confirm() {
    const snapshot = current(),
      displayed = display(snapshot)
    screen(
      'review',
      '核對群世界書',
      note('以下內容全群都能看到。儲存後會停止目前的 AI 授權，所有成員重新同意後才能繼續。'),
      value('目前內容', source.book || '空白'),
      value('儲存後的內容', displayed || '將清空本群世界書'),
      note(count(displayed) + ' / 1500 字。未送出的角色回覆將失效。'),
      actions(
        button('back', '返回修改', () => form()),
        button('save', displayed ? '確認儲存' : '確認清空', () => verify('save', snapshot), true),
      ),
    )
  }
  function finished(data, reason) {
    accept(data)
    if (!active()) return
    source = data
    prior = validScope(data)
    draft = split(prior)
    previous = ''
    screen(
      'saved',
      reason === 'write' ? '已儲存群世界書' : '已核對伺服器內容',
      el(
        'p',
        'lk-p',
        reason === 'found'
          ? '目前群世界書已是這份內容，沒有再送一次。'
          : data.changed
            ? '全群現在可以查看新內容。'
            : '伺服器已是這份內容。',
      ),
      note(data.enabled ? '全員已同意目前的版本。' : '需要所有成員重新同意 AI 後，角色才會繼續回覆。'),
      value('群世界書', data.book || '空白'),
      actions(button('close', '完成', stopAndClose, true)),
    )
  }
  function unknown() {
    screen(
      'unknown',
      '尚未確認儲存結果',
      problem('連線中斷，這次修改可能已寫入。請先查詢伺服器，不會自動重送。'),
      value('本頁草稿', display(current()) || '空白'),
      actions(
        button('back', '返回草稿', () => form()),
        button('verify', '查詢儲存結果', () => verify('recover'), true),
      ),
    )
  }
  async function verify(mode = 'check', snapshot) {
    if (!active() || job) return
    const writing = mode === 'save'
    const ticket = new AbortController()
    job = ticket
    const deadline = setTimeout(() => ticket.abort(), 25000)
    screen(
      writing ? 'saving' : 'checking',
      writing ? '正在儲存' : '正在核對',
      note(writing ? '已送出，關閉不會撤回寫入。' : '只讀取目前版本，還沒送出任何草稿。'),
      !writing && actions(button('cancel', '取消核對', () => back())),
    )
    try {
      const result = await (writing ? save(source.epoch, snapshot, ticket.signal) : read(ticket.signal))
      if (!active() || job !== ticket) return
      const latest = validScope(result)
      if (same(split(current()), split(latest))) return finished(result, writing ? 'write' : 'found')
      if (writing) return unknown()
      if (result.epoch !== source.epoch || !same(split(prior), split(latest)))
        return conflict(result, mode === 'recover')
      if (mode === 'recover') return form('伺服器還是原來的內容。請確認後再決定是否儲存。')
      confirm()
    } catch (e) {
      if (!active() || job !== ticket) return
      if (['AUTH', 'LINK_FORBIDDEN', 'LINK_BLOCKED', 'LINK_MISSING'].includes(e.code)) return stopAndClose()
      if (writing && e.code === 'LINK_GONE') {
        job = null
        return verify()
      }
      if (e.code === 'LINK_SAFETY' || e.code === 'LINK_BAD') return form(e.message || '請檢查世界書內容。')
      if (e.code === 'MISSING' || e.message === 'not_ready') return form('伺服器版本尚未支援，目前沒有儲存。')
      if (writing || mode === 'recover') return unknown()
      form('未能核對目前版本，草稿仍在這裡。請連線後重試。')
    } finally {
      clearTimeout(deadline)
      if (job === ticket) job = null
    }
  }
  function back() {
    if (!active()) {
      stopAndClose()
      return true
    }
    if (phase === 'saving' || phase === 'saved' || !editing) {
      stopAndClose()
      return true
    }
    if (job) {
      job.abort()
      job = null
    }
    if (phase !== 'edit') {
      form()
      return true
    }
    if (!dirty()) {
      stopAndClose()
      return true
    }
    screen(
      'discard',
      '放棄本頁草稿？',
      note('關閉會移除這裡尚未儲存的修改。'),
      actions(
        button('continue', '繼續編輯', () => form(), true),
        button('discard', '放棄草稿', stopAndClose),
      ),
    )
    return true
  }
  function check(epoch) {
    if (!active()) return stopAndClose()
    if (!epoch || epoch === source.epoch || phase === 'saving' || phase === 'saved') return
    if (!editing) return stopAndClose()
    if (phase === 'review') form('授權或世界書有更新。請重新核對。')
  }
  if (editing) form()
  else preview()
  return { back, check, stop }
}

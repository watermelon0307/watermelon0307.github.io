// Two independent, explicitly addressed questions. Never split or reinterpret
// a normal group message. A room owns one in-flight submission, not the sheet.
import { actions, el, note, value } from './link-practice-panel.mjs'

export function body(raw) {
  if (typeof raw !== 'string') return ''
  const text = raw.trim()
  if (!/[^\s\u200B-\u200F\u2060\uFE00-\uFE0F]/u.test(text) || Array.from(text).length > 300 ||
      /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\p{Cs}]/u.test(text)) return ''
  return text
}

const matches = (a, b) => !!a && !!b && a.owner === b.owner && a.key === b.key &&
  a.name === b.name && a.epoch === b.epoch && a.label === b.label

// Labels, member remarks and the rest of the draft never go on the wire.
export function batch({ room, sender }, id, a, b, left, right) {
  const first = body(left), second = body(right)
  if (!first || !second || !room || !sender || !a?.owner || !b?.owner ||
      a.owner === b.owner || !a.key || !b.key || !a.epoch || a.epoch !== b.epoch ||
      typeof id !== 'string' || !/^[a-zA-Z0-9_-]{10,48}$/.test(id)) return null
  const args = {
    p_room: room, p_epoch: a.epoch, p_batch: id,
    p_first_owner: a.owner, p_first_key: a.key, p_first_body: first,
    p_second_owner: b.owner, p_second_key: b.key, p_second_body: second
  }
  const row = (n, destination, text) => ({
    room, sender, destination: { ...destination }, body: text, cid: 'pair:' + id + ':' + n
  })
  return { args, rows: [row(1, a, first), row(2, b, second)] }
}

export function receipts(job, list, verify) {
  if (!job || !Array.isArray(list)) return null
  const found = job.rows.map(p => list.find(m => m && m.reply == null && verify(p, m)))
  if (!found.every(m => Number.isSafeInteger(m?.id) && m.id > 0) || found[0].id >= found[1].id) return null
  return found
}

// Keep the exact submission after an ambiguous transport failure. A retry
// always uses the same two message IDs. Drafts exist only in this room view.
export function channel(host) {
  let pending = null, sending = false, view = null
  const current = seat => host.seats().some(s => matches(s, seat))
  function check() {
    if (pending && !pending.rows.every(p => current(p.destination))) {
      pending = null
      sending = false
      view?.stale()
    } else view?.check(current)
  }
  function accept(rows) {
    if (!pending) return false
    check()
    const pair = receipts(pending, rows, host.receipt)
    if (!pair) return false
    pending = null
    sending = false
    view = null
    host.accept(pair)
    return true
  }
  async function send(job) {
    if (sending || !job || (pending && job !== pending)) return
    if (!job.rows.every(p => current(p.destination))) return view?.stale()
    pending = job
    sending = true
    view?.review(job, 'sending')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 25000)
    try {
      const rows = await host.send(job.args, controller.signal)
      if (pending !== job) return
      if (!Array.isArray(rows) || rows.length !== 2 || !accept(rows)) throw Error('unconfirmed')
    } catch (error) {
      if (pending !== job) return
      check()
      if (pending !== job) return
      sending = false
      if (error?.code === 'MISSING' || error?.code === 'AUTH' || /^LINK_/.test(error?.code)) {
        pending = null
        if (error.code === 'AUTH' || ['LINK_FORBIDDEN','LINK_GONE','LINK_BLOCKED'].includes(error.code)) {
          view?.stale()
          host.refresh()
          return
        }
        const message = error.code === 'MISSING' ?
          '這台伺服器的分別提問功能仍在開發中。兩則都沒送出。' :
          error.code === 'LINK_RATE' ? '傳送太頻繁，兩則都沒送出。稍後再試。' :
          '兩則都沒送出，請核對內容和角色。'
        view?.edit(message)
      } else {
        // A watcher can deliver both exact receipts even if the POST reply
        // was lost. Do not attempt two independent fallbacks.
        view?.review(job, 'unknown')
        host.watch()
      }
    } finally {
      clearTimeout(timer)
    }
  }
  return {
    check, accept,
    close() { view = null },
    open(root, first) {
      const people = host.seats()
      const start = pending?.rows[0].destination || people.find(p => matches(p, first))
      view = editor(root, host, start, people, send, current)
      if (pending) view.review(pending, sending ? 'sending' : 'unknown')
      else view.edit()
      check()
    }
  }
}

function editor(root, host, first, seats, send, current) {
  const choices = seats.filter(p => p.owner !== first?.owner)
  const drafts = new Map()
  let second = choices[0], invalid = false
  const button = (action, label, run, primary = false) => {
    const b = el('button', primary ? 'wk-btn' : 'wk-btn-ghost', label)
    b.type = 'button'
    b.dataset.pair = action
    b.addEventListener('click', () => {
      if (b.isConnected && !b.disabled) run()
    })
    return b
  }
  function show(step, ...nodes) {
    root.dataset.step = step
    root.replaceChildren(...nodes)
    root.parentElement.scrollTop = 0
    root.focus({preventScroll:true})
  }
  const alert = text => {
    const p = note(text)
    p.setAttribute('role','status')
    return p
  }
  function stale() {
    invalid = true
    drafts.clear()
    show('stale', alert('群組、角色或授權已變更。請回群裡核對訊息並重新選擇。'),
      actions(button('close','回群聊',host.close)))
  }
  function check() {
    if (!invalid && (!current(first) || !current(second))) stale()
  }
  function edit(message = '') {
    check()
    if (invalid) return
    const status = alert(message)
    const fields = []
    const next = button('preview','預覽兩則',() => {
      check()
      if (invalid) return
      const job = batch(host, host.id(), first, second, fields[0].value, fields[1].value)
      if (job) review(job)
      else status.textContent = '請檢查兩個問題和所選角色。'
    },true)
    function question(seat, n) {
      const label = el('label','lk-q-field')
      const input = el('textarea','wk-input')
      const count = el('small','lk-fine')
      input.rows = 2
      input.dataset.pair = 'question' + n
      input.value = drafts.get(seat.owner) || ''
      input.setAttribute('aria-label','問 ' + seat.label)
      const change = () => {
        drafts.set(seat.owner,input.value)
        const len = Array.from(input.value.trim()).length
        count.textContent = len + ' / 300' + (len > 300 ? '　請縮短問題' : len && !body(input.value) ? '　請移除特殊控制字元' : '')
        next.disabled = fields.length !== 2 || fields.some(f => !body(f.value))
      }
      fields.push(input)
      input.addEventListener('input', change)
      change()
      label.append(el('b','',seat.label),input,count)
      return label
    }
    const picker = el('select','wk-input')
    picker.setAttribute('aria-label','另一位角色')
    choices.forEach((p,i) => {
      const option = el('option','',p.label)
      option.value = String(i)
      option.selected = matches(second,p)
      picker.append(option)
    })
    picker.addEventListener('change',() => {
      second = choices[picker.selectedIndex]
      edit()
    })
    show('edit',note(host.title() + ' · 兩則訊息全群可見。各問一位，可分開接話。'),
      question(first,1),...(choices.length > 1 ? [note('另一位角色'),picker] : []),
      question(second,2),status,
      actions(button('close','取消',host.close),next))
  }
  function review(job, state = '') {
    if (invalid) return
    const [a,b] = job.rows
    second = b.destination
    drafts.set(a.destination.owner, a.body)
    drafts.set(b.destination.owner, b.body)
    check()
    if (invalid) return
    const busy = state === 'sending', retry = state === 'unknown'
    const back = retry || busy ? button('close','先關閉',host.close) : button('back','返回修改',()=>edit())
    const submit = button('send',busy ? '送出中…' : retry ? '重試這一組' : '送出兩則',()=>send(job),true)
    submit.disabled = busy
    show(state || 'review',el('b','',host.title() + ' · 全群可見'),
      value('問 ' + a.destination.label,a.body),value('問 ' + b.destination.label,b.body),
      note('會發出兩則獨立訊息。各自的模型可讀取獲授權的群聊內容。原本草稿和引用會保留。'),
      note('角色不一定會回覆。你帶來的角色使用自己的模型。其他成員開啟離線代答時，每位代答可能各用一次你的對話額度。'),
      ...(retry ? [alert('尚未確認是否送達。重試會沿用原訊息編號，請勿另發同樣問題。')] : []),
      actions(back,submit))
  }
  return { edit, review, stale, check }
}

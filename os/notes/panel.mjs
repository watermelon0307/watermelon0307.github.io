// Foreground-only selection. Never place an excerpt in a URL, a draft store,
// search history or HTML markup. The host rereads the approved source.
import { node, button, dropdown, frame, picker } from './dialog.mjs'
const messages = {
  profile_changed: '身分或儲存權限已變更，請關閉後重新開啟。',
  source_changed: '原筆記或權限已變更。請先回到備忘錄核對。',
  role_changed: '角色或互動設定已改變。請重新選擇。',
  notes_unavailable: '無法安全讀取筆記，請先檢查本機存檔。',
  too_large: '資料超出處理範圍，請改用較短的筆記或整理儲存空間。',
  model_off: '尚未連接可用的模型。請先到設定連接模型，或改用本機整理。',
  model_changed: '模型設定已更改。請重新核對接收方。',
  model_limit: '10 分鐘內最多請教 12 次，請稍後再試。',
  model_busy: '仍有一次請教進行中，請稍後再試。',
  model_failed: '這次沒能取得回覆。請檢查連線、額度和模型設定。',
  model_empty: '模型沒有提供可顯示的文字。',
  model_timeout: '等待回覆超時。再次送出可能重複計費。',
  stopped: '已停止等待。已送出的請求可能仍會計費。',
  approval_ended: '本次確認已失效。請關閉後重開。',
  storage_full: '未能儲存。請先騰出本機空間再試。',
  unconfirmed: '無法確認是否已寫入。為了避免重複，請關閉後查看備忘錄。',
}
const pageSize = 6
function choices(parent, data, state, update) {
  const fields = node(parent, 'div', 'nr-pair')
  dropdown(
    fields,
    '想怎麼整理',
    data.modes.map((m) => [m.id, m.label]),
    state.mode,
    (v) => {
      state.mode = v
    },
  )
  const counts = new Map()
  for (const r of data.readers) counts.set(r.name, (counts.get(r.name) || 0) + 1)
  dropdown(
    fields,
    '請誰來讀',
    [
      ['', 'AI 編輯'],
      ...data.readers.map((r) => [
        r.id,
        counts.get(r.name) > 1 || r.name === 'AI 編輯' ? r.name + ' · ' + r.key.slice(0, 6) : r.name,
      ]),
    ],
    state.reader,
    (v) => {
      state.reader = v
    },
  )
  return picker(parent, state, {
    name: '可選片段',
    pageSize,
    max: 4,
    update,
    rows: (q) =>
      q ? data.items.filter((b) => b.text.normalize('NFKC').toLowerCase().includes(q)) : data.items,
    describe(desc, b) {
      node(desc, 'small', '', '片段 ' + (b.index + 1) + ' · 第 ' + b.paragraph + ' 段')
      node(desc, 'span', 'nr-raw', b.text)
    },
  })
}

export function open({ id, current, closed, saved }) {
  const state = { chosen: new Set(), reader: '', mode: 'review', q: '', page: 0 }
  let data, preview, answer, expiry
  const ui = frame({
    title: '選段請教',
    path: '/api/core/note-assist',
    current,
    closed,
    stopping: () => !!preview,
    release() {
      forget()
      state.chosen.clear()
      data = null
    },
  })
  const { api, body, actions, active, message, reset, setBusy, ownerCurrent, close } = ui
  function forget() {
    clearTimeout(expiry)
    if ((preview || answer) && ownerCurrent()) {
      api({ op: 'discard', ticket: preview?.ticket, receipt: answer?.receipt }, null).catch(() => {})
    }
    answer = preview = null
  }

  function expired() {
    forget()
    reset('expired', '確認已過期')
    node(body, 'p', 'nr-help', '這次選段已關閉，沒有新增筆記。')
    button(actions, '重新選段', load, true)
  }
  function deadline(until) {
    clearTimeout(expiry)
    expiry = setTimeout(
      () => {
        if (!ui.busy && active()) expired()
      },
      Math.max(0, until - Date.now()),
    )
  }
  function fail(e) {
    if (!active()) return
    setBusy(false)
    const info = messages[e.message] || '現在無法處理。請檢查連線，稍後再試。'
    if (e.message === 'storage_full' && answer && answer.until > Date.now()) {
      deadline(answer.until)
      message(info, true)
      return
    }
    forget()
    reset('error', '無法完成')
    node(body, 'p', 'nr-help', info)
    message('沒有自動重試。', true)
    if (
      !['profile_changed', 'source_changed', 'unconfirmed', 'notes_unavailable', 'model_off'].includes(
        e.message,
      )
    )
      button(actions, '重新選段', load, true)
    else button(actions, '返回備忘錄', close, true)
  }
  async function load() {
    if (ui.busy || !active()) return
    forget()
    data = null
    state.page = 0
    state.q = state.reader = ''
    state.chosen.clear()
    reset('read', '選段請教')
    setBusy(true, '正在讀取這則筆記⋯')
    try {
      const result = await api({ op: 'read', id })
      if (!active()) return
      data = result
      setBusy(false)
      select()
    } catch (e) {
      fail(e)
    }
  }
  function select() {
    if (!active() || ui.busy) return
    forget()
    reset('choose', '選段請教')
    if (!data.items.length) {
      node(body, 'p', 'nr-help', '沒有可選的文字。請先在筆記內加入文字段落。')
      button(actions, '返回筆記', close, true)
      return
    }
    node(body, 'p', 'nr-help', '只讀勾選的文字。標題、照片、附件與其他筆記都不會自動送出。')
    const clear = button(actions, '清除選取', () => {
      state.chosen.clear()
      render()
    })
    const next = button(actions, '核對內容', review, true)
    const render = choices(body, data, state, () => {
      const n = state.chosen.size
      next.disabled = clear.disabled = n === 0
      message(`已選 ${n} / 4 段 · ${n === 4 ? '已達上限' : '尚未送出'}`)
    })
  }
  async function review() {
    if (!active() || ui.busy || !state.chosen.size) return
    const chosen = [...state.chosen].sort((a, b) => a - b)
    const reader = state.reader,
      voice = data.readers.find((r) => r.id === reader)?.key || ''
    setBusy(true, '核對筆記、角色和模型⋯')
    try {
      const result = await api({
        op: 'review',
        id,
        version: data.version,
        reader,
        voice,
        mode: state.mode,
        chosen,
      })
      if (!active()) return
      setBusy(false)
      preview = result
      reset('review', '確認這次送出')
      const route = node(body, 'div', 'nr-card')
      node(
        route,
        'small',
        '',
        result.mode === 'own' ? '自訂模型 · 供應商可能計費' : '餘溫模型 · 可能使用額度或虹幣',
      )
      node(route, 'strong', 'nr-raw', [result.provider, result.model].filter(Boolean).join(' · '))
      node(body, 'h3', '', result.task)
      node(body, 'p', 'nr-help', result.instructions)
      if (result.identity) {
        node(body, 'h3', '', '會一併傳送的角色設定')
        const sheet = node(body, 'dl', 'nr-voice')
        for (const [label, value] of Object.entries(result.identity)) {
          node(sheet, 'dt', '', label)
          node(sheet, 'dd', 'nr-raw', value)
        }
      }
      node(body, 'h3', '', `會傳送的文字（${chosen.length} 段）`)
      for (const [i, quote] of result.quotes.entries()) {
        const piece = node(body, 'div', 'nr-card')
        node(piece, 'small', '', `片段 ${chosen[i] + 1}`)
        node(piece, 'p', 'nr-raw', quote)
      }
      node(body, 'p', 'nr-help', '由模型產生文字，不會傳訊給聯絡人或寫入角色記憶。請勿送出敏感資料。')
      button(actions, '返回調整', select)
      button(actions, '只送出這一次', ask, true)
      message('確認限 2 分鐘內使用一次。')
      deadline(result.until)
    } catch (e) {
      fail(e)
    }
  }
  async function ask() {
    if (!active() || ui.busy || !preview) return
    if (preview.until <= Date.now()) return expired()
    const { ticket, proof } = preview
    clearTimeout(expiry)
    setBusy(true, '正在等候回覆，已送出的請求可能計費。')
    try {
      const result = await api({ op: 'ask', ticket, proof, confirm: true })
      if (!active()) return
      preview = null
      answer = result
      setBusy(false)
      reset('answer', '回覆預覽')
      node(body, 'h3', 'nr-raw', result.title)
      node(body, 'p', 'nr-raw nr-answer', result.answer)
      node(body, 'p', 'nr-help', 'AI 內容可能有誤。另存會新增一則一般筆記，沿用目前的雲端備份設定。')
      button(actions, '不要儲存', close)
      button(actions, '另存新筆記', save, true)
      message('原稿沒變。可在 5 分鐘內另存。')
      deadline(result.until)
    } catch (e) {
      fail(e)
    }
  }
  async function save() {
    if (!active() || ui.busy || !answer) return
    if (answer.until <= Date.now()) return expired()
    clearTimeout(expiry)
    setBusy(true, '正在另存新筆記⋯')
    try {
      const result = await api({ op: 'save', receipt: answer.receipt, answer: answer.answer, confirm: true })
      if (!active()) return
      answer = null
      close()
      saved(result.id)
    } catch (e) {
      fail(e)
    }
  }

  return ui.mount(load)
}

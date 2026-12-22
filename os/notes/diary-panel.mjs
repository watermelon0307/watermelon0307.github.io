// 「請 TA 留言」「請 TA 寫一篇」：選人 → 看清楚要給 TA 看的每一個字 → 送出 → 看過再決定要不要留
import { node, button, frame } from './dialog.mjs'
const messages = {
  profile_changed: '身分或儲存權限已變更，請關閉後重新開啟。',
  source_changed: '這篇日記剛剛有變動，或已經不是日記。請關閉後再試一次。',
  role_changed: '角色設定剛剛有變動，請重新選一次。',
  notes_unavailable: '讀不到備忘錄，請先檢查本機存檔。',
  too_large: '內容太多，放不下了。',
  empty_entry: '這篇還沒有文字。先寫幾句，再請 TA 看。',
  model_off: '還沒有連上模型。請先到設定連接，再回來找 TA。',
  model_changed: '模型設定剛剛有變動，請重新核對要送到哪裡。',
  model_limit: '10 分鐘內最多請 12 次，晚一點再來。',
  model_busy: '上一次還沒結束，等一下再試。',
  model_failed: '這次沒有寫成。請檢查連線、額度和模型設定。',
  model_empty: '模型沒有給出可以用的文字。',
  model_timeout: '等太久了。再送一次可能會重複計費。',
  stopped: '已經停下來了。送出去的那次可能還是會計費。',
  approval_ended: '這次的確認過期了，請重新來一次。',
  storage_full: '這台裝置的空間不夠，沒有存進去。',
  unconfirmed: '不確定有沒有存進去。請關閉後看一下，避免重複。',
}

export function open({ kind, id, current, closed, saved }) {
  const write = kind === 'write'
  const heading = write ? '請 TA 寫一篇' : '請 TA 留言'
  const state = { reader: '', theme: '', share: false }
  let data, preview, answer, expiry
  const ui = frame({
    title: heading,
    path: '/api/core/note-diary',
    current,
    closed,
    stopping: () => !!preview,
    release() {
      forget()
      data = null
    },
  })
  const { api, body, actions, active, message, reset, setBusy, ownerCurrent, close } = ui
  function forget() {
    clearTimeout(expiry)
    if ((preview || answer) && ownerCurrent())
      api({ op: 'discard', ticket: preview?.ticket, receipt: answer?.receipt }, null).catch(() => {})
    answer = preview = null
  }
  function deadline(until) {
    clearTimeout(expiry)
    expiry = setTimeout(
      () => {
        if (ui.busy || !active()) return
        forget()
        reset('expired', '確認已過期')
        node(body, 'p', 'nr-help', '這次沒有留下任何東西。要的話再來一次。')
        button(actions, '重新開始', load, true)
      },
      Math.max(0, until - Date.now()),
    )
  }
  function fail(e) {
    if (!active()) return
    setBusy(false)
    const info = messages[e.message] || '現在沒辦法處理。請檢查連線，晚一點再試。'
    if (e.message === 'storage_full' && answer && answer.until > Date.now()) {
      deadline(answer.until)
      message(info, true)
      return
    }
    forget()
    reset('error', '這次沒有完成')
    node(body, 'p', 'nr-help', info)
    if (['profile_changed', 'source_changed', 'unconfirmed', 'notes_unavailable', 'model_off', 'empty_entry'].includes(e.message))
      button(actions, '回到日記', close, true)
    else button(actions, '重新開始', load, true)
  }
  async function load() {
    if (ui.busy || !active()) return
    forget()
    reset('read', heading)
    setBusy(true, '正在找大家⋯')
    try {
      data = await api({ op: 'read', id: id || '' })
      if (!active()) return
      setBusy(false)
      choose()
    } catch (e) {
      fail(e)
    }
  }
  function choose() {
    if (!active() || ui.busy) return
    forget()
    reset('choose', heading)
    if (!data.readers.length) {
      node(body, 'p', 'nr-help', '現在沒有能找的角色。先去認識一位，或看看是不是把私訊關掉了。')
      button(actions, '回到日記', close, true)
      return
    }
    if (!data.readers.some((r) => r.id === state.reader)) state.reader = data.readers.length === 1 ? data.readers[0].id : ''
    node(
      body,
      'p',
      'nr-help',
      write
        ? 'TA 會用自己的口吻寫一篇，放進你的日記書架，並標明是 AI 生成。你的日記預設不會給 TA 看。'
        : '日記本來只有你看得到。這次只給你選的那一位看這一篇，其他日記都不會送出去。',
    )
    node(body, 'h3', '', '找誰')
    const group = node(body, 'div', 'nr-people')
    group.setAttribute('role', 'radiogroup')
    group.setAttribute('aria-label', '找誰')
    const next = button(actions, '核對要送出的內容', review, true)
    const sync = () => {
      for (const b of group.children) b.setAttribute('aria-checked', String(b.dataset.id === state.reader))
      next.disabled = !state.reader
      message(state.reader ? '還沒有送出' : '先選一位')
    }
    for (const r of data.readers) {
      const b = button(group, '', () => {
        state.reader = r.id
        sync()
      })
      b.dataset.id = r.id
      b.setAttribute('role', 'radio')
      node(b, 'i', '', Array.from(r.name).slice(-1)[0])
      node(b, 'span', '', r.name)
    }
    if (write) {
      const field = node(body, 'label', 'nr-field')
      node(field, 'span', '', '想看 TA 寫什麼（可以不填）')
      const input = node(field, 'input', 'nr-search')
      input.maxLength = 60
      input.value = state.theme
      input.placeholder = '例如：下雨的那個晚上'
      input.oninput = () => {
        state.theme = input.value
      }
      if (id) {
        const row = node(body, 'label', 'nr-piece')
        const box = node(row, 'input')
        box.type = 'checkbox'
        box.checked = state.share
        box.onchange = () => {
          state.share = box.checked
        }
        const t = node(row, 'span')
        node(t, 'b', '', '讓 TA 先讀我現在這一篇')
        node(t, 'small', '', '不勾的話，TA 完全不會看到你寫的東西')
      }
    }
    sync()
  }
  async function review() {
    if (!active() || ui.busy || !state.reader) return
    const use = !write || (id && state.share)
    setBusy(true, '正在核對⋯')
    try {
      const r = await api({
        op: 'review',
        kind: write ? 'write' : 'comment',
        id: use ? id : '',
        version: use ? data.version : '',
        reader: state.reader,
        voice: data.readers.find((x) => x.id === state.reader)?.key || '',
        theme: write ? state.theme.trim() : '',
      })
      if (!active()) return
      setBusy(false)
      preview = r
      reset('review', '送出前看一下')
      const lead = node(body, 'p', 'nr-lead')
      if (r.text) {
        node(lead, 'b', '', `下面這 ${Array.from(r.text).length} 個字會給${r.name}看。`)
        lead.append('照片、畫和錄音不會。')
      } else {
        node(lead, 'b', '', `${r.name}不會看到你的日記。`)
        lead.append('只會用到 TA 自己的設定' + (r.theme ? '和你給的主題。' : '。'))
      }
      if (r.text) {
        node(body, 'p', 'nr-raw nr-card nr-entry', r.text)
        if (r.cut) node(body, 'p', 'nr-help', `這篇有 ${r.total} 個字，只送最前面這一段。`)
      }
      if (r.said.length) {
        node(body, 'h3', '', '還有你們在這篇底下說過的話')
        const list = node(body, 'div', 'nr-card')
        for (const s of r.said) node(list, 'p', 'nr-raw', (s.誰 === '你' ? r.name : '我') + '：' + s.說)
      }
      if (r.theme) {
        node(body, 'h3', '', '主題')
        node(body, 'p', 'nr-raw nr-card', r.theme)
      }
      const more = node(body, 'details', 'nr-more')
      node(more, 'summary', '', '一起送出的角色設定')
      const sheet = node(more, 'dl', 'nr-voice')
      for (const [k, v] of Object.entries(r.identity)) {
        node(sheet, 'dt', '', k)
        node(sheet, 'dd', 'nr-raw', v)
      }
      node(
        body,
        'p',
        'nr-help',
        `會送到${r.mode === 'own' ? '你自己接的模型（可能計費）' : '餘溫的模型（可能用到額度或虹幣）'}：${[r.provider, r.model].filter(Boolean).join(' · ')}。${r.name}寫這一次，不會記進 TA 的記憶，也不會出現在聊天裡。`,
      )
      button(actions, '先不要', choose)
      button(actions, r.text ? `給${r.name}看` : `請${r.name}寫`, ask, true)
      message('2 分鐘內有效，只送這一次。')
      deadline(r.until)
    } catch (e) {
      fail(e)
    }
  }
  async function ask() {
    if (!active() || ui.busy || !preview) return
    const { ticket, proof, name } = preview
    clearTimeout(expiry)
    setBusy(true, write ? `${name}正在寫⋯` : `${name}正在讀⋯`)
    try {
      const r = await api({ op: 'ask', ticket, proof, confirm: true })
      if (!active()) return
      preview = null
      answer = r
      setBusy(false)
      reset('answer', write ? `${r.name}寫好了` : `${r.name}的留言`)
      if (write) node(body, 'h3', 'nr-raw', r.title)
      node(body, 'p', 'nr-raw nr-answer', r.text)
      node(body, 'p', 'nr-help', 'AI 生成。留下來的話會標明，之後隨時可以刪。')
      button(actions, '不要留', close)
      button(actions, write ? '放進書架' : '留在這篇底下', save, true)
      message('還沒有存')
      deadline(r.until)
    } catch (e) {
      fail(e)
    }
  }
  async function save() {
    if (!active() || ui.busy || !answer) return
    clearTimeout(expiry)
    setBusy(true, '正在存⋯')
    try {
      const { receipt, title, text } = answer
      const r = await api({ op: 'save', receipt, title, text, confirm: true })
      if (!active()) return
      const name = answer.name
      answer = null
      close()
      saved(r, name)
    } catch (e) {
      fail(e)
    }
  }
  return ui.mount(load)
}

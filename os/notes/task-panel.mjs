// Convert explicit choices into independent personal tasks. Only the host
// can resolve a source block, inspect prior copies or commit a batch.
import { frame, button, node, dropdown, picker } from './dialog.mjs'
const max = 20
const canPick = (r) => r.state === 'ready' || r.state === 'removed'
const labels = {
  linked: '已加入',
  edited: '已加入，標題或時間有變',
  done: '待辦已完成',
  removed: '先前刪除，可再加入',
}
const failures = {
  source_changed: '原筆記或權限已改變。請先返回筆記核對。',
  profile_changed: '身分或儲存權限已變更。請關閉後重新開啟。',
  notes_unavailable: '無法完整讀取筆記。請先檢查本機存檔。',
  too_large: '這份資料超出處理範圍。請改用較短的筆記。',
  approval_ended: '這次確認已過期。請重新挑選並核對。',
  tasks_changed: '待辦已變更。請重新讀取，核對哪些項目已加入。',
}
function stamp(value) {
  const d = new Date(value)
  const two = (n) => String(n).padStart(2, '0')
  return (
    d.getFullYear() +
    '/' +
    two(d.getMonth() + 1) +
    '/' +
    two(d.getDate()) +
    ' ' +
    two(d.getHours()) +
    ':' +
    two(d.getMinutes())
  )
}
function describe(row, r) {
  const meta = [r.todo ? '方塊' : '短句', r.dueAt ? stamp(r.dueAt) : '', labels[r.state]].filter(Boolean)
  node(row, 'small', '', meta.join(' · '))
  node(row, 'span', 'nr-raw', r.title)
}
const arranged = (rows) => rows.reduce((total, r) => total + Number(!!r.dueAt), 0)
const name = '從筆記加入待辦'
export function open({ id, current, closed }) {
  let data, preview, timer
  const state = { chosen: new Set(), scope: 'all', q: '', page: 0 }
  const ui = frame({
    title: name,
    path: '/api/core/note-tasks',
    current,
    closed,
    release() {
      forget()
      data = null
      state.q = ''
      state.chosen.clear()
    },
  })
  const { body, actions, api, active, ownerCurrent, reset, message, setBusy, close } = ui
  function discard(ticket) {
    if (ticket && ownerCurrent()) api({ op: 'discard', ticket }, null).catch(() => {})
  }
  function forget() {
    clearTimeout(timer)
    discard(preview?.ticket)
    preview = null
  }
  function tasks() {
    if (!active() || ui.busy) return
    close()
    window.WOS.go('Settings.dc.html#todo')
  }
  function fail(error, committing = false) {
    if (!active()) return
    setBusy(false)
    forget()
    const code = error?.message
    const unknown = committing && !Object.hasOwn(failures, code)
    reset('error', unknown ? '請核對待辦' : '無法繼續')
    const info = unknown
      ? '無法確認這次寫入結果。請重新讀取，已加入的項目會標記在清單中。'
      : failures[code] || '現在無法讀取清單，請稍後再試。'
    node(body, 'p', 'nr-help', info)
    message('沒有自動重試。', true)
    if (['source_changed', 'profile_changed', 'notes_unavailable', 'too_large'].includes(code)) {
      button(actions, '返回筆記', close, true)
      return
    }
    if (unknown) button(actions, '查看待辦', tasks)
    button(actions, '重新讀取', load, true)
  }
  async function load() {
    if (ui.busy || !active()) return
    forget()
    data = null
    state.chosen.clear()
    Object.assign(state, { page: 0, scope: 'all', q: '' })
    reset('read', name)
    setBusy(true, '核對這則筆記與待辦⋯')
    try {
      const result = await api({ op: 'read', id })
      if (!active()) return
      data = result
      setBusy(false)
      choose()
    } catch (error) {
      fail(error)
    }
  }
  function choose() {
    if (ui.busy || !active()) return
    forget()
    reset('choose', name)
    const { items, finished, skipped } = data
    const summary = [
      finished && '已完成的方塊 ' + finished + ' 件',
      skipped && '不適用的文字 ' + skipped + ' 件',
    ].filter(Boolean)
    if (summary.length) node(body, 'p', 'nr-help', '已略過' + summary.join('、') + '。')
    if (!items.length) {
      node(body, 'p', 'nr-help', '沒有可加入的內容。可選未完成的方塊、段落或清單，每項限單行 120 字內。')
      button(actions, '返回筆記', close, true)
      return
    }
    const available = items.filter(canPick)
    const hint = node(
      body,
      'p',
      'nr-help',
      available.length
        ? '勾選要複製的短句或待辦方塊。有日期的項目也會顯示在行事曆。'
        : '這則筆記的項目都已加入。清單顯示筆記原文，兩邊可各自修改。',
    )
    const prompt = hint.textContent
    const scopes = [
      ['all', '全部', () => true],
      ['boxes', '可加入的方塊', (r) => canPick(r) && r.todo],
      ['text', '可加入的短句', (r) => canPick(r) && !r.todo],
      ['linked', '已加入', (r) => !canPick(r)],
    ].map(([id, label, test]) => [id, label, test, items.filter(test)])
    if (available.length && scopes.filter((x) => x[3].length).length > 2)
      dropdown(
        body,
        '顯示項目',
        scopes.filter((x) => x[3].length).map(([id, label, , rows]) => [id, label + ' · ' + rows.length]),
        state.scope,
        (v) => {
          state.scope = v
          state.page = 0
          render()
        },
      )
    let clear, next, view, back
    if (available.length) {
      clear = button(actions, '清除選取', () => {
        state.chosen.clear()
        render()
      })
      next = button(actions, '核對待辦', review, true)
      back = button(actions, '返回筆記', close)
      view = button(actions, '查看待辦', tasks, true)
    } else {
      button(actions, '返回筆記', close)
      button(actions, '查看待辦', tasks, true)
    }
    const render = picker(body, state, {
      pageSize: 8,
      max,
      name: '筆記項目',
      canPick,
      describe,
      selectPage: !!available.length,
      rows: (q) => {
        const rows = scopes.find(([id]) => id === state.scope)[3]
        return q ? rows.filter((r) => r.title.normalize('NFKC').toLowerCase().includes(q)) : rows
      },
      update() {
        if (!available.length) return
        const n = state.chosen.size
        const linked = state.scope === 'linked'
        hint.textContent = linked ? '下方顯示筆記原文和待辦狀態。可在待辦查看最新的標題和時間。' : prompt
        clear.hidden = next.hidden = linked && !n
        view.hidden = back.hidden = !linked || !!n
        if (linked && !n) return message('')
        next.disabled = clear.disabled = !n
        message('已選 ' + n + ' / ' + max + ' 件 · ' + (n === max ? '已達上限' : '尚未加入'))
      },
    })
  }
  function expired() {
    if (!active() || ui.busy) return
    forget()
    reset('expired', '確認已過期')
    node(body, 'p', 'nr-help', '這次沒有新增待辦。請重新讀取，核對最新內容。')
    button(actions, '重新讀取', load, true)
  }
  async function review() {
    if (ui.busy || !active() || !state.chosen.size) return
    setBusy(true, '核對文字、時間和加入紀錄⋯')
    try {
      const result = await api({
        op: 'review',
        id,
        version: data.version,
        chosen: [...state.chosen].sort((a, b) => a - b),
      })
      if (!active()) return discard(result.ticket)
      setBusy(false)
      preview = result
      const { items, until } = result
      if (until <= Date.now()) return expired()
      timer = setTimeout(expired, until - Date.now())
      reset('review', '核對待辦')
      node(body, 'p', 'nr-help', '只複製標題和時間，保留原稿。沿用待辦的備份和小組件預覽設定。')
      const summary = node(body, 'div', 'nr-card')
      node(summary, 'strong', '', items.length + ' 件待辦 · ' + arranged(items) + ' 件有日期')
      node(summary, 'p', 'nr-help', '不分享給角色或行事曆訂閱。手動匯出可自行勾選。')
      if (items.some((r) => r.state === 'removed'))
        node(body, 'p', 'nr-help', '包含先前刪除的待辦。再次加入會使用目前的筆記文字和時間。')
      const list = node(body, 'div', 'nr-list')
      for (const r of items) describe(node(list, 'div', 'nr-card nr-review-row'), r)
      button(actions, '返回修改', choose)
      button(actions, '加入 ' + items.length + ' 件', add, true)
      message('請在 2 分鐘內確認')
    } catch (error) {
      fail(error)
    }
  }
  async function add() {
    if (ui.busy || !active() || !preview) return
    if (preview.until <= Date.now()) return expired()
    clearTimeout(timer)
    const { ticket, proof } = preview
    setBusy(true, '正在儲存待辦⋯')
    try {
      const result = await api({ op: 'add', ticket, proof, confirm: true })
      if (!active()) return
      preview = null
      data = null
      state.chosen.clear()
      setBusy(false)
      reset('done', '已加入待辦')
      const box = node(body, 'div', 'nr-card')
      node(box, 'h3', '', result.created + ' 件已加入')
      node(
        box,
        'p',
        'nr-help',
        result.scheduled
          ? result.scheduled + ' 件也會顯示在行事曆。'
          : '這次沒有指定日期。可在待辦補上時間。',
      )
      node(body, 'p', 'nr-help', '原筆記沒變。下次在這裡可以查看哪些項目已加入或完成。')
      button(actions, '返回筆記', close)
      button(actions, '查看待辦', tasks, true)
    } catch (error) {
      fail(error, true)
    }
  }
  return ui.mount(load)
}

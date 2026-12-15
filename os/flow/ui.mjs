const icons = {
  trigger: 'M6 4l14 8-14 8z',
  time: 'M12 7v5l4 2M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0',
  data: 'M8 4H5v16h3M16 4h3v16h-3M10 9h4M10 15h4',
  model: 'M10 3l2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4zM19 2v6M16 5h6',
  condition: 'M12 2l10 10-10 10L2 12zM10 9a2 2 0 1 1 3 2l-1 1v1M12 16v.2',
  merge: 'M4 5h3c6 0 4 7 10 7h4l-4-4M4 19h3c6 0 4-7 10-7h4l-4 4',
  approval: 'M12 2l8 3v7q0 6-8 10-8-4-8-10V5zM8 12l3 3 5-6',
  output: 'M4 4h16v13H9l-5 4zM8 9h8M8 13h5',
  mcp: 'M9 3v5M15 3v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v4',
  file: 'M5 3h9l5 5v13H5zM13 3v6h6M9 13h6M9 17h4',
  memory: 'M12 21C-8 10 8-2 12 7 16-2 32 10 12 21z',
  network: 'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  undo: 'M9 5L3 11l6 6M4 11h11a6 6 0 0 1 6 6',
  redo: 'M15 5l6 6-6 6m5-6H9a6 6 0 0 0-6 6',
  fit: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  layout: 'M3 9h6v6H3zM15 3h6v6h-6zM15 15h6v6h-6zM9 12h3V6h3M12 12v6h3',
  group: 'M3 3h13v13H3zM8 16v5h13V8h-5',
  box: 'M8 3H3v5m0 8v5h5m8 0h5v-5m0-8V3h-5M12 3v1M3 12h1M20 12h1M12 20v1',
  menu: 'M4 6h16M4 12h16M4 18h16',
  save: 'M3 3h15l3 3v15H3zM7 3v6h9V3M8 21v-7h8v7',
  publish: 'M12 16V3M6 9l6-6 6 6M4 15v6h16v-6',
  logs: 'M4 5h16v14H4zM8 10l2 2-2 2M13 14h3',
  more: 'M5 12v.2M12 12v.2M19 12v.2',
  close: 'M6 6l12 12M6 18L18 6',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  character: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 8 0 0 1 16 0',
}
const groups = {
  trigger: ['#2772e9', '觸發'],
  time: ['#008ca9', '時間', 'delay', 'formatTime', 'plans'],
  data: ['#7458d7', '資料', 'loop', 'parse', 'unique', 'study', 'csv', 'filter', 'aggregate', 'sort'],
  model: ['#8652de', 'AI', 'prompt'],
  condition: ['#e48324', '邏輯', 'switch', 'fail', 'dice', 'game'],
  merge: ['#3082ee', '平行'],
  approval: ['#bb7115', '審批'],
  output: ['#0a9b81', '輸出', 'media', 'draft'],
  mcp: ['#3468df', '工具', 'resource'],
  file: ['#1b85bf', '文件', 'calendar', 'agendaFile'],
  memory: ['#cc5294', '記憶', 'remember', 'world'],
  network: ['#048f98', '連接', 'device', 'theme', 'sendDevice'],
  character: ['#8f4bcc', '角色'],
}
export const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (s) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[s],
  )
export const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + (icons[k] || icons.data) + '"/></svg>'
export function style(k) {
  const key = Object.keys(groups).find((id) => k === id || groups[id].includes(k)) || 'data'
  return { key, color: groups[key][0], category: groups[key][1] }
}
export const glyph = (k) =>
  '<i class="glyph" style="--color:' + style(k).color + '">' + icon(style(k).key) + '</i>'
export const button = (action, label, symbol = '', css = '', id = '') =>
  '<button type="button" class="' +
  css +
  '" data-action="' +
  action +
  '" data-id="' +
  esc(id) +
  '" title="' +
  esc(label) +
  '" aria-label="' +
  esc(label) +
  '">' +
  (symbol ? icon(symbol) : '') +
  (css.split(' ').includes('icon') ? '' : esc(label)) +
  '</button>'
export const ib = (a, l, s) => button(a, l, s, 'icon')
export const pretty = (x) => esc(JSON.stringify(x, null, 2))
export const $ = (s) => document.querySelector(s)
export const states = {
  Queued: '排隊中',
  Running: '執行中',
  Completed: '已完成',
  Cancelled: '已取消',
  Failed: '失敗',
  Paused: '已暫停',
  WaitingApproval: '等待確認',
  Skipped: '已略過',
  Pending: '等待中',
  Handled: '已轉錯誤分支',
  Approved: '已核准',
  Expired: '已過期',
}
export const option = (v, name, chosen) =>
  '<option value="' + esc(v) + '" ' + (v === chosen ? 'selected' : '') + '>' + esc(name) + '</option>'
export const field = (name, title, value = '', type = 'text', extra = '') =>
  '<label>' +
  esc(title) +
  '<input type="' +
  type +
  '" id="' +
  name +
  '" value="' +
  esc(value) +
  '" ' +
  extra +
  '></label>'
export const download = (name, txt, mime = 'application/json') => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([txt], { type: mime }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

import { languages } from './personal.mjs'
import { esc, option, field } from './ui.mjs'
import { aggregates, tests } from './transforms.mjs'
import { check } from './graph.mjs'

// Preserve all advanced fields even when only a subset has a quick editor.
const variable = (k, label, v, placeholder = '') =>
  field(k, label, v, 'text', 'list="variables" data-field placeholder="' + esc(placeholder) + '"')
const numeric = (k, label, v, min, max) =>
  field(k, label, v, 'number', 'min="' + min + '" max="' + max + '" step="any" data-field')
const select = (k, label, v, items) =>
  '<label>' +
  esc(label) +
  '<select data-field id="' +
  k +
  '">' +
  Object.entries(items)
    .map(([id, name]) => option(id, name, String(v)))
    .join('') +
  '</select></label>'
const raw = (k, label, v) =>
  '<label>' + esc(label) + '<textarea id="' + k + '" data-field>' + esc(v) + '</textarea></label>'
const fieldPath = (c) => variable('field', '欄位路徑', c.field, '留空使用整筆值')
const comparison = (c) => select('op', '比較方式', c.op, tests) + variable('right', '比較對象', c.right)
const hint = (s) => '<small>' + esc(s) + '</small>'
export function quickFields(type, c) {
  const complex = (k) => Object.hasOwn(c, k) && typeof c[k] !== 'string'
  switch (type) {
    case 'approval':
    case 'fail':
      return complex('message')
        ? ''
        : raw('messageText', type === 'approval' ? '確認說明' : '錯誤訊息', c.message)
    case 'plans':
      return (
        numeric('days', '包含今天的天數', c.days, 1, 14) +
        hint('只讀取目前角色未完成的有效行程，最多 200 項。')
      )
    case 'vocabulary':
      return numeric('limit', '最近幾筆', c.limit, 1, 100)
    case 'academy':
      return (
        select('language', '學習語言', c.language, languages) + hint('只讀取本機進度計數與最近七天的活動量。')
      )
    case 'theme':
      return hint('只讀取 WARMTH OS 的系統配色名稱。')
    case 'agendaFile':
      return (
        variable('title', '事件標題', c.title) +
        variable('start', '起始時間或變數', c.start, '2027-01-15T08:30:00+08:00') +
        numeric('offset', '延後分鐘', c.offset, 0, 10080) +
        numeric('minutes', '持續分鐘', c.minutes, 1, 1440) +
        hint('產生供手動匯入的 .ics 文件，不會邀請他人。')
      )
    case 'calendar':
      return (
        numeric('days', '包含今天的天數', c.days ?? 7, 1, 7) +
        hint('只有本人可用。每次在確認視窗勾選 1 至 50 筆行程。標題和時間會進入工作流與本機執行紀錄。')
      )
    case 'time':
      return variable('zone', 'IANA 時區', c.zone)
    case 'formatTime':
      return complex('value')
        ? ''
        : variable('value', '原始時間', c.value) + variable('zone', 'IANA 時區', c.zone)
    case 'dice':
      return typeof c.sides === 'number' ? numeric('sides', '骰面數', c.sides, 2, 100) : ''
    case 'delay':
      return typeof c.seconds === 'number' ? numeric('seconds', '等待秒數', c.seconds, 1, 82800) : ''
    case 'switch':
      return complex('value') || !Array.isArray(c.cases)
        ? ''
        : variable('value', '分流依據', c.value) +
            raw('cases', '固定選項 · 每行一個', c.cases.join('\n')) +
            hint('依行號對應分支，無匹配時走「其他」。調整順序後請檢查連線。')
    case 'network':
      return ['latitude', 'longitude'].every((k) => typeof c[k] === 'number')
        ? numeric('latitude', '緯度', c.latitude, -90, 90) +
            numeric('longitude', '經度', c.longitude, -180, 180) +
            hint('確認後僅傳送座標至 Open-Meteo。')
        : ''
    case 'file':
      return complex('name')
        ? ''
        : variable('name', '檔案名稱', c.name) + hint('從前一步取得文字，完成後可以在節點紀錄下載。')
    case 'memory':
    case 'world':
      return complex('query') || complex('book')
        ? ''
        : variable('query', '搜尋內容', c.query) +
            (type === 'world' ? variable('book', '世界書 ID', c.book, '留空依既有規則選擇') : '')
    case 'remember':
      return complex('content')
        ? ''
        : raw('content', '要保存的記憶', c.content) + hint('寫入前會顯示完整內容並請求確認。')
    case 'csv':
      return (
        select('delimiter', '欄位分隔符號', c.delimiter, { ',': '逗號', ';': '分號', '\t': 'Tab' }) +
        hint('第一行為欄名，最多 2,000 筆資料，保留引號內的換行。')
      )
    case 'filter':
      return complex('right') ? '' : fieldPath(c) + comparison(c)
    case 'sort':
      return (
        fieldPath(c) +
        select('direction', '排序方向', c.direction, { asc: '遞增', desc: '遞減' }) +
        select('numeric', '排序依據', c.numeric, { true: '數字', false: '文字' })
      )
    case 'aggregate':
      return fieldPath(c) + select('operation', '運算', c.operation, aggregates)
    case 'condition':
      return complex('value') || complex('right') ? '' : variable('value', '比較值', c.value) + comparison(c)
    case 'loop':
      return complex('value') || complex('template')
        ? ''
        : variable('value', '資料陣列', c.value) +
            variable('template', '逐筆轉換內容', c.template) +
            hint('可使用 {{item}} 和 {{index}}，上限 100 筆。')
    case 'data':
    case 'output':
      return complex('value') ? '' : variable('value', '內容或變數', c.value ?? '{{input}}')
    default:
      return ''
  }
}
export function readQuickFields(c, fields) {
  for (const el of fields) {
    const key = el.id === 'messageText' ? 'message' : el.id
    if (el.type === 'number') {
      check(el.value !== '' && el.validity.valid, '請檢查數字欄位的範圍')
      c[key] = Number(el.value)
    } else if (key === 'numeric') c.numeric = el.value === 'true'
    else if (key === 'cases')
      c.cases = el.value
        .split('\n')
        .map((v) => v.trim())
        .filter(Boolean)
    else c[key] = el.value
  }
}

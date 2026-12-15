// Bounded data transformations shared by the browser worker and the host.
// No eval, expressions, locale-dependent type coercion, or remote schemas.
function expect(condition, message) {
  if (!condition) throw Error(message)
}
export const tests = {
  eq: '等於',
  ne: '不等於',
  gt: '大於',
  lt: '小於',
  contains: '包含',
  includes: '清單內有',
  exists: '有值',
}
export const aggregates = { count: '筆數', sum: '總和', min: '最小值', max: '最大值', average: '平均' }
const isScalar = (v) => v == null || ['string', 'boolean', 'number'].includes(typeof v)
const numeric = (v) => {
  expect(
    typeof v === 'number' ||
      (typeof v === 'string' &&
        v.trim() !== '' &&
        /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(v.trim())),
    '請提供數字欄位',
  )
  const n = Number(v)
  expect(Number.isFinite(n), '請提供有限數值')
  return n
}
export function matches(value, op, right) {
  expect(Object.hasOwn(tests, op), '無效的比較方式')
  if (op === 'includes') {
    expect(
      Array.isArray(value) && value.length <= 1000 && isScalar(right),
      '清單比較需使用至多 1,000 筆的陣列與單一值',
    )
    return value.some((v) => v === right)
  }
  if (op === 'exists') return value != null && value !== ''
  expect(isScalar(value) && isScalar(right), '只能比較單一欄位值')
  if (op === 'gt') return numeric(value) > numeric(right)
  if (op === 'lt') return numeric(value) < numeric(right)
  if (op === 'contains') return String(value).includes(String(right))
  return op === 'eq' ? value === right : value !== right
}
const allowedKey = (k) => k && k.length <= 100 && !['__proto__', 'constructor', 'prototype'].includes(k)
function field(row, path) {
  if (!path) return row
  for (const k of path.split('.')) {
    expect(allowedKey(k), '欄位名稱不安全')
    if (row == null || !Object.hasOwn(row, k)) return undefined
    row = row[k]
  }
  return row
}
export function csv(text, delimiter = ',') {
  expect(typeof text === 'string' && text.length <= 131072, 'CSV 內容需為文字，最多 131072 字元')
  expect([',', ';', '\t'].includes(delimiter), '無效 CSV 分隔符號')
  const rows = []
  let headers = null,
    current = [],
    part = '',
    quoted = false,
    closed = false
  function next() {
    expect(current.length < 128, '每筆最多 128 欄')
    current.push(part)
    part = ''
    closed = false
  }
  function end() {
    if (!current.length && !part && !closed) return
    next()
    if (!headers) {
      headers = current.map((h) => h.trim())
      expect(
        headers.every(allowedKey) && headers.length === new Set(headers).size,
        'CSV 標題重複、空白或不安全',
      )
    } else {
      expect(current.length === headers.length, '第 ' + (rows.length + 2) + ' 列 CSV 欄數不符')
      expect(rows.length < 2000, '最多解析 2000 列 CSV')
      rows.push(Object.fromEntries(headers.map((h, i) => [h, current[i]])))
    }
    current = []
  }
  for (let i = text.startsWith('\uFEFF') ? 1 : 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch !== '"') part += ch
      else if (text[i + 1] === '"') {
        part += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (ch === delimiter) next()
    else if (ch === '\n' || ch === '\r') {
      end()
      if (ch === '\r' && text[i + 1] === '\n') i++
    } else if (ch === '"' && !part && !closed) quoted = true
    else {
      expect(!closed && ch !== '"', 'CSV 引號無效')
      part += ch
    }
  }
  expect(!quoted, '未閉合的 CSV 引號')
  end()
  expect(headers, 'CSV 需要標題列')
  return rows
}
export function validateTransform(type, c) {
  if (type === 'switch') {
    expect(Array.isArray(c.cases) && c.cases.length > 0 && c.cases.length <= 12, '分流需設定 1 至 12 個選項')
    expect(
      c.cases.every((v) => typeof v === 'string' && v.trim() && v.length <= 64 && !v.includes('{{')) &&
        new Set(c.cases).size === c.cases.length,
      '分流選項必須是唯一的固定文字',
    )
  }
  if (type === 'csv') expect([',', ';', '\t'].includes(c.delimiter), '無效 CSV 分隔符號')
  if (['filter', 'sort', 'aggregate'].includes(type)) {
    expect(
      typeof c.field === 'string' &&
        c.field.length <= 160 &&
        (!c.field || c.field.split('.').every(allowedKey)),
      '無效的欄位名稱',
    )
  }
  if (type === 'sort')
    expect(['asc', 'desc'].includes(c.direction) && typeof c.numeric === 'boolean', '請設定排序方式')
  if (type === 'aggregate') expect(Object.hasOwn(aggregates, c.operation), '不支援的統計方式')
  if (type === 'condition' || type === 'filter') expect(Object.hasOwn(tests, c.op), '無效的比較方式')
  if (['time', 'formatTime'].includes(type) && !String(c.zone).includes('{{')) {
    expect(typeof c.zone === 'string' && c.zone.length < 100, '請設定 IANA 時區')
    try {
      new Intl.DateTimeFormat('zh-TW', { timeZone: c.zone })
    } catch {
      throw Error('無效的時區')
    }
  }
}
export function transform(type, c, value) {
  validateTransform(type, c)
  if (type === 'switch') {
    expect(isScalar(value), '請選擇單一分流欄位')
    const i = c.cases.indexOf(String(value))
    return { branch: i < 0 ? 'default' : 'case' + (i + 1), value }
  }
  if (type === 'condition') return matches(value, c.op, c.right)
  if (type === 'formatTime') {
    expect(
      Number.isSafeInteger(value) ||
        (typeof value === 'string' &&
          /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(value)),
      '需要帶時區的 ISO 時間或毫秒時間戳',
    )
    const date = new Date(value)
    expect(!isNaN(date.getTime()), '無效時間')
    return {
      iso: date.toISOString(),
      zone: c.zone,
      local: date.toLocaleString('zh-TW', { timeZone: c.zone }),
    }
  }
  if (type === 'csv') return csv(value, c.delimiter)
  expect(Array.isArray(value) && value.length <= 2000, '需要最多 2000 筆資料的陣列')
  if (type === 'filter') return value.filter((item) => matches(field(item, c.field), c.op, c.right))
  if (type === 'sort') {
    const compare = new Intl.Collator('zh-Hant', { numeric: false }).compare
    const decorated = value.map((item) => {
      const v = field(item, c.field)
      expect(v != null && isScalar(v), '找不到可排序的欄位')
      return { item, key: c.numeric ? numeric(v) : String(v) }
    })
    const direction = c.direction === 'asc' ? 1 : -1
    return decorated
      .sort((a, b) => direction * (c.numeric ? a.key - b.key : compare(a.key, b.key)))
      .map((r) => r.item)
  }
  if (type === 'aggregate') {
    if (c.operation === 'count') return value.length
    expect(value.length, '統計需要至少一筆資料')
    const numbers = value.map((o) => numeric(field(o, c.field)))
    if (c.operation === 'max') return Math.max(...numbers)
    if (c.operation === 'min') return Math.min(...numbers)
    const sum = numeric(numbers.reduce((a, b) => a + b, 0))
    return c.operation === 'sum' ? sum : sum / value.length
  }
  throw Error('未知的轉換操作')
}

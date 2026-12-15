import { check, validId } from './graph.mjs'

// Deliberately support the scalar subset of RFC 6570. Reserved expansion,
// prefixes and explode modifiers can change path or authority and are rejected.
const part = /\{([^{}]+)\}/g
function parse(template) {
  check(
    typeof template === 'string' && template.length <= 2048 && /^[a-z][a-z0-9+.-]*:/i.test(template),
    '資源模板無效',
  )
  const rest = template.replace(part, '')
  check(!/[{}\s]/.test(rest), '資源模板語法無效')
  const matches = [...template.matchAll(part)]
  check(matches.length > 0 && matches.length <= 24, '資源模板需要 1–24 組變數')
  const vars = new Set()
  for (const [, expr] of matches) {
    const keys = expr.replace(/^[?&#/;]/, '').split(',')
    check(keys.every(validId), '僅支援純量 URI 模板，不支援保留字或展開修飾符')
    for (const key of keys) vars.add(key)
  }
  check(vars.size <= 32, '資源模板變數過多')
  return [...vars]
}
export const resourceFields = (template) => Object.fromEntries(parse(template).map((k) => [k, '']))
export function expandResource(template, params) {
  const keys = parse(template)
  check(
    params &&
      typeof params === 'object' &&
      !Array.isArray(params) &&
      Object.keys(params).every((k) => keys.includes(k)),
    '請核對動態資源欄位',
  )
  const uri = template.replace(part, (_, expr) => {
    const op = /^[?&#/;]/.test(expr) ? expr[0] : ''
    const names = expr.slice(op.length).split(',')
    const join = op === '?' || op === '&' ? '&' : op === '/' || op === ';' ? op : ','
    const values = names.flatMap((k) => {
      const value = Object.hasOwn(params, k) ? params[k] : undefined
      if (value == null || value === '') {
        check(op === '?' || op === '&' || op === ';', '缺少資源參數 ' + k)
        return []
      }
      check(
        ['string', 'number', 'boolean'].includes(typeof value) &&
          !['.', '..'].includes(String(value)) &&
          String(value).length <= 512,
        '資源參數無效',
      )
      const encoded = encodeURIComponent(String(value)).replace(
        /[!'()*]/g,
        (v) => '%' + v.charCodeAt(0).toString(16).toUpperCase(),
      )
      return [(/[?&;]/.test(op) ? k + '=' : '') + encoded]
    })
    return values.length ? op + values.join(join) : ''
  })
  check(uri.length <= 2048, '資源識別碼過長')
  const url = new URL(uri)
  check(
    !url.username && !url.password && !['data:', 'javascript:'].includes(url.protocol),
    '資源識別碼不安全',
  )
  return uri
}

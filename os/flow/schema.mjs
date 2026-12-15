// A synchronous, bounded JSON Schema subset for the chat, explorer and workers.
// No dynamic code, network dereferencing, external formats or schema effects.
import { check, size } from './graph.mjs'

class Mismatch extends Error {}
function match(ok, path, reason) {
  if (!ok) throw new Mismatch(path + ' ' + reason)
}
function typeOf(x) {
  return x === null ? 'null' : Array.isArray(x) ? 'array' : typeof x
}
function equal(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeOf(a) !== typeOf(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
}
function safePattern(source) {
  // Restrict regexes from untrusted servers to a small, predictable class.
  // Permit one fixed literal choice, never quantified groups or backreferences.
  check(typeof source === 'string' && source.length <= 160, '格式條件過長')
  const atoms = source.replace(/\[(?:\\.|[^\]\\])+\]|\\[dwsDWS.+*^$(){}|/\[\]?-]/g, 'x')
  const plain = atoms
    .replace(/\(\?:[a-zA-Z0-9_-]+(?:\|[a-zA-Z0-9_-]+){1,8}\)(?![+*?{])/, 'x')
    .replace(/\{\d{1,3}\}/g, 'x')
    .replace(/\{\d{1,3},\d{1,3}\}/g, '*')
  check(!/[\\()[\]{}|]/.test(plain) && (plain.match(/[+*?]/g) || []).length <= 1, '格式條件超出安全範圍')
  return new RegExp(source, 'u')
}
function refTarget(ref, root) {
  check(
    typeof ref === 'string' && (ref === '#' || ref.startsWith('#/')) && ref.length <= 512,
    '不允許外部 Schema 參照',
  )
  let target = root
  if (ref !== '#')
    for (const part of ref.slice(2).split('/')) {
      const key = decodeURIComponent(part).replaceAll('~1', '/').replaceAll('~0', '~')
      check(target && typeof target === 'object' && Object.hasOwn(target, key), '找不到 Schema 參照')
      target = target[key]
    }
  return target
}
// Apply cost guards before either the browser interpreter or the SDK's
// host compiler sees an untrusted schema. Never resolve references remotely.
export function inspectSchema(schema) {
  check(
    schema !== null && typeof schema === 'object' && !Array.isArray(schema) && size(schema) <= 65536,
    'Schema 格式錯誤或超過 64 KiB',
  )
  let left = 4096
  const path = new Set()
  function walk(s, depth) {
    check(depth <= 32 && --left >= 0, 'Schema 過於複雜')
    if (typeof s === 'boolean') return
    check(s && typeOf(s) === 'object' && !path.has(s), 'Schema 結構無效或循環參照')
    path.add(s)
    for (const key of ['$async', '$dynamicRef', '$recursiveRef', '$data', 'contentSchema'])
      check(!Object.hasOwn(s, key), '不支援此 Schema 指令 ' + key)
    if (Object.hasOwn(s, '$ref')) walk(refTarget(s.$ref, schema), depth + 1)
    if (Object.hasOwn(s, 'pattern')) safePattern(s.pattern)
    if (s.enum) check(Array.isArray(s.enum) && s.enum.length <= 1024, 'Schema 選項過多')
    if (s.required)
      check(
        Array.isArray(s.required) &&
          s.required.length <= 512 &&
          s.required.every((k) => typeof k === 'string'),
        'Schema 必填欄位錯誤',
      )
    for (const key of [
      'properties',
      'dependentSchemas',
      'patternProperties',
      '$defs',
      'definitions',
      'dependencies',
    ]) {
      if (!Object.hasOwn(s, key)) continue
      check(typeOf(s[key]) === 'object', 'Schema 欄位格式無效')
      for (const [name, child] of Object.entries(s[key])) {
        if (key === 'patternProperties') safePattern(name)
        if (key !== 'dependencies' || !Array.isArray(child)) walk(child, depth + 1)
      }
    }
    for (const key of ['prefixItems', 'allOf', 'anyOf', 'oneOf', 'items']) {
      if (!Object.hasOwn(s, key)) continue
      if (key === 'items' && !Array.isArray(s.items)) walk(s.items, depth + 1)
      else {
        check(Array.isArray(s[key]) && s[key].length <= 128, 'Schema 分支過多')
        for (const child of s[key]) walk(child, depth + 1)
      }
    }
    for (const key of [
      'if',
      'then',
      'else',
      'not',
      'contains',
      'additionalProperties',
      'unevaluatedProperties',
      'propertyNames',
      'unevaluatedItems',
      'additionalItems',
    ]) {
      if (Object.hasOwn(s, key)) walk(s[key], depth + 1)
    }
    path.delete(s)
  }
  walk(schema, 0)
}
export function validate(value, schema, path = '參數') {
  if (schema == null) return
  if (typeof schema !== 'boolean') inspectSchema(schema)
  let remaining = 30000
  const branch = (x, s, p, depth) => {
    try {
      visit(x, s, p, depth + 1)
      return true
    } catch (e) {
      if (e instanceof Mismatch) return false
      throw e
    }
  }
  function visit(x, s, p, depth) {
    check(depth <= 48 && --remaining > 0, 'Schema 過於複雜')
    if (s === true) return
    match(s !== false, p, '不允許此值')
    check(s && typeOf(s) === 'object', '無效的 Schema')
    for (const kw of [
      'patternProperties',
      'unevaluatedProperties',
      'unevaluatedItems',
      'dependentSchemas',
      'dependencies',
      '$dynamicRef',
      'propertyNames',
    ])
      check(!Object.hasOwn(s, kw), '此 Schema 條件需要主機驗證 ' + kw)
    if (Object.hasOwn(s, '$ref')) visit(x, refTarget(s.$ref, schema), p, depth + 1)
    if (s.type) {
      const types = Array.isArray(s.type) ? s.type : [s.type]
      match(
        types.some((t) => (t === 'integer' ? Number.isSafeInteger(x) : typeOf(x) === t)),
        p,
        '需要 ' + types.join('/'),
      )
    }
    if (Object.hasOwn(s, 'const')) match(equal(s.const, x), p, '與固定值不符')
    if (s.enum) match(Array.isArray(s.enum) && s.enum.some((item) => equal(item, x)), p, '不在允許值中')
    if (s.allOf) for (const item of s.allOf) visit(x, item, p, depth + 1)
    if (s.anyOf)
      match(
        s.anyOf.some((item) => branch(x, item, p, depth)),
        p,
        '不符合任一格式',
      )
    if (s.oneOf)
      match(s.oneOf.filter((item) => branch(x, item, p, depth)).length === 1, p, '必須符合唯一格式')
    if (Object.hasOwn(s, 'not')) match(!branch(x, s.not, p, depth), p, '包含不允許的內容')
    if (Object.hasOwn(s, 'if')) {
      const consequent = branch(x, s.if, p, depth) ? 'then' : 'else'
      if (Object.hasOwn(s, consequent)) visit(x, s[consequent], p, depth + 1)
    }
    if (typeof x === 'string') {
      const length = Array.from(x).length
      match(length >= (s.minLength ?? 0) && length <= (s.maxLength ?? 131072), p, '長度錯誤')
      if (s.pattern != null) match(length <= 4096 && safePattern(s.pattern).test(x), p, '格式錯誤')
    } else if (typeof x === 'number') {
      match(
        Number.isFinite(x) &&
          x >= (s.minimum ?? -Infinity) &&
          x <= (s.maximum ?? Infinity) &&
          x > (s.exclusiveMinimum ?? -Infinity) &&
          x < (s.exclusiveMaximum ?? Infinity),
        p,
        '數值超出範圍',
      )
      if (s.multipleOf != null) {
        const divided = x / s.multipleOf
        match(
          s.multipleOf > 0 &&
            Number.isFinite(divided) &&
            Math.abs(divided - Math.round(divided)) <= Number.EPSILON * Math.max(1, Math.abs(divided)),
          p,
          '數值步進錯誤',
        )
      }
    } else if (Array.isArray(x)) {
      match(
        x.length >= (s.minItems ?? 0) && x.length <= Math.min(10000, s.maxItems ?? 10000),
        p,
        '筆數超出範圍',
      )
      const tuple = s.prefixItems ?? (Array.isArray(s.items) ? s.items : [])
      const other = Array.isArray(s.items) ? s.additionalItems : s.items
      const seen = new Set()
      let count = 0
      x.forEach((item, i) => {
        const child = i < tuple.length ? tuple[i] : other
        if (child !== undefined) visit(item, child, p + '[' + i + ']', depth + 1)
        if (s.uniqueItems) {
          const key = JSON.stringify(item, (k, v) =>
            typeOf(v) === 'object'
              ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
              : v,
          )
          match(!seen.has(key), p, '包含重複項目')
          seen.add(key)
        }
        if (Object.hasOwn(s, 'contains') && branch(item, s.contains, p, depth)) count++
      })
      if (Object.hasOwn(s, 'contains'))
        match(
          count >= (s.minContains ?? 1) && count <= (s.maxContains ?? Infinity),
          p,
          '未符合指定的陣列條件',
        )
    } else if (x && typeof x === 'object') {
      const keys = Object.keys(x)
      match(
        keys.length >= (s.minProperties ?? 0) && keys.length <= (s.maxProperties ?? 10000),
        p,
        '欄位數量錯誤',
      )
      for (const key of s.required || []) match(Object.hasOwn(x, key), p, '缺少 ' + key)
      for (const key of keys) {
        const defined = Object.hasOwn(s.properties || {}, key)
        const child = defined ? s.properties[key] : s.additionalProperties
        match(defined || child !== false, p, '未宣告欄位 ' + key)
        if (child !== undefined) visit(x[key], child, p + '.' + key, depth + 1)
        if (Object.hasOwn(s.dependentRequired || {}, key))
          for (const other of s.dependentRequired[key]) match(Object.hasOwn(x, other), p, '缺少 ' + other)
      }
    }
  }
  visit(value, schema, path, 0)
}

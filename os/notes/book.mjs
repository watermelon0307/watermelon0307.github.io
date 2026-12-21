// v2 format and privacy checks shared by on-device notebook consumers.
const limit = 12 * 1024 * 1024
const types = new Set(['p', 'h1', 'h2', 'h3', 'todo', 'bul', 'num', 'quote'])
const plain = (v) =>
  typeof v === 'string' && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\p{Cs}]/u.test(v)
const sourceId = /^[A-Za-z0-9_-]{1,96}$/
const incomplete = 'SAVE_NOTE_FORMAT'

function check(ok, code = incomplete) {
  if (!ok) throw Object.assign(Error(code), { code })
}
// Accept pretty-printed books without matching across a string boundary.
// Normally Notes stores the canonical form, so no scan is needed.
function lossless(value, raw) {
  let encoded
  try {
    encoded = JSON.stringify(value)
  } catch {
    return false
  }
  if (encoded === raw) return true
  let j = 0,
    quoted = false
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if (!quoted && /\s/.test(c)) continue
    if (c !== encoded[j++]) return false
    if (c === '"') quoted = !quoted
    else if (quoted && c === '\\' && raw[++i] !== encoded[j++]) return false
  }
  return j === encoded.length
}
function notebook(raw, valid, preserve = false) {
  if (raw === null)
    return {
      v: 2,
      folders: [],
      tags: [],
      notes: [],
      tpls: [],
      sort: {},
      view: 'grid',
      pass: '',
      budget: 6000,
      sampleV: 1,
    }
  check(typeof raw === 'string')
  check(raw.length <= limit, 'SAVE_MERGE_LIMIT')
  let obj
  try {
    obj = JSON.parse(raw)
  } catch {
    check(false)
  }
  check(obj && obj.v === 2 && Array.isArray(obj.notes))
  check(obj.notes.length <= 2000, 'SAVE_MERGE_LIMIT')
  check(valid(obj))
  // Never rewrite other notes if decoding changed values (for example a
  // duplicate key, a rounded integer or a non-finite number).
  if (preserve) check(lossless(obj, raw))
  return obj
}
function visible(n) {
  return (
    n.lock === false &&
    n.del === 0 &&
    n.arch === false &&
    n.smart !== 'diary' &&
    !n.private &&
    !n.hidden &&
    (!n.share || (typeof n.share === 'object' && !Object.keys(n.share).length)) &&
    [n.cmts, n.sugs].every((a) => a == null || (Array.isArray(a) && !a.length))
  )
}

export { limit, types, plain, sourceId, check, notebook, visible }

// Only a currently eligible note can be used by a foreground action.
const stop = (code = 'bad_input', status = 400) => {
  throw Object.assign(new Error(code), { status })
}
const guard = (ok, code, status = 409) => {
  if (!ok) stop(code, status)
}
const record = (b) => b && typeof b === 'object' && !Array.isArray(b)
const validID = (s) => typeof s === 'string' && sourceId.test(s)
const exact = (b, keys) =>
  record(b) && Object.keys(b).length === keys.length && keys.every((k) => Object.hasOwn(b, k))
const tKey = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)
function selected(host, id, expected, full = false) {
  guard(validID(id), 'bad_input', 400)
  let book, raw
  try {
    raw = host.memos()
    book = notebook(raw, host.valid, full)
  } catch {
    stop('notes_unavailable', 409)
  }
  const n = book.notes.find((n) => n.id === id)
  guard(n && visible(n) && n.sample == null && !/^n(?:[1-9]|1[01])$/.test(id), 'source_changed')
  guard(n.blocks.length <= 2048, 'too_large')
  const encoded = JSON.stringify(n)
  guard(encoded.length <= 512 * 1024, 'too_large')
  const version = host.hash(encoded)
  if (expected !== undefined) guard(version === expected, 'source_changed')
  return { raw, book, n, version }
}

export { guard, stop, record, validID, exact, tKey, selected }

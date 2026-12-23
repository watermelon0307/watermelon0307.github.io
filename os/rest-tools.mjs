// 萬物互聯「HTTP 工具」：把一條 HTTPS 網址樣板變成 TA 可以用的工具。
// 只從瀏覽器直接連到使用者填的那一台主機。對方不開放跨網域時就是連不上，不會改走餘溫的伺服器。
// 用到才載入（os/mcp.js 與 os/connect-rest.js 都是動態 import）。這裡不碰畫面，也不讀任何已存的東西。
export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
export const TYPES = { string: '文字', integer: '整數', number: '數字', boolean: '是／否' }
export const LIMIT = { tools: 20, params: 20, headers: 10, pick: 12, template: 1000, text: 60000 }

const NAME = /^[a-z][a-z0-9_]{1,47}$/i
const KEY = /^[a-z_][a-z0-9_.[\]-]{0,63}$/i
const HOLE = /\{([^{}]*)\}/g
// 這些不能當一般標頭：有的瀏覽器不准改，有的是憑證，該放到「驗證方式」才會加密。
const HEADER_BLOCK = /^(?:host|origin|referer|cookie2?|set-cookie2?|connection|content-length|content-type|transfer-encoding|upgrade|te|trailer|via|expect|date|dnt|keep-alive|user-agent|x-http-method(?:-override)?|x-method-override|(?:proxy|sec|access-control|x-forwarded|cf)-.*|forwarded|x-real-ip)$/i
const HEADER_SECRET = /auth|token|secret|password|passwd|credential|session|cookie|signature|(?:^|[-_])(?:api|app|access|private)?[-_]?key$/i
const PARAM_SECRET = /^(?:.*[_-])?(?:api_?key|access_?key|app_?secret|secret|token|password|passwd|pwd|auth|authorization|signature|session_?id|ak|sk)$/i
const LEAK = /(?:\b(?:sk-|gh[pousr]_|sb_secret_|github_pat_|eyJ|AKIA|xox[abprs]-)[a-zA-Z0-9._-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY|\bBearer\s+[a-zA-Z0-9._-]{8,})/

function fail(message) { throw Error(message) }

// 內網、本機、保留網段，以及把任意 IP 包成網域的轉址服務。瀏覽器看不到 DNS 結果，
// 所以一般網域若自己解析到內網，這裡無從得知；能從名字看出來的一律擋。
export function hostProblem(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.+$/, '')
  if (!host) return '網址裡沒有主機'
  if (host.startsWith('[') || /^[\d.]+$/.test(host)) return '不能填 IP 位址，請用對方公開的網域'
  if (!host.includes('.') || /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|private|localdomain|home\.arpa|invalid|test|onion)$/.test(host))
    return '這是本機或內網的位址，HTTP 工具只能連公開的網域'
  if (/(?:^|\.)(?:nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me|vcap\.me|lacolhost\.com|traefik\.me|localho\.st)$/.test(host))
    return '這個網域會轉到內網位址，不能使用'
  if (!/^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(host)) return '主機名稱格式不對'
  return ''
}

// 使用者貼的完整網址 → { origin, template }。主機要是固定文字，{參數} 只能出現在路徑與查詢。
export function split(raw) {
  const text = String(raw || '').trim()
  if (!/^https:\/\//i.test(text)) fail('網址要以 https:// 開頭')
  if (text.length > LIMIT.template) fail('網址太長了')
  const m = /^https:\/\/([^/?#]*)([^#]*)(#.*)?$/i.exec(text)
  if (!m || /[{}\\\s%]/.test(m[1])) fail('主機要寫死，不能放 {參數}')
  if (m[1].includes('@')) fail('網址裡不能放帳號密碼，請改用下面的「驗證方式」')
  if (m[3]) fail('網址裡不要有 # 後面那一段')
  let url
  try { url = new URL('https://' + m[1] + '/') } catch { fail('網址格式不對') }
  const bad = hostProblem(url.hostname)
  if (bad) fail(bad)
  const template = m[2].startsWith('/') ? m[2] : '/' + m[2]
  checkTemplate(template)
  return { origin: url.origin, template }
}

export function holes(template) {
  const names = []
  for (const [, name] of String(template).matchAll(HOLE)) if (!names.includes(name)) names.push(name)
  return names
}

function parts(template) {
  const at = template.indexOf('?')
  return { path: at < 0 ? template : template.slice(0, at), query: at < 0 ? '' : template.slice(at + 1) }
}

export function checkTemplate(template) {
  if (typeof template !== 'string' || !template.startsWith('/') || template.length > LIMIT.template) fail('網址格式不對')
  if (/[\\\s\u0000-\u001f\u007f#]/.test(template)) fail('網址裡有空白或不能用的符號')
  if (/[{}]/.test(template.replace(HOLE, ''))) fail('網址裡的大括號沒有成對')
  for (const name of holes(template)) if (!KEY.test(name)) fail(`參數名稱「${name || '空白'}」不能用，請用英文、數字和底線`)
  const { path, query } = parts(template)
  if (path.startsWith('//')) fail('路徑不能以 // 開頭')
  if (path.split('/').some(dots)) fail('路徑不能有 . 或 ..')
  for (const pair of query.split('&')) {
    const [k, v = ''] = pair.split('=')
    if (/[{}]/.test(k)) fail('查詢參數的名稱要寫死，{參數} 只放在等號後面')
    if (PARAM_SECRET.test(decode(k)) && v && !/^\{[^{}]+\}$/.test(v)) fail(`網址裡的「${k}」看起來是金鑰，請改用下面的「驗證方式」，才會加密`)
  }
  if (LEAK.test(template)) fail('網址裡好像有金鑰，請改用下面的「驗證方式」')
}
function decode(text) { try { return decodeURIComponent(text) } catch { return text } }
function dots(segment) { return /^(?:\.|%2e){1,2}$/i.test(segment) }

// 存檔前與每次執行前都過同一份檢查：雲端同步、匯入或手改本機資料都不能繞過。
export function clean(def) {
  const d = def && typeof def === 'object' ? def : {}
  const out = {
    name: String(d.name || '').trim(),
    title: String(d.title || '').trim().slice(0, 40),
    desc: String(d.desc || '').trim().slice(0, 400),
    method: String(d.method || 'GET').toUpperCase(),
    template: String(d.template || ''),
    params: [], headers: [], pick: [],
  }
  if (!NAME.test(out.name)) fail('工具代號要以英文字母開頭，只用英文、數字和底線（2–48 字）')
  if (!METHODS.includes(out.method)) fail('不支援這個方法')
  checkTemplate(out.template)
  if (LEAK.test(out.desc + '\n' + out.title)) fail('說明裡好像有金鑰，請拿掉')
  const rows = Array.isArray(d.params) ? d.params : []
  if (rows.length > LIMIT.params) fail(`參數最多 ${LIMIT.params} 個`)
  const inPath = holes(parts(out.template).path), inUrl = holes(out.template), seen = new Set()
  for (const p of rows) {
    const name = String(p?.name || '').trim()
    if (!KEY.test(name) || ['__proto__', 'constructor', 'prototype'].includes(name)) fail(`參數名稱「${name || '空白'}」不能用，請用英文、數字和底線`)
    if (PARAM_SECRET.test(name)) fail(`「${name}」像是金鑰。請改放到「驗證方式」，不要讓 TA 填`)
    if (seen.has(name)) fail(`參數「${name}」重複了`)
    seen.add(name)
    const type = Object.hasOwn(TYPES, p.type) ? p.type : 'string'
    const options = (Array.isArray(p.options) ? p.options : []).map((x) => String(x).trim().slice(0, 80)).filter(Boolean).slice(0, 30)
    if (LEAK.test(String(p.desc || '') + options.join())) fail('參數說明裡好像有金鑰，請拿掉')
    out.params.push({ name, type, required: !!p.required || inPath.includes(name), desc: String(p.desc || '').trim().slice(0, 160),
      ...(type === 'string' && options.length ? { options } : {}) })
  }
  for (const name of inUrl) if (!seen.has(name)) fail(`網址裡的 {${name}} 還沒設定`)
  const heads = Array.isArray(d.headers) ? d.headers : []
  if (heads.length > LIMIT.headers) fail(`標頭最多 ${LIMIT.headers} 個`)
  const used = new Set()
  for (const row of heads) {
    const k = String(row?.[0] || '').trim(), v = String(row?.[1] || '').trim()
    if (!k && !v) continue
    headerName(k)
    if (HEADER_SECRET.test(k) || LEAK.test(v)) fail(`標頭「${k}」像是憑證，請改用「驗證方式」，才會加密`)
    if (!/^[\x20-\x7e]{1,500}$/.test(v)) fail(`標頭「${k}」的內容要是英文與數字`)
    if (used.has(k.toLowerCase())) fail(`標頭「${k}」重複了`)
    used.add(k.toLowerCase())
    out.headers.push([k, v])
  }
  for (const line of (Array.isArray(d.pick) ? d.pick : []).slice(0, LIMIT.pick)) {
    const path = String(line || '').trim()
    if (!path) continue
    if (path.length > 160 || !path.split('.').every((s) => /^(?:\*|[^\s.*]{1,64})$/.test(s))) fail(`要取的欄位「${path.slice(0, 40)}」格式不對，例如 data.items.*.name`)
    out.pick.push(path)
  }
  return out
}
export function headerName(name) {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(name)) fail(`標頭名稱「${name || '空白'}」不能用`)
  if (HEADER_BLOCK.test(name)) fail(`標頭「${name}」由瀏覽器決定，不能自己填`)
  return name
}
export function cleanAll(list) {
  if (!Array.isArray(list) || !list.length) fail('還沒有任何工具')
  if (list.length > LIMIT.tools) fail(`一個服務最多 ${LIMIT.tools} 個 HTTP 工具`)
  const out = list.map(clean)
  if (new Set(out.map((d) => d.name)).size !== out.length) fail('工具代號重複了')
  return out
}

function text(name, type, value) {
  if (value == null || value === '') return undefined
  if (type === 'boolean') return typeof value === 'boolean' ? value : fail(`「${name}」要填 true 或 false`)
  if (type === 'integer' || type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value) || (type === 'integer' && !Number.isInteger(value))) fail(`「${name}」要填${TYPES[type]}`)
    return value
  }
  if (typeof value !== 'string') fail(`「${name}」要填文字`)
  if (value.length > 8000) fail(`「${name}」太長了`)
  return value
}

// → { url, init }。參數先編碼再代入，最後再驗一次主機與路徑沒有被帶走。
export function request(srv, def, args) {
  const d = clean(def)
  const base = new URL(srv.url)
  if (base.protocol !== 'https:' || base.username || base.password) fail('HTTP 工具只能連 https:// 的公開網域')
  const blocked = hostProblem(base.hostname)
  if (blocked) fail(blocked)
  const input = args && typeof args === 'object' ? args : {}
  const known = new Map(d.params.map((p) => [p.name, p]))
  for (const k of Object.keys(input)) if (!known.has(k)) fail(`沒有「${k}」這個參數`)
  const value = new Map()
  for (const p of d.params) {
    const v = text(p.name, p.type, Object.hasOwn(input, p.name) ? input[p.name] : undefined)
    if (v === undefined) { if (p.required) fail(`還沒填「${p.name}」`); continue }
    if (p.options && !p.options.includes(v)) fail(`「${p.name}」只能是：${p.options.join('、')}`)
    value.set(p.name, v)
  }
  const { path, query } = parts(d.template)
  const segment = path.split('/').map((part) => {
    const filled = part.replace(HOLE, (_, name) => {
      const v = String(value.get(name))
      if (/[\u0000-\u001f\u007f/\\]/.test(v)) fail(`「${name}」會放進網址路徑，不能有斜線或換行`)
      return encodeURIComponent(v)
    })
    // {a}{b} 拼起來也可能變成 ..，所以看代入之後的整段。
    if (dots(filled)) fail('網址路徑不能是 . 或 ..')
    return filled
  }).join('/')
  const pairs = query.split('&').filter(Boolean).flatMap((pair) => {
    const names = holes(pair)
    if (names.some((n) => !value.has(n))) return []     // 沒填的選填參數，整組不送
    return [pair.replace(HOLE, (_, name) => encodeURIComponent(String(value.get(name))))]
  })
  const inUrl = new Set(holes(d.template))
  const rest = d.params.filter((p) => !inUrl.has(p.name) && value.has(p.name))
  const bodyless = d.method === 'GET' || d.method === 'DELETE'
  if (bodyless) for (const p of rest) pairs.push(encodeURIComponent(p.name) + '=' + encodeURIComponent(String(value.get(p.name))))
  const headers = { Accept: 'application/json, text/plain;q=0.9, */*;q=0.5' }
  for (const [k, v] of d.headers) headers[k] = v
  const secret = String(srv.auth || '')
  if (srv.authType === 'query' && secret) pairs.push(encodeURIComponent(srv.authName) + '=' + encodeURIComponent(secret))
  const url = new URL(base.origin + segment + (pairs.length ? '?' + pairs.join('&') : ''))
  if (url.origin !== base.origin || url.hash || url.username || url.password || url.pathname.split('/').length !== segment.split('/').length)
    fail('參數改變了網址的主機或路徑，沒有送出')
  if (url.href.length > 16000) fail('網址太長了，沒有送出')
  if (secret && srv.authType === 'bearer') headers.Authorization = /^(Bearer|Basic|Token)\s/i.test(secret) ? secret : 'Bearer ' + secret
  else if (secret && srv.authType === 'apikey') headers['X-API-Key'] = secret
  else if (secret && srv.authType === 'header') headers[headerName(String(srv.authName || ''))] = secret
  const init = { method: d.method, headers, mode: 'cors', credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer' }
  if (!bodyless) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(Object.fromEntries(rest.map((p) => [p.name, value.get(p.name)])))
  }
  return { url: url.href, init, method: d.method, host: base.host }
}

// 只走自己有的欄位；* 代表清單裡的每一筆。
export function pick(data, paths) {
  if (!paths.length) return data
  const walk = (value, keys) => {
    if (!keys.length) return value
    if (value == null || typeof value !== 'object') return undefined
    const [head, ...tail] = keys
    if (head === '*') {
      const all = (Array.isArray(value) ? value : Object.values(value)).slice(0, 200).map((v) => walk(v, tail)).filter((v) => v !== undefined)
      return all.length ? all : undefined
    }
    return Object.hasOwn(value, head) ? walk(value[head], tail) : undefined
  }
  const out = Object.create(null)
  for (const path of paths) {
    const v = walk(data, path.split('.'))
    if (v !== undefined) out[path] = v
  }
  return { ...out }
}

// 對方的回應 → 和 MCP 工具一樣的 { ok, text, content, structured }
export function result(def, reply) {
  const { status, type = '', body = '' } = reply
  const wrap = (ok, text, structured = null) => {
    const cut = text.length > LIMIT.text ? text.slice(0, LIMIT.text) + '\n…（太長，後面省略）' : text
    return { ok, text: cut, content: [{ type: 'text', text: cut }], structured, raw: null }
  }
  if (status < 200 || status >= 300) {
    const why = status === 401 || status === 403 ? '對方不收這把金鑰，或你的帳號沒有權限'
      : status === 404 ? '對方說沒有這個位址或資料' : status === 429 ? '對方說太頻繁了，等一下再試'
      : status >= 500 ? '對方的服務出錯了' : '對方沒有接受這次請求'
    return wrap(false, `${why}（HTTP ${status}）${/json|text\/plain/i.test(type) && body ? '\n' + body.slice(0, 500) : ''}`)
  }
  if (!body.trim()) return wrap(true, `完成，對方沒有回內容（HTTP ${status}）`)
  let data
  if (/json/i.test(type) || /^\s*[[{]/.test(body)) try { data = JSON.parse(body) } catch { /* 當成文字 */ }
  if (data === undefined) {
    if (type && !/^text\/|json|xml|yaml|csv/i.test(type)) return wrap(false, `對方回的是 ${type.split(';')[0].slice(0, 60)}，HTTP 工具只看得懂文字和 JSON`)
    if (def.pick?.length) return wrap(false, '對方回的不是 JSON，取不到指定的欄位')
    return wrap(true, body)
  }
  const got = pick(data, def.pick || [])
  if (def.pick?.length && !Object.keys(got).length) return wrap(false, `回應裡沒有這些欄位：${def.pick.join('、')}`)
  return wrap(true, JSON.stringify(got, null, 2), got && typeof got === 'object' && !Array.isArray(got) ? got : null)
}

// 瀏覽器分不出「被跨網域規則擋下」和「網路不通」，所以兩個都寫。
export function unreachable(host, method) {
  return method === 'GET'
    ? `連不上 ${host}。多半是對方不允許網頁直接連（跨網域限制），也可能是網路不通或對方轉了址。餘溫不會替你轉送，這個服務在瀏覽器裡就是用不了。`
    : `沒有收到 ${host} 的回應。可能是對方不允許網頁直接連（跨網域限制），也可能已經收到請求。先到對方那邊看一下結果，不要馬上重送。`
}

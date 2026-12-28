// 捷徑挑選格（WARMTH DESK）：主畫面「＋」面板與「我的 → 桌面與捷徑」共用。
// 這裡只負責「想加哪些、想移除哪些」，真正改排版的是用它的那一頁。資料來源只有 os/desk.js。
import '../i18n.js'

const D = () => window.WarmthDesk
export const T = (k, vars) => {
  const s = window.WarmthI18n.t('desk.' + k)
  return vars ? s.replace(/\{(\w+)\}/g, (_, x) => vars[x]) : s
}
export function el(tag, cls, text) {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (text != null) n.textContent = text
  return n
}
const NS = 'http://www.w3.org/2000/svg'
export function svg(d, size = 24, width = 1.6) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path')
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v)
  p.setAttribute('d', d)
  s.append(p)
  return s
}
/** 圖示磚：自己做的 App 用它的圖，其他用線稿 */
export function tile(it, size = 26) {
  const box = el('span', 'dk-ic')
  if (it.img) { const i = new Image(); i.src = it.img; i.alt = ''; i.draggable = false; box.append(i) } else box.append(svg(it.d, size))
  return box
}
export function css() {
  if (document.getElementById('dk-css')) return
  const l = document.createElement('link')
  l.id = 'dk-css'; l.rel = 'stylesheet'; l.href = new URL('desk.css', import.meta.url).href
  document.head.append(l)
}
export const button = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; if (run) b.addEventListener('click', run); return b }
const CHECK = 'M6.5 12.5l3.6 3.6 7.4-8'
const fold = (s) => (window.top.WarmthSearch?.fold || ((x) => x.normalize('NFKC').toLowerCase()))(String(s))

/** host 裡畫出搜尋、分類、圖示格。on＝目前在桌面上的 id；change(add, del) 每次勾選都會呼叫 */
export function picker(host, on, change) {
  css()
  const now = new Set(on), want = new Set(on)
  let group = 'pick', q = ''
  const bar = el('label', 'dk-q'), input = el('input')
  input.type = 'search'; input.placeholder = T('search'); input.setAttribute('aria-label', T('search')); input.autocomplete = 'off'
  bar.append(svg('M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4 4', 17, 1.7), input)
  const chips = el('div', 'dk-chips'), grid = el('div', 'dk-grid'), none = el('p', 'dk-none', T('none'))
  chips.setAttribute('role', 'group')
  const groups = D().groups()
  const diff = () => [[...want].filter((x) => !now.has(x)), [...now].filter((x) => !want.has(x))]
  function draw() {
    const seen = new Set(), key = fold(q.trim())
    for (const c of chips.children) c.setAttribute('aria-pressed', String(!key && c.dataset.g === group))
    chips.hidden = !!key
    const ids = key ? groups.flatMap((g) => g[2]) : (groups.find((g) => g[0] === group) || groups[0])[2]
    const list = ids.filter((id) => !seen.has(id) && seen.add(id)).map((id) => D().item(id)).filter((it) => it && (!key || fold(it.n + ' ' + it.n0 + ' ' + it.k).includes(key)))
    if (key) {
      // 名稱優先，只有關鍵字符合時，直達功能的捷徑排在整個 App 前面。同級保留原本順序。
      const rank = (it) => {
        const names = [fold(it.n), fold(it.n0)]
        if (names.includes(key)) return 0
        if (names.some(n => n.includes(key))) return 1
        return D().isShortcut(it.id) ? 2 : 3
      }
      list.sort((a, b) => rank(a) - rank(b))
    }
    grid.replaceChildren(...list.map((it) => {
      const b = button('dk-app'), mark = el('i', 'dk-ck')
      b.dataset.id = it.id
      b.setAttribute('aria-pressed', String(want.has(it.id)))
      mark.append(svg(CHECK, 14, 2.6))
      const box = tile(it); box.append(mark)
      b.append(box, el('b', '', it.n))
      return b
    }))
    none.hidden = list.length > 0
  }
  for (const [g, zh] of groups) {
    const c = button('dk-chip', T('g.' + g) || zh, () => { group = g; draw(); grid.parentElement.scrollTop = 0; c.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }) })
    c.dataset.g = g
    chips.append(c)
  }
  input.addEventListener('input', () => { q = input.value; draw() })
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.dk-app')
    if (!b) return
    const id = b.dataset.id
    want.has(id) ? want.delete(id) : want.add(id)
    b.setAttribute('aria-pressed', String(want.has(id)))
    change(...diff())
  })
  const box = el('div', 'dk-scroll')
  box.append(grid, none)
  host.append(bar, chips, box)
  draw()
  return { diff, box, sync(ids) { now.clear(); want.clear(); for (const x of ids) { now.add(x); want.add(x) } draw(); change([], []) } }
}
/** 「已選擇 2 個，移除 1 個」 */
export const count = (add, del) => T('n', { n: add.length }) + (del.length ? T('comma') + T('rm', { n: del.length }) : '')

/** 組合包還沒取得：說一聲在哪裡拿（裡面的 App 這時候挑不到）。before＝離開前要先做的事 */
export function packTip(box, before) {
  const D = window.WarmthDesk, got = D.got()
  for (const k of Object.keys(D.PACKS)) {
    if (D.PACKS[k].every((id) => got.includes(id))) continue
    const row = el('div', 'dk-tip dk-pack')
    row.append(el('span', '', T('pack.tip')), button('dk-link', T('pack.go'), () => { before?.(); window.WOS.go('Market.html#' + k) }))
    box.append(row)
  }
}

/** 下方的一行提示，可以帶一顆按鈕（復原） */
export function snack(text, label, run, ms) {
  css()
  document.querySelector('.dk-snack')?.remove()
  document.dispatchEvent(new Event('wos:library'))   // 主畫面的「聊天在這裡」會蓋住「復原」，先收起來
  const s = el('div', 'dk-snack'), bye = () => { s.classList.add('out'); setTimeout(() => s.remove(), 200) }
  s.setAttribute('role', 'status')
  s.append(el('span', '', text))
  if (label) s.append(button('', label, () => { run(); bye() }))
  document.body.append(s)
  setTimeout(bye, ms || (label ? 6500 : 2600))
}

// 主畫面「＋」的面板：捷徑｜小組件。按「＋」才載入（home-library.js 的 openDesk）。
// 捷徑一次選好再套用，套用後可以復原；移除只拿掉圖示，功能與資料都在。
import { T, el, svg, button, css, picker, count, snack } from './picker.mjs'

let live
export function open(inst, W, tab) {
  live?.close()
  document.querySelector('.dk-snack')?.remove()
  document.dispatchEvent(new Event('wos:library'))   // 「想和 TA 說說話」先收起來，不蓋在面板上
  css()
  const D = window.WarmthDesk, wrap = el('div', 'dk')
  wrap.hidden = true
  document.body.append(wrap)
  const sheet = W.ui.sheet(wrap, { prefix: 'dk', exitMs: 220 })
  sheet.open('', '', T('dialog'))
  const panel = wrap.querySelector('.dk-sheet'), body = wrap.querySelector('.dk-sbody')

  const head = el('header', 'dk-head'), x = button('wk-round', '', close)
  x.setAttribute('aria-label', T('close'))
  x.append(svg('M6.5 6.5l11 11M17.5 6.5l-11 11', 18, 1.8))
  head.append(el('h3', '', T('title')), x)
  const seg = el('div', 'wk-seg'), tabs = [['sc', T('tab.sc')], ['w', T('tab.w')]].map(([k, n]) => {
    const b = button('', n, () => show(k)); b.setAttribute('role', 'tab'); b.dataset.k = k; seg.append(b); return b
  })
  seg.setAttribute('role', 'tablist')
  const sc = el('div', 'dk-pane'), wg = el('div', 'dk-pane dk-wg'), foot = el('footer', 'dk-foot')
  body.append(head, seg, sc, wg)
  panel.append(foot)

  const note = el('span', 'dk-n'), go = button('wk-btn', T('apply'), () => {
    const [add, del] = pick.diff(), was = inst.deskApply(add, del)
    close()
    snack(T('done'), T('undo'), () => inst.deskUndo(was))
  })
  const pick = picker(sc, D.ids(inst.state), (add, del) => { note.textContent = count(add, del); go.disabled = !(add.length + del.length) })
  // 組合包還沒取得：說一聲在哪裡拿（裡面的 App 這時候挑不到）
  const packs = Object.keys(D.PACKS).filter((k) => D.PACKS[k].some((id) => !D.got().includes(id)))
  for (const k of packs) {
    const row = el('p', 'dk-tip dk-pack'); row.append(el('span', '', T('pack.tip')), button('dk-link', T('pack.go'), () => { close(); W.go('Market.html#' + k) }))
    pick.box.append(row)
  }
  pick.box.append(el('p', 'dk-tip', T('keep')), button('dk-link', T('reset'), ask))
  const plain = () => { foot.classList.remove('ask'); foot.replaceChildren(note, go) }
  function ask() {
    foot.classList.add('ask')
    foot.replaceChildren(el('span', 'dk-n', T('reset.ask')), button('wk-btn-ghost', T('cancel'), plain), button('wk-btn', T('reset.go'), () => {
      const was = inst.deskReset()
      close()
      snack(T('reset.done'), T('undo'), () => inst.deskUndo(was))
    }))
    foot.lastChild.focus({ preventScroll: true })
  }
  note.textContent = count([], []); go.disabled = true
  plain()

  let drawn = false
  function widgets() {
    if (drawn) return
    drawn = true
    wg.append(...inst.wlibVals().map((q) => {
      const row = el('div', 'dk-w'), ic = el('span', 'dk-ic'), txt = el('span', 'dk-t'), sz = el('span', 'dk-sz')
      ic.append(svg(q.ic, 22))
      txt.append(el('b', '', q.n), el('small', '', q.cnt || q.d))
      for (const z of q.sizes) { const b = button('', z.n, () => { close(); z.go() }); b.setAttribute('aria-label', q.n + ' ' + z.n); sz.append(b) }
      row.append(ic, txt, sz)
      return row
    }))
  }
  function show(k) {
    for (const b of tabs) b.setAttribute('aria-selected', String(b.dataset.k === k))
    sc.hidden = foot.hidden = k === 'w'; wg.hidden = k !== 'w'
    if (k === 'w') widgets()
  }
  function close() {
    if (live?.wrap !== wrap) return
    live = null
    inst.setState({ libOn: false })
    sheet.close()
    setTimeout(() => wrap.remove(), 260)
  }
  wrap.addEventListener('click', (e) => { if (e.target.dataset.a === 'close') close() })
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); close() } })
  live = { wrap, close }
  inst.setState({ libOn: true })
  show(tab === 'w' ? 'w' : 'sc')
}
export const close = () => live?.close()

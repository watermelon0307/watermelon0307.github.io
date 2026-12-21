import { $, icon } from '../common.js'
import desk from './desk.html'

const main = document.querySelector('main')
const compact = matchMedia('(max-width:1100px), (max-height:610px)')
export function createDock() {
  const panel = $('proDock')
  panel.innerHTML = desk
  const buttons = Array.from($('proTools').children)
  const screens = Array.from(panel.querySelectorAll('[data-screen]'))
  let open = false,
    active = false,
    hasModel = false,
    screen = 'camera',
    floating = false
  let width = 0,
    remembered,
    previous
  const floatingStyles = ['left', 'top', 'height', 'width']
  function layout() {
    const small = compact.matches
    panel.hidden = !active || !open
    $('scope').hidden = !active || !hasModel
    $('dockSwitch').hidden = !active
    $('dockSwitch').setAttribute('aria-expanded', String(open))
    $('dockSwitch').querySelector('span').textContent = open ? (small ? '監看' : '收合') : '控制台'
    main.classList.toggle('faceLab', active)
    main.classList.toggle('proFolded', !open)
    $('capturePanel').classList.toggle('smallDesk', active && small && open)
    if (active && small) {
      if (panel.parentElement !== $('capturePanel'))
        $('capturePanel').insertBefore(panel, $('captureActions'))
      if ($('scope').parentElement !== $('mobileScope')) $('mobileScope').append($('scope'))
    } else {
      if (panel.parentElement !== main) main.insertBefore(panel, $('inspector'))
      if ($('scope').parentElement !== main) main.insertBefore($('scope'), panel)
    }
    $('screenChoice').hidden = !small || !hasModel
    $('proTools').hidden = small || !hasModel
    $('proEmpty').hidden = hasModel
    panel.classList.toggle('floating', floating && !small && active && open)
    main.classList.toggle('floatingDesk', floating && !small && active && open)
    $('undock').innerHTML = icon(floating ? 'dock' : 'panels-right-bottom')
    const label = floating ? '還原停靠' : '浮動控制台，拖曳標題移動'
    $('undock').title = label
    $('undock').setAttribute('aria-label', label)
    if (panel.classList.contains('floating')) {
      const at = remembered || {
        top: 80,
        left: innerWidth - 396,
        width: 363,
        height: Math.min(innerHeight - 145, 688),
      }
      const w = Math.min(at.width, innerWidth - 20),
        h = Math.min(at.height, innerHeight - 35)
      Object.assign(panel.style, {
        width: w + 'px',
        height: h + 'px',
        left: Math.min(Math.max(6, at.left), innerWidth - w - 6) + 'px',
        top: Math.min(Math.max(6, at.top), innerHeight - h - 6) + 'px',
      })
    } else for (const k of floatingStyles) panel.style.removeProperty(k)
    if (width) main.style.setProperty('--proW', Math.min(width, Math.max(308, innerWidth * 0.36)) + 'px')
    if (active && open && !small && !floating) announceSize(panel.offsetWidth)
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.tool === screen))
    for (const el of screens) el.hidden = !hasModel || el.dataset.screen !== screen
    $('screenChoice').value = screen
  }
  function select(name, reset = true) {
    screen = name
    open = true
    layout()
    if (reset) $('proScroll').scrollTop = 0
  }
  function toggle() {
    if (!active) return
    if (floating && open) remembered = panel.getBoundingClientRect()
    open = !open
    layout()
  }
  buttons.forEach((b) => {
    $('screenChoice').append(new Option(b.textContent.trim(), b.dataset.tool))
    b.onclick = () => select(b.dataset.tool)
  })
  panel.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => select(b.dataset.go)))
  $('screenChoice').onchange = (e) => select(e.target.value)
  $('dockSwitch').onclick = $('closeDesk').onclick = toggle
  $('undock').onclick = () => {
    if (floating) remembered = panel.getBoundingClientRect()
    floating = !floating
    layout()
  }
  const grip = $('dockGrip')
  const adjust = $('dockSizer')
  function announceSize(value) {
    adjust.setAttribute('aria-valuemax', String(Math.round(innerWidth * 0.36)))
    adjust.setAttribute('aria-valuenow', String(value))
    adjust.setAttribute('aria-valuetext', value + ' 像素')
  }
  function resize(n) {
    width = Math.round(Math.min(Math.max(308, n), innerWidth * 0.36))
    main.style.setProperty('--proW', width + 'px')
    announceSize(width)
  }
  adjust.onkeydown = (e) => {
    if (e.key === 'Home' || e.key === 'End') {
      e.stopPropagation()
      e.preventDefault()
      resize(e.key === 'Home' ? 308 : innerWidth * 0.36)
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.stopPropagation()
      e.preventDefault()
      resize(panel.offsetWidth + (e.key === 'ArrowLeft' ? 12 : -12))
    }
  }
  for (const el of [grip, adjust]) {
    let start
    el.onpointerdown = (e) => {
      if (e.button !== 0 || compact.matches || !active || (el === grip && !floating)) return
      e.preventDefault()
      start = { x: e.clientX, y: e.clientY, r: panel.getBoundingClientRect() }
      el.setPointerCapture(e.pointerId)
    }
    el.onpointermove = (e) => {
      if (!start || !el.hasPointerCapture(e.pointerId)) return
      const { x, y, r } = start
      if (el === adjust) {
        resize(r.width + x - e.clientX)
        return
      }
      panel.style.left = Math.min(innerWidth - r.width - 5, Math.max(5, r.left + e.clientX - x)) + 'px'
      panel.style.top = Math.min(innerHeight - r.height - 5, Math.max(5, r.top + e.clientY - y)) + 'px'
    }
    el.onlostpointercapture = () => {
      start = null
      if (floating) remembered = panel.getBoundingClientRect()
    }
  }
  addEventListener('resize', () => {
    if (active) {
      if (floating && panel.classList.contains('floating')) remembered = panel.getBoundingClientRect()
      layout()
    }
  })
  compact.addEventListener('change', () => {
    if (active) {
      open = !compact.matches
      layout()
    }
  })
  $('rightToggle').addEventListener(
    'click',
    (e) => {
      if (!active) return
      e.stopImmediatePropagation()
      select('scene')
    },
    true,
  )
  function mounted(on, model) {
    hasModel = !!model
    if (on === active) {
      if (active) layout()
      return
    }
    active = on
    $('labLaunch').setAttribute('aria-pressed', String(on))
    if (on) {
      main.classList.remove('focus')
      previous = { parent: $('detailPanel').parentElement }
      $('captureOptions').insertBefore($('detailPanel'), $('captureTuning'))
      $('labScene').append($('lightPanel'), $('backgroundPanel'))
      screen = hasModel ? 'camera' : 'model'
      open = !compact.matches
      $('proScroll').scrollTop = 0
    } else {
      previous?.parent.append($('detailPanel'), $('lightPanel'), $('backgroundPanel'))
      open = false
      floating = false
    }
    layout()
    if (!on) main.classList.remove('proFolded', 'floatingDesk')
  }
  return {
    mounted,
    select,
    toggle,
    get screen() {
      return screen
    },
    get open() {
      return active && open
    },
  }
}

import { $, buttons, select, icon } from './common.js'

const main = document.querySelector('main')
const phone = matchMedia('(max-width:760px)')
const tablet = matchMedia('(max-width:980px)')
const tools = document.querySelector('.viewportTop')
const footer = document.querySelector('footer')
const nav = document.querySelector('nav')

function sync() {
  const classes = main.classList
  const focused = classes.contains('focus')
  const openLeft = classes.contains('showLeft')
  const openRight = classes.contains('showRight')
  const editing = !$('editor').hidden
  const left =
    !focused &&
    !classes.contains('faceMode') &&
    (phone.matches ? openLeft : !classes.contains('hideLeft') && !openRight)
  const right = !focused && (tablet.matches ? openRight : !classes.contains('hideRight'))
  $('sheetTitle').textContent = editing ? '角色編輯' : '創作生成'
  $('leftToggle').setAttribute('aria-expanded', String(left))
  $('rightToggle').setAttribute('aria-expanded', String(right))
  $('rightToggle').classList.toggle('active', tablet.matches && right)
  $('expand').setAttribute('aria-pressed', String(focused))
  $('expand').title = focused ? '離開專注模式 (F)' : '專注模式 (F)'
  $('expand').setAttribute('aria-label', $('expand').title)
  $('expand').innerHTML = icon(focused ? 'minimize' : 'maximize')
  $('viewport').inert = phone.matches && openLeft
  for (const [id, selected] of [
    ['createTab', !editing],
    ['editTab', editing],
  ]) {
    const button = $(id)
    const active = selected && !openRight && !classes.contains('faceMode')
    button.classList.toggle('active', active && (!phone.matches || openLeft))
    button.setAttribute('aria-pressed', String(active && left))
    if (phone.matches) button.setAttribute('aria-expanded', String(active && left))
    else button.removeAttribute('aria-expanded')
  }
}
// Model loads and tab changes can open/close a panel without a button press.
new MutationObserver(sync).observe(main, { attributes: true, attributeFilter: ['class'] })
new MutationObserver(sync).observe($('editor'), { attributes: true, attributeFilter: ['hidden'] })

export function clearPanels() {
  const previous = main.querySelector('.left:focus-within, .right:focus-within')
  main.classList.remove('focus', 'showLeft', 'showRight')
  if (previous && phone.matches) {
    $(previous === $('inspector') ? 'rightToggle' : $('creation').hidden ? 'editTab' : 'createTab').focus({
      preventScroll: true,
    })
  }
}
function togglePanel(side) {
  const compact = side === 'Left' ? phone : tablet
  if (side === 'Left' && main.classList.contains('showRight')) {
    main.classList.remove('showRight', 'hideLeft')
    return
  }
  if (main.classList.contains('focus')) {
    main.classList.remove('focus', 'hide' + side)
    if (!compact.matches) return
  }
  if (compact.matches) {
    main.classList.remove('show' + (side === 'Left' ? 'Right' : 'Left'))
    main.classList.toggle('show' + side)
  } else main.classList.toggle('hide' + side)
}
$('leftToggle').onclick = () => togglePanel('Left')
$('rightToggle').onclick = () => togglePanel('Right')
$('closeLeft').onclick = $('closeRight').onclick = clearPanels
main.onclick = (event) => {
  if (event.target === main) clearPanels()
}
$('expand').onclick = () => {
  main.classList.remove('showLeft', 'showRight')
  main.classList.toggle('focus')
}

function section(i) {
  select('sceneTabs', i)
  const scroll = document.querySelector('#inspector .scroll')
  Array.from(scroll.children).forEach((node, k) => node.classList.toggle('selected', i === k))
  scroll.scrollTop = 0
}
buttons('sceneTabs', section)
section(2)
function arrange() {
  main.classList.remove('showLeft', 'showRight', 'hideLeft', 'hideRight')
  // Keep the same controls and keyboard order when switching between dock and toolbar.
  if (phone.matches) {
    nav.insertBefore($('rightToggle'), $('assets'))
    nav.append($('tasks'))
  } else {
    tools.append($('rightToggle'))
    footer.prepend($('tasks'))
  }
  $('rightToggle').innerHTML =
    icon(phone.matches ? 'sliders-horizontal' : 'panel-right') + '<span>場景設定</span>'
  sync()
}
for (const query of [phone, tablet]) query.addEventListener('change', arrange)
arrange()

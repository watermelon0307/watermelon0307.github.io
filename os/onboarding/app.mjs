import {
  languages,
  preferences,
  prefsKey,
  registry,
  progress,
  read,
  write,
  entranceKey,
  completionKey,
  status,
  version,
  changesSince,
} from './engine.mjs'
import {
  animate,
  launchLogo,
  openSheet,
  closeSheet,
  finishLocal,
  finishHome,
  pageTransition,
  makeDeck,
  practiceTransition,
  replyMotion,
  focusMask,
  reduced,
  stopAnimations,
} from './motion.mjs'
import { miniPage, mountMini } from './mini.mjs'
import { createSandbox } from './sandbox.mjs'
import { brand, icon } from './icons.mjs'

const $ = (s) => document.querySelector(s)
const main = $('#guide'),
  sheet = $('#sheet')
const embedded = window !== parent && !!window.WOS?.live
const prefs = preferences()
const dark = matchMedia('(prefers-color-scheme: dark)')
let lang = read('warmth.lang')
if (!Object.hasOwn(languages, lang)) {
  const hostLang = embedded ? parent.WarmthI18n?.lang?.() : null
  lang = Object.hasOwn(languages, hostLang) ? hostLang : 'zh-Hant'
}
const packs = new Map()
const load = async (file) => {
  const url = new URL(file + '.json', import.meta.url)
  const jobs = document.getElementById('lesson-requests')?.jobs
  const early = jobs?.get(url.href)
  jobs?.delete(url.href)
  const res = await (early || fetch(url))
  if (!res.ok) throw Error(file)
  return res.json()
}
function pack(code) {
  if (!packs.has(code))
    packs.set(
      code,
      load(code).catch((e) => {
        packs.delete(code)
        throw e
      }),
    )
  return packs.get(code)
}
let book,
  log,
  strings,
  screen = '',
  page = '',
  query = '',
  practice = {},
  resumeFrom = '',
  audio,
  sample
const t = (k) => strings[k] || k
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
const pad = (n) => String(n).padStart(2, '0')
const button = (action, label, cls = '', extra = '') =>
  `<button type="button" data-do="${action}" class="${cls}" ${extra}>${label}</button>`
const round = (action, glyph, key = action) =>
  button(
    action,
    icon(glyph),
    'round',
    `aria-label="${t(key)}"` + (key === 'sound' ? ' aria-pressed="' + prefs.sound + '"' : ''),
  )
const langBtn = () =>
  button(
    'lang',
    icon('globe', 18) + '<span>' + languages[lang] + '</span>' + icon('down', 15),
    'lang',
    `aria-label="${languages[lang]} · ${t('lang')}"`,
  )
const back = () => round('back', 'back')
const primary = (action, label = action, arrow = true) =>
  button(action, t(label) + (arrow ? icon('arrow', 20) : ''), 'primary')
const skip = () => button('skip', t('skip'), 'quiet')
function header(left, title = '', right = langBtn()) {
  const tag = ['desktop', 'exercise', 'settings', 'assistant'].includes(screen) ? 'h1' : 'div'
  return `<header>${left}${title ? '<' + tag + ' class="heading">' + title + '</' + tag + '>' : ''}${right}</header>`
}
const orbit = () =>
  `<div class="orbit" aria-hidden="true"><i class="halo"><b></b><i></i></i><i class="halo second"></i><img src="onboarding/world.webp" alt="" fetchpriority="high"><i class="halo front"></i><i class="star a"></i><i class="star b"></i><i class="star c"></i></div>`
const embleme = (name, app = '') => `<div class="orb-icon" data-app="${app}">${icon(name, 70)}</div>`
const entry = (act, glyph, title, side = '', extra = '') =>
  button(
    act,
    `<span class="tile">${icon(glyph)}</span><span>${title}</span><small>${side}</small>${icon('right', 17)}`,
    'entry',
    extra,
  )
const toggle = (k) =>
  button('toggle:' + k, `<span>${t(k)}</span><i></i>`, 'toggle', `role="switch" aria-checked="${prefs[k]}"`)
const themeRow = () =>
  `<div class="themes">${['light', 'dark', 'auto'].map((k) => button('theme:' + k, icon(k, 27) + t(k), 'glass', `aria-pressed="${prefs.theme === k}"`)).join('')}</div>`
const introButtons = () => button('skip', t('skipAll'), 'quiet')
let statusTimer
function notify(message) {
  const region = $('#status')
  region.textContent = message
  clearTimeout(statusTimer)
  statusTimer = setTimeout(() => {
    region.textContent = ''
  }, 3400)
}
function apply() {
  document.documentElement.lang = lang
  document.documentElement.classList.toggle(
    'dark',
    prefs.theme === 'dark' || (prefs.theme === 'auto' && dark.matches),
  )
  document.querySelector('meta[name=theme-color]').content = document.documentElement.classList.contains('dark')
    ? '#25243d'
    : '#e6e5fa'
  document.documentElement.classList.toggle(
    'reduce',
    prefs.reduce || read('warmth.lowpower') === '1' || read('yw_fx') === 'lite',
  )
  const low =
    read('warmth.lowpower') === '1' || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2
  document.documentElement.classList.toggle('lite', low)
  if (reduced()) stopAnimations()
  document.body.classList.toggle('plain', prefs.wall === 'plain')
}
dark.addEventListener('change', apply)
function persist() {
  if (!write(prefsKey, JSON.stringify(prefs))) notify(t('lost'))
  apply()
}
function feedback() {
  if (prefs.haptic) navigator.vibrate?.(8)
  if (!prefs.sound) return
  try {
    audio ??= new AudioContext()
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      at = audio.currentTime
    osc.frequency.value = 740
    gain.gain.setValueAtTime(0.036, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.19)
    osc.connect(gain).connect(audio.destination)
    osc.start()
    osc.stop(at + 0.2)
  } catch {}
}
// A locale may still be loading when another choice is tapped, the
// sheet is dismissed, or the guide leaves the foreground. Keep the pack
// in the cache, but only its latest, still-visible selection may commit.
let languagePick
function cancelLanguage() {
  languagePick?.button.removeAttribute('aria-busy')
  languagePick = null
}
function dismiss() {
  cancelLanguage()
  closeSheet(sheet)
}
async function chooseLanguage(code, button) {
  if (!Object.hasOwn(languages, code) || !sheet.open || sheet.dataset.closing ||
      !sheet.contains(button) || languagePick?.button === button) return
  cancelLanguage()
  const pick = { button }
  languagePick = pick
  button.setAttribute('aria-busy', 'true')
  const current = () => languagePick === pick && sheet.open && !sheet.dataset.closing &&
    sheet.contains(button) && window.WOS?.isCurrentProfile?.() !== false
  let next
  try {
    next = await pack(code)
    if (!current()) return
  } catch {
    if (current()) {
      dismiss()
      notify(t(navigator.onLine ? 'retryText' : 'offline'))
    }
    return
  } finally {
    if (languagePick === pick) cancelLanguage()
  }
  lang = code
  strings = next
  const saved = write('warmth.lang', lang)
  apply()
  refresh()
  if (!saved) notify(t('lost'))
}
function dialog(title, html) {
  cancelLanguage()
  delete sheet.dataset.closing
  sheet.innerHTML = `<div class="band"><h2 id="modalTitle">${title}</h2>${round('close', 'close')}</div>${html}`
  sheet.setAttribute('aria-labelledby', 'modalTitle')
  if (!sheet.open) sheet.showModal()
  openSheet(sheet)
}
let miniGuide
function startMini(step = 0) {
  clearPractice()
  log.track('mini', step)
  show('mini')
}
function mini() {
  return miniPage(t, button, round, skip)
}
function welcome() {
  if (launchPreview)
    return (
      header(brand, '', button('endPreview', t('exitPreview'), 'glass')) +
      `<div class="hero">${orbit()}<div class="copy"><h1>${t('welcome')}</h1><p>${t('intro')}</p></div></div>`
    )
  const title = log.state.current ? t('resume') : t('explore')
  return (
    header(
      brand,
      '',
      `<div class="cluster">${round('toggle:sound', prefs.sound ? 'on' : 'off', 'sound')}${langBtn()}</div>`,
    ) +
    `<div class="hero">${orbit()}<div class="copy"><h1>${t('welcome')}</h1><p>${t('intro')}</p></div>
    <div class="actions">${button(log.state.current ? 'resume' : 'setup', title + icon('arrow', 21), 'primary')}${introButtons()}</div></div>`
  )
}
function setup() {
  return (
    header(back(), '', skip()) +
    `<div class="center wizard">
  <div class="intro"><h1>${t('setup')}</h1><p>${t('choose')}</p></div>
  ${themeRow()}
  <div class="glass rows">
    ${entry('lang', 'globe', t('lang'), languages[lang])}
    ${entry('wall', 'desk', t('wall'), t(prefs.wall))}
    ${toggle('reduce')}${toggle('hints')}
  </div>
  <div class="actions">${embedded ? primary('live', 'live') : ''}${primary('practice:role', 'start')}${button('tour', t('full') + ' · 12', 'secondary')}${button('assistant', t('assistant'), 'quiet')}</div></div>`
  )
}
function complete() {
  const feature =
    {
      role: 'role',
      chat: 'chat',
      memory: 'memory',
      wallet: 'wallet',
      world: 'world',
      folder: 'desk',
      life: 'life',
      autoFlow: 'autoFlow',
    }[page] || 'book'
  const target =
    {
      chat: 'chat',
      role: 'chat',
      memory: 'memory',
      world: 'neon',
      life: 'chizu',
      wallet: 'wallet',
      book: 'me',
    }[feature] || 'me'
  const shortcuts = [
    ['role', 'practice:role', 'role'],
    ['chat', 'assistant', 'assistant'],
    ['memory', 'practice:memory', 'memory'],
    ['book', 'center', 'guide'],
  ]
  if (!shortcuts.some(([id]) => id === feature)) shortcuts.splice(2, 1, [feature, 'practice:' + page, feature])
  const dock = embedded
    ? ''
    : `<div class="glass guide-dock">${shortcuts.map(([id, action, label]) => button(action, icon(id, 26), '', 'aria-label="' + t(label) + '"' + (id === feature ? ' data-destination' : ''))).join('')}</div>`
  return (
    header(brand, '', langBtn()) +
    `<div class="center"><div class="intro">
    ${embleme(embedded ? feature : 'check', target)}<h1>${t('complete')}</h1><p>${t('ready')}</p></div>
    <div class="actions">${primary('exit', 'enter')}${embedded ? button('center', icon('book') + t('guide'), 'secondary') + button('assistant', t('assistant'), 'quiet') : ''}</div></div>${dock}`
  )
}

let sandbox,
  cleanup = () => {},
  stopReply = () => {},
  deck,
  previousMask,
  preview = false,
  launchPreview = false
const launchKey = 'warmth.intro.guide.motion'
let initialLaunch = !read(launchKey)
function show(view, arg = '', direction = 1) {
  const old = main.firstElementChild
  document.querySelectorAll('[data-guide-flight]').forEach((node) => node.remove())
  const opened =
    screen === 'desktop' && view === 'exercise'
      ? main.querySelector('[data-target="desktop.role"]')?.getBoundingClientRect()
      : null
  const messageStart =
    screen === 'exercise' && view === 'exercise' ? main.querySelector('#draft')?.getBoundingClientRect() : null
  const localFinish = view === 'complete' && !embedded && direction
  const source = localFinish
    ? old?.querySelector('.slide[aria-hidden="false"] .orb-icon,.exercise .orb-icon')
    : null
  const from = source?.getBoundingClientRect()
  document.querySelectorAll('.departing').forEach((n) => n.remove())
  stopReply()
  stopReply = () => {}
  cleanup()
  cleanup = () => {}
  deck = null
  if (!['desktop', 'exercise'].includes(view)) previousMask = null
  if (sheet.open) dismiss()
  screen = view
  page = arg
  document.body.dataset.screen = view
  const oldY = main.scrollTop
  const html = {
    welcome,
    mini,
    setup,
    complete,
    center,
    category,
    tour,
    settings,
    assistant,
    desktop,
    exercise,
    update,
  }[view]()
  main.innerHTML = `<section class="screen ${view === 'center' ? 'hub' : view} ${view === 'welcome' ? 'wide' : ''}">${html}</section>`
  main.scrollTop = 0
  const current = main.firstElementChild
  main.setAttribute('aria-label', current.querySelector('h1')?.textContent || t('guide'))
  if (old) old.style.top = -oldY + 'px'
  if (view === 'complete' && !embedded) write(entranceKey, status.done)
  if (view === 'mini') {
    miniGuide = mountMini({ root: current, t, book, log, prefs, feedback, pause, finish: () => exit() })
    cleanup = () => {
      miniGuide?.dispose()
      miniGuide = null
    }
    if (!embedded) persist()
  }
  if ((view === 'welcome' || view === 'mini') && (initialLaunch || launchPreview)) {
    if (!launchPreview) {
      initialLaunch = false
      write(launchKey, '1')
    }
    launchLogo(main)
    if (launchPreview && !reduced()) {
      const loop = setInterval(() => {
        if (!document.hidden) launchLogo(main)
      }, 2650)
      cleanup = () => clearInterval(loop)
    }
  } else if (view === 'desktop' || view === 'exercise') {
    if (direction) practiceTransition(current, old, opened)
  } else if (localFinish) finishLocal(main, source, from)
  else if (direction) pageTransition(main, old, direction)
  if (view === 'assistant') {
    const list = $('.messages')
    list.scrollTop = list.scrollHeight
    let pinned = true
    list.onscroll = () => {
      pinned = list.scrollHeight - list.clientHeight - list.scrollTop < 8
    }
    const layout = new ResizeObserver(() => {
      if (pinned) list.scrollTop = list.scrollHeight
    })
    layout.observe(list)
    cleanup = () => layout.disconnect()
    const greeting = list.querySelector('.response')
    if (prefs.animateChat)
      animate(
        greeting,
        [
          { opacity: 0, transform: 'translateY(10px)' },
          { opacity: 1, transform: 'none' },
        ],
        280,
      )
  }
  if (view === 'tour') {
    main.setAttribute('aria-label', t(page))
    const ids = deckIds()
    deck = makeDeck({ root: main, ids, index: ids.indexOf(page), draw: slide, commit: act })
    cleanup = () => deck.destroy()
  }
  if (view === 'desktop' || view === 'exercise') {
    bindPractice()
    if (page === 'chat' || (page === 'role' && [3, 4].includes(log.state.current?.step)))
      prepareSample().catch(() => {})

    if (view === 'exercise' && messageStart && practice.finished === 'chat') {
      const list = main.querySelector('.thread')
      stopReply = replyMotion({
        list,
        source: messageStart,
        mine: list.querySelector('.mine'),
        reply: list.querySelector('.response'),
        reveal: list.querySelector('[data-do="instant"]'),
        instant: !prefs.animateChat,
      })
    }
  }
  if (view === 'center') bindSearch()
  main.focus({ preventScroll: true })
}
function refresh() {
  const y = main.scrollTop
  const active = document.activeElement?.dataset.do
  show(screen, page, 0)
  main.scrollTop = y
  if (active) main.querySelector('[data-do="' + CSS.escape(active) + '"]')?.focus({ preventScroll: true })
}
function exit(skipped = false, target = '') {
  if (skipped) miniGuide?.interrupt()
  clearPractice()
  if (log.state.current)
    log.track(log.state.current.id, log.state.current.step, skipped ? status.skip : status.pause)
  if (skipped && !read(entranceKey)) {
    prefs.hints = false
    persist()
  }
  write(entranceKey, skipped ? status.skip : status.done)
  if (embedded) {
    if (!skipped && (screen === 'complete' || screen === 'mini')) window.WOS.finishGuide = finishHome
    parent.WarmthOS.home()
    return
  }
  if (!navigator.onLine) {
    notify(t('offline'))
    show('center')
    return
  }
  try {
    sessionStorage.setItem(
      'warmth.intro.guide.transfer',
      JSON.stringify({
        at: Date.now(),
        ids: book.ids.filter(log.done),
        hints: prefs.hints,
        wall: prefs.wall,
        reduce: prefs.reduce,
        target,
      }),
    )
  } catch {}
  location.replace(
    new URL(
      '../intro/?guide=1&next=' + encodeURIComponent(new URL('../', location.href).pathname),
      location.href,
    ),
  )
}
async function act(action, el) {
  const [key, value] = action.split(':')
  if (key === 'close') return dismiss()
  if (key === 'skip') return exit(true)
  if (key === 'exit') return exit()
  if (key === 'firstChat' && embedded) {
    if (main.getAttribute('aria-busy') === 'true') return
    main.setAttribute('aria-busy', 'true')
    try {
      if (!parent.YWTutorial?.startChat) return window.WOS.go('FirstChat.dc.html', el)
      if (!(await parent.YWTutorial.startChat())) notify(t('again'))
    } catch {
      notify(t('again'))
    } finally {
      main.removeAttribute('aria-busy')
    }
    return
  }
  if (key === 'lang')
    return dialog(
      t('lang'),
      Object.entries(languages)
        .map(([k, name]) => button('language:' + k, name + (lang === k ? icon('check') : ''), 'choice'))
        .join(''),
    )
  if (key === 'language') return chooseLanguage(value, el)
  if (key === 'wall')
    return dialog(
      t('wall'),
      ['soft', 'plain']
        .map((k) => button('style:' + k, t(k) + (prefs.wall === k ? icon('check') : ''), 'choice'))
        .join(''),
    )
  if (key === 'style') {
    prefs.wall = value
    persist()
    refresh()
    return
  }
  if (key === 'theme') {
    prefs.theme = value
    write('warmth.ui.tone', { light: 'mist', dark: 'night', auto: 'auto' }[value])
    persist()
    refresh()
    return
  }
  if (key === 'toggle') {
    prefs[value] = !prefs[value]
    if (value === 'sync') {
      if (prefs.sync) {
        log.merge()
        log.save()
      } else write(completionKey, null)
    }
    persist()
    if (el.matches('[role=switch]')) el.setAttribute('aria-checked', prefs[value])
    else if (value === 'animateChat') {
      if (!prefs.animateChat) stopReply()
      el.setAttribute('aria-pressed', prefs.animateChat)
      el.innerHTML = icon(prefs.animateChat ? 'pause' : 'play', 17)
      $('.replies').classList.toggle('instant', !prefs.animateChat)
    } else {
      el.innerHTML = icon(prefs.sound ? 'on' : 'off')
      el.setAttribute('aria-pressed', prefs.sound)
      if (prefs.sound) feedback()
    }
    return
  }
  if (key === 'setup') {
    log.track('setup')
    show('setup')
    return
  }
  if (key === 'back') return goBack()
  if (key === 'practice') return begin(value)
  if (handleGuide(key, value, el)) return
  handlePractice(key, value)
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-do]')
  if (b && !b.disabled) act(b.dataset.do, b)
  if (e.target === sheet) {
    const r = sheet.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dismiss()
  }
})
sheet.addEventListener('close', () => {
  if (document.activeElement === document.body) main.focus({ preventScroll: true })
})
sheet.addEventListener('cancel', (e) => {
  e.preventDefault()
  dismiss()
})
document.addEventListener('keydown', (e) => {
  if (sheet.open || e.target.matches('input,textarea,select')) return
  if (e.key === 'Escape' && !e.isComposing && !e.repeat) goBack()
  if (screen === 'tour' && ['ArrowLeft', 'ArrowRight'].includes(e.key))
    act(e.key === 'ArrowLeft' ? 'prev' : 'next')
})
window.addEventListener('hashchange', () => {
  if (!book) return
  const key = location.hash.slice(1)
  if (
    !['center', 'settings', 'assistant', 'update', 'tour', 'mini', 'welcome'].includes(key) &&
    !Object.hasOwn(book.items, key)
  )
    return
  if (sandbox) {
    const run = log.state.current
    if (run) log.track(run.id, run.step, status.pause)
    clearPractice()
  }
  preview = launchPreview = false
  if (key === 'mini') return startMini(log.state.current?.id === 'mini' ? log.state.current.step : 0)
  if (key === 'welcome') return show('welcome')
  if (key === 'tour') return startTour(0)
  if (['center', 'settings', 'assistant', 'update'].includes(key)) show(key)
  else if (Object.hasOwn(book.items, key)) lesson(key)
})
async function boot() {
  apply()
  const [script, locale] = await Promise.all([load('scripts'), pack(lang)])
  strings = locale
  book = registry(script)
  log = progress(book, prefs, () => notify(t('lost')))
  const dust = $('.dust')
  for (let i = 1; i < (document.documentElement.classList.contains('lite') ? 12 : 44); i++) {
    const star = document.createElement('i'),
      s = i % 5 === 0 ? 8 + (i % 9) : 2 + (i % 3)
    star.style.cssText = `width:${s}px;height:${s}px;top:${(i * 73.13) % 100}%;left:${(i * 31.7) % 100}%;animation-delay:-${i % 5}s`
    dust.append(star)
  }
  if (embedded) {
    persist()
    if (parent.YWTutorial?.running) parent.YWTutorial.pause()
  }
  const route = location.hash.slice(1)
  if (route === 'center' || route === 'settings' || route === 'assistant') show(route)
  else if (route === 'update') show('update')
  else if (route === 'tour') startTour(0)
  else if (Object.hasOwn(book.items, route)) lesson(route)
  else if (route === 'welcome') show('welcome')
  else if (route === 'mini') startMini(log.state.current?.id === 'mini' ? log.state.current.step : 0)
  else if (log.state.current?.id === 'mini') {
    if (log.state.current.status === status.pause) show('center')
    else startMini(log.state.current.step)
  } else if (log.state.current) show('welcome')
  else if (read(entranceKey)) show('center')
  else startMini()
  window.WOS?.screenReady?.()
  prepareOffline()
}
boot().catch((error) => {
  console.error(error)
  const panel = document.getElementById('lesson-retry')
  if (panel?.retry && !main.firstElementChild) return panel.retry()
  main.innerHTML =
    '<div class="center"><h2>WARMTH</h2><p>無法載入教學，請重新連線。 · Unable to load guide.</p><button class="secondary" onclick="location.reload()">重試 · Retry</button><a href="../intro/">登入 · Sign in</a></div>'
  window.WOS?.screenReady?.()
})

function groupRows(cat) {
  return book.groups[cat]
    .map((id, i) => entry('lesson:' + id, log.done(id) ? 'check' : cat, t(id), pad(i + 1)))
    .join('')
}
// Only the signed-in desktop owns this room. The guide never reads its
// saved cursor or adds one of the nine turns to the guide completion count.
function firstChatEntry(phrase = '') {
  if (!embedded || !strings.firstChat || !strings.firstChatSide) return ''
  const caption = t('firstChat') + ' ' + t('firstChatSide')
  if (phrase && !caption.toLocaleLowerCase().includes(phrase)) return ''
  return entry('firstChat', 'chat', t('firstChat'), t('firstChatSide'))
}
function results() {
  const phrase = query.trim().toLocaleLowerCase()
  if (phrase) {
    const matches = book.ids.filter((id) =>
      [t(id), t(id + '.info'), t('group.' + book.items[id].cat)].some((s) =>
        s.toLocaleLowerCase().includes(phrase),
      ),
    )
    return (
      firstChatEntry(phrase) +
        matches.map((id) => entry('lesson:' + id, log.done(id) ? 'check' : book.items[id].cat, t(id))).join('') ||
      `<p class="empty">${t('empty')}</p>`
    )
  }
  return Object.entries(book.groups)
    .map(([cat, ids]) =>
      entry('category:' + cat, cat, t('group.' + cat), ids.filter(log.done).length + ' / ' + ids.length),
    )
    .join('')
}
function bindSearch() {
  $('#search').oninput = (e) => {
    query = e.target.value
    $('#results').innerHTML = results()
    $('.summary').hidden = !!query
  }
}
function center() {
  const count = book.ids.filter(log.done).length,
    percent = Math.round((100 * count) / book.ids.length)
  const current = log.state.current
  return (
    header(back(), t('guide'), round('settings', 'settings')) +
    `
  <div class="stack">
    <div class="band"><h1>${t('hub')}</h1>${langBtn()}</div>
    <label class="search">${icon('search', 20)}<input type="search" id="search" placeholder="${t('search')}" aria-label="${t('search')}" value="${esc(query)}"></label>
    <div class="summary" ${query ? 'hidden' : ''}>
      <section class="glass score">
        <div class="row"><div><small>${t('progress')}</small><h2>${count} / ${book.ids.length} <small>${t('done')}</small></h2></div><strong>${percent}%</strong></div>
        <progress value="${count}" max="${book.ids.length}"></progress>
      </section>
      ${current ? button('resume', icon('replay') + (current.id === 'mini' ? t('mini.resume') : t('resume')) + ' · ' + (current.id === 'mini' ? Math.min(current.step + 1, 4) : current.step + 1), 'primary') : ''}
      <div class="glass rows">${entry('mini', 'quick', t('mini.name'), '4')}${firstChatEntry()}${embedded ? entry('live', 'desk', t('live')) : ''}${entry('assistant', 'chat', t('assistant'))}${entry('tour', 'quick', t('full'), '12')}</div>
    </div>
    <div class="glass rows" id="results">${results()}</div>
    ${button('replay', icon('replay') + t('replay'), 'secondary')}
    ${button('exit', t('enter'), 'quiet')}
  </div>`
  )
}
function category() {
  const ids = book.groups[page]
  return (
    header(back(), t('guide')) +
    `<div class="stack"><div class="band"><h1>${t('group.' + page)}</h1><small>${ids.filter(log.done).length} / ${ids.length}</small></div>
  <p>${t(ids[0] + '.info')}</p>
  ${page === 'quick' ? primary('tour', 'start') : practiceFor(ids[0]) ? primary('practice:' + practiceFor(ids[0]), 'try') : ''}
  <div class="glass rows">${groupRows(page)}</div>
  <h2 class="section-title">${t('related')}</h2><div class="glass rows">${entry('assistant', 'chat', t('assistant'))}${page === 'faq' ? '' : entry('category:faq', 'faq', t('group.faq'))}</div></div>`
  )
}
function settings() {
  return (
    header(back(), t('settings'), langBtn()) +
    `<div class="stack">${themeRow()}
    <div class="glass rows">${entry('wall', 'desk', t('wall'), t(prefs.wall))}${['hints', 'spot', 'advanced', 'updates', 'animateChat', 'sound', 'haptic', 'reduce', 'sync'].map(toggle).join('')}</div>
    <small>${t('syncNote')}</small>
    <h2 class="section-title">${t('motionPreview')}</h2>
    <div class="glass rows">${entry('previewLaunch', 'quick', t('previewLaunch'))}${entry('previewDeck', 'book', t('previewDeck'), '6')}</div>
    <div class="glass rows">${entry('setup', 'settings', t('mini.visit'))}${entry('update', 'quick', t('updates'))}${entry('replay', 'replay', t('replay'))}</div>
    ${button('reset', t('reset'), 'danger')}</div>`
  )
}
function update() {
  const ids = changesSince(log.state.seenVersion)
  return (
    header(back(), t('updates')) +
    `<div class="center">
    <div class="intro">${embleme('quick')}<h1>${t('new')}</h1></div>
    <div class="glass rows">${(ids.length ? ids : changesSince(version - 1)).map((id) => entry('news:' + id, book.items[id].cat, t(id))).join('')}</div>
    ${button('later', t('later'), 'quiet')}</div>`
  )
}
function lesson(id) {
  const { cat } = book.items[id]
  if (cat === 'quick') return startTour(book.groups.quick.indexOf(id))
  log.track('reader.' + cat, book.groups[cat].indexOf(id))
  show('tour', id)
}
function startTour(step) {
  log.track('tour', step)
  show('tour', book.groups.quick[step])
}
function practiceFor(id) {
  const { cat, name } = book.items[id]
  if (cat === 'desk') return ['edit', 'move', 'folder', 'open'].includes(name) ? 'folder' : null
  if (cat === 'life') return name === 'budget' ? 'life' : null
  if (cat === 'quick')
    return {
      role: 'role',
      chat: 'chat',
      mic: 'chat',
      memory: 'memory',
      desk: 'folder',
      world: 'world',
      life: 'life',
      wallet: 'wallet',
    }[name]
  if (cat === 'faq') return 'assistant'
  return ['role', 'chat', 'memory', 'wallet', 'world', 'autoFlow'].includes(cat) ? cat : null
}
function deckIds() {
  return preview ? book.preview : book.groups[book.items[page].cat]
}
function slide(id) {
  const { cat, name } = book.items[id]
  const glyph = cat === 'quick' ? { home: 'quick', book: 'book' }[name] || name : cat
  return `${id === 'quick.home' ? orbit() : embleme(glyph)}
      <small>${t('group.' + cat)}</small>
      <h1>${t(id)}</h1><p>${t(id + '.info')}</p>`
}
function deckButtons() {
  const { app } = book.items[page],
    action = practiceFor(page),
    ids = deckIds(),
    i = ids.indexOf(page)
  const end = i === ids.length - 1
  const prev = button('prev', icon('back', 16) + t('prev'), 'quiet', i === 0 ? 'disabled' : '')
  if (preview) return primary(end ? 'dot:0' : 'next', end ? 'replayPreview' : 'next') + prev
  return (
    primary('next', end ? 'finish' : 'next') +
    `<div class="row">${prev}
    ${action ? button('practice:' + action, t('try'), 'quiet accent') : ''}
    ${button('open:' + page, app === 'GuideCenter' ? t('guide') : t('open'), 'quiet accent')}</div>`
  )
}
function tour() {
  const ids = deckIds(),
    i = ids.indexOf(page)
  return (
    header(
      back(),
      `<small class="counter">${pad(i + 1)} / ${pad(ids.length)}</small>`,
      preview
        ? button('endPreview', t('exitPreview'), 'quiet')
        : `<div class="cluster">${round('lang', 'globe')}${round('pause', 'pause')}${skip()}</div>`,
    ) +
    `
    <div class="rail" role="progressbar" aria-label="${t('progress')}" aria-valuemin="1" aria-valuemax="${ids.length}" aria-valuenow="${i + 1}"><i></i></div>
    <div class="center reader">
      <div class="slides"></div>
      <div class="dots">${ids.map((id, n) => button('dot:' + n, '<i></i>', 'dot', `aria-label="${t(id)}" aria-current="${i === n ? 'step' : 'false'}"`)).join('')}</div>
      <div class="actions">${deckButtons()}</div>
    </div><div class="sr" role="status">${t(page)} ${t(page + '.info')}</div>`
  )
}
function changeSlide(n) {
  const ids = deckIds()
  page = ids[n]
  const focused = document.activeElement?.dataset.do
  $('.rail').setAttribute('aria-valuenow', n + 1)
  $('.counter').textContent = pad(n + 1) + ' / ' + pad(ids.length)
  main.setAttribute('aria-label', t(page))
  $('.sr').textContent = t(page) + ' ' + t(page + '.info')
  main.querySelectorAll('.dot').forEach((b, i) => b.setAttribute('aria-current', i === n ? 'step' : 'false'))
  $('.reader .actions').innerHTML = deckButtons()
  if (focused) main.querySelector('[data-do="' + CSS.escape(focused) + '"]')?.focus({ preventScroll: true })
  deck.move(n)
}
function bubble(text) {
  return `<div class="response"><b>W</b><div class="bubble">${text}</div></div>`
}
function exchange(i) {
  const id = book.groups.faq[i]
  return (
    `<div class="exchange" data-question="${i}"><div class="bubble mine">${t(id)}</div>` +
    bubble(
      t(id + '.info') + button('answer:' + i, (i === 1 ? t('create') : t('guide')) + icon('right', 16), 'deep'),
    ) +
    '</div>'
  )
}
function answer(i, source) {
  stopReply()
  const rect = source.getBoundingClientRect()
  const list = $('.messages')
  list.querySelector('[data-question="' + i + '"]')?.remove()
  log.question(i)
  list.insertAdjacentHTML('beforeend', exchange(i))
  const node = list.lastElementChild
  source.classList.add('asked')
  source.setAttribute('aria-pressed', 'true')
  $('.prompt').textContent =
    log.state.questions.length === book.assistant.length ? t('complete') : t('question')
  const reveal = $('[data-do="instant"]')
  stopReply = replyMotion({
    list,
    source: rect,
    mine: node.querySelector('.mine'),
    reply: node.querySelector('.response'),
    reveal,
    instant: !prefs.animateChat,
  })
  feedback()
}
function assistant() {
  const qa = book.groups.faq.slice(0, book.assistant.length)
  return (
    header(back(), t('assistant'), langBtn()) +
    `<small class="sub">${t('local')}</small>
  <div class="messages" role="log" aria-live="polite">
    ${bubble(t('hello'))}
    ${log.state.questions.map(exchange).join('')}
  </div>
  <div class="replies ${prefs.animateChat ? '' : 'instant'}"><small class="prompt">${log.state.questions.length === book.assistant.length ? t('complete') : t('question')}</small>
  <div class="suggestions">${qa.map((id, i) => button('ask:' + i, icon('check', 14) + t(id), 'glass' + (log.state.questions.includes(i) ? ' asked' : ''), 'aria-pressed="' + log.state.questions.includes(i) + '"')).join('')}</div>
  <div class="reply-controls">${button('toggle:animateChat', icon(prefs.animateChat ? 'pause' : 'play', 17), 'quiet', 'aria-label="' + t('animateChat') + '" aria-pressed="' + prefs.animateChat + '"')}<small>${t('free')}</small>${button('instant', t('instant'), 'quiet accent', 'hidden')}${skip()}</div></div>`
  )
}
function openApp(id, el) {
  const { app } = book.items[id]
  if (app === 'GuideCenter') return pause()
  if (!embedded) {
    return dialog(
      t('login'),
      `<p>${t(navigator.onLine ? 'need' : 'offline')}</p><div class="actions">${practiceFor(id) ? primary('practice:' + practiceFor(id), 'try') : ''}${navigator.onLine ? button('login:' + id, t('login'), 'secondary') : ''}</div>`,
    )
  }
  if (app === 'Home') return parent.WarmthOS.home()
  const [file, hash] = app.split('#')
  window.WOS.go(file + '.html' + (hash ? '#' + hash : ''), el)
}
if (embedded) {
  // All routes have their own Back or Skip action, in all five languages.
  // The shell's fallback crumb would cover the brand on compact screens.
  window.WOS.hasBack = () => true
  window.WOS.handleBack = () => {
    if (sheet.open) {
      dismiss()
      return true
    }
    if (screen === 'center') return false
    goBack()
    return true
  }
}
document.addEventListener('wos:covered', cancelLanguage)
window.addEventListener('wos:park', cancelLanguage)
window.addEventListener('pagehide', () => {
  cancelLanguage()
  sample?.pause()
  if (screen === 'exercise' || screen === 'desktop') pause()
})
window.addEventListener('wos:discard', () => {
  cancelLanguage()
  stopReply()
  cleanup()
  clearPractice()
})
function goBack() {
  if (preview || launchPreview) return act('endPreview')
  if (screen === 'mini') return miniGuide.previous()
  if (screen === 'welcome') return embedded ? show('center') : exit(true)
  if (screen === 'setup') {
    log.track('setup', 0, status.skip)
    return show('welcome', '', -1)
  }
  if (screen === 'center') {
    if (embedded) return parent.WarmthOS.back()
    return show('welcome', '', -1)
  }
  if (screen === 'tour') {
    const run = log.state.current
    if (run) log.track(run.id, run.step, status.pause)
    return show('category', book.items[page].cat, -1)
  }
  if (screen === 'desktop' || screen === 'exercise') return pause()
  if (screen === 'assistant' && resumeFrom === 'setup') {
    resumeFrom = ''
    return show('setup', '', -1)
  }
  show('center', '', -1)
}
function pause() {
  const run = log.state.current
  if (run) log.track(run.id, run.step, status.pause)
  clearPractice()
  show('center')
}
function handleGuide(key, value, el) {
  switch (key) {
    case 'settings':
    case 'center':
    case 'update':
      clearPractice()
      show(key)
      break
    case 'live':
      parent.YWTutorial.startDesktopGuide(value === 'resume').catch(() => notify(t('again')))
      break
    case 'welcome':
      show('welcome')
      break
    case 'mini':
    case 'replay':
      log.state.current = log.state.returnTo = null
      startMini()
      break
    case 'pause':
      pause()
      break
    case 'resume': {
      const { id, step } = log.state.current
      if (id === 'mini') startMini(step)
      else if (id === 'live' && embedded) act('live:resume')
      else if (id === 'setup') {
        log.track(id)
        show('setup')
      } else if (id === 'tour') startTour(step)
      else if (id.startsWith('reader.')) lesson(book.groups[id.slice(7)][step])
      else begin(id, step)
      break
    }
    case 'assistant':
      resumeFrom = screen
      show('assistant')
      break
    case 'ask':
      answer(+value, el)
      break
    case 'instant':
      stopReply()
      break
    case 'previewLaunch':
      launchPreview = true
      show('welcome')
      break
    case 'previewDeck':
      preview = true
      show('tour', book.preview[0])
      break
    case 'endPreview':
      preview = launchPreview = false
      show('settings', '', -1)
      break
    case 'answer':
      if (value === '1') begin('role')
      else lesson(book.assistant[value])
      break
    case 'category':
      show('category', value)
      break
    case 'lesson':
      lesson(value)
      break
    case 'tour':
      startTour(0)
      break
    case 'dot':
    case 'prev':
    case 'next': {
      const cat = book.items[page].cat,
        ids = deckIds(),
        i = ids.indexOf(page)
      const dest = key === 'dot' ? +value : key === 'prev' ? i - 1 : i + 1
      if (dest < 0 || dest === i) break
      if (preview) {
        if (dest < ids.length) {
          feedback()
          changeSlide(dest)
        }
        break
      }
      if (key === 'next' && !book.items[page].requiresEvent) log.mark(page)
      feedback()
      const id = cat === 'quick' ? 'tour' : 'reader.' + cat
      const end = dest === ids.length
      log.track(id, end ? i : dest, end ? status.done : status.active)
      if (end) show(cat === 'quick' ? 'complete' : 'category', cat === 'quick' ? '' : cat)
      else changeSlide(dest)
      break
    }
    case 'open':
      openApp(value, el)
      break
    case 'login':
      exit(false, value)
      break
    case 'reset':
      dialog(
        t('reset'),
        `<p>${t('confirm')}</p>${button('confirm', t('reset'), 'danger')}${button('close', t('cancel'), 'secondary')}`,
      )
      break
    case 'confirm':
      log.reset()
      query = ''
      show('center')
      break
    case 'news':
      log.state.seenVersion = version
      log.save()
      lesson(value)
      break
    case 'later':
      show('center')
      break
    default:
      return false
  }
  return true
}

function clearPractice() {
  sample?.pause()
  sample = null
  sandbox = null
  practice = {}
}
function begin(id, step = 0) {
  if (id === 'assistant') return show('assistant')
  clearPractice()
  sandbox = createSandbox({
    t,
    button,
    icon,
    esc,
    primary,
    dialog,
    close: dismiss,
    redraw: refresh,
    notify,
    mark: log.mark,
    finish: finishPractice,
  })
  practice = sandbox.data
  log.track(id, step)
  renderPractice()
}
function renderPractice() {
  const { id, step } = log.state.current
  show(id === 'folder' || (id === 'role' && step === 0) ? 'desktop' : 'exercise', id)
}
function emit(event) {
  const run = log.state.current
  const change = book.advance(run, event)
  if (!change) return
  const { id, step } = run
  const lessonId = book.spotlights[id][step].lesson
  log.mark(lessonId)
  feedback()
  if (change.finished) {
    log.track(id, step, status.done)
    practice.finished = id
    practice.sent = id === 'chat'
    show('exercise', id)
  } else {
    log.track(id, change.step)
    renderPractice()
  }
}
function practiceHeader() {
  return header(round('pause', 'pause'), t('sandbox'), skip())
}
function desktop() {
  const date = new Date(),
    edit = page === 'folder' && log.state.current.step === 1
  const apps = ['chat', 'role', 'memory', 'world', 'life', 'wallet', 'autoFlow', 'desk']
  return (
    practiceHeader() +
    `
    <div class="surface" data-target="desktop.surface">
      <div class="clock">${pad(date.getHours())}:${pad(date.getMinutes())}</div>
      <p>${date.toLocaleDateString(lang, { month: 'long', day: 'numeric', weekday: 'long' })}</p>
      <div class="apps ${edit ? 'editing' : ''}" data-target="desktop.icons">
      ${apps.map((key, i) => button('app:' + key, `<span style="--hue:${[209, 263, 339, 178, 28, 42, 238, 221][i]}">${icon(key, 31)}</span>${t(key)}`, 'app', `data-target="desktop.${key}" aria-pressed="${practice.selected === key}"`)).join('')}
      </div>
      ${page === 'folder' && !edit ? button('edit', t('edit'), 'glass') : ''}
    </div>`
  )
}
function exercise() {
  if (practice.finished) {
    const id = practice.finished
    return (
      header(brand, '', langBtn()) +
      `<div class="center">
    <div class="intro">
    ${id === 'chat' ? sandbox.thread() : embleme(id === 'folder' ? 'folder' : 'check')}
    <h1>${t(id === 'role' ? 'created' : id === 'folder' ? 'merged' : 'complete')}</h1>
    <p>${t('demo')}</p></div>
    <div class="actions">
    ${id === 'role' ? primary('practice:chat', 'chat') : primary('finish', log.state.current ? 'returnLesson' : 'finish')}
    ${id === 'role' ? button('finish', t(log.state.current ? 'returnLesson' : 'finish'), 'secondary') : ''}
    ${button('center', t('guide'), 'quiet')}</div></div>`
    )
  }
  const { id, step } = log.state.current
  let content = ''
  if (id === 'role') {
    if (step === 1)
      return (
        practiceHeader() +
        `<div class="stack"><div class="band"><h2 class="role-heading">${t('role')}</h2>${button('add', icon('plus', 26), 'round', 'data-target="role.add" aria-label="' + t('add') + '"')}</div><p>${t('demo')}</p></div>`
      )
    content = sandbox.role(step)
  }
  if (id === 'chat') {
    content = `<div class="glass form"><h2>Haru</h2><small>${t('free')}</small>
    <div class="bubble">${t('hello')}</div>
    <div class="band" data-target="chat.input"><input aria-label="${t('chat.input')}" id="draft" maxlength="160" value="${esc(practice.draft)}">${button('send', icon('send'), 'round', 'aria-label="' + t('send') + '" data-target="chat.send"')}</div>
    <div class="band">${button('play', icon('on') + t('play'), 'secondary')}${round('image', 'world', 'chat.image')}</div></div>`
  }
  if (id === 'memory') content = sandbox.memory()
  if (id === 'autoFlow') content = sandbox.automation()
  if (id === 'wallet')
    content = `<div class="glass form"><h2>${t('wallet')} · 100</h2><p>${t('rate')}</p>${primary('bill', 'wallet.bill')}</div>`
  if (id === 'life') content = sandbox.budget()
  if (id === 'world') content = sandbox.world()
  return practiceHeader() + `<div class="center practice">${content}<small>${t('demo')}</small></div>`
}
async function prepareSample() {
  const owner = sandbox
  const { default: src } = await import('./sample.mjs')
  if (sandbox !== owner || !owner) return
  sample ??= new Audio(src)
  return sample
}
function playSample() {
  if (!sample) {
    return prepareSample().then((ready) => ready && playSample())
  }
  const playing = sample
  playing.currentTime = 0
  playing.playbackRate = practice.voice === 'deepVoice' ? 0.83 : 1
  playing.preservesPitch = false
  return playing.play().then(() => {
    if (playing === sample) log.mark('chat.read')
  })
}
function handlePractice(key, value) {
  switch (key) {
    case 'finish':
      clearPractice()
      if (log.state.current) act('resume')
      else show('complete', page)
      break
    case 'app':
      if (page === 'folder') {
        if (log.state.current.step === 0) return notify(t('desk.edit.info'))
        if (practice.selected && practice.selected !== value) emit('desktop.folder.created')
        else {
          practice.selected = value
          refresh()
        }
      } else if (value === 'role') emit('role.opened')
      else notify(t('action'))
      break
    case 'edit':
      emit('desktop.edit.entered')
      break
    case 'add':
      emit('role.added')
      break
    case 'submit': {
      const step = log.state.current.step
      if (step === 2 || step === 3) {
        const field = step === 2 ? 'name' : 'persona'
        const input = $('#' + field)
        if (!input.value.trim()) {
          input.value = ''
          input.reportValidity()
          return
        }
        practice[field] = input.value.trim()
      }
      emit(['', '', 'role.named', 'role.described', 'role.voiceSelected', 'role.created'][step])
      break
    }
    case 'send':
      practice.draft = $('#draft').value.trim()
      if (!practice.draft) {
        notify(t('invalid'))
        return $('#draft').focus()
      }
      if (log.state.current.step === 0) emit('chat.composed')
      emit('chat.sent')
      break
    case 'play': {
      const owner = sandbox
      playSample().catch(() => {
        if (sandbox === owner) notify(t('again'))
      })
      break
    }
    case 'restartChat':
      begin('chat')
      break
    default:
      sandbox?.handle(key, value)
  }
}
function finishPractice() {
  const { id, step } = log.state.current
  log.track(id, step, status.done)
  feedback()
  practice.finished = id
  show('exercise', id)
}
function bindPractice() {
  const stop = [sandbox.bind(main)]
  cleanup = () => {
    stop.forEach((fn) => fn())
  }
  if (practice.finished) {
    previousMask = null
    return
  }
  const { id, step } = log.state.current
  if (id === 'folder') stop.push(folderGesture(step))
  if (id === 'chat' && step === 0) {
    $('#draft').addEventListener('input', (e) => {
      practice.draft = e.target.value
      if (practice.draft.trim() && log.state.current?.step === 0) {
        log.track('chat', 1)
        log.mark('chat.input')
        feedback()
        cleanup()
        bindPractice()
      }
    })
  }
  const steps = book.spotlights[id]
  if (steps) {
    const { target: targetId, lesson, hint } = steps[step]
    const target = main.querySelector('[data-target="' + CSS.escape(targetId) + '"]')
    if (target) stop.push(spotlight(target, lesson, hint || lesson + '.info', step, steps.length))
    else notify(t('missing'))
  }
}
function spotlight(target, item, text, step, total) {
  const tip = document.createElement('div')
  tip.className = 'tip'
  tip.setAttribute('role', 'status')
  tip.innerHTML = `<small>${pad(step + 1)} / ${pad(total)}</small><h2 class="section-title">${t(item)}</h2><p>${t(text)}</p>`
  const remove = focusMask(main, target, tip, prefs.spot, previousMask)
  return () => {
    previousMask = remove()
  }
}
function folderGesture(step) {
  const surface = $('.surface')
  let timer, drag, ghost
  function cancel() {
    clearTimeout(timer)
    ghost?.remove()
    ghost = null
    drag = null
  }
  surface.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    const app = e.target.closest('.app')
    if (!step) timer = setTimeout(() => emit('desktop.edit.entered'), 480)
    else if (app) {
      drag = app
      app.setPointerCapture(e.pointerId)
    }
  }
  surface.onpointermove = (e) => {
    if (!drag) return
    if (!ghost) {
      ghost = drag.cloneNode(true)
      ghost.className = 'app ghost'
      ghost.inert = true
      document.body.append(ghost)
    }
    ghost.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px) translate(-50%,-50%)'
  }
  surface.onpointerup = (e) => {
    const drop = document.elementFromPoint(e.clientX, e.clientY)?.closest('.app')
    if (drag && drop && drop !== drag) emit('desktop.folder.created')
    cancel()
  }
  surface.onpointercancel = cancel
  surface.oncontextmenu = (e) => e.preventDefault()
  return cancel
}
function prepareOffline() {
  if (!('serviceWorker' in navigator)) return
  const sw = navigator.serviceWorker
  const warm = () => {
    if (!navigator.onLine) return
    const reg = embedded || sw.controller ? sw.ready : sw.register('../sw.js').then(() => sw.ready)
    reg.then((r) => r.active?.postMessage({ type: 'yw-warm-guide' })).catch(() => {})
  }
  // An update can replace a controller that predates the guide's bundle.
  sw.addEventListener('controllerchange', warm)
  window.addEventListener('online', warm)
  warm()
}
